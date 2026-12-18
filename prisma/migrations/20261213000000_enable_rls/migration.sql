-- ============================================================
-- Migration: Enable Row-Level Security (RLS) on all tenant tables
-- Date:      2026-12-13
-- Gate:      Dec 13 Security Gate — cross-tenant isolation
--
-- Strategy:
--   • postgres / service-role connections bypass RLS → app unaffected
--   • anon / authenticated JWT access through PostgREST is now isolated
--   • Each tenant table is scoped to the user's organizationId via
--     a sub-select on the `users` table using auth.uid()
--   • `lead_activities` has no organizationId → joins through `leads`
--   • `webhook_events` is a server-only table → deny all client access
-- ============================================================

-- ─────────────────────────────────────────────
-- HELPER FUNCTION: get current user's organizationId
-- Called once per statement via stable inlining
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION current_user_org_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT "organizationId"
  FROM   users
  WHERE  "supabaseId" = auth.uid()::TEXT
  LIMIT  1
$$;

-- ─────────────────────────────────────────────
-- ORGANIZATIONS
-- A user can see/modify only their own org row.
-- ─────────────────────────────────────────────
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_organizations_own_org"
  ON organizations
  FOR ALL
  USING (id = current_user_org_id())
  WITH CHECK (id = current_user_org_id());

-- ─────────────────────────────────────────────
-- USERS
-- A user can see only members of their own org.
-- ─────────────────────────────────────────────
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_users_own_org"
  ON users
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- LEADS
-- ─────────────────────────────────────────────
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_leads_own_org"
  ON leads
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- CALL LOGS
-- ─────────────────────────────────────────────
ALTER TABLE call_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_call_logs_own_org"
  ON call_logs
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- APPOINTMENTS
-- ─────────────────────────────────────────────
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_appointments_own_org"
  ON appointments
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- MESSAGES
-- ─────────────────────────────────────────────
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_messages_own_org"
  ON messages
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- WORKFLOWS
-- ─────────────────────────────────────────────
ALTER TABLE workflows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_workflows_own_org"
  ON workflows
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- CAMPAIGNS
-- ─────────────────────────────────────────────
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_campaigns_own_org"
  ON campaigns
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- ANALYTICS EVENTS
-- ─────────────────────────────────────────────
ALTER TABLE analytics_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_analytics_events_own_org"
  ON analytics_events
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- INTEGRATIONS
-- ─────────────────────────────────────────────
ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_integrations_own_org"
  ON integrations
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- WEBHOOK ENDPOINTS
-- ─────────────────────────────────────────────
ALTER TABLE webhook_endpoints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_webhook_endpoints_own_org"
  ON webhook_endpoints
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- API KEYS
-- ─────────────────────────────────────────────
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_api_keys_own_org"
  ON api_keys
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- KNOWLEDGE ITEMS
-- ─────────────────────────────────────────────
ALTER TABLE knowledge_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_knowledge_items_own_org"
  ON knowledge_items
  FOR ALL
  USING ("organizationId" = current_user_org_id())
  WITH CHECK ("organizationId" = current_user_org_id());

-- ─────────────────────────────────────────────
-- LEAD ACTIVITIES
-- No organizationId — joined through leads table.
-- ─────────────────────────────────────────────
ALTER TABLE lead_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_lead_activities_own_org"
  ON lead_activities
  FOR ALL
  USING (
    "leadId" IN (
      SELECT id FROM leads
      WHERE "organizationId" = current_user_org_id()
    )
  )
  WITH CHECK (
    "leadId" IN (
      SELECT id FROM leads
      WHERE "organizationId" = current_user_org_id()
    )
  );

-- ─────────────────────────────────────────────
-- WEBHOOK EVENTS (server-only idempotency store)
-- Never accessible via anon/authenticated client.
-- ─────────────────────────────────────────────
ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_webhook_events_deny_all"
  ON webhook_events
  FOR ALL
  USING (false);
