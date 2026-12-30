import {catalogExerciseEligible,executablePredecessor,NOT_OFFERED} from './catalog-contract.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewPerformanceReceipts} from './performance-records.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {exerciseFeedbackIndex,summarizeExerciseFeedback} from './exercise-feedback.mjs';
import {deferredStockCompatible,resolveLoadInventory} from './load-inventory.mjs';
import {visitPrescription,reviewedAccessoryRest} from './prescription-policy.mjs';
import {muscleRegion} from './curl-bias.mjs';
import {selectProgressionMethod} from './progression-selection.mjs';
import {compileRepFlex,validRepFlex} from './rep-flex.mjs';

const fail=(reason,detail=null)=>({status:'swap_review_unresolved',reason,detail,mayAutoApply:false});
const key=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const order=(a,b)=>a<b?-1:a>b?1:0;
const REP_SLACK=2;
const identityFields=['exerciseId','gymId','equipmentInstanceId','attachmentId'];
// Only a choice recorded by the exact swap transaction can be replaced
// through renewed consent. Arbitrary/manual protected slots stay locked.
// A catalog lift whose sets, reps or effort were set by hand keeps them
// through a swap, so it can be replaced the same way.
export const ownTargets=e=>e?.userOwned===true&&!e.protected&&!e.exerciseId.startsWith('custom:')&&
    e.reviewedPrescription?.policyVersion==='reviewed-program-prescription-v1'&&e.reviewedPrescription.progression==='engine'&&
    e.prescription.owner!=='manual'&&!Object.values(e.prescription.ownership??{}).includes('user')&&
    (e.prescription.progressionSelection?.source!=='manual'||e.reviewedPrescription.method===e.prescription.progressionMethod);
export function canReplaceRecordedSwap(e,w,expectedExerciseId){
    return typeof expectedExerciseId==='string'&&e?.exerciseId===expectedExerciseId&&
        w?.protectedSlotIds?.includes(e.slotId)&&(ownTargets(e)||
        w.exerciseSwapSelections?.some(x=>x.slotId===e.slotId&&x.exerciseId===expectedExerciseId&&
            x.policyVersion==='exercise-swap-selection-v1')===true);
}
// Haiden, Dec 29: Pull-Up should offer Lat Pulldown. A loaded lift may take a
// bodyweight lift's place, since its load can be set to the slot's effort; it
// then progresses as its own kind does (load, not the rep ladder), chosen as
// the generator chooses it. A bodyweight lift doesn't take a loaded lift's
// place: bodyweight alone can't be set to the slot's effort.
export const takesLoading=(from,to)=>from?.flags?.bodyweight===true&&to?.flags?.bodyweight===false;
export function swapLoading(row,to,phase,blockWeeks){
    const p=row?.prescription;
    if(!p||p.loadingMode!=='bodyweight'||p.progressionMethod!=='ladder'||p.progressionSelection?.source!=='auto'||
        !['hypertrophy_compound','hypertrophy_isolation'].includes(p.role)||p.percentageProtocol||p.advancedTechnique||
        p.strengthScheme||p.straightCurve||!['novice','intermediate','advanced'].includes(p.effortContext?.experience))return null;
    const quickLoadChanges=!to.flags.barbell&&[...to.equipment,...(to.equipmentAlternatives??[]).flat()].some(e=>
        ['dumbbell','machine','cable','smith','leg_press'].includes(e));
    const selection=selectProgressionMethod({exercise:to,role:p.role,phase,experience:p.effortContext.experience,
        loadingMode:'external_load',quickLoadChanges,requestedMethod:'auto',reps:p.reps,blockWeeks});
    if(selection.status!=='method_selected')return null;
    // Load steps that are too big may bridge with reps, as the generator
    // allows, where the slot's reps sit inside the new lift's range.
    const repFlex=compileRepFlex(to,p.role,phase,p.reps);
    return {loadingMode:'external_load',progressionMethod:selection.method,progressionSelection:selection,
        ...(repFlex&&p.rir>=1&&validRepFlex({reps:p.reps,repFlex})?{repFlex}:{})};
}
// The row's prescription once the swap is made: unchanged, or with the new
// lift's loading and progression (swapLoading).
export function withLoading(prescription,loading){
    if(!loading)return prescription;
    const p={...structuredClone(prescription),...structuredClone(loading)};
    if(!loading.repFlex)delete p.repFlex;
    return p;
}
// Whether a swap of this lift has to say that it replaces a held one.
export const swapHeld=(e,w)=>!!e&&(e.userOwned===true||w?.protectedSlotIds?.includes(e.slotId)===true);
const protectedSlot=(e,w,s,replaceRecorded)=>e.protected||(e.userOwned&&!(replaceRecorded&&ownTargets(e)))||
    (w.protectedSlotIds?.includes(e.slotId)&&!replaceRecorded)||
    e.prescription.owner==='manual'||e.prescription.progressionSelection?.source==='manual'&&!(replaceRecorded&&ownTargets(e))||
    Object.values(e.prescription.ownership??{}).includes('user')||e.prescription.advancedTechnique&&e.prescription.techniqueContext?.source!=='automatic'||
    e.prescription.strengthScheme||e.prescription.straightCurve||e.prescription.percentageProtocol||
    (s.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId));
// A Builder amplifier (techniqueContext.source 'automatic') doesn't hold its
// lift: the swap keeps the amplifier on the new one (Haiden, Dec 30: a curl,
// fly, shrug or overhead extension with a drop set in weeks 7-10 read "Not
// here" for every lift offered).
// Whether reviewExerciseAlternatives takes this lift at all: an accessory that
// nothing holds in place (a lift swapped or set by hand in the editor counts).
export const swappableLift=(e,w,s)=>!!e&&['hypertrophy_isolation','hypertrophy_compound'].includes(e.prescription?.role)&&
    !protectedSlot(e,w,s,canReplaceRecordedSwap(e,w,e.exerciseId));
const sameScope=(a,b)=>identityFields.every(k=>a[k]===b[k]);
const score=e=>Math.round(10*e.suitability.hypertrophy+4*e.stability+2*e.loadability-
    3*e.fatigue.systemic-2*e.setupCost);
// How close a candidate is to the lift it replaces, for the order a lifter
// sees (Haiden, Dec 28: a cross-body hammer curl listed brachialis curls last
// and Hammer Curl fell off the list). The same region of the muscle (a
// brachialis curl for a brachialis curl) counts most, then the same grip or
// pattern, the same primary muscles, then shared equipment. Catalog quality
// only breaks ties within a tier.
const region=muscleRegion;
const primaries=e=>Object.entries(e.muscles??{}).filter(([,m])=>m.role==='primary').map(([k])=>k).sort().join(',');
// The words that name the movement, not the gear or the stance it's done in.
const GEAR_WORDS=new Set(['dumbbell','db','barbell','bb','cable','machine','band','bands','kettlebell','kb','ez','bar','smith','single','arm','one',
    'two','leg','seated','standing','incline','decline','flat','lying','prone','supported','chest','the','with','and','grip','high','low','to']);
const words=e=>new Set(String(e.name??e.id).toLowerCase().replace(/\brdl\b/g,'romanian deadlift').split(/[^a-z]+/).filter(w=>w.length>2&&!GEAR_WORDS.has(w)));
export function closeness(source,ex){
    const r=region(source),a=words(source),shared=[...words(ex)].filter(w=>a.has(w)).length;
    return (r&&region(ex)===r?8:0)+(source.legacyPattern&&ex.legacyPattern===source.legacyPattern?4:0)+
        (primaries(ex)===primaries(source)?2:0)+Math.min(2,shared)+((ex.equipment??[]).some(x=>(source.equipment??[]).includes(x))?1:0);
}

// This is a read-only ranking, not an automatic replacement or a claim
// of measured hypertrophy. Catalog priors, actual performance, and
// discomfort are separate. Exact equipment evidence is optional;
// absence of evidence does not count as a bad outcome.
export function reviewExerciseAlternatives({workspace,planId,weekId,dayId,slotId,catalog,
    equipment,allowBodyweight,excludedExerciseIds=[],bindings=[],asOf,replaceRecordedExerciseId,prescriptionMode,reviewedRestSeconds,openDayOfIssuedWeek=false}={}){
    const plan=workspace?.plans?.find(p=>p.id===planId);
    if((prescriptionMode!==undefined&&prescriptionMode!=='review_catalog_prescription')||
        (reviewedRestSeconds!==undefined&&(prescriptionMode!=='review_catalog_prescription'||!int(reviewedRestSeconds,1,300))))return fail('INVALID_SWAP_PRESCRIPTION_MODE');
    if(!plan||!Array.isArray(catalog)||!int(catalog.length,1,5000)||
        catalog.some(e=>!key(e?.id)||!e.muscles)||new Set(catalog.map(e=>e.id)).size!==catalog.length||
        !Array.isArray(equipment)||equipment.some(x=>!key(x))||typeof allowBodyweight!=='boolean'||
        !Array.isArray(excludedExerciseIds)||excludedExerciseIds.some(x=>!key(x))||
        !Array.isArray(bindings)||bindings.length>5000||new Set(bindings.map(b=>b?.exerciseId)).size!==bindings.length||
        bindings.some(b=>!identityFields.every(k=>key(b?.[k]))||!['lb','kg'].includes(b.unit))||
        !int(asOf,1,Number.MAX_SAFE_INTEGER))return fail('INVALID_ALTERNATIVE_REQUEST');
    const week=planWeekHistory(plan).find(w=>w.id===weekId),session=week?.sessions.find(s=>s.dayId===dayId),
        row=session?.exercises.find(e=>e.slotId===slotId);
    // openDayOfIssuedWeek: a day not yet started in a week under way, for a
    // one-workout swap there (week-swaps.mjs); the week itself never changes.
    const open=openDayOfIssuedWeek===true&&week?.status==='issued'&&plan.calendar?.entries?.find(e=>e.weekId===weekId&&e.dayId===dayId)?.status==='planned';
    if(!row||week.status!=='planned'&&!open||!['hypertrophy_isolation','hypertrophy_compound'].includes(row.prescription?.role)||
        protectedSlot(row,week,session,canReplaceRecordedSwap(row,week,replaceRecordedExerciseId)))return fail('UNPROTECTED_PLANNED_HYPERTROPHY_SLOT_REQUIRED');
    const source=catalog.find(e=>e.id===row.exerciseId);
    if(!source||!key(source.movementFamily))return fail('SOURCE_CATALOG_REQUIRED');
    const targets=[...new Set([...Object.keys(source.muscles).flatMap(m=>['direct.'+m,'fractional.'+m]),
        ...(source.muscles.back?['direct.lats','direct.upper_back']:[])])];
    const worked=new Set(Object.entries(source.muscles).filter(([,m])=>m.role==='primary').flatMap(([m])=>m==='back'?['back','lats','upper_back']:[m]));
    const credits=ex=>executablePredecessor({sessions:[{dayId,exercises:[{slotId,exerciseId:ex.id,sets:row.sets}]}]},catalog,targets);
    const baseline=credits(source);
    if(baseline.status!=='predecessor_ready')return fail('SOURCE_DOSE_UNRESOLVED');
    const excluded=new Set(excludedExerciseIds),stock=new Set(equipment),byBinding=new Map(bindings.map(b=>[b.exerciseId,b]));
    const existing=new Set(session.exercises.filter(e=>e.slotId!==slotId).map(e=>e.exerciseId));
    const candidates=[],rejected=[];
    const adapt=prescriptionMode==='review_catalog_prescription';
    const blockWeeks=planWeekHistory(plan).filter(w=>w.blockId===week.blockId).length;
    for(const ex of catalog){
        if(ex.id===source.id||ex.movementFamily!==source.movementFamily||NOT_OFFERED.has(ex.id))continue;
        let reason=null,adaptation=null,loading=null;
        if(!catalogExerciseEligible(ex,stock,allowBodyweight,excluded))reason='EQUIPMENT_OR_EXCLUSION';
        else if(existing.has(ex.id))reason='DUPLICATE_SESSION_MOVEMENT';
        // A loaded lift may stand in for a bodyweight one (swapLoading), never
        // the reverse, and an isolation slot
        // never takes a compound lift (its rest and recovery are an isolation's).
        // A compound slot may take an isolation of the same movement (an
        // adductor machine for a wide-stance squat), on the compound's longer
        // rest. A barbell or one-arm version of the same movement is a fair
        // swap: the week's audit still holds the barbell cap and time.
        else if(ex.flags.compound&&!source.flags?.compound||ex.flags.bodyweight&&!source.flags?.bodyweight)reason='EXECUTION_TYPE_CHANGE';
        else if(takesLoading(source,ex)&&!(loading=swapLoading(row,ex,week.phase,blockWeeks)))reason='LOADING_CHANGE_UNAVAILABLE';
        // A lift's practical reps are a range, not a wall: two reps either side
        // of the prescription still fits (a seated calf raise for 10-15).
        else if(!adapt&&(!Array.isArray(ex.practicalReps)||ex.practicalReps[0]>row.prescription.reps[0]+REP_SLACK||
            ex.practicalReps[1]<row.prescription.reps[1]-REP_SLACK))reason='REP_RANGE_INCOMPATIBLE';
        else if(![ex.suitability?.hypertrophy,ex.stability,ex.loadability,ex.fatigue?.systemic,ex.setupCost].every(Number.isFinite))
            reason='CATALOG_METADATA_REQUIRED';
        if(!reason&&adapt){
            const original=row.prescription,base=visitPrescription(ex,original.role,week.phase,week.weekInBlock,blockWeeks,original.effortContext);
            const rest=reviewedRestSeconds??original.restSeconds;
            const next=base&&rest>=original.restSeconds?reviewedAccessoryRest(base,rest):null;
            if(!next||!['double','dynamic','linear','ladder'].includes(original.progressionMethod)||
                next.rir!==original.rir||
                !int(row.activeSeconds,1,600)||!int(row.setupSeconds,0,7200))reason='REVIEWED_PRESCRIPTION_UNAVAILABLE';
            else{
                const prescription=withLoading({...structuredClone(original),reps:next.reps,repSource:next.repSource,restSeconds:next.restSeconds},loading);
                delete prescription.restAdjustment;if(next.restAdjustment)prescription.restAdjustment=next.restAdjustment;
                delete prescription.repFlex;if(next.repFlex)prescription.repFlex=next.repFlex;
                // Keep the existing time allowance; reserve at least a
                // proportional increase for a longer upper rep bound.
                // This is a planning estimate, not measured execution time.
                const activeSeconds=Math.max(row.activeSeconds,Math.ceil(row.activeSeconds*next.reps[1]/original.reps[1]));
                if(activeSeconds>600)reason='REVIEWED_TIMING_UNAVAILABLE';
                else adaptation={prescription,minimumActiveSeconds:activeSeconds,minimumSetupSeconds:row.setupSeconds,
                    timingBasis:'conservative_existing_allowance_scaled_by_upper_reps'};
            }
        }
        // The muscles the lift is for (its primary ones) keep their dose; a
        // secondary or minor credit (lower back on a cable RDL) may change, and
        // the week's audit still holds every muscle's weekly floor.
        const dose=reason?null:credits(ex);
        if(!reason&&(dose.status!=='predecessor_ready'||baseline.predecessor.ledger.some((t,i)=>
            worked.has(t.id.slice(t.id.indexOf('.')+1))&&dose.predecessor.ledger[i].actual<t.actual)))reason='DOSE_LOSS';
        if(reason){rejected.push({exerciseId:ex.id,reason});continue;}
        candidates.push({exerciseId:ex.id,catalogScore:score(ex),closeness:closeness(source,ex),preservedWorkingSets:row.sets,
            dose:dose.predecessor.ledger,history:{status:'no_exact_equipment_evidence',exposures:0},
            loadTransfer:'REVIEW_SEPARATELY',requiresConstructionAudit:true,...(adaptation?{adaptation}: {}),...(loading?{loading}:{})});
    }
    // Only replay relevant, recent exact-equipment history; do not use
    // another machine's numbers or a catalog score as training evidence.
    const snapshots=workspace.finishedWorkouts??[];
    if(!Array.isArray(snapshots)||snapshots.length>20000||
        snapshots.some(s=>!key(s?.workoutId)||!int(s.finishedAt,1,asOf))||
        new Set(snapshots.map(s=>s.workoutId)).size!==snapshots.length)return fail('INVALID_LOCAL_HISTORY');
    const relevantIds=new Set(candidates.map(c=>c.exerciseId).filter(id=>byBinding.has(id)));
    const recent=snapshots.filter(s=>asOf-s.finishedAt<=90*86400000&&
        s.issuance?.exercises?.some(e=>relevantIds.has(e.identity?.exerciseId)&&
            sameScope(e.identity,byBinding.get(e.identity.exerciseId))&&e.unit===byBinding.get(e.identity.exerciseId).unit))
        .sort((a,b)=>b.finishedAt-a.finishedAt||order(a.workoutId,b.workoutId)).slice(0,120);
    const receipts=[];
    for(const snapshot of recent){
        const replay=restoreWorkout(snapshot);
        if(replay.status!=='session_ready'||replay.state.status!=='finished'||replay.state.finishedAt!==snapshot.finishedAt)
            return fail('RELEVANT_HISTORY_REPLAY_REQUIRED',snapshot.workoutId);
        receipts.push(...workoutReceipts(replay.state).receipts.filter(r=>relevantIds.has(r.identity.exerciseId)&&
            sameScope(r.identity,byBinding.get(r.identity.exerciseId))&&r.unit===byBinding.get(r.identity.exerciseId).unit));
    }
    const feedback=exerciseFeedbackIndex(workspace.exerciseFeedbackEvents??[]);
    if(feedback.status!=='feedback_index_ready')return fail('EXERCISE_FEEDBACK_HISTORY_UNRESOLVED',feedback.reason);
    for(const c of candidates){
        const matches=receipts.filter(r=>r.identity.exerciseId===c.exerciseId).slice(0,12);
        c.reportedFeedback=summarizeExerciseFeedback(feedback,matches,asOf);
        if(!matches.length)continue;
        const discomfort=matches.filter(r=>r.sets.some(s=>s.pain===true)).length;
        const performance=reviewPerformanceReceipts(matches);
        if(performance.status!=='performance_review')return fail('ALTERNATIVE_PERFORMANCE_UNRESOLVED',c.exerciseId);
        const latest=matches[0],plateau=Object.values(performance.plateaus).find(p=>p.receiptId===latest.receiptId);
        c.history={status:discomfort||c.reportedFeedback.discomfort.limiting?'discomfort_review':plateau?.status??'insufficient_comparable_history',
            exposures:matches.length,discomfortExposures:discomfort,latestReceiptId:latest.receiptId,
            gains:plateau?.gains??[]};
    }
    // Discomfort is a review flag, not diagnosis. Among unflagged
    // candidates prefer observed progress, then catalog suitability.
    const rank=c=>c.history.status==='discomfort_review'||c.reportedFeedback.preference.avoid>0?0:
        ['progressing','recent_progress'].includes(c.history.status)?2:1;
    const preference=c=>c.reportedFeedback.preference.prefer>=2&&c.reportedFeedback.preference.avoid===0?1:0;
    candidates.sort((a,b)=>rank(b)-rank(a)||preference(b)-preference(a)||b.closeness-a.closeness||b.catalogScore-a.catalogScore||order(a.exerciseId,b.exerciseId));
    return {status:'swap_review_ready',policyVersion:'exercise-alternatives-v1',
        workspaceRevision:workspace.revision,planId,planRevision:plan.revision,weekId,dayId,slotId,
        sourceExerciseId:source.id,candidates,rejected,historyScope:'exact_equipment_recent_replay',
        measuredMuscleGrowth:false,mayAutoApply:false};
}

// Exercise-library browsing is not a planned-slot replacement review.
// Preserve the source catalog dose and execution type per working set;
// actual construction, rep prescription, history and load still require
// their ordinary explicit review before any program change.
export function discoverCatalogAlternatives({catalog,exerciseId,gym=null,excludedExerciseIds=[],allowBodyweight=true}={}){
    const unavailable=reason=>({status:'catalog_alternatives_unavailable',reason,candidates:[],mayAutoApply:false});
    if(!Array.isArray(catalog)||catalog.some(e=>!key(e?.id)||!e.muscles)||new Set(catalog.map(e=>e.id)).size!==catalog.length||
        !Array.isArray(excludedExerciseIds)||excludedExerciseIds.some(x=>!key(x))||typeof allowBodyweight!=='boolean')return unavailable('EXACT_CATALOG_REQUIRED');
    const validReps=r=>Array.isArray(r)&&r.length===2&&r.every(n=>int(n,1,100))&&r[0]<=r[1];
    const source=catalog.find(e=>e.id===exerciseId),excluded=new Set(excludedExerciseIds);
    if(!source||!key(source.movementFamily)||!source.flags||!validReps(source.practicalReps))return unavailable('SOURCE_CATALOG_REQUIRED');
    // Portable callers must not infer availability from ambiguous or damaged
    // serialized registry fragments. Full workspace authority is still
    // checked by the caller and by the separate slot/stock review.
    const uniqueKeys=(items,field)=>Array.isArray(items)&&items.every(x=>key(x?.[field]))&&new Set(items.map(x=>x[field])).size===items.length;
    if(gym!==null&&(!gym||gym.active!==true||!key(gym.id)||!Array.isArray(gym.equipment)||!gym.equipment.every(key)||
        !uniqueKeys(gym.movements,'exerciseId')||!uniqueKeys(gym.stocks,'id')||
        gym.movements.some(m=>!uniqueKeys(m.variants,'id'))))return unavailable('ACTIVE_GYM_REQUIRED');
    const targets=[...new Set(Object.keys(source.muscles).flatMap(m=>['direct.'+m,'fractional.'+m]).concat(source.muscles.back?['direct.lats','direct.upper_back']:[]))];
    const dose=ex=>executablePredecessor({sessions:[{dayId:'discovery',exercises:[{slotId:'discovery',exerciseId:ex.id,sets:1}]}]},catalog,targets);
    const baseline=dose(source);
    if(baseline.status!=='predecessor_ready'||!targets.length||!baseline.predecessor.ledger.some(x=>x.id.startsWith('direct.')&&x.actual>0))return unavailable('SOURCE_DOSE_UNRESOLVED');
    const candidates=[];
    for(const ex of catalog){
        if(ex.id===source.id||excluded.has(ex.id)||NOT_OFFERED.has(ex.id)||ex.movementFamily!==source.movementFamily||!ex.flags||
            ['compound','barbell','bodyweight','unilateral'].some(k=>Boolean(ex.flags[k])!==Boolean(source.flags[k]))||
            (!allowBodyweight&&(ex.flags.bodyweight||ex.equipment?.includes('bodyweight')))||
            !validReps(ex.practicalReps))continue;
        const reps=[Math.max(source.practicalReps[0],ex.practicalReps[0]),Math.min(source.practicalReps[1],ex.practicalReps[1])];
        if(reps[0]>reps[1])continue;
        let setup=null;
        if(gym){
            if(!catalogExerciseEligible(ex,new Set(gym.equipment),allowBodyweight,excluded))continue;
            const movement=gym.movements.find(m=>m.exerciseId===ex.id),variant=movement?.variants?.find(x=>x.active&&x.id===movement.defaultId);
            const stock=gym.stocks.find(s=>s.id===variant?.stockId);
            if(!variant||variant.active!==true||!stock||!key(variant.defaultAttachmentId)||!Array.isArray(variant.attachments)||
                !variant.attachments.includes(variant.defaultAttachmentId))continue;
            // A valid deferred setup can have an unknown unit. It is never
            // numeric stock. A limit-only record is not a physical inventory.
            const deferred=deferredStockCompatible(stock,[]);
            if(!deferred&&resolveLoadInventory(stock.inventory).status!=='inventory_ready')continue;
            setup={gymId:gym.id,equipmentInstanceId:variant.id,attachmentId:variant.defaultAttachmentId,unit:stock.inventory.unit,
                requiresLoadConfirmation:deferred};
        }
        const next=dose(ex);
        if(next.status!=='predecessor_ready'||baseline.predecessor.ledger.some((x,i)=>next.predecessor.ledger[i].actual<x.actual))continue;
        const preserved=baseline.predecessor.ledger.every((x,i)=>next.predecessor.ledger[i].actual===x.actual);
        candidates.push({exerciseId:ex.id,setup,repOverlap:reps,sourceTargetLedger:baseline.predecessor.ledger,
            candidateTargetLedger:next.predecessor.ledger,exactSourceTargetDose:preserved,
            requiresSlotReview:true,loadTransfer:'REVIEW_SEPARATELY'});
    }
    candidates.sort((a,b)=>Number(b.exactSourceTargetDose)-Number(a.exactSourceTargetDose)||
        Number(!!a.setup?.requiresLoadConfirmation)-Number(!!b.setup?.requiresLoadConfirmation)||
        (b.repOverlap[1]-b.repOverlap[0])-(a.repOverlap[1]-a.repOverlap[0])||order(a.exerciseId,b.exerciseId));
    return {status:'catalog_alternatives_ready',scope:gym?'registered_default_gym':'catalog_only_setup_unverified',
        candidates,mayAutoApply:false,requiresSlotReview:true,measuredMuscleGrowth:false};
}
