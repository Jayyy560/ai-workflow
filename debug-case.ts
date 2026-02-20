
import prisma from "./src/lib/prisma.ts"
import { evaluateAutonomyAction } from "./src/lib/autonomy/service.ts"

async function main() {
    const disputeCase = await prisma.case.findFirst({
        orderBy: { createdAt: 'desc' },
        include: { messages: true, user: true, evidence: true }
    })

    if (!disputeCase) {
        console.log("No cases found")
        return
    }

    console.log("=== LATEST CASE ===")
    console.log(`ID: ${disputeCase.id}`)
    console.log(`User: ${disputeCase.user.email}`)
    console.log(`Valid Autonomy? User: ${disputeCase.user.autoSendEnabled}, Case: ${disputeCase.isAutonomous}`)
    console.log(`Jurisdiction: ${disputeCase.jurisdiction}`)
    console.log(`Evidence Count: ${disputeCase.evidence.length}`)

    console.log("\n=== MESSAGES ===")
    disputeCase.messages.forEach(m => {
        console.log(`[${m.direction}] ${m.id} (${m.createdAt.toISOString()})`)
        console.log(`   Type: ${m.classification || 'N/A'}`)
        console.log(`   Action: ${m.playbookAction || 'N/A'}`)
        console.log(`   AutonomyReason: ${m.autonomyReason || 'N/A'}`)
        console.log(`   Snippet: ${m.body.substring(0, 50)}...`)
    })

    const lastInbound = disputeCase.messages
        .filter(m => m.direction === 'INBOUND')
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]

    if (lastInbound) {
        console.log("\n=== EVALUATION TEST ===")
        // Mock classification/action from the message or re-derive
        const classification = lastInbound.classification || 'OTHER'
        const action = lastInbound.playbookAction || 'WAIT'

        console.log(`Class: ${classification}, Action: ${action}`)
        const evaluation = await evaluateAutonomyAction(disputeCase.id, action, classification)
        console.log("Evaluation Result:", evaluation)
    } else {
        console.log("\nNo INBOUND messages found to evaluate.")
    }
}

main()
    .catch(e => console.error(e))
    .finally(async () => {
        await prisma.$disconnect()
    })
