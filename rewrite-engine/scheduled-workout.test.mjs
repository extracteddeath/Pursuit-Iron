import {reviewExerciseAlternatives} from './exercise-alternatives.mjs';
import {reviewLegacyAdvancedProgression,reviewLegacyAdvancedIssuance,reviewLegacyAdvancedExit} from './legacy-advanced-progression.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts,reviewLiveSetAddition,hasManualAmplifierHold,reviewRemainingWorkingLoad} from './session-runtime.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {applyExerciseFeedback} from './exercise-feedback.mjs';
import {reviewObservedVolume,reviewVolumeExperiment} from './observed-volume.mjs';
import {continuousPreset} from './continuous-policy.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {reviewLiveAdjustment,reviewAdaptiveRest} from './live-adjustment.mjs';
import {reviewWarmups,warmupSetupSeconds} from './warmup-policy.mjs';
import {reviewShortSession} from './short-session.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,reviewSessionOnlySubstitution,applyScheduledWorkoutEvent,commitScheduledTraining,reviewScheduledPerformance,reviewScheduledWorkoutClock,reviewScheduledClockRecovery,reviewScheduledRestAlert,reviewFinishedReceiptRepair,applyFinishedReceiptRepair,reviewScheduledLiveSetAddition,reviewScheduledRemainingWorkingLoad} from './scheduled-workout.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint,restoreSavedConstruction} from './plan-operations.mjs';

const exercise=(slotId,exerciseId)=>({slotId,exerciseId,sets:3,activeSeconds:35,setupSeconds:45,
    prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}});
const week=n=>({id:'p:week:'+n,absoluteWeek:n,weekInBlock:n,blockId:'h',phase:'hypertrophy_accumulation',
    status:'planned',protectedSlotIds:[],sessions:[
        {dayId:'upper',exercises:[exercise('upper:curl','db_curl')]},
        {dayId:'lower',exercises:[exercise('lower:curl','seated_leg_curl')]}]});
function setup(strict=false){
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{},weeks:[week(1),week(2)]};
    p.calendar=initializeCalendar(p,strict?{anchorDate:'2026-12-01',patterns:[{dayId:'upper',offset:0},{dayId:'lower',offset:2}]}:{}).calendar;
    return {revision:0,plans:[p],history:[{id:'old-actual'}]};
}
function startReq(w,today='2026-12-01',id='workout-1'){
    const p=w.plans[0],v=calendarToday(p,today),s=p.weeks.find(w=>w.id===v.next.weekId).sessions.find(s=>s.dayId===v.next.dayId);
    return {expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
        workoutId:id,sessionId:v.next.id,today,issuedAt:Date.parse(today+'T15:00:00Z'),
        equipment:s.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:'machine-a',
            attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5},calibrationLoad:40}))};
}
function event(w,type,more={}){
    const s=w.activeWorkout;
    return {expectedWorkspaceRevision:w.revision,today:s.issuance.issuedAt?new Date(s.issuance.issuedAt).toISOString().slice(0,10):'2026-12-01',
        event:{id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,
            at:s.lastEventAt+1000,...more}};
}
function complete(w){
    for(const row of w.activeWorkout.rows){
        const r=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,
            actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    const finish=event(w,'finish'),r=applyScheduledWorkoutEvent(w,finish);
    assert.equal(r.status,'training_ready',JSON.stringify(r));
    return {result:r,finish};
}
test('flexible issuance and completion advance actual sessions only, not the calendar week',()=>{
    const w=setup(),before=structuredClone(w),r=startScheduledWorkout(w,startReq(w,'2026-12-01'));
    assert.equal(r.status,'training_ready',JSON.stringify(r));
    assert.equal(r.workspace.plans[0].weeks[0].status,'issued');
    assert.equal(r.workspace.activeWorkout.rows.length,3);
    assert.deepEqual(r.workspace.activeWorkout.rows.map(row=>row.issuedTarget.load),[40,40,40]);
    assert.equal(startScheduledWorkout(r.workspace,startReq(r.workspace)).reason,'ACTIVE_WORKOUT_REQUIRES_RESUME');
    const first=complete(r.workspace),a=first.result.workspace;
    assert.equal(a.plans[0].weeks[0].status,'issued');
    assert.equal(a.coachingReceipts.length,1);assert.equal(a.finishedWorkouts.length,1);
    assert.equal(applyScheduledWorkoutEvent(a,first.finish).reason,'ALREADY_APPLIED');
    assert.equal(a.activeWorkout,null);
    const next=calendarToday(a.plans[0],'2026-12-12');
    assert.equal(next.next.dayId,'lower');assert.equal(next.issueEligible,true);assert.deepEqual(next.missed,[]);
    const second=startScheduledWorkout(a,startReq(a,'2026-12-12','workout-2'));
    assert.equal(second.status,'training_ready');
    const b=complete(second.workspace).result.workspace;
    assert.equal(b.plans[0].weeks[0].status,'completed');assert.equal(b.plans[0].weeks[1].status,'planned');
    const third=startScheduledWorkout(b,startReq(b,'2026-12-15','workout-3'));
    assert.equal(third.status,'training_ready',JSON.stringify(third));
    assert.equal(third.reviews[0].reason,'ALL_SETS_EARNED_NEXT_INCREMENT');
    assert.equal(third.workspace.activeWorkout.rows[0].issuedTarget.load,42.5);
    assert.deepEqual(w,before);assert.deepEqual(b.history,w.history);
});
test('strict issuance requires exact next scheduled date but permits unset first-exposure load',()=>{
    const w=setup(true);
    assert.equal(startScheduledWorkout(w,startReq(w,'2026-12-02')).reason,'NEXT_SESSION_NOT_ELIGIBLE');
    const r=startReq(w);delete r.equipment[0].calibrationLoad;
    const unset=startScheduledWorkout(w,r);
    assert.equal(unset.status,'training_ready',JSON.stringify(unset));
    assert.ok(unset.workspace.activeWorkout.rows.every(row=>row.issuedTarget.load===null&&row.actual===null));
    const invalid=startReq(w);invalid.equipment[0].calibrationLoad=41;
    assert.equal(startScheduledWorkout(w,invalid).reason,'LOAD_REVIEW_REQUIRED');
    const valid=startReq(w);valid.sessionId='wrong';
    assert.equal(startScheduledWorkout(w,valid).reason,'NEXT_SESSION_NOT_ELIGIBLE');
    const issued=startScheduledWorkout(w,startReq(w));
    assert.equal(issued.status,'training_ready');
    assert.equal(issued.workspace.plans[0].calendar.entries[0].date,'2026-12-01');
});
test('replayed events, stale revisions and premature finish do not publish history',()=>{
    const w=startScheduledWorkout(setup(),startReq(setup())).workspace;
    assert.equal(applyScheduledWorkoutEvent(w,event(w,'finish')).reason,'PENDING_ROWS_REQUIRE_RESOLUTION');
    const e=event(w,'complete',{rowId:w.activeWorkout.rows[0].id,actual:{load:40,reps:10,rir:2,unit:'lb'}});
    const a=applyScheduledWorkoutEvent(w,e).workspace;
    assert.equal(applyScheduledWorkoutEvent(a,e).reason,'ALREADY_APPLIED');
    assert.equal(applyScheduledWorkoutEvent(a,{...e,event:{...e.event,actual:{...e.event.actual,reps:11}}}).reason,'EVENT_ID_CONFLICT');
    const stale=event(a,'skip',{rowId:a.activeWorkout.rows[1].id});stale.expectedWorkspaceRevision--;
    assert.equal(applyScheduledWorkoutEvent(a,stale).reason,'STALE_WORKSPACE');
    assert.equal(a.coachingReceipts,undefined);
});
test('explicit skip resolves the final session of a week without fabricating a receipt',async()=>{
    const w=setup(),a=complete(startScheduledWorkout(w,startReq(w)).workspace).result.workspace,p=a.plans[0];
    const r=await reviewPlanOperation(a,{operation:'reschedule_calendar',expectedWorkspaceRevision:a.revision,
        sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:'v1',
        calendar:{action:'skip',sessionId:p.calendar.entries[1].id,today:'2026-12-15',reason:'athlete_choice'}});
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.equal(r.proposal.plan.weeks[0].status,'completed');
    const applied=await applyPlanOperation(a,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    assert.equal(applied.workspace.coachingReceipts.length,1);
    assert.equal(calendarToday(applied.workspace.plans[0],'2026-12-15').next.absoluteWeek,2);
});
test('concurrent starts cannot create two active sessions in an atomic adapter',async()=>{
    let current=setup();
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        const snapshot=current,hash=await fingerprint(snapshot);
        if(snapshot!==current||expected.revision!==snapshot.revision||expected.fingerprint!==hash)return false;
        current=structuredClone(next);return true;
    }};
    const a=startReq(current),b={...a,workoutId:'another'};
    const results=await Promise.all([commitScheduledTraining(store,a,'start'),commitScheduledTraining(store,b,'start')]);
    assert.equal(results.filter(r=>r.status==='training_ready').length,1);
    assert.equal(results.filter(r=>r.reason==='CONCURRENT_WORKSPACE_CHANGE').length,1);
    assert.equal(current.revision,1);assert.ok(current.activeWorkout);
});

function busyPlan(){
    const w=setup(),p=w.plans[0];p.preferences.focus=['biceps'];
    for(const wk of p.weeks){
        const a=exercise('upper:bench','barbell_bench');
        a.prescription.role='primary_strength';a.prescription.restSeconds=240;
        const b=exercise('upper:curl','db_curl');b.sets=4;
        const c=exercise('upper:pushdown','cable_pushdown');c.sets=4;
        wk.sessions[0].exercises=[a,b,c];
    }
    const catalog=[{id:'barbell_bench',muscles:{chest:{credit:1}}},
        {id:'db_curl',muscles:{biceps:{credit:1}}},
        {id:'cable_pushdown',muscles:{triceps:{credit:1}}}];
    return {w,catalog};
}
test('short sessions prioritize protected strength and focused direct work under 20, 30 and 45 minute caps',()=>{
    const {w,catalog}=busyPlan(),session=w.plans[0].weeks[0].sessions[0],before=structuredClone(session);
    const review=maximumMinutes=>reviewShortSession({session,catalog,focus:['biceps'],maximumMinutes});
    assert.deepEqual(review(20).selections.map(x=>x.selectedSets),[3,0,0]);
    const thirty=review(30);
    assert.deepEqual(thirty.selections.map(x=>x.selectedSets),[3,4,2]);
    assert.equal(thirty.estimatedSeconds,1710);
    assert.equal(thirty.omittedSets,2);
    assert.deepEqual(review(45).selections.map(x=>x.selectedSets),[3,4,4]);
    assert.deepEqual(session,before);
    const blocked=reviewShortSession({session,catalog,focus:[],maximumMinutes:20,protectedSlotIds:['upper:curl']});
    assert.equal(blocked.reason,'PROTECTED_WORK_EXCEEDS_TIME_BUDGET');
});
test('shortened issuance preserves full plan, records explicit omissions and restores full next workout without regression',()=>{
    const {w,catalog}=busyPlan(),p=w.plans[0],session=p.weeks[0].sessions[0];
    p.preferences.includeWarmups=false; // verify explicit opt-out and preserve the pre-warmup fixture
    const preview=reviewShortSession({session,catalog,focus:p.preferences.focus,maximumMinutes:30});
    const req=startReq(w);req.shortSession={catalog,maximumMinutes:30,accepted:true,review:preview};
    const tampered=structuredClone(req);tampered.shortSession.review.selections[2].selectedSets=3;
    assert.equal(startScheduledWorkout(w,tampered).reason,'EXACT_SHORT_SESSION_REVIEW_REQUIRED');
    const started=startScheduledWorkout(w,req);
    assert.equal(started.status,'training_ready',JSON.stringify(started));
    let a=started.workspace;
    assert.deepEqual(a.plans[0].weeks[0].sessions,p.weeks[0].sessions);
    const omitted=a.activeWorkout.rows.filter(row=>row.omissionReason==='TIME_LIMIT');
    assert.equal(omitted.length,2);
    assert.equal(applyScheduledWorkoutEvent(a,event(a,'undo',{rowId:omitted[0].id})).reason,'SHORT_SESSION_OMISSION_REQUIRES_REVIEW');
    for(const row of a.activeWorkout.rows.filter(r=>r.status==='pending')){
        const r=applyScheduledWorkoutEvent(a,event(a,'complete',{rowId:row.id,
            actual:{load:40,reps:12,rir:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));a=r.workspace;
    }
    const completed=applyScheduledWorkoutEvent(a,event(a,'finish'));
    assert.equal(completed.status,'training_ready',JSON.stringify(completed));
    a=completed.workspace;
    const receipt=a.coachingReceipts.find(r=>r.identity.slotId==='upper:pushdown');
    assert.equal(receipt.plannedWorkingSets,4);assert.equal(receipt.shortened,true);
    assert.equal(receipt.sets.filter(r=>r.status==='performed').length,2);
    assert.ok(receipt.sets.slice(2).every(r=>r.omissionReason==='TIME_LIMIT'&&r.issuedLoad===40));
    const snapshot=a.finishedWorkouts[0],before=structuredClone(a);
    const actualRow=snapshot.rows.find(r=>r.identity.slotId==='upper:pushdown'&&r.status==='performed');
    const skipped=snapshot.rows.find(r=>r.omissionReason==='TIME_LIMIT');
    const correction={expectedWorkspaceRevision:a.revision,event:{
        id:'short-session-history-correction',type:'correct_finished_actual',workoutId:snapshot.workoutId,
        expectedRevision:snapshot.revision,at:snapshot.lastEventAt+1000,rowId:actualRow.id,
        before:structuredClone(actualRow.actual),actual:{...actualRow.actual,reps:11}}};
    const invalid=structuredClone(correction);invalid.event.rowId=skipped.id;invalid.event.before=null;
    assert.equal(applyScheduledWorkoutEvent(a,invalid).reason,'HISTORY_CORRECTION_REQUIRES_SPECIALIZED_REVIEW');
    const corrected=applyScheduledWorkoutEvent(a,correction);
    assert.equal(corrected.status,'training_ready',JSON.stringify(corrected));
    assert.deepEqual(a,before);
    a=JSON.parse(JSON.stringify(corrected.workspace));
    const fixed=a.finishedWorkouts[0],fixedReceipt=a.coachingReceipts.find(r=>r.identity.slotId==='upper:pushdown');
    assert.deepEqual(fixed.issuance,snapshot.issuance);
    assert.deepEqual(fixed.rows.filter(r=>r.omissionReason==='TIME_LIMIT'),snapshot.rows.filter(r=>r.omissionReason==='TIME_LIMIT'));
    assert.deepEqual(a.plans,before.plans);
    assert.equal(fixedReceipt.timeLimitedSession,true);assert.equal(fixedReceipt.shortened,true);
    assert.equal(fixedReceipt.sets[0].reps,11);
    assert.deepEqual(fixedReceipt.sets.slice(2),receipt.sets.slice(2));
    assert.equal(corrected.correction.notifyNewPR,false);
    assert.equal(applyScheduledWorkoutEvent(a,correction).reason,'ALREADY_APPLIED');
    a=complete(startScheduledWorkout(a,startReq(a,'2026-12-03','lower')).workspace).result.workspace;
    const next=startScheduledWorkout(a,startReq(a,'2026-12-06','next-upper'));
    assert.equal(next.status,'training_ready',JSON.stringify(next));
    const target=next.workspace.activeWorkout.rows.filter(r=>r.identity.slotId==='upper:pushdown');
    assert.equal(target.length,4);assert.ok(target.every(r=>r.status==='pending'&&r.issuedTarget.load===40));
    assert.equal(next.reviews.find(r=>r.slotId==='upper:pushdown').reason,'HOLD_AFTER_TIME_LIMITED_EXPOSURE');
});


test('scheduled short-session flexible bridge retains exact reviewed dose through a third full week',()=>{
    const {w,catalog}=busyPlan(),plan=w.plans[0];
    plan.preferences.includeWarmups=false;
    const third=structuredClone(plan.weeks[1]);third.id='p:week:3';third.absoluteWeek=3;third.weekInBlock=3;
    plan.weeks.push(third);delete plan.calendar;
    const calendar=initializeCalendar(plan,{});assert.equal(calendar.status,'calendar_ready',JSON.stringify(calendar));plan.calendar=calendar.calendar;
    const slot='upper:pushdown';
    for(const wk of plan.weeks)wk.sessions[0].exercises.find(e=>e.slotId===slot).prescription.repFlex=
        {policyVersion:'coarse-load-bridge-v1',min:6,max:15};
    const issue=(state,date,id,short=false)=>{
        const req=startReq(state,date,id);
        const b=req.equipment.find(e=>e.slotId===slot);
        if(b){b.inventory={kind:'exact',unit:'lb',loads:[20,25,30]};b.calibrationLoad=25;}
        if(short){const p=state.plans[0],next=calendarToday(p,date).next,week=p.weeks.find(x=>x.id===next.weekId);
            const session=week.sessions.find(x=>x.dayId===next.dayId);
            const review=reviewShortSession({session,catalog,focus:p.preferences.focus,maximumMinutes:30});
            assert.deepEqual(review.selections.map(x=>x.selectedSets),[3,4,2]);
            req.shortSession={catalog,maximumMinutes:30,accepted:true,review};
        }
        const result=startScheduledWorkout(state,req);
        assert.equal(result.status,'training_ready',JSON.stringify(result));return result;
    };
    const finish=(state,initial=false)=>{
        for(const row of state.activeWorkout.rows.filter(r=>r.status==='pending')){
            const target=row.issuedTarget,reps=initial&&row.identity.slotId===slot?15:target.reps;
            const result=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId:row.id,
                actual:{load:target.load,reps,rir:target.rir,unit:target.unit}}));
            assert.equal(result.status,'training_ready',JSON.stringify(result));state=result.workspace;
        }
        const result=applyScheduledWorkoutEvent(state,event(state,'finish'));
        assert.equal(result.status,'training_ready',JSON.stringify(result));return result.workspace;
    };
    const initial=structuredClone(w);
    let state=finish(issue(w,'2026-12-01','bridge-first').workspace,true);
    state=finish(issue(state,'2026-12-03','bridge-first-lower').workspace);
    const prior=structuredClone(state),short=issue(state,'2026-12-08','bridge-short',true);
    const shortRows=short.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===slot&&r.kind==='working');
    assert.equal(shortRows.length,4);
    assert.ok(shortRows.every(r=>r.issuedTarget.load===30&&r.issuedTarget.reps===7&&r.issuedTarget.repBridge.kind==='enter_below_range'));
    assert.deepEqual(shortRows.map(r=>r.status),['pending','pending','skipped','skipped']);
    state=finish(short.workspace);
    const receipt=state.coachingReceipts.find(r=>r.workoutId==='bridge-short'&&r.identity.slotId===slot);
    assert.equal(receipt.shortened,true);assert.deepEqual(receipt.sets.slice(2),[3,4].map(position=>({
        position,status:'skipped',omissionReason:'TIME_LIMIT',issuedLoad:30,issuedReps:7})));
    assert.deepEqual(state.finishedWorkouts.slice(0,2),prior.finishedWorkouts);
    state=finish(issue(state,'2026-12-10','bridge-second-lower').workspace);
    const saved=structuredClone(state),full=issue(state,'2026-12-15','bridge-full');
    const rows=full.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===slot&&r.kind==='working');
    assert.equal(rows.length,4);assert.ok(rows.every(r=>r.status==='pending'&&r.issuedTarget.load===30&&r.issuedTarget.reps===7&&r.issuedTarget.repBridge));
    const decision=full.reviews.find(r=>r.slotId===slot);
    assert.equal(decision.reason,'HOLD_AFTER_TIME_LIMITED_EXPOSURE');
    assert.deepEqual(decision.shortBridgeReference,{receiptId:receipt.receiptId,observedPositions:[1,2],omittedPositions:[3,4],heldBridgePositions:[1,2,3,4]});
    assert.equal(decision.performanceReference,undefined);
    assert.deepEqual(restoreWorkout(full.workspace.activeWorkout).state,full.workspace.activeWorkout);
    const final=finish(full.workspace);
    assert.deepEqual(final.finishedWorkouts.slice(0,4),saved.finishedWorkouts);
    assert.deepEqual(final.coachingReceipts.slice(0,saved.coachingReceipts.length),saved.coachingReceipts);
    assert.deepEqual(state,saved);assert.deepEqual(w,initial);
    assert.deepEqual(final.plans[0].weeks.map(w=>w.sessions),initial.plans[0].weeks.map(w=>w.sessions));
    console.log('M3E_SCHEDULED_SHORT_REP_BRIDGE',JSON.stringify({actual:true,earnedBridge:true,shortenedActualSets:2,omittedSets:2,fullWorkingSets:4,load:30,reps:7,
        exactReview:true,noFabricatedPerformance:true,coldReplay:true,immutableReceipts:true,immutablePrescriptions:true,completedWorkouts:5}));
});

test('equipment-rounded warmup ramp never reaches work weight, duplicates a stock step, or uses a later heavier target',()=>{
    const stock={kind:'barbell',unit:'lb',barWeight:45,platePairs:[{weight:2.5,pairs:1},
        {weight:5,pairs:1},{weight:10,pairs:2},{weight:25,pairs:1},{weight:45,pairs:2}]};
    const r=reviewWarmups({role:'primary_strength',inventory:stock,workingTargets:[{load:225,unit:'lb'},{load:245,unit:'lb'}]});
    assert.equal(r.status,'warmup_ready');
    assert.deepEqual(r.targets.map(t=>[t.load,t.reps,t.rir]),[[110,5,null],[155,3,null],[190,1,null]]);
    assert.equal(warmupSetupSeconds({setupSeconds:405,activeSeconds:35},r.targets),420);
    const tiny=reviewWarmups({role:'primary_strength',inventory:{kind:'exact',unit:'lb',loads:[20,25]},
        workingTargets:[{load:25,unit:'lb'}]});
    assert.deepEqual(tiny.targets.map(t=>t.load),[20]);
    const coarse=reviewWarmups({role:'primary_strength',inventory:{kind:'exact',unit:'kg',loads:[20,40]},
        workingTargets:[{load:40,unit:'kg'}]});
    assert.deepEqual(coarse.targets.map(t=>t.load),[20]);
    assert.equal(reviewWarmups({role:'secondary_strength',inventory:stock,workingTargets:[{load:225,unit:'lb'}],enabled:false}).targets.length,0);
    assert.equal(reviewWarmups({role:'primary_strength',inventory:stock,workingTargets:[{load:225,unit:'lb'}],paired:true}).reason,'PAIRED_STRENGTH_WARMUP_REQUIRES_REVIEW');
});
test('issued warmups are accounted for in shortened-session review, logged separately and excluded from working progression',()=>{
    const {w,catalog}=busyPlan(),p=w.plans[0],session=p.weeks[0].sessions[0];
    const req=startReq(w);
    const preview=reviewShortSession({session,catalog,focus:p.preferences.focus,maximumMinutes:30});
    req.shortSession={catalog,maximumMinutes:30,accepted:true,review:preview};
    const revised=startScheduledWorkout(w,req);
    assert.equal(revised.reason,'EXACT_SHORT_SESSION_REVIEW_REQUIRED');
    assert.equal(revised.detail.status,'short_session_review');
    assert.ok(revised.detail.estimatedSeconds<=1800);
    assert.ok(revised.detail.omittedSets>preview.omittedSets);
    req.shortSession.review=revised.detail;
    let started=startScheduledWorkout(w,req);
    assert.equal(started.status,'training_ready',JSON.stringify(started));
    let a=started.workspace;
    assert.equal(a.activeWorkout.rows.filter(r=>r.kind==='warmup').length,3);
    assert.equal(a.activeWorkout.rows.filter(r=>r.kind==='working').length,11);
    for(const row of a.activeWorkout.rows.filter(r=>r.status==='pending')){
        const r=applyScheduledWorkoutEvent(a,event(a,'complete',{rowId:row.id,actual:{
            load:row.issuedTarget.load,reps:row.kind==='warmup'?row.issuedTarget.reps:12,
            rir:row.kind==='warmup'?null:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));a=r.workspace;
    }
    const done=applyScheduledWorkoutEvent(a,event(a,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done));
    assert.equal(done.workspace.warmupReceipts.length,3);
    const bench=done.workspace.coachingReceipts.find(r=>r.identity.slotId==='upper:bench');
    assert.equal(bench.plannedWorkingSets,3);
    assert.ok(bench.sets.every(r=>r.load===40&&r.reps===12));
    assert.deepEqual(done.workspace.plans[0].weeks[0].sessions,p.weeks[0].sessions);
    const completed=done.workspace,before=structuredClone(completed),snapshot=completed.finishedWorkouts[0];
    const row=snapshot.rows.find(r=>r.kind==='warmup'&&r.status==='performed');
    const correction={expectedWorkspaceRevision:completed.revision,event:{
        id:'warmup-history-correction',type:'correct_finished_actual',workoutId:snapshot.workoutId,
        expectedRevision:snapshot.revision,at:snapshot.lastEventAt+1000,rowId:row.id,
        before:structuredClone(row.actual),actual:{...row.actual,reps:row.actual.reps+1}}};
    const result=applyScheduledWorkoutEvent(completed,correction);
    assert.equal(result.status,'training_ready',JSON.stringify(result));
    const saved=JSON.parse(JSON.stringify(result.workspace)),fixed=saved.finishedWorkouts[0];
    assert.deepEqual(completed,before);
    assert.deepEqual(saved.plans,before.plans);
    assert.deepEqual(fixed.issuance,snapshot.issuance);
    assert.deepEqual(fixed.rows.filter(r=>r.kind!=='warmup'),snapshot.rows.filter(r=>r.kind!=='warmup'));
    const corrected=saved.warmupReceipts.find(r=>r.rowId===row.id);
    assert.equal(corrected.actual.reps,row.actual.reps+1);
    assert.equal(corrected.completedAt,row.completedAt);
    assert.deepEqual(saved.warmupReceipts.filter(r=>r.rowId!==row.id),before.warmupReceipts.filter(r=>r.rowId!==row.id));
    const working=r=>r.map(({sessionRevision,...v})=>v);
    assert.deepEqual(working(saved.coachingReceipts),working(before.coachingReceipts));
    // A missing warmup must be restored to its original slot, not appended.
    const missing=structuredClone(completed);missing.warmupReceipts.shift();
    const repair=reviewFinishedReceiptRepair(missing,snapshot.workoutId);
    assert.equal(repair.status,'receipt_repair_review',JSON.stringify(repair));
    const repaired=applyFinishedReceiptRepair(missing,{expectedWorkspaceRevision:missing.revision,
        workoutId:snapshot.workoutId,accepted:true,review:repair});
    assert.deepEqual(repaired.workspace.warmupReceipts,completed.warmupReceipts);
    // A valid but shuffled projection is also explicitly repairable.
    const shuffled=structuredClone(completed);shuffled.warmupReceipts.reverse();
    const order=reviewFinishedReceiptRepair(shuffled,snapshot.workoutId);
    assert.equal(order.status,'receipt_repair_review',JSON.stringify(order));
    assert.deepEqual(order.missing.warmupReceipts,[]);
    assert.deepEqual(order.orderRepair,['warmupReceipts']);
    const ordered=applyFinishedReceiptRepair(shuffled,{expectedWorkspaceRevision:shuffled.revision,
        workoutId:snapshot.workoutId,accepted:true,review:order});
    assert.deepEqual(ordered.workspace.warmupReceipts,completed.warmupReceipts);
    const tampered=structuredClone(completed);tampered.finishedWorkouts[0].rows[0].actual.reps=99;
    assert.equal(applyScheduledWorkoutEvent(tampered,correction).reason,'FINISHED_WORKOUT_REPLAY_REQUIRED');
    assert.equal(result.correction.notifyNewPR,false);
    assert.equal(applyScheduledWorkoutEvent(saved,correction).reason,'ALREADY_APPLIED');
});

function readinessFixture(mode='review'){
    const w=setup(),p=w.plans[0];
    p.preferences={includeWarmups:false,readinessMode:mode,readinessBudgets:[
        {dimension:'systemic',hours:24,maximumPoints:20},
        {dimension:'axial',hours:36,maximumPoints:35}]};
    for(const wk of p.weeks){
        for(const [i,s] of wk.sessions.entries()){
            const e=exercise(s.dayId+':press',i===0?'barbell_bench':'incline_db_press');
            e.prescription={role:i===0?'primary_strength':'secondary_strength',reps:[5,8],rir:3,
                restSeconds:180,progressionMethod:'double'};
            s.exercises=[e];
        }
    }
    const catalog=[{id:'barbell_bench',muscles:{chest:{credit:1},triceps:{credit:.5}},
        fatigue:{systemic:4,axial:1}},
        {id:'incline_db_press',muscles:{chest:{credit:1},triceps:{credit:.5}},
        fatigue:{systemic:3,axial:0}}];
    return {w,catalog};
}
function readinessRequest(w,catalog,today,id,at){
    return {...startReq(w,today,id),issuedAt:Date.parse(at),readiness:{catalog}};
}
function finishHard(w){
    for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
        const r=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual:{
            load:row.issuedTarget.load,reps:5,rir:0,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    const done=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done));return done.workspace;
}
test('optional actual-work readiness review detects compressed training and preserves all sets after explicit approval',()=>{
    const {w,catalog}=readinessFixture(),p=w.plans[0];
    const first=startScheduledWorkout(w,readinessRequest(w,catalog,'2026-12-01','r1','2026-12-01T15:00:00Z'));
    assert.equal(first.status,'training_ready',JSON.stringify(first));assert.equal(first.readiness.reviewRequired,false);
    const a=finishHard(first.workspace);
    const req=readinessRequest(a,catalog,'2026-12-02','r2','2026-12-02T03:00:00Z');
    const refused=startScheduledWorkout(a,req);
    assert.equal(refused.reason,'SESSION_READINESS_REVIEW_REQUIRED');
    const review=refused.detail;
    assert.equal(review.historyComplete,true);assert.deepEqual(review.reviewedWorkoutIds,['r1']);
    assert.deepEqual(review.stress[0],{dimension:'systemic',hours:24,plannedPoints:9,
        recentPoints:12,combinedPoints:21,maximumPoints:20});
    assert.ok(review.signals.some(s=>s.kind==='recent_overlapping_hard_work'&&s.hardSets===3));
    assert.equal(a.activeWorkout,null);
    const tampered=structuredClone(review);tampered.signals=[];
    assert.equal(startScheduledWorkout(a,{...req,readiness:{catalog,accepted:true,review:tampered}}).reason,
        'SESSION_READINESS_REVIEW_REQUIRED');
    const approved=startScheduledWorkout(a,{...req,readiness:{catalog,accepted:true,review}});
    assert.equal(approved.status,'training_ready',JSON.stringify(approved));
    assert.deepEqual(approved.workspace.activeWorkout.issuance.readiness,review);
    assert.equal(approved.workspace.activeWorkout.rows.length,3);
    assert.deepEqual(approved.workspace.plans[0].weeks.map(w=>w.sessions),p.weeks.map(w=>w.sessions));
    assert.equal(approved.workspace.coachingReceipts.length,1);
    console.log('COMPRESSED_READINESS_REVIEW',JSON.stringify(review));
});
test('flexible gaps do not trigger permanent reductions, advisory mode permits training, and unreplayed recent work is explicit',()=>{
    const {w,catalog}=readinessFixture('advisory');
    const a=finishHard(startScheduledWorkout(w,readinessRequest(w,catalog,'2026-12-01','r1','2026-12-01T15:00:00Z')).workspace);
    const req=readinessRequest(a,catalog,'2026-12-02','r2','2026-12-02T03:00:00Z');
    const issued=startScheduledWorkout(a,req);
    assert.equal(issued.status,'training_ready');assert.equal(issued.readiness.reviewRequired,true);
    const long=startScheduledWorkout(a,readinessRequest(a,catalog,'2026-12-12','r3','2026-12-12T15:00:00Z'));
    assert.equal(long.status,'training_ready');assert.equal(long.readiness.reviewRequired,false);
    assert.equal(long.workspace.activeWorkout.rows.length,3);
    const noReplay={...a,finishedWorkouts:[]};
    const missing=startScheduledWorkout(noReplay,req);
    assert.equal(missing.status,'training_ready');assert.equal(missing.readiness.historyComplete,false);
    assert.ok(missing.readiness.signals.some(s=>s.kind==='unreplayed_recent_history'));
    const corrupt=structuredClone(a);corrupt.finishedWorkouts[0].events[0].id='';
    assert.equal(startScheduledWorkout(corrupt,req).reason,'READINESS_EVIDENCE_UNRESOLVED');
    const off=structuredClone(a);off.plans[0].preferences.readinessMode='off';
    const unrestricted=startScheduledWorkout(off,{...req,readiness:undefined});
    assert.equal(unrestricted.status,'training_ready');assert.equal(unrestricted.readiness,undefined);
});

function finishAsIssued(w,effortDelta=0){
    for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
        const r=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual:{
            load:row.issuedTarget.load,reps:row.issuedTarget.reps,
            rir:Math.max(0,row.issuedTarget.rir+effortDelta),unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    const done=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done));return done.workspace;
}
test('approved lighter strength session retains original intent, actual receipts and requires explicit return without compounding',()=>{
    const {w,catalog}=readinessFixture('advisory');
    const original=structuredClone(w.plans[0].weeks.map(x=>x.sessions));
    let a=finishHard(startScheduledWorkout(w,readinessRequest(w,catalog,'2026-12-01','t1','2026-12-01T15:00:00Z')).workspace);
    const req=readinessRequest(a,catalog,'2026-12-02','t2','2026-12-02T03:00:00Z');
    req.readiness.temporaryLoads={slotIds:['lower:press']};
    const preview=startScheduledWorkout(a,req);
    assert.equal(preview.reason,'EXACT_TEMPORARY_LOAD_REVIEW_REQUIRED',JSON.stringify(preview));
    const review=preview.detail;
    assert.deepEqual(review.adjustments[0].review.originalTargets.map(t=>t.load),[40,40,40]);
    assert.deepEqual(review.adjustments[0].review.targets.map(t=>t.load),[37.5,37.5,37.5]);
    req.readiness.temporaryLoads={...req.readiness.temporaryLoads,accepted:true,review};
    const lighter=startScheduledWorkout(a,req);
    assert.equal(lighter.status,'training_ready',JSON.stringify(lighter));
    assert.equal(lighter.workspace.activeWorkout.issuance.temporarySession,true);
    const prior=a.finishedWorkouts[0],priorRow=prior.rows.find(r=>r.kind==='working'&&r.status==='performed');
    const edit=workspace=>({expectedWorkspaceRevision:workspace.revision,event:{
        id:'edit-readiness-source',workoutId:prior.workoutId,type:'correct_finished_actual',
        expectedRevision:prior.revision,at:prior.lastEventAt+1000,rowId:priorRow.id,
        before:structuredClone(priorRow.actual),actual:{...priorRow.actual,reps:priorRow.actual.reps+1}}});
    assert.equal(applyScheduledWorkoutEvent(a,edit(a)).status,'training_ready');
    const failed=finishAsIssued(lighter.workspace,-3);
    a=finishAsIssued(lighter.workspace,1);
    const protectedHistory=structuredClone(a);
    assert.equal(applyScheduledWorkoutEvent(a,edit(a)).reason,'HISTORY_RECOVERY_DECISION_REASSESSMENT_REQUIRED');
    assert.deepEqual(a,protectedHistory);
    const receipt=a.coachingReceipts.at(-1);
    assert.equal(receipt.temporarySession,true);assert.ok(receipt.temporaryLoad);
    assert.deepEqual(receipt.sets.map(t=>t.load),[37.5,37.5,37.5]);
    assert.deepEqual(receipt.temporaryLoad.originalTargets.map(t=>t.load),[40,40,40]);
    function nextUpper(ws,id){
        return finishAsIssued(startScheduledWorkout(ws,readinessRequest(ws,catalog,'2026-12-08',id,'2026-12-08T15:00:00Z')).workspace);
    }
    a=nextUpper(a,'t3');
    const restore=readinessRequest(a,catalog,'2026-12-12','t4','2026-12-12T15:00:00Z');
    const blocked=startScheduledWorkout(a,restore);
    assert.equal(blocked.reason,'TEMPORARY_RETURN_REVIEW_REQUIRED',JSON.stringify(blocked));
    assert.deepEqual(blocked.detail.targets.map(t=>t.load),[40,40,40]);
    const tampered=structuredClone(blocked.detail);tampered.targets[0].load=100;
    restore.equipment[0].temporaryReturn={accepted:true,review:tampered};
    assert.equal(startScheduledWorkout(a,restore).reason,'TEMPORARY_RETURN_REVIEW_REQUIRED');
    restore.equipment[0].temporaryReturn.review=blocked.detail;
    const returned=startScheduledWorkout(a,restore);
    assert.equal(returned.status,'training_ready',JSON.stringify(returned));
    assert.deepEqual(returned.workspace.activeWorkout.rows.map(t=>t.issuedTarget.load),[40,40,40]);
    assert.deepEqual(returned.workspace.plans[0].weeks.map(x=>x.sessions),original);
    const bad=nextUpper(failed,'bad3');
    const badReq=readinessRequest(bad,catalog,'2026-12-12','bad4','2026-12-12T15:00:00Z');
    assert.equal(startScheduledWorkout(bad,badReq).reason,'TEMPORARY_RETURN_UNRESOLVED');
    console.log('TEMPORARY_STRENGTH_JOURNEY',JSON.stringify({original:40,temporary:37.5,reviewedReturn:40,sets:3}));
});

test('prolonged interruption returns both split days to bounded actual loads with explicit approval and no fabricated history',()=>{
    let w=setup();
    for(const [day,id] of [['2026-12-01','before-upper'],['2026-12-03','before-lower']]){
        const started=startScheduledWorkout(w,startReq(w,day,id));
        assert.equal(started.status,'training_ready',JSON.stringify(started));w=complete(started.workspace).result.workspace;
    }
    const before=structuredClone(w),trace=[];
    for(const [day,id] of [['2027-01-04','return-upper'],['2027-01-06','return-lower']]){
        const req=startReq(w,day,id);
        const review=startScheduledWorkout(w,req);
        assert.equal(review.reason,'INTERRUPTION_RETURN_REVIEW_REQUIRED',JSON.stringify(review));
        req.interruptionReturn={accepted:true,review:review.detail};
        const tamper=structuredClone(req);tamper.interruptionReturn.review.adjustments[0].targets[0].load=42.5;
        assert.equal(startScheduledWorkout(w,tamper).reason,'INTERRUPTION_RETURN_REVIEW_REQUIRED');
        const started=startScheduledWorkout(w,req);
        assert.equal(started.status,'training_ready',JSON.stringify(started));
        const loads=started.workspace.activeWorkout.rows.map(r=>r.issuedTarget.load);
        assert.deepEqual(loads,[35,35,35]);trace.push(loads);
        assert.equal(started.reviews[0].reason,'APPROVED_INTERRUPTION_RETURN');
        w=complete(started.workspace).result.workspace;
    }
    for(const snapshot of before.finishedWorkouts){
        const row=snapshot.rows.find(r=>r.kind==='working'&&r.status==='performed');
        const correction=workspace=>({expectedWorkspaceRevision:workspace.revision,event:{
            id:'edit-interruption-source',workoutId:snapshot.workoutId,type:'correct_finished_actual',
            expectedRevision:snapshot.revision,at:snapshot.lastEventAt+1000,rowId:row.id,
            before:structuredClone(row.actual),actual:{...row.actual,reps:row.actual.reps+1}}});
        assert.equal(applyScheduledWorkoutEvent(before,correction(before)).status,'training_ready');
        assert.equal(applyScheduledWorkoutEvent(w,correction(w)).reason,'HISTORY_RECOVERY_DECISION_REASSESSMENT_REQUIRED');
    }
    assert.deepEqual(w.coachingReceipts.slice(0,2),before.coachingReceipts);
    assert.ok(w.coachingReceipts.slice(2).every(r=>r.interruptionReturn&&r.sets.every(s=>s.load===35)));
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),before.plans[0].weeks.map(x=>x.sessions));
    const missing={...before,finishedWorkouts:[]};
    assert.equal(startScheduledWorkout(missing,startReq(missing,'2027-01-04','missing')).detail.reason,'INTERRUPTION_LATEST_REPLAY_REQUIRED');
    assert.equal(startScheduledWorkout(before,startReq(before,'2027-04-15','late')).detail.reason,'LONG_INTERRUPTION_REPLAN_REQUIRED');
    console.log('INTERRUPTION_RETURN_JOURNEY',JSON.stringify({previous:40,trace,receipts:w.coachingReceipts.length}));
});

test('elapsed-time muscle readiness uses actual direct and fractional work without rewriting flexible training',()=>{
    const {w,catalog}=readinessFixture('advisory');
    w.plans[0].preferences.readinessMuscleBudgets=[
        {id:'chest-direct',muscle:'chest',kind:'direct',hours:24,maximumMilliSets:5000},
        {id:'triceps-fractional',muscle:'triceps',kind:'fractional',hours:24,maximumMilliSets:2500},
        {id:'triceps-direct',muscle:'triceps',kind:'direct',hours:24,maximumMilliSets:0}
    ];
    const first=startScheduledWorkout(w,readinessRequest(w,catalog,'2026-12-01','muscle1','2026-12-01T15:00:00Z'));
    assert.equal(first.status,'training_ready',JSON.stringify(first));
    assert.equal(first.readiness.reviewRequired,false);
    const a=finishHard(first.workspace);
    const req=readinessRequest(a,catalog,'2026-12-02','muscle2','2026-12-02T03:00:00Z');
    const issued=startScheduledWorkout(a,req);
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    const actual=issued.readiness.muscleWorkload;
    assert.deepEqual(actual.map(x=>[x.id,x.recentMilliSets,x.plannedMilliSets,x.combinedMilliSets]),
        [['chest-direct',3000,3000,6000],['triceps-fractional',1500,1500,3000],['triceps-direct',0,0,0]]);
    const signals=issued.readiness.signals.filter(s=>s.kind==='combined_muscle_workload');
    assert.deepEqual(signals.map(s=>s.id),['chest-direct','triceps-fractional']);
    assert.equal(issued.workspace.activeWorkout.rows.length,3);
    assert.deepEqual(issued.workspace.plans[0].weeks.map(x=>x.sessions),w.plans[0].weeks.map(x=>x.sessions));
    const delayed=startScheduledWorkout(a,readinessRequest(a,catalog,'2026-12-04','muscle3','2026-12-04T15:00:00Z'));
    assert.equal(delayed.status,'training_ready');
    assert.ok(delayed.readiness.muscleWorkload.every(x=>x.recentMilliSets===0));
    assert.ok(!delayed.readiness.signals.some(s=>s.kind==='combined_muscle_workload'));
    const invalid=structuredClone(a);invalid.plans[0].preferences.readinessMuscleBudgets[0].muscle='typo';
    assert.equal(startScheduledWorkout(invalid,req).reason,'READINESS_EVIDENCE_UNRESOLVED');
});

test('completed scheduled workouts emit new performance records once and expose replayed history',()=>{
    let w=setup();
    // This branch represents complete replay coverage; setup normally
    // includes an intentionally opaque historical record for preservation tests.
    w.history=[];
    const start=(date,id)=>{
        const r=startScheduledWorkout(w,startReq(w,date,id));
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    };
    start('2026-12-01','record-first');
    const first=complete(w);w=first.result.workspace;
    assert.equal(first.result.performance.status,'performance_review');
    assert.deepEqual(first.result.performance.events,[]);
    start('2026-12-03','other-movement');w=complete(w).result.workspace;
    start('2026-12-05','record-second');
    // The exact same session must still save its measured records when
    // older archived history is not yet comparable. Only the all-time
    // alert is withheld, rather than losing today's work.
    const partial=structuredClone(w);
    partial.history=[{id:'old-legacy-workout',programId:'old-program',date:1000}];
    const partialFinish=complete(partial).result;
    assert.equal(partialFinish.status,'training_ready');
    assert.ok(partialFinish.performance.events.some(e=>e.metric==='heaviestLoad'));
    assert.equal(partialFinish.performance.prNotifications.coverage,'unknown_legacy_scope');
    assert.deepEqual(partialFinish.performance.prNotifications.notifications,[]);
    assert.ok(partialFinish.performance.prNotifications.withheldEventIds.length>0);
    assert.deepEqual(partialFinish.workspace.history,partial.history);
    assert.equal(partialFinish.performance.historyCoverage.referenceOnly.rawRecords,1);
    assert.equal(partialFinish.performance.historyCoverage.scope,'replay_history_only');
    const finish=complete(w);w=finish.result.workspace;
    assert.equal(finish.result.performance.status,'performance_review');
    assert.ok(finish.result.performance.events.some(e=>e.metric==='heaviestLoad'));
    assert.ok(finish.result.performance.events.some(e=>e.metric==='totalLoadVolume'));
    assert.ok(finish.result.performance.events.every(e=>e.workoutId==='record-second'));
    const alerts=finish.result.performance.prNotifications;
    assert.equal(alerts.status,'pr_notifications_ready');
    assert.equal(alerts.notifications.length,1);
    assert.equal(alerts.notifications[0].workoutId,'record-second');
    assert.equal(alerts.notifications[0].metrics.length,finish.result.performance.events.length);
    assert.deepEqual(alerts.withheldEventIds,[]);

    const repeat=applyScheduledWorkoutEvent(w,finish.finish);
    assert.equal(repeat.reason,'ALREADY_APPLIED');assert.equal(repeat.performance,undefined);
    const historical=reviewScheduledPerformance(w);
    assert.equal(historical.status,'performance_review');
    assert.deepEqual(historical.historyCoverage,{replayedWorkouts:3,unmatchedReceipts:0,scope:'available_replay_history'});
    assert.deepEqual(reviewScheduledPerformance(JSON.parse(JSON.stringify(w))),historical);
    const damaged=structuredClone(w);damaged.finishedWorkouts[0].events[0].id='';
    assert.equal(reviewScheduledPerformance(damaged).status,'performance_unresolved');
});

test('opted-in scheduled workouts expose exact live adjustment advice and preserve issued targets',()=>{
    const w=setup();w.plans[0].preferences.liveAdjustmentEnabled=true;
    const started=startScheduledWorkout(w,startReq(w));
    assert.equal(started.status,'training_ready',JSON.stringify(started));
    let a=started.workspace;
    const slot=a.activeWorkout.rows[0].identity.slotId;
    assert.equal(a.activeWorkout.issuance.exercises[0].livePolicy.enabled,true);
    const first=a.activeWorkout.rows[0],load=first.target.load;
    const logged=applyScheduledWorkoutEvent(a,event(a,'complete',{rowId:first.id,
        actual:{load,reps:6,rir:0,unit:'lb'}}));
    assert.equal(logged.status,'training_ready');a=logged.workspace;
    const pending=a.activeWorkout.rows[1];
    // First calibration may prescribe the lower edge. Use actual lower
    // capacity observations in two sets to exercise the load advice.
    const second=applyScheduledWorkoutEvent(a,event(a,'complete',{rowId:pending.id,
        actual:{load:pending.target.load,reps:6,rir:0,unit:'lb'}}));
    assert.equal(second.status,'training_ready');a=second.workspace;
    const advice=reviewLiveAdjustment(a.activeWorkout,slot);
    assert.equal(advice.reason,'suggest_load_reduction');
    const third=a.activeWorkout.rows[2];
    const accepted=applyScheduledWorkoutEvent(a,event(a,'accept_live_advice',{rowId:third.id,adviceId:advice.advice.id}));
    assert.equal(accepted.status,'training_ready');
    assert.equal(accepted.workspace.activeWorkout.rows[2].target.load,load-2.5);
    assert.equal(accepted.workspace.activeWorkout.rows[2].issuedTarget.load,load);
    const disabled=setup();
    assert.equal(startScheduledWorkout(disabled,startReq(disabled)).workspace.activeWorkout.issuance.exercises[0].livePolicy,undefined);
    const owned=setup();owned.plans[0].preferences.liveAdjustmentEnabled=true;
    owned.plans[0].weeks[0].protectedSlotIds=['upper:curl'];
    assert.equal(startScheduledWorkout(owned,startReq(owned)).workspace.activeWorkout.issuance.exercises[0].livePolicy,undefined);
});

test('adaptive rest is independently opted in, replayable and changes only the exact active countdown',()=>{
    const w=setup();w.plans[0].preferences.adaptiveRestEnabled=true;
    const started=startScheduledWorkout(w,startReq(w));
    assert.equal(started.status,'training_ready',JSON.stringify(started));
    let a=started.workspace;
    const slot=a.activeWorkout.rows[0].identity.slotId;
    assert.equal(a.activeWorkout.issuance.exercises[0].livePolicy.enabled,false);
    assert.equal(a.activeWorkout.issuance.exercises[0].livePolicy.adaptiveRest,true);
    for(let i=0;i<2;i++){
        const row=a.activeWorkout.rows[i],logged=applyScheduledWorkoutEvent(a,event(a,'complete',{rowId:row.id,
            actual:{load:row.target.load,reps:6,rir:0,unit:'lb'}}));
        assert.equal(logged.status,'training_ready');a=logged.workspace;
        if(i===0)assert.equal(reviewAdaptiveRest(a.activeWorkout,slot,a.activeWorkout.lastEventAt).status,'rest_hold');
    }
    const state=a.activeWorkout,timer=structuredClone(state.timer),pending=state.rows[2];
    assert.equal(reviewLiveAdjustment(state,slot).status,'live_hold');
    const advice=reviewAdaptiveRest(state,slot,state.lastEventAt);
    assert.equal(advice.status,'rest_review',JSON.stringify(advice));
    assert.equal(advice.advice.extraSeconds,30);
    assert.equal(advice.advice.observedRestDuration,false);
    assert.equal(reviewAdaptiveRest(state,slot,timer.deadline).status,'rest_hold');
    const bad=applyScheduledWorkoutEvent(a,event(a,'accept_rest_advice',{rowId:pending.id,adviceId:'obsolete'}));
    assert.equal(bad.reason,'REST_ADVICE_STALE_OR_UNAVAILABLE');
    const req=event(a,'accept_rest_advice',{rowId:pending.id,adviceId:advice.advice.id});
    const accepted=applyScheduledWorkoutEvent(a,req);
    assert.equal(accepted.status,'training_ready',JSON.stringify(accepted));
    const next=accepted.workspace.activeWorkout;
    assert.equal(next.timer.deadline,timer.deadline+30000);
    assert.deepEqual(next.rows[2].target,pending.target);
    assert.deepEqual(next.rows[2].issuedTarget,pending.issuedTarget);
    assert.equal(reviewAdaptiveRest(next,slot,next.lastEventAt).status,'rest_hold');
    assert.equal(applyScheduledWorkoutEvent(accepted.workspace,req).reason,'ALREADY_APPLIED');
    assert.equal(reviewAdaptiveRest({...state,timer:null},slot,state.lastEventAt).status,'rest_hold');
    const compromised=structuredClone(state);
    compromised.rows[1].actual.techniqueBreakdown=true;
    assert.equal(reviewAdaptiveRest(compromised,slot,state.lastEventAt).status,'rest_hold');
});

test('screen coaching review accepts exact clocked advice without changing issued targets or actuals',async()=>{
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    let current=setup();current.plans[0].preferences.liveAdjustmentEnabled=true;
    current.plans[0].preferences.adaptiveRestEnabled=true;
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);return true;
    }};
    const controller=createBrowserTrainingController(store),request=startReq(current),wall=request.issuedAt;
    let elapsedMs=0,ids=0;
    const clock=()=>({elapsedMs,wallMs:wall+elapsedMs,timebaseId:'screen-advice-clock'});
    assert.equal((await controller.start({...request,clockSample:clock()})).status,'training_ready');
    const session=createTrainingScreenSession(controller,{clock,today:()=>request.today,newId:()=> 'advice-event-'+(++ids)});
    let screen=await session.read();
    assert.equal(screen.status,'training_screen_ready');
    const slot=current.activeWorkout.rows[0].identity.slotId;
    for(let i=0;i<2;i++){
        elapsedMs+=1000;const row=current.activeWorkout.rows[i];
        const result=await session.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
            type:'complete',rowId:row.id,actual:{load:row.target.load,reps:6,rir:0,unit:'lb'}});
        assert.equal(result.status,'training_ready',JSON.stringify(result));
    }
    const before=structuredClone(current);
    const context=()=>({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision});
    const review=await session.reviewWorkoutAdvice({...context(),slotId:slot});
    assert.equal(review.status,'workout_advice_ready',JSON.stringify(review));
    assert.equal(review.rest.status,'rest_review');
    assert.equal(review.live.status,'live_review');
    assert.deepEqual(current,before);
    assert.equal((await session.acceptWorkoutAdvice({...context(),kind:'rest',adviceId:review.rest.advice.id,accepted:false})).reason,
        'EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
    session.invalidateWorkoutAdvice();
    assert.equal((await session.acceptWorkoutAdvice({...context(),kind:'rest',adviceId:review.rest.advice.id,accepted:true})).reason,'EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
    assert.deepEqual(current,before);
    // Revoking while an asynchronous read is pending must not recreate
    // approval authority when that response eventually arrives.
    const pending=session.reviewWorkoutAdvice({...context(),slotId:slot});
    session.invalidateWorkoutAdvice();
    assert.equal((await pending).reason,'WORKOUT_ADVICE_REVOKED');
    assert.deepEqual(current,before);
    const reopened=await session.reviewWorkoutAdvice({...context(),slotId:slot});
    assert.equal(reopened.status,'workout_advice_ready');
    elapsedMs+=1000;
    const rest=await session.acceptWorkoutAdvice({...context(),kind:'rest',adviceId:reopened.rest.advice.id,accepted:true});
    assert.equal(rest.status,'training_ready',JSON.stringify(rest));
    assert.equal(current.activeWorkout.timer.deadline,before.activeWorkout.timer.deadline+30000);
    assert.deepEqual(current.activeWorkout.rows.map(r=>r.issuedTarget),before.activeWorkout.rows.map(r=>r.issuedTarget));
    assert.deepEqual(current.activeWorkout.rows.map(r=>r.actual),before.activeWorkout.rows.map(r=>r.actual));
    const restApplied=structuredClone(current),restSource=restApplied.activeWorkout.events.at(-1).id;
    const restUndoRequest={...context(),sourceEventId:restSource,accepted:true};
    assert.equal((await session.undoWorkoutAdvice({...restUndoRequest,accepted:false})).reason,'EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
    assert.equal((await session.undoWorkoutAdvice({...restUndoRequest,sourceEventId:'wrong-rest'})).reason,'TUNING_UNDO_REQUIRES_LATEST_CHANGE');
    assert.deepEqual(current,restApplied);
    const restReopenedSession=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=>request.today,newId:()=> 'advice-event-'+(++ids)});
    assert.equal((await restReopenedSession.read()).status,'training_screen_ready');
    elapsedMs+=1000;
    const restUndoResult=await restReopenedSession.undoWorkoutAdvice(restUndoRequest);
    assert.equal(restUndoResult.status,'training_ready',JSON.stringify(restUndoResult));
    assert.equal(current.activeWorkout.events.at(-1).type,'undo_rest_advice');
    assert.equal(current.revision,restApplied.revision+1);
    assert.deepEqual(current.activeWorkout.rows,before.activeWorkout.rows);
    assert.deepEqual(current.activeWorkout.timer,before.activeWorkout.timer);
    assert.deepEqual(current.activeWorkout.issuance,before.activeWorkout.issuance);
    assert.deepEqual(current.plans,before.plans);
    assert.deepEqual(current.coachingReceipts,before.coachingReceipts);
    assert.deepEqual(current.finishedWorkouts,before.finishedWorkouts);
    assert.deepEqual(restoreWorkout(current.activeWorkout).state,current.activeWorkout);
    assert.equal((await restReopenedSession.undoWorkoutAdvice(restUndoRequest)).reason,'WORKOUT_VIEW_STALE');
    console.log('M3E_SCREEN_REST_UNDO',JSON.stringify({explicit:true,wrongSourceRefused:true,coldAdapter:true,oneCommit:true,exactRows:true,originalDeadline:true,issuance:true,history:true,coldReplay:true,staleRefused:true}));
    const restAgain=await session.reviewWorkoutAdvice({...context(),slotId:slot});
    assert.equal(restAgain.rest.status,'rest_review');
    assert.equal((await session.acceptWorkoutAdvice({...context(),kind:'rest',adviceId:restAgain.rest.advice.id,accepted:true})).status,'training_ready');
    assert.equal(current.activeWorkout.timer.deadline,before.activeWorkout.timer.deadline+30000);
    const beforeLive=structuredClone(current);
    const fresh=await session.reviewWorkoutAdvice({...context(),slotId:slot});
    assert.equal(fresh.live.status,'live_review');
    assert.equal(fresh.rest.status,'rest_hold');
    assert.equal((await session.acceptWorkoutAdvice({...context(),kind:'live',adviceId:review.live.advice.id,accepted:true})).reason,
        'EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
    elapsedMs+=1000;
    const changed=await session.acceptWorkoutAdvice({...context(),kind:'live',adviceId:fresh.live.advice.id,accepted:true});
    assert.equal(changed.status,'training_ready',JSON.stringify(changed));
    assert.equal(current.activeWorkout.rows[2].target.load,before.activeWorkout.rows[2].target.load-2.5);
    assert.deepEqual(current.activeWorkout.rows.map(r=>r.issuedTarget),before.activeWorkout.rows.map(r=>r.issuedTarget));
    assert.deepEqual(current.activeWorkout.rows.map(r=>r.actual),before.activeWorkout.rows.map(r=>r.actual));
    assert.deepEqual(current.plans,before.plans);
    assert.deepEqual(restoreWorkout(current.activeWorkout).state,current.activeWorkout);
    console.log('M3E_REVIEWED_TUNING_CONSENT',JSON.stringify({declineReadOnly:true,closeRevoked:true,inFlightReadRevoked:true,freshReviewAccepted:true,
        restFirst:true,staleLiveRefused:true,loadSecond:true,issuedTargetsUnchanged:true,actualsUnchanged:true,planUnchanged:true,coldReplay:true}));
    const applied=structuredClone(current),sourceEventId=applied.activeWorkout.events.at(-1).id;
    const undoRequest={...context(),sourceEventId,accepted:true};
    assert.equal((await session.undoWorkoutAdvice({...undoRequest,accepted:false})).reason,'EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
    assert.equal((await session.undoWorkoutAdvice({...undoRequest,sourceEventId:'not-the-event'})).reason,'TUNING_UNDO_REQUIRES_LATEST_CHANGE');
    assert.deepEqual(current,applied);
    // New adapter instance: Undo authority is derived from durable events,
    // not a transient review dialog or snackbar.
    const reopenedSession=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=>request.today,newId:()=> 'advice-event-'+(++ids)});
    assert.equal((await reopenedSession.read()).status,'training_screen_ready');
    elapsedMs+=1000;
    const undone=await reopenedSession.undoWorkoutAdvice(undoRequest);
    assert.equal(undone.status,'training_ready',JSON.stringify(undone));
    assert.equal(current.revision,applied.revision+1);
    assert.equal(current.activeWorkout.events.at(-1).type,'undo_live_advice');
    assert.deepEqual(current.activeWorkout.rows,beforeLive.activeWorkout.rows);
    assert.deepEqual(current.activeWorkout.timer,beforeLive.activeWorkout.timer);
    assert.deepEqual(current.activeWorkout.issuance,beforeLive.activeWorkout.issuance);
    assert.deepEqual(current.plans,beforeLive.plans);
    assert.deepEqual(current.coachingReceipts,beforeLive.coachingReceipts);
    assert.deepEqual(current.finishedWorkouts,beforeLive.finishedWorkouts);
    assert.deepEqual(restoreWorkout(current.activeWorkout).state,current.activeWorkout);
    const undoneSnapshot=structuredClone(current);
    assert.equal((await reopenedSession.undoWorkoutAdvice(undoRequest)).reason,'WORKOUT_VIEW_STALE');
    assert.deepEqual(current,undoneSnapshot);
    console.log('M3E_SCREEN_TUNING_UNDO',JSON.stringify({explicit:true,wrongEventRefused:true,coldAdapter:true,oneCommit:true,exactRows:true,timer:true,issuance:true,history:true,coldReplay:true,staleRefused:true}));

});

test('finished straight-set history corrections append an audit event and rebuild records atomically',async()=>{
    let w=setup();
    for(const [date,id] of [['2026-12-01','history-first'],['2026-12-03','history-other'],['2026-12-05','history-second']]){
        const r=startScheduledWorkout(w,startReq(w,date,id));
        assert.equal(r.status,'training_ready',JSON.stringify(r));
        w=complete(r.workspace).result.workspace;
    }
    const before=structuredClone(w),snapshot=w.finishedWorkouts[0],row=snapshot.rows[0];
    const req={expectedWorkspaceRevision:w.revision,event:{id:'correct-history-first',workoutId:snapshot.workoutId,
        type:'correct_finished_actual',expectedRevision:snapshot.revision,at:Date.parse('2026-12-06T15:00Z'),
        rowId:row.id,before:structuredClone(row.actual),actual:{...row.actual,load:50}}};
    assert.ok(reviewScheduledPerformance(w).events.some(e=>e.workoutId==='history-second'&&e.metric==='heaviestLoad'));
    const stale=structuredClone(req);stale.event.before.load=999;
    assert.equal(applyScheduledWorkoutEvent(w,stale).reason,'STALE_OR_INVALID_HISTORY_CORRECTION');
    const changed=applyScheduledWorkoutEvent(w,req);
    assert.equal(changed.status,'training_ready',JSON.stringify(changed));
    assert.equal(changed.reason,'HISTORY_ACTUAL_CORRECTED');
    const next=changed.workspace,corrected=next.finishedWorkouts[0];
    assert.deepEqual(w,before);assert.deepEqual(next.plans,w.plans);
    assert.deepEqual(next.finishedWorkouts.slice(1),w.finishedWorkouts.slice(1));
    assert.equal(corrected.finishedAt,snapshot.finishedAt);
    assert.deepEqual(corrected.events.slice(0,-1),snapshot.events);
    assert.deepEqual(corrected.rows[0].issuedTarget,row.issuedTarget);
    assert.equal(corrected.rows[0].actual.load,50);
    assert.equal(next.coachingReceipts[0].sets[0].load,50);
    assert.equal(changed.correction.notifyNewPR,false);
    assert.deepEqual(changed.correction.affectedLaterWorkouts,['history-second']);
    assert.ok(!changed.performance.events.some(e=>e.workoutId==='history-second'&&e.metric==='heaviestLoad'));
    assert.deepEqual(reviewScheduledPerformance(JSON.parse(JSON.stringify(next))),changed.performance);
    assert.equal(applyScheduledWorkoutEvent(next,req).reason,'ALREADY_APPLIED');
    const active=startScheduledWorkout(w,startReq(w,'2026-12-07','active-lock')).workspace;
    assert.equal(applyScheduledWorkoutEvent(active,{...req,expectedWorkspaceRevision:active.revision}).reason,'ACTIVE_WORKOUT_LOCK');
    let saved=w;
    const store={read:async()=>saved,compareAndSwap:async(expected,replacement)=>{
        assert.equal(expected.revision,w.revision);assert.equal(expected.fingerprint,await fingerprint(w));
        saved=replacement;return true;
    }};
    const committed=await commitScheduledTraining(store,req,'event');
    assert.equal(committed.status,'training_ready');assert.deepEqual(saved,next);
});

test('actual reviewed history correction undo restores exact evidence without rewriting issuance',async()=>{
    let w=setup();
    for(const [date,id] of [['2026-12-01','undo-first'],['2026-12-03','undo-other'],['2026-12-05','undo-second']]){
        const r=startScheduledWorkout(w,startReq(w,date,id));
        assert.equal(r.status,'training_ready',JSON.stringify(r));
        w=complete(r.workspace).result.workspace;
    }
    const original=structuredClone(w),snapshot=w.finishedWorkouts[0],row=snapshot.rows[0];
    const correction={expectedWorkspaceRevision:w.revision,event:{id:'history-correction',workoutId:snapshot.workoutId,
        type:'correct_finished_actual',expectedRevision:snapshot.revision,at:Date.parse('2026-12-06T15:00Z'),
        rowId:row.id,before:structuredClone(row.actual),actual:{...row.actual,load:50,rirSource:'prefilled'}}};
    const changed=applyScheduledWorkoutEvent(w,correction);
    assert.equal(changed.status,'training_ready',JSON.stringify(changed));
    let saved=JSON.parse(JSON.stringify(changed.workspace));
    const store={read:async()=>structuredClone(saved),compareAndSwap:async(expected,replacement)=>{
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved))return false;
        saved=structuredClone(replacement);return true;
    }};
    const controller=createBrowserTrainingController(store);
    const args={workspaceRevision:saved.revision,workoutId:snapshot.workoutId,
        workoutRevision:saved.finishedWorkouts[0].revision,sourceEventId:'history-correction',
        id:'undo-history-correction',at:Date.parse('2026-12-07T15:00Z')};
    const beforeReview=structuredClone(saved);
    assert.equal((await controller.reviewHistoryCorrectionUndo({...args,sourceEventId:'wrong'})).reason,'HISTORY_UNDO_REQUIRES_LATEST_CORRECTION');
    const review=await controller.reviewHistoryCorrectionUndo(args);
    assert.equal(review.status,'history_correction_review',JSON.stringify(review));
    assert.deepEqual(saved,beforeReview);
    assert.deepEqual(review.proposal.request.event.actual,row.actual);
    const forged=structuredClone(review.proposal.request);forged.event.actual.load=55;
    assert.equal(applyScheduledWorkoutEvent(saved,forged).reason,'HISTORY_UNDO_REQUIRES_LATEST_CORRECTION');
    const history=await controller.readHistory({filter:{workoutId:snapshot.workoutId}});
    assert.equal(history.status,'training_history_ready',JSON.stringify(history));
    assert.deepEqual(history.workouts[0].historyCorrectionUndo,{sourceEventId:'history-correction',rowId:row.id,
        at:correction.event.at,mayReview:true});
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{
        clock:()=>({wallMs:args.at}),today:()=> '2026-12-07',newId:()=>args.id});
    const mountedReview=await screen.reviewHistoryCorrectionUndo(args);
    assert.equal(mountedReview.status,'history_correction_review',JSON.stringify(mountedReview));
    assert.equal(mountedReview.approvalFingerprint,review.approvalFingerprint);
    assert.equal((await screen.acceptHistoryCorrection({fingerprint:mountedReview.approvalFingerprint,accepted:false})).reason,
        'EXACT_HISTORY_CORRECTION_APPROVAL_REQUIRED');
    assert.equal((await screen.acceptHistoryCorrection({fingerprint:'wrong',accepted:true})).reason,
        'EXACT_HISTORY_CORRECTION_APPROVAL_REQUIRED');
    assert.deepEqual(saved,beforeReview);
    const undone=await screen.acceptHistoryCorrection({fingerprint:mountedReview.approvalFingerprint,accepted:true,
        filter:{workoutId:snapshot.workoutId}});
    assert.equal(undone.status,'training_ready',JSON.stringify(undone));
    assert.equal(undone.history?.workouts[0]?.historyCorrectionUndo,null);
    const restored=saved.finishedWorkouts[0];
    assert.deepEqual(restored.rows,snapshot.rows);
    assert.deepEqual(restored.issuance,snapshot.issuance);
    assert.equal(restored.finishedAt,snapshot.finishedAt);
    assert.deepEqual(restored.events.slice(0,-2),snapshot.events);
    assert.equal(restored.events.at(-1).undoCorrectionId,'history-correction');
    assert.deepEqual(saved.plans,original.plans);
    assert.deepEqual(saved.finishedWorkouts.slice(1),original.finishedWorkouts.slice(1));
    const expectedReceipts=original.coachingReceipts.map(receipt=>receipt.workoutId===snapshot.workoutId?
        {...receipt,sessionRevision:restored.revision}:receipt);
    assert.equal(restored.revision,snapshot.revision+2);
    assert.deepEqual(saved.coachingReceipts,expectedReceipts);
    assert.deepEqual(saved.coachingReceipts.filter(r=>r.workoutId===snapshot.workoutId),workoutReceipts(restored).receipts);
    assert.deepEqual(reviewScheduledPerformance(saved),reviewScheduledPerformance(original));
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(restored))).state,restored);
    assert.equal((await controller.event(review.proposal.request)).reason,'ALREADY_APPLIED');
    assert.equal((await controller.reviewHistoryCorrectionUndo({...args,workspaceRevision:saved.revision,
        workoutRevision:restored.revision,id:'second-undo'})).reason,'HISTORY_UNDO_REQUIRES_LATEST_CORRECTION');
    console.log('M3E_HISTORY_CORRECTION_UNDO',JSON.stringify({coldReview:true,exactActual:true,forgedInverseRefused:true,
        historyPreserved:true,receiptsRestored:true,recordsRestored:true,priorIssuancePreserved:true,replay:true,duplicateRefused:true}));
});

test('observed muscle dose uses replayed four-week history and distinguishes progress from stalled performance',async()=>{
    for(const progressing of [true,false]){
        let w=setup();const p=w.plans[0];
        p.weeks=[1,2,3,4].map(week);delete p.calendar;
        const calendar=initializeCalendar(p,{});
        assert.equal(calendar.status,'calendar_ready',JSON.stringify(calendar));p.calendar=calendar.calendar;
        for(let i=0;i<8;i++){
            const date='2026-12-'+String(1+i*3).padStart(2,'0');
            const started=startScheduledWorkout(w,startReq(w,date,'dose-'+i));
            assert.equal(started.status,'training_ready',JSON.stringify(started));
            w=started.workspace;
            for(const row of w.activeWorkout.rows){
                const logged=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,
                    actual:{load:row.target.load,reps:progressing?12:10,rir:2,unit:'lb'}}));
                assert.equal(logged.status,'training_ready',JSON.stringify(logged));w=logged.workspace;
            }
            const done=applyScheduledWorkoutEvent(w,event(w,'finish'));
            assert.equal(done.status,'training_ready');w=done.workspace;
        }
        const args={workspace:w,planId:'p',catalog:EXERCISES,asOf:Date.parse('2026-12-25T15:00Z')};
        const before=structuredClone(w),r=reviewObservedVolume(args);
        assert.equal(r.status,'volume_observation_ready',JSON.stringify(r));
        assert.equal(r.comparableWeeks,4);
        assert.deepEqual(r.weeks.map(w=>w.workingSets),[6,6,6,6]);
        const biceps=r.observations.find(x=>x.target==='direct.biceps');
        assert.deepEqual(biceps.observedDirectMilliSets,[3000,3000,3000,3000]);
        assert.equal(biceps.status,progressing?'observed_progress':'review_stalled_performance');
        assert.equal(r.individualRecoveryLimitMeasured,false);assert.equal(r.automaticDoseChange,false);
        assert.deepEqual(w,before);
        const coach=structuredClone(w);
        coach.plans[0].continuous=continuousPreset('auto_coach').configuration;
        const experiment={...args,workspace:coach,target:'direct.biceps',
            feedback:{target:'direct.biceps',weekId:coach.plans[0].weeks.at(-1).id,
                recovery:'adequate',discomfort:'none',availableTime:true,wantsDoseExperiment:true}};
        const reviewed=reviewVolumeExperiment(experiment);
        if(progressing)assert.equal(reviewed.reason,'STABLE_STALLED_DOSE_REQUIRED');
        else{
            assert.equal(reviewed.status,'volume_experiment_review',JSON.stringify(reviewed));
            assert.deepEqual(reviewed.candidates,[{slotId:'upper:curl',dayId:'upper',exerciseId:'db_curl',before:3,after:4}]);
            assert.equal(reviewed.requiresConstructionAudit,true);
            assert.equal(reviewed.mayAutoApply,false);
            const protectedCoach=structuredClone(coach);
            protectedCoach.plans[0].weeks.at(-1).protectedSlotIds=['upper:curl'];
            assert.equal(reviewVolumeExperiment({...experiment,workspace:protectedCoach}).reason,'NO_UNPROTECTED_ISOLATION_EXPERIMENT_SLOT');
        }
        assert.equal(reviewVolumeExperiment({...experiment,feedback:{...experiment.feedback,recovery:'unknown'}}).reason,'EXPLICIT_CURRENT_ATHLETE_FEEDBACK_REQUIRED');
        const damaged=structuredClone(w);damaged.coachingReceipts[0].sets[0].load=999;
        assert.equal(reviewObservedVolume({...args,workspace:damaged}).reason,'LOCAL_RECEIPT_RECONCILIATION_REQUIRED');
        const missing=structuredClone(w);missing.finishedWorkouts.pop();
        assert.equal(reviewObservedVolume({...args,workspace:missing}).reason,'COMPLETE_CHRONOLOGICAL_REPLAY_REQUIRED');
        // Explicitly noncomparable actuals still count as logged straight
        // work, but must not produce a personalized volume recommendation.
        const snap=w.finishedWorkouts.at(-1),row=snap.rows[0];
        const correction=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,
            event:{id:'correct-dose-evidence',workoutId:snap.workoutId,type:'correct_finished_actual',
                expectedRevision:snap.revision,at:args.asOf,rowId:row.id,before:row.actual,
                actual:{...row.actual,nonComparable:true}}});
        assert.equal(correction.status,'training_ready',JSON.stringify(correction));
        const limited=reviewObservedVolume({...args,workspace:correction.workspace});
        assert.equal(limited.status,'volume_observation_ready');
        assert.equal(limited.comparableWeeks,0);
        const diagnosticWorkspace=structuredClone(correction.workspace);
        diagnosticWorkspace.plans[0].continuous=continuousPreset('auto_coach').configuration;
        const diagBefore=structuredClone(diagnosticWorkspace);
        const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
        const diagnosticScreen=createTrainingScreenSession(createBrowserTrainingController({
            read:async()=>structuredClone(diagnosticWorkspace),compareAndSwap:async()=>{throw Error('READ_ONLY_DIAGNOSTIC');}
        }),{today:()=> '2026-12-25',clock:()=>({timebaseId:'comparable-reason',wallMs:args.asOf,elapsedMs:0}),newId:()=> 'diagnostic'});
        assert.equal((await diagnosticScreen.read()).status,'training_screen_ready');
        const diagnostics=await diagnosticScreen.readCoachComparability({workspaceRevision:diagnosticWorkspace.revision});
        assert.equal(diagnostics.status,'volume_observation_ready',JSON.stringify(diagnostics));
        assert.equal(diagnostics.comparableWeeks,0);
        assert.equal(diagnostics.comparability.eligibleWeeks,3);
        assert.equal(diagnostics.comparability.contiguousComparableWeeks,0);
        assert.ok(diagnostics.comparability.weeks.at(-1).excluded.some(e=>e.reasons.includes('ADVERSE_OR_NONCOMPARABLE_ACTUAL')));
        assert.ok(diagnostics.comparability.weeks.slice(0,-1).every(e=>e.reasons.includes('COMPARABLE_WINDOW_INTERRUPTED')));
        assert.deepEqual(diagnosticWorkspace,diagBefore);
        assert.notEqual((await diagnosticScreen.readCoachComparability({workspaceRevision:diagnosticWorkspace.revision-1})).status,'volume_observation_ready');
        console.log('M3E_COACH_COMPARABILITY_REASONS',JSON.stringify({actualScreen:true,eligibleWeeks:3,contiguousComparableWeeks:0,
            adverseReason:true,interruptedWindow:true,noWrites:true,staleRefused:true}));
        const observed=limited.observations.find(x=>x.target==='direct.biceps');
        assert.deepEqual(observed.observedDirectMilliSets,[3000,3000,3000,3000]);
        assert.deepEqual(observed.comparableDirectMilliSets,[]);
        assert.equal(observed.status,'collecting_evidence');
    }
});


test('redistributed missed sessions issue and complete the original programmed work on reviewed dates',async()=>{
    const w=setup(true),p=w.plans[0];
    const before=structuredClone(w);
    const reviewed=await reviewPlanOperation(w,{operation:'reschedule_calendar',expectedWorkspaceRevision:w.revision,
        sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
        calendar:{action:'redistribute_available',sessionId:p.calendar.entries[0].id,today:'2026-12-02',
            horizonEnd:'2026-12-10',availableDates:['2026-12-02','2026-12-05','2026-12-07','2026-12-10']}});
    assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
    const applied=await applyPlanOperation(w,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    let current=JSON.parse(JSON.stringify(applied.workspace));
    assert.deepEqual(current.plans[0].weeks,p.weeks);
    assert.deepEqual(current.plans[0].calendar.entries.map(e=>e.date),
        ['2026-12-02','2026-12-05','2026-12-10','2026-12-12']);
    const first=startScheduledWorkout(current,startReq(current,'2026-12-02','redistributed-upper'));
    assert.equal(first.status,'training_ready',JSON.stringify(first));
    assert.equal(first.workspace.activeWorkout.rows.filter(r=>r.kind==='working').length,3);
    current=complete(first.workspace).result.workspace;
    assert.equal(calendarToday(current.plans[0],'2026-12-03').issueEligible,false);
    const second=startScheduledWorkout(current,startReq(current,'2026-12-05','redistributed-lower'));
    assert.equal(second.status,'training_ready',JSON.stringify(second));
    assert.equal(second.workspace.activeWorkout.rows.filter(r=>r.kind==='working').length,3);
    current=complete(second.workspace).result.workspace;
    assert.equal(current.plans[0].weeks[0].status,'completed');
    assert.equal(current.coachingReceipts.length,2);
    assert.deepEqual(current.coachingReceipts.map(r=>r.plannedWorkingSets),[3,3]);
    assert.equal(calendarToday(current.plans[0],'2026-12-10').issueEligible,true);
    assert.deepEqual(current.history,w.history);
    assert.deepEqual(w,before);
});


test('exercise alternatives preserve dose, use exact equipment performance and do not transfer loads',async()=>{
    let w=setup();const p=w.plans[0];
    p.weeks=[1,2,3].map(week);
    for(const q of p.weeks.slice(0,2))q.sessions[0].exercises[0].exerciseId='cable_curl';
    delete p.calendar;p.calendar=initializeCalendar(p).calendar;
    for(const [i,date] of ['2026-12-01','2026-12-03','2026-12-05','2026-12-07'].entries()){
        const r=startScheduledWorkout(w,startReq(w,date,'alternative-'+i));
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=complete(r.workspace).result.workspace;
    }
    const args={workspace:w,planId:'p',weekId:w.plans[0].weeks[2].id,dayId:'upper',
        slotId:'upper:curl',catalog:EXERCISES,equipment:['cable','dumbbell','machine'],
        allowBodyweight:false,asOf:Date.parse('2026-12-10T15:00Z'),
        bindings:[{exerciseId:'cable_curl',gymId:'g',equipmentInstanceId:'machine-a',attachmentId:'none',unit:'lb'}]};
    const before=structuredClone(w),r=reviewExerciseAlternatives(args);
    assert.equal(r.status,'swap_review_ready',JSON.stringify(r));
    const cable=r.candidates.find(x=>x.exerciseId==='cable_curl');
    assert.equal(cable.history.status,'progressing');
    assert.equal(cable.history.exposures,2);
    assert.equal(cable.preservedWorkingSets,3);
    assert.equal(cable.loadTransfer,'REVIEW_SEPARATELY');
    assert.ok(cable.dose.some(t=>t.id==='direct.biceps'&&t.actual===3000));
    assert.equal(r.candidates[0].exerciseId,'cable_curl');
    assert.equal(r.measuredMuscleGrowth,false);assert.equal(r.mayAutoApply,false);
    assert.deepEqual(w,before);
    const other=reviewExerciseAlternatives({...args,bindings:[{...args.bindings[0],equipmentInstanceId:'machine-b'}]});
    assert.equal(other.candidates.find(x=>x.exerciseId==='cable_curl').history.status,'no_exact_equipment_evidence');
    const excluded=reviewExerciseAlternatives({...args,excludedExerciseIds:['cable_curl']});
    assert.ok(excluded.rejected.some(x=>x.exerciseId==='cable_curl'&&x.reason==='EQUIPMENT_OR_EXCLUSION'));
    const protectedW=structuredClone(w);protectedW.plans[0].weeks[2].protectedSlotIds=['upper:curl'];
    assert.equal(reviewExerciseAlternatives({...args,workspace:protectedW}).reason,'UNPROTECTED_PLANNED_HYPERTROPHY_SLOT_REQUIRED');
    const feedbackRequest={expectedWorkspaceRevision:w.revision,event:{
        id:'exercise-feedback-1',workoutId:w.finishedWorkouts[2].workoutId,slotId:'upper:curl',
        previousEventId:null,at:args.asOf-1000,
        feedback:{stimulus:'high',fatigue:'moderate',discomfort:'limiting',preference:'avoid'}}};
    let saved=w;
    const store={read:async()=>saved,compareAndSwap:async(expected,replacement)=>{
        assert.equal(expected.revision,w.revision);assert.equal(expected.fingerprint,await fingerprint(w));
        saved=replacement;return true;
    }};
    const recorded=await commitScheduledTraining(store,feedbackRequest,'exercise_feedback');
    assert.equal(recorded.status,'training_ready',JSON.stringify(recorded));
    assert.equal(recorded.reason,'EXERCISE_FEEDBACK_RECORDED');
    assert.deepEqual(saved.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(saved.coachingReceipts,w.coachingReceipts);
    assert.deepEqual(saved.plans,w.plans);
    assert.deepEqual(reviewScheduledPerformance(saved),reviewScheduledPerformance(w));
    const report=reviewExerciseAlternatives({...args,workspace:JSON.parse(JSON.stringify(saved))});
    const reportCable=report.candidates.find(x=>x.exerciseId==='cable_curl');
    assert.equal(reportCable.reportedFeedback.stimulus.high,1);
    assert.equal(reportCable.reportedFeedback.discomfort.limiting,1);
    assert.equal(reportCable.history.status,'discomfort_review');
    assert.notEqual(report.candidates[0].exerciseId,'cable_curl');
    assert.equal(applyExerciseFeedback(saved,feedbackRequest).reason,'ALREADY_APPLIED');
    const stale={expectedWorkspaceRevision:saved.revision,event:{...feedbackRequest.event,id:'bad-edit'}};
    assert.equal(applyExerciseFeedback(saved,stale).reason,'STALE_FEEDBACK_EVENT');
    const cleared=applyExerciseFeedback(saved,{expectedWorkspaceRevision:saved.revision,
        event:{...feedbackRequest.event,id:'clear-feedback',previousEventId:'exercise-feedback-1',
            at:args.asOf,feedback:null}});
    assert.equal(cleared.status,'training_ready');
    assert.equal(cleared.workspace.exerciseFeedbackEvents.length,2);
    const fresh=reviewExerciseAlternatives({...args,workspace:cleared.workspace});
    assert.equal(fresh.candidates.find(x=>x.exerciseId==='cable_curl').reportedFeedback.reportedExposures,0);
    assert.equal(fresh.candidates.find(x=>x.exerciseId==='cable_curl').history.status,'progressing');
    const unknown=applyExerciseFeedback(w,{...feedbackRequest,event:{...feedbackRequest.event,slotId:'missing'}});
    assert.equal(unknown.reason,'PERFORMED_EXERCISE_REQUIRED');
    const invalid=applyExerciseFeedback(w,{...feedbackRequest,event:{...feedbackRequest.event,feedback:{stimulus:'perfect'}}});
    assert.equal(invalid.reason,'INVALID_FEEDBACK_EVENT');
    const snapshot=w.finishedWorkouts[2],row=snapshot.rows[0];
    const edit=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,event:{
        id:'discomfort-correction',workoutId:snapshot.workoutId,type:'correct_finished_actual',
        expectedRevision:snapshot.revision,at:args.asOf,rowId:row.id,before:row.actual,actual:{...row.actual,pain:true}}});
    assert.equal(edit.status,'training_ready',JSON.stringify(edit));
    const flagged=reviewExerciseAlternatives({...args,workspace:edit.workspace});
    assert.equal(flagged.candidates.find(x=>x.exerciseId==='cable_curl').history.status,'discomfort_review');
    assert.notEqual(flagged.candidates[0].exerciseId,'cable_curl');
});


test('reviewed exercise swap preserves previous actuals, exact constraints and unrelated programming',async()=>{
    const preferences={split:'full_body'},visit=(id,exerciseId)=>({id,exerciseId,dayId:'upper',
        requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,
        restSeconds:90,role:'hypertrophy_isolation'});
    const phase=id=>({id,phase:'hypertrophy_accumulation',weeks:1,
        doseCurve:{entryPermille:1000,exitPermille:1000},
        days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:3,maxBarbellVisits:0}],
        visits:[visit('upper:curl','db_curl'),visit('upper:extension','overhead_cable_triceps')],
        minimumWorkingSets:6,maximumWorkingSets:6,minimumPreviousSetRatioPermille:1000,
        maximumPreviousSetRatioPermille:1000});
    const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',
        catalog:[...EXERCISES,{...structuredClone(EXERCISES.find(e=>e.id==='cable_curl')),id:'fixture_high_rep_curl',name:'Fixture High Rep Curl',practicalReps:[16,25],preferredReps:{hypertrophy:[16,20]}}],equipment:['dumbbell','cable'],allowBodyweight:false,excludedExerciseIds:[],
        athleteDoseBounds:['biceps','triceps'].map(m=>({id:'direct.'+m,min:3000,preferred:3000,max:4000,weight:3})),
        phases:[phase('h1'),phase('h2'),phase('h3')]}};
    const initial={revision:0,plans:[]},created=await reviewPlanOperation(initial,{
        operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'v1',newPlanId:'p',
        preferences,construction,calendar:{},recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created));
    let w=(await applyPlanOperation(initial,created,{accepted:true,fingerprint:created.approvalFingerprint})).workspace;
    const first=startScheduledWorkout(w,startReq(w,'2026-12-01','old-curl'));
    assert.equal(first.status,'training_ready',JSON.stringify(first));w=complete(first.workspace).result.workspace;
    const p=w.plans[0],old=p.weeks[1],before=structuredClone(w),proposed=structuredClone(construction);
    proposed.input.phases[1].visits[0].exerciseId='cable_curl';
    const request={operation:'swap_exercise',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,
        expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:[old.id],
        construction:proposed,exerciseSwap:{weekId:old.id,dayId:'upper',slotId:'upper:curl',
            exerciseId:'cable_curl',asOf:Date.parse('2026-12-02T12:00Z')}};
    const reviewed=await reviewPlanOperation(w,request);
    assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
    const next=reviewed.proposal.plan,we=next.weeks[1];
    assert.deepEqual(next.weeks[0],p.weeks[0]);
    assert.deepEqual(we.constructionLimits,old.constructionLimits);
    assert.deepEqual(we.audit,old.audit);
    assert.equal(we.sessions[0].exercises[0].exerciseId,'cable_curl');
    assert.deepEqual(we.sessions[0].exercises[1],old.sessions[0].exercises[1]);
    assert.deepEqual(we.protectedSlotIds,['upper:curl']);
    assert.deepEqual(next.calendar,p.calendar);
    assert.deepEqual(w,before);
    const applied=await applyPlanOperation(w,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    assert.deepEqual(applied.workspace.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(applied.workspace.coachingReceipts,w.coachingReceipts);
    // Browser whole-block replacement must preserve an exact, usable
    // construction recipe, not leave Optimize/Refresh silently stale.
    const recipeRequest={...structuredClone(request),recordConstructionRecipe:true};
    const recipeReview=await reviewPlanOperation(w,recipeRequest);
    assert.equal(recipeReview.status,'operation_review',JSON.stringify(recipeReview));
    const recipeApplied=await applyPlanOperation(w,recipeReview,{accepted:true,fingerprint:recipeReview.approvalFingerprint});
    assert.equal(recipeApplied.status,'operation_applied_for_persistence',JSON.stringify(recipeApplied));
    const reopened=JSON.parse(JSON.stringify(recipeApplied.workspace)),rp=reopened.plans[0];
    const restored=await restoreSavedConstruction(rp,construction.input.catalog);
    assert.equal(restored.status,'saved_construction_ready',JSON.stringify(restored));
    assert.equal(restored.construction.input.phases[1].visits[0].exerciseId,'cable_curl');
    assert.deepEqual(reopened.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(rp.weeks[0],p.weeks[0]);
    assert.deepEqual(rp.weeks[2],p.weeks[2]);
    const copy=await reviewPlanOperation(reopened,{operation:'duplicate',sourcePlanId:rp.id,
        expectedWorkspaceRevision:reopened.revision,expectedPlanRevision:rp.revision,targetPolicyVersion:rp.policyVersion,
        newPlanId:'after-swap-copy',calendar:{},construction:restored.construction,recordConstructionRecipe:true});
    assert.equal(copy.status,'operation_review',JSON.stringify(copy));
    assert.equal(copy.proposal.plan.weeks[1].sessions[0].exercises[0].exerciseId,'cable_curl');
    const relaxed=structuredClone(request);relaxed.construction.input.phases[1].days[0].maximumSeconds++;
    assert.equal((await reviewPlanOperation(w,relaxed)).reason,'SWAP_CONSTRAINT_CHANGE');
    const equipment=structuredClone(request);equipment.construction.input.equipment.push('machine');
    assert.equal((await reviewPlanOperation(w,equipment)).reason,'SWAP_CONSTRAINT_CHANGE');
    const altered=structuredClone(request);altered.construction.input.phases[1].visits[1].exerciseId='cable_triceps';
    assert.equal((await reviewPlanOperation(w,altered)).reason,'SWAP_CHANGED_UNRELATED_PROGRAMMING');
    const legacy=structuredClone(w);delete legacy.plans[0].weeks[1].constructionLimits.swapPolicy;
    assert.equal((await reviewPlanOperation(legacy,request)).reason,'SWAP_ORIGINAL_CONSTRAINTS_REQUIRED');
    const adaptedRequest=structuredClone(request);
    adaptedRequest.exerciseSwap.exerciseId='fixture_high_rep_curl';
    adaptedRequest.construction.input.phases[1].visits[0].exerciseId='fixture_high_rep_curl';
    assert.equal((await reviewPlanOperation(w,adaptedRequest)).reason,'ELIGIBLE_SWAP_REVIEW_REQUIRED');
    adaptedRequest.exerciseSwap.prescriptionMode='review_catalog_prescription';
    adaptedRequest.exerciseSwap.reviewedTiming={activeSeconds:47,setupSeconds:60};
    Object.assign(adaptedRequest.construction.input.phases[1].visits[0],adaptedRequest.exerciseSwap.reviewedTiming);
    const adapted=await reviewPlanOperation(w,adaptedRequest);
    assert.equal(adapted.status,'operation_review',JSON.stringify(adapted));
    const changed=adapted.proposal.plan.weeks[1];
    assert.deepEqual(changed.sessions[0].exercises[0].prescription.reps,[16,20]);
    assert.equal(changed.sessions[0].exercises[0].prescription.rir,old.sessions[0].exercises[0].prescription.rir);
    assert.equal(changed.sessions[0].exercises[0].prescription.restSeconds,90);
    assert.equal(changed.sessions[0].exercises[0].sets,3);
    assert.deepEqual(changed.sessions[0].exercises[1],old.sessions[0].exercises[1]);
    assert.deepEqual(changed.constructionLimits,old.constructionLimits);
    assert.ok(changed.audit.days[0].seconds>old.audit.days[0].seconds);
    const adaptedApplied=await applyPlanOperation(w,adapted,{accepted:true,fingerprint:adapted.approvalFingerprint});
    assert.equal(adaptedApplied.status,'operation_applied_for_persistence',JSON.stringify(adaptedApplied));
    assert.deepEqual(adaptedApplied.workspace.finishedWorkouts,w.finishedWorkouts);
    const longerRest=structuredClone(adaptedRequest);
    longerRest.exerciseSwap.reviewedRestSeconds=120;
    Object.assign(longerRest.construction.input.phases[1].visits[0],{restSeconds:120,reviewedRestSeconds:120});
    const restReview=await reviewPlanOperation(w,longerRest);
    assert.equal(restReview.status,'operation_review',JSON.stringify(restReview));
    const longerWeek=restReview.proposal.plan.weeks[1],restRow=longerWeek.sessions[0].exercises[0];
    assert.equal(restRow.prescription.restSeconds,120);
    assert.equal(restRow.prescription.restAdjustment.referenceSeconds,90);
    assert.equal(restRow.sets,3);
    assert.equal(longerWeek.audit.days[0].seconds,changed.audit.days[0].seconds+60);
    assert.deepEqual(longerWeek.constructionLimits,old.constructionLimits);
    const restApplied=await applyPlanOperation(w,restReview,{accepted:true,fingerprint:restReview.approvalFingerprint});
    assert.equal(restApplied.status,'operation_applied_for_persistence',JSON.stringify(restApplied));
    const restStart=startReq(restApplied.workspace,'2026-12-03','reviewed-rest-swap');
    restStart.equipment[0].calibrationLoad=35;
    const restIssued=startScheduledWorkout(restApplied.workspace,restStart);
    assert.equal(restIssued.status,'training_ready',JSON.stringify(restIssued));
    let live=restIssued.workspace;
    const firstRow=live.activeWorkout.rows.find(r=>r.kind==='working'&&r.identity.slotId==='upper:curl');
    assert.equal(firstRow.issuedTarget.restSeconds,120);
    assert.equal(firstRow.issuedTarget.load,35);
    const loggedRest=applyScheduledWorkoutEvent(live,event(live,'complete',{rowId:firstRow.id,
        actual:{load:firstRow.target.load,reps:firstRow.target.reps,rir:firstRow.target.rir,unit:'lb'}}));
    assert.equal(loggedRest.status,'training_ready',JSON.stringify(loggedRest));
    live=JSON.parse(JSON.stringify(loggedRest.workspace));
    assert.equal(live.activeWorkout.timer.deadline-live.activeWorkout.timer.startedAt,120000);
    const remaining=live.activeWorkout.rows.filter(r=>r.status==='pending');
    for(const row of remaining){
        const done=applyScheduledWorkoutEvent(live,event(live,'complete',{rowId:row.id,
            actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}}));
        assert.equal(done.status,'training_ready',JSON.stringify(done));live=done.workspace;
    }
    const restFinished=applyScheduledWorkoutEvent(live,event(live,'finish'));
    assert.equal(restFinished.status,'training_ready',JSON.stringify(restFinished));
    assert.equal(restFinished.workspace.coachingReceipts.findLast(r=>r.identity.slotId==='upper:curl').identity.exerciseId,'fixture_high_rep_curl');

    const shorterRest=structuredClone(longerRest);shorterRest.exerciseSwap.reviewedRestSeconds=60;
    Object.assign(shorterRest.construction.input.phases[1].visits[0],{restSeconds:60,reviewedRestSeconds:60});
    assert.equal((await reviewPlanOperation(w,shorterRest)).reason,'ELIGIBLE_SWAP_REVIEW_REQUIRED');
    const unauthorizedRest=structuredClone(longerRest);delete unauthorizedRest.exerciseSwap.reviewedRestSeconds;
    assert.notEqual((await reviewPlanOperation(w,unauthorizedRest)).status,'operation_review');
    const adaptiveReswapWorkspace=JSON.parse(JSON.stringify(adaptedApplied.workspace));
    const adaptiveReswap={...structuredClone(request),expectedWorkspaceRevision:adaptiveReswapWorkspace.revision,
        expectedPlanRevision:adaptiveReswapWorkspace.plans[0].revision,construction:structuredClone(construction)};
    adaptiveReswap.exerciseSwap.exerciseId='db_curl';
    adaptiveReswap.exerciseSwap.replaceRecordedExerciseId='fixture_high_rep_curl';
    adaptiveReswap.exerciseSwap.prescriptionMode='review_catalog_prescription';
    adaptiveReswap.exerciseSwap.reviewedTiming={activeSeconds:47,setupSeconds:60};
    Object.assign(adaptiveReswap.construction.input.phases[1].visits[0],adaptiveReswap.exerciseSwap.reviewedTiming);
    const adaptedAgain=await reviewPlanOperation(adaptiveReswapWorkspace,adaptiveReswap);
    assert.equal(adaptedAgain.status,'operation_review',JSON.stringify(adaptedAgain));
    const adaptedAgainApplied=await applyPlanOperation(adaptiveReswapWorkspace,adaptedAgain,
        {accepted:true,fingerprint:adaptedAgain.approvalFingerprint});
    assert.equal(adaptedAgainApplied.status,'operation_applied_for_persistence',JSON.stringify(adaptedAgainApplied));
    const againWeek=adaptedAgainApplied.workspace.plans[0].weeks[1];
    assert.equal(againWeek.sessions[0].exercises[0].exerciseId,'db_curl');
    assert.deepEqual(againWeek.sessions[0].exercises[0].prescription.reps,[10,15]);
    assert.equal(againWeek.sessions[0].exercises[0].sets,3);
    assert.deepEqual(againWeek.protectedSlotIds,['upper:curl']);
    assert.deepEqual(againWeek.sessions[0].exercises[1],old.sessions[0].exercises[1]);
    assert.deepEqual(adaptedAgainApplied.workspace.finishedWorkouts,w.finishedWorkouts);
    const adaptiveNoConsent=structuredClone(adaptiveReswap);delete adaptiveNoConsent.exerciseSwap.replaceRecordedExerciseId;
    assert.equal((await reviewPlanOperation(adaptiveReswapWorkspace,adaptiveNoConsent)).reason,'ELIGIBLE_SWAP_REVIEW_REQUIRED');
    const adaptiveManual=structuredClone(adaptiveReswapWorkspace);
    adaptiveManual.plans[0].weeks[1].sessions[0].exercises[0].userOwned=true;
    assert.equal((await reviewPlanOperation(adaptiveManual,adaptiveReswap)).reason,'ELIGIBLE_SWAP_REVIEW_REQUIRED');

    const insufficientTime=structuredClone(adaptedRequest);
    insufficientTime.exerciseSwap.reviewedTiming.activeSeconds=35;
    insufficientTime.construction.input.phases[1].visits[0].activeSeconds=35;
    assert.equal((await reviewPlanOperation(w,insufficientTime)).reason,'SWAP_REVIEWED_TIMING_REQUIRED');
    const relaxedAdaptive=structuredClone(adaptedRequest);relaxedAdaptive.construction.input.phases[1].days[0].maximumSeconds++;
    assert.equal((await reviewPlanOperation(w,relaxedAdaptive)).reason,'SWAP_CONSTRAINT_CHANGE');
    const multi=structuredClone(request);
    multi.scopeWeekIds=p.weeks.slice(1).map(x=>x.id);
    delete multi.exerciseSwap.weekId;multi.exerciseSwap.weekIds=[...multi.scopeWeekIds];
    multi.construction.input.phases[2].visits[0].exerciseId='cable_curl';
    const multiReview=await reviewPlanOperation(w,multi);
    assert.equal(multiReview.status,'operation_review',JSON.stringify(multiReview));
    assert.equal(multiReview.proposal.transition.exerciseSwap.reviews.length,2);
    assert.deepEqual(multiReview.proposal.plan.weeks[0],p.weeks[0]);
    for(const [i,replacement] of multiReview.proposal.plan.weeks.slice(1).entries()){
        const source=p.weeks[i+1];
        assert.equal(replacement.sessions[0].exercises[0].exerciseId,'cable_curl');
        assert.deepEqual(replacement.sessions[0].exercises[1],source.sessions[0].exercises[1]);
        assert.deepEqual(replacement.audit,source.audit);
        assert.deepEqual(replacement.constructionLimits,source.constructionLimits);
        assert.deepEqual(replacement.protectedSlotIds,['upper:curl']);
    }
    const multiApplied=await applyPlanOperation(w,multiReview,{accepted:true,fingerprint:multiReview.approvalFingerprint});
    assert.equal(multiApplied.status,'operation_applied_for_persistence',JSON.stringify(multiApplied));
    assert.deepEqual(multiApplied.workspace.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(multiApplied.workspace.coachingReceipts,w.coachingReceipts);
    assert.deepEqual(multiApplied.workspace.plans[0].calendar,p.calendar);
    for(const operation of ['restart','duplicate']){
        const copy=await reviewPlanOperation(multiApplied.workspace,{operation,
            expectedWorkspaceRevision:multiApplied.workspace.revision,sourcePlanId:p.id,
            expectedPlanRevision:multiApplied.workspace.plans[0].revision,
            targetPolicyVersion:p.policyVersion,newPlanId:'swap-copy-'+operation,
            construction:structuredClone(multi.construction)});
        assert.equal(copy.status,'operation_review',JSON.stringify(copy));
        for(const week of copy.proposal.plan.weeks.slice(1)){
            assert.deepEqual(week.protectedSlotIds,['upper:curl']);
            assert.deepEqual(week.exerciseSwapSelections,[{policyVersion:'exercise-swap-selection-v1',slotId:'upper:curl',exerciseId:'cable_curl'}]);
        }
        const accepted=await applyPlanOperation(multiApplied.workspace,copy,{accepted:true,fingerprint:copy.approvalFingerprint});
        assert.equal(accepted.status,'operation_applied_for_persistence',JSON.stringify(accepted));
        assert.deepEqual(accepted.workspace.plans[0],multiApplied.workspace.plans[0]);
    }
    const reswapWorkspace=JSON.parse(JSON.stringify(multiApplied.workspace));
    const reswap={...structuredClone(multi),expectedWorkspaceRevision:reswapWorkspace.revision,
        expectedPlanRevision:reswapWorkspace.plans[0].revision,construction:structuredClone(construction),
        exerciseSwap:{...structuredClone(multi.exerciseSwap),exerciseId:'db_curl',replaceRecordedExerciseId:'cable_curl'}};
    const renewed=await reviewPlanOperation(reswapWorkspace,reswap);
    assert.equal(renewed.status,'operation_review',JSON.stringify(renewed));
    const replacedAgain=await applyPlanOperation(reswapWorkspace,renewed,{accepted:true,fingerprint:renewed.approvalFingerprint});
    assert.equal(replacedAgain.status,'operation_applied_for_persistence',JSON.stringify(replacedAgain));
    for(const week of replacedAgain.workspace.plans[0].weeks.slice(1)){
        assert.equal(week.sessions[0].exercises[0].exerciseId,'db_curl');
        assert.deepEqual(week.protectedSlotIds,['upper:curl']);
        assert.deepEqual(week.exerciseSwapSelections,[{policyVersion:'exercise-swap-selection-v1',slotId:'upper:curl',exerciseId:'db_curl'}]);
    }
    assert.deepEqual(replacedAgain.workspace.finishedWorkouts,w.finishedWorkouts);
    assert.deepEqual(replacedAgain.workspace.coachingReceipts,w.coachingReceipts);
    const noRenewedConsent=structuredClone(reswap);delete noRenewedConsent.exerciseSwap.replaceRecordedExerciseId;
    assert.equal((await reviewPlanOperation(reswapWorkspace,noRenewedConsent)).reason,'ELIGIBLE_SWAP_REVIEW_REQUIRED');
    const staleConsent=structuredClone(reswap);staleConsent.exerciseSwap.replaceRecordedExerciseId='other_curl';
    assert.equal((await reviewPlanOperation(reswapWorkspace,staleConsent)).reason,'RECORDED_SWAP_CHOICE_REQUIRED');
    const unrecorded=structuredClone(reswapWorkspace);delete unrecorded.plans[0].weeks[2].exerciseSwapSelections;
    assert.equal((await reviewPlanOperation(unrecorded,reswap)).reason,'RECORDED_SWAP_CHOICE_REQUIRED');
    const manualChoice=structuredClone(reswapWorkspace);manualChoice.plans[0].weeks[2].sessions[0].exercises[0].userOwned=true;
    assert.equal((await reviewPlanOperation(manualChoice,reswap)).reason,'ELIGIBLE_SWAP_REVIEW_REQUIRED');

    const protectedMulti=structuredClone(w);protectedMulti.plans[0].weeks[2].protectedSlotIds=['upper:curl'];
    assert.equal((await reviewPlanOperation(protectedMulti,multi)).reason,'ELIGIBLE_SWAP_REVIEW_REQUIRED');
    const partial=structuredClone(multi);partial.construction.input.phases[2].visits[0].exerciseId='db_curl';
    assert.notEqual((await reviewPlanOperation(w,partial)).status,'operation_review');
    const duplicate=structuredClone(multi);duplicate.scopeWeekIds.push(old.id);duplicate.exerciseSwap.weekIds.push(old.id);
    assert.equal((await reviewPlanOperation(w,duplicate)).reason,'INVALID_SWAP_SCOPE_OR_ACTIVE_WORKOUT');
    const completed=structuredClone(multi);completed.scopeWeekIds.unshift(p.weeks[0].id);
    completed.exerciseSwap.weekIds.unshift(p.weeks[0].id);
    assert.equal((await reviewPlanOperation(w,completed)).reason,'ELIGIBLE_SWAP_REVIEW_REQUIRED');
    assert.deepEqual(w,before);
    const start=startReq(applied.workspace,'2026-12-03','new-curl');
    start.equipment[0].calibrationLoad=35;
    const issued=startScheduledWorkout(applied.workspace,start);
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    const rows=issued.workspace.activeWorkout.rows.filter(r=>r.kind==='working'&&r.identity.slotId==='upper:curl');
    assert.equal(rows.length,3);
    assert.ok(rows.every(r=>r.identity.exerciseId==='cable_curl'&&r.issuedTarget.load===35));
    const logged=complete(issued.workspace).result.workspace;
    assert.equal(logged.coachingReceipts.findLast(r=>r.identity.slotId==='upper:curl').identity.exerciseId,'cable_curl');
    assert.equal(logged.plans[0].weeks[1].status,'completed');
});

test('clocked scheduled training persists exact clock anchors in the event CAS and resumes after wall rollback',async()=>{
    let current=setup(),writes=0;
    const store={read:async()=>JSON.parse(JSON.stringify(current)),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=JSON.parse(JSON.stringify(next));writes++;return true;
    }};
    const request=startReq(current),wall=request.issuedAt;
    const sample=(elapsedMs,wallMs=wall+elapsedMs,timebaseId='boot-a')=>({elapsedMs,wallMs,timebaseId});
    const start=await commitScheduledTraining(store,{...request,clockSample:sample(0)},'start');
    assert.equal(start.status,'training_ready',JSON.stringify(start));assert.equal(writes,1);
    assert.equal(current.workoutClockAnchor.revision,0);
    const q=event(current,'complete',{rowId:current.activeWorkout.rows[0].id,
        actual:{load:40,reps:10,rir:2,unit:'lb'}});
    const first={...q,clockSample:sample(1000)};
    assert.equal((await commitScheduledTraining(store,first,'event')).status,'training_ready');
    const afterFirst=structuredClone(current);
    assert.equal(current.workoutClockAnchor.revision,1);
    const bypass=event(current,'complete',{rowId:current.activeWorkout.rows[1].id,
        actual:{load:40,reps:10,rir:2,unit:'lb'}});
    assert.equal(applyScheduledWorkoutEvent(current,bypass).reason,'CLOCKED_EVENT_REQUIRES_CLOCK_AUTHORITY');
    assert.deepEqual(current,afterFirst);
    assert.equal((await commitScheduledTraining(store,first,'event')).reason,'ALREADY_APPLIED');
    assert.equal(writes,2);
    const rollback=sample(31000,wall-3600000);
    const projected=reviewScheduledWorkoutClock(current,rollback);
    assert.equal(projected.remainingSeconds,60);
    assert.equal(projected.wallDiscontinuity,true);
    const next=event(current,'complete',{rowId:current.activeWorkout.rows[1].id,
        actual:{load:40,reps:11,rir:2,unit:'lb'},at:projected.logicalNow});
    assert.equal((await commitScheduledTraining(store,{...next,clockSample:sample(1,wall,'boot-b')},'event')).reason,
        'CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED');
    assert.equal((await commitScheduledTraining(store,next,'event')).status,'training_unresolved');
    assert.equal((await commitScheduledTraining(store,{...next,clockSample:rollback,event:{...next.event,at:wall}},'event')).reason,
        'EXACT_PROJECTED_EVENT_TIME_REQUIRED');
    assert.deepEqual(current,afterFirst);
    assert.equal((await commitScheduledTraining(store,{...next,clockSample:rollback},'event')).status,'training_ready');
    assert.deepEqual(current.activeWorkout.rows[0],afterFirst.activeWorkout.rows[0]);
    assert.equal(reviewScheduledWorkoutClock(current,sample(41000,wall-3590000)).remainingSeconds,80);
    const skipSample=sample(42000,wall-3589000),skipClock=reviewScheduledWorkoutClock(current,skipSample);
    const skip={...event(current,'skip',{rowId:current.activeWorkout.rows[2].id,at:skipClock.logicalNow}),clockSample:skipSample};
    assert.equal((await commitScheduledTraining(store,skip,'event')).status,'training_ready');
    const finishSample=sample(43000,wall-3588000),finishClock=reviewScheduledWorkoutClock(current,finishSample);
    const finish={...event(current,'finish',{at:finishClock.logicalNow}),clockSample:finishSample};
    const done=await commitScheduledTraining(store,finish,'event');
    assert.equal(done.status,'training_ready',JSON.stringify(done));
    assert.equal(current.activeWorkout,null);
    assert.equal(current.workoutClockAnchor,undefined);
    assert.equal(current.coachingReceipts[0].completedAt,wall+43000);
    assert.equal(current.coachingReceipts[0].sets[1].reps,11);
    assert.equal((await commitScheduledTraining(store,finish,'event')).reason,'ALREADY_APPLIED');
    assert.equal(writes,5);
});

for(const mode of ['reboot','legacy'])test('explicit clock recovery resumes '+mode+' workout without fabricating elapsed rest',async()=>{
    let current=setup(),writes=0;
    const store={read:async()=>JSON.parse(JSON.stringify(current)),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=JSON.parse(JSON.stringify(next));writes++;return true;
    }};
    const req=startReq(current),wall=req.issuedAt;
    const started=await commitScheduledTraining(store,{...req,...(mode==='reboot'?{
        clockSample:{wallMs:wall,elapsedMs:10000,timebaseId:'boot-a'}}:{})},'start');
    assert.equal(started.status,'training_ready');
    const first=event(current,'complete',{rowId:current.activeWorkout.rows[0].id,
        actual:{load:40,reps:10,rir:2,unit:'lb'}});
    const logged=await commitScheduledTraining(store,{...first,...(mode==='reboot'?{
        clockSample:{wallMs:wall+1000,elapsedMs:11000,timebaseId:'boot-a'}}:{})},'event');
    assert.equal(logged.status,'training_ready');
    const before=structuredClone(current);
    const sample={wallMs:wall+3600000,elapsedMs:2000,timebaseId:'boot-b'};
    const review=reviewScheduledClockRecovery(current,sample,'restart_remaining');
    assert.equal(review.status,'workout_clock_recovery_review',JSON.stringify(review));
    assert.equal(review.reason,mode==='reboot'?'CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED':'LEGACY_CLOCK_ANCHOR_MISSING');
    assert.equal(review.remainingMs,90000);
    assert.equal(review.measuredElapsedTime,false);
    const q={...event(current,'recover_clock',{at:review.at,recovery:review,approved:true}),clockSample:sample};
    assert.equal(applyScheduledWorkoutEvent(current,q).reason,'CLOCKED_EVENT_REQUIRES_CLOCK_AUTHORITY');
    assert.equal((await commitScheduledTraining(store,{...q,event:{...q.event,approved:false}},'event')).reason,
        'EXACT_APPROVED_CLOCK_RECOVERY_REQUIRED');
    assert.equal((await commitScheduledTraining(store,{...q,event:{...q.event,recovery:{...review,remainingMs:1000}}},'event')).reason,
        'EXACT_APPROVED_CLOCK_RECOVERY_REQUIRED');
    assert.deepEqual(current,before);
    const recovered=await commitScheduledTraining(store,q,'event');
    assert.equal(recovered.status,'training_ready',JSON.stringify(recovered));
    assert.deepEqual(current.activeWorkout.rows,before.activeWorkout.rows);
    assert.deepEqual(current.plans,before.plans);
    assert.equal(current.activeWorkout.timer.deadline,review.at+90000);
    assert.equal(reviewScheduledWorkoutClock(current,{...sample,elapsedMs:12000}).remainingSeconds,80);
    assert.equal((await commitScheduledTraining(store,q,'event')).reason,'ALREADY_APPLIED');
    assert.equal(writes,3);
    assert.equal(reviewScheduledClockRecovery(current,sample,'restart_remaining').reason,'CLOCK_CONTINUITY_ALREADY_AVAILABLE');
    const nextSample={...sample,elapsedMs:92000,wallMs:sample.wallMs+90000};
    const read=reviewScheduledWorkoutClock(current,nextSample);
    const next={...event(current,'complete',{at:read.logicalNow,rowId:current.activeWorkout.rows[1].id,
        actual:{load:40,reps:11,rir:2,unit:'lb'}}),clockSample:nextSample};
    assert.equal((await commitScheduledTraining(store,next,'event')).status,'training_ready');
    assert.deepEqual(current.activeWorkout.rows[0],before.activeWorkout.rows[0]);
});

test('rest alert reconciliation survives reopening and deduplicates exact expiry acknowledgement',async()=>{
    let current=setup(),writes=0;
    const store={read:async()=>JSON.parse(JSON.stringify(current)),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=JSON.parse(JSON.stringify(next));writes++;return true;
    }};
    const request=startReq(current),wall=request.issuedAt;
    const sample=(elapsedMs,wallMs=wall+elapsedMs,timebaseId='boot-a')=>({elapsedMs,wallMs,timebaseId});
    assert.equal((await commitScheduledTraining(store,{...request,clockSample:sample(0)},'start')).status,'training_ready');
    assert.equal(reviewScheduledRestAlert(current,sample(0)).activeAlert,null);
    const completeFirst={...event(current,'complete',{rowId:current.activeWorkout.rows[0].id,
        actual:{load:40,reps:10,rir:2,unit:'lb'}}),clockSample:sample(1000)};
    assert.equal((await commitScheduledTraining(store,completeFirst,'event')).status,'training_ready');
    const intent=reviewScheduledRestAlert(current,sample(1000)),alert=intent.schedule;
    assert.equal(alert.deadlineElapsedMs,91000);
    const read=reviewScheduledRestAlert(current,sample(31000,wall-3600000),alert);
    assert.equal(read.schedule,null);assert.equal(read.cancelAlertId,null);
    assert.equal(read.activeAlert.id,alert.id);
    const early={expectedWorkspaceRevision:current.revision,clockSample:sample(31000),alertId:alert.id};
    assert.equal((await commitScheduledTraining(store,early,'rest_alert_ack')).reason,'STALE_OR_EARLY_REST_ALERT');
    const due=reviewScheduledRestAlert(current,sample(91000),alert);
    assert.equal(due.dueAlert.id,alert.id);
    const before=structuredClone(current.activeWorkout);
    const ack={...early,clockSample:sample(91000)};
    assert.equal((await commitScheduledTraining(store,ack,'rest_alert_ack')).status,'training_ready');
    assert.deepEqual(current.activeWorkout,before);
    assert.equal(reviewScheduledRestAlert(current,sample(92000),alert).dueAlert,null);
    assert.equal((await commitScheduledTraining(store,{...ack,expectedWorkspaceRevision:current.revision},'rest_alert_ack')).reason,'ALREADY_APPLIED');
    assert.equal(writes,3);
    const secondSample=sample(93000),projection=reviewScheduledWorkoutClock(current,secondSample);
    const second={...event(current,'complete',{rowId:current.activeWorkout.rows[1].id,at:projection.logicalNow,
        actual:{load:40,reps:11,rir:2,unit:'lb'}}),clockSample:secondSample};
    assert.equal((await commitScheduledTraining(store,second,'event')).status,'training_ready');
    const replacement=reviewScheduledRestAlert(current,secondSample,alert);
    assert.equal(replacement.cancelAlertId,alert.id);
    assert.notEqual(replacement.schedule.id,alert.id);
    const stale={...ack,expectedWorkspaceRevision:current.revision,clockSample:sample(183000)};
    assert.equal((await commitScheduledTraining(store,stale,'rest_alert_ack')).reason,'STALE_OR_EARLY_REST_ALERT');
    const reboot=reviewScheduledRestAlert(current,sample(100,wall+190000,'boot-b'),replacement.schedule);
    assert.equal(reboot.cancelAlertId,replacement.schedule.id);assert.equal(reboot.schedule,null);
    assert.equal(reboot.review.reason,'CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED');
});

import {compilePairSchedule} from './pair-policy.mjs';
for(const kind of ['superset','ordered_sequence'])test('actual-only correction of a completed '+kind+' preserves issued group and all original timing',async()=>{
    let w=setup();
    const p=w.plans[0],day=p.weeks[0].sessions[0];
    p.preferences.allowSupersets=kind==='superset';
    day.exercises.push(exercise('upper:triceps','overhead_cable_triceps'));
    day.executionGroups=[{id:'pair',kind,optionIds:day.exercises.map(e=>e.slotId),
        schedule:kind==='superset'?compilePairSchedule({activeSeconds:35,restSeconds:90},
            {activeSeconds:35,restSeconds:90},3,10):null}];
    const started=startScheduledWorkout(w,startReq(w));
    assert.equal(started.status,'training_ready',JSON.stringify(started));w=started.workspace;
    for(const id of w.activeWorkout.executionGroups[0].rowIds){
        const row=w.activeWorkout.rows.find(r=>r.id===id);
        const applied=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:id,
            actual:{load:row.target.load,reps:10,rir:2,unit:'lb'}}));
        assert.equal(applied.status,'training_ready',JSON.stringify(applied));w=applied.workspace;
    }
    const finished=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(finished.status,'training_ready',JSON.stringify(finished));w=finished.workspace;
    const old=structuredClone(w),snap=w.finishedWorkouts[0],row=snap.rows[0];
    const correction={expectedWorkspaceRevision:w.revision,event:{id:'paired-correction',
        workoutId:snap.workoutId,type:'correct_finished_actual',expectedRevision:snap.revision,
        at:snap.lastEventAt+1000,rowId:row.id,before:structuredClone(row.actual),actual:{...row.actual,reps:9}}};
    const result=applyScheduledWorkoutEvent(w,correction);
    assert.equal(result.status,'training_ready',JSON.stringify(result));
    const changed=result.workspace.finishedWorkouts[0];
    assert.deepEqual(changed.issuance,snap.issuance);
    assert.deepEqual(changed.executionGroups,snap.executionGroups);
    assert.equal(changed.finishedAt,snap.finishedAt);
    assert.equal(changed.timer,null);
    assert.deepEqual(changed.events.slice(0,-1),snap.events);
    assert.deepEqual(changed.rows.slice(1),snap.rows.slice(1));
    assert.equal(changed.rows[0].completedAt,row.completedAt);
    assert.equal(changed.rows[0].actual.reps,9);
    assert.equal(result.workspace.coachingReceipts[0].sets[0].reps,9);
    assert.deepEqual(result.workspace.coachingReceipts[1].sets,w.coachingReceipts[1].sets);
    assert.deepEqual(result.workspace.plans,w.plans);
    assert.deepEqual(w,old);
    assert.equal(result.correction.notifyNewPR,false);
    assert.deepEqual(reviewScheduledPerformance(JSON.parse(JSON.stringify(result.workspace))),result.performance);
    assert.equal(applyScheduledWorkoutEvent(result.workspace,correction).reason,'ALREADY_APPLIED');
    let saved=w;
    const store={read:async()=>saved,compareAndSwap:async(expected,next)=>{
        assert.equal(expected.fingerprint,await fingerprint(saved));saved=next;return true;
    }};
    assert.equal((await commitScheduledTraining(store,correction,'event')).status,'training_ready');
    assert.deepEqual(saved,result.workspace);
});

import {compileTechnique} from './technique-policy.mjs';
for(const type of ['myo_reps','drop_set','lengthened_partials'])test('completed '+type+' actual correction preserves immutable extension execution and rebuilds receipts',async()=>{
    let w=setup();
    const p=w.plans[0],e=p.weeks[0].sessions[0].exercises[0];
    e.exerciseId='overhead_cable_triceps';e.prescription.rir=1;
    e.prescription.advancedTechnique=compileTechnique(EXERCISES.find(x=>x.id===e.exerciseId),
        e.prescription.role,'hypertrophy_accumulation','advanced',type).proposal;
    e.prescription.techniqueContext={source:'automatic',phase:'hypertrophy_accumulation',experience:'advanced'};
    const started=startScheduledWorkout(w,startReq(w));
    assert.equal(started.status,'training_ready',JSON.stringify(started));w=started.workspace;
    while(w.activeWorkout.rows.some(r=>r.status==='pending')){
        const row=w.activeWorkout.rows.find(r=>r.status==='pending');
        const actual={load:row.target.load,reps:row.kind==='extension'?row.target.repRange[0]+1:10,
            rir:row.target.rir,unit:'lb'};
        const done=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual}));
        assert.equal(done.status,'training_ready',JSON.stringify(done));w=done.workspace;
    }
    const finished=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(finished.status,'training_ready',JSON.stringify(finished));w=finished.workspace;
    const snapshot=w.finishedWorkouts[0],extension=snapshot.rows.find(r=>r.kind==='extension');
    assert.ok(extension);
    const original=structuredClone(w);
    const correction=(row,actual)=>({expectedWorkspaceRevision:w.revision,event:{id:'fix-'+row.id,
        workoutId:snapshot.workoutId,type:'correct_finished_actual',expectedRevision:snapshot.revision,
        at:snapshot.lastEventAt+1000,rowId:row.id,before:structuredClone(row.actual),actual}});
    const base=snapshot.rows.filter(r=>r.kind==='working').at(-1);
    assert.equal(applyScheduledWorkoutEvent(w,correction(base,{...base.actual,load:base.actual.load+5})).reason,
        'CORRECTION_CHANGES_ORIGINAL_EXTENSION_TRIGGER');
    assert.equal(applyScheduledWorkoutEvent(w,correction(base,{...base.actual,pain:true})).reason,
        'CORRECTION_CHANGES_ORIGINAL_EXTENSION_TRIGGER');
    assert.equal(applyScheduledWorkoutEvent(w,correction(extension,{...extension.actual,load:extension.actual.load+2.5})).reason,
        'CORRECTION_CHANGES_EXTENSION_SEQUENCE');
    const req=correction(extension,{...extension.actual,reps:extension.actual.reps-1});
    const changed=applyScheduledWorkoutEvent(w,req);
    assert.equal(changed.status,'training_ready',JSON.stringify(changed));
    assert.deepEqual(w,original);
    assert.equal(changed.workspace.extensionReceipts[0].actual.reps,extension.actual.reps-1);
    assert.deepEqual(changed.workspace.extensionReceipts.slice(1),w.extensionReceipts.slice(1));
    const next=changed.workspace.finishedWorkouts[0];
    assert.equal(next.finishedAt,snapshot.finishedAt);
    assert.deepEqual(next.issuance,snapshot.issuance);
    assert.deepEqual(next.events.slice(0,-1),snapshot.events);
    assert.deepEqual(next.rows.map(r=>r.issuedTarget),snapshot.rows.map(r=>r.issuedTarget));
    assert.deepEqual(changed.workspace.plans,w.plans);
    assert.equal(changed.correction.notifyNewPR,false);
    assert.deepEqual(reviewScheduledPerformance(JSON.parse(JSON.stringify(changed.workspace))),changed.performance);
    const corrupt=structuredClone(w);corrupt.extensionReceipts[0].actual.reps=99;
    assert.equal(applyScheduledWorkoutEvent(corrupt,req).reason,'HISTORY_AUXILIARY_RECEIPT_RECONCILIATION_REQUIRED');
    assert.equal(reviewFinishedReceiptRepair(corrupt,snapshot.workoutId).reason,'CONFLICTING_STORED_RECEIPT');
    const missing=structuredClone(w);missing.extensionReceipts.shift();
    const repair=reviewFinishedReceiptRepair(missing,snapshot.workoutId);
    assert.equal(repair.status,'receipt_repair_review',JSON.stringify(repair));
    assert.deepEqual(repair.missing.extensionReceipts,[w.extensionReceipts[0]]);
    const repaired=applyFinishedReceiptRepair(missing,{expectedWorkspaceRevision:missing.revision,
        workoutId:snapshot.workoutId,accepted:true,review:repair});
    assert.equal(repaired.status,'training_ready',JSON.stringify(repaired));
    assert.deepEqual(repaired.workspace.extensionReceipts,w.extensionReceipts);
    assert.equal(applyScheduledWorkoutEvent(repaired.workspace,{...req,
        expectedWorkspaceRevision:repaired.workspace.revision}).status,'training_ready');
    let saved=w;
    const store={read:async()=>saved,compareAndSwap:async(expected,next)=>{
        assert.equal(expected.fingerprint,await fingerprint(saved));saved=next;return true;
    }};
    assert.equal((await commitScheduledTraining(store,req,'event')).status,'training_ready');
    assert.deepEqual(saved,changed.workspace);
});

test('missing derived working receipts repair only from exact finished replay with explicit atomic approval',async()=>{
    const initial=setup(),started=startScheduledWorkout(initial,startReq(initial));
    assert.equal(started.status,'training_ready',JSON.stringify(started));
    const completeWorkspace=complete(started.workspace).result.workspace,workoutId=completeWorkspace.finishedWorkouts[0].workoutId;
    assert.equal(reviewFinishedReceiptRepair(completeWorkspace,workoutId).status,'receipt_repair_not_needed');
    const damaged=structuredClone(completeWorkspace);damaged.coachingReceipts=[];
    const before=structuredClone(damaged),review=reviewFinishedReceiptRepair(damaged,workoutId);
    assert.equal(review.status,'receipt_repair_review',JSON.stringify(review));
    assert.deepEqual(review.missing.coachingReceipts,completeWorkspace.coachingReceipts);
    const request={expectedWorkspaceRevision:damaged.revision,workoutId,accepted:true,review};
    assert.equal(applyFinishedReceiptRepair(damaged,{...request,accepted:false}).reason,'EXACT_RECEIPT_REPAIR_APPROVAL_REQUIRED');
    const changed=structuredClone(request);changed.review.missing.coachingReceipts[0].sets[0].load=999;
    assert.equal(applyFinishedReceiptRepair(damaged,changed).reason,'EXACT_RECEIPT_REPAIR_APPROVAL_REQUIRED');
    const corrupt=structuredClone(completeWorkspace);corrupt.coachingReceipts[0].sets[0].load=999;
    assert.equal(reviewFinishedReceiptRepair(corrupt,workoutId).reason,'CONFLICTING_STORED_RECEIPT');
    const noReplay={...damaged,finishedWorkouts:[]};
    assert.equal(reviewFinishedReceiptRepair(noReplay,workoutId).reason,'EXACT_FINISHED_SNAPSHOT_REQUIRED');
    const tampered=structuredClone(damaged);tampered.finishedWorkouts[0].rows[0].actual.load=999;
    assert.equal(reviewFinishedReceiptRepair(tampered,workoutId).reason,'EXACT_FINISHED_SNAPSHOT_REPLAY_REQUIRED');
    let saved=damaged;
    const store={read:async()=>saved,compareAndSwap:async(expected,replacement)=>{
        assert.equal(expected.revision,damaged.revision);
        assert.equal(expected.fingerprint,await fingerprint(damaged));saved=replacement;return true;
    }};
    const result=await commitScheduledTraining(store,request,'history_receipt_repair');
    assert.equal(result.status,'training_ready',JSON.stringify(result));
    assert.equal(result.reason,'MISSING_HISTORY_RECEIPTS_REPAIRED');assert.equal(result.notifyNewPR,false);
    assert.deepEqual(damaged,before);
    assert.deepEqual(saved.finishedWorkouts,completeWorkspace.finishedWorkouts);
    assert.deepEqual(saved.plans,completeWorkspace.plans);
    assert.deepEqual(saved.coachingReceipts,completeWorkspace.coachingReceipts);
    assert.deepEqual(reviewScheduledPerformance(JSON.parse(JSON.stringify(saved))),reviewScheduledPerformance(completeWorkspace));
    assert.equal(reviewFinishedReceiptRepair(saved,workoutId).status,'receipt_repair_not_needed');
    assert.equal(applyFinishedReceiptRepair(saved,{...request,expectedWorkspaceRevision:saved.revision}).reason,'ALREADY_APPLIED');
});

test('fully missing older workout receipts insert before later known workouts without changing unrelated records',()=>{
    let w=setup();
    for(const [date,id] of [['2026-12-01','repair-first'],['2026-12-03','repair-second'],['2026-12-05','repair-third']]){
        const started=startScheduledWorkout(w,startReq(w,date,id));
        assert.equal(started.status,'training_ready',JSON.stringify(started));
        w=complete(started.workspace).result.workspace;
    }
    const original=structuredClone(w),damaged=structuredClone(w),workoutId='repair-first';
    damaged.coachingReceipts=damaged.coachingReceipts.filter(r=>r.workoutId!==workoutId);
    const review=reviewFinishedReceiptRepair(damaged,workoutId);
    assert.equal(review.status,'receipt_repair_review',JSON.stringify(review));
    const fixed=applyFinishedReceiptRepair(damaged,{expectedWorkspaceRevision:damaged.revision,workoutId,accepted:true,review});
    assert.equal(fixed.status,'training_ready',JSON.stringify(fixed));
    assert.deepEqual(fixed.workspace.coachingReceipts,original.coachingReceipts);
    assert.deepEqual(fixed.workspace.finishedWorkouts,original.finishedWorkouts);
    const next=startScheduledWorkout(fixed.workspace,startReq(fixed.workspace,'2026-12-07','repair-fourth'));
    const control=startScheduledWorkout(original,startReq(original,'2026-12-07','repair-fourth'));
    assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.deepEqual(next.workspace.activeWorkout.rows,control.workspace.activeWorkout.rows);
});

test('ordinary progression refuses a missing or corrupted latest known receipt without blocking unrelated slots',()=>{
    let w=setup();
    for(const [date,id] of [['2026-12-01','known-first'],['2026-12-03','known-other']]){
        const started=startScheduledWorkout(w,startReq(w,date,id));
        assert.equal(started.status,'training_ready',JSON.stringify(started));
        w=complete(started.workspace).result.workspace;
    }
    const control=startScheduledWorkout(w,startReq(w,'2026-12-05','known-next'));
    assert.equal(control.status,'training_ready',JSON.stringify(control));
    const source=w.coachingReceipts.find(r=>r.workoutId==='known-first');
    const missing=structuredClone(w);missing.coachingReceipts=missing.coachingReceipts.filter(r=>r.receiptId!==source.receiptId);
    assert.equal(startScheduledWorkout(missing,startReq(missing,'2026-12-05','known-next')).reason,
        'KNOWN_WORKOUT_RECEIPT_REPAIR_REQUIRED');
    const corrupt=structuredClone(w);corrupt.coachingReceipts.find(r=>r.receiptId===source.receiptId).sets[0].reps=99;
    assert.equal(startScheduledWorkout(corrupt,startReq(corrupt,'2026-12-05','known-next')).reason,
        'KNOWN_WORKOUT_RECEIPT_REPAIR_REQUIRED');
    const unrelated=structuredClone(w);unrelated.coachingReceipts.find(r=>r.workoutId==='known-other').sets[0].reps=99;
    const independent=startScheduledWorkout(unrelated,startReq(unrelated,'2026-12-05','known-next'));
    assert.equal(independent.status,'training_ready',JSON.stringify(independent));
    assert.deepEqual(independent.workspace.activeWorkout.rows,control.workspace.activeWorkout.rows);
    const review=reviewFinishedReceiptRepair(missing,'known-first');
    const repaired=applyFinishedReceiptRepair(missing,{expectedWorkspaceRevision:missing.revision,
        workoutId:'known-first',accepted:true,review});
    assert.equal(repaired.status,'training_ready',JSON.stringify(repaired));
    const recovered=startScheduledWorkout(repaired.workspace,startReq(repaired.workspace,'2026-12-05','known-next'));
    assert.equal(recovered.status,'training_ready',JSON.stringify(recovered));
    assert.deepEqual(recovered.workspace.activeWorkout.rows,control.workspace.activeWorkout.rows);
});


test('registered gym inventory binds actual scheduled issuance and cannot be bypassed by forged stock',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding}=await import('./gym-registry.mjs');
    const initial=setup(),gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],
        stocks:[{id:'rack',label:'rack',inventory:{kind:'exact',unit:'lb',loads:[20,30,40,50]}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const request={operationId:'gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const review=await reviewGymRegistryUpdate(initial,request);assert.equal(review.status,'gym_registry_review');
    const w=(await applyGymRegistryUpdate(initial,{request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}})).workspace;
    const start=startReq(w),binding=reviewGymBinding(w,{slotId:'upper:curl',exerciseId:'db_curl'});
    assert.equal(binding.status,'gym_binding_ready');
    start.equipment=[{...binding.binding,calibrationLoad:40}];
    assert.equal(startScheduledWorkout(w,{...start,equipment:[{...start.equipment[0],inventory:{kind:'exact',unit:'lb',loads:[40,999]}}]}).reason,'GYM_STOCK_CHANGED_OR_UNREVIEWED');
    assert.equal(startScheduledWorkout(w,{...start,equipment:[{...start.equipment[0],equipmentInstanceId:'B'}]}).reason,'ACTIVE_EQUIPMENT_INSTANCE_REQUIRED');
    const issued=startScheduledWorkout(w,start);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    assert.equal(issued.workspace.activeWorkout.issuance.exercises[0].identity.equipmentInstanceId,'A');
    assert.deepEqual(issued.workspace.activeWorkout.rows.map(x=>x.issuedTarget.load),[40,40,40]);
    assert.deepEqual(issued.workspace.gymRegistry,w.gymRegistry);
});


test('new physical machine and gym have unset independent loads while the original scope retains actual progression',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding}=await import('./gym-registry.mjs');
    const initial=setup();initial.plans[0].weeks.forEach(w=>{w.sessions=w.sessions.filter(s=>s.dayId==='upper');});
    delete initial.plans[0].calendar;
    const calendar=initializeCalendar(initial.plans[0],{});
    assert.equal(calendar.status,'calendar_ready',JSON.stringify(calendar));
    initial.plans[0].calendar=calendar.calendar;
    const gym=id=>({id,label:id,active:true,equipment:['dumbbell'],stocks:[{id:'rack',label:'rack',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:['A','B'].map(id=>({id,label:id,active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}))}]});
    const request={operationId:'gyms',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym('g'),gym('other')]};
    const review=await reviewGymRegistryUpdate(initial,request);
    assert.equal(review.status,'gym_registry_review');
    const w=(await applyGymRegistryUpdate(initial,{request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}})).workspace;
    function start(state,date,id,options,calibration){
        const q=startReq(state,date,id),binding=reviewGymBinding(state,{slotId:'upper:curl',exerciseId:'db_curl',...options});
        assert.equal(binding.status,'gym_binding_ready');q.equipment=[{...binding.binding,...(calibration!==undefined?{calibrationLoad:calibration}:{})}];
        return startScheduledWorkout(state,q);
    }
    const first=start(w,'2026-12-01','first',{},40);assert.equal(first.status,'training_ready',JSON.stringify(first));
    const done=complete(first.workspace).result.workspace;
    for(const [id,options] of [['other-machine',{equipmentInstanceId:'B'}],['other-gym',{gymId:'other'}]]){
        const unset=start(done,'2026-12-08',id,options);
        assert.equal(unset.status,'training_ready',JSON.stringify(unset).slice(0,2000));
        assert.equal(unset.reviews[0].reason,'FIRST_EXPOSURE_LOAD_UNSET');
        assert.equal(unset.reviews[0].referenceId,null);
        assert.ok(unset.workspace.activeWorkout.rows.every(r=>r.issuedTarget.load===null&&r.actual===null));
        assert.deepEqual(unset.workspace.coachingReceipts,done.coachingReceipts);
    }
    const a=start(done,'2026-12-08','original',{});assert.equal(a.status,'training_ready',JSON.stringify(a));
    assert.equal(a.workspace.activeWorkout.rows[0].issuedTarget.load,42.5);
    const b=start(done,'2026-12-08','different',{equipmentInstanceId:'B'},25);assert.equal(b.status,'training_ready',JSON.stringify(b));
    assert.equal(b.workspace.activeWorkout.rows[0].issuedTarget.load,25);
    assert.deepEqual(b.workspace.coachingReceipts,done.coachingReceipts);
});


test('approved physical equipment switch before slot starts preserves issuance and publishes only new machine actuals',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding}=await import('./gym-registry.mjs');
    const {reviewScheduledEquipmentSwitch}=await import('./scheduled-workout.mjs');
    const {restoreWorkout}=await import('./session-runtime.mjs');
    const initial=setup();const p=initial.plans[0];p.weeks.forEach(w=>{w.sessions=w.sessions.filter(s=>s.dayId==='upper');});
    delete p.calendar;p.calendar=initializeCalendar(p,{}).calendar;
    const gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],stocks:[
        {id:'rack-a',label:'Rack A',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}},
        {id:'rack-b',label:'Rack B',inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:['A','B'].map(id=>({id,label:id,active:true,stockId:'rack-'+id.toLowerCase(),attachments:['none'],defaultAttachmentId:'none'}))}]};
    const request={operationId:'gyms',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const review=await reviewGymRegistryUpdate(initial,request);
    const registered=(await applyGymRegistryUpdate(initial,{request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}})).workspace;
    const start=startReq(registered);start.equipment=[{...reviewGymBinding(registered,{slotId:'upper:curl',exerciseId:'db_curl'}).binding,calibrationLoad:40}];
    const started=startScheduledWorkout(registered,start);assert.equal(started.status,'training_ready',JSON.stringify(started));
    const w=started.workspace,q={expectedWorkspaceRevision:w.revision,expectedRevision:w.activeWorkout.revision,
        slotId:'upper:curl',equipmentInstanceId:'B',attachmentId:'none',calibrationLoad:25};
    const r=reviewScheduledEquipmentSwitch(w,q);assert.equal(r.status,'equipment_switch_review',JSON.stringify(r));
    assert.equal(reviewScheduledEquipmentSwitch(w,{...q,calibrationLoad:27}).reason,'EXACT_NEW_EQUIPMENT_CALIBRATION_REQUIRED');
    assert.equal(applyScheduledWorkoutEvent(w,event(w,'switch_equipment',{review:r,approved:false})).reason,'EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    const altered=structuredClone(r);altered.targets[0].target.load=100;
    assert.equal(applyScheduledWorkoutEvent(w,event(w,'switch_equipment',{review:altered,approved:true})).reason,'EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    const command=event(w,'switch_equipment',{review:r,approved:true}),switched=applyScheduledWorkoutEvent(w,command);
    assert.equal(switched.status,'training_ready',JSON.stringify(switched));
    const active=switched.workspace.activeWorkout;
    assert.deepEqual(active.issuance,w.activeWorkout.issuance);assert.ok(active.rows.every(x=>x.identity.equipmentInstanceId==='B'&&x.issuedTarget.load===25));
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(active))).state,active);
    assert.equal(applyScheduledWorkoutEvent(switched.workspace,command).reason,'ALREADY_APPLIED');
    const logged=applyScheduledWorkoutEvent(switched.workspace,event(switched.workspace,'complete',{rowId:active.rows[0].id,actual:{load:25,reps:12,rir:2,unit:'lb'}}));
    assert.equal(logged.status,'training_ready');
    const after=logged.workspace;
    assert.equal(reviewScheduledEquipmentSwitch(after,{...q,expectedWorkspaceRevision:after.revision,expectedRevision:after.activeWorkout.revision,equipmentInstanceId:'A',calibrationLoad:40}).reason,'UNSTARTED_ORDINARY_WORK_REQUIRED');
    const done=complete(switched.workspace).result.workspace;
    assert.equal(done.coachingReceipts.length,1);assert.equal(done.coachingReceipts[0].identity.equipmentInstanceId,'B');
    assert.ok(done.coachingReceipts[0].sets.every(s=>s.load===25));
    assert.equal(reviewScheduledPerformance(done).status,'performance_review');
    const next=startReq(done,'2026-12-08','next');next.equipment=[reviewGymBinding(done,{slotId:'upper:curl',exerciseId:'db_curl',equipmentInstanceId:'B'}).binding];
    const progressed=startScheduledWorkout(done,next);assert.equal(progressed.status,'training_ready',JSON.stringify(progressed));
    assert.ok(progressed.workspace.activeWorkout.rows.every(x=>x.issuedTarget.load===27.5),JSON.stringify(progressed.reviews));
    next.equipment=[reviewGymBinding(done,{slotId:'upper:curl',exerciseId:'db_curl',equipmentInstanceId:'A'}).binding];
    const abandoned=startScheduledWorkout(done,next);
    assert.equal(abandoned.status,'training_ready',JSON.stringify(abandoned).slice(0,2000));
    assert.equal(abandoned.reviews[0].reason,'FIRST_EXPOSURE_LOAD_UNSET');
    assert.ok(abandoned.workspace.activeWorkout.rows.every(r=>r.issuedTarget.load===null));
    // Start on the abandoned A scope with optional explicit calibration, then switch
    // to the previously logged B scope using its actual receipt.
    next.equipment[0].calibrationLoad=40;
    const original=startScheduledWorkout(done,next);assert.equal(original.status,'training_ready',JSON.stringify(original));
    const ow=original.workspace,returnRequest={expectedWorkspaceRevision:ow.revision,expectedRevision:ow.activeWorkout.revision,
        slotId:'upper:curl',equipmentInstanceId:'B',attachmentId:'none'};
    assert.equal(reviewScheduledEquipmentSwitch(ow,{...returnRequest,calibrationLoad:100}).reason,'EXISTING_EQUIPMENT_CALIBRATION_FORBIDDEN');
    const back=reviewScheduledEquipmentSwitch(ow,returnRequest);assert.equal(back.status,'equipment_switch_review',JSON.stringify(back));
    assert.equal(back.referenceId,done.coachingReceipts[0].receiptId);
    assert.equal(back.progressionReason,'ALL_SETS_EARNED_NEXT_INCREMENT');
    const returned=applyScheduledWorkoutEvent(ow,event(ow,'switch_equipment',{review:back,approved:true}));
    assert.equal(returned.status,'training_ready',JSON.stringify(returned));
    assert.ok(returned.workspace.activeWorkout.rows.every(r=>r.issuedTarget.load===27.5&&r.identity.equipmentInstanceId==='B'));
    assert.deepEqual(restoreWorkout(returned.workspace.activeWorkout).state,returned.workspace.activeWorkout);
    const damaged=structuredClone(ow);damaged.coachingReceipts[0].sets[0].load=90;
    assert.equal(reviewScheduledEquipmentSwitch(damaged,returnRequest).reason,'KNOWN_WORKOUT_RECEIPT_REPAIR_REQUIRED');
});


test('approved between-set equipment switch preserves actuals and timer, publishes partitioned records and holds each machine independently',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding}=await import('./gym-registry.mjs');
    const {reviewScheduledEquipmentSwitch}=await import('./scheduled-workout.mjs');
    const {restoreWorkout}=await import('./session-runtime.mjs');
    const {validEquipmentReceiptPartition}=await import('./mixed-equipment-receipts.mjs');
    const {createEncryptedWorkspaceBackup,reviewWorkspaceRestore}=await import('./workspace-backup.mjs');
    const initial=setup(),plan=initial.plans[0];plan.weeks.forEach(w=>{w.sessions=w.sessions.filter(s=>s.dayId==='upper');});
    delete plan.calendar;plan.calendar=initializeCalendar(plan,{}).calendar;
    const gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],stocks:[
        {id:'rack-a',label:'Rack A',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}},
        {id:'rack-b',label:'Rack B',inventory:{kind:'grid',unit:'lb',minimum:10,maximum:100,increment:2.5}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:['A','B'].map(id=>({id,label:id,active:true,stockId:'rack-'+id.toLowerCase(),attachments:['none'],defaultAttachmentId:'none'}))}]};
    const request={operationId:'gyms',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const reviewed=await reviewGymRegistryUpdate(initial,request);
    const registered=(await applyGymRegistryUpdate(initial,{request,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint}})).workspace;
    const binding=(w,id)=>reviewGymBinding(w,{slotId:'upper:curl',exerciseId:'db_curl',equipmentInstanceId:id}).binding;
    const start=startReq(registered);start.equipment=[{...binding(registered,'A'),calibrationLoad:40}];
    const started=startScheduledWorkout(registered,start);assert.equal(started.status,'training_ready',JSON.stringify(started));
    const w=started.workspace,first=w.activeWorkout.rows[0].id;
    const performed=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:first,actual:{load:40,reps:12,rir:2,unit:'lb'}})).workspace;
    const saved=structuredClone(performed.activeWorkout.rows[0]),timer=structuredClone(performed.activeWorkout.timer);
    const q={expectedWorkspaceRevision:performed.revision,expectedRevision:performed.activeWorkout.revision,
        slotId:'upper:curl',equipmentInstanceId:'B',attachmentId:'none',calibrationLoad:25,allowPartial:true};
    const preview=reviewScheduledEquipmentSwitch(performed,q);assert.equal(preview.status,'equipment_switch_review',JSON.stringify(preview));
    assert.equal(preview.partial,true);assert.deepEqual(preview.preservedRowIds,[first]);assert.equal(preview.targets.length,2);
    const command=event(performed,'switch_equipment',{review:preview,approved:true});
    const applied=applyScheduledWorkoutEvent(performed,command);assert.equal(applied.status,'training_ready',JSON.stringify(applied));
    let active=applied.workspace;
    assert.deepEqual(active.activeWorkout.rows[0],saved);assert.deepEqual(active.activeWorkout.timer,timer);
    assert.deepEqual(active.activeWorkout.issuance,performed.activeWorkout.issuance);
    assert.deepEqual(active.activeWorkout.rows.map(r=>r.identity.equipmentInstanceId),['A','B','B']);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(active.activeWorkout))).state,active.activeWorkout);
    assert.equal(applyScheduledWorkoutEvent(active,event(active,'undo',{rowId:first})).reason,'PRE_SWITCH_ACTUAL_UNDO_REQUIRES_EQUIPMENT_REVIEW');
    assert.equal(applyScheduledWorkoutEvent(active,command).reason,'ALREADY_APPLIED');
    for(const row of active.activeWorkout.rows.filter(r=>r.status==='pending')){
        const x=applyScheduledWorkoutEvent(active,event(active,'complete',{rowId:row.id,actual:{load:25,reps:12,rir:2,unit:'lb'}}));
        assert.equal(x.status,'training_ready',JSON.stringify(x));active=x.workspace;
    }
    const finish=applyScheduledWorkoutEvent(active,event(active,'finish'));assert.equal(finish.status,'training_ready',JSON.stringify(finish));
    const done=finish.workspace,receipts=done.coachingReceipts;
    assert.equal(validEquipmentReceiptPartition(receipts),true);
    assert.deepEqual(receipts.map(r=>r.sets.filter(s=>s.status==='performed').map(s=>[s.position,s.load])),[[[1,40]],[[2,25],[3,25]]]);
    assert.equal(reviewScheduledPerformance(done).status,'performance_review');
    assert.equal(reviewFinishedReceiptRepair(done,done.finishedWorkouts[0].workoutId).status,'receipt_repair_not_needed');
    function correction(w,workout,rowId,load){
        const row=workout.rows.find(r=>r.id===rowId);
        return {expectedWorkspaceRevision:w.revision,event:{id:'equipment-correction:'+rowId,
            type:'correct_finished_actual',workoutId:workout.workoutId,expectedRevision:workout.revision,
            at:workout.lastEventAt+1000,rowId,before:structuredClone(row.actual),actual:{...row.actual,load}}};
    }
    const originalSnapshot=done.finishedWorkouts[0],changedRow=originalSnapshot.rows[2];
    const fixed=applyScheduledWorkoutEvent(done,correction(done,originalSnapshot,changedRow.id,22.5));
    assert.equal(fixed.status,'training_ready',JSON.stringify(fixed));
    assert.deepEqual(fixed.workspace.coachingReceipts[0].sets,receipts[0].sets);
    assert.equal(fixed.workspace.coachingReceipts[1].sets[2].load,22.5);
    assert.equal(fixed.workspace.coachingReceipts[1].sets[0].omissionReason,'OTHER_EQUIPMENT');
    assert.equal(fixed.correction.notifyNewPR,false);
    assert.equal(reviewFinishedReceiptRepair(fixed.workspace,originalSnapshot.workoutId).status,'receipt_repair_not_needed');
    assert.deepEqual(restoreWorkout(fixed.workspace.finishedWorkouts[0]).state,fixed.workspace.finishedWorkouts[0]);
    const backup=await createEncryptedWorkspaceBackup(done,'equipment switch backup test');
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup));
    assert.equal((await reviewWorkspaceRestore({revision:0,plans:[]},backup.backup,'equipment switch backup test')).status,'workspace_restore_review');
    // Branch from the same earlier state: A actual, B actual, then
    // back to A without borrowing history or re-calibrating.
    const {reviewScheduledEquipmentSwitchUndo}=await import('./scheduled-workout.mjs');
    const undoRequest={expectedWorkspaceRevision:applied.workspace.revision,
        expectedRevision:applied.workspace.activeWorkout.revision,slotId:'upper:curl',sourceEventId:command.event.id};
    const undo=reviewScheduledEquipmentSwitchUndo(applied.workspace,undoRequest);
    assert.equal(undo.status,'equipment_switch_undo_review',JSON.stringify(undo));
    assert.equal(undo.restoredTargets.length,2);
    const undoCommand=event(applied.workspace,'undo_equipment_switch',{review:undo,approved:true});
    const undone=applyScheduledWorkoutEvent(applied.workspace,undoCommand);
    assert.equal(undone.status,'training_ready',JSON.stringify(undone));
    assert.deepEqual(undone.workspace.activeWorkout.rows,performed.activeWorkout.rows);
    assert.deepEqual(undone.workspace.activeWorkout.timer,performed.activeWorkout.timer);
    assert.deepEqual(restoreWorkout(undone.workspace.activeWorkout).state,undone.workspace.activeWorkout);
    assert.equal(applyScheduledWorkoutEvent(undone.workspace,undoCommand).reason,'ALREADY_APPLIED');
    const uncheck=applyScheduledWorkoutEvent(undone.workspace,event(undone.workspace,'undo',{rowId:first}));
    assert.equal(uncheck.status,'training_ready',JSON.stringify(uncheck));
    const undoFinished=complete(uncheck.workspace).result.workspace;
    assert.equal(undoFinished.coachingReceipts.length,1);
    assert.equal(undoFinished.coachingReceipts[0].identity.equipmentInstanceId,'A');
    const unused=startReq(undoFinished,'2026-12-08','unused-B');
    unused.equipment=[{...binding(undoFinished,'B'),calibrationLoad:25}];
    assert.equal(startScheduledWorkout(undoFinished,unused).status,'training_ready');
    const bRow=applied.workspace.activeWorkout.rows[1];
    const bLogged=applyScheduledWorkoutEvent(applied.workspace,event(applied.workspace,'complete',{rowId:bRow.id,
        actual:{load:25,reps:12,rir:2,unit:'lb'}})).workspace;
    const backRequest={expectedWorkspaceRevision:bLogged.revision,expectedRevision:bLogged.activeWorkout.revision,
        slotId:'upper:curl',equipmentInstanceId:'A',attachmentId:'none',allowPartial:true};
    const back=reviewScheduledEquipmentSwitch(bLogged,backRequest);
    assert.equal(back.status,'equipment_switch_review',JSON.stringify(back));
    assert.equal(back.progressionReason,'HOLD_CURRENT_WORKOUT_EQUIPMENT_LOAD');
    assert.deepEqual(back.currentActualRowIds,[first]);assert.equal(back.targets.length,1);
    assert.equal(back.targets[0].target.load,40);
    assert.equal(reviewScheduledEquipmentSwitch(bLogged,{...backRequest,calibrationLoad:100}).reason,'CURRENT_EQUIPMENT_ACTUALS_TAKE_PRECEDENCE');
    assert.equal(reviewScheduledEquipmentSwitchUndo(bLogged,{...undoRequest,expectedWorkspaceRevision:bLogged.revision,
        expectedRevision:bLogged.activeWorkout.revision}).reason,'EQUIPMENT_SWITCH_ROWS_CHANGED');
    const returned=applyScheduledWorkoutEvent(bLogged,event(bLogged,'switch_equipment',{review:back,approved:true}));
    assert.equal(returned.status,'training_ready',JSON.stringify(returned));
    assert.deepEqual(returned.workspace.activeWorkout.rows.map(r=>r.identity.equipmentInstanceId),['A','B','A']);
    assert.deepEqual(restoreWorkout(returned.workspace.activeWorkout).state,returned.workspace.activeWorkout);
    const dependency=applyScheduledWorkoutEvent(returned.workspace,event(returned.workspace,'edit_actual',{rowId:first,
        actual:{load:30,reps:12,rir:2,unit:'lb'}}));
    assert.equal(dependency.reason,'EQUIPMENT_SWITCH_ACTUAL_DEPENDENCY_REVIEW_REQUIRED');
    const completed=completeLast(returned.workspace);
    function completeLast(w){
        const row=w.activeWorkout.rows.find(r=>r.status==='pending');
        const r=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual:{load:40,reps:12,rir:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready');
        const finished=applyScheduledWorkoutEvent(r.workspace,event(r.workspace,'finish'));
        assert.equal(finished.status,'training_ready',JSON.stringify(finished));
        return finished.workspace;
    }
    assert.equal(validEquipmentReceiptPartition(completed.coachingReceipts),true);
    assert.deepEqual(completed.coachingReceipts.map(r=>r.sets.filter(s=>s.status==='performed').map(s=>s.position)),[[1,3],[2]]);
    assert.equal(applyScheduledWorkoutEvent(completed,correction(completed,completed.finishedWorkouts[0],first,30)).reason,
        'EQUIPMENT_SWITCH_ACTUAL_DEPENDENCY_REVIEW_REQUIRED');
    // Start the next session on A and switch to B using the prior mixed
    // receipt partition. No increase from an incomplete machine exposure.
    const nextA=startReq(done,'2026-12-08','next-switch');nextA.equipment=[binding(done,'A')];
    const issuedA=startScheduledWorkout(done,nextA);assert.equal(issuedA.status,'training_ready',JSON.stringify(issuedA));
    const aw=issuedA.workspace,reviewB=reviewScheduledEquipmentSwitch(aw,{expectedWorkspaceRevision:aw.revision,
        expectedRevision:aw.activeWorkout.revision,slotId:'upper:curl',equipmentInstanceId:'B',attachmentId:'none'});
    assert.equal(reviewB.status,'equipment_switch_review',JSON.stringify(reviewB));
    assert.equal(reviewB.progressionReason,'HOLD_AFTER_MIXED_EQUIPMENT_EXPOSURE');
    assert.equal(reviewB.historyPartition.length,2);assert.ok(reviewB.targets.every(t=>t.target.load===25));
    const switchedB=applyScheduledWorkoutEvent(aw,event(aw,'switch_equipment',{review:reviewB,approved:true}));
    assert.equal(switchedB.status,'training_ready',JSON.stringify(switchedB));
    assert.deepEqual(restoreWorkout(switchedB.workspace.activeWorkout).state,switchedB.workspace.activeWorkout);
    const future=complete(switchedB.workspace).result.workspace;
    assert.equal(applyScheduledWorkoutEvent(future,correction(future,originalSnapshot,first,37.5)).reason,
        'HISTORY_EQUIPMENT_SWITCH_DECISION_REASSESSMENT_REQUIRED');
    for(const [id,load] of [['A',40],['B',25]]){
        const next=startReq(done,'2026-12-08','next-'+id);next.equipment=[binding(done,id)];
        const issued=startScheduledWorkout(done,next);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
        assert.equal(issued.reviews[0].reason,'HOLD_AFTER_MIXED_EQUIPMENT_EXPOSURE');
        assert.ok(issued.workspace.activeWorkout.rows.every(r=>r.issuedTarget.load===load));
        const damaged=structuredClone(done);damaged.coachingReceipts=damaged.coachingReceipts.filter(r=>r.identity.equipmentInstanceId===id);
        assert.equal(startScheduledWorkout(damaged,next).reason,'KNOWN_WORKOUT_RECEIPT_REPAIR_REQUIRED');
    }
});


test('straight strength equipment switch recomputes untouched warmup ramp without altering prescribed work or actuals',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding}=await import('./gym-registry.mjs');
    const {reviewScheduledEquipmentSwitch,reviewScheduledEquipmentSwitchUndo}=await import('./scheduled-workout.mjs');
    const {restoreWorkout}=await import('./session-runtime.mjs');
    const initial=setup(),p=initial.plans[0];p.preferences.includeWarmups=true;
    for(const w of p.weeks){w.phase='strength_accumulation';w.sessions=w.sessions.filter(s=>s.dayId==='upper');
        w.sessions[0].exercises=[{...exercise('upper:bench','barbell_bench'),prescription:{role:'primary_strength',reps:[5,8],rir:2,restSeconds:180,progressionMethod:'double'}}];}
    delete p.calendar;p.calendar=initializeCalendar(p,{}).calendar;
    const gym={id:'g',label:'Gym',active:true,equipment:['barbell'],stocks:[
        {id:'stock-a',label:'A stock',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}},
        {id:'stock-b',label:'B stock',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}],
        movements:[{exerciseId:'barbell_bench',defaultId:'A',variants:['A','B'].map(id=>({id,label:id,active:true,stockId:'stock-'+id.toLowerCase(),attachments:['none'],defaultAttachmentId:'none'}))}]};
    const q={operationId:'gyms-warmup',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(initial,q);
    const registered=(await applyGymRegistryUpdate(initial,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    // Distinguish an enabled ramp with no lighter stock from an explicit
    // warmup opt-out, even when both originally contain zero warmup rows.
    for(const enabled of [true,false]){
        const seed=structuredClone(registered);seed.plans[0].preferences.includeWarmups=enabled;
        const r=startReq(seed);r.equipment=[{...reviewGymBinding(seed,{slotId:'upper:bench',exerciseId:'barbell_bench'}).binding,
            calibrationLoad:20}];
        const initialZero=startScheduledWorkout(seed,r);assert.equal(initialZero.status,'training_ready',JSON.stringify(initialZero));
        const zw=initialZero.workspace,zs=zw.activeWorkout;
        assert.equal(zs.issuance.exercises[0].warmupsEnabled,enabled);
        assert.ok(zs.rows.every(row=>row.kind==='working'));
        const preview=reviewScheduledEquipmentSwitch(zw,{expectedWorkspaceRevision:zw.revision,expectedRevision:zs.revision,
            slotId:'upper:bench',equipmentInstanceId:'B',attachmentId:'none',calibrationLoad:50,
            allowWarmups:true,allowRampResize:true});
        assert.equal(preview.status,'equipment_switch_review',JSON.stringify(preview));
        assert.equal(preview.rampReplacement?.addedRows.length??0,enabled?3:0);
        const change=applyScheduledWorkoutEvent(zw,event(zw,'switch_equipment',{review:preview,approved:true}));
        assert.equal(change.status,'training_ready',JSON.stringify(change));
        assert.equal(change.workspace.activeWorkout.rows.filter(row=>row.kind==='warmup').length,enabled?3:0);
        assert.deepEqual(restoreWorkout(change.workspace.activeWorkout).state,change.workspace.activeWorkout);
    }
    const start=startReq(registered);start.equipment=[{...reviewGymBinding(registered,{slotId:'upper:bench',exerciseId:'barbell_bench'}).binding,calibrationLoad:40}];
    const issued=startScheduledWorkout(registered,start);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    const w=issued.workspace,original=w.activeWorkout;
    assert.deepEqual(original.rows.filter(r=>r.kind==='warmup').map(r=>r.issuedTarget.load),[20,27.5,32.5]);
    const request={expectedWorkspaceRevision:w.revision,expectedRevision:original.revision,slotId:'upper:bench',
        equipmentInstanceId:'B',attachmentId:'none',calibrationLoad:50,allowWarmups:true};
    assert.equal(reviewScheduledEquipmentSwitch(w,{...request,allowWarmups:false}).reason,'UNSTARTED_WARMUP_EQUIPMENT_REVIEW_REQUIRED');
    assert.equal(reviewScheduledEquipmentSwitch(w,{...request,calibrationLoad:25}).reason,'EQUIPMENT_WARMUP_ROW_COUNT_REVIEW_REQUIRED');
    const resized=reviewScheduledEquipmentSwitch(w,{...request,calibrationLoad:25,allowRampResize:true});
    assert.equal(resized.status,'equipment_switch_review',JSON.stringify(resized));
    assert.equal(resized.rampReplacement.removedRowIds.length,3);
    assert.deepEqual(resized.rampReplacement.addedRows.map(r=>r.issuedTarget.load),[20]);
    const resizeCommand=event(w,'switch_equipment',{review:resized,approved:true});
    const smaller=applyScheduledWorkoutEvent(w,resizeCommand);
    assert.equal(smaller.status,'training_ready',JSON.stringify(smaller));
    const small=smaller.workspace.activeWorkout;
    assert.deepEqual(small.rows.filter(r=>r.kind==='working').map(r=>r.id),original.rows.filter(r=>r.kind==='working').map(r=>r.id));
    assert.equal(small.rows.length,4);assert.deepEqual(restoreWorkout(small).state,small);
    const smallerUndo=reviewScheduledEquipmentSwitchUndo(smaller.workspace,{expectedWorkspaceRevision:smaller.workspace.revision,
        expectedRevision:small.revision,slotId:'upper:bench',sourceEventId:resizeCommand.event.id});
    assert.equal(smallerUndo.status,'equipment_switch_undo_review',JSON.stringify(smallerUndo));
    const undoneSmall=applyScheduledWorkoutEvent(smaller.workspace,event(smaller.workspace,'undo_equipment_switch',{review:smallerUndo,approved:true}));
    assert.equal(undoneSmall.status,'training_ready',JSON.stringify(undoneSmall));assert.deepEqual(undoneSmall.workspace.activeWorkout.rows,original.rows);
    const grow=reviewScheduledEquipmentSwitch(smaller.workspace,{...request,expectedWorkspaceRevision:smaller.workspace.revision,
        expectedRevision:small.revision,equipmentInstanceId:'A',calibrationLoad:40,allowRampResize:true});
    assert.equal(grow.status,'equipment_switch_review',JSON.stringify(grow));
    assert.equal(grow.rampReplacement.removedRowIds.length,1);assert.equal(grow.rampReplacement.addedRows.length,3);
    const grown=applyScheduledWorkoutEvent(smaller.workspace,event(smaller.workspace,'switch_equipment',{review:grow,approved:true}));
    assert.equal(grown.status,'training_ready',JSON.stringify(grown));
    assert.deepEqual(grown.workspace.activeWorkout.rows.filter(r=>r.kind==='warmup').map(r=>r.issuedTarget.load),[20,27.5,32.5]);
    assert.deepEqual(restoreWorkout(grown.workspace.activeWorkout).state,grown.workspace.activeWorkout);
    const zero=reviewScheduledEquipmentSwitch(w,{...request,calibrationLoad:20,allowRampResize:true});
    assert.equal(zero.status,'equipment_switch_review',JSON.stringify(zero));assert.equal(zero.rampReplacement.addedRows.length,0);
    const noRamp=applyScheduledWorkoutEvent(w,event(w,'switch_equipment',{review:zero,approved:true}));
    assert.equal(noRamp.status,'training_ready',JSON.stringify(noRamp));
    assert.ok(noRamp.workspace.activeWorkout.rows.every(r=>r.kind==='working'));
    assert.deepEqual(restoreWorkout(noRamp.workspace.activeWorkout).state,noRamp.workspace.activeWorkout);
    const review=reviewScheduledEquipmentSwitch(w,request);assert.equal(review.status,'equipment_switch_review',JSON.stringify(review));
    assert.equal(review.warmupAware,true);
    const command=event(w,'switch_equipment',{review,approved:true}),changed=applyScheduledWorkoutEvent(w,command);
    assert.equal(changed.status,'training_ready',JSON.stringify(changed));
    const active=changed.workspace.activeWorkout;
    assert.deepEqual(active.issuance,original.issuance);assert.deepEqual(active.rows.map(r=>r.id),original.rows.map(r=>r.id));
    assert.deepEqual(active.rows.filter(r=>r.kind==='warmup').map(r=>r.issuedTarget.load),[25,35,42.5]);
    assert.ok(active.rows.filter(r=>r.kind==='working').every(r=>r.issuedTarget.load===50&&r.issuedTarget.reps===5&&r.issuedTarget.restSeconds===180));
    assert.ok(active.rows.every(r=>r.identity.equipmentInstanceId==='B'));
    assert.deepEqual(restoreWorkout(active).state,active);
    const undo=reviewScheduledEquipmentSwitchUndo(changed.workspace,{expectedWorkspaceRevision:changed.workspace.revision,
        expectedRevision:active.revision,slotId:'upper:bench',sourceEventId:command.event.id});
    assert.equal(undo.status,'equipment_switch_undo_review');
    const undone=applyScheduledWorkoutEvent(changed.workspace,event(changed.workspace,'undo_equipment_switch',{review:undo,approved:true}));
    assert.equal(undone.status,'training_ready',JSON.stringify(undone));assert.deepEqual(undone.workspace.activeWorkout.rows,original.rows);
    const warm=applyScheduledWorkoutEvent(changed.workspace,event(changed.workspace,'complete',{rowId:active.rows[0].id,
        actual:{load:25,reps:5,rir:null,unit:'lb'}}));assert.equal(warm.status,'training_ready');
    assert.equal(reviewScheduledEquipmentSwitch(warm.workspace,{...request,expectedWorkspaceRevision:warm.workspace.revision,
        expectedRevision:warm.workspace.activeWorkout.revision,equipmentInstanceId:'A',calibrationLoad:40}).reason,'UNSTARTED_WARMUP_EQUIPMENT_REVIEW_REQUIRED');
    const restartRequest={...request,expectedWorkspaceRevision:warm.workspace.revision,
        expectedRevision:warm.workspace.activeWorkout.revision,equipmentInstanceId:'A',calibrationLoad:40,allowWarmupRestart:true};
    const restart=reviewScheduledEquipmentSwitch(warm.workspace,restartRequest);
    assert.equal(restart.status,'equipment_switch_review',JSON.stringify(restart));
    assert.equal(restart.warmupRestart,true);
    assert.deepEqual(restart.preservedWarmupRowIds,[active.rows[0].id]);
    assert.equal(restart.rampReplacement.removedRowIds.length,2);
    assert.equal(restart.rampReplacement.addedRows.length,3);
    const restartCommand=event(warm.workspace,'switch_equipment',{review:restart,approved:true});
    const restarted=applyScheduledWorkoutEvent(warm.workspace,restartCommand);
    assert.equal(restarted.status,'training_ready',JSON.stringify(restarted));
    const rr=restarted.workspace.activeWorkout;
    assert.deepEqual(rr.rows[0],warm.workspace.activeWorkout.rows[0]);
    assert.deepEqual(rr.timer,warm.workspace.activeWorkout.timer);
    assert.deepEqual(rr.rows.filter(r=>r.kind==='warmup').map(r=>[r.identity.equipmentInstanceId,r.status,r.issuedTarget.load]),
        [['B','performed',25],['A','pending',20],['A','pending',27.5],['A','pending',32.5]]);
    assert.deepEqual(restoreWorkout(rr).state,rr);
    assert.equal(applyScheduledWorkoutEvent(restarted.workspace,event(restarted.workspace,'undo',{rowId:rr.rows[0].id})).reason,
        'PRE_SWITCH_ACTUAL_UNDO_REQUIRES_EQUIPMENT_REVIEW');
    const restartUndo=reviewScheduledEquipmentSwitchUndo(restarted.workspace,{expectedWorkspaceRevision:restarted.workspace.revision,
        expectedRevision:rr.revision,slotId:'upper:bench',sourceEventId:restartCommand.event.id});
    assert.equal(restartUndo.status,'equipment_switch_undo_review',JSON.stringify(restartUndo));
    const reverted=applyScheduledWorkoutEvent(restarted.workspace,event(restarted.workspace,'undo_equipment_switch',{review:restartUndo,approved:true}));
    assert.equal(reverted.status,'training_ready',JSON.stringify(reverted));assert.deepEqual(reverted.workspace.activeWorkout.rows,warm.workspace.activeWorkout.rows);
    let switchedFinal=restarted.workspace;
    for(const row of switchedFinal.activeWorkout.rows.filter(r=>r.status==='pending')){
        const r=applyScheduledWorkoutEvent(switchedFinal,event(switchedFinal,'complete',{rowId:row.id,
            actual:{load:row.issuedTarget.load,reps:row.kind==='warmup'?row.issuedTarget.reps:8,rir:row.kind==='warmup'?null:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));switchedFinal=r.workspace;
    }
    const switchedFinish=applyScheduledWorkoutEvent(switchedFinal,event(switchedFinal,'finish'));
    assert.equal(switchedFinish.status,'training_ready',JSON.stringify(switchedFinish));
    assert.deepEqual(switchedFinish.workspace.warmupReceipts.map(r=>r.identity.equipmentInstanceId),['B','A','A','A']);
    assert.equal(switchedFinish.workspace.coachingReceipts.length,1);assert.equal(switchedFinish.workspace.coachingReceipts[0].identity.equipmentInstanceId,'A');
    assert.equal(reviewFinishedReceiptRepair(switchedFinish.workspace,rr.workoutId).status,'receipt_repair_not_needed');
    let final=warm.workspace;
    for(const row of final.activeWorkout.rows.filter(r=>r.status==='pending')){
        const r=applyScheduledWorkoutEvent(final,event(final,'complete',{rowId:row.id,
            actual:{load:row.issuedTarget.load,reps:row.kind==='warmup'?row.issuedTarget.reps:8,rir:row.kind==='warmup'?null:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));final=r.workspace;
    }
    const finished=applyScheduledWorkoutEvent(final,event(final,'finish'));assert.equal(finished.status,'training_ready',JSON.stringify(finished));
    const done=finished.workspace;
    assert.equal(done.coachingReceipts.length,1);assert.equal(done.coachingReceipts[0].identity.equipmentInstanceId,'B');
    assert.equal(done.coachingReceipts[0].sets.length,3);assert.equal(done.warmupReceipts.length,3);
    assert.ok(done.warmupReceipts.every(r=>r.identity.equipmentInstanceId==='B'));
    const next=startReq(done,'2026-12-08','warmup-next');next.equipment=[reviewGymBinding(done,{slotId:'upper:bench',exerciseId:'barbell_bench',equipmentInstanceId:'B'}).binding];
    const progressed=startScheduledWorkout(done,next);assert.equal(progressed.status,'training_ready',JSON.stringify(progressed));
    assert.ok(progressed.workspace.activeWorkout.rows.filter(r=>r.kind==='working').every(r=>r.issuedTarget.load===52.5));
});

test('short-session regional focus uses the same direct credit as program construction',()=>{
    const row=exercise('back:row','chest_supported_row');
    const pull=exercise('back:pull','straight-pulldown');
    const session={dayId:'back',exercises:[row,pull]};
    const before=structuredClone(session);
    // Two sets of either visit take 205 seconds; only one can fit.
    const lats=reviewShortSession({session,catalog:EXERCISES,focus:['lats'],maximumMinutes:10,overheadSeconds:360});
    const upper=reviewShortSession({session,catalog:EXERCISES,focus:['upper_back'],maximumMinutes:10,overheadSeconds:360});
    assert.equal(lats.status,'short_session_review');
    assert.deepEqual(lats.selections.map(r=>r.selectedSets),[0,2]);
    assert.deepEqual(upper.selections.map(r=>r.selectedSets),[2,0]);
    assert.deepEqual(session,before);
});


test('short-session floor covers distinct focused muscles before duplicate focused visits',()=>{
    const a=exercise('upper:curl-a','db_curl');
    const b=exercise('upper:curl-b','db_curl');
    const c=exercise('upper:pushdown','cable_pushdown');
    const session={dayId:'upper',exercises:[a,b,c]};
    const catalog=[{id:'db_curl',muscles:{biceps:{credit:1}}},{id:'cable_pushdown',muscles:{triceps:{credit:1}}}];
    const original=structuredClone(session);
    const q=reviewShortSession({session,catalog,focus:['biceps','triceps'],maximumMinutes:10,overheadSeconds:180});
    assert.equal(q.status,'short_session_review');
    assert.deepEqual(q.selections.map(r=>r.selectedSets),[2,0,2]);
    assert.equal(q.estimatedSeconds,590);
    assert.deepEqual(session,original);
    const single=reviewShortSession({session,catalog,focus:['biceps'],maximumMinutes:10,overheadSeconds:180});
    assert.deepEqual(single.selections.map(r=>r.selectedSets),[2,2,0]);
});

test('reviewed source wave and e1RM issue, complete and replay actual work without changing the saved method',async()=>{
    // Use the actual reviewed source representation of both methods; the
    // ordinary scheduled controller still owns all calendar and history writes.
    for(const mode of ['ordinary','clock','changed-rest'])for(const paired of mode==='ordinary'?[false,true]:[false])for(const method of ['wave','e1rm','dynamic']){
        const interrupted=mode==='clock',changedRest=mode==='changed-rest';
        let w=setup();const p=w.plans[0];p.preferences.includeWarmups=false;
        if(changedRest)p.weeks.push(week(3));
        // Archive test starts with two genuine block identities rather
        // than treating one half of a block as an archived block.
        if(mode==='ordinary'&&!paired){p.weeks[1].blockId='next-block';p.weeks[1].weekInBlock=1;}
        for(const wk of p.weeks){
            wk.phase='strength_accumulation';
            const id=method==='dynamic'?'incline_db_press':'barbell_bench',e=wk.sessions[0].exercises[0];
            e.exerciseId=id;e.slotId='upper:strength';
            const reps=method==='dynamic'?[4,5]:[3,5],ownership={sets:'engine',reps:'engine',rir:'engine',rest:'engine',progressionStyle:'engine'};
            const restSeconds=changedRest&&wk.absoluteWeek>1?120:180;
            e.prescription={role:'primary_strength',reps,rir:2,restSeconds,progressionMethod:method,
                loadingMode:'external_load',legacyLoadingConvention:method==='dynamic'?'dumbbell_per_hand':'barbell_total',ownership,policyVersion:'legacy-exact-baseline-v1'};
            if(method==='dynamic'){
                e.prescription.legacyRepRangeException={schemaVersion:1,phase:wk.phase,exerciseId:id,slotId:e.slotId,
                    savedRange:[...reps],catalogRange:[5,20],issuanceBlocked:true,mayAuthorizeLoad:false};
            }else{
                const reviewed=reviewLegacyAdvancedProgression({exerciseId:id,slotId:e.slotId,sets:e.sets,role:e.prescription.role,
                    progressionStyle:method,reps,rirRange:[1,2],restSeconds,ownership,...(paired?{supersetGroup:'strength-pair'}:{})},{mode:'reviewed_preservation',pairMigrationMode:paired?'reviewed_sequential':undefined,
                    phase:wk.phase,exercise:EXERCISES.find(x=>x.id===id),loadingConvention:'barbell_total'});
                assert.equal(reviewed.status,'advanced_progression_ready');
                e.prescription.legacyAdvancedProgression=reviewed.context;
            }
            wk.protectedSlotIds=[e.slotId];wk.sessions=wk.sessions.slice(0,1);
            if(paired){
                const b=exercise('upper:paired-curl','db_curl');b.sets=2;
                wk.sessions[0].exercises.push(b);
                wk.sessions[0].executionGroups=[{id:'strength-pair',kind:'ordered_sequence',optionIds:[e.slotId,b.slotId],schedule:null}];
            }
        }
        delete p.calendar;
        const initialized=initializeCalendar(p);assert.equal(initialized.status,'calendar_ready',JSON.stringify(initialized));
        p.calendar=initialized.calendar;
        const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;w=structuredClone(next);return true;
        }};
        const controller=createBrowserTrainingController(store);
        const first=startReq(w);first.equipment[0].calibrationLoad=50;const hash=await fingerprint(w);
        assert.equal(startScheduledWorkout(w,first).reason,'EXACT_LEGACY_ADVANCED_ISSUANCE_REVIEW_REQUIRED');
        const missing=structuredClone(first);delete missing.equipment[0].calibrationLoad;
        assert.equal(startScheduledWorkout(w,missing).detail.reviewed.reason,'LEGACY_ADVANCED_EXPLICIT_CALIBRATION_REQUIRED');
        const review=await controller.reviewStart(first);
        assert.equal(review.status,'workout_start_review',JSON.stringify(review));
        assert.equal(await fingerprint(w),hash);
        assert.equal(review.issuance.exercises[0].legacyAdvancedIssuance.context.method,method);
        const tamper=structuredClone(review.request);tamper.equipment[0].legacyAdvancedApproval.review.targets[0].load+=5;
        assert.equal(startScheduledWorkout(w,tamper).reason,'EXACT_LEGACY_ADVANCED_ISSUANCE_REVIEW_REQUIRED');
        // Even if the caller modifies both the review and issued targets,
        // the runtime must not admit inconsistent legacy common-load work.
        for(const mutate of [
            e=>{e.targets[0].load=55;e.legacyAdvancedIssuance.targets[0].load=55;},
            e=>{e.targets[0].amrap=true;e.legacyAdvancedIssuance.targets[0].amrap=true;},
            e=>{e.legacyAdvancedIssuance.referenceId='invented-reference';},
            e=>{e.legacyAdvancedIssuance.reason='LEGACY_E1RM_EARNED_INCREMENT';e.legacyAdvancedIssuance.referenceId=null;}
        ]){
            const raw=structuredClone(review.issuance);mutate(raw.exercises[0]);
            assert.equal(issueWorkout(raw).reason,'INVALID_LEGACY_ADVANCED_ISSUANCE');
        }
        const start=await controller.start(review.request);assert.equal(start.status,'training_ready',JSON.stringify(start));
        if(paired){
            const group=w.activeWorkout.executionGroups[0];
            assert.deepEqual(group.rowIds.map(id=>w.activeWorkout.rows.find(r=>r.id===id).identity.slotId),['upper:strength','upper:strength','upper:strength','upper:paired-curl','upper:paired-curl']);
            const b=w.activeWorkout.rows.find(r=>r.identity.slotId==='upper:paired-curl');
            const refused=await controller.event(event(w,'complete',{rowId:b.id,actual:{load:40,reps:12,rir:2,unit:'lb'}}));
            assert.equal(refused.reason,'EXECUTION_GROUP_ORDER_REQUIRED');
        }
        let sample=null;
        const clockedEvent=async(type,extra={})=>{
            if(!sample)return controller.event(event(w,type,extra));
            sample={...sample,wallMs:sample.wallMs+181000,elapsedMs:sample.elapsedMs+181000};
            const projected=reviewScheduledWorkoutClock(w,sample);
            return commitScheduledTraining(store,{...event(w,type,{...extra,at:projected.logicalNow}),clockSample:sample},'event');
        };
        for(const [i,row] of w.activeWorkout.rows.entries()){
            const actual={load:row.issuedTarget.load,reps:row.identity.slotId==='upper:paired-curl'?12:5,rir:2,unit:'lb'};
            const r=await clockedEvent('complete',{rowId:row.id,actual});
            assert.equal(r.status,'training_ready',JSON.stringify(r));
            if(interrupted&&i===0){
                sample={wallMs:first.issuedAt+3600000,elapsedMs:2000,timebaseId:'recovered-legacy-clock'};
                const recovery=reviewScheduledClockRecovery(w,sample,'restart_remaining');
                assert.equal(recovery.status,'workout_clock_recovery_review',JSON.stringify(recovery));
                const before=structuredClone(w.activeWorkout.rows);
                const applied=await commitScheduledTraining(store,{...event(w,'recover_clock',{at:recovery.at,recovery,approved:true}),clockSample:sample},'event');
                assert.equal(applied.status,'training_ready',JSON.stringify(applied));
                assert.deepEqual(w.activeWorkout.rows,before);
            }
        }
        const finish=await clockedEvent('finish');assert.equal(finish.status,'training_ready',JSON.stringify(finish));
        assert.equal(w.coachingReceipts.length,paired?2:1);
        const receipt=w.coachingReceipts.find(r=>r.identity.slotId==='upper:strength');
        assert.equal(receipt.legacyAdvancedIssuance.context.method,method);
        assert.equal(receipt.progressionContext,undefined);
        const replay=restoreWorkout(w.finishedWorkouts[0]);assert.equal(replay.status,'session_ready');
        assert.deepEqual(workoutReceipts(replay.state).receipts,w.coachingReceipts);
        const next=startReq(w,'2026-12-05','workout-2');delete next.equipment[0].calibrationLoad;
        const renewed=await controller.reviewStart(next);
        assert.equal(renewed.status,'workout_start_review',JSON.stringify(renewed));
        assert.equal(renewed.issuance.exercises[0].legacyAdvancedIssuance.referenceId,receipt.receiptId);
        const expected=interrupted||changedRest||method==='dynamic'?50:52.5;
        assert.equal(renewed.rows[0].issuedTarget.load,expected);
        if(mode==='ordinary'&&!paired){
            // Archive an actual completed source week in a detached logical
            // plan projection. Never mutate the scheduled source workspace.
            const before=structuredClone(w),archive=structuredClone(w.plans[0]),old=archive.weeks.shift();
            archive.archivedBlocks=[{blockId:old.blockId,weeks:[old]}];
            archive.continuous={mode:'guided'};
            const {validatePlanHistory}=await import('./continuous-history.mjs');
            assert.equal(validatePlanHistory(archive),true);
            const wk=archive.weeks[0],day=wk.sessions[0],row=day.exercises[0];
            const args={workspace:w,plan:archive,week:wk,session:day,exercise:row,identity:receipt.identity,
                inventory:next.equipment[0].inventory,issuedAt:next.issuedAt,verifyReceipt:()=>null};
            const reviewed=reviewLegacyAdvancedIssuance(args);
            assert.equal(reviewed.status,'legacy_advanced_issuance_review',JSON.stringify(reviewed));
            assert.equal(reviewed.referenceId,receipt.receiptId);
            assert.deepEqual(reviewed.targets,renewed.issuance.exercises[0].legacyAdvancedIssuance.targets);
            const wrongDay={...day,dayId:'lower'};
            assert.equal(reviewLegacyAdvancedIssuance({...args,session:wrongDay}).reason,'LEGACY_ADVANCED_SOURCE_DAY_OR_WEEK_REVIEW_REQUIRED');
            const duplicate=structuredClone(archive);
            duplicate.archivedBlocks.push(structuredClone(duplicate.archivedBlocks[0]));
            assert.equal(reviewLegacyAdvancedIssuance({...args,plan:duplicate}).reason,'LEGACY_ADVANCED_SOURCE_DAY_OR_WEEK_REVIEW_REQUIRED');
            const ordinary=structuredClone(row);
            ordinary.prescription.progressionMethod='double';
            ordinary.prescription.reps=[3,5];
            delete ordinary.prescription.legacyAdvancedProgression;
            delete ordinary.prescription.legacyRepRangeException;
            const exit=reviewLegacyAdvancedExit({...args,exercise:ordinary});
            assert.equal(exit.status,'progression_review',JSON.stringify(exit));
            assert.equal(exit.referenceId,receipt.receiptId);
            assert.deepEqual(exit.targets.map(t=>t.load),[50,50,50]);
            assert.equal(reviewLegacyAdvancedExit({...args,exercise:ordinary,session:wrongDay}).reason,'LEGACY_ADVANCED_SOURCE_DAY_OR_WEEK_REVIEW_REQUIRED');
            const forged=structuredClone(w);forged.coachingReceipts[0].sets[0].reps++;
            assert.equal(reviewLegacyAdvancedExit({...args,workspace:forged,exercise:ordinary}).reason,'LEGACY_ADVANCED_EXIT_REVIEW_REQUIRED');
            assert.deepEqual(w,before);
            console.log('M3E_LEGACY_ADVANCED_ARCHIVED_SOURCE',JSON.stringify({actual:true,method,completedWorkouts:w.finishedWorkouts.length,
                archivedSource:true,exactTargets:true,exactReference:true,otherDayRefused:true,duplicateSourceRefused:true,
                ordinaryExitHold:true,exitWrongDayRefused:true,exitTamperRefused:true,immutable:true,coldReplay:true}));
        }
        if(paired){
            const independent=w.coachingReceipts.find(r=>r.identity.slotId==='upper:paired-curl');
            assert.ok(independent&&!independent.legacyAdvancedIssuance);
            assert.ok(renewed.rows.filter(r=>r.identity.slotId==='upper:paired-curl').every(r=>r.issuedTarget.load===42.5));
        }
        const invalid=structuredClone(w);invalid.coachingReceipts[0].sets[0].load=100;
        assert.equal(startScheduledWorkout(invalid,next).reason,'KNOWN_WORKOUT_RECEIPT_REPAIR_REQUIRED');
        if(changedRest){
            const previous=structuredClone(w);
            assert.equal(renewed.issuance.exercises[0].legacyAdvancedIssuance.reason,'LEGACY_ADVANCED_CHANGED_REST_HOLD');
            assert.ok(renewed.rows.every(r=>r.issuedTarget.load===50&&r.issuedTarget.restSeconds===120));
            const issued=await controller.start(renewed.request);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
            for(const row of w.activeWorkout.rows){
                const r=await controller.event(event(w,'complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:5,rir:2,unit:'lb'}}));
                assert.equal(r.status,'training_ready',JSON.stringify(r));
            }
            assert.equal((await controller.event(event(w,'finish'))).status,'training_ready');
            assert.equal(w.finishedWorkouts.length,2);
            assert.deepEqual(w.finishedWorkouts[0],previous.finishedWorkouts[0]);
            assert.deepEqual(w.coachingReceipts[0],previous.coachingReceipts[0]);
            const third=startReq(w,'2026-12-09','workout-3');delete third.equipment[0].calibrationLoad;
            const thirdReview=await controller.reviewStart(third);
            assert.equal(thirdReview.status,'workout_start_review',JSON.stringify(thirdReview));
            const thirdLoad=method==='dynamic'?50:52.5;
            assert.ok(thirdReview.rows.every(r=>r.issuedTarget.load===thirdLoad));
            assert.equal(thirdReview.issuance.exercises[0].legacyAdvancedIssuance.referenceId,w.coachingReceipts[1].receiptId);
            assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.finishedWorkouts[1]))).state,w.finishedWorkouts[1]);
            console.log('M3E_LEGACY_ADVANCED_REST_CONTINUITY',JSON.stringify({actual:true,method,completedWorkouts:2,
                protectedSets:3,priorRest:180,nextRest:120,priorLoad:50,heldLoad:50,thirdLoad,
                exactReference:true,oneExposureHold:true,tamperedReplayRefused:true,coldReplay:true,immutable:true}));
        }else if(interrupted){
            const {clockInterruptedExposure}=await import('./workout-clock.mjs');
            assert.equal(clockInterruptedExposure(replay.state,'upper:strength'),true);
            assert.equal(renewed.issuance.exercises[0].legacyAdvancedIssuance.reason,'LEGACY_ADVANCED_CLOCK_INTERRUPTED_HOLD');
            assert.ok(renewed.rows.every(r=>r.issuedTarget.load===50));
            const previous=structuredClone(w);
            const issued=await controller.start(renewed.request);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
            for(const row of w.activeWorkout.rows){
                const r=await controller.event(event(w,'complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:5,rir:2,unit:'lb'}}));
                assert.equal(r.status,'training_ready',JSON.stringify(r));
            }
            const completed=await controller.event(event(w,'finish'));assert.equal(completed.status,'training_ready',JSON.stringify(completed));
            assert.equal(w.finishedWorkouts.length,2);
            assert.deepEqual(w.finishedWorkouts[0],previous.finishedWorkouts[0]);
            assert.deepEqual(w.coachingReceipts[0],previous.coachingReceipts[0]);
            assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.finishedWorkouts[1]))).state,w.finishedWorkouts[1]);
            console.log('M3E_LEGACY_ADVANCED_CLOCK_HOLD',JSON.stringify({actual:true,method,completedWorkouts:2,
                protectedSets:3,priorLoad:50,nextLoad:50,clockInterrupted:true,exactReference:true,
                tamperRefused:true,validReissuance:true,coldReplay:true,immutable:true}));
        }else console.log('LEGACY_ADVANCED_ISSUANCE_ACCEPTANCE',JSON.stringify({method,paired,calibration:50,nextLoad:expected,
            actualReceipt:receipt.receiptId,replayed:true,sourceMethodPreserved:true}));
    }
});


test('reviewed legacy method-only ownership preserves lengthened partials through scheduled logging and replay',async()=>{
    const {reviewLegacyTechnique}=await import('./legacy-technique-bridge.mjs');
    const {reviewManualPrescriptionIssuance}=await import('./manual-prescription-issuance.mjs');
    const w=setup(),plan=w.plans[0],week=plan.weeks[0],session=week.sessions[0],e=session.exercises[0];
    const phase=week.phase,role=e.prescription.role,ownership={progressionStyle:'user'};
    const catalog=EXERCISES.find(x=>x.id==='oh-cable-ext');
    const saved={exerciseId:catalog.id,role,sets:4,protected:true,ownership,progressionStyle:'dynamic',
        sourceTechnique:{type:'lengthened_partials',appliesTo:'last_set'}};
    const options={mode:'reviewed_replacement',exercise:catalog,phase,experience:'advanced',rir:2};
    const technique=reviewLegacyTechnique(saved,options);
    assert.equal(technique.status,'legacy_technique_ready');
    assert.equal(reviewLegacyTechnique({...saved,ownership:{...ownership,reps:'user'}},options).status,'legacy_technique_unresolved');
    const incline=EXERCISES.find(x=>x.id==='inc-curl');
    assert.equal(compileTechnique(incline,role,phase,'advanced','lengthened_partials').status,'technique_compiled');
    e.exerciseId=catalog.id;e.sets=4;
    e.prescription={...e.prescription,reps:[10,15],progressionMethod:'dynamic',loadingMode:'external_load',ownership,
        policyVersion:'legacy-exact-baseline-v1',advancedTechnique:technique.protocol,
        techniqueContext:{source:'authored',phase,experience:'advanced'}};
    week.protectedSlotIds=[e.slotId];plan.preferences.includeWarmups=false;
    const request=startReq(w),binding=request.equipment[0],identity={exerciseId:e.exerciseId,slotId:e.slotId,
        gymId:binding.gymId,equipmentInstanceId:binding.equipmentInstanceId,attachmentId:binding.attachmentId};
    const targets=[50,50,50,40].map((load,i)=>({position:i+1,load,unit:'lb',reps:10,rir:2}));
    const args={workspaceRevision:w.revision,plan,week,session,exercise:e,identity,inventory:binding.inventory,targets,issuedAt:request.issuedAt};
    const reviewed=reviewManualPrescriptionIssuance(args);
    assert.equal(reviewed.status,'manual_issuance_review');
    assert.equal(reviewManualPrescriptionIssuance({...args,exercise:{...e,prescription:{...e.prescription,ownership:{...ownership,sets:'user'}}}}).status,'manual_issuance_unresolved');
    binding.manualPrescription={accepted:true,targets,review:reviewed};
    const before=structuredClone(w),started=startScheduledWorkout(w,request);
    assert.equal(started.status,'training_ready',JSON.stringify(started));assert.deepEqual(w,before);
    let current=started.workspace;
    for(const row of current.activeWorkout.rows.filter(r=>r.kind==='working')){
        const result=applyScheduledWorkoutEvent(current,event(current,'complete',{rowId:row.id,actual:{load:row.target.load,reps:10,rir:2,unit:'lb'}}));
        assert.equal(result.status,'training_ready',JSON.stringify(result));current=result.workspace;
        if(row.position<4)assert.equal(current.activeWorkout.rows.some(r=>r.kind==='extension'),false);
    }
    const extension=current.activeWorkout.rows.find(r=>r.kind==='extension');
    assert.equal(extension.target.load,40);
    assert.equal(restoreWorkout(JSON.parse(JSON.stringify(current.activeWorkout))).status,'session_ready');
    const logged=applyScheduledWorkoutEvent(current,event(current,'complete',{rowId:extension.id,actual:{load:40,reps:5,rir:0,unit:'lb'}}));
    assert.equal(logged.status,'training_ready');current=logged.workspace;
    const finished=applyScheduledWorkoutEvent(current,event(current,'finish'));
    assert.equal(finished.status,'training_ready',JSON.stringify(finished));
    const final=finished.workspace;
    assert.equal(final.coachingReceipts[0].sets.length,4);
    assert.equal(final.coachingReceipts[0].progressionContext.method,'dynamic');
    assert.equal(final.extensionReceipts.length,1);
    assert.equal(final.extensionReceipts[0].actual.load,40);
    assert.equal(restoreWorkout(JSON.parse(JSON.stringify(final.finishedWorkouts[0]))).status,'session_ready');
    assert.deepEqual(final.history,before.history);
    console.log('OWNED_LEGACY_AMPLIFIER_SCHEDULED_REPLAY',JSON.stringify({working:4,extensions:1,method:'dynamic',lastLoad:40,coldReplay:true}));
});


test('planned custom exercise scoped catalog supports actual ordinary progression and recipe reconstruction',async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {liveCustomExerciseSnapshots}=await import('./custom-exercise-catalog.mjs');
    const {applyProfileEvent}=await import('./training-profile.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding}=await import('./gym-registry.mjs');
    const id='custom:planned-curl',slot='upper:personal-curl';
    let w={revision:0,plans:[],history:[{id:'untouched'}]};
    const definition={exerciseId:id,name:'Personal cable curl',baseExerciseId:'cable_curl',notes:'Exact setup',archived:false};
    const profile=await applyProfileEvent(w,{expectedWorkspaceRevision:0,event:{id:'definition',type:'custom_exercise',at:Date.parse('2026-11-30T12:00Z'),previousEventId:null,value:definition}});
    assert.equal(profile.status,'profile_event_ready',JSON.stringify(profile));w=profile.workspace;
    const gym={id:'g',label:'Gym',active:true,equipment:['cable'],stocks:[{id:'stock',label:'Stock',inventory:{kind:'exact',unit:'lb',loads:[20,25,30]}}],
        movements:[{exerciseId:id,defaultId:'A',variants:['A','B'].map(x=>({id:x,label:x,stockId:'stock',active:true,attachments:['none'],defaultAttachmentId:'none'}))}]};
    const gymRequest={operationId:'register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:'g'};
    const gymReview=await reviewGymRegistryUpdate(w,gymRequest);
    assert.equal(gymReview.status,'gym_registry_review',JSON.stringify(gymReview));
    w=(await applyGymRegistryUpdate(w,{request:gymRequest,review:gymReview,approval:{accepted:true,fingerprint:gymReview.approvalFingerprint}})).workspace;
    const canonical=await fingerprint(EXERCISES),snapshot=liveCustomExerciseSnapshots(w).find(x=>x.entry.id===id);
    assert.ok(snapshot);
    const preferences={split:'full_body',focus:['biceps'],allowSupersets:false};
    const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:[...EXERCISES,snapshot.entry],
        equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],
        athleteDoseBounds:[{id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3}],
        phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:5,doseCurve:{entryPermille:1000,exitPermille:1000},
            days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
            visits:[{id:slot,exerciseId:id,dayId:'upper',requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
            minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}]}};
    const req={operation:'create_program',expectedWorkspaceRevision:w.revision,targetPolicyVersion:'rewrite-v1',newPlanId:'custom-plan',preferences,construction,calendar:{},recordConstructionRecipe:true};
    const before=structuredClone(w),forged=structuredClone(req);
    // Actual Program alternatives use the same construction and commit authority.
    const baseReq=structuredClone(req);baseReq.newPlanId='base-plan';
    baseReq.construction.input.catalog=EXERCISES;
    baseReq.construction.input.phases[0].visits[0].exerciseId='cable_curl';
    const baseReview=await reviewPlanOperation(w,baseReq);
    assert.equal(baseReview.status,'operation_review',JSON.stringify(baseReview));
    let branch=(await applyPlanOperation(w,baseReview,{accepted:true,fingerprint:baseReview.approvalFingerprint})).workspace;
    const sourcePlan=structuredClone(branch.plans[0]),sourceBranch=structuredClone(branch);
    const adapter=createBrowserTrainingController({async read(){return structuredClone(branch);},async compareAndSwap(expected,next){
        if(expected.revision!==branch.revision||expected.fingerprint!==await fingerprint(branch)||next.revision!==branch.revision+1)return false;
        branch=structuredClone(next);return true;
    }});
    const swapRequest={workspaceRevision:branch.revision,planId:sourcePlan.id,weekId:sourcePlan.weeks[0].id,dayId:'upper',slotId:slot,catalog:EXERCISES,asOf:Date.parse('2026-12-01T12:00Z'),gymId:'g'};
    const alternatives=await adapter.readExerciseAlternatives(swapRequest);
    assert.equal(alternatives.status,'swap_review_ready',JSON.stringify(alternatives));
    assert.equal(alternatives.candidateNames[id],'Personal cable curl');
    assert.ok(alternatives.candidates.some(x=>x.exerciseId===id));
    const replacement=await adapter.reviewSavedExerciseSwap({...swapRequest,exerciseId:id});
    assert.equal(replacement.status,'operation_review',JSON.stringify(replacement));
    assert.deepEqual(branch,sourceBranch);
    const replaced=await adapter.acceptPlan(replacement,{accepted:true,fingerprint:replacement.approvalFingerprint},'planned-custom-swap');
    assert.equal(replaced.status,'transaction_committed',JSON.stringify(replaced));
    assert.deepEqual(branch,replaced.workspace);
    assert.ok(branch.plans[0].weeks.every((x,i)=>x.audit.workingSets===sourcePlan.weeks[i].audit.workingSets&&x.sessions[0].exercises[0].exerciseId===id));
    assert.equal((await restoreSavedConstruction(branch.plans[0],EXERCISES)).status,'saved_construction_ready');
    assert.deepEqual(branch.history,sourceBranch.history);
    const swappedWeeks=branch.plans[0].weeks.length;
    const undone=await adapter.undoPlan({operationId:'planned-custom-swap',undoId:'planned-custom-swap-undo',expectedWorkspaceRevision:branch.revision,accepted:true});
    assert.equal(undone.status,'transaction_undone',JSON.stringify(undone));
    assert.deepEqual(branch.plans[0].weeks,sourcePlan.weeks);
    assert.equal(branch.plans[0].customCatalogSnapshots,undefined);
    assert.deepEqual(branch.history,sourceBranch.history);
    console.log('PLANNED_CUSTOM_REPLACEMENT_ACCEPTANCE',JSON.stringify({review:true,applied:true,undo:true,sets:3,weeks:swappedWeeks,recipeReady:true,historyUnchanged:true}));
    forged.construction.input.catalog.at(-1).name='Forged';
    assert.equal((await reviewPlanOperation(w,forged)).reason,'EXACT_PLANNED_CUSTOM_CATALOG_REQUIRED');
    const review=await reviewPlanOperation(w,req);assert.equal(review.status,'operation_review',JSON.stringify(review));
    assert.deepEqual(w,before);
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));w=applied.workspace;
    const plan=w.plans[0];assert.deepEqual(plan.customCatalogSnapshots,[snapshot]);
    assert.ok(plan.weeks.every(x=>x.audit.workingSets===3&&x.sessions[0].exercises[0].exerciseId===id));
    const restored=await restoreSavedConstruction(plan,EXERCISES);assert.equal(restored.status,'saved_construction_ready',JSON.stringify(restored));
    // Reopen the actual saved personal recipe against a proposed exact
    // canonical extension, preserving the personal suffix and all actuals.
    const {floorGluteBridgeDefinition}=await import('./catalog-revision.mjs');
    const extension=floorGluteBridgeDefinition(),isExpanded=EXERCISES.at(-1)?.id===extension.id;
    const oldCatalog=isExpanded?EXERCISES.slice(0,-1):EXERCISES,expanded=isExpanded?EXERCISES:[...EXERCISES,extension],customBefore=structuredClone(w);
    const exportPath=process.env.PURSUIT_CUSTOM_CATALOG_EXPORT,importPath=process.env.PURSUIT_CUSTOM_CATALOG_IMPORT;
    if(exportPath){
        assert.equal(isExpanded,false);
        const {writeFile}=await import('node:fs/promises');
        await writeFile(exportPath,JSON.stringify({workspace:w,planId:plan.id,restored,catalogFingerprint:await fingerprint(oldCatalog)}));
    }
    let historicalWorkspace=w,historicalPlan=plan,historicalExact=restored;
    if(importPath){
        assert.equal(isExpanded,true);
        const {readFile}=await import('node:fs/promises');
        const prior=JSON.parse(await readFile(importPath,'utf8'));
        assert.equal(await fingerprint(oldCatalog),prior.catalogFingerprint);
        historicalWorkspace=prior.workspace;historicalPlan=prior.workspace.plans.find(p=>p.id===prior.planId);historicalExact=prior.restored;
        assert.deepEqual(historicalPlan.customCatalogSnapshots,[snapshot]);
    }
    const historicalBefore=structuredClone(historicalWorkspace);
    // In ordinary current-runtime tests, verify the current exact recipe.
    // The dedicated import job additionally verifies actual prior bytes.
    const historicalBase=isExpanded&&!importPath?expanded:oldCatalog;
    const historical=await restoreSavedConstruction(historicalPlan,expanded);
    assert.deepEqual(historical,historicalExact);
    assert.deepEqual(await restoreSavedConstruction(historicalPlan,[...expanded,snapshot.entry]),historicalExact);
    const forgedSnapshot={...snapshot.entry,name:'Forged personal name'};
    const alteredExtension={...extension,practicalReps:[1,30]};
    for(const invalid of [[...expanded,forgedSnapshot],[...oldCatalog,alteredExtension,snapshot.entry],
        [...oldCatalog,snapshot.entry,extension],[...expanded,extension],[...expanded,snapshot.entry,snapshot.entry]]){
        assert.notEqual((await restoreSavedConstruction(historicalPlan,invalid)).status,'saved_construction_ready');
    }
    for(const operation of ['optimize','refresh']){
        const result=await reviewPlanOperation(historicalWorkspace,{operation,expectedWorkspaceRevision:historicalWorkspace.revision,sourcePlanId:historicalPlan.id,
            expectedPlanRevision:historicalPlan.revision,targetPolicyVersion:historicalPlan.policyVersion,scopeWeekIds:historicalPlan.weeks.map(x=>x.id),
            construction:historical.construction,recordConstructionRecipe:true});
        assert.equal(result.status,'operation_unchanged',JSON.stringify(result));
    }
    assert.deepEqual(w,customBefore);assert.deepEqual(historicalWorkspace,historicalBefore);
    assert.equal(await fingerprint(historicalBase.concat(snapshot.entry)),historicalPlan.constructionRecipe.catalogFingerprint);
    console.log(isExpanded&&!importPath?'M3E_CURRENT_CUSTOM_CATALOG':'M3E_CUSTOM_CATALOG_REVISION_CANDIDATE',JSON.stringify({actualSavedCustomRecipe:true,exactCanonicalRevision:true,
        exactPersonalSuffix:true,forgedSnapshotRefused:true,alteredExtensionRefused:true,reorderedRefused:true,duplicateRefused:true,
        optimize:true,refresh:true,immutableWorkspace:true}));
    const opt=await reviewPlanOperation(w,{operation:'optimize',expectedWorkspaceRevision:w.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,
        targetPolicyVersion:plan.policyVersion,scopeWeekIds:plan.weeks.map(x=>x.id),construction:restored.construction,recordConstructionRecipe:true});
    assert.equal(opt.status,'operation_unchanged',JSON.stringify(opt));
    const issue=(state,date,workoutId,variant='A')=>{
        const p=state.plans[0],next=calendarToday(p,date).next,binding=reviewGymBinding(state,{slotId:slot,exerciseId:id,equipmentInstanceId:variant});
        assert.equal(binding.status,'gym_binding_ready');
        return {expectedWorkspaceRevision:state.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,workoutId,today:date,issuedAt:Date.parse(date+'T15:00Z'),equipment:[{...binding.binding,calibrationLoad:25}]};
    };
    const first=startScheduledWorkout(w,issue(w,'2026-12-01','custom-one'));
    assert.equal(first.status,'training_ready',JSON.stringify(first));
    assert.deepEqual(first.workspace.activeWorkout.issuance.exercises[0].customCatalog,snapshot);
    assert.equal(restoreWorkout(first.workspace.activeWorkout).status,'session_ready');
    const context=first.workspace.activeWorkout.issuance.exercises[0].progressionContext;
    assert.ok(context.repFlex?.max>=context.reps[1]+3);
    assert.deepEqual(plan.weeks[0].sessions[0].exercises[0].prescription.reps,plan.weeks[1].sessions[0].exercises[0].prescription.reps);
    assert.equal(plan.weeks[0].sessions[0].exercises[0].prescription.rir,plan.weeks[1].sessions[0].exercises[0].prescription.rir);
    w=first.workspace;
    for(const row of w.activeWorkout.rows){
        const logged=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual:{load:25,reps:context.repFlex.max,rir:context.rir+1,unit:'lb'}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged));w=logged.workspace;
    }
    const finish=applyScheduledWorkoutEvent(w,event(w,'finish'));assert.equal(finish.status,'training_ready',JSON.stringify(finish));w=finish.workspace;
    const receipt=w.coachingReceipts[0];assert.equal(receipt.identity.exerciseId,id);assert.ok(receipt.progressionContext);assert.ok(receipt.sets.every(x=>!x.nonComparable&&x.load===25));
    const second=startScheduledWorkout(w,issue(w,'2026-12-08','custom-two'));
    assert.equal(second.status,'training_ready',JSON.stringify(second));
    assert.equal(second.reviews[0].referenceId,receipt.receiptId);
    assert.equal(second.reviews[0].reason,'REP_RANGE_BRIDGE');
    assert.ok(second.workspace.activeWorkout.rows.every(x=>x.target.load===30&&x.target.repBridge?.kind==='capacity_supported_increment'));
    assert.equal(restoreWorkout(second.workspace.activeWorkout).status,'session_ready');
    // Separate finite personal rest review: same saved movement and stock,
    // independently audited timing, actual issued timer, unchanged history.
    const restBefore=structuredClone(w),restPlan=w.plans[0],restWeek=restPlan.weeks[1];
    const personalRestRequest={operation:'edit_program_rest',expectedWorkspaceRevision:w.revision,
        sourcePlanId:restPlan.id,expectedPlanRevision:restPlan.revision,targetPolicyVersion:restPlan.policyVersion,
        catalog:[...EXERCISES,snapshot.entry],restEdit:{weekId:restWeek.id,dayId:'upper',slotId:slot,restSeconds:120}};
    const personalRest=await reviewPlanOperation(w,personalRestRequest);
    assert.equal(personalRest.status,'operation_review',JSON.stringify(personalRest));
    assert.deepEqual(w,restBefore);
    const restDiff=personalRest.proposal.diff[0];
    assert.equal(restDiff.previousSets,3);assert.equal(restDiff.proposedSets,3);
    assert.equal(restDiff.from,90);assert.equal(restDiff.to,120);
    assert.equal(restDiff.afterSeconds-restDiff.beforeSeconds,60);
    assert.deepEqual(personalRest.proposal.plan.weeks.filter(x=>x.id!==restWeek.id),restPlan.weeks.filter(x=>x.id!==restWeek.id));
    const invalidRestCatalog={...personalRestRequest,catalog:[...EXERCISES,{...snapshot.entry,name:'Altered personal name'}]};
    assert.equal((await reviewPlanOperation(w,invalidRestCatalog)).reason,'EXACT_PERSONAL_REST_SCOPE_REQUIRED');
    assert.equal((await reviewPlanOperation(w,{...personalRestRequest,restEdit:{...personalRestRequest.restEdit,weekId:restPlan.weeks[0].id}})).reason,'PROGRAM_REST_SLOT_PROTECTED');
    const forgedRest=structuredClone(personalRest);forgedRest.proposal.plan.weeks[1].sessions[0].exercises[0].prescription.restSeconds=150;
    forgedRest.approvalFingerprint=await fingerprint(forgedRest.proposal);
    assert.equal((await applyPlanOperation(w,forgedRest,{accepted:true,fingerprint:forgedRest.approvalFingerprint})).reason,'PROGRAM_REST_REVIEW_CHANGED');
    const restApplied=await applyPlanOperation(w,personalRest,{accepted:true,fingerprint:personalRest.approvalFingerprint});
    assert.equal(restApplied.status,'operation_applied_for_persistence',JSON.stringify(restApplied));
    const restState=restApplied.workspace,restEdited=restState.plans[0];
    const restRecipe=await restoreSavedConstruction(restEdited,EXERCISES);
    assert.equal(restRecipe.status,'saved_construction_ready',JSON.stringify(restRecipe));
    // Reconstruct from the exact edited recipe, never compensate for a
    // changed rest interval by changing the prescribed roster or dose.
    const restReconstruction=[];
    for(const operation of ['optimize','refresh']){
        const result=await reviewPlanOperation(restState,{operation,expectedWorkspaceRevision:restState.revision,
            sourcePlanId:restEdited.id,expectedPlanRevision:restEdited.revision,targetPolicyVersion:restEdited.policyVersion,
            scopeWeekIds:[restWeek.id],construction:restRecipe.construction,recordConstructionRecipe:true});
        assert.equal(result.status,'operation_unchanged',JSON.stringify({operation,status:result.status,reason:result.reason,detail:result.detail}));
        restReconstruction.push(operation);
    }
    // The rest choice is week-local: later-only and disjoint planned
    // scopes must remain no-ops; neither may rewrite a completed week
    // or silently widen the requested scope to the remainder of the block.
    const restStable=structuredClone(restState);
    for(const operation of ['optimize','refresh']){
        const base={operation,expectedWorkspaceRevision:restState.revision,sourcePlanId:restEdited.id,
            expectedPlanRevision:restEdited.revision,targetPolicyVersion:restEdited.policyVersion,
            construction:restRecipe.construction,recordConstructionRecipe:true};
        for(const scopeWeekIds of [[restEdited.weeks[2].id],[restWeek.id,restEdited.weeks[3].id],
            restEdited.weeks.slice(1).map(x=>x.id)]){
            const result=await reviewPlanOperation(restState,{...base,scopeWeekIds});
            assert.equal(result.status,'operation_unchanged',JSON.stringify({operation,scopeWeekIds,status:result.status,reason:result.reason,detail:result.detail}));
        }
        const completed=await reviewPlanOperation(restState,{...base,scopeWeekIds:[restEdited.weeks[0].id]});
        assert.equal(completed.status,'operation_unresolved');
        const altered=structuredClone(base);altered.construction.input.phases[0].visits[0].setupSeconds+=1;
        const invalid=await reviewPlanOperation(restState,{...altered,scopeWeekIds:[restWeek.id]});
        assert.equal(invalid.status,'operation_unresolved');
    }
    assert.deepEqual(restState,restStable);
    // Actual controller transaction and undo: use a separate branch so
    // the accepted source execution and its immutable history stay intact.
    let restBranch=structuredClone(w);
    const restAdapter=createBrowserTrainingController({async read(){return structuredClone(restBranch);},
        async compareAndSwap(expected,next){
            if(expected.revision!==restBranch.revision||expected.fingerprint!==await fingerprint(restBranch)||next.revision!==restBranch.revision+1)return false;
            restBranch=structuredClone(next);return true;
        }});
    const restReviewed=await restAdapter.reviewPlan(personalRestRequest);
    assert.equal(restReviewed.status,'operation_review',JSON.stringify(restReviewed));
    const restCommitted=await restAdapter.acceptPlan(restReviewed,{accepted:true,fingerprint:restReviewed.approvalFingerprint},'personal-rest-review-transaction');
    assert.equal(restCommitted.status,'transaction_committed',JSON.stringify(restCommitted));
    assert.deepEqual(restBranch.plans[0].weeks,restEdited.weeks);
    const restUndone=await restAdapter.undoPlan({operationId:'personal-rest-review-transaction',undoId:'personal-rest-review-undo',expectedWorkspaceRevision:restBranch.revision,accepted:true});
    assert.equal(restUndone.status,'transaction_undone',JSON.stringify(restUndone));
    assert.deepEqual(restBranch.plans[0].weeks,restPlan.weeks);
    assert.deepEqual(restBranch.plans[0].customCatalogSnapshots,restPlan.customCatalogSnapshots);
    assert.equal((await restoreSavedConstruction(restBranch.plans[0],EXERCISES)).status,'saved_construction_ready');
    assert.deepEqual(restBranch.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(restBranch.coachingReceipts,w.coachingReceipts);
    assert.deepEqual(w,restBefore);
    console.log('M3E_PERSONAL_REST_RECONSTRUCTION',JSON.stringify({optimizeNoOp:restReconstruction.includes('optimize'),refreshNoOp:restReconstruction.includes('refresh'),commit:true,undo:true,exactWeeks:true,exactCatalog:true,recipe:true,immutable:true}));
    const restStart=startScheduledWorkout(restState,issue(restState,'2026-12-08','personal-rest-edited'));
    assert.equal(restStart.status,'training_ready',JSON.stringify(restStart));
    assert.equal(restStart.reviews[0].referenceId,receipt.receiptId);
    assert.deepEqual(restStart.workspace.activeWorkout.issuance.exercises[0].customCatalog,snapshot);
    assert.ok(restStart.workspace.activeWorkout.rows.every(x=>x.issuedTarget.restSeconds===120));
    assert.deepEqual(restStart.workspace.activeWorkout.rows.map(x=>x.target.load),second.workspace.activeWorkout.rows.map(x=>x.target.load));
    let restActual=restStart.workspace;
    for(const row of restActual.activeWorkout.rows.filter(r=>r.status==='pending')){
        const logged=applyScheduledWorkoutEvent(restActual,event(restActual,'complete',{rowId:row.id,
            actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged));restActual=logged.workspace;
        if(restActual.activeWorkout.rows.some(r=>r.status==='pending'))
            assert.equal(restActual.activeWorkout.timer.deadline-restActual.activeWorkout.timer.startedAt,120000);
    }
    const restDone=applyScheduledWorkoutEvent(restActual,event(restActual,'finish'));
    assert.equal(restDone.status,'training_ready',JSON.stringify(restDone));
    assert.deepEqual(restDone.workspace.finishedWorkouts.slice(0,-1),w.finishedWorkouts);
    assert.deepEqual(restDone.workspace.coachingReceipts.slice(0,-1),w.coachingReceipts);
    assert.deepEqual(restoreWorkout(restDone.workspace.finishedWorkouts.at(-1)).state,restDone.workspace.finishedWorkouts.at(-1));
    assert.deepEqual(w,restBefore);
    console.log('M3E_PERSONAL_PROGRAM_REST',JSON.stringify({review:true,exactCatalog:true,forgedRefused:true,completedRefused:true,recipe:true,sets:3,previousRest:90,nextRest:120,addedSeconds:60,actual:true,timer:true,progressionUnchanged:true,coldReplay:true,immutable:true}));
    // Independently compose the two athlete-owned changes in both orders.
    // Start with the same actual predecessor; no synthetic history or
    // fallback calibration can stand in for its verified receipt.
    const composedResults=[],composedRows=[],resetResults=[];
    for(const direction of ['rest_then_prescription','prescription_then_rest']){
        let state=structuredClone(w);
        const original=structuredClone(state),p=state.plans[0],week=p.weeks[1],row=week.sessions[0].exercises[0],prior=row.prescription;
        const reps=[Math.min(prior.reps[0]+1,prior.reps[1]),prior.reps[1]],rir=prior.rir<5?prior.rir+1:4;
        const ctl=createBrowserTrainingController({async read(){return structuredClone(state);},async compareAndSwap(expected,next){
            if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state)||next.revision!==state.revision+1)return false;
            state=structuredClone(next);return true;
        }});
        const request=kind=>({operation:kind,expectedWorkspaceRevision:state.revision,sourcePlanId:p.id,
            expectedPlanRevision:state.plans[0].revision,targetPolicyVersion:p.policyVersion,catalog:[...EXERCISES,snapshot.entry],
            ...(kind==='edit_program_rest'?{restEdit:{weekId:week.id,dayId:'upper',slotId:slot,restSeconds:120}}:
                {prescriptionEdit:{weekId:week.id,dayId:'upper',slotId:slot,sets:row.sets,reps,rir,method:prior.progressionMethod}})});
        const kinds=direction==='rest_then_prescription'?['edit_program_rest','edit_program_prescription']:['edit_program_prescription','edit_program_rest'];
        for(const [i,kind] of kinds.entries()){
            const baseline=structuredClone(state),req=request(kind),review=await ctl.reviewPlan(req);
            assert.equal(review.status,'operation_review',JSON.stringify({direction,kind,reason:review.reason,detail:review.detail}));
            assert.deepEqual(state,baseline);
            const forged=structuredClone(review);forged.proposal.plan.weeks[1].sessions[0].exercises[0].prescription.rir=5;
            forged.approvalFingerprint=await fingerprint(forged.proposal);
            assert.equal((await applyPlanOperation(state,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,
                kind==='edit_program_rest'?'PROGRAM_REST_REVIEW_CHANGED':'PROGRAM_PRESCRIPTION_REVIEW_CHANGED');
            const operationId=direction+'-'+i;
            assert.equal((await ctl.acceptPlan(review,{accepted:true,fingerprint:review.approvalFingerprint},operationId)).status,'transaction_committed');
            const committed=structuredClone(state);
            assert.equal((await ctl.undoPlan({operationId,undoId:operationId+'-undo',expectedWorkspaceRevision:state.revision,accepted:true})).status,'transaction_undone');
            assert.deepEqual(state.plans[0].weeks,baseline.plans[0].weeks);
            const fresh=await ctl.reviewPlan(request(kind));
            assert.equal(fresh.status,'operation_review',JSON.stringify({direction,kind,reason:fresh.reason,detail:fresh.detail}));
            assert.equal((await ctl.acceptPlan(fresh,{accepted:true,fingerprint:fresh.approvalFingerprint},operationId+'-reapply')).status,'transaction_committed');
            assert.deepEqual(state.plans[0].weeks,committed.plans[0].weeks);
        }
        const edited=state.plans[0],changed=edited.weeks[1],target=changed.sessions[0].exercises[0];
        assert.equal(target.sets,3);assert.equal(target.activeSeconds,row.activeSeconds);assert.equal(target.setupSeconds,row.setupSeconds);
        assert.deepEqual(target.prescription.reps,reps);assert.equal(target.prescription.rir,rir);assert.equal(target.prescription.restSeconds,120);
        assert.equal(target.prescription.progressionMethod,prior.progressionMethod);
        assert.equal(target.reviewedPrescription.progression,'engine');assert.equal(target.userOwned,true);
        assert.ok(changed.protectedSlotIds.includes(slot));
        assert.equal(changed.audit.days[0].seconds-week.audit.days[0].seconds,60);
        assert.equal(changed.audit.workingSets,week.audit.workingSets);
        assert.deepEqual(edited.weeks.filter(x=>x.id!==week.id),p.weeks.filter(x=>x.id!==week.id));
        assert.deepEqual(edited.customCatalogSnapshots,p.customCatalogSnapshots);
        assert.deepEqual(state.coachingReceipts,original.coachingReceipts);assert.deepEqual(state.finishedWorkouts,original.finishedWorkouts);
        const saved=await restoreSavedConstruction(edited,EXERCISES);
        assert.equal(saved.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const recon=await reviewPlanOperation(state,{operation,expectedWorkspaceRevision:state.revision,
                sourcePlanId:p.id,expectedPlanRevision:edited.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:[week.id],
                construction:saved.construction,recordConstructionRecipe:true});
            assert.equal(recon.status,'operation_unchanged',JSON.stringify({direction,operation,reason:recon.reason,detail:recon.detail}));
        }
        // Neither edit order may smuggle a new dose, longer active set,
        // method change, mutable catalog or completed-week change.
        const stable=structuredClone(state),prescription=request('edit_program_prescription'),rest=request('edit_program_rest');
        for(const delta of [{sets:4},{reps:[reps[0],reps[1]+1]}]){
            const refused=await ctl.reviewPlan({...prescription,prescriptionEdit:{...prescription.prescriptionEdit,...delta}});
            assert.equal(refused.reason,'PROGRAM_PRESCRIPTION_OUTSIDE_REVIEWED_POLICY',JSON.stringify({direction,delta,reason:refused.reason}));
        }
        assert.equal((await ctl.reviewPlan({...prescription,prescriptionEdit:{...prescription.prescriptionEdit,method:'linear'}})).reason,'PERSONAL_PROGRESSION_METHOD_TRANSITION_REVIEW_REQUIRED');
        assert.equal((await ctl.reviewPlan({...rest,restEdit:{...rest.restEdit,weekId:p.weeks[0].id}})).reason,'PROGRAM_REST_SLOT_PROTECTED');
        assert.equal((await ctl.reviewPlan({...rest,restEdit:{...rest.restEdit,restSeconds:181}})).reason,'PROGRAM_REST_OUTSIDE_REVIEWED_POLICY');
        assert.equal((await ctl.reviewPlan({...rest,catalog:[...EXERCISES,{...snapshot.entry,name:'Forged composed catalog'}]})).reason,'EXACT_PERSONAL_REST_SCOPE_REQUIRED');
        // Reset to the reference rest and re-review the longer rest, retaining
        // the exact owned row and all completed records. Preview is read only.
        const reset=await ctl.reviewPlan({...rest,restEdit:{...rest.restEdit,restSeconds:90}});
        assert.equal(reset.status,'operation_review',JSON.stringify({direction,reason:reset.reason,detail:reset.detail}));
        const resetRow=reset.proposal.plan.weeks[1].sessions[0].exercises[0],expectedReset=structuredClone(target);
        expectedReset.prescription.restSeconds=90;delete expectedReset.prescription.restAdjustment;
        assert.deepEqual(resetRow,expectedReset);
        assert.equal(reset.proposal.plan.weeks[1].audit.days[0].seconds,week.audit.days[0].seconds);
        assert.deepEqual(reset.proposal.plan.weeks[1].protectedSlotIds,changed.protectedSlotIds);
        assert.deepEqual(state,stable);
        composedRows.push(structuredClone(target));
        // Execute an independent reset branch from the actual reviewed proposal.
        const resetApplied=await applyPlanOperation(state,reset,{accepted:true,fingerprint:reset.approvalFingerprint});
        assert.equal(resetApplied.status,'operation_applied_for_persistence',JSON.stringify({direction,reason:resetApplied.reason,detail:resetApplied.detail}));
        const resetState=resetApplied.workspace,resetPlan=resetState.plans[0],resetSaved=await restoreSavedConstruction(resetPlan,EXERCISES);
        assert.equal(resetSaved.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const recon=await reviewPlanOperation(resetState,{operation,expectedWorkspaceRevision:resetState.revision,sourcePlanId:p.id,
                expectedPlanRevision:resetPlan.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:[week.id],construction:resetSaved.construction,recordConstructionRecipe:true});
            assert.equal(recon.status,'operation_unchanged',JSON.stringify({direction,operation,reason:recon.reason,detail:recon.detail}));
        }
        const resetRequest=issue(resetState,'2026-12-08','personal-reset-'+direction);delete resetRequest.equipment[0].calibrationLoad;
        const resetStart=startScheduledWorkout(resetState,resetRequest);
        assert.equal(resetStart.status,'training_ready',JSON.stringify({direction,reason:resetStart.reason,detail:resetStart.detail}));
        assert.equal(resetStart.reviews[0].referenceId,receipt.receiptId);
        const resetActive=resetStart.workspace.activeWorkout;
        assert.deepEqual(resetActive.issuance.exercises[0].customCatalog,snapshot);
        assert.equal(resetActive.issuance.exercises[0].progressionContext.method,prior.progressionMethod);
        assert.ok(resetActive.rows.every(r=>r.target.restSeconds===90&&r.target.rir===rir&&r.target.reps>=reps[0]&&r.target.reps<=reps[1]&&[20,25,30].includes(r.target.load)));
        let resetActual=resetStart.workspace,resetTimers=0;
        for(const [i,r] of resetActive.rows.entries()){
            const t=r.target,result=applyScheduledWorkoutEvent(resetActual,event(resetActual,'complete',{rowId:r.id,actual:{load:t.load,reps:t.reps,rir:t.rir,unit:t.unit}}));
            assert.equal(result.status,'training_ready');resetActual=result.workspace;
            if(i<2){assert.equal(resetActual.activeWorkout.timer.deadline-resetActual.activeWorkout.timer.startedAt,90000);resetTimers++;
                assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(resetActual.activeWorkout))).state,resetActual.activeWorkout);}
        }
        const resetDone=applyScheduledWorkoutEvent(resetActual,event(resetActual,'finish'));
        assert.equal(resetDone.status,'training_ready');assert.equal(resetDone.workspace.coachingReceipts.length,2);
        assert.deepEqual(resetDone.workspace.finishedWorkouts.slice(0,-1),original.finishedWorkouts);
        assert.deepEqual(resetDone.workspace.coachingReceipts.slice(0,-1),original.coachingReceipts);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(resetDone.workspace.finishedWorkouts.at(-1)))).state,resetDone.workspace.finishedWorkouts.at(-1));
        assert.deepEqual(state,stable);
        resetResults.push({direction,actual:true,sets:3,restSeconds:90,timers:resetTimers,priorReference:true,methodRetained:true,exactCatalog:true,optimize:true,refresh:true,coldReplay:true,immutable:true});
        const beforeIssue=structuredClone(state),q=issue(state,'2026-12-08','personal-'+direction);
        delete q.equipment[0].calibrationLoad;
        const started=startScheduledWorkout(state,q);
        assert.equal(started.status,'training_ready',JSON.stringify({direction,reason:started.reason,detail:started.detail}));
        assert.equal(started.reviews[0].referenceId,receipt.receiptId);
        const active=started.workspace.activeWorkout;
        assert.deepEqual(active.issuance.exercises[0].customCatalog,snapshot);
        assert.equal(active.issuance.exercises[0].progressionContext.method,prior.progressionMethod);
        assert.ok(active.rows.every(r=>r.target.restSeconds===120&&r.target.rir===rir&&r.target.reps>=reps[0]&&r.target.reps<=reps[1]&&[20,25,30].includes(r.target.load)));
        let actual=started.workspace,timers=0;
        for(const [i,r] of active.rows.entries()){
            const t=r.target,logged=applyScheduledWorkoutEvent(actual,event(actual,'complete',{rowId:r.id,actual:{load:t.load,reps:t.reps,rir:t.rir,unit:t.unit}}));
            assert.equal(logged.status,'training_ready');actual=logged.workspace;
            if(i<2){assert.equal(actual.activeWorkout.timer.deadline-actual.activeWorkout.timer.startedAt,120000);timers++;
                assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(actual.activeWorkout))).state,actual.activeWorkout);}
        }
        const finished=applyScheduledWorkoutEvent(actual,event(actual,'finish'));assert.equal(finished.status,'training_ready');
        assert.equal(finished.workspace.finishedWorkouts.length,2);assert.equal(finished.workspace.coachingReceipts.length,2);
        assert.deepEqual(finished.workspace.finishedWorkouts.slice(0,-1),original.finishedWorkouts);
        assert.deepEqual(finished.workspace.coachingReceipts.slice(0,-1),original.coachingReceipts);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(finished.workspace.finishedWorkouts.at(-1)))).state,finished.workspace.finishedWorkouts.at(-1));
        assert.deepEqual(state,beforeIssue);
        composedResults.push({direction,sets:3,addedSeconds:60,timers,priorReference:true,exactCatalog:true,methodRetained:true,undo:true,reapply:true,optimize:true,refresh:true,coldReplay:true,immutable:true});
    }
    assert.deepEqual(w,restBefore);
    assert.deepEqual(composedRows[0],composedRows[1]);
    console.log('M3E_PERSONAL_REST_PRESCRIPTION_GUARDS',JSON.stringify({directions:2,byteEquivalent:true,doseRefused:true,longerActiveRefused:true,methodRefused:true,completedRefused:true,restLimitRefused:true,forgedCatalogRefused:true,resetReview:true,lockRetained:true,immutable:true}));
    console.log('M3E_PERSONAL_REST_PRESCRIPTION_COMPOSITION',JSON.stringify(composedResults));
    console.log('M3E_PERSONAL_REST_RESET_EXECUTION',JSON.stringify(resetResults));
    // A separate exact finite personal prescription review must retain
    // registered stock and history-based progression. The previous rest
    // branch and all original records remain independent.
    {
        const baseline=structuredClone(w),p=w.plans[0],week=p.weeks[1],day=week.sessions[0],row=day.exercises[0],prior=row.prescription;
        const reps=[Math.min(prior.reps[0]+1,prior.reps[1]),prior.reps[1]],rir=prior.rir<5?prior.rir+1:4;
        const request={operation:'edit_program_prescription',expectedWorkspaceRevision:w.revision,
            sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
            catalog:[...EXERCISES,snapshot.entry],prescriptionEdit:{weekId:week.id,dayId:day.dayId,slotId:slot,
                sets:row.sets,reps,rir,method:prior.progressionMethod}};
        const review=await reviewPlanOperation(w,request);
        assert.equal(review.status,'operation_review',JSON.stringify({status:review.status,reason:review.reason,detail:review.detail}));
        assert.equal(review.proposal.transition.exactReconstruction,true);
        assert.deepEqual(review.proposal.diff[0].to,{sets:3,reps,rir,method:prior.progressionMethod});
        assert.equal(review.proposal.diff[0].previousSets,3);
        assert.equal(review.proposal.diff[0].proposedSets,3);
        assert.equal(review.proposal.diff[0].beforeSeconds,review.proposal.diff[0].afterSeconds);
        assert.deepEqual(review.proposal.plan.weeks.filter(x=>x.id!==week.id),p.weeks.filter(x=>x.id!==week.id));
        assert.equal((await reviewPlanOperation(w,{...request,catalog:[...EXERCISES,{...snapshot.entry,name:'Forged'}]})).reason,'EXACT_PERSONAL_PRESCRIPTION_SCOPE_REQUIRED');
        assert.equal((await reviewPlanOperation(w,{...request,catalog:EXERCISES})).reason,'EXACT_PERSONAL_PRESCRIPTION_SCOPE_REQUIRED');
        assert.equal((await reviewPlanOperation(w,{...request,prescriptionEdit:{...request.prescriptionEdit,weekId:p.weeks[0].id}})).reason,'UNISSUED_PROGRAM_PRESCRIPTION_REQUIRED');
        assert.equal((await reviewPlanOperation(w,{...request,prescriptionEdit:{...request.prescriptionEdit,method:'linear'}})).reason,'PERSONAL_PROGRESSION_METHOD_TRANSITION_REVIEW_REQUIRED');
        const forged=structuredClone(review);forged.proposal.plan.weeks[1].sessions[0].exercises[0].prescription.rir=0;
        if(rir===0)throw Error('distinct forged effort required');
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'PROGRAM_PRESCRIPTION_REVIEW_CHANGED');
        assert.deepEqual(w,baseline);
        let changed=structuredClone(w);
        const ctl=createBrowserTrainingController({async read(){return structuredClone(changed);},async compareAndSwap(expected,next){
            if(expected.revision!==changed.revision||expected.fingerprint!==await fingerprint(changed)||next.revision!==changed.revision+1)return false;
            changed=structuredClone(next);return true;
        }});
        const proposal=await ctl.reviewPlan(request);
        assert.equal((await ctl.acceptPlan(proposal,{accepted:true,fingerprint:proposal.approvalFingerprint},'personal-prescription-edit')).status,'transaction_committed');
        const edited=structuredClone(changed),saved=await restoreSavedConstruction(edited.plans[0],EXERCISES);
        assert.equal(saved.status,'saved_construction_ready',JSON.stringify(saved));
        const editedRow=edited.plans[0].weeks[1].sessions[0].exercises[0];
        assert.equal(editedRow.userOwned,true);assert.equal(editedRow.reviewedPrescription.progression,'engine');
        assert.deepEqual(editedRow.prescription.reps,reps);assert.equal(editedRow.prescription.rir,rir);
        for(const operation of ['optimize','refresh']){
            const result=await reviewPlanOperation(edited,{operation,expectedWorkspaceRevision:edited.revision,sourcePlanId:p.id,
                expectedPlanRevision:edited.plans[0].revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:edited.plans[0].weeks.slice(1).map(x=>x.id),
                construction:saved.construction,recordConstructionRecipe:true});
            assert.equal(result.status,'operation_unchanged',JSON.stringify({operation,status:result.status,reason:result.reason,detail:result.detail,retentionAttempt:result.retentionAttempt}));
        }
        const undone=await ctl.undoPlan({operationId:'personal-prescription-edit',undoId:'personal-prescription-undo',expectedWorkspaceRevision:changed.revision,accepted:true});
        assert.equal(undone.status,'transaction_undone',JSON.stringify(undone));
        assert.deepEqual(changed.plans[0].weeks,p.weeks);
        const nextRequest={...request,expectedWorkspaceRevision:changed.revision,expectedPlanRevision:changed.plans[0].revision};
        const reapplied=await ctl.reviewPlan(nextRequest);
        assert.equal((await ctl.acceptPlan(reapplied,{accepted:true,fingerprint:reapplied.approvalFingerprint},'personal-prescription-reapply')).status,'transaction_committed');
        assert.deepEqual(changed.plans[0].weeks,edited.plans[0].weeks);
        const started=startScheduledWorkout(changed,issue(changed,'2026-12-08','personal-prescription-actual'));
        assert.equal(started.status,'training_ready',JSON.stringify({status:started.status,reason:started.reason,detail:started.detail}));
        assert.equal(started.reviews[0].referenceId,receipt.receiptId);
        assert.deepEqual(started.workspace.activeWorkout.issuance.exercises[0].customCatalog,snapshot);
        const active=started.workspace.activeWorkout;
        assert.deepEqual(active.issuance.exercises[0].progressionContext.reps,reps);
        assert.equal(active.issuance.exercises[0].progressionContext.rir,rir);
        assert.equal(active.issuance.exercises[0].progressionContext.method,prior.progressionMethod);
        assert.equal(active.rows.length,3);
        assert.ok(active.rows.every(r=>[20,25,30].includes(r.target.load)&&r.target.rir===rir&&r.target.reps>=reps[0]&&r.target.reps<=reps[1]));
        let actual=started.workspace;
        for(const row of active.rows){
            const t=row.target,result=applyScheduledWorkoutEvent(actual,event(actual,'complete',{rowId:row.id,actual:{load:t.load,reps:t.reps,rir:t.rir,unit:t.unit}}));
            assert.equal(result.status,'training_ready',JSON.stringify(result));actual=result.workspace;
        }
        const finished=applyScheduledWorkoutEvent(actual,event(actual,'finish'));
        assert.equal(finished.status,'training_ready',JSON.stringify(finished));actual=finished.workspace;
        assert.deepEqual(actual.finishedWorkouts.slice(0,-1),w.finishedWorkouts);
        assert.deepEqual(actual.coachingReceipts.slice(0,-1),w.coachingReceipts);
        assert.deepEqual(restoreWorkout(actual.finishedWorkouts.at(-1)).state,actual.finishedWorkouts.at(-1));
        assert.deepEqual(w,baseline);
        console.log('M3E_PERSONAL_PROGRAM_PRESCRIPTION',JSON.stringify({review:true,exactCatalog:true,forgedRefused:true,completedRefused:true,
            methodTransitionRefused:true,sets:3,unchangedTiming:true,unchangedOtherWeeks:true,recipe:true,optimize:true,refresh:true,
            undo:true,reapply:true,actual:true,progressionReference:true,coldReplay:true,immutable:true}));
    }
    // Method-only personal choice: real predecessor on registered stock.
    // No automatic increase on the method boundary, no dose change and
    // no calibration borrowing across physical identities.
    for(const reverse of [false,true]){
        let base=structuredClone(w);
        if(reverse){
            // Separate original Dynamic recipe, not a fabricated receipt
            // or mutation of the completed Double fixture.
            const dynamicRequest=structuredClone(req);dynamicRequest.newPlanId='custom-dynamic-original';
            const visit=dynamicRequest.construction.input.phases[0].visits[0];
            visit.progressionSelection={status:'method_selected',method:'dynamic',source:'manual',reason:'EXPLICIT_METHOD_RETAINED'};
            visit.loadingMode='external_load';
            const creation=await reviewPlanOperation(before,dynamicRequest);
            assert.equal(creation.status,'operation_review',JSON.stringify({reason:creation.reason,detail:creation.detail}));
            base=(await applyPlanOperation(before,creation,{accepted:true,fingerprint:creation.approvalFingerprint})).workspace;
            const started=startScheduledWorkout(base,issue(base,'2026-12-01','original-dynamic'));
            assert.equal(started.status,'training_ready',JSON.stringify({reason:started.reason,detail:started.detail}));
            assert.equal(started.workspace.activeWorkout.issuance.exercises[0].progressionContext.method,'dynamic');
            base=started.workspace;
            for(const [i,row] of base.activeWorkout.rows.entries()){
                const t=row.target,result=applyScheduledWorkoutEvent(base,event(base,'complete',{rowId:row.id,
                    actual:{load:[25,20,25][i],reps:t.reps,rir:t.rir,unit:t.unit}}));
                assert.equal(result.status,'training_ready');base=result.workspace;
            }
            const done=applyScheduledWorkoutEvent(base,event(base,'finish'));assert.equal(done.status,'training_ready');base=done.workspace;
            assert.deepEqual(base.coachingReceipts[0].sets.map(s=>s.load),[25,20,25]);
        }
        const baseline=structuredClone(base),reference=base.coachingReceipts[0],p=base.plans[0],week=p.weeks[1],row=week.sessions[0].exercises[0],prior=row.prescription;
        const method=prior.progressionMethod==='double'?'dynamic':'double';
        const request={operation:'edit_program_prescription',expectedWorkspaceRevision:base.revision,sourcePlanId:p.id,
            expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:[...EXERCISES,snapshot.entry],
            prescriptionEdit:{weekId:week.id,dayId:'upper',slotId:slot,sets:row.sets,reps:prior.reps,rir:prior.rir,method}};
        let state=structuredClone(base);
        const ctl=createBrowserTrainingController({async read(){return structuredClone(state);},async compareAndSwap(expected,next){
            if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state)||next.revision!==state.revision+1)return false;
            state=structuredClone(next);return true;
        }});
        const review=await ctl.reviewPlan(request);
        assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}));
        const edited=review.proposal.plan.weeks[1],nextRow=edited.sessions[0].exercises[0];
        assert.equal(nextRow.prescription.progressionMethod,method);
        assert.equal(nextRow.reviewedPrescription.method,method);
        assert.equal(nextRow.prescription.progressionSelection.reason,'EXPLICIT_METHOD_RETAINED');
        assert.deepEqual(nextRow.prescription.reps,prior.reps);assert.equal(nextRow.prescription.rir,prior.rir);
        assert.equal(nextRow.sets,row.sets);assert.equal(nextRow.activeSeconds,row.activeSeconds);assert.deepEqual(edited.audit,week.audit);
        assert.deepEqual(review.proposal.plan.weeks.filter(x=>x.id!==week.id),p.weeks.filter(x=>x.id!==week.id));
        assert.equal((await ctl.reviewPlan({...request,prescriptionEdit:{...request.prescriptionEdit,sets:4}})).reason,'PERSONAL_PROGRESSION_METHOD_TRANSITION_REVIEW_REQUIRED');
        assert.deepEqual(state,baseline);
        const forged=structuredClone(review);forged.proposal.plan.weeks[1].sessions[0].exercises[0].prescription.rir=5;
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(state,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'PROGRAM_PRESCRIPTION_REVIEW_CHANGED');
        assert.equal((await ctl.acceptPlan(review,{accepted:true,fingerprint:review.approvalFingerprint},'personal-method')).status,'transaction_committed');
        const committed=structuredClone(state);
        assert.equal((await ctl.undoPlan({operationId:'personal-method',undoId:'personal-method-undo',expectedWorkspaceRevision:state.revision,accepted:true})).status,'transaction_undone');
        assert.deepEqual(state.plans[0].weeks,p.weeks);
        const fresh=await ctl.reviewPlan({...request,expectedWorkspaceRevision:state.revision,expectedPlanRevision:state.plans[0].revision});
        assert.equal(fresh.status,'operation_review');
        assert.equal((await ctl.acceptPlan(fresh,{accepted:true,fingerprint:fresh.approvalFingerprint},'personal-method-reapply')).status,'transaction_committed');
        assert.deepEqual(state.plans[0].weeks,committed.plans[0].weeks);
        const saved=await restoreSavedConstruction(state.plans[0],EXERCISES);assert.equal(saved.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const recon=await reviewPlanOperation(state,{operation,expectedWorkspaceRevision:state.revision,sourcePlanId:p.id,
                expectedPlanRevision:state.plans[0].revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:[week.id],
                construction:saved.construction,recordConstructionRecipe:true});
            assert.equal(recon.status,'operation_unchanged',JSON.stringify({operation,reason:recon.reason,detail:recon.detail}));
        }
        const start=issue(state,'2026-12-08','personal-method-switch');delete start.equipment[0].calibrationLoad;
        const changed=startScheduledWorkout(state,start);
        assert.equal(changed.status,'training_ready',JSON.stringify({reason:changed.reason,detail:changed.detail}));
        assert.equal(changed.reviews[0].referenceId,reference.receiptId);
        assert.equal(changed.reviews[0].reason,'CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD');
        const active=changed.workspace.activeWorkout;
        assert.deepEqual(active.issuance.exercises[0].customCatalog,snapshot);
        assert.equal(active.issuance.exercises[0].progressionContext.method,method);
        assert.ok(active.rows.every(r=>r.target.load===(reverse?20:25)&&r.target.reps===prior.reps[0]&&r.target.rir===prior.rir));
        const other=issue(state,'2026-12-08','personal-method-other','B');delete other.equipment[0].calibrationLoad;
        assert.notEqual(startScheduledWorkout(state,other).status,'training_ready');
        let actual=changed.workspace;
        for(const r of active.rows){const t=r.target,result=applyScheduledWorkoutEvent(actual,event(actual,'complete',{rowId:r.id,actual:{load:t.load,reps:t.reps,rir:t.rir,unit:t.unit}}));
            assert.equal(result.status,'training_ready');actual=result.workspace;}
        const finished=applyScheduledWorkoutEvent(actual,event(actual,'finish'));assert.equal(finished.status,'training_ready');
        assert.equal(finished.workspace.coachingReceipts.length,2);
        assert.deepEqual(finished.workspace.coachingReceipts.slice(0,-1),base.coachingReceipts);
        assert.deepEqual(finished.workspace.finishedWorkouts.slice(0,-1),base.finishedWorkouts);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(finished.workspace.finishedWorkouts.at(-1)))).state,finished.workspace.finishedWorkouts.at(-1));
        assert.deepEqual(base,baseline);
        console.log(reverse?'M3E_PERSONAL_METHOD_TRANSITION_REVERSE':'M3E_PERSONAL_METHOD_TRANSITION',JSON.stringify({from:prior.progressionMethod,to:method,workouts:2,sets:6,receipts:2,
            exactDose:true,exactCatalog:true,forgedRefused:true,combinedDoseRefused:true,otherStockRefused:true,priorReference:true,
            conservativeHold:true,optimize:true,refresh:true,undo:true,reapply:true,coldReplay:true,immutable:true}));
        if(reverse)continue;
        // The next unmodified week returns to its original double method.
        // This is an explicitly reviewed scheduled start, not a second
        // settings override. The dynamic receipt is now the exact source.
        const afterDynamic=finished.workspace,previous=afterDynamic.coachingReceipts.at(-1),returnRequest=issue(afterDynamic,'2026-12-15','personal-method-return');
        delete returnRequest.equipment[0].calibrationLoad;
        const returned=startScheduledWorkout(afterDynamic,returnRequest);
        assert.equal(returned.status,'training_ready',JSON.stringify({reason:returned.reason,detail:returned.detail}));
        assert.equal(returned.reviews[0].referenceId,previous.receiptId);
        assert.equal(returned.reviews[0].reason,'CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD');
        const returnedActive=returned.workspace.activeWorkout;
        assert.equal(returnedActive.issuance.exercises[0].progressionContext.method,prior.progressionMethod);
        assert.deepEqual(returnedActive.issuance.exercises[0].customCatalog,snapshot);
        // Week three has its own canonical effort curve. Compare the
        // issued rows to that week, not to week two's edited effort.
        const canonical=p.weeks[2].sessions[0].exercises[0].prescription;
        assert.equal(canonical.progressionMethod,prior.progressionMethod);
        assert.notEqual(canonical.rir,prior.rir,'fixture crosses a canonical effort step');
        assert.deepEqual(returnedActive.issuance.exercises[0].progressionContext.reps,canonical.reps);
        assert.equal(returnedActive.issuance.exercises[0].progressionContext.rir,canonical.rir);
        assert.ok(returnedActive.rows.every(r=>r.target.load===25&&r.target.reps===canonical.reps[0]&&r.target.rir===canonical.rir),
            JSON.stringify({targets:returnedActive.rows.map(r=>r.target),canonical,previous:prior}));
        let returning=returned.workspace;
        for(const r of returnedActive.rows){const t=r.target,result=applyScheduledWorkoutEvent(returning,event(returning,'complete',{rowId:r.id,actual:{load:t.load,reps:t.reps,rir:t.rir,unit:t.unit}}));
            assert.equal(result.status,'training_ready');returning=result.workspace;}
        const final=applyScheduledWorkoutEvent(returning,event(returning,'finish'));assert.equal(final.status,'training_ready');
        assert.equal(final.workspace.finishedWorkouts.length,3);assert.equal(final.workspace.coachingReceipts.length,3);
        assert.deepEqual(final.workspace.finishedWorkouts.slice(0,-1),afterDynamic.finishedWorkouts);
        assert.deepEqual(final.workspace.coachingReceipts.slice(0,-1),afterDynamic.coachingReceipts);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(final.workspace.finishedWorkouts.at(-1)))).state,final.workspace.finishedWorkouts.at(-1));
        assert.deepEqual(w,baseline);
        console.log('M3E_PERSONAL_METHOD_RETURN',JSON.stringify({from:method,to:prior.progressionMethod,workouts:3,sets:9,receipts:3,
            exactCatalog:true,exactDose:true,priorReference:true,conservativeHold:true,canonicalWeek:true,coldReplay:true,immutable:true}));
    }
    // Continuous personal customization is week-local, not a new
    // permission to change the productive/renewal prescription.
    {
        const {continuousPreset}=await import('./continuous-policy.mjs');
        const continuousRequest={...structuredClone(req),operation:'create_continuous',newPlanId:'custom-continuous-rest',
            configuration:continuousPreset('guided').configuration};
        const creation=await reviewPlanOperation(before,continuousRequest);
        assert.equal(creation.status,'operation_review',JSON.stringify({reason:creation.reason,detail:creation.detail}));
        let state=(await applyPlanOperation(before,creation,{accepted:true,fingerprint:creation.approvalFingerprint})).workspace;
        const finishThree=(start,load)=>{
            assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}));
            let actual=start.workspace,timers=[];
            for(const [i,r] of actual.activeWorkout.rows.entries()){
                const t=r.target,result=applyScheduledWorkoutEvent(actual,event(actual,'complete',{rowId:r.id,actual:{load:load??t.load,reps:t.reps,rir:t.rir,unit:t.unit}}));
                assert.equal(result.status,'training_ready');actual=result.workspace;
                if(i<2){timers.push(actual.activeWorkout.timer.deadline-actual.activeWorkout.timer.startedAt);
                    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(actual.activeWorkout))).state,actual.activeWorkout);}
            }
            const done=applyScheduledWorkoutEvent(actual,event(actual,'finish'));assert.equal(done.status,'training_ready');
            return {workspace:done.workspace,timers};
        };
        state=finishThree(startScheduledWorkout(state,issue(state,'2026-12-01','continuous-rest-first')),25).workspace;
        const original=structuredClone(state),p=state.plans[0],week=p.weeks[1],row=week.sessions[0].exercises[0];
        assert.ok(week.protectedSlotIds.includes(slot)&&week.exerciseSwapSelections.some(x=>x.slotId===slot&&x.exerciseId===id));
        const ctl=createBrowserTrainingController({async read(){return structuredClone(state);},async compareAndSwap(expected,next){
            if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state)||next.revision!==state.revision+1)return false;
            state=structuredClone(next);return true;
        }});
        const request=()=>({operation:'edit_program_rest',expectedWorkspaceRevision:state.revision,sourcePlanId:p.id,
            expectedPlanRevision:state.plans[0].revision,targetPolicyVersion:p.policyVersion,catalog:[...EXERCISES,snapshot.entry],
            restEdit:{weekId:week.id,dayId:'upper',slotId:slot,restSeconds:120}});
        const review=await ctl.reviewPlan(request());
        assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}));
        const next=review.proposal.plan,nextWeek=next.weeks[1],nextRow=nextWeek.sessions[0].exercises[0];
        const stripped=structuredClone(nextRow);stripped.prescription.restSeconds=90;delete stripped.prescription.restAdjustment;
        assert.deepEqual(stripped,row);
        assert.equal(nextWeek.audit.days[0].seconds-week.audit.days[0].seconds,60);
        assert.deepEqual(nextWeek.protectedSlotIds,week.protectedSlotIds);
        assert.deepEqual(nextWeek.exerciseSwapSelections,week.exerciseSwapSelections);
        assert.deepEqual(next.weeks.filter(w=>w.id!==week.id),p.weeks.filter(w=>w.id!==week.id));
        assert.deepEqual(next.continuous,p.continuous);
        const boundary=request();boundary.restEdit.weekId=p.weeks.at(-1).id;
        assert.equal((await ctl.reviewPlan(boundary)).reason,'EXACT_PERSONAL_REST_SCOPE_REQUIRED');
        const completed=request();completed.restEdit.weekId=p.weeks[0].id;
        assert.equal((await ctl.reviewPlan(completed)).reason,'PROGRAM_REST_SLOT_PROTECTED');
        const forged=structuredClone(review);forged.proposal.plan.weeks[1].sessions[0].exercises[0].prescription.restSeconds=150;
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(state,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'PROGRAM_REST_REVIEW_CHANGED');
        assert.deepEqual(state,original);
        assert.equal((await ctl.acceptPlan(review,{accepted:true,fingerprint:review.approvalFingerprint},'continuous-rest')).status,'transaction_committed');
        const committed=structuredClone(state);
        assert.equal((await ctl.undoPlan({operationId:'continuous-rest',undoId:'continuous-rest-undo',expectedWorkspaceRevision:state.revision,accepted:true})).status,'transaction_undone');
        assert.deepEqual(state.plans[0].weeks,p.weeks);
        const fresh=await ctl.reviewPlan(request());assert.equal(fresh.status,'operation_review');
        assert.equal((await ctl.acceptPlan(fresh,{accepted:true,fingerprint:fresh.approvalFingerprint},'continuous-rest-reapply')).status,'transaction_committed');
        assert.deepEqual(state.plans[0].weeks,committed.plans[0].weeks);
        const exactReconstruction=async(scope)=>{
            const saved=await restoreSavedConstruction(state.plans[0],EXERCISES);assert.equal(saved.status,'saved_construction_ready');
            for(const operation of ['optimize','refresh']){
                const recon=await reviewPlanOperation(state,{operation,expectedWorkspaceRevision:state.revision,sourcePlanId:p.id,
                    expectedPlanRevision:state.plans[0].revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:[scope],
                    construction:saved.construction,recordConstructionRecipe:true});
                assert.equal(recon.status,'operation_unchanged',JSON.stringify({operation,reason:recon.reason,detail:recon.detail}));
            }
        };
        await exactReconstruction(week.id);
        const secondRequest=issue(state,'2026-12-08','continuous-rest-second');delete secondRequest.equipment[0].calibrationLoad;
        const second=startScheduledWorkout(state,secondRequest);assert.equal(second.status,'training_ready',JSON.stringify({reason:second.reason,detail:second.detail}));
        assert.equal(second.reviews[0].referenceId,original.coachingReceipts[0].receiptId);
        assert.deepEqual(second.workspace.activeWorkout.issuance.exercises[0].customCatalog,snapshot);
        assert.ok(second.workspace.activeWorkout.rows.every(r=>r.target.restSeconds===120&&[20,25,30].includes(r.target.load)));
        const secondDone=finishThree(second);assert.deepEqual(secondDone.timers,[120000,120000]);state=secondDone.workspace;
        await exactReconstruction(p.weeks[2].id);
        const thirdRequest=issue(state,'2026-12-15','continuous-rest-third');delete thirdRequest.equipment[0].calibrationLoad;
        const third=startScheduledWorkout(state,thirdRequest);assert.equal(third.status,'training_ready',JSON.stringify({reason:third.reason,detail:third.detail}));
        assert.equal(third.reviews[0].referenceId,state.coachingReceipts.at(-1).receiptId);
        assert.ok(third.workspace.activeWorkout.rows.every(r=>r.target.restSeconds===90));
        const thirdDone=finishThree(third);assert.deepEqual(thirdDone.timers,[90000,90000]);state=thirdDone.workspace;
        assert.equal(state.finishedWorkouts.length,3);assert.equal(state.coachingReceipts.length,3);
        assert.deepEqual(state.finishedWorkouts.slice(0,1),original.finishedWorkouts);
        assert.deepEqual(state.coachingReceipts.slice(0,1),original.coachingReceipts);
        assert.deepEqual(state.plans[0].continuous,p.continuous);
        assert.deepEqual(state.plans[0].weeks.at(-1),p.weeks.at(-1));
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(state.finishedWorkouts.at(-1)))).state,state.finishedWorkouts.at(-1));
        console.log('M3E_CONTINUOUS_PERSONAL_INTERIOR_REST',JSON.stringify({workouts:3,sets:9,receipts:3,addedSeconds:60,exactTimers:4,
            nextWeekRest:90,exactCatalog:true,identityLock:true,renewalUnchanged:true,permissionsUnchanged:true,completedRefused:true,
            boundaryRefused:true,forgedRefused:true,undo:true,reapply:true,optimize:true,refresh:true,priorReferences:2,coldReplay:true,immutable:true}));
        // A separate actual original continuous plan: method-only
        // interior customization with its identity lock and renewal intact.
        const methodCreation=await reviewPlanOperation(before,{...structuredClone(continuousRequest),newPlanId:'custom-continuous-method'});
        assert.equal(methodCreation.status,'operation_review',JSON.stringify({reason:methodCreation.reason,detail:methodCreation.detail}));
        let methodState=(await applyPlanOperation(before,methodCreation,{accepted:true,fingerprint:methodCreation.approvalFingerprint})).workspace;
        methodState=finishThree(startScheduledWorkout(methodState,issue(methodState,'2026-12-01','continuous-method-first')),25).workspace;
        const methodBase=structuredClone(methodState),methodPlan=methodState.plans[0],methodWeek=methodPlan.weeks[1],
            methodRow=methodWeek.sessions[0].exercises[0],prior=methodRow.prescription;
        assert.equal(prior.progressionMethod,'double');
        const methodController=createBrowserTrainingController({async read(){return structuredClone(methodState);},async compareAndSwap(expected,next){
            if(expected.revision!==methodState.revision||expected.fingerprint!==await fingerprint(methodState)||next.revision!==methodState.revision+1)return false;
            methodState=structuredClone(next);return true;
        }});
        const methodRequest=()=>({operation:'edit_program_prescription',expectedWorkspaceRevision:methodState.revision,
            sourcePlanId:methodPlan.id,expectedPlanRevision:methodState.plans[0].revision,targetPolicyVersion:methodPlan.policyVersion,
            catalog:[...EXERCISES,snapshot.entry],prescriptionEdit:{weekId:methodWeek.id,dayId:'upper',slotId:slot,
                sets:methodRow.sets,reps:prior.reps,rir:prior.rir,method:'dynamic'}});
        const methodReview=await methodController.reviewPlan(methodRequest());
        assert.equal(methodReview.status,'operation_review',JSON.stringify({reason:methodReview.reason,detail:methodReview.detail}));
        const proposed=methodReview.proposal.plan,proposedWeek=proposed.weeks[1],proposedRow=proposedWeek.sessions[0].exercises[0];
        assert.equal(proposedRow.prescription.progressionMethod,'dynamic');
        assert.equal(proposedRow.reviewedPrescription.method,'dynamic');
        assert.equal(proposedRow.sets,methodRow.sets);assert.equal(proposedRow.activeSeconds,methodRow.activeSeconds);
        assert.equal(proposedRow.setupSeconds,methodRow.setupSeconds);assert.deepEqual(proposedRow.prescription.reps,prior.reps);
        assert.equal(proposedRow.prescription.rir,prior.rir);assert.equal(proposedRow.prescription.restSeconds,prior.restSeconds);
        assert.deepEqual(proposedWeek.audit,methodWeek.audit);assert.deepEqual(proposedWeek.protectedSlotIds,methodWeek.protectedSlotIds);
        assert.deepEqual(proposedWeek.exerciseSwapSelections,methodWeek.exerciseSwapSelections);
        assert.deepEqual(proposed.weeks.filter(w=>w.id!==methodWeek.id),methodPlan.weeks.filter(w=>w.id!==methodWeek.id));
        assert.deepEqual(proposed.continuous,methodPlan.continuous);
        const boundaryMethod=methodRequest();boundaryMethod.prescriptionEdit.weekId=methodPlan.weeks.at(-1).id;
        assert.equal((await methodController.reviewPlan(boundaryMethod)).reason,'EXACT_PERSONAL_PRESCRIPTION_SCOPE_REQUIRED');
        const completedMethod=methodRequest();completedMethod.prescriptionEdit.weekId=methodPlan.weeks[0].id;
        assert.equal((await methodController.reviewPlan(completedMethod)).reason,'UNISSUED_PROGRAM_PRESCRIPTION_REQUIRED');
        const doseOnly=methodRequest();doseOnly.prescriptionEdit.method='double';doseOnly.prescriptionEdit.rir=prior.rir+1;
        assert.equal((await methodController.reviewPlan(doseOnly)).reason,'EXACT_CONTINUOUS_PERSONAL_METHOD_ONLY_REQUIRED');
        const combinedDose=methodRequest();combinedDose.prescriptionEdit.sets=4;
        assert.equal((await methodController.reviewPlan(combinedDose)).reason,'PERSONAL_PROGRESSION_METHOD_TRANSITION_REVIEW_REQUIRED');
        const forgedMethod=structuredClone(methodReview);forgedMethod.proposal.plan.weeks[1].sessions[0].exercises[0].prescription.rir=5;
        forgedMethod.approvalFingerprint=await fingerprint(forgedMethod.proposal);
        assert.equal((await applyPlanOperation(methodState,forgedMethod,{accepted:true,fingerprint:forgedMethod.approvalFingerprint})).reason,'PROGRAM_PRESCRIPTION_REVIEW_CHANGED');
        assert.deepEqual(methodState,methodBase);
        assert.equal((await methodController.acceptPlan(methodReview,{accepted:true,fingerprint:methodReview.approvalFingerprint},'continuous-method')).status,'transaction_committed');
        const methodCommitted=structuredClone(methodState);
        assert.equal((await methodController.undoPlan({operationId:'continuous-method',undoId:'continuous-method-undo',expectedWorkspaceRevision:methodState.revision,accepted:true})).status,'transaction_undone');
        assert.deepEqual(methodState.plans[0].weeks,methodPlan.weeks);
        const methodFresh=await methodController.reviewPlan(methodRequest());assert.equal(methodFresh.status,'operation_review');
        assert.equal((await methodController.acceptPlan(methodFresh,{accepted:true,fingerprint:methodFresh.approvalFingerprint},'continuous-method-reapply')).status,'transaction_committed');
        assert.deepEqual(methodState.plans[0].weeks,methodCommitted.plans[0].weeks);
        const reconstructMethod=async(scope)=>{
            const p=methodState.plans[0],saved=await restoreSavedConstruction(p,EXERCISES);
            assert.equal(saved.status,'saved_construction_ready');
            for(const operation of ['optimize','refresh']){
                const recon=await reviewPlanOperation(methodState,{operation,expectedWorkspaceRevision:methodState.revision,
                    sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:[scope],
                    construction:saved.construction,recordConstructionRecipe:true});
                assert.equal(recon.status,'operation_unchanged',JSON.stringify({operation,reason:recon.reason,detail:recon.detail}));
            }
        };
        await reconstructMethod(methodWeek.id);
        for(const [i,date,method] of [[1,'2026-12-08','dynamic'],[2,'2026-12-15','double']]){
            if(i===2)await reconstructMethod(methodPlan.weeks[2].id);
            const nextRequest=issue(methodState,date,'continuous-method-'+i);delete nextRequest.equipment[0].calibrationLoad;
            const predecessor=structuredClone(methodState),started=startScheduledWorkout(methodState,nextRequest);
            assert.equal(started.status,'training_ready',JSON.stringify({reason:started.reason,detail:started.detail}));
            assert.equal(started.reviews[0].referenceId,predecessor.coachingReceipts.at(-1).receiptId);
            assert.equal(started.reviews[0].reason,'CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD');
            assert.equal(started.workspace.activeWorkout.issuance.exercises[0].progressionContext.method,method);
            assert.deepEqual(started.workspace.activeWorkout.issuance.exercises[0].customCatalog,snapshot);
            const canonical=predecessor.plans[0].weeks[i].sessions[0].exercises[0].prescription;
            assert.equal(canonical.progressionMethod,method);
            assert.ok(started.workspace.activeWorkout.rows.every(r=>r.target.load===25&&r.target.restSeconds===90&&
                r.target.reps===canonical.reps[0]&&r.target.rir===canonical.rir),
                JSON.stringify({targets:started.workspace.activeWorkout.rows.map(r=>r.target),canonical}));
            const done=finishThree(started);assert.deepEqual(done.timers,[90000,90000]);methodState=done.workspace;
            assert.deepEqual(methodState.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts);
            assert.deepEqual(methodState.coachingReceipts.slice(0,-1),predecessor.coachingReceipts);
        }
        assert.equal(methodState.finishedWorkouts.length,3);assert.equal(methodState.coachingReceipts.length,3);
        assert.deepEqual(methodState.plans[0].continuous,methodPlan.continuous);
        assert.deepEqual(methodState.plans[0].weeks.at(-1),methodPlan.weeks.at(-1));
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(methodState.finishedWorkouts.at(-1)))).state,methodState.finishedWorkouts.at(-1));
        console.log('M3E_CONTINUOUS_PERSONAL_INTERIOR_METHOD',JSON.stringify({workouts:3,sets:9,receipts:3,from:'double',to:'dynamic',returned:'double',
            heldLoad:25,exactTimers:4,priorReferences:2,identityLock:true,exactCatalog:true,exactDose:true,renewalUnchanged:true,
            permissionsUnchanged:true,completedRefused:true,boundaryRefused:true,doseRefused:true,forgedRefused:true,undo:true,
            reapply:true,optimize:true,refresh:true,coldReplay:true,immutable:true}));
        // Independently author the same exact method/rest combination in
        // either order from the actual completed first workout.
        let composedReference;
        for(const restFirst of [true,false]){
            let branch=structuredClone(methodBase);
            const request=(operation,choice)=>({operation,expectedWorkspaceRevision:branch.revision,
                sourcePlanId:methodPlan.id,expectedPlanRevision:branch.plans[0].revision,targetPolicyVersion:methodPlan.policyVersion,
                catalog:[...EXERCISES,snapshot.entry],...choice});
            const rest=seconds=>request('edit_program_rest',{restEdit:{weekId:methodWeek.id,dayId:'upper',slotId:slot,restSeconds:seconds}});
            const switchMethod=()=>request('edit_program_prescription',{prescriptionEdit:{weekId:methodWeek.id,dayId:'upper',slotId:slot,
                sets:methodRow.sets,reps:prior.reps,rir:prior.rir,method:'dynamic'}});
            const commit=async q=>{
                const before=structuredClone(branch),review=await reviewPlanOperation(branch,q);
                assert.equal(review.status,'operation_review',JSON.stringify({restFirst,operation:q.operation,reason:review.reason,detail:review.detail}));
                assert.deepEqual(branch,before);
                const applied=await applyPlanOperation(branch,review,{accepted:true,fingerprint:review.approvalFingerprint});
                assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify({reason:applied.reason,detail:applied.detail}));
                branch=applied.workspace;
            };
            if(restFirst){await commit(rest(120));await commit(switchMethod());}
            else{await commit(switchMethod());await commit(rest(120));}
            const combined=structuredClone(branch),p=branch.plans[0],wk=p.weeks[1],row=wk.sessions[0].exercises[0];
            assert.equal(row.prescription.progressionMethod,'dynamic');assert.equal(row.reviewedPrescription.method,'dynamic');
            assert.equal(row.prescription.restSeconds,120);assert.equal(row.prescription.restAdjustment.referenceSeconds,90);
            assert.equal(row.sets,methodRow.sets);assert.deepEqual(row.prescription.reps,prior.reps);
            assert.equal(row.prescription.rir,prior.rir);assert.equal(row.activeSeconds,methodRow.activeSeconds);
            assert.equal(row.setupSeconds,methodRow.setupSeconds);
            assert.equal(wk.audit.days[0].seconds-methodWeek.audit.days[0].seconds,60);
            assert.deepEqual(wk.protectedSlotIds,methodWeek.protectedSlotIds);
            assert.deepEqual(wk.exerciseSwapSelections,methodWeek.exerciseSwapSelections);
            assert.deepEqual(p.weeks.filter(w=>w.id!==wk.id),methodPlan.weeks.filter(w=>w.id!==wk.id));
            assert.deepEqual(p.continuous,methodPlan.continuous);
            if(composedReference)assert.deepEqual(wk,composedReference);else composedReference=structuredClone(wk);
            const reconstruct=async(scope)=>{
                const p=branch.plans[0],saved=await restoreSavedConstruction(p,EXERCISES);
                assert.equal(saved.status,'saved_construction_ready');
                for(const operation of ['optimize','refresh']){
                    const result=await reviewPlanOperation(branch,{operation,expectedWorkspaceRevision:branch.revision,sourcePlanId:p.id,
                        expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:[scope],
                        construction:saved.construction,recordConstructionRecipe:true});
                    assert.equal(result.status,'operation_unchanged',JSON.stringify({operation,restFirst,reason:result.reason,detail:result.detail}));
                }
            };
            await reconstruct(wk.id);
            // Reset is a separate reviewed transaction and cannot erase
            // the already authored method. Exercise the reset and its
            // exact independent reconstruction before restoring 120s.
            await commit(rest(90));const reset=branch.plans[0].weeks[1];
            assert.equal(reset.sessions[0].exercises[0].prescription.restAdjustment,undefined);
            assert.equal(reset.sessions[0].exercises[0].reviewedPrescription.method,'dynamic');
            assert.deepEqual(reset.audit,methodWeek.audit);
            await reconstruct(wk.id);
            await commit(rest(120));assert.deepEqual(branch.plans[0].weeks,combined.plans[0].weeks);
            // Independently restore the scheduled method while retaining
            // the reviewed rest. The resulting issuance must match an
            // independently authored rest-only plan, not an assumed hold.
            const resetRequest=()=>request('edit_program_prescription',{prescriptionEdit:{
                weekId:methodWeek.id,dayId:'upper',slotId:slot,sets:methodRow.sets,reps:prior.reps,rir:prior.rir,
                method:'double',resetMethod:true}});
            const forbiddenReset=resetRequest();forbiddenReset.prescriptionEdit.rir=prior.rir+1;
            assert.equal((await reviewPlanOperation(branch,forbiddenReset)).reason,'PERSONAL_PROGRESSION_METHOD_TRANSITION_REVIEW_REQUIRED');
            const resetBoundary=resetRequest();resetBoundary.prescriptionEdit.weekId=methodPlan.weeks.at(-1).id;
            assert.equal((await reviewPlanOperation(branch,resetBoundary)).reason,'EXACT_PERSONAL_PRESCRIPTION_SCOPE_REQUIRED');
            const methodResetReview=await reviewPlanOperation(branch,resetRequest());
            assert.equal(methodResetReview.status,'operation_review',JSON.stringify({restFirst,reason:methodResetReview.reason,detail:methodResetReview.detail}));
            const forgedReset=structuredClone(methodResetReview);
            forgedReset.proposal.plan.weeks[1].sessions[0].exercises[0].prescription.restSeconds=150;
            forgedReset.approvalFingerprint=await fingerprint(forgedReset.proposal);
            assert.equal((await applyPlanOperation(branch,forgedReset,{accepted:true,fingerprint:forgedReset.approvalFingerprint})).reason,'PROGRAM_PRESCRIPTION_REVIEW_CHANGED');
            assert.deepEqual(branch.plans[0].weeks,combined.plans[0].weeks);
            const resetApplied=await applyPlanOperation(branch,methodResetReview,{accepted:true,fingerprint:methodResetReview.approvalFingerprint});
            assert.equal(resetApplied.status,'operation_applied_for_persistence',JSON.stringify({reason:resetApplied.reason,detail:resetApplied.detail}));
            const savedCombined=structuredClone(branch);branch=resetApplied.workspace;
            const resetWeek=branch.plans[0].weeks[1],resetRow=resetWeek.sessions[0].exercises[0],expectedRow=structuredClone(methodRow);
            expectedRow.prescription.restSeconds=120;
            expectedRow.prescription.restAdjustment=structuredClone(row.prescription.restAdjustment);
            assert.deepEqual(resetRow,expectedRow);
            assert.deepEqual(resetWeek.audit,wk.audit);assert.deepEqual(resetWeek.protectedSlotIds,wk.protectedSlotIds);
            assert.deepEqual(resetWeek.exerciseSwapSelections,wk.exerciseSwapSelections);
            assert.deepEqual(branch.plans[0].weeks.filter(w=>w.id!==wk.id),methodPlan.weeks.filter(w=>w.id!==wk.id));
            assert.deepEqual(branch.plans[0].continuous,methodPlan.continuous);
            await reconstruct(wk.id);
            const independentRest=await reviewPlanOperation(methodBase,{
                operation:'edit_program_rest',expectedWorkspaceRevision:methodBase.revision,sourcePlanId:methodPlan.id,
                expectedPlanRevision:methodPlan.revision,targetPolicyVersion:methodPlan.policyVersion,catalog:[...EXERCISES,snapshot.entry],
                restEdit:{weekId:wk.id,dayId:'upper',slotId:slot,restSeconds:120}});
            assert.equal(independentRest.status,'operation_review',JSON.stringify(independentRest.reason));
            const referenceState=(await applyPlanOperation(methodBase,independentRest,{accepted:true,fingerprint:independentRest.approvalFingerprint})).workspace;
            assert.deepEqual(branch.plans[0].weeks,referenceState.plans[0].weeks);
            const startReset=(state,workoutId)=>{
                const q=issue(state,'2026-12-08',workoutId);delete q.equipment[0].calibrationLoad;
                return startScheduledWorkout(state,q);
            };
            const actualReset=startReset(branch,'continuous-method-reset-'+restFirst),referenceStart=startReset(referenceState,'continuous-method-reset-reference-'+restFirst);
            assert.equal(actualReset.status,'training_ready',JSON.stringify({reason:actualReset.reason,detail:actualReset.detail}));
            assert.equal(referenceStart.status,'training_ready');
            assert.deepEqual(actualReset.workspace.activeWorkout.rows.map(r=>r.issuedTarget),referenceStart.workspace.activeWorkout.rows.map(r=>r.issuedTarget));
            assert.equal(actualReset.reviews[0].referenceId,branch.coachingReceipts.at(-1).receiptId);
            assert.equal(actualReset.workspace.activeWorkout.issuance.exercises[0].progressionContext.method,'double');
            assert.deepEqual(actualReset.workspace.activeWorkout.issuance.exercises[0].customCatalog,snapshot);
            assert.ok(actualReset.workspace.activeWorkout.rows.every(r=>r.target.restSeconds===120));
            const resetDone=finishThree(actualReset);
            assert.deepEqual(resetDone.timers,[120000,120000]);
            assert.deepEqual(resetDone.workspace.finishedWorkouts.slice(0,-1),branch.finishedWorkouts);
            assert.deepEqual(resetDone.workspace.coachingReceipts.slice(0,-1),branch.coachingReceipts);
            assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(resetDone.workspace.finishedWorkouts.at(-1)))).state,resetDone.workspace.finishedWorkouts.at(-1));
            console.log('M3E_CONTINUOUS_PERSONAL_METHOD_RESET',JSON.stringify({restFirst,workouts:2,sets:6,receipts:2,
                canonicalMethod:true,exactRest:120,exactDose:true,identityLock:true,referenceIssuance:true,priorReference:true,exactTimers:2,
                boundaryRefused:true,doseRefused:true,forgedRefused:true,optimize:true,refresh:true,coldReplay:true,immutable:true}));
            branch=savedCombined;
            for(const [i,date,method,seconds] of [[1,'2026-12-08','dynamic',120],[2,'2026-12-15','double',90]]){
                if(i===2)await reconstruct(methodPlan.weeks[2].id);
                const q=issue(branch,date,'continuous-composed-'+restFirst+'-'+i);delete q.equipment[0].calibrationLoad;
                const before=structuredClone(branch),start=startScheduledWorkout(branch,q);
                assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}));
                assert.equal(start.reviews[0].referenceId,before.coachingReceipts.at(-1).receiptId);
                assert.equal(start.reviews[0].reason,'CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD');
                const canonical=before.plans[0].weeks[i].sessions[0].exercises[0].prescription;
                assert.equal(start.workspace.activeWorkout.issuance.exercises[0].progressionContext.method,method);
                assert.deepEqual(start.workspace.activeWorkout.issuance.exercises[0].customCatalog,snapshot);
                assert.ok(start.workspace.activeWorkout.rows.every(r=>r.target.load===25&&r.target.restSeconds===seconds&&
                    r.target.reps===canonical.reps[0]&&r.target.rir===canonical.rir));
                const done=finishThree(start);assert.deepEqual(done.timers,[seconds*1000,seconds*1000]);branch=done.workspace;
                assert.deepEqual(branch.finishedWorkouts.slice(0,-1),before.finishedWorkouts);
                assert.deepEqual(branch.coachingReceipts.slice(0,-1),before.coachingReceipts);
            }
            assert.equal(branch.finishedWorkouts.length,3);assert.equal(branch.coachingReceipts.length,3);
            assert.deepEqual(branch.plans[0].continuous,methodPlan.continuous);
            assert.deepEqual(branch.plans[0].weeks.at(-1),methodPlan.weeks.at(-1));
            assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(branch.finishedWorkouts.at(-1)))).state,branch.finishedWorkouts.at(-1));
            console.log('M3E_CONTINUOUS_PERSONAL_REST_METHOD_COMPOSITION',JSON.stringify({restFirst,workouts:3,sets:9,receipts:3,heldLoad:25,
                exactDose:true,exactCatalog:true,identityLock:true,addedSeconds:60,reset:true,methodRetained:true,exactTimers:4,
                canonicalReturn:true,priorReferences:2,renewalUnchanged:true,optimize:true,refresh:true,coldReplay:true,immutable:true}));
            if(restFirst){
                // Exercise the real renewal boundary once, rather than
                // treating unchanged renewal metadata as executed renewal.
                for(const [i,date] of [[3,'2026-12-22'],[4,'2026-12-29']]){
                    const q=issue(branch,date,'continuous-composed-boundary-'+i);delete q.equipment[0].calibrationLoad;
                    const predecessor=structuredClone(branch),started=startScheduledWorkout(branch,q);
                    assert.equal(started.status,'training_ready',JSON.stringify({reason:started.reason,detail:started.detail}));
                    assert.equal(started.reviews[0].referenceId,predecessor.coachingReceipts.at(-1).receiptId);
                    assert.equal(started.workspace.activeWorkout.issuance.exercises[0].progressionContext.method,'double');
                    assert.ok(started.workspace.activeWorkout.rows.every(r=>r.target.restSeconds===90));
                    const done=finishThree(started);assert.deepEqual(done.timers,[90000,90000]);branch=done.workspace;
                    assert.deepEqual(branch.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts);
                    assert.deepEqual(branch.coachingReceipts.slice(0,-1),predecessor.coachingReceipts);
                }
                assert.equal(branch.finishedWorkouts.length,5);assert.ok(branch.plans[0].weeks.every(w=>w.status==='completed'));
                const renewalController=createBrowserTrainingController({async read(){return structuredClone(branch);},async compareAndSwap(expected,next){
                    if(expected.revision!==branch.revision||expected.fingerprint!==await fingerprint(branch)||next.revision!==branch.revision+1)return false;
                    branch=structuredClone(next);return true;
                }});
                let serial=0;
                const now='2027-01-05',renewalSession=createTrainingScreenSession(renewalController,{today:()=>now,
                    clock:()=>({timebaseId:'composed-continuous-renewal',wallMs:Date.parse(now+'T15:00Z'),elapsedMs:0}),newId:()=> 'composed-renewal-'+(++serial)});
                await renewalSession.select(methodPlan.id);
                const completed=structuredClone(branch),review=await renewalSession.reviewNextBlock({workspaceRevision:branch.revision});
                assert.equal(review.status,'renewal_review_ready',JSON.stringify(review));
                assert.equal(review.action,'review_maintain_structure');
                assert.deepEqual(branch,completed);
                assert.equal((await renewalSession.acceptPlanSettings({accepted:true,fingerprint:review.review.approvalFingerprint})).status,'transaction_committed');
                const renewed=branch.plans[0],nextWeek=renewed.weeks.at(-1),exit=completed.plans[0].weeks.at(-1);
                assert.deepEqual(renewed.weeks.slice(0,5),completed.plans[0].weeks);
                assert.deepEqual(nextWeek.sessions,exit.sessions);
                assert.equal(nextWeek.sessions[0].exercises[0].prescription.progressionMethod,'double');
                assert.equal(nextWeek.sessions[0].exercises[0].prescription.restSeconds,90);
                assert.equal(nextWeek.sessions[0].exercises[0].reviewedPrescription,undefined);
                assert.deepEqual(renewed.continuous,completed.plans[0].continuous);
                assert.deepEqual(renewed.customCatalogSnapshots,completed.plans[0].customCatalogSnapshots);
                assert.deepEqual(branch.coachingReceipts,completed.coachingReceipts);
                assert.deepEqual(branch.finishedWorkouts,completed.finishedWorkouts);
                assert.equal((await restoreSavedConstruction(renewed,EXERCISES)).status,'saved_construction_ready');
                for(const operation of ['optimize','refresh']){
                    const baseline=structuredClone(branch),recon=await renewalSession.reviewReconstruction({workspaceRevision:branch.revision,operation,fromWeekId:nextWeek.id});
                    assert.equal(recon.status,'operation_unchanged',JSON.stringify(recon));assert.deepEqual(branch,baseline);
                }
                const q=issue(branch,now,'continuous-composed-renewed');delete q.equipment[0].calibrationLoad;
                const issued=startScheduledWorkout(branch,q);
                assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}));
                assert.equal(issued.reviews[0].referenceId,completed.coachingReceipts.at(-1).receiptId);
                assert.equal(issued.workspace.activeWorkout.issuance.exercises[0].progressionContext.method,'double');
                assert.deepEqual(issued.workspace.activeWorkout.issuance.exercises[0].customCatalog,snapshot);
                assert.ok(issued.workspace.activeWorkout.rows.every(r=>r.target.restSeconds===90));
                const done=finishThree(issued);assert.deepEqual(done.timers,[90000,90000]);branch=done.workspace;
                assert.equal(branch.finishedWorkouts.length,6);assert.equal(branch.coachingReceipts.length,6);
                assert.deepEqual(branch.finishedWorkouts.slice(0,5),completed.finishedWorkouts);
                assert.deepEqual(branch.coachingReceipts.slice(0,5),completed.coachingReceipts);
                assert.deepEqual(branch.plans[0].weeks.slice(0,5),completed.plans[0].weeks);
                assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(branch.finishedWorkouts.at(-1)))).state,branch.finishedWorkouts.at(-1));
                console.log('M3E_CONTINUOUS_COMPOSED_RENEWAL',JSON.stringify({workouts:6,sets:18,receipts:6,maintenance:true,
                    priorInteriorRetained:true,canonicalNext:true,exactCatalog:true,permissionsUnchanged:true,reviewReadOnly:true,
                    optimize:true,refresh:true,priorReference:true,exactTimers:2,coldReplay:true,immutable:true}));
            }
        }
    }
    const different=startScheduledWorkout(w,issue(w,'2026-12-08','custom-other','B'));
    assert.equal(different.status,'training_ready',JSON.stringify(different));
    assert.equal(different.reviews[0].reason,'EXPLICIT_CALIBRATION');
    assert.ok(different.workspace.activeWorkout.rows.every(x=>x.target.load===25));
    assert.equal(await fingerprint(EXERCISES),canonical);assert.deepEqual(w.history,before.history);
    console.log('PLANNED_CUSTOM_PROGRESSION_ACCEPTANCE',JSON.stringify({sets:3,firstLoad:25,nextLoad:30,otherEquipmentLoad:25,bridge:'capacity_supported_increment',recipeReady:true,optimizeNoop:true,forgedRefused:true,coldReplay:true,canonicalUnchanged:true}));
    // Build a separate actual personal program whose full session
    // exceeds 20 minutes. The ordinary shorter-session review must use
    // the saved personal definition and registered equipment.
    const shortRequest=structuredClone(req);
    shortRequest.newPlanId='custom-short';
    shortRequest.expectedWorkspaceRevision=before.revision;
    const shortPhase=shortRequest.construction.input.phases[0];
    shortPhase.visits[0].requiredSets=shortPhase.visits[0].minimumVisitSets=shortPhase.visits[0].maximumSets=6;
    shortPhase.visits[0].setupSeconds=500; // exact setup overhead; retain canonical isolation rest
    shortPhase.minimumWorkingSets=shortPhase.maximumWorkingSets=6;
    shortRequest.construction.input.athleteDoseBounds[0]={id:'direct.biceps',min:6000,preferred:6000,max:6000,weight:3};
    const shortCreation=await reviewPlanOperation(before,shortRequest);
    assert.equal(shortCreation.status,'operation_review',JSON.stringify(shortCreation));
    const shortBase=(await applyPlanOperation(before,shortCreation,{accepted:true,fingerprint:shortCreation.approvalFingerprint})).workspace;
    const shortPlan=shortBase.plans[0],shortWeek=shortPlan.weeks[0],shortSession=shortWeek.sessions[0],shortOriginal=structuredClone(shortBase);
    assert.equal(shortSession.exercises[0].sets,6);
    // Reviewed readiness mode is independently configurable without
    // regenerating this exact personal program or enabling other policies.
    const modeRequest={operation:'configure_workout_reviews',expectedWorkspaceRevision:shortBase.revision,
        sourcePlanId:shortPlan.id,expectedPlanRevision:shortPlan.revision,targetPolicyVersion:shortPlan.policyVersion,
        workoutReviews:{readinessMode:'review'}};
    const modeReview=await reviewPlanOperation(shortBase,modeRequest);
    assert.equal(modeReview.status,'operation_review',JSON.stringify(modeReview));
    assert.deepEqual(modeReview.proposal.diff,[{kind:'readinessMode',from:'off',to:'review'}]);
    assert.deepEqual(modeReview.proposal.plan.weeks,shortPlan.weeks);
    assert.deepEqual(modeReview.proposal.plan.customCatalogSnapshots,shortPlan.customCatalogSnapshots);
    const forgedMode=structuredClone(modeReview);forgedMode.proposal.plan.preferences.readinessMode='advisory';
    forgedMode.approvalFingerprint=await fingerprint(forgedMode.proposal);
    assert.equal((await applyPlanOperation(shortBase,forgedMode,{accepted:true,fingerprint:forgedMode.approvalFingerprint})).reason,'WORKOUT_REVIEW_PREFERENCES_CHANGED');
    assert.equal((await reviewPlanOperation(shortBase,{...modeRequest,workoutReviews:{readinessMode:'automatic'}})).reason,'EXACT_WORKOUT_REVIEW_PREFERENCES_REQUIRED');
    assert.equal((await reviewPlanOperation(shortBase,{...modeRequest,workoutReviews:{liveAdjustmentEnabled:true,adaptiveRestEnabled:true}})).reason,'CUSTOM_PLAN_OPERATION_REVIEW_REQUIRED');
    assert.equal((await reviewPlanOperation({...shortBase,activeWorkout:{}},modeRequest)).reason,'WORKOUT_REVIEW_PREFERENCES_REQUIRE_INACTIVE_PLAN');
    const modeApplied=await applyPlanOperation(shortBase,modeReview,{accepted:true,fingerprint:modeReview.approvalFingerprint});
    assert.equal(modeApplied.status,'operation_applied_for_persistence',JSON.stringify(modeApplied));
    const modeState=modeApplied.workspace,modePlan=modeState.plans[0];
    assert.deepEqual(modePlan.preferences,{...shortPlan.preferences,readinessMode:'review'});
    assert.deepEqual(modePlan.weeks,shortPlan.weeks);
    assert.equal(modePlan.constructionRecipe.inputFingerprint,shortPlan.constructionRecipe.inputFingerprint);
    assert.equal(modePlan.constructionRecipe.executionFingerprint,shortPlan.constructionRecipe.executionFingerprint);
    const modeRecipe=await restoreSavedConstruction(modePlan,EXERCISES);
    assert.equal(modeRecipe.status,'saved_construction_ready',JSON.stringify(modeRecipe));
    assert.equal((await reviewPlanOperation(modeState,{...modeRequest,expectedWorkspaceRevision:modeState.revision,expectedPlanRevision:modePlan.revision})).status,'operation_unchanged');
    const modeIssue=issue(modeState,'2026-12-01','personal-readiness-mode');
    modeIssue.readiness={catalog:EXERCISES,accepted:false};
    const modeStarted=startScheduledWorkout(modeState,modeIssue);
    assert.equal(modeStarted.status,'training_ready',JSON.stringify(modeStarted));
    assert.equal(modeStarted.workspace.activeWorkout.issuance.readiness.reviewRequired,false);
    assert.equal(modeStarted.workspace.activeWorkout.rows.length,6);
    assert.deepEqual(shortBase,shortOriginal);
    console.log('M3E_PERSONAL_READINESS_MODE',JSON.stringify({review:true,exactMode:true,forgedRefused:true,invalidRefused:true,livePolicyRefused:true,
        activeRefused:true,recipe:true,unchangedWeeks:true,noOp:true,actualIssuance:true,immutable:true}));
    const shortStart=issue(shortBase,'2026-12-01','personal-short');
    shortStart.shortSession={maximumMinutes:20,catalog:EXERCISES,accepted:false};
    const previewShort=startScheduledWorkout(shortBase,shortStart);
    assert.equal(previewShort.reason,'EXACT_SHORT_SESSION_REVIEW_REQUIRED',JSON.stringify(previewShort));
    const q=previewShort.detail;
    assert.equal(q.status,'short_session_review',JSON.stringify(q));
    assert.deepEqual(q.selections.map(x=>[x.plannedSets,x.selectedSets,x.reason]),[[6,2,'focused']]);
    // Issuance uses the audited overhead (or conservative 420s
    // fallback), not the construction input's requested overhead.
    const visit=shortSession.exercises[0],estimate=n=>q.overheadSeconds+visit.setupSeconds+n*visit.activeSeconds+(n-1)*visit.prescription.restSeconds;
    assert.equal(q.estimatedSeconds,estimate(2));assert.equal(q.originalSeconds,estimate(6));
    assert.equal(q.omittedSets,4);assert.ok(q.estimatedSeconds<=1200&&estimate(3)>1200);
    console.log('M3E_CUSTOM_SHORT_TIMING',JSON.stringify({overhead:q.overheadSeconds,setup:visit.setupSeconds,active:visit.activeSeconds,rest:visit.prescription.restSeconds,retainedSeconds:q.estimatedSeconds,fullSeconds:q.originalSeconds}));
    const tamperedCatalog=structuredClone(shortStart);tamperedCatalog.shortSession.catalog=[...EXERCISES,{...snapshot.entry,muscles:{triceps:{credit:1}}}];
    assert.equal(startScheduledWorkout(shortBase,tamperedCatalog).reason,'EXACT_PLANNED_CUSTOM_CATALOG_REQUIRED');
    const approvedShort={...shortStart,shortSession:{...shortStart.shortSession,accepted:true,review:q}};
    const shortened=startScheduledWorkout(shortBase,approvedShort);
    assert.equal(shortened.status,'training_ready',JSON.stringify(shortened));
    let shortState=shortened.workspace;
    assert.deepEqual(shortState.activeWorkout.issuance.exercises[0].customCatalog,snapshot);
    assert.deepEqual(shortState.activeWorkout.rows.filter(r=>r.omissionReason==='TIME_LIMIT').map(r=>[r.position,r.status,r.actual]),[3,4,5,6].map(position=>[position,'skipped',null]));
    for(const row of shortState.activeWorkout.rows.filter(r=>r.status==='pending')){
        const logged=applyScheduledWorkoutEvent(shortState,event(shortState,'complete',{rowId:row.id,
            actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged));shortState=logged.workspace;
    }
    const shortDone=applyScheduledWorkoutEvent(shortState,event(shortState,'finish'));
    assert.equal(shortDone.status,'training_ready',JSON.stringify(shortDone));shortState=shortDone.workspace;
    const shortFinished=shortState.finishedWorkouts[0],shortReceipt=shortState.coachingReceipts[0];
    assert.deepEqual(shortState.coachingReceipts,workoutReceipts(shortFinished).receipts);
    assert.equal(shortReceipt.identity.exerciseId,id);assert.equal(shortReceipt.plannedWorkingSets,6);
    assert.equal(shortReceipt.sets.filter(r=>r.status==='performed').length,2);
    assert.ok(shortReceipt.sets.slice(2).every(r=>r.omissionReason==='TIME_LIMIT'&&!Object.hasOwn(r,'reps')));
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(shortFinished))).state,shortFinished);
    const fullReturn=startScheduledWorkout(shortState,issue(shortState,'2026-12-08','personal-full-return'));
    assert.equal(fullReturn.status,'training_ready',JSON.stringify(fullReturn));
    assert.equal(fullReturn.reviews[0].reason,'HOLD_AFTER_TIME_LIMITED_EXPOSURE');
    assert.equal(fullReturn.workspace.activeWorkout.rows.filter(r=>r.kind==='working').length,6);
    assert.ok(fullReturn.workspace.activeWorkout.rows.filter(r=>r.kind==='working').every(r=>r.status==='pending'&&r.target.load===25));
    assert.deepEqual(shortState.plans[0].weeks.map(w=>w.sessions),shortPlan.weeks.map(w=>w.sessions));
    assert.deepEqual(shortBase,shortOriginal);assert.deepEqual(fullReturn.workspace.finishedWorkouts,shortState.finishedWorkouts);
    console.log('M3E_CUSTOM_SHORT_SESSION',JSON.stringify({actual:true,planned:6,retained:2,exactCatalog:true,forgedCreditRefused:true,
        exactStock:true,omission:true,exactReceipts:true,fullNextDose:true,heldLoad:true,coldReplay:true,immutable:true}));
    // A subsequent ordinary plan must be able to review real recent
    // personal exercise work even if its current catalog has no personal
    // entry. Count performed rows only, never the four omitted sets.
    const {reviewSessionReadiness}=await import('./session-readiness.mjs');
    const readinessSource=structuredClone(shortState);
    const readinessInput={session:{exercises:[exercise('ordinary:curl','cable_curl')]},catalog:EXERCISES,
        finishedWorkouts:shortState.finishedWorkouts,coachingReceipts:shortState.coachingReceipts,
        asOf:shortFinished.finishedAt+3600000,workspaceRevision:shortState.revision,
        planId:'ordinary-plan',planRevision:1,sessionId:'ordinary-session',
        budgets:[{dimension:'systemic',hours:24,maximumPoints:60}],
        muscleBudgets:[{id:'biceps-direct',muscle:'biceps',kind:'direct',hours:24,maximumMilliSets:4000}]};
    const readiness=reviewSessionReadiness(readinessInput);
    assert.equal(readiness.status,'readiness_ready',JSON.stringify(readiness));
    assert.deepEqual(readiness.reviewedWorkoutIds,[shortFinished.workoutId]);
    assert.equal(readiness.historyComplete,true);
    assert.deepEqual(readiness.muscleWorkload.map(x=>[x.recentMilliSets,x.plannedMilliSets,x.combinedMilliSets]),[[2000,3000,5000]]);
    assert.ok(readiness.signals.some(x=>x.kind==='combined_muscle_workload'&&x.affectedSlotIds.includes('ordinary:curl')));
    const changedCatalog=[...EXERCISES,{...snapshot.entry,name:'Renamed after workout',muscles:{triceps:{credit:1}},fatigue:{systemic:10}}];
    assert.deepEqual(reviewSessionReadiness({...readinessInput,catalog:changedCatalog}),readiness);
    const corrupt=structuredClone(readinessInput);corrupt.finishedWorkouts[0].events[0].id='';
    assert.equal(reviewSessionReadiness(corrupt).reason,'READINESS_HISTORY_REPLAY_FAILED');
    assert.deepEqual(shortState,readinessSource);
    console.log('M3E_CUSTOM_HISTORICAL_READINESS',JSON.stringify({actual:true,performedSets:2,omittedSets:4,
        recentMilliSets:2000,plannedMilliSets:3000,combinedMilliSets:5000,canonicalOnly:true,changedCatalogIgnored:true,
        exactOverlap:true,corruptReplayRefused:true,immutable:true}));
    // Current personal-plan readiness must use the saved scoped catalog,
    // never caller-injected muscle credit or fatigue. Keep the separate
    // temporary-load fence, exact review consent, and ordinary held dose.
    const currentReadiness=structuredClone(shortState);
    Object.assign(currentReadiness.plans[0].preferences,{readinessMode:'review',
        readinessBudgets:[{dimension:'systemic',hours:24,maximumPoints:60}],
        readinessMuscleBudgets:[{id:'biceps-direct',muscle:'biceps',kind:'direct',hours:24,maximumMilliSets:7000}]});
    const currentReadinessBefore=structuredClone(currentReadiness);
    const readinessIssue=issue(currentReadiness,'2026-12-02','personal-readiness');
    readinessIssue.issuedAt=Date.parse('2026-12-02T14:00:00Z');
    readinessIssue.readiness={catalog:EXERCISES,accepted:false};
    const currentReview=startScheduledWorkout(currentReadiness,readinessIssue);
    assert.equal(currentReview.reason,'SESSION_READINESS_REVIEW_REQUIRED',JSON.stringify(currentReview));
    const currentEvidence=currentReview.detail;
    assert.equal(currentEvidence.historyComplete,true);
    assert.deepEqual(currentEvidence.reviewedWorkoutIds,[shortFinished.workoutId]);
    assert.deepEqual(currentEvidence.muscleWorkload.map(x=>[x.recentMilliSets,x.plannedMilliSets,x.combinedMilliSets]),[[2000,6000,8000]]);
    assert.ok(currentEvidence.signals.some(x=>x.kind==='combined_muscle_workload'&&x.affectedSlotIds.includes(slot)));
    const forgedReadiness={...readinessIssue,readiness:{catalog:[...EXERCISES,{...snapshot.entry,muscles:{triceps:{credit:1}}}],accepted:true,review:currentEvidence}};
    assert.equal(startScheduledWorkout(currentReadiness,forgedReadiness).reason,'EXACT_PLANNED_CUSTOM_CATALOG_REQUIRED');
    const missingReadiness={...readinessIssue,readiness:{accepted:true,review:currentEvidence}};
    assert.equal(startScheduledWorkout(currentReadiness,missingReadiness).reason,'EXACT_PLANNED_CUSTOM_CATALOG_REQUIRED');
    const alteredReview=structuredClone(currentEvidence);alteredReview.signals=[];
    assert.equal(startScheduledWorkout(currentReadiness,{...readinessIssue,readiness:{catalog:EXERCISES,accepted:true,review:alteredReview}}).reason,'SESSION_READINESS_REVIEW_REQUIRED');
    const exactReadiness={...readinessIssue,readiness:{catalog:[...EXERCISES,snapshot.entry],accepted:true,review:currentEvidence}};
    const temporaryPersonal={...exactReadiness,readiness:{...exactReadiness.readiness,temporaryLoads:{slotIds:[slot]}}};
    assert.equal(startScheduledWorkout(currentReadiness,temporaryPersonal).reason,'PLANNED_CUSTOM_ISSUANCE_REVIEW_REQUIRED');
    const reviewedPersonal=startScheduledWorkout(currentReadiness,exactReadiness);
    assert.equal(reviewedPersonal.status,'training_ready',JSON.stringify(reviewedPersonal));
    assert.deepEqual(reviewedPersonal.workspace.activeWorkout.issuance.readiness,currentEvidence);
    assert.equal(reviewedPersonal.reviews[0].reason,'HOLD_AFTER_TIME_LIMITED_EXPOSURE');
    assert.equal(reviewedPersonal.workspace.activeWorkout.rows.length,6);
    assert.ok(reviewedPersonal.workspace.activeWorkout.rows.every(row=>row.status==='pending'&&row.target.load===25));
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(reviewedPersonal.workspace.activeWorkout))).state,reviewedPersonal.workspace.activeWorkout);
    assert.deepEqual(currentReadiness,currentReadinessBefore);
    assert.deepEqual(reviewedPersonal.workspace.finishedWorkouts,shortState.finishedWorkouts);
    assert.deepEqual(reviewedPersonal.workspace.coachingReceipts,shortState.coachingReceipts);
    console.log('M3E_CUSTOM_CURRENT_READINESS',JSON.stringify({actualHistory:true,exactCatalog:true,forgedRefused:true,missingRefused:true,
        recentMilliSets:2000,plannedMilliSets:6000,combinedMilliSets:8000,consentRequired:true,tamperRefused:true,
        temporaryRefused:true,fullDose:6,heldLoad:25,coldReplay:true,immutable:true}));
    // Review a fixed personal exercise pair using the exact catalog,
    // then run both normal runtime execution orders with actual receipts.
    const pairedRequest=structuredClone(req);
    pairedRequest.newPlanId='custom-paired';
    pairedRequest.preferences.allowSupersets=true;
    pairedRequest.construction.preferences=structuredClone(pairedRequest.preferences);
    pairedRequest.construction.input.allowSupersets=true;
    pairedRequest.construction.input.athleteDoseBounds.push({id:'direct.triceps',min:3000,preferred:3000,max:3000,weight:3});
    const pairedPhase=pairedRequest.construction.input.phases[0];
    pairedPhase.visits.push({...pairedPhase.visits[0],id:'upper:triceps',exerciseId:'cable_triceps'});
    pairedPhase.minimumWorkingSets=pairedPhase.maximumWorkingSets=6;
    const pairedGym=structuredClone(gym);
    pairedGym.movements.push({exerciseId:'cable_triceps',defaultId:'T',variants:[{id:'T',label:'Triceps station',stockId:'stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]});
    const pairStockRequest={operationId:'pair-register',expectedWorkspaceRevision:before.revision,expectedRegistryRevision:before.gymRegistry.revision,gyms:[pairedGym],defaultGymId:'g'};
    const pairStockReview=await reviewGymRegistryUpdate(before,pairStockRequest);
    assert.equal(pairStockReview.status,'gym_registry_review',JSON.stringify(pairStockReview));
    const pairStock=await applyGymRegistryUpdate(before,{request:pairStockRequest,review:pairStockReview,approval:{accepted:true,fingerprint:pairStockReview.approvalFingerprint}});
    assert.equal(pairStock.status,'gym_registry_update_ready');
    pairedRequest.expectedWorkspaceRevision=pairStock.workspace.revision;
    const pairedCreation=await reviewPlanOperation(pairStock.workspace,pairedRequest);
    assert.equal(pairedCreation.status,'operation_review',JSON.stringify(pairedCreation));
    const pairBase=(await applyPlanOperation(pairStock.workspace,pairedCreation,{accepted:true,fingerprint:pairedCreation.approvalFingerprint})).workspace;
    // Isolated finite personal order branch: verify an actual reversed
    // unpaired session without changing the independent pair fixture.
    {
        let reordered=structuredClone(pairBase);
        const baseline=structuredClone(reordered),p=reordered.plans[0],week=p.weeks[0],day=week.sessions[0];
        const priorOrder=day.exercises.map(e=>e.slotId),nextOrder=[...priorOrder].reverse();
        assert.equal(priorOrder.length,2);assert.equal(day.executionGroups?.length??0,0);
        const request={operation:'reorder_exercises',expectedWorkspaceRevision:reordered.revision,
            sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
            catalog:[...EXERCISES,snapshot.entry],exerciseOrder:{weekId:week.id,dayId:day.dayId,slotId:priorOrder[1],direction:-1}};
        const preview=await reviewPlanOperation(reordered,request);
        assert.equal(preview.status,'operation_review',JSON.stringify(preview));
        assert.deepEqual(preview.proposal.diff[0].beforeOrder,priorOrder);
        assert.deepEqual(preview.proposal.diff[0].afterOrder,nextOrder);
        assert.equal(preview.proposal.diff[0].previousSets,6);
        assert.equal(preview.proposal.diff[0].proposedSets,6);
        const changed=preview.proposal.plan.weeks[0];
        assert.deepEqual(changed.audit,week.audit);
        assert.deepEqual(changed.sessions[0].exercises,[...day.exercises].reverse());
        assert.deepEqual(preview.proposal.plan.weeks.slice(1),p.weeks.slice(1));
        assert.equal((await reviewPlanOperation(reordered,{...request,catalog:[...EXERCISES,{...snapshot.entry,name:'forged'}]})).reason,'EXACT_PERSONAL_ORDER_SCOPE_REQUIRED');
        const forged=structuredClone(preview);forged.proposal.plan.weeks[0].sessions[0].exercises.reverse();
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(reordered,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'EXERCISE_ORDER_REVIEW_CHANGED');
        assert.deepEqual(reordered,baseline);
        const ctl=createBrowserTrainingController({async read(){return structuredClone(reordered);},async compareAndSwap(expected,next){
            if(expected.revision!==reordered.revision||expected.fingerprint!==await fingerprint(reordered)||next.revision!==reordered.revision+1)return false;
            reordered=structuredClone(next);return true;
        }});
        const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
        let serial=0;
        const ui=createTrainingScreenSession(ctl,{today:()=> '2026-12-01',clock:()=>({timebaseId:'personal-order',wallMs:Date.parse('2026-12-01T15:00Z'),elapsedMs:0}),newId:()=> 'personal-order-'+(++serial)});
        await ui.select(p.id);
        const args=()=>({workspaceRevision:reordered.revision,kind:'reorder_exercises',exerciseOrder:request.exerciseOrder});
        const reviewed=await ui.reviewPlanSettings(args());
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
        assert.equal((await ui.acceptPlanSettings({accepted:true,fingerprint:reviewed.approvalFingerprint})).status,'transaction_committed');
        const saved=structuredClone(reordered);
        const savedRecipe=await restoreSavedConstruction(saved.plans[0],EXERCISES);
        assert.equal(savedRecipe.status,'saved_construction_ready',JSON.stringify(savedRecipe));
        for(const operation of ['optimize','refresh']){
            const recon=await reviewPlanOperation(saved,{operation,expectedWorkspaceRevision:saved.revision,sourcePlanId:p.id,
                expectedPlanRevision:saved.plans[0].revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:saved.plans[0].weeks.map(w=>w.id),
                construction:savedRecipe.construction,recordConstructionRecipe:true});
            assert.equal(recon.status,'operation_unchanged',JSON.stringify({operation,status:recon.status,reason:recon.reason,detail:recon.detail}));
        }
        assert.equal((await ui.undoPlanSettings({accepted:true,workspaceRevision:reordered.revision})).status,'transaction_undone');
        assert.deepEqual(reordered.plans[0].weeks,p.weeks);
        const again=await ui.reviewPlanSettings(args());
        assert.equal(again.status,'operation_review',JSON.stringify(again));
        assert.equal((await ui.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status,'transaction_committed');
        const next=calendarToday(reordered.plans[0],'2026-12-01').next;
        const equipment=[{slotId:slot,exerciseId:id,equipmentInstanceId:'A'},{slotId:'upper:triceps',exerciseId:'cable_triceps',equipmentInstanceId:'T'}]
            .map(q=>({...reviewGymBinding(reordered,q).binding,calibrationLoad:25}));
        const issued=startScheduledWorkout(reordered,{expectedWorkspaceRevision:reordered.revision,expectedPlanRevision:reordered.plans[0].revision,
            planId:p.id,sessionId:next.id,today:'2026-12-01',issuedAt:Date.parse('2026-12-01T15:00Z'),workoutId:'personal-order-actual',equipment});
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));reordered=issued.workspace;
        assert.deepEqual(reordered.activeWorkout.rows.map(row=>row.identity.slotId),nextOrder.flatMap(id=>Array(3).fill(id)));
        for(const row of reordered.activeWorkout.rows){
            const t=row.issuedTarget,actual=applyScheduledWorkoutEvent(reordered,event(reordered,'complete',{rowId:row.id,actual:{load:t.load,reps:t.reps,rir:t.rir,unit:t.unit}}));
            assert.equal(actual.status,'training_ready',JSON.stringify(actual));reordered=actual.workspace;
        }
        const finished=applyScheduledWorkoutEvent(reordered,event(reordered,'finish'));
        assert.equal(finished.status,'training_ready',JSON.stringify(finished));reordered=finished.workspace;
        assert.equal(reordered.coachingReceipts.length,2);
        const completed=reordered.finishedWorkouts.at(-1);
        assert.deepEqual(restoreWorkout(completed).state,completed);
        assert.deepEqual(reordered.history,baseline.history);
        assert.deepEqual(pairBase,baseline);
        console.log('M3E_PERSONAL_EXERCISE_ORDER',JSON.stringify({review:true,exactCatalog:true,forgedRefused:true,sets:6,unchangedAudit:true,
            unchangedOtherWeeks:true,optimize:true,refresh:true,undo:true,reapply:true,actualOrder:true,receipts:2,coldReplay:true,immutable:true}));

        // Edit the next personal prescription after the reversed workout is recorded.
        const predecessor=structuredClone(reordered);
        const nextWeek=reordered.plans[0].weeks[1],nextDay=nextWeek.sessions[0];
        const personal=nextDay.exercises.find(e=>e.slotId===slot);
        const prior=personal.prescription;
        const reps=[Math.min(prior.reps[0]+1,prior.reps[1]),prior.reps[1]];
        const rir=prior.rir===5?4:prior.rir+1;
        const edit=await ui.reviewPlanSettings({kind:'edit_program_prescription',workspaceRevision:reordered.revision,
            prescriptionEdit:{weekId:nextWeek.id,dayId:nextDay.dayId,slotId:slot,sets:personal.sets,reps,rir,method:prior.progressionMethod}});
        assert.equal(edit.status,'operation_review',JSON.stringify({reason:edit.reason,detail:edit.detail}));
        assert.equal((await ui.acceptPlanSettings({accepted:true,fingerprint:edit.approvalFingerprint})).status,'transaction_committed');
        assert.deepEqual(reordered.plans[0].weeks[0],predecessor.plans[0].weeks[0]);
        assert.deepEqual(reordered.plans[0].customCatalogSnapshots,predecessor.plans[0].customCatalogSnapshots);
        assert.deepEqual(reordered.gymRegistry,predecessor.gymRegistry);
        assert.deepEqual(reordered.coachingReceipts,predecessor.coachingReceipts);
        const combinedRecipe=await restoreSavedConstruction(reordered.plans[0],EXERCISES);
        assert.equal(combinedRecipe.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const recon=await reviewPlanOperation(reordered,{operation,expectedWorkspaceRevision:reordered.revision,
                sourcePlanId:p.id,expectedPlanRevision:reordered.plans[0].revision,targetPolicyVersion:p.policyVersion,
                scopeWeekIds:[nextWeek.id],construction:combinedRecipe.construction,recordConstructionRecipe:true});
            assert.equal(recon.status,'operation_unchanged',JSON.stringify({operation,reason:recon.reason,detail:recon.detail}));
        }
        const nextSession=calendarToday(reordered.plans[0],'2026-12-08').next;
        const bindings=equipment.map(({calibrationLoad,...binding})=>binding);
        const repeat=startScheduledWorkout(reordered,{expectedWorkspaceRevision:reordered.revision,
            expectedPlanRevision:reordered.plans[0].revision,planId:p.id,sessionId:nextSession.id,today:'2026-12-08',
            issuedAt:Date.parse('2026-12-08T15:00Z'),workoutId:'personal-after-order-prescription',equipment:bindings});
        assert.equal(repeat.status,'training_ready',JSON.stringify({reason:repeat.reason,detail:repeat.detail}));
        for(const receipt of predecessor.coachingReceipts){
            assert.equal(repeat.reviews.find(r=>r.slotId===receipt.identity.slotId)?.referenceId,receipt.receiptId);
        }
        const active=repeat.workspace.activeWorkout;
        assert.deepEqual(active.rows.map(r=>r.identity.slotId),nextDay.exercises.flatMap(e=>Array(e.sets).fill(e.slotId)));
        const issuedPersonal=active.issuance.exercises.find(e=>e.identity.slotId===slot);
        assert.deepEqual(issuedPersonal.customCatalog,snapshot);
        assert.equal(issuedPersonal.progressionContext.method,prior.progressionMethod);
        assert.deepEqual(issuedPersonal.progressionContext.reps,reps);
        assert.equal(issuedPersonal.progressionContext.rir,rir);
        let actual=repeat.workspace;
        for(const row of active.rows){
            const {load,reps,rir,unit}=row.issuedTarget;
            const result=applyScheduledWorkoutEvent(actual,event(actual,'complete',{rowId:row.id,actual:{load,reps,rir,unit}}));
            assert.equal(result.status,'training_ready');actual=result.workspace;
        }
        const done=applyScheduledWorkoutEvent(actual,event(actual,'finish'));
        assert.equal(done.status,'training_ready');
        assert.deepEqual(done.workspace.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts);
        assert.deepEqual(done.workspace.coachingReceipts.slice(0,2),predecessor.coachingReceipts);
        assert.equal(done.workspace.coachingReceipts.length,4);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(done.workspace.finishedWorkouts.at(-1)))).state,done.workspace.finishedWorkouts.at(-1));
        console.log('M3E_PERSONAL_ORDER_THEN_PRESCRIPTION',JSON.stringify({workouts:2,sets:12,receipts:4,priorReferences:2,methodRetained:true,coldReplay:true}));
        // Independent alternate path: after reviewing a personal prescription,
        // the athlete may still reorder its unissued ordinary isolation row.
        // Neither the completed first workout nor the owned prescription moves
        // outside its day or changes any dose, timing or progression bytes.
        const beforeSameWeek=structuredClone(reordered),authored=beforeSameWeek.plans[0].weeks[1],authoredDay=authored.sessions[0];
        const orderRequest={operation:'reorder_exercises',expectedWorkspaceRevision:beforeSameWeek.revision,
            sourcePlanId:p.id,expectedPlanRevision:beforeSameWeek.plans[0].revision,targetPolicyVersion:p.policyVersion,
            catalog:[...EXERCISES,snapshot.entry],exerciseOrder:{weekId:authored.id,dayId:authoredDay.dayId,
                slotId:authoredDay.exercises[1].slotId,direction:-1}};
        const orderAfterPrescription=await reviewPlanOperation(beforeSameWeek,orderRequest);
        assert.equal(orderAfterPrescription.status,'operation_review',JSON.stringify({reason:orderAfterPrescription.reason,detail:orderAfterPrescription.detail}));
        const orderApplied=await applyPlanOperation(beforeSameWeek,orderAfterPrescription,{accepted:true,fingerprint:orderAfterPrescription.approvalFingerprint});
        assert.equal(orderApplied.status,'operation_applied_for_persistence',JSON.stringify({reason:orderApplied.reason,detail:orderApplied.detail}));
        const orderState=orderApplied.workspace,orderPlan=orderState.plans[0],orderWeek=orderPlan.weeks[1];
        assert.deepEqual(orderWeek.sessions[0].exercises,[...authoredDay.exercises].reverse());
        assert.deepEqual(orderWeek.audit,authored.audit);
        assert.deepEqual(orderWeek.protectedSlotIds,authored.protectedSlotIds);
        assert.deepEqual(orderPlan.weeks.filter(w=>w.id!==authored.id),beforeSameWeek.plans[0].weeks.filter(w=>w.id!==authored.id));
        assert.deepEqual(orderPlan.customCatalogSnapshots,beforeSameWeek.plans[0].customCatalogSnapshots);
        assert.deepEqual(orderState.finishedWorkouts,beforeSameWeek.finishedWorkouts);
        assert.deepEqual(orderState.coachingReceipts,beforeSameWeek.coachingReceipts);
        const orderRecipe=await restoreSavedConstruction(orderPlan,EXERCISES);
        assert.equal(orderRecipe.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const recon=await reviewPlanOperation(orderState,{operation,expectedWorkspaceRevision:orderState.revision,
                sourcePlanId:p.id,expectedPlanRevision:orderPlan.revision,targetPolicyVersion:p.policyVersion,
                scopeWeekIds:[authored.id],construction:orderRecipe.construction,recordConstructionRecipe:true});
            assert.equal(recon.status,'operation_unchanged',JSON.stringify({operation,reason:recon.reason,detail:recon.detail}));
        }
        const reorderedStart=startScheduledWorkout(orderState,{expectedWorkspaceRevision:orderState.revision,
            expectedPlanRevision:orderPlan.revision,planId:p.id,sessionId:nextSession.id,today:'2026-12-08',
            issuedAt:Date.parse('2026-12-08T15:00Z'),workoutId:'personal-prescription-then-order',equipment:bindings});
        assert.equal(reorderedStart.status,'training_ready',JSON.stringify({reason:reorderedStart.reason,detail:reorderedStart.detail}));
        for(const receipt of predecessor.coachingReceipts)assert.equal(reorderedStart.reviews.find(r=>r.slotId===receipt.identity.slotId)?.referenceId,receipt.receiptId);
        const reorderedActive=reorderedStart.workspace.activeWorkout;
        assert.deepEqual(reorderedActive.rows.map(r=>r.identity.slotId),orderWeek.sessions[0].exercises.flatMap(e=>Array(e.sets).fill(e.slotId)));
        const reorderedPersonal=reorderedActive.issuance.exercises.find(e=>e.identity.slotId===slot);
        assert.deepEqual(reorderedPersonal.customCatalog,snapshot);
        assert.deepEqual(reorderedPersonal.progressionContext,issuedPersonal.progressionContext);
        let reorderedActual=reorderedStart.workspace;
        for(const row of reorderedActive.rows){
            const {load,reps,rir,unit}=row.issuedTarget;
            const result=applyScheduledWorkoutEvent(reorderedActual,event(reorderedActual,'complete',{rowId:row.id,actual:{load,reps,rir,unit}}));
            assert.equal(result.status,'training_ready');reorderedActual=result.workspace;
        }
        const reorderedDone=applyScheduledWorkoutEvent(reorderedActual,event(reorderedActual,'finish'));
        assert.equal(reorderedDone.status,'training_ready');
        assert.equal(reorderedDone.workspace.coachingReceipts.length,4);
        assert.deepEqual(reorderedDone.workspace.finishedWorkouts.slice(0,-1),beforeSameWeek.finishedWorkouts);
        assert.deepEqual(reorderedDone.workspace.coachingReceipts.slice(0,2),beforeSameWeek.coachingReceipts);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(reorderedDone.workspace.finishedWorkouts.at(-1)))).state,reorderedDone.workspace.finishedWorkouts.at(-1));
        assert.deepEqual(reordered,beforeSameWeek);
        console.log('M3E_PERSONAL_PRESCRIPTION_THEN_ORDER',JSON.stringify({workouts:2,sets:12,receipts:4,priorReferences:2,
            exactAuthoredRow:true,unchangedAudit:true,exactCatalog:true,optimize:true,refresh:true,actualOrder:true,coldReplay:true,immutable:true}));

    }
    const pairEvidence=[];
    for(const kind of ['ordered_sequence','superset']){
        let paired=structuredClone(pairBase);
        const pairController=createBrowserTrainingController({async read(){return structuredClone(paired);},async compareAndSwap(expected,next){
            if(expected.revision!==paired.revision||expected.fingerprint!==await fingerprint(paired)||next.revision!==paired.revision+1)return false;
            paired=structuredClone(next);return true;
        }});
        const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
        let serial=0;const pairSession=createTrainingScreenSession(pairController,{today:()=> '2026-12-01',clock:()=>({timebaseId:'personal-pair',wallMs:Date.parse('2026-12-01T15:00Z'),elapsedMs:0}),newId:()=>kind+'-'+(++serial)});
        await pairSession.select('custom-paired');
        const original=structuredClone(paired),p=paired.plans[0],firstWeek=p.weeks[0];
        const pairEdit={action:'upsert',weekId:firstWeek.id,scope:'week',dayId:'upper',kind,optionIds:[slot,'upper:triceps'],...(kind==='superset'?{transitionSeconds:10}:{})};
        const preview=await pairSession.reviewPlanSettings({workspaceRevision:paired.revision,kind:'edit_exercise_pair',pairEdit});
        assert.equal(preview.status,'operation_review',JSON.stringify(preview));
        assert.deepEqual(paired,original);
        assert.equal((await pairSession.acceptPlanSettings({accepted:true,fingerprint:preview.approvalFingerprint})).status,'transaction_committed');
        const saved=structuredClone(paired),group=saved.plans[0].weeks[0].sessions[0].executionGroups[0];
        assert.equal(group.kind,kind);
        assert.deepEqual(saved.plans[0].weeks.slice(1),original.plans[0].weeks.slice(1));
        assert.equal((await restoreSavedConstruction(saved.plans[0],EXERCISES)).status,'saved_construction_ready');
        const removal=await pairSession.reviewPlanSettings({workspaceRevision:paired.revision,kind:'edit_exercise_pair',pairEdit:{action:'remove',weekId:firstWeek.id,scope:'week',dayId:'upper',groupId:group.id}});
        assert.equal(removal.status,'operation_review',JSON.stringify(removal));
        assert.equal((await pairSession.acceptPlanSettings({accepted:true,fingerprint:removal.approvalFingerprint})).status,'transaction_committed');
        assert.equal(paired.plans[0].weeks[0].sessions[0].executionGroups,undefined);
        assert.equal((await pairSession.undoPlanSettings({accepted:true,workspaceRevision:paired.revision})).status,'transaction_undone');
        assert.deepEqual(paired.plans[0].weeks,saved.plans[0].weeks);
        const next=calendarToday(paired.plans[0],'2026-12-01').next;
        const start=startScheduledWorkout(paired,{expectedWorkspaceRevision:paired.revision,expectedPlanRevision:paired.plans[0].revision,planId:p.id,sessionId:next.id,
            today:'2026-12-01',issuedAt:Date.parse('2026-12-01T15:00Z'),workoutId:'personal-'+kind,equipment:[{slotId:slot,exerciseId:id,equipmentInstanceId:'A'},
                {slotId:'upper:triceps',exerciseId:'cable_triceps',equipmentInstanceId:'T'}].map(q=>({...reviewGymBinding(paired,q).binding,calibrationLoad:25}))});
        assert.equal(start.status,'training_ready',JSON.stringify(start));paired=start.workspace;
        const order=[...paired.activeWorkout.executionGroups[0].rowIds];
        for(const rowId of order){
            const row=paired.activeWorkout.rows.find(r=>r.id===rowId),q=row.issuedTarget;
            const logged=applyScheduledWorkoutEvent(paired,event(paired,'complete',{rowId,actual:{load:q.load,reps:q.reps,rir:q.rir,unit:'lb'}}));
            assert.equal(logged.status,'training_ready',JSON.stringify(logged));paired=logged.workspace;
            assert.equal(restoreWorkout(paired.activeWorkout).status,'session_ready');
        }
        const finished=applyScheduledWorkoutEvent(paired,event(paired,'finish'));
        assert.equal(finished.status,'training_ready',JSON.stringify(finished));paired=finished.workspace;
        assert.equal(paired.coachingReceipts.length,2);assert.ok(paired.coachingReceipts.some(r=>r.identity.exerciseId===id&&r.sets.length===3));
        assert.deepEqual(paired.history,original.history);
        pairEvidence.push({kind,review:true,committed:true,unpair:true,undo:true,actualSets:order.length,receipts:2,coldReplay:true,recipeReady:true});
    }
    console.log('PLANNED_CUSTOM_AUTHORED_PAIR_ACCEPTANCE',JSON.stringify(pairEvidence));
    // Separate actual continuous fixture; no synthetic completed week or
    // invented coaching receipt is accepted as maintenance evidence.
    const continuous=structuredClone(req);
    continuous.operation='create_continuous';continuous.newPlanId='custom-coach';
    continuous.configuration=continuousPreset('auto_coach',{phase:false}).configuration;
    continuous.construction.input.phases[0].weeks=2;
    // Assert the explicit compiler does not silently discard the
    // transient exact-maintenance signal before the construction kernel.
    const {compileCyclePolicy}=await import('./phase-policy.mjs');
    const policyProbe=compileCyclePolicy({...continuous.construction.input,retainProtectedPredecessor:true,retainExactMaintenancePredecessor:true});
    assert.equal(policyProbe.status,'policy_compiled',JSON.stringify(policyProbe));
    assert.equal(policyProbe.contract.retainExactMaintenancePredecessor,true);
    const unscopedProbe=compileCyclePolicy({...continuous.construction.input,retainExactMaintenancePredecessor:true});
    assert.equal(unscopedProbe.status,'policy_compiled');
    assert.equal(unscopedProbe.contract.retainExactMaintenancePredecessor,false);
    let coach=structuredClone(before);
    const made=await reviewPlanOperation(coach,continuous);
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    coach=(await applyPlanOperation(coach,made,{accepted:true,fingerprint:made.approvalFingerprint})).workspace;
    for(let i=0;i<2;i++){
        const date='2026-12-'+(i===0?'01':'08'),started=startScheduledWorkout(coach,issue(coach,date,'custom-coach-'+i));
        assert.equal(started.status,'training_ready',JSON.stringify(started));coach=started.workspace;
        for(const row of coach.activeWorkout.rows){
            const q=row.issuedTarget,logged=applyScheduledWorkoutEvent(coach,event(coach,'complete',{rowId:row.id,actual:{load:q.load,reps:q.reps,rir:q.rir,unit:'lb'}}));
            assert.equal(logged.status,'training_ready',JSON.stringify(logged));coach=logged.workspace;
        }
        const ended=applyScheduledWorkoutEvent(coach,event(coach,'finish'));
        assert.equal(ended.status,'training_ready',JSON.stringify(ended));coach=ended.workspace;
    }
    const controller=createBrowserTrainingController({async read(){return structuredClone(coach);},async compareAndSwap(expected,next){
        if(expected.revision!==coach.revision||expected.fingerprint!==await fingerprint(coach)||next.revision!==coach.revision+1)return false;
        coach=structuredClone(next);return true;
    }});
    let ids=0;const session=createTrainingScreenSession(controller,{today:()=> '2026-12-15',clock:()=>({timebaseId:'custom-coach',wallMs:Date.parse('2026-12-15T15:00Z'),elapsedMs:0}),newId:()=> 'custom-renew-'+(++ids)});
    await session.select('custom-coach');
    const baseline=structuredClone(coach),renew=await session.reviewNextBlock({workspaceRevision:baseline.revision});
    assert.equal(renew.status,'renewal_review_ready',JSON.stringify(renew));
    assert.equal(renew.action,'review_maintain_structure');
    assert.deepEqual(coach,baseline);
    const accepted=await session.acceptPlanSettings({accepted:true,fingerprint:renew.review.approvalFingerprint});
    assert.equal(accepted.status,'transaction_committed',JSON.stringify(accepted));
    const renewed=coach.plans[0],prior=baseline.plans[0];
    assert.equal(renewed.weeks.length,3);
    assert.deepEqual(renewed.weeks.slice(0,2),prior.weeks);
    assert.deepEqual(renewed.weeks[2].sessions,prior.weeks[1].sessions);
    assert.deepEqual(renewed.customCatalogSnapshots,prior.customCatalogSnapshots);
    assert.deepEqual(coach.finishedWorkouts,baseline.finishedWorkouts);
    assert.deepEqual(coach.coachingReceipts,baseline.coachingReceipts);
    assert.equal((await restoreSavedConstruction(renewed,EXERCISES)).status,'saved_construction_ready');
    const next=startScheduledWorkout(coach,issue(coach,'2026-12-15','custom-coach-renewed'));
    assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.equal(next.reviews[0].referenceId,baseline.coachingReceipts.at(-1).receiptId);
    assert.equal(restoreWorkout(next.workspace.activeWorkout).status,'session_ready');
    const other=startScheduledWorkout(coach,issue(coach,'2026-12-15','custom-coach-other','B'));
    assert.equal(other.status,'training_ready',JSON.stringify(other));
    assert.equal(other.reviews[0].reason,'EXPLICIT_CALIBRATION');
    const undo=await session.undoPlanSettings({accepted:true,workspaceRevision:coach.revision});
    assert.equal(undo.status,'transaction_undone',JSON.stringify(undo));
    assert.deepEqual({...coach.plans[0],revision:prior.revision},prior);
    assert.deepEqual(coach.finishedWorkouts,baseline.finishedWorkouts);
    console.log('PLANNED_CUSTOM_CONTINUOUS_MAINTENANCE_ACCEPTANCE',JSON.stringify({actualWorkouts:2,renewal:true,committed:true,undo:true,sets:renewed.weeks.map(w=>w.audit.workingSets),recipeReady:true,historyUnchanged:true,nextExactReference:true,otherMachineCalibration:true,coldReplay:true}));
    // Two distinct actual session identities provide broad repeated
    // hard-miss evidence; no fabricated receipt or calendar completion.
    const recoveryReq=structuredClone(continuous);
    recoveryReq.newPlanId='custom-recovery';
    const input=recoveryReq.construction.input,phase=input.phases[0];
    phase.days.push({...phase.days[0],id:'lower'});
    phase.visits.push({...phase.visits[0],id:'lower:personal-curl',dayId:'lower'});
    phase.minimumWorkingSets=phase.maximumWorkingSets=6;
    input.athleteDoseBounds=[{id:'direct.biceps',min:6000,preferred:6000,max:6000,weight:3}];
    let recoveryState=structuredClone(before);
    // The original 20/25/30 stock is deliberately sparse for the
    // progression-bridge test. Repeated hard misses require a lower
    // feasible physical load. Register a separate real fixture inventory
    // by the same gym review/approval authority before any issuance.
    const recoveryGym=structuredClone(gym);
    recoveryGym.stocks[0].inventory={kind:'exact',unit:'lb',loads:[2.5,5,7.5,10,12.5,15,17.5,20,22.5,25,27.5,30]};
    const stockRequest={operationId:'recovery-register',expectedWorkspaceRevision:recoveryState.revision,
        expectedRegistryRevision:recoveryState.gymRegistry.revision,gyms:[recoveryGym],defaultGymId:'g'};
    const stockReview=await reviewGymRegistryUpdate(recoveryState,stockRequest);
    assert.equal(stockReview.status,'gym_registry_review',JSON.stringify(stockReview));
    const stockApplied=await applyGymRegistryUpdate(recoveryState,{request:stockRequest,review:stockReview,approval:{accepted:true,fingerprint:stockReview.approvalFingerprint}});
    assert.equal(stockApplied.status,'gym_registry_update_ready',JSON.stringify(stockApplied));
    recoveryState=stockApplied.workspace;
    recoveryReq.expectedWorkspaceRevision=recoveryState.revision;
    const created=await reviewPlanOperation(recoveryState,recoveryReq);
    assert.equal(created.status,'operation_review',JSON.stringify(created));
    recoveryState=(await applyPlanOperation(recoveryState,created,{accepted:true,fingerprint:created.approvalFingerprint})).workspace;
    const configure=await reviewPlanOperation(recoveryState,{operation:'configure_continuous',sourcePlanId:'custom-recovery',expectedWorkspaceRevision:recoveryState.revision,
        expectedPlanRevision:recoveryState.plans[0].revision,targetPolicyVersion:'rewrite-v1',configuration:continuousPreset('auto_coach').configuration});
    assert.equal(configure.status,'operation_review',JSON.stringify(configure));
    recoveryState=(await applyPlanOperation(recoveryState,configure,{accepted:true,fingerprint:configure.approvalFingerprint})).workspace;
    const runActual=(date,workoutId,miss)=>{
        const p=recoveryState.plans[0],next=calendarToday(p,date).next,day=p.weeks.find(w=>w.id===next.weekId).sessions.find(s=>s.dayId===next.dayId);
        const started=startScheduledWorkout(recoveryState,{expectedWorkspaceRevision:recoveryState.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
            workoutId,today:date,issuedAt:Date.parse(date+'T15:00Z'),equipment:day.exercises.map(e=>({...reviewGymBinding(recoveryState,{slotId:e.slotId,exerciseId:e.exerciseId,equipmentInstanceId:'A'}).binding,calibrationLoad:25}))});
        assert.equal(started.status,'training_ready',workoutId+' '+JSON.stringify(started));recoveryState=started.workspace;
        assert.ok(recoveryState.activeWorkout.rows.every(row=>recoveryGym.stocks[0].inventory.loads.includes(row.issuedTarget.load)));
        for(const row of recoveryState.activeWorkout.rows){
            const q=row.issuedTarget,logged=applyScheduledWorkoutEvent(recoveryState,event(recoveryState,'complete',{rowId:row.id,actual:{load:q.load,reps:miss?1:q.reps,rir:miss?0:q.rir,unit:'lb'}}));
            assert.equal(logged.status,'training_ready',JSON.stringify(logged));recoveryState=logged.workspace;
        }
        const ended=applyScheduledWorkoutEvent(recoveryState,event(recoveryState,'finish'));
        assert.equal(ended.status,'training_ready',JSON.stringify(ended));recoveryState=ended.workspace;
    };
    for(const [i,date] of ['2026-12-01','2026-12-03','2026-12-08','2026-12-10'].entries())runActual(date,'custom-recovery-'+i,true);
    const recoveryController=createBrowserTrainingController({async read(){return structuredClone(recoveryState);},async compareAndSwap(expected,next){
        if(expected.revision!==recoveryState.revision||expected.fingerprint!==await fingerprint(recoveryState)||next.revision!==recoveryState.revision+1)return false;
        recoveryState=structuredClone(next);return true;
    }});
    let date='2026-12-15',serial=0;
    const recoverySession=createTrainingScreenSession(recoveryController,{today:()=>date,clock:()=>({timebaseId:'custom-recovery',wallMs:Date.parse(date+'T15:00Z'),elapsedMs:0}),newId:()=> 'custom-recovery-ui-'+(++serial)});
    await recoverySession.select('custom-recovery');
    const productive=structuredClone(recoveryState),recoveryReview=await recoverySession.reviewNextBlock({workspaceRevision:recoveryState.revision});
    assert.equal(recoveryReview.status,'renewal_review_ready',JSON.stringify(recoveryReview));assert.equal(recoveryReview.action,'review_recovery_week');
    assert.deepEqual(recoveryState,productive);
    const recoveryCommit=await recoverySession.acceptPlanSettings({accepted:true,fingerprint:recoveryReview.review.approvalFingerprint});
    assert.equal(recoveryCommit.status,'transaction_committed',JSON.stringify(recoveryCommit));
    const recoveryWeek=recoveryState.plans[0].weeks.at(-1);
    assert.equal(recoveryWeek.phase,'recovery');assert.equal(recoveryWeek.audit.workingSets,4);
    assert.ok(recoveryWeek.sessions.every(s=>s.exercises.every(e=>e.exerciseId===id&&e.sets===2&&e.prescription.rir===5)));
    assert.deepEqual(recoveryState.plans[0].weeks.slice(0,2),productive.plans[0].weeks);
    assert.deepEqual(recoveryState.finishedWorkouts,productive.finishedWorkouts);
    assert.equal((await restoreSavedConstruction(recoveryState.plans[0],EXERCISES)).status,'saved_construction_ready');
    runActual('2026-12-15','custom-recovery-4',false);runActual('2026-12-17','custom-recovery-5',false);
    date='2026-12-22';const recovered=structuredClone(recoveryState);
    const restoration=await recoverySession.reviewNextBlock({workspaceRevision:recoveryState.revision});
    assert.equal(restoration.status,'renewal_review_ready',JSON.stringify(restoration));assert.equal(restoration.action,'review_productive_restoration');
    assert.deepEqual(recoveryState,recovered);
    const restoreCommit=await recoverySession.acceptPlanSettings({accepted:true,fingerprint:restoration.review.approvalFingerprint});
    assert.equal(restoreCommit.status,'transaction_committed',JSON.stringify(restoreCommit));
    const restoredPlan=recoveryState.plans[0];
    assert.deepEqual(restoredPlan.weeks.at(-1).sessions,productive.plans[0].weeks[1].sessions);
    assert.deepEqual(restoredPlan.weeks.slice(0,3),recovered.plans[0].weeks);
    assert.deepEqual(recoveryState.finishedWorkouts,recovered.finishedWorkouts);assert.deepEqual(recoveryState.coachingReceipts,recovered.coachingReceipts);
    assert.equal((await restoreSavedConstruction(restoredPlan,EXERCISES)).status,'saved_construction_ready');
    assert.equal((await recoverySession.undoPlanSettings({accepted:true,workspaceRevision:recoveryState.revision})).status,'transaction_undone');
    assert.deepEqual({...recoveryState.plans[0],revision:recovered.plans[0].revision},recovered.plans[0]);
    console.log('PLANNED_CUSTOM_CONTINUOUS_RECOVERY_ACCEPTANCE',JSON.stringify({actualWorkouts:6,sets:restoredPlan.weeks.map(w=>w.audit.workingSets),recovery:true,restoration:true,exactProductiveRows:true,recipeReady:true,undo:true,historyUnchanged:true}));
    // Continuous personal pairing: exercise both authored execution modes
    // through the same production command adapter and actual receipts.
    const continuousPairEvidence=[],continuousPairRecoveryEvidence=[],renewedPersonalReconstructionEvidence=[];
    for(const pairKind of ['ordered_sequence','superset']){
        let state=structuredClone(pairStock.workspace);
        const gridGym=structuredClone(pairedGym);
        gridGym.stocks[0].inventory=structuredClone(recoveryGym.stocks[0].inventory);
        const gridRequest={operationId:'continuous-pair-stock-'+pairKind,expectedWorkspaceRevision:state.revision,
            expectedRegistryRevision:state.gymRegistry.revision,gyms:[gridGym],defaultGymId:'g'};
        const gridReview=await reviewGymRegistryUpdate(state,gridRequest);
        assert.equal(gridReview.status,'gym_registry_review',JSON.stringify(gridReview));
        const gridResult=await applyGymRegistryUpdate(state,{request:gridRequest,review:gridReview,approval:{accepted:true,fingerprint:gridReview.approvalFingerprint}});
        assert.equal(gridResult.status,'gym_registry_update_ready');state=gridResult.workspace;
        const make=structuredClone(pairedRequest);
        make.operation='create_continuous';make.newPlanId='continuous-personal-'+pairKind;
        make.expectedWorkspaceRevision=state.revision;
        make.configuration=continuousPreset('auto_coach',{phase:false}).configuration;
        const phase=make.construction.input.phases[0];
        phase.weeks=2;phase.days.push({...phase.days[0],id:'lower'});
        phase.visits.push(...phase.visits.map(e=>({...e,id:'lower:'+e.id,dayId:'lower'})));
        phase.minimumWorkingSets=phase.maximumWorkingSets=12;
        make.construction.input.athleteDoseBounds=make.construction.input.athleteDoseBounds.map(b=>({...b,min:b.min*2,max:b.max*2,preferred:b.preferred*2}));
        const create=await reviewPlanOperation(state,make);
        assert.equal(create.status,'operation_review',JSON.stringify(create));
        const created=await applyPlanOperation(state,create,{accepted:true,fingerprint:create.approvalFingerprint});
        assert.equal(created.status,'operation_applied_for_persistence',JSON.stringify(created));state=created.workspace;
        let now='2026-12-01',seq=0;
        const ctl=createBrowserTrainingController({async read(){return structuredClone(state);},async compareAndSwap(expected,next){
            if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state)||next.revision!==state.revision+1)return false;
            state=structuredClone(next);return true;
        }});
        const ss=createTrainingScreenSession(ctl,{today:()=>now,clock:()=>({timebaseId:'continuous-personal-pair',wallMs:Date.parse(now+'T15:00Z'),elapsedMs:0}),newId:()=>pairKind+'-continuous-'+(++seq)});
        await ss.select(make.newPlanId);
        for(const dayId of ['upper','lower']){
            const current=state.plans[0],week=current.weeks[0],day=week.sessions.find(x=>x.dayId===dayId);
            const beforeEdit=structuredClone(state);
            const edit=await ss.reviewPlanSettings({workspaceRevision:state.revision,kind:'edit_exercise_pair',
                pairEdit:{action:'upsert',weekId:week.id,scope:'block',dayId,kind:pairKind,optionIds:day.exercises.map(e=>e.slotId),
                    ...(pairKind==='superset'?{transitionSeconds:10}:{})}});
            assert.equal(edit.status,'operation_review',JSON.stringify(edit));assert.deepEqual(state,beforeEdit);
            assert.equal((await ss.acceptPlanSettings({accepted:true,fingerprint:edit.approvalFingerprint})).status,'transaction_committed');
            assert.equal((await restoreSavedConstruction(state.plans[0],EXERCISES)).status,'saved_construction_ready');
        }
        // Recovery permission remains independently reviewed, never granted
        // by editing an execution group.
        const permission=await ss.reviewPlanSettings({workspaceRevision:state.revision,kind:'coaching',preset:'auto_coach'});
        assert.equal(permission.status,'operation_review',JSON.stringify(permission));
        assert.equal((await ss.acceptPlanSettings({accepted:true,fingerprint:permission.approvalFingerprint})).status,'transaction_committed');
        const actual=(day,miss)=>{
            now=day;const plan=state.plans[0],next=calendarToday(plan,day).next,work=plan.weeks.find(w=>w.id===next.weekId).sessions.find(s=>s.dayId===next.dayId);
            const started=startScheduledWorkout(state,{expectedWorkspaceRevision:state.revision,expectedPlanRevision:plan.revision,planId:plan.id,sessionId:next.id,
                workoutId:pairKind+'-workout-'+(++seq),today:day,issuedAt:Date.parse(day+'T15:00Z'),equipment:work.exercises.map(e=>({...reviewGymBinding(state,{slotId:e.slotId,exerciseId:e.exerciseId,equipmentInstanceId:e.exerciseId===id?'A':'T'}).binding,calibrationLoad:25}))});
            assert.equal(started.status,'training_ready',JSON.stringify(started));state=started.workspace;
            const group=state.activeWorkout.executionGroups[0];
            assert.equal(group.kind,pairKind);assert.equal(group.rowIds.length,work.exercises.reduce((n,e)=>n+e.sets,0));
            for(const rowId of group.rowIds){
                const row=state.activeWorkout.rows.find(r=>r.id===rowId),q=row.issuedTarget;
                assert.ok(gridGym.stocks[0].inventory.loads.includes(q.load));
                const logged=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId,actual:{load:q.load,reps:miss?1:q.reps,rir:miss?0:q.rir,unit:'lb'}}));
                assert.equal(logged.status,'training_ready',JSON.stringify(logged));state=logged.workspace;
                assert.equal(restoreWorkout(state.activeWorkout).status,'session_ready');
            }
            const ended=applyScheduledWorkoutEvent(state,event(state,'finish'));assert.equal(ended.status,'training_ready',JSON.stringify(ended));state=ended.workspace;
        };
        // Fork only the isolated test fixture, never a live workspace.
        // A separate chronological evidence window exercises hard misses.
        const pairedStartingState=structuredClone(state);
        for(const day of ['2026-12-01','2026-12-03','2026-12-08','2026-12-10'])actual(day,false);
        now='2026-12-15';
        const maintenanceBase=structuredClone(state),maintenance=await ss.reviewNextBlock({workspaceRevision:state.revision});
        assert.equal(maintenance.status,'renewal_review_ready',JSON.stringify(maintenance));assert.equal(maintenance.action,'review_maintain_structure');
        assert.deepEqual(state,maintenanceBase);
        assert.equal((await ss.acceptPlanSettings({accepted:true,fingerprint:maintenance.review.approvalFingerprint})).status,'transaction_committed');
        assert.deepEqual(state.plans[0].weeks.at(-1).sessions,maintenanceBase.plans[0].weeks.at(-1).sessions);
        assert.deepEqual(state.coachingReceipts,maintenanceBase.coachingReceipts);
        assert.equal((await restoreSavedConstruction(state.plans[0],EXERCISES)).status,'saved_construction_ready');
        // Reconstruct the actual issued-history-bound renewed round through
        // both visible adapter actions. Exact productive continuity must
        // yield a truthful no-op, not a new revision or stale recipe error.
        const checkRenewedReconstruction=async(label)=>{
            const beforeReconstruction=structuredClone(state),p=state.plans[0],week=p.weeks.at(-1);
            const adapter=createTrainingScreenSession(ctl,{today:()=>now,clock:()=>({timebaseId:'renewed-reconstruction',wallMs:Date.parse(now+'T15:00Z'),elapsedMs:0}),newId:()=>pairKind+'-reconstruct-'+(++seq)});
            // read() uses the already selected durable plan without a
            // selection transaction that would invalidate the renewal undo.
            const screen=await adapter.read();assert.equal(screen.selectedPlanId,p.id);
            for(const operation of ['optimize','refresh']){
                const result=await adapter.reviewReconstruction({workspaceRevision:state.revision,operation,fromWeekId:week.id});
                assert.equal(result.status,'operation_unchanged',JSON.stringify(result));
                assert.equal(result.evidence?.kind,'renewed_personal_round_reconstructed',JSON.stringify(result));
                assert.equal(result.evidence.workingSets,12);
                assert.deepEqual(state,beforeReconstruction);
            }
            const saved=await restoreSavedConstruction(p,EXERCISES),forged=structuredClone(saved.construction);
            forged.input.phases[0].maximumWorkingSets++;
            const rejected=await reviewPlanOperation(state,{operation:'refresh',sourcePlanId:p.id,expectedWorkspaceRevision:state.revision,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,construction:forged,recordConstructionRecipe:true,scopeWeekIds:[week.id]});
            assert.equal(rejected.reason,'CUSTOM_CONTINUOUS_RECONSTRUCTION_REVIEW_REQUIRED');
            assert.deepEqual(state,beforeReconstruction);
            renewedPersonalReconstructionEvidence.push({kind:pairKind,round:label,optimize:true,refresh:true,actualReconstruction:true,
                exactNoop:true,forgedRefused:true,historyUnchanged:true,recipeUnchanged:true});
        };
        await checkRenewedReconstruction('maintenance');
        // Preserve the exact reviewed productive baseline and undo the
        // renewal before introducing a separate hard-miss scenario.
        continuousPairEvidence.push({kind:pairKind,actualWorkouts:4,receipts:state.coachingReceipts.length,
            maintenance:true,exactGroups:true,recipeReady:true,historyUnchanged:true});
        assert.equal((await ss.undoPlanSettings({accepted:true,workspaceRevision:state.revision})).status,'transaction_undone');
        assert.deepEqual({...state.plans[0],revision:maintenanceBase.plans[0].revision},maintenanceBase.plans[0]);
        continuousPairEvidence.at(-1).undo=true;

        state=structuredClone(pairedStartingState);
        now='2026-12-01';
        for(const day of ['2026-12-01','2026-12-03','2026-12-08','2026-12-10'])actual(day,true);
        now='2026-12-15';
        const hardMissBase=structuredClone(state),recovery=await ss.reviewNextBlock({workspaceRevision:state.revision});
        assert.equal(recovery.status,'renewal_review_ready',JSON.stringify(recovery));
        assert.equal(recovery.action,'review_recovery_week');assert.deepEqual(state,hardMissBase);
        assert.equal((await ss.acceptPlanSettings({accepted:true,fingerprint:recovery.review.approvalFingerprint})).status,'transaction_committed');
        const recoveryPlan=state.plans[0],recoveryWeek=recoveryPlan.weeks.at(-1),productiveWeek=hardMissBase.plans[0].weeks.at(-1);
        const groupIntent=week=>week.sessions.map(day=>[day.dayId,day.executionGroups.map(g=>[g.id,g.kind,g.optionIds])]);
        assert.equal(recoveryWeek.phase,'recovery');assert.equal(recoveryWeek.audit.workingSets,8);
        assert.deepEqual(groupIntent(recoveryWeek),groupIntent(productiveWeek));
        assert.deepEqual(recoveryWeek.protectedSlotIds,productiveWeek.protectedSlotIds);
        assert.ok(recoveryWeek.sessions.every(day=>day.exercises.every(e=>e.sets===2&&e.prescription.rir===5)));
        assert.deepEqual(recoveryPlan.weeks.slice(0,2),hardMissBase.plans[0].weeks);
        assert.deepEqual(state.finishedWorkouts,hardMissBase.finishedWorkouts);
        assert.deepEqual(state.coachingReceipts,hardMissBase.coachingReceipts);
        assert.equal((await restoreSavedConstruction(recoveryPlan,EXERCISES)).status,'saved_construction_ready');
        const protectedRecovery=structuredClone(state);
        const refusal=await ss.reviewPlanSettings({workspaceRevision:state.revision,kind:'edit_exercise_pair',
            pairEdit:{action:'remove',weekId:recoveryWeek.id,scope:'week',dayId:recoveryWeek.sessions[0].dayId,
                groupId:recoveryWeek.sessions[0].executionGroups[0].id}});
        assert.equal(refusal.reason,'EXACT_PERSONAL_PAIR_SCOPE_REQUIRED',JSON.stringify(refusal));
        assert.deepEqual(state,protectedRecovery);
        actual('2026-12-15',false);actual('2026-12-17',false);
        now='2026-12-22';
        const recoveryBase=structuredClone(state),restoration=await ss.reviewNextBlock({workspaceRevision:state.revision});
        assert.equal(restoration.status,'renewal_review_ready',JSON.stringify(restoration));
        assert.equal(restoration.action,'review_productive_restoration');assert.deepEqual(state,recoveryBase);
        assert.equal((await ss.acceptPlanSettings({accepted:true,fingerprint:restoration.review.approvalFingerprint})).status,'transaction_committed');
        const restored=state.plans[0],restoredWeek=restored.weeks.at(-1);
        assert.deepEqual(restoredWeek.sessions,productiveWeek.sessions);
        assert.deepEqual(restoredWeek.protectedSlotIds,productiveWeek.protectedSlotIds);
        assert.deepEqual(restored.weeks.slice(0,3),recoveryBase.plans[0].weeks);
        assert.deepEqual(restored.customCatalogSnapshots,hardMissBase.plans[0].customCatalogSnapshots);
        assert.deepEqual(state.finishedWorkouts,recoveryBase.finishedWorkouts);
        assert.deepEqual(state.coachingReceipts,recoveryBase.coachingReceipts);
        assert.equal(state.finishedWorkouts.length-(pairedStartingState.finishedWorkouts??[]).length,6);
        assert.equal(state.coachingReceipts.length-(pairedStartingState.coachingReceipts??[]).length,12);
        assert.equal((await restoreSavedConstruction(restored,EXERCISES)).status,'saved_construction_ready');
        await checkRenewedReconstruction('restoration');
        assert.equal((await ss.undoPlanSettings({accepted:true,workspaceRevision:state.revision})).status,'transaction_undone');
        assert.deepEqual({...state.plans[0],revision:recoveryBase.plans[0].revision},recoveryBase.plans[0]);
        assert.deepEqual(state.finishedWorkouts,recoveryBase.finishedWorkouts);
        assert.deepEqual(state.coachingReceipts,recoveryBase.coachingReceipts);
        continuousPairRecoveryEvidence.push({kind:pairKind,actualWorkouts:6,receipts:12,sets:restored.weeks.map(w=>w.audit.workingSets),
            recoveryRir:5,groupIntent:true,protectedRecoveryEditRefused:true,exactProductiveRows:true,recipeReady:true,historyUnchanged:true,undo:true,coldReplay:true});
    }
    console.log('PLANNED_CUSTOM_CONTINUOUS_PAIR_MAINTENANCE_ACCEPTANCE',JSON.stringify(continuousPairEvidence));
    console.log('PLANNED_CUSTOM_CONTINUOUS_PAIR_RECOVERY_ACCEPTANCE',JSON.stringify(continuousPairRecoveryEvidence));
    console.log('PLANNED_CUSTOM_RENEWED_RECONSTRUCTION_ACCEPTANCE',JSON.stringify(renewedPersonalReconstructionEvidence));

    // Independently exercise both authoring orders for a 3+2 sequential
    // pair. Method-only ownership must not change group order, timing,
    // the other member's progression or completed predecessor evidence.
    const unequalRequest=structuredClone(pairedRequest);
    unequalRequest.newPlanId='custom-method-sequential-unequal';
    unequalRequest.construction.input.athleteDoseBounds.find(x=>x.id==='direct.triceps').min=2000;
    unequalRequest.construction.input.athleteDoseBounds.find(x=>x.id==='direct.triceps').preferred=2000;
    unequalRequest.construction.input.athleteDoseBounds.find(x=>x.id==='direct.triceps').max=2000;
    const unequalPhase=unequalRequest.construction.input.phases[0];
    const unequalTriceps=unequalPhase.visits.find(x=>x.id==='upper:triceps');
    unequalTriceps.requiredSets=unequalTriceps.minimumVisitSets=unequalTriceps.maximumSets=2;
    unequalPhase.minimumWorkingSets=unequalPhase.maximumWorkingSets=5;
    const unequalCreation=await reviewPlanOperation(pairStock.workspace,unequalRequest);
    assert.equal(unequalCreation.status,'operation_review',JSON.stringify({reason:unequalCreation.reason,detail:unequalCreation.detail}));
    let unequal=(await applyPlanOperation(pairStock.workspace,unequalCreation,
        {accepted:true,fingerprint:unequalCreation.approvalFingerprint})).workspace;
    const bindings=(state,calibrate)=>[{slotId:slot,exerciseId:id,equipmentInstanceId:'A'},
        {slotId:'upper:triceps',exerciseId:'cable_triceps',equipmentInstanceId:'T'}].map(q=>{
        const binding=reviewGymBinding(state,q);assert.equal(binding.status,'gym_binding_ready');
        return {...binding.binding,...(calibrate?{calibrationLoad:25}:{})};
    });
    const startUnequal=(state,date,workoutId,calibrate)=>startScheduledWorkout(state,{
        expectedWorkspaceRevision:state.revision,expectedPlanRevision:state.plans[0].revision,planId:state.plans[0].id,
        sessionId:calendarToday(state.plans[0],date).next.id,today:date,issuedAt:Date.parse(date+'T15:00Z'),
        workoutId,equipment:bindings(state,calibrate)});
    const finishUnequal=state=>{
        const order=state.activeWorkout.executionGroups?.[0]?.rowIds??state.activeWorkout.rows.map(row=>row.id);
        assert.equal(order.length,5);
        for(const rowId of order){
            const t=state.activeWorkout.rows.find(row=>row.id===rowId).issuedTarget;
            const logged=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId,actual:{load:t.load,reps:t.reps,rir:t.rir,unit:t.unit}}));
            assert.equal(logged.status,'training_ready',JSON.stringify({reason:logged.reason,detail:logged.detail}));state=logged.workspace;
        }
        const ended=applyScheduledWorkoutEvent(state,event(state,'finish'));
        assert.equal(ended.status,'training_ready',JSON.stringify({reason:ended.reason,detail:ended.detail}));
        return ended.workspace;
    };
    const firstUnequal=startUnequal(unequal,'2026-12-01','method-sequential-source',true);
    assert.equal(firstUnequal.status,'training_ready',JSON.stringify({reason:firstUnequal.reason,detail:firstUnequal.detail}));
    unequal=finishUnequal(firstUnequal.workspace);
    const unequalBaseline=structuredClone(unequal);
    for(const pairFirst of [true,false]){
        let state=structuredClone(unequal);
        const original=state.plans[0],week=original.weeks[1],day=week.sessions[0],row=day.exercises.find(e=>e.slotId===slot);
        const other=day.exercises.find(e=>e.slotId==='upper:triceps');
        assert.equal(row.sets,3);assert.equal(other.sets,2);
        const nextMethod=row.prescription.progressionMethod==='double'?'dynamic':'double';
        const makeRequest=operation=>({operation,expectedWorkspaceRevision:state.revision,sourcePlanId:original.id,
            expectedPlanRevision:state.plans[0].revision,targetPolicyVersion:original.policyVersion,catalog:[...EXERCISES,snapshot.entry]});
        const groupId='reviewed-unequal-method-sequence';
        const pairRequest=()=>({...makeRequest('edit_exercise_pair'),pairEdit:{action:'upsert',weekIds:[week.id],dayId:day.dayId,
            groupId,kind:'ordered_sequence',optionIds:[slot,'upper:triceps']}});
        const methodRequest=()=>({...makeRequest('edit_program_prescription'),prescriptionEdit:{
            weekId:week.id,dayId:day.dayId,slotId:slot,sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,method:nextMethod}});
        const commit=async request=>{
            const before=structuredClone(state),review=await reviewPlanOperation(state,request);
            assert.equal(review.status,'operation_review',JSON.stringify({operation:request.operation,pairFirst,reason:review.reason,detail:review.detail}));
            assert.deepEqual(state,before);
            const applied=await applyPlanOperation(state,review,{accepted:true,fingerprint:review.approvalFingerprint});
            assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify({operation:request.operation,pairFirst,reason:applied.reason,detail:applied.detail}));
            state=applied.workspace;
        };
        if(pairFirst){await commit(pairRequest());await commit(methodRequest());}
        else{await commit(methodRequest());await commit(pairRequest());}
        const edited=state.plans[0].weeks[1],editedDay=edited.sessions[0],owned=editedDay.exercises.find(e=>e.slotId===slot);
        assert.deepEqual(editedDay.exercises.map(e=>[e.slotId,e.sets]),[[slot,3],['upper:triceps',2]]);
        assert.equal(owned.prescription.progressionMethod,nextMethod);
        assert.equal(owned.reviewedPrescription.method,nextMethod);
        assert.deepEqual(owned.prescription.reps,row.prescription.reps);assert.equal(owned.prescription.rir,row.prescription.rir);
        assert.equal(owned.prescription.restSeconds,row.prescription.restSeconds);
        assert.equal(owned.activeSeconds,row.activeSeconds);assert.equal(owned.setupSeconds,row.setupSeconds);
        assert.deepEqual(editedDay.exercises[1],other);
        assert.equal(editedDay.executionGroups[0].schedule,null);
        assert.equal(edited.audit.days[0].seconds,week.audit.days[0].seconds);
        assert.deepEqual(state.plans[0].weeks.filter(w=>w.id!==week.id),original.weeks.filter(w=>w.id!==week.id));
        const alternate=pairRequest();alternate.pairEdit.kind='superset';alternate.pairEdit.transitionSeconds=10;
        assert.equal((await reviewPlanOperation(state,alternate)).reason,'SUPERSET_INCOMPATIBLE_VISITS');
        const recipe=await restoreSavedConstruction(state.plans[0],EXERCISES);
        assert.equal(recipe.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const recon=await reviewPlanOperation(state,{operation,expectedWorkspaceRevision:state.revision,sourcePlanId:original.id,
                expectedPlanRevision:state.plans[0].revision,targetPolicyVersion:original.policyVersion,
                scopeWeekIds:[week.id],construction:recipe.construction,recordConstructionRecipe:true});
            assert.equal(recon.status,'operation_unchanged',JSON.stringify({operation,pairFirst,reason:recon.reason,detail:recon.detail}));
        }
        const started=startUnequal(state,'2026-12-08','method-sequential-'+(pairFirst?'pair-first':'method-first'),false);
        assert.equal(started.status,'training_ready',JSON.stringify({pairFirst,reason:started.reason,detail:started.detail}));
        for(const prior of unequal.coachingReceipts)
            assert.equal(started.reviews.find(x=>x.slotId===prior.identity.slotId)?.referenceId,prior.receiptId);
        assert.equal(started.reviews.find(x=>x.slotId===slot).reason,'CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD');
        const active=started.workspace.activeWorkout;
        assert.deepEqual(active.executionGroups[0].rowIds.map(rowId=>active.rows.find(r=>r.id===rowId).identity.slotId),
            [slot,slot,slot,'upper:triceps','upper:triceps']);
        assert.ok(active.rows.filter(r=>r.identity.slotId===slot).every(r=>r.issuedTarget.load===25));
        assert.deepEqual(active.issuance.exercises.find(e=>e.identity.slotId===slot).customCatalog,snapshot);
        const finished=finishUnequal(started.workspace);
        assert.equal(finished.coachingReceipts.length,4);
        assert.deepEqual(finished.coachingReceipts.slice(0,2),unequal.coachingReceipts);
        assert.deepEqual(finished.finishedWorkouts.slice(0,1),unequal.finishedWorkouts);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(finished.finishedWorkouts.at(-1)))).state,finished.finishedWorkouts.at(-1));
        assert.deepEqual(unequal,unequalBaseline);
        console.log('M3E_PERSONAL_SEQUENTIAL_METHOD_COMPOSITION',JSON.stringify({pairFirst,workouts:2,sets:10,receipts:4,
            exactUnequalSets:true,exactDose:true,exactTiming:true,exactOrder:true,otherMemberUnchanged:true,priorReferences:2,
            heldLoad:25,supersetRefused:true,optimize:true,refresh:true,coldReplay:true,immutable:true}));
    }


    // Equal-dose alternating method composition, both authoring orders.
    const runEqual=(state,date,workoutId,calibrate)=>startUnequal(state,date,workoutId,calibrate);
    const finishEqual=state=>{
        const order=state.activeWorkout.executionGroups?.[0]?.rowIds??state.activeWorkout.rows.map(row=>row.id);
        assert.equal(order.length,6);
        for(const rowId of order){
            const t=state.activeWorkout.rows.find(row=>row.id===rowId).issuedTarget;
            const logged=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId,actual:{load:t.load,reps:t.reps,rir:t.rir,unit:t.unit}}));
            assert.equal(logged.status,'training_ready',JSON.stringify({reason:logged.reason,detail:logged.detail}));state=logged.workspace;
        }
        const ended=applyScheduledWorkoutEvent(state,event(state,'finish'));
        assert.equal(ended.status,'training_ready');return ended.workspace;
    };
    const equalFirst=runEqual(pairBase,'2026-12-01','method-alternating-source',true);
    assert.equal(equalFirst.status,'training_ready',JSON.stringify({reason:equalFirst.reason,detail:equalFirst.detail}));
    const equalBase=finishEqual(equalFirst.workspace),equalBefore=structuredClone(equalBase);
    for(const pairFirst of [true,false]){
        let state=structuredClone(equalBase);
        const original=state.plans[0],week=original.weeks[1],day=week.sessions[0],row=day.exercises.find(e=>e.slotId===slot);
        const method=row.prescription.progressionMethod==='double'?'dynamic':'double';
        const request=operation=>({operation,expectedWorkspaceRevision:state.revision,sourcePlanId:original.id,
            expectedPlanRevision:state.plans[0].revision,targetPolicyVersion:original.policyVersion,catalog:[...EXERCISES,snapshot.entry]});
        const pair=()=>({...request('edit_exercise_pair'),pairEdit:{action:'upsert',weekIds:[week.id],dayId:day.dayId,
            groupId:'reviewed-personal-alternating-method',kind:'superset',transitionSeconds:10,optionIds:[slot,'upper:triceps']}});
        const change=()=>({...request('edit_program_prescription'),prescriptionEdit:{weekId:week.id,dayId:day.dayId,
            slotId:slot,sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,method}});
        const commit=async q=>{const before=structuredClone(state),review=await reviewPlanOperation(state,q);
            assert.equal(review.status,'operation_review',JSON.stringify({pairFirst,operation:q.operation,reason:review.reason,detail:review.detail}));
            assert.deepEqual(state,before);
            const applied=await applyPlanOperation(state,review,{accepted:true,fingerprint:review.approvalFingerprint});
            assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify({reason:applied.reason,detail:applied.detail}));
            state=applied.workspace;};
        if(pairFirst){await commit(pair());await commit(change());}else{await commit(change());await commit(pair());}
        const edited=state.plans[0].weeks[1],d=edited.sessions[0],group=d.executionGroups[0],own=d.exercises.find(e=>e.slotId===slot);
        assert.equal(own.reviewedPrescription.method,method);assert.equal(group.schedule.rounds,3);assert.equal(group.schedule.transitionSeconds,10);
        assert.equal(edited.audit.days[0].seconds,week.audit.days[0].seconds-group.schedule.savedSeconds);
        assert.deepEqual(d.exercises.find(e=>e.slotId==='upper:triceps'),day.exercises.find(e=>e.slotId==='upper:triceps'));
        assert.deepEqual(state.plans[0].weeks.filter(w=>w.id!==week.id),original.weeks.filter(w=>w.id!==week.id));
        const recipe=await restoreSavedConstruction(state.plans[0],EXERCISES);assert.equal(recipe.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const recon=await reviewPlanOperation(state,{operation,expectedWorkspaceRevision:state.revision,sourcePlanId:original.id,
                expectedPlanRevision:state.plans[0].revision,targetPolicyVersion:original.policyVersion,scopeWeekIds:[week.id],
                construction:recipe.construction,recordConstructionRecipe:true});
            assert.equal(recon.status,'operation_unchanged',JSON.stringify({pairFirst,operation,reason:recon.reason,detail:recon.detail}));
        }
        const started=runEqual(state,'2026-12-08','method-alternating-'+pairFirst,false);
        assert.equal(started.status,'training_ready',JSON.stringify({pairFirst,reason:started.reason,detail:started.detail}));
        for(const prior of equalBase.coachingReceipts)assert.equal(started.reviews.find(x=>x.slotId===prior.identity.slotId)?.referenceId,prior.receiptId);
        const active=started.workspace.activeWorkout;
        assert.deepEqual(active.executionGroups[0].rowIds.map(rowId=>active.rows.find(r=>r.id===rowId).identity.slotId),
            [slot,'upper:triceps',slot,'upper:triceps',slot,'upper:triceps']);
        assert.ok(active.rows.filter(r=>r.identity.slotId===slot).every(r=>r.issuedTarget.load===25));
        const finished=finishEqual(started.workspace);
        assert.equal(finished.coachingReceipts.length,4);assert.deepEqual(finished.coachingReceipts.slice(0,2),equalBase.coachingReceipts);
        assert.deepEqual(finished.finishedWorkouts.slice(0,1),equalBase.finishedWorkouts);
        assert.deepEqual(restoreWorkout(finished.finishedWorkouts.at(-1)).state,finished.finishedWorkouts.at(-1));
        assert.deepEqual(equalBase,equalBefore);
        console.log('M3E_PERSONAL_ALTERNATING_METHOD_COMPOSITION',JSON.stringify({pairFirst,workouts:2,sets:12,receipts:4,
            rounds:3,transitionSeconds:10,savedSeconds:group.schedule.savedSeconds,exactAlternation:true,otherMemberUnchanged:true,
            priorReferences:2,heldLoad:25,optimize:true,refresh:true,coldReplay:true,immutable:true}));
        if(pairFirst){
            // Fork the still-unissued edited state. Convert, reverse, unlink,
            // and re-pair using real explicit reviews, preserving method bytes.
            const baseline=structuredClone(state),owned=structuredClone(own),partner=structuredClone(d.exercises.find(e=>e.slotId==='upper:triceps'));
            const checkReconstruction=async(kind,orderIds)=>{
                const plan=state.plans[0],w=plan.weeks[1],day=w.sessions[0];
                assert.deepEqual(day.exercises.map(e=>e.slotId),orderIds);
                assert.deepEqual(day.exercises.find(e=>e.slotId===slot),owned);
                assert.deepEqual(day.exercises.find(e=>e.slotId==='upper:triceps'),partner);
                assert.equal(day.executionGroups?.[0]?.kind??'unpaired',kind);
                assert.equal(w.audit.workingSets,edited.audit.workingSets);
                assert.deepEqual(state.finishedWorkouts,baseline.finishedWorkouts);
                assert.deepEqual(state.coachingReceipts,baseline.coachingReceipts);
                assert.deepEqual(plan.weeks.filter(x=>x.id!==week.id),baseline.plans[0].weeks.filter(x=>x.id!==week.id));
                const saved=await restoreSavedConstruction(plan,EXERCISES);
                assert.equal(saved.status,'saved_construction_ready');
                for(const operation of ['optimize','refresh']){
                    const recon=await reviewPlanOperation(state,{...request(operation),scopeWeekIds:[week.id],construction:saved.construction,recordConstructionRecipe:true});
                    assert.equal(recon.status,'operation_unchanged',JSON.stringify({kind,operation,reason:recon.reason,detail:recon.detail}));
                }
                return w;
            };
            const sequential=pair();sequential.pairEdit.kind='ordered_sequence';delete sequential.pairEdit.transitionSeconds;
            await commit(sequential);
            const converted=await checkReconstruction('ordered_sequence',[slot,'upper:triceps']);
            assert.equal(converted.audit.days[0].seconds,week.audit.days[0].seconds);
            const reverse=pair();reverse.pairEdit.optionIds=['upper:triceps',slot];
            await commit(reverse);
            const reversed=await checkReconstruction('superset',['upper:triceps',slot]);
            assert.equal(reversed.sessions[0].executionGroups[0].schedule.rounds,3);
            const remove={...request('edit_exercise_pair'),pairEdit:{action:'remove',weekIds:[week.id],dayId:day.dayId,groupId:group.id}};
            await commit(remove);
            const removed=await checkReconstruction('unpaired',['upper:triceps',slot]);
            assert.equal(removed.audit.days[0].seconds,week.audit.days[0].seconds);
            await commit(pair());
            const repaired=await checkReconstruction('superset',[slot,'upper:triceps']);
            assert.equal(repaired.audit.days[0].seconds,edited.audit.days[0].seconds);
            const reissued=runEqual(state,'2026-12-08','method-pair-repaired',false);
            assert.equal(reissued.status,'training_ready',JSON.stringify({reason:reissued.reason,detail:reissued.detail}));
            const runtime=reissued.workspace.activeWorkout;
            assert.deepEqual(runtime.executionGroups[0].rowIds.map(rowId=>runtime.rows.find(r=>r.id===rowId).identity.slotId),[slot,'upper:triceps',slot,'upper:triceps',slot,'upper:triceps']);
            for(const prior of equalBase.coachingReceipts)assert.equal(reissued.reviews.find(x=>x.slotId===prior.identity.slotId)?.referenceId,prior.receiptId);
            assert.ok(runtime.rows.filter(r=>r.identity.slotId===slot).every(r=>r.issuedTarget.load===25));
            const completed=finishEqual(reissued.workspace);
            assert.deepEqual(completed.coachingReceipts.slice(0,2),baseline.coachingReceipts);
            assert.deepEqual(completed.finishedWorkouts.slice(0,1),baseline.finishedWorkouts);
            assert.equal(completed.coachingReceipts.length,4);
            assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(completed.finishedWorkouts.at(-1)))).state,completed.finishedWorkouts.at(-1));
            console.log('M3E_PERSONAL_METHOD_PAIR_EDIT_LIFECYCLE',JSON.stringify({converted:true,reversed:true,removed:true,repaired:true,
                retainedOrder:true,exactDose:true,exactTiming:true,exactMethod:true,partnerUnchanged:true,optimize:true,refresh:true,
                workouts:2,sets:12,receipts:4,heldLoad:25,coldReplay:true,immutable:true}));
        }
    }


});


test('supplemental set preview refuses stale and unaudited ordinary sessions without mutating history',()=>{
    const initial=setup(),w=startScheduledWorkout(initial,startReq(initial)).workspace;
    const before=structuredClone(w),q={expectedWorkspaceRevision:w.revision,expectedRevision:w.activeWorkout.revision,choice:{slotId:'upper:curl'}};
    assert.equal(reviewScheduledLiveSetAddition(w,{...q,expectedWorkspaceRevision:w.revision-1}).reason,'WORKOUT_VIEW_STALE');
    assert.equal(reviewScheduledLiveSetAddition(w,{...q,expectedRevision:w.activeWorkout.revision+1}).reason,'WORKOUT_VIEW_STALE');
    const result=reviewScheduledLiveSetAddition(w,q);
    assert.equal(result.status,'training_unresolved');
    assert.ok(!result.target&&!result.audit);
    assert.deepEqual(w,before);
});

test('scheduled completely omitted accessory preserves reviewed nominal reps on the next full visit',()=>{
    const {w,catalog}=busyPlan(),p=w.plans[0],slot='upper:pushdown';
    p.preferences.includeWarmups=false;
    const third=structuredClone(p.weeks[1]);third.id='p:week:3';third.absoluteWeek=3;third.weekInBlock=3;p.weeks.push(third);
    delete p.calendar;p.calendar=initializeCalendar(p).calendar;
    const issue=(state,today,id,short=false)=>{
        const req=startReq(state,today,id),binding=req.equipment.find(b=>b.slotId===slot);
        if(binding)binding.inventory={kind:'exact',unit:'lb',loads:[40,80]};
        if(short){
            const plan=state.plans[0],next=calendarToday(plan,today).next,session=plan.weeks.find(w=>w.id===next.weekId).sessions.find(s=>s.dayId===next.dayId);
            const review=reviewShortSession({session,catalog,focus:plan.preferences.focus,maximumMinutes:20});
            assert.deepEqual(review.selections.map(x=>x.selectedSets),[3,0,0]);
            req.shortSession={catalog,maximumMinutes:20,accepted:true,review};
        }
        const r=startScheduledWorkout(state,req);assert.equal(r.status,'training_ready',JSON.stringify(r));return r;
    };
    let state=complete(issue(w,'2026-12-01','full-first').workspace).result.workspace;
    state=complete(issue(state,'2026-12-03','lower-first').workspace).result.workspace;
    let short=issue(state,'2026-12-08','all-omitted',true);
    const omitted=short.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===slot);
    assert.equal(omitted.length,4);assert.ok(omitted.every(r=>r.status==='skipped'&&r.omissionReason==='TIME_LIMIT'&&r.issuedTarget.load===40&&r.issuedTarget.reps===12));
    state=short.workspace;
    for(const row of state.activeWorkout.rows.filter(r=>r.status==='pending')){
        const r=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));state=r.workspace;
    }
    const done=applyScheduledWorkoutEvent(state,event(state,'finish'));assert.equal(done.status,'training_ready',JSON.stringify(done));state=done.workspace;
    const receipt=state.coachingReceipts.find(r=>r.workoutId==='all-omitted'&&r.identity.slotId===slot);
    assert.equal(receipt.shortened,true);assert.ok(receipt.sets.every(r=>r.status==='skipped'&&r.issuedReps===12&&r.issuedLoad===40&&!Object.hasOwn(r,'reps')));
    state=complete(issue(state,'2026-12-10','lower-second').workspace).result.workspace;
    const before=structuredClone(state),full=issue(state,'2026-12-15','full-return');
    const rows=full.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===slot);
    assert.equal(rows.length,4);assert.ok(rows.every(r=>r.status==='pending'&&r.issuedTarget.load===40&&r.issuedTarget.reps===12));
    const review=full.reviews.find(r=>r.slotId===slot);
    assert.equal(review.reason,'HOLD_AFTER_TIME_LIMITED_EXPOSURE');
    assert.deepEqual(review.shortOmissionReference,{receiptId:receipt.receiptId,observedPositions:[],omittedPositions:[1,2,3,4]});
    assert.equal(review.performanceReference,undefined);
    assert.deepEqual(restoreWorkout(full.workspace.activeWorkout).state,full.workspace.activeWorkout);
    const completed=complete(full.workspace).result.workspace;
    assert.equal(completed.finishedWorkouts.length,5);
    assert.deepEqual(state,before);assert.deepEqual(completed.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    assert.deepEqual(completed.plans[0].weeks.map(w=>w.sessions),p.weeks.map(w=>w.sessions));
    console.log('M3E_SHORT_NOMINAL_OMISSION_HOLD',JSON.stringify({actual:true,completedWorkouts:5,omittedSets:4,restoredSets:4,load:40,reps:12,
        noFabricatedActual:true,exactReview:true,coldReplay:true,immutable:true}));
});

test('scheduled shortened accessory changed dose retains verified capacity without invented performance',()=>{
    const {w,catalog}=busyPlan(),p=w.plans[0],slot='upper:pushdown';
    p.preferences.includeWarmups=false;
    const nextExercise=p.weeks[1].sessions[0].exercises.find(e=>e.slotId===slot);
    nextExercise.sets=3;nextExercise.prescription.reps=[10,12];
    // First establish a higher nominal intent on the same equipment.
    const first=structuredClone(p.weeks[0]);first.id='p:week:0';first.absoluteWeek=1;first.weekInBlock=1;
    p.weeks[0].absoluteWeek=2;p.weeks[0].weekInBlock=2;
    p.weeks[1].absoluteWeek=3;p.weeks[1].weekInBlock=3;
    p.weeks.unshift(first);delete p.calendar;
    const calendar=initializeCalendar(p,{});assert.equal(calendar.status,'calendar_ready',JSON.stringify(calendar));p.calendar=calendar.calendar;
    const issue=(state,today,id,short=false)=>{
        const req=startReq(state,today,id),binding=req.equipment.find(b=>b.slotId===slot);
        if(binding)binding.inventory={kind:'exact',unit:'lb',loads:[40,80]};
        if(short){
            const plan=state.plans[0],next=calendarToday(plan,today).next,session=plan.weeks.find(w=>w.id===next.weekId).sessions.find(s=>s.dayId===next.dayId);
            const review=reviewShortSession({session,catalog,focus:plan.preferences.focus,maximumMinutes:30});
            assert.deepEqual(review.selections.map(x=>x.selectedSets),[3,4,2]);
            req.shortSession={catalog,maximumMinutes:30,accepted:true,review};
        }
        const r=startScheduledWorkout(state,req);assert.equal(r.status,'training_ready',JSON.stringify(r));return r;
    };
    let state=complete(issue(w,'2026-12-01','first').workspace).result.workspace;
    state=complete(issue(state,'2026-12-03','lower-first').workspace).result.workspace;
    const short=issue(state,'2026-12-08','changed-dose-short',true);state=short.workspace;
    for(const row of state.activeWorkout.rows.filter(r=>r.status==='pending')){
        const r=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));state=r.workspace;
    }
    const done=applyScheduledWorkoutEvent(state,event(state,'finish'));assert.equal(done.status,'training_ready',JSON.stringify(done));state=done.workspace;
    const receipt=state.coachingReceipts.find(r=>r.workoutId==='changed-dose-short'&&r.identity.slotId===slot);
    assert.equal(receipt.shortened,true);assert.deepEqual(receipt.sets.filter(s=>s.status==='skipped').map(s=>s.issuedReps),[12,12]);
    state=complete(issue(state,'2026-12-10','lower-second').workspace).result.workspace;
    const before=structuredClone(state),full=issue(state,'2026-12-15','changed-dose-full');
    const rows=full.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===slot);
    assert.equal(rows.length,3);assert.ok(rows.every(r=>r.status==='pending'&&r.issuedTarget.load===40&&r.issuedTarget.reps===10));
    const review=full.reviews.find(r=>r.slotId===slot);
    assert.equal(review.reason,'SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD');
    assert.deepEqual(review.shortOmissionReference,{receiptId:receipt.receiptId,observedPositions:[1,2],omittedPositions:[3,4]});
    assert.equal(review.performanceReference,undefined);
    assert.deepEqual(restoreWorkout(full.workspace.activeWorkout).state,full.workspace.activeWorkout);
    const completed=complete(full.workspace).result.workspace;
    assert.equal(completed.finishedWorkouts.length,5);
    assert.deepEqual(state,before);assert.deepEqual(completed.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    assert.deepEqual(completed.plans[0].weeks.map(w=>w.sessions),p.weeks.map(w=>w.sessions));
    console.log('M3E_SHORT_CHANGED_DOSE_HOLD',JSON.stringify({actual:true,completedWorkouts:5,performedSets:2,omittedSets:2,nextSets:3,load:40,reps:10,
        exactReview:true,noFabricatedActual:true,coldReplay:true,immutable:true}));
});

test('scheduled manual amplifier cannot bypass adverse exact-scope lineage with an unmarked ordinary visit',async()=>{
    const prefs={focus:['triceps'],includeWarmups:false,experience:'advanced'};
    const construction={kind:'explicit',preferences:prefs,input:{
        policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['cable'],
        excludedExerciseIds:[],allowBodyweight:false,
        athleteDoseBounds:[{id:'direct.triceps',min:3000,preferred:3000,max:4000,weight:3}],
        phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:12,
            doseCurve:{entryPermille:1000,exitPermille:1000},
            days:[{id:'upper',maximumSeconds:1200,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
            visits:[{id:'upper:triceps',exerciseId:'overhead_cable_triceps',dayId:'upper',
                requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,
                activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
            minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:1000,
            maximumPreviousSetRatioPermille:1000}]}};
    let w={revision:0,plans:[],history:[]};
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const c=createBrowserTrainingController(store);
    const made=await c.reviewPlan({operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'manual-lineage',preferences:prefs,construction,calendar:{},recordConstructionRecipe:true});
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    assert.equal((await c.acceptPlan(made,{accepted:true,fingerprint:made.approvalFingerprint},'create-manual-lineage')).status,'transaction_committed');
    const gym={id:'g',label:'Exact cable gym',active:true,equipment:['cable'],
        stocks:[{id:'stock',label:'Cable',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}],
        movements:[{exerciseId:'overhead_cable_triceps',defaultId:'A',variants:['A','B'].map(id=>({id,label:id,active:true,
            stockId:'stock',attachments:['rope'],defaultAttachmentId:'rope'}))}]};
    const gr={operationId:'manual-lineage-stock',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const g=await c.reviewGyms(gr);assert.equal(g.status,'gym_registry_review',JSON.stringify(g));
    assert.equal((await c.saveGyms({request:gr,review:g,approval:{accepted:true,fingerprint:g.approvalFingerprint}})).status,'gym_registry_update_ready');
    const slot=w.plans[0].weeks[0].sessions[0].exercises[0].slotId;
    const act=async(type,extra={})=>{const r=await c.event(event(w,type,extra));assert.equal(r.status,'training_ready',JSON.stringify(r));};
    const start=async(date,id,equipmentInstanceId,calibrate)=>{
        const p=w.plans[0],binding=await c.reviewGymBinding({slotId:slot,exerciseId:'overhead_cable_triceps',equipmentInstanceId});
        assert.equal(binding.status,'gym_binding_ready',JSON.stringify(binding));
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
            sessionId:calendarToday(p,date).next.id,workoutId:id,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),
            equipment:[{...binding.binding,...(calibrate?{calibrationLoad:40}:{})}]};
        const r=await c.reviewStart(req);assert.equal(r.status,'workout_start_review',JSON.stringify(r));
        assert.equal((await c.start(r.request)).status,'training_ready');
        for(const row of w.activeWorkout.rows)await act('complete',{rowId:row.id,
            actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}});
    };
    const request=type=>({expectedWorkspaceRevision:w.revision,expectedRevision:w.activeWorkout.revision,choice:{slotId:slot,type}});
    await start('2026-12-01','manual-adverse','A',true);
    const straightOnlyRequest=type=>{const q=request(type);q.choice.recordHold=true;return q;};
    const unheldBefore=structuredClone(w);
    assert.equal((await c.reviewManualAmplifier(straightOnlyRequest('drop_set'))).reason,'MANUAL_AMPLIFIER_HOLD_NOT_PENDING');
    assert.deepEqual(w,unheldBefore);
    const partialPreview=await c.reviewManualAmplifier(request('lengthened_partials'));
    assert.equal(partialPreview.status,'manual_amplifier_review',JSON.stringify(partialPreview));
    assert.equal(partialPreview.protocol.stages[0].rangeOfMotion,'lengthened_partial');
    assert.deepEqual(partialPreview.stages,[{stage:1,load:40,unit:'lb',reps:[4,6],restBeforeSeconds:0}]);
    assert.deepEqual(w,unheldBefore);
    // Pain has a stricter ordinary-load review boundary than a non-pain
    // adverse extension. Test both actual paths without bypassing it.
    const partialOriginBefore=structuredClone(w);
    await act('start_manual_amplifier',{review:partialPreview,approved:true});
    const painfulStage=w.activeWorkout.rows.find(r=>r.kind==='extension');
    await act('complete',{rowId:painfulStage.id,actual:{load:painfulStage.target.load,reps:4,rir:0,unit:'lb',pain:true}});
    await act('finish');
    const painfulReceipt=w.coachingReceipts.at(-1),painfulSnapshot=structuredClone(w.finishedWorkouts.at(-1));
    const {amplifierExposure:partialExposure}=await import('./exercise-effectiveness.mjs');
    const {constrainAmplifierProgression:partialGuard,reviewManualAmplifierLineage:partialLineage}=await import('./amplifier-progression.mjs');
    assert.equal(partialExposure(painfulSnapshot,painfulReceipt).adverse,true);
    assert.equal(partialExposure(painfulSnapshot,painfulReceipt).pain,true);
    const painBefore=structuredClone(w);
    const painGuard=partialGuard({workspace:w,reviewed:{status:'progression_review',referenceId:painfulReceipt.receiptId},
        identity:painfulReceipt.identity,unit:painfulReceipt.unit,context:painfulReceipt.progressionContext});
    assert.equal(painGuard.reason,'AMPLIFIER_DISCOMFORT_LOAD_REVIEW_REQUIRED');
    for(const type of ['drop_set','myo_reps','lengthened_partials']){
        const blocked=partialLineage({workspace:w,identity:painfulReceipt.identity,unit:painfulReceipt.unit,
            context:painfulReceipt.progressionContext,planId:painfulReceipt.planId,dayId:painfulReceipt.dayId,asOf:painfulReceipt.completedAt+1,type});
        assert.equal(blocked.hold?.receiptId,painfulReceipt.receiptId);
        assert.equal(blocked.reentry,undefined);
    }
    assert.deepEqual(w,painBefore);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(painfulSnapshot))).state,painfulSnapshot);
    w=structuredClone(partialOriginBefore);
    // A separate non-pain technique-breakdown origin permits ordinary
    // straight work but refuses all extensions, even at full target reps.
    await act('start_manual_amplifier',{review:partialPreview,approved:true});
    const partialStage=w.activeWorkout.rows.find(r=>r.kind==='extension');
    await act('complete',{rowId:partialStage.id,actual:{load:partialStage.target.load,reps:4,rir:0,unit:'lb',techniqueBreakdown:true}});
    await act('finish');
    const partialOrigin=w.coachingReceipts.at(-1),partialOriginSnapshot=structuredClone(w.finishedWorkouts.at(-1));
    assert.equal(partialExposure(partialOriginSnapshot,partialOrigin).adverse,true);
    assert.equal(partialExposure(partialOriginSnapshot,partialOrigin).type,'lengthened_partials');
    assert.equal(partialExposure(partialOriginSnapshot,partialOrigin).pain,false);
    await start('2026-12-05','partial-origin-next','A',false);
    const partialSuspended=structuredClone(w);
    for(const type of ['drop_set','myo_reps','lengthened_partials']){
        const denied=await c.reviewManualAmplifier(request(type));
        assert.equal(denied.reason,'MANUAL_AMPLIFIER_SUSPENDED_PENDING_REENTRY',JSON.stringify(denied));
        assert.equal(denied.detail.hold.receiptId,partialOrigin.receiptId);
    }
    assert.deepEqual(w,partialSuspended);
    await act('finish');
    await start('2026-12-09','partial-origin-independent','B',true);
    const independentPartial=await c.reviewManualAmplifier(request('lengthened_partials'));
    assert.equal(independentPartial.status,'manual_amplifier_review',JSON.stringify(independentPartial));
    await act('start_manual_amplifier',{review:independentPartial,approved:true});
    const independentStage=w.activeWorkout.rows.find(r=>r.kind==='extension');
    await act('complete',{rowId:independentStage.id,actual:{load:independentStage.target.load,reps:4,rir:1,unit:'lb'}});
    await act('finish');
    assert.equal(w.finishedWorkouts.length,3);
    assert.deepEqual(w.finishedWorkouts[0],partialOriginSnapshot);
    assert.deepEqual(w.coachingReceipts[0],partialOrigin);
    for(const snapshot of w.finishedWorkouts)assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(snapshot))).state,snapshot);
    console.log('M3E_MANUAL_PARTIALS_ADVERSE_ORIGIN',JSON.stringify({actual:true,workouts:3,oneStagePain:true,painLoadReview:true,oneStageBreakdown:true,allThreeMethodsRefused:true,exactOrigin:true,independentEquipment:true,coldReplay:true,immutable:true}));
    w=partialOriginBefore;
    const initial=await c.reviewManualAmplifier(request('drop_set'));assert.equal(initial.status,'manual_amplifier_review',JSON.stringify(initial));
    await act('start_manual_amplifier',{review:initial,approved:true});
    const ext=w.activeWorkout.rows.find(r=>r.kind==='extension');
    await act('complete',{rowId:ext.id,actual:{load:ext.target.load,reps:2,rir:0,unit:'lb',techniqueBreakdown:true}});
    await act('finish');
    const origin=w.coachingReceipts[0],first=structuredClone(w.finishedWorkouts[0]);
    const {amplifierExposure}=await import('./exercise-effectiveness.mjs');
    assert.equal(amplifierExposure(restoreWorkout(first).state,origin).adverse,true);
    await start('2026-12-05','manual-unmarked','A',false);
    assert.equal(w.activeWorkout.issuance.exercises[0].amplifierHold,undefined);
    const before=structuredClone(w);
    for(const type of ['drop_set','myo_reps','lengthened_partials']){
        const denied=await c.reviewManualAmplifier(request(type));
        assert.equal(denied.reason,'MANUAL_AMPLIFIER_SUSPENDED_PENDING_REENTRY',JSON.stringify(denied));
        assert.equal(denied.detail.hold.receiptId,origin.receiptId);
    }
    const {reviewScheduledManualAmplifier}=await import('./scheduled-workout.mjs');
    const missing=structuredClone(w);missing.coachingReceipts=[];
    assert.equal(reviewScheduledManualAmplifier(missing,request('myo_reps')).reason,'MANUAL_AMPLIFIER_HISTORY_REVIEW_REQUIRED');
    const corrupt=structuredClone(w);corrupt.finishedWorkouts[0].rows.find(r=>r.kind==='extension').actual.reps++;
    assert.equal(reviewScheduledManualAmplifier(corrupt,request('drop_set')).reason,'MANUAL_AMPLIFIER_HISTORY_REVIEW_REQUIRED');
    assert.deepEqual(w,before);
    await act('finish');
    assert.deepEqual(w.finishedWorkouts[0],first);
    await start('2026-12-09','manual-independent','B',true);
    const independent=await c.reviewManualAmplifier(request('myo_reps'));
    assert.equal(independent.status,'manual_amplifier_review',JSON.stringify(independent));
    await act('start_manual_amplifier',{review:independent,approved:true});
    for(const row of w.activeWorkout.rows.filter(r=>r.kind==='extension'))
        await act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:0,unit:'lb'}});
    await act('finish');
    assert.equal(w.finishedWorkouts.length,3);
    assert.deepEqual(w.finishedWorkouts[0],first);
    assert.deepEqual(w.coachingReceipts[0],origin);
    for(const snapshot of w.finishedWorkouts)assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(snapshot))).state,snapshot);
    console.log('M3E_MANUAL_AMPLIFIER_LINEAGE_GUARD',JSON.stringify({actual:true,completedWorkouts:3,adverseOrigin:true,
        unmarkedStraight:true,sameTypeRefused:true,otherTypeRefused:true,missingOriginRefused:true,corruptOriginRefused:true,
        independentEquipmentAllowed:true,exactReference:true,coldReplay:true,immutable:true}));
    const preserved=structuredClone(w.finishedWorkouts);
    const report=async(receipt,feedback={fatigue:'low',discomfort:'none',preference:'neutral'})=>{
        const prev=w.exerciseFeedbackEvents?.filter(e=>e.workoutId===receipt.workoutId&&e.slotId===slot).at(-1);
        const result=applyExerciseFeedback(w,{expectedWorkspaceRevision:w.revision,event:{
            id:'feedback-'+receipt.workoutId+'-'+(prev?'2':'1'),workoutId:receipt.workoutId,slotId:slot,
            at:Math.max(receipt.completedAt+1000,w.finishedWorkouts.at(-1).finishedAt+1000),
            previousEventId:prev?.id??null,feedback}});
        assert.equal(result.status,'training_ready',JSON.stringify(result));
        assert.equal(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},result.workspace),true);
    };
    const mark=async()=>{
        const q=request('drop_set');q.choice.recordHold=true;
        const held=await c.reviewManualAmplifier(q);
        assert.equal(held.status,'manual_amplifier_hold_review',JSON.stringify(held));
        assert.equal(held.hold.receiptId,origin.receiptId);
        const old=structuredClone(w),bad=structuredClone(held);bad.hold.receiptId='wrong';
        assert.equal((await c.event(event(w,'record_manual_amplifier_hold',{review:bad,approved:true}))).reason,'EXACT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
        assert.equal((await c.event(event(w,'record_manual_amplifier_hold',{review:held,approved:false}))).reason,'EXACT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
        assert.deepEqual(w,old);
        await act('record_manual_amplifier_hold',{review:held,approved:true});
        assert.deepEqual(w.activeWorkout.rows,old.activeWorkout.rows);
        assert.deepEqual(w.activeWorkout.timer,old.activeWorkout.timer);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).state,w.activeWorkout);
        const locked=structuredClone(w),s=w.activeWorkout;
        assert.equal(hasManualAmplifierHold(s,slot),true);
        const refusal='MANUAL_AMPLIFIER_HOLD_PROTECTS_WORK';
        const working=s.rows.filter(r=>r.kind==='working');
        for(const row of working){
            assert.equal((await c.event(event(w,'undo',{rowId:row.id}))).reason,refusal);
            assert.equal((await c.event(event(w,'edit_actual',{rowId:row.id,
                actual:{...row.actual,reps:row.actual.reps+1}}))).reason,refusal);
        }
        assert.equal(reviewScheduledLiveSetAddition(w,{expectedWorkspaceRevision:w.revision,
            expectedRevision:s.revision,choice:{slotId:slot}}).reason,refusal);
        assert.equal(reviewLiveSetAddition(s,{slotId:slot}).reason,refusal);
        assert.equal(reduceWorkout(s,event(w,'add_live_set',{review:{slotId:slot},approved:true}).event).reason,refusal);
        // Keep previously accepted event streams readable. A replay of an
        // older undo must still reconstruct the pending set, even though
        // that command is no longer available after a new hold.
        const undo=event(w,'undo',{rowId:working.at(-1).id}).event;
        const legacy=restoreWorkout({...s,revision:s.revision+1,events:[...s.events,undo]});
        assert.equal(legacy.status,'session_ready');
        assert.equal(legacy.state.rows.at(-1).status,'pending');
        assert.equal(reduceWorkout(legacy.state,undo).reason,'ALREADY_APPLIED');
        // An independent slot in the same session remains editable.
        const issuance=structuredClone(s.issuance),other=structuredClone(issuance.exercises[0]);
        other.identity.slotId='another-slot';
        issuance.exercises.push(other);
        const two=restoreWorkout({...s,issuance}).state;
        assert.equal(hasManualAmplifierHold(two,other.identity.slotId),false);
        const row=two.rows.find(r=>r.identity.slotId===other.identity.slotId);
        const logged=reduceWorkout(two,event({activeWorkout:two},'complete',{rowId:row.id,
            actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}}).event).state;
        assert.equal(reduceWorkout(logged,event({activeWorkout:logged},'undo',{rowId:row.id}).event).reason,'EVENT_APPLIED');
        assert.deepEqual(w,locked);
        await act('finish');
        const finished=w.finishedWorkouts.at(-1),base=working.at(-1);
        const correction={expectedWorkspaceRevision:w.revision,event:{id:'edit-held',type:'correct_finished_actual',
            workoutId:finished.workoutId,at:finished.lastEventAt+1,expectedRevision:finished.revision,
            rowId:base.id,before:base.actual,actual:{...base.actual,reps:base.actual.reps+1}}};
        assert.equal((await c.event(correction)).reason,refusal);
        const receipt=w.coachingReceipts.at(-1);await report(receipt);return receipt;
    };
    await start('2026-12-13','manual-held-one','A',false);await mark();
    await start('2026-12-17','manual-unmarked-gap','A',false);
    assert.equal((await c.reviewManualAmplifier(request('myo_reps'))).reason,'MANUAL_AMPLIFIER_SUSPENDED_PENDING_REENTRY');
    await act('finish');await report(w.coachingReceipts.at(-1));
    await start('2026-12-21','manual-held-two','A',false);const h2=await mark();
    await start('2026-12-25','manual-held-three','A',false);
    assert.equal((await c.reviewManualAmplifier(request('myo_reps'))).reason,'MANUAL_AMPLIFIER_SUSPENDED_PENDING_REENTRY');
    const h3=await mark();
    await start('2026-12-29','manual-reentry','A',false);
    const comparable=w.activeWorkout.issuance.exercises[0].progressionContext;
    assert.deepEqual(h2.progressionContext,comparable,'second held exposure context');
    assert.deepEqual(h3.progressionContext,comparable,'third held exposure context');
    const approved=await c.reviewManualAmplifier(request('myo_reps'));
    assert.equal(approved.status,'manual_amplifier_review',JSON.stringify({approved,contexts:[h2.progressionContext,h3.progressionContext,comparable],receipts:[h2,h3],feedback:w.exerciseFeedbackEvents}));
    assert.equal(approved.reentry.adverseReceiptId,origin.receiptId);
    assert.deepEqual(approved.reentry.heldReceiptIds,[h2.receiptId,h3.receiptId]);
    const beforeReentry=structuredClone(w),bad=structuredClone(approved);bad.reentry.heldReceiptIds.reverse();
    for(const type of ['drop_set','myo_reps'])assert.equal((await c.reviewManualAmplifier(straightOnlyRequest(type))).reason,'MANUAL_AMPLIFIER_HOLD_NOT_PENDING');
    assert.deepEqual(w,beforeReentry);
    assert.equal((await c.event(event(w,'start_manual_amplifier',{review:bad,approved:true}))).reason,'EXACT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
    assert.equal((await c.event(event(w,'start_manual_amplifier',{review:approved,approved:false}))).reason,'EXACT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
    assert.deepEqual(w,beforeReentry);
    const withoutReport=structuredClone(w);withoutReport.exerciseFeedbackEvents=withoutReport.exerciseFeedbackEvents.filter(e=>e.workoutId!==h3.workoutId);
    assert.equal(reviewScheduledManualAmplifier(withoutReport,request('myo_reps')).reason,'MANUAL_AMPLIFIER_SUSPENDED_PENDING_REENTRY');
    // A missing or conflicting decision needs reconciliation. It must not
    // look like an unmarked visit or prompt another hold.
    const checkDecision=receipt=>{
        const q=request('drop_set');q.choice.recordHold=true;
        for(const damage of ['missing','receipt','snapshot']){
            const incomplete=structuredClone(w);
            if(damage==='missing')incomplete.coachingReceipts=incomplete.coachingReceipts.filter(r=>r.receiptId!==receipt.receiptId);
            if(damage==='receipt')incomplete.coachingReceipts.find(r=>r.receiptId===receipt.receiptId).sets[0].reps++;
            if(damage==='snapshot')incomplete.finishedWorkouts.find(s=>s.workoutId===receipt.workoutId).rows[0].actual.reps++;
            const result=reviewScheduledManualAmplifier(incomplete,q);
            assert.equal(result.reason,'MANUAL_AMPLIFIER_HISTORY_REVIEW_REQUIRED',damage+' '+JSON.stringify(result).slice(0,250));
            assert.equal(result.detail.detail,receipt.receiptId);
        }
    };
    checkDecision(h2);
    checkDecision(h3);
    // Independently execute an interrupted reentry from the same accepted
    // review. All stages can be logged but a recovered clock between
    // actuals cannot certify that the original suspension is resolved.
    const beforeInterrupted=structuredClone(w);
    await act('start_manual_amplifier',{review:approved,approved:true});
    const interruptedRows=w.activeWorkout.rows.filter(r=>r.kind==='extension');
    const firstStage=interruptedRows[0];
    await act('complete',{rowId:firstStage.id,actual:{load:firstStage.target.load,reps:firstStage.target.reps,rir:0,unit:'lb'}});
    let recoveredSample={wallMs:w.activeWorkout.issuance.issuedAt+3600000,elapsedMs:2000,timebaseId:'manual-reentry-recovered-clock'};
    const recovered=reviewScheduledClockRecovery(w,recoveredSample,'restart_remaining');
    assert.equal(recovered.status,'workout_clock_recovery_review',JSON.stringify(recovered));
    const recoveredRows=structuredClone(w.activeWorkout.rows);
    const recoveredResult=await commitScheduledTraining(store,{...event(w,'recover_clock',{at:recovered.at,recovery:recovered,approved:true}),clockSample:recoveredSample},'event');
    assert.equal(recoveredResult.status,'training_ready',JSON.stringify(recoveredResult));
    assert.deepEqual(w.activeWorkout.rows,recoveredRows);
    const afterRecovery=async(type,extra={})=>{
        recoveredSample={...recoveredSample,wallMs:recoveredSample.wallMs+181000,elapsedMs:recoveredSample.elapsedMs+181000};
        const projected=reviewScheduledWorkoutClock(w,recoveredSample);
        const result=await commitScheduledTraining(store,{...event(w,type,{...extra,at:projected.logicalNow}),clockSample:recoveredSample},'event');
        assert.equal(result.status,'training_ready',JSON.stringify(result));
    };
    for(const row of interruptedRows.slice(1))
        await afterRecovery('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:0,unit:'lb'}});
    await afterRecovery('finish');
    const interruptedSnapshot=w.finishedWorkouts.at(-1),interruptedReceipt=w.coachingReceipts.at(-1);
    const {clockInterruptedExposure}=await import('./workout-clock.mjs');
    const {reviewManualAmplifierLineage}=await import('./amplifier-progression.mjs');
    assert.equal(clockInterruptedExposure(interruptedSnapshot,slot),true);
    assert.equal(amplifierExposure(interruptedSnapshot,interruptedReceipt).status,'completed');
    const interruptedLineage=reviewManualAmplifierLineage({workspace:w,identity:interruptedReceipt.identity,unit:interruptedReceipt.unit,
        context:comparable,planId:interruptedReceipt.planId,dayId:interruptedReceipt.dayId,asOf:interruptedReceipt.completedAt+1,type:'drop_set'});
    assert.equal(interruptedLineage.status,'hold_review');
    assert.equal(interruptedLineage.hold?.receiptId,origin.receiptId);
    assert.equal(interruptedLineage.reentry,undefined);
    assert.deepEqual(w.finishedWorkouts.slice(0,-1),beforeInterrupted.finishedWorkouts);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(interruptedSnapshot))).state,interruptedSnapshot);
    console.log('M3E_MANUAL_INTERRUPTED_REENTRY',JSON.stringify({actual:true,performedStages:interruptedRows.length,clockRecovered:true,originalSuspensionRetained:true,coldReplay:true,immutable:true}));
    // Return to the untouched fixture checkpoint for the uninterrupted
    // acceptance path and its existing exact nine-workout assertions.
    w=beforeInterrupted;
    // A partial reentry must carry the very same verified held evidence,
    // never an easier recovery threshold because the protocol has one stage.
    const partialReentryBefore=structuredClone(w);
    const partialReentry=await c.reviewManualAmplifier(request('lengthened_partials'));
    assert.equal(partialReentry.status,'manual_amplifier_review',JSON.stringify(partialReentry));
    assert.equal(partialReentry.reentry.adverseReceiptId,origin.receiptId);
    assert.deepEqual(partialReentry.reentry.heldReceiptIds,[h2.receiptId,h3.receiptId]);
    assert.equal((await c.reviewManualAmplifier(straightOnlyRequest('lengthened_partials'))).reason,'MANUAL_AMPLIFIER_HOLD_NOT_PENDING');
    assert.equal(reviewScheduledManualAmplifier(withoutReport,request('lengthened_partials')).reason,'MANUAL_AMPLIFIER_SUSPENDED_PENDING_REENTRY');
    assert.equal((await c.event(event(w,'start_manual_amplifier',{review:partialReentry,approved:false}))).reason,'EXACT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
    assert.deepEqual(w,partialReentryBefore);
    await act('start_manual_amplifier',{review:partialReentry,approved:true});
    // A reviewed reentry is permission to attempt the extension, not
    // proof of tolerance. Declining the stage must retain the exact origin.
    const stoppedReentryRow=w.activeWorkout.rows.find(r=>r.kind==='extension');
    await act('stop_extensions',{rowId:stoppedReentryRow.id});
    await act('finish');
    const stoppedReentrySnapshot=w.finishedWorkouts.at(-1),stoppedReentryReceipt=w.coachingReceipts.at(-1);
    const stoppedExtension=w.extensionReceipts.filter(r=>r.workoutId===stoppedReentrySnapshot.workoutId);
    assert.equal(stoppedExtension.length,1);
    assert.equal(stoppedExtension[0].status,'skipped');
    assert.equal(stoppedExtension[0].actual,null);
    assert.equal(stoppedReentrySnapshot.rows.find(r=>r.id===stoppedReentryRow.id).stopReason,'ATHLETE_STOP');
    assert.equal(amplifierExposure(stoppedReentrySnapshot,stoppedReentryReceipt).status,'not_performed');
    for(const type of ['drop_set','myo_reps','lengthened_partials']){
        const retained=reviewManualAmplifierLineage({workspace:w,identity:stoppedReentryReceipt.identity,unit:stoppedReentryReceipt.unit,
            context:comparable,planId:stoppedReentryReceipt.planId,dayId:stoppedReentryReceipt.dayId,asOf:stoppedReentryReceipt.completedAt+1,type});
        assert.equal(retained.status,'hold_review');
        assert.equal(retained.hold?.receiptId,origin.receiptId);
        assert.equal(retained.reentry,undefined);
    }
    const {verifyManualAmplifierDecisionProvenance:verifyStopped}=await import('./amplifier-progression.mjs');
    assert.equal(verifyStopped(w,stoppedReentrySnapshot),true);
    assert.deepEqual(w.finishedWorkouts.slice(0,-1),partialReentryBefore.finishedWorkouts);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(stoppedReentrySnapshot))).state,stoppedReentrySnapshot);
    console.log('M3E_MANUAL_PARTIALS_STOPPED_REENTRY',JSON.stringify({actual:true,approved:true,skippedReceipt:true,noInventedActual:true,allMethodsSuspended:true,exactOrigin:true,provenance:true,coldReplay:true,immutable:true}));
    w=structuredClone(partialReentryBefore);
    await act('start_manual_amplifier',{review:partialReentry,approved:true});
    const partialReentryRows=w.activeWorkout.rows.filter(r=>r.kind==='extension');
    assert.equal(partialReentryRows.length,1);
    const partialReentryRow=partialReentryRows[0];
    assert.equal(partialReentryRow.target.rangeOfMotion,'lengthened_partial');
    await act('complete',{rowId:partialReentryRow.id,actual:{load:partialReentryRow.target.load,reps:4,rir:1,unit:'lb'}});
    await act('finish');
    const partialReentrySnapshot=w.finishedWorkouts.at(-1),partialReentryReceipt=w.coachingReceipts.at(-1);
    assert.equal(amplifierExposure(partialReentrySnapshot,partialReentryReceipt).status,'completed');
    const partialCleared=reviewManualAmplifierLineage({workspace:w,identity:partialReentryReceipt.identity,unit:partialReentryReceipt.unit,
        context:comparable,planId:partialReentryReceipt.planId,dayId:partialReentryReceipt.dayId,asOf:partialReentryReceipt.completedAt+1,type:'drop_set'});
    assert.equal(partialCleared.status,'hold_review');
    assert.equal(partialCleared.hold,null);
    assert.equal(partialCleared.reentry,undefined);
    assert.deepEqual(w.finishedWorkouts.slice(0,-1),partialReentryBefore.finishedWorkouts);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(partialReentrySnapshot))).state,partialReentrySnapshot);
    console.log('M3E_MANUAL_PARTIALS_REENTRY',JSON.stringify({actual:true,exactOrigin:true,twoHeldReceipts:true,missingToleranceRefused:true,straightOnlyRefused:true,consentRequired:true,performedStages:1,cleared:true,coldReplay:true,immutable:true}));
    w=partialReentryBefore;
    await act('start_manual_amplifier',{review:approved,approved:true});
    for(const row of w.activeWorkout.rows.filter(r=>r.kind==='extension'))
        await act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:0,unit:'lb'}});
    await act('finish');
    const reentryReceipt=w.coachingReceipts.at(-1);
    await report(h3,{fatigue:'high',discomfort:'mild',preference:'avoid'});
    await start('2027-01-02','manual-cleared','A',false);
    checkDecision(reentryReceipt);
    const cleared=await c.reviewManualAmplifier(request('drop_set'));
    assert.equal(cleared.status,'manual_amplifier_review',JSON.stringify(cleared));assert.equal(cleared.reentry,undefined);
    const clearedBefore=structuredClone(w);
    assert.equal((await c.reviewManualAmplifier(straightOnlyRequest('drop_set'))).reason,'MANUAL_AMPLIFIER_HOLD_NOT_PENDING');
    assert.deepEqual(w,clearedBefore);
    await act('finish');
    assert.equal(w.finishedWorkouts.length,9);
    console.log('M3E_MANUAL_STRAIGHT_ONLY_REQUEST',JSON.stringify({actual:true,unheldRefused:true,eligibleReentryRefused:true,clearedRefused:true,immutable:true}));
    assert.deepEqual(w.finishedWorkouts.slice(0,3),preserved);
    for(const snapshot of w.finishedWorkouts)assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(snapshot))).state,snapshot);
    console.log('M3E_MANUAL_AMPLIFIER_REENTRY',JSON.stringify({actual:true,completedWorkouts:9,
        heldEvent:true,unmarkedGapNotCounted:true,oneHeldInsufficient:true,twoConsecutive:true,exactOrigin:true,
        missingToleranceRefused:true,tamperedConsentRefused:true,explicitConsent:true,completedReentry:true,
        asOfTolerance:true,immutable:true,coldReplay:true}));
    // New consent records must survive both the individual replay and
    // cross-workout encrypted backup authority with original feedback.
    const {verifyManualAmplifierDecisionProvenance}=await import('./amplifier-progression.mjs');
    for(const snapshot of w.finishedWorkouts)assert.equal(verifyManualAmplifierDecisionProvenance(w,snapshot),true);
    const reentrySnapshot=w.finishedWorkouts.find(x=>x.workoutId==='manual-reentry');
    for(const receipt of [h2,h3,reentryReceipt]){
        const missing=structuredClone(w);
        missing.coachingReceipts=missing.coachingReceipts.filter(r=>r.receiptId!==receipt.receiptId);
        const review=reviewFinishedReceiptRepair(missing,receipt.workoutId);
        assert.equal(review.status,'receipt_repair_review');
        const repaired=applyFinishedReceiptRepair(missing,{expectedWorkspaceRevision:missing.revision,
            workoutId:receipt.workoutId,review,accepted:true});
        assert.equal(repaired.status,'training_ready');
        assert.deepEqual(repaired.workspace.coachingReceipts,w.coachingReceipts);
        assert.equal(verifyManualAmplifierDecisionProvenance(repaired.workspace,reentrySnapshot),true);
    }
    const absent=structuredClone(w);absent.exerciseFeedbackEvents=absent.exerciseFeedbackEvents.filter(e=>e.workoutId!==h3.workoutId);
    assert.equal(verifyManualAmplifierDecisionProvenance(absent,reentrySnapshot),false);
    const {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup}=await import('./workspace-backup.mjs');
    const password='manual amplifier lineage acceptance';
    const originalWorkspace=structuredClone(w),backup=await createEncryptedWorkspaceBackup(w,password);
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup).slice(0,2000));
    assert.equal((await verifyEncryptedWorkspaceBackup(backup.backup,password)).status,'encrypted_backup_verified');
    const missingFeedback=await createEncryptedWorkspaceBackup(absent,password);
    assert.equal(missingFeedback.reason,'BACKUP_HISTORY_REVIEW_REQUIRED',JSON.stringify(missingFeedback));
    const destination={revision:0,plans:[]},safety=await createEncryptedWorkspaceBackup(destination,password);
    const reviewed=await reviewWorkspaceRestore(destination,backup.backup,password);
    assert.equal(reviewed.status,'workspace_restore_review',JSON.stringify(reviewed).slice(0,2000));
    const feedbackImpact=reviewed.proposal.replacementCoverage.find(x=>x.key==='exerciseFeedbackEvents');
    assert.deepEqual(feedbackImpact,{key:'exerciseFeedbackEvents',current:0,replacement:w.exerciseFeedbackEvents.length,
        identical:0,currentNotIdentical:0,replacementNotIdentical:w.exerciseFeedbackEvents.length});
    let saved=structuredClone(destination);
    const restored=await restoreWorkspaceBackup({read:async()=>structuredClone(saved),compareAndSwapRestore:async(expected,next)=>{
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved))return false;
        saved=structuredClone(next);return true;
    }},{backup:backup.backup,password,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint},
        safetyBackup:safety.backup,safetyPassword:password});
    assert.equal(restored.status,'workspace_restored',JSON.stringify(restored).slice(0,2000));
    assert.deepEqual(saved.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(saved.exerciseFeedbackEvents,w.exerciseFeedbackEvents);
    assert.equal(verifyManualAmplifierDecisionProvenance(saved,saved.finishedWorkouts.find(x=>x.workoutId==='manual-reentry')),true);
    assert.deepEqual(w,originalWorkspace);
    console.log('M3E_MANUAL_AMPLIFIER_BACKUP_PROVENANCE',JSON.stringify({actual:true,workouts:9,
        exactFeedbackImpact:true,historyAuthority:true,missingFeedbackRefused:true,encryptedVerified:true,
        safetyCopy:true,actualRestore:true,originalAsOf:true,immutable:true}));
});

test('scheduled optional amplifier authored and automatic prescriptions retain exact stopped-reentry suspension',async()=>{
    const {amplifierExposure}=await import('./exercise-effectiveness.mjs');
    const {reviewAutomaticAmplifierHold,verifyIssuedAmplifierDecisionProvenance}=await import('./amplifier-progression.mjs');
    for(const source of ['automatic','authored','manual']){
        let w=setup(),p=w.plans[0];
        p.weeks=Array.from({length:7},(_,i)=>{
            const wk=week(i+1);wk.sessions=wk.sessions.slice(0,1);
            const e=wk.sessions[0].exercises[0];
            e.exerciseId='overhead_cable_triceps';e.prescription.rir=1;
            e.prescription.advancedTechnique=compileTechnique(EXERCISES.find(x=>x.id===e.exerciseId),
                e.prescription.role,wk.phase,'advanced','lengthened_partials').proposal;
            e.prescription.techniqueContext={source,phase:wk.phase,experience:'advanced'};
            return wk;
        });
        p.preferences.includeWarmups=false;
        delete p.calendar;const calendar=initializeCalendar(p,{});
        assert.equal(calendar.status,'calendar_ready',JSON.stringify(calendar));p.calendar=calendar.calendar;
        const prescriptions=structuredClone(p.weeks.map(wk=>wk.sessions));
        const issue=index=>{
            const today='2026-12-'+String(1+index*4).padStart(2,'0');
            const before=structuredClone(w);
            const result=startScheduledWorkout(w,startReq(w,today,source+'-optional-'+index));
            assert.equal(result.status,'training_ready',JSON.stringify(result));assert.deepEqual(w,before);
            w=result.workspace;return result;
        };
        const act=(type,more={})=>{
            const result=applyScheduledWorkoutEvent(w,event(w,type,more));
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        };
        const straight=()=>{
            for(const row of w.activeWorkout.rows.filter(r=>r.kind==='working'))
                act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:1,unit:'lb'}});
        };
        let preFinish;
        const finish=()=>{
            const before=structuredClone(w);preFinish=before;act('finish');
            const snap=w.finishedWorkouts.at(-1),derived=workoutReceipts(snap);
            assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(snap))).state,snap);
            assert.deepEqual(w.finishedWorkouts,[...(before.finishedWorkouts??[]),snap]);
            assert.deepEqual(w.coachingReceipts,[...(before.coachingReceipts??[]),...derived.receipts]);
            assert.deepEqual(w.extensionReceipts,[...(before.extensionReceipts??[]),...derived.extensionReceipts]);
            assert.deepEqual(w.warmupReceipts,[...(before.warmupReceipts??[]),...derived.warmupReceipts]);
            assert.deepEqual(w.plans[0].weeks.map(wk=>wk.sessions),prescriptions);
            return {snap,receipt:derived.receipts[0],extensions:derived.extensionReceipts};
        };
        const report=receipt=>{
            const result=applyExerciseFeedback(w,{expectedWorkspaceRevision:w.revision,event:{
                id:'feedback-'+receipt.workoutId,workoutId:receipt.workoutId,slotId:receipt.identity.slotId,
                at:receipt.completedAt+1000,previousEventId:null,feedback:{fatigue:'low',discomfort:'none',preference:'neutral'}}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        };
        issue(0);straight();
        const initial=w.activeWorkout.rows.find(r=>r.kind==='extension');
        assert.ok(initial);
        act('complete',{rowId:initial.id,actual:{load:initial.target.load,reps:initial.target.repRange[0],rir:0,unit:'lb',techniqueBreakdown:true}});
        const origin=finish();
        assert.equal(amplifierExposure(origin.snap,origin.receipt).adverse,true);
        const held=index=>{
            const result=issue(index),ex=w.activeWorkout.issuance.exercises[0];
            assert.equal(ex.amplifierHold.receiptId,origin.receipt.receiptId);
            assert.deepEqual(result.reviews[0].amplifierHold,ex.amplifierHold);
            assert.equal(ex.technique,undefined);assert.equal(ex.amplifierReentry,undefined);
            straight();const done=finish();assert.equal(done.extensions.length,0);report(done.receipt);return done.receipt;
        };
        const trial=(index,previous,stop)=>{
            const result=issue(index),ex=w.activeWorkout.issuance.exercises[0];
            assert.equal(ex.amplifierHold,undefined);assert.ok(ex.technique);
            assert.equal(ex.amplifierReentry.adverseReceiptId,origin.receipt.receiptId);
            assert.deepEqual(ex.amplifierReentry.heldReceiptIds,previous.map(r=>r.receiptId));
            assert.deepEqual(result.reviews[0].amplifierReentry,ex.amplifierReentry);
            straight();const extension=w.activeWorkout.rows.find(r=>r.kind==='extension');assert.ok(extension);
            if(stop){
                const activeBefore=structuredClone(w);
                assert.equal(verifyIssuedAmplifierDecisionProvenance(w,w.activeWorkout),true);
                for(const corruption of ['reversed','missing']){
                    const invalid=structuredClone(w);
                    if(corruption==='reversed'){
                        invalid.activeWorkout.issuance.exercises[0].amplifierReentry.heldReceiptIds.reverse();
                        const replay=restoreWorkout(invalid.activeWorkout);
                        assert.equal(replay.status,'session_ready');
                        invalid.activeWorkout=replay.state;
                    }else invalid.coachingReceipts=invalid.coachingReceipts.filter(r=>r.receiptId!==previous[0].receiptId);
                    const cold=JSON.parse(JSON.stringify(invalid)),before=structuredClone(cold);
                    const refusal=applyScheduledWorkoutEvent(cold,event(cold,'complete',{rowId:extension.id,
                        actual:{load:extension.target.load,reps:extension.target.repRange[0],rir:0,unit:'lb'}}));
                    assert.equal(refusal.reason,'ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
                    assert.deepEqual(cold,before);
                    const stopped=applyScheduledWorkoutEvent(cold,event(cold,'stop_extensions',{rowId:extension.id}));
                    assert.equal(stopped.status,'training_ready',JSON.stringify(stopped).slice(0,2000));
                    assert.deepEqual(stopped.workspace.activeWorkout.rows.filter(r=>r.kind==='working'),before.activeWorkout.rows.filter(r=>r.kind==='working'));
                    const done=applyScheduledWorkoutEvent(stopped.workspace,event(stopped.workspace,'finish'));
                    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,2000));
                    const saved=done.workspace.finishedWorkouts.at(-1),derived=workoutReceipts(saved);
                    assert.deepEqual(restoreWorkout(saved).state,saved);
                    assert.deepEqual(done.workspace.finishedWorkouts.slice(0,-1),before.finishedWorkouts);
                    assert.deepEqual(done.workspace.coachingReceipts,[...before.coachingReceipts,...derived.receipts]);
                    assert.deepEqual(done.workspace.extensionReceipts,[...before.extensionReceipts,...derived.extensionReceipts]);
                    assert.ok(derived.extensionReceipts.every(r=>r.status==='skipped'&&r.actual===null&&r.stopReason==='ATHLETE_STOP'));
                    assert.equal(reviewScheduledPerformance(done.workspace).reason,'ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
                    assert.deepEqual(cold,before);
                }
                assert.deepEqual(w,activeBefore);
            }
            if(stop)act('stop_extensions',{rowId:extension.id});
            else act('complete',{rowId:extension.id,actual:{load:extension.target.load,reps:extension.target.repRange[0],rir:0,unit:'lb'}});
            return finish();
        };
        const h1=held(1),h2=held(2),stopped=trial(3,[h1,h2],true);
        assert.equal(stopped.extensions.length,1);assert.equal(stopped.extensions[0].actual,null);
        assert.equal(stopped.extensions[0].stopReason,'ATHLETE_STOP');
        assert.equal(amplifierExposure(stopped.snap,stopped.receipt).status,'not_performed');
        const h3=held(4),h4=held(5),completed=trial(6,[h3,h4],false);
        assert.equal(amplifierExposure(completed.snap,completed.receipt).status,'completed');
        const final=reviewAutomaticAmplifierHold({workspace:w,identity:completed.receipt.identity,unit:completed.receipt.unit,
            context:completed.receipt.progressionContext,asOf:completed.receipt.completedAt+1,type:'lengthened_partials'});
        assert.equal(final.status,'hold_review');assert.equal(final.hold,null);assert.equal(final.reentry,undefined);
        assert.equal(w.finishedWorkouts.length,7);assert.ok(w.plans[0].weeks.every(wk=>wk.status==='completed'));
        const saved=structuredClone(w);
        for(const snapshot of w.finishedWorkouts){
            assert.equal(verifyIssuedAmplifierDecisionProvenance(w,snapshot),true);
            assert.equal(reviewFinishedReceiptRepair(w,snapshot.workoutId).status,'receipt_repair_not_needed');
        }
        // Structural replay alone cannot establish cross-workout authority.
        const missing=structuredClone(w);
        missing.coachingReceipts=missing.coachingReceipts.filter(r=>r.receiptId!==h1.receiptId);
        assert.equal(verifyIssuedAmplifierDecisionProvenance(missing,stopped.snap),false);
        assert.equal(reviewFinishedReceiptRepair(missing,stopped.snap.workoutId).reason,'FINISHED_ISSUED_AMPLIFIER_AUTHORITY_REQUIRED');
        const forged=structuredClone(w),index=forged.finishedWorkouts.findIndex(s=>s.workoutId===stopped.snap.workoutId);
        const snapshot=forged.finishedWorkouts[index];
        snapshot.issuance.exercises[0].amplifierReentry.heldReceiptIds.reverse();
        const replay=restoreWorkout(snapshot);
        assert.equal(replay.status,'session_ready');
        forged.finishedWorkouts[index]=replay.state;
        assert.equal(verifyIssuedAmplifierDecisionProvenance(forged,replay.state),false);
        assert.equal(reviewFinishedReceiptRepair(forged,replay.state.workoutId).reason,'FINISHED_ISSUED_AMPLIFIER_AUTHORITY_REQUIRED');
        // Repair of the target's missing derived receipt remains possible.
        const targetMissing=structuredClone(w);
        targetMissing.coachingReceipts=targetMissing.coachingReceipts.filter(r=>r.workoutId!==completed.snap.workoutId);
        assert.equal(verifyIssuedAmplifierDecisionProvenance(targetMissing,completed.snap),true);
        assert.equal(reviewFinishedReceiptRepair(targetMissing,completed.snap.workoutId).status,'receipt_repair_review');
        // Future feedback edits cannot retroactively revoke the as-of decision.
        const correction=applyExerciseFeedback(w,{expectedWorkspaceRevision:w.revision,event:{
            id:'later-feedback-'+source,workoutId:h1.workoutId,slotId:h1.identity.slotId,
            at:completed.receipt.completedAt+1000,previousEventId:'feedback-'+h1.workoutId,
            feedback:{fatigue:'high',discomfort:'none',preference:'neutral'}}});
        assert.equal(correction.status,'training_ready',JSON.stringify(correction));
        assert.equal(verifyIssuedAmplifierDecisionProvenance(correction.workspace,stopped.snap),true);
        const readOnlyHistory=workspace=>createBrowserTrainingController({read:async()=>structuredClone(workspace),
            compareAndSwap:async()=>{throw Error('History must never write');}}).readHistory();
        const history=await readOnlyHistory(w);
        assert.equal(history.status,'training_history_ready',JSON.stringify(history).slice(0,1000));
        assert.equal(history.workouts.length,7);
        const badHistory=await readOnlyHistory(forged);
        assert.equal(badHistory.reason,'ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
        assert.equal(reviewScheduledPerformance(w).status,'performance_review');
        assert.equal(reviewScheduledPerformance(forged).reason,'ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
        assert.equal(reviewScheduledPerformance(missing).reason,'ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
        // Actual completion must survive an unrelated invalid history
        // projection. Replay an actual final workout's command sequence
        // from the original pre-finish workspace, with a forged predecessor.
        const badProgressBefore=structuredClone(preFinish);
        badProgressBefore.finishedWorkouts[index]=structuredClone(replay.state);
        const damagedBefore=structuredClone(badProgressBefore);
        const savedActual=applyScheduledWorkoutEvent(badProgressBefore,event(badProgressBefore,'finish'));
        assert.equal(savedActual.status,'training_ready',JSON.stringify(savedActual).slice(0,2000));
        assert.deepEqual(savedActual.workspace.finishedWorkouts.at(-1),completed.snap);
        assert.deepEqual(savedActual.workspace.finishedWorkouts.slice(0,-1),damagedBefore.finishedWorkouts);
        assert.deepEqual(savedActual.workspace.coachingReceipts,[...damagedBefore.coachingReceipts,completed.receipt]);
        assert.deepEqual(badProgressBefore,damagedBefore);
        assert.equal(reviewScheduledPerformance(savedActual.workspace).reason,'ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
        if(source==='authored'){
            const {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup}=await import('./workspace-backup.mjs');
            const password='issued amplifier provenance acceptance';
            const backup=await createEncryptedWorkspaceBackup(correction.workspace,password);
            assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup).slice(0,2000));
            assert.equal((await verifyEncryptedWorkspaceBackup(backup.backup,password)).status,'encrypted_backup_verified');
            const refused=await createEncryptedWorkspaceBackup(forged,password);
            assert.equal(refused.reason,'BACKUP_HISTORY_REVIEW_REQUIRED');
            assert.equal(refused.detail.reviewed.reason,'FINISHED_ISSUED_AMPLIFIER_AUTHORITY_REQUIRED');
            const destination={revision:0,plans:[]},safety=await createEncryptedWorkspaceBackup(destination,password);
            assert.equal(safety.status,'encrypted_backup_ready');
            const reviewed=await reviewWorkspaceRestore(destination,backup.backup,password);
            assert.equal(reviewed.status,'workspace_restore_review',JSON.stringify(reviewed).slice(0,2000));
            let restored=structuredClone(destination);
            const result=await restoreWorkspaceBackup({read:async()=>structuredClone(restored),compareAndSwapRestore:async(expected,next)=>{
                if(expected.revision!==restored.revision||expected.fingerprint!==await fingerprint(restored))return false;
                restored=structuredClone(next);return true;
            }},{backup:backup.backup,password,review:reviewed,approval:{accepted:true,fingerprint:reviewed.approvalFingerprint},
                safetyBackup:safety.backup,safetyPassword:password});
            assert.equal(result.status,'workspace_restored',JSON.stringify(result).slice(0,2000));
            for(const k of ['plans','finishedWorkouts','coachingReceipts','extensionReceipts','warmupReceipts','exerciseFeedbackEvents'])
                assert.deepEqual(restored[k],correction.workspace[k]);
            const cold=JSON.parse(JSON.stringify(restored));
            assert.ok(cold.finishedWorkouts.every(s=>verifyIssuedAmplifierDecisionProvenance(cold,s)));
            const coldHistory=await readOnlyHistory(cold);
            assert.equal(coldHistory.status,'training_history_ready');assert.equal(coldHistory.workouts.length,7);
            console.log('M3E_ISSUED_AMPLIFIER_BACKUP_PROVENANCE',JSON.stringify({actual:true,workouts:7,validHistory:true,
                forgedHistoryRefused:true,forgedBackupRefused:true,encryptedVerified:true,safetyCopy:true,actualRestore:true,
                exactCollections:true,coldHistory:true,originalAsOf:true,immutable:true}));
        }
        assert.deepEqual(w,saved);
    }
    console.log('M3E_ACTIVE_AMPLIFIER_AUTHORITY',JSON.stringify({actual:true,sources:3,forgedColdRefused:true,missingHeldRefused:true,
        explicitStopAllowed:true,actualCompletionAllowed:true,noInventedActuals:true,immutablePredecessors:true,invalidProgressWithheld:true}));
    console.log('M3E_AMPLIFIER_PROGRESS_AUTHORITY',JSON.stringify({actual:true,workouts:21,validProgress:true,forgedProgressRefused:true,
        missingHeldRefused:true,completionPreserved:true,exactActuals:true,immutablePredecessors:true}));
    console.log('M3E_ISSUED_AMPLIFIER_PROVENANCE',JSON.stringify({actual:true,workouts:21,allSources:true,validHistory:true,missingHeldRefused:true,
        structuralForgeryRefused:true,repairRefused:true,targetReceiptRepairAllowed:true,laterFeedbackAsOf:true,immutable:true}));
    console.log('M3E_SCHEDULED_AUTHORED_AMPLIFIER_REENTRY',JSON.stringify({actual:true,sources:['automatic','authored','manual'],workouts:21,exactAdverseOrigin:true,exactReview:true,
        stoppedRetained:true,noInventedActual:true,twoFreshHeld:true,completedRetrialClears:true,immutablePrescriptions:true,
        immutableReceipts:true,coldReplay:true,terminalCalendar:true}));
});

test('scheduled short-session multi-focus preserves proportional direct dose and full next exposure',()=>{
    const {w,catalog}=busyPlan(),p=w.plans[0];
    p.preferences.focus=['biceps','triceps'];p.preferences.includeWarmups=false;
    for(const wk of p.weeks){
        wk.sessions[0].exercises[1].sets=3;
        wk.sessions[0].exercises[2].sets=5;
    }
    const session=p.weeks[0].sessions[0],original=structuredClone(w);
    const review=reviewShortSession({session,catalog,focus:p.preferences.focus,maximumMinutes:30});
    assert.equal(review.status,'short_session_review',JSON.stringify(review));
    assert.deepEqual(review.selections.map(x=>x.selectedSets),[3,2,4]);
    assert.equal(review.estimatedSeconds,1710);assert.equal(review.omittedSets,2);
    assert.ok(review.selections.every(x=>x.selectedSets>=2));
    const req=startReq(w);req.shortSession={catalog,maximumMinutes:30,accepted:true,review};
    const altered=structuredClone(req);altered.shortSession.review.selections[1].selectedSets=3;
    altered.shortSession.review.selections[2].selectedSets=3;
    assert.equal(startScheduledWorkout(w,altered).reason,'EXACT_SHORT_SESSION_REVIEW_REQUIRED');
    const started=startScheduledWorkout(w,req);
    assert.equal(started.status,'training_ready',JSON.stringify(started));assert.deepEqual(w,original);
    let current=started.workspace;
    assert.deepEqual(current.plans[0].weeks[0].sessions,p.weeks[0].sessions);
    const omissions=current.activeWorkout.rows.filter(r=>r.omissionReason==='TIME_LIMIT');
    assert.equal(omissions.length,2);assert.ok(omissions.every(r=>r.actual===null&&r.status==='skipped'));
    assert.deepEqual(omissions.map(r=>[r.identity.slotId,r.position]),[['upper:curl',3],['upper:pushdown',5]]);
    while(current.activeWorkout.rows.some(r=>r.status==='pending')){
        const row=current.activeWorkout.rows.find(r=>r.status==='pending');
        const result=applyScheduledWorkoutEvent(current,event(current,'complete',{rowId:row.id,
            actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}}));
        assert.equal(result.status,'training_ready',JSON.stringify(result));current=result.workspace;
    }
    const finished=applyScheduledWorkoutEvent(current,event(current,'finish'));
    assert.equal(finished.status,'training_ready',JSON.stringify(finished));current=finished.workspace;
    const snapshot=current.finishedWorkouts[0],receipts=workoutReceipts(snapshot);
    assert.deepEqual(current.coachingReceipts,receipts.receipts);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(snapshot))).state,snapshot);
    assert.deepEqual(current.coachingReceipts.map(r=>r.sets.filter(s=>s.status==='performed').length),[3,2,4]);
    assert.ok(current.coachingReceipts.slice(1).every(r=>r.shortened===true&&r.timeLimitedSession===true));
    assert.deepEqual(current.plans[0].weeks[0].sessions,p.weeks[0].sessions);
    const lower=startScheduledWorkout(current,startReq(current,'2026-12-03','multi-focus-lower'));
    assert.equal(lower.status,'training_ready',JSON.stringify(lower));
    current=complete(lower.workspace).result.workspace;
    const predecessor=structuredClone(current);
    const next=startScheduledWorkout(current,startReq(current,'2026-12-06','multi-focus-full'));
    assert.equal(next.status,'training_ready',JSON.stringify(next));
    for(const [slot,count] of [['upper:curl',3],['upper:pushdown',5]]){
        const rows=next.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===slot&&r.kind==='working');
        assert.equal(rows.length,count);assert.ok(rows.every(r=>r.status==='pending'&&r.target.load===40));
        assert.equal(next.reviews.find(r=>r.slotId===slot).reason,'HOLD_AFTER_TIME_LIMITED_EXPOSURE');
    }
    assert.deepEqual(current,predecessor);
    assert.deepEqual(next.workspace.finishedWorkouts,predecessor.finishedWorkouts);
    assert.deepEqual(next.workspace.coachingReceipts,predecessor.coachingReceipts);
    console.log('M3E_SHORT_MULTI_FOCUS_BALANCE',JSON.stringify({actual:true,planned:[3,3,5],retained:[3,2,4],estimatedSeconds:1710,
        protectedStrength:true,balancedDirectDose:true,noSingleton:true,exactReview:true,actualOmissions:true,
        exactReceipts:true,fullNextDose:true,heldLoad:true,coldReplay:true,immutable:true}));
});

test('scheduled short-session multi-focus recovers coverage when an expensive duplicate crowds out a muscle',()=>{
    const {w,catalog}=busyPlan(),p=w.plans[0];
    p.preferences.focus=['biceps','triceps'];p.preferences.includeWarmups=false;
    for(const wk of p.weeks){
        const session=wk.sessions[0],curl=session.exercises[1],push=session.exercises[2];
        curl.sets=3;push.sets=3;
        const expensive={...structuredClone(curl),slotId:'upper:expensive-curl',setupSeconds:500};
        session.exercises.splice(1,0,expensive);
    }
    const original=structuredClone(w),session=p.weeks[0].sessions[0];
    const review=reviewShortSession({session,catalog,focus:p.preferences.focus,maximumMinutes:30});
    assert.equal(review.status,'short_session_review',JSON.stringify(review));
    assert.deepEqual(review.selections.map(x=>x.selectedSets),[3,0,3,3]);
    assert.equal(review.estimatedSeconds,1710);assert.equal(review.omittedSets,3);
    assert.deepEqual(w,original);
    const req=startReq(w);req.shortSession={catalog,maximumMinutes:30,accepted:true,review};
    const started=startScheduledWorkout(w,req);
    assert.equal(started.status,'training_ready',JSON.stringify(started));
    let current=started.workspace;
    const omitted=current.activeWorkout.rows.filter(r=>r.omissionReason==='TIME_LIMIT');
    assert.equal(omitted.length,3);assert.ok(omitted.every(r=>r.identity.slotId==='upper:expensive-curl'&&r.status==='skipped'&&r.actual===null));
    for(const row of current.activeWorkout.rows.filter(r=>r.status==='pending')){
        const result=applyScheduledWorkoutEvent(current,event(current,'complete',{rowId:row.id,
            actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}}));
        assert.equal(result.status,'training_ready',JSON.stringify(result));current=result.workspace;
    }
    const done=applyScheduledWorkoutEvent(current,event(current,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done));current=done.workspace;
    const snapshot=current.finishedWorkouts[0],derived=workoutReceipts(snapshot);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(snapshot))).state,snapshot);
    assert.deepEqual(current.coachingReceipts,derived.receipts);
    assert.deepEqual(current.coachingReceipts.map(r=>r.sets.filter(s=>s.status==='performed').length),[3,0,3,3]);
    assert.ok(current.coachingReceipts[1].sets.every(r=>r.status==='skipped'&&r.omissionReason==='TIME_LIMIT'&&!Object.hasOwn(r,'reps')));
    assert.deepEqual(current.plans[0].weeks.map(w=>w.sessions),p.weeks.map(w=>w.sessions));
    const lower=startScheduledWorkout(current,startReq(current,'2026-12-03','coverage-lower'));
    assert.equal(lower.status,'training_ready',JSON.stringify(lower));
    current=complete(lower.workspace).result.workspace;
    const before=structuredClone(current),next=startScheduledWorkout(current,startReq(current,'2026-12-06','coverage-full'));
    assert.equal(next.status,'training_ready',JSON.stringify(next));
    const full=next.workspace.activeWorkout.rows.filter(r=>r.kind==='working');
    assert.equal(full.length,12);assert.ok(full.every(r=>r.status==='pending'&&r.target.load===40));
    assert.equal(next.reviews.find(r=>r.slotId==='upper:expensive-curl').reason,'HOLD_AFTER_TIME_LIMITED_EXPOSURE');
    assert.deepEqual(current,before);assert.deepEqual(next.workspace.finishedWorkouts,before.finishedWorkouts);
    assert.deepEqual(next.workspace.coachingReceipts,before.coachingReceipts);assert.deepEqual(w,original);
    console.log('M3E_SHORT_FOCUS_COVERAGE',JSON.stringify({actual:true,planned:[3,3,3,3],retained:[3,0,3,3],estimatedSeconds:1710,
        bothFocusCovered:true,protectedStrength:true,duplicateOmitted:true,noInventedActuals:true,
        exactReceipts:true,fullNextDose:true,heldLoad:true,coldReplay:true,immutable:true}));
});


test('scheduled reduced ordinary dose holds exact receipt loads before clean earned progression',()=>{
    for(const method of ['double','dynamic','linear','ladder']){
        const w=setup(),p=w.plans[0];p.preferences.includeWarmups=false;
        p.weeks=[1,2,3].map(n=>{
            const v=week(n);v.sessions=v.sessions.slice(0,1);
            const e=v.sessions[0].exercises[0];e.sets=n===1?4:2;
            e.prescription.progressionMethod=method;
            if(n>1)e.prescription.reps=[10,12];
            return v;
        });
        delete p.calendar;
        const calendar=initializeCalendar(p);assert.equal(calendar.status,'calendar_ready',JSON.stringify(calendar));p.calendar=calendar.calendar;
        const original=structuredClone(w);
        const request=(state,date,id,first=false)=>{
            const q=startReq(state,date,id);
            if(!first)delete q.equipment[0].calibrationLoad;
            return q;
        };
        const issue=(state,date,id,first=false)=>{
            const q=request(state,date,id,first),r=startScheduledWorkout(state,q);
            assert.equal(r.status,'training_ready',JSON.stringify({method,reason:r.reason,detail:r.detail}));return r;
        };
        const log=(state,loads,rir)=>{
            assert.equal(state.activeWorkout.rows.length,loads.length);
            for(const [i,row] of state.activeWorkout.rows.entries()){
                const x=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId:row.id,
                    actual:{load:loads[i],reps:12,rir,unit:'lb'}}));
                assert.equal(x.status,'training_ready',JSON.stringify({method,reason:x.reason,detail:x.detail}));state=x.workspace;
            }
            const done=applyScheduledWorkoutEvent(state,event(state,'finish'));
            assert.equal(done.status,'training_ready',JSON.stringify(done));return done.workspace;
        };
        const initialLoads=method==='dynamic'?[40,35,30,25]:[40,40,40,40];
        const first=log(issue(w,'2026-12-01','reduced-source-'+method,true).workspace,initialLoads,2);
        const firstReceipt=first.coachingReceipts[0],firstBefore=structuredClone(first);
        const second=issue(first,'2026-12-08','reduced-hold-'+method);
        assert.equal(second.reviews[0].reason,'PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD');
        assert.equal(second.reviews[0].referenceId,firstReceipt.receiptId);
        assert.equal(second.reviews[0].performanceReference.actualSets.length,4);
        assert.deepEqual(second.workspace.activeWorkout.rows.map(r=>[r.issuedTarget.load,r.issuedTarget.reps]),initialLoads.slice(0,2).map(load=>[load,10]));
        assert.deepEqual(restoreWorkout(second.workspace.activeWorkout).state,second.workspace.activeWorkout);
        assert.deepEqual(first,firstBefore);
        const held=log(second.workspace,initialLoads.slice(0,2),4);
        const before=structuredClone(held),third=issue(held,'2026-12-15','reduced-earned-'+method);
        assert.equal(third.reviews[0].referenceId,held.coachingReceipts[1].receiptId);
        assert.deepEqual(third.workspace.activeWorkout.rows.map(r=>r.issuedTarget.load),initialLoads.slice(0,2).map(load=>load+2.5));
        const finished=log(third.workspace,initialLoads.slice(0,2).map(load=>load+2.5),2);
        assert.equal(finished.finishedWorkouts.length,3);assert.equal(finished.coachingReceipts.length,3);
        assert.deepEqual(finished.coachingReceipts.slice(0,2),held.coachingReceipts);
        assert.deepEqual(finished.finishedWorkouts.slice(0,2),held.finishedWorkouts);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(finished.finishedWorkouts[2]))).state,finished.finishedWorkouts[2]);
        assert.deepEqual(held,before);assert.deepEqual(w,original);
        const bad=log(issue(w,'2026-12-01','reduced-adverse-'+method,true).workspace,initialLoads,0);
        const refused=startScheduledWorkout(bad,request(bad,'2026-12-08','reduced-refused-'+method));
        assert.equal(refused.status,'training_unresolved');assert.equal(refused.reason,'LOAD_REVIEW_REQUIRED');
        assert.equal(refused.detail.reviewed.reason,'FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED');
        console.log('M3E_SCHEDULED_REDUCED_DOSE_CONTINUITY',JSON.stringify({method,workouts:3,sets:8,receipts:3,
            heldLoads:initialLoads.slice(0,2),earnedLoads:initialLoads.slice(0,2).map(load=>load+2.5),
            exactFirstReference:true,exactSecondReference:true,unsafeRefused:true,coldReplay:true,immutable:true}));
    }
});


test('short sessions use verified alternating timing without reducing paired dose',()=>{
    const w=setup(),p=w.plans[0],a=exercise('upper:curl','db_curl'),b=exercise('upper:triceps','overhead_cable_triceps'),
        c=exercise('upper:delts','db_lateral_raise');
    p.preferences={allowSupersets:true,includeWarmups:false,focus:['side_delts']};
    for(const e of [a,b,c])e.sets=4;
    const schedule=compilePairSchedule({activeSeconds:35,restSeconds:90},{activeSeconds:35,restSeconds:90},4,10);
    assert.equal(schedule.savedSeconds,365);
    for(const wk of p.weeks){
        wk.sessions[0].exercises=structuredClone([a,b,c]);
        wk.sessions[0].executionGroups=[{id:'short-pair',kind:'superset',dayId:'upper',optionIds:[a.slotId,b.slotId],schedule:structuredClone(schedule)}];
    }
    const session=p.weeks[0].sessions[0],before=structuredClone(w);
    const preview=reviewShortSession({session,catalog:EXERCISES,focus:p.preferences.focus,maximumMinutes:20});
    assert.equal(preview.status,'short_session_review',JSON.stringify(preview));
    assert.equal(preview.pairSavedSeconds,365);assert.equal(preview.originalSeconds,1420);assert.equal(preview.estimatedSeconds,1170);
    assert.deepEqual(preview.selections.map(x=>x.selectedSets),[4,4,2]);assert.equal(preview.omittedSets,2);
    const seq=structuredClone(session);seq.executionGroups[0].kind='ordered_sequence';seq.executionGroups[0].schedule=null;
    assert.equal(reviewShortSession({session:seq,catalog:EXERCISES,maximumMinutes:20}).reason,'PROTECTED_WORK_EXCEEDS_TIME_BUDGET');
    const forged=structuredClone(session);forged.executionGroups[0].schedule.savedSeconds++;
    assert.equal(reviewShortSession({session:forged,catalog:EXERCISES,maximumMinutes:20}).reason,'SHORT_SESSION_PAIR_SCHEDULE_REVIEW_REQUIRED');
    const req=startReq(w);req.shortSession={catalog:EXERCISES,maximumMinutes:20,accepted:true,review:preview};
    const tampered=structuredClone(req);tampered.shortSession.review.pairSavedSeconds++;
    assert.equal(startScheduledWorkout(w,tampered).reason,'EXACT_SHORT_SESSION_REVIEW_REQUIRED');
    const started=startScheduledWorkout(w,req);assert.equal(started.status,'training_ready',JSON.stringify(started));
    let state=started.workspace;
    const active=state.activeWorkout,group=active.executionGroups[0];
    assert.equal(group.rowIds.length,8);
    assert.deepEqual(group.rowIds.map(id=>active.rows.find(r=>r.id===id).identity.slotId),Array.from({length:4},()=>[a.slotId,b.slotId]).flat());
    const omissions=active.rows.filter(r=>r.omissionReason==='TIME_LIMIT');
    assert.equal(omissions.length,2);assert.ok(omissions.every(r=>r.identity.slotId===c.slotId&&!r.actual));
    assert.deepEqual(restoreWorkout(active).state,active);
    for(const rowId of [...group.rowIds,...active.rows.filter(r=>r.identity.slotId===c.slotId&&r.status==='pending').map(r=>r.id)]){
        const row=state.activeWorkout.rows.find(r=>r.id===rowId);
        const next=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId,actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}}));
        assert.equal(next.status,'training_ready',JSON.stringify(next));state=next.workspace;
    }
    const done=applyScheduledWorkoutEvent(state,event(state,'finish'));assert.equal(done.status,'training_ready',JSON.stringify(done));
    const finished=done.workspace;
    assert.equal(finished.coachingReceipts.length,3);
    for(const slotId of [a.slotId,b.slotId]){
        const receipt=finished.coachingReceipts.find(r=>r.identity.slotId===slotId);
        assert.equal(receipt.sets.length,4);assert.ok(receipt.sets.every(r=>r.status==='performed'));assert.equal(receipt.shortened,undefined);
    }
    const third=finished.coachingReceipts.find(r=>r.identity.slotId===c.slotId);
    assert.equal(third.shortened,true);assert.equal(third.sets.filter(r=>r.status==='skipped').length,2);
    assert.deepEqual(restoreWorkout(finished.finishedWorkouts[0]).state,finished.finishedWorkouts[0]);
    assert.deepEqual(finished.plans[0].weeks.map(w=>w.sessions),p.weeks.map(w=>w.sessions));assert.deepEqual(w,before);
    console.log('M3E_SHORT_VERIFIED_SUPERSET_TIMING',JSON.stringify({actual:true,pairSavedSeconds:365,originalSeconds:1420,estimatedSeconds:1170,
        retainedSets:10,omittedSets:2,pairedSets:8,receipts:3,exactAlternation:true,forgedRefused:true,sequenceSerial:true,coldReplay:true,immutable:true}));
});

test('clean reduced-dose harder demand can transfer only to a conservative registered load',()=>{
    const w=setup(),p=w.plans[0];p.preferences.includeWarmups=false;
    p.weeks=[1,2].map(n=>{const v=week(n);v.sessions=v.sessions.slice(0,1);
        const e=v.sessions[0].exercises[0];e.sets=n===1?4:2;e.prescription.reps=n===1?[8,12]:[12,15];return v;});
    delete p.calendar;p.calendar=initializeCalendar(p).calendar;
    let a=startScheduledWorkout(w,startReq(w)).workspace;
    for(const row of a.activeWorkout.rows){
        const logged=applyScheduledWorkoutEvent(a,event(a,'complete',{rowId:row.id,actual:{load:40,reps:8,rir:2,unit:'lb'}}));
        assert.equal(logged.status,'training_ready');a=logged.workspace;
    }
    a=applyScheduledWorkoutEvent(a,event(a,'finish')).workspace;
    const before=structuredClone(a),q=startReq(a,'2026-12-08','harder-reduced-dose');delete q.equipment[0].calibrationLoad;
    const next=startScheduledWorkout(a,q);assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.equal(next.reviews[0].reason,'CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD');
    assert.equal(next.reviews[0].referenceId,a.coachingReceipts[0].receiptId);
    assert.deepEqual(next.workspace.activeWorkout.rows.map(r=>[r.issuedTarget.load,r.issuedTarget.reps]),[[35,12],[35,12]]);
    assert.deepEqual(a,before);
    console.log('M3E_REDUCED_DOSE_HARDER_DEMAND',JSON.stringify({actual:true,priorSets:4,nextSets:2,priorLoad:40,nextLoad:35,exactReference:true,immutable:true}));
});


test('complete retained visit in a short session supports a smaller saved dose without earning load',()=>{
    const {w,catalog}=busyPlan(),p=w.plans[0],slot='upper:curl';
    p.preferences.includeWarmups=false;
    for(const wk of p.weeks)wk.sessions=wk.sessions.slice(0,1);
    p.weeks[1].sessions[0].exercises.find(e=>e.slotId===slot).sets=2;
    delete p.calendar;
    const calendar=initializeCalendar(p);assert.equal(calendar.status,'calendar_ready');p.calendar=calendar.calendar;
    const session=p.weeks[0].sessions[0],preview=reviewShortSession({session,catalog,focus:p.preferences.focus,maximumMinutes:30});
    assert.deepEqual(preview.selections.map(r=>r.selectedSets),[3,4,2]);
    const req=startReq(w);req.shortSession={catalog,maximumMinutes:30,accepted:true,review:preview};
    const issued=startScheduledWorkout(w,req);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    let state=issued.workspace;
    for(const row of state.activeWorkout.rows.filter(r=>r.status==='pending')){
        const logged=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId:row.id,
            actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged));state=logged.workspace;
    }
    const finished=applyScheduledWorkoutEvent(state,event(state,'finish'));
    assert.equal(finished.status,'training_ready',JSON.stringify(finished));state=finished.workspace;
    const receipt=state.coachingReceipts.find(r=>r.identity.slotId===slot);
    assert.equal(receipt.timeLimitedSession,true);assert.equal(receipt.shortened,undefined);
    assert.equal(receipt.sets.length,4);assert.ok(receipt.sets.every(r=>r.status==='performed'&&r.load===40));
    const before=structuredClone(state),q=startReq(state,'2026-12-08','retained-reduced-dose');
    const next=startScheduledWorkout(state,q);assert.equal(next.status,'training_ready',JSON.stringify(next));
    const review=next.reviews.find(r=>r.slotId===slot);
    assert.equal(review.reason,'PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD');assert.equal(review.referenceId,receipt.receiptId);
    assert.deepEqual(next.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===slot).map(r=>r.issuedTarget.load),[40,40]);
    assert.deepEqual(restoreWorkout(next.workspace.activeWorkout).state,next.workspace.activeWorkout);
    const held=state.plans[0].weeks[1].sessions[0].exercises.find(e=>e.slotId===slot);
    const harder=structuredClone(state);harder.plans[0].weeks[1].sessions[0].exercises.find(e=>e.slotId===slot).prescription.reps=[20,25];
    const refused=startScheduledWorkout(harder,startReq(harder,'2026-12-08','retained-harder'));
    assert.equal(refused.status,'training_unresolved');assert.equal(refused.detail.reviewed.reason,'FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED');
    assert.equal(held.sets,2);assert.deepEqual(state,before);
    console.log('M3E_COMPLETE_SHORT_VISIT_REDUCED_DOSE',JSON.stringify({actual:true,sourceSets:4,retainedSets:2,heldLoad:40,
        siblingOmissions:2,exactReference:true,harderDemandRefused:true,coldReplay:true,immutable:true}));
});


test('scheduled reduced bodyweight ladder holds zero added load then earns a rep without external load',()=>{
    const w=setup(),p=w.plans[0];p.preferences.includeWarmups=false;p.preferences.allowBodyweight=true;
    p.weeks=[1,2,3].map(n=>{
        const v=week(n);v.sessions=v.sessions.slice(0,1);
        const e=v.sessions[0].exercises[0];e.exerciseId='bodyweight_crunch';e.slotId='upper:crunch';e.sets=n===1?4:2;
        e.prescription.loadingMode='bodyweight';e.prescription.progressionMethod='ladder';
        e.prescription.reps=n===1?[8,12]:[10,15];return v;
    });
    delete p.calendar;const calendar=initializeCalendar(p);assert.equal(calendar.status,'calendar_ready');p.calendar=calendar.calendar;
    const original=structuredClone(w);
    const request=(state,date,id)=>{const q=startReq(state,date,id);
        q.equipment[0].inventory={kind:'exact',unit:'lb',loads:[0]};q.equipment[0].calibrationLoad=0;return q;};
    const finish=(state,reps,rir)=>{
        for(const row of state.activeWorkout.rows){
            const result=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId:row.id,actual:{load:0,reps,rir,unit:'lb'}}));
            assert.equal(result.status,'training_ready',JSON.stringify(result));state=result.workspace;
        }
        const result=applyScheduledWorkoutEvent(state,event(state,'finish'));
        assert.equal(result.status,'training_ready',JSON.stringify(result));return result.workspace;
    };
    const start=startScheduledWorkout(w,request(w,'2026-12-01','bw-source'));
    assert.equal(start.status,'training_ready',JSON.stringify(start));const first=finish(start.workspace,12,2);
    const before=structuredClone(first),q=request(first,'2026-12-08','bw-hold');
    const held=startScheduledWorkout(first,q);assert.equal(held.status,'training_ready',JSON.stringify(held));
    assert.equal(held.reviews[0].reason,'PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD');
    assert.equal(held.reviews[0].referenceId,first.coachingReceipts[0].receiptId);
    assert.deepEqual(held.workspace.activeWorkout.rows.map(r=>[r.issuedTarget.load,r.issuedTarget.reps]),[[0,10],[0,10]]);
    assert.deepEqual(restoreWorkout(held.workspace.activeWorkout).state,held.workspace.activeWorkout);
    const second=finish(held.workspace,12,3);
    const earned=startScheduledWorkout(second,request(second,'2026-12-15','bw-earned'));
    assert.equal(earned.status,'training_ready',JSON.stringify(earned));assert.equal(earned.reviews[0].referenceId,second.coachingReceipts[1].receiptId);
    assert.deepEqual(earned.workspace.activeWorkout.rows.map(r=>[r.issuedTarget.load,r.issuedTarget.reps]),[[0,13],[0,13]]);
    const third=finish(earned.workspace,13,2);
    assert.equal(third.coachingReceipts.length,3);assert.deepEqual(third.coachingReceipts.slice(0,2),second.coachingReceipts);
    assert.deepEqual(third.finishedWorkouts.slice(0,2),second.finishedWorkouts);
    assert.deepEqual(restoreWorkout(third.finishedWorkouts[2]).state,third.finishedWorkouts[2]);
    const adverse=finish(startScheduledWorkout(w,request(w,'2026-12-01','bw-adverse')).workspace,12,0);
    const bad=startScheduledWorkout(adverse,request(adverse,'2026-12-08','bw-refused'));
    assert.equal(bad.status,'training_unresolved');assert.equal(bad.detail.reviewed.reason,'FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED');
    const harder=structuredClone(first);harder.plans[0].weeks[1].sessions[0].exercises[0].prescription.reps=[20,25];
    assert.equal(startScheduledWorkout(harder,request(harder,'2026-12-08','bw-harder')).detail.reviewed.reason,'FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED');
    const mixed=structuredClone(q);mixed.equipment[0].inventory.loads=[0,5];
    assert.equal(startScheduledWorkout(first,mixed).status,'training_unresolved');
    assert.deepEqual(first,before);assert.deepEqual(w,original);
    console.log('M3E_BODYWEIGHT_REDUCED_DOSE_LADDER',JSON.stringify({actual:true,workouts:3,sets:8,receipts:3,zeroAddedLoad:true,
        heldReps:10,earnedReps:13,exactReferences:2,adverseRefused:true,harderRefused:true,mixedStockRefused:true,coldReplay:true,immutable:true}));
});


test('shortened bodyweight ladder retains actual positions only at a smaller saved dose',()=>{
    const {w,catalog}=busyPlan(),p=w.plans[0],slot='upper:crunch';p.preferences.includeWarmups=false;p.preferences.allowBodyweight=true;
    for(const [i,wk] of p.weeks.entries()){
        wk.sessions=wk.sessions.slice(0,1);
        const e=wk.sessions[0].exercises[2];e.slotId=slot;e.exerciseId='bodyweight_crunch';e.sets=i===0?4:2;
        e.prescription.loadingMode='bodyweight';e.prescription.progressionMethod='ladder';
        if(i===1)e.prescription.reps=[10,15];
    }
    catalog[2]={id:'bodyweight_crunch',muscles:{core:{credit:1}}};
    delete p.calendar;const calendar=initializeCalendar(p);assert.equal(calendar.status,'calendar_ready');p.calendar=calendar.calendar;
    const request=(state,date,id)=>{const q=startReq(state,date,id),b=q.equipment.find(x=>x.slotId===slot);
        b.inventory={kind:'exact',unit:'lb',loads:[0]};b.calibrationLoad=0;return q;};
    const short=request(w,'2026-12-01','short-bw-source'),preview=reviewShortSession({session:p.weeks[0].sessions[0],catalog,focus:p.preferences.focus,maximumMinutes:30});
    assert.deepEqual(preview.selections.map(x=>x.selectedSets),[3,4,2]);
    short.shortSession={catalog,maximumMinutes:30,accepted:true,review:preview};
    const first=startScheduledWorkout(w,short);assert.equal(first.status,'training_ready',JSON.stringify(first));
    let state=first.workspace;
    for(const row of state.activeWorkout.rows.filter(r=>r.status==='pending')){
        const logged=applyScheduledWorkoutEvent(state,event(state,'complete',{rowId:row.id,
            actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged));state=logged.workspace;
    }
    const finished=applyScheduledWorkoutEvent(state,event(state,'finish'));assert.equal(finished.status,'training_ready',JSON.stringify(finished));
    state=finished.workspace;const receipt=state.coachingReceipts.find(r=>r.identity.slotId===slot),before=structuredClone(state);
    assert.equal(receipt.shortened,true);
    assert.deepEqual(receipt.sets.filter(s=>s.status==='performed').map(s=>[s.position,s.load]),[[1,0],[2,0]]);
    assert.deepEqual(receipt.sets.filter(s=>s.status==='skipped').map(s=>[s.position,s.issuedLoad,s.omissionReason]),[[3,0,'TIME_LIMIT'],[4,0,'TIME_LIMIT']]);
    const next=request(state,'2026-12-08','short-bw-held'),held=startScheduledWorkout(state,next);
    assert.equal(held.status,'training_ready',JSON.stringify(held));
    const review=held.reviews.find(r=>r.slotId===slot);
    assert.equal(review.reason,'SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD');assert.equal(review.referenceId,receipt.receiptId);
    assert.deepEqual(review.shortOmissionReference,{receiptId:receipt.receiptId,observedPositions:[1,2],omittedPositions:[3,4]});
    assert.deepEqual(held.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===slot).map(r=>[r.issuedTarget.load,r.issuedTarget.reps]),[[0,10],[0,10]]);
    assert.deepEqual(restoreWorkout(held.workspace.activeWorkout).state,held.workspace.activeWorkout);
    const tooMany=structuredClone(state);tooMany.plans[0].weeks[1].sessions[0].exercises[2].sets=3;
    assert.equal(startScheduledWorkout(tooMany,request(tooMany,'2026-12-08','short-bw-extra')).detail.reviewed.reason,'SHORT_EXPOSURE_CHANGED_CAPACITY_REVIEW_REQUIRED');
    const harder=structuredClone(state);harder.plans[0].weeks[1].sessions[0].exercises[2].prescription.reps=[20,25];
    assert.equal(startScheduledWorkout(harder,request(harder,'2026-12-08','short-bw-hard')).detail.reviewed.reason,'SHORT_EXPOSURE_CHANGED_CAPACITY_REVIEW_REQUIRED');
    const missing=structuredClone(state);missing.finishedWorkouts=[];
    assert.notEqual(startScheduledWorkout(missing,request(missing,'2026-12-08','short-bw-missing')).status,'training_ready');
    assert.deepEqual(state,before);
    const done=complete(held.workspace).result.workspace;
    assert.equal(done.finishedWorkouts.length,2);assert.deepEqual(done.coachingReceipts.slice(0,3),before.coachingReceipts);
    assert.deepEqual(restoreWorkout(done.finishedWorkouts[1]).state,done.finishedWorkouts[1]);
    console.log('M3E_SHORT_BODYWEIGHT_REDUCED_DOSE',JSON.stringify({actual:true,sourcePerformed:2,sourceOmitted:2,nextSets:2,
        zeroAddedLoad:true,nextReps:10,exactReference:true,extraPositionRefused:true,harderRefused:true,missingSnapshotRefused:true,coldReplay:true,immutable:true}));
});


test('Level workspace authority rejects forged stock and commits only one exact reviewed event',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding}=await import('./gym-registry.mjs');
    const initial=setup(),gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],
        stocks:[{id:'rack',label:'rack',inventory:{kind:'exact',unit:'lb',loads:[20,30,40,50]}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const request={operationId:'gym-level',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const registry=await reviewGymRegistryUpdate(initial,request);assert.equal(registry.status,'gym_registry_review');
    const w=(await applyGymRegistryUpdate(initial,{request,review:registry,approval:{accepted:true,fingerprint:registry.approvalFingerprint}})).workspace;
    const start=startReq(w),binding=reviewGymBinding(w,{slotId:'upper:curl',exerciseId:'db_curl'});
    start.equipment=[{...binding.binding,calibrationLoad:40}];
    const issued=startScheduledWorkout(w,start);assert.equal(issued.status,'training_ready');
    const base=issued.workspace,before=structuredClone(base),state=base.activeWorkout;
    const q={expectedWorkspaceRevision:base.revision,expectedRevision:state.revision,slotId:'upper:curl',load:50};
    const review=reviewScheduledRemainingWorkingLoad(base,q);assert.equal(review.status,'remaining_working_load_review',JSON.stringify(review));
    const forged=reviewRemainingWorkingLoad(state,{slotId:q.slotId,load:999,stock:{unit:'lb',loads:[99900]},expectedRevision:state.revision});
    assert.equal(forged.status,'remaining_working_load_review');
    assert.equal(applyScheduledWorkoutEvent(base,event(base,'level_remaining',{review:forged,approved:true})).reason,'LEVEL_REQUIRES_EXACT_STOCK');
    const command=event(base,'level_remaining',{review,approved:true});
    const applied=applyScheduledWorkoutEvent(base,command);assert.equal(applied.status,'training_ready',JSON.stringify(applied));
    const after=applied.workspace;assert.equal(after.revision,base.revision+1);
    assert.deepEqual(after.activeWorkout.rows.map(r=>r.target.load),[50,50,50]);
    assert.deepEqual(after.activeWorkout.rows.map(r=>r.issuedTarget),state.rows.map(r=>r.issuedTarget));
    assert.deepEqual(after.plans,base.plans);assert.deepEqual(after.gymRegistry,base.gymRegistry);
    assert.equal(applyScheduledWorkoutEvent(after,command).reason,'ALREADY_APPLIED');
    const undo=applyScheduledWorkoutEvent(after,event(after,'undo_level_remaining',{sourceEventId:command.event.id,approved:true}));
    assert.equal(undo.status,'training_ready');assert.deepEqual(undo.workspace.activeWorkout.rows,state.rows);
    assert.deepEqual(restoreWorkout(undo.workspace.activeWorkout).state,undo.workspace.activeWorkout);
    assert.deepEqual(base,before);
    // The average path must use the same registered inventory authority,
    // including draft inputs and the entire stock list, not just the mean.
    const pending=state.rows.filter(r=>r.kind==='working'&&r.status==='pending');
    const draftInput=pending.map((row,i)=>({rowId:row.id,load:i===0?20:50,reps:i===0?9:12,unit:'lb'}));
    const average=reviewScheduledRemainingWorkingLoad(base,{...q,averageDrafts:draftInput});
    assert.equal(average.status,'average_working_draft_review',JSON.stringify(average));
    assert.equal(average.load,40);assert.equal(average.reps,11);
    const forgedAverage=structuredClone(average);forgedAverage.stock.loads.push(99900);
    assert.notEqual(applyScheduledWorkoutEvent(base,event(base,'level_remaining',{review:forgedAverage,approved:true})).status,'training_ready');
    const avgCommand=event(base,'level_remaining',{review:average,approved:true});
    const avgApplied=applyScheduledWorkoutEvent(base,avgCommand);assert.equal(avgApplied.status,'training_ready',JSON.stringify(avgApplied));
    assert.equal(avgApplied.workspace.revision,base.revision+1);
    assert.ok(avgApplied.workspace.activeWorkout.rows.every((row,i)=>row.target.reps===state.rows[i].target.reps&&row.actual===null&&row.levelDraft?.reps===11));
    assert.equal(applyScheduledWorkoutEvent(avgApplied.workspace,avgCommand).reason,'ALREADY_APPLIED');
    const avgUndo=applyScheduledWorkoutEvent(avgApplied.workspace,event(avgApplied.workspace,'undo_level_remaining',{sourceEventId:avgCommand.event.id,approved:true}));
    assert.equal(avgUndo.status,'training_ready');assert.deepEqual(avgUndo.workspace.activeWorkout.rows,state.rows);
    assert.deepEqual(base,before);
    console.log('M3E_AVERAGE_DRAFT_STOCK_AUTHORITY',JSON.stringify({registeredStock:true,forgedStockRefused:true,atomic:true,idempotent:true,exactUndo:true,immutable:true}));
});


test('active transitional effort repair is explicit, exact, atomic and idempotent without changing history',async()=>{
    const {reviewActiveEffortReconciliation,applyActiveEffortReconciliation}=await import('./scheduled-workout.mjs');
    const {compileTechnique}=await import('./technique-policy.mjs');
    const initial=setup(),started=startScheduledWorkout(initial,startReq(initial));
    assert.equal(started.status,'training_ready');
    const w=started.workspace,issuance=structuredClone(w.activeWorkout.issuance),ex=issuance.exercises[0];
    const protocol=compileTechnique(EXERCISES.find(e=>e.id===ex.identity.exerciseId),'hypertrophy_isolation','hypertrophy_accumulation','advanced','drop_set').proposal;
    assert.ok(protocol);
    ex.technique={protocol,inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5}};
    let active=issueWorkout(issuance).state;assert.ok(active);
    for(const row of active.rows){
        const result=reduceWorkout(active,{id:'actual-'+row.id,type:'complete',workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,rowId:row.id,actual:{load:40,reps:12,rir:1,unit:'lb',rirSource:'prefilled'}});
        assert.equal(result.status,'session_ready');active=result.state;
    }
    const legacy=structuredClone(active);delete legacy.issuance.effortEvidencePolicy;
    const base={...w,revision:w.revision+active.revision,activeWorkout:legacy},before=structuredClone(base);
    assert.equal(restoreWorkout(legacy).reason,'TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED');
    assert.equal(applyScheduledWorkoutEvent(base,event(base,'finish')).reason,'TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED');
    const review=await reviewActiveEffortReconciliation(base,{expectedWorkspaceRevision:base.revision,expectedRevision:legacy.revision});
    assert.equal(review.status,'active_effort_reconciliation_review',JSON.stringify(review));
    assert.deepEqual(base,before);
    assert.equal((await applyActiveEffortReconciliation(base,{review,accepted:false})).reason,'EXACT_EFFORT_RECONCILIATION_APPROVAL_REQUIRED');
    assert.equal((await applyActiveEffortReconciliation(base,{review:{...review,candidateFingerprint:'tampered'},accepted:true})).reason,'EFFORT_RECONCILIATION_REVIEW_CHANGED');
    let saved=structuredClone(base),writes=0;
    const store={read:async()=>structuredClone(saved),compareAndSwap:async(expected,next)=>{
        assert.equal(expected.revision,saved.revision);assert.equal(expected.fingerprint,await fingerprint(saved));saved=structuredClone(next);writes++;return true;}};
    const controller=createBrowserTrainingController(store);
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const screen=createTrainingScreenSession(controller,{clock:()=>({wallMs:active.lastEventAt,elapsedMs:1000,timebaseId:'test'}),today:()=> '2026-12-01',newId:()=> 'recovery'});
    const blocked=await screen.read();assert.equal(blocked.status,'training_screen_effort_recovery_required');assert.deepEqual(blocked.effortRecovery,review);
    assert.equal((await screen.acceptEffortRecovery({review,accepted:false})).reason,'EXACT_EFFORT_RECOVERY_APPROVAL_REQUIRED');assert.equal(writes,0);
    const result=await screen.acceptEffortRecovery({review,accepted:true});
    assert.equal(result.status,'training_ready',JSON.stringify(result));assert.equal(writes,1);
    assert.deepEqual(saved,{...before,revision:before.revision+1,activeWorkout:active});
    assert.equal((await controller.acceptActiveEffortReconciliation({review,accepted:true})).reason,'ALREADY_APPLIED');assert.equal(writes,1);
    assert.deepEqual(restoreWorkout(saved.activeWorkout).state,saved.activeWorkout);
    const done=applyScheduledWorkoutEvent(saved,event(saved,'finish'));assert.equal(done.status,'training_ready',JSON.stringify(done));
    assert.deepEqual(base,before);
    // A conflicting write must not consume the review or alter the workout.
    let interrupted=structuredClone(base),attempts=0,commits=0,failBeforeCommit=true;
    const interruptedStore={read:async()=>structuredClone(interrupted),compareAndSwap:async(expected,next)=>{
        attempts++;
        assert.equal(expected.revision,interrupted.revision);
        assert.equal(expected.fingerprint,await fingerprint(interrupted));
        if(failBeforeCommit)return false;
        interrupted=structuredClone(next);commits++;
        throw Error('simulated lost acknowledgement after durable commit');
    }};
    const openScreen=()=>createTrainingScreenSession(createBrowserTrainingController(interruptedStore),{clock:()=>({wallMs:active.lastEventAt,elapsedMs:1000,timebaseId:'test'}),today:()=> '2026-12-01',newId:()=> 'recovery'});
    const interruptedScreen=openScreen(),pending=await interruptedScreen.read();
    assert.deepEqual(pending.effortRecovery,review);
    const forged={...review,candidateFingerprint:'wrong'};
    assert.equal((await interruptedScreen.acceptEffortRecovery({review:forged,accepted:true})).reason,'EXACT_EFFORT_RECOVERY_APPROVAL_REQUIRED');
    assert.equal(attempts,0);
    assert.equal((await interruptedScreen.acceptEffortRecovery({review,accepted:true})).reason,'CONCURRENT_WORKSPACE_CHANGE');
    assert.equal(attempts,1);assert.equal(commits,0);assert.deepEqual(interrupted,before);
    assert.deepEqual((await interruptedScreen.read()).effortRecovery,review);
    failBeforeCommit=false;
    assert.equal((await interruptedScreen.acceptEffortRecovery({review,accepted:true})).reason,'PERSISTENCE_RESULT_UNKNOWN');
    assert.equal(attempts,2);assert.equal(commits,1);
    assert.deepEqual(interrupted,saved);
    const coldScreen=openScreen(),cold=await coldScreen.read();
    assert.equal(cold.status,'training_screen_ready',JSON.stringify(cold));
    assert.equal(cold.selectionLocked,true);
    assert.deepEqual(cold.view.activeWorkout,active);
    assert.equal((await coldScreen.acceptEffortRecovery({review,accepted:true})).reason,'EXACT_EFFORT_RECOVERY_APPROVAL_REQUIRED');
    assert.equal(attempts,2);assert.equal(commits,1);
    assert.deepEqual(interrupted,saved);
    // A valid persisted timer anchor belongs to the exact same workout
    // revision and must survive the compatibility-marker-only repair.
    const {captureWorkoutClock}=await import('./workout-clock.mjs');
    const {applyClockedScheduledTraining}=await import('./scheduled-workout.mjs');
    const {createEncryptedWorkspaceBackup}=await import('./workspace-backup.mjs');
    const observed={wallMs:active.lastEventAt,elapsedMs:1000,timebaseId:'recovery-clock'};
    const capture=captureWorkoutClock(active,observed);
    assert.equal(capture.status,'workout_clock_anchor');
    const anchored={...structuredClone(base),workoutClockAnchor:capture.anchor};
    const later={...observed,wallMs:observed.wallMs+5000,elapsedMs:6000};
    const expected=reviewScheduledWorkoutClock({...anchored,activeWorkout:active},later);
    assert.equal(expected.status,'workout_clock_ready');
    const alert=reviewScheduledRestAlert({...anchored,activeWorkout:active},later).activeAlert;
    assert.ok(alert);
    assert.equal(reviewScheduledWorkoutClock(anchored,later).reason,'TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED');
    const blockedAlert=reviewScheduledRestAlert(anchored,later,alert);
    assert.equal(blockedAlert.review.reason,'TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED');
    assert.equal(blockedAlert.cancelAlertId,alert.id);assert.equal(blockedAlert.schedule,null);
    assert.equal(reviewScheduledClockRecovery(anchored,{...later,timebaseId:'new-clock'},'restart_remaining').reason,'TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED');
    assert.equal((await createEncryptedWorkspaceBackup(anchored,'fixture recovery passphrase')).reason,'ACTIVE_WORKOUT_BACKUP_REVIEW_REQUIRED');
    const anchoredReview=await reviewActiveEffortReconciliation(anchored,{expectedWorkspaceRevision:anchored.revision,expectedRevision:active.revision});
    assert.equal(anchoredReview.status,'active_effort_reconciliation_review');
    const anchoredResult=await applyActiveEffortReconciliation(anchored,{review:anchoredReview,accepted:true});
    assert.equal(anchoredResult.status,'training_ready');
    const clocked=anchoredResult.workspace;
    assert.deepEqual(clocked.workoutClockAnchor,anchored.workoutClockAnchor);
    assert.deepEqual(reviewScheduledWorkoutClock(clocked,later),expected);
    assert.deepEqual(reviewScheduledRestAlert(clocked,later).activeAlert,alert);
    const resetSample={...later,timebaseId:'new-clock',elapsedMs:10};
    const clockReview=reviewScheduledClockRecovery(clocked,resetSample,'restart_remaining');
    assert.equal(clockReview.status,'workout_clock_recovery_review');
    const recovered=applyClockedScheduledTraining(clocked,{...event(clocked,'recover_clock',{approved:true,recovery:clockReview,at:clockReview.at}),clockSample:resetSample},'event');
    assert.equal(recovered.status,'training_ready',JSON.stringify(recovered));
    const projected=reviewScheduledWorkoutClock(recovered.workspace,resetSample);
    assert.equal(projected.status,'workout_clock_ready');assert.equal(projected.durationIncomplete,true);
    assert.equal(projected.remainingSeconds,Math.ceil(clockReview.remainingMs/1000));
    assert.deepEqual(recovered.workspace.activeWorkout.rows,active.rows);
    assert.deepEqual(restoreWorkout(recovered.workspace.activeWorkout).state,recovered.workspace.activeWorkout);
    console.log('M3E_EFFORT_RECOVERY_CLOCK_AUTHORITY',JSON.stringify({blockedBeforeConsent:true,staleAlertCancelled:true,activeBackupRefused:true,anchorRetained:true,exactProjection:true,timebaseRecovery:true,unknownGapExcluded:true,coldReplay:true}));
    console.log('M3E_EFFORT_RECOVERY_INTERRUPTED_STORE',JSON.stringify({forgedRefused:true,conflictReadOnly:true,lostAcknowledgement:true,oneCommit:true,coldResume:true,staleApprovalRefused:true,exactWorkspace:true}));
    console.log('M3E_ACTIVE_EFFORT_RECONCILIATION',JSON.stringify({explicit:true,exactReplay:true,forgeryRefused:true,blockedBeforeApproval:true,oneWrite:true,idempotent:true,historyUnchanged:true,resumable:true}));
});


test('first-exposure load unset issues, records actual stock, cold replays and progresses from actuals',()=>{
    const initial=setup(),before=structuredClone(initial),request=startReq(initial);
    delete request.equipment[0].calibrationLoad;
    const issued=startScheduledWorkout(initial,request);
    assert.equal(issued.status,'training_ready',JSON.stringify(issued).slice(0,3000));
    assert.equal(issued.reviews[0].reason,'FIRST_EXPOSURE_LOAD_UNSET');
    assert.equal(issued.reviews[0].referenceId,null);
    let w=issued.workspace,s=w.activeWorkout;
    assert.deepEqual(s.rows.map(r=>[r.issuedTarget.load,r.issuedTarget.reps,r.issuedTarget.rir,r.actual]),[[null,8,2,null],[null,8,2,null],[null,8,2,null]]);
    assert.equal(s.issuance.exercises[0].firstExposureLoad.policyVersion,'first-exposure-load-v2');
    assert.equal(restoreWorkout(JSON.parse(JSON.stringify(s))).status,'session_ready');
    const forged=structuredClone(s.issuance);delete forged.exercises[0].firstExposureLoad;
    assert.equal(issueWorkout(forged).reason,'INVALID_ISSUED_TARGET');
    for(const load of [null,0,41]){
        const bad=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:s.rows[0].id,actual:{load,reps:12,rir:2,unit:'lb'}}));
        assert.notEqual(bad.status,'training_ready');
    }
    for(const row of s.rows){
        const logged=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual:{load:40,reps:12,rir:2,unit:'lb'}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,2000));w=logged.workspace;
        assert.equal(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).status,'session_ready');
    }
    const undone=applyScheduledWorkoutEvent(w,event(w,'undo',{rowId:s.rows.at(-1).id}));
    assert.equal(undone.status,'training_ready',JSON.stringify(undone).slice(0,1000));w=undone.workspace;
    assert.equal(w.activeWorkout.rows.at(-1).actual,null);
    assert.equal(w.activeWorkout.rows.at(-1).issuedTarget.load,null);
    const logged=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:s.rows.at(-1).id,actual:{load:40,reps:12,rir:2,unit:'lb'}}));
    assert.equal(logged.status,'training_ready');w=logged.workspace;
    const done=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,3000));w=done.workspace;
    const replay=restoreWorkout(JSON.parse(JSON.stringify(w.finishedWorkouts[0])));
    assert.equal(replay.status,'session_ready');
    assert.deepEqual(workoutReceipts(replay.state).receipts,w.coachingReceipts);
    assert.ok(w.coachingReceipts[0].sets.every(r=>r.status==='performed'&&r.load===40&&r.reps===12));
    const lower=startScheduledWorkout(w,startReq(w,'2026-12-03','lower'));
    assert.equal(lower.status,'training_ready');w=complete(lower.workspace).result.workspace;
    const next=startReq(w,'2026-12-08','next');delete next.equipment[0].calibrationLoad;
    const progressed=startScheduledWorkout(w,next);
    assert.equal(progressed.status,'training_ready',JSON.stringify(progressed).slice(0,3000));
    assert.equal(progressed.reviews[0].reason,'ALL_SETS_EARNED_NEXT_INCREMENT');
    assert.ok(progressed.workspace.activeWorkout.rows.every(r=>r.issuedTarget.load===42.5));
    assert.deepEqual(initial,before);
    assert.deepEqual(w.history,initial.history);
    console.log('M3E_FIRST_EXPOSURE_UNSET_LOAD',JSON.stringify({actualIssuance:true,blankTargets:true,invalidActualRefused:true,undo:true,coldReplay:true,actualReceipts:true,earnedNextLoad:42.5,immutable:true}));
});


test('first-exposure load unset through default registered gym screen adapter, including custom duration review',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const initial=setup(),gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],
        stocks:[{id:'rack',label:'rack',inventory:{kind:'exact',unit:'lb',loads:[20,30,40,50]}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const request={operationId:'default-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const registered=await reviewGymRegistryUpdate(initial,request);
    assert.equal(registered.status,'gym_registry_review');
    let current=(await applyGymRegistryUpdate(initial,{request,review:registered,approval:{accepted:true,fingerprint:registered.approvalFingerprint}})).workspace;
    const before=structuredClone(current);
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);return true;
    }};
    let elapsedMs=0,ids=0;
    const clock=()=>({wallMs:Date.parse('2026-12-01T15:00:00Z')+elapsedMs,elapsedMs,timebaseId:'default-gym-first-load'});
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=> '2026-12-01',newId:()=> 'default-gym-first-'+(++ids)});
    assert.equal((await screen.read()).status,'training_screen_ready');
    for(const maximumMinutes of [9,151,20.5]){
        const bad=await screen.reviewStart({workspaceRevision:current.revision,calibrations:[{slotId:'upper:curl',load:40}],maximumMinutes});
        assert.equal(bad.reason,'INVALID_SHORT_SESSION_DURATION');
    }
    const custom=await screen.reviewStart({workspaceRevision:current.revision,calibrations:[{slotId:'upper:curl',load:40}],maximumMinutes:37});
    assert.equal(custom.status,'workout_start_review',JSON.stringify(custom).slice(0,3000));
    assert.equal(custom.issuance.shortSession.maximumMinutes,37);
    assert.deepEqual(current,before);
    const preview=await screen.reviewStart({workspaceRevision:current.revision,calibrations:[]});
    assert.equal(preview.status,'workout_start_review',JSON.stringify(preview).slice(0,3000));
    assert.equal(preview.issuance.exercises[0].identity.gymId,'g');
    assert.equal(preview.issuance.exercises[0].identity.equipmentInstanceId,'A');
    assert.ok(preview.rows.every(r=>r.issuedTarget.load===null));
    assert.deepEqual(current,before);
    const started=await screen.acceptStart();
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,3000));
    assert.deepEqual(current.gymRegistry,before.gymRegistry);
    const row=current.activeWorkout.rows[0];
    elapsedMs+=1000;
    const logged=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'complete',
        rowId:row.id,actual:{load:40,reps:12,rir:2,unit:'lb'}});
    assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,3000));
    assert.equal(restoreWorkout(JSON.parse(JSON.stringify(current.activeWorkout))).status,'session_ready');
    console.log('M3E_DEFAULT_GYM_FIRST_EXPOSURE_SCREEN',JSON.stringify({actualAdapter:true,defaultGym:true,emptyCalibration:true,readOnlyReview:true,customMinutes:37,invalidDurationRefused:true,loggedActual:true,coldReplay:true,registryUnchanged:true}));
});


for(const kind of ['superset','ordered_sequence'])test('first-exposure load unset preserves actual '+kind+' execution and independent receipt scope',()=>{
    const initial=setup(),p=initial.plans[0],day=p.weeks[0].sessions[0];
    p.preferences.allowSupersets=kind==='superset';
    day.exercises.push(exercise('upper:triceps','overhead_cable_triceps'));
    if(kind==='ordered_sequence')day.exercises[1].sets=2;
    day.executionGroups=[{id:'pair',kind,optionIds:day.exercises.map(e=>e.slotId),
        schedule:kind==='superset'?compilePairSchedule({activeSeconds:35,restSeconds:90},
            {activeSeconds:35,restSeconds:90},3,10):null}];
    const request=startReq(initial);request.equipment.forEach(b=>delete b.calibrationLoad);
    const before=structuredClone(initial),started=startScheduledWorkout(initial,request);
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,3000));
    let w=started.workspace;
    const group=w.activeWorkout.executionGroups[0];
    assert.ok(w.activeWorkout.rows.every(r=>r.issuedTarget.load===null));
    const wrong=w.activeWorkout.rows.find(r=>r.id===group.rowIds[1]);
    assert.equal(applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:wrong.id,actual:{load:40,reps:12,rir:2,unit:'lb'}})).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
    for(const id of group.rowIds){
        const row=w.activeWorkout.rows.find(r=>r.id===id);
        const applied=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:id,
            actual:{load:row.identity.slotId==='upper:curl'?40:30,reps:12,rir:2,unit:'lb'}}));
        assert.equal(applied.status,'training_ready',JSON.stringify(applied).slice(0,2000));w=applied.workspace;
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).state,w.activeWorkout);
    }
    const done=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,2000));w=done.workspace;
    assert.equal(w.coachingReceipts.length,2);
    assert.ok(w.coachingReceipts.every(r=>r.firstExposureLoad==='first-exposure-load-v2'&&r.sets.every(s=>s.status==='performed'&&s.load===(r.identity.slotId==='upper:curl'?40:30))));
    assert.deepEqual(workoutReceipts(restoreWorkout(JSON.parse(JSON.stringify(w.finishedWorkouts[0]))).state).receipts,w.coachingReceipts);
    assert.deepEqual(initial,before);
    console.log('M3E_FIRST_EXPOSURE_PAIR',JSON.stringify({kind,actual:true,sets:group.rowIds.length,orderRefused:true,independentReceipts:true,coldReplay:true,immutable:true}));
});

for(const minutes of [20,30])test('first-exposure load unset shortened '+minutes+' minute visit preserves omitted intent and next full session',()=>{
    const {w:initial,catalog}=busyPlan(),p=initial.plans[0];p.preferences.includeWarmups=false;
    const before=structuredClone(initial),request=startReq(initial),session=p.weeks[0].sessions[0];
    delete request.equipment.find(b=>b.slotId==='upper:pushdown').calibrationLoad;
    const review=reviewShortSession({session,catalog,focus:p.preferences.focus,maximumMinutes:minutes});
    request.shortSession={catalog,maximumMinutes:minutes,accepted:true,review};
    const started=startScheduledWorkout(initial,request);
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,3000));
    let w=started.workspace;
    const omitted=w.activeWorkout.rows.filter(r=>r.identity.slotId==='upper:pushdown'&&r.omissionReason==='TIME_LIMIT');
    assert.equal(omitted.length,minutes===20?4:2);
    assert.ok(omitted.every(r=>r.issuedTarget.load===null&&r.actual===null&&r.status==='skipped'));
    for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
        const logged=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,
            actual:{load:40,reps:12,rir:2,unit:'lb'}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,2000));w=logged.workspace;
    }
    const done=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,2000));w=done.workspace;
    const receipt=w.coachingReceipts.find(r=>r.identity.slotId==='upper:pushdown');
    assert.equal(receipt.firstExposureLoad,'first-exposure-load-v2');
    assert.ok(receipt.sets.filter(s=>s.status==='skipped').every(s=>s.omissionReason==='TIME_LIMIT'&&s.issuedLoad===null&&s.load===undefined));
    assert.deepEqual(workoutReceipts(restoreWorkout(JSON.parse(JSON.stringify(w.finishedWorkouts[0]))).state).receipts,w.coachingReceipts);
    const lower=startScheduledWorkout(w,startReq(w,'2026-12-03','lower'));
    assert.equal(lower.status,'training_ready',JSON.stringify(lower).slice(0,2000));w=complete(lower.workspace).result.workspace;
    const next=startReq(w,'2026-12-08','next');delete next.equipment.find(b=>b.slotId==='upper:pushdown').calibrationLoad;
    const full=startScheduledWorkout(w,next);
    assert.equal(full.status,'training_ready',JSON.stringify(full).slice(0,3000));
    assert.equal(full.reviews.find(r=>r.slotId==='upper:pushdown').reason,minutes===20?'FIRST_EXPOSURE_LOAD_UNSET':'FIRST_EXPOSURE_CONSERVATIVE_BASELINE');
    assert.ok(full.workspace.activeWorkout.rows.filter(r=>r.identity.slotId==='upper:pushdown').every(r=>r.issuedTarget.load===(minutes===20?null:40)));
    assert.deepEqual(initial,before);
    console.log('M3E_FIRST_EXPOSURE_SHORT',JSON.stringify({minutes,actual:true,omitted:omitted.length,noFabrication:true,coldReplay:true,nextWeight:minutes===20?null:40,immutable:true}));
});


test('unconfigured default gym manual weight logs actuals without a stock grid or gym registry',async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {unconfiguredWorkoutBinding}=await import('./manual-workout-context.mjs');
    const {reviewUnconfiguredWorkoutBinding}=await import('./gym-registry.mjs');
    let current=setup(),before=structuredClone(current);
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);return true;
    }};
    let elapsedMs=0,ids=0;
    const clock=()=>({wallMs:Date.parse('2026-12-01T15:00:00Z')+elapsedMs,elapsedMs,timebaseId:'unconfigured-first-load'});
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=> '2026-12-01',newId:()=> 'unconfigured-'+(++ids)});
    assert.equal((await screen.read()).status,'training_screen_ready');
    const setupView=await screen.reviewEquipment();
    assert.equal(setupView.status,'screen_equipment_review',JSON.stringify(setupView).slice(0,2000));
    assert.equal(setupView.bindings[0].review.manualContext,true);
    assert.deepEqual(setupView.bindings[0].review.binding.inventory,{kind:'manual_actual',unit:'lb'});
    assert.equal(reviewUnconfiguredWorkoutBinding(current,{slotId:'upper:curl',exerciseId:'db_curl',gymId:'other'}).reason,'UNCONFIGURED_CONTEXT_NOT_AVAILABLE');
    assert.deepEqual(current,before);
    const preview=await screen.reviewStart({workspaceRevision:current.revision,manualUnit:'kg'});
    assert.equal(preview.status,'workout_start_review',JSON.stringify(preview).slice(0,3000));
    assert.equal(preview.issuance.exercises[0].firstExposureLoad.policyVersion,'unconfigured-manual-load-v1');
    assert.ok(preview.rows.every(r=>r.target.load===null&&r.target.unit==='kg'&&r.actual===null));
    assert.deepEqual(current,before);
    const forged=startReq(current);forged.equipment=[unconfiguredWorkoutBinding({slotId:'upper:curl',exerciseId:'db_curl',unit:'kg'})];
    forged.equipment[0].equipmentInstanceId='pretend-machine';
    assert.equal(startScheduledWorkout(current,forged).reason,'INVALID_UNCONFIGURED_WORKOUT_CONTEXT');
    const started=await screen.acceptStart();
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,3000));
    assert.equal(current.gymRegistry,undefined);
    const issued=structuredClone(current.activeWorkout.issuance);
    for(const row of current.activeWorkout.rows){
        elapsedMs+=1000;
        const result=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
            type:'complete',rowId:row.id,actual:{load:17.5,reps:10,rir:2,unit:'kg'}});
        assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,3000));
    }
    elapsedMs+=1000;
    const done=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'finish'});
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,3000));
    assert.equal(current.gymRegistry,undefined);
    const finished=current.finishedWorkouts[0],receipt=current.coachingReceipts[0];
    assert.deepEqual(finished.issuance,issued);
    assert.equal(receipt.manualLoadContext,'unconfigured-manual-load-v1');
    assert.ok(receipt.sets.every(s=>s.status==='performed'&&s.load===17.5&&s.recordIneligible===true));
    assert.deepEqual(workoutReceipts(restoreWorkout(JSON.parse(JSON.stringify(finished))).state).receipts,current.coachingReceipts);
    assert.deepEqual(current.history,before.history);
    console.log('M3E_UNCONFIGURED_GYM_ACTUAL_LOGGING',JSON.stringify({actualAdapter:true,noGymRegistry:true,noGrid:true,unit:'kg',actualSets:3,load:17.5,forgeryRefused:true,noComparableRecord:true,coldReplay:true,immutable:true}));
});


test('unconfigured bodyweight ladder issues zero added load and progresses from actual repetitions',async()=>{
    const {unconfiguredWorkoutBinding}=await import('./manual-workout-context.mjs');
    let w=setup();for(const week of w.plans[0].weeks){
        const e=week.sessions[0].exercises[0];e.exerciseId='pushup';
        e.prescription={...e.prescription,role:'hypertrophy_compound',loadingMode:'bodyweight',progressionMethod:'ladder'};
    }
    const initial=structuredClone(w);
    const request=(date,id)=>{const q=startReq(w,date,id);q.equipment=[unconfiguredWorkoutBinding({slotId:'upper:curl',exerciseId:'pushup',unit:'lb'})];return q;};
    const start=startScheduledWorkout(w,request('2026-12-01','bw-unconfigured-first'));
    assert.equal(start.status,'training_ready',JSON.stringify(start).slice(0,3000));w=start.workspace;
    assert.equal(w.activeWorkout.issuance.exercises[0].firstExposureLoad.policyVersion,'unconfigured-bodyweight-v1');
    assert.ok(w.activeWorkout.rows.every(r=>r.issuedTarget.load===0&&r.issuedTarget.reps===8&&r.actual===null));
    const wrong=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:w.activeWorkout.rows[0].id,actual:{load:5,reps:8,rir:2,unit:'lb'}}));
    assert.notEqual(wrong.status,'training_ready');
    for(const row of w.activeWorkout.rows){
        const logged=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual:{load:0,reps:10,rir:2,unit:'lb'}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,2000));w=logged.workspace;
    }
    const done=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,2000));w=done.workspace;
    assert.equal(w.gymRegistry,undefined);
    assert.equal(w.coachingReceipts[0].manualLoadContext,'unconfigured-bodyweight-v1');
    assert.ok(w.coachingReceipts[0].sets.every(s=>s.load===0&&s.reps===10&&s.status==='performed'));
    assert.deepEqual(workoutReceipts(restoreWorkout(JSON.parse(JSON.stringify(w.finishedWorkouts[0]))).state).receipts,w.coachingReceipts);
    const lower=startScheduledWorkout(w,startReq(w,'2026-12-03','bw-lower'));
    assert.equal(lower.status,'training_ready',JSON.stringify(lower).slice(0,2000));w=complete(lower.workspace).result.workspace;
    const next=startScheduledWorkout(w,request('2026-12-08','bw-unconfigured-next'));
    assert.equal(next.status,'training_ready',JSON.stringify(next).slice(0,2000));
    assert.equal(next.reviews[0].referenceId,w.coachingReceipts[0].receiptId);
    assert.ok(next.workspace.activeWorkout.rows.every(r=>r.issuedTarget.load===0&&r.issuedTarget.reps>8&&r.issuedTarget.reps<=12));
    assert.deepEqual(w.history,initial.history);
    console.log('M3E_UNCONFIGURED_BODYWEIGHT_LADDER',JSON.stringify({actual:true,zeroAdded:true,weightedActualRefused:true,noRegistry:true,coldReplay:true,verifiedRepProgression:true,nextReps:next.workspace.activeWorkout.rows[0].issuedTarget.reps}));
});


test('session-only substitution audits and executes one replacement while retaining source programming and progression',async()=>{
    const preferences={split:'full_body'},visit=(id,exerciseId)=>({id,exerciseId,dayId:'upper',
        requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,
        restSeconds:90,role:'hypertrophy_isolation'});
    const phase=id=>({id,phase:'hypertrophy_accumulation',weeks:1,
        doseCurve:{entryPermille:1000,exitPermille:1000},
        days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:3,maxBarbellVisits:0}],
        visits:[visit('upper:curl','db_curl'),visit('upper:extension','overhead_cable_triceps')],
        minimumWorkingSets:6,maximumWorkingSets:6,minimumPreviousSetRatioPermille:1000,
        maximumPreviousSetRatioPermille:1000});
    const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',
        catalog:EXERCISES,equipment:['dumbbell','cable'],allowBodyweight:false,excludedExerciseIds:[],
        athleteDoseBounds:['biceps','triceps'].map(m=>({id:'direct.'+m,min:3000,preferred:3000,max:4000,weight:3})),
        phases:[phase('h1'),phase('h2'),phase('h3')]}};
    const initial={revision:0,plans:[]},created=await reviewPlanOperation(initial,{
        operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'v1',newPlanId:'p',
        preferences,construction,calendar:{},recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,2000));
    let w=(await applyPlanOperation(initial,created,{accepted:true,fingerprint:created.approvalFingerprint})).workspace;
    const first=startScheduledWorkout(w,startReq(w,'2026-12-01','original-exposure'));
    assert.equal(first.status,'training_ready',JSON.stringify(first).slice(0,2000));w=complete(first.workspace).result.workspace;
    const prior=w.coachingReceipts.find(r=>r.identity.slotId==='upper:curl'),before=structuredClone(w);
    const req=startReq(w,'2026-12-08','one-session-swap'),choice={slotId:'upper:curl',exerciseId:'cable_curl'};
    const reviewed=reviewSessionOnlySubstitution(w,{...req,choice});
    assert.equal(reviewed.status,'session_substitution_review',JSON.stringify(reviewed).slice(0,3000));
    assert.equal(reviewed.audit.beforeSets,reviewed.audit.afterSets);
    assert.equal(reviewed.sourceExerciseId,'db_curl');assert.equal(reviewed.replacementExerciseId,'cable_curl');
    assert.equal(reviewSessionOnlySubstitution(w,{...req,choice:{...choice,exerciseId:'barbell_bench'}}).reason,'SESSION_SUBSTITUTION_CANDIDATE_INELIGIBLE');
    assert.deepEqual(w,before);
    req.sessionSubstitution={choice,accepted:false,review:reviewed};
    assert.equal(startScheduledWorkout(w,req).reason,'EXACT_SESSION_SUBSTITUTION_APPROVAL_REQUIRED');
    req.sessionSubstitution.accepted=true;
    const forged=structuredClone(req);forged.sessionSubstitution.review.audit.afterSets++;
    assert.equal(startScheduledWorkout(w,forged).reason,'EXACT_SESSION_SUBSTITUTION_APPROVAL_REQUIRED');
    delete req.equipment.find(b=>b.slotId===choice.slotId).calibrationLoad;
    const swapped=startScheduledWorkout(w,req);
    assert.equal(swapped.status,'training_ready',JSON.stringify(swapped).slice(0,3000));
    w=swapped.workspace;
    assert.deepEqual(w.plans[0].weeks.map(q=>q.sessions),before.plans[0].weeks.map(q=>q.sessions));
    assert.equal(w.activeWorkout.issuance.sessionSubstitution.sourceExerciseId,'db_curl');
    assert.ok(w.activeWorkout.rows.filter(r=>r.identity.slotId===choice.slotId).every(r=>r.identity.exerciseId==='cable_curl'&&r.issuedTarget.load===null));
    for(const row of w.activeWorkout.rows){
        const logged=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual:{load:row.identity.slotId===choice.slotId?30:row.target.load,reps:12,rir:2,unit:'lb'}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,3000));w=logged.workspace;
    }
    const done=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,3000));w=done.workspace;
    const receipt=w.coachingReceipts.find(r=>r.workoutId==='one-session-swap'&&r.identity.slotId===choice.slotId);
    assert.equal(receipt.identity.exerciseId,'cable_curl');
    assert.deepEqual(receipt.sessionSubstitution,{policyVersion:'session-substitution-v1',sourceExerciseId:'db_curl',replacementExerciseId:'cable_curl'});
    assert.ok(receipt.sets.every(s=>s.status==='performed'&&s.load===30));
    assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    const replay=restoreWorkout(JSON.parse(JSON.stringify(w.finishedWorkouts.at(-1))));
    assert.equal(replay.status,'session_ready');assert.deepEqual(workoutReceipts(replay.state).receipts,w.coachingReceipts.filter(r=>r.workoutId==='one-session-swap'));
    const next=startReq(w,'2026-12-15','original-return');delete next.equipment.find(b=>b.slotId===choice.slotId).calibrationLoad;
    const returned=startScheduledWorkout(w,next);
    assert.equal(returned.status,'training_ready',JSON.stringify(returned).slice(0,3000));
    assert.equal(returned.reviews.find(r=>r.slotId===choice.slotId).referenceId,prior.receiptId);
    assert.ok(returned.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===choice.slotId).every(r=>r.identity.exerciseId==='db_curl'&&r.issuedTarget.load>=40));
    assert.deepEqual(w.plans[0].weeks.map(q=>q.sessions),before.plans[0].weeks.map(q=>q.sessions));
    console.log('M3E_SESSION_ONLY_SUBSTITUTION',JSON.stringify({actual:true,sourceAudit:true,consent:true,forgeryRefused:true,blankReplacementLoad:true,actualReplacementReceipt:true,coldReplay:true,originalReturn:true,sourceProgressionRetained:true,planPrescriptionsUnchanged:true}));
});


for(const topBackoff of [false,true])test('first strength discovery '+(topBackoff?'top backoff':'straight')+' preserves warmup actuals and cold replay',async()=>{
    const {compileTopBackoff}=await import('./strength-scheme.mjs');
    let w=setup(),p=w.plans[0];p.preferences.includeWarmups=true;
    for(const week of p.weeks){
        week.phase='strength_accumulation';week.sessions=week.sessions.filter(s=>s.dayId==='upper');
        const scheme=topBackoff?compileTopBackoff({phase:week.phase,role:'primary_strength',sets:3,rir:2,experience:'advanced'}):null;
        week.sessions[0].exercises=[{...exercise('upper:bench','barbell_bench'),
            prescription:{role:'primary_strength',reps:[3,5],rir:2,restSeconds:180,progressionMethod:'double',...(scheme?{strengthScheme:scheme}:{})}}];
    }
    delete p.calendar;p.calendar=initializeCalendar(p,{}).calendar;
    const before=structuredClone(w),q=startReq(w);delete q.equipment[0].calibrationLoad;
    const first=startScheduledWorkout(w,q);
    assert.equal(first.status,'training_ready',JSON.stringify(first).slice(0,3000));w=first.workspace;
    assert.equal(first.reviews[0].reason,'FIRST_STRENGTH_DISCOVERY');
    assert.ok(w.activeWorkout.rows.every(r=>r.issuedTarget.load===null&&r.actual===null));
    assert.deepEqual(w.activeWorkout.rows.filter(r=>r.kind==='warmup').map(r=>r.target.reps),[5,3,1]);
    const forged=structuredClone(w.activeWorkout.issuance);forged.exercises[0].targets[0].load=30;
    assert.equal(issueWorkout(forged).reason,'INVALID_FIRST_EXPOSURE_LOAD');
    for(const row of w.activeWorkout.rows.filter(r=>r.kind==='warmup')){
        const logged=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual:{load:30,reps:row.target.reps,rir:null,unit:'lb'}}));
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,2000));w=logged.workspace;
    }
    const top=w.activeWorkout.rows.find(r=>r.position===1);
    const actual={load:80,reps:5,rir:2,unit:'lb'};
    const invalid=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:top.id,actual:{...actual,load:81}}));
    assert.notEqual(invalid.status,'training_ready');
    let log=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:top.id,actual}));
    assert.equal(log.status,'training_ready',JSON.stringify(log).slice(0,3000));w=log.workspace;
    const pending=()=>w.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status==='pending');
    assert.ok(pending().every(r=>r.issuedTarget.load===null&&r.target.load===(topBackoff?70:null)));
    const undone=applyScheduledWorkoutEvent(w,event(w,'undo',{rowId:top.id}));
    assert.equal(undone.status,'training_ready',JSON.stringify(undone).slice(0,2000));w=undone.workspace;
    assert.ok(pending().every(r=>r.target.load===null));
    log=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:top.id,actual}));
    assert.equal(log.status,'training_ready');w=log.workspace;
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).state,w.activeWorkout);
    for(const row of pending()){
        log=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,
            actual:{load:topBackoff?70:80,reps:topBackoff?6:5,rir:topBackoff?3:2,unit:'lb'}}));
        assert.equal(log.status,'training_ready',JSON.stringify(log).slice(0,3000));w=log.workspace;
    }
    const done=applyScheduledWorkoutEvent(w,event(w,'finish'));
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,2000));w=done.workspace;
    assert.ok(w.finishedWorkouts[0].issuance.exercises[0].targets.every(t=>t.load===null));
    const derived=workoutReceipts(restoreWorkout(JSON.parse(JSON.stringify(w.finishedWorkouts[0]))).state);
    assert.deepEqual(derived.receipts,w.coachingReceipts);assert.deepEqual(derived.warmupReceipts,w.warmupReceipts);
    assert.equal(w.coachingReceipts[0].sets.length,3);assert.equal(w.warmupReceipts.length,3);
    const next=startReq(w,'2026-12-08','second-strength');delete next.equipment[0].calibrationLoad;
    const second=startScheduledWorkout(w,next);
    assert.equal(second.status,'training_ready',JSON.stringify(second).slice(0,3000));
    assert.equal(second.reviews[0].referenceId,w.coachingReceipts[0].receiptId);
    assert.ok(second.workspace.activeWorkout.rows.filter(r=>r.kind==='working').every(r=>r.target.load>0));
    assert.deepEqual(w.history,before.history);
    console.log('M3E_FIRST_STRENGTH_DISCOVERY',JSON.stringify({topBackoff,actual:true,blankWarmups:true,actualDerivedBackoffs:topBackoff,undo:true,stockRefused:true,coldReplay:true,warmupReceipts:3,workingReceipts:3,nextFromActual:true}));
});


test('fresh Freestyle unset weight logs actual registered stock and saves explicit routine weight',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {reviewFreestyleRoutine}=await import('./scheduled-workout.mjs');
    const initial=setup(),gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],
        stocks:[{id:'rack',label:'rack',inventory:{kind:'exact',unit:'lb',loads:[20,30,40,50]}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'freestyle-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(initial,q);
    assert.equal(gr.status,'gym_registry_review');
    let current=(await applyGymRegistryUpdate(initial,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const before=structuredClone(current);
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);return true;
    }};
    let elapsedMs=0,ids=0;
    const clock=()=>({wallMs:Date.parse('2026-12-01T15:00:00Z')+elapsedMs,elapsedMs,timebaseId:'freestyle-blank-weight'});
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=> '2026-12-01',newId:()=> 'freestyle-blank-'+(++ids)});
    assert.equal((await screen.read()).status,'training_screen_ready');
    const choices=[{exerciseId:'db_curl',gymId:'g',equipmentInstanceId:'A',attachmentId:'none',
        targets:Array.from({length:3},()=>({load:null,reps:10,rir:2,restSeconds:90,unit:'lb'}))}];
    const preview=await screen.reviewFreestyleStart({workspaceRevision:current.revision,choices});
    assert.equal(preview.status,'freestyle_issuance_review',JSON.stringify(preview).slice(0,3000));
    assert.ok(preview.state.rows.every(r=>r.issuedTarget.load===null&&r.actual===null));
    assert.deepEqual(current,before);
    const started=await screen.acceptFreestyleStart({accepted:true,review:preview});
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,2000));
    const first=current.activeWorkout.rows[0];
    const invalid=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
        type:'complete',rowId:first.id,actual:{load:35,reps:10,rir:2,unit:'lb'}});
    assert.notEqual(invalid.status,'training_ready');
    for(const row of current.activeWorkout.rows){
        elapsedMs+=1000;
        const logged=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
            type:'complete',rowId:row.id,actual:{load:30,reps:12,rir:2,unit:'lb'}});
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,2000));
    }
    elapsedMs+=1000;
    const done=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'finish'});
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,2000));
    assert.deepEqual(current.plans,before.plans);assert.deepEqual(current.gymRegistry,before.gymRegistry);
    const finished=current.finishedWorkouts[0],replay=restoreWorkout(JSON.parse(JSON.stringify(finished)));
    assert.equal(replay.status,'session_ready');assert.deepEqual(workoutReceipts(replay.state).receipts,current.coachingReceipts);
    const routine=reviewFreestyleRoutine(finished,'First workout');
    assert.equal(routine.status,'freestyle_routine_review',JSON.stringify(routine).slice(0,2000));
    assert.ok(routine.choices[0].targets.every(t=>t.load===30&&t.reps===10));
    assert.ok(finished.issuance.exercises[0].targets.every(t=>t.load===null));
    console.log('M3E_FREESTYLE_UNSET_LOAD',JSON.stringify({actualAdapter:true,blankTargets:true,invalidStockRefused:true,actualSets:3,coldReplay:true,planAndRegistryUnchanged:true,routineReviewFromActual:true}));
});


test('partial default gym starts with mixed exact stock and scoped manual actuals, never downgrading registered movements',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding,reviewUnconfiguredWorkoutBinding,validateGymBindings}=await import('./gym-registry.mjs');
    const {unconfiguredWorkoutBinding}=await import('./manual-workout-context.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    let current=setup();
    for(const week of current.plans[0].weeks)week.sessions[0].exercises.push(exercise('upper:pushdown','cable_pushdown'));
    const gym={id:'g',label:'Default gym',active:true,equipment:['dumbbell','cable'],
        stocks:[{id:'rack',label:'Rack',inventory:{kind:'exact',unit:'lb',loads:[20,30,40,50]}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'partial-gym',expectedWorkspaceRevision:current.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(current,q);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    current=(await applyGymRegistryUpdate(current,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const before=structuredClone(current),session=current.plans[0].weeks[0].sessions[0];
    const registered=reviewGymBinding(current,{slotId:'upper:curl',exerciseId:'db_curl'}).binding;
    const req={slotId:'upper:pushdown',exerciseId:'cable_pushdown',unit:'lb'};
    assert.equal(reviewGymBinding(current,req).reason,'GYM_MOVEMENT_NOT_CONFIGURED');
    const missing=reviewUnconfiguredWorkoutBinding(current,req);
    assert.equal(missing.status,'gym_binding_ready');assert.equal(missing.manualContext,true);
    assert.equal(missing.binding.gymId,'unconfigured-training-v1:g');
    assert.equal(missing.gymLabel,'Default gym');
    assert.equal(reviewUnconfiguredWorkoutBinding(current,{slotId:'upper:curl',exerciseId:'db_curl'}).reason,'UNCONFIGURED_CONTEXT_NOT_AVAILABLE');
    assert.equal(reviewUnconfiguredWorkoutBinding(current,{...req,gymId:'g'}).reason,'UNCONFIGURED_CONTEXT_NOT_AVAILABLE');
    assert.equal(validateGymBindings(current,session,[registered,missing.binding]).status,'gym_bindings_mixed');
    for(const defaultGymId of [undefined,'other']){
        const forged=unconfiguredWorkoutBinding({...req,defaultGymId});
        assert.equal(validateGymBindings(current,session,[registered,forged]).reason,'INVALID_UNCONFIGURED_WORKOUT_CONTEXT');
    }
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);return true;
    }};
    let elapsedMs=0,ids=0;
    const clock=()=>({wallMs:Date.parse('2026-12-01T15:00:00Z')+elapsedMs,elapsedMs,timebaseId:'partial-gym'});
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=> '2026-12-01',newId:()=> 'partial-'+(++ids)});
    assert.equal((await screen.read()).status,'training_screen_ready');
    const equipment=await screen.reviewEquipment();
    assert.equal(equipment.status,'screen_equipment_review',JSON.stringify(equipment).slice(0,2000));
    assert.equal(equipment.bindings.find(b=>b.slotId===req.slotId).review.manualContext,true);
    const preview=await screen.reviewStart({workspaceRevision:current.revision,calibrations:[]});
    assert.equal(preview.status,'workout_start_review',JSON.stringify(preview).slice(0,3000));
    assert.equal(preview.issuance.exercises.find(e=>e.identity.slotId===req.slotId).firstExposureLoad.policyVersion,'unconfigured-manual-load-v1');
    assert.ok(preview.rows.every(r=>r.target.load===null));
    assert.deepEqual(current,before);
    const start=await screen.acceptStart();assert.equal(start.status,'training_ready',JSON.stringify(start).slice(0,3000));
    // Reuse the actual active session to verify the UI-requested metadata path.
    const active=structuredClone(current.activeWorkout),activePlans=structuredClone(current.plans);
    assert.equal((await screen.reviewProfileChange({workspaceRevision:current.revision,type:'profile',value:{}})).reason,'PROFILE_VIEW_STALE_OR_ACTIVE');
    for(const [type,value] of [['exercise_setup',{exerciseId:'db_curl',fields:[{key:'seat',value:'4'}]}],
        ['exercise_favorite',{exerciseId:'db_curl',favorite:true}]]){
        elapsedMs+=1000;
        const reviewed=await screen.reviewProfileChange({workspaceRevision:current.revision,type,value});
        assert.equal(reviewed.status,'profile_change_review',JSON.stringify(reviewed).slice(0,2000));
        assert.equal((await screen.acceptProfileChange({accepted:true,fingerprint:'wrong'})).reason,'EXACT_PROFILE_CHANGE_APPROVAL_REQUIRED');
        const saved=await screen.acceptProfileChange({accepted:true,fingerprint:reviewed.approvalFingerprint});
        assert.equal(saved.status,'profile_event_ready',JSON.stringify(saved).slice(0,2000));
        assert.deepEqual(current.activeWorkout,active);assert.deepEqual(current.plans,activePlans);
    }
    const activeScreen=await screen.read();
    assert.equal(activeScreen.exerciseSetups.find(e=>e.exerciseId==='db_curl').fields[0].value,'4');
    assert.equal(activeScreen.exerciseFavorites.find(e=>e.exerciseId==='db_curl').favorite,true);
    console.log('M3E_LIVE_PROFILE_METADATA',JSON.stringify({actualScreen:true,setup:true,favorite:true,unrelatedProfileLocked:true,wrongApprovalRefused:true,workoutUnchanged:true,plansUnchanged:true}));
    for(const row of current.activeWorkout.rows){
        elapsedMs+=1000;
        const actual={load:row.identity.slotId===req.slotId?17.5:30,reps:10,rir:2,unit:'lb'};
        const logged=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'complete',rowId:row.id,actual});
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,3000));
    }
    elapsedMs+=1000;
    const done=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'finish'});
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,3000));
    const manual=current.coachingReceipts.find(r=>r.identity.slotId===req.slotId);
    const exact=current.coachingReceipts.find(r=>r.identity.slotId==='upper:curl');
    assert.equal(manual.identity.gymId,'unconfigured-training-v1:g');assert.equal(exact.identity.gymId,'g');
    assert.ok(manual.sets.every(s=>s.load===17.5&&s.recordIneligible===true));
    assert.ok(exact.sets.every(s=>s.load===30&&s.recordIneligible!==true));
    assert.deepEqual(current.gymRegistry,before.gymRegistry);assert.deepEqual(current.history,before.history);
    const restored=restoreWorkout(JSON.parse(JSON.stringify(current.finishedWorkouts[0])));
    assert.equal(restored.status,'session_ready');assert.deepEqual(workoutReceipts(restored.state).receipts,current.coachingReceipts);
    console.log('M3E_PARTIAL_GYM_MIXED_ISSUANCE',JSON.stringify({actualAdapter:true,manualScope:manual.identity.gymId,registeredScope:exact.identity.gymId,manualSets:3,exactSets:3,forgeryRefused:true,registeredDowngradeRefused:true,coldReplay:true,registryUnchanged:true}));
});


for(const [partial,firstExposure,multi,multiBlocked] of [[false,false],[true,false],[true,true],[true,true,true,false],[true,true,true,true]])test('actual live substitution preserves completed sets and original progression with atomic reviewed replacement '+(multi?(multiBlocked?'cumulative visit cap':'multiple partial substitutions'):firstExposure?'registered first exposure':partial?'partial':'full'),async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {reviewScheduledLiveSubstitution}=await import('./scheduled-workout.mjs');
    const preferences={split:'full_body',includeWarmups:false},visit=(id,exerciseId)=>({id,exerciseId,dayId:'upper',
        requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'});
    const phase=id=>({id,phase:'hypertrophy_accumulation',weeks:1,doseCurve:{entryPermille:1000,exitPermille:1000},
        days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:multi&&!multiBlocked?4:3,maxBarbellVisits:0}],
        visits:[visit('upper:curl','db_curl'),visit('upper:extension','overhead_cable_triceps')],
        minimumWorkingSets:6,maximumWorkingSets:6,minimumPreviousSetRatioPermille:1000,maximumPreviousSetRatioPermille:1000});
    const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['dumbbell','cable'],allowBodyweight:false,excludedExerciseIds:[],
        athleteDoseBounds:['biceps','triceps'].map(m=>({id:'direct.'+m,min:3000,preferred:3000,max:4000,weight:3})),phases:[phase('h1'),phase('h2'),phase('h3')]}};
    const initial={revision:0,plans:[]},created=await reviewPlanOperation(initial,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'v1',newPlanId:'p',
        preferences,construction,calendar:{},recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
    let w=(await applyPlanOperation(initial,created,{accepted:true,fingerprint:created.approvalFingerprint})).workspace;
    const inventory={kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5};
    const gym={id:'g',label:'Synthetic gym',active:true,equipment:['dumbbell','cable'],stocks:[{id:'stock',label:'Stock',inventory}],
        movements:['db_curl','cable_curl','overhead_cable_triceps',...(multi?['cable_triceps']:[])].map(exerciseId=>({exerciseId,defaultId:'machine-a',variants:[{id:'machine-a',label:'A',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const rq={operationId:'live-swap-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]},gr=await reviewGymRegistryUpdate(w,rq);
    assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));w=(await applyGymRegistryUpdate(w,{request:rq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    if(!firstExposure){const first=startScheduledWorkout(w,startReq(w,'2026-12-01','live-source'));assert.equal(first.status,'training_ready',JSON.stringify(first).slice(0,2000));w=complete(first.workspace).result.workspace;}
    const previous=structuredClone(w.coachingReceipts??[]),plan=structuredClone(w.plans[0].weeks.map(q=>q.sessions)),gymBefore=structuredClone(w.gymRegistry);
    let serial=0,elapsedMs=0;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> firstExposure?'2026-12-01':'2026-12-08',clock:()=>({timebaseId:'live-replace-test',elapsedMs,wallMs:Date.UTC(2026,11,firstExposure?1:8,15)+elapsedMs}),newId:()=> 'swap-'+(++serial)});
    assert.equal((await screen.read()).status,'training_screen_ready');
    const start=await screen.reviewStart({workspaceRevision:w.revision,calibrations:[]});assert.equal(start.status,'workout_start_review',JSON.stringify({reason:start.reason,detail:start.detail}).slice(0,3000));assert.equal((await screen.acceptStart()).status,'training_ready');
    const issued=structuredClone(w.activeWorkout.issuance),other=w.activeWorkout.rows.find(r=>r.identity.slotId==='upper:extension');
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:other.id,actual:{load:firstExposure?(other.target.load??40):other.target.load,reps:12,rir:2,unit:'lb'}})).status,'training_ready');
    const retained=structuredClone(w.activeWorkout.rows.find(r=>r.id===other.id)),sourceSlotId='upper:curl';
    let preserved=null;
    if(partial){
        const row=w.activeWorkout.rows.find(r=>r.identity.slotId===sourceSlotId);
        if(firstExposure){
            assert.equal(row.issuedTarget.load,null);
            assert.equal(issued.exercises.find(e=>e.identity.slotId===sourceSlotId).firstExposureLoad.policyVersion,'first-exposure-load-v2');
            const unchanged=structuredClone(w);
            elapsedMs+=1000;
            assert.notEqual((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual:{load:41,reps:12,rir:2,unit:'lb'}})).status,'training_ready');
            assert.deepEqual(w,unchanged);
        }
        elapsedMs+=1000;
        assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual:{load:firstExposure?(row.target.load??40):row.target.load,reps:12,rir:2,unit:'lb'}})).status,'training_ready');
        preserved=structuredClone(w.activeWorkout.rows.find(r=>r.id===row.id));
    }
    const options=await screen.readLiveSubstitutionOptions({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,sourceSlotId});
    assert.equal(options.status,'live_substitution_options_ready',JSON.stringify(options).slice(0,3000));
    assert.equal(options.sets,partial?2:3);if(partial)assert.equal(options.preservedSets,1);
    const {compatibleLiveSubstitution}=await import('./session-runtime.mjs');
    const source=issued.exercises.find(e=>e.identity.slotId===sourceSlotId);
    const catalogEntry=id=>EXERCISES.find(e=>e.id===id);
    assert.ok(options.options.every(o=>o.loads.length>0&&compatibleLiveSubstitution(source,catalogEntry(o.exerciseId))&&
        !issued.exercises.some(e=>e.identity.exerciseId===o.exerciseId)));
    assert.equal(compatibleLiveSubstitution(source,catalogEntry('db_curl')),false);
    assert.equal(compatibleLiveSubstitution(source,catalogEntry('overhead_cable_triceps')),false);
    assert.equal(compatibleLiveSubstitution({...source,targets:source.targets.map(t=>({...t,reps:999}))},catalogEntry('cable_curl')),false);
    assert.equal(compatibleLiveSubstitution({...source,targets:[]},catalogEntry('cable_curl')),false);
    const option=options.options.find(o=>o.exerciseId==='cable_curl');assert.ok(option);
    const choice={sourceSlotId,exerciseId:'cable_curl',gymId:option.gymId,equipmentInstanceId:option.equipmentInstanceId,attachmentId:option.attachmentId,unit:option.unit,load:30};
    const before=structuredClone(w),args={workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,choice};
    assert.notEqual((await screen.reviewLiveSubstitution({...args,choice:{...choice,load:31}})).status,'live_substitution_review');
    assert.notEqual((await screen.reviewLiveSubstitution({...args,choice:{...choice,sourceSlotId:'upper:extension'}})).status,'live_substitution_review');
    const reviewed=await screen.reviewLiveSubstitution(args);assert.equal(reviewed.status,'live_substitution_review',JSON.stringify(reviewed).slice(0,3000));
    assert.equal(reviewed.audit.beforeSets,reviewed.audit.afterSets);assert.deepEqual(w,before);
    assert.equal(reviewed.policyVersion,partial?'live-substitution-v2':'live-substitution-v1');
    if(partial){
        assert.deepEqual(reviewed.preservedRowIds,[preserved.id]);
        assert.equal(reviewed.sourceRowIds.length,2);
        // Two visits add one setup but remove one intra-visit rest.
        // The canonical time oracle is setup + sets*active + (sets-1)*rest.
        assert.equal(reviewed.audit.afterSeconds-reviewed.audit.beforeSeconds,
            reviewed.setupSeconds-source.targets[0].restSeconds);
    }
    const forged=structuredClone(reviewed);forged.audit.afterSets++;
    assert.equal((await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:forged,accepted:true})).reason,'EXACT_LIVE_SUBSTITUTION_APPROVAL_REQUIRED');
    assert.deepEqual(w,before);
    elapsedMs+=1000;const applied=await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:reviewed,accepted:true});
    assert.equal(applied.status,'training_ready',JSON.stringify({reason:applied.reason,detail:applied.detail}).slice(0,3000));
    assert.deepEqual(w.activeWorkout.issuance,issued);assert.deepEqual(w.activeWorkout.rows.find(r=>r.id===other.id),retained);
    assert.ok(w.activeWorkout.rows.filter(r=>r.identity.slotId===sourceSlotId&&r.id!==preserved?.id).every(r=>r.status==='skipped'&&r.actual===null&&r.liveSubstituted));
    if(partial)assert.deepEqual(w.activeWorkout.rows.find(r=>r.id===preserved.id),preserved);
    const undo=await screen.reviewLiveSubstitutionUndo({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,sourceSlotId});
    assert.equal(undo.status,'live_substitution_undo_review',JSON.stringify(undo).slice(0,3000));
    elapsedMs+=1000;
    const undone=await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:undo,accepted:true});
    assert.equal(undone.status,'training_ready',JSON.stringify({reason:undone.reason,detail:undone.detail}).slice(0,3000));
    assert.deepEqual(w.activeWorkout.rows,before.activeWorkout.rows);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).state,w.activeWorkout);
    const reapplied=await screen.reviewLiveSubstitution({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,choice});
    assert.equal(reapplied.status,'live_substitution_review',JSON.stringify(reapplied).slice(0,3000));
    elapsedMs+=1000;
    assert.equal((await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:reapplied,accepted:true})).status,'training_ready');
    const replacement=w.activeWorkout.rows.filter(r=>r.identity.slotId===reapplied.identity.slotId);assert.equal(replacement.length,partial?2:3);
    assert.ok(replacement.every(r=>r.identity.exerciseId==='cable_curl'&&r.target.load===30));
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).state,w.activeWorkout);
    let secondApplied=null;
    if(multi){
        const secondSlot='upper:extension',priorState=structuredClone(w);
        const query=()=>({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision});
        const secondOptions=await screen.readLiveSubstitutionOptions({...query(),sourceSlotId:secondSlot});
        assert.equal(secondOptions.status,'live_substitution_options_ready',JSON.stringify(secondOptions).slice(0,3000));
        const opt=secondOptions.options.find(o=>o.exerciseId==='cable_triceps');assert.ok(opt,JSON.stringify(secondOptions).slice(0,3000));
        const secondChoice={sourceSlotId:secondSlot,exerciseId:opt.exerciseId,gymId:opt.gymId,equipmentInstanceId:opt.equipmentInstanceId,attachmentId:opt.attachmentId,unit:opt.unit,load:35};
        const second=await screen.reviewLiveSubstitution({...query(),choice:secondChoice});
        if(multiBlocked){
            assert.equal(second.reason,'LIVE_SUBSTITUTION_DOSE_OR_TIME_REFUSED',JSON.stringify(second).slice(0,3000));
            assert.deepEqual(w,priorState);
            console.log('M3E_CUMULATIVE_SUBSTITUTION_CAP_REFUSED',JSON.stringify({actualScreen:true,firstAccepted:true,secondRefused:true,unchanged:true}));
        }else{
            assert.equal(second.status,'live_substitution_review',JSON.stringify(second).slice(0,3000));
            assert.equal(second.audit.beforeSets,reapplied.audit.afterSets);
            assert.equal(second.audit.beforeSeconds,reapplied.audit.afterSeconds);
            assert.deepEqual(second.preservedRowIds,[other.id]);
            assert.notEqual((await screen.readLiveSubstitutionOptions({...query(),sourceSlotId})).status,'live_substitution_options_ready');
            const {reviewLiveSubstitution}=await import('./session-runtime.mjs'),forgedSecond=structuredClone(second);
            forgedSecond.audit.beforeSeconds++;
            assert.equal(reviewLiveSubstitution(w.activeWorkout,forgedSecond).reason,'LIVE_SUBSTITUTION_CUMULATIVE_AUDIT_REQUIRED');
            assert.notEqual((await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:forgedSecond,accepted:true})).status,'training_ready');
            assert.deepEqual(w,priorState);
            elapsedMs+=1000;assert.equal((await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:second,accepted:true})).status,'training_ready');
            assert.equal(w.activeWorkout.liveAddedExercises.length,2);
            assert.deepEqual(w.activeWorkout.rows.find(r=>r.id===other.id),retained);
            assert.deepEqual(w.activeWorkout.rows.find(r=>r.id===preserved.id),preserved);
            assert.deepEqual(w.activeWorkout.rows.filter(r=>r.identity.slotId===reapplied.identity.slotId),replacement);
            assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).state,w.activeWorkout);
            const undoSecond=await screen.reviewLiveSubstitutionUndo({...query(),sourceSlotId:secondSlot});
            assert.equal(undoSecond.status,'live_substitution_undo_review');
            elapsedMs+=1000;assert.equal((await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:undoSecond,accepted:true})).status,'training_ready');
            assert.deepEqual(w.activeWorkout.rows,priorState.activeWorkout.rows);
            assert.deepEqual(w.activeWorkout.liveAddedExercises,priorState.activeWorkout.liveAddedExercises);
            secondApplied=await screen.reviewLiveSubstitution({...query(),choice:secondChoice});
            assert.equal(secondApplied.status,'live_substitution_review');
            elapsedMs+=1000;assert.equal((await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:secondApplied,accepted:true})).status,'training_ready');
        }
    }
    for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
        elapsedMs+=1000;const logged=await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual:{load:firstExposure?(row.target.load??40):row.target.load,reps:12,rir:2,unit:'lb'}});
        assert.equal(logged.status,'training_ready',JSON.stringify({reason:logged.reason,detail:logged.detail}).slice(0,3000));
    }
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    const finished=w.finishedWorkouts.at(-1),receipts=w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId);
    assert.equal(receipts.length,secondApplied?4:partial?3:2);
    const partialReceipt=receipts.find(r=>r.identity.exerciseId==='db_curl');
    if(partial){
        assert.equal(partialReceipt.partialLiveSubstitution,true);
        assert.equal(partialReceipt.plannedWorkingSets,3);
        assert.deepEqual(partialReceipt.sets.map(r=>[r.position,r.status,r.omissionReason??null]),[[1,'performed',null],[2,'skipped','LIVE_SUBSTITUTION'],[3,'skipped','LIVE_SUBSTITUTION']]);
        assert.equal(partialReceipt.sets[0].load,preserved.actual.load);
    }else assert.equal(partialReceipt,undefined);
    const replacementReceipt=receipts.find(r=>r.identity.exerciseId==='cable_curl');assert.equal(replacementReceipt.liveSubstitution.sourceExerciseId,'db_curl');
    assert.ok(replacementReceipt.sets.every(r=>r.load===30&&r.status==='performed'));assert.deepEqual(w.coachingReceipts.slice(0,previous.length),previous);
    const cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.equal(cold.status,'session_ready');assert.deepEqual(cold.state,finished);assert.deepEqual(workoutReceipts(cold.state).receipts,receipts);
    assert.deepEqual(w.plans[0].weeks.map(q=>q.sessions),plan);assert.deepEqual(w.gymRegistry,gymBefore);
    const next=startReq(w,firstExposure?'2026-12-08':'2026-12-15','live-original-return');delete next.equipment.find(e=>e.slotId===sourceSlotId).calibrationLoad;
    const returned=startScheduledWorkout(w,next);assert.equal(returned.status,'training_ready',JSON.stringify({reason:returned.reason,detail:returned.detail}).slice(0,3000));
    assert.equal(returned.reviews.find(r=>r.slotId===sourceSlotId).referenceId,partial?partialReceipt.receiptId:previous.find(r=>r.identity.slotId===sourceSlotId).receiptId);
    if(partial){
        assert.deepEqual(returned.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===sourceSlotId).map(r=>r.target.load),
            before.activeWorkout.rows.filter(r=>r.identity.slotId===sourceSlotId).map(r=>firstExposure?40:r.target.load));
        if(firstExposure){assert.equal(partialReceipt.firstExposureLoad,'first-exposure-load-v2');console.log('M3E_REGISTERED_FIRST_EXPOSURE_PARTIAL_SWAP',JSON.stringify({actualScreen:true,issuedUnset:true,exactStock:true,preservedSets:1,replacementSets:2,conservativeNextLoad:40,coldReplay:true,exactUndo:true}));}
        console.log('M3E_PARTIAL_LIVE_SUBSTITUTION',JSON.stringify({actualScreen:true,preservedSets:1,replacementSets:2,exactUndo:true,sourceReceipt:true,originalLoadHeld:true,coldReplay:true,planUnchanged:true}));
    }
    if(secondApplied){
        const secondReceipt=receipts.find(r=>r.identity.exerciseId==='overhead_cable_triceps'),secondReplacement=receipts.find(r=>r.identity.exerciseId==='cable_triceps');
        assert.equal(secondReceipt.partialLiveSubstitution,true);
        assert.deepEqual(secondReceipt.sets.map(r=>r.status),['performed','skipped','skipped']);
        assert.equal(secondReceipt.sets[0].load,40);
        assert.equal(secondReplacement.liveSubstitution.sourceExerciseId,'overhead_cable_triceps');
        assert.ok(secondReplacement.sets.every(r=>r.load===35&&r.status==='performed'));
        assert.deepEqual(returned.workspace.activeWorkout.rows.filter(r=>r.identity.slotId==='upper:extension').map(r=>r.target.load),[40,40,40]);
        console.log('M3E_MULTIPLE_LIVE_SUBSTITUTIONS',JSON.stringify({actualScreen:true,substitutions:2,preservedSets:2,replacementSets:4,receipts:4,cumulativeAudit:true,forgeryRefused:true,exactUndo:true,coldReplay:true,originalLoadsHeld:true,planUnchanged:true}));
    }
    if(!partial)console.log('M3E_ACTUAL_LIVE_SUBSTITUTION',JSON.stringify({actualScreen:true,exactOptionEligibility:true,undoAndReapply:true,priorSetUnchanged:true,forgeryRefused:true,wrongStockRefused:true,startedSlotRefused:true,threeReplacementSets:true,sourceReceiptNotFabricated:true,originalReturn:true,coldReplay:true,planUnchanged:true}));
});


for(const [partial,mixed] of [[false,false],[true,false],[false,true],[true,true]])test('actual logical live substitution requires confirmed stock and preserves unconfigured history '+JSON.stringify({partial,mixed}),async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const preferences={split:'full_body',includeWarmups:false},visit=(id,exerciseId)=>({id,exerciseId,dayId:'upper',
        requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'});
    const phase=id=>({id,phase:'hypertrophy_accumulation',weeks:1,doseCurve:{entryPermille:1000,exitPermille:1000},
        days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:3,maxBarbellVisits:0}],
        visits:[visit('upper:curl','db_curl'),visit('upper:extension','overhead_cable_triceps')],
        minimumWorkingSets:6,maximumWorkingSets:6,minimumPreviousSetRatioPermille:1000,maximumPreviousSetRatioPermille:1000});
    const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['dumbbell','cable'],allowBodyweight:false,excludedExerciseIds:[],
        athleteDoseBounds:['biceps','triceps'].map(m=>({id:'direct.'+m,min:3000,preferred:3000,max:4000,weight:3})),phases:[phase('h1'),phase('h2'),phase('h3')]}};
    const initial={revision:0,plans:[]},created=await reviewPlanOperation(initial,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'v1',newPlanId:'p',
        preferences,construction,calendar:{},recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
    let w=(await applyPlanOperation(initial,created,{accepted:true,fingerprint:created.approvalFingerprint})).workspace;

    if(mixed){
        const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
        const gym={id:'g',label:'Partial gym',active:true,equipment:['dumbbell','cable'],
            stocks:[{id:'stock',label:'Stock',inventory:{kind:'exact',unit:'kg',loads:[15,17.5,20,22.5]}},
                {id:'limit',label:'Stack limit',inventory:{kind:'deferred',scope:'limit:machine',unit:'kg',maximum:22.5}}],
            movements:[{exerciseId:'overhead_cable_triceps',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
        const q={operationId:'mixed-live-swap',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
        const review=await reviewGymRegistryUpdate(w,q);assert.equal(review.status,'gym_registry_review',JSON.stringify(review));
        w=(await applyGymRegistryUpdate(w,{request:q,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}})).workspace;
    }
    const plan=structuredClone(w.plans[0].weeks.map(q=>q.sessions)),history=structuredClone(w.history),gymBefore=structuredClone(w.gymRegistry);
    let serial=0,elapsedMs=0;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({timebaseId:'logical-live-replace',elapsedMs,wallMs:Date.UTC(2026,11,1,15)+elapsedMs}),newId:()=> 'logical-swap-'+(++serial)});
    const start=await screen.reviewStart({workspaceRevision:w.revision,manualUnit:'kg'});
    assert.equal(start.status,'workout_start_review',JSON.stringify(start).slice(0,3000));
    assert.ok(start.rows.filter(r=>r.identity.slotId==='upper:curl').every(r=>r.target.load===null&&r.target.unit==='kg'));
    assert.equal((await screen.acceptStart()).status,'training_ready');
    const issued=structuredClone(w.activeWorkout.issuance),other=w.activeWorkout.rows.find(r=>r.identity.slotId==='upper:extension');
    elapsedMs+=1000;
    assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:other.id,actual:{load:17.5,reps:12,rir:2,unit:'kg'}})).status,'training_ready');
    const retained=structuredClone(w.activeWorkout.rows.find(r=>r.id===other.id)),sourceSlotId='upper:curl';
    let preserved;
    if(partial){
        const row=w.activeWorkout.rows.find(r=>r.identity.slotId===sourceSlotId);
        elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual:{load:17.5,reps:12,rir:2,unit:'kg'}})).status,'training_ready');
        preserved=structuredClone(w.activeWorkout.rows.find(r=>r.id===row.id));
    }
    const options=await screen.readLiveSubstitutionOptions({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,sourceSlotId});
    assert.equal(options.status,'live_substitution_options_ready',JSON.stringify(options).slice(0,3000));
    assert.ok(options.options.length>0&&options.options.every(o=>o.requiresManualInventory===true&&o.loads.length===0&&o.gymId===(mixed?'unconfigured-training-v1:g':'unconfigured-training-v1')));
    assert.equal(options.sets,partial?2:3);if(partial)assert.equal(options.preservedSets,1);
    const option=options.options.find(o=>o.exerciseId==='cable_curl');assert.ok(option);
    const choice={sourceSlotId,exerciseId:option.exerciseId,gymId:option.gymId,equipmentInstanceId:option.equipmentInstanceId,attachmentId:option.attachmentId,unit:'kg',load:20,
        manualInventory:{kind:'exact',unit:'kg',loads:[15,17.5,20,22.5]}};
    const before=structuredClone(w),args={workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,choice};
    const {manualInventory,...unconfirmed}=choice;
    for(const bad of [unconfirmed,{...choice,load:21},{...choice,gymId:'g'},{...choice,manualInventory:{...manualInventory,unit:'lb'}},
        {...choice,manualInventory:{...manualInventory,loads:[20,15]}},{...choice,manualInventory:{...manualInventory,loads:[20,20]}}])
        assert.notEqual((await screen.reviewLiveSubstitution({...args,choice:bad})).status,'live_substitution_review');
    if(mixed)assert.notEqual((await screen.reviewLiveSubstitution({...args,choice:{...choice,manualInventory:{...manualInventory,loads:[20,25]}}})).status,'live_substitution_review');
    const reviewed=await screen.reviewLiveSubstitution(args);
    assert.equal(reviewed.status,'live_substitution_review',JSON.stringify(reviewed).slice(0,3000));assert.equal(reviewed.policyVersion,partial||mixed?'live-substitution-logical-v2':'live-substitution-logical-v1');
    if(partial)assert.deepEqual(reviewed.preservedRowIds,[preserved.id]);
    assert.deepEqual(reviewed.inventory,manualInventory);assert.deepEqual(w,before);
    elapsedMs+=1000;assert.equal((await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:reviewed,accepted:true})).status,'training_ready');
    const undo=await screen.reviewLiveSubstitutionUndo({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,sourceSlotId});
    assert.equal(undo.status,'live_substitution_undo_review');elapsedMs+=1000;
    assert.equal((await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:undo,accepted:true})).status,'training_ready');
    assert.deepEqual(w.activeWorkout.rows,before.activeWorkout.rows);
    const again=await screen.reviewLiveSubstitution({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,choice});
    assert.equal(again.status,'live_substitution_review');elapsedMs+=1000;
    assert.equal((await screen.acceptLiveSubstitution({workspaceRevision:w.revision,review:again,accepted:true})).status,'training_ready');
    const replacement=w.activeWorkout.rows.filter(r=>r.identity.slotId===again.identity.slotId);
    assert.equal(replacement.length,partial?2:3);if(partial)assert.deepEqual(w.activeWorkout.rows.find(r=>r.id===preserved.id),preserved);assert.ok(replacement.every(r=>r.target.load===20));
    assert.deepEqual(w.activeWorkout.issuance,issued);assert.deepEqual(w.activeWorkout.rows.find(r=>r.id===other.id),retained);
    elapsedMs+=1000;const unchanged=structuredClone(w);
    assert.notEqual((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:replacement[0].id,actual:{load:21,reps:12,rir:2,unit:'kg'}})).status,'training_ready');
    assert.deepEqual(w,unchanged);
    for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
        elapsedMs+=1000;const logged=await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual:{load:row.target.load??17.5,reps:12,rir:2,unit:'kg'}});
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,3000));
    }
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    const finished=w.finishedWorkouts.at(-1),receipts=w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId);
    assert.equal(receipts.length,partial?3:2);
    const sourceReceipt=receipts.find(r=>r.identity.exerciseId==='db_curl');
    if(partial){
        assert.equal(sourceReceipt.partialLiveSubstitution,true);assert.equal(sourceReceipt.manualLoadContext,'unconfigured-manual-load-v1');
        assert.deepEqual(sourceReceipt.sets.map(r=>r.status),['performed','skipped','skipped']);
        assert.equal(sourceReceipt.sets[0].load,17.5);assert.equal(sourceReceipt.sets[0].recordIneligible,true);
    }else assert.equal(sourceReceipt,undefined);
    assert.ok(receipts.find(r=>r.identity.exerciseId==='cable_curl').sets.every(r=>r.load===20&&r.recordIneligible===true));
    const cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.equal(cold.status,'session_ready');assert.deepEqual(cold.state,finished);
    assert.deepEqual(workoutReceipts(cold.state).receipts,receipts);assert.deepEqual(w.gymRegistry,gymBefore);
    assert.deepEqual(w.plans[0].weeks.map(q=>q.sessions),plan);assert.deepEqual(w.history,history);
    console.log('M3E_LOGICAL_LIVE_SUBSTITUTION',JSON.stringify({actualScreen:true,confirmedStock:true,wrongStockRefused:true,undoReapply:true,partial,mixed,preservedSets:partial?1:0,replacementSets:partial?2:3,physicalPRExcluded:true,registryUnchanged:true,coldReplay:true,planUnchanged:true}));
});


test('durable preferred unit controls actual manual workout issuance after reopening and preserves explicit override',async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    let w=setup(),serial=0,elapsedMs=0;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({timebaseId:'durable-unit-test',elapsedMs,wallMs:Date.UTC(2026,11,1,15)+elapsedMs}),newId:()=> 'unit-'+(++serial)});
    let screen=reopen();const initial=await screen.read();assert.equal(initial.preferredUnit,'lb');assert.equal(initial.preferredUnitEventId,null);
    const before=structuredClone(w),review=await screen.reviewProfileChange({workspaceRevision:w.revision,type:'preferred_unit',value:{unit:'kg'}});
    assert.equal(review.status,'profile_change_review',JSON.stringify(review));assert.deepEqual(w,before);
    assert.equal((await screen.acceptProfileChange({accepted:true,fingerprint:'bad'})).reason,'EXACT_PROFILE_CHANGE_APPROVAL_REQUIRED');
    assert.equal((await screen.acceptProfileChange({accepted:true,fingerprint:review.approvalFingerprint})).status,'profile_event_ready');
    assert.deepEqual(w.plans,before.plans);assert.deepEqual(w.history,before.history);assert.equal(w.gymRegistry,before.gymRegistry);
    w=JSON.parse(JSON.stringify(w));screen=reopen();const cold=await screen.read();assert.equal(cold.preferredUnit,'kg');assert.ok(cold.preferredUnitEventId);
    const equipment=await screen.reviewEquipment();assert.equal(equipment.status,'screen_equipment_review');assert.ok(equipment.bindings.every(b=>b.review.binding.inventory.unit==='kg'));
    const override=await screen.reviewStart({workspaceRevision:w.revision,manualUnit:'lb'});assert.equal(override.status,'workout_start_review');assert.ok(override.rows.every(r=>r.target.unit==='lb'));
    const preferred=await screen.reviewStart({workspaceRevision:w.revision});assert.equal(preferred.status,'workout_start_review');assert.ok(preferred.rows.every(r=>r.target.unit==='kg'));
    assert.equal((await screen.acceptStart()).status,'training_ready');
    assert.equal((await screen.reviewProfileChange({workspaceRevision:w.revision,type:'preferred_unit',previousEventId:cold.preferredUnitEventId,value:{unit:'lb'}})).reason,'PROFILE_VIEW_STALE_OR_ACTIVE');
    for(const row of w.activeWorkout.rows){elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual:{load:17.5,reps:10,rir:2,unit:'kg'}})).status,'training_ready');}
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    const receipts=structuredClone(w.coachingReceipts),finished=structuredClone(w.finishedWorkouts);
    const changed=await screen.reviewProfileChange({workspaceRevision:w.revision,type:'preferred_unit',previousEventId:cold.preferredUnitEventId,value:{unit:'lb'}});
    assert.equal(changed.status,'profile_change_review',JSON.stringify(changed));assert.equal((await screen.acceptProfileChange({accepted:true,fingerprint:changed.approvalFingerprint})).status,'profile_event_ready');
    assert.deepEqual(w.coachingReceipts,receipts);assert.deepEqual(w.finishedWorkouts,finished);assert.equal((await screen.read()).preferredUnit,'lb');
    console.log('M3E_DURABLE_PREFERRED_UNIT',JSON.stringify({actualScreen:true,coldReopen:true,manualDefault:'kg',explicitOverride:'lb',activeLocked:true,actualHistoryUnchanged:true}));
});


for(const variant of ['program','cycle','mixed-phase cycle','strength-prefix cycle','terminal strength program'])test('actual fixed native program converts to Auto Coach without rewriting existing training '+variant,async()=>{
    const terminalStrength=variant==='terminal strength program';
    const multi=variant!=='program'&&!terminalStrength,mixed=variant==='mixed-phase cycle',strength=variant==='strength-prefix cycle'||terminalStrength;
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const preferences={split:'full_body',includeWarmups:false},visit=(id,exerciseId)=>({id,exerciseId,dayId:'upper',
        requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'});
    const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['dumbbell','cable'],
        allowBodyweight:false,excludedExerciseIds:[],athleteDoseBounds:['biceps','triceps'].map(m=>({id:'direct.'+m,min:3000,preferred:3000,max:4000,weight:3})),
        phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:2,doseCurve:{entryPermille:1000,exitPermille:1000},
            days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:3,maxBarbellVisits:0}],
            visits:[visit('upper:curl','db_curl'),visit('upper:extension','overhead_cable_triceps')],
            minimumWorkingSets:6,maximumWorkingSets:6,minimumPreviousSetRatioPermille:1000,maximumPreviousSetRatioPermille:1000}]}};
    if(multi)construction.input.phases.push({...structuredClone(construction.input.phases[0]),id:'h2'});
    if(mixed)construction.input.phases[0].phase='mixed_accumulation';
    if(strength){
        construction.input.equipment.push('barbell','bench','rack');
        const [first,last]=construction.input.phases;
        first.phase='strength_accumulation';first.days[0].maxBarbellVisits=1;
        first.visits.push({...visit('upper:bench','barbell_bench'),role:'primary_strength',restSeconds:240});
        first.minimumWorkingSets=9;first.maximumWorkingSets=9;
        first.days[0].maximumSeconds=3600;
        if(last){last.days[0].maximumSeconds=3600;last.minimumPreviousSetRatioPermille=600;}
    }
    const completeFixture=state=>{
        if(!strength)return complete(state).result.workspace;
        let w=state;
        for(const row of w.activeWorkout.rows){
            const result=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,actual:{load:row.issuedTarget.load??40,reps:row.target.reps,rir:row.target.rir,unit:'lb'}}));
            assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,3000));w=result.workspace;
        }
        const done=applyScheduledWorkoutEvent(w,event(w,'finish'));assert.equal(done.status,'training_ready');return done.workspace;
    };
    const originalWeeks=multi?4:2;
    const initial={revision:0,plans:[],history:[{id:'retained-legacy-reference'}]};
    const created=await reviewPlanOperation(initial,{operation:multi?'create_cycle':'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'v1',newPlanId:'p',
        preferences,construction,calendar:{},recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
    let w=(await applyPlanOperation(initial,created,{accepted:true,fingerprint:created.approvalFingerprint})).workspace;
    const first=startScheduledWorkout(w,startReq(w,'2026-12-01','fixed-before-coach'));
    assert.equal(first.status,'training_ready',JSON.stringify(first).slice(0,3000));
    const config=continuousPreset('auto_coach',{phase:false}).configuration;
    const req=state=>({operation:'configure_continuous',expectedWorkspaceRevision:state.revision,expectedPlanRevision:state.plans[0].revision,
        sourcePlanId:'p',targetPolicyVersion:'v1',configuration:config,conversion:'after_current_block'});
    assert.equal((await reviewPlanOperation(first.workspace,req(first.workspace))).status,'operation_unresolved');
    w=completeFixture(first.workspace);
    assert.equal(w.plans[0].weeks[0].status,'completed');assert.equal(w.plans[0].weeks[1].status,'planned');
    const before=structuredClone(w);
    let serial=0,now='2026-12-02';
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>now,
        clock:()=>({timebaseId:'fixed-coach-conversion',wallMs:Date.parse(now+'T15:00Z'),elapsedMs:0}),newId:()=> 'fixed-coach-'+(++serial)});
    let screen=reopen();assert.equal((await screen.read()).status,'training_screen_ready');
    const review=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:false}});
    assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3000));assert.deepEqual(w,before);
    assert.equal(review.proposal.transition.boundaryWeekId,before.plans[0].weeks.at(-1).id);
    assert.equal(review.proposal.diff[0].effective,multi?'after_existing_cycle':'after_current_block');
    assert.deepEqual(review.proposal.plan.weeks,before.plans[0].weeks);
    if(mixed)assert.deepEqual(review.proposal.plan.weeks.map(w=>w.phase),['mixed_accumulation','mixed_accumulation','hypertrophy_accumulation','hypertrophy_accumulation']);
    if(strength){assert.deepEqual(review.proposal.plan.weeks.map(w=>w.phase),terminalStrength?['strength_accumulation','strength_accumulation']:['strength_accumulation','strength_accumulation','hypertrophy_accumulation','hypertrophy_accumulation']);
        assert.ok(w.coachingReceipts.some(r=>r.identity.slotId==='upper:bench'&&r.sets.length===3));}
    const forged=structuredClone(review);forged.proposal.transition.boundaryWeekId='other';
    forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'FIXED_COACH_CONVERSION_REVIEW_CHANGED');
    assert.notEqual((await screen.acceptPlanSettings({accepted:true,fingerprint:'wrong'})).status,'transaction_committed');
    assert.deepEqual(w,before);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
    assert.deepEqual(w.plans[0].weeks,before.plans[0].weeks);assert.deepEqual(w.plans[0].calendar,before.plans[0].calendar);
    assert.deepEqual(w.coachingReceipts,before.coachingReceipts);assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.history,before.history);
    assert.deepEqual(w.plans[0].constructionRecipe,before.plans[0].constructionRecipe);
    assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true})).status,'transaction_undone');
    assert.equal(w.plans[0].continuous,undefined);
    const again=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:false}});
    assert.equal(again.status,'operation_review');
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:again.approvalFingerprint})).status,'transaction_committed');
    w=JSON.parse(JSON.stringify(w));screen=reopen();
    const cold=await screen.read();assert.equal(cold.view.plan.continuous.preset,'auto_coach');
    assert.equal((await screen.reviewNextBlock({workspaceRevision:w.revision})).reason,'TRAINING_BOUNDARY_NOT_COMPLETED');
    now='2026-12-08';const request=startReq(w,now,'fixed-final-workout');
    for(const e of request.equipment)delete e.calibrationLoad;
    const final=startScheduledWorkout(w,request);assert.equal(final.status,'training_ready',JSON.stringify(final).slice(0,3000));
    w=completeFixture(final.workspace);
    if(multi){
        assert.equal((await screen.reviewNextBlock({workspaceRevision:w.revision})).reason,'TRAINING_BOUNDARY_NOT_COMPLETED');
        for(const day of ['2026-12-15','2026-12-22']){
            now=day;const remaining=startReq(w,now,'fixed-cycle-'+day);
            for(const e of remaining.equipment)delete e.calibrationLoad;
            const started=startScheduledWorkout(w,remaining);
            assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,3000));
            w=completeFixture(started.workspace);
        }
    }
    now=multi?'2026-12-29':'2026-12-15';const completed=structuredClone(w);
    const renewal=await screen.reviewNextBlock({workspaceRevision:w.revision});
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,4000));
    assert.equal(renewal.action,'review_maintain_structure');assert.deepEqual(w,completed);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:renewal.review.approvalFingerprint})).status,'transaction_committed');
    assert.deepEqual(w.plans[0].weeks.slice(0,originalWeeks),completed.plans[0].weeks);assert.equal(w.plans[0].weeks.length,originalWeeks+1);
    assert.equal(w.plans[0].weeks[originalWeeks].status,'planned');assert.deepEqual(w.coachingReceipts,completed.coachingReceipts);
    const next=startReq(w,now,'converted-next-workout');for(const e of next.equipment)delete e.calibrationLoad;
    const issued=startScheduledWorkout(w,next);assert.equal(issued.status,'training_ready',JSON.stringify(issued).slice(0,3000));
    if(mixed){
        assert.deepEqual(w.plans[0].weeks.map(w=>w.phase),['mixed_accumulation','mixed_accumulation','hypertrophy_accumulation','hypertrophy_accumulation','hypertrophy_accumulation']);
        console.log('M3E_FIXED_MIXED_PHASE_AUTO_COACH_CONVERSION',JSON.stringify({actualScreen:true,completedWeeksPreserved:originalWeeks,terminalHypertrophyRenewal:true,renewedIssuance:true,historyUnchanged:true,undoReapply:true,coldReplay:true}));
    }
    if(terminalStrength){
        assert.equal(completed.coachingReceipts.filter(r=>r.identity.slotId==='upper:bench').length,2);
        const prior=completed.plans[0].weeks.at(-1),renewed=w.plans[0].weeks.at(-1);
        assert.equal(renewed.phase,'strength_accumulation');
        const bench=week=>week.sessions.flatMap(s=>s.exercises).find(e=>e.slotId==='upper:bench');
        assert.equal(bench(renewed).sets,bench(prior).sets);
        assert.equal(bench(renewed).prescription.role,'primary_strength');
        assert.deepEqual(bench(renewed).prescription.reps,bench(prior).prescription.reps);
        assert.equal(bench(renewed).prescription.restSeconds,bench(prior).prescription.restSeconds);
        assert.equal(issued.workspace.activeWorkout.rows.filter(r=>r.identity.slotId==='upper:bench'&&r.kind==='working').length,3);
        console.log('M3E_FIXED_TERMINAL_STRENGTH_COACH_CONVERSION',JSON.stringify({actualScreen:true,strengthWorkouts:2,completedWeeksPreserved:2,terminalStrengthRenewal:true,anchorSetsRetained:true,repRangeRetained:true,restRetained:true,renewedIssuance:true,historyUnchanged:true,undoReapply:true,coldReplay:true}));
    }
    if(strength&&!terminalStrength){
        assert.equal(completed.coachingReceipts.filter(r=>r.identity.slotId==='upper:bench').length,2);
        assert.equal(w.plans[0].weeks.at(-1).phase,'hypertrophy_accumulation');
        console.log('M3E_FIXED_STRENGTH_PREFIX_COACH_CONVERSION',JSON.stringify({actualScreen:true,strengthWorkouts:2,completedWeeksPreserved:4,terminalHypertrophyRenewal:true,renewedIssuance:true,historyUnchanged:true,undoReapply:true,coldReplay:true}));
    }
    console.log(multi?'M3E_FIXED_CYCLE_AUTO_COACH_CONVERSION':'M3E_FIXED_AUTO_COACH_CONVERSION',JSON.stringify({actualScreen:true,completedWeeksPreserved:originalWeeks,activeRefused:true,
        exactApproval:true,undoReapply:true,coldReplay:true,earlyRenewalRefused:true,actualRenewal:true,renewedIssuance:true,historyUnchanged:true}));
});

test('actual fixed Coach conversion identifies unfinished issued week',async()=>{
    const initial=setup(),issued=startScheduledWorkout(initial,startReq(initial,'2026-12-01','conversion-in-progress'));
    assert.equal(issued.status,'training_ready');
    const w=complete(issued.workspace).result.workspace;
    assert.equal(w.activeWorkout,null);assert.equal(w.plans[0].weeks[0].status,'issued');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const screen=createTrainingScreenSession(createBrowserTrainingController({read:async()=>structuredClone(w),
        compareAndSwap:async()=>{throw Error('REFUSAL_MUST_NOT_WRITE');}}),
        {today:()=> '2026-12-02',clock:()=>({wallMs:Date.parse('2026-12-02T15:00Z'),elapsedMs:0,timebaseId:'f8'}),newId:()=> 'f8'});
    const before=structuredClone(w);
    const result=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'auto_coach'});
    assert.equal(result.reason,'FIXED_COACH_CONVERSION_WEEK_IN_PROGRESS');
    assert.deepEqual(result.detail,{weekId:w.plans[0].weeks[0].id,absoluteWeek:1});
    assert.deepEqual(w,before);
    console.log('M3E_FIXED_COACH_IN_PROGRESS_WEEK',JSON.stringify({actualScreen:true,week:1,noWrites:true}));
});


for(const scenario of ['detached','fresh','fresh_planned'])test('actual standalone finished workout removal preflight preserves all stored evidence '+scenario,async()=>{
    const fresh=scenario!=='detached',planned=scenario==='fresh_planned';
    const {createFreshAuthorityGenesis,verifyBrowserEngineAuthority}=await import('./browser-engine-authority.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {reviewFreestyleRoutine}=await import('./scheduled-workout.mjs');
    const initial=fresh?await createFreshAuthorityGenesis('synthetic-removal-genesis'):{revision:0,plans:[],history:[]},gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],
        stocks:[{id:'rack',label:'rack',inventory:{kind:'exact',unit:'lb',loads:[20,30,40,50]}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'freestyle-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(initial,q);
    assert.equal(gr.status,'gym_registry_review');
    let current=(await applyGymRegistryUpdate(initial,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    let before=structuredClone(current);
    let loseResponse=false;
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);if(loseResponse){loseResponse=false;throw Error('lost response after write');}return true;
    }};
    let elapsedMs=0,ids=0;
    const clock=()=>({wallMs:Date.parse('2026-12-01T15:00:00Z')+elapsedMs,elapsedMs,timebaseId:'freestyle-blank-weight'});
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=> '2026-12-01',newId:()=> 'freestyle-blank-'+(++ids)});
    assert.equal((await screen.read()).status,'training_screen_selection_required');
    if(planned){
        const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
        const normalized=normalizeBuilderChoices({name:'Independent unissued program',operation:'create_program',goal:'manual',preset:'guided',
            experience:'novice',volumeApproach:'balanced',split:'full_body',count:3,minutes:120,barbellCap:2,automaticPairing:'none',
            strengthStyle:'straight_curve',allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
            equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
            musclePriorities:{},phases:[{phase:'hypertrophy_accumulation',weeks:2}],anchors:[],excludedExerciseIds:[],scheduleMode:'flexible'});
        assert.equal(normalized.status,'builder_ready',JSON.stringify(normalized));
        const created=await screen.reviewCreatePlan({...normalized,workspaceRevision:current.revision});
        assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:created.approvalFingerprint})).status,'transaction_committed');
        before=structuredClone(current);
    }
    const choices=[{exerciseId:'db_curl',gymId:'g',equipmentInstanceId:'A',attachmentId:'none',
        targets:Array.from({length:3},()=>({load:null,reps:10,rir:2,restSeconds:90,unit:'lb'}))}];
    const preview=await screen.reviewFreestyleStart({workspaceRevision:current.revision,choices});
    assert.equal(preview.status,'freestyle_issuance_review',JSON.stringify(preview).slice(0,3000));
    assert.ok(preview.state.rows.every(r=>r.issuedTarget.load===null&&r.actual===null));
    assert.deepEqual(current,before);
    const started=await screen.acceptFreestyleStart({accepted:true,review:preview});
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,2000));
    const first=current.activeWorkout.rows[0];
    const invalid=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
        type:'complete',rowId:first.id,actual:{load:35,reps:10,rir:2,unit:'lb'}});
    assert.notEqual(invalid.status,'training_ready');
    for(const row of current.activeWorkout.rows){
        elapsedMs+=1000;
        const logged=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
            type:'complete',rowId:row.id,actual:{load:30,reps:12,rir:2,unit:'lb'}});
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,2000));
    }
    elapsedMs+=1000;
    const done=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'finish'});
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,2000));
    assert.deepEqual(current.plans,before.plans);assert.deepEqual(current.gymRegistry,before.gymRegistry);
    const finished=current.finishedWorkouts[0],replay=restoreWorkout(JSON.parse(JSON.stringify(finished)));
    assert.equal(replay.status,'session_ready');assert.deepEqual(workoutReceipts(replay.state).receipts,current.coachingReceipts);
    const args={workspaceRevision:current.revision,workoutId:finished.workoutId,workoutRevision:finished.revision};
    const saved=structuredClone(current);
    const previewRemoval=await screen.reviewFinishedWorkoutRemovalPreflight(args);
    assert.equal(previewRemoval.status,'finished_workout_removal_preflight_ready',JSON.stringify({result:previewRemoval,keys:Object.keys(current),events:finished.events.map(e=>e.type)}));
    assert.equal(previewRemoval.mayRemove,false);assert.equal(previewRemoval.mayAutoApply,false);
    assert.equal(previewRemoval.proof.independentPlannedPrograms,planned?1:0);assert.equal(previewRemoval.proof.freshAuthorityVerified,fresh);
    assert.equal(previewRemoval.proof.comparison.before.workouts,1);assert.equal(previewRemoval.proof.comparison.after.workouts,0);
    assert.equal(previewRemoval.proof.receiptsRemoved.coachingReceipts,1);
    assert.deepEqual(current,saved);
    const check=async(mutator,reason)=>{
        const candidate=structuredClone(saved);mutator(candidate);
        const c=createBrowserTrainingController({read:async()=>structuredClone(candidate),compareAndSwap:async()=>{throw Error('read-only');}});
        assert.equal((await c.reviewFinishedWorkoutRemovalPreflight({...args,asOf:clock().wallMs})).reason,reason);
    };
    await check(w=>w.coachingReceipts[0].sets[0].load=999,'REMOVAL_REPLAY_AND_RECEIPTS_REQUIRED');
    await check(w=>w.csvHistoryImports=[{unknown:true}],'REMOVAL_OTHER_EVIDENCE_REVIEW_REQUIRED');
    await check(w=>w.plans=setup().plans,'REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
    if(fresh)await check(w=>w.engineAuthority.integrityFingerprint='bad','REMOVAL_ENGINE_AUTHORITY_REVIEW_REQUIRED');
    await check(w=>w.activeWorkout={workoutId:'active'},'ACTIVE_WORKOUT_LOCK');
    await check(w=>w.finishedWorkouts.push({...structuredClone(finished),workoutId:'later',finishedAt:finished.finishedAt+1}),'REMOVAL_LATER_WORKOUT_DEPENDENCY');
    assert.equal((await screen.reviewFinishedWorkoutRemovalPreflight({...args,workspaceRevision:args.workspaceRevision-1})).reason,'REMOVAL_VIEW_STALE');
    assert.deepEqual(current,saved);
    const removal=await screen.reviewFinishedWorkoutRemoval(args);
    assert.equal(removal.status,'finished_workout_removal_review',JSON.stringify(removal));
    assert.equal((await screen.acceptFinishedWorkoutRemoval({accepted:false,fingerprint:removal.approvalFingerprint})).reason,'EXACT_REMOVAL_APPROVAL_REQUIRED');
    assert.equal((await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:'bad'})).reason,'EXACT_REMOVAL_APPROVAL_REQUIRED');
    assert.deepEqual(current,saved);
    loseResponse=true;
    const uncertain=await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:removal.approvalFingerprint});
    assert.equal(uncertain.reason,'PERSISTENCE_RESULT_UNKNOWN');
    assert.equal(screen.cancelFinishedWorkoutRemoval().reason,'REMOVAL_RETRY_REQUIRED');
    const removed=await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:removal.approvalFingerprint});
    assert.equal(removed.status,'finished_workout_removal_already_applied',JSON.stringify(removed));
    assert.equal(current.finishedWorkoutRemovalJournal.length,1);
    assert.equal(current.finishedWorkouts.length,0);assert.equal(current.coachingReceipts.length,0);
    assert.deepEqual(current.gymRegistry,saved.gymRegistry);
    assert.deepEqual(current.plans,saved.plans);assert.deepEqual(current.operationJournal,saved.operationJournal);
    assert.deepEqual(current.engineAuthority,saved.engineAuthority);assert.equal(await verifyBrowserEngineAuthority(current),true);
    const {reservedRemovedWorkoutIds,verifyFinishedWorkoutRemovalJournal}=await import('./finished-workout-removal-journal.mjs');
    assert.equal(reservedRemovedWorkoutIds(current).has(finished.workoutId),true);
    assert.equal(await verifyFinishedWorkoutRemovalJournal(current),true);
    const {reviewFreestyleIssuance,startScheduledWorkout}=await import('./scheduled-workout.mjs');
    assert.equal(reviewFreestyleIssuance(current,{...preview.request,expectedWorkspaceRevision:current.revision}).reason,'WORKOUT_ID_ALREADY_USED');
    assert.equal(startScheduledWorkout(current,{expectedWorkspaceRevision:current.revision,workoutId:finished.workoutId,today:'2026-12-01',issuedAt:clock().wallMs}).reason,'WORKOUT_ID_ALREADY_USED');
    const {reviewCsvHistoryImport}=await import('./csv-history-import.mjs');
    const csv='date,workout,program,exercise,set,kind,status,load,unit,reps,rir,rpe_source\r\n'+
        '2026-12-01,'+finished.workoutId+',Freestyle,Curl,1,working,performed,30,lb,12,2,reported\r\n';
    const duplicate=await reviewCsvHistoryImport(current,{workspaceRevision:current.revision,csv});
    assert.equal(duplicate.status,'csv_history_import_unchanged',JSON.stringify(duplicate));
    const {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup}=await import('./workspace-backup.mjs');
    const backup=await createEncryptedWorkspaceBackup(current,'synthetic-removal-password');
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup).slice(0,500));
    assert.equal((await verifyEncryptedWorkspaceBackup(backup.backup,'synthetic-removal-password')).status,'encrypted_backup_verified');
    let destination=fresh?await createFreshAuthorityGenesis('synthetic-removal-destination'):{revision:0,plans:[],history:[]};
    const restoreStore={read:async()=>structuredClone(destination),compareAndSwapRestore:async(expected,next)=>{
        if(expected.revision!==destination.revision||expected.fingerprint!==await fingerprint(destination))return false;
        destination=structuredClone(next);return true;}};
    const safety=await createEncryptedWorkspaceBackup(destination,'synthetic-safety-password');
    const rr=await reviewWorkspaceRestore(destination,backup.backup,'synthetic-removal-password');
    assert.equal(rr.status,'workspace_restore_review',JSON.stringify(rr));
    assert.ok(rr.proposal.replacementCoverage.some(x=>x.key==='finishedWorkoutRemovalJournal'&&x.replacement===1));
    assert.equal((await restoreWorkspaceBackup(restoreStore,{backup:backup.backup,password:'synthetic-removal-password',review:rr,
        approval:{accepted:true,fingerprint:rr.approvalFingerprint},safetyBackup:safety.backup,safetyPassword:'synthetic-safety-password'})).status,'workspace_restored');
    assert.equal(destination.finishedWorkouts.length,0);assert.equal(destination.finishedWorkoutRemovalUndo,undefined);
    assert.equal(reservedRemovedWorkoutIds(destination).has(finished.workoutId),true);
    assert.equal(await verifyFinishedWorkoutRemovalJournal(destination),true);
    assert.deepEqual(destination.plans,saved.plans);assert.equal(await verifyBrowserEngineAuthority(destination),true);
    const corruptRemoval=structuredClone(current);corruptRemoval.finishedWorkoutRemovalUndo.retained.snapshot.value.rows[0].actual.load=999;
    assert.equal(await verifyFinishedWorkoutRemovalJournal(corruptRemoval),false);
    current=JSON.parse(JSON.stringify(current));
    const reopened=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=> '2026-12-01',newId:()=> 'freestyle-blank-'+(++ids)});
    await reopened.read();
    const removedHistory=await reopened.readFinishedWorkoutRemovals({workspaceRevision:current.revision});
    assert.equal(removedHistory.status,'finished_workout_removal_history_ready');
    assert.equal(removedHistory.entries[0].removalId,removed.receipt.operationId);
    assert.equal(removedHistory.entries[0].mayUndo,true);
    const undo=await reopened.reviewFinishedWorkoutRemovalUndo({workspaceRevision:current.revision,removalId:removed.receipt.operationId});
    assert.equal(undo.status,'finished_workout_removal_undo_review',JSON.stringify(undo));
    const stale=structuredClone(current);stale.revision++;
    const {reviewFinishedWorkoutRemovalUndo}=await import('./finished-workout-removal.mjs');
    assert.equal((await reviewFinishedWorkoutRemovalUndo(stale,{workspaceRevision:stale.revision,removalId:removed.receipt.operationId})).reason,'REMOVAL_UNDO_EXPIRED');
    assert.equal((await reopened.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:undo.approvalFingerprint})).status,'finished_workout_removal_undone');
    assert.deepEqual(current.finishedWorkouts,saved.finishedWorkouts);assert.deepEqual(current.coachingReceipts,saved.coachingReceipts);
    assert.deepEqual(current.plans,saved.plans);assert.deepEqual(current.operationJournal,saved.operationJournal);
    assert.deepEqual(current.engineAuthority,saved.engineAuthority);
    assert.deepEqual(current.extensionReceipts,saved.extensionReceipts);assert.deepEqual(current.warmupReceipts,saved.warmupReceipts);
    assert.equal(reservedRemovedWorkoutIds(current).has(finished.workoutId),false);
    assert.equal(await verifyFinishedWorkoutRemovalJournal(current),true);
    const restoredHistory=await reopened.readFinishedWorkoutRemovals({workspaceRevision:current.revision});
    assert.equal(restoredHistory.entries[0].outcome,'undone');assert.equal(restoredHistory.entries[0].mayUndo,false);
    console.log('M3E_FINISHED_WORKOUT_REMOVAL_TRANSACTION',JSON.stringify({scenario,freshAuthority:fresh,independentProgram:planned,actualScreen:true,explicitConsent:true,removedFromHistory:true,
        reservedIdentity:true,actualReissueRefused:true,csvDuplicateRefused:true,encryptedBackup:true,encryptedRestore:true,lostResponseRetry:true,corruptionRefused:true,coldUndo:true,expiredUndoRefused:true,exactActualsRestored:true}));
    console.log('M3E_FINISHED_WORKOUT_REMOVAL_PREFLIGHT',JSON.stringify({actualFreestyle:true,readOnly:true,recordsRecomputed:true,
        corruptReceiptRefused:true,programRefused:true,activeRefused:true,laterRefused:true,unknownRefused:true,staleRefused:true,mayRemove:false}));
});


// Actual construction and issued/completed native fixed history before the
// latest standalone workout. No fabricated calendar or completion receipts.
for(const scenario of ['partial','completed'])test('actual standalone finished workout removal preflight preserves earlier fixed program '+scenario,async()=>{
    const {createFreshAuthorityGenesis,verifyBrowserEngineAuthority}=await import('./browser-engine-authority.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
    const {reviewProgramIntegrity}=await import('./program-integrity.mjs');
    let current=await createFreshAuthorityGenesis('synthetic-removal-earlier-program-'+scenario);
    let day='2026-11-01',elapsedMs=0,ids=0;
    const clock=()=>({wallMs:Date.parse(day+'T15:00Z')+elapsedMs,elapsedMs,timebaseId:'earlier-program-removal'});
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);return true;}};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=>day,newId:()=> 'earlier-removal-'+(++ids)});
    let screen=reopen();await screen.read();
    const normalized=normalizeBuilderChoices({name:'Earlier fixed native program',operation:'create_program',goal:'manual',preset:'guided',
        experience:'intermediate',volumeApproach:'balanced',split:'custom',count:3,customDayIntents:['full','full','full'],minutes:120,barbellCap:2,automaticPairing:'none',
        weeklyVolumeRamp:'flat',maximumAccessorySets:3,directSessionCaps:{chest:4,biceps:4},
        strengthStyle:'straight_curve',allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},phases:[{phase:'hypertrophy_accumulation',weeks:2}],anchors:[],excludedExerciseIds:[],scheduleMode:'flexible'});
    assert.equal(normalized.status,'builder_ready',JSON.stringify(normalized));
    const created=await screen.reviewCreatePlan({...normalized,workspaceRevision:current.revision});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,4000));
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:created.approvalFingerprint})).status,'transaction_committed');
    const count=scenario==='partial'?1:current.plans[0].calendar.entries.length;
    for(let i=0;i<count;i++){
        day=new Date(Date.UTC(2026,10,1+2*i)).toISOString().slice(0,10);
        const p=current.plans[0],entry=p.calendar.entries.find(e=>e.status==='planned'),week=p.weeks.find(w=>w.id===entry.weekId),session=week.sessions.find(s=>s.dayId===entry.dayId);
        const equipment=session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:'stock:'+e.exerciseId,attachmentId:'none',
            inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},
            ...(!(current.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId)?{calibrationLoad:50}:{})}));
        const start=startScheduledWorkout(current,{expectedWorkspaceRevision:current.revision,expectedPlanRevision:p.revision,planId:p.id,
            sessionId:entry.id,workoutId:'earlier-fixed-'+i,today:day,issuedAt:clock().wallMs,equipment});
        assert.equal(start.status,'training_ready',JSON.stringify(start).slice(0,4000));
        current=complete(start.workspace).result.workspace;
    }
    assert.equal(current.plans[0].revision,1+2*count);
    assert.equal(current.plans[0].weeks[0].status,scenario==='partial'?'issued':'completed');
    const gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],stocks:[{id:'rack',label:'rack',inventory:{kind:'exact',unit:'lb',loads:[20,30,40,50]}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'earlier-program-removal-gym',expectedWorkspaceRevision:current.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(current,q);
    assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    const gymApplied=await applyGymRegistryUpdate(current,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});
    assert.ok(gymApplied.workspace,JSON.stringify(gymApplied).slice(0,4000));current=gymApplied.workspace;
    day='2026-12-01';screen=reopen();await screen.read();
    const before=structuredClone(current);
    const choices=[{exerciseId:'db_curl',gymId:'g',equipmentInstanceId:'A',attachmentId:'none',
        targets:Array.from({length:3},()=>({load:null,reps:10,rir:2,restSeconds:90,unit:'lb'}))}];
    const start=await screen.reviewFreestyleStart({workspaceRevision:current.revision,choices});
    assert.equal(start.status,'freestyle_issuance_review',JSON.stringify(start).slice(0,4000));
    assert.equal((await screen.acceptFreestyleStart({accepted:true,review:start})).status,'training_ready');
    for(const row of current.activeWorkout.rows){
        elapsedMs+=1000;
        const e=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
            type:'complete',rowId:row.id,actual:{load:30,reps:12,rir:2,unit:'lb'}});
        assert.equal(e.status,'training_ready',JSON.stringify(e).slice(0,3000));
    }
    elapsedMs+=1000;
    assert.equal((await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'finish'})).status,'training_ready');
    const saved=structuredClone(current),target=current.finishedWorkouts.at(-1),args={workspaceRevision:current.revision,workoutId:target.workoutId,workoutRevision:target.revision};
    const check=async(mutator,reason)=>{
        const candidate=structuredClone(saved);mutator(candidate);
        const c=createBrowserTrainingController({read:async()=>structuredClone(candidate),compareAndSwap:async()=>{throw Error('read-only');}});
        const r=await c.reviewFinishedWorkoutRemovalPreflight({...args,asOf:clock().wallMs});
        assert.equal(r.reason,reason,JSON.stringify(r));
    };
    await check(w=>w.plans[0].revision++,'REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
    await check(w=>w.finishedWorkouts[0].issuance.planRevision='99','REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
    await check(w=>w.finishedWorkouts[0].finishedAt=target.issuance.issuedAt,'REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
    const preflight=await screen.reviewFinishedWorkoutRemovalPreflight(args);
    assert.equal(preflight.status,'finished_workout_removal_preflight_ready',JSON.stringify(preflight));
    assert.equal(preflight.proof.independentEarlierScheduledWorkouts,count);
    assert.equal(preflight.mayRemove,false);assert.deepEqual(current,saved);
    const originalIntegrity=await reviewProgramIntegrity(current,EXERCISES,{workspaceRevision:current.revision,asOf:clock().wallMs});
    assert.equal(originalIntegrity.summary.needsReview,0);assert.equal(originalIntegrity.summary.unavailable,0);
    const review=await screen.reviewFinishedWorkoutRemoval(args);
    assert.equal(review.status,'finished_workout_removal_review',JSON.stringify(review));
    assert.equal((await screen.acceptFinishedWorkoutRemoval({accepted:false,fingerprint:review.approvalFingerprint})).reason,'EXACT_REMOVAL_APPROVAL_REQUIRED');
    const removed=await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(removed.status,'finished_workout_removed',JSON.stringify(removed));
    for(const key of ['plans','operationJournal','finishedWorkouts','coachingReceipts','warmupReceipts','extensionReceipts','engineAuthority'])
        assert.deepEqual(current[key],before[key],key);
    assert.equal(await verifyBrowserEngineAuthority(current),true);
    current=JSON.parse(JSON.stringify(current));screen=reopen();await screen.read();
    const undo=await screen.reviewFinishedWorkoutRemovalUndo({workspaceRevision:current.revision,removalId:removed.receipt.operationId});
    assert.equal(undo.status,'finished_workout_removal_undo_review',JSON.stringify(undo));
    assert.equal((await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:undo.approvalFingerprint})).status,'finished_workout_removal_undone');
    for(const key of ['plans','operationJournal','finishedWorkouts','coachingReceipts','warmupReceipts','extensionReceipts','engineAuthority'])
        assert.deepEqual(current[key],saved[key],key);
    console.log('M3E_REMOVAL_INDEPENDENT_EARLIER_PROGRAM',JSON.stringify({scenario,actualScheduledWorkouts:count,exactProgramAndReceiptsPreserved:true,coldUndo:true,freshAuthorityVerified:true,unknownRevisionRefused:true,chronologyRefused:true}));
});
