export const dynamic = 'force-dynamic';
// ForgePipeline AI — POST /api/settings/knowledge
// Add, edit, or delete knowledge items.
// Body: { action: 'add'|'edit'|'delete', id?: string, type?, body? }

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';
import type { KnowledgeItemType, KnowledgeItemScope } from '@prisma/client';

export async function POST(request: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  let body: {
    action: 'add' | 'edit' | 'delete';
    id?: string;
    type?: string;
    scope?: string;
    itemBody?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const orgId = orgUser.organization.id;

  if (body.action === 'add') {
    if (!body.itemBody) {
      return NextResponse.json({ error: 'body is required' }, { status: 400 });
    }
    const item = await prisma.knowledgeItem.create({
      data: {
        organizationId: orgId,
        type: (body.type ?? 'FACT') as KnowledgeItemType,
        scope: (body.scope ?? 'PERMANENT') as KnowledgeItemScope,
        body: body.itemBody,
        status: 'APPROVED',
      },
    });
    return NextResponse.json({ success: true, item });
  }

  if (body.action === 'edit') {
    if (!body.id) return NextResponse.json({ error: 'id required' }, { status: 400 });
    // Verify ownership
    const existing = await prisma.knowledgeItem.findFirst({
      where: { id: body.id, organizationId: orgId },
    });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const updated = await prisma.knowledgeItem.update({
      where: { id: body.id },
      data: {
        ...(body.itemBody !== undefined && { body: body.itemBody }),
        ...(body.type !== undefined && { type: body.type as KnowledgeItemType }),
      },
    });
    return NextResponse.json({ success: true, item: updated });
  }

  if (body.action === 'delete') {
    if (!body.id) return NextResponse.json({ error: 'id required' }, { status: 400 });
    const existing = await prisma.knowledgeItem.findFirst({
      where: { id: body.id, organizationId: orgId },
    });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await prisma.knowledgeItem.delete({ where: { id: body.id } });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}
