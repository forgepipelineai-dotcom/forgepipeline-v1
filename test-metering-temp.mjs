import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
config({ path: '.env.local' });

const prisma = new PrismaClient();

async function run() {
  // Create test org at 395 min
  const org = await prisma.organization.create({
    data: {
      name: 'TEST-ORG-METERING-DELETE',
      slug: 'test-metering-' + Date.now(),
      industry: 'roofer',
      voiceMinutesUsed: 395,
      voiceMinuteCap: 500,
      voiceUsagePeriodStart: new Date(),
      voiceAlertSent: false,
    },
  });
  const user = await prisma.user.create({
    data: {
      supabaseId: 'test-sb-meter-' + Date.now(),
      email: 'forgepipelineai@gmail.com',
      role: 'OWNER',
      organizationId: org.id,
    },
  });
  console.log('Test org:', org.id, '— user:', user.email);
  return { orgId: org.id, userId: user.id };
}

run()
  .then(r => { console.log('READY:', JSON.stringify(r)); process.exit(0); })
  .catch(e => { console.error('ERR:', e.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
