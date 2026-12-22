export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/audit
// Returns the owner audit log for the authenticated org.
// Last 200 entries, newest first.
// Uses Supabase REST API (not Prisma) to avoid DIRECT_URL connection issues.

import { NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/audit_logs?organizationId=eq.${encodeURIComponent(orgUser.organization.id)}&order=occurredAt.desc&limit=200&select=id,actorEmail,action,resource,resourceId,description,occurredAt`,
    {
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      },
    }
  ).catch(() => null);

  if (!res?.ok) {
    return NextResponse.json({ error: 'Failed to load audit log' }, { status: 500 });
  }

  return NextResponse.json(await res.json());
}
