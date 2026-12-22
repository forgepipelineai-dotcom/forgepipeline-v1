export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { prisma } from '@/lib/db/client';
import { createBillingPortalSession } from '@/lib/stripe/billing';
import { requireEnv } from '@/lib/env';

function getBaseUrl(request: NextRequest) {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(request.url).origin;
}

export async function POST(request: NextRequest) {
  const supabase = createRouteHandlerClient({ cookies });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { supabaseId: user.id },
    include: { organization: true },
  });

  if (!dbUser?.organization) {
    return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
  }

  if (!dbUser.organization.stripeCustomerId) {
    return NextResponse.json({ error: 'Organization does not have a Stripe customer yet' }, { status: 400 });
  }

  try {
    requireEnv('STRIPE_SECRET_KEY');

    const baseUrl = getBaseUrl(request);
    const session = await createBillingPortalSession({
      customerId: dbUser.organization.stripeCustomerId,
      returnUrl: `${baseUrl}/dashboard/billing`,
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create billing portal session';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
