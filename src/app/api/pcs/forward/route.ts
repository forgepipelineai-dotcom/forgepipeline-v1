export const dynamic = 'force-dynamic';
// PCS call-forward failover endpoint
// Twilio FallbackUrl — fires only if primary (forgepipeline.online) is unreachable.
// Dials Trevor's cell. Number kept server-side only, never in public output.

import { NextRequest, NextResponse } from 'next/server';

const FORWARD_TO = process.env.PCS_FORWARD_TO ?? '';
const PCS_NUMBER = process.env.PCS_NUMBER ?? '+14706654132';

export async function GET() {
  return twiml();
}

export async function POST() {
  return twiml();
}

function twiml() {
  if (!FORWARD_TO) {
    // env not set — return empty response so Twilio doesn't loop
    return new NextResponse(
      `<?xml version="1.0" encoding="UTF-8"?><Response><Say>We are unable to connect your call right now. Please try again shortly.</Say></Response>`,
      { headers: { 'Content-Type': 'text/xml' } },
    );
  }

  return new NextResponse(
    `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial callerId="${PCS_NUMBER}" timeout="30">
    <Number>${FORWARD_TO}</Number>
  </Dial>
  <Say>We were unable to connect your call. Please try again shortly.</Say>
</Response>`,
    { headers: { 'Content-Type': 'text/xml' } },
  );
}
