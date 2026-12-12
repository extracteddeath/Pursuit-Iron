import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewProgression} from './double-progression.mjs';
import {issueWorkout,reduceWorkout,workoutReceipts,restoreWorkout} from './session-runtime.mjs';
import {compileStrengthCurve} from './strength-intensity-curve.mjs';

const identity={exerciseId:'db_curl',slotId:'upper:curl',gymId:'gym-a',equipmentInstanceId:'db-a',attachmentId:'none'};
const context=(phase='hypertrophy_accumulation',method='double',reps=[8,12],rir=2)=>({phase,method,reps,rir,sets:3});
const receipt=(load=40,reps=12,rir=2,ctx=context())=>({identity,unit:'lb',receiptId:'p1',
    completedAt:1000,verified:true,completed:true,plannedWorkingSets:3,progressionContext:ctx,
    sets:[1,2,3].map(position=>({position,status:'performed',load,reps,rir}))});
const request=(r=receipt(),ctx=context())=>({identity,prescription:{sets:ctx.sets,reps:ctx.reps,rir:ctx.rir,method:ctx.method},
    progressionContext:ctx,asOf:3000,history:[r],loadingMode:'external_load',
    inventory:{kind:'exact',unit:'lb',loads:[20,25,30,35,40,42.5,45,80]}});
test('all ordinary load methods respect actual capacity and reject oversized inventory gaps',()=>{
    for(const method of ['double','dynamic','linear','ladder','e1rm']){
        const ctx=method==='e1rm'?context('strength_accumulation',method,[3,5],2):context(undefined,method);
        const r=request(receipt(40,method==='e1rm'?5:12,2,ctx),ctx);
        r.inventory.loads=[35,40,80];
        const held=reviewProgression(r);
        assert.equal(held.status,'progression_review',JSON.stringify(held));
        assert.ok(held.targets.every(t=>t.load===40));
    }
    const r=request();assert.ok(reviewProgression(r).targets.every(t=>t.load===42.5));
    r.inventory.loads=[40,45];assert.equal(reviewProgression(r).reason,'AVAILABLE_INCREMENT_TOO_LARGE');
    r.history[0].sets.forEach(s=>{s.reps=6;s.rir=0;});r.inventory.loads=[20,40];
    assert.equal(reviewProgression(r).reason,'AVAILABLE_DECREASE_TOO_LARGE');
});
test('changed rep band and phase cannot earn load from an old prescription',()=>{
    const r=request(receipt(),context('strength_accumulation','double',[5,8],2));
    assert.equal(reviewProgression(r).reason,'PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD');
    assert.ok(reviewProgression(r).targets.every(t=>t.load===40&&t.reps===5));
    const harder=request(receipt(40,8,2),context('hypertrophy_accumulation','double',[12,15],2));
    assert.equal(reviewProgression(harder).reason,'CHANGED_PRESCRIPTION_CAPACITY_REVIEW_REQUIRED');
    delete r.progressionContext;assert.equal(reviewProgression(r).reason,'CURRENT_PROGRESSION_CONTEXT_REQUIRED');
});
test('recovery receipt cannot become a productive load baseline or award progression',()=>{
    const r=request(),recovery=receipt(25,10,5,context('recovery','double',[10,15],5));
    recovery.completedAt=2000;recovery.receiptId='recovery';
    r.history.push(recovery);
    assert.equal(reviewProgression(r).reason,'REVIEWED_PRODUCTIVE_RESTORATION_REQUIRED');
    r.restoration={approved:true,recoveryReceiptId:'recovery',productiveReceiptId:'p1'};
    const restored=reviewProgression(r);
    assert.equal(restored.reason,'RESTORE_VERIFIED_PRODUCTIVE_LOAD');
    assert.ok(restored.targets.every(t=>t.load===40&&t.reps===8));
    r.history[1].sets[0].pain=true;
    assert.equal(reviewProgression(r).reason,'REVIEWED_PRODUCTIVE_RESTORATION_REQUIRED');
    delete r.history[1].sets[0].pain;r.history[0].verified=false;
    assert.equal(reviewProgression(r).reason,'REVIEWED_PRODUCTIVE_RESTORATION_REQUIRED');
});
test('non-comparable work, invalid timestamps and zero-RIR misses cannot earn unsafe changes',()=>{
    const r=request();r.history[0].sets[0].interrupted=true;
    assert.equal(reviewProgression(r).reason,'NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED');
    delete r.history[0].sets[0].interrupted;
    r.history.push({...receipt(),completedAt:null,receiptId:'broken'});
    assert.equal(reviewProgression(r).reason,'INVALID_COMPATIBLE_RECEIPT_TIME');
    const c=context(undefined,'double',[8,12],0),zero=request(receipt(40,6,0,c),c);
    assert.equal(reviewProgression(zero).reason,'REPEATED_VERIFIED_HARD_MISS');
    assert.equal(reviewProgression(zero).targets[0].load,35);
});
test('session runtime retains immutable issued context even when actual reps differ',()=>{
    const c=context(),input={workoutId:'w',planRevision:'p',issuedAt:1000,
        exercises:[{identity,unit:'lb',progressionContext:c,targets:[1,2,3].map(()=>({
            kind:'working',load:40,reps:8,rir:2,unit:'lb',owner:'prescription',restSeconds:90}))}]};
    let s=issueWorkout(input).state;
    for(const row of s.rows){
        const r=reduceWorkout(s,{id:'e'+s.revision,type:'complete',workoutId:'w',expectedRevision:s.revision,
            at:s.lastEventAt+100,rowId:row.id,actual:{load:40,reps:12,rir:2,unit:'lb'}});
        assert.equal(r.status,'session_ready');s=r.state;
    }
    s=reduceWorkout(s,{id:'finish',type:'finish',workoutId:'w',expectedRevision:s.revision,at:s.lastEventAt+100}).state;
    const r=workoutReceipts(s).receipts[0];
    assert.deepEqual(r.progressionContext,c);assert.equal(r.sets[0].reps,12);
    assert.equal(reviewProgression(request(r)).targets[0].load,42.5);
    input.exercises[0].progressionContext.sets=2;
    assert.equal(issueWorkout(input).reason,'INVALID_ISSUED_PROGRESSION_CONTEXT');
});

test('exiting a straight strength curve with identical numeric targets holds exact verified load',()=>{
    const curve=compileStrengthCurve({phase:'strength_accumulation',week:3,weeks:3,blockId:'strength'});
    const destination=context('strength_accumulation','double',[curve.topReps,curve.topReps],curve.topRir);
    const source={...destination,straightCurve:curve};
    let s=issueWorkout({workoutId:'curve-exit',planRevision:'p',issuedAt:1000,
        exercises:[{identity,role:'primary_strength',unit:'lb',progressionContext:source,
            targets:Array.from({length:3},()=>({kind:'working',load:40,reps:curve.topReps,rir:curve.topRir,
                unit:'lb',owner:'prescription',restSeconds:180}))}]}).state;
    assert.ok(s);
    for(const row of s.rows){
        const result=reduceWorkout(s,{id:'e'+s.revision,type:'complete',workoutId:s.workoutId,expectedRevision:s.revision,
            at:s.lastEventAt+100,rowId:row.id,actual:{load:40,reps:curve.topReps+3,rir:curve.topRir,unit:'lb'}});
        assert.equal(result.status,'session_ready');s=result.state;
    }
    s=reduceWorkout(s,{id:'finish',type:'finish',workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+100}).state;
    assert.deepEqual(restoreWorkout(s).state,s);
    const r=workoutReceipts(s).receipts[0],q=request(r,destination),before=structuredClone(q);
    const reviewed=reviewProgression(q);
    assert.equal(reviewed.reason,'PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD');
    assert.ok(reviewed.targets.every(t=>t.load===40&&t.reps===curve.topReps));
    assert.deepEqual(reviewed.evidence.previousContext,source);
    assert.deepEqual(reviewed.evidence.currentContext,destination);
    assert.deepEqual(q,before);
    const ordinary=structuredClone(q);ordinary.history[0].progressionContext=destination;
    assert.equal(reviewProgression(ordinary).reason,'ALL_SETS_EARNED_NEXT_INCREMENT');
    const issued=issueWorkout({workoutId:'ordinary-next',planRevision:'p',issuedAt:3000,
        exercises:[{identity,role:'primary_strength',unit:'lb',progressionContext:destination,
            targets:reviewed.targets.map(t=>({...t,kind:'working',owner:'prescription',restSeconds:180}))}]});
    assert.equal(issued.status,'session_ready');
    assert.deepEqual(restoreWorkout(issued.state).state,issued.state);
    console.log('M3E_STRAIGHT_CURVE_EXIT_HOLD',JSON.stringify({actual:true,identicalNumericTargets:true,curveExitHold:true,ordinaryControlIncrease:true,
        exactPreviousContext:true,validReissuance:true,coldReplay:true,immutable:true}));
});

test('reduced dynamic dose after shortened work retains only individually verified positions',()=>{
    const prior={...context('hypertrophy_accumulation','dynamic'),sets:4};
    const next={...prior,sets:2,reps:[10,12]},targets=[40,35,30,25].map(load=>({
        kind:'working',load,reps:12,rir:2,unit:'lb',owner:'prescription',restSeconds:90}));
    const input={workoutId:'short-positional',planRevision:'p',issuedAt:1000,
        exercises:[{identity,unit:'lb',progressionContext:prior,targets}],
        shortSession:{status:'short_session_review',policyVersion:'short-session-v1',
            selections:[{slotId:identity.slotId,plannedSets:4,selectedSets:2,reason:'ordinary'}],omittedSets:2}};
    const issued=issueWorkout(input);assert.equal(issued.status,'session_ready',JSON.stringify(issued));let state=issued.state;
    for(const row of state.rows.filter(r=>r.status==='pending')){
        const r=reduceWorkout(state,{id:'e'+state.revision,workoutId:state.workoutId,expectedRevision:state.revision,
            type:'complete',at:state.lastEventAt+100,rowId:row.id,actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}});
        assert.equal(r.status,'session_ready',JSON.stringify(r));state=r.state;
    }
    state=reduceWorkout(state,{id:'finish',workoutId:state.workoutId,expectedRevision:state.revision,type:'finish',at:state.lastEventAt+100}).state;
    assert.deepEqual(restoreWorkout(state).state,state);
    const source=workoutReceipts(state).receipts[0];
    assert.equal(source.shortened,true);assert.deepEqual(source.sets.slice(2),[3,4].map(position=>({
        position,status:'skipped',omissionReason:'TIME_LIMIT',issuedLoad:targets[position-1].load,issuedReps:12})));
    const q=request(source,next),before=structuredClone(q),review=reviewProgression(q);
    assert.equal(review.reason,'SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD');
    assert.deepEqual(review.targets.map(t=>[t.position,t.load,t.reps]),[[1,40,10],[2,35,10]]);
    assert.deepEqual(review.evidence.observedPositions,[1,2]);assert.deepEqual(review.evidence.omittedPositions,[3,4]);
    const renewed=issueWorkout({workoutId:'short-positional-return',planRevision:'p',issuedAt:3000,
        exercises:[{identity,unit:'lb',progressionContext:next,
            targets:review.targets.map(t=>({...t,kind:'working',owner:'prescription',restSeconds:90}))}]});
    assert.equal(renewed.status,'session_ready');assert.deepEqual(restoreWorkout(renewed.state).state,renewed.state);
    const missing=request(source,{...next,sets:3});
    assert.equal(reviewProgression(missing).reason,'SHORT_EXPOSURE_CHANGED_POSITION_REVIEW_REQUIRED');
    const swapped=structuredClone(q);swapped.history[0].sets[1]={position:2,status:'skipped',omissionReason:'TIME_LIMIT',issuedLoad:35,issuedReps:12};
    swapped.history[0].sets[2]={position:3,status:'performed',load:30,reps:12,rir:2};
    assert.equal(reviewProgression(swapped).reason,'SHORT_EXPOSURE_CHANGED_POSITION_REVIEW_REQUIRED');
    const unsafe=structuredClone(q);unsafe.history[0].sets[1].rir=null;
    assert.equal(reviewProgression(unsafe).reason,'SHORT_EXPOSURE_CHANGED_CAPACITY_REVIEW_REQUIRED');
    const stock=structuredClone(q);stock.inventory.loads=[20,25,30,40,45];
    assert.equal(reviewProgression(stock).reason,'SHORT_EXPOSURE_CHANGED_CAPACITY_REVIEW_REQUIRED');
    assert.deepEqual(q,before);
    console.log('M3E_SHORT_DYNAMIC_DOSE_HOLD',JSON.stringify({actual:true,performedSets:2,omittedSets:2,retainedLoads:[40,35],nextReps:10,
        noPositionBorrowing:true,unobservedRefused:true,unknownEffortRefused:true,missingStockRefused:true,validReissuance:true,coldReplay:true,immutable:true}));
});

test('reduced ordinary dose after fully performed work holds verified load and exact positions',()=>{
    for(const method of ['double','dynamic','linear','ladder']){
        const prior={...context('hypertrophy_accumulation',method),sets:4};
        const next={...prior,sets:2,reps:[10,12]};
        const loads=method==='dynamic'?[40,35,30,25]:[40,40,40,40];
        const issued=issueWorkout({workoutId:'full-dose-'+method,planRevision:'p',issuedAt:1000,
            exercises:[{identity,unit:'lb',progressionContext:prior,
                targets:loads.map(load=>({kind:'working',load,reps:12,rir:2,unit:'lb',owner:'prescription',restSeconds:90}))}]});
        assert.equal(issued.status,'session_ready',JSON.stringify(issued));let state=issued.state;
        for(const row of state.rows){
            const r=reduceWorkout(state,{id:'e'+state.revision,workoutId:state.workoutId,expectedRevision:state.revision,
                type:'complete',at:state.lastEventAt+100,rowId:row.id,actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}});
            assert.equal(r.status,'session_ready',JSON.stringify(r));state=r.state;
        }
        state=reduceWorkout(state,{id:'finish',workoutId:state.workoutId,expectedRevision:state.revision,type:'finish',at:state.lastEventAt+100}).state;
        assert.deepEqual(restoreWorkout(state).state,state);
        const source=workoutReceipts(state).receipts[0],q=request(source,next),before=structuredClone(q);
        const held=reviewProgression(q);
        assert.equal(held.reason,'PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD',JSON.stringify(held));
        assert.deepEqual(held.targets.map(t=>[t.position,t.load,t.reps,t.rir]),loads.slice(0,2).map((load,i)=>[i+1,load,10,2]));
        assert.equal(held.referenceId,source.receiptId);assert.equal(held.mayAutoApply,false);
        for(const mutate of [
            h=>{h.clockInterruptedExposure=true;},
            h=>{h.sets[3].rir=null;},
            h=>{h.sets[3].pain=true;},
            h=>{h.sets[3].recordIneligible=true;},
            h=>{h.sets[3].reps=7;},
            h=>{h.sets[3].load=80;h.sets[3].rir=0;}
        ]){
            const bad=structuredClone(q);mutate(bad.history[0]);
            assert.equal(reviewProgression(bad).status,'progression_unresolved',JSON.stringify(bad));
        }
        for(const changed of [{...next,sets:5},{...next,sets:1},{...next,phase:'strength_accumulation'},
            {...next,method:method==='dynamic'?'double':'dynamic'}]){
            assert.equal(reviewProgression(request(source,changed)).status,'progression_unresolved');
        }
        const stock=structuredClone(q);stock.inventory.loads=stock.inventory.loads.filter(x=>x!==40);
        assert.equal(reviewProgression(stock).status,'progression_unresolved');
        const returned=issueWorkout({workoutId:'reduced-dose-'+method,planRevision:'p',issuedAt:3000,
            exercises:[{identity,unit:'lb',progressionContext:next,
                targets:held.targets.map(t=>({...t,kind:'working',owner:'prescription',restSeconds:90}))}]});
        assert.equal(returned.status,'session_ready',JSON.stringify(returned));
        assert.deepEqual(restoreWorkout(returned.state).state,returned.state);
        assert.deepEqual(q,before);
        console.log('M3E_FULL_EXPOSURE_REDUCED_DOSE_HOLD',JSON.stringify({method,actualSourceSets:4,issuedNextSets:2,
            retainedLoads:loads.slice(0,2),exactReference:true,unsafeRefused:true,changedBoundaryRefused:true,
            missingStockRefused:true,coldReplay:true,immutable:true}));
    }
});
