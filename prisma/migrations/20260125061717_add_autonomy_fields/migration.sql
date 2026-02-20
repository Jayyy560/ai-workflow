-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "autonomyReason" TEXT,
ADD COLUMN     "isAutonomous" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "autoSendEnabled" BOOLEAN NOT NULL DEFAULT false;
