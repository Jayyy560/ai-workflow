import NextAuth from "next-auth"
import { PrismaAdapter } from "@auth/prisma-adapter"
import prisma from "@/lib/prisma"
import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"
import { authConfig } from "./auth.config"

export const { handlers, auth, signIn, signOut } = NextAuth({
    ...authConfig,
    adapter: PrismaAdapter(prisma),
    providers: [
        Google({
            authorization: {
                params: {
                    scope: "openid email profile https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly",
                    access_type: "offline",
                    prompt: "consent",
                },
            },
        }),
        // Warning: Credentials provider is for dev only as it doesn't persist to DB unless logic is added.
        // For this prototype, we'll verify it works by mocking a success.
        Credentials({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "email", placeholder: "test@example.com" },
                password: { label: "Password", type: "password" }
            },
            async authorize(credentials) {
                // MOCK AUTH for Day 1 Development since no Email infrastructure
                if (credentials?.email === "test@example.com" && credentials?.password === "password") {
                    // Return a dummy user. In real app, check DB password.
                    // We must return a user object. NextAuth might try to create it in DB if using Adapter? 
                    // Creating a user on the fly for testing:

                    const user = await prisma.user.upsert({
                        where: { email: "test@example.com" },
                        update: {},
                        create: {
                            email: "test@example.com",
                            name: "Test User",
                        }
                    })
                    return user;
                }
                return null
            }
        })
    ],
    session: { strategy: "jwt" }, // Credentials provider requires JWT strategy
})
