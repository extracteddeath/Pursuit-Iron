// Every Builder plan passes the program audit's core rules: each day valid,
// each week at its minimums with direct arm and delt work, each block
// steady. A representative setup per common split and time, built through
// the same shared-engine call both apps use. The full matrix runs with
// `node scripts/audit-programs.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {CORE_RULES} from './program-audit.mjs';

const GYM=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','pullup_bar'];
const base={name:'Audit',operation:'create_cycle',barbellCap:2,equipment:GYM,allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:true,automaticPairing:'none',strengthStyle:'top_backoff',anchors:[],excludedExerciseIds:[],musclePriorities:{}};
const HYPERTROPHY=[{phase:'hypertrophy_accumulation',weeks:6}];
const POWERBUILDING=[{phase:'hypertrophy_accumulation',weeks:6},{phase:'strength_accumulation',weeks:6},{phase:'peak',weeks:2}];
const SETUPS=[
    {split:'ulppl',count:5,experience:'advanced',volumeApproach:'balanced',minutes:90,phases:POWERBUILDING,mainLifts:'powerbuilding'},
    {split:'ulppl',count:5,experience:'advanced',volumeApproach:'high_volume',minutes:90,phases:HYPERTROPHY,musclePriorities:{biceps:'high',triceps:'high'}},
    {split:'upper_lower',count:4,experience:'intermediate',volumeApproach:'balanced',minutes:60,phases:HYPERTROPHY},
    {split:'ppl',count:6,experience:'advanced',volumeApproach:'balanced',minutes:60,phases:HYPERTROPHY},
    {split:'full_body',count:3,experience:'novice',volumeApproach:'balanced',minutes:60,phases:HYPERTROPHY},
    {split:'arnold',count:6,experience:'intermediate',volumeApproach:'balanced',minutes:90,phases:HYPERTROPHY},
];

test('Builder plans pass the program audit core rules across common setups',{timeout:900000},async()=>{
    const host=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const ask=async(m,a)=>JSON.parse(await host.call(m,JSON.stringify(a))).result;
    const failures=[];
    for(const s of SETUPS){
        const r=await ask('auditPlanFromChoices',{...base,...s});
        const label=`${s.split}/${s.count}d/${s.experience}/${s.volumeApproach}/${s.minutes}m`;
        if(!r?.weeks){failures.push({label,status:r?.status,reason:r?.reason});continue;}
        const core=r.violations.filter(v=>CORE_RULES.includes(v.rule));
        if(core.length)failures.push({label,violations:core.slice(0,5),count:core.length});
        // Weekly sets climb or hold inside each building block.
        const weeks=r.weeks;
        for(let i=1;i<weeks.length;i++)if(weeks[i].phase===weeks[i-1].phase&&weeks[i].phase!=='peak'&&weeks[i].total<weeks[i-1].total)
            failures.push({label,week:i+1,total:weeks[i].total,previous:weeks[i-1].total,rule:'BLOCK_TOTAL_DROPS'});
    }
    assert.deepEqual(failures,[],JSON.stringify(failures,null,1).slice(0,4000));
});
