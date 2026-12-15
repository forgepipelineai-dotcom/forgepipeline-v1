-- ForgePipeline AI — Staging DB: Migrate legacy leads table to multi-tenant schema
-- Run once on staging: npx tsx scripts/run-sql.ts scripts/migrate-leads-staging.sql
-- DO NOT run on production.

-- 1. Rename legacy table (preserve data)
ALTER TABLE "leads" RENAME TO "leads_legacy";

-- 2. Create new multi-tenant leads table matching Prisma schema
CREATE TABLE "leads" (
    "id"              TEXT NOT NULL,
    "organizationId"  TEXT NOT NULL,
    "name"            TEXT,
    "phone"           TEXT NOT NULL DEFAULT '',
    "email"           TEXT,
    "address"         TEXT,
    "city"            TEXT,
    "state"           TEXT,
    "source"          "LeadSource" NOT NULL DEFAULT 'MISSED_CALL',
    "status"          "LeadStatus" NOT NULL DEFAULT 'NEW',
    "stage"           TEXT NOT NULL DEFAULT 'new',
    "priority"        "Priority" NOT NULL DEFAULT 'MEDIUM',
    "jobType"         TEXT,
    "jobDescription"  TEXT,
    "estimatedValue"  DOUBLE PRECISION,
    "aiResponded"     BOOLEAN NOT NULL DEFAULT false,
    "aiResponseAt"    TIMESTAMP(3),
    "aiScore"         INTEGER,
    "assignedTo"      TEXT,
    "ghlContactId"    TEXT,
    "ghlOpportunityId" TEXT,
    "notes"           TEXT,
    "tags"            TEXT[] NOT NULL DEFAULT '{}',
    "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- 3. Add FK constraint to organizations
ALTER TABLE "leads"
  ADD CONSTRAINT "leads_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. Indexes
CREATE INDEX "leads_organizationId_status_idx" ON "leads"("organizationId", "status");
CREATE INDEX "leads_organizationId_createdAt_idx" ON "leads"("organizationId", "createdAt");

-- 5. Update lead_activities FK to new table (should auto-resolve since same table name)
-- lead_activities.leadId still foreign keys to leads.id — no change needed.

-- 6. Update call_logs.leadId FK (drop old, re-add)
ALTER TABLE "call_logs" DROP CONSTRAINT IF EXISTS "call_logs_leadId_fkey";
ALTER TABLE "call_logs"
  ADD CONSTRAINT "call_logs_leadId_fkey"
  FOREIGN KEY ("leadId") REFERENCES "leads"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- 7. Update appointments FK
ALTER TABLE "appointments" DROP CONSTRAINT IF EXISTS "appointments_leadId_fkey";
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_leadId_fkey"
  FOREIGN KEY ("leadId") REFERENCES "leads"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- 8. Update messages FK
ALTER TABLE "messages" DROP CONSTRAINT IF EXISTS "messages_leadId_fkey";
ALTER TABLE "messages"
  ADD CONSTRAINT "messages_leadId_fkey"
  FOREIGN KEY ("leadId") REFERENCES "leads"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Done. Legacy data preserved in leads_legacy.
SELECT 'Migration complete. Legacy leads preserved in leads_legacy.' AS status;
