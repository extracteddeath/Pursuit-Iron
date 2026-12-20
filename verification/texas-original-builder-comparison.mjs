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
const base=editBuilderTopology({name:'Texas comparison',operation:'create_cycle',goal:'manual',experience:'intermediate',
    volumeApproach:'balanced',split:'upper_lower',count:4,minutes:120,barbellCap:2,equipment,
    musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:false,
    strengthStyle:'straight_curve',phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:['conventional_deadlift','barbell_ohp']},'texas',3);
base.phases.push({...base.phases[0]});
const snapshot=structuredClone(base);
const summarize=rows=>({sets:rows.reduce((n,e)=>n+e.sets,0),
    strength:rows.filter(e=>e.role?.endsWith('_strength')).map(e=>[e.id,e.sets,e.reps]),
    hypertrophySets:rows.filter(e=>e.role?.startsWith('hypertrophy_')).reduce((n,e)=>n+e.sets,0),
    singleSetExercises:rows.filter(e=>e.sets===1).map(e=>e.id)});
for(const minutes of [120,90]){
    const selected={...base,minutes};
    const normalized=normalizeBuilderChoices(selected);assert.equal(normalized.status,'builder_ready');
    const rewrite=planAutomaticCycle({...normalized.input,catalog:EXERCISES});
    if(rewrite.status!=='cycle_constructed_for_review'){
        console.log('TEXAS_REWRITE_COMPARISON_REFUSAL',JSON.stringify({minutes,reason:rewrite.reason}));
    }
    const rewritten=rewrite.status==='cycle_constructed_for_review'?rewrite.proposal.weeks.map(w=>{
        assert.equal(w.audit.status,'pass');
        assert.ok(w.audit.days.every(d=>d.seconds<=minutes*60));
        assert.equal(w.sessions.length,3);
        assert.ok(w.sessions.every(d=>d.exercises.filter(e=>e.prescription.role==='primary_strength'&&e.prescription.percentageProtocol?.scheme==='texas').length===2));
        return w.sessions.map(day=>summarize(day.exercises.map(e=>({id:e.exerciseId,sets:e.sets,reps:e.prescription.reps,role:e.prescription.role}))));
    }):null;
    const oldConfig={...config,name:selected.name,split:'texas',goal:'strength',days:3,weeks:2,session:minutes===120?'s120':'s90',
        experience:selected.experience,volumeApproach:'standard',barbellCap:selected.barbellCap,deload:false,
        noBodyweight:true,noSupersets:true,equipment:equipment.map(e=>e==='leg_press'?'legpress':e)};
    let program;
    try{
        program=original.generateNextProgramForShell({config:oldConfig,banned:original.EXERCISES.filter(e=>['conventional_deadlift','barbell_ohp','deadlift','ohp'].includes(original.nextExerciseIdForShellExercise(e)??e.id)).map(e=>e.id),legacyExercises:original.EXERCISES,
            seed:265265,makeId:ids('texas-read-only-'+minutes)}).program;
    }catch(error){
        if(!(error instanceof original.NextShellAdapterError))throw error;
        console.log('TEXAS_ORIGINAL_CONSTRUCTION_REFUSAL',JSON.stringify({baseline,minutes,reason:error.message,code:error.code,rewritten,comparisonComplete:false}));
    }
    if(program){
        assert.equal(program.days.length,3);
        const weeks=Array.from({length:2},(_,i)=>program.days.map(day=>summarize(day.exercises.map((id,slot)=>{
            const cell=original.getNextShellCell(program,day,slot,i+1);
            assert.ok(Number.isInteger(cell.sets)&&cell.sets>=0);
            return {id:original.nextExerciseIdForShellExercise(original.EX_BY_ID[id])??id,sets:cell.sets,reps:cell.reps,role:cell.role};
        }))));
        const totals=w=>w?.map(days=>days.reduce((n,d)=>n+d.sets,0))??null;
        console.log('TEXAS_ORIGINAL_BUILDER_COMPARISON',JSON.stringify({baseline,seed:265265,minutes,
            originalDayIntents:program.days.map(d=>d.focus),rewriteDayIntents:normalized.input.days.map(d=>d.intent),
            originalWeeklySets:totals(weeks),rewriteWeeklySets:totals(rewritten),
            original:weeks,rewritten,comparisonComplete:!!rewritten,
            equalDailySets:!!rewritten&&weeks.every((w,i)=>w.every((d,j)=>d.sets===rewritten[i][j].sets)),
            rewriteMaximumMinutes:rewritten?Math.max(...rewrite.proposal.weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60:null}));
    }
}
assert.deepEqual(base,snapshot);
