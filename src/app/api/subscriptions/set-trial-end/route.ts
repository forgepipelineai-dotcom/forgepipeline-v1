export const dynamic = 'force-dynamic';
/**
 * POST /api/subscriptions/set-trial-end
 *
 * Called internally when Tara goes live for a customer.
 * Sets trial_end = now + 14 days on the customer's active Founding subscription.
 * This is what delivers the "14-day free trial starting at go-live" promise.
 *
 * Body: { organizationId: string }
 * Auth: service-role (internal call only) or ADMIN_SECRET header
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { getStripe } from '@/lib/stripe/billing';
import { createClient } from '@supabase/supabase-js';

const ADMIN_SECRET = process.env.ADMIN_SECRET ?? '';
const FOUNDING_PRICE_ID = process.env.STRIPE_FOUNDING_PRICE_ID ?? '';

const TRIAL_DAYS = 14;

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-admin-secret');
  if (!ADMIN_SECRET || secret !== ADMIN_SECRET) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { organizationId } = body as { organizationId?: string };

  if (!organizationId) {
    return NextResponse.json({ error: 'organizationId required' }, { status: 400 });
  }

  // Look up Stripe customer ID for this org
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { stripeCustomerId: true, name: true },
  });

  if (!org?.stripeCustomerId) {
    return NextResponse.json({ error: 'no stripe customer for this org' }, { status: 404 });
  }

  const stripe = getStripe();

  // Find the active Founding subscription
  const subs = await stripe.subscriptions.list({
    customer: org.stripeCustomerId,
    price: FOUNDING_PRICE_ID,
    status: 'active',
    limit: 5,
  });

  if (!subs.data.length) {
    return NextResponse.json({ error: 'no active founding subscription found' }, { status: 404 });
  }

  const sub = subs.data[0];
  const trialEndUnix = Math.floor(Date.now() / 1000) + TRIAL_DAYS * 86400;
  const trialEndDate = new Date(trialEndUnix * 1000).toISOString();

  // Set trial_end on the subscription
  const updated = await stripe.subscriptions.update(sub.id, {
    trial_end: trialEndUnix,
  });

  // Also create/update subscription schedule (Founding → Starter at 12 months)
  // Schedule phase 1: Founding for 12 months from billing start
  // Phase 2: Starter indefinitely
  const STARTER_PRICE_ID = process.env.STRIPE_STARTER_PRICE_ID ?? '';
  let scheduleId: string | null = null;

  if (FOUNDING_PRICE_ID && STARTER_PRICE_ID) {
    try {
      // Calculate phase 1 end: trial_end + 12 months (founding period starts after trial)
      const phase1EndUnix = trialEndUnix + 365 * 24 * 3600; // ~12 months

      const schedule = await stripe.subscriptionSchedules.create({
        from_subscription: sub.id,
        phases: [
          {
            items: [{ price: FOUNDING_PRICE_ID, quantity: 1 }],
            end_date: phase1EndUnix,
          },
          {
            items: [{ price: STARTER_PRICE_ID, quantity: 1 }],
          },
        ],
      });
      scheduleId = schedule.id;
    } catch (e) {
      // Schedule creation is best-effort — log but don't fail
      console.error('[set-trial-end] schedule creation failed:', e);
    }
  }

  // Record in Supabase subscriptions table
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    { auth: { persistSession: false } }
  );

  await supabase.from('subscriptions').upsert({
    stripe_subscription_id: sub.id,
    stripe_customer_id: org.stripeCustomerId,
    founding_phase_end: new Date(
      (trialEndUnix + 365 * 24 * 3600) * 1000
    ).toISOString(),
  }, { onConflict: 'stripe_subscription_id' });

  return NextResponse.json({
    ok: true,
    subscriptionId: sub.id,
    trialEnd: trialEndDate,
    scheduleId,
    message: `Trial set to ${trialEndDate}. Founding→Starter schedule created: ${scheduleId ?? 'failed'}.`,
  });
}
