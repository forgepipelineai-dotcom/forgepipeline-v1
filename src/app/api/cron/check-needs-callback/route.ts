// GET /api/cron/check-needs-callback
// Called every 5 min by Vercel Cron.
// Finds leads in NEEDS_CALLBACK where needsCallbackAt < NOW() - 15 min
// and sends a push notification to the lead's org.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { sendPushToOrg } from '@/lib/push/send';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  // Auth: check CRON_SECRET if set
  const cronSecret = process.env.CRON_SECRET ?? '';
  if (cronSecret) {
    const authHeader = req.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  const cutoff = new Date(Date.now() - 15 * 60 * 1000); // 15 min ago

  // Find all leads in NEEDS_CALLBACK where needsCallbackAt < 15 min ago
  const leads = await prisma.lead.findMany({
    where: {
      status: 'NEEDS_CALLBACK',
      needsCallbackAt: { lt: cutoff },
      callbackCount: 0, // only first push (never called back)
    },
    select: {
      id: true,
      name: true,
      phone: true,
      organizationId: true,
      needsCallbackAt: true,
    },
    take: 100,
  });

  if (leads.length === 0) {
    return NextResponse.json({ ok: true, sent: 0 });
  }

  // Group by org to batch pushes
  const byOrg = new Map<string, typeof leads>();
  for (const lead of leads) {
    const arr = byOrg.get(lead.organizationId) ?? [];
    arr.push(lead);
    byOrg.set(lead.organizationId, arr);
  }

  let sent = 0;
  for (const [orgId, orgLeads] of byOrg) {
    const first = orgLeads[0];
    const waitMin = Math.floor(
      (Date.now() - new Date(first.needsCallbackAt!).getTime()) / 60_000
    );
    const extra = orgLeads.length > 1 ? ` (+${orgLeads.length - 1} more)` : '';

    await sendPushToOrg(orgId, {
      title: '🔥 Lead waiting for callback',
      body: `${first.name || first.phone} has been waiting ${waitMin}min${extra}`,
      url: '/portal',
    });
    sent += orgLeads.length;
  }

  return NextResponse.json({ ok: true, sent });
}
