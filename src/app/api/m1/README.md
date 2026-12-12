# M1 — Approved-Prices Rules Engine

**Security Gate: Dec 17**
**Status: IMPLEMENTED (2026-12-12)**
**Purpose:** Tara + PCS bot can only quote prices that an owner has explicitly approved. No hardcoded amounts, no user-entered overrides.

## Architecture

| Route | Method | Auth | Purpose |
|---|---|---|---|
| `/api/m1/prices` | GET | Supabase session | Returns active approved price list for authenticated org |
| `/api/m1/validate` | POST | Service role Bearer token | Validates a price key before Tara quotes it |
| `/api/m1/admin` | POST | Supabase session + OWNER role | Add / update / retire approved prices |

## Schema

Prices live in `knowledge_items` where `type = 'PRICE'`. Two M1-specific columns were added in migration `20261212000000_m1_approved_prices`:

```sql
requiresHuman  BOOLEAN NOT NULL DEFAULT false  -- true = Tara must escalate, never quote
active         BOOLEAN NOT NULL DEFAULT true   -- false = retired, Tara escalates
```

Price metadata (`key`, `label`, `value`) is stored in `structuredJson`:

```json
{ "key": "diagnostic_fee", "label": "Diagnostic Fee", "value": "$89" }
```

The human-readable `body` field mirrors this as `"<label>: <value>"`.

## Rules

1. If `requires_human = true` → Tara NEVER quotes this. Says "my team will confirm pricing."
2. If `active = false` → price is retired, Tara reverts to escalation
3. Owner can only approve/retire via portal (`/admin`) or API (this endpoint)
4. All price quotations in Tara's system prompt reference the M1 API, not hardcoded values
5. Validate endpoint requires `SUPABASE_SERVICE_ROLE_KEY` or `M1_SERVICE_TOKEN` as Bearer token

## API Usage

### GET /api/m1/prices
```
Authorization: (Supabase cookie session)

Response: [
  { id, org_id, key, label, value, requires_human, active, approved_by, approved_at }
]
```

### POST /api/m1/validate
```
Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY | M1_SERVICE_TOKEN>
Content-Type: application/json

Body: { "key": "diagnostic_fee", "quoted_value": "$89", "org_id": "org_xxx" }
Response: { "allowed": true }
         { "allowed": false, "reason": "..." }
```

### POST /api/m1/admin
```
Authorization: (Supabase cookie session — OWNER role required)
Content-Type: application/json

Upsert: { "action": "upsert", "key": "diagnostic_fee", "label": "Diagnostic Fee", "value": "$89", "requires_human": false }
Retire: { "action": "retire", "key": "diagnostic_fee" }

Response: { "success": true, "action": "created|updated|retired", "id": "item_xxx" }
```

## Env Vars Required

| Var | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel | Client-side Supabase key |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel (server) | Service role key for validate endpoint |
| `DATABASE_URL` | Vercel | Prisma/Postgres connection string |
| `M1_SERVICE_TOKEN` | Optional | Alternative Bearer token for validate endpoint |

## Analytics Logging

All admin actions log to `analytics_events`:
- `event: 'price_change'`
- `properties: { action, key, label, value, requires_human, changedBy }`

## Types

See `src/types/m1.ts` for `ApprovedPrice`, `M1ValidateRequest`, `M1ValidateResponse`, `M1AdminRequest`.

## Tests

`src/tests/m1.test.ts` — unit tests for the three core rules:
1. Price list returns only active prices
2. `requires_human=true` → validate returns `allowed: false`
3. Non-owner role → admin returns 403
