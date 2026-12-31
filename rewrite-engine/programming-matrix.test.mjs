import {assertReviewParity} from './assert-review-parity.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {constructWeek,auditConstructedWeek} from './construct-week.mjs';
import {chooseFamiliarPeak} from './construct-cycle.mjs';
import {catalogExerciseEligible,catalogWeekContract} from './catalog-contract.mjs';
import {planAutomaticCycle} from './automatic-intent.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {performance} from 'node:perf_hooks';
import {focusedCycleFixture,commonIntentFixture} from './benchmark-fixture.mjs';
import {shellConfigToNextRequest} from '../modules/next-engine/app-shell-adapter.js';
import {EXERCISES as SHELL_EXERCISES} from '../modules/engine-api.js';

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
            // A strength block keeps at least half of the last hypertrophy week
            // (Haiden's SekuFit plan: 76 of about 120).
            assert.ok(w.audit.workingSets>=Math.ceil(weeks[i-1].audit.workingSets*.5));
            if(c.focus)for(const m of ['chest','triceps','biceps','traps','forearms'])assert.ok(count(w,m)>=Math.ceil(count(weeks[i-1],m)*.7),m);
        }
    }
    const repeat=planAutomaticCycle(raw);
    assert.equal(repeat.status,r.status);
    assert.deepEqual(repeat.proposal.weeks,r.proposal.weeks);
});

const compactProfiles=[
    {id:'full3-60-novice',split:'full_body',intents:['full','full','full'],experience:'novice',volume:'minimalist',minutes:60,phases:['foundation','hypertrophy_accumulation']},
    {id:'ul4-60-balanced',split:'upper_lower',intents:['upper','lower','upper','lower'],experience:'intermediate',volume:'balanced',minutes:60,phases:['hypertrophy_accumulation','strength_accumulation']},
    {id:'ppl6-40-minimalist',split:'ppl',intents:['push','pull','legs','push','pull','legs'],experience:'intermediate',volume:'minimalist',minutes:40,phases:['hypertrophy_accumulation']},
    {id:'full3-60-db',split:'full_body',intents:['full','full','full'],experience:'novice',volume:'minimalist',minutes:60,phases:['foundation','hypertrophy_accumulation'],stock:['dumbbell','bench','inclinebench']},
    {id:'ul4-60-machine',split:'upper_lower',intents:['upper','lower','upper','lower'],experience:'intermediate',volume:'minimalist',minutes:60,phases:['hypertrophy_accumulation'],stock:['machine','cable','leg_press']},
];
function constrainedInput(c){
    const raw=input(c);
    if(c.stock){
        raw.equipment=c.stock;
        raw.days.forEach(d=>d.maxBarbellVisits=0);
        // No authored barbell claim in these equipment-limited cases.
        for(const phase of raw.phases)phase.anchors=[];
    }
    return raw;
}
for(const c of compactProfiles)test('constrained automatic programming: '+c.id,()=>{
    const raw=constrainedInput(c),start=performance.now(),r=planAutomaticCycle(raw);
    console.log('CONSTRAINED_MATRIX',JSON.stringify({id:c.id,status:r.status,reason:r.reason,
        detail:r.status==='cycle_constructed_for_review'?undefined:r.detail,ms:Math.round(performance.now()-start),
        weeks:r.proposal?.weeks.map(w=>({sets:w.audit.workingSets,days:w.audit.days.map(d=>d.seconds)}))}));
    assert.equal(r.status,'cycle_constructed_for_review',JSON.stringify(r.detail));
    assert.equal(r.proposal.weeks.length,raw.phases.reduce((n,p)=>n+p.weeks,0));
    for(const w of r.proposal.weeks){
        assert.equal(w.audit.status,'pass');
        assert.equal(w.prescriptionStatus,'prescribed_for_review');
        assert.deepEqual(w.sessions.map(d=>d.dayId),raw.days.map(d=>d.id));
        for(const day of w.sessions){
            assert.ok(day.exercises.length>=(c.split==='full_body'?3:2),day.dayId+' has insufficient productive visits');
            assert.ok(day.exercises.every(e=>e.sets>=2&&catalogExerciseEligible(catalog.get(e.exerciseId),
                new Set(raw.equipment),false,new Set(raw.excludedExerciseIds))));
        }
        assert.ok(w.audit.days.every(d=>d.seconds<=c.minutes*60&&d.barbellVisits<=(c.stock?0:2)));
        assert.ok(w.audit.ledgers.every(t=>t.actual>=t.min&&t.actual<=t.max));
    }
    assert.deepEqual(planAutomaticCycle(raw).proposal.weeks,r.proposal.weeks);
});
test('infeasible 20-minute high-volume lift claims and unavailable named lifts fail explicitly without partial plan',()=>{
    const raw=input({...profiles[4],minutes:20});
    const r=planAutomaticCycle(raw);
    assert.notEqual(r.status,'cycle_constructed_for_review');assert.equal(r.proposal,null);
    const restricted={...input(profiles[0]),equipment:['dumbbell','bench']};
    const unavailable=planAutomaticCycle(restricted);
    assert.equal(unavailable.reason,'REQUIRED_LIFT_UNAVAILABLE');assert.equal(unavailable.proposal,null);
});

test('independent audit rejects empty scheduled days even when every weekly muscle target passes',()=>{
    const raw={days:['a','b'].map(id=>({id,maximumSeconds:600,overheadSeconds:0,minVisits:1,maxVisits:1,maxBarbellVisits:0})),
        targets:[{id:'direct.chest',min:4000,preferred:4000,max:4000,weight:1}],
        options:['a','b'].map(id=>({id,exerciseId:'press',dayId:id,barbell:false,minimumVisitSets:2,maximumSets:4,requiredSets:0,
            setupSeconds:45,activeSeconds:35,restSeconds:90,credits:{'direct.chest':1000}}))};
    const bad=auditConstructedWeek(raw,[{optionId:'a',sets:4}]);
    assert.equal(bad.status,'fail');assert.ok(bad.issues.includes('MIN_VISITS:b'));
    assert.ok(bad.ledgers.every(t=>t.actual>=t.min&&t.actual<=t.max));
    const good=constructWeek(raw);assert.equal(good.status,'constructed_for_review',JSON.stringify(good));
    assert.deepEqual(good.proposal.rows,[{optionId:'a',sets:2},{optionId:'b',sets:2}]);
    assert.equal(good.proposal.audit.status,'pass');
    const impossible=structuredClone(raw);impossible.days[1].maximumSeconds=1;
    const blocked=constructWeek(impossible);assert.equal(blocked.reason,'MINIMUM_DAY_VISITS_UNRESOLVED');
    assert.equal(blocked.proposal,null);
    assert.deepEqual(blocked.evidence.unmetDays,[{dayId:'b',actual:0,minimum:1}]);
});

 
// Long-cycle replay uses the same production catalog and automatic request
// path as the smaller matrix, rather than extrapolating a three-week sample.
// Daily movement and clock evidence is observational until a reviewed
// split-specific quality policy defines acceptable distribution.
for(const minutes of [90,120])test('focused ULPPL 10/5/3 cycle: '+minutes+' minute cap',()=>{
    const raw=focusedCycleFixture(minutes).input;
    const started=performance.now(),r=planAutomaticCycle(raw),elapsedMs=performance.now()-started;
    const weeks=r.proposal?.weeks??[];
    console.log('LONG_FOCUSED_MATRIX',JSON.stringify({minutes,status:r.status,reason:r.reason,
        detail:r.status==='cycle_constructed_for_review'?undefined:r.detail,elapsedMs:Math.round(elapsedMs),
        weeks:weeks.map(w=>({phase:w.phase,sets:w.audit.workingSets,familiarPeak:w.evidence?.familiarPeak,
            focus:Object.fromEntries(['chest','triceps','biceps','traps','forearms'].map(m=>[m,count(w,m)])),
            days:w.sessions.map(s=>({id:s.dayId,sets:s.exercises.reduce((n,e)=>n+e.sets,0),
                seconds:w.audit.days.find(d=>d.dayId===s.dayId).seconds,
                movements:[...new Set(s.exercises.map(e=>catalog.get(e.exerciseId).movementFamily))].sort()}))}))}));
    assert.equal(r.status,'cycle_constructed_for_review',JSON.stringify(r.detail));
    assert.equal(weeks.length,18);
    // Recompute exercise and slot continuity from prescriptions, not from
    // cached roster change counters. Movement substitutions are distinguished
    // from relocations of the same exercise to another training day.
    const roster=weeks.map(w=>w.sessions.flatMap(d=>d.exercises.map(e=>({dayId:d.dayId,slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets}))));
    const transitions=roster.slice(1).map((rows,i)=>{
        const prior=roster[i],old=new Set(prior.map(e=>e.slotId)),next=new Set(rows.map(e=>e.slotId));
        const oldExercises=new Set(prior.map(e=>e.exerciseId)),nextExercises=new Set(rows.map(e=>e.exerciseId));
        const retained=rows.filter(e=>old.has(e.slotId));
        const added=rows.filter(e=>!old.has(e.slotId)),removed=prior.filter(e=>!next.has(e.slotId));
        assert.equal(next.size,rows.length,'duplicate slot identity');
        for(const row of retained){
            const previous=prior.find(e=>e.slotId===row.slotId);
            assert.equal(row.exerciseId,previous.exerciseId,'retained slot changed exercise');
            assert.equal(row.dayId,previous.dayId,'retained slot changed day');
        }
        const actual=weeks[i+1].rosterChanges;
        assert.ok(actual,'missing automatic roster evidence');
        assert.deepEqual([...actual.retained].sort(),retained.map(e=>e.slotId).sort());
        assert.deepEqual([...actual.added].sort(),added.map(e=>e.slotId).sort());
        assert.deepEqual([...actual.removed].sort(),removed.map(e=>e.slotId).sort());
        return {week:i+2,samePhase:weeks[i].blockId===weeks[i+1].blockId,oldSlots:prior.length,nextSlots:rows.length,
            retained:retained.length,added:added.length,removed:removed.length,
            newExerciseIds:[...nextExercises].filter(e=>!oldExercises.has(e)).sort(),
            removedExerciseIds:[...oldExercises].filter(e=>!nextExercises.has(e)).sort(),
            addedSlots:added.map(e=>e.slotId),removedSlots:removed.map(e=>e.slotId)};
    });
    console.log('LONG_FOCUSED_ROSTER',JSON.stringify({minutes,transitions}));

    assert.deepEqual(weeks.map(w=>w.phase),raw.phases.flatMap(p=>Array(p.weeks).fill(p.phase)));
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');
        assert.equal(w.prescriptionStatus,'prescribed_for_review');
        assert.deepEqual(w.sessions.map(s=>s.dayId),raw.days.map(d=>d.id));
        for(const s of w.sessions){
            assert.ok(s.exercises.length>=2,s.dayId);
            assert.ok(s.exercises.every(e=>e.sets>=2&&catalogExerciseEligible(catalog.get(e.exerciseId),
                new Set(raw.equipment),false,new Set(raw.excludedExerciseIds))));
        }
        assert.equal(w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0),w.audit.workingSets);
        assert.ok(w.audit.days.every(d=>d.seconds<=minutes*60&&d.barbellVisits<=2&&d.visits<=12));
        assert.ok(w.audit.ledgers.every(t=>t.actual>=t.min&&t.actual<=t.max));
        for(const a of raw.phases.find(p=>p.id===w.blockId).anchors)
            assert.ok(w.sessions.find(s=>s.dayId===a.dayId).exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets&&e.prescription.role.endsWith('_strength')));
    }
    assert.ok(weeks[10].audit.workingSets>=Math.ceil(weeks[9].audit.workingSets*.5));
    for(const muscle of ['chest','triceps','biceps','traps','forearms'])
        assert.ok(count(weeks[10],muscle)>=Math.ceil(count(weeks[9],muscle)*.7),muscle);
    assert.ok(weeks[17].audit.workingSets<weeks[15].audit.workingSets,'peak must taper');
    const entryRoster=new Set(weeks[14].sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId)));
    assert.ok(weeks[15].sessions.flatMap(s=>s.exercises).every(e=>entryRoster.has(e.exerciseId)||e.prescription.role.endsWith('_strength')),'unexpected novel peak exercise');
    // Profile-specific regression bounds, not universal coaching limits.
    // At the verified taper endpoint, no day may consume a disproportionate
    // share of the actual weekly work or leave a near-empty named session.
    const last=weeks[17],daily=last.sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0));
    assert.ok(Math.max(...daily)*3<=last.audit.workingSets,JSON.stringify(daily));
    // A peak day is short: about 7 sets (Haiden's SekuFit plan).
    assert.ok(Math.min(...daily)>=5,JSON.stringify(daily));
    const seconds=last.audit.days.map(d=>d.seconds);
    assert.ok(Math.max(...seconds)-Math.min(...seconds)<=20*60,JSON.stringify(seconds));
    assert.deepEqual(planAutomaticCycle(raw).proposal.weeks,weeks);
});

test('dose-neutral workload balancing moves only compatible optional sets and protects exact claims',()=>{
    const raw={days:['a','b'].map(id=>({id,maximumSeconds:1800,overheadSeconds:0,maxVisits:3,maxBarbellVisits:1,balanceWorkload:true})),
        targets:[{id:'direct.chest',min:6000,preferred:6000,max:6000,weight:1},
            {id:'direct.back',min:2000,preferred:2000,max:2000,weight:1}],
        options:[
            ...['a','b'].map(dayId=>({id:dayId+'press',exerciseId:'press',dayId,barbell:false,minimumVisitSets:2,maximumSets:6,requiredSets:0,setupSeconds:0,activeSeconds:30,restSeconds:0,credits:{'direct.chest':1000}})),
            {id:'aanchor',exerciseId:'row',dayId:'a',barbell:true,minimumVisitSets:2,maximumSets:2,requiredSets:2,setupSeconds:0,activeSeconds:30,restSeconds:0,credits:{'direct.back':1000}}
        ]};
    const old=constructWeek({...raw,days:raw.days.map(d=>({...d,balanceWorkload:false}))});
    const balanced=constructWeek(raw);
    assert.equal(balanced.status,'constructed_for_review');
    assert.deepEqual(balanced.proposal.audit.ledgers,old.proposal.audit.ledgers);
    assert.equal(balanced.proposal.audit.workingSets,8);
    assert.equal(balanced.proposal.rows.find(r=>r.optionId==='aanchor').sets,2);
    assert.ok(balanced.evidence.workloadBalance.moves>0);
    assert.ok(Math.max(...balanced.proposal.audit.days.map(d=>d.seconds))<Math.max(...old.proposal.audit.days.map(d=>d.seconds)));
    assert.equal(auditConstructedWeek(raw,balanced.proposal.rows).status,'pass');
    assert.deepEqual(constructWeek(raw),balanced);
});

test('workload transfer refuses explicit slot protection and different equipment or progression context',()=>{
    const raw={days:['a','b'].map(id=>({id,maximumSeconds:1800,overheadSeconds:0,maxVisits:3,maxBarbellVisits:1,balanceWorkload:true})),
        targets:[{id:'direct.chest',min:6000,preferred:6000,max:6000,weight:1}],
        options:['a','b'].map(dayId=>({id:dayId+'press',exerciseId:'press',dayId,barbell:false,
            minimumVisitSets:2,maximumSets:6,requiredSets:0,setupSeconds:0,activeSeconds:30,restSeconds:0,
            balanceContext:'shared',credits:{'direct.chest':1000}}))};
    const balanced=constructWeek(raw);
    assert.ok(balanced.evidence.workloadBalance.moves>0);
    for(const mutate of [
        x=>{x.options[0].balanceProtected=true;},
        x=>{x.options[1].balanceProtected=true;},
        x=>{x.options[1].balanceContext='different';}
    ]){
        const protectedRaw=structuredClone(raw);mutate(protectedRaw);
        const result=constructWeek(protectedRaw);
        assert.equal(result.status,'constructed_for_review');
        const unbalanced=constructWeek({...protectedRaw,days:protectedRaw.days.map(d=>({...d,balanceWorkload:false}))});
        assert.equal(unbalanced.status,'constructed_for_review');
        assert.deepEqual(result.proposal,unbalanced.proposal);
        assert.notDeepEqual(result.proposal.rows,balanced.proposal.rows);
        assert.equal(result.evidence.workloadBalance,undefined);
    }
});

test('soft roster continuity prefers comparable established work but never sacrifices required dose',()=>{
    const raw={days:[{id:'a',maximumSeconds:1000,overheadSeconds:0,maxVisits:1,maxBarbellVisits:0}],
        targets:[{id:'direct.chest',min:0,preferred:4000,max:4000,weight:1}],
        options:[
            {id:'new',exerciseId:'new',dayId:'a',barbell:false,minimumVisitSets:2,maximumSets:4,requiredSets:0,
                setupSeconds:0,activeSeconds:100,restSeconds:0,credits:{'direct.chest':1000}},
            {id:'old',exerciseId:'old',dayId:'a',barbell:false,minimumVisitSets:2,maximumSets:4,requiredSets:0,
                setupSeconds:0,activeSeconds:110,restSeconds:0,retained:true,credits:{'direct.chest':1000}}
        ]};
    assert.deepEqual(constructWeek(raw).proposal.rows,[{optionId:'new',sets:4}]);
    assert.deepEqual(constructWeek({...raw,preferRosterContinuity:true}).proposal.rows,[{optionId:'old',sets:4}]);
    const hard=structuredClone(raw);hard.preferRosterContinuity=true;hard.targets[0].min=4000;
    hard.options[1].credits['direct.chest']=500;
    assert.deepEqual(constructWeek(hard).proposal.rows,[{optionId:'new',sets:4}]);
});

test('familiar peak alternative preserves dose, hard claims and time or retains baseline',()=>{
    const raw={days:[{id:'a',maximumSeconds:1000,overheadSeconds:0,maxVisits:1,maxBarbellVisits:0}],
        targets:[{id:'direct.chest',min:4000,preferred:4000,max:4000,weight:1}],
        options:[
            {id:'a:new',exerciseId:'new',dayId:'a',barbell:false,minimumVisitSets:2,maximumSets:4,requiredSets:0,
                setupSeconds:0,activeSeconds:30,restSeconds:0,preference:200,credits:{'direct.chest':1000}},
            {id:'a:old',exerciseId:'old',dayId:'a',barbell:false,minimumVisitSets:2,maximumSets:4,requiredSets:0,
                setupSeconds:0,activeSeconds:30,restSeconds:0,preference:100,credits:{'direct.chest':1000}}
        ]};
    const prior=new Map([['a:old',{exerciseId:'old'}]]),focus=new Set(['direct.chest']);
    const base=constructWeek(raw);
    assert.deepEqual(base.proposal.rows,[{optionId:'a:new',sets:4}]);
    const preferred=chooseFamiliarPeak(raw,base,prior,focus);
    assert.deepEqual(preferred.proposal.rows,[{optionId:'a:old',sets:4}]);
    assert.deepEqual(preferred.proposal.audit,base.proposal.audit);
    assert.equal(preferred.evidence.familiarPeak.selected,true);
    const unavailable=structuredClone(raw);unavailable.options[1].maximumSets=2;
    const unavailableBase=constructWeek(unavailable);
    const fallback=chooseFamiliarPeak(unavailable,unavailableBase,prior,focus);
    assert.equal(fallback.evidence.familiarPeak.selected,false);
    assert.deepEqual(fallback.proposal,unavailableBase.proposal);
    const slower=structuredClone(raw);slower.options[1].activeSeconds=40;
    const slowerBase=constructWeek(slower);
    const timed=chooseFamiliarPeak(slower,slowerBase,prior,focus);
    assert.equal(timed.evidence.familiarPeak.reason,'TOTAL_TIME_INCREASED');
    assert.deepEqual(timed.proposal,slowerBase.proposal);
    const protectedRaw=structuredClone(raw);protectedRaw.options[1].balanceProtected=true;
    const protectedBase=constructWeek(protectedRaw);
    const protectedResult=chooseFamiliarPeak(protectedRaw,protectedBase,prior,focus);
    assert.equal(protectedResult.evidence.familiarPeak.reason,'PROTECTED_SLOT_CHANGED');
    assert.deepEqual(protectedResult.proposal,protectedBase.proposal);
    const fatigue=structuredClone(raw);
    fatigue.targets.push({id:'fatigue.systemic',min:0,preferred:0,max:4000,weight:1});
    fatigue.options[0].credits['fatigue.systemic']=250;
    fatigue.options[1].credits['fatigue.systemic']=500;
    const fatigueBase=constructWeek(fatigue);
    const fatigueResult=chooseFamiliarPeak(fatigue,fatigueBase,prior,focus);
    assert.equal(fatigueResult.evidence.familiarPeak.reason,'FATIGUE_INCREASED');
    assert.deepEqual(fatigueResult.proposal,fatigueBase.proposal);
});

test('explicit muscle windows account separately for direct and fractional work on selected sessions',()=>{
    const days=['a','b','c'].map(id=>({id,maximumSeconds:1000,overheadSeconds:0,maxVisits:2,maxBarbellVisits:0}));
    const exercises=[{id:'press',flags:{barbell:false,bodyweight:false},equipment:['machine'],muscles:{triceps:{credit:.5},chest:{credit:1}}},
        {id:'extension',flags:{barbell:false,bodyweight:false},equipment:['machine'],muscles:{triceps:{credit:1}}}];
    const visits=[['a','press'],['b','extension'],['c','extension']].map(([dayId,exerciseId])=>({
        id:dayId+exerciseId,dayId,exerciseId,requiredSets:2,minimumVisitSets:2,maximumSets:2,setupSeconds:0,activeSeconds:30,restSeconds:0}));
    const raw={days,catalog:exercises,visits,equipment:['machine'],allowBodyweight:false,excludedExerciseIds:[],
        targets:[{id:'fractional.triceps',min:5000,preferred:5000,max:5000,weight:1}],
        muscleWindowBudgets:[
            {id:'ab-direct',kind:'direct',muscle:'triceps',dayIds:['a','b'],maximumMilliSets:2000},
            {id:'ab-fractional',kind:'fractional',muscle:'triceps',dayIds:['a','b'],maximumMilliSets:3000}
        ]};
    const ready=catalogWeekContract(raw);
    assert.equal(ready.status,'ready_for_construction');
    const result=constructWeek(ready.contract);
    assert.equal(result.status,'constructed_for_review',JSON.stringify(result));
    const values=Object.fromEntries(result.proposal.audit.ledgers.map(t=>[t.id,t.actual]));
    assert.deepEqual(values,{'fractional.triceps':5000,'window.ab-direct':2000,'window.ab-fractional':3000});
    assert.equal(auditConstructedWeek(ready.contract,result.proposal.rows).status,'pass');
    const strict=structuredClone(raw);strict.muscleWindowBudgets[1].maximumMilliSets=2999;
    const blocked=constructWeek(catalogWeekContract(strict).contract);
    assert.notEqual(blocked.status,'constructed_for_review');assert.equal(blocked.proposal,null);
    const bad=structuredClone(raw);bad.muscleWindowBudgets[0].dayIds=['a','unknown'];
    assert.equal(catalogWeekContract(bad).reason,'INVALID_MUSCLE_WINDOW');
    bad.muscleWindowBudgets[0].dayIds=['a'];bad.muscleWindowBudgets[0].muscle='typo';
    assert.equal(catalogWeekContract(bad).reason,'INVALID_MUSCLE_WINDOW');
});

test('automatic phase window budgets reach executable weeks without imposing a calendar schedule',()=>{
    const raw=input({...profiles[4],minutes:120,phases:['hypertrophy_accumulation']});
    raw.phases[0].weeks=2;
    raw.phases[0].muscleWindowBudgets=[
        {id:'upper-lower-triceps',kind:'fractional',muscle:'triceps',dayIds:['d1','d2'],maximumMilliSets:20000},
        {id:'upper-lower-direct',kind:'direct',muscle:'triceps',dayIds:['d1','d2'],maximumMilliSets:12000}
    ];
    const result=planAutomaticCycle(raw);
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    for(const w of result.proposal.weeks){
        const rows=w.sessions.filter(s=>['d1','d2'].includes(s.dayId)).flatMap(s=>s.exercises);
        const expected=rows.reduce((n,e)=>n+e.sets*Math.round((catalog.get(e.exerciseId).muscles.triceps?.credit??0)*1000),0);
        const direct=rows.reduce((n,e)=>n+e.sets*(catalog.get(e.exerciseId).muscles.triceps?.credit===1?1000:0),0);
        const values=Object.fromEntries(w.audit.ledgers.map(t=>[t.id,t.actual]));
        assert.equal(values['window.upper-lower-triceps'],expected);
        assert.equal(values['window.upper-lower-direct'],direct);
        assert.ok(expected<=20000&&direct<=12000);
    }
    const strict=structuredClone(raw);strict.phases[0].muscleWindowBudgets.push(
        {id:'bench-chest-conflict',kind:'direct',muscle:'chest',dayIds:['d1'],maximumMilliSets:0});
    const failed=planAutomaticCycle(strict);
    assert.notEqual(failed.status,'cycle_constructed_for_review');assert.equal(failed.proposal,null);
});

test('workload balancing respects overlapping muscle-window ceilings without changing total dose',()=>{
    const raw={days:['a','b'].map(id=>({id,maximumSeconds:1800,overheadSeconds:0,maxVisits:3,maxBarbellVisits:1,balanceWorkload:true})),
        targets:[{id:'direct.chest',min:6000,preferred:6000,max:6000,weight:1},
            {id:'direct.back',min:2000,preferred:2000,max:2000,weight:1},
            {id:'window.b',min:0,preferred:0,max:6000,weight:1},
            {id:'window.ab',min:0,preferred:0,max:6000,weight:1}],
        options:[
            ...['a','b'].map(dayId=>({id:dayId+'press',exerciseId:'press',dayId,barbell:false,minimumVisitSets:2,maximumSets:6,requiredSets:0,setupSeconds:0,activeSeconds:30,restSeconds:0,credits:{'direct.chest':1000,'window.ab':1000,...(dayId==='b'?{'window.b':1000}:{})}})),
            {id:'aanchor',exerciseId:'row',dayId:'a',barbell:true,minimumVisitSets:2,maximumSets:2,requiredSets:2,setupSeconds:0,activeSeconds:30,restSeconds:0,credits:{'direct.back':1000}}
        ]};
    const baseline=constructWeek({...raw,days:raw.days.map(d=>({...d,balanceWorkload:false}))});
    const balanced=constructWeek(raw);
    assert.equal(balanced.status,'constructed_for_review');
    assert.ok(balanced.evidence.workloadBalance.moves>0);
    const values=r=>Object.fromEntries(r.proposal.audit.ledgers.map(t=>[t.id,t.actual]));
    assert.equal(values(balanced)['direct.chest'],6000);
    assert.equal(values(balanced)['window.ab'],6000);
    assert.ok(values(balanced)['window.b']>values(baseline)['window.b']);
    assert.equal(balanced.proposal.audit.workingSets,8);
    assert.equal(auditConstructedWeek(raw,balanced.proposal.rows).status,'pass');
    const strict=structuredClone(raw);
    strict.targets.find(t=>t.id==='window.b').max=values(baseline)['window.b'];
    const limited=constructWeek(strict);
    assert.equal(limited.status,'constructed_for_review');
    assert.ok(values(limited)['window.b']<=values(baseline)['window.b']);
    assert.equal(values(limited)['direct.chest'],6000);
    assert.equal(limited.proposal.audit.workingSets,8);
    assert.equal(auditConstructedWeek(strict,limited.proposal.rows).status,'pass');
    assert.deepEqual(constructWeek(strict),limited);
});

test('focused 18-week cycle creation and operation parity with immutable prefix and protected prescription',async()=>{
    const {input:raw,preferences}=focusedCycleFixture(120);
    const construction={kind:'automatic',preferences,input:raw};
    const empty={revision:0,plans:[],history:[{id:'prior-external-history'}]};
    const review=(w,operation,extra={})=>reviewPlanOperation(w,{operation,
        expectedWorkspaceRevision:w.revision,targetPolicyVersion:'rewrite-v1',
        newPlanId:'focused',preferences,construction,...extra});
    const accept=(w,r)=>applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    const start=performance.now(),created=await review(empty,'create_cycle');
    assert.equal(created.status,'operation_review',JSON.stringify(created));
    const applied=await accept(empty,created);assert.equal(applied.status,'operation_applied_for_persistence');
    const w=applied.workspace,p=w.plans[0],base=p.weeks.map(x=>x.sessions);
    assert.equal(p.weeks.length,18);
    const dose=p.weeks.map(x=>x.audit.workingSets);
    assert.ok(dose[9]>=130&&dose[10]>=Math.ceil(dose[9]*.5));
    const source={sourcePlanId:p.id,expectedPlanRevision:p.revision};
    const timing={createMs:Math.round(performance.now()-start)};
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const t=performance.now(),copy=['restart','duplicate'].includes(operation);
        const r=await review(w,operation,{...source,newPlanId:operation+'-copy',
            scopeWeekIds:p.weeks.map(x=>x.id),targetPolicyVersion:copy?'rewrite-v1':'rewrite-v2'});
        assert.equal(r.status,'operation_review',JSON.stringify(r));
        assert.deepEqual(r.proposal.plan.weeks.map(x=>x.sessions),base);
        assert.deepEqual(r.proposal.plan.weeks.map(x=>x.audit.workingSets),dose);
        const done=await accept(w,r);assert.equal(done.status,'operation_applied_for_persistence');
        assert.deepEqual(done.workspace.history,w.history);
        if(copy)assert.deepEqual(done.workspace.plans[0],p);
        else assert.equal((await review(done.workspace,operation,{...source,
            expectedPlanRevision:done.workspace.plans[0].revision,
            scopeWeekIds:p.weeks.map(x=>x.id),targetPolicyVersion:'rewrite-v2'})).status,'operation_unchanged');
        timing[operation+'Ms']=Math.round(performance.now()-t);
    }
    // Real planned suffix after completed work. The protected source row
    // differs from the generated RIR but must be preserved exactly.
    const historical=structuredClone(w),hp=historical.plans[0];
    hp.weeks.slice(0,17).forEach((week,i)=>{week.status='completed';week.actualReceipt={id:'locked-'+i};});
    const last=hp.weeks[17],manual=last.sessions.flatMap(s=>s.exercises).find(e=>e.prescription.role==='hypertrophy_isolation');
    assert.ok(manual);manual.prescription.rir=manual.prescription.rir===4?3:4;
    last.protectedSlotIds=[manual.slotId];
    const snapshot=structuredClone(historical),scopeWeekIds=[last.id],t=performance.now();
    const optimize=await review(historical,'optimize',{...source,scopeWeekIds,targetPolicyVersion:'rewrite-v2'});
    const refresh=await review(historical,'refresh',{...source,scopeWeekIds,targetPolicyVersion:'rewrite-v2'});
    console.log('LONG_OPERATION_MATRIX',JSON.stringify({dose,timing,protectedSuffixMs:Math.round(performance.now()-t),
        optimize:optimize.status,refresh:refresh.status,
        optimizeReason:optimize.reason,refreshReason:refresh.reason,
        retentionAttempt:optimize.retentionAttempt}));
    for(const r of [optimize,refresh]){
        assert.equal(r.status,'operation_review',JSON.stringify(r));
        const proposed=r.proposal.plan.weeks.at(-1);
        assert.deepEqual(r.proposal.plan.weeks.slice(0,17),hp.weeks.slice(0,17));
        assert.deepEqual(proposed.sessions.flatMap(s=>s.exercises).find(e=>e.slotId===manual.slotId),manual);
        assert.ok(proposed.audit.workingSets>=last.audit.workingSets);
        for(const m of ['chest','triceps','biceps','traps','forearms'])assert.ok(count(proposed,m)>=count(last,m),m);
        assert.equal(proposed.audit.status,'pass');
        assert.ok(proposed.audit.days.every(d=>d.seconds<=7200));
        assert.ok(proposed.sessions.every(s=>s.exercises.every(e=>e.sets>=2)));
        const done=await accept(historical,r);assert.equal(done.status,'operation_applied_for_persistence');
        assert.deepEqual(done.workspace.history,historical.history);
    }
    assertReviewParity(optimize.proposal.plan,refresh.proposal.plan);
    assert.deepEqual(historical,snapshot);
});

test('reviewed dose preferences survive restricted-catalog cycle creation, refresh, optimize and copies',async()=>{
    const {input:raw}=commonIntentFixture({shellConfigToNextRequest,EXERCISES:SHELL_EXERCISES},120);
    const reviewedDoseBounds=[
        {id:'direct.chest',min:16000,preferred:18000,max:20000},
        {id:'fractional.chest',min:16000,preferred:18000,max:20000}];
    raw.athlete.reviewedDoseBounds=structuredClone(reviewedDoseBounds);
    const preferences={split:'ulppl',volumeApproach:'balanced',focus:['chest','triceps','biceps','traps','forearms'],reviewedDoseBounds};
    const construction={kind:'automatic',preferences,input:raw};
    const empty={revision:0,plans:[],history:[{id:'preserved'}]};
    const request={operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'reviewed',preferences,construction};
    const review=await reviewPlanOperation(empty,request);
    assert.equal(review.status,'operation_review',JSON.stringify(review.detail));
    const accept=(w,r)=>applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    const applied=await accept(empty,review);
    assert.equal(applied.status,'operation_applied_for_persistence');
    const w=applied.workspace,p=w.plans[0],before=structuredClone(w);
    assert.deepEqual(p.preferences.reviewedDoseBounds,reviewedDoseBounds);
    const weeks=p.weeks;
    assert.equal(weeks.length,18);
    assert.ok(count(weeks[9],'chest')>=16);
    assert.ok(count(weeks[14],'chest')>=Math.ceil(count(weeks[9],'chest')*.4),String(weeks.map(w=>count(w,'chest'))));
    for(const week of weeks){
        assert.equal(week.audit.status,'pass');
        assert.ok(week.audit.days.every(d=>d.seconds<=7200));
        assert.ok(week.sessions.every(s=>s.exercises.every(e=>e.sets>=2&&!raw.excludedExerciseIds.includes(e.exerciseId))));
        assert.equal(week.audit.ledgers.find(t=>t.id==='direct.chest').actual,count(week,'chest')*1000);
    }
    const edit={...request,expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,
        scopeWeekIds:weeks.map(x=>x.id)};
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const copy=['restart','duplicate'].includes(operation);
        const r=await reviewPlanOperation(w,{...edit,operation,newPlanId:operation+'-copy',targetPolicyVersion:'rewrite-v2'});
        assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
        assert.deepEqual(r.proposal.plan.preferences,p.preferences);
        assert.deepEqual(r.proposal.plan.weeks.map(x=>x.sessions),weeks.map(x=>x.sessions));
        const done=await accept(w,r);assert.equal(done.status,'operation_applied_for_persistence');
        assert.deepEqual(done.workspace.history,w.history);
        if(copy)assert.deepEqual(done.workspace.plans[0],p);
    }
    const tampered=structuredClone(construction);delete tampered.input.athlete.reviewedDoseBounds;
    assert.equal((await reviewPlanOperation(w,{...edit,operation:'refresh',construction:tampered})).reason,
        'REVIEWED_DOSE_PREFERENCE_MISMATCH');
    assert.equal((await reviewPlanOperation(empty,{...request,construction:tampered})).reason,'REVIEWED_DOSE_PREFERENCE_MISMATCH');
    assert.equal((await reviewPlanOperation(w,{...edit,operation:'optimize',construction:{...construction,kind:'explicit'}})).reason,
        'REVIEWED_DOSE_AUTOMATIC_CONSTRUCTION_REQUIRED');
    assert.deepEqual(w,before);
    console.log('RESTRICTED_REVIEWED_DOSE',JSON.stringify({excluded:raw.excludedExerciseIds.length,
        weeks:weeks.map(x=>({sets:x.audit.workingSets,chest:count(x,'chest')}))}));
});


// Reviewed experiment, not a universal volume recommendation. Compare
// exact matched high-volume intent against the existing automatic policy.
for(const minutes of [90,120])test('higher focus continuity experiment: '+minutes,()=>{
    const raw=focusedCycleFixture(minutes).input;
    const base=planAutomaticCycle(raw);
    const candidate=planAutomaticCycle({...raw,reviewedStrengthContinuity:{focusDirectPermille:800}});
    assert.equal(base.status,'cycle_constructed_for_review');
    assert.equal(candidate.status,'cycle_constructed_for_review',JSON.stringify(candidate.detail));
    const a=base.proposal.weeks,b=candidate.proposal.weeks;
    // The chest policy is chosen for the whole cycle (productiveChestSelection),
    // so the first block matches only when both pick the same policy. Since
    // assisted chin-ups need bodyweight permission (Dec 27), the full chest
    // policy fails its other-focus check at 90 minutes with continuity on and
    // the candidate keeps the reference hypertrophy curves instead.
    const policy=r=>r.assumptions.productiveChestSelection?.policy;
    if(policy(base)===policy(candidate))assert.deepEqual(a.slice(0,10),b.slice(0,10));
    else{
        const chosen=candidate.assumptions.productiveChestSelection.attempts.find(x=>x.policy===policy(candidate));
        assert.ok(chosen?.accepted&&chosen.candidateChest>=chosen.referenceChest,JSON.stringify(chosen));
    }
    const muscles=['chest','triceps','biceps','traps','forearms'];
    const describe=weeks=>({sets:weeks.map(w=>w.audit.workingSets),
        entryFocus:Object.fromEntries(muscles.map(m=>[m,count(weeks[10],m)])),
        previousFocus:Object.fromEntries(muscles.map(m=>[m,count(weeks[9],m)])),
        entrySeconds:weeks[10].audit.days.map(d=>d.seconds)});
    for(const muscle of muscles)assert.ok(count(b[10],muscle)>=Math.ceil(count(b[9],muscle)*.8),muscle);
    for(const w of b){
        assert.equal(w.audit.status,'pass');
        assert.ok(w.audit.days.every(d=>d.seconds<=minutes*60&&d.barbellVisits<=2));
        assert.ok(w.sessions.every(s=>s.exercises.every(e=>e.sets>=2)));
    }
    assert.ok(b[17].audit.workingSets<b[15].audit.workingSets);
    assert.deepEqual(planAutomaticCycle({...raw,reviewedStrengthContinuity:{focusDirectPermille:800}}).proposal.weeks,b);
    assert.equal(planAutomaticCycle({...raw,reviewedStrengthContinuity:{focusDirectPermille:1100}}).reason,'INVALID_REVIEWED_STRENGTH_CONTINUITY');
    console.log('HIGH_VOLUME_CONTINUITY_EXPERIMENT',JSON.stringify({minutes,baseline:describe(a),candidate:describe(b)}));
});


test('reviewed strength continuity is identical through creation, refresh, optimize and restart',async()=>{
    const {input:raw,preferences:initial}=focusedCycleFixture(120);
    const reviewedStrengthContinuity={focusDirectPermille:800};
    const preferences={...initial,reviewedStrengthContinuity};
    const construction={kind:'automatic',preferences,input:{...raw,reviewedStrengthContinuity}};
    const empty={revision:0,plans:[],history:[{id:'retained-history'}]};
    const request={operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'continuity',preferences,construction};
    const reviewed=await reviewPlanOperation(empty,request);
    assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed.detail));
    const created=await applyPlanOperation(empty,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint});
    assert.equal(created.status,'operation_applied_for_persistence');
    const w=created.workspace,p=w.plans[0],snapshot=structuredClone(w);
    assert.deepEqual(p.preferences.reviewedStrengthContinuity,reviewedStrengthContinuity);
    const edit={...request,expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,
        expectedPlanRevision:p.revision,scopeWeekIds:p.weeks.map(x=>x.id),targetPolicyVersion:'rewrite-v2'};
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const r=await reviewPlanOperation(w,{...edit,operation,newPlanId:operation+'-continuity'});
        assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
        assert.deepEqual(r.proposal.plan.preferences,p.preferences);
        assert.deepEqual(r.proposal.plan.weeks.map(x=>x.sessions),p.weeks.map(x=>x.sessions));
        const applied=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
        assert.equal(applied.status,'operation_applied_for_persistence');
        assert.deepEqual(applied.workspace.history,w.history);
    }
    const tampered=structuredClone(construction);delete tampered.input.reviewedStrengthContinuity;
    assert.equal((await reviewPlanOperation(w,{...edit,operation:'optimize',construction:tampered})).reason,
        'REVIEWED_STRENGTH_CONTINUITY_PREFERENCE_MISMATCH');
    assert.equal((await reviewPlanOperation(empty,{...request,construction:tampered})).reason,
        'REVIEWED_STRENGTH_CONTINUITY_PREFERENCE_MISMATCH');
    assert.deepEqual(w,snapshot);
    console.log('HIGH_VOLUME_CONTINUITY_OPERATION_PARITY',JSON.stringify({operations:5,
        entrySets:p.weeks[10].audit.workingSets,entryChest:count(p.weeks[10],'chest'),historyPreserved:true}));
});
