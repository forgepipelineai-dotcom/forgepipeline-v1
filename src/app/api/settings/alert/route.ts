export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/settings/alert + PATCH /api/settings/alert
// Per-org lead alert phone + SMS opt-in (security gate: 2026-12-18)
// PATCH requires OWNER role.

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';
import { writeAuditLog } from '@/lib/audit/log';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  // Use Supabase REST API to avoid Prisma direct-connection issues in serverless envs
  const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  const supaHeaders = { 'Content-Type': 'application/json', apikey: SUPABASE_SERVICE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_KEY}` };
  const orgRes = await fetch(
    `${SUPABASE_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(orgUser.organization.id)}&select=ownerAlertPhone,smsAlertOptIn,smsAlertOptInAt&limit=1`,
    { headers: supaHeaders }
  ).catch(() => null);
  const orgs = orgRes?.ok ? await orgRes.json() : [];
  const org = orgs[0] ?? null;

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

  // Audit log (non-fatal)
  void writeAuditLog({
    organizationId: orgUser.organization.id,
    actorId: orgUser.id,
    actorEmail: orgUser.email,
    action: 'settings.changed',
    resource: 'settings',
    resourceId: orgUser.organization.id,
    description: `Alert settings updated: phone=${updated.ownerAlertPhone ?? 'cleared'}, smsOptIn=${updated.smsAlertOptIn}`,
    meta: { ownerAlertPhone: updated.ownerAlertPhone, smsAlertOptIn: updated.smsAlertOptIn },
  });

  return NextResponse.json({
    ok: true,
    ownerAlertPhone: updated.ownerAlertPhone,
    smsAlertOptIn: updated.smsAlertOptIn,
    smsAlertOptInAt: updated.smsAlertOptInAt,
  });
}
