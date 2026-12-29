import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {maxFromSet} from './method-maxes.mjs';
import {heldMax,unreadBlock} from './held-max.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','inclinebench','rack','dumbbell','machine','cable','leg_press'],barbell:{barWeight:45,
    platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},dumbbells:{minimum:5,maximum:120,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']}]};
// A phone that trains one workout every other day; nothing is set before the first.
async function phone(split,days=4){
    let clock=Date.parse('2027-01-04T15:00:00Z'),raw=null,e;
    const open=async()=>{e=await createSharedEngine({raw,today:new Date(clock).toISOString().slice(0,10),newId:randomUUID,now:()=>clock+=200});};
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;assert.equal(r.error,undefined,m+' '+r.error+' '+r.message);return r.result;};
    await open();await call('registerHostGym',GYM);
    if(split)assert.equal((await call('createPlanFromDraft',{state:{step:5,kind:1,goal:1,exp:1,days,len:75,split,splitPicked:true,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    return {call,next:async()=>(await call('read')).view?.nextSession?.session?.exercises??[],later:async(d=2)=>{clock+=d*86400000;await open();}};
}
const isMain=l=>!!l.prescription?.percentageProtocol;
const sets=(l,{load=185,reps=5,rir=2}={})=>Array.from({length:l.sets},(_,i)=>({position:i+1,load:l.prescription.loadingMode&&l.prescription.loadingMode!=='external_load'?0:isMain(l)?load:80,
    reps:isMain(l)?reps:8,rir}));

test('a max comes from an honest set, by the kind the method uses',()=>{
    assert.equal(maxFromSet('one_rep_max',{load:200,reps:1,rir:0}),200);
    assert.equal(maxFromSet('training_max',{load:185,reps:5,rir:2}),205);
    assert.equal(maxFromSet('training_max',{load:100,reps:20,rir:3}),maxFromSet('training_max',{load:100,reps:12,rir:0}));
    assert.ok(maxFromSet('working_weight',{load:185,reps:5,rir:1})<=186);
    assert.equal(maxFromSet('training_max',{load:0,reps:5}),null);
    assert.equal(maxFromSet('training_max',undefined),null);
});

for(const [split,days] of [['five_three_one',4],['gzclp',4],['texas',3]])test(split+' records its first week on a phone, whatever weights were lifted',async()=>{
    const p=await phone(split,days);
    // Each day's main lifts get their max from that day's first sets.
    for(let n=0;n<Math.min(days,3);n++){
        const all=await p.next();assert.ok(all.some(isMain),'day '+n);
        const r=await p.call('recordWorkout',{exercises:all.map(l=>({slotId:l.slotId,sets:sets(l,n===1?{reps:2,rir:0}:{})})),skipRefused:true});
        assert.equal(r.status,'workout_recorded',split+' '+n+' '+r.reason);
        await p.later();
    }
});

test('a live workout asks for the main lift’s first set, then starts with its max',async()=>{
    const p=await phone('five_three_one'),main=(await p.next()).find(isMain);
    const ask=await p.call('startWorkout',{});
    assert.deepEqual([ask.status,ask.slotId],['starting_load_required',main.slotId]);
    const w=await p.call('startWorkout',{loads:{[main.slotId]:185},firstSets:{[main.slotId]:{load:185,reps:5,rir:2}}});
    assert.equal(w.exercises?.[0]?.slotId,main.slotId,JSON.stringify(w).slice(0,300));
});

test('5/3/1 goes on after missed reps, other weights and a long gap',async()=>{
    const p=await phone('five_three_one',4);
    for(let n=0;n<16;n++){
        const s=await p.call('read'),next=s.view.nextSession;assert.ok(next,'workout '+n);
        const r=await p.call('recordWorkout',{exercises:next.session.exercises.map(l=>({slotId:l.slotId,sets:sets(l,n===2?{reps:1,rir:0}:n===3?{load:135}:{})})),skipRefused:true});
        assert.equal(r.status,'workout_recorded',n+' '+r.reason);
        await p.later(n===4?12:3);
    }
});

test('a block that was too heavy eases the max by a tenth, any other keeps it',()=>{
    const identity={exerciseId:'x',slotId:'d1:x',gymId:'g',equipmentInstanceId:'b',attachmentId:'none'};
    const basis={planId:'p',blockId:'one',identity,load:200,unit:'lb',kind:'training_max',revision:'r1',approvedAt:1,approved:true};
    const plan={id:'p',trainingMaxBases:[basis]},request={unit:'lb',revision:'r2',asOf:10*86400000};
    const at=set=>heldMax({plan,request,predecessor:'one',identities:[identity],workspace:{coachingReceipts:[{planId:'p',identity,completedAt:9*86400000,
        percentageProtocol:{blockId:'one',rows:[{reps:5,rir:2}]},sets:[{position:1,status:'performed',load:170,issuedLoad:170,reps:5,rir:2,...set}]}]}});
    assert.equal(at({}).load,20000);
    assert.equal(at({reps:3,rir:0}).load,18000);
    assert.equal(at({pain:true}).load,18000);
    assert.equal(at({load:185}).load,20000);
    assert.equal(at({load:135,reps:5,rir:1}).load,18000);
    assert.equal(at({status:'skipped',load:undefined}).load,20000);
    assert.equal(heldMax({plan,request:{...request,asOf:90*86400000},predecessor:'one',identities:[identity],workspace:{coachingReceipts:[{planId:'p',identity,completedAt:86400000,percentageProtocol:{blockId:'one',rows:[]},sets:[]}]}}).load,18000);
    assert.equal(unreadBlock({reason:'SUCCESSFUL_PROTOCOL_EFFORT_REQUIRED'}),true);
    assert.equal(unreadBlock({reason:'BOUNDED_TRAINING_MAX_INCREMENT_REQUIRED'}),false);
    assert.equal(unreadBlock({reason:'WAVE_RENEWAL_UNRESOLVED',detail:{reason:'WAVE_BOUNDED_INCREMENT_REQUIRED'}}),false);
});

// The same phone on a program with several blocks: each next max comes from the last block.
for(const [split,count,weeks] of [['gzclp',4,[1,1]],['texas',3,[1,1]]])test(split+' takes its max into the next block after missed reps',async()=>{
    const p=await phone(null);
    assert.equal((await p.call('createPlanFromChoices',{name:'Blocks',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:75,barbellCap:3,
        equipment:['barbell','bench','rack','dumbbell','machine','cable'],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
        automaticPairing:'none',strengthStyle:'top_backoff',split,count,phases:weeks.map(w=>({phase:'strength_accumulation',weeks:w})),anchors:[],excludedExerciseIds:[]})).status,'transaction_committed');
    for(let n=0;n<count+1;n++){
        const r=await p.call('recordWorkout',{exercises:(await p.next()).map(l=>({slotId:l.slotId,sets:sets(l,n===1?{reps:2,rir:0}:{})})),skipRefused:true});
        assert.equal(r.status,'workout_recorded',n+' '+r.reason+' '+r.slotId);
        await p.later();
    }
});
