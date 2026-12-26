// A gym with no barbell builds under the Builder rules too: each block keeps
// one lineup per day and its sets only climb, whatever the peak can test.
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
const B=(phase,weeks)=>({phase,weeks,deload:true});
for(const equipment of ['dumbbell','full'])test(equipment+' gym: every block keeps its lineup and never drops a set',async()=>{
    const e=await createSharedEngine({raw:null,today:'2026-12-14',newId:randomUUID,now:()=>Date.parse('2026-12-14T15:00:00Z')});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.ok(!r.error,m+' '+r.error);return r.result;};
    const c=await call('createPlanFromDraft',{state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment},
        blocks:[B('hypertrophy_accumulation',6),B('strength_accumulation',5),B('peak',3)]});
    assert.equal(c.status,'transaction_committed');
    const p=(await call('read')).view.plan,blocks=new Map();
    for(const w of p.weeks)if(['hypertrophy_accumulation','strength_accumulation'].includes(w.phase))(blocks.get(w.blockId)??blocks.set(w.blockId,[]).get(w.blockId)).push(w);
    assert.ok(blocks.size>=2);
    for(const [id,weeks] of blocks)for(const [i,w] of weeks.entries()){
        if(!i)continue;const before=weeks[i-1];
        for(const d of w.sessions){
            const prev=before.sessions.find(x=>x.dayId===d.dayId);
            assert.deepEqual(d.exercises.map(x=>x.exerciseId),prev.exercises.map(x=>x.exerciseId),id+' week '+(i+1)+' '+d.dayId+' keeps its lifts');
            for(const x of d.exercises)assert.ok(x.sets>=prev.exercises.find(y=>y.slotId===x.slotId).sets,id+' week '+(i+1)+' '+x.exerciseId+' keeps its sets');
        }
    }
});
