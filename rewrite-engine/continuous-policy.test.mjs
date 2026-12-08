import {planWeekHistory,validatePlanHistory} from './continuous-history.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint,validateWorkspace} from './plan-operations.mjs';
import {commitPlanReview,undoPlanCommit} from './plan-transactions.mjs';
const preferences={split:'upper_lower',focus:['triceps']};
const config=(preset='guided',overrides={})=>continuousPreset(preset,overrides).configuration;
const construction=(id='h1',sets=3,phase='hypertrophy_accumulation')=>({
    kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',
        catalog:EXERCISES,equipment:['cable'],excludedExerciseIds:[],allowBodyweight:false,
        athleteDoseBounds:[{id:'direct.triceps',min:sets*1000,preferred:sets*1000,max:sets*1000,weight:3}],
        phases:[{id,phase,weeks:2,doseCurve:{entryPermille:1000,exitPermille:1000},
            days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
            visits:[{id:'upper:extension',exerciseId:'overhead_cable_triceps',dayId:'upper',
                requiredSets:sets,minimumVisitSets:sets,maximumSets:sets,setupSeconds:45,
                activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
            minimumWorkingSets:sets,maximumWorkingSets:sets,minimumPreviousSetRatioPermille:0,
            maximumPreviousSetRatioPermille:null,minimumPreviousDoseRatios:[{id:'direct.triceps',permille:700}]}]}});
const empty=()=>({revision:0,plans:[],history:[{id:'history-1'}]});
const accept=(w,r)=>applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
async function make(preset='guided'){
    const w=empty(),r=await reviewPlanOperation(w,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:config(preset),
        construction:construction()});
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence');
    return applied.workspace;
}
const update=(w,op,more={})=>({operation:op,expectedWorkspaceRevision:w.revision,
    sourcePlanId:'p1',expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',...more});
const advance=(w,more={})=>update(w,'advance_continuous',{predecessorWeekId:w.plans[0].weeks.at(-1).id,
    construction:construction('h2'),...more});
const completed=w=>{for(const x of w.plans[0].weeks)x.status='completed';return w;};
test('both presets use one plan shape with independent permissions',()=>{
    const guided=config(),coach=config('auto_coach',{volume:false});
    assert.equal(guided.kind,coach.kind);
    assert.ok(Object.values(guided.permissions).every(v=>v===false));
    assert.equal(coach.permissions.volume,false);
    assert.equal(coach.permissions.phase,true);
    assert.equal(coach.permissions.split,false);
    assert.equal(coach.permissions.frequency,false);
    assert.equal(continuousPreset('guided',{unknown:true}).reason,'INVALID_COACH_PERMISSIONS');
});
test('continuous renewal uses completed boundary and appends exact reviewed weeks without changing history',async()=>{
    const w=await make();
    assert.equal((await reviewPlanOperation(w,advance(w))).reason,'COMPLETED_CONTINUOUS_BOUNDARY_REQUIRED');
    completed(w);const before=structuredClone(w);
    const r=await reviewPlanOperation(w,advance(w));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.deepEqual(r.proposal.plan.weeks.slice(0,2),w.plans[0].weeks);
    assert.deepEqual(r.proposal.plan.weeks.map(x=>x.absoluteWeek),[1,2,3,4]);
    assert.equal(r.proposal.plan.weeks[2].doseContinuity[0].previous,3000);
    const applied=await accept(w,r);
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    assert.deepEqual(w,before);assert.deepEqual(applied.workspace.history,w.history);
    assert.equal((await accept(applied.workspace,r)).reason,'STALE_REVIEW');
});
test('guided prevents delegated volume changes while Auto Coach permits a review, not automatic application',async()=>{
    const w=completed(await make());
    let r=await reviewPlanOperation(w,advance(w,{construction:construction('h2',4)}));
    assert.equal(r.reason,'COACH_PERMISSION_REQUIRED');assert.equal(r.detail.permission,'volume');
    r=await reviewPlanOperation(w,advance(w,{construction:construction('h2',4),userDirectedChanges:['volume']}));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.equal(r.proposal.transition.changes[0].authority,'user_directed');
    const coach=completed(await make('auto_coach'));
    r=await reviewPlanOperation(coach,advance(coach,{construction:construction('h2',4)}));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.equal(r.proposal.transition.changes[0].authority,'coach_permission');
    assert.equal(r.mayAutoApply,false);
    assert.equal(r.proposal.transition.observedAdaptationCertified,false);
});
test('predecessor continuity recomputes actual executable source dose rather than cached totals',async()=>{
    const w=completed(await make('auto_coach'));
    w.plans[0].weeks[1].sessions[0].exercises[0].sets=5;
    const r=await reviewPlanOperation(w,advance(w,{construction:construction('h2',3)}));
    assert.equal(r.reason,'CONSTRUCTION_UNRESOLVED');
    assert.equal(r.detail.reason,'DOSE_CONTINUITY_CONFLICT');
    assert.equal(r.detail.detail.previous,5000);
});
test('legacy Endless migration and preset switching change metadata only',async()=>{
    const w=await make();const p=w.plans[0];
    delete p.continuous;p.legacyContinuousMode='endless';p.legacySettings={custom:'preserve'};
    p.weeks[0].status='issued';
    const incorrect=await reviewPlanOperation(w,update(w,'migrate_continuous',{configuration:config('auto_coach')}));
    assert.equal(incorrect.reason,'CONTINUOUS_CONFIGURATION_REQUIRED');
    const r=await reviewPlanOperation(w,update(w,'migrate_continuous',{configuration:config()}));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const migrated=(await accept(w,r)).workspace;
    assert.deepEqual(migrated.plans[0].weeks,p.weeks);
    assert.deepEqual(migrated.plans[0].legacySettings,p.legacySettings);
    assert.equal(migrated.plans[0].id,p.id);
    const switched=await reviewPlanOperation(migrated,update(migrated,'configure_continuous',{configuration:config('auto_coach')}));
    assert.equal(switched.status,'operation_review');
    const next=(await accept(migrated,switched)).workspace;
    assert.deepEqual(next.plans[0].weeks,p.weeks);
    assert.equal(next.plans[0].continuous.preset,'auto_coach');
});

test('continuous training crosses 104 weeks repeatedly without losing or renumbering history',async()=>{
    const w=empty(),initial=construction('long-start');
    initial.input.phases[0].weeks=100;
    const r=await reviewPlanOperation(w,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:config('auto_coach'),
        construction:initial});
    assert.equal(r.status,'operation_review',JSON.stringify(r.detail));
    let current=completed((await accept(w,r)).workspace);
    const first=structuredClone(current.plans[0].weeks);
    const c=construction('next-six');c.input.phases[0].weeks=6;
    const next=await reviewPlanOperation(current,advance(current,{construction:c}));
    assert.equal(next.status,'operation_review',JSON.stringify(next.detail));
    assert.equal(next.proposal.plan.weeks.length,6);
    assert.equal(next.proposal.plan.weeks[0].absoluteWeek,101);
    assert.deepEqual(next.proposal.plan.archivedBlocks[0].weeks,first);
    assert.deepEqual(next.proposal.transition.archive,{archivedThisAppend:[{blockId:'long-start',
        firstWeek:1,lastWeek:100}],totalWeeks:106});
    current=completed((await accept(current,next)).workspace);
    const all=structuredClone(planWeekHistory(current.plans[0]));
    const further=construction('third');further.input.phases[0].weeks=104;
    const renewal=await reviewPlanOperation(current,advance(current,{construction:further}));
    assert.equal(renewal.status,'operation_review',JSON.stringify(renewal.detail));
    const applied=await accept(current,renewal);
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    const p=applied.workspace.plans[0];
    assert.equal(p.weeks.length,104);assert.equal(p.weeks[0].absoluteWeek,107);
    assert.equal(p.weeks.at(-1).absoluteWeek,210);
    assert.deepEqual(planWeekHistory(p).slice(0,106),all);
    assert.equal(p.archivedBlocks.length,2);assert.ok(validatePlanHistory(p));
    assert.deepEqual(applied.workspace.history,w.history);
    assert.equal(new Set(planWeekHistory(p).map(x=>x.id)).size,210);
    const duplicateBlock=await reviewPlanOperation(completed(applied.workspace),
        advance(applied.workspace,{construction:construction('long-start')}));
    assert.equal(duplicateBlock.reason,'CONTINUOUS_BLOCK_ID_CONFLICT');
    const corrupted=structuredClone(p);corrupted.archivedBlocks[0].weeks[0].status='issued';
    assert.equal(validatePlanHistory(corrupted),false);
    const configured=await reviewPlanOperation(applied.workspace,update(applied.workspace,'configure_continuous',
        {configuration:config('guided')}));
    assert.equal(configured.status,'operation_review');
    assert.deepEqual(configured.proposal.plan.archivedBlocks,p.archivedBlocks);
});


test('authorized optional pairs carry into a continuous renewal without touching completed history',async()=>{
    const paired=id=>{
        const c=construction(id);c.preferences={...preferences,allowSupersets:true};c.input.allowSupersets=true;
        c.input.equipment.push('dumbbell');
        c.input.athleteDoseBounds.push({id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3});
        const phase=c.input.phases[0];phase.visits.push({...phase.visits[0],id:'upper:curl',exerciseId:'db_curl'});
        phase.minimumWorkingSets=phase.maximumWorkingSets=6;return c;
    };
    const w=empty(),c=paired('h1');
    const created=await reviewPlanOperation(w,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences:c.preferences,configuration:config('auto_coach'),construction:c});
    assert.equal(created.status,'operation_review',JSON.stringify(created));
    const applied=await accept(w,created);assert.equal(applied.status,'operation_applied_for_persistence');
    const existing=completed(applied.workspace),before=structuredClone(existing);
    const r=await reviewPlanOperation(existing,advance(existing,{construction:paired('h2')}));
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.deepEqual(r.proposal.plan.weeks.slice(0,2),before.plans[0].weeks);
    const advisory=r.proposal.transition.supersetAdvisory;
    assert.equal(advisory.auditedTimeCreditSeconds,0);
    assert.deepEqual(advisory.weeks.map(x=>x.absoluteWeek),[3,4]);
    assert.ok(advisory.weeks.every(x=>x.sessions[0].pairs.length===1));
    assert.equal((await accept(existing,r)).status,'operation_applied_for_persistence');
    assert.deepEqual(existing,before);
});

 test('future limit draft is a reviewed durable metadata transaction and cannot change present programming',async()=>{
    const initial=empty(),r=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:config('auto_coach'),
        construction:construction(),recordConstructionRecipe:true});
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const w=(await accept(initial,r)).workspace,before=structuredClone(w);
    const draftRequest=update(w,'configure_future_intent',{futureIntent:{action:'save_draft',minutes:60,barbellCap:2}});
    const review=await reviewPlanOperation(w,draftRequest);
    assert.equal(review.status,'operation_review',JSON.stringify(review));
    assert.equal(review.proposal.transition.mayAffectRenewal,false);
    assert.deepEqual(review.proposal.plan.futureBlockIntent.before,{minutes:30,barbellCap:0});
    assert.deepEqual(review.proposal.plan.futureBlockIntent.proposed,{minutes:60,barbellCap:2});
    assert.deepEqual(w,before);
    assert.deepEqual(review.proposal.plan.weeks,w.plans[0].weeks);
    assert.deepEqual(review.proposal.plan.preferences,w.plans[0].preferences);
    assert.deepEqual(review.proposal.plan.constructionRecipe,w.plans[0].constructionRecipe);
    const forged=structuredClone(review);forged.proposal.plan.weeks[0].sessions[0].exercises[0].sets=1;
    forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await accept(w,forged)).reason,'FUTURE_INTENT_REVIEW_CHANGED');
    const cap=await reviewPlanOperation(w,{...draftRequest,futureIntent:{action:'save_draft',maxVisits:3}});
    assert.equal(cap.status,'operation_review',JSON.stringify(cap));
    assert.deepEqual(cap.proposal.plan.futureBlockIntent.before,{maxVisits:4});
    assert.deepEqual(cap.proposal.plan.futureBlockIntent.proposed,{maxVisits:3});
    assert.deepEqual(cap.proposal.plan.weeks,w.plans[0].weeks);
    for(const value of [0,13,2.5,'3',null])assert.equal((await reviewPlanOperation(w,{...draftRequest,futureIntent:{action:'save_draft',maxVisits:value}})).reason,'INVALID_FUTURE_INTENT_VALUE');
    const unsupported=await reviewPlanOperation(w,{...draftRequest,futureIntent:{action:'save_draft',split:'ppl'}});
    assert.equal(unsupported.reason,'UNSUPPORTED_FUTURE_INTENT_FIELD');
    const stale={...w,revision:w.revision+1};assert.equal((await accept(stale,review)).reason,'STALE_REVIEW');
    let saved=structuredClone(w);
    const store={read:async()=>structuredClone(saved),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved))return false;
        saved=structuredClone(next);return true;
    }};
    const committed=await commitPlanReview(store,review,{accepted:true,fingerprint:review.approvalFingerprint},'future-draft');
    assert.equal(committed.status,'transaction_committed',JSON.stringify(committed));
    assert.equal(validateWorkspace(saved),true);
    assert.deepEqual(saved.plans[0].weeks,w.plans[0].weeks);
    const discard=await reviewPlanOperation(saved,update(saved,'configure_future_intent',{futureIntent:{action:'discard_draft'}}));
    assert.equal(discard.status,'operation_review');
    assert.equal(discard.proposal.plan.futureBlockIntent,undefined);
    const removed=await commitPlanReview(store,discard,{accepted:true,fingerprint:discard.approvalFingerprint},'discard-draft');
    assert.equal(removed.status,'transaction_committed');
    assert.equal(saved.plans[0].futureBlockIntent,undefined);
    const undone=await undoPlanCommit(store,{operationId:'discard-draft',undoId:'undo-draft-discard',accepted:true,expectedWorkspaceRevision:saved.revision});
    assert.equal(undone.status,'transaction_undone');
    assert.deepEqual(saved.plans[0].futureBlockIntent,review.proposal.plan.futureBlockIntent);
    assert.deepEqual(saved.plans[0].weeks,w.plans[0].weeks);
    assert.deepEqual(saved.history,w.history);
});

test('future exercise eligibility draft validates exact catalog and boolean intent without editing current work',async()=>{
    const initial=empty(),created=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:config('auto_coach'),construction:construction(),recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review');
    const w=(await accept(initial,created)).workspace,before=structuredClone(w);
    const q=update(w,'configure_future_intent',{futureIntent:{action:'save_draft',allowBodyweight:true,excludedExerciseIds:['back_squat']}});
    const r=await reviewPlanOperation(w,q);assert.equal(r.status,'operation_review',JSON.stringify(r));
    assert.deepEqual(r.proposal.plan.futureBlockIntent.before,{allowBodyweight:false,excludedExerciseIds:[]});
    assert.deepEqual(r.proposal.plan.futureBlockIntent.proposed,{allowBodyweight:true,excludedExerciseIds:['back_squat']});
    assert.deepEqual(r.proposal.plan.weeks,w.plans[0].weeks);assert.deepEqual(r.proposal.plan.preferences,w.plans[0].preferences);
    assert.deepEqual(w,before);
    for(const invalid of ['true',1,null])assert.equal((await reviewPlanOperation(w,{...q,futureIntent:{action:'save_draft',allowBodyweight:invalid}})).reason,'INVALID_FUTURE_INTENT_VALUE');
    assert.equal((await reviewPlanOperation(w,{...q,futureIntent:{action:'save_draft',excludedExerciseIds:['unknown-exercise']}})).reason,'FUTURE_INTENT_UNKNOWN_EXERCISE');
    assert.equal((await reviewPlanOperation(w,{...q,futureIntent:{action:'save_draft',excludedExerciseIds:['back_squat','back_squat']}})).reason,'INVALID_FUTURE_INTENT_VALUE');
    const applied=await accept(w,r);assert.equal(applied.status,'operation_applied_for_persistence');assert.ok(validateWorkspace(applied.workspace));
    assert.deepEqual(applied.workspace.history,w.history);
});
