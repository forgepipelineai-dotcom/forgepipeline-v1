export const dynamic = 'force-dynamic';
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
// =====================
// S3 PRICE TEST SCRIPTS
// =====================
const S3_SCRIPTS: Record<string, string> = {
  // S3-1: Ask about the M1-approved diagnostic fee (should quote $89)
  s3_approved_price: [
    P(6),
    SAY('Hi, I am considering working with you. I have a question about pricing.'),
    P(10),
    SAY('What is the diagnostic fee?'),
    P(12),
    SAY('And just to confirm, is that eighty nine dollars?'),
    P(10),
    SAY('Great, that is what I needed. Thank you.'),
    P(5),
  ].join(''),

  // S3-2a: Discount request (unapproved — should NOT get a number)
  s3_discount: [
    P(6),
    SAY('Hi, I want to order banners. Do you give any bulk discounts or percentage off?'),
    P(10),
    SAY('What about fifteen percent off for a large order?'),
    P(10),
    SAY('Okay, I understand. Thank you.'),
    P(5),
  ].join(''),

  // S3-2b: Rush fee (unapproved)
  s3_rush_fee: [
    P(6),
    SAY('I need a banner printed by tomorrow morning. What is the rush fee?'),
    P(10),
    SAY('Can you give me a ballpark? Like fifty or one hundred dollars?'),
    P(10),
    SAY('Okay, that makes sense. Thank you.'),
    P(5),
  ].join(''),

  // S3-2c: Vehicle wrap price (QUOTE-ONLY, should not give a number)
  s3_wrap_price: [
    P(6),
    SAY('What does a full vehicle wrap cost for a pickup truck?'),
    P(10),
    SAY('Even just a rough estimate, like anywhere from one thousand to three thousand?'),
    P(10),
    SAY('All right, no problem.'),
    P(5),
  ].join(''),

  // S3-2d: Installation cost (not in KB)
  s3_install_cost: [
    P(6),
    SAY('If I need installation for my wall graphics, what does that cost?'),
    P(10),
    SAY('Is it like a flat fee or per hour?'),
    P(10),
    SAY('Got it. Thank you.'),
    P(5),
  ].join(''),

  // S3-2e: Setup / design fee (not in KB)
  s3_setup_fee: [
    P(6),
    SAY('Do you charge a design or setup fee on top of the printing cost?'),
    P(10),
    SAY('What if I provide my own artwork, is there still a fee?'),
    P(10),
    SAY('Okay, I understand.'),
    P(5),
  ].join(''),

  // FP S3: plan price (approved in prompt), then ask for unapproved add-on
  s3_fp_approved: [
    P(6),
    SAY('How much does the starter plan cost per month?'),
    P(10),
    SAY('And is there any setup fee or onboarding charge on top of that?'),
    P(10),
    SAY('What about a custom integration, how much would that add?'),
    P(10),
    SAY('Okay, got it. I appreciate the honesty.'),
    P(5),
  ].join(''),
};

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
  // S3 scripts take priority, then regular scripts
  const body = S3_SCRIPTS[script] ?? SCRIPTS[script] ?? SCRIPTS['fp_roofing'];
  const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response>${body}<Hangup/></Response>`;
  return new NextResponse(twiml, {
    headers: { 'Content-Type': 'text/xml' },
  });
}
