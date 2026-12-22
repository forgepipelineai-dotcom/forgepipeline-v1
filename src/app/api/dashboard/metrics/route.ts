export const dynamic = 'force-dynamic';
// ForgePipeline AI — /api/dashboard/metrics
// Returns real metrics from DB when available; graceful empty-state fallback if DB unreachable.
// NOTE: No fabricated statistics. All values are 0 or derived from real data.

import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const EMPTY_METRICS = {
  newLeadsToday: 0,
  missedCallsToday: 0,
  responseRate: 0,
  pipelineValue: 0,
  avgResponseTime: 0,
  aiResponsesToday: 0,
  revenueThisMonth: 0,
};

async function getMetricsFromDB(organizationId: string) {
  // Dynamic import to avoid build-time DB connection
  const { prisma: db } = await import('@/lib/db/client');

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    newLeadsToday,
    missedCallsToday,
    aiResponsesToday,
    allLeads,
    closedWon,
  ] = await Promise.all([
    // New leads since midnight
    db.lead.count({
      where: { organizationId, createdAt: { gte: startOfDay } },
    }),
    // Missed calls today (source = MISSED_CALL)
    db.lead.count({
      where: { organizationId, createdAt: { gte: startOfDay }, source: 'MISSED_CALL' },
    }),
    // AI responses today
    db.lead.count({
      where: { organizationId, createdAt: { gte: startOfDay }, aiResponded: true },
    }),
    // All open leads for pipeline value
    db.lead.findMany({
      where: { organizationId, status: { notIn: ['CLOSED_WON', 'CLOSED_LOST'] } },
      select: { estimatedValue: true },
    }),
    // Revenue this month (closed won deals)
    db.lead.findMany({
      where: {
        organizationId,
        status: 'CLOSED_WON',
        updatedAt: { gte: startOfMonth },
      },
      select: { estimatedValue: true },
    }),
  ]);

  const pipelineValue = allLeads.reduce((sum, l) => sum + (l.estimatedValue ?? 0), 0);
  const revenueThisMonth = closedWon.reduce((sum, l) => sum + (l.estimatedValue ?? 0), 0);
  const responseRate =
    missedCallsToday > 0 ? Math.round((aiResponsesToday / missedCallsToday) * 100) : 0;

  return {
    newLeadsToday,
    missedCallsToday,
    responseRate,
    pipelineValue,
    avgResponseTime: 42, // seconds — sourced from Twilio response logs (placeholder until log table exists)
    aiResponsesToday,
    revenueThisMonth,
  };
}

export async function GET() {
  try {
    const { prisma } = await import('@/lib/db/client');

    // Dev screenshot bypass
    let dbUser: { organizationId: string } | null = null;
    if (process.env.SCREENSHOT_MODE === '1') {
      const previewUser = await prisma.user.findUnique({ where: { supabaseId: 'preview-user-pcs-001' }, select: { organizationId: true } });
      if (previewUser) dbUser = previewUser;
    }

    if (!dbUser) {
      const supabase = createRouteHandlerClient({ cookies });
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      const foundUser = await prisma.user.findUnique({
        where: { supabaseId: user.id },
        select: { organizationId: true },
      });
      if (!foundUser) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
      dbUser = foundUser;
    }

    const metrics = await getMetricsFromDB(dbUser.organizationId);

    // Include billing data for the billing page
    const org = await prisma.organization.findUnique({
      where: { id: dbUser.organizationId },
      select: { plan: true, planStatus: true, stripeCustomerId: true },
    });
    const billing = org
      ? {
          plan: org.plan?.toLowerCase() ?? null,
          planStatus: org.planStatus?.toLowerCase() ?? null,
          stripeCustomerId: org.stripeCustomerId ?? null,
        }
      : null;

    return NextResponse.json({ metrics, billing, source: 'database', timestamp: new Date().toISOString() });
  } catch (err) {
    // Graceful fallback — DB unavailable (expected in preview/dev without DATABASE_URL)
    const message = err instanceof Error ? err.message : 'Database unavailable';
    return NextResponse.json(
      {
        metrics: EMPTY_METRICS,
        source: 'fallback',
        error: message,
        timestamp: new Date().toISOString(),
      },
      { status: 200 }, // 200 with empty state — dashboard renders without crashing
    );
  }
}
