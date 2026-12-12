import test from 'node:test';
import assert from 'node:assert/strict';
import {compileRepFlex,validIssuedBridge} from './rep-flex.mjs';
import {reviewProgression} from './double-progression.mjs';
import {issueWorkout,reduceWorkout,workoutReceipts,restoreWorkout} from './session-runtime.mjs';
import {assessContinuousCoaching} from './coach-assessment.mjs';
import {continuousPreset} from './continuous-policy.mjs';

const identity={exerciseId:'db_curl',slotId:'upper:curl',gymId:'gym',equipmentInstanceId:'dumbbells',attachmentId:'none'};
const repFlex={policyVersion:'coarse-load-bridge-v1',min:6,max:15};
const context=(method='double')=>({phase:'hypertrophy_accumulation',method,reps:[8,12],sets:3,rir:2,repFlex});
const make=(load,reps,stock,method='double')=>{
    const c=context(method);
    return {identity,prescription:{method,reps:c.reps,sets:3,rir:2,repFlex},progressionContext:c,
        loadingMode:'external_load',inventory:{kind:'exact',unit:'lb',loads:stock},asOf:3000,
        history:[{identity,unit:'lb',receiptId:'verified',completedAt:1000,verified:true,completed:true,
            plannedWorkingSets:3,progressionContext:c,sets:[1,2,3].map(position=>({
                position,status:'performed',load,reps,rir:2}))}]};
};
test('bounded extra reps bridge a 40 to 45 lb dumbbell increment instead of forcing or permanently blocking it',()=>{
    const r=make(40,12,[35,40,45]),before=structuredClone(r);
    let result=reviewProgression(r);
    assert.equal(result.reason,'REP_RANGE_BRIDGE');
    assert.ok(result.targets.every(t=>t.load===40&&t.reps===13&&t.repBridge.kind==='build_above_range'));
    assert.deepEqual(r,before);
    r.history[0].sets.forEach(s=>s.reps=13);
    result=reviewProgression(r);
    assert.ok(result.targets.every(t=>t.load===45&&t.reps===8&&t.repBridge.kind==='capacity_supported_increment'));
});
test('large but bounded jump can enter below nominal range and rebuild without a spurious weight decrease',()=>{
    const r=make(25,12,[20,25,30]);
    for(const reps of [12,13,14]){
        r.history[0].sets.forEach(s=>s.reps=reps);
        const v=reviewProgression(r);
        assert.ok(v.targets.every(t=>t.load===25&&t.reps===reps+1));
    }
    r.history[0].sets.forEach(s=>s.reps=15);
    const v=reviewProgression(r);
    assert.ok(v.targets.every(t=>t.load===30&&t.reps===7&&t.repBridge.kind==='enter_below_range'));
    r.history[0].sets=v.targets.map(t=>({position:t.position,status:'performed',load:t.load,reps:t.reps,rir:t.rir,
        issuedBridge:t.repBridge}));
    const rebuilt=reviewProgression(r);
    assert.equal(rebuilt.reason,'REP_RANGE_BRIDGE_REBUILD');
    assert.ok(rebuilt.targets.every(t=>t.load===30&&t.reps===8&&!t.repBridge));
    r.history[0].sets.forEach(s=>s.rir=0);
    assert.notEqual(reviewProgression(r).reason,'REP_RANGE_BRIDGE_REBUILD');
});
test('dynamic progression bridges independently and ordinary smaller increments take priority',()=>{
    const r=make(40,12,[35,40,45],'dynamic');
    r.history[0].sets[1].load=35;r.history[0].sets[1].reps=10;r.history[0].sets[1].rir=3;
    r.history[0].sets[2].load=35;r.history[0].sets[2].reps=12;
    const v=reviewProgression(r);
    assert.deepEqual(v.targets.map(t=>[t.load,t.reps]),[[40,13],[35,11],[35,13]]);
    assert.equal(v.targets[1].repBridge,undefined);
    r.inventory.loads=[35,37.5,40,42.5,45];
    const small=reviewProgression(r);
    assert.equal(small.targets[0].load,42.5);assert.equal(small.targets[0].repBridge,undefined);
});
test('bridge excludes excessive jumps, primary strength, recovery, barbell and unverified effort',()=>{
    const r=make(20,12,[20,30]);assert.equal(reviewProgression(r).reason,'AVAILABLE_INCREMENT_TOO_LARGE');
    r.inventory.loads=[20,24];r.history[0].sets[0].rir=null;
    assert.ok(reviewProgression(r).targets.every(t=>!t.repBridge));
    const ex={flags:{barbell:false,bodyweight:false},practicalReps:[6,14]};
    assert.deepEqual(compileRepFlex(ex,'hypertrophy_isolation','hypertrophy_accumulation',[8,12]),
        {policyVersion:'coarse-load-bridge-v1',min:6,max:14});
    assert.equal(compileRepFlex(ex,'primary_strength','strength_accumulation',[8,12]),undefined);
    assert.equal(compileRepFlex(ex,'hypertrophy_isolation','recovery',[8,12]),undefined);
    assert.equal(compileRepFlex({...ex,flags:{barbell:true}},'hypertrophy_compound','hypertrophy_accumulation',[8,12]),undefined);
});
test('issued bridge survives workout replay and actual receipt; arbitrary out-of-range prescription does not',()=>{
    const r=make(25,15,[20,25,30]),proposal=reviewProgression(r);
    const input={workoutId:'workout-bridge',planRevision:'p1',issuedAt:1000,
        exercises:[{identity,unit:'lb',progressionContext:r.progressionContext,
            targets:proposal.targets.map(t=>({...t,kind:'working',owner:'prescription',restSeconds:90}))}]};
    let s=issueWorkout(input).state;assert.ok(s);
    for(const row of s.rows){
        const target=row.issuedTarget;
        const event={id:'e'+s.revision,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+100,
            type:'complete',rowId:row.id,actual:{load:target.load,reps:target.reps,rir:target.rir,unit:'lb'}};
        s=reduceWorkout(s,event).state;
    }
    s=reduceWorkout(s,{id:'finish',workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+100,type:'finish'}).state;
    assert.deepEqual(restoreWorkout(s).state,s);
    const received=workoutReceipts(s).receipts[0];
    assert.ok(received.sets.every(row=>validIssuedBridge(row.issuedBridge,r.progressionContext,row.load,row.reps)));
    r.history=[received];assert.equal(reviewProgression(r).reason,'REP_RANGE_BRIDGE_REBUILD');
    const invalid=structuredClone(input);delete invalid.exercises[0].targets[0].repBridge;
    assert.equal(issueWorkout(invalid).reason,'INVALID_ISSUED_PROGRESSION_CONTEXT');
    const tampered=structuredClone(input);tampered.exercises[0].targets[0].repBridge.load=3100;
    assert.equal(issueWorkout(tampered).reason,'INVALID_ISSUED_REP_BRIDGE');
});
test('coach recognizes an authorized below-range bridge as planned work rather than repeated hard misses',()=>{
    const r=make(25,15,[20,25,30]),v=reviewProgression(r),c=r.progressionContext;
    const slots=['curl','extension'];
    const plan={id:'p',revision:1,continuous:continuousPreset('auto_coach').configuration,
        weeks:[1,2].map(i=>({id:'w'+i,phase:c.phase,status:'completed',
            sessions:[{dayId:'upper',exercises:slots.map(slotId=>({slotId,exerciseId:slotId,sets:3,
                prescription:{reps:c.reps,rir:c.rir,repFlex,progressionMethod:c.method}}))}]}))};
    const receipts=plan.weeks.flatMap((w,i)=>slots.map(slotId=>({planId:plan.id,weekId:w.id,dayId:'upper',
        identity:{slotId,exerciseId:slotId},receiptId:w.id+slotId,verified:true,completed:true,
        completedAt:1000+i*100,plannedWorkingSets:3,sets:v.targets.map(t=>({
            position:t.position,status:'performed',load:t.load,reps:t.reps,rir:t.rir,issuedBridge:t.repBridge}))})));
    const result=assessContinuousCoaching({plan,receipts,asOf:3000});
    assert.equal(result.state,'maintain');
    receipts.forEach(r=>r.sets.forEach(s=>delete s.issuedBridge));
    assert.equal(assessContinuousCoaching({plan,receipts,asOf:3000}).state,'recovery_review');
});

test('shortened exposure preserves exact reviewed flexible targets without inventing performed work',()=>{
    for(const method of ['double','dynamic','ladder']){
        const r=make(25,15,[20,25,30],method),proposal=reviewProgression(r);
        assert.ok(proposal.targets.every(t=>t.load===30&&t.reps===7&&t.repBridge));
        const input={workoutId:'short-bridge-'+method,planRevision:'p1',issuedAt:1000,
            exercises:[{identity,unit:'lb',progressionContext:r.progressionContext,
                targets:proposal.targets.map(t=>({...t,kind:'working',owner:'prescription',restSeconds:90}))}],
            shortSession:{status:'short_session_review',policyVersion:'short-session-v1',
                selections:[{slotId:identity.slotId,plannedSets:3,selectedSets:2,reason:'ordinary'}],omittedSets:1}};
        let issued=issueWorkout(input);assert.equal(issued.status,'session_ready',JSON.stringify(issued));let state=issued.state;
        for(const row of state.rows.filter(x=>x.status==='pending')){
            const target=row.issuedTarget;
            const result=reduceWorkout(state,{id:'e'+state.revision,type:'complete',workoutId:state.workoutId,expectedRevision:state.revision,
                at:state.lastEventAt+100,rowId:row.id,actual:{load:target.load,reps:target.reps,rir:target.rir,unit:'lb'}});
            assert.equal(result.status,'session_ready',JSON.stringify(result));state=result.state;
        }
        state=reduceWorkout(state,{id:'finish',type:'finish',workoutId:state.workoutId,expectedRevision:state.revision,at:state.lastEventAt+100}).state;
        assert.deepEqual(restoreWorkout(state).state,state);
        const receipt=workoutReceipts(state).receipts[0];assert.equal(receipt.shortened,true);
        assert.deepEqual(receipt.sets[2],{position:3,status:'skipped',omissionReason:'TIME_LIMIT',issuedLoad:30,issuedReps:7});
        r.history=[receipt];const before=structuredClone(r),held=reviewProgression(r);
        assert.equal(held.reason,'HOLD_AFTER_TIME_LIMITED_EXPOSURE');
        assert.deepEqual(held.evidence.observedPositions,[1,2]);assert.deepEqual(held.evidence.omittedPositions,[3]);
        assert.deepEqual(held.evidence.heldBridgePositions,[1,2,3]);
        assert.ok(held.targets.every(x=>x.load===30&&x.reps===7&&validIssuedBridge(x.repBridge,r.progressionContext,x.load,x.reps)));
        assert.deepEqual(r,before);
        const next=issueWorkout({...input,workoutId:'full-bridge-'+method,issuedAt:2000,shortSession:undefined,
            exercises:[{...input.exercises[0],targets:held.targets.map(x=>({...x,kind:'working',owner:'prescription',restSeconds:90}))}]});
        assert.equal(next.status,'session_ready',JSON.stringify(next));
        const miss=structuredClone(r);miss.history[0].sets[0].reps=6;
        assert.equal(reviewProgression(miss).reason,'SHORT_EXPOSURE_BRIDGE_REVIEW_REQUIRED');
        const bad=structuredClone(r);bad.history[0].sets[2].issuedReps=4;
        assert.equal(reviewProgression(bad).reason,'SHORT_EXPOSURE_BRIDGE_REVIEW_REQUIRED');
    }
    console.log('M3E_SHORT_SESSION_REP_BRIDGE',JSON.stringify({double:true,dynamic:true,ladder:true,actualReceipt:true,omittedNotActual:true,exactHeldTargets:true,validReissuance:true,coldReplay:true,hardMissRefused:true,invalidOmissionRefused:true,immutable:true}));
});
test('time-limited above-range bridge holds its reviewed target rather than resetting or awarding a new rep',()=>{
    const r=make(40,12,[35,40,45]),proposal=reviewProgression(r);
    const h=r.history[0];h.shortened=true;
    h.sets=proposal.targets.map((x,i)=>i===2?{position:3,status:'skipped',omissionReason:'TIME_LIMIT',issuedLoad:x.load,issuedReps:x.reps}:
        {position:x.position,status:'performed',load:x.load,reps:x.reps,rir:x.rir,issuedBridge:x.repBridge});
    const held=reviewProgression(r);
    assert.equal(held.reason,'HOLD_AFTER_TIME_LIMITED_EXPOSURE');
    assert.ok(held.targets.every(x=>x.load===40&&x.reps===13&&validIssuedBridge(x.repBridge,r.progressionContext,x.load,x.reps)));
});

test('uneven or unknown effort retains reviewed below-range bridge instead of silently increasing reps',()=>{
    for(const method of ['double','dynamic','ladder']){
        const r=make(25,15,[20,25,30],method),proposal=reviewProgression(r);
        r.history[0].sets=proposal.targets.map(t=>({position:t.position,status:'performed',load:t.load,reps:t.reps,rir:t.rir,issuedBridge:t.repBridge}));
        r.history[0].sets[0].rir=null;
        const before=structuredClone(r),held=reviewProgression(r);
        assert.equal(held.status,'progression_review');
        assert.equal(held.targets[0].load,30);assert.equal(held.targets[0].reps,7);
        assert.ok(validIssuedBridge(held.targets[0].repBridge,r.progressionContext,30,7));
        if(method==='dynamic'){
            assert.deepEqual(held.targets.map(t=>t.reps),[7,8,8]);
            assert.equal(held.evidence[0].reason,'HOLD_REVIEWED_REP_BRIDGE');
        }else{
            assert.equal(held.reason,'HOLD_REVIEWED_REP_BRIDGE');
            assert.ok(held.targets.every(t=>t.reps===7&&validIssuedBridge(t.repBridge,r.progressionContext,t.load,t.reps)));
        }
        assert.deepEqual(r,before);
        const next=issueWorkout({workoutId:'held-'+method,planRevision:'p',issuedAt:2000,
            exercises:[{identity,unit:'lb',progressionContext:r.progressionContext,
                targets:held.targets.map(t=>({...t,kind:'working',owner:'prescription',restSeconds:90}))}]});
        assert.equal(next.status,'session_ready',JSON.stringify(next));
        assert.deepEqual(restoreWorkout(next.state).state,next.state);
        r.history[0].sets[0].rir=2;
        assert.ok(reviewProgression(r).targets.every(t=>t.load===30&&t.reps===8&&!t.repBridge));
        r.history[0].sets[0].rir=3;r.history[0].sets[0].reps=6;
        const uneven=reviewProgression(r);assert.equal(uneven.targets[0].reps,7);
        r.history[0].sets[0].rir=0;
        const hard=reviewProgression(r);
        if(method==='dynamic')assert.equal(hard.targets[0].load,25);
        else assert.equal(hard.targets[0].load,30);
        r.history[0].sets[1]={position:2,status:'skipped'};
        const incomplete=reviewProgression(r);
        assert.equal(incomplete.reason,method==='dynamic'?'POSITION_CALIBRATION_REQUIRED':'INCOMPLETE_REP_BRIDGE_REVIEW_REQUIRED');
    }
    console.log('M3E_UNEVEN_REP_BRIDGE_HOLD',JSON.stringify({double:true,dynamic:true,ladder:true,unknownEffort:true,unevenReps:true,hardMissPolicyRetained:true,noPositionBorrowing:true,earnedRebuild:true,validIssuance:true,coldReplay:true,immutable:true}));
});

test('above-range bridge repeats only actual reached intent without known adverse effort',()=>{
    for(const method of ['double','dynamic','ladder','linear']){
        const r=make(40,12,[35,40,45],method),proposed=reviewProgression(r);
        assert.ok(proposed.targets.every(t=>t.load===40&&t.reps===13&&t.repBridge.kind==='build_above_range'),JSON.stringify(proposed));
        let state=issueWorkout({workoutId:'above-'+method,planRevision:'p',issuedAt:1000,
            exercises:[{identity,unit:'lb',progressionContext:r.progressionContext,
                targets:proposed.targets.map(t=>({...t,kind:'working',owner:'prescription',restSeconds:90}))}]}).state;
        assert.ok(state);
        for(const row of state.rows){
            const result=reduceWorkout(state,{id:'e'+state.revision,workoutId:state.workoutId,expectedRevision:state.revision,
                type:'complete',at:state.lastEventAt+100,rowId:row.id,actual:{load:40,reps:13,rir:null,unit:'lb'}});
            assert.equal(result.status,'session_ready',JSON.stringify(result));state=result.state;
        }
        state=reduceWorkout(state,{id:'finish',workoutId:state.workoutId,expectedRevision:state.revision,type:'finish',at:state.lastEventAt+100}).state;
        assert.deepEqual(restoreWorkout(state).state,state);
        r.history=workoutReceipts(state).receipts;
        const before=structuredClone(r),held=reviewProgression(r);
        assert.equal(held.status,'progression_review');
        assert.ok(held.targets.every(t=>t.load===40&&t.reps===13&&validIssuedBridge(t.repBridge,r.progressionContext,40,13)));
        assert.deepEqual(r,before);
        const renewed=issueWorkout({workoutId:'held-'+method,planRevision:'p',issuedAt:3000,
            exercises:[{identity,unit:'lb',progressionContext:r.progressionContext,
                targets:held.targets.map(t=>({...t,kind:'working',owner:'prescription',restSeconds:90}))}]});
        assert.equal(renewed.status,'session_ready');
        const control=structuredClone(r);control.history[0].sets.forEach(s=>s.rir=2);
        assert.ok(reviewProgression(control).targets.every(t=>t.load===45&&t.reps===8));
        const adverse=structuredClone(r);adverse.history[0].sets.forEach(s=>s.rir=0);
        assert.ok(reviewProgression(adverse).targets.every(t=>t.load===40&&t.reps<=12&&!t.repBridge));
        const short=structuredClone(r);short.history[0].sets.forEach(s=>s.reps=11);
        assert.ok(reviewProgression(short).targets.every(t=>t.load===40&&t.reps<=12&&!t.repBridge));
        const mixed=structuredClone(r);mixed.history[0].sets[1].reps=11;
        const mixedResult=reviewProgression(mixed);
        assert.deepEqual(mixedResult.targets.map(t=>t.reps),method==='ladder'?[11,11,11]:[13,11,13]);
        assert.deepEqual(r,before);
    }
    console.log('M3E_ABOVE_RANGE_EFFORT_HOLD',JSON.stringify({actual:true,double:true,dynamic:true,ladder:true,linear:true,unknownEffortHold:true,
        earnedIncrement:true,adverseEffortNotHeld:true,unreachedTargetNotHeld:true,unevenPositions:true,validIssuance:true,coldReplay:true,immutable:true}));
});
