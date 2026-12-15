// Local-only service worker routing rehearsal. Uses actual browser-assigned
// document IDs, durable pins and the authoritative rehearsal pointer. Never
// registered by the app; does not serve training UI or authorize activation.
export function documentRouterSource({origin,pinnedKey,releases}){
    const u=new URL(origin);
    if(u.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.origin!==origin)throw Error('LOOPBACK_REQUIRED');
    return `'use strict';
const ORIGIN=${JSON.stringify(origin)},KEY=new Uint8Array(${JSON.stringify(pinnedKey)}),TRUST=${JSON.stringify(releases)};
const PREFIX='/__rc_route__/', PIN_DB='pursuit-iron-isolated-document-pins-v1';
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
async function pin(id,value){
    if(!id)throw Error('DOCUMENT_ID_REQUIRED');
    const db=await open(PIN_DB,true);
    try{await new Promise((resolve,reject)=>{
        const t=db.transaction('pins','readwrite',{durability:'strict'});t.objectStore('pins').add(value,id);
        t.oncomplete=()=>resolve();t.onabort=()=>reject(t.error);
    });}finally{db.close();}
}
async function checkedRecord(id,manifestFingerprint){
    const trusted=TRUST.find(t=>t.releaseId===id&&t.manifestFingerprint===manifestFingerprint);
    if(!trusted)throw Error('UNTRUSTED_RELEASE');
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
    return {r,m};
}
async function asset(pinned,path){
    const {r,m}=await checkedRecord(pinned.releaseId,pinned.manifestFingerprint);
    if(!Object.hasOwn(m.files,path))throw Error('ASSET_NOT_SIGNED');
    const bytes=r.entries.find(x=>x.path===path)?.bytes,meta=m.files[path];
    if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==meta.bytes||await digest(bytes)!==meta.sha256)throw Error('ASSET_CORRUPT');
    return bytes;
}
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
    const u=new URL(e.request.url);
    if(u.origin!==ORIGIN||!u.pathname.startsWith(PREFIX))return;
    e.respondWith((async()=>{
        try{
            if(e.request.method!=='GET'||u.search||u.hash)throw Error('ROUTE_SCOPE_INVALID');
            if(e.request.mode==='navigate'&&u.pathname===PREFIX){
                const p=await get('pursuit-iron-rewrite-workspace-v1','workspace','app-update-code-pointer-rehearsal-v1');
                if(p?.schema!==1||!['probation','healthy','rolled_back'].includes(p.state))throw Error('POINTER_INVALID');
                const pinned={releaseId:p.active,manifestFingerprint:p.activeManifest};
                await checkedRecord(pinned.releaseId,pinned.manifestFingerprint);
                await pin(e.resultingClientId,pinned);
                return new Response('<!doctype html><title>Isolated signed route rehearsal</title><script type="module">import {releaseId} from "./asset/candidate-identity.mjs";window.routeRelease=releaseId;</script>',
                    {headers:{'content-type':'text/html','cache-control':'no-store'}});
            }
            if(!u.pathname.startsWith(PREFIX+'asset/')||!e.clientId)throw Error('DOCUMENT_PIN_REQUIRED');
            const client=await self.clients.get(e.clientId);
            if(!client||new URL(client.url).pathname!==PREFIX)throw Error('DOCUMENT_SCOPE_INVALID');
            const pinned=await get(PIN_DB,'pins',e.clientId,true);
            if(!pinned)throw Error('DOCUMENT_PIN_REQUIRED');
            const path=u.pathname.slice((PREFIX+'asset/').length);
            // Only a signed, executable module is served in this rehearsal.
            if(path!=='candidate-identity.mjs')throw Error('REHEARSAL_ASSET_SCOPE');
            return new Response(await asset(pinned,path),{headers:{'content-type':'text/javascript','cache-control':'no-store','x-content-type-options':'nosniff'}});
        }catch{return new Response('Verified document route unavailable',{status:503});}
    })());
});
`;
}
