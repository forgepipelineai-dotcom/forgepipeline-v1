export const dynamic = 'force-dynamic';
// ForgePipeline AI — Portal Stats API
// GET /api/portal/stats
// Returns aggregated metrics for the client portal home page

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { requireOrg } from '@/lib/auth/requireOrg';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;
  const now = new Date();

  // Current month window
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  // Last month window
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);

  const [
    currentMonthWon,
    lastMonthWon,
    callsAnswered,
    leadsThisMonth,
    needsCallback,
    noAnswer,
    contactedCount,
  ] = await Promise.all([
    // "Recovered" = sum of wonValue (or estimatedValue) for CLOSED_WON this month only
    prisma.lead.aggregate({
      where: { organizationId: org.id, status: 'CLOSED_WON', updatedAt: { gte: monthStart, lte: monthEnd } },
      _sum: { wonValue: true, estimatedValue: true },
      _count: true,
    }),

    prisma.lead.aggregate({
      where: { organizationId: org.id, status: 'CLOSED_WON', updatedAt: { gte: lastMonthStart, lte: lastMonthEnd } },
      _sum: { wonValue: true, estimatedValue: true },
      _count: true,
    }),

    // Calls answered this month (from EL webhook call_logs)
    prisma.callLog.count({
      where: { organizationId: org.id, status: 'answered', occurredAt: { gte: monthStart, lte: monthEnd } },
    }),

    // Leads captured this month (fallback label when callsAnswered = 0)
    prisma.lead.count({
      where: { organizationId: org.id, createdAt: { gte: monthStart, lte: monthEnd } },
    }),

    // Pipeline tiles
    prisma.lead.count({
      where: { organizationId: org.id, status: 'NEEDS_CALLBACK' },
    }),

    prisma.lead.count({
      where: { organizationId: org.id, status: 'NO_ANSWER' },
    }),

    prisma.lead.count({
      where: { organizationId: org.id, status: { in: ['CONTACTED', 'QUOTED', 'PROPOSAL', 'BOOKED', 'QUALIFIED'] } },
    }),
  ]);

  // wonValue takes precedence over estimatedValue for the recovered metric
  const wonSum = (s: { wonValue: number | null; estimatedValue: number | null }) =>
    s.wonValue ?? s.estimatedValue ?? 0;
  const monthlyRecovered = wonSum(currentMonthWon._sum as { wonValue: number | null; estimatedValue: number | null });
  const lastMonthRecovered = wonSum(lastMonthWon._sum as { wonValue: number | null; estimatedValue: number | null });

  let vsLastMonthPct = 0;
  if (lastMonthRecovered > 0) {
    vsLastMonthPct = Math.round(((monthlyRecovered - lastMonthRecovered) / lastMonthRecovered) * 100);
  } else if (monthlyRecovered > 0) {
    vsLastMonthPct = 100;
  }

  const openLeadCount = needsCallback + noAnswer + contactedCount;

  // Contacted rate = contacted / (contacted + needs_callback + no_answer)
  const totalActive = needsCallback + noAnswer + contactedCount;
  const contactedRate = totalActive > 0 ? Math.round((contactedCount / totalActive) * 100) : 0;

  return NextResponse.json({
    monthlyRecovered,
    lastMonthRecovered,
    vsLastMonthPct,
    callsAnswered,
    leadsThisMonth,
    openLeadCount,
    // Pipeline tiles
    needsCallback,
    noAnswer,
    contactedCount,
    contactedRate,
    minutesUsed: org.voiceMinutesUsed,
    minutesCap: org.voiceMinuteCap,
    orgName: org.name,
    orgPhone: org.phone,
    plan: org.plan,
    planStatus: org.planStatus,
  });
}
