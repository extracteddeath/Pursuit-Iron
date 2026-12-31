import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {deriveBrowserRenewalInputs} from './browser-renewal-inputs.mjs';
import {reviewContinuousRenewal} from './continuous-renewal.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {withEdit} from './plan-document.mjs';
import {fingerprint} from './plan-operations.mjs';
import {candidateFingerprint,readCoachingReconsiderationSeed} from './plan-transactions.mjs';

const hold=(reason,detail=null)=>({status:'renewal_waiting',reason,detail,review:null,mayAutoApply:false});
// Reuse the exact declined block identity, and only its actual review
// timestamp. Re-evaluate present evidence at the current time independently;
// the only allowed difference in the resulting plan is the new decision's
// asOf field. Never normalize dose, exercises, dates, policy or fingerprints.
export async function reviewReconsideredRenewal(workspace,{workspaceRevision,planId,declineId,asOf}={}){
    const saved=readCoachingReconsiderationSeed(workspace,{workspaceRevision,planId,declineId});
    if(saved.status!=='coaching_reconsideration_seed_ready')return hold(saved.reason);
    const {seed}=saved,plan=workspace.plans.find(p=>p.id===planId);
    if(!Number.isSafeInteger(asOf)||asOf<seed.asOf)return hold('COACHING_RECONSIDERATION_TIME_REQUIRED');
    if(planWeekHistory(plan).some(w=>w.blockId===seed.blockId))return hold('COACHING_RECONSIDERATION_BLOCK_ALREADY_USED');
    const inputs=await deriveBrowserRenewalInputs(plan,EXERCISES,seed.blockId);
    if(inputs.status!=='renewal_inputs_ready')return hold('COACHING_RECONSIDERATION_INPUTS_CHANGED',inputs.reason??null);
    const request={planId,expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:plan.revision,
        targetPolicyVersion:plan.policyVersion,templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,
        restorationConstraints:inputs.restorationConstraints,...(seed.temporaryOmission?{reviewTemporaryAccessoryOmission:true}:{})};
    const replay=await reviewContinuousRenewal(workspace,{...request,asOf:seed.asOf});
    if(replay.status!=='renewal_review_ready'||replay.action!==seed.action||
        await candidateFingerprint(replay.review)!==saved.candidateFingerprint)
        return hold('EXACT_DECLINED_RENEWAL_CHANGED',replay.reason??null);
    const fresh=asOf===seed.asOf?replay:await reviewContinuousRenewal(workspace,{...request,asOf});
    if(fresh.status!=='renewal_review_ready'||fresh.action!==seed.action)
        return hold('CURRENT_COACHING_EVIDENCE_CHANGED',fresh.reason??null);
    const normalized=structuredClone(fresh.review.proposal.plan),previous=new Set(planWeekHistory(plan).map(w=>w.id));
    for(const week of planWeekHistory(normalized)){
        if(previous.has(week.id))continue;
        if(week.blockId!==seed.blockId)return hold('CURRENT_COACHING_CANDIDATE_CHANGED');
        for(const k of ['coachPhaseDecision','coachRecoveryDecision','coachMaintenanceDecision']){
            if(week[k]===undefined)continue;
            if(week[k].asOf!==asOf)return hold('CURRENT_COACHING_CANDIDATE_CHANGED');
            week[k].asOf=seed.asOf;
        }
    }
    // The new decision is also recorded in the appended edit. Derive
    // those steps from the normalized weeks. Preserve all earlier edits.
    const last=normalized.edits?.at(-1);
    if(last?.operation==='advance_continuous'&&last.revision===normalized.revision){
        const rebuilt=withEdit(plan,normalized,{operation:last.operation,intent:last.intent});
        last.steps=rebuilt.edit.steps;
    }
    if(await fingerprint(normalized)!==await fingerprint(replay.review.proposal.plan))
        return hold('CURRENT_COACHING_CANDIDATE_CHANGED');
    return {...replay,assessment:fresh.assessment,exerciseEffectiveness:fresh.exerciseEffectiveness,
        reconsideredDeclineId:declineId,exactDeclinedCandidate:true,currentEvidenceRechecked:true,mayAutoApply:false};
}
