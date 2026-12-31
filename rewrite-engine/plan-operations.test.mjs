import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {ROW_LAT_CREDIT} from './catalog-contract.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint,restoreSavedConstruction} from './plan-operations.mjs';
import {commitPlanReview,undoPlanCommit} from './plan-transactions.mjs';
const preferences={split:'upper_lower',focus:['triceps'],allowSupersets:false};
const workspace=()=>({revision:0,plans:[],history:[{id:'history-1',actual:100}],activeWorkout:{id:'issued-1'}});
function construction(sets=3){
    const visits=[{id:'upper:extension',exerciseId:'overhead_cable_triceps',dayId:'upper',
        requiredSets:sets,minimumVisitSets:sets,maximumSets:sets,setupSeconds:45,
        activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}];
    const input={policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,
        equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],
        athleteDoseBounds:[{id:'direct.triceps',min:sets*1000,preferred:sets*1000,max:sets*1000,weight:3}],
        phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:2,
            doseCurve:{entryPermille:1000,exitPermille:1000},
            days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
            visits,minimumWorkingSets:sets,maximumWorkingSets:sets,
            minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}]};
    return {kind:'explicit',preferences:structuredClone(preferences),input};
}
const request=(w,operation='create_program',extra={})=>({operation,
    expectedWorkspaceRevision:w.revision,targetPolicyVersion:'rewrite-v1',
    newPlanId:'p1',preferences,construction:construction(),...extra});
const accept=(w,r)=>applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
async function created(){
    const w=workspace(),r=await reviewPlanOperation(w,request(w));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence');
    return applied.workspace;
}
const edit=(w,extra={})=>request(w,'optimize',{sourcePlanId:'p1',expectedPlanRevision:w.plans[0].revision,
    scopeWeekIds:w.plans[0].weeks.map(x=>x.id),...extra});
test('canonical fingerprints preserve existing saved plans, key order and JSON escaping',async()=>{
    // Independent reference for the bytes already used in persisted envelopes.
    function original(value){
        if(Array.isArray(value))return '['+value.map(original).join(',')+']';
        if(value===null||typeof value!=='object')return JSON.stringify(value);
        return '{'+Object.keys(value).filter(k=>value[k]!==undefined).sort((a,b)=>a<b?-1:a>b?1:0)
            .map(k=>JSON.stringify(k)+':'+original(value[k])).join(',')+'}';
    }
    const controls=Array.from({length:32},(_,i)=>String.fromCharCode(i)).join('');
    const keys=['2','10','__proto__','é','e\u0301','🏋️','\ud800','\udfff','\u2028\u2029','"\\',controls,''];
    const record=Object.fromEntries(keys.map(k=>[k,k]));
    const plan=await created();
    for(const value of [plan,construction(),record,{v:undefined,n:null,flags:[true,false]},
        [0,-0,1e-7,1e21,Number.MIN_VALUE,Number.MAX_VALUE],['a',,'b']]){
        assert.equal(await fingerprint(value),createHash('sha256').update(original(value)).digest('hex'));
    }
    assert.equal(await fingerprint(record),await fingerprint(Object.fromEntries(Object.entries(record).reverse())));
    const prior=await fingerprint(plan);
    plan.revision++;
    assert.notEqual(await fingerprint(plan),prior);
    for(const invalid of [NaN,Infinity,-Infinity,1n,undefined,new Date(),new Map(),()=>0])
        await assert.rejects(fingerprint([invalid]),/UNSUPPORTED_CANONICAL_VALUE/);
});
test('create uses exact reviewed executable bytes and leaves source workspace untouched',async()=>{
    const w=workspace(),before=structuredClone(w),r=await reviewPlanOperation(w,request(w));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.equal(r.mayAutoApply,false);
    assert.equal(r.approvalFingerprint.length,64);
    assert.equal(r.proposal.plan.weeks.length,2);
    assert.equal(r.proposal.diff[0].proposedSets,3);
    assert.equal((await applyPlanOperation(w,r,{accepted:false,fingerprint:r.approvalFingerprint})).reason,'EXACT_APPROVAL_REQUIRED');
    const tampered=structuredClone(r);tampered.proposal.plan.weeks[0].sessions[0].exercises[0].sets=1;
    assert.equal((await accept(w,tampered)).reason,'EXACT_APPROVAL_REQUIRED');
    const applied=await accept(w,r);
    assert.equal(applied.status,'operation_applied_for_persistence');
    // The saved plan is the reviewed plan with its edit list started (plan-document.mjs).
    const {source,edits}=applied.workspace.plans[0];
    assert.deepEqual(applied.workspace.plans[0],r.proposal.plan);
    assert.equal(source.kind,'generated');assert.deepEqual(edits,[]);
    assert.deepEqual(applied.workspace.history,w.history);
    assert.deepEqual(applied.workspace.activeWorkout,w.activeWorkout);
    assert.deepEqual(w,before);
    assert.equal((await accept(applied.workspace,r)).reason,'STALE_REVIEW');
});
test('optimize rejects contraction and protected slot changes, converges on same-policy no-op',async()=>{
    const w=await created();
    assert.equal((await reviewPlanOperation(w,edit(w))).status,'operation_unchanged');
    const reduced=await reviewPlanOperation(w,edit(w,{construction:construction(2)}));
    assert.equal(reduced.reason,'DOSE_REDUCTION_REQUIRES_REVIEW');
    assert.equal(reduced.detail.before,3);
    assert.equal(reduced.detail.after,2);
    assert.equal(reduced.retentionAttempt.reason,'CONSTRUCTION_UNRESOLVED');
    const protectedW=structuredClone(w);protectedW.plans[0].weeks[0].protectedSlotIds=['upper:extension'];
    const protectedR=await reviewPlanOperation(protectedW,edit(protectedW,{construction:construction(4)}));
    assert.equal(protectedR.reason,'PROTECTED_PROGRAMMING_CHANGED');
    assert.equal(protectedR.retentionAttempt.reason,'CONSTRUCTION_UNRESOLVED');
    const grown=await reviewPlanOperation(w,edit(w,{construction:construction(4)}));
    assert.equal(grown.status,'operation_review');
    assert.equal(grown.proposal.diff[0].proposedSets,4);
    const next=(await accept(w,grown)).workspace;
    assert.equal(next.plans[0].revision,2);
    assert.equal((await reviewPlanOperation(next,edit(next,{construction:construction(4)}))).status,'operation_unchanged');
});
test('refresh locks issued and completed weeks, refuses mismatched predecessors, preserves metadata',async()=>{
    const w=await created();w.plans[0].weeks[0].status='completed';
    w.plans[0].weeks[0].actualReceipt={id:'locked-actual'};
    w.plans[0].name='Original plan';
    const scope=[w.plans[0].weeks[1].id];
    const r=await reviewPlanOperation(w,edit(w,{operation:'refresh',scopeWeekIds:scope,targetPolicyVersion:'rewrite-v2'}));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.deepEqual(r.proposal.plan.weeks[0],w.plans[0].weeks[0]);
    assert.equal(r.proposal.plan.name,'Original plan');
    const changed=await reviewPlanOperation(w,edit(w,{operation:'refresh',scopeWeekIds:scope,construction:construction(4)}));
    assert.equal(changed.status,'operation_review',JSON.stringify(changed));
    assert.deepEqual(changed.proposal.plan.weeks[0],w.plans[0].weeks[0]);
    assert.equal(changed.proposal.plan.weeks[1].audit.workingSets,4);
    assert.equal((await reviewPlanOperation(w,edit(w))).reason,'INVALID_OR_LOCKED_SCOPE');
    const stale=structuredClone(w);stale.history.push({id:'new-history'});
    assert.equal((await accept(stale,r)).reason,'STALE_REVIEW');
});
test('restart and duplicate use distinct IDs and keep source completed weeks and history unchanged',async()=>{
    const w=await created();w.plans[0].weeks[0].status='completed';
    for(const operation of ['restart','duplicate']){
        const r=await reviewPlanOperation(w,request(w,operation,{sourcePlanId:'p1',expectedPlanRevision:1,newPlanId:operation+'-p2'}));
        assert.equal(r.status,'operation_review',JSON.stringify(r));
        const next=(await accept(w,r)).workspace;
        assert.deepEqual(next.plans[0],w.plans[0]);
        assert.deepEqual(next.history,w.history);
        assert.ok(next.plans[1].weeks.every(x=>x.status==='planned'));
        assert.ok(next.plans[1].weeks.every(x=>!w.plans[0].weeks.some(y=>y.id===x.id)));
    }
});
test('preference snapshot and topology cannot silently change during optimization',async()=>{
    const w=await created(),c=construction();
    c.preferences={...preferences,allowSupersets:true};
    assert.equal((await reviewPlanOperation(w,edit(w,{construction:c}))).reason,'PREFERENCE_SNAPSHOT_MISMATCH');
    const t=construction();t.input.phases[0].id='different-block';
    assert.equal((await reviewPlanOperation(w,edit(w,{construction:t}))).reason,'UNAUTHORIZED_PLAN_TOPOLOGY_CHANGE');
});

function replacementWithGrowth(){
    const c=construction(5);
    const p=c.input.phases[0];
    p.visits=[{...p.visits[0],id:'upper:replacement',exerciseId:'cable_pushdown',
        requiredSets:0,minimumVisitSets:2,maximumSets:5}];
    return c;
}
test('constructive optimize reserves manually protected rows absent from candidate roster and allocates remaining dose',async()=>{
    const w=await created(),p=w.plans[0];
    for(const week of p.weeks){
        week.protectedSlotIds=['upper:extension'];
        week.sessions[0].exercises[0].prescription.owner='manual';
        week.sessions[0].exercises[0].prescription.reps=[11,14];
    }
    const before=structuredClone(w),c=replacementWithGrowth();
    // Use a real alternate cable movement distinct from the protected slot.
    const alternate=EXERCISES.find(e=>e.id!== 'overhead_cable_triceps'&&e.muscles.triceps?.credit===1&&
        e.equipment.every(x=>x==='cable')&&!e.flags.compound);
    assert.ok(alternate);
    c.input.phases[0].visits[0].exerciseId=alternate.id;
    const r=await reviewPlanOperation(w,edit(w,{construction:c}));
    assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
    const explicit=await reviewPlanOperation(w,edit(w,{retentionMode:'constructive',construction:c}));
    assert.deepEqual(r,explicit);
    for(const [i,week] of r.proposal.plan.weeks.entries()){
        assert.equal(week.audit.workingSets,5);
        assert.equal(week.sessions[0].exercises.length,2);
        assert.deepEqual(week.sessions[0].exercises.find(e=>e.slotId==='upper:extension'),
            p.weeks[i].sessions[0].exercises[0]);
    }
    const applied=await accept(w,r);
    assert.equal(applied.status,'operation_applied_for_persistence');
    assert.deepEqual(w,before);
});
test('constructive refresh uses immutable preceding week rather than regenerating it to a new volume',async()=>{
    const w=await created(),p=w.plans[0];
    p.weeks[0].status='completed';p.weeks[0].actualReceipt={id:'history-immutable'};
    const c=construction(4);c.input.phases[0].minimumPreviousDoseRatios=[{id:'direct.triceps',permille:1000}];
    const r=await reviewPlanOperation(w,edit(w,{operation:'refresh',retentionMode:'constructive',
        scopeWeekIds:[p.weeks[1].id],construction:c}));
    assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
    assert.deepEqual(r.proposal.plan.weeks[0],p.weeks[0]);
    assert.equal(r.proposal.plan.weeks[1].doseContinuity[0].previous,3000);
    assert.equal(r.proposal.plan.weeks[1].audit.workingSets,4);
    assert.equal((await accept(w,r)).status,'operation_applied_for_persistence');
});
test('constructive constraints never drop protected work to satisfy incompatible reviewed caps',async()=>{
    const w=await created();w.plans[0].weeks[0].protectedSlotIds=['upper:extension'];
    const c=construction(2);
    const r=await reviewPlanOperation(w,edit(w,{retentionMode:'constructive',construction:c}));
    assert.equal(r.reason,'CONSTRUCTION_UNRESOLVED');
    assert.equal(r.detail.reason,'RETENTION_CONSTRAINT_REFUSED');
    assert.equal(r.detail.detail.retained.reason,'RETAINED_SET_BOUND_CONFLICT');
    c.input.phases[0].visits[0].maximumSets=3;
    const dose=await reviewPlanOperation(w,edit(w,{retentionMode:'constructive',construction:c}));
    assert.equal(dose.detail.detail.retained.reason,'SOURCE_DOSE_EXCEEDS_CAP');
    const blocked=construction();blocked.input.excludedExerciseIds=['overhead_cable_triceps'];
    const bad=await reviewPlanOperation(w,edit(w,{retentionMode:'constructive',construction:blocked}));
    assert.equal(bad.reason,'CONSTRUCTION_UNRESOLVED');
    assert.equal(bad.detail.detail.retained.reason,'RETAINED_CONTRACT_REFUSED');
});

test('default constructive fallback is equivalent across optimize refresh restart and duplicate',async()=>{
    const w=await created(),p=w.plans[0],c=replacementWithGrowth();
    const alternate=EXERCISES.find(e=>e.id!=='overhead_cable_triceps'&&e.muscles.triceps?.credit===1&&
        e.equipment.every(x=>x==='cable')&&!e.flags.compound);
    assert.ok(alternate);c.input.phases[0].visits[0].exerciseId=alternate.id;
    for(const week of p.weeks){
        week.protectedSlotIds=['upper:extension'];
        week.sessions[0].exercises[0].prescription.owner='manual';
        week.sessions[0].exercises[0].prescription.reps=[11,14];
    }
    const before=structuredClone(w);let expected;
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const req=edit(w,{operation,construction:c,newPlanId:operation+'-copy'});
        const r=await reviewPlanOperation(w,req);
        assert.equal(r.status,'operation_review',JSON.stringify(r));
        const explicit=await reviewPlanOperation(w,{...req,retentionMode:'constructive'});
        assert.deepEqual(r,explicit);
        const rows=r.proposal.plan.weeks.map(x=>x.sessions);
        if(expected)assert.deepEqual(rows,expected);else expected=rows;
        assert.ok(r.proposal.plan.weeks.every(x=>x.audit.workingSets===5));
        const applied=await accept(w,r);
        assert.equal(applied.status,'operation_applied_for_persistence');
        assert.deepEqual(applied.workspace.history,w.history);
        if(['restart','duplicate'].includes(operation))assert.deepEqual(applied.workspace.plans[0],p);
        assert.deepEqual(w,before);
    }
    const nonsuffix=await reviewPlanOperation(w,edit(w,{construction:c,scopeWeekIds:[p.weeks[0].id]}));
    assert.equal(nonsuffix.status,'operation_unresolved');
    assert.equal(nonsuffix.retentionAttempt,undefined);
});

test('optimize reconstructs authored amplifier context rather than silently stripping it',async()=>{
    const w=workspace(),c=construction();
    const v=c.input.phases[0].visits[0];
    Object.assign(v,{techniqueType:'lengthened_partials',techniquePhase:'hypertrophy_accumulation',
        techniqueExperience:'advanced',techniqueSource:'authored'});
    const created=await reviewPlanOperation(w,request(w,'create_program',{construction:c}));
    assert.equal(created.status,'operation_review',JSON.stringify(created));
    assert.equal(created.proposal.diff[0].amplifiers.after,1);
    const original=(await accept(w,created)).workspace;
    const next=await reviewPlanOperation(original,edit(original,{targetPolicyVersion:'rewrite-v2'}));
    assert.equal(next.status,'operation_review',JSON.stringify(next));
    for(const [i,week] of next.proposal.plan.weeks.entries()){
        assert.deepEqual(week.sessions[0].exercises[0].prescription.advancedTechnique,
            original.plans[0].weeks[i].sessions[0].exercises[0].prescription.advancedTechnique);
        assert.equal(next.proposal.diff[i].amplifiers.before,1);
        assert.equal(next.proposal.diff[i].amplifiers.after,1);
        assert.deepEqual(next.proposal.diff[i].amplifiers.removed,[]);
    }
});
test('automatic amplifier removal is visible in a reviewed plan diff',async()=>{
    const w=workspace(),c=construction();
    Object.assign(c.input.phases[0].visits[0],{techniqueType:'lengthened_partials',
        techniquePhase:'hypertrophy_accumulation',techniqueExperience:'advanced',techniqueSource:'automatic'});
    const created=await reviewPlanOperation(w,request(w,'create_program',{construction:c}));
    assert.equal(created.status,'operation_review',JSON.stringify(created));
    const original=(await accept(w,created)).workspace;
    const next=await reviewPlanOperation(original,edit(original,{targetPolicyVersion:'rewrite-v2'}));
    assert.equal(next.status,'operation_review',JSON.stringify(next));
    const d=next.proposal.diff[0].amplifiers;
    assert.equal(d.before,1);assert.equal(d.after,0);
    assert.deepEqual(d.removed,[{slotId:'upper:extension',type:'lengthened_partials',
        source:'automatic',reason:'NOT_SELECTED_IN_PROPOSED_PROGRAM'}]);
    assert.equal(next.mayAutoApply,false);
});

test('equal aggregate back work cannot mask direct lat contraction during optimize or refresh',async()=>{
    const w=workspace(),make=(part)=>{
        const c=construction(),p=c.input.phases[0];
        const ex=EXERCISES.find(e=>e.legacyPart===part&&e.muscles?.back?.credit===1&&
            e.equipment?.every(x=>x==='cable')&&e.flags?.barbell===false&&!e.flags?.bodyweight&&
            (part==='lats'?e.movementFamily==='vertical_pull':e.movementFamily==='horizontal_pull')&&
            // A row that trains the upper back only: the neutral-grip seated rows
            // count fully for lats (catalog-contract ROW_LAT_CREDIT, Dec 30).
            !Object.hasOwn(ROW_LAT_CREDIT,e.id));
        assert.ok(ex,part);
        c.input.athleteDoseBounds=[{id:'direct.back',min:3000,preferred:3000,max:3000,weight:3}];
        p.visits[0]={...p.visits[0],id:'upper:back',exerciseId:ex.id,role:'hypertrophy_compound',restSeconds:150};
        return c;
    };
    const made=await reviewPlanOperation(w,request(w,'create_program',{construction:make('lats')}));
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    const saved=(await accept(w,made)).workspace;
    for(const operation of ['optimize','refresh']){
        const review=await reviewPlanOperation(saved,edit(saved,{operation,construction:make('upper_back')}));
        assert.equal(review.reason,'DOSE_REDUCTION_REQUIRES_REVIEW',JSON.stringify(review));
        assert.equal(review.detail.muscle,'lats');
        assert.equal(review.detail.before,3);assert.equal(review.detail.after,0);
    }
});

test('reviewed rest survives optimize refresh restart and duplicate through constructive retention',async()=>{
    const initial=workspace(),c=construction();
    Object.assign(c.input.phases[0].visits[0],{restSeconds:120,reviewedRestSeconds:120});
    const made=await reviewPlanOperation(initial,request(initial,'create_program',{construction:c}));
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    const applied=await accept(initial,made);
    assert.equal(applied.status,'operation_applied_for_persistence');
    const w=applied.workspace,before=structuredClone(w);
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const q=operation==='optimize'||operation==='refresh'?edit(w,{operation,targetPolicyVersion:'rewrite-v2'}):
            request(w,operation,{sourcePlanId:'p1',expectedPlanRevision:w.plans[0].revision,newPlanId:operation+'-rest'});
        const review=await reviewPlanOperation(w,q);
        assert.equal(review.status,'operation_review',JSON.stringify(review));
        for(const week of review.proposal.plan.weeks){
            const p=week.sessions[0].exercises[0].prescription;
            assert.equal(p.restSeconds,120);
            assert.equal(p.restAdjustment.referenceSeconds,90);
            assert.equal(week.audit.workingSets,3);
            assert.equal(week.audit.days[0].seconds,w.plans[0].weeks[0].audit.days[0].seconds);
        }
        assert.equal((await accept(w,review)).status,'operation_applied_for_persistence');
    }
    assert.deepEqual(w,before);
});

test('explicit removal of unissued terminal deload preserves every productive week and supports durable undo',async()=>{
    const original={...workspace(),activeWorkout:null},c=construction();
    const base=c.input.phases[0];
    c.input.phases.push({...structuredClone(base),id:'recovery',phase:'recovery',weeks:1});
    for(const calendar of [{},{anchorDate:'2026-12-07',patterns:[{dayId:'upper',offset:0}]}]){
        const built=await reviewPlanOperation(original,request(original,'create_cycle',{construction:c,calendar,recordConstructionRecipe:true}));
        assert.equal(built.status,'operation_review',JSON.stringify(built.detail));
        const w=(await accept(original,built)).workspace,p=w.plans[0],last=p.weeks.at(-1);
        const q={operation:'remove_planned_deload',expectedWorkspaceRevision:w.revision,
            sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
            deload:{blockId:last.blockId,reason:'Athlete opts out of final recovery week'}};
        const r=await reviewPlanOperation(w,q);
        assert.equal(r.status,'operation_review',JSON.stringify(r));
        assert.deepEqual(r.proposal.plan.weeks,p.weeks.slice(0,-1));
        assert.deepEqual(r.proposal.plan.calendar.entries,p.calendar.entries.filter(e=>e.weekId!==last.id));
        const restored=await restoreSavedConstruction(r.proposal.plan,EXERCISES);
        assert.equal(restored.status,'saved_construction_ready',JSON.stringify(restored));
        assert.deepEqual(restored.construction.input.phases,c.input.phases.slice(0,-1));
        assert.equal(r.proposal.diff[0].previousSets,3);
        assert.equal(r.proposal.diff[0].proposedSets,0);
        assert.equal(r.mayAutoApply,false);
        const tampered=structuredClone(r);
        tampered.proposal.plan.weeks[0].sessions[0].exercises[0].sets=1;
        tampered.approvalFingerprint=await fingerprint(tampered.proposal);
        assert.equal((await accept(w,tampered)).reason,'DELOAD_REMOVAL_REVIEW_CHANGED');
        let saved=structuredClone(w);
        const store={async read(){return structuredClone(saved);},
            async compareAndSwap(expected,next){
                if(saved.revision!==expected.revision||await fingerprint(saved)!==expected.fingerprint)return false;
                saved=structuredClone(next);return true;
            }};
        const commit=await commitPlanReview(store,r,{accepted:true,fingerprint:r.approvalFingerprint},'remove-deload');
        assert.equal(commit.status,'transaction_committed',JSON.stringify(commit));
        assert.deepEqual(saved.history,w.history);
        assert.deepEqual(saved.plans[0].weeks,p.weeks.slice(0,-1));
        assert.deepEqual(saved.plans[0].deloadRemovalHistory[0].removedWeekIds,[last.id]);
        const undo=await undoPlanCommit(store,{operationId:'remove-deload',undoId:'undo-deload',
            accepted:true,expectedWorkspaceRevision:saved.revision});
        assert.equal(undo.status,'transaction_undone',JSON.stringify(undo));
        assert.deepEqual(saved.plans[0].weeks,p.weeks);
        assert.deepEqual(saved.plans[0].calendar,p.calendar);
        assert.deepEqual(saved.plans[0].constructionRecipe,p.constructionRecipe);
        const busy=structuredClone(w);busy.activeWorkout={workoutId:'active'};
        assert.equal((await reviewPlanOperation(busy,q)).reason,'ACTIVE_WORKOUT_LOCK');
        const manual=structuredClone(w);manual.plans[0].weeks.at(-1).protectedSlotIds=['upper:extension'];
        assert.equal((await reviewPlanOperation(manual,q)).reason,'DELOAD_REMOVAL_PROTECTED_WORK');
        const receipt=structuredClone(w);receipt.coachingReceipts=[{planId:p.id,weekId:last.id}];
        assert.equal((await reviewPlanOperation(receipt,q)).reason,'DELOAD_REMOVAL_RECORDED_ACTIVITY');
        assert.equal((await reviewPlanOperation(w,{...q,deload:{...q.deload,blockId:p.weeks[0].blockId}})).reason,
            'TERMINAL_RECOVERY_BLOCK_REQUIRED');
    }
});


test('approved generation cannot persist a rehashed stale or contracted executable proposal',async()=>{
    const w=await created();
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const copying=['restart','duplicate'].includes(operation);
        const q=edit(w,{operation,construction:construction(4),...(copying?{newPlanId:'copy-'+operation}:{})});
        const reviewed=await reviewPlanOperation(w,q);
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
        const altered=structuredClone(reviewed);
        altered.proposal.plan.weeks[1].sessions[0].exercises[0].sets=1;
        altered.approvalFingerprint=await fingerprint(altered.proposal);
        assert.equal((await accept(w,altered)).reason,'CONSTRUCTION_REVIEW_CHANGED');
        const original=await accept(w,reviewed);
        assert.equal(original.status,'operation_applied_for_persistence',JSON.stringify(original));
        assert.equal(original.workspace.plans.at(-1).weeks[1].sessions[0].exercises[0].sets,4);
        const dose=reviewed.proposal.diff[1].doseComparison;
        assert.equal(dose.status,'dose_comparison_ready');
        assert.deepEqual(dose.ledger.find(t=>t.id==='direct.triceps'),{id:'direct.triceps',before:3000,after:4000,delta:1000});
        assert.equal(dose.proposedDays[0].workingSets,4);
        assert.equal(dose.proposedDays[0].singleSetAccessories,0);
        assert.deepEqual(w.history,original.workspace.history);
    }
    const empty=workspace(),reviewed=await reviewPlanOperation(empty,request(empty));
    const altered=structuredClone(reviewed);altered.proposal.plan.weeks[0].sessions[0].exercises[0].prescription.rir=10;
    altered.approvalFingerprint=await fingerprint(altered.proposal);
    assert.equal((await accept(empty,altered)).reason,'CONSTRUCTION_REVIEW_CHANGED');
});


test('authorized pair suggestions follow Optimize, Refresh and Restart without pairing protected or historical work',async()=>{
    const w=workspace(),c=construction();
    c.preferences={...preferences,allowSupersets:true};c.input.allowSupersets=true;
    c.input.equipment.push('dumbbell');
    c.input.athleteDoseBounds.push({id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3});
    const phase=c.input.phases[0];
    phase.visits.push({...phase.visits[0],id:'upper:curl',exerciseId:'db_curl'});
    phase.minimumWorkingSets=phase.maximumWorkingSets=6;
    const create=await reviewPlanOperation(w,request(w,'create_program',{preferences:c.preferences,construction:c}));
    assert.equal(create.status,'operation_review',JSON.stringify(create));
    assert.equal(create.proposal.transition.supersetAdvisory.weeks[0].sessions[0].pairs.length,1);
    const applied=await accept(w,create);
    assert.equal(applied.status,'operation_applied_for_persistence');
    const existing=applied.workspace;existing.plans[0].weeks[0].status='completed';
    const before=structuredClone(existing),scope=[existing.plans[0].weeks[1].id];
    for(const operation of ['optimize','refresh']){
        const r=await reviewPlanOperation(existing,edit(existing,{operation,scopeWeekIds:scope,targetPolicyVersion:'rewrite-v2',construction:c}));
        assert.equal(r.status,'operation_review',JSON.stringify(r));
        assert.deepEqual(r.proposal.plan.weeks[0],existing.plans[0].weeks[0]);
        const advisory=r.proposal.transition.supersetAdvisory;
        assert.equal(advisory.auditedTimeCreditSeconds,0);
        assert.deepEqual(advisory.weeks.map(x=>x.absoluteWeek),[2]);
        assert.equal(advisory.weeks[0].sessions[0].pairs.length,1);
        assert.equal((await accept(existing,r)).status,'operation_applied_for_persistence');
    }
    const restart=await reviewPlanOperation(existing,request(existing,'restart',{sourcePlanId:'p1',expectedPlanRevision:1,newPlanId:'p2',construction:c}));
    assert.equal(restart.status,'operation_review',JSON.stringify(restart));
    assert.equal(restart.proposal.transition.supersetAdvisory.weeks[0].sessions[0].pairs.length,1);
    assert.deepEqual(existing,before);
});


test('manual exercise order is exact, audited, week-local, preserved by reconstruction and undoable',async()=>{
    const initial=workspace();delete initial.activeWorkout;
    const c=construction();c.input.equipment.push('dumbbell');c.input.athleteDoseBounds.push({id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3});
    const phase=c.input.phases[0];phase.visits.push({...phase.visits[0],id:'upper:curl',exerciseId:'db_curl'});phase.minimumWorkingSets=phase.maximumWorkingSets=6;
    const create=await reviewPlanOperation(initial,request(initial,'create_program',{construction:c,recordConstructionRecipe:true}));
    assert.equal(create.status,'operation_review',JSON.stringify(create));const w=(await accept(initial,create)).workspace,p=w.plans[0],week=p.weeks[0],rows=week.sessions[0].exercises;
    const q={operation:'reorder_exercises',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,exerciseOrder:{weekId:week.id,dayId:'upper',slotId:rows[0].slotId,direction:1}};
    const review=await reviewPlanOperation(w,q);assert.equal(review.status,'operation_review',JSON.stringify(review));
    assert.deepEqual(review.proposal.plan.weeks[0].sessions[0].exercises,[rows[1],rows[0]]);
    assert.deepEqual(review.proposal.plan.weeks[1],p.weeks[1]);assert.deepEqual(review.proposal.plan.weeks[0].audit,week.audit);
    assert.equal((await reviewPlanOperation({...w,activeWorkout:{}},q)).reason,'EXPLICIT_EXERCISE_ORDER_REQUIRED');
    const next=(await accept(w,review)).workspace;assert.deepEqual(next.history,w.history);
    const saved=await restoreSavedConstruction(next.plans[0],EXERCISES);assert.equal(saved.status,'saved_construction_ready');
    for(const operation of ['optimize','refresh']){
        const r=await reviewPlanOperation(next,{operation,expectedWorkspaceRevision:next.revision,sourcePlanId:p.id,expectedPlanRevision:next.plans[0].revision,targetPolicyVersion:p.policyVersion,construction:saved.construction,scopeWeekIds:p.weeks.map(w=>w.id),recordConstructionRecipe:true});
        assert.ok(['operation_unchanged','operation_review'].includes(r.status),JSON.stringify(r));
        if(r.status==='operation_review')assert.deepEqual(r.proposal.plan.weeks[0].sessions[0].exercises.map(e=>e.slotId),[rows[1].slotId,rows[0].slotId]);
    }
    const forged=structuredClone(review);forged.proposal.plan.weeks[1].sessions[0].exercises.reverse();forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await accept(w,forged)).reason,'EXERCISE_ORDER_REVIEW_CHANGED');
});


test('manual program rest edit is audited, week-local, retained by reconstruction and rejects forged proposals',async()=>{
    const initial=workspace();delete initial.activeWorkout;
    const made=await reviewPlanOperation(initial,request(initial,'create_program',{recordConstructionRecipe:true}));assert.equal(made.status,'operation_review');
    const w=(await accept(initial,made)).workspace,p=w.plans[0],week=p.weeks[0],row=week.sessions[0].exercises[0];
    const q={operation:'edit_program_rest',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,restEdit:{weekId:week.id,dayId:'upper',slotId:row.slotId,restSeconds:120}};
    const r=await reviewPlanOperation(w,q);assert.equal(r.status,'operation_review',JSON.stringify(r));
    const edited=r.proposal.plan.weeks[0];assert.equal(edited.sessions[0].exercises[0].prescription.restSeconds,120);assert.equal(edited.audit.workingSets,week.audit.workingSets);assert.equal(edited.audit.days[0].seconds-week.audit.days[0].seconds,60);assert.deepEqual(r.proposal.plan.weeks[1],p.weeks[1]);
    assert.equal((await reviewPlanOperation({...w,activeWorkout:{}},q)).reason,'EXPLICIT_PROGRAM_REST_REQUIRED');
    assert.equal((await reviewPlanOperation(w,{...q,restEdit:{...q.restEdit,restSeconds:181}})).reason,'PROGRAM_REST_OUTSIDE_REVIEWED_POLICY');
    // A valid rest prescription must also fit the actual saved duration cap.
    const tight=construction();tight.input.phases[0].days[0].maximumSeconds=week.audit.days[0].seconds;
    const tightMade=await reviewPlanOperation(initial,request(initial,'create_program',{construction:tight,recordConstructionRecipe:true}));
    assert.equal(tightMade.status,'operation_review',JSON.stringify(tightMade));
    const tightW=(await accept(initial,tightMade)).workspace,tightP=tightW.plans[0],tightWeek=tightP.weeks[0];
    const tightRequest={...q,expectedWorkspaceRevision:tightW.revision,sourcePlanId:tightP.id,expectedPlanRevision:tightP.revision,
        restEdit:{...q.restEdit,weekId:tightWeek.id,slotId:tightWeek.sessions[0].exercises[0].slotId}};
    const tightBefore=structuredClone(tightW);
    assert.equal((await reviewPlanOperation(tightW,tightRequest)).reason,'PROGRAM_REST_TIME_OR_CONSTRAINT_REVIEW_REQUIRED');
    assert.deepEqual(tightW,tightBefore);
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence');const next=applied.workspace;assert.deepEqual(next.history,w.history);
    const saved=await restoreSavedConstruction(next.plans[0],EXERCISES);assert.equal(saved.status,'saved_construction_ready');
    for(const operation of ['optimize','refresh']){const review=await reviewPlanOperation(next,{operation,expectedWorkspaceRevision:next.revision,sourcePlanId:p.id,expectedPlanRevision:next.plans[0].revision,targetPolicyVersion:p.policyVersion,construction:saved.construction,scopeWeekIds:p.weeks.map(w=>w.id),recordConstructionRecipe:true});assert.ok(['operation_unchanged','operation_review'].includes(review.status),JSON.stringify(review));if(review.status==='operation_review')assert.equal(review.proposal.plan.weeks[0].sessions[0].exercises[0].prescription.restSeconds,120);}
    const forged=structuredClone(r);forged.proposal.plan.weeks[1].sessions[0].exercises[0].sets=1;forged.approvalFingerprint=await fingerprint(forged.proposal);assert.equal((await accept(w,forged)).reason,'PROGRAM_REST_REVIEW_CHANGED');
    const reset=await reviewPlanOperation(next,{...q,expectedWorkspaceRevision:next.revision,expectedPlanRevision:next.plans[0].revision,restEdit:{...q.restEdit,restSeconds:90}});assert.equal(reset.status,'operation_review',JSON.stringify(reset));assert.deepEqual(reset.proposal.plan.weeks[0].sessions,week.sessions);
});


test('manual program prescription edit is exact, independently audited and preserves load progression',async()=>{
    const initial=workspace();delete initial.activeWorkout;
    const c=construction();const phase=c.input.phases[0];
    phase.weeks=1;phase.maximumWorkingSets=4;phase.visits[0].maximumSets=4;
    c.input.athleteDoseBounds[0].max=4000;
    const made=await reviewPlanOperation(initial,request(initial,'create_program',{construction:c,recordConstructionRecipe:true}));
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    const w=(await accept(initial,made)).workspace,p=w.plans[0],week=p.weeks[0],row=week.sessions[0].exercises[0];
    const q={operation:'edit_program_prescription',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,
        prescriptionEdit:{weekId:week.id,dayId:'upper',slotId:row.slotId,sets:4,reps:[10,12],rir:2}};
    assert.equal(row.sets,3);
    const original=structuredClone(w),r=await reviewPlanOperation(w,q);
    assert.equal(r.status,'operation_review',JSON.stringify(r));assert.deepEqual(w,original);
    const edited=r.proposal.plan.weeks[0],e=edited.sessions[0].exercises[0];
    assert.equal(e.sets,4);assert.deepEqual(e.prescription.reps,[10,12]);assert.equal(e.prescription.rir,2);
    assert.equal(e.prescription.progressionMethod,row.prescription.progressionMethod);assert.equal(e.prescription.owner,row.prescription.owner);
    assert.equal(e.userOwned,true);assert.equal(edited.audit.workingSets,4);assert.equal(edited.audit.days[0].seconds-week.audit.days[0].seconds,125);
    assert.equal(r.proposal.transition.exactReconstruction,true);
    const forged=structuredClone(r);forged.proposal.plan.weeks[0].sessions[0].exercises[0].prescription.rir=0;forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await accept(w,forged)).reason,'PROGRAM_PRESCRIPTION_REVIEW_CHANGED');
    const refused=await reviewPlanOperation(w,{...q,prescriptionEdit:{...q.prescriptionEdit,sets:5}});assert.equal(refused.reason,'PROGRAM_PRESCRIPTION_DOSE_OR_TIME_REVIEW_REQUIRED');
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));assert.deepEqual(applied.workspace.history,w.history);
    const next=applied.workspace,saved=await restoreSavedConstruction(next.plans[0],EXERCISES);assert.equal(saved.status,'saved_construction_ready');
    for(const operation of ['optimize','refresh']){
        const rr=await reviewPlanOperation(next,{operation,expectedWorkspaceRevision:next.revision,sourcePlanId:p.id,expectedPlanRevision:next.plans[0].revision,targetPolicyVersion:p.policyVersion,construction:saved.construction,scopeWeekIds:[week.id],recordConstructionRecipe:true});
        assert.ok(['operation_unchanged','operation_review'].includes(rr.status),JSON.stringify(rr));
        if(rr.status==='operation_review')assert.deepEqual(rr.proposal.plan.weeks[0].sessions[0].exercises[0],e);
    }
    const again=await reviewPlanOperation(next,{...q,expectedWorkspaceRevision:next.revision,expectedPlanRevision:next.plans[0].revision,prescriptionEdit:{...q.prescriptionEdit,sets:3,rir:1}});
    assert.equal(again.status,'operation_review',JSON.stringify(again));
    assert.equal((await reviewPlanOperation({...w,activeWorkout:{}},q)).reason,'EXPLICIT_PROGRAM_PRESCRIPTION_REQUIRED');
});

test('workout review preferences are future issuance only, retain exact recipe and reject forged approval',async()=>{
    const initial=workspace();delete initial.activeWorkout;
    const createdReview=await reviewPlanOperation(initial,request(initial,'create_program',{recordConstructionRecipe:true}));
    assert.equal(createdReview.status,'operation_review',JSON.stringify(createdReview));
    const w=(await accept(initial,createdReview)).workspace,p=w.plans[0],before=structuredClone(w);
    const req={operation:'configure_workout_reviews',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,
        expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,workoutReviews:{liveAdjustmentEnabled:true,adaptiveRestEnabled:true}};
    const r=await reviewPlanOperation(w,req);
    assert.equal(r.status,'operation_review',JSON.stringify(r));assert.deepEqual(w,before);
    assert.equal(r.proposal.transition.futureIssuanceOnly,true);
    const forged=structuredClone(r);forged.proposal.plan.weeks[0].sessions[0].exercises[0].sets=99;forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await accept(w,forged)).reason,'WORKOUT_REVIEW_PREFERENCES_CHANGED');
    assert.equal((await reviewPlanOperation({...w,activeWorkout:{}},req)).reason,'WORKOUT_REVIEW_PREFERENCES_REQUIRE_INACTIVE_PLAN');
    assert.equal((await reviewPlanOperation(w,{...req,workoutReviews:{...req.workoutReviews,includeWarmups:true}})).reason,'EXACT_WORKOUT_REVIEW_PREFERENCES_REQUIRED');
    const stale=structuredClone(w);stale.plans[0].constructionRecipe.inputFingerprint='0'.repeat(64);
    assert.equal((await reviewPlanOperation(stale,req)).reason,'WORKOUT_REVIEW_PREFERENCES_RECIPE_REVIEW_REQUIRED');
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    const next=applied.workspace,np=next.plans[0];
    assert.deepEqual(np.weeks,p.weeks);assert.deepEqual(next.history,w.history);assert.equal(np.constructionRecipe.inputFingerprint,p.constructionRecipe.inputFingerprint);
    assert.equal(np.constructionRecipe.executionFingerprint,p.constructionRecipe.executionFingerprint);
    assert.equal(np.preferences.liveAdjustmentEnabled,true);assert.equal(np.preferences.adaptiveRestEnabled,true);
    const saved=await restoreSavedConstruction(np,EXERCISES);assert.equal(saved.status,'saved_construction_ready');
    for(const operation of ['optimize','refresh']){
        const rr=await reviewPlanOperation(next,{operation,expectedWorkspaceRevision:next.revision,sourcePlanId:np.id,
            expectedPlanRevision:np.revision,targetPolicyVersion:np.policyVersion,construction:saved.construction,
            scopeWeekIds:np.weeks.map(w=>w.id),recordConstructionRecipe:true});
        assert.equal(rr.status,'operation_unchanged',JSON.stringify(rr));
    }
    assert.equal((await reviewPlanOperation(next,{...req,expectedWorkspaceRevision:next.revision,expectedPlanRevision:np.revision})).status,'operation_unchanged');
});

test('manual program progression selection keeps dose and timing exact and retains reviewed method',async()=>{
    const initial=workspace();delete initial.activeWorkout;
    const made=await reviewPlanOperation(initial,request(initial,'create_program',{recordConstructionRecipe:true}));
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    const w=(await accept(initial,made)).workspace,p=w.plans[0],week=p.weeks[0],row=week.sessions[0].exercises[0];
    const q={operation:'edit_program_prescription',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,
        prescriptionEdit:{weekId:week.id,dayId:'upper',slotId:row.slotId,sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,method:'dynamic'}};
    const before=structuredClone(w),r=await reviewPlanOperation(w,q);
    assert.equal(r.status,'operation_review',JSON.stringify(r));assert.deepEqual(w,before);
    const e=r.proposal.plan.weeks[0].sessions[0].exercises[0];
    const expected=structuredClone(row.prescription);
    expected.progressionMethod='dynamic';expected.progressionSelection={status:'method_selected',method:'dynamic',source:'manual',reason:'EXPLICIT_METHOD_RETAINED'};expected.loadingMode='external_load';
    assert.deepEqual(e.prescription,expected);
    assert.deepEqual(r.proposal.plan.weeks[0].audit,week.audit);
    assert.deepEqual(r.proposal.plan.weeks[1],p.weeks[1]);
    assert.equal(r.proposal.diff[0].from.method,row.prescription.progressionMethod);assert.equal(r.proposal.diff[0].to.method,'dynamic');
    assert.equal((await reviewPlanOperation(w,{...q,prescriptionEdit:{...q.prescriptionEdit,method:'wave'}})).reason,'PROGRAM_PRESCRIPTION_OUTSIDE_REVIEWED_POLICY');
    const forged=structuredClone(r);forged.proposal.plan.weeks[0].sessions[0].exercises[0].prescription.progressionMethod='e1rm';forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await accept(w,forged)).reason,'PROGRAM_PRESCRIPTION_REVIEW_CHANGED');
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    const np=applied.workspace.plans[0],saved=await restoreSavedConstruction(np,EXERCISES);assert.equal(saved.status,'saved_construction_ready');
    for(const operation of ['optimize','refresh']){
        const rr=await reviewPlanOperation(applied.workspace,{operation,expectedWorkspaceRevision:applied.workspace.revision,sourcePlanId:np.id,
            expectedPlanRevision:np.revision,targetPolicyVersion:np.policyVersion,construction:saved.construction,scopeWeekIds:np.weeks.map(w=>w.id),recordConstructionRecipe:true});
        assert.ok(['operation_unchanged','operation_review'].includes(rr.status),JSON.stringify(rr));
        if(rr.status==='operation_review')assert.deepEqual(rr.proposal.plan.weeks[0].sessions[0].exercises[0],e);
    }
    const repeat=await reviewPlanOperation(applied.workspace,{...q,expectedWorkspaceRevision:applied.workspace.revision,expectedPlanRevision:np.revision,prescriptionEdit:{...q.prescriptionEdit,method:'linear'}});
    assert.equal(repeat.status,'operation_review',JSON.stringify(repeat));
    assert.deepEqual(applied.workspace.history,w.history);
});


test('reviewed program name preserves exact recipe and rejects forged changes',async()=>{
    const initial=workspace();delete initial.activeWorkout;
    const made=await reviewPlanOperation(initial,request(initial,'create_program',{recordConstructionRecipe:true}));
    assert.equal(made.status,'operation_review',JSON.stringify(made));
    const w=(await accept(initial,made)).workspace,p=w.plans[0],before=structuredClone(w);
    const q={operation:'rename_program',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,programName:'New program name'};
    const r=await reviewPlanOperation(w,q);assert.equal(r.status,'operation_review',JSON.stringify(r));assert.deepEqual(w,before);
    const forged=structuredClone(r);forged.proposal.plan.weeks[0].sessions[0].exercises[0].sets=99;forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await accept(w,forged)).reason,'PROGRAM_NAME_REVIEW_CHANGED');
    assert.equal((await reviewPlanOperation({...w,activeWorkout:{}},q)).reason,'PROGRAM_NAME_REVIEW_REQUIRES_INACTIVE_PLAN');
    for(const name of ['', ' padded ', 'x'.repeat(81)])assert.equal((await reviewPlanOperation(w,{...q,programName:name})).reason,'INVALID_PROGRAM_NAME');
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    const next=applied.workspace,np=next.plans[0];assert.equal(np.preferences.name,q.programName);
    assert.deepEqual(np.weeks,p.weeks);assert.deepEqual(next.history,w.history);
    assert.equal(np.constructionRecipe.executionFingerprint,p.constructionRecipe.executionFingerprint);
    assert.equal(np.constructionRecipe.inputFingerprint,p.constructionRecipe.inputFingerprint);
    const saved=await restoreSavedConstruction(np,EXERCISES);assert.equal(saved.status,'saved_construction_ready');
    assert.equal((await reviewPlanOperation(next,{...q,expectedWorkspaceRevision:next.revision,expectedPlanRevision:np.revision})).status,'operation_unchanged');
});


test('interior deload removal recompiles exact retained prescriptions and renumbers only future flexible weeks',async()=>{
    const initial={...workspace(),activeWorkout:null},c=construction(),base=c.input.phases[0];
    c.input.phases.push({...structuredClone(base),id:'recovery',phase:'recovery',weeks:1},{...structuredClone(base),id:'next',weeks:2});
    const built=await reviewPlanOperation(initial,request(initial,'create_cycle',{construction:c,calendar:{},recordConstructionRecipe:true}));
    assert.equal(built.status,'operation_review',JSON.stringify(built));
    const w=(await accept(initial,built)).workspace,p=w.plans[0],before=structuredClone(w);
    const q={operation:'remove_planned_deload',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,deload:{blockId:'recovery',reason:'Remove optional interior recovery'}};
    const r=await reviewPlanOperation(w,q);assert.equal(r.status,'operation_review',JSON.stringify(r));
    const next=r.proposal.plan;assert.deepEqual(next.weeks.slice(0,2),p.weeks.slice(0,2));
    assert.deepEqual(next.weeks.slice(2).map(x=>[x.id,x.absoluteWeek,x.sessions]),p.weeks.slice(3).map((x,i)=>[x.id,i+3,x.sessions]));
    assert.deepEqual(next.calendar.entries.map(e=>e.absoluteWeek),[1,2,3,4]);
    assert.equal((await restoreSavedConstruction(next,EXERCISES)).status,'saved_construction_ready');
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence');assert.deepEqual(w,before);
    const shortened=applied.workspace,recipe=await restoreSavedConstruction(shortened.plans[0],EXERCISES);
    for(const operation of ['optimize','refresh']){
        const review=await reviewPlanOperation(shortened,edit(shortened,{operation,construction:recipe.construction}));
        assert.equal(review.status,'operation_unchanged',JSON.stringify(review));
    }
    const tampered=structuredClone(r);tampered.proposal.plan.weeks[2].sessions[0].exercises[0].sets=1;tampered.approvalFingerprint=await fingerprint(tampered.proposal);
    assert.equal((await accept(w,tampered)).reason,'DELOAD_REMOVAL_REVIEW_CHANGED');
    const recorded=structuredClone(w);recorded.coachingReceipts=[{planId:p.id,weekId:p.weeks.at(-1).id}];assert.equal((await reviewPlanOperation(recorded,q)).reason,'DELOAD_REMOVAL_RECORDED_ACTIVITY');
    const protectedW=structuredClone(w);protectedW.plans[0].weeks.at(-1).protectedSlotIds=['upper:extension'];assert.equal((await reviewPlanOperation(protectedW,q)).reason,'DELOAD_REMOVAL_PROTECTED_WORK');
    const strictBuilt=await reviewPlanOperation(initial,request(initial,'create_cycle',{construction:c,
        calendar:{anchorDate:'2026-12-07',patterns:[{dayId:'upper',offset:0}]},recordConstructionRecipe:true}));
    assert.equal(strictBuilt.status,'operation_review',JSON.stringify(strictBuilt));
    const strict=(await accept(initial,strictBuilt)).workspace,strictBefore=structuredClone(strict);
    const blocked=await reviewPlanOperation(strict,{...q,expectedWorkspaceRevision:strict.revision,expectedPlanRevision:strict.plans[0].revision});
    assert.equal(blocked.reason,'INTERIOR_DELOAD_STRICT_SCHEDULE_REVIEW_REQUIRED');assert.equal(blocked.proposal,null);
    assert.deepEqual(strict,strictBefore);
    console.log('M3E_INTERIOR_DELOAD_SOURCE_CONTRACT',JSON.stringify({optimize:true,refresh:true,protectedRefusal:true,recordedRefusal:true,strictRefusal:true,immutable:true}));
});

// Actual saved recipe provenance must survive only the exact known
// appended definition. A valid hash is never replaced by approximate
// exercise equivalence or a subset-of-used-movements comparison.
test('known append-only floor bridge catalog revision preserves exact earlier saved recipes',async()=>{
    const {floorGluteBridgeDefinition,resolveExactCatalogRevision}=await import('./catalog-revision.mjs');
    const initial=workspace();delete initial.activeWorkout;
    const oldCatalog=EXERCISES.slice(0,-1);assert.deepEqual(EXERCISES.at(-1),floorGluteBridgeDefinition());
    const historicalConstruction=construction();historicalConstruction.input.catalog=oldCatalog;
    const create=await reviewPlanOperation(initial,request(initial,'create_program',{recordConstructionRecipe:true,construction:historicalConstruction}));
    assert.equal(create.status,'operation_review',JSON.stringify(create));
    const applied=await accept(initial,create);assert.equal(applied.status,'operation_applied_for_persistence');
    const w=applied.workspace,p=w.plans[0],before=structuredClone(w),catalogBefore=structuredClone(EXERCISES);
    const exact=await restoreSavedConstruction(p,oldCatalog);
    assert.equal(exact.status,'saved_construction_ready');
    const addition=floorGluteBridgeDefinition(),expanded=EXERCISES;
    const recovered=await restoreSavedConstruction(p,expanded);
    assert.deepEqual(recovered,exact);
    assert.deepEqual(recovered.construction.input.catalog,oldCatalog);
    assert.equal(await fingerprint(recovered.construction.input.catalog),p.constructionRecipe.catalogFingerprint);
    const badAddition={...addition,flags:{...addition.flags,bodyweight:false}};
    const alteredBase=structuredClone(oldCatalog);alteredBase[0].name+=' altered';
    const wrong=[...oldCatalog,{...addition,id:'unreviewed-extension'}];
    for(const catalog of [[...oldCatalog,badAddition],wrong,[...alteredBase,addition],[addition,...oldCatalog],
        [...oldCatalog,addition,addition],[...oldCatalog.slice(1),addition],[...oldCatalog].reverse()]){
        assert.equal((await restoreSavedConstruction(p,catalog)).reason,'SAVED_CONSTRUCTION_STALE');
    }
    for(const operation of ['optimize','refresh']){
        const reviewed=await reviewPlanOperation(w,{operation,expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,
            expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,construction:recovered.construction,
            scopeWeekIds:p.weeks.map(w=>w.id),recordConstructionRecipe:true});
        assert.equal(reviewed.status,'operation_unchanged',JSON.stringify(reviewed));
    }
    const expandedFingerprint=await fingerprint(expanded);
    assert.deepEqual(await resolveExactCatalogRevision(expanded,expandedFingerprint,fingerprint),expanded);
    assert.equal(await resolveExactCatalogRevision(oldCatalog,expandedFingerprint,fingerprint),null);
    assert.deepEqual(w,before);assert.deepEqual(EXERCISES,catalogBefore);
    console.log('M3E_EXACT_CATALOG_REVISION_CANDIDATE',JSON.stringify({actualSavedRecipe:true,exactHistoricalFingerprint:true,
        knownAppendOnly:true,exactExpandedFingerprint:true,alteredAdditionRefused:true,alteredBaseRefused:true,unknownRefused:true,
        reorderedRefused:true,duplicateRefused:true,missingRefused:true,optimize:true,refresh:true,immutableWorkspace:true,originalCatalogUnchanged:true}));
});


test('planned per-day pair removal owns exact empty groups through Optimize and Refresh',async()=>{
    for(const kind of ['ordered_sequence','superset']){
        const initial=workspace();delete initial.activeWorkout;
        const c=construction();
        c.preferences={...preferences,allowSupersets:true};c.input.allowSupersets=true;
        c.input.equipment.push('dumbbell');
        c.input.athleteDoseBounds.push({id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3});
        const phase=c.input.phases[0];
        phase.visits.push({...phase.visits[0],id:'upper:curl',exerciseId:'db_curl'});
        phase.minimumWorkingSets=phase.maximumWorkingSets=6;
        phase.pairs=[{id:'upper:pair',kind,optionIds:['upper:extension','upper:curl'],...(kind==='superset'?{transitionSeconds:15}:{})}];
        const made=await reviewPlanOperation(initial,request(initial,'create_program',{preferences:c.preferences,construction:c,recordConstructionRecipe:true}));
        assert.equal(made.status,'operation_review',JSON.stringify(made));
        const applied=await accept(initial,made);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
        const w=applied.workspace,p=w.plans[0],week=p.weeks[0],before=structuredClone(w);
        assert.equal(week.sessions[0].executionGroups[0].kind,kind);
        const q={operation:'edit_exercise_pair',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,pairEdit:{action:'remove',weekIds:[week.id],dayId:'upper',groupId:'upper:pair'}};
        const {reviewPlannedPairRemovals}=await import('./plan-operations.mjs');
        const scope={planId:p.id,weekId:week.id,dayId:'upper',expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision};
        const portable=await reviewPlannedPairRemovals(w,scope,EXERCISES);
        assert.equal(portable.status,'planned_pair_removals_ready',JSON.stringify(portable));
        assert.equal(portable.mayAutoApply,false);assert.equal(portable.options.length,1);
        assert.equal(portable.options[0].eligible,true);assert.equal(portable.options[0].groupId,'upper:pair');
        assert.equal((await reviewPlannedPairRemovals(w,{...scope,expectedPlanRevision:p.revision+1},EXERCISES)).reason,'STALE_PLAN');
        const reviewed=await reviewPlanOperation(w,q);assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
        assert.deepEqual(JSON.parse(JSON.stringify(portable.options[0].review)),JSON.parse(JSON.stringify(reviewed)));
        const after=reviewed.proposal.plan.weeks[0];
        assert.equal(after.reviewedExerciseOrder,undefined);
        // Pair removal keeps the current row order in its own review. After
        // removal, the ordinary constructor owns order until an order edit.
        // Build an independent unpaired control and compare executable bytes.
        const straight=structuredClone(c);
        straight.input.phases[0].pairs=[];
        const control=await reviewPlanOperation(initial,request(initial,'create_program',{
            preferences:straight.preferences,construction:straight,recordConstructionRecipe:true}));
        assert.equal(control.status,'operation_review',JSON.stringify(control));
        const straightRows=control.proposal.plan.weeks[0].sessions[0].exercises;
        assert.deepEqual(straightRows.map(e=>e.slotId),['upper:curl','upper:extension']);
        assert.deepEqual(after.sessions[0].exercises.map(e=>e.slotId),['upper:extension','upper:curl']);
        assert.deepEqual(after.sessions[0].executionGroups??[],[]);
        assert.deepEqual(after.constructionLimits.swapPolicy.pairs,[]);
        assert.equal(after.reviewedPairEdit,true);
        assert.deepEqual(after.sessions[0].exercises,week.sessions[0].exercises);
        assert.equal(after.audit.workingSets,week.audit.workingSets);
        assert.deepEqual(reviewed.proposal.plan.weeks[1],p.weeks[1]);
        assert.equal((await reviewPlanOperation({...w,activeWorkout:{}},q)).reason,'EXPLICIT_PAIR_EDIT_REQUIRED');
        const changed=await accept(w,reviewed);assert.equal(changed.status,'operation_applied_for_persistence',JSON.stringify(changed));
        const np=changed.workspace.plans[0],saved=await restoreSavedConstruction(np,EXERCISES);
        const remaining=await reviewPlannedPairRemovals(changed.workspace,{...scope,expectedWorkspaceRevision:changed.workspace.revision,expectedPlanRevision:np.revision},EXERCISES);
        assert.equal(remaining.status,'planned_pair_removals_ready');assert.deepEqual(remaining.options,[]);
        assert.equal(saved.status,'saved_construction_ready',JSON.stringify(saved));
        const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
        for(const operation of ['optimize','refresh']){
            let persisted=structuredClone(changed.workspace);
            const controller=createBrowserTrainingController({
                async read(){return structuredClone(persisted);},
                async compareAndSwap(expected,next){
                    if(expected.revision!==persisted.revision||expected.fingerprint!==await fingerprint(persisted))return false;
                    persisted=structuredClone(next);return true;
                }
            });
            const rr=await controller.reviewPlan({operation,expectedWorkspaceRevision:changed.workspace.revision,sourcePlanId:np.id,expectedPlanRevision:np.revision,targetPolicyVersion:np.policyVersion,construction:saved.construction,scopeWeekIds:np.weeks.map(w=>w.id),recordConstructionRecipe:true});
            assert.ok(['operation_unchanged','operation_review'].includes(rr.status),JSON.stringify(rr));
            if(rr.status==='operation_review'){
                const commit=await controller.acceptPlan(rr,{accepted:true,fingerprint:rr.approvalFingerprint},operation+'-unpaired');
                assert.equal(commit.status,'transaction_committed',JSON.stringify(commit));
            }
            const reconstructed=persisted;
            const weeks=reconstructed.plans[0].weeks;
            assert.deepEqual(weeks[0].sessions[0].executionGroups??[],[]);
            assert.deepEqual(weeks[0].sessions[0].exercises,straightRows);
            assert.deepEqual(weeks[0].sessions[0].exercises,[after.sessions[0].exercises[1],after.sessions[0].exercises[0]]);
            assert.deepEqual(weeks[1].sessions,p.weeks[1].sessions);
            assert.deepEqual(weeks[1].sessions[0].executionGroups,p.weeks[1].sessions[0].executionGroups);
            assert.deepEqual(reconstructed.history,w.history);
        }
        const {initializeCalendar,calendarToday}=await import('./training-calendar.mjs');
        const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
        const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
        const scheduled=structuredClone(changed.workspace),plan=scheduled.plans[0];
        plan.calendar=initializeCalendar(plan,{}).calendar;
        const today='2026-12-01',sessionId=calendarToday(plan,today).next.id;
        const started=startScheduledWorkout(scheduled,{expectedWorkspaceRevision:scheduled.revision,
            expectedPlanRevision:plan.revision,planId:plan.id,sessionId,today,
            workoutId:'removed-'+kind,issuedAt:Date.parse(today+'T15:00:00Z'),
            equipment:after.sessions[0].exercises.map(e=>({slotId:e.slotId,gymId:'fixture',
                equipmentInstanceId:'fixture:'+e.exerciseId,attachmentId:'none',calibrationLoad:40,
                inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}))});
        assert.equal(started.status,'training_ready',JSON.stringify({reason:started.reason,detail:started.detail}));
        let training=started.workspace;
        assert.deepEqual(training.activeWorkout.executionGroups??[],[]);
        const rows=training.activeWorkout.rows;
        assert.deepEqual(rows.filter(r=>r.kind==='working').map(r=>r.identity.slotId),
            after.sessions[0].exercises.flatMap(e=>Array(e.sets).fill(e.slotId)));
        const act=(type,extra={})=>{
            const active=training.activeWorkout;
            const result=applyScheduledWorkoutEvent(training,{expectedWorkspaceRevision:training.revision,today,
                event:{id:active.workoutId+':'+(active.revision+1),workoutId:active.workoutId,type,
                    expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason}));
            training=result.workspace;
        };
        for(const row of rows)act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,
            reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:row.issuedTarget.unit}});
        act('finish');
        const finished=training.finishedWorkouts.at(-1),replayed=restoreWorkout(JSON.parse(JSON.stringify(finished)));
        assert.equal(replayed.status,'session_ready');assert.deepEqual(replayed.state,finished);
        assert.deepEqual(finished.executionGroups??[],[]);
        const receipts=workoutReceipts(finished);
        assert.equal(receipts.status,'receipts_ready');assert.equal(receipts.receipts.length,2);
        assert.deepEqual(training.coachingReceipts,receipts.receipts);
        assert.equal(receipts.receipts.flatMap(r=>r.sets).filter(s=>s.status==='performed').length,6);
        assert.deepEqual(training.plans[0].weeks[1].sessions,p.weeks[1].sessions);
        assert.deepEqual(training.history,w.history);
        assert.deepEqual(w,before);
    }
    console.log('M3E_PLANNED_PAIR_REMOVAL_RETENTION',JSON.stringify({sequential:true,superset:true,weekLocal:true,exactDose:true,exactOtherWeek:true,optimize:true,refresh:true,immutable:true,completedSetsPerKind:6,exactReceiptsPerKind:2,coldReplay:true}));
});


test('planned terminal pair removal survives actual completed continuous renewal',async()=>{
    const {continuousPreset}=await import('./continuous-policy.mjs');
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {initializeCalendar,calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {nextWorkoutFocusRow}=await import('./pair-runtime.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    for(const kind of ['ordered_sequence','superset']){
        const initial=workspace();delete initial.activeWorkout;
        const c=construction();c.preferences={...preferences,allowSupersets:true};
        c.input.allowSupersets=true;c.input.equipment.push('dumbbell');
        c.input.athleteDoseBounds.push({id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3});
        const phase=c.input.phases[0];
        phase.visits.push({...phase.visits[0],id:'upper:curl',exerciseId:'db_curl'});
        phase.minimumWorkingSets=phase.maximumWorkingSets=6;
        phase.pairs=[{id:'upper:pair',kind,optionIds:['upper:extension','upper:curl'],...(kind==='superset'?{transitionSeconds:15}:{})}];
        const made=await reviewPlanOperation(initial,request(initial,'create_continuous',{preferences:c.preferences,
            configuration:continuousPreset('auto_coach',{phase:false}).configuration,construction:c,recordConstructionRecipe:true,calendar:{}}));
        assert.equal(made.status,'operation_review',JSON.stringify(made));
        let saved=(await accept(initial,made)).workspace;
        assert.ok(saved);const p=saved.plans[0];
        if(!p.calendar)p.calendar=initializeCalendar(p,{}).calendar;
        const terminal=p.weeks.at(-1),review=await reviewPlanOperation(saved,{operation:'edit_exercise_pair',
            expectedWorkspaceRevision:saved.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,
            targetPolicyVersion:p.policyVersion,catalog:EXERCISES,pairEdit:{action:'remove',weekIds:[terminal.id],dayId:'upper',groupId:'upper:pair'}});
        assert.equal(review.status,'operation_review',JSON.stringify(review));
        saved=(await accept(saved,review)).workspace;
        assert.ok(saved);
        assert.equal(saved.plans[0].weeks[0].sessions[0].executionGroups[0].kind,kind);
        assert.deepEqual(saved.plans[0].weeks[1].sessions[0].executionGroups??[],[]);
        const perform=(today,id,expectedGroup)=>{
            const plan=saved.plans[0],entry=calendarToday(plan,today).next,day=plan.weeks.find(w=>w.id===entry.weekId).sessions.find(s=>s.dayId===entry.dayId);
            const started=startScheduledWorkout(saved,{expectedWorkspaceRevision:saved.revision,expectedPlanRevision:plan.revision,
                planId:plan.id,sessionId:entry.id,today,workoutId:id,issuedAt:Date.parse(today+'T15:00:00Z'),
                equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'fixture',equipmentInstanceId:'fixture:'+e.exerciseId,
                    attachmentId:'none',calibrationLoad:40,inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}))});
            assert.equal(started.status,'training_ready',JSON.stringify({reason:started.reason,detail:started.detail}));
            saved=started.workspace;
            assert.deepEqual((saved.activeWorkout.executionGroups??[]).map(g=>g.kind),expectedGroup?[expectedGroup]:[]);
            const act=(type,extra={})=>{
                const a=saved.activeWorkout,result=applyScheduledWorkoutEvent(saved,{expectedWorkspaceRevision:saved.revision,today,
                    event:{id:a.workoutId+':'+(a.revision+1),workoutId:a.workoutId,type,expectedRevision:a.revision,
                        at:Math.max(a.lastEventAt+1000,a.timer?.deadline??0),...extra}});
                assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}));
                saved=result.workspace;
            };
            for(let row; (row=nextWorkoutFocusRow(saved.activeWorkout));){
                act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,
                    rir:row.issuedTarget.rir,rirSource:'reported',unit:row.issuedTarget.unit}});
            }
            act('finish');
            const finished=saved.finishedWorkouts.at(-1),replay=restoreWorkout(JSON.parse(JSON.stringify(finished)));
            assert.equal(replay.status,'session_ready');assert.deepEqual(replay.state,finished);
            const receipts=workoutReceipts(finished);assert.equal(receipts.status,'receipts_ready');
            assert.equal(receipts.receipts.length,2);
            assert.equal(receipts.receipts.flatMap(r=>r.sets).filter(s=>s.status==='performed').length,6);
            return finished;
        };
        const first=perform('2026-12-01',kind+'-paired',kind);
        const second=perform('2026-12-08',kind+'-removed',null);
        const before=structuredClone(saved),plan=saved.plans[0];
        assert.ok(plan.weeks.every(w=>w.status==='completed'));
        const inputs=await deriveBrowserRenewalInputs(plan,EXERCISES,'h-renewed');
        assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs));
        const store={read:async()=>structuredClone(saved),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved))return false;
            saved=structuredClone(next);return true;}};
        const controller=createBrowserTrainingController(store);
        const renewed=await controller.reviewRenewal({planId:plan.id,expectedWorkspaceRevision:saved.revision,
            expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,asOf:Date.parse('2026-12-09T15:00:00Z'),
            templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints});
        assert.equal(renewed.status,'renewal_review_ready',JSON.stringify(renewed));
        assert.equal(renewed.action,'review_maintain_structure');
        assert.equal(renewed.mayAutoApply,false);assert.deepEqual(saved,before);
        const next=renewed.review.proposal.plan.weeks.at(-1);
        assert.deepEqual(next.sessions[0].executionGroups??[],[]);
        assert.equal(next.audit.workingSets,6);
        assert.deepEqual(renewed.review.proposal.plan.weeks.slice(0,2),plan.weeks);
        const applied=await controller.acceptPlan(renewed.review,{accepted:true,fingerprint:renewed.review.approvalFingerprint},kind+'-renewal');
        assert.equal(applied.status,'transaction_committed',JSON.stringify(applied));
        assert.deepEqual(saved.finishedWorkouts,before.finishedWorkouts);
        assert.deepEqual(saved.coachingReceipts,before.coachingReceipts);
        const third=perform('2026-12-15',kind+'-renewed',null);
        assert.deepEqual(saved.finishedWorkouts.slice(0,2),[first,second]);
        assert.equal(saved.coachingReceipts.length,6);
        assert.equal(third.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,6);
        assert.deepEqual(saved.history,initial.history);
        // Exercise the real encrypted backup owner with completed training
        // and exact renewal evidence, never a synthetic receipt-only export.
        const {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup}=await import('./workspace-backup.mjs');
        const password='fixture-only renewal backup passphrase';
        const completed=structuredClone(saved);
        const encrypted=await createEncryptedWorkspaceBackup(completed,password);
        assert.equal(encrypted.status,'encrypted_backup_ready',JSON.stringify({reason:encrypted.reason,detail:encrypted.detail}));
        const verified=await verifyEncryptedWorkspaceBackup(encrypted.backup,password);
        assert.equal(verified.status,'encrypted_backup_verified');
        assert.equal(verified.summary.finishedWorkouts,3);assert.equal(verified.unmatchedReceipts,0);
        let restored={revision:0,plans:[],history:[],activeWorkout:null},writes=0;
        const restoreStore={read:async()=>structuredClone(restored),compareAndSwapRestore:async(expected,next)=>{
            if(expected.revision!==restored.revision||expected.fingerprint!==await fingerprint(restored))return false;
            restored=structuredClone(next);writes++;return true;}};
        const restoreReview=await reviewWorkspaceRestore(restored,encrypted.backup,password);
        assert.equal(restoreReview.status,'workspace_restore_review');
        const args={backup:encrypted.backup,password,review:restoreReview,approval:{accepted:true,fingerprint:restoreReview.approvalFingerprint},safetyPassword:password};
        assert.equal((await restoreWorkspaceBackup(restoreStore,args)).reason,'CURRENT_SAFETY_BACKUP_REQUIRED');
        assert.equal(writes,0);
        const safety=await createEncryptedWorkspaceBackup(restored,password);
        assert.equal(safety.status,'encrypted_backup_ready');
        const restoredResult=await restoreWorkspaceBackup(restoreStore,{...args,safetyBackup:safety.backup});
        assert.equal(restoredResult.status,'workspace_restored',JSON.stringify(restoredResult));assert.equal(restoredResult.notifyNewPR,false);
        assert.equal(writes,1);
        assert.deepEqual(restored.plans,completed.plans);
        assert.deepEqual(restored.finishedWorkouts,completed.finishedWorkouts);
        assert.deepEqual(restored.coachingReceipts,completed.coachingReceipts);
        assert.deepEqual(restored.history,completed.history);
        assert.equal(restored.operationUndo,undefined);
        assert.deepEqual(saved,completed);
    }
    console.log('M3E_PLANNED_PAIR_RENEWAL_BACKUP',JSON.stringify({encrypted:true,workouts:6,receipts:12,exactPlans:true,exactActuals:true,safetyRequired:true,oneRestorePerKind:true,noNewPR:true,sourceImmutable:true}));
    console.log('M3E_PLANNED_PAIR_REMOVAL_RENEWAL',JSON.stringify({sequential:true,superset:true,actualWorkouts:6,workingSets:36,receipts:12,
        terminalRemoved:true,renewedUnpaired:true,exactPriorWorkouts:true,readOnlyReview:true,coldReplay:true}));
});


test('shared feedback F5 composes ordinary catalog dose and rest in either order with exact reconstruction',async()=>{
    const {programRestEditable}=await import('./plan-operations.mjs');
    const {manualProgramPrescriptionBounds}=await import('./prescription-policy.mjs');
    const initial=workspace();delete initial.activeWorkout;
    for(const compound of [false,true]){
        const c=construction(),phase=c.input.phases[0],visit=phase.visits[0];
        phase.weeks=1;phase.maximumWorkingSets=4;visit.maximumSets=4;
        if(compound){
            c.input.equipment=['dumbbell','bench','inclinebench'];
            c.input.athleteDoseBounds=[{id:'direct.back',min:0,preferred:0,max:4000,weight:1}];
            // Use the actual catalog primary muscle credit instead of guessing a ledger.
            const ex=EXERCISES.find(e=>e.id==='chest_supported_row');
            assert.ok(ex);const primary=Object.entries(ex.muscles).find(([,m])=>m.credit===1)?.[0];
            assert.ok(primary);c.input.athleteDoseBounds=[{id:'direct.'+primary,min:3000,preferred:3000,max:4000,weight:3}];
            c.input.equipment=[...new Set([...c.input.equipment,'machine','cable'])];
            visit.exerciseId=ex.id;visit.id='upper:row';visit.role='hypertrophy_compound';visit.restSeconds=150;
        }else c.input.athleteDoseBounds[0].max=4000;
        const made=await reviewPlanOperation(initial,request(initial,'create_program',{construction:c,recordConstructionRecipe:true}));
        assert.equal(made.status,'operation_review',JSON.stringify(made).slice(0,4000));
        const origin=(await accept(initial,made)).workspace;
        for(const order of [['dose','rest'],['rest','dose']]){
            let w=structuredClone(origin);
            const original=structuredClone(w),rest=compound?165:120;
            for(const action of order){
                const p=w.plans[0],week=p.weeks[0],session=week.sessions[0],row=session.exercises[0];
                const scope={weekId:week.id,dayId:session.dayId,slotId:row.slotId};
                const base={expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES};
                if(action==='rest')assert.equal(programRestEditable(week,session,row,EXERCISES,p),true);
                else assert.ok(manualProgramPrescriptionBounds(week,session,row,EXERCISES)?.sets.includes(20));
                const q=action==='rest'?{...base,operation:'edit_program_rest',restEdit:{...scope,restSeconds:rest}}:
                    {...base,operation:'edit_program_prescription',prescriptionEdit:{...scope,sets:4,reps:row.prescription.reps,rir:row.prescription.rir}};
                const before=structuredClone(w),r=await reviewPlanOperation(w,q);
                assert.equal(r.status,'operation_review',JSON.stringify({compound,order,action,reason:r.reason,detail:r.detail,retention:r.retentionAttempt}).slice(0,4000));
                assert.deepEqual(w,before);
                const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,2000));w=applied.workspace;
            }
            const p=w.plans[0],week=p.weeks[0],row=week.sessions[0].exercises[0];
            assert.equal(row.sets,4);assert.equal(row.prescription.restSeconds,rest);
            assert.equal(row.prescription.progressionMethod,original.plans[0].weeks[0].sessions[0].exercises[0].prescription.progressionMethod);
            assert.equal(week.audit.status,'pass');assert.deepEqual(w.history,original.history);
            const saved=await restoreSavedConstruction(p,EXERCISES);assert.equal(saved.status,'saved_construction_ready');
            for(const operation of ['optimize','refresh']){
                const r=await reviewPlanOperation(w,{operation,expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,
                    targetPolicyVersion:p.policyVersion,construction:saved.construction,scopeWeekIds:[week.id],recordConstructionRecipe:true});
                assert.ok(['operation_unchanged','operation_review'].includes(r.status),JSON.stringify({operation,reason:r.reason,detail:r.detail,retention:r.retentionAttempt}).slice(0,4000));
                if(r.status==='operation_review')assert.deepEqual(r.proposal.plan.weeks[0].sessions[0].exercises[0],row);
            }
            // Exact reset relinquishes only prescription ownership. The
            // independently reviewed rest survives either composition order.
            const resetRequest={operation:'reset_program_prescription',sourcePlanId:p.id,expectedWorkspaceRevision:w.revision,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,
                prescriptionReset:{weekId:week.id,dayId:week.sessions[0].dayId,slotId:row.slotId}};
            const beforeReset=structuredClone(w),reset=await reviewPlanOperation(w,resetRequest);
            assert.equal(reset.status,'operation_review',JSON.stringify({compound,order,reset}).slice(0,4000));
            assert.deepEqual(w,beforeReset);
            const restored=reset.proposal.plan.weeks[0].sessions[0].exercises[0],originalRow=original.plans[0].weeks[0].sessions[0].exercises[0];
            assert.equal(restored.sets,originalRow.sets);assert.deepEqual(restored.prescription.reps,originalRow.prescription.reps);
            assert.equal(restored.prescription.rir,originalRow.prescription.rir);assert.equal(restored.prescription.restSeconds,rest);
            assert.equal(restored.reviewedPrescription,undefined);assert.ok(!restored.userOwned);
            assert.ok(!reset.proposal.plan.weeks[0].protectedSlotIds.includes(row.slotId));
            const forged=structuredClone(reset);forged.proposal.plan.weeks[0].sessions[0].exercises[0].prescription.rir=0;
            forged.approvalFingerprint=await fingerprint(forged.proposal);
            assert.equal((await accept(w,forged)).reason,'PROGRAM_RESET_REVIEW_CHANGED');
            let persisted=structuredClone(w),writes=0;
            const db={read:async()=>structuredClone(persisted),compareAndSwap:async(expected,next)=>{
                if(expected.revision!==persisted.revision||expected.fingerprint!==await fingerprint(persisted))return false;
                persisted=structuredClone(next);writes++;return true;
            }};
            assert.equal((await commitPlanReview(db,reset,{accepted:true,fingerprint:reset.approvalFingerprint},'reset-ordinary')).status,'transaction_committed');
            assert.equal(writes,1);assert.deepEqual(persisted.history,w.history);
            persisted=JSON.parse(JSON.stringify(persisted));
            assert.equal((await undoPlanCommit(db,{operationId:'reset-ordinary',undoId:'undo-reset-ordinary',expectedWorkspaceRevision:persisted.revision,accepted:true})).status,'transaction_undone');
            assert.deepEqual(persisted.plans,w.plans.map(x=>({...x,revision:x.revision+2})));
            assert.deepEqual(persisted.history,w.history);assert.equal(writes,2);
            // The editor can relinquish dose ownership and independently
            // change rest in a single reviewed transaction, with one Undo.
            const secondRest=rest+15;
            const batch={operation:'edit_program_batch',sourcePlanId:p.id,expectedWorkspaceRevision:w.revision,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,batchEdits:[
                    {operation:'reset_program_prescription',prescriptionReset:resetRequest.prescriptionReset},
                    {operation:'edit_program_rest',restEdit:{...resetRequest.prescriptionReset,restSeconds:secondRest}}]};
            persisted=structuredClone(w);writes=0;
            const invalid=structuredClone(batch);invalid.batchEdits[1].restEdit.restSeconds=999;
            const rejected=await reviewPlanOperation(persisted,invalid);
            assert.equal(rejected.reason,'PROGRAM_BATCH_STEP_UNRESOLVED');assert.equal(rejected.detail.index,1);
            assert.equal(writes,0);assert.deepEqual(persisted,w);
            const reviewed=await reviewPlanOperation(persisted,batch);
            assert.equal(reviewed.status,'operation_review',JSON.stringify({reason:reviewed.reason,detail:reviewed.detail}));
            assert.equal(reviewed.proposal.diff.length,2);assert.equal(reviewed.proposal.transition.atomic,true);
            assert.deepEqual(persisted,w);
            assert.equal((await commitPlanReview(db,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint},'reset-and-rest')).status,'transaction_committed');
            assert.equal(writes,1);
            const finalRow=persisted.plans[0].weeks[0].sessions[0].exercises[0];
            assert.equal(finalRow.sets,originalRow.sets);assert.equal(finalRow.prescription.rir,originalRow.prescription.rir);
            assert.equal(finalRow.prescription.restSeconds,secondRest);assert.ok(!finalRow.userOwned);
            assert.equal(persisted.plans[0].revision,p.revision+1);
            persisted=JSON.parse(JSON.stringify(persisted));
            assert.equal((await undoPlanCommit(db,{operationId:'reset-and-rest',undoId:'undo-reset-and-rest',
                expectedWorkspaceRevision:persisted.revision,accepted:true})).status,'transaction_undone');
            assert.equal(writes,2);assert.deepEqual(persisted.plans,w.plans.map(x=>({...x,revision:x.revision+2})));
            assert.deepEqual(persisted.history,w.history);
            console.log('M3E_ATOMIC_RESET_AND_REST',JSON.stringify({compound,order,oneCommit:true,oneUndo:true,invalidFinalZeroWrites:true,canonicalDose:true,rest:secondRest}));
            console.log('M3E_ORDINARY_PRESCRIPTION_RESET',JSON.stringify({compound,order,exactCanonicalDose:true,restPreserved:true,ownershipReleased:true,forgedRefused:true,coldUndo:true}));
            console.log('M3E_COMPOSED_CATALOG_REST_DOSE',JSON.stringify({compound,order,sets:4,rest,actualReview:true,immutable:true,optimize:true,refresh:true}));
        }
    }
});

test('exact authored finite block adds, moves and removes an isolation with unchanged limits and one durable Undo per review',async()=>{
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {calendarToday,initializeCalendar}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {nextWorkoutFocusRow}=await import('./pair-runtime.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const initial=workspace();delete initial.activeWorkout;
    const c=construction(),phase=c.input.phases[0];
    c.input.equipment.push('dumbbell');
    c.input.athleteDoseBounds.push({id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3},
        {id:'direct.side_delts',min:0,preferred:0,max:2000,weight:1});
    phase.days.push({...phase.days[0],id:'second'});
    phase.visits.push({...phase.visits[0],id:'second:curl',dayId:'second',exerciseId:'db_curl'});
    phase.minimumWorkingSets=6;phase.maximumWorkingSets=8;
    const created=await reviewPlanOperation(initial,request(initial,'create_program',{construction:c,recordConstructionRecipe:true,calendar:{mode:'flexible'}}));
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
    let w=(await accept(initial,created)).workspace;const original=structuredClone(w);
    const exercise=EXERCISES.find(e=>e.id==='cable_lateral_raise');
    assert.ok(exercise);
    let writes=0;const db={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);writes++;return true;
    }};
    for(const [i,edit] of [
        {action:'add',blockId:'h',slotId:'extra:lateral',dayId:'upper',exerciseId:exercise.id,sets:2},
        {action:'move',blockId:'h',slotId:'extra:lateral',dayId:'second'},
        {action:'remove',blockId:'h',slotId:'extra:lateral'}].entries()){
        const before=structuredClone(w),p=w.plans[0],q={operation:'edit_program_topology',sourcePlanId:p.id,
            expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
            catalog:EXERCISES,topologyEdit:edit};
        if(i===0){
            const excessive=await reviewPlanOperation(w,{...q,topologyEdit:{...edit,sets:8}});
            assert.equal(excessive.reason,'TOPOLOGY_DOSE_TIME_OR_CONSTRAINT_REVIEW_REQUIRED');
            const locked=structuredClone(w);locked.plans[0].weeks[0].status='completed';
            assert.notEqual((await reviewPlanOperation(locked,q)).status,'operation_review');
            assert.deepEqual(w,before);
        }
        const review=await reviewPlanOperation(w,q);
        assert.equal(review.status,'operation_review',JSON.stringify({edit,review}).slice(0,4000));
        assert.deepEqual(w,before);assert.equal(review.proposal.diff.length,2);
        assert.ok(review.proposal.plan.weeks.every(week=>week.audit.status==='pass'&&week.audit.workingSets===(i===2?6:8)));
        for(const week of review.proposal.plan.weeks){
            const located=week.sessions.find(d=>d.exercises.some(e=>e.slotId===edit.slotId));
            assert.equal(located?.dayId,i===2?undefined:edit.dayId);
        }
        const forged=structuredClone(review);forged.proposal.plan.weeks[0].sessions[0].exercises[0].prescription.rir=0;
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await accept(w,forged)).reason,'PROGRAM_TOPOLOGY_REVIEW_CHANGED');
        // Prove that the designer can reach the same review through the
        // selected-plan session, not a direct controller shortcut.
        let serial=0;
        const open=()=>createTrainingScreenSession(createBrowserTrainingController(db),{today:()=> '2026-12-08',
            clock:()=>({wallMs:Date.parse('2026-12-08T15:00Z'),elapsedMs:0,timebaseId:'topology-screen'}),
            newId:()=> 'topology-screen-'+i+'-'+(++serial)});
        const session=open();const view=await session.read();assert.equal(view.status,'training_screen_ready',JSON.stringify(view).slice(0,1000));
        assert.equal((await session.reviewPlanSettings({workspaceRevision:w.revision+1,kind:'edit_program_topology',topologyEdit:edit})).reason,'PLAN_SETTINGS_STALE');
        const mounted=await session.reviewPlanSettings({workspaceRevision:w.revision,kind:'edit_program_topology',topologyEdit:edit});
        assert.equal(mounted.status,'operation_review',JSON.stringify(mounted).slice(0,3000));assert.deepEqual(mounted.proposal,review.proposal);
        session.invalidatePlanSettingsReview();
        assert.equal((await session.acceptPlanSettings({accepted:true,fingerprint:mounted.approvalFingerprint})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
        assert.deepEqual(w,before);
        const approved=await session.reviewPlanSettings({workspaceRevision:w.revision,kind:'edit_program_topology',topologyEdit:edit});
        const accepted=await session.acceptPlanSettings({accepted:true,fingerprint:approved.approvalFingerprint});
        assert.equal(accepted.status,'transaction_committed',JSON.stringify(accepted).slice(0,2000));
        const committed=structuredClone(w),saved=await restoreSavedConstruction(w.plans[0],EXERCISES);
        assert.equal(saved.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const rebuilt=await reviewPlanOperation(w,{operation,sourcePlanId:p.id,expectedWorkspaceRevision:w.revision,
                expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:p.policyVersion,construction:saved.construction,
                scopeWeekIds:p.weeks.map(x=>x.id),recordConstructionRecipe:true});
            assert.equal(rebuilt.status,'operation_unchanged',JSON.stringify(rebuilt).slice(0,3000));
        }
        // Complete every session of both edited weeks in a detached
        // execution workspace. Verify actual issued order, performed sets
        // and cold receipt replay rather than trusting the proposal alone.
        let training=structuredClone(committed);
        if(!training.plans[0].calendar)training.plans[0].calendar=initializeCalendar(training.plans[0],{mode:'flexible'}).calendar;
        let actualSets=0,actualWorkouts=0;
        const expectedRows=[];
        for(const today of ['2026-12-08','2026-12-09','2026-12-15','2026-12-16']){
            const plan=training.plans[0],entry=calendarToday(plan,today).next;
            assert.ok(entry);
            const day=plan.weeks.find(v=>v.id===entry.weekId).sessions.find(v=>v.dayId===entry.dayId);
            const expected=day.exercises.flatMap(e=>Array(e.sets).fill(e.slotId));
            const started=startScheduledWorkout(training,{expectedWorkspaceRevision:training.revision,expectedPlanRevision:plan.revision,
                planId:plan.id,sessionId:entry.id,today,workoutId:'topology-actual-'+i+'-'+actualWorkouts,issuedAt:Date.parse(today+'T15:00:00Z'),
                equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'fixture',equipmentInstanceId:'fixture:'+e.exerciseId,
                    attachmentId:'none',calibrationLoad:40,inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}))});
            assert.equal(started.status,'training_ready',JSON.stringify({reason:started.reason,detail:started.detail}));
            training=started.workspace;
            assert.deepEqual(training.activeWorkout.rows.filter(r=>r.kind==='working').map(r=>r.identity.slotId),expected);
            const act=(type,extra={})=>{
                const a=training.activeWorkout,result=applyScheduledWorkoutEvent(training,{expectedWorkspaceRevision:training.revision,today,
                    event:{id:a.workoutId+':'+(a.revision+1),workoutId:a.workoutId,type,expectedRevision:a.revision,
                        at:Math.max(a.lastEventAt+1000,a.timer?.deadline??0),...extra}});
                assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}));
                training=result.workspace;
            };
            for(let row;(row=nextWorkoutFocusRow(training.activeWorkout));)
                act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,
                    rir:row.issuedTarget.rir,rirSource:'reported',unit:row.issuedTarget.unit}});
            act('finish');
            const finished=training.finishedWorkouts.at(-1),replay=restoreWorkout(JSON.parse(JSON.stringify(finished)));
            assert.equal(replay.status,'session_ready');assert.deepEqual(replay.state,finished);
            const receipts=workoutReceipts(finished);assert.equal(receipts.status,'receipts_ready');
            const performed=receipts.receipts.flatMap(r=>r.sets).filter(s=>s.status==='performed');
            assert.equal(performed.length,expected.length);
            expectedRows.push(...expected);actualSets+=performed.length;actualWorkouts++;
        }
        assert.equal(actualWorkouts,4);assert.equal(actualSets,i===2?12:16);
        assert.equal(expectedRows.filter(id=>id===edit.slotId).length,i===2?0:4);
        assert.ok(training.plans[0].weeks.every(v=>v.status==='completed'));
        assert.deepEqual(training.history,original.history);assert.deepEqual(w,committed);
        console.log('M3E_AUTHORED_TOPOLOGY_ACTUAL',JSON.stringify({action:edit.action,actualWorkouts,actualSets,
            exactIssuedOrder:true,exactReceiptCount:true,coldReplay:true,sourceUnchanged:true}));
        w=JSON.parse(JSON.stringify(w));
        const cold=open();await cold.read();const undo=await cold.readPlanUndo({workspaceRevision:w.revision});
        assert.equal(undo.status,'plan_undo_available');
        assert.equal((await cold.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        console.log('M3E_SCREEN_TOPOLOGY_ACCEPTANCE',JSON.stringify({action:edit.action,exactReview:true,staleRefused:true,cancelledRefused:true,oneCommit:true,coldUndo:true}));
        assert.deepEqual(w.plans,before.plans.map(x=>({...x,revision:x.revision+2})));
        assert.deepEqual(w.history,original.history);
        w=committed;
    }
    assert.equal(writes,6);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),original.plans[0].weeks.map(x=>x.sessions));
    assert.deepEqual(w.plans[0].weeks.map(x=>x.audit),original.plans[0].weeks.map(x=>x.audit));
    console.log('M3E_EXACT_AUTHORED_TOPOLOGY',JSON.stringify({add:true,move:true,remove:true,weeks:2,
        unchangedDoseTimeConstraints:true,overLimitRefused:true,completedRefused:true,forgedRefused:true,optimizeRefresh:true,coldUndo:true}));
});


test('ordinary high-volume automatic same-dose edit replays the canonical recipe without constructive reallocation',async()=>{
    // Match the failing 120-minute advanced Custom fixture, including
    // the focused muscles, five day intents, full equipment and exclusions.
    // Keep the long mixed lifecycle test; this small independent case
    // gives a prompt exact failure at the relevant engine boundary.
    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
    const choices={name:'Automatic personal copy fixture',operation:'create_program',split:'custom',count:5,
        customDayIntents:['upper','lower','push','pull','legs'],minutes:120,experience:'advanced',volumeApproach:'high_volume',
        barbellCap:2,automaticPairing:'none',strengthStyle:'top_backoff',allowBodyweight:false,allowTricepsOnLower:true,
        allowSupersets:false,includeWarmups:false,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{chest:'high',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'},
        anchors:[],excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],scheduleMode:'flexible'};
    const n=normalizeBuilderChoices(choices);assert.equal(n.status,'builder_ready',JSON.stringify(n));
    const empty={revision:0,plans:[]},created=await reviewPlanOperation(empty,{operation:'create_program',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'automatic-baseline',preferences:n.preferences,calendar:n.calendar,
        recordConstructionRecipe:true,construction:{kind:'automatic',preferences:n.preferences,input:{...n.input,catalog:EXERCISES}}});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,1500));
    const origin=(await accept(empty,created)).workspace,plan=origin.plans[0];
    const saved=await restoreSavedConstruction(plan,EXERCISES);assert.equal(saved.status,'saved_construction_ready');
    // Days now fill into the session range, so the Upper isolation is
    // chosen from the plan; the reviewed edit below changes only its RIR.
    const week=plan.weeks[1],day=week.sessions.find(d=>d.dayId==='d1'),firstD1=plan.weeks[0].sessions.find(d=>d.dayId==='d1');
    const row=day.exercises.find(e=>e.prescription.role==='hypertrophy_isolation'&&e.sets>=2&&firstD1.exercises.some(x=>x.slotId===e.slotId));
    const easier=row?row.prescription.rir+1:null;
    assert.ok(row,'an isolation on Upper in both weeks');
    const q={operation:'edit_program_prescription',sourcePlanId:plan.id,expectedWorkspaceRevision:origin.revision,
        expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,catalog:saved.construction.input.catalog,
        prescriptionEdit:{weekId:week.id,dayId:day.dayId,slotId:row.slotId,sets:row.sets,reps:row.prescription.reps,rir:easier}};
    const r=await reviewPlanOperation(origin,q);
    assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,5000));
    const next=(await accept(origin,r)).workspace,p=next.plans[0];
    assert.deepEqual(p.weeks.map(w=>w.constructionLimits),plan.weeks.map(w=>w.constructionLimits));
    assert.deepEqual(p.weeks.map(w=>w.rows),plan.weeks.map(w=>w.rows));
    assert.deepEqual(p.weeks.map(w=>w.audit.workingSets),plan.weeks.map(w=>w.audit.workingSets));
    const changed=p.weeks[1].sessions.find(d=>d.dayId===day.dayId).exercises.find(e=>e.slotId===row.slotId);
    assert.equal(changed.prescription.rir,easier);assert.equal(changed.userOwned,true);
    for(const operation of ['optimize','refresh']){
        const proof=await reviewPlanOperation(next,{operation,sourcePlanId:p.id,expectedWorkspaceRevision:next.revision,
            expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,construction:saved.construction,
            recordConstructionRecipe:true,scopeWeekIds:p.weeks.map(w=>w.id)});
        assert.equal(proof.status,'operation_unchanged',JSON.stringify({reason:proof.reason,detail:proof.detail}).slice(0,2000));
        assert.equal(proof.evidence?.kind,'exact_automatic_effort_replay');
        assert.deepEqual(proof.evidence.edited,[{weekId:week.id,slotId:row.slotId}]);
        assert.equal(proof.evidence.exactConstraints,true);
    }
    // The same original 4-week profile must compose two different
    // reviewed effort edits through the real screen-session transaction.
    const first=plan.weeks[0],firstDay=first.sessions.find(d=>d.dayId===day.dayId),
        firstRow=firstDay.exercises.find(e=>e.slotId===row.slotId);
    assert.ok(firstRow);
    const batchEdits=[{operation:'edit_program_prescription',prescriptionEdit:q.prescriptionEdit},
        {operation:'edit_program_prescription',prescriptionEdit:{weekId:first.id,dayId:firstDay.dayId,slotId:firstRow.slotId,
            sets:firstRow.sets,reps:firstRow.prescription.reps,rir:firstRow.prescription.rir===2?3:2}}];
    let state=structuredClone(origin),writes=0,serial=0;
    const store={read:async()=>structuredClone(state),compareAndSwap:async(expected,value)=>{
        if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state))return false;
        state=structuredClone(value);writes++;return true;
    }};
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-08',
        clock:()=>({wallMs:Date.parse('2026-12-08T15:00Z'),elapsedMs:0,timebaseId:'exact-automatic-effort'}),
        newId:()=> 'exact-automatic-effort-'+(++serial)});
    const session=open();assert.equal((await session.read()).status,'training_screen_ready');
    const preflight=await session.readProgramPrescriptionFit({workspaceRevision:state.revision,prescriptionEdits:batchEdits.map(e=>e.prescriptionEdit)});
    assert.equal(preflight.status,'program_prescription_fit_ready');assert.deepEqual(preflight.results.map(r=>r.status),['fits','fits']);
    const invalid=structuredClone(batchEdits);invalid[1].prescriptionEdit.sets=999;
    const bad=await session.reviewPlanSettings({workspaceRevision:state.revision,kind:'edit_program_batch',batchEdits:invalid});
    assert.equal(bad.reason,'PROGRAM_BATCH_STEP_UNRESOLVED');assert.equal(bad.detail.index,1);
    assert.equal(writes,0);assert.deepEqual(state,origin);
    const batch=await session.reviewPlanSettings({workspaceRevision:state.revision,kind:'edit_program_batch',batchEdits});
    assert.equal(batch.status,'operation_review',JSON.stringify({reason:batch.reason,detail:batch.detail}).slice(0,3000));
    const forged=structuredClone(batch);forged.proposal.plan.weeks[1].sessions.find(d=>d.dayId===day.dayId).exercises.find(e=>e.slotId===row.slotId).prescription.rir=0;
    forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.notEqual((await commitPlanReview(store,forged,{accepted:true,fingerprint:forged.approvalFingerprint},'forged-automatic')).status,'transaction_committed');
    assert.equal(writes,0);
    assert.equal((await session.acceptPlanSettings({accepted:true,fingerprint:batch.approvalFingerprint})).status,'transaction_committed');
    assert.equal(writes,1);assert.equal(state.revision,origin.revision+1);
    assert.deepEqual(state.plans[0].weeks.map(w=>w.audit.workingSets),plan.weeks.map(w=>w.audit.workingSets));
    for(const operation of ['optimize','refresh']){
        const check=await session.reviewReconstruction({workspaceRevision:state.revision,operation});
        assert.equal(check.status,'operation_unchanged',JSON.stringify(check).slice(0,2000));
        assert.equal(check.evidence?.edited?.length,2);
    }
    const beforeReset=structuredClone(state);
    const reset=await session.reviewPlanSettings({workspaceRevision:state.revision,kind:'reset_program_prescription',
        prescriptionReset:{weekId:week.id,dayId:day.dayId,slotId:row.slotId}});
    assert.equal(reset.status,'operation_review',JSON.stringify({reason:reset.reason,detail:reset.detail}).slice(0,3000));
    assert.equal((await session.acceptPlanSettings({accepted:true,fingerprint:reset.approvalFingerprint})).status,'transaction_committed');
    assert.equal(writes,2);
    assert.deepEqual(state.plans[0].weeks[1],plan.weeks[1]);
    assert.deepEqual(state.plans[0].weeks[0],beforeReset.plans[0].weeks[0]);
    state=JSON.parse(JSON.stringify(state));const cold=open();await cold.read();
    const undo=await cold.readPlanUndo({workspaceRevision:state.revision});
    assert.equal(undo.status,'plan_undo_available');
    assert.equal((await cold.undoPlanSettings({workspaceRevision:state.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
    assert.equal(writes,3);assert.deepEqual(state.plans,beforeReset.plans.map(p=>({...p,revision:p.revision+2})));
    console.log('M3E_FOCUSED_AUTOMATIC_SCREEN_BATCH_RESET',JSON.stringify({twoEdits:true,preflight:true,forgedRefused:true,
        invalidFinalZeroWrites:true,oneBatchCommit:true,oneResetCommit:true,coldResetUndo:true,exactDose:true}));
    // A modified request cannot use the exact saved proof.
    const altered=structuredClone(saved.construction);altered.input.days[0].maximumSeconds-=60;
    const different=await reviewPlanOperation(next,{operation:'optimize',sourcePlanId:p.id,expectedWorkspaceRevision:next.revision,
        expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,construction:altered,recordConstructionRecipe:true,
        scopeWeekIds:p.weeks.map(w=>w.id)});
    assert.notEqual(different.evidence?.kind,'exact_automatic_effort_replay');
    console.log('M3E_EXACT_AUTOMATIC_EFFORT_REPLAY',JSON.stringify({weeklySets:p.weeks.map(w=>w.audit.workingSets),
        originalRir:1,reviewedRir:2,exactConstraints:true,optimizeRefresh:true,changedRecipeNotCertified:true}));
});


test('ordinary automatic finite block adds moves and removes an audited isolation with exact recipe replay and actual receipts',async()=>{
    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
    const {compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {nextWorkoutFocusRow}=await import('./pair-runtime.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    // Separate topology fixture. The original 590-set advanced high-volume
    // regression above is retained exactly. Two-week flat automatic
    // programming makes the same authored topology meaningful each week.
    const choices={name:'Ordinary automatic topology',operation:'create_program',split:'upper_lower',count:4,
        minutes:120,experience:'advanced',volumeApproach:'balanced',weeklyVolumeRamp:'flat',maximumAccessorySets:3,
        barbellCap:2,automaticPairing:'none',strengthStyle:'top_backoff',allowBodyweight:false,allowTricepsOnLower:true,
        allowSupersets:false,includeWarmups:false,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},anchors:[],excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
        phases:[{phase:'hypertrophy_accumulation',weeks:2}],scheduleMode:'flexible'};
    const normalized=normalizeBuilderChoices(choices);assert.equal(normalized.status,'builder_ready',JSON.stringify(normalized));
    const initial={revision:0,plans:[]},construction={kind:'automatic',preferences:normalized.preferences,input:{...normalized.input,catalog:EXERCISES}};
    const created=await reviewPlanOperation(initial,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'automatic-topology',preferences:normalized.preferences,construction,calendar:normalized.calendar,recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,2000));
    let state=(await accept(initial,created)).workspace,writes=0,serial=0;
    const origin=structuredClone(state),p=origin.plans[0],blockId=p.weeks[0].blockId;
    const saved=await restoreSavedConstruction(p,EXERCISES);assert.equal(saved.status,'saved_construction_ready');
    const compiled=compileAutomaticIntent(saved.construction.input);assert.equal(compiled.status,'automatic_intent_compiled');
    const visits=compiled.contract.phases[0].visits,defs=new Map(EXERCISES.map(e=>[e.id,e]));
    const available=(visit,plan)=>plan.weeks.every(w=>{
        const d=w.sessions.find(d=>d.dayId===visit.dayId),limit=w.constructionLimits.days.find(d=>d.dayId===visit.dayId),
            audit=w.audit.days.find(d=>d.dayId===visit.dayId);
        return d&&limit&&audit&&d.exercises.length<limit.maxVisits&&audit.seconds+220<=limit.maximumSeconds&&
            !d.exercises.some(e=>e.exerciseId===visit.exerciseId||defs.get(e.exerciseId).movementFamily===defs.get(visit.exerciseId).movementFamily);
    });
    const ask=(w,topologyEdit)=>reviewPlanOperation(w,{operation:'edit_program_topology',sourcePlanId:p.id,
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:p.policyVersion,
        catalog:EXERCISES,topologyEdit});
    let selected=null;const refusals=[];
    for(const v of visits.filter(v=>v.role==='hypertrophy_isolation'&&!defs.get(v.exerciseId).flags.bodyweight&&
        !defs.get(v.exerciseId).flags.barbell&&v.maximumSets>=2&&available(v,p))){
        const others=visits.filter(t=>t.exerciseId===v.exerciseId&&t.dayId!==v.dayId&&available(t,p));
        if(!others.length)continue;
        const add={action:'add',blockId,slotId:'reviewed:extra-isolation',dayId:v.dayId,exerciseId:v.exerciseId,sets:2};
        const added=await ask(origin,add);
        if(added.status!=='operation_review'){refusals.push({add,reason:added.reason});continue;}
        const detached=(await accept(origin,added)).workspace;
        for(const other of others){
            const move={action:'move',blockId,slotId:add.slotId,dayId:other.dayId},moved=await ask(detached,move);
            if(moved.status==='operation_review'){selected={add,move};break;}
            refusals.push({move,reason:moved.reason});
        }
        if(selected)break;
    }
    assert.ok(selected,JSON.stringify({reason:'NO_FEASIBLE_EXACT_AUTOMATIC_TOPOLOGY',refusals:refusals.slice(0,30),
        dayCounts:p.weeks.map(w=>w.sessions.map(d=>[d.dayId,d.exercises.length])),sets:p.weeks.map(w=>w.audit.workingSets)}));
    const store={read:async()=>structuredClone(state),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state))return false;
        state=structuredClone(next);writes++;return true;
    }};
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-08',
        clock:()=>({wallMs:Date.parse('2026-12-08T15:00Z'),elapsedMs:0,timebaseId:'automatic-topology'}),
        newId:()=> 'automatic-topology-'+(++serial)});
    const discovery=open();await discovery.read();
    const beforeDiscovery=structuredClone(state),options=await discovery.readProgramTopologyOptions({workspaceRevision:state.revision,blockId});
    assert.equal(options.status,'program_topology_options_ready',JSON.stringify({reason:options.reason,scopeReason:options.scopeReason}));
    const offered=options.days.find(d=>d.dayId===selected.add.dayId)?.addCandidates.find(e=>e.exerciseId===selected.add.exerciseId);
    assert.ok(offered?.allowedSets.includes(selected.add.sets),JSON.stringify({selected:selected.add,offered,scopeReason:options.scopeReason}));
    assert.equal(writes,0);assert.deepEqual(state,beforeDiscovery);
    console.log('M3E_AUTOMATIC_TOPOLOGY_OPTIONS',JSON.stringify({offeredExercise:offered.exerciseId,allowedSets:offered.allowedSets,readOnly:true}));
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5};
    const edits=[selected.add,selected.move,{action:'remove',blockId,slotId:selected.add.slotId}];
    let totalWorkouts=0,totalSets=0;
    for(const [i,edit] of edits.entries()){
        const before=structuredClone(state),screen=open();assert.equal((await screen.read()).status,'training_screen_ready');
        if(i>0){
            const currentDay=state.plans[0].weeks[0].sessions.find(d=>d.exercises.some(e=>e.slotId===edit.slotId)).dayId;
            const start=performance.now(),priorWrites=writes;
            const options=await screen.readProgramTopologyOptions({workspaceRevision:state.revision,blockId,dayId:currentDay});
            assert.equal(options.status,'program_topology_options_ready',JSON.stringify(options).slice(0,2000));
            const discoveryOnlyMs=Math.round(performance.now()-start);
            const row=options.days[0].slots.find(r=>r.slotId===edit.slotId);
            assert.ok(row);
            const offered=edit.action==='move'?row.destinations.find(d=>d.dayId===edit.dayId):row.remove;
            assert.equal(offered.eligible,true);
            assert.deepEqual(offered.topologyEdit,edit);
            // Compare the private cached prefix against independent fresh
            // reconstruction for every destination and the remove option.
            for(const candidate of [row.remove,...row.destinations]){
                const q=candidate===row.remove?{action:'remove',blockId,slotId:edit.slotId}:
                    {action:'move',blockId,slotId:edit.slotId,dayId:candidate.dayId};
                const exact=await ask(state,q);
                assert.equal(candidate.eligible,exact.status==='operation_review',JSON.stringify({q,candidate,reason:exact.reason}));
                if(!candidate.eligible)assert.equal(candidate.reason,exact.reason);
            }
            assert.equal(writes,priorWrites);assert.deepEqual(state,before);
            console.log('M3E_AUTOMATIC_TOPOLOGY_PREFIX_DISCOVERY',JSON.stringify({prefixEdits:i,action:edit.action,
                exactFreshReview:true,allDestinations:true,readOnly:true,discoveryOnlyMs,elapsedMs:Math.round(performance.now()-start)}));
        }
        const review=await screen.reviewPlanSettings({workspaceRevision:state.revision,kind:'edit_program_topology',topologyEdit:edit});
        assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,3000));
        assert.equal(review.proposal.transition.ordinaryAutomatic,true);assert.equal(review.proposal.diff.length,2);
        assert.deepEqual(state,before);
        assert.deepEqual(review.proposal.plan.weeks.map(w=>w.constructionLimits),p.weeks.map(w=>w.constructionLimits));
        for(const [j,w] of review.proposal.plan.weeks.entries()){
            assert.equal(w.audit.status,'pass');
            assert.equal(w.audit.workingSets,p.weeks[j].audit.workingSets+(i===2?0:2));
            for(const [k,d] of w.sessions.entries())assert.deepEqual(d.exercises.filter(e=>e.slotId!==edit.slotId),p.weeks[j].sessions[k].exercises);
        }
        const forged=structuredClone(review);forged.proposal.plan.weeks[0].sessions[0].exercises[0].prescription.rir=0;
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await accept(state,forged)).reason,'PROGRAM_TOPOLOGY_REVIEW_CHANGED');
        assert.deepEqual(state,before);
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
        const committed=structuredClone(state),plan=committed.plans[0];
        assert.equal(plan.constructionRecipe.input.reviewedTopologyEdits.length,i+1);
        for(const operation of ['optimize','refresh']){
            const rebuilt=await screen.reviewReconstruction({workspaceRevision:state.revision,operation});
            assert.equal(rebuilt.status,'operation_unchanged',JSON.stringify({reason:rebuilt.reason,detail:rebuilt.detail}).slice(0,3000));
        }
        // Actual full two-week execution on an independent workspace:
        // exact issue order, performed set count and cold replay.
        let training=structuredClone(committed),actualSets=0,actualWorkouts=0;
        for(const today of ['2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-15','2026-12-16','2026-12-17','2026-12-18']){
            const source=training.plans[0],entry=calendarToday(source,today).next;
            const day=source.weeks.find(w=>w.id===entry.weekId).sessions.find(d=>d.dayId===entry.dayId);
            const expected=day.exercises.flatMap(e=>Array(e.sets).fill(e.slotId));
            const started=startScheduledWorkout(training,{expectedWorkspaceRevision:training.revision,expectedPlanRevision:source.revision,
                planId:source.id,sessionId:entry.id,today,workoutId:'automatic-topology-actual-'+i+'-'+actualWorkouts,issuedAt:Date.parse(today+'T15:00Z'),
                equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'synthetic',equipmentInstanceId:e.exerciseId,
                    attachmentId:'none',calibrationLoad:50,inventory}))});
            assert.equal(started.status,'training_ready',JSON.stringify({reason:started.reason,detail:started.detail}));
            training=started.workspace;assert.deepEqual(training.activeWorkout.rows.filter(r=>r.kind==='working').map(r=>r.identity.slotId),expected);
            const act=(type,extra={})=>{
                const a=training.activeWorkout,result=applyScheduledWorkoutEvent(training,{expectedWorkspaceRevision:training.revision,today,
                    event:{id:a.workoutId+':'+(a.revision+1),workoutId:a.workoutId,type,expectedRevision:a.revision,
                        at:Math.max(a.lastEventAt+1000,a.timer?.deadline??0),...extra}});
                assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}));training=result.workspace;
            };
            for(let row;(row=nextWorkoutFocusRow(training.activeWorkout));)
                act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,
                    rir:row.issuedTarget.rir,rirSource:'reported',unit:row.issuedTarget.unit}});
            act('finish');const actual=training.finishedWorkouts.at(-1),replay=restoreWorkout(JSON.parse(JSON.stringify(actual)));
            assert.equal(replay.status,'session_ready');assert.deepEqual(replay.state,actual);
            const receipts=workoutReceipts(actual);assert.equal(receipts.status,'receipts_ready');
            assert.deepEqual(receipts.receipts,training.coachingReceipts.filter(r=>r.workoutId===actual.workoutId));
            const performed=receipts.receipts.flatMap(r=>r.sets).filter(s=>s.status==='performed');
            assert.equal(performed.length,expected.length);actualSets+=performed.length;actualWorkouts++;
        }
        assert.equal(actualWorkouts,8);assert.equal(actualSets,plan.weeks.reduce((n,w)=>n+w.audit.workingSets,0));
        assert.ok(training.plans[0].weeks.every(w=>w.status==='completed'));
        assert.notEqual((await ask(training,edit)).status,'operation_review');
        // A finite topology copy has new occurrence IDs, not a transfer
        // of actual training authority. Verify both copy operations on
        // the fully completed moved plan and issue the new destination.
        if(i===1){
            const completed=training.plans[0],recipe=await restoreSavedConstruction(completed,EXERCISES);
            assert.equal(recipe.status,'saved_construction_ready');
            const altered=structuredClone(recipe.construction);altered.input.reviewedTopologyEdits.pop();
            const requestCopy=operation=>({operation,sourcePlanId:completed.id,expectedWorkspaceRevision:training.revision,
                expectedPlanRevision:completed.revision,targetPolicyVersion:completed.policyVersion,newPlanId:'topology-copy-'+operation,
                construction:recipe.construction,recordConstructionRecipe:true,calendar:{mode:'flexible'}});
            assert.equal((await reviewPlanOperation(training,{...requestCopy('restart'),construction:altered})).reason,
                'EXACT_REVIEWED_AUTOMATIC_TOPOLOGY_RECONSTRUCTION_REQUIRED');
            const damaged=structuredClone(training);damaged.plans[0].weeks[0].audit.workingSets++;
            assert.equal((await reviewPlanOperation(damaged,requestCopy('restart'))).reason,
                'EXACT_AUTOMATIC_TOPOLOGY_SOURCE_RECONSTRUCTION_REQUIRED');
            for(const operation of ['restart','duplicate']){
                const copy=await reviewPlanOperation(training,requestCopy(operation));
                assert.equal(copy.status,'operation_review',JSON.stringify({operation,reason:copy.reason,detail:copy.detail}).slice(0,3000));
                const target=copy.proposal.plan;
                assert.deepEqual(target.weeks.map(w=>w.sessions),completed.weeks.map(w=>w.sessions));
                assert.deepEqual(target.weeks.map(w=>w.audit),completed.weeks.map(w=>w.audit));
                assert.ok(target.weeks.every(w=>w.status==='planned'));
                const after=(await accept(training,copy)).workspace;
                assert.deepEqual(after.plans[0],completed);
                assert.deepEqual(after.finishedWorkouts,training.finishedWorkouts);
                assert.deepEqual(after.coachingReceipts,training.coachingReceipts);
                const today='2026-12-22',entry=calendarToday(target,today).next;
                const day=target.weeks[0].sessions.find(d=>d.dayId===entry.dayId);
                const started=startScheduledWorkout(after,{expectedWorkspaceRevision:after.revision,expectedPlanRevision:target.revision,
                    planId:target.id,sessionId:entry.id,today,workoutId:'topology-copy-actual-'+operation,issuedAt:Date.parse(today+'T15:00Z'),
                    equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'synthetic',equipmentInstanceId:e.exerciseId,
                        attachmentId:'none',calibrationLoad:50,inventory}))});
                assert.equal(started.status,'training_ready',JSON.stringify({reason:started.reason,detail:started.detail}));
                assert.deepEqual(started.workspace.activeWorkout.rows.filter(r=>r.kind==='working').map(r=>r.identity.slotId),
                    day.exercises.flatMap(e=>Array(e.sets).fill(e.slotId)));
                assert.deepEqual(started.workspace.plans[0],completed);
                assert.deepEqual(started.workspace.coachingReceipts,training.coachingReceipts);
            }
            console.log('M3E_AUTOMATIC_TOPOLOGY_COPY',JSON.stringify({restart:true,duplicate:true,actualIssuedCopies:2,
                exactRecipe:true,sourceHistoryPreserved:true,corruptAuditRefused:true,changedIntentRefused:true}));
        }
        assert.deepEqual(state,committed);
        state=JSON.parse(JSON.stringify(state));const cold=open();await cold.read();const undo=await cold.readPlanUndo({workspaceRevision:state.revision});
        assert.equal(undo.status,'plan_undo_available');
        assert.equal((await cold.undoPlanSettings({workspaceRevision:state.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual(state.plans,before.plans.map(p=>({...p,revision:p.revision+2})));
        state=committed;totalWorkouts+=actualWorkouts;totalSets+=actualSets;
        console.log('M3E_AUTOMATIC_TOPOLOGY_ACTUAL',JSON.stringify({action:edit.action,exerciseId:selected.add.exerciseId,
            actualWorkouts,actualSets,exactIssuedOrder:true,coldReceipts:true,unchangedConstraints:true,optimizeRefresh:true,coldUndo:true,forgedRefused:true}));
    }
    assert.equal(writes,6);assert.deepEqual(state.plans[0].weeks.map(w=>w.sessions),p.weeks.map(w=>w.sessions));
    assert.deepEqual(state.plans[0].weeks.map(w=>w.audit),p.weeks.map(w=>w.audit));
    console.log('M3E_ORDINARY_AUTOMATIC_TOPOLOGY',JSON.stringify({actualWorkouts:totalWorkouts,actualSets:totalSets,
        exactOriginalRosterRestored:true,threeCommits:true,threeUndos:true}));
});


test('screen pair picker independently reviews both orientations with exact read-only consent boundaries',async()=>{
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const initial={revision:0,plans:[]},c=construction();c.input.equipment.push('dumbbell');
    c.input.athleteDoseBounds.push({id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3});
    const phase=c.input.phases[0];phase.visits.push({...phase.visits[0],id:'upper:curl',exerciseId:'db_curl'});
    phase.minimumWorkingSets=phase.maximumWorkingSets=6;
    const made=await reviewPlanOperation(initial,request(initial,'create_program',{construction:c,recordConstructionRecipe:true,calendar:{mode:'flexible'}}));
    assert.equal(made.status,'operation_review',JSON.stringify(made).slice(0,2000));
    let state=(await accept(initial,made)).workspace,writes=0,serial=0;
    const origin=structuredClone(state),p=origin.plans[0];
    const store={read:async()=>structuredClone(state),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state))return false;
        state=structuredClone(next);writes++;return true;
    }};
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-08',
        clock:()=>({wallMs:Date.parse('2026-12-08T15:00Z'),elapsedMs:0,timebaseId:'screen-pair-picker'}),
        newId:()=> 'screen-pair-picker-'+(++serial)});
    const session=open();assert.equal((await session.read()).status,'training_screen_ready');
    const query={workspaceRevision:state.revision,weekIds:p.weeks.map(w=>w.id),dayId:'upper',slotId:'upper:extension',transitionSeconds:20};
    const picker=await session.readProgramPairCompatibility(query);
    assert.equal(picker.status,'planned_pair_compatibility_ready',JSON.stringify(picker).slice(0,2000));
    assert.equal(picker.candidates.length,1);
    const options=picker.candidates[0].options,eligible=options.filter(o=>o.eligible);
    assert.equal(eligible.length,2);assert.ok(eligible.every(o=>o.kind==='ordered_sequence'));
    assert.ok(options.filter(o=>o.kind==='superset').every(o=>!o.eligible&&o.reason==='SUPERSETS_NOT_AUTHORIZED'));
    assert.equal((await session.readProgramPairCompatibility({...query,workspaceRevision:state.revision+1})).reason,'PROGRAM_PAIR_COMPATIBILITY_VIEW_STALE_OR_ACTIVE');
    assert.equal((await session.acceptPlanSettings({accepted:true,fingerprint:'forged'})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    assert.equal(writes,0);
    for(const option of eligible){
        assert.ok(!option.proposal&&!option.approvalFingerprint);
        const r=await session.reviewPlanSettings({workspaceRevision:state.revision,kind:'edit_exercise_pair',pairEdit:option.pairEdit});
        assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,2000));assert.deepEqual(r.proposal.diff,option.diff);
        session.invalidatePlanSettingsReview();
        assert.equal((await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    }
    assert.deepEqual(state,origin);assert.equal(writes,0);
    const selected=await session.reviewPlanSettings({workspaceRevision:state.revision,kind:'edit_exercise_pair',pairEdit:eligible[1].pairEdit});
    assert.equal((await session.acceptPlanSettings({accepted:true,fingerprint:selected.approvalFingerprint})).status,'transaction_committed');
    assert.equal(writes,1);assert.deepEqual(state.plans[0].weeks.map(w=>w.sessions),selected.proposal.plan.weeks.map(w=>w.sessions));
    state=JSON.parse(JSON.stringify(state));const cold=open();await cold.read();const undo=await cold.readPlanUndo({workspaceRevision:state.revision});
    assert.equal(undo.status,'plan_undo_available');
    assert.equal((await cold.undoPlanSettings({workspaceRevision:state.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
    assert.equal(writes,2);assert.deepEqual(state.plans,origin.plans.map(p=>({...p,revision:p.revision+2})));
    console.log('M3E_SCREEN_PAIR_PICKER_EXACT',JSON.stringify({twoOrientations:true,disabledSupersets:true,exactDiff:true,readOnly:true,
        staleRefused:true,cancelledRefused:true,oneCommit:true,coldUndo:true}));
});


test('exported finite topology options are exact, read-only and require fresh consent',async()=>{
    const {buildAcceptanceFixture}=await import('./test-fixtures/export-fixture.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const fixture=await buildAcceptanceFixture('finite_topology','ready');
    let state=structuredClone(fixture.workspace),writes=0,serial=0;
    const store={read:async()=>structuredClone(state),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state))return false;
        state=structuredClone(next);writes++;return true;
    }};
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>fixture.today,
        clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+(++serial)});
    const screen=open();await screen.read();const origin=structuredClone(state),q=fixture.topologyExample;
    // Suspend discovery at the controller boundary, not on a timing
    // assumption. The real controller still computes the exact result.
    const real=createBrowserTrainingController(store);
    let entered,release;
    const gated=createTrainingScreenSession({...real,readProgramTopologyOptions:async request=>{
        const result=await real.readProgramTopologyOptions(request);
        entered();await new Promise(resolve=>{release=resolve;});return result;
    }},{today:()=>fixture.today,clock:()=>fixture.clock,newId:()=>fixture.nextIdPrefix+(++serial)});
    await gated.read();
    const hold=async()=>{
        const ready=new Promise(resolve=>{entered=resolve;});
        const pending=gated.readProgramTopologyOptions({workspaceRevision:state.revision,blockId:q.blockId});
        await ready;
        assert.equal((await gated.read()).status,'training_screen_ready');
        return {pending,resume:()=>release()};
    };
    const firstHold=await hold();firstHold.resume();
    assert.equal((await firstHold.pending).status,'program_topology_options_ready');
    const discoveryMs=[];
    const read=async()=>{
        const started=performance.now();
        const result=await screen.readProgramTopologyOptions({workspaceRevision:state.revision,blockId:q.blockId});
        discoveryMs.push({revision:state.revision,ms:Math.round(performance.now()-started)});
        return result;
    };
    const options=await read();assert.equal(options.status,'program_topology_options_ready');
    const repeat=await read();assert.deepEqual(repeat,options);
    repeat.days.length=0;
    assert.deepEqual(await read(),options);
    const dayRequest={workspaceRevision:state.revision,blockId:q.blockId,dayId:q.dayId};
    // Measure truly cold day discovery separately from the exact full
    // result projection, so neither path can hide a solver regression.
    const coldDay=open();await coldDay.read();
    const dayDiscoveryStarted=performance.now();
    const scoped=await coldDay.readProgramTopologyOptions(dayRequest);
    const dayDiscoveryMs=Math.round(performance.now()-dayDiscoveryStarted);
    const projectedStart=performance.now();
    const projected=await screen.readProgramTopologyOptions(dayRequest);
    const projectedDayMs=Math.round(performance.now()-projectedStart);
    assert.deepEqual(projected,scoped);
    projected.days.length=0;
    assert.deepEqual(await screen.readProgramTopologyOptions(dayRequest),scoped);
    // Same immutable snapshot, same runner, independent controllers.
    // Alternate cold full/day order to reduce warmup/order bias. Do not
    // assert a fragile wall-clock threshold or confuse cached projection
    // with an uncached solver call.
    const samples=[];
    for(let i=0;i<3;i++){
        const sample={};
        for(const kind of i%2?['day','full']:['full','day']){
            const fresh=open();await fresh.read();
            const request=kind==='day'?dayRequest:{workspaceRevision:state.revision,blockId:q.blockId};
            const start=performance.now(),found=await fresh.readProgramTopologyOptions(request);
            sample[kind+'Ms']=Math.round(performance.now()-start);
            assert.deepEqual(found,kind==='day'?scoped:options);
            if(kind==='full'){
                const projectedAt=performance.now(),fromFull=await fresh.readProgramTopologyOptions(dayRequest);
                sample.projectionMs=Math.round(performance.now()-projectedAt);
                assert.deepEqual(fromFull,scoped);
            }
        }
        samples.push(sample);
    }
    const median=key=>samples.map(s=>s[key]).sort((a,b)=>a-b)[1];
    assert.equal(writes,0);assert.deepEqual(state,origin);
    console.log('M3E_TOPOLOGY_DISCOVERY_CONTROLLED',JSON.stringify({samples,
        medianFullMs:median('fullMs'),medianDayMs:median('dayMs'),medianProjectionMs:median('projectionMs'),
        identicalSnapshot:true,alternatedOrder:true,independentColdControllers:true,exactEquality:true,readOnly:true}));
    assert.equal(scoped.status,'program_topology_options_ready');
    assert.equal(scoped.dayId,q.dayId);
    assert.deepEqual(scoped.days,options.days.filter(d=>d.dayId===q.dayId));
    assert.equal((await screen.readProgramTopologyOptions({workspaceRevision:state.revision,blockId:q.blockId,dayId:'missing-day'})).reason,'UNKNOWN_TOPOLOGY_DAY');
    const switchStart=performance.now();
    assert.deepEqual(await read(),options);
    const switchedBlockMs=Math.round(performance.now()-switchStart);
    const repeatDayStart=performance.now();
    assert.deepEqual(await screen.readProgramTopologyOptions({workspaceRevision:state.revision,blockId:q.blockId,dayId:q.dayId}),scoped);
    const switchedDayMs=Math.round(performance.now()-repeatDayStart);
    const day=options.days.find(d=>d.dayId===q.dayId),candidate=day.addCandidates.find(e=>e.exerciseId===q.exerciseId);
    assert.deepEqual(candidate.allowedSets,[2]);assert.equal(candidate.slotId,q.slotId);
    assert.ok(candidate.refusedSets.some(x=>x.sets===3));
    assert.equal(day.slots.find(x=>x.slotId==='upper:extension').canRemove,false);
    // Discovery's private catalog reuse must not change the results of
    // any independently reconstructed exact Save review, including refusal
    // reasons. Compare every set count and every existing row destination.
    const fresh=async topologyEdit=>{
        const source=state.plans.find(p=>p.id===options.planId);
        assert.ok(source);
        return reviewPlanOperation(state,{operation:'edit_program_topology',sourcePlanId:source.id,
            expectedWorkspaceRevision:state.revision,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,catalog:EXERCISES,topologyEdit});
    };
    let exactComparisons=0;
    for(let sets=2;sets<=8;sets++){
        const result=await fresh({...q,sets});
        assert.equal(result.status==='operation_review',candidate.allowedSets.includes(sets));
        if(result.status!=='operation_review')assert.equal(result.reason,candidate.refusedSets.find(x=>x.sets===sets).reason);
        exactComparisons++;
    }
    for(const row of day.slots){
        for(const option of [row.remove,...row.destinations]){
            const edit=option===row.remove?{action:'remove',blockId:q.blockId,slotId:row.slotId}:
                {action:'move',blockId:q.blockId,slotId:row.slotId,dayId:option.dayId};
            const result=await fresh(edit);
            assert.equal(result.status==='operation_review',option.eligible);
            if(!option.eligible)assert.equal(result.reason,option.reason);
            exactComparisons++;
        }
    }
    assert.deepEqual(state,origin);assert.equal(writes,0);
    console.log('M3E_EXPLICIT_TOPOLOGY_DISCOVERY_FRESH',JSON.stringify({exactComparisons,allSetCounts:true,
        allRowDestinations:true,readOnly:true,exactRefusalReasons:true}));
    assert.equal(writes,0);assert.deepEqual(state,origin);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:'forged'})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    assert.equal((await screen.readProgramTopologyOptions({workspaceRevision:state.revision+1,blockId:q.blockId})).reason,'PROGRAM_TOPOLOGY_OPTIONS_VIEW_STALE_OR_ACTIVE');
    for(const action of ['add','move','remove']){
        const current=await read(),row=current.days.flatMap(d=>d.slots).find(r=>r.slotId===q.slotId);
        const edit=action==='add'?q:action==='move'?row.destinations.find(d=>d.dayId==='second').topologyEdit:row.remove.topologyEdit;
        assert.ok(edit);
        const held=action==='add'?await hold():null;
        const before=structuredClone(state),review=await (held?gated:screen).reviewPlanSettings({workspaceRevision:state.revision,kind:'edit_program_topology',topologyEdit:edit});
        assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,2000));assert.deepEqual(state,before);
        assert.equal((await (held?gated:screen).acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
        if(held){held.resume();assert.equal((await held.pending).reason,'PROGRAM_TOPOLOGY_OPTIONS_VIEW_STALE_OR_ACTIVE');}
    }
    assert.equal(writes,3);assert.deepEqual(state.plans[0].weeks.map(w=>w.sessions),origin.plans[0].weeks.map(w=>w.sessions));
    state=JSON.parse(JSON.stringify(state));const cold=open();await cold.read();const undo=await cold.readPlanUndo({workspaceRevision:state.revision});
    assert.equal(undo.status,'plan_undo_available');
    assert.equal((await cold.undoPlanSettings({workspaceRevision:state.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
    assert.equal(writes,4);
    const moved=state.plans[0].weeks[0].sessions.find(d=>d.dayId==='second');
    assert.ok(moved.exercises.some(e=>e.slotId===q.slotId));
    console.log('M3E_FINITE_TOPOLOGY_OPTIONS_FIXTURE',JSON.stringify({exactSetBounds:true,readOnly:true,staleRefused:true,
        mandatoryRemovalRefused:true,addMoveRemove:true,threeCommits:true,coldUndo:true,discoveryMs,concurrentRead:true,concurrentWriterStaleRefused:true,dayDiscoveryMs,exactDayScope:true,switchedBlockMs,switchedDayMs,projectedDayMs,exactProjection:true}));
});


test('semantic exercise intent maps by day occurrence and defers recovery and strength without extra work',async()=>{
    const {mapFutureExerciseIntents,constrainFutureExerciseVisits,auditFutureExerciseIntent,validFutureExerciseIntents}=await import('./future-exercise-intent.mjs');
    const choices=[{action:'include',dayIntent:'upper',occurrence:2,exerciseId:'db_curl',role:'hypertrophy_isolation'},
        {action:'exclude',dayIntent:'upper',occurrence:1,exerciseId:'db_curl',role:'hypertrophy_isolation'}];
    const days=[{id:'new-upper-1',intent:'upper'},{id:'new-lower',intent:'lower'},{id:'new-upper-2',intent:'upper'}];
    assert.equal(validFutureExerciseIntents([...choices,{...choices[0],action:'exclude'}]),false);
    const mapped=mapFutureExerciseIntents(choices,days,EXERCISES);assert.equal(mapped.status,'future_exercise_intent_mapped');
    assert.deepEqual(mapped.mapped.map(c=>c.dayId),['new-upper-2','new-upper-1']);
    assert.equal(mapFutureExerciseIntents(choices,days.slice(0,2),EXERCISES).reason,'FUTURE_EXERCISE_DESTINATION_MAPPING_REQUIRED');
    const visits=days.filter(d=>d.intent==='upper').map(d=>({id:d.id+':curl',dayId:d.id,exerciseId:'db_curl',role:'hypertrophy_isolation',
        requiredSets:0,minimumVisitSets:2,maximumSets:4}));
    const before=structuredClone(visits),compiled=constrainFutureExerciseVisits(choices,days,EXERCISES,visits);
    assert.equal(compiled.status,'future_exercise_intent_constrained');assert.deepEqual(visits,before);
    assert.equal(compiled.visits.length,1);assert.equal(compiled.visits[0].dayId,'new-upper-2');assert.equal(compiled.visits[0].requiredSets,2);
    assert.equal(constrainFutureExerciseVisits(choices,days,EXERCISES,[{...visits[0],requiredSets:2},visits[1]]).reason,'FUTURE_EXERCISE_REQUIRED_VISIT');
    const productive={id:'new-block-week',phase:'hypertrophy_accumulation',sessions:days.map(d=>({dayId:d.id,intent:d.intent,
        exercises:d.id==='new-upper-2'?[{slotId:'new-slot',exerciseId:'db_curl',sets:3,prescription:{role:'hypertrophy_isolation'}}]:[]}))};
    const recovery={id:'recovery',phase:'recovery',sessions:[]},peak={id:'peak',phase:'peak',sessions:[]};
    const audit=auditFutureExerciseIntent(choices,[productive,recovery,peak],EXERCISES);
    assert.equal(audit.status,'future_exercise_intent_audited');assert.equal(audit.applied.length,1);assert.equal(audit.deferred.length,2);
    const changed=structuredClone(productive);changed.sessions[2].exercises=[];
    assert.equal(auditFutureExerciseIntent(choices,[changed],EXERCISES).reason,'FUTURE_EXERCISE_REVIEW_REQUIRED');
    console.log('M3E_SEMANTIC_EXERCISE_INTENT_MAPPING',JSON.stringify({occurrenceMapping:true,duplicateRefused:true,protectedRefused:true,
        recoveryPeakDeferred:true,missingProductiveRefused:true}));
});
