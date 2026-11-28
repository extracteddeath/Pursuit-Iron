import assert from 'node:assert/strict';
import fs from 'node:fs';
import {generateNextCycleForShell,advanceNextCycleForShell,autoCoachNextRoundSettings,queueAutoCoachNextRoundSettings,autoCoachAdvanceSource,EXERCISES,STORE_VERSION,parseStoredData,prepareCycleRolloverRecords,auditShellVolume} from '../modules/engine-api.js';
import {config,ids,completedHistory} from './m265-generation-fixture.mjs';
const built=generateNextCycleForShell({templateId:'auto_coach',config:{...config,goal:'hypertrophy',experience:'beginner',days:2,split:'full_body',session:'s90'},seed:14001,legacyExercises:EXERCISES,makeId:ids('r18')});
const pristine=JSON.stringify(built);let cycle=built.cycle,saved=built.blocks,p=saved[0],history=[];
const original=autoCoachNextRoundSettings(cycle);
const next={...original,goal:'strength',days:3,split:'full_body',session:'s90',strengthPreferences:{bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}};
assert.throws(()=>queueAutoCoachNextRoundSettings(cycle,{...next,days:1},EXERCISES),/compatible/);
assert.throws(()=>queueAutoCoachNextRoundSettings(cycle,{...next,strengthPreferences:{bench_press:{priority:'primary',frequency:4}}},EXERCISES),/frequency/);
assert.throws(()=>queueAutoCoachNextRoundSettings(cycle,{...next,focus:{chest:2,biceps:2,triceps:2}},EXERCISES),/focus/);
assert.throws(()=>queueAutoCoachNextRoundSettings({...cycle,done:true},next,EXERCISES),/running/);
let queued=queueAutoCoachNextRoundSettings(cycle,next,EXERCISES);
assert.deepEqual(queueAutoCoachNextRoundSettings(queued,null,EXERCISES),cycle);
assert.equal(JSON.stringify(built),pristine);
assert.deepEqual(queued.nextEngineCycle.baseRequest,cycle.nextEngineCycle.baseRequest);
assert.deepEqual(queued.nextEngineCycle.baseConfig,cycle.nextEngineCycle.baseConfig);
cycle=queued;
const reload=()=>{const r=parseStoredData(JSON.stringify({v:STORE_VERSION,saved,cycles:[cycle],history,pinnedId:p.id}));cycle=r.cycles[0];saved=r.saved;history=r.history;p=saved.find(x=>x.id===r.pinnedId);};
reload();assert.deepEqual(autoCoachNextRoundSettings(cycle),next);
for(let i=0;i<5;i++){
    history.push(...completedHistory(p));const before=JSON.stringify({cycle,p,saved,history});
    const source=autoCoachAdvanceSource(cycle,saved,history);assert.ok(source);
    assert.equal(autoCoachAdvanceSource(cycle,structuredClone(saved),structuredClone(history)),source);
    const corrected=structuredClone(history);corrected.at(-1).updatedAt+=1;Object.values(corrected.at(-1).perf)[0].sets[0].r+=1;
    assert.notEqual(autoCoachAdvanceSource(cycle,saved,corrected),source);
    assert.notEqual(autoCoachAdvanceSource(queueAutoCoachNextRoundSettings(cycle,null,EXERCISES),saved,history),source);
    assert.notEqual(autoCoachAdvanceSource(cycle,saved.map(b=>b.id===p.id?{...b,name:b.name+" edit"}:b),history),source);
    assert.equal(autoCoachAdvanceSource(cycle,saved.filter(b=>b.id!==p.id),history),null);
    const result=advanceNextCycleForShell({cycle,activeProgram:p,history,legacyExercises:EXERCISES,makeId:ids('r18-advance-'+i)});
    assert.equal(JSON.stringify({cycle,p,saved,history}),before);
    if(result.continuation){
        const tx=prepareCycleRolloverRecords({cycle,completed:result.cycle,successor:result.continuation,saved,cycles:[cycle],history});
        assert.throws(()=>prepareCycleRolloverRecords({cycle,completed:result.cycle,successor:result.continuation,saved,cycles:[queueAutoCoachNextRoundSettings(cycle,null,EXERCISES)],history}),{code:"NEXT_CYCLE_INCOMPLETE"});
        const app=fs.readFileSync(new URL("../modules/App.js",import.meta.url),"utf8");assert.match(app,/setPendingAutoCoachAdvance\(\{cycleId:cycle.id,pinnedId,source:reviewSource,advanced\}\);\s*return;/);assert.match(app,/autoCoachAdvanceSource\(cycle,saved,history\)!==review.source/);assert.match(app,/onClick:confirmAutoCoachAdvance/);
        const successor=tx.cycles.at(-1);assert.equal(successor.nextEngineCycle.autoCoach.round,2);assert.equal(successor.nextEngineCycle.autoCoach.goal,'strength');
        assert.equal(successor.nextEngineCycle.baseConfig.days,3);assert.equal(successor.nextEngineCycle.baseConfig.split,'full_body');assert.equal(successor.nextEngineCycle.baseConfig.goal,'strength');
        assert.deepEqual(successor.nextEngineCycle.baseConfig.strengthPreferences,next.strengthPreferences);assert.equal(successor.nextEngineCycle.pendingPreferences,undefined);
        assert.deepEqual(successor.nextEngineCycle.baseRequest.equipment,cycle.nextEngineCycle.baseRequest.equipment);
        assert.deepEqual(tx.saved.slice(0,saved.length),saved);assert.deepEqual(tx.cycles[0].nextEngineCycle.baseConfig,cycle.nextEngineCycle.baseConfig);
        assert.ok(result.continuation.blocks.every(b=>b.days.length===3&&auditShellVolume(b,EXERCISES).issues.length===0));
        console.log(`PASS queued preference edit: ${i+1} advances, goal and schedule change at rollover, old blocks/history untouched; ${history.length} synthetic workout records`);process.exit(0);
    }
    assert.deepEqual(result.cycle.nextEngineCycle.pendingPreferences,next);assert.deepEqual(result.cycle.nextEngineCycle.baseConfig,cycle.nextEngineCycle.baseConfig);
    cycle=result.cycle;p=result.nextProgram;saved=saved.map(b=>b.id===p.id?p:b);reload();
}
assert.fail('No successor round');
