export const dynamic = 'force-dynamic';
// POST /api/portal/callback-attempts
// Logs a callback attempt and updates lead status.
// Also updates lead.callbackCount / lastCallbackAt / status.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { requireOrg } from '@/lib/auth/requireOrg';

type Outcome = 'REACHED' | 'NO_ANSWER' | 'VOICEMAIL' | 'WRONG_NUMBER';

// Status transitions after a callback attempt
const OUTCOME_STATUS: Record<Outcome, string> = {
  REACHED:      'CONTACTED',   // owner got through
  NO_ANSWER:    'NO_ANSWER',   // bump to NO_ANSWER (or stay there if already)
  VOICEMAIL:    'NO_ANSWER',   // voicemail = another no-answer
  WRONG_NUMBER: 'UNQUALIFIED', // dead lead
};

export async function POST(req: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;

  let body: {
    leadId?: string;
    outcome?: Outcome;
    note?: string;
    durationSecs?: number;
    // For Won/Lost transitions (can be sent with REACHED)
    newStatus?: string;
    wonValue?: number;
    lostReason?: string;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: 'Bad JSON' }, { status: 400 }); }

  const { leadId, outcome, note, durationSecs, newStatus, wonValue, lostReason } = body;
  if (!leadId || !outcome) {
    return NextResponse.json({ error: 'leadId and outcome required' }, { status: 400 });
  }

  // Verify org scoping — NEVER skip this
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId: org.id },
    select: { id: true, status: true, callbackCount: true },
  });
  if (!lead) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const now = new Date();

  // Log the attempt
  const attempt = await prisma.callbackAttempt.create({
    data: {
      organizationId: org.id,
      leadId,
      outcome,
      note: note ?? null,
      durationSecs: durationSecs ?? null,
    },
  });

  // Determine new lead status
  // If caller passes explicit newStatus (e.g. CLOSED_WON, CLOSED_LOST, BOOKED), use that.
  // Otherwise use the automatic transition from outcome.
  const resolvedStatus = newStatus ?? OUTCOME_STATUS[outcome];

  // Build the lead update patch
  const patch: Record<string, unknown> = {
    status: resolvedStatus,
    callbackCount: (lead.callbackCount ?? 0) + 1,
    lastCallbackAt: now,
    updatedAt: now,
  };
  if (resolvedStatus === 'NEEDS_CALLBACK') patch.needsCallbackAt = now;
  if (wonValue !== undefined) patch.wonValue = wonValue;
  if (wonValue !== undefined) patch.estimatedValue = wonValue; // keep in sync
  if (lostReason !== undefined) patch.lostReason = lostReason;

  // After 3 NO_ANSWER attempts, portal surfaces "suggest Lost" — handled client-side.
  // This API does NOT auto-close — owner decides.

  await prisma.lead.update({
    where: { id: leadId },
    data: patch,
  });

  return NextResponse.json({ ok: true, attemptId: attempt.id, newStatus: resolvedStatus });
}

// GET /api/portal/callback-attempts?leadId=xxx
// Returns attempt history for a lead (org-scoped).
export async function GET(req: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;
  const leadId = req.nextUrl.searchParams.get('leadId');
  if (!leadId) return NextResponse.json({ error: 'leadId required' }, { status: 400 });

  // Verify org scoping
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId: org.id },
    select: { id: true },
  });
  if (!lead) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const attempts = await prisma.callbackAttempt.findMany({
    where: { leadId, organizationId: org.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return NextResponse.json({ attempts });
}
