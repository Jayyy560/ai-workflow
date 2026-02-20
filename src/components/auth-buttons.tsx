"use client"
import { signIn, signOut } from "next-auth/react"

export function SignIn({ provider, ...props }: { provider?: string } & React.ComponentPropsWithRef<"button">) {
    return (
        <button onClick={() => signIn(provider)} {...props}>
            Sign In
        </button>
    )
}

export function SignOut(props: React.ComponentPropsWithRef<"button">) {
    return (
        <button onClick={() => signOut()} {...props}>
            Sign Out
        </button>
    )
}
