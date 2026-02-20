import prisma from '@/lib/prisma'
import { getGmailClient } from '@/lib/google-auth'
import { MessageDirection, MessageChannel } from '@prisma/client'
import { classifyMessage, getEscalationSuggestion } from '@/lib/ai'

// This worker should be called via a Cron Job API route.

export async function pollGmailForReplies() {
    console.log("[Gmail Poller] Starting poll...")

    // 1. Find users with Google accounts
    // Optimisation: Only find users who have active cases with outbound messages
    const usersWithGmail = await prisma.user.findMany({
        where: {
            accounts: {
                some: { provider: 'google' }
            }
        },
        include: { accounts: true }
    })

    const results = []

    for (const user of usersWithGmail) {
        try {
            console.log(`[Gmail Poller] Checking user ${user.id}`)
            const gmail = await getGmailClient(user.id)

            // 2. Find active cases for this user
            const activeCases = await prisma.case.findMany({
                where: {
                    userId: user.id,
                    status: 'ACTIVE'
                },
                include: { messages: true }
            })

            for (const disputeCase of activeCases) {
                // 3. Get tracked threads for this case
                // We only care about threads where WE initiated or have participated.
                // In a perfect world, we store `gmailThreadId` on the CASE or distinct list.
                // For now, extract from messages.
                const trackedThreadIds = new Set(
                    disputeCase.messages
                        .filter(m => m.gmailThreadId)
                        .map(m => m.gmailThreadId)
                )

                if (trackedThreadIds.size === 0) continue

                for (const threadId of trackedThreadIds) {
                    if (!threadId) continue

                    // 4. Fetch thread details
                    const thread = await gmail.users.threads.get({
                        userId: 'me',
                        id: threadId
                    })

                    const messages = thread.data.messages || []

                    for (const msg of messages) {
                        if (!msg.id) continue

                        // 5. Check if already ingested
                        const exists = await prisma.message.findUnique({
                            where: { gmailMessageId: msg.id }
                        })

                        if (exists) {
                            console.log(`[Gmail Poller] Skipping ${msg.id}: Already exists`)
                            continue
                        }

                        // 6. Process New Message
                        const msgDetails = await gmail.users.messages.get({
                            userId: 'me',
                            id: msg.id
                        })

                        const payload = msgDetails.data.payload
                        if (!payload) continue

                        const headers = payload.headers || []
                        const from = headers.find(h => h.name === 'From')?.value || ''

                        // SKIP if sender is the user themselves (outbound sent via phone/other)
                        // Simple check: if from contains user email. 
                        // Better: check if 'LabelIds' contains 'SENT'.
                        if (msgDetails.data.labelIds?.includes('SENT')) {
                            // We might want to capture these too for completeness, but for now filtering as unrelated to "reply"
                            // Actually, capturing manual sends is GOOD for audit.
                            // But request said "replies from companies". Let's strictly ingest INBOUND.
                            // If it's SENT, it's outbound.
                            console.log(`[Gmail Poller] Skipping ${msg.id}: Has SENT label (Self-sent)`)
                            continue
                        }

                        // Extract Body
                        let body = ''
                        if (payload.body?.data) {
                            body = Buffer.from(payload.body.data, 'base64').toString()
                        } else if (payload.parts) {
                            // Minimal multipart parser
                            const textPart = payload.parts.find(p => p.mimeType === 'text/plain')
                            const htmlPart = payload.parts.find(p => p.mimeType === 'text/html')
                            const part = textPart || htmlPart
                            if (part && part.body?.data) {
                                body = Buffer.from(part.body.data, 'base64').toString()
                            }
                        }

                        console.log(`[Gmail Poller] Ingesting message ${msg.id} for case ${disputeCase.id}`)

                        const createdMessage = await prisma.message.create({
                            data: {
                                caseId: disputeCase.id,
                                direction: MessageDirection.INBOUND,
                                channel: MessageChannel.EMAIL,
                                from: from,
                                to: headers.find(h => h.name === 'To')?.value || '',
                                subject: headers.find(h => h.name === 'Subject')?.value || '',
                                body: body,
                                receivedAt: new Date(Number(msgDetails.data.internalDate)),
                                gmailMessageId: msg.id,
                                gmailThreadId: threadId,
                                rawPayload: msgDetails.data as any
                            }
                        })

                        results.push({ caseId: disputeCase.id, msgId: msg.id, status: 'Ingested' })

                        // Trigger Inbound Logic (Playbook/AI)
                        const classification = await classifyMessage(body)
                        console.log(`[Gmail Poller] Classified as: ${classification}`)

                        // Calculate Next Action
                        // Ideally import { SpotifyPlaybook } from "@/lib/playbooks/spotify"
                        // But for now using the helper
                        const suggestion = getEscalationSuggestion(disputeCase, classification)

                        let playbookAction = 'WAIT'
                        let reason = 'Default wait'

                        if (suggestion === 'REITERATE_FACTS') {
                            playbookAction = 'REITERATE_FACTS'
                            reason = 'Policy denial detected, reiterating facts.'
                        }
                        if (suggestion === 'ATTACH_EVIDENCE') {
                            playbookAction = 'PROVIDE_EVIDENCE'
                            reason = 'Information requested, providing evidence.'
                        }
                        if (suggestion === 'ASK_SUPERVISOR_REVIEW') {
                            playbookAction = 'ESCALATE'
                            reason = 'Stalling detected, asking for supervisor.'
                        }

                        await prisma.message.update({
                            where: { id: createdMessage.id },
                            data: {
                                classification: classification as any,
                                playbookAction: playbookAction as any
                            }
                        })

                        // Execute Autonomy Cycle (Tier 2)
                        const { executeAutonomyCycle } = await import("@/lib/autonomy/service")
                        await executeAutonomyCycle(
                            disputeCase.id,
                            { action: playbookAction, reason },
                            classification
                        )
                    }
                }
            }
        } catch (error) {
            console.error(`[Gmail Poller] Error for user ${user.id}:`, error)
            results.push({ userId: user.id, error: String(error) })
        }
    }

    return results
}
