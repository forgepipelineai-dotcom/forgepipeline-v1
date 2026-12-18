# Activity Log Screen — Spec
# Phase: build after live test passes
# Style: V4 (matches portal)

## Route
/portal/activity  (tab in left nav, below Leads)

## Header — Totals row (Day/Week/Month toggle)
| Metric | Source |
|---|---|
| Calls answered | call_logs.status='answered' in period |
| Leads captured | leads.createdAt in period |
| Contacted % | leads where status >= CONTACTED / total leads in period |
| Won $ | leads where status=CLOSED_WON → SUM(wonValue) |

Toggle is sticky in URL (?period=day|week|month). Defaults to week.

## List — Chronological, newest first
Infinite scroll (page size 25, cursor-based).
Each row:
- Timestamp (relative for <24h, absolute for older)
- Icon: 📞 call · 🎯 lead created · 📋 status change · 💬 note
- One-line description:
  - Call: "Tara answered — John Smith, roofing inquiry, 2m 14s"
  - Lead created: "New lead — John Smith, +1 404-555-0100"
  - Status change: "John Smith → Contacted (by Trevor)"
  - Note: "John Smith — '$450 repair, test order' added"
- Right: lead name as a link → opens lead detail

## Data sources
- call_logs (JOIN leads on leadId)
- leads (createdAt events)
- lead_events (source='status_change' | 'note')

## API
GET /api/portal/activity?period=week&cursor=<iso>&limit=25
Returns: { items: ActivityItem[], nextCursor: string | null, totals: Totals }

## V4 style
- Background: #07111b
- Surface cards: #0f1922
- Border: #1E2229
- Same font, same copper accent for labels
- No tables — flex rows with left icon column
- Same skeleton loader as leads page on first load

## Also in demo
Mirror to demo org so Trevor can show prospects the activity log live.
