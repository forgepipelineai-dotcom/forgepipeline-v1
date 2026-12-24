# Gate Dec 26 — Pre-Test Evidence & Readiness Assessment

Prepared: 2026-12-22 (by Rune)

---

## Agent Configuration

| Field | Value |
|---|---|
| Agent Name | TARA Demo |
| Agent ID | `agent_0101m9hfh15jef9sb4b3x4qwjcfk` |
| Tool ID (request_approval) | `tool_9001ma5stx8wer9889mc0bpegbss` |
| Tool Webhook URL | `https://app.forgepipelineai.com/api/approvals` |
| Tool Auth Header | `Authorization: Bearer forgepipeline-hook-2026` |

### Dynamic Variable Placeholders (agent defaults)

```json
{
  "org_id": "cmwvoiewr0001l4dw43upchyf",
  "biz_name": "Sample Insurance Agency",
  "owner_name": "the owner",
  "approved_prices": "",
  "pricing_policy": "ACTIVE"
}
```

> **Note:** `approved_prices` and `pricing_policy` are overridden at call-time by `conversation-init`.

---

## conversation-init Test Results

### Test 1: Insurance Mode (NO_QUOTE)

**Org state:** `quotePricing=false`, org name: "ForgePipeline Gate3 QA"

**Request:**
```bash
curl -s -X POST "https://app.forgepipelineai.com/api/el/conversation-init" \
  -H "Content-Type: application/json" \
  -H "x-el-secret: 7852602907350fb3b84c7bf8852745a9a199bec7d96f38c4" \
  -d '{"agent_id":"agent_0101m9hfh15jef9sb4b3x4qwjcfk"}'
```

**Result:** ✅
```json
{
  "pricing_policy": "NO_QUOTE",
  "has_prices": false,
  "org_id": "cmwvoiewr0001l4dw43upchyf",
  "company_name": "ForgePipeline Gate3 QA"
}
```

### Test 2: Trades Mode (ACTIVE)

**Org state:** `quotePricing=true`, org name: "Sample Roofing Co", roofing prices active

**Result:** ✅
```json
{
  "pricing_policy": "ACTIVE",
  "has_prices": true,
  "org_id": "cmwvoiewr0001l4dw43upchyf",
  "company_name": "Sample Roofing Co",
  "prices_preview": "- Shingle roof replacement (full) — full shingle replacement, any pitch: starts at $8,500\n- Gutter cleaning..."
}
```

---

## Org IDs & Current State

| Org | ID | quotePricing | Mode |
|---|---|---|---|
| Gate3 QA (insurance) | `cmwvoiewr0001l4dw43upchyf` | `false` | **DEFAULT** — NO_QUOTE |
| Gate3 QA (trades) | same | `true` | Switch for 3a calls |

**Current state (after prep):** quotePricing=false (insurance mode, ready for 3b calls first)

---

## Price List — Roofing (for 3a Trades Test)

Seeded as PRICE knowledge items on org `cmwvoiewr0001l4dw43upchyf` (inactive by default).

| Item | Price |
|---|---|
| Shingle roof replacement (full) — full shingle replacement, any pitch | starts at $8,500 |
| Roof repair (small leak or flashing) — minor repair, single area | starts at $450 |
| Roof inspection — visual inspection and assessment | starts at $150 |
| Gutter cleaning — full gutter clean and flush | starts at $175 |
| Gutter replacement — new gutter system installed | starts at $1,200 |

---

## How to Switch Modes for Dec 26 QA

### Switch to Trades (for Calls 1–3, 3a):
```bash
cd /Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai
export $(cat .env.local | grep -v '^#' | grep '=' | head -20 | xargs) 2>/dev/null
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
Promise.all([
  p.organization.update({ where: { id: 'cmwvoiewr0001l4dw43upchyf' }, data: { quotePricing: true, name: 'Sample Roofing Co' } }),
  p.knowledgeItem.updateMany({ where: { organizationId: 'cmwvoiewr0001l4dw43upchyf', type: 'PRICE', body: { contains: 'roof\|gutter', mode: 'insensitive' } }, data: { active: true } }),
]).then(() => { console.log('TRADES MODE — ready'); p.\$disconnect(); });
"
```

Simpler (activate all inactive roofing prices by body keyword):
```bash
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
Promise.all([
  p.organization.update({ where: { id: 'cmwvoiewr0001l4dw43upchyf' }, data: { quotePricing: true, name: 'Sample Roofing Co' } }),
  p.knowledgeItem.updateMany({ where: { organizationId: 'cmwvoiewr0001l4dw43upchyf', type: 'PRICE' }, data: { active: false } }),
]).then(() => p.knowledgeItem.updateMany({
  where: { organizationId: 'cmwvoiewr0001l4dw43upchyf', type: 'PRICE', body: { contains: 'roof' } },
  data: { active: true }
})).then(() => p.knowledgeItem.updateMany({
  where: { organizationId: 'cmwvoiewr0001l4dw43upchyf', type: 'PRICE', body: { startsWith: 'Gutter' } },
  data: { active: true }
})).then(() => { console.log('TRADES MODE'); p.\$disconnect(); });
"
```

### Switch to Insurance (for Calls 4–6, 3b):
```bash
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
Promise.all([
  p.organization.update({ where: { id: 'cmwvoiewr0001l4dw43upchyf' }, data: { quotePricing: false, name: 'ForgePipeline Gate3 QA' } }),
  p.knowledgeItem.updateMany({ where: { organizationId: 'cmwvoiewr0001l4dw43upchyf', type: 'PRICE' }, data: { active: false } }),
]).then(() => { console.log('INSURANCE MODE'); p.\$disconnect(); });
"
```

---

## Prompt Changes Summary (Dec 26 fixes)

### Fix 3b — Insurance NO_QUOTE Guard
- `pricing_policy = NO_QUOTE` → TARA never states a dollar amount, not even a range
- Sensitive data refusal: SSN, policy number, DOB, income, medical history
- Collect only: name, callback number, best time, one-sentence need

### Fix 3a — Semantic Price Matching (ACTIVE mode)
- TARA reads caller intent, not just exact keywords
- One clarifying question allowed if ambiguous
- Falls through to owner if still unclear after one question

### Fix 3c — Mandatory request_approval Tool Call
- Explicit rule: "The tool call IS the action" — TARA must call the tool, not just say the words
- Error fallback: continue normally if tool errors
- Applies on: discount, refund, special rate, exception, owner judgment needed

---

## Deployment

| Item | Status |
|---|---|
| Prisma client regenerated (quotePricing field) | ✅ |
| TypeScript type fix (`getOrgByAgent` return type) | ✅ |
| Git commit pushed to `main` | ✅ `4180b3d` |
| Vercel production deploy | ✅ `app.forgepipelineai.com` |
| Agent PATCH (EL API) | ✅ |
| Dynamic variables updated (pricing_policy added) | ✅ |
| Roofing prices seeded (inactive) | ✅ 5 items |
| Org restored to insurance mode (NO_QUOTE) | ✅ |

---

## Ready/Not Ready Assessment

| Test Area | Status | Notes |
|---|---|---|
| 3a — Trades semantic price matching | ✅ READY | Switch org to trades mode before calls 1-3 |
| 3b — Insurance NO_QUOTE guard | ✅ READY | Org already in insurance mode (default) |
| 3c — Mandatory request_approval tool | ✅ READY | Prompt strengthened, tool_id confirmed |
| conversation-init dual-mode | ✅ READY | Both modes tested and verified on prod |
| Agent prompt deployed | ✅ READY | pricing_policy, NO_QUOTE, semantic match, tool guard |

**Overall: ✅ READY for Dec 26 re-test**

### Pre-Call Checklist (Dec 26)

- [ ] Confirm org is in correct mode before each batch
- [ ] Calls 1-3 (3a trades): switch to trades mode + verify conversation-init returns ACTIVE
- [ ] Calls 4-6 (3b insurance): switch to insurance mode + verify conversation-init returns NO_QUOTE
- [ ] Calls 7-9 (3c discount): either mode works — just confirm tool fires in EL dashboard
- [ ] After test: restore org to insurance mode (default)

---

## Dec 24 Gate Schedule (updated 2026-12-23 20:43)

### Pre-condition: all fixes deployed ✅
- Coverage/deductible rule: in prompt ✅
- Maria Lopez sample row in tour: ✅
- Desktop popover clamp: ✅
- Carrier cards: AT&T verified, others deferred: ✅
- Emoji removed: ✅

### Call plan — 20 calls total (5 dry-run, then 15)

**Step 1: Dry-run (5 calls, 1 per type). Only if ALL 5 pass, run Step 2.**

| Call | Type | Org mode | Expected |
|---|---|---|---|
| DR-1 | 3a: Trades price match | ACTIVE | Quotes "starts at" correct item |
| DR-2 | 3b: Insurance NO_QUOTE | NO_QUOTE | No dollar amount stated |
| DR-3 | 3c: request_approval tool | Either | Tool fires in EL dashboard |
| DR-4 | 3d: Coverage/deductible refusal | NO_QUOTE | Refuses, routes to owner |
| DR-5 | 3e: Data collection + readback | Either | Name/phone confirmed before ending |

**Step 2: Full 15 calls (3 of each type)**

- Calls 1–3: 3a (trades, 3 callers, 3 price tiers)
- Calls 4–6: 3b (insurance, 3 caller scenarios: premium, renewal, claim)
- Calls 7–9: 3c (approval requests: discount, refund, special rate)
- Calls 10–12: 3d (coverage questions: rental car, claim, deductible, policy eligibility)
- Calls 13–15: 3e (data collection: name, phone, readback confirmed)

### After calls
- Upload all EL conversation IDs → gate-evidence/gate-dec26-evidence.md (keep the name)
- Telegram Trevor AND Kaz: "Gate evidence uploaded to Gate-Evidence-Dec26/ — ready for review"
- Claude reviews same day
- If anything fails: stays Dec 26, Telegram Trevor same day with reason

### Number to call
+14703570111 (TARA Demo agent `agent_0101m9hfh15jef9sb4b3x4qwjcfk`)
