import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewStrengthEvidence,constrainStrengthIncrease} from './strength-evidence.mjs';
import {resolveLoadInventory} from './load-inventory.mjs';
import {compileTopBackoff} from './strength-scheme.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory=resolveLoadInventory({kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5});
const day=86400000,asOf=50*day;
const context={phase:'strength_accumulation',method:'double',sets:3,reps:[5,8],rir:2};
const receipt=(i,reps,rir,extra={})=>({identity,unit:'lb',receiptId:'r'+i,workoutId:'w'+i,
    verified:true,completed:true,completedAt:(45+i)*day,plannedWorkingSets:3,progressionContext:context,
    sets:[1,2,3].map(position=>({position,status:'performed',load:225,reps,rir})),...extra});
const history=[receipt(1,6,2),receipt(2,6,2),receipt(3,8,4)];
const evidence=(h=history,extra={})=>reviewStrengthEvidence({identity,unit:'lb',history:h,asOf,progressionContext:context,...extra});
const proposal=(load,reps=5,rir=2)=>({status:'progression_review',reason:'TEST_PROPOSAL',referenceId:'r3',
    targets:[1,2,3].map(position=>({position,load,reps,rir,unit:'lb'}))});
test('three comparable exposures constrain a single unusually favorable report without inventing higher capacity',()=>{
    const e=evidence();
    assert.equal(e.status,'evidence_ready');assert.equal(e.medianEstimated1RM,285);
    assert.equal(e.latestEstimated1RM,315);assert.deepEqual(e.receiptIds,['r3','r2','r1']);
    const p=proposal(245),before=structuredClone(p),r=constrainStrengthIncrease(p,e,inventory);
    assert.equal(r.reason,'STRENGTH_TREND_LIMITED_INCREASE');
    assert.deepEqual(r.targets.map(t=>t.load),[235,235,235]);
    assert.deepEqual(p,before);assert.equal(r.evidence.strengthTrend.limited,true);
    const reduce=constrainStrengthIncrease(proposal(210),e,inventory);
    assert.deepEqual(reduce.targets.map(t=>t.load),[210,210,210]);
    assert.equal(reduce.reason,'TEST_PROPOSAL');
    assert.equal(constrainStrengthIncrease(proposal(225),e,inventory).targets[0].load,225);
});
test('recent difficulty is not overwritten by older better performance; limited or ambiguous evidence is explicit',()=>{
    const h=[receipt(1,8,4),receipt(2,8,4),receipt(3,5,0)];
    const e=evidence(h);
    assert.equal(e.medianEstimated1RM,315);assert.equal(e.latestEstimated1RM,262.5);
    assert.equal(constrainStrengthIncrease(proposal(210),e,inventory).targets[0].load,210);
    const partial=structuredClone(history);partial[1].sets[0].status='skipped';
    assert.equal(evidence(partial).sampleCount,1);
    const stale=structuredClone(history);stale[0].completedAt=day;
    assert.equal(evidence(stale).sampleCount,2);
    const recovery=structuredClone(history);recovery[1].progressionContext={...recovery[1].progressionContext,phase:'recovery'};
    assert.equal(evidence(recovery).sampleCount,1);
    const other={...history[1],identity:{...identity,slotId:'light:bench'}};
    assert.equal(evidence([history[0],other,history[2]]).sampleCount,2);
    assert.equal(evidence([...history,history[2]]).status,'evidence_unresolved');
    assert.equal(evidence([...history,{...receipt(4,8,2),completedAt:asOf+1}]).status,'evidence_unresolved');
});
test('top/backoff trends preserve distinct set roles, exact stock, and no upward adjustment of other rows',()=>{
    const scheme=compileTopBackoff({phase:'strength_accumulation',role:'primary_strength',sets:3,rir:2,experience:'advanced'});
    const h=[1,2,3].map(i=>({...receipt(i,5,2),progressionContext:undefined,strengthScheme:scheme,
        sets:scheme.rows.map((row,j)=>({position:j+1,status:'performed',strengthSetKind:row.kind,
            load:j===0?225:200,reps:i===3?8:j===0?5:6,rir:i===3?4:row.rir}))}));
    const e=evidence(h,{scheme});
    assert.equal(e.status,'evidence_ready');assert.equal(e.medianEstimated1RM,277.5);
    const p={...proposal(245),targets:scheme.rows.map((row,i)=>({position:i+1,load:i===0?245:220,
        reps:row.reps[0],rir:row.rir,unit:'lb',repRange:row.reps,strengthSetKind:row.kind}))};
    const r=constrainStrengthIncrease(p,e,inventory,scheme);
    assert.equal(r.reason,'STRENGTH_TREND_LIMITED_INCREASE');
    assert.deepEqual(r.targets.map(t=>t.load),[240,215,215]);
    assert.deepEqual(r.targets.map(t=>t.strengthSetKind),['top','backoff','backoff']);
    assert.ok(r.targets.every((t,i)=>t.load<=p.targets[i].load));
});

import {constrainClockStrengthProgression} from './clock-training-evidence.mjs';
test('interrupted strength receipts stop corroboration and preserve deliberate reductions',()=>{
    const interrupted=history.map(r=>r.receiptId==='r2'?{...r,clockInterruptedExposure:true}:r);
    assert.equal(evidence(interrupted).sampleCount,1);
    assert.equal(evidence([...history.slice(0,2),{...history[2],clockInterruptedExposure:true}]).sampleCount,0);
    const latest={...history[2],clockInterruptedExposure:true};
    const candidate=proposal(245),hold=constrainClockStrengthProgression(candidate,[latest],inventory);
    assert.equal(hold.reason,'HOLD_AFTER_CLOCK_INTERRUPTED_STRENGTH');
    assert.deepEqual(hold.targets.map(t=>t.load),[225,225,225]);
    assert.equal(hold.evidence.clockStrengthGuard.receiptId,'r3');
    const reduction=proposal(210);
    assert.deepEqual(constrainClockStrengthProgression(reduction,[latest],inventory).targets,reduction.targets);
    assert.deepEqual(constrainClockStrengthProgression(candidate,history,inventory),candidate);
});

test('time-limited complete strength exposure breaks corroboration without discarding history',()=>{
    const shortened=history.map(r=>r.receiptId==='r2'?{...r,timeLimitedSession:true}:r);
    const snapshot=structuredClone(shortened);
    assert.equal(evidence(shortened).sampleCount,1);
    assert.deepEqual(evidence(shortened).receiptIds,['r3']);
    assert.equal(evidence([...history.slice(0,2),{...history[2],timeLimitedSession:true}]).sampleCount,0);
    assert.deepEqual(shortened,snapshot);
    console.log('M3E_SHORT_STRENGTH_TREND_EXCLUSION',JSON.stringify({completeWork:true,latestExcluded:true,noOlderBypass:true,immutable:true}));
});
