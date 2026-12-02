import assert from 'node:assert/strict';
import {generateNextProgramForShell,generateNextCycleForShell,advanceNextCycleForShell,EXERCISES,EX_BY_ID,STORE_VERSION,parseStoredData,prepareCycleRolloverRecords} from '../modules/engine-api.js';
import {captureShellVolumeSnapshot,auditShellVolume} from '../modules/next-engine/volume-repair.js';
import {auditProgram} from '../modules/next-engine/arbiter.js';
import {ENGINE_VERSION} from '../modules/next-engine/config.js';
import {programmingReviewAvailable,cycleProgrammingReviewAvailable} from '../modules/program-review.js';
import {phaseSessionUnderfill,generateForecastRefreshForShell,assertForecastPredecessorContinuity} from '../modules/next-engine/cycle-runtime-adapter.js';
import {createMusclePrescriptions,normalizeRequest} from '../modules/next-engine/prescription.js';
import {INTENT_MUSCLES} from '../modules/next-engine/topology.js';
import {reviewCompatibleProgramOptimization,endlessWaveBoundary,reviewRemainingProgramRefresh,stageRemainingRefreshRevision} from '../modules/next-engine/program-refresh-review.js';
import {snapshotIssuedShellRoster} from '../modules/next-engine/shell-projection.js';
import {config,ids,completedHistory} from './m265-generation-fixture.mjs';
const profiles=[
 ['hypertrophy','beginner',2,'full_body','s40'], ['strength','beginner',3,'full_body','s60'], ['both','beginner',4,'upper_lower','s90'],
 ['hypertrophy','intermediate',5,'ulppl','s120'],['strength','intermediate',6,'ppl','s120p'],['both','intermediate',2,'upper_lower','s40'],
 ['hypertrophy','advanced',6,'ppl','s60'],['strength','advanced',4,'upper_lower','s90'],['both','advanced',5,'ulppl','s120'],
 ['hypertrophy','intermediate',3,'auto','s90'],['strength','intermediate',4,'auto','s120'],['both','advanced',6,'ppl','s20'],
 ['both','advanced',5,'pplul','s120'],
];
const selected=process.argv.slice(2).map(Number);let fails=0;
for(const [i,[goal,experience,days,split,session]] of profiles.entries()){
 if(selected.length&&!selected.includes(i))continue;
 const name=`r16-${i}-${goal}-${experience}-${days}-${split}-${session}`;
 const cfg={...config,name,goal,experience,days,split,session,equipment:[...config.equipment,'inclinebench'],...([8,12].includes(i)?{focus:{biceps:2,chest:2,triceps:2},strengthPreferences:{bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}}:{})};
 const options={templateId:'auto_coach',config:cfg,legacyExercises:EXERCISES,makeId:ids(name),seed:34410+i,adaptTrainingSplit:i===10};
 const original=JSON.stringify(cfg);let weeks=0,regional=0,initial=false;const regionalDetails=[];
 // Verify actual executable weeks throughout generation, measured activation
 // and successor creation. Record sparse sessions independently of aggregate
 // volume: a measured recovery may legitimately reduce dose, so underfill
 // is diagnostic evidence, not an unconditional four-exercise quota.
 const executable=[];
 function audit(p,stage='preview'){
  const req=normalizeRequest(p.nextEngine.request);
  const phase=p.nextEngine.program.phase;
  const targets=createMusclePrescriptions(req,phase);
  assert.equal(p.days.length,days);
  assert.equal(p.engineSourceVersion,ENGINE_VERSION,'Fresh or measured generation must carry current policy');
  assert.equal(programmingReviewAvailable(p),false,'Current programming must not immediately advertise an upgrade');
  let previousPeakSets=Infinity;
  for(let week=1;week<=p.config.weeks;week++){
   const v=captureShellVolumeSnapshot(p,week,EXERCISES);
   assert.ok(v&&!v.missing);
   const a=auditProgram({...p.nextEngine.program,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger},req);
   assert.equal(a.result,'pass',JSON.stringify(a.findings));
   assert.ok(v.sessions.every(d=>d.estimatedMinutes<=d.maxMinutes+.001),'Actual executable day must respect its time cap');
   const weeklySets=v.sessions.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0);
   if(i===7&&phase==='peak'&&week===1&&['initial-forecast','measured-activation'].includes(stage)){
    assert.ok(v.muscleLedger.core.directSets>=2,'Restore the previously audited two direct core sets lost in peak entry rounding');
   }
   if(phase==='peak'){
    assert.ok(weeklySets<=previousPeakSets,`Executable ${stage} peak week ${week} increased working sets from ${previousPeakSets} to ${weeklySets}`);
    previousPeakSets=weeklySets;
   }
   weeks++;
   // Include all work phases, not only the strength family. Keep the
   // detailed per-day evidence bounded to the phases under active review.
    const sparseIntents=new Set(v.sessions.filter(d=>phaseSessionUnderfill([d],req,phase)>0).map(d=>d.intent));
    const preferredDoseGaps=targets.filter(t=>t.priority!=='maintenance'&&[...sparseIntents].some(intent=>INTENT_MUSCLES[intent]?.includes(t.muscle))).map(t=>({
      muscle:t.muscle,fractional:Math.max(0,t.preferred-v.muscleLedger[t.muscle].fractionalSets),direct:Math.max(0,t.directPreferred-v.muscleLedger[t.muscle].directSets),
      baseFractional:Math.max(0,t.preferred-p.nextEngine.program.muscleLedger[t.muscle].fractionalSets),baseDirect:Math.max(0,t.directPreferred-p.nextEngine.program.muscleLedger[t.muscle].directSets)
    })).filter(t=>t.fractional>0.001||t.direct>0.001);
    executable.push({stage,phase,week,underfilled:phaseSessionUnderfill(v.sessions,req,phase),preferredDoseGaps,
      weeklySets,directDose:targets.filter(t=>t.directPreferred>0).map(t=>[t.muscle,v.muscleLedger[t.muscle].directSets,t.directPreferred]),
      days:v.sessions.map(d=>({intent:d.intent,minutes:d.estimatedMinutes,cap:d.maxMinutes,
        exercises:new Set(d.exercises.filter(e=>e.sets>0).map(e=>e.exerciseId)).size,
        workingSets:d.exercises.reduce((n,e)=>n+e.sets,0),
        singleAccessory:d.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.role)&&e.sets===1).length,
        multiAccessory:d.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.role)&&e.sets>=2).length,
        ...(['strength_accumulation','intensification','peak'].includes(phase)?{roster:d.exercises.map(e=>[e.exerciseId,e.sets,e.role])}:{}),
        ...(week===1&&d.exercises.length<4&&d.maxMinutes>=60?{unrealized:targets.filter(t=>t.priority!=='maintenance'&&INTENT_MUSCLES[d.intent]?.includes(t.muscle)).map(t=>({muscle:t.muscle,fractional:v.muscleLedger[t.muscle].fractionalSets,preferred:t.preferred,direct:v.muscleLedger[t.muscle].directSets,directPreferred:t.directPreferred,upper:t.upper}))}:{})}))});
  }
  const issues=auditShellVolume(p,EXERCISES).issues;
  regional+=issues.length;if(issues.length)regionalDetails.push({phase,id:p.id,issues});
 }
 try{
  const built=generateNextCycleForShell(options);initial=true;assert.equal(JSON.stringify(cfg),original);built.blocks.forEach(p=>audit(p,'initial-forecast'));assert.equal(cycleProgrammingReviewAvailable(built.cycle,built.blocks),false);
  // Equal inputs and rebuild permissions must not produce a different
  // prescription merely because the user entered via Auto Coach.
  if([4,7,8,12].includes(i)){
   const standard=generateNextCycleForShell({...options,templateId:goal==='strength'?'strength_peak':'powerbuilding',
    adaptBetweenBlocks:true,makeId:ids(name+'-standard')});
   const signature=p=>Array.from({length:p.config.weeks},(_,w)=>{
    const snap=captureShellVolumeSnapshot(p,w+1,EXERCISES);
    assert.ok(snap&&!snap.missing);
    return snap.sessions.map(d=>({intent:d.intent,minutes:d.estimatedMinutes,cap:d.maxMinutes,
     rows:d.exercises.map(e=>[e.exerciseId,e.role,e.sets,e.prescription])}));
   });
   assert.deepEqual(standard.blocks.map(p=>p.nextEngine.program.phase),built.blocks.map(p=>p.nextEngine.program.phase));
   for(const [index,block] of standard.blocks.entries()){
    audit(block,'standard-forecast');
    assert.deepEqual(signature(block),signature(built.blocks[index]),'Equivalent cycle inputs must share executable prescriptions');
   }
   assert.equal(cycleProgrammingReviewAvailable(standard.cycle,standard.blocks),false);
   const custom=generateNextCycleForShell({...options,templateId:'custom',
    blocks:standard.cycle.blockMeta.map(b=>({phase:b.phase,weeks:b.weeks})),
    adaptBetweenBlocks:true,makeId:ids(name+'-custom')});
   for(const [index,block] of custom.blocks.entries()){
    audit(block,'custom-forecast');
    assert.deepEqual(signature(block),signature(standard.blocks[index]),'Equivalent custom and standard cycles must share executable prescriptions');
   }
   // A regular cycle also executes the same measured transition authority.
   // History belongs to its own program IDs, not the Auto Coach fixtures.
   let active=standard.blocks[0],owner=standard.cycle,measured=[];
   for(let n=1;n<standard.blocks.length;n++){
    measured.push(...completedHistory(active));
    const transition=advanceNextCycleForShell({cycle:owner,activeProgram:active,history:measured,
     legacyExercises:EXERCISES,makeId:ids(name+'-standard-advance-'+n)});
    assert.ok(transition.nextProgram,'A regular cycle must issue the next training block');
    active=transition.nextProgram;owner=transition.cycle;audit(active,'standard-measured');
   }
   const standalone=generateNextProgramForShell({...options,config:{...cfg,goal:'strength'},makeId:ids(name+'-standalone')}).program;
   audit(standalone,'standalone');
   if(i===4){
    const entry=captureShellVolumeSnapshot(standalone,1,EXERCISES);
    console.log('STRENGTH_ENTRY_DOSE_DIAGNOSIS '+JSON.stringify({base:standalone.nextEngine.program.muscleLedger,actual:entry.muscleLedger,baseRows:standalone.nextEngine.program.sessions.map(d=>[d.id,d.exercises.map(e=>[e.exerciseId,e.sets])]),actualRows:entry.sessions.map(d=>[d.id,d.exercises.map(e=>[e.exerciseId,e.sets])])}));
    const side=entry.muscleLedger.side_delts,core=entry.muscleLedger.core;
    // Build 1074's executed six-day strength fixture had 4 fractional side-delt
    // sets (5 preferred) and 2 core sets (3 preferred), despite ample time and
    // satisfied direct preferences. Improve productive dose, not exercise count.
    assert.ok(side.fractionalSets>=4&&core.fractionalSets>=2,'Do not trade away either productive baseline');
    assert.ok(side.fractionalSets>=5||core.fractionalSets>=3,'Restore at least one demonstrated preferred-dose gap in strength accumulation');
    console.log('STRENGTH_FRACTIONAL_DOSE_REGRESSION '+JSON.stringify({side,core}));
   }
   const refreshed=generateNextProgramForShell({...options,config:standalone.config,refreshSource:standalone,seed:standalone.seed,
    makeId:ids(name+'-standalone-refresh')}).program;
   audit(refreshed,'standalone-refresh');
   if(i===7){
    const finite=generateNextProgramForShell({...options,config:{...cfg,goal:'strength',weeks:5,deload:true,endless:false},makeId:ids(name+'-finite-wave')}).program;
    const endless=generateNextProgramForShell({...options,config:{...finite.config,endless:true},seed:finite.seed,makeId:ids(name+'-endless-wave')}).program;
    audit(finite,'finite-wave');audit(endless,'endless-wave');
    assert.deepEqual(signature(endless),signature(finite),'Endless and finite work waves with equivalent settings must share training quality');
    const history=completedHistory({...endless,config:{...endless.config,weeks:6}}).map(h=>({...h,
     issuedRoster:snapshotIssuedShellRoster(endless,endless.days.find(d=>d.id===h.dayId),h.weekIndex,EX_BY_ID)}));
    const wave=endlessWaveBoundary(endless,history);
    assert.ok(wave,'Completed recovery rotation must establish chronological issuance');
    assert.equal(endlessWaveBoundary(endless,history.slice(0,-1)),null,'Incomplete recovery cannot be optimized');
    const candidate=generateNextProgramForShell({...options,config:endless.config,refreshSource:endless,seed:endless.seed,makeId:ids(name+'-next-wave')}).program;
    const input={source:endless,candidate,firstWeek:1,history,issuance:{firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,endlessWave:wave},legacyExercises:EXERCISES};
    const frozen=JSON.stringify(input);
    const review=reviewRemainingProgramRefresh(input);
    const staged=stageRemainingRefreshRevision(review,input);
    assert.equal(JSON.stringify(input),frozen,'Wave optimization cannot mutate the source or receipts');
    assert.deepEqual(staged.days,endless.days);
    audit(staged,'endless-optimized-wave');
    console.log('ENDLESS_PROGRAMMING_PARITY '+JSON.stringify({i,workWeeks:endless.config.weeks,history:history.length}));
   }
   console.log('PROGRAMMING_MODE_PARITY '+JSON.stringify({i,standardBlocks:standard.blocks.length,standaloneWeeks:standalone.config.weeks,refreshWeeks:refreshed.config.weeks}));
  }
  // Exercise the real future forecast generator and protected review for the
  // sparse long-duration cases, including a strength-only intensification
  // roadmap. Refusal must leave the exact source untouched, and a staged
  // candidate must preserve the calendar and pass every executable week.
  if([4,7,8,10].includes(i)){
   const originalRoadmap=JSON.stringify(built);
   let predecessor=built.blocks[0];
   for(const forecast of built.blocks.slice(1)){
    if(!['strength_accumulation','intensification','peak'].includes(forecast.nextEngine.program.phase)){predecessor=forecast;continue;}
    try{
     const candidate=generateForecastRefreshForShell({refreshSource:forecast,forecastPredecessor:predecessor,legacyExercises:EXERCISES,seed:forecast.seed,makeId:ids(name+'-optimize')}).program;
     const issuance={firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false,cycle:built.cycle,futurePreview:true};
     const {staged}=reviewCompatibleProgramOptimization({source:forecast,candidate,firstWeek:1,history:[],issuance,legacyExercises:EXERCISES,retainedExerciseKeys:[]});
     assert.equal(staged.id,forecast.id);
     assert.deepEqual(staged.schedule,forecast.schedule);
     const volumes=assertForecastPredecessorContinuity(predecessor,staged,EXERCISES);
     if(forecast.nextEngine.program.phase==='peak'&&volumes.length>1)assert.ok(volumes.every((sets,i)=>i===0||sets<=volumes[i-1]),'A reviewed peak cannot increase its working sets');
     const request=normalizeRequest(staged.nextEngine.request);
     const summary=Array.from({length:staged.config.weeks},(_,w)=>{
      const snap=captureShellVolumeSnapshot(staged,w+1,EXERCISES);
      assert.ok(snap&&!snap.missing);
      return {week:w+1,underfill:phaseSessionUnderfill(snap.sessions,request,staged.nextEngine.program.phase),
       sets:snap.sessions.reduce((n,d)=>n+d.exercises.reduce((m,e)=>m+e.sets,0),0),
       directDose:createMusclePrescriptions(request,staged.nextEngine.program.phase).filter(t=>t.directPreferred>0).map(t=>[t.muscle,snap.muscleLedger[t.muscle].directSets,t.directPreferred]),
       days:snap.sessions.map(d=>[d.intent,d.exercises.length,d.estimatedMinutes])};
     });
     console.log('AUTO_COACH_OPTIMIZE_FORECAST '+JSON.stringify({i,phase:forecast.nextEngine.program.phase,status:'staged',summary}));
     predecessor=staged;
    }catch(error){
     if(!['NEXT_REFRESH_REVIEW_UNAVAILABLE','NEXT_GENERATED_WEEK_REJECTED','NEXT_WEEK_CAPACITY_EXCEEDED','NEXT_CYCLE_SPLIT_SEARCH_REJECTED','NEXT_ENGINE_REJECTED'].includes(error.code))throw error;
     console.log('AUTO_COACH_OPTIMIZE_FORECAST '+JSON.stringify({i,phase:forecast.nextEngine.program.phase,status:'refused',code:error.code,reason:error.message}));
     predecessor=forecast;
    }
   }
   assert.equal(JSON.stringify(built),originalRoadmap);
  }
  let s={v:STORE_VERSION,unit:'lb',saved:built.blocks,cycles:[built.cycle],pinnedId:built.blocks[0].id,history:[]};let rolled=false;
  for(let n=0;n<5&&!rolled;n++){
   s=parseStoredData(JSON.stringify(s));const c=s.cycles.find(x=>!x.done);const p=s.saved.find(x=>x.id===s.pinnedId);assert.equal(p.id,c.blockIds[c.activeBlock]);
   if(!c.adaptTrainingSplit)assert.equal(p.config.split,c.nextEngineCycle.baseConfig.split);
   s.history.push(...completedHistory(p));const frozen=JSON.stringify(s);
   const a=advanceNextCycleForShell({cycle:c,activeProgram:p,history:s.history,legacyExercises:EXERCISES,makeId:ids(`${name}-advance-${n}`)});assert.equal(JSON.stringify(s),frozen);
   if(a.continuation){a.continuation.blocks.forEach(p=>audit(p,'successor-forecast'));assert.equal(cycleProgrammingReviewAvailable(a.continuation.cycle,a.continuation.blocks),false);const tx=prepareCycleRolloverRecords({cycle:c,completed:a.cycle,successor:a.continuation,saved:s.saved,cycles:s.cycles,history:s.history});s={...s,...tx};assert.equal(a.continuation.cycle.nextEngineCycle.autoCoach.round,2);rolled=true;}
   else{audit(a.nextProgram,'measured-activation');s={...s,saved:[...s.saved.filter(x=>x.id!==a.nextProgram.id),a.nextProgram],cycles:s.cycles.map(x=>x.id===c.id?a.cycle:x),pinnedId:a.nextProgram.id};}
  }
  assert.ok(rolled,'must complete rollover');assert.equal(s.cycles.filter(c=>!c.done).length,1);assert.equal(regional,0,JSON.stringify(regionalDetails));console.log(JSON.stringify({i,name,result:'pass',weeks,regional,regionalDetails,history:s.history.length}));console.log('AUTO_COACH_EXECUTABLE_MATRIX '+JSON.stringify({i,name,executable}));
 }catch(e){if(i===11&&!initial&&e.code==='NEXT_CYCLE_SPLIT_SEARCH_REJECTED'){try{const alternative=generateNextCycleForShell({...options,config:{...cfg,session:'s60'},makeId:ids(name+'-alternative')});alternative.blocks.forEach(p=>audit(p,'safe-alternative'));assert.equal(regional,0,JSON.stringify(regionalDetails));console.log(JSON.stringify({i,name,result:'safe-refusal',code:e.code,alternative:'s60',weeks,regional,regionalDetails}));console.log('AUTO_COACH_EXECUTABLE_MATRIX '+JSON.stringify({i,name,executable}));continue;}catch(alt){console.log(JSON.stringify({i,alternativeError:alt.message,code:alt.code}));}}fails++;console.log(JSON.stringify({i,name,result:'fail',initial,weeks,regional,code:e.code,message:e.message,details:e.details,stack:e.stack?.split('\n').slice(0,4)}));}
}
if(fails)process.exitCode=1;
