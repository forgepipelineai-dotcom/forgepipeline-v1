/**
 * RLS Cross-Tenant Isolation Test
 * ──────────────────────────────────────────────────────────────────────────
 * Security Gate: Dec 13
 *
 * Verifies that a user authenticated as Org A CANNOT see Org B's data via
 * direct Supabase client (anon key / authenticated JWT) calls.
 *
 * Requirements:
 *   NEXT_PUBLIC_SUPABASE_URL   — Supabase project URL
 *   SUPABASE_SERVICE_ROLE_KEY  — service role (admin, bypasses RLS) for setup/teardown
 *   RLS_TEST_USER_A_EMAIL      — email for test user A (must exist in auth.users)
 *   RLS_TEST_USER_A_PASSWORD   — password for test user A
 *   RLS_TEST_USER_B_EMAIL      — email for test user B (must exist in auth.users)
 *   RLS_TEST_USER_B_PASSWORD   — password for test user B
 *
 * Usage:
 *   node scripts/rls-isolation-test.mjs
 *
 * Pass criteria: all assertions PASS. Any FAIL = security gate blocked.
 * ──────────────────────────────────────────────────────────────────────────
 */

import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const USER_A_EMAIL = process.env.RLS_TEST_USER_A_EMAIL || 'rls-test-a@forgepipeline-rls-test.invalid';
const USER_A_PASS  = process.env.RLS_TEST_USER_A_PASSWORD || 'RLSTestA-' + randomUUID();
const USER_B_EMAIL = process.env.RLS_TEST_USER_B_EMAIL || 'rls-test-b@forgepipeline-rls-test.invalid';
const USER_B_PASS  = process.env.RLS_TEST_USER_B_PASSWORD || 'RLSTestB-' + randomUUID();

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let passed = 0;
let failed = 0;
const results = [];

function assert(label, condition, detail = '') {
  if (condition) {
    console.log(`  ✅ PASS  ${label}`);
    results.push({ label, pass: true });
    passed++;
  } else {
    console.error(`  ❌ FAIL  ${label}${detail ? ' — ' + detail : ''}`);
    results.push({ label, pass: false, detail });
    failed++;
  }
}

// ── Setup ────────────────────────────────────────────────────────────────────

async function setup() {
  console.log('\n🔧  Setup: creating test orgs, users, leads…\n');

  // Create auth users
  const { data: authA, error: errA } = await admin.auth.admin.createUser({
    email: USER_A_EMAIL, password: USER_A_PASS, email_confirm: true,
  });
  if (errA && !errA.message.includes('already been registered')) {
    throw new Error('Cannot create auth user A: ' + errA.message);
  }
  const authAId = authA?.user?.id ?? (await admin.auth.admin.listUsers()).data.users.find(u => u.email === USER_A_EMAIL)?.id;

  const { data: authB, error: errB } = await admin.auth.admin.createUser({
    email: USER_B_EMAIL, password: USER_B_PASS, email_confirm: true,
  });
  if (errB && !errB.message.includes('already been registered')) {
    throw new Error('Cannot create auth user B: ' + errB.message);
  }
  const authBId = authB?.user?.id ?? (await admin.auth.admin.listUsers()).data.users.find(u => u.email === USER_B_EMAIL)?.id;

  // Create orgs directly via service role
  const orgAId = 'rls-test-org-a-' + randomUUID().slice(0, 8);
  const orgBId = 'rls-test-org-b-' + randomUUID().slice(0, 8);

  await admin.from('organizations').insert([
    { id: orgAId, name: 'RLS Test Org A', slug: orgAId, industry: 'roofing' },
    { id: orgBId, name: 'RLS Test Org B', slug: orgBId, industry: 'hvac' },
  ]);

  // Create portal users
  const userAId = 'rls-test-user-a-' + randomUUID().slice(0, 8);
  const userBId = 'rls-test-user-b-' + randomUUID().slice(0, 8);

  await admin.from('users').insert([
    { id: userAId, supabaseId: authAId, email: USER_A_EMAIL, organizationId: orgAId, role: 'OWNER' },
    { id: userBId, supabaseId: authBId, email: USER_B_EMAIL, organizationId: orgBId, role: 'OWNER' },
  ]);

  // Create a lead in Org B that Org A should NEVER see
  const leadBId = 'rls-test-lead-b-' + randomUUID().slice(0, 8);
  await admin.from('leads').insert({
    id: leadBId,
    organizationId: orgBId,
    phone: '+15550000001',
    source: 'MISSED_CALL',
    status: 'NEW',
    stage: 'new',
    priority: 'MEDIUM',
  });

  // Create a lead in Org A that should be visible to A
  const leadAId = 'rls-test-lead-a-' + randomUUID().slice(0, 8);
  await admin.from('leads').insert({
    id: leadAId,
    organizationId: orgAId,
    phone: '+15550000002',
    source: 'MISSED_CALL',
    status: 'NEW',
    stage: 'new',
    priority: 'MEDIUM',
  });

  return { orgAId, orgBId, userAId, userBId, leadAId, leadBId, authAId, authBId };
}

// ── Tests ────────────────────────────────────────────────────────────────────

async function runTests({ orgAId, orgBId, leadAId, leadBId }) {
  console.log('\n🔐  Signing in as User A…\n');

  const clientA = createClient(SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { error: signInErr } = await clientA.auth.signInWithPassword({
    email: USER_A_EMAIL,
    password: USER_A_PASS,
  });

  if (signInErr) {
    console.error('❌ Could not sign in as User A:', signInErr.message);
    console.error('   → Make sure NEXT_PUBLIC_SUPABASE_ANON_KEY is set.');
    process.exit(1);
  }

  console.log('  Signed in as User A.\n');

  // ── 1. organizations ──────────────────────────────────────────────────────
  console.log('[ organizations ]');
  {
    const { data } = await clientA.from('organizations').select('id');
    const ids = (data ?? []).map(r => r.id);
    assert('User A can see own org',       ids.includes(orgAId));
    assert('User A cannot see Org B',      !ids.includes(orgBId), `saw: ${JSON.stringify(ids)}`);
  }

  // ── 2. leads ──────────────────────────────────────────────────────────────
  console.log('\n[ leads ]');
  {
    const { data } = await clientA.from('leads').select('id');
    const ids = (data ?? []).map(r => r.id);
    assert('User A can see own lead',          ids.includes(leadAId));
    assert('User A cannot see Org B lead',     !ids.includes(leadBId), `saw: ${JSON.stringify(ids)}`);

    // Direct lookup of Org B lead by id
    const { data: direct } = await clientA.from('leads').select('id').eq('id', leadBId);
    assert('Direct id lookup of Org B lead returns empty', (direct ?? []).length === 0);
  }

  // ── 3. users ──────────────────────────────────────────────────────────────
  console.log('\n[ users ]');
  {
    const { data } = await clientA.from('users').select('id, organizationId');
    const orgIds = [...new Set((data ?? []).map(r => r.organizationId))];
    assert('User A sees only own-org users', orgIds.every(o => o === orgAId), `saw orgIds: ${JSON.stringify(orgIds)}`);
  }

  // ── 4. webhook_events (must be deny-all) ──────────────────────────────────
  console.log('\n[ webhook_events ]');
  {
    const { data, error } = await clientA.from('webhook_events').select('id');
    assert('webhook_events returns no rows (deny-all)', (data ?? []).length === 0, error?.message);
  }

  // ── 5. lead_activities ────────────────────────────────────────────────────
  // Insert a lead_activity for Org B's lead via service role, then verify
  // User A cannot see it.
  console.log('\n[ lead_activities ]');
  {
    await admin.from('lead_activities').insert({
      id: 'rls-test-la-b-' + randomUUID().slice(0, 8),
      leadId: leadBId,
      type: 'note',
      description: 'Secret Org B activity',
    });

    const { data } = await clientA.from('lead_activities').select('id');
    // All visible activities should belong to Org A leads only
    const anyOrgBActivity = (data ?? []).some(r => r.id.startsWith('rls-test-la-b-'));
    assert('User A cannot see Org B lead_activities', !anyOrgBActivity, `saw: ${JSON.stringify(data)}`);
  }
}

// ── Teardown ─────────────────────────────────────────────────────────────────

async function teardown({ orgAId, orgBId, authAId, authBId }) {
  console.log('\n🧹  Teardown: removing test data…\n');
  // Cascade delete will clean up users, leads, etc.
  await admin.from('organizations').delete().in('id', [orgAId, orgBId]);
  if (authAId) await admin.auth.admin.deleteUser(authAId);
  if (authBId) await admin.auth.admin.deleteUser(authBId);
  console.log('  Done.\n');
}

// ── Main ──────────────────────────────────────────────────────────────────────

(async () => {
  let ids;
  try {
    ids = await setup();
    await runTests(ids);
  } catch (err) {
    console.error('\n❌  Unexpected error:', err.message);
    failed++;
  } finally {
    if (ids) await teardown(ids).catch(e => console.warn('Teardown warning:', e.message));
  }

  console.log('\n──────────────────────────────────────');
  console.log(`Result: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.error('❌  RLS ISOLATION TEST FAILED — security gate BLOCKED');
    process.exit(1);
  } else {
    console.log('✅  RLS ISOLATION TEST PASSED — security gate CLEAR');
  }
})();
