import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import puppeteer from 'puppeteer-core';
import {EXERCISES,STORE_VERSION,generateNextProgramForShell,generateNextCycleForShell, nextSessionCursor, exerciseAt, EX_BY_ID, getNextShellCell, reviewWeekPrescriptionEdit, nextExerciseIdForShellExercise, captureShellVolumeSnapshot, reviewRemainingProgramRefresh, stageRemainingRefreshRevision} from '../modules/engine-api.js';
import {ENGINE_VERSION} from '../modules/next-engine/config.js';
import {weekRosterSlotCount,shellDayForWeek} from '../modules/next-engine/shell-projection.js';
import {config,ids,completedHistory,auditedAccessoryEdit} from './m265-generation-fixture.mjs';

const original=generateNextProgramForShell({config:{...config,name:'Remaining refresh browser'},legacyExercises:EXERCISES,seed:265265,makeId:ids('remaining-refresh-browser')}).program;
const {editedSource:editedFixture,changedDay,changedSlot,oldId,newId}=auditedAccessoryEdit(original);
const editedSource={...editedFixture,programmingRefresh:{targetVersion:'0.0.1',firstWeek:1,scope:'remaining'}};
const history=completedHistory(editedSource).filter(h=>h.weekIndex===1).reverse();
assert.equal(nextSessionCursor(editedSource,history).weekIndex,2);
const seed={v:STORE_VERSION,savedAt:Date.now(),saved:[editedSource],cycles:[],history,perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,pinnedId:editedSource.id,unit:'lb',unitChosen:true,experience:'intermediate',theme:'amethyst',equipDefault:config.equipment,installDismissedAt:Date.now(),lastBackup:Date.now()};

// The browser uses the same audited split-dose construction as the source
// regression, but starts with all of week two unissued. The production
// generator remains responsible for the refresh candidate in the browser.
function resizedBrowserFixture(){
    const resizedSource=generateNextProgramForShell({config:{...config,noSupersets:true,name:'Resized roster browser'},legacyExercises:EXERCISES,seed:265265,makeId:ids('resize-browser')}).program;
    const resizeHistory=completedHistory(resizedSource);
let resizeInput,resizeReview,resizeDay,resizeAdded;
let lastResizeError;
resizeSearch:for(const day of resizedSource.days){
    if(['ss','pairs','rounds','slotBias','autoBias','weekOff','progStyle'].some(f=>Object.keys(resizedSource[f]??{}).some(k=>k===day.id||k.startsWith(day.id+':'))))continue;
    for(let slot=0;slot<day.exercises.length;slot++){
        const old=EX_BY_ID[day.exercises[slot]],base=getNextShellCell(resizedSource,day,slot,1);
        if(!old||base.role!=='hypertrophy_isolation'||base.tech)continue;
        for(const alt of EXERCISES.filter(e=>e.part===old.part&&e.type===old.type&&!day.exercises.includes(e.id)).slice(0,20)){
            const canonical=nextExerciseIdForShellExercise(alt);
            if(!canonical||canonical===resizedSource.overrides[day.id+':'+slot]?.nextExerciseId)continue;
            const candidate={...structuredClone(resizedSource),id:'resize-candidate'};
            const n=day.exercises.length,addedKey=day.id+':'+n;
            let valid=true;
            for(let week=1;week<=candidate.config.weeks;week++){
                const snap=captureShellVolumeSnapshot(resizedSource,week,EXERCISES,day.id);
                const rows=snap?.sessions[0]?.exercises;
                const raw=candidate.nextWeekPrescriptions[day.id+':'+slot][week];
                if(!rows||rows.length!==n||raw.sets<2){valid=false;break;}
                for(const row of rows){
                    const c=candidate.nextWeekPrescriptions[day.id+':'+row.shellSlot][week];
                    c.rosterIdentity={schemaVersion:1,legacyId:row.shellId,exerciseId:row.exerciseId};
                    if(row.shellSlot===0)c.rosterLength=n+1;
                }
                raw.sets--;
                const extra={...structuredClone(raw),sets:1,rosterIdentity:{schemaVersion:1,legacyId:alt.id,exerciseId:canonical}};
                delete extra.rosterLength;
                candidate.nextWeekPrescriptions[addedKey]={...candidate.nextWeekPrescriptions[addedKey],[week]:extra};
            }
            if(!valid)continue;
            const history=resizeHistory.filter(h=>h.weekIndex===1).reverse();
            const issuance={issuedWeeks:[1],issuedSessions:[],inProgress:false};
            const input={source:resizedSource,candidate,firstWeek:2,history,issuance,legacyExercises:EXERCISES};
            try{resizeReview=reviewRemainingProgramRefresh(input);resizeInput=input;resizeDay=day;resizeAdded=alt.id;break resizeSearch;}
            catch(e){lastResizeError=e.message;}
        }
    }
}
assert.ok(resizeReview,'Requires an audited variable-length candidate: '+lastResizeError);

    const expanded=stageRemainingRefreshRevision(resizeReview,resizeInput);
    const day=resizeDay,slot=day.exercises.length;
    assert.equal(weekRosterSlotCount(expanded,day,2),slot+1);
    const regenerated=generateNextProgramForShell({config:{...expanded.config,...(expanded.nextEngine.request.equipment?.loading?{loadingInventory:expanded.nextEngine.request.equipment.loading}:{})},refreshSource:expanded,legacyExercises:EXERCISES,seed:expanded.seed,makeId:ids('resize-browser-check')}).program;
    const contraction={source:expanded,candidate:regenerated,firstWeek:2,history:resizeInput.history,issuance:{issuedWeeks:[1],issuedSessions:[],inProgress:false,cycle:null},legacyExercises:EXERCISES};
    const expected=stageRemainingRefreshRevision(reviewRemainingProgramRefresh(contraction),contraction);
    assert.equal(weekRosterSlotCount(expected,day,2),slot);
    return {expanded,day,slot,added:resizeAdded,history:resizeInput.history};
}

// Construct an independently accepted shorter saved roster by consolidating
// accessory work. The actual in-app optimizer regenerates from the unchanged
// request and must expand it. No mock of the generation worker or save path.
function shortenedBrowserFixture(){
    const generated=generateNextProgramForShell({config:{...config,noSupersets:true,name:'Optimizer expansion browser'},legacyExercises:EXERCISES,seed:265265,makeId:ids('expand-browser')}).program;
    const history=completedHistory(generated).filter(h=>h.weekIndex===1).reverse();
    const issuance={issuedWeeks:[1],issuedSessions:[],inProgress:false,cycle:null};
    let lastError='no eligible accessory';
    for(const day of generated.days){
        if(['ss','pairs','rounds','slotBias','autoBias','weekOff','progStyle'].some(f=>Object.keys(generated[f]??{}).some(k=>k===day.id||k.startsWith(day.id+':'))))continue;
        for(let removed=0;removed<day.exercises.length;removed++){
            if(removed<=day.primaryIndex)continue;
            const old=EX_BY_ID[day.exercises[removed]],cell=getNextShellCell(generated,day,removed,1);
            if(!old||cell.role!=='hypertrophy_isolation'||cell.tech)continue;
            const donors=day.exercises.map((id,slot)=>({slot,ex:EX_BY_ID[id]})).filter(x=>x.slot!==removed&&x.ex?.part===old.part&&x.ex?.type===old.type).map(x=>x.slot);
            for(const receiver of [...donors,-1]){
                for(const fraction of receiver===-1?[0]:[1,.5]){
                    const candidate={...structuredClone(generated),id:'shorter-fixture-candidate'};
                    let valid=true;
                    for(let week=1;week<=candidate.config.weeks;week++){
                        const rows=captureShellVolumeSnapshot(generated,week,EXERCISES,day.id)?.sessions[0]?.exercises;
                        if(!rows||rows.length!==day.exercises.length){valid=false;break;}
                        const selected=rows.filter(row=>row.shellSlot!==removed);
                        const removedSets=getNextShellCell(generated,day,removed,week).sets;
                        for(let i=0;i<selected.length;i++){
                            const row=selected[i],raw=structuredClone(generated.nextWeekPrescriptions[day.id+':'+row.shellSlot][week]);
                            if(row.shellSlot===receiver)raw.sets+=Math.ceil(removedSets*fraction);
                            if(raw.sets>5){valid=false;break;}
                            raw.rosterIdentity={schemaVersion:1,legacyId:row.shellId,exerciseId:row.exerciseId};
                            if(i===0)raw.rosterLength=selected.length;else delete raw.rosterLength;
                            const key=day.id+':'+i;
                            candidate.nextWeekPrescriptions[key]={...candidate.nextWeekPrescriptions[key],[week]:raw};
                        }
                        if(!valid)break;
                    }
                    if(!valid)continue;
                    try{
                        const input={source:generated,candidate,firstWeek:2,history,issuance,legacyExercises:EXERCISES};
                        const shortened=stageRemainingRefreshRevision(reviewRemainingProgramRefresh(input),input);
                        const regenerated=generateNextProgramForShell({config:{...shortened.config,...(shortened.nextEngine.request.equipment?.loading?{loadingInventory:shortened.nextEngine.request.equipment.loading}:{})},refreshSource:shortened,legacyExercises:EXERCISES,seed:shortened.seed,makeId:ids('expand-browser-check')}).program;
                        const expand={source:shortened,candidate:regenerated,firstWeek:2,history,issuance,legacyExercises:EXERCISES};
                        const expected=stageRemainingRefreshRevision(reviewRemainingProgramRefresh(expand),expand);
                        if(weekRosterSlotCount(expected,day,2)!==day.exercises.length||!shellDayForWeek(expected,day,2).exercises.includes(old.id))continue;
                        return {shortened,day,added:old.id,history,expected};
                    }catch(error){lastError=error.message;}
                }
            }
        }
    }
    assert.fail('Requires a genuinely audited optimizer expansion fixture: '+lastError);
}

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
 let page=await browser.newPage();const errors=[];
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
 // Real mobile editor entry point, not the hidden reference sheet.
 await page.locator('[data-testid="optimize-programming"]').click();
 await page.waitForSelector('[data-program-review]',{timeout:120000,visible:true});
 await press('.wpb-program-revision','Keep current plan');
 await page.waitForSelector('[data-program-review]',{hidden:true});
 assert.deepEqual(stable(await store()),stable(before));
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
 assert.equal(await page.$('[data-testid="optimize-programming"]'),null,'applied current programming must not advertise another upgrade after cold reopen');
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
 // New isolated browser context: an expanded executable week, then a
 // real generator-driven contraction and protected undo back to expansion.
 const resize=resizedBrowserFixture();
 await page.close();
 const context=await browser.createBrowserContext();
 page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 const resizeSeed={...seed,saved:[resize.expanded],pinnedId:resize.expanded.id,history:resize.history};
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},resizeSeed);
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await openProgram();
 const resizedBefore=await store(),resizeCard='#pv-day-'+resize.day.id;
 const addedMore='[aria-label="More options for '+EX_BY_ID[resize.added].name+'"]';
 if(!await page.$(resizeCard+' '+addedMore))await page.locator(resizeCard+' .wpb-day-toggle').click();
 await page.waitForSelector(resizeCard+' '+addedMore,{visible:true});
 await openReview();
 assert.deepEqual(stable(await store()),stable(resizedBefore));
 await page.locator('[data-apply-program-review]').click();
 await page.waitForSelector('[data-program-review]',{hidden:true});
 await page.waitForFunction((id,key,n)=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.nextWeekPrescriptions?.[key]?.[2]?.rosterLength===n,{},resize.expanded.id,resize.day.id+':0',resize.slot);
 const shortened=await store(),shortProgram=shortened.saved.find(p=>p.id===resize.expanded.id);
 assert.equal(shellDayForWeek(shortProgram,resize.day,2).exercises.length,resize.slot);
 assert.deepEqual(shortened.history,resizedBefore.history);
 await page.reload({waitUntil:'networkidle0'});await openProgram();
 assert.deepEqual(stable(await store()),stable(shortened));
 if(!await page.$(resizeCard+' '+addedMore)){
   const expandedCard=await page.$eval(resizeCard+' .wpb-day-toggle',e=>e.getAttribute('aria-expanded'));
   if(expandedCard!=='true')await page.locator(resizeCard+' .wpb-day-toggle').click();
 }
 assert.equal(await page.$(resizeCard+' '+addedMore),null);
 await page.locator('button[title="Program details"]').click();
 await page.locator('[data-restore-program-layout="0"]').click();
 await page.waitForSelector('[data-program-review]',{visible:true});
 await page.locator('[data-apply-program-review]').click();
 await page.waitForSelector('[data-program-review]',{hidden:true});
 await page.waitForFunction((id,key,n)=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.nextWeekPrescriptions?.[key]?.[2]?.rosterLength===n,{},resize.expanded.id,resize.day.id+':0',resize.slot+1);
 const reexpanded=await store();
 assert.deepEqual(reexpanded.history,resizedBefore.history);
 await page.reload({waitUntil:'networkidle0'});await openProgram();
 assert.deepEqual(stable(await store()),stable(reexpanded));
 if(!await page.$(resizeCard+' '+addedMore))await page.locator(resizeCard+' .wpb-day-toggle').click();
 await page.waitForSelector(resizeCard+' '+addedMore,{visible:true});
 assert.deepEqual(errors,[]);
 console.log('PASS real browser variable-length contraction, cold reload, protected undo expansion and visible exercise roster');
 await context.close();

 // Independent optimizer expansion, not a restore of an earlier revision.
 const expansion=shortenedBrowserFixture();
 const expandContext=await browser.createBrowserContext();
 page=await expandContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 const expansionSeed={...seed,saved:[expansion.shortened],pinnedId:expansion.shortened.id,history:expansion.history};
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},expansionSeed);
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await openProgram();
 const expansionBefore=await store(),expandCard='#pv-day-'+expansion.day.id;
 const expandMore='[aria-label="More options for '+EX_BY_ID[expansion.added].name+'"]';
 const shortLength=expansion.day.exercises.length-1;
 assert.equal(shellDayForWeek(expansionBefore.saved[0],expansion.day,2).exercises.length,shortLength);
 await openReview();
 assert.deepEqual(stable(await store()),stable(expansionBefore));
 await page.locator('[data-apply-program-review]').click();
 await page.waitForSelector('[data-program-review]',{hidden:true});
 await page.waitForFunction((id,key,n)=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.nextWeekPrescriptions?.[key]?.[2]?.rosterLength===n,{},expansion.shortened.id,expansion.day.id+':0',shortLength+1);
 const expandedSaved=await store(),ep=expandedSaved.saved[0];
 assert.deepEqual(shellDayForWeek(ep,expansion.day,2).exercises,shellDayForWeek(expansion.expected,expansion.day,2).exercises);
 assert.deepEqual(ep.days,expansion.shortened.days);
 assert.deepEqual(expandedSaved.history,expansionBefore.history);
 for(const [key,weeks] of Object.entries(expansion.shortened.nextWeekPrescriptions))if(weeks[1])assert.deepEqual(ep.nextWeekPrescriptions[key][1],weeks[1]);
 await page.reload({waitUntil:'networkidle0'});await openProgram();
 assert.deepEqual(stable(await store()),stable(expandedSaved));
 if(!await page.$(expandCard+' '+expandMore))await page.locator(expandCard+' .wpb-day-toggle').click();
 await page.waitForSelector(expandCard+' '+expandMore,{visible:true});
 assert.deepEqual(errors,[]);
 console.log('PASS real browser optimizer-driven roster expansion, unchanged issued week and history, cold reload and visible added exercise');
 await expandContext.close();

 // A real phone library batch: two eligible saved programs, each retaining
 // its own history and manual ownership, plus an explicitly blocked Endless plan.
 const batchContext=await browser.createBrowserContext();
 page=await batchContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 const cloneId=editedSource.id+'-batch-copy';
 const second={...structuredClone(editedSource),id:cloneId,name:'Second saved program'};
 const blocked={...structuredClone(editedSource),id:editedSource.id+'-endless',name:'Protected endless plan',programmingRefresh:{targetVersion:ENGINE_VERSION,firstWeek:1,scope:'remaining'},config:{...editedSource.config,endless:true}};
 const archived={id:'legacy-started-mobile',name:'Started older program',engineV:32,seed:original.seed,config:structuredClone(original.config),weeks:original.weeks,days:structuredClone(original.days),schedule:structuredClone(original.schedule),overrides:{[original.days[0].id+':0']:{rest:getNextShellCell(original,original.days[0],0,1).rest}}};
 const archiveHistory=completedHistory(original).filter(h=>h.weekIndex===1).map((h,i)=>({...h,id:'archive-history-'+i,programId:archived.id}));
 const batchSeed={...seed,saved:[editedSource,second,blocked,archived],history:[...history,...archiveHistory,...history.filter(h=>h.programId===editedSource.id).map((h,i)=>({...h,id:'batch-history-'+i,programId:cloneId}))]};
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},batchSeed);
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('[data-tab="plan"]').click();
 const clickLabel=async label=>{
   await page.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.getClientRects().length&&!b.disabled&&b.textContent.trim()===t),{timeout:120000},label);
   // Center the control and wait until it is the hit target: a fixed bar or a transient snackbar can sit
   // over it after a layout shift (CI fonts differ), and a coordinate click would then land on the overlay.
   for(const b of await page.$$('button'))if(await b.evaluate((el,t)=>el.getClientRects().length&&!el.disabled&&el.textContent.trim()===t,label)){
     await b.evaluate(el=>el.scrollIntoView({block:'center'}));
     await page.waitForFunction(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!hit&&el.contains(hit);},{timeout:30000},b);
     await b.click();return;}
   assert.fail('Missing button '+label);
 };
 // Review explanations are progressively disclosed. Open the actual summary
 // and verify the matching explanation becomes readable.
 const readReviewExplanation=async (summary,message)=>{
    try{
      await page.waitForFunction(({summary,message})=>[...document.querySelectorAll('[role="dialog"] details')]
        .some(d=>d.querySelector(':scope > summary')?.textContent.trim()===summary&&
          d.querySelector(':scope > p')?.textContent.includes(message)),{timeout:120000},{summary,message});
    }catch(error){
      const state=await page.evaluate(()=>[...document.querySelectorAll('[role="dialog"]')].map(d=>d.innerText));
      throw new Error('Expected optimization explanation '+summary+' / '+message+'; actual review: '+JSON.stringify(state),{cause:error});
    }
    const disclosure=await page.evaluateHandle(({summary,message})=>[...document.querySelectorAll('[role="dialog"] details')]
      .find(d=>d.querySelector(':scope > summary')?.textContent.trim()===summary&&d.querySelector(':scope > p')?.textContent.includes(message)),{summary,message});
    const details=disclosure.asElement();
    const control=await details.$(':scope > summary');
    assert.ok(await control.evaluate(el=>el.getClientRects().length>0),'Review disclosure is visible');
    if(!await details.evaluate(el=>el.open))await control.click();
    assert.equal(await details.evaluate(el=>el.open),true,'Review explanation can be expanded');
    assert.ok(await details.evaluate((el,message)=>el.innerText.includes(message),message),'Expanded review explains the actual operation');
    await control.dispose();await disclosure.dispose();
 };
 const batchBefore=await store();
 await page.waitForSelector('[data-testid="engine-upgrade-available"]',{visible:true});
 await press('[data-testid="engine-upgrade-available"]','Review upgrades');
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(batchBefore));
 assert.ok(await page.$('[data-testid="legacy-programs"]'),'Archived source has a visible optimization entry');
 await press('[data-testid="legacy-programs"]','Optimize programming');
 await clickLabel('Review available upgrades');
 await readReviewExplanation('Saves a separate copy','Creates a separate, unstarted optimized copy');
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('[role="dialog"] summary')).some(el=>el.textContent.startsWith('View copy changes')));
 await page.evaluate(()=>Array.from(document.querySelectorAll('[role="dialog"] summary')).find(el=>el.textContent.startsWith('View copy changes')).click());
 await page.waitForFunction(()=>document.body.innerText.includes('Previous physical loads'),{timeout:120000});
 await page.screenshot({path:'verification/1223-mobile-completed-program-optimization.png'});
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(batchBefore));
 await clickLabel('Upgrade all programming');
 await clickLabel('Review available upgrades');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Apply reviewed upgrades'),{timeout:120000});
 assert.deepEqual(stable(await store()),stable(batchBefore));
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(batchBefore));
 await clickLabel('Upgrade all programming');
 await clickLabel('Review available upgrades');
 // Force a quota failure on the actual reviewed batch write. A copy and
 // every refreshed program must be committed together, or none of them.
 await page.evaluate(()=>{
   const native=Storage.prototype.setItem;
   window.rejectBatchWrite=true;window.batchWriteAttempts=0;
   Storage.prototype.setItem=function(key,text){
     if(key==='wpb:v1'&&window.rejectBatchWrite&&JSON.parse(text).saved?.some(p=>p.optimizedCopyOf||p.layoutHistory?.[0]?.refreshBoundary)){
       window.batchWriteAttempts++;throw new DOMException('Simulated full storage','QuotaExceededError');
     }
     return native.call(this,key,text);
   };
 });
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction(()=>document.body.innerText.includes('Could not save the reviewed upgrades. Nothing changed.'),{timeout:120000});
 assert.ok(await page.evaluate(()=>window.batchWriteAttempts>0));
 assert.deepEqual(stable(await store()),stable(batchBefore));
 await page.evaluate(()=>{window.rejectBatchWrite=false;});
 await page.waitForSelector('[data-testid="optimization-outcome"]',{visible:true});
 assert.ok(await page.$eval('[data-testid="optimization-outcome"]',el=>el.innerText.includes('first affected week')&&el.innerText.includes('planned sets')));
 await page.screenshot({path:'verification/1223-mobile-bulk-optimization.png'});
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction(ids=>ids.every(id=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.layoutHistory?.[0]?.refreshBoundary),{timeout:120000},[editedSource.id,cloneId]);
 const batchAfter=await store();
 assert.deepEqual(batchAfter.history,batchBefore.history);
 assert.deepEqual(batchAfter.saved.find(p=>p.id===blocked.id),batchBefore.saved.find(p=>p.id===blocked.id));
 assert.deepEqual(batchAfter.saved.find(p=>p.id===archived.id),batchBefore.saved.find(p=>p.id===archived.id));
 const copies=batchAfter.saved.filter(p=>p.optimizedCopyOf?.sourceId===archived.id);
 assert.equal(copies.length,1);
 assert.notEqual(copies[0].id,archived.id);
 const copiedCell=getNextShellCell(copies[0],copies[0].days[0],0,1);
 assert.equal(copiedCell.rest,archived.overrides[original.days[0].id+':0'].rest);
 assert.equal(copiedCell.ownership.rest,'user');
 assert.equal(batchAfter.pinnedId,batchBefore.pinnedId);
 assert.deepEqual(batchAfter.perf,batchBefore.perf);
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(batchAfter));
 assert.deepEqual(errors,[]);
 await page.locator('[data-tab="plan"]').click();
 assert.equal(await page.$('[data-testid="engine-upgrade-available"]'),null,'The upgrade hint disappears once the only older plan has a reviewed copy');
 assert.equal(await page.$eval('[data-testid="legacy-programs"]',el=>Array.from(el.querySelectorAll('button')).some(b=>b.textContent.trim()==='Optimize programming')),false,'An already copied older plan must not offer another upgrade');
 assert.deepEqual(stable(await store()),stable(batchAfter));
 console.log('PASS real mobile started legacy copy and physical references, protected manual target, batch cancel, rejected write, atomic retry, duplicate refusal, blocked plan and cold reload');
 await batchContext.close();

 // Older Endless programs use the actual library Optimize entry, worker,
 // review and durable store. The fresh wave belongs to a separate copy.
 const continuousGenerated=generateNextProgramForShell({config:{...config,endless:true,weeks:5,deload:true},legacyExercises:EXERCISES,seed:265265,makeId:ids('phone-legacy-endless')}).program;
 const continuousLegacy={id:'phone-legacy-endless-source',name:'Older Endless plan',engineV:32,seed:continuousGenerated.seed,config:structuredClone(continuousGenerated.config),weeks:continuousGenerated.weeks,days:structuredClone(continuousGenerated.days),schedule:structuredClone(continuousGenerated.schedule)};
 const continuousHistory=completedHistory(continuousGenerated).filter(h=>h.weekIndex===1).map((h,i)=>({...h,id:'phone-endless-history-'+i,programId:continuousLegacy.id}));
 const continuousContext=await browser.createBrowserContext();
 page=await continuousContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
     {...seed,saved:[editedSource,continuousLegacy],history:[...history,...continuousHistory],pinnedId:editedSource.id});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('[data-tab="plan"]').click();
 const continuousBefore=await store();
 await press('[data-testid="legacy-programs"]','Optimize programming');
 await clickLabel('Review available upgrades');
 await readReviewExplanation('Saves a separate copy','Creates a separate, unstarted optimized copy');
 await page.waitForFunction(()=>document.body.innerText.includes('Earlier continuous waves remain under their original identity'),{timeout:120000});
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(continuousBefore));
 await press('[data-testid="legacy-programs"]','Optimize programming');
 await clickLabel('Review available upgrades');
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).saved.some(p=>p.optimizedCopyOf?.sourceId===id),{timeout:120000},continuousLegacy.id);
 const continuousAfter=await store(),continuousCopy=continuousAfter.saved.find(p=>p.optimizedCopyOf?.sourceId===continuousLegacy.id);
 assert.notEqual(continuousCopy.id,continuousLegacy.id);
 assert.equal(continuousCopy.config.endless,true);
 assert.equal(continuousCopy.config.deload,true);
 assert.equal(continuousAfter.pinnedId,continuousBefore.pinnedId);
 assert.deepEqual(continuousAfter.history,continuousBefore.history);
 assert.deepEqual(continuousAfter.saved.find(p=>p.id===continuousLegacy.id),continuousBefore.saved.find(p=>p.id===continuousLegacy.id));
 assert.ok(!continuousAfter.history.some(h=>h.programId===continuousCopy.id));
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(continuousAfter));
 assert.deepEqual(errors,[]);
 console.log('PASS actual mobile legacy Endless independent copy, review cancel, preserved recovery, history and active program, cold reload');
 await continuousContext.close();

 // Complete recovery rotation: current engine adoption under the original ID.
 // Exercise the real worker, library review, saved revision and cold reopen.
 const waveGenerated=generateNextProgramForShell({config:{...config,endless:true,weeks:5,deload:true,noSupersets:true},legacyExercises:EXERCISES,seed:265265,makeId:ids('phone-legacy-wave')}).program;
 const waveLegacy={id:'phone-legacy-wave-source',name:'Receipt backed Endless plan',engineV:33,seed:waveGenerated.seed,config:structuredClone(waveGenerated.config),weeks:waveGenerated.weeks,days:structuredClone(waveGenerated.days),schedule:structuredClone(waveGenerated.schedule)};
 const {snapshotIssuedShellRoster:legacyWaveReceipt}=await import('../modules/next-engine/shell-projection.js');
 const legacyWaveHistory=completedHistory({...waveGenerated,config:{...waveGenerated.config,weeks:6}}).map(h=>({...h,programId:waveLegacy.id,issuedRoster:{...legacyWaveReceipt(waveGenerated,waveGenerated.days.find(d=>d.id===h.dayId),h.weekIndex,EX_BY_ID),programId:waveLegacy.id}}));
 const legacyWaveContext=await browser.createBrowserContext();
 page=await legacyWaveContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
     {...seed,saved:[editedSource,waveLegacy],history:[...history,...legacyWaveHistory],pinnedId:editedSource.id});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('[data-tab="plan"]').click();
 const waveBefore=await store();
 await press('[data-testid="legacy-programs"]','Optimize programming');
 await clickLabel('Review available upgrades');
 await readReviewExplanation('Updates remaining training','Continues this Endless plan under its original identity');
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).saved.some(p=>p.id===id&&p.engineSource==='pursuit-next'),{timeout:120000},waveLegacy.id);
 const waveAfter=await store(),migrated=waveAfter.saved.find(p=>p.id===waveLegacy.id);
 assert.equal(migrated.optimizedCopyOf,undefined);
 assert.deepEqual(migrated.days,waveLegacy.days);
 assert.deepEqual(waveAfter.history,waveBefore.history);
 assert.deepEqual(nextSessionCursor(migrated,waveAfter.history),nextSessionCursor(waveLegacy,waveBefore.history));
 assert.equal(migrated.layoutHistory[0].refreshBoundary.waveHistoryKeys.length,legacyWaveHistory.length);
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(waveAfter));
 assert.deepEqual(errors,[]);
 console.log('PASS actual mobile chronological legacy Endless in-place migration and cold replay');
 await legacyWaveContext.close();

 // Started authored routine with exact historical receipts, original day IDs
 // and a partially completed week. Exercise the production worker, review,
 // atomic store transaction and cold rehydration on a phone viewport.
 const authoredGenerated=generateNextProgramForShell({config:{...config,weeks:1,noSupersets:true},legacyExercises:EXERCISES,seed:265265,makeId:ids('phone-authored-generator')}).program;
 const authored={id:'phone-authored-continuation',name:'Started authored routine',engineV:33,custom:true,seed:authoredGenerated.seed,
     config:structuredClone(authoredGenerated.config),weeks:1,days:structuredClone(authoredGenerated.days),
     schedule:structuredClone(authoredGenerated.schedule),overrides:{}};
 for(const day of authoredGenerated.days)for(let slot=0;slot<day.exercises.length;slot++){
     const c=getNextShellCell(authoredGenerated,day,slot,1);
     authored.overrides[day.id+':'+slot]={sets:c.sets,reps:c.reps,rir:c.rir,rest:c.rest,techOverride:c.tech??null,progressionStyle:c.progressionStyle};
 }
 const dayIds=new Map(authored.days.map((d,i)=>[d.id,'phone-authored-day-'+i]));
 authored.days=authored.days.map(d=>({...d,id:dayIds.get(d.id)}));
 authored.schedule=Object.fromEntries(Object.entries(authored.schedule).map(([k,id])=>[k,dayIds.get(id)]));
 authored.overrides=Object.fromEntries(Object.entries(authored.overrides).map(([k,v])=>{
     const old=[...dayIds.keys()].find(id=>k.startsWith(id+':'));
     return [dayIds.get(old)+k.slice(old.length),v];
 }));
 const authoredHistory=completedHistory(authoredGenerated).slice(0,1).map(h=>({...h,programId:authored.id,dayId:dayIds.get(h.dayId)}));
 const authoredContext=await browser.createBrowserContext();
 page=await authoredContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
     {...seed,saved:[editedSource,authored],history:[...history,...authoredHistory],pinnedId:editedSource.id});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('[data-tab="plan"]').click();
 const authoredBefore=await store();
 await clickLabel('Upgrade all programming');
 await clickLabel('Review available upgrades');
 await readReviewExplanation('Updates remaining training','Continues this authored program under its original identity');
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(authoredBefore));
 await clickLabel('Upgrade all programming');
 await clickLabel('Review available upgrades');
 await readReviewExplanation('Updates remaining training','Continues this authored program under its original identity');
 await page.evaluate(id=>{
     const native=Storage.prototype.setItem;window.rejectAuthoredWrite=true;window.authoredWriteAttempts=0;
     Storage.prototype.setItem=function(key,text){
         if(key==='wpb:v1'&&window.rejectAuthoredWrite&&JSON.parse(text).saved?.some(p=>p.id===id&&p.engineSource==='pursuit-next')){
             window.authoredWriteAttempts++;throw new DOMException('Simulated full storage','QuotaExceededError');
         }
         return native.call(this,key,text);
     };
 },authored.id);
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction(()=>document.body.innerText.includes('Could not save the reviewed upgrades. Nothing changed.'),{timeout:120000});
 assert.ok(await page.evaluate(()=>window.authoredWriteAttempts>0));
 assert.deepEqual(stable(await store()),stable(authoredBefore));
 await page.evaluate(()=>{window.rejectAuthoredWrite=false;});
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.engineSource==='pursuit-next',{timeout:120000},authored.id);
 const authoredAfter=await store(),upgraded=authoredAfter.saved.find(p=>p.id===authored.id);
 assert.equal(authoredAfter.saved.length,authoredBefore.saved.length);
 assert.equal(upgraded.optimizedCopyOf,undefined);
 assert.deepEqual(upgraded.days,authored.days);
 assert.deepEqual(upgraded.schedule,authored.schedule);
 assert.deepEqual(upgraded.layoutHistory[0].program,authoredBefore.saved.find(p=>p.id===authored.id));
 assert.deepEqual(authoredAfter.history,authoredBefore.history);
 assert.deepEqual(authoredAfter.perf,authoredBefore.perf);
 assert.equal(authoredAfter.pinnedId,authoredBefore.pinnedId);
 assert.deepEqual(nextSessionCursor(upgraded,authoredAfter.history),nextSessionCursor(authored,authoredBefore.history));
 for(const day of upgraded.days)for(let slot=0;slot<day.exercises.length;slot++){
     const c=getNextShellCell(upgraded,day,slot,1),prior=authored.overrides[day.id+':'+slot];
     assert.equal(c.sets,prior.sets);assert.equal(c.reps,prior.reps);assert.equal(c.rest,prior.rest);
     assert.ok(['sets','reps','rir','rest','tech','progressionStyle'].every(f=>c.ownership[f]==='user'));
 }
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(authoredAfter));
 assert.deepEqual(errors,[]);
 console.log('PASS actual mobile in-place authored continuation, calendar and manual targets, atomic failure/retry and cold reload');
 await authoredContext.close();

 // Verify the production phone workout issuance and finish path for a
 // registered custom movement with independent earlier physical history.
 const {EXERCISE_MAP}=await import('../modules/next-engine/exercise-db.js');
 const {snapshotIssuedShellRoster}=await import('../modules/next-engine/shell-projection.js');
 const {validIssuedRoster,nextWorkoutSuggestionForShell}=await import('../modules/next-engine/workout-history-adapter.js');
 const customProgram=structuredClone(original),customDay=customProgram.days[0],customKey=customDay.id+':0',priorId=customDay.exercises[0];
 const customId='phone-custom-physical-lift',customName='My custom physical lift';
 const customDef={...structuredClone(EXERCISE_MAP.get(customProgram.overrides[customKey].nextExerciseId)),id:customId,name:customName};
 const customLegacy={...structuredClone(EX_BY_ID[priorId]),id:customId,name:customName,custom:true};
 const catalog=[...EXERCISES,customLegacy];
 customProgram.nextEngine.request.customExercises=[customDef];
 customDay.exercises[0]=customId;
 customProgram.overrides[customKey]={...customProgram.overrides[customKey],legacyExerciseId:customId,nextExerciseId:customId};
 for(const cell of Object.values(customProgram.nextWeekPrescriptions[customKey]))cell.rosterIdentity={schemaVersion:1,legacyId:customId,exerciseId:customId};
 const customHistory=completedHistory(original).filter(h=>h.weekIndex===1);
 const previous=customHistory.find(h=>h.dayId===customDay.id);
 const receipt=snapshotIssuedShellRoster(customProgram,customDay,1,{...EX_BY_ID,[customId]:customLegacy});
 previous.issuedRoster=receipt;previous.perf[customId]={...previous.perf[priorId],prescription:receipt.slots[0].prescription};
 delete previous.perf[priorId];
 assert.equal(validIssuedRoster(customProgram,previous,customDay.id),true);
 assert.equal(nextSessionCursor(customProgram,customHistory).weekIndex,2);
 const customContext=await browser.createBrowserContext();
 page=await customContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
     {...seed,saved:[customProgram],history:customHistory.reverse(),custom:[customLegacy],pinnedId:customProgram.id,restAutoStart:false,warmupCard:false});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('.wpb-home-preview-action').click();
 await page.waitForSelector('.wpb-preview-start',{visible:true});
 assert.ok(await page.evaluate(name=>document.body.innerText.includes(name),customName));
 await page.locator('.wpb-preview-start').click();
 await page.waitForSelector('.wpb-workout');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('Feeling strong')));
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Feeling strong')).click());
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:live')||'null')?.data?.[0]?.id===id,{},customId);
 const issued=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:live')));
 assert.equal(issued.weekIndex,2);
 assert.equal(issued.dayId,customDay.id);
 const workingIndex=issued.data[0].sets.findIndex(s=>!s.warm&&!s.sub);
 assert.ok(workingIndex>=0);
 assert.ok(Number(issued.data[0].sets[workingIndex].weight)>0,'Custom historical load must reach the live working prescription');
 const row='[data-testid="set-0-'+workingIndex+'"]';
 await page.waitForSelector(row+' button[aria-label="Mark set done"]');
 await page.evaluate(sel=>document.querySelector(sel+' button[aria-label="Mark set done"]').click(),row);
 await page.waitForFunction(i=>JSON.parse(localStorage.getItem('wpb:live')).data[0].sets[i].done,{},workingIndex);
 await page.evaluate(()=>window.dispatchEvent(new Event('wpb:system-back')));
 await page.waitForSelector('.wpb-live-dock, [data-home-active-workout]');
 await page.reload({waitUntil:'networkidle0'});
 await page.waitForSelector('[data-home-active-workout] [aria-label="Resume workout"]');
 assert.equal(await page.$('.wpb-live-dock'),null,'Cold Today uses one resume surface');
 await page.locator('[data-home-active-workout] [aria-label="Resume workout"]').click();
 await page.waitForSelector('.wpb-workout');
 const resumed=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:live')));
 assert.equal(resumed.sessionId,issued.sessionId);
 assert.equal(resumed.data[0].id,customId);
 assert.equal(resumed.data[0].sets[workingIndex].done,true);
 await page.locator('button[aria-label="Finish workout"]').click();
 await clickLabel('Save & finish');
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).history.some(h=>h.id===id)&&!localStorage.getItem('wpb:live'),{},issued.sessionId);
 const customAfter=await store(),logged=customAfter.history.find(h=>h.id===issued.sessionId);
 assert.equal(logged.perf[customId].prescription.exerciseId,customId);
 assert.ok(logged.perf[customId].sets.some(s=>s.w>0&&s.r>0));
 assert.equal(validIssuedRoster(customAfter.saved[0],logged,customDay.id),true);
 const nextSuggestion=nextWorkoutSuggestionForShell(customAfter.saved[0],customAfter.history,catalog,customAfter.saved[0].days[0],0,3,'lb');
 assert.ok(nextSuggestion?.weight>0&&nextSuggestion.last);
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(customAfter));
 assert.deepEqual(errors,[]);
 console.log('PASS actual mobile custom exercise issuance, measured set, cold resume, finish receipt and subsequent history suggestion');
 await customContext.close();


 // Actual Auto Coach whole-cycle review on a phone. Mark an older saved
 // programming revision without changing the source snapshots or history.
 const cycleBuilt=generateNextCycleForShell({config,legacyExercises:EXERCISES,seed:265265,templateId:'auto_coach',makeId:ids('phone-whole-cycle')});
 const cyclePrograms=cycleBuilt.blocks.map(p=>({...p,programmingRefresh:{targetVersion:'previous-policy',firstWeek:1,scope:'remaining'}}));
 const cycleHistory=completedHistory(cyclePrograms[0]).filter(h=>h.weekIndex===1).reverse();
 const cycleContext=await browser.createBrowserContext();
 page=await cycleContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
     {...seed,saved:cyclePrograms,cycles:[cycleBuilt.cycle],history:cycleHistory,pinnedId:cyclePrograms[0].id});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('[data-tab="plan"]').click();
 const cycleBefore=await store();
 await clickLabel('Optimize cycle');
 await clickLabel('Review available upgrades');
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(cycleBefore));
 await clickLabel('Optimize cycle');
 await clickLabel('Review available upgrades');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Apply reviewed upgrades'),{timeout:120000});
 await page.waitForSelector('[data-testid="optimization-outcome"]',{visible:true});
 await page.screenshot({path:'verification/1223-mobile-auto-coach-cycle-optimization.png'});
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction(ids=>ids.every(id=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.layoutHistory?.[0]?.refreshBoundary),{timeout:120000},cyclePrograms.map(p=>p.id));
 const cycleAfter=await store();
 assert.deepEqual(cycleAfter.history,cycleBefore.history);
 assert.deepEqual(cycleAfter.cycles,cycleBefore.cycles);
 assert.equal(cycleAfter.pinnedId,cycleBefore.pinnedId);
 assert.deepEqual(cycleAfter.perf,cycleBefore.perf);
 assert.equal(cycleAfter.saved.length,cycleBefore.saved.length);
 for(const source of cycleBefore.saved){
     const next=cycleAfter.saved.find(p=>p.id===source.id);
     assert.equal(next.cycleId,source.cycleId);
     assert.equal(next.cycleIndex,source.cycleIndex);
     assert.notEqual(next.programmingRefresh.targetVersion,'previous-policy');
     if(source.id===cyclePrograms[0].id)for(const key of Object.keys(source.nextWeekPrescriptions))
         assert.deepEqual(next.nextWeekPrescriptions[key][1],source.nextWeekPrescriptions[key][1]);
 }
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(cycleAfter));
 await page.locator('[data-tab="plan"]').click();
 assert.equal(await page.$('[aria-label^="Optimize "]'),null,'fully optimized cycle no longer advertises another upgrade');
 assert.equal(await page.$('[data-testid="engine-upgrade-available"]'),null);
 await page.locator('.hp-open').click();
 await page.waitForSelector('[data-auto-coach-dashboard]',{visible:true});
 assert.equal(await page.$('[data-testid="optimize-programming"]'),null,'Auto Coach cycle detail no longer offers a current-version optimization');
 assert.ok(await page.$('[data-testid="restart-optimized-cycle"]'),'Independent Week 1 restart remains available');
 assert.deepEqual(errors,[]);
 console.log('PASS actual mobile whole Auto Coach optimization, atomic block identities, issued week, history, owner and cold reload');
 await cycleContext.close();

 // Fresh cycle restart is a separate real Cycle Detail journey. Do not
 // substitute an in-place optimization or independent block copies.
 for(const width of [320,393]){
     const freshContext=await browser.createBrowserContext();
     page=await freshContext.newPage();page.on('pageerror',e=>errors.push(e.message));
     await page.setViewport({width,height:852,isMobile:true,hasTouch:true});
     await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
     await page.setBypassServiceWorker(true);
     await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
         {...seed,saved:cyclePrograms,cycles:[cycleBuilt.cycle],history:cycleHistory,pinnedId:cyclePrograms[0].id});
     await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
     const openRestart=async()=>{
         await page.locator('[data-tab="plan"]').click();
         await page.locator('.hp-open').click();
         await page.locator('[data-testid="restart-optimized-cycle"]').click();
         await page.waitForSelector('[role="dialog"][aria-label="Optimized cycle from Week 1"]',{visible:true});
     };
     await openRestart();
     const freshBefore=await store();
     const dialog='[role="dialog"][aria-label="Optimized cycle from Week 1"]';
     await page.$eval(dialog,el=>[...el.querySelectorAll('summary')].find(s=>s.textContent.startsWith('Keep exercises ·')).click());
     await page.$eval(dialog,el=>el.querySelector('summary[data-retention-day]').click());
     const selected=await page.$eval(dialog,el=>[...el.querySelectorAll('button[aria-label^="Keep "]')].find(b=>b.getClientRects().length).getAttribute('aria-label'));
     await page.locator(dialog+' button[aria-label="'+selected+'"]').click();
     assert.equal(await page.$eval(dialog+' button[aria-label="'+selected+'"]',b=>b.getAttribute('aria-pressed')),'true');
     await page.screenshot({path:'verification/fresh-cycle-retention-'+width+'-phone.png'});
     await clickLabel('Review fresh cycle');
     await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle')||
         !!document.querySelector('[role="dialog"][aria-label="Optimized cycle from Week 1"] [role="alert"]'),{timeout:120000});
     assert.ok(await page.$eval(dialog,el=>[...el.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle')),await page.$eval(dialog,el=>el.innerText));
     assert.match(await page.$eval(dialog,el=>el.innerText),/All phases reviewed/);
     assert.match(await page.$eval(dialog,el=>el.innerText),/Kept by your choice:/);
     const layout=await page.$eval(dialog,el=>{const foot=el.querySelector('.wpb-program-revision-footer').getBoundingClientRect();return {fits:el.scrollWidth<=el.clientWidth+1,footer:foot.bottom<=innerHeight+1};});
     assert.ok(layout.fits&&layout.footer,JSON.stringify(layout));
     await page.screenshot({path:'verification/fresh-cycle-review-'+width+'-phone.png'});
     assert.deepEqual(stable(await store()),stable(freshBefore),'Preview does not mutate the original');
     if(width===320){
         await clickLabel('Keep current programming');
         assert.deepEqual(stable(await store()),stable(freshBefore));
         await page.locator('[data-testid="restart-optimized-cycle"]').click();
         await clickLabel('Review fresh cycle');
         await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle'),{timeout:120000});
     }else{
         await page.evaluate(()=>{
             const original=Storage.prototype.setItem;window.rejectFreshCycle=true;
             Storage.prototype.setItem=function(key,value){
                 if(key==='wpb:v1'&&window.rejectFreshCycle&&JSON.parse(value).cycles?.length>1)
                     throw new DOMException('Simulated full storage','QuotaExceededError');
                 return original.call(this,key,value);
             };
         });
         await clickLabel('Save optimized cycle');
         await page.waitForFunction(()=>document.body.innerText.includes('Could not save the reviewed cycle. Nothing changed.'),{timeout:120000});
         assert.deepEqual(stable(await store()),stable(freshBefore));
         await page.evaluate(()=>{window.rejectFreshCycle=false;});
     }
     await clickLabel('Save optimized cycle');
     await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wpb:v1')).cycles?.length===2,{timeout:120000});
     const freshAfter=await store(),copy=freshAfter.cycles.find(c=>c.optimizedCopyOf?.sourceId===cycleBuilt.cycle.id);
     assert.ok(copy);assert.equal(copy.activeBlock,0);assert.equal(copy.startedAt,null);
     assert.deepEqual(freshAfter.cycles.find(c=>c.id===cycleBuilt.cycle.id),freshBefore.cycles[0]);
     assert.deepEqual(freshAfter.history,freshBefore.history);assert.deepEqual(freshAfter.perf,freshBefore.perf);
     assert.equal(freshAfter.pinnedId,freshBefore.pinnedId);
     assert.equal(freshAfter.saved.length,freshBefore.saved.length*2);
     for(const original of freshBefore.saved)assert.deepEqual(freshAfter.saved.find(p=>p.id===original.id),original);
     assert.ok(copy.blockIds.every((id,i)=>freshAfter.saved.some(p=>p.id===id&&p.cycleId===copy.id&&p.cycleIndex===i&&p.optimizedCopyOf.sourceId===cycleBuilt.cycle.blockIds[i])));
     await page.reload({waitUntil:'networkidle0'});
     assert.deepEqual(stable(await store()),stable(freshAfter));
     await openRestart();
     assert.ok(await page.$eval(dialog,el=>[...el.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Review fresh cycle')),await page.$eval(dialog,el=>el.innerText));
     assert.doesNotMatch(await page.$eval(dialog,el=>el.innerText),/already exists/);
     if(width===393){
         await clickLabel('Review fresh cycle');
         await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle'),{timeout:120000});
         await clickLabel('Save optimized cycle');
         await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wpb:v1')).cycles?.length===3,{timeout:120000});
         const repeated=await store();
         const second=repeated.cycles.find(c=>c.id!==copy.id&&c.optimizedCopyOf?.sourceId===cycleBuilt.cycle.id);
         assert.ok(second);
         assert.equal(second.activeBlock,0);assert.equal(second.startedAt,null);
         assert.deepEqual(repeated.history,freshAfter.history);
         assert.deepEqual(repeated.perf,freshAfter.perf);
         assert.equal(repeated.pinnedId,freshAfter.pinnedId);
         for(const original of freshAfter.saved)assert.deepEqual(repeated.saved.find(p=>p.id===original.id),original);
         for(const owner of freshAfter.cycles)assert.deepEqual(repeated.cycles.find(c=>c.id===owner.id),owner);
         await page.reload({waitUntil:'networkidle0'});
         assert.deepEqual(stable(await store()),stable(repeated));
         assert.notEqual(copy.name,second.name);
         // Open the ACTUAL saved optimized copy in a separate cold mobile
         // context. The seed changes only which plan is displayed, not any
         // prescriptions, ownership, history or previously saved copy.
         const copyContext=await browser.createBrowserContext();
         const originalPage=page;
         try{
             page=await copyContext.newPage();
             page.on('pageerror',e=>errors.push(e.message));
             await page.setViewport({width,height:852,isMobile:true,hasTouch:true});
             await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
             await page.setBypassServiceWorker(true);
             await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
                 {...repeated,pinnedId:copy.blockIds[0]});
             await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
             for(let round=0;round<2;round++){
                 const before=await store();
                 await openRestart();
                 assert.ok((await page.$eval(dialog,el=>el.innerText)).includes(copy.name));
                 assert.ok(await page.$eval(dialog,el=>[...el.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Review fresh cycle')),await page.$eval(dialog,el=>el.innerText));
                 assert.doesNotMatch(await page.$eval(dialog,el=>el.innerText),/already exists/);
                 if(round===1)await page.screenshot({path:'verification/fresh-cycle-copy-of-copy-393-phone.png'});
                 await clickLabel('Review fresh cycle');
                 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle')||!!document.querySelector('[role="dialog"][aria-label="Optimized cycle from Week 1"] [role="alert"]'),{timeout:120000});
                 assert.ok(await page.$eval(dialog,el=>[...el.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle')),await page.$eval(dialog,el=>el.innerText));
                 await clickLabel('Save optimized cycle');
                 await page.waitForFunction(n=>JSON.parse(localStorage.getItem('wpb:v1')).cycles?.length===n,{timeout:120000},before.cycles.length+1);
                 const after=await store();
                 const child=after.cycles.find(c=>!before.cycles.some(old=>old.id===c.id));
                 assert.equal(child.optimizedCopyOf.sourceId,copy.id);
                 assert.equal(child.activeBlock,0);
                 assert.equal(child.startedAt,null);
                 assert.equal(child.onComplete,copy.onComplete);
                 assert.deepEqual(child.nextEngineCycle.autoCoach,copy.nextEngineCycle.autoCoach);
                 assert.equal(child.adaptTrainingSplit,copy.adaptTrainingSplit);
                 assert.equal(child.adaptExercises,copy.adaptExercises);
                 assert.deepEqual(child.blockMeta.map(m=>[m.phase,m.weeks]),copy.blockMeta.map(m=>[m.phase,m.weeks]));
                 assert.ok(!before.cycles.some(c=>c.name===child.name));
                 assert.equal(after.pinnedId,before.pinnedId);
                 assert.deepEqual(after.history,before.history);
                 assert.deepEqual(after.perf,before.perf);
                 for(const old of before.saved)assert.deepEqual(after.saved.find(p=>p.id===old.id),old);
                 for(const old of before.cycles)assert.deepEqual(after.cycles.find(c=>c.id===old.id),old);
                 await page.reload({waitUntil:'networkidle0'});
                 assert.deepEqual(stable(await store()),stable(after));
             }
             console.log('PASS actual mobile repeat restart of an optimized Auto Coach copy with an existing child, retained coaching settings and cold reload');
         }finally{
             await copyContext.close();
             page=originalPage;
         }
     }else{
         await clickLabel('Keep current programming');
         assert.deepEqual(stable(await store()),stable(freshAfter));
     }
     await freshContext.close();
 }
 console.log('PASS actual mobile whole-cycle fresh restart: preview/cancel, atomic failure/retry, original history and cold reload');

 // Production mobile journey for the anonymized legacy first-block cycle.
 // Use the same fixture as the source contract, and the real generation,
 // review, persistence and earlier-layout UI rather than an injected result.
 const {defectiveLegacyCycleFixture,contractedForecastFixture}=await import('./legacy-custom-cycle-fixture.mjs');
 const legacyFixture=contractedForecastFixture(defectiveLegacyCycleFixture());
 const legacyId=legacyFixture.source.id;
 const legacyCycleContext=await browser.createBrowserContext();
 page=await legacyCycleContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
     {...seed,saved:[legacyFixture.source,...legacyFixture.future],cycles:[legacyFixture.owner],
         history:legacyFixture.history,pinnedId:legacyId});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('[data-tab="plan"]').click();
 const legacyBefore=await store();
 // Exercise the reported real navigation routes before the existing apply journey.
 await page.locator('.hp-open').click();
 await page.waitForSelector('.wpb-cycle-detail',{visible:true});
 await page.locator('.wpb-cycle-detail [data-testid="optimize-programming"]').click();
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.getClientRects().length&&!b.disabled&&b.textContent.trim()==='Review available upgrades'));
 await clickLabel('Keep current programming');
 await page.locator('.wpb-cycle-block-row[data-state="active"]').click();
 await page.waitForSelector('.wpb-plan-view',{visible:true});
 await page.locator('.wpb-plan-open-program').click();
 await page.waitForSelector('button[title="Program details"]',{visible:true});
 await page.locator('[data-testid="optimize-programming"]').click();
 await page.waitForFunction(()=>document.body.innerText.includes('linked cycle')&&[...document.querySelectorAll('button')].some(b=>b.getClientRects().length&&!b.disabled&&b.textContent.trim()==='Review available upgrades'));
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(legacyBefore));
 await page.locator('[aria-label^="Part of cycle"]').click();
 await page.waitForSelector('.wpb-cycle-detail',{visible:true});
 await page.locator('.wpb-cycle-detail [aria-label="Switch program"]').click();
 await page.waitForSelector('.wpb-switcher-sheet',{visible:true});
 await clickLabel('Done');
 // Cycle detail is a pushed screen without the root tab bar. Cold-open
 // the root to exercise cancellation persistence before the apply journey.
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(legacyBefore));
 await page.locator('[data-tab="plan"]').click();
 console.log('PASS legacy mobile editor and cycle detail Optimize entry routes; switcher opens directly');
 const legacyReview=async()=>{
     await clickLabel('Optimize cycle');
     await clickLabel('Review available upgrades');
     await readReviewExplanation('Updates remaining training','Continues the same custom cycle block');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Apply reviewed upgrades'),{timeout:120000});
 };
 await clickLabel('Optimize cycle');
 await page.evaluate(()=>[...document.querySelectorAll('summary')].find(s=>s.textContent.startsWith('Keep exercises ·')).click());
 await page.evaluate(()=>[...document.querySelectorAll('summary[data-retention-day]')].find(s=>s.textContent.startsWith('Upper ·')).click());
 await page.locator('[aria-label="Keep Seated Dumbbell Lateral Raise on Upper"]').click();
 await page.waitForFunction(()=>document.body.innerText.includes("1 exercise choice selected to keep")&&[...document.querySelectorAll("summary[data-retention-day]")].some(s=>/^Upper · 1\//.test(s.textContent)));
 assert.equal(await page.$eval('[aria-label="Keep Seated Dumbbell Lateral Raise on Upper"]',el=>el.getAttribute("aria-pressed")),"true");
 await clickLabel('Review available upgrades');
 // A terminal refusal is an immediate failure, not a worker timeout.
 // Continue to require the same positive retention evidence; do not accept
 // a blocked review or change the existing deadline for real calculation.
 try{
     await page.waitForFunction(()=>{
         const text=document.querySelector('[role="dialog"][aria-label="Optimize programming"]')?.innerText??document.body.innerText;
         return text.includes('Kept by your choice: Upper · Seated Dumbbell Lateral Raise')||
             (text.includes('No upgrades can be applied yet')&&text.includes('Whole-cycle upgrade unavailable:'));
     },{timeout:120000});
     const reviewText=await page.evaluate(()=>document.querySelector('[role="dialog"][aria-label="Optimize programming"]')?.innerText??document.body.innerText);
     assert.ok(reviewText.includes('Kept by your choice: Upper · Seated Dumbbell Lateral Raise')&&
         !reviewText.includes('Whole-cycle upgrade unavailable:'),'Retained-exercise cycle review must succeed');
 }catch(error){
     const reviewText=await page.evaluate(()=>document.querySelector('[role="dialog"][aria-label="Optimize programming"]')?.innerText??document.body.innerText);
     throw new Error('Retained-exercise cycle review did not complete: '+reviewText.slice(0,6000),{cause:error});
 }
 await clickLabel('Change exercises to keep');
 await page.waitForFunction(()=>document.body.innerText.includes('1 selected'));
 await page.evaluate(()=>[...document.querySelectorAll('summary')].find(s=>s.textContent.startsWith('Keep exercises ·')).click());
 await page.evaluate(()=>[...document.querySelectorAll('summary[data-retention-day]')].find(s=>s.textContent.startsWith('Upper ·')).click());
 await page.locator('[aria-label="Keep Seated Dumbbell Lateral Raise on Upper"]').click();
 await clickLabel('Review available upgrades');
 await readReviewExplanation('Updates remaining training','Continues the same custom cycle block');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Apply reviewed upgrades'),{timeout:120000});
 const continuation=await page.waitForSelector('[data-testid="continuation-outcome"]',{visible:true});
 assert.ok(await continuation.evaluate(el=>el.innerText.includes('Update this block')&&el.innerText.includes('41 completed workouts retained')&&el.innerText.includes('Weeks 9–10')));
 assert.ok(!(await continuation.evaluate(el=>el.innerText.includes('View copy changes'))),'In-place continuation is not labeled a copy');
 await continuation.evaluate(el=>[...el.querySelectorAll('summary')].find(s=>s.textContent.startsWith('Week 9')).click());
 assert.ok(await continuation.evaluate(el=>el.innerText.includes('Hammer Curl + Reverse EZ-Bar Curl finisher kept')));
 const geometry=await page.evaluate(()=>{
     const dialog=document.querySelector('[role="dialog"][aria-label="Optimize programming"]');
     const heading=dialog.querySelector('.wpb-session-dialog-heading'),body=dialog.querySelector('.wpb-plan-changes-body'),footer=dialog.querySelector('.wpb-program-revision-footer');
     const before=heading.getBoundingClientRect().top;body.scrollTop=body.scrollHeight;
     return {headingStable:Math.abs(heading.getBoundingClientRect().top-before)<1,bodyScrollable:body.scrollHeight>body.clientHeight,footerVisible:footer.getBoundingClientRect().bottom<=innerHeight+1};
 });
 assert.ok(geometry.headingStable&&geometry.bodyScrollable&&geometry.footerVisible,JSON.stringify(geometry));
 await page.screenshot({path:'verification/optimize-legacy-review-mobile.png'});
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(legacyBefore));
 await legacyReview();
 await page.evaluate(id=>{
     const native=Storage.prototype.setItem;window.rejectLegacyCycleWrite=true;window.legacyCycleAttempts=0;
     Storage.prototype.setItem=function(key,text){
         if(key==='wpb:v1'&&window.rejectLegacyCycleWrite&&JSON.parse(text).saved?.some(p=>p.id===id&&p.engineSource==='pursuit-next')){
             window.legacyCycleAttempts++;throw new DOMException('Simulated full storage','QuotaExceededError');
         }
         return native.call(this,key,text);
     };
 },legacyId);
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction(()=>document.body.innerText.includes('Could not save the reviewed upgrades. Nothing changed.'),{timeout:120000});
 assert.ok(await page.evaluate(()=>window.legacyCycleAttempts>0));
 assert.deepEqual(stable(await store()),stable(legacyBefore));
 await page.evaluate(()=>{window.rejectLegacyCycleWrite=false;});
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction(id=>{
     const data=JSON.parse(localStorage.getItem('wpb:v1'));
     return data.saved.find(p=>p.id===id)?.engineSource==='pursuit-next'&&
         data.saved.filter(p=>p.id!==id).every(p=>p.programmingRefresh?.targetVersion!=='0.0.1');
 },{timeout:120000},legacyId);
 const legacyAfter=await store(),legacyMigrated=legacyAfter.saved.find(p=>p.id===legacyId);
 assert.equal(legacyMigrated.config.days,5);assert.equal(legacyMigrated.config.split,'ulppl');
 assert.equal(legacyAfter.cycles[0].blockMeta[0].weeks,10);
 assert.equal(legacyAfter.cycles[0].nextEngineCycle.plannedBlocks[0].weeks,10);
 assert.equal(legacyMigrated.nextEngine.legacyMeasuredHistory.occurrences.length,41);
 const {assertForecastPredecessorContinuity}=await import('../modules/next-engine/cycle-runtime-adapter.js');
 let previousForecast=legacyMigrated;
 for(const id of legacyAfter.cycles[0].blockIds.slice(1)){
     const repaired=legacyAfter.saved.find(p=>p.id===id),old=legacyBefore.saved.find(p=>p.id===id);
     const volumes=assertForecastPredecessorContinuity(previousForecast,repaired,EXERCISES);
     assert.equal(volumes.length,repaired.config.weeks);
     if(repaired.nextEngine.program.phase==='strength_accumulation'){
         const contracted=old.days.find(d=>d.exercises.length===2&&/push/i.test(d.label))??old.days.find(d=>d.exercises.length===2);
         assert.ok(contracted);
         assert.ok(repaired.days.find(d=>d.id===contracted.id).exercises.length>=3);
     }
     const exerciseDose=volumes.map((sets,i)=>{
         const snapshot=captureShellVolumeSnapshot(repaired,i+1,EXERCISES);
         assert.ok(snapshot&&!snapshot.missing);
         const accessories=snapshot.sessions.flatMap(s=>s.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.role)));
         assert.ok(snapshot.sessions.every(s=>s.estimatedMinutes<=s.maxMinutes));
         return {week:i+1,sets,single:accessories.filter(e=>e.sets===1).length,multi:accessories.filter(e=>e.sets>=2).length};
     });
     if(repaired.nextEngine.program.phase==='peak'&&exerciseDose.length>=2){
         assert.ok(exerciseDose[0].multi>=exerciseDose[0].single);
         const last=exerciseDose.at(-1);
         assert.ok(last.multi>=Math.ceil((last.multi+last.single)/3));
         assert.ok(last.sets<exerciseDose[0].sets);
     }
     console.log('MOBILE_FORECAST_REPAIR '+JSON.stringify({phase:repaired.nextEngine.program.phase,volumes,exerciseDose,days:repaired.days.map(d=>[d.label,d.exercises.length])}));
     previousForecast=repaired;
 }
 const upper=legacyFixture.source.days[0],pull=legacyFixture.source.days[3];
 assert.deepEqual(shellDayForWeek(legacyMigrated,upper,9).exercises,upper.exercises);
 const repairedPull=shellDayForWeek(legacyMigrated,pull,9);
 assert.ok(repairedPull.exercises.includes('hammer')&&repairedPull.exercises.at(-1)==='reverse-curl');
 assert.equal(getNextShellCell(legacyMigrated,pull,repairedPull.exercises.indexOf('reverse-curl'),9).ownership.sets,'user');
 assert.equal(shellDayForWeek(legacyMigrated,upper,10).exercises.filter(id=>['cable-lat-raise','seated-db-lat-raise'].includes(id)).length,1);
 assert.deepEqual(shellDayForWeek(legacyMigrated,upper,11).exercises,upper.exercises);
 assert.deepEqual(legacyAfter.history,legacyBefore.history);
 assert.deepEqual(legacyAfter.perf,legacyBefore.perf);
 assert.equal(legacyAfter.saved.length,legacyBefore.saved.length);
 assert.equal(legacyAfter.pinnedId,legacyBefore.pinnedId);
 assert.deepEqual(nextSessionCursor(legacyMigrated,legacyAfter.history),nextSessionCursor(legacyFixture.source,legacyBefore.history));
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(legacyAfter));
 // The library's cycle heading opens CycleDetail, not ProgramView.
 // Navigate through the current block exactly as a lifter would.
 await page.locator('[data-tab="plan"]').click();
 await page.locator('.hp-open').click();
 await page.locator('.wpb-cycle-block-row[data-state="active"]').click();
 await page.waitForSelector('.wpb-plan-view',{visible:true});
 await page.locator('.wpb-plan-open-program').click();
 await page.waitForSelector('button[title="Program details"]',{visible:true});
 await page.locator('button[title="Program details"]').click();
 await page.locator('[data-restore-program-layout="0"]').click();
 await page.waitForSelector('[data-program-review]',{visible:true});
 await page.locator('[data-apply-program-review]').click();
 await page.waitForSelector('[data-program-review]',{hidden:true});
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.engineSource!=='pursuit-next',{timeout:120000},legacyId);
 const legacyUndone=await store();
 assert.deepEqual(legacyUndone.cycles,legacyBefore.cycles);
 assert.deepEqual(legacyUndone.history,legacyBefore.history);
 assert.deepEqual(legacyUndone.saved.filter(p=>p.id!==legacyId),legacyAfter.saved.filter(p=>p.id!==legacyId));
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(legacyUndone));
 assert.deepEqual(errors,[]);
 console.log('PASS actual mobile legacy cycle optimization: atomic current/future upgrades, failure/retry, cold persistence and protected cycle-owner undo');
 await legacyCycleContext.close();

 // Restart the actual saved result of the migrated custom journey in a
 // separate mobile context. The old owner's undo journey above remains
 // independent, and the copy cannot borrow its original measurements.
 const migratedRestartContext=await browser.createBrowserContext();
 page=await migratedRestartContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},legacyAfter);
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('[data-tab="plan"]').click();
 await page.locator('.hp-open').click();
 await page.locator('[data-testid="restart-optimized-cycle"]').click();
 const restartDialog='[role="dialog"][aria-label="Optimized cycle from Week 1"]';
 await page.waitForSelector(restartDialog,{visible:true});
 const migratedBefore=await store();
 await page.$eval(restartDialog,el=>[...el.querySelectorAll('summary')].find(s=>s.textContent.startsWith('Keep exercises ·')).click());
 await page.$eval(restartDialog,el=>[...el.querySelectorAll('summary[data-retention-day]')].find(s=>s.textContent.startsWith('Upper ·')).click());
 await page.locator(restartDialog+' [aria-label="Keep Seated Dumbbell Lateral Raise on Upper"]').click();
 await clickLabel('Review fresh cycle');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle')||
     !!document.querySelector('[role="dialog"][aria-label="Optimized cycle from Week 1"] [role="alert"]'),{timeout:120000});
 assert.ok(await page.$eval(restartDialog,el=>[...el.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle')),await page.$eval(restartDialog,el=>el.innerText));
 assert.deepEqual(stable(await store()),stable(migratedBefore));
 await page.screenshot({path:'verification/migrated-custom-fresh-cycle-review-393-phone.png'});
 await clickLabel('Save optimized cycle');
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wpb:v1')).cycles?.length===2,{timeout:120000});
 const migratedCopied=await store(),newCycle=migratedCopied.cycles.find(c=>c.optimizedCopyOf?.sourceId===migratedBefore.cycles[0].id);
 assert.ok(newCycle);assert.equal(newCycle.startedAt,null);assert.equal(newCycle.activeBlock,0);
 assert.deepEqual(migratedCopied.history,migratedBefore.history);
 assert.deepEqual(migratedCopied.perf,migratedBefore.perf);
 assert.equal(migratedCopied.pinnedId,migratedBefore.pinnedId);
 assert.deepEqual(migratedCopied.cycles.find(c=>c.id===migratedBefore.cycles[0].id),migratedBefore.cycles[0]);
 for(const old of migratedBefore.saved)assert.deepEqual(migratedCopied.saved.find(p=>p.id===old.id),old);
 const newEntry=migratedCopied.saved.find(p=>p.id===newCycle.blockIds[0]);
 assert.equal(newEntry.config.weeks,10);
 assert.equal(newEntry.nextEngine.legacyMeasuredHistory,undefined);
 assert.equal(newEntry.layoutHistory,undefined);
 assert.equal(nextSessionCursor(newEntry,migratedCopied.history).weekIndex,1);
 for(let w=1;w<=10;w++){
     const upper=shellDayForWeek(newEntry,newEntry.days[0],w),pull=shellDayForWeek(newEntry,newEntry.days[3],w);
     assert.ok(upper.exercises.includes('seated-db-lat-raise')&&!upper.exercises.includes('cable-lat-raise'));
     assert.ok(pull.exercises.includes('hammer')&&pull.exercises.at(-1)==='reverse-curl');
     assert.equal(getNextShellCell(newEntry,pull,pull.exercises.indexOf('reverse-curl'),w).ownership.sets,'user');
 }
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(migratedCopied));
 assert.deepEqual(errors,[]);
 await migratedRestartContext.close();
 console.log('PASS migrated custom whole-cycle fresh restart in actual mobile browser, original history and identity unchanged');

 // The separate SekuFit-shaped fixture reproduces the 10/5/3 mixed
 // roadmap, stale configuration and adaptive split preference. Exercise
 // both operations through the actual UI, not through injected review data.
 {
     const fixture=contractedForecastFixture(defectiveLegacyCycleFixture({sekufitShape:true}));
     const mobileContext=await browser.createBrowserContext();
     try{
         page=await mobileContext.newPage();
         page.on('pageerror',e=>errors.push(e.message));
         await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
         await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
         await page.setBypassServiceWorker(true);
         await page.evaluateOnNewDocument(input=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(input));sessionStorage.setItem('refresh-seeded','1');}},
             {...seed,saved:[fixture.source,...fixture.future],cycles:[fixture.owner],history:fixture.history,pinnedId:fixture.source.id});
         await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
         const original=await store();
         await page.locator('[data-tab="plan"]').click();
         await clickLabel('Optimize cycle');
         await clickLabel('Review available upgrades');
         await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.getClientRects().length&&!b.disabled&&b.textContent.trim()==='Apply reviewed upgrades'),{timeout:120000});
         assert.deepEqual(stable(await store()),stable(original),'Review must not modify the stored cycle');
         await page.screenshot({path:'verification/sekufit-mixed-optimize-393-phone.png'});
         await clickLabel('Apply reviewed upgrades');
         await page.waitForFunction(id=>{
             const d=JSON.parse(localStorage.getItem('wpb:v1'));
             return d.saved.find(p=>p.id===id)?.engineSource==='pursuit-next'&&
                 d.saved.filter(p=>p.id!==id).every(p=>p.programmingRefresh?.targetVersion!=='0.0.1');
         },{timeout:120000},fixture.source.id);
         const upgraded=await store();
         const owner=upgraded.cycles.find(c=>c.id===fixture.owner.id);
         const upgradedBlocks=owner.blockIds.map(id=>upgraded.saved.find(p=>p.id===id));
         assert.deepEqual(owner.blockIds,fixture.owner.blockIds);
         assert.equal(owner.adaptTrainingSplit,true);
         assert.equal(owner.adaptExercises,true);
         assert.deepEqual(upgradedBlocks.map(p=>p.config.weeks),[10,5,3]);
         assert.deepEqual(upgradedBlocks.slice(1).map(p=>p.config.split),['pplul','full_body']);
         assert.deepEqual(upgraded.history,original.history);
         assert.equal(upgraded.pinnedId,original.pinnedId);
         assert.equal(nextSessionCursor(upgradedBlocks[0],upgraded.history).weekIndex,9);
         for(let i=1;i<upgradedBlocks.length;i++)assertForecastPredecessorContinuity(upgradedBlocks[i-1],upgradedBlocks[i],EXERCISES);
         await page.reload({waitUntil:'networkidle0'});
         assert.deepEqual(stable(await store()),stable(upgraded));
         await page.locator('[data-tab="plan"]').click();
         await page.locator('.hp-open').click();
         await page.locator('[data-testid="restart-optimized-cycle"]').click();
         const dialog='[role="dialog"][aria-label="Optimized cycle from Week 1"]';
         await page.waitForSelector(dialog,{visible:true});
         await page.$eval(dialog,el=>[...el.querySelectorAll('summary')].find(s=>s.textContent.startsWith('Keep exercises ·')).click());
         await page.$eval(dialog,el=>[...el.querySelectorAll('summary[data-retention-day]')].find(s=>s.textContent.startsWith('Upper ·')).click());
         await page.locator(dialog+' [aria-label="Keep Seated Dumbbell Lateral Raise on Upper"]').click();
         await clickLabel('Review fresh cycle');
         await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle')||
             !!document.querySelector('[role="dialog"][aria-label="Optimized cycle from Week 1"] [role="alert"]'),{timeout:120000});
         assert.ok(await page.$eval(dialog,el=>[...el.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Save optimized cycle')),await page.$eval(dialog,el=>el.innerText));
         assert.deepEqual(stable(await store()),stable(upgraded));
         await page.screenshot({path:'verification/sekufit-mixed-week-one-393-phone.png'});
         await clickLabel('Save optimized cycle');
         await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wpb:v1')).cycles?.length===2,{timeout:120000});
         const copied=await store(),fresh=copied.cycles.find(c=>c.optimizedCopyOf?.sourceId===owner.id);
         assert.ok(fresh);assert.equal(fresh.activeBlock,0);assert.equal(fresh.startedAt,null);
         assert.equal(fresh.adaptTrainingSplit,true);assert.equal(fresh.adaptExercises,true);
         const blocks=fresh.blockIds.map(id=>copied.saved.find(p=>p.id===id));
         assert.deepEqual(blocks.map(p=>p.config.weeks),[10,5,3]);
         assert.deepEqual(blocks.slice(1).map(p=>p.config.split),['pplul','full_body']);
         assert.equal(nextSessionCursor(blocks[0],copied.history).weekIndex,1);
         assert.deepEqual(copied.history,upgraded.history);
         assert.deepEqual(copied.cycles.find(c=>c.id===owner.id),owner);
         for(const p of upgraded.saved)assert.deepEqual(copied.saved.find(x=>x.id===p.id),p);
         for(const p of blocks){
             assert.ok(!p.layoutHistory&&!p.nextEngine.legacyMeasuredHistory);
             for(let w=1;w<=p.config.weeks;w++){
                 const snap=captureShellVolumeSnapshot(p,w,EXERCISES);
                 assert.ok(snap&&!snap.missing&&snap.sessions.every(d=>d.estimatedMinutes<=d.maxMinutes));
             }
         }
         await page.reload({waitUntil:'networkidle0'});
         assert.deepEqual(stable(await store()),stable(copied));
         assert.deepEqual(errors,[]);
         console.log('PASS SekuFit-shaped 10/5/3 mobile Optimize and separate Week 1 restart: retained history, split preferences, all executable weeks, and cold reload');
     }finally{await mobileContext.close();}
 }


 // Unstarted 6/5/3 generated cycle whose older saved weekday rotation
 // differs from regeneration. Also exercise the library batch with an
 // unrelated standalone so a whole-cycle group cannot silently block it.
 const {rotatedGeneratedCycleFixture}=await import('./legacy-custom-cycle-fixture.mjs');
 const rotated=rotatedGeneratedCycleFixture();
 const standalone={...structuredClone(original),id:'rotated-independent',name:'Independent older plan',
     programmingRefresh:{targetVersion:'0.0.1',firstWeek:1,scope:'remaining'}};
 const rotatedContext=await browser.createBrowserContext();
 page=await rotatedContext.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
     {...seed,saved:[...rotated.programs,standalone],cycles:[rotated.owner],history:[],pinnedId:rotated.source.id});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('[data-tab="plan"]').click();
 const rotatedBefore=await store();
 // Linked Plan entry reviews the owner's current and upcoming blocks together.
 await clickLabel('Optimize programming');
 await clickLabel('Review available upgrades');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Apply reviewed upgrades'),{timeout:120000});
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(rotatedBefore));
 // Choose a single standalone plan while deselecting the cycle as one unit.
 await clickLabel('Upgrade all programming');
 const cycleChoice='[role="dialog"] button[aria-label$="(entire cycle)"]';
 await page.waitForSelector(cycleChoice,{visible:true});
 assert.equal(await page.evaluate(selector=>document.querySelectorAll(selector).length,cycleChoice),1);
 assert.equal(await page.$eval(cycleChoice,el=>el.getAttribute('aria-pressed')),'true');
 await page.click(cycleChoice);
 assert.equal(await page.$eval(cycleChoice,el=>el.getAttribute('aria-pressed')),'false');
 await page.screenshot({path:'verification/1223-mobile-selected-library-scope.png'});
 assert.ok(await page.$('[role="dialog"] .wpb-program-revision-footer button[data-action="primary"]'),'Review action belongs to shared footer');
 await clickLabel('Review available upgrades');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Apply reviewed upgrades'),{timeout:120000});
 assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('[role="dialog"] [role="status"]')).filter(el=>el.textContent==='Not selected').length),rotated.programs.length);
 assert.deepEqual(stable(await store()),stable(rotatedBefore));
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction((id,version)=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.programmingRefresh?.targetVersion===version,{timeout:120000},standalone.id,ENGINE_VERSION);
 const selectedAfter=await store();
 for(const p of rotated.programs)assert.deepEqual(selectedAfter.saved.find(n=>n.id===p.id),rotatedBefore.saved.find(n=>n.id===p.id));
 assert.deepEqual(selectedAfter.cycles,rotatedBefore.cycles);
 assert.deepEqual(selectedAfter.history,rotatedBefore.history);
 assert.equal(selectedAfter.pinnedId,rotatedBefore.pinnedId);
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(selectedAfter));
 await page.locator('[data-tab="plan"]').click();
 console.log('PASS selected library optimization changes only the standalone plan; unselected cycle preserved across cold reload');
 // Whole cycle: every current and future block must be ready or a valid
 // no-op. No mutation during preview.
 await clickLabel('Optimize cycle');
 await clickLabel('Review available upgrades');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Apply reviewed upgrades'),{timeout:120000});
 assert.ok(!(await page.evaluate(()=>document.body.innerText.includes('Cycle needs attention'))));
 await clickLabel('Keep current programming');
 assert.deepEqual(stable(await store()),stable(selectedAfter));
 await clickLabel('Upgrade all programming');
 await clickLabel('Review available upgrades');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.trim()==='Apply reviewed upgrades'),{timeout:120000});
 assert.ok(!(await page.evaluate(()=>document.body.innerText.includes('Cycle needs attention'))));
 await clickLabel('Apply reviewed upgrades');
 await page.waitForFunction((ids,version)=>{
     const saved=JSON.parse(localStorage.getItem('wpb:v1')).saved;
     return ids.every(id=>saved.find(p=>p.id===id)?.programmingRefresh?.targetVersion===version);
 },{timeout:120000},[rotated.source.id,standalone.id],ENGINE_VERSION);
 const rotatedAfter=await store();
 const orderedBlocks=rotatedAfter.cycles[0].blockIds.map(id=>rotatedAfter.saved.find(p=>p.id===id));
 for(let i=1;i<orderedBlocks.length;i++)assertForecastPredecessorContinuity(orderedBlocks[i-1],orderedBlocks[i],EXERCISES);

 assert.deepEqual(rotatedAfter.cycles,rotatedBefore.cycles);
 assert.deepEqual(rotatedAfter.history,rotatedBefore.history);
 assert.deepEqual(rotatedAfter.perf,rotatedBefore.perf);
 assert.equal(rotatedAfter.pinnedId,rotatedBefore.pinnedId);
 for(const p of rotatedBefore.saved){
     const next=rotatedAfter.saved.find(n=>n.id===p.id);
     assert.deepEqual(next.schedule,p.schedule);
     assert.deepEqual(next.config,p.config);
     assert.equal(next.cycleId,p.cycleId);
 }
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(rotatedAfter));
 assert.deepEqual(errors,[]);
 console.log('PASS real mobile older generated cycle individual and whole-cycle review, bulk apply, preserved weekdays and cold reload');
 // Opening the switcher is not proof that the new entry point can activate
 // another saved program. Exercise actual selection, persistence and return.
 await page.locator('[data-tab="plan"]').click();
 await page.locator('.wpb-plan-program-switch').click(); // B1091: the program name opens the switcher
 await page.waitForSelector('.wpb-switcher-sheet',{visible:true});
 // HomePrograms remains mounted beneath the sheet and exposes the same
 // accessible label. Scope the real pointer click to the visible modal.
 const switchTarget='.wpb-switcher-sheet button[aria-label="Switch to Independent older plan"]';
 await page.waitForSelector(switchTarget,{visible:true});
 await page.$eval(switchTarget,el=>el.scrollIntoView({block:'nearest'}));
 await page.waitForFunction(sel=>{
     const el=document.querySelector(sel);
     if(!el||el.disabled)return false;
     const b=el.getBoundingClientRect();
     return el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
 },{},switchTarget);
 await page.locator(switchTarget).click();
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).pinnedId===id,{timeout:30000},standalone.id).catch(async error=>{
     console.error('Switch selection diagnostics',await page.evaluate(()=>({pinnedId:JSON.parse(localStorage.getItem('wpb:v1')).pinnedId,plan:document.querySelector('.wpb-plan-title')?.textContent,sheet:document.querySelector('.wpb-switcher-sheet')?.innerText,notices:[...document.querySelectorAll('[role="status"],[role="alert"]')].map(el=>el.textContent)})));
     await page.screenshot({path:'verification/program-switch-selection-failure.png'});
     throw error;
 });
 const switched=await store();
 assert.deepEqual(switched.saved,rotatedAfter.saved);
 assert.deepEqual(switched.history,rotatedAfter.history);
 assert.deepEqual(switched.perf,rotatedAfter.perf);
 await page.waitForFunction(()=>document.querySelector('.wpb-plan-title')?.textContent==='Independent older plan');
 await page.reload({waitUntil:'networkidle0'});
 assert.equal((await store()).pinnedId,standalone.id);
 await page.locator('[data-tab="plan"]').click();
 await page.locator('.wpb-plan-open-program').click(); // B1091: "Edit program"
 await page.waitForSelector('button[title="Program details"]',{visible:true});
 await page.locator('.wpb-program-more').click(); // B1097: Switch program lives in the editor's overflow menu
 await page.locator('#program-more-menu [aria-label="Switch program"]').click();
 await page.waitForSelector('.wpb-switcher-sheet',{visible:true});
 await page.locator('.wpb-switcher-sheet .wpb-switcher-row[data-switch-program="'+rotated.source.id+'"]').click();
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).pinnedId===id,{timeout:30000},rotated.source.id);
 const switchedBack=await store();
 assert.deepEqual(switchedBack.saved,rotatedAfter.saved);
 assert.deepEqual(switchedBack.history,rotatedAfter.history);
 assert.deepEqual(switchedBack.perf,rotatedAfter.perf);
 assert.deepEqual(switchedBack.cycles.map(c=>[c.id,c.activeBlock,c.blockIds]),rotatedAfter.cycles.map(c=>[c.id,c.activeBlock,c.blockIds]));
 await page.reload({waitUntil:'networkidle0'});
 assert.deepEqual(stable(await store()),stable(switchedBack));
 assert.deepEqual(errors,[]);
 console.log('PASS actual mobile program selection from Plan and Program, active pointer, preserved programming and cold reload');
 await rotatedContext.close();

 // Fresh generated source: no fabricated previous-version marker, no
 // history, no optimization receipt. The same saved generation payload
 // used by the wizard must not advertise an upgrade on any surface.
 const currentContext=await browser.createBrowserContext();
 page=await currentContext.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
 await page.setBypassServiceWorker(true);
 const newProgram=generateNextProgramForShell({config:{...config,name:'Fresh current program'},legacyExercises:EXERCISES,seed:265265,makeId:ids('current-fresh-program')}).program;
 assert.equal(newProgram.engineSourceVersion,ENGINE_VERSION);
 assert.equal(newProgram.programmingRefresh,undefined);
 await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('refresh-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('refresh-seeded','1');}},
     {...seed,saved:[newProgram],history:[],cycles:[],pinnedId:newProgram.id});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
 await page.locator('[data-tab="plan"]').click();
 assert.equal(await page.$('[data-testid="engine-upgrade-available"]'),null);
 assert.equal(await page.$('[aria-label^="Optimize "]'),null);
 assert.equal(await page.$('[data-testid="optimize-programming"]'),null);
 assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Upgrade all programming')),false);
 await page.locator('.hp-open').click();
 await page.waitForSelector('button[title="Program details"]');
 assert.equal(await page.$('[data-testid="optimize-programming"]'),null);
 await page.reload({waitUntil:'networkidle0'});
 await openProgram();
 assert.equal(await page.$('[data-testid="optimize-programming"]'),null);
 assert.equal((await store()).saved[0].engineSourceVersion,ENGINE_VERSION);
 assert.deepEqual(errors,[]);
 console.log('PASS fresh current generated program never advertises optimization in mobile library, plan, editor or cold reopen');
 await currentContext.close();

}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
