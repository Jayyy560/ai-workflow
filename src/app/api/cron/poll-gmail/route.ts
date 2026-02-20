import { pollGmailForReplies } from "@/workers/gmail-poller"
import { NextResponse } from "next/server"

export async function GET() {
    // In production, verify a CRON_SECRET header here.
    try {
        const results = await pollGmailForReplies()
        return NextResponse.json({ success: true, results })
    } catch (error) {
        console.error("Polling failed:", error)
        return NextResponse.json({ success: false, error: String(error) }, { status: 500 })
    }
}
