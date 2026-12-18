-- Migration: approval_requests
-- Author: Rune · Date: 2026-12-18 · Security Gate: Dec 21
-- Owner one-tap Approve/Deny for discounts, refunds, outbound beyond lead texts.

-- ─────────────────────────────────────────────
-- Enums
-- ─────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE "ApprovalKind" AS ENUM ('DISCOUNT', 'REFUND', 'OUTBOUND', 'PRICE_EXCEPTION', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'DENIED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ─────────────────────────────────────────────
-- approval_requests table
-- ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS approval_requests (
  id               TEXT           PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  "organizationId" TEXT           NOT NULL,
  kind             "ApprovalKind" NOT NULL,
  description      TEXT           NOT NULL,
  amount           DOUBLE PRECISION,
  phone            TEXT,
  "callId"         TEXT,
  status           "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
  metadata         JSONB,
  "expiresAt"      TIMESTAMPTZ,
  "decidedAt"      TIMESTAMPTZ,
  "decidedBy"      TEXT,
  "createdAt"      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  "updatedAt"      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_approval_org FOREIGN KEY ("organizationId")
    REFERENCES organizations(id) ON DELETE CASCADE
);

-- ─────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_approval_org_status
  ON approval_requests ("organizationId", status);

CREATE INDEX IF NOT EXISTS idx_approval_org_created
  ON approval_requests ("organizationId", "createdAt" DESC);

-- ─────────────────────────────────────────────
-- RLS
-- ─────────────────────────────────────────────

ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "approval_requests_org_isolation" ON approval_requests
  USING (
    auth.role() = 'service_role'
    OR
    "organizationId" IN (
      SELECT "organizationId" FROM users WHERE "supabaseId" = auth.uid()::text
    )
  );
