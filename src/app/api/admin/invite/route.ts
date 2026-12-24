// ForgePipeline AI — POST /api/admin/invite
// Generates a single-use invite link for a customer.
// Auth: x-admin-secret header must match ADMIN_SECRET env var.
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const ADMIN_SECRET = process.env.ADMIN_SECRET ?? '';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.forgepipelineai.com';

function supaHeaders() {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
  };
}

export async function POST(req: NextRequest) {
  // Auth gate
  const secret = req.headers.get('x-admin-secret');
  if (!ADMIN_SECRET || secret !== ADMIN_SECRET) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    return NextResponse.json({ error: 'Server misconfiguration.' }, { status: 500 });
  }

  let body: { orgId?: string; email?: string };
  try {
    body = await req.json() as { orgId?: string; email?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { orgId, email } = body;
  if (!orgId) {
    return NextResponse.json({ error: 'orgId is required.' }, { status: 400 });
  }

  // Verify org exists
  const orgRes = await fetch(
    `${SUPABASE_URL}/rest/v1/organizations?id=eq.${encodeURIComponent(orgId)}&select=id&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!orgRes?.ok) {
    return NextResponse.json({ error: 'Could not verify organization.' }, { status: 500 });
  }

  const orgs = await orgRes.json() as Array<{ id: string }>;
  if (!orgs[0]) {
    return NextResponse.json({ error: 'Organization not found.' }, { status: 404 });
  }

  // Generate token
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  // Insert invite token
  const insertRes = await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens`,
    {
      method: 'POST',
      headers: { ...supaHeaders(), Prefer: 'return=representation' },
      body: JSON.stringify({
        token,
        org_id: orgId,
        email: email?.toLowerCase() ?? null,
        expires_at: expiresAt,
      }),
    }
  ).catch(() => null);

  if (!insertRes?.ok) {
    const errText = await insertRes?.text().catch(() => '');
    return NextResponse.json({ error: `Failed to create invite token: ${errText}` }, { status: 500 });
  }

  const rows = await insertRes.json() as Array<{ id: string }>;
  const link = `${APP_URL}/signup/${token}`;

  return NextResponse.json({
    token,
    link,
    expiresAt,
    id: rows[0]?.id,
  });
}
