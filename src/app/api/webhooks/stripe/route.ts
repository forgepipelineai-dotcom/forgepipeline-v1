export const dynamic = 'force-dynamic';
// POST /api/webhooks/stripe
// Handles: setup_intent.succeeded → save payment method to org
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2023-10-16' });
function getSb() { return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!); }

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get('stripe-signature')!;

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err: any) {
    return NextResponse.json({ error: `Webhook signature failed: ${err.message}` }, { status: 400 });
  }

  if (event.type === 'setup_intent.succeeded') {
    const si = event.data.object as Stripe.SetupIntent;
    const customerId = typeof si.customer === 'string' ? si.customer : si.customer?.id;
    const pmId = typeof si.payment_method === 'string' ? si.payment_method : si.payment_method?.id;
    if (!customerId || !pmId) return NextResponse.json({ ok: true });

    // Set as default payment method on customer
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: pmId },
    });

    // Find org by stripeCustomerId and save PM
    const { data: org } = await getSb().from('organizations')
      .select('id').eq('stripeCustomerId', customerId).single();
    if (org) {
      await getSb().from('organizations').update({
        stripePaymentMethodId: pmId,
        savedCardAt: new Date().toISOString(),
      }).eq('id', org.id);
    }
  }

  return NextResponse.json({ ok: true });
}

