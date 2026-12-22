export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { z } from 'zod';
import { prisma } from '@/lib/db/client';
import { createCheckoutSession, createStripeCustomer, PRICING_PLANS } from '@/lib/stripe/billing';
import { requireEnv } from '@/lib/env';

const checkoutSchema = z.object({
  plan: z.enum(['starter', 'pro', 'agency', 'founding']),
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
  couponId: z.string().optional(),
});

function getBaseUrl(request: NextRequest) {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(request.url).origin;
}

function getPriceId(planId: 'starter' | 'pro' | 'agency' | 'founding') {
  const plan = PRICING_PLANS.find((entry) => entry.id === planId);
  if (!plan) {
    throw new Error(`Unknown plan: ${planId}`);
  }

  if (!plan.stripePriceId || !plan.stripePriceId.startsWith('price_')) {
    throw new Error(`Missing live Stripe price ID for plan: ${planId}`);
  }

  return plan.stripePriceId;
}

export async function POST(request: NextRequest) {
  const supabase = createRouteHandlerClient({ cookies });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = checkoutSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message ?? 'Invalid checkout payload' }, { status: 400 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { supabaseId: user.id },
    include: { organization: true },
  });

  if (!dbUser?.organization) {
    return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
  }

  try {
    requireEnv('STRIPE_SECRET_KEY');

    const priceId = getPriceId(parsed.data.plan);
    const baseUrl = getBaseUrl(request);
    const successUrl = parsed.data.successUrl || `${baseUrl}/dashboard?checkout=success`;
    const cancelUrl = parsed.data.cancelUrl || `${baseUrl}/dashboard/billing?checkout=cancelled`;

    let customerId = dbUser.organization.stripeCustomerId;

    if (!customerId) {
      const customer = await createStripeCustomer({
        email: dbUser.email,
        name: dbUser.organization.name,
        organizationId: dbUser.organizationId,
      });

      customerId = customer.id;

      await prisma.organization.update({
        where: { id: dbUser.organizationId },
        data: { stripeCustomerId: customerId },
      });
    }

    const session = await createCheckoutSession({
      customerId,
      priceId,
      organizationId: dbUser.organizationId,
      successUrl,
      cancelUrl,
      couponId: parsed.data.couponId,
    });

    if (!session.url) {
      return NextResponse.json({ error: 'Stripe checkout session did not return a URL' }, { status: 502 });
    }

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create checkout session';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
