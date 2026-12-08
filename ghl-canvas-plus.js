const { chromium } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');

const CDP_URL = 'http://127.0.0.1:18800';
const GHL_BASE = 'https://app.gohighlevel.com';
const LOC = 'UGYrGVYl23V0VDIwrWe9';
const PAGES_DIR = '/Users/trevoradmin/.openclaw/workspace/projects/ghl-pages';
const SS_DIR = '/Users/trevoradmin/.openclaw/workspace/projects/launch-package/screenshots';

const TARGETS = [
  { slug: 'solutions',    file: 'solutions.html',    pageId: 'WFyMdO2yfShaRGUAuKde' },
  { slug: 'how-it-works', file: 'how-it-works.html', pageId: 'Qnl1qx9xOEiR1jCjBhBH' },
  { slug: 'results',      file: 'results.html',      pageId: 'wtCuPzqwKYs5GLKfZiSF' },
  { slug: 'contact',      file: 'contact.html',      pageId: 'HPNhgFmQmpGf6DG43Lsi' },
];

async function deploy(browser, pageId, html, slug) {
  const ctx = browser.contexts()[0];
  const pg = await ctx.newPage();

  try {
    await pg.goto(`${GHL_BASE}/location/${LOC}/page-builder/${pageId}?source=website`);
    await pg.waitForTimeout(8000);

    const iEl = await pg.$('iframe[src*="page-builder.leadconnectorhq.com"]');
    const iBox = await pg.locator('iframe[src*="page-builder.leadconnectorhq.com"]').boundingBox();
    const frame = await iEl.contentFrame();
    await pg.waitForTimeout(2000);

    // Close any open panels
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(300);

    // Find the canvas area (the big empty white area where content goes)
    // The canvas is to the RIGHT of the sidebar. Sidebar is ~455px wide.
    // The `+` button should be at center of the white area.
    const canvasInfo = await frame.evaluate(() => {
      // The canvas is the PREVIEWER div — this is the actual editing canvas
      const previewer = document.querySelector('.previewer');
      if (previewer) {
        const r = previewer.getBoundingClientRect();
        // Find the + button inside the previewer
        const plus = previewer.querySelector('button, [class*="add"], svg');
        const pr = plus?.getBoundingClientRect();
        return {
          preview: { x: r.x, y: r.y, w: r.width, h: r.height },
          plusBtn: pr ? { x: pr.x, y: pr.y, w: pr.width, h: pr.height } : null,
          // Also check for any SVG path with "+" or M10,0 pattern
        };
      }
      return null;
    });
    console.log('  Canvas:', JSON.stringify(canvasInfo));

    // Click in the center of the canvas to trigger add-element dialog
    if (canvasInfo?.preview && iBox) {
      const cx = iBox.x + canvasInfo.preview.x + canvasInfo.preview.w / 2;
      const cy = iBox.y + canvasInfo.preview.y + 200;  // 200px from top of canvas
      console.log(`  Clicking canvas at page (${cx.toFixed(0)}, ${cy.toFixed(0)})`);
      await pg.mouse.click(cx, cy);
      await pg.waitForTimeout(2000);
    }

    // Take a screenshot to see what happened
    await pg.screenshot({ path: `/tmp/ghl-after-canvas-click-${slug}.png` });
    execSync(`cp /tmp/ghl-after-canvas-click-${slug}.png /Users/trevoradmin/.openclaw/workspace/ghl-canvas-click.png`);

    // Check what appeared in the canvas
    const afterClick = await frame.evaluate(() => {
      const rows = [...document.querySelectorAll('[class*="c-row"], [class*="hl_page-creator--row"]')];
      const cols = [...document.querySelectorAll('[class*="c-column"]')];
      const elements = [...document.querySelectorAll('[class*="c-element"]')];
      const addSection = [...document.querySelectorAll('[class*="add-section"], [class*="add-row"]')];
      const buttons = [...document.querySelectorAll('button')].filter(b => b.offsetHeight > 0);
      return {
        rows: rows.length,
        cols: cols.length,
        elements: elements.length,
        addSection: addSection.length,
        btns: buttons.map(b => b.textContent.trim().slice(0,20)).filter(t=>t).slice(0,8)
      };
    });
    console.log('  After click:', JSON.stringify(afterClick));

    // Look for "Open Code Editor" 
    const hasCodeEditor = afterClick.btns.some(b => b.includes('Open Code'));
    if (hasCodeEditor) {
      console.log('  Code editor available!');
      await frame.evaluate(() => {
        [...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor'))?.click();
      });
      await pg.waitForTimeout(3000);
      const res = await frame.evaluate(({h}) => {
        const cm = document.querySelector('.CodeMirror');
        if(cm?.CodeMirror){cm.CodeMirror.setValue(h);return 'CM:'+cm.CodeMirror.getValue().length;}
        const ta=[...document.querySelectorAll('textarea')].find(t=>t.offsetHeight>50);
        if(ta){Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,h);ta.dispatchEvent(new Event('input',{bubbles:true}));return 'ta:'+ta.offsetHeight;}
        return 'none';
      }, { h: html });
      console.log('  Injected:', res);
      if(!res.includes('none')){
        await frame.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>/^save$/i.test(b.textContent.trim()))?.click();});
        await pg.waitForTimeout(2000);
        await frame.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Publish'))?.click();});
        await pg.waitForTimeout(12000);
        const raw = execSync(`curl -sL --max-time 15 "https://forgepipelineai.com/${slug}" 2>/dev/null`).toString();
        console.log(`  Live: ${raw.length}B | fp:${raw.includes('FF6B1F') || raw.includes('section-tag')}`);
        return raw.length > 100000;
      }
    }

    // APPROACH 2: Try using Quick Add then outer mouse to click the Code tile
    console.log('  Trying Quick Add with outer mouse drag...');
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(300);

    // Open Quick Add
    await frame.evaluate(() => { document.getElementById('hl-menu-item-quickAdd')?.click(); });
    await pg.waitForTimeout(1500);

    // Search for Code
    await frame.evaluate(() => {
      const i = [...document.querySelectorAll('input')].find(x => x.placeholder?.toLowerCase().includes('search'));
      if(i){i.value='Code';i.dispatchEvent(new Event('input',{bubbles:true}));}
    });
    await pg.waitForTimeout(1000);

    // Find code tile via snapshot approach
    const tilePos = await frame.evaluate(() => {
      // Get ALL elements with text "Code" and any size
      const all = [...document.querySelectorAll('*')].filter(el => {
        const t = el.textContent?.trim();
        const r = el.getBoundingClientRect();
        return t === 'Code' && r.width > 0 && r.height > 0 && r.y > 100;
      });
      return all.map(el => {
        const r = el.getBoundingClientRect();
        return { tag: el.tagName, class: el.className?.slice(0,40), x:r.x,y:r.y,w:r.width,h:r.height };
      });
    });
    console.log('  Code tiles found:', JSON.stringify(tilePos));

    if (tilePos.length > 0 && iBox && canvasInfo?.preview) {
      for (const tile of tilePos) {
        if (tile.w === 0 || tile.h === 0) continue;
        const tx = iBox.x + tile.x + tile.w/2;
        const ty = iBox.y + tile.y + tile.h/2;
        const dx = iBox.x + canvasInfo.preview.x + canvasInfo.preview.w/2;
        const dy = iBox.y + canvasInfo.preview.y + 300;

        console.log(`  Drag (${tx.toFixed(0)},${ty.toFixed(0)}) → (${dx.toFixed(0)},${dy.toFixed(0)})`);
        await pg.mouse.move(tx, ty);
        await pg.waitForTimeout(300);
        await pg.mouse.down();
        await pg.waitForTimeout(500);
        for(let i=1;i<=25;i++){
          await pg.mouse.move(tx+(dx-tx)*i/25, ty+(dy-ty)*i/25);
          await pg.waitForTimeout(40);
        }
        await pg.waitForTimeout(500);
        await pg.mouse.up();
        await pg.waitForTimeout(3000);

        const hasBtn = await frame.evaluate(() =>
          !!([...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor')))
        );
        console.log('  Has editor after drag:', hasBtn);
        if (hasBtn) break;
      }
    }

    return false;
  } catch(e) {
    console.log('  Error:', e.message.slice(0,80));
    return false;
  } finally {
    await pg.close();
  }
}

async function main() {
  fs.mkdirSync(SS_DIR, {recursive:true});
  const browser = await chromium.connectOverCDP(CDP_URL);
  for(const t of TARGETS.slice(0,1)) {  // test with solutions first
    console.log(`\n=== ${t.slug} ===`);
    const html = fs.readFileSync(`${PAGES_DIR}/${t.file}`, 'utf8');
    const ok = await deploy(browser, t.pageId, html, t.slug);
    console.log('Result:', ok);
  }
  await browser.close();
}
main().catch(e=>{console.error('FATAL:',e.message);process.exit(1);});
