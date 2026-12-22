export const dynamic = 'force-dynamic';
// ForgePipeline AI — POST /api/pcs/fallback-voicemail
// Called by Twilio <Dial action> when Trevor doesn't answer the fallback.
// Records a voicemail and emails + Telegrams Trevor the recording URL.

import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => new FormData());
  const dialStatus = form.get('DialCallStatus') as string ?? 'no-answer';
  const caller = form.get('From') as string ?? 'unknown';

  // If Trevor answered, nothing to do
  if (dialStatus === 'completed') {
    return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?><Response></Response>`, {
      headers: { 'Content-Type': 'text/xml' },
    });
  }

  // Trevor didn't answer — record voicemail
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna">We're sorry we missed you. Please leave your name, number, and what you need — we'll call you back within one business hour.</Say>
  <Record maxLength="120" transcribe="true" transcribeCallback="/api/pcs/voicemail-transcribed" action="/api/pcs/voicemail-done" playBeep="true" />
</Response>`;

  // Alert Trevor immediately via Telegram that someone is leaving a voicemail
  try {
    const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? '7085847381:AAHbHQeRwJ_3RKBXiM1r1sEZ7f4vab6yg';
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: '5995590724',
        text: `📞 PCS missed call from ${caller} — leaving voicemail now. (404) 777-4006 EL fallback triggered.`,
      }),
    });
  } catch { /* non-fatal */ }

  return new NextResponse(xml, { headers: { 'Content-Type': 'text/xml' } });
}
