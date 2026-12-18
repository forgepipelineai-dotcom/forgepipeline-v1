-- Fix RLS gaps found 2026-12-17 during Forge_OS_Central_Brief reconciliation
-- leads: RLS was OFF despite Dec 13 migration claiming 14/14 tables done
-- lead_activities: RLS was ON but 0 policies (all access denied)
-- subscriptions: RLS was ON but 0 policies

-- leads: enable RLS + org isolation policy
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "leads_org_isolation" ON leads;
CREATE POLICY "leads_org_isolation" ON leads
  USING (
    auth.role() = 'service_role'
    OR
    "organizationId" IN (
      SELECT "organizationId" FROM users WHERE "supabaseId" = auth.uid()::text
    )
  );

-- lead_activities: org isolation via leadId chain
DROP POLICY IF EXISTS "lead_activities_org_isolation" ON lead_activities;
CREATE POLICY "lead_activities_org_isolation" ON lead_activities
  USING (
    auth.role() = 'service_role'
    OR
    "leadId" IN (
      SELECT id FROM leads
      WHERE "organizationId" IN (
        SELECT "organizationId" FROM users WHERE "supabaseId" = auth.uid()::text
      )
    )
  );

-- subscriptions: service_role only (no org column; linked via stripe_customer_id)
DROP POLICY IF EXISTS "subscriptions_service_role" ON subscriptions;
CREATE POLICY "subscriptions_service_role" ON subscriptions
  USING (auth.role() = 'service_role');
