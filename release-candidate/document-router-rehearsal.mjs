// Local-only service worker routing rehearsal. Uses actual browser-assigned
// document IDs, durable pins and the authoritative rehearsal pointer. Never
// registered by the app; serves only isolated signed routes and does not authorize production activation.
export function documentRouterSource({origin,pinnedKey,releases,trustId=null}){
    const u=new URL(origin);
    if(u.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.origin!==origin)throw Error('LOOPBACK_REQUIRED');
    return `'use strict';
const ORIGIN=${JSON.stringify(origin)},KEY=new Uint8Array(${JSON.stringify(pinnedKey)}),TRUST=${JSON.stringify(releases)}, TRUST_ID=${JSON.stringify(trustId)};
const PREFIX='/__rc_route__/', APP=PREFIX+'app/', RECOVERY=PREFIX+'recover/', START=PREFIX+'start/', PIN_DB='pursuit-iron-isolated-document-pins-v1';
if(self.registration.scope!==ORIGIN+PREFIX)throw Error('ROUTER_SCOPE_REQUIRED');
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const open=(name,create=false)=>new Promise((resolve,reject)=>{
    const r=indexedDB.open(name);
    r.onupgradeneeded=()=>{if(create)r.result.createObjectStore('pins');else r.transaction.abort();};
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
async function get(name,store,key,create=false){
    const db=await open(name,create);
    try{return await new Promise((resolve,reject)=>{
        const t=db.transaction(store,'readonly'),r=t.objectStore(store).get(key);let v;
        r.onsuccess=()=>v=r.result;t.oncomplete=()=>resolve(v);t.onabort=()=>reject(t.error);
    });}finally{db.close();}
}
async function authority(){
    const db=await open('pursuit-iron-rewrite-workspace-v1');
    try{return await new Promise((resolve,reject)=>{
        const t=db.transaction('workspace','readonly'),store=t.objectStore('workspace');
        const p=store.get('app-update-code-pointer-rehearsal-v1'),b=store.get('app-update-write-barrier-v1'),w=store.get('current');
        t.oncomplete=()=>{
            try{
                const pointer=p.result,barrier=b.result,raw=JSON.parse(w.result);
                if(pointer?.schema!==1||!['probation','healthy','rolled_back'].includes(pointer.state)||
                    !/^[a-f0-9]{64}$/.test(pointer.token??'')||raw.schemaVersion!==1)
                    throw Error('POINTER_INVALID');
                if(pointer.state==='probation'||barrier!==undefined){
                    if(barrier?.schema!==1||barrier.token!==pointer.token||barrier.revision!==raw.workspace.revision||
                        barrier.fingerprint!==raw.fingerprint||raw.workspace.activeWorkout)
                        throw Error('PROBATION_BARRIER_INVALID');
                }
                resolve({pointer,barrier,revision:raw.workspace.revision,fingerprint:raw.fingerprint});
            }catch(error){reject(error);}
        };
        t.onabort=()=>reject(t.error??Error('POINTER_READ_ABORTED'));
    });}finally{db.close();}
}
// Store the exact healthy selection proof in the authoritative transaction
// scope. Only a matching signed routed document can reach this function.
// This is a local trusted-code contract, not protection from origin XSS.
async function certifyHealthyBoot(receipt){
    if(receipt.state!=='healthy'||!['probation','rolled_back'].includes(receipt.pointerState))return;
    const db=await open('pursuit-iron-rewrite-workspace-v1');
    try{return await new Promise((resolve,reject)=>{
        const t=db.transaction('workspace','readwrite',{durability:'strict'}),s=t.objectStore('workspace');
        let certified;
        const p=s.get('app-update-code-pointer-rehearsal-v1'),b=s.get('app-update-write-barrier-v1'),w=s.get('current');
        w.onsuccess=()=>{
            try{
                const pointer=p.result,barrier=b.result,raw=JSON.parse(w.result);
                if(pointer?.token!==receipt.token||pointer.state!==receipt.pointerState||
                    pointer.active!==receipt.releaseId||pointer.activeManifest!==receipt.manifestFingerprint||
                    barrier?.token!==receipt.token||barrier.revision!==receipt.revision||
                    barrier.fingerprint!==receipt.fingerprint||raw.workspace.revision!==receipt.revision||
                    raw.fingerprint!==receipt.fingerprint||raw.workspace.activeWorkout)throw Error('BOOT_AUTHORITY_CHANGED');
                const key='app-update-boot-proof-v1:'+receipt.token+':'+receipt.releaseId;
                const old=s.get(key);
                old.onsuccess=()=>{
                    // An immutable first timely healthy proof for this selection.
                    if(!old.result){s.add(receipt,key);certified=receipt;}
                    else if(old.result.schema!==1||old.result.state!=='healthy'||typeof old.result.documentId!=='string'||
                        !old.result.documentId||!Number.isSafeInteger(old.result.observedAt)||old.result.observedAt<=0||
                        old.result.token!==receipt.token||old.result.releaseId!==receipt.releaseId||
                        old.result.manifestFingerprint!==receipt.manifestFingerprint||
                        old.result.revision!==receipt.revision||old.result.fingerprint!==receipt.fingerprint||
                        old.result.pointerState!==receipt.pointerState)t.abort();
                    else certified=old.result;
                };
            }catch{t.abort();}
        };
        t.oncomplete=()=>resolve(certified);t.onabort=()=>reject(t.error??Error('BOOT_AUTHORITY_CONFLICT'));
    });}finally{db.close();}
}
async function pin(id,value){
    if(!id)throw Error('DOCUMENT_ID_REQUIRED');
    const db=await open(PIN_DB,true);
    try{await new Promise((resolve,reject)=>{
        const t=db.transaction('pins','readwrite',{durability:'strict'});t.objectStore('pins').add(value,id);
        t.oncomplete=()=>resolve();t.onabort=()=>reject(t.error);
    });}finally{db.close();}
}
const loaded=new Map();
async function checkedRecord(id,manifestFingerprint){
    const trusted=TRUST.find(t=>t.releaseId===id&&t.manifestFingerprint===manifestFingerprint);
    if(!trusted)throw Error('UNTRUSTED_RELEASE');
    const cached=loaded.get(id);
    if(cached?.r.manifestFingerprint===manifestFingerprint)return cached;
    const r=await get('pursuit-iron-isolated-detached-assets-v1','packages',id);
    if(r?.releaseId!==id||r.manifestFingerprint!==manifestFingerprint)throw Error('DETACHED_RECORD_MISSING');
    const e=r.envelope,bytes=new TextEncoder().encode(e.payload);
    const key=await crypto.subtle.importKey('spki',KEY,{name:'Ed25519'},false,['verify']);
    if(!await crypto.subtle.verify('Ed25519',key,Uint8Array.from(atob(e.signature),c=>c.charCodeAt(0)),bytes)||
        await digest(new TextEncoder().encode(JSON.stringify(e.payload)))!==manifestFingerprint)throw Error('SIGNATURE_INVALID');
    const m=JSON.parse(e.payload);
    if(m.origin!==ORIGIN||m.releaseId!==id||m.publishAllowed!==false||m.kind!=='isolated-rehearsal'||
        m.workspaceSchema!==1||!m.readableWorkspaceSchemas?.includes(1))throw Error('RELEASE_SCOPE_INVALID');
    const paths=r.entries.map(x=>x.path);
    if(new Set(paths).size!==paths.length||JSON.stringify(paths.sort())!==JSON.stringify(Object.keys(m.files).sort()))
        throw Error('INVENTORY_INVALID');
    for(const {path,bytes} of r.entries){const meta=m.files[path];
        if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==meta.bytes||await digest(bytes)!==meta.sha256)throw Error('INVENTORY_BYTES_INVALID');}
    const verified={r,m};loaded.set(id,verified);return verified;
}
async function asset(pinned,path){
    const {r,m}=await checkedRecord(pinned.releaseId,pinned.manifestFingerprint);
    if(!Object.hasOwn(m.files,path))throw Error('ASSET_NOT_SIGNED');
    const bytes=r.entries.find(x=>x.path===path)?.bytes,meta=m.files[path];
    if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==meta.bytes||await digest(bytes)!==meta.sha256)throw Error('ASSET_CORRUPT');
    return bytes;
}
const mime=path=>({'html':'text/html','js':'text/javascript','mjs':'text/javascript','css':'text/css',
    'json':'application/json','webmanifest':'application/manifest+json','png':'image/png','svg':'image/svg+xml',
    'ico':'image/x-icon','jpg':'image/jpeg','jpeg':'image/jpeg','webp':'image/webp','woff':'font/woff','woff2':'font/woff2'})[path.split('.').at(-1)]??'application/octet-stream';
const response=(bytes,path)=>new Response(bytes,{headers:{'content-type':mime(path),'cache-control':'no-store','x-content-type-options':'nosniff'}});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{
    if(e.data?.type==='RC_REVIEWED_UPDATE_CONTEXT'&&e.ports?.length===1){
        e.waitUntil((async()=>{
            try{
                const client=await self.clients.get(e.source?.id),url=client&&new URL(client.url);
                if(!url||url.origin!==ORIGIN||url.pathname!=='/'||url.search!=='?isolated-update=1'||
                    e.data.trustId!==TRUST_ID||TRUST.length!==2)throw Error('REVIEW_CONTEXT_SCOPE_INVALID');
                const [old,target]=await Promise.all(TRUST.map(t=>checkedRecord(t.releaseId,t.manifestFingerprint)));
                if(old.m.sequence>=target.m.sequence)throw Error('REVIEW_CONTEXT_SEQUENCE_INVALID');
                e.ports[0].postMessage({trustId:TRUST_ID,pinnedKey:Array.from(KEY),envelope:target.r.envelope,
                    context:{origin:ORIGIN,channel:target.m.channel,current:{...old.m,manifestFingerprint:old.r.manifestFingerprint}},
                    incumbent:{envelope:old.r.envelope,context:{origin:ORIGIN,channel:old.m.channel,
                        current:{...old.m,manifestFingerprint:old.r.manifestFingerprint}}}});
            }catch{e.ports[0].postMessage({refused:true});}
        })());return;
    }
    if(e.data?.type==='RC_ROUTER_PROVISION_DESCRIBE'&&e.ports?.length===1){
        e.waitUntil((async()=>{
            const client=await self.clients.get(e.source?.id);
            const scope=self.registration.scope;
            if(!client||new URL(client.url).origin!==ORIGIN||!TRUST_ID)return;
            e.ports[0].postMessage({trustId:TRUST_ID,scope,origin:ORIGIN,publishAllowed:false});
        })());
        return;
    }
    if(!['RC_DESCRIBE','RC_BOOT_RESULT','RC_RECOVERY_CONTEXT'].includes(e.data?.type)||e.ports?.length!==1)return;
    e.waitUntil((async()=>{
        try{
            const client=await self.clients.get(e.source?.id);
            const pinned=await get(PIN_DB,'pins',e.source?.id,true);
            if(e.data.type==='RC_RECOVERY_CONTEXT'){
                if(!client||new URL(client.url).pathname!==RECOVERY||pinned?.route!==RECOVERY)throw Error('RECOVERY_SCOPE_INVALID');
                const {pointer}=await authority();
                if(pointer.token!==pinned.token)throw Error('RECOVERY_TOKEN_STALE');
                const rollback=pointer.state==='rolled_back';
                const target=await checkedRecord(rollback?pointer.previous:pointer.active,rollback?pointer.previousManifest:pointer.activeManifest);
                const incumbent=await checkedRecord(rollback?pointer.active:pointer.previous,rollback?pointer.activeManifest:pointer.previousManifest);
                e.ports[0].postMessage({token:pointer.token,envelope:target.r.envelope,
                    pinnedKey:Array.from(KEY),context:{origin:ORIGIN,channel:target.m.channel,current:incumbent.m},
                    incumbent:{envelope:incumbent.r.envelope,context:{origin:ORIGIN,channel:incumbent.m.channel,
                        current:{...incumbent.m,manifestFingerprint:incumbent.r.manifestFingerprint}}}});
                return;
            }
            if(!client||new URL(client.url).pathname!==APP||pinned?.route!==APP)throw Error('DOCUMENT_SCOPE_INVALID');
            const {pointer,barrier,revision,fingerprint}=await authority();
            if(pointer.token!==pinned.token||pointer.active!==pinned.releaseId||
                pointer.activeManifest!==pinned.manifestFingerprint)throw Error('DOCUMENT_SELECTION_STALE');
            await checkedRecord(pinned.releaseId,pinned.manifestFingerprint);
            if(e.data.type==='RC_BOOT_RESULT'){
                if(e.data.releaseId!==pinned.releaseId||!['healthy','failed'].includes(e.data.state))
                    throw Error('BOOT_REPORT_SCOPE_INVALID');
                // One durable report per browser-assigned document. The
                // signed bootstrap is trusted code; this is not an XSS boundary.
                const receipt={schema:1,documentId:client.id,releaseId:pinned.releaseId,token:pointer.token,
                    manifestFingerprint:pinned.manifestFingerprint,state:e.data.state,revision,fingerprint,
                    pointerState:pointer.state,observedAt:Date.now()};
                // Only the probation report can resolve the pending release.
                // Ordinary cold boots after selection have distinct document
                // receipts and cannot overwrite that historical outcome.
                const receiptKey=pointer.state==='probation'?'boot:'+pointer.token+':'+pinned.releaseId:'boot-document:'+client.id;
                const prior=await get(PIN_DB,'pins',receiptKey,true);
                // Do not change a first durable probation outcome. If its
                // acknowledgement was interrupted, the same exact outcome
                // can be acknowledged again, never replaced by a new state.
                if(prior&&(prior.schema!==1||prior.token!==receipt.token||prior.releaseId!==receipt.releaseId||
                    prior.manifestFingerprint!==receipt.manifestFingerprint||prior.revision!==receipt.revision||
                    prior.fingerprint!==receipt.fingerprint||prior.pointerState!==receipt.pointerState||
                    prior.state!==receipt.state))throw Error('BOOT_OUTCOME_CONFLICT');
                // Certify before publishing a healthy receipt to the
                // resolver. A crash between these stores cannot settle
                // healthy without an authoritative unlock proof.
                let canonical=prior??receipt;
                if(barrier&&receipt.state==='healthy'){
                    canonical=await certifyHealthyBoot(canonical);
                    if(prior&&JSON.stringify(prior)!==JSON.stringify(canonical))throw Error('BOOT_PROOF_CONFLICT');
                }
                if(!prior)await pin(receiptKey,canonical);
                e.ports[0].postMessage({recorded:true,releaseId:pinned.releaseId});
            }else e.ports[0].postMessage({releaseId:pinned.releaseId,committed:true,rehearsal:true});
        }catch{e.ports[0].postMessage({committed:false});}
    })());
});
self.addEventListener('fetch',e=>{
    const u=new URL(e.request.url);
    // Controlled application documents cannot escape to unversioned network code.
    if(u.origin!==ORIGIN||!u.pathname.startsWith(PREFIX)){
        e.respondWith(new Response('Outside signed rehearsal scope',{status:503}));return;
    }
    e.respondWith((async()=>{
        try{
            if(e.request.method!=='GET'||u.search||u.hash)throw Error('ROUTE_SCOPE_INVALID');
            if(e.request.mode==='navigate'&&u.pathname===START){
                const {pointer,barrier}=await authority();
                const pending=await get('pursuit-iron-isolated-update-journal-v1','updates','pending');
                if(barrier||pointer.state==='probation'||pending?.state==='locked'||pending?.state==='reserved'){
                    if(pending?.reservation?.token!==pointer.token)throw Error('STARTUP_RESERVATION_CONFLICT');
                    return Response.redirect(ORIGIN+RECOVERY,302);
                }
                return Response.redirect(ORIGIN+APP,302);
            }
            if(e.request.mode==='navigate'&&[PREFIX,APP,RECOVERY].includes(u.pathname)){
                const {pointer:p}=await authority();
                const pinned={releaseId:p.active,manifestFingerprint:p.activeManifest,route:u.pathname,token:p.token};
                await checkedRecord(pinned.releaseId,pinned.manifestFingerprint);
                await pin(e.resultingClientId,pinned);
                if(u.pathname===APP)return response(await asset(pinned,'index.html'),'index.html');
                if(u.pathname===RECOVERY)return response(await asset(pinned,'candidate-recovery.html'),'candidate-recovery.html');
                return new Response('<!doctype html><title>Isolated signed route rehearsal</title><script type="module">import {releaseId} from "./asset/candidate-identity.mjs";window.routeRelease=releaseId;</script>',
                    {headers:{'content-type':'text/html','cache-control':'no-store'}});
            }
            if(!e.clientId)throw Error('DOCUMENT_PIN_REQUIRED');
            const client=await self.clients.get(e.clientId);
            const pinned=await get(PIN_DB,'pins',e.clientId,true);
            if(!client||!pinned||new URL(client.url).pathname!==pinned.route)throw Error('DOCUMENT_SCOPE_INVALID');
            const prefix=pinned.route===APP?APP:pinned.route===RECOVERY?RECOVERY:PREFIX+'asset/';
            if(!u.pathname.startsWith(prefix))throw Error('ASSET_SCOPE_INVALID');
            const path=u.pathname.slice(prefix.length);
            if(pinned.route!==APP&&pinned.route!==RECOVERY&&path!=='candidate-identity.mjs')throw Error('REHEARSAL_ASSET_SCOPE');
            if(path==='sw.js'||path==='index.html'||path==='candidate-release.json')throw Error('ROUTE_CONTROL_ASSET_REFUSED');
            return response(await asset(pinned,path),path);
        }catch{return new Response('Verified document route unavailable',{status:503});}
    })());
});
`;
}
