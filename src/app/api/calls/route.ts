export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/calls
// Returns paginated ElevenLabs conversations for this org's agent.

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { listConversations, deriveOutcome } from '@/lib/elevenlabs/client';

export async function GET(request: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;
  const agentId = org.elevenLabsAgentId;

  if (!agentId) {
    return NextResponse.json({ calls: [], total: 0, hasMore: false });
  }

  const { searchParams } = new URL(request.url);
  const pageSize = Math.min(Number(searchParams.get('pageSize') ?? '50'), 100);
  const cursor = searchParams.get('cursor') ?? undefined;
  const dateFrom = searchParams.get('dateFrom');
  const dateTo = searchParams.get('dateTo');
  const search = (searchParams.get('search') ?? '').toLowerCase();

  try {
    const { conversations } = await listConversations(agentId, pageSize, cursor);

    const filtered = conversations.filter((c) => {
      if (dateFrom) {
        const from = new Date(dateFrom).getTime() / 1000;
        if (c.start_time_unix_secs < from) return false;
      }
      if (dateTo) {
        const to = new Date(dateTo + 'T23:59:59').getTime() / 1000;
        if (c.start_time_unix_secs > to) return false;
      }
      if (search) {
        const phone = (c.user_id ?? '').toLowerCase();
        const title = (c.call_summary_title ?? '').toLowerCase();
        if (!phone.includes(search) && !title.includes(search)) return false;
      }
      return true;
    });

    const calls = filtered.map((c) => ({
      id: c.conversation_id,
      agentId: c.agent_id,
      callerPhone: c.user_id ?? null,
      startTime: new Date(c.start_time_unix_secs * 1000).toISOString(),
      durationSecs: c.call_duration_secs,
      outcome: deriveOutcome(c),
      summaryTitle: c.call_summary_title ?? null,
      terminationReason: c.termination_reason,
      direction: c.direction,
    }));

    return NextResponse.json({ calls, total: calls.length, hasMore: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ElevenLabs unavailable';
    return NextResponse.json({ calls: [], total: 0, hasMore: false, error: msg });
  }
}
