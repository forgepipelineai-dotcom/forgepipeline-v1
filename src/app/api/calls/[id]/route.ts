export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/calls/[id]
// Returns conversation detail with transcript and audio URL.

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { getConversation, getConversationAudioUrl, deriveOutcome } from '@/lib/elevenlabs/client';
import { redactTranscript, redactSummary } from '@/lib/pii-redaction';

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const { id } = params;

  try {
    const [conv, audioUrl] = await Promise.all([
      getConversation(id),
      getConversationAudioUrl(id).catch(() => ''),
    ]);

    // Verify this conversation belongs to this org's agent
    const orgAgentId = orgUser.organization.elevenLabsAgentId;
    if (orgAgentId && conv.agent_id !== orgAgentId) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    // Redact PII from transcript BEFORE it reaches the dashboard.
    const transcript = redactTranscript(
      (conv.transcript ?? []).map((t) => ({
        role: t.role,
        message: t.message,
        timeInCallSecs: t.time_in_call_secs,
      }))
    );

    return NextResponse.json({
      id: conv.conversation_id,
      agentId: conv.agent_id,
      callerPhone: conv.user_id ?? null,
      startTime: new Date(conv.metadata.start_time_unix_secs * 1000).toISOString(),
      durationSecs: conv.metadata.call_duration_secs,
      outcome: deriveOutcome(conv),
      summaryTitle: conv.analysis?.call_summary_title ?? conv.call_summary_title ?? null,
      transcriptSummary: conv.analysis?.transcript_summary ?? conv.transcript_summary ?? null,
      terminationReason: conv.termination_reason,
      transcript,
      audioUrl,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
