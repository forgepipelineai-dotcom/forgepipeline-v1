# Portal Session Bootstrap — ForgePipeline Client Portal

Use this when a fresh session needs to resume portal work fast without relying on chat continuity.

## Non-Negotiable Rule
Treat the repo and the live deployment as the source of truth.
Do **not** trust memory, prior chat summaries, or assumptions about what shipped.

## Read First
1. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/PORTAL-STATUS.md`
2. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/prisma/schema.prisma`
3. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/api/dashboard/metrics/route.ts`
4. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/api/stripe/webhook/route.ts`
5. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/api/webhooks/ghl/route.ts`
6. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/api/onboarding/complete/route.ts`
7. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/auth/callback/route.ts`
8. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/middleware.ts`

## Current Expected State (from verified audit on 2026-08-07)
- Requested custom domain `app.forgepipeline.online` did **not** resolve.
- Reachable live app was `https://forgepipeline-v1.vercel.app`.
- Production auth flow was broken.
- Several fixes existed locally but were not committed/deployed.
- `npm run build` was failing on `services/media-stream/src/handlers/call.ts` due to missing `express` types/module.

## First Verification Pass
Check these in order:
1. Does `app.forgepipeline.online` resolve now?
2. Does `forgepipeline-v1.vercel.app` still serve the portal?
3. Do these routes work live?
   - `/auth/login`
   - `/auth/register`
   - `/auth/callback`
   - `/onboarding`
   - `/api/onboarding/complete`
   - `/api/dashboard/metrics`
   - `/api/webhooks/ghl`
   - `/api/stripe/webhook`
4. Is live login/register still pointing at dead `/api/auth/*` endpoints, or is Supabase auth actually live?
5. Does the live metrics route require auth and avoid leaking raw env/DB errors?

## Repo Verification Pass
Check these next:
1. `git status --short`
2. `git log --oneline -5`
3. confirm whether these files are modified/untracked/committed:
   - `src/app/api/dashboard/metrics/route.ts`
   - `src/app/api/stripe/webhook/route.ts`
   - `src/app/api/webhooks/ghl/route.ts`
   - `src/app/api/onboarding/complete/route.ts`
   - `src/app/auth/callback/route.ts`
   - `src/app/auth/login/LoginPageClient.tsx`
   - `src/app/auth/register/RegisterPageClient.tsx`
   - `src/app/onboarding/OnboardingPageClient.tsx`
   - `src/lib/supabase/client.ts`
   - `src/middleware.ts`
   - `prisma/schema.prisma`
4. run `npm run build`
5. verify whether `prisma/migrations/` exists

## Questions This Bootstrap Must Answer
### Deployment
- What URL is actually live?
- Is the custom domain fixed?
- What is the most recent provable deployment evidence?

### Shipped vs Local Only
- cross-tenant metrics scoping patch
- Stripe subscription status mapping fix
- route handler/auth normalization
- onboarding Prisma transaction
- GHL webhook hardening + appointment sync + idempotency
- auth callback route
- Supabase Auth migration / final removal of old NextAuth assumptions

### Schema / Data Model
Confirm whether the code still follows these conventions:
- `Organization.id` = `String @id @default(cuid())`
- tenant ownership via `organizationId`
- `CallLog` tied to `organizationId`
- core primary keys using `cuid()`

## Exit Criteria For A Trustworthy Status Report
Do **not** say the portal is healthy until all of this is true:
1. custom domain resolves
2. auth works live
3. onboarding backend exists live
4. metrics endpoint is auth-gated and tenant-scoped
5. Stripe webhook fix is committed and deployed
6. GHL webhook changes are committed and verified
7. schema changes are migrated with audit trail
8. `npm run build` passes cleanly

## If Starting a Fix Session
Recommended order:
1. auth flow + callback + onboarding route
2. metrics route security leak
3. build failure
4. schema/migration audit
5. domain/env normalization
6. webhook hardening verification
