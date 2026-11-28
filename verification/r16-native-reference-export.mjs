// Offline verification fixture generator, never an Android runtime dependency.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {generateNextCycleForShell,advanceNextCycleForShell,EXERCISES,generateNextProgramForShell,shell,prescribeSets,previewWorkoutTopBackoff,approveWorkoutTopBackoff,loggedWorkoutPerformance,sessionSuggestion,EX_BY_ID} from '../modules/engine-api.js';
import {captureShellVolumeSnapshot,auditShellVolume} from '../modules/next-engine/volume-repair.js';
import {analyzeShellHistoryForNextEngine} from '../modules/next-engine/workout-history-adapter.js';
import {config,ids,completedHistory} from './m265-generation-fixture.mjs';
const destination=process.argv[2];assert.ok(destination);
const preference={bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}};
const profiles=[
 {goal:'strength',experience:'beginner',days:3,split:'full_body',session:'s60',seed:34411},
 {goal:'both',experience:'intermediate',days:2,split:'upper_lower',session:'s40',seed:34415},
 {goal:'both',experience:'advanced',days:5,split:'ulppl',session:'s120',strengthPreferences:preference,focus:{biceps:2,triceps:2,chest:2},seed:34418},
];
function project(p){const a=auditShellVolume(p,EXERCISES);assert.equal(a.issues.length,0,JSON.stringify(a.issues));assert.equal(a.timeIssues.length,0);return {phase:p.nextEngine.program.phase,split:p.config.split,request:p.nextEngine.request,weeks:a.weeks.map((w,i)=>({week:i+1,regionalSets:w.regions,sessions:w.sessions.map(s=>({day:s.day,intent:s.intent,estimatedMinutes:s.estimatedMinutes,maxMinutes:s.maxMinutes,exercises:s.exercises.map(e=>({exerciseId:e.exerciseId,role:e.role,sets:e.sets,prescription:e.prescription,progressionStyle:e.progressionStyle,advancedTechnique:e.advancedTechnique??null}))}))}))};}
const cases=[];
for(const [i,p] of profiles.entries()){
 const {seed,...input}=p;const cfg={...config,...input,equipment:[...config.equipment,'inclinebench']};const built=generateNextCycleForShell({templateId:'auto_coach',config:cfg,seed,legacyExercises:EXERCISES,makeId:ids('reference-'+i)});
 let cycle=built.cycle,active=built.blocks[0],history=[],nextRound;
 for(let k=0;k<5&&!nextRound;k++){
   history.push(...completedHistory(active));const next=advanceNextCycleForShell({cycle,activeProgram:active,history,legacyExercises:EXERCISES,makeId:ids(`reference-${i}-advance-${k}`)});
   if(next.continuation){nextRound=next.continuation;assert.equal(nextRound.cycle.nextEngineCycle.autoCoach.round,2);assert.equal(nextRound.cycle.continuedFrom,cycle.id);}
   else{cycle=next.cycle;active=next.nextProgram;}
 }
 assert.ok(nextRound);cases.push({id:`auto-coach-${i}`,input:cfg,seed,initial:built.blocks.map(project),roundTwo:nextRound.blocks.map(project),workoutCount:history.length,acceptedSplit:built.cycle.nextEngineCycle.baseConfig.split,expected:{round:2,historyPreserved:true,explicitPreferencesPreserved:true,regionalFindings:0}});
}
const strength=JSON.parse(fs.readFileSync(new URL('./m205-generation-parity-results.json',import.meta.url))).rows[6].config;
const {program}=generateNextProgramForShell({config:strength,legacyExercises:EXERCISES,seed:123,makeId:()=> 'reference-mixed'});
const day=program.days.find(d=>d.exercises.some((id,i)=>id==='bb-bench'&&shell.computeCell(program,d,id,i,1).role==='primary_strength'));
const id='bb-bench',slot=day.exercises.indexOf(id),unit='lb',gymId='gym',occurrenceId='reference-issued';
const row={id,slot,sets:prescribeSets(program,day,EX_BY_ID[id],slot,1,unit,{weight:225},null,{},[],true)};
const args={program,day,row,weekIndex:1,unit,occurrenceId,gymId};
const proposal=previewWorkoutTopBackoff(args);assert.ok(proposal);const approved=approveWorkoutTopBackoff(args,proposal);assert.ok(approved);
const performed={...approved,sets:approved.sets.map(r=>r.warm?r:{...r,done:true,auto:false,valueOwner:'user',reps:r.target.decisionTrace.mixedLoad.group==='top'?'3':'5',actualRIR:3})};
const perf=loggedWorkoutPerformance(program,day,[performed],1,unit,{},[],{id:occurrenceId,gymId});
const entry={id:occurrenceId,programId:program.id,dayId:day.id,gymId,weekIndex:1,date:Date.now()-1000,unit,perf};
const suggestion=sessionSuggestion(program,day,slot,{},unit,1,[entry]);assert.equal(suggestion.mixedLoadReview,true);
const nextRow={id,slot,sets:prescribeSets(program,day,EX_BY_ID[id],slot,1,unit,suggestion,null,{},[entry],true)};
const nextProposal=previewWorkoutTopBackoff({...args,row:nextRow,occurrenceId:'reference-next'});assert.ok(nextProposal);
assert.deepEqual(nextProposal.targets.map(t=>[t.weight,t.reps]),[[225,4],[205,4],[205,4],[205,4]]);
const mixed={id:'approved-mixed-load',input:{exerciseId:'barbell_bench',unit,workingLoad:225,sets:4,occurrenceId,gymId},approvedTargets:proposal.targets,logged:perf[id].sets,reviewedTargets:nextProposal.targets,expected:{requiresSeparateApproval:true,noChangeToIssuedWorkout:true,foreignOccurrenceRejected:approveWorkoutTopBackoff({...args,occurrenceId:'foreign'},proposal)===null}};
fs.writeFileSync(destination,JSON.stringify({schemaVersion:1,source:'R16 web engine reference; fictional profiles and training logs; not native acceptance',cases,mixed},null,2)+'\n');
console.log(`PASS exported ${cases.length} real web cycle/rollover references and one approved mixed-load progression reference`);
