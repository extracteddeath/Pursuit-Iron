import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { EXERCISES, STORE_VERSION, generateNextCycleForShell } from '../modules/engine-api.js';
import { config, completedHistory, ids } from './m265-generation-fixture.mjs';

// Real RootApp, worker, controls and store. Only prior workout receipts are seeded;
// this is not a replacement for the separate real workout logging browser gates.
const root = fileURLToPath(new URL('../', import.meta.url));
const name = 'R19 Auto Coach browser';
const built = generateNextCycleForShell({templateId:'auto_coach',config:{...config,name,goal:'hypertrophy',experience:'beginner',days:2,split:'full_body',session:'s90'},seed:14001,legacyExercises:EXERCISES,makeId:ids('r19-browser')});
const cycle = {...built.cycle,name};
const initialHistory = completedHistory(built.blocks[0]);
const seed = {v:STORE_VERSION,savedAt:Date.now(),saved:built.blocks,cycles:[cycle],history:initialHistory,perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,pinnedId:built.blocks[0].id,theme:'amethyst',unit:'lb',unitChosen:true,experience:'beginner',bodyweight:185,installDismissedAt:Date.now(),lastBackup:Date.now()};
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
const key='wpb:v1';
const dialog='[role="dialog"][aria-label="Auto Coach · next round"]';
const review='[role="dialog"][aria-label="Review Auto Coach transition"]';
const stableHistory=rows=>rows.map(({updatedAt,...row})=>row);
const factual=s=>({saved:s.saved,cycles:s.cycles,pinnedId:s.pinnedId,history:stableHistory(s.history)});
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [320,393]){
  const context=await browser.createBrowserContext();
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width,height:852,isMobile:true,hasTouch:true});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.setBypassServiceWorker(true);
  await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('r19-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('r19-seeded','1');}},seed);
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`,{waitUntil:'networkidle0'});
  const store=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const press=async(selector,label,prefix=false)=>{
   await page.waitForFunction((s,t,p)=>[...document.querySelectorAll(s+' button')].some(b=>b.getClientRects().length&&!b.disabled&&(p?b.textContent.trim().startsWith(t):b.textContent.trim()===t)),{},selector,label,prefix);
   const handles=await page.$$(selector+' button');
   for(const h of handles){if(await h.evaluate((b,t,p)=>b.getClientRects().length&&!b.disabled&&(p?b.textContent.trim().startsWith(t):b.textContent.trim()===t),label,prefix)){await h.click();return;}}
   assert.fail('No visible button: '+label);
  };
  const openCycle=async()=>{
   if(await page.$('.wpb-cycle-detail'))return;
   await page.waitForSelector('.wpb-tabbar [data-tab="plan"]',{visible:true});await page.click('[data-tab="plan"]');
   const opener=`[aria-label="Open cycle ${name}"]`;
   await page.waitForSelector(opener,{visible:true});await page.focus(opener);await page.keyboard.press('Enter');
   await page.waitForSelector('.wpb-cycle-detail [data-auto-coach-dashboard]',{visible:true});
   const dashboard=await page.$eval('[data-auto-coach-dashboard]',el=>el.innerText);
   assert.match(dashboard,/Your coaching strategy/);assert.match(dashboard,/Training roadmap/);assert.match(dashboard,/Next coaching review/i);
   assert.match(dashboard,/Your next action/);assert.match(dashboard,/What your coach knows/);
   assert.match(dashboard,/Forecast is not a measured result/i);
   assert.equal(await page.evaluate(()=>document.querySelectorAll('[data-auto-coach-dashboard] [aria-label="Coaching evidence"]').length),1);
   await page.screenshot({path:path.join(root,`verification/1223-auto-coach-dashboard-${width}-phone.png`)});
   assert.ok(await page.$('[data-auto-coach-dashboard] section[aria-label="Next coaching review"]'),'Review panel retains its accessible name');
   assert.ok(await page.$eval('[data-auto-coach-dashboard]',el=>el.scrollWidth<=el.clientWidth+1),'Coach dashboard stays within the phone viewport');
  };
  const openPrefs=async(queued=false)=>{await openCycle();await press('.wpb-cycle-detail',queued?'Edit scheduled Auto Coach preferences':'Edit Auto Coach preferences');await page.waitForSelector(dialog,{visible:true});};
  const setNext=async()=>{
   await press(dialog+' [role="group"][aria-label="Training goal"]','Strength');
   assert.equal(await page.$eval(dialog+' [aria-label="Training goal"] [aria-pressed="true"]',e=>e.textContent.trim()),'Strength');
   await page.select(dialog+' [aria-label="Days per week"]','3');
   await page.select(dialog+' [aria-label="Weekly split"]','full_body');
   // Drive the real shared strength-priority controls, matching the verified R18
   // source journey (not just goal/day changes). The explicit request survives
   // a cold reload, the current block and both reviewed transitions.
   const strengthSummary=dialog+' details:first-of-type summary';
   await page.click(strengthSummary);
   const bench=dialog+' [aria-label="Bench Press weekly exposures"]';
   if(!await page.$(bench)) await press(dialog,'Choose my lifts');
   await page.select(bench,'2');
   await page.select(dialog+' [aria-label="Back Squat weekly exposures"]','2');
   await page.select(dialog+' [aria-label="Secondary bench preference"]','paused_bench');
   await page.select(dialog+' [aria-label="Deadlift priority"]','excluded');
   await page.select(dialog+' [aria-label="Overhead Press priority"]','excluded');
   await page.click(strengthSummary);
  };
  const queued=async(expect)=>page.waitForFunction((key,id,expect)=>!!JSON.parse(localStorage.getItem(key)).cycles.find(c=>c.id===id).nextEngineCycle.pendingPreferences===expect,{},key,cycle.id,expect);
  const prepare=async()=>{
   await openCycle();await page.click('.wpb-cycle-detail [aria-label="Cycle options"]');
   await press('.wpb-cycle-option-actions','Complete',true);await press('.wpb-advance-dialog','Prepare proposal');
   await page.waitForSelector(review,{visible:true,timeout:120000});
  };
  // B1091: the Auto Coach card lives on Plan (the native design), at the top as the cycle card.
  await page.click('[data-tab="plan"]');
  await page.waitForSelector('[aria-label="Open Auto Coach"]',{visible:true});
  await page.click('[aria-label="Open Auto Coach"]');
  await page.waitForSelector('[data-auto-coach-dashboard]',{visible:true});
  await page.screenshot({path:path.join(root,`verification/1223-auto-coach-home-entry-${width}-phone.png`)});
  await page.click('.wpb-cycle-detail [aria-label="Back"]');
  await page.click('[data-tab="plan"]');
  await page.click('.wpb-plan-block-nav [aria-label="Open Auto Coach"]');
  await page.waitForSelector('[data-auto-coach-dashboard]',{visible:true});
  await page.click('.wpb-cycle-detail [aria-label="Back"]');
  await openPrefs();
  await page.screenshot({path:path.join(root,`verification/1223-auto-coach-preferences-${width}-phone.png`)});
  await setNext();
  assert.deepEqual(await page.evaluate(selector=>Array.from(document.querySelectorAll(selector+' fieldset.wpb-wizard-step > h3'),el=>el.textContent),dialog),['Training direction','Availability and schedule','Adaptation permissions','Training priorities']);
  await page.screenshot({path:path.join(root,`verification/1223-auto-coach-preferences-edited-${width}-phone.png`)});
  const splitToggle=dialog+' button[aria-pressed]';
  const adaptation=await page.evaluate(selector=>Array.from(document.querySelectorAll(selector)).find(el=>el.textContent.includes('Allow split changes'))?.getAttribute('aria-pressed'),splitToggle);
  assert.ok(['true','false'].includes(adaptation),'Adaptation preference exposes its pressed state');
  await press(dialog,'Allow split changes between future blocks');
  assert.notEqual(await page.evaluate(selector=>Array.from(document.querySelectorAll(selector)).find(el=>el.textContent.includes('Allow split changes'))?.getAttribute('aria-pressed'),splitToggle),adaptation);
  await press(dialog,'Allow split changes between future blocks');
  const bounds=await page.$eval(dialog,d=>({overflow:d.scrollWidth>d.clientWidth+1,width:d.getBoundingClientRect().width}));
  assert.ok(!bounds.overflow&&bounds.width<=width+1,JSON.stringify(bounds));
  const before=await store();await page.click(dialog+' [aria-label="Close Auto Coach · next round"]');await page.waitForSelector(dialog,{hidden:true});
  assert.deepEqual(factual(await store()),factual(before),'cancel must not persist a preference');
  await openPrefs();await setNext();await press(dialog,'Save for next round');await queued(true);await page.waitForSelector(dialog,{hidden:true});
  assert.match(await page.$eval('[data-auto-coach-dashboard]',el=>el.innerText),/Scheduled for next round/);
  let persisted=await store();assert.equal(persisted.cycles[0].nextEngineCycle.pendingPreferences.goal,'strength');assert.equal(persisted.cycles[0].nextEngineCycle.pendingPreferences.days,3);
  const expectedStrength={bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}};
  assert.deepEqual(persisted.cycles[0].nextEngineCycle.pendingPreferences.strengthPreferences,expectedStrength);
  assert.deepEqual(persisted.saved,before.saved);assert.deepEqual(stableHistory(persisted.history),stableHistory(before.history));assert.equal(persisted.pinnedId,before.pinnedId);
  await page.reload({waitUntil:'networkidle0'});await openPrefs(true);
  assert.equal(await page.$eval(dialog+' [aria-label="Training goal"] [aria-pressed="true"]',e=>e.textContent.trim()),'Strength');assert.equal(await page.$eval(dialog+' [aria-label="Days per week"]',e=>e.value),'3');
  await page.click(dialog+' details:first-of-type summary');
  assert.equal(await page.$eval(dialog+' [aria-label="Bench Press weekly exposures"]',e=>e.value),'2');
  assert.equal(await page.$eval(dialog+' [aria-label="Back Squat weekly exposures"]',e=>e.value),'2');
  assert.equal(await page.$eval(dialog+' [aria-label="Secondary bench preference"]',e=>e.value),'paused_bench');
  assert.equal(await page.$eval(dialog+' [aria-label="Deadlift priority"]',e=>e.value),'excluded');
  await page.click(dialog+' details:first-of-type summary');
  await press(dialog,'Clear scheduled changes');await queued(false);await page.waitForSelector(dialog,{hidden:true});
  await openPrefs();await setNext();await press(dialog,'Save for next round');await queued(true);await page.waitForSelector(dialog,{hidden:true});
  const preReview=await store();await prepare();
  await page.click(review+' details summary');assert.ok(await page.$eval(review,d=>[...d.querySelectorAll('li')].some(li=>/Week 1: \d+ sets/.test(li.textContent))));
  assert.deepEqual(factual(await store()),factual(preReview),'preparing a proposal must not advance');
  await press(review,'Keep current round');await page.waitForSelector(review,{hidden:true});assert.deepEqual(factual(await store()),factual(preReview));
  await prepare();await press(review,'Approve and advance');await page.waitForFunction((key,id)=>JSON.parse(localStorage.getItem(key)).cycles.find(c=>c.id===id).activeBlock===1,{timeout:120000},key,cycle.id);
  const phase=await store();assert.equal(phase.pinnedId,phase.cycles[0].blockIds[1]);assert.deepEqual(phase.saved.find(p=>p.id===before.pinnedId),before.saved.find(p=>p.id===before.pinnedId));
  assert.equal(phase.cycles[0].nextEngineCycle.pendingPreferences.goal,'strength');
  // Seed only the newly completed block's synthetic receipts, as in B890.
  const current=phase.saved.find(p=>p.id===phase.pinnedId);const history=[...phase.history,...completedHistory(current)];
  await page.evaluate((key,history)=>{const s=JSON.parse(localStorage.getItem(key));s.history=history;localStorage.setItem(key,JSON.stringify(s));},key,history);
  await page.reload({waitUntil:'networkidle0'});await prepare();
  const beforeRoll=await store();assert.equal(beforeRoll.cycles.length,1);assert.equal(beforeRoll.cycles[0].done,false);
  await page.screenshot({path:path.join(root,`verification/r19-auto-coach-${width}-phone.png`)});
  await press(review,'Approve and advance');await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).cycles.length===2,{timeout:120000},key);
  const rolled=await store(),next=rolled.cycles.find(c=>c.id!==cycle.id);
  assert.equal(rolled.cycles.find(c=>c.id===cycle.id).done,true);assert.equal(next.continuedFrom,cycle.id);assert.equal(next.nextEngineCycle.autoCoach.round,2);assert.equal(next.nextEngineCycle.baseConfig.goal,'strength');assert.equal(next.nextEngineCycle.baseConfig.days,3);assert.equal(next.nextEngineCycle.pendingPreferences,undefined);assert.deepEqual(stableHistory(rolled.history),stableHistory(beforeRoll.history));
  for(const p of beforeRoll.saved)assert.deepEqual(rolled.saved.find(q=>q.id===p.id),p);
  assert.deepEqual(next.nextEngineCycle.baseConfig.strengthPreferences,expectedStrength);
  await page.reload({waitUntil:'networkidle0'});await page.waitForSelector('.wpb-home');const cold=await store();assert.equal(cold.cycles.length,2);assert.equal(cold.pinnedId,next.blockIds[0]);assert.deepEqual(errors,[]);
  await context.close();console.log(`PASS ${width}px: actual preference cancel/save/clear/reload and two consented transitions; original records preserved.`);
 }
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
