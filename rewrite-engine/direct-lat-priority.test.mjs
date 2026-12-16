import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {catalogDirectCredit} from './catalog-contract.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint,restoreSavedConstruction} from './plan-operations.mjs';
import {commitPlanReview,undoPlanCommit} from './plan-transactions.mjs';

const lat=EXERCISES.find(e=>e.legacyPart==='lats'&&e.movementFamily==='vertical_pull'&&
    e.equipment?.length&&e.equipment.every(x=>x==='cable')&&!e.flags.barbell&&!e.flags.bodyweight&&catalogDirectCredit(e,'lats')===1000);
const preferences={split:'upper_lower',focus:['lats','triceps'],allowSupersets:false};
const visit=(id,exerciseId,sets,dayId,role='hypertrophy_isolation',restSeconds=90)=>({
    id,exerciseId,dayId,role,requiredSets:sets,minimumVisitSets:sets,maximumSets:sets,
    setupSeconds:45,activeSeconds:35,restSeconds});
function construction(sets=3,{maximumSeconds=1800,accessorySets=3}={}){
    const phase={id:'h',phase:'hypertrophy_accumulation',weeks:2,doseCurve:{entryPermille:1000,exitPermille:1000},
        days:[{id:'upper',maximumSeconds,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0},
            {id:'lower',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
        visits:[visit('upper:lat',lat.id,sets,'upper','hypertrophy_compound',150),
            visit('upper:extension','overhead_cable_triceps',accessorySets,'upper'),
            visit('lower:extension','overhead_cable_triceps',3,'lower')],
        minimumWorkingSets:6,maximumWorkingSets:14,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null};
    return {kind:'explicit',preferences:structuredClone(preferences),input:{policyVersion:'explicit-phase-curves-v1',
        catalog:EXERCISES,equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],
        athleteDoseBounds:[{id:'direct.lats',min:2000,preferred:3000,max:8000,weight:3},
            {id:'direct.triceps',min:6000,preferred:6000,max:8000,weight:3}],phases:[phase]}};
}
const approve=r=>({accepted:true,fingerprint:r.approvalFingerprint});
async function fixture(){
    assert.ok(lat);
    const initial={revision:0,plans:[],history:[{id:'immutable-history',actual:100}],activeWorkout:null};
    const made=await reviewPlanOperation(initial,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'lat-priority',preferences,construction:construction(),recordConstructionRecipe:true});
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    const result=await applyPlanOperation(initial,made,approve(made));
    assert.equal(result.status,'operation_applied_for_persistence');
    return result.workspace;
}
function request(w,operation='optimize',sets=4,c=construction(sets)){
    const p=w.plans[0];
    return {operation,expectedWorkspaceRevision:w.revision,targetPolicyVersion:p.policyVersion,
        sourcePlanId:p.id,expectedPlanRevision:p.revision,scopeWeekIds:p.weeks.map(x=>x.id),
        construction:c,recordConstructionRecipe:true,reviewedDirectLatTargets:p.weeks.map(x=>({weekId:x.id,targetSets:sets}))};
}
test('exact direct lat targets review Optimize and Refresh equivalently, preserve roster and limits, commit once and cold Undo',async()=>{
    const w=await fixture(),before=structuredClone(w),p=w.plans[0];
    const reviews=[];
    for(const operation of ['optimize','refresh']){
        const r=await reviewPlanOperation(w,request(w,operation));
        assert.equal(r.status,'operation_review',JSON.stringify(r));
        assert.equal(r.mayAutoApply,false);
        assert.equal(r.proposal.transition.directLatReview.originalLimitsAudited,true);
        for(const [i,v] of r.proposal.transition.directLatReview.weeks.entries()){
            assert.equal(v.beforeSets,3);assert.equal(v.afterSets,4);assert.equal(v.targetSets,4);
            assert.equal(v.changes.length,1);assert.equal(v.changes[0].slotId,'upper:lat');
            assert.equal(v.afterWorkingSets-v.beforeWorkingSets,1);
            assert.deepEqual(r.proposal.plan.weeks[i].constructionLimits,p.weeks[i].constructionLimits);
        }
        assert.equal((await applyPlanOperation(w,r,{accepted:false,fingerprint:r.approvalFingerprint})).reason,'EXACT_APPROVAL_REQUIRED');
        const forged=structuredClone(r);forged.proposal.transition.directLatReview.weeks[0].targetSets=99;
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(w,forged,approve(forged))).reason,'CONSTRUCTION_REVIEW_CHANGED');
        reviews.push(r);
    }
    assert.deepEqual(reviews[0].proposal.plan,reviews[1].proposal.plan);
    let saved=structuredClone(w),writes=0;
    const store={read:async()=>JSON.parse(JSON.stringify(saved)),compareAndSwap:async(expected,next)=>{
        if(saved.revision!==expected.revision||await fingerprint(saved)!==expected.fingerprint)return false;
        saved=JSON.parse(JSON.stringify(next));writes++;return true;}};
    const committed=await commitPlanReview(store,reviews[0],approve(reviews[0]),'reviewed-lat-growth');
    assert.equal(committed.status,'transaction_committed',JSON.stringify(committed));
    assert.equal(writes,1);assert.deepEqual(saved.history,w.history);
    assert.equal((await restoreSavedConstruction(saved.plans[0],EXERCISES)).status,'saved_construction_ready');
    assert.equal((await reviewPlanOperation(await store.read(),request(saved))).status,'operation_unchanged');
    const undone=await undoPlanCommit(store,{operationId:'reviewed-lat-growth',undoId:'undo-lat-growth',
        accepted:true,expectedWorkspaceRevision:saved.revision});
    assert.equal(undone.status,'transaction_undone',JSON.stringify(undone));assert.equal(writes,2);
    assert.deepEqual(saved.plans[0].weeks,p.weeks);assert.deepEqual(saved.plans[0].constructionRecipe,p.constructionRecipe);
    assert.deepEqual(saved.history,w.history);assert.deepEqual(w,before);
    console.log('M3E_REVIEWED_DIRECT_LAT_GROWTH',JSON.stringify({weeks:2,before:3,after:4,exactRoster:true,originalLimits:true,
        optimizeRefreshEquivalent:true,coldUndo:true,writes,historyUnchanged:true}));
});
test('direct lat targets cannot silently grow unrelated rows, relax time, miss target or change protected slots',async()=>{
    const w=await fixture(),before=structuredClone(w);
    const miss=request(w,'optimize',4,construction(3));
    assert.equal((await reviewPlanOperation(w,miss)).reason,'DIRECT_LAT_TARGET_NOT_MET');
    const bad=request(w,'refresh',4,construction(4,{accessorySets:4}));
    assert.equal((await reviewPlanOperation(w,bad)).reason,'DIRECT_LAT_UNRELATED_OR_PROTECTED_CHANGE');
    const relaxed=request(w,'optimize',4,construction(4,{maximumSeconds:3600}));
    assert.equal((await reviewPlanOperation(w,relaxed)).reason,'DIRECT_LAT_PRODUCTIVE_CONSTRAINTS_REQUIRED');
    const locked=structuredClone(w);locked.plans[0].weeks[0].protectedSlotIds=['upper:lat'];
    assert.equal((await reviewPlanOperation(locked,request(locked))).reason,'PROTECTED_PROGRAMMING_CHANGED');
    const active=structuredClone(w);active.activeWorkout={id:'active'};
    assert.equal((await reviewPlanOperation(active,request(active))).reason,'EXACT_DIRECT_LAT_TARGET_SCOPE_REQUIRED');
    const incomplete=request(w);incomplete.reviewedDirectLatTargets.pop();
    assert.equal((await reviewPlanOperation(w,incomplete)).reason,'EXACT_DIRECT_LAT_TARGET_SCOPE_REQUIRED');
    assert.deepEqual(w,before);
});
