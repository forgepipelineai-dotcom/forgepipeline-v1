// GET /api/admin/trial-alerts (called by cron daily)
// Flags founding subscriptions that have been trialing 45+ days without going live
// Telegrams Trevor if any are found
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2024-04-10' });
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET() {
  const now = Math.floor(Date.now() / 1000);
  const day15window = now + 15 * 24 * 60 * 60; // 15 days from now = day 45 of 60-day trial

  // Get trialing founding subs with trial_end within 15 days
  const subs = await stripe.subscriptions.list({
    status: 'trialing',
    limit: 100,
  });

  const expiring = subs.data.filter(s =>
    s.metadata?.plan === 'founding' &&
    s.trial_end !== null &&
    s.trial_end <= day15window
  );

  const alerts: string[] = [];
  for (const sub of expiring) {
    // Check if org has gone live
    const { data: org } = await sb.from('organizations')
      .select('id, name, wentLiveAt').eq('stripeSubscriptionId', sub.id).single();
    if (org && !org.wentLiveAt) {
      const daysLeft = Math.ceil((sub.trial_end! - now) / 86400);
      alerts.push(`${org.name ?? sub.customer} — trial expires in ${daysLeft} days, never went live`);
    }
  }

  if (alerts.length > 0) {
    // Telegram Trevor
    const msg = `⚠️ Day-45 trial alert:\n\n${alerts.join('\n')}\n\nMark them live or cancel before billing starts.`;
    await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: msg }),
    });
  }

  return NextResponse.json({ checked: expiring.length, alerts });
}
