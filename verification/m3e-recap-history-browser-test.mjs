// Actual finished-workout data through the screen session and definitive Recap.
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
    const page=await browser.newPage();await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
    const origin='http://127.0.0.1:'+server.address().port;
    await page.goto(origin+'/ui-next/dev.html?empty&today=2026-12-15',{waitUntil:'load'});
    await page.waitForFunction(()=>document.documentElement.dataset.devReady==='1'&&!!globalThis.__nx,{timeout:120000});

    const proof=await page.evaluate(async()=>{
        const d=globalThis.__dev,{controller,store}=d;
        const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
        const {readRecapHistory}=await import('/ui-next/models/recap-history.mjs');
        const {RecapAdapter}=await import('/ui-next/adapters/Recap.js');
        const gymId='recap-test-gym',exerciseId='db_curl',equipmentInstanceId='recap-test-dumbbells',attachmentId='none';
        const prior=await store.read(),gymView=await controller.readGyms();
        const gym={id:gymId,label:'Synthetic recap test',active:true,equipment:['dumbbell'],
            stocks:[{id:'recap-stock',label:'Dumbbells',inventory:{kind:'exact',unit:'lb',loads:[15,20,25]}}],
            movements:[{exerciseId,defaultId:equipmentInstanceId,variants:[{id:equipmentInstanceId,label:'Dumbbells',
                active:true,stockId:'recap-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
        const request={operationId:'recap-gym-review',expectedWorkspaceRevision:prior.revision,
            expectedRegistryRevision:gymView.registry.revision,defaultGymId:gymId,gyms:[...gymView.registry.gyms,gym]};
        const review=await controller.reviewGyms(request);
        const saved=await controller.saveGyms({request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
        if(saved.status!=='gym_registry_update_ready')throw Error(JSON.stringify(saved));
        const ids=[];
        for(const day of ['2026-11-02','2026-11-03','2026-12-14']){
            const baseTime=Date.parse(day+'T12:00:00Z'),timebaseId=crypto.randomUUID();let elapsedMs=0;
            const session=createTrainingScreenSession(controller,{newId:()=>crypto.randomUUID(),today:()=>day,
                clock:()=>({timebaseId,wallMs:baseTime+elapsedMs,elapsedMs})});
            const targets=[{load:20,unit:'lb',reps:12,rir:2,restSeconds:60},{load:20,unit:'lb',reps:11,rir:2,restSeconds:60}];
            const start=await session.reviewFreestyleStart({workspaceRevision:(await session.read()).workspaceRevision,
                choices:[{exerciseId,gymId,equipmentInstanceId,attachmentId,targets}]});
            const accepted=await session.acceptFreestyleStart({review:start,accepted:true});
            if(accepted.status!=='training_ready')throw Error(JSON.stringify(accepted));
            ids.push((await store.read()).activeWorkout.workoutId);
            for(const target of targets){
                elapsedMs+=120000;
                const w=await store.read(),row=w.activeWorkout.rows.find(r=>r.kind==='working'&&r.status==='pending');
                const result=await session.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,
                    type:'complete',rowId:row.id,actual:{load:target.load,unit:target.unit,reps:target.reps,rir:target.rir,rirSource:'reported'}});
                if(result.status!=='training_ready')throw Error(JSON.stringify(result));
            }
            elapsedMs+=120000;const w=await store.read();
            const done=await session.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'});
            if(done.status!=='training_ready')throw Error(JSON.stringify(done));
        }
        const before=JSON.stringify(await store.read()),screen=await d.session.read();
        const model=await readRecapHistory(q=>d.session.readHistory(q),screen.workspaceRevision,ids[0]);
        if(model.status!=='training_history_ready')throw Error(JSON.stringify(model));
        const a=new RecapAdapter({session:d.session,screen,params:{workoutId:ids[0]}});
        await a.load();
        const missing=await readRecapHistory(q=>d.session.readHistory(q),screen.workspaceRevision,'missing-workout');
        globalThis.__nx.go('Recap',{workoutId:ids[0]});
        return {exact:a.workout()?.workoutId===ids[0],week:model.workouts.map(w=>w.workoutId).sort(),
            expected:ids.slice(0,2).sort(),missing:missing.reason,sets:a.workout()?.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,
            unchanged:before===JSON.stringify(await store.read())};
    });
    assert.equal(proof.exact,true);assert.equal(proof.sets,2);assert.deepEqual(proof.week,proof.expected);
    assert.equal(proof.missing,'HISTORY_WORKOUT_UNAVAILABLE');assert.equal(proof.unchanged,true);
    await page.waitForFunction(()=>document.querySelector('[data-route="Recap"]')&&document.body.textContent.includes('2/2'),{timeout:120000});
    console.log('M3E_EXACT_RECAP',JSON.stringify({...proof,actualBoard:true}));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
