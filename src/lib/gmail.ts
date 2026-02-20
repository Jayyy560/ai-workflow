import { getGmailClient } from "./google-auth"

interface GmailSendParams {
    userId: string
    to: string
    subject: string
    html: string
    threadId?: string
    attachments?: {
        filename: string
        contentType: string
        content: string // base64 encoded content
    }[]
}

export async function sendGmail({ userId, to, subject, html, threadId, attachments = [] }: GmailSendParams) {
    const gmail = await getGmailClient(userId)

    // Construct MIME message
    const boundary = "foo_bar_baz"
    const messageParts = [
        `From: "Me" <me>`, // Gmail API ignores this and uses authenticated user, but useful for MIME validity
        `To: ${to}`,
        `Subject: ${subject}`,
        `MIME-Version: 1.0`,
        `Content-Type: multipart/mixed; boundary="${boundary}"`,
        ``,
        `--${boundary}`,
        `Content-Type: text/html; charset="UTF-8"`,
        `Content-Transfer-Encoding: quoted-printable`,
        ``,
        html,
        ``
    ]

    // Attachments
    for (const att of attachments) {
        messageParts.push(`--${boundary}`)
        messageParts.push(`Content-Type: ${att.contentType}; name="${att.filename}"`)
        messageParts.push(`Content-Disposition: attachment; filename="${att.filename}"`)
        messageParts.push(`Content-Transfer-Encoding: base64`)
        messageParts.push(``)
        messageParts.push(att.content)
        messageParts.push(``)
    }

    messageParts.push(`--${boundary}--`)

    const rawMessage = messageParts.join("\r\n")
    const encodedMessage = Buffer.from(rawMessage)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')

    try {
        const res = await Promise.race([
            gmail.users.messages.send({
                userId: 'me',
                requestBody: {
                    raw: encodedMessage,
                    threadId
                }
            }),
            new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error("Gmail API Timed Out (>10s)")), 10000)
            )
        ])

        return { success: true, id: (res as any).data.id, threadId: (res as any).data.threadId }
    } catch (error) {
        console.error("Gmail Send Error:", error)
        return { success: false, error }
    }
}
