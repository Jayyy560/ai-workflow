import { MessageClassification, PlaybookAction } from "@prisma/client"

export interface PlaybookContext {
    caseType: string
    history: {
        direction: "INBOUND" | "OUTBOUND"
        classification?: MessageClassification | null
        playbookAction?: PlaybookAction | null
        createdAt: Date
    }[]
    currentEscalationLevel: number
}

export interface PlaybookResult {
    nextAction: PlaybookAction
    reason: string
    escalationLevelDelta: number
    ruleId?: string
}

export interface PlaybookRule {
    id: string
    trigger: MessageClassification
    condition?: (context: PlaybookContext) => boolean
    action: PlaybookAction
    reason: string
    escalationDelta: number
}

export interface PlaybookConfig {
    companyId: string
    version: string
    rules: PlaybookRule[]
}

export interface CompanyPlaybook {
    config: PlaybookConfig
    evaluate(context: PlaybookContext, inboundClassification: MessageClassification): PlaybookResult
}

export const ESCALATION = {
    INITIAL: 0,
    STANDARD: 1,
    HIGH: 2,
    FINAL: 3
} as const
