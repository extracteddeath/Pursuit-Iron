import assert from 'node:assert/strict';
import fs from 'node:fs';
import {generateNextCycleForShell,advanceNextCycleForShell,autoCoachNextRoundSettings,queueAutoCoachNextRoundSettings,autoCoachAdvanceSource,EXERCISES,STORE_VERSION,parseStoredData,prepareCycleRolloverRecords,auditShellVolume} from '../modules/engine-api.js';
import {config,ids,completedHistory} from './m265-generation-fixture.mjs';
// The coached phase decision must change a real unissued peak preview,
// rather than merely label the old template differently.
{
    const settings={...config,goal:'both',experience:'intermediate',split:'upper_lower',days:4,session:'s120',
        strengthPreferences:{bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},
            back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}};
    const initial=generateNextCycleForShell({templateId:'auto_coach',config:settings,seed:34410,legacyExercises:EXERCISES,makeId:ids('r18-peak'),adaptTrainingSplit:false});
    let c=initial.cycle,p=initial.blocks[0],history=completedHistory(p);
    const first=advanceNextCycleForShell({cycle:c,activeProgram:p,history,legacyExercises:EXERCISES,makeId:ids('r18-peak-first')});
    assert.equal(first.nextProgram.nextEngine.program.phase,'strength_accumulation');
    c=first.cycle;p=first.nextProgram;
    const currentHistory=completedHistory(p);
    history=[...history,...currentHistory];
    const normal=advanceNextCycleForShell({cycle:c,activeProgram:p,history,legacyExercises:EXERCISES,makeId:ids('r18-peak-normal')});
    assert.equal(normal.nextProgram.nextEngine.program.phase,'peak');
    const cautious=structuredClone(history);
    for(const row of cautious.slice(-5))row.feedbackRaw={chest:{sore:'sore'}};
    const before=JSON.stringify({c,p,cautious});
    const deferred=advanceNextCycleForShell({cycle:c,activeProgram:p,history:cautious,legacyExercises:EXERCISES,makeId:ids('r18-peak-deferred')});
    assert.equal(JSON.stringify({c,p,cautious}),before);
    assert.equal(deferred.analysis.recovery.status,'watch');
    assert.equal(deferred.nextProgram.id,normal.nextProgram.id);
    assert.equal(deferred.nextProgram.nextEngine.program.phase,'strength_accumulation');
    assert.equal(deferred.nextProgram.config.weeks,normal.nextProgram.config.weeks);
    assert.equal(deferred.nextProgram.config.split,p.config.split);
    assert.equal(deferred.nextProgram.nextEngine.cycleTemplate.phaseDecision.reasonCode,'peak_deferred_recovery_watch');
    assert.equal(deferred.cycle.blockMeta[deferred.cycle.activeBlock].phase,'strength_accumulation');
    assert.equal(deferred.cycle.nextEngineCycle.plannedBlocks.at(-1).phase,'strength_accumulation');
    assert.deepEqual(deferred.cycle.blockMeta.slice(0,c.activeBlock+1),c.blockMeta.slice(0,c.activeBlock+1));
    assert.equal(auditShellVolume(deferred.nextProgram,EXERCISES).issues.length,0);
    const fixed={...c,onComplete:'end',nextEngineCycle:{...c.nextEngineCycle,autoCoach:undefined}};
    const authored=advanceNextCycleForShell({cycle:fixed,activeProgram:p,history:cautious,legacyExercises:EXERCISES,makeId:ids('r18-fixed-peak')});
    assert.equal(authored.nextProgram.nextEngine.program.phase,'peak');
    console.log('PASS measured recovery caution defers an unissued Auto Coach peak while preserving fixed-cycle phases');
}
const built=generateNextCycleForShell({templateId:'auto_coach',config:{...config,goal:'hypertrophy',experience:'beginner',days:2,split:'full_body',session:'s90'},seed:14001,legacyExercises:EXERCISES,makeId:ids('r18')});
const pristine=JSON.stringify(built);let cycle=built.cycle,saved=built.blocks,p=saved[0],history=[];
const original=autoCoachNextRoundSettings(cycle);
const next={...original,goal:'strength',days:3,split:'full_body',session:'s90',strengthPreferences:{bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}};
assert.throws(()=>queueAutoCoachNextRoundSettings(cycle,{...next,days:1},EXERCISES),/compatible/);
assert.throws(()=>queueAutoCoachNextRoundSettings(cycle,{...next,strengthPreferences:{bench_press:{priority:'primary',frequency:4}}},EXERCISES),/frequency/);
assert.throws(()=>queueAutoCoachNextRoundSettings(cycle,{...next,focus:{chest:2,biceps:2,triceps:2}},EXERCISES),/focus/);
assert.throws(()=>queueAutoCoachNextRoundSettings({...cycle,done:true},next,EXERCISES),/running/);
const autoChoice={...next,split:'auto',adaptTrainingSplit:false};
const queuedAuto=queueAutoCoachNextRoundSettings(cycle,autoChoice,EXERCISES);
assert.deepEqual(autoCoachNextRoundSettings(queuedAuto),autoChoice);
assert.deepEqual(queuedAuto.nextEngineCycle.baseRequest,cycle.nextEngineCycle.baseRequest);
assert.deepEqual(queueAutoCoachNextRoundSettings(queuedAuto,null,EXERCISES),cycle);
const automaticReload=parseStoredData(JSON.stringify({v:STORE_VERSION,saved,cycles:[queuedAuto],history,pinnedId:p.id}));
assert.deepEqual(autoCoachNextRoundSettings(automaticReload.cycles[0]),autoChoice);
assert.throws(()=>queueAutoCoachNextRoundSettings(cycle,{...next,split:'not-a-split'},EXERCISES),/compatible/);
let queued=queueAutoCoachNextRoundSettings(cycle,next,EXERCISES);
assert.deepEqual(queueAutoCoachNextRoundSettings(queued,null,EXERCISES),cycle);
assert.equal(JSON.stringify(built),pristine);
assert.deepEqual(queued.nextEngineCycle.baseRequest,cycle.nextEngineCycle.baseRequest);
assert.deepEqual(queued.nextEngineCycle.baseConfig,cycle.nextEngineCycle.baseConfig);
cycle=queuedAuto;
const reload=()=>{const r=parseStoredData(JSON.stringify({v:STORE_VERSION,saved,cycles:[cycle],history,pinnedId:p.id}));cycle=r.cycles[0];saved=r.saved;history=r.history;p=saved.find(x=>x.id===r.pinnedId);};
reload();assert.deepEqual(autoCoachNextRoundSettings(cycle),autoChoice);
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
        assert.equal(successor.nextEngineCycle.baseConfig.days,3);assert.notEqual(successor.nextEngineCycle.baseConfig.split,'auto');assert.equal(successor.nextEngineCycle.adaptTrainingSplit,false);assert.equal(result.continuation.blocks[0].nextEngine.cycleTemplate.splitDecision.mode,'goal_optimized');assert.ok(result.continuation.blocks.every(b=>b.config.split===successor.nextEngineCycle.baseConfig.split));assert.equal(successor.nextEngineCycle.baseConfig.goal,'strength');
        assert.deepEqual(successor.nextEngineCycle.baseConfig.strengthPreferences,next.strengthPreferences);assert.equal(successor.nextEngineCycle.pendingPreferences,undefined);
        assert.deepEqual(successor.nextEngineCycle.baseRequest.equipment,cycle.nextEngineCycle.baseRequest.equipment);
        assert.deepEqual(tx.saved.slice(0,saved.length),saved);assert.deepEqual(tx.cycles[0].nextEngineCycle.baseConfig,cycle.nextEngineCycle.baseConfig);
        assert.ok(result.continuation.blocks.every(b=>b.days.length===3&&auditShellVolume(b,EXERCISES).issues.length===0));
        console.log(`PASS queued preference edit: ${i+1} advances, goal and schedule change at rollover, old blocks/history untouched; ${history.length} synthetic workout records`);
        assert.equal(successor.nextEngineCycle.autoCoach.splitPreference,'auto');
        assert.equal(autoCoachNextRoundSettings(successor).split,'auto');
        const cold=parseStoredData(JSON.stringify({v:STORE_VERSION,saved:tx.saved,cycles:tx.cycles,history,pinnedId:result.continuation.blocks[0].id}));
        let active=cold.cycles.at(-1),activeProgram=cold.saved.find(b=>b.id===cold.pinnedId),records=cold.saved,logs=cold.history;
        assert.equal(autoCoachNextRoundSettings(active).split,'auto');
        for(let j=0;j<5;j++){
            logs=[...logs,...completedHistory(activeProgram)];
            const before=JSON.stringify({active,activeProgram,records,logs});
            const advanced=advanceNextCycleForShell({cycle:active,activeProgram,history:logs,legacyExercises:EXERCISES,makeId:ids('r18-second-'+j)});
            assert.equal(JSON.stringify({active,activeProgram,records,logs}),before);
            if(advanced.continuation){
                const third=advanced.continuation.cycle;
                assert.equal(third.nextEngineCycle.autoCoach.round,3);
                assert.equal(third.nextEngineCycle.autoCoach.splitPreference,'auto');
                assert.equal(third.nextEngineCycle.adaptTrainingSplit,false);
                assert.equal(advanced.continuation.blocks[0].nextEngine.cycleTemplate.splitDecision.mode,'goal_optimized');
                assert.ok(advanced.continuation.blocks.every(b=>b.config.split===third.nextEngineCycle.baseConfig.split));
                const committed=prepareCycleRolloverRecords({cycle:active,completed:advanced.cycle,successor:advanced.continuation,saved:records,cycles:[cold.cycles[0],active],history:logs});
                assert.deepEqual(committed.saved.slice(0,records.length),records);
                console.log('PASS consecutive automatic round entry optimization after cold reload without a new preference edit');
                process.exit(0);
            }
            active=advanced.cycle;activeProgram=advanced.nextProgram;
            records=records.some(b=>b.id===activeProgram.id)?records.map(b=>b.id===activeProgram.id?activeProgram:b):[...records,activeProgram];
        }
        assert.fail('No third Auto Coach round');
    }
    assert.deepEqual(result.cycle.nextEngineCycle.pendingPreferences,autoChoice);assert.deepEqual(result.cycle.nextEngineCycle.baseConfig,cycle.nextEngineCycle.baseConfig);
    cycle=result.cycle;p=result.nextProgram;saved=saved.map(b=>b.id===p.id?p:b);reload();
}
assert.fail('No successor round');
