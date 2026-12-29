import test from 'node:test';
import assert from 'node:assert/strict';
import {strengthSelections,strengthView} from './strength-view.mjs';
const row=(id,scope,cross)=>({scope,crossExerciseEstimate:cross,identity:{exerciseId:id}});
test('only a lift with a standard of its own is selected for the score',()=>{
    const d={standards:{choices:{'bb-bench':[row('barbell_bench','a',false)],'db-rdl':[row('db_rdl','b',true)],none:[]}}};
    assert.deepEqual(strengthSelections(d),{'bb-bench':'a'});
    assert.deepEqual(strengthSelections({standards:{status:'x'}}),{});
});
test('an unavailable dashboard gives its reason, never a score',()=>{
    assert.deepEqual(strengthView({status:'y',reason:'Z'}),{status:'strength_unavailable',reason:'Z'});
});
test('score over time comes from the engine trend, with the change since the first point and six level bands',()=>{
    const d={status:'strength_dashboard_ready',displayUnit:'lb',standards:{status:'strength_standards_ready',choices:{},selected:[],patterns:[],overall:31,overallLevel:'Novice'},
        trend:{status:'strength_standards_trend_ready',points:[{at:1,overall:22},{at:2,overall:27},{at:3,overall:31}]}};
    const v=strengthView(d,{bodyWeight:{value:189,unit:'lb'},settings:{reference:'male'},age:32});
    assert.deepEqual(v.trend.points,[{at:1,score:22},{at:2,score:27},{at:3,score:31}]);
    assert.equal(v.trend.change,9);
    assert.deepEqual(v.trend.bands.map(b=>[b.name,b.from,b.to]),[['Untrained',0,20],['Beginner',20,40],['Novice',40,60],['Intermediate',60,80],['Advanced',80,100],['Elite',100,100]]);
    assert.deepEqual(v.levelNames,['Untrained','Beginner','Novice','Intermediate','Advanced','Elite']);
    assert.deepEqual(strengthView({...d,trend:null}).trend,{points:[],change:null,bands:v.trend.bands});
});
