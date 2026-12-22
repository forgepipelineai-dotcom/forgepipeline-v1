-- push_subscriptions: browser push notification subscriptions per org/user
-- Created: 2026-12-19 overnight batch

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id            TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  "organizationId" TEXT     NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  "userId"      UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint      TEXT        NOT NULL UNIQUE,
  p256dh        TEXT        NOT NULL,
  auth          TEXT        NOT NULL,
  "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Users can only manage their own subscriptions
CREATE POLICY "push_sub_owner_select" ON push_subscriptions
  FOR SELECT USING ("userId" = auth.uid());

CREATE POLICY "push_sub_owner_insert" ON push_subscriptions
  FOR INSERT WITH CHECK ("userId" = auth.uid());

CREATE POLICY "push_sub_owner_delete" ON push_subscriptions
  FOR DELETE USING ("userId" = auth.uid());

-- Index for fast per-org lookup (used by sendPushToOrg)
CREATE INDEX IF NOT EXISTS push_sub_org ON push_subscriptions("organizationId");

-- Index for endpoint lookups (upsert, stale cleanup)
CREATE INDEX IF NOT EXISTS push_sub_endpoint ON push_subscriptions(endpoint);
