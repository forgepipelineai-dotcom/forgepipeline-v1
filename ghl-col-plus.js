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

async function injectPage(browser, pageId, html, slug) {
  const ctx = browser.contexts()[0];
  const pg = await ctx.newPage();

  try {
    await pg.goto(`${GHL_BASE}/location/${LOC}/page-builder/${pageId}?source=website`);
    await pg.waitForTimeout(8000);

    const iEl = await pg.$('iframe[src*="page-builder.leadconnectorhq.com"]');
    const frame = await iEl.contentFrame();
    await pg.waitForTimeout(2000);

    // Close any panels
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(300);

    // Step 1: Get current canvas state
    let rowCount = await frame.evaluate(() =>
      document.querySelectorAll('[class*="c-row"], [class*="hl_page-creator--row"]').length
    );
    console.log('  Initial rows:', rowCount);

    // If no rows, click canvas center to add one
    if (rowCount === 0) {
      const canvasInfo = await frame.evaluate(() => {
        const c = document.querySelector('.previewer');
        if(c){const r=c.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+200};}
        return null;
      });
      if (canvasInfo) {
        await pg.mouse.click(canvasInfo.x, canvasInfo.y);
        await pg.waitForTimeout(2000);
        rowCount = await frame.evaluate(() =>
          document.querySelectorAll('[class*="c-row"], [class*="hl_page-creator--row"]').length
        );
        console.log('  After canvas click, rows:', rowCount);
      }
    }

    // Step 2: Find the column's position and hover over it
    const colInfo = await frame.evaluate(() => {
      const col = document.querySelector('[class*="c-column"]');
      if (col) {
        const r = col.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      }
      return null;
    });
    console.log('  Col info:', colInfo);

    if (colInfo) {
      // Hover over the column center using outer page mouse
      const hx = colInfo.x + colInfo.w / 2;
      const hy = colInfo.y + colInfo.h / 2;
      console.log(`  Hovering at (${hx.toFixed(0)}, ${hy.toFixed(0)})`);
      await pg.mouse.move(hx, hy);
      await pg.waitForTimeout(1000);

      // Check for any add element button appearing
      const addBtns = await frame.evaluate(() => {
        const btns = [...document.querySelectorAll('button, [class*="add-element"], [class*="element-add"]')]
          .filter(b => b.offsetHeight > 0)
          .map(b => ({ text: b.textContent.trim().slice(0,20), class: b.className?.slice(0,40), x: b.getBoundingClientRect().x, y: b.getBoundingClientRect().y }));
        return btns;
      });
      console.log('  Add buttons visible:', addBtns.slice(0,5));

      // Try clicking the + inside the column
      const plusInfo = await frame.evaluate(() => {
        const col = document.querySelector('[class*="c-column"]');
        if (!col) return null;
        const colR = col.getBoundingClientRect();
        // Look for SVG + button inside column
        const svgs = [...col.querySelectorAll('svg, button, [class*="plus"], [class*="add"]')]
          .filter(el => el.offsetHeight > 0);
        const plus = svgs[0];
        if (plus) {
          const r = plus.getBoundingClientRect();
          return { x: r.x + r.width/2, y: r.y + r.height/2 };
        }
        // Fallback: click center of column
        return { x: colR.x + colR.width/2, y: colR.y + colR.height/2 };
      });
      console.log('  Plus pos:', plusInfo);

      if (plusInfo) {
        await pg.mouse.click(plusInfo.x, plusInfo.y);
        await pg.waitForTimeout(2000);
      }

      // Step 3: Check what opened — element picker?
      const state = await frame.evaluate(() => ({
        btns: [...document.querySelectorAll('button')].filter(b=>b.offsetHeight>0).map(b=>b.textContent.trim().slice(0,25)).filter(t=>t),
        inputs: [...document.querySelectorAll('input')].filter(i=>i.offsetHeight>0).length,
        hasCodeEditor: !!([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Open Code Editor'))),
        hasQuickAdd: !!document.querySelector('.hl-text-md-medium')
      }));
      console.log('  State after column click:', JSON.stringify(state));

      if (state.hasCodeEditor) {
        // Code editor is available — inject!
        await frame.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Open Code Editor'))?.click();});
        await pg.waitForTimeout(3000);
        const res = await frame.evaluate(({h})=>{
          const cm=document.querySelector('.CodeMirror');
          if(cm?.CodeMirror){cm.CodeMirror.setValue(h);return 'CM:'+cm.CodeMirror.getValue().length;}
          const ta=[...document.querySelectorAll('textarea')].find(t=>t.offsetHeight>50);
          if(ta){Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,h);ta.dispatchEvent(new Event('input',{bubbles:true}));return 'ta:'+ta.offsetHeight;}
          return 'none';
        },{h:html});
        console.log('  Injected:', res);
        if(!res.includes('none')){
          await frame.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>/^save$/i.test(b.textContent.trim()))?.click();});
          await pg.waitForTimeout(2000);
          await frame.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Publish'))?.click();});
          await pg.waitForTimeout(12000);
          const raw=execSync(`curl -sL --max-time 15 "https://forgepipelineai.com/${slug}" 2>/dev/null`).toString();
          const size=raw.length;
          console.log(`  ✅ Live: ${size}B`);
          return size > 100000;
        }
      }

      // Step 4: If element picker opened (Quick Add), search for Code
      if (state.inputs > 0 || state.btns.some(b=>b.includes('Quick')||b.includes('Elements')||b.includes('Code'))) {
        console.log('  Element picker visible, searching Code...');
        await frame.evaluate(()=>{
          const i=[...document.querySelectorAll('input')].find(x=>x.placeholder?.toLowerCase().includes('search'));
          if(i){i.value='Code';i.dispatchEvent(new Event('input',{bubbles:true}));}
        });
        await pg.waitForTimeout(1000);

        // Find Code tile and drag to column
        const tile = await frame.evaluate(()=>{
          const els=[...document.querySelectorAll('*')].filter(el=>{
            const t=el.textContent?.trim();
            const r=el.getBoundingClientRect();
            return t==='Code' && r.w>0 && r.h>0 && r.y>100;
          });
          if(els.length>0){const r=els[0].getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};}
          return null;
        });

        if (tile && colInfo) {
          const tx=tile.x+tile.w/2, ty=tile.y+tile.h/2;
          const dx=colInfo.x+colInfo.w/2, dy=colInfo.y+100;
          await pg.mouse.move(tx,ty);
          await pg.waitForTimeout(300);
          await pg.mouse.down();
          await pg.waitForTimeout(500);
          for(let i=1;i<=25;i++){await pg.mouse.move(tx+(dx-tx)*i/25,ty+(dy-ty)*i/25);await pg.waitForTimeout(40);}
          await pg.waitForTimeout(500);
          await pg.mouse.up();
          await pg.waitForTimeout(3000);
          const hasE=await frame.evaluate(()=>!!([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Open Code Editor'))));
          console.log('  Has editor after drag:', hasE);
        }
      }
    }

    // Screenshot current state
    await pg.screenshot({path:`/tmp/ghl-col-${slug}.png`});
    execSync(`cp /tmp/ghl-col-${slug}.png /Users/trevoradmin/.openclaw/workspace/ghl-col-state.png`);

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
  for(const t of TARGETS.slice(0,1)) {
    console.log(`\n=== ${t.slug} ===`);
    const html = fs.readFileSync(`${PAGES_DIR}/${t.file}`, 'utf8');
    const ok = await injectPage(browser, t.pageId, html, t.slug);
    console.log('Result:', ok);
  }
  await browser.close();
}
main().catch(e=>{console.error('FATAL:',e.message);process.exit(1);});
