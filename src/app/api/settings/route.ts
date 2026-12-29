export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET/POST /api/settings
// Returns and updates org settings + knowledge items.

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';
import { prisma } from '@/lib/db/client';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;

  // Use Supabase REST API to avoid Prisma direct-connection issues in serverless envs
  const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  const supaHeaders = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
  };
  const kiRes = await fetch(
    `${SUPABASE_URL}/rest/v1/knowledge_items?organizationId=eq.${encodeURIComponent(org.id)}&order=createdAt.asc&select=id,type,scope,body,status,createdAt,updatedAt`,
    { headers: supaHeaders }
  ).catch(() => null);
  const knowledgeItems = kiRes?.ok ? await kiRes.json() : [];

  return NextResponse.json({
    org: {
      id: org.id,
      name: org.name,
      phone: org.phone,
      address: org.address,
      city: org.city,
      state: org.state,
      website: org.website,
      avgJobValue: org.avgJobValue ?? 750,
      aiPersona: org.aiPersona,
      businessHours: org.businessHours,
      afterHoursMsg: org.afterHoursMsg,
      ownerPhone: org.ownerPhone,
      elevenLabsAgentId: org.elevenLabsAgentId,
      // Per-org Tara phone: null until provisioned at go-live
      twilioPhoneSid: org.twilioPhoneSid ?? null,
    },
    knowledgeItems,
  });
}

export async function POST(request: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const updatable: Record<string, unknown> = {};
  if (typeof body.name === 'string') updatable.name = body.name;
  if (typeof body.phone === 'string') updatable.phone = body.phone;
  if (typeof body.address === 'string') updatable.address = body.address;
  if (typeof body.city === 'string') updatable.city = body.city;
  if (typeof body.state === 'string') updatable.state = body.state;
  if (typeof body.website === 'string') updatable.website = body.website;
  if (typeof body.avgJobValue === 'number') updatable.avgJobValue = body.avgJobValue;
  if (typeof body.aiPersona === 'string') updatable.aiPersona = body.aiPersona;
  if (typeof body.afterHoursMsg === 'string') updatable.afterHoursMsg = body.afterHoursMsg;
  if (typeof body.ownerPhone === 'string') updatable.ownerPhone = body.ownerPhone;
  if (body.businessHours !== undefined) updatable.businessHours = body.businessHours;

  const updated = await prisma.organization.update({
    where: { id: orgUser.organization.id },
    data: updatable,
  });

  return NextResponse.json({ success: true, org: { id: updated.id, name: updated.name } });
}
