-- ForgePipeline AI — Feedback table
-- Stores portal feedback submitted by agents via the in-app Feedback button.

create table if not exists public.feedback (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid references public.organizations(id) on delete set null,
  user_id     uuid references public.users(id) on delete set null,
  message     text not null,
  page_url    text,
  created_at  timestamptz not null default now()
);

-- RLS: only service role can read/write (feedback is admin-facing only)
alter table public.feedback enable row level security;

-- Service role bypass is automatic; no additional policies needed for now.
-- To allow agents to view their own feedback later:
-- create policy "Agents view own feedback" on public.feedback
--   for select using (user_id = auth.uid());

comment on table public.feedback is 'In-portal feedback submitted by agents via the floating Feedback button.';
