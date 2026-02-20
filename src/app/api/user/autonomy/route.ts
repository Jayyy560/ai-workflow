
import { getCurrentUserOrThrow, AuthenticationError } from "@/lib/auth-helper"
import prisma from "@/lib/prisma"
import { NextResponse } from "next/server"
import { z } from "zod"

const updateSchema = z.object({
    enabled: z.boolean()
})

export async function GET(req: Request) {
    try {
        const user = await getCurrentUserOrThrow()

        // Fetch fresh user data to get settings
        const dbUser = await prisma.user.findUnique({
            where: { id: user.id },
            select: { autoSendEnabled: true }
        })

        if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 })

        return NextResponse.json({ enabled: dbUser.autoSendEnabled })
    } catch (error) {
        if (error instanceof AuthenticationError) {
            return NextResponse.json({ error: error.message }, { status: 401 })
        }
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}

export async function POST(req: Request) {
    try {
        const user = await getCurrentUserOrThrow()
        const body = await req.json()
        const { enabled } = updateSchema.parse(body)

        const updatedUser = await prisma.user.update({
            where: { id: user.id },
            data: { autoSendEnabled: enabled }
        })

        return NextResponse.json({ enabled: updatedUser.autoSendEnabled })
    } catch (error) {
        if (error instanceof AuthenticationError) {
            return NextResponse.json({ error: error.message }, { status: 401 })
        }
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: error.issues }, { status: 400 })
        }
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}
