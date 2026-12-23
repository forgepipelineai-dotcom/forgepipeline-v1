# AZ Invite Runbook - First Customer Onboarding

**Created:** 2026-12-23
**Status:** 🔴 HOLD - do NOT execute until all 3 gates below are confirmed
**Last updated:** 2026-12-23 by Rune

---

## ⛔ EXECUTION GATES (ALL must be confirmed before firing)

| # | Gate | Who | Status |
|---|---|---|---|
| 1 | **Gate Dec 26 PASS** - Rune runs 15 test calls; Kaz + Claude review results | Kaz + Claude | 🔴 Pending Dec 26 |
| 2 | **Claude approves** tour recordings + 3 portal fixes (Trevor already approved the flow) | Claude | 🔴 Pending Dec 26 |
| 3 | **Trevor supplies AZ's details** - name, email, agency, carrier, hours, lines of insurance | Trevor | 🔴 Missing |

**Gate 2 - the 3 portal fixes needing Claude review:**
1. Header "Tour" button: text only, no emoji ✅ built
2. Verizon/T-Mobile forwarding cards: "Sourced - not yet tested on a real phone" label ✅ built
3. Settings step (step 5): Business Name loads from real org API, never shows sample data ✅ built

> Trevor approved the tour flow on Dec 22. Claude reviews the recorded videos to confirm they match the approved flow.

---

## 📋 MISSING INFO - Trevor must supply

```
AZ_FIRST_NAME     =     (e.g. "Maria")
AZ_EMAIL          =     (e.g. "maria@agencyname.com")
AZ_AGENCY_NAME    =     (e.g. "Desert Sun Insurance")
AZ_CARRIER        =     (e.g. "State Farm" / "Allstate" / "Independent")
AZ_HOURS          =     (e.g. "Mon-Fri 9am-5pm MST")
AZ_LINES          =     (e.g. "auto, home, life, umbrella")
```

---

## 🔧 EXECUTION STEPS (run in order after all gates pass)

### Step 1 - Create org in production DB

> Run from project root. The trial starts at invite creation; Tara clock (voiceUsagePeriodStart) starts when she goes live.

```bash
cd /Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai

node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.organization.create({
  data: {
    name: 'AZ_AGENCY_NAME',
    plan: 'STARTER',
    planStatus: 'TRIAL',
    trialEndsAt: null,         // Set at go-live (POST /api/admin/go-live), NOT at invite
    quotePricing: false,       // Insurance: NEVER quotes premiums
    voiceMinuteCap: 500,       // Founding tier: 500 min/mo
    businessHours: { note: 'AZ_HOURS' },
  }
}).then(org => { console.log('ORG_ID=' + org.id, 'name=' + org.name); return p.\$disconnect(); });
"
```

> Save the printed `ORG_ID`. All subsequent steps use it.

---

### Step 2 - Seed Tara's insurance knowledge items

```bash
# Replace ORG_ID, AZ_CARRIER, AZ_LINES before running
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
Promise.all([
  p.knowledgeItem.create({ data: {
    organizationId: 'ORG_ID',
    type: 'CONTEXT',
    scope: 'PERMANENT',
    status: 'APPROVED',
    title: 'Insurance carrier',
    body: 'This is a AZ_CARRIER agency.',
    active: true,
  }}),
  p.knowledgeItem.create({ data: {
    organizationId: 'ORG_ID',
    type: 'CONTEXT',
    scope: 'PERMANENT',
    status: 'APPROVED',
    title: 'Lines of insurance offered',
    body: 'Lines of insurance we offer: AZ_LINES.',
    active: true,
  }}),
]).then(() => { console.log('Knowledge seeded'); return p.\$disconnect(); });
"
```

---

### Step 3 - Create Supabase auth user + 7-day invite link

> Supabase's default invite TTL is 24h. We use the Admin API to generate a link with 7-day expiry.

```bash
SUPABASE_URL="https://gedtdzvsbqxqdxbboqcj.supabase.co"
SERVICE_KEY=$(security find-generic-password -s "supabase-forgepipeline-v1-service-role" -a "forgepipelineai@gmail.com" -w)

# 1. Create the Supabase auth user
CREATE_RESP=$(curl -s -X POST "$SUPABASE_URL/auth/v1/admin/users" \
  -H "Authorization: Bearer $SERVICE_KEY" \
  -H "Content-Type: application/json" \
  -H "apikey: $SERVICE_KEY" \
  -d '{
    "email": "AZ_EMAIL",
    "email_confirm": false,
    "user_metadata": { "invited": true, "role": "OWNER" }
  }')

AZ_SUPA_ID=$(echo "$CREATE_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
echo "SUPA_ID=$AZ_SUPA_ID"

# 2. Generate 7-day invite link
LINK_RESP=$(curl -s -X POST "$SUPABASE_URL/auth/v1/admin/users/$AZ_SUPA_ID/links" \
  -H "Authorization: Bearer $SERVICE_KEY" \
  -H "Content-Type: application/json" \
  -H "apikey: $SERVICE_KEY" \
  -d '{
    "type": "invite",
    "redirect_to": "https://app.forgepipelineai.com/auth/callback",
    "options": { "expiry_in": 604800 }
  }')

INVITE_LINK=$(echo "$LINK_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('action_link','ERROR'))")
echo "INVITE_LINK=$INVITE_LINK"
```

> Save `AZ_SUPA_ID` and `INVITE_LINK`. Invite expires 7 days from creation - log the timestamp.

---

### Step 4 - Create app User record (links Supabase user → org)

The auth callback (`/auth/callback`) looks up the user by `supabaseId`. If not found it redirects to `/onboarding`. We pre-create the record so she lands directly on the dashboard.

```bash
# Replace ORG_ID, AZ_SUPA_ID, AZ_EMAIL, AZ_FIRST_NAME before running
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.user.create({
  data: {
    supabaseId: 'AZ_SUPA_ID',
    email: 'AZ_EMAIL',
    name: 'AZ_FIRST_NAME',
    role: 'OWNER',
    organizationId: 'ORG_ID',
  }
}).then(u => { console.log('User created: ' + u.id); return p.\$disconnect(); });
"
```

---

### Step 5 - Smoke-check before texting Trevor

```bash
# Confirm org + user exist and are linked
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.organization.findUnique({
  where: { id: 'ORG_ID' },
  include: { users: true, knowledgeItems: true }
}).then(org => {
  console.log('Org:', org.name, '| plan:', org.plan, '| quotePricing:', org.quotePricing);
  console.log('Users:', org.users.map(u => u.email + ' (' + u.role + ')'));
  console.log('Knowledge items:', org.knowledgeItems.length);
  return p.\$disconnect();
});
"
```

All green → proceed to Step 6.

---

### Step 6 - Text Trevor (two texts, in sequence)

**Sender:** +14706654006
**To:** +14043886888 (Trevor)
**Note:** Trevor has consented to 3T texts.

**TEXT 1:**
```
AZ onboarding: copy the next message and send it to her.
```

**TEXT 2 (message for her - Trevor copy-pastes this):**
```
Hi [AZ_FIRST_NAME]! Your ForgePipeline account is ready. Tap here to set it up and pick your password: [INVITE_LINK]

When you log in, a quick tour shows you around (about 3 minutes). There's also a short Quick Start guide in Help.

Your 14 free days don't start until Tara is live on your line, so no rush. When you're ready, we'll do a 20-minute call to turn on your call forwarding together.

Anything confusing, tap Feedback in the portal or text me. Your feedback shapes this. Thank you for being first!
- Trevor
```

> Substitute `[AZ_FIRST_NAME]` and `[INVITE_LINK]` with actual values before sending.

---

### Step 7 - Email Trevor (forwarding-ready welcome email draft)

**Subject:** `AZ is ready - your welcome email draft`

**Body (Trevor forwards to her):**
```
Subject: Your ForgePipeline account is ready, [AZ_FIRST_NAME]!

Hi [AZ_FIRST_NAME],

Your ForgePipeline account is set up and ready to go.

👉 Set your password and log in: [INVITE_LINK]

When you first log in, a short tour (about 3 minutes) walks you through the dashboard. You'll also find a Quick Start guide under Help.

Your 14 free days start the moment Tara goes live on your phone line - not today - so there's no rush.

When you're ready to go live, reply to this email and we'll schedule a quick 20-minute call to set up your call forwarding together.

Questions? Tap Feedback inside the portal anytime, or just reply here.

Thank you for being first. Your feedback directly shapes what we build next.

Talk soon,
Trevor
ForgePipeline AI
support@forgepipelineai.com
```

> Include the Tara welcome image header. Confirm welcome image path with Trevor (or use Tara-03 assets).

---

## 📌 IMPORTANT CONSTRAINTS

- **Do NOT text or email AZ directly.** Trevor sends everything.
- Invite link expires 7 days from creation - log the timestamp below.
- If AZ doesn't open in 7 days: re-run Step 3 (Step 2 link endpoint only) to generate a new link for the same user. Do NOT recreate the user.
- 3T texts to AZ (future follow-ups) require explicit consent from her first. Log consent when it happens.
- Plan: `STARTER`, `planStatus: TRIAL`. **`trialEndsAt: null` at invite** — set to `now + 14d` only when POST `/api/admin/go-live` fires. go-live route already handles this via Prisma + Stripe `trial_end`.

---

## 📝 EXECUTION LOG

| Timestamp | Action | Details |
|---|---|---|
| (pending) | Org created | ORG_ID: TBD |
| (pending) | Knowledge items seeded | carrier + lines |
| (pending) | Supabase invite created | Expires: TBD - SUPA_ID: TBD |
| (pending) | App User record created | |
| (pending) | Smoke-check passed | |
| (pending) | SMS sent to Trevor | |
| (pending) | Email sent to Trevor | |
