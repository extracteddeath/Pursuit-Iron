// Generated only inside the isolated rehearsal package. No production
// cache namespace, no automatic skipWaiting, no cache deletion on activation.
// Install fails atomically if any required asset is missing or corrupted.
export function workerSource({origin,releaseId,assets}){
    return `'use strict';
const ORIGIN=${JSON.stringify(origin)}, ID=${JSON.stringify(releaseId)}, ASSETS=${JSON.stringify(assets)};
const CACHE='pursuit-iron-isolated-rc:'+ID;
const CONTROL='pursuit-iron-isolated-rc-control', MARKER=new URL('/__rc_current__',ORIGIN).href;
async function currentRelease(){
    const c=await caches.open(CONTROL),r=await c.match(MARKER);
    return r?await r.text():null;
}
const scope=new URL(self.registration.scope);
if(scope.origin!==ORIGIN||scope.pathname!=='/')throw Error('ISOLATED_ORIGIN_REQUIRED');
const url=p=>new URL(p,scope).href;
async function checked(response,p){
    if(!response||!response.ok||response.redirected)throw Error('RELEASE_ASSET_UNAVAILABLE:'+p);
    // Consume the source once. A verified response must serve exactly the
    // buffered bytes that were hashed, not the other branch of a tee'd
    // network/CacheStorage stream whose lifetime can differ on cold reopen.
    const bytes=await response.arrayBuffer();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
    if(hash!==ASSETS[p].sha256||bytes.byteLength!==ASSETS[p].bytes)throw Error('RELEASE_ASSET_CORRUPT:'+p);
    const type=({'html':'text/html','js':'text/javascript','mjs':'text/javascript','css':'text/css','json':'application/json',
        'webmanifest':'application/manifest+json','png':'image/png','svg':'image/svg+xml','ico':'image/x-icon',
        'jpg':'image/jpeg','jpeg':'image/jpeg','webp':'image/webp','woff':'font/woff','woff2':'font/woff2'})[p.split('.').at(-1)]??'application/octet-stream';
    return new Response(bytes,{headers:{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff'}});
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
    // A waiting worker can activate naturally when every client closes.
    // Refuse a different build at INSTALL until the reviewed activation
    // protocol exists; mere tab closure must not bypass consent.
    const installed=await currentRelease();
    if(installed!==null&&installed!==ID)throw Error('REVIEWED_UPDATE_ACTIVATION_REQUIRED');
    const c=await caches.open(CACHE);
    try{
        for(const p of Object.keys(ASSETS)){
            const response=await fetch(url(p),{cache:'no-store',redirect:'error',credentials:'same-origin'});
            await c.put(url(p),await checked(response,p));
        }
    }catch(error){await caches.delete(CACHE);throw error;}
})()));
// No skipWaiting message bridge: a future reviewed updater must explicitly
// coordinate backup, compatibility, active workout and multi-tab ownership.
self.addEventListener('activate',event=>event.waitUntil((async()=>{
    const prior=await currentRelease();
    if(prior!==null&&prior!==ID)throw Error('REVIEWED_UPDATE_ACTIVATION_REQUIRED');
    const c=await caches.open(CONTROL);await c.put(MARKER,new Response(ID));
    await self.clients.claim();
})()));
self.addEventListener('message',event=>{
    if(event.data?.type==='RC_DESCRIBE'&&event.ports?.length===1)
        event.waitUntil((async()=>event.ports[0].postMessage({releaseId:ID,committed:(await currentRelease())===ID}))());
});
self.addEventListener('fetch',event=>{
    const request=event.request,u=new URL(request.url);
    if(request.method!=='GET'||u.origin!==ORIGIN)return;
    // Only an explicit installer preflight may fetch the separately
    // provisioned router source. This is data, not executable fallback:
    // ordinary navigation/script/module requests remain catalog-only.
    if(u.pathname==='/__rc_route__/worker.js'&&!u.search&&request.mode==='same-origin'&&
        request.destination===''&&request.headers.get('x-iron-router-provision')==='digest-only-v1'){
        event.respondWith((async()=>{
            try{
                const r=await fetch(request,{cache:'no-store',redirect:'error'});
                if(!r.ok||r.redirected)throw Error('ROUTER_PREFLIGHT_UNAVAILABLE');
                const bytes=await r.arrayBuffer();
                if(bytes.byteLength>1024*1024)throw Error('ROUTER_PREFLIGHT_TOO_LARGE');
                return new Response(bytes,{headers:{'content-type':'application/octet-stream','cache-control':'no-store','x-content-type-options':'nosniff'}});
            }catch{return new Response('Router preflight unavailable',{status:503});}
        })());return;
    }
    const p=request.mode==='navigate'?'index.html':u.pathname.slice(1);
    if(!Object.hasOwn(ASSETS,p)){
        // Do not mix uncatalogued code from the network with a cached build.
        event.respondWith(new Response('Not in verified candidate',{status:503}));return;
    }
    event.respondWith((async()=>{
        try{
            const c=await caches.open(CACHE);
            return await checked(await c.match(url(p)),p);
        }catch{
            // Same exact bytes may be repaired online; never accept another
            // version, bypass integrity, or erase training storage.
            try{
                const r=await checked(await fetch(url(p),{cache:'no-store',redirect:'error'}),p);
                const c=await caches.open(CACHE);await c.put(url(p),r.clone());return r;
            }catch{return new Response('Verified release asset unavailable',{status:503});}
        }
    })());
});
`;
}
