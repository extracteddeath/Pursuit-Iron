import test from 'node:test';
import assert from 'node:assert/strict';
import {issueWorkout,reduceWorkout} from './session-runtime.mjs';
import {ACHIEVEMENT_DEFINITIONS,achievementLevel,reviewAchievements} from './achievements.mjs';
const day=s=>Date.parse(s);
function workout(id,at,exerciseId,load,reps=5,unit='lb',skip=false){
    const identity={exerciseId,slotId:'lift',gymId:'gym',equipmentInstanceId:'rack',attachmentId:'none'};
    let result=issueWorkout({workoutId:id,planRevision:'p',issuedAt:at,
        exercises:[{identity,unit,progressionContext:{phase:'hypertrophy_accumulation',method:'double',sets:1,reps:[6,10],rir:2},
            targets:[{kind:'warmup',load:100,reps:5,rir:4,unit,restSeconds:30,owner:'prescription'},
                {kind:'working',load:225,reps:8,rir:2,unit,restSeconds:90,owner:'prescription'}]}]});
    assert.equal(result.status,'session_ready',JSON.stringify(result));let s=result.state;
    const apply=(type,extra={})=>{
        const r=reduceWorkout(s,{id:'e'+(s.revision+1),workoutId:s.workoutId,type,
            expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
        assert.equal(r.status,'session_ready',JSON.stringify(r));s=r.state;
    };
    for(const row of s.rows)if(skip&&row.kind==='working')apply('skip',{rowId:row.id});
        else apply('complete',{rowId:row.id,actual:{load:row.kind==='warmup'?900:load,reps:row.kind==='warmup'?5:reps,rir:2,unit}});
    apply('finish');return s;
}
const badge=(v,id)=>v.milestones.find(x=>x.id===id);
test('achievement catalog preserves 55 milestone identifiers and incumbent XP curve',()=>{
    assert.equal(ACHIEVEMENT_DEFINITIONS.length,55);
    assert.equal(new Set(ACHIEVEMENT_DEFINITIONS.map(x=>x.id)).size,55);
    assert.equal(achievementLevel(0,[]).level,1);
    assert.deepEqual(achievementLevel(1,[{id:'first',done:true}]),{level:2,xp:18,xpIntoLevel:10,xpForLevel:24,progress:10/24,title:'Newcomer'});
    assert.equal(achievementLevel(1,[{id:'first',done:true},{id:'first',done:true}]).reason,'INVALID_ACHIEVEMENT_LEVEL_INPUT');
});
test('achievements replay actual working sets, mixed units and PRs rather than targets or cached state',()=>{
    const a=workout('a',day('2026-11-01T12:00Z'),'barbell_bench',100,5);
    const b=workout('b',day('2026-11-08T12:00Z'),'barbell_bench',120,5);
    const c=workout('c',day('2026-11-15T12:00Z'),'back_squat',45.36,5,'kg');
    const d=workout('d',day('2026-11-22T12:00Z'),'pullup',0,8);
    const h=[a,b,c,d],options={timeZone:'America/New_York',bodyWeight:{value:120,unit:'lb'}};
    const v=reviewAchievements(h,options);
    assert.equal(v.status,'achievements_ready',JSON.stringify(v));
    assert.equal(v.stats.n,4);assert.equal(v.stats.totalSets,4);assert.equal(v.stats.totalReps,23);
    assert.ok(Math.abs(v.stats.totalVol-(1100+45.36/.45359237*5))<1e-8);
    assert.equal(v.stats.prs,1);assert.equal(v.stats.bestPrDay,1);assert.equal(v.stats.best,4);
    assert.equal(badge(v,'pr1').done,true);assert.equal(badge(v,'bwBench').done,true);
    assert.equal(badge(v,'bigThree4').done,false);assert.equal(badge(v,'bigThree4').value,null);
    assert.equal(badge(v,'hours10').value,null);
    assert.deepEqual(reviewAchievements([...h].reverse(),options),v);
    const edited=structuredClone(h);edited[0].rows[1].actual.load=9000;
    assert.deepEqual(reviewAchievements(edited,options),v);
    assert.equal(reviewAchievements([...h,a],options).status,'achievements_unresolved');
    assert.equal(reviewAchievements(h,{timeZone:'bad-zone'}).reason,'INVALID_REPORTING_ZONE');
    const partial=reviewAchievements(h,{unmatchedHistoryCount:3});
    assert.equal(partial.coverage,'partial_replay_history');assert.equal(badge(partial,'week3').value,null);
});
test('calendar consistency is explicit and works across daylight saving changes and missing weeks',()=>{
    const dates=['2026-10-26T10:00Z','2026-10-28T10:00Z','2026-10-30T10:00Z',
        '2026-11-02T11:00Z','2026-11-04T11:00Z','2026-11-06T11:00Z',
        '2026-11-09T11:00Z','2026-11-11T11:00Z','2026-11-13T11:00Z',
        '2026-11-16T11:00Z','2026-11-18T11:00Z','2026-11-20T11:00Z',
        '2026-12-07T11:00Z'];
    const h=dates.map((d,i)=>workout('date'+i,day(d),'barbell_bench',100));
    const v=reviewAchievements(h,{timeZone:'America/New_York',catalog:[{id:'barbell_bench',legacyPart:'chest'}]});
    assert.equal(v.status,'achievements_ready');
    assert.equal(v.stats.bestFullRun,4);assert.equal(v.stats.best,4);assert.equal(v.stats.maxInWeek,3);
    assert.equal(v.stats.earlyBird,13);assert.equal(v.stats.comeback,1);assert.equal(v.stats.bestPartsWeek,1);
    assert.equal(badge(v,'fullmonth').done,true);assert.equal(badge(v,'earlybird').done,true);
    assert.equal(badge(v,'comeback').done,true);
});
