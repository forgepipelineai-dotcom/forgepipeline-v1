export const dynamic = 'force-dynamic';
// ForgePipeline AI — /api/approvals
// GET  → list pending + recent approval requests for authenticated org (last 50)
// POST → Tara creates a new approval request (service-role Bearer token required)
//        Uses Supabase REST API (not Prisma) so it works without a Supabase session.
//
// Security Gate: Dec 21

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import type { ApprovalKind } from '@prisma/client';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const EL_TOOL_SECRET = 'forgepipeline-hook-2026';

function supaHeaders() {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
    Prefer: 'return=representation',
  };
}

function isServiceAuth(request: NextRequest): boolean {
  const auth = request.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return false;
  const serviceKey = SUPABASE_SERVICE_KEY;
  const m1Token = process.env.M1_SERVICE_TOKEN ?? '';
  return (
    (serviceKey.length > 0 && token === serviceKey) ||
    (m1Token.length > 0 && token === m1Token) ||
    token === EL_TOOL_SECRET
  );
}

// ── GET — list approvals for authenticated org (Supabase REST) ──────────────
export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/approval_requests?organizationId=eq.${encodeURIComponent(orgUser.organization.id)}&order=createdAt.desc&limit=50&select=id,kind,description,amount,phone,callId,status,metadata,expiresAt,decidedAt,decidedBy,createdAt`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!res?.ok) {
    return NextResponse.json({ error: 'Failed to load approvals' }, { status: 500 });
  }

  const approvals = await res.json();
  return NextResponse.json(approvals);
}

// ── POST — Tara creates an approval request via Supabase REST API ─────────────────
export async function POST(request: NextRequest) {
  if (!isServiceAuth(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: {
    org_id?: string;
    agent_id?: string;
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

  // If only agent_id provided, resolve org via REST API
  if (!org_id && body.agent_id) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/organizations?elevenLabsAgentId=eq.${encodeURIComponent(body.agent_id)}&select=id&limit=1`,
      { headers: supaHeaders() }
    ).catch(() => null);
    if (res?.ok) {
      const rows = await res.json() as Array<{ id: string }>;
      org_id = rows[0]?.id;
    }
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

  const expiresAt = new Date(
    Date.now() + (body.expires_in_minutes ?? 24 * 60) * 60 * 1000
  ).toISOString();

  // Insert via Supabase REST API (bypasses Prisma DIRECT_URL issue for sessionless routes)
  const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/approval_requests`, {
    method: 'POST',
    headers: supaHeaders(),
    body: JSON.stringify({
      organizationId: org_id,
      kind,
      description,
      amount: body.amount ?? null,
      phone: body.phone ?? null,
      callId: body.call_id ?? null,
      metadata: body.metadata ?? null,
      expiresAt,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
  }).catch(() => null);

  if (!insertRes?.ok) {
    const errText = await insertRes?.text().catch(() => '');
    console.error('[approvals POST] insert error:', insertRes?.status, errText);
    return NextResponse.json({ error: 'Failed to create approval request' }, { status: 500 });
  }

  const rows = await insertRes.json() as Array<{ id: string }>;
  const approvalId = rows[0]?.id ?? 'unknown';

  // Log to analytics_events (also via REST to stay consistent)
  await fetch(`${SUPABASE_URL}/rest/v1/analytics_events`, {
    method: 'POST',
    headers: { ...supaHeaders(), Prefer: 'return=minimal' },
    body: JSON.stringify({
      organizationId: org_id,
      event: 'approval_requested',
      properties: { kind, description, approvalId },
      occurredAt: new Date().toISOString(),
    }),
  }).catch(() => null);

  return NextResponse.json({ success: true, id: approvalId }, { status: 201 });
}
