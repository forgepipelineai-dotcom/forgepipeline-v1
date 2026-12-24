// ForgePipeline AI — GET /api/signup/validate-token
// Validates an invite token. Returns { valid, email? } or { valid: false, error }.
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
    return NextResponse.json({ valid: false, error: 'Missing token.' }, { status: 400 });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    return NextResponse.json({ valid: false, error: 'Server misconfiguration.' }, { status: 500 });
  }

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens?token=eq.${encodeURIComponent(token)}&select=id,email,expires_at,used_at&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!res?.ok) {
    return NextResponse.json({ valid: false, error: 'Could not validate token.' }, { status: 500 });
  }

  const rows = await res.json() as Array<{ id: string; email: string | null; expires_at: string; used_at: string | null }>;
  const row = rows[0];

  if (!row) {
    return NextResponse.json({ valid: false, error: 'Invalid token.' });
  }

  if (row.used_at) {
    return NextResponse.json({ valid: false, error: 'This link has already been used.' });
  }

  if (new Date(row.expires_at) < new Date()) {
    return NextResponse.json({ valid: false, error: 'This link has expired.' });
  }

  return NextResponse.json({ valid: true, email: row.email ?? null });
}
