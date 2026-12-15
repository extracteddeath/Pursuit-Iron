// DEVELOPMENT ONLY: exact existing acceptance journey; no production data.
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from '../percentage-prescription.mjs';
import {reviewTrainingMax} from '../training-max.mjs';
import {restoreWorkout} from '../session-runtime.mjs';
import {reviewPlanOperation,applyPlanOperation} from '../plan-operations.mjs';
import {initializeCalendar,calendarToday} from '../training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent,applyClockedScheduledTraining,reviewScheduledClockRecovery,verifySameWorkoutPercentageBasis} from '../scheduled-workout.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
function setup(scheme='531',tier='t1',second=false,blocks=scheme==='531'?2:1){
    const waveWeeks=scheme==='531'?4:3;
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:Array.from({length:blocks*waveWeeks},(_,i)=>{
            const blockId='s'+(Math.floor(i/waveWeeks)+1),week=i%waveWeeks+1;
            const protocol=compilePercentagePrescription({scheme,tier,blockId,week,weeks:waveWeeks,phase:'strength_accumulation'});
            return {id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:week,blockId,phase:'strength_accumulation',
                status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                    slotId:identity.slotId,exerciseId:identity.exerciseId,sets:protocol.rows.length,activeSeconds:35,setupSeconds:405,
                    prescription:{role:tier==='t2'?'secondary_strength':'primary_strength',reps:scheme==='531'?[1,5]:[Math.min(...protocol.rows.map(r=>r.reps)),Math.max(...protocol.rows.map(r=>r.reps))],rir:2,restSeconds:240,loadingMode:'external_load',
                        progressionMethod:'percentage',progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                        percentageProtocol:protocol}}]}]};
        })};
    if(second)for(const w of p.weeks){
        const base=w.sessions[0].exercises[0],protocol=compilePercentagePrescription({scheme,tier:'t2',blockId:w.blockId,week:w.weekInBlock,weeks:waveWeeks,phase:w.phase});
        w.sessions[0].exercises.push({...structuredClone(base),slotId:'upper:rdl',exerciseId:'rdl',sets:protocol.rows.length,
            prescription:{...structuredClone(base.prescription),role:'secondary_strength',reps:[Math.min(...protocol.rows.map(r=>r.reps)),Math.max(...protocol.rows.map(r=>r.reps))],percentageProtocol:protocol}});
    }
    const calendar=initializeCalendar(p);assert.equal(calendar.status,'calendar_ready',calendar.reason);
    p.calendar=calendar.calendar;
    return {revision:0,plans:[p]};
}
const initial={action:'initialize',identity,blockId:'s1',revision:'tm1',load:250,unit:'lb',asOf:Date.parse('2026-12-01T12:00Z')};
const advance={action:'advance',identity,blockId:'s2',predecessorBlockId:'s1',revision:'tm2',increment:5,unit:'lb',
    asOf:Date.parse('2026-12-28T12:00Z')};
const op=(w,trainingMax)=>({operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
    expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,trainingMax});
async function bind(w,request){
    const r=await reviewPlanOperation(w,op(w,request));assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
}
function start(w,i){
    const today=['2026-12-01','2026-12-08','2026-12-15','2026-12-22','2026-12-29'][i];
    const p=w.plans[0];
    return {expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
        sessionId:calendarToday(p,today).next.id,workoutId:'tm-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]};
}
function finish(w,req,extra,interrupted=false){
    const apply=(type,more={})=>{
        const s=w.activeWorkout,anchor=w.workoutClockAnchor;
        const command={expectedWorkspaceRevision:w.revision,today:req.today,
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...more}};
        const r=anchor?applyClockedScheduledTraining(w,{...command,clockSample:{wallMs:anchor.wallMs+1000,
            elapsedMs:anchor.elapsedMs+1000,timebaseId:anchor.timebaseId}},'event'):applyScheduledWorkoutEvent(w,command);
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    };
    for(const [i,row] of w.activeWorkout.rows.entries()){
        if(interrupted&&i===1){
            const s=w.activeWorkout,sample={wallMs:s.lastEventAt+10000,elapsedMs:1000,timebaseId:'new-boot'};
            const q=reviewScheduledClockRecovery(w,sample,'restart_remaining');
            assert.equal(q.status,'workout_clock_recovery_review');
            const result=applyClockedScheduledTraining(w,{expectedWorkspaceRevision:w.revision,today:req.today,clockSample:sample,
                event:{id:'recover',type:'recover_clock',workoutId:s.workoutId,expectedRevision:s.revision,at:q.at,
                    approved:true,recovery:q}},'event');
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        }
        apply('complete',{rowId:row.id,actual:{load:row.target.load,
            reps:row.target.reps+(row.position===3&&row.target.amrap?extra:0),rir:row.target.rir,unit:'lb'}});
    }
    apply('finish');return w;
}
async function run(extra,interruptWeek=-1,count=4){
    let w=await bind(setup(),initial);
    for(let i=0;i<count;i++){
        const req=start(w,i),s=startScheduledWorkout(w,req);
        assert.equal(s.status,'training_ready',JSON.stringify(s));w=finish(s.workspace,req,extra,i===interruptWeek);
    }
    return w;
}
export async function runStaleTrainingMaxJourney({stopAt}={}){
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('../gym-registry.mjs');
    const {createTrainingScreenSession}=await import('../browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('../browser-training-controller.mjs');
    const {fingerprint}=await import('../plan-operations.mjs');
    const {reviewStaleInitialTrainingMax}=await import('../training-max.mjs');
    let w=setup(),serial=0,elapsedMs=0;
    const gym={id:'g',label:'Gym',active:true,equipment:['barbell','bench','rack'],stocks:[{id:'stock',label:'Stock',inventory}],
        movements:[{exerciseId:identity.exerciseId,defaultId:'bar',variants:[{id:'bar',label:'Bar',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'stale-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const review=await reviewGymRegistryUpdate(w,q);assert.equal(review.status,'gym_registry_review');
    w=(await applyGymRegistryUpdate(w,{request:q,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}})).workspace;
    w=await bind(w,{...initial,asOf:Date.parse('2026-10-01T12:00Z')});
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const clock=()=>({timebaseId:'stale-review',elapsedMs,wallMs:initial.asOf+elapsedMs});
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',clock,newId:()=> 'stale-'+(++serial)});
    await screen.read();
    const start=await screen.reviewFreestyleStart({workspaceRevision:w.revision,choices:[{exerciseId:identity.exerciseId,gymId:'g',equipmentInstanceId:'bar',
        attachmentId:'none',targets:[{load:115,reps:5,rir:2,restSeconds:120,unit:'lb'}]}]});
    assert.equal(start.status,'freestyle_issuance_review',JSON.stringify(start));
    assert.equal((await screen.acceptFreestyleStart({accepted:true,review:start})).status,'training_ready');
    const row=w.activeWorkout.rows[0],source={workoutId:w.activeWorkout.workoutId,rowId:row.id};
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,
        actual:{load:115,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
    const request=()=>({blockId:'s1',identity,unit:'lb',expectedBasisRevision:'tm1',revision:'tm-review',asOf:clock().wallMs,
        trainingMaxPercent:85,discoverySource:source});
    assert.equal(reviewStaleInitialTrainingMax({workspace:w,plan:w.plans[0],request:request()}).reason,'STALE_MAX_EXACT_REVIEW_REQUIRED');
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    w=JSON.parse(JSON.stringify(w));const before=structuredClone(w);
    const r=reviewStaleInitialTrainingMax({workspace:w,plan:w.plans[0],request:request()});
    assert.equal(r.status,'stale_training_max_review',JSON.stringify(r));
    assert.equal(r.previousBasis.load,250);assert.equal(r.proposedLoad,120.55);
    assert.equal(r.daysSinceApproval,61);assert.equal(r.mayApply,false);assert.equal(r.mayAutoApply,false);
    assert.equal(r.forecasts.length,4);assert.deepEqual(w,before);
    if(stopAt==='replacement_boundary')return {schemaVersion:1,synthetic:true,scenario:'stale_tm',stage:stopAt,
        workspace:structuredClone(w),today:'2026-12-01',selectedPlanId:'p',clock:clock(),nextIdPrefix:'fixture-stale-tm-',
        workspaceFingerprint:await fingerprint(w),scopeId:JSON.stringify(['s1',identity.slotId,identity.exerciseId]),
        discoverySource:source,trainingMaxPercent:85,proposedLoad:r.proposedLoad};
    if(stopAt!==undefined)throw Error('Unknown stale max fixture stage');
    const corrupted=structuredClone(w);corrupted.coachingReceipts[0].sets[0].load=120;
    assert.equal(reviewStaleInitialTrainingMax({workspace:corrupted,plan:corrupted.plans[0],request:request()}).reason,'FRESH_COMPLETED_MAX_EVIDENCE_REQUIRED');
    assert.equal(reviewStaleInitialTrainingMax({workspace:w,plan:w.plans[0],request:{...request(),expectedBasisRevision:'wrong'}}).reason,'STALE_UNISSUED_INDIVIDUAL_BASIS_REQUIRED');
    const issued=startScheduledWorkout(w,{
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,planId:'p',workoutId:'stale-issued',
        sessionId:calendarToday(w.plans[0],'2026-12-01').next.id,today:'2026-12-01',issuedAt:Date.parse('2026-12-01T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]});
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    assert.equal(reviewStaleInitialTrainingMax({workspace:issued.workspace,plan:issued.workspace.plans[0],request:request()}).reason,'STALE_MAX_EXACT_REVIEW_REQUIRED');
    const scopeId=JSON.stringify(['s1',identity.slotId,identity.exerciseId]),args={workspaceRevision:w.revision,scopeId,gymId:'g',
        equipmentInstanceId:'bar',attachmentId:'none',mode:'replace_stale',discoverySource:source,trainingMaxPercent:85,load:120.55};
    const discovery=await screen.readPercentageDiscovery({...args,planId:'p'});
    assert.equal(discovery.status,'stale_training_max_review',JSON.stringify(discovery));
    const preview=await screen.reviewInitialPercentageBasis(args);
    assert.equal(preview.status,'operation_review',JSON.stringify(preview));assert.deepEqual(w,before);
    assert.equal((await screen.acceptPlanSettings({accepted:false,fingerprint:preview.approvalFingerprint})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    assert.deepEqual(w,before);
    const wrong=await screen.reviewInitialPercentageBasis({...args,load:125});assert.notEqual(wrong.status,'operation_review');
    const accepted=await screen.reviewInitialPercentageBasis(args);assert.equal(accepted.status,'operation_review',JSON.stringify(accepted));
    const applied=await screen.acceptPlanSettings({accepted:true,fingerprint:accepted.approvalFingerprint});
    assert.equal(applied.status,'transaction_committed',JSON.stringify(applied));
    assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    assert.deepEqual(w.plans[0].weeks,before.plans[0].weeks);assert.deepEqual(w.plans[0].calendar,before.plans[0].calendar);
    const replacement=w.plans[0].trainingMaxBases[0];
    assert.equal(replacement.load,120.55);assert.deepEqual(replacement.staleReplacement,[{revision:'tm1',load:250,approvedAt:Date.parse('2026-10-01T12:00Z')}]);
    const cold=JSON.parse(JSON.stringify(w)),next=startScheduledWorkout(cold,globalStart(cold));
    assert.equal(next.status,'training_ready',JSON.stringify(next));assert.deepEqual(next.workspace.activeWorkout.rows.map(r=>r.target.load),[75,90,100]);
    const damaged=structuredClone(cold);damaged.coachingReceipts[0].sets[0].load=120;
    assert.equal(startScheduledWorkout(damaged,globalStart(damaged)).reason,'INITIAL_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED');
    console.log('M3E_STALE_INITIAL_TRAINING_MAX_REPLACEMENT',JSON.stringify({previous:250,replaced:120.55,actualSource:true,exactConsent:true,coldIssuance:true,corruptionRefused:true,priorBasisRetained:true,historyUnchanged:true}));
    function globalStart(x){return {expectedWorkspaceRevision:x.revision,expectedPlanRevision:x.plans[0].revision,planId:'p',workoutId:'replacement-start',
        sessionId:calendarToday(x.plans[0],'2026-12-01').next.id,today:'2026-12-01',issuedAt:Date.parse('2026-12-01T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]};}
    console.log('M3E_STALE_INITIAL_TRAINING_MAX_REVIEW',JSON.stringify({previous:250,proposed:120.55,days:61,actualCompletedSource:true,immutable:true,corruptRefused:true,readOnly:true}));
}
