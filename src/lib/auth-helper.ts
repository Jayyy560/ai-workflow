import { auth } from "@/auth"
import prisma from "@/lib/prisma"

export class AuthenticationError extends Error {
    constructor(message = "Unauthorized") {
        super(message)
        this.name = "AuthenticationError"
    }
}

export async function getCurrentUserOrThrow() {
    const session = await auth()

    if (!session?.user?.email) {
        throw new AuthenticationError()
    }

    console.log("Session Email:", session?.user?.email)

    const user = await prisma.user.findUnique({
        where: { email: session.user.email }
    })

    console.log("Found User:", user)

    if (!user) {
        throw new AuthenticationError("User not found")
    }

    return user
}
