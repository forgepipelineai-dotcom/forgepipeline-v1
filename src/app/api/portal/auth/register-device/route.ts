export const dynamic = 'force-dynamic';
// POST /api/portal/auth/register-device
// Stores an opaque device token linked to a user ID.
// Token is generated client-side (crypto.randomUUID), stored here server-side.
// Expires in 30 days.

import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db/client';

export async function POST(req: NextRequest) {
  const supabase = createRouteHandlerClient({ cookies });
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { deviceToken, userId } = await req.json();

  if (!deviceToken || !userId || userId !== user.id) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  // Store device token (table created if not exists via raw SQL)
  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS portal_device_tokens (
      id SERIAL PRIMARY KEY,
      token TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      expires_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '30 days'
    )
  `.catch(() => {});

  await prisma.$executeRaw`
    INSERT INTO portal_device_tokens (token, user_id)
    VALUES (${deviceToken}, ${userId})
    ON CONFLICT (token) DO UPDATE SET expires_at = NOW() + INTERVAL '30 days'
  `.catch(() => {});

  return NextResponse.json({ ok: true });
}
