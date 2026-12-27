import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {referenceAthleteBounds,compileAutomaticIntent,planAutomaticCycle} from './automatic-intent.mjs';
import {reviewPlanCredits} from './muscle-credit-review.mjs';
import {constructWeek,auditConstructedWeek} from './construct-week.mjs';
import {planCycle} from './phase-policy.mjs';
import {catalogWeekContract} from './catalog-contract.mjs';

function input(){
    const anchors=[{dayId:'mon',exerciseId:'barbell_bench',sets:3},
        {dayId:'tue',exerciseId:'back_squat',sets:3},
        {dayId:'thu',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'},
        {dayId:'sat',exerciseId:'back_squat',sets:3}];
    return {athlete:{experience:'advanced',volumeApproach:'high_volume',
        musclePriorities:{chest:'high',triceps:'specialization',biceps:'high',
            traps:'high',forearms:'high',front_delts:'maintenance'}},
        split:'ulppl',days:['upper','lower','push','pull','legs'].map((intent,i)=>({
            id:['mon','tue','thu','fri','sat'][i],intent,maximumSeconds:7200,
            overheadSeconds:420,maxVisits:12,maxBarbellVisits:2})),
        catalog:EXERCISES,equipment:['barbell','bench','rack','dumbbell','machine','cable',
            'smith','inclinebench','leg_press','bands'],allowBodyweight:false,
        allowTricepsOnLower:true,excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
        phases:[{id:'hyper',phase:'hypertrophy_accumulation',weeks:10,anchors,maximumAccessorySets:5},
            {id:'strength',phase:'strength_accumulation',weeks:5,anchors,maximumAccessorySets:5},
            {id:'peak',phase:'peak',weeks:3,anchors:anchors.map(a=>({...a,sets:2})),maximumAccessorySets:4}]};
}
test('experience, volume preference and focus change provisional dose before allocation',()=>{
    const athlete=input().athlete;
    const hi=referenceAthleteBounds(athlete);
    const lo=referenceAthleteBounds({...athlete,volumeApproach:'minimalist'});
    assert.equal(hi.status,'bounds_ready');
    const get=(r,id)=>r.bounds.find(b=>b.id===id);
    assert.ok(get(hi,'direct.triceps').preferred>get(lo,'direct.triceps').preferred);
    assert.ok(get(hi,'direct.triceps').min>get(hi,'direct.biceps').min);
    assert.equal(get(hi,'direct.front_delts').min,0);
    assert.ok(get(hi,'direct.forearms').min>0);
    assert.equal(get(hi,'direct.neck').min,0);
    assert.equal(hi.assumptions.empiricalIndividualLimits,false);
});
test('automatically selects bounded full catalog options with exact named lift exposure and lower-day triceps toggle',()=>{
    const raw=input(),result=compileAutomaticIntent(raw);
    assert.equal(result.status,'automatic_intent_compiled',JSON.stringify(result.reason));
    const options=result.contract.phases[0].visits;
    assert.ok(options.length>30&&options.length<=600);
    assert.deepEqual(options.filter(v=>v.requiredSets>0).map(v=>v.exerciseId).sort(),
        ['back_squat','back_squat','barbell_bench','incline_db_press']);
    const lookup=new Map(raw.catalog.map(e=>[e.id,e]));
    assert.ok(options.every(v=>!raw.excludedExerciseIds.includes(v.exerciseId)&&!lookup.get(v.exerciseId).flags.bodyweight));
    const hasTriceps=visits=>visits.some(v=>['tue','sat'].includes(v.dayId)&&
        lookup.get(v.exerciseId).muscles.triceps?.credit===1);
    assert.ok(hasTriceps(options));
    const noLower=compileAutomaticIntent({...raw,allowTricepsOnLower:false});
    assert.equal(noLower.status,'automatic_intent_compiled');
    assert.ok(!hasTriceps(noLower.contract.phases[0].visits));
    assert.equal(compileAutomaticIntent({...raw,split:'pplul'}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    const blocked=compileAutomaticIntent({...raw,excludedExerciseIds:[...raw.excludedExerciseIds,'barbell_bench']});
    assert.equal(blocked.reason,'REQUIRED_LIFT_UNAVAILABLE');
});
test('automatic full-catalog cycle: report actual construction or precise refusal without partial proposal',()=>{
    const raw=input();
    const result=planAutomaticCycle(raw);
    console.log('AUTOMATIC_CYCLE',JSON.stringify({status:result.status,reason:result.reason,
        detail:result.detail,completedWeeks:result.evidence?.completedWeeks,
        weeks:result.proposal?.weeks.map(w=>({week:w.absoluteWeek,sets:w.audit.workingSets,
            maxSeconds:Math.max(...w.audit.days.map(d=>d.seconds))}))}));
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    assert.equal(result.proposal.weeks.length,18);
    assert.ok(result.proposal.weeks.every(w=>w.audit.status==='pass'&&
        w.prescriptionStatus==='prescribed_for_review'));
    for(const w of result.proposal.weeks){
        const exercises=w.sessions.flatMap(s=>s.exercises);
        assert.equal(exercises.reduce((n,e)=>n+e.sets,0),w.audit.workingSets);
        assert.ok(exercises.every(e=>e.prescription.reps[0]<=e.prescription.reps[1]&&
            e.prescription.loadStatus==='calibration_or_verified_history_required'));
        assert.equal(exercises.filter(e=>e.prescription.role.endsWith('_strength')).length,4);
        assert.ok(exercises.every(e=>e.prescription.progressionSelection?.status==='method_selected'&&
            e.prescription.progressionSelection.method===e.prescription.progressionMethod));
    }
    const reviewed=reviewPlanCredits(result.proposal);
    assert.equal(reviewed.status,'credit_review_ready');
    assert.equal(reviewed.weeks.length,18);
    for(const [i,w] of reviewed.weeks.entries()){
        const source=result.proposal.weeks[i];
        assert.equal(w.weekNumber,source.absoluteWeek);
        assert.equal(w.lifts.reduce((n,l)=>n+l.sets,0),source.audit.workingSets);
        for(const bound of source.audit.ledgers.filter(t=>t.id.startsWith('direct.'))){
            const muscle=w.muscles[bound.id.slice(7)];
            assert.equal(muscle.minimum,bound.min/1000);
            if(!w.unknown.length)assert.equal(muscle.shortfall,Math.max(0,Math.ceil(bound.min/1000)-muscle.direct));
        }
    }
    const first=result.proposal.weeks[0],peak=result.proposal.weeks[15];
    const bench=w=>w.sessions.flatMap(s=>s.exercises).find(e=>e.exerciseId==='barbell_bench');
    assert.ok(bench(peak).prescription.reps[1]<bench(first).prescription.reps[1]);
    // The strength block keeps at least half of the last hypertrophy week.
    const lastHypertrophy=result.proposal.weeks[9].audit.workingSets;
    assert.ok(result.proposal.weeks.slice(10,15).every(w=>w.audit.workingSets>=Math.ceil(lastHypertrophy*.5)));
});
test('duplicate movement variants on one day cannot bypass the independent audit',()=>{
    const input={days:[{id:'upper',maximumSeconds:3600,overheadSeconds:420,maxVisits:4,maxBarbellVisits:1}],
        targets:[{id:'direct.chest',min:2000,preferred:4000,max:6000,weight:1}],
        options:['a','b'].map(id=>({id,exerciseId:id,dayId:'upper',barbell:false,
            exclusiveGroup:'horizontal_press',minimumVisitSets:2,maximumSets:4,requiredSets:0,
            setupSeconds:45,activeSeconds:35,restSeconds:90,credits:{'direct.chest':1000}}))};
    const result=constructWeek(input);
    assert.equal(result.status,'constructed_for_review');
    assert.equal(result.proposal.rows.length,1);
    assert.ok(auditConstructedWeek(input,[{optionId:'a',sets:2},{optionId:'b',sets:2}])
        .issues.includes('EXCLUSIVE_GROUP:upper'));
});

test('bounded alternative search resolves a local greedy dead end with unchanged hard constraints',()=>{
    const raw={days:['a','b'].map(id=>({id,maximumSeconds:600,overheadSeconds:0,maxVisits:1,maxBarbellVisits:0})),
        targets:[{id:'direct.chest',min:2000,preferred:2000,max:2000,weight:3},
            {id:'direct.triceps',min:2000,preferred:2000,max:2000,weight:1}],
        options:[['a-chest','a','direct.chest'],['a-triceps','a','direct.triceps'],
            ['b-chest','b','direct.chest']].map(([id,dayId,target])=>({
            id,dayId,exerciseId:id,barbell:false,minimumVisitSets:2,maximumSets:2,
            requiredSets:0,setupSeconds:45,activeSeconds:35,restSeconds:90,
            credits:{[target]:1000}}))};
    const result=constructWeek(raw);
    assert.equal(result.status,'constructed_for_review',JSON.stringify(result));
    assert.deepEqual(result.proposal.rows,[{optionId:'a-triceps',sets:2},{optionId:'b-chest',sets:2}]);
    assert.ok(result.evidence.alternativeSearch.attempts>1);
    assert.equal(auditConstructedWeek(raw,result.proposal.rows).status,'pass');
});

test('automatic cycle retains explicit slot methods and refuses unsupported advanced context',()=>{
    const raw=input();
    raw.progressionOverrides={'mon:barbell_bench':'linear','thu:incline_db_press':'double'};
    const result=planAutomaticCycle(raw);
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    for(const w of result.proposal.weeks){
        const all=w.sessions.flatMap(s=>s.exercises);
        const bench=all.find(e=>e.slotId==='mon:barbell_bench');
        const incline=all.find(e=>e.slotId==='thu:incline_db_press');
        assert.equal(bench.prescription.progressionMethod,'linear');
        assert.equal(bench.prescription.progressionSelection.source,'manual');
        assert.equal(incline.prescription.progressionMethod,'double');
    }
    raw.progressionOverrides={'mon:barbell_bench':'wave'};
    const blocked=planAutomaticCycle(raw);
    assert.equal(blocked.reason,'PROGRESSION_SELECTION_UNRESOLVED');
    assert.equal(blocked.proposal,null);
});

test('top/backoff style preserves full 18-week high-volume cycle dose, roster and all strength exposures',()=>{
    const raw=input(),baseline=planAutomaticCycle(raw),result=planAutomaticCycle({...raw,strengthStyle:'top_backoff'});
    assert.equal(baseline.status,'cycle_constructed_for_review',JSON.stringify(baseline.detail));
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    const weeks=result.proposal.weeks;
    assert.equal(weeks.length,18);
    const getRows=w=>w.sessions.flatMap(s=>s.exercises);
    const direct=(w,m)=>getRows(w).reduce((n,e)=>n+(raw.catalog.find(x=>x.id===e.exerciseId).muscles[m]?.credit===1?e.sets:0),0);
    for(const [i,w] of weeks.entries()){
        const prior=baseline.proposal.weeks[i];
        assert.equal(w.audit.status,'pass');
        assert.equal(w.audit.workingSets,prior.audit.workingSets);
        assert.deepEqual(getRows(w).map(e=>[e.slotId,e.sets]),getRows(prior).map(e=>[e.slotId,e.sets]));
        assert.equal(getRows(w).filter(e=>e.prescription.role.endsWith('_strength')).length,4);
        assert.ok(getRows(w).every(e=>e.sets>=2));
        for(const e of getRows(w)){
            const p=e.prescription;
            if(i>=10&&p.role==='primary_strength'){
                assert.equal(p.strengthScheme.sets,e.sets);
                assert.equal(p.strengthScheme.rows[0].kind,'top');
                assert.ok(p.strengthScheme.rows.slice(1).every(r=>r.kind==='backoff'));
            }else assert.equal(p.strengthScheme,undefined);
        }
    }
    const benchCurve=w=>getRows(w).find(e=>e.exerciseId==='barbell_bench').prescription.strengthScheme.curve;
    assert.deepEqual(weeks.slice(10,15).map(w=>benchCurve(w).topReps),[5,5,4,4,3]);
    // A peak's top sets run 3 then 2 reps (Haiden's SekuFit plan, Dec 25 2026).
    assert.deepEqual(weeks.slice(15).map(w=>benchCurve(w).topReps),[3,2,2]);
    assert.equal(benchCurve(weeks.at(-1)).stage,'taper');
    const focused=['chest','triceps','biceps','traps','forearms'];
    const exit=weeks[9],entry=weeks[10];
    for(const m of focused)assert.ok(direct(entry,m)>=Math.ceil(direct(exit,m)*.7),
        'Focused strength dose collapsed: '+m);
    console.log('PROFESSIONAL_STRENGTH_QUALITY',JSON.stringify(weeks.map(w=>({week:w.absoluteWeek,
        phase:w.phase,sets:w.audit.workingSets,focused:Object.fromEntries(focused.map(m=>[m,direct(w,m)])),
        maxSeconds:Math.max(...w.audit.days.map(d=>d.seconds))}))));
});

test('straight-curve option preserves full high-volume cycle dose and honors explicit progression overrides',()=>{
    const raw=input(),baseline=planAutomaticCycle(raw),result=planAutomaticCycle({...raw,strengthStyle:'straight_curve',
        progressionOverrides:{'tue:back_squat':'linear'}});
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    assert.equal(baseline.status,'cycle_constructed_for_review');
    const getRows=w=>w.sessions.flatMap(s=>s.exercises);
    const weeks=result.proposal.weeks,bench=w=>getRows(w).find(e=>e.slotId==='mon:barbell_bench').prescription;
    assert.deepEqual(weeks.slice(10,15).map(w=>bench(w).reps[0]),[5,5,4,4,3]);
    assert.deepEqual(weeks.slice(15).map(w=>bench(w).reps[0]),[3,2,2]);
    assert.deepEqual(weeks.slice(15).map(w=>bench(w).rir),[2,1,9]);
    for(const [i,w] of weeks.entries()){
        assert.equal(w.audit.status,'pass');
        assert.deepEqual(getRows(w).map(e=>[e.slotId,e.sets]),getRows(baseline.proposal.weeks[i]).map(e=>[e.slotId,e.sets]));
        assert.ok(getRows(w).every(e=>e.sets>=2));
        const squat=getRows(w).find(e=>e.slotId==='tue:back_squat').prescription;
        assert.equal(squat.progressionMethod,'linear');assert.equal(squat.straightCurve,undefined);
        assert.ok(getRows(w).filter(e=>e.prescription.straightCurve).every(e=>e.prescription.role==='primary_strength'));
    }
});

test('differentiated exposures preserve high-volume ULPPL roster and all authored anchor counts',()=>{
    const raw=input(),baseline=planAutomaticCycle(raw);
    raw.strengthStyle='top_backoff';
    for(const phase of raw.phases.slice(1))phase.anchors=phase.anchors.map(a=>({...a,exposure:
        a.dayId==='thu'?'moderate':a.dayId==='sat'?'light':'heavy'}));
    const result=planAutomaticCycle(raw);
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    assert.equal(baseline.status,'cycle_constructed_for_review');
    const rows=w=>w.sessions.flatMap(s=>s.exercises);
    const trace=[];
    for(const [i,w] of result.proposal.weeks.entries()){
        assert.equal(w.audit.status,'pass');
        assert.deepEqual(rows(w).map(e=>[e.slotId,e.sets]),rows(baseline.proposal.weeks[i]).map(e=>[e.slotId,e.sets]));
        assert.ok(rows(w).every(e=>e.sets>=2));
        if(i<10)continue;
        const byId=new Map(rows(w).map(e=>[e.slotId,e]));
        const bench=byId.get('mon:barbell_bench').prescription.strengthScheme.curve;
        const squat=byId.get('tue:back_squat').prescription.strengthScheme.curve;
        const incline=byId.get('thu:incline_db_press').prescription.straightCurve;
        const lighter=byId.get('sat:back_squat').prescription.straightCurve;
        assert.equal(incline.exposure,'moderate');assert.equal(lighter.exposure,'light');
        assert.equal(incline.topReps,Math.max(5,bench.topReps+1));assert.equal(lighter.topReps,squat.topReps+2);
        assert.ok(incline.topRir>=bench.topRir);assert.ok(lighter.topRir>=squat.topRir);
        trace.push({week:w.absoluteWeek,sets:w.audit.workingSets,heavy:[bench.topReps,bench.topRir],
            moderate:[incline.topReps,incline.topRir],light:[lighter.topReps,lighter.topRir]});
    }
    console.log('DIFFERENTIATED_WEEKLY_EXPOSURES',JSON.stringify(trace));
    raw.progressionOverrides={'thu:incline_db_press':'dynamic'};
    assert.equal(compileAutomaticIntent(raw).reason,'PROGRESSION_SELECTION_UNRESOLVED');
});
test('a third exposure is an authored choice, not an automatic change in split or anchor count',()=>{
    const raw=input();raw.split='full_body';
    raw.days=raw.days.slice(0,3).map(d=>({...d,intent:'full'}));
    raw.phases=[{id:'strength',phase:'strength_accumulation',weeks:5,anchors:[
        {dayId:'mon',exerciseId:'barbell_bench',sets:3,exposure:'heavy'},
        {dayId:'tue',exerciseId:'incline_db_press',sets:3,role:'secondary_strength',exposure:'moderate'},
        {dayId:'thu',exerciseId:'barbell_bench',sets:2,exposure:'light'}]}];
    const r=compileAutomaticIntent(raw);
    assert.equal(r.status,'automatic_intent_compiled',JSON.stringify(r));
    const anchors=r.contract.phases[0].visits.filter(v=>v.requiredSets>0);
    assert.deepEqual(anchors.map(v=>[v.dayId,v.exposure,v.requiredSets]),[['mon','heavy',3],['thu','light',2],['tue','moderate',3]]);
    assert.equal(r.contract.days.length,3);
    raw.phases[0].anchors.pop();
    assert.equal(compileAutomaticIntent(raw).contract.phases[0].visits.filter(v=>v.requiredSets>0).length,2);
});

test('automatic exposure distribution maintains all 18 weeks, exact lifts, strength and accessory sets',()=>{
    const raw=input(),baseline=planAutomaticCycle(raw);
    const auto={...raw,strengthExposureMode:'auto',strengthStyle:'top_backoff'};
    const result=planAutomaticCycle(auto);
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    assert.equal(baseline.status,'cycle_constructed_for_review');
    const expected=[['mon:barbell_bench','heavy'],['sat:back_squat','light'],
        ['thu:incline_db_press','moderate'],['tue:back_squat','heavy']];
    for(const block of result.exposureAssignments.slice(1))
        assert.deepEqual(block.assignments.map(a=>[a.slotId,a.exposure]),expected);
    for(const [i,w] of result.proposal.weeks.entries()){
        const rows=w=>w.sessions.flatMap(s=>s.exercises);
        assert.equal(w.audit.status,'pass');
        assert.deepEqual(rows(w).map(e=>[e.slotId,e.sets]),rows(baseline.proposal.weeks[i]).map(e=>[e.slotId,e.sets]));
        assert.ok(rows(w).every(e=>e.sets>=2));
        if(i<10)continue;
        for(const [slot,exposure] of expected){
            const p=rows(w).find(e=>e.slotId===slot).prescription;
            assert.equal(p.strengthScheme?.curve?.exposure??p.straightCurve?.exposure??'heavy',exposure);
            assert.ok(p.strengthScheme?.curve||p.straightCurve);
        }
    }
    const shuffled={...auto,phases:auto.phases.map(p=>({...p,anchors:[...p.anchors].reverse()}))};
    assert.deepEqual(compileAutomaticIntent(shuffled).exposureAssignments,result.exposureAssignments);
    console.log('AUTOMATIC_EXPOSURE_ASSIGNMENTS',JSON.stringify(result.exposureAssignments));
});
test('automatic distribution reserves authored and manual slots and does not manufacture extra exposures',()=>{
    const raw=input();raw.strengthExposureMode='auto';raw.strengthStyle='top_backoff';
    raw.progressionOverrides={'mon:barbell_bench':'linear'};
    raw.phases[1].anchors=raw.phases[1].anchors.map(a=>a.dayId==='sat'?{...a,exposure:'moderate'}:a);
    const r=compileAutomaticIntent(raw);assert.equal(r.status,'automatic_intent_compiled',JSON.stringify(r.detail));
    const anchors=r.contract.phases[1].visits.filter(v=>v.requiredSets>0);
    assert.equal(anchors.length,4);
    const byId=new Map(anchors.map(a=>[a.id,a]));
    assert.equal(byId.get('mon:barbell_bench').progressionSelection.method,'linear');
    assert.equal(byId.get('mon:barbell_bench').strengthStyle,undefined);
    assert.equal(byId.get('sat:back_squat').exposure,'moderate');
    assert.equal(byId.get('thu:incline_db_press').exposure,'moderate');
    assert.equal(byId.get('tue:back_squat').exposure,'heavy');
    assert.equal(compileAutomaticIntent({...raw,strengthExposureMode:'invalid'}).reason,'INVALID_STRENGTH_EXPOSURE_MODE');
    const novice=input();novice.athlete.experience='novice';novice.strengthExposureMode='auto';
    assert.ok(compileAutomaticIntent(novice).exposureAssignments.every(a=>a.assignments.length===0));
});

test('explicit percentage main-lift rows preserve automatic accessory construction and all authored anchors',()=>{
    const raw=input();raw.phases=[{...raw.phases[1],weeks:4}];
    const baseline=planAutomaticCycle(raw);
    const percent=structuredClone(raw);percent.strengthExposureMode='auto';
    percent.phases[0].anchors[0].percentage={scheme:'531'};
    const result=planAutomaticCycle(percent);
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    assert.equal(baseline.status,'cycle_constructed_for_review');
    const rows=w=>w.sessions.flatMap(s=>s.exercises);
    for(const [i,w] of result.proposal.weeks.entries()){
        assert.deepEqual(rows(w).map(e=>[e.slotId,e.sets]),rows(baseline.proposal.weeks[i]).map(e=>[e.slotId,e.sets]));
        const p=rows(w).find(e=>e.slotId==='mon:barbell_bench').prescription;
        assert.equal(p.progressionMethod,'percentage');
        assert.equal(p.percentageProtocol.week,i+1);
        assert.equal(p.percentageProtocol.rows.length,3);
        assert.equal(p.strengthScheme,undefined);assert.equal(p.straightCurve,undefined);
        assert.equal(w.audit.status,'pass');
    }
    percent.phases[0].anchors[0].sets=2;
    assert.equal(compileAutomaticIntent(percent).reason,'PERCENTAGE_ANCHOR_DOSE_OR_REP_CONFLICT');
    percent.phases[0].anchors[0].sets=3;
    percent.progressionOverrides={'mon:barbell_bench':'double'};
    assert.equal(compileAutomaticIntent(percent).reason,'PERCENTAGE_ANCHOR_CONFLICT');
});

test('explicit reviewed muscle bounds retain focused chest dose without changing default policy or weakening time limits',()=>{
    const raw=input();
    raw.athlete.volumeApproach='balanced';
    const baseline=referenceAthleteBounds(raw.athlete);
    assert.equal(baseline.status,'bounds_ready');
    raw.athlete.reviewedDoseBounds=[
        {id:'direct.chest',min:16000,preferred:18000,max:20000},
        {id:'fractional.chest',min:16000,preferred:18000,max:20000}];
    const snapshot=structuredClone(raw.athlete),bounds=referenceAthleteBounds(raw.athlete);
    assert.equal(bounds.status,'bounds_ready');
    assert.deepEqual(bounds.bounds.filter(t=>!t.id.endsWith('.chest')),baseline.bounds.filter(t=>!t.id.endsWith('.chest')));
    assert.equal(bounds.bounds.find(t=>t.id==='direct.chest').weight,baseline.bounds.find(t=>t.id==='direct.chest').weight);
    const result=planAutomaticCycle(raw);
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    const weeks=result.proposal.weeks;
    assert.equal(weeks.length,18);
    const definitions=new Map(raw.catalog.map(e=>[e.id,e]));
    const direct=w=>w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+(definitions.get(e.exerciseId).muscles.chest?.credit===1?e.sets:0),0);
    assert.ok(direct(weeks[9])>=16);
    // A strength block keeps about half the reviewed hypertrophy chest work
    // (Haiden's SekuFit plan) and holds it through the block.
    const strengthChest=weeks.slice(10,15).map(direct);
    assert.ok(Math.min(...strengthChest)>=Math.ceil(direct(weeks[9])*.4),String(weeks.map(direct)));
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');
        const chest=w.audit.ledgers.find(t=>t.id==='direct.chest');
        assert.equal(chest.actual,direct(w)*1000);
        assert.ok(chest.actual>=chest.min&&chest.actual<=chest.max);
        assert.ok(w.audit.days.every(d=>d.seconds<=7200));
        assert.ok(w.sessions.every(s=>s.exercises.every(e=>e.sets>=2)));
    }
    assert.deepEqual(raw.athlete,snapshot);
    assert.deepEqual(result.assumptions.reviewedDoseBounds,snapshot.reviewedDoseBounds);
    assert.deepEqual(planAutomaticCycle(raw),result);
    const invalid=structuredClone(raw.athlete);invalid.reviewedDoseBounds[0].id='direct.unknown';
    assert.equal(referenceAthleteBounds(invalid).reason,'INVALID_REVIEWED_ATHLETE_DOSE_BOUNDS');
    const conflict=structuredClone(raw.athlete);conflict.reviewedDoseBounds[1]={id:'fractional.chest',min:6000,preferred:8000,max:10000};
    assert.equal(referenceAthleteBounds(conflict).reason,'REVIEWED_DIRECT_FRACTIONAL_CONFLICT');
    const impossible={...raw,days:raw.days.map(d=>({...d,maximumSeconds:600}))};
    assert.notEqual(planAutomaticCycle(impossible).status,'cycle_constructed_for_review');
    console.log('REVIEWED_CHEST_DOSE',JSON.stringify(weeks.map(w=>({phase:w.phase,sets:w.audit.workingSets,chest:direct(w)}))));
});


test('automatic accumulation effort guards preserve constructed dose and roster while removing routine failure at high volume',()=>{
    const raw=input(),compiled=compileAutomaticIntent(raw);
    assert.equal(compiled.status,'automatic_intent_compiled');
    const guarded=planAutomaticCycle(raw,{focusedChestPhaseExperiment:false});
    const baseline=structuredClone(compiled.contract);
    for(const phase of baseline.phases)for(const v of phase.visits)delete v.effortContext;
    const original=planCycle(baseline);
    assert.equal(guarded.status,'cycle_constructed_for_review',JSON.stringify(guarded.detail));
    assert.equal(original.status,'cycle_constructed_for_review',JSON.stringify(original.detail));
    let beforeFailure=0,afterFailure=0,adjusted=0;
    const weeks=guarded.proposal.weeks;
    for(const [i,w] of weeks.entries()){
        const prev=original.proposal.weeks[i];
        assert.deepEqual(w.audit,prev.audit);
        assert.deepEqual(w.rows,prev.rows);
        const old=prev.sessions.flatMap(s=>s.exercises);
        const current=w.sessions.flatMap(s=>s.exercises);
        for(const [j,e] of current.entries()){
            const a=old[j],p=e.prescription;
            assert.equal(e.slotId,a.slotId);assert.equal(e.sets,a.sets);
            assert.deepEqual(p.reps,a.prescription.reps);
            if(w.phase!=='hypertrophy_accumulation'||p.role!=='hypertrophy_isolation'){
                const {effortContext,...prescribed}=p;
                assert.deepEqual(effortContext,{experience:'advanced',volumeApproach:'high_volume'});
                assert.deepEqual(prescribed,a.prescription);continue;
            }
            assert.ok(p.rir>=1);
            if(a.prescription.rir===0)beforeFailure+=a.sets;
            if(p.rir===0)afterFailure+=e.sets;
            if(p.rir!==a.prescription.rir){
                adjusted+=e.sets;
                assert.equal(p.effortAdjustment.reason,'HIGH_VOLUME_ACCUMULATION');
            }
        }
    }
    // The reference policy no longer takes isolations to failure, so the
    // guard has no failure set to raise and the dose and roster are unchanged.
    assert.equal(beforeFailure,0);assert.equal(afterFailure,0);assert.equal(adjusted,0);
    console.log('HIGH_VOLUME_EFFORT_GUARD',JSON.stringify({weeks:weeks.length,beforeFailure,afterFailure,
        adjusted,workingSets:weeks.map(w=>w.audit.workingSets),identicalDose:true,identicalRoster:true}));
});

test('selected productive chest policy preserves exact dose and roster under effort guard',()=>{
    const raw=input(),selected=planAutomaticCycle(raw);
    assert.equal(selected.status,'cycle_constructed_for_review');
    const policy=selected.assumptions.productiveChestSelection?.policy;
    assert.ok(policy,'explicit policy selection evidence');
    const reference=compileAutomaticIntent(raw,{focusedChestPhaseExperiment:false});
    const chosen=policy==='verified_reference'?reference:compileAutomaticIntent(raw,{focusedChestPhaseExperiment:true});
    const contract=structuredClone(chosen.contract);
    if(policy.startsWith('reference_'))for(const [i,p] of contract.phases.entries())if(p.phase===policy.slice('reference_'.length)){
        for(const k of ['targetCurves','targetMinimumCurves']){
            const old=reference.contract.phases[i][k];
            if(old===undefined)delete p[k];else p[k]=structuredClone(old);
        }
    }
    const replay=planCycle(contract);
    assert.deepEqual(replay.proposal.weeks,selected.proposal.weeks,'exact selected contract replays actual output');
    for(const p of contract.phases)for(const v of p.visits)delete v.effortContext;
    const unguarded=planCycle(contract);
    assert.equal(unguarded.status,'cycle_constructed_for_review');
    for(const [i,w] of selected.proposal.weeks.entries()){
        assert.deepEqual(w.audit,unguarded.proposal.weeks[i].audit);
        assert.deepEqual(w.rows,unguarded.proposal.weeks[i].rows);
        for(const e of w.sessions.flatMap(s=>s.exercises))
            if(w.phase==='hypertrophy_accumulation'&&e.prescription.role==='hypertrophy_isolation')
                assert.ok(e.prescription.rir>=1,'no routine isolation failure in high-volume accumulation');
    }
});

test('advanced high-volume lat work has a distinct direct floor and cannot be hidden by fractional rows',()=>{
    const raw=input();
    const bounds=referenceAthleteBounds(raw.athlete);
    const byId=id=>bounds.bounds.find(b=>b.id===id);
    assert.equal(byId('direct.lats').min,12000);
    assert.equal(byId('direct.lats').preferred,14000);
    assert.ok(byId('direct.lats').min>byId('region.lats').min);
    assert.ok(byId('direct.upper_back').min>0);
    const impossible=structuredClone(raw.athlete);
    impossible.reviewedDoseBounds=[{id:'region.lats',min:4000,preferred:6000,max:7000}];
    assert.equal(referenceAthleteBounds(impossible).reason,'REVIEWED_DIRECT_REGION_CONFLICT');
    const result=planAutomaticCycle(raw);
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result.detail));
    const weeks=result.proposal.weeks;
    assert.equal(weeks.length,18);
    const defs=new Map(raw.catalog.map(e=>[e.id,e]));
    const actual=w=>w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>{
        const ex=defs.get(e.exerciseId);
        const lat=ex.legacyPart!=='upper_back'&&(ex.legacyPart==='lats'||
            ['vertical_pull','shoulder_extension'].includes(ex.movementFamily));
        return n+(lat&&ex.muscles.back?.credit===1?e.sets:0);
    },0);
    for(const w of weeks){
        const direct=w.audit.ledgers.find(t=>t.id==='direct.lats');
        const total=w.audit.ledgers.find(t=>t.id==='region.lats');
        assert.equal(direct.actual,1000*actual(w));
        assert.ok(direct.actual>=direct.min&&direct.actual<=total.actual);
        assert.ok(w.audit.days.every(d=>d.seconds<=7200));
    }
    assert.ok(weeks.slice(0,10).every(w=>actual(w)>=10));
    assert.ok(actual(weeks[9])>=12);
    console.log('DIRECT_LAT_DOSE',JSON.stringify(weeks.map(w=>({phase:w.phase,sets:w.audit.workingSets,directLats:actual(w)}))));
});

test('seven direct lat sets plus indirect work cannot pass a higher direct minimum',()=>{
    const catalog=[
        {id:'lat-pulldown',legacyPart:'lats',movementFamily:'vertical_pull',muscles:{back:{credit:1}},
            flags:{barbell:false,bodyweight:false},equipment:['machine']},
        {id:'upper-row',legacyPart:'upper_back',movementFamily:'horizontal_pull',muscles:{back:{credit:1}},
            flags:{barbell:false,bodyweight:false},equipment:['machine']}
    ];
    const raw={catalog,days:['a','b'].map(id=>({id,maximumSeconds:3600,overheadSeconds:0,
        maxVisits:2,maxBarbellVisits:0})),equipment:['machine'],allowBodyweight:false,excludedExerciseIds:[],
        targets:[{id:'direct.lats',min:10000,preferred:12000,max:16000,weight:3},
            {id:'region.lats',min:10000,preferred:12000,max:20000,weight:3},
            {id:'direct.upper_back',min:4000,preferred:8000,max:16000,weight:2}],
        visits:[['a','lat-pulldown'],['b','upper-row']].map(([dayId,exerciseId])=>({
            id:dayId+':'+exerciseId,dayId,exerciseId,requiredSets:0,minimumVisitSets:2,
            maximumSets:8,setupSeconds:30,activeSeconds:30,restSeconds:60}))};
    const adapted=catalogWeekContract(raw);
    assert.equal(adapted.status,'ready_for_construction');
    const audit=auditConstructedWeek(adapted.contract,[{optionId:'a:lat-pulldown',sets:7},
        {optionId:'b:upper-row',sets:8}]);
    assert.equal(audit.status,'fail');
    assert.deepEqual(audit.issues,['DOSE:direct.lats']);
    const ledger=id=>audit.ledgers.find(t=>t.id===id);
    assert.equal(ledger('direct.lats').actual,7000);
    assert.equal(ledger('region.lats').actual,10200);
    assert.equal(ledger('direct.upper_back').actual,8000);
});
test('building the same cycle again gives an equal answer that callers can change freely',()=>{
    const first=planAutomaticCycle(input()),again=planAutomaticCycle(input());
    assert.equal(first.status,'cycle_constructed_for_review');
    assert.deepEqual(again,first);
    first.proposal.weeks.length=0;
    assert.deepEqual(planAutomaticCycle(input()),again);
    const other=input();other.phases[0].weeks=9;
    assert.notDeepEqual(planAutomaticCycle(other),again);
});

test('a shorter roster cannot trade a met direct target for surplus elsewhere',async()=>{
    const {keepsCompactDose}=await import('./automatic-intent.mjs');
    const week=(visits,biceps,triceps)=>({audit:{days:[{visits}],ledgers:[
        {id:'direct.biceps',preferred:10000,actual:biceps*1000},
        {id:'direct.triceps',preferred:10000,actual:triceps*1000}]}});
    const full=week(9,10,10);
    assert.equal(keepsCompactDose(full,week(8,9,11)),false);
    assert.equal(keepsCompactDose(full,week(8,10,10)),true);
});
