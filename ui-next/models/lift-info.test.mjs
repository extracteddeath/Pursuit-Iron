import test from 'node:test';
import assert from 'node:assert/strict';
import {liftInfoModel,liftStrengthLevel,warmupStock} from './lift-info.mjs';

const id={exerciseId:'barbell_bench',gymId:'g',equipmentInstanceId:'e',attachmentId:'none'};
const scope=JSON.stringify(['barbell_bench','g','e','none','lb']);
const row=(load,reps,extra={})=>({kind:'working',status:'performed',identity:id,actual:{load,reps,unit:'lb',rir:2},...extra});
const workouts=[
    {workoutId:'w2',finishedAt:2000,rows:[row(185,8),row(185,7),row(135,12,{kind:'warmup'})]},
    {workoutId:'w1',finishedAt:1000,rows:[row(175,8),row(175,8),row(175,6),{...row(500,1),status:'skipped'}]},
    {workoutId:'w0',finishedAt:500,rows:[{...row(95,10),identity:{...id,gymId:'other'}}]}];
const rec=(v,at=2000)=>({value:v,workoutId:'w',completedAt:at});
const records={heaviestLoad:rec(18500),estimated1RM:rec(23433),highestSetVolume:rec(148000),totalLoadVolume:rec(277500),
    'loadAtReps:8':rec(18500),'loadAtReps:6':rec(17500,1000),'loadAtReps:7':rec(18500),'loadAtReps:16':rec(9500),'loadAtReps:20':rec(8500)};

test('counts and sums use logged working sets of this exact scope only',()=>{
    const m=liftInfoModel({workouts,scope,records,strengthPoints:[{workoutId:'w1',completedAt:1000,estimated1RM:22167},{workoutId:'w2',completedAt:2000,estimated1RM:23433}]});
    assert.equal(m.sessionCount,2);
    assert.deepEqual(m.stats,{sets:5,tonnage:185*15+175*22,avgReps:7.4});
    assert.deepEqual(m.series.volume.map(p=>p.v),[175*22,185*15]);
    assert.deepEqual(m.series.ranges.map(r=>r.v),[0,5,0,0]);
    assert.deepEqual(m.trend,{delta:12.7,pct:5.7});
    assert.equal(m.history[0].workoutId,'w2');assert.equal(m.history[0].e1rm,234.33);
});
test('records come from the engine, including heaviest load per rep count',()=>{
    const m=liftInfoModel({workouts,scope,records});
    assert.equal(m.tiles.heaviest.v,185);assert.equal(m.tiles.bestE1rm.v,234.33);assert.equal(m.tiles.bestSession.v,2775);
    assert.deepEqual(m.repMax.map(r=>[r.label,r.load]),[['6RM',175],['7RM',185],['8RM',185],['15RM+',95]]);
});
test('strength level reads the engine standards for this scope, never a percentile',()=>{
    const standards={status:'strength_standards_ready',choices:{'bb-bench':[{scope,unit:'lb',levelIndex:3,within:0.5,level:'Intermediate',
        sourceLoad:234.33,benchmarkLoad:234.33,nextMilestone:{load:270,level:'Advanced'},crossExerciseEstimate:false,referenceId:'bb-bench'}]}};
    const L=liftStrengthLevel(standards,scope,{value:180,unit:'lb'});
    assert.deepEqual([L.ready,L.score,L.level,L.ratio,L.next.toGo],[true,70,'Intermediate',1.3,36]);
    assert.equal(liftStrengthLevel(standards,'["x"]',null).reason,'NO_STANDARD_FOR_LIFT');
    assert.equal(liftStrengthLevel({status:'strength_standards_unresolved',reason:'STRENGTH_PROFILE_DETAILS_REQUIRED'},scope).reason,'STRENGTH_PROFILE_DETAILS_REQUIRED');
});
test('warm-up stock is the logger stock; the empty bar only for a barbell',()=>{
    assert.deepEqual(warmupStock({loads:[45,50,55],unit:'lb',bar:true,barWeight:45}),{inventory:{kind:'exact',unit:'lb',loads:[45,50,55]},emptyBar:45});
    assert.equal(warmupStock({loads:[10,15],unit:'lb',bar:false}).emptyBar,null);
    assert.equal(warmupStock({loads:[],unit:'lb'}),null);
});
