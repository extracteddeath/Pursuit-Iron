import {compileCyclePolicy} from './phase-policy.mjs';
import {constructCycle} from './construct-cycle.mjs';

// Separate consented alternative for a fresh plan, never a mutation of
// the strict reference policy. Coverage floors are product guardrails,
// NOT scientifically measured individual MEV. Every reference shortfall
// is reported from actual executable ledgers before approval.
export function reviewConstrainedSession(compiled,input){
    const fail=(reason,detail)=>({status:'constrained_session_unresolved',reason,detail,proposal:null});
    if(compiled?.status!=='automatic_intent_compiled'||!input?.days?.length||
        input.days.some(d=>d.maximumSeconds>5400)||
        input.athlete.reviewedDoseBounds?.length||input.reviewedStrengthContinuity||
        input.predecessorWeek||input.retentionWeeks?.length||input.lockedWeeks?.length||input.swapRetentionWeeks?.length||
        input.preserveRetainedFractionalDose||input.preserveAboveReferenceDose||input.seedRetainedRoster||
        Object.keys(input.progressionOverrides??{}).length||
        input.phases.some(p=>p.retainPreviousVisits||Object.keys(p.progressionContexts??{}).length||
            p.reviewedRestChoices?.length||p.suspendedAmplifiers?.length))
        return fail('CONSTRAINED_SESSION_NOT_FRESH_OR_EXPLICIT_REQUIREMENTS',null);
    const original=compileCyclePolicy(compiled.contract);
    if(original.status!=='policy_compiled')return fail(original.reason,original.detail);
    const contract=structuredClone(original.contract);
    const references=[];
    for(const [b,block] of contract.blocks.entries()){
        const phase=compiled.contract.phases[b];
        for(const week of block.weeks){
            references.push(week.targets.map(t=>({...t})));
            week.allocationPolicy='capacity_balanced_v1';
            week.targets=week.targets.map(t=>{
                if(Object.hasOwn(phase.targetCurves??{},t.id)||Object.hasOwn(phase.targetMinimumCurves??{},t.id))return t;
                // Two sets of direct coverage for positive direct ledgers
                // (including both regional back ledgers); two credited sets
                // for positive fractional/region ledgers. A smaller original
                // minimum remains unchanged. Preserve all reference
                // preferred doses, ceilings and actual credit coefficients.
                return {...t,min:Math.min(t.min,2000)};
            });
            // A peak may not increase the prior weekly working-set count.
            if(block.phase==='peak')week.maximumPreviousSetRatioPermille=Math.min(week.maximumPreviousSetRatioPermille??1000,1000);
        }
    }
    const result=constructCycle(contract);
    if(result.status!=='cycle_constructed_for_review')return fail(result.reason,result.detail);
    const weeks=result.proposal.weeks.map((w,i)=>{
        const actual=new Map(w.audit.ledgers.map(t=>[t.id,t]));
        const ledgers=references[i].filter(t=>t.min>0||t.preferred>0).map(t=>({
            id:t.id,referenceMinimum:t.min,preferred:t.preferred,actual:actual.get(t.id)?.actual??0,
            coverageMinimum:actual.get(t.id)?.min??0}));
        return {absoluteWeek:i+1,phase:w.phase,workingSets:w.audit.workingSets,
            days:w.audit.days.map(d=>({dayId:d.dayId,seconds:d.seconds})),
            shortfalls:ledgers.filter(t=>t.actual<t.referenceMinimum),
            focus:ledgers.filter(t=>references[i].find(r=>r.id===t.id).weight>=3||['direct.lats','direct.upper_back'].includes(t.id))};
    });
    if(weeks.some((w,i)=>w.phase==='peak'&&i&&w.workingSets>weeks[i-1].workingSets))
        return fail('CONSTRAINED_PEAK_INCREASED',null);
    return {...result,assumptions:{...compiled.assumptions,constrainedSessionReview:{
        kind:'capacity_balanced_v1',requiresExplicitApproval:true,
        coveragePolicy:'two_set_coverage_where_reference_positive_v1',
        empiricalIndividualLimits:false,weeks}}};
}
