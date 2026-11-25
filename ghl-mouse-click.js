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

async function processPage(browser, targetPageId, html, slug) {
  const ctx = browser.contexts()[0];
  const pg = await ctx.newPage();
  try {
    await pg.goto(`${GHL_BASE}/location/${LOC}/page-builder/${targetPageId}?source=website`);
    await pg.waitForTimeout(8000);

    // Get iframe position in the outer page
    const iframeBox = await pg.locator('iframe[src*="page-builder.leadconnectorhq.com"]').boundingBox();
    console.log(`  Iframe at: x=${iframeBox?.x} y=${iframeBox?.y} w=${iframeBox?.width} h=${iframeBox?.height}`);

    const iEl = await pg.$('iframe[src*="page-builder.leadconnectorhq.com"]');
    const frame = await iEl.contentFrame();
    await pg.waitForTimeout(2000);

    // Escape any panels
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(400);

    // Get the position of the code element within the iframe
    const codeElInfo = await frame.evaluate(() => {
      const el = document.querySelector('#hl-builder-render-custom-code-button, [id*="custom-code"]');
      if (el) {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, id: el.id };
      }
      // Find any canvas element
      const canvas = document.querySelector('.previewer');
      if (canvas) {
        const r = canvas.getBoundingClientRect();
        return { x: r.x + r.width/2, y: r.y + 50, w: 1, h: 1, id: 'canvas-center' };
      }
      return null;
    });
    console.log('  Code el in iframe:', codeElInfo);

    if (codeElInfo && iframeBox) {
      // Click using OUTER PAGE mouse — adds iframe offset to get page-level coordinates
      const pageX = iframeBox.x + codeElInfo.x + codeElInfo.w / 2;
      const pageY = iframeBox.y + codeElInfo.y + codeElInfo.h / 2;
      console.log(`  Clicking at page coords (${pageX}, ${pageY})`);

      await pg.mouse.click(pageX, pageY);
      await pg.waitForTimeout(2000);

      // Check right panel
      const hasBtn = await frame.evaluate(() =>
        !!([...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor')))
      );
      console.log('  Has editor btn after mouse click:', hasBtn);

      if (hasBtn) {
        await frame.evaluate(() => {
          [...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor'))?.click();
        });
        await pg.waitForTimeout(3000);

        const res = await frame.evaluate(({h}) => {
          const cm = document.querySelector('.CodeMirror');
          if (cm?.CodeMirror) { cm.CodeMirror.setValue(h); return 'CM:' + cm.CodeMirror.getValue().length; }
          const ta = [...document.querySelectorAll('textarea')].find(t => t.offsetHeight > 50);
          if (ta) {
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, h);
            ta.dispatchEvent(new Event('input', {bubbles:true}));
            return 'ta:' + ta.offsetHeight;
          }
          return 'none';
        }, { h: html });
        console.log('  Injected:', res);

        if (!res.includes('none')) {
          await frame.evaluate(() => {
            [...document.querySelectorAll('button')].find(b => /^save$/i.test(b.textContent.trim()))?.click();
          });
          await pg.waitForTimeout(2000);
          await frame.evaluate(() => {
            [...document.querySelectorAll('button')].find(b => b.textContent.includes('Publish'))?.click();
          });
          await pg.waitForTimeout(12000);

          // Verify
          const raw = execSync(`curl -sL --max-time 15 "https://forgepipelineai.com/${slug}" 2>/dev/null`).toString();
          console.log(`  Live: ${raw.length}B | fp:${raw.includes('FF6B1F') || raw.includes('section-tag')}`);
          return raw.length > 100000;
        }
      }

      // If mouse click didn't work, try adding a new Code element
      console.log('  Trying to add new Code element...');
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(400);
      // Open Quick Add via ID
      await frame.evaluate(() => { document.getElementById('hl-menu-item-quickAdd')?.click(); });
      await pg.waitForTimeout(1500);
      // Search
      await frame.evaluate(() => {
        const i = [...document.querySelectorAll('input')].find(x => x.placeholder?.toLowerCase().includes('search'));
        if(i) { i.value='Code'; i.dispatchEvent(new Event('input',{bubbles:true})); }
      });
      await pg.waitForTimeout(1000);

      // Get Code tile position and click with outer mouse
      const tileInfo = await frame.evaluate(() => {
        const el = document.querySelector('p.gui__builder-card--label');
        if (el && el.textContent.trim()==='Code') {
          const card = el.closest('[class*="card"]') || el.parentElement?.parentElement;
          if (card) {
            const r = card.getBoundingClientRect();
            return { x: r.x, y: r.y, w: r.width, h: r.height };
          }
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }
        return null;
      });
      console.log('  Code tile:', tileInfo);

      if (tileInfo && iframeBox) {
        const tx = iframeBox.x + tileInfo.x + tileInfo.w/2;
        const ty = iframeBox.y + tileInfo.y + tileInfo.h/2;
        console.log(`  Clicking tile at (${tx}, ${ty})`);

        // Do a drag from tile to canvas center
        const canvasInfo = await frame.evaluate(() => {
          const c = document.querySelector('.previewer');
          if(c){const r=c.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+100};}
          return {x:600,y:400};
        });
        const cx = iframeBox.x + canvasInfo.x;
        const cy = iframeBox.y + canvasInfo.y;

        await pg.mouse.move(tx, ty);
        await pg.waitForTimeout(300);
        await pg.mouse.down();
        await pg.waitForTimeout(500);
        for(let i=1;i<=30;i++){
          await pg.mouse.move(tx+(cx-tx)*i/30, ty+(cy-ty)*i/30);
          await pg.waitForTimeout(30);
        }
        await pg.waitForTimeout(500);
        await pg.mouse.up();
        await pg.waitForTimeout(3000);

        const hasBtn2 = await frame.evaluate(() =>
          !!([...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor')))
        );
        console.log('  Has editor after drag:', hasBtn2);

        if (hasBtn2) {
          await frame.evaluate(() => {
            [...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor'))?.click();
          });
          await pg.waitForTimeout(3000);
          const res2 = await frame.evaluate(({h}) => {
            const cm = document.querySelector('.CodeMirror');
            if(cm?.CodeMirror){cm.CodeMirror.setValue(h);return 'CM:'+cm.CodeMirror.getValue().length;}
            const ta=[...document.querySelectorAll('textarea')].find(t=>t.offsetHeight>50);
            if(ta){Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,h);ta.dispatchEvent(new Event('input',{bubbles:true}));return 'ta:'+ta.offsetHeight;}
            return 'none';
          }, { h: html });
          console.log('  Injected via drag:', res2);
          if(!res2.includes('none')){
            await frame.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>/^save$/i.test(b.textContent.trim()))?.click();});
            await pg.waitForTimeout(2000);
            await frame.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Publish'))?.click();});
            await pg.waitForTimeout(12000);
            const raw=execSync(`curl -sL --max-time 15 "https://forgepipelineai.com/${slug}" 2>/dev/null`).toString();
            console.log(`  Live: ${raw.length}B`);
            return raw.length > 100000;
          }
        }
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

  for (const t of TARGETS) {
    console.log(`\n=== ${t.slug} ===`);
    const html = fs.readFileSync(`${PAGES_DIR}/${t.file}`, 'utf8');
    await processPage(browser, t.pageId, html, t.slug);
  }

  await browser.close();
  console.log('Done');
}
main().catch(e=>{console.error('FATAL:',e.message);process.exit(1);});
