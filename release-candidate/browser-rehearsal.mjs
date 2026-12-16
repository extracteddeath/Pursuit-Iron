// Actual mobile Chromium PWA, exclusively synthetic fresh origins.
// Never inspect production or user data. This is not physical-device certification.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {inventory,sha256} from './package-integrity.mjs';
import {provisionTrustedRouter} from './router-provision.mjs';
import {join,extname} from 'node:path';
import {createPublicKey,generateKeyPairSync} from 'node:crypto';
import {chromium,devices} from 'playwright';
const [root,origin,secondRoot,publicKeyPath]=process.argv.slice(2),u=new URL(origin);
let serving=root,routeWorker=null;
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
    '.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
const server=createServer((req,res)=>{
    try{
        let path=new URL(req.url,origin).pathname.slice(1)||'index.html';
        if(req.method==='GET'&&path==='__rc_barrier_harness__'){
            res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});res.end('<!doctype html><title>Isolated storage test</title>');return;
        }
        if(req.method==='GET'&&path==='__rc_route__/worker.js'&&routeWorker){
            res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'});res.end(routeWorker);return;
        }
        const staging=req.method==='POST'&&path.startsWith('__rc_detached__/')&&secondRoot;
        if(req.method!=='GET'&&!staging)throw Error('invalid method');
        if(staging)path=path.slice('__rc_detached__/'.length);
        if(path.split('/').some(s=>s==='..'||s.startsWith('.')))throw Error('invalid');
        const bytes=readFileSync(join(staging?secondRoot:serving,path));
        res.writeHead(200,{'content-type':mime[extname(path)]??'application/octet-stream','cache-control':'no-store'});res.end(bytes);
    }catch{res.writeHead(404);res.end('missing');}
});
await new Promise(resolve=>server.listen(Number(u.port),u.hostname,resolve));
const browser=await chromium.launch({headless:true});
try{
    const ctx=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'allow'});let page=await ctx.newPage();
    const bootFailures=[];
    const observeFailures=p=>{p.on('requestfailed',r=>{bootFailures.push({url:r.url(),error:r.failure()?.errorText});if(bootFailures.length>30)bootFailures.shift();});p.on('pageerror',e=>{bootFailures.push({error:e.message});if(bootFailures.length>30)bootFailures.shift();});};
    observeFailures(page);
    const bootDiagnostics=async(label)=>{
        try{await page.locator('[data-rewrite-app-shell]').waitFor({timeout:120000});}
        catch(error){
            console.log('IRON_BOOT_REQUEST_FAILURES',JSON.stringify(bootFailures));
            console.log('IRON_BOOT_FAILURE_DIAGNOSTICS',JSON.stringify(await page.evaluate(async label=>{
                const reg=await navigator.serviceWorker.getRegistration();
                const locks=await navigator.locks?.query();
                return {label,health:localStorage.getItem('iron:isolated-rc-boot-health-v1'),
                    attempt:window.__ironBootAttempt??null,mounted:window.__pursuitMounted===true,controller:navigator.serviceWorker.controller?.state,
                    active:reg?.active?.state,waiting:reg?.waiting?.state,installing:reg?.installing?.state,
                    locks:locks?.held?.map(x=>({name:x.name,mode:x.mode})),cacheNames:await caches.keys(),
                    recoveryVisible:!!document.querySelector('[data-engine-recovery]')};
            },label).catch(e=>({label,diagnosticError:String(e)}))));
            throw error;
        }
    };
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await bootDiagnostics('initial');
    await page.waitForFunction(()=>window.__pursuitMounted===true&&!!navigator.serviceWorker.controller);
    const healthReady=()=>page.waitForFunction(()=>{const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');return h?.state==='healthy'&&typeof window.__ironBootAttempt==='string'&&h.attempt===window.__ironBootAttempt&&window.__pursuitMounted===true;});
    await healthReady();
    const before=await page.evaluate(async()=>{
        const read=()=>new Promise((resolve,reject)=>{
            const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
            q.onsuccess=()=>{const db=q.result,r=db.transaction('workspace','readonly').objectStore('workspace').get('current');
                r.onsuccess=()=>{db.close();resolve(r.result);};r.onerror=()=>reject(r.error);};q.onerror=()=>reject(q.error);
        });
        return {raw:await read(),fence:localStorage.getItem('wpb:engine-authority-v1'),
            legacy:localStorage.getItem('wpb:v1'),live:localStorage.getItem('wpb:live'),caches:await caches.keys()};
    });
    assert.ok(before.raw&&before.fence);assert.equal(before.legacy,null);assert.equal(before.live,null);
    assert.ok(before.caches.some(k=>k.startsWith('pursuit-iron-isolated-rc:')));
    assert.ok(!before.caches.some(k=>k.startsWith('pursuit-iron-production')));
    // Different signed build at same local origin cannot install simply
    // because a page closes. Preserve old worker and exact offline shell.
    if(secondRoot){
        const envelope=JSON.parse(readFileSync(join(secondRoot,'candidate-release.json'),'utf8'));
        const current=JSON.parse(JSON.parse(readFileSync(join(root,'candidate-release.json'),'utf8')).payload);
        const pinnedKey=[...createPublicKey(readFileSync(publicKeyPath)).export({type:'spki',format:'der'})];
        const actualInventory=inventory(secondRoot).filter(p=>p!=='candidate-release.json');
        const stageProof=await page.evaluate(async({envelope,current,pinnedKey,origin,actualInventory})=>{
            const {stageCandidate,verifyStagedCandidate,openCandidateStaging,openPinnedCandidateReader}=await import('/release-candidate/detached-staging.mjs');
            const context={origin,channel:'experimental',current},key=new Uint8Array(pinnedKey);
            const args={envelope,pinnedKey:key,context,inventory:actualInventory};
            const releaseId=JSON.parse(envelope.payload).releaseId;
            const readAsset=async path=>{
                const r=await fetch('/__rc_detached__/'+path,{method:'POST',cache:'no-store',redirect:'error'});
                if(!r.ok)throw Error('detached asset missing');
                return r.arrayBuffer();
            };
            let staging=await openCandidateStaging(indexedDB);
            try{
                const extra=await stageCandidate({...args,inventory:[...actualInventory,'unexpected.js'],readAsset,staging});
                const corrupt=await stageCandidate({...args,readAsset:async path=>{
                    const bytes=await readAsset(path);return path===actualInventory[0]?new ArrayBuffer(0):bytes;
                },staging});
                const absent=(await staging.read(releaseId))===null;
                const staged=await stageCandidate({...args,readAsset,staging});
                staging.close();staging=await openCandidateStaging(indexedDB);
                const cold=await verifyStagedCandidate({...args,staging});
                const record=await staging.read(releaseId);
                // Exercise revalidation against damaged detached storage, never
                // modify the serving cache or the training database.
                const damaged=structuredClone(record);
                damaged.entries[0].bytes=new ArrayBuffer(0);
                const bad=await verifyStagedCandidate({...args,staging:{read:async()=>damaged}});
                const reader=await openPinnedCandidateReader({...args,staging});
                const pinned=await reader.read(releaseId,'index.html');
                const original=new Uint8Array(pinned.bytes).slice();
                new Uint8Array(pinned.bytes).fill(0);
                const reread=await reader.read(releaseId,'index.html');
                const wrongVersion=await reader.read(current.releaseId,'index.html');
                const wrongPath=await reader.read(releaseId,'../index.html');
                const pinnedProof={verified:pinned.status==='pinned_asset_verified',
                    immutable:original.every((v,i)=>v===new Uint8Array(reread.bytes)[i]),
                    wrongVersionRefused:wrongVersion.reason==='PINNED_ASSET_SCOPE_MISMATCH',
                    wrongPathRefused:wrongPath.reason==='PINNED_ASSET_SCOPE_MISMATCH'};
                const duplicate=await staging.create(record);
                const final=await verifyStagedCandidate({...args,staging});
                return {extraRefused:extra.reason==='STAGE_INVENTORY_MISMATCH',
                    corruptRefused:corrupt.reason==='STAGE_ASSET_INTEGRITY_CONFLICT',noPartialRecord:absent,
                    staged:staged.status==='candidate_staged',cold:cold.status==='staged_candidate_verified',
                    files:cold.files,damagedRefused:bad.reason==='STAGED_INVENTORY_OR_BYTES_INVALID',
                    duplicateRefused:duplicate===false,finalVerified:final.status==='staged_candidate_verified',
                    activationLocked:cold.mayActivate===false,pinnedProof};
            }finally{staging.close();}
        },{envelope,current,pinnedKey,origin,actualInventory});
        assert.deepEqual(stageProof,{extraRefused:true,corruptRefused:true,noPartialRecord:true,staged:true,cold:true,
            files:actualInventory.length,damagedRefused:true,duplicateRefused:true,finalVerified:true,activationLocked:true,pinnedProof:{verified:true,immutable:true,wrongVersionRefused:true,wrongPathRefused:true}});
        console.log('IRON_DETACHED_ASSET_STAGING',JSON.stringify(stageProof));
        const prepared=await page.evaluate(async({envelope,current,pinnedKey,origin})=>{
            const {openUpdateJournal,reviewAppUpdate,prepareAppUpdate,verifyPreparedUpdate,reviewPreparedUpdateDiscard,discardPreparedUpdate}=await import('/release-candidate/update-safety.mjs');
            const store={read:()=>new Promise((resolve,reject)=>{
                const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
                q.onsuccess=()=>{const db=q.result,r=db.transaction('workspace','readonly').objectStore('workspace').get('current');
                    r.onsuccess=()=>{db.close();resolve(JSON.parse(r.result).workspace);};r.onerror=()=>reject(r.error);};q.onerror=()=>reject(q.error);
            })};
            const args={store,envelope,pinnedKey:new Uint8Array(pinnedKey),context:{origin,channel:'experimental',current}};
            const initialWorkspace=await store.read();
            let journal=await openUpdateJournal(indexedDB);
            try{
                const review=await reviewAppUpdate(args);
                if(review.status!=='app_update_review')return review;
                const result=await prepareAppUpdate({...args,journal,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
                if(result.status!=='app_update_prepared')return result;
                const key=await journal.readDeviceKey(),record=await journal.read();
                journal.close();journal=await openUpdateJournal(indexedDB);
                const cold=await verifyPreparedUpdate({...args,journal});
                // Two real IDB connections race the exact same discard.
                // Neither declined nor forged consent can remove the record.
                const discardReview=await reviewPreparedUpdateDiscard({journal});
                const approval={accepted:true,fingerprint:discardReview.approvalFingerprint};
                const discard=(j,a)=>discardPreparedUpdate({journal:j,review:discardReview,approval:a});
                const declined=await discard(journal,{...approval,accepted:false});
                const forged=await discard(journal,{...approval,fingerprint:'forged'});
                const untouched=JSON.stringify(await journal.read())===JSON.stringify(record);
                const other=await openUpdateJournal(indexedDB);
                let raced;
                try{raced=await Promise.all([discard(journal,approval),discard(other,approval)]);}
                finally{other.close();}
                journal.close();journal=await openUpdateJournal(indexedDB);
                const cleared=(await journal.read())===null&&(await journal.readDeviceKey())===null;
                const retryReview=await reviewAppUpdate(args);
                const retry=await prepareAppUpdate({...args,journal,review:retryReview,
                    approval:{accepted:true,fingerprint:retryReview.approvalFingerprint}});
                const stale=await discard(journal,approval);
                const retryCold=await verifyPreparedUpdate({...args,journal});
                const discardProof={declined:declined.reason==='EXACT_DISCARD_APPROVAL_REQUIRED',
                    forged:forged.reason==='EXACT_DISCARD_APPROVAL_REQUIRED',untouched,
                    singleWinner:raced.filter(x=>x.status==='prepared_update_discarded').length===1&&
                        raced.filter(x=>x.reason==='DISCARD_REVIEW_STALE').length===1,
                    cleared, freshRetry:retry.status==='app_update_prepared'&&retryCold.status==='prepared_update_verified',
                    staleRefused:stale.reason==='DISCARD_REVIEW_STALE',
                    trainingUnchanged:JSON.stringify(await store.read())===JSON.stringify(initialWorkspace)};
                return {status:cold.status,nonExtractable:key.extractable===false,wrapped:!!record.deviceRecovery,
                    mayActivate:cold.mayActivate,backupVerified:cold.backupVerified,discardProof};
            }finally{journal.close();}
        },{envelope,current,pinnedKey,origin});
        assert.deepEqual(prepared,{status:'prepared_update_verified',nonExtractable:true,wrapped:true,mayActivate:false,backupVerified:true,
            discardProof:{declined:true,forged:true,untouched:true,singleWinner:true,cleared:true,freshRetry:true,staleRefused:true,trainingUnchanged:true}});
        console.log('IRON_PREPARED_UPDATE_DISCARD',JSON.stringify(prepared.discardProof));
        console.log('IRON_DEVICE_UPDATE_BACKUP',JSON.stringify({realIndexedDB:true,nonExtractable:true,noPassphraseEntry:true,
            exactCanonicalBackup:true,coldReplay:true,activationLocked:true}));
        serving=secondRoot;
        const rejected=await page.evaluate(async()=>{
            const r=await navigator.serviceWorker.getRegistration();
            await r.update();
            const w=r.installing||r.waiting;
            if(!w)return true;
            if(w.state==='redundant')return true;
            return new Promise((resolve,reject)=>{
                const timer=setTimeout(()=>reject(Error('update did not terminate')),30000);
                w.addEventListener('statechange',()=>{if(w.state==='redundant'||w.state==='installed'||w.state==='activated'){
                    clearTimeout(timer);resolve(w.state==='redundant');}});
            });
        });
        assert.equal(rejected,true);
        assert.equal(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),false);
        // Natural activation after all clients close must not circumvent
        // the locked update. A new document still receives the old bytes.
        await page.close();page=await ctx.newPage();observeFailures(page);
        await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
        await bootDiagnostics('after-unapproved-worker');
        await healthReady();
    }
    await ctx.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await bootDiagnostics('offline-reload');
    await page.waitForFunction(()=>window.__pursuitMounted===true);
    const after=await page.evaluate(async()=>{
        const raw=await new Promise((resolve,reject)=>{
            const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
            q.onsuccess=()=>{const db=q.result,r=db.transaction('workspace','readonly').objectStore('workspace').get('current');
                r.onsuccess=()=>{db.close();resolve(r.result);};r.onerror=()=>reject(r.error);};q.onerror=()=>reject(q.error);
        });
        return {raw,fence:localStorage.getItem('wpb:engine-authority-v1'),legacy:localStorage.getItem('wpb:v1'),live:localStorage.getItem('wpb:live')};
    });
    assert.deepEqual(after,{raw:before.raw,fence:before.fence,legacy:null,live:null});
    await healthReady();
    // Repeated cold navigation with the network disabled. Every boot
    // must get a distinct epoch and preserve the exact authoritative bytes.
    const attempts=[await page.evaluate(()=>window.__ironBootAttempt)];
    for(let i=0;i<3;i++){
        await page.close();page=await ctx.newPage();observeFailures(page);
        await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
        await bootDiagnostics('offline-cold-'+i);await healthReady();
        attempts.push(await page.evaluate(()=>window.__ironBootAttempt));
    }
    assert.equal(new Set(attempts).size,4);
    console.log('IRON_OFFLINE_COLD_REOPEN',JSON.stringify({successfulBoots:4,distinctEpochs:true}));
    // Deliberately corrupt one executable cached file. Offline must not
    // execute it or mark startup healthy. Reconnect only to the exact
    // original package and let the worker repair those same bytes.
    await page.evaluate(async()=>{
        const id=(await caches.keys()).find(k=>k.startsWith('pursuit-iron-isolated-rc:'));
        const c=await caches.open(id);
        await c.put(new URL('/modules/main.js',location.origin),new Response('throw Error("tampered")',{headers:{'content-type':'text/javascript'}}));
    });
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null')?.state==='failed',{},{timeout:90000});
    assert.equal(await page.locator('[data-rewrite-app-shell]').count(),0);
    serving=root;await ctx.setOffline(false);
    await page.reload({waitUntil:'domcontentloaded'});
    await bootDiagnostics('online-repair');
    await healthReady();
    const finalRaw=await page.evaluate(()=>new Promise((resolve,reject)=>{
        const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
        q.onsuccess=()=>{const db=q.result,r=db.transaction('workspace','readonly').objectStore('workspace').get('current');
            r.onsuccess=()=>{db.close();resolve(r.result);};r.onerror=()=>reject(r.error);};q.onerror=()=>reject(q.error);
    }));
    assert.equal(finalRaw,before.raw);
    console.log('IRON_STARTUP_INTEGRITY_REPAIR',JSON.stringify({tamperedOfflineCodeRefused:true,
        unhealthyBootRecorded:true,exactOnlineRepair:true,workspaceUnchanged:true}));
    if(secondRoot){
        const current=JSON.parse(JSON.parse(readFileSync(join(root,'candidate-release.json'),'utf8')).payload);
        const provision=provisionTrustedRouter({incumbentRoot:root,candidateRoot:secondRoot,
            publicKey:readFileSync(publicKeyPath),origin,incumbentSourceCommit:current.sourceCommit,
            candidateSourceCommit:JSON.parse(JSON.parse(readFileSync(join(secondRoot,'candidate-release.json'),'utf8')).payload).sourceCommit});
        routeWorker=provision.source;
        const baseline=await page.evaluate(async approval=>{
            const {installTrustedRehearsalRouter}=await import('/release-candidate/router-install.mjs');
            const ordinary=(await fetch(approval.scriptPath)).status;
            const denied=await installTrustedRehearsalRouter({...approval,scriptDigest:'0'.repeat(64)});
            const installed=await installTrustedRehearsalRouter(approval);
            const saved=JSON.parse(localStorage.getItem('iron:isolated-router-approval-v1')||'null');
            return {ordinaryRefused:ordinary===503,badDigestRefused:denied.reason==='ROUTER_SCRIPT_DIGEST_MISMATCH',
                installed:installed.status==='router_provisioned'&&!installed.alreadyInstalled,
                exactApproval:JSON.stringify(saved)===JSON.stringify(approval),baselineMounted:window.__pursuitMounted===true};
        },provision.approval);
        assert.deepEqual(baseline,{ordinaryRefused:true,badDigestRefused:true,installed:true,exactApproval:true,baselineMounted:true});
        await ctx.setOffline(true);
        await page.close();page=await ctx.newPage();observeFailures(page);
        await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
        await bootDiagnostics('provisioned-baseline-offline');await healthReady();
        assert.equal(new URL(page.url()).pathname,'/');
        const cold=await page.evaluate(async approval=>{
            const {installTrustedRehearsalRouter}=await import('/release-candidate/router-install.mjs');
            const result=await installTrustedRehearsalRouter(approval);
            const raw=await new Promise((resolve,reject)=>{
                const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
                q.onsuccess=()=>{const db=q.result,t=db.transaction('workspace','readonly'),r=t.objectStore('workspace').get('current');
                    t.oncomplete=()=>{db.close();resolve(r.result);};t.onabort=()=>{db.close();reject(t.error);};};
                q.onerror=()=>reject(q.error);
            });
            return {replayed:result.status==='router_provisioned'&&result.alreadyInstalled,raw};
        },provision.approval);
        assert.equal(cold.replayed,true);assert.equal(cold.raw,before.raw);
        console.log('IRON_INSTALLED_BASELINE_PROVISION',JSON.stringify({...baseline,offlineReplay:true,workspaceUnchanged:true}));
        await ctx.setOffline(false);
    }
    await ctx.close();
    // A separate synthetic browser origin partition, real Web Lock and real
    // authoritative store. Seed only the fresh synthetic mounted snapshot
    // captured above; never use an existing user's browser profile.
    const barrierContext=await browser.newContext({serviceWorkers:'allow'});
    try{
        const harness=await barrierContext.newPage();
        await harness.goto(origin+'/__rc_barrier_harness__');
        const barrierProof=await harness.evaluate(async raw=>{
            const {createAppStorageOwnership,ENGINE_WORKSPACE_DB}=await import('/modules/app-storage-ownership.js');
            const {openBrowserWorkspaceStore}=await import('/rewrite-engine/browser-workspace-store.mjs');
            const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
            const ownership=createAppStorageOwnership(navigator.locks);
            await ownership.acquire();
            let first=await openBrowserWorkspaceStore({indexedDB,ownership}),second;
            const seed=()=>new Promise((resolve,reject)=>{
                const q=indexedDB.open(ENGINE_WORKSPACE_DB);
                q.onsuccess=()=>{
                    const db=q.result,t=db.transaction('workspace','readwrite',{durability:'strict'});
                    t.objectStore('workspace').add(raw,'current');
                    t.oncomplete=()=>{db.close();resolve();};t.onabort=()=>{db.close();reject(t.error);};
                };q.onerror=()=>reject(q.error);
            });
            try{
                await seed();
                const prior=await first.read(),expected={revision:prior.revision,fingerprint:await fingerprint(prior)};
                const token='a'.repeat(64),wrong='b'.repeat(64);
                second=await openBrowserWorkspaceStore({indexedDB,ownership});
                const stale=await first.acquireAppUpdateBarrier({expected:{...expected,revision:expected.revision+1},token});
                const attempts=await Promise.all([first.acquireAppUpdateBarrier({expected,token}),
                    second.acquireAppUpdateBarrier({expected,token:wrong})]);
                const winner=attempts[0]?token:wrong,loser=attempts[0]?wrong:token;
                const next={...prior,revision:prior.revision+1};
                const denied=async fn=>{try{await fn();return false;}catch(e){return e.code==='WORKSPACE_APP_UPDATE_WRITE_LOCK';}};
                const blocked=await denied(()=>second.compareAndSwap(expected,next));
                const restoreBlocked=await denied(()=>second.compareAndSwapRestore(expected,next));
                const forged=await first.releaseAppUpdateBarrier({expected,token:loser});
                first.close();second.close();second=null;
                await ownership.release();await ownership.acquire();
                first=await openBrowserWorkspaceStore({indexedDB,ownership});
                const coldBlocked=await denied(()=>first.compareAndSwap(expected,next));
                const unchanged=await fingerprint(await first.read())===expected.fingerprint;
                const released=await first.releaseAppUpdateBarrier({expected,token:winner});
                const resumed=await first.compareAndSwap(expected,next);
                const final=await first.read();
                return {staleRefused:stale===false,singleWinner:attempts.filter(Boolean).length===1,
                    blocked,restoreBlocked,forgedRefused:forged===false,coldBlocked,unchanged,released,resumed,
                    exactNewRevision:await fingerprint(final)===await fingerprint(next)};
            }finally{first.close();second?.close();await ownership.release();}
        },before.raw);
        assert.deepEqual(barrierProof,{staleRefused:true,singleWinner:true,blocked:true,restoreBlocked:true,
            forgedRefused:true,coldBlocked:true,unchanged:true,released:true,resumed:true,exactNewRevision:true});
        console.log('IRON_DURABLE_WORKSPACE_UPDATE_BARRIER',JSON.stringify(barrierProof));
        if(secondRoot){
            const signed=JSON.parse(readFileSync(join(secondRoot,'candidate-release.json'),'utf8'));
            const incumbentEnvelope=JSON.parse(readFileSync(join(root,'candidate-release.json'),'utf8'));
            const current=JSON.parse(incumbentEnvelope.payload);
            const incumbentInventory=inventory(root).filter(p=>p!=='candidate-release.json');
            const pinnedKey=[...createPublicKey(readFileSync(publicKeyPath)).export({type:'spki',format:'der'})];
            const actualInventory=inventory(secondRoot).filter(p=>p!=='candidate-release.json');
            const candidate=JSON.parse(signed.payload);
            const provisionArgs={incumbentRoot:root,candidateRoot:secondRoot,publicKey:readFileSync(publicKeyPath),
                origin,incumbentSourceCommit:current.sourceCommit,candidateSourceCommit:candidate.sourceCommit};
            assert.throws(()=>provisionTrustedRouter({...provisionArgs,publicKey:generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'})}),
                /RELEASE_SIGNATURE_INVALID/);
            assert.throws(()=>provisionTrustedRouter({...provisionArgs,candidateRoot:root}),/RELEASE_SCOPE_MISMATCH/);
            assert.throws(()=>provisionTrustedRouter({...provisionArgs,candidateSourceCommit:'0'.repeat(40)}),/RELEASE_SCOPE_MISMATCH/);
            const provision=provisionTrustedRouter(provisionArgs);
            routeWorker=provision.source;
            const installed=await harness.evaluate(async approval=>{
                const {installTrustedRehearsalRouter}=await import('/release-candidate/router-install.mjs');
                const wrong=await installTrustedRehearsalRouter({...approval,scriptDigest:'0'.repeat(64)});
                const absent=!(await navigator.serviceWorker.getRegistration(location.origin+approval.scope));
                const exact=await installTrustedRehearsalRouter(approval);
                const replay=await installTrustedRehearsalRouter(approval);
                const changed=await installTrustedRehearsalRouter({...approval,trustId:'0'.repeat(64)});
                return {badDigestRefused:wrong.reason==='ROUTER_SCRIPT_DIGEST_MISMATCH',noUnapprovedInstall:absent,
                    exact:exact.status==='router_provisioned'&&exact.trustId===approval.trustId&&!exact.alreadyInstalled,
                    replay:replay.status==='router_provisioned'&&replay.alreadyInstalled,
                    changedTrustRefused:changed.reason==='PERSISTED_ROUTER_TRUST_CONFLICT'};
            },provision.approval);
            assert.deepEqual(installed,{badDigestRefused:true,noUnapprovedInstall:true,exact:true,replay:true,changedTrustRefused:true});
            console.log('IRON_TRUSTED_ROUTER_PROVISION',JSON.stringify({...installed,wrongKeyRefused:true,wrongChannelRefused:true,wrongSourceRefused:true,distinctSources:current.sourceCommit!==candidate.sourceCommit}));
            let candidateDocument;
            await harness.exposeFunction('observePinnedRoute',async state=>{
                const doc=await barrierContext.newPage();
                await doc.goto(origin+'/__rc_route__/',{waitUntil:'domcontentloaded'});
                await doc.waitForFunction(()=>typeof window.routeRelease==='string',{},{timeout:15000});
                const release=await doc.evaluate(()=>window.routeRelease);
                if(state==='probation'){
                    candidateDocument=doc;
                    return {candidateExecuted:release===candidate.releaseId};
                }
                const oldStillPinned=await candidateDocument.evaluate(async()=>{
                    const r=await fetch('./asset/candidate-identity.mjs',{cache:'no-store'});
                    return {ok:r.ok,code:await r.text()};
                });
                const forged=await doc.evaluate(async()=>(await fetch('./asset/candidate-identity.mjs?release=forged')).status);
                const outside=await harness.evaluate(async()=>(await fetch('/__rc_route__/asset/candidate-identity.mjs')).status);
                await candidateDocument.close();await doc.close();
                return {incumbentExecuted:release===current.releaseId,
                    oldDocumentPinned:oldStillPinned.ok&&oldStillPinned.code.includes(candidate.releaseId),
                    forgedRefused:forged===503,outsideRefused:outside!==200};
            });
            // Copy only the synthetic fresh authority marker from the
            // earlier mounted isolated browser, never real training data.
            await harness.evaluate(fence=>localStorage.setItem('wpb:engine-authority-v1',fence),before.fence);
            await harness.exposeFunction('observeFullRoutedApp',async expectedRelease=>{
                const doc=await barrierContext.newPage();
                try{
                    await doc.goto(origin+'/__rc_route__/app/',{waitUntil:'domcontentloaded'});
                    await doc.locator('[data-rewrite-app-shell]').waitFor({timeout:120000});
                    await doc.waitForFunction(release=>{
                        const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
                        return h?.state==='healthy'&&h.releaseId===release&&window.__pursuitMounted===true;
                    },expectedRelease,{timeout:60000});
                    const proof=await doc.evaluate(async()=>{
                        const id=await import('./candidate-identity.mjs');
                        const denied=await fetch('/modules/main.js');
                        return {releaseId:id.releaseId,unversionedRefused:denied.status===503,
                            mounted:!!document.querySelector('[data-rewrite-app-shell]')};
                    });
                    return {exactRelease:proof.releaseId===expectedRelease,
                        unversionedRefused:proof.unversionedRefused,mounted:proof.mounted};
                }finally{await doc.close();}
            });
            await harness.exposeFunction('observeAutomaticRecovery',async ({expectedRelease,events,reviewedAction=false})=>{
                const doc=await barrierContext.newPage();
                try{
                    await doc.goto(origin+(reviewedAction?'/?isolated-update=1':'/'),{waitUntil:'domcontentloaded'});
                    if(reviewedAction){
                        await doc.locator('[data-isolated-update-review]').waitFor({timeout:30000});
                        await doc.getByRole('button',{name:'Back up and install reviewed update'}).click({timeout:30000});
                    }
                    await doc.waitForURL(origin+'/__rc_route__/app/',{timeout:240000});
                    await doc.locator('[data-rewrite-app-shell]').waitFor({timeout:90000});
                    await doc.waitForFunction(release=>{
                        const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
                        return h?.state==='healthy'&&h.releaseId===release&&h.attempt===window.__ironBootAttempt&&window.__pursuitMounted===true;
                    },expectedRelease,{timeout:60000});
                    const result=await doc.evaluate(async()=>{
                        const id=await import('./candidate-identity.mjs');
                        const denied=await fetch('/modules/main.js');
                        const recovery=JSON.parse(sessionStorage.getItem('iron:isolated-recovery-result-v1')||'null');
                        return {releaseId:id.releaseId,unversionedRefused:denied.status===503,
                            mounted:!!document.querySelector('[data-rewrite-app-shell]'),recovery};
                    });
                    return {exactRelease:result.releaseId===expectedRelease,unversionedRefused:result.unversionedRefused,
                        mounted:result.mounted,automaticRecovery:result.recovery?.releaseId===expectedRelease&&
                            JSON.stringify(result.recovery.events)===JSON.stringify(events)};
                }finally{await doc.close();}
            });
            await harness.exposeFunction('observePendingReview',async ()=>{
                const doc=await barrierContext.newPage();
                try{
                    await doc.goto(origin+'/',{waitUntil:'domcontentloaded'});
                    await doc.waitForURL(origin+'/?isolated-update=1',{timeout:60000});
                    await doc.locator('[data-isolated-update-review]').waitFor({timeout:30000});
                    await doc.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>
                        b.textContent==='Back up and install reviewed update'&&!b.disabled),{},{timeout:30000});
                    return {reviewVisible:true,trainingRefused:await doc.locator('[data-rewrite-app-shell]').count()===0};
                }finally{await doc.close();}
            });
            await harness.exposeFunction('observeCancelledReview',async expectedRelease=>{
                const doc=await barrierContext.newPage();
                try{
                    await doc.goto(origin+'/',{waitUntil:'domcontentloaded'});
                    await doc.waitForURL(origin+'/?isolated-update=1',{timeout:60000});
                    await doc.locator('[data-isolated-update-review]').waitFor({timeout:30000});
                    const button=doc.getByRole('button',{name:'Cancel pending update and keep current version'});
                    await button.waitFor({timeout:30000});
                    const noTraining=await doc.locator('[data-rewrite-app-shell]').count()===0;
                    const activationRefused=await doc.getByRole('button',{name:'Back up and install reviewed update'}).isDisabled();
                    await button.click({timeout:30000});
                    await doc.waitForURL(origin+'/__rc_route__/app/',{timeout:90000});
                    await doc.locator('[data-rewrite-app-shell]').waitFor({timeout:90000});
                    await doc.waitForFunction(release=>{
                        const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
                        return h?.state==='healthy'&&h.releaseId===release&&h.attempt===window.__ironBootAttempt;
                    },expectedRelease,{timeout:60000});
                    return {noTraining,activationRefused,exactIncumbent:await doc.evaluate(async()=> (await import('./candidate-identity.mjs')).releaseId)===expectedRelease};
                }finally{await doc.close();}
            });
            await harness.exposeFunction('observeFailedRoutedApp',async expectedRelease=>{
                // Harness retains the real exclusive storage lease. Candidate
                // startup must fail closed and report failure, not mount.
                const doc=await barrierContext.newPage();
                try{
                    await doc.goto(origin+'/__rc_route__/app/',{waitUntil:'domcontentloaded'});
                    await doc.waitForFunction(release=>{
                        const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
                        return h?.state==='failed'&&h.releaseId===release&&h.attempt===window.__ironBootAttempt;
                    },expectedRelease,{timeout:90000});
                    return await doc.evaluate(()=>({shellRefused:!document.querySelector('[data-rewrite-app-shell]'),
                        recoveryShown:!!document.querySelector('[data-storage-busy="true"]')}));
                }finally{await doc.close();}
            });
            const proof=await harness.evaluate(async({signed,current,pinnedKey,origin,actualInventory,incumbentEnvelope,incumbentInventory,routerApproval})=>{
                const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
                const {openBrowserWorkspaceStore}=await import('/rewrite-engine/browser-workspace-store.mjs');
                const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
                const {openUpdateJournal,reviewAppUpdate,prepareAppUpdate,reviewPreparedUpdateDiscard,discardPreparedUpdate}=await import('/release-candidate/update-safety.mjs');
                const {stageCandidate,openCandidateStaging,retainIncumbent,verifyRetainedIncumbent,openPinnedIncumbentReader}=await import('/release-candidate/detached-staging.mjs');
                const {reserveUpdateHandoff,resumeUpdateHandoff,abortUpdateHandoff}=await import('/release-candidate/update-handoff.mjs');
                const {readRoutedBootReceipt,settleRehearsalProbation,finishRehearsalSelection,recoverRehearsalStartup}=await import('/release-candidate/probation-rehearsal.mjs');
                const ownership=createAppStorageOwnership(navigator.locks);
                await ownership.acquire();
                let store=await openBrowserWorkspaceStore({indexedDB,ownership});
                let journal=await openUpdateJournal(indexedDB),staging=await openCandidateStaging(indexedDB);
                const args=()=>({store,journal,staging,locks:navigator.locks,envelope:signed,
                    pinnedKey:new Uint8Array(pinnedKey),context:{origin,channel:'experimental',current}});
                const readAsset=async path=>{
                    const r=await fetch('/__rc_detached__/'+path,{method:'POST',cache:'no-store',redirect:'error'});
                    if(!r.ok)throw Error('missing');return r.arrayBuffer();
                };
                const reopen=async()=>{
                    journal.close();staging.close();store.close();
                    await ownership.release();await ownership.acquire();
                    store=await openBrowserWorkspaceStore({indexedDB,ownership});
                    journal=await openUpdateJournal(indexedDB);staging=await openCandidateStaging(indexedDB);
                };
                const observeFull=async (releaseId,recoveryEvents=null,reviewedAction=false)=>{
                    store.close();
                    await ownership.release();
                    try{return recoveryEvents?await window.observeAutomaticRecovery({expectedRelease:releaseId,events:recoveryEvents,reviewedAction}):await window.observeFullRoutedApp(releaseId);}
                    finally{
                        // Closing the real app document releases its exclusive
                        // lease. Never acquire concurrently with that writer.
                        for(let i=0;i<100;i++){
                            const locks=await navigator.locks.query();
                            if(!locks.held.some(x=>x.name==='pursuit-iron:wpb-storage'))break;
                            await new Promise(resolve=>setTimeout(resolve,50));
                        }
                        await ownership.acquire();
                        store=await openBrowserWorkspaceStore({indexedDB,ownership});
                    }
                };
                try{
                    const before=await store.read(),beforeHash=await fingerprint(before);
                    const review=await reviewAppUpdate(args());
                    const prepared=await prepareAppUpdate({...args(),review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
                    const missing=await reserveUpdateHandoff(args());
                    const staged=await stageCandidate({...args(),inventory:actualInventory,readAsset});
                    const interrupted=await reserveUpdateHandoff({...args(),store:{...store,
                        acquireAppUpdateBarrier:async()=>{throw Error('simulated interruption before barrier');}}});
                    const reserved=(await journal.read()).state==='reserved'&&(await store.readAppUpdateBarrier())===null;
                    const discardRefused=(await reviewPreparedUpdateDiscard({journal})).reason==='NO_DISCARDABLE_PREPARATION';
                    await reopen();
                    const interrupted2=await resumeUpdateHandoff({...args(),journal:{...journal,
                        transitionReservation:async(a,b)=>{if(b.state==='locked')throw Error('simulated interruption after barrier');return journal.transitionReservation(a,b);}}});
                    const marker=await store.readAppUpdateBarrier(),pending=await journal.read();
                    const barrierSurvived=marker?.token===pending.reservation?.token&&pending.state==='reserved';
                    await reopen();
                    // Legacy internal abort must also persist intent before
                    // releasing a reserved-but-not-locked barrier.
                    const lostLegacyAbort=await abortUpdateHandoff({...args(),journal:{...journal,
                        transitionReservation:async(a,b)=>{if(b.state==='prepared')throw Error('legacy abort lost after release');return journal.transitionReservation(a,b);}}});
                    const abortingLegacy=await journal.read(),legacyNoBarrier=await store.readAppUpdateBarrier()===null;
                    await reopen();
                    const legacyResume=await resumeUpdateHandoff(args());
                    const legacyDone=await abortUpdateHandoff(args());
                    const legacyPrepared=await journal.read();
                    const legacyAbortProof={interrupted:lostLegacyAbort.reason==='UPDATE_HANDOFF_INTERRUPTED',
                        durableIntent:abortingLegacy.state==='aborting'&&abortingLegacy.reservation.token===pending.reservation.token,
                        legacyNoBarrier,noRestart:legacyResume.reason==='UPDATE_RESERVATION_INVALID',
                        cancelled:legacyDone.status==='update_handoff_aborted'&&legacyPrepared.state==='prepared',
                        exactBackup:legacyPrepared.backupFingerprint===pending.backupFingerprint&&
                            JSON.stringify(legacyPrepared.encryptedBackup)===JSON.stringify(pending.encryptedBackup),
                        sourceUnchanged:await fingerprint(await store.read())===beforeHash};
                    const locked=await reserveUpdateHandoff(args());
                    const next={...before,revision:before.revision+1};
                    const expected={revision:before.revision,fingerprint:beforeHash};
                    let blocked=false;try{await store.compareAndSwap(expected,next);}catch(e){blocked=e.code==='WORKSPACE_APP_UPDATE_WRITE_LOCK';}
                    // Preserve the exact known running signed package before
                    // selecting candidate code in the rehearsal-only pointer.
                    const currentFingerprint=await fingerprint(incumbentEnvelope.payload);
                    const incumbentArgs={envelope:incumbentEnvelope,pinnedKey:new Uint8Array(pinnedKey),
                        context:{origin,channel:current.channel,current:{...current,manifestFingerprint:currentFingerprint}},
                        inventory:incumbentInventory,staging,readAsset:async path=>{
                            const r=await fetch('/'+path,{cache:'no-store',redirect:'error'});
                            if(!r.ok)throw Error('missing incumbent');return r.arrayBuffer();
                        }};
                    const wrongIncumbent=await retainIncumbent({...incumbentArgs,context:{...incumbentArgs.context,
                        current:{...incumbentArgs.context.current,manifestFingerprint:'0'.repeat(64)}}});
                    const retained=await retainIncumbent(incumbentArgs);
                    const journalRecord=await journal.read(),p=journalRecord.proposal;
                    const pointer={schema:1,active:p.toRelease,previous:p.fromRelease,activeManifest:p.manifestFingerprint,
                        previousManifest:currentFingerprint,workspaceSchema:1,token:journalRecord.reservation.token,state:'probation',bootDeadline:Date.now()+180000};
                    const transition=(prior,next,token=pointer.token)=>store.transitionRehearsalCodePointer({expected,token,prior,next});
                    const begun=await transition(null,pointer);
                    const forbiddenAbort=await abortUpdateHandoff(args());
                    const selectedAbortRefused=forbiddenAbort.reason==='SELECTED_UPDATE_REQUIRES_RECOVERY'&&
                        (await journal.read()).state==='locked'&&(await store.readAppUpdateBarrier())?.token===pointer.token;
                    const candidateRoute=await window.observePinnedRoute('probation');
                    const candidateFull=await observeFull(p.toRelease);
                    const bootReceipt=await readRoutedBootReceipt(indexedDB,pointer.token,p.toRelease);
                    const candidateBootBound=bootReceipt?.state==='healthy'&&bootReceipt.token===pointer.token&&
                        bootReceipt.releaseId===p.toRelease&&bootReceipt.manifestFingerprint===p.manifestFingerprint&&
                        bootReceipt.revision===expected.revision&&bootReceipt.fingerprint===expected.fingerprint&&
                        bootReceipt.pointerState==='probation'&&typeof bootReceipt.documentId==='string';
                    // Reproduce the exact durable boundary between the
                    // workspace proof and its separate resolver receipt.
                    await new Promise((resolve,reject)=>{
                        const q=indexedDB.open('pursuit-iron-isolated-document-pins-v1');
                        q.onsuccess=()=>{const db=q.result,t=db.transaction('pins','readwrite',{durability:'strict'});
                            t.objectStore('pins').delete('boot:'+pointer.token+':'+p.toRelease);
                            t.oncomplete=()=>{db.close();resolve();};t.onabort=()=>{db.close();reject(t.error);};};
                        q.onerror=()=>reject(q.error);
                    });
                    const publicationMissing=await readRoutedBootReceipt(indexedDB,pointer.token,p.toRelease)===null;
                    await reopen();
                    const replayApp=await observeFull(p.toRelease);
                    const replayedReceipt=await readRoutedBootReceipt(indexedDB,pointer.token,p.toRelease);
                    const receiptReplay={publicationMissing,replayApp,exactOriginal:JSON.stringify(replayedReceipt)===JSON.stringify(bootReceipt)};
                    const duplicatePointer=await transition(null,pointer);
                    const prematureRelease=await store.releaseAppUpdateBarrier({expected,token:pointer.token});
                    await reopen();
                    const coldPointer=await store.readRehearsalCodePointer();
                    const retainedCold=await verifyRetainedIncumbent({...incumbentArgs,staging});
                    const reader=await openPinnedIncumbentReader({...incumbentArgs,staging});
                    const code=await reader.read(current.releaseId,'index.html');
                    const reversed={...pointer,active:pointer.previous,previous:pointer.active,
                        activeManifest:pointer.previousManifest,previousManifest:pointer.activeManifest,state:'rolled_back'};
                    const rolled=await transition(coldPointer,reversed);
                    const rollbackRoute=await window.observePinnedRoute('rolled_back');
                    const incumbentFull=await observeFull(p.fromRelease);
                    const codeOnly=await fingerprint(await store.read())===beforeHash;
                    const pointerProof={selectedAbortRefused,wrongIncumbentRefused:wrongIncumbent.reason==='INCUMBENT_IDENTITY_MISMATCH',
                        retained:retained.status==='candidate_staged',begun,duplicateRefused:duplicatePointer===false,
                        prematureReleaseRefused:prematureRelease===false,
                        coldPointer:JSON.stringify(coldPointer)===JSON.stringify(pointer),
                        retainedCold:retainedCold.status==='staged_candidate_verified',oldCodeVerified:code.status==='pinned_asset_verified',
                        rolled,codeOnly,rollbackPointer:JSON.stringify(await store.readRehearsalCodePointer())===JSON.stringify(reversed),
                        candidateRoute,rollbackRoute,candidateFull,incumbentFull,candidateBootBound,receiptReplay};
                    const interrupted3=await abortUpdateHandoff({...args(),journal:{...journal,
                        transitionReservation:async()=>{throw Error('simulated interruption after release');}}});
                    const released=(await store.readAppUpdateBarrier())===null&&(await journal.read()).state==='locked';
                    await reopen();
                    const noRelock=await resumeUpdateHandoff(args());
                    const aborted=await abortUpdateHandoff(args());
                    const exactBefore=await fingerprint(await store.read())===beforeHash;
                    const saved=await store.compareAndSwap(expected,next);
                    const stale=await reserveUpdateHandoff(args());
                    const discardReview=await reviewPreparedUpdateDiscard({journal});
                    const cleared=await discardPreparedUpdate({journal,review:discardReview,
                        approval:{accepted:true,fingerprint:discardReview.approvalFingerprint}});
                    const freshReview=await reviewAppUpdate(args());
                    const freshPrepared=await prepareAppUpdate({...args(),review:freshReview,
                        approval:{accepted:true,fingerprint:freshReview.approvalFingerprint}});
                    const freshLocked=await reserveUpdateHandoff(args()),freshRecord=await journal.read();
                    const freshExpected={revision:next.revision,fingerprint:await fingerprint(next)};
                    const again={...pointer,token:freshRecord.reservation.token,bootDeadline:Date.now()+12000};
                    const secondBegun=await store.transitionRehearsalCodePointer({expected:freshExpected,token:again.token,prior:reversed,next:again});
                    const settleArgs=()=>({...args(),indexedDB,incumbent:{...incumbentArgs,staging}});
                    const pendingBoot=await settleRehearsalProbation(settleArgs());
                    await new Promise(resolve=>setTimeout(resolve,Math.max(0,again.bootDeadline-Date.now()+20)));
                    await reopen();
                    const secondRolled=await settleRehearsalProbation(settleArgs());
                    const secondRollback=await store.readRehearsalCodePointer();
                    const returnedIncumbent=await observeFull(p.fromRelease,['rollback_boot_required','incumbent_healthy']);
                    const secondFinished=await recoverRehearsalStartup(settleArgs());
                    const exactNewerWorkspace=await fingerprint(await store.read())===freshExpected.fingerprint;
                    // New reviewed attempt after the timed-out rotation.
                    const newAttempt=async prior=>{
                        const old=await journal.read();
                        if(old){
                            const d=await reviewPreparedUpdateDiscard({journal});
                            const cleared=await discardPreparedUpdate({journal,review:d,approval:{accepted:true,fingerprint:d.approvalFingerprint}});
                            if(cleared.status!=='prepared_update_discarded')throw Error('fresh discard failed');
                        }
                        const review=await reviewAppUpdate(args());
                        const prepared=await prepareAppUpdate({...args(),review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
                        if(prepared.status!=='app_update_prepared')throw Error('fresh prepare failed');
                        const locked=await reserveUpdateHandoff(args()),r=await journal.read();
                        if(locked.status!=='update_handoff_locked')throw Error('fresh reservation failed');
                        const pending={...pointer,token:r.reservation.token,bootDeadline:Date.now()+180000};
                        const w=await store.read(),expected={revision:w.revision,fingerprint:await fingerprint(w)};
                        if(!await store.transitionRehearsalCodePointer({expected,token:pending.token,prior,next:pending}))
                            throw Error('fresh probation pointer failed');
                        return pending;
                    };
                    const failedPointer=await newAttempt(secondRollback);
                    const failedApp=await window.observeFailedRoutedApp(p.toRelease);
                    const failedReceipt=await readRoutedBootReceipt(indexedDB,failedPointer.token,p.toRelease);
                    const failedSettlement=await recoverRehearsalStartup(settleArgs());
                    const failedSelection=await store.readRehearsalCodePointer();
                    const refusedEarly=await finishRehearsalSelection(settleArgs());
                    const earlyDirectRelease=await store.releaseAppUpdateBarrier({expected:freshExpected,token:failedPointer.token});
                    const earlyBootGate=refusedEarly.reason==='TERMINAL_BARRIER_RELEASE_REFUSED'&&earlyDirectRelease===false&&
                        (await store.readAppUpdateBarrier())?.token===failedPointer.token;
                    const recoveredApp=await observeFull(p.fromRelease);
                    // Inject interruption after unlock, before journal archive.
                    const interruptedArchive=await finishRehearsalSelection({...settleArgs(),journal:{...journal,
                        archiveExact:async()=>{throw Error('simulated archive interruption');}}});
                    const unlockedBeforeArchive=await store.readAppUpdateBarrier()===null&&(await journal.read()).state==='locked';
                    await reopen();
                    const finishedFailed=await finishRehearsalSelection(settleArgs());
                    const failedArchive=await journal.readArchive(failedPointer.token);
                    // Real engine commands on the recovered stable package,
                    // actual authoritative IndexedDB, synthetic gym and workout.
                    const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
                    const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
                    const {restoreWorkout,workoutReceipts}=await import('/rewrite-engine/session-runtime.mjs');
                    const controller=createBrowserTrainingController(store);
                    const trainingPrior=await store.read(),gymView=await controller.readGyms();
                    const gymId='rc-rollback-gym',exerciseId='db_curl',equipmentInstanceId='rc-dumbbells',attachmentId='none';
                    const gym={id:gymId,label:'Synthetic rollback rehearsal',active:true,equipment:['dumbbell'],
                        stocks:[{id:'rc-stock',label:'Dumbbells',inventory:{kind:'exact',unit:'lb',loads:[15,20,25]}}],
                        movements:[{exerciseId,defaultId:equipmentInstanceId,variants:[{id:equipmentInstanceId,label:'Dumbbells',
                            active:true,stockId:'rc-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
                    const gymRequest={operationId:'rc-rollback-gym-review',expectedWorkspaceRevision:trainingPrior.revision,
                        expectedRegistryRevision:gymView.registry.revision,defaultGymId:gymId,gyms:[...gymView.registry.gyms,gym]};
                    const gymReview=await controller.reviewGyms(gymRequest);
                    const gymSaved=await controller.saveGyms({request:gymRequest,review:gymReview,
                        approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}});
                    if(gymSaved.status!=='gym_registry_update_ready')throw Error('rollback gym: '+JSON.stringify(gymSaved));
                    const baseTime=Date.now(),timebaseId=crypto.randomUUID();let elapsedMs=0;
                    const session=createTrainingScreenSession(controller,{newId:()=>crypto.randomUUID(),
                        today:()=>new Date(baseTime).toISOString().slice(0,10),
                        clock:()=>({timebaseId,wallMs:baseTime+elapsedMs,elapsedMs})});
                    const currentScreen=await session.read();
                    const targets=[{load:20,unit:'lb',reps:12,rir:2,restSeconds:60},{load:20,unit:'lb',reps:11,rir:2,restSeconds:60}];
                    const workoutReview=await session.reviewFreestyleStart({workspaceRevision:currentScreen.workspaceRevision,
                        choices:[{exerciseId,gymId,equipmentInstanceId,attachmentId,targets}]});
                    const started=await session.acceptFreestyleStart({review:workoutReview,accepted:true});
                    if(started.status!=='training_ready')throw Error('rollback start: '+JSON.stringify(started));
                    const workoutId=(await store.read()).activeWorkout.workoutId;
                    for(const target of targets){
                        elapsedMs+=120000;
                        const w=await store.read(),row=w.activeWorkout.rows.find(r=>r.kind==='working'&&r.status==='pending');
                        const completed=await session.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,
                            type:'complete',rowId:row.id,actual:{load:target.load,unit:target.unit,reps:target.reps,rir:target.rir,rirSource:'reported'}});
                        if(completed.status!=='training_ready')throw Error('rollback set: '+JSON.stringify(completed));
                    }
                    elapsedMs+=120000;
                    const active=await store.read();
                    const finished=await session.event({workspaceRevision:active.revision,workoutRevision:active.activeWorkout.revision,type:'finish'});
                    if(finished.status!=='training_ready')throw Error('rollback finish: '+JSON.stringify(finished));
                    await reopen();
                    const trainingAfter=await store.read(),workout=trainingAfter.finishedWorkouts.find(w=>w.workoutId===workoutId);
                    const receipt=workoutReceipts(workout),savedReceipts=trainingAfter.coachingReceipts.filter(r=>r.workoutId===workoutId);
                    const trainingFingerprint=await fingerprint(trainingAfter);
                    const workoutProof={started:true,finished:true,workingSets:workout.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,
                        replay:restoreWorkout(workout).status==='session_ready',
                        exactReceipts:receipt.status==='receipts_ready'&&receipt.receipts.length>0&&
                            JSON.stringify(receipt.receipts)===JSON.stringify(savedReceipts),
                        priorHistoryPreserved:JSON.stringify(trainingAfter.finishedWorkouts.filter(w=>w.workoutId!==workoutId))===JSON.stringify(trainingPrior.finishedWorkouts??[]),
                        noActiveWorkout:!trainingAfter.activeWorkout,revisionAdvanced:trainingAfter.revision>trainingPrior.revision};
                    const {beginReviewedRehearsalActivation}=await import('/release-candidate/reviewed-activation.mjs');
                    const reviewed=await reviewAppUpdate(args()),activationArgs={...args(),review:reviewed,routerApproval,
                        incumbent:{...incumbentArgs,staging}};
                    const rejected=await beginReviewedRehearsalActivation({...activationArgs,approval:{accepted:false,fingerprint:reviewed.approvalFingerprint}});
                    const unapprovedUnchanged=await journal.read()===null&&await store.readAppUpdateBarrier()===null&&
                        JSON.stringify(await store.readRehearsalCodePointer())===JSON.stringify(failedSelection);
                    const forgedRouter=await beginReviewedRehearsalActivation({...activationArgs,
                        routerApproval:{...routerApproval,trustId:'0'.repeat(64)},approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}});
                    const forgedUnchanged=await journal.read()===null&&await store.readAppUpdateBarrier()===null;
                    const consent={accepted:true,fingerprint:reviewed.approvalFingerprint};
                    // First exercise cancellation before selection. A reserved
                    // token without a barrier can be cancelled without writes.
                    const {reviewPreselectionAbort,commitPreselectionAbort}=await import('/release-candidate/update-handoff.mjs');
                    const preparedAbort=await prepareAppUpdate({...activationArgs,approval:consent});
                    if(preparedAbort.status!=='app_update_prepared')throw Error('abort preparation refused');
                    await reserveUpdateHandoff({...args(),store:{...store,
                        acquireAppUpdateBarrier:async()=>{throw Error('interrupted before barrier');}}});
                    const reservedAbort=await journal.read(),abortReview=await reviewPreselectionAbort(args());
                    const abortConsent={accepted:true,fingerprint:abortReview.approvalFingerprint};
                    const declineAbort=await commitPreselectionAbort({...args(),review:abortReview,approval:{...abortConsent,accepted:false}});
                    const forgedAbort=await commitPreselectionAbort({...args(),review:abortReview,approval:{...abortConsent,fingerprint:'0'.repeat(64)}});
                    const unapprovedAbortUnchanged=JSON.stringify(await journal.read())===JSON.stringify(reservedAbort)&&await store.readAppUpdateBarrier()===null;
                    const cancelledReserved=await commitPreselectionAbort({...args(),review:abortReview,approval:abortConsent});
                    const retainedPrepared=await journal.read();
                    const lockedAbort=await reserveUpdateHandoff(args());
                    const lockedRecord=await journal.read(),lockedReview=await reviewPreselectionAbort(args());
                    const oldConsent=await commitPreselectionAbort({...args(),review:abortReview,approval:abortConsent});
                    const lostCancel=await commitPreselectionAbort({...args(),review:lockedReview,approval:{accepted:true,fingerprint:lockedReview.approvalFingerprint},
                        journal:{...journal,transitionReservation:async (prior,next)=>{
                            if(next.state==='prepared')throw Error('simulated cancellation lost after barrier release');
                            return journal.transitionReservation(prior,next);
                        }}});
                    const abortingRecord=await journal.read();
                    const noBarrierAfterAbort=await store.readAppUpdateBarrier()===null;
                    await reopen();
                    const noRestart=await resumeUpdateHandoff(args());
                    store.close();await ownership.release();
                    const cancelApp=await window.observeCancelledReview(p.fromRelease);
                    for(let i=0;i<100;i++){
                        const locks=await navigator.locks.query();
                        if(!locks.held.some(x=>x.name==='pursuit-iron:wpb-storage'))break;
                        await new Promise(resolve=>setTimeout(resolve,50));
                    }
                    await ownership.acquire();store=await openBrowserWorkspaceStore({indexedDB,ownership});
                    const cancelled=await journal.read();
                    const abortProof={reserved:reservedAbort.state==='reserved',declineRefused:declineAbort.reason==='EXACT_ABORT_APPROVAL_REQUIRED',
                        forgedRefused:forgedAbort.reason==='EXACT_ABORT_APPROVAL_REQUIRED',unapprovedAbortUnchanged,
                        reservedCancelled:cancelledReserved.status==='preselection_aborted'&&retainedPrepared.state==='prepared',
                        locked:lockedAbort.status==='update_handoff_locked',staleRefused:oldConsent.reason==='ABORT_REVIEW_STALE',
                        interrupted:lostCancel.reason==='UPDATE_HANDOFF_INTERRUPTED'&&abortingRecord.state==='aborting',
                        noBarrierAfterAbort,noRestart:noRestart.reason==='UPDATE_RESERVATION_INVALID',cancelApp,
                        backupRetained:cancelled?.state==='prepared'&&cancelled.backupFingerprint===lockedRecord.backupFingerprint&&
                            JSON.stringify(cancelled.encryptedBackup)===JSON.stringify(lockedRecord.encryptedBackup),
                        exactSource:await fingerprint(await store.read())===trainingFingerprint,
                        exactSelection:JSON.stringify(await store.readRehearsalCodePointer())===JSON.stringify(failedSelection),
                        barrierCleared:await store.readAppUpdateBarrier()===null};
                    const discardCancelled=await reviewPreparedUpdateDiscard({journal});
                    if((await discardPreparedUpdate({journal,review:discardCancelled,
                        approval:{accepted:true,fingerprint:discardCancelled.approvalFingerprint}})).status!=='prepared_update_discarded')
                        throw Error('cancelled preparation discard refused');
                    Object.assign(activationArgs,args(),{incumbent:{...incumbentArgs,staging}});
                    const lostBefore=await beginReviewedRehearsalActivation({...activationArgs,approval:consent,
                        store:{...store,transitionRehearsalCodePointer:async()=>{throw Error('simulated loss before pointer');}}});
                    const durableBefore=await journal.read(),barrierBefore=await store.readAppUpdateBarrier();
                    const beforePointer=await store.readRehearsalCodePointer();
                    store.close();await ownership.release();
                    const pendingReview=await window.observePendingReview();
                    for(let i=0;i<100;i++){
                        const locks=await navigator.locks.query();
                        if(!locks.held.some(x=>x.name==='pursuit-iron:wpb-storage'))break;
                        await new Promise(resolve=>setTimeout(resolve,50));
                    }
                    await ownership.acquire();store=await openBrowserWorkspaceStore({indexedDB,ownership});
                    const reviewNoWrites=JSON.stringify(await journal.read())===JSON.stringify(durableBefore)&&
                        JSON.stringify(await store.readAppUpdateBarrier())===JSON.stringify(barrierBefore)&&
                        JSON.stringify(await store.readRehearsalCodePointer())===JSON.stringify(beforePointer);
                    await reopen();
                    const resumedArgs={...activationArgs,store,journal,staging,incumbent:{...incumbentArgs,staging},approval:consent};
                    const lostAfter=await beginReviewedRehearsalActivation({...resumedArgs,
                        store:{...store,transitionRehearsalCodePointer:async command=>{
                            const saved=await store.transitionRehearsalCodePointer(command);
                            if(saved)throw Error('simulated lost pointer response');return saved;
                        }}});
                    const durablePointer=await store.readRehearsalCodePointer();
                    await reopen();
                    const replayArgs={...resumedArgs,store,journal,staging,incumbent:{...incumbentArgs,staging}};
                    const activated=await beginReviewedRehearsalActivation(replayArgs);
                    if(activated.status!=='reviewed_probation_ready')throw Error('reviewed activation: '+JSON.stringify(activated));
                    const healthyPointer=activated.pointer;
                    const interruptionProof={pendingReview,reviewNoWrites,beforeRefused:lostBefore.status==='reviewed_activation_refused',
                        beforeSelectionUnchanged:JSON.stringify(beforePointer)===JSON.stringify(failedSelection),
                        lockedBefore:durableBefore.state==='locked'&&barrierBefore.token===durableBefore.reservation.token,
                        afterResponseLost:lostAfter.status==='reviewed_activation_refused',replayed:activated.replayed===true,
                        exactPointer:JSON.stringify(healthyPointer)===JSON.stringify(durablePointer),
                        exactJournal:JSON.stringify(await journal.read())===JSON.stringify(durableBefore),
                        exactBarrier:JSON.stringify(await store.readAppUpdateBarrier())===JSON.stringify(barrierBefore)};
                    const activationProof={declineRefused:rejected.reason==='EXACT_UPDATE_APPROVAL_REQUIRED',unapprovedUnchanged,
                        forgedRouterRefused:forgedRouter.reason==='ROUTER_RELEASE_BINDING_CONFLICT',forgedUnchanged,
                        exactPending:JSON.stringify(await store.readRehearsalCodePointer())===JSON.stringify(healthyPointer),
                        exactSource:await fingerprint(await store.read())===trainingFingerprint,interruptionProof,
                        durableBarrier:(await store.readAppUpdateBarrier())?.token===healthyPointer.token};
                    const healthyApp=await observeFull(p.toRelease,['probation_pending','candidate_healthy'],true);
                    const finishedHealthy=await recoverRehearsalStartup(settleArgs());
                    const healthySelection=await store.readRehearsalCodePointer();
                    const healthyArchive=await journal.readArchive(healthyPointer.token);
                    await reopen();
                    const {verifyArchivedUpdateBackup}=await import('/release-candidate/update-safety.mjs');
                    const historical=await verifyArchivedUpdateBackup({store,journal,token:failedPointer.token});
                    const recent=await verifyArchivedUpdateBackup({store,journal,token:healthyPointer.token});
                    const damaged=await verifyArchivedUpdateBackup({store,token:failedPointer.token,journal:{...journal,
                        readArchive:async token=>{const x=await journal.readArchive(token);
                            return {...x,record:{...x.record,encryptedBackup:x.record.encryptedBackup+' '}};}}});
                    const absentKey=await verifyArchivedUpdateBackup({store,token:failedPointer.token,
                        journal:{...journal,readArchiveDeviceKey:async()=>null}});
                    const wrongKey=await verifyArchivedUpdateBackup({store,token:failedPointer.token,
                        journal:{...journal,readArchiveDeviceKey:()=>journal.readArchiveDeviceKey(healthyPointer.token)}});
                    const archiveAuditSnapshot=await store.read();
                    const archiveAuditReadOnlyStore={read:()=>store.read()};
                    const archiveAuditReadOnlyJournal={readArchive:token=>journal.readArchive(token),
                        readArchiveDeviceKey:token=>journal.readArchiveDeviceKey(token)};
                    const archiveAuditReadOnly=await verifyArchivedUpdateBackup({store:archiveAuditReadOnlyStore,journal:archiveAuditReadOnlyJournal,token:failedPointer.token});
                    const archiveAuditSubstituted=await verifyArchivedUpdateBackup({store:archiveAuditReadOnlyStore,token:failedPointer.token,
                        journal:{...archiveAuditReadOnlyJournal,readArchive:()=>journal.readArchive(healthyPointer.token)}});
                    const archiveAuditActive=await verifyArchivedUpdateBackup({store:{read:async()=>({...archiveAuditSnapshot,activeWorkout:{}})},
                        journal:archiveAuditReadOnlyJournal,token:failedPointer.token});
                    const archiveAuditRewound=await verifyArchivedUpdateBackup({store:{read:async()=>({...archiveAuditSnapshot,revision:recent.sourceRevision-1})},
                        journal:archiveAuditReadOnlyJournal,token:healthyPointer.token});
                    let archiveAuditReadCount=0;
                    const archiveAuditStale=await verifyArchivedUpdateBackup({store:{read:async()=>++archiveAuditReadCount===1?archiveAuditSnapshot:
                        {...archiveAuditSnapshot,revision:archiveAuditSnapshot.revision+1}},journal:archiveAuditReadOnlyJournal,token:failedPointer.token});
                    const archiveAuditInvalidToken=await verifyArchivedUpdateBackup({store:archiveAuditReadOnlyStore,journal:archiveAuditReadOnlyJournal,token:'invalid'});
                    const archiveAuditMalformed=await verifyArchivedUpdateBackup({store:archiveAuditReadOnlyStore,token:failedPointer.token,
                        journal:{...archiveAuditReadOnlyJournal,readArchive:async token=>{const x=await journal.readArchive(token);
                            const proposal={...x.record.proposal,policy:'unapproved'};
                            return {...x,record:{...x.record,proposal,approvalFingerprint:await fingerprint(proposal)}};}}});
                    const archiveAuditProof={historicalVerified:historical.status==='archived_update_backup_verified'&&
                            historical.sourceRevision<historical.currentRevision&&historical.mayRestore===false,
                        recentVerified:recent.status==='archived_update_backup_verified'&&recent.sourceFingerprint===trainingFingerprint,
                        damagedRefused:damaged.reason==='ARCHIVED_UPDATE_SCOPE_CONFLICT',
                        absentKeyRefused:absentKey.reason==='ARCHIVED_UPDATE_AUDIT_FAILED',
                        wrongKeyRefused:wrongKey.reason==='ARCHIVED_UPDATE_AUDIT_FAILED',
                        readOnlyVerified:archiveAuditReadOnly.status==='archived_update_backup_verified'&&archiveAuditReadOnly.mayActivate===false&&archiveAuditReadOnly.mayRestore===false,
                        substitutedRefused:archiveAuditSubstituted.reason==='ARCHIVED_UPDATE_SCOPE_CONFLICT',
                        activeRefused:archiveAuditActive.reason==='INACTIVE_ARCHIVE_AUDIT_REQUIRED',
                        rewindRefused:archiveAuditRewound.reason==='ARCHIVED_UPDATE_REVISION_CONFLICT',
                        staleRefused:archiveAuditStale.reason==='ARCHIVED_UPDATE_AUDIT_STALE',
                        invalidTokenRefused:archiveAuditInvalidToken.reason==='EXACT_ARCHIVE_TOKEN_REQUIRED',
                        malformedRefused:archiveAuditMalformed.reason==='ARCHIVED_UPDATE_SCOPE_CONFLICT',
                        sourceUnchanged:await fingerprint(await store.read())===trainingFingerprint};
                    const terminalProof={failedApp,failedReceipt:failedReceipt?.state==='failed',
                        failedRollback:failedSettlement.status==='startup_rollback_boot_required'&&failedSettlement.reason==='BOOT_FAILED',
                        recoveredApp,earlyBootGate,interruptedArchive:interruptedArchive.reason==='TERMINAL_SELECTION_INTERRUPTED',
                        unlockedBeforeArchive,finishedFailed:finishedFailed.status==='selection_finished',
                        failedBackupRetained:failedArchive?.selection.state==='rolled_back'&&!!failedArchive.record.encryptedBackup,
                        healthyApp,healthySettled:healthySelection?.state==='healthy'&&healthySelection.token===healthyPointer.token,
                        finishedHealthy:finishedHealthy.status==='selection_finished',
                        healthyBackupRetained:healthyArchive?.selection.state==='healthy'&&!!healthyArchive.record.encryptedBackup,
                        pendingCleared:await journal.read()===null,barrierCleared:await store.readAppUpdateBarrier()===null,
                        trainingUnchanged:await fingerprint(await store.read())===trainingFingerprint,workoutProof,activationProof,abortProof,archiveAuditProof};

                    const repeatedProof={cleared:cleared.status==='prepared_update_discarded',
                        freshPrepared:freshPrepared.status==='app_update_prepared',freshLocked:freshLocked.status==='update_handoff_locked',
                        freshToken:again.token!==pointer.token,secondBegun,pendingBoot:pendingBoot.status==='probation_pending',
                        secondRolled:secondRolled.status==='probation_rolled_back'&&secondRolled.reason==='BOOT_DEADLINE_EXPIRED'&&
                            secondRollback.active===p.fromRelease&&secondRollback.token===again.token,returnedIncumbent,
                        secondFinished:secondFinished.status==='selection_finished'&&await journal.read()===null&&await store.readAppUpdateBarrier()===null,
                        exactNewerWorkspace};

                    return {prepared:prepared.status==='app_update_prepared',missingRefused:missing.status==='handoff_unresolved',
                        staged:staged.status==='candidate_staged',interrupted:interrupted.reason==='UPDATE_HANDOFF_INTERRUPTED',
                        reserved,discardRefused,interrupted2:interrupted2.reason==='UPDATE_HANDOFF_INTERRUPTED',barrierSurvived,
                        locked:locked.status==='update_handoff_locked'&&locked.mayActivate===false,blocked,
                        interrupted3:interrupted3.reason==='UPDATE_HANDOFF_INTERRUPTED',released,legacyAbortProof,
                        noRelock:noRelock.reason==='UPDATE_LOCK_MISSING_ABORT_REQUIRED',
                        aborted:aborted.status==='update_handoff_aborted',exactBefore,saved,
                        staleRefused:stale.reason==='UPDATE_REVIEW_STALE',
                        noRewind:await fingerprint(await store.read())===trainingFingerprint,pointerProof,repeatedProof,terminalProof};
                }finally{journal.close();staging.close();store.close();await ownership.release();}
            },{signed,current,pinnedKey,origin,actualInventory,incumbentEnvelope,incumbentInventory,routerApproval:provision.approval});
            assert.deepEqual(proof,{prepared:true,missingRefused:true,staged:true,interrupted:true,reserved:true,discardRefused:true,
                interrupted2:true,barrierSurvived:true,locked:true,blocked:true,interrupted3:true,released:true,
                legacyAbortProof:{interrupted:true,durableIntent:true,legacyNoBarrier:true,noRestart:true,cancelled:true,exactBackup:true,sourceUnchanged:true},
                noRelock:true,aborted:true,exactBefore:true,saved:true,staleRefused:true,noRewind:true,
                pointerProof:{selectedAbortRefused:true,wrongIncumbentRefused:true,retained:true,begun:true,duplicateRefused:true,prematureReleaseRefused:true,coldPointer:true,
                    retainedCold:true,oldCodeVerified:true,rolled:true,codeOnly:true,rollbackPointer:true,
                    candidateRoute:{candidateExecuted:true},rollbackRoute:{incumbentExecuted:true,oldDocumentPinned:true,forgedRefused:true,outsideRefused:true},candidateFull:{exactRelease:true,unversionedRefused:true,mounted:true},
                    incumbentFull:{exactRelease:true,unversionedRefused:true,mounted:true},candidateBootBound:true,
                    receiptReplay:{publicationMissing:true,replayApp:{exactRelease:true,unversionedRefused:true,mounted:true},exactOriginal:true}},repeatedProof:{cleared:true,freshPrepared:true,freshLocked:true,freshToken:true,
                    secondBegun:true,pendingBoot:true,secondRolled:true,returnedIncumbent:{exactRelease:true,unversionedRefused:true,mounted:true,automaticRecovery:true},secondFinished:true,exactNewerWorkspace:true},terminalProof:{failedApp:{shellRefused:true,recoveryShown:true},failedReceipt:true,
                    failedRollback:true,recoveredApp:{exactRelease:true,unversionedRefused:true,mounted:true},earlyBootGate:true,interruptedArchive:true,unlockedBeforeArchive:true,
                    finishedFailed:true,failedBackupRetained:true,healthyApp:{exactRelease:true,unversionedRefused:true,mounted:true,automaticRecovery:true},healthySettled:true,
                    finishedHealthy:true,healthyBackupRetained:true,pendingCleared:true,barrierCleared:true,trainingUnchanged:true,
                    workoutProof:{started:true,finished:true,workingSets:2,replay:true,exactReceipts:true,priorHistoryPreserved:true,noActiveWorkout:true,revisionAdvanced:true},
                    activationProof:{declineRefused:true,unapprovedUnchanged:true,forgedRouterRefused:true,forgedUnchanged:true,exactPending:true,exactSource:true,durableBarrier:true,
                        interruptionProof:{pendingReview:{reviewVisible:true,trainingRefused:true},reviewNoWrites:true,beforeRefused:true,beforeSelectionUnchanged:true,lockedBefore:true,afterResponseLost:true,replayed:true,exactPointer:true,exactJournal:true,exactBarrier:true}},abortProof:{reserved:true,declineRefused:true,forgedRefused:true,unapprovedAbortUnchanged:true,reservedCancelled:true,locked:true,staleRefused:true,interrupted:true,noBarrierAfterAbort:true,noRestart:true,cancelApp:{noTraining:true,activationRefused:true,exactIncumbent:true},backupRetained:true,exactSource:true,exactSelection:true,barrierCleared:true},archiveAuditProof:{historicalVerified:true,recentVerified:true,damagedRefused:true,absentKeyRefused:true,wrongKeyRefused:true,readOnlyVerified:true,substitutedRefused:true,activeRefused:true,rewindRefused:true,staleRefused:true,invalidTokenRefused:true,malformedRefused:true,sourceUnchanged:true}}});
            console.log('IRON_INTERRUPTED_UPDATE_HANDOFF',JSON.stringify(proof));
            const readRaw=()=>harness.evaluate(()=>new Promise((resolve,reject)=>{
                const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
                q.onsuccess=()=>{const db=q.result,t=db.transaction('workspace','readonly'),r=t.objectStore('workspace').get('current');
                    t.oncomplete=()=>{db.close();resolve(r.result);};t.onabort=()=>{db.close();reject(t.error);};};
                q.onerror=()=>reject(q.error);
            }));
            const settledRaw=await readRaw();
            // A fully settled installed-app root must launch the selected
            // code directly, even when the network is unavailable. The
            // fixed incumbent worker supplies the signed root entry.
            const rootPage=await barrierContext.newPage();
            try{
                await rootPage.goto(origin+'/',{waitUntil:'domcontentloaded'});
                await rootPage.waitForURL(origin+'/__rc_route__/app/',{timeout:90000});
                await rootPage.locator('[data-rewrite-app-shell]').waitFor({timeout:90000});
                await rootPage.waitForFunction(release=>{
                    const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
                    return h?.state==='healthy'&&h.releaseId===release&&h.attempt===window.__ironBootAttempt;
                },candidate.releaseId);
                const exact=await rootPage.evaluate(async()=> (await import('./candidate-identity.mjs')).releaseId);
                assert.equal(exact,candidate.releaseId);
                assert.equal(await rootPage.evaluate(()=>sessionStorage.getItem('iron:isolated-recovery-result-v1')),null);
            }finally{await rootPage.close();}
            // A scope match alone is not an approved router. Corrupt only
            // the synthetic operator approval, then restore the exact value.
            const savedApproval=await harness.evaluate(()=>{
                const key='iron:isolated-router-approval-v1',raw=localStorage.getItem(key),a=JSON.parse(raw);
                localStorage.setItem(key,JSON.stringify({...a,trustId:'0'.repeat(64)}));return raw;
            });
            const wrongTrustPage=await barrierContext.newPage();
            try{
                await wrongTrustPage.goto(origin+'/',{waitUntil:'domcontentloaded'});
                await wrongTrustPage.waitForFunction(()=>{
                    const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
                    return h?.attempt===window.__ironBootAttempt&&h.state==='failed'&&h.reason==='SELECTED_STARTUP_TRUST_CONFLICT';
                },{},{timeout:30000});
                assert.equal(await wrongTrustPage.locator('[data-rewrite-app-shell]').count(),0);
            }finally{
                await wrongTrustPage.close();
                await harness.evaluate(raw=>localStorage.setItem('iron:isolated-router-approval-v1',raw),savedApproval);
            }
            // Missing router must fail closed on the normal entry, not
            // boot unversioned incumbent training against the selected data.
            await harness.evaluate(async()=>{
                const r=await navigator.serviceWorker.getRegistration(location.origin+'/__rc_route__/');
                if(!r||r.scope!==location.origin+'/__rc_route__/')throw Error('expected router missing');
                await r.unregister();
            });
            const missing=await barrierContext.newPage();
            try{
                await missing.goto(origin+'/',{waitUntil:'domcontentloaded'});
                await missing.waitForFunction(()=>{
                    const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
                    return h?.attempt===window.__ironBootAttempt&&h.state==='failed'&&h.reason==='SELECTED_STARTUP_ROUTER_REQUIRED';
                },{},{timeout:30000});
                assert.equal(await missing.locator('[data-rewrite-app-shell]').count(),0);
            }finally{await missing.close();}
            // Reinstall only the externally approved exact worker, then
            // install the already signed fixed root bootstrap for offline entry.
            const reprovision=await harness.evaluate(async approval=>{
                const {installTrustedRehearsalRouter}=await import('/release-candidate/router-install.mjs');
                const result=await installTrustedRehearsalRouter(approval);
                if(result.status!=='router_provisioned')return result;
                await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});
                await navigator.serviceWorker.ready;
                return result;
            },provision.approval);
            assert.equal(reprovision.status,'router_provisioned');
            await harness.waitForFunction(async()=>{
                const r=await navigator.serviceWorker.getRegistration(location.origin+'/');
                return r?.scope===location.origin+'/'&&r.active?.state==='activated';
            },{},{timeout:60000});
            await barrierContext.setOffline(true);
            const offlineRoot=await barrierContext.newPage();
            try{
                await offlineRoot.goto(origin+'/',{waitUntil:'domcontentloaded'});
                await offlineRoot.waitForURL(origin+'/__rc_route__/app/',{timeout:90000});
                await offlineRoot.locator('[data-rewrite-app-shell]').waitFor({timeout:90000});
                await offlineRoot.waitForFunction(release=>{
                    const h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
                    return h?.state==='healthy'&&h.releaseId===release&&h.attempt===window.__ironBootAttempt;
                },candidate.releaseId);
                assert.equal(await offlineRoot.evaluate(async()=> (await import('./candidate-identity.mjs')).releaseId),candidate.releaseId);
            }finally{await offlineRoot.close();await barrierContext.setOffline(false);}
            assert.equal(await readRaw(),settledRaw);
            console.log('IRON_SETTLED_DEFAULT_STARTUP',JSON.stringify({directSelectedLaunch:true,wrongTrustRefused:true,missingRouterRefused:true,
                exactReprovision:true,offlineSelectedLaunch:true,workspaceUnchanged:true}));
        }
    }finally{await barrierContext.close();}
    console.log('IRON_ANDROID_PWA_REHEARSAL',JSON.stringify({mobileChromium:true,actualRewriteMounted:true,
        freshAuthority:true,offlineReopen:true,exactWorkspacePreserved:true,incumbentStorageUntouched:true,
        unapprovedWorkerRefused:!!secondRoot,physicalDevice:false,published:false}));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
