import {assertReviewParity} from './assert-review-parity.mjs';
import test from 'node:test';
import {roleRestSeconds} from './prescription-policy.mjs';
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
    assertReviewParity(reviews[0].proposal.plan,reviews[1].proposal.plan);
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


// Explicit advanced five-day, 18-week fixture. Required sets and existing
// per-visit capacity are authored; the candidate derives only one extra
// set per productive week. No personal records or inferred load history.
test('derived 18-week high-volume lat review retains strength, recovery, peak and actual next workout',async()=>{
    const {calendarToday}=await import('./training-calendar.mjs');
    const {commitScheduledTraining}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const roster={
        upper:['barbell_bench','neutral_pulldown','cable_lateral_raise','cable_triceps','db_curl','rear_delt_fly'],
        lower:['back_squat','seated_leg_curl','standing_calf','leg_extension','db_split_squat','cable_crunch'],
        push:['incline_db_press','machine_press','cable_fly','overhead_cable_triceps','db_lateral_raise','cable_crunch'],
        pull:['neutral_pulldown','one_arm_db_row','barbell_row','preacher_curl','db_rear_delt_raise','cable_curl'],
        legs:['back_squat','db_rdl','leg_press','seated_leg_curl','standing_calf','leg_extension']
    };
    const defs=new Map(EXERCISES.map(e=>[e.id,e]));
    const prefs={split:'ulppl',experience:'advanced',volumeApproach:'high_volume',focus:['lats','triceps','chest','biceps','traps','forearms'],
        includeWarmups:false,allowSupersets:false};
    const phases=[['hyper','hypertrophy_accumulation',10,5],['recovery','recovery',1,2],
        ['strength','strength_accumulation',4,4],['peak','peak',3,3]].map(([id,phase,weeks,sets])=>{
        const days=Object.keys(roster).map(dayId=>({id:dayId,maximumSeconds:7200,overheadSeconds:420,maxVisits:8,maxBarbellVisits:2}));
        const visits=Object.entries(roster).flatMap(([dayId,ids])=>ids.map(exerciseId=>{
            const ex=defs.get(exerciseId);assert.ok(ex,exerciseId);
            const role=['barbell_bench','back_squat'].includes(exerciseId)?'primary_strength':
                exerciseId==='incline_db_press'?'secondary_strength':ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation';
            const restSeconds=roleRestSeconds(role,phase);
            return {...visit(dayId+':'+exerciseId,exerciseId,sets,dayId,role,restSeconds),
                maximumSets:id==='hyper'&&dayId==='upper'&&exerciseId==='neutral_pulldown'?sets+1:sets};
        }));
        return {id,phase,weeks,days,visits,doseCurve:{entryPermille:1000,exitPermille:1000},
            minimumWorkingSets:sets*30,maximumWorkingSets:sets*30+(id==='hyper'?1:0),
            minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null,
            recoveryBudgets:[{id:'weekly-grip',dimension:'grip',dayIds:Object.keys(roster),maximumPoints:1800}],
            muscleWindowBudgets:[{id:'upper-pull-back',kind:'direct',muscle:'back',dayIds:['upper','pull'],maximumMilliSets:30000}]};
    });
    const c={kind:'explicit',preferences:prefs,input:{policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','leg_press','inclinebench'],
        allowBodyweight:false,excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
        athleteDoseBounds:[{id:'direct.lats',min:0,preferred:0,max:20000,weight:3},
            {id:'direct.triceps',min:0,preferred:0,max:20000,weight:3}],phases}};
    const initial={revision:0,plans:[],history:[{id:'preserved-actual-marker'}],activeWorkout:null};
    const created=await reviewPlanOperation(initial,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'advanced-lat-cycle',preferences:prefs,construction:c,calendar:{},recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify({reason:created.reason,detail:created.detail}));
    const applied=await applyPlanOperation(initial,created,approve(created));
    assert.equal(applied.status,'operation_applied_for_persistence');
    const w=applied.workspace,before=structuredClone(w),p=w.plans[0];
    assert.equal(p.weeks.length,18);assert.equal(p.weeks[0].audit.workingSets,150);
    const productive=p.weeks.filter(x=>x.phase==='hypertrophy_accumulation');
    const q={operation:'optimize',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,
        targetPolicyVersion:p.policyVersion,recordConstructionRecipe:true,deriveDirectLatCandidate:true,
        scopeWeekIds:productive.map(x=>x.id),reviewedDirectLatTargets:productive.map(x=>({weekId:x.id,
            targetSets:x.audit.ledgers.find(t=>t.id==='direct.lats').actual/1000+1}))};
    const optimized=await reviewPlanOperation(w,q),refreshed=await reviewPlanOperation(w,{...q,operation:'refresh'});
    for(const r of [optimized,refreshed]){
        assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail,retentionAttempt:r.retentionAttempt}));
        assert.equal(r.mayAutoApply,false);assert.deepEqual(r.proposal.plan.preferences,prefs);
        assert.deepEqual(r.proposal.plan.calendar,p.calendar);
        assert.equal(r.proposal.transition.directLatReview.weeks.length,10);
        assert.deepEqual(r.proposal.plan.weeks.slice(10),p.weeks.slice(10));
        for(const [i,week] of r.proposal.plan.weeks.entries()){
            const old=p.weeks[i];
            assert.deepEqual(week.constructionLimits,old.constructionLimits);
            assert.ok(week.sessions.flatMap(s=>s.exercises).every(e=>e.sets>=2));
            assert.ok(week.audit.days.every(d=>d.seconds<=7200));
            const anchors=x=>x.sessions.flatMap(s=>s.exercises.filter(e=>['primary_strength','secondary_strength'].includes(e.prescription.role)));
            assert.deepEqual(anchors(week),anchors(old));
        }
    }
    assertReviewParity(optimized.proposal.plan,refreshed.proposal.plan);
    const impossible={...q,reviewedDirectLatTargets:q.reviewedDirectLatTargets.map(t=>({...t,targetSets:t.targetSets+1}))};
    assert.equal((await reviewPlanOperation(w,impossible)).reason,'DIRECT_LAT_EXISTING_VISIT_CAPACITY_REQUIRED');
    const incomplete={...q,scopeWeekIds:q.scopeWeekIds.slice(1),reviewedDirectLatTargets:q.reviewedDirectLatTargets.slice(1)};
    assert.equal((await reviewPlanOperation(w,incomplete)).reason,'DIRECT_LAT_WHOLE_PRODUCTIVE_BLOCK_REQUIRED');
    let saved=structuredClone(w);
    const store={read:async()=>JSON.parse(JSON.stringify(saved)),compareAndSwap:async(expected,next)=>{
        if(saved.revision!==expected.revision||await fingerprint(saved)!==expected.fingerprint)return false;
        saved=JSON.parse(JSON.stringify(next));return true;}};
    assert.equal((await commitPlanReview(store,optimized,approve(optimized),'advanced-lat-review')).status,'transaction_committed');
    const grown=await store.read();
    const replay={...q,expectedWorkspaceRevision:grown.revision,expectedPlanRevision:grown.plans[0].revision};
    assert.equal((await reviewPlanOperation(grown,replay)).status,'operation_unchanged');
    const undo=await undoPlanCommit(store,{operationId:'advanced-lat-review',undoId:'advanced-lat-undo',
        accepted:true,expectedWorkspaceRevision:grown.revision});
    assert.equal(undo.status,'transaction_undone',JSON.stringify(undo));
    assert.deepEqual(saved.plans[0].weeks,p.weeks);assert.deepEqual(saved.plans[0].constructionRecipe,p.constructionRecipe);
    assert.deepEqual(saved.history,w.history);assert.deepEqual(w,before);
    // Separate disposable fork of the approved candidate; do not undo
    // issued/completed work. Exercise actual scheduled persistence.
    saved=structuredClone(grown);
    const today='2026-12-16',plan=saved.plans[0],next=calendarToday(plan,today).next;
    const day=plan.weeks[0].sessions.find(s=>s.dayId===next.dayId);
    const start=await commitScheduledTraining(store,{expectedWorkspaceRevision:saved.revision,expectedPlanRevision:plan.revision,
        planId:plan.id,sessionId:next.id,workoutId:'advanced-lat-actual',today,issuedAt:Date.parse(today+'T15:00:00Z'),
        equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'fixture-gym',equipmentInstanceId:e.exerciseId,
            attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5},calibrationLoad:40}))},'start');
    assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}));
    const issued=await store.read(),rows=issued.activeWorkout.rows.filter(r=>r.kind==='working');
    assert.equal(rows.length,31);
    assert.equal(rows.filter(r=>r.identity.slotId==='upper:neutral_pulldown').length,6);
    for(const row of rows){
        const current=await store.read(),active=current.activeWorkout;
        const result=await commitScheduledTraining(store,{expectedWorkspaceRevision:current.revision,today,
            event:{id:active.workoutId+':'+(active.revision+1),workoutId:active.workoutId,expectedRevision:active.revision,
                at:active.lastEventAt+1000,type:'complete',rowId:row.id,
                actual:{load:row.issuedTarget.load,unit:row.issuedTarget.unit,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir}}},'event');
        assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}));
    }
    const current=await store.read(),active=current.activeWorkout;
    const finished=await commitScheduledTraining(store,{expectedWorkspaceRevision:current.revision,today,
        event:{id:active.workoutId+':'+(active.revision+1),workoutId:active.workoutId,expectedRevision:active.revision,
            at:active.lastEventAt+1000,type:'finish'}},'event');
    assert.equal(finished.status,'training_ready',JSON.stringify({reason:finished.reason,detail:finished.detail}));
    const cold=await store.read();
    assert.equal(cold.finishedWorkouts.length,1);assert.equal(cold.coachingReceipts.length,6);
    const restored=restoreWorkout(cold.finishedWorkouts[0]);assert.equal(restored.status,'session_ready');
    assert.equal(workoutReceipts(restored.state).status,'receipts_ready');
    console.log('M3E_ADVANCED_DERIVED_LAT_CYCLE',JSON.stringify({weeks:18,productiveWeeks:10,
        beforeSets:150,afterSets:151,nonProductiveWeeksExact:8,anchorsExact:true,originalLimits:true,
        coldUndo:true,actualWorkouts:1,actualWorkingSets:31,receipts:6,latSets:6}));
});

test('Builder readiness policy is an explicit reviewed preference, not a programming or automatic adjustment change',async()=>{
    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
    const choices={name:'Disposable readiness review',operation:'create_program',experience:'intermediate',volumeApproach:'minimalist',
        minutes:120,barbellCap:2,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands','pullup_bar'],
        musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:true,
        automaticPairing:'none',strengthStyle:'top_backoff',split:'full_body',count:3,
        phases:[{phase:'hypertrophy_accumulation',weeks:2}],anchors:[],excludedExerciseIds:[]};
    const off=normalizeBuilderChoices(choices),advisory=normalizeBuilderChoices({...choices,readinessMode:'advisory'}),
        review=normalizeBuilderChoices({...choices,readinessMode:'review'});
    for(const n of [off,advisory,review])assert.equal(n.status,'builder_ready',JSON.stringify(n));
    assert.equal(off.preferences.readinessMode,undefined);
    assert.equal(advisory.preferences.readinessMode,'advisory');assert.equal(review.preferences.readinessMode,'review');
    assert.deepEqual(off.input,review.input);
    assert.equal(normalizeBuilderChoices({...choices,readinessMode:'automatic'}).status,'builder_unresolved');
    const w={revision:0,plans:[],history:[],activeWorkout:null};
    const made=await reviewPlanOperation(w,{operation:review.operation,expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'builder-readiness',preferences:review.preferences,construction:{kind:review.kind,preferences:review.preferences,input:{...review.input,catalog:EXERCISES}},
        calendar:review.calendar,recordConstructionRecipe:true});
    assert.equal(made.status,'operation_review',JSON.stringify({reason:made.reason,detail:made.detail}).slice(0,3000));
    assert.equal(made.mayAutoApply,false);
    assert.equal((await applyPlanOperation(w,made,{accepted:false,fingerprint:made.approvalFingerprint})).reason,'EXACT_APPROVAL_REQUIRED');
    const applied=await applyPlanOperation(w,made,approve(made));
    assert.equal(applied.status,'operation_applied_for_persistence');
    assert.equal(applied.workspace.plans[0].preferences.readinessMode,'review');
    assert.equal(w.plans.length,0);
    console.log('M3E_BUILDER_READINESS_REVIEW',JSON.stringify({defaultOff:true,advisory:true,review:true,unchangedConstruction:true,exactApproval:true,persisted:'review'}));
});

test('separate reviewed direct regional minima and per-block accessory caps preserve exact finite construction authority',async()=>{
    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
    const {referenceAthleteBounds,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const q={name:'Disposable regional programming',operation:'create_cycle',experience:'intermediate',volumeApproach:'minimalist',
        minutes:120,barbellCap:2,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands','pullup_bar'],
        musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:true,
        automaticPairing:'none',strengthStyle:'top_backoff',split:'full_body',count:3,
        phases:[{phase:'hypertrophy_accumulation',weeks:1,maximumAccessorySets:4},{phase:'hypertrophy_accumulation',weeks:1,maximumAccessorySets:5}],
        anchors:[],excludedExerciseIds:[],directMinimumSets:{lats:2,upper_back:3}};
    const n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready',JSON.stringify(n));
    const reference=referenceAthleteBounds({experience:q.experience,volumeApproach:q.volumeApproach,musclePriorities:q.musclePriorities},{builder:true});
    assert.deepEqual(n.preferences.reviewedDoseBounds,n.input.athlete.reviewedDoseBounds);
    assert.deepEqual(n.preferences.reviewedDoseBounds.map(x=>[x.id,x.min]),[['direct.lats',2000],['direct.upper_back',3000]]);
    for(const t of n.preferences.reviewedDoseBounds)assert.equal(t.max,reference.bounds.find(x=>x.id===t.id).max);
    assert.deepEqual(n.input.phases.map(x=>x.maximumAccessorySets),[4,5]);
    assert.equal(normalizeBuilderChoices({...q,directMinimumSets:{lats:20}}).status,'builder_unresolved');
    assert.equal(normalizeBuilderChoices({...q,operation:'create_continuous'}).status,'builder_unresolved');
    assert.equal(normalizeBuilderChoices({...q,directMinimumSets:undefined,phases:[{phase:'peak',weeks:1,maximumAccessorySets:4}]}).status,'builder_unresolved');
    assert.equal(normalizeBuilderChoices({...q,maximumAccessorySets:4}).status,'builder_unresolved');
    const input={...n.input,catalog:EXERCISES},compiled=compileAutomaticIntent(input);
    assert.equal(compiled.status,'automatic_intent_compiled',JSON.stringify(compiled).slice(0,3000));
    const w={revision:0,plans:[],history:[],activeWorkout:null};
    const request={operation:n.operation,expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'regional-cycle',
        preferences:n.preferences,construction:{kind:n.kind,preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true};
    const forged=structuredClone(request);forged.construction.input.athlete.reviewedDoseBounds[0].min=1000;
    assert.equal((await reviewPlanOperation(w,forged)).reason,'REVIEWED_DOSE_PREFERENCE_MISMATCH');
    const made=await reviewPlanOperation(w,request);
    assert.equal(made.status,'operation_review',JSON.stringify({reason:made.reason,detail:made.detail}).slice(0,3000));
    const applied=await applyPlanOperation(w,made,approve(made));
    assert.equal(applied.status,'operation_applied_for_persistence');
    const p=applied.workspace.plans[0];
    assert.deepEqual(p.preferences.reviewedDoseBounds,n.preferences.reviewedDoseBounds);
    assert.equal(p.weeks.length,2);
    assert.ok(p.weeks.every((week,i)=>week.audit.status==='pass'&&week.sessions.every(day=>day.exercises.every(ex=>ex.prescription.role!=='hypertrophy_isolation'||ex.sets<=[4,5][i]))));
    assert.equal((await restoreSavedConstruction(p,EXERCISES)).status,'saved_construction_ready');
    console.log('M3E_BUILDER_REGIONAL_PHASE_LIMITS',JSON.stringify({minima:{lats:2,upperBack:3},referenceCeilings:true,phaseCaps:[4,5],weeks:2,audited:true,forgedRefused:true,recipeRestored:true}));
});

test('reviewed direct reference minimums coexist with an explicit deload without raising recovery reference scale',async()=>{
    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
    const {compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const q={name:'Disposable regional cycle with deload',operation:'create_cycle',experience:'intermediate',volumeApproach:'minimalist',
        minutes:120,barbellCap:2,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands','pullup_bar'],
        musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:true,
        automaticPairing:'none',strengthStyle:'top_backoff',split:'full_body',count:3,
        phases:[{phase:'hypertrophy_accumulation',weeks:1,maximumAccessorySets:4},{phase:'recovery',weeks:1},
            {phase:'hypertrophy_accumulation',weeks:1,maximumAccessorySets:5}],
        anchors:[],excludedExerciseIds:[],directMinimumSets:{lats:2,upper_back:3}};
    const n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',JSON.stringify(n));
    const input={...n.input,catalog:EXERCISES},compiled=compileAutomaticIntent(input);
    assert.equal(compiled.status,'automatic_intent_compiled',JSON.stringify(compiled).slice(0,3000));
    // Hypertrophy opens at 65% of its target and recovery at 40% (MEV-based curves).
    assert.deepEqual(compiled.contract.phases.map(p=>p.doseCurve.entryPermille),[650,400,650]);
    assert.equal(normalizeBuilderChoices({...q,operation:'create_continuous'}).status,'builder_unresolved');
    assert.equal(normalizeBuilderChoices({...q,phases:[{phase:'recovery',weeks:1}]}).status,'builder_unresolved');
    assert.equal(normalizeBuilderChoices({...q,phases:[{phase:'hypertrophy_accumulation',weeks:1},{phase:'strength_accumulation',weeks:1}]}).status,'builder_unresolved');
    assert.equal(normalizeBuilderChoices({...q,phases:[q.phases[0],{...q.phases[1],maximumAccessorySets:4}]}).status,'builder_unresolved');
    const w={revision:0,plans:[],history:[],activeWorkout:null};
    const request={operation:n.operation,expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'regional-deload-cycle',
        preferences:n.preferences,construction:{kind:n.kind,preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true};
    const review=await reviewPlanOperation(w,request);
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,3000));
    const applied=await applyPlanOperation(w,review,approve(review));assert.equal(applied.status,'operation_applied_for_persistence');
    const p=applied.workspace.plans[0];assert.deepEqual(p.weeks.map(x=>x.phase),['hypertrophy_accumulation','recovery','hypertrophy_accumulation']);
    assert.ok(p.weeks.every(x=>x.audit.status==='pass'));
    for(const [i,max] of [[0,4],[2,5]])assert.ok(p.weeks[i].sessions.every(day=>day.exercises.every(ex=>ex.prescription.role!=='hypertrophy_isolation'||ex.sets<=max)));
    assert.deepEqual(p.preferences.reviewedDoseBounds,n.preferences.reviewedDoseBounds);
    assert.equal((await restoreSavedConstruction(p,EXERCISES)).status,'saved_construction_ready');
    console.log('M3E_BUILDER_REGIONAL_DELOAD',JSON.stringify({scales:[850,450,850],caps:[4,null,5],dose:p.weeks.map(x=>x.audit.workingSets),audited:true,recipeRestored:true,unsupportedScopesRefused:true}));
});

test('reviewed terminal peak accessory effort may only become easier, with exact dose, reconstruction and cold Undo',async()=>{
    const {construction:make,preferences:prefs,accept}=await import('./volume-experiment-pilot.mjs');
    const {manualProgramPrescriptionBounds}=await import('./prescription-policy.mjs');
    const c=make('base',2);
    c.input.phases.push({...structuredClone(c.input.phases[0]),id:'peak',phase:'peak',weeks:2});
    const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
    const made=await reviewPlanOperation(empty,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'peak-effort',preferences:prefs,construction:c,calendar:{},recordConstructionRecipe:true});
    assert.equal(made.status,'operation_review',JSON.stringify({reason:made.reason,detail:made.detail}));
    const a=await accept(empty,made);assert.equal(a.status,'operation_applied_for_persistence');
    const w=a.workspace,p=w.plans[0],week=p.weeks.at(-1),day=week.sessions[0],row=day.exercises[0],rx=row.prescription;
    assert.equal(week.phase,'peak');assert.equal(rx.rir,4);
    const bounds=manualProgramPrescriptionBounds(week,day,row,EXERCISES);
    assert.equal(bounds.effortOnly,true);assert.deepEqual(bounds.rir,[4,5]);
    const base={operation:'edit_program_prescription',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,
        targetPolicyVersion:p.policyVersion,catalog:EXERCISES,prescriptionEdit:{weekId:week.id,dayId:day.dayId,slotId:row.slotId,
            sets:row.sets,reps:rx.reps,rir:5}};
    for(const change of [{rir:3},{sets:row.sets+1},{reps:[rx.reps[0]+1,rx.reps[1]]},{method:'dynamic'}]){
        const refused=await reviewPlanOperation(w,{...base,prescriptionEdit:{...base.prescriptionEdit,...change}});
        assert.equal(refused.status,'operation_unresolved',JSON.stringify({change,status:refused.status,reason:refused.reason}));
    }
    assert.equal(manualProgramPrescriptionBounds({...week,phase:'recovery'},day,row,EXERCISES),null);
    assert.equal(manualProgramPrescriptionBounds(week,day,{...row,protected:true},EXERCISES),null);
    assert.equal(manualProgramPrescriptionBounds(week,day,{...row,prescription:{...rx,role:'primary_strength'}},EXERCISES),null);
    const review=await reviewPlanOperation(w,base);
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}));
    const next=review.proposal.plan,edited=next.weeks.at(-1).sessions[0].exercises[0];
    assert.equal(edited.prescription.rir,5);assert.deepEqual(edited.prescription.reps,rx.reps);
    assert.equal(edited.sets,row.sets);assert.equal(edited.activeSeconds,row.activeSeconds);
    assert.equal(edited.prescription.progressionMethod,rx.progressionMethod);
    assert.deepEqual(next.weeks.slice(0,-1),p.weeks.slice(0,-1));assert.deepEqual(next.weeks.at(-1).audit,week.audit);
    let saved=structuredClone(w),writes=0;
    const store={read:async()=>structuredClone(saved),compareAndSwap:async(q,n)=>{
        if(q.revision!==saved.revision||q.fingerprint!==await fingerprint(saved))return false;
        saved=structuredClone(n);writes++;return true;}};
    assert.equal((await commitPlanReview(store,review,approve(review),'peak-lighten')).status,'transaction_committed');
    assert.equal((await restoreSavedConstruction(saved.plans[0],EXERCISES)).status,'saved_construction_ready');
    assert.equal((await undoPlanCommit(store,{operationId:'peak-lighten',undoId:'peak-lighten-undo',accepted:true,expectedWorkspaceRevision:saved.revision})).status,'transaction_undone');
    assert.deepEqual(saved.plans[0].weeks,p.weeks);assert.equal(writes,2);
    console.log('M3E_REVIEWED_PEAK_EFFORT',JSON.stringify({before:4,after:5,setsExact:true,repsExact:true,methodExact:true,auditExact:true,earlierWeeksExact:true,harderRefused:true,recoveryRefused:true,anchorRefused:true,coldUndo:true,writes}));
});

test('Coach counts completed productive weeks against explicitly reviewed phase duration and binds renewal explanation',async()=>{
    const {createVolumeFixtureBaseline,preferences:prefs}=await import('./volume-experiment-pilot.mjs');
    const {reviewCoachPhaseStrategy,selectCoachPhase}=await import('./coach-phase.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const strategy=reviewCoachPhaseStrategy('hypertrophy',[{phase:'hypertrophy_accumulation',weeks:5}]);
    assert.equal(strategy.status,'phase_strategy_ready');
    const {workspace:w}=await createVolumeFixtureBaseline({revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null},async()=>{},
        {reviewedPreferences:{...prefs,goal:'hypertrophy',phaseStrategy:strategy.phaseStrategy}});
    const p=w.plans[0],asOf=Date.parse('2026-12-25T12:00Z'),before=structuredClone(w);
    assert.equal(w.finishedWorkouts.length,4);
    const r=selectCoachPhase({plan:p,receipts:w.coachingReceipts,finishedWorkouts:w.finishedWorkouts,asOf});
    assert.equal(r.reason,'MINIMUM_PHASE_DURATION_NOT_MET',JSON.stringify(r));
    assert.deepEqual(r.detail,{phase:'hypertrophy_accumulation',productiveWeeks:4,requiredWeeks:5,remainingWeeks:1});
    let writes=0,serial=0;
    const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{writes++;return false;}});
    const session=createTrainingScreenSession(controller,{today:()=> '2026-12-25',
        clock:()=>({wallMs:asOf,timebaseId:'phase-duration',elapsedMs:0}),newId:()=> 'phase-duration-'+(++serial)});
    const read=await session.read();
    const renewal=await session.reviewNextBlock({workspaceRevision:read.workspaceRevision});
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify({reason:renewal.reason,detail:renewal.detail}));
    const dc=renewal.decisionContext;
    assert.equal(dc.planId,p.id);assert.equal(dc.planRevision,p.revision);assert.equal(dc.workspaceRevision,w.revision);
    assert.equal(dc.action,'review_maintain_structure');assert.deepEqual(dc.phaseSelection.duration,r.detail);
    assert.equal(renewal.mayAutoApply,false);assert.equal(writes,0);assert.deepEqual(w,before);
    console.log('M3E_COACH_REVIEWED_PHASE_DURATION',JSON.stringify({actualWorkouts:4,...r.detail,sourceBound:true,noWrites:true,mayAutoApply:false}));
});

test('premium what-if uses actual finite batch audits, never commits or returns an approval token',async()=>{
    const {construction:make,preferences,accept}=await import('./volume-experiment-pilot.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
    const made=await reviewPlanOperation(empty,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'premium-scenario',preferences,construction:make('editor',2),calendar:{},recordConstructionRecipe:true});
    assert.equal(made.status,'operation_review');const applied=await accept(empty,made);assert.equal(applied.status,'operation_applied_for_persistence');
    const w=applied.workspace,baseline=structuredClone(w),p=w.plans[0];let writes=0,reads=0;
    const store={read:async()=>{reads++;return structuredClone(w);},compareAndSwap:async()=>{writes++;return false;}};
    const session=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-16',
        clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'premium-scenario',elapsedMs:0}),newId:()=> 'premium-scenario-1'});
    const screen=await session.read();
    const outlookRequest={workspaceRevision:screen.workspaceRevision,planId:p.id,planRevision:p.revision,sessionId:screen.view.calendar.next.id};
    const outlook=await session.readTodayOutlook(outlookRequest);
    assert.equal(outlook.status,'today_outlook_ready',JSON.stringify(outlook));
    assert.equal(outlook.session.workingSets,8);assert.equal(outlook.session.exercises,2);
    assert.equal(outlook.session.auditedPlannedSeconds,p.weeks[0].audit.days[0].seconds);
    assert.equal(outlook.session.directMilliSets['direct.biceps'],4000);
    assert.equal(outlook.session.directMilliSets['direct.triceps'],4000);
    assert.equal(outlook.week.completedCalendarSessions,0);
    assert.equal(outlook.week.outstandingCalendarSessions,1);
    assert.equal(outlook.nextPlannedBlock,null);assert.equal(outlook.mayAutoApply,false);
    assert.equal(outlook.durationMeaning,'audited_plan_estimate_not_observed_duration');
    assert.notEqual((await session.readTodayOutlook({...outlookRequest,sessionId:'wrong'})).status,'today_outlook_ready');
    const tampered=structuredClone(w);tampered.plans[0].weeks[0].audit.ledgers.find(t=>t.id==='direct.biceps').actual+=1000;
    const {reviewTodayOutlook}=await import('./today-outlook.mjs');
    assert.notEqual(reviewTodayOutlook(tampered,{...outlookRequest,today:'2026-12-16'},EXERCISES).status,'today_outlook_ready');
    const wrongTime=structuredClone(w);wrongTime.plans[0].weeks[0].audit.days[0].seconds+=60;
    assert.notEqual(reviewTodayOutlook(wrongTime,{...outlookRequest,today:'2026-12-16'},EXERCISES).status,'today_outlook_ready');
    assert.equal(writes,0);assert.deepEqual(w,baseline);
    console.log('M3E_PREMIUM_TODAY_OUTLOOK',JSON.stringify({sets:outlook.session.workingSets,direct:outlook.session.directMilliSets,
        duration:outlook.session.auditedPlannedSeconds,completed:outlook.week.completedCalendarSessions,
        outstanding:outlook.week.outstandingCalendarSessions,staleRefused:true,tamperRefused:true,writes}));
    const steps=p.weeks.map(week=>({operation:'edit_program_rest',restEdit:{weekId:week.id,dayId:'upper',slotId:'upper:db_curl',restSeconds:105}}));
    const result=await session.readProgramScenario({workspaceRevision:screen.workspaceRevision,steps});
    assert.equal(result.status,'program_scenario_ready',JSON.stringify(result));assert.equal(result.weeks.length,2);
    assert.equal(result.evidence,'engine_reviewed_planned_audits');assert.equal(result.mayAutoApply,false);
    assert.equal(result.requiresFreshReview,true);assert.ok(!Object.hasOwn(result,'approvalFingerprint')&&!Object.hasOwn(result,'proposal'));
    assert.ok(result.weeks.every(x=>x.delta.workingSets===0&&x.delta.auditedPlannedSeconds===45&&
        Object.values(x.delta.directMilliSets).every(n=>n===0)));
    assert.equal(writes,0);assert.deepEqual(w,baseline);
    const invalid=await session.readProgramScenario({workspaceRevision:screen.workspaceRevision,steps:[{...steps[0],restEdit:{...steps[0].restEdit,restSeconds:999}}]});
    assert.notEqual(invalid.status,'program_scenario_ready');assert.equal(writes,0);
    const stale=await session.readProgramScenario({workspaceRevision:screen.workspaceRevision-1,steps});
    assert.notEqual(stale.status,'program_scenario_ready');
    const review=await session.reviewPlanSettings({workspaceRevision:screen.workspaceRevision,kind:'edit_program_batch',batchEdits:steps});
    assert.equal(review.status,'operation_review');assert.deepEqual(review.proposal.diff,result.changes);
    assert.ok(review.approvalFingerprint);assert.equal(writes,0);assert.deepEqual(w,baseline);
    let n=0;
    const changedController=createBrowserTrainingController({read:async()=>{
        const snapshot=structuredClone(w);if(++n===2)snapshot.history=[{id:'unrelated-reference'}];return snapshot;
    },compareAndSwap:async()=>{writes++;return false;}});
    const changed=await changedController.readProgramScenario({workspaceRevision:w.revision,planId:p.id,planRevision:p.revision,steps});
    assert.equal(changed.reason,'PROGRAM_SCENARIO_SOURCE_CHANGED');assert.equal(writes,0);
    // The passive Today read cannot block a navigation or another screen read.
    let release,entered;const held=new Promise(r=>{release=r;}),started=new Promise(r=>{entered=r;});
    const actual=createBrowserTrainingController(store);
    const delayed=createTrainingScreenSession({...actual,readTodayOutlook:async q=>{entered();await held;return actual.readTodayOutlook(q);}},
        {today:()=> '2026-12-16',clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'premium-delayed',elapsedMs:0}),newId:()=> 'premium-delayed-1'});
    await delayed.read();
    const passive=delayed.readTodayOutlook(outlookRequest);await started;
    const navigationRead=await delayed.read();release();
    assert.equal(navigationRead.status,'training_screen_ready');
    assert.equal((await passive).status,'today_outlook_ready');assert.equal(writes,0);
    console.log('M3E_PREMIUM_TODAY_NONBLOCKING',JSON.stringify({navigationReady:true,actualOutlookReady:true,writes}));
    console.log('M3E_PREMIUM_PROGRAM_SCENARIO',JSON.stringify({weeks:result.weeks.map(x=>({week:x.absoluteWeek,delta:x.delta})),sameActualReview:true,noApprovalToken:true,invalidRefused:true,staleRefused:true,writes}));
});
