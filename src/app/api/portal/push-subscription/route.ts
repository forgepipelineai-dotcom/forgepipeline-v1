export const dynamic = 'force-dynamic';
// POST  /api/portal/push-subscription — save a new push subscription (org-scoped)
// DELETE /api/portal/push-subscription — remove a subscription by endpoint

import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';
import { requireOrg } from '@/lib/auth/requireOrg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function POST(req: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const orgId = orgUser.organization.id;
  const userId = orgUser.id;

  let body: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Bad JSON' }, { status: 400 });
  }

  const { endpoint, keys } = body;
  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    return NextResponse.json({ error: 'endpoint, keys.p256dh, and keys.auth are required' }, { status: 400 });
  }

  await pool.query(
    `INSERT INTO push_subscriptions (id, "organizationId", "userId", endpoint, p256dh, auth)
     VALUES (gen_random_uuid()::TEXT, $1, $2, $3, $4, $5)
     ON CONFLICT (endpoint) DO UPDATE SET
       "organizationId" = EXCLUDED."organizationId",
       "userId"         = EXCLUDED."userId",
       p256dh           = EXCLUDED.p256dh,
       auth             = EXCLUDED.auth`,
    [orgId, userId, endpoint, keys.p256dh, keys.auth]
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const orgId = orgUser.organization.id;

  let body: { endpoint?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Bad JSON' }, { status: 400 });
  }

  const { endpoint } = body;
  if (!endpoint) {
    return NextResponse.json({ error: 'endpoint required' }, { status: 400 });
  }

  await pool.query(
    `DELETE FROM push_subscriptions WHERE endpoint = $1 AND "organizationId" = $2`,
    [endpoint, orgId]
  );

  return NextResponse.json({ ok: true });
}
