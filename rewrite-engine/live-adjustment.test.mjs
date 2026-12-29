import test from 'node:test';
import assert from 'node:assert/strict';
import {issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewLiveAdjustment,reviewAdaptiveRest,reviewWorkoutTuning,reviewWorkoutTuningAcceptance} from './live-adjustment.mjs';
const identity=slotId=>({slotId,exerciseId:'cable_triceps',gymId:'gym-a',
    equipmentInstanceId:'cable-a',attachmentId:'rope'});
const start=(overrides={})=>issueWorkout({workoutId:'live',planRevision:'p1',issuedAt:1000,
    exercises:[{identity:identity('a'),unit:'lb',
        livePolicy:{enabled:true,lighterLoads:true,role:'hypertrophy_isolation',method:'double',reps:[8,12],rir:2,
            inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}},
        targets:Array.from({length:4},()=>({kind:'working',load:100,reps:12,rir:2,unit:'lb',
            restSeconds:90,owner:'prescription'})),...overrides}]}).state;
const actual=(reps=6,rir=0,load=100)=>({reps,rir,load,unit:'lb'});
const ev=(s,type,extra={})=>({id:'e'+(s.revision+1),workoutId:s.workoutId,
    type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
const apply=(s,type,extra)=>{const r=reduceWorkout(s,ev(s,type,extra));
    assert.equal(r.status,'session_ready',JSON.stringify(r));return r.state;};
const complete=(s,i,a=actual())=>apply(s,'complete',{rowId:s.rows[i].id,actual:a});
const advice=s=>reviewLiveAdjustment(s,'a');
test('one same-load observation can suggest a rep cap without mutating target or timer',()=>{
    const s=complete(start(),0,actual(8,2)),before=structuredClone(s),r=advice(s);
    assert.equal(r.reason,'suggest_rep_cap');
    assert.deepEqual(r.advice.to,{load:100,reps:8});
    assert.equal(r.advice.earnedProgression,false);
    assert.deepEqual(s,before);
    assert.equal(s.rows[1].target.reps,12);
    assert.deepEqual(advice(s),r);
});
test('two consecutive hard misses suggest one small physical load decrease only after consent',()=>{
    let s=complete(start(),0);
    assert.equal(advice(s).reason,'BELOW_RANGE_CAPACITY_REVIEW');
    s=complete(s,1);
    const r=advice(s),timer=structuredClone(s.timer);
    assert.equal(r.reason,'suggest_load_reduction');
    assert.deepEqual(r.advice.to,{load:95,reps:8});
    assert.equal(s.rows[2].target.load,100);
    s=apply(s,'accept_live_advice',{rowId:s.rows[2].id,adviceId:r.advice.id});
    assert.equal(s.rows[2].target.load,95);
    assert.equal(s.rows[2].target.owner,'manual');
    assert.equal(s.rows[2].issuedTarget.load,100);
    assert.deepEqual(s.timer,timer);
    assert.deepEqual(restoreWorkout(s).state,s);
    assert.equal(advice(s).reason,'PROTECTED_PENDING_TARGET');
});
test('edited or unchecked evidence invalidates old advice without changing unrelated targets',()=>{
    let s=complete(complete(start(),0),1),r=advice(s);
    s=apply(s,'edit_actual',{rowId:s.rows[0].id,actual:actual(12,3)});
    assert.equal(reduceWorkout(s,ev(s,'accept_live_advice',{rowId:s.rows[2].id,adviceId:r.advice.id})).reason,
        'LIVE_ADVICE_STALE_OR_UNAVAILABLE');
    s=apply(s,'undo',{rowId:s.rows[1].id});
    assert.notEqual(advice(s).reason,'suggest_load_reduction');
    assert.equal(s.rows[2].target.load,100);
});
test('manual targets, unknown RIR, altered loads, skipped and out-of-order work do not authorize live changes',()=>{
    for(const a of [actual(6,null),actual(6,0,95),{...actual(),pain:true},{...actual(),interrupted:true},{...actual(),techniqueBreakdown:true}]){
        const s=complete(start(),0,a);
        assert.equal(advice(s).status,'live_hold');
    }
    let s=complete(start(),1);
    assert.equal(advice(s).reason,'NON_COMPARABLE_SET_ORDER');
    s=apply(s,'skip',{rowId:s.rows[0].id});
    assert.equal(advice(s).reason,'NON_COMPARABLE_SET_ORDER');
    s=complete(start(),0,actual(8,2));
    s=apply(s,'edit_pending',{rowId:s.rows[1].id,target:{...actual(100,2,100),reps:10,restSeconds:90}});
    assert.equal(advice(s).reason,'PROTECTED_PENDING_TARGET');
});
test('accepted advice remains explicit manual intent even if source is undone, and actual receipts remain separate',()=>{
    let s=complete(complete(start(),0),1);
    const r=advice(s);
    s=apply(s,'accept_live_advice',{rowId:s.rows[2].id,adviceId:r.advice.id});
    s=apply(s,'undo',{rowId:s.rows[0].id});
    assert.equal(s.rows[2].target.load,95);
    assert.equal(s.rows[2].target.owner,'manual');
    s=complete(s,2,actual(9,2,95));
    for(const i of [0,3])s=apply(s,'skip',{rowId:s.rows[i].id});
    s=apply(s,'finish');
    const receipt=workoutReceipts(s).receipts[0];
    assert.deepEqual(receipt.sets.map(r=>[r.position,r.status,r.load??null]),
        [[1,'skipped',null],[2,'performed',100],[3,'performed',95],[4,'skipped',null]]);
});

test('known prefilled RIR cannot drive live rep, weight or rest advice; explicit reports can',()=>{
    const policy={enabled:true,adaptiveRest:true,lighterLoads:true,role:'hypertrophy_isolation',method:'double',reps:[8,12],rir:2,
        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}};
    let s=complete(start({livePolicy:policy}),0,{...actual(8,2),rirSource:'prefilled'});
    assert.equal(advice(s).status,'live_hold');
    s=complete(s,1,{...actual(6,0),rirSource:'prefilled'});
    assert.equal(advice(s).status,'live_hold');
    assert.equal(reviewAdaptiveRest(s,'a',s.lastEventAt).status,'rest_hold');
    let r=complete(start({livePolicy:policy}),0,{...actual(6,0),rirSource:'reported'});
    r=complete(r,1,{...actual(6,0),rirSource:'reported'});
    assert.equal(advice(r).reason,'suggest_load_reduction');
    assert.equal(reviewAdaptiveRest(r,'a',r.lastEventAt).status,'rest_review');
    const decision=advice(r);
    const accepted=apply(r,'accept_live_advice',{rowId:r.rows[2].id,adviceId:decision.advice.id});
    assert.deepEqual(restoreWorkout(accepted).state,accepted);
});


test('unversioned live advice history retains its original evidence and new sessions refuse known prefill',()=>{
    const policy={enabled:true,adaptiveRest:true,lighterLoads:true,role:'hypertrophy_isolation',method:'double',reps:[8,12],rir:2,
        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}};
    let s=start({livePolicy:policy});
    assert.equal(s.issuance.effortEvidencePolicy,'reported-effort-v1');
    const historic=structuredClone(s);delete historic.issuance.effortEvidencePolicy;
    let old=restoreWorkout(historic).state;
    old=complete(old,0,{...actual(6,0),rirSource:'prefilled'});
    old=complete(old,1,{...actual(6,0),rirSource:'prefilled'});
    const decision=advice(old);
    assert.equal(decision.reason,'suggest_load_reduction');
    old=apply(old,'accept_live_advice',{rowId:old.rows[2].id,adviceId:decision.advice.id});
    assert.deepEqual(restoreWorkout(old).state,old);
    s=complete(s,0,{...actual(6,0),rirSource:'prefilled'});
    s=complete(s,1,{...actual(6,0),rirSource:'prefilled'});
    assert.equal(advice(s).status,'live_hold');
    assert.equal(reviewAdaptiveRest(s,'a',s.lastEventAt).status,'rest_hold');
});


test('portable tuning review binds both independent decisions to one immutable revision and logical clock',()=>{
    const policy={enabled:true,adaptiveRest:true,lighterLoads:true,role:'hypertrophy_isolation',method:'double',reps:[8,12],rir:2,
        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}};
    let s=complete(start({livePolicy:policy}),0,{...actual(),rirSource:'reported'});
    s=complete(s,1,{...actual(),rirSource:'reported'});
    const before=structuredClone(s),q={slotId:'a',expectedRevision:s.revision,asOf:s.lastEventAt};
    const review=reviewWorkoutTuning(s,q);assert.equal(review.status,'workout_tuning_review');
    assert.equal(review.live.reason,'suggest_load_reduction');assert.equal(review.rest.status,'rest_review');
    assert.equal(review.effortEvidencePolicy,'reported-effort-v1');assert.equal(review.mayAutoApply,false);
    assert.deepEqual(JSON.parse(JSON.stringify(review)),review);assert.deepEqual(s,before);
    assert.equal(reviewWorkoutTuning(s,{...q,expectedRevision:s.revision-1}).reason,'WORKOUT_TUNING_VIEW_STALE');
    assert.equal(reviewWorkoutTuning(s,{...q,asOf:s.lastEventAt-1}).reason,'WORKOUT_TUNING_CLOCK_REQUIRED');
    assert.equal(reviewWorkoutTuning(s,{...q,slotId:'other'}).reason,'WORKOUT_TUNING_SLOT_REQUIRED');
    const acceptanceInput={kind:'live',advice:review.live.advice,accepted:true,expectedRevision:s.revision,asOf:s.lastEventAt+1000,eventId:'portable-accept'};
    const command=reviewWorkoutTuningAcceptance(s,acceptanceInput);
    assert.equal(command.status,'workout_tuning_acceptance_ready');assert.equal(command.mayAutoApply,false);
    assert.deepEqual(JSON.parse(JSON.stringify(command)),command);
    assert.equal(reviewWorkoutTuningAcceptance(s,{...acceptanceInput,accepted:false}).reason,'EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
    assert.equal(reviewWorkoutTuningAcceptance(s,{...acceptanceInput,advice:{...review.live.advice,to:{load:5,reps:8}}}).reason,'WORKOUT_ADVICE_STALE_OR_UNAVAILABLE');
    const restInput={...acceptanceInput,kind:'rest',advice:review.rest.advice};
    assert.equal(reviewWorkoutTuningAcceptance(s,{...restInput,asOf:s.timer.deadline}).reason,'WORKOUT_ADVICE_STALE_OR_UNAVAILABLE');
    const restCommand=reviewWorkoutTuningAcceptance(s,restInput);
    assert.equal(restCommand.status,'workout_tuning_acceptance_ready');
    const rested=reduceWorkout(s,restCommand.event).state;
    assert.equal(rested.timer.deadline,s.timer.deadline+30000);assert.deepEqual(rested.rows.map(r=>r.target),s.rows.map(r=>r.target));
    assert.deepEqual(restoreWorkout(rested).state,rested);
    const restUndo={...ev(rested,'undo_rest_advice',{approved:true,sourceEventId:restCommand.event.id}),at:s.timer.deadline+1000};
    assert.equal(reduceWorkout(rested,{...restUndo,approved:false}).reason,'TUNING_UNDO_REQUIRES_LATEST_CHANGE');
    assert.equal(reduceWorkout(rested,{...restUndo,sourceEventId:'wrong'}).reason,'TUNING_UNDO_REQUIRES_LATEST_CHANGE');
    const restUndone=reduceWorkout(rested,restUndo);
    assert.equal(restUndone.status,'session_ready',JSON.stringify(restUndone));
    assert.deepEqual(restUndone.state.rows,s.rows);
    assert.deepEqual(restUndone.state.timer,s.timer);
    assert.ok(restUndone.state.timer.deadline<restUndone.state.lastEventAt,'no elapsed rest is added back');
    assert.deepEqual(restUndone.state.issuance,s.issuance);
    assert.deepEqual(restoreWorkout(restUndone.state).state,restUndone.state);
    assert.equal(reduceWorkout(restUndone.state,restUndo).reason,'ALREADY_APPLIED');
    const restLogged=complete(rested,2,actual(8,2));
    assert.equal(reduceWorkout(restLogged,ev(restLogged,'undo_rest_advice',{approved:true,sourceEventId:restCommand.event.id})).reason,'TUNING_UNDO_REQUIRES_LATEST_CHANGE');
    console.log('M3E_REST_ADVICE_UNDO',JSON.stringify({explicit:true,wrongSourceRefused:true,exactRows:true,exactDeadline:true,elapsedPreserved:true,issuance:true,coldReplay:true,duplicateSafe:true,loggedRefused:true}));
    const accepted=reduceWorkout(s,command.event).state;
    assert.ok(accepted);assert.equal(accepted.rows[2].target.load,95);
    const undo=ev(accepted,'undo_live_advice',{approved:true,sourceEventId:command.event.id});
    const refused=reduceWorkout(accepted,{...undo,approved:false});
    assert.equal(refused.reason,'TUNING_UNDO_REQUIRES_LATEST_CHANGE');
    const undone=reduceWorkout(accepted,undo);
    assert.equal(undone.status,'session_ready',JSON.stringify(undone));
    assert.deepEqual(undone.state.rows,s.rows);assert.deepEqual(undone.state.timer,s.timer);
    assert.deepEqual(undone.state.issuance,s.issuance);assert.deepEqual(restoreWorkout(undone.state).state,undone.state);
    assert.equal(reduceWorkout(undone.state,undo).reason,'ALREADY_APPLIED');
    const logged=complete(accepted,2,actual(8,2,95));
    assert.equal(reduceWorkout(logged,ev(logged,'undo_live_advice',{approved:true,sourceEventId:command.event.id})).reason,'TUNING_UNDO_REQUIRES_LATEST_CHANGE');
    console.log('M3E_TUNING_UNDO',JSON.stringify({exactRows:true,timer:true,issuance:true,coldReplay:true,explicit:true,duplicateSafe:true,loggedRefused:true}));
    assert.equal(reviewWorkoutTuningAcceptance(accepted,acceptanceInput).reason,'WORKOUT_TUNING_VIEW_STALE');
    assert.deepEqual(s,before);
    console.log('M3E_PORTABLE_TUNING_ACCEPTANCE',JSON.stringify({explicit:true,forgeryRefused:true,expiredRestRefused:true,independentRest:true,independentLoad:true,serializable:true,staleRefused:true,coldReplay:true,immutable:true}));
    assert.equal(reviewWorkoutTuning(accepted,q).reason,'WORKOUT_TUNING_VIEW_STALE');
    const fresh=reviewWorkoutTuning(accepted,{...q,expectedRevision:accepted.revision,asOf:accepted.lastEventAt});
    assert.equal(fresh.live.status,'live_hold');assert.equal(fresh.rest.status,'rest_hold');
    assert.deepEqual(restoreWorkout(accepted).state,accepted);
    console.log('M3E_PORTABLE_TUNING_FRAME',JSON.stringify({exactRevision:true,logicalClock:true,scope:true,serializable:true,reviewOnly:true,staleRefused:true,independentChoices:true,coldReplay:true}));
});
test('a set that beats its reps with more in reserve than planned gets a heavier next set, or more reps where no heavier weight fits',()=>{
    const at=reps=>start({targets:Array.from({length:4},()=>({kind:'working',load:100,reps,rir:2,unit:'lb',restSeconds:90,owner:'prescription'}))});
    // 8 reps at 5 in reserve for a target of 8 at 2: capacity 100 x (30+8+5) fits 107.5 x (30+8+2); the grid makes 105.
    let s=complete(at(8),0,actual(8,5)),r=advice(s);
    assert.equal(r.reason,'suggest_load_increase');
    assert.deepEqual(r.advice.to,{load:105,reps:8});
    assert.equal(r.advice.earnedProgression,false);
    s=apply(s,'accept_live_advice',{rowId:s.rows[1].id,adviceId:r.advice.id});
    assert.equal(s.rows[1].target.load,105);assert.equal(s.rows[1].issuedTarget.load,100);
    // Far too light: one step is at most 10% heavier.
    assert.deepEqual(advice(complete(at(8),0,actual(15,5))).advice.to,{load:110,reps:8});
    // A small margin the grid can't make heavier: more reps, up to the range's top.
    r=advice(complete(at(10),0,actual(10,4)));
    assert.equal(r.reason,'suggest_rep_increase');
    assert.deepEqual(r.advice.to,{load:100,reps:12});
    // Already at the range's top with no heavier step: keep the target.
    assert.equal(advice(complete(at(12),0,actual(12,4))).reason,'RETAIN_CURRENT_TARGET');
    // On the planned effort, or short of the reps: no increase.
    assert.notEqual(advice(complete(at(8),0,actual(8,2))).reason,'suggest_load_increase');
    assert.notEqual(advice(complete(at(8),0,actual(7,5))).reason,'suggest_load_increase');
    // Past the range's top at the planned reserve: heavier too (16 reps on 8–12 at 2 in reserve).
    for(const t of [8,10,12])assert.equal(advice(complete(at(t),0,actual(16,2))).reason,'suggest_load_increase',String(t));
    assert.deepEqual(advice(complete(at(10),0,actual(16,2))).advice.to,{load:110,reps:10});
    // At the range's top on the planned reserve: no increase.
    assert.notEqual(advice(complete(at(12),0,actual(12,2))).reason,'suggest_load_increase');
});
test('double progression suggests no weight under its own unless the program turns lighter weights on',()=>{
    const off=start(),ex=off.issuance.exercises[0];delete ex.livePolicy.lighterLoads;
    const s=complete(complete(off,0),1);
    assert.equal(advice(s).reason,'LIGHTER_WEIGHTS_OFF');
    // Other methods keep the reduction.
    const dyn=start();delete dyn.issuance.exercises[0].livePolicy.lighterLoads;dyn.issuance.exercises[0].livePolicy.method='dynamic';
    assert.equal(advice(complete(complete(dyn,0),1)).reason,'suggest_load_reduction');
});
