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
    await context.close();
    console.log('IRON_DEFINITIVE_FRESH_OFFLINE',JSON.stringify({actualFreshAuthority:true,actualOnboarding:true,noSeed:true,
        noLegacy:true,noUpdatePointer:true,offlineReopen:true,exactWorkspace:true,physicalDevice:false,published:false}));
}finally{await browser?.close();server.kill();}
