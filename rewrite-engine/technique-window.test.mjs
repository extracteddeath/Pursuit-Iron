import test from 'node:test';
import assert from 'node:assert/strict';
import {compileTechnique} from './technique-policy.mjs';
import {planCycle} from './phase-policy.mjs';
import {EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
const ex=EXERCISE_MAP.get('cable_fly');
const automaticTechniques={enabled:true,startWeek:6,endWeek:10,weeklyMaximum:1,dailyMaximum:1,
    maximumAffectedDailyMilliSets:6000,experience:'advanced',musclePriorities:{chest:'high'},allowedTypes:['lengthened_partials']};
const phase={id:'growth',phase:'hypertrophy_accumulation',weeks:10,automaticTechniques,
    doseCurve:{entryPermille:1000,exitPermille:1000},minimumWorkingSets:2,maximumWorkingSets:2,
    minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null,
    days:[{id:'d1',maximumSeconds:600,overheadSeconds:0,minVisits:1,maxVisits:1,maxBarbellVisits:0}],
    visits:[{id:'d1:fly',exerciseId:ex.id,dayId:'d1',role:'hypertrophy_isolation',requiredSets:2,
        minimumVisitSets:2,maximumSets:2,setupSeconds:45,activeSeconds:35,restSeconds:90}],
    recoveryBudgets:[{id:'stress',dimension:'systemic',maximumPoints:8,dayIds:['d1']}]};
const input={policyVersion:'explicit-phase-curves-v1',catalog:[ex],equipment:['cable'],allowBodyweight:false,
    excludedExerciseIds:[],athleteDoseBounds:[{id:'direct.chest',min:2000,preferred:2000,max:4000,weight:1}],
    phases:[phase,{...phase,id:'strength',phase:'strength_accumulation',weeks:5,automaticTechniques:{...automaticTechniques,startWeek:1,endWeek:5}},{...phase,id:'peak',phase:'peak',weeks:3,automaticTechniques:{...automaticTechniques,startWeek:1,endWeek:3}}]};

// One stable lift isolates the calendar and cost rules from roster selection.
function run(settings={},overrides={}){
    const growth={...phase,...overrides,automaticTechniques:{...automaticTechniques,...settings}};
    return planCycle({...input,phases:[growth,...input.phases.slice(1)]});
}
function selected(result){
    assert.equal(result.status,'cycle_constructed_for_review',result.reason);
    return result.proposal.weeks.filter(w=>w.techniqueEvidence.added.length).map(w=>w.absoluteWeek);
}

test('late hypertrophy window prices only the selected final sets over 10/5/3 weeks',()=>{
    const result=run({slotIds:['d1:fly']});
    assert.deepEqual(selected(result),[6,7,8,9,10]);
    assert.equal(result.proposal.weeks.length,18);
    for(const w of result.proposal.weeks){
        const lift=w.sessions[0].exercises[0],extension=lift.prescription.advancedTechnique;
        const active=w.absoluteWeek>=6&&w.absoluteWeek<=10;
        assert.equal(lift.sets,2);
        assert.equal(!!extension,active);
        assert.equal(w.audit.days[0].seconds,205+(active?25:0));
        if(active){
            assert.equal(extension.appliesTo,'last_working_set');
            assert.equal(extension.extraDoseCredit,0);
            assert.deepEqual(extension.stages[0].reps,[4,6]);
        }
    }
});

test('reviewed windows are inclusive and optional, with no spill into other slots',()=>{
    assert.deepEqual(selected(run({startWeek:7,endWeek:8})),[7,8]);
    assert.deepEqual(selected(run({startWeek:undefined,endWeek:undefined})),[1,2,3,4,5,6,7,8,9,10]);
    assert.deepEqual(selected(run({slotIds:['d2:fly']})),[]);
    for(const settings of [{startWeek:0},{endWeek:11},{startWeek:7,endWeek:6},{startWeek:1.5},
        {slotIds:[]},{slotIds:['d1:fly','d1:fly']}]){
        assert.equal(run(settings).reason,'AUTOMATIC_TECHNIQUES_REFUSED');
    }
});

test('late eligibility never bypasses the clock or recovery budget',()=>{
    assert.deepEqual(selected(run({}, {days:[{...phase.days[0],maximumSeconds:229}]})),[]);
    assert.deepEqual(selected(run({}, {recoveryBudgets:[{...phase.recoveryBudgets[0],maximumPoints:2}]})),[]);
    assert.deepEqual(selected(run({}, {recoveryBudgets:[]})),[]);
});

test('lengthened work remains exercise specific and excludes heavy barbell lifts',()=>{
    const partials=id=>compileTechnique(EXERCISE_MAP.get(id),'hypertrophy_isolation',
        'hypertrophy_accumulation','advanced','lengthened_partials');
    for(const id of ['cable_lateral_raise','inc-curl','overhead_cable_triceps','seated_leg_curl',
        'seated-calf','cable_fly','rear-fly','lying-db-ext']){
        assert.equal(partials(id).status,'technique_compiled',id);
    }
    for(const id of ['barbell_bench','barbell_row','back_squat','rdl','skullcrusher']){
        assert.ok(EXERCISE_MAP.has(id));
        assert.equal(partials(id).status,'technique_unresolved');
    }
});

test('additional partial variants require a reviewed slot in automatic mode',()=>{
    const calf=EXERCISE_MAP.get('seated-calf');
    const build=slotIds=>planCycle({...input,catalog:[calf],equipment:calf.equipment,
        athleteDoseBounds:[{...input.athleteDoseBounds[0],id:'direct.calves'}],
        phases:[{...phase,visits:[{...phase.visits[0],id:'d1:calf',exerciseId:calf.id}],
            automaticTechniques:{...automaticTechniques,slotIds,musclePriorities:{calves:'high'}}}]});
    assert.deepEqual(selected(build(undefined)),[]);
    assert.deepEqual(selected(build(['d1:calf'])),[6,7,8,9,10]);
});
