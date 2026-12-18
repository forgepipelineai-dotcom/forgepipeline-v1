// ForgePipeline AI — GET /api/settings/alert + PATCH /api/settings/alert
// Per-org lead alert phone + SMS opt-in (security gate: 2026-12-18)
// PATCH requires OWNER role.

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = await prisma.organization.findUnique({
    where: { id: orgUser.organization.id },
    select: { ownerAlertPhone: true, smsAlertOptIn: true, smsAlertOptInAt: true },
  });

  if (!org) return NextResponse.json({ error: 'Organization not found' }, { status: 404 });

  return NextResponse.json({
    ownerAlertPhone: org.ownerAlertPhone,
    smsAlertOptIn: org.smsAlertOptIn,
    smsAlertOptInAt: org.smsAlertOptInAt,
  });
}

export async function PATCH(request: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  // OWNER role required for alert settings
  if (orgUser.role !== 'OWNER') {
    return NextResponse.json({ error: 'Owner role required' }, { status: 403 });
  }

  let body: { ownerAlertPhone?: string | null; smsAlertOptIn?: boolean };
  try {
    body = (await request.json()) as { ownerAlertPhone?: string | null; smsAlertOptIn?: boolean };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // Validate E.164 phone if provided
  if (body.ownerAlertPhone !== undefined && body.ownerAlertPhone !== null && body.ownerAlertPhone !== '') {
    if (!/^\+1\d{10}$/.test(body.ownerAlertPhone)) {
      return NextResponse.json({ error: 'Phone must be E.164 format: +1XXXXXXXXXX' }, { status: 400 });
    }
  }

  const updateData: Record<string, unknown> = {};

  if (body.ownerAlertPhone !== undefined) {
    updateData.ownerAlertPhone = body.ownerAlertPhone || null;
  }

  if (typeof body.smsAlertOptIn === 'boolean') {
    updateData.smsAlertOptIn = body.smsAlertOptIn;
    // Set smsAlertOptInAt when opting in; clear when opting out
    if (body.smsAlertOptIn) {
      updateData.smsAlertOptInAt = new Date();
    } else {
      updateData.smsAlertOptInAt = null;
    }
  }

  const updated = await prisma.organization.update({
    where: { id: orgUser.organization.id },
    data: updateData,
    select: { ownerAlertPhone: true, smsAlertOptIn: true, smsAlertOptInAt: true },
  });

  return NextResponse.json({
    ok: true,
    ownerAlertPhone: updated.ownerAlertPhone,
    smsAlertOptIn: updated.smsAlertOptIn,
    smsAlertOptInAt: updated.smsAlertOptInAt,
  });
}
