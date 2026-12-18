-- Per-org lead alert phone + SMS opt-in (security gate: 2026-12-18)
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "ownerAlertPhone" TEXT;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "smsAlertOptIn" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "smsAlertOptInAt" TIMESTAMPTZ;
