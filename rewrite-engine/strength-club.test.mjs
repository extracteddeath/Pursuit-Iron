import test from 'node:test';
import assert from 'node:assert/strict';
import {issueWorkout,reduceWorkout} from './session-runtime.mjs';
import {reviewStrengthClub} from './strength-club.mjs';

function workout(n,exerciseId,load,reps=1,unit='lb',gymId='gym'){
    const identity={exerciseId,slotId:'lift',gymId,equipmentInstanceId:'rack',attachmentId:'none'};
    let result=issueWorkout({workoutId:'club:'+n,planRevision:'p',issuedAt:n*100000,
        exercises:[{identity,unit,progressionContext:{phase:'hypertrophy_accumulation',method:'double',sets:1,reps:[6,10],rir:2},
            targets:[{kind:'warmup',load:100,reps:5,rir:4,unit,restSeconds:30,owner:'prescription'},
                {kind:'working',load:225,reps:8,rir:2,unit,restSeconds:90,owner:'prescription'}]}]});
    assert.equal(result.status,'session_ready',JSON.stringify(result));let state=result.state;
    const apply=(type,extra={})=>{
        result=reduceWorkout(state,{id:'e'+(state.revision+1),workoutId:state.workoutId,type,
            expectedRevision:state.revision,at:state.lastEventAt+1000,...extra});
        assert.equal(result.status,'session_ready',JSON.stringify(result));state=result.state;
    };
    for(const row of state.rows)apply('complete',{rowId:row.id,
        actual:{load:row.kind==='warmup'?900:load,reps:row.kind==='warmup'?5:reps,rir:2,unit}});
    apply('finish');return state;
}
test('strength club: only exact lift IDs and performed working loads, not warmups or targets',()=>{
    const history=[workout(1,'back_squat',365),workout(2,'barbell_bench',275),
        workout(3,'conventional_deadlift',360),workout(4,'incline_smith',900),workout(5,'rdl',900)];
    const a=reviewStrengthClub(history);
    assert.equal(a.status,'strength_club_review');assert.equal(a.total,1000);
    assert.equal(a.actualAchievement,true);assert.equal(a.current,1000);assert.equal(a.next,1200);
    assert.equal(a.isCompetitionTotal,false);assert.deepEqual(a.reached,[600,800,1000]);
    assert.deepEqual(reviewStrengthClub([...history].reverse()),a);
    const tampered=structuredClone(history);tampered[0].rows[1].actual.load=999;
    assert.deepEqual(reviewStrengthClub(tampered),a);
    assert.equal(reviewStrengthClub([...history,history[0]]).status,'strength_club_unresolved');
});
test('strength club: estimates and partial totals never award actual achievement',()=>{
    const h=[workout(1,'back_squat',300,5),workout(2,'barbell_bench',250,5),workout(3,'conventional_deadlift',350,5)];
    const a=reviewStrengthClub(h),e=reviewStrengthClub(h,{mode:'estimated'});
    assert.equal(a.total,900);assert.equal(a.inThousand,false);
    assert.equal(e.total,1050);assert.equal(e.inThousand,true);assert.equal(e.actualAchievement,false);
    const p=reviewStrengthClub(h.slice(0,2));assert.equal(p.complete,false);assert.deepEqual(p.reached,[]);
    assert.equal(p.rows[2].source,null);assert.equal(reviewStrengthClub([]).hasAny,false);
    assert.equal(reviewStrengthClub(h,{unit:'stone'}).status,'strength_club_unresolved');
});
test('strength club: mixed-unit real performance retains source and no rounding across achievement boundary',()=>{
    const h=[workout(1,'back_squat',180,1,'kg'),workout(2,'barbell_bench',250),
        workout(3,'conventional_deadlift',350),workout(4,'barbell_bench',115,1,'kg','other')];
    const a=reviewStrengthClub(h),b=reviewStrengthClub(h,{unit:'kg'});
    assert.equal(a.rows[1].source.gymId,'other');assert.equal(a.rows[1].source.sourceUnit,'kg');
    assert.ok(Math.abs(a.totalLb-b.totalLb)<1e-9);
    assert.ok(Math.abs(a.total*0.45359237-b.total)<1e-9);
    assert.equal(a.actualAchievement,b.actualAchievement);
    const near=[workout(5,'back_squat',365),workout(6,'barbell_bench',275),workout(7,'conventional_deadlift',359.99)];
    assert.equal(reviewStrengthClub(near).actualAchievement,false);
});

test('strength UI preserves canonical thresholds and exact logged single scope across units',async()=>{
    const {strengthClubValues,exactStandardSingle}=await import('../ui-next/models/strength-values.mjs');
    const h=[workout(1,'back_squat',365),workout(2,'barbell_bench',275),workout(3,'conventional_deadlift',360)];
    const a=strengthClubValues(reviewStrengthClub(h)),b=strengthClubValues(reviewStrengthClub(h,{unit:'kg'}));
    assert.equal(a.totalLb,1000);assert.equal(b.totalLb,1000);assert.equal(b.thousandPct,100);
    assert.ok(Math.abs(b.total-453.59237)<1e-6);assert.deepEqual(a.reached,b.reached);
    assert.equal(b.next,1200);assert.ok(Math.abs(b.remaining-90.718474)<1e-6);
    const e=strengthClubValues(reviewStrengthClub(h,{unit:'kg',mode:'estimated'}),'estimated');
    assert.deepEqual(e.reached,[]);assert.ok(e.estimatedTiers.includes(1000));
    const partial=strengthClubValues(reviewStrengthClub([workout(4,'back_squat',1100)],{unit:'kg'}));
    assert.equal(partial.complete,false);assert.deepEqual(partial.reached,[]);assert.equal(partial.maxedOut,false);
    assert.equal(exactStandardSingle({scope:'A'},{bench:{scope:'B',actualSingle:{load:100}}}),null);
    assert.equal(exactStandardSingle({scope:'A'},{bench:{scope:'A',actualSingle:{load:100}}}),100);
    console.log('M3E_STRENGTH_CANONICAL_UNITS',JSON.stringify({lb:a.total,kg:b.total,progress:b.thousandPct,next:b.next,kgRemaining:b.remaining,partialRefused:true,exactScope:true}));
});

test('real replayed long history retains sparse exact logger sessions beyond the global first page',async()=>{
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {readCompleteScopedHistory,loggerScopedHistory}=await import('../ui-next/models/discovery-trends.mjs');
    // Replay real issued and completed events, not invented history summaries.
    const older=[1,2,3,4].map(n=>workout(n,'barbell_bench',100+n*5,5));
    const recent=Array.from({length:51},(_,i)=>workout(i+5,'back_squat',100,5));
    const mixed=workout(56,'barbell_bench',90,5,'kg');
    const w={revision:7,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[...older,...recent,mixed],activeWorkout:null};
    let writes=0;
    const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{writes++;return false;}});
    const scope=JSON.stringify(['barbell_bench','gym','rack','none','lb']);
    const first=await controller.readHistory({limit:50});
    assert.equal(first.status,'training_history_ready',JSON.stringify(first.reason));assert.equal(first.hasMore,true);
    assert.equal(loggerScopedHistory(first,scope).sessions.length,0);
    const scoped=await controller.readHistory({limit:4,filter:{exerciseId:'barbell_bench',equipmentScope:scope}});
    assert.equal(scoped.status,'training_history_ready',JSON.stringify(scoped.reason));
    assert.equal(scoped.workspaceRevision,7);assert.equal(scoped.hasMore,false);
    assert.deepEqual(scoped.workouts.map(x=>x.workoutId),['club:4','club:3','club:2','club:1']);
    const summary=loggerScopedHistory(scoped,scope);
    assert.equal(summary.sessions.length,4);
    assert.ok(summary.sessions.every(x=>x.rows.every(r=>r.actual.unit==='lb')));
    const complete=await readCompleteScopedHistory((offset,limit)=>controller.readHistory({offset,limit}));
    assert.equal(complete.status,'training_history_ready');assert.equal(complete.workouts.length,56);
    assert.equal(writes,0);
    console.log('M3E_REAL_SPARSE_LOGGER_HISTORY',JSON.stringify({workouts:56,global:50,exactSessions:4,metricExcluded:true,complete:56,writes}));
});

test('position-specific previous actuals retain sparse history beyond 120 unrelated visits',async()=>{
    const {previousWorkoutActuals}=await import('./browser-training-controller.mjs');
    const old=workout(1,'barbell_bench',105,7);
    const others=Array.from({length:125},(_,i)=>workout(i+2,'back_squat',100,5));
    const metric=workout(127,'barbell_bench',60,6,'kg');
    const separateGym=workout(128,'barbell_bench',135,8,'lb','other');
    const active=workout(129,'barbell_bench',110,5);
    const state={revision:8,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[old,...others,metric,separateGym],activeWorkout:null};
    const before=JSON.stringify(state);
    const row=active.rows.find(r=>r.kind==='working');
    const p=previousWorkoutActuals(state,active);
    assert.equal(p.status,'previous_actuals_ready');assert.equal(p.limited,false);
    assert.equal(p.byRowId[row.id]?.workoutId,old.workoutId);
    assert.equal(p.byRowId[row.id]?.actual.load,105);assert.equal(p.byRowId[row.id]?.actual.reps,7);
    assert.equal(p.examined,128);assert.equal(p.replayed,1);
    assert.equal(JSON.stringify(state),before);
    const broken=structuredClone(state);broken.finishedWorkouts[0].rows.find(r=>r.kind==='working').actual.load=999;
    assert.equal(previousWorkoutActuals(broken,active).status,'previous_actuals_unresolved');
    console.log('M3E_PREVIOUS_ACTUALS_LONG_HISTORY',JSON.stringify({history:128,examined:p.examined,replayed:p.replayed,load:105,reps:7,unit:'lb',tamperRefused:true,readOnly:true}));
});

test('batched logger history returns exact sparse visits and canonical records from one revision',async()=>{
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const older=[1,2,3,4].map(n=>workout(n,'barbell_bench',100+n*5,5));
    const newer=Array.from({length:125},(_,i)=>workout(i+5,'back_squat',100,5));
    const mixed=workout(130,'barbell_bench',90,5,'kg');
    const scope=JSON.stringify(['barbell_bench','gym','rack','none','lb']);
    const active=issueWorkout({workoutId:'logger-active',planRevision:'p',issuedAt:13100000,
        exercises:[{identity:{exerciseId:'barbell_bench',slotId:'lift',gymId:'gym',equipmentInstanceId:'rack',attachmentId:'none'},unit:'lb',
            progressionContext:{phase:'hypertrophy_accumulation',method:'double',sets:1,reps:[6,10],rir:2},
            targets:[{kind:'working',load:120,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'}]}]});
    assert.equal(active.status,'session_ready');
    const w={revision:9,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[...older,...newer,mixed],activeWorkout:active.state};
    let reads=0,writes=0;
    const controller=createBrowserTrainingController({read:async()=>{reads++;return structuredClone(w);},compareAndSwap:async()=>{writes++;return false;}});
    const request={workspaceRevision:9,workoutId:active.state.workoutId,workoutRevision:active.state.revision};
    const t=performance.now(),result=await controller.readLoggerHistory(request),ms=performance.now()-t;
    assert.equal(result.status,'logger_history_ready',JSON.stringify(result));assert.equal(reads,1);
    assert.equal(result.performanceReplays,1);assert.equal(result.replayedVisits,0);assert.equal(result.reusedVisits,4);assert.equal(result.examined,130);
    assert.deepEqual(Object.keys(result.byScope),[scope]);
    assert.deepEqual(result.byScope[scope].sessions.map(s=>s.workoutId),['club:4','club:3','club:2','club:1']);
    assert.equal(result.byScope[scope].best,140);
    result.byScope[scope].sessions[0].rows[0].actual.load=999;
    const ct=performance.now(),cached=await controller.readLoggerHistory(request),cachedMs=performance.now()-ct;
    assert.equal(cached.cacheHit,true);assert.equal(cached.performanceReplays,0);assert.equal(cached.replayedVisits,0);
    assert.equal(cached.byScope[scope].best,140);assert.notEqual(cached.byScope[scope].sessions[0].rows[0].actual.load,999);
    assert.equal(reads,2);
    assert.equal((await controller.readLoggerHistory({...request,workspaceRevision:8})).reason,'LOGGER_HISTORY_VIEW_STALE');
    w.history=[{id:'reference-only'}];
    const limited=await controller.readLoggerHistory(request);
    assert.equal(limited.byScope[scope].best,null);assert.equal(limited.byScope[scope].sessions.length,4);
    assert.equal(limited.performanceReplays,1);assert.equal(limited.replayedVisits,0);assert.equal(limited.reusedVisits,4);assert.notEqual(limited.cacheHit,true);
    // Full performance failure on an unrelated scope must withhold all-time
    // bests but must not destroy independently verifiable scoped recent visits.
    w.history=[]; // isolate integrity failure from reference-only coverage
    const unrelated=w.finishedWorkouts[5].rows.find(r=>r.kind==='working');
    const oldLoad=unrelated.actual.load;unrelated.actual.load=999;
    const fallback=await controller.readLoggerHistory(request);
    assert.equal(fallback.status,'logger_history_ready');assert.equal(fallback.byScope[scope].best,null);
    assert.equal(fallback.reusedVisits,0);assert.equal(fallback.replayedVisits,4);
    assert.equal(fallback.byScope[scope].sessions.length,4);assert.equal(fallback.historyIntegrity,'unresolved');
    console.log('M3E_LOGGER_UNRELATED_CORRUPTION_FALLBACK',JSON.stringify({bestWithheld:true,independentVisits:4,extraReplays:fallback.replayedVisits,integrity:fallback.historyIntegrity}));
    unrelated.actual.load=oldLoad;
    w.finishedWorkouts[0].rows.find(r=>r.kind==='working').actual.load=999;
    const corrupt=await controller.readLoggerHistory(request);
    assert.equal(corrupt.reason,'LOGGER_HISTORY_REPLAY_REQUIRED');
    console.log('M3E_LOGGER_EXACT_SNAPSHOT_CACHE',JSON.stringify({history:130,ms:Math.round(cachedMs*100)/100,cacheHit:true,performanceReplays:0,visitsReplayed:0,detached:true,sameRevisionCoverageInvalidated:true,tamperRefused:true}));
    assert.equal(writes,0);
    console.log('M3E_BATCHED_LOGGER_HISTORY',JSON.stringify({history:130,visits:4,best:140,oneRead:true,onePerformanceReplay:true,reusedVisits:result.reusedVisits,additionalReplays:result.replayedVisits,ms:Math.round(ms*100)/100,staleRefused:true,unknownBestWithheld:true,writes}));
});

test('logger cold replay retention is bounded across a dense exact-scope history',async()=>{
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const finishedWorkouts=Array.from({length:130},(_,i)=>workout(i+1,'barbell_bench',100,5));
    const active=issueWorkout({workoutId:'dense-active',planRevision:'p',issuedAt:13100000,
        exercises:[{identity:{exerciseId:'barbell_bench',slotId:'lift',gymId:'gym',equipmentInstanceId:'rack',attachmentId:'none'},unit:'lb',
            progressionContext:{phase:'hypertrophy_accumulation',method:'double',sets:1,reps:[6,10],rir:2},
            targets:[{kind:'working',load:120,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'}]}]});
    assert.equal(active.status,'session_ready');
    const w={revision:10,plans:[],history:[],coachingReceipts:[],finishedWorkouts,activeWorkout:active.state};
    let writes=0;const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{writes++;return false;}});
    const q={workspaceRevision:10,workoutId:active.state.workoutId,workoutRevision:active.state.revision};
    const t=performance.now(),r=await controller.readLoggerHistory(q),ms=performance.now()-t;
    const scope=JSON.stringify(['barbell_bench','gym','rack','none','lb']);
    assert.equal(r.status,'logger_history_ready');assert.equal(r.retainedReplayStates,4);
    assert.equal(r.reusedVisits,4);assert.equal(r.replayedVisits,0);assert.equal(r.examined,4);
    assert.deepEqual(r.byScope[scope].sessions.map(s=>s.workoutId),['club:130','club:129','club:128','club:127']);
    assert.equal(r.byScope[scope].best,116.67);assert.equal(writes,0);
    console.log('M3E_LOGGER_DENSE_BOUNDED_REUSE',JSON.stringify({history:130,retained:r.retainedReplayStates,reused:r.reusedVisits,extraReplays:r.replayedVisits,ms:Math.round(ms*100)/100,writes}));
});

test('premium Progress refuses mismatched saved history instead of silently presenting records from repaired rows',async()=>{
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {reviewScheduledPerformance}=await import('./scheduled-workout.mjs');
    const history=[workout(1,'barbell_bench',100,5),workout(2,'barbell_bench',110,5),
        workout(3,'barbell_bench',50,5,'kg'),workout(4,'back_squat',150,5)];
    const w={revision:8,plans:[],history:[],coachingReceipts:[],finishedWorkouts:history,activeWorkout:null};
    let writes=0;const c=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{writes++;return false;}});
    const scope=JSON.stringify(['barbell_bench','gym','rack','none','lb']);
    const exact=await c.readPerformanceDashboard({scope});
    assert.equal(exact.status,'performance_dashboard_ready',JSON.stringify(exact));
    assert.equal(exact.selected.id,scope);assert.equal(exact.strengthEvidenceTotal,2);
    assert.ok(exact.strengthEvidence.every(e=>e.scope===scope));
    assert.equal(exact.historyCoverage.scope,'available_replay_history');
    const old=w.finishedWorkouts[3].rows.find(r=>r.kind==='working');
    const load=old.actual.load;old.actual.load=999;
    const refused=await c.readPerformanceDashboard({scope});
    assert.equal(refused.status,'performance_unresolved');assert.equal(refused.reason,'EXACT_PERFORMANCE_HISTORY_MISMATCH');
    assert.equal(refused.workoutId,'club:4');assert.ok(!Object.hasOwn(refused,'records'));
    // Event replay remains usable by the explicit repair/legacy contract;
    // user-facing analytics do not silently treat it as an exact snapshot.
    assert.equal(reviewScheduledPerformance(w).status,'performance_review');
    old.actual.load=load;
    w.history=[{id:'reference-only'}];
    const partial=await c.readPerformanceDashboard({scope});
    assert.equal(partial.status,'performance_dashboard_ready');assert.equal(partial.historyCoverage.scope,'replay_history_only');
    assert.equal(partial.strengthEvidenceTotal,2);assert.equal(writes,0);
    console.log('M3E_PREMIUM_PROGRESS_EXACT_HISTORY',JSON.stringify({scope,points:2,mixedUnitExcluded:true,
        unrelatedMismatchRefused:true,repairPathPreserved:true,partialCoverageDisclosed:true,writes}));
});
