-- AddColumn: voice usage metering (Founding 10 — 500 min/mo cap)
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "voiceMinuteCap" INTEGER NOT NULL DEFAULT 500;
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "voiceMinutesUsed" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "voiceUsagePeriodStart" TIMESTAMP(3);
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "voiceAlertSent" BOOLEAN NOT NULL DEFAULT false;
