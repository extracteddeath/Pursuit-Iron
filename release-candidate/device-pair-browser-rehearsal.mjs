// Exercise the exact USB-loopback server and signed setup/review action in
// mobile Chromium. Not a physical Android certification.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium,devices} from 'playwright';
import {provisionTrustedRouter} from './router-provision.mjs';
const [root,candidateRoot,publicKeyPath,origin]=process.argv.slice(2);
const manifest=dir=>JSON.parse(JSON.parse(readFileSync(join(dir,'candidate-release.json'),'utf8')).payload);
const stable=manifest(root),candidate=manifest(candidateRoot);
const provision=provisionTrustedRouter({incumbentRoot:root,candidateRoot,publicKey:readFileSync(publicKeyPath),origin,
    incumbentSourceCommit:stable.sourceCommit,candidateSourceCommit:candidate.sourceCommit});
const server=spawn(process.execPath,['release-candidate/serve-device-rehearsal.mjs',root,publicKeyPath,origin,'stable',
    stable.sourceCommit,candidateRoot,candidate.sourceCommit],{stdio:['ignore','pipe','pipe']});
let browser;
try{
    await new Promise((resolve,reject)=>{
        let output='',errors='';
        const timer=setTimeout(()=>reject(Error('DEVICE_SERVER_TIMEOUT '+errors.slice(-500))),30000);
        server.stdout.on('data',b=>{output+=String(b);if(output.includes('IRON_USB_DEVICE_REHEARSAL')){clearTimeout(timer);resolve();}});
        server.stderr.on('data',b=>{errors+=String(b);});
        server.on('error',e=>{clearTimeout(timer);reject(e);});
        server.on('exit',code=>{clearTimeout(timer);reject(Error('DEVICE_SERVER_EXIT '+code+' '+errors.slice(-500)));});
    });
    // Read-only transport is not an upload endpoint.
    assert.equal((await fetch(origin+'/__rc_device_pair__/context',{method:'POST',body:'not empty',headers:{'x-iron-device-pair':'read-only-v1'}})).status,404);
    assert.equal((await fetch(origin+'/__rc_device_pair__/context')).status,404);
    browser=await chromium.launch({headless:true});
    const context=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'allow'});
    const page=await context.newPage();
    const health=release=>page.waitForFunction(id=>{
        const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
        return h?.state==='healthy'&&h.releaseId===id&&h.attempt===window.__ironBootAttempt&&
            !!document.querySelector('[data-rewrite-app-shell]');
    },release,{timeout:120000});
    const snapshot=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
        const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
        q.onsuccess=()=>{const db=q.result,t=db.transaction('workspace','readonly'),s=t.objectStore('workspace');
            const raw=s.get('current'),pointer=s.get('app-update-code-pointer-rehearsal-v1'),barrier=s.get('app-update-write-barrier-v1');
            t.oncomplete=()=>{db.close();resolve({raw:raw.result,pointer:pointer.result??null,barrier:barrier.result??null});};
            t.onabort=()=>{db.close();reject(t.error);};};q.onerror=()=>reject(q.error);
    }));
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await health(stable.releaseId);
    const baseline=await snapshot();assert.ok(baseline.raw);assert.equal(baseline.pointer,null);
    // Release the mounted app's lease by entering the signed setup document.
    // Use its real engine controller and screen session, never inject raw
    // workspace data or fabricate coaching receipts.
    await page.goto(origin+'/?isolated-provision=1',{waitUntil:'domcontentloaded'});
    await page.locator('[data-isolated-pair-provision]').waitFor();
    const workoutProof=await page.evaluate(async()=>{
        const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
        const {openBrowserWorkspaceStore}=await import('/rewrite-engine/browser-workspace-store.mjs');
        const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
        const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
        const {restoreWorkout,workoutReceipts}=await import('/rewrite-engine/session-runtime.mjs');
        const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        const ownership=createAppStorageOwnership(navigator.locks);
        let store;
        try{
            for(let i=0;i<100;i++){
                try{await ownership.acquire();break;}catch(e){
                    if(e.code!=='APP_STORAGE_BUSY'||i===99)throw e;
                    await new Promise(r=>setTimeout(r,50));
                }
            }
            store=await openBrowserWorkspaceStore({indexedDB,ownership});
            const controller=createBrowserTrainingController(store),prior=await store.read(),gymView=await controller.readGyms();
            const gymId='rc-usb-training-gym',exerciseId='db_curl',equipmentInstanceId='rc-usb-dumbbells',attachmentId='none';
            const gym={id:gymId,label:'Synthetic USB rehearsal',active:true,equipment:['dumbbell'],
                stocks:[{id:'rc-usb-stock',label:'Dumbbells',inventory:{kind:'exact',unit:'lb',loads:[15,20,25]}}],
                movements:[{exerciseId,defaultId:equipmentInstanceId,variants:[{id:equipmentInstanceId,label:'Dumbbells',
                    active:true,stockId:'rc-usb-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
            const request={operationId:'rc-usb-gym-review',expectedWorkspaceRevision:prior.revision,
                expectedRegistryRevision:gymView.registry.revision,defaultGymId:gymId,gyms:[...gymView.registry.gyms,gym]};
            const review=await controller.reviewGyms(request);
            const saved=await controller.saveGyms({request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
            if(saved.status!=='gym_registry_update_ready')throw Error('USB_GYM_REFUSED');
            const baseTime=Date.now(),timebaseId=crypto.randomUUID();let elapsedMs=0;
            const session=createTrainingScreenSession(controller,{newId:()=>crypto.randomUUID(),
                today:()=>new Date(baseTime).toISOString().slice(0,10),clock:()=>({timebaseId,wallMs:baseTime+elapsedMs,elapsedMs})});
            const targets=[{load:20,unit:'lb',reps:12,rir:2,restSeconds:60},{load:20,unit:'lb',reps:11,rir:2,restSeconds:60}];
            const startReview=await session.reviewFreestyleStart({workspaceRevision:(await session.read()).workspaceRevision,
                choices:[{exerciseId,gymId,equipmentInstanceId,attachmentId,targets}]});
            const started=await session.acceptFreestyleStart({review:startReview,accepted:true});
            if(started.status!=='training_ready')throw Error('USB_START_REFUSED');
            const workoutId=(await store.read()).activeWorkout.workoutId;
            for(const target of targets){
                elapsedMs+=120000;
                const w=await store.read(),row=w.activeWorkout.rows.find(r=>r.kind==='working'&&r.status==='pending');
                const result=await session.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,
                    type:'complete',rowId:row.id,actual:{load:target.load,unit:target.unit,reps:target.reps,rir:target.rir,rirSource:'reported'}});
                if(result.status!=='training_ready')throw Error('USB_SET_REFUSED');
            }
            elapsedMs+=120000;
            const active=await store.read();
            if((await session.event({workspaceRevision:active.revision,workoutRevision:active.activeWorkout.revision,type:'finish'})).status!=='training_ready')
                throw Error('USB_FINISH_REFUSED');
            store.close();store=await openBrowserWorkspaceStore({indexedDB,ownership});
            const finished=await store.read(),workout=finished.finishedWorkouts.find(w=>w.workoutId===workoutId);
            const receipts=workoutReceipts(workout),savedReceipts=finished.coachingReceipts.filter(r=>r.workoutId===workoutId);
            return {workoutId,sourceFingerprint:await fingerprint(finished),workoutFingerprint:await fingerprint(workout),
                receiptFingerprint:await fingerprint(savedReceipts),workingSets:workout.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,
                replay:restoreWorkout(workout).status==='session_ready',exactReceipts:receipts.status==='receipts_ready'&&
                    receipts.receipts.length>0&&JSON.stringify(receipts.receipts)===JSON.stringify(savedReceipts),
                priorHistoryPreserved:JSON.stringify(finished.finishedWorkouts.filter(w=>w.workoutId!==workoutId))===JSON.stringify(prior.finishedWorkouts??[]),
                revisionAdvanced:finished.revision>prior.revision,noActiveWorkout:!finished.activeWorkout};
        }finally{store?.close();await ownership.release();}
    });
    assert.equal(workoutProof.workingSets,2);
    for(const key of ['replay','exactReceipts','priorHistoryPreserved','revisionAdvanced','noActiveWorkout'])assert.equal(workoutProof[key],true,key);
    const original=await snapshot();assert.notEqual(original.raw,baseline.raw);assert.equal(original.pointer,null);
    const approval=page.getByRole('textbox',{name:'Approved router descriptor'});
    await approval.fill(JSON.stringify({...provision.approval,trustId:'0'.repeat(64)}));
    const stage=page.getByRole('button',{name:'Verify and stage signed release pair'});
    await stage.click();await page.getByRole('status').filter({hasText:'PAIR_TRUST_CONFLICT'}).waitFor();
    assert.deepEqual(await snapshot(),original);
    await approval.fill(JSON.stringify(provision.approval));await stage.click();
    await page.getByRole('status').filter({hasText:'Signed pair staged. No update activated.'}).waitFor({timeout:120000});
    assert.deepEqual(await snapshot(),original);
    await page.getByRole('link',{name:'Review staged app update'}).click();
    const install=page.getByRole('button',{name:'Back up and install reviewed update'});
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>
        b.textContent==='Back up and install reviewed update'&&!b.disabled),{},{timeout:30000});
    assert.deepEqual(await snapshot(),original);
    await page.getByRole('button',{name:'Return to app'}).click();
    await health(stable.releaseId);assert.deepEqual(await snapshot(),original);
    await page.goto(origin+'/?isolated-update=1',{waitUntil:'domcontentloaded'});
    await install.click({timeout:30000});await page.waitForURL(origin+'/__rc_route__/app/',{timeout:240000});
    await health(candidate.releaseId);
    const settled=await snapshot();assert.equal(settled.raw,original.raw);assert.equal(settled.barrier,null);
    assert.equal(settled.pointer.state,'healthy');assert.equal(settled.pointer.active,candidate.releaseId);
    await context.setOffline(true);await page.close();
    const reopened=await context.newPage();
    await reopened.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await reopened.waitForURL(origin+'/__rc_route__/app/',{timeout:90000});
    await reopened.waitForFunction(id=>{
        const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
        return h?.state==='healthy'&&h.releaseId===id&&h.attempt===window.__ironBootAttempt&&!!document.querySelector('[data-rewrite-app-shell]');
    },candidate.releaseId,{timeout:90000});
    const offlineTraining=await reopened.evaluate(async proof=>{
        const {fingerprint}=await import('./rewrite-engine/plan-operations.mjs');
        const {restoreWorkout,workoutReceipts}=await import('./rewrite-engine/session-runtime.mjs');
        const raw=await new Promise((resolve,reject)=>{
            const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
            q.onsuccess=()=>{const db=q.result,t=db.transaction('workspace','readonly'),r=t.objectStore('workspace').get('current');
                t.oncomplete=()=>{db.close();resolve(r.result);};t.onabort=()=>{db.close();reject(t.error);};};
            q.onerror=()=>reject(q.error);
        });
        const decoded=typeof raw==='string'?JSON.parse(raw):raw,w=decoded.workspace;
        const workout=w.finishedWorkouts.find(x=>x.workoutId===proof.workoutId);
        const receipts=w.coachingReceipts.filter(r=>r.workoutId===proof.workoutId);
        const rebuilt=workoutReceipts(workout);
        return {exactSource:await fingerprint(w)===proof.sourceFingerprint,exactWorkout:await fingerprint(workout)===proof.workoutFingerprint,
            exactReceipts:await fingerprint(receipts)===proof.receiptFingerprint&&rebuilt.status==='receipts_ready'&&
                JSON.stringify(rebuilt.receipts)===JSON.stringify(receipts),replay:restoreWorkout(workout).status==='session_ready'};
    },workoutProof);
    assert.deepEqual(offlineTraining,{exactSource:true,exactWorkout:true,exactReceipts:true,replay:true});
    if(candidate.files['ui-next/mount.mjs']){
        for(const path of ['ui-next/app.js','ui-next/boards/Onboarding.js','ui-next/boards/Data.js','ui-next/boards/Data.css',
            'ui-next/fonts/roboto-flex.css','ui-next/fonts/roboto-flex-latin-standard-normal.woff2'])
            assert.ok(candidate.files[path],path);
        assert.ok(!Object.keys(candidate.files).some(p=>/^ui-next\/(?:dev\.|tools\/|fixtures\/|shared-fixtures\/|boards\/logic\/)/.test(p)));
        await reopened.locator('[data-isolated-definitive-shell] [data-ui-next]').waitFor();
        await reopened.waitForFunction(()=>!!globalThis.__nx&&!!document.querySelector('[data-ui-next] .nx-main > *'));
        // Explicit route entry to exercise lazy board JS and CSS while offline.
        // This is not a complete navigation or visual acceptance claim.
        await reopened.evaluate(()=>globalThis.__nx.go('Data'));
        const exportButton=reopened.getByRole('button',{name:/Export history as CSV/});
        await exportButton.waitFor({timeout:30000});
        await reopened.evaluate(()=>{
            globalThis.__rcCsvBlobs=[];
            const create=URL.createObjectURL.bind(URL);
            URL.createObjectURL=blob=>{globalThis.__rcCsvBlobs.push(blob);return create(blob);};
        });
        await exportButton.click();
        await reopened.waitForFunction(()=>globalThis.__rcCsvBlobs.length===1,{},{timeout:30000});
        const csvProof=await reopened.evaluate(async()=>{
            const csv=await globalThis.__rcCsvBlobs[0].text();
            const {fingerprint}=await import('./rewrite-engine/plan-operations.mjs');
            const raw=await new Promise((resolve,reject)=>{
                const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
                q.onsuccess=()=>{const db=q.result,t=db.transaction('workspace','readonly'),r=t.objectStore('workspace').get('current');
                    t.oncomplete=()=>{db.close();resolve(r.result);};t.onabort=()=>{db.close();reject(t.error);};};
                q.onerror=()=>reject(q.error);
            });
            return {csv,workspaceFingerprint:await fingerprint((typeof raw==='string'?JSON.parse(raw):raw).workspace),
                cssLoaded:[...document.querySelectorAll('link[data-board]')].some(x=>x.dataset.board==='Data'&&!!x.sheet)};
        });
        assert.equal(csvProof.workspaceFingerprint,workoutProof.sourceFingerprint);
        assert.ok(csvProof.csv.includes(workoutProof.workoutId));assert.equal(csvProof.csv.trimEnd().split(/\r?\n/).length,3);
        assert.equal(csvProof.cssLoaded,true);
        console.log('IRON_DEFINITIVE_PORTABLE_OFFLINE',JSON.stringify({actualFencedShell:true,noDemoInventory:true,offlineLazyData:true,
            actualCsvRows:2,exactSource:true,cssLoaded:true,published:false,physicalDevice:false}));
    }
    await context.close();
    console.log('IRON_USB_PAIR_TRAINING_CONTINUITY',JSON.stringify({workingSets:workoutProof.workingSets,replay:workoutProof.replay,
        exactReceipts:workoutProof.exactReceipts,priorHistoryPreserved:workoutProof.priorHistoryPreserved,offlineTraining,
        distinctSources:stable.sourceCommit!==candidate.sourceCommit}));
    console.log('IRON_USB_PAIR_BROWSER_REHEARSAL',JSON.stringify({bodyRefused:true,unapprovedContextRefused:true,forgedTrustRefused:true,
        bothSignedPackagesStaged:true,noAutomaticActivation:true,declineUnchanged:true,actualFreshButtonActivation:true,
        exactWorkspace:true,candidateOffline:true,physicalDevice:false,published:false}));
}finally{await browser?.close();server.kill();}
