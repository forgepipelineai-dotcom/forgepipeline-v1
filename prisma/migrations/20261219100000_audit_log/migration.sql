-- Migration: audit_log
-- Author: Rune · Date: 2026-12-19 · Security Gate: Dec 22
-- Owner audit log: who did what, when — separate from analytics_events

CREATE TABLE IF NOT EXISTS audit_logs (
  id               TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  "organizationId" TEXT        NOT NULL,
  "actorId"        TEXT,
  "actorEmail"     TEXT,
  action           TEXT        NOT NULL,
  resource         TEXT,
  "resourceId"     TEXT,
  description      TEXT        NOT NULL,
  meta             JSONB,
  "occurredAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_audit_org FOREIGN KEY ("organizationId")
    REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_audit_org_time ON audit_logs ("organizationId", "occurredAt" DESC);
CREATE INDEX IF NOT EXISTS idx_audit_org_action ON audit_logs ("organizationId", action);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_logs_org_isolation" ON audit_logs
  USING (
    auth.role() = 'service_role'
    OR
    "organizationId" IN (
      SELECT "organizationId" FROM users WHERE "supabaseId" = auth.uid()::text
    )
  );

GRANT SELECT ON audit_logs TO service_role, authenticated;
