// Independent fresh start of the signed experimental package; no incumbent
// profile, no staging migration or demo data. Mobile Chromium, not Android hardware.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium,devices} from 'playwright';
const [root,key,origin]=process.argv.slice(2);
const m=JSON.parse(JSON.parse(readFileSync(join(root,'candidate-release.json'),'utf8')).payload);
assert.equal(m.channel,'experimental');
assert.ok(m.files['ui-next/mount.mjs']);
const server=spawn(process.execPath,['release-candidate/serve-device-rehearsal.mjs',root,key,origin,'experimental',m.sourceCommit],{stdio:['ignore','pipe','pipe']});
let browser;
try{
    await new Promise((resolve,reject)=>{
        let out='',err='';
        const timer=setTimeout(()=>reject(Error('FRESH_SERVER_TIMEOUT '+err.slice(-500))),30000);
        server.stdout.on('data',b=>{out+=String(b);if(out.includes('IRON_USB_DEVICE_REHEARSAL')){clearTimeout(timer);resolve();}});
        server.stderr.on('data',b=>{err+=String(b);});
        server.on('error',e=>{clearTimeout(timer);reject(e);});
        server.on('exit',code=>{clearTimeout(timer);reject(Error('FRESH_SERVER_EXIT '+code+' '+err.slice(-500)));});
    });
    browser=await chromium.launch({headless:true});
    const context=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'allow'});
    const ready=async page=>{
        await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
        await page.waitForFunction(id=>{
            const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
            return h?.state==='healthy'&&h.releaseId===id&&h.attempt===window.__ironBootAttempt&&
                !!document.querySelector('[data-isolated-definitive-shell] [data-ui-next] .b-Onboarding');
        },m.releaseId,{timeout:120000});
    };
    const snapshot=page=>page.evaluate(async()=>{
        const q=await new Promise((resolve,reject)=>{
            const r=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
            r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
        });
        let raw,pointer,barrier;
        try{({raw,pointer,barrier}=await new Promise((resolve,reject)=>{
            const t=q.transaction('workspace','readonly'),s=t.objectStore('workspace');
            const a=s.get('current'),b=s.get('app-update-code-pointer-rehearsal-v1'),c=s.get('app-update-write-barrier-v1');
            t.oncomplete=()=>resolve({raw:a.result,pointer:b.result??null,barrier:c.result??null});t.onabort=()=>reject(t.error);
        }));}finally{q.close();}
        const w=(typeof raw==='string'?JSON.parse(raw):raw).workspace;
        const {verifyFreshAuthorityGenesis}=await import('/rewrite-engine/browser-engine-authority.mjs');
        return {raw,pointer,barrier,verified:await verifyFreshAuthorityGenesis(w),plans:w.plans.length,
            workouts:(w.finishedWorkouts??[]).length,receipts:(w.coachingReceipts??[]).length,legacy:w.legacyLibraryMaterialization!==undefined,
            legacyLocal:localStorage.getItem('wpb:v1')!==null||localStorage.getItem('wpb:live')!==null};
    });
    let page=await context.newPage();await ready(page);
    const before=await snapshot(page);
    assert.equal(before.verified,true);assert.equal(before.plans,0);assert.equal(before.workouts,0);
    assert.equal(before.receipts,0);assert.equal(before.legacy,false);assert.equal(before.legacyLocal,false);
    assert.equal(before.pointer,null);assert.equal(before.barrier,null);
    await context.setOffline(true);await page.close();page=await context.newPage();await ready(page);
    assert.deepEqual(await snapshot(page),before);
    // Navigate the real offline definitive builder and edit through its
    // existing board controls; never insert a fabricated program or review.
    await page.evaluate(()=>globalThis.__nx.go('Builder'));
    await page.locator('.b-Builder').waitFor();
    await page.getByRole('button',{name:'Next',exact:true}).click();
    const draft=await page.evaluate(()=>{
        const raw=localStorage.getItem('pi:definitive-builder-intent:v1');
        return raw?JSON.parse(raw):null;
    });
    assert.equal(draft?.intent?.state?.step,1);
    assert.equal(Object.hasOwn(draft.intent.state,'review'),false);
    assert.deepEqual(await snapshot(page),before);
    await page.close();page=await context.newPage();await ready(page);
    await page.evaluate(()=>globalThis.__nx.go('Builder'));
    await page.locator('.b-Builder').waitFor();
    const restored=await page.evaluate(async()=>{
        const {builderDraft}=await import('/ui-next/models/builder-draft.mjs');
        return {step:builderDraft.state.step,review:builderDraft.state.review,raw:JSON.parse(localStorage.getItem('pi:definitive-builder-intent:v1'))};
    });
    assert.equal(restored.step,1);assert.equal(restored.review,null);assert.deepEqual(restored.raw,draft);
    assert.deepEqual(await snapshot(page),before);
    console.log('IRON_DEFINITIVE_COLD_BUILDER',JSON.stringify({actualBoard:true,actualEdit:true,coldDocument:true,offline:true,
        exactIntent:true,noApproval:true,trainingUnchanged:true}));
    // With networking already disabled, use the signed provision document
    // solely as an isolated harness to release the mounted application's
    // lease. All writes go through the real reviewed engine/store commands.
    await page.goto(origin+'/?isolated-provision=1',{waitUntil:'domcontentloaded'});
    await page.locator('[data-isolated-pair-provision]').waitFor({timeout:60000});
    const started=await page.evaluate(async()=>{
        const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
        const {openBrowserWorkspaceStore}=await import('/rewrite-engine/browser-workspace-store.mjs');
        const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
        const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
        const owner=createAppStorageOwnership(navigator.locks);let store;
        try{
            for(let i=0;i<100;i++){
                try{await owner.acquire();break;}catch(e){if(e.code!=='APP_STORAGE_BUSY'||i===99)throw e;await new Promise(r=>setTimeout(r,50));}
            }
            store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
            const controller=createBrowserTrainingController(store),prior=await store.read(),view=await controller.readGyms();
            const gymId='offline-cold-gym',exerciseId='db_curl',equipmentInstanceId='offline-cold-db',attachmentId='none';
            const gym={id:gymId,label:'Synthetic offline cold recovery',active:true,equipment:['dumbbell'],
                stocks:[{id:'offline-stock',label:'Dumbbells',inventory:{kind:'exact',unit:'kg',loads:[5,10,15]}}],
                movements:[{exerciseId,defaultId:equipmentInstanceId,variants:[{id:equipmentInstanceId,label:'Dumbbells',active:true,
                    stockId:'offline-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
            const request={operationId:'offline-cold-gym-review',expectedWorkspaceRevision:prior.revision,
                expectedRegistryRevision:view.registry.revision,defaultGymId:gymId,gyms:[...view.registry.gyms,gym]};
            const review=await controller.reviewGyms(request);
            const saved=await controller.saveGyms({request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
            if(saved.status!=='gym_registry_update_ready')throw Error('OFFLINE_GYM_REFUSED '+JSON.stringify(saved));
            const timebaseId=crypto.randomUUID(),wall=Date.now()-120000;let elapsedMs=0;
            const session=createTrainingScreenSession(controller,{newId:()=>crypto.randomUUID(),today:()=>new Date(wall).toISOString().slice(0,10),
                clock:()=>({timebaseId,wallMs:wall+elapsedMs,elapsedMs})});
            const targets=[{load:10,unit:'kg',reps:12,rir:2,restSeconds:60},{load:10,unit:'kg',reps:11,rir:2,restSeconds:60}];
            const reviewed=await session.reviewFreestyleStart({workspaceRevision:(await session.read()).workspaceRevision,
                choices:[{exerciseId,gymId,equipmentInstanceId,attachmentId,targets}]});
            const accepted=await session.acceptFreestyleStart({review:reviewed,accepted:true});
            if(accepted.status!=='training_ready')throw Error('OFFLINE_START_REFUSED '+JSON.stringify(accepted));
            elapsedMs=120000;const w=await store.read(),row=w.activeWorkout.rows.find(r=>r.kind==='working'&&r.status==='pending');
            const logged=await session.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,
                type:'complete',rowId:row.id,actual:{load:10,unit:'kg',reps:12,rir:2,rirSource:'reported'}});
            if(logged.status!=='training_ready')throw Error('OFFLINE_FIRST_SET_REFUSED '+JSON.stringify(logged));
            const after=await store.read();
            if(!after.activeWorkout.timer)throw Error('OFFLINE_REST_REQUIRED');
            return {workoutId:after.activeWorkout.workoutId,rowId:row.id,actual:after.activeWorkout.rows.find(r=>r.id===row.id).actual,
                revision:after.revision,workoutRevision:after.activeWorkout.revision,events:after.activeWorkout.events,
                priorHistory:prior.finishedWorkouts??[]};
        }finally{store?.close();await owner.release();}
    });
    const activeBefore=await snapshot(page);
    assert.ok(activeBefore.raw);assert.equal(activeBefore.barrier,null);assert.equal(activeBefore.pointer,null);
    // Close the actual document and reopen the installed, signed shell with
    // a new elapsed clock timebase. No seeded screen or substituted session.
    await page.close();page=await context.newPage();
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>{
        const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
        const shell=document.querySelector('[data-isolated-definitive-shell] [data-ui-next]');
        return h?.state==='healthy'&&h.releaseId===id&&h.attempt===window.__ironBootAttempt&&
            shell?.dataset.route==='Workout'&&!!shell.querySelector('.b-Workout');
    },m.releaseId,{timeout:120000});
    assert.equal((await snapshot(page)).raw,activeBefore.raw,'cold mount must not write training');
    const log=page.getByRole('button',{name:'Log set 2',exact:true});
    await log.waitFor({timeout:30000});
    await log.focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>{
        const s=globalThis.__nx?.screen,a=(s?.freestyleView??s?.view)?.activeWorkout;
        return a?.rows.filter(r=>r.kind==='working'&&r.status==='performed').length===2;
    },null,{timeout:30000});
    const resumed=JSON.parse((await snapshot(page)).raw).workspace;
    assert.equal(resumed.activeWorkout.workoutId,started.workoutId);
    assert.deepEqual(resumed.activeWorkout.rows.find(r=>r.id===started.rowId).actual,started.actual);
    const tail=resumed.activeWorkout.events.slice(started.events.length);
    assert.deepEqual(tail.map(e=>e.type),['recover_clock','complete']);
    assert.equal(tail[0].recovery.measuredElapsedTime,false);
    assert.equal(resumed.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,2);
    assert.equal(resumed.activeWorkout.revision,started.workoutRevision+2);
    await page.getByRole('button',{name:'Finish',exact:true}).first().click();
    await page.getByRole('button',{name:'Save workout',exact:true}).click();
    await page.waitForFunction(()=>{
        const s=globalThis.__nx?.screen;
        return s&&!((s.freestyleView??s.view)?.activeWorkout)&&!!document.querySelector('[data-route="Recap"]');
    },null,{timeout:30000});
    const finished=await snapshot(page);
    const finishProof=await page.evaluate(async({raw,id})=>{
        const {restoreWorkout,workoutReceipts}=await import('/rewrite-engine/session-runtime.mjs');
        const w=JSON.parse(raw).workspace,workout=w.finishedWorkouts.find(x=>x.workoutId===id);
        const replay=restoreWorkout(workout),computed=workoutReceipts(workout),saved=w.coachingReceipts.filter(r=>r.workoutId===id);
        return {active:!!w.activeWorkout,sets:workout.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,
            replay:replay.status==='session_ready',exactReceipts:computed.status==='receipts_ready'&&saved.length>0&&JSON.stringify(computed.receipts)===JSON.stringify(saved),
            recoveries:workout.events.filter(e=>e.type==='recover_clock').length,
            previous:w.finishedWorkouts.filter(x=>x.workoutId!==id)};
    },{raw:finished.raw,id:started.workoutId});
    assert.deepEqual(finishProof,{active:false,sets:2,replay:true,exactReceipts:true,recoveries:1,previous:started.priorHistory});
    assert.equal(finished.pointer,null);assert.equal(finished.barrier,null);
    await page.close();page=await context.newPage();await ready(page);
    assert.equal((await snapshot(page)).raw,finished.raw,'finished history must survive another offline document');
    console.log('IRON_DEFINITIVE_OFFLINE_COLD_ACTIVE_WORKOUT',JSON.stringify({offlineStart:true,coldMountedLogger:true,
        firstSetPreserved:true,recoveryEvents:1,completedSets:2,exactReceipts:true,finalColdExact:true,noUpdate:true,physicalDevice:false,published:false}));
    await context.close();
    console.log('IRON_DEFINITIVE_FRESH_OFFLINE',JSON.stringify({actualFreshAuthority:true,actualOnboarding:true,noSeed:true,
        noLegacy:true,noUpdatePointer:true,offlineReopen:true,exactWorkspace:true,physicalDevice:false,published:false}));
}finally{await browser?.close();server.kill();}
