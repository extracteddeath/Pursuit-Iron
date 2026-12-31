import {planLiftEdit} from './plan-lift-edits.mjs';
import {withEdit,sourceOf,replay,hasDocument,same as sameFields} from './plan-document.mjs';
import {nameTaken} from './program-names.mjs';
import {changeableMainLift,mainLiftVersions} from './main-lift-versions.mjs';
import {validFutureExerciseIntents,mapFutureExerciseIntents,auditFutureExerciseIntent} from './future-exercise-intent.mjs';
import {reviewGymBinding} from './gym-registry.mjs';
import {independentExerciseFitsGym} from './independent-exercise-definition.mjs';
import {resolveExactCatalogRevision} from './catalog-revision.mjs';
import {liveCustomExerciseSnapshots,planCustomCatalog,resolveSavedCustomCatalogRevision,reviewPlannedCustomCatalog,validPlannedCustomRows,isPersonalSelection,reviewedPersonalRecoveryRow,reviewedPersonalStrengthRow,continuousPersonalRestScope,continuousPersonalRestSelection,continuousPersonalMethodReviewWeek,independentMaintenanceScope,independentGuidedPermissions,independentAuthoredRotationHistory} from './custom-exercise-catalog.mjs';
import {compileArchivedRestart} from './archived-restart.mjs';
import {compileSharedProgramImport,compileSharedCycleImport} from './program-sharing.mjs';
import {validAmplifierHistory} from './amplifier-history.mjs';
import {deriveRecoveryConstruction} from './recovery-construction.mjs';
import {review531WaveAppend} from './531-wave-append.mjs';
import {validAccessoryRecoveryWeek} from './accessory-recovery.mjs';
import {reviewPercentageRecalibration} from './percentage-recalibration.mjs';
import {reviewTrainingMax,validTrainingMaxRegistry,reviewInitialPercentageEquipmentRebind,reviewStaleInitialTrainingMaxReplacement} from './training-max.mjs';
import {configurePeakEvent,validPeakEvent,reviewPeakEvent} from './peak-event.mjs';
import {validateCalendar,initializeCalendar,changeCalendar,extendCalendar,reconcileCalendarWeeks} from './training-calendar.mjs';
import {planWeekHistory,validatePlanHistory,appendContinuousWeeks,ACTIVE_WEEK_LIMIT} from './continuous-history.mjs';
import {compileCoachPhase,auditCoachPhase,reviewCoachPhaseStrategy,selectCoachPhase} from './coach-phase.mjs';
import {compileCoachAdaptation} from './coach-adaptation.mjs';
import {reviewExerciseEffectiveness,auditAmplifierCarryover,reviewAmplifierSuspension,reviewAmplifierRestoration,openAmplifierSuspensions,reviewRecoveryAmplifierSuspensions} from './exercise-effectiveness.mjs';
import {reviewVolumeExperiment,reviewVolumeExperimentReversal,reviewVolumeExperimentDecision} from './observed-volume.mjs';
import {reviewExerciseAlternatives,canReplaceRecordedSwap,ownTargets,swapHeld,withLoading} from './exercise-alternatives.mjs';
import {validContinuous,reviewLegacyContinuous,reviewContinuousTransition,validTemporaryRecoveryRoster} from './continuous-policy.mjs';
import {planCycle} from './phase-policy.mjs';
import {planAutomaticCycle,planAhead,compileAutomaticIntent} from './automatic-intent.mjs';
import {authoredTechnique} from './constructive-retention.mjs';
import {visitPrescription,roleRestSeconds,realizePrescriptionRows,reviewedAccessoryRest,validReviewedRest,validReviewedPersonalMethodRest,reviewedProgramPrescription,personalExerciseOrderEditable,heldBySwapOnly,personalAuthoredRestEditable,personalMethodSwitchBounds} from './prescription-policy.mjs';
import {executablePredecessor,catalogWeekContract,catalogExerciseEligible,catalogDirectCredit} from './catalog-contract.mjs';
import {auditConstructedWeek} from './construct-week.mjs';
import {validOwnLifts,reviewOwnLiftEdit,carriedOwnLifts,ownLiftCatalog,ownLiftDayLength} from './own-lifts.mjs';
import {validWeekSwaps,weekSwapDayOpen,todaySwapDayOpen,sessionWithWeekSwap,weekSwapFor,weekSwapRow,liveWeekSwaps,validWeekEdits,sessionWithWeekEdits,weekSessionsWithEdits} from './week-swaps.mjs';
import {reviewSupersetOpportunities,samePairIntentAfterDoseChange,normalizePairs,validateCatalogPairs} from './pair-policy.mjs';
import {isSharedEntry,canonicalEntry,sharedFingerprint} from './history-sharing.mjs';
import {breathe} from './page-breath.mjs';

// Review/apply boundary, independent of UI and persistence. Canonical
// bytes reject unsupported values; Web Crypto works in modern browsers
// and Node. Fingerprints identify content, not authenticate a caller.
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=(reason,detail=null)=>({status:'operation_unresolved',reason,detail,proposal:null});
const order=(a,b)=>a<b?-1:a>b?1:0;
// One text per value whatever order its fields were set in: the fields are put
// in order, then the native encoder writes it. The order is worked out once for
// each set of field names.
const fieldOrders=new Map();
function inOrder(v){
    const keys=Object.keys(v);let names='';
    for(let i=0;i<keys.length;i++)names+=keys[i].length+':'+keys[i];
    let found=fieldOrders.get(names);
    if(!found){
        // An object always lists whole-number names first, so those are written by hand (gaps in a list too).
        found={keys:keys.sort(),plain:!keys.some(k=>/^\d+$/.test(k)||k==='__proto__')};
        if(fieldOrders.size>=5000)fieldOrders.clear();
        fieldOrders.set(names,found);
    }
    return found;
}
const BY_HAND={};
function ordered(v){
    if(typeof v==='string'||v===null||typeof v==='boolean')return v;
    if(typeof v==='number'){if(Number.isFinite(v))return v;throw new TypeError('UNSUPPORTED_CANONICAL_VALUE');}
    if(Array.isArray(v)){const out=new Array(v.length);for(let i=0;i<v.length;i++){if(!(i in v))throw BY_HAND;out[i]=ordered(v[i]);}return out;}
    if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype){
        const {keys,plain}=inOrder(v),out={};
        if(!plain)throw BY_HAND;
        for(let i=0;i<keys.length;i++){const x=v[keys[i]];if(x!==undefined)out[keys[i]]=ordered(x);}
        return out;
    }
    throw new TypeError('UNSUPPORTED_CANONICAL_VALUE');
}
function writtenOut(v){
    if(Array.isArray(v))return '['+v.map(writtenOut).join(',')+']';
    if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)
        return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+writtenOut(v[k])).join(',')+'}';
    return JSON.stringify(ordered(v));
}
function inFull(v){
    try{return JSON.stringify(ordered(v));}
    catch(e){if(e!==BY_HAND)throw e;return writtenOut(v);}
}
// A saved piece never changes: its text is worked out once (history-sharing.mjs).
// The workspace and its lists hold them; no other value does.
const holdsSaved=v=>Array.isArray(v)?v.some(isSharedEntry):Object.values(v).some(x=>isSharedEntry(x)||Array.isArray(x)&&x.some(isSharedEntry));
export function canonical(v){
    if(v===null||typeof v!=='object')return inFull(v);
    if(isSharedEntry(v))return canonicalEntry(v,inFull);
    if(!holdsSaved(v))return inFull(v);
    if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
    if(Object.getPrototypeOf(v)!==Object.prototype)throw new TypeError('UNSUPPORTED_CANONICAL_VALUE');
    return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
}
const same=(a,b)=>a===b&&a!==undefined||canonical(a)===canonical(b);
export async function fingerprint(v){
    const known=sharedFingerprint(v);
    if(known!==undefined)return known;
    const bytes=new TextEncoder().encode(canonical(v)),turn=breathe();
    if(turn)await turn;
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
// A saved future intent is a draft, not a prescription or a renewal
// authorization. Scope the first slice to exact uniform recipe caps.
const futureIntentFields={minutes:{min:20,max:240},barbellCap:{min:0,max:12},maxVisits:{min:1,max:12},allowBodyweight:{policy:true},excludedExerciseIds:{policy:true},equipment:{policy:true},allowSupersets:{policy:true}};
const futurePolicyField=k=>futureIntentFields[k]?.policy===true;
const validFutureValue=(k,v,prior=false)=>['allowBodyweight','allowSupersets'].includes(k)?typeof v==='boolean':k==='equipment'?
    Array.isArray(v)&&v.length>0&&v.length<=64&&v.every(key)&&new Set(v).size===v.length:k==='excludedExerciseIds'?
    Array.isArray(v)&&v.length<=600&&v.every(key)&&new Set(v).size===v.length:
    int(v,prior?0:futureIntentFields[k].min,prior?1440:futureIntentFields[k].max);
const sameFutureValue=(k,a,b)=>k==='equipment'?Array.isArray(a)&&Array.isArray(b)&&same([...a].sort(order),[...b].sort(order)):same(a,b);
const futurePolicyValue=(k,input)=>k==='allowSupersets'&&input?.[k]===undefined?false:input?.[k];
const futureDayValue=(d,k)=>k==='minutes'?d.maximumSeconds/60:k==='maxVisits'?d.maxVisits:d.maxBarbellVisits;
function validFutureBlockIntent(v){
    if(v?.schemaVersion!==1||v.status!=='draft_only'||v.effectiveBoundary!=='future_review_only'||
        !/^[a-f0-9]{64}$/.test(v.sourceRecipeFingerprint)||! /^[a-f0-9]{64}$/.test(v.sourcePreferencesFingerprint)||
        !v.before||!v.proposed||Object.keys(v).sort().join(',')!=='before,effectiveBoundary,proposed,schemaVersion,sourcePreferencesFingerprint,sourceRecipeFingerprint,status')return false;
    const fields=Object.keys(v.proposed);
    return fields.length>0&&fields.length<=Object.keys(futureIntentFields).length&&Object.keys(v.before).length===fields.length&&
        fields.every(k=>Object.hasOwn(futureIntentFields,k)&&Object.hasOwn(v.before,k)&&
            validFutureValue(k,v.proposed[k])&&validFutureValue(k,v.before[k],true)&&!sameFutureValue(k,v.before[k],v.proposed[k]));
}
const operations=new Set(['append_block','edit_plan_lifts','edit_own_lifts','edit_week_swaps','create_program','create_cycle','import_shared_week','import_shared_cycle','optimize','refresh','restart','duplicate','restart_archived','create_continuous','advance_continuous','advance_legacy_queued_round','configure_continuous','configure_coach_proposal_size','configure_coach_minor_auto','migrate_continuous','configure_calendar','reschedule_calendar','configure_peak_event','configure_training_max','rebind_percentage_equipment','recalibrate_percentage','renew_531_wave','swap_exercise','resolve_volume_experiment','remove_planned_deload','edit_exercise_pair','reorder_exercises','edit_program_rest','edit_program_prescription','edit_program_batch','edit_program_scheme','reset_program_prescription','edit_program_topology','configure_workout_reviews','rename_program','manage_library_disposition','configure_future_intent','advance_future_intent','advance_future_topology','configure_phase_strategy']);
const edits=new Set(['optimize','refresh','swap_exercise']);
const continuousUpdates=new Set(['advance_continuous','configure_continuous','configure_coach_proposal_size','configure_coach_minor_auto','migrate_continuous']);
const calendarUpdates=new Set(['configure_calendar','reschedule_calendar']);
const updates=new Set(['append_block','edit_plan_lifts','edit_own_lifts','edit_week_swaps',...edits,...continuousUpdates,...calendarUpdates,'advance_legacy_queued_round','configure_peak_event','configure_training_max','rebind_percentage_equipment','recalibrate_percentage','renew_531_wave','resolve_volume_experiment','remove_planned_deload','edit_exercise_pair','reorder_exercises','edit_program_rest','edit_program_prescription','edit_program_batch','edit_program_scheme','reset_program_prescription','edit_program_topology','configure_workout_reviews','rename_program','manage_library_disposition','configure_future_intent','advance_future_intent','advance_future_topology','configure_phase_strategy']);
const copies=new Set(['restart','duplicate','restart_archived']);
const locked=new Set(['issued','completed']);
// Display-name changes are metadata, but the historical recipe hash
// binds the original preferences. Retain only reviewed name transitions;
// no inferred missing names and no relaxation of exact recipe authority.
function validIndependentNameHistory(plan){
    const history=plan.independentNameHistory;
    if(history===undefined)return true;
    if(!Array.isArray(history)||!history.length||history.length>104)return false;
    let prior=null;
    for(const row of history){
        if(!row||Object.keys(row).sort().join(',')!=='hadName,name,previousName,resultRevision'||
            !int(row.resultRevision,2,plan.revision)||typeof row.hadName!=='boolean'||
            typeof row.name!=='string'||!row.name.length||row.name.length>80||
            !(row.previousName===null||typeof row.previousName==='string')||
            !row.hadName&&row.previousName!==null||
            row.hadName&&row.previousName===row.name||
            prior&&(row.resultRevision<=prior.resultRevision||!row.hadName||row.previousName!==prior.name))return false;
        prior=row;
    }
    return Object.hasOwn(plan.preferences,'name')&&plan.preferences.name===prior.name;
}
function independentHistoricalBoundary(source,revision,weeks){
    if(!validIndependentNameHistory(source)||!int(revision,1,source.revision))return null;
    const boundary={...structuredClone(source),revision,weeks:structuredClone(weeks)};
    const history=source.independentNameHistory??[];
    for(const row of [...history].reverse()){
        if(row.resultRevision<=revision)break;
        if(row.hadName)boundary.preferences.name=row.previousName;
        else delete boundary.preferences.name;
    }
    const retained=history.filter(row=>row.resultRevision<=revision);
    if(retained.length)boundary.independentNameHistory=structuredClone(retained);
    else delete boundary.independentNameHistory;
    return validIndependentNameHistory(boundary)?boundary:null;
}
export function validateWorkspace(w){
    if(!w||!int(w.revision,0,Number.MAX_SAFE_INTEGER-1)||!Array.isArray(w.plans)||w.plans.length>1000)return false;
    const ids=new Set();
    for(const p of w.plans){
        if(!p||!key(p.id)||ids.has(p.id)||!int(p.revision,1,Number.MAX_SAFE_INTEGER-1)||
            !key(p.policyVersion)||!p.preferences||typeof p.preferences!=='object'||
            !Array.isArray(p.weeks)||!int(p.weeks.length,1,104))return false;
        if(p.libraryDisposition!==undefined&&!['archived','deleted'].includes(p.libraryDisposition))return false;
        if(!validIndependentNameHistory(p))return false;
        if(p.preferences.exerciseIntents!==undefined&&!validFutureExerciseIntents(p.preferences.exerciseIntents))return false;
        if(p.ownLifts!==undefined&&!validOwnLifts(p.ownLifts))return false;
        if(p.weekSwaps!==undefined&&!validWeekSwaps(p.weekSwaps))return false;
        if(p.weekEdits!==undefined&&!validWeekEdits(p.weekEdits))return false;
        if(p.continuous!==undefined&&!validContinuous(p.continuous))return false;
        if(p.futureBlockIntent!==undefined&&(!p.continuous||!validFutureBlockIntent(p.futureBlockIntent)))return false;
        ids.add(p.id);
        if(!validatePlanHistory(p)||!validAmplifierHistory(p)||!validateCalendar(p)||!validPeakEvent(p)||!validTrainingMaxRegistry(p)||
            planWeekHistory(p).some(w=>!validAccessoryRecoveryWeek(w)))return false;
    }
    return true;
}
const executable=w=>({blockId:w.blockId,phase:w.phase,weekInBlock:w.weekInBlock,
    absoluteWeek:w.absoluteWeek,sessions:w.sessions,accessoryRecoverySlotIds:w.accessoryRecoverySlotIds??null,
    ...(w.reviewedPairEdit===true?{reviewedPairEdit:true}:{}),...(w.reviewedExerciseOrder?{reviewedExerciseOrder:w.reviewedExerciseOrder}:{})});
// Compact, exact construction provenance. Store the reviewed input, not
// another full catalog per plan. Any executable change outside this
// construction path (swap, deload removal, renewal) invalidates reuse.
async function captureConstructionRecipe(plan,construction,verifiedCatalog=null){
    // Catalog is fingerprinted independently and never part of the saved
    // recipe input. Avoid cloning that large read-only catalog. Only the
    // private verified discovery caller may reuse its exact fingerprint.
    const {catalog,...rest}=construction.input,input=structuredClone(rest);
    const catalogFingerprint=verifiedCatalog&&verifiedCatalog.catalog===catalog?
        verifiedCatalog.fingerprint:await fingerprint(catalog);
    for(const key of ['predecessorWeek','retentionWeeks','lockedWeeks','retainProtectedPredecessor','retainExactMaintenancePredecessor','swapRetentionWeeks','carryPairPredecessor'])
        delete input[key];
    return {schemaVersion:1,kind:construction.kind,policyVersion:plan.policyVersion,
        catalogFingerprint,preferencesFingerprint:await fingerprint(plan.preferences),
        executionFingerprint:await fingerprint(plan.weeks.map(executable)),inputFingerprint:await fingerprint(input),input};
}
// Early 1190 move/remove edits updated weeks without updating the recipe.
// Only accept the stale execution digest when the original weeks match it
// and each recorded delta is exactly reproducible by the audited editor.
async function verifiedLegacyLiftEdits(plan,catalog){
    if(!hasDocument(plan)||plan.continuous)return false;
    let weeks=plan.weeks;
    for(let i=plan.edits.length-1;i>=0;i--){
        const edit=plan.edits[i];
        if(edit.operation!=='edit_plan_lifts'||edit.n!==i+1||edit.intent||!edit.steps?.length||
            !edit.steps.every(s=>s.p[0]==='weeks'&&Number.isSafeInteger(s.p[1])&&
                s.p.slice(2).every(k=>Number.isSafeInteger(k)||typeof k==='string'&&!['__proto__','prototype','constructor'].includes(k))))return false;
        const prior=replay({weeks},edit.steps,'backward').weeks;
        const index=prior.findIndex((w,j)=>!sameFields(w.sessions,weeks[j].sessions));
        if(index<0)return false;
        const w=prior[index],after=weeks[index];
        const from=w.sessions.find(d=>d.exercises.length===after.sessions.find(x=>x.dayId===d.dayId)?.exercises.length+1);
        if(!from)return false;
        const remaining=after.sessions.find(d=>d.dayId===from.dayId).exercises;
        const lift=from.exercises.find(e=>!remaining.some(x=>x.slotId===e.slotId));
        const to=after.sessions.find(d=>d.exercises.some(x=>x.slotId===lift.slotId));
        const q={action:to?'move':'remove',slotId:lift.slotId,exerciseId:lift.exerciseId,
            weekId:w.id,fromDay:from.dayId,dayId:to?.dayId,blockId:w.blockId};
        if(!['block','cycle'].some(scope=>{
            const r=planLiftEdit({weeks:prior},{...q,scope},catalog,x=>auditFixedSwapWeek(x,catalog));
            return r.status==='plan_lift_edit_ready'&&sameFields(r.plan.weeks,weeks);
        }))return false;
        weeks=prior;
        if(await fingerprint(weeks.map(executable))===plan.constructionRecipe.executionFingerprint)return true;
    }
    return false;
}
export async function restoreSavedConstruction(plan,catalog){
    try{
        if(plan?.customCatalogSnapshots!==undefined&&!validPlannedCustomRows(plan))
            return fail('SAVED_CUSTOM_CATALOG_REVIEW_REQUIRED');
        const r=plan?.constructionRecipe;
        if(!r||r.schemaVersion!==1||!['automatic','explicit'].includes(r.kind)||!r.input)
            return fail('SAVED_CONSTRUCTION_REVIEW_REQUIRED');
        if(!Array.isArray(catalog)||!catalog.length||r.policyVersion!==plan.policyVersion||
            r.preferencesFingerprint!==await fingerprint(plan.preferences)||
            r.inputFingerprint!==await fingerprint(r.input))
            return fail('SAVED_CONSTRUCTION_STALE');
        const resolved=plan.customCatalogSnapshots!==undefined?
            await resolveSavedCustomCatalogRevision(plan,catalog,r.catalogFingerprint,fingerprint):
            await resolveExactCatalogRevision(catalog,r.catalogFingerprint,fingerprint);
        if(!resolved)return fail('SAVED_CONSTRUCTION_STALE');
        if(r.executionFingerprint!==await fingerprint(plan.weeks.map(executable))){
            try{if(!await verifiedLegacyLiftEdits(plan,resolved))return fail('SAVED_CONSTRUCTION_STALE');}
            catch{return fail('SAVED_CONSTRUCTION_STALE');}
        }
        catalog=resolved;
        return {status:'saved_construction_ready',construction:{kind:r.kind,
            preferences:structuredClone(plan.preferences),input:{...structuredClone(r.input),catalog:structuredClone(catalog)}}};
    }catch{return fail('SAVED_CONSTRUCTION_INVALID');}
}
// A main lift the lifter changed in a program under way (its second bench made
// incline): the same place in the same block, another lift. The weeks still to
// come keep everything else, so what a rebuild holds on to names the new lift.
export function mainLiftChanges(recipe,input){
    const changes=[];
    if(recipe?.kind!=='automatic')return changes;
    for(const phase of input?.phases??[]){
        const was=recipe.input?.phases?.find(p=>p.id===phase.id)?.anchors??[],now=phase.anchors??[];
        if(was.length!==now.length)continue;
        now.forEach((a,i)=>{const b=was[i];
            // Making the heavy bench incline makes the other bench the heavy one, so a role can move with it.
            if(a.dayId===b.dayId&&(a.exerciseId!==b.exerciseId||a.role!==b.role))changes.push({blockId:phase.id,dayId:a.dayId,from:b.exerciseId,to:a.exerciseId,role:a.role});});
    }
    return changes;
}
function withMainLifts(week,changes){
    const made=new Set(changes.filter(q=>q.blockId===week.blockId).flatMap(q=>[q.dayId+':'+q.from,q.dayId+':'+q.to]));
    if(!changes.length)return week;
    const w=structuredClone(week);
    // The changed lift is made anew by the builder; every other lift stays.
    for(const s of w.sessions){
        s.exercises=s.exercises.filter(e=>!made.has(e.slotId));
        if(s.executionGroups)s.executionGroups=s.executionGroups.filter(g=>!g.optionIds.some(id=>made.has(id)));
    }
    w.protectedSlotIds=w.sessions.flatMap(s=>s.exercises.map(e=>e.slotId)).sort();
    return w;
}
// A continuous renewal recipe describes its new round, not the immutable
// earlier rounds. Locate that coverage by exact block/week identities,
// never by a guessed count or by a caller-supplied history offset.
function reconstructionCoverage(plan,input){
    if(!plan?.continuous||!Array.isArray(input?.phases)||!input.phases.length)return null;
    const keys=input.phases.flatMap(p=>Array.from({length:p.weeks},(_,i)=>[p.id,p.phase,i+1]));
    const offset=plan.weeks.length-keys.length;
    if(offset<=0||!keys.length||plan.weeks.slice(offset).some((w,i)=>
        !same([w.blockId,w.phase,w.weekInBlock],keys[i])))return null;
    return {offset,prefix:plan.weeks.slice(0,offset),covered:plan.weeks.slice(offset)};
}
const topology=w=>({blockId:w.blockId,phase:w.phase,weekInBlock:w.weekInBlock,
    absoluteWeek:w.absoluteWeek,days:w.sessions.map(s=>s.dayId)});
function bySlot(w){
    const result=new Map();
    for(const s of w.sessions){
        if(!key(s?.dayId)||!Array.isArray(s.exercises))return null;
        for(const e of s.exercises){
            if(!key(e?.slotId)||!key(e.exerciseId)||!int(e.sets,1,20)||!e.prescription||result.has(e.slotId))return null;
            result.set(e.slotId,{dayId:s.dayId,exercise:e});
        }
    }
    return result;
}
const manual=e=>e.userOwned===true||e.protected===true||
    e.prescription?.owner==='manual'||e.prescription?.progressionSelection?.source==='manual'||
    Object.values(e.prescription?.ownership??{}).includes('user');
// A reviewed plan-wide method choice is not a manual set/rep prescription.
// The only exception below is a verified queued recipe's reviewed phase
// transition. Explicit row flags, slot locks, overrides and special protocols
// are never reclassified; other operations retain their original protection.
function methodPreferenceOnly(e,method){
    const p=e.prescription,selection=p?.progressionSelection;
    return !!method&&selection?.source==='manual'&&selection.method===method&&selection.reason==='EXPLICIT_METHOD_RETAINED'&&
        e.userOwned!==true&&e.protected!==true&&p.owner!=='manual'&&!Object.values(p.ownership??{}).includes('user')&&
        !p.percentageProtocol&&!p.legacyPercentageReference&&!p.legacyAdvancedProgression&&!p.legacyRepRangeException&&
        !p.advancedTechnique&&!p.restAdjustment&&!p.straightCurve&&!p.strengthScheme;
}
function protectedSlots(week,planWideMethod=null){
    const slots=bySlot(week);
    if(!slots)return null;
    const ids=new Set(week.protectedSlotIds);
    for(const [id,row] of slots)if(manual(row.exercise)&&!methodPreferenceOnly(row.exercise,planWideMethod))ids.add(id);
    if([...ids].some(id=>!slots.has(id)))return null;
    return [...ids].sort(order);
}
// Derive the only row an explicit swap may change. Reuse this at the
// protection boundary and the independent final roster audit.
function expectedSwapRow(selected,q,evidence,weekId){
    if(!selected)return null;
    let expected={...selected,exercise:{...selected.exercise,exerciseId:q.exerciseId,...(evidence?.timing??{})}};
    const loading=((evidence?.reviews??[evidence]).find(v=>v?.weekId===weekId)??(evidence?.reviews??[evidence])[0])?.candidates?.find(c=>c.exerciseId===q.exerciseId)?.loading;
    if(loading)expected={...expected,exercise:{...expected.exercise,prescription:withLoading(selected.exercise.prescription,loading)}};
    if(q.prescriptionMode==='review_catalog_prescription'){
        const reviewed=(evidence?.reviews??[evidence]).find(v=>v?.weekId===weekId);
        const adapted=reviewed?.candidates.find(c=>c.exerciseId===q.exerciseId)?.adaptation;
        if(!adapted||q.reviewedTiming.activeSeconds<adapted.minimumActiveSeconds||
            q.reviewedTiming.setupSeconds<adapted.minimumSetupSeconds)return null;
        expected={...expected,exercise:{...expected.exercise,prescription:adapted.prescription,
            activeSeconds:q.reviewedTiming.activeSeconds,setupSeconds:q.reviewedTiming.setupSeconds}};
    }
    return expected;
}
// Carry only recorded selections whose exact protected exercise still
// exists. Never manufacture provenance for older generic slot locks.
function inheritedSwapSelections(week,...sources){
    const slots=bySlot(week),selected=new Map();
    for(const source of sources)for(const entry of source?.exerciseSwapSelections??[]){
        const row=slots?.get(entry.slotId);
        if(row&&week.protectedSlotIds.includes(entry.slotId)&&
            row.exercise.exerciseId===entry.exerciseId&&
            canReplaceRecordedSwap(bySlot(source)?.get(entry.slotId)?.exercise,source,entry.exerciseId))
            selected.set(entry.slotId,structuredClone(entry));
    }
    return [...selected.values()].sort((a,b)=>order(a.slotId,b.slotId));
}
function checkProtection(before,after,recordedSwap=null,swapEvidence=null,planWideMethod=null,reviewedPairDoseChange=false,customRecovery=false,personalStrength=null){
    if(!same(before.accessoryRecoverySlotIds??null,after.accessoryRecoverySlotIds??null))return 'PROTECTED_ACCESSORY_RECOVERY_CHANGED';
    const ids=protectedSlots(before,planWideMethod),a=bySlot(before),b=bySlot(after);
    if(!ids||!a||!b)return 'INVALID_PROTECTED_ROSTER';
    for(const id of ids){
        if(b.has(id)&&same(a.get(id),b.get(id)))continue;
        const old=a.get(id),next=b.get(id);
        if(customRecovery&&old&&next&&old.dayId===next.dayId&&isPersonalSelection(old.exercise,before)&&
            (after.phase==='recovery'&&before.phase!=='recovery'&&reviewedPersonalRecoveryRow(old.exercise,next.exercise)||
             before.phase==='recovery'&&after.phase!=='recovery'&&reviewedPersonalRecoveryRow(next.exercise,old.exercise)))continue;
        if(personalStrength&&old&&next&&old.dayId===next.dayId&&
            reviewedPersonalStrengthRow(old.exercise,before,next.exercise,after,personalStrength.weeks,
                personalStrength.catalog.find(e=>e.id===old.exercise.exerciseId)))continue;
        if(recordedSwap&&id===recordedSwap.slotId&&old&&next&&(!manual(old.exercise)||ownTargets(old.exercise))&&
            canReplaceRecordedSwap(old.exercise,before,recordedSwap.replaceRecordedExerciseId)&&
            next.exercise.exerciseId===recordedSwap.exerciseId&&
            same(expectedSwapRow(old,recordedSwap,swapEvidence,before.id),next))continue;
        return 'PROTECTED_SLOT_CHANGED:'+id;
    }
    // A reviewed rest interval is an owned prescription choice even
    // when the slot itself was not manually locked. Recovery may alter
    // effort but must not silently erase a same-phase rest choice.
    if(before.phase===after.phase)for(const [id,row] of a)if(row.exercise.prescription.restAdjustment){
        const proposed=b.get(id);
        const exactSwap=recordedSwap&&id===recordedSwap.slotId&&
            same(expectedSwapRow(row,recordedSwap,swapEvidence,before.id),proposed??null);
        if(!exactSwap&&(!proposed||proposed.exercise.exerciseId!==row.exercise.exerciseId||
            proposed.exercise.prescription.restSeconds!==row.exercise.prescription.restSeconds||
            !same(row.exercise.prescription.restAdjustment,proposed.exercise.prescription.restAdjustment??null)))
            return 'PROTECTED_REVIEWED_REST_CHANGED:'+id;
    }
    // Same-phase edits and copies preserve authored techniques. A phase
    // transition may legitimately omit them; its review still shows changes.
    if(before.phase===after.phase)for(const [id,row] of a)if(authoredTechnique(row.exercise)){
        const proposed=b.get(id);
        if(!proposed||proposed.dayId!==row.dayId||proposed.exercise.exerciseId!==row.exercise.exerciseId||
            !same(row.exercise.prescription.advancedTechnique,proposed.exercise.prescription.advancedTechnique??null)||
            !same(row.exercise.prescription.techniqueContext??null,proposed.exercise.prescription.techniqueContext??null))
            return 'PROTECTED_AMPLIFIER_CHANGED:'+id;
    }
    if(before.absoluteWeek===after.absoluteWeek&&before.phase===after.phase&&before.reviewedExerciseOrder)for(const id of before.reviewedExerciseOrder){
        const a=before.sessions.find(s=>s.dayId===id),b=after.sessions.find(s=>s.dayId===id);
        if(!a||!b||!same(a.exercises.map(e=>e.slotId),b.exercises.map(e=>e.slotId)))return 'PROTECTED_EXERCISE_ORDER_CHANGED:'+id;
    }
    // Explicit authored order/paired groups are protected as a whole.
    for(const session of before.sessions)if(session.executionGroups?.length||before.reviewedPairEdit===true){
        const next=after.sessions.find(s=>s.dayId===session.dayId);
        if(!next||!same(session.executionGroups??[],next.executionGroups??[])&&
            !(reviewedPairDoseChange&&samePairIntentAfterDoseChange(session,next,{allowPhaseTimingChange:reviewedPairDoseChange==='phase'})))return 'PROTECTED_GROUP_CHANGED:'+session.dayId;
    }
    return null;
}
// Conservative first policy: edits cannot silently contract actual
// straight work or direct muscle work. Recompute from executable rows,
// not a cached volume summary. Explicit reduction review is a future path.
function doseFor(week,catalog){
    const slots=bySlot(week),direct=new Map();
    if(!slots)return null;
    let sets=0;
    for(const {exercise} of slots.values()){
        const ex=catalog.get(exercise.exerciseId);
        if(!ex?.muscles)return null;
        sets+=exercise.sets;
        for(const [m,c] of Object.entries(ex.muscles))if(c.credit===1)
            direct.set(m,(direct.get(m)??0)+exercise.sets);
    }
    // Aggregate back alone cannot certify preservation of lat or upper
    // back direct work. Use the same regional credit authority as planning.
    const regional=executablePredecessor(week,[...catalog.values()],['direct.lats','direct.upper_back']);
    if(regional.status!=='predecessor_ready')return null;
    for(const t of regional.predecessor.ledger)direct.set(t.id.slice(7),t.actual/1000);
    return {sets,direct};
}
function contraction(before,after,catalog,preserveFractional=false){
    const a=doseFor(before,catalog),b=doseFor(after,catalog);
    if(!a||!b)return {reason:'SOURCE_DOSE_NOT_RECOMPUTABLE'};
    if(b.sets<a.sets)return {reason:'WORKING_SET_CONTRACTION',before:a.sets,after:b.sets};
    for(const [muscle,sets] of a.direct)if((b.direct.get(muscle)??0)<sets)
        return {reason:'DIRECT_DOSE_CONTRACTION',muscle,before:sets,after:b.direct.get(muscle)??0};
    if(preserveFractional){
        const defs=[...catalog.values()];
        const ids=[...new Set(defs.flatMap(e=>Object.keys(e.muscles)).map(m=>'fractional.'+m)),'region.lats','region.upper_back'];
        const old=executablePredecessor(before,defs,ids),next=executablePredecessor(after,defs,ids);
        if(old.status!=='predecessor_ready'||next.status!=='predecessor_ready')return {reason:'SOURCE_DOSE_NOT_RECOMPUTABLE'};
        const actual=new Map(next.predecessor.ledger.map(t=>[t.id,t.actual]));
        for(const t of old.predecessor.ledger)if(actual.get(t.id)<t.actual)
            return {reason:'FRACTIONAL_DOSE_CONTRACTION',target:t.id,before:t.actual,after:actual.get(t.id)};
    }
    return null;
}
// The rebuilt week with each swap-held lift of the old week put back in its
// slot (identity, timing and reps of the swapped lift; the slot's new sets),
// re-audited; held is the old week as the protection check should see it.
// null when a swapped lift can't go back.
function carrySwaps(old,w,catalog){
    const rows=old.sessions.flatMap(d=>d.exercises.filter(e=>heldBySwapOnly(old,e)).map(e=>({dayId:d.dayId,e})));
    if(!rows.length)return {week:w,held:old};
    const week=structuredClone(w),held=structuredClone(old);let changed=false;
    for(const {dayId,e} of rows){
        const d=week.sessions.find(s=>s.dayId===dayId),i=d?.exercises.findIndex(x=>x.slotId===e.slotId)??-1;
        if(i<0)return null;
        const n=d.exercises[i];
        if(n.exerciseId!==e.exerciseId){
            if(d.exercises.some(x=>x.exerciseId===e.exerciseId))return null;
            d.exercises[i]={...n,exerciseId:e.exerciseId,activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds,
                ...Object.fromEntries(['gymId','equipmentInstanceId','attachmentId'].filter(k=>e[k]!==undefined).map(k=>[k,e[k]])),
                prescription:{...n.prescription,reps:e.prescription.reps,...(e.prescription.repSource?{repSource:e.prescription.repSource}:{})}};
            changed=true;
        }
        const hd=held.sessions.find(s=>s.dayId===dayId),hi=hd.exercises.findIndex(x=>x.slotId===e.slotId);
        hd.exercises[hi]=structuredClone(d.exercises[i]);
        const sel=(old.exerciseSwapSelections??[]).filter(x=>x.slotId===e.slotId);
        week.exerciseSwapSelections=[...(week.exerciseSwapSelections??[]).filter(x=>x.slotId!==e.slotId),...structuredClone(sel)];
    }
    if(changed){
        const audit=auditFixedSwapWeek(week,catalog);
        if(audit?.status!=='pass')return null;
        week.audit=audit;
    }
    return {week,held};
}
// Every working-set and direct-muscle reduction from one week to its rebuild,
// for a Refresh or Restart the athlete reviews before approving.
function reductions(before,after,catalog){
    const a=doseFor(before,catalog),b=doseFor(after,catalog);
    if(!a||!b)return null;
    const out=[];
    if(b.sets<a.sets)out.push({reason:'WORKING_SET_CONTRACTION',before:a.sets,after:b.sets});
    for(const [muscle,sets] of a.direct)if((b.direct.get(muscle)??0)<sets)
        out.push({reason:'DIRECT_DOSE_CONTRACTION',muscle,before:sets,after:b.direct.get(muscle)??0});
    return out;
}
function summarize(before,after,catalog){
    const a=before?bySlot(before):new Map(),b=bySlot(after);
    const sets=m=>[...m.values()].reduce((n,r)=>n+r.exercise.sets,0);
    const technique=r=>r?.exercise.prescription.advancedTechnique;
    const describe=(id,row)=>({slotId:id,type:technique(row).type,
        source:row.exercise.prescription.techniqueContext?.source??'unclassified'});
    const removedTechniques=[...a].filter(([id,r])=>technique(r)&&
        (!technique(b.get(id))||!same(technique(r),technique(b.get(id)))||
            r.exercise.exerciseId!==b.get(id).exercise.exerciseId))
        .map(([id,r])=>({...describe(id,r),reason:before.phase!==after.phase?'PHASE_TRANSITION':
            !b.has(id)?'ROSTER_CHANGED':'NOT_SELECTED_IN_PROPOSED_PROGRAM'}));
    const addedTechniques=[...b].filter(([id,r])=>technique(r)&&
        (!technique(a.get(id))||!same(technique(r),technique(a.get(id)))||
            r.exercise.exerciseId!==a.get(id).exercise.exerciseId))
        .map(([id,r])=>describe(id,r));
    const comparison=catalog?reviewExecutableDoseChange(before,after,catalog):null;
    return {week:after.absoluteWeek,previousSets:sets(a),proposedSets:sets(b),
        ...(comparison?{doseComparison:comparison}:{}),
        amplifiers:{before:[...a.values()].filter(technique).length,after:[...b.values()].filter(technique).length,
            removed:removedTechniques,added:addedTechniques},
        added:[...b.keys()].filter(id=>!a.has(id)),removed:[...a.keys()].filter(id=>!b.has(id)),
        changed:[...b.keys()].filter(id=>a.has(id)&&!same(a.get(id),b.get(id)))};
}
// The preview uses actual executable rows, not saved audit totals. Expose
// each muscle's direct and fractional dose separately so an unchanged
// aggregate set count cannot hide a material redistribution of work.
function reviewExecutableDoseChange(before,after,catalog){
    const muscles=[...new Set(catalog.flatMap(e=>Object.keys(e.muscles)))].sort();
    const targets=[...new Set([...muscles,'lats','upper_back'].map(m=>'direct.'+m)),
        ...muscles.map(m=>'fractional.'+m),'region.lats','region.upper_back'];
    const project=w=>{
        if(!w)return null;
        const r=executablePredecessor(w,catalog,targets);
        if(r.status!=='predecessor_ready')return null;
        const dose=Object.fromEntries(r.predecessor.ledger.map(t=>[t.id,t.actual]));
        return {dose,days:w.sessions.map(s=>({dayId:s.dayId,workingSets:s.exercises.reduce((n,e)=>n+e.sets,0),
            singleSetAccessories:s.exercises.filter(e=>e.sets===1&&!e.prescription.role?.endsWith('_strength')).length}))};
    };
    const a=project(before),b=project(after);
    if(!b||before&&!a)return {status:'dose_comparison_unavailable'};
    return {status:'dose_comparison_ready',unit:'milli_sets',
        ledger:targets.map(id=>({id,before:a?.dose[id]??null,after:b.dose[id],
            delta:a?b.dose[id]-a.dose[id]:null})),
        previousDays:a?.days??null,proposedDays:b.days};
}
async function envelopeReview(workspace,request,source,plan,diff,scope=null,transition=null){
    const envelope={schemaVersion:1,operation:request.operation,workspaceRevision:workspace.revision,
        workspaceFingerprint:await fingerprint(workspace),sourcePlanId:source?.id??null,
        sourcePlanRevision:source?.revision??null,scopeWeekIds:scope?[...scope].sort(order):null,
        plan,diff,...(transition?{transition}: {})};
    return {status:'operation_review',proposal:envelope,approvalFingerprint:await fingerprint(envelope),
        mayAutoApply:false};
}
// Ordinary reviews retain the fast single-pass path. If an edit/copy
// cannot preserve the source by ordinary generation, try constructive
// retention once with the exact same preferences, caps and approval rules.
// Non-suffix scopes remain verify-only; never expand the requested scope.
// An existing plan's durable exercise intent is changed only by the
// separately consented future-topology boundary. Metadata, queued choices,
// reconstruction and other append paths cannot implicitly replace or clear it.
function preservesFutureExerciseIntent(source,next,operation){
    return !source||!updates.has(operation)||operation==='advance_future_topology'||
        same(source.preferences.exerciseIntents??null,next.preferences.exerciseIntents??null);
}
const ownLiftCarriers=new Set(['optimize','refresh','restart','duplicate','restart_archived']);
// Refresh, Optimize and copies rebuild the engine's weeks; the lifter's own
// lifts come along (a copy's from its week 1), on the days it still has.
async function carryOwnLifts(workspace,request,review){
    if(review?.status!=='operation_review'||!ownLiftCarriers.has(request?.operation))return review;
    const source=workspace.plans.find(p=>p.id===(review.proposal.sourcePlanId??request.sourcePlanId)),next=review.proposal.plan;
    if(!source?.ownLifts||!next||next.ownLifts!==undefined)return review;
    const kept=carriedOwnLifts(source,next,{copy:copies.has(request.operation)});
    if(!kept)return review;
    const proposal={...review.proposal,plan:{...next,ownLifts:kept}};
    return {...review,proposal,approvalFingerprint:await fingerprint(proposal)};
}
export async function reviewPlanOperation(workspace,request){
    const reviewed=await carryOwnLifts(workspace,request,await reviewPlanOperationAll(workspace,request));
    if(reviewed?.status!=='operation_review')return reviewed;
    const p=reviewed.proposal,current=workspace.plans.find(x=>x.id===p.plan.id);
    const proposal={...p,plan:reviewedDocument(current,p)};
    return {...reviewed,proposal,approvalFingerprint:await fingerprint(proposal)};
}
function reviewedDocument(current,p){
    return updates.has(p.operation)?withEdit(current,p.plan,{operation:p.operation,intent:editIntent(p)}).plan:
        {...p.plan,source:sourceOf(p.plan,p.operation),edits:[]};
}
// A renewal records the fingerprint before its own edit was appended.
function beforeRenewal(prior,operation){
    const last=prior.edits?.at(-1);
    if(last?.operation===operation&&last.revision===prior.revision+1){
        prior.edits.pop();
        if(!prior.edits.length&&prior.source?.upgradedFrom===prior.revision){
            delete prior.edits;
            delete prior.source;
        }
    }
}
async function reviewPlanOperationAll(workspace,request){
    // A Refresh or Restart the athlete reviews may lower some sets, but only
    // where the plan can't be rebuilt without: the ordinary review runs first,
    // then one that keeps the plan's lifts, then the plain rebuild, each
    // listing every reduction (transition.doseReductions) for approval.
    if(request?.reviewedDoseReduction===true&&request.retentionMode===undefined&&['refresh','restart'].includes(request.operation)){
        const {reviewedDoseReduction,...plain}=request;
        const base=await reviewPlanOperationAll(workspace,plain);
        if(base.status!=='operation_unresolved'||!['DOSE_REDUCTION_REQUIRES_REVIEW','PROTECTED_PROGRAMMING_CHANGED'].includes(base.reason))return base;
        for(const q of [{...request,retentionMode:'constructive'},request]){
            const r=await reviewPlanOperationOnce(workspace,q);
            if(r.status==='operation_review'&&preservesFutureExerciseIntent(
                workspace.plans.find(p=>p.id===r.proposal.sourcePlanId),r.proposal.plan,r.proposal.operation))return r;
        }
        return base;
    }
    let ordinary=await reviewPlanOperationOnce(workspace,request);
    if(ordinary.status==='operation_review'&&!preservesFutureExerciseIntent(
        workspace.plans.find(p=>p.id===ordinary.proposal.sourcePlanId),ordinary.proposal.plan,ordinary.proposal.operation))
        return fail('SEPARATE_FUTURE_EXERCISE_INTENT_REVIEW_REQUIRED');
    if(ordinary.status==='operation_review'&&ordinary.proposal.plan.preferences?.exerciseIntents!==undefined){
        const next=ordinary.proposal.plan,choices=next.preferences.exerciseIntents;
        const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
        const audit=auditFutureExerciseIntent(choices,next.weeks.filter(w=>w.status==='planned'),EXERCISES);
        if(audit.status!=='future_exercise_intent_audited')return fail(audit.reason,audit);
        if(request.operation==='advance_continuous'){
            const proposal={...ordinary.proposal,transition:{...ordinary.proposal.transition,
                futureExerciseIntentAudit:audit,futureExerciseIntentRequest:structuredClone(request)}};
            ordinary={...ordinary,proposal,approvalFingerprint:await fingerprint(proposal)};
        }
    }
    if(request?.operation==='advance_continuous'&&ordinary.status==='operation_review'){
        const source=workspace.plans.find(p=>p.id===request.sourcePlanId);
        if(source?.continuous?.proposalSize!==undefined){
            const {reviewSizedCoachAppend}=await import('./coach-proposal-limits.mjs');
            const checked=reviewSizedCoachAppend(workspace,source,ordinary.proposal.plan,request);
            if(!['coach_sized_append_ready','coach_size_separate_phase_review'].includes(checked.status))
                return fail('COACH_PROPOSAL_SIZE_LIMIT',checked);
            const proposal={...ordinary.proposal,transition:{...ordinary.proposal.transition,
                relativeCoachReview:checked,relativeCoachRequest:structuredClone(request)}};
            return {...ordinary,proposal,approvalFingerprint:await fingerprint(proposal)};
        }
    }
    if(request?.operation==='swap_exercise'||request?.retentionMode!==undefined||ordinary.status!=='operation_unresolved'||
        !['PROTECTED_PROGRAMMING_CHANGED','OUTSIDE_SCOPE_OR_PREDECESSOR_DIFFERS','DOSE_REDUCTION_REQUIRES_REVIEW'].includes(ordinary.reason)||
        (!edits.has(request?.operation)&&!copies.has(request?.operation)))return ordinary;
    if(edits.has(request.operation)){
        const source=workspace.plans.find(p=>p.id===request.sourcePlanId);
        const scope=new Set(request.scopeWeekIds);
        const first=source?.weeks.findIndex(w=>scope.has(w.id))??-1;
        if(first<0||source.weeks.slice(first).some(w=>!scope.has(w.id)||w.status!=='planned'))return ordinary;
    }
    const retained=await reviewPlanOperationOnce(workspace,{...request,retentionMode:'constructive'});
    // A failed alternative never weakens the original refusal. Preserve
    // its stable reason for existing consumers and expose the second cause.
    if(retained.status==='operation_unresolved'){
        // When a reviewed finite catalog composition already satisfies the
        // exact recipe, a failed search for an improvement must not discard
        // it. Independently reconstruct the entire requested unissued
        // suffix with exact dose/roster reservations, just as the edit did.
        // This is a no-op proof, not a claim that a better plan was found.
        const source=workspace.plans.find(p=>p.id===request.sourcePlanId);
        if(['optimize','refresh'].includes(request.operation)&&!workspace.activeWorkout&&source&&
            !source.continuous&&!source.customCatalogSnapshots&&!source.archivedBlocks?.length&&
            request.recordConstructionRecipe===true&&request.targetPolicyVersion===source.policyVersion&&
            request.expectedPlanRevision===source.revision&&request.expectedWorkspaceRevision===workspace.revision&&
            request.construction?.kind==='automatic'&&
            source.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.reviewedPrescription&&e.prescription?.restAdjustment)))){
            const saved=await restoreSavedConstruction(source,request.construction.input.catalog);
            if(saved.status==='saved_construction_ready'&&same(saved.construction,request.construction)){
                const exact=structuredClone(source),scope=new Set(request.scopeWeekIds);
                for(const w of exact.weeks.filter(w=>scope.has(w.id)))
                    w.protectedSlotIds=[...new Set([...w.protectedSlotIds,...w.sessions.flatMap(s=>s.exercises.map(e=>e.slotId))])].sort(order);
                const replay=await reviewPlanOperationOnce({...workspace,plans:workspace.plans.map(p=>p.id===source.id?exact:p)},
                    {...request,retentionMode:'constructive'});
                const audited=source.weeks.filter(w=>scope.has(w.id));
                // NO_EXECUTABLE_OR_POLICY_CHANGE is reached only after
                // construction and executable equality. Audit the persisted
                // weeks independently, allowing ledger ordering alone.
                if(replay.status==='operation_unchanged'&&replay.reason==='NO_EXECUTABLE_OR_POLICY_CHANGE'&&
                    audited.length===scope.size&&audited.every(w=>{
                        const audit=auditFixedSwapWeek(w,request.construction.input.catalog);
                        return audit?.status==='pass'&&same(auditSorted(audit),auditSorted(w.audit));
                    }))
                    return {...replay,evidence:{...replay.evidence,kind:'reviewed_catalog_composition_reconstructed',
                        operation:request.operation,weekIds:audited.map(w=>w.id),exactExecutable:true,exactAudit:true,
                        recipeFingerprint:await fingerprint(source.constructionRecipe),improvementSearchUnresolved:true,preservedExistingPlan:true}};
                return {...ordinary,retentionAttempt:{reason:retained.reason,detail:retained.detail},
                    exactRetentionAttempt:{status:replay.status,reason:replay.reason,detail:replay.detail}};
            }
        }
        return {...ordinary,retentionAttempt:{reason:retained.reason,detail:retained.detail}};
    }
    if(retained.status==='operation_review'&&!preservesFutureExerciseIntent(
        workspace.plans.find(p=>p.id===retained.proposal.sourcePlanId),retained.proposal.plan,retained.proposal.operation))
        return fail('SEPARATE_FUTURE_EXERCISE_INTENT_REVIEW_REQUIRED');
    if(retained.status==='operation_review'&&retained.proposal.plan.preferences?.exerciseIntents!==undefined){
        const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
        const audit=auditFutureExerciseIntent(retained.proposal.plan.preferences.exerciseIntents,
            retained.proposal.plan.weeks.filter(w=>w.status==='planned'),EXERCISES);
        if(audit.status!=='future_exercise_intent_audited')return fail(audit.reason,audit);
    }
    return retained;
}


// The only preference-changing append is an explicit archived Auto Coach
// round transaction. It replays the complete materialization and completed
// actuals; it cannot be used by ordinary plans, or to clear engine fences.
function pendingLegacyQueue(workspace,source){
    return workspace.legacyLibraryStage?.batch?.results?.find(r=>r.continuousRehearsal===true&&
        r.newPlanId===source?.id&&r.candidate?.mode==='auto_coach'&&(r.candidate.queuedPreferences!==null||r.candidate.unchangedRenewal));
}
// Read-only migrated queue projection. The verified archived translation,
// not a screen-supplied preference object, is the owner of the next round.
export async function readMigratedQueuedPreferences(workspace,{expectedWorkspaceRevision,planId}={}){
    if(!validateWorkspace(workspace)||workspace.revision!==expectedWorkspaceRevision)
        return fail('QUEUED_PREFERENCE_VIEW_STALE');
    const source=workspace.plans.find(p=>p.id===planId);
    if(!source)return fail('STALE_OR_MISSING_SOURCE');
    const empty=()=>({status:'queued_preferences_ready',workspaceRevision:workspace.revision,
        planId,planRevision:source.revision,pending:null,mayApply:false});
    if(!source.legacyContinuousRehearsal||source.legacyQueuedRenewal)return empty();
    const record=pendingLegacyQueue(workspace,source),candidate=record?.candidate,marker=source.legacyContinuousRehearsal,
        queue=candidate?.queuedRenewalReview;
    if(candidate?.mode!=='auto_coach'||!validContinuous(source.continuous)||!workspace.legacyLibraryMaterialization||
        marker.activationBlocked!==true||marker.candidateFingerprint!==record.candidateFingerprint||
        marker.sourceFingerprint!==candidate.sourceFingerprint||marker.rawFingerprint!==candidate.rawFingerprint||
        queue?.status!=='queued_renewal_review'||queue.effectiveBoundary!=='next_round_only'||queue.mayApply!==false||
        !queue.preferenceManifest||await fingerprint(candidate.unchangedRenewal?.settings??candidate.queuedPreferences)!==queue.sourceQueueFingerprint)
        return fail('EXACT_ARCHIVED_QUEUE_REQUIRED');
    const {verifyLibraryMaterialization}=await import('./legacy-library-stage.mjs');
    if(!await verifyLibraryMaterialization(workspace))return fail('VERIFIED_CONTINUOUS_REHEARSAL_REQUIRED');
    return {status:'queued_preferences_ready',workspaceRevision:workspace.revision,planId,planRevision:source.revision,
        pending:{kind:candidate.unchangedRenewal?'unchanged_renewal':'migrated_preferences',
            effectiveBoundary:'next_round_only',sourceQueueFingerprint:queue.sourceQueueFingerprint,
            before:structuredClone(source.preferences),queued:structuredClone(queue.preferenceManifest),
            boundaryWeekId:source.weeks.at(-1).id,
            completedPlanWeeks:source.weeks.filter(w=>w.status==='completed').length,totalPlanWeeks:source.weeks.length,
            boundaryReached:source.weeks.every(w=>w.status==='completed')&&!workspace.activeWorkout,
            requiresBoundaryReview:true,requiresSeparateDoseConsent:true},mayApply:false};
}
// Bind the method-only distinction to the exact consumed queued recipe,
// not to a user-supplied boolean or an arbitrary manual progression row.
async function queuedPhaseMethodPreference(workspace,source,input,selection,appended){
    if(!selection||selection.fromPhase===selection.nextPhase||!source.legacyQueuedRenewal)return null;
    const record=pendingLegacyQueue(workspace,source),queue=record?.candidate?.queuedRenewalReview,
        consumed=source.legacyQueuedRenewal,recipe=source.constructionRecipe,method=queue?.construction?.input?.progressionMethod;
    if(queue?.status!=='queued_renewal_review'||!['double','dynamic','linear','ladder'].includes(method)||
        consumed.sourceQueueFingerprint!==queue.sourceQueueFingerprint||consumed.candidateFingerprint!==record.candidateFingerprint||
        source.preferences.progressionMethod!==method||recipe?.kind!=='automatic'||recipe.policyVersion!==source.policyVersion||
        !same(recipe.input,queue.construction.input)||recipe.inputFingerprint!==await fingerprint(recipe.input)||
        recipe.preferencesFingerprint!==await fingerprint(source.preferences)||recipe.catalogFingerprint!==queue.catalogFingerprint||
        queue.catalogFingerprint!==await fingerprint(input.catalog)||input.progressionMethod!==method||
        Object.keys(recipe.input.progressionOverrides??{}).length||Object.keys(input.progressionOverrides??{}).length||
        appended.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.prescription?.progressionSelection?.method!==method||
            e.prescription?.progressionSelection?.source!=='manual'||e.prescription?.progressionSelection?.reason!=='EXPLICIT_METHOD_RETAINED'))))
        return null;
    const {verifyLibraryMaterialization}=await import('./legacy-library-stage.mjs');
    if(!await verifyLibraryMaterialization(workspace))return null;
    return method;
}
async function reviewLegacyQueuedRoundOperation(workspace,request,source){
    if(workspace.activeWorkout||source.legacyQueuedRenewal!==undefined||
        request.targetPolicyVersion!==source.policyVersion||!workspace.legacyLibraryMaterialization)
        return fail('INACTIVE_MATERIALIZED_QUEUED_ROUND_REQUIRED');
    const {verifyLibraryMaterialization}=await import('./legacy-library-stage.mjs');
    if(!await verifyLibraryMaterialization(workspace))return fail('VERIFIED_CONTINUOUS_REHEARSAL_REQUIRED');
    const record=pendingLegacyQueue(workspace,source),candidate=record?.candidate,marker=source.legacyContinuousRehearsal;
    if(!candidate||!marker||marker.activationBlocked!==true||marker.candidateFingerprint!==record.candidateFingerprint||
        marker.sourceFingerprint!==candidate.sourceFingerprint||marker.rawFingerprint!==candidate.rawFingerprint)
        return fail('EXACT_ARCHIVED_QUEUE_REQUIRED');
    // An inactive rehearsal still requires exact provenance. An authorized
    // workspace must additionally carry its source-bound capability, not
    // merely an engineAuthority flag or a generic fresh genesis.
    if(workspace.engineAuthority!==undefined){
        const {verifyBrowserEngineAuthority}=await import('./browser-engine-authority.mjs');
        const authority=workspace.engineAuthority.kind==='fresh'?workspace.freshBackupAdoption?.legacyAuthority:workspace.engineAuthority;
        const capability=authority?.continuousCapability;
        if(capability?.renewalPolicy!=='reviewed-continuous-source-renewal-v2'||
            !capability.sources?.some(s=>s.planId===source.id&&s.candidateFingerprint===record.candidateFingerprint&&
                s.sourceQueueFingerprint===candidate.queuedRenewalReview?.sourceQueueFingerprint)||
            !await verifyBrowserEngineAuthority(workspace))return fail('EXACT_QUEUED_SOURCE_AUTHORITY_REQUIRED');
    }
    const {reviewQueuedRoundBoundary}=await import('./legacy-queued-renewal.mjs');
    const reviewed=await reviewQueuedRoundBoundary({candidate,workspace,expectedWorkspaceRevision:workspace.revision,
        asOf:request.asOf,userDirectedChanges:request.userDirectedChanges,includeExecutableCandidate:true});
    if(reviewed.status!=='queued_completed_boundary_review')return fail(reviewed.reason,reviewed.detail);
    const boundary=reviewed.proposal,programming=boundary.programming,executableCandidate=reviewed.executableCandidate;
    if(boundary.protectedConflicts.length||programming.status!=='queued_programming_continuity_review'||
        !programming.topologyReview.explicitlyReviewed||programming.predecessorAware.status!=='audited'||
        !executableCandidate||await fingerprint(executableCandidate)!==programming.predecessorAware.fingerprint)
        return fail('QUEUED_EXECUTABLE_CONTINUITY_REVIEW_REQUIRED',boundary);
    const {EXERCISES:currentCatalog}=await import('../modules/next-engine/exercise-db.js');
    const queue=candidate.queuedRenewalReview,manifest=queue.preferenceManifest;
    const catalog=await resolveExactCatalogRevision(currentCatalog,queue.catalogFingerprint,fingerprint);
    const baseline=source.weeks.findLast(w=>!['peak','recovery'].includes(w.phase)),exit=source.weeks.at(-1);
    if(!baseline||!catalog||
        source.preferences.reviewedDoseBounds?.length||source.preferences.reviewedStrengthContinuity!==undefined)
        return fail('QUEUED_OWNED_PREFERENCE_REVIEW_REQUIRED');
    const offset=planWeekHistory(source).length;
    const appended=executableCandidate.weeks.map((w,i)=>({...structuredClone(w),absoluteWeek:offset+i+1,
        id:source.id+':week:'+(offset+i+1),status:'planned',protectedSlotIds:[]}));
    if(!appended.length||appended.some(w=>w.prescriptionStatus!=='prescribed_for_review'||w.audit?.status!=='pass'||!bySlot(w)))
        return fail('QUEUED_EXECUTABLE_AUDIT_REQUIRED');
    const reviewedPairDoseChange=baseline.sessions.some(s=>s.executionGroups?.length)?'phase':false;
    const transition=reviewContinuousTransition({configuration:source.continuous,previous:exit,weeks:appended,
        userDirectedChanges:request.userDirectedChanges??[],reviewedPairDoseChange});
    if(transition.status!=='continuous_transition_ready')return fail(transition.reason,transition.detail);
    for(const w of appended){
        const conflict=checkProtection(exit,w,null,null,null,reviewedPairDoseChange)||checkProtection(baseline,w,null,null,null,reviewedPairDoseChange);
        if(conflict)return fail('PROTECTED_PROGRAMMING_CHANGED',{week:w.id,conflict});
        w.protectedSlotIds=[...new Set([...protectedSlots(exit),...protectedSlots(baseline)])].sort(order);
        const selections=inheritedSwapSelections(w,baseline,exit);
        if(selections.length)w.exerciseSwapSelections=selections;
        // No new amplifier may evade the ordinary suspension/carryover owner.
        if(w.sessions.some(s=>s.exercises.some(e=>e.prescription?.advancedTechnique)))
            return fail('QUEUED_AMPLIFIER_CARRYOVER_REVIEW_REQUIRED');
    }
    const rolling=appendContinuousWeeks(source,appended);
    if(rolling.status!=='history_ready')return fail('CONTINUOUS_HISTORY_UNRESOLVED',rolling);
    const diffs=appended.map(w=>summarize(baseline,w,catalog));
    if(diffs.some(d=>d.doseComparison?.status!=='dose_comparison_ready'))
        return fail('QUEUED_EXECUTABLE_DOSE_REVIEW_REQUIRED');
    const doseLossReview={baselineWeekId:baseline.id,baselineSets:baseline.audit.workingSets,
        weeks:diffs.map((d,i)=>({weekId:appended[i].id,phase:appended[i].phase,workingSets:d.proposedSets,
            losses:d.doseComparison.ledger.filter(x=>x.delta<0)}))};
    const preferenceReview={before:structuredClone(source.preferences),queued:structuredClone(manifest),
        sourceQueueFingerprint:queue.sourceQueueFingerprint};
    const preferenceFingerprint=await fingerprint(preferenceReview),doseLossFingerprint=await fingerprint(doseLossReview);
    const {schemaVersion:unused,sessionLimits,...fields}=structuredClone(manifest);
    const preferences={...structuredClone(source.preferences),...fields,sessionLimits,
        focus:Object.keys(manifest.musclePriorities).filter(m=>['high','specialization','primary'].includes(manifest.musclePriorities[m]))};
    if(sessionLimits.every(d=>d.maximumSeconds===sessionLimits[0].maximumSeconds))preferences.minutes=sessionLimits[0].maximumSeconds/60;
    else delete preferences.minutes;
    if(sessionLimits.every(d=>d.maxBarbellVisits===sessionLimits[0].maxBarbellVisits))preferences.barbellCap=sessionLimits[0].maxBarbellVisits;
    else delete preferences.barbellCap;
    const next={...structuredClone(source),revision:source.revision+1,preferences,weeks:rolling.weeks,
        ...(rolling.archivedBlocks.length?{archivedBlocks:rolling.archivedBlocks}:{}),
        legacyQueuedRenewal:{schemaVersion:1,sourceRound:boundary.sourceRound,sourceQueueFingerprint:queue.sourceQueueFingerprint,
            candidateFingerprint:record.candidateFingerprint,boundaryFingerprint:reviewed.reviewFingerprint,
            executableFingerprint:programming.predecessorAware.fingerprint,preferenceFingerprint,doseLossFingerprint,
            appendedWeekIds:appended.map(w=>w.id),activationBlocked:true}};
    const calendar=extendCalendar(source,next);
    if(calendar.status!=='calendar_ready')return fail('CONTINUOUS_CALENDAR_UNRESOLVED',calendar);
    if(calendar.calendar!==undefined)next.calendar=calendar.calendar;
    next.constructionRecipe=await captureConstructionRecipe(next,{kind:'automatic',input:{...queue.construction.input,catalog}});
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))
        return fail('INVALID_QUEUED_RESULT_WORKSPACE');
    return envelopeReview(workspace,request,source,next,diffs,null,{queuedRoundRequest:structuredClone(request),
        boundary,transition,preferenceReview,preferenceFingerprint,doseLossReview,doseLossFingerprint,
        requiresSeparateDoseConsent:true,activationBlocked:true});
}

// Audit the exact executable roster against the original persisted contract.
// Reconstruct every option from the catalog, not from the previous audit's
// actual totals. Boundaries, time, stock, fatigue, groups and ledger limits
// are the same; only the selected compatible exercise may change.
// splitVisits: {dayId: n} counts lifts split mid-workout (logged sets kept,
// the rest moved to a replacement). Each is still one visit of that day.
export function auditFixedSwapWeek(week,catalog,{splitVisits={}}={}){
    const limits=week.constructionLimits,policy=limits?.swapPolicy;
    if(limits?.schemaVersion!==1||!policy||week.audit?.status!=='pass'||
        !Array.isArray(limits.days)||!Array.isArray(policy.dayEquipment)||!Array.isArray(week.audit.ledgers))return null;
    const days=limits.days.map(d=>({id:d.dayId,maximumSeconds:d.maximumSeconds,
        // A raised day floor (light and short days get one more exercise) shapes
        // construction only; a user's own edit may still leave three on a day.
        overheadSeconds:d.overheadSeconds,minVisits:Number.isSafeInteger(d.minVisits)?Math.min(d.minVisits,3):d.minVisits,maxVisits:d.maxVisits+(Number.isSafeInteger(splitVisits[d.dayId])&&splitVisits[d.dayId]>0?splitVisits[d.dayId]:0),maxBarbellVisits:d.maxBarbellVisits,
        equipmentOverride:policy.dayEquipment.find(x=>x.dayId===d.dayId)?.equipment}));
    if(days.some(d=>!Array.isArray(d.equipmentOverride))||!same(days.map(d=>d.id),week.sessions.map(s=>s.dayId)))return null;
    const visits=week.sessions.flatMap(s=>s.exercises.map(e=>({
        id:e.slotId,dayId:s.dayId,exerciseId:e.exerciseId,role:e.prescription.role,
        requiredSets:e.sets,minimumVisitSets:e.sets,maximumSets:e.sets,
        activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds,restSeconds:e.prescription.restSeconds,
        ...(e.prescription.advancedTechnique?{techniqueType:e.prescription.advancedTechnique.type,
            techniquePhase:e.prescription.techniqueContext?.phase,techniqueExperience:e.prescription.techniqueContext?.experience}: {})
    })));
    // Original source already passed exclusive-family allocation. The
    // exact same-family replacement cannot introduce a new family, and
    // eligibility separately rejects a duplicate exercise in the session.
    const targets=week.audit.ledgers.filter(t=>!t.id.startsWith('fatigue.')&&!t.id.startsWith('window.'))
        .map(({id,min,preferred,max})=>({id,min,preferred,max,weight:1}));
    const compiled=catalogWeekContract({catalog,days,visits,targets,equipment:policy.equipment,
        excludedExerciseIds:policy.excludedExerciseIds,allowBodyweight:policy.allowBodyweight,
        allowSupersets:policy.allowSupersets,pairs:policy.pairs,recoveryBudgets:policy.recoveryBudgets,
        muscleWindowBudgets:policy.muscleWindowBudgets});
    if(compiled.status!=='ready_for_construction')return null;
    return auditConstructedWeek(compiled.contract,visits.map(v=>({optionId:v.id,sets:v.requiredSets})));
}
// F7: reconstruct the immediate unissued GZCLP stage only after the
// completed exposure earns it. The original recipe and locked prefix are
// independently replayed; a changed stage is not an arbitrary builder edit.
async function reviewEarnedGzclpStage(workspace,request,source,refusal){
    const q=request.trainingMax,earned=refusal.detail;
    if(q.reconstructEarnedStage!==true||q.action!=='advance'||refusal.reason!=='GZCLP_NEXT_STAGE_CONSTRUCTION_REQUIRED'||
        earned?.status!=='gzclp_review'||!['GZCLP_STAGE_ADVANCE_SAME_LOAD','GZCLP_APPROVED_CONSERVATIVE_RESET','GZCLP_HOLD_CAPACITY_OR_STOCK','GZCLP_HOLD_EFFORT_SHORTFALL','GZCLP_EARNED_INCREMENT'].includes(earned.reason)||
        workspace.activeWorkout||source.kind!=='cycle'||source.continuous||source.preferences.split!=='gzclp'||
        source.archivedBlocks?.length||source.customCatalogSnapshots||source.legacyContinuousRehearsal||source.legacyPercentageMigration||
        source.percentageRecalibrations?.length||source.peakEvent)return fail('GZCLP_EARNED_STAGE_SCOPE_REQUIRED');
    const targetIndex=source.weeks.findIndex(w=>w.blockId===q.blockId),target=source.weeks[targetIndex],
        prior=source.weeks.slice(0,targetIndex),suffix=source.weeks.slice(targetIndex);
    if(targetIndex<1||target.weekInBlock!==1||prior.at(-1).blockId!==q.predecessorBlockId||
        prior.some(w=>w.status!=='completed')||new Set(suffix.map(w=>w.blockId)).size!==suffix.length||
        suffix.some(w=>w.status!=='planned'||w.weekInBlock!==1||w.reviewedPairEdit||w.reviewedExerciseOrder||
            w.exerciseSwapSelections||w.sessions.some(d=>d.executionGroups?.length)||
            !w.sessions.every(d=>source.calendar?.entries.some(e=>e.weekId===w.id&&e.dayId===d.dayId&&e.status==='planned')))||
        (source.trainingMaxBases??[]).some(b=>suffix.slice(1).some(w=>w.blockId===b.blockId)))
        return fail('GZCLP_IMMEDIATE_UNISSUED_STAGE_SUFFIX_REQUIRED');
    const previous=bySlot(target)?.get(q.identity.slotId),protocol=previous?.exercise.prescription.percentageProtocol;
    if(!protocol||protocol.scheme!=='gzclp'||previous.exercise.exerciseId!==q.identity.exerciseId||
        protocol.stage===earned.nextStage||previous.exercise.protected||previous.exercise.userOwned||
        previous.exercise.reviewedPrescription||target.protectedSlotIds.includes(q.identity.slotId))
        return fail('GZCLP_UNEDITED_STAGE_ANCHOR_REQUIRED');
    const predecessor=prior.at(-1),oldDay=predecessor.sessions.find(d=>d.dayId===previous.dayId),
        oldEntry=source.calendar.entries.find(e=>e.weekId===predecessor.id&&e.dayId===oldDay?.dayId);
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const snapshot=(workspace.finishedWorkouts??[]).find(w=>w.workoutId===oldEntry?.workoutId),
        replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||!same(replay.state,snapshot))return fail('GZCLP_EARNED_STAGE_EXACT_REPLAY_REQUIRED');
    const receipts=workoutReceipts(replay.state),stored=(workspace.coachingReceipts??[]).filter(r=>r.workoutId===snapshot.workoutId);
    if(receipts.status!=='receipts_ready'||receipts.receipts.length!==stored.length||
        receipts.receipts.some(r=>!stored.some(x=>same(x,r))))return fail('GZCLP_EARNED_STAGE_EXACT_RECEIPTS_REQUIRED');
    const {reviewGymBinding}=await import('./gym-registry.mjs');
    const binding=reviewGymBinding(workspace,{...q.identity,...(q.identity.gymId.startsWith('unconfigured-training-v1')?{manualInventory:q.inventory}:{})});
    if(binding.status!=='gym_binding_ready'||!same(binding.binding.inventory,q.inventory))
        return fail('GZCLP_EXACT_RECONSTRUCTION_STOCK_REQUIRED');
    const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
    const saved=await restoreSavedConstruction(source,catalog);
    if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='automatic')
        return fail('GZCLP_EXACT_SAVED_RECIPE_REQUIRED',saved);
    const construction=structuredClone(saved.construction),phase=construction.input.phases.find(p=>p.id===q.blockId);
    const anchor=phase?.anchors?.find(a=>a.dayId===previous.dayId&&a.exerciseId===q.identity.exerciseId);
    if(phase?.id!==q.blockId||phase.weeks!==1||anchor?.percentage?.scheme!=='gzclp'||
        anchor.percentage.tier!==protocol.tier||anchor.percentage.stage!==protocol.stage)
        return fail('GZCLP_EXACT_STAGE_RECIPE_ANCHOR_REQUIRED');
    anchor.percentage.stage=earned.nextStage;anchor.sets=earned.nextSets;
    await planAhead(construction.input,{allowConstrainedReview:false});
    const built=planAutomaticCycle(construction.input,{allowConstrainedReview:false}),generated=built.proposal?.weeks;
    if(built.status!=='cycle_constructed_for_review'||generated?.length!==source.weeks.length)
        return fail('GZCLP_EARNED_STAGE_CONSTRUCTION_UNRESOLVED',built);
    // The completed weeks stay exactly as they were (only the target block is
    // replaced). A rebuild may shape their accessories differently, because
    // the Builder's day sizes are chosen across the whole cycle; what must not
    // change is any completed week's main lifts and stages, and every rebuilt
    // week must pass its own audit.
    const strengthRows=w=>w.sessions.map(s=>[s.dayId,s.exercises.filter(e=>e.prescription?.role?.endsWith('_strength'))
        .map(e=>[e.slotId,e.exerciseId,e.sets,e.prescription.percentageProtocol??null])]);
    const exactPrefix=prior.every((w,i)=>same(executable(w),executable(generated[i]))&&same(w.audit,generated[i].audit)&&
        same(w.constructionLimits,generated[i].constructionLimits));
    if(!exactPrefix&&prior.some((w,i)=>w.blockId!==generated[i].blockId||w.phase!==generated[i].phase||
        !same(strengthRows(w),strengthRows(generated[i]))||generated[i].audit?.status!=='pass'))
        return fail('GZCLP_COMPLETED_PREFIX_RECONSTRUCTION_CHANGED');
    const candidate={...structuredClone(generated[targetIndex]),id:target.id,status:'planned',protectedSlotIds:structuredClone(target.protectedSlotIds)};
    const beforeRows=bySlot(target),afterRows=bySlot(candidate),changed=afterRows?.get(q.identity.slotId);
    if(candidate.audit?.status!=='pass'||candidate.prescriptionStatus!=='prescribed_for_review'||!same(topology(target),topology(candidate))||
        changed?.exercise.prescription.percentageProtocol?.stage!==earned.nextStage||changed.exercise.sets!==earned.nextSets)
        return fail('GZCLP_EARNED_STAGE_AUDIT_REQUIRED');
    // Only the earned anchor may change percentage prescription. Other
    // explicit rows and already approved bases must remain byte-identical.
    for(const [id,row] of beforeRows){
        if(id===q.identity.slotId)continue;
        if((manual(row.exercise)||row.exercise.reviewedPrescription||row.exercise.prescription.restAdjustment||
            row.exercise.prescription.percentageProtocol||target.protectedSlotIds.includes(id))&&
            !same(row,afterRows.get(id)))return fail('GZCLP_PROTECTED_TARGET_ROW_CHANGED',id);
    }
    if([...afterRows].some(([id,row])=>id!==q.identity.slotId&&row.exercise.prescription.percentageProtocol&&!beforeRows.has(id)))
        return fail('GZCLP_UNREVIEWED_PERCENTAGE_ROW_ADDED');
    // A changed predecessor can affect the accessory allocation of later
    // planned blocks. Re-audit the entire suffix, never pre-approve another
    // stage or alter an existing percentage anchor or athlete-owned row.
    const later=[],suffixDiffs=[];
    for(const [i,old] of suffix.slice(1).entries()){
        const g=generated[targetIndex+i+1],proposed={...structuredClone(g),id:old.id,status:'planned',
            protectedSlotIds:structuredClone(old.protectedSlotIds)};
        if(g.audit?.status!=='pass'||g.prescriptionStatus!=='prescribed_for_review'||!same(topology(old),topology(g))||
            checkProtection(old,proposed))return fail('GZCLP_FUTURE_STAGE_PROTECTION_REQUIRED',old.id);
        const a=bySlot(old),b=bySlot(proposed);
        if([...a].some(([id,row])=>row.exercise.prescription.percentageProtocol&&!same(row,b.get(id)))||
            [...b].some(([id,row])=>row.exercise.prescription.percentageProtocol&&!a.has(id)))
            return fail('GZCLP_FUTURE_STAGE_ANCHOR_CHANGED',old.id);
        const diff=summarize(old,proposed,construction.input.catalog);
        if(diff.doseComparison?.status!=='dose_comparison_ready')return fail('GZCLP_FUTURE_STAGE_AUDIT_REQUIRED',old.id);
        later.push(proposed);suffixDiffs.push({weekId:old.id,...diff});
    }
    const next={...structuredClone(source),revision:source.revision+1,weeks:[...structuredClone(prior),candidate,...later]};
    next.constructionRecipe=await captureConstructionRecipe(next,construction);
    const reviewed=reviewTrainingMax({workspace,plan:next,request:q});
    if(reviewed.status!=='training_max_review'||reviewed.evidence?.nextStage!==earned.nextStage||
        reviewed.evidence?.nextLoad!==earned.nextLoad)return fail('GZCLP_EARNED_STAGE_REPLAY_REQUIRED',reviewed);
    const {reviewProtocolLoads}=await import('./percentage-prescription.mjs');
    const forecast=reviewProtocolLoads({protocol:changed.exercise.prescription.percentageProtocol,basis:reviewed.basis,
        identity:q.identity,planId:source.id,inventory:q.inventory,asOf:q.asOf});
    if(forecast.status!=='progression_review')return fail('GZCLP_EARNED_STAGE_EXACT_FORECAST_REQUIRED',forecast);
    next.trainingMaxBases=[...structuredClone(source.trainingMaxBases??[]),reviewed.basis];
    const diff=summarize(target,candidate,construction.input.catalog);
    if(diff.doseComparison?.status!=='dose_comparison_ready'||
        !validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))
        return fail('GZCLP_EARNED_STAGE_RESULT_INVALID');
    return envelopeReview(workspace,request,source,next,[diff,...suffixDiffs,{kind:'training_max',basis:reviewed.basis}],null,
        {trainingMax:reviewed,request:structuredClone(q),earnedStageReconstruction:{
            weekId:target.id,slotId:q.identity.slotId,fromStage:protocol.stage,toStage:earned.nextStage,
            previousSets:previous.exercise.sets,nextSets:changed.exercise.sets,doseReview:diff,futureWeekReviews:suffixDiffs,requiresExplicitApproval:true}});
}
// Personal continuous renewal deliberately retains the original athlete
// recipe for future evidence-based coaching. A new one-week productive
// round is not covered by that original block ID. Reconstruct its exact
// approved prescription from the durable audited round, not from a caller
// supplied replacement template or guessed recovery dose.
async function reviewIndependentPeakExit(workspace,request,source,{historicalReplay=false}={}){
    const refuse=detail=>fail('EXACT_INDEPENDENT_PEAK_EXIT_REQUIRED',detail),rotation=independentAuthoredRotationHistory(source);
    if(workspace.activeWorkout||!independentMaintenanceScope(source)||!source.calendar||source.calendar.mode!=='flexible'||
        source.continuous.proposalSize!==undefined||source.calendar.entries.some(e=>e.recoveredSkips?.length)||
        source.legacyContinuousRehearsal||source.legacyPercentageMigration||source.legacyQueuedRenewal||
        source.trainingMaxBases?.length||source.percentageRecalibrations?.length||pendingLegacyQueue(workspace,source)||
        !rotation?.atBoundary||rotation.rounds.length>=8||source.weeks.some(w=>w.status!=='completed')||
        request.targetPolicyVersion!==source.policyVersion||request.predecessorWeekId!==source.weeks.at(-1).id||
        Object.keys(request).some(k=>!['operation','sourcePlanId','expectedWorkspaceRevision','expectedPlanRevision',
            'targetPolicyVersion','predecessorWeekId','coachAction','asOf','construction'].includes(k)))return refuse('SCOPE');
    const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
    const saved=await restoreSavedConstruction(source,catalog);
    if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='explicit')return refuse('RECIPE');
    const selection=selectCoachPhase({plan:source,receipts:workspace.coachingReceipts,asOf:request.asOf,finishedWorkouts:workspace.finishedWorkouts});
    if(selection.status!=='phase_selection_ready'||!['independent-authored-peak-exit-v1','independent-authored-phase-rotation-v1'].includes(selection.policyVersion))return refuse(selection);
    const evidence=await exactOrdinaryMaintenanceEvidence(workspace,source,source.weeks);
    if(evidence)return refuse(evidence);
    // Reproduce every prior reviewed phase decision on its own historical
    // boundary, not simply trust equal dose or persisted hash strings.
    if(!historicalReplay)for(const round of rotation.decisionBlocks){
        const first=source.weeks.indexOf(round[0]),prefix=source.weeks.slice(0,first),
            decision=round[0].coachPhaseDecision??round[0].coachRecoveryDecision??round[0].coachMaintenanceDecision,
            revision=decision.nativeReplay?.sourcePlanRevision??decision.sourcePlanRevision;
        const boundary=independentHistoricalBoundary(source,revision,prefix);
        if(!boundary)return refuse('HISTORICAL_PHASE_LINEAGE');
        const ids=new Set(prefix.map(w=>w.id));
        boundary.calendar.entries=boundary.calendar.entries.filter(e=>ids.has(e.weekId));
        boundary.constructionRecipe=await captureConstructionRecipe(boundary,saved.construction);
        const projected={...structuredClone(boundary),revision:boundary.revision+1,
            weeks:[...structuredClone(prefix),...round.map(w=>({...structuredClone(w),status:'planned'}))]};
        const extended=extendCalendar(boundary,projected);
        if(extended.status!=='calendar_ready')return refuse('HISTORICAL_PHASE_CALENDAR');
        projected.calendar=extended.calendar;projected.constructionRecipe=await captureConstructionRecipe(projected,saved.construction);
        const historic={...workspace,plans:workspace.plans.map(p=>p.id===source.id?projected:p),
            finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.issuance?.planId!==source.id||ids.has(w.issuance.weekId)),
            coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.planId!==source.id||ids.has(r.weekId))};
        const historicalSaved={...saved,construction:{...saved.construction,preferences:structuredClone(boundary.preferences)}};
        const reconstruction={operation:'optimize',sourcePlanId:source.id,
            expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:projected.revision,targetPolicyVersion:source.policyVersion,
            construction:historicalSaved.construction,recordConstructionRecipe:true,scopeWeekIds:round.map(w=>w.id)};
        const replay=round[0].coachPhaseDecision?
            await reviewIndependentPeakExitReconstruction(historic,reconstruction,projected,historicalSaved,first,{historicalReplay:true}):
            await reviewRenewedPersonalReconstruction(historic,reconstruction,projected,historicalSaved);
        if(replay.status!=='operation_unchanged'||replay.evidence?.exactDecisionReplayed!==true)
            return refuse({reason:'HISTORICAL_PHASE_REPLAY',detail:replay.detail??replay.reason});
    }
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const inputs=await deriveBrowserRenewalInputs(source,catalog,request.construction?.input?.phases?.[0]?.id);
    if(inputs.status!=='renewal_inputs_ready'||!same(inputs.templates.review_next_phase,request.construction))return refuse('TEMPLATE');
    const live=liveCustomExerciseSnapshots(workspace,{includeIndependent:true})??[];
    if(source.customCatalogSnapshots.some(x=>{
        const current=live.find(v=>v.entry.id===x.entry.id),binding=reviewGymBinding(workspace,{slotId:'continuous:'+x.entry.id,exerciseId:x.entry.id});
        return !current||!same(current.definition,x.definition)||binding.status!=='gym_binding_ready'||
            !independentExerciseFitsGym(x.entry,workspace.gymRegistry?.gyms.find(g=>g.active&&g.id===binding.binding.gymId));
    }))return refuse('LIVE_DEFINITION_OR_GYM');
    // Compile the original reviewed multi-phase context, including
    // predecessor dose limits, under the requested new destination ID.
    // Only the selected exact phase is appended; no other weeks change.
    const destination=rotation.original[rotation.nextIndex],
        full=structuredClone(saved.construction.input),newBlock=request.construction.input.phases[0].id;
    full.phases[rotation.nextIndex]=structuredClone(request.construction.input.phases[0]);
    const built=planCycle(full),weeks=built.proposal?.weeks?.filter(w=>w.blockId===newBlock);
    if(built.status!=='cycle_constructed_for_review'||!weeks||weeks.length!==selection.weeks||
        source.weeks.length+weeks.length>ACTIVE_WEEK_LIMIT)return refuse(built.reason??'CONSTRUCTION');
    const appended=weeks.map((w,i)=>({...structuredClone(w),absoluteWeek:source.weeks.length+i+1,
        id:source.id+':week:'+(source.weeks.length+i+1),status:'planned',
        protectedSlotIds:structuredClone(destination[i].protectedSlotIds),
        exerciseSwapSelections:structuredClone(destination[i].exerciseSwapSelections??[])}));
    if(appended.some((w,i)=>!same(w.sessions,destination[i].sessions)||!same(w.audit,destination[i].audit)||
        w.audit.status!=='pass'||selection.fromPhase==='peak'&&w.audit.workingSets<=source.weeks.at(-1).audit.workingSets))
        return refuse('PRODUCTIVE_RESTORATION');
    const transition=reviewContinuousTransition({configuration:source.continuous,previous:source.weeks.at(-1),weeks:appended});
    if(transition.status!=='continuous_transition_ready')return refuse(transition);
    appended[0].coachPhaseDecision={policyVersion:'coach-phase-decision-v1',sourceWeekId:selection.sourceWeekId,
        evidenceWeekIds:selection.assessment.evidence.map(x=>x.weekId),fromPhase:selection.fromPhase,nextPhase:selection.nextPhase,asOf:request.asOf,
        nativeReplay:{sourcePlanRevision:source.revision,sourceRecipeFingerprint:await fingerprint(source.constructionRecipe),
            templateFingerprint:await fingerprint(request.construction)}};
    const next={...structuredClone(source),revision:source.revision+1,weeks:[...structuredClone(source.weeks),...appended]};
    const calendar=extendCalendar(source,next);
    if(calendar.status!=='calendar_ready')return refuse(calendar);
    next.calendar=calendar.calendar;next.constructionRecipe=await captureConstructionRecipe(next,saved.construction);
    if(!validPlannedCustomRows(next)||!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))return refuse('INVALID_RESULT');
    return envelopeReview(workspace,request,source,next,appended.map(w=>summarize(source.weeks.at(-1),w,saved.construction.input.catalog)),null,
        {...transition,phaseSelection:selection,coachPhaseRequest:structuredClone(request),customMaintenanceRequest:structuredClone(request),
            observedAdaptationCertified:true,mayAutoApply:false});
}
async function reviewIndependentPeakExitReconstruction(workspace,request,source,saved,first,{historicalReplay=false}={}){
    const refuse=detail=>fail('EXACT_INDEPENDENT_PEAK_EXIT_REPLAY_REQUIRED',detail);
    const round=source.weeks.slice(first),prefix=source.weeks.slice(0,first),d=round[0]?.coachPhaseDecision,native=d?.nativeReplay;
    if(workspace.activeWorkout||!native||saved.status!=='saved_construction_ready'||!same(saved.construction,request.construction)||
        request.recordConstructionRecipe!==true||request.targetPolicyVersion!==source.policyVersion||
        !same(request.scopeWeekIds,round.filter(w=>w.status==='planned').map(w=>w.id))||
        round.some(w=>w.status==='issued')||prefix.some(w=>w.status!=='completed'))return refuse('SCOPE');
    const boundary=independentHistoricalBoundary(source,native.sourcePlanRevision,prefix);
    if(!boundary)return refuse('LINEAGE');
    const ids=new Set(prefix.map(w=>w.id));
    boundary.calendar.entries=boundary.calendar.entries.filter(e=>ids.has(e.weekId));
    boundary.constructionRecipe=await captureConstructionRecipe(boundary,saved.construction);
    if(native.sourceRecipeFingerprint!==await fingerprint(boundary.constructionRecipe))return refuse('RECIPE');
    const historical={...workspace,plans:workspace.plans.map(p=>p.id===source.id?boundary:p),
        finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.issuance?.planId!==source.id||ids.has(w.issuance.weekId)),
        coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.planId!==source.id||ids.has(r.weekId))};
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const inputs=await deriveBrowserRenewalInputs(boundary,saved.construction.input.catalog,round[0].blockId);
    if(inputs.status!=='renewal_inputs_ready'||native.templateFingerprint!==await fingerprint(inputs.templates.review_next_phase))return refuse('TEMPLATE');
    const replay=await reviewIndependentPeakExit(historical,{operation:'advance_continuous',sourcePlanId:source.id,
        expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:boundary.revision,targetPolicyVersion:source.policyVersion,
        predecessorWeekId:prefix.at(-1).id,coachAction:'review_next_phase',asOf:d.asOf,construction:inputs.templates.review_next_phase},boundary,{historicalReplay});
    const rebuilt=replay.proposal?.plan;
    if(replay.status!=='operation_review'||!rebuilt||!same(rebuilt.weeks.slice(first),round.map(w=>({...w,status:'planned'}))))return refuse(replay.reason??'EXECUTION');
    return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,
        evidence:{kind:'independent_peak_exit_reconstructed',exactDecisionReplayed:true,roundWeeks:round.length}};
}
async function reviewRenewedPersonalReconstruction(workspace,request,source,saved){
    const failRound=detail=>fail('CUSTOM_CONTINUOUS_RECONSTRUCTION_REVIEW_REQUIRED',detail);
    const w=source.weeks.at(-1),prefix=source.weeks.slice(0,-1);
    const first=source.weeks.findIndex(p=>p.blockId===w.blockId),round=source.weeks.slice(first);
    if(round[0]?.coachPhaseDecision&&source.customCatalogSnapshots?.some(s=>s.schemaVersion===3))
        return reviewIndependentPeakExitReconstruction(workspace,request,source,saved,first);
    if(round[0]?.coachPhaseDecision)return reviewRenewedPersonalPhaseReconstruction(workspace,request,source,saved,first);
    if(independentMaintenanceScope(source)&&w.coachRecoveryDecision){
        const decision=w.coachRecoveryDecision,native=decision.nativeReplay,restoring=decision.action==='review_productive_restoration';
        if(workspace.activeWorkout||saved.status!=='saved_construction_ready'||!same(saved.construction,request.construction)||
            request.recordConstructionRecipe!==true||request.targetPolicyVersion!==source.policyVersion||
            request.coachAction!==undefined||request.exerciseSwap!==undefined||!same(request.scopeWeekIds,[w.id])||
            !prefix.length||prefix.some(p=>p.status!=='completed')||w.status!=='planned'||w.weekInBlock!==1||
            !native||!['review_recovery_week','review_productive_restoration'].includes(decision.action)||
            !same(decision.evidenceWeekIds,prefix.slice(-2).map(p=>p.id)))
            return failRound('EXACT_INDEPENDENT_RECOVERY_ROUND_REQUIRED');
        const evidence=await exactOrdinaryMaintenanceEvidence(workspace,source,prefix);
        if(evidence)return failRound(evidence);
        const boundary=independentHistoricalBoundary(source,native.sourcePlanRevision,prefix);
        if(!boundary)return failRound('EXACT_INDEPENDENT_NAME_LINEAGE_REQUIRED');
        boundary.calendar.entries=boundary.calendar.entries.filter(e=>e.weekId!==w.id);
        boundary.constructionRecipe=await captureConstructionRecipe(boundary,saved.construction);
        if(native.sourceRecipeFingerprint!==await fingerprint(boundary.constructionRecipe))
            return failRound('EXACT_INDEPENDENT_RECOVERY_RECIPE_REQUIRED');
        const historical={...workspace,plans:workspace.plans.map(p=>p.id===source.id?boundary:p)};
        const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
        const inputs=await deriveBrowserRenewalInputs(boundary,saved.construction.input.catalog,w.blockId);
        const constraints=restoring?inputs.restorationConstraints:inputs.recoveryConstraints;
        if(inputs.status!=='renewal_inputs_ready'||native.constraintsFingerprint!==await fingerprint(constraints))
            return failRound('EXACT_INDEPENDENT_RECOVERY_CONSTRAINTS_REQUIRED');
        const replay=await reviewPlanOperation(historical,{operation:'advance_continuous',sourcePlanId:source.id,
            expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:boundary.revision,targetPolicyVersion:source.policyVersion,
            predecessorWeekId:prefix.at(-1).id,coachAction:decision.action,asOf:decision.asOf,
            ...(restoring?{restorationConstraints:constraints}:{recoveryConstraints:constraints})});
        const rebuilt=replay.proposal?.plan;
        if(replay.status!=='operation_review'||!rebuilt||!same(rebuilt.weeks,source.weeks)||!same(rebuilt.calendar,source.calendar)||
            !same(rebuilt.constructionRecipe,{...source.constructionRecipe,preferencesFingerprint:await fingerprint(boundary.preferences)}))
            return failRound({reason:'EXACT_INDEPENDENT_RECOVERY_REPLAY_REQUIRED',replay:replay.reason??null});
        return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,
            evidence:{kind:'independent_recovery_round_reconstructed',weekId:w.id,workingSets:w.audit.workingSets,
                recoveryAction:decision.action,actualPredecessorVerified:true,exactDecisionReplayed:true}};
    }
    if(workspace.activeWorkout||source.archivedBlocks?.length||saved.status!=='saved_construction_ready'||
        !same(saved.construction,request.construction)||request.recordConstructionRecipe!==true||
        request.targetPolicyVersion!==source.policyVersion||request.coachAction!==undefined||
        request.exerciseSwap!==undefined||!same(request.scopeWeekIds,[w.id])||
        !prefix.length||prefix.some(p=>p.status!=='completed')||w.status!=='planned'||
        w.weekInBlock!==1||w.phase==='recovery'||w.coachPhaseDecision||
        prefix.some(p=>p.blockId===w.blockId)||
        w.coachRecoveryDecision&&w.coachRecoveryDecision.action!=='review_productive_restoration')
        return failRound('EXACT_UNISSUED_PRODUCTIVE_ROUND_REQUIRED');
    if(independentMaintenanceScope(source)){
        const evidence=await exactOrdinaryMaintenanceEvidence(workspace,source,prefix);
        if(evidence)return failRound(evidence);
        if(w.coachMaintenanceDecision){
            const d=w.coachMaintenanceDecision,bridge=d.action==='review_evidence_maintenance',baseline=prefix.at(-1);
            if(!['review_maintain_structure','review_evidence_maintenance'].includes(d.action)||
                d.sourceWeekId!==baseline.id||!same(d.evidenceWeekIds,(bridge?prefix.slice(-1):prefix.slice(-2)).map(x=>x.id)))
                return failRound('EXACT_INDEPENDENT_MAINTENANCE_DECISION_REQUIRED');
            const boundary=independentHistoricalBoundary(source,d.sourcePlanRevision,prefix);
            if(!boundary)return failRound('EXACT_INDEPENDENT_NAME_LINEAGE_REQUIRED');
            boundary.calendar.entries=boundary.calendar.entries.filter(e=>e.weekId!==w.id);
            boundary.constructionRecipe=await captureConstructionRecipe(boundary,saved.construction);
            if(d.sourceRecipeFingerprint!==await fingerprint(boundary.constructionRecipe))
                return failRound('EXACT_INDEPENDENT_MAINTENANCE_RECIPE_REQUIRED');
            const historical={...workspace,plans:workspace.plans.map(p=>p.id===source.id?boundary:p)};
            const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
            const inputs=await deriveBrowserRenewalInputs(boundary,saved.construction.input.catalog,w.blockId);
            const template=inputs.templates?.[d.action];
            if(inputs.status!=='renewal_inputs_ready'||!template||d.templateFingerprint!==await fingerprint(template))
                return failRound('EXACT_INDEPENDENT_MAINTENANCE_TEMPLATE_REQUIRED');
            const replay=await reviewPlanOperation(historical,{operation:'advance_continuous',sourcePlanId:source.id,
                expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:boundary.revision,targetPolicyVersion:source.policyVersion,
                predecessorWeekId:baseline.id,coachAction:d.action,asOf:d.asOf,construction:template});
            const rebuilt=replay.proposal?.plan;
            if(replay.status!=='operation_review'||!rebuilt||!same(rebuilt.weeks,source.weeks)||!same(rebuilt.calendar,source.calendar)||
                !same(rebuilt.constructionRecipe,{...source.constructionRecipe,preferencesFingerprint:await fingerprint(boundary.preferences)}))
                return failRound({reason:'EXACT_INDEPENDENT_MAINTENANCE_REPLAY_REQUIRED',replay:replay.reason??null});
            return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,
                evidence:{kind:'renewed_personal_round_reconstructed',weekId:w.id,workingSets:w.audit.workingSets,
                    completedPrefix:prefix.length,recipeUnchanged:true,actualPredecessorVerified:true,exactDecisionReplayed:true}};
        }
    }
    const catalog=saved.construction.input.catalog,baseline=prefix.findLast(p=>p.phase!=='recovery');
    if(!baseline||baseline.phase!==w.phase||baseline.audit.workingSets!==w.audit.workingSets||
        !same(baseline.protectedSlotIds,w.protectedSlotIds))return failRound('PRODUCTIVE_PREDECESSOR_REQUIRED');
    // The reviewed round owns its current group intent (including a later
    // user-authorized unpair); predecessor comparison protects identities
    // and prescriptions, not a stale group choice or exercise order.
    const a=bySlot(baseline),b=bySlot(w);
    if(!a||!b||a.size!==b.size||[...a].some(([id,row])=>!b.has(id)||!same(row,b.get(id))))
        return failRound('EXACT_PRODUCTIVE_ROWS_REQUIRED');
    const normalized=audit=>audit?{...audit,ledgers:[...audit.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
    for(const old of source.weeks){
        const check=auditFixedSwapWeek(old,catalog);
        if(!check||check.status!=='pass'||!same(normalized(check),normalized(old.audit)))
            return failRound({reason:'RENEWED_ROUND_AUDIT_MISMATCH',weekId:old.id});
    }
    const limits=w.constructionLimits,policy=limits.swapPolicy;
    const days=w.sessions.map(s=>{const cap=limits.days.find(x=>x.dayId===s.dayId);
        return {id:s.dayId,...(s.intent!==undefined?{intent:s.intent}:{}),maximumSeconds:cap.maximumSeconds,
            overheadSeconds:cap.overheadSeconds,minVisits:cap.minVisits,maxVisits:cap.maxVisits,maxBarbellVisits:cap.maxBarbellVisits,
            equipmentOverride:structuredClone(policy.dayEquipment.find(x=>x.dayId===s.dayId).equipment)};});
    const visits=w.sessions.flatMap(s=>s.exercises.map(e=>({id:e.slotId,dayId:s.dayId,exerciseId:e.exerciseId,
        role:e.prescription.role,requiredSets:e.sets,minimumVisitSets:e.sets,maximumSets:e.sets,
        activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds,restSeconds:e.prescription.restSeconds})));
    if(w.sessions.some(s=>s.exercises.some(e=>e.prescription.advancedTechnique||e.prescription.percentageProtocol||
        e.prescription.strengthScheme||e.prescription.straightCurve||e.prescription.legacyAdvancedProgression||
        e.prescription.legacyPercentageReference)))return failRound('SPECIALIZED_ROUND_REVIEW_REQUIRED');
    const bounds=w.audit.ledgers.filter(t=>!t.id.startsWith('fatigue.')&&!t.id.startsWith('window.'))
        .map(({id,min,preferred,max})=>({id,min,preferred,max,weight:1}));
    const rebuilt=planCycle({policyVersion:'explicit-phase-curves-v1',catalog,equipment:policy.equipment,
        excludedExerciseIds:policy.excludedExerciseIds,allowBodyweight:policy.allowBodyweight,allowSupersets:policy.allowSupersets,
        athleteDoseBounds:bounds,predecessorWeek:baseline,
        retentionWeeks:[{...structuredClone(w),protectedSlotIds:[...b.keys()].sort(order)}],
        phases:[{id:w.blockId,phase:w.phase,weeks:1,days,visits,pairs:structuredClone(policy.pairs??[]),
            recoveryBudgets:structuredClone(policy.recoveryBudgets??[]),muscleWindowBudgets:structuredClone(policy.muscleWindowBudgets??[]),
            doseCurve:{entryPermille:1000,exitPermille:1000},minimumWorkingSets:w.audit.workingSets,maximumWorkingSets:w.audit.workingSets,
            minimumPreviousSetRatioPermille:1000,maximumPreviousSetRatioPermille:1000,automaticTechniques:false}]});
    const next=rebuilt.proposal?.weeks?.[0];
    if(rebuilt.status!=='cycle_constructed_for_review'||!next||!same(next.sessions,w.sessions)||
        !same(normalized(auditFixedSwapWeek({...w,sessions:next.sessions},catalog)),normalized(w.audit)))
        return failRound({reason:'RENEWED_ROUND_RECONSTRUCTION_MISMATCH',construction:rebuilt.status,detail:rebuilt.reason??null});
    // This exact maintenance/restoration contract has no justified new
    // dose or prescription change. Do not create a revision-only commit
    // or rebind the original renewal recipe to a reduced recovery round.
    return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,
        evidence:{kind:'renewed_personal_round_reconstructed',weekId:w.id,workingSets:w.audit.workingSets,
            completedPrefix:prefix.length,recipeUnchanged:true}};
}
// Multi-week renewed phase reconstruction must use the original actual
// boundary, not the current week or a reduced recovery prescription. The
// original saved automatic recipe is retained across renewals. Re-run the
// same evidence-driven phase review against a read-only historical slice,
// then require exact executable and audit equality for the entire round.
// This supports an unchanged reviewed phase, not a new programming intent.
// Shared protection authority for actual renewal and historical replay.
// Only a verified phase-specific personal row may differ from its source.
function reviewedPersonalPhaseProtection(prior,baseline,w,history,catalog,queuedMethod,reviewedPairDoseChange,customRecoveryAction,personalStrength){
    const restorePersonal=personalStrength&&prior.phase==='peak'&&w.phase==='hypertrophy_accumulation';
    const protectedPrior=restorePersonal?{...prior,protectedSlotIds:prior.protectedSlotIds.filter(id=>{
        const row=bySlot(prior).get(id),productive=bySlot(baseline).get(id);
        return !(row&&productive&&row.dayId===productive.dayId&&isPersonalSelection(row.exercise,prior)&&
            reviewedPersonalStrengthRow(productive.exercise,baseline,row.exercise,prior,
                history.filter(x=>x.blockId===prior.blockId).length,catalog.find(e=>e.id===row.exercise.exerciseId))&&
            isPersonalSelection(productive.exercise,baseline));
    })}:prior;
    return checkProtection(protectedPrior,w,null,null,queuedMethod,reviewedPairDoseChange,customRecoveryAction,personalStrength)||
        checkProtection(baseline,w,null,null,queuedMethod,reviewedPairDoseChange,customRecoveryAction,personalStrength);
}
async function reviewRenewedPersonalPhaseReconstruction(workspace,request,source,saved,first){
    const refuse=detail=>fail('CUSTOM_CONTINUOUS_RECONSTRUCTION_REVIEW_REQUIRED',detail);
    const prefix=source.weeks.slice(0,first),round=source.weeks.slice(first),decision=round[0]?.coachPhaseDecision;
    const scope=round.filter(w=>w.status==='planned').map(w=>w.id);
    const samePhase=source.preferences.goal==='hypertrophy'&&decision?.fromPhase==='hypertrophy_accumulation'&&decision.nextPhase==='hypertrophy_accumulation';
    const crossPhase=source.preferences.goal==='powerbuilding'&&
        [['hypertrophy_accumulation','strength_accumulation'],['strength_accumulation','peak'],['peak','hypertrophy_accumulation']]
            .some(([a,b])=>decision?.fromPhase===a&&decision.nextPhase===b);
    if(workspace.activeWorkout||source.archivedBlocks?.length||!prefix.length||
        saved.status!=='saved_construction_ready'||saved.construction.kind!=='automatic'||
        !same(saved.construction,request.construction)||request.recordConstructionRecipe!==true||
        request.targetPolicyVersion!==source.policyVersion||request.coachAction!==undefined||request.exerciseSwap!==undefined||
        !scope.length||!Array.isArray(request.scopeWeekIds)||!request.scopeWeekIds.length||
        !same(request.scopeWeekIds,scope.slice(scope.indexOf(request.scopeWeekIds[0])))||
        prefix.some(w=>w.status!=='completed')||round.some(w=>w.status==='issued'||w.phase!==decision?.nextPhase)||
        !(samePhase||crossPhase)||source.continuous.permissions.phase!==true)
        return refuse('EXACT_REVIEWED_PHASE_SUFFIX_REQUIRED');
    const catalog=saved.construction.input.catalog,prior=prefix.at(-1);
    if(decision.sourceWeekId!==prior.id||!same(decision.evidenceWeekIds,prefix.slice(-2).map(w=>w.id)))
        return refuse('EXACT_PHASE_EVIDENCE_BOUNDARY_REQUIRED');
    const normalized=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
    for(const old of source.weeks){
        const audit=auditFixedSwapWeek(old,catalog);
        if(!audit||audit.status!=='pass'||!same(normalized(audit),normalized(old.audit)))
            return refuse({reason:'RENEWED_PHASE_AUDIT_MISMATCH',weekId:old.id});
    }
    // Derive a transient boundary plan from verified durable bytes. This
    // is not a persisted revision, migration, history edit or issuance.
    const boundary={...structuredClone(source),weeks:structuredClone(prefix)};
    if(boundary.calendar)boundary.calendar.entries=boundary.calendar.entries.filter(e=>prefix.some(w=>w.id===e.weekId));
    boundary.constructionRecipe=await captureConstructionRecipe(boundary,saved.construction);
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const inputs=await deriveBrowserRenewalInputs(boundary,catalog,round[0].blockId);
    if(inputs.status!=='renewal_inputs_ready'||!inputs.templates.review_next_phase)return refuse('RENEWED_PHASE_TEMPLATE_REQUIRED');
    // Only real receipts/workouts from the original completed boundary
    // enter selection. Later observations cannot retroactively authorize it.
    const prefixIds=new Set(prefix.map(w=>w.id));
    const evidenceWorkspace={...workspace,
        coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.planId!==source.id||prefixIds.has(r.weekId)),
        finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.issuance?.planId!==source.id||prefixIds.has(w.issuance.weekId)),
        plans:workspace.plans.map(p=>p.id===source.id?boundary:p)};
    const compiled=compileCoachPhase({plan:boundary,receipts:evidenceWorkspace.coachingReceipts,asOf:decision.asOf,
        template:inputs.templates.review_next_phase.input,finishedWorkouts:evidenceWorkspace.finishedWorkouts});
    if(compiled.status!=='phase_compiled'||compiled.evidence.weeks!==round.length)
        return refuse({reason:'RENEWED_PHASE_EVIDENCE_REPLAY_REQUIRED',detail:compiled.reason??null});
    const baseline=decision.fromPhase==='peak'?
        prefix.find(w=>w.id===compiled.evidence.productiveAnchorWeekId):prior;
    if(!baseline||baseline.status!=='completed'||['peak','recovery'].includes(baseline.phase)||
        crossPhase&&(prior.sessions.some(s=>s.executionGroups?.length)||baseline.sessions.some(s=>s.executionGroups?.length))&&
            !(prior.reviewedPairEdit===true&&baseline.reviewedPairEdit===true))
        return refuse('RENEWED_PHASE_PRODUCTIVE_BASELINE_REQUIRED');
    const input={...compiled.input,predecessorWeek:baseline,
        ...(samePhase?{retainProtectedPredecessor:true}:{}),
        ...(baseline.sessions.some(s=>s.executionGroups?.length)?{carryPairPredecessor:true}:{})};
    const personalStrength=crossPhase?{weeks:round.length,catalog}:null;
    await planAhead(input,crossPhase?{personalPhaseSource:baseline}:{});
    const replay=planAutomaticCycle(input,crossPhase?{personalPhaseSource:baseline}:{});
    const weeks=replay.proposal?.weeks;
    if(replay.status!=='cycle_constructed_for_review'||weeks?.length!==round.length||
        auditCoachPhase(weeks,compiled.evidence,baseline).status!=='phase_audit_pass')
        return refuse({reason:'RENEWED_PHASE_CONSTRUCTION_REPLAY_REQUIRED',detail:replay.reason??null});
    for(const [i,w] of round.entries()){
        if(!same(w.sessions,weeks[i].sessions)||!same(normalized(w.audit),normalized(weeks[i].audit))||
            !same(w.constructionLimits,weeks[i].constructionLimits)||
            reviewedPersonalPhaseProtection(prior,baseline,w,prefix,catalog,null,'phase',false,personalStrength))
            return refuse({reason:'RENEWED_PHASE_EXECUTABLE_REPLAY_MISMATCH',weekId:w.id});
    }
    return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,
        evidence:{kind:'renewed_personal_phase_reconstructed',weekIds:[...request.scopeWeekIds],roundWeeks:round.length,
            workingSets:round.map(w=>w.audit.workingSets),completedPrefix:prefix.length,recipeUnchanged:true,
            phase:decision.nextPhase,productiveBaselineWeekId:baseline.id}};
}
// Optional generation decorates a successful, independently audited roster
// without changing a single row, moving an exercise, adding time credit to
// a serial sequence, or claiming that an otherwise infeasible plan fits.
// Prefer adjacent ordinary isolation visits. If no compatible candidate
// exists, retain the successful original and disclose zero generated pairs.
function reviewGeneratedPairs(week,catalog,kind){
    if(!['ordered_sequence','superset'].includes(kind))return null;
    const policy=week.constructionLimits?.swapPolicy,defs=new Map(catalog.map(e=>[e.id,e]));
    if(!policy||kind==='superset'&&policy.allowSupersets!==true||
        week.sessions.some(s=>s.executionGroups?.length)||policy.pairs?.length)return null;
    const auditBytes=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
    const before=auditFixedSwapWeek(week,catalog);
    if(!before||before.status!=='pass'||!same(auditBytes(before),auditBytes(week.audit)))return null;
    const candidate=structuredClone(week),pairs=[];
    const eligible=e=>!defs.get(e.exerciseId)?.custom&&e.prescription.role==='hypertrophy_isolation'&&!manual(e)&&
        !e.prescription.advancedTechnique&&!e.prescription.techniqueContext&&!e.prescription.percentageProtocol&&
        !e.prescription.legacyAdvancedProgression&&!e.prescription.legacyPercentageReference&&
        !e.prescription.restAdjustment&&!week.protectedSlotIds?.includes(e.slotId);
    for(const s of candidate.sessions){
        const groups=[];
        for(let i=0;i+1<s.exercises.length;i++){
            const a=s.exercises[i],b=s.exercises[i+1];
            if(!eligible(a)||!eligible(b))continue;
            const pair={id:s.dayId+':generated-pair:'+i,kind,optionIds:[a.slotId,b.slotId],
                ...(kind==='superset'?{transitionSeconds:15}:{})};
            const visits=[a,b].map(e=>({id:e.slotId,exerciseId:e.exerciseId,dayId:s.dayId,
                role:e.prescription.role,requiredSets:e.sets,maximumSets:e.sets,activeSeconds:e.activeSeconds,
                restSeconds:e.prescription.restSeconds,barbell:defs.get(e.exerciseId)?.flags?.barbell}));
            if(validateCatalogPairs({pairs:[pair],allowSupersets:policy.allowSupersets},visits,defs).status!=='pairs_ready')continue;
            const compiled=normalizePairs([pair],visits);
            if(compiled.status!=='pairs_ready')continue;
            pairs.push(pair);groups.push(compiled.pairs[0]);i++;
        }
        if(groups.length)s.executionGroups=groups;
    }
    if(!pairs.length)return null;
    candidate.constructionLimits.swapPolicy.pairs=pairs;
    const after=auditFixedSwapWeek(candidate,catalog);
    if(!after||after.status!=='pass'||after.workingSets!==before.workingSets||
        !same(auditBytes(after).ledgers,auditBytes(before).ledgers)||
        after.days.some((d,i)=>d.seconds>before.days[i].seconds||
            kind==='ordered_sequence'&&d.seconds!==before.days[i].seconds))return null;
    candidate.audit=after;candidate.reviewedPairEdit=true;
    return candidate;
}
// Athlete-owned week-local ordering of ordinary isolation exercises.
const orderEditable=e=>e&&e.prescription?.role==='hypertrophy_isolation'&&!e.prescription.advancedTechnique&&
    !e.prescription.percentageProtocol&&!e.prescription.legacyPercentageReference&&!e.prescription.legacyAdvancedProgression;
// A stored week's audit is checked against its re-audit apart from what each
// ledger counts, which a changed credit rule moves without anything the lifter
// did (the seated cable row's lat credit, Dec 30); every bound and status holds.
const auditSorted=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
// The generated row must be byte-equivalent to the original reference
// prescription (or already retained exactly). Only the saved rest choice
// may be carried over. Independently re-audit both the source and result.
function retainExactPersonalRest(old,candidate,catalog,{continuousMethodRest=false}={}){
    const sourceAudit=auditFixedSwapWeek(old,catalog);
    if(!sourceAudit||sourceAudit.status!=='pass'||!same(auditSorted(sourceAudit),auditSorted(old.audit)))return null;
    const next=structuredClone(candidate);
    for(const day of old.sessions)for(const row of day.exercises){
        if(!row.prescription?.restAdjustment)continue;
        if(!validReviewedRest(row.prescription)&&!(continuousMethodRest&&validReviewedPersonalMethodRest(old,row)))return null;
        const targetDay=next.sessions.find(d=>d.dayId===day.dayId);
        const target=targetDay?.exercises.find(e=>e.slotId===row.slotId);
        if(!target||!same(day.executionGroups??[],targetDay.executionGroups??[]))return null;
        if(same(target,row))continue;
        const base=structuredClone(row);
        base.prescription.restSeconds=base.prescription.restAdjustment.referenceSeconds;
        delete base.prescription.restAdjustment;
        if(!same(target,base))return null;
        target.prescription=structuredClone(row.prescription);
    }
    const audit=auditFixedSwapWeek(next,catalog);
    if(!audit||audit.status!=='pass'||audit.workingSets!==candidate.audit.workingSets||
        !same(auditSorted(audit).ledgers,auditSorted(candidate.audit).ledgers))return null;
    next.audit=audit;
    return next;
}
// Reconstruct a finite, same-dose personal prescription from the independently
// generated reference row. Replaying the original policy must reproduce every
// byte of the saved authored row; this is not permission to carry arbitrary
// manual rows or to expand a non-suffix reconstruction into future weeks.
// Reconstruct only the reviewed finite, ordinary sequential group around
// a personal method-owned row, before replaying that row's prescription.
// This is an exact fixed-roster audit, not a constructive suffix expansion.
// Other groups must already match the independent construction.
function retainExactPersonalMethodSequence(old,candidate,catalog){
    if(old.reviewedPairEdit!==true||!old.sessions.some(s=>s.exercises.some(e=>
        e.exerciseId.startsWith('custom:')&&e.reviewedPrescription?.method!==undefined)))return candidate;
    const sourceAudit=auditFixedSwapWeek(old,catalog);
    if(!sourceAudit||sourceAudit.status!=='pass'||!same(auditSorted(sourceAudit),auditSorted(old.audit)))return null;
    const next=structuredClone(candidate),policy=next.constructionLimits?.swapPolicy,
        sourcePolicy=old.constructionLimits?.swapPolicy;
    if(!policy||!sourcePolicy||policy.allowSupersets!==sourcePolicy.allowSupersets)return null;
    const spec=g=>({id:g.id,kind:g.kind,optionIds:[...g.optionIds],
        ...(g.kind==='superset'?{transitionSeconds:g.schedule?.transitionSeconds}:{})});
    const groups=old.sessions.flatMap(s=>s.executionGroups??[]);
    const expected=groups.map(spec),sortPairs=ps=>[...ps].sort((a,b)=>order(a.id,b.id));
    if(!same(sortPairs(expected),sortPairs(sourcePolicy.pairs??[])))return null;
    const originalGroups=next.sessions.flatMap(s=>s.executionGroups??[]);
    if(!same(sortPairs(originalGroups.map(spec)),sortPairs(policy.pairs??[])))return null;
    if(originalGroups.some(g=>!groups.some(x=>same(x,g))))return null;
    const defs=new Map(catalog.map(e=>[e.id,e]));
    for(const day of old.sessions){
        const target=next.sessions.find(s=>s.dayId===day.dayId);
        if(!target)return null;
        for(const g of day.executionGroups??[]){
            if((target.executionGroups??[]).some(x=>same(x,g)))continue;
            const members=g.optionIds.map(id=>day.exercises.find(e=>e.slotId===id));
            const rebuilt=g.optionIds.map(id=>target.exercises.find(e=>e.slotId===id));
            if(!['ordered_sequence','superset'].includes(g.kind)||
                (g.kind==='ordered_sequence'?g.schedule!==null:!g.schedule)||members.length!==2||
                members.some((e,i)=>!e||!rebuilt[i]||e.exerciseId!==rebuilt[i].exerciseId||
                    e.sets!==rebuilt[i].sets||e.activeSeconds!==rebuilt[i].activeSeconds||
                    e.setupSeconds!==rebuilt[i].setupSeconds||e.prescription.restSeconds!==rebuilt[i].prescription.restSeconds||
                    e.prescription.role!=='hypertrophy_isolation'||e.prescription.advancedTechnique||
                    e.prescription.percentageProtocol||e.prescription.legacyAdvancedProgression||
                    e.prescription.legacyPercentageReference||e.prescription.strengthScheme||e.prescription.straightCurve||
                    e.prescription.restAdjustment||e.prescription.owner==='manual'||e.sets<2)||
                !members.some(e=>e.exerciseId.startsWith('custom:')&&e.reviewedPrescription?.method!==undefined)||
                (target.executionGroups??[]).some(x=>x.optionIds.some(id=>g.optionIds.includes(id))))return null;
            const visits=rebuilt.map(e=>({id:e.slotId,dayId:target.dayId,exerciseId:e.exerciseId,role:e.prescription.role,
                requiredSets:e.sets,maximumSets:e.sets,activeSeconds:e.activeSeconds,
                restSeconds:e.prescription.restSeconds,barbell:defs.get(e.exerciseId)?.flags?.barbell}));
            const compiled=normalizePairs([spec(g)],visits);
            if(compiled.status!=='pairs_ready'||!same(compiled.pairs[0],g)||
                validateCatalogPairs({pairs:[spec(g)],allowSupersets:policy.allowSupersets},visits,defs).status!=='pairs_ready')return null;
            const [a,b]=rebuilt;
            target.exercises=target.exercises.filter(e=>e.slotId!==b.slotId);
            target.exercises.splice(target.exercises.findIndex(e=>e.slotId===a.slotId)+1,0,b);
            target.executionGroups=[...(target.executionGroups??[]),compiled.pairs[0]];
        }
        if(!same(sortPairs(day.executionGroups??[]),sortPairs(target.executionGroups??[])))return null;
        if(!same(day.exercises.map(e=>e.slotId),target.exercises.map(e=>e.slotId))){
            // Removing a reviewed pair does not undo the explicit order
            // established by its author. In a now-ungrouped day, recover
            // only an exact single pair-editor move involving a retained
            // method-owned ordinary personal row. Do not carry arbitrary
            // order, unrelated groups, or altered working prescriptions.
            if(day.executionGroups?.length||target.executionGroups?.length||
                day.exercises.length!==target.exercises.length)return null;
            const sourceOrder=day.exercises.map(e=>e.slotId),baseOrder=target.exercises.map(e=>e.slotId);
            if(!same([...sourceOrder].sort(order),[...baseOrder].sort(order)))return null;
            const eligible=e=>e&&e.sets>=2&&e.prescription.role==='hypertrophy_isolation'&&
                !e.prescription.advancedTechnique&&!e.prescription.percentageProtocol&&!e.prescription.legacyAdvancedProgression&&
                !e.prescription.legacyPercentageReference&&!e.prescription.strengthScheme&&!e.prescription.straightCurve&&
                !e.prescription.restAdjustment&&e.prescription.owner!=='manual'&&!e.prescription.techniqueContext&&
                !Object.values(e.prescription.ownership??{}).includes('user');
            const owned=e=>e.exerciseId.startsWith('custom:')&&e.reviewedPrescription?.method!==undefined;
            const matches=day.exercises.some((a,i)=>{
                const b=day.exercises[i+1];
                if(!eligible(a)||!eligible(b)||!owned(a)&&!owned(b))return false;
                const pair=[a,b],rows=pair.map(e=>target.exercises.find(t=>t.slotId===e.slotId));
                if(pair.some((e,j)=>!rows[j]||e.exerciseId!==rows[j].exerciseId||e.sets!==rows[j].sets||
                    e.activeSeconds!==rows[j].activeSeconds||e.setupSeconds!==rows[j].setupSeconds||
                    e.prescription.restSeconds!==rows[j].prescription.restSeconds))return false;
                const moved=baseOrder.filter(id=>id!==b.slotId);
                moved.splice(moved.indexOf(a.slotId)+1,0,b.slotId);
                return same(moved,sourceOrder);
            });
            if(!matches)return null;
            const byId=new Map(target.exercises.map(e=>[e.slotId,e]));
            target.exercises=sourceOrder.map(id=>byId.get(id));
        }
        if(day.executionGroups?.length)target.executionGroups=structuredClone(day.executionGroups);
    }
    policy.pairs=structuredClone(sourcePolicy.pairs??[]);
    next.reviewedPairEdit=true;
    const audit=auditFixedSwapWeek(next,catalog);
    if(!audit||audit.status!=='pass'||!same(auditSorted(audit),auditSorted(old.audit))||
        audit.workingSets!==candidate.audit.workingSets||
        !same(auditSorted(audit).ledgers,auditSorted(candidate.audit).ledgers))return null;
    next.audit=audit;return next;
}
function retainExactPersonalPrescription(old,candidate,catalog,{continuousMethodRest=false}={}){
    const sourceAudit=auditFixedSwapWeek(old,catalog);
    if(!sourceAudit||sourceAudit.status!=='pass'||!same(auditSorted(sourceAudit),auditSorted(old.audit)))return candidate;
    const next=structuredClone(candidate);
    let changed=false;
    for(const day of old.sessions)for(const row of day.exercises){
        if(!row.exerciseId.startsWith('custom:')||row.userOwned!==true||
            row.reviewedPrescription?.policyVersion!=='reviewed-program-prescription-v1'||
            row.reviewedPrescription.progression!=='engine')continue;
        const methodOwned=row.reviewedPrescription.method!==undefined;
        if(methodOwned&&(!['double','dynamic'].includes(row.reviewedPrescription.method)||row.reviewedPrescription.method!==row.prescription.progressionMethod||
            row.prescription.progressionSelection?.source!=='manual'||row.prescription.progressionSelection?.reason!=='EXPLICIT_METHOD_RETAINED'||
            (row.prescription.restAdjustment&&(!continuousMethodRest||!validReviewedPersonalMethodRest(old,row)))||
            Object.keys(row.reviewedPrescription).sort().join(',')!=='method,policyVersion,progression'))continue;
        const targetDay=next.sessions.find(d=>d.dayId===day.dayId);
        const target=targetDay?.exercises.find(e=>e.slotId===row.slotId);
        if(!target||same(target,row))continue;
        if(target.exerciseId!==row.exerciseId||target.sets!==row.sets||
            target.activeSeconds!==row.activeSeconds||target.setupSeconds!==row.setupSeconds||
            (!methodOwned&&target.prescription.progressionMethod!==row.prescription.progressionMethod)||
            (methodOwned&&(!['double','dynamic'].includes(target.prescription.progressionMethod)||target.prescription.progressionMethod===row.prescription.progressionMethod||
                !same(target.prescription.reps,row.prescription.reps)||target.prescription.rir!==row.prescription.rir))||
            !same(day.executionGroups??[],targetDay.executionGroups??[]))continue;
        const replay=reviewedProgramPrescription({...next,status:'planned',
            ...(old.reviewedPairEdit===true?{reviewedPairEdit:true}:{})},targetDay,target,catalog,
            {sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,method:row.prescription.progressionMethod},
            {allowReviewedRest:continuousMethodRest});
        const expected=structuredClone(row);
        // A separately reviewed rest choice is restored by the existing
        // exact rest owner after the independently replayed prescription.
        if(expected.prescription.restAdjustment&&!target.prescription.restAdjustment){
            if(!validReviewedRest(expected.prescription)&&!(continuousMethodRest&&validReviewedPersonalMethodRest(old,row)))continue;
            expected.prescription.restSeconds=expected.prescription.restAdjustment.referenceSeconds;
            delete expected.prescription.restAdjustment;
        }
        if(!replay||!same(replay,expected))continue;
        targetDay.exercises[targetDay.exercises.indexOf(target)]=replay;
        changed=true;
    }
    if(!changed)return candidate;
    const audit=auditFixedSwapWeek(next,catalog);
    if(!audit||audit.status!=='pass'||!same(auditSorted(audit),auditSorted(candidate.audit)))return candidate;
    next.audit=audit;
    return next;
}
function retainReviewedExerciseOrder(old,candidate,catalog){
    if(!old?.reviewedExerciseOrder)return candidate;
    const next=structuredClone(candidate);
    for(const dayId of old.reviewedExerciseOrder){
        const before=old.sessions.find(s=>s.dayId===dayId),after=next.sessions.find(s=>s.dayId===dayId);
        if(!before||!after||!same(before.executionGroups??[],after.executionGroups??[])||
            !same(before.exercises.map(e=>e.slotId).sort(order),after.exercises.map(e=>e.slotId).sort(order)))return null;
        const map=new Map(after.exercises.map(e=>[e.slotId,e]));
        after.exercises=before.exercises.map(e=>map.get(e.slotId));
    }
    next.reviewedExerciseOrder=structuredClone(old.reviewedExerciseOrder);
    const audit=auditFixedSwapWeek(next,catalog);
    if(!audit||audit.status!=='pass')return null;
    next.audit=audit;return next;
}
// Explicit week-local rest ownership. Reuse the established accessory
// rest provenance and independent exact-roster audit. Never change dose.
export function programRestEditable(week,session,e,catalog,plan=null){
    const p=e?.prescription,reference=p?.role==='hypertrophy_isolation'?90:p?.role==='hypertrophy_compound'?150:null;
    return week?.status==='planned'&&!!p&&reference!==null&&p.policyVersion==='reference-prescription-v1'&&
        ((!manual(e)&&(!week.protectedSlotIds?.includes(e.slotId)||heldBySwapOnly(week,e)))||personalAuthoredRestEditable(week,session,e,catalog)||
            continuousPersonalRestScope(plan,week)&&continuousPersonalRestSelection(week,session,e))&&!p.advancedTechnique&&!p.strengthScheme&&!p.straightCurve&&
        !p.percentageProtocol&&!p.legacyPercentageReference&&!p.legacyAdvancedProgression&&!p.legacyEffortProfile&&
        !session.executionGroups?.some(g=>g.optionIds.includes(e.slotId))&&
        (p.restAdjustment?validReviewedRest(p)||continuousPersonalRestScope(plan,week)&&validReviewedPersonalMethodRest(week,e):p.restSeconds===reference);
}
// Atomic, ordered finite-plan editor. Each step uses the existing exact
// reviewed operation and application boundary on a detached snapshot.
// Intermediate snapshots are never persisted; a failure rejects all edits.
// No implicit repair, reordering, automatic acceptance or partial saving.
// One lift's percentage scheme (the Android "Progression engine" sheet).
// The saved automatic recipe gains (or loses) this lift's scheme anchor on
// its day for every unissued block whose phase can load it. The unissued
// suffix is then reconstructed with every other lift retained exactly, so
// only this lift's rows change; the usual dose, audit and recipe checks
// apply (a scheme with fewer sets than planned is a dose reduction and is
// refused). Applying re-reviews this request and must match exactly.
async function reviewProgramScheme(workspace,request,source){
    const q=request.schemeEdit,eq=(x,y)=>x===undefined||y===undefined?x===y:same(x,y);
    const {validBuilderPercentage,builderPercentageOption}=await import('./browser-builder-choices.mjs');
    const {compilePercentagePrescription,SCHEME_REST_SECONDS}=await import('./percentage-prescription.mjs');
    const option=q?.percentage?builderPercentageOption(q.percentage):null;
    if(workspace.activeWorkout||source.continuous||source.customCatalogSnapshots||source.archivedBlocks?.length||
        source.futureBlockIntent||source.peakEvent||source.weeks.at(-1)?.renewedTopologyDecision||request.targetPolicyVersion!==source.policyVersion||
        !q||Object.keys(q).sort().join(',')!=='dayId,exerciseId,percentage'||!key(q.dayId)||!key(q.exerciseId)||
        (q.percentage!==null&&(!validBuilderPercentage(q.percentage)||!option||option.group))||
        !Array.isArray(request.catalog)||!request.catalog.length||
        Object.keys(request).sort().join(',')!=='catalog,expectedPlanRevision,expectedWorkspaceRevision,operation,schemeEdit,sourcePlanId,targetPolicyVersion')
        return fail('EXACT_PROGRAM_SCHEME_SCOPE_REQUIRED');
    const saved=await restoreSavedConstruction(source,request.catalog);
    if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='automatic'||!same(saved.construction.input.catalog,request.catalog))
        return fail('EXACT_PROGRAM_SCHEME_RECIPE_REQUIRED');
    const planned=new Set(source.weeks.filter(w=>w.status==='planned').map(w=>w.blockId));
    const construction=structuredClone(saved.construction),changed=new Set();
    const {mainLiftPhaseSets}=await import('./browser-builder-choices.mjs');
    for(const phase of construction.input.phases??[]){
        if(!planned.has(phase.id)||!Array.isArray(phase.anchors))continue;
        if(option&&Array.from({length:phase.weeks},(_,i)=>compilePercentagePrescription({...q.percentage,blockId:phase.id,
            week:i+1,weeks:phase.weeks,phase:phase.phase})).some(x=>!x))continue;
        const i=phase.anchors.findIndex(a=>a.exerciseId===q.exerciseId&&a.dayId===q.dayId);
        if(!option){
            if(i>=0&&phase.anchors[i].percentage!==undefined){
                delete phase.anchors[i].percentage;delete phase.anchors[i].restSeconds;
                // Back to the lift's own dose from before the scheme, when the
                // program still shows one.
                // The lift's own sets from the program's choices come first, set
                // for this block's phase; then its last plain week in this block.
                const own=source.preferences?.anchors?.find(a=>a.dayId===q.dayId&&a.exerciseId===q.exerciseId&&a.percentage===undefined);
                const plain=w=>w.sessions.filter(s=>s.dayId===q.dayId).flatMap(s=>s.exercises)
                    .filter(e=>e.exerciseId===q.exerciseId&&!e.prescription?.percentageProtocol);
                const prior=source.weeks.filter(w=>w.blockId===phase.id).flatMap(plain).at(-1)??source.weeks.flatMap(plain).at(-1);
                if(int(own?.sets,1,8))phase.anchors[i].sets=mainLiftPhaseSets(own.sets,phase.phase,phase.anchors[i].role??'primary_strength',construction.input.split??null);
                else if(int(prior?.sets,1,8))phase.anchors[i].sets=prior.sets;
                changed.add(phase.id);
            }
            continue;
        }
        if(i>=0&&eq(phase.anchors[i].percentage,q.percentage)&&phase.anchors[i].sets===option.sets)continue;
        const a={...(i>=0?phase.anchors[i]:{dayId:q.dayId,exerciseId:q.exerciseId}),sets:option.sets,role:option.role,percentage:structuredClone(q.percentage)};
        delete a.exposure;delete a.restSeconds;
        // The scheme's own rest (GVT 90 s, nSuns 150 s) where it is shorter.
        if(SCHEME_REST_SECONDS[q.percentage.scheme]<roleRestSeconds(option.role,phase.phase))a.restSeconds=SCHEME_REST_SECONDS[q.percentage.scheme];
        if(i>=0)phase.anchors[i]=a;else phase.anchors.push(a);
        changed.add(phase.id);
    }
    if(!changed.size)return fail(option?'PROGRAM_SCHEME_BLOCK_UNAVAILABLE':'PROGRAM_SCHEME_NOT_SET');
    const first=source.weeks.findIndex(w=>w.status==='planned'&&changed.has(w.blockId));
    const suffix=source.weeks.slice(first);
    if(first<0||suffix.some(w=>w.status!=='planned'))return fail('UNISSUED_PROGRAM_SCHEME_SCOPE_REQUIRED');
    const target=(dayId,e)=>dayId===q.dayId&&e.exerciseId===q.exerciseId;
    // First try keeping every other row exactly. When the scheme needs more
    // time than the day has (nSuns, GVT, Madcow), or when it is cleared, that
    // day's accessories go back to the constructor. When the week's muscle
    // minimums then can't be met on that day alone, every day's accessories
    // go back so the displaced work moves to other days. Strength rows and
    // logged weeks always stay exactly as they are.
    // Clearing first lets go of only the rows the scheme brought in: lifts on
    // its day that no week outside the scheme's blocks has (the time the
    // scheme freed was filled with them; the lift's own sets need it back).
    const outside=new Set(source.weeks.filter(w=>!changed.has(w.blockId)).flatMap(w=>w.sessions.filter(s=>s.dayId===q.dayId).flatMap(s=>s.exercises.map(e=>e.slotId))));
    const brought=!option&&outside.size?new Set(source.weeks.slice(first).flatMap(w=>w.sessions.filter(s=>s.dayId===q.dayId)
        .flatMap(s=>s.exercises.filter(e=>!e.prescription?.role?.endsWith('_strength')&&!outside.has(e.slotId)).map(e=>e.slotId)))):new Set();
    const tiers=brought.size?['exact','brought','day','week']:['exact','day','week'];
    let result;
    // Clearing a scheme gives back the session length an earlier scheme
    // added to that day (the program's own minutes), when it still fits.
    const own=source.preferences?.minutes*60,cleared=construction.input.days?.find(d=>d.id===q.dayId);
    if(!option&&int(own,600,14400)&&cleared?.maximumSeconds>own){
        const restored=structuredClone(construction);
        restored.input.days.find(d=>d.id===q.dayId).maximumSeconds=own;
        for(const wide of tiers){
            const r=await programSchemeAttempt(workspace,request,source,{q,option,construction:restored,first,suffix,target,eq,wide,brought,
                extraDiff:[{kind:'program_scheme_time',dayId:q.dayId,fromMinutes:cleared.maximumSeconds/60,toMinutes:own/60}]});
            if(r.status==='operation_review'||r.reason!=='PROGRAM_SCHEME_RECONSTRUCTION_UNRESOLVED')return r;
        }
    }
    for(const wide of tiers){
        result=await programSchemeAttempt(workspace,request,source,{q,option,construction,first,suffix,target,eq,wide,brought});
        if(result.status==='operation_review'||result.reason!=='PROGRAM_SCHEME_RECONSTRUCTION_UNRESOLVED')return result;
    }
    // A full week has no room for a long scheme (nSuns is nine sets): that
    // day runs longer by the time the scheme adds, rounded up to five
    // minutes and at most fifteen, and the review says so.
    const before=source.weeks.find(w=>w.id===suffix[0].id)?.sessions.find(s=>s.dayId===q.dayId)?.exercises.find(e=>e.exerciseId===q.exerciseId);
    const day=construction.input.days?.find(d=>d.id===q.dayId);
    if(option&&before&&int(day?.maximumSeconds,600,14400)){
        const own=roleRestSeconds(option.role,source.weeks.find(w=>w.id===suffix[0].id)?.phase??'strength_accumulation');
        const rest=Math.min(SCHEME_REST_SECONDS[q.percentage.scheme],own);
        const added=option.sets*(rest+before.activeSeconds)-before.sets*(before.prescription.restSeconds+before.activeSeconds);
        // The displaced accessories need room too, so the day grows in
        // five-minute steps until the week fits.
        for(let extra=Math.max(300,Math.ceil(added/300)*300);added>0&&extra<=900;extra+=300){
            const longer=structuredClone(construction);
            longer.input.days.find(d=>d.id===q.dayId).maximumSeconds+=extra;
            for(const wide of ['day','week']){
                const r=await programSchemeAttempt(workspace,request,source,{q,option,construction:longer,first,suffix,target,eq,wide,
                    extraDiff:[{kind:'program_scheme_time',dayId:q.dayId,fromMinutes:day.maximumSeconds/60,toMinutes:(day.maximumSeconds+extra)/60}]});
                if(r.status==='operation_review')return r;
            }
        }
    }
    return result;
}
async function programSchemeAttempt(workspace,request,source,{q,option,construction,first,suffix,target,eq,wide,brought=new Set(),extraDiff=[]}){
    const accessory=e=>!e.prescription?.role?.endsWith('_strength');
    const released=(dayId,e)=>target(dayId,e)||wide==='brought'&&dayId===q.dayId&&brought.has(e.slotId)||
        wide==='day'&&dayId===q.dayId&&accessory(e)||wide==='week'&&accessory(e);
    // Retain every other lift exactly while the constructor places this one.
    // The lift itself is released from retention (a strength role is
    // otherwise always retained) so the constructor issues it from the anchor.
    const exact=structuredClone(source);
    for(const w of exact.weeks.slice(first)){
        // A cleared scheme gives back what it brought in: those rows leave the
        // week the rebuild keeps dose from, so the lift's own sets take their time.
        if(wide==='brought')for(const s of w.sessions)if(s.dayId===q.dayId){
            const gone=s.exercises.filter(e=>brought.has(e.slotId));
            if(!gone.length)continue;
            s.exercises=s.exercises.filter(e=>!brought.has(e.slotId));
            w.protectedSlotIds=w.protectedSlotIds.filter(id=>!brought.has(id));
            if(w.audit&&Number.isInteger(w.audit.workingSets))w.audit={...w.audit,workingSets:w.audit.workingSets-gone.reduce((n,e)=>n+e.sets,0)};
        }
        w.protectedSlotIds=[...new Set([...w.protectedSlotIds,...w.sessions.flatMap(s=>s.exercises.filter(e=>!released(s.dayId,e)).map(e=>e.slotId))])].sort(order);
        for(const s of w.sessions)for(const e of s.exercises)if(released(s.dayId,e)){
            // The rebuilt week is checked against this one for lost sets: the
            // lift starts at the scheme's own set count (5/3/1 is three), so
            // only other lifts' sets count as lost.
            if(option&&target(s.dayId,e)&&e.sets!==option.sets&&w.audit&&Number.isInteger(w.audit.workingSets)){
                // A scheme with more sets (GVT is ten) keeps the lift's own sets
                // in the dose the rest of the week is held to; the added sets are new work.
                w.audit={...w.audit,workingSets:w.audit.workingSets+option.sets-e.sets};e.sets=Math.min(e.sets,option.sets);}
            w.protectedSlotIds=w.protectedSlotIds.filter(id=>id!==e.slotId);
            if(e.prescription.role.endsWith('_strength'))e.prescription.role='hypertrophy_compound';
            if(e.prescription.progressionSelection?.source==='manual')e.prescription.progressionSelection={...e.prescription.progressionSelection,source:'auto'};
            delete e.protected;delete e.userOwned;delete e.prescription.owner;delete e.prescription.ownership;
        }
    }
    const rebuilt=await reviewPlanOperation({...workspace,plans:workspace.plans.map(p=>p.id===exact.id?exact:p)},
        {operation:'optimize',expectedWorkspaceRevision:workspace.revision,sourcePlanId:exact.id,expectedPlanRevision:exact.revision,
            targetPolicyVersion:exact.policyVersion,construction:structuredClone(construction),scopeWeekIds:suffix.map(w=>w.id),retentionMode:'constructive',recordConstructionRecipe:true});
    if(rebuilt.status!=='operation_review')
        return fail('PROGRAM_SCHEME_RECONSTRUCTION_UNRESOLVED',{reason:rebuilt.reason??rebuilt.status,detail:rebuilt.detail??null});
    const next=structuredClone(rebuilt.proposal.plan),diff=[];
    for(const w of next.weeks){
        const old=source.weeks.find(x=>x.id===w.id);
        if(!old)return fail('PROGRAM_SCHEME_WEEK_SCOPE_CHANGED');
        w.protectedSlotIds=structuredClone(old.protectedSlotIds);
        if(!suffix.some(x=>x.id===w.id)){if(!same(w,old))return fail('PROGRAM_SCHEME_OUTSIDE_SCOPE_CHANGED',{week:w.id});continue;}
        const a=bySlot(old),b=bySlot(w);
        if(!a||!b)return fail('PROGRAM_SCHEME_ROWS_UNRESOLVED',{week:w.id});
        for(const [slotId,row] of a){
            if(target(row.dayId,row.exercise))continue;
            if(released(row.dayId,row.exercise)){
                if(!eq(row,b.get(slotId)))diff.push({kind:'program_scheme_day',weekId:w.id,dayId:row.dayId,slotId,exerciseId:row.exercise.exerciseId,
                    from:row.exercise.sets,to:b.get(slotId)?.exercise.sets??0});
                continue;
            }
            if(!eq(row,b.get(slotId)))return fail('PROGRAM_SCHEME_OTHER_LIFTS_CHANGED',{week:w.id,slotId});
        }
        for(const [slotId,row] of b){
            if(!target(row.dayId,row.exercise))continue;
            const before=a.get(slotId)?.exercise??[...a.values()].find(x=>target(x.dayId,x.exercise))?.exercise;
            if(!eq(before,row.exercise))diff.push({kind:'program_scheme',weekId:w.id,dayId:row.dayId,slotId,exerciseId:q.exerciseId,
                from:{sets:before?.sets??0,scheme:before?.prescription.percentageProtocol?.scheme??null,method:before?.prescription.progressionMethod??null},
                to:{sets:row.exercise.sets,scheme:row.exercise.prescription.percentageProtocol?.scheme??null,method:row.exercise.prescription.progressionMethod}});
        }
        // Time the lift frees may be filled by the constructor; every
        // existing lift stays exactly as it was, so dose can only grow.
        for(const [slotId,row] of b)if(!target(row.dayId,row.exercise)&&!a.has(slotId))
            diff.push({kind:'program_scheme_added',weekId:w.id,dayId:row.dayId,slotId,exerciseId:row.exercise.exerciseId,sets:row.exercise.sets});
    }
    if(!diff.length)return fail('PROGRAM_SCHEME_UNCHANGED');
    // A cleared or replaced scheme takes its starting weight with it: a basis
    // whose block no longer runs a percentage scheme on this lift is removed,
    // and the review says so. Bases of other lifts and blocks stay.
    if(Array.isArray(next.trainingMaxBases)){
        const runs=b=>planWeekHistory(next).some(w=>w.blockId===b.blockId&&w.sessions.some(s=>s.exercises.some(e=>
            e.slotId===b.identity.slotId&&e.exerciseId===b.identity.exerciseId&&e.prescription?.percentageProtocol?.blockId===b.blockId)));
        const gone=next.trainingMaxBases.filter(b=>b.identity.exerciseId===q.exerciseId&&!runs(b));
        if(gone.length){
            next.trainingMaxBases=next.trainingMaxBases.filter(b=>!gone.includes(b));
            if(!next.trainingMaxBases.length&&next.percentageRecalibrations===undefined)delete next.trainingMaxBases;
            for(const b of gone)diff.push({kind:'program_scheme_basis_removed',blockId:b.blockId,slotId:b.identity.slotId,exerciseId:b.identity.exerciseId,load:b.load,unit:b.unit,basisKind:b.kind});
        }
    }
    diff.push(...structuredClone(extraDiff));
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))return fail('INVALID_PROGRAM_SCHEME_WORKSPACE');
    return envelopeReview(workspace,request,source,next,diff,suffix.map(w=>w.id),{schemeEditRequest:structuredClone(request),recipeUpdated:true});
}
// A continuous program (Auto Coach) takes one too: each step passes that
// program's own checks for a single edit first.
async function reviewProgramBatch(workspace,request,source){
    const q=request.batchEdits;
    if(workspace.activeWorkout||source.archivedBlocks?.length||
        source.futureBlockIntent||request.targetPolicyVersion!==source.policyVersion||
        Object.keys(request).sort().join(',')!=='batchEdits,catalog,expectedPlanRevision,expectedWorkspaceRevision,operation,sourcePlanId,targetPolicyVersion'||
        !Array.isArray(request.catalog)||!request.catalog.length||!Array.isArray(q)||!int(q.length,2,32))
        return fail('EXACT_PROGRAM_BATCH_SCOPE_REQUIRED');
    const saved=await restoreSavedConstruction(source,request.catalog);
    if(saved.status!=='saved_construction_ready'||!same(saved.construction.input.catalog,request.catalog))
        return fail('EXACT_PROGRAM_BATCH_CATALOG_REQUIRED');
    const fields={edit_program_prescription:'prescriptionEdit',edit_program_rest:'restEdit',reorder_exercises:'exerciseOrder',reset_program_prescription:'prescriptionReset'};
    let working=structuredClone(workspace);
    const scope=new Set(),diff=[],steps=[];
    for(const [index,step] of q.entries()){
        const field=fields[step?.operation];
        if(!field||Object.keys(step).sort().join(',')!==[field,'operation'].sort().join(',')||
            !source.weeks.some(w=>w.id===step[field]?.weekId&&w.status==='planned'))
            return fail('PROGRAM_BATCH_STEP_UNRESOLVED',{index,reason:'EXACT_UNISSUED_BATCH_STEP_REQUIRED'});
        const current=working.plans.find(p=>p.id===source.id);
        const sub={...structuredClone(step),sourcePlanId:source.id,expectedWorkspaceRevision:working.revision,
            expectedPlanRevision:current.revision,targetPolicyVersion:source.policyVersion,catalog:request.catalog};
        if(step.operation==='edit_program_prescription')DEFERRED_EXACT_RECONSTRUCTION.add(sub);
        const review=await reviewPlanOperation(working,sub);
        if(review.status!=='operation_review'||!same(review.proposal.scopeWeekIds,[step[field].weekId])||
            review.proposal.plan.id!==source.id||review.proposal.diff.length!==1)
            return fail('PROGRAM_BATCH_STEP_UNRESOLVED',{index,weekId:step[field].weekId,reason:review.reason??'UNEXPECTED_STEP_SCOPE',detail:review.detail??null});
        // Applying re-reviews the step from its own copy of the request.
        const copy=review.proposal.transition?.prescriptionEditRequest;
        if(DEFERRED_EXACT_RECONSTRUCTION.has(sub)&&copy)DEFERRED_EXACT_RECONSTRUCTION.add(copy);
        const applied=await applyPlanOperation(working,review,{accepted:true,fingerprint:review.approvalFingerprint});
        if(applied.status!=='operation_applied_for_persistence')
            return fail('PROGRAM_BATCH_STEP_UNRESOLVED',{index,weekId:step[field].weekId,reason:applied.reason,detail:applied.detail??null});
        working=applied.workspace;scope.add(step[field].weekId);
        diff.push(...structuredClone(review.proposal.diff));
        steps.push({index,operation:step.operation,weekId:step[field].weekId,approvalFingerprint:review.approvalFingerprint});
    }
    // The deferred exact reconstruction, once, from the earliest edited week.
    const deferred=q.filter(x=>x.operation==='edit_program_prescription').map(x=>source.weeks.findIndex(w=>w.id===x.prescriptionEdit.weekId));
    if(deferred.length){
        const edited=working.plans.find(p=>p.id===source.id),first=Math.min(...deferred);
        const proof=await exactPrescriptionReconstruction(working,working.revision,edited,first,saved.construction,source);
        if(proof)return fail('PROGRAM_BATCH_STEP_UNRESOLVED',{index:q.findIndex(x=>x.prescriptionEdit?.weekId===source.weeks[first].id),
            weekId:source.weeks[first].id,reason:'PROGRAM_PRESCRIPTION_EXACT_RECONSTRUCTION_REQUIRED',detail:proof});
    }
    const plan=structuredClone(working.plans.find(p=>p.id===source.id));
    // Externally this is exactly one revision and one transaction inverse.
    plan.revision=source.revision+1;
    if(plan.weeks.length!==source.weeks.length||source.weeks.some((w,i)=>
        !scope.has(w.id)&&!same(w,plan.weeks[i])||w.status!=='planned'&&!same(w,plan.weeks[i]))||
        !same(plan.calendar??null,source.calendar??null)||!same(plan.preferences,source.preferences)||
        !validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===plan.id?plan:p)}))
        return fail('PROGRAM_BATCH_SCOPE_CHANGED');
    return envelopeReview(workspace,request,source,plan,diff,[...scope],
        {batchEditRequest:structuredClone(request),steps,atomic:true,recipeUpdated:true});
}
async function reviewProgramRest(workspace,request,source){
    const q=request.restEdit,catalog=request.catalog;
    if(source.customCatalogSnapshots&&(source.continuous&&!continuousPersonalRestScope(source,source.weeks.find(w=>w.id===q?.weekId))||source.archivedBlocks?.length||source.futureBlockIntent||!validPlannedCustomRows(source)||!planCustomCatalog(source,catalog)))
        return fail('EXACT_PERSONAL_REST_SCOPE_REQUIRED');
    if(workspace.activeWorkout||request.targetPolicyVersion!==source.policyVersion||!q||
        Object.keys(q).sort().join(',')!=='dayId,restSeconds,slotId,weekId'||!key(q.weekId)||!key(q.dayId)||!key(q.slotId)||
        !int(q.restSeconds,90,300)||!Array.isArray(catalog)||!catalog.length)return fail('EXPLICIT_PROGRAM_REST_REQUIRED');
    const old=source.weeks.find(w=>w.id===q.weekId),session=old?.sessions.find(s=>s.dayId===q.dayId),row=session?.exercises.find(e=>e.slotId===q.slotId);
    if(!session||!programRestEditable(old,session,row,catalog,source)||source.customCatalogSnapshots&&source.continuous&&!continuousPersonalRestSelection(old,session,row))return fail('PROGRAM_REST_SLOT_PROTECTED');
    if(q.restSeconds===row.prescription.restSeconds)return fail('PROGRAM_REST_UNCHANGED');
    const before=auditFixedSwapWeek(old,catalog);
    if(!before||before.status!=='pass'||!same(auditSorted(before),auditSorted(old.audit)))return fail('PROGRAM_REST_SOURCE_AUDIT_MISMATCH');
    const next=structuredClone(source),week=next.weeks.find(w=>w.id===q.weekId),changed=week.sessions.find(s=>s.dayId===q.dayId).exercises.find(e=>e.slotId===q.slotId);
    const base=structuredClone(changed.prescription);
    if(base.restAdjustment){base.restSeconds=base.restAdjustment.referenceSeconds;delete base.restAdjustment;}
    const proposed=reviewedAccessoryRest(base,q.restSeconds);
    if(!proposed)return fail('PROGRAM_REST_OUTSIDE_REVIEWED_POLICY');
    changed.prescription=proposed;
    const after=auditFixedSwapWeek(week,catalog);
    if(!after||after.status!=='pass')return fail('PROGRAM_REST_TIME_OR_CONSTRAINT_REVIEW_REQUIRED',after);
    if(after.workingSets!==before.workingSets||!same(auditSorted(after).ledgers,auditSorted(before).ledgers))
        return fail('PROGRAM_REST_DOSE_CHANGED');
    week.audit=after;next.revision++;
    const saved=await restoreSavedConstruction(source,catalog);
    if(source.customCatalogSnapshots&&(saved.status!=='saved_construction_ready'||!validPlannedCustomRows(next)))return fail('EXACT_PERSONAL_REST_RECIPE_REQUIRED');
    if(saved.status==='saved_construction_ready')next.constructionRecipe=await captureConstructionRecipe(next,saved.construction);
    const candidate={...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)};
    if(!validateWorkspace(candidate))return fail('INVALID_PROGRAM_REST_WORKSPACE');
    if(row.reviewedPrescription||source.customCatalogSnapshots&&source.continuous){
        if(saved.status!=='saved_construction_ready')return fail('EXACT_PERSONAL_REST_RECIPE_REQUIRED');
        // An ordinary catalog lift with set targets proves its rest the way the
        // targets were proved (exactPrescriptionReconstruction), so rest can
        // change after them as well as before. A lifter's own lift proves its week.
        if(!source.customCatalogSnapshots&&!row.exerciseId.startsWith('custom:')&&row.reviewedPrescription){
            const index=next.weeks.findIndex(w=>w.id===week.id);
            if(next.weeks.slice(index).some(w=>w.status!=='planned'))return fail('UNISSUED_PROGRAM_PRESCRIPTION_REQUIRED');
            const proof=await exactPrescriptionReconstruction(candidate,workspace.revision,next,index,saved.construction);
            if(proof)return fail('PERSONAL_REST_PRESCRIPTION_RECONSTRUCTION_REQUIRED',proof);
        }else{
            const preflight=await reviewPlanOperation(candidate,{operation:'optimize',expectedWorkspaceRevision:workspace.revision,
                sourcePlanId:next.id,expectedPlanRevision:next.revision,targetPolicyVersion:next.policyVersion,
                scopeWeekIds:[week.id],construction:saved.construction,recordConstructionRecipe:true});
            if(preflight.status!=='operation_unchanged')return fail('PERSONAL_REST_PRESCRIPTION_RECONSTRUCTION_REQUIRED',preflight.reason);
        }
    }
    return envelopeReview(workspace,request,source,next,[{kind:'program_rest',weekId:week.id,week:week.absoluteWeek,dayId:q.dayId,slotId:q.slotId,
        exerciseId:row.exerciseId,previousSets:before.workingSets,proposedSets:after.workingSets,from:row.prescription.restSeconds,to:q.restSeconds,
        beforeSeconds:before.days.find(d=>d.dayId===q.dayId).seconds,afterSeconds:after.days.find(d=>d.dayId===q.dayId).seconds}],[week.id],
        {restEditRequest:structuredClone(request),recipeUpdated:saved.status==='saved_construction_ready'});
}
// Manual prescriptions are explicit week-local changes, never a new
// construction algorithm. A fixed-roster audit and exact saved-recipe
// reconstruction must both succeed. The review does not write anything.
// An ordinary automatic block can own an exact, reviewed topology
// change without asking allocation to replace unrelated movements. The
// immutable automatic recipe is rebuilt first, then the recorded edits
// are replayed using eligible compiler visits and independently audited
// against the original per-week constraints. No relaxed dose bound or
// extra exercise is allowed to compensate for a rejected edit.
// The plan it starts from, asked for without holding up the page.
function topologyAhead(input){
    if(!input||typeof input!=='object')return;
    const {reviewedTopologyEdits,...reference}=input;
    return planAhead(reference);
}
function rebuildReviewedAutomaticTopology(input,referenceCache=null,verifiedPrefix=null){
    const edits=input?.reviewedTopologyEdits;
    if(edits===undefined)return referenceCache?.built??planAutomaticCycle(input);
    const unresolved=(reason,detail=null)=>({status:'reviewed_topology_unresolved',reason,detail,proposal:null});
    const reference=referenceCache?{...input}:structuredClone(input);delete reference.reviewedTopologyEdits;
    const phase=reference.phases?.[0],catalog=reference.catalog;
    if(!Array.isArray(edits)||!int(edits.length,1,32)||reference.phases?.length!==1||
        !phase||!['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(phase.phase)||
        !['full_body','upper_lower','ppl','ulppl','pplul','custom','full_body_patterns','upper_lower_alt','arnold','bro','glute_focus','torso_limbs','ppla','ula'].includes(reference.split)||
        phase.anchors?.length||phase.automaticTechniques||phase.pairs?.length||phase.reviewedProductiveContinuation||
        phase.reviewedRestChoices?.length||reference.personalExerciseChoices?.length||reference.seedRetainedRoster||
        reference.predecessorWeek||reference.retentionWeeks?.length||reference.lockedWeeks?.length||
        reference.swapRetentionWeeks?.length||reference.carryPairPredecessor||reference.retainProtectedPredecessor||
        edits.some(q=>!q||!['add','remove','move'].includes(q.action)||q.blockId!==phase.id||!key(q.slotId)||
            Object.keys(q).sort().join(',')!==({add:'action,blockId,dayId,exerciseId,sets,slotId',remove:'action,blockId,slotId',
                move:'action,blockId,dayId,slotId'}[q.action])||
            q.action!=='remove'&&!key(q.dayId)||q.action==='add'&&(!key(q.exerciseId)||!int(q.sets,2,8))))
        return unresolved('EXACT_ORDINARY_AUTOMATIC_TOPOLOGY_SCOPE_REQUIRED');
    const compiled=referenceCache?.compiled??compileAutomaticIntent(reference),built=referenceCache?.built??planAutomaticCycle(reference);
    if(compiled.status!=='automatic_intent_compiled'||built.status!=='cycle_constructed_for_review'||
        built.proposal.weeks.length!==phase.weeks)return unresolved('AUTOMATIC_TOPOLOGY_REFERENCE_UNRESOLVED',built.reason??compiled.reason);
    const policy=compiled.contract.phases[0],defs=new Map(catalog.map(e=>[e.id,e]));
    const ordinary=e=>e.prescription?.role==='hypertrophy_isolation'&&!manual(e)&&!e.reviewedPrescription&&
        !e.prescription.advancedTechnique&&!e.prescription.restAdjustment&&!e.prescription.percentageProtocol&&
        !e.prescription.strengthScheme&&!e.prescription.straightCurve&&!e.prescription.legacyPercentageReference&&
        !e.prescription.legacyAdvancedProgression&&int(e.sets,2,20);
    // A private discovery cache has already replayed and matched this
    // exact immutable source. Reuse only the full recorded prefix, never
    // an arbitrary caller-supplied candidate or a partial failed edit.
    // The final edit still performs the original complete independent
    // per-week audit, continuity checks and workspace validation.
    const prefixLength=verifiedPrefix?.edits?.length??0;
    const usePrefix=prefixLength>0&&prefixLength===edits.length-1&&
        same(verifiedPrefix.edits,edits.slice(0,prefixLength))&&
        verifiedPrefix.baseline?.status==='cycle_constructed_for_review'&&
        verifiedPrefix.baseline.proposal.weeks.length===built.proposal.weeks.length;
    const weeks=structuredClone(usePrefix?verifiedPrefix.baseline.proposal.weeks:built.proposal.weeks);
    if(weeks.some(w=>w.audit?.status!=='pass'||w.sessions.some(d=>d.executionGroups?.length||
        d.exercises.some(e=>manual(e)||e.prescription?.advancedTechnique||e.prescription?.percentageProtocol||
            e.prescription?.strengthScheme||e.prescription?.straightCurve||e.prescription?.restAdjustment))))
        return unresolved('AUTOMATIC_TOPOLOGY_ADVANCED_OWNERSHIP_REVIEW_REQUIRED');
    for(let step=usePrefix?prefixLength:0;step<edits.length;step++){
        const q=edits[step];
        let sourceDay=null,exerciseId=null;
        for(const [i,w] of weeks.entries()){
            const all=bySlot(w),prior=all?.get(q.slotId),destination=w.sessions.find(d=>d.dayId===q.dayId);
            if(!all||q.action==='add'&&(prior||!destination)||q.action!=='add'&&(!prior||!ordinary(prior.exercise)))
                return unresolved('AUTOMATIC_TOPOLOGY_SLOT_UNAVAILABLE',{step,week:i+1});
            if(prior){
                if(sourceDay===null){sourceDay=prior.dayId;exerciseId=prior.exercise.exerciseId;}
                if(prior.dayId!==sourceDay||prior.exercise.exerciseId!==exerciseId)
                    return unresolved('AUTOMATIC_TOPOLOGY_BLOCK_IDENTITY_CHANGED',{step,week:i+1});
            }
            const id=q.action==='add'?q.exerciseId:exerciseId,ex=defs.get(id);
            if(!ex||ex.flags.compound||ex.flags.barbell||ex.flags.bodyweight)
                return unresolved('EXACT_AUTOMATIC_ISOLATION_REQUIRED',{step,week:i+1});
            if(q.action!=='remove'){
                // The automatic compiler must already consider this
                // exercise appropriate for the destination day and stock.
                const visit=policy.visits.find(v=>v.dayId===q.dayId&&v.exerciseId===id&&v.role==='hypertrophy_isolation');
                if(!destination||!visit||prior?.dayId===destination.dayId||
                    destination.exercises.some(e=>e.exerciseId===id||defs.get(e.exerciseId)?.movementFamily===ex.movementFamily))
                    return unresolved('AUTOMATIC_TOPOLOGY_DESTINATION_INELIGIBLE',{step,week:i+1});
                if(q.action==='add'){
                    if(q.sets>visit.maximumSets||q.sets<visit.minimumVisitSets||visit.progressionSelection?.source!=='auto'||
                        visit.techniqueType||visit.reviewedRestSeconds!==undefined)
                        return unresolved('AUTOMATIC_TOPOLOGY_ADDITION_OUTSIDE_VISIT_BOUNDS',{step,week:i+1});
                    const realized=realizePrescriptionRows({...policy,days:policy.days.filter(d=>d.id===q.dayId),
                        visits:[{...visit,id:q.slotId}],pairs:[]},phase.phase,i+1,phase.weeks,[{optionId:q.slotId,sets:q.sets}],catalog,phase.id);
                    const row=realized.status==='prescribed_for_review'&&realized.sessions[0]?.exercises[0];
                    if(!row||!ordinary(row))return unresolved('AUTOMATIC_TOPOLOGY_ADDITION_PRESCRIPTION_REQUIRED',{step,week:i+1});
                    destination.exercises.push(row);w.rows.push({optionId:q.slotId,sets:q.sets});
                }else destination.exercises.push(structuredClone(prior.exercise));
            }
            if(prior){
                const day=w.sessions.find(d=>d.dayId===prior.dayId);
                day.exercises=day.exercises.filter(e=>e.slotId!==q.slotId);
                if(q.action==='remove')w.rows=w.rows.filter(r=>r.optionId!==q.slotId);
            }
        }
        // Every intermediate edited cycle must be independently feasible,
        // not just the last replay. Keep the original target minima even
        // when a removed set would lower a later predecessor floor.
        let previous=null;
        for(const [i,w] of weeks.entries()){
            const original=built.proposal.weeks[i],audit=auditFixedSwapWeek(w,catalog);
            if(!audit||audit.status!=='pass'||!same(auditSorted(audit).ledgers.map(({id,min,preferred,max})=>({id,min,preferred,max})),
                auditSorted(original.audit).ledgers.map(({id,min,preferred,max})=>({id,min,preferred,max})))||
                audit.workingSets<policy.minimumWorkingSets||audit.workingSets>policy.maximumWorkingSets||
                previous&&(audit.workingSets*1000<previous.audit.workingSets*policy.minimumPreviousSetRatioPermille||
                    policy.maximumPreviousSetRatioPermille!==null&&audit.workingSets*1000>previous.audit.workingSets*policy.maximumPreviousSetRatioPermille))
                return unresolved('AUTOMATIC_TOPOLOGY_DOSE_TIME_OR_CONSTRAINT_REVIEW_REQUIRED',{step,week:i+1,audit});
            const continuity=(original.doseContinuity??[]).map(c=>{
                const amount=previous?.audit.ledgers.find(t=>t.id===c.id)?.actual;
                const minimum=Math.ceil(amount*c.permille/1000);
                const target=audit.ledgers.find(t=>t.id===c.id);
                return Number.isSafeInteger(amount)&&!c.reason&&target&&minimum<=target.min&&target.actual>=minimum?
                    {...c,previous:amount,minimum}:null;
            });
            if(continuity.some(c=>c===null))return unresolved('AUTOMATIC_TOPOLOGY_PREDECESSOR_FLOOR_REVIEW_REQUIRED',{step,week:i+1});
            w.doseContinuity=continuity;w.audit=audit;
            const current=bySlot(w),old=previous&&bySlot(previous);
            const matches=([id,row],other)=>other?.get(id)?.dayId===row.dayId&&other.get(id).exercise.exerciseId===row.exercise.exerciseId;
            w.rosterChanges=old?{retained:[...current].filter(r=>matches(r,old)).map(([id])=>id),
                added:[...current].filter(r=>!matches(r,old)).map(([id])=>id),
                removed:[...old].filter(r=>!matches(r,current)).map(([id])=>id)}:null;
            w.evidence={kind:'reviewed_automatic_topology_v1',exactRosterAudit:true,steps:step+1};
            previous=w;
        }
    }
    return {...built,proposal:{...built.proposal,weeks}};
}
function sameAutomaticTopologyWeek(old,built){
    return !!built&&same(executable(old),executable(built))&&same(old.rows,built.rows)&&
        same(auditSorted(old.audit),auditSorted(built.audit))&&same(old.constructionLimits,built.constructionLimits)&&
        same(old.doseContinuity??null,built.doseContinuity??null)&&!old.protectedSlotIds?.length;
}
async function reviewAutomaticTopologyEdit(workspace,request,source,saved,cache=null){
    const q=request.topologyEdit,catalog=request.catalog,oldConstruction=saved.construction;
    if(source.weeks.some(w=>w.status!=='planned'||w.protectedSlotIds.length||w.reviewedPairEdit||w.reviewedExerciseOrder||
        w.exerciseSwapSelections?.length||w.accessoryRecoverySlotIds?.length||w.sessions.some(d=>d.executionGroups?.length||
            d.exercises.some(e=>manual(e)||e.reviewedPrescription||e.prescription.restAdjustment)))||
        source.weeks.some(w=>w.blockId!==q.blockId)||source.preferences.automaticPairing&&source.preferences.automaticPairing!=='none')
        return fail('EXACT_UNISSUED_ORDINARY_TOPOLOGY_BLOCK_REQUIRED');
    if(!cache)await topologyAhead(oldConstruction.input);
    const baseline=cache?.baseline??rebuildReviewedAutomaticTopology(oldConstruction.input);
    if(!cache?.sourceVerified){
        if(baseline.status!=='cycle_constructed_for_review'||baseline.proposal.weeks.length!==source.weeks.length||
            source.weeks.some((w,i)=>!sameAutomaticTopologyWeek(w,baseline.proposal.weeks[i])))
            return fail('EXACT_AUTOMATIC_TOPOLOGY_SOURCE_RECONSTRUCTION_REQUIRED',baseline.reason??null);
        if(cache)cache.sourceVerified=true;
    }
    const discovery=cache?.discovery&&cache.sourceVerified&&cache.saved===saved;
    // Only the new edit array changes. The verified compiled reference
    // and catalog are read-only; actual replay clones executable weeks.
    // Save still independently clones and hashes the submitted recipe.
    const construction=discovery?{...oldConstruction,input:{...oldConstruction.input}}:structuredClone(oldConstruction);
    construction.input.reviewedTopologyEdits=[...(construction.input.reviewedTopologyEdits??[]),structuredClone(q)];
    const prefix=cache?.discovery&&cache.sourceVerified?
        {edits:oldConstruction.input.reviewedTopologyEdits,baseline}:null;
    const rebuilt=rebuildReviewedAutomaticTopology(construction.input,cache?.automatic,prefix);
    if(rebuilt.status!=='cycle_constructed_for_review')return fail(rebuilt.reason,rebuilt.detail);
    const next=structuredClone(source),diff=[];
    for(const [i,old] of source.weeks.entries()){
        const generated=rebuilt.proposal.weeks[i],a=bySlot(old),b=bySlot(generated),prior=a?.get(q.slotId),after=b?.get(q.slotId);
        if(!a||!b||!same(old.constructionLimits,generated.constructionLimits)||
            !same([...a].filter(([id])=>id!==q.slotId).sort((x,y)=>order(x[0],y[0])),
                [...b].filter(([id])=>id!==q.slotId).sort((x,y)=>order(x[0],y[0])))||
            old.sessions.some((d,j)=>!same(d.exercises.filter(e=>e.slotId!==q.slotId),generated.sessions[j]?.exercises.filter(e=>e.slotId!==q.slotId)))||
            (q.action==='add'?!!prior||!after||after.dayId!==q.dayId||after.exercise.exerciseId!==q.exerciseId||after.exercise.sets!==q.sets:
                q.action==='remove'?!prior||!!after:!prior||!after||after.dayId!==q.dayId||!same(prior.exercise,after.exercise)))
            return fail('TOPOLOGY_UNRELATED_PRESCRIPTION_CHANGED',old.id);
        const week={...structuredClone(generated),id:old.id,status:'planned',protectedSlotIds:[]};
        next.weeks[i]=week;
        diff.push({kind:'program_topology',action:q.action,weekId:old.id,slotId:q.slotId,from:prior??null,to:after??null,
            previousSets:old.audit.workingSets,proposedSets:week.audit.workingSets,previousDays:old.audit.days,proposedDays:week.audit.days,
            previousLedgers:old.audit.ledgers,proposedLedgers:week.audit.ledgers});
    }
    const verifiedCatalog=discovery&&construction.input.catalog===oldConstruction.input.catalog?
        {catalog:oldConstruction.input.catalog,fingerprint:source.constructionRecipe.catalogFingerprint}:null;
    next.revision++;next.constructionRecipe=await captureConstructionRecipe(next,construction,verifiedCatalog);
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===next.id?next:p)}))
        return fail('INVALID_PROGRAM_TOPOLOGY_WORKSPACE');
    // Discovery has no approval envelope: all destination checks and the
    // independent executable audit above still run. Save builds and hashes
    // a fresh approval envelope with no private discovery cache.
    if(cache?.discovery)return {status:'topology_candidate_eligible'};
    return envelopeReview(workspace,request,source,next,diff,source.weeks.map(w=>w.id),
        {topologyEditRequest:structuredClone(request),exactCanonicalReconstruction:true,recipeUpdated:true,ordinaryAutomatic:true});
}
// Automatic same-dose effort ownership is not a new allocation problem.
// Reserving an entire high-volume roster in constructive search can add
// otherwise optional work or change the solver path. Rebuild the original
// automatic recipe independently; replay ONLY the canonical RIR change,
// and require every executable row, bound, continuity ledger and audit to
// match. No modified input, alternative roster or relaxed floor is used.
async function exactAutomaticEffortReplay(plan,construction,{allowPristine=false}={}){
    if(!plan||construction?.kind!=='automatic'||plan.continuous||plan.customCatalogSnapshots||
        plan.archivedBlocks?.length||plan.futureBlockIntent||plan.peakEvent||
        plan.trainingMaxBases?.length||plan.percentageRecalibrations?.length||
        plan.legacyContinuousRehearsal||plan.legacyPercentageMigration||
        plan.weeks.some(w=>w.status==='issued'||w.reviewedPairEdit||w.reviewedExerciseOrder||
            w.exerciseSwapSelections?.length||w.accessoryRecoverySlotIds?.length||
            w.coachPhaseDecision||w.coachRecoveryDecision||w.volumeExperiment||w.renewedTopologyDecision||
            w.sessions.some(d=>d.executionGroups?.length||d.exercises.some(e=>e.prescription?.restAdjustment))))
        return null;
    const saved=await restoreSavedConstruction(plan,construction.input.catalog);
    if(saved.status!=='saved_construction_ready'||!same(saved.construction,construction))return null;
    await topologyAhead(construction.input);
    const generated=rebuildReviewedAutomaticTopology(construction.input);
    if(generated.status!=='cycle_constructed_for_review'||generated.proposal.weeks.length!==plan.weeks.length)return null;
    const catalog=construction.input.catalog,edited=[];
    for(const [i,old] of plan.weeks.entries()){
        const base=structuredClone(generated.proposal.weeks[i]);
        if(!same(topology(old),topology(base))||!same(old.rows,base.rows)||
            !same(old.constructionLimits,base.constructionLimits)||
            !same(old.doseContinuity??null,base.doseContinuity??null)||
            !same(auditSorted(old.audit),auditSorted(base.audit)))return null;
        const locks=new Set(base.protectedSlotIds??[]);
        for(const day of old.sessions){
            const target=base.sessions.find(d=>d.dayId===day.dayId);
            if(!target||target.exercises.length!==day.exercises.length)return null;
            for(const row of day.exercises){
                const index=target.exercises.findIndex(e=>e.slotId===row.slotId),ref=target.exercises[index];
                if(!ref)return null;
                if(same(ref,row))continue;
                // An effort edit, a progression method edit, or both: the same
                // exercise, sets and reps as the canonical row.
                const rp=row.reviewedPrescription,method=rp?.method;
                if(old.status!=='planned'||row.userOwned!==true||row.protected||ref.userOwned||ref.protected||
                    rp?.policyVersion!=='reviewed-program-prescription-v1'||rp.progression!=='engine'||
                    Object.keys(rp).sort().join(',')!==(method===undefined?'policyVersion,progression':'method,policyVersion,progression')||
                    method!==undefined&&method!==row.prescription.progressionMethod||
                    locks.has(row.slotId)||ref.exerciseId!==row.exerciseId||ref.sets!==row.sets||
                    !same(ref.prescription.reps,row.prescription.reps)||
                    ref.prescription.rir===row.prescription.rir&&ref.prescription.progressionMethod===row.prescription.progressionMethod||
                    method===undefined&&ref.prescription.progressionMethod!==row.prescription.progressionMethod)return null;
                const replay=reviewedProgramPrescription({...base,status:'planned',protectedSlotIds:[...locks]},target,ref,catalog,
                    {sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,...(method!==undefined?{method}:{})});
                if(!replay||!same(replay,row))return null;
                target.exercises[index]=replay;locks.add(row.slotId);edited.push({weekId:old.id,slotId:row.slotId});
            }
        }
        if(!same(executable(base),executable(old))||!same([...locks].sort(order),[...old.protectedSlotIds].sort(order)))return null;
        const audit=auditFixedSwapWeek(old,catalog);
        if(audit?.status!=='pass'||!same(auditSorted(audit),auditSorted(old.audit)))return null;
    }
    return edited.length||allowPristine?{kind:'exact_automatic_effort_replay',edited,exactExecutable:true,
        exactAudit:true,exactConstraints:true,recipeFingerprint:await fingerprint(plan.constructionRecipe)}:null;
}
// Initial topology editing authority: an exact, authored finite block.
// Recompile the whole original recipe with a single explicit visit change.
// Existing dose, time, fatigue, equipment, visit and phase continuity
// constraints remain in force; no unrelated roster change is accepted.
async function reviewProgramTopologyEdit(workspace,request,source,cache=null){
    const q=request.topologyEdit,catalog=request.catalog;
    if(workspace.activeWorkout||source.continuous||source.customCatalogSnapshots||source.archivedBlocks?.length||
        source.futureBlockIntent||source.peakEvent||source.trainingMaxBases?.length||source.percentageRecalibrations?.length||
        request.targetPolicyVersion!==source.policyVersion||!q||!['add','remove','move'].includes(q.action)||
        !key(q.blockId)||!key(q.slotId)||!Array.isArray(catalog)||!catalog.length||
        Object.keys(request).sort().join(',')!=='catalog,expectedPlanRevision,expectedWorkspaceRevision,operation,sourcePlanId,targetPolicyVersion,topologyEdit'||
        Object.keys(q).sort().join(',')!==({add:'action,blockId,dayId,exerciseId,sets,slotId',
            remove:'action,blockId,slotId',move:'action,blockId,dayId,slotId'}[q.action]))
        return fail('EXACT_FINITE_TOPOLOGY_SCOPE_REQUIRED');
    const saved=cache?.saved??await restoreSavedConstruction(source,catalog);
    if(saved.status!=='saved_construction_ready'||
        (saved.construction.input.catalog!==catalog&&!same(saved.construction.input.catalog,catalog)))
        return fail('EXACT_EXPLICIT_TOPOLOGY_RECIPE_REQUIRED');
    if(saved.construction.kind==='automatic')return reviewAutomaticTopologyEdit(workspace,request,source,saved,cache);
    // Only the detached input is edited; the catalog is the exact
    // restored read-only authority on private discovery snapshots.
    // All construction and independent audits still run for every edit.
    const discovery=cache?.discovery&&cache.saved===saved;
    const {catalog:sourceCatalog,...recipeInput}=saved.construction.input;
    const construction=discovery?{...saved.construction,input:{...structuredClone(recipeInput),catalog:sourceCatalog}}:
        structuredClone(saved.construction),phase=construction.input.phases.find(p=>p.id===q.blockId),
        block=source.weeks.filter(w=>w.blockId===q.blockId);
    if(!phase||!block.length||block.some(w=>w.status!=='planned')||
        !['foundation','hypertrophy_accumulation','mixed_accumulation','maintenance'].includes(phase.phase)||
        phase.pairs?.length||phase.automaticTechniques||phase.alternatingUpperLower||
        source.weeks.some(w=>w.reviewedPairEdit||w.reviewedExerciseOrder||w.exerciseSwapSelections?.length||
            w.protectedSlotIds.length||w.accessoryRecoverySlotIds?.length||
            w.sessions.some(d=>d.executionGroups?.length||d.exercises.some(e=>manual(e)||e.reviewedPrescription||
                e.prescription.restAdjustment||e.prescription.advancedTechnique||e.prescription.percentageProtocol||
                e.prescription.strengthScheme||e.prescription.straightCurve||e.prescription.legacyPercentageReference||
                e.prescription.legacyAdvancedProgression))))
        return fail('EXACT_UNISSUED_ORDINARY_TOPOLOGY_BLOCK_REQUIRED');
    const baseline=cache?.baseline??planCycle(saved.construction.input);
    const sameBuilt=(old,built)=>!!built&&same(executable(old),executable(built))&&
        same(auditSorted(old.audit),auditSorted(built.audit))&&same(old.rows,built.rows)&&
        same(old.constructionLimits,built.constructionLimits)&&same(old.doseContinuity??null,built.doseContinuity??null);
    if(!cache?.sourceVerified){
        if(baseline.status!=='cycle_constructed_for_review'||baseline.proposal.weeks.length!==source.weeks.length||
            source.weeks.some((w,i)=>!sameBuilt(w,baseline.proposal.weeks[i])))
            return fail('EXACT_TOPOLOGY_SOURCE_RECONSTRUCTION_REQUIRED');
        if(cache)cache.sourceVerified=true;
    }
    const visit=phase.visits.find(v=>v.id===q.slotId);
    if(q.action==='add'){
        const ex=catalog.find(e=>e.id===q.exerciseId),day=phase.days.find(d=>d.id===q.dayId);
        if(visit||!day||!ex||ex.flags.compound||ex.flags.barbell||ex.flags.bodyweight||
            !int(q.sets,2,8)||!catalogExerciseEligible(ex,new Set(day.equipmentOverride??construction.input.equipment),
                construction.input.allowBodyweight,new Set(construction.input.excludedExerciseIds))||
            phase.visits.some(v=>v.dayId===q.dayId&&v.exerciseId===q.exerciseId))
            return fail('EXACT_ISOLATION_ADDITION_REQUIRED');
        // Necessary bounds with the exact unchanged roster. If adding the
        // requested sets already exceeds a hard weekly or day visit cap,
        // no alternative solver allocation may make this exact edit fit.
        // This shortcut is shared by Save and discovery, never a positive
        // approximation or a relaxed cap.
        if(block.some(w=>w.audit.workingSets+q.sets>phase.maximumWorkingSets||
            w.sessions.find(s=>s.dayId===q.dayId)?.exercises.length>=day.maxVisits))
            return fail('TOPOLOGY_DOSE_TIME_OR_CONSTRAINT_REVIEW_REQUIRED',{reason:'EXACT_ADDITION_HARD_CAP'});
        const p=visitPrescription(ex,'hypertrophy_isolation',phase.phase);
        if(!p)return fail('TOPOLOGY_ADDITION_PRESCRIPTION_UNAVAILABLE');
        // An exact addition cannot alter any other executable row. Refuse
        // impossible destinations before allocating a full cycle. Use only
        // immutable explicit maximums (not predecessor-derived minimums or
        // preferences), and the no-pair visit's exact incremental clock.
        // Passing these necessary checks is NOT an eligibility result:
        // full construction, independent audit and workspace validation
        // below remain mandatory for every possible candidate.
        const cost=45+q.sets*(ex.flags.unilateral?70:35)+(q.sets-1)*p.restSeconds;
        const hardDirect=construction.input.athleteDoseBounds.filter(t=>t.id.startsWith('direct.'))
            .map(t=>({id:t.id,max:t.max,added:catalogDirectCredit(ex,t.id.slice(7))*q.sets})).filter(t=>t.added>0);
        if(block.some(w=>w.audit.days.some(d=>d.dayId===q.dayId&&d.seconds+cost>day.maximumSeconds)||
            hardDirect.some(t=>w.audit.ledgers.some(l=>l.id===t.id&&l.max===t.max&&l.actual+t.added>t.max))))
            return fail('TOPOLOGY_DOSE_TIME_OR_CONSTRAINT_REVIEW_REQUIRED',{reason:'EXACT_ADDITION_TIME_OR_DIRECT_CAP'});
        phase.visits.push({id:q.slotId,dayId:q.dayId,exerciseId:q.exerciseId,requiredSets:q.sets,minimumVisitSets:q.sets,maximumSets:q.sets,
            role:'hypertrophy_isolation',activeSeconds:ex.flags.unilateral?70:35,setupSeconds:45,restSeconds:p.restSeconds});
    }else{
        if(!visit||visit.role!=='hypertrophy_isolation'||!int(visit.requiredSets,2,20)||
            visit.requiredSets!==visit.minimumVisitSets||visit.requiredSets!==visit.maximumSets)
            return fail('EXACT_FIXED_ISOLATION_VISIT_REQUIRED');
        if(q.action==='remove')phase.visits=phase.visits.filter(v=>v.id!==q.slotId);
        else{
            const day=phase.days.find(d=>d.id===q.dayId);
            if(!day||q.dayId===visit.dayId||phase.visits.some(v=>v.dayId===q.dayId&&v.exerciseId===visit.exerciseId))
                return fail('EXACT_DISTINCT_TOPOLOGY_DESTINATION_REQUIRED');
            visit.dayId=q.dayId;
        }
    }
    const built=planCycle(construction.input);
    if(built.status!=='cycle_constructed_for_review'||built.proposal.weeks.length!==source.weeks.length)
        return fail('TOPOLOGY_DOSE_TIME_OR_CONSTRAINT_REVIEW_REQUIRED',built.detail??built.reason??null);
    const next=structuredClone(source),diff=[];
    for(const [i,old] of source.weeks.entries()){
        const generated=built.proposal.weeks[i];
        if(old.blockId!==q.blockId){
            if(!sameBuilt(old,generated))return fail('TOPOLOGY_OUTSIDE_BLOCK_CHANGED',old.id);
            continue;
        }
        const a=bySlot(old),b=bySlot(generated),prior=a?.get(q.slotId),after=b?.get(q.slotId);
        if(!a||!b||generated.audit.status!=='pass'||!same([...a].filter(([id])=>id!==q.slotId).sort((x,y)=>order(x[0],y[0])),
            [...b].filter(([id])=>id!==q.slotId).sort((x,y)=>order(x[0],y[0])))||
            old.sessions.some((d,j)=>!same(d.exercises.filter(e=>e.slotId!==q.slotId),generated.sessions[j]?.exercises.filter(e=>e.slotId!==q.slotId)))||
            (q.action==='add'?!!prior||!after||after.dayId!==q.dayId||after.exercise.exerciseId!==q.exerciseId||after.exercise.sets!==q.sets:
                q.action==='remove'?!prior||!!after:!prior||!after||after.dayId!==q.dayId||!same(prior.exercise,after.exercise)))
            return fail('TOPOLOGY_UNRELATED_PRESCRIPTION_CHANGED',old.id);
        const week={...structuredClone(generated),id:old.id,status:'planned',protectedSlotIds:[]};
        next.weeks[i]=week;
        const audited=auditFixedSwapWeek(week,catalog);
        if(!audited||audited.status!=='pass'||!same(auditSorted(audited),auditSorted(week.audit)))
            return fail('TOPOLOGY_INDEPENDENT_AUDIT_REQUIRED',old.id);
        diff.push({kind:'program_topology',action:q.action,weekId:old.id,slotId:q.slotId,
            from:prior??null,to:after??null,previousSets:old.audit.workingSets,proposedSets:week.audit.workingSets,
            previousDays:old.audit.days,proposedDays:week.audit.days,previousLedgers:old.audit.ledgers,proposedLedgers:week.audit.ledgers});
    }
    const verifiedCatalog=discovery&&cache.sourceVerified&&construction.input.catalog===sourceCatalog?
        {catalog:sourceCatalog,fingerprint:source.constructionRecipe.catalogFingerprint}:null;
    next.revision++;next.constructionRecipe=await captureConstructionRecipe(next,construction,verifiedCatalog);
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===next.id?next:p)}))
        return fail('INVALID_PROGRAM_TOPOLOGY_WORKSPACE');
    if(cache?.discovery)return {status:'topology_candidate_eligible'};
    return envelopeReview(workspace,request,source,next,diff,block.map(w=>w.id),
        {topologyEditRequest:structuredClone(request),exactCanonicalReconstruction:true,recipeUpdated:true});
}
// Read-only discovery uses the identical review function as Save. Cache
// lives inside one immutable snapshot only; it is never accepted from a caller.
// Every candidate still passes the full destination and independent audit.
export async function readProgramTopologyOptions(workspace,request={},catalog){
    const {planId,blockId,dayId:requestedDayId,expectedWorkspaceRevision,expectedPlanRevision}=request;
    if(!validateWorkspace(workspace)||workspace.revision!==expectedWorkspaceRevision)return fail('STALE_WORKSPACE');
    const source=workspace.plans.find(p=>p.id===planId);
    if(!source||source.revision!==expectedPlanRevision)return fail('STALE_PLAN');
    if(workspace.activeWorkout||source.libraryDisposition!==undefined||!key(blockId)||
        (requestedDayId!==undefined&&!key(requestedDayId))||
        Object.keys(request).sort().join(',')!==(requestedDayId===undefined?'blockId,expectedPlanRevision,expectedWorkspaceRevision,planId':
            'blockId,dayId,expectedPlanRevision,expectedWorkspaceRevision,planId'))
        return fail('EXACT_TOPOLOGY_OPTIONS_SCOPE_REQUIRED');
    const block=source.weeks.filter(w=>w.blockId===blockId);
    if(!block.length)return fail('UNKNOWN_TOPOLOGY_BLOCK');
    if(requestedDayId!==undefined&&!block.some(w=>w.sessions.some(d=>d.dayId===requestedDayId)))return fail('UNKNOWN_TOPOLOGY_DAY');
    const saved=await restoreSavedConstruction(source,catalog);
    if(saved.status!=='saved_construction_ready')return fail(saved.reason??'SAVED_CONSTRUCTION_REVIEW_REQUIRED');
    const input=saved.construction.input,actualCatalog=input.catalog,phase=input.phases.find(p=>p.id===blockId);
    if(!phase)return fail('EXACT_TOPOLOGY_BLOCK_RECIPE_REQUIRED');
    const cache={saved,discovery:true,sourceVerified:false};
    if(saved.construction.kind==='automatic'){
        const reference=structuredClone(input);delete reference.reviewedTopologyEdits;
        await planAhead(reference);
        cache.automatic={compiled:compileAutomaticIntent(reference),built:planAutomaticCycle(reference)};
        cache.baseline=rebuildReviewedAutomaticTopology(input,cache.automatic);
    }else cache.baseline=planCycle(input);
    const base={operation:'edit_program_topology',sourcePlanId:source.id,expectedWorkspaceRevision:workspace.revision,
        expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,catalog:actualCatalog};
    const checked=new Map();
    const check=async edit=>{
        const id=JSON.stringify(edit);
        if(checked.has(id))return checked.get(id);
        const result=await reviewProgramTopologyEdit(workspace,{...base,topologyEdit:edit},source,cache);
        const option=result.status==='topology_candidate_eligible'?{eligible:true,topologyEdit:edit}:
            {eligible:false,reason:result.reason??'TOPOLOGY_REVIEW_REQUIRED'};
        checked.set(id,option);return option;
    };
    const ids=new Set(source.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.slotId))));
    const newSlot=(dayId,exerciseId)=>{
        let id='topology:'+dayId+':'+exerciseId;for(let n=1;ids.has(id);n++)id='topology:'+dayId+':'+exerciseId+':'+n;
        return id;
    };
    const days=[],dayIds=[...new Set(block.flatMap(w=>w.sessions.map(d=>d.dayId)))];
    const slots=new Map();for(const w of block)for(const d of w.sessions)for(const e of d.exercises)
        if(!slots.has(e.slotId))slots.set(e.slotId,{dayId:d.dayId,exerciseId:e.exerciseId});
    // A single real review provides the same scope refusal for every
    // candidate on a locked or unsupported block, without N solver calls.
    const probe=slots.size?await check({action:'remove',blockId,slotId:slots.keys().next().value}):null;
    const scopeReasons=new Set(['EXACT_FINITE_TOPOLOGY_SCOPE_REQUIRED','EXACT_UNISSUED_ORDINARY_TOPOLOGY_BLOCK_REQUIRED',
        'EXACT_TOPOLOGY_SOURCE_RECONSTRUCTION_REQUIRED','EXACT_AUTOMATIC_TOPOLOGY_SOURCE_RECONSTRUCTION_REQUIRED',
        'EXACT_ORDINARY_AUTOMATIC_TOPOLOGY_SCOPE_REQUIRED','AUTOMATIC_TOPOLOGY_ADVANCED_OWNERSHIP_REVIEW_REQUIRED']);
    const blocked=probe&&!probe.eligible&&scopeReasons.has(probe.reason)?probe.reason:null;
    // An optional day scope avoids enumerating unrelated add/remove rows.
    // Move destinations remain the entire block; every returned option
    // follows the same exact review as the full-block read.
    for(const dayId of dayIds.filter(id=>requestedDayId===undefined||id===requestedDayId)){
        const limit=block[0].constructionLimits?.swapPolicy;
        const equipment=limit?.dayEquipment?.find(d=>d.dayId===dayId)?.equipment??[];
        const options=[],refusals=[];
        const automaticVisits=cache.automatic?.compiled?.contract?.phases?.find(p=>p.id===blockId)?.visits??[];
        const candidates=actualCatalog.filter(ex=>!ex.flags.compound&&!ex.flags.barbell&&!ex.flags.bodyweight&&
            catalogExerciseEligible(ex,new Set(equipment),limit?.allowBodyweight??false,new Set(limit?.excludedExerciseIds??[]))&&
            (saved.construction.kind!=='automatic'||automaticVisits.some(v=>v.dayId===dayId&&v.exerciseId===ex.id&&v.role==='hypertrophy_isolation')));
        if(!blocked)for(const ex of candidates){
            const slotId=newSlot(dayId,ex.id),allowedSets=[],refusedSets=[];
            for(let sets=2;sets<=8;sets++){
                const result=await check({action:'add',blockId,dayId,exerciseId:ex.id,slotId,sets});
                if(result.eligible)allowedSets.push(sets);else refusedSets.push({sets,reason:result.reason});
            }
            if(allowedSets.length)options.push({exerciseId:ex.id,slotId,allowedSets,minimumSets:allowedSets[0],maximumSets:allowedSets.at(-1),refusedSets});
            else refusals.push({exerciseId:ex.id,reason:refusedSets[0]?.reason??'TOPOLOGY_REVIEW_REQUIRED',refusedSets});
        }
        const rows=[];
        for(const [slotId,row] of slots)if(row.dayId===dayId){
            const remove=blocked?{eligible:false,reason:blocked}:await check({action:'remove',blockId,slotId});
            const destinations=[];
            for(const to of dayIds.filter(id=>id!==dayId))
                destinations.push({dayId:to,...(blocked?{eligible:false,reason:blocked}:await check({action:'move',blockId,slotId,dayId:to}))});
            rows.push({slotId,exerciseId:row.exerciseId,canRemove:remove.eligible,remove,
                canMoveTo:destinations.filter(d=>d.eligible).map(d=>d.dayId),destinations});
        }
        days.push({dayId,canAdd:options.length>0,addCandidates:options,addRefusals:refusals,
            addReason:options.length?null:blocked??'NO_FEASIBLE_ISOLATION_ADDITION',slots:rows});
    }
    return {status:'program_topology_options_ready',planId,blockId,workspaceRevision:workspace.revision,planRevision:source.revision,
        days,...(requestedDayId!==undefined?{dayId:requestedDayId}:{}),scopeReason:blocked,readOnly:true,requiresFreshReview:true};
}
// Explicitly relinquish a reviewed ordinary prescription, not identity
// ownership or a separately reviewed rest interval. Rebuild the original
// canonical recipe and prove the exact authored row can be replayed from it.
async function reviewProgramPrescriptionReset(workspace,request,source){
    const q=request.prescriptionReset;
    if(workspace.activeWorkout||source.continuous||source.customCatalogSnapshots||source.archivedBlocks?.length||
        source.futureBlockIntent||source.peakEvent||request.targetPolicyVersion!==source.policyVersion||
        !q||Object.keys(q).sort().join(',')!=='dayId,slotId,weekId'||![q.dayId,q.slotId,q.weekId].every(key)||
        !Array.isArray(request.catalog)||!request.catalog.length||
        Object.keys(request).sort().join(',')!=='catalog,expectedPlanRevision,expectedWorkspaceRevision,operation,prescriptionReset,sourcePlanId,targetPolicyVersion')
        return fail('EXACT_ORDINARY_PRESCRIPTION_RESET_SCOPE_REQUIRED');
    const index=source.weeks.findIndex(w=>w.id===q.weekId),old=source.weeks[index],
        session=old?.sessions.find(s=>s.dayId===q.dayId),row=session?.exercises.find(e=>e.slotId===q.slotId);
    if(!row||source.weeks.slice(index).some(w=>w.status!=='planned')||
        row.userOwned!==true||row.protected||row.reviewedPrescription?.policyVersion!=='reviewed-program-prescription-v1'||
        row.reviewedPrescription.progression!=='engine'||!old.protectedSlotIds.includes(q.slotId)||
        old.exerciseSwapSelections?.some(x=>x.slotId===q.slotId&&x.exerciseId!==row.exerciseId)||session.executionGroups?.some(g=>g.optionIds.includes(q.slotId))||
        old.accessoryRecoverySlotIds?.includes(q.slotId))
        return fail('EXACT_REVIEWED_ORDINARY_RESET_ROW_REQUIRED');
    // A swapped lift gives back its targets and stays the lift they chose.
    const swapped=old.exerciseSwapSelections?.some(x=>x.slotId===q.slotId)===true;
    const saved=await restoreSavedConstruction(source,request.catalog);
    if(saved.status!=='saved_construction_ready'||!same(saved.construction.input.catalog,request.catalog))
        return fail('EXACT_PROGRAM_RESET_RECIPE_REQUIRED');
    const before=auditFixedSwapWeek(old,request.catalog);
    if(!before||before.status!=='pass'||!same(auditSorted(before),auditSorted(old.audit)))
        return fail('PROGRAM_RESET_SOURCE_AUDIT_MISMATCH');
    if(saved.construction.kind==='automatic')await topologyAhead(saved.construction.input);
    const built=saved.construction.kind==='automatic'?rebuildReviewedAutomaticTopology(saved.construction.input):planCycle(saved.construction.input);
    const reference=built.status==='cycle_constructed_for_review'&&built.proposal.weeks.find(w=>
        w.blockId===old.blockId&&w.weekInBlock===old.weekInBlock&&w.absoluteWeek===old.absoluteWeek);
    let canonical=reference&&reference.sessions.find(s=>s.dayId===q.dayId)?.exercises.find(e=>e.slotId===q.slotId);
    // The program's row with the lift they swapped in: a swap keeps the
    // prescription and only makes room for a slower setup or a second arm.
    if(canonical&&swapped&&canonical.exerciseId!==row.exerciseId){
        const defs=new Map(request.catalog.map(e=>[e.id,e])),base=canonical;
        const direct={...base,exerciseId:row.exerciseId,setupSeconds:row.setupSeconds};
        canonical=[swapTiming(base,defs.get(base.exerciseId),defs.get(row.exerciseId)).activeSeconds,base.activeSeconds,Math.min(600,base.activeSeconds*2)]
            .map(activeSeconds=>({...direct,activeSeconds})).find(c=>c.activeSeconds<=row.activeSeconds&&
                Math.max(c.activeSeconds,Math.ceil(c.activeSeconds*row.prescription.reps[1]/c.prescription.reps[1]))===row.activeSeconds)??direct;
    }
    if(!canonical||canonical.exerciseId!==row.exerciseId||canonical.userOwned||canonical.protected||canonical.reviewedPrescription||
        !swapped&&reference.protectedSlotIds?.includes(q.slotId)||canonical.prescription.progressionSelection?.source==='manual')
        return fail('CANONICAL_PROGRAM_RESET_REFERENCE_REQUIRED');
    const reset=structuredClone(canonical);
    const eligibility={...old,protectedSlotIds:old.protectedSlotIds.filter(id=>id!==q.slotId)};
    const referenceDay={...session,exercises:session.exercises.map(e=>e.slotId===q.slotId?canonical:e)};
    const choice={sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,
        ...(row.reviewedPrescription.method?{method:row.reviewedPrescription.method}:{})};
    // Rest can have been reviewed before or after the prescription.
    // Accept only a byte-exact reproduction of one of those two paths.
    const replay=reviewedProgramPrescription(eligibility,referenceDay,canonical,request.catalog,choice);
    // The rep bridge follows the lift that was in the slot when the targets
    // were set, which can be the one before the swap.
    const plain=e=>{if(!swapped)return e;const {repFlex,...prescription}=e.prescription;return {...e,prescription};};
    const equal=(x,y)=>same(plain(x),plain(y));
    let matches=replay&&equal(replay,row);
    if(row.prescription.restAdjustment){
        if(!validReviewedRest(row.prescription))return fail('PROGRAM_RESET_REVIEWED_REST_REQUIRED');
        reset.prescription=reviewedAccessoryRest(reset.prescription,row.prescription.restSeconds);
        if(!reset.prescription)return fail('PROGRAM_RESET_REVIEWED_REST_REQUIRED');
        const restFirst=reviewedProgramPrescription(eligibility,{...referenceDay,
            exercises:referenceDay.exercises.map(e=>e.slotId===q.slotId?reset:e)},reset,request.catalog,choice);
        const restAfter=replay&&reviewedAccessoryRest(replay.prescription,row.prescription.restSeconds);
        matches=!!(restFirst&&equal(restFirst,row)||restAfter&&equal({...replay,prescription:restAfter},row));
    }
    if(!matches)return fail('EXACT_PROGRAM_RESET_REPLAY_REQUIRED');
    const next=structuredClone(source),week=next.weeks[index],day=week.sessions.find(s=>s.dayId===q.dayId);
    day.exercises[day.exercises.findIndex(e=>e.slotId===q.slotId)]=reset;
    if(!Array.isArray(week.rows)||week.rows.filter(r=>r.optionId===q.slotId&&r.sets===row.sets).length!==1)
        return fail('PROGRAM_RESET_ROSTER_AUDIT_REQUIRED');
    week.rows.find(r=>r.optionId===q.slotId).sets=reset.sets;
    if(!swapped)week.protectedSlotIds=eligibility.protectedSlotIds;
    const after=auditFixedSwapWeek(week,request.catalog);
    if(!after||after.status!=='pass'||after.workingSets-before.workingSets!==reset.sets-row.sets)
        return fail('PROGRAM_RESET_DOSE_OR_TIME_REVIEW_REQUIRED',after);
    const changed=new Set(after.ledgers.filter(t=>t.actual!==before.ledgers.find(v=>v.id===t.id)?.actual).map(t=>t.id));
    if(next.weeks.slice(index+1).some(w=>(w.doseContinuity??[]).some(t=>changed.has(t.id))))
        return fail('PROGRAM_RESET_FUTURE_DOSE_REVIEW_REQUIRED');
    week.audit=after;next.revision++;
    next.constructionRecipe=await captureConstructionRecipe(next,saved.construction);
    const candidate={...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)};
    if(!validateWorkspace(candidate))return fail('INVALID_PROGRAM_RESET_WORKSPACE');
    const replayProof=await exactAutomaticEffortReplay(next,saved.construction,{allowPristine:true});
    // The same proof a target edit takes: a rebuild that only adds rows in the
    // time the reset frees, or comes out as the rebuild without the reset,
    // keeps the reset exactly (Dec 30: light weeks let week 4's rebuild add a
    // leg extension, and Back to automatic was refused).
    const preflight=replayProof?null:await exactPrescriptionReconstruction(candidate,workspace.revision,next,index,saved.construction,source);
    if(preflight)return fail('PROGRAM_RESET_EXACT_RECONSTRUCTION_REQUIRED',preflight.reason);
    return envelopeReview(workspace,request,source,next,[{kind:'program_prescription_reset',weekId:week.id,dayId:q.dayId,slotId:q.slotId,
        exerciseId:row.exerciseId,from:{sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,method:row.prescription.progressionMethod},
        to:{sets:reset.sets,reps:reset.prescription.reps,rir:reset.prescription.rir,method:reset.prescription.progressionMethod},
        restPreserved:reset.prescription.restSeconds===row.prescription.restSeconds,previousSets:before.workingSets,proposedSets:after.workingSets,
        beforeSeconds:before.days.find(d=>d.dayId===q.dayId).seconds,afterSeconds:after.days.find(d=>d.dayId===q.dayId).seconds}],
        [week.id],{prescriptionResetRequest:structuredClone(request),exactCanonicalReplay:true,recipeUpdated:true});
}
// Requests of a program batch whose exact reconstruction the batch proves
// once for all its steps (reviewProgramBatch); never set from outside.
const DEFERRED_EXACT_RECONSTRUCTION=new WeakSet();
// Exact reconstruction of an edited plan from week index on, with every row
// reserved: null when the planner keeps every reserved row as it is, else the
// refusal detail. With the rows reserved, a reconstruction that only adds
// rows (time the edit freed) still keeps the athlete's edit exactly: the
// added rows are not taken, and nothing reserved changed or was removed.
// The suffix rebuilt with every row held in place, as the solver sees it now.
async function lockedSuffixRebuild(candidate,workspaceRevision,plan,index,construction){
    const exact=structuredClone(plan);
    for(const w of exact.weeks.slice(index))w.protectedSlotIds=[...new Set([...w.protectedSlotIds,...w.sessions.flatMap(s=>s.exercises.map(e=>e.slotId))])].sort(order);
    return reviewPlanOperation({...candidate,plans:candidate.plans.map(p=>p.id===exact.id?exact:p)},
        {operation:'optimize',expectedWorkspaceRevision:workspaceRevision,sourcePlanId:exact.id,expectedPlanRevision:exact.revision,
            targetPolicyVersion:exact.policyVersion,construction,scopeWeekIds:exact.weeks.slice(index).map(w=>w.id),
            retentionMode:'constructive',recordConstructionRecipe:true});
}
// How a rebuild came out, without the ids and revisions that differ between
// two copies of one plan.
const rebuildShape=r=>JSON.stringify({status:r.status,reason:r.reason??null,block:r.detail?.detail?.blockId??null,week:r.detail?.detail?.absoluteWeek??null,
    why:r.detail?.detail?.result?.reason??r.detail?.reason??null,diff:r.proposal?.diff?.map(d=>[d.proposedSets-d.previousSets,d.removed?.length??0,d.changed?.length??0])??null});
// source: the plan before the edit. A program the solver can no longer rebuild
// as saved (built by an earlier engine, Dec 28: an Android program from build
// 317 refused every target edit, "the rest of the cycle couldn't stay as
// planned") is held to its own baseline: the edit passes when the rebuild with
// it comes out exactly as the rebuild without it, so the edit itself changes
// nothing else. The edited week's own dose and time audit still applies.
async function exactPrescriptionReconstruction(candidate,workspaceRevision,next,index,construction,source=null){
    const replayProof=await exactAutomaticEffortReplay(next,construction);
    if(replayProof)return null;
    const preflight=await lockedSuffixRebuild(candidate,workspaceRevision,next,index,construction);
    if(preflight.status==='operation_unchanged')return null;
    const diff=preflight.proposal?.diff;
    if(preflight.status==='operation_review'&&Array.isArray(diff)&&diff.length&&diff.every(d=>Array.isArray(d.removed)&&!d.removed.length&&
        Array.isArray(d.changed)&&!d.changed.length&&d.proposedSets>=d.previousSets&&
        (!d.amplifiers||!d.amplifiers.removed?.length&&!d.amplifiers.added?.length)))return null;
    if(source){
        const baseline=await lockedSuffixRebuild({...candidate,plans:candidate.plans.map(p=>p.id===source.id?source:p)},workspaceRevision,source,index,construction);
        if(baseline.status!=='operation_unchanged'&&rebuildShape(baseline)===rebuildShape(preflight))return null;
    }
    return {status:preflight.status,reason:preflight.reason??null,detail:preflight.detail??null,
        diff:diff?.map(d=>({weekId:d.weekId,previousSets:d.previousSets,proposedSets:d.proposedSets}))??null};
}
async function reviewProgramPrescription(workspace,request,source){
    const q=request.prescriptionEdit,catalog=request.catalog;
    // Personal rows use their exact saved definition, never a mutable
    // profile entry. The original continuous block permits only a
    // separately reviewed interior-week method change; renewal is protected.
    if(source.customCatalogSnapshots&&(source.continuous&&!continuousPersonalRestScope(source,source.weeks.find(w=>w.id===q?.weekId))||
        source.archivedBlocks?.length||source.futureBlockIntent||
        !validPlannedCustomRows(source)||!Array.isArray(catalog)||!same(planCustomCatalog(source,catalog),catalog)))
        return fail('EXACT_PERSONAL_PRESCRIPTION_SCOPE_REQUIRED');
    if(workspace.activeWorkout||request.targetPolicyVersion!==source.policyVersion||!q||
        !['dayId,reps,rir,sets,slotId,weekId','dayId,method,reps,rir,sets,slotId,weekId','dayId,method,reps,resetMethod,rir,sets,slotId,weekId'].includes(Object.keys(q).sort().join(','))||
        (q.resetMethod!==undefined&&q.resetMethod!==true)||!key(q.weekId)||!key(q.dayId)||!key(q.slotId)||
        !Array.isArray(catalog)||!catalog.length||source.archivedBlocks?.length)return fail('EXPLICIT_PROGRAM_PRESCRIPTION_REQUIRED');
    const index=source.weeks.findIndex(w=>w.id===q.weekId),old=source.weeks[index],session=old?.sessions.find(s=>s.dayId===q.dayId),row=session?.exercises.find(e=>e.slotId===q.slotId);
    if(!row||source.weeks.slice(index).some(w=>w.status!=='planned'))return fail('UNISSUED_PROGRAM_PRESCRIPTION_REQUIRED');
    // Explicit method-only choice between the two supported personal
    // ordinary issuers. No dose/effort or rest ownership can be changed
    // in the same operation. Actual issuance uses the verified physical
    // history boundary, not an inferred increment or a manual target.
    const personalMethodChange=row.exerciseId.startsWith('custom:')&&q.method!==undefined&&q.method!==row.prescription.progressionMethod;
    const continuousPersonal=!!(source.customCatalogSnapshots&&source.continuous);
    const methodWeek=continuousPersonal?continuousPersonalMethodReviewWeek(source,old,session,row):old;
    const resetMethod=q.resetMethod===true;
    if(resetMethod&&(!continuousPersonal||!personalMethodChange||!row.reviewedPrescription||
        !continuousPersonalRestSelection(old,session,row)))return fail('EXACT_CONTINUOUS_METHOD_RESET_REQUIRED');
    if(continuousPersonal&&(!personalMethodChange||!resetMethod&&!methodWeek))
        return fail('EXACT_CONTINUOUS_PERSONAL_METHOD_ONLY_REQUIRED');
    if(personalMethodChange&&(!['double','dynamic'].includes(q.method)||!['double','dynamic'].includes(row.prescription.progressionMethod)||
        !resetMethod&&!personalMethodSwitchBounds(methodWeek,session,row,catalog,{allowReviewedRest:continuousPersonal})||
        row.sets!==q.sets||!same(row.prescription.reps,q.reps)||row.prescription.rir!==q.rir))
        return fail('PERSONAL_PROGRESSION_METHOD_TRANSITION_REVIEW_REQUIRED');
    if(row.sets===q.sets&&same(row.prescription.reps,q.reps)&&row.prescription.rir===q.rir&&(q.method===undefined||q.method===row.prescription.progressionMethod))return fail('PROGRAM_PRESCRIPTION_UNCHANGED');
    const before=auditFixedSwapWeek(old,catalog);
    if(!before||before.status!=='pass'||!same(auditSorted(before),auditSorted(old.audit)))return fail('PROGRAM_PRESCRIPTION_SOURCE_AUDIT_MISMATCH');
    const saved=await restoreSavedConstruction(source,catalog);
    if(saved.status!=='saved_construction_ready')return fail('PROGRAM_PRESCRIPTION_RECIPE_REQUIRED');
    let edited;
    if(resetMethod){
        // Restore the exact reference row from independent canonical
        // construction. Never synthesize a new selection or clear the
        // personal identity lock. Preserve any independently reviewed rest.
        const built=planCycle(saved.construction.input);
        const reference=built.status==='cycle_constructed_for_review'&&built.proposal.weeks.find(w=>
            w.blockId===old.blockId&&w.weekInBlock===old.weekInBlock&&w.absoluteWeek===old.absoluteWeek);
        const canonical=reference&&reference.sessions.find(s=>s.dayId===q.dayId)?.exercises.find(e=>e.slotId===q.slotId);
        if(!canonical||canonical.exerciseId!==row.exerciseId||canonical.prescription.progressionMethod!==q.method||
            canonical.sets!==row.sets||canonical.activeSeconds!==row.activeSeconds||canonical.setupSeconds!==row.setupSeconds||
            !same(canonical.prescription.reps,row.prescription.reps)||canonical.prescription.rir!==row.prescription.rir)
            return fail('CANONICAL_PERSONAL_METHOD_RESET_REFERENCE_REQUIRED');
        edited=structuredClone(canonical);
        if(row.prescription.restAdjustment){
            if(!validReviewedPersonalMethodRest(old,row))return fail('CANONICAL_PERSONAL_METHOD_RESET_REST_REQUIRED');
            edited.prescription=reviewedAccessoryRest(edited.prescription,row.prescription.restSeconds);
            if(!edited.prescription)return fail('CANONICAL_PERSONAL_METHOD_RESET_REST_REQUIRED');
        }
        const referenceDay={...session,exercises:session.exercises.map(e=>e.slotId===row.slotId?edited:e)};
        const eligibility=continuousPersonalMethodReviewWeek(source,old,referenceDay,edited);
        const replay=eligibility&&reviewedProgramPrescription(eligibility,referenceDay,edited,catalog,
            {sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,method:row.prescription.progressionMethod},{allowReviewedRest:true});
        if(!replay||!same(replay,row))return fail('CANONICAL_PERSONAL_METHOD_RESET_REPLAY_REQUIRED');
    }else edited=reviewedProgramPrescription(methodWeek,session,row,catalog,q,{allowReviewedRest:continuousPersonal});
    if(!edited)return fail('PROGRAM_PRESCRIPTION_OUTSIDE_REVIEWED_POLICY');
    const next=structuredClone(source),week=next.weeks[index],day=week.sessions.find(s=>s.dayId===q.dayId);
    day.exercises[day.exercises.findIndex(e=>e.slotId===q.slotId)]=edited;
    if(!Array.isArray(week.rows)||week.rows.filter(r=>r.optionId===q.slotId&&r.sets===row.sets).length!==1)return fail('PROGRAM_PRESCRIPTION_ROSTER_AUDIT_REQUIRED');
    week.rows.find(r=>r.optionId===q.slotId).sets=q.sets;
    const after=auditFixedSwapWeek(week,catalog);
    if(!after||after.status!=='pass'||after.workingSets-before.workingSets!==q.sets-row.sets)return fail('PROGRAM_PRESCRIPTION_DOSE_OR_TIME_REVIEW_REQUIRED',after);
    // Other weeks' saved predecessor evidence is not silently rewritten.
    const changedLedgers=new Set(after.ledgers.filter(t=>t.actual!==before.ledgers.find(v=>v.id===t.id)?.actual).map(t=>t.id));
    if(next.weeks.slice(index+1).some(w=>(w.doseContinuity??[]).some(t=>changedLedgers.has(t.id))))
        return fail('PROGRAM_PRESCRIPTION_FUTURE_DOSE_REVIEW_REQUIRED');
    week.audit=after;next.revision++;
    week.protectedSlotIds=[...new Set([...week.protectedSlotIds,q.slotId])].sort(order);
    next.constructionRecipe=await captureConstructionRecipe(next,saved.construction);
    const candidate={...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)};
    if(source.customCatalogSnapshots&&!validPlannedCustomRows(next)||!validateWorkspace(candidate))return fail('INVALID_PROGRAM_PRESCRIPTION_WORKSPACE');
    // Exact reconstruction is a stronger check than an isolated time/dose
    // audit: all existing rows are temporarily reserved so no solver change
    // can compensate for an invalid athlete edit. The temporary locks are
    // never persisted. Reuse the actual phase and predecessor constraints.
    if(row.prescription.restAdjustment&&(source.customCatalogSnapshots||row.exerciseId.startsWith('custom:'))||personalMethodChange){
        // A composed personal same-dose edit must reproduce the exact single week
        // without widening its scope or replacing the saved rest choice.
        const composed=await reviewPlanOperation(candidate,{operation:'optimize',expectedWorkspaceRevision:workspace.revision,
            sourcePlanId:next.id,expectedPlanRevision:next.revision,targetPolicyVersion:next.policyVersion,
            scopeWeekIds:[week.id],construction:saved.construction,recordConstructionRecipe:true});
        if(composed.status!=='operation_unchanged')return fail('PROGRAM_PRESCRIPTION_EXACT_RECONSTRUCTION_REQUIRED',composed.reason);
    }
    // A batch proves the whole edited suffix once, after its last step.
    if(!DEFERRED_EXACT_RECONSTRUCTION.has(request)){
        const preflight=await exactPrescriptionReconstruction(candidate,workspace.revision,next,index,saved.construction,source);
        if(preflight)return fail('PROGRAM_PRESCRIPTION_EXACT_RECONSTRUCTION_REQUIRED',preflight);
    }
    return envelopeReview(workspace,request,source,next,[{kind:'program_prescription',weekId:week.id,week:week.absoluteWeek,dayId:q.dayId,slotId:q.slotId,
        exerciseId:row.exerciseId,previousSets:before.workingSets,proposedSets:after.workingSets,
        ...(resetMethod?{methodReset:true}:{}),
        from:{sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,method:row.prescription.progressionMethod},to:{sets:edited.sets,reps:edited.prescription.reps,rir:edited.prescription.rir,method:edited.prescription.progressionMethod},
        beforeSeconds:before.days.find(d=>d.dayId===q.dayId).seconds,afterSeconds:after.days.find(d=>d.dayId===q.dayId).seconds,
        ledgerChanges:after.ledgers.filter(t=>changedLedgers.has(t.id)).map(t=>({id:t.id,from:before.ledgers.find(v=>v.id===t.id).actual,to:t.actual}))}],
        [week.id],{prescriptionEditRequest:structuredClone(request),recipeUpdated:true,exactReconstruction:true});
}
async function reviewExerciseOrder(workspace,request,source){
    const q=request.exerciseOrder,catalog=request.catalog;
    // Finite personal plans use their frozen catalog and exact executable
    // recipe, not the current mutable definition or an inferred ordering.
    if(source.customCatalogSnapshots&&(source.continuous||source.archivedBlocks?.length||source.futureBlockIntent||
        !validPlannedCustomRows(source)||!Array.isArray(catalog)||!planCustomCatalog(source,catalog)))
        return fail('EXACT_PERSONAL_ORDER_SCOPE_REQUIRED');
    if(workspace.activeWorkout||request.targetPolicyVersion!==source.policyVersion||
        !q||!key(q.weekId)||!key(q.dayId)||!key(q.slotId)||![-1,1].includes(q.direction)||!Array.isArray(catalog)||!catalog.length)
        return fail('EXPLICIT_EXERCISE_ORDER_REQUIRED');
    const original=source.weeks.find(w=>w.id===q.weekId);
    if(!original||original.status!=='planned')return fail('UNISSUED_EXERCISE_ORDER_REQUIRED');
    const next=structuredClone(source),week=next.weeks.find(w=>w.id===q.weekId),session=week.sessions.find(s=>s.dayId===q.dayId);
    if(!session||session.executionGroups?.length)return fail('PAIRED_ORDER_REQUIRES_PAIR_REVIEW');
    const i=session.exercises.findIndex(e=>e.slotId===q.slotId),j=i+q.direction;
    if(i<0||j<0||j>=session.exercises.length||!orderEditable(session.exercises[i])||!orderEditable(session.exercises[j])||
        source.customCatalogSnapshots&&[session.exercises[i],session.exercises[j]].some(e=>!personalExerciseOrderEditable(original,session,e,catalog)))
        return fail('ORDINARY_ADJACENT_ISOLATION_ORDER_REQUIRED');
    const before=auditFixedSwapWeek(original,catalog);
    if(!before||before.status!=='pass'||!same(auditSorted(before),auditSorted(original.audit)))return fail('EXERCISE_ORDER_SOURCE_AUDIT_MISMATCH');
    const beforeOrder=session.exercises.map(e=>e.slotId);
    [session.exercises[i],session.exercises[j]]=[session.exercises[j],session.exercises[i]];
    const after=auditFixedSwapWeek(week,catalog);
    if(!after||after.status!=='pass'||!same(auditSorted(before),auditSorted(after))||
        !same([...bySlot(original)].sort((a,b)=>order(a[0],b[0])),[...bySlot(week)].sort((a,b)=>order(a[0],b[0]))))
        return fail('EXERCISE_ORDER_AUDIT_CHANGED');
    week.audit=after;week.reviewedExerciseOrder=[...new Set([...(week.reviewedExerciseOrder??[]),q.dayId])].sort(order);
    next.revision++;
    const saved=await restoreSavedConstruction(source,catalog);
    if(source.customCatalogSnapshots&&(saved.status!=='saved_construction_ready'||!validPlannedCustomRows(next)))
        return fail('EXACT_PERSONAL_ORDER_RECIPE_REQUIRED');
    if(saved.status==='saved_construction_ready')next.constructionRecipe=await captureConstructionRecipe(next,saved.construction);
    const candidate={...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)};
    if(!validateWorkspace(candidate))return fail('INVALID_EXERCISE_ORDER_WORKSPACE');
    // When a reviewed personal prescription moves, independently prove the
    // exact reconstructed week before presenting the order change. No other
    // protected row or future week is eligible for implicit modification.
    if(source.customCatalogSnapshots&&[session.exercises[i],session.exercises[j]].some(e=>e.reviewedPrescription)){
        const preflight=await reviewPlanOperation(candidate,{operation:'optimize',expectedWorkspaceRevision:workspace.revision,
            sourcePlanId:next.id,expectedPlanRevision:next.revision,targetPolicyVersion:next.policyVersion,
            scopeWeekIds:[week.id],construction:saved.construction,recordConstructionRecipe:true});
        if(preflight.status!=='operation_unchanged')return fail('PERSONAL_PRESCRIPTION_ORDER_RECONSTRUCTION_REQUIRED',preflight.reason);
    }
    return envelopeReview(workspace,request,source,next,[{kind:'exercise_order',weekId:week.id,week:week.absoluteWeek,dayId:q.dayId,
        previousSets:before.workingSets,proposedSets:after.workingSets,beforeOrder,afterOrder:session.exercises.map(e=>e.slotId)}],[week.id],
        {exerciseOrderRequest:structuredClone(request),recipeUpdated:saved.status==='saved_construction_ready'});
}
// Platform-neutral planned pairing discovery. The returned exact requests
// are review inputs, never approval tokens; the normal plan owner still
// checks revision, catalog, audit, eligibility and consent on application.
export async function reviewPlannedPairRemovals(workspace,{planId,weekId,dayId,expectedWorkspaceRevision,expectedPlanRevision}={},catalog){
    if(!validateWorkspace(workspace)||workspace.revision!==expectedWorkspaceRevision)
        return fail('STALE_WORKSPACE');
    const plan=workspace.plans.find(p=>p.id===planId);
    if(!plan||plan.revision!==expectedPlanRevision)return fail('STALE_PLAN');
    if(workspace.activeWorkout)return fail('EXPLICIT_PAIR_EDIT_REQUIRED');
    const week=plan.weeks.find(w=>w.id===weekId),session=week?.sessions.find(s=>s.dayId===dayId);
    if(!session||week.status!=='planned')return fail('UNISSUED_PAIR_SCOPE_REQUIRED');
    if(!Array.isArray(catalog)||!catalog.length)return fail('EXPLICIT_PAIR_EDIT_REQUIRED');
    const options=[];
    for(const group of session.executionGroups??[]){
        const request={operation:'edit_exercise_pair',expectedWorkspaceRevision,sourcePlanId:planId,expectedPlanRevision,
            targetPolicyVersion:plan.policyVersion,catalog,pairEdit:{action:'remove',weekIds:[weekId],dayId,groupId:group.id}};
        const review=await reviewPlanOperation(workspace,request);
        options.push({groupId:group.id,kind:group.kind,optionIds:[...group.optionIds],eligible:review.status==='operation_review',
            reason:review.status==='operation_review'?null:review.reason,
            ...(review.status==='operation_review'?{review}: {})});
    }
    return {status:'planned_pair_removals_ready',workspaceRevision:expectedWorkspaceRevision,planRevision:expectedPlanRevision,
        planId,weekId,dayId,options,mayAutoApply:false};
}
// Pair picker discovery is a read-only execution of the exact saved-plan
// review, not a second implementation of the compatibility rules.
// Return both orientations independently (order matters), no approval token.
export async function reviewPlannedPairCompatibility(workspace,request={},catalog){
    const {planId,weekIds,dayId,slotId,expectedWorkspaceRevision,expectedPlanRevision,transitionSeconds=20}=request;
    if(!validateWorkspace(workspace)||workspace.revision!==expectedWorkspaceRevision)return fail('STALE_WORKSPACE');
    const plan=workspace.plans.find(p=>p.id===planId);
    if(!plan||plan.revision!==expectedPlanRevision)return fail('STALE_PLAN');
    if(workspace.activeWorkout||plan.libraryDisposition!==undefined||
        Object.keys(request).some(k=>!['planId','weekIds','dayId','slotId','expectedWorkspaceRevision','expectedPlanRevision','transitionSeconds'].includes(k))||
        !key(dayId)||!key(slotId)||!Array.isArray(weekIds)||!int(weekIds.length,1,12)||
        new Set(weekIds).size!==weekIds.length||!int(transitionSeconds,5,120))
        return fail('EXACT_PAIR_COMPATIBILITY_SCOPE_REQUIRED');
    const weeks=plan.weeks.filter(w=>weekIds.includes(w.id)),sessions=weeks.map(w=>w.sessions.find(s=>s.dayId===dayId));
    if(weeks.length!==weekIds.length||weeks.some(w=>w.status!=='planned')||
        new Set(weeks.map(w=>w.blockId)).size!==1||sessions.some(s=>!s?.exercises.some(e=>e.slotId===slotId)))
        return fail('UNISSUED_PAIR_SCOPE_REQUIRED');
    const saved=await restoreSavedConstruction(plan,catalog);
    if(saved.status!=='saved_construction_ready')return fail(saved.reason??'SAVED_CONSTRUCTION_REVIEW_REQUIRED');
    const actualCatalog=saved.construction.input.catalog;
    const groupIds=new Set(weeks.flatMap(w=>w.sessions.flatMap(s=>(s.executionGroups??[]).map(g=>g.id))));
    let groupId='picker-pair';for(let i=1;groupIds.has(groupId);i++)groupId='picker-pair-'+i;
    const candidates=[];
    for(const partner of sessions[0].exercises.filter(e=>e.slotId!==slotId)){
        const options=[];
        for(const kind of ['ordered_sequence','superset'])for(const optionIds of [[slotId,partner.slotId],[partner.slotId,slotId]]){
            const pairEdit={action:'upsert',kind,weekIds:[...weekIds],dayId,groupId,optionIds,
                ...(kind==='superset'?{transitionSeconds}:{})};
            const review=await reviewPlanOperation(workspace,{operation:'edit_exercise_pair',sourcePlanId:planId,
                expectedWorkspaceRevision,expectedPlanRevision,targetPolicyVersion:plan.policyVersion,catalog:actualCatalog,pairEdit});
            const eligible=review.status==='operation_review';
            options.push({kind,optionIds,eligible,...(eligible?{pairEdit,diff:structuredClone(review.proposal.diff)}:
                {reason:review.reason??'PAIR_REVIEW_REQUIRED',detail:structuredClone(review.detail??null)})});
        }
        candidates.push({slotId:partner.slotId,exerciseId:partner.exerciseId,eligible:options.some(x=>x.eligible),options});
    }
    return {status:'planned_pair_compatibility_ready',workspaceRevision:expectedWorkspaceRevision,planRevision:expectedPlanRevision,
        planId,weekIds:[...weekIds],dayId,slotId,candidates,mayAutoApply:false};
}
// Explicit pairing edit: exact rows are retained, only reviewed order/group
// and independently audited timing may change. Never regenerate a workout
// just to link or unlink two existing exercises.
async function reviewExercisePairEdit(workspace,request,source){
    const q=request.pairEdit,catalog=request.catalog;
    if(workspace.activeWorkout||request.targetPolicyVersion!==source.policyVersion||
        !q||!['upsert','remove'].includes(q.action)||!key(q.dayId)||!key(q.groupId)||
        !Array.isArray(catalog)||!catalog.length||!Array.isArray(q.weekIds)||!q.weekIds.length||
        new Set(q.weekIds).size!==q.weekIds.length||
        q.action==='upsert'&&(!['ordered_sequence','superset'].includes(q.kind)||!Array.isArray(q.optionIds)||
            q.optionIds.length!==2||q.optionIds[0]===q.optionIds[1]||q.optionIds.some(id=>!key(id))||
            (q.kind==='superset'&&!int(q.transitionSeconds,5,120))))
        return fail('EXPLICIT_PAIR_EDIT_REQUIRED');
    const selected=source.weeks.filter(w=>q.weekIds.includes(w.id));
    if(selected.length!==q.weekIds.length||selected.some(w=>w.status!=='planned')||
        new Set(selected.map(w=>w.blockId)).size!==1)
        return fail('UNISSUED_PAIR_SCOPE_REQUIRED');
    const next=structuredClone(source),diff=[];
    let methodPairTouched=false;
    const auditBytes=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
    const defs=new Map(catalog.map(e=>[e.id,e]));
    for(const old of selected){
        const w=next.weeks.find(x=>x.id===old.id),session=w.sessions.find(s=>s.dayId===q.dayId);
        const policy=w.constructionLimits?.swapPolicy;
        if(!session||!policy)return fail('PAIR_SOURCE_CONSTRAINTS_REQUIRED',old.id);
        if(old.reviewedExerciseOrder?.includes(q.dayId)&&q.action==='upsert')return fail('REVIEWED_EXERCISE_ORDER_PAIR_REVIEW_REQUIRED',old.id);
        const before=auditFixedSwapWeek(old,catalog);
        if(!before||before.status!=='pass'||!same(auditBytes(before),auditBytes(old.audit)))
            return fail('PAIR_SOURCE_AUDIT_MISMATCH',{week:old.id,before});
        const oldGroups=w.sessions.flatMap(s=>s.executionGroups??[]);
        const groupSpec=g=>({id:g.id,kind:g.kind,optionIds:[...g.optionIds],
            ...(g.kind==='superset'?{transitionSeconds:g.schedule?.transitionSeconds}:{})});
        const pairs=oldGroups.map(groupSpec);
        if(!same(pairs.slice().sort((a,b)=>order(a.id,b.id)),(policy.pairs??[]).slice().sort((a,b)=>order(a.id,b.id))))
            return fail('PAIR_SOURCE_GROUP_MISMATCH',old.id);
        const existing=oldGroups.find(g=>g.id===q.groupId);
        if(existing&&existing.dayId!==q.dayId||q.action==='remove'&&!existing)
            return fail('PAIR_GROUP_NOT_FOUND',old.id);
        const updated=pairs.filter(p=>p.id!==q.groupId);
        const touched=new Set([...(existing?.optionIds??[]),...(q.action==='upsert'?q.optionIds:[])]);
        const methodMembers=session.exercises.filter(e=>touched.has(e.slotId)&&
            e.exerciseId.startsWith('custom:')&&e.reviewedPrescription?.method!==undefined);
        if(methodMembers.length){
            // Finite method ownership may compose with independently
            // reproducible ordinary groups. Continuous scope stays separate.
            if(source.continuous||source.archivedBlocks?.length||source.futureBlockIntent)
                return fail('PERSONAL_METHOD_PAIR_SCOPE_REQUIRED',old.id);
            methodPairTouched=true;
        }
        if(q.action==='upsert'){
            const [a,b]=q.optionIds.map(id=>session.exercises.find(e=>e.slotId===id));
            if(!a||!b||updated.some(p=>p.optionIds.some(id=>q.optionIds.includes(id))))
                return fail('PAIR_MEMBERS_UNAVAILABLE',old.id);
            // Runtime support must agree with the constructor; do not
            // accept an advanced group merely because the clock fits.
            if([a,b].some(e=>q.kind==='superset'&&e.prescription.advancedTechnique||e.prescription.percentageProtocol||
                e.prescription.legacyPercentageReference||e.prescription.legacyAdvancedProgression))
                return fail('PAIR_ADVANCED_EXECUTION_REVIEW_REQUIRED',old.id);
            if(q.kind==='superset'&&policy.allowSupersets!==true)
                return fail('SUPERSETS_NOT_AUTHORIZED',old.id);
            updated.push({id:q.groupId,kind:q.kind,optionIds:[...q.optionIds],
                ...(q.kind==='superset'?{transitionSeconds:q.transitionSeconds}:{})});
            // Move the selected second exercise directly after the first.
            // Preserve every other row's relative order and exact bytes.
            session.exercises=session.exercises.filter(e=>e.slotId!==b.slotId);
            session.exercises.splice(session.exercises.findIndex(e=>e.slotId===a.slotId)+1,0,b);
        }
        const options=w.sessions.flatMap(s=>s.exercises.map(e=>({id:e.slotId,dayId:s.dayId,
            requiredSets:e.sets,maximumSets:e.sets,activeSeconds:e.activeSeconds,restSeconds:e.prescription.restSeconds,
            barbell:defs.get(e.exerciseId)?.flags?.barbell,extensionSeconds:e.prescription.advancedTechnique?.extraSeconds??0})));
        const compiled=normalizePairs(updated,options);
        if(compiled.status!=='pairs_ready')return fail(compiled.reason,{week:old.id,detail:compiled.detail});
        for(const s of w.sessions){
            const groups=compiled.pairs.filter(g=>g.dayId===s.dayId);
            if(groups.some(g=>{
                const index=s.exercises.findIndex(e=>e.slotId===g.optionIds[0]);
                return index<0||s.exercises[index+1]?.slotId!==g.optionIds[1];
            }))return fail('PAIR_REORDER_CONFLICT',{week:old.id,dayId:s.dayId});
            if(groups.length)s.executionGroups=groups;
            else delete s.executionGroups;
        }
        policy.pairs=structuredClone(updated);
        const after=auditFixedSwapWeek(w,catalog);
        if(!after||after.status!=='pass')return fail('PAIR_TIME_OR_CONSTRAINT_REVIEW_REQUIRED',{week:old.id,audit:after});
        if(after.workingSets!==before.workingSets||!same(after.ledgers.slice().sort((a,b)=>order(a.id,b.id)),
            before.ledgers.slice().sort((a,b)=>order(a.id,b.id)))||
            !same([...bySlot(old)].sort((a,b)=>order(a[0],b[0])),[...bySlot(w)].sort((a,b)=>order(a[0],b[0]))))
            return fail('PAIR_DOSE_OR_PRESCRIPTION_CHANGED',old.id);
        w.audit=after;w.reviewedPairEdit=true;
        diff.push({kind:'exercise_pair',weekId:w.id,week:w.absoluteWeek,dayId:q.dayId,
            previousSets:before.workingSets,proposedSets:after.workingSets,
            from:existing?.kind??'unpaired',to:q.action==='remove'?'unpaired':q.kind,
            beforeSeconds:before.days.find(d=>d.dayId===q.dayId).seconds,
            afterSeconds:after.days.find(d=>d.dayId===q.dayId).seconds,
            beforeOrder:old.sessions.find(s=>s.dayId===q.dayId).exercises.map(e=>e.slotId),
            afterOrder:session.exercises.map(e=>e.slotId)});
    }
    next.revision++;
    // A reviewed week-local override is authoritative even when a
    // block recipe originally declared a different pair. Keep the exact
    // original recipe intent; reconstruction binds the override from the
    // reviewed executable week rather than rewriting all block weeks.
    let recipeUpdated=false;
    const saved=await restoreSavedConstruction(source,catalog);
    if(saved.status==='saved_construction_ready'){
        next.constructionRecipe=await captureConstructionRecipe(next,saved.construction);
        recipeUpdated=true;
    }
    if(source.customCatalogSnapshots&&(!recipeUpdated||!validPlannedCustomRows(next)))
        return fail('PERSONAL_PAIR_CONTRACT_UNRESOLVED');
    const candidate={...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)};
    if(!validateWorkspace(candidate))
        return fail('INVALID_PAIR_RESULT_WORKSPACE');
    if(methodPairTouched){
        if(saved.status!=='saved_construction_ready')return fail('PERSONAL_METHOD_PAIR_RECIPE_REQUIRED');
        const preflight=await reviewPlanOperation(candidate,{operation:'optimize',
            expectedWorkspaceRevision:workspace.revision,sourcePlanId:next.id,expectedPlanRevision:next.revision,
            targetPolicyVersion:next.policyVersion,scopeWeekIds:q.weekIds,construction:saved.construction,
            recordConstructionRecipe:true});
        if(preflight.status!=='operation_unchanged')
            return fail('PERSONAL_METHOD_PAIR_EXACT_RECONSTRUCTION_REQUIRED',preflight.reason);
    }
    return envelopeReview(workspace,request,source,next,diff,q.weekIds,
        {pairEditRequest:structuredClone(request),recipeUpdated});
}
const swapTiming=(row,from,to)=>({
    setupSeconds:to?.setupCost>from?.setupCost&&from.setupCost>0?Math.min(7200,Math.ceil(row.setupSeconds*to.setupCost/from.setupCost)):row.setupSeconds,
    activeSeconds:to?.flags?.unilateral&&!from?.flags?.unilateral?Math.min(600,row.activeSeconds*2):row.activeSeconds});
// The weeks a swap in an automatic program covers: each one of the block still
// to come that has this lift in this place. A block's line-up can change from
// week to week, and a week without the lift stays as it is.
export function automaticSwapWeeks(plan,blockId,dayId,slotId,week){
    const at=w=>w?.sessions.find(s=>s.dayId===dayId)?.exercises.find(e=>e.slotId===slotId)?.exerciseId,from=at(week);
    return from===undefined?[]:plan.weeks.filter(w=>w.blockId===blockId&&w.status==='planned'&&at(w)===from);
}
async function reviewAutomaticRecipeSwap(workspace,request,source){
    const q=request.exerciseSwap,ids=q?.weekIds??[q?.weekId],construction=request.construction;
    if(workspace.activeWorkout||request.targetPolicyVersion!==source.policyVersion||request.recordConstructionRecipe!==true||
        request.retentionMode!==undefined||request.coachAction!==undefined||!q||!key(q.exerciseId)||
        q.prescriptionMode!==undefined||q.reviewedTiming!==undefined||q.reviewedRestSeconds!==undefined||
        !Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||!same(ids,request.scopeWeekIds)||
        (q.weekIds!==undefined&&q.weekId!==undefined)||source.archivedBlocks?.length)
        return fail('INVALID_AUTOMATIC_SWAP_SCOPE');
    const personal=q.exerciseId.startsWith('custom:');
    const originalCatalog=personal?construction.input.catalog.filter(e=>!e.id.startsWith('custom:')):construction.input.catalog;
    const prior=await restoreSavedConstruction(source,originalCatalog);
    if(prior.status!=='saved_construction_ready'||prior.construction.kind!=='automatic')
        return fail('EXACT_AUTOMATIC_SWAP_RECIPE_REQUIRED');
    let customSnapshot=null;
    const expected=structuredClone(prior.construction);
    if(personal){
        const snapshot=(liveCustomExerciseSnapshots(workspace)??[]).find(s=>s.entry.id===q.exerciseId);
        const binding=q.bindings?.find(b=>b.exerciseId===q.exerciseId);
        const stock=binding&&reviewGymBinding(workspace,{slotId:q.slotId,exerciseId:q.exerciseId,gymId:binding.gymId,equipmentInstanceId:binding.equipmentInstanceId,attachmentId:binding.attachmentId});
        if(source.continuous||source.customCatalogSnapshots||!snapshot||snapshot.entry.flags?.compound!==false||
            stock?.status!=='gym_binding_ready'||stock.binding.inventory.unit!==binding.unit||
            expected.input.excludedExerciseIds.includes(snapshot.definition.baseExerciseId))
            return fail('EXACT_CUSTOM_REPLACEMENT_SCOPE_REQUIRED');
        customSnapshot=snapshot;
        expected.input.catalog=planCustomCatalog({customCatalogSnapshots:[snapshot]},originalCatalog);
        if(!expected.input.catalog)return fail('EXACT_CUSTOM_REPLACEMENT_SCOPE_REQUIRED');
    }
    if(!same(expected,construction))return fail('EXACT_AUTOMATIC_SWAP_RECIPE_REQUIRED');
    const block=source.weeks.find(w=>w.id===ids[0])?.blockId;
    const weeks=automaticSwapWeeks(source,block,q.dayId,q.slotId,source.weeks.find(w=>w.id===ids[0]));
    if(!weeks.length||!same(weeks.map(w=>w.id),ids))return fail('UNISSUED_AUTOMATIC_BLOCK_SCOPE_REQUIRED');
    const catalog=construction.input.catalog,defs=new Map(catalog.map(e=>[e.id,e])),reviews=[],diff=[];
    const next=structuredClone(source);
    for(const old of weeks){
        const selected=bySlot(old)?.get(q.slotId),row=selected?.exercise,day=construction.input.days.find(d=>d.id===q.dayId);
        if(customSnapshot&&(!row||row.exerciseId!==customSnapshot.definition.baseExerciseId||row.sets<2||
            !['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(old.phase)||
            row.prescription.role!=='hypertrophy_isolation'))return fail('EXACT_CUSTOM_REPLACEMENT_SCOPE_REQUIRED',old.id);
        if(!row||selected.dayId!==q.dayId||!day||old.audit?.status!=='pass'||
            (reviews.length&&reviews[0].sourceExerciseId!==row.exerciseId)||
            (q.replaceRecordedExerciseId!==undefined&&swapHeld(row,old)&&!canReplaceRecordedSwap(row,old,q.replaceRecordedExerciseId)))
            return fail('EXACT_AUTOMATIC_SWAP_SOURCE_REQUIRED',old.id);
        const review=reviewExerciseAlternatives({workspace,planId:source.id,weekId:old.id,dayId:q.dayId,slotId:q.slotId,
            catalog,equipment:day.equipmentOverride??construction.input.equipment,allowBodyweight:construction.input.allowBodyweight,
            excludedExerciseIds:construction.input.excludedExerciseIds??[],asOf:q.asOf,bindings:q.bindings??[],
            replaceRecordedExerciseId:q.replaceRecordedExerciseId});
        const candidate=review.candidates?.find(c=>c.exerciseId===q.exerciseId);
        if(review.status!=='swap_review_ready'||!candidate||candidate.history.status==='discomfort_review')
            return fail('ELIGIBLE_SWAP_REVIEW_REQUIRED',review);
        // A lift that takes longer to set up, or one arm at a time, gets the
        // time for it; the week's audit below checks the day still fits.
        const fromDef=defs.get(row.exerciseId),toDef=defs.get(q.exerciseId);
        const before=auditFixedSwapWeek(old,catalog);
        // Recompute source evidence too; stale/incomplete audit provenance
        // cannot authorize a new movement. Sort ledgers by stable identity.
        // Apart from what each ledger counts, which a changed credit rule moves
        // (the seated cable row's lat credit, Dec 30) without anything the lifter did.
        const auditBytes=x=>x?{...x,ledgers:[...x.ledgers].map(({actual,...t})=>t).sort((a,b)=>order(a.id,b.id))}:null;
        if(!before||before.status!=='pass'||!same(auditBytes(before),auditBytes(old.audit)))
            return fail('AUTOMATIC_SWAP_SOURCE_AUDIT_MISMATCH',{week:old.id,before});
        const w=next.weeks.find(x=>x.id===old.id),changed=bySlot(w).get(q.slotId).exercise;
        changed.exerciseId=q.exerciseId;Object.assign(changed,swapTiming(row,fromDef,toDef));
        // A loaded lift for a bodyweight one progresses by load (swapLoading).
        changed.prescription=withLoading(changed.prescription,candidate.loading);
        // A Builder amplifier stays on an isolation it can run on; a custom or
        // compound lift takes the week's sets without it.
        const plain=()=>{const {advancedTechnique,techniqueContext,...rest}=changed.prescription;changed.prescription=rest;};
        const automatic=changed.prescription.techniqueContext?.source==='automatic';
        if(automatic&&(toDef?.custom||toDef?.flags?.compound!==false||String(q.exerciseId).startsWith('custom:')))plain();
        let after=auditFixedSwapWeek(w,catalog);
        // An amplifier the new lift can't run (lengthened partials on a high
        // cable fly) leaves; the week's sets and doses are the same without it.
        if((!after||after.status!=='pass')&&automatic&&changed.prescription.advancedTechnique){plain();after=auditFixedSwapWeek(w,catalog);}
        if(!after||after.status!=='pass')return fail('AUTOMATIC_SWAP_AUDIT_UNRESOLVED',{week:old.id,after});
        // Weekly sets stay the same and no muscle loses direct sets. Other
        // credits may move within the week's audited ranges (the audit above
        // passed); the review shows each weekly change before it's accepted.
        if(after.workingSets!==before.workingSets||contraction(old,w,defs,false))return fail('AUTOMATIC_SWAP_DOSE_CHANGE_REQUIRES_REVIEW',old.id);
        const evidence={status:'swap_review_ready',reviews:[review],timing:swapTiming(row,fromDef,toDef)};
        const conflict=checkProtection(old,w,q,evidence);
        if(conflict)return fail('PROTECTED_PROGRAMMING_CHANGED',{week:old.id,conflict});
        w.audit=after;
        w.protectedSlotIds=[...new Set([...protectedSlots(old),q.slotId])].sort(order);
        w.exerciseSwapSelections=[...(old.exerciseSwapSelections??[]).filter(x=>x.slotId!==q.slotId),
            {policyVersion:'exercise-swap-selection-v1',slotId:q.slotId,exerciseId:q.exerciseId}];
        reviews.push(review);diff.push(summarize(old,w,catalog));
    }
    if(customSnapshot){
        next.customCatalogSnapshots=[structuredClone(customSnapshot)];
        if(!validPlannedCustomRows(next))return fail('CUSTOM_PLANNED_PRESCRIPTION_UNSUPPORTED');
    }
    next.revision++;
    // Keep the actual automatic intent and bind its new executable hash.
    // Future reconstruction derives protected rows from the durable plan,
    // never from a second manually edited template.
    next.constructionRecipe=await captureConstructionRecipe(next,construction);
    return envelopeReview(workspace,request,source,next,diff,ids,
        {exerciseSwap:{status:'swap_review_ready',weekIds:ids,reviews},swapRequest:structuredClone(request),automaticRecipeSwap:true});
}
// Future-only limits may be edited after a continuous append. The
// original recipe still identifies its exact historical executable
// segment, but is NOT a valid reconstruction of the expanded plan.
// Do not weaken restoreSavedConstruction or authorize Optimize/Refresh.
async function restoreFutureIntentRecipe(plan,catalog,{allowRecoveryTail=false}={}){
    const exact=await restoreSavedConstruction(plan,catalog);
    if(exact.status==='saved_construction_ready')return exact;
    if(exact.reason!=='SAVED_CONSTRUCTION_STALE'||!validContinuous(plan.continuous))
        return exact;
    const r=plan.constructionRecipe;
    if(!r||r.schemaVersion!==1||!['automatic','explicit'].includes(r.kind)||!r.input||
        r.policyVersion!==plan.policyVersion||
        r.preferencesFingerprint!==await fingerprint(plan.preferences)||r.inputFingerprint!==await fingerprint(r.input))
        return exact;
    catalog=plan.customCatalogSnapshots!==undefined?
        await resolveSavedCustomCatalogRevision(plan,catalog,r.catalogFingerprint,fingerprint):
        await resolveExactCatalogRevision(catalog,r.catalogFingerprint,fingerprint);
    if(!catalog)return exact;
    const history=planWeekHistory(plan),phases=r.input.phases;
    if(!Array.isArray(phases)||!phases.length||phases.some(p=>!int(p.weeks,1,104)))return exact;
    const keys=phases.flatMap(p=>Array.from({length:p.weeks},(_,i)=>[p.id,p.phase,i+1]));
    // Locate the original recipe endpoint via its distinct block IDs.
    // For a migrated queued round the original hash includes its prefix;
    // refuse if neither the exact historical prefix nor segment matches.
    const start=history.findIndex(w=>w.blockId===keys[0][0]&&w.weekInBlock===1);
    const end=start+keys.length;
    if(start<0||end>=history.length||history.slice(start,end).some((w,i)=>
        !same([w.blockId,w.phase,w.weekInBlock],keys[i]))||
        history.slice(0,end).some(w=>w.status!=='completed'))return exact;
    const matches=await fingerprint(history.slice(0,end).map(executable))===r.executionFingerprint||
        await fingerprint(history.slice(start,end).map(executable))===r.executionFingerprint;
    if(!matches)return exact;
    const productive=history.findLast(w=>!['recovery','peak'].includes(w.phase));
    if(!productive||productive.absoluteWeek<history[end-1].absoluteWeek||
        productive.absoluteWeek===history[end-1].absoluteWeek&&!(allowRecoveryTail&&history.slice(end).every(w=>w.phase==='recovery')))return exact;
    const audit=auditFixedSwapWeek(productive,catalog);
    // Apart from what each ledger counts, which a changed credit rule moves
    // (the seated cable row's lat credit, Dec 30) without anything the lifter did.
    const normalized=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
    if(!audit||audit.status!=='pass'||!same(normalized(audit),normalized(productive.audit)))return exact;
    return {status:'saved_construction_ready',futureOnly:true,productive,
        construction:{kind:r.kind,preferences:structuredClone(plan.preferences),
            input:{...structuredClone(r.input),catalog:structuredClone(catalog)}}};
}
// Require a durable scheduled completion and its exact receipts for every
// session in the reviewed evidence window. Receipt-only legacy histories
// retain their separate structural authority, never this native decision.
async function exactOrdinaryMaintenanceEvidence(workspace,source,weeks){
    if(!Array.isArray(weeks)||!weeks.length||!Array.isArray(source.calendar?.entries))return 'EXACT_COMPLETED_PREDECESSOR_REQUIRED';
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    for(const week of weeks)for(const session of week.sessions){
        const entries=source.calendar.entries.filter(e=>e.weekId===week.id&&e.dayId===session.dayId),
            entry=entries[0],snaps=(workspace.finishedWorkouts??[]).filter(x=>x.workoutId===entry?.workoutId);
        if(entries.length!==1||entry?.status!=='completed'||snaps.length!==1)return 'EXACT_COMPLETED_PREDECESSOR_REQUIRED';
        const snap=snaps[0],replay=restoreWorkout(snap);
        if(replay.status!=='session_ready'||!same(replay.state,snap)||snap.status!=='finished'||
            snap.issuance.planId!==source.id||snap.issuance.weekId!==week.id||snap.issuance.dayId!==session.dayId||
            snap.issuance.shortSession||snap.issuance.temporarySession||snap.issuance.interruptionReturn||
            !same(snap.issuance.executionGroups??[],session.executionGroups??[]))
            return 'EXACT_COMPLETED_PREDECESSOR_REQUIRED';
        const receipts=workoutReceipts(replay.state),stored=(workspace.coachingReceipts??[]).filter(x=>x.workoutId===snap.workoutId);
        // Independent authored maintenance needs exact planned work, not only
        // an equal number of replayable receipts. A different exercise, dose,
        // or catalog event cannot become evidence for the saved authored row.
        if(independentMaintenanceScope(source)){
            const issued=snap.issuance.exercises;
            if(!Array.isArray(issued)||issued.length!==session.exercises.length||snap.issuance.sessionSubstitution||
                receipts.status!=='receipts_ready'||session.exercises.some(row=>{
                    const matching=issued.filter(e=>e.identity.slotId===row.slotId);
                    const actual=receipts.receipts.filter(r=>r.identity.slotId===row.slotId);
                    const expectedCatalog=source.customCatalogSnapshots.find(s=>s.entry.id===row.exerciseId);
                    const p=row.prescription,expectedContext={phase:week.phase,method:p.progressionMethod,sets:row.sets,
                        reps:[...p.reps],rir:p.rir,...(p.repFlex?{repFlex:structuredClone(p.repFlex)}:{})};
                    return matching.length!==1||actual.length!==1||matching[0].identity.exerciseId!==row.exerciseId||
                        matching[0].role!==p.role||!same(matching[0].progressionContext,expectedContext)||
                        !same(actual[0].progressionContext,expectedContext)||
                        actual[0].identity.exerciseId!==row.exerciseId||matching[0].targets.filter(t=>t.kind==='working').length!==row.sets||
                        actual[0].plannedWorkingSets!==row.sets||actual[0].sets.length!==row.sets||
                        actual[0].liveAddition||actual[0].liveSubstitution||actual[0].sessionSubstitution||
                        actual[0].mixedEquipment||actual[0].temporaryLoad||
                        !same(matching[0].customCatalog??null,expectedCatalog??null);
                }))return 'EXACT_INDEPENDENT_PLANNED_RECEIPTS_REQUIRED';
        }
        if(receipts.status!=='receipts_ready'||receipts.receipts.length!==session.exercises.length||
            stored.length!==receipts.receipts.length||receipts.receipts.some(r=>!stored.some(x=>same(x,r))||
                // A skipped set is still the planned workout finished; pain,
                // an interruption or a technique flag is not ordinary evidence.
                !r.sets.some(t=>t.status==='performed')||
                r.sets.some(t=>!['performed','skipped'].includes(t.status)||t.pain||t.interrupted||t.techniqueBreakdown||t.nonComparable)))
            return 'EXACT_COMPLETED_PREDECESSOR_RECEIPTS_REQUIRED';
    }
    return null;
}
// First automatic slice: only the existing evidence-driven same-phase
// reduction constructor, and only when every changed row loses exactly
// one set. No caller-supplied construction, phase choice or target counts.
// Consent journal ownership is checked at the transaction boundary.
export async function reviewAutomaticMinorCoachAdjustment(workspace,{planId,expectedWorkspaceRevision,asOf,blockId}={}){
    try{
        if(!validateWorkspace(workspace)||workspace.revision!==expectedWorkspaceRevision||
            workspace.activeWorkout||!int(asOf,1,Number.MAX_SAFE_INTEGER)||!key(blockId))
            return fail('AUTOMATIC_MINOR_COACH_STALE_OR_ACTIVE');
        const source=workspace.plans.find(p=>p.id===planId);
        if(source?.libraryDisposition!==undefined)return fail('PROGRAM_NOT_IN_ACTIVE_LIBRARY');
        if(source?.continuous?.minorAutoEnabled!==true||source.continuous.preset!=='auto_coach'||
            !source.continuous.permissions.volume||!source.continuous.proposalSize)
            return fail('AUTOMATIC_MINOR_COACH_OPT_IN_REQUIRED');
        if(source.customCatalogSnapshots||source.futureBlockIntent||source.legacyContinuousRehearsal||
            source.legacyPercentageMigration||source.legacyQueuedRenewal||source.peakEvent||
            pendingLegacyQueue(workspace,source)||!source.constructionRecipe||hasAdvancedDoseControls(source.preferences))
            return fail('AUTOMATIC_MINOR_COACH_SCOPE_REQUIRES_REVIEW');
        const history=planWeekHistory(source),exit=history.at(-1),recent=history.slice(-2);
        if(recent.length!==2||history.some(w=>w.status!=='completed')||
            recent.some(w=>w.phase!=='hypertrophy_accumulation'||w.sessions.some(d=>d.executionGroups?.length||
                d.exercises.some(e=>e.prescription.percentageProtocol||e.prescription.strengthScheme||
                    e.prescription.straightCurve||e.prescription.advancedTechnique||e.prescription.legacyAdvancedProgression||
                    e.prescription.legacyPercentageReference||e.prescription.legacyEffortProfile||e.prescription.manualRirRange))))
            return fail('AUTOMATIC_MINOR_COACH_SCOPE_REQUIRES_REVIEW');
        const journal=workspace.operationJournal??[];
        // Undo is an athlete decision, not an invitation to re-run the same
        // automatic change with a new operation ID or plan revision.
        if(journal.some(r=>r.kind==='commit'&&r.planId===planId&&
            r.decision?.automaticMinorAdjustment?.sourceWeekId===exit.id))
            return fail('AUTOMATIC_MINOR_COACH_BOUNDARY_ALREADY_DECIDED');
        if(journal.some(r=>r.kind==='decline'&&r.planId===planId&&r.operation==='advance_continuous'&&
            r.decision?.sourcePlanRevision===source.revision&&!journal.some(c=>c.decision?.reconsiders===r.id)))
            return fail('AUTOMATIC_MINOR_COACH_DECLINED_BOUNDARY');
        const evidenceProblem=await exactOrdinaryMaintenanceEvidence(workspace,source,recent);
        if(evidenceProblem)return fail('AUTOMATIC_MINOR_COACH_EXACT_EVIDENCE_REQUIRED',evidenceProblem);
        const {assessContinuousCoaching}=await import('./coach-assessment.mjs');
        const assessment=assessContinuousCoaching({plan:source,receipts:workspace.coachingReceipts,finishedWorkouts:workspace.finishedWorkouts,asOf});
        if(assessment.status!=='coach_assessment_ready'||
            !assessment.recommendations.some(r=>r.kind==='review_volume_reduction'&&r.authority==='coach')||
            assessment.recommendations.some(r=>r.kind==='review_recovery_week'||r.authority==='athlete')||
            assessment.evidence.some(e=>e.comparable!==e.planned||e.performed!==e.planned||e.pain||e.interrupted))
            return fail('AUTOMATIC_MINOR_COACH_EXPLICIT_REVIEW_REQUIRED',assessment);
        const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
        const saved=await restoreFutureIntentRecipe(source,catalog);
        if(saved.status!=='saved_construction_ready')return fail('AUTOMATIC_MINOR_COACH_RECIPE_REQUIRED',saved.reason);
        const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
        const inputs=await deriveBrowserRenewalInputs(source,catalog,blockId);
        if(inputs.status!=='renewal_inputs_ready')return fail('AUTOMATIC_MINOR_COACH_CONSTRUCTION_REQUIRED',inputs.reason);
        const request={operation:'advance_continuous',sourcePlanId:source.id,
            expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,predecessorWeekId:exit.id,
            coachAction:'review_volume_reduction',asOf,construction:inputs.templates.review_volume_reduction};
        const review=await reviewPlanOperation(workspace,request);
        if(review.status!=='operation_review')return review;
        const sized=review.proposal.transition?.relativeCoachReview,appended=planWeekHistory(review.proposal.plan).slice(history.length);
        if(sized?.status!=='coach_sized_append_ready'||appended.length!==1)
            return fail('AUTOMATIC_MINOR_COACH_CHANGE_EXCEEDS_SCOPE',{reason:'SINGLE_SIZED_APPEND_REQUIRED'});
        const changes=sized.candidates[0].changedSlots;
        if(!changes.length||!changes.every(c=>c.toSets===c.fromSets-1&&c.toSets>=2))
            return fail('AUTOMATIC_MINOR_COACH_CHANGE_EXCEEDS_SCOPE',{reason:'EXACT_ONE_SET_REDUCTION_REQUIRED',changes});
        const changed=new Set(changes.map(c=>c.slotId)),next=appended[0],differences=[];
        for(const [i,day] of exit.sessions.entries())for(const [j,row] of day.exercises.entries()){
            const after=next.sessions[i]?.exercises[j];
            if(!after){differences.push({slotId:row.slotId,reason:'MISSING_ROW'});continue;}
            const fields=[...new Set([...Object.keys(row),...Object.keys(after)])].filter(k=>k!=='sets'&&!same(row[k]??null,after[k]??null));
            if(fields.length)differences.push({slotId:row.slotId,reason:'ROW_CHANGED',fields,
                ...(fields.includes('prescription')?{prescriptionFields:[...new Set([...Object.keys(row.prescription),...Object.keys(after.prescription)])].filter(k=>!same(row.prescription[k]??null,after.prescription[k]??null))}:{})});
            if(changed.has(row.slotId)&&!(row.prescription.role==='hypertrophy_isolation'&&
                (row.prescription.loadingMode??(catalog.find(e=>e.id===row.exerciseId)?.flags?.bodyweight===false?'external_load':null))==='external_load'&&
                assessment.evidence.every(e=>e.signals.some(s=>s.slotId===row.slotId&&s.hardMisses>0))))
                differences.push({slotId:row.slotId,reason:'NOT_REPEATED_ISOLATION_MISS'});
        }
        if(!sized.minorDoseCandidate||differences.length)
            return fail('AUTOMATIC_MINOR_COACH_CHANGE_EXCEEDS_SCOPE',{reason:'EXACT_PROTECTED_PRESCRIPTION_REQUIRED',
                minorDoseCandidate:sized.minorDoseCandidate,changes,differences});
        return {status:'automatic_minor_coach_ready',review,consentScope:'bounded_accessory_reduction_only',
            sourceWeekId:exit.id,changedSlots:sized.candidates[0].changedSlots};
    }catch(e){return fail('AUTOMATIC_MINOR_COACH_UNRESOLVED',String(e?.message??e));}
}
// Compare executable pair identity and schedule, not a proposed grouping
// inferred from the number of exercises or a caller-supplied pair choice.
function exactMaintenanceGroups(before,after){
    return before.sessions.length===after.sessions.length&&before.sessions.every(s=>{
        const next=after.sessions.find(x=>x.dayId===s.dayId);
        return next&&same(s.executionGroups??[],next.executionGroups??[]);
    });
}
// A rolling append may archive the entire previous active block. Store
// its exact original layout, not a guessed active offset after rollover.
const maintenanceHistoryLayout=plan=>({
    activeWeekIds:plan.weeks.map(w=>w.id),
    archivedBlocks:(plan.archivedBlocks??[]).map(b=>({blockId:b.blockId,weekIds:b.weeks.map(w=>w.id)}))
});
// Narrow reconstruction authority for a completed ordinary continuous
// predecessor followed by one unchanged, unissued productive round.
// The original recipe remains the historical athlete intent; it is NOT
// promoted to a generic recipe for the expanded plan. Exact audit and
// canonical construction must independently reproduce the approved round.
// Exact native recovery/restoration is a separate decision authority, not
// ordinary maintenance and not an opportunity to re-dose a recovery week.
// One unissued ordinary round, with exact original rolling layout when archived.
async function reviewNativeRecoveryReconstruction(workspace,request,source,catalog){
    const refuse=detail=>fail('EXACT_NATIVE_RECOVERY_RECONSTRUCTION_REQUIRED',detail);
    const last=source.weeks.at(-1),prefix=planWeekHistory(source).slice(0,-1),decision=last.coachRecoveryDecision,native=decision?.nativeReplay;
    if(!native||(source.archivedBlocks?.length&&!native.sourceActiveFirstWeekId)||source.customCatalogSnapshots||source.legacyContinuousRehearsal||
        source.legacyPercentageMigration||source.peakEvent||source.revision!==request.expectedPlanRevision||
        request.targetPolicyVersion!==source.policyVersion||last.status!=='planned'||last.weekInBlock!==1||
        prefix.length<2||prefix.some(w=>w.status!=='completed')||!same(request.scopeWeekIds,[last.id])||
        last.coachPhaseDecision||last.volumeExperiment||last.volumeExperimentResolution||last.reviewedPairEdit||last.reviewedExerciseOrder)
        return refuse('EXACT_UNISSUED_RECOVERY_ROUND_REQUIRED');
    if(!['review_recovery_week','review_productive_restoration'].includes(decision.action)||
        native.sourceRecipeFingerprint!==await fingerprint(source.constructionRecipe)||
        !same(decision.evidenceWeekIds,prefix.slice(-2).map(w=>w.id))||decision.sourceWeekId!==prefix.at(-1).id)
        return refuse('EXACT_NATIVE_RECOVERY_DECISION_REQUIRED');
    const saved=await restoreFutureIntentRecipe(source,catalog,{allowRecoveryTail:true});
    if(saved.status!=='saved_construction_ready'||saved.futureOnly!==true)return refuse('EXACT_HISTORICAL_RECIPE_REQUIRED');
    const problem=await exactOrdinaryMaintenanceEvidence(workspace,source,prefix.slice(-2));
    if(problem)return refuse(problem);
    const normalized=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
    for(const w of planWeekHistory(source)){
        const audit=auditFixedSwapWeek(w,catalog);
        if(!audit||audit.status!=='pass'||!same(normalized(audit),normalized(w.audit)))
            return refuse({reason:'RECOVERY_ROUND_AUDIT_MISMATCH',weekId:w.id});
    }
    const activeStart=native.sourceActiveFirstWeekId===undefined?0:prefix.findIndex(w=>w.id===native.sourceActiveFirstWeekId);
    if(activeStart<0||prefix.length-activeStart>ACTIVE_WEEK_LIMIT||prefix[activeStart]?.weekInBlock!==1)
        return refuse('EXACT_RECOVERY_HISTORY_LAYOUT_REQUIRED');
    const boundary={...structuredClone(source),revision:native.sourcePlanRevision,weeks:structuredClone(prefix.slice(activeStart))},ids=new Set(prefix.map(w=>w.id));
    const oldArchives=(source.archivedBlocks??[]).filter(b=>b.weeks.at(-1).absoluteWeek<=activeStart);
    if(oldArchives.length)boundary.archivedBlocks=structuredClone(oldArchives);else delete boundary.archivedBlocks;
    if(!same(planWeekHistory(boundary),prefix)||(native.sourceActiveFirstWeekId!==undefined&&
        native.sourceHistoryLayoutFingerprint!==await fingerprint(maintenanceHistoryLayout(boundary))))
        return refuse('EXACT_RECOVERY_HISTORY_LAYOUT_REQUIRED');
    boundary.calendar.entries=boundary.calendar.entries.filter(e=>ids.has(e.weekId));
    const historical={...workspace,plans:workspace.plans.map(p=>p.id===source.id?boundary:p),
        finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.issuance?.planId!==source.id||ids.has(w.issuance.weekId)),
        coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.planId!==source.id||ids.has(r.weekId))};
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const inputs=await deriveBrowserRenewalInputs(boundary,catalog,last.blockId),restoring=decision.action==='review_productive_restoration';
    if(inputs.status!=='renewal_inputs_ready')return refuse('EXACT_RECOVERY_CONSTRAINTS_REQUIRED');
    const constraints=restoring?inputs.restorationConstraints:inputs.recoveryConstraints;
    if(native.constraintsFingerprint!==await fingerprint(constraints))return refuse('EXACT_RECOVERY_CONSTRAINTS_REQUIRED');
    const {reviewContinuousRenewal}=await import('./continuous-renewal.mjs');
    const replay=await reviewContinuousRenewal(historical,{planId:boundary.id,expectedWorkspaceRevision:workspace.revision,
        expectedPlanRevision:boundary.revision,targetPolicyVersion:boundary.policyVersion,asOf:decision.asOf,
        templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints,
        ...(decision.temporaryAccessoryOmissions?{reviewTemporaryAccessoryOmission:true}:{})});
    const rebuilt=replay.review?.proposal?.plan;
    if(replay.status!=='renewal_review_ready'||replay.action!==decision.action||!rebuilt||
        !same(rebuilt.weeks,source.weeks)||!same(rebuilt.archivedBlocks??[],source.archivedBlocks??[])||!same(rebuilt.calendar,source.calendar)||
        !same(rebuilt.constructionRecipe,source.constructionRecipe))
        return refuse({reason:'NATIVE_RECOVERY_DECISION_REPLAY_MISMATCH',detail:replay.reason??null});
    return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,evidence:{
        kind:'renewed_ordinary_round_reconstructed',weekId:last.id,workingSets:last.audit.workingSets,
        completedPrefix:prefix.length,recipeUnchanged:true,actualPredecessorVerified:true,
        sourceWeekId:decision.sourceWeekId,evidenceWeeksVerified:decision.evidenceWeekIds,
        recoveryDecisionReplayed:true,recoveryAction:decision.action,
        productiveBaselineWeekId:restoring?prefix.at(-2).id:prefix.at(-1).id,
        ...(native.sourceActiveFirstWeekId!==undefined?{rollingHistoryReplayed:true,archivedWeeksVerified:(source.archivedBlocks??[]).reduce((n,b)=>n+b.weeks.length,0),sourceActiveWeeks:boundary.weeks.length}:{})}};
}

// Replay an entire still-unissued native automatic phase block from its
// original completed boundary. Never replace a reviewed phase with a generic
// maintenance forecast or a newly inferred dose. Initial scope excludes
// archived/legacy/custom plans and partially issued destination blocks.
async function reviewNativePhaseReconstruction(workspace,request,source,catalog){
    const refuse=detail=>fail('EXACT_NATIVE_PHASE_RECONSTRUCTION_REQUIRED',detail);
    const blockId=source.weeks.at(-1).blockId,first=source.weeks.findIndex(w=>w.blockId===blockId),
        prefix=source.weeks.slice(0,first),round=source.weeks.slice(first),decision=round[0]?.coachPhaseDecision,native=decision?.nativeReplay,
        ids=round.map(w=>w.id),scope=request.scopeWeekIds,index=Array.isArray(scope)?ids.indexOf(scope[0]):-1;
    if(!native||!validContinuous(source.continuous)||source.archivedBlocks?.length||source.customCatalogSnapshots||
        source.legacyContinuousRehearsal||source.legacyPercentageMigration||source.legacyQueuedRenewal||source.peakEvent||
        source.revision!==request.expectedPlanRevision||request.targetPolicyVersion!==source.policyVersion||
        prefix.length<2||prefix.some(w=>w.status!=='completed')||round.some(w=>w.status!=='planned'||w.phase!==decision.nextPhase)||
        index<0||!same(scope,ids.slice(index))||round.some(w=>w.coachRecoveryDecision||w.coachMaintenanceDecision||
            w.volumeExperiment||w.volumeExperimentResolution||w.reviewedPairEdit||w.reviewedExerciseOrder))
        return refuse('EXACT_UNISSUED_PHASE_SUFFIX_REQUIRED');
    const evidence=prefix.slice(-2);
    if(decision.sourceWeekId!==prefix.at(-1).id||!same(decision.evidenceWeekIds,evidence.map(w=>w.id))||
        native.sourceRecipeFingerprint!==await fingerprint(source.constructionRecipe))
        return refuse('EXACT_NATIVE_PHASE_DECISION_REQUIRED');
    const saved=await restoreFutureIntentRecipe(source,catalog,{allowRecoveryTail:true});
    if(saved.status!=='saved_construction_ready'||saved.futureOnly!==true||saved.construction.kind!=='automatic')
        return refuse('EXACT_HISTORICAL_PHASE_RECIPE_REQUIRED');
    const problem=await exactOrdinaryMaintenanceEvidence(workspace,source,evidence);
    if(problem)return refuse(problem);
    const normalized=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
    for(const w of source.weeks){
        const audit=auditFixedSwapWeek(w,catalog);
        if(!audit||audit.status!=='pass'||!same(normalized(audit),normalized(w.audit)))
            return refuse({reason:'NATIVE_PHASE_AUDIT_MISMATCH',weekId:w.id});
    }
    const boundary={...structuredClone(source),revision:native.sourcePlanRevision,weeks:structuredClone(prefix)},prefixIds=new Set(prefix.map(w=>w.id));
    boundary.calendar.entries=boundary.calendar.entries.filter(e=>prefixIds.has(e.weekId));
    const historical={...workspace,plans:workspace.plans.map(p=>p.id===source.id?boundary:p),
        finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.issuance?.planId!==source.id||prefixIds.has(w.issuance.weekId)),
        coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.planId!==source.id||prefixIds.has(r.weekId))};
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const inputs=await deriveBrowserRenewalInputs(boundary,catalog,blockId);
    if(inputs.status!=='renewal_inputs_ready'||!inputs.templates.review_next_phase||
        native.templateFingerprint!==await fingerprint(inputs.templates.review_next_phase))
        return refuse('EXACT_NATIVE_PHASE_TEMPLATE_REQUIRED');
    const {reviewContinuousRenewal}=await import('./continuous-renewal.mjs');
    const replay=await reviewContinuousRenewal(historical,{planId:boundary.id,expectedWorkspaceRevision:workspace.revision,
        expectedPlanRevision:boundary.revision,targetPolicyVersion:boundary.policyVersion,asOf:decision.asOf,
        templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
    const rebuilt=replay.review?.proposal?.plan,selection=replay.review?.proposal?.transition?.phaseSelection;
    if(replay.status!=='renewal_review_ready'||replay.action!=='review_next_phase'||!rebuilt||!selection||
        !same(rebuilt.weeks,source.weeks)||!same(rebuilt.calendar,source.calendar)||!same(rebuilt.constructionRecipe,source.constructionRecipe))
        return refuse({reason:'NATIVE_PHASE_DECISION_REPLAY_MISMATCH',detail:replay.reason??null});
    return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,evidence:{
        kind:'renewed_native_phase_reconstructed',weekIds:[...scope],roundWeeks:round.length,
        workingSets:round.map(w=>w.audit.workingSets),completedPrefix:prefix.length,recipeUnchanged:true,
        fromPhase:decision.fromPhase,phase:decision.nextPhase,productiveBaselineWeekId:selection.productiveDoseBaselineWeekId,
        evidenceWeeksVerified:evidence.map(w=>w.id),phaseDecisionReplayed:true}};
}

// A future-limit approval changes the recipe metadata without changing
// the original completed execution. Replay the actual reviewed boundary
// from its exact predecessor rather than mislabeling it ordinary renewal.
async function reviewFutureIntentReconstruction(workspace,request,source,catalog){
    const refuse=detail=>fail('EXACT_FUTURE_INTENT_RECONSTRUCTION_REQUIRED',detail);
    const last=source.weeks.at(-1),d=last?.futureIntentDecision,prefix=planWeekHistory(source).slice(0,-1);
    const rolling=d?.sourceActiveFirstWeekId!==undefined;
    if(!d||d.policyVersion!=='future-intent-decision-v1'||d.sourcePlanId!==source.id||
        source.revision!==request.expectedPlanRevision||request.targetPolicyVersion!==source.policyVersion||
        source.revision!==d.sourcePlanRevision+1||!validContinuous(source.continuous)||
        (!rolling&&source.archivedBlocks?.length)||
        source.customCatalogSnapshots||source.legacyContinuousRehearsal||source.legacyPercentageMigration||
        source.peakEvent||source.futureBlockIntent||!same(request.scopeWeekIds,[last.id])||
        last.status!=='planned'||last.weekInBlock!==1||!source.calendar||prefix.length<2||
        prefix.some(w=>w.status!=='completed')||last.phase!==prefix.at(-1).phase||
        !validFutureBlockIntent(d.draft)||!same(d.evidenceWeekIds,prefix.slice(-2).map(w=>w.id))||
        !d.sourcePreferences||!d.sourceRecipe||!int(d.asOf,1,Number.MAX_SAFE_INTEGER)||
        !/^[a-f0-9]{64}$/.test(d.sourcePlanFingerprint??''))
        return refuse('EXACT_UNISSUED_FUTURE_BOUNDARY_REQUIRED');
    const activeStart=rolling?prefix.findIndex(w=>w.id===d.sourceActiveFirstWeekId):0;
    if(activeStart<0||prefix.length-activeStart>ACTIVE_WEEK_LIMIT||prefix[activeStart]?.weekInBlock!==1||
        (rolling&&typeof d.sourceHadArchivedBlocks!=='boolean')||(!rolling&&d.sourceHadArchivedBlocks!==undefined))
        return refuse('EXACT_FUTURE_INTENT_HISTORY_LAYOUT_REQUIRED');
    const prior={...structuredClone(source),revision:d.sourcePlanRevision,weeks:structuredClone(prefix.slice(activeStart)),
        preferences:structuredClone(d.sourcePreferences),constructionRecipe:structuredClone(d.sourceRecipe),futureBlockIntent:structuredClone(d.draft)};
    if(rolling){
        const oldArchives=(source.archivedBlocks??[]).filter(b=>b.weeks.at(-1).absoluteWeek<=activeStart);
        if(d.sourceHadArchivedBlocks)prior.archivedBlocks=structuredClone(oldArchives);
        else if(!oldArchives.length)delete prior.archivedBlocks;
        else return refuse('EXACT_FUTURE_INTENT_HISTORY_LAYOUT_REQUIRED');
    }
    if(!same(planWeekHistory(prior),prefix))return refuse('EXACT_FUTURE_INTENT_HISTORY_LAYOUT_REQUIRED');
    prior.calendar.entries=prior.calendar.entries.filter(e=>e.weekId!==last.id);
    beforeRenewal(prior,'advance_future_intent');
    if(await fingerprint(prior)!==d.sourcePlanFingerprint)return refuse('FUTURE_INTENT_SOURCE_CHANGED');
    const evidenceProblem=await exactOrdinaryMaintenanceEvidence(workspace,prior,prefix.slice(-2));
    if(evidenceProblem)return refuse(evidenceProblem);
    const normalized=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
    for(const w of planWeekHistory(source)){
        const audit=auditFixedSwapWeek(w,catalog);
        if(!audit||audit.status!=='pass'||!same(normalized(audit),normalized(w.audit)))
            return refuse({reason:'FUTURE_INTENT_AUDIT_MISMATCH',weekId:w.id});
    }
    const priorWorkspace={...workspace,plans:workspace.plans.map(p=>p.id===source.id?prior:p)};
    const replay=await reviewPlanOperation(priorWorkspace,{operation:'advance_future_intent',sourcePlanId:prior.id,
        expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:prior.revision,targetPolicyVersion:prior.policyVersion,
        blockId:last.blockId,asOf:d.asOf});
    if(replay.status!=='operation_review'||!same(replay.proposal.plan,source))
        return refuse({reason:'FUTURE_INTENT_DECISION_REPLAY_MISMATCH',detail:replay.reason??null});
    return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,evidence:{
        kind:'renewed_ordinary_round_reconstructed',weekId:last.id,workingSets:last.audit.workingSets,
        completedPrefix:prefix.length,sourceWeekId:prefix.at(-1).id,actualPredecessorVerified:true,
        evidenceWeeksVerified:d.evidenceWeekIds,futureIntentDecisionReplayed:true,appliedLimits:structuredClone(d.draft.proposed),
        ...(last.sessions.some(s=>s.executionGroups?.length)?{pairedGroupsVerified:true,groupCount:last.sessions.reduce((n,s)=>n+(s.executionGroups?.length??0),0)}:{}),
        ...(rolling?{rollingHistoryReplayed:true,archivedWeeksVerified:(source.archivedBlocks??[]).reduce((n,b)=>n+b.weeks.length,0),sourceActiveWeeks:prior.weeks.length}:{})}};
}
// A renewed topology decision changes the roster deliberately. Rebuild the
// original boundary and the exact user-selected topology rather than treating
// it as maintenance or trusting the destination recipe in isolation.
async function reviewRenewedTopologyReconstruction(workspace,request,source,catalog){
    const refuse=detail=>fail('EXACT_RENEWED_TOPOLOGY_RECONSTRUCTION_REQUIRED',detail);
    const last=source.weeks.at(-1),d=last?.renewedTopologyDecision,prefix=planWeekHistory(source).slice(0,-1),
        initial=d?.sourceBoundary==='initial_native',rolling=d?.sourceActiveFirstWeekId!==undefined;
    if(!d||d.policyVersion!=='renewed-topology-decision-v1'||(d.sourceBoundary!==undefined&&!initial)||source.revision!==request.expectedPlanRevision||
        source.revision!==d.sourcePlanRevision+1||request.targetPolicyVersion!==source.policyVersion||
        (!rolling&&source.archivedBlocks?.length)||source.customCatalogSnapshots||source.futureBlockIntent||!source.calendar||
        last.status!=='planned'||!same(request.scopeWeekIds,[last.id])||prefix.length<(initial?2:3)||
        prefix.some(w=>w.status!=='completed')||(!initial&&prefix.at(-1)?.coachMaintenanceDecision?.action!=='review_maintain_structure')||
        !same(d.evidenceWeekIds,prefix.slice(-2).map(w=>w.id)))
        return refuse('EXACT_UNISSUED_TOPOLOGY_SCOPE_REQUIRED');
    const activeStart=rolling?prefix.findIndex(w=>w.id===d.sourceActiveFirstWeekId):0;
    if(activeStart<0||prefix.length-activeStart>ACTIVE_WEEK_LIMIT||prefix[activeStart]?.weekInBlock!==1||
        (rolling&&typeof d.sourceHadArchivedBlocks!=='boolean')||(!rolling&&(d.sourceHadArchivedBlocks!==undefined||d.sourceHistoryLayoutFingerprint!==undefined)))
        return refuse('EXACT_TOPOLOGY_HISTORY_LAYOUT_REQUIRED');
    const prior={...structuredClone(source),revision:d.sourcePlanRevision,weeks:structuredClone(prefix.slice(activeStart)),
        preferences:structuredClone(d.sourcePreferences),constructionRecipe:structuredClone(d.sourceRecipe)};
    if(rolling){
        const oldArchives=(source.archivedBlocks??[]).filter(b=>b.weeks.at(-1).absoluteWeek<=activeStart);
        if(d.sourceHadArchivedBlocks)prior.archivedBlocks=structuredClone(oldArchives);
        else if(!oldArchives.length)delete prior.archivedBlocks;
        else return refuse('EXACT_TOPOLOGY_HISTORY_LAYOUT_REQUIRED');
    }
    if(!same(planWeekHistory(prior),prefix)||(rolling&&d.sourceHistoryLayoutFingerprint!==await fingerprint(maintenanceHistoryLayout(prior))))
        return refuse('EXACT_TOPOLOGY_HISTORY_LAYOUT_REQUIRED');
    prior.calendar.entries=prior.calendar.entries.filter(x=>x.weekId!==last.id);
    beforeRenewal(prior,'advance_future_topology');
    if(await fingerprint(prior)!==d.sourcePlanFingerprint)return refuse('TOPOLOGY_SOURCE_CHANGED');
    if(initial){
        const saved=await restoreSavedConstruction(prior,catalog),phase=saved.construction?.input?.phases?.[0];
        if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='automatic'||
            saved.construction.input.phases.length!==1||phase.weeks!==prefix.length||
            prefix.some((w,i)=>w.blockId!==phase.id||w.phase!==phase.phase||w.weekInBlock!==i+1||
                w.coachMaintenanceDecision||w.coachRecoveryDecision||w.coachPhaseDecision||w.futureIntentDecision||w.renewedTopologyDecision))
            return refuse('EXACT_INITIAL_TOPOLOGY_RECIPE_REQUIRED');
    }
    const evidenceProblem=await exactOrdinaryMaintenanceEvidence(workspace,prior,prefix.slice(-2));
    if(evidenceProblem)return refuse(evidenceProblem);
    const normalized=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
    for(const w of planWeekHistory(source)){
        const audit=auditFixedSwapWeek(w,catalog);
        if(!audit||audit.status!=='pass'||!same(normalized(audit),normalized(w.audit)))return refuse('TOPOLOGY_AUDIT_MISMATCH');
    }
    const historical={...workspace,plans:workspace.plans.map(p=>p.id===source.id?prior:p)};
    const replay=await reviewPlanOperation(historical,{operation:'advance_future_topology',sourcePlanId:prior.id,
        expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:prior.revision,targetPolicyVersion:prior.policyVersion,
        blockId:last.blockId,asOf:d.asOf,futureTopology:d.choices});
    if(replay.status!=='operation_review'||!same(replay.proposal.plan,source))
        return refuse({reason:'TOPOLOGY_DECISION_REPLAY_MISMATCH',detail:replay.reason??null});
    return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,evidence:{
        kind:'renewed_ordinary_round_reconstructed',weekId:last.id,workingSets:last.audit.workingSets,
        completedPrefix:prefix.length,actualPredecessorVerified:true,sourceWeekId:prefix.at(-1).id,
        evidenceWeeksVerified:d.evidenceWeekIds,renewedTopologyDecisionReplayed:true,
        reviewedSplit:source.preferences.split,reviewedDays:source.preferences.days,
        ...(initial?{initialTopologyDecisionReplayed:true}:{}),
        ...(rolling?{rollingHistoryReplayed:true,archivedWeeksVerified:(source.archivedBlocks??[]).reduce((n,b)=>n+b.weeks.length,0),
            sourceActiveWeeks:prior.weeks.length}:{})}};
}
export async function reviewRenewedOrdinaryReconstruction(workspace,request,catalog){
    const refuse=detail=>fail('EXACT_RENEWED_ORDINARY_RECONSTRUCTION_REQUIRED',detail);
    try{
        if(!validateWorkspace(workspace)||workspace.activeWorkout||workspace.legacyPercentageShadow||
            !['optimize','refresh'].includes(request?.operation)||request.expectedWorkspaceRevision!==workspace.revision)
            return refuse('INVALID_OR_STALE_RECONSTRUCTION');
        const source=workspace.plans.find(p=>p.id===request.sourcePlanId),last=source?.weeks.at(-1),
            prefix=source?planWeekHistory(source).slice(0,-1):[];
        if(source?.libraryDisposition!==undefined)return refuse('PROGRAM_NOT_IN_ACTIVE_LIBRARY');
        if(source&&last?.renewedTopologyDecision)
            return await reviewRenewedTopologyReconstruction(workspace,request,source,catalog);
        if(source&&last?.futureIntentDecision)
            return await reviewFutureIntentReconstruction(workspace,request,source,catalog);
        if(source&&last?.coachRecoveryDecision?.nativeReplay)
            return await reviewNativeRecoveryReconstruction(workspace,request,source,catalog);
        if(source&&last&&source.weeks.find(w=>w.blockId===last.blockId)?.coachPhaseDecision?.nativeReplay)
            return await reviewNativePhaseReconstruction(workspace,request,source,catalog);
        if(!source||source.revision!==request.expectedPlanRevision||!validContinuous(source.continuous)||
            source.customCatalogSnapshots||(source.archivedBlocks?.length&&!last?.coachMaintenanceDecision?.sourceActiveFirstWeekId)||source.legacyContinuousRehearsal||
            source.legacyPercentageMigration||source.peakEvent||request.targetPolicyVersion!==source.policyVersion||
            !prefix.length||prefix.some(w=>w.status!=='completed')||last.status!=='planned'||
            last.weekInBlock!==1||last.phase==='recovery'||last.phase==='peak'||last.coachPhaseDecision||
            last.coachRecoveryDecision||last.volumeExperiment||last.volumeExperimentResolution||
            !same(request.scopeWeekIds,[last.id]))
            return refuse('EXACT_UNISSUED_ORDINARY_ROUND_REQUIRED');
        const baseline=prefix.at(-1);
        const paired=baseline.sessions.some(s=>s.executionGroups?.length)||last.sessions.some(s=>s.executionGroups?.length);
        if(baseline.phase!==last.phase||(paired&&(!last.coachMaintenanceDecision||!exactMaintenanceGroups(baseline,last)))||
            last.reviewedPairEdit||last.reviewedExerciseOrder||
            last.sessions.some(s=>s.exercises.some(e=>e.prescription?.percentageProtocol||e.prescription?.strengthScheme||
                e.prescription?.straightCurve||e.prescription?.advancedTechnique&&e.prescription.techniqueContext?.source!=='automatic'||
                e.prescription?.legacyAdvancedProgression||
                e.prescription?.legacyPercentageReference||e.prescription?.legacyEffortProfile||e.prescription?.manualRirRange)))
            return refuse('SPECIALIZED_OR_CHANGED_ROUND_REQUIRES_REVIEW');
        const saved=await restoreFutureIntentRecipe(source,catalog);
        if(saved.status!=='saved_construction_ready'||saved.futureOnly!==true)
            return refuse('EXACT_HISTORICAL_RECIPE_REQUIRED');
        // Verify actual durable predecessor completions; an audit alone
        // does not establish that the source was performed.
        const bridge=last.coachMaintenanceDecision?.action==='review_evidence_maintenance';
        const evidenceWeeks=bridge?[baseline]:last.coachMaintenanceDecision?prefix.slice(-2):[baseline];
        const evidenceProblem=await exactOrdinaryMaintenanceEvidence(workspace,source,bridge?prefix.slice(-3):evidenceWeeks);
        if(evidenceProblem)return refuse(evidenceProblem);
        if(last.coachMaintenanceDecision){
            const decision=last.coachMaintenanceDecision;
            if(decision.sourceRecipeFingerprint!==await fingerprint(source.constructionRecipe)||
                decision.sourceWeekId!==baseline.id||!same(decision.evidenceWeekIds,evidenceWeeks.map(w=>w.id))||
                (bridge&&(!baseline.coachRecoveryDecision?.nativeReplay||baseline.coachRecoveryDecision.action!=='review_productive_restoration'||
                    prefix.at(-2)?.phase!=='recovery'||!prefix.at(-2)?.coachRecoveryDecision?.nativeReplay||
                    !same(baseline.coachRecoveryDecision.evidenceWeekIds,prefix.slice(-3,-1).map(w=>w.id))||
                    !same(last.sessions,baseline.sessions))))
                return refuse('EXACT_MAINTENANCE_DECISION_REQUIRED');
            const normalized=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
            for(const w of planWeekHistory(source)){
                const audit=auditFixedSwapWeek(w,catalog);
                if(!audit||audit.status!=='pass'||!same(normalized(audit),normalized(w.audit)))
                    return refuse({reason:'MAINTENANCE_ROUND_AUDIT_MISMATCH',weekId:w.id});
            }
            const activeStart=decision.sourceActiveFirstWeekId===undefined?0:prefix.findIndex(w=>w.id===decision.sourceActiveFirstWeekId);
            if(activeStart<0||prefix.length-activeStart>ACTIVE_WEEK_LIMIT||prefix[activeStart]?.weekInBlock!==1)
                return refuse('EXACT_MAINTENANCE_HISTORY_LAYOUT_REQUIRED');
            const boundary={...structuredClone(source),revision:decision.sourcePlanRevision,weeks:structuredClone(prefix.slice(activeStart))};
            const oldArchives=(source.archivedBlocks??[]).filter(b=>b.weeks.at(-1).absoluteWeek<=activeStart);
            if(oldArchives.length)boundary.archivedBlocks=structuredClone(oldArchives);else delete boundary.archivedBlocks;
            if(!same(planWeekHistory(boundary),prefix)||
                (decision.sourceActiveFirstWeekId!==undefined&&decision.sourceHistoryLayoutFingerprint!==await fingerprint(maintenanceHistoryLayout(boundary))))
                return refuse('EXACT_MAINTENANCE_HISTORY_LAYOUT_REQUIRED');
            const prefixIds=new Set(prefix.map(w=>w.id));
            boundary.calendar.entries=boundary.calendar.entries.filter(e=>prefixIds.has(e.weekId));
            const evidenceWorkspace={...workspace,plans:workspace.plans.map(p=>p.id===source.id?boundary:p),
                finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.issuance?.planId!==source.id||prefixIds.has(w.issuance.weekId)),
                coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.planId!==source.id||prefixIds.has(r.weekId))};
            const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
            const inputs=await deriveBrowserRenewalInputs(boundary,catalog,last.blockId);
            if(inputs.status!=='renewal_inputs_ready'||decision.templateFingerprint!==await fingerprint(inputs.templates[decision.action]))
                return refuse('EXACT_MAINTENANCE_TEMPLATE_REQUIRED');
            const {reviewContinuousRenewal}=await import('./continuous-renewal.mjs');
            const replay=await reviewContinuousRenewal(evidenceWorkspace,{planId:boundary.id,expectedWorkspaceRevision:workspace.revision,
                expectedPlanRevision:boundary.revision,targetPolicyVersion:boundary.policyVersion,asOf:decision.asOf,
                templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
            const rebuilt=replay.review?.proposal?.plan;
            if(replay.status!=='renewal_review_ready'||replay.action!==decision.action||
                !rebuilt||!same(rebuilt.weeks,source.weeks)||!same(rebuilt.archivedBlocks??[],source.archivedBlocks??[])||
                !same(rebuilt.calendar,source.calendar))
                return refuse({reason:'MAINTENANCE_DECISION_REPLAY_MISMATCH',detail:replay.reason??null});
            return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,evidence:{
                kind:'renewed_ordinary_round_reconstructed',weekId:last.id,workingSets:last.audit.workingSets,
                completedPrefix:prefix.length,recipeUnchanged:true,sourceWeekId:baseline.id,actualPredecessorVerified:true,
                reviewedEffortReset:baseline.sessions.some(s=>s.exercises.some(row=>{const next=bySlot(last)?.get(row.slotId)?.exercise;return next?.prescription.rir!==row.prescription.rir;})),
                evidenceWeeksVerified:evidenceWeeks.map(w=>w.id),maintenanceDecisionReplayed:true,
                ...(bridge?{evidenceMaintenanceDecisionReplayed:true,postRecoveryLineageVerified:prefix.slice(-3).map(w=>w.id)}:{}),
                ...(decision.sourceActiveFirstWeekId!==undefined?{rollingHistoryReplayed:true,archivedWeeksVerified:(source.archivedBlocks??[]).reduce((n,b)=>n+b.weeks.length,0),
                    sourceActiveWeeks:boundary.weeks.length}:{}),
                ...(paired?{pairedGroupsVerified:true,groupCount:last.sessions.reduce((n,s)=>n+(s.executionGroups?.length??0),0)}:{})}};
        }
        const reviewed=await reviewRenewedPersonalReconstruction(workspace,{...request,
            construction:saved.construction,recordConstructionRecipe:true},source,saved);
        if(reviewed.status!=='operation_unchanged'||reviewed.evidence?.kind!=='renewed_personal_round_reconstructed')
            return refuse(reviewed.detail??reviewed.reason);
        return {...reviewed,evidence:{...reviewed.evidence,kind:'renewed_ordinary_round_reconstructed',
            sourceWeekId:baseline.id,actualPredecessorVerified:true}};
    }catch{return refuse('RENEWED_ORDINARY_RECONSTRUCTION_FAILED');}
}
async function reviewFutureIntentDraft(workspace,request,source){
    if(workspace.activeWorkout||!validContinuous(source.continuous)||request.targetPolicyVersion!==source.policyVersion)
        return fail('INACTIVE_CONTINUOUS_FUTURE_INTENT_REQUIRED');
    const q=request.futureIntent;
    if(!q||!['save_draft','discard_draft'].includes(q.action))return fail('INVALID_FUTURE_INTENT_ACTION');
    const next={...structuredClone(source),revision:source.revision+1};
    if(q.action==='discard_draft'){
        if(Object.keys(q).length!==1)return fail('INVALID_FUTURE_INTENT_ACTION');
        if(!source.futureBlockIntent)return {status:'operation_unchanged',reason:'NO_FUTURE_INTENT_DRAFT',proposal:null};
        delete next.futureBlockIntent;
    }else{
        if(Object.keys(q).some(k=>k!=='action'&&!Object.hasOwn(futureIntentFields,k)))
            return fail('UNSUPPORTED_FUTURE_INTENT_FIELD');
        if(source.legacyContinuousRehearsal&&!source.legacyQueuedRenewal)
            return fail('LEGACY_QUEUE_MUST_BE_REVIEWED_FIRST');
        const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
        const saved=await restoreFutureIntentRecipe(source,catalog);
        if(saved.status!=='saved_construction_ready')return fail('VERIFIED_FUTURE_RECIPE_REQUIRED',saved);
        const input=saved.construction.input;
        // Do not flatten nonuniform day or phase limits into a scalar.
        const days=saved.construction.kind==='automatic'?
            (input.phases?.some(p=>p.days!==undefined)?null:input.days):
            input.phases?.flatMap(p=>p.days??[]);
        if(!Array.isArray(days)||!days.length)return fail('FUTURE_DAY_LIMIT_REVIEW_REQUIRED');
        const before={},proposed={};
        for(const field of Object.keys(futureIntentFields)){
            if(!Object.hasOwn(q,field))continue;
            if(!validFutureValue(field,q[field]))return fail('INVALID_FUTURE_INTENT_VALUE',field);
            if(field==='excludedExerciseIds'&&q[field].some(id=>!catalog.some(e=>e.id===id)))
                return fail('FUTURE_INTENT_UNKNOWN_EXERCISE');
            if(field==='equipment'){
                const known=new Set(catalog.flatMap(x=>[...(x.equipment??[]),...(x.equipmentAlternatives??[]).flat()]));
                if(q[field].some(id=>id==='bodyweight'||!known.has(id)))return fail('FUTURE_INTENT_UNKNOWN_EQUIPMENT');
                if(!Array.isArray(input.equipment)||days.some(d=>d.equipmentOverride!==undefined&&!sameFutureValue(field,d.equipmentOverride,input.equipment)))
                    return fail('NONUNIFORM_OR_CONFLICTING_FUTURE_LIMIT',field);
            }
            const policy=futurePolicyField(field);
            const prior=policy?[futurePolicyValue(field,input)]:days.map(d=>futureDayValue(d,field));
            const productive=saved.futureOnly?saved.productive.constructionLimits:null;
            if(prior.some(v=>!validFutureValue(field,v,true)||!sameFutureValue(field,v,prior[0]))||
                (productive&&(policy?!sameFutureValue(field,futurePolicyValue(field,productive.swapPolicy),prior[0]):productive.days.some(d=>!same(futureDayValue(d,field),prior[0]))))||
                (field==='equipment'&&productive&&(!Array.isArray(productive.swapPolicy?.dayEquipment)||productive.swapPolicy.dayEquipment.some(d=>!sameFutureValue(field,d.equipment,prior[0]))))||
                (source.preferences[field]!==undefined&&!sameFutureValue(field,source.preferences[field],prior[0])))
                return fail('NONUNIFORM_OR_CONFLICTING_FUTURE_LIMIT',field);
            if(!sameFutureValue(field,q[field],prior[0])){before[field]=structuredClone(prior[0]);proposed[field]=field==='equipment'?[...q[field]].sort(order):structuredClone(q[field]);}
        }
        if(!Object.keys(proposed).length)return fail('NO_FUTURE_INTENT_CHANGE');
        const draft={schemaVersion:1,status:'draft_only',effectiveBoundary:'future_review_only',
            sourceRecipeFingerprint:await fingerprint(source.constructionRecipe),
            sourcePreferencesFingerprint:await fingerprint(source.preferences),before,proposed};
        if(!validFutureBlockIntent(draft))return fail('INVALID_FUTURE_INTENT_DRAFT');
        if(same(source.futureBlockIntent??null,draft))return {status:'operation_unchanged',reason:'FUTURE_INTENT_DRAFT_UNCHANGED',proposal:null};
        next.futureBlockIntent=draft;
    }
    return envelopeReview(workspace,request,source,next,[],null,{
        futureIntentRequest:structuredClone(request),before:structuredClone(source.futureBlockIntent??null),
        proposed:structuredClone(next.futureBlockIntent??null),draftOnly:true,mayAffectRenewal:false});
}
// Apply a saved draft only as a distinct, athlete-approved productive
// renewal. Ordinary coaching owns recovery, phase and evidence decisions.
// Do not offer a replacement roster or reduce dose to meet a tighter cap.
async function reviewFutureIntentBoundary(workspace,request,source){
    const draft=source.futureBlockIntent;
    if(workspace.activeWorkout||!validContinuous(source.continuous)||!validFutureBlockIntent(draft)||
        request.targetPolicyVersion!==source.policyVersion||!int(request.asOf,1,Number.MAX_SAFE_INTEGER)||
        !key(request.blockId)||source.weeks.some(w=>w.status!=='completed'))
        return fail('COMPLETED_FUTURE_INTENT_BOUNDARY_REQUIRED');
    if(draft.sourceRecipeFingerprint!==await fingerprint(source.constructionRecipe??null)||
        draft.sourcePreferencesFingerprint!==await fingerprint(source.preferences))
        return fail('STALE_FUTURE_INTENT_DRAFT');
    if(pendingLegacyQueue(workspace,source)&&!source.legacyQueuedRenewal)
        return fail('QUEUED_RENEWAL_BOUNDARY_CONSENT_REQUIRED');
    const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const {reviewContinuousRenewal}=await import('./continuous-renewal.mjs');
    const inputs=await deriveBrowserRenewalInputs(source,catalog,request.blockId);
    if(inputs.status!=='renewal_inputs_ready')return fail('FUTURE_INTENT_RENEWAL_INPUTS_REQUIRED',inputs);
    const baseRequest={planId:source.id,expectedWorkspaceRevision:workspace.revision,
        expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,asOf:request.asOf,
        templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints};
    // Use the normal orchestration, never invent assessment or coach consent.
    const baseline=await reviewContinuousRenewal(workspace,baseRequest);
    if(baseline.status!=='renewal_review_ready'||baseline.action!=='review_maintain_structure')
        return fail('FUTURE_INTENT_DEFERRED_FOR_COACH_REVIEW',{action:baseline.action??null,reason:baseline.reason??null});
    if(baseline.experimentOutcome&&baseline.experimentOutcome.status!=='no_volume_experiment')
        return fail('FUTURE_INTENT_DEFERRED_FOR_VOLUME_EXPERIMENT');
    const exit=source.weeks.at(-1),template=structuredClone(inputs.templates.review_maintain_structure);
    const days=template.input.phases[0].days;
    // Future constraint changes in a paired program need actual evidence
    // for the exact source grouping. A receipt-only approximation cannot
    // authorize changing the available time or equipment of a live pair.
    const hasPairs=exit.sessions.some(s=>s.executionGroups?.length);
    const pairEvidenceWeeks=hasPairs?planWeekHistory(source).slice(-2):[];
    if(hasPairs&&(pairEvidenceWeeks.length!==2||pairEvidenceWeeks.some(w=>w.phase!==exit.phase)||
        await exactOrdinaryMaintenanceEvidence(workspace,source,pairEvidenceWeeks)))
        return fail('FUTURE_INTENT_PAIRED_ACTUAL_EVIDENCE_REQUIRED');
    // Eligibility is not authorization to generate or dissolve a pair.
    // Sequential execution is independent of alternating-superset eligibility.
    const sequentialEligibility=hasPairs&&Object.hasOwn(draft.proposed,'allowSupersets')&&
        exit.sessions.every(s=>(s.executionGroups??[]).every(g=>g.kind==='ordered_sequence'));
    if(Object.hasOwn(draft.proposed,'allowSupersets')){
        if(source.customCatalogSnapshots||source.legacyContinuousRehearsal||source.legacyPercentageMigration||source.peakEvent||!source.calendar||
            source.preferences.automaticPairing&&source.preferences.automaticPairing!=='none'||
            source.constructionRecipe.input.phases.some(p=>(p.pairs??[]).some(g=>g.kind!=='ordered_sequence'))||
            hasPairs&&!sequentialEligibility)
            return fail('FUTURE_SUPERSET_PAIR_REVIEW_REQUIRED');
        const evidence=planWeekHistory(source).slice(-2);
        if(evidence.length!==2||evidence.some(w=>w.phase!==exit.phase)||
            await exactOrdinaryMaintenanceEvidence(workspace,source,evidence))
            return fail('FUTURE_SUPERSET_ACTUAL_EVIDENCE_REQUIRED');
    }
    const applyLimits=rows=>{
        for(const d of rows){
            if(Object.hasOwn(draft.proposed,'minutes'))d.maximumSeconds=draft.proposed.minutes*60;
            if(Object.hasOwn(draft.proposed,'barbellCap'))d.maxBarbellVisits=draft.proposed.barbellCap;
            if(Object.hasOwn(draft.proposed,'maxVisits'))d.maxVisits=draft.proposed.maxVisits;
            if(Object.hasOwn(draft.proposed,'equipment')&&d.equipmentOverride!==undefined)d.equipmentOverride=structuredClone(draft.proposed.equipment);
        }
    };
    // A change in the actual productive predecessor's limits may not be
    // silently flattened into the saved draft, even if recipe bytes match.
    if(Object.entries(draft.before).some(([k,v])=>futurePolicyField(k)?
        !sameFutureValue(k,k==='allowSupersets'?futurePolicyValue(k,exit.constructionLimits?.swapPolicy):futurePolicyValue(k,template.input),v)||(k==='equipment'&&days.some(d=>!sameFutureValue(k,d.equipmentOverride??template.input.equipment,v))):days.some(d=>!same(futureDayValue(d,k),v))))
        return fail('FUTURE_INTENT_PREDECESSOR_LIMITS_CHANGED');
    const applyPolicy=input=>{
        for(const [k,v] of Object.entries(draft.proposed))if(futurePolicyField(k))input[k]=structuredClone(v);
    };
    // A conflicting exclusion or bodyweight restriction cannot remove
    // existing work at this boundary. Do not invoke a compensating solver.
    const policyAfter={...template.input,...Object.fromEntries(Object.entries(draft.proposed).filter(([k])=>futurePolicyField(k)))};
    if(exit.sessions.some(s=>s.exercises.some(e=>policyAfter.excludedExerciseIds.includes(e.exerciseId)||
        !policyAfter.allowBodyweight&&catalog.find(x=>x.id===e.exerciseId)?.flags?.bodyweight)))
        return fail('FUTURE_INTENT_EXISTING_ROSTER_CONFLICT');
    if(Object.hasOwn(draft.proposed,'equipment')&&exit.sessions.some(s=>s.exercises.some(e=>{
        const ex=catalog.find(x=>x.id===e.exerciseId);
        return !ex||!catalogExerciseEligible(ex,new Set(policyAfter.equipment),policyAfter.allowBodyweight,new Set(policyAfter.excludedExerciseIds));
    })))return fail('FUTURE_INTENT_EXISTING_ROSTER_CONFLICT');
    // Exact productive roster counts are already known. A visit or barbell
    // limit cannot dissolve visits, pairs, or required working sets. Report
    // the conflicts from the canonical retained round, before construction.
    const retained=planWeekHistory(baseline.review.proposal.plan).at(-1);
    const rosterCapacityConflicts=(retained?.audit?.days??[]).flatMap(a=>[
        ['maxVisits',a.visits,draft.proposed.maxVisits],
        ['barbellCap',a.barbellVisits,draft.proposed.barbellCap]
    ].filter(([field,required,available])=>Object.hasOwn(draft.proposed,field)&&
        Number.isInteger(required)&&Number.isInteger(available)&&required>available)
        .map(([field,required,available])=>({dayId:a.dayId,field,required,available})));
    if(rosterCapacityConflicts.length)return fail('FUTURE_INTENT_EXISTING_ROSTER_CONFLICT',{conflicts:rosterCapacityConflicts});
    if(Object.hasOwn(draft.proposed,'maxVisits')&&exit.sessions.some(s=>s.exercises.length>draft.proposed.maxVisits))
        return fail('FUTURE_INTENT_EXISTING_ROSTER_CONFLICT');
    applyLimits(days);applyPolicy(template.input);
    if(days.some(d=>d.minVisits>d.maxVisits))return fail('FUTURE_INTENT_INCOMPATIBLE_VISIT_LIMIT');
    // Ordinary advance retains the source pairing policy. Only this private,
    // separately consented boundary may override eligibility for sequential
    // groups. The canonical baseline above already established the action.
    const reviewed=sequentialEligibility?{
        status:'renewal_review_ready',action:'review_maintain_structure',
        review:await reviewPlanOperationOnce(workspace,{operation:'advance_continuous',
            expectedWorkspaceRevision:workspace.revision,sourcePlanId:source.id,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,predecessorWeekId:exit.id,coachAction:'review_maintain_structure',
            asOf:request.asOf,construction:template},{futureSequentialEligibility:draft.proposed.allowSupersets})
    }:await reviewContinuousRenewal(workspace,{...baseRequest,
        templates:{...baseRequest.templates,review_maintain_structure:template}});
    if(reviewed.status!=='renewal_review_ready'||reviewed.action!=='review_maintain_structure'||reviewed.review?.status!=='operation_review'){
        // Diagnose only canonical construction refusal; never relax capacity or
        // substitute reduced programming for the retained productive prescription.
        const retained=planWeekHistory(baseline.review.proposal.plan).at(-1);
        const conflicts=days.flatMap(d=>{
            const a=retained?.audit?.days?.find(row=>row.dayId===d.id);
            if(!a)return [];
            return [
                ['minutes',a.seconds,d.maximumSeconds],
                ['maxVisits',a.visits,d.maxVisits],
                ['barbellCap',a.barbellVisits,d.maxBarbellVisits]
            ].filter(([field,required,available])=>Object.hasOwn(draft.proposed,field)&&
                Number.isInteger(required)&&Number.isInteger(available)&&required>available)
                .map(([field,required,available])=>({dayId:a.dayId,field,required,available}));
        });
        if(conflicts.length)return fail('FUTURE_INTENT_RETAINED_CAPACITY_CONFLICT',{conflicts});
        return fail('FUTURE_INTENT_CONSTRUCTION_UNRESOLVED',reviewed);
    }
    const proposal=reviewed.review.proposal,old=planWeekHistory(source),all=planWeekHistory(proposal.plan),appended=all.slice(old.length);
    const unchanged=planWeekHistory(baseline.review.proposal.plan).slice(old.length);
    if(appended.length!==1||unchanged.length!==1||old.some((w,i)=>!same(w,all[i]))||
        appended[0].audit?.status!=='pass'||appended[0].audit.workingSets!==exit.audit.workingSets||
        !same(appended[0].sessions,unchanged[0].sessions)||
        !same(appended[0].audit.ledgers,unchanged[0].audit.ledgers)||
        !same(appended[0].protectedSlotIds,unchanged[0].protectedSlotIds)||
        hasPairs&&!exactMaintenanceGroups(exit,appended[0]))
        return fail('FUTURE_INTENT_CHANGED_PRODUCTIVE_PROGRAMMING');
    const limits=appended[0].constructionLimits?.days;
    if(!Array.isArray(limits)||limits.length!==days.length||
        Object.entries(draft.proposed).some(([k,v])=>futurePolicyField(k)?
            !sameFutureValue(k,futurePolicyValue(k,appended[0].constructionLimits.swapPolicy),v)||(k==='equipment'&&(!Array.isArray(appended[0].constructionLimits.swapPolicy?.dayEquipment)||appended[0].constructionLimits.swapPolicy.dayEquipment.some(d=>!sameFutureValue(k,d.equipment,v)))):limits.some(d=>!same(futureDayValue(d,k),v))))
        return fail('FUTURE_INTENT_EXECUTABLE_LIMIT_MISMATCH');
    const next=structuredClone(proposal.plan);
    next.preferences={...next.preferences,...draft.proposed};
    // Keep the renewal strategy and its original execution fingerprint.
    // The old full-cycle reconstruction is stale after any append; do
    // not certify it as an exact replay of the now extended history.
    const recipe=structuredClone(source.constructionRecipe);
    if(recipe.kind==='automatic')applyLimits(recipe.input.days);
    else for(const phase of recipe.input.phases)applyLimits(phase.days);
    applyPolicy(recipe.input);
    recipe.inputFingerprint=await fingerprint(recipe.input);
    recipe.preferencesFingerprint=await fingerprint(next.preferences);
    next.constructionRecipe=recipe;
    delete next.futureBlockIntent;
    // Preserve exact source layout when a future approval crosses the rolling
    // archive boundary. Legacy and unsupported specialized shapes stay fenced.
    const priorWeeks=planWeekHistory(source);
    if(!source.customCatalogSnapshots&&
        !source.legacyContinuousRehearsal&&!source.legacyPercentageMigration&&!source.peakEvent&&source.calendar&&
        priorWeeks.length>=2&&priorWeeks.slice(-2).every(w=>w.phase===exit.phase)&&
        !await exactOrdinaryMaintenanceEvidence(workspace,source,priorWeeks.slice(-2))){
        next.weeks.at(-1).futureIntentDecision={policyVersion:'future-intent-decision-v1',sourcePlanId:source.id,
            sourcePlanRevision:source.revision,sourcePlanFingerprint:await fingerprint(source),asOf:request.asOf,
            evidenceWeekIds:priorWeeks.slice(-2).map(w=>w.id),sourcePreferences:structuredClone(source.preferences),
            sourceRecipe:structuredClone(source.constructionRecipe),draft:structuredClone(draft),
            ...((source.archivedBlocks?.length||next.archivedBlocks?.length)?{sourceActiveFirstWeekId:source.weeks[0].id,
                sourceHadArchivedBlocks:Object.hasOwn(source,'archivedBlocks')}:{})};
    }
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))
        return fail('INVALID_FUTURE_INTENT_RESULT');
    const consent={draft:structuredClone(draft),priorWeekId:exit.id,appendedWeekId:appended[0].id,
        ...(hasPairs?{pairedEvidenceWeekIds:pairEvidenceWeeks.map(w=>w.id),pairedGroups:appended[0].sessions.flatMap(s=>(s.executionGroups??[]).map(g=>({dayId:s.dayId,id:g.id,kind:g.kind,optionIds:[...g.optionIds],schedule:structuredClone(g.schedule??null),members:g.optionIds.map(id=>{const row=s.exercises.find(x=>x.slotId===id);return {slotId:id,exerciseId:row.exerciseId,sets:row.sets,restSeconds:row.prescription.restSeconds};})})))}:{}),
        limits:structuredClone(limits),workingSets:appended[0].audit.workingSets,
        auditedDays:structuredClone(appended[0].audit.days),
        // Bind the complete reviewed productive prescription and direct dose
        // to the separate approval, not merely the weekly working-set count.
        previousWorkingSets:exit.audit.workingSets,
        directDose:appended[0].audit.ledgers.filter(t=>t.id.startsWith('direct.')).map(t=>({id:t.id,previous:exit.audit.ledgers.find(x=>x.id===t.id)?.actual??null,actual:t.actual,min:t.min,max:t.max})),
        sessions:appended[0].sessions.map(s=>({dayId:s.dayId,intent:s.intent??null,exercises:s.exercises.map(row=>({slotId:row.slotId,exerciseId:row.exerciseId,sets:row.sets,prescription:structuredClone(row.prescription)}))})),
        ...(Object.keys(draft.proposed).some(futurePolicyField)?{reviewedPolicy:Object.fromEntries(Object.keys(draft.proposed).filter(futurePolicyField).map(k=>[k,structuredClone(futurePolicyValue(k,appended[0].constructionLimits.swapPolicy))]))}:{})};
    return envelopeReview(workspace,request,source,next,proposal.diff,null,{
        ...proposal.transition,futureIntentBoundaryRequest:structuredClone(request),
        futureIntentConsent:consent,futureIntentConsentFingerprint:await fingerprint(consent),
        requiresSeparateFutureIntentConsent:true});
}
// Separate athlete-directed topology review. It cannot reuse the
// maintenance draft authority, because actual sessions and dose may change.
// First supported scope: verified ordinary flexible automatic hypertrophy,
// with explicit ordinary authored anchor-day mapping; no phase strategy migration.
async function reviewFutureTopologyBoundary(workspace,request,source){
    const q=request.futureTopology,history=planWeekHistory(source),exit=history.at(-1);
    if(workspace.activeWorkout||!validContinuous(source.continuous)||request.targetPolicyVersion!==source.policyVersion||
        !int(request.asOf,1,Number.MAX_SAFE_INTEGER)||!key(request.blockId)||history.some(w=>w.status!=='completed')||
        history.some(w=>w.blockId===request.blockId)||exit?.phase!=='hypertrophy_accumulation'||source.calendar?.mode!=='flexible'||
        source.futureBlockIntent||source.legacyContinuousRehearsal||source.legacyPercentageMigration||source.peakEvent||
        source.trainingMaxBases?.length||source.preferences.phaseStrategy||
        source.preferences.reviewedDoseBounds?.length||source.preferences.reviewedStrengthContinuity||
        source.preferences.automaticPairing&&source.preferences.automaticPairing!=='none'||
        exit.sessions.some(s=>s.executionGroups?.length||s.exercises.some(e=>e.prescription.advancedTechnique||e.prescription.percentageProtocol)))
        return fail('FUTURE_TOPOLOGY_SCOPE_REVIEW_REQUIRED');
    if(!q||!['days,musclePriorities,split','anchorDayIds,days,musclePriorities,split','days,musclePriorities,newAnchors,split','anchorDayIds,days,musclePriorities,newAnchors,split'].includes(Object.keys(q).filter(k=>k!=='exerciseIntents').sort().join(','))||
        q.exerciseIntents!==undefined&&!validFutureExerciseIntents(q.exerciseIntents)||!q.musclePriorities||
        typeof q.musclePriorities!=='object'||Array.isArray(q.musclePriorities))return fail('EXACT_FUTURE_TOPOLOGY_REQUIRED');
    const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
    const {builderDays}=await import('./browser-builder-choices.mjs');
    const {referenceAthleteBounds}=await import('./automatic-intent.mjs');
    const desiredDays=builderDays(q.split,q.days);
    if(!desiredDays.length)return fail('INVALID_FUTURE_TOPOLOGY');
    const exerciseIntents=q.exerciseIntents??source.preferences.exerciseIntents;
    const intentMapping=exerciseIntents===undefined?null:mapFutureExerciseIntents(exerciseIntents,desiredDays,catalog);
    if(intentMapping&&intentMapping.status!=='future_exercise_intent_mapped')return fail(intentMapping.reason,intentMapping);
    const saved=await restoreFutureIntentRecipe(source,catalog);
    if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='automatic')
        return fail('VERIFIED_AUTOMATIC_TOPOLOGY_RECIPE_REQUIRED');
    const input=structuredClone(saved.construction.input),phase=input.phases?.[0];
    if(input.phases?.length!==1||phase?.phase!==exit.phase||phase.days!==undefined||phase.automaticTechniques||
        phase.recoveryBudgets?.length||phase.muscleWindowBudgets?.length||
        input.athlete?.reviewedDoseBounds?.length||input.reviewedStrengthContinuity||
        !Array.isArray(input.days)||!input.days.length||source.preferences.split!==input.split||
        source.preferences.days!==input.days.length||!same(source.preferences.musclePriorities??null,input.athlete?.musclePriorities??null))
        return fail('FUTURE_TOPOLOGY_RECIPE_MAPPING_REQUIRED');
    const before={split:input.split,days:input.days.length,musclePriorities:structuredClone(input.athlete.musclePriorities)};
    const schedule=rows=>rows.map(d=>[d.id??d.dayId,d.intent??null]);
    const topologyChanged=!same(schedule(input.days),schedule(desiredDays));
    const anchors=phase.anchors??[];
    if(!Array.isArray(anchors)||!same(anchors,source.preferences.anchors??[])||
        anchors.some(a=>Object.keys(a).sort().join(',')!=='dayId,exerciseId,role,sets'||
            !['primary_strength','secondary_strength'].includes(a.role)||!int(a.sets,1,8)))
        return fail('FUTURE_TOPOLOGY_AUTHORED_ANCHOR_MAPPING_REQUIRED');
    const currentAnchorDays=anchors.map(a=>a.dayId);
    if((topologyChanged&&anchors.length||q.anchorDayIds!==undefined)&&
        (!Array.isArray(q.anchorDayIds)||q.anchorDayIds.length!==anchors.length||
            q.anchorDayIds.some(id=>!desiredDays.some(d=>d.id===id))))
        return fail('FUTURE_TOPOLOGY_AUTHORED_ANCHOR_MAPPING_REQUIRED');
    // New ordinary strength exposures require explicit athlete choices.
    // Existing authored exposures remain protected by the original mapping path.
    const adding=q.newAnchors!==undefined;
    const liftIds=['barbell_bench','incline_db_press','incline_smith','back_squat'];
    if(adding&&(!Array.isArray(q.newAnchors)||!int(q.newAnchors.length,1,6)||anchors.length+q.newAnchors.length>6||
        anchors.length>0&&q.anchorDayIds===undefined||
        ![...anchors,...q.newAnchors].some(a=>a?.role==='primary_strength')||
        q.newAnchors.some(a=>!a||Object.keys(a).sort().join(',')!=='dayId,exerciseId,role,sets'||
            !liftIds.includes(a.exerciseId)||!desiredDays.some(d=>d.id===a.dayId)||
            !['primary_strength','secondary_strength'].includes(a.role)||!int(a.sets,2,8)||
            (input.excludedExerciseIds??[]).includes(a.exerciseId))))
        return fail('EXACT_NEW_STRENGTH_EXPOSURES_REQUIRED');
    const retained=anchors.map((a,i)=>({...a,dayId:q.anchorDayIds?.[i]??a.dayId}));
    const mapped=adding?[...retained,...structuredClone(q.newAnchors)]:retained;
    if(new Set(mapped.map(a=>JSON.stringify([a.dayId,a.exerciseId]))).size!==mapped.length)
        return fail('FUTURE_TOPOLOGY_DUPLICATE_ANCHOR_MAPPING');
    const anchorChanges=anchors.map((a,i)=>({exerciseId:a.exerciseId,role:a.role,sets:a.sets,fromDayId:a.dayId,toDayId:mapped[i].dayId}));
    if(same(before,{split:q.split,days:q.days,musclePriorities:q.musclePriorities})&&same(anchors,mapped)&&same(exerciseIntents??null,source.preferences.exerciseIntents??null))
        return {status:'operation_unchanged',reason:'FUTURE_TOPOLOGY_UNCHANGED',proposal:null};
    // Explicit exposures cannot be silently omitted, replaced or
    // reduced. Verify the exact completed automatic strength rows.
    const matchAnchor=(week,a)=>week.sessions.find(s=>s.dayId===a.dayId)?.exercises.filter(e=>e.exerciseId===a.exerciseId&&
        e.prescription.role===a.role&&e.sets===a.sets).length===1;
    if(anchors.some(a=>!matchAnchor(exit,a)))
        return fail('FUTURE_TOPOLOGY_PREDECESSOR_ANCHOR_MISMATCH');
    if(!same(schedule(input.days),schedule(exit.sessions)))return fail('FUTURE_TOPOLOGY_PREDECESSOR_SCHEDULE_MISMATCH');
    const {id:ignoredId,intent:ignoredIntent,...dayLimits}=input.days[0];
    if(input.days.some(({id,intent,...d})=>!same(d,dayLimits))||
        Object.keys(dayLimits).some(k=>!['maximumSeconds','overheadSeconds','minVisits','maxVisits','maxBarbellVisits','equipmentOverride'].includes(k)))
        return fail('FUTURE_TOPOLOGY_NONUNIFORM_DAY_MAPPING_REQUIRED');
    const actual=exit.constructionLimits;
    if(!Array.isArray(actual?.days)||actual.days.length!==input.days.length||
        actual.days.some((d,i)=>d.dayId!==input.days[i].id||
            ['maximumSeconds','overheadSeconds','maxBarbellVisits'].some(k=>d[k]!==dayLimits[k])||
            // Builder plans with visitBalance build under a shared exercise cap
            // at most the recipe's limit; their renewals search it again.
            (input.visitBalance==='session_budget_v1'?!(d.maxVisits<=dayLimits.maxVisits):d.maxVisits!==dayLimits.maxVisits)||
            dayLimits.minVisits!==undefined&&d.minVisits!==dayLimits.minVisits))
        return fail('FUTURE_TOPOLOGY_PREDECESSOR_LIMITS_CHANGED');
    const athlete={...input.athlete,musclePriorities:structuredClone(q.musclePriorities)};
    if(referenceAthleteBounds(athlete).status!=='bounds_ready')return fail('INVALID_FUTURE_MUSCLE_PRIORITIES');
    // Recovery, phase and active experiment decisions retain priority.
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const {reviewContinuousRenewal}=await import('./continuous-renewal.mjs');
    const inputs=await deriveBrowserRenewalInputs(source,catalog,request.blockId);
    if(inputs.status!=='renewal_inputs_ready')return fail('FUTURE_TOPOLOGY_RENEWAL_INPUTS_REQUIRED',inputs);
    const baseline=await reviewContinuousRenewal(workspace,{planId:source.id,expectedWorkspaceRevision:workspace.revision,
        expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,asOf:request.asOf,
        templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
    if(baseline.status!=='renewal_review_ready'||baseline.action!=='review_maintain_structure'||baseline.experimentOutcome)
        return fail('FUTURE_TOPOLOGY_DEFERRED_FOR_COACH_REVIEW',{action:baseline.action??null,reason:baseline.reason??null});
    const inputFor=(minimumWorkingSets,rosterFirst=false)=>({...input,athlete,split:q.split,days:desiredDays.map(d=>({...d,...structuredClone(dayLimits)})),
        phases:[{...structuredClone(phase),id:request.blockId,weeks:1,anchors:mapped,allowSplitChangeFromPrevious:topologyChanged,
            ...(rosterFirst?{rosterFirst:true}:{}),
            ...(exerciseIntents!==undefined?{exerciseIntents:structuredClone(exerciseIntents)}:{}),
            reviewedProductiveContinuation:{policyVersion:'productive-continuation-v1',minimumWorkingSets}}],
        predecessorWeek:exit});
    // Added main lifts are a deliberate trade (owner decision, Dec 20): a
    // week already at its muscle maximums may give up at most as many sets
    // as the new lifts bring, never more. Tried only when the full volume
    // cannot be kept; the review shows both totals.
    const addedSets=adding?q.newAnchors.reduce((n,a)=>n+a.sets,0):0;
    let volumeFloor=exit.audit.workingSets,nextInput=inputFor(volumeFloor),built=null;
    // Lifts added on an unchanged schedule keep the exercises the athlete
    // already does wherever they still fit, and add only what is needed;
    // the ordinary search decides when that week cannot be built.
    if(adding&&!topologyChanged){
        const keptInput=inputFor(volumeFloor,true);
        await planAhead(keptInput,{allowConstrainedReview:false});
        const kept=planAutomaticCycle(keptInput,{allowConstrainedReview:false});
        if(kept.status==='cycle_constructed_for_review'){nextInput=keptInput;built=kept;}
    }
    if(!built)await planAhead(nextInput,{allowConstrainedReview:false});
    built??=planAutomaticCycle(nextInput,{allowConstrainedReview:false});
    if(addedSets>0&&built.status!=='cycle_constructed_for_review'&&built.detail?.reason==='WEEK_WORKING_SET_BOUND'){
        const relaxedInput=inputFor(exit.audit.workingSets-addedSets);
        await planAhead(relaxedInput,{allowConstrainedReview:false});
        const relaxed=planAutomaticCycle(relaxedInput,{allowConstrainedReview:false});
        if(relaxed.status==='cycle_constructed_for_review'){volumeFloor=exit.audit.workingSets-addedSets;nextInput=relaxedInput;built=relaxed;}
    }
    if(built.status!=='cycle_constructed_for_review'||built.proposal.weeks.length!==1)
        return fail('FUTURE_TOPOLOGY_CONSTRUCTION_UNRESOLVED',built);
    const w={...structuredClone(built.proposal.weeks[0]),absoluteWeek:history.length+1,
        id:source.id+':week:'+(history.length+1),status:'planned',protectedSlotIds:[]};
    if(w.phase!==exit.phase||w.audit?.status!=='pass'||w.prescriptionStatus!=='prescribed_for_review'||!bySlot(w)||
        !same(schedule(w.sessions),schedule(desiredDays)))
        return fail('FUTURE_TOPOLOGY_EXECUTABLE_AUDIT_REQUIRED');
    if(mapped.some(a=>!matchAnchor(w,a)))return fail('FUTURE_TOPOLOGY_EXECUTABLE_ANCHOR_MISMATCH');
    const conflict=checkProtection(exit,w);
    if(conflict)return fail('PROTECTED_PROGRAMMING_CHANGED',conflict);
    w.protectedSlotIds=protectedSlots(exit);
    const selections=inheritedSwapSelections(w,exit);if(selections.length)w.exerciseSwapSelections=selections;
    if(w.audit.workingSets<volumeFloor)return fail('FUTURE_TOPOLOGY_WORKING_VOLUME_LOSS',{before:exit.audit.workingSets,after:w.audit.workingSets});
    if(w.sessions.some(s=>s.exercises.some(e=>e.prescription.advancedTechnique||e.sets===1&&!e.prescription.role?.endsWith('_strength'))))
        return fail('FUTURE_TOPOLOGY_ACCESSORY_OR_AMPLIFIER_REVIEW_REQUIRED');
    const transition=reviewContinuousTransition({configuration:source.continuous,previous:exit,weeks:[w],
        userDirectedChanges:['split','frequency','exercises','volume']});
    if(transition.status!=='continuous_transition_ready')return fail(transition.reason,transition.detail);
    const diff=summarize(exit,w,catalog);
    if(diff.doseComparison?.status!=='dose_comparison_ready')return fail('FUTURE_TOPOLOGY_DOSE_COMPARISON_REQUIRED');
    // Exact scheduled actuals and a native ordinary renewal are required
    // for the new stale-recipe topology route. Keep other scopes fenced.
    const initialNative=!saved.futureOnly&&!source.customCatalogSnapshots&&history.length>=2&&
        phase.weeks===history.length&&history.every((old,i)=>old.blockId===phase.id&&old.phase===phase.phase&&
            old.weekInBlock===i+1&&!old.coachMaintenanceDecision&&!old.coachRecoveryDecision&&!old.coachPhaseDecision&&
            !old.futureIntentDecision&&!old.renewedTopologyDecision)&&
        !(await exactOrdinaryMaintenanceEvidence(workspace,source,history.slice(-2)));
    if(saved.futureOnly||initialNative){
        if(saved.futureOnly&&(source.customCatalogSnapshots||exit.coachMaintenanceDecision?.action!=='review_maintain_structure'||
            await exactOrdinaryMaintenanceEvidence(workspace,source,history.slice(-2))))
            return fail('FUTURE_TOPOLOGY_RENEWED_ACTUAL_EVIDENCE_REQUIRED');
        w.renewedTopologyDecision={policyVersion:'renewed-topology-decision-v1',sourcePlanRevision:source.revision,
            sourcePlanFingerprint:await fingerprint(source),sourcePreferences:structuredClone(source.preferences),
            sourceRecipe:structuredClone(source.constructionRecipe),choices:structuredClone(q),
            evidenceWeekIds:history.slice(-2).map(x=>x.id),asOf:request.asOf,
            ...(initialNative?{sourceBoundary:'initial_native'}:{}),
            ...((source.archivedBlocks?.length||source.weeks.length+1>ACTIVE_WEEK_LIMIT)?{
                sourceActiveFirstWeekId:source.weeks[0].id,sourceHadArchivedBlocks:Object.hasOwn(source,'archivedBlocks'),
                sourceHistoryLayoutFingerprint:await fingerprint(maintenanceHistoryLayout(source))}:{})};
    }
    if(adding&&!w.renewedTopologyDecision)return fail('NEW_STRENGTH_EXPOSURES_ACTUAL_EVIDENCE_REQUIRED');
    if(exerciseIntents!==undefined&&!w.renewedTopologyDecision)return fail('FUTURE_EXERCISE_ACTUAL_EVIDENCE_REQUIRED');
    const rolling=appendContinuousWeeks(source,[w]);
    if(rolling.status!=='history_ready'||((source.archivedBlocks?.length||rolling.archivedThisAppend.length)&&!w.renewedTopologyDecision))
        return fail('FUTURE_TOPOLOGY_ARCHIVE_REVIEW_REQUIRED');
    const preferences={...structuredClone(source.preferences),split:q.split,days:q.days,musclePriorities:structuredClone(q.musclePriorities),
        ...(exerciseIntents!==undefined?{exerciseIntents:structuredClone(exerciseIntents)}:{}),
        ...(anchors.length||adding?{anchors:mapped}:{}),focus:Object.keys(q.musclePriorities).filter(m=>['high','specialization','primary'].includes(q.musclePriorities[m]))};
    const next={...structuredClone(source),revision:source.revision+1,preferences,weeks:rolling.weeks,
        ...(rolling.archivedBlocks.length?{archivedBlocks:rolling.archivedBlocks}:{})};
    const calendar=extendCalendar(source,next);
    if(calendar.status!=='calendar_ready')return fail('FUTURE_TOPOLOGY_CALENDAR_UNRESOLVED',calendar);
    if(calendar.calendar!==undefined)next.calendar=calendar.calendar;
    // A topology recipe can later be needed after another rollover. Bind
    // the complete historical prefix, not an unstable active-window slice.
    next.constructionRecipe=await captureConstructionRecipe(next.archivedBlocks?.length?{...next,weeks:planWeekHistory(next)}:next,{kind:'automatic',input:nextInput});
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))
        return fail('INVALID_FUTURE_TOPOLOGY_RESULT');
    const consent={before,after:{split:q.split,days:q.days,musclePriorities:structuredClone(q.musclePriorities)},
        ...(exerciseIntents!==undefined?{exerciseIntentBefore:structuredClone(source.preferences.exerciseIntents??[]),exerciseIntentAfter:structuredClone(exerciseIntents),exerciseIntentMapping:intentMapping.mapped}:{}),anchorChanges,...(adding?{newStrengthExposures:structuredClone(mapped.slice(anchors.length))}:{}),priorWeekId:exit.id,appendedWeekId:w.id,workingSets:{before:diff.previousSets,after:diff.proposedSets},
        dose:diff.doseComparison,transition:transition.changes,
        capacity:w.sessions.map(s=>{const a=w.audit.days.find(d=>d.dayId===s.dayId),l=w.constructionLimits.days.find(d=>d.dayId===s.dayId);
            return {dayId:s.dayId,intent:s.intent??null,seconds:a.seconds,maximumSeconds:l.maximumSeconds,
                visits:a.visits,maxVisits:l.maxVisits,barbellVisits:a.barbellVisits,maxBarbellVisits:l.maxBarbellVisits};}),
        directDose:w.audit.ledgers.filter(t=>t.id.startsWith('direct.')).map(t=>({id:t.id,
            before:exit.audit.ledgers.find(x=>x.id===t.id)?.actual??0,after:t.actual,min:t.min,max:t.max})),
        ...(next.archivedBlocks?.length?{history:{archivedWeeks:next.archivedBlocks.reduce((n,b)=>n+b.weeks.length,0),
            activeWeeks:next.weeks.length,totalWeeks:planWeekHistory(next).length,archivedThisAppend:rolling.archivedThisAppend.map(b=>b.blockId)}}:{})};
    return envelopeReview(workspace,request,source,next,[diff],null,{futureTopologyRequest:structuredClone(request),
        futureTopologyConsent:consent,futureTopologyConsentFingerprint:await fingerprint(consent),requiresSeparateFutureTopologyConsent:true});
}
// These opt-in permissions affect only future reviewed issuance,
// not construction, weekly dose or load progression. Never
// invalidate a separately queued preference decision or bless stale recipe
// bytes. Preserve the exact recipe execution/input fingerprints.
async function reviewWorkoutReviewPreferences(workspace,request,source){
    // Lighter weights below double progression is an optional third answer.
    const q=request.workoutReviews,keys=q&&Object.hasOwn(q,'lighterLoadsEnabled')?
        ['adaptiveRestEnabled','lighterLoadsEnabled','liveAdjustmentEnabled']:['adaptiveRestEnabled','liveAdjustmentEnabled'];
    const readinessOnly=q&&Object.keys(q).join(',')==='readinessMode';
    // A continuous plan at its completed boundary still has future issuance.
    // Permit only readiness metadata there; never change live-adjustment
    // permissions or authorize a renewal implicitly.
    const futureContinuousReadiness=readinessOnly&&validContinuous(source.continuous)&&
        source.weeks.length>0&&source.weeks.every(w=>w.status==='completed');
    // Mid-week is fine with no workout running: each workout reads these
    // when it starts, and the week's prescription stays as issued.
    if(workspace.activeWorkout||
        (!source.weeks.some(w=>['planned','issued'].includes(w.status))&&!futureContinuousReadiness)||request.targetPolicyVersion!==source.policyVersion||
        source.futureBlockIntent||source.legacyPercentageMigration||
        source.legacyContinuousRehearsal&&!source.legacyQueuedRenewal||
        pendingLegacyQueue(workspace,source)&&!source.legacyQueuedRenewal)
        return fail('WORKOUT_REVIEW_PREFERENCES_REQUIRE_INACTIVE_PLAN');
    const modes=['off','advisory','review'];
    if(readinessOnly){
        if(!modes.includes(q.readinessMode)||!modes.includes(source.preferences.readinessMode??'off'))
            return fail('EXACT_WORKOUT_REVIEW_PREFERENCES_REQUIRED');
    }else if(!q||Object.keys(q).sort().join(',')!==keys.join(',')||
        keys.some(k=>typeof q[k]!=='boolean')||keys.some(k=>source.preferences[k]!==undefined&&typeof source.preferences[k]!=='boolean'))
        return fail('EXACT_WORKOUT_REVIEW_PREFERENCES_REQUIRED');
    // Personal plans authorize only the already supported readiness
    // mode here, not additional live-adjustment/rest mechanisms.
    if(source.customCatalogSnapshots&&(!readinessOnly||!validPlannedCustomRows(source)))
        return fail('CUSTOM_PLAN_OPERATION_REVIEW_REQUIRED');
    const prior=source.preferences.readinessMode??'off';
    const diff=readinessOnly?(prior===q.readinessMode?[]:[{kind:'readinessMode',from:prior,to:q.readinessMode}]):
        keys.filter(k=>(source.preferences[k]===true)!==q[k]).map(k=>({kind:k,from:source.preferences[k]===true,to:q[k]}));
    if(!diff.length)return {status:'operation_unchanged',reason:'WORKOUT_REVIEW_PREFERENCES_UNCHANGED',proposal:null};
    const next=structuredClone(source);
    next.revision++;
    next.preferences={...next.preferences,...structuredClone(q)};
    if(source.constructionRecipe){
        const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
        const saved=await restoreFutureIntentRecipe(source,catalog);
        if(saved.status!=='saved_construction_ready')return fail('WORKOUT_REVIEW_PREFERENCES_RECIPE_REVIEW_REQUIRED',saved.reason);
        next.constructionRecipe.preferencesFingerprint=await fingerprint(next.preferences);
    }
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))return fail('WORKOUT_REVIEW_PREFERENCES_INVALID_RESULT');
    return envelopeReview(workspace,request,source,next,diff,null,{workoutReviewsRequest:structuredClone(request),futureIssuanceOnly:true});
}

// Rename only through the same revision-bound review and undo path.
async function reviewPhaseStrategyChange(workspace,request,source){
    if(workspace.activeWorkout||!validContinuous(source.continuous)||request.targetPolicyVersion!==source.policyVersion||
        source.weeks.some(w=>w.status==='issued')||source.futureBlockIntent||source.peakEvent||
        source.legacyContinuousRehearsal||source.legacyPercentageMigration||pendingLegacyQueue(workspace,source)||
        source.trainingMaxBases?.length||source.archivedBlocks?.length||
        !int(request.asOf,1,Number.MAX_SAFE_INTEGER))
        return fail('PHASE_STRATEGY_SCOPE_REVIEW_REQUIRED');
    const q=request.phaseStrategy;
    if(source.customCatalogSnapshots&&q?.goal!=='hypertrophy'&&
        !(q?.goal==='powerbuilding'&&source.weeks.at(-1).phase==='hypertrophy_accumulation'&&
            (source.weeks.at(-1).sessions.every(s=>!s.executionGroups?.length)||source.weeks.at(-1).reviewedPairEdit===true)&&q.phases?.find(p=>p.phase==='peak')?.weeks>=2))
        return fail('PERSONAL_PHASE_STRATEGY_REVIEW_REQUIRED');
    if(!q||Object.keys(q).sort().join(',')!=='goal,phases')
        return fail('EXACT_PHASE_STRATEGY_REQUIRED');
    const reviewed=reviewCoachPhaseStrategy(q.goal,q.phases);
    if(reviewed.status!=='phase_strategy_ready')return fail(reviewed.reason,reviewed.detail);
    const history=planWeekHistory(source),exit=history.at(-1);
    if(!exit||!Object.hasOwn(reviewed.phaseStrategy.weeksByPhase,exit.phase)||
        source.weeks.filter(w=>w.status==='planned').some(w=>!Object.hasOwn(reviewed.phaseStrategy.weeksByPhase,w.phase)))
        return fail('PHASE_STRATEGY_CURRENT_PHASE_MAPPING_REQUIRED');
    const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
    const saved=await restoreFutureIntentRecipe(source,catalog);
    if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='automatic')
        return fail('PHASE_STRATEGY_VERIFIED_AUTOMATIC_RECIPE_REQUIRED');
    if(saved.construction.input.phases.some(p=>p.anchors?.some(a=>a.percentage!==undefined)||p.automaticTechniques)||
        history.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.prescription?.percentageProtocol))))
        return fail('PHASE_STRATEGY_SPECIALIZED_PROGRAM_REVIEW_REQUIRED');
    const before={goal:source.preferences.goal??'manual',phaseStrategy:source.preferences.phaseStrategy??null};
    const after={goal:reviewed.goal,phaseStrategy:reviewed.phaseStrategy};
    if(same(before,after))return {status:'operation_unchanged',reason:'PHASE_STRATEGY_UNCHANGED',proposal:null};
    if(['strength','powerbuilding'].includes(after.goal)&&!exit.sessions.some(s=>s.exercises.some(e=>e.prescription.role==='primary_strength')))
        return fail('PHASE_STRATEGY_REQUIRED_LIFT_MAPPING');
    const next=structuredClone(source);next.revision++;
    next.preferences={...next.preferences,...structuredClone(after)};
    next.constructionRecipe.preferencesFingerprint=await fingerprint(next.preferences);
    // Saving the strategy does not authorize phase advancement. Readiness
    // is previewed by the very same selector used by continuous renewal.
    const readiness=selectCoachPhase({plan:next,receipts:workspace.coachingReceipts,asOf:request.asOf,finishedWorkouts:workspace.finishedWorkouts});
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))
        return fail('INVALID_PHASE_STRATEGY_RESULT');
    return envelopeReview(workspace,request,source,next,[{kind:'phase_strategy',from:before.goal,to:after.goal}],null,
        {phaseStrategyRequest:structuredClone(request),metadataOnly:true,phaseStrategyReview:{before,after,currentPhase:exit.phase,
            readiness:{status:readiness.status,reason:readiness.reason??null,nextPhase:readiness.nextPhase??null,weeks:readiness.weeks??null}}});
}
// Keep the full retained program as historical provenance, including
// calendar and receipt ownership. Library deletion is a durable tombstone,
// not physical removal. First slice requires an inactive target.
async function reviewLibraryDisposition(workspace,request,source){
    if(workspace.activeWorkout||source.weeks.some(w=>w.status==='issued')||
        request.targetPolicyVersion!==source.policyVersion)
        return fail('LIBRARY_DISPOSITION_REQUIRES_INACTIVE_PLAN');
    const allowed=['operation','sourcePlanId','expectedWorkspaceRevision','expectedPlanRevision','targetPolicyVersion','libraryAction'];
    if(Object.keys(request).some(k=>!allowed.includes(k)))return fail('EXACT_LIBRARY_DISPOSITION_REQUEST_REQUIRED');
    const visible=workspace.plans.filter(p=>!p.libraryDisposition),validId=id=>visible.some(p=>p.id===id)?id:null;
    const selected=validId(workspace.selectedTrainingPlanId)??validId(workspace.legacyLibraryMaterialization?.selectedPlanId)??
        (visible.length===1?visible[0].id:null);
    const prior=source.libraryDisposition??'visible',action=request.libraryAction;
    if(!['archive','restore','delete'].includes(action)||prior==='deleted'||action==='restore'&&prior!=='archived'||
        action==='archive'&&prior!=='visible'||action!=='restore'&&selected===source.id)
        return fail('LIBRARY_DISPOSITION_REQUIRES_VALID_INACTIVE_TARGET');
    const next=structuredClone(source);next.revision++;
    if(action==='restore')delete next.libraryDisposition;
    else next.libraryDisposition=action==='archive'?'archived':'deleted';
    return envelopeReview(workspace,request,source,next,[{kind:'library_disposition',from:prior,to:next.libraryDisposition??'visible'}],null,{
        libraryDispositionRequest:structuredClone(request),metadataOnly:true,historyPreserved:true,
        workoutsRetained:(workspace.finishedWorkouts??[]).filter(w=>w.issuance?.planId===source.id).length,
        receiptsRetained:(workspace.coachingReceipts??[]).filter(r=>r.planId===source.id).length,
        pendingDraftRetained:!!source.futureBlockIntent,mayAutoApply:false});
}

// The lifter's own lifts (own-lifts.mjs). Only plan.ownLifts changes: the
// engine's weeks, audits and recipe stay exactly as they are.
// Remove a lift, or move it to another day, in the weeks to come of one block
// or the whole cycle (plan-lift-edits.mjs). The weeks change as they stand,
// each checked again on its own; nothing is rebuilt from the recipe.
async function reviewAppendBlock(workspace,request,source){
    const {phase,weeks}=request.block??{};
    if(workspace.activeWorkout)return fail('ACTIVE_WORKOUT_LOCK');
    if(source.continuous||source.archivedBlocks?.length||source.policyVersion!==request.targetPolicyVersion||
        !['hypertrophy_accumulation','strength_accumulation','peak','recovery'].includes(phase)||
        !int(weeks,1,12)||phase==='recovery'&&weeks!==1||source.weeks.length+weeks>104||
        phase==='recovery'&&source.weeks.at(-1).phase==='recovery')return fail('INVALID_ADDED_BLOCK');
    const saved=await restoreSavedConstruction(source,request.catalog);
    if(saved.status!=='saved_construction_ready')return saved;
    const {construction}=saved,{input}=construction;
    if(construction.kind!=='automatic'||!input.phases?.length||input.phases.length>=8||
        input.reviewedTopologyEdits||source.customCatalogSnapshots)return fail('BLOCK_CONSTRUCTION_UNSUPPORTED');
    const previous=input.phases.findLast(b=>b.phase===phase)??input.phases.findLast(b=>b.phase!=='recovery');
    const blockId='added-'+source.revision;
    if(!previous||input.phases.some(b=>b.id===blockId))return fail('INVALID_ADDED_BLOCK');
    input.phases.push({id:blockId,phase,weeks,anchors:structuredClone(previous.anchors??[]),
        ...(previous.maximumAccessorySets?{maximumAccessorySets:previous.maximumAccessorySets}:{})});
    // Feed the actual preceding work to the solver. Never install any
    // generated prefix, including a different version of an edited week.
    const build={...input,lockedWeeks:source.weeks};
    await planAhead(build);
    const result=planAutomaticCycle(build);
    if(result.status!=='cycle_constructed_for_review')return fail('BLOCK_DOES_NOT_FIT',result.reason);
    const extra=result.proposal.weeks.slice(source.weeks.length);
    if(extra.length!==weeks||extra.some((w,i)=>w.historicalSource||w.audit?.status!=='pass'||
        w.blockId!==blockId||w.phase!==phase||w.absoluteWeek!==source.weeks.length+i+1||
        w.prescriptionStatus!=='prescribed_for_review'))return fail('BLOCK_DOES_NOT_FIT');
    const next=structuredClone(source);
    next.kind='cycle';next.revision++;
    for(const w of extra){
        const mode=source.preferences.automaticPairing;
        const row=['ordered_sequence','superset'].includes(mode)?reviewGeneratedPairs(w,input.catalog,mode)??w:w;
        next.weeks.push({...structuredClone(row),status:'planned',id:source.id+':week:'+w.absoluteWeek,protectedSlotIds:[]});
    }
    for(const dayId of new Set(next.ownLifts?.map(x=>x.dayId))){
        const lengths=ownLiftDayLength(next,next.ownLifts,dayId,ownLiftCatalog(workspace));
        if(lengths.some(d=>d.absoluteWeek>source.weeks.length&&d.maximumSeconds!==null&&d.afterSeconds>d.maximumSeconds))
            return fail('BLOCK_DOES_NOT_FIT');
    }
    const calendar=extendCalendar(source,next);
    if(calendar.status!=='calendar_ready')return fail('RENEWAL_CALENDAR_CONFLICT');
    if(calendar.calendar)next.calendar=calendar.calendar;
    next.constructionRecipe=await captureConstructionRecipe(next,construction);
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))
        return fail('INVALID_ADDED_BLOCK');
    return envelopeReview(workspace,request,source,next,extra.map(w=>({kind:'added_week',week:w.absoluteWeek,
        phase,sets:w.audit.workingSets})),null,{appendRequest:structuredClone(request)});
}
async function reviewPlanLiftsOperation(workspace,request,source){
    if(Object.keys(request).sort().join(',')!=='catalog,expectedPlanRevision,expectedWorkspaceRevision,liftEdit,operation,sourcePlanId,targetPolicyVersion')
        return fail('EXACT_PLAN_LIFT_EDIT_SCOPE_REQUIRED');
    if(workspace.activeWorkout)return fail('ACTIVE_WORKOUT_LOCK');
    if(request.targetPolicyVersion!==source.policyVersion||!Array.isArray(request.catalog)||!request.catalog.length)return fail('EXACT_PLAN_LIFT_EDIT_SCOPE_REQUIRED');
    const r=planLiftEdit(source,request.liftEdit,request.catalog,w=>auditFixedSwapWeek(w,request.catalog));
    if(r.status!=='plan_lift_edit_ready')return fail(r.reason,r.detail??null);
    const next=structuredClone(r.plan);next.revision=source.revision+1;
    if(source.constructionRecipe){
        const saved=await restoreSavedConstruction(source,request.catalog);
        if(saved.status!=='saved_construction_ready')return saved;
        next.constructionRecipe=await captureConstructionRecipe(next,saved.construction);
    }
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))return fail('INVALID_PLAN_LIFT_EDIT_RESULT');
    return envelopeReview(workspace,request,source,next,[{kind:'plan_lift',action:request.liftEdit.action,slotId:request.liftEdit.slotId,
        exerciseId:r.exerciseId,fromDay:r.fromDay,dayId:request.liftEdit.dayId??null,weeks:r.weeks,kept:r.kept}],r.weekIds,
        {liftEditRequest:structuredClone(request)});
}
async function reviewOwnLiftsOperation(workspace,request,source){
    if(Object.keys(request).sort().join(',')!=='expectedPlanRevision,expectedWorkspaceRevision,operation,ownLiftEdit,sourcePlanId,targetPolicyVersion')
        return fail('EXACT_OWN_LIFT_SCOPE_REQUIRED');
    if(request.targetPolicyVersion!==source.policyVersion||source.continuous)return fail('OWN_LIFTS_NEED_A_FINITE_PROGRAM');
    const catalog=ownLiftCatalog(workspace);
    const registry=workspace.gymRegistry,gym=registry?.gyms?.find(g=>g.active&&g.id===registry.defaultGymId)??registry?.gyms?.find(g=>g.active);
    const r=reviewOwnLiftEdit(source,request.ownLiftEdit,catalog,{equipment:gym?.equipment??source.constructionRecipe?.input?.equipment});
    if(r.status!=='own_lifts_ready')return fail(r.reason);
    const next=structuredClone(source);next.revision++;
    if(r.ownLifts.length)next.ownLifts=r.ownLifts;else delete next.ownLifts;
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))return fail('INVALID_OWN_LIFT_RESULT');
    return envelopeReview(workspace,request,source,next,[{kind:'own_lift',action:request.ownLiftEdit.action,lift:r.lift,dayLength:r.dayLength}],null,
        {ownLiftRequest:structuredClone(request),metadataOnly:true});
}
// A swap for a day still to come in a week under way (week-swaps.mjs). Only
// plan.weekSwaps changes: the week, its audit and the recipe stay as they are.
// The swap is checked as the day's workout will check it when it starts
// (reviewSessionOnlySubstitution): a candidate for that lift there, and the
// week keeping its sets and the day its time.
// The next workout still to come, as 'weekId dayId' (training-calendar.mjs):
// the first planned entry, or with no calendar yet the first day planned.
function plannedNext(plan){
    for(const w of plan.weeks)for(const d of w.sessions){
        const e=plan.calendar?.entries?.find(x=>x.weekId===w.id&&x.dayId===d.dayId);
        if(w.status!=='completed'&&(e?.status??'planned')==='planned')return w.id+'\u0000'+d.dayId;
    }
    return null;
}
// Its reps are in that version's range, two either side as for any swap.
const versionFits=(catalog,row,id)=>{const r=catalog.find(e=>e.id===id)?.practicalReps,p=row.prescription.reps;return !!r&&p[0]>=r[0]-2&&p[1]<=r[1]+2;};
async function reviewWeekSwapsOperation(workspace,request,source){
    if(Object.keys(request).sort().join(',')!=='expectedPlanRevision,expectedWorkspaceRevision,operation,sourcePlanId,targetPolicyVersion,weekSwapEdit')
        return fail('EXACT_WEEK_SWAP_SCOPE_REQUIRED');
    if(workspace.activeWorkout)return fail('ACTIVE_WORKOUT_LOCK');
    if(request.targetPolicyVersion!==source.policyVersion||source.customCatalogSnapshots||source.legacyPercentageMigration)
        return fail('WEEK_SWAP_PLAN_REVIEW_REQUIRED');
    const q=request.weekSwapEdit;
    if(['targets','order'].includes(q?.action))return reviewWeekEditOperation(workspace,request,source,q);
    if(!q||typeof q!=='object'||!['set','clear'].includes(q.action)||typeof q.weekId!=='string'||typeof q.dayId!=='string'||
        q.action==='set'&&(typeof q.slotId!=='string'||typeof q.exerciseId!=='string'||!Number.isSafeInteger(q.asOf)))
        return fail('INVALID_WEEK_SWAP_EDIT');
    const week=source.weeks.find(w=>w.id===q.weekId),day=week?.sessions.find(s=>s.dayId===q.dayId);
    // A week not started yet takes one for the next workout alone, picked in Today.
    const nextDay=week?.status==='planned'&&q.action==='set'&&plannedNext(source)===week.id+'\u0000'+q.dayId;
    if(!day||!(nextDay?todaySwapDayOpen(source,week,q.dayId):weekSwapDayOpen(source,week,q.dayId)))return fail('WEEK_SWAP_DAY_NOT_OPEN');
    let list=liveWeekSwaps(source).filter(x=>!(x.weekId===q.weekId&&x.dayId===q.dayId)),edits=source.weekEdits??[],second=false;
    let diff={kind:'week_swap',action:'clear',weekId:week.id,absoluteWeek:week.absoluteWeek,dayId:day.dayId};
    if(q.action==='set'){
        const row=day.exercises.find(e=>e.slotId===q.slotId),prior=weekSwapFor(source,week.id,day.dayId);
        if(!row)return fail('WEEK_SWAP_SLOT_REQUIRED');
        // A day that already has its one week swap on another lift takes a
        // second one as a week edit (week-swaps.mjs). Haiden, Dec 29: "The last
        // exercise on the list is still showing the old one".
        second=nextDay||!!prior&&prior.slotId!==q.slotId&&(source.weekSwaps??[]).some(x=>x.weekId===week.id&&x.dayId===day.dayId&&x.slotId===prior.slotId);
        edits=(source.weekEdits??[]).filter(x=>!(x.to&&x.weekId===week.id&&x.dayId===day.dayId&&x.slotId===q.slotId));
        if(q.exerciseId!==row.exerciseId){
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            // Another lift of the day may already be done as this one.
            if(sessionWithWeekSwap(source,week,day,EXERCISES).exercises.some(e=>e.slotId!==row.slotId&&e.exerciseId===q.exerciseId))
                return fail('SESSION_SUBSTITUTION_CANDIDATE_INELIGIBLE','ALREADY_IN_THE_WORKOUT');
            const policy=week.constructionLimits?.swapPolicy;
            // A main lift takes another version of itself, with the same sets.
            const main=changeableMainLift(source,row);
            if(main&&(!mainLiftVersions(row.exerciseId).includes(q.exerciseId)||!versionFits(EXERCISES,row,q.exerciseId)))return fail('SESSION_SUBSTITUTION_CANDIDATE_INELIGIBLE');
            if(main)second=true;
            if(!main&&(!policy||week.volumeExperiment||week.accessoryRecoverySlotIds?.length||
                !['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(week.phase)))
                return fail('SESSION_SUBSTITUTION_ORDINARY_PLANNED_SLOT_REQUIRED');
            const equipment=policy?.dayEquipment?.find(d=>d.dayId===day.dayId)?.equipment;
            if(!Array.isArray(equipment))return fail('SWAP_ORIGINAL_CONSTRAINTS_REQUIRED');
            const alternatives=main?{status:'swap_review_ready',candidates:EXERCISES.filter(e=>e.id===q.exerciseId&&catalogExerciseEligible(e,new Set(equipment),policy.allowBodyweight,new Set(policy.excludedExerciseIds??[]))).map(e=>({exerciseId:e.id}))}:
                reviewExerciseAlternatives({workspace,planId:source.id,weekId:week.id,dayId:day.dayId,
                slotId:row.slotId,catalog:EXERCISES,equipment,allowBodyweight:policy.allowBodyweight,
                excludedExerciseIds:policy.excludedExerciseIds??[],asOf:q.asOf,openDayOfIssuedWeek:week.status==='issued',
                ...(canReplaceRecordedSwap(row,week,row.exerciseId)?{replaceRecordedExerciseId:row.exerciseId}:{})});
            if(alternatives.status!=='swap_review_ready'||!alternatives.candidates.some(x=>x.exerciseId===q.exerciseId))
                return fail('SESSION_SUBSTITUTION_CANDIDATE_INELIGIBLE',alternatives.reason??null);
            const before=auditFixedSwapWeek(week,EXERCISES);
            // The saved week's audit, apart from what each ledger counts: a credit rule
    // that changed since the week was saved (the seated cable row's lat credit,
    // Dec 30) moves those counts and nothing the lifter did. Days, sets, issues
    // and every ledger's range must still match exactly.
    const auditShape=x=>x&&JSON.stringify({...x,ledgers:[...x.ledgers].map(({actual,...t})=>t).sort((a,b)=>a.id.localeCompare(b.id))});
            if(before?.status!=='pass'||auditShape(before)!==auditShape(week.audit))return fail('SESSION_SUBSTITUTION_SOURCE_AUDIT_REQUIRED');
            const candidate=structuredClone(nextDay?weekWithEdits(source,week,EXERCISES):week),d=candidate.sessions.find(s=>s.dayId===day.dayId);
            d.exercises=d.exercises.map(e=>e.slotId===row.slotId?weekSwapRow(row,q.exerciseId,EXERCISES,week,source):e);
            const after=weekWithMainVersions(source,week,candidate,EXERCISES).audit;
            if(after?.status!=='pass'||after.workingSets!==before.workingSets)return fail('SESSION_SUBSTITUTION_DOSE_OR_TIME_REFUSED',after);
            if(second)edits.push({weekId:week.id,dayId:day.dayId,slotId:row.slotId,exerciseId:row.exerciseId,to:q.exerciseId});
            else list.push({weekId:week.id,dayId:day.dayId,slotId:row.slotId,exerciseId:q.exerciseId});
        }
        diff={...diff,action:'set',slotId:row.slotId,fromExerciseId:row.exerciseId,exerciseId:q.exerciseId};
    }
    if(second)list=liveWeekSwaps(source).filter(x=>source.weekSwaps?.includes(x));
    if(same(list,source.weekSwaps??[])&&same(edits,source.weekEdits??[]))return {status:'operation_unchanged',reason:'WEEK_SWAP_UNCHANGED',proposal:null};
    const next=structuredClone(source);next.revision++;
    if(list.length)next.weekSwaps=list;else delete next.weekSwaps;
    if(edits.length)next.weekEdits=edits;else delete next.weekEdits;
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))return fail('INVALID_WEEK_SWAP_RESULT');
    return envelopeReview(workspace,request,source,next,[diff],null,{weekSwapRequest:structuredClone(request),metadataOnly:true});
}
// A main lift done as another version keeps its sets, so the muscles it trains
// a little more or less that week move their range with it. Every other lift,
// the time and the equipment are held to the week's own limits.
function weekWithMainVersions(plan,week,edited,catalog){
    const audit=auditFixedSwapWeek(edited,catalog);
    if(audit?.status!=='fail'||!audit.issues.every(i=>i.startsWith('DOSE:')))return {week:edited,audit};
    let versions=0;
    const sessions=edited.sessions.map(d=>{const own=week.sessions.find(x=>x.dayId===d.dayId);return {...d,exercises:d.exercises.map(e=>{
        const row=own?.exercises.find(x=>x.slotId===e.slotId);
        if(!row||row.exerciseId===e.exerciseId||!changeableMainLift(plan,row)||!mainLiftVersions(row.exerciseId).includes(e.exerciseId))return e;
        versions++;return {...e,exerciseId:row.exerciseId};})};});
    const planned=versions?auditFixedSwapWeek({...edited,sessions},catalog):null;
    if(!planned?.ledgers)return {week:edited,audit};
    const moved=new Map(planned.ledgers.map(l=>[l.id,audit.ledgers.find(x=>x.id===l.id).actual-l.actual]));
    const room={...edited,audit:{...week.audit,ledgers:week.audit.ledgers.map(l=>{const by=moved.get(l.id)??0;
        return by?{...l,min:Math.max(0,l.min+Math.min(0,by)),max:l.max+Math.max(0,by)}:l;})}};
    return {week:room,audit:auditFixedSwapWeek(room,catalog)};
}
// A lift's new targets, or a day's new order, for a day still to come in a
// week under way (week-swaps.mjs plan.weekEdits), as the editor made them for
// the weeks after it. Only plan.weekEdits changes. The targets are the ones the
// engine allows that lift in that week (reviewedProgramPrescription, as for a
// planned week), the order moves isolation lifts only, as a planned week's
// does, and the week with every open day's edits must still fit each day's
// time and keep each muscle in range (auditFixedSwapWeek).
export function weekWithEdits(plan,week,catalog,activeDayId=null){
    if(!week||!['issued','planned'].includes(week.status))return week;
    const sessions=weekSessionsWithEdits(plan,week,activeDayId);
    if(sessions.every((d,i)=>d===week.sessions[i]))return week;
    const {week:edited,audit}=weekWithMainVersions(plan,week,{...week,sessions},catalog);
    return audit?.status==='pass'?{...edited,audit}:week;
}
async function reviewWeekEditOperation(workspace,request,source,q){
    const week=source.weeks.find(w=>w.id===q.weekId),day=week?.sessions.find(s=>s.dayId===q.dayId);
    if(!day||!weekSwapDayOpen(source,week,q.dayId))return fail('WEEK_SWAP_DAY_NOT_OPEN');
    if(week.volumeExperiment||week.accessoryRecoverySlotIds?.length||!week.constructionLimits?.swapPolicy)return fail('SESSION_SUBSTITUTION_ORDINARY_PLANNED_SLOT_REQUIRED');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const before=auditFixedSwapWeek(week,EXERCISES);
    // The saved week's audit, apart from what each ledger counts: a credit rule
    // that changed since the week was saved (the seated cable row's lat credit,
    // Dec 30) moves those counts and nothing the lifter did. Days, sets, issues
    // and every ledger's range must still match exactly.
    const auditShape=x=>x&&JSON.stringify({...x,ledgers:[...x.ledgers].map(({actual,...t})=>t).sort((a,b)=>a.id.localeCompare(b.id))});
    if(before?.status!=='pass'||auditShape(before)!==auditShape(week.audit))return fail('SESSION_SUBSTITUTION_SOURCE_AUDIT_REQUIRED');
    let list=(source.weekEdits??[]).filter(x=>{const w=source.weeks.find(y=>y.id===x.weekId);return weekSwapDayOpen(source,w,x.dayId);});
    let diff;
    if(q.action==='targets'){
        if(Object.keys(q).sort().join(',')!=='action,dayId,reps,restSeconds,rir,sets,slotId,weekId'||typeof q.slotId!=='string'||
            !Number.isSafeInteger(q.sets)||!Array.isArray(q.reps)||!Number.isSafeInteger(q.rir)||!Number.isSafeInteger(q.restSeconds))
            return fail('INVALID_WEEK_SWAP_EDIT');
        const row=day.exercises.find(e=>e.slotId===q.slotId);
        if(!row)return fail('WEEK_SWAP_SLOT_REQUIRED');
        list=list.filter(x=>!(x.sets!==undefined&&x.slotId===q.slotId&&x.weekId===week.id&&x.dayId===day.dayId));
        const p=row.prescription;
        if(q.sets!==row.sets||!same(q.reps,p.reps)||q.rir!==p.rir||q.restSeconds!==p.restSeconds){
            // As a planned week takes them: rest first, then sets, reps and effort.
            let base=structuredClone(row);
            if(q.restSeconds!==p.restSeconds){
                const b=structuredClone(p);if(b.restAdjustment){b.restSeconds=b.restAdjustment.referenceSeconds;delete b.restAdjustment;}
                const rested=reviewedAccessoryRest(b,q.restSeconds);
                if(!rested)return fail('PROGRAM_REST_OUTSIDE_REVIEWED_POLICY');
                base.prescription=rested;
            }
            const choice={sets:q.sets,reps:[...q.reps],rir:q.rir};
            const edited=q.sets===base.sets&&same(q.reps,base.prescription.reps)&&q.rir===base.prescription.rir?base:
                reviewedProgramPrescription({...week,status:'planned'},day,base,EXERCISES,choice,{allowReviewedRest:true});
            if(!edited)return fail('PROGRAM_PRESCRIPTION_OUTSIDE_REVIEWED_POLICY');
            list.push({weekId:week.id,dayId:day.dayId,slotId:row.slotId,exerciseId:row.exerciseId,sets:edited.sets,prescription:edited.prescription});
        }
        diff={kind:'week_edit',action:'targets',weekId:week.id,absoluteWeek:week.absoluteWeek,dayId:day.dayId,slotId:row.slotId,exerciseId:row.exerciseId,
            from:{sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,restSeconds:row.prescription.restSeconds},
            to:{sets:q.sets,reps:q.reps,rir:q.rir,restSeconds:q.restSeconds}};
    }else{
        if(Object.keys(q).sort().join(',')!=='action,dayId,order,weekId'||!Array.isArray(q.order))return fail('INVALID_WEEK_SWAP_EDIT');
        const ids=day.exercises.map(e=>e.slotId);
        if(q.order.length!==ids.length||!ids.every(id=>q.order.includes(id))||day.executionGroups?.length)return fail('ORDINARY_ADJACENT_ISOLATION_ORDER_REQUIRED');
        // Only isolation lifts move; every other lift keeps its place.
        if(q.order.some((id,i)=>id!==ids[i]&&!orderEditable(day.exercises.find(e=>e.slotId===id))))return fail('ORDINARY_ADJACENT_ISOLATION_ORDER_REQUIRED');
        list=list.filter(x=>!(x.order&&x.weekId===week.id&&x.dayId===day.dayId));
        if(!same(q.order,ids))list.push({weekId:week.id,dayId:day.dayId,order:[...q.order]});
        diff={kind:'week_edit',action:'order',weekId:week.id,absoluteWeek:week.absoluteWeek,dayId:day.dayId,beforeOrder:ids,afterOrder:[...q.order]};
    }
    const next=structuredClone(source);
    if(list.length)next.weekEdits=list;else delete next.weekEdits;
    if(same(next.weekEdits??[],source.weekEdits??[]))return {status:'operation_unchanged',reason:'WEEK_SWAP_UNCHANGED',proposal:null};
    // Every open day of the week with its edits and swap still fits.
    const edited={...week,sessions:weekSessionsWithEdits(next,week).map(d=>{const sw=weekSwapFor(next,week.id,d.dayId);
        return sw&&weekSwapDayOpen(next,week,d.dayId)?{...d,exercises:d.exercises.map(e=>e.slotId===sw.slotId?weekSwapRow(e,sw.exerciseId,EXERCISES,week,next):e)}:d;})};
    const after=weekWithMainVersions(next,week,edited,EXERCISES).audit;
    if(after?.status!=='pass')return fail('SESSION_SUBSTITUTION_DOSE_OR_TIME_REFUSED',after);
    next.revision++;
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))return fail('INVALID_WEEK_SWAP_RESULT');
    return envelopeReview(workspace,request,source,next,[diff],null,{weekSwapRequest:structuredClone(request),metadataOnly:true});
}
async function reviewProgramName(workspace,request,source){
    if(workspace.activeWorkout||source.weeks.some(w=>w.status==='issued')||request.targetPolicyVersion!==source.policyVersion||
        source.futureBlockIntent||source.legacyContinuousRehearsal&&!source.legacyQueuedRenewal||
        pendingLegacyQueue(workspace,source)&&!source.legacyQueuedRenewal)
        return fail('PROGRAM_NAME_REVIEW_REQUIRES_INACTIVE_PLAN');
    const q=request.programName;
    if(typeof q!=='string'||q!==q.trim()||!q.length||q.length>80||/[\u0000-\u001f\u007f]/.test(q))
        return fail('INVALID_PROGRAM_NAME');
    const prior=source.preferences.name??source.name??source.id;
    if(q===prior)return {status:'operation_unchanged',reason:'PROGRAM_NAME_UNCHANGED',proposal:null};
    // Another program's name can't be reused (Haiden, Dec 30); deleted ones don't count.
    if(nameTaken(q,(workspace.plans??[]).filter(p=>p.id!==source.id&&p.libraryDisposition!=='deleted').map(p=>p.preferences?.name??p.name)))
        return fail('PROGRAM_NAME_TAKEN');
    const next=structuredClone(source);next.revision++;next.preferences={...next.preferences,name:q};
    if(independentMaintenanceScope(source)||source.independentNameHistory){
        const history=source.independentNameHistory??[];
        if(history.length>=104)return fail('INDEPENDENT_NAME_LINEAGE_LIMIT_REACHED');
        next.independentNameHistory=[...structuredClone(history),{resultRevision:next.revision,
            hadName:Object.hasOwn(source.preferences,'name'),previousName:source.preferences.name??null,name:q}];
    }
    if(source.constructionRecipe){
        const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
        const saved=await restoreFutureIntentRecipe(source,catalog);
        if(saved.status!=='saved_construction_ready')return fail('PROGRAM_NAME_RECIPE_REVIEW_REQUIRED',saved.reason);
        next.constructionRecipe.preferencesFingerprint=await fingerprint(next.preferences);
    }
    if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))return fail('INVALID_PROGRAM_NAME_RESULT');
    return envelopeReview(workspace,request,source,next,[{kind:'name',from:prior,to:q}],null,{programNameRequest:structuredClone(request),metadataOnly:true});
}

// Recipe-backed native waves must use the same exact saved constraints
// and registered stock at review AND application. An input fingerprint
// alone cannot authorize widening a day limit or changing the catalog.
// The older separately reviewed legacy 5/3/1 transfer path has no native
// construction recipe and retains its existing canonical contract.
async function exactNativeWaveConstraints(workspace,plan,wave){
    const recipe=plan.constructionRecipe;
    if(recipe===undefined)return true;
    try{
        if(recipe.schemaVersion!==1||recipe.policyVersion!==plan.policyVersion||
            recipe.catalogFingerprint!==await fingerprint(wave?.constraints?.catalog)||
            recipe.preferencesFingerprint!==await fingerprint(plan.preferences)||
            recipe.inputFingerprint!==await fingerprint(recipe.input))return false;
        // The original execution fingerprint is deliberately not refreshed
        // by this append. It cannot authorize generic reconstruction of a
        // newly appended wave; the exact completed rows own this boundary.
        const {native531WaveOptions}=await import('./browser-531-wave-options.mjs');
        const options=native531WaveOptions(workspace,plan,wave.constraints.catalog);
        return options.status==='native_wave_options_ready'&&same(options.constraints,wave.constraints);
    }catch{return false;}
}
// Advanced finite hypertrophy controls may enter a reviewed continuous
// lifecycle only while their original topology and hard dose limits hold.
const hasAdvancedDoseControls=p=>p?.weeklyVolumeRamp==='flat'||p?.maximumAccessorySets!==undefined||Object.keys(p?.directSessionCaps??{}).length>0;
// Phase permission may authorize a reviewed deload/return only when
// the athlete also enables deload and volume. No phase strategy or
// topology/roster changes may be introduced in this restricted scope.
const advancedDosePermissions=c=>validContinuous(c)&&['exercises','split','frequency'].every(k=>c.permissions[k]===false)&&
    (!c.permissions.phase||c.permissions.deload&&c.permissions.volume);
const advancedDoseStrategy=p=>!p.phaseStrategy&&(!p.goal||p.goal==='manual');
const advancedDoseOperations=new Set(['configure_coach_proposal_size','configure_continuous','advance_continuous','rename_program','configure_workout_reviews',
    'configure_calendar','reschedule_calendar','optimize','refresh']);
const advancedDoseActions=new Set(['review_maintain_structure','review_recovery_week','review_volume_reduction','review_productive_restoration','review_evidence_maintenance']);
function advancedDoseWeeksValid(plan,weeks,catalog){
    const prefs=plan.preferences,cap=prefs.maximumAccessorySets,caps=prefs.directSessionCaps??{},byId=new Map(catalog.map(e=>[e.id,e]));
    if(cap!==undefined&&!int(cap,2,8)||Object.values(caps).some(n=>!int(n,1,20)))return false;
    return weeks.every(w=>w.audit?.status==='pass'&&['hypertrophy_accumulation','recovery'].includes(w.phase)&&w.sessions.every(day=>{
        if(day.exercises.some(e=>!byId.has(e.exerciseId)||
            cap!==undefined&&e.prescription?.role?.startsWith('hypertrophy_')&&e.sets>cap))return false;
        return Object.entries(caps).every(([muscle,n])=>day.exercises.reduce((sum,e)=>sum+
            (byId.get(e.exerciseId)?.muscles?.[muscle]?.credit===1?e.sets:0),0)<=n);
    }));
}
// Restart an explicitly chosen original round of a native continuous
// maintenance program. The historical recipe is not stale/corrupt merely
// because an exact reviewed renewal has been appended. Do not rehash the
// source, replay its coaching consent into the copy, or silently change
// the scope of the ordinary restart/duplicate commands.
// Separate opt-in copy authority: a pending future intent belongs to
// the original program, not to the new round. Independently re-derive
// the draft and replay the historical maintenance without it in a
// read-only projection; bind the final approval to the real workspace.
async function reviewOriginalRoundKeepingDraft(workspace,request,source){
    const refuse=detail=>fail('EXACT_DRAFT_PRESERVING_RESTART_REQUIRED',detail);
    const draft=source?.futureBlockIntent;
    if(request.restartScope!=='original_round_keep_draft'||!validFutureBlockIntent(draft)||
        workspace.activeWorkout||draft.sourceRecipeFingerprint!==await fingerprint(source.constructionRecipe??null)||
        draft.sourcePreferencesFingerprint!==await fingerprint(source.preferences))
        return refuse('EXACT_PENDING_FUTURE_INTENT_REQUIRED');
    const allowed=['operation','sourcePlanId','expectedWorkspaceRevision','expectedPlanRevision','targetPolicyVersion',
        'newPlanId','calendar','restartScope'];
    if(Object.keys(request).some(k=>!allowed.includes(k)))return refuse('EXACT_RESTART_REQUEST_REQUIRED');
    const original=structuredClone(source);
    delete original.futureBlockIntent;
    const projected={...workspace,plans:workspace.plans.map(p=>p.id===source.id?original:p)};
    const rederived=await reviewFutureIntentDraft(projected,{operation:'configure_future_intent',
        sourcePlanId:source.id,expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:source.revision,
        targetPolicyVersion:source.policyVersion,futureIntent:{action:'save_draft',...structuredClone(draft.proposed)}},original);
    if(rederived.status!=='operation_review'||!same(rederived.proposal.plan.futureBlockIntent,draft))
        return refuse('PENDING_FUTURE_INTENT_REPLAY_MISMATCH');
    const copy=await reviewOriginalRoundRestart(projected,{...request,restartScope:'original_round'},original);
    if(copy.status!=='operation_review')return refuse(copy.detail??copy.reason);
    if(copy.proposal.plan.futureBlockIntent!==undefined)
        return refuse('PENDING_FUTURE_INTENT_MUST_NOT_TRANSFER');
    return envelopeReview(workspace,request,source,copy.proposal.plan,copy.proposal.diff,null,{
        ...copy.proposal.transition,constructionRequest:structuredClone(request),restartScope:'original_round_keep_draft',
        pendingFutureIntent:{disposition:'kept_on_source',copied:false,sourcePlanId:source.id,
            fingerprint:await fingerprint(draft),before:structuredClone(draft.before),proposed:structuredClone(draft.proposed)},
        mayAutoApply:false});
}

// Restart the original independently authored guided round, not the
// reduced recovery or latest continuation. Every appended decision is
// replayed against its own exact, read-only historical evidence prefix.
// A copy receives no old completion, coaching decision or load authority.
async function reviewIndependentOriginalRoundRestart(workspace,request,source){
    const refuse=detail=>fail('EXACT_INDEPENDENT_ORIGINAL_ROUND_RESTART_REQUIRED',detail);
    if(!independentMaintenanceScope(source)||workspace.activeWorkout||!source.calendar||
        source.calendar.mode!=='flexible'||source.calendar.entries.some(e=>e.recoveredSkips?.length)||
        source.legacyContinuousRehearsal||source.legacyPercentageMigration||source.legacyQueuedRenewal||
        source.trainingMaxBases?.length||source.percentageRecalibrations?.length||
        request.targetPolicyVersion!==source.policyVersion||request.restartScope!=='original_round'||
        !request.calendar||!key(request.newPlanId)||workspace.plans.some(p=>p.id===request.newPlanId)||
        Object.keys(request).some(k=>!['operation','sourcePlanId','expectedWorkspaceRevision','expectedPlanRevision',
            'targetPolicyVersion','newPlanId','calendar','restartScope'].includes(k)))
        return refuse('UNSUPPORTED_OR_STALE_INDEPENDENT_RESTART_SCOPE');
    const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
    const saved=await restoreSavedConstruction(source,catalog);
    if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='explicit')
        return refuse('EXACT_INDEPENDENT_ORIGINAL_RECIPE_REQUIRED');
    const keys=saved.construction.input.phases.flatMap(p=>Array.from({length:p.weeks},(_,i)=>[p.id,p.phase,i+1]));
    const count=keys.length,prefix=source.weeks.slice(0,count),renewals=source.weeks.slice(count);
    if(count<2||prefix.length!==count||prefix.some((w,i)=>w.status!=='completed'||
        !same([w.blockId,w.phase,w.weekInBlock],keys[i])||w.coachMaintenanceDecision||w.coachRecoveryDecision||w.coachPhaseDecision)||
        !renewals.length||renewals.length>16||source.weeks.some(w=>w.status==='issued')||
        renewals.some((w,i)=>w.status==='completed'&&source.weeks.slice(0,count+i).some(p=>p.status!=='completed')))
        return refuse('EXACT_BOUNDED_INDEPENDENT_RENEWAL_HISTORY_REQUIRED');
    const completed=source.weeks.filter(w=>w.status==='completed');
    const evidenceProblem=await exactOrdinaryMaintenanceEvidence(workspace,source,completed);
    if(evidenceProblem)return refuse(evidenceProblem);
    let priorRevision=0,priorAsOf=0,maintenanceRecoveryCount=0,phaseCount=0;
    for(let i=count;i<source.weeks.length;){
        const week=source.weeks[i],phase=week.coachPhaseDecision,
            d=week.coachMaintenanceDecision??week.coachRecoveryDecision??phase;
        if(!d||week.weekInBlock!==1||source.weeks.slice(0,i).some(w=>w.status!=='completed')||
            [week.coachMaintenanceDecision,week.coachRecoveryDecision,phase].filter(Boolean).length!==1)
            return refuse('EXACT_INDEPENDENT_RESTART_DECISION_REQUIRED');
        let round=[week];
        if(phase){
            round=source.weeks.slice(i).filter(w=>w.blockId===week.blockId);
            if(round.length<2||round.length>12||round.some((w,j)=>
                source.weeks[i+j]!==w||w.weekInBlock!==j+1||w.phase!==phase.nextPhase||
                w.coachMaintenanceDecision||w.coachRecoveryDecision||j>0&&w.coachPhaseDecision))
                return refuse('EXACT_INDEPENDENT_RESTART_PHASE_ROUND_REQUIRED');
            phaseCount++;
        }else maintenanceRecoveryCount++;
        if(!phase&&source.weeks.slice(i+1).some(w=>w.blockId===week.blockId))
            return refuse('EXACT_INDEPENDENT_RESTART_DECISION_REQUIRED');
        const revision=week.coachMaintenanceDecision?.sourcePlanRevision??d.nativeReplay?.sourcePlanRevision;
        if(!int(revision,priorRevision+1,source.revision-1)||!int(d.asOf,priorAsOf+1,Number.MAX_SAFE_INTEGER))
            return refuse('EXACT_INDEPENDENT_RESTART_DECISION_REQUIRED');
        priorRevision=revision;priorAsOf=d.asOf;
        const earlier=source.weeks.slice(0,i),ids=new Set(earlier.map(w=>w.id));
        const boundary=independentHistoricalBoundary(source,revision,earlier);
        if(!boundary)return refuse('EXACT_INDEPENDENT_NAME_LINEAGE_REQUIRED');
        boundary.calendar.entries=boundary.calendar.entries.filter(e=>ids.has(e.weekId));
        boundary.constructionRecipe=await captureConstructionRecipe(boundary,saved.construction);
        const projected={...structuredClone(boundary),revision:revision+1,
            weeks:[...structuredClone(earlier),...round.map(w=>({...structuredClone(w),status:'planned'}))]};
        const calendar=extendCalendar(boundary,projected);
        if(calendar.status!=='calendar_ready')return refuse('EXACT_INDEPENDENT_RESTART_CALENDAR_REQUIRED');
        projected.calendar=calendar.calendar;
        projected.constructionRecipe=await captureConstructionRecipe(projected,saved.construction);
        const historical={...workspace,plans:workspace.plans.map(p=>p.id===source.id?projected:p),
            finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.issuance?.planId!==source.id||ids.has(w.issuance.weekId)),
            coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.planId!==source.id||ids.has(r.weekId))};
        const replay=await reviewRenewedPersonalReconstruction(historical,{operation:'optimize',sourcePlanId:source.id,
            expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:projected.revision,targetPolicyVersion:source.policyVersion,
            construction:saved.construction,recordConstructionRecipe:true,scopeWeekIds:round.map(w=>w.id)},projected,
            {status:'saved_construction_ready',construction:saved.construction});
        if(replay.status!=='operation_unchanged'||replay.evidence?.exactDecisionReplayed!==true)
            return refuse({weekId:week.id,reason:replay.reason,detail:replay.detail??null});
        i+=round.length;
    }
    // Reconstruct through the ordinary independent create path, including
    // current live definition, registered gym, fatigue and exact audit.
    const created=await reviewPlanOperation(workspace,{operation:'create_continuous',
        expectedWorkspaceRevision:workspace.revision,targetPolicyVersion:source.policyVersion,newPlanId:request.newPlanId,
        preferences:structuredClone(source.preferences),configuration:structuredClone(source.continuous),
        construction:saved.construction,recordConstructionRecipe:true,calendar:structuredClone(request.calendar)});
    const plan=created.proposal?.plan;
    if(created.status!=='operation_review'||!plan||plan.weeks.length!==count||
        !same(plan.customCatalogSnapshots,source.customCatalogSnapshots)||!same(plan.continuous,source.continuous)||
        plan.weeks.some((w,i)=>w.status!=='planned'||!same(executable(w),executable(prefix[i]))||
            !same(w.audit,prefix[i].audit)||!same(w.protectedSlotIds,prefix[i].protectedSlotIds)||
            !same(w.exerciseSwapSelections??[],prefix[i].exerciseSwapSelections??[])||
            w.coachRecoveryDecision||w.coachMaintenanceDecision||w.coachPhaseDecision)||
        plan.calendar.entries.some(e=>e.status!=='planned'||e.workoutId!==undefined))
        return refuse({reason:'EXACT_INDEPENDENT_ORIGINAL_COPY_REQUIRED',detail:created.reason??null});
    if((await restoreSavedConstruction(plan,catalog)).status!=='saved_construction_ready')
        return refuse('EXACT_INDEPENDENT_NEW_COPY_RECIPE_REQUIRED');
    return envelopeReview(workspace,request,source,plan,created.proposal.diff,null,{
        constructionRequest:structuredClone(request),restartScope:'original_round',originalWeekIds:prefix.map(w=>w.id),
        originalRoundWeeks:count,sourceActiveWeeks:source.weeks.length,excludedRenewalWeekIds:renewals.map(w=>w.id),
        sourceHistoryPreserved:true,independentRecoveryMaintenanceDecisionsReplayed:maintenanceRecoveryCount,
        ...(phaseCount?{independentPhaseDecisionsReplayed:phaseCount}:{}),
        sourceRecipeFingerprint:await fingerprint(source.constructionRecipe),mayAutoApply:false});
}

async function reviewOriginalRoundRestart(workspace,request,source){
    if(independentMaintenanceScope(source))return reviewIndependentOriginalRoundRestart(workspace,request,source);
    const refuse=detail=>fail('EXACT_ORIGINAL_ROUND_RESTART_REQUIRED',detail);
    if(!source?.continuous||!source.calendar||workspace.activeWorkout||source.archivedBlocks?.length||
        source.customCatalogSnapshots||source.legacyContinuousRehearsal||source.legacyPercentageMigration||
        source.legacyQueuedRenewal||source.futureBlockIntent||source.peakEvent||source.trainingMaxBases?.length||
        source.percentageRecalibrations?.length||hasAdvancedDoseControls(source.preferences)||
        source.weeks.some(w=>w.coachRecoveryDecision||w.futureIntentDecision||w.renewedTopologyDecision||
            w.volumeExperiment||w.volumeExperimentResolution)||
        request.targetPolicyVersion!==source.policyVersion||
        request.restartScope!=='original_round'||request.construction!==undefined||
        request.calendar===undefined||!key(request.newPlanId)||workspace.plans.some(p=>p.id===request.newPlanId))
        return refuse('UNSUPPORTED_OR_STALE_RESTART_SCOPE');
    const allowed=['operation','sourcePlanId','expectedWorkspaceRevision','expectedPlanRevision','targetPolicyVersion',
        'newPlanId','calendar','restartScope'];
    if(Object.keys(request).some(k=>!allowed.includes(k)))return refuse('EXACT_RESTART_REQUEST_REQUIRED');
    const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
    const saved=await restoreFutureIntentRecipe(source,catalog);
    if(saved.status!=='saved_construction_ready'||saved.futureOnly!==true)
        return refuse('HISTORICAL_ORIGINAL_RECIPE_REQUIRED');
    const keys=saved.construction.input.phases.flatMap(p=>Array.from({length:p.weeks},(_,i)=>[p.id,p.phase,i+1]));
    const count=keys.length,prefix=source.weeks.slice(0,count),last=source.weeks.at(-1),
        renewals=source.weeks.slice(count),completed=source.weeks.filter(w=>w.status==='completed');
    // Original-round identity is independent of appended rounds. A single
    // still-unissued native same-hypertrophy phase renewal (not ordinary
    // one-week maintenance) must replay its separate phase decision.
    const phaseDecision=renewals[0]?.coachPhaseDecision;
    const phaseRenewal=!!phaseDecision&&!!phaseDecision.nativeReplay&&
        saved.construction.kind==='automatic'&&source.preferences.goal==='hypertrophy'&&
        phaseDecision.fromPhase==='hypertrophy_accumulation'&&phaseDecision.nextPhase==='hypertrophy_accumulation'&&
        prefix.every(w=>w.phase==='hypertrophy_accumulation')&&
        renewals.length===source.preferences.phaseStrategy?.weeksByPhase?.hypertrophy_accumulation&&
        renewals.length>=2&&renewals.length<=12&&
        renewals.every((w,i)=>w.status==='planned'&&w.phase===phaseDecision.nextPhase&&
            w.blockId===renewals[0].blockId&&w.weekInBlock===i+1&&
            (i===0||w.coachPhaseDecision===undefined)&&w.coachMaintenanceDecision===undefined)&&
        source.calendar.mode==='flexible'&&!source.calendar.entries.some(e=>e.recoveredSkips?.length);
    if(!count||!renewals.length||prefix.some((w,i)=>w.status!=='completed'||
        !same([w.blockId,w.phase,w.weekInBlock],keys[i])||w.coachMaintenanceDecision!==undefined||w.coachPhaseDecision!==undefined))
        return refuse('EXACT_ORIGINAL_COMPLETED_BOUNDARY_REQUIRED');
    if(!phaseRenewal){
        if(source.weeks.some(w=>w.coachPhaseDecision)||source.weeks.slice(0,-1).some(w=>w.status!=='completed')||
            !['planned','completed'].includes(last.status)||
            renewals.some((w,i)=>w.coachMaintenanceDecision?.action!=='review_maintain_structure'||
                (i>0&&(w.coachMaintenanceDecision.sourcePlanRevision<=renewals[i-1].coachMaintenanceDecision.sourcePlanRevision||
                    w.coachMaintenanceDecision.asOf<=renewals[i-1].coachMaintenanceDecision.asOf))))
            return refuse('EXACT_ORDINARY_MAINTENANCE_BOUNDARY_REQUIRED');
        if((renewals.length>1||last.status==='completed')&&(renewals.length>8||source.calendar.mode!=='flexible'||
            source.calendar.entries.some(e=>e.recoveredSkips?.length)))
            return refuse('CHAINED_RESTART_REQUIRES_BOUNDED_FLEXIBLE_HISTORY');
    }
    const evidenceProblem=await exactOrdinaryMaintenanceEvidence(workspace,source,completed);
    if(evidenceProblem)return refuse(evidenceProblem);
    if(phaseRenewal){
        const replay=await reviewNativePhaseReconstruction(workspace,{operation:'optimize',sourcePlanId:source.id,
            expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,
            scopeWeekIds:renewals.map(w=>w.id)},source,catalog);
        if(replay.status!=='operation_unchanged'||replay.evidence?.phaseDecisionReplayed!==true)
            return refuse(replay.detail??replay.reason);
    }else for(let i=count;i<source.weeks.length;i++){
        const week=source.weeks[i],decision=week.coachMaintenanceDecision;
        let evidenceWorkspace=workspace,reviewPlan=source;
        if(week.status==='completed'){
            // This is a read-only historical replay projection, not a
            // rollback of completed work. Actual completions and receipts
            // were verified above. Rebuild the exact pre-issuance flexible
            // calendar from its completed predecessor, then independently
            // replay the native decision against only its prior evidence.
            const earlier=source.weeks.slice(0,i),ids=new Set(earlier.map(w=>w.id));
            const boundary={...structuredClone(source),revision:decision.sourcePlanRevision,
                weeks:structuredClone(earlier)};
            boundary.calendar.entries=boundary.calendar.entries.filter(e=>ids.has(e.weekId));
            reviewPlan={...structuredClone(boundary),revision:decision.sourcePlanRevision+1,
                weeks:[...structuredClone(earlier),{...structuredClone(week),status:'planned'}]};
            const calendar=extendCalendar(boundary,reviewPlan);
            if(calendar.status!=='calendar_ready')return refuse('EXACT_HISTORICAL_MAINTENANCE_CALENDAR_REQUIRED');
            reviewPlan.calendar=calendar.calendar;
            evidenceWorkspace={...workspace,plans:workspace.plans.map(p=>p.id===source.id?reviewPlan:p),
                finishedWorkouts:(workspace.finishedWorkouts??[]).filter(w=>w.issuance?.planId!==source.id||ids.has(w.issuance.weekId)),
                coachingReceipts:(workspace.coachingReceipts??[]).filter(r=>r.planId!==source.id||ids.has(r.weekId))};
        }
        const replay=await reviewRenewedOrdinaryReconstruction(evidenceWorkspace,{operation:'optimize',sourcePlanId:source.id,
            expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:reviewPlan.revision,targetPolicyVersion:source.policyVersion,
            scopeWeekIds:[week.id]},catalog);
        if(replay.status!=='operation_unchanged'||replay.evidence?.maintenanceDecisionReplayed!==true)
            return refuse(replay.detail??replay.reason);
    }
    const original={...structuredClone(source),weeks:structuredClone(prefix)};
    const ids=new Set(prefix.map(w=>w.id));
    original.calendar.entries=original.calendar.entries.filter(e=>ids.has(e.weekId));
    // Restore the original unmodified hash on its original exact scope.
    // The real workspace and source plan are never modified by this probe.
    const originalSaved=await restoreSavedConstruction(original,catalog);
    if(originalSaved.status!=='saved_construction_ready')return refuse('EXACT_ORIGINAL_RECIPE_REQUIRED');
    const projected={...workspace,plans:workspace.plans.map(p=>p.id===source.id?original:p)};
    const copy=await reviewPlanOperation(projected,{operation:'restart',sourcePlanId:source.id,
        expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,
        newPlanId:request.newPlanId,calendar:structuredClone(request.calendar),construction:originalSaved.construction,
        recordConstructionRecipe:true});
    if(copy.status!=='operation_review'||copy.proposal.plan.weeks.length!==count||
        copy.proposal.plan.weeks.some(w=>w.status!=='planned')||
        copy.proposal.plan.continuous?.minorAutoEnabled!==undefined)
        return refuse(copy.reason??'ORIGINAL_ROUND_COPY_UNRESOLVED');
    const plan=copy.proposal.plan;
    if(phaseRenewal&&plan.weeks.some((w,i)=>!same(executable(w),executable(prefix[i]))||!same(w.audit,prefix[i].audit)))
        return refuse('EXACT_ORIGINAL_PHASE_COPY_REQUIRED');
    // Older/explicit plans may have only a fallback display name. Preserve
    // that label as metadata, never change the saved recipe preferences.
    if(!plan.preferences.name){const name=source.name??source.id;if(typeof name==='string'&&name.trim())plan.name=name;}
    if((await restoreSavedConstruction(plan,catalog)).status!=='saved_construction_ready')
        return refuse('NEW_COPY_RECIPE_REQUIRED');
    return envelopeReview(workspace,request,source,plan,copy.proposal.diff,null,{
        constructionRequest:structuredClone(request),restartScope:'original_round',
        originalWeekIds:prefix.map(w=>w.id),originalRoundWeeks:count,sourceActiveWeeks:source.weeks.length,
        excludedRenewalWeekIds:renewals.map(w=>w.id),sourceHistoryPreserved:true,
        ...(phaseRenewal?{phaseDecisionReplayed:true,renewalDecisionKind:'same_hypertrophy_phase'}:{
            maintenanceDecisionReplayed:true,...(renewals.length>1?{maintenanceDecisionsReplayed:renewals.length}:{})}),
        ...(last.status==='completed'?{sourceBoundary:'completed',completedSourceWeeks:completed.length}:{}),
        sourceRecipeFingerprint:await fingerprint(source.constructionRecipe),mayAutoApply:false});
}

// Opt-in targeted growth review. Ordinary Optimize/Refresh remains unchanged.
// This is a result constraint on an existing reviewed construction, not a
// second solver or authority to override the athlete's saved preferences.
// Derive only from an exact saved explicit recipe. The first supported
// scope is whole productive blocks with a uniform added dose. No new
// visits, preference changes, increased visit maxima or relaxed bounds.
// The ordinary construction and direct-lat audit remain the final authority.
async function deriveDirectLatConstruction(source,request){
    const targets=request.reviewedDirectLatTargets;
    if(!source||source.continuous||source.archivedBlocks?.length||source.customCatalogSnapshots||
        request.recordConstructionRecipe!==true||request.targetPolicyVersion!==source.policyVersion||
        !Array.isArray(targets)||!targets.length||targets.length>104||
        targets.some(t=>!t||Object.keys(t).sort().join(',')!=='targetSets,weekId'||!key(t.weekId)||!int(t.targetSets,1,600))||
        new Set(targets.map(t=>t.weekId)).size!==targets.length||
        !same([...targets.map(t=>t.weekId)].sort(order),[...request.scopeWeekIds].sort(order)))
        return fail('EXACT_DIRECT_LAT_TARGET_SCOPE_REQUIRED');
    const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
    const saved=await restoreSavedConstruction(source,catalog);
    if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='explicit'||!same(saved.construction.input.catalog,catalog))
        return fail('DIRECT_LAT_EXPLICIT_RECIPE_REQUIRED');
    const construction=saved.construction,byWeek=new Map(targets.map(t=>[t.weekId,t.targetSets]));
    const definitions=new Map(catalog.map(e=>[e.id,e])),consumed=new Set();
    for(const phase of construction.input.phases){
        const weeks=source.weeks.filter(w=>w.blockId===phase.id);
        if(!weeks.some(w=>byWeek.has(w.id)))continue;
        if(phase.phase!=='hypertrophy_accumulation'||weeks.length!==phase.weeks||
            weeks.some(w=>w.status!=='planned'||!byWeek.has(w.id)))
            return fail('DIRECT_LAT_WHOLE_PRODUCTIVE_BLOCK_REQUIRED',phase.id);
        const deltas=weeks.map(w=>byWeek.get(w.id)*1000-(w.audit?.ledgers?.find(t=>t.id==='direct.lats')?.actual??NaN));
        if(deltas.some(d=>!Number.isSafeInteger(d)||d<0||d%1000!==0||d!==deltas[0]))
            return fail('DIRECT_LAT_UNIFORM_GROWTH_REQUIRED',phase.id);
        const added=deltas[0]/1000;
        for(const w of weeks)consumed.add(w.id);
        if(!added)continue;
        const candidates=phase.visits.filter(v=>{
            if(!['hypertrophy_compound','hypertrophy_isolation'].includes(v.role)||
                catalogDirectCredit(definitions.get(v.exerciseId),'lats')!==1000)return false;
            const rows=weeks.map(w=>bySlot(w)?.get(v.id));
            const first=rows[0]?.exercise;
            return !!first&&rows.every((r,i)=>r?.dayId===v.dayId&&r.exercise.exerciseId===v.exerciseId&&
                r.exercise.sets===first.sets&&!protectedSlots(weeks[i])?.includes(v.id)&&
                !r.exercise.prescription.advancedTechnique&&!r.exercise.reviewedPrescription&&!r.exercise.prescription.restAdjustment)&&
                int(first.sets+added,1,v.maximumSets)&&v.requiredSets===first.sets;
        }).sort((a,b)=>order(a.id,b.id));
        const choice=candidates[0];
        if(!choice)return fail('DIRECT_LAT_EXISTING_VISIT_CAPACITY_REQUIRED',{blockId:phase.id,addedSets:added});
        // Raise required work only. Keep the authored minimum and maximum;
        // all other recipe fields remain byte-equivalent.
        choice.requiredSets+=added;
    }
    if(consumed.size!==targets.length)return fail('EXACT_DIRECT_LAT_TARGET_SCOPE_REQUIRED');
    if(request.construction!==undefined&&!same(request.construction,construction))
        return fail('DIRECT_LAT_DERIVED_CONSTRUCTION_CHANGED');
    return {status:'direct_lat_construction_ready',construction};
}

async function reviewDirectLatTargets(source,next,request,catalog){
    const targets=request.reviewedDirectLatTargets;
    if(!['optimize','refresh'].includes(request.operation)||!source||source.continuous||
        source.archivedBlocks?.length||source.customCatalogSnapshots||
        request.targetPolicyVersion!==source.policyVersion||request.recordConstructionRecipe!==true||
        !Array.isArray(targets)||!targets.length||targets.length>104||
        targets.some(t=>!t||Object.keys(t).sort().join(',')!=='targetSets,weekId'||
            !key(t.weekId)||!int(t.targetSets,1,600))||
        new Set(targets.map(t=>t.weekId)).size!==targets.length||
        !same([...targets.map(t=>t.weekId)].sort(order),[...request.scopeWeekIds].sort(order)))
        return fail('EXACT_DIRECT_LAT_TARGET_SCOPE_REQUIRED');
    const {EXERCISES:canonicalCatalog}=await import('../modules/next-engine/exercise-db.js');
    if(!same(catalog,canonicalCatalog))return fail('DIRECT_LAT_CANONICAL_CATALOG_REQUIRED');
    const definitions=new Map(catalog.map(e=>[e.id,e])),byWeek=new Map(targets.map(t=>[t.weekId,t.targetSets]));
    const evidence=[];
    for(const [i,old] of source.weeks.entries()){
        const w=next.weeks[i],target=byWeek.get(old.id);
        if(!w||w.id!==old.id)return fail('DIRECT_LAT_ROSTER_CHANGED',old.id);
        if(target===undefined){
            if(!same(old,w))return fail('DIRECT_LAT_NON_TARGET_WEEK_CHANGED',old.id);
            continue;
        }
        if(old.status!=='planned'||old.phase!=='hypertrophy_accumulation'||w.phase!==old.phase||
            !same(old.constructionLimits,w.constructionLimits)||old.audit?.status!=='pass'||w.audit?.status!=='pass')
            return fail('DIRECT_LAT_PRODUCTIVE_CONSTRAINTS_REQUIRED',old.id);
        const prior=old.audit.ledgers.find(t=>t.id==='direct.lats'),after=w.audit.ledgers.find(t=>t.id==='direct.lats');
        if(!prior||!after||target*1000<prior.actual||target*1000!==after.actual)
            return fail('DIRECT_LAT_TARGET_NOT_MET',{weekId:old.id,before:prior?.actual??null,after:after?.actual??null,targetSets:target});
        const oldRows=bySlot(old),newRows=bySlot(w),protectedIds=protectedSlots(old);
        if(!oldRows||!newRows||!protectedIds||oldRows.size!==newRows.size||
            !same(old.sessions.map(s=>[s.dayId,s.exercises.map(e=>e.slotId),s.executionGroups??[]]),
                w.sessions.map(s=>[s.dayId,s.exercises.map(e=>e.slotId),s.executionGroups??[]])))
            return fail('DIRECT_LAT_ROSTER_CHANGED',old.id);
        const changes=[];
        for(const [id,a] of oldRows){
            const b=newRows.get(id);
            if(!b||a.dayId!==b.dayId)return fail('DIRECT_LAT_ROSTER_CHANGED',id);
            if(same(a,b))continue;
            const e=a.exercise,n=b.exercise,def=definitions.get(e.exerciseId);
            if(protectedIds.includes(id)||!['hypertrophy_compound','hypertrophy_isolation'].includes(e.prescription.role)||
                e.prescription.advancedTechnique||e.reviewedPrescription||e.prescription.restAdjustment||
                catalogDirectCredit(def,'lats')!==1000||n.sets<=e.sets||
                !same({...e,sets:n.sets},n))
                return fail('DIRECT_LAT_UNRELATED_OR_PROTECTED_CHANGE',{weekId:old.id,slotId:id});
            changes.push({dayId:a.dayId,slotId:id,exerciseId:e.exerciseId,before:e.sets,after:n.sets});
        }
        if(changes.reduce((n,x)=>n+x.after-x.before,0)*1000!==after.actual-prior.actual)
            return fail('DIRECT_LAT_EXACT_GROWTH_REQUIRED',old.id);
        // Independently re-audit the candidate against the ORIGINAL ledger
        // targets, equipment, day budgets, fatigue and muscle windows.
        const originalLimitsAudit=auditFixedSwapWeek({...w,audit:old.audit},catalog);
        if(originalLimitsAudit?.status!=='pass'||originalLimitsAudit.workingSets!==w.audit.workingSets||
            originalLimitsAudit.ledgers.some(t=>t.actual!==w.audit.ledgers.find(x=>x.id===t.id)?.actual))
            return fail('DIRECT_LAT_ORIGINAL_LIMITS_EXCEEDED',old.id);
        if(old.audit.ledgers.length!==w.audit.ledgers.length||old.audit.ledgers.some(t=>{
            const n=w.audit.ledgers.find(x=>x.id===t.id);
            return !n||n.max!==t.max||n.min<t.min||n.actual<t.actual;
        }))return fail('DIRECT_LAT_LEDGER_CONSTRAINT_CHANGED',old.id);
        evidence.push({weekId:old.id,beforeSets:prior.actual/1000,afterSets:after.actual/1000,targetSets:target,
            beforeWorkingSets:old.audit.workingSets,afterWorkingSets:w.audit.workingSets,
            beforeDaySeconds:old.audit.days.map(d=>({dayId:d.dayId,seconds:d.seconds})),
            afterDaySeconds:w.audit.days.map(d=>({dayId:d.dayId,seconds:d.seconds})),changes});
    }
    if(evidence.length!==targets.length)return fail('EXACT_DIRECT_LAT_TARGET_SCOPE_REQUIRED');
    return {status:'direct_lat_targets_reviewed',weeks:evidence,originalLimitsAudited:true,
        unrelatedRosterPreserved:true,mayAutoApply:false};
}

async function reviewPlanOperationOnce(workspace,request,{futureSequentialEligibility}={}){
    try{
        if(!validateWorkspace(workspace)||!request||!operations.has(request.operation)||
            request.expectedWorkspaceRevision!==workspace.revision||
            !key(request.targetPolicyVersion))
            return fail('INVALID_OPERATION_OR_STALE_WORKSPACE');
        const op=request.operation,isEdit=edits.has(op),isCopy=copies.has(op),isUpdate=updates.has(op),existing=isUpdate||isCopy;
        const source=existing?workspace.plans.find(p=>p.id===request.sourcePlanId):null;
        if(existing&&(!source||source.revision!==request.expectedPlanRevision))
            return fail('STALE_OR_MISSING_SOURCE');
        if(request.reviewedDirectLatTargets!==undefined&&(!['optimize','refresh'].includes(op)||workspace.activeWorkout||
            !Array.isArray(request.scopeWeekIds)||!request.scopeWeekIds.length))return fail('EXACT_DIRECT_LAT_TARGET_SCOPE_REQUIRED');
        if(request.deriveDirectLatCandidate!==undefined){
            if(request.deriveDirectLatCandidate!==true||request.reviewedDirectLatTargets===undefined)
                return fail('EXACT_DIRECT_LAT_TARGET_SCOPE_REQUIRED');
            const derived=await deriveDirectLatConstruction(source,request);
            if(derived.status!=='direct_lat_construction_ready')return derived;
            request={...request,construction:derived.construction};
        }
        if(op==='manage_library_disposition')return reviewLibraryDisposition(workspace,request,source);
        if(source?.libraryDisposition!==undefined)return fail('PROGRAM_NOT_IN_ACTIVE_LIBRARY');
        if(op==='append_block')return reviewAppendBlock(workspace,request,source);
        if(op==='edit_plan_lifts')return reviewPlanLiftsOperation(workspace,request,source);
        if(op==='edit_own_lifts')return reviewOwnLiftsOperation(workspace,request,source);
        if(op==='edit_week_swaps')return reviewWeekSwapsOperation(workspace,request,source);
        if(op==='edit_program_batch')return reviewProgramBatch(workspace,request,source);
        if(op==='edit_program_scheme')return reviewProgramScheme(workspace,request,source);
        if(op==='reset_program_prescription')return reviewProgramPrescriptionReset(workspace,request,source);
        if(op==='edit_program_topology')return reviewProgramTopologyEdit(workspace,request,source);
        const recordedTopology=source?.constructionRecipe?.input?.reviewedTopologyEdits;
        if(recordedTopology!==undefined||request.construction?.input?.reviewedTopologyEdits!==undefined){
            if(request.construction!==undefined){
                const saved=recordedTopology!==undefined&&await restoreSavedConstruction(source,request.construction.input?.catalog);
                if(!['optimize','refresh','restart','duplicate'].includes(op)||workspace.activeWorkout||
                    source?.continuous||source?.archivedBlocks?.length||source?.customCatalogSnapshots||source?.futureBlockIntent||
                    source?.weeks.some(w=>w.status==='issued')||request.targetPolicyVersion!==source?.policyVersion||
                    request.recordConstructionRecipe!==true||saved?.status!=='saved_construction_ready'||
                    !same(saved.construction,request.construction))
                    return fail('EXACT_REVIEWED_AUTOMATIC_TOPOLOGY_RECONSTRUCTION_REQUIRED');
                // Do not certify a no-op/copy using a rehashed recipe if
                // its stored constraints or roster evidence have changed.
                await topologyAhead(saved.construction.input);
                const baseline=rebuildReviewedAutomaticTopology(saved.construction.input);
                const exact=baseline.status==='cycle_constructed_for_review'&&baseline.proposal.weeks.length===source.weeks.length&&
                    source.weeks.every((w,i)=>sameAutomaticTopologyWeek(w,baseline.proposal.weeks[i]));
                if(!exact&&(isCopy||!await exactAutomaticEffortReplay(source,saved.construction)))
                    return fail('EXACT_AUTOMATIC_TOPOLOGY_SOURCE_RECONSTRUCTION_REQUIRED');
            }else if(!['rename_program','configure_calendar','reschedule_calendar','configure_workout_reviews','edit_program_prescription'].includes(op))
                return fail('REVIEWED_AUTOMATIC_TOPOLOGY_COMPOSITION_REQUIRED');
        }
        // Same-recipe finite Optimize/Refresh can prove an exact authored
        // effort edit without asking a different solver path to allocate it.
        // A changed recipe, other operations or locked scope use existing rules.
        if(['optimize','refresh'].includes(op)&&!workspace.activeWorkout&&
            source?.constructionRecipe?.kind==='automatic'&&request.targetPolicyVersion===source.policyVersion&&
            request.recordConstructionRecipe===true&&
            ['construction,expectedPlanRevision,expectedWorkspaceRevision,operation,recordConstructionRecipe,scopeWeekIds,sourcePlanId,targetPolicyVersion',
             'construction,expectedPlanRevision,expectedWorkspaceRevision,operation,recordConstructionRecipe,retentionMode,scopeWeekIds,sourcePlanId,targetPolicyVersion'].includes(Object.keys(request).sort().join(','))&&
            (request.retentionMode===undefined||request.retentionMode==='constructive')&&
            Array.isArray(request.scopeWeekIds)&&request.scopeWeekIds.length&&
            new Set(request.scopeWeekIds).size===request.scopeWeekIds.length&&
            request.scopeWeekIds.every(id=>source.weeks.some(w=>w.id===id&&w.status==='planned'))&&
            source.weeks.some(w=>w.sessions.some(d=>d.exercises.some(e=>e.reviewedPrescription)))){
            const proof=await exactAutomaticEffortReplay(source,request.construction);
            if(proof)return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,
                evidence:{...proof,operation:op,weekIds:[...request.scopeWeekIds]}};
        }
        if(op==='advance_continuous'&&request.coachAction==='review_next_phase'&&source?.customCatalogSnapshots?.some(s=>s.schemaVersion===3))
            return reviewIndependentPeakExit(workspace,request,source);
        if(request.restartScope!==undefined){
            if(op!=='restart')return fail('INVALID_RESTART_SCOPE');
            if(request.restartScope==='original_round_keep_draft')
                return await reviewOriginalRoundKeepingDraft(workspace,request,source);
            return await reviewOriginalRoundRestart(workspace,request,source);
        }
        if(request.configuration?.minorAutoEnabled!==undefined&&
            !(op==='configure_continuous'&&source?.continuous?.minorAutoEnabled===true&&request.configuration.minorAutoEnabled===true))
            return fail('SEPARATE_COACH_MINOR_AUTO_REVIEW_REQUIRED');
        if(source?.continuous&&hasAdvancedDoseControls(source.preferences)&&
            (!advancedDoseOperations.has(op)||!advancedDosePermissions(source.continuous)||!advancedDoseStrategy(source.preferences)||
                op==='configure_continuous'&&!advancedDosePermissions(request.configuration)||
                op==='advance_continuous'&&(!advancedDoseActions.has(request.coachAction)||request.volumeExperiment!==undefined||
                    request.amplifierSuspension!==undefined||request.amplifierRestoration!==undefined||request.userDirectedChanges?.length)))
            return fail('ADVANCED_DOSE_CONTROL_SCOPE_REQUIRES_REVIEW');
        if(futureSequentialEligibility!==undefined&&(typeof futureSequentialEligibility!=='boolean'||op!=='advance_continuous'||
            request.coachAction!=='review_maintain_structure'||source?.futureBlockIntent?.proposed?.allowSupersets!==futureSequentialEligibility||
            request.construction?.input?.allowSupersets!==futureSequentialEligibility))return fail('EXACT_FUTURE_SEQUENTIAL_ELIGIBILITY_REQUIRED');
        // A finite personal-exercise copy is a new reviewed plan, not
        // a transfer of historical authority. Explicit mapped/independent
        // prescriptions and automatic mapped selections require the exact
        // saved recipe, live definitions and compatible registered gym.
        const automaticPersonalCopy=source?.constructionRecipe?.kind==='automatic'&&
            source.customCatalogSnapshots?.every(s=>s.schemaVersion===1)&&
            source.weeks.every(w=>['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(w.phase)&&
                !w.reviewedPairEdit&&!w.reviewedExerciseOrder&&!w.coachPhaseDecision&&!w.coachRecoveryDecision&&
                // The Builder's own amplifiers (Dec 29) are rebuilt with the
                // plan, and the copy below is compared session for session.
                w.sessions.every(d=>!d.executionGroups?.length&&d.exercises.every(e=>!e.reviewedPrescription&&
                    !e.prescription?.restAdjustment&&(!e.prescription?.advancedTechnique||e.prescription.techniqueContext?.source==='automatic'))));
        const finitePersonalCopy=['restart','duplicate'].includes(op)&&!!source?.customCatalogSnapshots?.length&&
            source.customCatalogSnapshots.every(s=>[1,3].includes(s.schemaVersion))&&!source.continuous&&
            (source.constructionRecipe?.kind==='explicit'||automaticPersonalCopy);
        if(finitePersonalCopy){
            const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
            const saved=await restoreSavedConstruction(source,catalog);
            const available=liveCustomExerciseSnapshots(workspace,{includeIndependent:true});
            if(workspace.activeWorkout||source.archivedBlocks?.length||source.peakEvent||source.weeks.some(w=>w.status==='issued')||
                request.targetPolicyVersion!==source.policyVersion||request.recordConstructionRecipe!==true||!request.calendar||
                saved.status!=='saved_construction_ready'||saved.construction.kind!==source.constructionRecipe.kind||
                automaticPersonalCopy&&request.retentionMode!=='constructive'||
                !same(saved.construction,request.construction)||!available||
                source.customCatalogSnapshots.some(s=>{
                    const current=available.find(x=>x.entry.id===s.entry.id);
                    const binding=reviewGymBinding(workspace,{slotId:'builder:'+s.entry.id,exerciseId:s.entry.id});
                    const gym=workspace.gymRegistry?.gyms.find(g=>g.active&&g.id===binding.binding?.gymId);
                    return !current||!same(current.definition,s.definition)||binding.status!=='gym_binding_ready'||!gym||
                        (s.schemaVersion===3?!independentExerciseFitsGym(s.entry,gym):
                            !same(current.entry,s.entry)||!catalogExerciseEligible(s.entry,new Set(gym.equipment),false,new Set()));
                }))
                return fail('EXACT_INDEPENDENT_COPY_REVIEW_REQUIRED');
        }
        // Independently authored finite isolation rows may use the same
        // reviewed prescription, rest, adjacent order and pairing edits
        // as mapped personal rows. Existing prescription bounds, fixed
        // audit, pair eligibility, recipe and exact application checks
        // still own each mutation; continuous authority stays separate.
        const independentFiniteLayoutEdit=!!source?.customCatalogSnapshots?.some(s=>s.schemaVersion===3)&&
            !source.continuous&&!source.archivedBlocks?.length&&source.constructionRecipe?.kind==='explicit'&&
            ['edit_program_rest','reorder_exercises','edit_exercise_pair','edit_program_prescription'].includes(op);
        const independentMaintenance=independentMaintenanceScope(source);
        if(source?.customCatalogSnapshots?.some(s=>s.schemaVersion===3)&&!finitePersonalCopy&&!independentFiniteLayoutEdit&&
            !(independentMaintenance&&op==='advance_continuous'&&(['review_maintain_structure','review_evidence_maintenance'].includes(request.coachAction)||
                source.continuous.permissions.deload&&['review_recovery_week','review_productive_restoration'].includes(request.coachAction)))&&
            !['optimize','refresh','rename_program','configure_calendar','reschedule_calendar','configure_workout_reviews'].includes(op))
            return fail('EXPLICIT_INDEPENDENT_PLANNED_SCOPE_REQUIRED');
        if(source?.customCatalogSnapshots&&!finitePersonalCopy&&!['optimize','refresh','rename_program','configure_calendar','reschedule_calendar','configure_continuous','configure_coach_proposal_size','advance_continuous','edit_exercise_pair','configure_phase_strategy','configure_workout_reviews','edit_program_rest','reorder_exercises','edit_program_prescription'].includes(op))
            return fail('CUSTOM_PLAN_OPERATION_REVIEW_REQUIRED');
        if(source?.weeks.at(-1)?.renewedTopologyDecision&&['optimize','refresh'].includes(op)){
            const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
            return reviewRenewedOrdinaryReconstruction(workspace,request,catalog);
        }
        if(source?.customCatalogSnapshots&&source.continuous&&['optimize','refresh'].includes(op)){
            const saved=await restoreSavedConstruction(source,request.construction?.input?.catalog);
            const keys=saved.status==='saved_construction_ready'?saved.construction.input.phases.flatMap(p=>Array.from({length:p.weeks},(_,i)=>[p.id,p.phase,i+1])):[];
            const originalRound=keys.length===source.weeks.length&&source.weeks.every((w,i)=>
                same([w.blockId,w.phase,w.weekInBlock],keys[i])&&!w.coachRecoveryDecision&&!w.coachPhaseDecision);
            if(!originalRound)return reviewRenewedPersonalReconstruction(workspace,request,source,saved);
            if(workspace.activeWorkout||source.archivedBlocks?.length||!same(saved.construction,request.construction)||
                request.recordConstructionRecipe!==true)
                return fail('CUSTOM_CONTINUOUS_RECONSTRUCTION_REVIEW_REQUIRED');
        }
        if(source?.customCatalogSnapshots&&op==='edit_exercise_pair'&&
            (!validPlannedCustomRows(source)||!planCustomCatalog(source,request.catalog)||
             source.continuous&&(source.preferences.goal&&!['manual','hypertrophy'].includes(source.preferences.goal)||
                !Array.isArray(request.pairEdit?.weekIds)||source.weeks.some(w=>request.pairEdit.weekIds.includes(w.id)&&w.phase==='recovery'))))
            return fail('EXACT_PERSONAL_PAIR_SCOPE_REQUIRED');
        const customPhaseAction=op==='advance_continuous'&&!!source?.customCatalogSnapshots&&request.coachAction==='review_next_phase'&&
            ['hypertrophy','powerbuilding'].includes(source.preferences.goal)&&request.construction?.kind==='automatic';
        if(customPhaseAction){
            const exit=source.weeks.at(-1),saved=await restoreSavedConstruction(source,request.construction.input.catalog);
            if(saved.status!=='saved_construction_ready'||saved.construction.kind!=='automatic'||
                !(source.preferences.goal==='hypertrophy'?exit.phase==='hypertrophy_accumulation':['hypertrophy_accumulation','strength_accumulation','peak'].includes(exit.phase))||
                source.preferences.goal==='powerbuilding'&&exit.sessions.some(s=>s.executionGroups?.length)&&
                    exit.reviewedPairEdit!==true||
                request.recoveryConstraints!==undefined||request.restorationConstraints!==undefined)
                return fail('PERSONAL_PHASE_EXACT_PRODUCTIVE_REVIEW_REQUIRED');
            // The pure renewal-input derivation owns exact reviewed recipe
            // and source day limits, not caller overrides.
            const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
            const expected=await deriveBrowserRenewalInputs(source,request.construction.input.catalog,request.construction.input.phases?.[0]?.id);
            if(expected.status!=='renewal_inputs_ready'||!same(expected.templates.review_next_phase,request.construction))
                return fail('PERSONAL_PHASE_TEMPLATE_MISMATCH');
        }
        const customRecoveryAction=op==='advance_continuous'&&!!source?.customCatalogSnapshots&&
            (request.coachAction==='review_recovery_week'&&request.recoveryConstraints!==undefined||
             request.coachAction==='review_productive_restoration'&&request.restorationConstraints!==undefined);
        const customStrengthEvidenceBridge=op==='advance_continuous'&&!!source?.customCatalogSnapshots&&
            request.coachAction==='review_evidence_maintenance'&&source.weeks.at(-1)?.phase==='strength_accumulation'&&
            source.weeks.at(-1)?.coachRecoveryDecision?.action==='review_productive_restoration'&&
            request.construction?.kind==='explicit'&&request.construction.input.phases?.length===1&&
            request.construction.input.phases[0].weeks===1;
        if(op==='advance_continuous'&&source?.customCatalogSnapshots&&
            ((!customRecoveryAction&&!customPhaseAction&&(!customStrengthEvidenceBridge&&!(independentMaintenance&&request.coachAction==='review_evidence_maintenance')&&request.coachAction!=='review_maintain_structure'||request.recoveryConstraints!==undefined||
                request.restorationConstraints!==undefined||request.construction?.kind!=='explicit'))||
             request.volumeExperiment!==undefined||request.amplifierSuspension!==undefined||request.amplifierRestoration!==undefined||
             request.userDirectedChanges?.length))
            return fail('CUSTOM_CONTINUOUS_TRANSITION_REVIEW_REQUIRED');
        if(op==='configure_future_intent')return reviewFutureIntentDraft(workspace,request,source);
        if(op==='advance_future_intent')return reviewFutureIntentBoundary(workspace,request,source);
        if(op==='advance_future_topology')return reviewFutureTopologyBoundary(workspace,request,source);
        if(op==='edit_exercise_pair')return reviewExercisePairEdit(workspace,request,source);
        if(op==='reorder_exercises')return reviewExerciseOrder(workspace,request,source);
        if(op==='edit_program_rest')return reviewProgramRest(workspace,request,source);
        if(op==='edit_program_prescription')return reviewProgramPrescription(workspace,request,source);
        if(op==='configure_workout_reviews')return reviewWorkoutReviewPreferences(workspace,request,source);
        if(op==='configure_phase_strategy')return reviewPhaseStrategyChange(workspace,request,source);
        if(op==='rename_program')return reviewProgramName(workspace,request,source);
        if(op==='advance_legacy_queued_round')return reviewLegacyQueuedRoundOperation(workspace,request,source);
        if(op==='swap_exercise'&&request.construction?.kind==='automatic')return reviewAutomaticRecipeSwap(workspace,request,source);
        if(op==='advance_continuous'&&pendingLegacyQueue(workspace,source)&&source.legacyQueuedRenewal===undefined)
            return fail('QUEUED_RENEWAL_BOUNDARY_CONSENT_REQUIRED');
        if((isEdit||isCopy)&&source.archivedBlocks?.length)return fail('ARCHIVED_HISTORY_OPERATION_REVIEW_REQUIRED');
        const id=isUpdate?source.id:request.newPlanId;
        if(!key(id)||(!isUpdate&&workspace.plans.some(p=>p.id===id)))return fail('PLAN_ID_CONFLICT');
        if(op==='restart_archived'){
            const compiled=await compileArchivedRestart(workspace,source,request);
            if(compiled.status!=='archived_restart_ready')return fail(compiled.reason,compiled.detail);
            return envelopeReview(workspace,request,source,compiled.plan,
                compiled.plan.weeks.map(w=>summarize(null,w,compiled.catalog)),null,
                {archivedRestartRequest:structuredClone(request),sourceFingerprint:compiled.sourceFingerprint,
                    representationChanges:compiled.representationChanges});
        }
        if(op==='import_shared_week'||op==='import_shared_cycle'){
            if(workspace.activeWorkout)return fail('ACTIVE_WORKOUT_LOCK');
            const compiled=await (op==='import_shared_cycle'?compileSharedCycleImport(request):compileSharedProgramImport(request));
            if(compiled.status!=='shared_program_compiled'){
                const refusal=fail(compiled.reason,compiled.detail);
                // Keep the complete portable import preflight for the
                // controller/screen; retain the legacy first-id detail.
                return compiled.reason==='SHARED_EXERCISE_UNAVAILABLE'?
                    {...refusal,unavailableExerciseIds:structuredClone(compiled.unavailableExerciseIds),
                        unavailableExercises:structuredClone(compiled.unavailableExercises)}:refusal;
            }
            return envelopeReview(workspace,request,null,compiled.plan,compiled.summary,null,
                {sharedImportRequest:structuredClone(request),sourceFingerprint:compiled.sourceFingerprint});
        }
        if(op==='remove_planned_deload'){
            if(request.targetPolicyVersion!==source.policyVersion)return fail('DELOAD_REMOVAL_CANNOT_UPGRADE_ENGINE');
            if(workspace.activeWorkout)return fail('ACTIVE_WORKOUT_LOCK');
            // A fixed plan can remove an entirely unissued terminal
            // recovery block. Interior recovery affects downstream
            // predecessor audits; continuous/percentage decisions and
            // event-linked taper require a separate reconstruction review.
            if(source.continuous||source.archivedBlocks?.length||source.peakEvent||
                source.legacyPercentageMigration||source.trainingMaxBases?.length||
                source.percentageRecalibrations?.length)
                return fail('DELOAD_REMOVAL_REQUIRES_DEPENDENCY_REVIEW');
            const q=request.deload;
            if(!q||!key(q.blockId)||typeof q.reason!=='string'||!q.reason.trim()||q.reason.length>160)
                return fail('EXPLICIT_DELOAD_REMOVAL_REQUIRED');
            const first=source.weeks.findIndex(w=>w.blockId===q.blockId);
            if(first<=0||source.weeks[first].phase!=='recovery')return fail('TERMINAL_RECOVERY_BLOCK_REQUIRED');
            const end=source.weeks.findIndex((w,i)=>i>first&&w.blockId!==q.blockId);
            if(end!==-1){
                // First safe interior slice: exact native recipe, flexible
                // dates, no protected or recorded work in the affected suffix.
                // Recompile the entire shortened cycle and require byte-exact
                // retained prescriptions; never bypass predecessor audits.
                if(source.calendar&&source.calendar.mode!=='flexible')return fail('INTERIOR_DELOAD_STRICT_SCHEDULE_REVIEW_REQUIRED');
                const affected=source.weeks.slice(first),removed=source.weeks.slice(first,end),ids=new Set(removed.map(w=>w.id));
                const affectedIds=new Set(affected.map(w=>w.id));
                if(affected.some(w=>w.status!=='planned'||protectedSlots(w).length||w.coachRecoveryDecision||w.coachPhaseDecision||
                    w.volumeExperiment||w.volumeExperimentResolution||w.exerciseSwapSelections?.length||w.reviewedPairEdit||w.reviewedExerciseOrder||
                    w.sessions.some(s=>s.exercises.some(e=>manual(e)||e.prescription?.percentageProtocol||e.prescription?.legacyPercentageReference||
                        e.prescription?.legacyAdvancedProgression||e.prescription?.advancedTechnique||e.prescription?.strengthScheme||e.prescription?.straightCurve))))
                    return fail('DELOAD_REMOVAL_PROTECTED_WORK');
                if((workspace.finishedWorkouts??[]).some(w=>w.issuance?.planId===source.id&&affectedIds.has(w.issuance.weekId))||
                    (workspace.coachingReceipts??[]).some(r=>r.planId===source.id&&affectedIds.has(r.weekId))||
                    (workspace.history??[]).some(r=>r.planId===source.id&&affectedIds.has(r.weekId))||
                    source.calendar?.entries.some(e=>affectedIds.has(e.weekId)&&(e.status!=='planned'||e.recoveredSkips?.length)))
                    return fail('DELOAD_REMOVAL_RECORDED_ACTIVITY');
                const saved=await restoreSavedConstruction(source,request.catalog);
                if(saved.status!=='saved_construction_ready')return fail('INTERIOR_DELOAD_VERIFIED_RECIPE_REQUIRED',saved);
                const c=saved.construction,phases=c.input.phases;
                const keys=phases?.flatMap(p=>Array.from({length:p.weeks},(_,i)=>[p.id,p.phase,i+1]));
                if(keys?.length!==source.weeks.length||source.weeks.some((w,i)=>!same([w.blockId,w.phase,w.weekInBlock],keys[i]))||
                    phases.filter(p=>p.id===q.blockId&&p.phase==='recovery'&&p.weeks===removed.length).length!==1)
                    return fail('INTERIOR_DELOAD_EXACT_PHASE_MAPPING_REQUIRED');
                const input={...c.input,phases:phases.filter(p=>p.id!==q.blockId)};
                if(c.kind==='automatic')await planAhead(input);
                const rebuilt=c.kind==='automatic'?planAutomaticCycle(input):planCycle(input);
                const retained=source.weeks.filter(w=>!ids.has(w.id)),generated=rebuilt.proposal?.weeks;
                if(rebuilt.status!=='cycle_constructed_for_review'||generated?.length!==retained.length)
                    return fail('INTERIOR_DELOAD_RECONSTRUCTION_UNRESOLVED',rebuilt);
                for(const [i,w] of retained.entries()){
                    const g=generated[i];
                    if(g.audit?.status!=='pass'||g.prescriptionStatus!=='prescribed_for_review'||
                        !same({...executable(w),absoluteWeek:i+1},executable(g))||
                        !same(w.constructionLimits??null,g.constructionLimits??null))
                        return fail('INTERIOR_DELOAD_PRODUCTIVE_CHANGE_REVIEW_REQUIRED',{weekId:w.id,absoluteWeek:w.absoluteWeek});
                    if(i<first&&!same(w.audit,g.audit))return fail('INTERIOR_DELOAD_PREFIX_AUDIT_CHANGED',w.id);
                }
                const next={...structuredClone(source),revision:source.revision+1,weeks:retained.map((w,i)=>i<first?structuredClone(w):
                    {...structuredClone(w),absoluteWeek:i+1,audit:structuredClone(generated[i].audit)})};
                const newOrdinal=new Map(next.weeks.map(w=>[w.id,w.absoluteWeek]));
                if(next.calendar)next.calendar.entries=next.calendar.entries.filter(e=>!ids.has(e.weekId)).map(e=>({...e,absoluteWeek:newOrdinal.get(e.weekId)}));
                const moved=retained.slice(first).map(w=>({weekId:w.id,from:w.absoluteWeek,to:newOrdinal.get(w.id),workingSets:w.audit.workingSets}));
                const record={policyVersion:'manual-deload-removal-v1',reason:q.reason.trim(),blockId:q.blockId,removedWeekIds:[...ids],sourceRevision:source.revision,
                    interior:true,retainedWeekMapping:moved,sourceRecipeFingerprint:await fingerprint(source.constructionRecipe)};
                next.deloadRemovalHistory=[...structuredClone(source.deloadRemovalHistory??[]),record];
                next.constructionRecipe=await captureConstructionRecipe(next,{...c,input});
                if(!validateWorkspace({...workspace,plans:workspace.plans.map(p=>p.id===source.id?next:p)}))
                    return fail('DELOAD_REMOVAL_CALENDAR_OR_HISTORY_CONFLICT');
                return envelopeReview(workspace,request,source,next,removed.map(w=>({kind:'remove_planned_deload',weekId:w.id,absoluteWeek:w.absoluteWeek,
                    previousSets:w.audit.workingSets,proposedSets:0})),null,{deloadRemovalRequest:structuredClone(request),record});
            }
            if(source.weeks.slice(first).some(w=>w.blockId!==q.blockId||w.phase!=='recovery'))
                return fail('TERMINAL_RECOVERY_BLOCK_REQUIRED');
            const removed=source.weeks.slice(first),ids=new Set(removed.map(w=>w.id));
            if(removed.some(w=>w.status!=='planned'||protectedSlots(w).length||
                w.coachRecoveryDecision||w.coachPhaseDecision||w.volumeExperiment||
                w.exerciseSwapSelections?.length||w.sessions.some(s=>s.exercises.some(e=>manual(e)||
                    e.prescription?.percentageProtocol||e.prescription?.legacyPercentageReference))))
                return fail('DELOAD_REMOVAL_PROTECTED_WORK');
            if((workspace.finishedWorkouts??[]).some(w=>w.issuance?.planId===source.id&&ids.has(w.issuance.weekId))||
                (workspace.coachingReceipts??[]).some(r=>r.planId===source.id&&ids.has(r.weekId))||
                (workspace.history??[]).some(r=>r.planId===source.id&&ids.has(r.weekId))||
                source.calendar?.entries.some(e=>ids.has(e.weekId)&&(e.status!=='planned'||e.recoveredSkips?.length)))
                return fail('DELOAD_REMOVAL_RECORDED_ACTIVITY');
            const next={...structuredClone(source),revision:source.revision+1,weeks:structuredClone(source.weeks.slice(0,first))};
            if(next.calendar)next.calendar.entries=next.calendar.entries.filter(e=>!ids.has(e.weekId));
            const record={policyVersion:'manual-deload-removal-v1',reason:q.reason.trim(),
                blockId:q.blockId,removedWeekIds:[...ids],sourceRevision:source.revision};
            next.deloadRemovalHistory=[...structuredClone(source.deloadRemovalHistory??[]),record];
            // Retain exact saved provenance only when the original recipe was
            // current and its final phase maps one-to-one to the removed block.
            // Otherwise leave the stale recipe fenced by restoreSavedConstruction.
            const recipe=source.constructionRecipe,phases=recipe?.input?.phases;
            if(recipe?.schemaVersion===1&&['automatic','explicit'].includes(recipe.kind)&&
                recipe.policyVersion===source.policyVersion&&key(recipe.catalogFingerprint)&&
                recipe.preferencesFingerprint===await fingerprint(source.preferences)&&
                recipe.inputFingerprint===await fingerprint(recipe.input)&&
                recipe.executionFingerprint===await fingerprint(source.weeks.map(executable))&&
                Array.isArray(phases)&&phases.length>1&&phases.at(-1)?.id===q.blockId&&
                phases.at(-1).phase==='recovery'&&phases.at(-1).weeks===removed.length&&
                phases.slice(0,-1).every(p=>p.id!==q.blockId)){
                const input={...structuredClone(recipe.input),phases:structuredClone(phases.slice(0,-1))};
                next.constructionRecipe={...structuredClone(recipe),input,
                    inputFingerprint:await fingerprint(input),executionFingerprint:await fingerprint(next.weeks.map(executable))};
            }
            if(!validatePlanHistory(next)||!validateCalendar(next))return fail('DELOAD_REMOVAL_CALENDAR_OR_HISTORY_CONFLICT');
            return await envelopeReview(workspace,request,source,next,removed.map(w=>({
                kind:'remove_planned_deload',weekId:w.id,absoluteWeek:w.absoluteWeek,
                previousSets:w.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0),
                proposedSets:0})),null,{deloadRemovalRequest:structuredClone(request),record});
        }
        if(op==='resolve_volume_experiment'){
            if(request.targetPolicyVersion!==source.policyVersion)return fail('VOLUME_DECISION_CANNOT_UPGRADE_ENGINE');
            const reviewed=reviewVolumeExperimentDecision({workspace,planId:source.id,catalog:request.catalog,
                asOf:request.asOf,decision:request.decision});
            if(reviewed.status!=='volume_decision_review')return fail('VOLUME_DECISION_UNRESOLVED',reviewed);
            const next={...structuredClone(source),revision:source.revision+1,
                volumeExperimentDecisions:[...structuredClone(source.volumeExperimentDecisions??[]),reviewed.record]};
            return await envelopeReview(workspace,request,source,next,[{kind:'volume_experiment_decision',record:reviewed.record}],
                null,{volumeDecisionRequest:structuredClone(request)});
        }
        if(op==='recalibrate_percentage'){
            if(request.targetPolicyVersion!==source.policyVersion)return fail('RECALIBRATION_CANNOT_UPGRADE_ENGINE');
            const reviewed=reviewPercentageRecalibration({workspace,plan:source,request:request.recalibration});
            if(reviewed.status!=='percentage_recalibration_review')return fail('PERCENTAGE_RECALIBRATION_UNRESOLVED',reviewed);
            const next={...structuredClone(source),revision:source.revision+1,
                percentageRecalibrations:[...structuredClone(source.percentageRecalibrations??[]),...(reviewed.records??[reviewed.record])]};
            return await envelopeReview(workspace,request,source,next,(reviewed.records??[reviewed.record]).map(record=>({kind:'percentage_recalibration',record})),
                null,{recalibration:reviewed,request:structuredClone(request.recalibration)});
        }
        if(op==='renew_531_wave'){
            if(request.targetPolicyVersion!==source.policyVersion)return fail('WAVE_RENEWAL_CANNOT_UPGRADE_ENGINE');
            if(!await exactNativeWaveConstraints(workspace,source,request.wave))return fail('EXACT_SAVED_NATIVE_WAVE_CONSTRAINTS_REQUIRED');
            const reviewed=review531WaveAppend(workspace,source,request.wave);
            if(reviewed.status!=='wave_append_review')return fail('WAVE_APPEND_UNRESOLVED',reviewed);
            return await envelopeReview(workspace,request,source,reviewed.plan,
                reviewed.reviews.map(r=>({kind:'training_max',basis:r.basis})),null,
                {request:structuredClone(request.wave),appendedWeekIds:reviewed.appendedWeekIds,reviews:reviewed.reviews});
        }
        if(op==='rebind_percentage_equipment'){
            if(request.targetPolicyVersion!==source.policyVersion)return fail('TRAINING_MAX_CANNOT_UPGRADE_ENGINE');
            const reviewed=reviewInitialPercentageEquipmentRebind({workspace,plan:source,request:request.equipmentRebind});
            if(reviewed.status!=='percentage_equipment_rebind_review')return fail('PERCENTAGE_EQUIPMENT_REBIND_UNRESOLVED',reviewed);
            return await envelopeReview(workspace,request,source,reviewed.plan,[{kind:'training_max',basis:reviewed.basis}],null,
                {equipmentRebind:reviewed,request:structuredClone(request.equipmentRebind)});
        }
        if(op==='configure_training_max'){
            if(request.targetPolicyVersion!==source.policyVersion)return fail('TRAINING_MAX_CANNOT_UPGRADE_ENGINE');
            if(request.trainingMax?.action==='replace_stale'){
                const replacement=reviewStaleInitialTrainingMaxReplacement({workspace,plan:source,request:request.trainingMax});
                if(replacement.status!=='stale_training_max_replacement_review')return fail('STALE_TRAINING_MAX_REPLACEMENT_UNRESOLVED',replacement);
                return await envelopeReview(workspace,request,source,replacement.plan,
                    [{kind:'training_max',basis:replacement.basis,previousBasis:replacement.reviewed.previousBasis}],null,
                    {staleMaxReplacement:replacement,request:structuredClone(request.trainingMax)});
            }
            const reviewed=reviewTrainingMax({workspace,plan:source,request:request.trainingMax});
            if(reviewed.status!=='training_max_review'){
                if(request.trainingMax?.reconstructEarnedStage===true&&reviewed.reason==='GZCLP_NEXT_STAGE_CONSTRUCTION_REQUIRED')
                    return reviewEarnedGzclpStage(workspace,request,source,reviewed);
                return fail('TRAINING_MAX_REVIEW_UNRESOLVED',reviewed);
            }
            const next={...structuredClone(source),revision:source.revision+1,
                trainingMaxBases:[...structuredClone(source.trainingMaxBases??[]),...(reviewed.bases??[reviewed.basis])]};
            return await envelopeReview(workspace,request,source,next,(reviewed.bases??[reviewed.basis]).map(basis=>({kind:'training_max',basis})),
                null,{trainingMax:reviewed,request:structuredClone(request.trainingMax)});
        }
        if(op==='configure_peak_event'){
            if(request.targetPolicyVersion!==source.policyVersion)return fail('EVENT_CHANGE_CANNOT_UPGRADE_ENGINE');
            if(workspace.activeWorkout&&workspace.activeWorkout.status!=='finished')return fail('ACTIVE_WORKOUT_LOCK');
            const configured=configurePeakEvent(source,request.event);
            if(configured.status!=='peak_event_ready')return fail('PEAK_EVENT_CONFIGURATION_UNRESOLVED',configured);
            if(same(source.peakEvent??null,configured.event))return {status:'operation_unchanged',reason:'PEAK_EVENT_UNCHANGED',proposal:null};
            const next={...structuredClone(source),revision:source.revision+1};
            if(configured.event===null)delete next.peakEvent;else next.peakEvent=configured.event;
            const assessment=next.peakEvent&&next.calendar?reviewPeakEvent({plan:next,today:request.event.today}):null;
            return await envelopeReview(workspace,request,source,next,[{kind:'peak_event',from:source.peakEvent??null,to:configured.event}],
                null,assessment?{peakEvent:assessment}:null);
        }
        if(calendarUpdates.has(op)){
            if(request.targetPolicyVersion!==source.policyVersion)return fail('CALENDAR_CHANGE_CANNOT_UPGRADE_ENGINE');
            if(workspace.activeWorkout&&workspace.activeWorkout.status!=='finished'&&
                (!workspace.activeWorkout.planId||workspace.activeWorkout.planId===source.id))
                return fail('ACTIVE_WORKOUT_LOCK');
            const calendar=op==='configure_calendar'?initializeCalendar(source,request.calendar):
                changeCalendar(source,request.calendar);
            if(calendar.status!=='calendar_ready')return fail('CALENDAR_REVIEW_UNRESOLVED',calendar);
            if(!calendar.changes.length)return {status:'operation_unchanged',reason:'CALENDAR_UNCHANGED',proposal:null};
            const next=reconcileCalendarWeeks({...structuredClone(source),
                revision:source.revision+1,calendar:calendar.calendar});
            const redistribution=request.calendar?.action==='redistribute_available';
            const peak=redistribution&&next.peakEvent?reviewPeakEvent({plan:next,today:request.calendar.today}):null;
            if(peak&&(peak.status!=='peak_event_review'||peak.conflicts.some(c=>
                ['TRAINING_INSIDE_REST_WINDOW','EVENT_DATE_PASSED','REQUIRED_PEAK_EXPOSURE_SKIPPED'].includes(c.kind))))
                return fail('REDISTRIBUTION_PEAK_EVENT_REVIEW_REQUIRED',peak);
            return await envelopeReview(workspace,request,source,next,calendar.changes,null,
                request.calendar?.action==='restore_skipped'||redistribution?
                    {calendarRequest:structuredClone(request.calendar),...(redistribution?
                        {redistribution:calendar.redistribution,...(peak?{peakEvent:peak}:{})}: {})}:null);
        }
        if(op==='configure_coach_minor_auto'){
            if(hasAdvancedDoseControls(source.preferences))return fail('ADVANCED_DOSE_CONTROL_SCOPE_REQUIRES_REVIEW');
            if(workspace.activeWorkout||!validContinuous(source.continuous)||source.weeks.some(w=>w.status==='issued')||
                request.targetPolicyVersion!==source.policyVersion)
                return fail('COACH_MINOR_AUTO_REQUIRES_INACTIVE_WORKOUT');
            if(typeof request.enabled!=='boolean')return fail('EXACT_COACH_MINOR_AUTO_CONSENT_REQUIRED');
            const from=source.continuous.minorAutoEnabled===true,to=request.enabled;
            if(from===to)return {status:'operation_unchanged',reason:'COACH_MINOR_AUTO_UNCHANGED',proposal:null};
            if(to&&(source.continuous.preset!=='auto_coach'||!source.continuous.permissions.volume||
                !source.continuous.proposalSize||!source.constructionRecipe||source.futureBlockIntent||
                source.customCatalogSnapshots||source.legacyContinuousRehearsal||source.legacyPercentageMigration||
                source.peakEvent||pendingLegacyQueue(workspace,source)||
                source.weeks.at(-1)?.phase!=='hypertrophy_accumulation'))
                return fail('COACH_MINOR_AUTO_SCOPE_REVIEW_REQUIRED');
            const next=structuredClone(source);next.revision++;
            if(to)next.continuous.minorAutoEnabled=true;else delete next.continuous.minorAutoEnabled;
            return envelopeReview(workspace,request,source,next,[{kind:'coach_minor_auto',from,to}],null,
                {minorAutoSettingsRequest:structuredClone(request),futureRenewalsOnly:true,scope:'bounded_accessory_reduction_only',mayAutoApply:false});
        }
        if(op==='configure_coach_proposal_size'){
            if(workspace.activeWorkout||!validContinuous(source.continuous)||source.weeks.some(w=>w.status==='issued')||
                request.targetPolicyVersion!==source.policyVersion)
                return fail('COACH_PROPOSAL_SIZE_REQUIRES_INACTIVE_WORKOUT');
            if(!['small','medium','large',null].includes(request.proposalSize))
                return fail('EXACT_COACH_PROPOSAL_SIZE_REQUIRED');
            const from=source.continuous.proposalSize??null,to=request.proposalSize;
            if(to===null&&source.continuous.minorAutoEnabled===true)return fail('DISABLE_COACH_MINOR_AUTO_BEFORE_CLEARING_SIZE');
            if(from===to)return {status:'operation_unchanged',reason:'COACH_PROPOSAL_SIZE_UNCHANGED',proposal:null};
            if(to!==null){
                const {readCoachProposalLimits}=await import('./coach-proposal-limits.mjs');
                const limits=readCoachProposalLimits(workspace,{planId:source.id,expectedWorkspaceRevision:workspace.revision});
                if(limits.status!=='coach_proposal_limits_ready')return fail('COACH_PROPOSAL_SIZE_SCOPE_REQUIRED',limits);
            }
            const next=structuredClone(source);next.revision++;
            if(to===null)delete next.continuous.proposalSize;else next.continuous.proposalSize=to;
            return envelopeReview(workspace,request,source,next,[{kind:'coach_proposal_size',from,to}],null,
                {relativeCoachSettingsRequest:structuredClone(request),futureRenewalsOnly:true,mayAutoApply:false});
        }
        if(op==='configure_continuous'||op==='migrate_continuous'){
            if(request.targetPolicyVersion!==source.policyVersion)return fail('METADATA_CHANGE_CANNOT_UPGRADE_ENGINE');
            // A native ordinary fixed program or reviewed mixed-phase cycle can
            // become continuous without rewriting any existing block. The final
            // block must be a supported ordinary hypertrophy or straight strength renewal base.
            if(op==='configure_continuous'&&!source.continuous){
                const configuration=request.configuration;
                if(workspace.activeWorkout)return fail('ACTIVE_WORKOUT_LOCK');
                const issued=source.weeks.find(w=>w.status==='issued');
                if(issued)return fail('FIXED_COACH_CONVERSION_WEEK_IN_PROGRESS',{weekId:issued.id,absoluteWeek:issued.absoluteWeek});
                const blocks=new Set(source.weeks.map(w=>w.blockId));
                const multiBlock=blocks.size>1;
                const terminalBlockId=source.weeks.at(-1)?.blockId;
                const terminalPeak=source.weeks.at(-1)?.phase==='peak';
                let peakStrategy=null;
                if(terminalPeak){
                    const q=request.phaseStrategy;
                    if(!q||Object.keys(q).sort().join(',')!=='goal,phases'||!configuration?.permissions?.phase||
                        !['powerbuilding','strength'].includes(q.goal))
                        return fail('EXACT_TERMINAL_PEAK_PHASE_STRATEGY_REQUIRED');
                    peakStrategy=reviewCoachPhaseStrategy(q.goal,q.phases);
                    const firstPeak=source.weeks.findIndex(w=>w.blockId===terminalBlockId),baseline=source.weeks[firstPeak-1];
                    const priorPhase=q.goal==='powerbuilding'?'strength_accumulation':'intensification';
                    if(peakStrategy.status!=='phase_strategy_ready'||!multiBlock||!baseline||baseline.phase!==priorPhase||
                        source.weeks.length-firstPeak<2||source.weeks.length-firstPeak!==peakStrategy.phaseStrategy.weeksByPhase.peak||
                        source.weeks.some(w=>!Object.hasOwn(peakStrategy.phaseStrategy.weeksByPhase,w.phase))||
                        !baseline.sessions.some(s=>s.exercises.some(e=>e.prescription.role==='primary_strength')))
                        return fail('EXACT_TERMINAL_PEAK_PRODUCTIVE_BASELINE_REQUIRED');
                }else if(request.phaseStrategy!==undefined)return fail('TERMINAL_PEAK_STRATEGY_SCOPE_REQUIRED');
                const supportedPhase=w=>terminalPeak?Object.hasOwn(peakStrategy.phaseStrategy.weeksByPhase,w.phase):
                    w.blockId===terminalBlockId?['hypertrophy_accumulation','strength_accumulation'].includes(w.phase):
                    ['foundation','mixed_accumulation','hypertrophy_accumulation','strength_accumulation'].includes(w.phase);
                const supportedRole=(w,p)=>['hypertrophy_compound','hypertrophy_isolation'].includes(p.role)||
                    (terminalPeak||w.phase==='strength_accumulation'||w.blockId!==terminalBlockId&&['foundation','mixed_accumulation'].includes(w.phase))&&
                    ['primary_strength','secondary_strength'].includes(p.role)&&(terminalPeak||!p.straightCurve);
                // A terminal strength boundary must remain an ordinary double-progression
                // prescription, not a percentage, wave or top/backoff program masquerading as one.
                const terminalStrength=source.weeks.at(-1)?.phase==='strength_accumulation';
                const customTopology=source.preferences.split==='custom',intents=source.preferences.customDayIntents;
                const exactCustomTopology=customTopology&&Array.isArray(intents)&&int(intents.length,3,6)&&
                    source.preferences.days===intents.length&&source.weeks.every(w=>
                        same(w.sessions.map(s=>[s.dayId,s.intent]),intents.map((intent,i)=>['d'+(i+1),intent])));
                if(request.conversion!=='after_current_block'||!validContinuous(configuration)||
                    configuration.preset!=='auto_coach'||source.kind!==(multiBlock?'cycle':'program')||
                    source.archivedBlocks?.length||source.customCatalogSnapshots||source.legacyContinuousMode||
                    source.legacyContinuousRehearsal||source.legacyPercentageMigration||source.legacyQueuedRenewal||
                    source.peakEvent||source.futureBlockIntent||source.trainingMaxBases?.length||source.percentageRecalibrations?.length||
                    (!['full_body','upper_lower','ppl','ulppl','pplul'].includes(source.preferences.split)&&!exactCustomTopology)||
                    hasAdvancedDoseControls(source.preferences)&&(!advancedDosePermissions(configuration)||!advancedDoseStrategy(source.preferences)||multiBlock||terminalPeak||terminalStrength||
                        source.weeks.some(w=>w.phase!=='hypertrophy_accumulation'))||
                    source.weeks.length<2||blocks.size>4||
                    (multiBlock&&source.weeks.filter(w=>w.blockId===source.weeks.at(-1).blockId).length<2)||
                    source.weeks.some(w=>!supportedPhase(w)||w.audit?.status!=='pass'||
                        w.sessions.some(d=>d.exercises.some(e=>!supportedRole(w,e.prescription)||
                            terminalStrength&&w.blockId===terminalBlockId&&e.prescription.progressionMethod!=='double'||
                            e.prescription.percentageProtocol||e.prescription.strengthScheme||
                            e.prescription.advancedTechnique&&e.prescription.techniqueContext?.source!=='automatic'||
                            e.prescription.owner==='manual'))))
                    return fail('FIXED_COACH_CONVERSION_REQUIRES_NATIVE_PRODUCTIVE_BLOCK');
                const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
                const saved=await restoreSavedConstruction(source,catalog);
                if(saved.status!=='saved_construction_ready')return fail('FIXED_COACH_CONVERSION_REQUIRES_VERIFIED_RECIPE',saved);
                if(hasAdvancedDoseControls(source.preferences)){
                    const phase=saved.construction.input.phases[0],prefs=source.preferences;
                    if(saved.construction.kind!=='automatic'||saved.construction.input.phases.length!==1||
                        (prefs.maximumAccessorySets!==undefined&&phase.maximumAccessorySets!==prefs.maximumAccessorySets)||
                        !same(phase.directSessionCaps??{},prefs.directSessionCaps??{})||
                        (prefs.weeklyVolumeRamp==='flat'&&phase.weeklyVolumeRamp!=='flat')||
                        !advancedDoseWeeksValid(source,source.weeks,saved.construction.input.catalog))
                        return fail('EXACT_ADVANCED_DOSE_RECIPE_REQUIRED');
                }
                if(customTopology&&(saved.construction.kind!=='automatic'||saved.construction.input.split!=='custom'||
                    !same(saved.construction.input.days.map(d=>[d.id,d.intent]),intents.map((intent,i)=>['d'+(i+1),intent]))))
                    return fail('EXACT_CUSTOM_COACH_TOPOLOGY_REQUIRED');
                const next={...structuredClone(source),revision:source.revision+1,kind:'continuous',continuous:structuredClone(configuration)};
                if(terminalPeak){
                    if(saved.construction.kind!=='automatic')return fail('TERMINAL_PEAK_AUTOMATIC_RECIPE_REQUIRED');
                    next.preferences={...next.preferences,goal:peakStrategy.goal,phaseStrategy:peakStrategy.phaseStrategy};
                    next.constructionRecipe.preferencesFingerprint=await fingerprint(next.preferences);
                }
                // Prove that the exact recipe has a usable renewal boundary
                // before granting conversion. This probe is read-only;
                // it never marks the actual stored weeks completed.
                const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
                const probe={...next,weeks:next.weeks.map(w=>({...w,status:'completed'}))};
                const inputs=await deriveBrowserRenewalInputs(probe,catalog,'coach-conversion-probe:'+source.id);
                if(inputs.status!=='renewal_inputs_ready'||terminalPeak&&!inputs.templates.review_next_phase)return fail('FIXED_COACH_CONVERSION_RENEWAL_UNAVAILABLE',inputs);
                return envelopeReview(workspace,request,source,next,[{kind:'coaching_mode',from:'fixed',to:'auto_coach',
                    effective:multiBlock?'after_existing_cycle':'after_current_block'}],null,{fixedCoachConversionRequest:structuredClone(request),
                    ...(terminalPeak?{terminalPeakStrategy:structuredClone(peakStrategy.phaseStrategy)}:{}),
                    boundaryBlockId:source.weeks.at(-1).blockId,boundaryWeekId:source.weeks.at(-1).id,metadataOnly:true});
            }
            const reviewed=op==='migrate_continuous'?reviewLegacyContinuous(source,request):
                source.continuous&&validContinuous(request.configuration)?
                    {status:'continuous_migration_ready',configuration:request.configuration}:null;
            if(reviewed?.status!=='continuous_migration_ready')return fail('CONTINUOUS_CONFIGURATION_REQUIRED',reviewed);
            if(source.customCatalogSnapshots&&source.preferences.goal&&!['manual','hypertrophy','powerbuilding'].includes(source.preferences.goal))
                return fail('CUSTOM_CONTINUOUS_MANUAL_STRATEGY_REQUIRED');
            // Size has its own review. Ordinary permission/preset edits cannot
            // silently clear or alter the saved choice.
            if(reviewed.configuration.proposalSize!==undefined&&reviewed.configuration.proposalSize!==source.continuous?.proposalSize)
                return fail('SEPARATE_COACH_PROPOSAL_SIZE_REVIEW_REQUIRED');
            if(source.continuous?.proposalSize!==undefined)reviewed.configuration={...reviewed.configuration,proposalSize:source.continuous.proposalSize};
            if(source.continuous?.minorAutoEnabled===true)reviewed.configuration={...reviewed.configuration,minorAutoEnabled:true};
            if(source.continuous&&same(source.continuous,reviewed.configuration))
                return {status:'operation_unchanged',reason:'COACH_PERMISSIONS_UNCHANGED',proposal:null};
            return await envelopeReview(workspace,request,source,{...structuredClone(source),
                revision:source.revision+1,kind:'continuous',continuous:structuredClone(reviewed.configuration)},[]);
        }
        let derivedRecovery=null;
        const omissionReview=request.reviewTemporaryAccessoryOmission===true;
        if(request.reviewTemporaryAccessoryOmission!==undefined&&(!omissionReview||op!=='advance_continuous'||
            request.coachAction!=='review_recovery_week'||!request.recoveryConstraints||request.restorationConstraints!==undefined||
            source.customCatalogSnapshots||source.legacyContinuousRehearsal||source.legacyPercentageMigration||
            source.peakEvent||!source.constructionRecipe||source.weeks.at(-1)?.sessions.some(d=>d.executionGroups?.length)))
            return fail('TEMPORARY_RECOVERY_OMISSION_SCOPE_REQUIRED');
        if(request.recoveryConstraints!==undefined||request.restorationConstraints!==undefined){
            const restoring=request.restorationConstraints!==undefined;
            if((restoring&&request.recoveryConstraints!==undefined)||op!=='advance_continuous'||request.coachAction!==(restoring?'review_productive_restoration':'review_recovery_week')||request.userDirectedChanges?.length||
                request.targetPolicyVersion!==source.policyVersion||request.construction!==undefined)
                return fail('INVALID_AUTOMATIC_RECOVERY_REQUEST');
            if(independentMaintenance){
                const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
                const constraints=request.restorationConstraints??request.recoveryConstraints;
                const canonical=await deriveBrowserRenewalInputs(source,constraints?.catalog,constraints?.blockId);
                const evidence=await exactOrdinaryMaintenanceEvidence(workspace,source,source.weeks);
                if(evidence||canonical.status!=='renewal_inputs_ready'||!same(restoring?canonical.restorationConstraints:canonical.recoveryConstraints,constraints))
                    return fail('EXACT_INDEPENDENT_RECOVERY_EVIDENCE_REQUIRED',evidence??canonical.reason??'CONSTRAINTS_MISMATCH');
            }
            derivedRecovery=deriveRecoveryConstruction({workspace,plan:source,asOf:request.asOf,constraints:request.restorationConstraints??request.recoveryConstraints,action:request.coachAction,
                ...(omissionReview?{previewTemporaryAccessoryOmission:true}:{})});
            if(derivedRecovery.status!==(omissionReview?'temporary_recovery_omission_review':'recovery_construction_ready'))return fail('AUTOMATIC_RECOVERY_UNRESOLVED',derivedRecovery);
            request={...request,construction:derivedRecovery.construction};
        }
        if(!request.construction||!['automatic','explicit'].includes(request.construction.kind))
            return fail('CONSTRUCTION_REQUIRED');
        if(op==='create_continuous'&&!validContinuous(request.configuration))return fail('CONTINUOUS_CONFIGURATION_REQUIRED');
        if(op==='advance_continuous'&&(!validContinuous(source.continuous)||
            source.weeks.some(w=>w.status!=='completed')||request.predecessorWeekId!==source.weeks.at(-1).id))
            return fail('COMPLETED_CONTINUOUS_BOUNDARY_REQUIRED');
        // Existing preferences are not reinterpreted by Optimize/Refresh.
        // The construction input must be the explicit normalized preference
        // snapshot; validation of its mapping remains an adapter boundary.
        const preferences=existing?source.preferences:request.preferences;
        if(!preferences||typeof preferences!=='object'||
            !same(preferences,request.construction.preferences))return fail('PREFERENCE_SNAPSHOT_MISMATCH');
        const customScope=reviewPlannedCustomCatalog(workspace,source,request.construction);
        if(customScope.status!=='custom_scope_ready'||customScope.snapshots&&(!finitePersonalCopy&&!['create_program','create_cycle','create_continuous','advance_continuous','optimize','refresh','swap_exercise'].includes(op)||
            op!=='advance_continuous'&&request.recordConstructionRecipe!==true))
            return fail('EXACT_PLANNED_CUSTOM_CATALOG_REQUIRED');
        const independentPlanned=customScope.snapshots?.filter(s=>s.schemaVersion===3)??[];
        const independentCreate=independentPlanned.length>0&&op==='create_continuous'&&request.construction.kind==='explicit'&&
            independentGuidedPermissions(request.configuration)&&!preferences.phaseStrategy&&(!preferences.goal||preferences.goal==='manual')&&
            [1,2,3].includes(request.construction.input.phases.length)&&
            request.construction.input.phases[0].phase==='hypertrophy_accumulation'&&
            (request.construction.input.phases.length===1||request.construction.input.phases[1].phase==='strength_accumulation'&&
                request.configuration.permissions.phase===true)&&
            (request.construction.input.phases.length!==3||request.construction.input.phases[2].phase==='peak'&&
                int(request.construction.input.phases[2].weeks,2,3))&&
            request.construction.input.phases.every(p=>int(p.weeks,2,12));
        const independentRenewal=independentPlanned.length>0&&independentMaintenance&&op==='advance_continuous'&&
            (['review_maintain_structure','review_evidence_maintenance'].includes(request.coachAction)||!!derivedRecovery&&source.continuous.permissions.deload)&&
            request.targetPolicyVersion===source.policyVersion&&source.weeks.length<104;
        if(independentPlanned.length&&(!finitePersonalCopy&&!independentCreate&&!independentRenewal&&!['create_program','create_cycle','optimize','refresh'].includes(op)||
            request.construction.kind!=='explicit'||source?.continuous&&!independentMaintenance||
            (!source&&independentPlanned.some(s=>{
                const reviewed=reviewGymBinding(workspace,{slotId:'builder:'+s.entry.id,exerciseId:s.entry.id});
                return reviewed.status!=='gym_binding_ready'||!independentExerciseFitsGym(s.entry,
                    workspace.gymRegistry?.gyms.find(g=>g.active&&g.id===reviewed.binding.gymId));
            }))))
            return fail('EXPLICIT_INDEPENDENT_PLANNED_SCOPE_REQUIRED');
        if(customScope.snapshots&&['create_continuous','advance_continuous'].includes(op)){
            const currentDefinitions=liveCustomExerciseSnapshots(workspace,{includeIndependent:!!independentPlanned.length})??[];
            const personalHypertrophy=preferences.goal==='hypertrophy'&&request.construction.kind==='automatic'&&
                preferences.phaseStrategy?.schemaVersion===1&&Object.keys(preferences.phaseStrategy.weeksByPhase??{}).length===1&&
                int(preferences.phaseStrategy.weeksByPhase.hypertrophy_accumulation,4,12)&&
                request.construction.input.phases.every(p=>p.phase==='hypertrophy_accumulation');
            if((op==='create_continuous'&&((!personalHypertrophy&&!independentCreate&&(request.configuration.permissions.phase||preferences.goal&&preferences.goal!=='manual'))||
                (!independentCreate&&request.construction.input.phases.length!==1)||preferences.automaticPairing&&preferences.automaticPairing!=='none'))||
                customScope.snapshots.some(s=>{
                    const current=currentDefinitions.find(x=>x.entry.id===s.entry.id);
                    const binding=reviewGymBinding(workspace,{slotId:'continuous:'+s.entry.id,exerciseId:s.entry.id});
                    if(s.schemaVersion!==3)return !current||current.definition.baseExerciseId!==s.definition.baseExerciseId||binding.status!=='gym_binding_ready';
                    return !current||!same(current.definition,s.definition)||binding.status!=='gym_binding_ready'||
                        !independentExerciseFitsGym(s.entry,workspace.gymRegistry?.gyms.find(g=>g.active&&g.id===binding.binding.gymId));
                }))
                return fail('EXACT_CUSTOM_CONTINUOUS_SCOPE_REQUIRED');
        }
        if(independentRenewal&&!derivedRecovery){
            const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
            const derived=await deriveBrowserRenewalInputs(source,request.construction.input.catalog,request.construction.input.phases?.[0]?.id);
            const evidence=await exactOrdinaryMaintenanceEvidence(workspace,source,source.weeks);
            if(evidence||derived.status!=='renewal_inputs_ready'||!same(derived.templates[request.coachAction],request.construction))
                return fail('EXACT_INDEPENDENT_MAINTENANCE_EVIDENCE_REQUIRED',evidence??derived.reason??'TEMPLATE_MISMATCH');
        }
        if(!source&&customScope.snapshots&&request.construction.kind==='automatic'){
            const choices=request.construction.input.personalExerciseChoices;
            if(!['create_program','create_cycle','create_continuous'].includes(op)||
                !same(preferences.personalExerciseIds,choices.map(x=>x.exerciseId))||
                choices.some(x=>reviewGymBinding(workspace,{slotId:'builder:'+x.exerciseId,exerciseId:x.exerciseId}).status!=='gym_binding_ready'))
                return fail('EXACT_BUILDER_PERSONAL_EQUIPMENT_REQUIRED');
        }
        const customReplacement=op==='swap_exercise'&&!!customScope.snapshots;
        if(customReplacement){
            const q=request.exerciseSwap,snapshot=customScope.snapshots[0];
            const priorRow=source?.weeks.find(w=>w.id===(q?.weekIds??[q?.weekId])[0])?.sessions.find(s=>s.dayId===q?.dayId)?.exercises.find(e=>e.slotId===q?.slotId);
            const binding=q?.bindings?.find(b=>b.exerciseId===q.exerciseId);
            const reviewed=binding&&reviewGymBinding(workspace,{slotId:q.slotId,exerciseId:q.exerciseId,gymId:binding.gymId,equipmentInstanceId:binding.equipmentInstanceId,attachmentId:binding.attachmentId});
            if(source.customCatalogSnapshots||customScope.snapshots.length!==1||snapshot.entry.id!==q?.exerciseId||
                snapshot.definition.baseExerciseId!==priorRow?.exerciseId||reviewed?.status!=='gym_binding_ready'||
                reviewed.binding.inventory.unit!==binding.unit)
                return fail('EXACT_CUSTOM_REPLACEMENT_SCOPE_REQUIRED');
        }
        let constructionInput={...request.construction.input},adaptation=null,phaseSelection=null;
        // Reviewed bounds are athlete-owned saved preferences, not transient
        // construction overrides. Bind the normalized automatic input to
        // the exact reviewed snapshot before any search or phase adaptation.
        const reviewed=preferences.reviewedDoseBounds??[];
        if(!Array.isArray(reviewed))return fail('INVALID_REVIEWED_DOSE_PREFERENCES');
        const strengthContinuity=preferences.reviewedStrengthContinuity??null;
        // The normalized preference snapshot may predate effort provenance.
        // For existing plans the executable automatic prescriptions are an
        // additional authority; a caller cannot use the same preference
        // object while quietly changing the experience/volume input.
        const contexts=source?planWeekHistory(source).flatMap(w=>w.sessions.flatMap(s=>s.exercises
            .filter(e=>!manual(e)&&!w.protectedSlotIds.includes(e.slotId)&&e.prescription.effortContext!==undefined)
            .map(e=>e.prescription.effortContext))):[];
        const effortContext=contexts[0];
        if(request.construction.kind==='automatic'){
            const proposed={experience:constructionInput.athlete?.experience,volumeApproach:constructionInput.athlete?.volumeApproach};
            if((['novice','intermediate','advanced'].includes(preferences.experience)&&preferences.experience!==proposed.experience)||
                (['minimalist','balanced','high_volume'].includes(preferences.volumeApproach)&&preferences.volumeApproach!==proposed.volumeApproach)||
                contexts.some(c=>!same(c,proposed)))
                return fail('AUTOMATIC_EFFORT_PREFERENCE_MISMATCH');
            // A normalized priority map, when explicitly persisted, is
            // athlete-owned just like reviewed dose bounds. Older plans
            // may retain only a focus list; do not invent a mapping for
            // those legacy preferences here.
            if(preferences.musclePriorities!==undefined&&
                !same(preferences.musclePriorities,constructionInput.athlete?.musclePriorities??null))
                return fail('AUTOMATIC_MUSCLE_PRIORITY_PREFERENCE_MISMATCH');
            if(!same(reviewed,constructionInput.athlete?.reviewedDoseBounds??[]))
                return fail('REVIEWED_DOSE_PREFERENCE_MISMATCH');
            if(!same(strengthContinuity,constructionInput.reviewedStrengthContinuity??null))
                return fail('REVIEWED_STRENGTH_CONTINUITY_PREFERENCE_MISMATCH');
        }else if((reviewed.length||strengthContinuity!==null)&&request.coachAction===undefined){
            // An explicit template cannot silently bypass the saved dose
            // policy. Evidence-driven coach adaptations have separate
            // reviewed constraints and protection gates.
            return fail('REVIEWED_DOSE_AUTOMATIC_CONSTRUCTION_REQUIRED');
        }
        if(request.amplifierRestoration!==undefined&&(op!=='advance_continuous'||
            request.coachAction!=='review_maintain_structure'||request.construction.kind!=='explicit'||
            request.volumeExperiment!==undefined||request.amplifierSuspension!==undefined))
            return fail('INVALID_AMPLIFIER_RESTORATION_SCOPE');
        if(request.amplifierSuspension!==undefined&&(op!=='advance_continuous'||
            request.coachAction!=='review_maintain_structure'||request.construction.kind!=='explicit'||
            request.volumeExperiment!==undefined))return fail('INVALID_AMPLIFIER_SUSPENSION_SCOPE');
        if(request.volumeExperiment!==undefined&&(op!=='advance_continuous'||request.coachAction!=='review_maintain_structure'||request.construction.kind!=='explicit'))
            return fail('INVALID_VOLUME_EXPERIMENT_SCOPE');
        if(request.coachAction!==undefined){
            if(op!=='advance_continuous'||request.userDirectedChanges?.length)
                return fail('INVALID_COACH_ACTION_SCOPE');
            const context={plan:source,receipts:workspace.coachingReceipts,
                asOf:request.asOf,template:constructionInput,finishedWorkouts:workspace.finishedWorkouts};
            if(request.coachAction==='review_next_phase'){
                if(request.construction.kind!=='automatic')return fail('AUTOMATIC_PHASE_TEMPLATE_REQUIRED');
                const compiled=compileCoachPhase(context);
                if(compiled.status!=='phase_compiled')return fail('COACH_PHASE_UNRESOLVED',compiled);
                constructionInput=compiled.input;phaseSelection=compiled.evidence;
            }else{
                if(request.construction.kind!=='explicit')return fail('EXPLICIT_ADAPTATION_TEMPLATE_REQUIRED');
                let volumeExperiment;
                if(request.volumeExperiment!==undefined){
                    const q=request.volumeExperiment;
                    const reviewed=(q?.disposition==='reverse'?reviewVolumeExperimentReversal:reviewVolumeExperiment)({workspace,planId:source.id,catalog:constructionInput.catalog,
                        asOf:request.asOf,target:q?.target,feedback:q?.feedback});
                    if(reviewed.status!=='volume_experiment_review'||!reviewed.candidates.some(c=>c.slotId===q?.selectedSlotId))
                        return fail('VOLUME_EXPERIMENT_EVIDENCE_REQUIRED',reviewed);
                    volumeExperiment={...reviewed,selectedSlotId:q.selectedSlotId};
                }
                let amplifierSuspension;
                if(request.amplifierSuspension!==undefined){
                    amplifierSuspension=reviewAmplifierSuspension({workspace,planId:source.id,asOf:request.asOf,
                        selection:request.amplifierSuspension});
                    if(amplifierSuspension.status!=='amplifier_suspension_review')
                        return fail('AMPLIFIER_SUSPENSION_EVIDENCE_REQUIRED',amplifierSuspension);
                }
                let amplifierRestoration;
                if(request.amplifierRestoration!==undefined){
                    amplifierRestoration=reviewAmplifierRestoration({workspace,planId:source.id,asOf:request.asOf,
                        selection:request.amplifierRestoration});
                    if(amplifierRestoration.status!=='amplifier_restoration_review')
                        return fail('AMPLIFIER_RESTORATION_EVIDENCE_REQUIRED',amplifierRestoration);
                }
                const recoveryAmplifierReview=request.coachAction==='review_productive_restoration'?
                    reviewRecoveryAmplifierSuspensions({workspace,plan:source,asOf:request.asOf}):
                    {status:'recovery_amplifier_review',suspensions:[]};
                if(recoveryAmplifierReview.status!=='recovery_amplifier_review')
                    return fail('RECOVERY_AMPLIFIER_REVIEW_REQUIRED',recoveryAmplifierReview);
                const compiled=compileCoachAdaptation({...context,action:request.coachAction,volumeExperiment,
                    amplifierSuspension,amplifierRestoration,recoveryAmplifierSuspensions:recoveryAmplifierReview.suspensions,
                    ...(omissionReview?{previewTemporaryAccessoryOmission:true}:{}),
                    ...(futureSequentialEligibility!==undefined?{futureSequentialEligibility}:{})});
                if(compiled.status!=='adaptation_compiled')return fail('COACH_ADAPTATION_UNRESOLVED',compiled);
                constructionInput=compiled.input;adaptation=compiled.evidence;
            }
        }
        let swapEvidence=null;
        if(op==='swap_exercise'){
            const q=request.exerciseSwap,ids=q?.weekIds??[q?.weekId];
            if(request.targetPolicyVersion!==source.policyVersion||request.construction.kind!=='explicit'||
                request.retentionMode!==undefined||request.coachAction!==undefined||
                !q||(q.weekIds!==undefined&&q.weekId!==undefined)||
                !Array.isArray(ids)||!ids.length||ids.length>104||ids.some(id=>!key(id))||
                new Set(ids).size!==ids.length||!same(request.scopeWeekIds??null,ids)||
                (q.prescriptionMode!==undefined&&(q.prescriptionMode!=='review_catalog_prescription'||
                    !q.reviewedTiming||
                    !int(q.reviewedTiming.activeSeconds,1,600)||!int(q.reviewedTiming.setupSeconds,0,7200)))||
                (q.prescriptionMode===undefined&&(q.reviewedTiming!==undefined||q.reviewedRestSeconds!==undefined))||
                (q.reviewedRestSeconds!==undefined&&!int(q.reviewedRestSeconds,1,300))||
                !key(q.exerciseId)||(q.replaceRecordedExerciseId!==undefined&&
                    (!key(q.replaceRecordedExerciseId)||q.replaceRecordedExerciseId===q.exerciseId))||workspace.activeWorkout&&workspace.activeWorkout.status!=='finished')
                return fail('INVALID_SWAP_SCOPE_OR_ACTIVE_WORKOUT');
            const reviews=[];
            for(const weekId of ids){
                const old=source.weeks.find(w=>w.id===weekId);
                const day=constructionInput.phases?.find(p=>p.id===old?.blockId)?.days?.find(d=>d.id===q.dayId);
                if(!day||old?.constructionLimits?.schemaVersion!==1||!old.constructionLimits.swapPolicy||old.audit?.status!=='pass')
                    return fail('SWAP_ORIGINAL_CONSTRAINTS_REQUIRED',weekId);
                if(q.replaceRecordedExerciseId!==undefined&&
                    !canReplaceRecordedSwap(old.sessions.find(s=>s.dayId===q.dayId)?.exercises.find(e=>e.slotId===q.slotId),
                        old,q.replaceRecordedExerciseId))
                    return fail('RECORDED_SWAP_CHOICE_REQUIRED',weekId);
                const evidence=reviewExerciseAlternatives({workspace,planId:source.id,weekId,dayId:q.dayId,
                    slotId:q.slotId,catalog:constructionInput.catalog,
                    equipment:day.equipmentOverride??constructionInput.equipment,
                    allowBodyweight:constructionInput.allowBodyweight,excludedExerciseIds:constructionInput.excludedExerciseIds,
                    bindings:q.bindings??[],asOf:q.asOf,replaceRecordedExerciseId:q.replaceRecordedExerciseId,prescriptionMode:q.prescriptionMode,
                    reviewedRestSeconds:q.reviewedRestSeconds});
                const chosen=evidence.candidates?.find(c=>c.exerciseId===q.exerciseId);
                if(evidence.status!=='swap_review_ready'||!chosen||chosen.history.status==='discomfort_review')
                    return fail('ELIGIBLE_SWAP_REVIEW_REQUIRED',evidence);
                if(reviews.length&&reviews[0].sourceExerciseId!==evidence.sourceExerciseId)
                    return fail('SWAP_SOURCE_EXERCISE_MISMATCH',weekId);
                reviews.push(evidence);
            }
            swapEvidence=q.weekIds===undefined?reviews[0]:{status:'swap_review_ready',weekIds:[...ids],reviews};
        }else if(request.exerciseSwap!==undefined)return fail('INVALID_SWAP_SCOPE');
        delete constructionInput.predecessorWeek;
        delete constructionInput.retentionWeeks;delete constructionInput.lockedWeeks;
        delete constructionInput.retainProtectedPredecessor;delete constructionInput.retainExactMaintenancePredecessor;delete constructionInput.carryPairPredecessor;
        delete constructionInput.swapRetentionWeeks;
        // A compatible exact swap changes the movement, not the existing
        // prescription metadata (including its rep-range provenance).
        // Reserve the reviewed replacement before independent construction,
        // for both first-time and recorded swaps. Eligibility, time/stock,
        // protected rows, unrelated rows and all ledger constraints remain
        // subject to the same final exact audit. Catalog-adapted swaps use
        // their existing separately reviewed prescription path.
        if(swapEvidence&&request.exerciseSwap.prescriptionMode===undefined){
            const q=request.exerciseSwap,scope=new Set(request.scopeWeekIds);
            constructionInput.swapRetentionWeeks=source.weeks.map(old=>{
                if(!scope.has(old.id))return null;
                const row=bySlot(old)?.get(q.slotId),phase=constructionInput.phases.find(p=>p.id===old.blockId);
                const visit=phase?.visits.find(v=>v.id===q.slotId),expected=expectedSwapRow(row,q,swapEvidence,old.id);
                if(!visit||!expected||visit.exerciseId!==q.exerciseId||visit.dayId!==row.dayId||
                    visit.role!==row.exercise.prescription.role||visit.activeSeconds!==row.exercise.activeSeconds||
                    visit.setupSeconds!==row.exercise.setupSeconds||visit.restSeconds!==row.exercise.prescription.restSeconds||
                    visit.requiredSets>row.exercise.sets||visit.maximumSets<row.exercise.sets||
                    visit.minimumVisitSets>row.exercise.sets||visit.techniqueType!==undefined||
                    visit.strengthStyle!==undefined||visit.percentage!==undefined||
                    (visit.reviewedRestSeconds!==undefined&&visit.reviewedRestSeconds!==row.exercise.prescription.restSeconds)||
                    (visit.progressionSelection!==undefined&&!same(visit.progressionSelection,row.exercise.prescription.progressionSelection??null)))
                    return null;
                return {...structuredClone(old),protectedSlotIds:[q.slotId],
                    sessions:old.sessions.map(d=>({...structuredClone(d),executionGroups:[],
                        exercises:d.dayId===row.dayId?[structuredClone(expected.exercise)]:[]}))};
            });
        }
        if(request.retentionMode!==undefined&&request.retentionMode!=='constructive')return fail('INVALID_RETENTION_MODE');
        // The automatic renewal template remains available for future
        // phase selection. Reconstruction alone maps it onto its actual
        // suffix and keeps the source's earlier prescriptions separate.
        const coverage=(isEdit||isCopy)&&request.construction.kind==='automatic'?
            reconstructionCoverage(source,constructionInput):null;
        if(coverage){
            const saved=await restoreSavedConstruction(source,constructionInput.catalog);
            if(saved.status!=='saved_construction_ready'||!same(saved.construction,request.construction)||
                workspace.activeWorkout||source.archivedBlocks?.length)
                return fail('EXACT_RENEWED_RECONSTRUCTION_RECIPE_REQUIRED');
            if(coverage.prefix.some(w=>w.status==='issued'))return fail('RENEWED_PREFIX_HAS_ISSUED_WORK');
            if(isEdit&&coverage.prefix.some(w=>w.status!=='completed'&&!request.scopeWeekIds?.includes(w.id)))
                return fail('RENEWED_PREFIX_SCOPE_REVIEW_REQUIRED');
        }
        // A finite personal rest edit is week-local. Verify its saved
        // recipe, then restore only its exact audited rest choice after
        // independent construction. Do not expand a non-suffix edit
        // into a constructive suffix or relax ordinary scope fences.
        const restWeeks=source?.weeks.filter(w=>w.sessions.some(s=>s.exercises.some(e=>e.prescription?.restAdjustment)))??[];
        const exactFiniteExplicitPersonalCopy=finitePersonalCopy&&source.constructionRecipe?.kind==='explicit';
        const personalRestRetention=!!((isEdit||exactFiniteExplicitPersonalCopy)&&source?.customCatalogSnapshots&&!source.archivedBlocks?.length&&restWeeks.length&&
            (!source.continuous||restWeeks.every(w=>continuousPersonalRestScope(source,w))));
        if(personalRestRetention){
            const saved=await restoreSavedConstruction(source,constructionInput.catalog);
            if(saved.status!=='saved_construction_ready'||!same(saved.construction,request.construction))
                return fail('EXACT_PERSONAL_REST_RECONSTRUCTION_REQUIRED');
        }
        // Exact recipe only: replay reviewed personal effort/range choices
        // without treating a week-local scope as a constructive suffix.
        const personalPrescriptionWeeks=source?.weeks.filter(w=>w.sessions.some(s=>s.exercises.some(e=>e.exerciseId.startsWith('custom:')&&
            e.reviewedPrescription?.policyVersion==='reviewed-program-prescription-v1')))??[];
        const originalContinuousMethodScope=source?.continuous&&personalPrescriptionWeeks.length&&
            personalPrescriptionWeeks.every(w=>continuousPersonalRestScope(source,w)&&w.sessions.every(s=>s.exercises.every(e=>
                !e.exerciseId.startsWith('custom:')||!e.reviewedPrescription||
                (['double','dynamic'].includes(e.reviewedPrescription.method)&&
                    e.reviewedPrescription.method===e.prescription.progressionMethod&&
                    w.protectedSlotIds?.includes(e.slotId)&&w.exerciseSwapSelections?.some(x=>
                        x.policyVersion==='exercise-swap-selection-v1'&&x.slotId===e.slotId&&x.exerciseId===e.exerciseId)&&
                    (!e.prescription.restAdjustment||validReviewedPersonalMethodRest(w,e))&&!s.executionGroups?.some(g=>g.optionIds.includes(e.slotId))))));
        const personalPrescriptionRetention=!!((isEdit||exactFiniteExplicitPersonalCopy)&&source?.customCatalogSnapshots&&(!source.continuous||originalContinuousMethodScope)&&
            !source.archivedBlocks?.length&&!source.futureBlockIntent&&personalPrescriptionWeeks.length);
        if(personalPrescriptionRetention){
            const saved=await restoreSavedConstruction(source,constructionInput.catalog);
            if(saved.status!=='saved_construction_ready'||!same(saved.construction,request.construction))
                return fail('EXACT_PERSONAL_PRESCRIPTION_RECONSTRUCTION_REQUIRED');
        }
        // For a pristine finite automatic personal copy, replay the
        // original reviewed recipe rather than reserving every historical
        // row as a new constructive allocation constraint. Reservation
        // can change the solver path and falsely strand an otherwise
        // feasible muscle minimum. Final equality of every executable,
        // audit and selection remains mandatory for this exact copy.
        const exactAutomaticPersonalCopy=finitePersonalCopy&&automaticPersonalCopy;
        const constructive=request.retentionMode==='constructive'||!!coverage;
        if(constructive&&!exactAutomaticPersonalCopy){
            if(!isEdit&&!isCopy)return fail('RETENTION_OPERATION_UNSUPPORTED');
            if(isEdit){
                const scope=request.scopeWeekIds;
                if(!Array.isArray(scope)||!scope.length||new Set(scope).size!==scope.length||
                    scope.some(id=>!source.weeks.some(w=>w.id===id&&w.status==='planned')))
                    return fail('INVALID_OR_LOCKED_SCOPE');
                const first=source.weeks.findIndex(w=>scope.includes(w.id));
                if(source.weeks.slice(first).some(w=>!scope.includes(w.id)))return fail('CONSTRUCTIVE_SCOPE_MUST_BE_SUFFIX');
                constructionInput.lockedWeeks=source.weeks.map((w,i)=>i<first?w:null);
                const changes=mainLiftChanges(source.constructionRecipe,constructionInput);
                constructionInput.retentionWeeks=source.weeks.map((w,i)=>i>=first?withMainLifts(w,changes):null);
            }else constructionInput.retentionWeeks=source.weeks;
        }
        // The generator has no visit for a manual relocation or deletion.
        // Use the edited week as the actual predecessor for the next week.
        const heldLiftWeeks=new Set();
        if(!coverage&&['refresh','optimize'].includes(op)&&source?.edits?.some(e=>e.operation==='edit_plan_lifts')){
            for(const e of source.edits)if(e.operation==='edit_plan_lifts'){
                for(const id of e.intent?.weekIds??[])heldLiftWeeks.add(id);
                if(!e.intent?.weekIds)for(const step of e.steps)if(step.p[0]==='weeks'&&source.weeks[step.p[1]])
                    heldLiftWeeks.add(source.weeks[step.p[1]].id);
            }
            constructionInput.lockedWeeks=source.weeks.map((w,i)=>heldLiftWeeks.has(w.id)?w:constructionInput.lockedWeeks?.[i]??null);
        }
        if(op==='advance_continuous'){
            const exit=source.weeks.at(-1),first=constructionInput.phases?.[0];
            if(exit.phase==='recovery'){
                if(first?.phase==='recovery')return fail('CONSECUTIVE_RECOVERY_REQUIRES_SEPARATE_REVIEW');
                const baseline=planWeekHistory(source).findLast(w=>w.status==='completed'&&w.phase!=='recovery');
                if(!baseline)return fail('PRODUCTIVE_PREDECESSOR_REQUIRED');
                constructionInput.predecessorWeek=baseline;
            }else if(phaseSelection?.fromPhase==='peak'&&phaseSelection.nextPhase!=='peak'){
                // The completed taper is evidence of readiness, not a
                // new dose or roster baseline. Restore the reviewed
                // pre-peak productive prescription through the same
                // constructive continuity authority used for all cycles.
                const baseline=planWeekHistory(source).find(w=>w.id===phaseSelection.productiveAnchorWeekId);
                if(!baseline||baseline.status!=='completed'||['peak','recovery'].includes(baseline.phase))
                    return fail('PRE_PEAK_PRODUCTIVE_BASELINE_REQUIRED');
                // A native fixed terminal peak converted to Coach must
                // prove its productive source as well as the taper window.
                // Do not infer the productive dose from a recipe alone.
                if(source.constructionRecipe?.kind==='automatic'&&source.constructionRecipe.input.phases.at(-1)?.id===exit.blockId&&source.calendar){
                    const saved=await restoreSavedConstruction(source,constructionInput.catalog);
                    if(saved.status!=='saved_construction_ready')return fail('EXACT_TERMINAL_PEAK_PRODUCTIVE_RECIPE_REQUIRED',saved.reason);
                    const problem=await exactOrdinaryMaintenanceEvidence(workspace,source,[baseline,...source.weeks.slice(-2)]);
                    if(problem)return fail('EXACT_TERMINAL_PEAK_PRODUCTIVE_EVIDENCE_REQUIRED',problem);
                }
                constructionInput.predecessorWeek=baseline;
            }else constructionInput.predecessorWeek=exit;
            if(phaseSelection&&constructionInput.predecessorWeek.sessions.some(s=>s.executionGroups?.length))
                constructionInput.carryPairPredecessor=true;
            // An observed same-phase adaptation must reserve the complete
            // protected predecessor rows before construction. Never trust a
            // caller-supplied retention source or bypass final protection.
            if(customPhaseAction&&phaseSelection?.fromPhase==='hypertrophy_accumulation'&&phaseSelection.nextPhase==='hypertrophy_accumulation')
                constructionInput.retainProtectedPredecessor=true;
            if(adaptation&&first?.phase===constructionInput.predecessorWeek.phase){
                constructionInput.retainProtectedPredecessor=true;
                if(customScope.snapshots&&['review_maintain_structure','review_productive_restoration','review_evidence_maintenance'].includes(adaptation.action)||
                    adaptation.action==='review_productive_restoration'&&derivedRecovery&&
                    exit.coachRecoveryDecision?.temporaryAccessoryOmissions?.length||
                    // An explicitly reviewed evidence week after native
                    // recovery cannot change any productive prescription.
                    // Reserve the actual restored rows, not a new forecast.
                    adaptation.action==='review_evidence_maintenance'&&hasAdvancedDoseControls(source.preferences)&&
                    exit.coachRecoveryDecision?.action==='review_productive_restoration'&&
                    exit.coachRecoveryDecision.nativeReplay)
                    constructionInput.retainExactMaintenancePredecessor=true;
            }
        }
        if(coverage){
            // Retention arrays are local to the round's compiled phases;
            // full-history indices are restored only after its audit.
            if(constructionInput.lockedWeeks)constructionInput.lockedWeeks=constructionInput.lockedWeeks.slice(coverage.offset);
            constructionInput.retentionWeeks=constructionInput.retentionWeeks.slice(coverage.offset);
            const baseline=coverage.prefix.findLast(w=>!['peak','recovery'].includes(w.phase))??coverage.prefix.at(-1);
            constructionInput.predecessorWeek=baseline;
            // Earlier rounds keep the exact original audited prescriptions.
            // Copies must not carry completion/coach evidence to a new plan.
            for(const w of coverage.prefix){
                const audit=auditFixedSwapWeek(w,constructionInput.catalog);
                const normalized=a=>a?{...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>order(x.id,y.id))}:null;
                if(!audit||audit.status!=='pass'||!same(normalized(audit),normalized(w.audit)))
                    return fail('RENEWED_PREFIX_AUDIT_REQUIRED',w.id);
                if(isCopy&&(w.futureIntentDecision||w.coachPhaseDecision||w.coachRecoveryDecision||w.coachMaintenanceDecision||w.accessoryRecoverySlotIds?.length||
                    w.sessions.some(s=>s.exercises.some(e=>e.prescription?.legacyPercentageReference||
                        e.prescription?.percentageProtocol||e.prescription?.legacyAdvancedProgression))))
                    return fail('RENEWED_PREFIX_COPY_PROTOCOL_REVIEW_REQUIRED',w.id);
            }
        }
        const personalStrength=customPhaseAction&&source.preferences.goal==='powerbuilding'&&phaseSelection&&
            phaseSelection.fromPhase!==phaseSelection.nextPhase?{weeks:phaseSelection.weeks,catalog:constructionInput.catalog}:null;
        // Register I11 and I37: Refresh or Optimize of an approved automatic
        // plan with no training done yet (so no new evidence) and no new
        // settings rebuilds its saved recipe
        // first, exactly as creation built it (constrained review included).
        // When that reproduces every approved week, the plan is unchanged.
        // Rebuilding with retention instead took a different construction
        // path and silently added sets on each Refresh (B076, B077) or
        // failed with MINIMUM_DOSE_UNRESOLVED (G10, G63, G64).
        let result=null;
        if((op==='refresh'||op==='optimize')&&source&&!coverage&&request.construction.kind==='automatic'&&
            source.weeks.every(w=>w.status==='planned')&&
            constructionInput.reviewedTopologyEdits===undefined&&!personalStrength&&!exactAutomaticPersonalCopy){
            const {retentionWeeks,lockedWeeks,swapRetentionWeeks,...recipe}=constructionInput;
            await planAhead(recipe,{allowConstrainedReview:true});
            const baseline=planAutomaticCycle(recipe,{allowConstrainedReview:true});
            // Creation pairs the generated weeks afterwards; do the same.
            const pairing=source.preferences.automaticPairing;
            const weeks=baseline.proposal?.weeks?.map(w=>['ordered_sequence','superset'].includes(pairing)?
                reviewGeneratedPairs(w,constructionInput.catalog,pairing)??w:w);
            if(baseline.status==='cycle_constructed_for_review'&&weeks?.length===source.weeks.length&&
                source.weeks.every((w,i)=>same(executable(w),executable(weeks[i]))))
                result={...baseline,proposal:{...baseline.proposal,weeks}};
        }
        const buildOptions={allowConstrainedReview:exactAutomaticPersonalCopy||!source&&['create_program','create_cycle','create_continuous'].includes(op),
            ...(personalStrength?{personalPhaseSource:constructionInput.predecessorWeek}:{})};
        if(!result&&request.construction.kind==='automatic')
            await(constructionInput.reviewedTopologyEdits!==undefined?topologyAhead(constructionInput):planAhead(constructionInput,buildOptions));
        result??=request.construction.kind==='automatic'?
            constructionInput.reviewedTopologyEdits!==undefined?rebuildReviewedAutomaticTopology(constructionInput):
            planAutomaticCycle(constructionInput,buildOptions):planCycle(constructionInput);
        if(result.status!=='cycle_constructed_for_review')return fail('CONSTRUCTION_UNRESOLVED',result);
        const weeks=coverage?[...coverage.prefix.map(w=>({...structuredClone(w),historicalSource:true})),
            ...result.proposal.weeks.map(w=>({...w,absoluteWeek:w.absoluteWeek+coverage.offset}))]:result.proposal.weeks;
        if(weeks.some(w=>(!w.historicalSource&&(w.prescriptionStatus!=='prescribed_for_review'||w.audit.status!=='pass'))||!bySlot(w)))
            return fail('EXECUTABLE_AUDIT_REQUIRED');
        if(effortContext&&request.coachAction===undefined&&request.construction.kind==='explicit'){
            // Explicit templates may preserve the context, but may not
            // silently remove it from automatic, non-protected work.
            if(contexts.some(c=>!same(c,effortContext))||weeks.some(w=>!w.historicalSource&&w.sessions.some(s=>
                s.exercises.some(e=>!manual(e)&&!same(e.prescription.effortContext??null,effortContext)))))
                return fail('AUTOMATIC_EFFORT_PREFERENCE_MISMATCH');
        }
        if(op==='advance_continuous'){
            const priorWeeks=planWeekHistory(source),offset=priorWeeks.length;
            if(weeks.some(w=>priorWeeks.some(old=>old.blockId===w.blockId)))
                return fail('CONTINUOUS_BLOCK_ID_CONFLICT');
            const appended=weeks.map((w,i)=>({...structuredClone(w),absoluteWeek:offset+i+1,
                id:id+':week:'+(offset+i+1),status:'planned',protectedSlotIds:[]}));
            const reviewedPairDoseChange=phaseSelection&&constructionInput.carryPairPredecessor===true?'phase':
                ['review_recovery_week','review_productive_restoration'].includes(adaptation?.action);
            const recoveryExit=source.weeks.at(-1);
            const previousOmissions=recoveryExit.coachRecoveryDecision?.temporaryAccessoryOmissions;
            const restoringOmissions=adaptation?.action==='review_productive_restoration'&&previousOmissions!==undefined;
            const temporaryRecovery=omissionReview?{productive:recoveryExit,omissions:adaptation?.temporaryAccessoryOmissions}:
                restoringOmissions?{productive:constructionInput.predecessorWeek,omissions:previousOmissions}:null;
            if(temporaryRecovery){
                const {productive,omissions}=temporaryRecovery;
                if(!derivedRecovery||appended.length!==1||!validTemporaryRecoveryRoster(productive,
                    omissionReview?appended[0]:recoveryExit,omissions)||
                    (omissionReview&&!same(omissions,derivedRecovery.omissions))||
                    (restoringOmissions&&(!recoveryExit.coachRecoveryDecision.nativeReplay||
                        !same(appended[0].sessions,productive.sessions)||
                        appended[0].audit.workingSets!==productive.audit.workingSets||
                        !same(appended[0].audit.ledgers.map(t=>[t.id,t.actual]).sort((a,b)=>order(a[0],b[0])),
                            productive.audit.ledgers.map(t=>[t.id,t.actual]).sort((a,b)=>order(a[0],b[0]))))))
                    return fail('EXACT_TEMPORARY_RECOVERY_ROSTER_REQUIRED',{
                        validRoster:validTemporaryRecoveryRoster(productive,omissionReview?appended[0]:recoveryExit,omissions),
                        hasNativeReplay:!!recoveryExit.coachRecoveryDecision?.nativeReplay,
                        sessionsExact:same(appended[0].sessions,productive.sessions),
                        sets:[appended[0].audit.workingSets,productive.audit.workingSets],
                        ledgerExact:same(appended[0].audit.ledgers.map(t=>[t.id,t.actual]).sort((a,b)=>order(a[0],b[0])),
                            productive.audit.ledgers.map(t=>[t.id,t.actual]).sort((a,b)=>order(a[0],b[0]))) });
            }
            const transition=reviewContinuousTransition({configuration:source.continuous,
                previous:recoveryExit,weeks:appended,userDirectedChanges:request.userDirectedChanges??[],reviewedPairDoseChange,
                ...(temporaryRecovery?{temporaryRecovery}:{})});
            if(transition.status!=='continuous_transition_ready')return fail(transition.reason,transition.detail);
            if(adaptation){
                if(appended.some(w=>w.audit.workingSets!==adaptation.proposedSets))return fail('ADAPTATION_DOSE_MISMATCH');
                if(adaptation.volumeExperiment){
                    const baseline=constructionInput.predecessorWeek,chosen=adaptation.volumeExperiment.selectedSlotId;
                    const reverse=adaptation.volumeExperiment.disposition==='reverse',delta=reverse?-1:1;
                    if(appended.length!==1||!baseline?.audit||baseline.audit.status!=='pass')return fail('EXPERIMENT_BASELINE_AUDIT_REQUIRED');
                    const a=bySlot(baseline),b=bySlot(appended[0]);
                    if(!a||!b||a.size!==b.size||[...a].some(([id,row])=>!b.has(id)||
                        !same({...row,exercise:{...row.exercise,sets:row.exercise.sets+(id===chosen?delta:0)}},b.get(id))))
                        return fail('EXPERIMENT_CHANGED_OTHER_PROGRAMMING');
                    const before=baseline.audit.ledgers,after=new Map(appended[0].audit.ledgers.map(t=>[t.id,t]));
                    if(before.some(t=>!after.has(t.id)||after.get(t.id).max>t.max||after.get(t.id).actual>t.max||after.get(t.id).actual<t.min))
                        return fail('EXPERIMENT_BASELINE_LEDGER_CONFLICT');
                    const exp=adaptation.volumeExperiment;
                    const c=exp.candidates.find(v=>v.slotId===chosen);
                    if(reverse){
                        appended[0].volumeExperimentResolution={policyVersion:exp.policyVersion,experimentWeekId:exp.experimentWeekId,
                            disposition:'reverse',target:exp.target,slotId:c.slotId,beforeSets:c.before,afterSets:c.after,outcome:exp.outcome.outcome};
                    }else{
                    const baselineMilliSets=exp.observation.comparableDirectMilliSets.at(-1);
                    appended[0].volumeExperiment={policyVersion:exp.policyVersion,target:exp.target,
                        baselineWeekId:exp.baselineWeekId,baselineWeekIds:[...exp.baselineWeekIds],
                        slotId:c.slotId,dayId:c.dayId,exerciseId:c.exerciseId,beforeSets:c.before,afterSets:c.after,
                        baselineMilliSets,proposedMilliSets:baselineMilliSets+1000};
                    }
                    transition.volumeExperimentRequest=structuredClone(request);
                }
                if(adaptation.amplifierSuspension){
                    const review=adaptation.amplifierSuspension,baseline=source.weeks.at(-1),a=bySlot(baseline);
                    for(const week of appended){
                        const b=bySlot(week);
                        if(!a||!b||a.size!==b.size||[...a].some(([id,old])=>{
                            const next=b.get(id);
                            if(!next||old.dayId!==next.dayId||old.exercise.exerciseId!==next.exercise.exerciseId||
                                old.exercise.sets!==next.exercise.sets)return true;
                            const p=old.exercise.prescription,q=next.exercise.prescription;
                            if(id===review.slotId)return !!q.advancedTechnique||!!q.techniqueContext;
                            return !same(p.advancedTechnique??null,q.advancedTechnique??null)||
                                !same(p.techniqueContext??null,q.techniqueContext??null);
                        }))return fail('AMPLIFIER_SUSPENSION_CHANGED_OTHER_PROGRAMMING');
                        week.amplifierSuspension={policyVersion:review.policyVersion,sourceWeekId:review.weekId,
                            dayId:review.dayId,slotId:review.slotId,exerciseId:review.exerciseId,type:review.type,
                            receiptIds:[...review.receiptIds],reason:review.reason,protocol:structuredClone(review.protocol),
                            context:structuredClone(review.context)};
                    }
                    transition.amplifierSuspensionRequest=structuredClone(request);
                }
                if(adaptation.amplifierRestoration){
                    const review=adaptation.amplifierRestoration,baseline=source.weeks.at(-1),a=bySlot(baseline);
                    for(const week of appended){
                        const b=bySlot(week);
                        if(!a||!b||a.size!==b.size||[...a].some(([id,old])=>{
                            const next=b.get(id);
                            if(!next||old.dayId!==next.dayId||old.exercise.exerciseId!==next.exercise.exerciseId||
                                old.exercise.sets!==next.exercise.sets)return true;
                            const p=old.exercise.prescription,q=next.exercise.prescription;
                            if(id===review.slotId)return !same(q.advancedTechnique??null,review.protocol)||
                                !same(q.techniqueContext??null,review.context);
                            return !same(p.advancedTechnique??null,q.advancedTechnique??null)||
                                !same(p.techniqueContext??null,q.techniqueContext??null);
                        }))return fail('AMPLIFIER_RESTORATION_CHANGED_OTHER_PROGRAMMING');
                        week.amplifierRestoration={policyVersion:review.policyVersion,suspensionWeekId:review.suspensionWeekId,
                            dayId:review.dayId,slotId:review.slotId,exerciseId:review.exerciseId,type:review.type,
                            receiptIds:[...review.receiptIds]};
                    }
                    transition.amplifierRestorationRequest=structuredClone(request);
                }
                if(adaptation.recoveryAmplifierSuspensions?.length){
                    const baseline=constructionInput.predecessorWeek,a=bySlot(baseline),holds=adaptation.recoveryAmplifierSuspensions;
                    for(const week of appended){
                        const b=bySlot(week);
                        if(!a||!b||a.size!==b.size||[...a].some(([id,old])=>{
                            const next=b.get(id);
                            if(!next||old.dayId!==next.dayId||old.exercise.exerciseId!==next.exercise.exerciseId||
                                old.exercise.sets!==next.exercise.sets)return true;
                            const p=old.exercise.prescription,q=next.exercise.prescription;
                            if(holds.some(h=>h.slotId===id&&h.dayId===old.dayId))
                                return !!q.advancedTechnique||!!q.techniqueContext;
                            return !same(p.advancedTechnique??null,q.advancedTechnique??null)||
                                !same(p.techniqueContext??null,q.techniqueContext??null);
                        }))return fail('RECOVERY_AMPLIFIER_SUSPENSION_CHANGED_OTHER_PROGRAMMING');
                        week.recoveryAmplifierSuspensions=structuredClone(holds);
                    }
                    if(!derivedRecovery)transition.recoveryAmplifierSuspensionRequest=structuredClone(request);
                }
                transition.adaptation=adaptation;
                transition.observedAdaptationCertified=adaptation.action!=='review_evidence_maintenance';
                if(adaptation.action==='review_evidence_maintenance'){
                    const prior=source.weeks.at(-1);
                    if(appended.length!==1||appended[0].phase!==prior.phase||
                        !same(appended[0].sessions,prior.sessions)||
                        !same(appended[0].audit.ledgers.map(t=>[t.id,t.actual]),prior.audit.ledgers.map(t=>[t.id,t.actual])))
                        return fail('EVIDENCE_MAINTENANCE_CHANGED_PRODUCTIVE_PRESCRIPTION');
                    transition.evidenceMaintenanceRequest=structuredClone(request);
                }
                // Every native canonical maintenance decision needs exact
                // historical authority, including an unchanged FIRST round.
                // Receipt-only unscheduled histories retain their existing
                // structural path. Canonical paired maintenance qualifies
                // only when the entire executable grouping is unchanged;
                // custom and other specialized paths keep their authority.
                const baseline=source.weeks.at(-1);
                const evidenceBridge=adaptation.action==='review_evidence_maintenance'&&priorWeeks.length>=3&&
                    baseline.coachRecoveryDecision?.action==='review_productive_restoration'&&baseline.coachRecoveryDecision?.nativeReplay&&
                    priorWeeks.at(-2)?.phase==='recovery'&&priorWeeks.at(-2)?.coachRecoveryDecision?.nativeReplay&&
                    same(baseline.coachRecoveryDecision.evidenceWeekIds,priorWeeks.slice(-3,-1).map(w=>w.id));
                if((adaptation.action==='review_maintain_structure'||evidenceBridge)&&appended.length===1&&source.constructionRecipe&&
                    (!source.customCatalogSnapshots||independentRenewal)&&!source.legacyContinuousRehearsal&&
                    !source.peakEvent&&!source.legacyPercentageMigration&&!adaptation.volumeExperiment&&!adaptation.amplifierSuspension&&
                    !adaptation.amplifierRestoration&&!adaptation.recoveryAmplifierSuspensions?.length&&
                    !request.userDirectedChanges?.length&&priorWeeks.length>=2&&
                    (evidenceBridge||priorWeeks.slice(-2).every(w=>w.phase===baseline.phase))&&!['peak','recovery'].includes(baseline.phase)&&
                    (!!source.calendar||!same(appended[0].sessions,baseline.sessions)||baseline.coachMaintenanceDecision!==undefined)&&
                    exactMaintenanceGroups(baseline,appended[0])&&
                    [baseline,appended[0]].every(w=>w.sessions.every(s=>s.exercises.every(e=>
                        !e.prescription.percentageProtocol&&!e.prescription.strengthScheme&&!e.prescription.straightCurve&&
                        !(e.prescription.advancedTechnique&&e.prescription.techniqueContext?.source!=='automatic')&&!e.prescription.legacyAdvancedProgression&&!e.prescription.legacyPercentageReference&&
                        !e.prescription.legacyEffortProfile&&!e.prescription.manualRirRange)))){
                    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
                    const inputs=await deriveBrowserRenewalInputs(source,constructionInput.catalog,appended[0].blockId);
                    if(inputs.status==='renewal_inputs_ready'&&same(inputs.templates[adaptation.action],request.construction)){
                        const evidenceProblem=await exactOrdinaryMaintenanceEvidence(workspace,source,priorWeeks.slice(evidenceBridge?-3:-2));
                        if(evidenceProblem)return fail('COACH_MAINTENANCE_ACTUAL_EVIDENCE_REQUIRED',evidenceProblem);
                        appended[0].coachMaintenanceDecision={policyVersion:'coach-maintenance-decision-v1',action:adaptation.action,
                            sourceWeekId:baseline.id,sourcePlanRevision:source.revision,evidenceWeekIds:priorWeeks.slice(evidenceBridge?-1:-2).map(w=>w.id),
                            asOf:request.asOf,sourceRecipeFingerprint:await fingerprint(source.constructionRecipe),
                            templateFingerprint:await fingerprint(request.construction),
                            // Keep pre-existing unarchived decision bytes compatible.
                            ...((source.archivedBlocks?.length||source.weeks.length+appended.length>ACTIVE_WEEK_LIMIT)?{
                                sourceActiveFirstWeekId:source.weeks[0].id,
                                sourceHistoryLayoutFingerprint:await fingerprint(maintenanceHistoryLayout(source))}:{})};
                        transition.coachMaintenanceRequest=structuredClone(request);
                    }
                }
                // Maintenance has independent experiment and amplifier
                // provenance. Recovery/reduction/return decisions depend
                // on the entire immediate two-week training window.
                if(!['review_maintain_structure','review_evidence_maintenance'].includes(adaptation.action)){
                    appended[0].coachRecoveryDecision={policyVersion:'coach-recovery-decision-v1',
                        action:adaptation.action,sourceWeekId:source.weeks.at(-1).id,
                        evidenceWeekIds:priorWeeks.slice(-2).map(w=>w.id),
                        fromPhase:source.weeks.at(-1).phase,nextPhase:appended[0].phase,
                        asOf:request.asOf,
                        ...(omissionReview?{temporaryAccessoryOmissions:structuredClone(temporaryRecovery.omissions)}:{}),
                        ...(restoringOmissions?{restoredTemporaryAccessoryOmissions:structuredClone(temporaryRecovery.omissions)}:{})};
                    // Native canonical constraints are independently derivable
                    // from the exact historical recipe. Do not bless arbitrary
                    // caller templates or specialized recoveries. Retain the
                    // exact pre-append layout if rolling history is involved.
                    if(derivedRecovery&&appended.length===1&&source.constructionRecipe&&source.calendar&&
                        !source.customCatalogSnapshots&&!source.legacyContinuousRehearsal&&
                        !source.legacyPercentageMigration&&!source.peakEvent&&!adaptation.recoveryAmplifierSuspensions?.length&&
                        !adaptation.amplifierSuspension&&!adaptation.amplifierRestoration&&
                        // A Builder amplifier (automatic source) comes from the same
                        // recipe, so the replay rebuilds it; any other technique doesn't.
                        [...priorWeeks.slice(-2),appended[0]].every(w=>w.sessions.every(s=>s.exercises.every(e=>
                            !(e.prescription.advancedTechnique&&e.prescription.techniqueContext?.source!=='automatic')&&!e.prescription.percentageProtocol&&!e.prescription.strengthScheme&&
                            !e.prescription.straightCurve&&!e.prescription.legacyAdvancedProgression&&!e.prescription.legacyPercentageReference&&
                            !e.prescription.legacyEffortProfile&&!e.prescription.manualRirRange)))){
                        const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
                        const inputs=await deriveBrowserRenewalInputs(source,constructionInput.catalog,appended[0].blockId);
                        const expected=adaptation.action==='review_productive_restoration'?inputs.restorationConstraints:inputs.recoveryConstraints;
                        const actual=request.restorationConstraints??request.recoveryConstraints;
                        if(inputs.status==='renewal_inputs_ready'&&same(expected,actual)){
                            const saved=await restoreFutureIntentRecipe(source,constructionInput.catalog,{allowRecoveryTail:true});
                            if(saved.status==='saved_construction_ready'){
                                const issue=await exactOrdinaryMaintenanceEvidence(workspace,source,priorWeeks.slice(-2));
                                if(issue)return fail('NATIVE_RECOVERY_ACTUAL_EVIDENCE_REQUIRED',issue);
                                appended[0].coachRecoveryDecision.nativeReplay={sourcePlanRevision:source.revision,
                                    sourceRecipeFingerprint:await fingerprint(source.constructionRecipe),constraintsFingerprint:await fingerprint(expected),
                                    ...((source.archivedBlocks?.length||source.weeks.length+appended.length>ACTIVE_WEEK_LIMIT)?{
                                        sourceActiveFirstWeekId:source.weeks[0].id,sourceHistoryLayoutFingerprint:await fingerprint(maintenanceHistoryLayout(source))}:{})};
                            }
                        }
                    }
                    // Independent recovery/restoration also binds the original
                    // reviewed recipe and exact constraints. Its custom
                    // reconstruction path replays the historical boundary,
                    // rather than treating it as an ordinary productive round.
                    if(independentRenewal&&derivedRecovery){
                        if(appended.length!==1||!source.constructionRecipe)
                            return fail('EXACT_INDEPENDENT_RECOVERY_DECISION_REQUIRED');
                        appended[0].coachRecoveryDecision.nativeReplay={
                            sourcePlanRevision:source.revision,
                            sourceRecipeFingerprint:await fingerprint(source.constructionRecipe),
                            constraintsFingerprint:await fingerprint(request.restorationConstraints??request.recoveryConstraints)};
                    }
                    if(!derivedRecovery)transition.coachRecoveryRequest=structuredClone(request);
                }
            }
            if(phaseSelection){
                const checked=auditCoachPhase(appended,phaseSelection,constructionInput.predecessorWeek);
                if(checked.status==='phase_audit_pass')
                    phaseSelection={...phaseSelection,productiveDoseBaselineWeekId:constructionInput.predecessorWeek.id};
                if(checked.status!=='phase_audit_pass')return fail('COACH_PHASE_AUDIT_UNRESOLVED',checked);
                transition.phaseSelection=phaseSelection;
                transition.observedAdaptationCertified=true;
                // Persist the exact completed evidence window on the first
                // appended week. It survives archival, but is not a claim
                // that a copied plan owns the source's actuals.
                appended[0].coachPhaseDecision={policyVersion:'coach-phase-decision-v1',
                    sourceWeekId:phaseSelection.sourceWeekId,
                    evidenceWeekIds:phaseSelection.assessment.evidence.map(e=>e.weekId),
                    fromPhase:phaseSelection.fromPhase,nextPhase:phaseSelection.nextPhase,
                    asOf:request.asOf};
                // Bind only the exact browser-derived phase template and
                // actual completed evidence. Existing explicit/legacy and
                // custom phase authorities remain independent.
                if(source.constructionRecipe?.kind==='automatic'&&source.calendar&&
                    !source.customCatalogSnapshots&&!source.archivedBlocks?.length&&source.weeks.length+appended.length<=ACTIVE_WEEK_LIMIT&&
                    !source.legacyContinuousRehearsal&&!source.legacyPercentageMigration&&!source.legacyQueuedRenewal&&!source.peakEvent){
                    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
                    const inputs=await deriveBrowserRenewalInputs(source,constructionInput.catalog,appended[0].blockId);
                    if(inputs.status==='renewal_inputs_ready'&&same(inputs.templates.review_next_phase,request.construction)){
                        const saved=await restoreFutureIntentRecipe(source,constructionInput.catalog,{allowRecoveryTail:true});
                        if(saved.status==='saved_construction_ready'&&!(await exactOrdinaryMaintenanceEvidence(workspace,source,priorWeeks.slice(-2)))){
                            appended[0].coachPhaseDecision.nativeReplay={sourcePlanRevision:source.revision,
                                sourceRecipeFingerprint:await fingerprint(source.constructionRecipe),templateFingerprint:await fingerprint(request.construction)};
                        }
                    }
                }
                transition.coachPhaseRequest=structuredClone(request);
            }
            // Preserve explicit protected choices. A source-bound global
            // progression preference remains exact in every new row, but
            // must not freeze all phase-specific dose, effort or exercise
            // selection. Exact approval replays this same distinction.
            const queuedMethod=await queuedPhaseMethodPreference(workspace,source,constructionInput,phaseSelection,appended);
            if(queuedMethod)transition.queuedPhaseMethodPreference={method:queuedMethod,
                sourceQueueFingerprint:source.legacyQueuedRenewal.sourceQueueFingerprint,
                preservesExplicitSlotLocks:true};
            for(const w of appended){
                const prior=source.weeks.at(-1),baseline=constructionInput.predecessorWeek;
                // A peak-exit personal prescription must match the verified
                // productive baseline, not the taper. Preserve every other
                // protected row from the peak exit through the normal gate.
                const conflict=reviewedPersonalPhaseProtection(prior,baseline,w,source.weeks,constructionInput.catalog,
                    queuedMethod,reviewedPairDoseChange,customRecoveryAction,personalStrength);
                if(conflict)return fail('PROTECTED_PROGRAMMING_CHANGED',{week:w.id,conflict});
                w.protectedSlotIds=[...new Set([...protectedSlots(prior,queuedMethod),...protectedSlots(baseline,queuedMethod)])].sort(order);
                const selections=inheritedSwapSelections(w,baseline,prior);
                if(selections.length)w.exerciseSwapSelections=selections;
                // The protection check above already proves exact group identity
                // (or independently recompiled recovery timing). Carry the
                // reviewed origin, not a newly invented pair authorization.
                if(customScope.snapshots&&baseline.reviewedPairEdit===true&&w.sessions.some(s=>s.executionGroups?.length))
                    w.reviewedPairEdit=true;
            }
            const suspended=openAmplifierSuspensions(source),restored=adaptation?.amplifierRestoration;
            for(const week of appended)for(const day of week.sessions)for(const row of day.exercises){
                if(!row.prescription?.advancedTechnique)continue;
                const prior=suspended.find(a=>a.dayId===day.dayId&&a.exerciseId===row.exerciseId);
                if(prior&&!(restored?.suspensionWeekId===prior.suspensionWeekId&&restored.slotId===row.slotId&&
                    restored.dayId===day.dayId&&same(row.prescription.advancedTechnique,restored.protocol)))
                    return fail('AMPLIFIER_SUSPENSION_STILL_OPEN',{weekId:week.id,slotId:row.slotId,suspensionWeekId:prior.suspensionWeekId});
            }
            if(request.coachAction!==undefined&&appended.some(w=>w.sessions.some(d=>d.exercises.some(e=>e.prescription?.advancedTechnique)))){
                const reviewed=reviewExerciseEffectiveness({workspace,planId:source.id,asOf:request.asOf,
                    productiveBeforeRecovery:request.coachAction==='review_productive_restoration'});
                const carryoverWeeks=restored?appended.map(w=>({...w,sessions:w.sessions.map(d=>({...d,
                    exercises:d.exercises.filter(e=>!(d.dayId===restored.dayId&&e.slotId===restored.slotId&&
                        e.exerciseId===restored.exerciseId))}))})):appended;
                const amplifierCarryover=auditAmplifierCarryover(carryoverWeeks,reviewed);
                if(amplifierCarryover.status==='amplifier_carryover_review_required')
                    return fail('AMPLIFIER_CARRYOVER_REVIEW_REQUIRED',amplifierCarryover);
                transition.amplifierCarryover=amplifierCarryover;
            }
            const rolling=appendContinuousWeeks(source,appended);
            if(rolling.status!=='history_ready')return fail('CONTINUOUS_HISTORY_UNRESOLVED',rolling);
            if(derivedRecovery){
                transition.automaticRecovery=derivedRecovery.evidence;
                if(temporaryRecovery&&!appended[0].coachRecoveryDecision?.nativeReplay)return fail('TEMPORARY_RECOVERY_NATIVE_REPLAY_REQUIRED');
                transition.automaticRecoveryRequest={operation:op,expectedWorkspaceRevision:request.expectedWorkspaceRevision,
                    sourcePlanId:source.id,expectedPlanRevision:source.revision,targetPolicyVersion:request.targetPolicyVersion,
                    predecessorWeekId:request.predecessorWeekId,coachAction:request.coachAction,asOf:request.asOf,
                    ...(omissionReview?{reviewTemporaryAccessoryOmission:true}:{}),
                    ...(request.restorationConstraints!==undefined?{restorationConstraints:structuredClone(request.restorationConstraints)}:
                        {recoveryConstraints:structuredClone(request.recoveryConstraints)})};
            }
            transition.archive={archivedThisAppend:rolling.archivedThisAppend,totalWeeks:rolling.totalWeeks};
            if(preferences.allowSupersets===true&&constructionInput.allowSupersets===true)
                transition.supersetAdvisory=reviewSupersetOpportunities(appended,constructionInput.catalog,{allowSupersets:true});
            const next={...structuredClone(source),
                revision:source.revision+1,policyVersion:request.targetPolicyVersion,
                weeks:rolling.weeks,...(rolling.archivedBlocks.length?{archivedBlocks:rolling.archivedBlocks}:{})};
            const calendar=extendCalendar(source,next);
            if(calendar.status!=='calendar_ready')return fail('CONTINUOUS_CALENDAR_UNRESOLVED',calendar);
            if(calendar.calendar!==undefined){next.calendar=calendar.calendar;transition.calendarChanges=calendar.changes;}
            if(customScope.snapshots){
                // Retain the original authored construction intent and
                // bind the exact appended execution. Renewal derives its
                // next explicit template from the verified productive exit.
                const priorRecipe=await restoreSavedConstruction(source,constructionInput.catalog);
                const prior=constructionInput.predecessorWeek;
                const recovery=customRecoveryAction&&adaptation.action==='review_recovery_week';
                if(priorRecipe.status!=='saved_construction_ready'||!validPlannedCustomRows(next)||
                    !same(source.customCatalogSnapshots,next.customCatalogSnapshots)||
                    appended.some(w=>!same(w.protectedSlotIds,prior.protectedSlotIds)||(!recovery&&!customPhaseAction&&(!same(w.sessions,prior.sessions)||
                        w.audit.workingSets!==prior.audit.workingSets||
                        !same(w.audit.ledgers.map(t=>[t.id,t.actual]).sort((a,b)=>order(a[0],b[0])),
                            prior.audit.ledgers.map(t=>[t.id,t.actual]).sort((a,b)=>order(a[0],b[0])))))))
                    return fail('CUSTOM_CONTINUOUS_EXACT_MAINTENANCE_REQUIRED',{
                        recipe:priorRecipe.status,validRows:validPlannedCustomRows(next),
                        catalogUnchanged:same(source.customCatalogSnapshots,next.customCatalogSnapshots),
                        sessionsUnchanged:appended.every(w=>same(w.sessions,prior.sessions)),
                        protectionUnchanged:appended.every(w=>same(w.protectedSlotIds,prior.protectedSlotIds)),
                        sets:appended.map(w=>w.audit.workingSets),priorSets:prior.audit.workingSets,
                        ledgerDifferences:appended.map(w=>{
                            const before=new Map(prior.audit.ledgers.map(t=>[t.id,t.actual])),after=new Map(w.audit.ledgers.map(t=>[t.id,t.actual]));
                            return [...new Set([...before.keys(),...after.keys()])].filter(id=>before.get(id)!==after.get(id))
                                .map(id=>({id,before:before.get(id)??null,after:after.get(id)??null}));
                        }),
                        sessionDifferences:appended.map(w=>w.sessions.map(s=>{
                            const before=prior.sessions.find(x=>x.dayId===s.dayId);
                            return {dayId:s.dayId,beforeOrder:before?.exercises.map(e=>e.slotId),afterOrder:s.exercises.map(e=>e.slotId),
                                differentRows:s.exercises.filter(e=>!same(e,before?.exercises.find(x=>x.slotId===e.slotId))).map(e=>e.slotId)};
                        }).filter(s=>s.differentRows.length||!same(s.beforeOrder,s.afterOrder)))});
                if(customPhaseAction){
                    const personal=w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.exerciseId.startsWith('custom:')).map(e=>[s.dayId,e.slotId,e.exerciseId])).sort((a,b)=>order(a[1],b[1]));
                    if(appended.some(w=>!same(personal(w),personal(prior))))
                        return fail('PERSONAL_PHASE_ROSTER_CHANGED');
                    transition.personalPhaseRenewal={sourceWeekId:prior.id,protectedPersonalSlots:personal(prior).map(r=>r[1]),weeks:appended.length};
                }
                next.constructionRecipe=await captureConstructionRecipe(next,priorRecipe.construction);
                transition.customMaintenanceRequest=structuredClone(derivedRecovery?transition.automaticRecoveryRequest:request);
            }
            if(hasAdvancedDoseControls(source.preferences)){
                if(!advancedDoseWeeksValid(next,appended,constructionInput.catalog))
                    return fail('ADVANCED_DOSE_CONTROL_LIMIT_CHANGED');
                // Automatic recovery derives an internal construction from the reviewed
                // constraints. Replay the original constraint-only request, not the
                // expanded internal request (which correctly fails the input gate).
                transition.advancedDoseRequest=structuredClone(derivedRecovery?transition.automaticRecoveryRequest:request);
            }
            return await envelopeReview(workspace,request,source,next,
                appended.map(w=>summarize(source.weeks.at(-1),w,constructionInput.catalog)),null,transition);
        }
        if(op==='create_program'&&new Set(weeks.map(w=>w.blockId)).size!==1)
            return fail('PROGRAM_REQUIRES_ONE_BLOCK');
        if(existing&&(source.weeks.length!==weeks.length||
            weeks.some((w,i)=>!same(topology(w),topology(source.weeks[i])))))
            return fail('UNAUTHORIZED_PLAN_TOPOLOGY_CHANGE');
        let scope=null;
        if(isEdit){
            if(!Array.isArray(request.scopeWeekIds)||!request.scopeWeekIds.length||
                new Set(request.scopeWeekIds).size!==request.scopeWeekIds.length||
                request.scopeWeekIds.some(id=>!source.weeks.some(w=>w.id===id&&w.status==='planned')))
                return fail('INVALID_OR_LOCKED_SCOPE');
            scope=new Set(request.scopeWeekIds);
        }
        const catalog=new Map(request.construction.input.catalog.map(e=>[e.id,e]));
        const pendingSuspensions=source?openAmplifierSuspensions(source):[];
        // Copies may preserve an open decision, but only with a straight
        // roster for the affected movement. No foreign workout receipt
        // can count as fresh evidence in the new plan.
        if(isCopy&&weeks.some(w=>w.sessions.some(d=>d.exercises.some(e=>
            e.prescription?.advancedTechnique&&pendingSuspensions.some(a=>a.dayId===d.dayId&&a.exerciseId===e.exerciseId)))))
            return fail('OPEN_AMPLIFIER_SUSPENSION_COPY_REVIEW_REQUIRED',{suspensions:pendingSuspensions});
        const generatedPairMode=preferences.automaticPairing;
        if(generatedPairMode!==undefined&&!['none','ordered_sequence','superset'].includes(generatedPairMode)||
            generatedPairMode==='superset'&&(preferences.allowSupersets!==true||constructionInput.allowSupersets!==true))
            return fail('INVALID_GENERATED_PAIR_PREFERENCE');
        const generatedPairReview=!source&&['ordered_sequence','superset'].includes(generatedPairMode)?{kind:generatedPairMode,weeks:[]}:null;
        const proposed=[],diff=[],doseReductions=[];
        for(const [i,originalWeek] of weeks.entries()){
            let w=originalWeek;
            if(generatedPairReview){
                w=reviewGeneratedPairs(originalWeek,constructionInput.catalog,generatedPairMode)??originalWeek;
                generatedPairReview.weeks.push({absoluteWeek:w.absoluteWeek,groups:w.sessions.reduce((n,s)=>n+(s.executionGroups?.length??0),0),
                    workingSets:w.audit.workingSets,savedSeconds:w.audit.days.reduce((n,d)=>n+(d.savedSeconds??0),0)});
            }
            const old=source?.weeks[i];
            if(heldLiftWeeks.has(old?.id)){
                if(!w.historicalSource||!same(executable(old),executable(w)))return fail('PROTECTED_PROGRAMMING_CHANGED',{week:old.id});
                w=structuredClone(old);
            }
            if(personalPrescriptionRetention&&old){
                const paired=retainExactPersonalMethodSequence(old,w,constructionInput.catalog);
                if(!paired)return fail('EXACT_PERSONAL_METHOD_SEQUENCE_RETENTION_REQUIRED',{weekId:old.id});
                w=retainExactPersonalPrescription(old,paired,constructionInput.catalog,{continuousMethodRest:!!originalContinuousMethodScope});
            }
            if(personalRestRetention&&old.sessions.some(d=>d.exercises.some(e=>e.prescription?.restAdjustment))){
                const retained=retainExactPersonalRest(old,w,constructionInput.catalog,{continuousMethodRest:!!originalContinuousMethodScope});
                if(!retained)return fail('EXACT_PERSONAL_REST_RETENTION_REQUIRED',{weekId:old.id});
                w=retained;
            }
            if(old?.reviewedExerciseOrder&&(isEdit||isCopy)){
                const retained=retainReviewedExerciseOrder(old,w,constructionInput.catalog);
                if(!retained)return fail('REVIEWED_EXERCISE_ORDER_RETENTION_REQUIRED',{weekId:old.id});
                w=retained;
            }
            if(isEdit&&!scope.has(old.id)){
                // Construction used its own preceding executable week. If
                // it differs from the protected predecessor, refuse rather
                // than certify continuity against the wrong source.
                if(!same(executable(old),executable(w)))
                    return fail('OUTSIDE_SCOPE_OR_PREDECESSOR_DIFFERS',{week:old.id});
                proposed.push(structuredClone(old));continue;
            }
            if(old){
                for(const day of w.sessions)for(const row of day.exercises){
                    const suspended=pendingSuspensions.find(a=>a.dayId===day.dayId&&a.exerciseId===row.exerciseId);
                    if(suspended&&row.prescription?.advancedTechnique)
                        return fail('AMPLIFIER_SUSPENSION_STILL_OPEN',{weekId:old.id,slotId:row.slotId,
                            suspensionWeekId:suspended.suspensionWeekId});
                }
                // A reviewed reduction keeps each lift the athlete swapped in:
                // the rebuilt slot takes the swapped lift back, and the week is
                // audited again with it (time, gear and dose).
                let held=old;
                if(request.reviewedDoseReduction===true&&['refresh','restart'].includes(op)){
                    const kept=carrySwaps(old,w,constructionInput.catalog);
                    if(kept===null)return fail('PROTECTED_PROGRAMMING_CHANGED',{week:old.id,conflict:'SWAP_NOT_CARRIED'});
                    w=kept.week;held=kept.held;
                }
                const conflict=checkProtection(held,w,swapEvidence?request.exerciseSwap:null,swapEvidence);
                if(conflict)return fail('PROTECTED_PROGRAMMING_CHANGED',{week:old.id,conflict});
                const loss=contraction(old,w,catalog,constructionInput.preserveRetainedFractionalDose===true||
                    source?.constructionRecipe?.input?.preserveRetainedFractionalDose===true);
                // A Refresh or Restart the athlete asked to review may lower a
                // week's sets; every reduction is listed in the review and
                // nothing applies until they approve it.
                const listed=loss&&request.reviewedDoseReduction===true&&['refresh','restart'].includes(op)&&
                    ['WORKING_SET_CONTRACTION','DIRECT_DOSE_CONTRACTION'].includes(loss.reason)?reductions(old,w,catalog):null;
                if(loss&&!listed?.length)return fail('DOSE_REDUCTION_REQUIRES_REVIEW',{week:old.id,...loss});
                if(listed)for(const r of listed)doseReductions.push({weekId:old.id,week:i+1,...r});
            }
            const next={...(isEdit?structuredClone(old):{}),...structuredClone(w),id:isEdit?old.id:id+':week:'+(i+1),status:'planned',
                protectedSlotIds:old?protectedSlots(old):[],...(old?.reviewedPairEdit===true||w.reviewedPairEdit===true?{reviewedPairEdit:true}:{})};
            if(coverage&&i<coverage.offset){
                delete next.historicalSource;
                // A copied prescription is new planned work. The original
                // history/receipts remain owned by the source plan.
                if(isCopy){delete next.coachPhaseDecision;delete next.coachRecoveryDecision;}
            }
            if(old&&!swapEvidence){
                const selections=inheritedSwapSelections(next,old);
                if(selections.length)next.exerciseSwapSelections=selections;
            }
            if(swapEvidence){
                const q=request.exerciseSwap,a=bySlot(old),b=bySlot(next);
                const selected=a.get(q.slotId),replacement=b.get(q.slotId);
                const expected=expectedSwapRow(selected,q,swapEvidence,old.id);
                if(!expected&&q.prescriptionMode==='review_catalog_prescription')
                    return fail('SWAP_REVIEWED_TIMING_REQUIRED',old.id);
                if(!(q.weekIds??[q.weekId]).includes(old.id)||!selected||!replacement||selected.dayId!==q.dayId||
                    replacement.exercise.exerciseId!==q.exerciseId||
                    !same(expected,replacement)||
                    a.size!==b.size||[...a].some(([id,row])=>id!==q.slotId&&(!b.has(id)||!same(row,b.get(id))))||
                    !same(old.sessions.map(s=>[s.dayId,s.exercises.map(e=>e.slotId),s.executionGroups??[]]),
                        next.sessions.map(s=>[s.dayId,s.exercises.map(e=>e.slotId),s.executionGroups??[]])))
                    return fail('SWAP_CHANGED_UNRELATED_PROGRAMMING');
                if(!same(old.constructionLimits,next.constructionLimits))return fail('SWAP_CONSTRAINT_CHANGE');
                const prior=old.audit.ledgers,after=new Map(next.audit.ledgers.map(t=>[t.id,t]));
                if(prior.length!==after.size||prior.some(t=>!after.has(t.id)||
                    after.get(t.id).min!==t.min||after.get(t.id).max!==t.max||
                    after.get(t.id).preferred!==t.preferred))
                    return fail('SWAP_LEDGER_CONSTRAINT_CHANGE');
                // The athlete explicitly chose this exercise. A later
                // automatic edit must not replace it without review.
                next.protectedSlotIds=[...new Set([...next.protectedSlotIds,q.slotId])].sort(order);
                next.exerciseSwapSelections=[...(old.exerciseSwapSelections??[]).filter(x=>x.slotId!==q.slotId),
                    {policyVersion:'exercise-swap-selection-v1',slotId:q.slotId,exerciseId:q.exerciseId}];
            }
            proposed.push(next);diff.push(summarize(old,next,constructionInput.catalog));
        }
        const plan={...(isEdit?structuredClone(source):{}),id,revision:isEdit?source.revision+1:1,policyVersion:request.targetPolicyVersion,
            preferences:structuredClone(preferences),weeks:proposed,
            kind:existing?(source.kind??(source.continuous?'continuous':new Set(source.weeks.map(w=>w.blockId)).size>1?'cycle':'program')):
                op==='create_continuous'?'continuous':op==='create_cycle'?'cycle':'program',
            ...(op==='create_continuous'?{continuous:structuredClone(request.configuration)}:
                isCopy&&source.continuous?{continuous:Object.fromEntries(Object.entries(structuredClone(source.continuous)).filter(([k])=>k!=='minorAutoEnabled'))}:{}),
            ...(isCopy?{derivedFrom:{planId:source.id,revision:source.revision,operation:op}}:{}),
            ...(isCopy&&pendingSuspensions.length?{amplifierSuspensionSeeds:pendingSuspensions.map(a=>({
                ...structuredClone(a),receiptIds:[],suspensionWeekId:proposed[0].id,
                copyOrigin:{planId:source.id,suspensionWeekId:a.suspensionWeekId},
                sourceWeekId:proposed[0].id
            }))}:{})};
        if(customScope.snapshots){
            plan.customCatalogSnapshots=customScope.snapshots;
            if(!validPlannedCustomRows(plan))return fail('CUSTOM_PLANNED_PRESCRIPTION_UNSUPPORTED_OR_UNUSED');
            if(!source&&(request.construction.kind==='automatic'||op==='create_continuous')){
                for(const w of plan.weeks){
                    const personal=w.sessions.flatMap(s=>s.exercises.filter(e=>e.exerciseId.startsWith('custom:')));
                    w.protectedSlotIds=[...new Set([...w.protectedSlotIds,...personal.map(e=>e.slotId)])].sort(order);
                    w.exerciseSwapSelections=[...(w.exerciseSwapSelections??[]),...personal.map(e=>({policyVersion:'exercise-swap-selection-v1',slotId:e.slotId,exerciseId:e.exerciseId}))];
                }
            }
            if(source&&!customReplacement){
                const customRoster=w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.exerciseId.startsWith('custom:')).map(e=>[s.dayId,e.slotId,e.exerciseId]));
                if(source.weeks.some((w,i)=>!same(customRoster(w),customRoster(plan.weeks[i]))))
                    return fail('CUSTOM_PLANNED_ROSTER_CHANGED');
            }
        }
        if(recordedTopology!==undefined&&isCopy&&(plan.weeks.length!==source.weeks.length||
            plan.weeks.some((w,i)=>w.status!=='planned'||!sameAutomaticTopologyWeek(w,source.weeks[i]))))
            return fail('EXACT_AUTOMATIC_TOPOLOGY_COPY_REQUIRED');
        if(finitePersonalCopy&&(plan.weeks.length!==source.weeks.length||plan.weeks.some((w,i)=>!same(executable(w),executable(source.weeks[i]))||
            !same(w.audit,source.weeks[i].audit)||w.status!=='planned'||
            automaticPersonalCopy&&(!same(w.protectedSlotIds,source.weeks[i].protectedSlotIds)||
                !same(w.exerciseSwapSelections??[],source.weeks[i].exerciseSwapSelections??[])))||
            !same(plan.customCatalogSnapshots,source.customCatalogSnapshots)))
            return fail('EXACT_INDEPENDENT_COPY_EXECUTABLE_REQUIRED');
        if(!isEdit&&request.calendar!==undefined){
            const calendar=initializeCalendar(plan,request.calendar);
            if(calendar.status!=='calendar_ready')return fail('CALENDAR_REVIEW_UNRESOLVED',calendar);
            plan.calendar=calendar.calendar;
        }
        if(!validateCalendar(plan)||!validPeakEvent(plan))return fail('PLAN_CALENDAR_OR_EVENT_CONFLICT');
        const directLatReview=request.reviewedDirectLatTargets===undefined?null:
            await reviewDirectLatTargets(source,plan,request,constructionInput.catalog);
        if(directLatReview&&directLatReview.status!=='direct_lat_targets_reviewed')return directLatReview;
        if(isEdit&&source.policyVersion===plan.policyVersion&&
            proposed.every((w,i)=>same(executable(w),executable(source.weeks[i])))){
            // Distinguish an independently rebuilt, audited saved recipe
            // from a generic unchanged response. Never manufacture a write
            // or an approval envelope when all executable rows are identical.
            if(['optimize','refresh'].includes(op)&&request.recordConstructionRecipe===true&&request.construction.kind==='automatic'&&!coverage){
                const saved=await restoreSavedConstruction(source,constructionInput.catalog);
                const reviewed=proposed.filter(w=>scope.has(w.id));
                if(saved.status==='saved_construction_ready'&&same(saved.construction,request.construction)&&reviewed.length===scope.size&&
                    reviewed.every(w=>w.audit?.status==='pass'&&same(w.audit,source.weeks.find(old=>old.id===w.id)?.audit))){
                    return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null,evidence:{
                        kind:'saved_automatic_recipe_reconstructed',operation:op,weekIds:reviewed.map(w=>w.id),
                        weeks:reviewed.length,sessions:reviewed.reduce((n,w)=>n+w.sessions.length,0),
                        workingSets:reviewed.reduce((n,w)=>n+w.audit.workingSets,0),
                        recipeFingerprint:await fingerprint(source.constructionRecipe),exactExecutable:true,exactAudit:true,
                        equipment:[...constructionInput.equipment],maximumSessionSeconds:Math.max(...reviewed.flatMap(w=>w.audit.days.map(d=>d.seconds)))}};
                }
            }
            return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null};
        }
        // A Builder plan built at a share of its minimums records that share,
        // so every rebuild of it (commit, edits, renewals) builds the same doses.
        // A suffix rebuild can derive its first coverage share from retained
        // weeks. Passing that output back as a preselected constraint changes
        // the search. Keep the exact input for approval replay. The resulting
        // share is still fingerprinted and stored in the saved recipe.
        const share=result?.assumptions?.coverageSharePermille;
        const replayInput=['optimize','refresh'].includes(op)&&Number.isInteger(share)&&
            request.construction?.kind==='automatic'&&request.construction.input?.coverageSharePermille===undefined?request:null;
        if(Number.isInteger(share)&&request.construction?.kind==='automatic'&&request.construction.input?.coverageSharePermille===undefined)
            request={...request,construction:{...request.construction,input:{...request.construction.input,coverageSharePermille:share}}};
        // And for a Builder plan whose sessions had no time for the 4-set floor.
        if(result?.assumptions?.weeklyFloorUnmet===true&&request.construction?.kind==='automatic'&&request.construction.input?.weeklyFloor==='on')
            request={...request,construction:{...request.construction,input:{...request.construction.input,weeklyFloor:'off'}}};
        // The same for a method's second lift a short session gave up.
        const dropped=result?.assumptions?.droppedSecondLifts;
        if(Array.isArray(dropped)&&dropped.length&&request.construction?.kind==='automatic'&&request.construction.input?.droppedSecondLifts===undefined)
            request={...request,construction:{...request.construction,input:{...request.construction.input,droppedSecondLifts:[...dropped]}}};
        if(request.recordConstructionRecipe===true&&op==='swap_exercise'){
            // A new recipe must describe the entire original block.
            // A partial swap must not claim the original block-wide
            // template reproduces the modified executable history.
            const q=request.exerciseSwap,ids=q.weekIds??[q.weekId],block=source.weeks.find(w=>w.id===ids[0])?.blockId;
            const blockWeeks=source.weeks.filter(w=>w.blockId===block);
            const prior=await restoreSavedConstruction(source,customReplacement?request.construction.input.catalog.filter(e=>!e.id.startsWith('custom:')):request.construction.input.catalog);
            if(prior.status!=='saved_construction_ready'||prior.construction.kind!=='explicit'||
                !blockWeeks.length||!same(blockWeeks.map(w=>w.id),ids)||blockWeeks.some(w=>w.status!=='planned'))
                return fail('SWAP_RECIPE_REQUIRES_ENTIRE_UNISSUED_EXPLICIT_BLOCK');
            const expected=structuredClone(prior.construction),visit=expected.input.phases.find(p=>p.id===block)?.visits.find(v=>v.id===q.slotId&&v.dayId===q.dayId);
            if(!visit||q.prescriptionMode!==undefined)return fail('SWAP_RECIPE_EXACT_VISIT_REQUIRED');
            visit.exerciseId=q.exerciseId;
            if(customReplacement)expected.input.catalog=structuredClone(request.construction.input.catalog);
            if(!same(expected,request.construction))return fail('SWAP_RECIPE_CHANGED_UNRELATED_CONSTRUCTION');
            plan.constructionRecipe=await captureConstructionRecipe(plan,request.construction);
        }else if(request.recordConstructionRecipe===true&&op!=='swap_exercise')
            plan.constructionRecipe=await captureConstructionRecipe(plan,request.construction);
        // Carry the exact pre-construction request, not derived mutable
        // solver state. A reviewed plan must be reproducible at commit.
        return await envelopeReview(workspace,request,source,plan,diff,scope,swapEvidence?
            {exerciseSwap:swapEvidence,swapRequest:structuredClone(request)}:
            {constructionRequest:structuredClone(replayInput??request),
                ...(doseReductions.length?{doseReductions}:{}),
                ...(directLatReview?{directLatReview}:{}),
                ...(generatedPairReview?{generatedPairReview}:{}),
                ...(preferences.allowSupersets===true&&constructionInput.allowSupersets===true?{supersetAdvisory:reviewSupersetOpportunities(proposed.filter(w=>w.status==='planned'&&(!scope||scope.has(w.id))),constructionInput.catalog,{allowSupersets:true})}:{}),
                ...(result.assumptions?.constrainedSessionReview?{constrainedSessionReview:structuredClone(result.assumptions.constrainedSessionReview)}:{}),
                ...(Number.isInteger(result.assumptions?.coverageSharePermille)?{coverageSharePermille:result.assumptions.coverageSharePermille}:{}),
                ...(result.assumptions?.droppedSecondLifts?.length?{droppedSecondLifts:[...result.assumptions.droppedSecondLifts]}:{}),
                ...(result.assumptions?.provisionalNearMissReview?{provisionalNearMissReview:structuredClone(result.assumptions.provisionalNearMissReview)}:{}),
                ...(result.assumptions?.provisionalDirectFloorQuantization?{provisionalDirectFloorQuantization:structuredClone(result.assumptions.provisionalDirectFloorQuantization)}:{})});
    }catch(e){return fail('OPERATION_CONTRACT_INVALID',String(e?.message??e));}
}

// Return the next workspace value only. An adapter must use a real
// compare-and-swap transaction; this function never writes storage.
// What the lifter asked for, in the request's own small fields: kept with the
// edit so a later rebuild of weeks to come can make the same choice again.
// Whole construction inputs (they hold the catalog) are left out.
function editIntent(p){
    if(p.operation==='edit_plan_lifts')return {liftEdit:structuredClone(p.transition.liftEditRequest.liftEdit),
        weekIds:structuredClone(p.scopeWeekIds)};
    // The enclosing review checks workspace revision and consent. A later
    // replay runs at a different workspace revision with the same choices.
    if(p.operation==='advance_future_topology'||p.operation==='advance_future_intent'){
        const q=p.transition.futureTopologyRequest??p.transition.futureIntentBoundaryRequest;
        return {blockId:q.blockId,asOf:q.asOf,...(q.futureTopology?{futureTopology:q.futureTopology}:{})};
    }
    const out={};
    for(const [k,v] of Object.entries(p.transition??{})){
        if(/construction|catalog/i.test(k)||v===undefined)continue;
        const text=JSON.stringify(v);
        if(text!==undefined&&text.length<=4000&&!text.includes('"catalog"'))out[k]=v;
    }
    return Object.keys(out).length?out:null;
}
export async function applyPlanOperation(workspace,review,approval){
    try{
        if(!validateWorkspace(workspace)||review?.status!=='operation_review'||
            !review.proposal||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||
            await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_APPROVAL_REQUIRED');
        const p=review.proposal;
        if(p.schemaVersion!==1||!operations.has(p.operation))return fail('INVALID_REVIEW_ENVELOPE');
        if(p.workspaceRevision!==workspace.revision||p.workspaceFingerprint!==await fingerprint(workspace))
            return fail('STALE_REVIEW');
        const current=workspace.plans.find(x=>x.id===p.plan.id);
        // Operation-specific reviewers compare the executable against the
        // current document. The new history is checked independently below.
        const executable={...p.plan};
        for(const key of ['source','edits']){
            if(current&&Object.hasOwn(current,key))executable[key]=current[key];
            else delete executable[key];
        }
        if(!preservesFutureExerciseIntent(current,p.plan,p.operation))
            return fail('SEPARATE_FUTURE_EXERCISE_INTENT_REVIEW_REQUIRED');
        if(p.plan.preferences?.exerciseIntents!==undefined){
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const audit=auditFutureExerciseIntent(p.plan.preferences.exerciseIntents,p.plan.weeks.filter(w=>w.status==='planned'),EXERCISES);
            if(audit.status!=='future_exercise_intent_audited')return fail(audit.reason,audit);
        }
        if(p.operation!=='configure_coach_minor_auto'&&current?.continuous?.minorAutoEnabled!==p.plan.continuous?.minorAutoEnabled)
            return fail('SEPARATE_COACH_MINOR_AUTO_REVIEW_REQUIRED');
        if(current?.continuous&&hasAdvancedDoseControls(current.preferences)){
            if(!advancedDoseOperations.has(p.operation)||!advancedDosePermissions(p.plan.continuous)||!advancedDoseStrategy(p.plan.preferences)||
                !same(current.preferences.maximumAccessorySets,p.plan.preferences.maximumAccessorySets)||
                !same(current.preferences.directSessionCaps,p.plan.preferences.directSessionCaps)||
                !same(current.preferences.weeklyVolumeRamp,p.plan.preferences.weeklyVolumeRamp))
                return fail('ADVANCED_DOSE_CONTROL_SCOPE_REQUIRES_REVIEW');
            if(p.operation==='advance_continuous'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.advancedDoseRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('ADVANCED_DOSE_CONTROL_REVIEW_CHANGED');
            }
        }
        if(['create_program','create_cycle','create_continuous','optimize','refresh','restart','duplicate'].includes(p.operation)){
            // A hash detects accidental byte changes, but a freshly hashed
            // mutated proposal is not proof of executable construction.
            // Rebuild only once on commit; CAS still detects intervening
            // history changes. No duplicate solver run for unchanged plans
            // or idempotent retries handled by the transaction journal.
            const rebuilt=await reviewPlanOperation(workspace,p.transition?.constructionRequest);
            if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                return fail('CONSTRUCTION_REVIEW_CHANGED');
        }
        if(updates.has(p.operation)){
            if(!current||current.id!==p.sourcePlanId||current.revision!==p.sourcePlanRevision||
                p.plan.revision!==current.revision+1)return fail('STALE_SOURCE');
            const reviewedPeakConversion=p.operation==='configure_continuous'&&!current.continuous&&
                current.weeks.at(-1)?.phase==='peak'&&p.transition?.terminalPeakStrategy&&p.transition?.fixedCoachConversionRequest?.phaseStrategy;
            if(!reviewedPeakConversion&&!['advance_legacy_queued_round','advance_future_intent','advance_future_topology','configure_workout_reviews','rename_program','configure_phase_strategy'].includes(p.operation)&&!same(current.preferences,p.plan.preferences))return fail('PROTECTED_PLAN_CHANGED');
            if(!['configure_future_intent','advance_future_intent'].includes(p.operation)&&!same(current.futureBlockIntent??null,p.plan.futureBlockIntent??null))
                return fail('FUTURE_INTENT_DRAFT_PROTECTED');
            if(p.operation==='advance_future_topology'){
                if(approval.futureTopologyConsentFingerprint!==p.transition?.futureTopologyConsentFingerprint)return fail('EXACT_FUTURE_TOPOLOGY_CONSENT_REQUIRED');
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.futureTopologyRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('FUTURE_TOPOLOGY_REVIEW_CHANGED');
            }else if(p.operation==='advance_future_intent'){
                if(approval.futureIntentConsentFingerprint!==p.transition?.futureIntentConsentFingerprint)
                    return fail('EXACT_FUTURE_INTENT_CONSENT_REQUIRED');
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.futureIntentBoundaryRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('FUTURE_INTENT_BOUNDARY_REVIEW_CHANGED');
            }else if(p.operation==='configure_future_intent'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.futureIntentRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('FUTURE_INTENT_REVIEW_CHANGED');
            }else if(p.operation==='advance_legacy_queued_round'){
                if(approval.queuedPreferenceFingerprint!==p.transition?.preferenceFingerprint||
                    approval.queuedDoseLossFingerprint!==p.transition?.doseLossFingerprint)
                    return fail('EXACT_QUEUED_PREFERENCE_AND_DOSE_CONSENT_REQUIRED');
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.queuedRoundRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('QUEUED_ROUND_REVIEW_CHANGED');
            }else if(p.operation==='configure_phase_strategy'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.phaseStrategyRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('PHASE_STRATEGY_REVIEW_CHANGED');
            }else if(p.operation==='manage_library_disposition'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.libraryDispositionRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('LIBRARY_DISPOSITION_REVIEW_CHANGED');
            }else if(p.operation==='append_block'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.appendRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('BLOCK_REVIEW_CHANGED');
            }else if(p.operation==='edit_plan_lifts'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.liftEditRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('PLAN_LIFT_EDIT_REVIEW_CHANGED');
            }else if(p.operation==='edit_own_lifts'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.ownLiftRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('OWN_LIFT_REVIEW_CHANGED');
            }else if(p.operation==='edit_week_swaps'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.weekSwapRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('WEEK_SWAP_REVIEW_CHANGED');
            }else if(p.operation==='rename_program'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.programNameRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('PROGRAM_NAME_REVIEW_CHANGED');
            }else if(p.operation==='configure_workout_reviews'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.workoutReviewsRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('WORKOUT_REVIEW_PREFERENCES_CHANGED');
            }else if(p.operation==='edit_program_topology'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.topologyEditRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('PROGRAM_TOPOLOGY_REVIEW_CHANGED');
            }else if(p.operation==='reset_program_prescription'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.prescriptionResetRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('PROGRAM_RESET_REVIEW_CHANGED');
            }else if(p.operation==='edit_program_scheme'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.schemeEditRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('PROGRAM_SCHEME_REVIEW_CHANGED');
            }else if(p.operation==='edit_program_batch'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.batchEditRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('PROGRAM_BATCH_REVIEW_CHANGED');
            }else if(p.operation==='edit_program_prescription'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.prescriptionEditRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('PROGRAM_PRESCRIPTION_REVIEW_CHANGED');
            }else if(p.operation==='edit_program_rest'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.restEditRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('PROGRAM_REST_REVIEW_CHANGED');
            }else if(p.operation==='reorder_exercises'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.exerciseOrderRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)return fail('EXERCISE_ORDER_REVIEW_CHANGED');
            }else if(p.operation==='edit_exercise_pair'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.pairEditRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('PAIR_EDIT_REVIEW_CHANGED');
            }else if(p.operation==='remove_planned_deload'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.deloadRemovalRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('DELOAD_REMOVAL_REVIEW_CHANGED');
            }else if(p.operation==='resolve_volume_experiment'){
                const rebuilt=await reviewPlanOperation(workspace,p.transition?.volumeDecisionRequest);
                if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                    return fail('VOLUME_DECISION_REVIEW_CHANGED');
            }else if(p.operation==='recalibrate_percentage'){
                const reviewed=reviewPercentageRecalibration({workspace,plan:current,request:p.transition?.request});
                if(reviewed.status!=='percentage_recalibration_review'||!same(reviewed,p.transition.recalibration)||
                    !same(executable,{...structuredClone(current),revision:current.revision+1,
                        percentageRecalibrations:[...structuredClone(current.percentageRecalibrations??[]),...(reviewed.records??[reviewed.record])]}))
                    return fail('PERCENTAGE_RECALIBRATION_REVIEW_CHANGED');
            }else if(p.operation==='renew_531_wave'){
                if(!await exactNativeWaveConstraints(workspace,current,p.transition?.request))return fail('EXACT_SAVED_NATIVE_WAVE_CONSTRAINTS_REQUIRED');
                const reviewed=review531WaveAppend(workspace,current,p.transition?.request);
                if(reviewed.status!=='wave_append_review'||!same(reviewed.plan,executable)||
                    !same(reviewed.reviews,p.transition.reviews)||!same(reviewed.appendedWeekIds,p.transition.appendedWeekIds))
                    return fail('WAVE_APPEND_REVIEW_CHANGED');
            }else if(p.operation==='rebind_percentage_equipment'){
                const reviewed=reviewInitialPercentageEquipmentRebind({workspace,plan:current,request:p.transition?.request});
                if(reviewed.status!=='percentage_equipment_rebind_review'||!same(reviewed,p.transition.equipmentRebind)||!same(reviewed.plan,executable))
                    return fail('PERCENTAGE_EQUIPMENT_REBIND_REVIEW_CHANGED');
            }else if(p.operation==='configure_training_max'){
                if(p.transition?.request?.action==='replace_stale'){
                    const rebuilt=await reviewPlanOperation(workspace,{operation:'configure_training_max',sourcePlanId:current.id,
                        expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:current.revision,targetPolicyVersion:current.policyVersion,
                        trainingMax:p.transition.request});
                    if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                        return fail('STALE_TRAINING_MAX_REPLACEMENT_REVIEW_CHANGED');
                }else if(p.transition?.earnedStageReconstruction){
                    const rebuilt=await reviewPlanOperation(workspace,{operation:'configure_training_max',sourcePlanId:current.id,
                        expectedWorkspaceRevision:workspace.revision,expectedPlanRevision:current.revision,targetPolicyVersion:current.policyVersion,
                        trainingMax:p.transition.request});
                    if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                        return fail('GZCLP_EARNED_STAGE_REVIEW_CHANGED');
                }else{
                const reviewed=reviewTrainingMax({workspace,plan:current,request:p.transition?.request});
                if(reviewed.status!=='training_max_review'||!same(reviewed,p.transition.trainingMax)||
                    !same(executable,{...structuredClone(current),revision:current.revision+1,
                        trainingMaxBases:[...structuredClone(current.trainingMaxBases??[]),...(reviewed.bases??[reviewed.basis])]}))
                    return fail('TRAINING_MAX_REVIEW_CHANGED');
                }
            }else if(calendarUpdates.has(p.operation)){
                const {calendar:oldCalendar,revision:oldRevision,...oldPlan}=current;
                const {calendar:newCalendar,revision:newRevision,...newPlan}=executable;
                const reconciled=reconcileCalendarWeeks({...structuredClone(current),calendar:newCalendar});
                const {calendar:ignoredCalendar,revision:ignoredRevision,...expectedPlan}=reconciled;
                if(!same(expectedPlan,newPlan)||!validateCalendar(p.plan))return fail('CALENDAR_METADATA_ONLY');
                if(p.operation==='reschedule_calendar'&&p.transition?.calendarRequest?.action==='redistribute_available'){
                    const rebuilt=await reviewPlanOperation(workspace,{operation:'reschedule_calendar',
                        expectedWorkspaceRevision:workspace.revision,sourcePlanId:current.id,
                        expectedPlanRevision:current.revision,targetPolicyVersion:current.policyVersion,
                        calendar:p.transition.calendarRequest});
                    if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                        return fail('REDISTRIBUTION_REVIEW_CHANGED');
                }else if(p.operation==='reschedule_calendar'&&p.transition?.calendarRequest?.action==='restore_skipped'){
                    const replay=changeCalendar(current,p.transition.calendarRequest);
                    if(replay.status!=='calendar_ready'||!same(replay.calendar,newCalendar)||!same(replay.changes,p.diff))
                        return fail('SKIP_RESTORE_REVIEW_CHANGED');
                }else if(p.operation==='reschedule_calendar'&&(!oldCalendar||!newCalendar||
                    oldCalendar.entries.some((e,i)=>e.status!=='planned'&&!same(e,newCalendar.entries[i]))))
                    return fail('LOCKED_CALENDAR_ENTRY_CHANGED');
            }else if(continuousUpdates.has(p.operation)){
                if(!validContinuous(p.plan.continuous)||!validatePlanHistory(p.plan))return fail('INVALID_CONTINUOUS_HISTORY');
                if(p.operation==='configure_coach_minor_auto'){
                    const rebuilt=await reviewPlanOperation(workspace,p.transition?.minorAutoSettingsRequest);
                    if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                        return fail('COACH_MINOR_AUTO_SETTINGS_CHANGED');
                }
                if(p.operation==='configure_coach_proposal_size'){
                    const rebuilt=await reviewPlanOperation(workspace,p.transition?.relativeCoachSettingsRequest);
                    if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                        return fail('COACH_PROPOSAL_SIZE_REVIEW_CHANGED');
                }
                if(p.operation==='configure_continuous'&&current.continuous&&
                    current.continuous.proposalSize!==p.plan.continuous.proposalSize)
                    return fail('SEPARATE_COACH_PROPOSAL_SIZE_REVIEW_REQUIRED');
                if(p.operation==='configure_continuous'&&!current.continuous){
                    const rebuilt=await reviewPlanOperation(workspace,p.transition?.fixedCoachConversionRequest);
                    if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                        return fail('FIXED_COACH_CONVERSION_REVIEW_CHANGED');
                }
                if(p.operation==='advance_continuous'){
                    if(current.preferences.exerciseIntents!==undefined){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition?.futureExerciseIntentRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('FUTURE_EXERCISE_INTENT_REVIEW_CHANGED');
                    }
                    if(current.continuous?.proposalSize!==undefined){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition?.relativeCoachRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('COACH_PROPOSAL_SIZE_REVIEW_CHANGED');
                    }
                    if(pendingLegacyQueue(workspace,current)&&current.legacyQueuedRenewal===undefined)
                        return fail('QUEUED_RENEWAL_BOUNDARY_CONSENT_REQUIRED');
                    if(current.customCatalogSnapshots){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition?.customMaintenanceRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('CUSTOM_CONTINUOUS_MAINTENANCE_REVIEW_CHANGED');
                    }
                    if(p.transition?.evidenceMaintenanceRequest||p.transition?.adaptation?.action==='review_evidence_maintenance'){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition?.evidenceMaintenanceRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('EVIDENCE_MAINTENANCE_REVIEW_CHANGED');
                    }
                    if(p.transition?.recoveryAmplifierSuspensionRequest){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition.recoveryAmplifierSuspensionRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('RECOVERY_AMPLIFIER_SUSPENSION_REVIEW_CHANGED');
                    }
                    if(p.transition?.amplifierRestorationRequest){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition.amplifierRestorationRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('AMPLIFIER_RESTORATION_REVIEW_CHANGED');
                    }
                    if(p.transition?.amplifierSuspensionRequest){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition.amplifierSuspensionRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('AMPLIFIER_SUSPENSION_REVIEW_CHANGED');
                    }
                    if(p.transition?.volumeExperimentRequest){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition.volumeExperimentRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('VOLUME_EXPERIMENT_REVIEW_CHANGED');
                    }
                    if(p.transition?.automaticRecoveryRequest){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition.automaticRecoveryRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('AUTOMATIC_RECOVERY_REVIEW_CHANGED');
                    }
                    const old=planWeekHistory(current),next=planWeekHistory(p.plan);
                    if(p.transition?.coachMaintenanceRequest||next.slice(old.length).some(w=>w.coachMaintenanceDecision)){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition?.coachMaintenanceRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('COACH_MAINTENANCE_REVIEW_CHANGED');
                    }
                    if(p.transition?.coachRecoveryRequest||
                        (next.slice(old.length).some(w=>w.coachRecoveryDecision)&&!p.transition?.automaticRecoveryRequest)){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition?.coachRecoveryRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('COACH_RECOVERY_REVIEW_CHANGED');
                    }
                    if(p.transition?.phaseSelection||p.transition?.coachPhaseRequest||
                        next.slice(old.length).some(w=>w.coachPhaseDecision)){
                        const rebuilt=await reviewPlanOperation(workspace,p.transition?.coachPhaseRequest);
                        if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                            return fail('COACH_PHASE_REVIEW_CHANGED');
                    }
                    if(!same(current.continuous,p.plan.continuous)||current.weeks.some(w=>w.status!=='completed')||
                        next.length<=old.length||next.slice(old.length).some(w=>w.status!=='planned'))return fail('INVALID_CONTINUOUS_APPEND');
                    if(old.some((w,i)=>!same(w,next[i])))return fail('PROTECTED_WEEK_CHANGED');
                    const calendar=extendCalendar(current,p.plan);
                    if(calendar.status!=='calendar_ready'||!same(calendar.calendar??null,p.plan.calendar??null))return fail('CALENDAR_APPEND_MISMATCH');
                    const expected=appendContinuousWeeks(current,next.slice(old.length));
                    if(expected.status!=='history_ready'||!same(expected.weeks,p.plan.weeks)||
                        !same(expected.archivedBlocks,p.plan.archivedBlocks??[]))return fail('ARCHIVE_LAYOUT_MISMATCH');
                }else if(!same(current.weeks,p.plan.weeks)||!same(current.archivedBlocks??[],p.plan.archivedBlocks??[])||
                    current.policyVersion!==p.plan.policyVersion||!same(current.calendar??null,p.plan.calendar??null))return fail('METADATA_CHANGE_ONLY');
            }else{
                if(p.operation==='swap_exercise'){
                    const rebuilt=await reviewPlanOperation(workspace,p.transition?.swapRequest);
                    if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                        return fail('SWAP_REVIEW_CHANGED');
                }
                if(current.weeks.length!==p.plan.weeks.length||!same(current.archivedBlocks??[],p.plan.archivedBlocks??[])||!same(current.calendar??null,p.plan.calendar??null))
                    return fail('PROTECTED_PLAN_CHANGED');
                const allowed=new Set(p.scopeWeekIds??[]);
                if(current.weeks.some((w,i)=>!allowed.has(w.id)&&!same(w,p.plan.weeks[i])||
                    locked.has(w.status)&&!same(w,p.plan.weeks[i])))return fail('PROTECTED_WEEK_CHANGED');
                const reviewedReduction=p.transition?.constructionRequest?.reviewedDoseReduction===true&&['refresh','restart'].includes(p.operation);
                // A reviewed reduction carried each swapped lift back: its slot's
                // sets may change, its lift may not.
                const held=w=>{if(!reviewedReduction)return w;const i=current.weeks.indexOf(w);
                    return carrySwaps(w,p.plan.weeks[i],p.transition.constructionRequest.construction.input.catalog)?.held??w;};
                for(const [i,w] of current.weeks.entries())if(allowed.has(w.id)&&checkProtection(held(w),p.plan.weeks[i],p.operation==='swap_exercise'?p.transition?.swapRequest?.exerciseSwap:null,p.operation==='swap_exercise'?p.transition?.exerciseSwap:null))return fail('PROTECTED_SLOT_CHANGED');
            }
        }else if(current)return fail('PLAN_ID_CONFLICT');
        if(p.operation==='restart_archived'){
            const rebuilt=await reviewPlanOperation(workspace,p.transition?.archivedRestartRequest);
            if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                return fail('ARCHIVED_RESTART_REVIEW_CHANGED');
        }
        if(p.operation==='import_shared_week'||p.operation==='import_shared_cycle'){
            const rebuilt=await reviewPlanOperation(workspace,p.transition?.sharedImportRequest);
            if(rebuilt.status!=='operation_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
                return fail('SHARED_IMPORT_REVIEW_CHANGED');
        }
        const kept=structuredClone(reviewedDocument(current,p));
        if(!same(kept,p.plan))return fail('PLAN_EDIT_HISTORY_CHANGED');
        const plans=updates.has(p.operation)?workspace.plans.map(x=>x.id===p.plan.id?kept:structuredClone(x)):
            [...structuredClone(workspace.plans),kept];
        const next={...structuredClone(workspace),revision:workspace.revision+1,plans};
        if(!validateWorkspace(next))return fail('INVALID_RESULT_WORKSPACE');
        return {status:'operation_applied_for_persistence',workspace:next,appliedFingerprint:review.approvalFingerprint};
    }catch(e){return fail('APPLY_CONTRACT_INVALID',String(e?.message??e));}
}
