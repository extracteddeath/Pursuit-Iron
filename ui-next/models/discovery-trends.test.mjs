import test from 'node:test';
import assert from 'node:assert/strict';
import {todayModel} from './today.mjs';
import {rankExercises,recordedRowScope,recordedScopeTrends,civilMonday,readCompleteScopedHistory,loggerWorkingScope,loggerScopedHistory} from './discovery-trends.mjs';
const exercise=(id,name,equipment,muscles,extra={})=>({id,name,equipment,muscles,...extra});
test('exercise search ranks exact compound terms, aliases, custom identity and international names',()=>{
    const a=exercise('db_curl','Dumbbell Curl',['dumbbell'],{biceps:{role:'primary',credit:1}});
    const b=exercise('db_press','Dumbbell Bench Press',['dumbbell'],{chest:{role:'primary',credit:1}});
    const c=exercise('cable_curl','Cable Curl',['cable'],{biceps:{role:'primary',credit:1}});
    const d=exercise('custom:curl','Café Curl',['dumbbell'],{biceps:{role:'primary',credit:1}},{aliases:['morning curl']});
    const e=exercise('custom:jp','スクワット',['barbell'],{quads:{role:'primary',credit:1}});
    const catalog=[d,b,c,a,e,{...d,name:'Old duplicate'}],before=structuredClone(catalog);
    assert.equal(rankExercises(catalog,'dumbbell curl')[0].id,a.id);
    assert.deepEqual(rankExercises(catalog,'db curl').map(x=>x.id).sort(),[a.id,d.id].sort());
    assert.deepEqual(rankExercises(catalog,'cable biceps').map(x=>x.id),[c.id]);
    assert.deepEqual(rankExercises(catalog,'cafe curl').map(x=>x.id),[d.id]);
    assert.deepEqual(rankExercises(catalog,'morning curl').map(x=>x.id),[d.id]);
    assert.deepEqual(rankExercises(catalog,'スクワット').map(x=>x.id),[e.id]);
    assert.deepEqual(rankExercises(catalog,'constructor'),[]);
    assert.deepEqual(rankExercises(catalog,'barbell curl'),[]);
    assert.equal(rankExercises(catalog,'').length,5);
    assert.deepEqual(catalog,before);
});
const row=(load,unit='lb',equipmentInstanceId='db',gymId='gym',attachmentId='none',reps=6,exerciseId='curl')=>({
    kind:'working',status:'performed',identity:{exerciseId,gymId,equipmentInstanceId,attachmentId},actual:{load,unit,reps}});
test('recorded trends separate exact unit, equipment, gym and attachment and ignore ineligible rows',()=>{
    const a={workoutId:'a',finishedAt:1000,rows:[row(30),row(35),row(15,'kg'),row(90,'lb','other'),
        row(40,'lb','db','other'),row(50,'lb','db','gym','handle'),row(0),row(90,'lb','db','gym','none',12),
        {...row(100),kind:'warmup'},{...row(120),status:'skipped'},row(20,'lb','db','gym','none',6,'band')]};
    const b={workoutId:'b',finishedAt:2000,rows:[row(40),row(20,'kg')]};
    const before=structuredClone([b,a]),r=recordedScopeTrends([b,a],id=>id==='curl');
    assert.equal(r.length,5);assert.equal(r.filter(x=>x.points.length===2).length,2);
    const exact=r.find(x=>x.scope===recordedRowScope(row(30)));
    assert.deepEqual(exact.points.map(x=>x.workoutId),['a','b']);
    assert.deepEqual(exact.points.map(x=>x.value),[42,48]);
    const metric=r.find(x=>x.unit==='kg');assert.deepEqual(metric.points.map(x=>x.value),[18,24]);
    assert.deepEqual([b,a],before);
    assert.equal(recordedRowScope(row(30,'unknown')),null);
    assert.equal(recordedRowScope({...row(30),identity:{exerciseId:'curl'}}),null);
    console.log('M3E_DISCOVERY_SCOPED_TRENDS',JSON.stringify({ranked:true,scopes:r.length,comparableSeries:2,readOnly:true}));
});

test('civil-week identity stays stable on both daylight saving weekends',()=>{
    const old=process.env.TZ;
    try{
        process.env.TZ='America/New_York';
        for(const [mon,sun,next] of [[new Date(2026,2,2),new Date(2026,2,8,23,59),new Date(2026,2,9)],
            [new Date(2026,9,26),new Date(2026,10,1,23,59),new Date(2026,10,2)]]){
            assert.equal(civilMonday(mon.getTime()),mon.getTime());
            assert.equal(civilMonday(sun.getTime()),mon.getTime());
            assert.equal(civilMonday(next.getTime()),next.getTime());
        }
        assert.equal(civilMonday(NaN),null);
    }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});
test('scoped history reads beyond 300 without truncation and refuses ambiguous pagination',async()=>{
    const rows=Array.from({length:357},(_,i)=>({workoutId:'w'+i}));
    const offsets=[],filter={exerciseId:'curl',equipmentScope:'exact'};
    const page=(off,limit,extra={})=>({status:'training_history_ready',workspaceRevision:7,historySnapshot:'snapshot-a',
        filter:{from:'',to:'',planId:'',...filter},timeZone:'UTC',offset:off,limit,total:rows.length,
        workouts:rows.slice(off,off+limit),hasMore:off+limit<rows.length,...extra});
    const options={workspaceRevision:7,filter};
    const r=await readCompleteScopedHistory(async(off,limit)=>{offsets.push(off);return page(off,limit);},options);
    assert.deepEqual(r.workouts,rows);
    assert.deepEqual(offsets,[0,50,100,150,200,250,300,350]);
    const stale={status:'training_history_unresolved',reason:'WORKSPACE_REVISION_STALE'};
    assert.equal(await readCompleteScopedHistory(async(off,limit)=>off===0?page(off,limit):stale,options),stale);
    const duplicate=await readCompleteScopedHistory(async(off,limit)=>page(off,limit,{workouts:rows.slice(0,50)}),options);
    assert.equal(duplicate.reason,'HISTORY_PAGE_DUPLICATE_OR_INVALID_ID');
    assert.equal(duplicate.workouts,undefined);
    const empty=await readCompleteScopedHistory(async(off,limit)=>page(off,limit,{workouts:[]}),options);
    assert.equal(empty.reason,'HISTORY_PAGE_INVALID');
    for(const change of [{workspaceRevision:8},{historySnapshot:'same-revision-different-content'},{filter:{exerciseId:'other'}},{total:358},{timeZone:'America/New_York'}]){
        const bad=await readCompleteScopedHistory(async(off,limit)=>page(off,limit,off?change:{}),options);
        assert.equal(bad.reason,'HISTORY_PAGE_SOURCE_MISMATCH');assert.equal(bad.workouts,undefined);
    }
    for(const change of [{offset:49},{limit:49},{hasMore:false},{workouts:rows.slice(50,99)}]){
        const bad=await readCompleteScopedHistory(async(off,limit)=>page(off,limit,off?change:{}),options);
        assert.equal(bad.reason,'HISTORY_PAGE_INVALID');assert.equal(bad.workouts,undefined);
    }
    let current=true,resolve,calls=0;
    const oldRead=readCompleteScopedHistory(()=>{calls++;return new Promise(r=>{resolve=r;});},{...options,isCurrent:()=>current});
    current=false;
    const newRead=await readCompleteScopedHistory(async(off,limit)=>page(off,limit,{total:1,workouts:[rows[356]],hasMore:false}),options);
    resolve(page(0,50));
    assert.equal((await oldRead).reason,'HISTORY_READ_SUPERSEDED');
    assert.equal(calls,1);assert.deepEqual(newRead.workouts,[rows[356]]);
    console.log('M3E_SCOPED_HISTORY_COMPLETE',JSON.stringify({workouts:r.workouts.length,pages:offsets.length,staleRefused:true,duplicateRefused:true,superseded:true,sourceMismatchRefused:5,pageMismatchRefused:4}));
});

test('Today resumes actual quick workout even with no plan or a different selected program',()=>{
    const active={workoutId:'quick',issuance:{freestyle:{}},rows:[row(20),{...row(20),status:'pending'},{...row(20),status:'skipped'}]};
    const quick={status:'training_screen_selection_required',library:[],freestyleView:{activeWorkout:active}};
    const m=todayModel(quick);
    assert.equal(m.state,'resume');assert.equal(m.title,'Quick workout');
    assert.equal(m.dose,'1 of 2 working sets logged');
    const plan={weeks:[{id:'a',sessions:[{dayId:'upper',label:'Upper day'}]},{id:'b',sessions:[{dayId:'lower',label:'Lower day'}]}]};
    const ready={...quick,status:'training_screen_ready',view:{plan,nextSession:{session:{label:'Lower day'}}}};
    assert.equal(todayModel(ready).title,'Quick workout');
    assert.equal(todayModel({...ready,freestyleView:null,view:{...ready.view,activeWorkout:{...active,issuance:{weekId:'a',dayId:'upper'}}}}).title,'Upper day');
    assert.equal(todayModel({status:'training_screen_selection_required',library:[]}).state,'select');
});
test('Today delegates load history to issuance review instead of guessing first exposure',()=>{
    const e={exerciseId:'db_curl',slotId:'s',sets:2,prescription:{reps:[8,12],loadStatus:'calibration_or_verified_history_required'}};
    const p={...e,slotId:'pct',prescription:{...e.prescription,percentageProtocol:{}}};
    const ses={dayId:'d',intent:'upper',exercises:[e,p]};
    const planned={id:'w2',blockId:'b',weekInBlock:2,sessions:[ses]};
    const view={plan:{weeks:[{id:'w1',blockId:'b',status:'completed',sessions:[ses]},planned]},nextSession:{weekId:'w2',absoluteWeek:2,phase:'hypertrophy_accumulation',session:ses},canStart:true};
    const m=todayModel({status:'training_screen_ready',view});
    assert.equal(m.state,'start');assert.equal(m.insight.t,'1 lift without a weight yet.');
    assert.equal(m.outline[0].tag,'weight set in workout');assert.equal(m.outline[1].tag,'');
    const up={...e,exerciseId:'pullup'},own=todayModel({status:'training_screen_ready',view:{...view,nextSession:{...view.nextSession,session:{...ses,exercises:[up]}}}});
    assert.equal(own.insight,null,'a bodyweight lift needs no weight');
    assert.doesNotMatch(JSON.stringify(m),/first time|First session/);
    assert.equal(todayModel({status:'training_screen_ready',view:{...view,canStart:false}}).state,'blocked');
});
test('logger history and PR evidence use exact working scope and never mix equipment or units',()=>{
    const lb=row(20),kg=row(10,'kg'),machine=row(99,'lb','machine'),other=row(80,'lb','db','other'),handle=row(50,'lb','db','gym','handle');
    const scope=recordedRowScope(lb);
    const pending={...lb,status:'pending',target:{unit:'lb'},actual:null};
    assert.equal(loggerWorkingScope([lb,pending]),scope);
    assert.equal(loggerWorkingScope([lb,kg]),null);
    assert.equal(loggerWorkingScope([lb,machine]),null);
    const w={workoutId:'w',finishedAt:1000,rows:[lb,kg,machine,other,handle],recapEvidence:{strength:[
        {scope,estimated1RM:2400},...([kg,machine,other,handle].map(r=>({scope:recordedRowScope(r),estimated1RM:9900})))]}};
    assert.deepEqual(loggerScopedHistory({workouts:[w],hasMore:false},scope),{best:24,sessions:[{at:1000,rows:[lb]}]});
    assert.equal(loggerScopedHistory({workouts:[w],hasMore:true},scope).best,null);
    assert.deepEqual(loggerScopedHistory({workouts:[w],hasMore:false},null),{best:null,sessions:[]});
    console.log('M3E_LOGGER_EXACT_HISTORY',JSON.stringify({fiveScopes:true,mixedRefused:true,partialPRRefused:true,exactBest:24}));
});

test('logger clock values freeze at committed evidence until exact monotonic projection is available',async()=>{
    const {loggerClockValues}=await import('./logger-clock.mjs');
    const {timerIdentity}=await import('../../rewrite-engine/workout-clock.mjs');
    const a={revision:2,issuedAt:1000,lastEventAt:11000,events:[{type:'complete',at:11000}],
        timer:{sourceRowId:'r',startedAt:11000,deadline:71000}};
    const projection={status:'workout_clock_ready',workspaceRevision:7,workoutRevision:2,timerIdentity:timerIdentity(a),
        logicalNow:26000,durationMs:25000,durationPaused:false,wallDiscontinuity:true};
    assert.deepEqual(loggerClockValues(a,7,projection),{ready:true,elapsedS:25,paused:false,incomplete:false,left:45,over:false,progress:0.25});
    for(const stale of [null,{...projection,workspaceRevision:6},{...projection,workoutRevision:1},{...projection,timerIdentity:'old'}]){
        assert.deepEqual(loggerClockValues(a,7,stale),{ready:false,elapsedS:10,paused:false,incomplete:true,left:60,over:false,progress:0});
    }
    const over=loggerClockValues(a,7,{...projection,logicalNow:74000,durationMs:73000});
    assert.equal(over.left,-3);assert.equal(over.over,true);assert.equal(over.progress,1);
    const paused={...a,timer:{...a.timer,control:{maximumMs:60000,pausedRemainingMs:30000,revision:2}}};
    const p=loggerClockValues(paused,7,{...projection,timerIdentity:timerIdentity(paused),logicalNow:74000,durationMs:73000});
    assert.equal(p.left,30);assert.equal(p.over,false);assert.equal(p.progress,0.5);
    console.log('M3E_LOGGER_MONOTONIC_VALUES',JSON.stringify({exact:true,staleFrozen:true,overtime:true,pausedRest:true}));
});

test('weekly volume uses exact dated sessions, archived dose, skipped sessions and extra actuals',async()=>{
    const {weeklyVolume,volumeWindow}=await import('./weekly-volume.mjs');
    const sess=(sets)=>({dayId:'d',exercises:[{sets}]});
    const w=(id,sets)=>({id,sessions:[sess(sets)]});
    const plan={id:'p',archivedBlocks:[{weeks:[w('w1',12)]}],weeks:[w('w2',6),w('w3',10)],
        calendar:{mode:'strict',entries:[
            {weekId:'w1',dayId:'d',date:'2026-11-30',status:'completed'},
            {weekId:'w2',dayId:'d',date:'2026-12-07',status:'skipped'},
            {weekId:'w3',dayId:'d',date:'2026-12-15',status:'planned'}]}};
    const actual=(id,completedDate,planId,sets,freestyle=false)=>({workoutId:id,completedDate,planId,freestyle,
        rows:[...Array.from({length:sets},()=>({kind:'working',status:'performed',actual:{reps:8}})),
            {kind:'warmup',status:'performed',actual:{}},{kind:'extension',status:'performed',actual:{}},{kind:'working',status:'skipped'}]});
    const history={status:'training_history_ready',hasMore:false,workouts:[
        actual('a','2026-12-01','p',9),actual('b','2026-12-08','other',4),actual('c','2026-12-14','p',7),actual('d','2026-12-14',null,3,true)]};
    const out=weeklyVolume({today:'2026-12-16',plan,history,weeks:4});
    assert.equal(out.status,'weekly_volume_ready');assert.equal(out.scope,'selected_program');
    assert.deepEqual(out.rows.map(r=>[r.date,r.planned,r.actual,r.extraActual,r.skippedPlanned]),
        [['2026-11-23',null,0,0,0],['2026-11-30',12,9,0,0],['2026-12-07',6,0,4,6],['2026-12-14',10,7,3,0]]);
    const flex=weeklyVolume({today:'2026-12-16',plan:{...plan,calendar:{...plan.calendar,mode:'flexible'}},history,weeks:4});
    assert.ok(flex.rows.every(r=>r.planned===null));
    const noPlan=weeklyVolume({today:'2026-12-16',history,weeks:4});
    assert.deepEqual(noPlan.rows.map(r=>r.actual),[0,9,4,10]);assert.ok(noPlan.rows.every(r=>r.planned===null));
    assert.equal(weeklyVolume({today:'2026-12-16',plan,history:{...history,hasMore:true}}).reason,'COMPLETE_DATED_HISTORY_REQUIRED');
    assert.equal(weeklyVolume({today:'2026-12-16',plan,history:{...history,workouts:[history.workouts[0],history.workouts[0]]}}).reason,'INVALID_REPLAYED_HISTORY');
    const gap=weeklyVolume({today:'2026-12-16',plan:{...plan,calendar:{...plan.calendar,entries:plan.calendar.entries.filter(e=>e.weekId!=='w2')}},history,weeks:4});
    assert.equal(gap.rows[2].planned,0);assert.equal(gap.rows[0].planned,null);
    assert.deepEqual(volumeWindow('2026-11-02',2),{from:'2026-10-26',to:'2026-11-02',weeks:['2026-10-26','2026-11-02']});
    console.log('M3E_EXACT_WEEKLY_VOLUME',JSON.stringify({planned:[null,12,6,10],actual:[0,9,0,7],extra:[0,0,4,3],knownZero:true,flexibleUnknown:true,partialRefused:true}));
});

test('Today discloses exact missed-session and preferred recovery-gap signals without diagnosing readiness',()=>{
    const session={dayId:'d',intent:'upper',exercises:[{slotId:'s',exerciseId:'db_curl',sets:2,prescription:{reps:[8,12]}}]};
    const week={id:'w',blockId:'b',weekInBlock:1,sessions:[session]};
    const view={plan:{weeks:[week]},nextSession:{weekId:'w',absoluteWeek:1,phase:'hypertrophy_accumulation',session},canStart:false,
        calendar:{today:'2026-12-16',mode:'strict',next:{date:'2026-12-14'},missed:[{id:'a'},{id:'b'}]}};
    const blocked=todayModel({status:'training_screen_ready',view});
    assert.equal(blocked.state,'blocked');assert.equal(blocked.insight.t,'Schedule review needed.');
    assert.match(blocked.insight.d,/2 overdue sessions/);
    const flexible=todayModel({status:'training_screen_ready',view:{...view,canStart:true,calendar:{today:'2026-12-16',mode:'flexible',next:{date:null},missed:[],
        recoveryAdvisory:{reason:'SHORT_RECOVERY_INTERVAL',daysSincePrevious:0,preferredGapDays:1}}}});
    assert.equal(flexible.state,'start');assert.equal(flexible.insight.t,'A rest day comes first.');
    assert.match(flexible.insight.d,/already trained today, and this one plans 1 day of rest first/);
    console.log('M3E_TODAY_SCHEDULE_ADVISORY',JSON.stringify({missed:2,flexibleGap:0,preferredGap:1,canStartPreserved:true}));
});

test('Today readiness insight binds to exact revision, plan, session and civil date',()=>{
    const session={dayId:'d',intent:'upper',exercises:[{slotId:'s',exerciseId:'db_curl',sets:2,prescription:{reps:[8,12]}}]};
    const screen={status:'training_screen_ready',workspaceRevision:7,selectedPlanId:'p',view:{planRevision:3,
        plan:{weeks:[{id:'w',blockId:'b',weekInBlock:1,sessions:[session]}]},nextSession:{weekId:'w',absoluteWeek:1,phase:'hypertrophy_accumulation',session},canStart:true,
        calendar:{today:'2026-12-16',mode:'strict',next:{id:'session',date:'2026-12-16'},missed:[]}}};
    const evidence={status:'today_readiness_ready',workspaceRevision:7,planId:'p',planRevision:3,sessionId:'session',today:'2026-12-16',
        review:{reviewRequired:true,historyComplete:true,reviewedWorkoutIds:['actual']}};
    assert.equal(todayModel(screen,evidence).insight.t,'Review recent training before starting.');
    for(const stale of [{workspaceRevision:6},{planId:'other'},{planRevision:2},{sessionId:'other'},{today:'2026-12-15'}])
        assert.equal(todayModel(screen,{...evidence,...stale}).insight,null);
    assert.equal(todayModel(screen,{...evidence,review:{...evidence.review,historyComplete:false}}).insight.t,'Recent training evidence is incomplete.');
    assert.equal(todayModel(screen,evidence).state,'start');
    console.log('M3E_TODAY_READINESS_IDENTITY',JSON.stringify({exact:true,staleRefused:5,eligibilityPreserved:true}));
});

test('logger strength uses canonical single, eligible actual sets and bounded draft effort',async()=>{
    const {loggerDraftEstimate,loggerActualEstimate,loggerDraftRir}=await import('./logger-strength.mjs');
    assert.equal(loggerDraftEstimate(100,1),100);
    assert.equal(loggerDraftEstimate(100,10),133.33);
    for(const [w,r] of [[100,11],[100,1.5],[0,5],['',5],[100.001,5]])assert.equal(loggerDraftEstimate(w,r),null);
    const row={id:'r',kind:'working',status:'performed',identity:{exerciseId:'barbell_bench',gymId:'g',equipmentInstanceId:'b',attachmentId:'none'},
        target:{unit:'lb'},actual:{load:100,reps:1,unit:'lb',rir:0}};
    assert.equal(loggerActualEstimate(row),100);
    for(const actual of [{pain:true},{interrupted:true},{techniqueBreakdown:true},{nonComparable:true},{reps:11},{unit:'kg'}])
        assert.equal(loggerActualEstimate({...row,actual:{...row.actual,...actual}}),null);
    assert.equal(loggerActualEstimate({...row,manualSupplementalSet:true}),null);
    assert.deepEqual(loggerDraftRir(100,100,1),{possiblePR:false,estimate:100,rir:0});
    assert.equal(loggerDraftRir(200,50,5),null);
    assert.equal(loggerDraftRir(100,101,1).possiblePR,true);
    console.log('M3E_LOGGER_CANONICAL_ESTIMATE',JSON.stringify({single:100,tenReps:133.33,highRepsRefused:true,ineligibleActualRefused:true,boundedEffort:true}));
});

test('complete lift evidence reconciles all visits with exact dashboard sample, not the latest thirty',async()=>{
    const {completeLiftStrengthEvidence}=await import('./discovery-trends.mjs');
    const scope=recordedRowScope(row(30)),points=Array.from({length:133},(_,i)=>({scope,workoutId:'w'+i,completedAt:1000+i,estimated1RM:3000+i}));
    const history={status:'training_history_ready',hasMore:false,historySnapshot:'exact',workspaceRevision:4,workouts:points.slice().reverse().map(p=>({workoutId:p.workoutId,finishedAt:p.completedAt,
        recapEvidence:{strengthAvailable:true,strength:[{scope:p.scope,estimated1RM:p.estimated1RM}]}}))};
    const dash={status:'performance_dashboard_ready',historySnapshot:'exact',workspaceRevision:4,selected:{id:scope},strengthEvidenceTotal:133,strengthEvidence:points.slice(-30)};
    assert.deepEqual(completeLiftStrengthEvidence(history,dash,scope).points,points);
    for(const [h,d] of [[{...history,historySnapshot:'other'},dash],[{...history,hasMore:true},dash],[history,{...dash,workspaceRevision:5}],
        [{...history,workouts:history.workouts.slice(0,-1)},dash],[history,{...dash,strengthEvidenceTotal:132}],
        [history,{...dash,strengthEvidence:[...dash.strengthEvidence.slice(0,-1),{...points.at(-1),estimated1RM:1}]}],
        [{...history,workouts:[...history.workouts,{...history.workouts[0]}]},dash]]){
        const bad=completeLiftStrengthEvidence(h,d,scope);assert.equal(bad.status,'history_unavailable');assert.equal(bad.points,undefined);
    }
    console.log('M3E_COMPLETE_LIFT_STRENGTH_MODEL',JSON.stringify({points:133,recentSample:30,refused:7}));
});

test('discovery shares exact default gym, active setups, query and performed recent evidence',async()=>{
    const {discoveryGymContext,discoveryRecent,filterExerciseCatalog,setDiscoveryVariantActive}=await import('./exercise-filters.mjs');
    const variant=(id,active)=>({id,label:id,stockId:'s',active,attachments:['none'],defaultAttachmentId:'none'});
    const movement=(exerciseId,active)=>({exerciseId,defaultId:active?'A':null,variants:[variant('A',active)]});
    const gym=(id,movements)=>({id,label:id,active:true,equipment:['dumbbell'],stocks:[{id:'s',label:'Stock',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:50,increment:5}}],movements});
    const dashboard={status:'gym_registry_ready',workspaceRevision:7,registry:{schemaVersion:1,revision:1,defaultGymId:'travel',
        gyms:[gym('home',[movement('press',true)]),gym('travel',[movement('curl',true),movement('raise',false)])]}};
    const exact=discoveryGymContext(dashboard,7);assert.equal(exact.gym.id,'travel');assert.deepEqual([...exact.here],['curl']);
    const catalog=[exercise('curl','Dumbbell Curl',['dumbbell'],{}),exercise('raise','Dumbbell Raise',['dumbbell'],{}),exercise('press','Dumbbell Press',['dumbbell'],{})];
    const f={muscles:[],equip:[],moves:[],here:true,favs:false,recent:false};
    const ctx={...exact,favs:new Set(),recent:new Set()};
    assert.deepEqual(filterExerciseCatalog(catalog,'db curl',ctx,f).map(e=>e.id),['curl']);
    assert.deepEqual(filterExerciseCatalog(catalog,'db',ctx,f).map(e=>e.id),['curl']);
    for(const bad of [null,{...dashboard,workspaceRevision:6},{...dashboard,registry:{...dashboard.registry,defaultGymId:'missing'}}]){
        assert.equal(discoveryGymContext(bad,7).here,null);
        assert.deepEqual(filterExerciseCatalog(catalog,'',{...ctx,here:null},f),[]);
    }
    const recent={status:'training_history_ready',workspaceRevision:7,workouts:[{rows:[row(20),{...row(20,'lb','db','gym','none',6,'press'),status:'skipped'},
        {...row(20,'lb','db','gym','none',6,'raise'),kind:'warmup'}]}]};
    assert.deepEqual([...discoveryRecent(recent,7)],['curl']);assert.equal(discoveryRecent(recent,8).size,0);
    const m={exerciseId:'curl',defaultId:'A',variants:[variant('A',true),variant('B',true)]};
    assert.equal(setDiscoveryVariantActive(m,'A',false),true);assert.equal(m.defaultId,'B');
    assert.equal(setDiscoveryVariantActive(m,'B',false),false);assert.equal(m.variants.length,2);
    assert.equal(setDiscoveryVariantActive(m,'A',true),true);assert.equal(m.defaultId,'B');
    console.log('M3E_EXACT_GYM_DISCOVERY_MODEL',JSON.stringify({defaultGym:'travel',activeOnly:true,unavailableClosed:true,staleClosed:true,recentPerformedOnly:true,defaultReassigned:true}));
});

test('complete exercise discovery uses receipt metrics, not excluded raw loads or partial pages',async()=>{
    const {discoveryScopeHistory}=await import('./discovery-trends.mjs');
    const scope=recordedRowScope(row(30)),workouts=Array.from({length:55},(_,i)=>({workoutId:'w'+i,finishedAt:i+1000,
        rows:[row(i===0?60:30),{...row(999),actual:{...row(999).actual,pain:true}}],
        recapEvidence:{strengthAvailable:true,strength:[{scope,estimated1RM:i===0?7200:3600}],scopeMetrics:[{scope,heaviestLoad:i===0?6000:3000,
            estimated1RM:i===0?7200:3600,loadAtReps:[{reps:6,load:i===0?6000:3000}]}]}}));
    const h={status:'training_history_ready',workspaceRevision:7,historySnapshot:'exact',hasMore:false,total:55,filter:{},workouts};
    const result=discoveryScopeHistory(h,7);assert.equal(result.status,'discovery_history_ready');
    const sessions=result.scopes.get(scope).sessions;assert.equal(sessions.length,55);assert.equal(Math.max(...sessions.map(s=>s.heaviest)),60);
    assert.equal(sessions.at(-1).bestSet.load,60);assert.equal(sessions[0].sets[1].load,999);
    for(const bad of [{...h,hasMore:true},{...h,workouts:workouts.slice(0,50)},{...h,workspaceRevision:6},{...h,filter:{exerciseId:'curl'}}])
        assert.equal(discoveryScopeHistory(bad,7).status,'discovery_history_unavailable');
    const forged=structuredClone(h);forged.workouts[0].recapEvidence.scopeMetrics[0].estimated1RM=99999;
    assert.equal(discoveryScopeHistory(forged,7).status,'discovery_history_unavailable');
    console.log('M3E_DISCOVERY_COMPLETE_HISTORY_MODEL',JSON.stringify({visits:55,oldBest:60,rawExcluded:999,refused:5}));
});

test('catalog alternatives preserve exact source targets and execution, active setup, exclusions and review boundary',async()=>{
    const {discoverCatalogAlternatives}=await import('../../rewrite-engine/exercise-alternatives.mjs');
    const {EXERCISES}=await import('../../modules/next-engine/exercise-db.js');
    const source=EXERCISES.find(e=>e.id==='db_curl'),cable=EXERCISES.find(e=>e.id==='cable_curl'),preacher=EXERCISES.find(e=>e.id==='preacher_curl');
    const loss={...cable,id:'lost',muscles:{biceps:{role:'secondary',credit:.5}}},wrong={...cable,id:'wrong',flags:{...cable.flags,unilateral:true}};
    const catalog=[source,cable,preacher,loss,wrong],variant=(id,active)=>({id,active,stockId:'s',attachments:['none'],defaultAttachmentId:'none'});
    const gym={id:'travel',active:true,equipment:['cable','machine'],stocks:[{id:'s',inventory:{kind:'grid',unit:'kg',minimum:5,maximum:50,increment:5}}],
        movements:[{exerciseId:cable.id,defaultId:'A',variants:[variant('A',true)]},{exerciseId:preacher.id,defaultId:null,variants:[variant('B',false)]},
            {exerciseId:loss.id,defaultId:'C',variants:[variant('C',true)]},{exerciseId:wrong.id,defaultId:'D',variants:[variant('D',true)]}]};
    const before=structuredClone({catalog,gym}),r=discoverCatalogAlternatives({catalog,exerciseId:source.id,gym});
    assert.deepEqual(r.candidates.map(x=>x.exerciseId),[cable.id]);assert.equal(r.candidates[0].exactSourceTargetDose,true);
    assert.deepEqual(r.candidates[0].setup,{gymId:'travel',equipmentInstanceId:'A',attachmentId:'none',unit:'kg',requiresLoadConfirmation:false});
    assert.equal(r.mayAutoApply,false);assert.equal(r.requiresSlotReview,true);assert.equal(r.candidates[0].loadTransfer,'REVIEW_SEPARATELY');
    assert.deepEqual(discoverCatalogAlternatives({catalog,exerciseId:source.id,gym,excludedExerciseIds:[cable.id]}).candidates,[]);
    const general=discoverCatalogAlternatives({catalog,exerciseId:source.id});assert.equal(general.scope,'catalog_only_setup_unverified');
    assert.deepEqual(general.candidates.map(c=>c.exerciseId).sort(),[cable.id,preacher.id].sort());assert.ok(general.candidates.every(c=>c.setup===null));
    assert.deepEqual({catalog,gym},before);
    console.log('M3E_CATALOG_ALTERNATIVE_EVIDENCE',JSON.stringify({sameDose:true,wrongExecutionRefused:true,inactiveRefused:true,doseLossRefused:true,excludedRefused:true,reviewOnly:true}));
});
