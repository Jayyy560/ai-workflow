import { google } from 'googleapis'
import prisma from '@/lib/prisma'

export async function getGmailClient(userId: string) {
    // 1. Get Accounts
    const account = await prisma.account.findFirst({
        where: {
            userId,
            provider: 'google'
        }
    })

    if (!account) {
        throw new Error("No Google account connected")
    }

    if (!account.refresh_token) {
        throw new Error("No refresh token available. Re-connect Google account.")
    }

    const oauth2Client = new google.auth.OAuth2(
        process.env.AUTH_GOOGLE_ID,
        process.env.AUTH_GOOGLE_SECRET
    )

    oauth2Client.setCredentials({
        access_token: account.access_token,
        refresh_token: account.refresh_token,
        expiry_date: (account.expires_at || 0) * 1000 // Prisma stores seconds, Google expects ms
    })

    // 2. Check Expiry & Refresh
    // googleapis handles auto-refresh if refresh_token is present, 
    // BUT we need to save the new token back to DB if it changes.

    // We can force a check or just let it handle it. 
    // To ensure persistence, we listen to the 'tokens' event or manually check.
    // For a stateless serverless environment, better to manually check validity or wrap getAccessToken.

    const isExpired = Date.now() > (account.expires_at || 0) * 1000 - 60000 // 1 min buffer

    if (isExpired) {
        console.log("Token expired, refreshing...")
        try {
            const { credentials } = await oauth2Client.refreshAccessToken()

            // Save new tokens to DB
            await prisma.account.update({
                where: {
                    provider_providerAccountId: {
                        provider: 'google',
                        providerAccountId: account.providerAccountId
                    }
                },
                data: {
                    access_token: credentials.access_token,
                    // refresh_token MIGHT be rotated, usually it persists. 
                    // If google sends a new one, save it.
                    refresh_token: credentials.refresh_token ?? account.refresh_token,
                    expires_at: Math.floor((credentials.expiry_date || Date.now()) / 1000),
                    token_type: credentials.token_type,
                    id_token: credentials.id_token
                }
            })

            oauth2Client.setCredentials(credentials)
        } catch (error) {
            console.error("Failed to refresh token:", error)
            throw new Error("Failed to refresh Google token")
        }
    }

    return google.gmail({ version: 'v1', auth: oauth2Client })
}
