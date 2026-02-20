
import prisma from "@/lib/prisma"
import { generateReplyDraft } from "@/lib/ai"
import { sendEmail } from "@/lib/email"
import { MessageDirection, MessageChannel } from "@prisma/client"

// Configuration
const ENABLE_AUTONOMY_GLOBAL = process.env.ENABLE_AUTONOMY_GLOBAL === 'true'
const MIN_EVIDENCE_COUNT = 1
const CONFIDENCE_THRESHOLD = 0.9 // Increased for Tier 2

export type AutonomyDecision = 'AUTO_SEND' | 'PAUSE_FOR_REVIEW' | 'STOP_AUTONOMY'

export interface AutonomyEvaluation {
    decision: AutonomyDecision
    reason: string
    draft?: string
    confidenceScore?: number
}

import { SpotifyPlaybook } from "@/lib/playbooks/spotify"
import { AmazonPlaybook } from "@/lib/playbooks/amazon"
import { PlaybookResult } from "@/lib/playbooks/types"

/**
 * Main Gatekeeper: Decides if we can autonomously proceed or need a Veto.
 */
export async function evaluateAutonomyAction(
    caseId: string,
    playbookAction: string,
    classification: string
): Promise<AutonomyEvaluation> {

    // 1. Kill Switch
    if (!ENABLE_AUTONOMY_GLOBAL) {
        return { decision: 'PAUSE_FOR_REVIEW', reason: "Global Kill Switch Active" }
    }

    const disputeCase = await prisma.case.findUnique({
        where: { id: caseId },
        include: {
            user: { include: { accounts: true } },
            evidence: true,
            messages: true
        }
    })

    if (!disputeCase) return { decision: 'STOP_AUTONOMY', reason: "Case Not Found" }

    // 2. User Permission
    if (!disputeCase.isAutonomous) {
        return { decision: 'STOP_AUTONOMY', reason: "User disabled autonomy" }
    }

    // 5. Choose Playbook based on case type
    let playbookResult;
    // We need to reconstruct the context for the playbook
    // Note: The Playbooks use a generic 'history' structure.
    const context = {
        caseType: disputeCase.type,
        internalDisputeType: disputeCase.internalDisputeType || undefined,
        history: disputeCase.messages.map(m => ({
            direction: m.direction,
            classification: m.classification || undefined,
            playbookAction: m.playbookAction || undefined,
            createdAt: m.createdAt
        })),
        currentEscalationLevel: disputeCase.escalationLevel
    }

    if ((disputeCase as any).companyString === 'AMAZON' || (disputeCase.type as string) === 'AMAZON_ORDER_DISPUTE') {
        playbookResult = AmazonPlaybook.evaluate(context as any, classification) // Classification string is compatible or cast
    } else {
        playbookResult = SpotifyPlaybook.evaluate(context as any, classification as any)
    }

    // 6. Evaluator Logic (Shared)
    // Map Playbook Result -> Autonomy Decision

    // Strict Pause on Partial/Credit for Amazon (already handled by playbook return, but we double check)
    if (playbookResult.nextAction === 'ACCEPT_PARTIAL' || playbookResult.nextAction === 'ESCALATE') {
        // Pause
        return { decision: 'PAUSE_FOR_REVIEW', reason: playbookResult.reason }
    }

    // Explicit Veto logic from Playbook
    if (playbookResult.nextAction === 'WAIT') {
        // Wait means do nothing. Autonomy should stop/pause.
        // If we return STOP_AUTONOMY, it might turn off the flag? No, just stop this cycle.
        // PAUSE_FOR_REVIEW shows the yellow banner.
        // We probably want "PAUSE" but with a "Waiting" reason, or just silent return?
        // The prompt says "Wait -> Nudge". Nudge happens via cron later.
        // So for now, we just don't reply.
        return { decision: 'PAUSE_FOR_REVIEW', reason: playbookResult.reason }
    }

    // Allowed Auto-Sends
    if (['REITERATE_FACTS', 'PROVIDE_EVIDENCE'].includes(playbookResult.nextAction)) {
        return { decision: 'AUTO_SEND', reason: playbookResult.reason, confidenceScore: 0.95 }
    }

    // Default
    return { decision: 'PAUSE_FOR_REVIEW', reason: playbookResult.reason }
}

// Replaces the old logic which was hardcoded.
// Note: verify playbookAction arg from function signature is used? 
// Actually, I am redefining logic inside. The `playbookAction` arg passed to this function 
// comes from WHERE? It comes from `poll-gmail` calling `evaluateAutonomyAction`.
// But `poll-gmail` calculates `playbookAction` using... what?
// It was calculating it via `SpotifyPlaybook`.
// I need to update `poll-gmail` (or the caller) to NOT pass `playbookAction` OR to use the correct playbook.
// Actually, `evaluateAutonomyAction` SHOULD take `playbookAction` as input?
// No, the architecture is:
// 1. Ingest Message -> classify -> Trigger Autonomy.
// 2. Autonomy Service -> Load Playbook -> Get Decision -> Execute.
// So `evaluateAutonomyAction` should do the playbook lookup itself!
// My previous implementation (Lines 51-70) was checking the `playbookAction` passed IN.
// This is fragile if the caller passed the WRONG action (e.g. calculated by Spotify playbook for an Amazon case).
// I will IGNORE the passed `playbookAction` and recalculate it here using the correct playbook.
// This is safer.


/**
 * Executer: Performs the action or creates a draft.
 */
export async function executeAutonomyCycle(
    caseId: string,
    playbookData: { action: string, reason: string },
    classification: string
) {
    console.log(`[Autonomy] Executing cycle for Case ${caseId}`)

    // 1. Evaluate
    const evalResult = await evaluateAutonomyAction(caseId, playbookData.action, classification)

    const disputeCase = await prisma.case.findUnique({
        where: { id: caseId },
        include: {
            user: { include: { accounts: true } },
            evidence: true,
            messages: { orderBy: { createdAt: 'asc' } }
        }
    })

    if (!disputeCase) return

    // 2. Generate Draft (Unless we are just stopping/waiting, but generating is good for Review state)
    const evidenceMetadata = disputeCase.evidence.map(e => e.fileName)
    const draft = await generateReplyDraft(
        disputeCase,
        disputeCase.messages,
        evidenceMetadata,
        playbookData,
        false
    )

    if (evalResult.decision === 'AUTO_SEND') {
        // SEND IT
        console.log(`[Autonomy] AUTO-SENDING: ${evalResult.reason}`)

        const isGmail = disputeCase.user?.accounts.some(a => a.provider === 'google')

        // Dynamic Recipient Logic: Reply to whoever sent the last message
        const lastInbound = disputeCase.messages
            .filter(m => m.direction === 'INBOUND')
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]

        const recipient = lastInbound?.from || "support@spotify.com"

        let sendResult;
        if (isGmail) {
            const lastThreadId = disputeCase.messages.find(m => m.gmailThreadId)?.gmailThreadId

            // Dynamic import to avoid circular dependencies if any, and keep it clean
            const { sendGmail } = await import("@/lib/gmail")
            sendResult = await sendGmail({
                userId: disputeCase.userId,
                to: recipient,
                subject: `Re: Dispute ${disputeCase.id}`,
                html: draft,
                threadId: lastThreadId || undefined
            })
        } else {
            sendResult = await sendEmail({
                to: recipient,
                subject: `Re: Dispute ${disputeCase.id}`,
                html: draft,
                caseId: disputeCase.id
            })
        }

        if (sendResult.success) {
            await prisma.message.create({
                data: {
                    caseId: disputeCase.id,
                    direction: MessageDirection.OUTBOUND,
                    channel: MessageChannel.EMAIL,
                    from: disputeCase.user.email,
                    to: recipient,
                    subject: `Re: Dispute ${disputeCase.id}`,
                    body: draft,
                    sentAt: new Date(),
                    isAutonomous: true,
                    autonomyReason: evalResult.reason,
                    playbookVersion: disputeCase.playbookVersion,
                    usedAiSuggestion: true,
                    gmailMessageId: (sendResult as any).id,
                    gmailThreadId: (sendResult as any).threadId,
                    sentVia: isGmail ? 'OAUTH' : 'SYSTEM'
                }
            })
            console.log(`[Autonomy] SUCCESS: Sent message for Case ${caseId}`)
        } else {
            console.error(`[Autonomy] Failed to send: ${JSON.stringify(sendResult.error)}`)
        }

    } else if (evalResult.decision === 'PAUSE_FOR_REVIEW') {
        console.log(`[Autonomy] PAUSED: ${evalResult.reason}`)
        // We could define a "Draft" status or save the draft to DB here if we had a Draft model.
        // For now, logging and the UI "Input Required" banner (inferred from no reply) is the MVP.
    }
}
