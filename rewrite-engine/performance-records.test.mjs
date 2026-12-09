import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewPerformanceReceipts,reviewFinishedPerformance,reviewPRNotifications} from './performance-records.mjs';
import {issueWorkout,reduceWorkout} from './session-runtime.mjs';
const identity={exerciseId:'bench',slotId:'upper:bench',gymId:'gym',equipmentInstanceId:'rack',attachmentId:'none'};
function receipt(n,rows,extra={}){
    return {identity:{...identity},unit:'lb',receiptId:'r'+n,workoutId:'w'+n,completedAt:n*1000,
        verified:true,completed:true,plannedWorkingSets:rows.length,
        progressionContext:{phase:'hypertrophy_accumulation',method:'double',reps:[6,10],rir:2,sets:rows.length},
        sets:rows.map(([load,reps,rir],i)=>({position:i+1,status:'performed',load,reps,rir:rir??2})),...extra};
}
const review=(...r)=>reviewPerformanceReceipts(r);
const plateau=r=>Object.values(r.plateaus).at(-1);
const a=[[225,8],[205,8],[205,8]];
test('additional prescribed sets earn a workload PR but start a new plateau window',()=>{
    const r=review(receipt(1,a),receipt(2,[...a,[205,8]]));
    assert.equal(plateau(r).status,'insufficient_comparable_history');
    assert.ok(r.events.some(e=>e.metric==='totalLoadVolume'&&e.value===672000));
    assert.ok(r.events.some(e=>e.metric==='totalReps'));
    assert.ok(!r.events.some(e=>e.metric==='heaviestLoad'));
});
test('heaviest actual weight and e1RM are independent records, ties do not notify',()=>{
    const r=review(receipt(1,[[225,8]]),receipt(2,[[245,2]]),receipt(3,[[235,9]]),receipt(4,[[235,9]]));
    assert.ok(r.events.some(e=>e.workoutId==='w2'&&e.metric==='heaviestLoad'));
    assert.ok(!r.events.some(e=>e.workoutId==='w2'&&e.metric==='estimated1RM'));
    assert.ok(r.events.some(e=>e.workoutId==='w3'&&e.metric==='estimated1RM'));
    assert.ok(!r.events.some(e=>e.workoutId==='w4'));
});
test('same load more reps and same work at lower effort both prevent a plateau',()=>{
    const rep=review(receipt(1,a),receipt(2,[[225,9],[205,8],[205,8]]));
    assert.ok(plateau(rep).gains.includes('repsAtLoad:22500'));
    const effort=review(receipt(1,a),receipt(2,[[225,8,3],[205,8],[205,8]]));
    assert.ok(plateau(effort).gains.includes('matchedEffort'));
    assert.equal(plateau(effort).status,'progressing');
});
test('four comparable flat exposures are only a plateau candidate; regression is separate',()=>{
    assert.equal(plateau(review(receipt(1,a),receipt(2,a),receipt(3,a))).status,'insufficient_comparable_history');
    assert.equal(plateau(review(...[1,2,3,4].map(n=>receipt(n,a)))).status,'plateau_candidate');
    assert.equal(plateau(review(receipt(1,a),receipt(2,[[225,7],[205,7],[205,7]]))).status,'review_regression');
});
test('shortened and recovery work reset the plateau window and PRs survive slot changes',()=>{
    const r=review(receipt(1,a),receipt(2,a),receipt(3,a,{shortened:true}),receipt(4,a));
    assert.equal(plateau(r).status,'insufficient_comparable_history');
    const p=review(receipt(1,a),receipt(2,[[245,8]],{identity:{...identity,slotId:'new'}}));
    assert.ok(p.events.some(e=>e.metric==='heaviestLoad'));
    const other=review(receipt(1,a),receipt(2,[[245,8]],{identity:{...identity,equipmentInstanceId:'different'}}));
    assert.equal(other.events.length,0);
    const rec=receipt(3,a);rec.progressionContext.phase='recovery';
    assert.equal(plateau(review(receipt(1,a),receipt(2,a),rec,receipt(4,a))).status,'insufficient_comparable_history');
});
test('duplicate receipts, malformed actuals and invalid snapshots refuse; skipped sets cannot manufacture records',()=>{
    const one=receipt(1,a);
    assert.equal(review(one,one).status,'performance_unresolved');
    const malformed=receipt(2,a);malformed.sets[0].reps=-1;
    assert.equal(review(one,malformed).status,'performance_unresolved');
    const skipped=receipt(2,a);skipped.sets[0]={position:1,status:'skipped',load:999,reps:99};
    assert.equal(review(one,skipped).events.length,0);
    assert.equal(reviewFinishedPerformance([{}]).status,'performance_unresolved');
});
test('multiple exercise slots aggregate session work; replaying the same history is idempotent',()=>{
    const first=receipt(1,a),second=receipt(2,a),third=receipt(2,[[205,8]],{receiptId:'other',
        identity:{...identity,slotId:'second:bench'}});
    const r=review(first,second,third);
    assert.ok(r.events.some(e=>e.metric==='totalLoadVolume'&&e.workoutId==='w2'));
    assert.deepEqual(review(third,first,second),r);
});

test('replayed completed workout actuals, not warmups, edited targets or snapshot summaries, award records',()=>{
    const make=(n,work)=>{
        const context={phase:'hypertrophy_accumulation',method:'double',sets:work.length,reps:[6,10],rir:2};
        let result=issueWorkout({workoutId:'actual:'+n,planRevision:'p',issuedAt:n*100000,
            exercises:[{identity,unit:'lb',progressionContext:context,targets:[
                {kind:'warmup',load:100,reps:5,rir:4,unit:'lb',restSeconds:30,owner:'prescription'},
                ...work.map(()=>({kind:'working',load:225,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'}))]}]});
        assert.equal(result.status,'session_ready',JSON.stringify(result));let state=result.state;
        const apply=(type,extra={})=>{
            result=reduceWorkout(state,{id:'e'+(state.revision+1),workoutId:state.workoutId,type,
                expectedRevision:state.revision,at:state.lastEventAt+1000,...extra});
            assert.equal(result.status,'session_ready',JSON.stringify(result));state=result.state;
        };
        for(const [i,row] of state.rows.entries()){
            const [load,reps]=i===0?[500,5]:work[i-1];
            apply('complete',{rowId:row.id,actual:{load,reps,rir:i===0?4:2,unit:'lb'}});
        }
        apply('finish');return state;
    };
    const before=make(1,a),after=make(2,[...a,[205,8]]);
    const review=reviewFinishedPerformance([before,after]);
    assert.equal(review.status,'performance_review');
    assert.equal(plateau(review).status,'insufficient_comparable_history');
    const records=Object.values(review.records)[0];
    assert.equal(records.heaviestLoad.value,22500);
    assert.equal(records.totalLoadVolume.value,672000);
    assert.ok(review.events.some(e=>e.metric==='totalLoadVolume'));
    const corrupt=structuredClone(after);corrupt.rows[1].actual.load=900;
    assert.deepEqual(reviewFinishedPerformance([before,corrupt]),review);
});

test('distinct receipt IDs cannot duplicate one workout slot or conflict on finish time',()=>{
    const one=receipt(1,a),duplicate={...one,receiptId:'alias'};
    assert.equal(review(one,duplicate).reason,'DUPLICATE_WORKOUT_SLOT');
    const other=receipt(2,a,{workoutId:one.workoutId,identity:{...identity,slotId:'another'}});
    assert.equal(review(one,other).reason,'AMBIGUOUS_WORKOUT_TIME');
});
test('PRs include valid manual performances but not explicitly incomparable actuals',()=>{
    const one=receipt(1,a),edited=receipt(2,[[245,8]],{});
    edited.sets[0].nonComparable=true;
    assert.ok(review(one,edited).events.some(x=>x.metric==='heaviestLoad'));
    edited.sets[0].recordIneligible=true;
    assert.equal(review(one,edited).events.length,0);
    assert.equal(plateau(review(one,edited)).status,'insufficient_comparable_history');
});
test('mixed same-dose performance reports both directions without calling increased workload a plateau',()=>{
    const r=review(receipt(1,a),receipt(2,[[215,10],[205,9],[205,8]]));
    assert.equal(plateau(r).status,'progressing');
    assert.ok(plateau(r).gains.includes('totalLoadVolume'));
    assert.ok(plateau(r).declines.includes('heaviestLoad'));
});
test('invalid progression context never certifies a plateau',()=>{
    const r=review(...[1,2,3,4].map(n=>receipt(n,a,{progressionContext:{phase:'hypertrophy_accumulation',method:'double',reps:[6,10],rir:2,sets:9}})));
    assert.equal(plateau(r).status,'insufficient_comparable_history');
});

test('set dose, rest and extension changes restart plateau evidence but preserve real PRs',()=>{
    const rest=seconds=>({working:a.map(()=>[seconds,seconds]),group:null});
    const r1=receipt(1,a,{observedRest:rest(90)}),r2=receipt(2,a,{observedRest:rest(90)});
    const r3=receipt(3,[[225,9],[205,8],[205,8]],{observedRest:rest(120)});
    assert.equal(plateau(review(r1,r2,r3)).status,'insufficient_comparable_history');
    assert.ok(review(r1,r2,r3).events.some(e=>e.metric==='repsAtLoad:22500'));
    const changed=receipt(4,a,{observedRest:rest(120),observedTechnique:{protocol:{type:'myo_reps'},stages:[[1,'performed']]}});
    assert.equal(plateau(review(r1,r2,r3,changed)).status,'insufficient_comparable_history');
    const flat=[5,6,7].map(n=>receipt(n,a,{observedRest:rest(120),observedTechnique:changed.observedTechnique}));
    assert.equal(plateau(review(r1,r2,r3,changed,...flat)).status,'plateau_candidate');
    assert.equal(plateau(review(r1,r2,r3,changed,...flat,receipt(8,a,{observedRest:rest(120),
        observedTechnique:changed.observedTechnique,observedTechniqueAdverse:true}))).status,'insufficient_comparable_history');
});

test('returning to a previously used machine starts fresh plateau evidence without resetting PR history',()=>{
    const switched=receipt(3,a,{identity:{...identity,equipmentInstanceId:'other-rack'}});
    const returned=receipt(4,[[230,8],[205,8],[205,8]]);
    const result=review(receipt(1,a),receipt(2,a),switched,returned);
    assert.equal(plateau(result).status,'insufficient_comparable_history');
    assert.equal(plateau(result).exposures,1);
    assert.equal(plateau(result).receiptId,returned.receiptId);
    assert.ok(result.events.some(e=>e.workoutId===returned.workoutId&&e.metric==='heaviestLoad'));
    const later=receipt(5,a,{completedAt:returned.completedAt+43*86400000});
    assert.equal(plateau(review(returned,later)).exposures,1);
    const next=receipt(6,a,{completedAt:later.completedAt+7*86400000});
    assert.equal(plateau(review(returned,later,next)).exposures,2);
});
test('identical slot IDs on different days and plans cannot merge plateau streams',()=>{
    const history=[receipt(1,a,{planId:'p',dayId:'upper-a'}),
        receipt(2,a,{planId:'p',dayId:'upper-b'}),
        receipt(3,a,{planId:'q',dayId:'upper-a'}),
        receipt(4,a,{planId:'q',dayId:'upper-b'})];
    const result=review(...history);
    assert.equal(Object.keys(result.plateaus).length,4);
    assert.ok(Object.values(result.plateaus).every(x=>x.status==='insufficient_comparable_history'&&x.exposures===1));
    assert.equal(Object.keys(result.records).length,1);
});

test('PR notification grouping preserves independent metrics and suppresses incomplete scope coverage',()=>{
    const prior=receipt(1,a),latest=receipt(2,[[235,9],[205,9],[205,8]]);
    const result=review(prior,latest);
    const input={events:result.events,workoutId:latest.workoutId};
    const clean=reviewPRNotifications(input);
    assert.equal(clean.notifications.length,1);
    assert.equal(clean.notifications[0].metrics.length,result.events.length);
    assert.ok(clean.notifications[0].metrics.length>1);
    assert.deepEqual(reviewPRNotifications(input),clean);
    const partial=reviewPRNotifications({...input,unmatchedReceipts:[prior]});
    assert.equal(partial.notifications.length,0);
    assert.deepEqual(partial.withheldEventIds,result.events.map(e=>e.id));
    const different=receipt(3,a,{identity:{...identity,attachmentId:'another'}});
    assert.deepEqual(reviewPRNotifications({...input,unmatchedReceipts:[different]}).notifications,clean.notifications);
    const unknown=reviewPRNotifications({...input,unmatchedReceipts:[{}]});
    assert.equal(unknown.notifications.length,0);
    assert.equal(unknown.coverage,'unknown_legacy_scope');
    assert.equal(reviewPRNotifications({...input,workoutId:'unrelated'}).notifications.length,0);
});

test('directional evidence separates single decline, repeated regression, mixed performance and flat history',()=>{
    const decline1=[[225,7],[205,7],[205,7]],decline2=[[225,6],[205,6],[205,6]];
    assert.equal(plateau(review(receipt(1,a),receipt(2,decline1))).trend,'single_regression');
    const repeated=plateau(review(receipt(1,a),receipt(2,decline1),receipt(3,decline2)));
    assert.equal(repeated.trend,'repeated_regression');
    assert.deepEqual(repeated.directions,['declined','declined']);
    assert.equal(repeated.mayAutoApply,false);
    const mixed=plateau(review(receipt(1,a),receipt(2,[[215,10],[205,9],[205,8]])));
    assert.equal(mixed.trend,'mixed_performance');
    assert.equal(plateau(review(...[1,2,3,4].map(n=>receipt(n,a)))).trend,'stable_plateau');
});

test('flat aggregate metrics with real later-set gains are mixed performance, not a plateau',()=>{
    const before=[[205,10],[205,8],[205,6],[205,6]];
    const after=[[205,10],[205,7],[205,7],[205,6]];
    const r=review(receipt(1,before),receipt(2,before),receipt(3,before),receipt(4,after));
    assert.equal(plateau(r).status,'progressing');
    assert.equal(plateau(r).trend,'mixed_performance');
    assert.ok(plateau(r).gains.includes('matchedSetPerformance'));
    assert.ok(plateau(r).declines.includes('matchedSetPerformance'));
    assert.equal(r.events.length,0);
    const permuted=[before[0],before[2],before[1],before[3]];
    assert.equal(plateau(review(receipt(1,before),receipt(2,before),receipt(3,before),receipt(4,permuted))).status,'plateau_candidate');
});


test('verified recency tracks latest eligible completed exposure rather than PR date or e1RM',()=>{
    const first=receipt(1,[[225,8]]),later=receipt(2,[[50,15]]),other=receipt(3,[[0,15]],{identity:{...identity,equipmentInstanceId:'bodyweight'}});
    const skipped=receipt(4,[[225,8]]);skipped.sets[0]={position:1,status:'skipped'};
    const adverse=receipt(5,[[225,8]]);adverse.sets[0].pain=true;
    const r=reviewPerformanceReceipts([adverse,other,skipped,later,first],{includeStrengthEvidence:true,includeRecency:true});
    const id=JSON.stringify(['bench','gym','rack','none','lb']),otherId=JSON.stringify(['bench','gym','bodyweight','none','lb']);
    assert.equal(r.status,'performance_review');assert.equal(r.records[id].heaviestLoad.completedAt,1000);
    assert.equal(r.latestVerifiedByScope[id],2000);assert.equal(r.latestVerifiedByScope[otherId],3000);
    assert.equal(r.strengthEvidence.filter(e=>e.scope===id).at(-1).completedAt,1000);
    assert.equal(reviewPerformanceReceipts([first]).latestVerifiedByScope,undefined);
});


test('supplemental actuals count toward records without changing prescribed set count or comparison eligibility',()=>{
    const one=receipt(1,a),extra={rowId:'extra',baseRowId:'base',position:4,status:'performed',completedAt:1900,
        target:{kind:'working',owner:'manual',load:205,reps:8,rir:2,unit:'lb',restSeconds:90},actual:{load:205,reps:8,rir:2,unit:'lb'}};
    const two=receipt(2,a,{supplementalSets:[extra]});
    const before=structuredClone(two),r=review(one,two);
    assert.equal(r.status,'performance_review');assert.equal(plateau(r).status,'insufficient_comparable_history');
    assert.ok(r.events.some(e=>e.metric==='workingSets'&&e.value===4));
    assert.ok(r.events.some(e=>e.metric==='totalLoadVolume'&&e.value===672000));
    assert.deepEqual(two,before);assert.equal(two.plannedWorkingSets,3);
    const forged=structuredClone(two);forged.supplementalSets[0].actual.unit='kg';
    assert.equal(review(one,forged).status,'performance_unresolved');
    const skipped=structuredClone(two);skipped.supplementalSets[0].status='skipped';skipped.supplementalSets[0].actual=null;
    assert.equal(review(one,skipped).events.length,0);
    const duplicated=structuredClone(two);duplicated.supplementalSets.push(extra);
    assert.equal(review(one,duplicated).status,'performance_unresolved');
});
