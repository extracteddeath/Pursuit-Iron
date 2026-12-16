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
    const original=await snapshot();assert.ok(original.raw);assert.equal(original.pointer,null);
    await page.goto(origin+'/?isolated-provision=1',{waitUntil:'domcontentloaded'});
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
    await context.close();
    console.log('IRON_USB_PAIR_BROWSER_REHEARSAL',JSON.stringify({bodyRefused:true,unapprovedContextRefused:true,forgedTrustRefused:true,
        bothSignedPackagesStaged:true,noAutomaticActivation:true,declineUnchanged:true,actualFreshButtonActivation:true,
        exactWorkspace:true,candidateOffline:true,physicalDevice:false,published:false}));
}finally{await browser?.close();server.kill();}
