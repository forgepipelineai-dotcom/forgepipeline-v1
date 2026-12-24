// ForgePipeline AI — GET /api/signup/setup-info
// Returns setup info (carrier) for the forwarding page.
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

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get('token');

  if (!token) {
    return NextResponse.json({ error: 'Missing token.' }, { status: 400 });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    return NextResponse.json({ error: 'Server misconfiguration.' }, { status: 500 });
  }

  // Get org_id from token
  const tokenRes = await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens?token=eq.${encodeURIComponent(token)}&select=org_id&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!tokenRes?.ok) {
    return NextResponse.json({ carrier: null });
  }

  const tokenRows = await tokenRes.json() as Array<{ org_id: string }>;
  const orgId = tokenRows[0]?.org_id;

  if (!orgId) {
    return NextResponse.json({ carrier: null });
  }

  // Get carrier from a2p_submissions
  const a2pRes = await fetch(
    `${SUPABASE_URL}/rest/v1/a2p_submissions?org_id=eq.${encodeURIComponent(orgId)}&select=carrier&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!a2pRes?.ok) {
    return NextResponse.json({ carrier: null });
  }

  const a2pRows = await a2pRes.json() as Array<{ carrier: string | null }>;
  const carrier = a2pRows[0]?.carrier ?? null;

  // Fallback: get from knowledge items if not in a2p
  if (!carrier) {
    const kiRes = await fetch(
      `${SUPABASE_URL}/rest/v1/knowledge_items?organization_id=eq.${encodeURIComponent(orgId)}&body=like.Phone+carrier%25&limit=1`,
      { headers: supaHeaders() }
    ).catch(() => null);

    if (kiRes?.ok) {
      const kiRows = await kiRes.json() as Array<{ body: string }>;
      const body = kiRows[0]?.body ?? '';
      const match = body.match(/Phone carrier: (.+)/);
      if (match?.[1]) {
        return NextResponse.json({ carrier: match[1].trim() });
      }
    }
  }

  return NextResponse.json({ carrier });
}
