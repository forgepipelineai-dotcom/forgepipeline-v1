export const dynamic = 'force-dynamic';
// POST /api/admin/go-live  { orgId }
// Creates Founding subscription using saved payment method.
// trial_end = now + 14 days. Billing starts day 15.
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import { prisma } from '@/lib/db/client';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2023-10-16' });
function getSb() { return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!); }

const FOUNDING_PRICE_ID = process.env.STRIPE_FOUNDING_PRICE_ID!; // price_1UnXjBP...

export async function POST(req: NextRequest) {
  const { orgId } = await req.json().catch(() => ({}));
  if (!orgId) return NextResponse.json({ error: 'orgId required' }, { status: 400 });

  const { data: org } = await getSb().from('organizations')
    .select('id, name, stripeCustomerId, stripePaymentMethodId, stripeSubscriptionId, wentLiveAt')
    .eq('id', orgId).single();

  if (!org) return NextResponse.json({ error: 'Org not found' }, { status: 404 });
  if (org.wentLiveAt) return NextResponse.json({ message: 'Already live', wentLiveAt: org.wentLiveAt });
  if (!org.stripePaymentMethodId) return NextResponse.json({ error: 'No saved payment method — customer must complete checkout first' }, { status: 400 });

  const trialEnd = Math.floor(Date.now() / 1000) + 14 * 24 * 60 * 60;

  // Create subscription with saved payment method + 14-day trial
  const subscription = await stripe.subscriptions.create({
    customer: org.stripeCustomerId!,
    items: [{ price: FOUNDING_PRICE_ID }],
    default_payment_method: org.stripePaymentMethodId,
    trial_end: trialEnd,
    metadata: { orgId, plan: 'founding' },
  });

  const liveAt = new Date();
  const trialEndsAt = new Date(trialEnd * 1000);

  // Mark org live in DB (Supabase direct + Prisma for trialEndsAt)
  await getSb().from('organizations').update({
    wentLiveAt: liveAt.toISOString(),
    stripeSubscriptionId: subscription.id,
  }).eq('id', orgId);

  await prisma.organization.update({
    where: { id: orgId },
    data: { trialEndsAt, planStatus: 'TRIAL' },
  });

  return NextResponse.json({
    ok: true,
    wentLiveAt: liveAt.toISOString(),
    stripeSubscriptionId: subscription.id,
    billingStartsAt: new Date(trialEnd * 1000).toISOString(),
    billingStartsFormatted: new Date(trialEnd * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
  });
}
