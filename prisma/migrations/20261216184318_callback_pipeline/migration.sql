-- Migration: callback_pipeline (2026-12-16)
-- Adds: new LeadStatus values, CallbackOutcome enum, 
--       callback_attempts table, new Lead fields.

-- 1. Extend LeadStatus enum
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'NEEDS_CALLBACK';
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'NO_ANSWER';
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'QUOTED';
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'BOOKED';

-- 2. Create CallbackOutcome enum
DO $$ BEGIN
  CREATE TYPE "CallbackOutcome" AS ENUM ('REACHED','NO_ANSWER','VOICEMAIL','WRONG_NUMBER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Add new fields to leads
ALTER TABLE leads ADD COLUMN IF NOT EXISTS "lostReason"      TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS "wonValue"        DOUBLE PRECISION;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS "callbackCount"   INTEGER NOT NULL DEFAULT 0;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS "lastCallbackAt"  TIMESTAMPTZ;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS "needsCallbackAt" TIMESTAMPTZ;

-- 4. Create callback_attempts table
CREATE TABLE IF NOT EXISTS callback_attempts (
  id               TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  "organizationId" TEXT        NOT NULL,
  "leadId"         TEXT        NOT NULL,
  outcome          "CallbackOutcome" NOT NULL,
  note             TEXT,
  "durationSecs"   INTEGER,
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_callback_org  FOREIGN KEY ("organizationId") REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_callback_lead FOREIGN KEY ("leadId")         REFERENCES leads(id)         ON DELETE CASCADE
);

-- 5. Indexes
CREATE INDEX IF NOT EXISTS idx_callback_org_lead   ON callback_attempts ("organizationId", "leadId");
CREATE INDEX IF NOT EXISTS idx_callback_lead_time  ON callback_attempts ("leadId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS idx_leads_needscb       ON leads ("organizationId", "needsCallbackAt") 
  WHERE "needsCallbackAt" IS NOT NULL;

-- 6. RLS (match existing pattern on call_logs)
ALTER TABLE callback_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_isolation_callback_attempts" ON callback_attempts
  USING (
    auth.role() = 'service_role'
    OR
    "organizationId" IN (
      SELECT "organizationId" FROM users WHERE "supabaseId" = auth.uid()::text
    )
  );
