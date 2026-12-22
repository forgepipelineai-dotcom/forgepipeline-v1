export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/appointments
// Returns appointments from DB.

import { NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;

  try {
    // Check if Appointment model exists in schema
    const appointments = await (prisma as any).appointment?.findMany({
      where: { organizationId: org.id },
      orderBy: { startTime: 'asc' },
      take: 100,
    });

    return NextResponse.json({ appointments: appointments ?? [] });
  } catch {
    // Appointment model may not exist yet - return empty
    return NextResponse.json({ appointments: [] });
  }
}
