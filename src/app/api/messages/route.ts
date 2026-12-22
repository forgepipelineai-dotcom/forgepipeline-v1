export const dynamic = 'force-dynamic';
// ForgePipeline AI — /api/messages
// Internal + authenticated endpoint for SMS message logging and retrieval.
// Called by Railway bridge with Bearer forgepipeline-hook-2026
// Called by portal UI with Supabase session cookie

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';

const INTERNAL_SECRET = process.env.WEBHOOK_SECRET || 'forgepipeline-hook-2026';

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return `+${digits}`;
}

// ── Auth helper: returns orgId for authenticated requests ─────────────────────
async function getOrgId(req: NextRequest): Promise<string | null> {
  // 1. Internal bridge secret
  const auth = req.headers.get('authorization') || '';
  if (auth === `Bearer ${INTERNAL_SECRET}`) return '__internal__';

  // 2. Session cookie (portal UI)
  const supabase = createRouteHandlerClient({ cookies });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const foundUser = await prisma.user.findUnique({
    where: { supabaseId: user.id },
    select: { organizationId: true },
  });
  return foundUser?.organizationId ?? null;
}

// ── POST — log a message (called by Railway bridge) ───────────────────────────
export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization') || '';
  if (auth !== `Bearer ${INTERNAL_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const organizationId = body.organizationId as string;
  const from = body.from as string;
  const to = body.to as string;
  const msgBody = body.body as string;
  const direction = body.direction as string;
  const twilioSid = body.twilioSid as string | undefined;
  const aiGeneratedRaw = body.aiGenerated;
  const leadId = body.leadId as string | undefined;

  if (!organizationId || !from || !to || !msgBody || !direction) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  // Look up lead by phone if no leadId provided
  let resolvedLeadId: string | null = leadId || null;
  if (!resolvedLeadId) {
    const customerPhone = direction === 'INBOUND' ? from : to;
    const digits = customerPhone.replace(/\D/g, '').slice(-10);
    const lead = await prisma.lead.findFirst({
      where: { organizationId, phone: { contains: digits } },
      select: { id: true },
    });
    resolvedLeadId = lead?.id ?? null;
  }

  try {
    const message = await prisma.message.create({
      data: {
        organizationId,
        leadId: resolvedLeadId,
        from,
        to,
        body: msgBody,
        direction: direction === 'INBOUND' ? 'INBOUND' : 'OUTBOUND',
        channel: 'sms',
        twilioSid: twilioSid || null,
        aiGenerated: aiGeneratedRaw === true || aiGeneratedRaw === 'true',
        status: 'sent',
      },
    });

    // Bump lead updatedAt
    if (resolvedLeadId) {
      await prisma.lead.update({
        where: { id: resolvedLeadId },
        data: { updatedAt: new Date() },
      }).catch(() => {});
    }

    return NextResponse.json({ ok: true, id: message.id });
  } catch (err) {
    console.error('[/api/messages POST]', err);
    return NextResponse.json({ error: 'DB error' }, { status: 500 });
  }
}

// ── GET — fetch conversations or single thread ────────────────────────────────
export async function GET(req: NextRequest) {
  const orgId = await getOrgId(req);
  if (!orgId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Internal calls must pass orgId in query
  const { searchParams } = new URL(req.url);
  const resolvedOrgId = orgId === '__internal__'
    ? (searchParams.get('orgId') || '')
    : orgId;
  if (!resolvedOrgId) return NextResponse.json({ error: 'orgId required' }, { status: 400 });

  const phone = searchParams.get('phone');
  const leadId = searchParams.get('leadId');
  const page = parseInt(searchParams.get('page') || '1', 10);
  const pageSize = 50;

  if (phone || leadId) {
    // Single thread
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = { organizationId: resolvedOrgId };
    if (leadId) {
      where.leadId = leadId;
    } else if (phone) {
      const normalized = normalizePhone(phone);
      const digits = normalized.replace(/\D/g, '').slice(-10);
      where.OR = [
        { from: { contains: digits } },
        { to: { contains: digits } },
      ];
    }
    const messages = await prisma.message.findMany({
      where,
      orderBy: { sentAt: 'asc' },
      take: pageSize,
      skip: (page - 1) * pageSize,
    });
    return NextResponse.json({ messages });
  }

  // All threads — fetch recent messages, group by contact
  const messages = await prisma.message.findMany({
    where: { organizationId: resolvedOrgId },
    orderBy: { sentAt: 'desc' },
    take: 300,
    include: {
      lead: { select: { id: true, name: true, phone: true } },
    },
  });

  // Group into threads by leadId or customer phone
  const threads = new Map<string, (typeof messages)[0][]>();
  for (const m of messages) {
    const customerPhone = m.direction === 'INBOUND' ? m.from : m.to;
    const key = m.leadId || customerPhone;
    if (!threads.has(key)) threads.set(key, []);
    threads.get(key)!.push(m);
  }

  const conversations = Array.from(threads.entries()).map(([key, msgs]) => {
    const latest = msgs[0];
    const customerPhone = latest.direction === 'INBOUND' ? latest.from : latest.to;
    return {
      key,
      lead: latest.lead ?? null,
      phone: latest.lead?.phone || customerPhone,
      contactName: latest.lead?.name || null,
      lastMessage: {
        id: latest.id,
        body: latest.body,
        direction: latest.direction,
        aiGenerated: latest.aiGenerated,
        sentAt: latest.sentAt,
      },
      unreadCount: msgs.filter(m => m.direction === 'INBOUND' && m.status !== 'read').length,
      messageCount: msgs.length,
    };
  });

  return NextResponse.json({ conversations });
}
