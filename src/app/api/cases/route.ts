import { getCurrentUserOrThrow, AuthenticationError } from "@/lib/auth-helper"
import prisma from "@/lib/prisma"
import { NextResponse } from "next/server"
import { z, ZodError } from "zod"
import { CaseType, CaseStatus } from "@prisma/client"

// Strict schema matching DB enums
const createCaseSchema = z.object({
    type: z.nativeEnum(CaseType),
    description: z.string().optional(),
    jurisdiction: z.string().optional(),
    isAutonomous: z.boolean().optional().default(true),
    caseMetadata: z.any().optional() // Allow pass-through
})

export async function POST(req: Request) {
    try {
        const user = await getCurrentUserOrThrow()
        const body = await req.json()
        const { type, description, jurisdiction, isAutonomous, caseMetadata } = createCaseSchema.parse(body)

        // Ensure user enabled autonomy if requested
        if (isAutonomous) {
            await prisma.user.update({
                where: { id: user.id },
                data: { autoSendEnabled: true }
            })
        }

        let internalDisputeType = undefined
        const companyString = (type as string) === 'AMAZON_ORDER_DISPUTE' ? 'AMAZON' : 'SPOTIFY'

        // Amazon Auto-Classification
        if (companyString === 'AMAZON' && caseMetadata) {
            const { AmazonPlaybook } = await import("@/lib/playbooks/amazon")
            internalDisputeType = AmazonPlaybook.classifyDisputeType(caseMetadata, description || "")
        }

        const newCase = await prisma.case.create({
            data: {
                userId: user.id,
                type,
                status: CaseStatus.DRAFT,
                description,
                jurisdiction: jurisdiction || "US",
                isAutonomous,
                caseMetadata: caseMetadata,
                internalDisputeType: internalDisputeType,
                companyString
            }
        })

        return NextResponse.json(newCase, { status: 201 })
    } catch (error) {
        if (error instanceof AuthenticationError) {
            return NextResponse.json({ error: error.message }, { status: 401 })
        }
        if (error instanceof ZodError) {
            return NextResponse.json({ error: (error as any).errors }, { status: 400 })
        }
        console.error("Create Case Error:", error)
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}

export async function GET(req: Request) {
    try {
        const user = await getCurrentUserOrThrow()

        const cases = await prisma.case.findMany({
            where: { userId: user.id },
            orderBy: { createdAt: 'desc' }
        })

        return NextResponse.json(cases)
    } catch (error) {
        if (error instanceof AuthenticationError) {
            return NextResponse.json({ error: error.message }, { status: 401 })
        }
        console.error("Get Cases Error:", error)
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}
