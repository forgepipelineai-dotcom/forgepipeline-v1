/**
 * ONE-SHOT: Drop & recreate leads_source_check to include workforce_waitlist.
 * DELETE after confirmed success.
 * Auth: x-admin-secret header.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';

const ADMIN_SECRET = process.env.ADMIN_SECRET ?? '';

export async function GET(req: NextRequest) {
  const secret = req.headers.get('x-admin-secret') ?? req.nextUrl.searchParams.get('secret');
  if (!ADMIN_SECRET || secret !== ADMIN_SECRET) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const steps: Array<{ step: string; sql: string }> = [
    {
      step: 'show_current_constraint',
      sql: `SELECT pg_get_constraintdef(c.oid) as def FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid WHERE t.relname='leads' AND c.conname='leads_source_check'`,
    },
    {
      step: 'drop_constraint',
      sql: `ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_source_check`,
    },
    {
      step: 'add_constraint_with_workforce',
      sql: `ALTER TABLE leads ADD CONSTRAINT leads_source_check CHECK (source IN (
        'website','phone','el_webhook','3t','quick3t','manual',
        'workforce_waitlist','phone_pcs','email','referral','other'
      ))`,
    },
    {
      step: 'verify',
      sql: `SELECT pg_get_constraintdef(c.oid) as def FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid WHERE t.relname='leads' AND c.conname='leads_source_check'`,
    },
  ];

  const results: { step: string; ok: boolean; result?: unknown; error?: string }[] = [];

  for (const { step, sql } of steps) {
    try {
      const r = await prisma.$queryRawUnsafe(sql);
      results.push({ step, ok: true, result: step.startsWith('show') || step === 'verify' ? r : '(done)' });
    } catch (e) {
      results.push({ step, ok: false, error: (e as Error).message });
    }
  }

  return NextResponse.json({ ok: results.every(r => r.ok), results });
}
