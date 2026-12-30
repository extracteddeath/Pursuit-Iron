import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {normalizeBuilderChoices} from './browser-builder-choices.mjs';
import {reviewPlanOperation} from './plan-operations.mjs';
import {cycleReview} from './cycle-review.mjs';
import {ORDER} from './muscle-parts.mjs';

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
    // Every muscle has a row, in the one order all screens use: back and
    // shoulders by their parts, and abs, obliques and serratus apart.
    assert.deepEqual(v.muscles.map(m=>m.key),[...ORDER]);
    assert.ok(v.muscles.some(m=>m.sets===0&&m.lifts.length===0),'one the week leaves out is listed too');
    // Each muscle's number is the sum of its lifts' counted sets; direct lifts count fully.
    for(const m of v.muscles){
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
