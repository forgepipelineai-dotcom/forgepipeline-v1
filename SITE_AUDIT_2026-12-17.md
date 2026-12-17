# Site Audit + Stripe — Dec 17 2026

---

## Stripe Founding Checkout (TEST MODE)

### What existed before
- No "Founding" or "ForgePipeline AI" products existed in Stripe test mode
- Existing test products were old "Forge Voice Employee" branded items ($149, $799 etc.) — not relevant to current launch

### What was created (this run)
Both products created in Stripe **test/sandbox** mode under account `acct_1ToUvmPFwu5YgWhC`:

| Product | Product ID | Price ID (TEST) | Amount |
|---|---|---|---|
| ForgePipeline AI — Founding Member | `prod_VpC7jvIGGbPkwU` | `price_1UnXjBPFwu5YgWhCc9iLnaw0` | $197.00/mo |
| ForgePipeline AI — Starter | `prod_VpCAb5UqSkrFpp` | `price_1UnXm1PFwu5YgWhC4SK1ACVn` | $297.00/mo |

The Starter product serves as the Phase 2 price in the subscription schedule (after 12 months founding period ends, `set-trial-end` upgrades to this via `subscriptionSchedules.create`).

### How the phase transition works (code review)
The existing code in `src/app/api/subscriptions/set-trial-end/route.ts` already handles the full flow:
1. At checkout → card collected, subscription created with no trial (founding plan)
2. At go-live → `set-trial-end` sets `trial_end = now + 14 days`
3. Same call creates a `subscriptionSchedule` with:
   - Phase 1: Founding ($197) for 12 months from trial end
   - Phase 2: Starter ($297) indefinitely
4. `STRIPE_FOUNDING_PRICE_ID` is used for both: creating the subscription at checkout AND finding it via `subscriptions.list(price: ...)`

### Vercel env status
All Stripe env vars in Vercel production are **empty strings** (pulled via `vercel env pull`):
- `STRIPE_FOUNDING_PRICE_ID` = `""` ← needs test price ID for Preview, live price ID for Production
- `STRIPE_STARTER_PRICE_ID` = `""` ← same
- `STRIPE_SECRET_KEY` = `""` ← critical blocker
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` = `""`

### Action items
1. **For test/preview env** — set in Vercel Preview environment:
   - `STRIPE_FOUNDING_PRICE_ID=price_1UnXjBPFwu5YgWhCc9iLnaw0`
   - `STRIPE_STARTER_PRICE_ID=price_1UnXm1PFwu5YgWhC4SK1ACVn`
   - `STRIPE_SECRET_KEY=sk_test_...` (get from Stripe dashboard → Sandbox → API keys)
   - `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...JLkI` (visible in dashboard)
2. **For live production** — still need to create equivalent products in Stripe live mode
   - Create same two products in live mode → get live price IDs → set in Vercel Production env
3. The 2-phase price logic does NOT require a Stripe Subscription Schedule *product* — the schedule is created programmatically at go-live. Only the two price IDs are needed in env.

---

## Claims Audit

### B1. Prohibited language scan

**Homepage (`forgepipelineai.com`):**
- ✅ No "hack-proof" found
- ✅ No "bank-level security" found
- ✅ No "cybersecurity" found
- ✅ No specific % improvement claims (calculator shows examples, not guarantees)
- ✅ No warranty or "guaranteed" language
- ✅ Calculator has explicit disclaimer: *"Your estimate, not a guarantee."*
- ✅ Calculator framing uses "Example" scenarios, not performance data
- ⚠️ **"Free done-for-you setup"** — this is a service delivery commitment. If setup is ever deferred or incomplete, this becomes a problem. Confirm it's always honored before launch.
- ⚠️ **"Only 10 spots"** — scarcity claim. Must remain accurate. If more than 10 sign up or spots are added, update this language immediately.

**Privacy Policy (`/privacy-policy`):**
- ✅ Data Security section uses qualified language: *"reasonable administrative, technical, and organizational safeguards"* and *"no system can guarantee absolute security"* — CLEAN, no superlatives.

**Terms of Service (`/terms-of-service`):**
- ✅ No security superlatives found
- ✅ Limitation of liability clause is present and appropriate

**Overall claims assessment: CLEAN for launch** — no prohibited language detected.

---

## Privacy/Terms Gaps

### B2. Privacy Policy gaps

| Check | Status | Detail |
|---|---|---|
| Contact address | ✅ | 1201 West Peachtree St STE 2300, Atlanta GA 30309 |
| Support email | ❌ | Shows `legal@forgepipelineai.com` — task spec says `support@forgepipelineai.com` |
| Last Updated date | ❌ | Only "Effective Date: February 23, 2026" — no "Last Updated" field |
| SMS consent language | ✅ | Extensive: opt-in mechanism, opt-out (STOP), HELP, frequency, carrier fees, mobile data sharing statement |
| Data retention policy | ⚠️ | Present but vague: "as necessary to provide services, maintain compliance records..." — no specific timeframes (e.g., "90 days after account closure") |
| CCPA/CPRA mention | ❌ | Not mentioned anywhere |
| Reference to /sms-terms | ⚠️ | No live /sms-terms page (301 redirect to /terms-of-service per sitemap comments). No explicit cross-link in privacy policy, but SMS consent section is comprehensive |

### B2. Terms of Service gaps

| Check | Status | Detail |
|---|---|---|
| Contact address | ✅ | 1201 West Peachtree St STE 2300, Atlanta GA 30309 |
| Support email | ❌ | Shows `legal@forgepipelineai.com` — task spec says `support@forgepipelineai.com` |
| Last Updated date | ❌ | Only "Effective Date: February 23, 2026" — no "Last Updated" field |
| SMS consent language | ✅ | Present — TCPA, CTIA, 10DLC, opt-out, carrier liability clause |
| Data retention policy | N/A | Covered in privacy policy |
| CCPA/CPRA | ❌ | Not mentioned |

### Priority fixes before launch
1. **Missing "Last Updated" date** on both documents — if content changed since Feb 2026, these are stale on their face
2. **CCPA/CPRA** — California consumers are likely customers. Even a brief statement that California residents may request deletion/access is advisable. At minimum: add one sentence to the User Rights section
3. **Support email** — if `support@forgepipelineai.com` is the intended contact email, update the Contact section in both documents (currently shows `legal@`)
4. **Data retention specifics** — optional for launch but advisable: add "We retain account data for X days after account closure"

---

## Sitemap / Search Console

### B3. Sitemap

**`https://forgepipelineai.com/sitemap.xml`** — ✅ EXISTS, properly structured

20 URLs included across:
- Home (priority 1.0)
- Industry pages: roofing, hvac, plumbing, electrical, home-services, atlanta, contractor (0.8–0.9)
- Product pages: ai-receptionist, tara, how-it-works, pricing, missed-call-calculator, ai-workforce (0.7–0.9)
- Company: about, faq (0.7)
- Legal: privacy-policy, terms-of-service (0.4)

Noindex pages correctly excluded from sitemap (enterprise, safe-to-hire, blog, industry landing pages under test).  
Noted 301 redirect: `/electrical-contractor-answering-service` → `/electrical-answering-service` and `/sms-terms` → `/terms-of-service`.

### B3. robots.txt

**`https://forgepipelineai.com/robots.txt`** — ✅ EXISTS

```
User-agent: *
Allow: /
Sitemap: https://forgepipelineai.com/sitemap.xml
```

Clean. No sensitive paths blocked (expected since portal is behind auth).

### B3. Google Search Console

**Status: ❌ NOT CONFIGURED under `forgepipelineai@gmail.com`**

The browser session (logged in as `forgepipelineai@gmail.com`) shows NO properties registered — only the "Add a website" prompt. Attempting to access the `forgepipelineai.com` property returns: *"you don't have access to this property."*

**Possible scenarios:**
1. Property is registered under a different Google account (e.g., Trevor's personal account)
2. Property has never been verified/added

**Action required:** Verify which Google account owns the Search Console property, or add + verify `forgepipelineai.com` in Search Console under `forgepipelineai@gmail.com`. Without this, there's no crawl coverage data, index status visibility, or sitemap submission confirmation.

---

## Summary of Actions Needed

### 🔴 Blockers (before any real checkout works)
1. Set Stripe env vars in Vercel:
   - Preview: test price IDs from this doc + test Stripe secret key
   - Production: create equivalent live-mode products + set live price IDs + live secret key
2. `STRIPE_FOUNDING_PRICE_ID` currently empty in all environments

### 🟡 Pre-launch gaps
3. Add "Last Updated" date to Privacy Policy and Terms of Service
4. Add CCPA/CPRA statement to Privacy Policy User Rights section
5. Decide: `support@` vs `legal@` as the contact email in legal documents
6. Verify "Only 10 spots" claim stays accurate
7. Set up Google Search Console verification (or confirm which account owns it)

### 🟢 Clean / no action needed
- No prohibited claims language found on homepage
- Security language in Privacy Policy is appropriately qualified
- Sitemap and robots.txt are correct
- Phase transition logic (Founding → Starter at 12 months) already implemented in code
