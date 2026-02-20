
import 'dotenv/config'
import prisma from './src/lib/prisma'

async function main() {
    const messages = await prisma.message.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10
    })

    console.log("Recent Messages:")
    messages.forEach(m => {
        console.log(`[${m.direction}] ID: ${m.id} | GmailID: ${m.gmailMessageId} | ThreadID: ${m.gmailThreadId} | Body: ${m.body.substring(0, 50)}...`)
    })
}

main()
