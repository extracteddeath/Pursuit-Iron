import test from 'node:test';
import assert from 'node:assert/strict';
import {compileTopBackoff,reviewTopBackoff} from './strength-scheme.mjs';
import {realizePrescriptionRows} from './prescription-policy.mjs';
import {issueWorkout,reduceWorkout,workoutReceipts,restoreWorkout} from './session-runtime.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {reviewShortSession} from './short-session.mjs';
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
    // A skipped, manual or off-weight back-off repeats the verified top set
    // with planned back-offs and earns nothing; it never stops the lift.
    const incomplete=exposure();incomplete.sets[3].status='skipped';
    const held=automatic(incomplete);
    assert.equal(held.reason,'TOP_BACKOFF_INCOMPLETE_HOLD');
    assert.deepEqual(held.targets.map(t=>[t.load,t.reps]),[[225,3],[200,4],[200,4],[200,4]]);
    assert.equal(held.evidence.missedSets,1);assert.equal(held.mayAutoApply,false);
    const manual=exposure();manual.sets[1].nonComparable=true;
    assert.equal(automatic(manual).reason,'TOP_BACKOFF_INCOMPLETE_HOLD');
    const heavy=exposure();for(const r of heavy.sets.slice(1))r.load=225;
    assert.deepEqual(automatic(heavy).targets.map(t=>t.load),[225,200,200,200]);
    // Without the top set, the last verified top set is the basis; with none, review.
    const noTop=exposure({completedAt:2000,receiptId:'later'});noTop.sets[0].status='skipped';
    assert.equal(automatic(noTop).reason,'COMPLETE_COMPARABLE_STRENGTH_EXPOSURE_REQUIRED');
    const fromEarlier=reviewTopBackoff({scheme,inventory,identity,history:[exposure(),noTop],asOf:3000});
    assert.equal(fromEarlier.reason,'TOP_BACKOFF_INCOMPLETE_HOLD');assert.equal(fromEarlier.referenceId,'later');
    assert.equal(fromEarlier.targets[0].load,225);
    // Pain or an interruption is still a review.
    const hurt=exposure();hurt.sets[2].status='skipped';hurt.sets[1].pain=true;
    assert.equal(automatic(hurt).reason,'COMPLETE_COMPARABLE_STRENGTH_EXPOSURE_REQUIRED');
    const changed=compileTopBackoff({phase:'peak',role:'primary_strength',sets:3,rir:2,experience:'advanced'});
    assert.equal(automatic(exposure(),changed).reason,'CHANGED_STRENGTH_SCHEME_BASIS_REVIEW_REQUIRED');
    const nextRir=compileTopBackoff({phase:'strength_accumulation',role:'primary_strength',sets:4,rir:1,experience:'advanced'});
    assert.equal(automatic(exposure(),nextRir).reason,'TOP_BACKOFF_EFFORT_CHANGE_HOLD');
});

test('complete top/backoff work in a shortened session holds linked loads before resuming full training',()=>{
    const catalog=[{id:'barbell_bench',muscles:{chest:{credit:1}}},{id:'db_curl',muscles:{biceps:{credit:1}}}];
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[1,2].map(i=>({id:'p:week:'+i,absoluteWeek:i,weekInBlock:i,blockId:'s',phase:'strength_accumulation',
            status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:4,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:[3,6],rir:2,restSeconds:240,progressionMethod:'double',strengthScheme:scheme}},
                {slotId:'upper:curl',exerciseId:'db_curl',sets:3,activeSeconds:35,setupSeconds:45,
                    prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}}]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    const initial={revision:0,plans:[plan]},review=reviewShortSession({session:plan.weeks[0].sessions[0],catalog,maximumMinutes:30});
    assert.equal(review.status,'short_session_review');assert.deepEqual(review.selections.map(s=>s.selectedSets),[4,0]);
    const equipment=[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory},
        {slotId:'upper:curl',gymId:'g',equipmentInstanceId:'db',attachmentId:'none',inventory:{kind:'exact',unit:'lb',loads:[20,25]},calibrationLoad:20}];
    const request=(state,today,id,extra={})=>({expectedWorkspaceRevision:state.revision,expectedPlanRevision:state.plans[0].revision,planId:plan.id,
        sessionId:calendarToday(state.plans[0],today).next.id,workoutId:id,today,issuedAt:Date.parse(today+'T15:00:00Z'),equipment,...extra});
    const first=startScheduledWorkout(initial,request(initial,'2026-12-01','short-strength',{equipment:[{...equipment[0],strengthBasis:basis},equipment[1]],
        shortSession:{catalog,maximumMinutes:30,accepted:true,review}}));
    assert.equal(first.status,'training_ready',JSON.stringify(first));
    let state=first.workspace;
    const apply=(type,extra={})=>{const active=state.activeWorkout,r=applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today:'2026-12-01',
        event:{id:'e'+active.revision,type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));state=r.workspace;};
    for(const row of state.activeWorkout.rows.filter(r=>r.status==='pending'))apply('complete',{rowId:row.id,
        actual:{load:row.target.load,reps:row.target.repRange[1],rir:row.target.rir,unit:'lb'}});
    apply('finish');
    const receipt=state.coachingReceipts.find(r=>r.identity.slotId===identity.slotId);
    assert.equal(receipt.timeLimitedSession,true);assert.equal(receipt.shortened,undefined);
    assert.equal(receipt.sets.length,4);assert.ok(receipt.sets.every(s=>s.status==='performed'));
    const before=structuredClone(state),control=automatic({...receipt,completedAt:1000,timeLimitedSession:false});
    assert.equal(control.reason,'TOP_BACKOFF_EARNED_INCREMENT');
    const next=startScheduledWorkout(state,request(state,'2026-12-08','full-strength'));
    assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.equal(next.reviews[0].reason,'TOP_BACKOFF_TIME_LIMITED_HOLD');
    assert.deepEqual(next.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===identity.slotId).map(r=>[r.target.load,r.target.reps,r.target.strengthSetKind]),
        [[225,3,'top'],[200,4,'backoff'],[200,4,'backoff'],[200,4,'backoff']]);
    assert.equal(next.workspace.activeWorkout.rows.filter(r=>r.identity.slotId==='upper:curl'&&r.status==='pending').length,3);
    assert.deepEqual(restoreWorkout(next.workspace.activeWorkout).state,next.workspace.activeWorkout);
    assert.deepEqual(state,before);assert.deepEqual(next.workspace.coachingReceipts,before.coachingReceipts);
    const hard=structuredClone(receipt);hard.completedAt=1000;hard.sets[0].reps=1;hard.sets[0].rir=0;
    assert.equal(automatic(hard).reason,'TIME_LIMITED_STRENGTH_CAPACITY_REVIEW_REQUIRED');
    console.log('M3E_TOP_BACKOFF_SHORT_HOLD',JSON.stringify({actual:true,protectedSets:4,omittedAccessorySets:3,topLoad:225,backoffLoad:200,
        controlIncrement:230,exactRoles:true,fullAccessoryRestored:true,hardMissRefused:true,coldReplay:true,immutable:true}));
});
test('top/backoff curve exit requires boundary capacity review rather than ordinary progression',()=>{
    const curved=compileTopBackoff({phase:'strength_accumulation',role:'primary_strength',sets:4,rir:2,experience:'advanced',
        week:3,weeks:3,blockId:'s'});
    const r=exposure({strengthScheme:curved});
    assert.equal(automatic(r,scheme).reason,'CHANGED_STRENGTH_CURVE_REVIEW_REQUIRED');
});
