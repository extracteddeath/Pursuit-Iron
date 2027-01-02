// Banned lifts and swaps while creating a program (lift-bans-host.mjs).
// Haiden, Dec 27: "In program creation, I should be able to edit exercises and
// ban and swap them from the creation screen ... From the edit screen, I should
// also be able to ban exercises and have them automatically swapped out. This
// would mean that existing programs other than the one I'm editing should show
// if an exercise was banned or if my current gym doesn't support it."
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {withBans,flagNote} from './lift-bans-host.mjs';

const ULPPL={state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:75,mus:{}},adv:{equipment:'full'}};
const names=p=>p.weeks.flatMap(w=>w.days.flatMap(d=>d.preview.map(x=>x.exerciseId)));

async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    return async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
}

test('bans join the builder\'s exclusions, but a lift the lifter names stays theirs',()=>{
    assert.deepEqual(withBans(['a'],['b','c'],['c']),['a','b']);
    assert.equal(flagNote([{name:'Pull-Up',why:'banned'},{name:'Leg Press',why:'not_in_gym'}],'Home'),'Pull-Up is banned; Leg Press needs gear Home doesn\'t have.');
    assert.equal(flagNote([],'Home'),null);
});

test('a banned lift is left out of new programs, swapped out of the program being edited, and flagged where it stays',{timeout:1800000},async()=>{
    const call=await engine();
    const before=await call('previewPlanFromDraft',ULPPL);
    const target=before.weeks[0].days[0].preview.find(x=>x.exerciseId==='chest_supported_row');
    assert.ok(target,'the program holds Chest-Supported Row');
    // Ban it before the program is made: the preview and the program leave it out.
    const ban=await call('banLift',{exerciseId:'chest_supported_row'});
    assert.equal(ban.status,'lift_banned');
    assert.deepEqual((await call('bannedLifts')).lifts,[{exerciseId:'chest_supported_row',name:'Chest-Supported Row (Machine)'}]);
    assert.ok(!names(await call('previewPlanFromDraft',ULPPL)).includes('chest_supported_row'),'the preview leaves it out');
    assert.equal((await call('banLift',{exerciseId:'chest_supported_row'})).status,'lift_banned','banning twice changes nothing');
    // Unban: it comes back, and the program is made with it.
    assert.equal((await call('banLift',{exerciseId:'chest_supported_row',banned:false})).status,'lift_unbanned');
    assert.equal((await call('bannedLifts')).lifts.length,0);
    assert.equal((await call('createPlanFromDraft',ULPPL)).status,'transaction_committed');
    // Ban it from the program: every block that can swap it does, and the rest say why.
    const out=await call('banLift',{exerciseId:'chest_supported_row',swap:true});
    assert.equal(out.status,'lift_banned');
    assert.ok(out.swapped.length>0&&out.swapped.every(x=>x.from==='Chest-Supported Row (Machine)'&&x.to&&x.to!=='Chest-Supported Row (Machine)'),JSON.stringify(out.swapped));
    assert.ok(out.kept.every(x=>typeof x.why==='string'&&!/[A-Z_]{6,}/.test(x.why)),'reasons are in words: '+JSON.stringify(out.kept));
    const ed=await call('programEditor');
    const left=ed.days.flatMap(d=>d.rows).filter(r=>r.exerciseId==='chest_supported_row');
    assert.equal(left.length,0,'the first week still to come no longer holds it');
    // Where it stays, the program says so.
    const flags=await call('programLiftFlags');
    const mine=flags.programs.find(p=>p.selected);
    assert.equal(mine.banned.length>0,out.kept.length>0);
    if(out.kept.length)assert.match(mine.note,/Chest-Supported Row \(Machine\) is banned/);
});

test('a swap picked while creating a program shows in the preview, is kept on Create, and reports one it can\'t keep',{timeout:1800000},async()=>{
    const call=await engine();
    const p=await call('previewPlanFromDraft',ULPPL),day=p.weeks[0].days[0];
    const row=day.preview.find(x=>x.exerciseId==='chest_supported_row');
    const o=await call('creationSwapOptions',{draft:ULPPL,dayId:day.dayId,slotId:row.slotId});
    assert.equal(o.status,'swap_options_ready');assert.ok(o.options.length>0);
    // A banned lift isn't offered.
    const banned=o.options[0].exerciseId;
    assert.equal((await call('banLift',{exerciseId:banned})).status,'lift_banned');
    const o2=await call('creationSwapOptions',{draft:ULPPL,dayId:day.dayId,slotId:row.slotId});
    assert.ok(!o2.options.some(x=>x.exerciseId===banned));
    const pick=o2.options[0];
    const edits=[{dayId:day.dayId,slotId:row.slotId,exerciseId:pick.exerciseId},{dayId:day.dayId,slotId:'d1:not_a_lift',exerciseId:pick.exerciseId}];
    const partial=await call('createPlanFromDraft',{...ULPPL,liftSwaps:edits});
    assert.equal(partial.reason,'SWAP_REVIEW_REQUIRED');
    assert.match(partial.liftSwaps[0].why,/source audit mismatch/i);
    assert.equal((await call('read')).view?.plan??null,null);
    const draft={...ULPPL,blocks:Array.from({length:2},()=>({phase:'hypertrophy_accumulation',weeks:3,deload:false})),liftSwaps:edits};
    const shown=await call('previewPlanFromDraft',draft);
    assert.equal(shown.status,'plan_preview_ready');
    assert.deepEqual(shown.liftSwaps.map(x=>x.kept),[true,false]);
    assert.equal(shown.liftSwaps[0].from,'Chest-Supported Row (Machine)');assert.equal(shown.liftSwaps[0].to,pick.name);
    assert.ok(shown.liftSwaps[1].why);
    assert.ok(shown.weeks[0].days[0].preview.some(x=>x.exerciseId===pick.exerciseId));
    assert.ok(!shown.weeks[0].days[0].preview.some(x=>x.exerciseId==='chest_supported_row'));
    // Nothing was saved by the preview.
    assert.equal((await call('read')).view?.plan??null,null);
    const blocked=await call('createPlanFromDraft',draft);
    assert.equal(blocked.reason,'SWAP_REVIEW_REQUIRED');
    assert.equal((await call('read')).view?.plan??null,null);
    const made=await call('createPlanFromDraft',{...draft,liftSwaps:draft.liftSwaps.slice(0,1)});
    assert.equal(made.status,'transaction_committed');
    assert.deepEqual(made.liftSwaps.map(x=>x.kept),[true]);
    const saved=await call('planWeeks');
    assert.deepEqual(saved.weeks.map(w=>w.days.map(d=>d.preview.map(x=>x.exerciseId))),shown.weeks.map(w=>w.days.map(d=>d.preview.map(x=>x.exerciseId))),'Create makes the program the preview showed');
});
