import {compileCyclePolicy} from './phase-policy.mjs';
import {constructCycle} from './construct-cycle.mjs';

// Separate consented alternative for a fresh plan, never a mutation of
// the strict reference policy. Coverage floors are product guardrails,
// NOT scientifically measured individual MEV. Every reference shortfall
// is reported from actual executable ledgers before approval.
export function reviewConstrainedSession(compiled,input,{calfReference=null}={}){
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
                const floor=indirectGluteCoverage?0:Math.min(t.min,2000);
                if(calfReference){
                    const previous=calfReference.weeks[references.length-1];
                    if(t.id==='fractional.calves')return t;
                    const shortfall=previous.shortfalls.find(x=>x.id===t.id);
                    // Keep each original reference deficit from increasing.
                    return {...t,min:Math.max(floor,shortfall?.actual??t.min)};
                }
                return {...t,min:floor};
            });
            // A peak may not increase the prior weekly working-set count.
            if(block.phase==='peak')week.maximumPreviousSetRatioPermille=Math.min(week.maximumPreviousSetRatioPermille??1000,1000);
        }
    }
    let result=constructCycle(contract);
    if(result.status!=='cycle_constructed_for_review')return fail(result.reason,result.detail);
    // A time-saturated plan can satisfy a nonincrease ceiling yet never
    // actually taper. Use the existing phase reference curve (not an
    // invented physiological percentage) to review a lower peak cap.
    // Preserve the full pre-peak program and all coverage/anchor claims.
    const initialWeeks=result.proposal.weeks;
    const firstPeak=initialWeeks.findIndex(w=>w.phase==='peak');
    let taperReview=null;
    if(firstPeak>0){
        const before=initialWeeks[firstPeak-1].audit.workingSets;
        const peak=initialWeeks.slice(firstPeak).filter(w=>w.phase==='peak');
        const initialFinal=peak.at(-1).audit.workingSets;
        taperReview={beforeSets:before,originalPeakSets:peak.map(w=>w.audit.workingSets),status:'existing_reduction'};
        if(initialFinal>=before){
            const trial=structuredClone(contract);
            const caps=[];
            const preferred=i=>references[i].filter(t=>t.id.startsWith('fractional.')).reduce((n,t)=>n+t.preferred,0);
            let index=0;
            for(const block of trial.blocks)for(const week of block.weeks){
                if(block.phase==='peak'&&index>0&&preferred(index-1)>0){
                    const ratio=Math.min(1000,Math.floor(preferred(index)*1000/preferred(index-1)));
                    week.maximumPreviousSetRatioPermille=Math.min(week.maximumPreviousSetRatioPermille??1000,ratio);
                    caps.push({absoluteWeek:index+1,ratioPermille:week.maximumPreviousSetRatioPermille});
                }
                index++;
            }
            const alternative=constructCycle(trial);
            const next=alternative.proposal?.weeks;
            const slots=w=>new Set(w.sessions.flatMap(s=>s.exercises.map(e=>s.dayId+':'+e.exerciseId)));
            const novel=(list,i)=>{const old=slots(list[i-1]);return [...slots(list[i])].filter(id=>!old.has(id)).length;};
            const safe=alternative.status==='cycle_constructed_for_review'&&next?.length===initialWeeks.length&&
                next.every((w,i)=>w.phase!=='peak'?JSON.stringify(w.sessions)===JSON.stringify(initialWeeks[i].sessions):
                    w.audit.status==='pass'&&w.audit.workingSets<=initialWeeks[i].audit.workingSets&&novel(next,i)<=novel(initialWeeks,i))&&
                next.filter(w=>w.phase==='peak').at(-1).audit.workingSets<initialFinal;
            if(safe){result=alternative;taperReview={...taperReview,status:'reference_curve_taper_selected',caps};}
            else taperReview={...taperReview,status:'reference_curve_taper_unresolved',caps,
                reason:alternative.reason??'PRODUCTIVE_OR_ROSTER_COMPARISON_REFUSED'};
        }
        taperReview.actualPeakSets=result.proposal.weeks.filter(w=>w.phase==='peak').map(w=>w.audit.workingSets);
    }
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
    // Advisory comparison, not a new refusal gate. The four-set reference
    // comes from time-efficient training literature (Iversen et al. 2021),
    // applied here as a rough screen to the engine's fractional ledgers.
    // It is not a validated individual minimum or a direct-set equivalence.
    const majorIds=['chest','back','quads','hamstrings','glutes','side_delts','rear_delts','biceps','triceps','calves','core'].map(m=>'fractional.'+m);
    const productive=weeks.filter(w=>w.phase==='hypertrophy_accumulation'||w.phase==='mixed_accumulation'||w.phase==='foundation');
    const coverageScreen=productive.map(w=>{
        const actual=new Map(result.proposal.weeks[w.absoluteWeek-1].audit.ledgers.map(t=>[t.id,t.actual]));
        return {absoluteWeek:w.absoluteWeek,belowReference:majorIds.filter(id=>actual.has(id)&&actual.get(id)<4000)
            .map(id=>({id,actual:actual.get(id)}))};
    });
    const feasibilityReview={kind:'time_efficient_coverage_advisory_v1',weeklyMinutes:input.days.reduce((n,d)=>n+d.maximumSeconds,0)/60,
        referenceMilliSets:4000,coverageScreen,materialFocusShortfalls:productive.map(w=>({
            absoluteWeek:w.absoluteWeek,targets:w.focus.filter(t=>t.id.startsWith('direct.')&&t.actual<t.referenceMinimum)
        })).filter(w=>w.targets.length)};
    return {...result,policyVersion:original.policyVersion,assumptions:{...compiled.assumptions,constrainedSessionReview:{
        kind:'capacity_balanced_v1',requiresExplicitApproval:true,
        coveragePolicy:'two_set_coverage_with_short_compound_exceptions_v2',coverageAdjustments,
        empiricalIndividualLimits:false,taperReview,feasibilityReview,weeks}}};
}
