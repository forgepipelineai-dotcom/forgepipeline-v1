export const dynamic = 'force-dynamic';
// GET /api/admin/trial-alerts (called by daily cron at 9AM ET)
// Flags orgs that have a saved payment method but no go-live after 30 days.
// Also flags active subscriptions where trial ends in <= 7 days.
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// createClient called inside GET() so env vars are available at request time, not build time
function getSb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}

async function sendTelegram(msg: string) {
  await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: msg, parse_mode: 'Markdown' }),
  });
}

export async function GET() {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  // Orgs with saved card but no go-live for 30+ days
  const { data: stalled } = await getSb().from('organizations')
    .select('id, name, savedCardAt, wentLiveAt')
    .not('stripePaymentMethodId', 'is', null)
    .is('wentLiveAt', null)
    .lt('savedCardAt', thirtyDaysAgo);

  const alerts: string[] = [];
  for (const org of stalled ?? []) {
    const daysWaiting = Math.floor((now.getTime() - new Date(org.savedCardAt).getTime()) / 86400000);
    alerts.push(`*${org.name ?? org.id}* — card saved ${daysWaiting} days ago, never went live`);
  }

  if (alerts.length > 0) {
    const msg = `⚠️ *Founding customers — no go-live after 30 days:*\n\n${alerts.join('\n')}\n\nCheck in and schedule their setup call.`;
    await sendTelegram(msg);
  }

  return NextResponse.json({ checked: stalled?.length ?? 0, alerts });
}
