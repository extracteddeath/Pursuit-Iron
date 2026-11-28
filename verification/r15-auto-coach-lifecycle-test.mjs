import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { createGenerationClient } from '../modules/generation-runtime.js';
import { EXERCISES, EX_BY_ID, STORE_VERSION, parseStoredData, prepareCycleRolloverRecords } from '../modules/engine-api.js';
import { normalizeCycleSetupDraft } from '../modules/cycle-setup-drafts.js';
import { createMusclePrescriptions, normalizeRequest } from '../modules/next-engine/prescription.js';
import { auditShellVolume } from '../modules/next-engine/volume-repair.js';
import { config, completedHistory } from './m265-generation-fixture.mjs';
import fs from 'node:fs';
const day=86400000;
let clock=Date.UTC(2025,0,1), serial=0;
class ModuleWorker extends EventTarget {
 constructor(){super();const url=new URL('../modules/generation-worker.js',import.meta.url).href;
  this.thread=new Worker(new URL('data:text/javascript,'+encodeURIComponent(`import {parentPort} from 'node:worker_threads'; import {generationReply} from ${JSON.stringify(url)}; parentPort.on('message', ({clock,payload})=>{Date.now=()=>clock;parentPort.postMessage(generationReply(payload));});`)));
  this.thread.on('message',data=>this.dispatchEvent(new MessageEvent('message',{data})));this.thread.on('error',()=>this.dispatchEvent(new Event('error')));
 }
 postMessage(payload){this.thread.postMessage({clock,payload});} terminate(){this.thread.terminate();}
}
const client=createGenerationClient({createWorker:()=>new ModuleWorker(),timeoutMs:120000});
const run=(operation,opts)=>client.run(operation,{...opts,legacyExercises:EXERCISES,makeId:()=>`r15-job-${++serial}`});
const reload=s=>parseStoredData(JSON.stringify({v:STORE_VERSION,unit:'lb',history:[],saved:[],cycles:[],...s}));
const preference={bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}};
const draft=normalizeCycleSetupDraft({v:1,signature:'test',templateId:'auto_coach',cycleMode:true,adapt:true,adaptSplit:false,config:{...config,split:'auto',strengthPreferences:preference}},'test');
assert.equal(draft.templateId,'auto_coach');assert.equal(draft.config.split,'auto');assert.deepEqual(draft.config.strengthPreferences,preference);assert.equal(draft.adaptSplit,false);
const malformed=normalizeCycleSetupDraft({v:1,signature:'test',config:{strengthPreferences:{deadlift:{priority:'excluded',frequency:2,secondaryExerciseId:'x'}}}},'test');
assert.deepEqual(malformed.config.strengthPreferences,{deadlift:{priority:'excluded'}});
console.log('PASS Auto Coach setup draft preserves automatic split, selected lifts and optional stable split policy');
let s,c,p;
function restore(next){s=reload(next);c=s.cycles.find(x=>!x.done&&x.blockIds.includes(s.pinnedId));p=s.saved.find(x=>x.id===s.pinnedId);assert.ok(c&&p);assert.equal(c.blockIds[c.activeBlock],p.id);}
function logBlock({failOne=false}={}) {
 const entries=completedHistory(p).map(e=>{const when=clock+(e.weekIndex-1)*7*day+Math.floor(p.days.findIndex(d=>d.id===e.dayId)*7/p.days.length)*day;return {...e,date:when,updatedAt:when};});
 // One isolation per session at most: local failures, not widespread poor recovery.
 if(failOne) {
  const target=p.days.flatMap(d=>d.exercises).find(id=>EX_BY_ID[id]?.part==='biceps'&&/curl/.test(id))||p.days.flatMap(d=>d.exercises).find(id=>/curl/.test(id)&&!/legcurl|leg-curl|hamstring/.test(id));
  assert.ok(target, 'the fixture must contain a localized isolation target');
  for(const e of entries){const perf=e.perf[target];if(perf){perf.reps=1;for(const set of perf.sets){set.r=1;set.rir=0;set.rirReported=true;}}}
 }

 s.history.push(...entries);clock+=p.config.weeks*7*day;
}
async function advance(){const before=JSON.stringify(s);const result=await run('advance_cycle',{cycle:c,activeProgram:p,history:s.history});assert.equal(JSON.stringify(s),before);
 if(result.continuation){const previous=p;const staged=prepareCycleRolloverRecords({cycle:c,completed:result.cycle,successor:result.continuation,saved:s.saved,cycles:s.cycles,history:s.history,now:clock});assert.equal(staged.program.nextEngine.priorBlock.programId,previous.id);assert.equal(JSON.stringify(s),before);
  const collision=structuredClone(result.continuation);collision.blocks[0].id=p.id;assert.throws(()=>prepareCycleRolloverRecords({cycle:c,completed:result.cycle,successor:collision,saved:s.saved,cycles:s.cycles,history:s.history}),{code:'NEXT_CYCLE_INCOMPLETE'});
  assert.throws(()=>prepareCycleRolloverRecords({cycle:c,completed:result.cycle,successor:result.continuation,saved:s.saved,cycles:[...s.cycles,{id:"duplicate-successor",continuedFrom:c.id}],history:s.history}),{code:"NEXT_CYCLE_INCOMPLETE"});
  restore({...s,...staged});assert.equal(s.cycles.filter(x=>!x.done).length,1);assert.ok(s.cycles.filter(x=>x.done).every(x=>x.blockIds.every(id=>s.saved.some(q=>q.id===id))));
 }else{assert.ok(result.nextProgram);restore({...s,saved:[...s.saved.filter(q=>q.id!==result.nextProgram.id),result.nextProgram],cycles:s.cycles.map(x=>x.id===c.id?result.cycle:x),pinnedId:result.nextProgram.id});}
 return result;
}
try {
 const built=await run('cycle',{templateId:'auto_coach',config:{...config,goal:'both',experience:'intermediate',split:'upper_lower',days:4,session:'s120',strengthPreferences:preference},seed:34410,adaptTrainingSplit:false});
 restore({saved:built.blocks,cycles:[built.cycle],pinnedId:built.blocks[0].id,history:[]});
 const initialBase=JSON.stringify(c.nextEngineCycle.baseRequest.goal);const initialConfig=JSON.stringify(c.nextEngineCycle.baseConfig.strengthPreferences);
 let rollover=0,phases=0,learned=0;
 for(let guard=0;guard<12&&rollover<2;guard++){
  assert.equal(p.config.split,'upper_lower');assert.equal(JSON.stringify(c.nextEngineCycle.baseConfig.strengthPreferences),initialConfig);assert.equal(JSON.stringify(c.nextEngineCycle.baseRequest.goal),initialBase);
  assert.equal(auditShellVolume(p,EXERCISES).issues.length,0);logBlock();const result=await advance();phases++;
  if(result.analysis.athleteResponse.evidence.comparableExposures>=6){learned++;assert.ok(Object.values(result.analysis.athleteResponse.muscles).every(r=>r.doseScale===1));}
  if(result.continuation){rollover++;assert.equal(c.nextEngineCycle.autoCoach.round,rollover+1);assert.equal(p.nextEngine.request.preferences.athleteResponse?.programId,result.analysis.athleteResponse.programId);}
 }
 assert.equal(rollover,2);assert.equal(c.nextEngineCycle.autoCoach.round,3);assert.ok(learned>=2);assert.equal(s.cycles.length,3);
 console.log(`PASS worker and real storage reload: ${phases} phase advances, ${rollover} rollovers, ${s.history.length} workout records; explicit bench/squat preferences and stable split retained, productive response doseScale=1`);
 // Complete a terminal block with broad hard misses, verify recovery insertion then exit.
 const last=await run('cycle',{templateId:'auto_coach',config:{...config,goal:'hypertrophy',experience:'intermediate',split:'upper_lower',days:4,session:'s90'},seed:14001});
 restore({saved:last.blocks,cycles:[last.cycle],pinnedId:last.blocks[0].id,history:[]});logBlock();await advance();
 assert.equal(c.activeBlock,c.blockIds.length-1);const base=completedHistory(p)[0];
 s.history.push(...Array.from({length:5},(_,i)=>{const e=structuredClone(base);e.id=`r15-fatigue-${i}`;e.date=clock+i*day;e.updatedAt=e.date;for(const perf of Object.values(e.perf)){perf.weight=140-i*10;perf.reps=1;for(const set of perf.sets){set.w=perf.weight;set.r=1;set.rir=0;set.rirReported=true;}}return e;}));clock+=6*day;
 const recovery=await advance();assert.equal(recovery.insertedRecovery,true);assert.equal(p.nextEngine.program.phase,'recovery');assert.equal(c.nextEngineCycle.autoCoach.round,1);
 await assert.rejects(run('advance_cycle',{cycle:c,activeProgram:p,history:s.history}),e=>['NEXT_CYCLE_NOT_READY','NEXT_CYCLE_RECOVERY_NOT_READY'].includes(e.code));
 logBlock();const resumed=await advance();assert.ok(resumed.continuation);assert.equal(c.nextEngineCycle.autoCoach.round,2);assert.equal(p.nextEngine.program.phase,'hypertrophy_accumulation');assert.equal(s.cycles[0].done,true);
 console.log('PASS terminal recovery: repeated favorable completed workouts exit recovery into round 2, no duplicate recovery or history loss');
 const focused=await run('cycle',{templateId:'auto_coach',config:{...config,goal:'both',experience:'advanced',split:'upper_lower',days:4,session:'s120',focus:{biceps:2,triceps:2},strengthPreferences:preference},seed:14001});
 restore({saved:focused.blocks,cycles:[focused.cycle],pinnedId:focused.blocks[0].id,history:[]});
 logBlock({failOne:true});const selective=await advance();const muscle=selective.analysis.athleteResponse.muscles;
 const reduced=Object.keys(muscle).filter(id=>muscle[id].doseScale<1);
 console.log('Observed selective fatigue',JSON.stringify({classification:selective.analysis.classification,recovery:selective.analysis.recovery.status,reduced,muscles:Object.fromEntries(Object.entries(muscle).map(([k,v])=>[k,[v.doseScale,v.sampleCount,v.fatiguePressure]]))}));
 assert.ok(reduced.length&&reduced.length<Object.keys(muscle).length);assert.equal(selective.insertedRecovery,false);
 const adapted=p.nextEngine.request;const unlearned={...adapted,preferences:{...adapted.preferences}};delete unlearned.preferences.athleteResponse;
 const priorById=new Map(createMusclePrescriptions(normalizeRequest(unlearned),p.nextEngine.program.phase).map(r=>[r.muscle,r]));
 const actual=createMusclePrescriptions(normalizeRequest(adapted),p.nextEngine.program.phase);
 assert.ok(actual.some(r=>reduced.includes(r.muscle)&&r.preferred<priorById.get(r.muscle).preferred));
 for(const r of actual){const prior=priorById.get(r.muscle);assert.equal(r.minimum,prior.minimum);assert.equal(r.priority,prior.priority);if(!reduced.includes(r.muscle))assert.equal(r.preferred,prior.preferred);}
 assert.equal(auditShellVolume(p,EXERCISES).issues.length,0);assert.equal(p.config.split,'upper_lower');
 console.log('PASS individualized volume: repeated local failures reduce only evidenced preferred doses, preserve muscle floors/priorities, do not uniformly cut volume or change split');

 const app=fs.readFileSync(new URL('../modules/App.js',import.meta.url),'utf8');assert.match(app,/isAutoCoach \? advanced\.continuation : await runGeneration\('cycle'/);assert.match(app,/persistAppStore\(\{saved:transaction\.saved,cycles:transaction\.cycles,pinnedId:transaction\.pinnedId\}\)/);
 console.log('PASS app source wiring: coached successor used without fresh generation; shared store transaction includes saved/cycles/pin');
}finally{client.dispose();}
