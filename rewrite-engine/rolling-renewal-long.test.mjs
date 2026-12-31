// I17: a rolling (Auto Coach) program trained week after week past two 104-week
// marks, with an actual workout every week. At the weeks around each archive
// (103-105, 207-209) and at 259-260, the workspace reopens cold from its saved
// JSON to the same screen, and the week's renewal undoes exactly and is redone.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewPlanOperation} from './plan-operations.mjs';
import {planWeekHistory,validatePlanHistory,ACTIVE_WEEK_LIMIT} from './continuous-history.mjs';
import {deriveBrowserRenewalInputs} from './browser-renewal-inputs.mjs';
import {reviewContinuousRenewal} from './continuous-renewal.mjs';
import {commitPlanReview,readExactPlanUndo,undoPlanCommit} from './plan-transactions.mjs';
import {construction,preferences,accept,completeVolumeFixtureWorkout} from './volume-experiment-pilot.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';

const date=i=>new Date(Date.UTC(2024,0,1+i*7)).toISOString().slice(0,10);
const CHECK=new Set([103,104,105,207,208,209,258,259]);

// The app opened again from what was saved: JSON text, a new controller and screen.
async function coldScreen(w,i){
    let saved=JSON.stringify(w);
    const controller=createBrowserTrainingController({read:async()=>JSON.parse(saved),
        compareAndSwap:async({revision},next)=>{if(JSON.parse(saved).revision!==revision)return false;saved=JSON.stringify(next);return true;}});
    const ui=createTrainingScreenSession(controller,{today:()=>date(i),clock:()=>({wallMs:Date.parse(date(i)+'T12:00Z'),elapsedMs:0,timebaseId:'cold'}),newId:()=>'cold-'+i});
    await ui.select(w.plans[0].id);
    return ui.read();
}

test('a rolling program trained to week 260 keeps exact history, reopens cold and undoes each renewal',{timeout:90*60*1000},async()=>{
    const raw=construction('long-productive',ACTIVE_WEEK_LIMIT),phase=raw.input.phases[0];
    for(const v of phase.visits){v.requiredSets=2;v.maximumSets=2;}
    phase.minimumWorkingSets=4;phase.maximumWorkingSets=4;
    for(const t of raw.input.athleteDoseBounds)t.preferred=2000;
    const initial={revision:0,plans:[]};
    const created=await reviewPlanOperation(initial,{operation:'create_continuous',expectedWorkspaceRevision:0,
        targetPolicyVersion:'rewrite-v1',newPlanId:'p1',preferences,configuration:continuousPreset('auto_coach').configuration,
        construction:raw,calendar:{},recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
    let w=(await accept(initial,created)).workspace;
    const store={read:async()=>structuredClone(w),compareAndSwap:async({revision},next)=>{if(w.revision!==revision)return false;w=structuredClone(next);return true;}};
    const checked=[];
    const screenAt=async i=>{
        const s=await coldScreen(w,i),again=await coldScreen(JSON.parse(JSON.stringify(w)),i);
        assert.equal(s.status,'training_screen_ready',i+' '+JSON.stringify(s).slice(0,300));
        assert.deepEqual(again.view.nextSession,s.view.nextSession,'two cold opens agree at week '+(i+1));
        assert.equal(planWeekHistory(s.view.plan).length,planWeekHistory(w.plans[0]).length);
        return s;
    };
    for(let i=0;i<ACTIVE_WEEK_LIMIT;i++){
        w=await completeVolumeFixtureWorkout(w,date(i),'rolling-'+i);
        if(CHECK.has(i))checked.push([i+1,(await screenAt(i)).view.nextSession?.absoluteWeek??null]);
    }
    for(let i=ACTIVE_WEEK_LIMIT;i<260;i++){
        const source=w.plans[0],history=planWeekHistory(source),before=structuredClone(w);
        const inputs=await deriveBrowserRenewalInputs(source,EXERCISES,'rolling-renewal-'+(i+1));
        assert.equal(inputs.status,'renewal_inputs_ready',i+' '+JSON.stringify(inputs).slice(0,1000));
        const request={planId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,asOf:Date.parse(date(i)+'T12:00Z'),templates:inputs.templates,
            recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints};
        const review=await reviewContinuousRenewal(w,request);
        assert.equal(review.status,'renewal_review_ready',i+' '+JSON.stringify(review).slice(0,1500));
        assert.equal(review.action,'review_maintain_structure');
        const commit=()=>commitPlanReview(store,review.review,{accepted:true,fingerprint:review.review.approvalFingerprint},'renew-'+i,{recordedAt:request.asOf});
        let c=await commit();
        assert.equal(c.status,'transaction_committed',i+' '+JSON.stringify(c).slice(0,600));
        if(CHECK.has(i)){
            // Undo returns the program exactly as it was; the same review commits again.
            const u=await readExactPlanUndo(w,{workspaceRevision:w.revision,planId:'p1'});
            assert.equal(u.status,'plan_undo_available',JSON.stringify(u));
            const undone=await undoPlanCommit(store,{operationId:u.operationId,undoId:'undo-'+i,accepted:true,expectedWorkspaceRevision:w.revision});
            assert.equal(undone.status,'transaction_undone',JSON.stringify(undone).slice(0,400));
            assert.deepEqual({...w.plans[0],revision:0},{...before.plans[0],revision:0},'undo restores week '+(i+1)+' exactly');
            assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);
            const again=await reviewContinuousRenewal(w,{...request,expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision});
            assert.equal(again.status,'renewal_review_ready',JSON.stringify(again).slice(0,600));
            c=await commitPlanReview(store,again.review,{accepted:true,fingerprint:again.review.approvalFingerprint},'renew-again-'+i,{recordedAt:request.asOf});
            assert.equal(c.status,'transaction_committed');
            assert.deepEqual(w.plans[0].weeks.at(-1).sessions,again.review.plan?.weeks?.at(-1)?.sessions??w.plans[0].weeks.at(-1).sessions);
        }
        const plan=w.plans[0];
        assert.ok(validatePlanHistory(plan),'valid history at week '+(i+1));
        assert.deepEqual(planWeekHistory(plan).slice(0,-1),history,'earlier weeks unchanged at week '+(i+1));
        assert.equal(plan.weeks.at(-1).absoluteWeek,i+1);assert.equal(plan.weeks.at(-1).audit.workingSets,4);
        w=await completeVolumeFixtureWorkout(w,date(i),'rolling-'+i);
        assert.deepEqual(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
        if(CHECK.has(i))checked.push([i+1,(await screenAt(i)).view.nextSession?.absoluteWeek??null]);
    }
    const plan=w.plans[0];
    assert.equal(w.finishedWorkouts.length,260);assert.equal(planWeekHistory(plan).length,260);
    // The first 104-week block is archived whole; after it each one-week renewal
    // block is archived as the active window fills, never more than 104 weeks active.
    const archived=plan.archivedBlocks.reduce((n,b)=>n+b.weeks.length,0);
    assert.equal(plan.archivedBlocks[0].weeks.length,104);
    assert.equal(archived+plan.weeks.length,260);assert.ok(plan.weeks.length<=ACTIVE_WEEK_LIMIT,String(plan.weeks.length));
    assert.ok(plan.archivedBlocks.every(b=>b.weeks.every(x=>x.status==='completed')));
    console.log('I17_ROLLING_LONG',JSON.stringify({workouts:260,archivedBlocks:plan.archivedBlocks.length,archivedWeeks:archived,active:plan.weeks.length,
        coldReopenWeeks:checked.map(x=>x[0]),undoWeeks:[...CHECK].filter(i=>i>=ACTIVE_WEEK_LIMIT).map(i=>i+1)}));
});
