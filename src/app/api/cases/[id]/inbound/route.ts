
import { getCurrentUserOrThrow } from "@/lib/auth-helper"
import prisma from "@/lib/prisma"
import { classifyMessage } from "@/lib/ai"
import { MessageDirection, MessageChannel, MessageClassification, PlaybookAction } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"
import { SpotifyPlaybook } from "@/lib/playbooks/spotify"
import { PlaybookContext } from "@/lib/playbooks/types"

const inboundSchema = z.object({
    from: z.string().email(),
    subject: z.string().min(1),
    body: z.string().min(1),
    forceClassification: z.string().optional() // For testing without Ollama
})

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        // await getCurrentUserOrThrow() // Disabled for simulation/webhook
        const { id: caseId } = await params
        const body = await req.json()
        const { from, subject, body: content, forceClassification } = inboundSchema.parse(body)

        // 1. Classify
        let classificationRaw: string
        if (forceClassification) {
            classificationRaw = forceClassification
        } else {
            classificationRaw = await classifyMessage(content)
        }

        const classification = Object.values(MessageClassification).includes(classificationRaw as any)
            ? classificationRaw as MessageClassification
            : MessageClassification.OTHER

        // 2. Fetch History for Playbook
        const existingMessages = await prisma.message.findMany({
            where: { caseId },
            orderBy: { createdAt: 'asc' }
        })

        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId }
        })

        if (!disputeCase) throw new Error("Case not found")

        // Lock Outcome Finality
        if (disputeCase.outcome || disputeCase.status === 'RESOLVED') {
            return NextResponse.json({ error: "Case is resolved. No further action taken." }, { status: 400 })
        }

        // 3. Evaluate Playbook
        const context: PlaybookContext = {
            caseType: disputeCase.type,
            currentEscalationLevel: disputeCase.escalationLevel,
            history: existingMessages.map(m => ({
                direction: m.direction,
                classification: m.classification,
                playbookAction: m.playbookAction,
                createdAt: m.createdAt
            }))
        }

        const playbookResult = SpotifyPlaybook.evaluate(context, classification)

        // 4. Update Escalation Level & Version
        if (playbookResult.escalationLevelDelta !== 0 || disputeCase.playbookVersion !== SpotifyPlaybook.config.version) {
            await prisma.case.update({
                where: { id: caseId },
                data: {
                    escalationLevel: {
                        increment: playbookResult.escalationLevelDelta
                    },
                    playbookVersion: SpotifyPlaybook.config.version
                }
            })
        }

        if (playbookResult.ruleId) {
            await prisma.ruleExecution.create({
                data: {
                    caseId,
                    ruleId: playbookResult.ruleId,
                    escalationLevelAtFire: context.currentEscalationLevel
                }
            })
        }

        // 5. Store Message
        const message = await prisma.message.create({
            data: {
                caseId,
                direction: MessageDirection.INBOUND,
                channel: MessageChannel.EMAIL,
                from,
                to: "me@example.com",
                subject,
                body: content,
                receivedAt: new Date(),
                classification,
                playbookAction: playbookResult.nextAction, // Store what we SHOULD do next
                playbookRuleId: playbookResult.ruleId // Log which rule fired
            }
        })

        return NextResponse.json({
            message,
            classification,
            playbookResult
        }, { status: 201 })

    } catch (error) {
        console.error("INBOUND_ERROR_TRACE:", error)
        return NextResponse.json({ error: "Error receiving inbound", details: String(error) }, { status: 500 })
    }
}
