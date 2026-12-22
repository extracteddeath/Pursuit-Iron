// Planner register I33 / live-workout.md case L106. A has 3 sets (40 s active,
// 120 s rest), B has 2 (30 s, 90 s), alternated live: A1 B1 A2 B2 A3. Live
// alternating pairs charge a 20 s station transition. Timers come from the
// actual completion times; reopening restores what is left, never a fresh
// rest. Unpairing after B1 keeps the done sets and the rest already earned.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {issueWorkout,reduceWorkout,restRemainingSeconds,restoreWorkout,workoutReceipts,reviewLivePairOptions,reviewLiveSequence} from './session-runtime.mjs';

const T=1000000,S=1000;
const id=slotId=>({slotId,exerciseId:slotId==='a'?'db_curl':'cable_triceps',gymId:'gym-a',
    equipmentInstanceId:slotId==='a'?'db-a':'cable-a',attachmentId:'none'});
const tg=rest=>({kind:'working',load:35,reps:8,rir:2,unit:'lb',restSeconds:rest,owner:'prescription'});
const issued=()=>issueWorkout({workoutId:'w',planRevision:'p',issuedAt:T-60*S,allowSupersets:true,exercises:[
    {identity:id('a'),unit:'lb',role:'hypertrophy_isolation',activeSeconds:40,targets:[tg(120),tg(120),tg(120)]},
    {identity:id('b'),unit:'lb',role:'hypertrophy_isolation',activeSeconds:30,targets:[tg(90),tg(90)]}]}).state;
let n=0;
const apply=(s,type,at,extra={})=>{const r=reduceWorkout(s,{id:'e'+(++n),workoutId:s.workoutId,type,expectedRevision:s.revision,at,...extra});
    assert.equal(r.status,'session_ready',JSON.stringify(r).slice(0,300));return r.state;};
const done=(s,rowId,at)=>apply(s,'complete',at,{rowId,actual:{load:35,reps:10,rir:2,unit:'lb'}});
function paired(){
    const s=issued(),q={slotId:'a',action:'add_superset'};
    const review=reviewLiveSequence(s,q,EXERCISES);
    assert.equal(review.schedule.kind,'unequal_live_v1');assert.equal(review.schedule.tailMember,'A');
    const p=apply(s,'edit_live_sequence',T-30*S,{approved:true,sequenceChange:q});
    const [a1,b1,a2,b2,a3]=p.executionGroups[0].rowIds;return {p,a1,b1,a2,b2,a3};
}
test('L106 elapsed recovery, reopen and unequal tail',()=>{
    let {p:s,a1,b1,a2,b2,a3}=paired();
    s=done(s,a1,T);
    assert.equal(s.timer.nextRowId,b1);assert.equal(s.timer.deadline,T+20*S,'B1 after the transition only');
    s=done(s,b1,T+100*S);
    assert.equal(s.timer.nextRowId,a2);assert.equal(s.timer.deadline,T+120*S,'A2 waits for A1 rest, not B1 rest');
    // Reopen at 115 after B1: five seconds left, not another 120.
    const reopened=restoreWorkout(structuredClone(s)).state;
    assert.equal(restRemainingSeconds(reopened,T+115*S),5);
    assert.equal(restRemainingSeconds(reopened,T+130*S),0);
    s=done(s,a2,T+160*S);
    assert.equal(s.timer.nextRowId,b2);assert.equal(s.timer.deadline,T+190*S,'B2 keeps 90 s after B1');
    s=done(s,b2,T+220*S);
    assert.equal(s.timer.nextRowId,a3);assert.equal(s.timer.deadline,T+280*S,'A3 tail starts 280 s after A1');
    s=done(s,a3,T+320*S);
    s=apply(s,'finish',T+330*S);
    const r=workoutReceipts(s);assert.equal(r.status,'receipts_ready');
    assert.deepEqual(r.receipts.map(x=>x.plannedWorkingSets).sort(),[2,3]);
    assert.deepEqual(restoreWorkout(s).state,s);
});
test('L106 unpair after B1 keeps done sets and earned rest, then runs straight',()=>{
    let {p:s,a1,b1,a2,b2,a3}=paired();
    s=done(s,a1,T);s=done(s,b1,T+100*S);
    const options=reviewLivePairOptions(s,{slotId:'a',expectedRevision:s.revision},EXERCISES);
    const opt=options.options.find(o=>o.choice.action==='unpair_started');
    assert.ok(opt,'offered once the pair has started');
    assert.equal(opt.review.status,'live_sequence_review');assert.equal(opt.review.reversible,false);
    assert.equal(options.options.find(o=>o.choice.action==='remove').review.reason,'LIVE_SEQUENCE_UNSTARTED_AUTHORED_GROUP_REQUIRED');
    assert.equal(reduceWorkout(s,{id:'x',workoutId:'w',type:'edit_live_sequence',expectedRevision:s.revision,at:T+110*S,sequenceChange:opt.choice}).reason,
        'EXPLICIT_LIVE_SEQUENCE_APPROVAL_REQUIRED');
    const before=s;
    s=apply(s,'edit_live_sequence',T+110*S,{approved:true,sequenceChange:opt.choice});
    assert.deepEqual(s.executionGroups,[]);
    assert.deepEqual(s.rows.filter(r=>r.status==='performed').map(r=>r.id),[a1,b1]);
    assert.deepEqual(s.rows.map(r=>r.id),before.rows.map(r=>r.id),'row IDs and order unchanged');
    assert.equal(s.timer.deadline,T+120*S,'A2 still due at 120, no fresh rest');assert.equal(s.timer.executionGroupId,undefined);
    assert.equal(restRemainingSeconds(s,T+115*S),5);
    assert.deepEqual(restoreWorkout(s).state,s);
    // Undo isn't offered for a started pair; the plain order is A2, A3, B2.
    const after=reviewLivePairOptions(s,{slotId:'a',expectedRevision:s.revision,includePartners:false},EXERCISES);
    assert.ok(!after.options.some(o=>o.choice.action==='undo_change'&&o.review.status==='live_sequence_review'));
    s=done(s,a2,T+160*S);assert.equal(s.timer.deadline,T+280*S,'straight A3 rests 120 after A2');
    s=done(s,a3,T+290*S);s=done(s,b2,T+400*S);
    s=apply(s,'finish',T+410*S);
    assert.equal(workoutReceipts(s).status,'receipts_ready');
    assert.deepEqual(restoreWorkout(s).state,s);
});
test('unpair after A2 moves the next row to A3 with its full rest',()=>{
    let {p:s,a1,b1,a2}=paired();
    s=done(s,a1,T);s=done(s,b1,T+100*S);s=done(s,a2,T+160*S);
    assert.equal(s.timer.deadline,T+190*S);
    s=apply(s,'edit_live_sequence',T+165*S,{approved:true,sequenceChange:{slotId:'b',action:'unpair_started',groupId:s.executionGroups[0].id}});
    assert.equal(s.timer.deadline,T+280*S);assert.equal(restRemainingSeconds(s,T+200*S),80);
    assert.deepEqual(restoreWorkout(s).state,s);
});
test('unpair refuses before the pair starts and after it ends',()=>{
    let {p:s,a1,b1,a2,b2,a3}=paired();
    assert.equal(reviewLiveSequence(s,{slotId:'a',action:'unpair_started',groupId:s.executionGroups[0].id}).reason,'PAIR_NOT_IN_PROGRESS');
    const g=s.executionGroups[0].id;
    for(const [r,t] of [[a1,0],[b1,100],[a2,160],[b2,220],[a3,320]])s=done(s,r,T+t*S);
    assert.equal(reviewLiveSequence(s,{slotId:'a',action:'unpair_started',groupId:g}).reason,'PAIR_NOT_IN_PROGRESS');
});
