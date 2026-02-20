'use client'

import { MessageDirection } from "@prisma/client"

type Message = {
    id: string
    direction: MessageDirection
    from: string
    to: string
    subject: string
    body: string
    isAutonomous?: boolean
    createdAt: string
}

export function MessageTimeline({ messages }: { messages: Message[] }) {
    if (messages.length === 0) {
        return (
            <div className="text-center py-10 bg-gray-50 rounded-lg border border-dashed">
                <p className="text-gray-500">No messages yet.</p>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {messages.map((msg) => (
                <div
                    key={msg.id}
                    className={`flex flex-col ${msg.direction === 'OUTBOUND' ? 'items-end' : 'items-start'}`}
                >
                    <div
                        className={`max-w-[80%] rounded-lg p-4 border ${msg.direction === 'OUTBOUND'
                            ? 'bg-blue-50 border-blue-100'
                            : 'bg-white border-gray-200 shadow-sm'
                            }`}
                    >
                        <div className="flex justify-between items-center mb-2 gap-4">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                                    {msg.direction === 'OUTBOUND' ? 'You sent' : 'Received'}
                                </span>
                                {msg.isAutonomous && (
                                    <span className="bg-purple-100 text-purple-700 text-[10px] font-bold px-2 py-0.5 rounded border border-purple-200">
                                        AUTO
                                    </span>
                                )}
                            </div>
                            <span className="text-xs text-gray-400">
                                {new Date(msg.createdAt).toISOString().replace('T', ' ').substring(0, 16)}
                            </span>
                        </div>

                        <div className="mb-2">
                            <p className="text-xs text-gray-500">From: {msg.from}</p>
                            <p className="text-sm font-bold text-gray-800">{msg.subject}</p>
                        </div>

                        <div className="text-sm text-gray-700 whitespace-pre-wrap">
                            {msg.body}
                        </div>
                        {msg.isAutonomous && (
                            <div className="mt-2 text-xs text-gray-500 italic border-t pt-2 border-gray-100 flex items-center gap-1.5">
                                <svg className="w-3 h-3 text-purple-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                </svg>
                                This message was auto-sent because similar Spotify cases usually succeed at this stage.
                            </div>
                        )}
                    </div>
                </div>
            ))}
        </div>
    )
}
