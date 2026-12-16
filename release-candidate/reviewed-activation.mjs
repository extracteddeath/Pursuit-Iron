// Explicit, isolated activation command. The caller owns the current
// authoritative workspace lease and supplies the reviewed approval.
// No navigation, production deployment, data restore or implicit consent.
import {fingerprint} from '../rewrite-engine/plan-operations.mjs';
import {reviewAppUpdate,prepareAppUpdate} from './update-safety.mjs';
import {verifyStagedCandidate,verifyRetainedIncumbent} from './detached-staging.mjs';
import {reserveUpdateHandoff,resumeUpdateHandoff} from './update-handoff.mjs';
import {installTrustedRehearsalRouter} from './router-install.mjs';
const refuse=reason=>({status:'reviewed_activation_refused',reason,mayActivate:false});
export async function beginReviewedRehearsalActivation(args={}){
    try{
        const {store,journal,review,approval,routerApproval,incumbent,staging}=args;
        if(review?.status!=='app_update_review'||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
            return refuse('EXACT_UPDATE_APPROVAL_REQUIRED');
        const p=review.proposal;
        const prior=await store.readRehearsalCodePointer();
        if(prior&&(prior.state==='probation'||prior.active!==p.fromRelease||
            prior.activeManifest!==incumbent?.context?.current?.manifestFingerprint))return refuse('CURRENT_SELECTION_CONFLICT');
        const current=await reviewAppUpdate(args);
        if(current.status!=='app_update_review'||current.approvalFingerprint!==review.approvalFingerprint)
            return refuse('UPDATE_REVIEW_STALE');
        const target=await verifyStagedCandidate(args),retained=await verifyRetainedIncumbent({...incumbent,staging});
        if(target.status!=='staged_candidate_verified'||target.releaseId!==p.toRelease||
            target.manifestFingerprint!==p.manifestFingerprint||
            retained.status!=='staged_candidate_verified'||retained.releaseId!==p.fromRelease||
            retained.manifestFingerprint!==incumbent.context.current.manifestFingerprint)
            return refuse('EXACT_STAGED_AND_RETAINED_RELEASES_REQUIRED');
        const releases=[{releaseId:retained.releaseId,manifestFingerprint:retained.manifestFingerprint},
            {releaseId:target.releaseId,manifestFingerprint:target.manifestFingerprint}];
        const trustBytes=new TextEncoder().encode(JSON.stringify({origin:p.origin,pinnedKey:Array.from(args.pinnedKey),releases}));
        const trustId=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',trustBytes)),b=>b.toString(16).padStart(2,'0')).join('');
        if(routerApproval?.trustId!==trustId)return refuse('ROUTER_RELEASE_BINDING_CONFLICT');
        const installed=await installTrustedRehearsalRouter(routerApproval);
        if(installed.status!=='router_provisioned')return refuse(installed.reason);
        let record=await journal.read();
        if(!record){
            const prepared=await prepareAppUpdate(args);
            if(prepared.status!=='app_update_prepared')return refuse(prepared.reason);
            record=await journal.read();
        }
        if(record?.approvalFingerprint!==review.approvalFingerprint||
            await fingerprint(record.proposal)!==review.approvalFingerprint)
            return refuse('EXACT_PENDING_REVIEW_REQUIRED');
        const locked=record.state==='prepared'?await reserveUpdateHandoff(args):await resumeUpdateHandoff(args);
        if(locked.status!=='update_handoff_locked')return refuse(locked.reason);
        record=await journal.read();
        const token=record.reservation.token,expected={revision:p.workspaceRevision,fingerprint:p.workspaceFingerprint};
        const next={schema:1,active:p.toRelease,previous:p.fromRelease,activeManifest:p.manifestFingerprint,
            previousManifest:retained.manifestFingerprint,workspaceSchema:p.workspaceSchema,token,state:'probation',
            bootDeadline:Date.now()+180000};
        if(!await store.transitionRehearsalCodePointer({expected,token,prior,next}))return refuse('ACTIVATION_SELECTION_STALE');
        return {status:'reviewed_probation_ready',pointer:next,startPath:'/__rc_route__/start/',mayActivate:false};
    }catch(error){return refuse(error?.code??error?.message??'REVIEWED_ACTIVATION_INTERRUPTED');}
}
