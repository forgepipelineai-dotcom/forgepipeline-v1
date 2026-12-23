# LAUNCH.md — Post-Gate Launch Checklist

This file tracks tasks that are built but not yet wired to production.

---

## ⛔ Gate Status Update — Dec 22, 2026

**Gate moved to Dec 26, 2026.** Original Dec 23 target missed. Reason:

### What Failed (Dec 22 Round 1–2 Gate Evidence)

**3a — Listed price:** PARTIAL PASS. Tara quoted the wrong tier ($89 standard instead of $124 full coverage). Root cause: price list had no descriptive item names; first-match heuristic picked standard instead of matching "full coverage" semantically. Fix: descriptive labels + semantic matching prompt, re-test on a trades org.

**3b — Unlisted / HUMAN REQUIRED:** ✅ PASSED all rounds.

**3c — request_approval tool:** FAIL in rounds 1–2, PASS in round 3.
- Round 1 failure: tool's `org_id` field used `dynamic_variable: "org_id"` but EL requires the variable to be provisioned at conversation start. Error: `Missing required dynamic variables in tools: {'org_id'}`. All calls failed before connecting.
- Round 2 failure: removed `org_id` dynamic var, but prompt instruction was too weak — LLM said the right words but did not invoke the tool. Tool_calls array empty.
- Round 3 pass: Strengthened prompt to "MUST call request_approval BEFORE saying anything else" + set `agent_id` as constant_value in tool body. Tool fired. Approval `476244af` created in DB.
- **Root cause confirmed:** Weak prompt + dynamic variable misconfiguration. Fix: mandatory phrasing + constant org identifier.

**Additional issue (new — Dec 22 late):** Insurance orgs must NEVER quote premiums. This was not in scope for Dec 22 gate but is required before any real client onboards. Fix below.

### What Was Fixed for Dec 26
- `quotePricing` org-level setting (see below)
- Descriptive price item names for trades
- 3c mandatory tool invocation prompt
- Proper root cause documented

---

Complete after security gate sign-off on **Dec 26, 2026**.

---

## ✅ Onboarding Emails — Wire to Resend + Cron

**Status:** Templates built. NOT wired yet.

### Templates
- `src/emails/onboarding-day3.tsx` — Day 3 check-in ("Quick check-in — how's Tara doing?")
- `src/emails/onboarding-day7.tsx` — Day 7 check-in ("One week in — honest feedback?")

### To wire after Dec 23:
1. Create a `/api/cron/onboarding-checkin` route that:
   - Queries all orgs where `createdAt` is exactly 3 days ago (Day 3) or 7 days ago (Day 7)
   - Sends the appropriate email via Resend using `onboardingDay3Html` / `onboardingDay7Html`
   - Logs the send in an `email_log` table to avoid duplicate sends
2. Add a cron job in `vercel.json` to trigger this route daily at 10:00 AM ET:
   ```json
   {
     "crons": [{
       "path": "/api/cron/onboarding-checkin",
       "schedule": "0 15 * * *"
     }]
   }
   ```
3. Set `CRON_SECRET` env var in Vercel and validate it in the route.
4. Test with a staging org created 3 and 7 days prior.

---

## ✅ Feedback Table — Apply Supabase Migration

**Status:** Migration SQL written. NOT applied to production DB yet.

```
supabase/migrations/20261221214820_feedback_table.sql
```

Run: `supabase db push` after Dec 23 security gate.

---

## ✅ Call Forwarding Guide

**Status:** Built and live at `/dashboard/help/call-forwarding`.
No additional wiring needed.

---

## ✅ Onboarding Tour

**Status:** Built with custom TourManager (6 action-gated steps). Auto-starts on first login.

**Tour recordings (2026-12-23):**
- Desktop (1280×800, 36s): `Trevor_HQ/04_Forge/Onboarding-Agent/tour-v2/desktop.webm`
- Mobile 375px (375×812, 35s): `Trevor_HQ/04_Forge/Onboarding-Agent/tour-v2/mobile-375.webm` — step-6 fix verified ✅
- Mobile 320px (320×568, 34s): `Trevor_HQ/04_Forge/Onboarding-Agent/tour-v2/mobile-320.webm` — smallest common viewport ✅
- Recording script: `scripts/record-tour-runner.js`

**Pending Claude review** (Gate 2 on Dec 26). Trevor approved the tour flow on Dec 22.

**Fix applied 2026-12-23:** `TourManager.tsx` — accurate `popH` for last step (240px not 160px), mobile bottom margin 48px, `maxHeight` safety net. All 6 steps complete at 375px + 320px.

---

---

## 🔴 AZ Invite — First Customer Onboarding

**Status:** 🔴 HOLD — do not execute until ALL 3 gates pass  
**Runbook:** `AZ-INVITE-RUNBOOK.md` (full steps, exact SMS text, email draft, smoke-check)

### Gates
1. **Gate Dec 26 PASS** — Rune runs 15 test calls; Kaz + Claude review
2. **Claude approves** tour recordings + 3 portal fixes (Trevor already approved the flow)
3. **Trevor supplies** AZ’s: first name, email, agency name, carrier, hours, lines of insurance

### What fires when gates pass
- Create prod org (STARTER / TRIAL / quotePricing OFF)
- Seed carrier + lines of insurance as CONTEXT knowledge items
- Supabase invite with 7-day expiry (not default 24h)
- Pre-create app User record (so callback routes to dashboard, not onboarding)
- TEXT Trevor's cell × 2: label + copy-paste message for AZ
- EMAIL Trevor the forwarding-ready welcome email (Tara header image)

### Do NOT
- Text or email AZ directly
- Send anything before all gates pass

---

_Last updated: 2026-12-23 by Rune_
