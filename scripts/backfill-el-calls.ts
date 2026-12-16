#!/usr/bin/env ts-node
// scripts/backfill-el-calls.ts
// Local-only backfill: reads EL conversations and writes call_logs.
// Run with: npx ts-node scripts/backfill-el-calls.ts
// Requires: DATABASE_URL in env, ELEVENLABS_API_KEY in env or keychain.
// NEVER deployed — this file runs locally with the service role key from Keychain.

import { PrismaClient } from '@prisma/client';

const EL_API_KEY = process.env.ELEVENLABS_API_KEY ?? '';
const prisma = new PrismaClient();

interface ELConvSummary {
  conversation_id: string; agent_id: string; status: string;
  call_duration_secs?: number; start_time_unix_secs?: number;
  metadata?: { phone_call?: { external_number?: string } };
}

async function fetchConversations(agentId: string): Promise<ELConvSummary[]> {
  const url = `https://api.elevenlabs.io/v1/convai/conversations?agent_id=${encodeURIComponent(agentId)}&page_size=100`;
  const r = await fetch(url, { headers: { 'xi-api-key': EL_API_KEY } });
  if (!r.ok) { console.error(`EL API ${r.status} for agent ${agentId}`); return []; }
  const d = await r.json() as { conversations?: ELConvSummary[] };
  return d.conversations ?? [];
}

async function main() {
  const orgs = await prisma.organization.findMany({
    where: { elevenLabsAgentId: { not: null } },
    select: { id: true, name: true, elevenLabsAgentId: true },
  });
  console.log(`Found ${orgs.length} orgs with EL agents`);

  let written = 0, skipped = 0;
  for (const org of orgs) {
    if (!org.elevenLabsAgentId) continue;
    console.log(`\nProcessing org: ${org.name} (agent: ${org.elevenLabsAgentId})`);
    const convs = await fetchConversations(org.elevenLabsAgentId);
    console.log(`  ${convs.length} conversations found`);

    for (const c of convs) {
      if (!['done', 'completed'].includes(c.status)) { skipped++; continue; }
      const phone = c.metadata?.phone_call?.external_number ?? 'unknown';
      const dur = typeof c.call_duration_secs === 'number' ? Math.round(c.call_duration_secs) : 0;
      const at = c.start_time_unix_secs ? new Date(c.start_time_unix_secs * 1000) : new Date();
      try {
        await prisma.callLog.upsert({
          where: { twilioCallSid: c.conversation_id },
          update: { duration: dur },
          create: { organizationId: org.id, twilioCallSid: c.conversation_id, from: phone,
            to: org.elevenLabsAgentId!, direction: 'inbound', status: 'answered', duration: dur, occurredAt: at },
        });
        console.log(`  ✓ ${c.conversation_id.slice(0,12)}... ${dur}s ${phone}`);
        written++;
      } catch (e) { console.error(`  ✗ ${c.conversation_id}: ${e}`); skipped++; }
    }
  }
  console.log(`\nDone: ${written} written, ${skipped} skipped`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
