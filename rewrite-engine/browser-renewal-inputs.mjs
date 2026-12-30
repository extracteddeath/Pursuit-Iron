import {fingerprint} from './plan-operations.mjs';
import {referenceAthleteBounds,verticalPullBound,ownLiftBounds} from './automatic-intent.mjs';
// Builder plans (visitBalance) also carry the weekly vertical-pull ledger;
// the productive baseline and its renewals must share the same ledgers.
// Only ledgers the productive week was actually built with (a refused
// budgeted plan is rebuilt without them).
const withBuilderBounds=(r,input,catalog,week)=>r.status!=='bounds_ready'?r:{...r,bounds:[...r.bounds,
    ...[...verticalPullBound(input,catalog),...ownLiftBounds(input,catalog)].filter(b=>week?.audit?.ledgers?.some(t=>t.id===b.id))]};
import {planWeekHistory} from './continuous-history.mjs';
import {planCustomCatalog,resolveSavedCustomCatalogRevision,validPlannedCustomRows,independentAuthoredRotationHistory} from './custom-exercise-catalog.mjs';
import {resolveExactCatalogRevision} from './catalog-revision.mjs';

// Renewal is not reconstruction of all old weeks. Use the exact saved
// productive constraints and current executable roster. A completed
// recovery week is never the productive restoration baseline.
const fail=(reason,detail=null)=>({status:'renewal_inputs_unresolved',reason,detail});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const clone=structuredClone;
export function deriveProductiveRenewalConstraints(productive,catalog,originalBounds){
    try{
        const limits=productive?.constructionLimits,policy=limits?.swapPolicy;
        if(!productive||productive.phase==='recovery'||productive.audit?.status!=='pass'||
            limits?.schemaVersion!==1||!Array.isArray(limits.days)||!policy||
            !Array.isArray(policy.equipment)||!Array.isArray(policy.excludedExerciseIds)||
            typeof policy.allowBodyweight!=='boolean'||!Array.isArray(policy.dayEquipment))
            return fail('PRODUCTIVE_CONSTRAINTS_REQUIRED');
        const days=productive.sessions.map(s=>{
            const d=limits.days.find(x=>x.dayId===s.dayId),equipment=policy.dayEquipment.find(x=>x.dayId===s.dayId);
            if(!d||!equipment)throw Error('PRODUCTIVE_DAY_CONSTRAINTS_REQUIRED');
            return {id:s.dayId,...(s.intent!==undefined?{intent:s.intent}:{}),maximumSeconds:d.maximumSeconds,
                overheadSeconds:d.overheadSeconds,minVisits:d.minVisits,maxVisits:d.maxVisits,
                maxBarbellVisits:d.maxBarbellVisits,equipmentOverride:clone(equipment.equipment)};
        });
        if(!Array.isArray(originalBounds)||!Array.isArray(productive.audit.ledgers))
            return fail('PRODUCTIVE_DOSE_BOUNDS_REQUIRED');
        const bounds=originalBounds.map(t=>{
            const row=productive.audit.ledgers.find(x=>x.id===t.id);
            if(!row||row.min>row.actual||row.actual>row.max||row.max>t.max)throw Error('PRODUCTIVE_DOSE_AUDIT_MISMATCH');
            return {id:t.id,min:row.min,preferred:row.preferred,max:row.max,weight:t.weight};
        });
        // Keep phase-specific audited caps, including any recovery window
        // limits. No inferred scheduling, muscle or equipment relaxation.
        const common={catalog:clone(catalog),equipment:clone(policy.equipment),
            excludedExerciseIds:clone(policy.excludedExerciseIds),allowBodyweight:policy.allowBodyweight,
            days,athleteDoseBounds:bounds,recoveryBudgets:clone(policy.recoveryBudgets??[]),
            muscleWindowBudgets:clone(policy.muscleWindowBudgets??[])};
        const visits=productive.sessions.flatMap(s=>s.exercises.map(e=>({
            id:e.slotId,dayId:s.dayId,exerciseId:e.exerciseId,role:e.prescription.role,
            setupSeconds:e.setupSeconds,activeSeconds:e.activeSeconds,restSeconds:e.prescription.restSeconds,
            requiredSets:e.sets,minimumVisitSets:Math.min(2,e.sets),maximumSets:e.sets})));
        return {status:'productive_renewal_constraints_ready',common,visits};
    }catch(error){return fail(error?.message??'RENEWAL_INPUTS_INVALID');}
}

export async function deriveBrowserRenewalInputs(plan,catalog,blockId,{verifiedLegacyProductiveBounds=null}={}){
    try{
        const recipe=plan?.constructionRecipe,history=planWeekHistory(plan),exit=history.at(-1);
        if(!verifiedLegacyProductiveBounds&&recipe?.catalogFingerprint){
            catalog=plan?.customCatalogSnapshots?
                await resolveSavedCustomCatalogRevision(plan,catalog,recipe.catalogFingerprint,fingerprint):
                await resolveExactCatalogRevision(catalog,recipe.catalogFingerprint,fingerprint);
            if(!catalog)return fail(plan?.customCatalogSnapshots?'REVIEWED_CUSTOM_RENEWAL_CATALOG_REQUIRED':'REVIEWED_RENEWAL_CONSTRAINTS_REQUIRED');
        }else if(plan?.customCatalogSnapshots){
            catalog=planCustomCatalog(plan,catalog);
            if(!catalog||!validPlannedCustomRows(plan))return fail('REVIEWED_CUSTOM_RENEWAL_CATALOG_REQUIRED');
        }
        if(!plan.continuous||(!verifiedLegacyProductiveBounds&&(!recipe||recipe.schemaVersion!==1||
            !['automatic','explicit'].includes(recipe.kind)||!recipe.input||
            recipe.policyVersion!==plan.policyVersion||
            recipe.catalogFingerprint!==await fingerprint(catalog)||
            recipe.preferencesFingerprint!==await fingerprint(plan.preferences)||
            recipe.inputFingerprint!==await fingerprint(recipe.input))))
            return fail('REVIEWED_RENEWAL_CONSTRAINTS_REQUIRED');
        if(!exit||history.some(w=>w.status!=='completed')||!blockId||history.some(w=>w.blockId===blockId))
            return fail('TRAINING_BOUNDARY_NOT_COMPLETED');
        const peakExit=exit.phase==='peak'&&recipe?.kind==='automatic'&&recipe.input.phases.at(-1)?.id===exit.blockId&&plan.preferences?.phaseStrategy;
        const productive=peakExit?history.slice(0,history.findIndex(w=>w.blockId===exit.blockId)).findLast(w=>!['peak','recovery'].includes(w.phase)):
            exit.phase==='recovery'?history.at(-2):exit;
        if(!productive)return fail('PRE_PEAK_PRODUCTIVE_BASELINE_REQUIRED');
        const original=verifiedLegacyProductiveBounds?{status:'bounds_ready',bounds:verifiedLegacyProductiveBounds}:
            recipe.kind==='automatic'?withBuilderBounds(referenceAthleteBounds(recipe.input.athlete,{builder:recipe.input.visitBalance==='session_budget_v1'}),recipe.input,catalog,productive):{status:'bounds_ready',bounds:recipe.input.athleteDoseBounds};
        if(original.status!=='bounds_ready')return fail('PRODUCTIVE_DOSE_BOUNDS_REQUIRED');
        const derived=deriveProductiveRenewalConstraints(productive,catalog,original.bounds);
        if(derived.status!=='productive_renewal_constraints_ready')return derived;
        const {common,visits}=derived,{days,athleteDoseBounds:bounds}=common;
        // Carry only the explicitly reviewed future eligibility. Keep
        // historical canonical templates byte-compatible for older plans.
        const pairingDecision=history.findLast(w=>Object.hasOwn(w.futureIntentDecision?.draft?.proposed??{},'allowSupersets'));
        if(pairingDecision){
            const allowed=pairingDecision.futureIntentDecision.draft.proposed.allowSupersets;
            if(typeof allowed!=='boolean'||plan.preferences.allowSupersets!==allowed||recipe?.input?.allowSupersets!==allowed||
                (productive.constructionLimits?.swapPolicy?.allowSupersets===true)!==allowed)
                return fail('REVIEWED_SUPERSET_POLICY_CHANGED');
            if(allowed)common.allowSupersets=true;
        }
        // Most blocks renew a week at a time. A strength block's top sets get
        // heavier week by week, so the next one is a whole block again.
        const curved=productive.sessions.some(d=>d.exercises.some(e=>e.prescription.strengthScheme||e.prescription.straightCurve));
        const blockWeeks=curved?Math.min(6,Math.max(2,history.filter(w=>w.blockId===productive.blockId).length)):1;
        const template={kind:'explicit',preferences:clone(plan.preferences),input:{
            policyVersion:'explicit-phase-curves-v1',catalog:common.catalog,equipment:common.equipment,
            ...(plan.customCatalogSnapshots?.some(s=>s.schemaVersion===3)?{independentPlanningChoices:clone(recipe.input.independentPlanningChoices)}:{}),
            excludedExerciseIds:common.excludedExerciseIds,allowBodyweight:common.allowBodyweight,
            ...(common.allowSupersets===true?{allowSupersets:true}:{}),athleteDoseBounds:bounds,phases:[{id:blockId,phase:productive.phase,weeks:blockWeeks,days,visits,
                doseCurve:{entryPermille:1000,exitPermille:1000},minimumWorkingSets:0,maximumWorkingSets:3600,
                minimumPreviousSetRatioPermille:800,maximumPreviousSetRatioPermille:1000,
                recoveryBudgets:common.recoveryBudgets,muscleWindowBudgets:common.muscleWindowBudgets}]}};
        const templates={review_maintain_structure:template,review_volume_reduction:template,review_evidence_maintenance:template};
        const rotation=independentAuthoredRotationHistory(plan);
        if(recipe?.kind==='explicit'&&rotation?.atBoundary){
            const destination=recipe.input.phases[rotation.nextIndex];
            templates.review_next_phase={kind:'explicit',preferences:clone(plan.preferences),
                input:{...clone(recipe.input),catalog:common.catalog,phases:[{...clone(destination),id:blockId}]}};
            // Reduced peak is never a productive maintenance/recovery base.
            if(exit.phase==='peak')return {status:'renewal_inputs_ready',templates:{review_next_phase:templates.review_next_phase}};
        }else if(recipe?.kind==='explicit'&&plan.customCatalogSnapshots?.some(s=>s.schemaVersion===3)&&exit.phase==='peak')
            return fail('EXACT_INDEPENDENT_PEAK_BOUNDARY_REQUIRED');
        if(recipe?.kind==='automatic'&&same(recipe.input.days.map(d=>[d.id,d.intent??null]),days.map(d=>[d.id,d.intent??null]))){
            const sourcePhase=recipe.input.phases.find(p=>p.phase===productive.phase)??recipe.input.phases.at(-1);
            if(sourcePhase)templates.review_next_phase={kind:'automatic',preferences:clone(plan.preferences),input:{
                ...clone(recipe.input),catalog:common.catalog,equipment:common.equipment,
                excludedExerciseIds:common.excludedExerciseIds,allowBodyweight:common.allowBodyweight,
                days,phases:[{...clone(sourcePhase),id:blockId,recoveryBudgets:common.recoveryBudgets,
                    muscleWindowBudgets:common.muscleWindowBudgets}]}};
        }
        return {status:'renewal_inputs_ready',templates,
            recoveryConstraints:{...common,blockId},restorationConstraints:{...common,blockId,weeks:blockWeeks}};
    }catch(error){return fail(error?.message??'RENEWAL_INPUTS_INVALID');}
}

// Only widen the selected visit's provisional candidate capacity by one.
// The adaptation compiler still enforces the original audited dose, time,
// equipment and recovery budgets; no other row or bound is relaxed.
export function deriveVolumeExperimentTemplate(inputs,candidate){
    if(inputs?.status!=='renewal_inputs_ready'||!candidate||
        !Number.isSafeInteger(candidate.before)||candidate.before<2||candidate.before>6||
        ![candidate.before-1,candidate.before+1].includes(candidate.after)||candidate.after<2||candidate.after>6)
        return fail('VOLUME_EXPERIMENT_CANDIDATE_REQUIRED');
    const template=clone(inputs.templates.review_maintain_structure);
    const visits=template.input.phases[0].visits;
    const selected=visits.find(v=>v.id===candidate.slotId&&v.dayId===candidate.dayId&&v.exerciseId===candidate.exerciseId);
    if(!selected||selected.role!=='hypertrophy_isolation'||selected.requiredSets!==candidate.before||
        selected.maximumSets!==candidate.before)return fail('VOLUME_EXPERIMENT_TEMPLATE_MISMATCH');
    selected.maximumSets=Math.max(candidate.before,candidate.after);
    return {status:'volume_experiment_template_ready',template};
}
