import test from 'node:test';
import assert from 'node:assert/strict';
import {issueWorkout,reduceWorkout} from './session-runtime.mjs';
import {reviewStrengthClub} from './strength-club.mjs';

function workout(n,exerciseId,load,reps=1,unit='lb',gymId='gym'){
    const identity={exerciseId,slotId:'lift',gymId,equipmentInstanceId:'rack',attachmentId:'none'};
    let result=issueWorkout({workoutId:'club:'+n,planRevision:'p',issuedAt:n*100000,
        exercises:[{identity,unit,progressionContext:{phase:'hypertrophy_accumulation',method:'double',sets:1,reps:[6,10],rir:2},
            targets:[{kind:'warmup',load:100,reps:5,rir:4,unit,restSeconds:30,owner:'prescription'},
                {kind:'working',load:225,reps:8,rir:2,unit,restSeconds:90,owner:'prescription'}]}]});
    assert.equal(result.status,'session_ready',JSON.stringify(result));let state=result.state;
    const apply=(type,extra={})=>{
        result=reduceWorkout(state,{id:'e'+(state.revision+1),workoutId:state.workoutId,type,
            expectedRevision:state.revision,at:state.lastEventAt+1000,...extra});
        assert.equal(result.status,'session_ready',JSON.stringify(result));state=result.state;
    };
    for(const row of state.rows)apply('complete',{rowId:row.id,
        actual:{load:row.kind==='warmup'?900:load,reps:row.kind==='warmup'?5:reps,rir:2,unit}});
    apply('finish');return state;
}
test('strength club: only exact lift IDs and performed working loads, not warmups or targets',()=>{
    const history=[workout(1,'back_squat',365),workout(2,'barbell_bench',275),
        workout(3,'conventional_deadlift',360),workout(4,'incline_smith',900),workout(5,'rdl',900)];
    const a=reviewStrengthClub(history);
    assert.equal(a.status,'strength_club_review');assert.equal(a.total,1000);
    assert.equal(a.actualAchievement,true);assert.equal(a.current,1000);assert.equal(a.next,1200);
    assert.equal(a.isCompetitionTotal,false);assert.deepEqual(a.reached,[600,800,1000]);
    assert.deepEqual(reviewStrengthClub([...history].reverse()),a);
    const tampered=structuredClone(history);tampered[0].rows[1].actual.load=999;
    assert.deepEqual(reviewStrengthClub(tampered),a);
    assert.equal(reviewStrengthClub([...history,history[0]]).status,'strength_club_unresolved');
});
test('strength club: estimates and partial totals never award actual achievement',()=>{
    const h=[workout(1,'back_squat',300,5),workout(2,'barbell_bench',250,5),workout(3,'conventional_deadlift',350,5)];
    const a=reviewStrengthClub(h),e=reviewStrengthClub(h,{mode:'estimated'});
    assert.equal(a.total,900);assert.equal(a.inThousand,false);
    assert.equal(e.total,1050);assert.equal(e.inThousand,true);assert.equal(e.actualAchievement,false);
    const p=reviewStrengthClub(h.slice(0,2));assert.equal(p.complete,false);assert.deepEqual(p.reached,[]);
    assert.equal(p.rows[2].source,null);assert.equal(reviewStrengthClub([]).hasAny,false);
    assert.equal(reviewStrengthClub(h,{unit:'stone'}).status,'strength_club_unresolved');
});
test('strength club: mixed-unit real performance retains source and no rounding across achievement boundary',()=>{
    const h=[workout(1,'back_squat',180,1,'kg'),workout(2,'barbell_bench',250),
        workout(3,'conventional_deadlift',350),workout(4,'barbell_bench',115,1,'kg','other')];
    const a=reviewStrengthClub(h),b=reviewStrengthClub(h,{unit:'kg'});
    assert.equal(a.rows[1].source.gymId,'other');assert.equal(a.rows[1].source.sourceUnit,'kg');
    assert.ok(Math.abs(a.totalLb-b.totalLb)<1e-9);
    assert.ok(Math.abs(a.total*0.45359237-b.total)<1e-9);
    assert.equal(a.actualAchievement,b.actualAchievement);
    const near=[workout(5,'back_squat',365),workout(6,'barbell_bench',275),workout(7,'conventional_deadlift',359.99)];
    assert.equal(reviewStrengthClub(near).actualAchievement,false);
});
