// DEVELOPMENT ONLY: registered stock, actual completed protocol workouts and exact reviewed max scopes.
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from '../percentage-prescription.mjs';
import {initializeCalendar,calendarToday} from '../training-calendar.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint} from '../plan-operations.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate} from '../gym-registry.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from '../scheduled-workout.mjs';
import {createTrainingScreenSession} from '../browser-training-screen.mjs';
import {createBrowserTrainingController} from '../browser-training-controller.mjs';
import {restoreWorkout} from '../session-runtime.mjs';
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
const exerciseId='barbell_bench',gymId='g',equipmentInstanceId='bar',attachmentId='none';
const physical={gymId,equipmentInstanceId,attachmentId};
const dates=['2026-12-01','2026-12-03','2026-12-08','2026-12-10','2026-12-15','2026-12-17','2026-12-22','2026-12-24'];
function setup(shared){
    const days=shared?['main','supplemental']:['upper'],prefix=shared?'b':'s',scheme=shared?'531beg':'531';
    const identities=days.map(day=>({exerciseId,slotId:day+':bench',...physical}));
    const plan={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:Array.from({length:8},(_,i)=>{
            const blockId=prefix+(i<4?1:2),week=i%4+1;
            return {id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:week,blockId,phase:'strength_accumulation',
                status:'planned',protectedSlotIds:[],sessions:days.map((day,j)=>{
                    const protocol=compilePercentagePrescription({scheme,tier:j?'t2':'t1',blockId,week,weeks:4,phase:'strength_accumulation'});
                    return {dayId:day,exercises:[{slotId:identities[j].slotId,exerciseId,sets:protocol.rows.length,activeSeconds:35,setupSeconds:405,
                        prescription:{role:j?'secondary_strength':'primary_strength',reps:shared?[5,5]:[1,5],rir:shared?3:2,restSeconds:240,
                            loadingMode:'external_load',progressionMethod:'percentage',progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                            percentageProtocol:protocol}}]};
                })};
        })};
    const calendar=initializeCalendar(plan);assert.equal(calendar.status,'calendar_ready');
    plan.calendar=calendar.calendar;
    return {workspace:{revision:0,plans:[plan]},identities,prefix};
}
export async function runMaxFractionJourney(stage){
    assert.ok(['individual_renewal','linked_renewal','shared_initialize'].includes(stage));
    const shared=stage!=='individual_renewal',discovery=stage==='shared_initialize';
    const {workspace,identities,prefix}=setup(shared);
    let w=workspace,serial=0,elapsedMs=0;
    const gym={id:gymId,label:'Synthetic acceptance gym',active:true,equipment:['barbell','bench','rack'],
        stocks:[{id:'stock',label:'Stock',inventory}],movements:[{exerciseId,defaultId:equipmentInstanceId,
            variants:[{id:equipmentInstanceId,label:'Barbell',active:true,stockId:'stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
    const request={operationId:'fraction-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:gymId,gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,request);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    const saved=await applyGymRegistryUpdate(w,{request,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});
    assert.equal(saved.status,'gym_registry_update_ready');w=saved.workspace;
    const today=discovery?dates[0]:'2026-12-29',at=Date.parse(today+'T15:00Z');
    const clock=()=>({timebaseId:'fraction-fixture',wallMs:at+elapsedMs,elapsedMs});
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>today,clock,newId:()=> 'fraction-'+(++serial)});
    let discoverySource;
    if(discovery){
        await screen.read();
        const start=await screen.reviewFreestyleStart({workspaceRevision:w.revision,choices:[{exerciseId,...physical,
            targets:[{load:185,reps:5,rir:2,restSeconds:120,unit:'lb'}]}]});
        assert.equal(start.status,'freestyle_issuance_review',JSON.stringify(start));
        assert.equal((await screen.acceptFreestyleStart({accepted:true,review:start})).status,'training_ready');
        const row=w.activeWorkout.rows[0];discoverySource={workoutId:w.activeWorkout.workoutId,rowId:row.id};
        elapsedMs+=1000;
        assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,
            actual:{load:185,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
        elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    }else{
        const trainingMax={action:'initialize',blockId:prefix+'1',revision:'fraction-initial',load:250,unit:'lb',
            asOf:Date.parse(dates[0]+'T12:00Z'),...(shared?{groupKind:'531beg-fsl-v1',groupIdentities:identities}:{identity:identities[0]})};
        const q={operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',expectedWorkspaceRevision:w.revision,
            expectedPlanRevision:w.plans[0].revision,trainingMax};
        const r=await reviewPlanOperation(w,q);assert.equal(r.status,'operation_review',JSON.stringify(r));
        const applied=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
        assert.equal(applied.status,'operation_applied_for_persistence');w=applied.workspace;
        for(let i=0;i<(shared?8:4);i++){
            const date=dates[shared?i:i*2],p=w.plans[0],identity=identities[shared?i%2:0];
            const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
                planId:p.id,sessionId:calendarToday(p,date).next.id,workoutId:'fraction-source-'+i,today:date,issuedAt:Date.parse(date+'T15:00Z'),
                equipment:[{slotId:identity.slotId,...physical,inventory}]});
            assert.equal(start.status,'training_ready',JSON.stringify(start).slice(0,4000));w=start.workspace;
            const act=(type,extra={})=>{
                const a=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,event:{
                    id:'event-'+a.revision,type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,3000));w=result.workspace;
            };
            for(const row of w.activeWorkout.rows)act('complete',{rowId:row.id,actual:{load:row.target.load,unit:'lb',rir:row.target.rir,
                reps:row.target.reps+(shared?(i<6?(i%2===0?4:2):0):(row.position===3&&row.target.amrap?4:0))}});
            act('finish');
        }
    }
    w=JSON.parse(JSON.stringify(w));const original=structuredClone(w);
    assert.equal(w.finishedWorkouts.length,discovery?1:shared?8:4);
    for(const workout of w.finishedWorkouts)assert.deepEqual(restoreWorkout(workout).state,workout);
    const mounted=await screen.read();assert.equal(mounted.status,'training_screen_ready');
    const options=await screen.readInitialPercentageOptions({workspaceRevision:w.revision});
    assert.equal(options.status,'initial_percentage_options_ready',JSON.stringify(options).slice(0,3000));
    const mode=discovery?'shared_initialize':shared?'shared_advance':'advance';
    const scopes=options[discovery?'sharedInitialScopes':shared?'sharedAdvanceScopes':'advanceScopes'];
    const scope=scopes.find(s=>s.blockId===prefix+(discovery?1:2)&&s.exerciseId===exerciseId);
    assert.ok(scope,JSON.stringify(options).slice(0,4000));assert.ok(scope.bindings.some(b=>b.gymId===gymId&&b.equipmentInstanceId===equipmentInstanceId));
    const args={workspaceRevision:w.revision,scopeId:scope.id,...physical,mode,...(discovery?{discoverySource}:{})};
    const values=[];
    for(const trainingMaxPercent of [85,90]){
        let load=5;
        if(discovery){
            const found=await screen.readPercentageDiscovery({...args,planId:'p',trainingMaxPercent});
            assert.equal(found.status,'percentage_discovery_review',JSON.stringify(found));load=found.proposedLoad;
        }
        const review=await screen.reviewInitialPercentageBasis({...args,trainingMaxPercent,load});
        assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3000));
        values.push(review.initialPercentageForecast.basis.load);
        assert.deepEqual(w,original);
    }
    assert.deepEqual(values,discovery?[193.94,205.35]:shared?[255,255]:[250,255]);
    return {schemaVersion:1,synthetic:true,scenario:'max_fraction',stage,workspace:w,today,selectedPlanId:'p',
        clock:clock(),nextIdPrefix:'fixture-max-fraction-'+stage+'-',workspaceFingerprint:await fingerprint(w),
        scopeId:scope.id,mode,...physical,...(discovery?{discoverySource}:{increment:5}),expectedLoads:values};
}
