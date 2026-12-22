export const dynamic = 'force-dynamic';
// ForgePipeline AI - Leads API
// CRUD for leads + AI scoring + GHL sync

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { scoreLeadQuality } from '@/lib/ai/respond';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { z } from 'zod';

const createLeadSchema = z.object({
  name: z.string().optional(),
  phone: z.string().min(10),
  email: z.string().email().optional(),
  source: z.enum(['MISSED_CALL', 'INBOUND_SMS', 'WEB_FORM', 'MANUAL', 'IMPORT']).default('MANUAL'),
  jobType: z.string().optional(),
  jobDescription: z.string().optional(),
  estimatedValue: z.number().optional(),
  notes: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

const updateLeadSchema = z.object({
  status: z.string().optional(),
  stage: z.string().optional(),
  priority: z.string().optional(),
  name: z.string().optional(),
  email: z.string().email().optional(),
  jobType: z.string().optional(),
  jobDescription: z.string().optional(),
  estimatedValue: z.number().optional(),
  notes: z.string().optional(),
  assignedTo: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

// GET /api/leads - list leads for org
// Uses Supabase REST API to avoid Prisma direct-connection issues in serverless envs
export async function GET(req: NextRequest) {
  const { requireOrg } = await import('@/lib/auth/requireOrg');
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status');
  const stage = searchParams.get('stage');
  const source = searchParams.get('source');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = Math.min(parseInt(searchParams.get('limit') || '25'), 200);
  const search = searchParams.get('search');
  const sortBy = searchParams.get('sortBy') || 'createdAt';
  const sortOrder = searchParams.get('sortOrder') || 'desc';
  const offset = (page - 1) * limit;

  const params = new URLSearchParams();
  params.set('organizationId', `eq.${orgUser.organizationId}`);
  params.set('order', `${sortBy}.${sortOrder}`);
  params.set('limit', String(limit));
  params.set('offset', String(offset));
  if (status) params.set('status', `eq.${status}`);
  if (stage) params.set('stage', `eq.${stage}`);
  if (source) params.set('source', `eq.${source}`);

  const supaHeaders = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
    Prefer: 'count=exact',
  };

  const leadsRes = await fetch(`${SUPABASE_URL}/rest/v1/leads?${params}`, { headers: supaHeaders }).catch(() => null);
  if (!leadsRes?.ok) return NextResponse.json({ error: 'Failed to fetch leads' }, { status: 500 });

  const leads = await leadsRes.json();
  const countHeader = leadsRes.headers.get('content-range');
  const total = countHeader ? parseInt(countHeader.split('/')[1] || '0') : leads.length;

  return NextResponse.json({
    leads,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  });
}

// POST /api/leads - create lead
export async function POST(req: NextRequest) {
  let dbUser: { organizationId: string } | null = null;
  if (process.env.SCREENSHOT_MODE === '1') {
    const previewUser = await prisma.user.findUnique({ where: { supabaseId: 'preview-user-pcs-001' } });
    if (previewUser) dbUser = previewUser;
  }
  if (!dbUser) {
    const supabase = createRouteHandlerClient({ cookies });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const foundUser = await prisma.user.findUnique({ where: { supabaseId: user.id }, include: { organization: true } });
    if (!foundUser) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    dbUser = foundUser;
  }

  const body = await req.json();
  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors }, { status: 400 });
  }

  const lead = await prisma.lead.create({
    data: {
      ...parsed.data,
      organizationId: dbUser.organizationId,
      status: 'NEW',
      stage: 'new',
    },
  });

  // Log creation activity
  await prisma.leadActivity.create({
    data: {
      leadId: lead.id,
      type: 'note',
      description: `Lead created manually`,
    },
  });

  // Track analytics
  await prisma.analyticsEvent.create({
    data: {
      organizationId: dbUser.organizationId,
      event: 'lead.created',
      properties: { source: lead.source, leadId: lead.id },
    },
  });

  return NextResponse.json({ lead }, { status: 201 });
}
