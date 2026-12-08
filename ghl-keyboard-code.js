const { chromium } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');

const CDP_URL = 'http://127.0.0.1:18800';
const GHL_BASE = 'https://app.gohighlevel.com';
const LOC = 'UGYrGVYl23V0VDIwrWe9';
const PAGES_DIR = '/Users/trevoradmin/.openclaw/workspace/projects/ghl-pages';
const SS_DIR = '/Users/trevoradmin/.openclaw/workspace/projects/launch-package/screenshots';

const ALL_TARGETS = [
  { slug: 'solutions',    file: 'solutions.html',    pageId: 'WFyMdO2yfShaRGUAuKde' },
  { slug: 'how-it-works', file: 'how-it-works.html', pageId: 'Qnl1qx9xOEiR1jCjBhBH' },
  { slug: 'results',      file: 'results.html',      pageId: 'wtCuPzqwKYs5GLKfZiSF' },
  { slug: 'contact',      file: 'contact.html',      pageId: 'HPNhgFmQmpGf6DG43Lsi' },
];

async function deployPage(browser, pageId, html, slug) {
  const ctx = browser.contexts()[0];
  const pg = await ctx.newPage();

  try {
    await pg.goto(`${GHL_BASE}/location/${LOC}/page-builder/${pageId}?source=website`);
    await pg.waitForTimeout(8000);

    const iEl = await pg.$('iframe[src*="page-builder.leadconnectorhq.com"]');
    const frame = await iEl.contentFrame();
    await pg.waitForTimeout(2000);

    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(400);

    // Step 1: Add a row by clicking canvas center
    const canvasCenter = await frame.evaluate(() => {
      const c = document.querySelector('.previewer');
      if(c){const r=c.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+200};}
      return null;
    });
    if (canvasCenter) {
      await pg.mouse.click(canvasCenter.x, canvasCenter.y);
      await pg.waitForTimeout(2000);
    }

    // Step 2: Click column center to trigger element picker
    const col = await frame.evaluate(() => {
      const c = document.querySelector('[class*="c-column"]');
      if(c){const r=c.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};}
      return null;
    });
    if (col) {
      console.log(`  Clicking col at (${col.x.toFixed(0)}, ${col.y.toFixed(0)})`);
      await pg.mouse.click(col.x, col.y);
      await pg.waitForTimeout(1500);
    }

    // Step 3: Find the search input in the Quick Add panel (use outer page mouse to focus it)
    const searchPos = await frame.evaluate(() => {
      const inputs = [...document.querySelectorAll('input')].filter(i => i.offsetHeight > 0 && i.placeholder?.toLowerCase().includes('search'));
      if (inputs.length > 0) {
        const r = inputs[0].getBoundingClientRect();
        return { x: r.x + r.width/2, y: r.y + r.height/2 };
      }
      return null;
    });
    console.log('  Search input pos:', searchPos);

    if (searchPos) {
      // Click the search box using outer page mouse (triggers proper focus)
      await pg.mouse.click(searchPos.x, searchPos.y);
      await pg.waitForTimeout(500);

      // Type "Code" using keyboard (triggers Vue reactivity)
      await pg.keyboard.type('Code', { delay: 100 });
      await pg.waitForTimeout(1500);

      // Check tiles after keyboard typing
      const tiles = await frame.evaluate(() => {
        const all = [...document.querySelectorAll('*')].filter(el => {
          const t = el.childElementCount <= 2 && el.textContent?.trim() === 'Code';
          const r = el.getBoundingClientRect();
          return t && r.width > 0 && r.height > 0 && r.y > 50;
        });
        return all.map(el => {
          const r = el.getBoundingClientRect();
          return { tag: el.tagName, class: el.className?.slice(0,40), x:r.x,y:r.y,w:r.width,h:r.height };
        });
      });
      console.log('  Code tiles after keyboard type:', JSON.stringify(tiles));

      if (tiles.length > 0) {
        // Click the first visible tile with outer page mouse
        const tile = tiles[0];
        const tx = tile.x + tile.w/2;
        const ty = tile.y + tile.h/2;

        // Get canvas position for drop target
        const canvasPos = await frame.evaluate(() => {
          const c = document.querySelector('.previewer');
          if(c){const r=c.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+200};}
          return {x:600,y:400};
        });
        const dx = canvasPos.x, dy = canvasPos.y;

        console.log(`  Drag tile from (${tx.toFixed(0)},${ty.toFixed(0)}) to (${dx.toFixed(0)},${dy.toFixed(0)})`);
        await pg.mouse.move(tx, ty);
        await pg.waitForTimeout(300);
        await pg.mouse.down();
        await pg.waitForTimeout(500);
        for(let i=1;i<=30;i++){
          await pg.mouse.move(tx+(dx-tx)*i/30, ty+(dy-ty)*i/30);
          await pg.waitForTimeout(40);
        }
        await pg.waitForTimeout(500);
        await pg.mouse.up();
        await pg.waitForTimeout(3000);
      } else {
        // Tiles not found — try scrolling in the panel
        await pg.keyboard.press('Tab');
        await pg.waitForTimeout(500);
        // Try scrolling down in the panel to reveal Code element
        await pg.evaluate(() => {
          const panels = [...document.querySelectorAll('[class*="drawer"], [class*="panel"]')];
          panels.forEach(p => p.scrollTop += 200);
        });
        await pg.waitForTimeout(500);

        // Check tiles again
        const tiles2 = await frame.evaluate(() => {
          const all = [...document.querySelectorAll('[class*="gui__builder-card"], [tabindex][draggable]')].filter(el => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && el.textContent?.includes('Code');
          });
          return all.map(el => {
            const r = el.getBoundingClientRect();
            return { tag:el.tagName, class:el.className?.slice(0,40), x:r.x,y:r.y,w:r.width,h:r.height };
          });
        });
        console.log('  Tiles after scroll:', tiles2);
      }
    }

    // Step 4: Check if code editor appeared
    const hasEditor = await frame.evaluate(() =>
      !!([...document.querySelectorAll('button')].find(b => b.textContent.includes('Open Code Editor')))
    );
    console.log('  Has code editor:', hasEditor);

    await pg.screenshot({path:`/tmp/ghl-kbd-${slug}.png`});
    execSync(`cp /tmp/ghl-kbd-${slug}.png /Users/trevoradmin/.openclaw/workspace/ghl-kbd.png`);

    if (hasEditor) {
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
        console.log(`  ✅ Live: ${raw.length}B | fp:${raw.includes('FF6B1F')}`);
        return raw.length > 100000;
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

async function screenshots(browser, slug, url) {
  const ctx = browser.contexts()[0];
  const pg = await ctx.newPage();
  try {
    for(const [n,vp] of [['desktop',{width:1440,height:900}],['tablet',{width:768,height:1024}],['mobile',{width:375,height:812}]]){
      await pg.setViewportSize(vp);
      await pg.goto(url,{waitUntil:'domcontentloaded',timeout:20000});
      await pg.waitForTimeout(2500);
      await pg.screenshot({path:`${SS_DIR}/${slug}-${n}.png`,fullPage:false});
      console.log(`  📸 ${slug}-${n}`);
    }
  } catch(e){console.log('  ss err:',e.message.slice(0,40));}
  finally{await pg.close();}
}

async function main() {
  fs.mkdirSync(SS_DIR,{recursive:true});
  const browser = await chromium.connectOverCDP(CDP_URL);
  const results = {};

  for(const t of ALL_TARGETS) {
    console.log(`\n=== ${t.slug} ===`);
    const html = fs.readFileSync(`${PAGES_DIR}/${t.file}`, 'utf8');
    const ok = await deployPage(browser, t.pageId, html, t.slug);
    results[t.slug] = ok;
    if(ok) {
      await screenshots(browser, t.slug, `https://forgepipelineai.com/${t.slug}`);
    }
    console.log(`  Result: ${ok ? '✅ DEPLOYED' : '❌ NOT DEPLOYED'}`);
  }

  console.log('\n=== SUMMARY ===');
  for(const [s,ok] of Object.entries(results)) {
    console.log(`${ok ? '✅' : '❌'} /${s}`);
  }
  await browser.close();
}
main().catch(e=>{console.error('FATAL:',e.message);process.exit(1);});
