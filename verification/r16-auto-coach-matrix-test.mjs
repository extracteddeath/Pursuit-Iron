import assert from 'node:assert/strict';
import {generateNextCycleForShell,advanceNextCycleForShell,EXERCISES,STORE_VERSION,parseStoredData,prepareCycleRolloverRecords} from '../modules/engine-api.js';
import {captureShellVolumeSnapshot,auditShellVolume} from '../modules/next-engine/volume-repair.js';
import {auditProgram} from '../modules/next-engine/arbiter.js';
import {ENGINE_VERSION} from '../modules/next-engine/config.js';
import {programmingReviewAvailable,cycleProgrammingReviewAvailable} from '../modules/program-review.js';
import {phaseSessionUnderfill} from '../modules/next-engine/cycle-runtime-adapter.js';
import {normalizeRequest} from '../modules/next-engine/prescription.js';
import {config,ids,completedHistory} from './m265-generation-fixture.mjs';
const profiles=[
 ['hypertrophy','beginner',2,'full_body','s40'], ['strength','beginner',3,'full_body','s60'], ['both','beginner',4,'upper_lower','s90'],
 ['hypertrophy','intermediate',5,'ulppl','s120'],['strength','intermediate',6,'ppl','s120p'],['both','intermediate',2,'upper_lower','s40'],
 ['hypertrophy','advanced',6,'ppl','s60'],['strength','advanced',4,'upper_lower','s90'],['both','advanced',5,'ulppl','s120'],
 ['hypertrophy','intermediate',3,'auto','s90'],['strength','intermediate',4,'auto','s120'],['both','advanced',6,'ppl','s20'],
];
const selected=process.argv.slice(2).map(Number);let fails=0;
for(const [i,[goal,experience,days,split,session]] of profiles.entries()){
 if(selected.length&&!selected.includes(i))continue;
 const name=`r16-${i}-${goal}-${experience}-${days}-${split}-${session}`;
 const cfg={...config,name,goal,experience,days,split,session,equipment:[...config.equipment,'inclinebench'],...(i===8?{focus:{biceps:2,chest:2,triceps:2},strengthPreferences:{bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}}:{})};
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
  assert.equal(p.days.length,days);
  assert.equal(p.engineSourceVersion,ENGINE_VERSION,'Fresh or measured generation must carry current policy');
  assert.equal(programmingReviewAvailable(p),false,'Current programming must not immediately advertise an upgrade');
  for(let week=1;week<=p.config.weeks;week++){
   const v=captureShellVolumeSnapshot(p,week,EXERCISES);
   assert.ok(v&&!v.missing);
   const a=auditProgram({...p.nextEngine.program,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger},req);
   assert.equal(a.result,'pass',JSON.stringify(a.findings));
   assert.ok(v.sessions.every(d=>d.estimatedMinutes<=d.maxMinutes+.001),'Actual executable day must respect its time cap');
   weeks++;
   if(['strength_accumulation','intensification','peak'].includes(phase))
    executable.push({stage,phase,week,underfilled:phaseSessionUnderfill(v.sessions,req,phase),
      days:v.sessions.map(d=>({intent:d.intent,minutes:d.estimatedMinutes,cap:d.maxMinutes,
        exercises:new Set(d.exercises.filter(e=>e.sets>0).map(e=>e.exerciseId)).size,
        workingSets:d.exercises.reduce((n,e)=>n+e.sets,0),
        singleAccessory:d.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.role)&&e.sets===1).length,
        multiAccessory:d.exercises.filter(e=>!['primary_strength','secondary_strength'].includes(e.role)&&e.sets>=2).length,
        roster:d.exercises.map(e=>[e.exerciseId,e.sets,e.role])}))});
  }
  const issues=auditShellVolume(p,EXERCISES).issues;
  regional+=issues.length;if(issues.length)regionalDetails.push({phase,id:p.id,issues});
 }
 try{
  const built=generateNextCycleForShell(options);initial=true;assert.equal(JSON.stringify(cfg),original);built.blocks.forEach(p=>audit(p,'initial-forecast'));assert.equal(cycleProgrammingReviewAvailable(built.cycle,built.blocks),false);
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
