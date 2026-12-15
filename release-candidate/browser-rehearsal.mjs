// Actual mobile Chromium PWA, exclusively synthetic fresh origins.
// Never inspect production or user data. This is not physical-device certification.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {join,extname} from 'node:path';
import {createPublicKey} from 'node:crypto';
import {chromium,devices} from 'playwright';
const [root,origin,secondRoot,publicKeyPath]=process.argv.slice(2),u=new URL(origin);
let serving=root;
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
    '.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
const server=createServer((req,res)=>{
    try{
        const path=new URL(req.url,origin).pathname.slice(1)||'index.html';
        if(path.split('/').some(s=>s==='..'||s.startsWith('.')))throw Error('invalid');
        const bytes=readFileSync(join(serving,path));
        res.writeHead(200,{'content-type':mime[extname(path)]??'application/octet-stream','cache-control':'no-store'});res.end(bytes);
    }catch{res.writeHead(404);res.end('missing');}
});
await new Promise(resolve=>server.listen(Number(u.port),u.hostname,resolve));
const browser=await chromium.launch({headless:true});
try{
    const ctx=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'allow'}),page=await ctx.newPage();
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await page.locator('[data-rewrite-app-shell]').waitFor({timeout:120000});
    await page.waitForFunction(()=>window.__pursuitMounted===true&&!!navigator.serviceWorker.controller);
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
        const prepared=await page.evaluate(async({envelope,current,pinnedKey,origin})=>{
            const {openUpdateJournal,reviewAppUpdate,prepareAppUpdate,verifyPreparedUpdate}=await import('/release-candidate/update-safety.mjs');
            const store={read:()=>new Promise((resolve,reject)=>{
                const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');
                q.onsuccess=()=>{const db=q.result,r=db.transaction('workspace','readonly').objectStore('workspace').get('current');
                    r.onsuccess=()=>{db.close();resolve(JSON.parse(r.result).workspace);};r.onerror=()=>reject(r.error);};q.onerror=()=>reject(q.error);
            })};
            const args={store,envelope,pinnedKey:new Uint8Array(pinnedKey),context:{origin,channel:'experimental',current}};
            let journal=await openUpdateJournal(indexedDB);
            try{
                const review=await reviewAppUpdate(args);
                if(review.status!=='app_update_review')return review;
                const result=await prepareAppUpdate({...args,journal,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
                if(result.status!=='app_update_prepared')return result;
                const key=await journal.readDeviceKey(),record=await journal.read();
                journal.close();journal=await openUpdateJournal(indexedDB);
                const cold=await verifyPreparedUpdate({...args,journal});
                return {status:cold.status,nonExtractable:key.extractable===false,wrapped:!!record.deviceRecovery,
                    mayActivate:cold.mayActivate,backupVerified:cold.backupVerified};
            }finally{journal.close();}
        },{envelope,current,pinnedKey,origin});
        assert.deepEqual(prepared,{status:'prepared_update_verified',nonExtractable:true,wrapped:true,mayActivate:false,backupVerified:true});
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
    }
    await ctx.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('[data-rewrite-app-shell]').waitFor({timeout:120000});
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
    await ctx.close();
    console.log('IRON_ANDROID_PWA_REHEARSAL',JSON.stringify({mobileChromium:true,actualRewriteMounted:true,
        freshAuthority:true,offlineReopen:true,exactWorkspacePreserved:true,incumbentStorageUntouched:true,
        unapprovedWorkerRefused:!!secondRoot,physicalDevice:false,published:false}));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
