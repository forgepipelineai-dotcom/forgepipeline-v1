/**
 * Side-by-side screenshots: spec HTML vs built login page
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'fs';
import path from 'path';
const OUT = '/tmp/compare-shots';
mkdirSync(OUT, { recursive: true });
mkdirSync('/tmp/portal-shots', { recursive: true });
const BASE = 'http://localhost:3033';
const SPEC = readFileSync('/tmp/spec/ForgePipeline-Login-V3.2---daccfd32-6226-4dc9-b52b-934009a907d1.html', 'utf8');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors: string[] = [];

  for (const [label, vp] of [
    ['desktop-1280', { width: 1280, height: 900 }],
    ['mobile-390', { width: 390, height: 844 }],
  ] as [string, { width: number; height: number }][]) {
    // 1 — Spec HTML
    const ctxSpec = await browser.newContext({ viewport: vp });
    const pgSpec = await ctxSpec.newPage();
    await pgSpec.setContent(SPEC, { waitUntil: 'networkidle' });
    await pgSpec.waitForTimeout(1200);
    const specFile = `${OUT}/spec-${label}.png`;
    await pgSpec.screenshot({ path: specFile, fullPage: true });
    console.log(`📸 spec  ${label} → ${specFile}`);
    await ctxSpec.close();

    // 2 — Built login
    const ctxBuilt = await browser.newContext({ viewport: vp });
    const pgBuilt = await ctxBuilt.newPage();
    const pageErrors: string[] = [];
    pgBuilt.on('console', m => { if (m.type() === 'error') pageErrors.push(m.text()); });
    pgBuilt.on('pageerror', e => pageErrors.push(e.message));
    await pgBuilt.goto(`${BASE}/portal/login`, { waitUntil: 'networkidle', timeout: 15000 });
    await pgBuilt.waitForTimeout(1200);
    const builtFile = `${OUT}/built-${label}.png`;
    // Also save to portal-shots for Drive upload
    await pgBuilt.screenshot({ path: builtFile, fullPage: true });
    await pgBuilt.screenshot({ path: `/tmp/portal-shots/login-built-${label}.png`, fullPage: true });
    console.log(`📸 built ${label} → ${builtFile}`);
    if (pageErrors.length) {
      console.log(`  ⚠️ ${pageErrors.length} console errors`);
      errors.push(...pageErrors.map(e => `${label}: ${e}`));
    } else {
      console.log(`  ✅ Zero console errors`);
    }
    await ctxBuilt.close();
  }

  await browser.close();
  const total = errors.length;
  console.log(`\n${'━'.repeat(50)}`);
  console.log(`Console errors: ${total === 0 ? '✅ ZERO' : '❌ ' + total}`);
  if (total > 0) errors.forEach(e => console.log('  ' + e));
  process.exit(total > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
