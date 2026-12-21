// Automatic upgrade: an original-engine strength program whose saved strength
// rows sit below the new catalog's preferred rep window (deadlift saved 2–4,
// catalog 4–6) carries over with a reviewed range exception instead of stopping
// the upgrade with LEGACY_CONTEXT_NOT_REPRESENTABLE. A saved range above the
// catalog window still stops it, and the refusal names the lift, week and both
// ranges instead of the bare code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNextProgramForShell,EXERCISES,STORE_VERSION} from '../modules/engine-api.js';
import {config,ids} from '../verification/m265-generation-fixture.mjs';
import {reviewInitialLegacyTransfer,reviewInitialTransferProgramming} from './legacy-app-source.mjs';
import {reviewInitialTransferContinuity,reviewInitialTransferAssembly} from './legacy-library-stage.mjs';
import {reviewInitialTransferSettings} from './legacy-settings.mjs';
import {reviewInitialContinuousSource} from './legacy-continuous-transfer.mjs';
import {runAutomaticTransfer,describeAutomaticRefusal} from './automatic-engine-upgrade.mjs';

const gym=id=>({id,name:id,equipment:[...config.equipment,'inclinebench'],limitUnit:'lb',limits:{},inventory:{dumbbell:[5,10,15,20,25,30,35,40,45,50,60,70,80,90,100]},
    barWeights:{unit:'lb',barbell:45,smith:25},platePairs:{lb:{'2.5':2,'5':2,'10':2,'25':2,'45':4}},machineVariants:{}});
const ownership={require(){},writable:()=>true};
function strengthProgram(mutate,shape={split:'ppl',days:6,goal:'strength',session:'s60'},blobPatch={}){
    const p=generateNextProgramForShell({config:{...config,name:'Power',...shape,experience:'intermediate',
        progression:'auto',equipment:[...config.equipment,'inclinebench']},legacyExercises:EXERCISES,seed:1,makeId:ids('power')}).program;
    mutate?.(p);
    const blob={v:STORE_VERSION,savedAt:1000,saved:[p],cycles:[],history:[],custom:[],drafts:{},pinnedId:p.id,unit:'lb',
        warmupCard:false,gyms:[gym('home')],activeGymId:'home',...blobPatch};
    const data=new Map([['wpb:v1',JSON.stringify(blob)]]);
    return {program:p,storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(k.startsWith('wpb:'))throw Error('original source is read-only');data.set(k,v);},
        removeItem:k=>data.delete(k)}};
}
function transferFor(storage,saved){
    const run=(fn,request={})=>fn(storage,{...request,ownership,baseCatalog:EXERCISES});
    return {status:'exclusive_transfer_review_ready',
        readInventory:()=>run(reviewInitialLegacyTransfer),
        readContinuousSource:q=>run(reviewInitialContinuousSource,q),
        readProgramming:q=>run(reviewInitialTransferProgramming,q),
        readContinuity:q=>run(reviewInitialTransferContinuity,q),
        readSettings:q=>run(reviewInitialTransferSettings,q),
        reviewAssembly:async q=>{const r=await run(reviewInitialTransferAssembly,q);
            return r.status==='initial_transfer_assembly_review'?{...r,activationSummary:{selectedPlanId:r.proposal.selectedPlanId}}:r;},
        saveAssembly:async x=>{saved.push(x);return {status:'initial_transfer_activated',mayActivate:false,reloadRequired:true};},
        close:async()=>{}};
}
const carry=s=>({kind:s.kind,sourceId:s.id,disposition:'migrate_suffix',currentWeekMode:s.nextWorkout?.currentWeekMode??'include_unstarted',
    engineRirResolution:'upper',includeWarmups:true,manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',
    techniqueMigrationMode:'engine_managed',advancedProgressionMode:'reviewed_preservation',repRangeMigrationMode:'reviewed_preservation'});

test('strength rows saved below the catalog window carry over as reviewed range exceptions',async()=>{
    const {storage}=strengthProgram();
    const inventory=await reviewInitialLegacyTransfer(storage,{ownership});
    const programming=await reviewInitialTransferProgramming(storage,{ownership,baseCatalog:EXERCISES,
        inventoryFingerprint:inventory.inventoryFingerprint,choices:inventory.sources.map(carry)});
    const src=programming.sources[0];
    assert.equal(src.status,'suffix_reviewed',JSON.stringify(src));
    const kept=src.representationDetails.filter(c=>c.field==='legacyRepRangeException');
    assert.ok(kept.length>0,'fixture armed: the program has strength rows below the catalog window');
    // At least one is more than one rep below, which the previous bounded rule refused.
    assert.ok(kept.some(c=>c.after.savedRange[0]<c.after.catalogRange[0]-1),JSON.stringify(kept));
    for(const c of kept){
        assert.equal(c.after.issuanceBlocked,true);assert.equal(c.after.mayAuthorizeLoad,false);
        assert.ok(c.after.savedRange[0]<c.after.catalogRange[0]&&c.after.savedRange[1]<=c.after.catalogRange[1]);
    }
});

test('the automatic upgrade completes for that program',async()=>{
    const {storage}=strengthProgram(),saved=[];
    const result=await runAutomaticTransfer(transferFor(storage,saved),{today:'2026-12-21',timeZone:'America/New_York',operationId:'range-op'});
    assert.equal(result.status,'automatic_upgrade_activated',JSON.stringify(result));
    assert.equal(saved.length,1);
});

test('a saved range above the catalog window still stops, and says which lift and ranges',async()=>{
    let slot;
    const {storage}=strengthProgram(p=>{
        slot=Object.keys(p.nextWeekPrescriptions).find(k=>p.nextWeekPrescriptions[k]['1'].role.startsWith('hypertrophy'));
        for(const w of Object.values(p.nextWeekPrescriptions[slot]))w.reps='40-50';
    });
    const result=await runAutomaticTransfer(transferFor(storage,[]),{today:'2026-12-21',timeZone:'America/New_York',operationId:'range-op-2'});
    assert.equal(result.status,'automatic_upgrade_refused');
    assert.equal(result.reason,'SOURCE_PROGRAMMING_UNRESOLVED');
    const row=result.detail[0].row;
    assert.equal(row.cause,'reps_above_catalog');
    assert.deepEqual(row.savedReps,[40,50]);
    const [line]=describeAutomaticRefusal(result);
    assert.match(line,/^Power: .+ in week \d+ is saved as 40–50 reps; the new engine's range for it is \d+–\d+$/,line);
});

// Reported on Build 1118: "inc-bb-bench in week 5 is saved as 5-9 reps; the new
// engine's range for it is 6-10" on three plans. Outside the strength exception
// (here a hypertrophy role in a mixed block), the overlap with the catalog
// window carries over and is listed; a range with no overlap still refuses.
function inclineProgram(reps,cell={}){
    return strengthProgram(p=>{
        const day=p.days.find(d=>d.exercises.includes('cable-fly'))??p.days[0];
        const i=day.exercises.indexOf('cable-fly'),slot=day.id+':'+i;
        day.exercises[i]='inc-bb-bench';
        p.overrides[slot]={...p.overrides[slot],legacyExerciseId:'inc-bb-bench',nextExerciseId:'inc-bb-bench'};
        for(const w of Object.values(p.nextWeekPrescriptions[slot]))Object.assign(w,{reps},cell);
    },{split:'ulppl',days:5,goal:'both',session:'s90'});
}
test('a saved range overlapping the catalog window carries over as the overlap',async()=>{
    const {storage}=inclineProgram('5-9'),saved=[];
    const result=await runAutomaticTransfer(transferFor(storage,saved),{today:'2026-12-21',timeZone:'America/New_York',operationId:'fit-op'});
    assert.equal(result.status,'automatic_upgrade_activated',JSON.stringify(result));
    const plan=saved[0].review.proposal;
    assert.ok(plan,'assembly reviewed');
});
test('a saved range with no overlap still stops and names the row',async()=>{
    const {storage}=inclineProgram('1-3');
    const result=await runAutomaticTransfer(transferFor(storage,[]),{today:'2026-12-21',timeZone:'America/New_York',operationId:'fit-op-2'});
    assert.equal(result.status,'automatic_upgrade_refused');
    assert.match(describeAutomaticRefusal(result)[0],/^Power: Incline Barbell Press in week \d+ is saved as 1–3 reps; the new engine's range for it is 6–10$/);
});
// Reported on Build 1119 for the same three plans: the incline row also carries
// a saved per-set effort profile (progressive RIR). The profile is compiled from
// the RIR range, sets and role, never the reps, so the row carries the overlap
// and keeps its profile.
test('an effort-profile row saved outside the catalog window carries the overlap and its profile',async()=>{
    const {storage}=inclineProgram('5-9',{effortProfile:'progressive_rir_v1',rir:'1-3'});
    const inventory=await reviewInitialLegacyTransfer(storage,{ownership});
    const programming=await reviewInitialTransferProgramming(storage,{ownership,baseCatalog:EXERCISES,
        inventoryFingerprint:inventory.inventoryFingerprint,
        choices:inventory.sources.map(s=>({...carry(s),pairTransitionSeconds:15,pairMigrationMode:'reviewed_sequential'}))});
    const src=programming.sources[0];
    assert.equal(src.status,'suffix_reviewed',JSON.stringify(src.contextIssue??src.reason));
    const fit=src.representationDetails.filter(c=>c.field==='repRangeFitToCatalog'&&c.slotId?.length);
    assert.ok(fit.length>0&&fit.every(c=>c.before[0]===5&&c.before[1]===9&&c.after[0]===6&&c.after[1]===9),JSON.stringify(fit));
    const saved=[];
    const {storage:again}=inclineProgram('5-9',{effortProfile:'progressive_rir_v1',rir:'1-3'});
    const result=await runAutomaticTransfer(transferFor(again,saved),{today:'2026-12-21',timeZone:'America/New_York',operationId:'fit-op-3'});
    assert.equal(result.status,'automatic_upgrade_activated',JSON.stringify(result));
    assert.match(JSON.stringify(saved[0]),/legacyEffortProfile/,'effort profile kept');
});

// Reported on Build 1121: "pinned program identity unresolved". The saved pin
// names a program that is no longer saved. The original app ignores such a pin
// and shows the most recently trained saved program; the upgrade does the same.
test('a pin to a program that is no longer saved resolves as the original app shows it',async()=>{
    const {storage,program}=strengthProgram(null,undefined,{pinnedId:'deleted-program'});
    const inventory=await reviewInitialLegacyTransfer(storage,{ownership});
    assert.equal(inventory.status,'initial_transfer_inventory_ready',JSON.stringify(inventory.reason??inventory.blockers));
    assert.equal(inventory.sources.find(s=>s.id===program.id)?.current,true,'the only saved program is current');
    const saved=[];
    const result=await runAutomaticTransfer(transferFor(storage,saved),{today:'2026-12-21',timeZone:'America/New_York',operationId:'pin-op'});
    assert.equal(result.status,'automatic_upgrade_activated',JSON.stringify(describeAutomaticRefusal(result)));
});
