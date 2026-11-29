import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import puppeteer from 'puppeteer-core';
import {EXERCISES,STORE_VERSION,generateNextProgramForShell, nextSessionCursor, exerciseAt, EX_BY_ID, getNextShellCell, reviewWeekPrescriptionEdit} from '../modules/engine-api.js';
import {config,ids,completedHistory,auditedAccessoryEdit} from './m265-generation-fixture.mjs';

const original=generateNextProgramForShell({config:{...config,name:'Remaining refresh browser'},legacyExercises:EXERCISES,seed:265265,makeId:ids('remaining-refresh-browser')}).program;
const {editedSource,changedDay,changedSlot,oldId,newId}=auditedAccessoryEdit(original);
const history=completedHistory(editedSource).filter(h=>h.weekIndex===1).reverse();
assert.equal(nextSessionCursor(editedSource,history).weekIndex,2);
const seed={v:STORE_VERSION,savedAt:Date.now(),saved:[editedSource],cycles:[],history,perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,pinnedId:editedSource.id,unit:'lb',unitChosen:true,experience:'intermediate',theme:'amethyst',equipDefault:config.equipment,installDismissedAt:Date.now(),lastBackup:Date.now()};
const root=fileURLToPath(new URL('../',import.meta.url));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},seed);
 const store=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
 const stable=s=>({saved:s.saved,history:s.history,cycles:s.cycles,pinnedId:s.pinnedId});
 const press=async(selector,label)=>{
   await page.waitForFunction((s,t)=>[...document.querySelectorAll(s+' button')].some(b=>b.getClientRects().length&&!b.disabled&&b.textContent.trim()===t),{timeout:120000},selector,label);
   const buttons=await page.$$(selector+' button');
   for(const b of buttons)if(await b.evaluate((el,t)=>el.getClientRects().length&&!el.disabled&&el.textContent.trim()===t,label)){await b.click();return;}
   assert.fail('Missing button '+label);
 };
 const openProgram=async()=>{
   await page.locator('[data-tab="plan"]').click();await page.locator('.hp-open').click();
   await page.waitForSelector('button[title="Program details"]');
 };
 const openReview=async()=>{
   await page.locator('button[title="Program details"]').click();
   await press('.wpb-program-reference-panel','Refresh programming');
   await page.waitForSelector('[data-program-review]',{timeout:120000,visible:true});
   assert.ok(await page.$('[data-apply-program-review]'),await page.$eval('[data-program-review]',el=>el.innerText));
 };
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await openProgram();
 const before=await store();
 await openReview();assert.deepEqual(stable(await store()),stable(before));
 await press('.wpb-program-revision','Keep current plan');
 await page.waitForSelector('[data-program-review]',{hidden:true});
 assert.deepEqual(stable(await store()),stable(before));
 await openReview();
 // Reject the actual single-store transaction only. Ordinary autosaves
 // and the old program remain readable throughout the failed attempt.
 await page.evaluate(()=>{
   const native=Storage.prototype.setItem;
   window.refreshWriteAttempts=0;window.rejectRefreshWrite=true;
   Storage.prototype.setItem=function(key,text){
     if(key==='wpb:v1'&&window.rejectRefreshWrite&&JSON.parse(text).saved?.some(p=>p.layoutHistory?.[0]?.refreshBoundary)){
       window.refreshWriteAttempts++;throw new DOMException('Simulated full storage','QuotaExceededError');
     }
     return native.call(this,key,text);
   };
 });
 await page.locator('[data-apply-program-review]').click();
 await page.waitForFunction(()=>document.querySelector('[data-program-review] [role="alert"]')?.textContent.includes('Nothing changed'));
 assert.ok(await page.evaluate(()=>window.refreshWriteAttempts>0));
 assert.deepEqual(stable(await store()),stable(before));
 assert.equal(await page.$eval('[data-apply-program-review]',el=>el.disabled),false,'failed commit allows retry');
 await page.evaluate(()=>{window.rejectRefreshWrite=false;});
 await page.locator('[data-apply-program-review]').click();
 await page.waitForSelector('[data-program-review]',{hidden:true});
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.layoutHistory?.[0]?.refreshBoundary?.firstWeek===2,{},original.id);
 const persisted=await store(),p=persisted.saved.find(p=>p.id===original.id),day=p.days.find(d=>d.id===changedDay.id);
 assert.equal(exerciseAt(p,day,changedSlot,1),oldId);
 assert.equal(exerciseAt(p,day,changedSlot,2),newId);
 assert.deepEqual(persisted.history,before.history);assert.deepEqual(persisted.cycles,before.cycles);assert.equal(persisted.pinnedId,before.pinnedId);
 for(const k of Object.keys(before.saved[0].nextWeekPrescriptions))assert.deepEqual(p.nextWeekPrescriptions[k][1],before.saved[0].nextWeekPrescriptions[k][1]);
 await page.reload({waitUntil:'networkidle0'});await openProgram();
 assert.deepEqual(stable(await store()),stable(persisted));
 // Find a safe actual target edit, then exercise the existing on-screen
 // target form and consent, including cancellation and a cold restart.
 let manual;
 outer:for(const d of p.days)for(let slot=0;slot<d.exercises.length;slot++){
   const cell=getNextShellCell(p,d,slot,2),legacyId=exerciseAt(p,d,slot,2);
   if(!cell||cell.role!=='hypertrophy_isolation')continue;
   for(const sets of [cell.sets-1,cell.sets+1]){
     const edit={dayId:d.id,slot,week:2,legacyId,sets,reps:cell.reps};
     try{
       reviewWeekPrescriptionEdit({source:p,history:persisted.history,issuance:{firstWeek:2,issuedWeeks:[1],issuedSessions:[],inProgress:false,cycle:null},legacyExercises:EXERCISES,edit});
       manual={...edit,name:EX_BY_ID[legacyId].name};break outer;
     }catch{}
   }
 }
 assert.ok(manual,'fixture must contain a safe single-week edit');
 const card='#pv-day-'+manual.dayId;
 const more='[aria-label="More options for '+manual.name+'"]';
 if(!await page.$(card+' '+more))await page.locator(card+' .wpb-day-toggle').click();
 await page.locator(card+' '+more).click();
 await page.locator('[data-exercise-action="week-targets"]').click();
 const field=card+' [aria-label="Sets for '+manual.name+'"]';
 await page.locator(field).fill(String(manual.sets));
 await page.locator(card+' [aria-label="Apply targets for '+manual.name+'"]').click();
 await page.waitForSelector('[data-program-review]',{visible:true});
 assert.match(await page.$eval('[data-program-review]',e=>e.innerText),/Week 2 only/);
 assert.deepEqual(stable(await store()),stable(persisted));
 await press('.wpb-program-revision','Keep current plan');
 await page.waitForSelector('[data-program-review]',{hidden:true});
 await page.locator(field).fill(String(manual.sets));
 await page.locator(card+' [aria-label="Apply targets for '+manual.name+'"]').click();
 await page.waitForSelector('[data-program-review]',{visible:true});
 await page.locator('[data-apply-program-review]').click();
 await page.waitForSelector('[data-program-review]',{hidden:true});
 const manualKey=manual.dayId+':'+manual.slot;
 await page.waitForFunction((id,key,sets)=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.nextWeekPrescriptions?.[key]?.[2]?.weekOverride?.sets===sets,{},original.id,manualKey,manual.sets);
 const manualSaved=await store(),mp=manualSaved.saved.find(q=>q.id===original.id);
 assert.equal(getNextShellCell(mp,mp.days.find(d=>d.id===manual.dayId),manual.slot,2).ownership.sets,'user');
 for(const [key,weeks] of Object.entries(p.nextWeekPrescriptions))for(const week of Object.keys(weeks))
   if(key!==manualKey||Number(week)!==2)assert.deepEqual(mp.nextWeekPrescriptions[key][week],weeks[week]);
 assert.deepEqual(manualSaved.history,persisted.history);
 await page.reload({waitUntil:'networkidle0'});await openProgram();
 assert.deepEqual(stable(await store()),stable(manualSaved));
 console.log('PASS real single-week manual editor: cancel, consent, durable ownership, unchanged other weeks and reload');
 await page.locator('button[title="Program details"]').click();
 await page.locator('[data-restore-program-layout="1"]').click();
 await page.waitForSelector('[data-program-review]',{visible:true});
 await page.locator('[data-apply-program-review]').click();
 await page.waitForSelector('[data-program-review]',{hidden:true});
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.layoutHistory?.[0]?.label==='Before restoring an earlier layout',{},original.id);
 const restored=await store(),rp=restored.saved.find(p=>p.id===original.id);
 assert.equal(exerciseAt(rp,rp.days.find(d=>d.id===changedDay.id),changedSlot,2),oldId);
 assert.deepEqual(restored.history,before.history);assert.deepEqual(errors,[]);
 console.log('PASS actual started-program roster review: cancel, rejected durable write, retry, cold reload and protected undo');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
