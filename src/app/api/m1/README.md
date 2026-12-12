# M1 — Approved-Prices Rules Engine

**Security Gate: Dec 17**
**Purpose:** Tara + PCS bot can only quote prices that an owner has explicitly approved. No hardcoded amounts, no user-entered overrides.

## Architecture
- `route.ts` → GET /api/m1/prices → returns owner-approved price list for the authenticated org
- `/api/m1/validate` → POST → validates a quoted price against the approved list before Tara says it
- `/api/m1/admin` → POST → owner-only endpoint to add/update/remove approved prices

## Schema (KnowledgeItem with type='price')
```
knowledge_items table:
  - org_id (FK)
  - type: 'price' | 'policy' | 'faq'
  - key: string (e.g. 'diagnostic_fee', 'shingle_replacement_sq')
  - value: string (e.g. '$89', '$250–$350 per square')
  - approved_by: string (owner userId)
  - approved_at: timestamp
  - active: boolean
  - requires_human: boolean (true = Tara must escalate, never quote)
```

## Rules
1. If `requires_human = true` → Tara NEVER quotes this. Says "my team will confirm pricing."
2. If `active = false` → price is retired, Tara reverts to escalation
3. Owner can only approve/retire via portal (Dec 18 one-tap UI) or API (this endpoint)
4. All price quotations in Tara's system prompt reference the M1 API, not hardcoded values

## Status: IN PROGRESS (started 2026-12-12)
