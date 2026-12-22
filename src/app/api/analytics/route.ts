export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/analytics
// Returns analytics metrics from ElevenLabs + DB. No hardcoded samples.

import { NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';
import { listConversations } from '@/lib/elevenlabs/client';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;

  // Leads booked/won for revenue calc
  const leadsByStage = await prisma.lead.groupBy({
    by: ['stage'],
    where: { organizationId: org.id },
    _count: true,
  });

  const avgJobValue = org.avgJobValue ?? 750;
  const bookedWonCount = leadsByStage
    .filter(r => r.stage === 'booked' || r.stage === 'closed')
    .reduce((sum, r) => sum + r._count, 0);
  const estimatedRevenue = bookedWonCount * avgJobValue;

  // ElevenLabs calls
  let totalCalls = 0;
  let bookedCalls = 0;
  let afterHoursCapture = 0;

  if (org.elevenLabsAgentId) {
    try {
      const { conversations } = await listConversations(org.elevenLabsAgentId, 500);
      totalCalls = conversations.length;
      bookedCalls = conversations.filter(c =>
        c.call_successful === 'success'
      ).length;
      // After-hours: calls outside 8am-5pm local
      afterHoursCapture = conversations.filter(c => {
        const h = new Date((c.start_time_unix_secs ?? 0) * 1000).getHours();
        return h < 8 || h >= 17;
      }).length;
    } catch {
      // degrade gracefully
    }
  }

  const bookingRate = totalCalls > 0 ? Math.round((bookedCalls / totalCalls) * 100) : 0;

  // Plan cost from org plan
  const planCosts: Record<string, number> = { starter: 297, growth: 597, professional: 997, enterprise: 2500 };
  const planCost = planCosts[(org.plan ?? 'growth').toLowerCase()] ?? 597;

  return NextResponse.json({
    totalCalls,
    bookingRate,
    afterHoursCapture,
    estimatedRevenue,
    plan: org.plan ?? 'Growth',
    planCost,
  });
}
