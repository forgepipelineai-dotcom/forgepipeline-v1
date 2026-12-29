export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/dashboard
// Returns real metrics from ElevenLabs + DB. No hardcoded samples.

import { NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';
import { listConversations, deriveOutcome } from '@/lib/elevenlabs/client';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Leads from DB
  const [leadsToday, leadsByStage] = await Promise.all([
    prisma.lead.findMany({
      where: { organizationId: org.id, createdAt: { gte: startOfToday } },
      select: { id: true },
    }),
    prisma.lead.groupBy({
      by: ['stage'],
      where: { organizationId: org.id },
      _count: true,
    }),
  ]);

  // ElevenLabs conversations
  let callsToday = 0;
  // Tara is only live once /api/admin/go-live has run (sets wentLiveAt).
  // New orgs default to false — dashboard shows "Not live yet" until go-live.
  const taraLive = org.wentLiveAt !== null;
  const agentId = org.elevenLabsAgentId;

  if (agentId) {
    try {
      const { conversations } = await listConversations(agentId, 100);
      const todayTs = startOfToday.getTime() / 1000;
      callsToday = conversations.filter((c) => c.start_time_unix_secs >= todayTs).length;
    } catch {
      // ElevenLabs unavailable — degrade gracefully
      callsToday = 0;
    }
  }

  const avgJobValue = org.avgJobValue ?? 750;
  // Est. revenue = (Booked + Won) × avgJobValue only
  const bookedWonCount = leadsByStage
    .filter((r) => r.stage === 'booked' || r.stage === 'closed')
    .reduce((sum, r) => sum + r._count, 0);
  const estRevenue = bookedWonCount * avgJobValue;

  const pipelineSnapshot = leadsByStage.map((r) => ({
    stage: r.stage,
    count: r._count,
  }));

  return NextResponse.json({
    callsToday,
    leadsToday: leadsToday.length,
    estRevenue,
    taraLive,
    pipelineSnapshot,
    agentId: agentId ?? null,
    org: {
      name: org.name,
      plan: org.plan,
      planStatus: org.planStatus,
      trialEndsAt: org.trialEndsAt,
      avgJobValue,
    },
  });
}
