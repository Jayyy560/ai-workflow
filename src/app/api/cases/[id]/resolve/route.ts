
import { getCurrentUserOrThrow } from "@/lib/auth-helper"
import prisma from "@/lib/prisma"
import { CaseOutcome, CaseStatus } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"

const resolveSchema = z.object({
    outcome: z.nativeEnum(CaseOutcome),
    primaryRuleId: z.string().optional(),
    rationale: z.string().optional()
})

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const user = await getCurrentUserOrThrow()
        const { id: caseId } = await params

        const body = await req.json()
        const { outcome, primaryRuleId, rationale } = resolveSchema.parse(body)

        // 1. Verify Case
        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId }
        })

        if (!disputeCase) return NextResponse.json({ error: "Case not found" }, { status: 404 })
        if (disputeCase.userId !== user.id) return NextResponse.json({ error: "Unauthorized" }, { status: 403 })

        // 2. Update Case
        const updatedCase = await prisma.case.update({
            where: { id: caseId },
            data: {
                status: CaseStatus.RESOLVED,
                outcome: outcome,
                resolvedAt: new Date(),
                primaryRuleId: primaryRuleId,
                outcomeRationale: rationale
            }
        })

        // 3. Backfill Rule Executions
        // All rules fired in this case are now attributed to this final outcome
        await prisma.ruleExecution.updateMany({
            where: { caseId },
            data: {
                finalOutcome: outcome
            }
        })

        return NextResponse.json({ case: updatedCase }, { status: 200 })

    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: error.issues }, { status: 400 })
        }
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}
