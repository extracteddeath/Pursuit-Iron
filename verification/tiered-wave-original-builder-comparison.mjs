import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {normalizeBuilderChoices,editBuilderTopology} from '../rewrite-engine/browser-builder-choices.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {planAutomaticCycle} from '../rewrite-engine/automatic-intent.mjs';
import {FULL_BODY_PATTERN_ROTATION} from '../rewrite-engine/automatic-topologies.mjs';

const baseline='67c9649eeedab6e8d65bc219365061b60f61c1b6';
const root=resolve(process.argv[2]);
assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),baseline);
const original=await import(pathToFileURL(resolve(root,'modules/engine-api.js')));
const {config,ids}=await import(pathToFileURL(resolve(root,'verification/m265-generation-fixture.mjs')));
const equipment=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'];
for(const [scheme,frequency] of [['rippler',4],['jt',4],['gzclp',4],['strength_fb',3],['sbd_power',3],['sbd_power',4],['academy_prep',3],['academy_prep',4],...[2,3,4,5,6].map(n=>['full_body_patterns',n]),['upper_lower_alt',3]]){
const base=editBuilderTopology({name:scheme+' comparison',operation:'create_program',goal:'manual',experience:'intermediate',
    volumeApproach:'balanced',split:'upper_lower',count:4,minutes:120,barbellCap:2,equipment,
    musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:false,
    strengthStyle:'straight_curve',phases:[{phase:'hypertrophy_accumulation',weeks:scheme==='upper_lower_alt'?4:3}],anchors:[],excludedExerciseIds:[]},scheme,frequency);
const snapshot=structuredClone(base),weekCount=base.phases[0].weeks,dayCount=base.count;
const summarize=rows=>({sets:rows.reduce((n,e)=>n+e.sets,0),
    strength:rows.filter(e=>e.role?.endsWith('_strength')).map(e=>[e.id,e.sets,e.reps]),
    hypertrophySets:rows.filter(e=>e.role?.startsWith('hypertrophy_')).reduce((n,e)=>n+e.sets,0),
    singleSetExercises:rows.filter(e=>e.sets===1).map(e=>e.id)});
for(const minutes of [120,90]){
    const selected={...base,minutes};
    const normalized=normalizeBuilderChoices(selected);assert.equal(normalized.status,'builder_ready');
    const rewrite=planAutomaticCycle({...normalized.input,catalog:EXERCISES});
    if(['sbd_power','academy_prep','full_body_patterns','upper_lower_alt'].includes(scheme))assert.equal(rewrite.status,'cycle_constructed_for_review',JSON.stringify({frequency,minutes,reason:rewrite.reason,detail:rewrite.detail}));
    if(rewrite.status!=='cycle_constructed_for_review'){
        console.log('TIERED_WAVE_REWRITE_COMPARISON_REFUSAL',JSON.stringify({scheme,minutes,reason:rewrite.reason,detail:rewrite.detail}));
    }
    const rewritten=rewrite.status==='cycle_constructed_for_review'?rewrite.proposal.weeks.map(w=>{
        assert.equal(w.audit.status,'pass');
        assert.ok(w.audit.days.every(d=>d.seconds<=minutes*60));
        assert.equal(w.sessions.length,dayCount);
        if(scheme==='sbd_power'){
            const expected=['back_squat','barbell_bench','conventional_deadlift','barbell_bench'];
            w.sessions.forEach((d,i)=>{
                assert.deepEqual(d.exercises.filter(e=>e.prescription.role.endsWith('_strength')).map(e=>[e.exerciseId,e.sets,e.prescription.role]),[[expected[i],i===3?3:4,i===3?'secondary_strength':'primary_strength']]);
                assert.ok(d.exercises.some(e=>e.prescription.role.startsWith('hypertrophy_')));
                assert.ok(d.exercises.every(e=>e.sets>=2));
            });
        }else if(scheme==='full_body_patterns'){
            w.sessions.forEach((d,i)=>{
                assert.ok(FULL_BODY_PATTERN_ROTATION[i].every(pattern=>d.exercises.some(e=>{
                    const ex=EXERCISES.find(x=>x.id===e.exerciseId);
                    return e.sets>=2&&ex?.flags.compound&&(ex.movementFamily===pattern||pattern==='leg_press'&&ex.movementFamily==='squat');
                })));
                assert.ok(d.exercises.every(e=>e.sets>=2));
            });
        }else if(scheme==='upper_lower_alt'){
            assert.deepEqual(w.sessions.map(d=>d.intent),w.weekInBlock%2?['upper','lower','upper']:['lower','upper','lower']);
            assert.ok(w.sessions.every(d=>d.exercises.every(e=>e.sets>=2)));
        }else if(scheme==='academy_prep'){
            w.sessions.forEach((d,i)=>{
                assert.deepEqual(d.exercises.filter(e=>e.prescription.role.endsWith('_strength')).map(e=>[e.exerciseId,e.sets,e.prescription.role]).sort(),
                    base.anchors.filter(a=>a.dayId===d.dayId).map(a=>[a.exerciseId,a.sets,a.role]).sort());
                assert.ok(d.exercises.some(e=>e.prescription.role.startsWith('hypertrophy_')));
                assert.ok(d.exercises.every(e=>e.sets>=2));
            });
        }else assert.ok(w.sessions.every(d=>d.exercises.filter(e=>scheme==='strength_fb'?e.prescription.role.endsWith('_strength'):e.prescription.percentageProtocol?.scheme===scheme).length===2));
        return w.sessions.map(day=>summarize(day.exercises.map(e=>({id:e.exerciseId,sets:e.sets,reps:e.prescription.reps,role:e.prescription.role}))));
    }):null;
    const oldConfig={...config,name:selected.name,split:scheme,goal:['full_body_patterns','upper_lower_alt'].includes(scheme)?'hypertrophy':'strength',days:dayCount,weeks:weekCount,session:minutes===120?'s120':'s90',
        experience:selected.experience,volumeApproach:'standard',barbellCap:selected.barbellCap,deload:false,
        noBodyweight:true,noSupersets:true,equipment:equipment.map(e=>e==='leg_press'?'legpress':e)};
    let program;
    try{
        program=original.generateNextProgramForShell({config:oldConfig,banned:[],legacyExercises:original.EXERCISES,
            seed:265265,makeId:ids(scheme+'-'+frequency+'-read-only-'+minutes)}).program;
    }catch(error){
        if(!(error instanceof original.NextShellAdapterError))throw error;
        console.log('TIERED_WAVE_ORIGINAL_CONSTRUCTION_REFUSAL',JSON.stringify({scheme,frequency,baseline,minutes,reason:error.message,code:error.code,rewritten,comparisonComplete:false}));
    }
    if(program){
        assert.equal(program.days.length,dayCount);
        const weeks=Array.from({length:weekCount},(_,i)=>program.days.map(day=>summarize(day.exercises.map((id,slot)=>{
            const cell=original.getNextShellCell(program,day,slot,i+1);
            assert.ok(Number.isInteger(cell.sets)&&cell.sets>=0);
            return {id:original.nextExerciseIdForShellExercise(original.EX_BY_ID[id])??id,sets:cell.sets,reps:cell.reps,role:cell.role};
        }))));
        const totals=w=>w?.map(days=>days.reduce((n,d)=>n+d.sets,0))??null;
        console.log('TIERED_WAVE_ORIGINAL_BUILDER_COMPARISON',JSON.stringify({scheme,frequency,baseline,seed:265265,minutes,
            originalDayIntents:program.days.map(d=>d.focus),rewriteDayIntents:normalized.input.days.map(d=>d.intent),
            rewriteWeeklyIntents:rewrite.proposal?.weeks.map(w=>w.sessions.map(s=>s.intent)),
            originalWeeklySets:totals(weeks),rewriteWeeklySets:totals(rewritten),
            original:weeks,rewritten,comparisonComplete:!!rewritten,
            equalDailySets:!!rewritten&&weeks.every((w,i)=>w.every((d,j)=>d.sets===rewritten[i][j].sets)),
            rewriteMaximumMinutes:rewritten?Math.max(...rewrite.proposal.weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60:null}));
    }
}
assert.deepEqual(base,snapshot);

}

// Separate explicit advanced/high-volume sensitivity review. The ordinary
// balanced profile is unchanged; no blanket increase based on frequency.
// Report direct muscle dose and workload, not a claim of matched fatigue.
for(const frequency of [5,6])for(const minutes of [90,120]){
    const profiles=[];
    for(const volumeApproach of ['balanced','high_volume']){
        const q=editBuilderTopology({name:'Full Body Patterns quality',operation:'create_program',goal:'manual',experience:'advanced',
            volumeApproach,split:'upper_lower',count:4,minutes,barbellCap:2,equipment,musclePriorities:{},
            allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:false,
            strengthStyle:'straight_curve',phases:[{phase:'hypertrophy_accumulation',weeks:3}],anchors:[],excludedExerciseIds:[]},'full_body_patterns',frequency);
        const n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready');
        const result=planAutomaticCycle({...n.input,catalog:EXERCISES});
        if(result.status!=='cycle_constructed_for_review'){profiles.push({volumeApproach,status:result.status,reason:result.reason,detail:result.detail});continue;}
        const weeks=result.proposal.weeks;
        assert.ok(weeks.every(w=>w.audit.status==='pass'&&w.audit.days.every(d=>d.seconds<=minutes*60)&&w.sessions.every(s=>s.exercises.every(e=>e.sets>=2))));
        profiles.push({volumeApproach,status:result.status,weeklySets:weeks.map(w=>w.audit.workingSets),
            directDose:weeks.map(w=>Object.fromEntries(w.audit.ledgers.filter(l=>l.id.startsWith('direct.')).map(l=>[l.id.slice(7),l.actual/1000]))),
            maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60});
    }
    console.log('M3E_FULL_BODY_PATTERNS_VOLUME_QUALITY '+JSON.stringify({frequency,minutes,profiles}));
}
