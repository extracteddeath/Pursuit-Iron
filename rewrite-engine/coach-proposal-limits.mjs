import {validatePlanHistory,planWeekHistory} from './continuous-history.mjs';
import {validContinuous} from './continuous-policy.mjs';
import {trainingProfileIndex} from './training-profile.mjs';
import {planCustomCatalog} from './custom-exercise-catalog.mjs';
import {executablePredecessor} from './catalog-contract.mjs';

const isMainLift=row=>['primary_strength','secondary_strength'].includes(row.prescription?.role);
const swapProtected=(week,favorites,{day,row})=>row.protected||row.userOwned||week.protectedSlotIds?.includes(row.slotId)||
    row.prescription.owner==='manual'||row.prescription.progressionSelection?.source==='manual'||
    Object.values(row.prescription.ownership??{}).includes('user')||row.prescription.percentageProtocol||
    row.prescription.strengthScheme||row.prescription.straightCurve||row.prescription.advancedTechnique||
    day.executionGroups?.some(g=>g.optionIds.includes(row.slotId))||favorites.has(row.exerciseId);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

const sizes=[{id:'small',percent:10,swapDivisor:10},{id:'medium',percent:20,swapDivisor:5},{id:'large',percent:30,swapDivisor:3}];
const fail=reason=>({status:'coach_proposal_limits_unresolved',reason,mayAutoApply:false});
// Read-only policy preview. Bounds are relative ceilings, not an engine
// prescription, medical limit, guaranteed feasible change or active consent.
// Enforcement and persisted opt-in must be separately reviewed.
export function readCoachProposalLimits(workspace,{planId,weekId,expectedWorkspaceRevision}={}){
    const p=workspace?.plans?.find(x=>x.id===planId);
    if(workspace?.revision!==expectedWorkspaceRevision||!p||!validContinuous(p.continuous)||!validatePlanHistory(p))
        return fail('EXACT_CONTINUOUS_PLAN_REQUIRED');
    const history=planWeekHistory(p),week=weekId===undefined?history.filter(w=>w.phase!=='recovery').at(-1):history.find(w=>w.id===weekId);
    if(!week||week.phase==='recovery'||week.audit?.status!=='pass')return fail('AUDITED_PRODUCTIVE_WEEK_REQUIRED');
    const catalog=planCustomCatalog(p),profile=trainingProfileIndex(workspace.profileEvents);
    if(!catalog||profile.status!=='training_profile_index_ready')return fail('EXACT_CATALOG_AND_FAVORITES_REQUIRED');
    const byId=new Map(catalog.map(e=>[e.id,e])),rows=week.sessions.flatMap(s=>s.exercises.map(e=>({day:s,row:e})));
    if(rows.some(({row})=>!byId.has(row.exerciseId)))return fail('EXACT_WEEK_ROSTER_REQUIRED');
    const targets=[...new Set(rows.flatMap(({row})=>Object.keys(byId.get(row.exerciseId).muscles)))].sort().map(m=>'direct.'+m);
    const dose=executablePredecessor(week,catalog,targets);
    if(dose.status!=='predecessor_ready'||dose.predecessor.workingSets!==week.audit.workingSets)return fail('WEEK_DOSE_RECONCILIATION_REQUIRED');
    for(const l of dose.predecessor.ledger){
        const saved=week.audit.ledgers?.find(x=>x.id===l.id);
        if(saved&&saved.actual!==l.actual)return fail('WEEK_DOSE_RECONCILIATION_REQUIRED');
    }
    const favorites=new Set(profile.exerciseFavorites.filter(x=>x.favorite).map(x=>x.exerciseId));
    
    const accessories=rows.filter(({row})=>!isMainLift(row));
    const protectedSlot=entry=>swapProtected(week,favorites,entry);
    const eligible=accessories.filter(r=>!protectedSlot(r));
    const direct=dose.predecessor.ledger.filter(x=>x.actual>0);
    if(direct.some(x=>x.actual%1000!==0))return fail('INVALID_DIRECT_SET_LEDGER');
    return {status:'coach_proposal_limits_ready',policyVersion:'relative-coach-proposal-preview-v1',workspaceRevision:workspace.revision,
        planId,planRevision:p.revision,weekId:week.id,blockId:week.blockId,phase:week.phase,workingSets:dose.predecessor.workingSets,
        accessoryCount:accessories.length,eligibleSwapCount:eligible.length,protectedFavoriteCount:accessories.filter(x=>favorites.has(x.row.exerciseId)).length,
        sizes:sizes.map(({id,percent,swapDivisor})=>({id,percent,maximumSwaps:p.continuous.permissions.exercises?Math.min(eligible.length,Math.floor(accessories.length/swapDivisor)):0,
            muscles:direct.map(x=>{const current=x.actual/1000,delta=p.continuous.permissions.volume?Math.max(1,Math.floor(current*percent/100)):0;
                return {muscle:x.id.slice(7),currentSets:current,minimumSets:Math.max(0,current-delta),maximumSets:current+delta};}),
            mainLiftMaximumSetChange:['strength_accumulation','peak'].includes(week.phase)?(p.continuous.permissions.volume?1:0):null})),
        // No settings are persisted and no proposals are authorized here.
        limitsEnforced:false,mayAutoApply:false,requiresConstructionAudit:true};
}


// Candidate gate for a future explicitly selected relative proposal size.
// This is not an approval token or a construction audit. Both executable
// rosters, not their displayed totals, determine the comparison. Recovery,
// phase changes, topology changes and manual decisions have other owners.
export function reviewCoachProposalCandidate(workspace,{planId,weekId,expectedWorkspaceRevision,size,candidate}={}){
    const reject=(reason,detail=null)=>({status:'coach_proposal_candidate_refused',reason,detail,mayAutoApply:false});
    if(workspace?.activeWorkout)return reject('ACTIVE_WORKOUT_LOCK');
    const preview=readCoachProposalLimits(workspace,{planId,weekId,expectedWorkspaceRevision});
    if(preview.status!=='coach_proposal_limits_ready')return reject(preview.reason);
    const limit=preview.sizes.find(x=>x.id===size);
    if(!limit)return reject('EXACT_PROPOSAL_SIZE_REQUIRED');
    const p=workspace.plans.find(x=>x.id===planId),before=planWeekHistory(p).find(x=>x.id===preview.weekId);
    if(candidate?.phase!==before.phase||candidate.audit?.status!=='pass'||!Array.isArray(candidate.sessions)||
        candidate.sessions.length!==before.sessions.length)return reject('SAME_PHASE_AUDITED_CANDIDATE_REQUIRED');
    const catalog=planCustomCatalog(p),profile=trainingProfileIndex(workspace.profileEvents);
    if(!catalog||profile.status!=='training_profile_index_ready')return reject('EXACT_CATALOG_AND_FAVORITES_REQUIRED');
    const favorites=new Set(profile.exerciseFavorites.filter(x=>x.favorite).map(x=>x.exerciseId));
    let swaps=0;
    const changedSlots=[];
    for(const [i,day] of before.sessions.entries()){
        const next=candidate.sessions[i];
        if(!next||next.dayId!==day.dayId||!same(next.intent??null,day.intent??null)||
            !same(next.executionGroups??[],day.executionGroups??[])||!Array.isArray(next.exercises)||
            next.exercises.length!==day.exercises.length)return reject('EXACT_DAY_AND_SLOT_STRUCTURE_REQUIRED',day.dayId);
        for(const [j,row] of day.exercises.entries()){
            const other=next.exercises[j];
            if(!other||other.slotId!==row.slotId||!other.prescription||
                other.prescription.role!==row.prescription.role||other.prescription.loadingMode!==row.prescription.loadingMode||
                !Number.isSafeInteger(other.sets)||other.sets<1||other.sets>20)
                return reject('EXACT_DAY_AND_SLOT_STRUCTURE_REQUIRED',row.slotId);
            const swap=other.exerciseId!==row.exerciseId,delta=other.sets-row.sets;
            if(swap){
                if(isMainLift(row)||swapProtected(before,favorites,{day,row})||!p.continuous.permissions.exercises)
                    return reject('PROTECTED_OR_UNPERMITTED_SWAP',row.slotId);
                swaps++;
            }
            if(delta!==0&&!p.continuous.permissions.volume)return reject('COACH_VOLUME_PERMISSION_REQUIRED',row.slotId);
            if(isMainLift(row)&&limit.mainLiftMaximumSetChange!==null&&Math.abs(delta)>limit.mainLiftMaximumSetChange)
                return reject('MAIN_LIFT_SET_LIMIT_EXCEEDED',row.slotId);
            if(swap||delta)changedSlots.push({dayId:day.dayId,slotId:row.slotId,fromExerciseId:row.exerciseId,
                toExerciseId:other.exerciseId,fromSets:row.sets,toSets:other.sets});
        }
    }
    if(swaps>limit.maximumSwaps)return reject('ACCESSORY_SWAP_LIMIT_EXCEEDED',{swaps,maximum:limit.maximumSwaps});
    const byId=new Map(catalog.map(e=>[e.id,e]));
    const all=[...before.sessions,...candidate.sessions].flatMap(d=>d.exercises);
    if(all.some(row=>!byId.has(row.exerciseId)))return reject('EXACT_WEEK_ROSTER_REQUIRED');
    const targets=[...new Set(all.flatMap(row=>Object.keys(byId.get(row.exerciseId).muscles)))].sort().map(m=>'direct.'+m);
    const dose=executablePredecessor(candidate,catalog,targets);
    if(dose.status!=='predecessor_ready'||dose.predecessor.workingSets!==candidate.audit.workingSets||
        !Array.isArray(candidate.audit.ledgers))return reject('CANDIDATE_DOSE_RECONCILIATION_REQUIRED');
    const computed=new Map(dose.predecessor.ledger.map(x=>[x.id,x.actual]));
    const saved=candidate.audit.ledgers.filter(x=>typeof x?.id==='string'&&x.id.startsWith('direct.'));
    if(new Set(saved.map(x=>x.id)).size!==saved.length||
        saved.some(x=>x.actual!==(computed.get(x.id)??0)))return reject('CANDIDATE_DOSE_RECONCILIATION_REQUIRED');
    const direct=[];
    for(const l of dose.predecessor.ledger){
        if(l.actual%1000!==0)return reject('INVALID_DIRECT_SET_LEDGER');
        const muscle=l.id.slice(7),bound=limit.muscles.find(x=>x.muscle===muscle)??{currentSets:0,minimumSets:0,maximumSets:0},
            candidateSets=l.actual/1000;
        if(candidateSets<bound.minimumSets||candidateSets>bound.maximumSets)
            return reject('DIRECT_MUSCLE_SET_LIMIT_EXCEEDED',{muscle,...bound,candidateSets});
        if(candidateSets||bound.currentSets)direct.push({muscle,...bound,candidateSets});
    }
    return {status:'coach_proposal_candidate_within_limits',policyVersion:'relative-coach-candidate-v1',
        workspaceRevision:workspace.revision,planId,planRevision:p.revision,sourceWeekId:before.id,
        candidateWeekId:candidate.id,size,swaps,maximumSwaps:limit.maximumSwaps,changedSlots,direct,
        workingSets:candidate.audit.workingSets,requiresConstructionAudit:true,requiresExplicitApproval:true,mayAutoApply:false};
}
