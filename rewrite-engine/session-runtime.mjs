import {validDeferredPercentageExercise,sameWorkoutPercentageReview,effectivePercentageExercise} from './same-workout-percentage.mjs';
import {firstExposureWarmups} from './warmup-policy.mjs';
import {validUnconfiguredInventory,isUnconfiguredWorkoutIdentity,UNCONFIGURED_GYM_ID,unconfiguredDefaultGymId,validLogicalReplacementStock} from './manual-workout-context.mjs';
import {partitionEquipmentRows,scopedEquipmentReceiptId,validEquipmentReceiptPartition} from './mixed-equipment-receipts.mjs';
import {validLiveCustomSnapshot,validFreestyleCustomSnapshot} from './custom-exercise-catalog.mjs';
import {applyUnstartedEquipmentSwitch,applyEquipmentSwitchUndo,effectiveEquipmentSwitches,equipmentActualDependency} from './equipment-switch.mjs';
import {timerIdentity,restRemainingMs,projectWorkoutDuration} from './workout-clock.mjs';
import {validateIssuedPercentage} from './percentage-prescription.mjs';
import {validReviewedLegacyPercentage} from './legacy-percentage-issuance-contract.mjs';
import {validLegacyAdvancedIssued} from './legacy-advanced-progression.mjs';
import {validTemporaryLoad} from './temporary-load.mjs';
import {validStrengthScheme} from './strength-scheme.mjs';
import {validIssuedBridge} from './rep-flex.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {compileLegacyEffortProfile} from './legacy-effort-profile.mjs';
import {compileRuntimeGroups,groupFor,groupAllowsResolve,groupAllowsUndo,groupRestTimer,freestyleSupersetSchedule} from './pair-runtime.mjs';
import {compilePairSchedule,compileLiveAlternatingSchedule,validateCatalogPairs} from './pair-policy.mjs';
import {loadHundredths,loadAtOrBelow,resolveLoadInventory,validDeferredInventory,confirmDeferredInventory} from './load-inventory.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {validateLivePolicy,reviewLiveAdjustment,reviewAdaptiveRest} from './live-adjustment.mjs';
import {validateIssuedTechnique,extensionRows,extensionCanComplete,mustStopExtension,reviewTechniqueActualCorrection,reviewManualAmplifier,reviewManualAmplifierHold} from './technique-runtime.mjs';
import {entryText,isSharedEntry} from './history-sharing.mjs';

// Pure runtime state machine. The UI supplies time and event IDs; no wall
// clock, background interval, storage, or implicit progression side effects.
// The immutable issued target and actual performance have separate ownership.
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const key=v=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const validIdentity=v=>v&&fields.every(k=>key(v[k]));
const refuse=(reason)=>({status:'session_unresolved',reason,state:null});
const ok=(state,reason)=>({status:'session_ready',reason,state});
const validActual=a=>a&&loadHundredths(a.load)!==null&&int(a.reps,1,100)&&
    (a.rir===null||int(a.rir,0,10))&&['lb','kg'].includes(a.unit);
const validActualEffort=a=>validActual(a)&&(a.rirSource===undefined||a.rir!==null&&['reported','prefilled'].includes(a.rirSource));
// A first exposure has a real prescription but no chosen working weight.
// This narrowly scoped version accepts only ordinary scheduled accessory work
// with confirmed physical stock. Actuals remain numeric and stock checked.
function validFirstStrengthDiscovery(ex,input){
    const q=ex.firstExposureLoad,scheme=ex.strengthScheme,context=ex.progressionContext;
    const stock=resolveLoadInventory(q.inventory);
    const warmups=firstExposureWarmups({role:ex.role,unit:ex.unit,enabled:q.warmups});
    const work=ex.targets.filter(t=>t?.kind==='working');
    if(Object.keys(q).sort().join(',')!=='inventory,policyVersion,warmups'||!input.planId||input.freestyle||
        input.temporarySession||input.interruptionReturn||input.shortSession||input.executionGroups?.some(g=>g.optionIds.includes(ex.identity.slotId))||
        !warmups||stock.status!=='inventory_ready'||stock.unit!==ex.unit||!stock.loads.some(n=>n>0)||
        isUnconfiguredWorkoutIdentity(ex.identity)||ex.warmupsEnabled!==undefined||ex.percentageProtocol||ex.legacyPercentage||
        ex.legacyAdvancedIssuance||ex.technique||ex.manualEffort||ex.livePolicy||ex.temporaryLoad||ex.interruptionReturn||
        ex.amplifierHold||ex.amplifierReentry||JSON.stringify(ex.targets.slice(0,warmups.length))!==JSON.stringify(warmups)||
        ex.targets.length!==warmups.length+work.length)return false;
    const top=scheme!==undefined;
    if(top?ex.role!=='primary_strength'||context!==undefined||!validStrengthScheme(scheme)||
        scheme.sets!==work.length:
        !validProgressionContext(context)||
        !['double','linear','dynamic'].includes(context.method)||
        context.sets!==work.length)return false;
    return work.every((t,i)=>{
        const expected=top?scheme.rows[i]:context;
        return t.load===null&&t.unit===ex.unit&&t.owner==='prescription'&&
            int(t.reps,expected.reps[0],expected.reps[1])&&t.rir===expected.rir&&
            !t.repBridge&&!t.amrap&&!t.failure&&!t.percentage&&
            (top?t.strengthSetKind===expected.kind&&JSON.stringify(t.repRange)===JSON.stringify(expected.reps):t.strengthSetKind===undefined);
    });
}
function validUnsetLoadExercise(ex,input){
    const q=ex.firstExposureLoad,context=ex.progressionContext;
    if(q?.policyVersion==='first-strength-discovery-v1')return validFirstStrengthDiscovery(ex,input);
    const stock=resolveLoadInventory(q?.inventory);
    const bodyweight=q?.policyVersion==='unconfigured-bodyweight-v1';
    const manual=q?.policyVersion==='unconfigured-manual-load-v1';
    const extended=bodyweight||manual||q?.policyVersion==='first-exposure-load-v2';
    return (extended||q?.policyVersion==='first-exposure-load-v1')&&Object.keys(q).sort().join(',')==='inventory,policyVersion'&&
        !!input.planId&&!input.freestyle&&(extended||!input.shortSession)&&!input.temporarySession&&!input.interruptionReturn&&
        (['hypertrophy_compound','hypertrophy_isolation'].includes(ex.role)||manual&&['primary_strength','secondary_strength'].includes(ex.role))&&
        validProgressionContext(context)&&(bodyweight?context.method==='ladder':['double','dynamic','linear'].includes(context.method))&&
        !context.straightCurve&&!ex.strengthScheme&&!ex.percentageProtocol&&!ex.legacyPercentage&&!ex.legacyAdvancedIssuance&&
        !ex.manualEffort&&!ex.technique&&!ex.amplifierHold&&!ex.amplifierReentry&&!ex.temporaryLoad&&!ex.interruptionReturn&&!ex.livePolicy&&
        !ex.warmupsEnabled&&(extended||!input.executionGroups?.some(g=>g.optionIds.includes(ex.identity.slotId)))&&
        (!bodyweight||EXERCISES.some(e=>e.id===ex.identity.exerciseId&&e.flags?.bodyweight===true))&&
        (manual||bodyweight?validUnconfiguredInventory(q.inventory)&&q.inventory.unit===ex.unit&&isUnconfiguredWorkoutIdentity(ex.identity):
            !isUnconfiguredWorkoutIdentity(ex.identity)&&stock.status==='inventory_ready'&&stock.unit===ex.unit&&stock.loads.some(n=>n>0))&&
        ex.targets.every(t=>t&&(bodyweight?t.load===0:t.load===null)&&t.kind==='working'&&t.owner==='prescription'&&
            int(t.reps,context.reps[0],context.reps[1])&&t.rir===context.rir&&!t.repBridge&&!t.amrap&&!t.percentage&&!t.failure);
}
// Recommendations are a projection of the performed top set, never an
// invented issued weight. Recompute only pending backoffs after edits/undo;
// logged targets and actuals remain historical facts.
function refreshFirstStrengthBackoffs(state,slotId){
    const ex=state.issuance.exercises.find(e=>e.identity.slotId===slotId);
    if(ex?.firstExposureLoad?.policyVersion!=='first-strength-discovery-v1'||!ex.strengthScheme)return;
    const rows=state.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='working');
    const actual=rows.find(r=>r.position===1&&r.status==='performed')?.actual;
    const stock=resolveLoadInventory(ex.firstExposureLoad.inventory);
    const usable=actual&&actual.rir!==null&&actual.rir>=ex.strengthScheme.rows[0].rir&&
        actual.reps>=ex.strengthScheme.rows[0].reps[0]&&!actual.pain&&!actual.interrupted&&!actual.nonComparable&&!actual.techniqueBreakdown;
    const n=usable?loadAtOrBelow(stock.loads,Math.floor(loadHundredths(actual.load)*900/1000)):null;
    for(const row of rows.filter(r=>r.position>1&&r.status==='pending'))row.target={...structuredClone(row.issuedTarget),load:n>0?n/100:null};
}
function unsetLoadActualStock(state,row,actual){
    const replacement=state.liveAddedExercises?.find(e=>e.identity.slotId===row.identity.slotId&&e.logicalReplacementStock);
    // Typed-in weights: any weight in the same unit, as a planned lift with no
    // saved weights takes (below). The list typed for the swap isn't a limit.
    if(replacement)return validLogicalReplacementStock(replacement.inventory,actual.unit)&&actual.load>0&&loadHundredths(actual.load)!==null;
    const issued=state.issuance.exercises.find(e=>e.identity.slotId===row.identity.slotId),q=issued?.firstExposureLoad;
    if(!q)return true;
    if(!fields.every(k=>issued.identity[k]===row.identity[k]))return false;
    if(q.policyVersion==='unconfigured-bodyweight-v1')return validUnconfiguredInventory(q.inventory)&&
        isUnconfiguredWorkoutIdentity(row.identity)&&q.inventory.unit===actual.unit&&actual.load===0;
    if(q.policyVersion==='unconfigured-manual-load-v1')return validUnconfiguredInventory(q.inventory)&&
        isUnconfiguredWorkoutIdentity(row.identity)&&q.inventory.unit===actual.unit&&actual.load>0&&loadHundredths(actual.load)!==null;
    const stock=resolveLoadInventory(q.inventory);
    return stock.status==='inventory_ready'&&stock.unit===actual.unit&&actual.load>0&&stock.loads.includes(loadHundredths(actual.load));
}
const identityKey=i=>JSON.stringify(fields.map(k=>i[k]));
// Use the reviewed event's inventory, not a mutable row or guessed grid.
function supplementalActualStock(state,row,actual){
    if(!row.manualSupplementalSet)return true;
    const event=state.events.find(e=>e.type==='add_live_set'&&JSON.stringify([e.review?.slotId,'supplemental',e.id])===row.id);
    const stock=resolveLoadInventory(event?.review?.inventory);
    return stock.status==='inventory_ready'&&stock.unit===actual.unit&&stock.loads.includes(loadHundredths(actual.load));
}
// Unscheduled issuance has a distinct, strictly bounded schema. This
// validation also runs during cold replay; arbitrary extra context cannot
// be used to bypass the scheduled calendar/advanced-prescription guards.
// Zero is allowed only for a known unweighted bodyweight movement
// with an explicit zero-only physical inventory, never missing stock.
export function freestyleStockInventory(exerciseId,inventory){
    const stock=resolveLoadInventory(inventory);
    if(stock.status!=='inventory_ready')return stock;
    const bodyweight=EXERCISES.find(e=>e.id===exerciseId)?.flags?.bodyweight===true;
    const loads=bodyweight?(inventory.kind==='exact'&&inventory.loads.length===1&&stock.loads.length===1&&stock.loads[0]===0?[0]:[]):stock.loads.filter(n=>n>0);
    return loads.length?{...stock,loads}:{status:'inventory_unresolved',reason:'FREESTYLE_EXACT_STOCK_REQUIRED'};
}
// An incomplete registered stock is not a load grid. Only an explicit
// loaded-machine/dumbbell convention and freshly confirmed numeric list
// can be used here; bodyweight and plate-loading scopes retain their fences.
export function freestyleDeferredConvention(exerciseId,source){
    const ex=EXERCISES.find(e=>e.id===exerciseId);
    if(!validDeferredInventory(source)||source.scope.startsWith('limit:')||
        !['external_load','dumbbell_per_hand','cable_stack','machine_stack'].includes(source.convention)||
        ex?.flags?.bodyweight||ex?.flags?.barbell||ex?.equipment?.some(x=>x==='barbell'||x==='smith'))return null;
    return ex||exerciseId?.startsWith('custom:')?source.convention:null;
}
export function validFreestyleManualStock(exerciseId,binding,raw=binding?.inventory){
    const m=binding?.manualStock,convention=freestyleDeferredConvention(exerciseId,m?.source);
    if(!m||Object.keys(m).sort().join(',')!=='accepted,limits,registryRevision,source,stockId'||m.accepted!==true||
        !int(m.registryRevision,1,Number.MAX_SAFE_INTEGER)||!key(m.stockId)||!convention||!Array.isArray(m.limits)||m.limits.length>500||
        !m.limits.every(i=>validDeferredInventory(i)&&i.scope==='limit:'+({machine_stack:'machine',cable_stack:'machine',dumbbell_per_hand:'dumbbell'}[convention])))return false;
    const confirmed=confirmDeferredInventory(m.source,raw,convention,m.limits);
    return confirmed.status==='inventory_ready'&&confirmed.inventory.loads.every(n=>n>0)&&
        JSON.stringify(confirmed.inventory)===JSON.stringify(binding.inventory);
}
export function validFreestyleIssuance(input){
    const f=input?.freestyle;
    const empty=Array.isArray(input?.exercises)&&input.exercises.length===0;
    const progression=f?.progression,reconfirmed=f?.reconfirmedRoutine,paired=f?.pairedRoutine;
    if(!f||Object.keys(f).sort().join(',')!==(empty?'emptyGymId,inventory,kind,schemaVersion':progression&&paired?'inventory,kind,pairedRoutine,progression,schemaVersion':progression?'inventory,kind,progression,schemaVersion':reconfirmed&&paired?'inventory,kind,pairedRoutine,reconfirmedRoutine,schemaVersion':reconfirmed?'inventory,kind,reconfirmedRoutine,schemaVersion':paired?'inventory,kind,pairedRoutine,schemaVersion':'inventory,kind,schemaVersion')||f.schemaVersion!==1||f.kind!=='authored_unscheduled'||
        input.planRevision!=='freestyle-v1'||Object.keys(input).some(k=>!['workoutId','planRevision','issuedAt','exercises','freestyle','restTimerPolicy','effortEvidencePolicy',...(paired?['executionGroups']:[])].includes(k))||
        !Array.isArray(input.exercises)||!int(input.exercises.length,0,30)||!Array.isArray(f.inventory)||f.inventory.length!==input.exercises.length||empty&&!key(f.emptyGymId))
        return false;
    const slots=new Set(),gyms=new Set();
    for(const [i,e] of input.exercises.entries()){
        const binding=f.inventory[i];
        if(!e||Object.keys(e).sort().join(',')!==(e.customCatalog?'customCatalog,identity,role,targets,unit':'identity,role,targets,unit')||!validIdentity(e.identity)||
            Object.keys(e.identity).sort().join(',')!=='attachmentId,equipmentInstanceId,exerciseId,gymId,slotId'||
            slots.has(e.identity.slotId)||!['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)||
            !binding||Object.keys(binding).sort().join(',')!==(binding.manualStock?'inventory,manualStock,slotId':'inventory,slotId')||binding.slotId!==e.identity.slotId||
            !Array.isArray(e.targets)||!int(e.targets.length,1,20))return false;
        const entry=e.identity.exerciseId.startsWith('custom:')?(validFreestyleCustomSnapshot(e.customCatalog,e.identity.exerciseId)?e.customCatalog.entry:null):EXERCISES.find(x=>x.id===e.identity.exerciseId);
        if(!entry||typeof entry.flags?.compound!=='boolean'||(!e.identity.exerciseId.startsWith('custom:')&&e.customCatalog!==undefined)||e.role!==(entry.flags.compound?'hypertrophy_compound':'hypertrophy_isolation') )return false;
        slots.add(e.identity.slotId);gyms.add(e.identity.gymId);
        if(binding.manualStock&&(progression||paired&&!reconfirmed||!validFreestyleManualStock(e.identity.exerciseId,binding)))return false;
        const stock=freestyleStockInventory(e.identity.exerciseId,binding.inventory);
        if(stock.status!=='inventory_ready'||stock.unit!==e.unit||
            e.targets.some(t=>!t||Object.keys(t).sort().join(',')!=='kind,load,owner,reps,restSeconds,rir,unit'||
                t.kind!=='working'||t.owner!=='manual'||t.rir===null||t.unit!==e.unit||!int(t.restSeconds,0,900)||
                !(t.load===null&&!progression&&!paired&&!reconfirmed&&!binding.manualStock&&stock.loads.some(n=>n>0)&&int(t.reps,1,100)&&int(t.rir,0,10)||validActual(t)&&stock.loads.includes(loadHundredths(t.load)))))return false;
    }
    if(paired&&(empty||reconfirmed&&(paired.routineId!==reconfirmed.routineId||paired.saveOperationId!==reconfirmed.saveOperationId||paired.workspaceRevision!==reconfirmed.workspaceRevision)||progression&&(paired.routineId!==progression.routineId||paired.saveOperationId!==progression.saveOperationId||paired.workspaceRevision!==progression.workspaceRevision)||Object.keys(paired).sort().join(',')!=='accepted,policyVersion,routineId,saveOperationId,workspaceRevision'||
        paired.accepted!==true||paired.policyVersion!=='freestyle-paired-routine-v1'||!key(paired.routineId)||!key(paired.saveOperationId)||!int(paired.workspaceRevision,0,Number.MAX_SAFE_INTEGER-1)||
        !Array.isArray(input.executionGroups)||!int(input.executionGroups.length,1,15)||input.executionGroups.some(g=>!g||Object.keys(g).sort().join(',')!=='id,kind,optionIds,schedule'||!['ordered_sequence','superset'].includes(g.kind)||(g.kind==='ordered_sequence'?g.schedule!==null:!g.schedule))))return false;
    if(reconfirmed&&(!f.inventory.some(x=>x.manualStock)||empty||progression||Object.keys(reconfirmed).sort().join(',')!=='accepted,policyVersion,routineId,saveOperationId,workspaceRevision'||
        reconfirmed.accepted!==true||reconfirmed.policyVersion!=='freestyle-reconfirmed-routine-v1'||!key(reconfirmed.routineId)||!key(reconfirmed.saveOperationId)||!int(reconfirmed.workspaceRevision,0,Number.MAX_SAFE_INTEGER-1)))return false;
    if(progression){
        if(empty||Object.keys(progression).sort().join(',')!=='accepted,decisions,policyVersion,routineId,saveOperationId,workspaceRevision'||
            progression.policyVersion!=='freestyle-progression-v1'||progression.accepted!==true||
            !key(progression.routineId)||!key(progression.saveOperationId)||!int(progression.workspaceRevision,0,Number.MAX_SAFE_INTEGER-1)||
            !Array.isArray(progression.decisions)||progression.decisions.length!==input.exercises.length)return false;
        const tv=t=>t&&Object.keys(t).sort().join(',')==='load,reps,restSeconds,rir,unit'&&validActual(t)&&t.rir!==null&&int(t.restSeconds,0,900);
        for(const [i,d] of progression.decisions.entries()){
            const e=input.exercises[i],stock=freestyleStockInventory(e.identity.exerciseId,f.inventory[i].inventory);
            if(!d||Object.keys(d).some(k=>!['slotId','exerciseId','unit','sets','action','reason','previous','next','sourceWorkoutId','sourceRevision','sourceCompletedAt','actualSets','stockEvidence'].includes(k))||
                d.slotId!==e.identity.slotId||d.exerciseId!==e.identity.exerciseId||d.unit!==e.unit||d.sets!==e.targets.length||
                !['hold','load','reps'].includes(d.action)||!key(d.reason)||!tv(d.previous)||!tv(d.next)||d.previous.unit!==e.unit||d.next.unit!==e.unit||!stock.loads.includes(loadHundredths(d.previous.load))||!stock.loads.includes(loadHundredths(d.next.load))||
                (d.sourceWorkoutId===null?(d.sourceRevision!==undefined||d.sourceCompletedAt!==undefined||d.actualSets!==undefined):
                    !key(d.sourceWorkoutId)||d.sourceWorkoutId===input.workoutId||!int(d.sourceRevision,1,Number.MAX_SAFE_INTEGER)||!int(d.sourceCompletedAt,1,input.issuedAt)))return false;
            const targetMatches=(t,v)=>['load','unit','reps','rir','restSeconds'].every(k=>t[k]===v[k]);
            if(!targetMatches(e.targets[0],d.next))return false;
            if(d.action!=='hold'){
                if(d.sourceWorkoutId===null||!d.stockEvidence||!Array.isArray(d.actualSets)||d.actualSets.length!==d.sets||
                    !e.targets.every(t=>targetMatches(t,d.next))||d.previous.rir!==d.next.rir||d.previous.restSeconds!==d.next.restSeconds||
                    !d.actualSets.every((s,j)=>s&&Object.keys(s).sort().join(',')==='load,position,reps,rir'&&s.position===j+1&&s.load===d.previous.load&&
                        int(s.reps,d.previous.reps+1,100)&&int(s.rir,d.previous.rir,10)))return false;
                if(d.action==='reps'&&(d.next.load!==d.previous.load||d.next.reps!==d.previous.reps+1)||
                    d.action==='load'&&(d.next.load<=d.previous.load||d.next.reps>d.previous.reps))return false;
            }
            if(d.stockEvidence){
                const s=d.stockEvidence,load=loadHundredths(d.previous.load),next=stock.loads.filter(n=>n>load).sort((a,b)=>a-b)[0];
                if(Object.keys(s).sort().join(',')!=='currentLoad,nextRegisteredLoad,registryRevision,unit,withinTenPercent'||
                    !int(s.registryRevision,1,Number.MAX_SAFE_INTEGER)||s.unit!==e.unit||s.currentLoad!==d.previous.load||!stock.loads.includes(load)||
                    s.nextRegisteredLoad!==(next===undefined?null:next/100)||s.withinTenPercent!==(next!==undefined&&10*next<=11*load)||
                    d.action==='load'&&(!s.withinTenPercent||d.next.load!==s.nextRegisteredLoad))return false;
            }
        }
    }
    return empty||gyms.size===1;
}
const FREESTYLE_EVENTS=new Set(['complete','skip','undo','edit_actual','edit_pending','level_remaining','undo_level_remaining','finish','correct_finished_actual',
    'reorder_live_exercises','edit_live_roster','edit_manual_warmup','edit_live_sequence','add_live_exercise','add_live_set','remove_live_set','adjust_rest','dismiss_rest','control_rest','recover_clock',
    'pause_workout_duration','resume_workout_duration','reset_workout_duration']);
function validFreestyleEvent(state,event){
    if(!validFreestyleIssuance(state.issuance)||!FREESTYLE_EVENTS.has(event.type))return false;
    if(event.type==='edit_live_sequence'&&(!['add','add_superset','remove','convert','select','undo_selection','undo_change'].includes(event.sequenceChange?.action)||state.issuance.freestyle.pairedRoutine&&state.issuance.freestyle.progression))return false;
    if(event.type==='edit_manual_warmup'&&event.warmupChange?.action==='add'){
        const q=event.warmupChange,review=reviewManualWarmupChange(state,q);
        if(review.status!=='manual_warmup_review')return false;
        const inventory=state.issuance.freestyle.inventory.find(v=>v.slotId===q.slotId)?.inventory??state.liveAddedExercises?.find(e=>e.identity.slotId===q.slotId)?.inventory;
        const stock=freestyleStockInventory(review.identity.exerciseId,inventory);
        return stock.status==='inventory_ready'&&stock.unit===review.target.unit&&stock.loads.includes(loadHundredths(review.target.load));
    }
    if(event.type==='level_remaining'){
        const q=event.review,row=state.rows.find(r=>r.identity.slotId===q?.slotId&&r.kind==='working'&&r.status==='pending');
        const inventory=state.issuance.freestyle.inventory.find(v=>v.slotId===q?.slotId)?.inventory??state.liveAddedExercises?.find(e=>e.identity.slotId===q?.slotId)?.inventory;
        const stock=freestyleStockInventory(row?.identity.exerciseId,inventory);
        return stock.status==='inventory_ready'&&stock.unit===q?.unit&&stock.loads.includes(loadHundredths(q?.load))&&
            (q.status!=='average_working_draft_review'||JSON.stringify(q.stock)===JSON.stringify({unit:stock.unit,loads:[...new Set(stock.loads)].sort((a,b)=>a-b)}));
    }
    const value=event.type==='edit_pending'?event.target:
        ['complete','edit_actual','correct_finished_actual'].includes(event.type)?event.actual:null;
    if(!['complete','edit_actual','correct_finished_actual','edit_pending'].includes(event.type))return true;
    const row=state.rows.find(r=>r.id===event.rowId);
    const inventory=state.issuance.freestyle.inventory.find(v=>v.slotId===row?.identity.slotId)?.inventory??
        state.liveAddedExercises?.find(e=>e.identity.slotId===row?.identity.slotId)?.inventory;
    const stock=freestyleStockInventory(row?.identity.exerciseId,inventory);
    return validActual(value)&&stock.status==='inventory_ready'&&stock.unit===value.unit&&stock.loads.includes(loadHundredths(value.load));
}
export function issueWorkout(input){return issueWorkoutWithPolicy(input,false);}
function issueWorkoutWithPolicy(input,replaying){
    if(!input||!key(input.workoutId)||!key(input.planRevision)||!int(input.issuedAt,1,Number.MAX_SAFE_INTEGER)||
        !Array.isArray(input.exercises)||!int(input.exercises.length,input.freestyle?.emptyGymId?0:1,30))return refuse('INVALID_ISSUANCE');
    if(input.amplifierTriggerPolicy!==undefined&&input.amplifierTriggerPolicy!=='all-working-sets-v2')
        return refuse('INVALID_AMPLIFIER_TRIGGER_POLICY');
    // New sessions always use the stricter rule. Legacy unversioned
    // issuance is preserved only when reconstructing recorded events.
    if(!replaying&&input.exercises.some(e=>e?.technique))
        input={...input,amplifierTriggerPolicy:'all-working-sets-v2'};
    if(input.effortEvidencePolicy!==undefined&&input.effortEvidencePolicy!=='reported-effort-v1')
        return refuse('INVALID_EFFORT_EVIDENCE_POLICY');
    // Preserve historical replay authority. Newly issued workouts carry the
    // stricter evidence contract for their entire event stream.
    if(!replaying)input={...input,effortEvidencePolicy:'reported-effort-v1'};
    if(input.restTimerPolicy!==undefined&&input.restTimerPolicy!=='exact-source-v2')
        return refuse('INVALID_REST_TIMER_POLICY');
    if(!replaying)input={...input,restTimerPolicy:'exact-source-v2'};
    if(input.freestyle!==undefined&&!validFreestyleIssuance(input)||input.planRevision==='freestyle-v1'&&!input.freestyle)
        return refuse('INVALID_FREESTYLE_ISSUANCE');
    if(input.percentageDiscoverySequence!==undefined&&(input.percentageDiscoverySequence!=='per-slot-v1'||
        input.exercises.filter(e=>e?.deferredPercentage).length!==2||!input.planId||input.freestyle))
        return refuse('INVALID_PERCENTAGE_DISCOVERY_SEQUENCE');
    const contextFields=['planId','weekId','dayId'];
    if(contextFields.some(k=>input[k]!==undefined)&&!contextFields.every(k=>key(input[k])))
        return refuse('INCOMPLETE_WORKOUT_PLAN_CONTEXT');
    const slots=new Set(),rows=[];
    for(const exercise of input.exercises){
        if(!validIdentity(exercise?.identity)||slots.has(exercise.identity.slotId)||
            !['lb','kg'].includes(exercise.unit)||!Array.isArray(exercise.targets)||
            !int(exercise.targets.length,1,30))return refuse('INVALID_ISSUED_EXERCISE');
        if(exercise.deferredPercentage!==undefined&&!validDeferredPercentageExercise(exercise,input))return refuse('INVALID_DEFERRED_PERCENTAGE_ISSUANCE');
        if(exercise.firstExposureLoad!==undefined&&!validUnsetLoadExercise(exercise,input))return refuse('INVALID_FIRST_EXPOSURE_LOAD');
        if(exercise.customCatalog!==undefined?!validLiveCustomSnapshot(exercise.customCatalog,exercise.identity.exerciseId):
            !replaying&&exercise.identity.exerciseId.startsWith('custom:'))return refuse('PLANNED_CUSTOM_SNAPSHOT_REQUIRED');
        if(exercise.warmupsEnabled!==undefined&&(typeof exercise.warmupsEnabled!=='boolean'||
            !['primary_strength','secondary_strength'].includes(exercise.role)||
            !(exercise.progressionContext?.method==='double'&&!exercise.progressionContext.straightCurve||
                exercise.role==='primary_strength'&&validStrengthScheme(exercise.strengthScheme)&&exercise.strengthScheme.phase==='strength_accumulation'&&
                (!exercise.strengthScheme.curve||exercise.strengthScheme.curve.week===1))||exercise.percentageProtocol||
            exercise.warmupsEnabled===false&&exercise.targets.some(t=>t.kind==='warmup')))
            return refuse('INVALID_ISSUED_WARMUP_POLICY');
        if(!validateLivePolicy(exercise.livePolicy,exercise.unit))return refuse('INVALID_LIVE_POLICY');
        if(!validateIssuedTechnique(exercise.technique,exercise.unit))return refuse('INVALID_ISSUED_TECHNIQUE');
        const hold=exercise.amplifierHold;
        if(hold!==undefined&&(!hold||hold.policyVersion!=='amplifier-exposure-hold-v1'||
            !['myo_reps','drop_set','lengthened_partials','rest_pause'].includes(hold.type)||
            !key(hold.receiptId)||hold.reason!=='ADVERSE_PREVIOUS_EXTENSION'||exercise.technique!==undefined||
            exercise.livePolicy||exercise.temporaryLoad||exercise.interruptionReturn||
            exercise.targets.some(t=>t.owner!=='prescription')))
            return refuse('INVALID_AMPLIFIER_EXPOSURE_HOLD');
        const injuryHold=exercise.injuryAmplifierHold;
        if(injuryHold!==undefined&&(!injuryHold||injuryHold.policyVersion!=='injury-amplifier-hold-v1'||
            !['myo_reps','drop_set','lengthened_partials','rest_pause'].includes(injuryHold.type)||
            !Array.isArray(injuryHold.injuryEventIds)||!injuryHold.injuryEventIds.length||injuryHold.injuryEventIds.some(id=>!key(id))||
            exercise.technique!==undefined||exercise.amplifierReentry!==undefined||exercise.amplifierHold!==undefined))
            return refuse('INVALID_INJURY_AMPLIFIER_HOLD');
        const reentry=exercise.amplifierReentry;
        if(reentry!==undefined&&(!reentry||reentry.policyVersion!=='amplifier-reentry-v1'||
            !exercise.technique||hold!==undefined||!key(reentry.adverseReceiptId)||
            !Array.isArray(reentry.heldReceiptIds)||reentry.heldReceiptIds.length!==2||
            reentry.heldReceiptIds.some(id=>!key(id)||id===reentry.adverseReceiptId)||
            new Set(reentry.heldReceiptIds).size!==2||exercise.livePolicy||
            exercise.temporaryLoad||exercise.interruptionReturn||
            exercise.targets.some(t=>t.owner!=='prescription')))
            return refuse('INVALID_AMPLIFIER_REENTRY');


        slots.add(exercise.identity.slotId);
        let position=0,workingSeen=false;
        for(const [index,t] of exercise.targets.entries()){
            if(!t||!['warmup','working'].includes(t.kind)||!(exercise.deferredPercentage!==undefined?t.load===null&&int(t.reps,1,100)&&(int(t.rir,0,10)||exercise.deferredPercentage.preparationRole&&t.kind==='warmup'&&t.rir===null):exercise.firstExposureLoad!==undefined?(exercise.firstExposureLoad.policyVersion==='unconfigured-bodyweight-v1'?t.load===0:t.load===null)&&int(t.reps,1,100)&&(int(t.rir,0,10)||exercise.firstExposureLoad.policyVersion==='first-strength-discovery-v1'&&t.kind==='warmup'&&t.rir===null):(input.freestyle&&t.load===null&&t.kind==='working'&&int(t.reps,1,100)&&int(t.rir,0,10)||validActual(t)))||t.unit!==exercise.unit||
                !int(t.restSeconds,0,900)||!['prescription','manual'].includes(t.owner)||
                (t.kind==='warmup'&&workingSeen))return refuse('INVALID_ISSUED_TARGET');
            if(t.kind==='working'){workingSeen=true;position++;}
            rows.push({id:JSON.stringify([exercise.identity.slotId,index+1]),
                identity:structuredClone(exercise.identity),kind:t.kind,
                position:t.kind==='working'?position:null,issuedTarget:structuredClone(t),
                target:structuredClone(t),status:'pending',actual:null,completedAt:null});
        }
        if(position<1||position>20)return refuse('INVALID_WORKING_SET_COUNT');
        const scheme=exercise.strengthScheme,working=exercise.targets.filter(t=>t.kind==='working');
        if(exercise.legacyAdvancedIssuance!==undefined&&!validLegacyAdvancedIssued(exercise,input))return refuse('INVALID_LEGACY_ADVANCED_ISSUANCE');
        if(exercise.legacyPercentage!==undefined&&!validReviewedLegacyPercentage(exercise,input))
            return refuse('INVALID_LEGACY_PERCENTAGE_ISSUANCE');
        if(exercise.logicalPercentageStock!==undefined&&(exercise.logicalPercentageStock!==true||!exercise.percentageProtocol||!isUnconfiguredWorkoutIdentity(exercise.identity)||!['rippler','jt','gzclp'].includes(exercise.percentageProtocol.scheme)))return refuse('INVALID_LOGICAL_PERCENTAGE_STOCK');
        if(exercise.percentageProtocol&&isUnconfiguredWorkoutIdentity(exercise.identity)&&exercise.logicalPercentageStock!==true)return refuse('EXACT_LOGICAL_PERCENTAGE_STOCK_REQUIRED');
        if(exercise.percentageProtocol!==undefined&&exercise.deferredPercentage===undefined&&(
            exercise.progressionContext||scheme||exercise.technique||exercise.livePolicy||exercise.temporaryLoad||
            !exercise.role?.endsWith('_strength')||!validateIssuedPercentage({
                protocol:exercise.percentageProtocol,basis:exercise.percentageBasis,identity:exercise.identity,
                planId:input.planId,inventory:exercise.percentageInventory,working,issuedAt:input.issuedAt})))
            return refuse('INVALID_PERCENTAGE_ISSUANCE');
        if(exercise.percentageProtocol===undefined&&working.some(t=>t.percentage===true&&t.permille!==undefined))
            return refuse('PERCENTAGE_PROTOCOL_REQUIRED');
        if(exercise.temporaryLoad!==undefined&&(!input.temporarySession||!exercise.role?.endsWith('_strength')||
            exercise.technique||working.some(t=>t.owner!=='prescription'||t.repBridge)||
            !validTemporaryLoad(exercise.temporaryLoad,working,!!scheme)))
            return refuse('INVALID_TEMPORARY_LOAD_ISSUANCE');
        if(scheme!==undefined&&(!validStrengthScheme(scheme)||scheme.sets!==position||
            exercise.role!=='primary_strength'||exercise.progressionContext!==undefined||exercise.technique!==undefined||
            working.some((t,i)=>t.strengthSetKind!==scheme.rows[i].kind||t.rir!==scheme.rows[i].rir||
                t.reps<scheme.rows[i].reps[0]||t.reps>scheme.rows[i].reps[1]||t.repBridge!==undefined||
                JSON.stringify(t.repRange)!==JSON.stringify(scheme.rows[i].reps)||
                (i>0&&exercise.firstExposureLoad?.policyVersion!=='first-strength-discovery-v1'&&loadHundredths(t.load)>Math.floor(loadHundredths(working[0].load)*.9)))))
            return refuse('INVALID_ISSUED_STRENGTH_SCHEME');
        if(scheme===undefined&&working.some(t=>t.strengthSetKind!==undefined))return refuse('STRENGTH_SCHEME_REQUIRED');
        const context=exercise.progressionContext;
        if(exercise.injuryReturn!==undefined){
            const q=exercise.injuryReturn,stock=resolveLoadInventory(q?.inventory);
            if(q?.status!=='injury_return_review'||q.policyVersion!=='injury-return-v1'||q.medicalSafetyEstablished!==false||q.mayAutoApply!==false||
                !input.planId||q.planId!==input.planId||q.weekId!==input.weekId||input.freestyle||input.shortSession||input.temporarySession||
                input.interruptionReturn||scheme||exercise.percentageProtocol||exercise.technique||exercise.customCatalog||exercise.livePolicy||
                !['hypertrophy_compound','hypertrophy_isolation'].includes(exercise.role)||!validProgressionContext(context)||
                !['double','dynamic','linear'].includes(context.method)||context.straightCurve||
                !key(q.referenceId)||!key(q.sourceWorkoutId)||!key(q.sourceAdjustmentId)||
                !Array.isArray(q.protectedRowIds)||!q.protectedRowIds.length||!q.protectedRowIds.every(key)||
                !Array.isArray(q.resolutionEventIds)||!q.resolutionEventIds.length||!q.resolutionEventIds.every(key)||
                JSON.stringify(q.identity)!==JSON.stringify(exercise.identity)||JSON.stringify(q.context)!==JSON.stringify(context)||
                stock.status!=='inventory_ready'||stock.unit!==exercise.unit||!Number.isFinite(q.maximumReviewLoad)||q.maximumReviewLoad<=0||q.selectedLoad<=0||q.selectedLoad>q.maximumReviewLoad||
                !stock.loads.includes(loadHundredths(q.selectedLoad))||
                JSON.stringify(q.targets)!==JSON.stringify(working.map((t,i)=>({position:i+1,load:t.load,unit:t.unit,reps:t.reps,rir:t.rir})))||
                working.some(t=>t.load!==q.selectedLoad||t.owner!=='prescription'||t.repBridge||t.reps!==context.reps[0]||t.rir!==context.rir))
                return refuse('INVALID_INJURY_RETURN_ISSUANCE');
        }
        const reentryCalibration=exercise.productiveReentryCalibration;
        if(reentryCalibration!==undefined){
            const q=reentryCalibration,stock=resolveLoadInventory(q?.inventory);
            if(!q||q.policyVersion!=='productive-reentry-calibration-v1'||!input.planId||input.freestyle||
                input.shortSession||input.temporarySession||input.interruptionReturn||scheme||exercise.percentageProtocol||
                exercise.technique||exercise.customCatalog||!['hypertrophy_compound','hypertrophy_isolation'].includes(exercise.role)||
                !validProgressionContext(context)||context.phase!=='hypertrophy_accumulation'||
                !['double','dynamic'].includes(context.method)||context.straightCurve||
                !key(q.productiveReceiptId)||!key(q.recoveryReceiptId)||q.productiveReceiptId===q.recoveryReceiptId||
                JSON.stringify(q.identity)!==JSON.stringify(exercise.identity)||JSON.stringify(q.context)!==JSON.stringify(context)||
                stock.status!=='inventory_ready'||stock.unit!==exercise.unit||
                !Array.isArray(q.normalBoundary?.caps)||q.normalBoundary.caps.length!==position||
                !Array.isArray(q.limits)||q.limits.length!==position||!Array.isArray(q.targets)||
                JSON.stringify(q.targets)!==JSON.stringify(working.map((t,i)=>({position:i+1,load:t.load,unit:t.unit,reps:t.reps,rir:t.rir})))||
                q.limits.some((v,i)=>!v||v.position!==i+1||!int(v.minimum,0,500000)||!int(v.ceiling,v.minimum,500000)||
                    !int(q.normalBoundary.caps[i],v.ceiling,500000)||
                    !stock.loads.includes(loadHundredths(working[i].load))||
                    loadHundredths(working[i].load)<v.minimum||loadHundredths(working[i].load)>v.ceiling||
                    working[i].load<=0||working[i].owner!=='prescription'||working[i].repBridge||
                    working[i].reps!==context.reps[0]||working[i].rir!==context.rir)||
                context.method==='double'&&new Set(working.map(t=>t.load)).size!==1)
                return refuse('INVALID_PRODUCTIVE_REENTRY_CALIBRATION');
        }
        const omittedCalibration=exercise.omittedProductiveCalibration;
        if(omittedCalibration!==undefined){
            const q=omittedCalibration,stock=resolveLoadInventory(q?.inventory);
            if(!q||q.policyVersion!=='omitted-productive-calibration-v1'||reentryCalibration!==undefined||
                !input.planId||input.freestyle||input.shortSession||input.temporarySession||input.interruptionReturn||
                scheme||exercise.percentageProtocol||exercise.technique||exercise.customCatalog||exercise.role!=='hypertrophy_isolation'||
                !validProgressionContext(context)||context.phase!=='hypertrophy_accumulation'||!['double','dynamic'].includes(context.method)||
                context.straightCurve||!key(q.productiveReceiptId)||!key(q.recoveryWeekId)||!key(q.omittedWorkoutId)||
                q.recoveryReceiptId!==undefined||q.omission?.slotId!==exercise.identity.slotId||
                q.omission?.exerciseId!==exercise.identity.exerciseId||q.omission?.dayId!==input.dayId||q.omission?.productiveSets!==position||
                JSON.stringify(q.identity)!==JSON.stringify(exercise.identity)||JSON.stringify(q.context)!==JSON.stringify(context)||
                stock.status!=='inventory_ready'||stock.unit!==exercise.unit||!Array.isArray(q.limits)||q.limits.length!==position||
                JSON.stringify(q.targets)!==JSON.stringify(working.map((t,i)=>({position:i+1,load:t.load,unit:t.unit,reps:t.reps,rir:t.rir})))||
                q.limits.some((v,i)=>!v||v.position!==i+1||!int(v.minimum,0,500000)||!int(v.ceiling,v.minimum,500000)||
                    !stock.loads.includes(loadHundredths(working[i].load))||loadHundredths(working[i].load)<v.minimum||
                    loadHundredths(working[i].load)>v.ceiling||working[i].load<=0||working[i].owner!=='prescription'||
                    working[i].repBridge||working[i].reps!==context.reps[0]||working[i].rir!==context.rir)||
                context.method==='double'&&new Set(working.map(t=>t.load)).size!==1)
                return refuse('INVALID_OMITTED_PRODUCTIVE_CALIBRATION');
        }
        const effort=exercise.manualEffort;
        if(effort!==undefined&&(!effort||effort.schemaVersion!==1||!validProgressionContext(context)||
            !Array.isArray(effort.range)||effort.range.length!==2||!int(effort.range[0],0,10)||
            !int(effort.range[1],effort.range[0]+(effort.profile?0:1),10)||!Array.isArray(effort.rirByPosition)||
            effort.rirByPosition.length!==position||(!effort.profile&&new Set(effort.rirByPosition).size<2)||
            (effort.profile&&(JSON.stringify(effort.profile)!==JSON.stringify(compileLegacyEffortProfile({profile:effort.profile.profile,
                range:effort.range,sets:position,role:exercise.role}))||effort.rirByPosition.some((v,i)=>!int(v,...effort.profile.ranges[i]))))||
            context.rir!==Math.max(...effort.rirByPosition)||context.repFlex||context.straightCurve||context.phase==='recovery'||
            scheme||exercise.percentageProtocol||exercise.technique||exercise.temporaryLoad||exercise.interruptionReturn||exercise.livePolicy||
            working.some((t,i)=>t.owner!=='manual'||t.repBridge||!int(effort.rirByPosition[i],effort.range[0],effort.range[1])||
                t.rir!==effort.rirByPosition[i])))return refuse('INVALID_MANUAL_EFFORT_ISSUANCE');
        if(exercise.interruptionReturn!==undefined){
            const q=exercise.interruptionReturn;
            if(!input.interruptionReturn||(!context&&!scheme)||exercise.percentageProtocol||exercise.temporaryLoad||exercise.technique||
                q.slotId!==exercise.identity.slotId||!key(q.referenceId)||!int(q.days,21,90)||
                q.reductionPermille!==(q.days>=42?850:900)||
                JSON.stringify(input.interruptionReturn.adjustments?.find(a=>a.slotId===q.slotId))!==JSON.stringify(q)||
                JSON.stringify(working.map((t,i)=>({position:i+1,load:t.load,unit:t.unit,reps:t.reps,rir:t.rir,
                    ...(scheme?{repRange:[...t.repRange],strengthSetKind:t.strengthSetKind}:{})})))!==JSON.stringify(q.targets)||
                working.some(t=>t.owner!=='prescription'||t.repBridge||t.load<=0))return refuse('INVALID_INTERRUPTION_RETURN_ISSUANCE');
        }
        if(context?.straightCurve&&exercise.role!=='primary_strength'&&
            !(exercise.role==='secondary_strength'&&['moderate','light'].includes(context.straightCurve.exposure)))
            return refuse('STRENGTH_CURVE_ROLE_MISMATCH');
        if(exercise.targets.some(t=>t.repBridge!==undefined&&(t.kind!=='working'||
            t.owner!=='prescription'||exercise.technique!==undefined||t.amrap===true||t.percentage===true||
            t.failure===true||!validIssuedBridge(t.repBridge,context,t.load,t.reps))))
            return refuse('INVALID_ISSUED_REP_BRIDGE');
        if(context!==undefined&&(!validProgressionContext(context)||context.sets!==position||
            exercise.targets.filter(t=>t.kind==='working').some(t=>(effort===undefined&&t.rir!==context.rir)||
                ((t.reps<context.reps[0]||t.reps>context.reps[1])&&!t.repBridge))))
            return refuse('INVALID_ISSUED_PROGRESSION_CONTEXT');
    }
    if(input.sessionSubstitution!==undefined){
        const q=input.sessionSubstitution,ex=input.exercises.find(e=>e.identity.slotId===q?.slotId);
        if(q?.status!=='session_substitution_review'||q.policyVersion!=='session-substitution-v1'||
            input.freestyle||input.shortSession||input.temporarySession||input.interruptionReturn||
            q.planId!==input.planId||String(q.planRevision)!==input.planRevision||q.weekId!==input.weekId||
            q.dayId!==input.dayId||q.asOf!==input.issuedAt||!key(q.sessionId)||!ex||
            !key(q.sourceExerciseId)||q.sourceExerciseId===q.replacementExerciseId||
            q.source?.slotId!==q.slotId||q.source.exerciseId!==q.sourceExerciseId||
            q.replacement?.exerciseId!==q.replacementExerciseId||ex.identity.exerciseId!==q.replacementExerciseId||
            JSON.stringify(substitutedRow(q.source,q.replacement))!==JSON.stringify({...q.source,exerciseId:q.replacementExerciseId,
                activeSeconds:substitutedActiveSeconds(q.source,q.replacementExerciseId)})||
            q.replacement.prescription?.role!==ex.role||ex.targets.filter(t=>t.kind==='working').length!==q.replacement.sets||
            ex.strengthScheme||ex.percentageProtocol||ex.technique||ex.manualEffort||
            q.audit?.beforeSets!==q.audit?.afterSets||!int(q.audit?.afterSets,1,1000)||
            !int(q.audit?.beforeSeconds,1,86400)||!int(q.audit?.afterSeconds,1,q.audit?.maximumSeconds)||
            !int(q.audit?.maximumSeconds,1,86400)||q.mayAutoApply!==false)
            return refuse('INVALID_SESSION_SUBSTITUTION_ISSUANCE');
    }
    if(input.interruptionReturn!==undefined){
        const q=input.interruptionReturn;
        if(q.status!=='interruption_review'||q.policyVersion!=='interruption-return-v1'||q.asOf!==input.issuedAt||
            q.planId!==input.planId||String(q.planRevision)!==input.planRevision||
            !Array.isArray(q.adjustments)||!q.adjustments.length||input.shortSession||input.temporarySession||
            new Set(q.adjustments.map(a=>a.slotId)).size!==q.adjustments.length||
            q.adjustments.some(a=>!input.exercises.some(e=>e.identity.slotId===a.slotId&&e.interruptionReturn)))
            return refuse('INVALID_INTERRUPTION_RETURN_SESSION');
    }
    if(input.temporarySession!==undefined&&(input.temporarySession!==true||
        !input.exercises.some(e=>e.temporaryLoad)||input.shortSession!==undefined||
        !input.readiness?.reviewRequired||!input.readiness.historyComplete))
        return refuse('INVALID_TEMPORARY_SESSION');
    const pairing=compileRuntimeGroups(input,rows);
    if(pairing.status!=='groups_ready')return refuse(pairing.reason);
    if(input.exercises.some(e=>e.legacyAdvancedIssuance&&pairing.groups.some(g=>g.kind!=='ordered_sequence'&&g.optionIds.includes(e.identity.slotId))))
        return refuse('LEGACY_ADVANCED_PAIRING_NOT_REVIEWED');
    if(input.exercises.some(e=>e.legacyPercentage&&pairing.groups.some(g=>g.optionIds.includes(e.identity.slotId))))
        return refuse('LEGACY_PERCENTAGE_GROUP_NOT_SUPPORTED');
    if(input.exercises.some(e=>e.manualEffort&&pairing.groups.some(g=>g.kind!=='ordered_sequence'&&g.optionIds.includes(e.identity.slotId))))
        return refuse('MANUAL_EFFORT_GROUP_NOT_SUPPORTED');
    if(input.exercises.some(e=>e.temporaryLoad&&pairing.groups.some(g=>g.optionIds.includes(e.identity.slotId))))
        return refuse('TEMPORARY_GROUP_NOT_SUPPORTED');
    if(input.shortSession!==undefined){
        const q=input.shortSession;
        if(q?.status!=='short_session_review'||q.policyVersion!=='short-session-v1'||
            !Array.isArray(q.selections)||q.selections.length!==slots.size||
            new Set(q.selections.map(v=>v.slotId)).size!==slots.size)return refuse('INVALID_SHORT_SESSION_SELECTION');
        let omitted=0,retained=0;
        for(const choice of q.selections){
            const work=rows.filter(r=>r.identity.slotId===choice.slotId&&r.kind==='working');
            const ex=input.exercises.find(e=>e.identity.slotId===choice.slotId);
            if(!ex||choice.plannedSets!==work.length||!int(choice.selectedSets,0,work.length)||
                (choice.selectedSets!==0&&choice.selectedSets<Math.min(2,work.length))||
                (choice.selectedSets!==work.length&&(choice.reason==='protected'||ex.role?.endsWith('_strength')||
                    ex.technique||pairing.groups.some(g=>g.optionIds.includes(choice.slotId))||
                    work.some(r=>r.issuedTarget.owner==='manual'))))return refuse('INVALID_SHORT_SESSION_SELECTION');
            for(const row of rows.filter(r=>r.identity.slotId===choice.slotId)){
                if((row.kind==='working'&&row.position>choice.selectedSets)||
                    (row.kind==='warmup'&&choice.selectedSets===0)){
                    row.status='skipped';row.completedAt=input.issuedAt;row.omissionReason='TIME_LIMIT';
                }
            }
            omitted+=work.length-choice.selectedSets;retained+=choice.selectedSets;
        }
        if(!retained||q.omittedSets!==omitted)return refuse('INVALID_SHORT_SESSION_SELECTION');
    }
    return ok({schemaVersion:1,workoutId:input.workoutId,planRevision:input.planRevision,
        issuedAt:input.issuedAt,lastEventAt:input.issuedAt,revision:0,status:'active',
        issuance:structuredClone(input),
        rows,executionGroups:pairing.groups,timer:null,events:[],finishedAt:null},'ISSUED');
}
export function restRemainingSeconds(state,now){
    if(!state?.timer||!int(now,state.lastEventAt,Number.MAX_SAFE_INTEGER))return null;
    return Math.ceil(restRemainingMs(state.timer,now)/1000);
}
// Reconstruct the original retained maximum from actual timer transitions.
 // Old snapshots and clock anchors are unchanged until a new control event is applied.
function advanceRestMaximum(before,after,event,maximum){
    const t=after.timer,p=before.timer;
    if(!t)return 0;
    if(t.control)return t.control.maximumMs;
    if(!p||t.sourceRowId!==p.sourceRowId||event.type==='complete'||
        (t.startedAt!==p.startedAt&&event.type!=='recover_clock')||
        (['stop_extensions','start_manual_amplifier','edit_live_sequence'].includes(event.type)&&t.deadline!==p.deadline))
        return t.deadline-t.startedAt;
    if(event.type==='undo_rest_advice')return t.deadline-t.startedAt;
    if(event.type==='adjust_rest'||event.type==='accept_rest_advice')
        return Math.max(maximum,restRemainingMs(t,event.at));
    return maximum;
}
function retainedRestMaximum(state){
    let r=issueWorkoutWithPolicy(state.issuance,true),maximum=0,predecessor;
    for(const event of state.events){
        if(r.status!=='session_ready')return null;
        const before=r.state;
        r=reduceWorkoutInternal(before,event,{retainedMaximum:maximum,pairUndoPredecessor:predecessor});
        if(r.status!=='session_ready'||r.reason==='ALREADY_APPLIED')return null;
        maximum=advanceRestMaximum(before,r.state,event,maximum);predecessor=before;
    }
    return r.status==='session_ready'&&timerIdentity(r.state)===timerIdentity(state)?maximum:null;
}
// New browser-authored target edits use a deliberately narrower boundary than
// historical replay: existing recorded edit_pending events remain valid.
export function ordinaryPendingTargetEditable(state,row){
    if(state?.status!=='active'||!row||row.manualWarmup===true||row.status!=='pending'||!['working','warmup'].includes(row.kind)||
        state.issuance.shortSession||state.issuance.temporarySession||state.issuance.interruptionReturn||
        groupFor(state,row.id)||state.rows.some(r=>r.kind==='extension'&&r.status==='pending'))return false;
    const issued=state.issuance.freestyle?workoutExerciseBySlot(state,row.identity.slotId):state.issuance.exercises.find(e=>e.identity.slotId===row.identity.slotId);
    return !!issued&&!issued.firstExposureLoad&&!issued.technique&&!issued.strengthScheme&&!issued.percentageProtocol&&!issued.legacyPercentage&&
        !issued.legacyAdvancedIssuance&&!issued.temporaryLoad&&!issued.interruptionReturn&&!issued.manualEffort&&
        !row.issuedTarget.repBridge&&!row.issuedTarget.amrap&&!row.issuedTarget.percentage&&!row.issuedTarget.failure&&
        !state.rows.some(r=>r.identity.slotId===row.identity.slotId&&r.kind==='extension');
}
export function reviewOrdinaryPendingTarget(state,rowId,target,stock){
    const row=state?.rows.find(r=>r.id===rowId);
    if(!ordinaryPendingTargetEditable(state,row))return refuse('PENDING_TARGET_REQUIRES_SPECIALIZED_REVIEW');
    if(!target||Object.keys(target).sort().join(',')!=='load,reps,restSeconds,rir,unit'||
        !validActual(target)||target.unit!==row.issuedTarget.unit||!int(target.restSeconds,0,900))
        return refuse('INVALID_PENDING_EDIT');
    const hundredths=loadHundredths(target.load);
    if(stock?.unit!==target.unit||!Array.isArray(stock.loads)||!stock.loads.includes(hundredths))
        return refuse('PENDING_TARGET_REQUIRES_EXACT_STOCK');
    if(['load','reps','rir','restSeconds','unit'].every(k=>row.target[k]===target[k]))return refuse('PENDING_TARGET_UNCHANGED');
    return {status:'pending_target_review',target:structuredClone(target)};
}
// Read-only contract for the Level remaining sets review. A later atomic
// acceptance event must revalidate this projection and exact physical stock;
// never implement the apply action as a sequence of independent set edits.
// Level preset projection: use performed actuals, not superseded targets,
// for the current workout's load ramp. Never include warmups, extensions,
// skipped rows or another equipment/attachment/unit. Original average
// action used the mean of the entered working weights; exact physical
// inventory replaces the incumbent's nominal increment rounding.
export function remainingWorkingLoadPresets(state,slotId,stock){
    if(state?.status!=='active')return [];
    const first=state.rows.find(r=>r.identity.slotId===slotId&&r.kind==='working'&&r.status==='pending');
    if(!first)return [];
    const unit=first.target.unit,scope=identityKey(first.identity);
    if(stock?.unit!==unit||!Array.isArray(stock.loads)||!stock.loads.length)return [];
    const rows=state.rows.filter(r=>r.kind==='working'&&!r.manualSupplementalSet&&identityKey(r.identity)===scope&&r.target.unit===unit&&['pending','performed'].includes(r.status));
    const weights=rows.map(r=>r.status==='performed'?(r.actual?.unit===unit?r.actual.load:null):r.target.load).filter(w=>Number.isFinite(w)&&w>0);
    const last=rows.filter(r=>r.status==='performed'&&r.actual?.unit===unit&&Number.isFinite(r.actual.load)).sort((a,b)=>b.completedAt-a.completedAt)[0]?.actual.load;
    const presets=[{id:'next',label:'Next set',load:first.target.load},{id:'top',label:'Top set',load:weights.length?Math.max(...weights):null},{id:'last',label:'Last logged',load:last}];
    if(weights.some((w,i)=>i>0&&w>weights[i-1])&&new Set(weights).size>1){
        const mean=weights.reduce((a,w)=>a+w,0)/weights.length*100;
        const nearest=stock.loads.filter(n=>Number.isSafeInteger(n)&&n>0).reduce((best,n)=>best===null||Math.abs(n-mean)<Math.abs(best-mean)||Math.abs(n-mean)===Math.abs(best-mean)&&n<best?n:best,null);
        if(nearest!==null)presets.push({id:'average',label:'Average load',load:nearest/100});
    }
    return presets.filter(p=>Number.isFinite(p.load)).map(p=>({...p,available:stock.loads.includes(loadHundredths(p.load))}));
}
export function reviewRemainingWorkingLoad(state,{slotId,load,stock,expectedRevision}={}){
    if(state?.status!=='active'||expectedRevision!==state.revision)return refuse('STALE_LEVEL_REVIEW');
    if(!key(slotId))return refuse('INVALID_LEVEL_SLOT');
    const rows=state.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='working'&&r.status==='pending');
    if(!rows.length)return refuse('NO_REMAINING_WORKING_SETS');
    if(rows.some(r=>r.manualSupplementalSet||r.acceptedLiveAdvice||!ordinaryPendingTargetEditable(state,r)))return refuse('LEVEL_REQUIRES_SPECIALIZED_REVIEW');
    const first=rows[0],unit=first.target.unit,scope=identityKey(first.identity);
    if(rows.some(r=>identityKey(r.identity)!==scope||r.target.unit!==unit))return refuse('LEVEL_MIXED_EQUIPMENT_SCOPE');
    const hundredths=loadHundredths(load);
    if(hundredths===null||stock?.unit!==unit||!Array.isArray(stock.loads)||!stock.loads.includes(hundredths))
        return refuse('LEVEL_REQUIRES_EXACT_STOCK');
    const changes=[];
    for(const row of rows){
        const before=structuredClone(row.target);
        const target={load,reps:before.reps,rir:before.rir,restSeconds:before.restSeconds,unit};
        const changed=before.load!==load;
        if(changed&&reviewOrdinaryPendingTarget(state,row.id,target,stock).status!=='pending_target_review')
            return refuse('LEVEL_TARGET_REFUSED');
        changes.push({rowId:row.id,position:row.position,before,target,changed,...(changed&&row.levelDraft?{previousDraft:structuredClone(row.levelDraft)}:{})});
    }
    if(!changes.some(c=>c.changed))return refuse('LEVEL_UNCHANGED');
    return {status:'remaining_working_load_review',workoutId:state.workoutId,workoutRevision:state.revision,
        slotId,identity:structuredClone(first.identity),load,unit,changes};
}
// Original average-load action also seeded unlogged REP DRAFTS without
// changing prescribed reps. Accepted suggestions live separately on pending rows.
export function reviewAverageWorkingDrafts(state,{slotId,stock,expectedRevision,drafts=[]}={}){
    if(state?.status!=='active'||expectedRevision!==state.revision)return refuse('STALE_LEVEL_REVIEW');
    const pending=state.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='working'&&r.status==='pending');
    if(!pending.length)return refuse('NO_REMAINING_WORKING_SETS');
    if(pending.some(r=>r.manualSupplementalSet||r.acceptedLiveAdvice||!ordinaryPendingTargetEditable(state,r)))return refuse('LEVEL_REQUIRES_SPECIALIZED_REVIEW');
    const first=pending[0],unit=first.target.unit,scope=identityKey(first.identity);
    if(pending.some(r=>identityKey(r.identity)!==scope||r.target.unit!==unit))return refuse('LEVEL_MIXED_EQUIPMENT_SCOPE');
    if(stock?.unit!==unit||!Array.isArray(stock.loads)||!stock.loads.length)return refuse('LEVEL_REQUIRES_EXACT_STOCK');
    if(!Array.isArray(drafts)||new Set(drafts.map(d=>d?.rowId)).size!==drafts.length||
        drafts.some(d=>!d||Object.keys(d).sort().join(',')!=='load,reps,rowId,unit'||
            !pending.some(r=>r.id===d.rowId)||d.unit!==unit||!int(d.reps,1,100)||
            !stock.loads.includes(loadHundredths(d.load))))return refuse('LEVEL_INVALID_DRAFT');
    const rows=state.rows.filter(r=>r.kind==='working'&&!r.manualSupplementalSet&&identityKey(r.identity)===scope&&r.target.unit===unit&&['pending','performed'].includes(r.status));
    // Do not use the legacy positive-load average to convert an unweighted
    // pending set into a loaded one as a side effect of a batch review.
    if(pending.some(r=>r.target.load<=0||(drafts.find(d=>d.rowId===r.id)?.load??r.target.load)<=0))return refuse('LEVEL_AVERAGE_REQUIRES_POSITIVE_PENDING_LOADS');
    const entered=rows.map(r=>{
        const value=r.status==='performed'?r.actual:drafts.find(d=>d.rowId===r.id)??r.target;
        return {rowId:r.id,load:value?.load,reps:value?.reps,unit:value?.unit};
    }).filter(v=>v.unit===unit&&Number.isFinite(v.load)&&v.load>0&&int(v.reps,1,100));
    if(!entered.some((v,i)=>i>0&&v.load>entered[i-1].load)||new Set(entered.map(v=>v.load)).size<2)return refuse('LEVEL_AVERAGE_REQUIRES_RAMP');
    const mean=entered.reduce((a,v)=>a+v.load,0)/entered.length*100;
    const nearest=stock.loads.filter(n=>Number.isSafeInteger(n)&&n>0).reduce((best,n)=>best===null||Math.abs(n-mean)<Math.abs(best-mean)||Math.abs(n-mean)===Math.abs(best-mean)&&n<best?n:best,null);
    if(nearest===null)return refuse('LEVEL_REQUIRES_EXACT_STOCK');
    const load=nearest/100,reps=Math.round(entered.reduce((a,v)=>a+v.reps,0)/entered.length);
    const weightReview=reviewRemainingWorkingLoad(state,{slotId,load,stock,expectedRevision});
    if(weightReview.status!=='remaining_working_load_review'&&weightReview.reason!=='LEVEL_UNCHANGED')return weightReview;
    const canonicalStock={unit,loads:[...new Set(stock.loads)].sort((a,b)=>a-b)};
    if(canonicalStock.loads.some(n=>!Number.isSafeInteger(n)||n<0))return refuse('LEVEL_REQUIRES_EXACT_STOCK');
    return {status:'average_working_draft_review',workoutId:state.workoutId,workoutRevision:state.revision,slotId,unit,
        stock:canonicalStock,inputDrafts:pending.flatMap(r=>drafts.filter(d=>d.rowId===r.id).map(d=>structuredClone(d))),
        previousDrafts:pending.map(r=>({rowId:r.id,draft:structuredClone(r.levelDraft??null)})),
        sourceRows:entered,load,reps,weightReview:weightReview.status==='remaining_working_load_review'?weightReview:null,
        drafts:pending.filter(r=>(drafts.find(d=>d.rowId===r.id)?.load??r.target.load)>0).map(r=>({rowId:r.id,load,reps,unit})),mayAutoApply:false};
}
// Additional preparatory rows are authored events, never working prescriptions.
// Existing issued rows keep their identities and original targets.
export function manualWarmupContext(state,slotId){
    const rows=state?.rows?.filter(r=>r.identity.slotId===slotId)??[],work=rows.filter(r=>r.kind==='working');
    const ex=state?.issuance?.freestyle?workoutExerciseBySlot(state,slotId):state?.issuance?.exercises?.find(e=>e.identity.slotId===slotId);
    if(!ex||!work.length||!['hypertrophy_isolation','hypertrophy_compound','primary_strength','secondary_strength'].includes(ex.role)||
        ex.progressionContext?.straightCurve||ex.amplifierHold||ex.amplifierReentry||
        state.executionGroups?.some(g=>g.optionIds.includes(slotId))||
        state.events.some(e=>['switch_equipment','undo_equipment_switch'].includes(e.type)&&e.review?.slotId===slotId)||
        work.some(r=>!ordinaryPendingTargetEditable(state,r)||r.target.owner!==(state.issuance.freestyle?'manual':'prescription')||r.target.load<=0))return null;
    return {first:work[0],rows,added:rows.filter(r=>r.manualWarmup===true)};
}
export function reviewManualWarmupChange(state,q){
    const context=manualWarmupContext(state,q?.slotId);
    if(!context)return refuse('MANUAL_WARMUP_REQUIRES_UNSTARTED_ORDINARY_SLOT');
    const {first,added}=context;
    if(q.action==='add'){
        const t=q.target;
        if(Object.keys(q).sort().join(',')!=='action,slotId,target'||added.length>=5||
            !t||Object.keys(t).sort().join(',')!=='load,reps,restSeconds,rir,unit'||
            !validActual(t)||t.unit!==first.target.unit||t.load<=0||t.load>=first.target.load||
            !int(t.reps,1,30)||!int(t.restSeconds,0,900))
            return refuse('INVALID_MANUAL_WARMUP_TARGET');
        return {status:'manual_warmup_review',identity:structuredClone(first.identity),target:structuredClone(t),firstRowId:first.id};
    }
    if(q.action==='remove'&&Object.keys(q).sort().join(',')==='action,rowId,slotId'){
        const row=added.find(r=>r.id===q.rowId);
        if(row?.status==='pending')return {status:'manual_warmup_review',rowId:row.id,identity:structuredClone(first.identity)};
    }
    return refuse('ONLY_UNPERFORMED_ADDED_WARMUP_CAN_BE_REMOVED');
}
// Reorder whole, unstarted ordinary slots, not row identities or prescriptions.
// Any straight-set lift can move, main lifts included: the lifter decides the
// order of what's left. Schemes, techniques, groups and started lifts stay put.
export function reviewLiveExerciseOrder(state,q){
    if(state?.status!=='active'||!q||Object.keys(q).sort().join(',')!=='direction,slotId'||!key(q.slotId)||![-1,1].includes(q.direction)||
        state.issuance.shortSession||state.issuance.temporarySession||state.issuance.interruptionReturn||
        state.rows.some(r=>r.kind==='extension'&&r.status==='pending'))return refuse('LIVE_ORDER_REQUIRES_ORDINARY_SESSION');
    const slots=[...new Set(state.rows.map(r=>r.identity.slotId))],i=slots.indexOf(q.slotId),j=i+q.direction;
    if(i<0||j<0||j>=slots.length)return refuse('LIVE_ORDER_ADJACENT_SLOT_REQUIRED');
    const eligible=slot=>{
        const rows=state.rows.filter(r=>r.identity.slotId===slot),ex=state.issuance.freestyle?workoutExerciseBySlot(state,slot):state.issuance.exercises.find(e=>e.identity.slotId===slot);
        return ['hypertrophy_isolation','hypertrophy_compound','primary_strength','secondary_strength'].includes(ex?.role)&&!ex.technique&&!ex.amplifierHold&&!ex.amplifierReentry&&
            !ex.percentageProtocol&&!ex.legacyPercentage&&!ex.legacyAdvancedIssuance&&!ex.strengthScheme&&!ex.manualEffort&&
            !ex.progressionContext?.straightCurve&&!state.executionGroups?.some(g=>g.optionIds.includes(slot))&&
            !state.events.some(e=>['switch_equipment','undo_equipment_switch'].includes(e.type)&&e.review?.slotId===slot)&&
            rows.some(r=>r.kind==='working')&&rows.every(r=>r.status==='pending'&&r.kind!=='extension'&&
                !r.issuedTarget.repBridge&&!r.issuedTarget.amrap&&!r.issuedTarget.percentage&&!r.issuedTarget.failure);
    };
    if(!eligible(slots[i])||!eligible(slots[j]))return refuse('LIVE_ORDER_PROTECTED_SLOT');
    // No regrouping: the original runtime must already have contiguous slots.
    const canonical=slots.flatMap(slot=>state.rows.filter(r=>r.identity.slotId===slot));
    if(canonical.some((r,k)=>r.id!==state.rows[k].id))return refuse('LIVE_ORDER_NONCONTIGUOUS_SLOT');
    const after=[...slots];[after[i],after[j]]=[after[j],after[i]];
    return {status:'live_exercise_order_review',before:slots,after,rowIds:after.flatMap(slot=>state.rows.filter(r=>r.identity.slotId===slot).map(r=>r.id))};
}
// Live sequential pairing uses the existing execution group state machine.
// A live group never overwrites issuance, and only an untouched live-created
// group can be removed. Issued groups remain protected.
export function reviewLiveSequence(state,q,catalog){return reviewLiveSequenceInternal(state,q,catalog);}
// After unpairing, the next pending row of the two members (issued order)
// needs its own recovery: the same lift's full rest from its last set, and
// at least the pair's station transition after the other lift.
function unpairedRestTimer(state,group,timer,at){
    const source=state.rows.find(r=>r.id===timer.sourceRowId);
    const pending=state.rows.find(r=>group.optionIds.includes(r.identity.slotId)&&r.status==='pending');
    if(!source)return null;
    const recovery=state.events?.findLast(e=>e.type==='recover_clock');
    const ref=r=>Math.max(r.completedAt,recovery?.at??0),rest=r=>Math.max(r.issuedTarget.restSeconds,r.target.restSeconds)*1000;
    let deadline=ref(source)+source.target.restSeconds*1000;
    if(group.kind==='superset'&&pending&&pending.identity.slotId!==source.identity.slotId){
        const same=state.rows.filter(r=>r.identity.slotId===pending.identity.slotId&&r.status==='performed')
            .sort((a,b)=>a.completedAt-b.completedAt).at(-1);
        deadline=Math.max(ref(source)+(group.schedule?.transitionSeconds??0)*1000,same?ref(same)+rest(same):0);
    }else if(group.kind==='superset'&&pending)deadline=ref(source)+rest(source);
    return deadline>at?{sourceRowId:source.id,startedAt:ref(source),deadline}:null;
}
function reviewLiveSequenceInternal(state,q,catalog,replayPredecessor){
    if(state?.issuance?.freestyle?.pairedRoutine&&state.issuance.freestyle.progression)return refuse('REVIEWED_PAIRED_PROGRESSION_TOPOLOGY_PROTECTED');
    if(state?.status!=='active'||!q||!key(q.slotId)||state.issuance.shortSession||
        state.issuance.temporarySession||state.issuance.interruptionReturn||
        state.rows.some(r=>r.kind==='extension'&&r.status==='pending'))
        return refuse('LIVE_SEQUENCE_REQUIRES_ORDINARY_SESSION');
    // Select a particular partner, moving only whole untouched ordinary
    // slots through the existing adjacent-order guard. Neither issued
    // prescriptions nor any unrelated group is rewritten.
    if(q.action==='select'){
        if(Object.keys(q).sort().join(',')!=='action,beforeSlots,kind,partnerSlotId,slotId'||!key(q.partnerSlotId)||
            q.partnerSlotId===q.slotId||!['ordered_sequence','superset'].includes(q.kind))return refuse('INVALID_LIVE_PAIR_SELECTION');
        const before=[...new Set(state.rows.map(r=>r.identity.slotId))];
        if(JSON.stringify(q.beforeSlots)!==JSON.stringify(before)||!before.includes(q.slotId)||!before.includes(q.partnerSlotId))
            return refuse('STALE_LIVE_PAIR_SELECTION');
        let projected=state,slots=before;
        const destination=before.indexOf(q.slotId)+(before.indexOf(q.partnerSlotId)>before.indexOf(q.slotId)?1:0);
        while(slots.indexOf(q.partnerSlotId)!==destination){
            const direction=slots.indexOf(q.partnerSlotId)>destination?-1:1;
            const step=reviewLiveExerciseOrder(projected,{slotId:q.partnerSlotId,direction});
            if(step.status!=='live_exercise_order_review')return step;
            const byId=new Map(projected.rows.map(r=>[r.id,r]));
            projected={...projected,rows:step.rowIds.map(id=>byId.get(id))};slots=step.after;
        }
        const addition=reviewLiveSequence(projected,{slotId:q.slotId,action:q.kind==='superset'?'add_superset':'add'},catalog);
        if(addition.status!=='live_sequence_review')return addition;
        if(JSON.stringify(addition.optionIds)!==JSON.stringify([q.slotId,q.partnerSlotId]))return refuse('LIVE_PAIR_SELECTION_SCOPE_CHANGED');
        return {...addition,action:'select',kind:q.kind,beforeSlots:before,afterSlots:slots,orderedRowIds:projected.rows.map(r=>r.id)};
    }
    if(q.action==='undo_selection'){
        if(Object.keys(q).sort().join(',')!=='action,slotId,sourceEventId'||!key(q.sourceEventId))return refuse('INVALID_LIVE_PAIR_SELECTION_UNDO');
        const prior=state.events.at(-1),selection=prior?.sequenceChange;
        if(prior?.type!=='edit_live_sequence'||prior.id!==q.sourceEventId||selection?.action!=='select'||
            ![selection.slotId,selection.partnerSlotId].includes(q.slotId))return refuse('LIVE_PAIR_UNDO_REQUIRES_LATEST_SELECTION');
        const removal=reviewLiveSequence(state,{slotId:q.slotId,action:'remove'},catalog);
        if(removal.status!=='live_sequence_review'||removal.group.id!=='live-sequence:'+prior.id)
            return refuse('LIVE_PAIR_UNDO_GROUP_CHANGED');
        const current=[...new Set(state.rows.map(r=>r.identity.slotId))],before=selection.beforeSlots;
        if(!Array.isArray(before)||before.length!==current.length||new Set(before).size!==current.length||before.some(id=>!current.includes(id)))
            return refuse('LIVE_PAIR_UNDO_ORDER_CHANGED');
        return {status:'live_sequence_review',action:'undo_selection',group:removal.group,optionIds:removal.group.optionIds,
            beforeSlots:current,afterSlots:before,orderedRowIds:before.flatMap(id=>state.rows.filter(r=>r.identity.slotId===id).map(r=>r.id))};
    }
    // Undo an ordinary pair action using independently replayed preceding
    // events, never a caller-provided previous group or arbitrary snapshot.
    if(q.action==='unpair_issued'){
        if(Object.keys(q).sort().join(',')!=='action,groupId,slotId'||!key(q.groupId))return refuse('INVALID_ISSUED_PAIR_REMOVAL');
        const group=state.executionGroups.find(g=>g.id===q.groupId&&g.optionIds.includes(q.slotId));
        const issued=state.issuance.executionGroups?.find(g=>g.id===q.groupId);
        if(!group||!issued||!['ordered_sequence','superset'].includes(group.kind)||JSON.stringify(group.optionIds)!==JSON.stringify(issued.optionIds)||
            state.timer?.executionGroupId===group.id||group.rowIds.some(id=>state.rows.find(r=>r.id===id)?.status!=='pending'))return refuse('ISSUED_PAIR_NOT_UNSTARTED');
        if(state.issuance.freestyle||state.issuance.peakEvent||state.issuance.legacyPercentageShadow)return refuse('ISSUED_PAIR_SPECIALIZED_SCOPE_PROTECTED');
        const members=group.optionIds.map(id=>state.issuance.exercises.find(e=>e.identity.slotId===id));
        if(members.some(e=>!e||!['hypertrophy_isolation','hypertrophy_compound'].includes(e.role)||e.technique||e.amplifierHold||e.amplifierReentry||e.percentageProtocol||e.legacyPercentage||e.legacyAdvancedIssuance||e.strengthScheme||e.manualEffort||e.temporaryLoad||e.interruptionReturn)||
            group.rowIds.some(id=>{const r=state.rows.find(x=>x.id===id);return !['warmup','working'].includes(r.kind)||r.manualSupplementalSet||r.issuedTarget.repBridge||r.issuedTarget.amrap||r.issuedTarget.percentage||r.issuedTarget.failure;}))return refuse('ISSUED_PAIR_SPECIALIZED_SCOPE_PROTECTED');
        return {status:'live_sequence_review',action:'unpair_issued',group:structuredClone(group),optionIds:[...group.optionIds],plannedPairRetained:true};
    }
    if(q.action==='undo_change'){
        if(Object.keys(q).sort().join(',')!=='action,slotId,sourceEventId'||!key(q.sourceEventId))return refuse('INVALID_LIVE_PAIR_UNDO');
        const prior=state.events.at(-1),choice=prior?.sequenceChange;
        if(prior?.type!=='edit_live_sequence'||prior.id!==q.sourceEventId||
            !['add','add_superset','remove','convert','unpair_issued'].includes(choice?.action))return refuse('LIVE_PAIR_UNDO_REQUIRES_LATEST_CHANGE');
        let previous=replayPredecessor,maximum=0;
        if(!previous){
            let recovered=issueWorkoutWithPolicy(state.issuance,true),predecessor;
            if(recovered.status!=='session_ready')return refuse('LIVE_PAIR_UNDO_REPLAY_REQUIRED');
            for(const event of state.events.slice(0,-1)){
                const before=recovered.state;
                recovered=reduceWorkoutInternal(before,event,{retainedMaximum:maximum,pairUndoPredecessor:predecessor});
                if(recovered.status!=='session_ready'||recovered.reason==='ALREADY_APPLIED')return refuse('LIVE_PAIR_UNDO_REPLAY_REQUIRED');
                maximum=advanceRestMaximum(before,recovered.state,event,maximum);predecessor=before;
            }
            previous=recovered.state;
        }
        if(previous.revision!==state.revision-1)return refuse('LIVE_PAIR_UNDO_REPLAY_REQUIRED');
        const review=reviewLiveSequence(previous,choice);
        if(review.status!=='live_sequence_review')return refuse('LIVE_PAIR_UNDO_SOURCE_CHANGED');
        const optionIds=review.optionIds??review.group.optionIds;
        if(!optionIds.includes(q.slotId)||state.rows.some(r=>optionIds.includes(r.identity.slotId)&&r.status!=='pending')||
            JSON.stringify(previous.rows)!==JSON.stringify(state.rows)||JSON.stringify(previous.timer)!==JSON.stringify(state.timer))
            return refuse('LIVE_PAIR_UNDO_SCOPE_CHANGED');
        // Re-apply the exact latest command to prove current topology.
        const replayed=reduceWorkoutInternal(previous,prior,{retainedMaximum:maximum});
        if(replayed.status!=='session_ready'||JSON.stringify(replayed.state.executionGroups)!==JSON.stringify(state.executionGroups))
            return refuse('LIVE_PAIR_UNDO_GROUP_CHANGED');
        return {status:'live_sequence_review',action:'undo_change',optionIds,
            restoredGroups:structuredClone(previous.executionGroups),sourceEventId:prior.id};
    }
    // Unpair a pair that has started (planner L106): performed rows keep
    // their IDs, the remaining rows run straight in issued order, and the
    // running rest keeps the recovery already earned. Not undoable: the
    // pair can't be rebuilt once its order has been used.
    if(q.action==='unpair_started'){
        if(Object.keys(q).sort().join(',')!=='action,groupId,slotId'||!key(q.groupId))return refuse('INVALID_STARTED_PAIR_REMOVAL');
        const group=state.executionGroups.find(g=>g.id===q.groupId&&g.optionIds.includes(q.slotId));
        const rows=group?.rowIds.map(id=>state.rows.find(r=>r.id===id))??[];
        if(!group||!rows.some(r=>r.status!=='pending')||!rows.some(r=>r.status==='pending'))return refuse('PAIR_NOT_IN_PROGRESS');
        const live=state.events.some(e=>e.type==='edit_live_sequence'&&group.id==='live-sequence:'+e.id);
        if(state.issuance.freestyle||state.issuance.peakEvent||state.issuance.legacyPercentageShadow||
            (!live&&!state.issuance.executionGroups?.some(g=>g.id===group.id)))return refuse('STARTED_PAIR_SPECIALIZED_SCOPE_PROTECTED');
        if(!live){
            const members=group.optionIds.map(id=>state.issuance.exercises.find(e=>e.identity.slotId===id));
            if(members.some(e=>!e||!['hypertrophy_isolation','hypertrophy_compound'].includes(e.role)||e.technique||e.amplifierHold||e.amplifierReentry||e.percentageProtocol||e.legacyPercentage||e.legacyAdvancedIssuance||e.strengthScheme||e.manualEffort||e.temporaryLoad||e.interruptionReturn)||
                rows.some(r=>!['warmup','working'].includes(r.kind)||r.manualSupplementalSet||r.issuedTarget.repBridge||r.issuedTarget.amrap||r.issuedTarget.percentage||r.issuedTarget.failure))
                return refuse('STARTED_PAIR_SPECIALIZED_SCOPE_PROTECTED');
        }
        const without={...state,executionGroups:state.executionGroups.filter(g=>g.id!==group.id)};
        const timer=state.timer?.executionGroupId===group.id?unpairedRestTimer(without,group,state.timer,state.lastEventAt):state.timer;
        return {status:'live_sequence_review',action:'unpair_started',group:structuredClone(group),optionIds:[...group.optionIds],
            pendingRowIds:state.rows.filter(r=>group.optionIds.includes(r.identity.slotId)&&r.status==='pending').map(r=>r.id),
            timer:timer?structuredClone(timer):null,reversible:false};
    }
    if(q.action==='remove'&&Object.keys(q).sort().join(',')==='action,slotId'){
        const group=state.executionGroups.find(g=>g.optionIds.includes(q.slotId));
        if(!group||!(state.events.some(e=>e.type==='edit_live_sequence'&&['add','add_superset','convert','select'].includes(e.sequenceChange?.action)&&group.id==='live-sequence:'+e.id)||state.issuance.freestyle?.pairedRoutine&&state.issuance.executionGroups?.some(g=>g.id===group.id&&['ordered_sequence','superset'].includes(g.kind)))||
            group.rowIds.some(id=>state.rows.find(r=>r.id===id)?.status!=='pending')||state.timer?.executionGroupId===group.id)
            return refuse('LIVE_SEQUENCE_UNSTARTED_AUTHORED_GROUP_REQUIRED');
        return {status:'live_sequence_review',action:'remove',group:structuredClone(group)};
    }
    // Conversion is one revision-bound event, not remove followed by a
    // separately fallible add. Reuse both ordinary eligibility contracts.
    if(q.action==='convert'){
        if(Object.keys(q).sort().join(',')!=='action,groupId,kind,slotId'||!key(q.groupId)||!['ordered_sequence','superset'].includes(q.kind))
            return refuse('INVALID_LIVE_SEQUENCE_CONVERSION');
        const removal=reviewLiveSequence(state,{slotId:q.slotId,action:'remove'},catalog);
        if(removal.status!=='live_sequence_review')return removal;
        const group=removal.group;
        if(group.id!==q.groupId||group.kind===q.kind)return refuse('STALE_OR_UNCHANGED_LIVE_SEQUENCE_CONVERSION');
        const without={...state,executionGroups:state.executionGroups.filter(g=>g.id!==group.id)};
        const addition=reviewLiveSequence(without,{slotId:group.optionIds[0],action:q.kind==='superset'?'add_superset':'add'},catalog);
        if(addition.status!=='live_sequence_review')return addition;
        if(JSON.stringify(addition.optionIds)!==JSON.stringify(group.optionIds))return refuse('LIVE_SEQUENCE_CONVERSION_SCOPE_CHANGED');
        return {...addition,action:'convert',kind:q.kind,previousGroup:group};
    }
    if(!['add','add_superset'].includes(q.action)||Object.keys(q).sort().join(',')!=='action,slotId')return refuse('INVALID_LIVE_SEQUENCE_CHANGE');
    // Same eligibility as ordinary live order: adjacent, unstarted, nonpaired
    // isolation rows with no specialty or equipment switch dependencies.
    const order=reviewLiveExerciseOrder(state,{slotId:q.slotId,direction:1});
    if(order.status!=='live_exercise_order_review')return order;
    const i=order.before.indexOf(q.slotId),optionIds=order.before.slice(i,i+2);
    if(q.action==='add_superset'){
        if(state.issuance.freestyle){
            if(!validFreestyleIssuance(state.issuance))return refuse('INVALID_FREESTYLE_ISSUANCE');
            const schedule=freestyleSupersetSchedule(state.issuance.exercises,state.rows,state.issuance.freestyle.inventory,optionIds);
            if(!schedule)return refuse('FREESTYLE_SUPERSET_REQUIRES_COMPATIBLE_EQUAL_VERIFIED_SETS');
            const [ar,br]=optionIds.map(id=>state.rows.filter(r=>r.identity.slotId===id));
            return {status:'live_sequence_review',action:'add_superset',kind:'superset',optionIds,rowIds:ar.flatMap((r,i)=>[r.id,br[i].id]),schedule};
        }
        if(state.issuance.allowSupersets!==true)return refuse('LIVE_SUPERSETS_NOT_AUTHORIZED');
        const [a,b]=optionIds.map(id=>state.issuance.exercises.find(e=>e.identity.slotId===id));
        const [ar,br]=optionIds.map(id=>state.rows.filter(r=>r.identity.slotId===id));
        if(ar.length<2||br.length<2||ar.length!==a.targets.length||br.length!==b.targets.length||[ar,br].some(rs=>rs.some(r=>r.kind!=='working'||r.target.owner!=='prescription'||
            r.target.restSeconds!==rs[0].issuedTarget.restSeconds||r.issuedTarget.restSeconds!==rs[0].issuedTarget.restSeconds)))
            return refuse('LIVE_SUPERSET_REQUIRES_EQUAL_ORDINARY_WORKING_ROWS');
        const schedule=compileLiveAlternatingSchedule({activeSeconds:a.activeSeconds,restSeconds:ar[0].issuedTarget.restSeconds},
            {activeSeconds:b.activeSeconds,restSeconds:br[0].issuedTarget.restSeconds},ar.length,br.length,20);
        if(!schedule||schedule.savedSeconds<=0)return refuse('LIVE_SUPERSET_RECOVERY_SCHEDULE_UNAVAILABLE');
        // The scheduled transaction validates the canonical catalog at
        // consent time. Replay relies on the immutable issued rows/timing,
        // not on a potentially updated catalog.
        if(catalog!==undefined){
            const reviewed=Array.isArray(catalog)?validateCatalogPairs({allowSupersets:true,pairs:[{id:'live',kind:'superset',optionIds}]},
                [a,b].map(e=>({id:e.identity.slotId,exerciseId:e.identity.exerciseId,role:e.role})),new Map(catalog.map(e=>[e.id,e]))):null;
            if(reviewed?.status!=='pairs_ready')return refuse(reviewed?.reason??'LIVE_SUPERSET_CATALOG_REQUIRED');
        }
        return {status:'live_sequence_review',action:'add_superset',kind:'superset',optionIds,
            rowIds:Array.from({length:Math.max(ar.length,br.length)},(_,i)=>[ar[i]?.id,br[i]?.id].filter(Boolean)).flat(),schedule};
    }
    return {status:'live_sequence_review',action:'add',optionIds,
        rowIds:optionIds.flatMap(id=>state.rows.filter(r=>r.identity.slotId===id).map(r=>r.id))};
}
// Platform-independent options for a scoped pairing editor. Native and
// web can consume the same JSON command choices and refusal reasons.
// This projection grants no write authority; reducer/CAS revalidate.
export function reviewLivePairOptions(state,{slotId,expectedRevision,includePartners=true}={},catalog){
    if(state?.status!=='active'||state.revision!==expectedRevision||!key(slotId)||
        !state.rows.some(r=>r.identity.slotId===slotId))return refuse('STALE_LIVE_PAIR_OPTIONS');
    const group=state.executionGroups.find(g=>g.optionIds.includes(slotId));
    const choices=group?[{slotId,action:'remove'},{slotId,action:'convert',groupId:group.id,kind:group.kind==='superset'?'ordered_sequence':'superset'}]:
        [{slotId,action:'add'},{slotId,action:'add_superset'}];
    if(group&&state.issuance.executionGroups?.some(g=>g.id===group.id)&&!state.issuance.freestyle)choices.push({slotId,action:'unpair_issued',groupId:group.id});
    if(group&&group.rowIds.some(id=>state.rows.find(r=>r.id===id)?.status!=='pending'))choices.push({slotId,action:'unpair_started',groupId:group.id});
    const beforeSlots=[...new Set(state.rows.map(r=>r.identity.slotId))],prior=state.events.at(-1);
    if(group&&prior?.sequenceChange?.action==='select'&&group.id==='live-sequence:'+prior.id)
        choices.push({slotId,action:'undo_selection',sourceEventId:prior.id});
    if(prior?.type==='edit_live_sequence'&&['add','add_superset','remove','convert','unpair_issued'].includes(prior.sequenceChange?.action)&&
        (prior.sequenceChange.slotId===slotId||group?.optionIds.includes(prior.sequenceChange.slotId)))
        choices.push({slotId,action:'undo_change',sourceEventId:prior.id});
    const partners=group||includePartners!==true?[]:beforeSlots.filter(id=>id!==slotId).map(partnerSlotId=>({partnerSlotId,options:['ordered_sequence','superset'].map(kind=>{
        const choice={action:'select',slotId,partnerSlotId,kind,beforeSlots:[...beforeSlots]};
        return {choice,review:reviewLiveSequence(state,choice,catalog)};
    })}));
    return {status:'live_pair_options_ready',workoutId:state.workoutId,workoutRevision:state.revision,slotId,
        group:group?structuredClone(group):null,options:choices.map(choice=>({
            choice,review:reviewLiveSequence(state,choice,catalog)})),partners,mayAutoApply:false};
}
// Cheap availability check: do not enumerate every partner on the logger
// render path. Stop once a usable action is found.
export function hasLivePairOption(state,slotId,catalog){
    if(state?.status!=='active')return false;
    const options=reviewLivePairOptions(state,{slotId,expectedRevision:state.revision,includePartners:false},catalog);
    if(options.status!=='live_pair_options_ready')return false;
    if(options.options.some(o=>o.review.status==='live_sequence_review'))return true;
    if(options.group)return false;
    const beforeSlots=[...new Set(state.rows.map(r=>r.identity.slotId))];
    return beforeSlots.some(partnerSlotId=>partnerSlotId!==slotId&&
        reviewLiveSequence(state,{slotId,partnerSlotId,action:'select',kind:'ordered_sequence',beforeSlots},catalog).status==='live_sequence_review');
}
// Whole-slot omission is an explicit skipped exposure, not deletion of
// issued rows. Restore only a complete untouched omission from this event.
// Additional work is a replayed event, never an edit to immutable issuance.
// The scheduled owner separately rechecks catalog, physical stock and dose.
export const workoutExercises=state=>[...(state?.issuance?.exercises??[]).map(e=>effectivePercentageExercise(state,e)),...(state?.liveAddedExercises??[])];
export const workoutExerciseBySlot=(state,slotId)=>workoutExercises(state).find(e=>e.identity.slotId===slotId);
function reviewFreestyleRuntimeAddition(state,r){
    const q=r?.choice,i=r?.identity;
    if(state?.status!=='active'||!validFreestyleIssuance(state.issuance)||r?.status!=='live_exercise_addition_review'||
        r.policyVersion!=='freestyle-live-addition-v1'||r.workoutId!==state.workoutId||r.revision!==state.revision||
        !q||!['attachmentId,equipmentInstanceId,exerciseId,gymId,load,reps,restSeconds,rir,sets,slotId,unit','attachmentId,equipmentInstanceId,exerciseId,gymId,load,manualInventory,reps,restSeconds,rir,sets,slotId,unit'].includes(Object.keys(q).sort().join(','))||
        !validIdentity(i)||!fields.every(k=>i[k]===q[k])||!q.slotId.startsWith('live-add:')||!int(q.sets,1,20)||
        i.gymId!==(state.issuance.freestyle.emptyGymId??state.issuance.exercises[0]?.identity.gymId)||workoutExercises(state).length>=30||
        workoutExercises(state).some(e=>e.identity.slotId===i.slotId||e.identity.exerciseId===i.exerciseId)||
        r.audit?.beforeSets!==state.rows.filter(x=>x.kind==='working').length||r.audit.afterSets!==r.audit.beforeSets+q.sets)
        return refuse('INVALID_FREESTYLE_LIVE_ADDITION');
    const targets=Array.from({length:q.sets},()=>({load:q.load,reps:q.reps,rir:q.rir,restSeconds:q.restSeconds,unit:q.unit,kind:'working',owner:'manual'}));
    const exercise={identity:structuredClone(i),unit:q.unit,role:r.role,targets,...(r.customCatalog?{customCatalog:structuredClone(r.customCatalog)}:{})};
    const binding={slotId:i.slotId,inventory:r.inventory,...(r.manualStock?{manualStock:r.manualStock}:{})};
    if(Object.hasOwn(q,'manualInventory')!==!!r.manualStock||r.manualStock&&!validFreestyleManualStock(i.exerciseId,binding,q.manualInventory))return refuse('INVALID_FREESTYLE_MANUAL_STOCK');
    const probe={workoutId:state.workoutId,planRevision:'freestyle-v1',issuedAt:state.issuedAt,
        freestyle:{schemaVersion:1,kind:'authored_unscheduled',inventory:[binding]},exercises:[exercise]};
    if(!validFreestyleIssuance(probe))return refuse('INVALID_FREESTYLE_LIVE_ADDITION');
    return {status:'live_exercise_addition_ready',exercise:{...exercise,inventory:structuredClone(r.inventory),liveAddition:true,...(r.manualStock?{manualStock:structuredClone(r.manualStock)}:{})}};
}
export function reviewLiveExerciseAddition(state,r){
    if(state?.issuance?.freestyle)return reviewFreestyleRuntimeAddition(state,r);
    const q=r?.choice,i=r?.identity,a=r?.audit;
    if(state?.status!=='active'||state.issuance.shortSession||state.issuance.temporarySession||state.issuance.interruptionReturn||
        state.issuance.peakEvent||state.issuance.legacyPercentageShadow||state.executionGroups?.length||
        state.rows.some(x=>x.kind==='extension'&&x.status==='pending')||!r||r.status!=='live_exercise_addition_review'||
        r.policyVersion!=='live-exercise-addition-v1'||r.workoutId!==state.workoutId||r.revision!==state.revision||
        !q||Object.keys(q).sort().join(',')!=='attachmentId,equipmentInstanceId,exerciseId,gymId,load,reps,restSeconds,rir,sets,slotId,unit'||
        !validIdentity(i)||!fields.every(k=>i[k]===q[k])||!q.slotId.startsWith('live-add:')||
        workoutExercises(state).length>=30||workoutExercises(state).some(e=>e.identity.slotId===i.slotId||e.identity.exerciseId===i.exerciseId)||
        !['hypertrophy_isolation','hypertrophy_compound'].includes(r.role)||![undefined,true].includes(r.outsidePlan)||
        (r.outsidePlan?!int(q.sets,1,10)||!int(q.reps,1,30)||!int(q.rir,0,5)||!int(q.restSeconds,0,600):
            !int(q.sets,2,4)||!int(q.reps,6,30)||!int(q.rir,1,5)||
            !int(q.restSeconds,r.role==='hypertrophy_isolation'?90:150,r.role==='hypertrophy_isolation'?180:300))||
        !int(r.activeSeconds,1,600)||!int(r.setupSeconds,0,7200)||!validActual(q)||q.load<=0&&!liveBodyweightAddition(r))
        return refuse('INVALID_LIVE_EXERCISE_ADDITION');
    if(i.exerciseId.startsWith('custom:')?!validLiveCustomSnapshot(r.customCatalog,i.exerciseId):r.customCatalog!==undefined)
        return refuse('LIVE_ADDITION_CUSTOM_SNAPSHOT_REQUIRED');
    const stock=resolveLoadInventory(r.inventory);
    if(stock.status!=='inventory_ready'||stock.unit!==q.unit||!stock.loads.includes(loadHundredths(q.load)))
        return refuse('LIVE_ADDITION_EXACT_STOCK_REQUIRED');
    if(!a||!int(a.beforeSets,1,3600)||a.afterSets!==a.beforeSets+q.sets||
        !int(a.beforeSeconds,1,86400)||a.afterSeconds!==a.beforeSeconds+r.setupSeconds+q.sets*r.activeSeconds+(q.sets-1)*q.restSeconds||
        !int(a.maximumSeconds,a.afterSeconds,86400))return refuse('LIVE_ADDITION_EXACT_AUDIT_REQUIRED');
    const targets=Array.from({length:q.sets},()=>({kind:'working',load:q.load,reps:q.reps,rir:q.rir,unit:q.unit,restSeconds:q.restSeconds,owner:'manual'}));
    return {status:'live_exercise_addition_ready',exercise:{identity:structuredClone(i),unit:q.unit,role:r.role,activeSeconds:r.activeSeconds,
        setupSeconds:r.setupSeconds,inventory:structuredClone(r.inventory),targets,liveAddition:true,
        ...(r.customCatalog?{customCatalog:structuredClone(r.customCatalog)}:{})}};
}
// A bodyweight lift added outside the plan: zero added load, logged under the
// gym's unrecorded scope, never a registered stock or a prescription.
function liveBodyweightAddition(r){
    const q=r.choice,inv=r.inventory;
    return r.outsidePlan===true&&q.load===0&&isUnconfiguredWorkoutIdentity(r.identity)&&
        EXERCISES.some(e=>e.id===r.identity.exerciseId&&e.flags?.bodyweight===true)&&
        !!inv&&Object.keys(inv).sort().join(',')==='kind,loads,unit'&&inv.kind==='exact'&&inv.unit===q.unit&&inv.loads.length===1&&inv.loads[0]===0;
}
// Supplemental work has its own provenance, never a new prescribed set.
function reviewFreestyleRuntimeSet(state,r){
    const slot=r?.slotId,ex=workoutExerciseBySlot(state,slot);
    const rows=state?.rows?.filter(x=>x.identity.slotId===slot&&x.kind==='working')??[],base=rows.at(-1);
    if(state?.status!=='active'||!validFreestyleIssuance(state.issuance)||r?.status!=='live_set_addition_review'||
        r.policyVersion!=='freestyle-supplemental-set-v1'||r.workoutId!==state.workoutId||r.workoutRevision!==state.revision||
        !ex||!base||rows.length!==ex.targets.length||rows.length>=20||state.rows.some(x=>x.kind!=='working'||x.manualSupplementalSet&&x.identity.slotId===slot)||
        rows.some(x=>x.status!=='performed'||x.target.owner!=='manual'||!x.actual||x.actual.pain||x.actual.interrupted||
            x.actual.nonComparable||x.actual.techniqueBreakdown||identityKey(x.identity)!==identityKey(ex.identity))||
        r.baseRowId!==base.id||!validIdentity(r.identity)||identityKey(r.identity)!==identityKey(base.identity))
        return refuse('FREESTYLE_SUPPLEMENTAL_REQUIRES_CLEAN_COMPLETED_SLOT');
    const expected={load:base.actual.load,reps:base.issuedTarget.reps,rir:base.issuedTarget.rir,unit:base.actual.unit,restSeconds:base.issuedTarget.restSeconds};
    const original=state.issuance.freestyle.inventory.find(x=>x.slotId===slot)?.inventory??(ex.liveAddition===true?ex.inventory:null),stock=freestyleStockInventory(ex.identity.exerciseId,r.inventory);
    if(JSON.stringify(original)!==JSON.stringify(r.inventory)||JSON.stringify(expected)!==JSON.stringify(r.target)||
        !validActual(expected)||expected.rir===null||stock.status!=='inventory_ready'||stock.unit!==expected.unit||
        !stock.loads.includes(loadHundredths(expected.load)))return refuse('SUPPLEMENTAL_SET_EXACT_STOCK_REQUIRED');
    const count=state.rows.filter(x=>x.kind==='working').length;
    if(r.audit?.beforeSets!==count||r.audit?.afterSets!==count+1||r.mayAutoApply!==false)return refuse('FREESTYLE_SUPPLEMENTAL_EXACT_DOSE_REQUIRED');
    return {status:'live_set_addition_ready',baseRowId:base.id,position:rows.length+1,identity:structuredClone(base.identity),
        target:{kind:'working',...expected,owner:'manual'}};
}
export function hasManualAmplifierHold(state,slotId){
    return !!slotId&&state?.events?.some(e=>e.type==='record_manual_amplifier_hold'&&
        e.approved===true&&e.review?.slotId===slotId)===true;
}
export function reviewLiveSetAddition(state,r){
    if(hasManualAmplifierHold(state,r?.slotId))return refuse('MANUAL_AMPLIFIER_HOLD_PROTECTS_WORK');
    return validateLiveSetAddition(state,r);
}
function validateLiveSetAddition(state,r){
    if(state?.issuance?.freestyle)return reviewFreestyleRuntimeSet(state,r);
    const slot=r?.slotId,ex=state?.issuance?.exercises?.find(e=>e.identity.slotId===slot);
    const rows=state?.rows?.filter(x=>x.identity.slotId===slot&&x.kind==='working')??[],base=rows.at(-1);
    if(state?.status!=='active'||r?.status!=='live_set_addition_review'||r.policyVersion!=='manual-supplemental-set-v1'||
        r.workoutId!==state.workoutId||r.workoutRevision!==state.revision||!key(slot)||!ex||![undefined,true].includes(r.outsidePlan)||
        !['hypertrophy_isolation','hypertrophy_compound'].includes(ex.role)||ex.technique||ex.amplifierHold||
        ex.amplifierReentry||ex.strengthScheme||ex.percentageProtocol||ex.legacyPercentage||ex.legacyAdvancedIssuance||
        ex.manualEffort||ex.temporaryLoad||ex.interruptionReturn||ex.progressionContext?.straightCurve||
        state.issuance.shortSession||state.issuance.temporarySession||state.issuance.interruptionReturn||state.issuance.peakEvent||
        state.executionGroups?.length||state.rows.some(x=>x.kind==='extension'||x.manualSupplementalSet)||
        state.events.some(e=>['switch_equipment','undo_equipment_switch'].includes(e.type))||
        !base||rows.length!==ex.targets.filter(t=>t.kind==='working').length||rows.length>=20||
        rows.some(x=>x.status!=='performed'||x.target.owner!=='prescription'||x.issuedTarget.repBridge||x.issuedTarget.amrap||
            x.issuedTarget.failure||x.issuedTarget.percentage||!x.actual||x.actual.pain||x.actual.interrupted||
            x.actual.nonComparable||x.actual.techniqueBreakdown||identityKey(x.identity)!==identityKey(ex.identity))||
        r.baseRowId!==base.id||!validIdentity(r.identity)||identityKey(r.identity)!==identityKey(base.identity))
        return refuse('SUPPLEMENTAL_SET_REQUIRES_CLEAN_COMPLETED_ORDINARY_SLOT');
    const expected={load:base.actual.load,reps:base.issuedTarget.reps,rir:Math.max(1,base.issuedTarget.rir??1),unit:base.actual.unit,
        restSeconds:base.issuedTarget.restSeconds},stock=resolveLoadInventory(r.inventory),a=r.audit;
    if(JSON.stringify(expected)!==JSON.stringify(r.target)||!validActual(expected)||expected.load<=0||
        stock.status!=='inventory_ready'||stock.unit!==expected.unit||!stock.loads.includes(loadHundredths(expected.load)))
        return refuse('SUPPLEMENTAL_SET_EXACT_STOCK_REQUIRED');
    if(!a||!int(a.beforeSets,1,3600)||a.afterSets!==a.beforeSets+1||!int(a.activeSeconds,1,600)||
        !int(a.beforeSeconds,1,86400)||a.afterSeconds!==a.beforeSeconds+a.activeSeconds+expected.restSeconds||
        !int(a.maximumSeconds,a.afterSeconds,86400))return refuse('SUPPLEMENTAL_SET_EXACT_AUDIT_REQUIRED');
    return {status:'live_set_addition_ready',baseRowId:base.id,position:rows.length+1,identity:structuredClone(base.identity),
        target:{kind:'working',...expected,owner:'manual'}};
}
export function reviewLiveRosterOmission(state,q){
    if(state?.status!=='active'||!q||Object.keys(q).sort().join(',')!=='action,slotId'||!key(q.slotId)||
        !['omit','restore'].includes(q.action)||state.issuance.shortSession||state.issuance.temporarySession||
        state.issuance.interruptionReturn||state.rows.some(r=>r.kind==='extension'&&r.status==='pending'))
        return refuse('LIVE_ROSTER_REQUIRES_ORDINARY_SESSION');
    const ex=workoutExerciseBySlot(state,q.slotId),rows=state.rows.filter(r=>r.identity.slotId===q.slotId);
    if(!ex||!['hypertrophy_isolation','hypertrophy_compound'].includes(ex.role)||!rows.some(r=>r.kind==='working')||
        ex.technique||ex.amplifierHold||ex.amplifierReentry||ex.strengthScheme||ex.percentageProtocol||ex.legacyPercentage||
        ex.legacyAdvancedIssuance||ex.manualEffort||ex.progressionContext?.straightCurve||
        state.executionGroups?.some(g=>g.optionIds.includes(q.slotId))||
        state.events.some(e=>['switch_equipment','undo_equipment_switch'].includes(e.type)&&e.review?.slotId===q.slotId)||
        rows.some(r=>r.kind==='extension'||r.omissionReason||r.issuedTarget.repBridge||r.issuedTarget.amrap||
            r.issuedTarget.percentage||r.issuedTarget.failure||r.kind==='working'&&r.target.owner!=='prescription'&&ex.liveAddition!==true&&!state.issuance.freestyle))
        return refuse('LIVE_ROSTER_PROTECTED_SLOT');
    if(q.action==='omit'){
        if(rows.some(r=>r.status!=='pending'||r.manualRosterOmission)||
            !state.rows.some(r=>r.kind==='working'&&r.identity.slotId!==q.slotId&&r.status!=='skipped'))
            return refuse('LIVE_ROSTER_REQUIRES_UNSTARTED_SLOT_AND_RETAINED_WORK');
    }else{
        const source=rows[0]?.manualRosterOmission;
        if(!key(source)||rows.some(r=>r.status!=='skipped'||r.actual!==null||r.manualRosterOmission!==source)||
            !state.events.some(e=>e.id===source&&e.type==='edit_live_roster'&&e.rosterChange?.action==='omit'&&e.rosterChange.slotId===q.slotId))
            return refuse('LIVE_ROSTER_EXACT_OMISSION_REQUIRED');
    }
    return {status:'live_roster_review',action:q.action,slotId:q.slotId,rowIds:rows.map(r=>r.id),workingSets:rows.filter(r=>r.kind==='working').length};
}
// A live replacement is an atomic omission and a separately identified
// manual exposure, never a mutation of the immutable issued prescription.
// Shared eligibility for discovery and replay. An option that would fail
// the runtime's exact catalog constraints must not be advertised in the logger.
// A one-workout swap keeps the planned row but its lift; a loaded lift for a
// bodyweight one also takes its own loading and progression
// (exercise-alternatives.mjs swapLoading). Returns the replacement with those
// put back to the source's, to compare with the source; or null.
function substitutedRow(source,replacement){
    const a=source?.prescription,b=replacement?.prescription;
    if(!a||!b||a.loadingMode===b.loadingMode)return replacement;
    const from=EXERCISES.find(e=>e.id===source.exerciseId),to=EXERCISES.find(e=>e.id===replacement.exerciseId);
    if(from?.flags?.bodyweight!==true||to?.flags?.bodyweight!==false||a.loadingMode!=='bodyweight'||a.progressionMethod!=='ladder'||
        b.loadingMode!=='external_load'||!['double','dynamic','linear'].includes(b.progressionMethod)||
        b.progressionSelection?.status!=='method_selected'||b.progressionSelection.source!=='auto'||b.progressionSelection.method!==b.progressionMethod)return null;
    const p={...b};
    for(const k of ['loadingMode','progressionMethod','progressionSelection','repFlex'])if(a[k]===undefined)delete p[k];else p[k]=a[k];
    return {...replacement,prescription:Object.fromEntries(Object.keys(a).map(k=>[k,p[k]]).concat(Object.keys(p).filter(k=>!(k in a)).map(k=>[k,p[k]])))};
}
// A one-arm (or one-leg) lift takes each set twice, so its working time doubles.
export function substitutedActiveSeconds(source,exerciseId){
    const oneSided=id=>EXERCISES.find(e=>e.id===id)?.flags?.unilateral===true;
    return oneSided(exerciseId)&&!oneSided(source.exerciseId)?Math.min(600,source.activeSeconds*2):source.activeSeconds;
}
export function compatibleLiveSubstitution(source,replacement){
    const original=EXERCISES.find(e=>e.id===source?.identity?.exerciseId)??source?.customCatalog?.entry,
        targets=Array.isArray(source?.targets)?source.targets.filter(t=>(t.kind??'working')==='working'):[];
    return !!original&&!!replacement&&original.id!==replacement.id&&
        original.movementFamily===replacement.movementFamily&&
        // As exercise-alternatives.mjs: a loaded lift may stand in for a
        // bodyweight one, never the reverse, an isolation slot never takes a
        // compound lift, and a barbell or one-arm version of the movement may
        // stand in; reps within two of its range.
        !(replacement.flags.bodyweight&&!original.flags.bodyweight)&&!(replacement.flags.compound&&!original.flags.compound)&&
        targets.length>0&&targets.every(t=>t.reps>=replacement.practicalReps[0]-2&&t.reps<=replacement.practicalReps[1]+2);
}
// The sets a swap would move: everything still to do on this one lift,
// planned, the lifter's own, added today or itself swapped in. What was logged
// or skipped on it stays. Only this lift is asked about: what else changed in
// the workout (a lift added or left out, another swap, an extra set, a superset
// of other lifts) is no reason to refuse.
// A main lift can be swapped for today too. What stands in for it is an ordinary
// lift: its sets keep the reps and effort asked for, and never move the main
// lift's own progression. A lift on percentages of a training max can't be.
const STRENGTH_ROLES=['primary_strength','secondary_strength'];
export const swapRole=role=>STRENGTH_ROLES.includes(role)?'hypertrophy_compound':role;
export function reviewLiveSubstitutionSource(state,slotId){
    if(state?.status!=='active'||!key(slotId)||state.issuance.freestyle||state.issuance.shortSession||state.issuance.temporarySession||
        state.issuance.interruptionReturn||state.rows.some(r=>r.kind==='extension'&&r.status==='pending'))
        return refuse('LIVE_SUBSTITUTION_REQUIRES_ORDINARY_SESSION');
    const ex=workoutExerciseBySlot(state,slotId),rows=state.rows.filter(r=>r.identity.slotId===slotId);
    const working=rows.filter(r=>r.kind==='working'),targets=ex?.targets?.filter(t=>(t.kind??'working')==='working')??[];
    const main=STRENGTH_ROLES.includes(ex?.role);
    if(!ex||!main&&!['hypertrophy_isolation','hypertrophy_compound'].includes(ex.role)||!working.length||working.length!==targets.length||
        ex.technique||ex.amplifierHold||ex.amplifierReentry||ex.percentageProtocol||ex.deferredPercentage||ex.legacyPercentage||
        ex.legacyAdvancedIssuance||ex.manualEffort||!main&&(ex.strengthScheme||ex.progressionContext?.straightCurve)||
        state.executionGroups?.some(g=>g.optionIds.includes(slotId))||
        state.events.some(e=>['switch_equipment','undo_equipment_switch'].includes(e.type)&&e.review?.slotId===slotId)||
        rows.some(r=>r.kind==='extension'||r.omissionReason||r.manualSupplementalSet||r.manualRosterOmission||r.issuedTarget.repBridge||
            r.issuedTarget.amrap||r.issuedTarget.percentage||r.issuedTarget.failure))
        return refuse('LIVE_SUBSTITUTION_PROTECTED_SLOT');
    const pending=rows.filter(r=>r.status==='pending'),preserved=rows.filter(r=>r.status!=='pending');
    const moved=working.flatMap((r,i)=>r.status==='pending'?[i]:[]);
    if(!moved.length)return refuse('LIVE_SUBSTITUTION_REQUIRES_SETS_TO_DO');
    return {status:'live_roster_review',action:'omit',slotId,rowIds:pending.map(r=>r.id),workingSets:moved.length,
        preservedSets:working.length-moved.length,targets:moved.map(i=>structuredClone(targets[i])),
        ...(preserved.length?{preservedRowIds:preserved.map(r=>r.id)}:{})};
}
// The swaps that stand now, in the order made. An undone one never takes part.
export function activeLiveSubstitutionReviews(state){
    const added=state?.liveAddedExercises??[],reviews=[];
    if(!Array.isArray(added))return null;
    const sourceSlots=new Set(),replacementSlots=new Set();
    for(const e of added){
        if(!e.liveSubstitution)continue;
        const slot=e.identity?.slotId,source=e.liveSubstitution.sourceSlotId;
        if(sourceSlots.has(source)||replacementSlots.has(slot))return null;
        const event=state.events.findLast(v=>v.type==='replace_live_exercise'&&v.review?.identity?.slotId===slot&&
            v.review.choice?.sourceSlotId===source);
        if(!event||!workoutExerciseBySlot(state,source)||
            !event.review.sourceRowIds.every(id=>state.rows.some(row=>row.id===id&&row.identity.slotId===source&&
                row.status==='skipped'&&row.liveSubstituted===true&&row.manualRosterOmission===event.id)))return null;
        sourceSlots.add(source);replacementSlots.add(slot);reviews.push(event.review);
    }
    return reviews;
}
// A lift whose weights aren't set up is logged under its gym's own scope: the
// same gym either way.
const homeGym=i=>unconfiguredDefaultGymId(i)??i.gymId;
export function reviewLiveSubstitution(state,r){
    const q=r?.choice,source=q&&workoutExerciseBySlot(state,q.sourceSlotId),i=r?.identity;
    const prior=activeLiveSubstitutionReviews(state);
    if(state?.status!=='active'||state.issuance.freestyle||![undefined,true].includes(r?.outsidePlan)||
        !prior||prior.some(p=>p.choice.sourceSlotId===q?.sourceSlotId)||
        !q||r.status!=='live_substitution_review'||!['live-substitution-v1','live-substitution-v2','live-substitution-logical-v1','live-substitution-logical-v2'].includes(r.policyVersion)||
        r.workoutId!==state.workoutId||r.revision!==state.revision||!source||!validIdentity(i)||!fields.every(k=>i[k]===q[k])||
        !i.slotId.startsWith('live-replace:')||workoutExercises(state).some(e=>e.identity.slotId===i.slotId||e.identity.exerciseId===i.exerciseId)||
        homeGym(source.identity)!==homeGym(i)||source.identity.exerciseId===i.exerciseId||source.unit!==q.unit||
        !['hypertrophy_compound','hypertrophy_isolation'].includes(swapRole(source.role))||r.role!==swapRole(source.role)||
        STRENGTH_ROLES.includes(source.role)&&r.outsidePlan!==true||
        source.targets.some(t=>t.owner!==(source.liveAddition===true?'manual':'prescription'))||!validActual({load:q.load,reps:1,rir:1,unit:q.unit})||q.load<=0)
        return refuse('INVALID_LIVE_SUBSTITUTION');
    const omit=reviewLiveSubstitutionSource(state,q.sourceSlotId),partial=!!omit.preservedRowIds?.length,
        logical=['live-substitution-logical-v1','live-substitution-logical-v2'].includes(r.policyVersion);
    if(logical?!isUnconfiguredWorkoutIdentity(i)||
        !validLogicalReplacementStock(q.manualInventory,q.unit)||JSON.stringify(q.manualInventory)!==JSON.stringify(r.inventory):
        isUnconfiguredWorkoutIdentity(source.identity)&&unconfiguredDefaultGymId(source.identity)!==i.gymId||isUnconfiguredWorkoutIdentity(i)||q.manualInventory!==undefined)
        return refuse('EXACT_LOGICAL_REPLACEMENT_STOCK_REQUIRED');
    if(omit.status!=='live_roster_review'||JSON.stringify(omit.rowIds)!==JSON.stringify(r.sourceRowIds)||
        r.policyVersion!==(logical?(partial||source.identity.gymId!==UNCONFIGURED_GYM_ID?'live-substitution-logical-v2':'live-substitution-logical-v1'):partial?'live-substitution-v2':'live-substitution-v1')||
        (partial?JSON.stringify(omit.preservedRowIds)!==JSON.stringify(r.preservedRowIds):r.preservedRowIds!==undefined))
        return refuse('LIVE_SUBSTITUTION_EXACT_PENDING_SETS_REQUIRED');
    const replacement=EXERCISES.find(e=>e.id===i.exerciseId);
    if(!compatibleLiveSubstitution(source,replacement))
        return refuse('LIVE_SUBSTITUTION_CATALOG_INCOMPATIBLE');
    const stock=resolveLoadInventory(r.inventory),a=r.audit;
    if(stock.status!=='inventory_ready'||stock.unit!==q.unit||!stock.loads.includes(loadHundredths(q.load))||
        !a||!int(a.beforeSets,1,3600)||a.afterSets!==a.beforeSets||!int(a.beforeSeconds,1,86400)||
        !int(a.afterSeconds,1,a.maximumSeconds)||!int(a.maximumSeconds,1,86400)||
        !int(r.activeSeconds,1,600)||!int(r.setupSeconds,0,7200))
        return refuse('LIVE_SUBSTITUTION_EXACT_STOCK_AND_AUDIT_REQUIRED');
    // Swaps checked against the planned week follow on from each other, unless
    // one was undone since or was made outside it; the commit recomputes them anyway.
    const previous=prior.at(-1)?.audit,made=prior.at(-1)?.identity.slotId;
    if(previous&&r.outsidePlan!==true&&!prior.some(p=>p.outsidePlan===true)&&
        state.events.findLastIndex(e=>e.type==='undo_live_substitution')<state.events.findLastIndex(e=>e.type==='replace_live_exercise'&&e.review.identity.slotId===made)&&
        (a.beforeSets!==previous.afterSets||a.beforeSeconds!==previous.afterSeconds||
        a.maximumSeconds!==previous.maximumSeconds))return refuse('LIVE_SUBSTITUTION_CUMULATIVE_AUDIT_REQUIRED');
    const targets=omit.targets.map(t=>({kind:'working',load:q.load,reps:t.reps,rir:t.rir,unit:q.unit,
        restSeconds:t.restSeconds,owner:'manual'}));
    return {status:'live_substitution_ready',sourceRowIds:omit.rowIds,exercise:{identity:structuredClone(i),unit:q.unit,
        role:swapRole(source.role),activeSeconds:r.activeSeconds,setupSeconds:r.setupSeconds,inventory:structuredClone(r.inventory),
        targets,liveAddition:true,...(logical?{logicalReplacementStock:true}:{}),liveSubstitution:{sourceSlotId:q.sourceSlotId,sourceExerciseId:source.identity.exerciseId,
            replacementExerciseId:i.exerciseId}}};
}
// Undo a substitution that still stands, before any replacement work, whatever
// else was done in the workout since. A completed set must never disappear
// from a workout's event history.
export function reviewLiveSubstitutionUndo(state,sourceSlotId){
    if(state?.status!=='active'||!key(sourceSlotId))return refuse('LIVE_SUBSTITUTION_UNDO_ACTIVE_REQUIRED');
    const standing=state.liveAddedExercises?.find(e=>e.liveSubstitution?.sourceSlotId===sourceSlotId)?.identity.slotId;
    const event=standing&&state.events.findLast(e=>e.type==='replace_live_exercise'&&e.review?.identity?.slotId===standing);
    if(!event)return refuse('LIVE_SUBSTITUTION_UNDO_STANDING_SWAP_REQUIRED');
    const replacementSlotId=event.review.identity.slotId,source=state.rows.filter(r=>event.review.sourceRowIds.includes(r.id)),
        preserved=state.rows.filter(r=>r.identity.slotId===sourceSlotId&&!event.review.sourceRowIds.includes(r.id)),
        replacement=state.rows.filter(r=>r.identity.slotId===replacementSlotId);
    if(!source.length||!replacement.length||source.length!==event.review.sourceRowIds.length||
        JSON.stringify(preserved.map(r=>r.id))!==JSON.stringify(event.review.preservedRowIds??[])||
        preserved.some(r=>r.status==='pending')||source.some(r=>r.status!=='skipped'||r.actual!==null||
        r.liveSubstituted!==true||r.manualRosterOmission!==event.id)||
        replacement.some(r=>r.status!=='pending'||r.actual!==null||r.manualSupplementalSet)||
        state.executionGroups?.some(g=>g.optionIds.includes(replacementSlotId))||
        !state.liveAddedExercises?.some(e=>e.identity.slotId===replacementSlotId&&e.liveSubstitution?.sourceSlotId===sourceSlotId))
        return refuse('LIVE_SUBSTITUTION_UNDO_UNSTARTED_REPLACEMENT_REQUIRED');
    return {status:'live_substitution_undo_review',policyVersion:'live-substitution-undo-v1',workoutId:state.workoutId,
        revision:state.revision,sourceSlotId,replacementSlotId,eventId:event.id,
        sourceRowIds:source.map(r=>r.id),replacementRowIds:replacement.map(r=>r.id)};
}
// Independent ordinary accessory rows do not need an unapproved
// percentage basis. Their own issued prescription, stock and group order
// remain authoritative. Do not unlock another strength/protocol/technique.
function ordinarySequentialAccessory(ex){
    return !!ex&&['hypertrophy_compound','hypertrophy_isolation'].includes(ex.role)&&
        !ex.percentageProtocol&&!ex.strengthScheme&&!ex.technique&&!ex.legacyPercentage&&!ex.legacyAdvancedIssuance&&
        !ex.temporaryLoad&&!ex.interruptionReturn&&!ex.manualEffort&&
        ['double','dynamic','linear'].includes(ex.progressionContext?.method);
}
export function reduceWorkout(state,event){return reduceWorkoutInternal(state,event);}
// A replay owns every state it passes through. No event changes what was issued
// or an earlier event, so a step shares those and copies the rest.
function replayStep(state){
    const next={};
    for(const k of Object.keys(state))next[k]=k==='issuance'?state.issuance:k==='events'?[...state.events]:structuredClone(state[k]);
    return next;
}
function reduceWorkoutInternal(state,event,replay){
    if(!state||state.schemaVersion!==1||!Array.isArray(state.events)||!Array.isArray(state.rows)||
        !event||!key(event.id)||!key(event.type)||event.workoutId!==state.workoutId)
        return refuse('INVALID_SESSION_EVENT');
    const prior=state.events.find(e=>e.id===event.id);
    // A retried identical event is a no-op; reusing its identity for
    // another payload is a conflict. Revisions cannot be bypassed.
    if(prior)return JSON.stringify(prior)===JSON.stringify(event)?ok(state,'ALREADY_APPLIED'):
        refuse('EVENT_ID_CONFLICT');
    if(state.issuance.freestyle!==undefined&&!validFreestyleEvent(state,event))return refuse('FREESTYLE_EVENT_OR_STOCK_UNSUPPORTED');
    const correcting=state.status==='finished'&&event.type==='correct_finished_actual';
    if(state.status!=='active'&&!correcting)return refuse('WORKOUT_ALREADY_FINISHED');
    if(event.expectedRevision!==state.revision)return refuse('STALE_SESSION_REVISION');
    if(!int(event.at,state.lastEventAt,Number.MAX_SAFE_INTEGER-900000)||state.events.length>=5000)
        return refuse('INVALID_EVENT_TIME_OR_LIMIT');
    const next=replay?replayStep(state):structuredClone(state);
    const row=next.rows.find(r=>r.id===event.rowId);
    const group=row?groupFor(next,row.id):null;
    const deferred=state.issuance.exercises.filter(e=>e.deferredPercentage);
    if(deferred.length){
        const ex=deferred.find(e=>e.identity.slotId===row?.identity.slotId);
        const approved=state.percentageDiscoveries?.find(d=>d.slotId===ex?.identity.slotId);
        // Until the full specialized composition contract is implemented,
        // only straight logging and timer commands may alter this workout.
        if(!['complete','skip','undo','edit_actual','correct_finished_actual','finish','approve_percentage_discovery','abandon_percentage_discovery','retry_percentage_discovery','finish_partial_percentage_discovery',
            'pause_workout_duration','resume_workout_duration','reset_workout_duration','recover_clock','control_rest','adjust_rest','dismiss_rest'].includes(event.type))
            return refuse('DEFERRED_PERCENTAGE_COMPOSITION_REQUIRES_REVIEW');
        const unresolved=deferred.some(e=>!state.percentageDiscoveries?.some(d=>d.slotId===e.identity.slotId));
        if(unresolved&&row&&!ex&&['complete','skip'].includes(event.type)){
            const ordinary=state.issuance.exercises.find(e=>e.identity.slotId===row.identity.slotId);
            if(state.issuance.percentageDiscoverySequence!=='per-slot-v1'||!state.percentageDiscoveries?.length||
                !ordinarySequentialAccessory(ordinary))
                return refuse('CALIBRATION_MUST_BE_RESOLVED_FIRST');
        }
        if(deferred.length>1&&unresolved&&row?.kind==='working'&&['complete','skip'].includes(event.type)&&
            state.issuance.percentageDiscoverySequence!=='per-slot-v1')
            return refuse('ALL_PERCENTAGE_CALIBRATIONS_REQUIRE_APPROVAL');
        if(event.type==='finish'&&unresolved)
            return refuse('DEFERRED_PERCENTAGE_APPROVAL_REQUIRED');
        if(ex){
            const warmups=state.rows.filter(r=>r.identity.slotId===ex.identity.slotId&&r.kind==='warmup');
            if(ex.deferredPercentage.preparationRole&&row.kind==='warmup'&&event.type==='complete'&&
                warmups.slice(0,warmups.findIndex(r=>r.id===row.id)).some(r=>r.status!=='performed'))
                return refuse('CALIBRATION_PREPARATION_ORDER_REQUIRED');
            if(ex.deferredPercentage.preparationRole&&row.kind==='warmup'&&event.type==='undo'&&
                warmups.slice(warmups.findIndex(r=>r.id===row.id)+1).some(r=>r.status==='performed'))
                return refuse('CALIBRATION_PREPARATION_UNDO_ORDER_REQUIRED');
            if(row.kind==='working'&&!approved)return refuse('DEFERRED_PERCENTAGE_APPROVAL_REQUIRED');
            if(row.kind==='warmup'&&(event.type==='skip'||(approved||warmups.some(r=>r.percentageCalibrationRetry===true&&r.id!==row.id))&&['undo','edit_actual','correct_finished_actual'].includes(event.type)))
                return refuse('PERCENTAGE_CALIBRATION_EVIDENCE_PROTECTED');
            if(['complete','edit_actual','correct_finished_actual'].includes(event.type)){
                const stock=resolveLoadInventory(ex.percentageInventory);
                if(stock.status!=='inventory_ready'||event.actual?.unit!==stock.unit||
                    !stock.loads.includes(loadHundredths(event.actual?.load))||!(event.actual?.load>0))
                    return refuse('EXACT_CALIBRATION_STOCK_REQUIRED');
            }
        }
    }
    // A confirmed straight exposure binds every working set in this slot.
    // Keep historical edits replayable while protecting new decisions.
    if(!replay&&row?.kind==='working'&&(correcting||event.type==='undo'||event.type==='edit_actual')&&
        hasManualAmplifierHold(state,row.identity.slotId))
        return refuse('MANUAL_AMPLIFIER_HOLD_PROTECTS_WORK');
    if(correcting){
        if(event.undoCorrectionId!==undefined){
            const prior=state.events.at(-1);
            // An undo is a compensating correction, not an event deletion.
            // Restore the exact original actual (including effort provenance).
            if(prior?.type!=='correct_finished_actual'||prior.undoCorrectionId!==undefined||
                prior.id!==event.undoCorrectionId||prior.rowId!==event.rowId||
                JSON.stringify(prior.actual)!==JSON.stringify(event.before)||
                JSON.stringify(prior.before)!==JSON.stringify(event.actual))
                return refuse('HISTORY_UNDO_REQUIRES_LATEST_CORRECTION');
        }
        const issued=workoutExerciseBySlot(next,row?.identity.slotId);
        // Actual-only corrections preserve original set identity, order,
        // completion times and the issued group schedule. Ordinary paired
        // work is eligible because its timer depends on completion times,
        // not corrected reps or loads. Top/backoff actuals preserve the
        // issued row role; scheduled persistence separately guards dependent
        // strength history. Unshared 5/3/1 main work preserves its fixed
        // issued percentage and basis; the workspace guards later decisions.
        // Short-session performed ordinary sets retain the original selection
        // and omissions, so correcting an actual cannot invent missing work.
        if(!row||!['working','extension','warmup'].includes(row.kind)||row.status!=='performed'||!issued||
            (row.kind==='warmup'&&(issued.technique||issued.strengthScheme||issued.percentageProtocol||
                row.target.owner!=='prescription'))||
            (group&&!['superset','ordered_sequence'].includes(group.kind))||
            (row.kind==='extension'&&!issued.technique)||issued.legacyPercentage||issued.legacyAdvancedIssuance||
            (issued.percentageProtocol&&(
                row.kind!=='working'||row.target.owner!=='prescription'||
                !['531','531beg'].includes(issued.percentageProtocol.scheme)||
                issued.percentageProtocol.tier!=='t1'||issued.percentageBasis?.sharedGroup!==undefined))||
            (issued.strengthScheme&&(row.kind!=='working'||row.target.owner!=='prescription'))||
            issued.temporaryLoad||issued.interruptionReturn||issued.manualEffort||
            (next.issuance.shortSession&&(!['working','warmup'].includes(row.kind)||issued.technique||issued.strengthScheme||
                issued.percentageProtocol||row.target.owner!=='prescription'))||
            next.issuance.temporarySession||next.issuance.interruptionReturn||
            (!issued.technique&&next.rows.some(r=>r.kind==='extension'&&r.identity.slotId===row.identity.slotId)))
            return refuse('HISTORY_CORRECTION_REQUIRES_SPECIALIZED_REVIEW');
        if(!validActualEffort(event.actual)||event.actual.unit!==row.issuedTarget.unit||
            JSON.stringify(event.before)!==JSON.stringify(row.actual))
            return refuse('STALE_OR_INVALID_HISTORY_CORRECTION');
        if(!unsetLoadActualStock(state,row,event.actual))return refuse('FIRST_EXPOSURE_ACTUAL_STOCK_REQUIRED');
        if(JSON.stringify(event.actual)===JSON.stringify(row.actual))return refuse('HISTORY_CORRECTION_UNCHANGED');
        if(equipmentActualDependency(state,row))return refuse('EQUIPMENT_SWITCH_ACTUAL_DEPENDENCY_REVIEW_REQUIRED');
        if(next.rows.some(r=>r.manualSupplementalSet&&r.identity.slotId===row.identity.slotId))return refuse('SUPPLEMENTAL_SET_HISTORY_REQUIRES_RECONCILIATION');
        if(issued.technique){
            const review=reviewTechniqueActualCorrection(state,row,event.actual);
            if(review.status!=='technique_correction_ready')return refuse(review.reason);
        }
        // Append the correction rather than rewriting original events.
        // Preserve completion time, issued target, calendar and all
        // subsequent historical workout decisions.
        row.actual=structuredClone(event.actual);
        next.revision++;next.lastEventAt=event.at;next.events.push(structuredClone(event));
        return ok(next,'HISTORY_ACTUAL_CORRECTED');
    }
    switch(event.type){
        case 'abandon_percentage_discovery':{
            const selected=deferred.find(e=>e.identity.slotId===event.slotId),slotId=selected?.identity.slotId;
            const decisions=state.percentageDiscoveries??[];
            if(event.approved!==true||row||event.actual!==undefined||event.target!==undefined||
                !selected||!int(deferred.length,1,2)||decisions.some(d=>d.slotId===slotId)||
                state.rows.some(r=>r.status==='performed'&&(r.kind!=='warmup'||!deferred.some(e=>e.identity.slotId===r.identity.slotId)))||
                (deferred.length===1&&decisions.length)||
                (deferred.length>1&&state.events.some(e=>['complete','skip'].includes(e.type)&&state.rows.some(r=>r.id===e.rowId&&r.kind==='working'))))
                return refuse('EXACT_UNAPPROVED_CALIBRATION_ABANDONMENT_REQUIRED');
            // Reopen the scheduled occurrence at the owner boundary. The
            // calibration itself remains a finished, replayable actual.
            for(const r of next.rows.filter(r=>r.status==='pending')){
                r.status='skipped';r.completedAt=event.at;r.omissionReason='CALIBRATION_ABANDONED';
            }
            next.abandonedPercentageDiscovery={slotId,eventId:event.id,...(deferred.length>1?{revokedBasisRevisions:decisions.map(d=>d.basis.revision)}:{})};
            next.status='finished';next.finishedAt=event.at;next.timer=null;
            break;
        }
        case 'finish_partial_percentage_discovery':{
            // Only a week-one independent Rippler/J&T slot with no working
            // exposure may be omitted. The approved lift must be completed;
            // independent accessory rows must have explicit actuals or skips.
            const selected=deferred.find(e=>e.identity.slotId===event.slotId),decisions=state.percentageDiscoveries??[];
            const omitted=state.rows.filter(r=>r.identity.slotId===event.slotId),work=omitted.filter(r=>r.kind==='working');
            const other=state.rows.filter(r=>r.identity.slotId!==event.slotId);
            const ordinary=state.issuance.exercises.filter(e=>!e.deferredPercentage);
            const approvedSlot=decisions[0]?.slotId;
            const approvedWork=other.filter(r=>r.identity.slotId===approvedSlot&&r.kind==='working');
            if(Object.keys(event).sort().join(',')!=='approved,at,expectedRevision,id,slotId,type,workoutId'||
                event.approved!==true||state.issuance.percentageDiscoverySequence!=='per-slot-v1'||
                deferred.length!==2||!selected||ordinary.some(e=>!ordinarySequentialAccessory(e))||
                !['rippler','jt'].includes(selected.percentageProtocol.scheme)||selected.percentageProtocol.week!==1||
                selected.percentageProtocol.weeks<2||decisions.length!==1||decisions[0].slotId===event.slotId||
                !work.length||work.some(r=>r.status!=='pending'||r.actual!==null||r.issuedTarget.load!==null)||
                !approvedWork.length||approvedWork.some(r=>r.status!=='performed')||
                other.some(r=>r.identity.slotId===approvedSlot?r.status!=='performed':
                    !ordinary.some(e=>e.identity.slotId===r.identity.slotId)||!['performed','skipped'].includes(r.status))||
                omitted.some(r=>!['pending','performed'].includes(r.status)))
                return refuse('EXACT_PARTIAL_PERCENTAGE_COMPLETION_REQUIRED');
            for(const r of next.rows.filter(r=>r.identity.slotId===event.slotId&&r.status==='pending')){
                r.status='skipped';r.completedAt=event.at;r.omissionReason='PERCENTAGE_CALIBRATION_OMITTED';
            }
            next.partialPercentageCompletion={policyVersion:'percentage-partial-completion-v1',
                slotId:event.slotId,eventId:event.id,omittedWorkingRowIds:work.map(r=>r.id)};
            next.status='finished';next.finishedAt=event.at;next.timer=null;
            break;
        }
        case 'retry_percentage_discovery':{
            // One explicitly accepted additional real attempt after an unusable
            // first forecast. Preserve original actuals, issuance and working
            // history; do not suggest or invent a replacement calibration load.
            const selected=deferred.find(e=>e.identity.slotId===event.slotId);
            const rows=state.rows.filter(r=>r.identity.slotId===event.slotId);
            const source=rows.filter(r=>r.kind==='warmup').at(-1);
            const review=selected?sameWorkoutPercentageReview(state,{slotId:event.slotId,basisRevision:'retry-calibration-check'}):null;
            if(Object.keys(event).sort().join(',')!=='approved,at,expectedRevision,id,slotId,sourceRowId,type,workoutId'||
                event.approved!==true||state.issuance.percentageDiscoverySequence!=='per-slot-v1'||
                !selected||source?.id!==event.sourceRowId||source.status!=='performed'||
                rows.some(r=>r.percentageCalibrationRetry===true)||
                !state.rows.some(r=>r.kind==='working'&&r.status==='performed'&&r.identity.slotId!==event.slotId)||
                review?.reason!=='SAME_WORKOUT_PERCENTAGE_FORECAST_UNRESOLVED')
                return refuse('EXACT_PERCENTAGE_CALIBRATION_RETRY_REQUIRED');
            const id=JSON.stringify([event.slotId,'percentage-calibration-retry',event.id]);
            if(next.rows.some(r=>r.id===id))return refuse('PERCENTAGE_CALIBRATION_RETRY_ID_CONFLICT');
            const target=structuredClone(source.issuedTarget);
            next.rows.splice(next.rows.findIndex(r=>r.id===source.id)+1,0,{
                id,identity:structuredClone(source.identity),kind:'warmup',position:null,
                issuedTarget:structuredClone(target),target,status:'pending',actual:null,completedAt:null,
                percentageCalibrationRetry:true,retrySourceRowId:source.id});
            break;
        }
        case 'approve_percentage_discovery':{
            const review=sameWorkoutPercentageReview(state,{slotId:event.review?.slotId,basisRevision:event.review?.basisRevision,trainingMaxPercent:event.review?.trainingMaxPercent});
            if(event.approved!==true||row||event.actual!==undefined||event.target!==undefined||
                review.status!=='same_workout_percentage_review'||JSON.stringify(review)!==JSON.stringify(event.review))
                return refuse('EXACT_SAME_WORKOUT_PERCENTAGE_APPROVAL_REQUIRED');
            next.percentageDiscoveries=[...(next.percentageDiscoveries??[]),structuredClone(review)];
            for(const r of next.rows.filter(r=>r.identity.slotId===review.slotId&&r.kind==='working')){
                r.issuedTarget=structuredClone(review.targets[r.position-1]);r.target=structuredClone(r.issuedTarget);
            }
            break;
        }
        case 'pause_workout_duration':
        case 'resume_workout_duration':
        case 'reset_workout_duration': {
            const duration=projectWorkoutDuration(state,event.at);
            if(!duration||event.rowId!==undefined||event.actual!==undefined)
                return refuse('INVALID_WORKOUT_DURATION_CONTROL');
            if(event.type==='pause_workout_duration'&&duration.durationPaused||
                event.type==='resume_workout_duration'&&!duration.durationPaused)
                return refuse('WORKOUT_DURATION_STATE_CHANGED');
            // Only the replay event changes. Targets, actuals, rest timer,
            // execution group and receipts keep their independent owners.
            break;
        }
        case 'undo_equipment_switch': {
            const undone=applyEquipmentSwitchUndo(state,event);
            if(undone.status!=='equipment_switch_applied')return refuse(undone.reason);
            next.rows=undone.state.rows;break;
        }
        case 'switch_equipment': {
            // Unset targets are bound to the confirmed initial equipment.
            // A switch needs a separate first-exposure reassignment contract.
            if(state.issuance.exercises.some(e=>e.firstExposureLoad&&e.identity.slotId===(event.review?.slotId??event.review?.identity?.slotId)))
                return refuse('FIRST_EXPOSURE_EQUIPMENT_SWITCH_REQUIRES_REVIEW');
            const switched=applyUnstartedEquipmentSwitch(state,event);
            if(switched.status!=='equipment_switch_applied')return refuse(switched.reason);
            next.rows=switched.state.rows;
            break;
        }
        case 'recover_clock': {
            const q=event.recovery;
            const t=next.timer,remaining=restRemainingMs(t,state.lastEventAt);
            if(event.approved!==true||q?.status!=='workout_clock_recovery_review'||
                q.policyVersion!=='clock-recovery-v1'||q.workoutId!==state.workoutId||q.revision!==state.revision||
                q.previousEventAt!==state.lastEventAt||q.at!==event.at||q.timerIdentity!==timerIdentity(state)||
                q.remainingMs!==remaining||!int(remaining,0,900000)||q.measuredElapsedTime!==false||
                !['LEGACY_CLOCK_ANCHOR_MISSING','CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED','MONOTONIC_CLOCK_ROLLBACK'].includes(q.reason)||
                !['restart_remaining','dismiss_countdown'].includes(q.choice)||
                !int(q.sample?.wallMs,1,Number.MAX_SAFE_INTEGER-900000)||
                event.at!==Math.max(state.lastEventAt,q.sample.wallMs))
                return refuse('INVALID_CLOCK_RECOVERY_EVENT');
            if(q.choice==='dismiss_countdown'&&next.rows.some(r=>r.kind==='extension'&&r.status==='pending'))
                return refuse('PENDING_EXTENSION_REST_REQUIRES_RESTART');
            if(q.choice==='dismiss_countdown'&&t?.executionGroupId&&t.nextRowId)
                return refuse('PENDING_GROUP_REST_REQUIRES_RESTART');
            next.timer=q.choice==='restart_remaining'&&t&&remaining>0?
                {...t,startedAt:event.at,deadline:event.at+remaining,
                    ...(t.control?{control:{...t.control,revision:state.revision+1}}:{})}:null;
            break;
        }
        case 'complete':{
            if(!row||row.status!=='pending'||!validActualEffort(event.actual)||
                event.actual.unit!==row.issuedTarget.unit)return refuse('INVALID_COMPLETION');
            if(!supplementalActualStock(state,row,event.actual))return refuse('SUPPLEMENTAL_ACTUAL_STOCK_REQUIRED');
            if(!unsetLoadActualStock(state,row,event.actual))return refuse('FIRST_EXPOSURE_ACTUAL_STOCK_REQUIRED');
            if(!groupAllowsResolve(next,row))return refuse('EXECUTION_GROUP_ORDER_REQUIRED');
            if(row.kind==='extension'&&!extensionCanComplete(next,row,event.actual))
                return refuse('EXTENSION_SEQUENCE_OR_LOAD_MISMATCH');
            if(row.kind!=='extension'&&next.rows.some(r=>r.kind==='extension'&&r.status==='pending'))
                return refuse('PENDING_EXTENSIONS_REQUIRE_RESOLUTION');
            row.status='performed';row.actual=structuredClone(event.actual);row.completedAt=event.at;
            let seconds=row.target.restSeconds;
            if(row.kind==='working'){
                const extension=extensionRows(next,row);
                if(extension.rows.length){
                    const index=next.rows.indexOf(row);
                    next.rows.splice(index+1,0,...extension.rows);
                    if(group?.kind==='ordered_sequence')group.rowIds.splice(group.rowIds.indexOf(row.id)+1,0,...extension.rows.map(r=>r.id));
                    seconds=extension.rows[0].restBeforeSeconds;
                }
                if(extension.reason!=='NOT_PLANNED'&&extension.reason!=='NOT_FINAL_SET')
                    row.extensionResolution=extension.reason;
            }else if(row.kind==='extension'&&mustStopExtension(row)){
                for(const tail of next.rows.filter(r=>r.baseRowId===row.baseRowId&&r.stage>row.stage&&r.status==='pending')){
                    tail.status='skipped';tail.completedAt=event.at;tail.stopReason='TECHNIQUE_STOP';
                }
                seconds=next.rows.find(r=>r.id===row.baseRowId).target.restSeconds;
            }
            next.timer=group?groupRestTimer(next,group,event.at):seconds?{sourceRowId:row.id,startedAt:event.at,deadline:event.at+seconds*1000}:null;
            break;
        }
        case 'skip':
            if(!row||row.status!=='pending')return refuse('INVALID_SKIP');
            if(row.kind==='extension')return refuse('USE_STOP_EXTENSIONS');
            if(!groupAllowsResolve(next,row))return refuse('EXECUTION_GROUP_ORDER_REQUIRED');
            row.status='skipped';row.completedAt=event.at;
            if(group&&next.timer?.executionGroupId===group.id)next.timer=groupRestTimer(next,group,event.at);
            break;
        case 'undo':
            if(!row||row.status==='pending')return refuse('INVALID_UNDO');
            if(effectiveEquipmentSwitches(next.events,row.identity.slotId)?.some(e=>e.review?.preservedRowIds?.includes(row.id)||e.review?.preservedWarmupRowIds?.includes(row.id)))
                return refuse('PRE_SWITCH_ACTUAL_UNDO_REQUIRES_EQUIPMENT_REVIEW');
            if(row.omissionReason==='TIME_LIMIT')return refuse('SHORT_SESSION_OMISSION_REQUIRES_REVIEW');
            if(row.manualRosterOmission)return refuse('LIVE_ROSTER_RESTORE_REQUIRES_WHOLE_SLOT');
            if(next.liveAddedExercises?.some(e=>e.liveSubstitution?.sourceSlotId===row.identity.slotId))
                return refuse('LIVE_SUBSTITUTION_UNDO_REQUIRES_REVIEW');
            if(!row.manualSupplementalSet&&next.rows.some(r=>r.manualSupplementalSet&&r.identity.slotId===row.identity.slotId))return refuse('SUPPLEMENTAL_SET_PROTECTS_BASE');
            if(!groupAllowsUndo(next,row))return refuse('EXECUTION_GROUP_UNDO_REQUIRES_REVERSE_ORDER');
            if(row.kind==='extension')return refuse('EXTENSION_CORRECTION_REQUIRES_REVIEW');
            if(next.rows.some(r=>r.baseRowId===row.id&&(r.status!=='pending'||r.manualAmplifier)))return refuse('RESOLVED_EXTENSION_PROTECTS_BASE');
            if(row.kind==='working'&&next.rows.some(r=>r.kind==='extension'&&r.identity.slotId===row.identity.slotId&&r.baseRowId!==row.id))return refuse('EXTENSION_EXPOSURE_PROTECTS_WORK');
            if(group?.kind==='ordered_sequence'){
                const derived=new Set(next.rows.filter(r=>r.baseRowId===row.id).map(r=>r.id));
                group.rowIds=group.rowIds.filter(id=>!derived.has(id));
            }
            next.rows=next.rows.filter(r=>r.baseRowId!==row.id);
            delete row.extensionResolution;
            row.status='pending';row.actual=null;row.completedAt=null;
            if(next.timer?.sourceRowId===row.id)next.timer=null;
            else if(group&&next.timer?.executionGroupId===group.id)next.timer=groupRestTimer(next,group,event.at);
            break;
        case 'edit_actual':
            if(!row||row.status!=='performed'||!validActualEffort(event.actual)||
                event.actual.unit!==row.issuedTarget.unit)return refuse('INVALID_ACTUAL_EDIT');
            if(!supplementalActualStock(state,row,event.actual))return refuse('SUPPLEMENTAL_ACTUAL_STOCK_REQUIRED');
            if(!unsetLoadActualStock(state,row,event.actual))return refuse('FIRST_EXPOSURE_ACTUAL_STOCK_REQUIRED');
            if(equipmentActualDependency(state,row))return refuse('EQUIPMENT_SWITCH_ACTUAL_DEPENDENCY_REVIEW_REQUIRED');
            if(!row.manualSupplementalSet&&next.rows.some(r=>r.manualSupplementalSet&&r.identity.slotId===row.identity.slotId))return refuse('SUPPLEMENTAL_SET_PROTECTS_BASE');
            if(row.kind==='extension'||next.rows.some(r=>r.kind==='extension'&&r.identity.slotId===row.identity.slotId))return refuse('EXTENSION_CORRECTION_REQUIRES_REVIEW');
            row.actual=structuredClone(event.actual);break;
        case 'record_manual_amplifier_hold':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXPLICIT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
            const held=reviewManualAmplifierHold(state,event.review);
            if(held.status!=='manual_amplifier_hold_ready')return refuse(held.reason);
            break;
        }
        case 'start_manual_amplifier':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXPLICIT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
            const q=event.review,reviewed=reviewManualAmplifier(state,q);
            if(reviewed.status!=='manual_amplifier_ready')return refuse(reviewed.reason);
            const base=next.rows.find(r=>r.id===reviewed.baseRowId);
            if(event.at>base.completedAt+30000)return refuse('MANUAL_AMPLIFIER_REST_WINDOW_EXPIRED');
            base.extensionResolution='EXTENSIONS_READY';
            next.rows.splice(next.rows.indexOf(base)+1,0,...reviewed.rows.map(r=>({...r,manualAmplifier:true})));
            next.timer={sourceRowId:base.id,startedAt:base.completedAt,deadline:base.completedAt+reviewed.rows[0].restBeforeSeconds*1000};
            break;
        }
        case 'add_live_set':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXPLICIT_SUPPLEMENTAL_SET_APPROVAL_REQUIRED');
            const reviewed=replay?validateLiveSetAddition(state,event.review):reviewLiveSetAddition(state,event.review);
            if(reviewed.status!=='live_set_addition_ready')return refuse(reviewed.reason);
            const id=JSON.stringify([reviewed.identity.slotId,'supplemental',event.id]);
            if(next.rows.some(r=>r.id===id))return refuse('SUPPLEMENTAL_SET_ID_CONFLICT');
            next.rows.splice(next.rows.findIndex(r=>r.id===reviewed.baseRowId)+1,0,{
                id,identity:reviewed.identity,kind:'working',position:reviewed.position,issuedTarget:structuredClone(reviewed.target),
                target:reviewed.target,status:'pending',actual:null,completedAt:null,manualSupplementalSet:true,baseSupplementalRowId:reviewed.baseRowId});
            break;
        }
        case 'remove_live_set':{
            if(event.approved!==true||!row||row.manualSupplementalSet!==true||row.status!=='pending')
                return refuse('ONLY_PENDING_SUPPLEMENTAL_SET_CAN_BE_REMOVED');
            next.rows=next.rows.filter(r=>r.id!==row.id);
            break;
        }
        case 'add_live_exercise':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXPLICIT_LIVE_ADDITION_APPROVAL_REQUIRED');
            const addition=reviewLiveExerciseAddition(state,event.review);
            if(addition.status!=='live_exercise_addition_ready')return refuse(addition.reason);
            const e=addition.exercise;
            next.liveAddedExercises=[...(next.liveAddedExercises??[]),e];
            for(const [index,t] of e.targets.entries())next.rows.push({
                id:JSON.stringify([e.identity.slotId,index+1]),identity:structuredClone(e.identity),kind:'working',
                position:index+1,issuedTarget:structuredClone(t),target:structuredClone(t),status:'pending',actual:null,completedAt:null,liveAddition:true});
            break;
        }
        case 'replace_live_exercise':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXACT_LIVE_SUBSTITUTION_APPROVAL_REQUIRED');
            const reviewed=reviewLiveSubstitution(state,event.review);
            if(reviewed.status!=='live_substitution_ready')return refuse(reviewed.reason);
            const e=reviewed.exercise,ids=new Set(reviewed.sourceRowIds),index=next.rows.findLastIndex(r=>ids.has(r.id));
            for(const r of next.rows.filter(r=>ids.has(r.id))){
                r.status='skipped';r.completedAt=event.at;r.manualRosterOmission=event.id;r.liveSubstituted=true;
            }
            next.liveAddedExercises=[...(next.liveAddedExercises??[]),e];
            next.rows.splice(index+1,0,...e.targets.map((t,i)=>({id:JSON.stringify([e.identity.slotId,i+1]),
                identity:structuredClone(e.identity),kind:'working',position:i+1,issuedTarget:structuredClone(t),
                target:structuredClone(t),status:'pending',actual:null,completedAt:null,liveAddition:true})));
            break;
        }
        case 'undo_live_substitution':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXACT_LIVE_SUBSTITUTION_UNDO_APPROVAL_REQUIRED');
            const review=reviewLiveSubstitutionUndo(state,event.review?.sourceSlotId);
            if(review.status!=='live_substitution_undo_review'||JSON.stringify(review)!==JSON.stringify(event.review))
                return refuse(review.reason??'EXACT_LIVE_SUBSTITUTION_UNDO_APPROVAL_REQUIRED');
            next.rows=next.rows.filter(r=>!review.replacementRowIds.includes(r.id));
            next.liveAddedExercises=next.liveAddedExercises.filter(e=>e.identity.slotId!==review.replacementSlotId);
            for(const r of next.rows.filter(r=>review.sourceRowIds.includes(r.id))){
                r.status='pending';r.completedAt=null;delete r.manualRosterOmission;delete r.liveSubstituted;
            }
            break;
        }
        case 'edit_live_roster':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXPLICIT_LIVE_ROSTER_APPROVAL_REQUIRED');
            const review=reviewLiveRosterOmission(state,event.rosterChange);
            if(review.status!=='live_roster_review')return refuse(review.reason);
            for(const r of next.rows.filter(r=>review.rowIds.includes(r.id))){
                if(review.action==='omit'){r.status='skipped';r.completedAt=event.at;r.manualRosterOmission=event.id;}
                else{r.status='pending';r.completedAt=null;delete r.manualRosterOmission;}
            }
            break;
        }
        case 'edit_live_sequence':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXPLICIT_LIVE_SEQUENCE_APPROVAL_REQUIRED');
            const review=reviewLiveSequenceInternal(state,event.sequenceChange,undefined,replay?.pairUndoPredecessor);
            if(review.status!=='live_sequence_review')return refuse(review.reason);
            if(review.orderedRowIds){const byId=new Map(next.rows.map(r=>[r.id,r]));next.rows=review.orderedRowIds.map(id=>byId.get(id));}
            if(review.action==='undo_change')next.executionGroups=review.restoredGroups;
            else if(['remove','undo_selection','unpair_issued'].includes(review.action))next.executionGroups=next.executionGroups.filter(g=>g.id!==review.group.id);
            else if(review.action==='unpair_started'){
                next.executionGroups=next.executionGroups.filter(g=>g.id!==review.group.id);
                if(state.timer?.executionGroupId===review.group.id)next.timer=unpairedRestTimer(next,review.group,state.timer,event.at);
            }
            else{
                const id='live-sequence:'+event.id;
                if(!key(id)||next.executionGroups.some(g=>g.id===id))return refuse('LIVE_SEQUENCE_ID_CONFLICT');
                if(review.action==='convert')next.executionGroups=next.executionGroups.filter(g=>g.id!==review.previousGroup.id);
                next.executionGroups.push({id,kind:review.kind??'ordered_sequence',optionIds:review.optionIds,rowIds:review.rowIds,schedule:review.schedule??null});
            }
            break;
        }
        case 'reorder_live_exercises':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXPLICIT_LIVE_ORDER_APPROVAL_REQUIRED');
            const review=reviewLiveExerciseOrder(state,event.exerciseOrder);
            if(review.status!=='live_exercise_order_review')return refuse(review.reason);
            const map=new Map(next.rows.map(r=>[r.id,r]));
            next.rows=review.rowIds.map(id=>map.get(id));
            break;
        }
        case 'edit_manual_warmup':{
            if(event.approved!==true||event.rowId!==undefined||event.actual!==undefined||event.target!==undefined)
                return refuse('EXPLICIT_MANUAL_WARMUP_APPROVAL_REQUIRED');
            const review=reviewManualWarmupChange(state,event.warmupChange);
            if(review.status!=='manual_warmup_review')return refuse(review.reason);
            if(event.warmupChange.action==='remove')next.rows=next.rows.filter(r=>r.id!==review.rowId);
            else{
                const id=JSON.stringify([review.identity.slotId,'manual-warmup',event.id]);
                if(next.rows.some(r=>r.id===id))return refuse('MANUAL_WARMUP_ID_CONFLICT');
                const target={...review.target,kind:'warmup',owner:'manual'};
                next.rows.splice(next.rows.findIndex(r=>r.id===review.firstRowId),0,
                    {id,identity:review.identity,kind:'warmup',position:null,issuedTarget:structuredClone(target),target,
                        status:'pending',actual:null,completedAt:null,manualWarmup:true});
            }
            break;
        }
        case 'level_remaining':{
            const q=event.review;
            if(event.approved!==true||Object.keys(event).sort().join(',')!=='approved,at,expectedRevision,id,review,type,workoutId')return refuse('EXACT_LEVEL_APPROVAL_REQUIRED');
            const average=q?.status==='average_working_draft_review';
            const fresh=average?reviewAverageWorkingDrafts(state,{slotId:q.slotId,stock:q.stock,expectedRevision:state.revision,drafts:q.inputDrafts}):
                reviewRemainingWorkingLoad(state,{slotId:q?.slotId,load:q?.load,stock:{unit:q?.unit,loads:[loadHundredths(q?.load)]},expectedRevision:state.revision});
            if(fresh.status!==(average?'average_working_draft_review':'remaining_working_load_review')||JSON.stringify(fresh)!==JSON.stringify(q))return refuse(fresh.reason??'LEVEL_REVIEW_CHANGED');
            const injuryProtection=event.id.startsWith('injury-load:');
            if(injuryProtection&&(average||fresh.changes.some(c=>!c.changed||c.target.load<=0||c.target.load>=c.before.load)))
                return refuse('INJURY_LOAD_MUST_REDUCE_EVERY_PENDING_SET');
            for(const change of (average?fresh.weightReview?.changes??[]:fresh.changes).filter(c=>c.changed)){
                const row=next.rows.find(r=>r.id===change.rowId);
                row.target={...row.target,...structuredClone(change.target),owner:'manual',kind:'working'};
                if(injuryProtection)row.injuryLoadProtection=event.id;
            }
            if(average)for(const draft of fresh.drafts){
                const row=next.rows.find(r=>r.id===draft.rowId);
                row.levelDraft={load:draft.load,reps:draft.reps,unit:draft.unit,sourceEventId:event.id};
            }else for(const change of fresh.changes.filter(c=>c.changed)){
                const row=next.rows.find(r=>r.id===change.rowId);
                // A new load-only decision supersedes the previous
                // actual-entry suggestion. Its exact prior value is in the review.
                delete row.levelDraft;
            }
            break;
        }
        case 'undo_level_remaining':{
            // Only injury-specific Undo can cross an approved, replayed
            // clock-only suffix. Ordinary Level Undo remains unchanged.
            let prior=state.events.at(-1);
            if(event.id.startsWith('injury-load:')&&event.sourceEventId?.startsWith('injury-load:')){
                const i=state.events.findIndex(e=>e.id===event.sourceEventId);
                const suffix=state.events.slice(i+1);
                if(i>=0&&suffix.every(e=>e.type==='recover_clock'&&e.approved===true))prior=state.events[i];
            }
            if(event.approved!==true||Object.keys(event).sort().join(',')!=='approved,at,expectedRevision,id,sourceEventId,type,workoutId'||prior?.type!=='level_remaining'||prior.id!==event.sourceEventId)return refuse('LEVEL_UNDO_REQUIRES_LATEST_CHANGE');
            const average=prior.review.status==='average_working_draft_review';
            if(average)for(const draft of prior.review.drafts){
                const row=next.rows.find(r=>r.id===draft.rowId);
                if(row?.status!=='pending'||JSON.stringify(row.levelDraft)!==JSON.stringify({load:draft.load,reps:draft.reps,unit:draft.unit,sourceEventId:prior.id}))return refuse('LEVEL_UNDO_DRAFT_CHANGED');
                const previous=prior.review.previousDrafts.find(d=>d.rowId===draft.rowId)?.draft;
                if(previous)row.levelDraft=structuredClone(previous);else delete row.levelDraft;
            }
            for(const change of (average?prior.review.weightReview?.changes??[]:prior.review.changes).filter(c=>c.changed)){
                const row=next.rows.find(r=>r.id===change.rowId);
                const expected={...change.before,...change.target,owner:'manual',kind:'working'};
                if(row?.status!=='pending'||JSON.stringify(row.target)!==JSON.stringify(expected))return refuse('LEVEL_UNDO_TARGET_CHANGED');
                if(prior.id.startsWith('injury-load:')){
                    if(row.injuryLoadProtection!==prior.id)return refuse('INJURY_LOAD_UNDO_PROTECTION_CHANGED');
                    delete row.injuryLoadProtection;
                }
                row.target=structuredClone(change.before);
                if(!average){
                    if(row.levelDraft)return refuse('LEVEL_UNDO_DRAFT_CHANGED');
                    if(change.previousDraft)row.levelDraft=structuredClone(change.previousDraft);
                }
            }
            break;
        }
        case 'edit_pending':
            if(row&&state.issuance.exercises.some(e=>e.firstExposureLoad&&e.identity.slotId===row.identity.slotId))return refuse('FIRST_EXPOSURE_LOG_ACTUAL_LOAD');
            if(!row||row.manualWarmup===true||row.kind==='extension'||row.status!=='pending'||!validActual(event.target)||
                event.target.unit!==row.issuedTarget.unit||!int(event.target.restSeconds,0,900))
                return refuse('INVALID_PENDING_EDIT');
            if(state.liveAddedExercises?.some(e=>e.identity.slotId===row.identity.slotId&&e.logicalReplacementStock)&&
                !unsetLoadActualStock(state,row,event.target))return refuse('LOGICAL_REPLACEMENT_STOCK_REQUIRED');
            if(group?.kind==='superset'&&event.target.restSeconds!==row.issuedTarget.restSeconds)
                return refuse('SUPERSET_REST_CHANGE_REQUIRES_REVIEW');
            row.target={...row.target,...structuredClone(event.target),owner:'manual',kind:row.kind};
            delete row.acceptedLiveAdvice;break;
        case 'accept_live_advice':{
            if(!row||row.status!=='pending')return refuse('INVALID_ADVICE_TARGET');
            const reviewed=reviewLiveAdjustment(state,row.identity.slotId);
            const advice=reviewed.advice;
            if(!advice||advice.rowId!==row.id||event.adviceId!==advice.id)
                return refuse('LIVE_ADVICE_STALE_OR_UNAVAILABLE');
            row.target={...row.target,...advice.to,owner:'manual'};
            row.acceptedLiveAdvice=structuredClone(advice);
            break;
        }
        case 'undo_rest_advice':
        case 'undo_live_advice':{
            const restUndo=event.type==='undo_rest_advice',prior=state.events.at(-1);
            if(event.approved!==true||Object.keys(event).sort().join(',')!=='approved,at,expectedRevision,id,sourceEventId,type,workoutId'||
                prior?.type!==(restUndo?'accept_rest_advice':'accept_live_advice')||prior.id!==event.sourceEventId)
                return refuse('TUNING_UNDO_REQUIRES_LATEST_CHANGE');
            let previous=replay?.pairUndoPredecessor;
            if(!previous){
                let recovered=issueWorkoutWithPolicy(state.issuance,true),maximum=0,predecessor;
                for(const entry of state.events.slice(0,-1)){
                    if(recovered.status!=='session_ready')return refuse('TUNING_UNDO_REPLAY_REQUIRED');
                    const before=recovered.state;
                    recovered=reduceWorkoutInternal(before,entry,{retainedMaximum:maximum,pairUndoPredecessor:predecessor});
                    if(recovered.status!=='session_ready'||recovered.reason==='ALREADY_APPLIED')return refuse('TUNING_UNDO_REPLAY_REQUIRED');
                    maximum=advanceRestMaximum(before,recovered.state,entry,maximum);predecessor=before;
                }
                if(recovered.status!=='session_ready')return refuse('TUNING_UNDO_REPLAY_REQUIRED');
                previous=recovered.state;
            }
            const original=previous.rows.find(r=>r.id===prior.rowId),current=state.rows.find(r=>r.id===prior.rowId);
            if(previous.revision!==state.revision-1||original?.status!=='pending'||current?.status!=='pending'||
                (restUndo?current.acceptedRestAdvice?.id:current.acceptedLiveAdvice?.id)!==prior.adviceId)return refuse('TUNING_UNDO_SCOPE_CHANGED');
            if(restUndo&&(!previous.timer||!state.timer||previous.timer.sourceRowId!==state.timer.sourceRowId||
                previous.timer.startedAt!==state.timer.startedAt||previous.timer.control||state.timer.control||state.timer.executionGroupId!==undefined))
                return refuse('TUNING_UNDO_SCOPE_CHANGED');
            const reproduced=reduceWorkoutInternal(previous,prior);
            if(reproduced.status!=='session_ready'||JSON.stringify(reproduced.state)!==JSON.stringify(state))
                return refuse('TUNING_UNDO_SCOPE_CHANGED');
            next.rows=structuredClone(previous.rows);
            // Restore the original deadline, not the old remaining duration.
            // Measured elapsed time still counts; an expired original timer stays expired.
            if(restUndo)next.timer=structuredClone(previous.timer);
            break;
        }
        case 'stop_extensions':{
            if(!row||row.kind!=='extension'||row.status!=='pending')return refuse('INVALID_EXTENSION_STOP');
            const pending=next.rows.filter(r=>r.baseRowId===row.baseRowId&&r.status==='pending');
            if(pending[0]?.id!==row.id||!groupAllowsResolve(next,row))return refuse('INVALID_EXTENSION_STOP_ORDER');
            for(const tail of pending){tail.status='skipped';tail.completedAt=event.at;tail.stopReason='ATHLETE_STOP';}
            const base=next.rows.find(r=>r.id===row.baseRowId);
            const source=next.rows.filter(r=>r.baseRowId===row.baseRowId&&r.status==='performed').at(-1)??base;
            if(group?.kind==='ordered_sequence')next.timer=groupRestTimer(next,group,event.at);
            else if(!next.timer||next.timer.sourceRowId===source.id){
                const recoveryAt=next.events.findLast(e=>e.type==='recover_clock')?.at??0;
                const reference=Math.max(source.completedAt,recoveryAt);
                next.timer=base.target.restSeconds?{sourceRowId:source.id,startedAt:reference,
                    deadline:reference+base.target.restSeconds*1000}:null;
            }
            break;
        }
        case 'accept_rest_advice': {
            if(!row||row.status!=='pending')return refuse('INVALID_REST_ADVICE_TARGET');
            const reviewed=reviewAdaptiveRest(state,row.identity.slotId,event.at);
            const advice=reviewed.advice;
            if(!advice||advice.rowId!==row.id||event.adviceId!==advice.id)
                return refuse('REST_ADVICE_STALE_OR_UNAVAILABLE');
            next.timer={...next.timer,deadline:advice.deadline};
            // The review is recorded as a timer decision, not a change
            // to prescribed or actual rest, load, RIR or repetitions.
            row.acceptedRestAdvice=structuredClone(advice);
            break;
        }
        case 'control_rest': {
            const t=next.timer;
            if(!t||event.expectedTimerIdentity!==timerIdentity(state))return refuse('STALE_REST_TIMER');
            if(t.executionGroupId!==undefined||next.rows.some(r=>r.kind==='extension'&&r.status==='pending'))
                return refuse('STRUCTURED_REST_CHANGE_REQUIRES_REVIEW');
            if(!['pause','resume','restart'].includes(event.control))return refuse('INVALID_REST_CONTROL');
            const maximum=t.control?.maximumMs??replay?.retainedMaximum??retainedRestMaximum(state);
            if(!int(maximum,1,900000))return refuse('REST_MAXIMUM_UNRESOLVED');
            const remaining=restRemainingMs(t,event.at),paused=t.control?.pausedRemainingMs>0;
            if(event.control==='pause'&&(paused||remaining<=0)||event.control==='resume'&&!paused)
                return refuse('REST_CONTROL_STATE_CHANGED');
            const ms=event.control==='restart'?maximum:remaining;
            if(!int(ms,1,maximum))return refuse('REST_CONTROL_RANGE');
            const hold=event.control==='pause'||event.control==='restart'&&paused;
            next.timer={...t,deadline:event.at+ms,control:{maximumMs:maximum,
                pausedRemainingMs:hold?ms:null,revision:state.revision+1}};
            break;
        }
        case 'adjust_rest': {
            // Explicit adjustment to the active countdown only. Bind to the
            // exact source and deadline so an old screen or delayed tap
            // cannot alter a newer set's timer, including undo/re-complete.
            const t=next.timer;
            if(!t||event.sourceRowId!==t.sourceRowId||event.startedAt!==t.startedAt||
                event.expectedDeadline!==t.deadline||
                (t.control&&event.expectedTimerIdentity!==timerIdentity(state)))return refuse('STALE_REST_TIMER');
            if(t.executionGroupId!==undefined||
                next.rows.some(r=>r.kind==='extension'&&r.status==='pending'))
                return refuse('STRUCTURED_REST_CHANGE_REQUIRES_REVIEW');
            if(!int(event.remainingSeconds,0,900))return refuse('INVALID_REST_ADJUSTMENT');
            // A zero adjustment explicitly dismisses the timer. Expired
            // timers may be restarted by a deliberate, revision-bound tap.
            const ms=event.remainingSeconds*1000;
            next.timer=ms?{...t,deadline:event.at+ms,...(t.control?{control:{
                maximumMs:Math.max(t.control.maximumMs,ms),pausedRemainingMs:t.control.pausedRemainingMs===null?null:ms,
                revision:state.revision+1}}:{})}:null;
            break;
        }
        case 'dismiss_rest':
            if(!next.timer||event.sourceRowId!==next.timer.sourceRowId||
                (next.issuance.restTimerPolicy==='exact-source-v2'&&
                    (event.startedAt!==next.timer.startedAt||event.expectedDeadline!==next.timer.deadline))||
                (event.startedAt!==undefined&&event.startedAt!==next.timer.startedAt)||
                (event.expectedDeadline!==undefined&&event.expectedDeadline!==next.timer.deadline)||
                (next.timer.control&&event.expectedTimerIdentity!==timerIdentity(state)))
                return refuse('STALE_REST_SOURCE');
            next.timer=null;break;
        case 'finish':
            if(next.rows.some(r=>r.status==='pending'))return refuse('PENDING_ROWS_REQUIRE_RESOLUTION');
            if(!next.rows.some(r=>r.kind==='working'&&r.status==='performed'))return refuse('NO_COMPLETED_WORK');
            next.status='finished';next.finishedAt=event.at;next.timer=null;break;
        default:return refuse('UNKNOWN_SESSION_EVENT');
    }
    if(row&&['complete','undo','edit_actual','skip'].includes(event.type))refreshFirstStrengthBackoffs(next,row.identity.slotId);
    if(!['level_remaining','undo_level_remaining','undo_live_advice','undo_rest_advice'].includes(event.type))for(const row of next.rows.filter(r=>r.levelDraft)){
        const previous=state.rows.find(r=>r.id===row.id);
        if(row.status!=='pending'||!previous||identityKey(row.identity)!==identityKey(previous.identity)||
            JSON.stringify(row.target)!==JSON.stringify(previous.target))delete row.levelDraft;
    }
    next.revision++;next.lastEventAt=event.at;next.events.push(structuredClone(event));
    return ok(next,'EVENT_APPLIED');
}

// This is the only receipt publication boundary. Actual work never comes
// from a pending suggestion or a warm-up. Skips keep exact working positions.
export function workoutReceipts(state){
    if(!state||state.status!=='finished'||!int(state.finishedAt,1,Number.MAX_SAFE_INTEGER))
        return refuse('FINISHED_WORKOUT_REQUIRED');
    const grouped=new Map(),slots=new Map();
    const partialSources=new Set(state.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&!r.liveSubstituted&&
        state.rows.some(s=>s.identity.slotId===r.identity.slotId&&s.liveSubstituted)).map(r=>r.identity.slotId));
    for(const r of state.rows)if(!state.abandonedPercentageDiscovery&&r.identity.slotId!==state.partialPercentageCompletion?.slotId&&r.kind==='working'&&!r.manualSupplementalSet&&(!r.liveSubstituted||partialSources.has(r.identity.slotId))){
        const slot=slots.get(r.identity.slotId)??[];slot.push(r);slots.set(r.identity.slotId,slot);
        const id=identityKey(r.identity),group=grouped.get(id)??[];
        group.push(r);grouped.set(id,group);
    }
    const mixedSlots=new Set();
    for(const [slot,rows] of slots){
        const partition=partitionEquipmentRows(rows);
        if(partition.status!=='equipment_partitions_ready')return refuse(partition.reason);
        if(partition.mixed)mixedSlots.add(slot);
    }
    const receipts=[];
    for(const group of grouped.values()){
        const slotId=group[0].identity.slotId,mixed=mixedSlots.has(slotId),all=slots.get(slotId);
        const context=state.issuance.exercises.find(e=>e.identity.slotId===group[0].identity.slotId)?.progressionContext;
        const manualEffort=state.issuance.exercises.find(e=>e.identity.slotId===group[0].identity.slotId)?.manualEffort;
        const legacyAdvancedIssuance=state.issuance.exercises.find(e=>e.identity.slotId===group[0].identity.slotId)?.legacyAdvancedIssuance;
        const scheme=state.issuance.exercises.find(e=>e.identity.slotId===group[0].identity.slotId)?.strengthScheme;
        const percentage=workoutExerciseBySlot(state,group[0].identity.slotId);
        const temporaryLoad=state.issuance.exercises.find(e=>e.identity.slotId===group[0].identity.slotId)?.temporaryLoad;
        const interruptionReturn=state.issuance.exercises.find(e=>e.identity.slotId===group[0].identity.slotId)?.interruptionReturn;
        receipts.push({identity:structuredClone(group[0].identity),unit:group[0].issuedTarget.unit,
            receiptId:mixed?scopedEquipmentReceiptId(state.workoutId,group[0].identity):JSON.stringify([state.workoutId,group[0].identity.slotId]),
            ...(mixed?{mixedEquipment:true}:{}),...(group[0].liveAddition===true?{liveAddition:true}:{}),
            ...(workoutExerciseBySlot(state,slotId)?.liveSubstitution?{liveSubstitution:structuredClone(workoutExerciseBySlot(state,slotId).liveSubstitution)}:{}),
            workoutId:state.workoutId,planRevision:state.planRevision,sessionRevision:state.revision,
            ...(state.issuance.planId?{planId:state.issuance.planId,weekId:state.issuance.weekId,
                dayId:state.issuance.dayId}:{}),
            ...(context?{progressionContext:structuredClone(context)}:{}),
            ...(percentage?.firstExposureLoad?.policyVersion==='first-exposure-load-v2'?{firstExposureLoad:'first-exposure-load-v2'}:{}),
            ...(percentage?.firstExposureLoad?.policyVersion==='first-strength-discovery-v1'?{firstExposureLoad:'first-strength-discovery-v1'}:{}),
            ...(percentage?.firstExposureLoad?.policyVersion==='unconfigured-manual-load-v1'?{manualLoadContext:'unconfigured-manual-load-v1'}:{}),
            ...(percentage?.firstExposureLoad?.policyVersion==='unconfigured-bodyweight-v1'?{manualLoadContext:'unconfigured-bodyweight-v1'}:{}),
            ...(state.issuance.sessionSubstitution?.slotId===slotId?{sessionSubstitution:{policyVersion:'session-substitution-v1',sourceExerciseId:state.issuance.sessionSubstitution.sourceExerciseId,replacementExerciseId:state.issuance.sessionSubstitution.replacementExerciseId}}:{}),
            ...(state.issuance.freestyle?.progression?.decisions.some(d=>d.slotId===slotId)?{
                freestyleProgression:structuredClone(state.issuance.freestyle.progression)}:{}),
            ...(manualEffort?{manualEffort:structuredClone(manualEffort)}:{}),
            ...(legacyAdvancedIssuance?{legacyAdvancedIssuance:structuredClone(legacyAdvancedIssuance)}:{}),
            ...(scheme?{strengthScheme:structuredClone(scheme)}:{}),
            ...(percentage?.legacyPercentage?{legacyPercentage:structuredClone(percentage.legacyPercentage)}:{}),
            ...(percentage?.percentageProtocol?{percentageProtocol:structuredClone(percentage.percentageProtocol),
                percentageBasis:structuredClone(percentage.percentageBasis),...(percentage.logicalPercentageStock?{logicalPercentageStock:true}:{})}:{}),
            verified:true,completed:true,completedAt:state.finishedAt,plannedWorkingSets:mixed?all.length:group.length,
            ...(state.issuance.temporarySession?{temporarySession:true}:{}),
            ...(temporaryLoad?{temporaryLoad:structuredClone(temporaryLoad)}:{}),
            ...(interruptionReturn?{interruptionReturn:structuredClone(interruptionReturn)}:{}),
            ...(percentage?.injuryReturn?{injuryReturn:structuredClone(percentage.injuryReturn)}:{}),
            ...(state.issuance.shortSession?.omittedSets>0?{timeLimitedSession:true}:{}),
            ...(group.some(r=>r.omissionReason==='TIME_LIMIT')?{shortened:true}:{}),
            ...(partialSources.has(slotId)?{partialLiveSubstitution:true}:{}),
            sets:group.map(r=>r.status==='performed'?{position:r.position,status:'performed',
                load:r.actual.load,reps:r.actual.reps,rir:r.actual.rir,
                ...(percentage?.percentageProtocol?{issuedLoad:r.issuedTarget.load,issuedReps:r.issuedTarget.reps,
                    issuedRir:r.issuedTarget.rir,issuedPermille:r.issuedTarget.permille,
                    ...(r.target.owner==='manual'||r.actual.load!==r.issuedTarget.load?{percentageEdited:true}:{}),
                    ...(r.actual.nonComparable===true?{percentageAdverse:true}:{})}:{}),
                ...(scheme?{strengthSetKind:r.issuedTarget.strengthSetKind,issuedReps:r.issuedTarget.reps,issuedRir:r.issuedTarget.rir}:{}),
                ...(manualEffort?{issuedRir:r.issuedTarget.rir}:{}),
                ...(percentage?.legacyPercentage?{issuedLoad:r.issuedTarget.load,issuedReps:r.issuedTarget.reps,
                    issuedRir:r.issuedTarget.rir,issuedAmrap:r.issuedTarget.amrap}:{}),
                ...(r.issuedTarget.repBridge&&r.target.owner==='prescription'?{issuedBridge:structuredClone(r.issuedTarget.repBridge)}:{}),
                ...Object.fromEntries(['pain','interrupted','nonComparable','techniqueBreakdown'].filter(k=>r.actual[k]===true).map(k=>[k,true])),
                ...(r.injuryLoadProtection||percentage?.injuryReturn&&r.actual.load!==r.issuedTarget.load||r.actual.nonComparable===true||workoutExerciseBySlot(state,slotId)?.logicalReplacementStock===true||percentage?.logicalPercentageStock===true||percentage?.firstExposureLoad?.policyVersion==='unconfigured-manual-load-v1'?{recordIneligible:true}:{}),
                ...(r.injuryLoadProtection||percentage?.injuryReturn&&r.actual.load!==r.issuedTarget.load||percentage?.legacyPercentage||manualEffort||r.target.owner==='manual'||r.issuedTarget.amrap===true||r.issuedTarget.percentage===true||r.issuedTarget.failure===true?{nonComparable:true}:{})}:{position:r.position,status:'skipped',
                    ...(r.liveSubstituted?{omissionReason:'LIVE_SUBSTITUTION',issuedLoad:r.issuedTarget.load,
                        issuedReps:r.issuedTarget.reps}:r.omissionReason?{omissionReason:r.omissionReason,issuedLoad:r.issuedTarget.load,
                        issuedReps:r.issuedTarget.reps}:{})})});
        const extra=state.rows.filter(r=>r.manualSupplementalSet&&r.identity.slotId===slotId);
        if(extra.length){
            if(mixed||extra.length!==1||!fields.every(k=>extra[0].identity[k]===group[0].identity[k]))return refuse('SUPPLEMENTAL_RECEIPT_SCOPE_MISMATCH');
            const e=extra[0];
            receipts.at(-1).supplementalSets=[{rowId:e.id,baseRowId:e.baseSupplementalRowId,position:e.position,status:e.status,
                target:structuredClone(e.issuedTarget),actual:structuredClone(e.actual),completedAt:e.completedAt}];
        }
        if(mixed){
            const receipt=receipts.at(-1),owned=new Set(group.map(r=>r.position));
            receipt.sets=[...receipt.sets,...all.filter(r=>!owned.has(r.position)).map(r=>({position:r.position,status:'skipped',omissionReason:'OTHER_EQUIPMENT'}))]
                .sort((a,b)=>a.position-b.position);
        }
    }
    for(const slotId of mixedSlots)if(!validEquipmentReceiptPartition(receipts.filter(r=>r.identity.slotId===slotId)))
        return refuse('INVALID_MIXED_EQUIPMENT_RECEIPT_PARTITION');
    const extensionReceipts=state.rows.filter(r=>r.kind==='extension').map(r=>({
        workoutId:state.workoutId,slotId:r.identity.slotId,identity:structuredClone(r.identity),
        stage:r.stage,techniqueType:r.techniqueType,baseReceiptId:r.baseReceiptId,
        ...(r.manualAmplifier?{manualAmplifier:true}:{}),
        baseRowId:r.baseRowId,status:r.status,actual:structuredClone(r.actual),
        target:structuredClone(r.issuedTarget),completedAt:r.completedAt,
        ...(r.stopReason?{stopReason:r.stopReason}:{})
    }));
    const warmupReceipts=state.rows.filter(r=>r.kind==='warmup'&&(!state.abandonedPercentageDiscovery||r.status==='performed')&&
        (!state.partialPercentageCompletion||r.identity.slotId!==state.partialPercentageCompletion.slotId||r.status==='performed')).map(r=>({
        workoutId:state.workoutId,rowId:r.id,identity:structuredClone(r.identity),
        status:r.status,target:structuredClone(r.issuedTarget),actual:structuredClone(r.actual),
        completedAt:r.completedAt,...(r.omissionReason?{omissionReason:r.omissionReason}:{})
    }));
    return {status:'receipts_ready',receipts,extensionReceipts,warmupReceipts};
}

// Rebuild from issuance and ordered events, rather than trusting saved
// timer/actual/target summaries. Persisted snapshots are never authority.
// Finished workouts are read again by every history, record and strength view.
// The replay of the same bytes always gives the same answer, so an exact match
// already replayed here is returned as a fresh copy. Active workouts, and any
// snapshot whose replay differs from it, are replayed every time.
const replayed=new Map(),REPLAYED_LIMIT=600,exact=new WeakMap();
export function restoreWorkout(snapshot){
    // The workout under way, as the store saved it: frozen, so once its replay
    // gave exactly itself it always will. Anything else is replayed every time.
    if(snapshot?.status!=='finished'){
        const known=isSharedEntry(snapshot)?exact.get(snapshot):undefined;
        if(known)return ok(snapshot,known);
        const result=replayWorkout(snapshot);
        if(isSharedEntry(snapshot)&&result.status==='session_ready'&&JSON.stringify(result.state)===entryText(snapshot))exact.set(snapshot,result.reason);
        return result;
    }
    const bytes=entryText(snapshot),known=replayed.get(bytes);
    // A saved workout is frozen (history-sharing.mjs): its replay is itself.
    if(known)return ok(isSharedEntry(snapshot)?snapshot:JSON.parse(bytes),known);
    const result=replayWorkout(snapshot);
    if(result.status==='session_ready'&&JSON.stringify(result.state)===bytes){
        if(replayed.size>=REPLAYED_LIMIT)replayed.delete(replayed.keys().next().value);
        replayed.set(bytes,result.reason);
    }
    return result;
}
function replayWorkout(snapshot){
    const original=restoreWorkoutWithLegacyAmplifierPolicy(snapshot);
    // The short-lived experimental strict implementation omitted its
    // policy marker. Only consider it when exact prefilled evidence exists
    // and the original reconstruction cannot reproduce the saved state.
    if(snapshot?.issuance?.effortEvidencePolicy!==undefined||
        !snapshot?.events?.some?.(e=>e.actual?.rirSource==='prefilled')||
        original.status==='session_ready'&&JSON.stringify(original.state)===JSON.stringify(snapshot))return original;
    const modern=restoreWorkoutWithLegacyAmplifierPolicy({...snapshot,
        issuance:{...snapshot.issuance,effortEvidencePolicy:'reported-effort-v1'}});
    if(modern.status!=='session_ready')return original;
    const historical=structuredClone(modern.state);delete historical.issuance.effortEvidencePolicy;
    if(JSON.stringify(historical)!==JSON.stringify(snapshot))return original;
    // Finished history retains its exact serialized identity. Active
    // workouts return an explicitly versioned reconstruction; the owner
    // must reconcile that marker before issuing another durable command.
    return snapshot.status==='finished'?ok(historical,'REPLAYED_TRANSITIONAL_EFFORT'):
        ok(modern.state,'TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED');
}
function restoreWorkoutWithLegacyAmplifierPolicy(snapshot){
    if(!snapshot||!Array.isArray(snapshot.events)||snapshot.events.length>5000)
        return refuse('INVALID_RESTORED_SESSION');
    function replay(issuance){
        let result=issueWorkoutWithPolicy(issuance,true);
        if(result.status!=='session_ready')return result;
        let maximum=0,predecessor;
        for(const event of snapshot.events){
            const before=result.state;
            result=reduceWorkoutInternal(before,event,{retainedMaximum:maximum,pairUndoPredecessor:predecessor});
            if(result.status!=='session_ready'||result.reason==='ALREADY_APPLIED')
                return refuse('RESTORED_EVENT_REPLAY_FAILED');
            maximum=advanceRestMaximum(before,result.state,event,maximum);predecessor=before;
        }
        if(result.state.workoutId!==snapshot.workoutId||result.state.revision!==snapshot.revision)
            return refuse('RESTORED_REVISION_MISMATCH');
        return ok(result.state,'REPLAYED');
    }
    const original=replay(snapshot.issuance);
    if(snapshot.issuance?.amplifierTriggerPolicy!==undefined||
        !snapshot.issuance?.exercises?.some(e=>e.technique))return original;
    // Some experimental snapshots used the stricter rule before it
    // received a version marker. Only recover that interpretation when
    // the old event sequence fails and the strict replay succeeds.
    const strict=replay({...snapshot.issuance,amplifierTriggerPolicy:'all-working-sets-v2'});
    if(original.status!=='session_ready')return strict.status==='session_ready'?strict:original;
    if(strict.status!=='session_ready')return original;
    // Two valid active replays can disagree about pending extension rows
    // and their rest timer. Never select the more permissive result by
    // default. The saved execution projection can disambiguate only if
    // it exactly matches one of the independently replayed states.
    const projection=s=>({rows:s.rows,timer:s.timer,status:s.status,finishedAt:s.finishedAt});
    const old=JSON.stringify(projection(original.state)),modern=JSON.stringify(projection(strict.state));
    if(old===modern){
        // With identical historical effects, use the stricter version
        // for future events of an active workout. Finished snapshots
        // preserve their original issuance identity.
        return original.state.status==='active'?strict:original;
    }
    const saved=JSON.stringify(projection(snapshot));
    if(saved===modern)return strict;
    if(saved===old)return original;
    return refuse('AMBIGUOUS_AMPLIFIER_TRIGGER_REPLAY');
}
