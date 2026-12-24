-- ForgePipeline AI — Invite Tokens
-- Single-use, time-limited tokens for personal sign-up links.
-- Public sign-up stays blocked; we generate a link per customer.

CREATE TABLE IF NOT EXISTS invite_tokens (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  token       TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  org_id      TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email       TEXT,           -- pre-filled if known, NULL = any email
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT now() + interval '7 days',
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS invite_tokens_token_idx ON invite_tokens(token);

-- Email verification codes (6-digit, 10-min TTL)
CREATE TABLE IF NOT EXISTS email_verify_codes (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  email       TEXT NOT NULL,
  code        TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT now() + interval '10 minutes',
  used        BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_verify_codes_email_idx ON email_verify_codes(email);

-- Grants
GRANT ALL ON public.invite_tokens TO service_role;
GRANT ALL ON public.email_verify_codes TO service_role;
ALTER TABLE public.invite_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_verify_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_all ON public.invite_tokens FOR ALL TO service_role USING (true);
CREATE POLICY service_role_all ON public.email_verify_codes FOR ALL TO service_role USING (true);
