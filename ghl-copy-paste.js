const { chromium } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');

const CDP_URL = 'http://127.0.0.1:18800';
const GHL_BASE = 'https://app.gohighlevel.com';
const LOC = 'UGYrGVYl23V0VDIwrWe9';
const VE_PAGE_ID = 'gHfgXUAwo9ss0nETHYbM';
const PAGES_DIR = '/Users/trevoradmin/.openclaw/workspace/projects/ghl-pages';
const SS_DIR = '/Users/trevoradmin/.openclaw/workspace/projects/launch-package/screenshots';

const TARGETS = [
  { slug: 'solutions',    file: 'solutions.html',    pageId: 'WFyMdO2yfShaRGUAuKde' },
  { slug: 'how-it-works', file: 'how-it-works.html', pageId: 'Qnl1qx9xOEiR1jCjBhBH' },
  { slug: 'results',      file: 'results.html',      pageId: 'wtCuPzqwKYs5GLKfZiSF' },
  { slug: 'contact',      file: 'contact.html',      pageId: 'HPNhgFmQmpGf6DG43Lsi' },
];

async function getFrame(pg, pageId) {
  await pg.goto(`${GHL_BASE}/location/${LOC}/page-builder/${pageId}?source=website`);
  await pg.waitForTimeout(8000);
  const iEl = await pg.$('iframe[src*="page-builder.leadconnectorhq.com"]');
  const frame = await iEl.contentFrame();
  await pg.waitForTimeout(2000);
  return frame;
}

async function openCodeEditor(pg, frame) {
  // Click the code element in canvas to select it
  const selectResult = await frame.evaluate(() => {
    // Try the render button approach
    const renderBtn = document.querySelector('#hl-builder-render-custom-code-button, [id*="custom-code"]');
    if (renderBtn) {
      // Click near but not exactly on the render button — try clicking the parent
      const parent = renderBtn.closest('[class*="c-element"], [class*="element-wrapper"]');
      if (parent) { parent.click(); return 'parent clicked: ' + parent.className.slice(0,50); }
      renderBtn.parentElement?.click();
      return 'parent-element clicked';
    }
    // Try clicking within the canvas
    const canvas = document.querySelector('.previewer');
    if (canvas) {
      const r = canvas.getBoundingClientRect();
      const el = document.elementFromPoint(r.x + r.width/2, r.y + 50);
      if (el) { el.click(); return 'canvas element: ' + el.id + ' ' + el.className.slice(0,30); }
    }
    return 'nothing found';
  });
  console.log('  Select:', selectResult);
  await pg.waitForTimeout(1500);

  // Check right panel for "Open Code Editor"
  const hasBtn = await frame.evaluate(() =>
    !!([...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor')))
  );
  return hasBtn;
}

async function injectViaEditor(frame, html) {
  await frame.evaluate(() => {
    [...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor'))?.click();
  });
  await new Promise(r => setTimeout(r, 3000));

  return await frame.evaluate(({h}) => {
    const cm = document.querySelector('.CodeMirror');
    if (cm?.CodeMirror) { cm.CodeMirror.setValue(h); return 'CM:' + cm.CodeMirror.getValue().length; }
    const ta = [...document.querySelectorAll('textarea')].find(t => t.offsetHeight > 50);
    if (ta) {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, h);
      ta.dispatchEvent(new Event('input', {bubbles: true}));
      return 'ta:' + ta.offsetHeight;
    }
    return 'none';
  }, { h: html });
}

async function main() {
  fs.mkdirSync(SS_DIR, { recursive: true });
  const browser = await chromium.connectOverCDP(CDP_URL);
  const ctx = browser.contexts()[0];
  const pg = await ctx.newPage();

  // Step 1: Open voice-employee builder to understand what a working page looks like
  console.log('Opening voice-employee builder...');
  const veFrame = await getFrame(pg, VE_PAGE_ID);

  // Find how the code element is structured in VE
  const veInfo = await veFrame.evaluate(() => {
    const codeEl = document.querySelector('[id*="custom-code"], [class*="custom-code"]');
    const allInteractive = [...document.querySelectorAll('[class*="c-element"], [data-type]')];
    return {
      codeElId: codeEl?.id,
      codeElClass: codeEl?.className?.slice(0,60),
      interactiveCount: allInteractive.length,
      interactiveTypes: allInteractive.slice(0,5).map(e => ({type:e.getAttribute('data-type'), class:e.className?.slice(0,40)})),
    };
  });
  console.log('VE page info:', JSON.stringify(veInfo));

  // Try to select and check if code editor opens for voice-employee
  const veHasBtn = await openCodeEditor(pg, veFrame);
  console.log('VE has editor btn:', veHasBtn);

  if (veHasBtn) {
    console.log('✅ VE editor accessible — proceeding to targets');
    for (const target of TARGETS) {
      console.log(`\n--- ${target.slug} ---`);
      const html = fs.readFileSync(`${PAGES_DIR}/${target.file}`, 'utf8');
      const frame = await getFrame(pg, target.pageId);
      const hasBtn = await openCodeEditor(pg, frame);
      console.log('  Has btn:', hasBtn);

      if (hasBtn) {
        const res = await injectViaEditor(frame, html);
        console.log('  Injected:', res);
        if (!res.includes('none')) {
          await frame.evaluate(() => {
            [...document.querySelectorAll('button')].find(b => /^save$/i.test(b.textContent.trim()))?.click();
          });
          await new Promise(r => setTimeout(r, 2000));
          await frame.evaluate(() => {
            [...document.querySelectorAll('button')].find(b => b.textContent.includes('Publish'))?.click();
          });
          await new Promise(r => setTimeout(r, 12000));
          const size = parseInt(execSync(`curl -sL --max-time 15 "https://forgepipelineai.com/${target.slug}" 2>/dev/null | wc -c`).toString().trim());
          console.log(`  Live: ${size}B`);
        }
      } else {
        console.log('  No editor btn — trying Quick Add Code element from scratch...');
        await pg.keyboard.press('Escape');
        await new Promise(r=>setTimeout(r,400));
        // Click QuickAdd
        await frame.evaluate(() => { document.getElementById('hl-menu-item-quickAdd')?.click(); });
        await new Promise(r=>setTimeout(r,1500));
        // Search Code
        await frame.evaluate(() => {
          const i = [...document.querySelectorAll('input')].find(x=>x.placeholder?.toLowerCase().includes('search'));
          if(i){i.value='Code';i.dispatchEvent(new Event('input',{bubbles:true}));}
        });
        await new Promise(r=>setTimeout(r,1000));
        // Force click
        const clicked = await frame.evaluate(() => {
          const el = document.querySelector('p.gui__builder-card--label');
          if(el && el.textContent.trim()==='Code'){
            const card = el.closest('[tabindex]') || el.parentElement;
            card?.click(); el.click(); return 'clicked';
          }
          return 'not found';
        });
        console.log('  QuickAdd click:', clicked);
        await new Promise(r=>setTimeout(r,3000));
        const hasBtn2 = await frame.evaluate(() =>
          !!([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Open Code Editor')))
        );
        if(hasBtn2){
          const res = await injectViaEditor(frame, html);
          console.log('  Injected via QA:', res);
          if(!res.includes('none')){
            await frame.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>/^save$/i.test(b.textContent.trim()))?.click();});
            await new Promise(r=>setTimeout(r,2000));
            await frame.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Publish'))?.click();});
            await new Promise(r=>setTimeout(r,12000));
          }
        }
      }
    }
  } else {
    console.log('VE editor not accessible from this tab');
  }

  await pg.close();
  await browser.close();
}
main().catch(e=>{console.error('FATAL:',e.message);process.exit(1);});
