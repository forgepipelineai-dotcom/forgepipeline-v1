// ForgePipeline AI — POST /api/signup/mark-forwarding-tested
// Marks the org's forwardingTested flag. Stored as a knowledge item for now
// (org schema doesn't have a forwardingTested column yet).
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

function supaHeaders() {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
  };
}

export async function POST(req: NextRequest) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    return NextResponse.json({ error: 'Server misconfiguration.' }, { status: 500 });
  }

  let body: { token?: string };
  try {
    body = await req.json() as { token?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { token } = body;
  if (!token) {
    return NextResponse.json({ error: 'Missing token.' }, { status: 400 });
  }

  // Get org_id from token (allow used tokens — setup is complete at this point)
  const tokenRes = await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens?token=eq.${encodeURIComponent(token)}&select=org_id&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!tokenRes?.ok) {
    return NextResponse.json({ ok: false });
  }

  const rows = await tokenRes.json() as Array<{ org_id: string }>;
  const orgId = rows[0]?.org_id;

  if (!orgId) {
    return NextResponse.json({ ok: false });
  }

  // Store forwarding_tested flag as a knowledge item
  await fetch(
    `${SUPABASE_URL}/rest/v1/knowledge_items`,
    {
      method: 'POST',
      headers: { ...supaHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify({
        organization_id: orgId,
        type: 'FACT',
        scope: 'PERMANENT',
        body: 'forwarding_tested: true',
        status: 'APPROVED',
      }),
    }
  ).catch(() => {});

  return NextResponse.json({ ok: true });
}
