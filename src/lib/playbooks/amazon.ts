
import { Message, Case } from "@prisma/client"
import { PlaybookResult, PlaybookConfig, PlaybookRule } from "./types"

type AmazonDisputeType = 'AMAZON_DNR' | 'AMAZON_LATE_DELIVERY'

interface AmazonMetadata {
    orderId: string
    itemValue: number
    deliveryStatus: 'DELIVERED' | 'IN_TRANSIT' | 'DELAYED' | 'LOST'
    promisedDate: string
    hasPhoto?: boolean
}

// Dummy rules for config compliance (we use code-based eval for now)
const AmazonRules: PlaybookRule[] = []

export const AmazonPlaybook = {
    config: {
        companyId: "AMAZON",
        version: "v1",
        rules: AmazonRules
    },

    /**
     * Determines whether it's a DNR or LATE case based on intake data.
     */
    classifyDisputeType(metadata: AmazonMetadata, description: string): AmazonDisputeType {
        // Rule 1: If marked delivered but user filed dispute -> DNR
        if (metadata.deliveryStatus === 'DELIVERED') {
            return 'AMAZON_DNR'
        }

        // Rule 2: If promised date passed -> LATE
        const promised = new Date(metadata.promisedDate)
        const now = new Date()
        if (now > promised || metadata.deliveryStatus === 'DELAYED' || metadata.deliveryStatus === 'IN_TRANSIT') {
            return 'AMAZON_LATE_DELIVERY'
        }

        // Default to Late if ambiguous (safer than claiming non-receipt)
        return 'AMAZON_LATE_DELIVERY'
    },

    evaluate(
        context: {
            caseType: string
            internalDisputeType?: string
            history: {
                direction: 'INBOUND' | 'OUTBOUND'
                classification: string
                playbookAction?: string
                createdAt: Date
            }[]
        },
        lastClassification: string
    ): PlaybookResult {
        const disputeType = (context.internalDisputeType as AmazonDisputeType) || 'AMAZON_LATE_DELIVERY'

        // --- GLOBAL AMAZON INTERRUPTS ---
        if (lastClassification === 'PARTIAL_REFUND') { // Often a $5 credit
            return { nextAction: 'ACCEPT_PARTIAL', reason: "Amazon offered partial credit/refund. User must decide.", escalationLevelDelta: 0 }
        }

        // --- DNR PLAYBOOK ---
        if (disputeType === 'AMAZON_DNR') {
            // Scene 1: First Denial ("Carrier says delivered")
            if (lastClassification === 'POLICY_DENIAL') {
                // Check history count. If it's the first time -> Reiterate.
                // If it's the second time -> Escalate.
                const previousDenials = context.history.filter(m => m.direction === 'INBOUND' && m.classification === 'POLICY_DENIAL').length
                if (previousDenials <= 1) {
                    return { nextAction: 'REITERATE_FACTS', reason: "First denial (carrier says delivered). Reiterate non-receipt politely.", escalationLevelDelta: 0 }
                } else {
                    return { nextAction: 'ESCALATE', reason: "Second denial received. Pause for supervisor.", escalationLevelDelta: 1 }
                }
            }

            // Scene 2: "Check Neighbors" (Stall)
            if (lastClassification === 'GENERIC_STALL' || lastClassification === 'REQUEST_INFO') {
                return { nextAction: 'WAIT', reason: "Amazon asked to check neighbors or wait 24h. We wait.", escalationLevelDelta: 0 }
            }

            // Scene 3: Outcome
            if (lastClassification === 'FULL_REFUND') {
                return { nextAction: 'NONE', reason: "Success! Refund issued.", escalationLevelDelta: 0 }
            }

            // Default
            return { nextAction: 'WAIT', reason: "No specific trigger. Passive wait.", escalationLevelDelta: 0 }
        }

        // --- LATE DELIVERY PLAYBOOK ---
        if (disputeType === 'AMAZON_LATE_DELIVERY') {
            // Scene 1: Item arrived late -> Demand Refund (if policy allows) or Return
            // Actually, for late delivery, we usually want a refund or credit if it missed the guarantee.

            if (lastClassification === 'POLICY_DENIAL') {
                return { nextAction: 'REITERATE_FACTS', reason: "Reiterate missed delivery date promise.", escalationLevelDelta: 0 }
            }

            if (lastClassification === 'GENERIC_STALL') {
                return { nextAction: 'WAIT', reason: "Item in transit. Wait for delivery.", escalationLevelDelta: 0 }
            }

            if (lastClassification === 'FULL_REFUND') {
                return { nextAction: 'NONE', reason: "Success.", escalationLevelDelta: 0 }
            }

            return { nextAction: 'WAIT', reason: "Waiting for update.", escalationLevelDelta: 0 }
        }

        return { nextAction: 'WAIT', reason: "Unknown state.", escalationLevelDelta: 0 }
    }
}
