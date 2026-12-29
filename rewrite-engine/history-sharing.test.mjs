import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeWorkspace,decodeWorkspace,createMemoryWorkspaceStore} from './shared-host.mjs';
import {fingerprint} from './plan-operations.mjs';
import {copyWorkspace,keepWorkspace,isSharedEntry} from './history-sharing.mjs';

const workout=n=>({workoutId:'w'+n,rows:[{id:'r',actual:{load:100+n,reps:5,note:'“é”\n'}}]});
const base=()=>({revision:3,plans:[{id:'p',weeks:[{id:'a',status:'completed'}]}],history:[],activeWorkout:null,
    finishedWorkouts:[workout(1),workout(2)],coachingReceipts:[{receiptId:'x'}],zeta:{b:2,a:1},gone:undefined});

test('the saved text and fingerprint are what they were when everything was copied',async()=>{
    const w=base(),old=JSON.parse(JSON.stringify(w)),digest=await fingerprint(old);
    const raw=JSON.stringify({schemaVersion:1,workspace:old,fingerprint:digest});
    const first=await encodeWorkspace(w);assert.equal(first.raw,raw);
    // Again from pieces already saved, with one more workout.
    const next={...copyWorkspace(first.workspace),revision:4};next.finishedWorkouts.push(workout(3));
    const plain=JSON.parse(JSON.stringify(next));
    assert.equal((await encodeWorkspace(next)).raw,JSON.stringify({schemaVersion:1,workspace:plain,fingerprint:await fingerprint(plain)}));
    assert.deepEqual((await decodeWorkspace(raw)).workspace,old);
});
test('a copy can be changed everywhere but in finished history, and the store keeps its own',async()=>{
    const store=await createMemoryWorkspaceStore((await encodeWorkspace(base())).raw,()=>{}),a=await store.read();
    a.plans[0].weeks[0].status='planned';a.zeta.a=9;a.finishedWorkouts.push(workout(9));a.coachingReceipts.length=0;
    assert.throws(()=>{a.finishedWorkouts[0].rows[0].actual.load=1;},TypeError);
    const b=await store.read();
    assert.equal(b.plans[0].weeks[0].status,'completed');assert.equal(b.zeta.a,1);
    assert.equal(b.finishedWorkouts.length,2);assert.equal(b.coachingReceipts.length,1);
    assert.equal(a.finishedWorkouts[0],b.finishedWorkouts[0]);assert.ok(isSharedEntry(b.finishedWorkouts[0]));
});
test('a step that replaces one field keeps every other piece as it is',async()=>{
    const {workspace:w}=await encodeWorkspace(base()),next={...keepWorkspace(w),revision:4};
    assert.equal(next.plans[0],w.plans[0]);assert.equal(next.zeta,w.zeta);
    const mine={...w,plans:[...w.plans,{id:'q'}]},kept=keepWorkspace(mine);
    assert.equal(kept.plans[0],w.plans[0]);assert.notEqual(kept.plans[1],mine.plans[1]);
});
test('a value that saving would change is refused, as before',async()=>{
    await assert.rejects(encodeWorkspace({...base(),zeta:{when:new Date(0)}}),/UNSUPPORTED_CANONICAL_VALUE/);
    await assert.rejects(encodeWorkspace({...base(),finishedWorkouts:[{n:NaN}]}),/UNSUPPORTED_CANONICAL_VALUE|WORKSPACE_SERIALIZATION_CONFLICT/);
});
