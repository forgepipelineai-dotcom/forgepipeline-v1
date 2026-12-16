// POST /api/admin/backfill-calls
// Backfills call_logs from ElevenLabs GET /v1/convai/conversations for all orgs.
// Protected by ADMIN_SECRET. Run once after EL webhook is configured.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';

const EL_API_KEY = process.env.ELEVENLABS_API_KEY ?? '';
const ADMIN_SECRET = process.env.ADMIN_SECRET ?? '';

interface ELConvSummary {
  conversation_id: string;
  agent_id: string;
  status: string;
  call_duration_secs?: number;
  start_time_unix_secs?: number;
  metadata?: { phone_call?: { external_number?: string } };
}

async function fetchELConversations(agentId: string): Promise<ELConvSummary[]> {
  const url = `https://api.elevenlabs.io/v1/convai/conversations?agent_id=${encodeURIComponent(agentId)}&page_size=100`;
  const resp = await fetch(url, {
    headers: { 'xi-api-key': EL_API_KEY },
  });
  if (!resp.ok) {
    console.error(`[backfill] EL API error for agent ${agentId}:`, resp.status);
    return [];
  }
  const data = await resp.json() as { conversations?: ELConvSummary[] };
  return data.conversations ?? [];
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization') ?? '';
  if (auth !== `Bearer ${ADMIN_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Find all orgs with an elevenLabsAgentId
  const orgs = await prisma.organization.findMany({
    where: { elevenLabsAgentId: { not: null } },
    select: { id: true, name: true, elevenLabsAgentId: true },
  });

  let totalWritten = 0;
  let totalSkipped = 0;

  for (const org of orgs) {
    if (!org.elevenLabsAgentId) continue;
    const conversations = await fetchELConversations(org.elevenLabsAgentId);

    for (const conv of conversations) {
      if (conv.status !== 'done' && conv.status !== 'completed') {
        totalSkipped++;
        continue;
      }
      const callerPhone = conv.metadata?.phone_call?.external_number ?? 'unknown';
      const durationSecs = typeof conv.call_duration_secs === 'number' ? Math.round(conv.call_duration_secs) : 0;
      const occurredAt = conv.start_time_unix_secs
        ? new Date(conv.start_time_unix_secs * 1000)
        : new Date();

      try {
        await prisma.callLog.upsert({
          where: { twilioCallSid: conv.conversation_id },
          update: { duration: durationSecs },
          create: {
            organizationId: org.id,
            twilioCallSid: conv.conversation_id,
            from: callerPhone,
            to: org.elevenLabsAgentId,
            direction: 'inbound',
            status: 'answered',
            duration: durationSecs,
            occurredAt,
          },
        });
        totalWritten++;
      } catch (err) {
        console.error(`[backfill] upsert error for ${conv.conversation_id}:`, err);
        totalSkipped++;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    orgs: orgs.length,
    written: totalWritten,
    skipped: totalSkipped,
  });
}
