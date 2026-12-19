// ForgePipeline AI — shared helper: resolve authenticated user's org
// Uses Supabase REST API for DB lookups to avoid Prisma DIRECT_URL connection issues
// in Vercel serverless environments (falls back cleanly if REST unavailable).

import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { Organization, User } from '@prisma/client';

export type OrgUser = User & { organization: Organization };

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

function supaHeaders() {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
  };
}

export async function requireOrg(): Promise<
  { orgUser: OrgUser; error: null } | { orgUser: null; error: NextResponse }
> {
  const supabase = createRouteHandlerClient({ cookies });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { orgUser: null, error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  // Fetch user + org via Supabase REST API (avoids Prisma pooler config issues)
  const userRes = await fetch(
    `${SUPABASE_URL}/rest/v1/users?supabaseId=eq.${encodeURIComponent(user.id)}&select=*&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!userRes?.ok) {
    return { orgUser: null, error: NextResponse.json({ error: 'User not found' }, { status: 404 }) };
  }

  const users = await userRes.json() as User[];
  const dbUser = users[0];

  if (!dbUser) {
    return { orgUser: null, error: NextResponse.json({ error: 'User not found' }, { status: 404 }) };
  }

  const orgRes = await fetch(
    `${SUPABASE_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(dbUser.organizationId)}&select=*&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!orgRes?.ok) {
    return { orgUser: null, error: NextResponse.json({ error: 'Organization not found' }, { status: 404 }) };
  }

  const orgs = await orgRes.json() as Organization[];
  const org = orgs[0];

  if (!org) {
    return { orgUser: null, error: NextResponse.json({ error: 'Organization not found' }, { status: 404 }) };
  }

  const orgUser = { ...dbUser, organization: org } as OrgUser;
  return { orgUser, error: null };
}
