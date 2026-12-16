// Build an exact-head, local/CI-only PWA rehearsal. No release/deploy
// commands, no writes to tracked source, no real training data or credentials.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync,lstatSync} from 'node:fs';
import {resolve,dirname,relative,join} from 'node:path';
import {releaseRuntimeFiles,withPreloads} from '../scripts/module-graph.mjs';
import {metadata,signManifest,verifyPackage,safePath,sha256} from './package-integrity.mjs';
import {workerSource} from './offline-worker-template.mjs';
import {definitiveRuntimeFiles,overlayDefinitiveEntry} from './definitive-ui-overlay.mjs';
import {definitiveBootReady} from './definitive-boot-evidence.mjs';
const [outArg,origin,channel,keyPath,pubPath,sequenceArg]=process.argv.slice(2),sequence=Number(sequenceArg);
if(!outArg||!keyPath||!pubPath||!['stable','experimental'].includes(channel)||!Number.isSafeInteger(sequence)||sequence<1)throw Error('USAGE: build-isolated.mjs OUT LOOPBACK_ORIGIN CHANNEL SIGNING_KEY PINNED_PUBLIC_KEY SEQUENCE');
const u=new URL(origin);
if(u.origin!==origin||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.protocol!=='http:'||!u.port)
    throw Error('LOCAL_REHEARSAL_ORIGIN_REQUIRED');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const repo=git('rev-parse','--show-toplevel'),out=resolve(outArg);
if(!relative(repo,out).startsWith('../')||existsSync(out))throw Error('NEW_OUTPUT_OUTSIDE_REPOSITORY_REQUIRED');
if(git('status','--porcelain','--untracked-files=no'))throw Error('CLEAN_TRACKED_SOURCE_REQUIRED');
process.chdir(repo);
const sourceCommit=git('rev-parse','HEAD'),releaseId=channel+'-'+sequence+'-'+sourceCommit;
const privateKey=readFileSync(resolve(keyPath)),publicKey=readFileSync(resolve(pubPath));
const original=readFileSync('index.html','utf8'),runtime=releaseRuntimeFiles(original);
const tracked=new Set(git('ls-files','-z').split('\0').filter(Boolean));
const definitive=process.env.IRON_ISOLATED_DEFINITIVE_UI==='1';
const definitiveFiles=definitive?definitiveRuntimeFiles(original,tracked):[];
const manifest=JSON.parse(readFileSync('manifest.webmanifest','utf8'));
const pageAssets=[...original.matchAll(/(?:href|src)="\.\/([^"]+)"/g)].map(m=>m[1]).filter(p=>!p.endsWith('.js')&&!p.endsWith('.mjs'));
const staticFiles=['privacy.html','gallery.json','favicon.ico',...pageAssets,...manifest.icons.map(i=>i.src.replace(/^\.\//,'')),
    ...[...tracked].filter(p=>/^(?:modules|vendor|icons|assets)\/.*\.(?:css|png|jpe?g|webp|svg|woff2?|ico)$/.test(p))];
const files=[...new Set([...runtime,...definitiveFiles,'modules/App.js','release-candidate/update-safety.mjs','release-candidate/detached-staging.mjs','release-candidate/update-handoff.mjs','release-candidate/probation-rehearsal.mjs','release-candidate/recovery-entry.mjs','release-candidate/router-install.mjs','release-candidate/reviewed-activation.mjs','release-candidate/update-entry.mjs','release-candidate/device-pair-provision.mjs',...staticFiles])].filter(p=>!['index.html','manifest.webmanifest','sw.js'].includes(p));
for(const p of files)if(!safePath(p)||!tracked.has(p)||!lstatSync(p).isFile())throw Error('UNTRACKED_OR_MISSING_RUNTIME:'+p);
mkdirSync(out);
for(const p of files){mkdirSync(dirname(join(out,p)),{recursive:true});copyFileSync(p,join(out,p));}
if(definitive)overlayDefinitiveEntry(out);
const exact=(s,from,to)=>{if(s.split(from).length!==2)throw Error('SOURCE_SHELL_CHANGED');return s.replace(from,to);};
let html=withPreloads(original);
// The locked worker must be ready before the application graph is fetched.
// Eager preloads can start before worker ownership and leave failed module
// entries in the new document's module map during an offline reopen.
html=html.replace(/<link\s+rel="modulepreload"[^>]*>/g,'');
html=exact(html,'<script type="module" src="./modules/main.js"></script>',
    '<script type="module">import("./candidate-bootstrap.mjs").catch(e=>{const h=JSON.parse(localStorage.getItem("iron:isolated-rc-boot-health-v1")||"null");if(h?.attempt===window.__ironBootAttempt&&h.state==="starting")localStorage.setItem("iron:isolated-rc-boot-health-v1",JSON.stringify({...h,state:"failed",reason:String(e?.message??e).slice(0,180),at:Date.now()}));});</script>');
const start=html.indexOf('    <script>\n      // Register the service worker');
if(start<0)throw Error('INCUMBENT_REGISTRATION_CHANGED');
const end=html.indexOf('</script>',start);
if(end<0)throw Error('INCUMBENT_REGISTRATION_CHANGED');
html=html.slice(0,start)+html.slice(end+9);
html=exact(html,'window.__pursuitMounted=false;','window.__pursuitMounted=false;\nif(location.origin==='+JSON.stringify(origin)+'){');
html=exact(html,'})();\n</script>','})();\n}\n</script>');
html=html.replaceAll("build:'1111'","build:"+JSON.stringify(releaseId)).replaceAll("build='1111'","build="+JSON.stringify(releaseId));
html=html.replace('<title>Pursuit Iron — Strength Coach</title>','<title>Pursuit Iron — isolated rehearsal</title>');
// Start a distinct health epoch in the signed document, before any module
// preload or bootstrap can fail. Previous document health is never evidence.
const epochScript='<script>(function(){var id=crypto.randomUUID();window.__ironBootAttempt=id;localStorage.setItem("iron:isolated-rc-boot-health-v1",JSON.stringify({releaseId:'+JSON.stringify(releaseId)+',attempt:id,state:"starting",reason:null,at:Date.now()}));})();</script>';
html=exact(html,'<head>','<head>'+epochScript);
writeFileSync(join(out,'index.html'),html);
manifest.name='Pursuit Iron — '+channel+' rehearsal';manifest.short_name='Iron RC';manifest.id='./?isolated-rc';manifest.start_url='./';manifest.scope='./';
writeFileSync(join(out,'manifest.webmanifest'),JSON.stringify(manifest,null,2)+'\n');
// The app is only loaded after exact origin and offline-worker activation.
// No implicit update activation, and the existing view remains unchanged.
writeFileSync(join(out,'candidate-bootstrap.mjs'),`
if(location.origin!==${JSON.stringify(origin)}||!['/','/__rc_route__/app/'].includes(location.pathname)){
    document.getElementById('root').textContent='Isolated rehearsal origin required. Training data was not opened.';
}else{
    const healthKey='iron:isolated-rc-boot-health-v1',releaseId=${JSON.stringify(releaseId)};
    const attempt=window.__ironBootAttempt;
    if(typeof attempt!=='string')throw Error('BOOT_ATTEMPT_REQUIRED');
    const stamp=(state,reason=null)=>{const prior=JSON.parse(localStorage.getItem(healthKey)||'null');
        if(prior?.attempt===attempt)localStorage.setItem(healthKey,JSON.stringify({releaseId,attempt,state,reason,at:Date.now()}));};
    stamp('starting');
    const routed=location.pathname==='/__rc_route__/app/';
    const report=state=>new Promise((resolve,reject)=>{
        const controller=navigator.serviceWorker.controller;
        if(!controller){reject(Error('BOOT_REPORT_CONTROLLER_MISSING'));return;}
        const port=new MessageChannel(),timer=setTimeout(()=>{port.port1.close();reject(Error('BOOT_REPORT_TIMEOUT'));},10000);
        port.port1.onmessage=e=>{clearTimeout(timer);port.port1.close();
            if(e.data?.recorded===true&&e.data.releaseId===releaseId)resolve();else reject(Error('BOOT_REPORT_REFUSED'));};
        controller.postMessage({type:'RC_BOOT_RESULT',releaseId,state},[port.port2]);
    });
    let timer,observer,stylePoll,closed=false;
    const stop=(state,reason)=>{
        if(closed)return;closed=true;clearTimeout(timer);clearInterval(stylePoll);observer?.disconnect();
        if(!routed)stamp(state,reason);
        else void report(state).then(()=>stamp(state,reason)).catch(error=>stamp('failed',String(error?.message??error)));
    };
    const definitiveReady=${definitiveBootReady.toString()};
    const healthy=()=>{
        // Recovery and error screens can commit React too. Require the
        // actual authorized rewrite shell and exact boot marker.
        if(window.__pursuitMounted===true&&document.querySelector('[data-rewrite-app-shell]')&&
            (!${JSON.stringify(definitive)}||definitiveReady(document,globalThis.__nx?.screen)))
            stop('healthy',null);
    };
    // Root is the installed PWA entry. Never import ordinary training code
    // when durable update metadata requires the version router.
    async function selectedStartup(){
        const db=await new Promise((resolve,reject)=>{
            const r=indexedDB.open('pursuit-iron-rewrite-workspace-v1');let absent=false;
            r.onupgradeneeded=()=>{absent=true;r.transaction.abort();};
            r.onsuccess=()=>resolve(r.result);
            r.onerror=()=>absent?resolve(null):reject(r.error);
            r.onblocked=()=>reject(Error('STARTUP_WORKSPACE_BLOCKED'));
        });
        if(!db)return false;
        let metadata;
        try{metadata=await new Promise((resolve,reject)=>{
            const t=db.transaction('workspace','readonly'),s=t.objectStore('workspace');
            const p=s.get('app-update-code-pointer-rehearsal-v1'),b=s.get('app-update-write-barrier-v1');
            t.oncomplete=()=>resolve({pointer:p.result,barrier:b.result});t.onabort=()=>reject(t.error);
        });}finally{db.close();}
        const journal=await new Promise((resolve,reject)=>{
            const q=indexedDB.open('pursuit-iron-isolated-update-journal-v1');let absent=false;
            q.onupgradeneeded=()=>{absent=true;q.transaction.abort();};
            q.onsuccess=()=>resolve(q.result);q.onerror=()=>absent?resolve(null):reject(q.error);
            q.onblocked=()=>reject(Error('STARTUP_JOURNAL_BLOCKED'));
        });
        let pending=null;
        if(journal){
            try{pending=await new Promise((resolve,reject)=>{
                const t=journal.transaction('updates','readonly'),r=t.objectStore('updates').get('pending');
                t.oncomplete=()=>resolve(r.result??null);t.onabort=()=>reject(t.error);
            });}finally{journal.close();}
        }
        const reservation=pending?.reservation,token=reservation?.token;
        // A reviewed reservation may precede the code-pointer CAS. Admit
        // only the separate explicit review action, never ordinary training.
        if(['reserved','locked','aborting'].includes(pending?.state)&&token!==metadata.pointer?.token){
            if(metadata.pointer?.state==='probation'||pending.schema!==1||reservation.schema!==1||
                !/^[a-f0-9]{64}$/.test(token??'')||
                (metadata.barrier&&(metadata.barrier.token!==token||
                    metadata.barrier.revision!==pending.proposal?.workspaceRevision||
                    metadata.barrier.fingerprint!==pending.proposal?.workspaceFingerprint)))
                throw Error('UNRESOLVED_UPDATE_RESERVATION');
            return 'review';
        }
        if(!metadata.pointer){
            if(metadata.barrier)throw Error('UNRESOLVED_UPDATE_BARRIER');
            return false;
        }
        const registration=await navigator.serviceWorker.getRegistration(location.origin+'/__rc_route__/start/');
        if(!registration||registration.scope!==location.origin+'/__rc_route__/'||registration.active?.state!=='activated')
            throw Error('SELECTED_STARTUP_ROUTER_REQUIRED');
        const approval=JSON.parse(localStorage.getItem('iron:isolated-router-approval-v1')||'null');
        if(approval?.schema!==1||approval.kind!=='isolated-router-provision'||approval.publishAllowed!==false||
            approval.origin!==location.origin||approval.scope!=='/__rc_route__/'||approval.scriptPath!=='/__rc_route__/worker.js'||
            !/^[a-f0-9]{64}$/.test(approval.trustId??'')||!/^[a-f0-9]{64}$/.test(approval.scriptDigest??'')||
            registration.active.scriptURL!==location.origin+approval.scriptPath||registration.waiting||registration.installing)
            throw Error('SELECTED_STARTUP_TRUST_REQUIRED');
        const description=await new Promise((resolve,reject)=>{
            const c=new MessageChannel(),timer=setTimeout(()=>{c.port1.close();reject(Error('SELECTED_STARTUP_TRUST_TIMEOUT'));},10000);
            c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();resolve(e.data);};
            registration.active.postMessage({type:'RC_ROUTER_PROVISION_DESCRIBE'},[c.port2]);
        });
        if(description?.trustId!==approval.trustId||description.origin!==approval.origin||
            description.scope!==registration.scope||description.publishAllowed!==false)
            throw Error('SELECTED_STARTUP_TRUST_CONFLICT');
        return true;
    }
    try{
    const updateEntry=!routed&&location.search==='?isolated-update=1';
    const provisionEntry=!routed&&location.search==='?isolated-provision=1';
    const startup=!routed&&!updateEntry?await selectedStartup():false;
    if(startup){
        location.replace(startup==='review'?'/?isolated-update=1':'/__rc_route__/start/');
    }else{
    timer=setTimeout(()=>stop('failed','REWRITE_STARTUP_NOT_HEALTHY'),60000);
    observer=new MutationObserver(()=>{queueMicrotask(healthy);});
    observer.observe(document.getElementById('root'),{childList:true,subtree:true,attributes:true});
    // CSS and React effects can settle without mutating the root. Keep the
    // same bounded health deadline; do not certify before those assets load.
    if(${JSON.stringify(definitive)})stylePoll=setInterval(healthy,100);
    const registration=await navigator.serviceWorker.getRegistration();
    if(routed&&(!registration||registration.scope!==location.origin+'/__rc_route__/'))
        throw Error('PINNED_DOCUMENT_ROUTER_REQUIRED');
    if(!registration)await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
    await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>
        setTimeout(()=>reject(Error('RELEASE_WORKER_READY_TIMEOUT')),20000))]);
    if(!navigator.serviceWorker.controller){
        await new Promise((resolve,reject)=>{
            // Subscribe before rechecking: a controller can be assigned
            // between the initial check and listener installation.
            const finish=()=>{clearTimeout(timeout);navigator.serviceWorker.removeEventListener('controllerchange',check);};
            const check=()=>{if(navigator.serviceWorker.controller){finish();resolve();}};
            const timeout=setTimeout(()=>{finish();reject(Error('RELEASE_CONTROLLER_TIMEOUT'));},20000);
            navigator.serviceWorker.addEventListener('controllerchange',check);
            check();
        });
    }
    const described=await new Promise((resolve,reject)=>{
        const port=new MessageChannel(),timer=setTimeout(()=>reject(Error('RELEASE_WORKER_UNAVAILABLE')),10000);
        port.port1.onmessage=e=>{clearTimeout(timer);port.port1.close();resolve(e.data);};
        navigator.serviceWorker.controller.postMessage({type:'RC_DESCRIBE'},[port.port2]);
    });
    if(described?.releaseId!==${JSON.stringify(releaseId)}||described.committed!==true||(routed&&described.rehearsal!==true))
        throw Error('EXACT_RELEASE_WORKER_REQUIRED');
    if(provisionEntry){
        clearTimeout(timer);observer?.disconnect();closed=true;
        const {mountIsolatedPairProvision}=await import('./release-candidate/device-pair-provision.mjs');
        mountIsolatedPairProvision(releaseId);
    }else if(updateEntry){
        clearTimeout(timer);observer?.disconnect();closed=true;
        const {mountIsolatedUpdateEntry}=await import('./release-candidate/update-entry.mjs');
        await mountIsolatedUpdateEntry();
    }else{
    await import('./modules/main.js');
    healthy();
    const poll=setInterval(()=>{if(closed)clearInterval(poll);else healthy();},100);
    // Local rehearsal-only entry, outside definitive app layout.
    if(!routed&&localStorage.getItem('iron:isolated-router-approval-v1')){
        const link=document.createElement('a');link.href='/?isolated-update=1';link.textContent='Review staged app update';
        link.setAttribute('data-isolated-update-entry','true');document.body.append(link);
    }
    }
    }
    }catch(error){stop('failed',String(error?.message??error).slice(0,180));throw error;}
}
`);
writeFileSync(join(out,'candidate-identity.mjs'),'export const releaseId='+JSON.stringify(releaseId)+';\n');
writeFileSync(join(out,'candidate-recovery.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Isolated update recovery</title></head><body><main><h1>Update recovery</h1><p role="status" id="recovery-status">Checking saved update.</p></main><script type="module" src="./release-candidate/recovery-entry.mjs"></script></body></html>');
const assets=metadata(out,[...files,'index.html','manifest.webmanifest','candidate-bootstrap.mjs','candidate-identity.mjs','candidate-recovery.html']);
writeFileSync(join(out,'sw.js'),workerSource({origin,releaseId,assets}));
const signed={schema:1,kind:'isolated-rehearsal',publishAllowed:false,channel,origin,sourceCommit,releaseId,
    sequence,workspaceSchema:1,readableWorkspaceSchemas:[1],files:metadata(out,[...Object.keys(assets),'sw.js'])};
writeFileSync(join(out,'candidate-release.json'),JSON.stringify(signManifest(signed,privateKey))+'\n');
verifyPackage(out,publicKey,{origin,channel,sourceCommit});
console.log('IRON_ISOLATED_PACKAGE',JSON.stringify({sourceCommit,releaseId,files:Object.keys(signed.files).length,
    bytes:Object.values(signed.files).reduce((n,f)=>n+f.bytes,0),manifestDigest:sha256(JSON.stringify(signed)),
    origin,channel,definitiveUi:definitive,signatureVerified:true,publishAllowed:false}));
