// Sets the lifter sets in the program editor stand, on any gym: the engine's own
// number for a visit doesn't refuse them, and a front raise it put beside a
// shoulder press doesn't stop the week from being built again.
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
const B=(phase,weeks)=>({phase,weeks,deload:true});
for(const equipment of ['home','dumbbell'])test(equipment+' gym: one more set goes through on a cycle\'s lifts',{timeout:1800000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.ok(!r.error,m+' '+r.message);return r.result;};
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:0,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment},
        blocks:[B('hypertrophy_accumulation',6),B('strength_accumulation',5),B('peak',3)]})).status,'transaction_committed');
    const v=await call('programEditor'),lifts=v.muscles.flatMap(m=>m.lifts).filter(l=>l.direct&&l.limits&&l.sets<l.limits[1]).slice(0,6);
    assert.equal(lifts.length,6);
    for(const l of lifts){
        await call('startEditorDraft');
        const r=await call('setProgramTargets',{weekId:v.weekId,dayId:l.dayId,slotId:l.slotId,sets:l.sets+1});
        assert.equal(r.status,'program_changed',l.name+' '+l.sets+' → '+(l.sets+1)+': '+r.why);
        const after=(await call('programEditor',{weekId:v.weekId})).days.find(d=>d.dayId===l.dayId).rows.find(x=>x.slotId===l.slotId);
        assert.equal(after.sets,l.sets+1);
        await call('discardEditorDraft');
    }
});
