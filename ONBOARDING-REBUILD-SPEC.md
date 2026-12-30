# Onboarding Rebuild Spec
> Created: 2026-12-30 by Rune. Replaces the custom single-use token sign-up flow.
> Status: APPROVED by Trevor (Telegram, 2026-12-30 17:55 ET)

---

## Why

The custom invite-token flow required a Supabase session to be set client-side (via `signInWithPassword`) and
read by the middleware on subsequent navigations — fragile, fails silently on fresh browsers.
The new flow uses Supabase's native invite email: magic link → `/auth/callback` → session established
server-side → middleware reads it reliably.

---

## Architecture: Off-the-Shelf Pieces

| Piece | Used for |
|---|---|
| `supabase.auth.admin.inviteUserByEmail()` | Invite email with magic link. Session set by Supabase on click, not client JS. |
| `/auth/callback` route (existing) | Already exchanges code → session → looks up User → routes to dashboard or onboarding. |
| Driver.js (already in project) | Guided setup bubbles, action-gated. |
| Prisma (existing) | Org + User record creation. |

---

## 1. Public Sign-Up Form — `/start/form`

No login required. Completely public.

### Fields (collected upfront, used to seed Tara immediately)
- Business / agency name *
- Owner first name *
- Owner last name *
- Email * (becomes their login)
- Cell phone * (gets lead alerts)
- Business phone * (the number they'll forward from)
- Phone carrier * (AT&T / Verizon / T-Mobile / Other / VoIP/Office)
- Business hours * (e.g. "Mon–Fri 9am–5pm ET")
- Industry * (Insurance / Roofing / HVAC / Plumbing / Electrical / Other)
- ☑ I consent to receive calls and texts about my account (required)

### On Submit (server action / API route)
```
1. Validate all fields
2. Create Organization via Prisma (name, slug, industry, plan=STARTER, planStatus=TRIAL,
   quotePricing=industry==='insurance'?false:true, voiceMinuteCap=500,
   ownerPhone=businessPhone, ownerAlertPhone=cell, smsAlertOptIn=true)
3. Call supabase.auth.admin.inviteUserByEmail(email, {
     data: { firstName, lastName, orgId: org.id },
     redirectTo: 'https://app.forgepipelineai.com/auth/callback?next=/dashboard/setup'
   })
   → returns { user: { id: supabaseUUID } }
4. Create User via Prisma (supabaseId=supabaseUUID, email, name=firstName+' '+lastName,
   phone=cell, role=OWNER, organizationId=org.id)
5. Seed carrier knowledge item: "Phone carrier: {carrier}"
6. Apply industry presets (see §3c below) — locked, not client-editable
7. Return success → show "Check your email" screen
```

### "Check your email" screen
- "We sent a link to {email}. Click it to set your password and open your dashboard."
- Link expires in 24h. If expired: form at /start/form again (new invite).

---

## 2. Invite Email → Dashboard Flow

```
User clicks invite link →
  /auth/callback?code=...&next=/dashboard/setup →
    exchangeCodeForSession (session set server-side) →
      look up User by supabaseId →
        redirect to /dashboard/setup (guided setup, Driver.js)
```

`/dashboard/setup` is a standard protected route. Middleware reads the server-set session. No client-side `signInWithPassword` involved.

### Remove
- `/signup/[token]/*` routes (create-account, verify, setup, forwarding)
- `/api/signup/*` API routes (create-account, verify-code, send-verify-code, complete-setup, etc.)
- `invite_tokens` table (after migration)
- `email_verify_codes` table (after migration)
- AZ-INVITE-RUNBOOK.md (superseded by this spec + `/start/form`)

---

## 3. Guided Setup — `/dashboard/setup` (Driver.js bubbles, action-gated)

Launches automatically on first login. Each bubble requires the user to complete an action before "Next" activates.

### Step a — Greeting (editable + audio preview)
- Pre-filled: `Thanks for calling [business name], this is Tara, your AI receptionist. How can I help?`
- Editable text field.
- **Play button**: calls ElevenLabs TTS with Tara's voice and plays back in-browser.
- Action gate: user must play the greeting at least once.
- Saves to: `organization.taraGreeting` (new field, or knowledge item of type GREETING).

### Step b — Teach Tara (one question per bubble)
Each answer saves immediately to the org's EL agent knowledge base.

| Bubble | Question | Saves to |
|---|---|---|
| b1 | What services / lines do you offer? | KnowledgeItem: services_offered |
| b2 | What are your office hours? What should Tara say when called after hours? | KnowledgeItem: hours_and_afterhours |
| b3 | What counts as urgent? (e.g. "water actively running", "complete power outage") | KnowledgeItem: urgency_definition |
| b4 | Top 5 questions callers ask + your answers (one at a time, up to 5) | KnowledgeItem: faq_N (where N=1..5) |
| b5 | Words or topics Tara must NEVER use or discuss | KnowledgeItem: never_say |
| b6 | Who gets lead alerts? Email and/or cell. | Updates org.ownerAlertEmail + ownerAlertPhone |

### Step c — Industry Presets (locked, shown to client but not editable)
Applied at org creation time (§1 step 6). Read-only bubble explains what's locked.

**Insurance preset:**
- `quotePricing = false`
- Locked response rule: "That depends on your policy. I'll have [agent name] look at it and call you back."
- Hard never-say (prepended to never_say knowledge item): SSN, policy number, date of birth, income, claim details, premium amounts, coverage limits
- Bubble text: "Because you're in insurance, Tara is configured to never discuss policy specifics, quotes, or sensitive client data. This is locked and can't be changed."

**Other industries:** No locked preset. `quotePricing = true`.

### Step d — Test Call
- "Call your Tara number and hear your greeting."
- Shows the Tara phone number (org.taraPhone, if assigned; "not yet assigned" if not).
- Action gate: user taps "I heard it" or "Skip for now".

### Step e — Call Forwarding
- **Before go-live:** Shows "We'll turn this on together on your go-live call with Trevor." Read-only. No forwarding code shown.
- **After go-live** (wentLiveAt set): Shows carrier-specific forwarding steps with verified codes.

**Carrier forwarding codes (verified against official carrier support pages):**
| Carrier | Forward no-answer | Disable |
|---|---|---|
| AT&T | `*61*{taraNumber}#` | `#61#` |
| Verizon | `*71{taraNumber}` | `*73` |
| T-Mobile | `**61*{taraNumber}#` | `##61#` |
| Other | "Contact your carrier or VoIP provider" | — |
| VoIP/Office | Log into admin portal → Call Handling → Forward unanswered → {taraNumber} | — |

---

## 4. Dashboard — "Not live yet" until go-live

- Status pill on Dashboard and Settings: amber "Not live yet" until `org.wentLiveAt` is set.
- After go-live: green "Tara Live".
- Forwarding step (§3e) unlocks after go-live.
- 14-day trial clock starts at `wentLiveAt`, not at sign-up.

---

## 5. Test Plan (before production deploy)

1. Run full flow twice on staging with two different test emails.
2. Screenshots of EVERY step (each Driver.js bubble, each form screen, dashboard).
3. Capture both iPhone emulation (390px) and desktop (1440px) for every step.
4. Upload all to Drive → `Trevor_HQ/ForgePipeline/staging-onboarding-rebuild-YYYY-MM-DD/`
5. Send Drive link to Trevor for Claude's review.
6. Wait for "deploy" before shipping to production.

---

## 6. AZ Tonight (Stopgap — no code changes needed)

Since she has an org already created (`cmyaq58xo0000jg80oa4lasox`):
1. Get AZ's email from Trevor.
2. `supabase.auth.admin.inviteUserByEmail(azEmail, { data: {orgId}, redirectTo: '/auth/callback?next=/dashboard' })`
3. Grab the returned supabaseUUID, create User record via Prisma.
4. AZ gets invite email → clicks → sets password → lands in dashboard.
5. Text Trevor "AZ is in."

---

## Open Questions (need Trevor input before coding)
- [ ] What is AZ's agency name, carrier, hours, and lines of insurance? (Needed to seed Tara correctly.)
- [ ] Should the `/start/form` page live at `forgepipelineai.com/start/form` (marketing site) or `app.forgepipelineai.com/start/form`? (Recommend app — simpler, same session context.)
- [ ] Driver.js: existing in `node_modules`? Or add it? (`npm show driver.js version`)
- [ ] `taraGreeting` field: add to Org schema, or use a KnowledgeItem of type GREETING?
