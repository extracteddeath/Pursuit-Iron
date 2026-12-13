import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {normalizeBuilderChoices,editBuilderTopology} from '../rewrite-engine/browser-builder-choices.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {planAutomaticCycle} from '../rewrite-engine/automatic-intent.mjs';

const baseline='67c9649eeedab6e8d65bc219365061b60f61c1b6';
const root=resolve(process.argv[2]);
assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),baseline);
const original=await import(pathToFileURL(resolve(root,'modules/engine-api.js')));
const {config,ids}=await import(pathToFileURL(resolve(root,'verification/m265-generation-fixture.mjs')));
const equipment=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'];
const selected=editBuilderTopology({name:'PHUL comparison',operation:'create_program',goal:'manual',experience:'intermediate',
    volumeApproach:'balanced',split:'upper_lower',count:4,minutes:90,barbellCap:2,equipment,
    musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,
    strengthStyle:'top_backoff',phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]},'phul',4);
const normalized=normalizeBuilderChoices(selected);assert.equal(normalized.status,'builder_ready');
const rewrite=planAutomaticCycle({...normalized.input,catalog:EXERCISES});
assert.equal(rewrite.status,'cycle_constructed_for_review');
const summary=rows=>({sets:rows.reduce((n,e)=>n+e.sets,0),
    strength:rows.filter(e=>e.role?.endsWith('_strength')).map(e=>[e.id,e.sets,e.reps]),
    hypertrophySets:rows.filter(e=>e.role?.startsWith('hypertrophy_')).reduce((n,e)=>n+e.sets,0)});
const rewritten=rewrite.proposal.weeks.map(w=>w.sessions.map(day=>summary(day.exercises.map(e=>({
    id:e.exerciseId,sets:e.sets,reps:e.prescription.reps,role:e.prescription.role})))));
const oldConfig={...config,name:selected.name,split:'phul',goal:'both',days:selected.count,weeks:4,session:'s90',
    experience:selected.experience,volumeApproach:'standard',barbellCap:selected.barbellCap,deload:false,
    noBodyweight:true,noSupersets:true,equipment:equipment.map(e=>e==='leg_press'?'legpress':e)};
let program;
try{
    program=original.generateNextProgramForShell({config:oldConfig,banned:[],legacyExercises:original.EXERCISES,
        seed:265265,makeId:ids('phul-read-only')}).program;
}catch(error){
    if(!(error instanceof original.NextShellAdapterError))throw error;
    console.log('PHUL_ORIGINAL_CONSTRUCTION_REFUSAL',JSON.stringify({baseline,reason:error.message,
        code:error.code,rewritten,comparisonComplete:false}));
}
if(program){
    assert.equal(program.days.length,4);
    const weeks=Array.from({length:4},(_,i)=>program.days.map(day=>summary(day.exercises.map((id,slot)=>{
        const cell=original.getNextShellCell(program,day,slot,i+1);
        assert.ok(Number.isInteger(cell.sets)&&cell.sets>=0);
        return {id:original.nextExerciseIdForShellExercise(original.EX_BY_ID[id])??id,sets:cell.sets,reps:cell.reps,role:cell.role};
    }))));
    console.log('PHUL_ORIGINAL_BUILDER_COMPARISON',JSON.stringify({baseline,seed:265265,dayNames:program.days.map(d=>d.label),dayIntents:program.days.map(d=>d.focus),
        original:weeks,rewritten,equalDailySets:weeks.every((w,i)=>w.every((d,j)=>d.sets===rewritten[i][j].sets))}));
}

const edited=structuredClone(selected);
edited.anchors.find(a=>a.exerciseId==='barbell_row').sets=2;
const editInput=normalizeBuilderChoices(edited);
assert.equal(editInput.status,'builder_ready');
const editResult=planAutomaticCycle({...editInput.input,catalog:EXERCISES});
assert.equal(editResult.status,'cycle_constructed_for_review',editResult.reason);
for(const week of editResult.proposal.weeks){
    assert.equal(week.audit.status,'pass');
    assert.equal(week.sessions[0].exercises.find(e=>e.exerciseId==='barbell_row').sets,2);
    assert.ok(week.sessions.slice(2).every(d=>d.exercises.every(e=>e.prescription.role.startsWith('hypertrophy_'))));
}
assert.equal(selected.anchors.find(a=>a.exerciseId==='barbell_row').sets,3);

// Repeat both constructors with one shared preference edit. The original
// session band also has a lower bound; the rewrite uses the upper time cap.
const longer=normalizeBuilderChoices({...selected,minutes:120});
const larger=planAutomaticCycle({...longer.input,catalog:EXERCISES});
assert.equal(larger.status,'cycle_constructed_for_review',larger.reason);
const longerOriginal=original.generateNextProgramForShell({config:{...oldConfig,session:'s120'},
    banned:[],legacyExercises:original.EXERCISES,seed:265265,makeId:ids('phul-120')}).program;
assert.deepEqual(longerOriginal.days.map(d=>d.focus),['upper','lower','upper','lower']);
const editedOriginalSets=Array.from({length:4},(_,i)=>longerOriginal.days.reduce((n,d)=>
    n+d.exercises.reduce((total,id,slot)=>total+original.getNextShellCell(longerOriginal,d,slot,i+1).sets,0),0));
console.log('PHUL_PREFERENCE_EDIT_COMPARISON',JSON.stringify({minutes:120,originalWeeklySets:editedOriginalSets,
    rewriteWeeklySets:larger.proposal.weeks.map(w=>w.audit.workingSets),independentAnchorEditSets:2,originalDraftAnchorSets:3}));
