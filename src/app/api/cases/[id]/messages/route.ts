import { getCurrentUserOrThrow, AuthenticationError } from "@/lib/auth-helper"
import prisma from "@/lib/prisma"
import { sendEmail } from "@/lib/email"
import { sendGmail } from "@/lib/gmail"
import { MessageDirection, MessageChannel } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"

const createMessageSchema = z.object({
    to: z.string().email(),
    subject: z.string().min(1),
    body: z.string().min(1),
    usedAiSuggestion: z.boolean().optional().default(false),
    sendMethod: z.enum(['DEFAULT', 'GMAIL']).optional().default('DEFAULT'),
    isLegalMode: z.boolean().optional().default(false)
})

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const user = await getCurrentUserOrThrow()
        const { id: caseId } = await params


        // 1. Verify Case Ownership & Status
        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId }
        })

        if (!disputeCase) {
            return NextResponse.json({ error: "Case not found" }, { status: 404 })
        }

        if (disputeCase.userId !== user.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
        }

        if (disputeCase.status === 'RESOLVED') {
            return NextResponse.json({ error: "Cannot send messages in RESOLVED case" }, { status: 400 })
        }

        // 2. Validate Input
        const body = await req.json()
        const { to, subject, body: content, usedAiSuggestion, sendMethod } = createMessageSchema.parse(body)

        // 3. Send Email
        let emailResult: { success: boolean, id?: string, error?: any }

        if (sendMethod === 'GMAIL') {
            const rawResult = await sendGmail({
                userId: user.id,
                to,
                subject,
                html: content
            })
            emailResult = { ...rawResult, id: rawResult.id || undefined }
        } else {
            const rawResult = await sendEmail({
                to,
                subject,
                html: content, // sending raw text as HTML for now, could wrap in <p>
                caseId: disputeCase.id
            })
            emailResult = { ...rawResult, id: rawResult.id || undefined }
        }

        const gmailThreadId = (emailResult as any).threadId || null
        const gmailMessageId = (emailResult as any).id || null

        if (!emailResult.success) {
            throw new Error(`Failed to send email via ${sendMethod}: ${JSON.stringify(emailResult.error)}`)
        }

        // 3a. Update Time Tracking (First Outbound)
        if (!disputeCase.firstOutboundAt) {
            await prisma.case.update({
                where: { id: caseId },
                data: { firstOutboundAt: new Date() }
            })
        }

        // 4. Store Message
        const message = await prisma.message.create({
            data: {
                caseId: disputeCase.id,
                direction: MessageDirection.OUTBOUND,
                channel: MessageChannel.EMAIL,
                from: sendMethod === 'GMAIL' ? (user.email || "gmail-user") : (user.email || "user@example.com"),
                to,
                subject,
                body: content,
                sentAt: new Date(),
                usedAiSuggestion,
                sentVia: sendMethod === 'GMAIL' ? 'OAUTH' : 'SYSTEM',
                isAutonomous: false,
                isLegalMode: body.isLegalMode,
                gmailMessageId,
                gmailThreadId
            }
        })

        return NextResponse.json(message, { status: 201 })

    } catch (error) {
        if (error instanceof AuthenticationError) {
            return NextResponse.json({ error: error.message }, { status: 401 })
        }
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: error.issues }, { status: 400 })
        }
        console.error("Send Message Error:", error)
        return NextResponse.json({ error: error instanceof Error ? error.message : "Internal Server Error" }, { status: 500 })
    }
}

export async function GET(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const user = await getCurrentUserOrThrow()
        const { id: caseId } = await params

        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId }
        })

        if (!disputeCase || disputeCase.userId !== user.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
        }

        const messages = await prisma.message.findMany({
            where: { caseId },
            orderBy: { createdAt: 'asc' } // Oldest first (timeline view)
        })

        return NextResponse.json(messages)

    } catch (error) {
        // ... auth error handling ...
        return NextResponse.json({ error: "Error" }, { status: 500 })
    }
}
