import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {normalizeBuilderChoices} from './browser-builder-choices.mjs';
import {reviewPlanOperation} from './plan-operations.mjs';
import {cycleReview,REVIEW_GROUPS} from './cycle-review.mjs';

const CHOICES={name:'Review',operation:'create_cycle',experience:'advanced',volumeApproach:'balanced',minutes:90,barbellCap:2,
    equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','pullup_bar'],musclePriorities:{biceps:'high',triceps:'high'},
    allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:true,automaticPairing:'none',strengthStyle:'top_backoff',
    split:'ulppl',count:5,phases:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:1}],
    anchors:[],excludedExerciseIds:[]};

test('cycle review shows each week, sets by muscle against its range and the lifts behind them',{timeout:300000},async()=>{
    const n=normalizeBuilderChoices(CHOICES);assert.equal(n.status,'builder_ready');
    const r=await reviewPlanOperation({revision:0,plans:[],history:[]},{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'review',preferences:n.preferences,construction:{kind:'automatic',preferences:n.preferences,input:{...n.input,catalog:EXERCISES}},calendar:n.calendar});
    assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,600));
    const plan=r.proposal.plan,v=cycleReview(plan,EXERCISES);
    assert.equal(v.status,'cycle_review_ready');
    // Every week, its phase and total, the taper marked; totals match the plan.
    assert.equal(v.weeks.length,8);
    assert.deepEqual(v.weeks.map(w=>w.total),plan.weeks.map(w=>w.sessions.reduce((a,s)=>a+s.exercises.reduce((b,e)=>b+e.sets,0),0)));
    assert.deepEqual(v.weeks.map(w=>w.taper),[false,false,false,false,false,false,false,true]);
    assert.deepEqual(v.weeks.filter(w=>w.blockStart).map(w=>w.week),[1,5,8]);
    assert.ok(v.weeks.every(w=>w.total<=v.maxTotal));
    // Groups by default: back and shoulders are one row each, with their parts.
    const keys=v.muscles.map(m=>m.key);
    assert.ok(keys.includes('back')&&keys.includes('shoulders')&&!keys.includes('lats')&&!keys.includes('side_delts'),keys.join());
    const back=v.muscles.find(m=>m.key==='back');
    assert.ok(back.heads.some(h=>h.key==='lats')&&back.heads.some(h=>h.key==='upper_back'));
    const shoulders=v.muscles.find(m=>m.key==='shoulders');
    assert.deepEqual(shoulders.heads.map(h=>h.key).sort(),REVIEW_GROUPS.shoulders.filter(k=>shoulders.heads.some(h=>h.key===k)).sort());
    assert.equal(shoulders.sets,Math.round(shoulders.heads.reduce((a,h)=>a+h.sets,0)*10)/10);
    // Heads: the parts take the groups' places.
    const heads=cycleReview(plan,EXERCISES,{byHead:true}).muscles.map(m=>m.key);
    assert.ok(heads.includes('lats')&&heads.includes('upper_back')&&heads.includes('side_delts')&&!heads.includes('back')&&!heads.includes('shoulders'));
    // Each muscle's number is the sum of its lifts' counted sets; direct lifts count fully.
    for(const m of v.muscles.filter(m=>!m.heads)){
        assert.equal(m.sets,Math.round(m.lifts.reduce((a,l)=>a+l.sets*l.credit,0)*10)/10,m.key);
        assert.ok(m.lifts.every(l=>l.credit>0&&l.credit<=1&&l.day>=1&&l.day<=5));
    }
    // Arms are trained directly at or above their minimum; the plan passes its rules.
    for(const k of ['biceps','triceps']){const m=v.muscles.find(x=>x.key===k);assert.ok(m.direct>0&&m.status!=='low',k);}
    assert.ok(Array.isArray(v.notes)&&v.notes.every(x=>typeof x.text==='string'&&x.text.length));
    // Another week, clamped to the cycle.
    assert.equal(cycleReview(plan,EXERCISES,{week:6}).selected,6);
    assert.equal(cycleReview(plan,EXERCISES,{week:99}).selected,7);
    assert.equal(cycleReview(plan,EXERCISES,{week:3}).days.length,5);
});
