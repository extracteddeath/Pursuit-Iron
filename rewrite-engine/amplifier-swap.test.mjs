// Haiden, Dec 30: in his ULPPL a hammer curl, fly, shrug or overhead extension
// read "Not here" for every lift offered. The Builder gives those lifts a drop
// set in the block's last weeks, and a lift with an amplifier was held as if
// set by hand, so the block-wide swap was refused. An amplifier the Builder
// placed moves to the new lift.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

test('a lift with a Builder amplifier swaps for the rest of its block and keeps the amplifier',{timeout:600000},async()=>{
    const e=await createSharedEngine({today:'2026-12-30',newId:randomUUID,now:()=>Date.parse('2026-12-30T15:00:00Z')});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:2,exp:2,split:'ulppl',days:5,len:90,mus:{chest:1,biceps:1,triceps:1,traps:1,forearms:1}},
        adv:{equipment:'full',barbellCap:1,strengthBarbellCap:2},blocks:[{phase:'hypertrophy_accumulation',weeks:10},{phase:'strength_accumulation',weeks:5},{phase:'peak',weeks:3}]})).status,'transaction_committed');
    let plan=(await call('read')).view.plan;
    const block=plan.weeks.filter(w=>w.blockId===plan.weeks[0].blockId);
    const amp=block.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(x=>x.prescription.techniqueContext?.source==='automatic').map(x=>({dayId:s.dayId,slotId:x.slotId,exerciseId:x.exerciseId,type:x.prescription.advancedTechnique.type}))));
    assert.ok(amp.length,'the block has Builder amplifiers');
    // A drop set runs on any isolation it swaps to.
    const {dayId,slotId,exerciseId}=amp.find(a=>a.type==='drop_set')??amp[0],w=plan.weeks[0];
    const o=await call('programSwapOptions',{weekId:w.id,dayId,slotId});
    assert.equal(o.status,'swap_options_ready');
    // Each lift offered either swaps or says why it can't fit; none is held by the amplifier.
    let to=null;
    for(const q of o.options){
        const r=await call('swapProgramLift',{weekId:w.id,dayId,slotId,exerciseId:q.exerciseId});
        assert.ok(!['ELIGIBLE_SWAP_REVIEW_REQUIRED','UNPROTECTED_PLANNED_HYPERTROPHY_SLOT_REQUIRED'].includes(r.reason),exerciseId+' -> '+q.exerciseId+' '+r.reason);
        if(r.status==='program_changed'){to=q.exerciseId;break;}
    }
    assert.ok(to,'a lift offered for '+exerciseId+' swaps in');
    plan=(await call('read')).view.plan;
    const rows=plan.weeks.filter(x=>x.blockId===w.blockId).map(x=>x.sessions.find(s=>s.dayId===dayId).exercises.find(e=>e.slotId===slotId));
    assert.ok(rows.every(e=>e.exerciseId===to),'every week of the block has the new lift');
    assert.ok(rows.some(e=>e.prescription.techniqueContext?.source==='automatic'),'the amplifier stays on the new lift');
});
