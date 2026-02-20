import { getCurrentUserOrThrow, AuthenticationError } from "@/lib/auth-helper"
import prisma from "@/lib/prisma"
import { saveFile } from "@/lib/storage"
import { EvidenceType } from "@prisma/client"
import { NextResponse } from "next/server"

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const user = await getCurrentUserOrThrow()
        const { id: caseId } = await params

        // Verify case ownership
        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId }
        })

        if (!disputeCase) {
            return NextResponse.json({ error: "Case not found" }, { status: 404 })
        }

        if (disputeCase.userId !== user.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
        }

        const formData = await req.formData()
        const file = formData.get("file") as File

        if (!file) {
            return NextResponse.json({ error: "No file uploaded" }, { status: 400 })
        }

        // 1. Guardrail: Max File Size (10MB)
        const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
        if (file.size > MAX_FILE_SIZE) {
            return NextResponse.json({ error: "File size exceeds 10MB limit" }, { status: 400 })
        }

        // 2. Guardrail: Max Evidence Count (10)
        const evidenceCount = await prisma.evidence.count({
            where: { caseId: disputeCase.id }
        })

        if (evidenceCount >= 10) {
            return NextResponse.json({ error: "Maximum of 10 evidence files allowed per case" }, { status: 400 })
        }

        // 3. Save File (using abstraction)
        const { fileUrl, fileType } = await saveFile(file)

        // 4. Save DB Record & Auto-advance Status
        // Transaction ensures both happen or neither
        const [evidence] = await prisma.$transaction([
            prisma.evidence.create({
                data: {
                    caseId: disputeCase.id,
                    fileName: file.name,
                    fileUrl: fileUrl,
                    fileType: fileType,
                    rawMimeType: file.type,
                }
            }),
            prisma.case.update({
                where: { id: disputeCase.id },
                data: {
                    // Only advance to ACTIVE if currently DRAFT
                    status: disputeCase.status === 'DRAFT' ? 'ACTIVE' : undefined
                }
            })
        ])

        // 5. Attempt Autonomous Send
        // We trigger this here functionality-wise, but we don't block the response on it strictly,
        // although awaiting it ensures we can return the status.
        // Given it's a "First message", immediate feedback is good.
        let autoSendResult = null
        try {
            const { performAutonomousSend } = await import("@/lib/autonomy/service")
            autoSendResult = await performAutonomousSend(disputeCase.id)
        } catch (e) {
            console.error("Autonomy trigger failed:", e)
        }

        return NextResponse.json({ ...evidence, autoSendResult }, { status: 201 })

    } catch (error) {
        if (error instanceof AuthenticationError) {
            return NextResponse.json({ error: error.message }, { status: 401 })
        }
        console.error("Upload Evidence Error:", error)
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}

export async function GET(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const user = await getCurrentUserOrThrow()
        const { id: caseId } = await params

        // Verify case ownership
        const disputeCase = await prisma.case.findUnique({
            where: { id: caseId }
        })

        if (!disputeCase) {
            return NextResponse.json({ error: "Case not found" }, { status: 404 })
        }

        if (disputeCase.userId !== user.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
        }

        const evidence = await prisma.evidence.findMany({
            where: { caseId: disputeCase.id },
            orderBy: { uploadedAt: 'desc' }
        })

        return NextResponse.json(evidence)

    } catch (error) {
        if (error instanceof AuthenticationError) {
            return NextResponse.json({ error: error.message }, { status: 401 })
        }
        console.error("List Evidence Error:", error)
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}
