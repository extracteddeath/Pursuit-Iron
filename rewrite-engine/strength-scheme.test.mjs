import test from 'node:test';
import assert from 'node:assert/strict';
import {compileTopBackoff,reviewTopBackoff} from './strength-scheme.mjs';
import {realizePrescriptionRows} from './prescription-policy.mjs';
import {issueWorkout,reduceWorkout,workoutReceipts,restoreWorkout} from './session-runtime.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent,applyClockedScheduledTraining,reviewScheduledClockRecovery} from './scheduled-workout.mjs';

const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:350,increment:5};
const scheme=compileTopBackoff({phase:'strength_accumulation',role:'primary_strength',sets:4,rir:2,experience:'advanced'});
const basis={identity,unit:'lb',load:225,approved:true,referenceReceiptId:null};
test('experienced primary strength set roles preserve dose and change by phase',()=>{
    assert.deepEqual(scheme.rows.map(r=>[r.kind,r.reps,r.rir]),[
        ['top',[3,5],2],...Array.from({length:3},()=>['backoff',[4,6],3])]);
    assert.equal(compileTopBackoff({phase:'strength_accumulation',role:'primary_strength',sets:4,rir:2,experience:'novice'}),null);
    assert.equal(compileTopBackoff({phase:'hypertrophy_accumulation',role:'primary_strength',sets:4,rir:2,experience:'advanced'}),null);
    const peak=compileTopBackoff({phase:'peak',role:'primary_strength',sets:3,rir:2,experience:'advanced'});
    assert.deepEqual(peak.rows.map(r=>r.reps),[[1,2],[2,4],[2,4]]);
});
test('explicit top-set basis and bounded observed capacity control actual equipment loading',()=>{
    const r=reviewTopBackoff({scheme,inventory,identity,basis,asOf:3000});
    assert.equal(r.status,'progression_review');
    assert.deepEqual(r.targets.map(t=>[t.load,t.reps,t.rir]),[[225,3,2],[200,4,3],[200,4,3],[200,4,3]]);
    assert.equal(reviewTopBackoff({scheme,inventory,identity,basis:{...basis,approved:false},asOf:3000}).reason,'APPROVED_TOP_SET_BASIS_REQUIRED');
    const receipt={identity,unit:'lb',verified:true,completed:true,completedAt:1000,receiptId:'last',
        sets:[{position:1,status:'performed',load:225,reps:5,rir:2}]};
    const next={scheme,inventory,identity,basis:{...basis,load:235,referenceReceiptId:'last'},history:[receipt],asOf:3000};
    assert.equal(reviewTopBackoff(next).status,'progression_review');
    assert.equal(reviewTopBackoff({...next,basis:{...next.basis,load:260}}).reason,'TOP_SET_CAPACITY_REVIEW_REQUIRED');
    assert.equal(reviewTopBackoff({...next,basis:{...next.basis,referenceReceiptId:null}}).reason,'APPROVED_TOP_SET_BASIS_REQUIRED');
});
test('realizer attaches strength scheme without adding sets or changing accessories',()=>{
    const catalog=[{id:'barbell_bench',flags:{barbell:true},practicalReps:[1,15],preferredReps:{strength:[3,6]}},
        {id:'db_curl',flags:{barbell:false},practicalReps:[6,20],preferredReps:{hypertrophy:[10,15]}}];
    const policy={days:[{id:'upper'}],visits:[
        {id:'upper:bench',dayId:'upper',exerciseId:'barbell_bench',role:'primary_strength',restSeconds:240,
            activeSeconds:35,setupSeconds:405,strengthStyle:'top_backoff',strengthExperience:'advanced'},
        {id:'upper:curl',dayId:'upper',exerciseId:'db_curl',role:'hypertrophy_isolation',restSeconds:90,
            activeSeconds:35,setupSeconds:45}]};
    const r=realizePrescriptionRows(policy,'strength_accumulation',1,3,
        [{optionId:'upper:bench',sets:4},{optionId:'upper:curl',sets:3}],catalog);
    assert.equal(r.status,'prescribed_for_review',JSON.stringify(r));
    const [bench,curl]=r.sessions[0].exercises;
    assert.equal(bench.sets,4);assert.equal(bench.prescription.strengthScheme.rows.length,4);
    assert.equal(curl.sets,3);assert.equal(curl.prescription.strengthScheme,undefined);
});
for(const interrupted of [false,true])test('scheduled top/backoff issuer preserves exact targets through runtime and receipt publication'+(interrupted?' after clock recovery':''),()=>{
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[{id:'p:week:1',absoluteWeek:1,weekInBlock:1,blockId:'s',phase:'strength_accumulation',
            status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:4,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:[3,6],rir:2,restSeconds:240,progressionMethod:'double',strengthScheme:scheme}}]}]}]};
    plan.weeks.push({...structuredClone(plan.weeks[0]),id:'p:week:2',absoluteWeek:2,weekInBlock:2});
    plan.calendar=initializeCalendar(plan).calendar;
    const w={revision:0,plans:[plan]},today='2026-12-01';
    const req={expectedWorkspaceRevision:0,expectedPlanRevision:1,planId:'p',sessionId:calendarToday(plan,today).next.id,
        workoutId:'strength-1',today,issuedAt:1000,equipment:[{slotId:identity.slotId,gymId:'g',
            equipmentInstanceId:'bar',attachmentId:'none',inventory,strengthBasis:basis}]};
    const issued=startScheduledWorkout(w,req);
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    let a=issued.workspace;
    assert.deepEqual(a.activeWorkout.rows.map(r=>[r.target.load,r.target.reps,r.target.rir]),[[225,3,2],[200,4,3],[200,4,3],[200,4,3]]);
    const invalid=structuredClone(a.activeWorkout.issuance);invalid.exercises[0].targets[1].load=225;
    assert.equal(issueWorkout(invalid).reason,'INVALID_ISSUED_STRENGTH_SCHEME');
    const apply=(type,extra={},completionDate=today)=>{
        const s=a.activeWorkout,r=applyScheduledWorkoutEvent(a,{expectedWorkspaceRevision:a.revision,today:completionDate,
            event:{id:'event-'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));a=r.workspace;
    };
    for(const [i,row] of a.activeWorkout.rows.entries()){
        if(interrupted&&i===1){
            const sample={wallMs:a.activeWorkout.lastEventAt+10000,elapsedMs:1000,timebaseId:'new-boot'};
            const q=reviewScheduledClockRecovery(a,sample,'restart_remaining');
            assert.equal(q.status,'workout_clock_recovery_review');
            const active=a.activeWorkout,result=applyClockedScheduledTraining(a,{expectedWorkspaceRevision:a.revision,today,clockSample:sample,
                event:{id:'recover',type:'recover_clock',workoutId:active.workoutId,expectedRevision:active.revision,
                    at:q.at,recovery:q,approved:true}},'event');
            assert.equal(result.status,'training_ready',JSON.stringify(result));
            a=result.workspace;
        }
        if(interrupted&&i>=1){
            const active=a.activeWorkout,anchor=a.workoutClockAnchor;
            const result=applyClockedScheduledTraining(a,{expectedWorkspaceRevision:a.revision,today,
                clockSample:{timebaseId:anchor.timebaseId,elapsedMs:anchor.elapsedMs+1000,wallMs:anchor.wallMs+1000},
                event:{id:'event-'+active.revision,type:'complete',workoutId:active.workoutId,expectedRevision:active.revision,
                    at:active.lastEventAt+1000,rowId:row.id,actual:{load:row.target.load,reps:row.target.repRange[1],rir:row.target.rir,unit:'lb'}}},'event');
            assert.equal(result.status,'training_ready',JSON.stringify(result));a=result.workspace;
        }else apply('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.repRange[1],rir:row.target.rir,unit:'lb'}});
    }
    assert.deepEqual(restoreWorkout(a.activeWorkout).state,a.activeWorkout);
    if(interrupted){
        const active=a.activeWorkout,anchor=a.workoutClockAnchor;
        const result=applyClockedScheduledTraining(a,{expectedWorkspaceRevision:a.revision,today,
            clockSample:{timebaseId:anchor.timebaseId,elapsedMs:anchor.elapsedMs+1000,wallMs:anchor.wallMs+1000},
            event:{id:'finish',type:'finish',workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000}},'event');
        assert.equal(result.status,'training_ready',JSON.stringify(result));a=result.workspace;
    }else apply('finish');
    const receipt=a.coachingReceipts[0];assert.deepEqual(receipt.strengthScheme,scheme);
    assert.deepEqual(receipt.sets.map(r=>r.strengthSetKind),['top','backoff','backoff','backoff']);
    assert.equal(receipt.plannedWorkingSets,4);assert.deepEqual(a.plans[0].weeks[0].sessions,plan.weeks[0].sessions);
    const nextPlan=a.plans[0],nextDay='2026-12-08';
    const request={...req,expectedWorkspaceRevision:a.revision,expectedPlanRevision:nextPlan.revision,
        sessionId:calendarToday(nextPlan,nextDay).next.id,workoutId:'strength-2',today:nextDay,issuedAt:20000,
        equipment:[{...req.equipment[0]}]};
    delete request.equipment[0].strengthBasis;
    const next=startScheduledWorkout(a,request);
    assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.equal(next.reviews[0].reason,interrupted?'HOLD_AFTER_CLOCK_INTERRUPTED_STRENGTH':'TOP_BACKOFF_EARNED_INCREMENT');
    assert.deepEqual(next.workspace.activeWorkout.rows.map(r=>[r.target.load,r.target.reps,r.target.rir]),
        interrupted?[[225,3,2],[200,4,3],[200,4,3],[200,4,3]]:[[230,3,2],[205,4,3],[205,4,3],[205,4,3]]);
    if(interrupted)assert.equal(next.reviews[0].clockStrengthGuard.limited,true);
    else {
        const snapshot=a.finishedWorkouts[0],row=snapshot.rows[2],before=structuredClone(a);
        const correction={expectedWorkspaceRevision:a.revision,event:{id:'correct-backoff',workoutId:snapshot.workoutId,
            type:'correct_finished_actual',expectedRevision:snapshot.revision,at:snapshot.lastEventAt+1000,
            rowId:row.id,before:structuredClone(row.actual),actual:{...row.actual,reps:4}}};
        const changed=applyScheduledWorkoutEvent(a,correction);
        assert.equal(changed.status,'training_ready',JSON.stringify(changed));
        assert.equal(changed.reason,'HISTORY_ACTUAL_CORRECTED');
        assert.deepEqual(a,before);
        assert.deepEqual(changed.workspace.plans,a.plans);
        const saved=JSON.parse(JSON.stringify(changed.workspace)),fixed=saved.finishedWorkouts[0];
        assert.deepEqual(restoreWorkout(fixed).state,fixed);
        assert.deepEqual(fixed.issuance,snapshot.issuance);
        assert.equal(fixed.rows[2].completedAt,row.completedAt);
        assert.equal(fixed.rows[2].actual.reps,4);
        assert.equal(saved.coachingReceipts[0].sets[2].strengthSetKind,'backoff');
        assert.equal(saved.coachingReceipts[0].sets[2].reps,4);
        assert.equal(changed.correction.notifyNewPR,false);
        const held=startScheduledWorkout(saved,{...request,expectedWorkspaceRevision:saved.revision});
        assert.equal(held.status,'training_ready',JSON.stringify(held));
        assert.equal(held.reviews[0].reason,'TOP_BACKOFF_INCREMENT_NOT_SUPPORTED');
        assert.deepEqual(held.workspace.activeWorkout.rows.map(r=>r.target.load),[225,200,200,200]);
        // A subsequent completed exposure locks the previous strength basis.
        a=next.workspace;
        for(const r of a.activeWorkout.rows)apply('complete',{rowId:r.id,actual:{load:r.target.load,reps:r.target.repRange[1],rir:r.target.rir,unit:'lb'}});
        apply('finish',{},nextDay);
        const locked=applyScheduledWorkoutEvent(a,{...correction,expectedWorkspaceRevision:a.revision});
        assert.equal(locked.reason,'HISTORY_STRENGTH_DECISION_REASSESSMENT_REQUIRED');
    }

});

function exposure(overrides={}){
    return {identity,unit:'lb',verified:true,completed:true,completedAt:1000,receiptId:'actual',
        strengthScheme:scheme,plannedWorkingSets:4,sets:scheme.rows.map((row,i)=>({
            position:i+1,status:'performed',strengthSetKind:row.kind,load:i===0?225:200,
            reps:i===0?5:6,rir:row.rir})),...overrides};
}
const automatic=(r=exposure(),nextScheme=scheme,stock=inventory)=>reviewTopBackoff({
    scheme:nextScheme,inventory:stock,identity,history:[r],asOf:3000});
test('top and backoff advance together only when all working positions support the new stock load',()=>{
    const r=automatic();
    assert.equal(r.reason,'TOP_BACKOFF_EARNED_INCREMENT');
    assert.deepEqual(r.targets.map(t=>[t.load,t.reps]),[[230,3],[205,4],[205,4],[205,4]]);
    const poor=exposure();poor.sets[2].reps=4;poor.sets[2].rir=3;
    const hold=automatic(poor);
    assert.equal(hold.reason,'TOP_BACKOFF_INCREMENT_NOT_SUPPORTED');
    assert.deepEqual(hold.targets.map(t=>t.load),[225,200,200,200]);
    const reserve=exposure();reserve.sets[0].reps=4;reserve.sets[0].rir=3;
    const next=automatic(reserve);
    assert.equal(next.reason,'TOP_BACKOFF_HOLD');assert.equal(next.targets[0].reps,5);
});
test('top/backoff regression is bounded and incomplete, manual or changed-phase work requires review',()=>{
    const poor=exposure();poor.sets[0].reps=2;poor.sets[0].rir=1;
    assert.deepEqual(automatic(poor).targets.map(t=>t.load),[220,195,195,195]);
    const incomplete=exposure();incomplete.sets[3].status='skipped';
    assert.equal(automatic(incomplete).reason,'COMPLETE_COMPARABLE_STRENGTH_EXPOSURE_REQUIRED');
    const manual=exposure();manual.sets[1].nonComparable=true;
    assert.equal(automatic(manual).reason,'COMPLETE_COMPARABLE_STRENGTH_EXPOSURE_REQUIRED');
    const changed=compileTopBackoff({phase:'peak',role:'primary_strength',sets:3,rir:2,experience:'advanced'});
    assert.equal(automatic(exposure(),changed).reason,'CHANGED_STRENGTH_SCHEME_BASIS_REVIEW_REQUIRED');
    const nextRir=compileTopBackoff({phase:'strength_accumulation',role:'primary_strength',sets:4,rir:1,experience:'advanced'});
    assert.equal(automatic(exposure(),nextRir).reason,'TOP_BACKOFF_EFFORT_CHANGE_HOLD');
});
