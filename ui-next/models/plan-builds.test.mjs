import test from 'node:test';
import assert from 'node:assert/strict';
import {planBuilds} from './plan-builds.mjs';
import {rehearseCreate} from '../plan-worker.mjs';
import {createBrowserTrainingController} from '../../rewrite-engine/browser-training-controller.mjs';
import {createTrainingScreenSession} from '../../rewrite-engine/browser-training-screen.mjs';
import {createMemoryWorkspaceStore} from '../../rewrite-engine/shared-host.mjs';
import {reviewBuilderRequest} from '../../rewrite-engine/builder-request.mjs';
import {seedBuilds,watchBuilds} from '../../rewrite-engine/automatic-intent.mjs';

test('what the worker builds is all the page needs: making the program builds nothing again',async()=>{
    const store=await createMemoryWorkspaceStore(null,()=>{});await store.initializeEmpty({accepted:true});
    const session=createTrainingScreenSession(createBrowserTrainingController(store),{newId:()=>crypto.randomUUID(),today:()=>'2027-01-04',clock:()=>({timebaseId:'t',wallMs:1,elapsedMs:1})});
    const {normalized:n,choices:q}=reviewBuilderRequest({state:{step:5,kind:1,goal:0,exp:1,days:2,len:45,split:'full_body',splitPicked:true,mus:{}},adv:{equipment:'full'}});
    const request={operation:n.operation??q.operation,preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar};
    const built=[];
    await rehearseCreate({...await session.rehearsalSource(),request},(k,r)=>built.push([k,r]));
    assert.ok(built.length);assert.equal((await session.read()).view?.plan,undefined);
    // A page that has built nothing yet: push the worker's own answers out first.
    seedBuilds(Array.from({length:24},(_,i)=>['other'+i,{}]));seedBuilds(built);
    const again=[];watchBuilds(k=>again.push(k));
    try{
        const s=await session.read(),r=await session.reviewCreatePlan({workspaceRevision:s.workspaceRevision,...request});
        assert.equal(r.status,'operation_review');
        assert.equal((await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint})).status,'transaction_committed');
    }finally{watchBuilds(null);}
    assert.deepEqual(again,[]);
});
const session={rehearsalSource:async()=>({workspace:{revision:0},today:'2027-01-04'})};
test('a worker that fails, never answers or can’t start leaves the page to build',async()=>{
    const quiet=()=>({postMessage(){},terminate(){}});
    await planBuilds({makeWorker:()=>{throw Error('blocked');}}).create(session,{});
    await planBuilds({makeWorker:quiet,limitMs:20}).create(session,{});
    const w=quiet(),b=planBuilds({makeWorker:()=>w}),waiting=b.create(session,{});
    w.onerror({});await waiting;
});
test('changed choices drop the program under way, and only the last one is kept',async()=>{
    const workers=[],kept=[];
    const b=planBuilds({seed:x=>kept.push(...x),makeWorker:()=>{const w={sent:[],postMessage(m){this.sent.push(m);},terminate(){this.gone=true;}};workers.push(w);return w;}});
    const first=b.create(session,{n:1});await new Promise(r=>setTimeout(r));
    const second=b.create(session,{n:2});await first;assert.equal(workers[0].gone,true);
    await new Promise(r=>setTimeout(r));
    workers[0].onmessage({data:{id:workers[0].sent[0].id,built:[['old',1]]}});
    workers[1].onmessage({data:{id:workers[1].sent[0].id,built:[['new',2]]}});
    await second;assert.deepEqual(kept,[['new',2]]);
});
