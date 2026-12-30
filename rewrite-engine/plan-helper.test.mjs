import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlanHelper} from './plan-helper.mjs';
import {answer} from './plan-answer.mjs';
import {planAhead,planAutomaticCycle,setPlanHelper} from './automatic-intent.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {memo,nameOf} from './pure-memo.mjs';
import {breathe,letPageBreathe} from './page-breath.mjs';
import {fingerprint} from './plan-operations.mjs';

const input={phases:[],catalog:EXERCISES,split:'ppl'};
function fakeWorker(sent,reply=answer){
    return ()=>{const w={postMessage(d){sent.push(d);queueMicrotask(()=>w.onmessage({data:structuredClone(reply(structuredClone(d)))}));},terminate(){w.ended=true;}};return w;};
}
test('a helper is asked once, sends the catalog once, and its answer is the plan',async()=>{
    const sent=[],here=planAutomaticCycle(input);
    setPlanHelper(createPlanHelper({createWorker:fakeWorker(sent)}));
    await planAhead(input);await planAhead(input);
    assert.equal(sent.length,1);
    await planAhead({...input,split:'full_body'});
    assert.deepEqual(sent.map(d=>!!d.catalog),[true,false]);
    const a=planAutomaticCycle(input),b=planAutomaticCycle(input);
    assert.deepEqual(a,here);assert.notEqual(a,b);
    setPlanHelper(null);
});
test('the answer kept is the helper\'s, and another question is never given it',async()=>{
    setPlanHelper(createPlanHelper({createWorker:fakeWorker([],({n})=>({n,result:{status:'kept'}}))}));
    await planAhead(input,{allowConstrainedReview:true});
    assert.equal(planAutomaticCycle(input,{allowConstrainedReview:true}).status,'kept');
    assert.notEqual(planAutomaticCycle(input).status,'kept');
    setPlanHelper(null);
});
test('no worker, a crash or an error: the plan is built here',async()=>{
    const here=planAutomaticCycle(input);
    const broken=()=>{const w={postMessage(){queueMicrotask(()=>w.onerror({}));},terminate(){}};return w;};
    for(const createWorker of [()=>{throw Error('none');},broken,fakeWorker([],({n})=>({n,error:'x'}))]){
        setPlanHelper(createPlanHelper({createWorker}));
        await planAhead(input);
        assert.deepEqual(planAutomaticCycle(input),here);
    }
    setPlanHelper(createPlanHelper());await planAhead(input);
    assert.deepEqual(planAutomaticCycle(input),here);
    setPlanHelper(null);
});
test('kept answers: own copies, by the whole question, oldest out first',()=>{
    let made=0;const kept=memo(2),ask=k=>kept(k,()=>({k,n:++made}));
    const a=ask('a');a.k='changed';
    assert.equal(ask('a').k,'a');assert.equal(made,1);
    ask('b');ask('c');ask('a');assert.equal(made,4);
    assert.equal(nameOf([{id:'x'}]),nameOf([{id:'x'}]));assert.notEqual(nameOf([{id:'x'}]),nameOf([{id:'y'}]));
});
test('the page gets a turn now and then, only where that is on, and the answers stay the same',async()=>{
    assert.equal(breathe(),null);const before=await fingerprint({b:1,a:[2]});
    letPageBreathe();let clock=100,turns=0;const now=()=>clock;
    for(let i=0;i<10;i++){const t=breathe(now);if(t){turns++;await t;}clock+=5;}
    assert.ok(turns>=3&&turns<=5,String(turns));
    assert.equal(await fingerprint({a:[2],b:1}),before);letPageBreathe(false);
});
