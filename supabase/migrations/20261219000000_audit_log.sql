-- Audit log RLS policies — Security Gate Dec 22
-- Table is created/managed by Prisma; this migration adds RLS isolation.
-- audit_logs uses camelCase column names (Prisma default for PostgreSQL).

-- Enable RLS (safe to run again — idempotent)
ALTER TABLE IF EXISTS audit_logs ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if present so this is re-runnable
DROP POLICY IF EXISTS "audit_logs_org_isolation" ON audit_logs;
DROP POLICY IF EXISTS "audit_logs_service_insert" ON audit_logs;

-- Owners can only read their own org's audit log.
-- Uses current_user_org_id() helper: SELECT organizationId FROM users WHERE supabaseId = auth.uid()
-- Note: anon/owner reads go through Supabase anon/user JWT; service role bypasses RLS.
CREATE POLICY "audit_logs_org_isolation" ON audit_logs
  FOR SELECT USING (
    "organizationId" = current_user_org_id()
  );

-- Client-side writes are blocked; only service role (which bypasses RLS) can insert.
-- WITH CHECK (false) explicitly enforces this for authenticated users.
CREATE POLICY "audit_logs_service_insert" ON audit_logs
  FOR INSERT WITH CHECK (false);

-- Performance indexes (safe if already exist)
CREATE INDEX IF NOT EXISTS audit_logs_org_created ON audit_logs("organizationId", "occurredAt" DESC);
CREATE INDEX IF NOT EXISTS audit_logs_entity ON audit_logs("organizationId", action);
