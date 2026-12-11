const {chromium,devices}=require('playwright');
const URL0='https://forgepipeline.online/tye/';
const TR=['tax','roof','hvac','plumb','elec','pest','tree','ins','water','prop'];
let pass=0,fail=[];
const ok=(c,m)=>{if(c)pass++;else fail.push(m)};
async function say(p,t){await p.fill('#msg',t);await p.press('#msg','Enter');await p.waitForFunction(()=>!document.querySelector('.dots'),null,{timeout:10000});await p.waitForTimeout(150)}
const lastT=p=>p.$$eval('.m.t',a=>a[a.length-1].textContent);
const allT=p=>p.$$eval('.m.t',a=>a.map(x=>x.textContent).join(' | '));
(async()=>{
const b=await chromium.launch();const errs=[];
const mk=async(dev,q)=>{const p=await b.newPage(dev);p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::/i.test(m.text()))errs.push(m.text())});await p.addInitScript(()=>{window.__QA_OVERRIDE__=true;});await p.goto(URL0+(q||''),{waitUntil:'domcontentloaded',timeout:30000});await p.waitForTimeout(2000);return p};
const phone=devices['iPhone SE'];

/* 1. happy path + chips for every trade, every starter */
for(const tr of TR){
  const p=await mk(phone,'?trade='+tr);
  const chips=await p.$$eval('.starters button',a=>a.map(x=>x.textContent));
  ok(chips.length===3,tr+': 3 starters');
  for(let i=0;i<3;i++){
    await p.goto(URL0+'?trade='+tr,{waitUntil:'domcontentloaded',timeout:30000});await p.waitForTimeout(1500);
    await p.click(`.starters button:nth-child(${i+1})`);await p.waitForFunction(()=>!document.querySelector('.dots'));
    const r=await lastT(p);ok(/full name/i.test(r),`${tr} chip${i}: asks name -> ${r.slice(0,60)}`);
    ok(!/Got it, thank you/.test(r),`${tr} chip${i}: matched a rule, not generic -> ${r.slice(0,60)}`);
  }
  await say(p,'Sam Ortiz');ok(/number/i.test(await lastT(p)),tr+': asks number');
  await say(p,'+1 (404) 555 0123');ok(/good time/i.test(await lastT(p)),tr+': accepts +1 formatted phone');
  await say(p,'after 5pm');const fin=await lastT(p);
  ok(fin.includes('Sam Ortiz')&&fin.includes('(404) 555-0123'),tr+': confirms name+phone -> '+fin.slice(0,80));
  await p.waitForTimeout(900);
  ok(await p.$$eval('#log .card',a=>a.length)===1,tr+': exactly one summary card');
  ok(!(await p.isHidden('#badge')),tr+': badge shown');
  const btns=await p.$$eval('#log .card .acts button',a=>a.map(x=>x.textContent));
  ok(btns.length===2,tr+': 2 owner replies '+btns);
  await p.click('#log .card .acts button.pri');await p.waitForTimeout(2600);
  const t=await allT(p);ok(/handle your customers/.test(t),tr+': nudge shown');
  ok(!/undefined|null|NaN|\$\{/.test(t),tr+': no undefined/null in text');
  await p.click('#log .card .acts button.pri');await p.waitForTimeout(150); // double tap ignored
  ok((await allT(p)).split('handle your customers').length===2,tr+': nudge only once');
  await p.close();
}

/* 2. off-script inputs at each step */
const p=await mk(phone,'?trade=hvac');
await say(p,'hello?');let r=await lastT(p);ok(/full name/i.test(r),'need-step question still proceeds: '+r.slice(0,60));
await say(p,'how much do you charge?');r=await lastT(p);ok(/pricing/i.test(r)&&/full name/i.test(r),'price q at name step: '+r);
await say(p,'are you a robot?');r=await lastT(p);ok(/AI receptionist/i.test(r)&&/full name/i.test(r),'robot q: '+r);
await say(p,'my number is 404 555 0123');r=await lastT(p);ok(/first and last name/i.test(r),'digits rejected as name: '+r);
await say(p,"my name is Ana Lopez");r=await lastT(p);ok(/Thanks, Ana\./.test(r),'strips "my name is": '+r);
await say(p,'why do you need it?');r=await lastT(p);ok(/best number/i.test(r),'q at phone step re-asks: '+r);
await say(p,'555-0123');r=await lastT(p);ok(/10-digit/i.test(r),'7-digit rejected: '+r);
await say(p,'123-45-6789');r=await lastT(p);ok(/10-digit/i.test(r),'ssn-shaped at phone step not accepted: '+r);
await say(p,'4045550123');r=await lastT(p);ok(/good time/i.test(r),'10 digits accepted');
await say(p,'what times are available?');r=await lastT(p);ok(/good time/i.test(r),'q at time step re-asks: '+r);
await say(p,'tomorrow morning');r=await lastT(p);ok(/Ana Lopez/.test(r),'final ok');
await say(p,'thanks!');r=await lastT(p);ok(r.length>5,'post-done reply ok');
// empty + whitespace
const n0=await p.$$eval('.m',a=>a.length);await p.fill('#msg','   ');await p.press('#msg','Enter');await p.waitForTimeout(300);ok(await p.$$eval('.m',a=>a.length)===n0,'blank not sent');
// privacy
await p.goto(URL0+'?trade=tax',{waitUntil:'domcontentloaded',timeout:30000});await p.waitForTimeout(1500);
await say(p,'my ssn is 123-45-6789');r=await lastT(p);ok(/don't share/i.test(r),'ssn blocked at need step: '+r);
await say(p,'I got a letter from the IRS');ok(/full name/i.test(await lastT(p)),'continues after ssn warning');
// long + special chars rendered as text
await p.goto(URL0+'?trade=roof',{waitUntil:'domcontentloaded',timeout:30000});await p.waitForTimeout(1500);
await say(p,'<b>leak</b> '+'x'.repeat(400));ok(await p.$$eval('.m.u b',a=>a.length)===0,'html not injected');
// rapid double send
await p.goto(URL0+'?trade=roof',{waitUntil:'domcontentloaded',timeout:30000});await p.waitForTimeout(1500);
await p.fill('#msg','leak');await p.press('#msg','Enter');await p.fill('#msg','leak again');await p.press('#msg','Enter');await p.waitForTimeout(1600);
ok(await p.$$eval('.m.u',a=>a.length)<=2,'rapid send handled');

/* 3. switching trade mid-conversation + reset + after hours */
await p.goto(URL0+'?trade=tax',{waitUntil:'domcontentloaded',timeout:30000});await p.waitForTimeout(1500);await say(p,'I need to amend my return');
await p.click('#trades button[data-k=plumb]');await p.waitForTimeout(300);
ok((await allT(p)).includes('FlowRight')&&!(await allT(p)).includes('amend'),'trade switch resets chat');
await p.click('#menuBtn');await p.click('#ahRow');await p.waitForTimeout(300);
ok(/closed right now/.test(await allT(p)),'after-hours greeting');
await p.click('#menuBtn');await p.click('#resetRow');await p.waitForTimeout(300);
ok(/closed right now/.test(await allT(p)),'after hours persists through reset');
await p.click('#menuBtn');await p.click('#ahRow');await p.waitForTimeout(300);ok(!/closed right now/.test(await allT(p)),'after hours off');
// menu scenario chip
await p.click('#plus');await p.click('#menuChips button');await p.waitForTimeout(1400);ok(await p.isHidden('#scrim'),'menu closes on scenario');ok(/full name/.test(await lastT(p)),'menu scenario runs');

/* 4. call screen */
await p.goto(URL0+'?trade=elec',{waitUntil:'domcontentloaded',timeout:30000});await p.waitForTimeout(1500);
await p.click('#callBtn');ok(await p.isVisible('#call'),'call opens');await p.waitForTimeout(1800);
ok(/:\d\d/.test(await p.textContent('#cst')),'timer runs');ok((await p.textContent('#cap')).includes('BrightLine'),'greeting caption');
await say(p,'my outlet is sparking');ok((await p.textContent('#cap')).match(/breaker|911/),'call captions update with reply');
await p.click('#cSpk');await p.click('#cEnd');ok(await p.isHidden('#call'),'call closes');ok(/Call ended/.test(await p.textContent('#log')),'call ended note');
await p.click('#callBtn');await p.waitForTimeout(300);await p.click('#cEnd');ok(await p.isHidden('#call'),'end during ringing');await p.waitForTimeout(1500);ok(await p.isHidden('#call'),'stays closed after ring timer');

/* 5. tabs, calc, offer, reserve form */
await p.click('[data-v=owner]');ok(await p.isVisible('#v-owner'),'owner tab');ok(await p.isHidden('#f'),'composer hidden off chat');
await p.click('[data-v=calc]');await p.fill('#calls','10');await p.dispatchEvent('#calls','input');ok(/^\$[\d,]+$/.test(await p.textContent('#amt')),'calc money format '+await p.textContent('#amt'));
await p.click('[data-v=offer]');{ const href=await p.getAttribute('#bookBtn','href'); ok(href&&(href.startsWith('sms:')||href.startsWith('https:')),'book href present: '+href?.slice(0,40)); }
ok((await p.getAttribute('#inBtn','href')).includes('4043886888'),'im in to Trevor');
await p.click('#resBtn');await p.fill('#rName','Test Person');await p.fill('#rBiz','Biz');await p.fill('#rPhone','12345');await p.click('#resForm button[type=submit]');
ok(/10-digit/.test(await p.textContent('#rMsg')),'reserve rejects short phone');
await p.fill('#rPhone','(404) 555-0100');await p.click('#resForm button[type=submit]');ok(/request is in/.test(await p.textContent('#rMsg')),'reserve success');
await p.click('[data-v=chat]');ok(await p.isVisible('#f'),'composer back on chat');

/* 6. personalization + URL junk */
const q=await mk(phone,'?for=%3Cimg%20src=x%3ETye&trade=nonsense');ok(await q.$$eval('#log img',a=>a.length)===0,'for= param escaped');ok((await allT(q)).includes('Phoenix'),'bad trade falls back to tax');
await q.goto(URL0+'?for=Tye&trade=roofing',{waitUntil:'domcontentloaded',timeout:30000});await q.waitForTimeout(1500);ok((await allT(q)).includes('Summit')&&(await allT(q)).includes('Hi Tye'),'roofing alias + greeting');

/* 7. layouts: no sideways scroll */
for(const [w,h] of [[320,640],[375,667],[414,896],[720,900],[1024,768],[1440,900]]){
  const z=await b.newPage({viewport:{width:w,height:h}});z.on('pageerror',e=>errs.push(e.message));await z.goto(URL0+'?for=Tye&trade=water',{waitUntil:'domcontentloaded',timeout:30000});await z.waitForTimeout(2000);
  const sw=await z.evaluate(()=>document.documentElement.scrollWidth);ok(sw<=w,`no overflow at ${w} (${sw})`);
  for(const v of ['owner','calc','offer']){await z.click(`[data-v=${v}]`);const s2=await z.evaluate(()=>document.documentElement.scrollWidth);ok(s2<=w,`no overflow ${v} at ${w}`)}
  const bb=await z.$eval('.dock',e=>e.getBoundingClientRect().bottom);ok(bb<=h+1,`dock on screen at ${w}x${h}`);
  await z.close();
}
ok(errs.length===0,'no JS errors: '+errs.join(' / '));
console.log(`PASS ${pass}  FAIL ${fail.length}`);fail.forEach(f=>console.log(' x '+f));
await b.close();})();
