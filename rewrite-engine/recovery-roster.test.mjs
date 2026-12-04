import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {constructCycle} from './construct-cycle.mjs';
import {catalogWeekContract} from './catalog-contract.mjs';
import {constructWeek,auditConstructedWeek} from './construct-week.mjs';

const catalog=EXERCISES.filter(e=>['barbell_bench','machine_press','cable_fly'].includes(e.id));
assert.equal(catalog.length,3);
const day=(id,intent='upper')=>({id,intent,maximumSeconds:3600,overheadSeconds:420,maxVisits:4,maxBarbellVisits:1});
const visit=(exerciseId,dayId,requiredSets=0)=>({id:dayId+':'+exerciseId,exerciseId,dayId,
    requiredSets,minimumVisitSets:2,maximumSets:4,setupSeconds:45,activeSeconds:35,restSeconds:90});
const target=(min,preferred,max)=>({id:'direct.chest',min:min*1000,preferred:preferred*1000,max:max*1000,weight:1});
const base={catalog,equipment:['barbell','rack','bench','machine','cable'],
    excludedExerciseIds:[],allowBodyweight:false};
const week=(visits,targets=[target(4,4,8)])=>({days:[day('mon'),day('thu')],visits,targets,
    minimumWorkingSets:0,maximumWorkingSets:40,
    minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null});
const cycle=(weeks)=>({...base,blocks:[{id:'one',phase:'hypertrophy_accumulation',weeks}]});

test('scoped stress cap participates in search and independently rejects overload',()=>{
    const visits=[visit('barbell_bench','mon'),visit('machine_press','mon'),visit('cable_fly','thu')];
    const budgets=[{id:'mon.systemic',dimension:'systemic',dayIds:['mon'],maximumPoints:0}];
    const adapted=catalogWeekContract({...base,...week(visits),recoveryBudgets:budgets});
    assert.equal(adapted.status,'ready_for_construction');
    const result=constructWeek(adapted.contract);
    assert.equal(result.status,'constructed_for_review');
    assert.deepEqual(result.proposal.rows,[{optionId:'thu:cable_fly',sets:4}]);
    assert.ok(auditConstructedWeek(adapted.contract,[{optionId:'mon:barbell_bench',sets:4}])
        .issues.includes('DOSE:fatigue.mon.systemic'));
    const required=catalogWeekContract({...base,...week([visit('barbell_bench','mon',2),visits[2]]),
        recoveryBudgets:budgets});
    assert.equal(constructWeek(required.contract).reason,'REQUIRED_VISIT_CONFLICT');
});
test('scoped fatigue budgets refuse unknown metadata for required visits',()=>{
    const missing=catalog.map(e=>e.id==='barbell_bench'?{...e,fatigue:{}}:e);
    const result=catalogWeekContract({...base,catalog:missing,
        ...week([visit('barbell_bench','mon',2),visit('cable_fly','thu')]),
        recoveryBudgets:[{id:'weekly',dimension:'systemic',dayIds:['mon','thu'],maximumPoints:80}]});
    assert.equal(result.reason,'UNKNOWN_OR_INVALID_FATIGUE_METADATA');
});
test('previous roster is explicitly protected and cannot be silently removed',()=>{
    const first=week([visit('barbell_bench','mon',2),visit('cable_fly','thu',2)]);
    const next=week([visit('barbell_bench','mon'),visit('cable_fly','thu')]);
    next.retainPreviousVisits=true;
    const result=constructCycle(cycle([first,next]));
    assert.equal(result.status,'cycle_constructed_for_review');
    assert.deepEqual(result.proposal.weeks[1].rosterChanges,{
        retained:['mon:barbell_bench','thu:cable_fly'],added:[],removed:[]
    });
    const removed={...next,visits:[visit('barbell_bench','mon')]};
    assert.equal(constructCycle(cycle([first,removed])).reason,'REQUIRED_ROSTER_UNAVAILABLE');
    const changed={...next,days:[day('mon','push'),day('thu')]};
    assert.equal(constructCycle(cycle([first,changed])).reason,'UNAUTHORIZED_IN_BLOCK_SPLIT_CHANGE');
});
