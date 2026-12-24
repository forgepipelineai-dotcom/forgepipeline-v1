/**
 * record-tour-local-pw.js
 * Records the onboarding tour against localhost:3000 (staging DB).
 * Three viewports: desktop 1440x900, desktop 1280x720, iPhone 375x812.
 * Output: /tmp/fp-tour-v3/{label}.webm (ffmpeg-fixed duration)
 *
 * Usage: node scripts/record-tour-local-pw.js
 */
'use strict';
const { chromium } = require('/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/node_modules/playwright');
const path  = require('path');
const fs    = require('fs');
const { execSync } = require('child_process');

const BASE_URL   = 'http://localhost:3000';
const DEMO_EMAIL = 'demo-screenshots@forgepipelineai.com';
const DEMO_PASS  = process.env.DEMO_PASS || 'DemoScreenshot2026#QS';
const OUT_DIR    = '/tmp/fp-tour-v3';
const STEP_PAUSE = 3500; // ms — clearly visible per step

fs.mkdirSync(OUT_DIR, { recursive: true });

const VIEWPORTS = [
  { label: 'desktop-1440x900', width: 1440, height: 900  },
  { label: 'desktop-1280x720', width: 1280, height: 720  },
  { label: 'iphone-375x812',   width: 375,  height: 812  },
];

async function loginAsDemo(page) {
  // Try /auth/login first; fall back to /portal/login if redirected
  const resp = await page.goto(`${BASE_URL}/auth/login`, { waitUntil: 'networkidle', timeout: 30000 });
  const loginUrl = page.url();

  await page.waitForSelector('input[type="email"]', { timeout: 10000 });
  await page.fill('input[type="email"]',    DEMO_EMAIL);
  await page.fill('input[type="password"]', DEMO_PASS);
  await page.click('button[type="submit"]');

  await page.waitForFunction(
    () => !window.location.pathname.includes('/login') && !window.location.pathname.includes('/auth'),
    { timeout: 20000 }
  );
  console.log('  Logged in →', page.url());
}

async function runTour(page) {
  // Navigate to calls; tour auto-starts or we trigger it
  await page.goto(`${BASE_URL}/dashboard/calls`, { waitUntil: 'networkidle', timeout: 30000 });

  // Reset tour state
  await page.evaluate(() => {
    localStorage.removeItem('fp_tour_seen');
    localStorage.removeItem('fp_tour_active');
    localStorage.removeItem('fp_tour_step');
  });

  // Reload so the page picks up clean state, then trigger tour
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  await page.evaluate(() => {
    if (typeof window.fpStartTour === 'function') window.fpStartTour();
  });
  await page.waitForTimeout(1200);

  // Confirm popover appeared (tour started)
  const hasPopover = await page.locator('button').filter({ hasText: /Next|Finish/ }).first()
    .isVisible().catch(() => false);
  if (!hasPopover) throw new Error('Tour popover did not appear — check TourManager mount and tourMode state');
  console.log('  Popover confirmed');

  let stepNum = 0;
  while (stepNum < 12) {
    await page.waitForTimeout(STEP_PAUSE);

    const btn = page.locator('button').filter({ hasText: /^(Next →|Finish ✓|Next|Finish)$/ }).first();
    const visible = await btn.isVisible().catch(() => false);
    if (!visible) {
      console.log(`  Popover gone after step ${stepNum} — tour ended naturally`);
      break;
    }

    const btnText = (await btn.textContent() || '').trim();
    const loc     = page.url().replace(BASE_URL, '');
    console.log(`  Step ${stepNum + 1}: "${btnText}" [${loc}]`);

    try {
      await btn.click({ force: true, timeout: 5000 });
    } catch {
      // JS click fallback for off-viewport buttons (mobile last step)
      await btn.evaluate(el => el.click());
    }
    stepNum++;
    await page.waitForTimeout(1500); // navigation settle

    if (/Finish|Done/.test(btnText)) break;
  }

  // Linger on final state so it's visible in the recording
  await page.waitForTimeout(3000);
  return stepNum;
}

async function recordViewport(browser, { label, width, height }) {
  console.log(`\n=== ${label} (${width}×${height}) ===`);

  const videoDir = path.join(OUT_DIR, `raw-${label}`);
  fs.mkdirSync(videoDir, { recursive: true });

  const ctx = await browser.newContext({
    viewport:    { width, height },
    recordVideo: { dir: videoDir, size: { width, height } },
  });
  const page = await ctx.newPage();

  let steps = 0;
  let error = null;
  try {
    await loginAsDemo(page);
    steps = await runTour(page);
    console.log(`  Walked: ${steps} steps`);
  } catch (err) {
    error = err.message;
    console.error('  ERROR:', error);
  }

  await ctx.close(); // flushes video to disk

  // Find the generated webm
  const files = fs.readdirSync(videoDir).filter(f => f.endsWith('.webm'));
  if (!files.length) {
    return { label, success: false, steps, error: error || 'no video written' };
  }

  const src  = path.join(videoDir, files[0]);
  const dest = path.join(OUT_DIR, `${label}.webm`);

  // Fix webm duration metadata with ffmpeg
  try {
    execSync(`ffmpeg -i "${src}" -c copy "${dest}" -y 2>/dev/null`);
    const dur = parseFloat(
      execSync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${dest}" 2>/dev/null`)
        .toString().trim()
    );
    console.log(`  Saved: ${dest}  (${dur.toFixed(1)}s)`);
    return { label, success: !error, steps, duration: dur, path: dest, error };
  } catch {
    fs.renameSync(src, dest);
    console.log(`  Saved (no ffmpeg): ${dest}`);
    return { label, success: !error, steps, path: dest, error };
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const results  = [];

  try {
    for (const vp of VIEWPORTS) {
      results.push(await recordViewport(browser, vp));
    }
  } finally {
    await browser.close();
  }

  console.log('\n=== Summary ===');
  let allOk = true;
  for (const r of results) {
    const dur  = r.duration ? `${r.duration.toFixed(1)}s` : '—';
    const tag  = r.success && !r.error ? 'OK  ' : 'FAIL';
    console.log(`  [${tag}] ${r.label}: ${r.steps} steps, ${dur}${r.error ? '  ERR: ' + r.error : ''}`);
    if (!r.success || r.error) allOk = false;
  }

  fs.writeFileSync(path.join(OUT_DIR, 'results.json'), JSON.stringify(results, null, 2));

  if (!allOk) process.exit(1);
})();
