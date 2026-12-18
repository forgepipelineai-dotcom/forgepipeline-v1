// ForgePipeline AI — /api/approvals
// GET  → list pending + recent approval requests for authenticated org (last 50)
// POST → Tara creates a new approval request (service-role Bearer token required)
//
// Security Gate: Dec 21

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { requireOrg } from '@/lib/auth/requireOrg';
import { Prisma } from '@prisma/client';
import type { ApprovalKind } from '@prisma/client';

// EL tool shared secret — same as other EL webhook tools in this workspace
const EL_TOOL_SECRET = 'forgepipeline-hook-2026';

function isServiceAuth(request: NextRequest): boolean {
  const auth = request.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return false;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  const m1Token = process.env.M1_SERVICE_TOKEN ?? '';
  return (
    (serviceKey.length > 0 && token === serviceKey) ||
    (m1Token.length > 0 && token === m1Token) ||
    token === EL_TOOL_SECRET
  );
}

// Resolve org by EL agent ID (for tool calls that don't know org_id)
async function resolveOrgByAgent(agentId: string): Promise<string | null> {
  const org = await prisma.organization.findFirst({
    where: { elevenLabsAgentId: agentId },
    select: { id: true },
  });
  return org?.id ?? null;
}

// ── GET — list approvals for authenticated org ──────────────────────────────
export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const approvals = await prisma.approvalRequest.findMany({
    where: { organizationId: orgUser.organization.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      kind: true,
      description: true,
      amount: true,
      phone: true,
      callId: true,
      status: true,
      metadata: true,
      expiresAt: true,
      decidedAt: true,
      decidedBy: true,
      createdAt: true,
    },
  });

  return NextResponse.json(approvals);
}

// ── POST — Tara creates an approval request (service role) ─────────────────
export async function POST(request: NextRequest) {
  if (!isServiceAuth(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: {
    org_id?: string;
    agent_id?: string;  // EL tool sends this; server resolves org
    kind: string;
    description: string;
    amount?: number;
    phone?: string;
    call_id?: string;
    metadata?: Record<string, unknown>;
    expires_in_minutes?: number;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { kind, description } = body;
  let { org_id } = body;

  // Resolve org from agent_id if org_id not provided (EL tool path)
  if (!org_id && body.agent_id) {
    org_id = await resolveOrgByAgent(body.agent_id).catch(() => undefined) ?? undefined;
  }

  if (!org_id || !kind || !description) {
    return NextResponse.json(
      { error: 'Provide org_id or agent_id, plus kind and description' },
      { status: 400 }
    );
  }

  const validKinds: ApprovalKind[] = ['DISCOUNT', 'REFUND', 'OUTBOUND', 'PRICE_EXCEPTION', 'OTHER'];
  if (!validKinds.includes(kind as ApprovalKind)) {
    return NextResponse.json({ error: `kind must be one of: ${validKinds.join(', ')}` }, { status: 400 });
  }

  const expiresAt = body.expires_in_minutes
    ? new Date(Date.now() + body.expires_in_minutes * 60 * 1000)
    : new Date(Date.now() + 24 * 60 * 60 * 1000); // default 24h expiry

  const approval = await prisma.approvalRequest.create({
    data: {
      organizationId: org_id,
      kind: kind as ApprovalKind,
      description,
      amount: body.amount ?? null,
      phone: body.phone ?? null,
      callId: body.call_id ?? null,
      metadata: body.metadata !== undefined ? (body.metadata as Prisma.InputJsonValue) : Prisma.DbNull,
      expiresAt,
    },
  });

  // Log to analytics
  await prisma.analyticsEvent.create({
    data: {
      organizationId: org_id,
      event: 'approval_requested',
      properties: { kind, description, approvalId: approval.id },
    },
  });

  return NextResponse.json({ success: true, id: approval.id }, { status: 201 });
}
