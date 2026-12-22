export const dynamic = 'force-dynamic';
// POST /api/portal/auth/token-login
// Exchanges an opaque device token + password for a Supabase session.
// NEVER receives or returns the full email address — only the opaque token.
// The token is looked up server-side to find the user, then Supabase auth is called.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';

export async function POST(req: NextRequest) {
  const { deviceToken, password } = await req.json();

  if (!deviceToken || !password) {
    return NextResponse.json({ error: 'Missing credentials.' }, { status: 400 });
  }

  // Look up the device token to get the user's email
  // Note: device tokens stored in a simple table with userId linkage
  const device = await prisma.$queryRaw<Array<{ user_id: string }>>`
    SELECT user_id FROM portal_device_tokens
    WHERE token = ${deviceToken}
    AND expires_at > NOW()
    LIMIT 1
  `.catch(() => []);

  if (!device || device.length === 0) {
    // Generic error — do not reveal whether token was valid
    return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
  }

  // Get the user's email from their Supabase user record
  const supabaseAdmin = createRouteHandlerClient({ cookies });
  
  // We need admin client to look up user by ID — use service role key
  const { data: userData } = await supabaseAdmin.auth.admin
    ?.getUserById(device[0].user_id)
    .catch(() => ({ data: null })) ?? { data: null };

  if (!userData?.user?.email) {
    return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
  }

  // Sign in with email+password
  const { error: authError } = await supabaseAdmin.auth.signInWithPassword({
    email: userData.user.email,
    password,
  });

  if (authError) {
    return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
  }

  return NextResponse.json({ ok: true });
}
