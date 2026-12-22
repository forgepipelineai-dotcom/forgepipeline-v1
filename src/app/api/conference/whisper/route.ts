export const dynamic = 'force-dynamic';
// GET /api/conference/whisper
// Served as the TwiML URL for Trevor's outbound call leg.
// Plays a press-1 whisper so voicemail can never silently join the conference.
//
// ?conf=<conference_name>

import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const conf = req.nextUrl.searchParams.get('conf') ?? '';
  const actionUrl = `https://app.forgepipelineai.com/api/conference/whisper-action?conf=${encodeURIComponent(conf)}`;

  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather numDigits="1" action="${actionUrl}" timeout="12" method="POST">
    <Say voice="Polly.Joanna">ForgePipeline. A prospect is on the line. Press one to connect, or hang up to decline.</Say>
  </Gather>
  <!-- No digit pressed or voicemail — hang up. Conference bridge treats this as no-answer. -->
  <Hangup/>
</Response>`;

  return new NextResponse(twiml, {
    status: 200,
    headers: { 'Content-Type': 'text/xml' },
  });
}
