import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {reviewPlanOperation,fingerprint} from './plan-operations.mjs';
import {commitPlanReview,undoPlanCommit} from './plan-transactions.mjs';

const workspace=()=>({revision:0,plans:[],history:[{id:'actual-history'}],activeWorkout:null});
const preferences={focus:['triceps']};
const construction=(sets=3)=>({kind:'explicit',preferences,input:{
    policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['cable'],
    excludedExerciseIds:[],allowBodyweight:false,
    athleteDoseBounds:[{id:'direct.triceps',min:sets*1000,preferred:sets*1000,max:sets*1000,weight:3}],
    phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:1,
        doseCurve:{entryPermille:1000,exitPermille:1000},
        days:[{id:'upper',maximumSeconds:1200,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
        visits:[{id:'upper:triceps',exerciseId:'overhead_cable_triceps',dayId:'upper',
            requiredSets:sets,minimumVisitSets:sets,maximumSets:sets,setupSeconds:45,
            activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
        minimumWorkingSets:sets,maximumWorkingSets:sets,minimumPreviousSetRatioPermille:0,
        maximumPreviousSetRatioPermille:null}]}});
function store(initial=workspace()){
    let current=structuredClone(initial),fault=null;
    return {
        async read(){return structuredClone(current);},
        async compareAndSwap(expected,next){
            const snapshot=current;
            const hash=await fingerprint(snapshot);
            if(current!==snapshot||snapshot.revision!==expected.revision||hash!==expected.fingerprint)return false;
            if(fault==='before'){fault=null;throw Error('write interrupted');}
            current=structuredClone(next);
            if(fault==='after'){fault=null;throw Error('response lost');}
            return true;
        },
        setFault(v){fault=v;},
        mutate(fn){const next=structuredClone(current);fn(next);current=next;}
    };
}
const approve=r=>({accepted:true,fingerprint:r.approvalFingerprint});
async function create(w,id='p1'){
    const r=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:w.revision,
        targetPolicyVersion:'rewrite-v1',newPlanId:id,preferences,construction:construction()});
    assert.equal(r.status,'operation_review',JSON.stringify(r));return r;
}
test('concurrent reviewed writes cannot overwrite one another; repeated operation IDs are idempotent',async()=>{
    const db=store(),w=await db.read(),a=await create(w,'a'),b=await create(w,'b');
    const results=await Promise.all([commitPlanReview(db,a,approve(a),'op-a'),commitPlanReview(db,b,approve(b),'op-b')]);
    assert.equal(results.filter(x=>x.status==='transaction_committed').length,1);
    assert.equal(results.filter(x=>x.status==='transaction_unresolved').length,1);
    const final=await db.read();
    assert.equal(final.revision,1);assert.equal(final.plans.length,1);assert.equal(final.operationJournal.length,1);
    const winner=final.plans[0].id==='a'?a:b,id=final.operationJournal[0].id;
    assert.equal((await commitPlanReview(db,winner,approve(winner),id)).status,'transaction_already_applied');
    assert.equal((await commitPlanReview(db,winner===a?b:a,approve(winner===a?b:a),id)).reason,'OPERATION_ID_CONFLICT');
    assert.deepEqual(final.history,w.history);
});
test('interruption before write and lost response after write both recover without a duplicate plan',async()=>{
    const db=store(),r=await create(await db.read());
    db.setFault('before');
    assert.equal((await commitPlanReview(db,r,approve(r),'op')).reason,'PERSISTENCE_RESULT_UNKNOWN');
    assert.equal((await db.read()).plans.length,0);
    db.setFault('after');
    assert.equal((await commitPlanReview(db,r,approve(r),'op')).reason,'PERSISTENCE_RESULT_UNKNOWN');
    assert.equal((await db.read()).plans.length,1);
    assert.equal((await commitPlanReview(db,r,approve(r),'op')).status,'transaction_already_applied');
    assert.equal((await db.read()).operationJournal.length,1);
});
test('undo of new plan is scoped, exact and idempotent; later history changes invalidate undo',async()=>{
    const db=store(),w=await db.read(),r=await create(w);
    await commitPlanReview(db,r,approve(r),'create');
    const u={operationId:'create',undoId:'undo-create',expectedWorkspaceRevision:1,accepted:true};
    assert.equal((await undoPlanCommit(db,u)).status,'transaction_undone');
    const next=await db.read();assert.deepEqual(next.plans,[]);assert.deepEqual(next.history,w.history);
    assert.equal(next.revision,2);
    assert.equal((await undoPlanCommit(db,u)).status,'transaction_already_applied');
    const r2=await create(next);
    await commitPlanReview(db,r2,approve(r2),'create-2');
    db.mutate(s=>s.history.push({id:'later-actual'}));
    assert.equal((await undoPlanCommit(db,{operationId:'create-2',undoId:'undo-2',
        expectedWorkspaceRevision:3,accepted:true})).reason,'UNDO_SOURCE_CHANGED_OR_EXPIRED');
    assert.equal((await db.read()).plans.length,1);
});
test('undo restores existing programming with a monotonic revision, preserving other workspace data',async()=>{
    const db=store(),created=await create(await db.read());
    await commitPlanReview(db,created,approve(created),'create');
    const before=await db.read(),p=before.plans[0];
    const r=await reviewPlanOperation(before,{operation:'optimize',expectedWorkspaceRevision:before.revision,
        sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:'rewrite-v1',
        scopeWeekIds:p.weeks.map(x=>x.id),construction:construction(4)});
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.equal((await commitPlanReview(db,r,approve(r),'grow')).status,'transaction_committed');
    assert.equal((await undoPlanCommit(db,{operationId:'grow',undoId:'undo-grow',expectedWorkspaceRevision:2,
        accepted:true})).status,'transaction_undone');
    const after=await db.read();assert.deepEqual(after.plans[0],{...p,revision:3});
    assert.deepEqual(after.history,before.history);
    assert.equal(after.revision,3);
});
