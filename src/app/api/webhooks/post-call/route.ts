export const dynamic = 'force-dynamic';
// POST /api/webhooks/post-call
// Called by Railway streaming service after every ElevenLabs conversation ends.
// Creates or upserts a Lead from the call data.
// Auth: shared secret in WEBHOOK_SECRET env var (same as HOOK_SECRET on Railway)

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { meterVoiceUsage } from '@/lib/usage/metering';

const HOOK_SECRET = process.env.WEBHOOK_SECRET ?? 'forgepipeline-hook-2026';

function extractName(transcript: Array<{ role: string; message: string }> | undefined): string | null {
  if (!transcript) return null;
  // Look for Tara asking for name and the user responding
  const userLines = transcript.filter((t) => t.role === 'user').map((t) => t.message.trim());
  for (const line of userLines) {
    // Simple heuristic: short responses that look like names (1-3 words, capitalized)
    if (/^[A-Z][a-z]+ ?([A-Z][a-z]+)?$/.test(line) && line.length < 40) return line;
    const m = line.match(/(?:i[' ]?m|my name is|this is) ([A-Z][a-zA-Z '-]{2,30})/i);
    if (m) return m[1].trim();
  }
  return null;
}

function extractJobType(summary: string | undefined, transcript: Array<{ role: string; message: string }> | undefined): string | null {
  const text = `${summary ?? ''} ${(transcript ?? []).map((t) => t.message).join(' ')}`.toLowerCase();
  const trades: Record<string, string> = {
    roof: 'Roofing', 'hvac|ac |air cond|heat': 'HVAC', 'plumb|pipe|leak|drain': 'Plumbing',
    electr: 'Electrical', tree: 'Tree Service', pest: 'Pest Control', 'wrap|decal|banner|sign|sticker': 'Print/Sign',
    remodel: 'Remodeling', landscape: 'Landscaping',
  };
  for (const [pattern, label] of Object.entries(trades)) {
    if (new RegExp(pattern).test(text)) return label;
  }
  return null;
}

export async function POST(req: NextRequest) {
  // Auth check
  const auth = req.headers.get('authorization') ?? '';
  if (auth !== `Bearer ${HOOK_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Bad JSON' }, { status: 400 });
  }

  const convId = String(body.conversation_id ?? '');
  const agentId = String(body.agent_id ?? body.agentId ?? '');
  // ElevenLabs stores caller phone at metadata.phone_call.external_number
  const meta = (body.metadata ?? {}) as Record<string, unknown>;
  const phoneCall = (meta.phone_call ?? {}) as Record<string, string>;
  const rawPhone: string = String(
    phoneCall.external_number ?? meta.phone_number ?? body.caller_phone ?? ''
  ).replace(/\D/g, '').slice(-10);
  const phone = rawPhone ? `+1${rawPhone}` : null;

  const transcript = Array.isArray(body.transcript)
    ? (body.transcript as Array<{ role: string; message: string }>)
    : undefined;
  const analysis = body.analysis as Record<string, string> | undefined;
  const summary = analysis?.transcript_summary ?? analysis?.summary ?? undefined;
  const name = extractName(transcript) ?? null;
  const jobType = extractJobType(summary, transcript);
  const dur = typeof (body as {metadata?: {call_duration_secs?: number}}).metadata?.call_duration_secs === 'number'
    ? (body as {metadata: {call_duration_secs: number}}).metadata.call_duration_secs
    : 0;

  // Skip very short calls (< 10s) — wrong numbers / hangups
  if (dur < 10 || !phone) {
    return NextResponse.json({ skipped: true, reason: dur < 10 ? 'too_short' : 'no_phone' });
  }

  // Look up org by ElevenLabs agent ID
  if (!agentId) return NextResponse.json({ skipped: true, reason: 'no_agent_id' });

  const org = await prisma.organization.findFirst({
    where: { elevenLabsAgentId: agentId },
    select: { id: true },
  });
  if (!org) return NextResponse.json({ skipped: true, reason: 'org_not_found' });

  // Upsert lead: keyed on (organizationId + phone). If a lead already exists for this
  // caller today, update it rather than creating a duplicate.
  const existing = await prisma.lead.findFirst({
    where: { organizationId: org.id, phone },
    orderBy: { createdAt: 'desc' },
  });

  const leadData = {
    organizationId: org.id,
    phone,
    name: name ?? existing?.name ?? undefined,
    jobType: jobType ?? existing?.jobType ?? undefined,
    jobDescription: summary
      ? summary.slice(0, 500)
      : existing?.jobDescription ?? undefined,
    source: 'INBOUND_CALL' as const,
    stage: existing?.stage ?? 'new',
    aiResponded: true,
    aiResponseAt: new Date(),
  };

  if (existing) {
    await prisma.lead.update({ where: { id: existing.id }, data: leadData });
  } else {
    await prisma.lead.create({ data: { ...leadData, stage: 'new' } });
  }

  // ── Voice usage metering (Founding 10, 500 min/mo cap) ──────────────────
  // Fire-and-forget: metering must not block the webhook response
  meterVoiceUsage(org.id, dur).catch((e) =>
    console.error('[post-call] metering error:', e)
  );

  console.log(`[post-call] lead upserted org=${org.id} phone=${phone} conv=${convId} dur=${dur}s`);
  return NextResponse.json({ ok: true, phone, convId });
}
