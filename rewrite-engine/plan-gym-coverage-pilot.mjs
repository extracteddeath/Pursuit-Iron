// Actual constructed plan + reviewed gym registry; same pure local contract
// used by browser and future native callers, with no network dependency.
import {construction,preferences,accept,completeVolumeFixtureWorkout} from './volume-experiment-pilot.mjs';
import {reviewPlanOperation,fingerprint} from './plan-operations.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewPlanGymCoverage} from './gym-registry.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
const assert=(condition,message)=>{if(!condition)throw Error(message);};
export async function runPlanGymCoveragePilot(){
    const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
    const r=await reviewPlanOperation(empty,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:'p1',preferences,construction:construction('gymfit',2),calendar:{},recordConstructionRecipe:true});
    const made=await accept(empty,r);
    assert(made.status==='operation_applied_for_persistence','plan construction '+JSON.stringify(made));
    const base=await completeVolumeFixtureWorkout(made.workspace,'2026-12-01','gym-fit-finished');
    assert(base.finishedWorkouts.length===1&&base.coachingReceipts.length>0,'real completed predecessor');
    const historical=JSON.stringify([base.finishedWorkouts,base.coachingReceipts,base.history]);
    const stock=(id,inventory)=>({id,label:id,inventory});
    const movement=(exerciseId,id,stockId)=>({exerciseId,defaultId:id,variants:[{id,label:id,stockId,active:true,attachments:['none'],defaultAttachmentId:'none'}]});
    const gym=(id,stocks,movements)=>({id,label:id,active:true,equipment:['dumbbell','cable'],stocks,movements});
    const known=unit=>({kind:'exact',unit,loads:[10,20,30]});
    const gyms=[gym('home',[stock('db',known('lb')),stock('cable',known('lb'))],
        [movement('db_curl','A','db'),movement('overhead_cable_triceps','T','cable')]),
        gym('travel',[stock('deferred',{kind:'deferred',unit:null,scope:'travel:db',convention:'dumbbell_per_hand'})],
        [movement('db_curl','B','deferred')])];
    // A second, known-unit travel machine is a reviewable choice, not
    // permission to count the default's deferred dose as registered.
    gyms[1].stocks.push(stock('travel-known',known('kg')));
    gyms[1].movements[0].variants.push({id:'C',label:'Metric alternate',stockId:'travel-known',active:true,attachments:['none','handle'],defaultAttachmentId:'none'});
    gyms[1].movements[0].variants.push({id:'D',label:'Archived alternate',stockId:'travel-known',active:false,attachments:['none'],defaultAttachmentId:'none'});
    const change={operationId:'gym-fit-registry',expectedWorkspaceRevision:base.revision,expectedRegistryRevision:0,gyms,defaultGymId:'travel'};
    const review=await reviewGymRegistryUpdate(base,change);
    assert(review.status==='gym_registry_review','registry review '+JSON.stringify(review));
    const saved=await applyGymRegistryUpdate(base,{request:change,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
    assert(saved.status==='gym_registry_update_ready','registry save '+JSON.stringify(saved));
    const w=JSON.parse(JSON.stringify(saved.workspace)),p=w.plans[0],q={workspaceRevision:w.revision,planId:p.id,planRevision:p.revision,weekId:p.weeks[1].id};
    assert(JSON.stringify([w.finishedWorkouts,w.coachingReceipts,w.history])===historical,'historical receipt preservation');
    assert(reviewPlanGymCoverage(w,{...q,weekId:p.weeks[0].id}).status==='plan_gym_coverage_unresolved','completed week refusal');
    const before=JSON.stringify(w);let writes=0;
    const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{writes++;throw Error('Unexpected write');}});
    const result=await controller.readPlanGymCoverage(q),home=result.gyms?.find(g=>g.gymId==='home'),travel=result.gyms?.find(g=>g.gymId==='travel');
    assert(result.status==='plan_gym_coverage_ready'&&home?.dose.registered===8&&travel?.dose.confirm_loads===4&&travel.dose.setup_required===4,'coverage '+JSON.stringify(result));
    assert(travel.isDefault&&travel.days[0].rows.find(x=>x.exerciseId==='db_curl').setup.unit===null,'unknown unit');
    assert(result.requiresWorkoutReview&&result.loadTransfer==='REVIEW_SEPARATELY'&&!result.mayAutoApply,'review only');
    const alternate=travel.days[0].rows.find(x=>x.exerciseId==='db_curl').alternateSetups;
    assert(alternate.length===1&&alternate[0].state==='registered'&&alternate[0].setup.equipmentInstanceId==='C'&&alternate[0].setup.unit==='kg','exact alternate '+JSON.stringify(alternate));
    const attachments=travel.days[0].rows.find(x=>x.exerciseId==='db_curl').alternateAttachments;
    assert(attachments.length===1&&attachments[0].setup.equipmentInstanceId==='C'&&attachments[0].setup.attachmentId==='handle'&&attachments[0].state==='registered','exact attachment '+JSON.stringify(attachments));
    assert(travel.dose.registered===0&&travel.dose.confirm_loads===4,'no implicit selection');
    console.log('M3E_PLAN_GYM_ATTACHMENT_CHOICES',JSON.stringify({exact:true,defaultUnchanged:true,choices:attachments.length}));
    assert(JSON.stringify(reviewPlanGymCoverage(JSON.parse(before),q))===JSON.stringify(result),'cold exact');
    assert((await controller.readPlanGymCoverage({...q,workspaceRevision:q.workspaceRevision-1})).status==='plan_gym_coverage_unresolved','stale');
    assert(reviewPlanGymCoverage({...w,activeWorkout:{}},q).status==='plan_gym_coverage_unresolved','active');
    const changed=structuredClone(w);changed.plans[0].weeks[1].sessions[0].exercises[0].sets=0;
    assert(reviewPlanGymCoverage(changed,q).status==='plan_gym_coverage_unresolved','invalid dose');
    const positiveTamper=structuredClone(w);positiveTamper.plans[0].weeks[1].sessions[0].exercises[0].sets++;
    assert(reviewPlanGymCoverage(positiveTamper,q).reason==='PLAN_GYM_COVERAGE_DOSE_AUDIT_MISMATCH','positive dose tamper');
    console.log('M3E_PLAN_GYM_ALTERNATE_BINDINGS',JSON.stringify({registeredAlternate:'C',archivedRefused:true,defaultStillDeferred:true,positiveDoseTamperRefused:true,mayAutoApply:false}));
    let reads=0;
    const racing=createBrowserTrainingController({read:async()=>{reads++;const x=structuredClone(w);if(reads>1)x.history.push({changed:true});return x;},compareAndSwap:async()=>{throw Error('Unexpected write');}});
    assert((await racing.readPlanGymCoverage(q)).reason==='PLAN_GYM_COVERAGE_SOURCE_CHANGED','same revision changed');
    const session=createTrainingScreenSession(controller,{today:()=> '2026-12-16',
        clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'gym-fit-pilot',elapsedMs:0}),newId:()=> 'gym-fit-read-only'});
    const view=await session.read();
    assert(view.status==='training_screen_ready'&&view.selectedPlanId===p.id,'selected plan screen '+JSON.stringify(view.status));
    const screenCoverage=await session.readPlanGymCoverage({workspaceRevision:w.revision,weekId:q.weekId});
    assert(JSON.stringify(screenCoverage)===JSON.stringify(result),'screen/controller coverage equality');
    assert((await session.readPlanGymCoverage({workspaceRevision:w.revision-1,weekId:q.weekId})).reason==='PLAN_GYM_COVERAGE_VIEW_STALE_OR_ACTIVE','screen stale refusal');
    assert(JSON.stringify(w)===before&&writes===0,'read only');
    console.log('M3E_PLAN_GYM_SCREEN_CONTRACT',JSON.stringify({exact:true,staleRefused:true,writes}));
    return {home:home.dose,travel:travel.dose,unknownUnit:true,coldExact:true,staleRefused:true,activeRefused:true,invalidDoseRefused:true,sameRevisionChangeRefused:true,writes,source:await fingerprint(w)};
}
