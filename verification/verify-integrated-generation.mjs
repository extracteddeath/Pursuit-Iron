// Integrated read-only acceptance runner. Execute only on a complete local
// checkout; does not edit goldens, release manifests or the repository.
// node verify_generation_candidates.mjs CHECKOUT [OUTPUT.json]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const root=path.resolve(process.argv[2]??'.');
const from=p=>import(pathToFileURL(path.join(root,p)).href);
const [api,volume,db,pres,recovery,topology,cycleRuntime,rank,arbiter]=await Promise.all([
 from('modules/engine-api.js'),from('modules/next-engine/volume-repair.js'),
 from('modules/next-engine/exercise-db.js'),from('modules/next-engine/prescription.js'),
 from('modules/next-engine/weekly-recovery.js'),from('modules/next-engine/topology.js'),
 from('modules/next-engine/cycle-runtime-adapter.js'),from('modules/next-engine/realizer-ranking.js'),from('modules/next-engine/arbiter.js')]);
const fixtures=JSON.parse(fs.readFileSync(path.join(root,'verification/m205-generation-parity-results.json'),'utf8')).rows;
assert.equal(fixtures.length,13,'Expected certified B1061 fixtures');
const rows=[], failures=[];
const cases=fixtures.flatMap((row,index)=>[row.seed,row.seed+50000].map(seed=>({index,row,seed})));
const matrix=process.argv.includes('--matrix');
const balanced=process.argv.includes('--balanced');
if(matrix){
 const baseline=fixtures[0].config;
 const experiences=['beginner','intermediate','advanced'], goals=['hypertrophy','strength','both'];
 const sessions=['s20','s40','s60','s90','s120','s120p'];
 let n=0;
 for(const split of topology.SUPPORTED_SPLIT_FAMILIES)for(let days=2;days<=6;days++){
  if(!topology.splitSupportsTrainingDays(split,days))continue;
  if(balanced) {
   // Six duration strata per supported split/day pair, each paired with a rotating
   // experience/goal combination. Across the suite every duration, experience and goal appears; this is not a full cross-product.
   const pair=n/6;
   for(let k=0;k<sessions.length;k++){
    const experience=experiences[(k+pair)%3], goal=goals[(Math.floor(k/3)+pair+k)%3], session=sessions[k];
    const config={...structuredClone(baseline),split,days,experience,goal,session};
    cases.push({index:13+n,row:{config,label:`matrix-${split}-${days}-${experience}-${goal}-${session}`},seed:900000+n++});
   }
  }else{
  for(const experience of experiences)for(const goal of goals){
   const config={...structuredClone(baseline),split,days,experience,goal,session:'s90'};
   cases.push({index:13+n,row:{config,label:`matrix-${split}-${days}-${experience}-${goal}-s90`},seed:900000+n++});
  }
  // Duration and restricted-equipment stress cases are intentionally recorded
  // as failures/rejections for review rather than silently discarded.
  for(const session of sessions)for(const mode of ['full','restricted']){
   const config={...structuredClone(baseline),split,days,experience:'intermediate',goal:'both',session,
    ...(mode==='restricted'?{equipment:['dumbbell','bench','bands'],barbellCap:0,noSupersets:true,noBodyweight:true}:{})};
   cases.push({index:13+n,row:{config,label:`matrix-${split}-${days}-${session}-${mode}`},seed:900000+n++});
  }
  }
 }
}
const limitArg=process.argv.find(x=>x.startsWith('--limit='));
const limit=limitArg?Number(limitArg.split('=')[1]):cases.length;
assert.ok(Number.isSafeInteger(limit)&&limit>0,'--limit must be a positive integer');
const shardArg=process.argv.find(x=>x.startsWith('--shard='));
const [shard,shards]=shardArg?shardArg.split('=')[1].split('/').map(Number):[0,1];
assert.ok(Number.isInteger(shard)&&Number.isInteger(shards)&&shards>0&&shard>=0&&shard<shards);
const caseArg=process.argv.find(x=>x.startsWith('--case-indices='));
const caseIndices=caseArg?new Set(caseArg.split('=')[1].split(',').map(Number)):null;
const selected=cases.slice(0,limit).filter((c,i)=>i%shards===shard&&(!caseIndices||caseIndices.has(c.index)));
assert.ok(selected.length>0,'No program cases selected');
function auditExecutableWeeks(program,nextProgram,request){
   const count=Number(program.config?.weeks??program.weeks);
   assert.ok(Number.isInteger(count)&&count>0,'Invalid work-week count');
   assert.equal(nextProgram.audit.result,'pass','Base generation audit');
   const exerciseMap=db.createExerciseMap(request.customExercises);
   const phases=new Set(['strength_accumulation','intensification','peak','mixed_accumulation']);
   const workWeeks=[];
   for(let week=1;week<=count;week++){
    const v=volume.captureShellVolumeSnapshot(program,week,api.shell.EXERCISES);
    assert.ok(v&&!v.missing,`Missing executable week ${week}`);
    assert.equal(v.sessions.length,request.schedule.days.length,`Week ${week}: session count mismatch`);
    assert.deepEqual(v.sessions.map(s=>s.day).sort(),request.schedule.days.map(s=>s.day).sort(),`Week ${week}: selected weekdays changed`);
    const all=v.sessions.flatMap(s=>s.exercises);
    assert.ok(all.length>0,`Week ${week}: empty prescription`);
    const weeklyAudit=arbiter.auditProgram({...nextProgram,sessions:v.sessions,events:v.events,muscleLedger:v.muscleLedger},request);
    assert.equal(weeklyAudit.result,'pass',`Week ${week} audit: ${weeklyAudit.findings.filter(f=>['critical','major'].includes(f.severity)).map(f=>f.code+': '+f.message).join('; ')}`);
    for(const s of v.sessions){
     assert.ok(Number.isFinite(s.estimatedMinutes)&&s.estimatedMinutes<=s.maxMinutes+.001,`Week ${week}: ${s.name} exceeds cap`);
     assert.equal(new Set(s.exercises.map(e=>e.exerciseId)).size,s.exercises.length,`Week ${week}: duplicate identity`);
     assert.ok(s.exercises.length>0,`Week ${week}: empty session`);
     const day=request.schedule.days.find(d=>d.day===s.day);
     assert.ok(s.exercises.filter(e=>exerciseMap.get(e.exerciseId)?.flags.barbell).length<=(day.maxBarbellMovements??request.restrictions.maxBarbellMovementsPerDay),`Week ${week}: barbell cap`);
     for(const e of s.exercises){
      assert.ok(exerciseMap.has(e.exerciseId),`Week ${week}: unknown exercise`);
      assert.ok(rank.equipmentEligible(exerciseMap.get(e.exerciseId),s,request)&&!request.preferences.avoidedExercises?.includes(e.exerciseId),`Week ${week}: ineligible ${e.exerciseId}`);
      const p=e.prescription;
      assert.ok(Array.isArray(p?.reps)&&p.reps.length===2&&p.reps.every(Number.isFinite)&&p.reps[0]>=1&&p.reps[1]>=p.reps[0],`Week ${week}: invalid rep prescription`);
      assert.ok(Array.isArray(p?.rir)&&p.rir.length===2&&p.rir.every(Number.isFinite)&&p.rir[0]>=0&&p.rir[1]>=p.rir[0],`Week ${week}: invalid effort prescription`);
      assert.ok(Number.isFinite(p.restSeconds)&&p.restSeconds>=0,`Week ${week}: invalid rest`);
      if(['primary_strength','secondary_strength'].includes(e.role))assert.ok(!e.advancedTechnique,`Week ${week}: strength amplifier`);
      assert.ok(Number.isInteger(e.sets)&&e.sets>0,`Week ${week}: invalid set count`);
      assert.ok(e.sets<=(e.workingSetCap??Infinity),`Week ${week}: explicit exercise cap exceeded`);
     }
    }
    const frequencies={};
    if(phases.has(nextProgram.phase)) for(const lift of ['bench_press','back_squat','deadlift','overhead_press']){
     const min=request.goal.liftFrequency?.[lift]??0;
     const n=v.sessions.filter(s=>s.exercises.some(e=>['primary_strength','secondary_strength'].includes(e.role)&&(exerciseMap.get(e.exerciseId)?.liftSpecificity?.[lift]??0)>.45)).length;
     frequencies[lift]=n;assert.ok(n>=min,`Week ${week}: ${lift} ${n}/${min} required practice`);
    }
    if(nextProgram.phase==='mixed_accumulation'&&request.goal.type==='mixed') {
     const wanted=Object.keys(request.goal.liftPriorities??{}).filter(lift=>request.goal.liftPriorities[lift]!=='maintenance');
     if(wanted.length)assert.ok(all.some(e=>['primary_strength','secondary_strength'].includes(e.role)&&e.sets>=2&&e.prescription.restSeconds>=180&&!e.advancedTechnique&&exerciseMap.get(e.exerciseId)?.flags.compound&&wanted.some(lift=>(exerciseMap.get(e.exerciseId)?.liftSpecificity?.[lift]??0)>.45)),`Week ${week}: mixed goal lacks dedicated strength practice`);
    }
    workWeeks.push({week,audit:weeklyAudit,sets:all.reduce((n,e)=>n+e.sets,0),regions:v.regions,muscleLedger:v.muscleLedger,frequencies,
     recovery:recovery.assessWeeklyRecovery(v.sessions,request),
     sessions:v.sessions.map(s=>({day:s.day,intent:s.intent,minutes:s.estimatedMinutes,maxMinutes:s.maxMinutes,exercises:s.exercises.map(e=>({exerciseId:e.exerciseId,sets:e.sets,role:e.role,prescription:e.prescription,advancedTechnique:e.advancedTechnique??null}))}))});
   }
   return workWeeks;
}
// Real fixed-split cycle previews use the existing production entry point.
// Keep the smoke set explicit; the larger matrix still needs execution and review.
const cycleCases = [0,2,3,4,7].map(index=>({index,row:fixtures[index],adaptive:false}));
if(process.argv.includes('--cycle-matrix')) {
 cycleCases.length=0;
 let n=0;
 for(const split of topology.SUPPORTED_SPLIT_FAMILIES){
  const valid=[2,3,4,5,6].filter(days=>topology.splitSupportsTrainingDays(split,days));
  if(!valid.length)continue;
  const days=valid[Math.floor(valid.length/2)];
  for(const adaptive of [false,true]){
   const experience=['beginner','intermediate','advanced'][n%3];
   const config={...structuredClone(fixtures[0].config),split,days,experience,session:['s60','s90','s120'][n%3],goal:'both'};
   cycleCases.push({index:100+n,row:{config,label:`${split}-${days}-${experience}-${config.session}-${adaptive?'adaptive':'fixed'}`,seed:710000+n},adaptive}); n++;
  }
 }
}
const cycleArg=process.argv.find(x=>x.startsWith('--cycle-indices='));
const cycleIndices=cycleArg?new Set(cycleArg.split('=')[1].split(',').map(Number)):null;
const selectedCycles=cycleCases.filter((c,i)=>i%shards===shard&&(!cycleIndices||cycleIndices.has(c.index)));
if(process.argv.includes('--cycles'))assert.ok(selectedCycles.length,'No cycles selected');
const cycleRows=[],cycleFailures=[];
const originalNow=Date.now;
Date.now=()=>Date.parse('2026-11-27T12:00:00Z');
try {
 if(!process.argv.includes('--cycles-only'))for(const {index,row,seed} of selected){
  const label=`${index}:${row.label}:${seed}`;
  try{
   const config=structuredClone(row.config), before=JSON.stringify(config);
   const result=api.generateNextProgramForShell({config,legacyExercises:api.shell.EXERCISES,seed,makeId:()=>`generation-audit-${index}-${seed}`});
   assert.equal(JSON.stringify(config),before,'Mutation of caller config');
   const {program,nextProgram}=result;
   const request=pres.normalizeRequest(result.request);
   assert.equal(nextProgram.audit.result,'pass','Base generation audit');
   assert.equal(nextProgram.split.family,config.split,'Requested split changed');
   const workWeeks=auditExecutableWeeks(program,nextProgram,request);
   const publicAudit=volume.auditShellVolume(program,api.shell.EXERCISES);
   rows.push({label,config,phase:nextProgram.phase,split:nextProgram.split.family,workWeeks:process.argv.includes('--compact')?workWeeks.map(w=>({week:w.week,sets:w.sets,audit:w.audit,recovery:w.recovery,regions:w.regions,frequencies:w.frequencies,minutes:w.sessions.map(s=>s.minutes)})):workWeeks,publicIssues:publicAudit.issues,targets:pres.createMusclePrescriptions(request,nextProgram.phase),audit:nextProgram.audit});
   console.log('PASS',label);
  }catch(error){failures.push({label,config:row.config,code:error?.code??null,recovery:error?.recovery??null,details:error?.details??null,error:String(error?.stack??error)});console.error('FAIL',label,error?.message);}
 }
 if(process.argv.includes('--cycles'))for(const {index,row,adaptive} of selectedCycles){
  const label=`cycle-${index}:${row.label}`;
  try {
   const config={...structuredClone(row.config),goal:'both',equipment:[...new Set([...row.config.equipment,'inclinebench'])]};
   const before=JSON.stringify(config);let id=0;
   const blocks=[{phase:'hypertrophy_accumulation',weeks:3},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}];
   const result=cycleRuntime.generateNextCycleForShell({templateId:'custom',config,blocks,
      legacyExercises:api.shell.EXERCISES,seed:row.seed,makeId:()=>`generation-cycle-${index}-${++id}`,
      adaptBetweenBlocks:true,adaptTrainingSplit:adaptive});
   assert.equal(JSON.stringify(config),before,'Cycle mutated caller config');
   assert.equal(result.blocks?.length,blocks.length,'Missing cycle phase');
   const phases=result.blocks.map((program,i)=>{
    const next=program.nextEngine.program,request=pres.normalizeRequest(program.nextEngine.request);
    assert.equal(next.phase,blocks[i].phase,'Unexpected phase');
    if(!adaptive)assert.equal(next.split.family,config.split,'Locked split changed');
    assert.equal(next.sessions.length,config.days,'Unrequested session count change');
    assert.ok(topology.splitSupportsTrainingDays(next.split.family,config.days),'Unsupported adaptive split/day pairing');
    const weeks=auditExecutableWeeks(program,next,request);
    assert.equal(weeks.length,blocks[i].weeks,'Wrong phase duration');
    return {phase:next.phase,split:next.split.family,weeks:process.argv.includes('--compact')?weeks.map(w=>({week:w.week,sets:w.sets,audit:w.audit,regions:w.regions,frequencies:w.frequencies,minutes:w.sessions.map(s=>s.minutes),recovery:w.recovery})):weeks,publicIssues:volume.auditShellVolume(program,api.shell.EXERCISES).issues};
   });
   cycleRows.push({label,config,adaptive,phases});console.log('PASS',label);
  }catch(error){cycleFailures.push({label,config:row.config,adaptive,code:error?.code??null,details:error?.details??null,error:String(error?.stack??error)});console.error('FAIL',label,error?.message);}
 }
}finally{Date.now=originalNow;}
const report={kind:matrix?'expanded-executable-audit':'baseline-fixture-executable-audit',cases:process.argv.includes('--cycles-only')?0:selected.length,passed:rows.length,failed:failures.length,rows,failures,cycleCases:process.argv.includes('--cycles')?selectedCycles.length:0,cyclePassed:cycleRows.length,cycleFailed:cycleFailures.length,cycleRows,cycleFailures,scope:limitArg?'limited_smoke':'selected_matrix'};
const output=process.argv.slice(3).find(x=>!x.startsWith('--'));
if(output)fs.writeFileSync(output,JSON.stringify(report,null,2));
console.log(JSON.stringify({cases:report.cases,passed:report.passed,failed:report.failed,cyclePassed:report.cyclePassed,cycleFailed:report.cycleFailed,scope:report.scope}));
if(failures.length||cycleFailures.length)process.exitCode=1;
