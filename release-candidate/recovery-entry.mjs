// Signed loopback-only cold recovery entry. Never opens ordinary training
// while it holds the recovery lease. A probation boot is a separate
// document under the durable write barrier, closed before settlement.
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';
import {openBrowserWorkspaceStore} from '../rewrite-engine/browser-workspace-store.mjs';
import {openUpdateJournal} from './update-safety.mjs';
import {openCandidateStaging} from './detached-staging.mjs';
import {recoverRehearsalStartup,finishRehearsalSelection} from './probation-rehearsal.mjs';

const allowed=location.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&location.pathname==='/__rc_route__/recover/';
const status=document.getElementById('recovery-status');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const say=value=>{status.textContent=value;};
const ask=()=>new Promise((resolve,reject)=>{
    const controller=navigator.serviceWorker.controller;
    if(!controller){reject(Error('RECOVERY_ROUTER_REQUIRED'));return;}
    const port=new MessageChannel(),timeout=setTimeout(()=>{port.port1.close();reject(Error('RECOVERY_CONTEXT_TIMEOUT'));},10000);
    port.port1.onmessage=e=>{clearTimeout(timeout);port.port1.close();
        if(e.data?.token&&e.data?.envelope&&e.data?.incumbent)resolve(e.data);else reject(Error('RECOVERY_CONTEXT_REFUSED'));};
    controller.postMessage({type:'RC_RECOVERY_CONTEXT'},[port.port2]);
});
async function withOwner(config,fn){
    const ownership=createAppStorageOwnership(navigator.locks);
    // A just-closed probation document may still be releasing its lease.
    for(let i=0;i<100;i++){
        try{await ownership.acquire();break;}
        catch(e){if(e.code!=='APP_STORAGE_BUSY'||i===99)throw e;await sleep(50);}
    }
    let store,journal,staging;
    try{
        store=await openBrowserWorkspaceStore({indexedDB,ownership});
        journal=await openUpdateJournal(indexedDB);staging=await openCandidateStaging(indexedDB);
        const pointer=await store.readRehearsalCodePointer();
        if(pointer?.token!==config.token)throw Error('RECOVERY_SELECTION_CHANGED');
        const args={...config,pinnedKey:new Uint8Array(config.pinnedKey),store,journal,staging,indexedDB,locks:navigator.locks,
            incumbent:{...config.incumbent,pinnedKey:new Uint8Array(config.pinnedKey)}};
        return await fn(args,pointer);
    }finally{store?.close();journal?.close();staging?.close();await ownership.release();}
}
async function probe(releaseId,deadline){
    say('Verifying selected application startup. Training remains protected.');
    const frame=document.createElement('iframe');
    frame.title='Isolated startup verification';frame.hidden=true;frame.src='../app/';
    document.body.append(frame);
    try{
        while(Date.now()<deadline){
            const w=frame.contentWindow,h=JSON.parse(localStorage.getItem('iron:isolated-rc-boot-health-v1')||'null');
            if(w?.__ironBootAttempt&&h?.attempt===w.__ironBootAttempt&&h.releaseId===releaseId&&
                ['healthy','failed'].includes(h.state)){
                if(h.state==='healthy'&&(!w.__pursuitMounted||!frame.contentDocument?.querySelector('[data-rewrite-app-shell]')))
                    throw Error('RECOVERY_PROBE_NOT_MOUNTED');
                return h.state;
            }
            await sleep(100);
        }
        return 'expired';
    }finally{frame.remove();}
}
async function recover(){
    if(!allowed)throw Error('LOCAL_RECOVERY_SCOPE_REQUIRED');
    const config=await ask(),events=[];
    let outcome=await withOwner(config,async(args,pointer)=>({result:await recoverRehearsalStartup(args),pointer}));
    if(outcome.result.status==='probation_pending'){
        events.push('probation_pending');
        const probeState=await probe(outcome.pointer.active,outcome.pointer.bootDeadline);
        events.push('candidate_'+probeState);
        outcome=await withOwner(config,async(args,pointer)=>({result:await recoverRehearsalStartup(args),pointer}));
    }
    if(outcome.result.status==='startup_rollback_boot_required'){
        events.push('rollback_boot_required');
        const state=await probe(outcome.result.releaseId,Date.now()+90000);
        events.push('incumbent_'+state);
        if(state!=='healthy')throw Error('RETAINED_INCUMBENT_BOOT_REQUIRED');
        outcome=await withOwner(config,async(args,pointer)=>({result:await finishRehearsalSelection(args),pointer}));
    }
    if(outcome.result.status!=='selection_finished')throw Error(outcome.result.reason??outcome.result.status);
    // No training writes from the recovery document. The next app document
    // must obtain its own exclusive lease and perform its own boot.
    sessionStorage.setItem('iron:isolated-recovery-result-v1',JSON.stringify({releaseId:outcome.result.releaseId,events,token:config.token}));
    say('Verified startup complete.');
    location.replace('../app/');
}
recover().catch(error=>{say('Recovery required. Training remains protected. '+String(error?.message??error));
    window.__ironRecoveryError=String(error?.message??error);});
