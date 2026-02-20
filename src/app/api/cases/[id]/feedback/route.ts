
import { getCurrentUserOrThrow } from "@/lib/auth-helper"
import prisma from "@/lib/prisma"
import { NextResponse } from "next/server"
import { z } from "zod"

const feedbackSchema = z.object({
    satisfied: z.boolean(),
    note: z.string().optional()
})

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const user = await getCurrentUserOrThrow()
        const { id: caseId } = await params

        const body = await req.json()
        const { satisfied, note } = feedbackSchema.parse(body)

        // 1. Verify Case
        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId }
        })

        if (!disputeCase) return NextResponse.json({ error: "Case not found" }, { status: 404 })
        if (disputeCase.userId !== user.id) return NextResponse.json({ error: "Unauthorized" }, { status: 403 })

        // 2. Create Feedback
        // Check if exists first? Schema says outcome unique, strict 1:1. 
        // We'll upsert to be safe/allow simple editing.
        const feedback = await prisma.feedback.upsert({
            where: { caseId },
            update: {
                satisfied,
                note
            },
            create: {
                caseId,
                satisfied,
                note
            }
        })

        return NextResponse.json({ feedback }, { status: 200 })

    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: error.issues }, { status: 400 })
        }
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}
