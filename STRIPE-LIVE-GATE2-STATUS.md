# Stripe Live Gate 2 Status — ForgePipeline AI

Last verified: 2026-11-24
Repo: `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai`

## Current Gate 2 verdict
**RED** — closer, but not ready to activate live Stripe yet.

## Done by Rune now
- Verified Stripe package, billing helper, webhook handler, and Prisma subscription fields exist.
- Confirmed webhook route exists at `src/app/api/stripe/webhook/route.ts` and updates org billing state.
- Confirmed the local webhook status-map fix is present for real Stripe subscription states (`trialing`, `active`, `past_due`, `canceled`, `unpaid`, `incomplete`, `incomplete_expired`, `paused`).
- Added missing authenticated API routes so the app now has actual server entrypoints for billing flows:
  - `src/app/api/stripe/checkout/route.ts`
  - `src/app/api/stripe/portal/route.ts`
- Confirmed the previous code gap was real: before this pass, Stripe helper functions existed but nothing in `src/` called them.
- Confirmed the current local `.env.local` is still mock/test-level for Stripe (`sk_test_mock`, `whsec_mock`) and is missing live price IDs.

## Still blocked in code/config
1. **Live env is not ready locally or provably ready in prod**
   - Missing live `STRIPE_STARTER_PRICE_ID`
   - Missing live `STRIPE_PRO_PRICE_ID`
   - Missing live `STRIPE_AGENCY_PRICE_ID`
   - Missing `NEXT_PUBLIC_APP_URL`
   - Missing `WEBHOOK_BASE_URL`
2. **Domain/env drift is unresolved**
   - `.env.example` points to `https://app.forgepipelineai.com`
   - prior portal status shows requested domain is `app.forgepipeline.online`
   - live fallback has also referenced `forgepipeline-v1.vercel.app`
   - Trevor must choose the real production app URL before live webhook/checkout should be finalized.
3. **Repo is not build-clean yet**
   - `npm run build` currently fails on `/auth/login` prerender (`useSearchParams()` suspense issue), so Gate 2 cannot be called fully deployment-ready in isolation.
4. **No confirmed live UI trigger yet**
   - Pricing/onboarding currently routes users to onboarding, not directly into Stripe.
   - API entrypoints now exist, but the live portal flow still needs a working authenticated UI path after Gate 3/auth issues are resolved.

## Trevor-only external actions
Do these in order, in **live mode** in Stripe:

1. **Complete/confirm live Stripe business activation for ForgePipeline LLC**  
   https://dashboard.stripe.com/activate
2. **Create or verify the 3 recurring live prices** (exactly match app expectations)  
   https://dashboard.stripe.com/products
   - Starter — `$297/month`
   - Pro — `$597/month`
   - Agency — `$997/month`
3. **Send Rune the 3 live `price_...` IDs** for:
   - `STRIPE_STARTER_PRICE_ID`
   - `STRIPE_PRO_PRICE_ID`
   - `STRIPE_AGENCY_PRICE_ID`
4. **Create the live webhook endpoint** after the final app URL is confirmed/deployed  
   https://dashboard.stripe.com/webhooks
   - Endpoint URL should be: `https://<final-app-domain>/api/stripe/webhook`
   - Subscribe at minimum to:
     - `checkout.session.completed`
     - `customer.subscription.updated`
     - `customer.subscription.deleted`
     - `invoice.payment_failed`
5. **Send Rune the live webhook signing secret** (`whsec_...`).
6. **Provide the live publishable key and confirm the live secret key being used for deployment**  
   https://dashboard.stripe.com/apikeys

## Rune follow-up after Trevor sends Stripe values
- Set live Stripe env vars in the real deployment target.
- Point webhook URL at the real production app domain.
- Run a live end-to-end checkout test on the deployed app.
- Verify webhook writes back `stripeCustomerId`, `stripeSubscriptionId`, `plan`, and `planStatus` correctly.
- Wire/verify the authenticated UI entrypoint to call the new checkout/portal routes.

## Exact reason Gate 2 stays RED
Gate 2 is **not** just waiting on Trevor account access. It still has **both**:
- Trevor-only Stripe dashboard work, **and**
- remaining deployment/UI/auth readiness work on the app side.

So Gate 2 should stay **RED** until:
- live Stripe values exist,
- live webhook is created against the final app URL,
- env vars are set in deployment,
- checkout is exercised live successfully,
- webhook updates are verified end-to-end.
