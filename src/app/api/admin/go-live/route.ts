// POST /api/admin/go-live  { orgId }
// Sets wentLiveAt in DB, resets Stripe trial_end to now + 14 days (billing day 15)
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2024-04-10' });
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const { orgId } = await req.json().catch(() => ({}));
  if (!orgId) return NextResponse.json({ error: 'orgId required' }, { status: 400 });

  const { data: org } = await sb.from('organizations')
    .select('id, stripeSubscriptionId, wentLiveAt').eq('id', orgId).single();
  if (!org) return NextResponse.json({ error: 'Org not found' }, { status: 404 });
  if (org.wentLiveAt) return NextResponse.json({ message: 'Already live', wentLiveAt: org.wentLiveAt });

  const trialEnd = Math.floor(Date.now() / 1000) + 14 * 24 * 60 * 60;

  if (org.stripeSubscriptionId) {
    await stripe.subscriptions.update(org.stripeSubscriptionId, { trial_end: trialEnd });
  }

  await sb.from('organizations').update({ wentLiveAt: new Date().toISOString() }).eq('id', orgId);

  return NextResponse.json({
    ok: true,
    wentLiveAt: new Date().toISOString(),
    billingStartsAt: new Date(trialEnd * 1000).toISOString(),
  });
}
