import {auditProgram} from './program-audit.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';

test('Auto Coach offers a reviewed next block after a 75-minute ULPPL taper',async()=>{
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
    const draft={state:{kind:2,goal:2,exp:2,days:5,len:75,split:'ulppl',mus:{}},
        adv:{rotate:true,barbellCap:1,allowBodyweight:false,allowSupersets:false,volumeApproach:'high_volume'}};
    assert.equal((await call('createPlanFromDraft',draft)).status,'transaction_committed');
    assert.equal((await call('setCoachPermission',{id:'phase',on:false})).status,'permission_changed');
    const plan=(await read()).plans[0],sessions=plan.weeks.flatMap(w=>w.sessions.map(d=>[w.id,d.dayId]));
    assert.deepEqual([...new Set(plan.weeks.map(w=>w.phase))],['hypertrophy_accumulation','strength_accumulation','peak']);
    assert.equal(plan.weeks.length,10);
    assert.ok(plan.weeks.every(w=>w.audit.status==='pass'&&w.audit.days.every(d=>d.seconds<=4500&&d.barbellVisits<=1)));
    assert.deepEqual(auditProgram(plan,EXERCISES).violations,[]);
    for(let k=0;k<sessions.length;k++){
        host=await reopen();
        let workout=await call('startWorkout');
        assert.equal(workout.status,'workout_ready',workout.reason);
        while(workout.next){
            const lift=workout.exercises.find(x=>x.slotId===workout.next.slotId);
            const {target,rowId}=lift.sets.find(s=>s.rowId===workout.next.rowId);
            now+=90000;
            workout=await call('logSet',{rowId,load:target.load??50,unit:target.unit,reps:target.reps,rir:target.rir??3});
            assert.equal(workout.status,'workout_ready',workout.reason);
        }
        assert.equal((await call('finishWorkout')).status,'workout_finished');
        const db=await read();
        assert.equal(db.finishedWorkouts.length,k+1);
        const {weekId,dayId}=db.finishedWorkouts.at(-1).issuance;
        assert.deepEqual([weekId,dayId],sessions[k]);
        now+=([1,2,1,1,2][k%5])*86400000;
        now=new Date(now).setUTCHours(12,0,0,0);
    }
    host=await reopen();
    const final=await read();
    assert.equal(final.finishedWorkouts.length,sessions.length);
    const checkpoint=raw;
    for(const phase of [false,true]){
        raw=checkpoint;
        host=await reopen();
        if(phase)assert.equal((await call('setCoachPermission',{id:'phase',on:true})).status,'permission_changed');
        const candidate=await call('draftNextBlock');
        assert.equal(candidate.status,'draft_ready',candidate.reason);
        assert.equal(candidate.days,5);
        assert.equal(candidate.weeks,phase?4:1);
        assert.deepEqual((await read()).finishedWorkouts,final.finishedWorkouts);
        assert.equal((await call('answerDraft',{fingerprint:candidate.fingerprint,accepted:true})).status,'draft_approved');
        host=await reopen();
        const db=await read();
        assert.deepEqual(db.finishedWorkouts,final.finishedWorkouts);
        const block=db.plans[0].weeks.slice(-candidate.weeks);
        for(const w of block){
            assert.equal(w.phase,phase?'hypertrophy_accumulation':'strength_accumulation');
            assert.equal(w.audit.status,'pass');
            assert.equal(w.sessions.length,5);
            assert.ok(w.audit.days.every(d=>d.seconds<=4500&&d.barbellVisits<=1));
        }
        assert.equal((await call('startWorkout')).status,'workout_ready');
    }
});
