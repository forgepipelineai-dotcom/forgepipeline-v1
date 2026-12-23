/**
 * record-tour.ts
 * Records the ForgePipeline onboarding tour at two viewports:
 *   - Desktop 1280×800
 *   - Mobile 375×812 (iPhone-equivalent)
 *
 * Output: /tmp/fp-tour/desktop.webm, /tmp/fp-tour/mobile.webm
 *
 * Usage:
 *   cd projects/forgepipelineai
 *   npx ts-node --project tsconfig.json scripts/record-tour.ts
 *
 * Env required (exported before running):
 *   PREVIEW_URL   – the Vercel preview deployment URL (no trailing slash)
 *   BYPASS_SECRET – VERCEL_AUTOMATION_BYPASS_SECRET value
 *   DEMO_EMAIL    – staging demo user email
 *   DEMO_PASS     – staging demo user password
 */

import { chromium, Browser, BrowserContext, Page } from 'playwright';
import * as path from 'path';
import * as fs from 'fs';

const PREVIEW_URL  = process.env.PREVIEW_URL  || 'https://forgepipeline-v1-i0tolqerb-forgepipelineai-6117s-projects.vercel.app';
const BYPASS       = process.env.BYPASS_SECRET || 'a496ab03919999f41df0b817ea5993914a3d40ff97931f1072afba73a9bb1763';
const DEMO_EMAIL   = process.env.DEMO_EMAIL    || 'demo-screenshots@forgepipelineai.com';
const DEMO_PASS    = process.env.DEMO_PASS     || 'DemoScreenshot2026#QS';

const OUT_DIR = '/tmp/fp-tour';
fs.mkdirSync(OUT_DIR, { recursive: true });

// How long to pause between driver.js "Next" clicks (ms) — enough to show the step
const STEP_PAUSE = 2500;

async function bypassVercelSSO(page: Page): Promise<void> {
  // Vercel bypass: visit /?x-vercel-set-bypass-cookie=samesitenone;secure with the header
  const bypassUrl = `${PREVIEW_URL}/?x-vercel-set-bypass-cookie=samesitenone;secure`;
  await page.setExtraHTTPHeaders({ 'x-vercel-protection-bypass': BYPASS });
  await page.goto(bypassUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  // Cookie is now set; header persists for the context
}

async function loginAsDemo(page: Page): Promise<void> {
  await page.goto(`${PREVIEW_URL}/auth/login`, { waitUntil: 'networkidle', timeout: 30_000 });

  // Fill email + password
  await page.fill('input[type="email"], input[name="email"]', DEMO_EMAIL);
  await page.fill('input[type="password"], input[name="password"]', DEMO_PASS);
  await page.click('button[type="submit"]');

  // Wait for redirect to dashboard
  await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
  console.log('Logged in — on dashboard');
}

async function walkTour(page: Page): Promise<void> {
  // Clear tour-seen flag so the tour auto-starts
  await page.evaluate(() => localStorage.removeItem('fp_tour_seen'));

  // Reload to trigger auto-start
  await page.reload({ waitUntil: 'networkidle' });

  // Wait for Driver.js popover to appear
  await page.waitForSelector('.driver-popover', { timeout: 15_000 });
  console.log('Tour started — stepping through…');

  let stepCount = 0;
  const MAX_STEPS = 15; // safety cap

  while (stepCount < MAX_STEPS) {
    await page.waitForTimeout(STEP_PAUSE);

    // Try "Next" button first; if on last step try "Done" / "Finish"
    const nextBtn = page.locator('.driver-popover-next-btn, .driver-popover button:text("Next"), .driver-popover button:text("Done"), .driver-popover button:text("Finish")').first();
    const isVisible = await nextBtn.isVisible().catch(() => false);

    if (!isVisible) break; // tour ended or popover gone

    const btnText = await nextBtn.textContent();
    console.log(`  Step ${stepCount + 1}: clicking "${btnText?.trim()}"`);
    await nextBtn.click();
    stepCount++;

    // If it was a done/finish button the popover disappears
    const popoverGone = await page.locator('.driver-popover').isVisible().then(v => !v).catch(() => true);
    if (popoverGone) break;
  }

  console.log(`Tour complete after ${stepCount} steps`);
}

async function recordViewport(
  browser: Browser,
  label: string,
  width: number,
  height: number,
): Promise<string> {
  const videoPath = path.join(OUT_DIR, `${label}.webm`);

  const ctx: BrowserContext = await browser.newContext({
    viewport: { width, height },
    recordVideo: {
      dir: OUT_DIR,
      size: { width, height },
    },
    // Keep extra headers for bypass
    extraHTTPHeaders: { 'x-vercel-protection-bypass': BYPASS },
  });

  const page = await ctx.newPage();

  try {
    await bypassVercelSSO(page);
    await loginAsDemo(page);
    await walkTour(page);
    // Linger so recording captures the final state
    await page.waitForTimeout(2000);
  } finally {
    await ctx.close(); // triggers video save
  }

  // Playwright saves videos with auto-generated names; find and rename
  const files = fs.readdirSync(OUT_DIR).filter(f => f.endsWith('.webm') && !f.startsWith('desktop') && !f.startsWith('mobile'));
  for (const f of files) {
    const src = path.join(OUT_DIR, f);
    fs.renameSync(src, videoPath);
    break;
  }

  console.log(`Saved: ${videoPath}`);
  return videoPath;
}

(async () => {
  const browser = await chromium.launch({ headless: true });

  try {
    console.log('\n=== Recording DESKTOP (1280×800) ===');
    await recordViewport(browser, 'desktop', 1280, 800);

    console.log('\n=== Recording MOBILE (375×812) ===');
    await recordViewport(browser, 'mobile', 375, 812);
  } finally {
    await browser.close();
  }

  console.log('\n✅ Both recordings saved to', OUT_DIR);
})();
