export const dynamic = 'force-dynamic';
// ForgePipeline AI — Portal Lead Detail (safe)
// GET /api/portal/leads/[id]
//
// SECURITY:
// - Explicit org-scoped query (Prisma bypasses RLS)
// - recordingUrl NEVER returned — only hasRecording: boolean
// - No PII fields (SSN/DOB/EIN/policyNumber) — none in schema, but explicit select guards future drift

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { requireOrg } from '@/lib/auth/requireOrg';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  // Org-scoped lead fetch — 404 if not in caller's org
  const lead = await prisma.lead.findFirst({
    where: { id: params.id, organizationId: orgUser.organization.id },
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      jobType: true,
      jobDescription: true,
      status: true,
      stage: true,
      priority: true,
      estimatedValue: true,
      wonValue: true,
      lostReason: true,
      callbackCount: true,
      lastCallbackAt: true,
      needsCallbackAt: true,
      source: true,
      createdAt: true,
      updatedAt: true,
      // Activities — no PII, just action log
      activities: {
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          type: true,
          description: true,
          createdAt: true,
          // metadata may contain amounts (OK) but never PII — omit for safety
        },
      },
      // Callback attempts (most recent 20)
      callbackAttempts: {
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, outcome: true, note: true, durationSecs: true, createdAt: true },
      },
      // Calls — only safe fields; recordingUrl is intentionally excluded
      calls: {
        orderBy: { occurredAt: 'desc' },
        take: 1,
        select: {
          id: true,
          duration: true,
          occurredAt: true,
          transcription: true,
          // hasRecording derived below — never expose the actual URL
          recordingUrl: true, // internal use only — converted to boolean before response
        },
      },
    },
  });

  if (!lead) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }

  // Strip recordingUrl — replace with boolean flag
  const safeLeads = {
    ...lead,
    calls: lead.calls.map(({ recordingUrl, ...rest }) => ({
      ...rest,
      hasRecording: !!recordingUrl,
    })),
  };

  return NextResponse.json({ lead: safeLeads });
}
