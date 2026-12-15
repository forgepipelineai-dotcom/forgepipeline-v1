/**
 * ForgePipeline AI — Portal Test Data Seed (Prisma-only, no Supabase auth calls)
 * Creates two test orgs + fake leads + activities for portal staging tests.
 *
 * Usage:
 *   cd projects/forgepipelineai
 *   npx tsx scripts/seed-portal-test.ts
 *
 * What it creates:
 *   Org A: "Green Plumbing (demo)"  — plumbing industry, 6 fake leads
 *   Org B: "PrintCutStick (test)"   — custom industry, 4 fake leads
 *
 * NOTE: Supabase auth user invite is SEPARATE. Requires SUPABASE_SERVICE_ROLE_KEY.
 *       After running this seed, the service-role invite script sends Trevor the
 *       magic link. See: scripts/invite-portal-users.ts
 */

import { PrismaClient } from '@prisma/client';
import path from 'path';
// DATABASE_URL loaded via --env-file flag in run command
const prisma = new PrismaClient();

// ─── Fake lead data ───────────────────────────────────────────────────────────

type LeadInput = {
  name: string;
  phone: string;
  jobType: string;
  jobDescription: string;
  status: 'NEW'|'CONTACTED'|'QUALIFIED'|'PROPOSAL'|'CLOSED_WON'|'CLOSED_LOST';
  priority: 'LOW'|'MEDIUM'|'HIGH'|'URGENT';
  estimatedValue: number;
  daysAgo: number;
};

const PLUMBING_LEADS: LeadInput[] = [
  {
    name: 'Marcus Webb',
    phone: '+14045551001',
    jobType: 'Water heater leak',
    jobDescription: 'Water heater leaking from the bottom. Needs same-day service.',
    status: 'NEW',
    priority: 'URGENT',
    estimatedValue: 950,
    daysAgo: 0,
  },
  {
    name: 'Sandra Okafor',
    phone: '+14045551002',
    jobType: 'Drain clog',
    jobDescription: 'Kitchen sink completely blocked. Standing water for 2 days.',
    status: 'CONTACTED',
    priority: 'HIGH',
    estimatedValue: 350,
    daysAgo: 1,
  },
  {
    name: 'James Rutherford',
    phone: '+14045551003',
    jobType: 'Toilet repair',
    jobDescription: 'Running toilet, been going for a week. Wants quote.',
    status: 'PROPOSAL',
    priority: 'MEDIUM',
    estimatedValue: 180,
    daysAgo: 3,
  },
  {
    name: 'Brittany Nguyen',
    phone: '+14045551004',
    jobType: 'Pipe burst',
    jobDescription: 'Pipe burst under sink. Water turned off. Emergency repair done.',
    status: 'CLOSED_WON',
    priority: 'URGENT',
    estimatedValue: 1200,
    daysAgo: 5,
  },
  {
    name: 'Carl Bridges',
    phone: '+14045551005',
    jobType: 'Water heater install',
    jobDescription: 'Old unit finally died. Wants tankless recommendation.',
    status: 'QUALIFIED',
    priority: 'MEDIUM',
    estimatedValue: 2800,
    daysAgo: 7,
  },
  {
    name: 'Latoya Freeman',
    phone: '+14045551006',
    jobType: 'Faucet drip',
    jobDescription: 'Master bath faucet dripping. Looking for a quote this week.',
    status: 'NEW',
    priority: 'LOW',
    estimatedValue: 150,
    daysAgo: 2,
  },
];

const PCS_LEADS: LeadInput[] = [
  {
    name: 'Andre Mitchell',
    phone: '+14045552001',
    jobType: 'Custom vinyl order',
    jobDescription: 'Needs 500 die-cut stickers for new brand launch. Rush order.',
    status: 'NEW',
    priority: 'HIGH',
    estimatedValue: 420,
    daysAgo: 0,
  },
  {
    name: 'Kim Davenport',
    phone: '+14045552002',
    jobType: 'Banner printing',
    jobDescription: 'Three 6x2 banners for a pop-up event next Saturday.',
    status: 'PROPOSAL',
    priority: 'URGENT',
    estimatedValue: 310,
    daysAgo: 1,
  },
  {
    name: 'Tyler Swann',
    phone: '+14045552003',
    jobType: 'Vehicle wrap quote',
    jobDescription: 'Full wrap for a Sprinter van. Wants to see portfolio first.',
    status: 'CONTACTED',
    priority: 'MEDIUM',
    estimatedValue: 3500,
    daysAgo: 4,
  },
  {
    name: 'Alicia Barnes',
    phone: '+14045552004',
    jobType: 'T-shirt transfer',
    jobDescription: '50 shirts for church event, DTF prints. Needs in 5 days.',
    status: 'CLOSED_WON',
    priority: 'HIGH',
    estimatedValue: 650,
    daysAgo: 6,
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function dAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n🌱 Portal seed — Prisma direct (no Supabase auth calls)\n');

  // ─── Orgs ─────────────────────────────────────────────────────────────────
  console.log('🏢 Upserting test organizations...');

  const orgGP = await prisma.organization.upsert({
    where: { slug: 'green-plumbing-demo' },
    create: {
      name: 'Green Plumbing (demo)',
      slug: 'green-plumbing-demo',
      industry: 'plumber',
      phone: '+17705550100',
      email: 'trevor@printcutstick.net',
      city: 'Atlanta',
      state: 'GA',
      timezone: 'America/New_York',
      plan: 'STARTER',
      planStatus: 'TRIAL',
      voiceMinuteCap: 500,
      voiceMinutesUsed: 142,
      avgJobValue: 650,
    },
    update: {
      name: 'Green Plumbing (demo)',
      voiceMinutesUsed: 142,
    },
  });
  console.log(`  ✅ Org A: "${orgGP.name}"  id=${orgGP.id}`);

  const orgPCS = await prisma.organization.upsert({
    where: { slug: 'printcutstick-test' },
    create: {
      name: 'PrintCutStick (test)',
      slug: 'printcutstick-test',
      industry: 'custom',
      phone: '+14043886888',
      email: 'trevor@printcutstick.net',
      city: 'College Park',
      state: 'GA',
      timezone: 'America/New_York',
      plan: 'PRO',
      planStatus: 'ACTIVE',
      voiceMinuteCap: 500,
      voiceMinutesUsed: 67,
      avgJobValue: 450,
    },
    update: {
      name: 'PrintCutStick (test)',
      voiceMinutesUsed: 67,
    },
  });
  console.log(`  ✅ Org B: "${orgPCS.name}"  id=${orgPCS.id}`);

  // ─── Leads ────────────────────────────────────────────────────────────────
  console.log('\n📋 Wiping old test leads and re-seeding...');

  // Delete activities via raw subquery (lead_activities has no orgId col in staging)
  const existingLeads = await prisma.lead.findMany({
    where: { organizationId: { in: [orgGP.id, orgPCS.id] } },
    select: { id: true },
  });
  const leadIds = existingLeads.map(l => l.id);
  if (leadIds.length > 0) {
    await prisma.leadActivity.deleteMany({ where: { leadId: { in: leadIds } } });
  }
  await prisma.lead.deleteMany({
    where: { organizationId: { in: [orgGP.id, orgPCS.id] } },
  });

  const seedLeads = async (orgId: string, leads: LeadInput[]) => {
    for (const l of leads) {
      const created = dAgo(l.daysAgo);
      const lead = await prisma.lead.create({
        data: {
          organizationId: orgId,
          name: l.name,
          phone: l.phone,
          jobType: l.jobType,
          jobDescription: l.jobDescription,
          status: l.status,
          priority: l.priority,
          estimatedValue: l.estimatedValue,
          source: 'MISSED_CALL',
          createdAt: created,
          updatedAt: created,
        },
      });
      // Activity log entry
      await prisma.leadActivity.create({
        data: {
          leadId: lead.id,
          type: 'call',
          description: `Tara answered call — captured lead info`,
          metadata: { source: 'ai', duration: 45 + Math.floor(Math.random() * 90) },
          createdAt: created,
        },
      });
      if (l.status !== 'NEW') {
        await prisma.leadActivity.create({
          data: {
            leadId: lead.id,
            type: 'status_change',
            description: `Status updated to ${l.status}`,
            metadata: { previousStatus: 'NEW', newStatus: l.status },
            createdAt: new Date(created.getTime() + 3600000),
          },
        });
      }
      process.stdout.write('.');
    }
  };

  await seedLeads(orgGP.id, PLUMBING_LEADS);
  console.log(`\n  ✅ ${PLUMBING_LEADS.length} leads in Green Plumbing`);

  await seedLeads(orgPCS.id, PCS_LEADS);
  console.log(`  ✅ ${PCS_LEADS.length} leads in PrintCutStick`);

  // ─── Write ID file for cross-account test ─────────────────────────────────
  const { writeFileSync } = await import('fs');
  const idsFile = path.join(__dirname, '../.test-org-ids.json');
  writeFileSync(idsFile, JSON.stringify({
    orgGP: { id: orgGP.id, slug: orgGP.slug, name: orgGP.name },
    orgPCS: { id: orgPCS.id, slug: orgPCS.slug, name: orgPCS.name },
    generatedAt: new Date().toISOString(),
  }, null, 2));
  console.log(`\n📄 Org IDs written to .test-org-ids.json (gitignored)`);

  // ─── Summary ──────────────────────────────────────────────────────────────
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log('✅ SEED COMPLETE\n');
  console.log(`Org A: Green Plumbing (demo)   id=${orgGP.id}`);
  console.log(`Org B: PrintCutStick (test)    id=${orgPCS.id}`);
  console.log('');
  console.log('⚠️  Auth invite is SEPARATE. Requires SUPABASE_SERVICE_ROLE_KEY.');
  console.log('   Once Trevor provides the key, run: npx tsx scripts/invite-portal-users.ts');
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

main()
  .catch(e => { console.error('❌ Seed failed:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
