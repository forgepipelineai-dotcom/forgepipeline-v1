// Clone voice-employee page 4 times, update HTML in each, publish
const { chromium } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');

const CDP_URL = 'http://127.0.0.1:18800';
const GHL_BASE = 'https://app.gohighlevel.com';
const LOC = 'UGYrGVYl23V0VDIwrWe9';
const SITE = 'wvAYQalMuBA6As7WZUJ6';
const VE_PAGE_ID = 'gHfgXUAwo9ss0nETHYbM'; // voice-employee (has working Code element)
const PAGES_DIR = '/Users/trevoradmin/.openclaw/workspace/projects/ghl-pages';

const SS_DIR = '/Users/trevoradmin/.openclaw/workspace/projects/launch-package/screenshots';
const PAGES = [
  { slug: 'solutions',    file: 'solutions.html',    pageId: 'WFyMdO2yfShaRGUAuKde', name: 'Solutions' },
  { slug: 'how-it-works', file: 'how-it-works.html', pageId: 'Qnl1qx9xOEiR1jCjBhBH', name: 'How It Works' },
  { slug: 'results',      file: 'results.html',      pageId: 'wtCuPzqwKYs5GLKfZiSF',  name: 'Results' },
  { slug: 'contact',      file: 'contact.html',      pageId: 'HPNhgFmQmpGf6DG43Lsi',  name: 'Contact' },
];

async function openBuilder(outerPage, pageId) {
  await outerPage.goto(`${GHL_BASE}/location/${LOC}/page-builder/${pageId}?source=website`);
  await outerPage.waitForTimeout(8000);
  const iEl = await outerPage.$('iframe[src*="page-builder.leadconnectorhq.com"]');
  if (!iEl) throw new Error('No iframe');
  const frame = await iEl.contentFrame();
  await outerPage.waitForTimeout(2000);
  return frame;
}

async function replaceCodeInBuilder(outerPage, frame, html) {
  // First: click on the existing code element in the canvas
  const codeClicked = await frame.evaluate(() => {
    // Find the custom code element in the canvas (not the sidebar)
    const codeEl = document.querySelector('[id*="custom-code"], [class*="custom-code"]');
    if (codeEl) {
      codeEl.click();
      return 'clicked: ' + codeEl.id;
    }
    // Try clicking in the center of the preview area
    const preview = document.querySelector('.previewer, [class*="preview-container"]');
    if (preview) {
      const r = preview.getBoundingClientRect();
      const clickable = document.elementFromPoint(r.x + r.width/2, r.y + 100);
      if (clickable) { clickable.click(); return 'clicked canvas element: ' + clickable.tagName; }
    }
    return 'not found';
  });
  console.log('  Code click:', codeClicked);
  await outerPage.waitForTimeout(1500);

  // Check for Open Code Editor button
  const hasBtn = await frame.evaluate(() =>
    !!([...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor')))
  );
  console.log('  Has editor btn:', hasBtn);

  if (hasBtn) {
    await frame.evaluate(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor'))?.click();
    });
    await outerPage.waitForTimeout(3000);

    const injected = await frame.evaluate(({h}) => {
      const cm = document.querySelector('.CodeMirror');
      if (cm?.CodeMirror) { cm.CodeMirror.setValue(h); return 'CM:' + cm.CodeMirror.getValue().length; }
      const ta = [...document.querySelectorAll('textarea')].find(t => t.offsetHeight > 50);
      if (ta) {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, h);
        ta.dispatchEvent(new Event('input', {bubbles: true}));
        return 'ta:' + ta.offsetHeight;
      }
      return 'no editor';
    }, { h: html });
    console.log('  Injected:', injected);

    if (!injected.includes('no editor')) {
      await frame.evaluate(() => {
        [...document.querySelectorAll('button')].find(b => /^save$/i.test(b.textContent.trim()))?.click();
      });
      await outerPage.waitForTimeout(2000);
      await frame.evaluate(() => {
        [...document.querySelectorAll('button')].find(b => b.textContent.includes('Publish'))?.click();
      });
      await outerPage.waitForTimeout(12000);
      return true;
    }
  }
  return false;
}

async function verify(slug) {
  const url = `https://forgepipelineai.com/${slug}`;
  const raw = execSync(`curl -sL --max-time 15 "${url}" 2>/dev/null`).toString();
  const size = raw.length;
  const isReal = size !== 85618 && size !== 85809 && size > 100000;
  const title = raw.match(/<title>([^<]*)<\/title>/)?.[1] || 'none';
  const hasFP = raw.includes('FF6B1F') || raw.includes('ForgePipeline') || raw.includes('section-tag');
  return { url, size, isReal, title: title.slice(0, 60), hasFP };
}

async function screenshots(browser, slug, url) {
  const ctx = browser.contexts()[0];
  const pg = await ctx.newPage();
  try {
    for (const [name, vp] of [['desktop', {width:1440,height:900}], ['tablet', {width:768,height:1024}], ['mobile', {width:375,height:812}]]) {
      await pg.setViewportSize(vp);
      await pg.goto(url, {waitUntil:'domcontentloaded', timeout:20000});
      await pg.waitForTimeout(2500);
      await pg.screenshot({path:`${SS_DIR}/${slug}-${name}.png`, fullPage: false});
      console.log(`  📸 ${slug}-${name}.png`);
    }
  } catch(e) { console.log('  Screenshot err:', e.message.slice(0,50)); }
  finally { await pg.close(); }
}

async function main() {
  fs.mkdirSync(SS_DIR, { recursive: true });
  const browser = await chromium.connectOverCDP(CDP_URL);
  const ctx = browser.contexts()[0];
  const outerPage = await ctx.newPage();

  for (const p of PAGES) {
    console.log(`\n=== ${p.name} (${p.pageId}) ===`);
    const html = fs.readFileSync(`${PAGES_DIR}/${p.file}`, 'utf8');

    // Open this page's builder
    let frame;
    try {
      frame = await openBuilder(outerPage, p.pageId);
    } catch(e) {
      console.log('  Builder open failed:', e.message);
      continue;
    }

    // Try to replace the code element content
    const ok = await replaceCodeInBuilder(outerPage, frame, html);
    console.log('  Replace result:', ok);

    // Wait and verify
    await new Promise(r => setTimeout(r, 5000));
    const v = await verify(p.slug);
    console.log(`  Live: ${v.size}B | real:${v.isReal} | fp:${v.hasFP} | "${v.title}"`);

    if (v.isReal && v.size > 100000) {
      await screenshots(browser, p.slug, v.url);
    }
  }

  await outerPage.close();
  await browser.close();
  console.log('\nDone.');
}
main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
