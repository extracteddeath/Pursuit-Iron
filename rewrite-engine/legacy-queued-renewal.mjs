import {builderDays} from './browser-builder-choices.mjs';
import {reviewCoachPhaseStrategy} from './coach-phase.mjs';
import {planAutomaticCycle} from './automatic-intent.mjs';
import {fingerprint} from './plan-operations.mjs';
import {validContinuous} from './continuous-policy.mjs';
const fail=(reason,detail=null)=>({status:'queued_renewal_unresolved',reason,detail,mayApply:false});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0;
const clone=structuredClone;
// Explicit choices resolve differences in the two engines. The old
// adapter remains the authority for the queued settings, physical stock,
// bans, requested frequencies and muscle priorities. This review creates
// no new plan, completed boundary, permission or receipt.
export async function reviewQueuedRenewalIntent({source,choices,catalog,sourceQueueFingerprint,configuration}={}){
    try{
        const settings=source?.settings,r=source?.request;
        if(!settings||!r||await fingerprint(settings)!==sourceQueueFingerprint||!validContinuous(configuration)||
            configuration.preset!=='auto_coach'||!Array.isArray(catalog)||!choices||
            !['minimalist','balanced','high_volume'].includes(choices.volumeApproach)||
            !['straight_curve','top_backoff'].includes(choices.strengthStyle)||typeof choices.allowTricepsOnLower!=='boolean'||
            !Array.isArray(choices.anchors)||!Array.isArray(choices.phases))
            return fail('EXACT_QUEUED_RENEWAL_CHOICES_REQUIRED');
        if(settings.split!=='auto'&&choices.split!==settings.split)return fail('QUEUED_FIXED_SPLIT_MISMATCH');
        const topology=builderDays(choices.split,settings.days);
        if(!topology.length||r.schedule.days.length!==topology.length)return fail('QUEUED_SPLIT_FREQUENCY_REVIEW_REQUIRED');
        const goal={both:'powerbuilding',strength:'strength',hypertrophy:'hypertrophy'}[settings.goal];
        const phase=reviewCoachPhaseStrategy(goal,choices.phases);
        if(phase.status!=='phase_strategy_ready'||choices.phases.some(p=>p.phase==='peak'&&p.weeks<2))
            return fail('QUEUED_PHASE_LENGTH_REVIEW_REQUIRED',phase);
        // The archived old request may contain independently configured
        // day constraints. Transfer each ordered day without broadening it.
        const days=topology.map((d,i)=>{
            const old=r.schedule.days[i];
            return {...d,maximumSeconds:old.maxMinutes*60,overheadSeconds:420,maxVisits:12,
                maxBarbellVisits:old.maxBarbellMovements??r.restrictions.maxBarbellMovementsPerDay,
                ...(old.equipmentOverride?{equipmentOverride:clone(old.equipmentOverride)}:{})};
        });
        const excluded=[...new Set(r.preferences.avoidedExercises??[])].sort(),defs=new Map(catalog.map(e=>[e.id,e]));
        const selected=Object.entries(r.goal.liftPriorities??{}).filter(([,v])=>v!=='maintenance');
        const anchors=[];
        for(const a of choices.anchors){
            if(!a||!key(a.lift)||!selected.some(([id])=>id===a.lift)||!days.some(d=>d.id===a.dayId)||
                !key(a.exerciseId)||excluded.includes(a.exerciseId)||!(defs.get(a.exerciseId)?.liftSpecificity?.[a.lift]>.45)||
                !['primary_strength','secondary_strength'].includes(a.role)||!int(a.sets,1,8))return fail('QUEUED_STRENGTH_ANCHOR_MISMATCH',{
                    anchor:a,selected,available:defs.has(a?.exerciseId),excluded:excluded.includes(a?.exerciseId),specificity:defs.get(a?.exerciseId)?.liftSpecificity??null});
            anchors.push({lift:a.lift,dayId:a.dayId,exerciseId:a.exerciseId,sets:a.sets,role:a.role});
        }
        if(new Set(anchors.map(a=>a.dayId+':'+a.exerciseId)).size!==anchors.length)return fail('QUEUED_DUPLICATE_ANCHOR');
        for(const [lift] of selected){
            const exposures=anchors.filter(a=>a.lift===lift),frequency=r.goal.liftFrequency?.[lift],variant=r.preferences.preferredStrengthVariants?.[lift];
            if(!exposures.length||new Set(exposures.map(a=>a.dayId)).size!==exposures.length||
                frequency!==undefined&&exposures.length!==frequency||!exposures.some(a=>a.role==='primary_strength')||
                variant&&!exposures.some(a=>a.exerciseId===variant))
                return fail('QUEUED_STRENGTH_FREQUENCY_OR_VARIANT_MISMATCH',{lift,frequency,variant});
        }
        if(goal!=='hypertrophy'&&!anchors.some(a=>a.role==='primary_strength'))return fail('QUEUED_STRENGTH_SELECTION_REQUIRED');
        if(!['auto','double','dynamic','linear','ladder'].includes(r.preferences.progressionStyle??'auto'))
            return fail('QUEUED_ADVANCED_METHOD_REVIEW_REQUIRED');
        const input={catalog,athlete:{experience:r.athlete.experience,volumeApproach:choices.volumeApproach,
            musclePriorities:clone(r.goal.musclePriorities)},split:choices.split,days,equipment:clone(r.equipment.available),
            allowBodyweight:r.equipment.bodyweight==='allow',allowTricepsOnLower:choices.allowTricepsOnLower,
            allowSupersets:r.restrictions.allowSupersets,excludedExerciseIds:excluded,
            progressionMethod:r.preferences.progressionStyle??'auto',strengthExposureMode:'auto',strengthStyle:choices.strengthStyle,
            phases:choices.phases.map((p,i)=>({id:'queued-block-'+(i+1),phase:p.phase,weeks:p.weeks,
                maximumAccessorySets:choices.volumeApproach==='high_volume'?5:4,
                anchors:anchors.map(({lift,...a})=>({...a,sets:p.phase==='peak'?Math.min(a.sets,2):a.sets}))}))};
        const constructed=planAutomaticCycle(input,{allowConstrainedReview:false});
        if(constructed.status!=='cycle_constructed_for_review')return fail('QUEUED_RENEWAL_CONSTRUCTION_UNRESOLVED',constructed);
        const {catalog:unused,...recipeInput}=input;
        // No implicit boundary, recipe installation or acceptance. This is
        // a prospective exact reviewed new-round plan, not present training.
        return {status:'queued_renewal_review',schemaVersion:1,sourceQueueFingerprint,sourceRequestFingerprint:await fingerprint(r),
            catalogFingerprint:await fingerprint(catalog),sourceSchedule:clone(r.schedule),sourceStrengthSelection:clone(r.goal.liftPriorities),
            sourceFrequencies:clone(r.goal.liftFrequency),sourceVariants:clone(r.preferences.preferredStrengthVariants??{}),
            sourceAdaptTrainingSplit:settings.adaptTrainingSplit,choices:clone(choices),goal,phaseStrategy:phase.phaseStrategy,
            configuration:clone(configuration),construction:{kind:'automatic',input:recipeInput},preview:constructed.proposal,
            effectiveBoundary:'next_round_only',completedBoundaryVerified:false,mayApply:false};
    }catch(error){return fail(error?.message??'QUEUED_RENEWAL_TRANSLATION_FAILED');}
}
