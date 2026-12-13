/**
 * ONE-SHOT migration endpoint — DELETE THIS FILE after first successful run.
 * Applies founding_reminder columns to subscriptions table.
 * Auth: ?secret= query param or x-admin-secret header.
 * DELETE after confirming success.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';

const ADMIN_SECRET = process.env.ADMIN_SECRET ?? '';

export async function GET(req: NextRequest) {
  const secret = req.nextUrl.searchParams.get('secret') ?? req.headers.get('x-admin-secret');
  if (!ADMIN_SECRET || secret !== ADMIN_SECRET) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const results: { step: string; ok: boolean; error?: string }[] = [];

  const steps: Array<{ step: string; sql: string }> = [
    {
      step: 'create_subscriptions_table',
      sql: `
        CREATE TABLE IF NOT EXISTS subscriptions (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          stripe_subscription_id text UNIQUE NOT NULL,
          stripe_customer_id text NOT NULL,
          founding_reminder_sent boolean DEFAULT false,
          founding_reminder_sent_at timestamptz,
          founding_phase_end timestamptz,
          created_at timestamptz DEFAULT now(),
          updated_at timestamptz DEFAULT now()
        )
      `,
    },
    {
      step: 'add_founding_reminder_sent',
      sql: `
        DO $do$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns
            WHERE table_name = 'subscriptions' AND column_name = 'founding_reminder_sent')
          THEN ALTER TABLE subscriptions ADD COLUMN founding_reminder_sent boolean DEFAULT false; END IF;
        END $do$
      `,
    },
    {
      step: 'add_founding_reminder_sent_at',
      sql: `
        DO $do$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns
            WHERE table_name = 'subscriptions' AND column_name = 'founding_reminder_sent_at')
          THEN ALTER TABLE subscriptions ADD COLUMN founding_reminder_sent_at timestamptz; END IF;
        END $do$
      `,
    },
    {
      step: 'add_founding_phase_end',
      sql: `
        DO $do$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns
            WHERE table_name = 'subscriptions' AND column_name = 'founding_phase_end')
          THEN ALTER TABLE subscriptions ADD COLUMN founding_phase_end timestamptz; END IF;
        END $do$
      `,
    },
    {
      step: 'create_index',
      sql: `
        CREATE INDEX IF NOT EXISTS idx_subscriptions_founding_reminder
          ON subscriptions (founding_reminder_sent, founding_phase_end)
          WHERE founding_reminder_sent = false
      `,
    },
    {
      step: 'enable_rls',
      sql: `ALTER TABLE IF EXISTS subscriptions ENABLE ROW LEVEL SECURITY`,
    },
    {
      step: 'verify_columns',
      sql: `
        SELECT column_name FROM information_schema.columns
        WHERE table_name = 'subscriptions'
        ORDER BY ordinal_position
      `,
    },
  ];

  for (const { step, sql } of steps) {
    try {
      const result = await prisma.$queryRawUnsafe(sql.trim());
      results.push({ step, ok: true });
      if (step === 'verify_columns') {
        // @ts-expect-error raw result
        results[results.length - 1] = { step, ok: true, columns: result.map((r: { column_name: string }) => r.column_name) };
      }
    } catch (e) {
      results.push({ step, ok: false, error: (e as Error).message });
    }
  }

  const allOk = results.every(r => r.ok);
  return NextResponse.json({ ok: allOk, results }, { status: allOk ? 200 : 500 });
}
