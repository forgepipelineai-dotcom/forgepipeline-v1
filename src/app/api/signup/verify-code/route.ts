// ForgePipeline AI — POST /api/signup/verify-code
// Verifies 6-digit code and marks email as verified.
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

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

  let body: { token?: string; code?: string };
  try {
    body = await req.json() as { token?: string; code?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { token, code } = body;
  if (!token || !code) {
    return NextResponse.json({ error: 'Missing token or code.' }, { status: 400 });
  }

  // Look up email from invite token
  const tokenRes = await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens?token=eq.${encodeURIComponent(token)}&select=email&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!tokenRes?.ok) {
    return NextResponse.json({ error: 'Could not validate token.' }, { status: 500 });
  }

  const tokenRows = await tokenRes.json() as Array<{ email: string | null }>;
  const email = tokenRows[0]?.email;

  if (!email) {
    return NextResponse.json({ error: 'Complete step 1 first.' }, { status: 400 });
  }

  // Look up code
  const codeRes = await fetch(
    `${SUPABASE_URL}/rest/v1/email_verify_codes?email=eq.${encodeURIComponent(email)}&code=eq.${encodeURIComponent(code)}&used=eq.false&order=created_at.desc&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!codeRes?.ok) {
    return NextResponse.json({ error: 'Failed to verify code.' }, { status: 500 });
  }

  const codeRows = await codeRes.json() as Array<{ id: string; expires_at: string }>;
  const codeRow = codeRows[0];

  if (!codeRow) {
    return NextResponse.json({ error: 'Invalid code. Please try again or request a new code.' }, { status: 400 });
  }

  if (new Date(codeRow.expires_at) < new Date()) {
    return NextResponse.json({ error: 'This code has expired. Please request a new one.' }, { status: 400 });
  }

  // Mark code used
  await fetch(
    `${SUPABASE_URL}/rest/v1/email_verify_codes?id=eq.${encodeURIComponent(codeRow.id)}`,
    {
      method: 'PATCH',
      headers: { ...supaHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify({ used: true }),
    }
  ).catch(() => {});

  // Also confirm the Supabase auth user's email
  const supaAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Find supabase user by email and confirm
  const { data: users } = await supaAdmin.auth.admin.listUsers();
  const authUser = users?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (authUser) {
    await supaAdmin.auth.admin.updateUserById(authUser.id, {
      email_confirm: true,
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
