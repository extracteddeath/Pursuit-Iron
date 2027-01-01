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
    await page.goto(origin+'/ui-next/dev.html?empty&today=2026-12-15',{waitUntil:'load'});
    await page.waitForFunction(()=>document.documentElement.dataset.devReady==='1'&&!!globalThis.__nx,{timeout:120000});

    const workout=async(equipmentInstanceId)=>{
        await page.evaluate(async equipmentInstanceId=>{
            const s=__dev.session;
            let screen=await s.read(); while(screen.reason==="TRAINING_COMMAND_PENDING"){await new Promise(r=>setTimeout(r,100));screen=await s.read();}
            if(!screen.registeredExerciseSetups?.length){
                const stocks=['Machine','Dumbbells'].map(label=>({id:label==='Dumbbells'?'rack:dumbbell':'stack',label,inventory:{kind:'exact',unit:'lb',loads:label==='Machine'?[50,60,70]:[20,30,40]}}));
                const gym={id:'test',label:'Test gym',active:true,equipment:['machine','dumbbell','bench'],stocks,
                    movements:['chest_supported_row','preacher_curl'].map(exerciseId=>({exerciseId,defaultId:'Machine',variants:stocks.map(x=>({id:x.label,label:x.label==='Machine'?'Station blue':'Rack east',stockId:x.id,active:true,attachments:['none'],defaultAttachmentId:'none'}))}))};
                const r=await s.reviewGymChange({workspaceRevision:screen.workspaceRevision,registryRevision:0,gyms:[gym],defaultGymId:gym.id});
                if(r.status!=='gym_registry_review')throw Error(JSON.stringify(r));
                await s.acceptGymChange({accepted:true,fingerprint:r.approvalFingerprint});
                screen=await s.read();
            }
            const choices=['chest_supported_row','preacher_curl'].map(exerciseId=>({exerciseId,gymId:'test',equipmentInstanceId,attachmentId:'none',
                targets:Array.from({length:2},()=>({load:equipmentInstanceId==='Machine'?60:30,unit:'lb',reps:8,rir:2,restSeconds:90}))}));
            const r=await s.reviewFreestyleStart({workspaceRevision:screen.workspaceRevision,choices});
            if(r.status!=='freestyle_issuance_review')throw Error(JSON.stringify(r));
            const a=await s.acceptFreestyleStart({review:r,accepted:true});
            if(a.status!=='training_ready')throw Error(JSON.stringify(a));
            await __nx.refresh();__nx.go('Workout');
        },equipmentInstanceId);
        await page.waitForSelector('[aria-label="Set 1 weight"]');
        await page.waitForFunction(t=>document.body.innerText.includes(t),{},equipmentInstanceId==='Machine'?'Station blue':'Rack east');
    };
    const log=async n=>{
        await page.$eval('[aria-label="Set 1 weight"]',(el,n)=>{
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(n));el.dispatchEvent(new Event('input',{bubbles:true}));
        },n);
        await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Log').click());
    };
    const getRows=()=>page.evaluate(async()=>(await __dev.store.read()).activeWorkout.rows);
    await workout('Machine');
    const before=await getRows();
    await log(30);
    await page.waitForFunction(()=>document.body.innerText.includes("can't be loaded"));
    assert.deepEqual(await getRows(),before);
    await log(60);
    await page.waitForFunction(async()=>(await __dev.store.read()).activeWorkout.rows[0].actual?.load===60);
    await page.reload();
    await page.waitForFunction(()=>document.documentElement.dataset.devReady==='1'&&!!globalThis.__nx);
    await page.waitForFunction(async()=>!!(await __dev.session.read()).freestyleView?.activeWorkout);
    const saved=(await getRows())[0];
    assert.equal(saved.identity.equipmentInstanceId,'Machine');
    assert.equal(saved.actual.load,60);
    const inspect=()=>page.evaluate(async()=>{
        const {WorkoutAdapter}=await import('/ui-next/adapters/Workout.js');
        const a=new WorkoutAdapter({screen:await __dev.session.read(),session:__dev.session});
        return a.model().map(e=>({id:e.exerciseId,db:e.db,gear:e.gear,can60:a.loadable(e,'60'),can30:a.loadable(e,'30')}));
    });
    assert.deepEqual((await inspect()).map(x=>[x.db,x.gear,x.can60,x.can30]),Array(2).fill([false,'Station blue',true,false]));
    console.log('WORKOUT_BOUND_MACHINE',JSON.stringify({load:saved.actual.load,identity:saved.identity,exercises:await inspect()}));
    const context=await browser.createBrowserContext();
    page=await context.newPage();
    await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
    await page.goto(origin+'/ui-next/dev.html?empty&today=2026-12-15');
    await page.waitForFunction(()=>document.documentElement.dataset.devReady==='1'&&!!globalThis.__nx);
    await workout('Dumbbells');
    assert.deepEqual((await inspect())[0],{id:'chest_supported_row',db:true,gear:'Rack east',can60:false,can30:true});
    await log(30);
    await page.waitForFunction(async()=>(await __dev.store.read()).activeWorkout.rows[0].actual?.load===30);
    const prior=(await getRows())[0];
    const partial=await page.evaluate(async()=>{
        const s=__dev.session,w=await __dev.store.read(),a=w.activeWorkout,slotId=a.rows[0].identity.slotId;
        const r=await s.reviewWorkoutEquipment({workspaceRevision:w.revision,workoutRevision:a.revision,slotId,
            equipmentInstanceId:'Machine',attachmentId:'none',calibrationLoad:60,allowPartial:true});
        if(r.reason!=='SPECIALIZED_EQUIPMENT_SWITCH_REVIEW_REQUIRED')throw Error(JSON.stringify(r));
        // Freestyle refuses this command. Exercise the mixed-row display separately
        // using an isolated screen projection, without manufacturing a stored event.
        const {WorkoutAdapter}=await import('/ui-next/adapters/Workout.js');
        const {loggerWorkingScope}=await import('/rewrite-engine/discovery-trends.mjs');
        const screen=structuredClone(await s.read()),view=screen.freestyleView;
        view.activeWorkout.rows[1].identity.equipmentInstanceId='Machine';
        view.activeWorkout.rows[1].target.load=60;
        view.actualEntryStock.bySlotId[slotId].loads=[5000,6000,7000];
        const adapter=new WorkoutAdapter({screen,session:s});
        const next=adapter.model()[0];
        adapter.state.info={preset:'standard'};
        const warm=adapter.infoProps(next).warm;
        adapter.state.sel={slot:slotId,rowId:next.rows[0].id};
        const old=adapter.model()[0];
        return [next.gear,next.db,warm?.gear,old.gear,old.db,old.warmupMatches,loggerWorkingScope(next.rows)];
    });
    assert.deepEqual((await getRows())[0],prior);
    assert.deepEqual(partial,['Station blue',false,'Station blue','Rack east',true,false,null]);
    console.log('MIXED_ROW_DISPLAY_PROJECTION',JSON.stringify(partial));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
