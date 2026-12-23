/**
 * record-tour-runner.js
 * Records the ForgePipeline onboarding tour at two viewports.
 * Run from the project root: node scripts/record-tour-runner.js
 */
const { chromium } = require('/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/node_modules/playwright');
const path = require('path');
const fs = require('fs');

const PREVIEW_URL = 'https://forgepipeline-v1-lg3qd6pb8-forgepipelineai-6117s-projects.vercel.app';
const DEMO_EMAIL  = 'demo-screenshots@forgepipelineai.com';
const DEMO_PASS   = 'DemoScreenshot2026#QS';
const OUT_DIR     = '/tmp/fp-tour';

fs.mkdirSync(OUT_DIR, { recursive: true });

// Step pause in ms — long enough so each step is clearly visible in the recording
const STEP_PAUSE = 3000;

async function loginAsDemo(page) {
  await page.goto(`${PREVIEW_URL}/portal/login`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('input[type="email"]', { timeout: 10000 });
  await page.fill('input[type="email"]', DEMO_EMAIL);
  await page.fill('input[type="password"]', DEMO_PASS);
  await page.click('button[type="submit"]');
  // Wait for redirect away from /login
  await page.waitForFunction(
    () => !window.location.pathname.includes('/login'),
    { timeout: 20000 }
  );
  console.log('  Logged in →', page.url());
}

async function launchTour(page) {
  // Clear tour state first
  await page.evaluate(() => {
    localStorage.removeItem('fp_tour_seen');
    localStorage.removeItem('fp_tour_active');
    localStorage.removeItem('fp_tour_step');
  });

  // Navigate to dashboard/calls — where tour lives
  await page.goto(`${PREVIEW_URL}/dashboard/calls`, { waitUntil: 'networkidle', timeout: 30000 });
  console.log('  At:', page.url());

  // Wait for page to settle then explicitly start tour via global
  await page.waitForTimeout(2000);

  // Clear tour state before starting
  await page.evaluate(() => {
    localStorage.removeItem('fp_tour_seen');
    localStorage.removeItem('fp_tour_active');
    localStorage.removeItem('fp_tour_step');
    if (typeof window.fpStartTour === 'function') {
      window.fpStartTour();
    }
  });

  // Wait for TourManager React state to update and render popover
  await page.waitForTimeout(2000);

  // Confirm popover is in DOM
  const hasPopover = await page.locator('button').filter({ hasText: /Next →/ }).first().isVisible().catch(() => false);
  console.log('  Popover visible:', hasPopover);
}

async function walkTour(page) {
  let stepNum = 0;
  const MAX_STEPS = 12;

  while (stepNum < MAX_STEPS) {
    // Pause to let viewer see this step clearly
    await page.waitForTimeout(STEP_PAUSE);

    // Find the Next or Finish button using Playwright locator
    const nextLocator = page.locator('button').filter({ hasText: /^(Next →|Finish ✓|Next|Finish)$/ }).first();
    const visible = await nextLocator.isVisible().catch(() => false);
    if (!visible) {
      console.log(`  Tour ended or popover gone after step ${stepNum}`);
      break;
    }

    const btnText = (await nextLocator.textContent() || '').trim();
    console.log(`  Step ${stepNum + 1}: "${btnText}" — clicking`);
    await nextLocator.click();
    stepNum++;

    // Wait for navigation/animation after click
    await page.waitForTimeout(1500);

    // Check if tour ended
    if (/Finish|Done/.test(btnText)) break;
  }
  console.log(`  Tour walked: ${stepNum} steps`);
}

async function recordViewport(browser, label, width, height) {
  console.log(`\n=== Recording ${label.toUpperCase()} (${width}×${height}) ===`);

  const videoDir = path.join(OUT_DIR, `video-${label}`);
  fs.mkdirSync(videoDir, { recursive: true });

  const ctx = await browser.newContext({
    viewport: { width, height },
    recordVideo: { dir: videoDir, size: { width, height } },
  });

  const page = await ctx.newPage();

  try {
    await loginAsDemo(page);
    await launchTour(page);
    await walkTour(page);
    // Extra pause at the end to show the finished state
    await page.waitForTimeout(3000);
  } catch (err) {
    console.error(`  ERROR: ${err.message}`);
  }

  // Close context to flush video
  await ctx.close();

  // Find the generated .webm file and rename it
  const files = fs.readdirSync(videoDir).filter(f => f.endsWith('.webm'));
  if (files.length > 0) {
    const src = path.join(videoDir, files[0]);
    const dest = path.join(OUT_DIR, `${label}.webm`);
    fs.renameSync(src, dest);
    console.log(`  Saved: ${dest}`);
    return dest;
  } else {
    console.log('  No video file found!');
    return null;
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const desktop = await recordViewport(browser, 'desktop', 1280, 800);
    const mobile  = await recordViewport(browser, 'mobile',  375, 812);

    console.log('\n✅ Done');
    if (desktop) console.log('  Desktop:', desktop);
    if (mobile)  console.log('  Mobile: ', mobile);
  } finally {
    await browser.close();
  }
})();
