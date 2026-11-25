# PORTAL-STATUS.md — ForgePipeline Portal (`forgepipeline-v1`)

Use this document whenever portal continuity is lost and a fresh session needs to resume work on the client portal.

## Non-Negotiable Rule
Verify against the repo and the live deployment every time.
Do **not** rely on chat memory, assumptions, or prior summaries when reporting portal status.

## Read These First
1. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/PORTAL-STATUS.md`
2. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/prisma/schema.prisma`
3. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/api/dashboard/metrics/route.ts`
4. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/api/stripe/webhook/route.ts`
5. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/api/webhooks/ghl/route.ts`
6. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/api/onboarding/complete/route.ts`
7. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/auth/callback/route.ts`
8. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/middleware.ts`
9. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/package.json`
10. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/.vercel/project.json`

## Required On-Load Report
After reading the files above and checking the live site, report back:
1. Whether `app.forgepipeline.online` resolves and serves the portal
2. Whether `https://forgepipeline-v1.vercel.app` is still the actual live endpoint
3. Which requested fixes are deployed vs only local/uncommitted
4. Whether auth is actually working live
5. Whether Prisma schema changes are migrated and buildable

## Current Expected State (verified 2026-08-07)
- Local repo path: `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai`
- Linked Vercel project: `forgepipeline-v1` (`.vercel/project.json`)
- **Custom domain status:** `app.forgepipeline.online` does **not** resolve (`ENOTFOUND`)
- **Reachable live site:** `https://forgepipeline-v1.vercel.app`
- **Best available last-live-build evidence:**
  - `GET /api/dashboard/metrics` returned cached JSON with timestamp `2026-07-14T19:39:17.670Z`
  - homepage `Age` header implied cache origin around `2026-07-14T19:40:30Z`
- **Vercel preview/staging status:** not directly verifiable from this machine because the Vercel CLI has no authenticated credentials
- **Repo state:** working tree is dirty with modified + untracked portal/auth/schema files

## Live Deployment Reality
### What is actually live
- `/` → 200 on `forgepipeline-v1.vercel.app`
- `/auth/login` → 200
- `/auth/register` → 200
- `/onboarding` → 200
- `/dashboard` → 307 redirect to login
- `/api/dashboard/metrics` → 200, but returns fallback JSON and exposes `DATABASE_URL`-missing error text
- `/api/webhooks/ghl` → 405 on GET, 401 on unsigned POST
- `/api/stripe/webhook` → 400 on unsigned POST

### What is broken live
- `/auth/callback` → 404
- `/api/onboarding/complete` → 404
- `/api/auth/register` → 404
- `/api/auth/callback/credentials` → 404
- Login and register pages still post to missing `/api/auth/*` endpoints, so live auth flow is effectively broken
- Portal custom domain `app.forgepipeline.online` is not live at all

## Shipped vs In Progress

### 1) Cross-tenant metrics leak patch
- **Live:** **NOT SHIPPED**
- **Current local workspace:** present as an uncommitted modification in `src/app/api/dashboard/metrics/route.ts`
- **Evidence:**
  - live `GET /api/dashboard/metrics` works without login and returns a cached fallback payload
  - HEAD version of the route has no auth lookup and no `organizationId` scoping
  - local modified version adds Supabase user lookup and scopes all metrics queries by `organizationId`
- **Conclusion:** the leak patch exists locally only; production is still on the unsafe/unscoped version

### 2) Stripe status mapping fix
- **Live:** **NOT VERIFIED AS DEPLOYED / effectively NOT SHIPPED**
- **Current local workspace:** present as an uncommitted modification in `src/app/api/stripe/webhook/route.ts`
- **Evidence:**
  - HEAD version maps any non-`active`/`past_due` subscription status back to `ACTIVE`
  - local modified version introduces an explicit `subscriptionStatusMap` for `trialing`, `active`, `past_due`, `canceled`, `unpaid`, `incomplete`, `incomplete_expired`, `paused`
  - no Vercel deployment access to confirm preview/prod promotion, and the fix is not committed here
- **Conclusion:** treat this fix as local-only until committed and deployed

### 3) Route handler / auth flow normalization
- **Live:** **NOT SHIPPED**
- **Current local workspace:** **IN PROGRESS**
- **Evidence:**
  - live login/register pages still use old form POSTs to `/api/auth/callback/credentials` and `/api/auth/register`, both 404
  - live `/auth/callback` route is 404
  - local workspace adds:
    - `src/app/auth/callback/route.ts`
    - `src/app/auth/login/LoginPageClient.tsx`
    - `src/app/auth/register/RegisterPageClient.tsx`
    - `src/app/onboarding/OnboardingPageClient.tsx`
    - Supabase-based client auth flow and server wrappers
  - local `src/middleware.ts` replaces manual NextAuth cookie checks with Supabase session checks and protects `/onboarding`
- **Conclusion:** normalization work exists locally but production still serves the broken pre-migration auth flow

### 4) Onboarding Prisma transaction
- **Live:** **NOT SHIPPED**
- **Current local workspace:** **IN PROGRESS** via untracked `src/app/api/onboarding/complete/route.ts`
- **Evidence:**
  - live `/api/onboarding/complete` returns 404
  - local route uses `prisma.$transaction(...)`, unique slug generation, organization creation, and user creation in one transaction
- **Conclusion:** onboarding write path is local-only right now

### 5) GHL webhook handler
- **Live baseline:** **PARTIALLY SHIPPED**
- **Current local workspace:** **FURTHER CHANGES IN PROGRESS**
- **Evidence:**
  - live route exists and rejects invalid methods / unsigned posts
  - current local route includes signature verification, idempotency support, location validation, plus additional uncommitted work:
    - `ghlContactId` propagation on contact create/update
    - appointment upsert logic
    - `WebhookEvent` durable idempotency model usage
  - local code still contains a known TODO: `resolveOrgId()` is explicitly marked single-tenant-biased and can fall back to `GHL_DEFAULT_ORG_ID`
- **Conclusion:** a webhook route is live, but the newer multi-entity/appointment/idempotency work is not locked or proven deployed

### 6) Auth callback route
- **Live:** **NOT SHIPPED**
- **Current local workspace:** present as untracked `src/app/auth/callback/route.ts`
- **Evidence:** live `/auth/callback` is 404
- **Conclusion:** local-only

### 7) Supabase Auth migration / NextAuth removal
- **Live:** **NOT COMPLETE**
- **Current local workspace:** **MOSTLY MIGRATED, NOT SHIPPED**
- **Evidence:**
  - live login/register still depend on missing `/api/auth/*` endpoints
  - HEAD middleware still checks `next-auth.session-token` / `__Secure-next-auth.session-token`
  - `.env.example` still contains `NEXTAUTH_SECRET`
  - current working tree has no active `next-auth` package usage in `src/`, adds Supabase auth helpers instead, and no current `fp_session` references were found
- **Conclusion:** NextAuth is not fully removed from the project state as a whole; the migration is incomplete until old assumptions are deleted, committed, deployed, and verified live

## Known Open Bugs / Security Issues / Incomplete Migrations
1. **Custom domain down:** `app.forgepipeline.online` does not resolve.
2. **Live auth flow broken:** login/register submit to missing endpoints (`/api/auth/register`, `/api/auth/callback/credentials`).
3. **Auth callback missing live:** `/auth/callback` is 404.
4. **Onboarding backend missing live:** `/api/onboarding/complete` is 404.
5. **Metrics API security problem live:** route is publicly reachable and HEAD logic is not organization-scoped.
6. **Metrics API information leak live:** fallback response exposes raw Prisma/env error text about missing `DATABASE_URL`.
7. **Production backend env is incomplete:** live metrics proves `DATABASE_URL` is not configured for the deployed app route being served.
8. **Repo build is currently blocked:** `npm run build` fails on `services/media-stream/src/handlers/call.ts` because `express` types/module are missing.
9. **No Prisma migration history directory:** `prisma/migrations/` is absent, so schema-to-database alignment is not auditable from the repo.
10. **Environment/domain drift:** `.env.example` still points at `app.forgepipelineai.com`, while public files point at `forgepipeline-v1.vercel.app`, and the requested domain is `app.forgepipeline.online`.
11. **GHL org resolution is not truly multi-tenant yet:** local code still uses a single-tenant-biased lookup path and fallback org env.

## Prisma Schema State
### Locked conventions check
- `Organization.id` → `String @id @default(cuid())` ✅
- child ownership uses `organizationId String` across portal models ✅
- `CallLog` exists and uses:
  - `id String @id @default(cuid())`
  - `organizationId String`
  - `leadId String?`
  - `twilioCallSid String @unique`
  - `occurredAt DateTime @default(now())` ✅
- primary IDs across core models are `cuid()` strings ✅

### Important caveat
- The **schema file** matches the locked `Organization` / `organizationId` / `CallLog` / `cuid` conventions.
- That does **not** prove the live database matches the schema, because:
  - there is no checked-in `prisma/migrations/` history
  - production currently shows missing DB env on at least one live API route
  - local schema has newer models (`Appointment`, `WebhookEvent`) that are not proven migrated in production

## Current Working Tree Signals
At the time of verification, the portal repo had active local changes including:
- modified: `prisma/schema.prisma`
- modified: `src/app/api/dashboard/metrics/route.ts`
- modified: `src/app/api/leads/route.ts`
- modified: `src/app/api/leads/[id]/route.ts`
- modified: `src/app/api/stripe/webhook/route.ts`
- modified: `src/app/api/webhooks/ghl/route.ts`
- modified: `src/app/auth/login/page.tsx`
- modified: `src/app/auth/register/page.tsx`
- modified: `src/app/dashboard/leads/page.tsx`
- modified: `src/app/dashboard/page.tsx`
- modified: `src/app/onboarding/page.tsx`
- modified: `src/lib/stripe/billing.ts`
- modified: `src/middleware.ts`
- untracked: `src/app/api/onboarding/complete/route.ts`
- untracked: `src/app/auth/callback/route.ts`
- untracked: `src/app/auth/login/LoginPageClient.tsx`
- untracked: `src/app/auth/register/RegisterPageClient.tsx`
- untracked: `src/app/onboarding/OnboardingPageClient.tsx`
- untracked: `src/lib/env.ts`
- untracked: `src/lib/supabase/client.ts`

## Next Milestone Criteria
Do **not** call the portal stable until all of the following are true:
1. `app.forgepipeline.online` resolves and serves the intended app.
2. Auth is fully functional live:
   - login works
   - register works
   - `/auth/callback` exists
   - onboarding is protected and completes successfully
3. `/api/dashboard/metrics` requires auth, scopes by `organizationId`, and no longer leaks raw DB/env errors.
4. Stripe webhook status mapping fix is committed and deployed.
5. GHL webhook changes are committed, schema-backed, and verified against signed payloads.
6. Prisma schema changes are migrated with auditable migration files.
7. `npm run build` passes cleanly.
8. Repo/domain/env references are normalized to the real production app domain.

## First Action For Any Fresh Session
1. Re-check live DNS for `app.forgepipeline.online`.
2. Re-check live auth endpoints (`/auth/login`, `/auth/register`, `/auth/callback`, `/api/onboarding/complete`).
3. Re-check `GET /api/dashboard/metrics` for auth + leakage behavior.
4. Inspect git diff/status before making claims about what is actually shipped.
5. Only then give instructions or start patching.
