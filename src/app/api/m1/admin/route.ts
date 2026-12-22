export const dynamic = 'force-dynamic';
// ForgePipeline AI — /api/m1/admin
// GET  → returns { isOwner: boolean } for the authenticated user.
// POST → owner-only: add, update, or retire approved prices.
//        Logs all changes to analytics_events with event='price_change'.
//
// Auth: requireOrg() + role OWNER check (POST only).
// Body (POST): { action: 'upsert' | 'retire', key, label?, value?, requires_human? }

import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';
import { writeAuditLog } from '@/lib/audit/log';
import type { M1AdminRequest, M1PriceStructuredJson } from '@/types/m1';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;
  return NextResponse.json({ isOwner: orgUser.role === 'OWNER' });
}

export async function POST(request: NextRequest) {
  // Auth: must be an authenticated org member
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  // Authorization: only OWNER role may manage approved prices
  if (orgUser.role !== 'OWNER') {
    return NextResponse.json(
      { error: 'Only org owners can manage approved prices.' },
      { status: 403 }
    );
  }

  let body: M1AdminRequest;
  try {
    body = (await request.json()) as M1AdminRequest;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { action, key } = body;

  if (!action || !key) {
    return NextResponse.json({ error: 'action and key are required' }, { status: 400 });
  }

  if (action !== 'upsert' && action !== 'retire') {
    return NextResponse.json({ error: 'action must be "upsert" or "retire"' }, { status: 400 });
  }

  const orgId = orgUser.organization.id;
  const ownerId = orgUser.id;

  // Helper: find by key (key lives in structuredJson)
  const allPriceItems = await prisma.knowledgeItem.findMany({
    where: { organizationId: orgId, type: 'PRICE' },
    select: { id: true, structuredJson: true },
  });

  const matchById = allPriceItems.find(item => {
    const json = item.structuredJson as M1PriceStructuredJson | null;
    return json?.key === key;
  });

  if (action === 'retire') {
    if (!matchById) {
      return NextResponse.json({ error: `No price found with key '${key}'` }, { status: 404 });
    }

    const retired = await prisma.knowledgeItem.update({
      where: { id: matchById.id },
      data: {
        active: false,
        status: 'RETIRED',
      },
    });

    // Log to analytics_events
    await prisma.analyticsEvent.create({
      data: {
        organizationId: orgId,
        event: 'price_change',
        properties: {
          action: 'retire',
          key,
          changedBy: ownerId,
        },
      },
    });

    void writeAuditLog({ organizationId: orgId, actorId: ownerId, action: 'price.retired', resource: 'price', resourceId: retired.id, description: `Price key '${key}' retired` });
    return NextResponse.json({ success: true, action: 'retired', id: retired.id });
  }

  // action === 'upsert'
  if (!body.label || !body.value) {
    return NextResponse.json({ error: 'label and value are required for upsert' }, { status: 400 });
  }

  const structuredJson: M1PriceStructuredJson = {
    key,
    label: body.label,
    value: body.value,
  };
  const jsonValue = structuredJson as unknown as Prisma.InputJsonValue;

  const requiresHuman = body.requires_human ?? false;

  let priceItem;

  if (matchById) {
    // Update existing
    priceItem = await prisma.knowledgeItem.update({
      where: { id: matchById.id },
      data: {
        structuredJson: jsonValue,
        requiresHuman,
        active: true,
        status: 'APPROVED',
        body: `${body.label}: ${body.value}${requiresHuman ? ' (requires human confirmation)' : ''}`,
        approvedBy: ownerId,
        approvedAt: new Date(),
      },
    });
  } else {
    // Create new
    priceItem = await prisma.knowledgeItem.create({
      data: {
        organizationId: orgId,
        type: 'PRICE',
        scope: 'PERMANENT',
        structuredJson: jsonValue,
        requiresHuman,
        active: true,
        status: 'APPROVED',
        body: `${body.label}: ${body.value}${requiresHuman ? ' (requires human confirmation)' : ''}`,
        approvedBy: ownerId,
        approvedAt: new Date(),
      },
    });
  }

  // Log to analytics_events
  await prisma.analyticsEvent.create({
    data: {
      organizationId: orgId,
      event: 'price_change',
      properties: {
        action: matchById ? 'update' : 'create',
        key,
        label: body.label,
        value: body.value,
        requires_human: requiresHuman,
        changedBy: ownerId,
      },
    },
  });

  const auditAction = matchById ? 'price.updated' : 'price.created';
  void writeAuditLog({ organizationId: orgId, actorId: ownerId, action: auditAction, resource: 'price', resourceId: priceItem.id, description: `Price '${body.label}' ${matchById ? 'updated' : 'created'}: ${body.value}${requiresHuman ? ' (requires human)' : ''}` });

  return NextResponse.json({
    success: true,
    action: matchById ? 'updated' : 'created',
    id: priceItem.id,
  });
}
