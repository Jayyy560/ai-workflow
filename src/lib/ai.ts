
import { Message, Case } from "@prisma/client"

const OLLAMA_URL = "http://localhost:11434/api/chat"
const MODEL = "llama3"

export type EscalationSuggestion =
    | "REITERATE_FACTS"
    | "ATTACH_EVIDENCE"
    | "ASK_SUPERVISOR_REVIEW"
    | "WAIT"

interface AIResponse {
    message: {
        role: string
        content: string
    }
}

async function callOllama(messages: { role: string; content: string }[]) {
    try {
        const res = await fetch(OLLAMA_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                model: MODEL,
                messages,
                stream: false
            })
        })

        if (!res.ok) {
            throw new Error(`Ollama API error: ${res.statusText}`)
        }

        const data = await res.json() as AIResponse
        return data.message.content
    } catch (error) {
        console.error("AI Call Failed:", error)
        throw error
    }
}

export async function generateReplyDraft(
    disputeCase: Case,
    messages: Message[],
    evidenceMetadata: string[] = [],
    playbookContext?: {
        action: string
        reason: string
    },
    isLegalMode: boolean = false
): Promise<string> {

    // Safety check: Require jurisdiction if legal mode is on
    if (isLegalMode && !disputeCase.jurisdiction) {
        return "[Error] Formal Legal Escalation requires a jurisdiction to be set for this case (e.g., UK, EU, US).";
    }

    const companyString = (disputeCase as any).companyString || 'SPOTIFY' // Defend against stale types if any

    let roleDefinition = "";

    if (companyString === 'AMAZON') {
        roleDefinition = `
        You are a CALM, PERSISTENT CUSTOMER named "Jayant".
        You are writing an email TO Amazon Support.
        
        You are NOT the company.
        You are NOT helpful.
        
        USE: "I", "me", "my".
        NEVER USE: "we", "us", "our policy".
        
        TONE:
        - Calm, professional, but absolutely persistent.
        - Factual: "The tracking says X, but reality is Y."
        - Do NOT accuse them of fraud or theft.
        - Do NOT threaten lawsuits.
        - "Service Guarantee" and "Delivery Promise" are your key phrases.
        
        INCORRECT EXAMPLE:
        "You stole my money! This is fraud!"
        
        CORRECT EXAMPLE:
        "The item was marked delivered but has not arrived. I have checked with neighbors. Please issue a refund as per your delivery guarantee."`;
    } else {
        // Default (Spotify)
        roleDefinition = `
        You are a FRUSTRATED CUSTOMER named "Jayant".
        You are writing an email TO Spotify Support.
        
        You are NOT the company.
        You are NOT helpful.
        
        USE: "I", "me", "my".
        NEVER USE: "we", "us", "our policy".
        
        TONE: Firm, direct, annoyed.
        
        INCORRECT EXAMPLE (DO NOT DO THIS):
        "We apologize for the inconvenience."
        
        CORRECT EXAMPLE:
        "I am writing to dispute this charge because I cancelled last month."`;
    }

    let legalContext = "";

    if (isLegalMode) {
        const jurisdiction = disputeCase.jurisdiction;

        let statute = "applicable consumer protection laws";
        if (jurisdiction === "UK") statute = "the Consumer Rights Act 2015 (CRA)";
        if (jurisdiction === "EU") statute = "the EU Consumer Rights Directive";
        if (jurisdiction === "US_CA") statute = "California consumer protection statutes (CLRA)";
        if (jurisdiction === "IN") statute = "the Consumer Protection Act, 2019";

        roleDefinition = `
        ROLE DEFINITION (FORMAL LEGAL ESCALATION):
        
        You are a customer formally asserting their rights.
        You are NOT a lawyer. Do NOT claim to be one.
        
        TONE:
        - Formal, authoritative, dispassionate.
        - DO NOT use angry language (no "screaming").
        - Use precise, conditional phrasing: "It appears this charge violates..."
        
        LEGAL CONTEXT (${jurisdiction}):
        - Reference: ${statute}
        - Assertion: Services not provided as described/cancelled must be refunded.
        
        SAFETY RULES (STRICT):
        - NEVER threaten a lawsuit explicitly.
        - NEVER claim to be represented by counsel.
        - NEVER cite specific clause numbers (e.g. "Section 4(2)") - vague is safer.
        - ONLY state: "I am requesting resolution under ${statute}."
        `;

        legalContext = `
        LEGAL INSTRUCTION:
        - Draft this as a formal notice of dispute.
        - Explicitly request a refund under ${statute}.
        - State that previous responses have been unsatisfactory.
        `;
    }

    const systemPrompt = `
    ${roleDefinition}

    WHAT YOU MUST DO:
    1. Start with a clear statement of the problem.
    2. Reference the specific dates and amounts from the description.
    3. Clearly state what you want (e.g., "Full refund of $15.99").
    4. Keep it concise (under 150 words).
    5. Sign off simply as "Jayant".

    Case Type: ${disputeCase.type}
    Description: ${disputeCase.description}
    Evidence Available: ${evidenceMetadata.join(", ")}
    
    ${playbookContext ? `STRATEGY (FROM PLAYBOOK):
    - Suggested Action: ${playbookContext.action}
    - Reasoning: ${playbookContext.reason}
    - INSTRUCTION: The strategy above is MANDATORY. You MUST follow the suggested action.
      - If action is "ESCALATE", you MUST draft a reply that requests supervisor review.
      - If action is "PROVIDE_EVIDENCE", you MUST mention the attached evidence.` : ""}
      
    ${legalContext}

    Context:
    - [OUTBOUND] means messages YOU (the Customer) sent previously.
    - [INBOUND] means messages the Company sent to you.
    `

    const conversationHistory = messages.map(m => `[${m.direction}] ${m.body}`).join("\n")
    const userPrompt = `Read the history above and draft the next reply to the company:\n\n${conversationHistory}\n\nDraft:`

    const forbiddenPhrases = [
        "customer support team",
        "spotify support",
        "we will process refund",
        // Legal Safequards
        "i am reviewer",
        "i am a lawyer",
        "my attorney",
        "lawsuit",
        "court action",
        "we will sue",
        "legal representation"
    ]

    let attempts = 0;
    while (attempts < 3) {
        attempts++;
        console.log(`AI Draft Generation Attempt ${attempts} (Legal: ${isLegalMode})...`);

        const draft = await callOllama([
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
        ]);

        const lowerDraft = draft.toLowerCase();
        const violation = forbiddenPhrases.find(phrase => lowerDraft.includes(phrase));

        if (!violation) {
            return draft;
        }

        console.warn(`Draft rejected (attempt ${attempts}): contained forbidden phrase "${violation}"`);
    }

    return "[Error] Unable to generate a valid draft. The AI kept slipping into company persona. Please draft manually.";
}

export async function classifyMessage(content: string): Promise<string> {
    // Returns one of: REQUEST_INFO, POLICY_DENIAL, GENERIC_STALL, PARTIAL_REFUND, FULL_REFUND, OTHER
    const systemPrompt = `Classify the following customer support email into exactly one of these categories:
    - REQUEST_INFO (Agency asking for more details)
    - POLICY_DENIAL (Refusal based on terms)
    - GENERIC_STALL (Delay tactics, "high volume")
    - PARTIAL_REFUND (Offer for partial money back)
    - FULL_REFUND (Full refund confirmed)
    - OTHER (Anything else)
    
    Output ONLY the category name. Do not explain.`

    const result = await callOllama([
        { role: "system", content: systemPrompt },
        { role: "user", content: content }
    ])

    const cleaned = result.trim().toUpperCase()
    // Validation fallback
    const valid = ["REQUEST_INFO", "POLICY_DENIAL", "GENERIC_STALL", "PARTIAL_REFUND", "FULL_REFUND", "OTHER"]
    if (valid.includes(cleaned)) return cleaned
    return "OTHER"
}

export function getEscalationSuggestion(
    disputeCase: Case,
    lastClassification: string
): EscalationSuggestion {
    // Simple rule engine
    if (lastClassification === "REQUEST_INFO") return "ATTACH_EVIDENCE"
    if (lastClassification === "POLICY_DENIAL") return "REITERATE_FACTS"
    if (lastClassification === "GENERIC_STALL") return "ASK_SUPERVISOR_REVIEW"

    // Default based on case age or level could go here
    return "WAIT"
}
