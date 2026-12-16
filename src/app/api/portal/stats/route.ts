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

  // Run all queries in parallel
  const [
    currentMonthWon,
    lastMonthWon,
    callsAnswered,
    leadsThisMonth,
    openLeadCount,
  ] = await Promise.all([
    // Current month recovered (sum of estimatedValue for CLOSED_WON leads)
    prisma.lead.aggregate({
      where: {
        organizationId: org.id,
        status: 'CLOSED_WON',
        updatedAt: { gte: monthStart, lte: monthEnd },
      },
      _sum: { estimatedValue: true },
      _count: true,
    }),

    // Last month recovered
    prisma.lead.aggregate({
      where: {
        organizationId: org.id,
        status: 'CLOSED_WON',
        updatedAt: { gte: lastMonthStart, lte: lastMonthEnd },
      },
      _sum: { estimatedValue: true },
      _count: true,
    }),

    // Calls answered this month.
    // ElevenLabs ConvAI post-call webhook writes call_logs rows with status='answered'.
    // Until the webhook is live and backfilled, this will be 0 — the UI falls back
    // to showing 'Leads captured' using the leadsThisMonth field below. (FEHP-20261216-01)
    prisma.callLog.count({
      where: {
        organizationId: org.id,
        status: 'answered',
        occurredAt: { gte: monthStart, lte: monthEnd },
      },
    }),

    // Leads captured this month (fallback label when callsAnswered = 0)
    prisma.lead.count({
      where: {
        organizationId: org.id,
        createdAt: { gte: monthStart, lte: monthEnd },
      },
    }),

    // Open leads (not Won or Lost)
    prisma.lead.count({
      where: {
        organizationId: org.id,
        status: {
          notIn: ['CLOSED_WON', 'CLOSED_LOST', 'UNQUALIFIED'],
        },
      },
    }),
  ]);

  const monthlyRecovered = currentMonthWon._sum.estimatedValue ?? 0;
  const lastMonthRecovered = lastMonthWon._sum.estimatedValue ?? 0;

  // Calculate % change vs last month
  let vsLastMonthPct = 0;
  if (lastMonthRecovered > 0) {
    vsLastMonthPct = Math.round(
      ((monthlyRecovered - lastMonthRecovered) / lastMonthRecovered) * 100
    );
  } else if (monthlyRecovered > 0) {
    vsLastMonthPct = 100;
  }

  return NextResponse.json({
    monthlyRecovered,
    lastMonthRecovered,
    vsLastMonthPct,
    // If callsAnswered = 0 (webhook not yet live), UI shows leadsThisMonth with 'Leads captured' label
    callsAnswered,
    leadsThisMonth,
    openLeadCount,
    minutesUsed: org.voiceMinutesUsed,
    minutesCap: org.voiceMinuteCap,
    orgName: org.name,
    orgPhone: org.phone,
    plan: org.plan,
    planStatus: org.planStatus,
  });
}
