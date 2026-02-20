import { auth } from "@/auth"
import prisma from "@/lib/prisma"
import { NextResponse } from "next/server"

export async function GET(
    req: Request,
    props: { params: Promise<{ id: string }> }
) {
    const params = await props.params;
    const session = await auth()
    if (!session?.user?.email) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const id = params.id

    // Verify user owns the case
    const disputeCase = await prisma.case.findUnique({
        where: { id },
        include: { user: true }
    })

    if (!disputeCase) {
        return NextResponse.json({ error: "Case not found" }, { status: 404 })
    }

    if (disputeCase.user.email !== session.user.email) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    return NextResponse.json(disputeCase)
}
