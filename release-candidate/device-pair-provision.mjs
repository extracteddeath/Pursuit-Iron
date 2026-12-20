// Isolated USB pair setup: operator-provided approval is independent of
// the downloaded envelopes. No training writes or update activation.
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';
import {openBrowserWorkspaceStore} from '../rewrite-engine/browser-workspace-store.mjs';
import {fingerprint} from '../rewrite-engine/plan-operations.mjs';
import {authenticateIncumbent,authenticateCandidate,openUpdateJournal} from './update-safety.mjs';
import {openCandidateStaging,retainIncumbent,stageCandidate,verifyRetainedIncumbent,verifyStagedCandidate} from './detached-staging.mjs';
import {installTrustedRehearsalRouter} from './router-install.mjs';

async function readPair(path){
    const r=await fetch('/__rc_device_pair__/'+path,{method:'POST',mode:'same-origin',cache:'no-store',
        redirect:'error',headers:{'x-iron-device-pair':'read-only-v1'}});
    if(!r.ok||r.redirected)throw Error('PAIR_DATA_UNAVAILABLE');
    return r.arrayBuffer();
}
export async function stageApprovedDevicePair(approval,releaseId){
    if(location.protocol!=='http:'||location.hostname!=='127.0.0.1'||location.pathname!=='/'||
        location.search!=='?isolated-provision=1'||approval?.origin!==location.origin||
        approval?.kind!=='isolated-router-provision'||approval.publishAllowed!==false)
        throw Error('EXACT_USB_PAIR_APPROVAL_REQUIRED');
    const raw=await readPair('context');
    if(raw.byteLength>8*1024*1024)throw Error('PAIR_CONTEXT_TOO_LARGE');
    const pair=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
    if(!Array.isArray(pair.pinnedKey)||pair.pinnedKey.length>128||
        pair.pinnedKey.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error('PAIR_KEY_INVALID');
    const pinnedKey=new Uint8Array(pair.pinnedKey);
    const old=JSON.parse(pair.incumbent.payload),candidate=JSON.parse(pair.candidate.payload);
    const oldFingerprint=await fingerprint(pair.incumbent.payload),newFingerprint=await fingerprint(pair.candidate.payload);
    if(old.releaseId!==releaseId||old.channel!=='stable'||candidate.channel!=='experimental')
        throw Error('PAIR_INCUMBENT_IDENTITY_CONFLICT');
    const releases=[{releaseId:old.releaseId,manifestFingerprint:oldFingerprint},
        {releaseId:candidate.releaseId,manifestFingerprint:newFingerprint}];
    const trustId=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(
        JSON.stringify({origin:location.origin,pinnedKey:pair.pinnedKey,releases})))),b=>b.toString(16).padStart(2,'0')).join('');
    if(trustId!==approval.trustId)throw Error('PAIR_TRUST_CONFLICT');
    const current={...old,manifestFingerprint:oldFingerprint};
    const oldArgs={envelope:pair.incumbent,pinnedKey,context:{origin:location.origin,channel:'stable',current},
        inventory:Object.keys(old.files),readAsset:path=>readPair('incumbent/'+path)};
    const newArgs={envelope:pair.candidate,pinnedKey,context:{origin:location.origin,channel:'experimental',current},
        inventory:Object.keys(candidate.files),readAsset:path=>readPair('candidate/'+path)};
    if((await authenticateIncumbent(oldArgs.envelope,pinnedKey,oldArgs.context)).status!=='candidate_authenticated'||
        (await authenticateCandidate(newArgs.envelope,pinnedKey,newArgs.context)).status!=='candidate_authenticated')
        throw Error('PAIR_SIGNATURE_OR_SCOPE_REFUSED');
    const ownership=createAppStorageOwnership(navigator.locks);let store,journal,staging;
    try{
        for(let i=0;i<100;i++){
            try{await ownership.acquire();break;}catch(error){
                if(error.code!=='APP_STORAGE_BUSY'||i===99)throw error;
                await new Promise(resolve=>setTimeout(resolve,50));
            }
        }
        store=await openBrowserWorkspaceStore({indexedDB,ownership});journal=await openUpdateJournal(indexedDB);
        const workspace=await store.read();
        if(!workspace?.engineAuthority||workspace.activeWorkout||await store.readRehearsalCodePointer()||
            await store.readAppUpdateBarrier()||await journal.read())throw Error('FRESH_BASELINE_WITHOUT_PENDING_UPDATE_REQUIRED');
        const before=await fingerprint(workspace);
        const installed=await installTrustedRehearsalRouter(approval);
        if(installed.status!=='router_provisioned')throw Error(installed.reason);
        staging=await openCandidateStaging(indexedDB);
        const stage=async (args,write,check)=>{
            const existing=await staging.read(JSON.parse(args.envelope.payload).releaseId);
            const result=existing?await check({...args,staging}):await write({...args,staging});
            if(!['candidate_staged','staged_candidate_verified'].includes(result.status))throw Error(result.reason??'PAIR_STAGE_REFUSED');
        };
        await stage(oldArgs,retainIncumbent,verifyRetainedIncumbent);
        await stage(newArgs,stageCandidate,verifyStagedCandidate);
        if(await fingerprint(await store.read())!==before||await store.readRehearsalCodePointer()||
            await store.readAppUpdateBarrier()||await journal.read())throw Error('PAIR_WORKSPACE_CHANGED');
        return {status:'device_pair_staged',incumbent:old.releaseId,candidate:candidate.releaseId,mayActivate:false};
    }finally{staging?.close();journal?.close();store?.close();await ownership.release();}
}
export function mountIsolatedPairProvision(releaseId){
    const root=document.getElementById('root'),main=document.createElement('main');
    main.dataset.isolatedPairProvision='true';
    const h=document.createElement('h1');h.textContent='Prepare isolated device update';
    const label=document.createElement('label');label.textContent='Paste the independently approved router descriptor from your local rehearsal workstation';
    const input=document.createElement('textarea');input.setAttribute('aria-label','Approved router descriptor');label.append(input);
    const status=document.createElement('p');status.setAttribute('role','status');
    const button=document.createElement('button');button.textContent='Verify and stage signed release pair';
    const back=document.createElement('a');back.href='/';back.textContent='Return to baseline';
    main.append(h,label,button,status,back);root.replaceChildren(main);
    button.addEventListener('click',async()=>{
        button.disabled=true;input.disabled=true;status.textContent='Verifying both releases. Training data remains unchanged.';
        try{
            const result=await stageApprovedDevicePair(JSON.parse(input.value),releaseId);
            status.textContent='Signed pair staged. No update activated.';
            const review=document.createElement('a');review.href='/?isolated-update=1';review.textContent='Review staged app update';
            main.append(review);
        }catch(error){status.textContent='Setup refused: '+String(error?.message??error);button.disabled=false;input.disabled=false;}
    });
}
