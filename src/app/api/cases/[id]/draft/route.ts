
import { getCurrentUserOrThrow, AuthenticationError } from "@/lib/auth-helper"
import prisma from "@/lib/prisma"
import { generateReplyDraft } from "@/lib/ai"
import { NextResponse } from "next/server"

export async function GET(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const user = await getCurrentUserOrThrow()
        const { id: caseId } = await params

        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId },
            include: {
                messages: { orderBy: { createdAt: 'asc' } },
                evidence: true
            }
        })

        if (!disputeCase || disputeCase.userId !== user.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
        }

        // --- Playbook Evaluation Start ---
        // We re-evaluate to get the "Reasoning" string which is not stored in DB
        let playbookContext = undefined
        const lastInbound = disputeCase.messages
            .filter(m => m.direction === "INBOUND")
            .pop()

        if (lastInbound && lastInbound.classification) {
            const context = {
                caseType: disputeCase.type,
                currentEscalationLevel: disputeCase.escalationLevel,
                history: disputeCase.messages.map(m => ({
                    direction: m.direction,
                    classification: m.classification,
                    playbookAction: m.playbookAction,
                    createdAt: m.createdAt
                }))
            }
            // Evaluate using the classification of the last inbound message
            // Note: In a real app, we might store this result to avoid re-calc
            const { SpotifyPlaybook } = await import("@/lib/playbooks/spotify")
            const result = SpotifyPlaybook.evaluate(context, lastInbound.classification)

            playbookContext = {
                action: result.nextAction,
                reason: result.reason
            }
        }
        // --- Playbook Evaluation End ---

        const url = new URL(req.url)
        const isLegalMode = url.searchParams.get("isLegalMode") === "true"

        const evidenceMetadata = disputeCase.evidence.map(e => e.fileName)
        const draft = await generateReplyDraft(disputeCase, disputeCase.messages, evidenceMetadata, playbookContext, isLegalMode)

        return NextResponse.json({ draft })

    } catch (error) {
        if (error instanceof AuthenticationError) {
            return NextResponse.json({ error: error.message }, { status: 401 })
        }
        console.error("Draft Generation Error:", error)
        return NextResponse.json({ error: "Failed to generate draft" }, { status: 500 })
    }
}
