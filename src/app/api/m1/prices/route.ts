export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/m1/prices
// Returns active approved prices for the authenticated org.
// Tara reads from this list; she never quotes prices outside it.
//
// Auth: Supabase session (anon key) — no unauthenticated access.
// Returns: [{ key, label, value, requires_human }] ordered by key.

import { NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';
import type { ApprovedPrice, M1PriceStructuredJson } from '@/types/m1';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const orgId = orgUser.organization.id;

  // Fetch all active PRICE knowledge items for this org
  const items = await prisma.knowledgeItem.findMany({
    where: {
      organizationId: orgId,
      type: 'PRICE',
      active: true,
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      organizationId: true,
      structuredJson: true,
      requiresHuman: true,
      active: true,
      approvedBy: true,
      approvedAt: true,
    },
  });

  const prices: ApprovedPrice[] = items
    .map(item => {
      const json = item.structuredJson as M1PriceStructuredJson | null;
      if (!json?.key) return null; // skip malformed items without a key

      return {
        id: item.id,
        org_id: item.organizationId,
        key: json.key,
        label: json.label ?? json.key,
        value: json.value ?? '',
        requires_human: item.requiresHuman,
        active: item.active,
        approved_by: item.approvedBy ?? '',
        approved_at: item.approvedAt?.toISOString() ?? '',
      } satisfies ApprovedPrice;
    })
    .filter((p): p is ApprovedPrice => p !== null)
    .sort((a, b) => a.key.localeCompare(b.key));

  return NextResponse.json(prices);
}
