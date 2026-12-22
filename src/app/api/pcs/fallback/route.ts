export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET/POST /api/pcs/fallback
// Twilio voiceFallbackUrl for PCS numbers.
// Called when ElevenLabs returns an error or times out.
// Dials Trevor's cell, then records a voicemail and emails/Telegrams Trevor.

import { NextRequest, NextResponse } from 'next/server';

const TREVOR_CELL = '+14043886888';

export async function GET() {
  return twiml();
}

export async function POST(_req: NextRequest) {
  return twiml();
}

function twiml() {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna">Please hold — connecting you now.</Say>
  <Dial action="/api/pcs/fallback-voicemail" timeout="20" callerId="+14047774006">
    <Number>${TREVOR_CELL}</Number>
  </Dial>
</Response>`;
  return new NextResponse(xml, {
    headers: { 'Content-Type': 'text/xml' },
  });
}
