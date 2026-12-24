-- ForgePipeline AI — A2P Submissions
-- Stores A2P 10DLC compliance info collected during sign-up setup form.

CREATE TABLE IF NOT EXISTS a2p_submissions (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  org_id          TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  legal_name      TEXT,
  business_type   TEXT, -- 'sole_proprietor' | 'llc' | 'corporation' | 'partnership'
  ein             TEXT,
  address         TEXT,
  city            TEXT,
  state           TEXT,
  zip             TEXT,
  website         TEXT,
  contact_email   TEXT,
  carrier         TEXT,
  lines_of_insurance TEXT[], -- array of strings
  status          TEXT NOT NULL DEFAULT 'pending', -- pending | submitted | approved | rejected
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS a2p_submissions_org_id_idx ON a2p_submissions(org_id);

-- Trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION update_a2p_submissions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER a2p_submissions_updated_at
  BEFORE UPDATE ON a2p_submissions
  FOR EACH ROW EXECUTE FUNCTION update_a2p_submissions_updated_at();

-- Grants
GRANT ALL ON public.a2p_submissions TO service_role;
ALTER TABLE public.a2p_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_all ON public.a2p_submissions FOR ALL TO service_role USING (true);
