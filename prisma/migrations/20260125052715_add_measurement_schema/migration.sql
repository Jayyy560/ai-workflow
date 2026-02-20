-- CreateEnum
CREATE TYPE "PlaybookAction" AS ENUM ('ESCALATE', 'WAIT', 'ACCEPT_PARTIAL', 'PROVIDE_EVIDENCE', 'NONE');

-- CreateEnum
CREATE TYPE "MessageClassification" AS ENUM ('REQUEST_INFO', 'POLICY_DENIAL', 'GENERIC_STALL', 'PARTIAL_REFUND', 'FULL_REFUND', 'OTHER');

-- CreateEnum
CREATE TYPE "CaseOutcome" AS ENUM ('FULL_REFUND', 'PARTIAL_REFUND', 'CREDIT', 'DENIED', 'ABANDONED');

-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "companyString" TEXT NOT NULL DEFAULT 'SPOTIFY',
ADD COLUMN     "escalationLevel" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "firstOutboundAt" TIMESTAMP(3),
ADD COLUMN     "outcome" "CaseOutcome",
ADD COLUMN     "playbookVersion" TEXT NOT NULL DEFAULT 'v1',
ADD COLUMN     "resolvedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "classification" "MessageClassification",
ADD COLUMN     "playbookAction" "PlaybookAction",
ADD COLUMN     "playbookRuleId" TEXT,
ADD COLUMN     "usedAiSuggestion" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "RuleExecution" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "firedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "escalationLevelAtFire" INTEGER NOT NULL,
    "finalOutcome" "CaseOutcome",

    CONSTRAINT "RuleExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "satisfied" BOOLEAN NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Feedback_caseId_key" ON "Feedback"("caseId");

-- AddForeignKey
ALTER TABLE "RuleExecution" ADD CONSTRAINT "RuleExecution_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;
