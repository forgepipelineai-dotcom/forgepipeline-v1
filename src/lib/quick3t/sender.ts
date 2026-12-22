// ForgePipeline AI — Quick 3T Sender
// Builds, validates, and sends a 3T demo text from Trevor.
// Called from: Telegram handler, portal API, cron queue flusher.

import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// ─── Config ──────────────────────────────────────────────────────────────────

const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID!;
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN!;
// Low Volume messaging service (CEBF8VI VERIFIED) for 3T sends during MIXED campaign review
const MESSAGING_SERVICE = 'MGe64a80f6397a71a1ecd155b107e80ff2';
const DEMO_BASE = 'https://forgepipelineai.com/tara';
const TREVOR_PHONE = '+14043886888';
const OWNER_TELEGRAM_ID = '5995590724';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ConsentSource =
  | 'gave_it_to_me'
  | 'asked_for_info'
  | 'called_or_texted'
  | 'form_or_demo'
  | 'verbal_on_call';

export interface Quick3TInput {
  phone: string;              // raw (will be normalised)
  name?: string | null;
  trade?: string | null;
  look?: number | null;       // 1-13 avatar index
  consent_source: ConsentSource;
}

export interface Quick3TResult {
  status: 'sent' | 'queued' | 'skipped';
  reason?: string;
  sid?: string;
  queued_for?: string;
  lead_id?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function normalisePhone(raw: string): string | null {
  const digits = String(raw).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (digits.length !== 10) return null;
  return `+1${digits}`;
}

export function formatDisplay(e164: string): string {
  const d = e164.replace('+1', '');
  return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
}

function buildDemoLink(name?: string | null, trade?: string | null, look?: number | null): string {
  const params = new URLSearchParams();
  if (name) params.set('for', name.split(' ')[0]); // first name only
  if (trade) params.set('trade', trade.toLowerCase());
  // avatar= always included (default 1 if not specified) per 2026-12-12 spec
  const avatar = (look && look >= 1 && look <= 13) ? look : 2; // 2 matches 3t-header.jpg (curly auburn hair, glasses)
  params.set('avatar', String(avatar));
  params.set('utm_source', '3t');
  params.set('utm_campaign', 'founding');
  const qs = params.toString();
  return `${DEMO_BASE}${qs ? '?' + qs : ''}`;
}

// UNIVERSAL 3T TEXT (2026-12-12) -- same body with or without a name.
// The link personalises (for=, trade=, avatar=) but the body never changes.
function buildMessageBody(_firstName: string | null | undefined, demoLink: string): string {
  return [
    `Hello, this is ForgePipeline AI, and I would like to introduce you to TARA, The Automated Reception Agent. She answers your missed calls, captures leads, and handles callers professionally. Try her here for yourself and see how she'd handle your customers:`,
    '',
    demoLink,
    '',
    `Reply STOP to opt out.`,
  ].join('\n');
}

// ─── Safety Checks ───────────────────────────────────────────────────────────

interface SafetyResult {
  ok: boolean;
  reason?: string;
}

async function safetyCheck(phone_e164: string): Promise<SafetyResult> {
  const client = await pool.connect();
  try {
    // 1. STOP opt-out: check Twilio messages table or our opt_outs list
    // We use Twilio's own opt-out management — if they replied STOP, Twilio blocks delivery automatically.
    // Additionally check our leads table for opt_out flag (future field).

    // 2. 30-day dedup: did we send a 3T to this number in the last 30 days?
    const dedup = await client.query(
      `SELECT id FROM leads 
       WHERE phone_e164 = $1 
         AND source = '3t' 
         AND created_at > NOW() - INTERVAL '30 days'
       LIMIT 1`,
      [phone_e164]
    );
    if (dedup.rows.length > 0) {
      return { ok: false, reason: `Already sent a 3T to ${formatDisplay(phone_e164)} within the last 30 days. Skipping.` };
    }

    // 3. Already a customer? (status = 'customer')
    const customer = await client.query(
      `SELECT id FROM leads WHERE phone_e164 = $1 AND status = 'customer' LIMIT 1`,
      [phone_e164]
    );
    if (customer.rows.length > 0) {
      return { ok: false, reason: `${formatDisplay(phone_e164)} is already a customer. Skipping 3T.` };
    }

    return { ok: true };
  } finally {
    client.release();
  }
}

// ─── Time Zone Window ─────────────────────────────────────────────────────────

function isInSendWindow(phone_e164: string): boolean {
  // Approximate time zone by area code (US-only for now — default ET for 404/470/678)
  const areaCode = phone_e164.replace('+1', '').slice(0, 3);
  
  // Simple mapping: most FP leads are in ET, so default ET
  // Could expand with a full area-code → tz map
  const tzMap: Record<string, string> = {
    // ET: 404, 470, 678, 770 (Atlanta), 212, 646 (NYC), etc.
    // CT: 312, 773 (Chicago)
    // MT: 303, 720 (Denver)
    // PT: 310, 213, 415, 503 (LA, SF, Portland)
  };
  
  const tz = tzMap[areaCode] || 'America/New_York';
  
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    hour12: false,
  });
  const hour = parseInt(formatter.format(now), 10);
  return hour >= 8 && hour < 21; // 8:00 AM to 8:59 PM
}

function next8amET(): string {
  const now = new Date();
  // Next 8am ET
  const et = new Date(now.toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const target = new Date(et);
  target.setHours(8, 0, 0, 0);
  if (et.getHours() >= 8) target.setDate(target.getDate() + 1);
  return target.toISOString();
}

// ─── Twilio Send ──────────────────────────────────────────────────────────────

const HEADER_IMAGE_URL = 'https://forgepipelineai.com/assets/img/tara03-avatar-mms.jpg'; // Tara-03 (latin, decision: 2026-12-15)

async function twilioSend(to: string, body: string): Promise<string> {
  const encoded = new URLSearchParams({
    To: to,
    MessagingServiceSid: MESSAGING_SERVICE,
    Body: body,
    MediaUrl: HEADER_IMAGE_URL, // Always send with 3t-header.jpg per spec
  });
  const resp = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/Messages.json`,
    {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(`${TWILIO_SID}:${TWILIO_TOKEN}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: encoded.toString(),
    }
  );
  const data = await resp.json() as { sid?: string; error_message?: string; status?: string };
  if (data.error_message) throw new Error(`Twilio: ${data.error_message}`);
  return data.sid ?? 'unknown';
}

// ─── GHL Sync ─────────────────────────────────────────────────────────────────

async function syncGHL(phone_e164: string, name: string | null | undefined, trade: string | null | undefined): Promise<void> {
  const apiKey = process.env.GHL_API_KEY_DEMO;
  if (!apiKey || apiKey.length < 10) return;
  
  const GHL_BASE = 'https://services.leadconnectorhq.com';
  const location = 'UGYrGVYl23V0VDIwrWe9';
  const tags = ['fpa-lead', '3t-sent', trade ? `trade-${trade}` : 'trade-unknown'].filter(Boolean);
  
  try {
    const firstName = name ? name.split(' ')[0] : undefined;
    const lastName = name ? name.split(' ').slice(1).join(' ') || undefined : undefined;
    
    // Upsert contact
    const payload: Record<string, unknown> = { locationId: location, phone: phone_e164, tags };
    if (firstName) payload.firstName = firstName;
    if (lastName) payload.lastName = lastName;
    
    await fetch(`${GHL_BASE}/contacts/upsert`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Fire-and-forget, non-fatal
  }
}

// ─── DB Upsert ───────────────────────────────────────────────────────────────

async function upsertLead(params: {
  phone_e164: string;
  name?: string | null;
  trade?: string | null;
  consent_source: ConsentSource;
  avatar?: number | null;
  utm_campaign?: string;
}): Promise<string | null> {
  const client = await pool.connect();
  try {
    const result = await client.query(
      `INSERT INTO leads (phone_e164, name, trade, source, utm_source, utm_campaign, consent, confirmed, status)
       VALUES ($1, $2, $3, '3t', '3t', 'founding', true, true, 'new')
       ON CONFLICT (phone_e164) DO UPDATE
         SET name = COALESCE(NULLIF(EXCLUDED.name,''), leads.name),
             trade = COALESCE(NULLIF(EXCLUDED.trade,''), leads.trade),
             utm_source = EXCLUDED.utm_source,
             utm_campaign = EXCLUDED.utm_campaign,
             updated_at = NOW()
       RETURNING id`,
      [params.phone_e164, params.name ?? null, params.trade ?? null]
    );
    return result.rows[0]?.id ?? null;
  } finally {
    client.release();
  }
}

// ─── Queue Storage ────────────────────────────────────────────────────────────

async function queueSend(input: Quick3TInput, phone_e164: string, sendAt: string): Promise<void> {
  const client = await pool.connect();
  try {
    // Store in lead_events as a queued send
    await client.query(
      `INSERT INTO lead_events (source, raw) VALUES ('3t_queued', $1::jsonb)`,
      [JSON.stringify({ phone_e164, name: input.name, trade: input.trade, look: input.look, consent_source: input.consent_source, send_at: sendAt })]
    );
  } finally {
    client.release();
  }
}

// ─── Main Export ─────────────────────────────────────────────────────────────

export async function sendQuick3T(input: Quick3TInput): Promise<Quick3TResult> {
  // 1. Normalise phone
  const phone_e164 = normalisePhone(input.phone);
  if (!phone_e164) {
    return { status: 'skipped', reason: `Invalid phone number: ${input.phone}. Must be 10-digit US.` };
  }

  // 2. Safety checks
  const safety = await safetyCheck(phone_e164);
  if (!safety.ok) {
    return { status: 'skipped', reason: safety.reason };
  }

  // 3. Time zone check
  if (!isInSendWindow(phone_e164)) {
    const sendAt = next8amET();
    await queueSend(input, phone_e164, sendAt);
    return { status: 'queued', queued_for: '8:00 AM ET' };
  }

  // 4. Build message
  const firstName = input.name ? input.name.trim().split(/\s+/)[0] : null;
  const demoLink = buildDemoLink(input.name, input.trade, input.look);
  const body = buildMessageBody(firstName, demoLink);

  // 5. Send
  const sid = await twilioSend(phone_e164, body);

  // 6. Store lead
  const leadId = await upsertLead({
    phone_e164,
    name: input.name,
    trade: input.trade,
    consent_source: input.consent_source,
    avatar: input.look,
  }).catch(() => null);

  // 7. GHL sync (fire-and-forget)
  void syncGHL(phone_e164, input.name, input.trade).catch(() => {});

  return { status: 'sent', sid, lead_id: leadId ?? undefined };
}

// ─── Flush queued sends (called by 8am cron) ─────────────────────────────────

export async function flushQueued3T(): Promise<{ flushed: number; failed: number }> {
  const client = await pool.connect();
  let flushed = 0, failed = 0;
  try {
    const rows = await client.query(
      `SELECT id, raw FROM lead_events 
       WHERE source = '3t_queued' 
         AND (raw->>'send_at')::timestamptz <= NOW()
       ORDER BY created_at LIMIT 50`
    );
    
    for (const row of rows.rows) {
      try {
        const data = row.raw as Quick3TInput & { phone_e164: string; send_at: string };
        const result = await sendQuick3T({ ...data, phone: data.phone_e164 });
        if (result.status !== 'skipped') {
          await client.query('DELETE FROM lead_events WHERE id = $1', [row.id]);
          flushed++;
        }
      } catch {
        failed++;
      }
    }
  } finally {
    client.release();
  }
  return { flushed, failed };
}
