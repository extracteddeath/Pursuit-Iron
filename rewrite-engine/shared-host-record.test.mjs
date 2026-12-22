// A native logger's workout keeps each set's issued position and its effort
// evidence (implementation register I28, I29) through recordWorkout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const CHOICES={name:'Record',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
    equipment:['barbell','bench','rack','dumbbell','machine','cable'],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:false,automaticPairing:'none',strengthStyle:'top_backoff',split:'upper_lower',count:4,
    phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]};

test('a skipped middle set stays skipped and unrecorded effort stays unknown',{timeout:300000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    assert.equal((await call('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    const ex=(await call('read')).view.nextSession.session.exercises;
    const first=ex.find(x=>x.sets>=3);assert.ok(first,'a lift with three sets');
    const sets=[{load:100,reps:8,rir:2},{skipped:true},{load:105,reps:7}];
    const r=await call('recordWorkout',{exercises:[{slotId:first.slotId,sets}]});
    assert.equal(r.status,'workout_recorded',JSON.stringify(r));
    const s=await call('read');
    const h=await call('readHistory',{workspaceRevision:s.workspaceRevision,limit:1});
    const w=h.workouts[0];
    const found=[];JSON.stringify(w,(k,v)=>{if(v&&typeof v==='object'&&v.kind==='working'&&v.identity?.slotId===first.slotId)found.push(v);return v;});
    console.log('RECORD_ROWS',JSON.stringify(found.map(x=>({status:x.status,actual:x.actual??null}))));
    assert.deepEqual(found.slice(0,3).map(x=>x.status),['performed','skipped','performed'],'A1 performed, A2 skipped, A3 performed');
    const done=found.filter(x=>x.status==='performed');
    assert.deepEqual(done.map(x=>x.actual.load),[100,105],'A1 and A3 keep their own loads');
    assert.equal(done[0].actual.rirSource,'reported');assert.equal(done[0].actual.rir,2);
    assert.equal(done[1].actual.rir,null,'no effort entered stays unknown');assert.equal(done[1].actual.rirSource,undefined);
});
