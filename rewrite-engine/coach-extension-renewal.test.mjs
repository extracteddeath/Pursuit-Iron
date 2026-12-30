import test from 'node:test';
import assert from 'node:assert/strict';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';

test('an automatic amplifier still needs replayable performance after maintenance and reopen',async()=>{
    let i=0,now=Date.parse('2026-11-02T12:00Z'),raw=null;
    const reopen=()=>createSharedEngine({raw,today:new Date(now).toISOString().slice(0,10),
        newId:()=>'renewal-'+(++i),now:()=>now});
    let host=await reopen();
    const read=async()=> (await createMemoryWorkspaceStore(raw)).read();
    async function call(name,arg={}){
        const r=JSON.parse(await host.call(name,JSON.stringify(arg)));
        assert.equal(r.error,undefined,r.message);
        if(r.saved)raw=r.saved;
        return r.result;
    }
    const draft={state:{kind:2,goal:0,exp:1,days:2,len:80,split:'full_body',mus:{chest:1}},
        adv:{blockWeeks:4,allowBodyweight:false,allowSupersets:false}};
    assert.equal((await call('createPlanFromDraft',draft)).status,'transaction_committed');
    assert.equal((await call('setCoachPermission',{id:'phase',on:false})).status,'permission_changed');
    for(let k=0;k<8;k++){
        host=await reopen();
        let workout=await call('startWorkout');
        assert.equal(workout.status,'workout_ready',workout.reason);
        while(workout.next){
            const lift=workout.exercises.find(x=>x.slotId===workout.next.slotId);
            const {target,rowId}=lift.sets.find(s=>s.rowId===workout.next.rowId);
            now+=150000;
            workout=await call('logSet',{rowId,load:target.load??50,unit:target.unit,reps:target.reps,rir:target.rir??3});
            assert.equal(workout.status,'workout_ready',workout.reason);
        }
        assert.equal((await call('finishWorkout')).status,'workout_finished');
        now+=3*86400000;
    }
    host=await reopen();
    const before=await read(),exit=before.plans[0].weeks.at(-1);
    const original=exit.sessions[0].exercises.find(e=>e.prescription.builderExtension);
    assert.ok(original);
    const proposal=await call('draftNextBlock');
    assert.equal(proposal.status,'draft_ready',proposal.reason);
    assert.equal(proposal.weeks,1);
    assert.equal((await call('answerDraft',{fingerprint:proposal.fingerprint,accepted:true})).status,'draft_approved');
    host=await reopen();
    const after=await read(),week=after.plans[0].weeks.at(-1);
    for(const key of ['finishedWorkouts','coachingReceipts','extensionReceipts','warmupReceipts'])
        assert.deepEqual(after[key],before[key]);
    assert.deepEqual(after.plans[0].weeks.slice(0,-1),before.plans[0].weeks);
    assert.equal(week.audit.status,'pass');
    assert.ok(week.audit.days.every(d=>d.seconds<=4800));
    const renewed=week.sessions[0].exercises.find(e=>e.slotId===original.slotId);
    assert.equal(renewed.prescription.builderExtension,true);
    assert.deepEqual(renewed.prescription.advancedTechnique,original.prescription.advancedTechnique);
    // Unconfigured loads cannot prove exact stock. Issue all ordinary sets.
    assert.equal((await call('startWorkout')).status,'workout_ready');
    const issued=(await read()).activeWorkout.issuance.exercises.find(e=>e.identity.slotId===original.slotId);
    assert.equal(issued.technique,undefined);
    assert.equal(issued.targets.filter(t=>t.kind==='working').length,original.sets);
});
