# LAUNCH.md — Post-Dec-23 Launch Checklist

This file tracks tasks that are built but not yet wired to production.
Complete after security gate sign-off on **Dec 23, 2026**.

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

**Status:** Built with Driver.js v1. Auto-starts on first login.
No additional wiring needed after Dec 23.

---

_Last updated: 2026-12-21 by Rune (subagent: insurance-onboarding-build)_
