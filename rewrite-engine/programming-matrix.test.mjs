import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {planAutomaticCycle} from './automatic-intent.mjs';
import {performance} from 'node:perf_hooks';

const equipment=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'];
const profiles=[
    {id:'full3-novice',split:'full_body',intents:['full','full','full'],experience:'novice',volume:'minimalist',minutes:90,phases:['foundation','hypertrophy_accumulation']},
    {id:'ul4-balanced',split:'upper_lower',intents:['upper','lower','upper','lower'],experience:'intermediate',volume:'balanced',minutes:90,phases:['hypertrophy_accumulation','strength_accumulation']},
    {id:'ppl3-balanced',split:'ppl',intents:['push','pull','legs'],experience:'intermediate',volume:'balanced',minutes:120,phases:['hypertrophy_accumulation']},
    {id:'ppl6-balanced',split:'ppl',intents:['push','pull','legs','push','pull','legs'],experience:'intermediate',volume:'balanced',minutes:90,phases:['hypertrophy_accumulation','strength_accumulation']},
    {id:'ulppl5-focused',split:'ulppl',intents:['upper','lower','push','pull','legs'],experience:'advanced',volume:'high_volume',minutes:120,focus:true,phases:['hypertrophy_accumulation','strength_accumulation','peak']},
    {id:'pplul5-focused',split:'pplul',intents:['push','pull','legs','upper','lower'],experience:'advanced',volume:'high_volume',minutes:120,focus:true,phases:['hypertrophy_accumulation','strength_accumulation','peak']},
];
const catalog=new Map(EXERCISES.map(e=>[e.id,e]));
const count=(w,m)=>w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+(catalog.get(e.exerciseId).muscles[m]?.credit===1?e.sets:0),0);
const anchorsFor=days=>{
    const upper=days.filter(d=>['upper','push','full'].includes(d.intent));
    const lower=days.filter(d=>['lower','legs','full'].includes(d.intent));
    return [{dayId:upper[0].id,exerciseId:'barbell_bench',sets:3},
        {dayId:lower[0].id,exerciseId:'back_squat',sets:3},
        ...(upper.length>1?[{dayId:upper[1].id,exerciseId:'incline_db_press',sets:3,role:'secondary_strength'}]:[]),
        ...(lower.length>1?[{dayId:lower.at(-1).id,exerciseId:'back_squat',sets:3}]:[])];
};
function input(c){
    const days=c.intents.map((intent,i)=>({id:'d'+(i+1),intent,maximumSeconds:c.minutes*60,overheadSeconds:420,maxVisits:12,maxBarbellVisits:2}));
    const anchors=anchorsFor(days);
    return {athlete:{experience:c.experience,volumeApproach:c.volume,musclePriorities:c.focus?{
        chest:'high',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'}:{}},
        split:c.split,days,catalog:EXERCISES,equipment,allowBodyweight:false,allowTricepsOnLower:!!c.focus,
        excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
        strengthExposureMode:'auto',strengthStyle:'top_backoff',
        phases:c.phases.map((phase,i)=>({id:'block'+i,phase,weeks:phase==='peak'?3:phase==='hypertrophy_accumulation'?4:3,
            anchors:anchors.map(a=>({...a,sets:phase==='peak'?2:a.sets})),maximumAccessorySets:c.focus?5:4}))};
}
for(const c of profiles)test('automatic programming matrix: '+c.id,()=>{
    const raw=input(c),started=performance.now(),r=planAutomaticCycle(raw),ms=performance.now()-started;
    console.log('PROGRAMMING_MATRIX',JSON.stringify({id:c.id,status:r.status,reason:r.reason,detail:r.status==='cycle_constructed_for_review'?undefined:r.detail,
        ms:Math.round(ms),weeks:r.proposal?.weeks.map(w=>({phase:w.phase,sets:w.audit.workingSets,maxSeconds:Math.max(...w.audit.days.map(d=>d.seconds)),
            focus:c.focus?Object.fromEntries(['chest','triceps','biceps','traps','forearms'].map(m=>[m,count(w,m)])):undefined}))}));
    assert.equal(r.status,'cycle_constructed_for_review',JSON.stringify(r.detail));
    const weeks=r.proposal.weeks;
    assert.equal(weeks.length,raw.phases.reduce((n,p)=>n+p.weeks,0));
    for(const [i,w] of weeks.entries()){
        assert.equal(w.audit.status,'pass');assert.equal(w.prescriptionStatus,'prescribed_for_review');
        assert.deepEqual(w.sessions.map(s=>s.dayId),raw.days.map(d=>d.id));
        const exercises=w.sessions.flatMap(s=>s.exercises);
        assert.equal(exercises.reduce((n,e)=>n+e.sets,0),w.audit.workingSets);
        assert.ok(exercises.every(e=>e.sets>=2&&!raw.excludedExerciseIds.includes(e.exerciseId)&&!catalog.get(e.exerciseId).flags.bodyweight));
        const phase=raw.phases.find(p=>p.id===w.blockId);
        for(const a of phase.anchors)assert.ok(w.sessions.find(s=>s.dayId===a.dayId).exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role.endsWith('_strength')));
        assert.ok(w.audit.days.every(d=>d.seconds<=c.minutes*60&&d.barbellVisits<=2&&d.visits<=12));
        assert.ok(w.audit.ledgers.every(t=>t.actual>=t.min&&t.actual<=t.max));
        if(i>0&&w.phase==='strength_accumulation'&&weeks[i-1].phase==='hypertrophy_accumulation'){
            assert.ok(w.audit.workingSets>=Math.ceil(weeks[i-1].audit.workingSets*.65));
            if(c.focus)for(const m of ['chest','triceps','biceps','traps','forearms'])assert.ok(count(w,m)>=Math.ceil(count(weeks[i-1],m)*.7),m);
        }
    }
    const repeat=planAutomaticCycle(raw);
    assert.equal(repeat.status,r.status);
    assert.deepEqual(repeat.proposal.weeks,r.proposal.weeks);
});
