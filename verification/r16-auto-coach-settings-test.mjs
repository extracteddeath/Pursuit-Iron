import assert from 'node:assert/strict';
import {generateNextCycleForShell,advanceNextCycleForShell,EXERCISES,STORE_VERSION,parseStoredData,prepareCycleRolloverRecords,loadingInventoryInUnit} from '../modules/engine-api.js';
import {normalizeCycleSetupDraft,writeCycleSetupDraft,readCycleSetupDraft} from '../modules/cycle-setup-drafts.js';
import {config,ids,completedHistory} from './m265-generation-fixture.mjs';
const store=new Map();const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
const preference={bench_press:{priority:'primary',frequency:2,secondaryExerciseId:'paused_bench'},back_squat:{priority:'primary',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}};
const draft={v:1,signature:'s',templateId:'auto_coach',cycleMode:true,config:{...config,goal:'both',split:'upper_lower',days:4,session:'s120',strengthPreferences:preference}};
assert.equal(normalizeCycleSetupDraft(draft,'s').adaptSplit,false);assert.equal(normalizeCycleSetupDraft({...draft,adaptSplit:true},'s').adaptSplit,true);
assert.ok(writeCycleSetupDraft('setup','s',draft,storage));assert.deepEqual(readCycleSetupDraft('setup','s',storage).config.strengthPreferences,preference);
const edited={...draft,config:{...draft.config,days:3,split:'full_body',session:'s60',goal:'strength'}};assert.ok(writeCycleSetupDraft('setup','s',edited,storage));assert.equal(readCycleSetupDraft('setup','s',storage).config.days,3);assert.equal(readCycleSetupDraft('setup','s',storage).config.session,'s60');assert.equal(readCycleSetupDraft('setup','different',storage),null);
const built=generateNextCycleForShell({templateId:'auto_coach',config:draft.config,legacyExercises:EXERCISES,seed:34410,makeId:ids('r16-settings')});
const original=JSON.stringify(built);let cycle=built.cycle,p=built.blocks[0],saved=built.blocks,history=[];
const baselineGoal=JSON.stringify(cycle.nextEngineCycle.baseRequest.goal);
const reload=()=>parseStoredData(JSON.stringify({v:STORE_VERSION,unit:p.config.unit,saved,cycles:[cycle],pinnedId:p.id,history}));
const switchUnit=unit=>{saved=saved.map(b=>({...b,config:{...b.config,unit,...(b.config.loadingInventory?{loadingInventory:loadingInventoryInUnit(b.config.loadingInventory,unit)}:{})}}));p=saved.find(b=>b.id===p.id);};
for(let i=0;i<3;i++){
 const old=completedHistory(p).map(e=>({...e,unit:p.config.unit}));history.push(...old);const originalLogs=JSON.stringify(history);
 const unit=i===0?'kg':'lb';switchUnit(unit);const restored=reload();cycle=restored.cycles[0];p=restored.saved.find(b=>b.id===restored.pinnedId);saved=restored.saved;history=restored.history;const frozen=JSON.stringify({cycle,p,history});
 const result=advanceNextCycleForShell({cycle,activeProgram:p,history,legacyExercises:EXERCISES,makeId:ids('r16-settings-advance-'+i)});assert.equal(JSON.stringify({cycle,p,history}),frozen);assert.deepEqual(history.map(e=>e.unit),JSON.parse(originalLogs).map(e=>e.unit));
 if(result.continuation){assert.equal(result.continuation.cycle.nextEngineCycle.autoCoach.round,2);const tx=prepareCycleRolloverRecords({cycle,completed:result.cycle,successor:result.continuation,saved,cycles:[cycle],history});p=tx.program;cycle=tx.cycles.at(-1);}
 else{p=result.nextProgram;cycle=result.cycle;saved=saved.map(b=>b.id===p.id?p:b);}
 assert.equal(p.config.unit,unit);assert.equal(p.nextEngine.request.equipment.loading.unit,unit);assert.equal(cycle.nextEngineCycle.baseConfig.unit,unit);assert.equal(cycle.nextEngineCycle.baseRequest.equipment.loading.unit,unit);assert.equal(JSON.stringify(cycle.nextEngineCycle.baseRequest.goal),baselineGoal);assert.deepEqual(cycle.nextEngineCycle.baseConfig.strengthPreferences,preference);assert.equal(p.config.split,'upper_lower');
}
assert.equal(JSON.stringify(built),original);console.log('PASS settings: edited draft, stable default, explicit adaptation, actual saved-block unit switch and rollover, prior history unchanged, strength preferences and split preserved');
