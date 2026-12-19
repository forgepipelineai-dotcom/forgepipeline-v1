// ForgePipeline AI — /api/approvals/[id]
// GET   → fetch single approval request
// PATCH → owner decides: { action: 'approve' | 'deny' }
//         Requires OWNER role. Logs to analytics_events.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { requireOrg } from '@/lib/auth/requireOrg';
import { writeAuditLog } from '@/lib/audit/log';

// ── GET ─────────────────────────────────────────────────────────────────────
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const approval = await prisma.approvalRequest.findFirst({
    where: { id, organizationId: orgUser.organization.id },
  });

  if (!approval) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json(approval);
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
    return NextResponse.json(
      { error: 'Only org owners can approve or deny requests.' },
      { status: 403 }
    );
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

  // Confirm it belongs to this org and is still pending
  const existing = await prisma.approvalRequest.findFirst({
    where: { id, organizationId: orgUser.organization.id },
  });

  if (!existing) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  if (existing.status !== 'PENDING') {
    return NextResponse.json(
      { error: `Cannot ${body.action}: request is already ${existing.status.toLowerCase()}.` },
      { status: 409 }
    );
  }

  const newStatus = body.action === 'approve' ? 'APPROVED' : 'DENIED';

  const updated = await prisma.approvalRequest.update({
    where: { id },
    data: {
      status: newStatus,
      decidedAt: new Date(),
      decidedBy: orgUser.id,
    },
  });

  // Audit log
  await prisma.analyticsEvent.create({
    data: {
      organizationId: orgUser.organization.id,
      event: 'approval_decision',
      properties: {
        approvalId: id,
        kind: existing.kind,
        description: existing.description,
        action: body.action,
        decidedBy: orgUser.id,
        decidedAt: updated.decidedAt?.toISOString(),
      },
    },
  });

  void writeAuditLog({ organizationId: orgUser.organization.id, actorId: orgUser.id, actorEmail: orgUser.email, action: `approval.${body.action}d`, resource: 'approval', resourceId: id, description: `Owner ${body.action}d ${existing.kind} request: ${existing.description.slice(0, 80)}` });

  return NextResponse.json({ success: true, status: newStatus, id });
}
