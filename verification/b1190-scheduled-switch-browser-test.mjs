// Exercise the mobile workout board against registered synthetic machine and dumbbell stock.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('.');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
    try{
        const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
        const file=resolve(root,'.'+pathname),rel=relative(root,file);
        if(req.method!=='GET'||rel.startsWith('..')||!rel){res.writeHead(404).end();return;}
        const b=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(b);
    }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    let page=await browser.newPage();await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
    const origin='http://127.0.0.1:'+server.address().port;
    await page.goto(origin+'/ui-next/dev.html?nogym&today=2026-12-15',{waitUntil:'load'});
    await page.waitForFunction(()=>document.body.textContent.includes('DEV BOOT FAILED')||document.documentElement.dataset.devReady==='1'&&!!globalThis.__nx,{timeout:120000});

    const tap=async(t)=>{
        const hit=await page.waitForFunction(t=>[...document.querySelectorAll('button')].find(b=>b.offsetWidth&&!b.disabled&&(b.textContent.trim().startsWith(t)||t==='Station blue'&&b.textContent.includes(t))),{timeout:20000},t);
        await hit.click();
    };
    const fill=async(selector,v)=>page.$eval(selector,(el,v)=>{
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));
    },String(v));
    if(!await page.evaluate(()=>!!globalThis.__dev))throw Error(await page.evaluate(()=>document.body.innerText));
    const original=await page.evaluate(async()=>(await __dev.store.read()).plans);
    await page.evaluate(async()=>{
        const {openDefinitiveDraftStore}=await import('/ui-next/models/definitive-draft-store.mjs');
        const {configureBuilderDraft}=await import('/ui-next/models/builder-draft.mjs');
        const config={scope:'test-legacy',storage:localStorage};
        if(!openDefinitiveDraftStore(config).write({state:{step:5,kind:0,goal:0,exp:1,days:4,len:90,split:'upper_lower',splitPicked:true,mus:{}},adv:{includeWarmups:false,amplifiers:false,liveAdjustmentEnabled:false},lifts:null,equip:null,blocks:null}))throw Error('Seedless intent rejected');
        configureBuilderDraft(config);
        __nx.go('Builder');
    });
    await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.innerText.trim()==='Create program'),{timeout:120000});
    const reviewed=await page.evaluate(async()=>{
        const {state}= (await import('/ui-next/models/builder-draft.mjs')).builderDraft;
        if(state.selectionSeed!==undefined)throw Error('Seed changed');
        return state.review.proposal.plan;
    });
    await tap('Create program');
    await page.waitForFunction(async()=> (await __dev.store.read()).plans.length===2);
    const saved=await page.evaluate(async()=>(await __dev.store.read()).plans);
    assert.deepEqual(saved.find(p=>p.id===original[0].id),original[0]);
    const created=saved.find(p=>p.id===reviewed.id);
    assert.deepEqual(created.weeks,reviewed.weeks);
    console.log('SEEDLESS_SAVE',created.weeks.length,'weeks; original retained');
    await page.waitForFunction(()=>__nx.screen?.selectedPlanId===undefined?false:document.body.innerText.includes("Edit program"));
    const exercise=await page.evaluate(async()=>{
        const s=__dev.session;let sc=await s.read(); for(let i=0;i<100&&!sc.view;i++){await new Promise(r=>setTimeout(r,50));sc=await s.read();} const ex=sc.view.nextSession.session.exercises;
        const pick=ex.find(x=>x.exerciseId==='chest_supported_row')??ex.find(x=>x.prescription.role==='hypertrophy_isolation'&&!x.prescription.advancedTechnique);
        if(!pick)throw Error(JSON.stringify(ex.map(x=>x.exerciseId)));
        const stocks=['rack:dumbbell','machine'].map((id,i)=>({id,label:id,inventory:{kind:'exact',unit:'lb',loads:i?[50,60,70]:[20,30,40]}}));
        const gym={id:'g',label:'Synthetic gym',active:true,equipment:['machine','bench','dumbbell','barbell','rack','cable'],stocks,movements:ex.map(x=>({exerciseId:x.exerciseId,defaultId:'a',variants:stocks.map((stock,i)=>({id:i?'b':'a',label:i?'Station blue':'Rack east',stockId:stock.id,active:true,attachments:['none'],defaultAttachmentId:'none'}))}))};
        const g=await s.reviewGymChange({workspaceRevision:sc.workspaceRevision,registryRevision:0,gyms:[gym],defaultGymId:'g'});
        if(!g.approvalFingerprint)throw Error(JSON.stringify(g));
        await s.acceptGymChange({accepted:true,fingerprint:g.approvalFingerprint});
        const screen=await s.read(),cal=[{slotId:pick.slotId,load:30}];let r;
        for(let i=0;i<=ex.length;i++){
            r=await s.reviewStart({workspaceRevision:screen.workspaceRevision,calibrations:cal});
            if(r.reason!=='LOAD_REVIEW_REQUIRED')break;
            cal.push({slotId:r.detail.slotId,load:30});
        }
        if(r.status!=='workout_start_review')throw Error(JSON.stringify(r).slice(0,800));
        const started=await s.acceptStart({});
        if(started.status!=='training_ready')throw Error(JSON.stringify(started).slice(0,500));
        const w=(await __dev.store.read()).activeWorkout,idx=[...new Set(w.rows.map(r=>r.identity.slotId))].indexOf(pick.slotId);
        localStorage.setItem('pi-logger-pos:'+w.workoutId,idx);
        await __nx.refresh();__nx.go('Workout');
        return {slot:pick.slotId,id:pick.exerciseId,sets:pick.sets};
    });
    const rows=()=>page.evaluate(async slot=>(await __dev.store.read()).activeWorkout.rows.filter(r=>r.identity.slotId===slot),exercise.slot);
    const log=async(i,weight)=>{
        await fill('[aria-label="Set '+i+' weight"]',weight);
        await fill('[aria-label="Set '+i+' reps"]',10);
        const selector='[aria-label="Log set '+i+'"]';
        await page.$eval(selector,button=>button.scrollIntoView({block:'center'}));
        await page.waitForFunction(selector=>{const b=document.querySelector(selector),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));},{},selector);
        await page.click(selector);
        await page.waitForFunction(async(slot,i)=>(await __dev.store.read()).activeWorkout.rows.filter(r=>r.identity.slotId===slot)[i-1].status==='performed',{},exercise.slot,i);
        await page.waitForFunction(n=>document.querySelector('[aria-label="Log set '+n+'"]')?.getAttribute('aria-pressed')==='true',{},i);
    };
    await page.waitForSelector('[aria-label="Set 1 weight"]');
    await log(1,30);
    const first=(await rows())[0];
    await page.click('[aria-label$="targets, progression, history and info"]');
    await tap('Switch equipment');await tap('Station blue');
    await fill('[data-swap-field="swLoad"]',60);
    await tap('Review switch');await tap('Switch for today');
    await page.waitForFunction(async slot=>(await __dev.store.read()).activeWorkout.rows.filter(r=>r.identity.slotId===slot)[1].identity.equipmentInstanceId==='b',{},exercise.slot);
    await page.waitForFunction(()=>document.body.innerText.includes('Station blue')&&!document.querySelector('[data-swap-field="swLoad"]'));
    const pending=await rows();
    assert.deepEqual(pending[0],first);
    for(let i=2;i<=pending.length;i++)await log(i,60);
    await page.click('[aria-label^="Workout options"]');await tap('Finish early');await tap('Save workout');
    await page.waitForFunction(async()=>!(await __dev.store.read()).activeWorkout);
    await page.reload();await page.waitForFunction(()=>!!globalThis.__dev);
    const receipts=await page.evaluate(async slot=>(await __dev.store.read()).coachingReceipts.filter(r=>r.identity.slotId===slot).map(r=>[r.identity.equipmentInstanceId,r.sets.filter(s=>s.status==='performed').map(s=>s.load)]),exercise.slot);
    assert.deepEqual(receipts,[['a',[30]],['b',pending.slice(1).map(()=>60)]]);
    console.log('SCHEDULED_SWITCH',exercise.id,JSON.stringify(receipts));
} catch(e){console.error((await (await browser.pages()).at(-1).evaluate(()=>document.body.innerText)).slice(-1400));throw e;} finally{await browser?.close();await new Promise(r=>server.close(r));}
