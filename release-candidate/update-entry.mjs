// Signed isolated update screen, separate from the definitive training UI.
// Only already staged, independently trusted releases may be reviewed.
// No automatic approval, source restore or publication.
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';
import {openBrowserWorkspaceStore} from '../rewrite-engine/browser-workspace-store.mjs';
import {openUpdateJournal,reviewAppUpdate} from './update-safety.mjs';
import {openCandidateStaging} from './detached-staging.mjs';
import {beginReviewedRehearsalActivation} from './reviewed-activation.mjs';
import {installTrustedRehearsalRouter} from './router-install.mjs';
import {reviewPreselectionAbort,commitPreselectionAbort} from './update-handoff.mjs';
const root=document.getElementById('root');
function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
export async function mountIsolatedUpdateEntry(){
    if(location.pathname!=='/'||location.search!=='?isolated-update=1'||location.protocol!=='http:'||
        !['127.0.0.1','localhost','[::1]'].includes(location.hostname))throw Error('ISOLATED_UPDATE_SCOPE_REQUIRED');
    const main=element('main','');main.dataset.isolatedUpdateReview='true';
    const heading=element('h1','Review app update'),status=element('p','Checking trusted staged release…');
    status.setAttribute('role','status');
    const details=element('p',''),approve=element('button','Back up and install reviewed update'),back=element('button','Return to app');
    const cancel=element('button','Cancel pending update and keep current version');cancel.hidden=true;cancel.disabled=true;
    approve.disabled=true;main.append(heading,status,details,approve,cancel,back);root.replaceChildren(main);
    back.addEventListener('click',()=>location.replace('/'));
    let busy=false;
    async function withOwner(fn){
        const ownership=createAppStorageOwnership(navigator.locks);
        let store,journal,staging;
        try{
            for(let i=0;i<100;i++){
                try{await ownership.acquire();break;}catch(e){if(e.code!=='APP_STORAGE_BUSY'||i===99)throw e;
                    await new Promise(r=>setTimeout(r,50));}
            }
            store=await openBrowserWorkspaceStore({indexedDB,ownership});
            journal=await openUpdateJournal(indexedDB);staging=await openCandidateStaging(indexedDB);
            return await fn({store,journal,staging,locks:navigator.locks});
        }finally{store?.close();journal?.close();staging?.close();await ownership.release();}
    }
    try{
        // Review cancellation independently of candidate availability.
        // It must remain possible if the download or router is damaged.
        const disposition=await withOwner(async resources=>({
            abort:await reviewPreselectionAbort(resources),pending:await resources.journal.read()}));
        const abort=disposition.abort;
        if(abort.status==='preselection_abort_review'){
            cancel.hidden=false;cancel.disabled=false;
            cancel.addEventListener('click',async()=>{
                if(busy)return;busy=true;cancel.disabled=true;approve.disabled=true;back.disabled=true;
                status.textContent='Cancelling the exact pending update. Your training is not restored or changed.';
                try{
                    const result=await withOwner(resources=>commitPreselectionAbort({...resources,
                        review:abort,approval:{accepted:true,fingerprint:abort.approvalFingerprint}}));
                    if(result.status!=='preselection_aborted')throw Error(result.reason??'ABORT_REFUSED');
                    location.replace('/');
                }catch(error){status.textContent='Cancellation interrupted: '+String(error?.message??error);
                    busy=false;cancel.disabled=false;back.disabled=false;}
            });
        }
        if(disposition.pending?.state==='aborting'){
            status.textContent='Cancellation was interrupted. Finish cancelling to keep the current version.';return;
        }
        const routerApproval=JSON.parse(localStorage.getItem('iron:isolated-router-approval-v1')||'null');
        const reg=await navigator.serviceWorker.getRegistration(location.origin+'/__rc_route__/');
        if(!routerApproval||reg?.scope!==location.origin+'/__rc_route__/'||reg.active?.state!=='activated')
            throw Error('APPROVED_ROUTER_REQUIRED');
        const trusted=await installTrustedRehearsalRouter(routerApproval);
        if(trusted.status!=='router_provisioned'||!trusted.alreadyInstalled)throw Error('APPROVED_ROUTER_REQUIRED');
        const context=await new Promise((resolve,reject)=>{
            const port=new MessageChannel(),timer=setTimeout(()=>{port.port1.close();reject(Error('UPDATE_CONTEXT_TIMEOUT'));},10000);
            port.port1.onmessage=e=>{clearTimeout(timer);port.port1.close();
                if(e.data?.trustId===routerApproval.trustId&&e.data?.incumbent)resolve(e.data);else reject(Error('UPDATE_CONTEXT_REFUSED'));};
            reg.active.postMessage({type:'RC_REVIEWED_UPDATE_CONTEXT',trustId:routerApproval.trustId},[port.port2]);
        });
        const key=new Uint8Array(context.pinnedKey),args={...context,pinnedKey:key,routerApproval,
            incumbent:{...context.incumbent,pinnedKey:key}};
        const review=await withOwner(async resources=>reviewAppUpdate({...args,...resources}));
        if(review.status!=='app_update_review')throw Error(review.reason??'UPDATE_REVIEW_REFUSED');
        const p=review.proposal;
        details.textContent='From '+p.fromRelease+' to '+p.toRelease+'. Saved training revision '+p.workspaceRevision+
            '. An encrypted backup and verified rollback copy are required. Training data is never restored automatically.';
        status.textContent='Review the exact release before approving.';approve.disabled=false;
        approve.addEventListener('click',async()=>{
            if(busy)return;busy=true;approve.disabled=true;cancel.disabled=true;back.disabled=true;status.textContent='Verifying and securing your training workspace…';
            try{
                const result=await withOwner(resources=>beginReviewedRehearsalActivation({...args,...resources,
                    review,approval:{accepted:true,fingerprint:review.approvalFingerprint}}));
                if(result.status!=='reviewed_probation_ready')throw Error(result.reason??'ACTIVATION_REFUSED');
                status.textContent='Verified startup pending. Training remains protected.';
                location.replace(result.startPath);
            }catch(error){status.textContent='Update not started or interrupted: '+String(error?.message??error);
                busy=false;approve.disabled=false;cancel.disabled=cancel.hidden;back.disabled=false;}
        });
    }catch(error){status.textContent='Update review unavailable: '+String(error?.message??error);}
}
