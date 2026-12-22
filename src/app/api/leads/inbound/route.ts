export const dynamic = 'force-dynamic';
// ForgePipeline AI - Public Lead Capture Endpoint
// POST /api/leads/inbound
//
// Used by:
//   - forgepipeline.online/tara/api/leads.php (PHP proxy)
//   - ElevenLabs post-call webhook relay
//   - Website lead form via forgepipeline.online proxy
//
// Security: CORS restricted, honeypot, timing check, IP rate limit
// DB: direct pg with DATABASE_URL (bypasses RLS; server-side only)
// GHL sync: fire-and-forget, never fails the response

import { NextRequest, NextResponse } from 'next/server';
import { appendWaitlistRow } from '@/lib/sheets/waitlist';
import { Pool } from 'pg';

// ─── DB ──────────────────────────────────────────────────────────────────────

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// ─── CORS ────────────────────────────────────────────────────────────────────

const ALLOWED_ORIGINS = [
  'https://forgepipeline.online',
  'https://forgepipelineai.com',
  'https://www.forgepipelineai.com',
  'http://localhost:3000',
  'http://localhost:3001',
];

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

export async function OPTIONS(req: NextRequest) {
  const origin = req.headers.get('origin');
  return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
}

// ─── Validation helpers ───────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i;

function normalizePhone(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (digits.length !== 10) return null;
  return `+1${digits}`;
}

function normalizeEmail(raw: string): string | null {
  const e = String(raw || '').trim().toLowerCase();
  return EMAIL_RE.test(e) ? e : null;
}

function normalizeName(raw: string): string | null {
  const n = String(raw || '').trim();
  return n.split(/\s+/).filter(Boolean).length >= 2 ? n : null;
}

// ─── GHL Sync (fire-and-forget) ───────────────────────────────────────────────

async function syncToGHL(lead: {
  name?: string | null;
  phone_e164?: string | null;
  email?: string | null;
  source?: string | null;
  trade?: string | null;
  best_time?: string | null;
}) {
  const apiKey = process.env.GHL_API_KEY_DEMO;
  if (!apiKey || apiKey.length < 10) {
    console.warn('[GHL] GHL_API_KEY_DEMO not configured or appears to be a placeholder -- skipping GHL sync');
    return;
  }

  const GHL_LOCATION = 'UGYrGVYl23V0VDIwrWe9';
  const GHL_BASE = 'https://services.leadconnectorhq.com';

  try {
    // Build contact payload
    const tags: string[] = ['fpa-lead'];
    if (lead.source) tags.push(`src-${lead.source}`);
    if (lead.trade) tags.push(`trade-${lead.trade}`);

    const firstName = lead.name ? lead.name.split(' ')[0] : undefined;
    const lastName = lead.name ? lead.name.split(' ').slice(1).join(' ') || undefined : undefined;

    const contactPayload: Record<string, unknown> = {
      locationId: GHL_LOCATION,
      tags,
    };
    if (firstName) contactPayload.firstName = firstName;
    if (lastName) contactPayload.lastName = lastName;
    if (lead.phone_e164) contactPayload.phone = lead.phone_e164;
    if (lead.email) contactPayload.email = lead.email;
    if (lead.best_time) {
      contactPayload.customFields = [
        { key: 'best_time_to_contact', field_value: lead.best_time },
      ];
    }

    // Try to find existing contact
    let existingId: string | null = null;
    const lookupPhone = lead.phone_e164;
    const lookupEmail = lead.email;

    if (lookupPhone) {
      const r = await fetch(
        `${GHL_BASE}/contacts/search/duplicate?locationId=${GHL_LOCATION}&phone=${encodeURIComponent(lookupPhone)}`,
        { headers: { Authorization: `Bearer ${apiKey}`, Version: '2021-07-28' } }
      );
      if (r.ok) {
        const d = await r.json();
        if (d?.contact?.id) existingId = d.contact.id;
      }
    }

    if (!existingId && lookupEmail) {
      const r = await fetch(
        `${GHL_BASE}/contacts/search/duplicate?locationId=${GHL_LOCATION}&email=${encodeURIComponent(lookupEmail)}`,
        { headers: { Authorization: `Bearer ${apiKey}`, Version: '2021-07-28' } }
      );
      if (r.ok) {
        const d = await r.json();
        if (d?.contact?.id) existingId = d.contact.id;
      }
    }

    if (existingId) {
      // Update existing
      await fetch(`${GHL_BASE}/contacts/${existingId}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Version: '2021-07-28',
        },
        body: JSON.stringify(contactPayload),
      });
    } else {
      // Create new
      await fetch(`${GHL_BASE}/contacts/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Version: '2021-07-28',
        },
        body: JSON.stringify(contactPayload),
      });
    }
  } catch (err) {
    console.error('[GHL] Sync error (non-fatal):', err);
  }
}

// ─── Upsert lead ─────────────────────────────────────────────────────────────

async function upsertLead(data: {
  source: string;
  name?: string | null;
  business?: string | null;
  phone_e164?: string | null;
  email?: string | null;
  best_time?: string | null;
  trade?: string | null;
  need?: string | null;
  urgent?: boolean | null;
  avatar?: string | null;
  for_param?: string | null;
  utm_source?: string | null;
  utm_campaign?: string | null;
  consent?: boolean | null;
  confirmed?: boolean | null;
  notes?: string | null;
}): Promise<string> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let leadId: string | null = null;

    // Try to find existing lead by phone, then email
    if (data.phone_e164) {
      const r = await client.query('SELECT id FROM leads WHERE phone_e164 = $1 LIMIT 1', [data.phone_e164]);
      if (r.rows.length > 0) leadId = r.rows[0].id;
    }
    if (!leadId && data.email) {
      const r = await client.query('SELECT id FROM leads WHERE lower(email) = $1 LIMIT 1', [data.email]);
      if (r.rows.length > 0) leadId = r.rows[0].id;
    }

    if (leadId) {
      // Update: only fill in null/empty fields
      await client.query(
        `UPDATE leads SET
          updated_at = NOW(),
          name       = COALESCE(NULLIF(name, ''),       $2),
          business   = COALESCE(NULLIF(business, ''),   $3),
          phone_e164 = COALESCE(NULLIF(phone_e164, ''), $4),
          email      = COALESCE(NULLIF(email, ''),      $5),
          best_time  = COALESCE(NULLIF(best_time, ''),  $6),
          trade      = COALESCE(NULLIF(trade, ''),      $7),
          need       = COALESCE(NULLIF(need, ''),       $8),
          urgent     = COALESCE(urgent,                 $9),
          avatar     = COALESCE(NULLIF(avatar, ''),     $10),
          for_param  = COALESCE(NULLIF(for_param, ''),  $11),
          utm_source = COALESCE(NULLIF(utm_source, ''), $12),
          utm_campaign = COALESCE(NULLIF(utm_campaign, ''), $13),
          consent    = COALESCE(consent,                $14),
          confirmed  = COALESCE(confirmed,              $15),
          notes      = COALESCE(NULLIF(notes, ''),      $16)
        WHERE id = $1`,
        [
          leadId,
          data.name || null,
          data.business || null,
          data.phone_e164 || null,
          data.email || null,
          data.best_time || null,
          data.trade || null,
          data.need || null,
          data.urgent ?? null,
          data.avatar || null,
          data.for_param || null,
          data.utm_source || null,
          data.utm_campaign || null,
          data.consent ?? null,
          data.confirmed ?? null,
          data.notes || null,
        ]
      );
    } else {
      // Insert new lead
      const r = await client.query(
        `INSERT INTO leads
          (source, name, business, phone_e164, email, best_time, trade, need, urgent, avatar,
           for_param, utm_source, utm_campaign, consent, confirmed, notes, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'new')
         RETURNING id`,
        [
          data.source,
          data.name || null,
          data.business || null,
          data.phone_e164 || null,
          data.email || null,
          data.best_time || null,
          data.trade || null,
          data.need || null,
          data.urgent ?? null,
          data.avatar || null,
          data.for_param || null,
          data.utm_source || null,
          data.utm_campaign || null,
          data.consent ?? null,
          data.confirmed ?? null,
          data.notes || null,
        ]
      );
      leadId = r.rows[0].id;
    }

    await client.query('COMMIT');
    return leadId as string;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ─── Log event ───────────────────────────────────────────────────────────────

async function logEvent(leadId: string, source: string, raw: unknown) {
  try {
    await pool.query(
      'INSERT INTO lead_events (lead_id, source, raw) VALUES ($1, $2, $3)',
      [leadId, source, JSON.stringify(raw)]
    );
  } catch (err) {
    console.error('[leads/inbound] logEvent error (non-fatal):', err);
  }
}

// ─── POST /api/leads/inbound ──────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  const headers = corsHeaders(origin);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400, headers });
  }

  // ── Honeypot check ────────────────────────────────────────────────────────
  if (body.hp && String(body.hp).trim() !== '') {
    return NextResponse.json({ ok: true }, { status: 200, headers });
  }

  // ── Timing check ─────────────────────────────────────────────────────────
  if (typeof body.ms === 'number' && body.ms < 3000) {
    return NextResponse.json({ ok: true }, { status: 200, headers });
  }

  // ── Validate required fields ──────────────────────────────────────────────
  const name = normalizeName(String(body.name || ''));
  const phone_e164 = body.phone ? normalizePhone(String(body.phone)) : null;
  const email = body.email ? normalizeEmail(String(body.email)) : null;
  const source = String(body.source || 'website').slice(0, 50);

  // Need at least phone or email
  if (!phone_e164 && !email) {
    return NextResponse.json({ error: 'Phone or email required' }, { status: 400, headers });
  }

  if (body.name && !name) {
    return NextResponse.json({ error: 'Name must be at least first and last name' }, { status: 400, headers });
  }

  if (body.email && !email) {
    return NextResponse.json({ error: 'Invalid email address' }, { status: 400, headers });
  }

  if (body.phone && !phone_e164) {
    return NextResponse.json({ error: 'Phone must be a 10-digit US number' }, { status: 400, headers });
  }

  // ── IP rate limit: same IP within 60 seconds ─────────────────────────────
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '0.0.0.0';

  try {
    const rateCheck = await pool.query(
      `SELECT id FROM lead_events
       WHERE source = $1 AND created_at > NOW() - INTERVAL '60 seconds'
       LIMIT 1`,
      [`ip:${ip}`]
    );
    if (rateCheck.rows.length > 0) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers });
    }
  } catch (err) {
    console.error('[leads/inbound] rate limit check error (non-fatal):', err);
  }

  // ── Upsert lead ───────────────────────────────────────────────────────────
  let leadId: string;
  try {
    leadId = await upsertLead({
      source,
      name,
      business: body.business ? String(body.business).slice(0, 200) : null,
      phone_e164,
      email,
      best_time: body.best_time ? String(body.best_time).slice(0, 100) : null,
      trade: body.trade ? String(body.trade).slice(0, 50) : null,
      need: body.need ? String(body.need).slice(0, 500) : null,
      urgent: typeof body.urgent === 'boolean' ? body.urgent : null,
      avatar: body.avatar ? String(body.avatar).slice(0, 200) : null,
      for_param: body.for_param ? String(body.for_param).slice(0, 100) : null,
      utm_source: body.utm_source ? String(body.utm_source).slice(0, 100) : null,
      utm_campaign: body.utm_campaign ? String(body.utm_campaign).slice(0, 100) : null,
      consent: typeof body.consent === 'boolean' ? body.consent : null,
      confirmed: typeof body.confirmed === 'boolean' ? body.confirmed : null,
      notes: body.notes ? String(body.notes).slice(0, 2000) : null,
    });
  } catch (err) {
    console.error('[leads/inbound] upsert error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500, headers });
  }

  // ── Log event (rate limit key + raw payload) ──────────────────────────────
  await Promise.all([
    logEvent(leadId, `ip:${ip}`, {}),   // rate limit marker
    logEvent(leadId, source, body),
  ]);

  // ── Waitlist → Google Sheets (fire-and-forget for workforce_waitlist) ─────
  if (source === 'workforce_waitlist') {
    const roles = Array.isArray(body.roles)
      ? (body.roles as unknown[]).map(String).slice(0, 20)
      : [];
    const consentText = body.consent_text ? String(body.consent_text).slice(0, 500) : '';
    const pageUrl = body.page_url ? String(body.page_url).slice(0, 300) : '';
    // Await Sheets write (with timeout) — fire-and-forget truncated by Vercel after response
    try {
      await Promise.race([
        appendWaitlistRow({
          timestamp: new Date().toISOString(),
          name,
          business: body.business ? String(body.business).slice(0, 200) : null,
          email,
          phone: phone_e164,
          roles,
          consentText,
          pageUrl,
          leadId,
        }),
        new Promise<void>((_, reject) =>
          setTimeout(() => reject(new Error('Sheets write timeout')), 8000)
        ),
      ]);
    } catch (err) {
      console.error('[Sheets] waitlist append error (non-fatal):', err);
    }
  }

  // ── GHL sync (fire-and-forget) ────────────────────────────────────────────
  syncToGHL({
    name,
    phone_e164,
    email,
    source,
    trade: body.trade ? String(body.trade) : null,
    best_time: body.best_time ? String(body.best_time) : null,
  }).catch((err) => console.error('[GHL] fire-and-forget error:', err));

  return NextResponse.json({ ok: true }, { status: 200, headers });
}
