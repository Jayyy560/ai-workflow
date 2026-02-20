'use client'

import { signIn } from "next-auth/react"
import { useState } from "react"
import { Mail } from "lucide-react"

export function GmailConnectButton({ isConnected }: { isConnected: boolean }) {
    const [isLoading, setIsLoading] = useState(false)

    const handleConnect = async () => {
        setIsLoading(true)
        // Request specific scopes for Gmail
        await signIn("google", {
            callbackUrl: "/dashboard",
            redirect: true,
        })
    }

    if (isConnected) {
        return (
            <div className="flex items-center gap-2 px-3 py-2 bg-green-50 text-green-700 rounded-md border border-green-200 text-sm">
                <Mail className="w-4 h-4" />
                <span className="font-medium">Gmail Connected</span>
                <span className="text-xs text-green-600">(Ready to send)</span>
            </div>
        )
    }

    return (
        <div className="flex flex-col gap-2">
            <button
                onClick={handleConnect}
                disabled={isLoading}
                className="flex items-center gap-2 px-4 py-2 bg-white text-gray-700 hover:bg-gray-50 border border-gray-300 rounded-md text-sm font-medium transition-colors shadow-sm"
            >
                <Mail className="w-4 h-4 text-red-500" />
                {isLoading ? "Connecting..." : "Connect Gmail"}
            </button>
            <p className="text-xs text-gray-500 max-w-xs">
                Allows sending disputes from your own address. We do NOT read your emails.
            </p>
        </div>
    )
}
