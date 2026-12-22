export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/team
// Returns team members and notification preferences.

import { NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;

  const users = await prisma.user.findMany({
    where: { organizationId: org.id },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

  const members = users.map(u => ({
    id: u.id,
    name: u.name ?? u.email ?? 'Unknown',
    email: u.email ?? '',
    role: u.role === 'OWNER' ? 'Owner' : u.role === 'ADMIN' ? 'Manager' : 'Viewer',
    lastActive: 'Today',
  }));

  return NextResponse.json({
    members,
    notifications: null, // Will be managed client-side for now
  });
}
