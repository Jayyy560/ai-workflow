'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface Props {
    caseId: string
    isAutonomous: boolean
    playbookAction: string // e.g., 'WAIT', 'ESCALATE', 'PROVIDE_EVIDENCE', 'REITERATE_FACTS'
}

export function AutonomyStatusBanner({ caseId, isAutonomous, playbookAction }: Props) {
    const router = useRouter()
    const [loading, setLoading] = useState(false)

    // Derived State
    const isPaused = isAutonomous && ['ESCALATE', 'ACCEPT_PARTIAL', 'FULL_REFUND'].includes(playbookAction)
    const isRoutine = ['REITERATE_FACTS', 'PROVIDE_EVIDENCE', 'WAIT'].includes(playbookAction)

    // If autonomous is OFF, show nothing or "Manual Mode"? 
    // Prompt says: "Change the primary CTA... To: Start dispute — we’ll handle it"
    // So for manual cases, maybe we show "Enable Autonomy"?
    // But for active autonomous cases, we show the banner.

    if (!isAutonomous) {
        return (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 flex justify-between items-center mb-6">
                <div className="text-gray-600 text-sm">
                    Autopilot is <strong>OFF</strong>. You are handling this case manually.
                </div>
                <button
                    onClick={() => toggleAutonomy(true)}
                    disabled={loading}
                    className="text-blue-600 hover:underline text-sm font-medium"
                >
                    {loading ? "..." : "Enable Autopilot"}
                </button>
            </div>
        )
    }

    async function toggleAutonomy(enabled: boolean) {
        setLoading(true)
        try {
            await fetch(`/api/cases/${caseId}/autonomy`, { // We need to create this route or use existing update
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ isAutonomous: enabled })
            })
            router.refresh()
        } catch (err) {
            console.error(err)
        } finally {
            setLoading(false)
        }
    }

    if (isPaused) {
        return (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex justify-between items-center mb-6 animate-pulse-slow">
                <div className="flex items-center gap-3">
                    <div className="h-3 w-3 bg-yellow-400 rounded-full animate-pulse"></div>
                    <div>
                        <h4 className="text-sm font-bold text-yellow-800">🟡 Input Required</h4>
                        <p className="text-xs text-yellow-700 mt-1">
                            The AI paused because the next step is risky ({playbookAction}). Please review and send manually.
                        </p>
                    </div>
                </div>
                <button
                    onClick={() => toggleAutonomy(false)} // "Stop Handling"
                    disabled={loading}
                    className="px-3 py-1 bg-white border border-yellow-300 text-yellow-800 text-xs rounded hover:bg-yellow-100"
                >
                    Stop Autopilot
                </button>
            </div>
        )
    }

    return (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex justify-between items-center mb-6">
            <div className="flex items-center gap-3">
                <div className="h-3 w-3 bg-green-500 rounded-full animate-pulse"></div>
                <div>
                    <h4 className="text-sm font-bold text-green-800">🟢 AI is handling this case</h4>
                    <p className="text-xs text-green-700 mt-1">
                        We'll reply to routine messages automatically. You'll be notified if we need you.
                    </p>
                </div>
            </div>
            <button
                onClick={() => toggleAutonomy(false)}
                disabled={loading}
                className="px-4 py-2 bg-white border border-green-300 text-green-700 text-xs font-semibold rounded shadow-sm hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors"
            >
                Stop Handling
            </button>
        </div>
    )
}
