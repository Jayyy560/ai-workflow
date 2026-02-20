import { Resend } from 'resend'

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null

interface SendEmailParams {
    to: string
    subject: string
    html: string
    caseId: string
}

export async function sendEmail({ to, subject, html, caseId }: SendEmailParams) {
    if (!resend) {
        console.log("MOCK EMAIL SEND:", { to, subject, caseId })
        return { success: true, id: 'mock-id' }
    }

    // "Ply <case+ID@inbound.domain.com>"
    const from = process.env.EMAIL_FROM || 'Dispute Agent <onboarding@resend.dev>'
    // Reply-To is critical for routing inbound
    // For now we assume a domain like inbound.example.com
    const replyTo = `case+${caseId}@inbound.resend.dev`

    try {
        const data = await resend.emails.send({
            from,
            to,
            replyTo: replyTo,
            subject,
            html,
        })
        return { success: true, id: data.data?.id }
    } catch (error) {
        console.error("Failed to send email:", error)
        return { success: false, error }
    }
}
