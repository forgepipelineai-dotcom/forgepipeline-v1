export const dynamic = 'force-dynamic';
// ForgePipeline AI — /api/approvals/[id]
// GET   → fetch single approval request
// PATCH → owner decides: { action: 'approve' | 'deny' }
//         Requires OWNER role. Logs to audit_logs.
// Uses Supabase REST API (not Prisma) to avoid DIRECT_URL connection issues.

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { writeAuditLog } from '@/lib/audit/log';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

function supaHeaders(prefer?: string) {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

// ── GET ─────────────────────────────────────────────────────────────────────
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/approval_requests?id=eq.${encodeURIComponent(id)}&organizationId=eq.${encodeURIComponent(orgUser.organization.id)}&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!res?.ok) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const rows = await res.json() as unknown[];
  if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  return NextResponse.json(rows[0]);
}

// ── PATCH — owner approve / deny ────────────────────────────────────────────
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  if (orgUser.role !== 'OWNER') {
    return NextResponse.json({ error: 'Only org owners can approve or deny requests.' }, { status: 403 });
  }

  let body: { action: 'approve' | 'deny' };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (body.action !== 'approve' && body.action !== 'deny') {
    return NextResponse.json({ error: 'action must be "approve" or "deny"' }, { status: 400 });
  }

  // Confirm it belongs to this org and is PENDING
  const getRes = await fetch(
    `${SUPABASE_URL}/rest/v1/approval_requests?id=eq.${encodeURIComponent(id)}&organizationId=eq.${encodeURIComponent(orgUser.organization.id)}&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!getRes?.ok) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const existing = (await getRes.json() as Array<{ id: string; status: string; kind: string; description: string }>)[0];
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  if (existing.status !== 'PENDING') {
    return NextResponse.json({ error: `Cannot ${body.action}: request is already ${existing.status.toLowerCase()}.` }, { status: 409 });
  }

  const newStatus = body.action === 'approve' ? 'APPROVED' : 'DENIED';
  const decidedAt = new Date().toISOString();

  const patchRes = await fetch(
    `${SUPABASE_URL}/rest/v1/approval_requests?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: supaHeaders('return=minimal'),
      body: JSON.stringify({ status: newStatus, decidedAt, decidedBy: orgUser.id, updatedAt: decidedAt }),
    }
  ).catch(() => null);

  if (!patchRes?.ok) {
    return NextResponse.json({ error: 'Failed to update approval' }, { status: 500 });
  }

  // Audit log (non-fatal)
  void writeAuditLog({
    organizationId: orgUser.organization.id,
    actorId: orgUser.id,
    actorEmail: orgUser.email,
    action: `approval.${body.action}d`,
    resource: 'approval',
    resourceId: id,
    description: `Owner ${body.action}d ${existing.kind} request: ${existing.description.slice(0, 80)}`,
  });

  return NextResponse.json({ success: true, status: newStatus, id });
}
