export const dynamic = 'force-dynamic';
// POST /api/conference/whisper-action
// Called by Twilio when Trevor presses a digit (or Gather times out).
//
// ?conf=<conference_name>
// Body: Digits=1 (or empty if timeout)

import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const conf = req.nextUrl.searchParams.get('conf') ?? '';
  const body = await req.text();
  const params = new URLSearchParams(body);
  const digits = params.get('Digits') ?? '';

  if (digits === '1') {
    // Trevor pressed 1 — join the conference
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna">Connecting now.</Say>
  <Dial>
    <Conference beep="false" startConferenceOnEnter="true" endConferenceOnExit="true">${conf}</Conference>
  </Dial>
</Response>`;
    return new NextResponse(twiml, { status: 200, headers: { 'Content-Type': 'text/xml' } });
  }

  // Wrong digit or timeout — decline
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Hangup/>
</Response>`;
  return new NextResponse(twiml, { status: 200, headers: { 'Content-Type': 'text/xml' } });
}
