
import { CompanyPlaybook, PlaybookContext, PlaybookResult, PlaybookConfig, PlaybookRule, ESCALATION } from "./types"
import { PlaybookAction, MessageClassification } from "@prisma/client"

const SpotifyRules: PlaybookRule[] = [
    {
        id: "SPOTIFY_POLICY_DENIAL_FIRST",
        trigger: "POLICY_DENIAL",
        condition: (ctx) => {
            const denialCount = ctx.history.filter(m => m.classification === "POLICY_DENIAL").length
            return denialCount === 0 // 0 previous denials in history means this is the first one
        },
        action: "WAIT",
        reason: "First Policy Denial: Standard automated denial. Reiterate facts politely.",
        escalationDelta: 0
    },
    {
        id: "SPOTIFY_POLICY_DENIAL_SECOND",
        trigger: "POLICY_DENIAL",
        condition: (ctx) => {
            const denialCount = ctx.history.filter(m => m.classification === "POLICY_DENIAL").length
            return denialCount >= 1 // Already had one, so this is second+
        },
        action: "ESCALATE",
        reason: "Second Policy Denial: Automated replies exhausted. Escalation required.",
        escalationDelta: 1
    },
    {
        id: "SPOTIFY_REQUEST_INFO",
        trigger: "REQUEST_INFO",
        action: "PROVIDE_EVIDENCE",
        reason: "Merchant requested information. Provide evidence immediately.",
        escalationDelta: 0
    },
    {
        id: "SPOTIFY_STALL_7_DAYS",
        trigger: "GENERIC_STALL",
        condition: (ctx) => {
            const lastMessage = ctx.history[ctx.history.length - 1]
            if (!lastMessage) return false
            const days = (new Date().getTime() - new Date(lastMessage.createdAt).getTime()) / (1000 * 60 * 60 * 24)
            return days > 7
        },
        action: "ESCALATE",
        reason: "Stall tactics detected (>7 days). Escalating tone.",
        escalationDelta: 1
    },
    {
        id: "SPOTIFY_STALL_STANDARD",
        trigger: "GENERIC_STALL",
        condition: (ctx) => true, // Fallback for stall < 7 days
        action: "WAIT",
        reason: "Generic stall. Wait for standard processing.",
        escalationDelta: 0
    },
    {
        id: "SPOTIFY_PARTIAL_REFUND",
        trigger: "PARTIAL_REFUND",
        action: "ACCEPT_PARTIAL",
        reason: "Partial refund offered. Evaluate/Accept.",
        escalationDelta: 0
    }
]

export const SpotifyPlaybook: CompanyPlaybook = {
    config: {
        companyId: "SPOTIFY",
        version: "v2",
        rules: SpotifyRules
    },

    evaluate(context: PlaybookContext, inboundClassification: MessageClassification): PlaybookResult {
        // 1. Find matching rule
        const rule = this.config.rules.find(r => {
            if (r.trigger !== inboundClassification) return false
            if (r.condition && !r.condition(context)) return false
            return true
        })

        if (!rule) {
            return {
                nextAction: "NONE",
                reason: "No matching playbook rule found.",
                escalationLevelDelta: 0
            }
        }

        // 2. Calculate Escalation (Bounded & Monotonic)
        // Monotonic: We strictly ADD delta. We don't support negative delta yet.
        // Bounded: Max level 3 (FINAL).
        const MAX_ESCALATION = ESCALATION.FINAL
        const proposedLevel = context.currentEscalationLevel + rule.escalationDelta
        const finalLevel = Math.min(proposedLevel, MAX_ESCALATION)
        const actualDelta = finalLevel - context.currentEscalationLevel

        return {
            nextAction: rule.action,
            reason: rule.reason,
            escalationLevelDelta: actualDelta,
            ruleId: rule.id
        }
    }
}
