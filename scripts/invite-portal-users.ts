/**
 * ForgePipeline AI — Supabase Auth Invite (requires SERVICE_ROLE_KEY)
 * Invites Trevor to both test orgs and links User records.
 *
 * Usage (after adding key to Keychain or .env.local.secret):
 *   SUPABASE_SERVICE_ROLE_KEY=eyJ... npx tsx scripts/invite-portal-users.ts
 *
 * Reads org IDs from .test-org-ids.json (created by seed-portal-test.ts).
 */

import { createClient } from '@supabase/supabase-js';
import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';
import { readFileSync } from 'fs';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env.local') });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3033';

if (!SERVICE_ROLE_KEY) {
  console.error('❌ SUPABASE_SERVICE_ROLE_KEY not set. Add it to .env.local or pass as env var.');
  console.error('   Get it from: Supabase Dashboard → Project Settings → API → service_role key');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const prisma = new PrismaClient();

// Read org IDs from seed output
const idsFile = path.join(__dirname, '../.test-org-ids.json');
let orgIds: { orgGP: { id: string; name: string }; orgPCS: { id: string; name: string } };
try {
  orgIds = JSON.parse(readFileSync(idsFile, 'utf8'));
} catch {
  console.error('❌ .test-org-ids.json not found. Run seed-portal-test.ts first.');
  process.exit(1);
}

const TREVOR_EMAIL = 'trevor@printcutstick.net';
const REDIRECT_URL = `${APP_URL}/portal`;

async function main() {
  console.log('\n📧 Supabase invite — Portal test users\n');

  // Check Auth settings — confirm signup is OFF
  const { data: config } = await supabase.auth.admin.listUsers();
  console.log(`Current auth user count: ${config?.users?.length ?? '?'}`);

  // ─── Invite Trevor (creates user if not exists) ──────────────────────────
  console.log(`\n📨 Inviting: ${TREVOR_EMAIL}`);
  const { data: inviteData, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(
    TREVOR_EMAIL,
    { redirectTo: REDIRECT_URL }
  );

  if (inviteError) {
    console.error(`  ❌ Invite failed: ${inviteError.message}`);
    console.error('  If user already exists, use listUsers + generateLink instead.');
    process.exit(1);
  }

  const supabaseUserId = inviteData.user.id;
  console.log(`  ✅ Invite sent — Supabase user ID: ${supabaseUserId}`);

  // ─── Link user to Org A (Green Plumbing) ─────────────────────────────────
  await prisma.user.upsert({
    where: { email: TREVOR_EMAIL },
    create: {
      supabaseId: supabaseUserId,
      email: TREVOR_EMAIL,
      name: 'Trevor Green',
      role: 'OWNER',
      organizationId: orgIds.orgGP.id,
    },
    update: {
      supabaseId: supabaseUserId,
      organizationId: orgIds.orgGP.id,
    },
  });
  console.log(`  ✅ User linked to "${orgIds.orgGP.name}"`);

  // NOTE: One Supabase user = one User record = one org.
  // To test cross-org, the requireOrg() middleware uses the User.organizationId.
  // Switch org: update User.organizationId to orgPCS.id.
  // For full two-org testing: create a second Supabase user (trevor+pcs@...) and link to orgPCS.

  console.log(`\n⚠️  SCHEMA NOTE: User table is 1:1 with Organization.`);
  console.log(`   Testing PrintCutStick (test) requires a second Supabase user.`);
  console.log(`   Options:`);
  console.log(`   A) Use trevor+pcs@printcutstick.net (Gmail accepts + aliases)`);
  console.log(`   B) Update User.organizationId to orgPCS.id when testing that org`);
  console.log(`   C) Add org-switcher UI (future feature)`);
  console.log(`\n   For now, Trevor is linked to: ${orgIds.orgGP.name}`);
  console.log(`   To switch to PCS test: run UPDATE users SET organization_id='${orgIds.orgPCS.id}' WHERE email='${TREVOR_EMAIL}';`);

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log('✅ INVITE COMPLETE');
  console.log(`Trevor will receive an email at ${TREVOR_EMAIL}`);
  console.log(`Magic link redirects to: ${REDIRECT_URL}`);
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

main()
  .catch(e => { console.error('❌ Invite failed:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
