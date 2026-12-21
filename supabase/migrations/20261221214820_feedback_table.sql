-- feedback table: users submit in-portal feedback
-- org_id = text (matches organizations.id which is text/cuid)
-- RLS: same current_user_org_id() pattern as other tables

CREATE TABLE IF NOT EXISTS public.feedback (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      text REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id     text,
  message     text NOT NULL,
  page_url    text,
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rls_feedback_own_org" ON public.feedback
  FOR ALL USING (org_id = current_user_org_id())
  WITH CHECK (org_id = current_user_org_id());

GRANT ALL ON public.feedback TO service_role, authenticated, anon;
