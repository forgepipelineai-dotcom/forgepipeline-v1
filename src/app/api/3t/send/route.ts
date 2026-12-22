export const dynamic = 'force-dynamic';
// ForgePipeline AI — Quick 3T Send API
// POST /api/3t/send
// Called by: portal page, Telegram handler, cron flush
//
// Body: { phone, name?, trade?, look?, consent_source }

import { NextRequest, NextResponse } from 'next/server';
import { sendQuick3T, type ConsentSource } from '@/lib/quick3t/sender';

const VALID_TRADES = ['tax','roof','build','hvac','plumb','elec','pest','tree','ins','water','prop'];
const VALID_CONSENT: ConsentSource[] = ['gave_it_to_me','asked_for_info','called_or_texted','form_or_demo','verbal_on_call'];

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const phone = String(body.phone ?? '').trim();
  const name = body.name ? String(body.name).trim() || null : null;
  const trade = body.trade ? String(body.trade).toLowerCase().trim() : null;
  const look = body.look ? Math.min(13, Math.max(1, Number(body.look))) : null;
  const consent_source = String(body.consent_source ?? '') as ConsentSource;

  if (!phone) return NextResponse.json({ error: 'phone is required' }, { status: 400 });
  if (!VALID_CONSENT.includes(consent_source)) {
    return NextResponse.json({ error: `consent_source must be one of: ${VALID_CONSENT.join(', ')}` }, { status: 400 });
  }
  if (trade && !VALID_TRADES.includes(trade)) {
    return NextResponse.json({ error: `trade must be one of: ${VALID_TRADES.join(', ')}` }, { status: 400 });
  }

  const result = await sendQuick3T({ phone, name, trade, look, consent_source });
  return NextResponse.json(result);
}
