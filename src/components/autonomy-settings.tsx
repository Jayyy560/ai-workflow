
'use client'

import { useState } from "react"
import { useRouter } from "next/navigation"

export function AutonomySettings({ initialEnabled }: { initialEnabled: boolean }) {
    const [enabled, setEnabled] = useState(initialEnabled)
    const [loading, setLoading] = useState(false)
    const router = useRouter()

    async function toggleAutonomy() {
        setLoading(true)
        try {
            const newState = !enabled
            const res = await fetch("/api/user/autonomy", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ enabled: newState })
            })

            if (!res.ok) throw new Error("Failed to update settings")

            const data = await res.json()
            setEnabled(data.enabled)
            router.refresh()
        } catch (error) {
            console.error(error)
            alert("Failed to update autonomy settings")
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="flex items-center gap-2 mt-2">
            <button
                onClick={toggleAutonomy}
                disabled={loading}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors
                    ${enabled
                        ? 'bg-purple-100 text-purple-800 border-purple-200 hover:bg-purple-200'
                        : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'}
                `}
            >
                <div className={`w-2 h-2 rounded-full ${enabled ? 'bg-purple-500' : 'bg-gray-400'}`}></div>
                {enabled ? 'Autonomy Enabled' : 'Enable Autonomy'}
            </button>
            {enabled && (
                <span className="text-[10px] text-gray-400">
                    Will auto-send first message
                </span>
            )}
        </div>
    )
}
