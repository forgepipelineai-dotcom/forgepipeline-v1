-- Migration: M1 Approved-Prices Rules Engine
-- Author: Rune · Date: 2026-12-12 · Security Gate: Dec 17
-- Adds requires_human and active boolean columns to knowledge_items
-- so Tara can safely gate price quotations.

-- ─────────────────────────────────────────────
-- Add M1 columns to knowledge_items
-- ─────────────────────────────────────────────

-- requires_human: if true, Tara NEVER quotes this price — must escalate to human
ALTER TABLE "knowledge_items"
  ADD COLUMN IF NOT EXISTS "requiresHuman" BOOLEAN NOT NULL DEFAULT false;

-- active: if false, price is retired — Tara escalates instead of quoting
ALTER TABLE "knowledge_items"
  ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true;

-- ─────────────────────────────────────────────
-- Index for fast M1 price lookups
-- (org, type=PRICE, active=true)
-- ─────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS "knowledge_items_m1_prices_idx"
  ON "knowledge_items"("organizationId", "active")
  WHERE "type" = 'PRICE';

-- ─────────────────────────────────────────────
-- RLS: allow authenticated users to read their own org prices
-- (anon can read via Supabase session; write is blocked to non-service roles)
-- ─────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'knowledge_items'
      AND policyname = 'm1_own_org_read'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY "m1_own_org_read" ON "knowledge_items"
        FOR SELECT TO authenticated
        USING (
          "organizationId" IN (
            SELECT u."organizationId" FROM "users" u
            WHERE u."supabaseId" = auth.uid()::text
          )
        )
    $policy$;
  END IF;
END;
$$;
