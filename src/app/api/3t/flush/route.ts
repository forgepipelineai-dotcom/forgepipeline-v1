export const dynamic = 'force-dynamic';
// ForgePipeline AI — Flush queued 3T sends (called by 8am cron)
// POST /api/3t/flush  (admin-only, authenticated via admin secret)

import { NextRequest, NextResponse } from 'next/server';
import { flushQueued3T } from '@/lib/quick3t/sender';

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-admin-secret');
  if (secret !== process.env.ADMIN_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const result = await flushQueued3T();
  return NextResponse.json(result);
}
