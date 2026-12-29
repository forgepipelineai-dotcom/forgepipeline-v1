export const dynamic = 'force-dynamic';
// POST /api/billing/setup-checkout
// Creates a Stripe Setup Mode checkout session for the org.
// $0 charged — saves payment method only.
// Subscription is created at go-live (POST /api/admin/go-live).
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2023-10-16' });
function getSb() { return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!); }

export async function POST(req: NextRequest) {
  const { orgId } = await req.json().catch(() => ({}));
  if (!orgId) return NextResponse.json({ error: 'orgId required' }, { status: 400 });

  const { data: org } = await getSb().from('organizations')
    .select('id, name, stripeCustomerId').eq('id', orgId).single();
  if (!org) return NextResponse.json({ error: 'Org not found' }, { status: 404 });

  // Get or create Stripe customer
  let customerId = org.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({ name: org.name, metadata: { orgId } });
    customerId = customer.id;
    await getSb().from('organizations').update({ stripeCustomerId: customerId }).eq('id', orgId);
  }

  // Setup-mode checkout session — $0, saves card only
  const session = await stripe.checkout.sessions.create({
    mode: 'setup',
    customer: customerId,
    payment_method_types: ['card'],
    success_url: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/billing?setup=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/billing?setup=cancelled`,
    metadata: { orgId },
  });

  return NextResponse.json({ url: session.url, sessionId: session.id });
}
