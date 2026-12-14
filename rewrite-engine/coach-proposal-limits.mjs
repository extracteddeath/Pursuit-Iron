import {validatePlanHistory,planWeekHistory} from './continuous-history.mjs';
import {validContinuous} from './continuous-policy.mjs';
import {trainingProfileIndex} from './training-profile.mjs';
import {planCustomCatalog} from './custom-exercise-catalog.mjs';
import {executablePredecessor} from './catalog-contract.mjs';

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
    const strength=row=>row.prescription.role==='primary_strength'||row.prescription.role==='secondary_strength';
    const accessories=rows.filter(({row})=>!strength(row));
    const protectedSlot=({day,row})=>row.protected||row.userOwned||week.protectedSlotIds?.includes(row.slotId)||
        row.prescription.owner==='manual'||row.prescription.progressionSelection?.source==='manual'||
        Object.values(row.prescription.ownership??{}).includes('user')||row.prescription.percentageProtocol||
        row.prescription.strengthScheme||row.prescription.straightCurve||row.prescription.advancedTechnique||
        day.executionGroups?.some(g=>g.optionIds.includes(row.slotId))||favorites.has(row.exerciseId);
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
