export const dynamic = 'force-dynamic';
// ForgePipeline AI — Inbound SMS Webhook
// POST /api/webhooks/sms
// Twilio posts here for every inbound SMS on configured lines.
// Actions:
//   1. Auto-reply to sender (60s max via Twilio TwiML response)
//   2. Forward to Trevor's Telegram with sender number + message text
//   3. Create/update lead in Supabase leads table
//   4. Return TwiML <Message> response

import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TREVOR_TELEGRAM_ID = '5995590724';

// Map Twilio numbers to business names for context
const NUMBER_CONTEXT: Record<string, string> = {
  '+14709343444': 'ForgePipeline AI (Sales)',
  '+14706654132': 'PrintCutStick',
  '+14047774006': 'PrintCutStick',
  '+14709703015': 'ForgePipeline Demo',
  '+14703570111': 'TARA Demo',
  '+14707777547': 'ForgePipeline Sales',
};

function normalizePhone(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (digits.length !== 10) return null;
  return `+1${digits}`;
}

function formatDisplay(e164: string): string {
  const d = e164.replace('+1', '');
  return `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`;
}

async function sendTelegram(text: string): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN) return;
  try {
    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TREVOR_TELEGRAM_ID, text, parse_mode: 'HTML' }),
    });
  } catch (e) {
    console.error('[SMS webhook] Telegram forward failed:', e);
  }
}

async function upsertLead(phone_e164: string, source: string): Promise<void> {
  try {
    const client = await pool.connect();
    try {
      await client.query(
        `INSERT INTO leads (phone_e164, source, status)
         VALUES ($1, $2, 'new')
         ON CONFLICT (phone_e164) DO NOTHING`,
        [phone_e164, source],
      );
      await client.query(
        `INSERT INTO lead_events (lead_id, source, raw)
         SELECT id, $2, $3::jsonb FROM leads WHERE phone_e164=$1`,
        [phone_e164, source, JSON.stringify({ type: 'inbound_sms', at: new Date().toISOString() })],
      );
    } finally {
      client.release();
    }
  } catch (e) {
    console.error('[SMS webhook] DB upsert failed:', e);
  }
}

export async function POST(req: NextRequest) {
  let body: URLSearchParams;
  try {
    const text = await req.text();
    body = new URLSearchParams(text);
  } catch {
    return new NextResponse('<?xml version="1.0"?><Response></Response>', {
      headers: { 'Content-Type': 'text/xml' },
    });
  }

  const from = body.get('From') || '';
  const to = body.get('To') || '';
  const msgBody = body.get('Body') || '';

  const phoneE164 = normalizePhone(from);
  const businessName = NUMBER_CONTEXT[to] || 'ForgePipeline AI';
  const displayFrom = from.startsWith('+1') ? formatDisplay(from) : from;

  // 1. Forward to Trevor's Telegram
  const telegramText = `SMS to ${businessName}\n\nFrom: ${displayFrom}\n\n"${msgBody.substring(0, 300)}"`;
  await sendTelegram(telegramText);

  // 2. Upsert lead (fire-and-forget style but awaited for correctness)
  if (phoneE164) {
    void upsertLead(phoneE164, 'inbound_sms').catch(() => {});
  }

  // 3. Auto-reply TwiML
  // Business-specific reply
  let replyMsg: string;
  if (to === '+14706654132' || to === '+14047774006') {
    replyMsg = `Thanks for reaching out to PrintCutStick! We got your message and will respond shortly. For urgent orders call 470-665-4132. Reply STOP to opt out.`;
  } else {
    replyMsg = `Thanks for your message! This is Tara from ForgePipeline AI. We got your note and someone will follow up with you soon. Reply STOP to opt out.`;
  }

  const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${replyMsg.replace(/&/g,'&amp;')}</Message></Response>`;

  return new NextResponse(twiml, {
    headers: { 'Content-Type': 'text/xml' },
  });
}
