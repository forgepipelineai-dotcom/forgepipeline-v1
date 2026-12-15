/**
 * Portal screenshot + console error capture
 * Usage: npx tsx scripts/portal-screenshots.ts
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'fs';
import path from 'path';

const BASE = 'http://localhost:3033';
const OUT = '/tmp/portal-shots';

async function main() {
  const { mkdirSync } = await import('fs');
  mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const errors: string[] = [];

  async function shot(label: string, url: string, viewport: { width: number; height: number }) {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    const pageErrors: string[] = [];

    page.on('pageerror', e => pageErrors.push(`[pageerror] ${e.message}`));
    page.on('console', msg => {
      if (msg.type() === 'error') pageErrors.push(`[console.error] ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });
    await page.waitForTimeout(1500); // let React hydrate

    const file = path.join(OUT, `${label}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(`📸 ${label} → ${file} (${viewport.width}x${viewport.height})`);

    if (pageErrors.length > 0) {
      console.log(`  ⚠️  Console errors:`);
      pageErrors.forEach(e => console.log(`    ${e}`));
      errors.push(...pageErrors.map(e => `${label}: ${e}`));
    } else {
      console.log(`  ✅ Zero console errors`);
    }

    await ctx.close();
    return { label, errors: pageErrors };
  }

  const results = [];

  // Desktop
  results.push(await shot('01-login-desktop-1280', `${BASE}/portal/login`, { width: 1280, height: 900 }));
  results.push(await shot('02-portal-home-desktop-1280', `${BASE}/portal`, { width: 1280, height: 900 }));

  // Mobile (iPhone 14)
  results.push(await shot('03-login-mobile-390', `${BASE}/portal/login`, { width: 390, height: 844 }));
  results.push(await shot('04-portal-home-mobile-390', `${BASE}/portal`, { width: 390, height: 844 }));

  // Second pass (desktop again, different scroll)
  results.push(await shot('05-login-desktop-1280-pass2', `${BASE}/portal/login`, { width: 1280, height: 900 }));
  results.push(await shot('06-portal-home-mobile-360-pass2', `${BASE}/portal`, { width: 360, height: 780 }));

  await browser.close();

  const totalErrors = errors.length;
  console.log(`\n${'━'.repeat(50)}`);
  console.log(`Screenshots: ${results.length} captured to ${OUT}`);
  console.log(`Console errors: ${totalErrors === 0 ? '✅ ZERO' : '❌ ' + totalErrors}`);
  if (totalErrors > 0) {
    errors.forEach(e => console.log(`  ${e}`));
  }

  // Write summary JSON
  writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ results, totalErrors, ts: new Date().toISOString() }, null, 2));
  process.exit(totalErrors > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
