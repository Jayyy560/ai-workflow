import { auth } from "@/auth"
import prisma from "@/lib/prisma"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { EvidenceSection } from "@/components/evidence-section"
import { MessageTimeline } from "@/components/message-timeline"
import { MessageComposer } from "@/components/message-composer"
import { AutonomyStatusBanner } from "@/components/autonomy-status-banner"


export default async function CaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const session = await auth()
    if (!session) redirect("/api/auth/signin")

    const { id } = await params

    const disputeCase = await prisma.case.findUnique({
        where: { id },
        include: {
            user: true,
            messages: {
                orderBy: { createdAt: 'asc' }
            }
        }
    })

    if (!disputeCase) notFound()

    if (disputeCase.user.email !== session.user?.email) {
        // Basic protection
        return <div>Unauthorized</div>
    }

    // --- Playbook Logic ---
    let suggestion = null
    let reason = null
    const lastInbound = disputeCase.messages
        .filter((m) => m.direction === 'INBOUND')
        .pop()

    if (lastInbound && (lastInbound as any).classification) {
        const { SpotifyPlaybook } = await import("@/lib/playbooks/spotify")
        const context = {
            caseType: disputeCase.type,
            currentEscalationLevel: disputeCase.escalationLevel, // Cast if needed but runtime should be fine
            history: disputeCase.messages.map(m => ({
                direction: m.direction,
                classification: (m as any).classification,
                playbookAction: (m as any).playbookAction,
                createdAt: m.createdAt
            }))
        }
        const result = SpotifyPlaybook.evaluate(context as any, (lastInbound as any).classification)
        suggestion = (lastInbound as any).playbookAction || result.nextAction
        reason = result.reason
    }
    // --- End Playbook Logic ---

    return (
        <div className="max-w-3xl mx-auto py-10">
            <Link href="/dashboard" className="text-blue-600 hover:underline mb-4 inline-block">&larr; Back to Dashboard</Link>

            <div className="bg-white rounded-lg shadow border overflow-hidden">
                <div className="bg-gray-50 p-6 border-b flex justify-between items-center">
                    <div>
                        <h1 className="text-2xl font-bold">{disputeCase.type.replace(/_/g, ' ')} Dispute</h1>
                        <p className="text-sm text-gray-500">Case ID: {disputeCase.id}</p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                        <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                            {disputeCase.status}
                        </span>
                        {suggestion && (
                            <span className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-medium border border-yellow-200">
                                Typical Next Step: {suggestion.replace(/_/g, ' ')}
                            </span>
                        )}
                        {/* Day 19-22: Autonomy Settings removed in favor of Status Banner */}
                    </div>
                </div>

                <div className="p-6 space-y-6">

                    <AutonomyStatusBanner
                        caseId={disputeCase.id}
                        isAutonomous={disputeCase.isAutonomous}
                        playbookAction={suggestion || 'WAIT'}
                    />

                    <div>
                        <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">Description</h3>
                        <p className="text-gray-800 whitespace-pre-wrap">
                            {disputeCase.description || "No description provided."}
                        </p>
                    </div>

                    <EvidenceSection caseId={disputeCase.id} />

                    <div>
                        <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">Timeline</h3>
                        <div className="space-y-4">
                            <div className="flex gap-3">
                                <div className="w-2 bg-gray-200 rounded-full"></div>
                                <div>
                                    <p className="text-sm font-medium">Case Created</p>
                                    <p className="text-xs text-gray-500">{new Date(disputeCase.createdAt).toISOString().replace('T', ' ').substring(0, 16)}</p>
                                </div>
                            </div>
                            {/* Placeholder for future events */}
                        </div>
                    </div>
                </div>
            </div>

            <div className="border-t p-6 bg-gray-50">
                <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-6">Conversation</h3>
                <div className="mb-8">
                    <MessageTimeline messages={disputeCase.messages as any[]} />
                </div>
                <MessageComposer
                    caseId={disputeCase.id}
                    isResolved={disputeCase.status === 'RESOLVED'}
                    jurisdiction={disputeCase.jurisdiction}
                />
            </div>
        </div>

    )
}
