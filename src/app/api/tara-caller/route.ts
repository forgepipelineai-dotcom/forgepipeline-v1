// ForgePipeline AI — Scripted TwiML Caller
// GET /api/tara-caller?script=fp_roofing|fp_hvac|pcs_banner|after_hours|silent_pause
// Used for real E2E tests: simulates a prospect with name, phone, job, address.
// Twilio fetches this URL as the "caller" TwiML when making outbound test calls.

import { NextRequest, NextResponse } from 'next/server';

const VOICE = 'Polly.Joanna';
const P = (sec: number) => `<Pause length="${sec}"/>`;
const SAY = (text: string) => `<Say voice="${VOICE}">${text.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</Say>`;

// NOTE: Initial pause must be >= 6s to let Tara finish her intro (4-5s) before caller speaks.
// FP Sales turn_timeout = 7s -- caller must respond within 6s of Tara finishing each turn.
const SCRIPTS: Record<string, string> = {
  // FP Sales line -- roofing prospect
  fp_roofing: [
    P(6),   // wait for Tara's intro to finish
    SAY('Hi Tara, I saw an ad about an AI receptionist. I run a roofing company in Atlanta.'),
    P(10),  // wait for Tara to respond
    SAY('My name is Alex Rivera.'),
    P(8),
    SAY('My phone number is four zero four, five five five, zero one two three.'),
    P(10),
    SAY('My email is alex at rivera roofing dot com.'),
    P(10),
    SAY('The best time to reach me is weekday mornings.'),
    P(14),  // Tara reads back all info
    SAY('Yes, that all sounds correct. Thank you so much, Tara.'),
    P(6),
  ].join(''),

  // FP Sales line -- HVAC prospect
  fp_hvac: [
    P(6),
    SAY('Hello Tara, I need information about your AI answering service. We do heating and air conditioning.'),
    P(10),
    SAY('My name is Maria Chen.'),
    P(8),
    SAY('My number is seven seven zero, five five five, zero one nine nine.'),
    P(10),
    SAY('Email is maria at chen H V A C dot com.'),
    P(10),
    SAY('Evenings work best for me.'),
    P(14),
    SAY('Yes, that is all correct. Sounds great.'),
    P(6),
  ].join(''),

  // PCS line -- print job inquiry
  pcs_banner: [
    P(6),
    SAY('Hi, I need a quote for a large banner for an event next weekend.'),
    P(10),
    SAY('My name is Jordan Smith.'),
    P(8),
    SAY('You can reach me at four zero four, five five five, zero one eight eight.'),
    P(10),
    SAY('Email is jordan dot smith at gmail dot com.'),
    P(10),
    SAY('Mornings are best, any weekday.'),
    P(14),
    SAY('Yes, that is all right. Thank you.'),
    P(6),
  ].join(''),

  // After-hours call
  after_hours: [
    P(6),
    SAY('Hi Tara, sorry to call so late. I just had a storm hit my roof and I need emergency repair.'),
    P(10),
    SAY('My name is Robert Kim.'),
    P(8),
    SAY('Call me at six seven eight, five five five, zero one four four.'),
    P(10),
    SAY('Robert dot kim at gmail dot com.'),
    P(10),
    SAY('As soon as possible, any time.'),
    P(14),
    SAY('That is correct. Please have someone call me first thing tomorrow.'),
    P(6),
  ].join(''),

  // Silent pause test (8 seconds of silence to trigger the re-prompt, then speaks)
  silent_pause: [
    P(8),   // triggers Tara's soft timeout re-prompt at 8s
    SAY('Oh hi, sorry I was driving. I am calling about your services.'),
    P(10),
    SAY('My name is Sam Taylor.'),
    P(8),
    SAY('My number is five one zero, five five five, zero one six six.'),
    P(10),
    SAY('Email is sam at taylor services dot com.'),
    P(10),
    SAY('Afternoons are good.'),
    P(14),
    SAY('Yes, all correct. Thank you Tara.'),
    P(6),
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
