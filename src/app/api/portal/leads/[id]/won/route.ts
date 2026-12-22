export const dynamic = 'force-dynamic';
// ForgePipeline AI — Portal Mark Lead Won
// PATCH /api/portal/leads/[id]/won

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { requireOrg } from '@/lib/auth/requireOrg';
import { writeAuditLog } from '@/lib/audit/log';
import { z } from 'zod';

const wonSchema = z.object({
  amount: z.number().positive(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const body = await req.json();
  const parsed = wonSchema.safeParse(body);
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
      status: 'CLOSED_WON',
      stage: 'closed',
      estimatedValue: parsed.data.amount,
    },
  });

  // Log the win
  await prisma.leadActivity.create({
    data: {
      leadId: lead.id,
      type: 'status_change',
      description: `🎉 Marked Won — $${parsed.data.amount.toLocaleString()}`,
      metadata: {
        amount: parsed.data.amount,
        previousStatus: lead.status,
      },
    },
  });

  // Fire analytics event
  await prisma.analyticsEvent.create({
    data: {
      organizationId: orgUser.organization.id,
      event: 'deal.closed',
      properties: {
        leadId: lead.id,
        amount: parsed.data.amount,
        leadName: lead.name,
      },
    },
  });

  // Audit log (non-fatal)
  void writeAuditLog({
    organizationId: orgUser.organization.id,
    actorId: orgUser.id,
    actorEmail: orgUser.email,
    action: 'lead.won',
    resource: 'lead',
    resourceId: lead.id,
    description: `Lead "${lead.name}" marked Won — $${parsed.data.amount.toLocaleString()}`,
    meta: { amount: parsed.data.amount, previousStatus: lead.status },
  });

  return NextResponse.json({ lead: updated });
}
