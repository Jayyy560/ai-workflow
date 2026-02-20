
import { NextResponse } from "next/server"
import prisma from "@/lib/prisma"
import { evaluateAutonomyAction } from "@/lib/autonomy/service"

export async function GET() {
    try {
        const disputeCase = await prisma.case.findFirst({
            orderBy: { createdAt: 'desc' },
            include: { messages: true, user: { include: { accounts: true } }, evidence: true }
        })

        if (!disputeCase) return NextResponse.json({ error: "No case found" })

        const lastInbound = disputeCase.messages
            .filter(m => m.direction === 'INBOUND')
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]

        let evaluation = null
        if (lastInbound) {
            const action = lastInbound.playbookAction || 'WAIT'
            const classification = lastInbound.classification || 'OTHER'
            evaluation = await evaluateAutonomyAction(disputeCase.id, action as string, classification as string)
        }

        return NextResponse.json({
            caseId: disputeCase.id,
            isAutonomous: disputeCase.isAutonomous,
            userAutoSend: disputeCase.user.autoSendEnabled,
            accounts: disputeCase.user.accounts,
            jurisdiction: disputeCase.jurisdiction,
            messages: disputeCase.messages.map(m => ({
                id: m.id,
                direction: m.direction,
                classification: m.classification,
                action: m.playbookAction,
                autonomyReason: m.autonomyReason
            })),
            lastInbound: lastInbound ? {
                id: lastInbound.id,
                classification: lastInbound.classification,
                action: lastInbound.playbookAction
            } : "None",
            evaluation
        })
    } catch (e) {
        return NextResponse.json({ error: String(e) }, { status: 500 })
    }
}
