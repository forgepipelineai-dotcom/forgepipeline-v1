export const dynamic = 'force-dynamic';
/**
 * POST /api/subscriptions/founding-reminder
 *
 * Called by a daily Vercel cron (vercel.json) at 09:00 ET.
 * Finds Founding-plan subscribers whose 12-month rate expires in ≤ 30 days
 * and who haven't yet received the reminder.
 *
 * Actions per match:
 *  1. Send email to the owner (via Resend / existing email helper)
 *  2. Send SMS to the owner phone on file (via Twilio 3T sender)
 *  3. Mark founding_reminder_sent = true in Supabase
 *
 * Security: requires CRON_SECRET header (set in Vercel env).
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

const CRON_SECRET = process.env.CRON_SECRET ?? '';
const STRIPE_SECRET = process.env.STRIPE_SECRET_KEY ?? '';
const FOUNDING_PRICE_ID = process.env.STRIPE_FOUNDING_PRICE_ID ?? '';
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID ?? '';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN ?? '';
const TWILIO_FROM = process.env.TWILIO_MESSAGING_SERVICE_SID ?? process.env.TWILIO_FROM_NUMBER ?? '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

const DAYS_BEFORE = 30;

export async function POST(req: NextRequest) {
  // Auth gate
  const secret = req.headers.get('x-cron-secret') ?? req.headers.get('authorization')?.replace('Bearer ', '');
  if (CRON_SECRET && secret !== CRON_SECRET) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  if (!STRIPE_SECRET || !FOUNDING_PRICE_ID) {
    return NextResponse.json({ error: 'stripe not configured' }, { status: 500 });
  }

  const stripe = new Stripe(STRIPE_SECRET, { apiVersion: '2023-10-16' });
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

  const nowSec = Math.floor(Date.now() / 1000);
  const windowEnd = nowSec + DAYS_BEFORE * 86400;

  // Find active Founding subscriptions where founding period ends within 30 days
  // We use the subscription schedule's current phase end_date
  const results: Array<{
    customerId: string;
    subscriptionId: string;
    scheduleId: string | null;
    phaseEnd: number;
    email: string;
    phone?: string;
    daysLeft: number;
  }> = [];

  // Pull active subscriptions on the Founding price
  for await (const sub of stripe.subscriptions.list({
    price: FOUNDING_PRICE_ID,
    status: 'active',
    expand: ['data.customer', 'data.schedule'],
    limit: 100,
  })) {
    const schedule = sub.schedule as Stripe.SubscriptionSchedule | null;
    if (!schedule) continue; // no schedule → no auto-transition → skip

    // Find the founding phase end date from the schedule
    const phases = schedule.phases ?? [];
    const foundingPhase = phases.find(ph =>
      ph.items.some(it => (it.price as string) === FOUNDING_PRICE_ID)
    );
    if (!foundingPhase) continue;

    const phaseEnd = foundingPhase.end_date as number;
    if (!phaseEnd || phaseEnd > windowEnd || phaseEnd < nowSec) continue;

    const daysLeft = Math.ceil((phaseEnd - nowSec) / 86400);
    const customer = sub.customer as Stripe.Customer | Stripe.DeletedCustomer;
    if (!customer || customer.deleted) continue;
    const activeCustomer = customer as Stripe.Customer;

    const email = activeCustomer.email ?? '';
    const phone = (activeCustomer.metadata?.owner_phone ?? '') as string;

    results.push({
      customerId: activeCustomer.id,
      subscriptionId: sub.id,
      scheduleId: schedule.id,
      phaseEnd,
      email,
      phone,
      daysLeft,
    });
  }

  // For each match: check Supabase if reminder already sent, then send + mark
  const sent: string[] = [];
  const skipped: string[] = [];
  const errors: string[] = [];

  for (const r of results) {
    // Check Supabase for already-sent flag
    const { data: existing } = await supabase
      .from('subscriptions')
      .select('founding_reminder_sent')
      .eq('stripe_subscription_id', r.subscriptionId)
      .single();

    if (existing?.founding_reminder_sent) {
      skipped.push(r.subscriptionId);
      continue;
    }

    const expiryDate = new Date(r.phaseEnd * 1000).toLocaleDateString('en-US', {
      month: 'long', day: 'numeric', year: 'numeric',
    });

    // 1. Email
    if (r.email) {
      try {
        await sendReminderEmail(r.email, expiryDate, r.daysLeft);
      } catch (e) {
        errors.push(`email:${r.subscriptionId}:${(e as Error).message}`);
      }
    }

    // 2. SMS
    if (r.phone && TWILIO_ACCOUNT_SID) {
      try {
        await sendReminderSMS(r.phone, expiryDate, r.daysLeft);
      } catch (e) {
        errors.push(`sms:${r.subscriptionId}:${(e as Error).message}`);
      }
    }

    // 3. Mark sent in Supabase (upsert)
    await supabase
      .from('subscriptions')
      .upsert({
        stripe_subscription_id: r.subscriptionId,
        stripe_customer_id: r.customerId,
        founding_reminder_sent: true,
        founding_reminder_sent_at: new Date().toISOString(),
        founding_phase_end: new Date(r.phaseEnd * 1000).toISOString(),
      }, { onConflict: 'stripe_subscription_id' });

    sent.push(r.subscriptionId);
  }

  return NextResponse.json({
    ok: true,
    checked: results.length,
    sent: sent.length,
    skipped: skipped.length,
    errors,
    sentIds: sent,
  });
}

/* ---- Email helper ---- */
async function sendReminderEmail(to: string, expiryDate: string, daysLeft: number) {
  const RESEND_KEY = process.env.RESEND_API_KEY ?? '';
  const FROM = process.env.EMAIL_FROM ?? 'tara@forgepipelineai.com';

  if (!RESEND_KEY) {
    // Fallback: log — real email requires RESEND_API_KEY in env
    console.warn('[founding-reminder] No RESEND_API_KEY — skipping email to', to);
    return;
  }

  const html = `
    <div style="font-family:system-ui,sans-serif;color:#1a2535;max-width:600px;margin:auto">
      <div style="background:#08131e;padding:24px 32px;border-radius:12px 12px 0 0">
        <p style="color:#ffa253;font-weight:800;font-size:.8rem;text-transform:uppercase;letter-spacing:.1em;margin:0">ForgePipeline AI</p>
        <h1 style="color:#f8fafc;font-size:1.6rem;font-weight:800;margin:12px 0 0;line-height:1.2">Your Founding Rate Expires in ${daysLeft} Days</h1>
      </div>
      <div style="background:#f5f7f9;padding:28px 32px;border-radius:0 0 12px 12px">
        <p>Hi — just a heads-up: your Founding member rate of <strong>$197/mo</strong> locks in until <strong>${expiryDate}</strong>.</p>
        <p>After that date, your subscription automatically continues at the standard Starter rate of <strong>$297/mo</strong> — no action needed on your end.</p>
        <p><strong>What you keep:</strong></p>
        <ul>
          <li>500 included minutes/month</li>
          <li>$0.25/min overage</li>
          <li>All features you have today</li>
          <li>No contract, cancel anytime</li>
        </ul>
        <p>Questions? Reply to this email or call Tara's support line at <a href="tel:+14709343444">470-934-3444</a>.</p>
        <p style="color:#6b7a8d;font-size:.85rem;margin-top:24px">ForgePipeline AI · <a href="https://forgepipelineai.com/privacy-policy" style="color:#6b7a8d">Privacy</a></p>
      </div>
    </div>
  `;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      subject: `Your Founding Rate Ends in ${daysLeft} Days — ForgePipeline AI`,
      html,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Resend ${res.status}: ${body}`);
  }
}

/* ---- SMS helper (Twilio) ---- */
async function sendReminderSMS(to: string, expiryDate: string, daysLeft: number) {
  const body = `ForgePipeline AI: Your Founding rate ($197/mo) ends in ${daysLeft} days on ${expiryDate}. After that you move to Starter ($297/mo) automatically — no action needed. Questions? Reply or call 470-934-3444. Reply STOP to opt out.`;

  const params = new URLSearchParams({
    To: to,
    From: TWILIO_FROM,
    Body: body,
  });

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    }
  );

  if (!res.ok) {
    const body2 = await res.text();
    throw new Error(`Twilio ${res.status}: ${body2}`);
  }
}

/* Support GET for manual trigger during testing */
export async function GET(req: NextRequest) {
  return POST(req);
}
