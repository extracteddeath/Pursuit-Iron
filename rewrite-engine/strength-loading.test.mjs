import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewProgression} from './double-progression.mjs';
import {estimateStrengthNumerator,reviewPercentageLoading} from './strength-loading.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {reviewShortSession} from './short-session.mjs';

const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'gym-a',
    equipmentInstanceId:'rack-a',attachmentId:'none'};
const request=(reps=5,rir=3)=>({identity:{...identity},prescription:{sets:3,reps:[3,5],rir:2,method:'e1rm'},
    asOf:200,loadingMode:'external_load',
    inventory:{kind:'grid',unit:'lb',minimum:45,maximum:500,increment:5},
    history:[{identity:{...identity},unit:'lb',receiptId:'verified',completedAt:100,
        verified:true,completed:true,plannedWorkingSets:3,
        sets:[1,2,3].map(position=>({position,status:'performed',load:200,reps,rir}))}]});
test('effort adjusted strength estimate is exact and refuses unreliable effort',()=>{
    assert.equal(estimateStrengthNumerator({load:200,reps:5,rir:3}),760000);
    assert.equal(estimateStrengthNumerator({load:200,reps:10,rir:4}),null);
    assert.equal(estimateStrengthNumerator({load:200,reps:5,rir:null}),null);
    assert.equal(estimateStrengthNumerator({load:0,reps:5,rir:3}),null);
});
test('estimated strength earns one increment at most and accounts for later working sets',()=>{
    const r=request(),before=structuredClone(r);
    const result=reviewProgression(r);
    assert.equal(result.reason,'E1RM_EARNED_AVAILABLE_INCREMENT');
    assert.deepEqual(result.targets.map(t=>[t.load,t.reps,t.rir]),[[205,3,2],[205,3,2],[205,3,2]]);
    assert.deepEqual(r,before);
    r.history[0].sets[2].reps=3;r.history[0].sets[2].rir=2;
    const held=reviewProgression(r);
    assert.equal(held.reason,'E1RM_HOLD_VERIFIED_LOAD');
    assert.equal(held.targets[0].load,200);
    const large=request(8,4);
    large.inventory={kind:'exact',unit:'lb',loads:[200,225]};
    assert.equal(reviewProgression(large).targets[0].load,200);
});
test('estimated strength refuses missing evidence, mixed loads and changed exposure sizes',()=>{
    const r=request();
    r.history[0].sets[2].rir=null;
    assert.equal(reviewProgression(r).reason,'E1RM_RELIABLE_EFFORT_REQUIRED');
    r.history[0].sets[2].rir=2;r.history[0].sets[2].load=195;
    assert.equal(reviewProgression(r).reason,'E1RM_MIXED_LOAD_REVIEW_REQUIRED');
    r.history[0].sets[2].load=200;r.prescription.sets=4;
    assert.equal(reviewProgression(r).reason,'E1RM_COMPLETE_EXPOSURE_REQUIRED');
    r.history=[];
    assert.equal(reviewProgression(r).reason,'E1RM_VERIFIED_EXPOSURE_REQUIRED');
});
test('estimated strength decreases only for widespread verified difficult misses',()=>{
    const r=request(2,0);
    const result=reviewProgression(r);
    assert.equal(result.reason,'E1RM_VERIFIED_HARD_MISS');
    assert.equal(result.targets[0].load,195);
    r.history[0].sets[1].reps=5;r.history[0].sets[1].rir=2;
    r.history[0].sets[2].reps=5;r.history[0].sets[2].rir=2;
    assert.equal(reviewProgression(r).targets[0].load,200);
});
const percentage=()=>({basis:{kind:'training_max',load:215,unit:'lb',revision:'tm-v1',approved:true},
    inventory:{kind:'grid',unit:'lb',minimum:45,maximum:500,increment:5},
    rows:[{position:1,permille:650,reps:5,rir:3,amrap:false},
        {position:2,permille:750,reps:5,rir:2,amrap:false},
        {position:3,permille:850,reps:5,rir:1,amrap:true}]});
test('percentage rows preserve approved basis, exact reps and AMRAP without rounding above target',()=>{
    const r=percentage(),before=structuredClone(r),result=reviewPercentageLoading(r);
    assert.equal(result.reason,'APPROVED_PERCENTAGE_ROWS');
    assert.deepEqual(result.targets.map(t=>[t.load,t.reps,t.amrap]),[[135,5,false],[160,5,false],[180,5,true]]);
    assert.equal(result.evidence.basis.revision,'tm-v1');
    assert.equal(result.mayAutoApply,false);
    assert.deepEqual(r,before);
});
test('percentage rows refuse unapproved basis, incompatible units and nonexistent stock',()=>{
    const r=percentage();r.basis.approved=false;
    assert.equal(reviewPercentageLoading(r).reason,'APPROVED_PERCENTAGE_BASIS_REQUIRED');
    r.basis.approved=true;r.basis.unit='kg';
    assert.equal(reviewPercentageLoading(r).reason,'APPROVED_PERCENTAGE_BASIS_REQUIRED');
    r.basis.unit='lb';r.inventory={kind:'exact',unit:'lb',loads:[150,200]};
    assert.equal(reviewPercentageLoading(r).reason,'PERCENTAGE_LOAD_UNAVAILABLE');
    // An empty bar stands in for a share below it, unless it is more than the max.
    const light=max=>({...percentage(),basis:{...percentage().basis,load:max},inventory:{kind:'grid',unit:'lb',minimum:45,maximum:300,increment:5}});
    assert.equal(reviewPercentageLoading(light(60)).targets[0].load,45);
    assert.equal(reviewPercentageLoading(light(30)).reason,'PERCENTAGE_LOAD_UNAVAILABLE');
    r.inventory=percentage().inventory;r.rows[2].position=2;
    assert.equal(reviewPercentageLoading(r).reason,'INVALID_PERCENTAGE_ROW');
});

test('estimated strength retains actual load after protected work in shortened scheduled session',()=>{
    const ctx={phase:'strength_accumulation',method:'e1rm',sets:3,reps:[3,5],rir:2};
    // E1RM needs a verified previous exposure; issue and complete an
    // ordinary predecessor under the same physical slot, then transfer
    // through the explicit changed-prescription boundary into E1RM.
    const grid=request().inventory, catalog=[{id:'barbell_bench',muscles:{chest:{credit:1}}},{id:'db_curl',muscles:{biceps:{credit:1}}}];
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},
        weeks:[1,2,3].map(i=>({id:'p:week:'+i,absoluteWeek:i,weekInBlock:i,blockId:'s',phase:ctx.phase,
            status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                slotId:identity.slotId,exerciseId:identity.exerciseId,sets:3,activeSeconds:35,setupSeconds:405,
                prescription:{role:'primary_strength',reps:ctx.reps,rir:2,restSeconds:240,progressionMethod:i===1?'double':'e1rm'}},
                {slotId:'upper:curl',exerciseId:'db_curl',sets:3,activeSeconds:35,setupSeconds:45,
                    prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}}]}]}))};
    plan.calendar=initializeCalendar(plan).calendar;
    let state={revision:0,plans:[plan]};
    const equipment=[{slotId:identity.slotId,gymId:identity.gymId,equipmentInstanceId:identity.equipmentInstanceId,
        attachmentId:identity.attachmentId,inventory:grid,calibrationLoad:200},
        {slotId:'upper:curl',gymId:identity.gymId,equipmentInstanceId:'db',attachmentId:'none',
            inventory:{kind:'exact',unit:'lb',loads:[20,25]},calibrationLoad:20}];
    const issue=(today,id,extra={})=>startScheduledWorkout(state,{expectedWorkspaceRevision:state.revision,
        expectedPlanRevision:state.plans[0].revision,planId:plan.id,sessionId:calendarToday(state.plans[0],today).next.id,
        workoutId:id,today,issuedAt:Date.parse(today+'T15:00:00Z'),equipment,...extra});
    const finish=today=>{
        const apply=(type,extra={})=>{const active=state.activeWorkout,r=applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today,
            event:{id:'e'+active.revision,type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));state=r.workspace;};
        for(const row of state.activeWorkout.rows.filter(r=>r.status==='pending'))apply('complete',{rowId:row.id,
            actual:{load:row.target.load,reps:row.identity.slotId===identity.slotId?5:8,rir:row.identity.slotId===identity.slotId?3:2,unit:'lb'}});
        apply('finish');
    };
    const first=issue('2026-12-01','ordinary');assert.equal(first.status,'training_ready',JSON.stringify(first));state=first.workspace;finish('2026-12-01');
    const review=reviewShortSession({session:plan.weeks[1].sessions[0],catalog,maximumMinutes:25});
    assert.equal(review.status,'short_session_review');assert.deepEqual(review.selections.map(s=>s.selectedSets),[3,0]);
    const short=issue('2026-12-08','short-e1rm',{shortSession:{catalog,maximumMinutes:25,accepted:true,review}});
    assert.equal(short.status,'training_ready',JSON.stringify(short));state=short.workspace;finish('2026-12-08');
    const receipt=state.coachingReceipts.find(r=>r.workoutId==='short-e1rm'&&r.identity.slotId===identity.slotId);
    assert.equal(receipt.timeLimitedSession,true);assert.ok(receipt.sets.every(r=>r.status==='performed'&&r.load===200));
    const q={...request(),prescription:ctx,progressionContext:ctx,asOf:receipt.completedAt+1,history:[receipt]};
    const before=structuredClone(state),control=reviewProgression({...q,history:[{...receipt,timeLimitedSession:false}]});
    assert.equal(control.reason,'E1RM_EARNED_AVAILABLE_INCREMENT');assert.equal(control.targets[0].load,205);
    const full=issue('2026-12-15','full-e1rm');assert.equal(full.status,'training_ready',JSON.stringify(full));
    assert.equal(full.reviews.find(r=>r.slotId===identity.slotId).reason,'E1RM_TIME_LIMITED_HOLD');
    assert.ok(full.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===identity.slotId).every(r=>r.target.load===200&&r.target.reps===3));
    assert.equal(full.workspace.activeWorkout.rows.filter(r=>r.identity.slotId==='upper:curl'&&r.status==='pending').length,3);
    assert.deepEqual(restoreWorkout(full.workspace.activeWorkout).state,full.workspace.activeWorkout);
    assert.deepEqual(state,before);assert.deepEqual(full.workspace.coachingReceipts,before.coachingReceipts);
    const hard=structuredClone(q);hard.history[0].sets[0].reps=1;hard.history[0].sets[0].rir=0;
    assert.equal(reviewProgression(hard).reason,'TIME_LIMITED_STRENGTH_CAPACITY_REVIEW_REQUIRED');
    console.log('M3E_E1RM_SHORT_HOLD',JSON.stringify({actual:true,protectedSets:3,omittedAccessorySets:3,verifiedLoad:200,ordinaryControl:205,
        restoredAccessory:true,hardMissRefused:true,coldReplay:true,immutable:true}));
});
