-- Migration: 20261217000000_add_sms_consent
-- Adds SMS consent fields to Organization for TCPA compliance (portal opt-in)

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "smsConsentOptIn"   BOOLEAN   NOT NULL DEFAULT false;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "smsConsentAt"      TIMESTAMPTZ;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "smsConsentIp"      TEXT;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "smsConsentText"    TEXT;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS "smsConsentVersion" TEXT;
