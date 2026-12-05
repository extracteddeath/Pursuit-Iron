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
    const shortDays=input.days.every(d=>d.maximumSeconds<=2400);
    const originalDays=new Map(input.days.map(d=>[d.id,d]));
    const coverageAdjustments=[];
    for(const [b,block] of contract.blocks.entries()){
        const phase=compiled.contract.phases[b];
        for(const week of block.weeks){
            references.push(week.targets.map(t=>({...t})));
            week.allocationPolicy='capacity_balanced_v1';
            // Two authored compound lifts already constitute a meaningful
            // full-body session. A third visit is a reference preference,
            // not mandatory filler when the athlete chose a short cap.
            if(shortDays)for(const d of week.days){
                const source=originalDays.get(d.id);
                const anchors=week.visits.filter(v=>v.dayId===d.id&&v.requiredSets>0&&input.catalog.find(e=>e.id===v.exerciseId)?.flags?.compound===true);
                if(source?.intent==='full'&&source.minVisits===undefined&&d.minVisits===3&&anchors.length>=2){
                    d.minVisits=2;
                    coverageAdjustments.push({absoluteWeek:references.length,dayId:d.id,kind:'two_authored_lifts_fill_short_session',referenceVisits:3,requiredVisits:2});
                }
            }
            week.targets=week.targets.map(t=>{
                if(Object.hasOwn(phase.targetCurves??{},t.id)||Object.hasOwn(phase.targetMinimumCurves??{},t.id))return t;
                // Two sets of direct coverage for positive direct ledgers
                // (including both regional back ledgers); two credited sets
                // for positive fractional/region ledgers. A smaller original
                // minimum remains unchanged. Preserve all reference
                // preferred doses, ceilings and actual credit coefficients.
                // A squat already trains the glutes. For non-focused
                // glutes in a 40-minute session, require fractional muscle
                // coverage rather than a redundant isolation-specific floor.
                // Focused glutes and all regional back floors remain intact.
                const indirectGluteCoverage=shortDays&&t.id==='direct.glutes'&&t.weight<3&&
                    !Object.hasOwn(phase.targetCurves??{},'fractional.glutes')&&!Object.hasOwn(phase.targetMinimumCurves??{},'fractional.glutes');
                return {...t,min:indirectGluteCoverage?0:Math.min(t.min,2000)};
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
    return {...result,policyVersion:original.policyVersion,assumptions:{...compiled.assumptions,constrainedSessionReview:{
        kind:'capacity_balanced_v1',requiresExplicitApproval:true,
        coveragePolicy:'two_set_coverage_with_short_compound_exceptions_v2',coverageAdjustments,
        empiricalIndividualLimits:false,weeks}}};
}
