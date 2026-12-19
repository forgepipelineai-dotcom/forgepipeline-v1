// ForgePipeline AI — GET /api/audit
// Returns the owner audit log for the authenticated org.
// Last 200 entries, newest first.
// Auth: Supabase session (any org member can read; write is internal only).

import { NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const logs = await prisma.auditLog.findMany({
    where: { organizationId: orgUser.organization.id },
    orderBy: { occurredAt: 'desc' },
    take: 200,
    select: {
      id: true,
      actorEmail: true,
      action: true,
      resource: true,
      resourceId: true,
      description: true,
      occurredAt: true,
    },
  });

  return NextResponse.json(logs);
}
