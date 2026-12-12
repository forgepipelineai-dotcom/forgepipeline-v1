// ForgePipeline AI — Scripted TwiML Caller
// GET /api/tara-caller?script=fp_roofing|fp_hvac|pcs_banner|after_hours|silent_pause
// Used for real E2E tests: simulates a prospect with name, phone, job, address.
// Twilio fetches this URL as the "caller" TwiML when making outbound test calls.

import { NextRequest, NextResponse } from 'next/server';

const VOICE = 'Polly.Joanna';
const P = (sec: number) => `<Pause length="${sec}"/>`;
const SAY = (text: string) => `<Say voice="${VOICE}">${text.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</Say>`;

const SCRIPTS: Record<string, string> = {
  // FP Sales line — roofing prospect
  fp_roofing: [
    P(2),
    SAY('Hi, I saw an ad about an AI receptionist for home service businesses. I run a roofing company.'),
    P(9),
    SAY('My name is Alex Rivera.'),
    P(7),
    SAY('My phone number is four zero four, five five five, zero one two three.'),
    P(9),
    SAY('My email is alex at rivera roofing dot com.'),
    P(9),
    SAY('The best time to reach me is weekday mornings.'),
    P(12),
    SAY('Yes, that all sounds correct. Thank you so much.'),
    P(5),
  ].join(''),

  // FP Sales line — HVAC prospect
  fp_hvac: [
    P(2),
    SAY('Hello, I need information about your AI answering service. We do heating and air conditioning.'),
    P(9),
    SAY('My name is Maria Chen.'),
    P(7),
    SAY('My number is seven seven zero, five five five, zero one nine nine.'),
    P(9),
    SAY('Email is maria at chen H V A C dot com.'),
    P(9),
    SAY('Evenings work best for me.'),
    P(12),
    SAY('Yes, that is all correct. Sounds great.'),
    P(5),
  ].join(''),

  // PCS line — print job inquiry
  pcs_banner: [
    P(2),
    SAY('Hi, I need a quote for a large banner for an event next weekend.'),
    P(9),
    SAY('My name is Jordan Smith.'),
    P(7),
    SAY('You can reach me at four zero four, five five five, zero one eight eight.'),
    P(9),
    SAY('Email is jordan dot smith at gmail dot com.'),
    P(9),
    SAY('Mornings are best, any weekday.'),
    P(12),
    SAY('Yes, that is all right. Thank you.'),
    P(5),
  ].join(''),

  // After-hours call
  after_hours: [
    P(2),
    SAY('Hi, sorry to call so late. I just had a storm hit my roof and I need emergency repair.'),
    P(9),
    SAY('My name is Robert Kim.'),
    P(7),
    SAY('Call me at six seven eight, five five five, zero one four four.'),
    P(9),
    SAY('Robert dot kim at gmail dot com.'),
    P(9),
    SAY('As soon as possible, any time.'),
    P(12),
    SAY('That is correct. Please have someone call me first thing tomorrow.'),
    P(5),
  ].join(''),

  // Silent pause test (3 seconds of silence before speaking — tests the re-prompt)
  silent_pause: [
    P(3),
    SAY('Hello, I am calling about your services.'),
    P(9),
    SAY('My name is Sam Taylor.'),
    P(7),
    SAY('My number is five one zero, five five five, zero one six six.'),
    P(9),
    SAY('Email is sam at taylor services dot com.'),
    P(9),
    SAY('Afternoons are good.'),
    P(12),
    SAY('Yes, all correct. Thank you Tara.'),
    P(5),
  ].join(''),
};

export async function GET(req: NextRequest) {
  const script = req.nextUrl.searchParams.get('script') || 'fp_roofing';
  const body = SCRIPTS[script] ?? SCRIPTS['fp_roofing'];
  const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response>${body}<Hangup/></Response>`;
  return new NextResponse(twiml, {
    headers: { 'Content-Type': 'text/xml' },
  });
}
