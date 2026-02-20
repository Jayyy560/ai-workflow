
import { getCurrentUserOrThrow, AuthenticationError } from "@/lib/auth-helper"
import prisma from "@/lib/prisma"
import { NextResponse } from "next/server"
import { z } from "zod"

const updateAutonomySchema = z.object({
    isAutonomous: z.boolean()
})

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const user = await getCurrentUserOrThrow()
        const { id: caseId } = await params
        const body = await req.json()
        const { isAutonomous } = updateAutonomySchema.parse(body)

        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId }
        })

        if (!disputeCase || disputeCase.userId !== user.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
        }

        // Update Case
        const updated = await prisma.case.update({
            where: { id: caseId },
            data: { isAutonomous }
        })

        // Also update User default if they enable it? 
        // For now, let's keep them separate or aligned. 
        // If enabling for a case, user must have global enabled.
        if (isAutonomous) {
            await prisma.user.update({
                where: { id: user.id },
                data: { autoSendEnabled: true }
            })
        }

        return NextResponse.json(updated)

    } catch (error) {
        if (error instanceof AuthenticationError) {
            return NextResponse.json({ error: error.message }, { status: 401 })
        }
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}
