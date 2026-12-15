/**
 * probe-signup.mjs — Tests whether Supabase public sign-up is BLOCKED.
 * Pass: HTTP 422/400/403 with "Signups not allowed" or similar.
 * Fail: HTTP 200 (user created) or any 2xx.
 *
 * Usage: node scripts/probe-signup.mjs
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load env
let env = {};
try {
  const lines = readFileSync(path.join(__dirname, '../.env.local'), 'utf8').split('\n');
  for (const line of lines) {
    const m = line.match(/^([^=]+)="?([^"]*)"?$/);
    if (m) env[m[1].trim()] = m[2].trim();
  }
} catch {}

const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY    = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !ANON_KEY) {
  console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, ANON_KEY);

const TEST_EMAIL = `probe-${Date.now()}@rune-probe.invalid`;
const TEST_PASS  = 'ProbePass123!';

console.log(`\n🔍 Supabase Sign-Up Probe`);
console.log(`   URL: ${SUPABASE_URL}`);
console.log(`   Test email: ${TEST_EMAIL}\n`);

const { data, error } = await supabase.auth.signUp({
  email: TEST_EMAIL,
  password: TEST_PASS,
});

if (error) {
  const msg = error.message.toLowerCase();
  const isBlocked =
    msg.includes('signup') || msg.includes('sign up') ||
    msg.includes('not allowed') || msg.includes('disabled') ||
    error.status === 422 || error.status === 400;

  if (isBlocked) {
    console.log(`✅ PROBE: BLOCKED`);
    console.log(`   Status: ${error.status} — "${error.message}"`);
  } else {
    console.log(`⚠️  PROBE: ERROR (unexpected)`);
    console.log(`   Status: ${error.status} — "${error.message}"`);
  }
} else if (data?.user) {
  console.log(`🔴 PROBE: OPEN — new user was created!`);
  console.log(`   User ID: ${data.user.id}`);
  console.log(`   Email: ${data.user.email}`);
  console.log(`   ACTION REQUIRED: Disable "Allow new users to sign up" in Supabase dashboard.`);
} else {
  console.log(`⚠️  PROBE: Unexpected response`);
  console.log(`   data:`, JSON.stringify(data, null, 2));
}
