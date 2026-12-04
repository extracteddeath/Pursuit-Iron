import test from 'node:test';
import assert from 'node:assert/strict';
import {projectStrengthStandards} from './strength-standards.mjs';
const scope=(id,g='g',unit='lb')=>JSON.stringify([id,g,'stock','none',unit]);
const bench=scope('barbell_bench'),squat=scope('back_squat'),db=scope('db-bench'),other=scope('barbell_bench','other');
const row=(value,id)=>({estimated1RM:{value,workoutId:id,completedAt:100}});
const data={status:'performance_review',records:{[bench]:row(20000,'bench'),[other]:row(30000,'other'),[squat]:row(30000,'squat'),
    [db]:row(15000,'db'),[scope('pullup')]:row(5000,'pullup')},historyCoverage:{scope:'replay_history_only',unmatchedReceipts:2}};
const base={bodyWeight:{value:200,unit:'lb'},reference:'male',age:30,selections:{'bb-bench':bench,'back-squat':squat}};
test('legacy threshold ladder, separate machine scopes and optional strength standards without deadlift',()=>{
    const r=projectStrengthStandards(data,base);assert.equal(r.status,'strength_standards_ready');
    assert.equal(r.choices['bb-bench'].length,2);assert.equal(r.selected[0].level,'Intermediate');
    assert.equal(r.selected[0].nextMilestone.load,300);assert.equal(r.selected[1].level,'Intermediate');
    assert.equal(r.overall,60);assert.deepEqual(r.missingPatterns,['pull','hinge']);
    assert.equal(r.normativePercentile,false);assert.equal(r.estimatedSnapshot,true);assert.equal(r.mayAutoApply,false);
    assert.equal(r.historyCoverage.unmatchedReceipts,2);
    assert.equal(r.unavailable[0].reason,'HISTORICAL_BODYWEIGHT_AND_LOAD_CONVENTION_REQUIRED');
    const empty=projectStrengthStandards(data,{...base,selections:{}});assert.equal(empty.overall,null);
    const female=projectStrengthStandards(data,{...base,reference:'female'});assert.ok(female.overall>r.overall);
    const kg=projectStrengthStandards(data,{...base,displayUnit:'kg',bodyWeight:{value:90.718474,unit:'kg'}});
    assert.equal(kg.overall,r.overall);assert.equal(kg.selected[0].sourceLoad,90.72);
});
test('equivalent estimates are explicit and never displace a real reference movement in its pattern',()=>{
    const selections={...base.selections,'db-bench':db};
    assert.equal(projectStrengthStandards(data,{...base,selections}).reason,'EXPLICIT_EQUIVALENCE_LOAD_CONVENTION_REQUIRED');
    const r=projectStrengthStandards(data,{...base,selections,equivalentScopes:[db]});
    assert.equal(r.status,'strength_standards_ready');assert.equal(r.patterns.find(p=>p.pattern==='push').scope,bench);
    const d=r.selected.find(x=>x.scope===db);assert.equal(d.crossExerciseEstimate,true);assert.equal(d.benchmarkLoad,345);
    assert.equal(d.nextMilestone.load,174);assert.equal(d.nextMilestone.level,'Elite');
    assert.equal(projectStrengthStandards(data,{...base,age:121}).status,'strength_standards_unresolved');
    assert.equal(projectStrengthStandards(data,{...base,reference:undefined}).status,'strength_standards_unresolved');
});


test('maturity weights derive from distinct replayed sessions and reject inconsistent evidence',()=>{
    const performance=structuredClone(data);
    performance.strengthEvidence=[
        ...Array.from({length:5},(_,i)=>({scope:bench,workoutId:i===4?'bench':'b'+i,completedAt:i===4?100:20+i,estimated1RM:i===4?20000:18000+i*100})),
        {scope:squat,workoutId:'squat',completedAt:100,estimated1RM:30000},
        {scope:db,workoutId:'db',completedAt:100,estimated1RM:15000}
    ];
    const options={...base,selections:{...base.selections,'db-bench':db},equivalentScopes:[db]};
    const r=projectStrengthStandards(performance,options);
    assert.equal(r.status,'strength_standards_ready');assert.equal(r.weighting,'replayed_maturity_70_pattern_30_lift');
    assert.equal(r.overall,60);assert.equal(r.selected.find(x=>x.scope===bench).sessionCount,5);
    assert.equal(r.selected.find(x=>x.scope===db).maturityWeight,0);
    assert.equal(r.patterns.find(x=>x.pattern==='push').sessionCount,6);
    const broken=structuredClone(performance);broken.strengthEvidence[4].estimated1RM=19999;
    assert.equal(projectStrengthStandards(broken,options).reason,'STRENGTH_MATURITY_RECORD_MISMATCH');
    broken.strengthEvidence.push(broken.strengthEvidence[0]);
    assert.equal(projectStrengthStandards(broken,options).reason,'INVALID_STRENGTH_MATURITY_EVIDENCE');
});
test('actual finished workouts supply exact scope maturity evidence through replay and history coverage',async()=>{
    const {issueWorkout,reduceWorkout}=await import('./session-runtime.mjs');
    const {reviewScheduledPerformance}=await import('./scheduled-workout.mjs');
    const workouts=[];
    for(let i=0;i<5;i++){
        const identity={slotId:'bench',exerciseId:'barbell_bench',gymId:'g',equipmentInstanceId:'stock',attachmentId:'none'};
        const issued=issueWorkout({workoutId:'real-'+i,planRevision:'1',issuedAt:1000+i*10000,exercises:[{
            identity,unit:'lb',targets:[{kind:'working',load:180+i*5,reps:1,rir:2,unit:'lb',owner:'prescription',restSeconds:90}]}]});
        assert.equal(issued.status,'session_ready');
        let state=issued.state;
        for(const [j,type] of ['complete','finish'].entries()){
            const event={id:'event-'+j,type,workoutId:state.workoutId,expectedRevision:state.revision,at:state.lastEventAt+1000,
                ...(type==='complete'?{rowId:state.rows[0].id,actual:{load:180+i*5,reps:1,rir:2,unit:'lb'}}:{})};
            const r=reduceWorkout(state,event);assert.equal(r.status,'session_ready',JSON.stringify(r));state=r.state;
        }
        workouts.push(state);
    }
    const workspace={revision:0,plans:[],history:[],finishedWorkouts:workouts,coachingReceipts:[]};
    const performance=reviewScheduledPerformance(workspace,{includeStrengthEvidence:true});
    assert.equal(performance.status,'performance_review',JSON.stringify(performance));
    assert.equal(performance.strengthEvidence.length,5);assert.equal(performance.records[bench].estimated1RM.value,20000);
    const view=projectStrengthStandards(performance,{...base,selections:{'bb-bench':bench}});
    assert.equal(view.status,'strength_standards_ready');assert.equal(view.selected[0].sessionCount,5);
    assert.equal(view.overall,60);assert.equal(view.historyCoverage.replayedWorkouts,5);
    assert.equal(reviewScheduledPerformance(workspace).strengthEvidence,undefined);
    assert.equal(projectStrengthStandards(reviewScheduledPerformance({...workspace,finishedWorkouts:[...workouts,workouts[0]]},
        {includeStrengthEvidence:true}),base).status,'strength_standards_unresolved');
});


test('fixed-roster strength trend and bodyweight attribution separate training changes from mass changes',async()=>{
    const {projectStrengthStandardsTrend,projectStrengthScoreAttribution}=await import('./strength-standards.mjs');
    const p={status:'performance_review',records:{[bench]:row(20000,'bench')},strengthEvidence:[
        {scope:bench,workoutId:'past',completedAt:50,estimated1RM:18000},
        {scope:bench,workoutId:'bench',completedAt:100,estimated1RM:20000}]};
    const options={...base,bodyWeight:{value:180,unit:'lb'},selections:{'bb-bench':bench}};
    const trend=projectStrengthStandardsTrend(p,options);
    assert.equal(trend.status,'strength_standards_trend_ready');assert.deepEqual(trend.points.map(r=>r.overall),[60,64]);
    assert.equal(trend.points.at(-1).overall,projectStrengthStandards(p,options).overall);
    assert.equal(trend.fixedBodyweight,true);assert.equal(trend.fixedMaturityWeights,true);
    const a=projectStrengthScoreAttribution(p,options,{at:50,bodyWeight:{value:200,unit:'lb'}});
    assert.equal(a.status,'strength_score_attribution_ready');assert.deepEqual([a.scoreThen,a.scoreNow,a.total,a.fromBodyweight,a.fromTraining],[52,64,12,8,4]);
    assert.equal(a.causalClaim,false);assert.equal(a.total,a.fromTraining+a.fromBodyweight);
    assert.equal(projectStrengthScoreAttribution(p,options,{at:49,bodyWeight:{value:200,unit:'lb'}}).reason,'HISTORICAL_SELECTED_SCOPE_COVERAGE_REQUIRED');
    const all=structuredClone(p);all.records[squat]=row(30000,'squat');
    all.strengthEvidence.push({scope:squat,workoutId:'squat',completedAt:100,estimated1RM:30000});
    const selected={...options,selections:{...options.selections,'back-squat':squat}};
    const covered=projectStrengthStandardsTrend(all,selected);
    assert.deepEqual(covered.points.map(r=>r.at),[100]);
    assert.equal(covered.points[0].overall,projectStrengthStandards(all,selected).overall);
});
