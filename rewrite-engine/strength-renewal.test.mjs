import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','inclinebench','rack','dumbbell','machine','cable'],barbell:{barWeight:45,
    platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']}]};
// Before Dec 29 2026 Auto Coach on the Strength goal ended with its first
// block: the next block was one week, and a weekly curve needs at least two.
test('Auto Coach follows a finished strength block with another of the same length',async()=>{
    let clock=Date.parse('2027-01-04T15:00:00Z'),raw=null,e;
    const open=async()=>{e=await createSharedEngine({raw,today:new Date(clock).toISOString().slice(0,10),newId:randomUUID,now:()=>clock+=200});};
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;assert.equal(r.error,undefined,m+' '+r.error+' '+r.message);return r.result;};
    const next=async()=>(await call('read')).view.nextSession;
    await open();await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromDraft',{state:{step:5,kind:2,goal:1,exp:1,days:2,len:60,split:'full_body',splitPicked:true,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    const train=async()=>{
        const lifts=(await next()).session.exercises;
        const r=await call('recordWorkout',{exercises:lifts.map(l=>({slotId:l.slotId,sets:Array.from({length:l.sets},(_,i)=>({position:i+1,
            load:(l.prescription.loadingMode??'external_load')==='external_load'?60:0,reps:Array.isArray(l.prescription.reps)?l.prescription.reps[1]:l.prescription.reps,rir:l.prescription.rir??2}))})),skipRefused:true});
        assert.equal(r.status,'workout_recorded',r.reason+' '+r.slotId);
        clock+=3*86400000;await open();return lifts;
    };
    const curves=lifts=>lifts.filter(l=>l.prescription.strengthScheme||l.prescription.straightCurve)
        .map(l=>[l.slotId,l.prescription.reps,l.prescription.rir,(l.prescription.strengthScheme??l.prescription.straightCurve).weeks]);
    let first=null,trained=0;
    while(await next()){const lifts=await train();first??=curves(lifts);assert.ok(++trained<40);}
    assert.ok(first.length,'a strength block has weekly curves');
    const draft=await call('draftNextBlock',{});
    assert.equal(draft.status,'draft_ready',draft.reason);
    assert.equal((await call('answerDraft',{fingerprint:draft.fingerprint,accepted:true})).status,'draft_approved');
    assert.deepEqual(curves((await next()).session.exercises),first);
    await train();
});
