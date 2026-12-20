# READINESS.md — ForgePipeline Product Readiness Sprint
> Goal: real customer can sign up, pay, go live, get leads — zero manual fixes.
> Deadline: Security Gate sign-off **Dec 23**.
> Owner: Rune. Last updated: **2026-12-20 16:40 EST**.

---

## STATUS KEY
- ✅ DONE — proof attached
- 🟡 IN PROGRESS — partial evidence
- ❌ NOT DONE — gap confirmed
- 🔴 BLOCKED — needs Trevor / external action
- ⏳ QUEUED — will tackle this session or next

---

## 1. TEXTING COMPLIANCE

### 1a. Does current A2P cover sending lead-alert texts to EACH CUSTOMER's phone?

**Two distinct text flows:**

| Flow | Sender | Recipient | Campaign | Status |
|---|---|---|---|---|
| **Lead alerts to owner** | Forge system → `ownerAlertPhone` | Business owner (our customer) | No explicit A2P campaign. These are transactional B2B notifications. | ⚠️ See below |
| **3T demo outreach** | +14706654006 | Prospect/consumer | MIXED `QE2c6890...` | 🟡 IN_PROGRESS (TCR review) |

**Analysis — lead alerts:** Lead-alert texts go to the BUSINESS OWNER who is registered on our platform and has opted in via portal (`smsAlertOptIn=true`, `smsConsentOptIn=true` columns confirmed in DB). This is a B2B transactional notification, not consumer outreach. The LOW_VOLUME `CEBF8VI` campaign use case covers "consented B2B follow-up" which LIKELY covers this — but the sample messages in `CEBF8VI` describe demo booking, not lead alerts.

**Verdict: ❌ LIKELY GAP** — `CEBF8VI` sample messages don't explicitly describe the lead-alert format ("New lead: Marcus Webb, burst pipe · ASAP"). Need to either (a) confirm with Twilio that B2B transactional alerts are covered, or (b) update campaign samples.

**Fix path (Rune will draft, ask Trevor before submitting):**
- Update CEBF8VI sample #2: `"ForgePipeline: New lead — Marcus Webb called about a burst pipe. Callback: (404) 555-0123. ForgePipeline AI. Reply STOP to opt out."` ← transactional lead-alert format.
- Also fix sample #2 wrong contact number (see §6d).
- Twilio confirms minor text edits don't require re-review (verify before changing).

**Status per channel:**
- Lead-alert texts: ⚠️ Needs Twilio confirmation
- 3T outreach: 🟡 MIXED campaign in TCR review (1–5 biz days from submission)
- In-platform SMS consent: ✅ `smsAlertOptIn`, `smsConsentOptIn`, `smsConsentAt`, `smsConsentText`, `smsConsentVersion` columns all in DB

### 1b. Backup path while waiting: Email + Web Push

| Channel | Status | Proof |
|---|---|---|
| Resend for auth email | ✅ Configured | SMTP: smtp.resend.com:465, `resend-forgepipeline-alerts` |
| **Lead-alert email** | ✅ WIRED — commit `1ea98c7` | Sends email to `org.email` via Resend on every lead. Subject: "New lead: [caller]". From: alerts@forgepipelineai.com. No A2P required. |
| Web Push | ❌ Not built | LAUNCH.md item #6 open |

**Action:** Wire Resend email lead alert in webhook as parallel path alongside SMS. No A2P required for email.

---

## 2. SECURITY GATE (Dec 23)

### 2a. M1 Proof Calls — scripts + checklist

**Status:** ❌
- EL agent has no dynamic price injection (gap noted Dec 17 in CURRENT_STATE).
- Without price injection, Tara can't demonstrate M1 rules correctly on a proof call.
- **Action:** Wire M1 `approved_prices` into EL system prompt → draft 3 proof-call scripts → Telegram Trevor "ready for proof calls"

### 2b. Approval proof call

**Status:** ❌
- Portal + API: ✅ `/api/approvals`, `/dashboard/approvals` committed `d5d5c3f`
- EL tool `request_approval`: ❌ Not wired to EL agent
- **Action:** Add `request_approval` as EL agent tool → test end-to-end

### 2c. Per-org alert isolation — test org's lead ONLY to that org's phone

**Status:** ✅ CODE VERIFIED — pending live proof test

**Code proof:**
```
src/app/api/leads/webhook/elevenlabs/route.ts lines 516–533:
  → reads org.ownerAlertPhone + org.smsAlertOptIn
  → if set: alert goes to that phone ONLY
  → Trevor fallback (+14043886888) ONLY for TREVOR_ORG_ID='cmxoefb6a0001rvb3xfs85qgo'
  → Other orgs with no ownerAlertPhone: NO alert sent
```

**DB state:**
```
PrintCutStick    → ownerAlertPhone=+14043886888, smsAlertOptIn=true  ✅
Forge Pipeline LLC → ownerAlertPhone=NULL, smsAlertOptIn=false       (new customers same)
ForgePipeline Gate3 QA → NULL
```

**Gap:** New real customers won't get alerts until they set ownerAlertPhone in portal Settings. This is by design and documented in ONBOARDING_RUNBOOK.md.

**Live proof needed:** Create test org B, inject lead via Supabase, confirm alert goes only to B's phone, NOT Trevor's. ⏳ Queued.

### 2d. Cross-account isolation re-run

**Status:** ✅ RLS CONFIRMED IN DB — anon-key E2E test blocked (key stale)

**DB proof (psql `db.gedtdzvsbqxqdxbboqcj.supabase.co`, run 2026-12-20):**
```
22/22 tables with rls_enabled=t:
  analytics_events, api_keys, appointments, approval_requests, audit_logs,
  call_logs, callback_attempts, campaigns, integrations, knowledge_items,
  lead_activities, lead_events, leads, leads_legacy, messages, organizations,
  push_subscriptions, subscriptions, users, webhook_endpoints, webhook_events, workflows

leads isolation policy:
  qual: (auth.role() = 'service_role') OR
        (organizationId IN (SELECT organizationId FROM users WHERE supabaseId = auth.uid()))
```

**Blocker:** `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel env is stale (26 days old) — `npm run test:rls` returns 401 on sign-in. Needs fresh anon key OR a production env pull with current key.

**Action:** Pull fresh anon key from Supabase dashboard → re-run `npm run test:rls` → paste full output here.

### 2e. Kaz review handoff (evidence packet Monday)

**Status:** ❌ BLOCKED — Kaz offline as of Dec 14
**Action:** Prepare evidence packet (this file + §2d test output + call recordings) → send Kaz Telegram on reconnect

---

## 3. BILLING (Stripe, test mode)

### 3a. Stripe Meters (minutes used, 500 included, $0.25/min overage)

**Status:** ❌ STRIPE METERS = 0

**DB tracking:** `voiceMinutesUsed` + `voiceMinuteCap` columns in `organizations` table ✅
Voice metering in app: committed `4c8fca7` ✅
**Stripe Meters API:** `GET /v1/billing/meters` returns 0 meters. Overage is tracked in DB but NOT in Stripe — means overage line items can't auto-appear on Stripe invoices.

**Gap:** Overage billing currently manual or not automated in Stripe. The `$0.25/min` promise requires either:
(a) Stripe Meter → usage-based price on subscription, OR
(b) Manual line item added by Rune at end of billing period

**Action:** Create Stripe Meter `voice_minutes` (test mode) → set up usage-based price → wire `/api/cron` to report to Stripe Meter at end of period. OR: document that overage is manually billed for Founding cohort (simpler for <10 customers).

### 3b. Full test checkout E2E

**Status:** 🟡 Architecture verified — E2E run pending

**Verified in code:**
- Checkout page: `src/app/checkout/founding/` ✅ 
- CHECKOUT_ENABLED=false in production (security gate gate) ✅
- `POST /api/stripe/checkout` → Stripe Checkout Session ✅
- Trial mechanism: `POST /api/subscriptions/set-trial-end` ✅

**Trial from go-live (not signup):** ✅ CONFIRMED
```
set-trial-end route: sets trial_end = now + 14 days ON Tara go-live call
Subscription schedule: Founding ($197) for 12mo → Starter ($297) automatically
```

**Still needed:**
- [ ] Run checkout with test card `4242 4242 4242 4242` on preview URL
- [ ] Verify subscription created in Stripe dashboard
- [ ] Call set-trial-end → verify trial_end set
- [ ] Verify schedule created (Founding → Starter)
- [ ] Cancel via Stripe portal → verify status update in DB

### 3c. Founding price locked 12 months → then $297

**Status:** ✅ MECHANISM CONFIRMED IN CODE

```
set-trial-end route creates Stripe Subscription Schedule:
  Phase 1: STRIPE_FOUNDING_PRICE_ID ($197/mo) → ends trial_end + 365 days
  Phase 2: STRIPE_STARTER_PRICE_ID ($297/mo) → indefinitely
  Also records founding_phase_end in Supabase subscriptions table
```

**PROOF needed:** Run set-trial-end against test subscription, confirm schedule `sub_sched_...` exists in Stripe dashboard.

### 3d. Failed payment → what happens to service?

**Status:** 🟡 DB FLAGGED — Tara NOT blocked (gap)

**What happens:**
1. Stripe retries invoice (default dunning: 3 attempts over ~7 days)
2. `invoice.payment_failed` → webhook sets `org.planStatus = PAST_DUE` ✅
3. `customer.subscription.deleted` → sets `planStatus = CANCELED` ✅

**GAP:** `conversation-init` does NOT check `planStatus`. Tara answers calls for `PAST_DUE` and `CANCELED` orgs. No service suspension.

**Decision needed (Trevor):** Should Tara be blocked for PAST_DUE after grace period? Or manual only for Founding cohort?

**If block needed:** Add `planStatus in ('PAST_DUE', 'CANCELED')` check to `conversation-init` → return 402 TwiML to Twilio.

---

## 4. ONBOARDING (sign-up to live)

### 4a. Written go-live checklist

**Status:** 🟡 DRAFT EXISTS
- `projects/forge-os/ONBOARDING_RUNBOOK.md` created 2026-12-18 ✅
- Covers: org setup → Twilio number → EL agent → test call → forwarding → go-live
- **Gap:** M1 pricing language not fully detailed ("approved prices only", "starts at", unlisted → "Trevor will confirm" + flag "needs quote")
- **Action:** Add §M1 to runbook → mark v1

### 4b. Carrier forwarding guide (exact dial codes)

**Status:** ⏳ QUEUED — will add to ONBOARDING_RUNBOOK.md this session

| Carrier | Forward when no answer | Turn off | Verified? |
|---|---|---|---|
| AT&T | Dial `*61` + 10-digit number + `#` → listen for confirmation | `#61#` | SOURCED (not tested on live line) |
| Verizon | Dial `*71` + 10-digit number → wait for 2 beeps | `*73` | SOURCED |
| T-Mobile | Dial `**61*1` + 10-digit number + `**30#` (30s = 5 rings) | `##61#` | SOURCED |
| Google Fi | Phone app → Settings → Calls → Call forwarding → "When unanswered" | Same menu | SOURCED |

> ⚠️ All sourced from public carrier support docs. Mark "Sourced, unverified" in runbook until confirmed on live device.

### 4c. Time a full fake onboarding (target <1hr Trevor time)

**Status:** ❌ Not timed
**Action:** Schedule walkthrough session with Trevor

---

## 5. RELIABILITY

### 5a. Daily line health check: Twilio call IN to each line

**Status:** ❌ Call check not built — SMS/ping only currently
**Fix:** Add Twilio outbound call in cron → check answered + ≥10s duration + clean hangup
**Action:** Implement in `src/app/api/cron/`; call from +14707620387 (LSL, OK for internal tests)

### 5b. Fix "DB unavailable" in daily report + correct Gate count

**Status:** ❌
**Fix:** Debug Supabase connection in cron context (likely missing env vars in Vercel cron exec)
**Gate count should show:** 2/8 items done (RLS=done, per-org-alert-code=done; 6 open)

### 5c. Alert Trevor on Telegram only if line fails 2× in a row

**Status:** ❌ No retry logic
**Fix:** Persist `failCount` per line → alert only on `failCount >= 2`; reset on success

---

## 6. CUSTOMER BASICS

### 6a. Support path (email/text for help)

**Status:** ❌ Not set up
- No support inbox exists yet
- **Interim:** Trevor's cell (+14043886888) for Founding customers — document this in portal Help
- **Permanent:** support@forgepipelineai.com once Google Workspace inboxes exist (codes session, see §7)

### 6b. Usage visible in portal (minutes used / 500)

**Status:** 🟡 Data exists in DB, display needs verification

**DB state confirmed:** `voiceMinutesUsed` + `voiceMinuteCap=500` in `organizations` table
**Billing page** `src/app/dashboard/billing/page.tsx`: has "Manage Billing →" button (Stripe portal) but `grep` shows no minutes-usage display block.

**Gap:** Minutes used may NOT be shown in portal UI. Need screenshot.
**Action:** Check staging URL `/dashboard/billing` → screenshot.

### 6c. Cancellation path

**Status:** 🟡 Stripe portal exists — not documented for customers

**Code:** `POST /api/stripe/portal` → Stripe Customer Portal (cancel button built-in) ✅
**Billing page:** "Manage Billing →" button opens portal ✅
**Gap:** Not documented in portal Help page; customers may not know it exists.
**Action:** Add "Cancel subscription" to Help page with portal link.

### 6d. Privacy, Terms, SMS Terms — fix CEBF8VI sample #2

**Status:** ❌ SAMPLE WRONG IN TCR (not on website)

The wrong number `470-470-3299` is in the **Twilio TCR campaign registration** (CEBF8VI), not on the website. Website SMS Terms shows correct number `(470) 934-3444`.

**Fix:** Contact Twilio support to confirm minor text edit to campaign sample doesn't require re-review → update campaign sample #2 to: `"ForgePipeline: New lead — [name] called about [issue]. REPLY STOP to opt out. ForgePipeline AI · forgepipelineai.com"` with correct contact number.

---

## 7. CODE SESSION PREP

### 7a. Pending human steps — batch into ONE session

| Step | Why | Est. time | Triggers 2FA? |
|---|---|---|---|
| Google Workspace inboxes (getforgepipeline.com) | support@, hello@ for outreach | 10 min | Possibly |
| Stripe TOTP enrollment | Autonomous Stripe access | 5 min | YES — 1 SMS to +14043886888 |
| Twilio login | A2P campaign check/update | 5 min | YES — 1 SMS |
| Stripe test key rotation (`...pk6J`) | Security gate Dec 11 item | 2 min | No |
| M1 proof call recording (Trevor plays customer) | Security gate item 2a | 20 min | No |

**Total: ~42 minutes in one session.**
**Rune will ask "Ready for codes?" before triggering any 2FA.**

### 7b. Instantly warm-up

**Status:** 🟡 Waiting on mailbox approval
- As soon as inbox exists → configure Instantly warm-up → start immediately

---

## GAPS SUMMARY (sorted by severity)

| # | Gap | Severity | Action |
|---|---|---|---|
| G1 | Tara answers PAST_DUE/CANCELED orgs — no service gate | 🔴 Launch blocker | Add planStatus check to conversation-init OR document manual-only for Founding |
| G2 | Stripe Meters = 0 — overage not auto-billed in Stripe | 🔴 Revenue risk | Create meter + usage-based price OR document manual billing |
| G3 | A2P coverage for lead-alert SMS unclear | 🔴 TCPA risk | Confirm with Twilio or update CEBF8VI samples |
| G4 | Email lead alert not wired (backup path incomplete) | 🟡 Reliability | Wire Resend in EL webhook |
| G5 | M1/EL price injection not built → proof calls blocked | 🟡 Gate blocker | Wire dynamic prices → schedule proof calls |
| G6 | Approval EL tool not wired → approve flow broken | 🟡 Gate blocker | Add request_approval tool to EL agent |
| G7 | Portal doesn't show minutes used / 500 | 🟡 Customer UX | Verify/add minutes display to billing page |
| G8 | Support path not documented for customers | 🟡 Ops | Add to portal Help page |
| G9 | Carrier forwarding guide ~~missing from onboarding~~ | ✅ DONE — commit `8271912` | Added to forge-os/ONBOARDING_RUNBOOK.md with AT&T/Verizon/T-Mobile/Fi codes |
| G10 | CEBF8VI sample #2 has wrong number in TCR | 🟡 Compliance | Update with Twilio |
| G11 | Daily report "DB unavailable" bug | 🟡 Ops | Debug cron Supabase connection |
| G12 | Anon key stale — can't run test:rls E2E | 🟡 Proof | Pull fresh key from Supabase dashboard |

---

## UPLOAD TO DRIVE: Trevor_HQ/04_Forge/ when items 1–3 have proof
