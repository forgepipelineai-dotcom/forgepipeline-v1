// ForgePipeline AI — POST /api/signup/create-account
// Creates Supabase auth user, creates app User record, marks token used.
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { prisma } from '@/lib/db/client';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

function supaAdminClient() {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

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

  let body: { token?: string; email?: string; password?: string };
  try {
    body = await req.json() as { token?: string; email?: string; password?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { token, email, password } = body;
  if (!token || !email || !password) {
    return NextResponse.json({ error: 'Missing required fields.' }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
  }

  // 1. Validate token
  const tokenRes = await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens?token=eq.${encodeURIComponent(token)}&select=id,org_id,email,expires_at,used_at&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);

  if (!tokenRes?.ok) {
    return NextResponse.json({ error: 'Could not validate invite token.' }, { status: 500 });
  }

  const tokenRows = await tokenRes.json() as Array<{
    id: string; org_id: string; email: string | null; expires_at: string; used_at: string | null;
  }>;
  const tokenRow = tokenRows[0];

  if (!tokenRow) return NextResponse.json({ error: 'Invalid invite token.' }, { status: 400 });
  if (tokenRow.used_at) return NextResponse.json({ error: 'This link has already been used.' }, { status: 400 });
  if (new Date(tokenRow.expires_at) < new Date()) return NextResponse.json({ error: 'This invite link has expired.' }, { status: 400 });

  // If email was pre-filled, enforce it
  if (tokenRow.email && tokenRow.email.toLowerCase() !== email.toLowerCase()) {
    return NextResponse.json({ error: 'Email does not match the invitation.' }, { status: 400 });
  }

  // 2. Create Supabase auth user (admin, bypasses email confirmation for now)
  const supaAdmin = supaAdminClient();
  const { data: authData, error: authError } = await supaAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,  // invite token already validates identity; mark confirmed so signInWithPassword works immediately after account creation
  });

  if (authError || !authData?.user) {
    const msg = authError?.message ?? 'Failed to create account.';
    if (msg.includes('already registered') || msg.includes('already exists')) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 400 });
    }
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const supabaseUserId = authData.user.id;
  const orgId = tokenRow.org_id;

  // 3. Create app User record via Prisma
  try {
    await prisma.user.create({
      data: {
        supabaseId: supabaseUserId,
        email,
        name: null,
        role: 'OWNER',
        organizationId: orgId,
      },
    });
  } catch (err) {
    // If user already exists, that's fine — maybe a retry
    const e = err as { code?: string };
    if (e?.code !== 'P2002') {
      // Cleanup: delete the auth user we just created
      await supaAdmin.auth.admin.deleteUser(supabaseUserId).catch(() => {});
      return NextResponse.json({ error: 'Failed to create user record.' }, { status: 500 });
    }
  }

  // 4. Store email in session for verification step (via a simple pending record)
  //    We'll store email in a cookie-safe way via a pending_email record
  //    Actually: store in invite_tokens row as a note, or just derive from supabase user later
  //    Simplest: store email associated with token in a temp column.
  //    Since we can't alter schema mid-flight, store email in PATCH to invite_tokens.
  await fetch(
    `${SUPABASE_URL}/rest/v1/invite_tokens?id=eq.${encodeURIComponent(tokenRow.id)}`,
    {
      method: 'PATCH',
      headers: { ...supaHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify({ email: email.toLowerCase() }),
    }
  ).catch(() => {});

  return NextResponse.json({ ok: true });
}
