export const dynamic = 'force-dynamic';
// ForgePipeline AI — Portal Lead Status Update
// PATCH /api/portal/leads/[id]/status

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { requireOrg } from '@/lib/auth/requireOrg';
import { writeAuditLog } from '@/lib/audit/log';
import { z } from 'zod';

const statusSchema = z.object({
  status: z.enum([
    'NEW',
    'CONTACTED',
    'QUALIFIED',
    'PROPOSAL',
    'CLOSED_WON',
    'CLOSED_LOST',
    'UNQUALIFIED',
  ]).optional(),
  stage: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const body = await req.json();
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors }, { status: 400 });
  }

  // Verify lead belongs to this org
  const lead = await prisma.lead.findFirst({
    where: { id: params.id, organizationId: orgUser.organization.id },
  });

  if (!lead) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }

  const updated = await prisma.lead.update({
    where: { id: params.id },
    data: {
      ...(parsed.data.status && { status: parsed.data.status }),
      ...(parsed.data.stage && { stage: parsed.data.stage }),
    },
  });

  // Log activity
  const statusLabel = parsed.data.status || parsed.data.stage || 'unknown';
  await prisma.leadActivity.create({
    data: {
      leadId: lead.id,
      type: 'status_change',
      description: `Status updated to ${statusLabel}`,
      metadata: { previousStatus: lead.status, newStatus: parsed.data.status },
    },
  });

  // Audit log (non-fatal)
  void writeAuditLog({
    organizationId: orgUser.organization.id,
    actorId: orgUser.id,
    actorEmail: orgUser.email,
    action: parsed.data.status === 'CLOSED_WON' ? 'lead.won'
      : parsed.data.status === 'CLOSED_LOST' ? 'lead.lost'
      : 'lead.status_changed',
    resource: 'lead',
    resourceId: lead.id,
    description: `Lead "${lead.name}" status changed from ${lead.status} to ${statusLabel}`,
    meta: { previousStatus: lead.status, newStatus: parsed.data.status, stage: parsed.data.stage },
  });

  return NextResponse.json({ lead: updated });
}
