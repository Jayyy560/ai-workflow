import type { NextAuthConfig } from "next-auth"

export const authConfig = {
    // pages: {
    //     signIn: '/api/auth/signin',
    // },
    callbacks: {
        authorized({ auth, request: { nextUrl } }) {
            const isLoggedIn = !!auth?.user
            const isOnDashboard = nextUrl.pathname.startsWith('/dashboard') || nextUrl.pathname.startsWith('/cases')

            if (isOnDashboard) {
                if (isLoggedIn) return true
                return false // Redirects to signIn page automatically
            }
            return true
        },
    },
    providers: [], // Providers added in auth.ts
} satisfies NextAuthConfig
