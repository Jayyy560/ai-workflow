import prisma from "@/lib/prisma"
import { MessageDirection, MessageChannel } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"

// Generic Webhook Schema (simplified for simulation)
const inboundEmailSchema = z.object({
    from: z.string().email(),
    to: z.string(), // e.g. "case+cl......@inbound.domain.com"
    subject: z.string(),
    text: z.string(),
    html: z.string().optional(),
})

export async function POST(req: Request) {
    try {
        // 1. Verify Secret (simulation)
        // In prod, check strictly provider specific signatures
        const signature = req.headers.get("x-webhook-signature")
        // if (signature !== process.env.EMAIL_WEBHOOK_SECRET) ...

        const body = await req.json()

        // 2. Parse Payload
        const result = inboundEmailSchema.safeParse(body)
        if (!result.success) {
            return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
        }
        const { from, to, subject, text } = result.data

        // 3. Extract Case ID from "to" address
        // Expected format: case+<cuid>@... or <cuid>@...
        const match = to.match(/case\+([a-zA-Z0-9]+)@/) || to.match(/^([a-zA-Z0-9]+)@/)

        if (!match || !match[1]) {
            console.warn("Could not extract case ID from:", to)
            // Return 200 to prevent provider retries on "bad user input"
            return NextResponse.json({ ignored: true })
        }

        const caseId = match[1]

        // 4. Verify Case Exists
        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId }
        })

        if (!disputeCase) {
            console.warn("Case not found:", caseId)
            return NextResponse.json({ error: "Case not found" }, { status: 404 })
        }

        // 5. Store Message
        await prisma.message.create({
            data: {
                caseId: disputeCase.id,
                direction: MessageDirection.INBOUND,
                channel: MessageChannel.EMAIL,
                from,
                to,
                subject,
                body: text, // Prefer text for simple storage, html could be added if needed
                receivedAt: new Date(),
                rawPayload: body as any
            }
        })

        return NextResponse.json({ success: true })

    } catch (error) {
        console.error("Inbound Webhook Error:", error)
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}
