// Planner Phase 4.10 (G91, G92, G19, G82): Texas Method limits its recovery
// and intensity days to 6 and 8 exercises. A barbell permission above that
// day's exercise limit is a ceiling, not required work, so the plan builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const BASE={name:'Texas',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:90,
    equipment:['barbell','bench','rack','dumbbell','machine','cable'],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:true,automaticPairing:'none',strengthStyle:'top_backoff',split:'texas',count:3,
    phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]};
for(const [id,barbellCap] of [['G91',7],['G19',12]])
test(id+': Texas Method with a barbell limit of '+barbellCap+' builds',{timeout:300000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const r=JSON.parse(await e.call('createPlanFromChoices',JSON.stringify({...BASE,barbellCap}))).result;
    assert.equal(r.status,'transaction_committed',JSON.stringify(r).slice(0,300));
    const s=JSON.parse(await e.call('read','null')).result;
    assert.ok(s.view.plan.weeks[0].sessions[1].exercises.length<=6,'the recovery day keeps its 6-exercise limit');
});
