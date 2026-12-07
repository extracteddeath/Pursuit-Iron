import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
/* B1080 feature map: five destinations by moment of use — Today, Plan, Progress, Exercises, You.
   Settings is not a tab; it is a screen inside You, entered from You's rows, and Back returns to
   You. The exercise library is a root destination with no Back. */
const root=path.resolve(new URL('../',import.meta.url).pathname);
const mime={'.js':'text/javascript', '.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const [width,height] of [[360,780],[393,852],[1280,850]]){
  const context=await browser.createBrowserContext();
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width,height,isMobile:width<600,hasTouch:width<600});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.setBypassServiceWorker(true);
  const state={v:13,savedAt:1,saved:[],cycles:[],history:[],perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,theme:'rose',unit:'lb',unitChosen:true,experience:'intermediate',bodyweight:185,installDismissedAt:Date.now(),lastBackup:Date.now()};
  await page.evaluateOnNewDocument(s=>localStorage.setItem('wpb:v1',JSON.stringify(s)),state);
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
  await page.waitForSelector('[data-tab="home"]');
  const tabs=await page.$$eval('[data-tab]',els=>els.map(e=>[e.dataset.tab,e.textContent.trim()]));
  assert.deepEqual(tabs,[['home','Today'],['plan','Plan'],['progress','Progress'],['library','Exercises'],['profile','You']],'Five destinations in feature-map order');
  const current=()=>page.$eval('[data-tab][aria-current="page"]',e=>e.dataset.tab);
  assert.equal(await page.$('.wpb-home-brand-long'),null,'Today does not repeat the app name');
  assert.ok((await page.$eval('.wpb-home-date',e=>e.textContent)).length>4,'Today shows the date');
  await page.click('[data-tab="library"]');
  await page.waitForSelector('.wpb-library');
  assert.equal(await current(),'library');
  assert.equal(await page.$('.wpb-library-back'),null,'Exercises is a root destination with no Back');
  // B1091: Exercises owns the calculators as its native Tools tiles (Plates, 1RM, RIR loads).
  assert.equal((await page.$$('.wpb-library-tool')).length,3,'Exercises owns the calculators');
  await page.click('[data-tab="profile"]');
  await page.waitForSelector('.wpb-you-settings');
  assert.equal(await page.$eval('.wpb-profile h1',e=>e.textContent),'You');
  const rows=await page.$$eval('.wpb-you-settings-row .wpb-ui-list-headline',els=>els.map(e=>e.textContent));
  for(const name of ['Gyms & equipment','Training preferences','During a workout','Injuries','Training reminders','Appearance','Data & backup','About Pursuit Iron','All settings'])
   assert.ok(rows.includes(name),'You lists '+name);
  // A row opens Settings at its own section, You stays the selected tab, and Back returns to You.
  await page.$eval('.wpb-you-settings-row:nth-child(2)',e=>e.scrollIntoView());
  await page.click('.wpb-you-settings-row:nth-child(2)');
  await page.waitForSelector('.wpb-settings');
  assert.equal(await current(),'profile','You stays selected inside Settings');
  assert.ok(await page.$('.wpb-settings .wpb-root-back'),'Settings has Back');
  await page.click('.wpb-settings .wpb-root-back');
  await page.waitForSelector('.wpb-you-settings');
  assert.equal(await page.$('.wpb-settings'),null,'Back from Settings lands on You');
  assert.deepEqual(errors,[],'No page errors');
  await context.close();
 }
 // Home-screen shortcuts: ?go= navigates once, is stripped from the address, and edits nothing.
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
 assert.deepEqual(manifest.shortcuts.map(s=>s.url),['./?go=start','./?go=bodyweight','./?go=library'],'Manifest offers three launch shortcuts');
 for(const [go,expect] of [['library','library'],['bodyweight','progress']]){
  const context=await browser.createBrowserContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});await page.setBypassServiceWorker(true);
  const state={v:13,savedAt:1,saved:[],cycles:[],history:[],perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,theme:'rose',unit:'lb',unitChosen:true,experience:'intermediate',bodyweight:185,installDismissedAt:Date.now(),lastBackup:Date.now()};
  await page.evaluateOnNewDocument(s=>localStorage.setItem('wpb:v1',JSON.stringify(s)),state);
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html?go='+go,{waitUntil:'networkidle0'});
  await page.waitForFunction(t=>document.querySelector('[data-tab][aria-current="page"]')?.dataset.tab===t,{timeout:5000},expect);
  assert.equal(await page.evaluate(()=>location.search),'','The shortcut parameter is stripped after use');
  if(go==='bodyweight')assert.equal(await page.$eval('.wpb-progress [role="tab"][aria-selected="true"]',b=>b.textContent.trim()),'Body','Bodyweight shortcut opens Progress > Body');
  if(go==='library'){
   // Calculators: the 1RM estimate shows loads by reps and RIR.
   // The RIR loads tile opens the 1RM pane directly (its load-by-RIR table).
   await page.click('.wpb-library-tool[data-tool="rir"]');await page.waitForSelector('.wpb-loading-calculator');
   assert.equal(await page.$eval('.wpb-calculator-tabs [aria-pressed="true"], .wpb-calculator-tabs [aria-selected="true"]',b=>b.textContent),'1RM estimate','RIR loads opens the 1RM pane');
   await page.type('#calculator-orm-weight','300');await page.type('#calculator-orm-reps','1');
   await page.waitForSelector('.wpb-calculator-rir');
   assert.equal(await page.$eval('[data-rir-load="5-2"]',n=>n.textContent),'250','300 lb x 1 estimates 310; 5 reps at RIR 2 is 310/(1+7/30) = 251, down to 250 lb');
   const fit=await page.$eval('.wpb-calculator-rir',t=>t.getBoundingClientRect().right<=t.closest('.wpb-loading-calculator').getBoundingClientRect().right+1);
   assert.ok(fit,'RIR table fits the sheet on a phone');
  }
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')).history.length),0,'Shortcuts never write training data');
  assert.deepEqual(errors,[],'No page errors');
  await context.close();
 }
 // "Not today": skipping drops the next session and moves on; it is not training, and Undo restores it.
 {
  const program={id:'skip-check',name:'Skip check',custom:true,weeks:4,config:{unit:'lb',goal:'both',experience:'intermediate',progression:'double',split:'custom',deload:false},
   days:[{id:'upper',label:'Upper',primaryIndex:0,exercises:['bb-bench']},{id:'lower',label:'Lower',primaryIndex:0,exercises:['back-squat']}]};
  const context=await browser.createBrowserContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});await page.setBypassServiceWorker(true);
  const state={v:13,savedAt:1,saved:[program],cycles:[],history:[],perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,pinnedId:program.id,theme:'amethyst',unit:'lb',unitChosen:true,experience:'intermediate',bodyweight:185,installDismissedAt:Date.now(),lastBackup:Date.now()};
  await page.evaluateOnNewDocument(s=>{if(!sessionStorage.getItem('b1080-skip')){localStorage.setItem('wpb:v1',JSON.stringify(s));sessionStorage.setItem('b1080-skip','1');}},state);
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
  const heroDay=()=>page.$eval('.wpb-home-hero [aria-label]',e=>e.getAttribute('aria-label'));
  await page.waitForSelector('.wpb-home-skip-action');
  assert.equal(await heroDay(),'Upper','Upper is up next');
  await page.click('.wpb-home-skip-action');
  await page.waitForFunction(()=>document.querySelector('.wpb-home-hero [aria-label]')?.getAttribute('aria-label')==='Lower');
  const store=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wpb:v1')).saved[0].skips?.length===1);
  let st=await store();
  assert.equal(st.history.length,0,'A skip is not a logged workout');
  assert.deepEqual(Object.keys(st.saved[0].skips[0]).sort(),['at','dayId','programId','week'],'A skip records only the program, day, week and time');
  // Plan shows the skipped day as passed, not trained.
  await page.click('[data-tab="plan"]');await page.waitForSelector('.wpb-plan-selected-week');
  assert.ok(await page.$('.wpb-plan-selected-week [aria-label="Upper, week 1, skipped"] .wpb-plan-skipped'),'Plan marks the skipped session');
  // Undo restores the session exactly.
  await page.click('[data-tab="home"]');await page.waitForSelector('.wpb-home-hero');
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Undo')?.click());
  await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('wpb:v1')).saved[0].skips);
  await page.waitForFunction(()=>document.querySelector('.wpb-home-hero [aria-label]')?.getAttribute('aria-label')==='Upper');
  // The skip survives a reload when it is not undone.
  await page.click('.wpb-home-skip-action');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wpb:v1')).saved[0].skips?.length===1);
  await page.reload({waitUntil:'networkidle0'});await page.waitForSelector('.wpb-home-hero');
  assert.equal(await heroDay(),'Lower','A kept skip persists');
  assert.deepEqual(errors,[],'No page errors');
  await context.close();
 }
 // Search across the app: one action in every root app bar; results open their own screens.
 {
  const program={id:'search-check',name:'Search Strength Block',custom:true,weeks:4,config:{unit:'lb',goal:'both',experience:'intermediate',progression:'double',split:'custom',deload:false},
   days:[{id:'upper',label:'Upper',primaryIndex:0,exercises:['bb-bench']},...['Lower','Push','Pull','Legs'].map((label,i)=>({id:'extra-'+i,label,primaryIndex:0,exercises:['bb-bench']}))]};
  const context=await browser.createBrowserContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});await page.setBypassServiceWorker(true);
  const history=[{id:'w1',programId:program.id,dayId:'upper',dayLabel:'Upper',weekIndex:1,date:Date.now()-86400000,unit:'lb',perf:{'bb-bench':{weight:185,reps:5,sets:[{w:185,r:5,done:true}]}}}];
  const state={v:13,savedAt:1,saved:[program],cycles:[],history,perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,pinnedId:program.id,theme:'amethyst',unit:'lb',unitChosen:true,experience:'intermediate',bodyweight:185,installDismissedAt:Date.now(),lastBackup:Date.now()};
  await page.evaluateOnNewDocument(s=>{if(!sessionStorage.getItem('b1080-search')){localStorage.setItem('wpb:v1',JSON.stringify(s));sessionStorage.setItem('b1080-search','1');}},state);
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
  for(const tab of ['home','plan','progress','profile']){
   await page.click(`[data-tab="${tab}"]`);await page.waitForSelector(`[data-view-frame="${tab}"] .wpb-root-search`);
   const box=await page.$eval(`[data-view-frame="${tab}"] .wpb-root-search`,b=>b.getBoundingClientRect().toJSON());
   assert.ok(box.width>=44&&box.height>=44,'Search is a 44px+ action on '+tab);
  }
  const search=async q=>{await page.click('.wpb-root-search');await page.waitForSelector('.wpb-global-search input');
   assert.equal(await page.$eval('.wpb-global-search input',i=>i.value),'','Search opens empty every time');
   const field=await page.$eval('.wpb-global-search-field',n=>{
    const i=n.querySelector('input'),icon=n.querySelector('svg'),r=n.getBoundingClientRect(),a=i.getBoundingClientRect(),b=icon.getBoundingClientRect(),css=getComputedStyle(i);
    return {inline:Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<=3,inside:a.left>=b.right&&a.right<=r.right&&a.bottom<=r.bottom,plain:css.borderTopWidth==='0px',size:a.height};
   });
   assert.ok(field.inline&&field.inside&&field.plain&&field.size>=44,'Search has one correctly aligned field: '+JSON.stringify(field));
   await page.type('.wpb-global-search input',q);};
  // An exercise opens its detail page in Exercises.
  await page.click('[data-tab="home"]');await search('bench');
  await page.waitForSelector('[data-search-result^="exercises:"]');
  await page.click('[data-search-result="exercises:bb-bench"]');
  await page.waitForSelector('.wpb-exercise-detail');
  assert.equal(await page.$eval('[data-tab][aria-current="page"]',e=>e.dataset.tab),'library','Exercise results open in Exercises');
  // A setting opens Settings inside You.
  await page.click('[data-tab="progress"]');await search('rest timer');
  await page.waitForSelector('[data-search-result="settings:rest"]');await page.click('[data-search-result="settings:rest"]');await page.waitForSelector('.wpb-settings');
  assert.equal(await page.$eval('[data-tab][aria-current="page"]',e=>e.dataset.tab),'profile','Settings results open inside You');
  // A logged workout opens Progress history filtered to it.
  await page.click('[data-tab="plan"]');await search('upper');
  await page.waitForSelector('[data-search-result="workouts:w1"]');await page.click('[data-search-result="workouts:w1"]');await page.waitForSelector('[data-view-frame="progress"]');
  await page.waitForSelector('#history-search');assert.equal(await page.$eval('#history-search',i=>i.value),'Upper','Workout results filter history');
  // A program opens its program screen; an empty query lists nothing; no match says so.
  await page.click('[data-tab="home"]');await search('zzzz');
  assert.match(await page.$eval('.wpb-global-search-status',e=>e.textContent),/No matches/);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.wpb-global-search'));
  await page.waitForFunction(()=>!document.querySelector('.wpb-global-search'));await search('strength block');
  await page.waitForSelector('[data-search-result="programs:search-check"]');await page.click('[data-search-result="programs:search-check"]');await page.waitForSelector('.wpb-program');
  const before=await page.$eval('.wpb-program-meta-line',n=>({text:n.textContent,height:n.getBoundingClientRect().height}));
  await page.$eval('.wpb-program-scroll',n=>{n.scrollTop=n.scrollHeight;});
  await page.waitForFunction(()=>document.querySelector('.wpb-program-scroll').scrollTop>0);
  const after=await page.$eval('.wpb-program-meta-line',n=>({text:n.textContent,height:n.getBoundingClientRect().height,opacity:getComputedStyle(n.parentElement).opacity}));
  assert.ok(before.text.includes('5d')&&after.text===before.text&&after.opacity==='1'&&after.height>=before.height-1,'Program header retains split and days after scrolling: '+JSON.stringify({before,after}));
  assert.equal((await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')))).history.length,1,'Search never writes training data');
  assert.deepEqual(errors,[],'No page errors');
  await context.close();
 }
 console.log('PASS B1080 feature-map navigation: five destinations, Settings inside You, Exercises as a root tab, launch shortcuts, RIR loads, skip a session, search.');
}finally{await browser?.close();server.close();}
