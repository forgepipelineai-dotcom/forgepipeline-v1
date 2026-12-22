export const dynamic = 'force-dynamic';
// ForgePipeline AI — POST /api/m1/validate
// Validates a price key before Tara quotes it.
// Called internally by Tara/bot — NOT user-facing.
//
// Auth: Bearer token must equal SUPABASE_SERVICE_ROLE_KEY or M1_SERVICE_TOKEN.
// Body: { key: string, quoted_value: string, org_id: string }
// Returns: { allowed: boolean, reason?: string }

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import type { M1ValidateRequest, M1ValidateResponse, M1PriceStructuredJson } from '@/types/m1';

function isAuthorized(request: NextRequest): boolean {
  const auth = request.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return false;

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  const m1Token = process.env.M1_SERVICE_TOKEN ?? '';

  return (serviceKey.length > 0 && token === serviceKey) || (m1Token.length > 0 && token === m1Token);
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: M1ValidateRequest;
  try {
    body = (await request.json()) as M1ValidateRequest;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { key, org_id } = body;

  if (!key || !org_id) {
    return NextResponse.json({ error: 'key and org_id are required' }, { status: 400 });
  }

  // Look up all active PRICE items for this org and find the matching key
  const items = await prisma.knowledgeItem.findMany({
    where: {
      organizationId: org_id,
      type: 'PRICE',
      active: true,
    },
    select: {
      structuredJson: true,
      requiresHuman: true,
    },
  });

  const match = items.find(item => {
    const json = item.structuredJson as M1PriceStructuredJson | null;
    return json?.key === key;
  });

  // Key not in approved active list → not allowed
  if (!match) {
    const response: M1ValidateResponse = {
      allowed: false,
      reason: `Price key '${key}' is not in the approved active price list for this org.`,
    };
    return NextResponse.json(response);
  }

  // Key is flagged requires_human → not allowed (Tara must escalate)
  if (match.requiresHuman) {
    const response: M1ValidateResponse = {
      allowed: false,
      reason: `Price key '${key}' requires a human to confirm. Tara must escalate.`,
    };
    return NextResponse.json(response);
  }

  // All clear — Tara is allowed to quote this price
  const response: M1ValidateResponse = { allowed: true };
  return NextResponse.json(response);
}
