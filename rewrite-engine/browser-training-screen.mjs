// UI command adapter. No programming, progression, timer or persistence
// decisions live here. All numerical targets come from the controller.
import {changeMainLift} from './main-lift-versions.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {continuousPreset} from './continuous-policy.mjs';
import {dayNumber,prepareCalendarFile} from './training-calendar.mjs';
import {restoreSavedConstruction} from './plan-operations.mjs';
import {planCustomCatalog} from './custom-exercise-catalog.mjs';
import {deriveBrowserRenewalInputs} from './browser-renewal-inputs.mjs';
import {effectiveEquipmentSwitches} from './equipment-switch.mjs';
import {registeredSetupMetadata} from './gym-registry.mjs';
import {requiresManualPrescriptionReview} from './manual-prescription-issuance.mjs';
import {timerIdentity} from './workout-clock.mjs';
import {reviewWorkoutTuningAcceptance} from './live-adjustment.mjs';
import {loadCanBeFoundInWorkout} from './scheduled-workout.mjs';
import {weekSwapFor,liveWeekSwaps} from './week-swaps.mjs';
import {reviewRemainingWorkingLoad,reviewAverageWorkingDrafts,reviewOrdinaryPendingTarget,reviewManualWarmupChange,reviewLiveExerciseOrder,reviewLiveSequence,reviewLiveRosterOmission} from './session-runtime.mjs';

const refuse=(reason,detail)=>({status:'training_screen_unresolved',reason,detail});
export function createTrainingScreenSession(controller,{clock,today,newId}={}){
    if(typeof controller?.readTrainingScreen!=='function'||typeof clock!=='function'||
        typeof today!=='function'||typeof newId!=='function')throw Error('TRAINING_SCREEN_CONTRACT_REQUIRED');
    let selected=null,screen=null,pending=false,preview=null,planReview=null,lastCommit=null,legacyReview=null,historyReview=null,receiptRepairReview=null,profileReview=null,gymReview=null,injuryReview=null,injuryAdjustment=null,noteRetry=null,feedbackRetry=null,switchReview=null,additionReview=null,substitutionReview=null,supplementalReview=null,manualAmplifierReview=null,adviceReview=null,adviceRetry=null,levelRetry=null,restoreReview=null;
    let startReviewGeneration=0,planSettingsGeneration=0,workoutAdviceGeneration=0,coachingUndoRetry=null,coachingDeclineRetry=null;
    function invalidateWorkoutAdvice(){workoutAdviceGeneration++;adviceReview=null;adviceRetry=null;}
    function invalidateStartReview(){startReviewGeneration++;preview=null;}
    // The next workout's saved week swap (week-swaps.mjs) as a substitution choice, if any.
    let startFromWeekSwap=false;
    // The workout as planned, for a saved swap that no longer fits: the view
    // shows the swap, so its slot goes back to the plan's own row.
    const plannedExercises=()=>{const n=screen.view.nextSession,q=weekSwapFor(screen.view.plan,n.weekId,n.session.dayId);
        const row=q&&screen.view.plan.weeks.find(w=>w.id===n.weekId)?.sessions.find(s=>s.dayId===n.session.dayId)?.exercises.find(e=>e.slotId===q.slotId);
        return n.session.exercises.map(e=>row&&e.slotId===q.slotId?row:e);};
    function savedWeekSwap(){
        const plan=screen?.view?.plan,n=screen?.view?.nextSession,q=n?weekSwapFor(plan,n.weekId,n.session?.dayId):null;
        // By its fields: a swap that a program swapped before build 1176 holds (week-swaps.mjs) is made afresh each read.
        return q&&liveWeekSwaps(plan).some(x=>x.weekId===q.weekId&&x.dayId===q.dayId&&x.slotId===q.slotId&&x.exerciseId===q.exerciseId)&&
            n.session.exercises.some(e=>e.slotId===q.slotId)?{slotId:q.slotId,exerciseId:q.exerciseId}:undefined;
    }
    function invalidatePlanSettingsReview(){planSettingsGeneration++;planReview=null;}
    let freestyleReview=null,freestyleRoutineReview=null,restoreGeneration=0,switchGeneration=0,freestyleGeneration=0,manualAmplifierGeneration=0;
    function invalidateFreestyleReviews(){freestyleGeneration++;freestyleReview=null;freestyleRoutineReview=null;}
    function invalidateWorkoutEquipmentReview(){switchGeneration++;switchReview=null;}
    function invalidateManualAmplifierReview(){manualAmplifierGeneration++;manualAmplifierReview=null;}
    // Invalidate transient consent synchronously when the selected file,
    // passphrase, or presentation changes. This does not abort a writer
    // already in flight; that writer retains its CAS and approval fences.
    function invalidateRestoreReview(){restoreGeneration++;restoreReview=null;}
    let csvHistoryReview=null,csvHistoryGeneration=0,removalReview=null;
    function invalidateCsvHistoryReview(){csvHistoryGeneration++;csvHistoryReview=null;}
    const workoutView=s=>s?.freestyleView??s?.view;
    async function read(){
        screen=await controller.readTrainingScreen({planId:selected,today:today()});
        if(screen.status==='training_screen_ready')selected=screen.selectedPlanId;
        else if(screen.status==='training_screen_selection_required')selected=null;
        return screen;
    }
    async function exclusive(command){
        if(pending)return refuse('TRAINING_COMMAND_PENDING');
        pending=true;
        try{return await command();}
        catch(error){return refuse(error?.code??error?.message??'TRAINING_COMMAND_FAILED');}
        finally{pending=false;}
    }
    function startable(){
        return screen?.status==='training_screen_ready'&&screen.view.canStart&&screen.view.nextSession;
    }
    const validSelections=(selections,exercises)=>Array.isArray(selections)&&
        new Set(selections.map(s=>s?.slotId)).size===selections.length&&selections.every(s=>s&&
            exercises.some(e=>e.slotId===s.slotId)&&['gymId','equipmentInstanceId','attachmentId'].every(k=>
                s[k]===undefined||typeof s[k]==='string'&&s[k].length>0));
    const bindingRequest=(e,selections)=>{
        const s=selections.find(x=>x.slotId===e.slotId)??{};
        return {slotId:e.slotId,exerciseId:e.exerciseId,...Object.fromEntries(
            ['gymId','equipmentInstanceId','attachmentId'].filter(k=>s[k]!==undefined).map(k=>[k,s[k]])),
            ...(s.manualInventory!==undefined?{manualInventory:s.manualInventory,
                loadingConvention:e.prescription?.legacyLoadingConvention??(e.prescription?.loadingMode==='bodyweight'?'bodyweight':undefined)}:{})};
    };
    async function resolveWorkoutBinding(request,manualUnit='lb'){
        const result=await controller.reviewGymBinding(request);
        if(['ACTIVE_GYM_REQUIRED','GYM_MOVEMENT_NOT_CONFIGURED'].includes(result.reason)&&typeof controller.reviewUnconfiguredWorkoutBinding==='function')
            return controller.reviewUnconfiguredWorkoutBinding({...request,unit:manualUnit});
        return result;
    }
    return Object.freeze({
        read:()=>exclusive(read),
        cycleCommand:(request={type:'read'})=>exclusive(()=>controller.cycleCommand(structuredClone(request),today())),
        // A session over a scratch copy of the workspace (scratchController),
        // with this session's clock: what it changes is never saved.
        scratch:async()=>createTrainingScreenSession(await controller.scratchController(),{clock,today,newId}),
        async builderStage(){
            const stage=await controller.builderStage();
            const stagedSession=createTrainingScreenSession(stage.controller,{clock,today,newId});
            return {session:stagedSession,commit:async()=>{
                const id=(await stagedSession.read()).selectedPlanId;
                if(!id||!await stage.commit())return false;
                selected=id;planReview=null;preview=null;lastCommit=null;
                return true;
            }};
        },
        warmHistory:pause=>controller.warmHistory(pause),
        // The saved workspace, for a worker that rehearses a step on a copy of it.
        rehearsalSource:async()=>({workspace:await controller.rehearsalSource(),today:today()}),
        // The screen as the last read left it (every accepted event reads it
        // again), for a caller that just made one. Read-only: never change it.
        lastRead:()=>screen,
        acceptEffortRecovery:({review,accepted}={})=>exclusive(async()=>{
            const current=await read();
            if(accepted!==true||current.status!=='training_screen_effort_recovery_required'||JSON.stringify(current.effortRecovery)!==JSON.stringify(review))return refuse('EXACT_EFFORT_RECOVERY_APPROVAL_REQUIRED');
            const result=await controller.acceptActiveEffortReconciliation({review:structuredClone(review),accepted:true});
            if(result.status==='training_ready')await read();
            return result;
        }),
        invalidateFreestyleReviews,
        invalidateStartReview,
        invalidatePlanSettingsReview,
        invalidateWorkoutAdvice,
        readLibraryLifts:()=>exclusive(()=>controller.readLibraryLifts()),
        readFreestyleDashboard:({workspaceRevision}={})=>exclusive(async()=>{
            invalidateFreestyleReviews();
            const current=await read();
            if(current?.workspaceRevision!==workspaceRevision)return refuse('FREESTYLE_VIEW_STALE');
            const result=await controller.readFreestyleDashboard();
            return result.workspaceRevision===workspaceRevision?result:refuse('FREESTYLE_VIEW_STALE');
        }),
        reviewFreestyleStart:({workspaceRevision,choices,routineId,emptyGymId,progression=false,stockConfirmations}={})=>exclusive(async()=>{
            invalidateFreestyleReviews();const generation=freestyleGeneration,current=await read();
            if(current?.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('FREESTYLE_VIEW_STALE_OR_ACTIVE');
            const sample=clock(),common={expectedWorkspaceRevision:workspaceRevision,workoutId:newId(),issuedAt:sample.wallMs};
            if(typeof progression!=='boolean'||progression&&(!routineId||choices!==undefined||emptyGymId!==undefined||stockConfirmations!==undefined)||stockConfirmations!==undefined&&(!routineId||choices!==undefined||emptyGymId!==undefined))return refuse('EXACT_ROUTINE_PROGRESSION_CHOICE_REQUIRED');
            const result=routineId?await controller.reviewSavedFreestyleStart({...common,routineId,...(progression?{progression:true}:{}),...(stockConfirmations!==undefined?{stockConfirmations:structuredClone(stockConfirmations)}:{})}):
                await controller.reviewFreestyleStart({...common,choices:Array.isArray(choices)?choices.map(q=>({...structuredClone(q),slotId:'freestyle:'+newId()})):choices,
                    ...(emptyGymId!==undefined?{emptyGymId}:{})});
            if(generation!==freestyleGeneration)return refuse('FREESTYLE_REVIEW_REVOKED');
            if(result.status==='freestyle_issuance_review')freestyleReview={review:structuredClone(result),clockSample:sample};
            return result;
        }),
        cancelFreestyleStart:()=>{invalidateFreestyleReviews();return {status:'freestyle_review_cancelled'};},
        acceptFreestyleStart:({review,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!freestyleReview||JSON.stringify(review)!==JSON.stringify(freestyleReview.review))
                return refuse('EXACT_FREESTYLE_APPROVAL_REQUIRED');
            const approved=freestyleReview,sample=clock(),prior=approved.clockSample;
            if(sample.timebaseId!==prior.timebaseId||sample.elapsedMs<prior.elapsedMs||sample.elapsedMs-prior.elapsedMs>30000){
                invalidateFreestyleReviews();return refuse('FREESTYLE_START_REVIEW_EXPIRED');
            }
            if(freestyleReview!==approved)return refuse('FREESTYLE_REVIEW_REVOKED');
            const exact=structuredClone(approved.review);
            const result=await controller.startFreestyle({request:exact.request,review:exact,approval:{accepted:true},clockSample:prior});
            if(freestyleReview===approved&&result.reason!=='PERSISTENCE_RESULT_UNKNOWN')invalidateFreestyleReviews();
            if(result.status==='training_ready')await read();
            return result;
        }),
        reviewFreestyleRoutineChange:({workspaceRevision,action,routineId,sourceWorkoutId,sourceRevision,name,saveOperationId}={})=>exclusive(async()=>{
            invalidateFreestyleReviews();const generation=freestyleGeneration,current=await read();
            if(current?.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('FREESTYLE_VIEW_STALE_OR_ACTIVE');
            const request={action,expectedWorkspaceRevision:workspaceRevision,operationId:newId(),routineId:action==='save'?'routine:'+newId():routineId,at:clock().wallMs,
                ...(action==='save'?{sourceWorkoutId,sourceRevision,name}:{saveOperationId})};
            const result=await controller.reviewFreestyleRoutineChange(request);
            if(generation!==freestyleGeneration)return refuse('FREESTYLE_REVIEW_REVOKED');
            if(result.status==='freestyle_routine_change_review')freestyleRoutineReview=structuredClone(result);
            return result;
        }),
        cancelFreestyleRoutineChange:()=>{invalidateFreestyleReviews();return {status:'freestyle_routine_review_cancelled'};},
        acceptFreestyleRoutineChange:({review,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!freestyleRoutineReview||JSON.stringify(review)!==JSON.stringify(freestyleRoutineReview))
                return refuse('EXACT_FREESTYLE_ROUTINE_APPROVAL_REQUIRED');
            const approved=freestyleRoutineReview,exact=structuredClone(approved);
            const result=await controller.saveFreestyleRoutine({request:exact.request,review:exact,approval:{accepted:true}});
            if(freestyleRoutineReview===approved&&result.reason!=='PERSISTENCE_RESULT_UNKNOWN')invalidateFreestyleReviews();
            if(result.status==='training_ready'){await read();return {...result,dashboard:await controller.readFreestyleDashboard()};}
            return result;
        }),
        select:planId=>exclusive(async()=>{
            if(!screen)await read();
            if(screen?.selectionLocked)return refuse('ACTIVE_WORKOUT_OWNS_SELECTION');
            const result=await controller.selectTrainingPlan({planId,expectedWorkspaceRevision:screen?.workspaceRevision});
            if(result.status!=='training_selection_ready')return result;
            preview=null;planReview=null;lastCommit=null;legacyReview=null;selected=planId;return read();
        }),
        reviewLibraryDisposition:({workspaceRevision,planId,action}={})=>exclusive(async()=>{
            invalidatePlanSettingsReview();const generation=planSettingsGeneration,current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('LIBRARY_DISPOSITION_STALE_OR_ACTIVE');
            const entry=[...current.library,...(current.archivedLibrary??[])].find(p=>p.id===planId);
            if(!entry||action!=='restore'&&current.selectedPlanId===planId)return refuse('LIBRARY_DISPOSITION_REQUIRES_VALID_INACTIVE_TARGET');
            const review=await controller.reviewLibraryDisposition({workspaceRevision,planId,planRevision:entry.revision,action});
            if(generation!==planSettingsGeneration)return refuse('PLAN_SETTINGS_REVIEW_INVALIDATED');
            if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
            return review;
        }),
        // Inspect saved prescriptions without changing selection or its undo
        // transaction. ReadView is the existing authoritative read projection.
        readLibraryPlan:({workspaceRevision,planId}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('LIBRARY_PREVIEW_STALE_OR_ACTIVE');
            const entry=current.library.find(p=>p.id===planId);
            if(!entry)return refuse('LIBRARY_PLAN_NOT_FOUND');
            const result=await controller.readView({planId,today:today()});
            if(result.status!=='training_view_ready')return result;
            const after=await read();
            if(after.workspaceRevision!==workspaceRevision||after.selectedPlanId!==current.selectedPlanId||after.selectionLocked||
                result.workspaceRevision!==workspaceRevision||result.plan.id!==planId||result.planRevision!==entry.revision)
                return refuse('LIBRARY_PREVIEW_STALE_OR_ACTIVE');
            return {status:'library_plan_ready',workspaceRevision,planId,plan:result.plan,nextSession:result.nextSession};
        }),
        readNativeWaveOptions:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('NATIVE_WAVE_VIEW_STALE_OR_ACTIVE');
            const result=await controller.readNativeWaveOptions({workspaceRevision,planId:current.selectedPlanId});
            const after=await read();
            return after.workspaceRevision===workspaceRevision&&after.selectedPlanId===current.selectedPlanId?result:refuse('NATIVE_WAVE_VIEW_STALE_OR_ACTIVE');
        }),
        reviewNativeWaveAppend:({workspaceRevision,choices}={})=>exclusive(async()=>{
            planReview=null;preview=null;
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('NATIVE_WAVE_VIEW_STALE_OR_ACTIVE');
            const result=await controller.reviewNativeWaveAppend({workspaceRevision,planId:current.selectedPlanId,choices,
                blockId:'wave-'+newId(),basisRevision:'basis-'+newId(),asOf:clock().wallMs});
            const after=await read();
            if(after.workspaceRevision!==workspaceRevision||after.selectedPlanId!==current.selectedPlanId)return refuse('NATIVE_WAVE_VIEW_STALE_OR_ACTIVE');
            if(result.status==='operation_review'){
                const {nativeWaveForecast,...canonical}=result;
                planReview={review:structuredClone(canonical),id:newId()};
            }
            return result;
        }),
        readInitialPercentageOptions:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE');
            const result=await controller.readInitialPercentageOptions({workspaceRevision,planId:current.selectedPlanId,today:today(),asOf:clock().wallMs});
            const after=await read();
            return after.workspaceRevision===workspaceRevision&&after.selectedPlanId===current.selectedPlanId?result:refuse('PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE');
        }),
        reviewSameWorkoutPercentage:({workspaceRevision,workoutRevision,slotId,trainingMaxPercent}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                return refuse('WORKOUT_VIEW_STALE');
            return controller.reviewSameWorkoutPercentage({workspaceRevision,workoutRevision,slotId,basisRevision:'basis-'+newId(),trainingMaxPercent});
        }),
        abandonSameWorkoutPercentage:({workspaceRevision,workoutRevision,slotId,accepted}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(accepted!==true||!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                return refuse('EXACT_UNAPPROVED_CALIBRATION_ABANDONMENT_REQUIRED');
            const sample=clock(),projection=await controller.reviewClock(sample);
            if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
            const result=await controller.event({expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                event:{id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,
                    type:'abandon_percentage_discovery',slotId,at:projection.logicalNow,approved:true}});
            if(result.status==='training_ready')await read();
            return result;
        }),
        finishPartialSameWorkoutPercentage:({workspaceRevision,workoutRevision,slotId,accepted}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(accepted!==true||!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                return refuse('EXACT_PARTIAL_PERCENTAGE_COMPLETION_REQUIRED');
            const sample=clock(),projection=await controller.reviewClock(sample);
            if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
            const result=await controller.event({expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                event:{id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,
                    type:'finish_partial_percentage_discovery',slotId,at:projection.logicalNow,approved:true}});
            if(result.status==='training_ready')await read();
            return result;
        }),
        retrySameWorkoutPercentage:({workspaceRevision,workoutRevision,slotId,sourceRowId,accepted}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(accepted!==true||!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                return refuse('EXACT_PERCENTAGE_CALIBRATION_RETRY_REQUIRED');
            const sample=clock(),projection=await controller.reviewClock(sample);
            if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
            const result=await controller.event({expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                event:{id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,
                    type:'retry_percentage_discovery',slotId,sourceRowId,at:projection.logicalNow,approved:true}});
            if(result.status==='training_ready')await read();
            return result;
        }),
        acceptSameWorkoutPercentage:({workspaceRevision,workoutRevision,review,accepted}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(accepted!==true||!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                return refuse('EXACT_SAME_WORKOUT_PERCENTAGE_APPROVAL_REQUIRED');
            const fresh=await controller.reviewSameWorkoutPercentage({workspaceRevision,workoutRevision,slotId:review?.slotId,basisRevision:review?.basisRevision,trainingMaxPercent:review?.trainingMaxPercent});
            if(fresh.status!=='same_workout_percentage_review'||JSON.stringify(fresh)!==JSON.stringify(review))
                return refuse(fresh.reason??'EXACT_SAME_WORKOUT_PERCENTAGE_APPROVAL_REQUIRED',fresh);
            const sample=clock(),projection=await controller.reviewClock(sample);
            if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
            const {forecasts,workspaceRevision:ignoredWorkspace,planRevision,...runtimeReview}=fresh;
            const result=await controller.event({expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                percentageDiscoveryReview:fresh,event:{id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,
                    type:'approve_percentage_discovery',at:projection.logicalNow,approved:true,review:runtimeReview}});
            if(result.status==='training_ready')await read();
            return result;
        }),
        readPercentageDiscovery:({workspaceRevision,planId,scopeId,gymId,equipmentInstanceId,attachmentId,discoverySource,trainingMaxPercent,mode='initialize'}={})=>exclusive(async()=>{
            const current=await read();
            if(current.workspaceRevision!==workspaceRevision||typeof planId!=='string')return refuse('PERCENTAGE_DISCOVERY_VIEW_STALE');
            return controller.readPercentageDiscovery({workspaceRevision,planId,scopeId,gymId,equipmentInstanceId,attachmentId,
                discoverySource:structuredClone(discoverySource),mode,...(trainingMaxPercent!==undefined?{trainingMaxPercent}:{}),asOf:clock().wallMs});
        }),
        reviewInitialPercentageBasis:({workspaceRevision,scopeId,gymId,equipmentInstanceId,attachmentId,load,manualInventory,discoverySource,trainingMaxPercent,reconstructEarnedStage=false,mode='initialize'}={})=>exclusive(async()=>{
            planReview=null;preview=null;
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE');
            const result=await controller.reviewInitialPercentageBasis({workspaceRevision,planId:current.selectedPlanId,
                scopeId,gymId,equipmentInstanceId,attachmentId,load,mode,reconstructEarnedStage,...(trainingMaxPercent!==undefined?{trainingMaxPercent}:{}),...(discoverySource!==undefined?{discoverySource:structuredClone(discoverySource)}:{}),...(manualInventory!==undefined?{manualInventory:structuredClone(manualInventory)}:{}),asOf:clock().wallMs,basisRevision:'basis-'+newId()});
            const after=await read();
            if(after.workspaceRevision!==workspaceRevision||after.selectedPlanId!==current.selectedPlanId)return refuse('PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE');
            if(result.status==='operation_review'){
                const {initialPercentageForecast,...canonical}=result;
                planReview={review:structuredClone(canonical),id:newId()};
            }
            return result;
        }),
        readPeakForecast:({workspaceRevision,forecast}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('PEAK_EVENT_VIEW_STALE_OR_ACTIVE');
            const date=today(),result=await controller.readPeakForecast({workspaceRevision,planId:current.selectedPlanId,today:date,forecast});
            const after=await read();
            return after.workspaceRevision===workspaceRevision&&after.selectedPlanId===current.selectedPlanId&&today()===date?result:refuse('PEAK_EVENT_VIEW_STALE_OR_ACTIVE');
        }),
        readPeakStrengthTest:({workspaceRevision,exerciseId}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('PEAK_EVENT_VIEW_STALE_OR_ACTIVE');
            const date=today(),result=await controller.readPeakStrengthTest({workspaceRevision,planId:current.selectedPlanId,today:date,asOf:clock().wallMs,exerciseId});
            const after=await read();
            return after.workspaceRevision===workspaceRevision&&after.selectedPlanId===current.selectedPlanId&&today()===date?result:refuse('PEAK_EVENT_VIEW_STALE_OR_ACTIVE');
        }),
        // These metadata operations retain existing executable weeks.
        // Do not synthesize a replacement training construction from an
        // incomplete migrated preference snapshot.
        reviewPlanSettings:({workspaceRevision,kind,block,liftEdit,ownLiftEdit,weekSwapEdit,preset,permissions,proposalSize,minorAutoEnabled,calendar,deload,decision,pairEdit,futureIntent,exerciseOrder,restEdit,prescriptionEdit,batchEdits,schemeEdit,topologyEdit,prescriptionReset,workoutReviews,programName,phaseStrategy,peakEvent}={})=>exclusive(async()=>{
            invalidatePlanSettingsReview();const generation=planSettingsGeneration;
            await read();
            if(screen?.status!=='training_screen_ready'||screen.workspaceRevision!==workspaceRevision)
                return refuse('PLAN_SETTINGS_STALE');
            if(screen.selectionLocked)return refuse('ACTIVE_WORKOUT_LOCK');
            const p=screen.view.plan;
            let request={expectedWorkspaceRevision:screen.workspaceRevision,sourcePlanId:p.id,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion};
            if(kind==='coaching'){
                if(!p.continuous&&preset!=='auto_coach')return refuse('CONTINUOUS_PLAN_REQUIRED');
                const result=continuousPreset(preset,permissions);
                if(result.status!=='continuous_ready')return result;
                request={...request,operation:'configure_continuous',configuration:result.configuration,
                    ...(!p.continuous?{conversion:'after_current_block',...(phaseStrategy!==undefined?{phaseStrategy:structuredClone(phaseStrategy)}:{})}:{})};
            }else if(kind==='coach_proposal_size'){
                request={...request,operation:'configure_coach_proposal_size',proposalSize};
            }else if(kind==='coach_minor_auto'){
                request={...request,operation:'configure_coach_minor_auto',enabled:minorAutoEnabled};
            }else if(kind==='future_intent'){
                request={...request,operation:'configure_future_intent',futureIntent:structuredClone(futureIntent)};
            }else if(kind==='peak_event'){
                if(!peakEvent||!['set','clear'].includes(peakEvent.action))return refuse('INVALID_PEAK_EVENT_ACTION');
                request={...request,operation:'configure_peak_event',event:{...structuredClone(peakEvent),today:today()}};
            }else if(kind==='calendar'){
                if(!calendar||!['set_mode','move_session','shift_remaining','skip','restore_skipped','redistribute_available'].includes(calendar.action))
                    return refuse('INVALID_CALENDAR_ACTION');
                request={...request,operation:'reschedule_calendar',calendar:{...structuredClone(calendar),today:today()}};
            }else if(kind==='remove_planned_deload'){
                if(typeof deload?.blockId!=='string'||typeof deload?.reason!=='string'||!deload.reason.trim())
                    return refuse('EXPLICIT_DELOAD_REMOVAL_REQUIRED');
                request={...request,operation:'remove_planned_deload',catalog:EXERCISES,deload:structuredClone(deload)};
            }else if(kind==='configure_phase_strategy'){
                request={...request,operation:'configure_phase_strategy',asOf:clock().wallMs,phaseStrategy:structuredClone(phaseStrategy)};
            }else if(kind==='append_block'){
                request={...request,operation:'append_block',catalog:EXERCISES,block:structuredClone(block)};
            }else if(kind==='edit_plan_lifts'){
                const catalog=planCustomCatalog(p,EXERCISES);
                if(!catalog||!liftEdit||typeof liftEdit!=='object')return refuse('INVALID_PLAN_LIFT_EDIT');
                request={...request,operation:'edit_plan_lifts',catalog,liftEdit:structuredClone(liftEdit)};
            }else if(kind==='edit_own_lifts'){
                request={...request,operation:'edit_own_lifts',ownLiftEdit:structuredClone(ownLiftEdit)};
            }else if(kind==='edit_week_swaps'){
                if(!weekSwapEdit||typeof weekSwapEdit!=='object')return refuse('INVALID_WEEK_SWAP_EDIT');
                request={...request,operation:'edit_week_swaps',weekSwapEdit:{...structuredClone(weekSwapEdit),...(weekSwapEdit.action==='set'?{asOf:clock().wallMs}:{})}};
            }else if(kind==='rename_program'){
                request={...request,operation:'rename_program',programName};
            }else if(kind==='configure_workout_reviews'){
                request={...request,operation:'configure_workout_reviews',workoutReviews:structuredClone(workoutReviews)};
            }else if(['edit_program_batch','edit_program_scheme','edit_program_topology','reset_program_prescription'].includes(kind)){
                const saved=await restoreSavedConstruction(p,EXERCISES);
                if(saved.status!=='saved_construction_ready')return refuse(saved.reason??'SAVED_CONSTRUCTION_REVIEW_REQUIRED');
                const [field,value]=kind==='edit_program_batch'?['batchEdits',batchEdits]:kind==='edit_program_scheme'?['schemeEdit',schemeEdit]:
                    kind==='edit_program_topology'?['topologyEdit',topologyEdit]:['prescriptionReset',prescriptionReset];
                request={...request,operation:kind,catalog:saved.construction.input.catalog,[field]:structuredClone(value)};
            }else if(kind==='edit_program_prescription'){
                const catalog=planCustomCatalog(p,EXERCISES);
                if(!catalog)return refuse('EXACT_PERSONAL_PRESCRIPTION_SCOPE_REQUIRED');
                request={...request,operation:'edit_program_prescription',catalog,prescriptionEdit:structuredClone(prescriptionEdit)};
            }else if(kind==='edit_program_rest'){
                const catalog=planCustomCatalog(p,EXERCISES);
                if(!catalog)return refuse('EXACT_PERSONAL_REST_SCOPE_REQUIRED');
                request={...request,operation:'edit_program_rest',catalog,restEdit:structuredClone(restEdit)};
            }else if(kind==='reorder_exercises'){
                const catalog=planCustomCatalog(p,EXERCISES);
                if(!catalog)return refuse('EXACT_PERSONAL_ORDER_SCOPE_REQUIRED');
                request={...request,operation:'reorder_exercises',catalog,exerciseOrder:structuredClone(exerciseOrder)};
            }else if(kind==='edit_exercise_pair'){
                // A picker result names the exact reviewed weeks, not a
                // reinterpretation of "block" after the user selects it.
                if(pairEdit?.weekIds!==undefined){
                    if(pairEdit.weekId!==undefined||pairEdit.scope!==undefined||
                        !Array.isArray(pairEdit.weekIds)||!pairEdit.weekIds.length||
                        typeof pairEdit.groupId!=='string'||!pairEdit.groupId.length)
                        return refuse('EXACT_PAIR_PICKER_SCOPE_REQUIRED');
                    const saved=await restoreSavedConstruction(p,EXERCISES);
                    if(saved.status!=='saved_construction_ready')return refuse(saved.reason??'SAVED_CONSTRUCTION_REVIEW_REQUIRED');
                    request={...request,operation:'edit_exercise_pair',catalog:saved.construction.input.catalog,pairEdit:structuredClone(pairEdit)};
                }else{
                    const week=p.weeks.find(w=>w.id===pairEdit?.weekId);
                    if(!week||week.status!=='planned')return refuse('UNISSUED_PAIR_SCOPE_REQUIRED');
                    const weekIds=pairEdit.scope==='block'?p.weeks.filter(w=>w.blockId===week.blockId&&w.status==='planned').map(w=>w.id):[week.id];
                    const {weekId,scope,...choice}=pairEdit;
                    const catalog=planCustomCatalog(p,EXERCISES);
                    if(!catalog)return refuse('EXACT_PERSONAL_PAIR_CATALOG_REQUIRED');
                    request={...request,operation:'edit_exercise_pair',catalog,pairEdit:{...structuredClone(choice),weekIds,groupId:choice.groupId??'pair-'+newId()}};
                }
            }else if(kind==='resolve_volume_experiment'){
                if(decision?.confirmed!==true||!['retain_current_dose','close_without_conclusion'].includes(decision.disposition))
                    return refuse('EXPLICIT_CURRENT_EXPERIMENT_DECISION_REQUIRED');
                request={...request,operation:'resolve_volume_experiment',catalog:EXERCISES,asOf:clock().wallMs,
                    decision:structuredClone(decision)};
            }else return refuse('INVALID_PLAN_SETTINGS_KIND');
            const review=await controller.reviewPlan(request);
            if(generation!==planSettingsGeneration)return refuse('PLAN_SETTINGS_REVIEW_INVALIDATED');
            if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
            return review;
        }),
        // Read-only editor diagnostics share selection and exclusive command
        // ownership with the existing review/accept path. Never stage consent.
        // A sandbox read never creates or replaces a pending approval.
        readPlanGymCoverage:({workspaceRevision,weekId}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('PLAN_GYM_COVERAGE_VIEW_STALE_OR_ACTIVE');
            const p=current.view.plan;
            const result=await controller.readPlanGymCoverage({workspaceRevision,planId:p.id,planRevision:p.revision,weekId});
            const after=await read();
            return after.status==='training_screen_ready'&&after.workspaceRevision===workspaceRevision&&
                after.selectedPlanId===p.id&&after.view.plan.revision===p.revision&&!after.selectionLocked?
                result:refuse('PLAN_GYM_COVERAGE_VIEW_STALE_OR_ACTIVE');
        }),
        readProgramScenario:({workspaceRevision,steps}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('PROGRAM_SCENARIO_VIEW_STALE_OR_ACTIVE');
            const p=current.view.plan;
            const result=await controller.readProgramScenario({workspaceRevision,planId:p.id,planRevision:p.revision,steps:structuredClone(steps)});
            const after=await read();
            return after.status==='training_screen_ready'&&after.workspaceRevision===workspaceRevision&&
                after.selectedPlanId===p.id&&after.view.plan.revision===p.revision&&!after.selectionLocked?
                result:refuse('PROGRAM_SCENARIO_VIEW_STALE_OR_ACTIVE');
        }),
        readProgramPrescriptionFit:({workspaceRevision,prescriptionEdits}={})=>exclusive(async()=>{
            const edits=structuredClone(prescriptionEdits),current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('PROGRAM_PRESCRIPTION_FIT_VIEW_STALE_OR_ACTIVE');
            const p=current.view.plan,result=await controller.readProgramPrescriptionFit({workspaceRevision,
                planId:p.id,planRevision:p.revision,prescriptionEdits:edits});
            const after=await read();
            return after.status==='training_screen_ready'&&after.workspaceRevision===workspaceRevision&&
                after.selectedPlanId===p.id&&after.view.plan.revision===p.revision&&!after.selectionLocked?
                result:refuse('PROGRAM_PRESCRIPTION_FIT_VIEW_STALE_OR_ACTIVE');
        }),
        // Discovery neither grants approval nor changes selection. Hold the
        // exclusive lane only while capturing and rechecking the screen.
        // A writer or selection change during discovery invalidates its
        // result instead of waiting on a full catalog search.
        readProgramTopologyOptions:async({workspaceRevision,blockId,dayId}={})=>{
            try{
                const captured=await exclusive(async()=>{
                    const current=await read();
                    if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                        return refuse('PROGRAM_TOPOLOGY_OPTIONS_VIEW_STALE_OR_ACTIVE');
                    return {status:'topology_snapshot_captured',planId:current.view.plan.id,planRevision:current.view.plan.revision};
                });
                if(captured.status!=='topology_snapshot_captured')return captured;
                const result=await controller.readProgramTopologyOptions({planId:captured.planId,blockId,
                    expectedWorkspaceRevision:workspaceRevision,expectedPlanRevision:captured.planRevision,
                    ...(dayId!==undefined?{dayId}:{})});
                return exclusive(async()=>{
                    const after=await read();
                    return after.status==='training_screen_ready'&&after.workspaceRevision===workspaceRevision&&
                        after.selectedPlanId===captured.planId&&after.view.plan.revision===captured.planRevision&&!after.selectionLocked?
                        result:refuse('PROGRAM_TOPOLOGY_OPTIONS_VIEW_STALE_OR_ACTIVE');
                });
            }catch(error){return refuse(error?.code??error?.message??'TRAINING_COMMAND_FAILED');}
        },
        readProgramPairCompatibility:({workspaceRevision,weekIds,dayId,slotId,transitionSeconds}={})=>exclusive(async()=>{
            const ids=structuredClone(weekIds),current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('PROGRAM_PAIR_COMPATIBILITY_VIEW_STALE_OR_ACTIVE');
            const p=current.view.plan,result=await controller.readProgramPairCompatibility({planId:p.id,
                expectedWorkspaceRevision:workspaceRevision,expectedPlanRevision:p.revision,weekIds:ids,dayId,slotId,
                ...(transitionSeconds!==undefined?{transitionSeconds}:{})});
            const after=await read();
            return after.status==='training_screen_ready'&&after.workspaceRevision===workspaceRevision&&
                after.selectedPlanId===p.id&&after.view.plan.revision===p.revision&&!after.selectionLocked?
                result:refuse('PROGRAM_PAIR_COMPATIBILITY_VIEW_STALE_OR_ACTIVE');
        }),
        readMigratedQueuedPreferences:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision)
                return refuse('QUEUED_PREFERENCE_VIEW_STALE');
            const result=await controller.readMigratedQueuedPreferences({workspaceRevision,planId:current.selectedPlanId});
            const after=await read();
            return after.workspaceRevision===workspaceRevision&&after.selectedPlanId===current.selectedPlanId?
                result:refuse('QUEUED_PREFERENCE_VIEW_STALE');
        }),
        readCoachProposalLimits:({workspaceRevision,weekId}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('COACH_PROPOSAL_LIMIT_VIEW_STALE_OR_ACTIVE');
            const result=await controller.readCoachProposalLimits({workspaceRevision,planId:current.selectedPlanId,weekId});
            const after=await read();
            return after.workspaceRevision===workspaceRevision&&after.selectedPlanId===current.selectedPlanId&&!after.selectionLocked?
                result:refuse('COACH_PROPOSAL_LIMIT_VIEW_STALE_OR_ACTIVE');
        }),
        readCoachBlockEvidence:({workspaceRevision,planId,planRevision,blockId}={})=>exclusive(async()=>{
            const current=await read(),plan=current?.view?.plan;
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked||
                current.selectedPlanId!==planId||plan?.revision!==planRevision)return refuse('COACH_BLOCK_VIEW_STALE_OR_ACTIVE');
            const result=await controller.readCoachBlockEvidence({workspaceRevision,planId,planRevision,blockId,asOf:clock().wallMs});
            const after=await read();
            return after.workspaceRevision===workspaceRevision&&after.selectedPlanId===planId&&!after.selectionLocked?
                result:refuse('COACH_BLOCK_VIEW_STALE_OR_ACTIVE');
        }),
        readCoachComparability:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('COACH_EVIDENCE_VIEW_STALE_OR_ACTIVE');
            const result=await controller.readCoachComparability({workspaceRevision,planId:current.selectedPlanId,
                catalog:EXERCISES,asOf:clock().wallMs});
            const after=await read();
            return after.workspaceRevision===workspaceRevision&&after.selectedPlanId===current.selectedPlanId&&!after.selectionLocked?
                result:refuse('COACH_EVIDENCE_VIEW_STALE_OR_ACTIVE');
        }),
        readVolumeExperiment:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||
                current.selectionLocked)return refuse('VOLUME_EXPERIMENT_VIEW_STALE_OR_ACTIVE');
            return controller.readVolumeExperiment({workspaceRevision,planId:current.selectedPlanId,catalog:EXERCISES,asOf:clock().wallMs});
        }),
        reviewVolumeChange:({workspaceRevision,selection}={})=>exclusive(async()=>{
            planReview=null;preview=null;
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||
                current.selectionLocked)return refuse('VOLUME_EXPERIMENT_VIEW_STALE_OR_ACTIVE');
            const review=await controller.reviewVolumeChange({workspaceRevision,planId:current.selectedPlanId,
                catalog:EXERCISES,asOf:clock().wallMs,blockId:'volume-'+newId(),selection:structuredClone(selection)});
            if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
            return review;
        }),
        // One construction acceptance boundary for all newly created plans
        // and saved-recipe operations. The catalog is bound here; the view
        // may supply normalized choices but not a replacement solver/catalog.
        exportProgramShare:({workspaceRevision,kind,weekId,title,includeSpecialized=false}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('INACTIVE_SHARE_VIEW_REQUIRED');
            const planId=current.selectedPlanId;
            if(!['week','cycle'].includes(kind)||typeof title!=='string'||!title.trim()||title.length>100||
                kind==='week'&&!current.view.plan.weeks.some(w=>w.id===weekId))
                return refuse('INVALID_SHARE_SELECTION');
            const result=kind==='week'?await controller.exportSharedWeek({planId,weekId,title}):
                await controller.exportSharedCycle({planId,title,includeSpecialized});
            const after=await read();
            return after.workspaceRevision===workspaceRevision&&after.selectedPlanId===planId?result:refuse('SHARE_VIEW_STALE');
        }),
        // Calendar snapshots are read-only and tied to the selected plan,
        // current civil date, and exact revision. No inferred time or alerts.
        prepareTrainingCalendarExport:({workspaceRevision,planId,horizon,mode,time,durationMinutes,alarmMinutes}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||
                current.selectedPlanId!==planId||current.view?.plan?.id!==planId||current.selectionLocked)
                return refuse('CALENDAR_EXPORT_VIEW_STALE_OR_ACTIVE');
            const date=current.view.calendar?.today,plan=current.view.plan;
            const result=await prepareCalendarFile(plan,{today:date,horizon,stampMs:clock().wallMs,
                mode,time,durationMinutes,alarmMinutes});
            const after=await read();
            if(after?.status!=='training_screen_ready'||after.workspaceRevision!==workspaceRevision||
                after.selectedPlanId!==planId||after.view?.plan?.revision!==plan.revision||
                after.view?.calendar?.today!==date||after.selectionLocked)
                return refuse('CALENDAR_EXPORT_VIEW_STALE_OR_ACTIVE');
            return result.status==='calendar_file_ready'?{...result,workspaceRevision,planId,planRevision:plan.revision,today:date}:result;
        }),
        inspectLegacyProgramShare:({workspaceRevision,code}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('INACTIVE_SHARE_VIEW_REQUIRED');
            if(typeof code!=='string'||!/^\s*PI2-/i.test(code))return refuse('LEGACY_SHARE_CODE_REQUIRED');
            const result=await controller.decodeSharedWeek(code);
            const after=await read();
            if(after.workspaceRevision!==workspaceRevision||after.selectionLocked)return refuse('SHARE_VIEW_STALE');
            return result;
        }),
        reviewProgramShare:({workspaceRevision,code,repeatWeeks,equipment,allowBodyweight,allowSupersets,includeWarmups,maximumSessionSeconds,allowPercentageProtocols,legacyMapping}={})=>exclusive(async()=>{
            invalidatePlanSettingsReview();const generation=planSettingsGeneration;preview=null;
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('INACTIVE_SHARE_VIEW_REQUIRED');
            if(typeof code!=='string')return refuse('SHARE_CODE_REQUIRED');
            if(allowPercentageProtocols!==undefined&&typeof allowPercentageProtocols!=='boolean')return refuse('EXPLICIT_RECIPIENT_PERCENTAGE_CONSENT_REQUIRED');
            code=code.trim();
            const legacy=/^PI2-/i.test(code),cycle=/^PI[45]-/.test(code);
            if(legacy){
                if(!legacyMapping||typeof legacyMapping.sourceFingerprint!=='string'||!Array.isArray(legacyMapping.resolutions))
                    return refuse('LEGACY_SHARE_MAPPING_REVIEW_REQUIRED');
                const original=await controller.decodeSharedWeek(code);
                if(original.status!=='legacy_share_decoded'||original.sourceFingerprint!==legacyMapping.sourceFingerprint)
                    return refuse('LEGACY_SHARE_SOURCE_MISMATCH');
            }
            if(!legacy&&!cycle&&!code.startsWith('PI3-'))return refuse('UNSUPPORTED_SHARE_CODE');
            const request={operation:cycle?'import_shared_cycle':'import_shared_week',expectedWorkspaceRevision:workspaceRevision,
                targetPolicyVersion:'rewrite-v1',newPlanId:newId(),code,equipment:structuredClone(equipment),
                allowBodyweight,allowSupersets,includeWarmups,maximumSessionSeconds,calendar:{mode:'flexible'},
                ...(allowPercentageProtocols!==undefined?{allowPercentageProtocols}:{}),
                ...(!cycle?{repeatWeeks}:{}),...(legacy?{legacyPhase:legacyMapping.phase,legacyResolutions:structuredClone(legacyMapping.resolutions)}:{})};
            if(generation!==planSettingsGeneration)return refuse('SHARE_REVIEW_REVOKED');
            const result=await controller.reviewPlan(request);
            const after=await read();
            if(generation!==planSettingsGeneration)return refuse('SHARE_REVIEW_REVOKED');
            if(after.workspaceRevision!==workspaceRevision||after.selectionLocked)return refuse('SHARE_VIEW_STALE');
            if(result.status==='operation_review')planReview={review:structuredClone(result),id:newId()};
            return result;
        }),
        readMigrationInventory:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||current.workspaceRevision!==workspaceRevision)
                return refuse('MIGRATION_INVENTORY_STALE');
            const result=await controller.readMigrationInventory({workspaceRevision});
            const after=await read();
            return after.workspaceRevision===workspaceRevision?result:refuse('MIGRATION_INVENTORY_STALE');
        }),
        invalidateCsvHistoryReview,
        inspectCsvHistoryMapping:({csv,exerciseColumn}={})=>exclusive(async()=>{
            invalidateCsvHistoryReview();
            return controller.inspectCsvHistoryMapping({csv,exerciseColumn});
        }),
        reviewCsvHistoryImport:({workspaceRevision,csv,mapping}={})=>exclusive(async()=>{
            invalidateCsvHistoryReview();const generation=csvHistoryGeneration;
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('CSV_IMPORT_VIEW_STALE_OR_ACTIVE');
            const result=await controller.reviewCsvHistoryImport({workspaceRevision,csv,mapping});
            if(generation!==csvHistoryGeneration)return refuse('CSV_IMPORT_REVIEW_INVALIDATED');
            if(result.status==='csv_history_import_review')csvHistoryReview=structuredClone(result);
            return result;
        }),
        acceptCsvHistoryImport:({workspaceRevision,csv,mapping,fingerprint,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!csvHistoryReview||csvHistoryReview.approvalFingerprint!==fingerprint||csvHistoryReview.proposal.workspaceRevision!==workspaceRevision)
                return refuse('EXACT_CSV_IMPORT_APPROVAL_REQUIRED');
            const result=await controller.acceptCsvHistoryImport({request:{workspaceRevision,csv,mapping},review:csvHistoryReview,approval:{accepted:true,fingerprint}});
            invalidateCsvHistoryReview();await read();return result;
        }),
        readCsvHistoryImports:({workspaceRevision,offset=0,limit=50}={})=>exclusive(()=>controller.readCsvHistoryImports({workspaceRevision,offset,limit})),
        readCsvExport:({workspaceRevision,scope}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||current.workspaceRevision!==workspaceRevision)
                return refuse('CSV_EXPORT_VIEW_STALE');
            return controller.readCsvExport({workspaceRevision,scope,asOf:clock().wallMs,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
        }),
        reviewFinishedWorkoutRemovalPreflight:({workspaceRevision,workoutId,workoutRevision}={})=>exclusive(async()=>{
            return controller.reviewFinishedWorkoutRemovalPreflight({workspaceRevision,workoutId,workoutRevision,asOf:clock().wallMs});
        }),
        readFinishedWorkoutRemovals:({workspaceRevision,offset=0,limit=20}={})=>exclusive(()=>controller.readFinishedWorkoutRemovals({workspaceRevision,offset,limit})),
        reviewFinishedWorkoutRemoval:({workspaceRevision,workoutId,workoutRevision}={})=>exclusive(async()=>{
            if(removalReview?.unknown)return refuse('REMOVAL_RETRY_REQUIRED');
            removalReview=null;
            const request={workspaceRevision,workoutId,workoutRevision,asOf:clock().wallMs};
            const review=await controller.reviewFinishedWorkoutRemoval(request);
            if(review.status==='finished_workout_removal_review')removalReview={request,review:structuredClone(review),operationId:newId(),undo:false};
            return review;
        }),
        reviewFinishedWorkoutRemovalUndo:({workspaceRevision,removalId}={})=>exclusive(async()=>{
            if(removalReview?.unknown)return refuse('REMOVAL_RETRY_REQUIRED');
            removalReview=null;
            const request={workspaceRevision,removalId},review=await controller.reviewFinishedWorkoutRemovalUndo(request);
            if(review.status==='finished_workout_removal_undo_review')removalReview={request,review:structuredClone(review),operationId:newId(),undo:true};
            return review;
        }),
        acceptFinishedWorkoutRemoval:({fingerprint,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!removalReview||fingerprint!==removalReview.review.approvalFingerprint)return refuse('EXACT_REMOVAL_APPROVAL_REQUIRED');
            const {request,review,operationId,undo}=removalReview;
            const args={request,review,operationId,approval:{accepted:true,fingerprint}};
            const result=undo?await controller.acceptFinishedWorkoutRemovalUndo(args):await controller.acceptFinishedWorkoutRemoval(args);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')removalReview=null;
            else removalReview.unknown=true;
            await read();return result;
        }),
        cancelFinishedWorkoutRemoval:()=>{if(removalReview?.unknown)return refuse('REMOVAL_RETRY_REQUIRED');removalReview=null;return {status:'finished_workout_removal_review_cancelled'};},
        readProgramIntegrity:({workspaceRevision}={})=>exclusive(async()=>{
            // This read must remain available even if a malformed plan
            // prevents the normal selected-plan projection from opening.
            return controller.readProgramIntegrity({workspaceRevision,asOf:clock().wallMs});
        }),
        reviewOriginalRecovery:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||current.workspaceRevision!==workspaceRevision)return refuse('ORIGINAL_RECOVERY_VIEW_STALE');
            return controller.reviewOriginalRecovery(workspaceRevision);
        }),
        exportBackup:({workspaceRevision,password}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('INACTIVE_BACKUP_VIEW_REQUIRED');
            const result=await controller.exportBackup(password);
            if(result.status==='encrypted_backup_ready'&&result.summary.revision!==workspaceRevision)return refuse('BACKUP_VIEW_STALE');
            return result;
        }),
        reviewRestore:({workspaceRevision,backup,password}={})=>exclusive(async()=>{
            invalidateRestoreReview();const generation=restoreGeneration;
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('INACTIVE_RESTORE_VIEW_REQUIRED');
            const result=await controller.reviewRestore(backup,password);
            if(generation!==restoreGeneration)return refuse('RESTORE_REVIEW_INVALIDATED');
            if(result.status==='workspace_restore_review'){
                if(result.proposal.currentRevision!==workspaceRevision)return refuse('RESTORE_VIEW_STALE');
                restoreReview=structuredClone(result);
            }
            return result;
        }),
        // Cancellation revokes the session-owned review, not just the
        // rendered panel. A stale approval must never survive cancellation.
        invalidateRestoreReview,
        cancelRestore:()=>exclusive(async()=>{
            invalidateRestoreReview();
            return {status:'workspace_restore_cancelled'};
        }),
        acceptRestore:({workspaceRevision,backup,password,safetyBackup,safetyPassword,fingerprint,accepted,safetySaved}={})=>exclusive(async()=>{
            if(accepted!==true||safetySaved!==true||!restoreReview||
                fingerprint!==restoreReview.approvalFingerprint||workspaceRevision!==restoreReview.proposal.currentRevision)
                return refuse('EXACT_RESTORE_APPROVAL_AND_SAFETY_COPY_REQUIRED');
            const reviewed=restoreReview,generation=restoreGeneration;
            const current=await read();
            if(generation!==restoreGeneration||restoreReview!==reviewed)return refuse('RESTORE_REVIEW_INVALIDATED');
            if(current.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('RESTORE_VIEW_STALE');
            const result=await controller.restoreBackup({backup,password,safetyBackup,safetyPassword,
                review:reviewed,approval:{accepted:true,fingerprint}});
            if(result.status==='workspace_restored'){
                selected=null;lastCommit=null;planReview=null;preview=null;restoreReview=null;
                await read();
            }else if(result.reason!=='RESTORE_PERSISTENCE_RESULT_UNKNOWN')restoreReview=null;
            return result;
        }),
        reviewCreatePlan:({workspaceRevision,operation,preferences,kind,input,configuration,calendar}={})=>exclusive(async()=>{
            planReview=null;preview=null;
            await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(screen?.status)||
                screen.workspaceRevision!==workspaceRevision)return refuse('PLAN_CREATION_STALE');
            if(screen.selectionLocked)return refuse('ACTIVE_WORKOUT_LOCK');
            if(!['create_program','create_cycle','create_continuous'].includes(operation)||
                !['automatic','explicit'].includes(kind)||!preferences||!input||!calendar)
                return refuse('NORMALIZED_CREATION_CHOICES_REQUIRED');
            if(calendar.mode==='strict'&&(dayNumber(calendar.anchorDate)===null||dayNumber(today())===null||calendar.anchorDate<today()))
                return refuse('CREATION_SCHEDULE_START_MUST_NOT_PRECEDE_TODAY');
            const ids=preferences.personalExerciseIds??[];
            if(!Array.isArray(ids)||ids.length>30||new Set(ids).size!==ids.length)return refuse('INVALID_PERSONAL_EXERCISE_CHOICES');
            const snapshots=ids.map(id=>screen.personalExerciseOptions?.find(x=>x.entry.id===id));
            if(ids.length&&(kind!=='automatic'||snapshots.some(x=>!x)))
                return refuse('EXACT_BUILDER_PERSONAL_EQUIPMENT_REQUIRED');
            const request={operation,expectedWorkspaceRevision:workspaceRevision,targetPolicyVersion:'rewrite-v1',
                newPlanId:newId(),preferences:structuredClone(preferences),
                construction:{kind,preferences:structuredClone(preferences),input:{...structuredClone(input),catalog:ids.length?[...EXERCISES,...snapshots.map(x=>x.entry)]:EXERCISES,
                    ...(ids.length?{personalExerciseChoices:snapshots.map(x=>({exerciseId:x.entry.id,baseExerciseId:x.definition.baseExerciseId}))}:{})}},
                calendar:structuredClone(calendar),recordConstructionRecipe:true,
                ...(operation==='create_continuous'?{configuration:structuredClone(configuration)}:{})};
            const review=await controller.reviewPlan(request);
            if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
            return review;
        }),
        reviewReconstruction:({workspaceRevision,operation,calendar,migrationChoices,fromWeekId,restartScope,allowDoseReduction,mainLift}={})=>exclusive(async()=>{
            planReview=null;preview=null;
            await read();
            if(screen?.status!=='training_screen_ready'||screen.workspaceRevision!==workspaceRevision)
                return refuse('PLAN_RECONSTRUCTION_STALE');
            if(screen.selectionLocked)return refuse('ACTIVE_WORKOUT_LOCK');
            if(!['optimize','refresh','restart','duplicate','restart_archived'].includes(operation))
                return refuse('INVALID_RECONSTRUCTION_OPERATION');
            if(allowDoseReduction!==undefined&&(allowDoseReduction!==true||!['refresh','restart'].includes(operation)||restartScope!==undefined||migrationChoices!==undefined))
                return refuse('INVALID_DOSE_REDUCTION_REVIEW');
            const p=screen.view.plan,copy=['restart','duplicate'].includes(operation);
            if(restartScope!==undefined){
                if(operation!=='restart'||!['original_round','original_round_keep_draft'].includes(restartScope)||fromWeekId!==undefined||migrationChoices!==undefined||!calendar)
                    return refuse('INVALID_RESTART_SCOPE');
                const review=await controller.reviewPlan({operation,sourcePlanId:p.id,expectedWorkspaceRevision:workspaceRevision,
                    expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,newPlanId:newId(),
                    calendar:structuredClone(calendar),restartScope});
                if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
                return review;
            }
            if(fromWeekId!==undefined&&(!['optimize','refresh'].includes(operation)||typeof fromWeekId!=='string'))return refuse('INVALID_RECONSTRUCTION_SUFFIX');
            const fromIndex=fromWeekId===undefined?-1:p.weeks.findIndex(w=>w.id===fromWeekId);
            if(fromWeekId!==undefined&&(fromIndex<0||p.weeks.slice(fromIndex).some(w=>w.status!=='planned')))return refuse('INVALID_RECONSTRUCTION_SUFFIX');
            if(operation==='restart_archived'){
                if(!screen.hasArchivedLoadReference||calendar?.mode!=='flexible'||
                    !['lower','upper','exact_only'].includes(migrationChoices?.engineRirResolution))
                    return refuse('EXACT_ARCHIVED_RESTART_CHOICES_REQUIRED');
                const review=await controller.reviewPlan({operation,sourcePlanId:p.id,expectedWorkspaceRevision:workspaceRevision,
                    expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,newPlanId:newId(),calendar:structuredClone(calendar),
                    engineRirResolution:migrationChoices.engineRirResolution,reviewAdvanced:migrationChoices.reviewAdvanced===true});
                if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
                return review;
            }
            if(['optimize','refresh'].includes(operation)&&p.weeks.at(-1)?.renewedTopologyDecision&&
                typeof controller.reviewRenewedOrdinaryReconstruction==='function'){
                const scope=(fromIndex>=0?p.weeks.slice(fromIndex):p.weeks.filter(w=>w.status==='planned')).map(w=>w.id);
                return controller.reviewRenewedOrdinaryReconstruction({operation,expectedWorkspaceRevision:workspaceRevision,
                    sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:scope});
            }
            const saved=await restoreSavedConstruction(p,EXERCISES);
            if(saved.status!=='saved_construction_ready'){
                if(!copy&&screen.hasArchivedConstructionReference&&migrationChoices!==undefined){
                    const review=await controller.reviewMigratedPlan({planId:p.id,expectedWorkspaceRevision:workspaceRevision,
                        operation,volumeApproach:migrationChoices.volumeApproach,
                        allowTricepsOnLower:migrationChoices.allowTricepsOnLower,...(fromWeekId!==undefined?{fromWeekId}:{})},EXERCISES);
                    if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
                    return review;
                }
                if(!copy&&saved.reason==='SAVED_CONSTRUCTION_STALE'&&p.continuous&&!p.customCatalogSnapshots&&
                    !p.legacyContinuousRehearsal&&typeof controller.reviewRenewedOrdinaryReconstruction==='function'){
                    const scope=(fromIndex>=0?p.weeks.slice(fromIndex):p.weeks.filter(w=>w.status==='planned')).map(w=>w.id);
                    return controller.reviewRenewedOrdinaryReconstruction({operation,expectedWorkspaceRevision:workspaceRevision,
                        sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:scope});
                }
                return saved;
            }
            if(copy&&!calendar)return refuse('COPY_SCHEDULE_REVIEW_REQUIRED');
            // Another version of a main lift on its day, for the weeks still to
            // come; every other lift of those weeks stays (plan-operations.mjs).
            if(mainLift!==undefined){
                if(operation!=='refresh'||p.continuous||saved.construction.kind!=='automatic')return refuse('MAIN_LIFT_CHANGE_UNSUPPORTED');
                const blocks=new Set(p.weeks.filter((w,i)=>i>=fromIndex&&w.status==='planned').map(w=>w.blockId));let changed=0;
                for(const phase of saved.construction.input.phases)if(blocks.has(phase.id)&&phase.anchors?.length){
                    // A peak builds to and tests the lift itself, so its heavy day keeps it.
                    if(phase.phase==='peak'&&phase.anchors.some(a=>a.dayId===mainLift.dayId&&a.exerciseId===mainLift.from&&a.role==='primary_strength'))continue;
                    const next=changeMainLift(phase.anchors,mainLift);if(next){phase.anchors=next;changed++;}
                }
                if(!changed)return refuse('MAIN_LIFT_CHANGE_UNSUPPORTED');
            }
            const scope=(fromIndex>=0?p.weeks.slice(fromIndex):p.weeks.filter(w=>w.status==='planned')).map(w=>w.id);
            if(!copy&&!scope.length)return refuse('NO_UNISSUED_WEEKS');
            const request={operation,expectedWorkspaceRevision:workspaceRevision,sourcePlanId:p.id,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
                construction:saved.construction,recordConstructionRecipe:true,
                ...(allowDoseReduction===true?{reviewedDoseReduction:true}:{}),...(mainLift!==undefined?{retentionMode:'constructive'}:{}),
                ...(saved.construction.input.seedRetainedRoster===true||saved.construction.kind==='automatic'&&p.customCatalogSnapshots?.length||p.weeks.some(w=>(w.reviewedPairEdit===true||w.sessions.some(s=>s.executionGroups?.length))&&(copy||w.status==='planned'))?{retentionMode:'constructive'}:{}),
                ...(copy?{newPlanId:newId(),calendar:structuredClone(calendar)}:{scopeWeekIds:scope})};
            const review=await controller.reviewPlan(request);
            if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
            return review;
        }),
        // Explicit boundary event, invoked by the UI owner only after
        // feature acceptance. No mutation from read(), mount or previews.
        applyAutomaticMinorCoachBoundary:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('AUTOMATIC_MINOR_COACH_STALE_OR_ACTIVE');
            if(planReview||preview||coachingDeclineRetry||coachingUndoRetry)
                return refuse('AUTOMATIC_MINOR_COACH_REVIEW_IN_PROGRESS');
            const result=await controller.applyAutomaticMinorCoachBoundary({planId:current.selectedPlanId,
                expectedWorkspaceRevision:workspaceRevision,asOf:clock().wallMs});
            if(['transaction_committed','transaction_already_applied'].includes(result.status)){
                lastCommit={id:result.receipt.id,workspaceRevision:result.workspace.revision,undoId:newId(),previousSelected:selected};
                await read();
            }
            return result;
        }),
        reviewNextBlock:({workspaceRevision,userDirectedChanges=[],reviewTemporaryAccessoryOmission,reconsideredDeclineId}={})=>exclusive(async()=>{
            planReview=null;preview=null;
            await read();
            if(screen?.status!=='training_screen_ready'||screen.workspaceRevision!==workspaceRevision)
                return refuse('RENEWAL_VIEW_STALE');
            if(screen.selectionLocked)return refuse('ACTIVE_WORKOUT_LOCK');
            const p=screen.view.plan;
            if(!p.continuous)return refuse('CONTINUOUS_PLAN_REQUIRED');
            if(reviewTemporaryAccessoryOmission!==undefined&&(reviewTemporaryAccessoryOmission!==true||p.legacyContinuousRehearsal))
                return refuse('TEMPORARY_RECOVERY_OMISSION_SCOPE_REQUIRED');
            if(p.weeks.some(w=>w.status!=='completed'))return refuse('TRAINING_BOUNDARY_NOT_COMPLETED');
            if(reconsideredDeclineId!==undefined){
                if(typeof reconsideredDeclineId!=='string'||!reconsideredDeclineId||userDirectedChanges.length||reviewTemporaryAccessoryOmission!==undefined)
                    return refuse('EXACT_COACHING_RECONSIDERATION_REQUIRED');
                const result=await controller.reviewReconsideredRenewal({workspaceRevision,planId:p.id,
                    declineId:reconsideredDeclineId,asOf:clock().wallMs});
                if(result.status==='renewal_review_ready')
                    planReview={review:structuredClone(result.review),id:newId(),reconsideredDeclineId};
                return result;
            }
            if(p.legacyContinuousRehearsal&&!p.legacyQueuedRenewal){
                if(p.continuous.preset==='auto_coach'){
                    const review=await controller.reviewPlan({operation:'advance_legacy_queued_round',sourcePlanId:p.id,
                        expectedWorkspaceRevision:workspaceRevision,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
                        asOf:clock().wallMs,userDirectedChanges:structuredClone(userDirectedChanges)});
                    if(review.status==='operation_review'){
                        planReview={review:structuredClone(review),id:newId()};
                        return {status:'renewal_review_ready',action:'review_queued_round',review,mayAutoApply:false};
                    }
                    return review;
                }
                const result=await controller.reviewLegacyContinuousRenewal({planId:p.id,expectedWorkspaceRevision:workspaceRevision,
                    asOf:clock().wallMs,blockId:'renewal-'+newId()},EXERCISES);
                if(result.status==='renewal_review_ready')planReview={review:structuredClone(result.review),id:newId()};
                return result;
            }
            const inputs=await deriveBrowserRenewalInputs(p,EXERCISES,'renewal-'+newId());
            if(inputs.status!=='renewal_inputs_ready')return inputs;
            const result=await controller.reviewRenewal({planId:p.id,expectedWorkspaceRevision:workspaceRevision,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,asOf:clock().wallMs,
                templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,
                restorationConstraints:inputs.restorationConstraints,
                ...(reviewTemporaryAccessoryOmission===true?{reviewTemporaryAccessoryOmission:true}:{})});
            if(result.status==='renewal_review_ready')planReview={review:structuredClone(result.review),id:newId()};
            return result;
        }),
        reviewFutureIntentBoundary:({workspaceRevision}={})=>exclusive(async()=>{
            planReview=null;preview=null;
            await read();
            if(screen?.status!=='training_screen_ready'||screen.workspaceRevision!==workspaceRevision)
                return refuse('FUTURE_INTENT_VIEW_STALE');
            if(screen.selectionLocked)return refuse('ACTIVE_WORKOUT_LOCK');
            const p=screen.view.plan;
            const review=await controller.reviewPlan({operation:'advance_future_intent',
                expectedWorkspaceRevision:screen.workspaceRevision,sourcePlanId:p.id,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
                asOf:clock().wallMs,blockId:'future-'+newId()});
            if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
            return review;
        }),
        reviewFutureTopology:({workspaceRevision,futureTopology}={})=>exclusive(async()=>{
            planReview=null;preview=null;
            await read();
            if(screen?.status!=='training_screen_ready'||screen.workspaceRevision!==workspaceRevision)
                return refuse('FUTURE_TOPOLOGY_VIEW_STALE');
            if(screen.selectionLocked)return refuse('ACTIVE_WORKOUT_LOCK');
            const p=screen.view.plan;
            const review=await controller.reviewPlan({operation:'advance_future_topology',
                expectedWorkspaceRevision:screen.workspaceRevision,sourcePlanId:p.id,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
                asOf:clock().wallMs,blockId:'topology-'+newId(),futureTopology:structuredClone(futureTopology)});
            if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
            return review;
        }),
        readCoachingDecisionHistory:({workspaceRevision,offset=0,limit=20}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision)
                return refuse('COACHING_HISTORY_STALE');
            return controller.readCoachingDecisionHistory({workspaceRevision,planId:current.selectedPlanId,offset,limit});
        }),
        undoCoachingDecision:({workspaceRevision,operationId,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||typeof operationId!=='string'||!operationId)
                return refuse('EXACT_COACHING_DECISION_UNDO_REQUIRED');
            const current=await read();
            const retry=coachingUndoRetry;
            if(retry&&(retry.operationId!==operationId||retry.expectedWorkspaceRevision!==workspaceRevision||
                retry.planId!==current?.selectedPlanId))return refuse('COACHING_DECISION_UNDO_RETRY_REQUIRED');
            if(!retry&&(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked))
                return refuse('COACHING_HISTORY_STALE');
            const request=retry??{operationId,planId:current.selectedPlanId,expectedWorkspaceRevision:workspaceRevision,
                undoId:newId(),recordedAt:clock().wallMs,accepted:true};
            coachingUndoRetry=request;
            const result=await controller.undoCoachingDecision(request);
            if(['transaction_undone','transaction_already_applied'].includes(result.status)){
                coachingUndoRetry=null;lastCommit=null;planReview=null;preview=null;await read();
            }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')coachingUndoRetry=null;
            return result;
        }),
        declineCoachingReview:({fingerprint,declined}={})=>exclusive(async()=>{
            const retry=coachingDeclineRetry;
            if(declined!==true||!(retry??planReview)||
                fingerprint!==(retry?.review??planReview.review).approvalFingerprint)
                return refuse('EXACT_COACHING_DECLINE_REQUIRED');
            const pending=retry??{review:structuredClone(planReview.review),
                request:{operationId:planReview.id,fingerprint,declined:true,recordedAt:clock().wallMs}};
            coachingDeclineRetry=pending;
            const result=await controller.declineCoachingReview(pending.review,pending.request);
            if(['coaching_decline_recorded','coaching_decline_already_recorded'].includes(result.status)){
                coachingDeclineRetry=null;planReview=null;lastCommit=null;preview=null;await read();
            }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')coachingDeclineRetry=null;
            return result;
        }),
        acceptPlanSettings:({fingerprint,accepted,queuedPreferenceFingerprint,queuedDoseLossFingerprint,futureIntentConsentFingerprint,futureTopologyConsentFingerprint,reconsideredDeclineId}={})=>exclusive(async()=>{
            if(coachingDeclineRetry)return refuse('COACHING_DECLINE_RETRY_REQUIRED');
            if(accepted!==true||!planReview||fingerprint!==planReview.review.approvalFingerprint)
                return refuse('EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
            const {review,id}=planReview;
            if(planReview.reconsideredDeclineId!==undefined&&reconsideredDeclineId!==planReview.reconsideredDeclineId)
                return refuse('EXACT_COACHING_RECONSIDERATION_REQUIRED');
            const queued=review.proposal.operation==='advance_legacy_queued_round';
            if(queued&&(queuedPreferenceFingerprint!==review.proposal.transition.preferenceFingerprint||
                queuedDoseLossFingerprint!==review.proposal.transition.doseLossFingerprint))
                return refuse('EXACT_QUEUED_PREFERENCE_AND_DOSE_CONSENT_REQUIRED');
            const future=review.proposal.operation==='advance_future_intent';
            if(future&&futureIntentConsentFingerprint!==review.proposal.transition.futureIntentConsentFingerprint)
                return refuse('EXACT_FUTURE_INTENT_CONSENT_REQUIRED');
            const topology=review.proposal.operation==='advance_future_topology';
            if(topology&&futureTopologyConsentFingerprint!==review.proposal.transition.futureTopologyConsentFingerprint)
                return refuse('EXACT_FUTURE_TOPOLOGY_CONSENT_REQUIRED');
            const libraryChange=review.proposal.operation==='manage_library_disposition';
            const result=await controller.acceptPlan(review,{accepted:true,fingerprint,
                ...(reconsideredDeclineId!==undefined?{reconsideredDeclineId}:{}),
                ...(queued?{queuedPreferenceFingerprint,queuedDoseLossFingerprint}:{}),
                ...(future?{futureIntentConsentFingerprint}:{}),...(topology?{futureTopologyConsentFingerprint}:{})},id,{selectPlan:!libraryChange,recordedAt:clock().wallMs});
            if(['transaction_committed','transaction_already_applied'].includes(result.status)){
                lastCommit={id,workspaceRevision:result.workspace.revision,undoId:newId(),previousSelected:selected};
                if(!libraryChange)selected=result.receipt.planId;
                planReview=null;preview=null;await read();
            }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')planReview=null;
            return result;
        }),
        readPlanUndo:({workspaceRevision,planId}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
            return controller.readPlanUndo({workspaceRevision,planId:planId??current.selectedPlanId});
        }),
        undoPlanSettings:({workspaceRevision,accepted,operationId,planId}={})=>exclusive(async()=>{
            if(accepted!==true)return refuse('EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
            if(!lastCommit||lastCommit.workspaceRevision!==workspaceRevision){
                // Cold reopen must name the exact durable receipt. Merely
                // showing an Undo button or loading the screen is not consent.
                if(typeof operationId!=='string'||!operationId)return refuse('EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
                const current=await read();
                if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                    return refuse('EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
                const recovered=await controller.readPlanUndo({workspaceRevision,planId:planId??current.selectedPlanId});
                if(recovered.status!=='plan_undo_available'||recovered.operationId!==operationId)
                    return refuse('EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
                lastCommit={id:operationId,workspaceRevision,undoId:newId(),previousSelected:null};
            }
            if(operationId!==undefined&&operationId!==lastCommit.id)return refuse('EXACT_PLAN_SETTINGS_UNDO_REQUIRED');
            const result=await controller.undoPlan({operationId:lastCommit.id,undoId:lastCommit.undoId,
                expectedWorkspaceRevision:workspaceRevision,accepted:true,recordedAt:clock().wallMs});
            if(['transaction_undone','transaction_already_applied'].includes(result.status)){
                selected=result.workspace?.selectedTrainingPlanId??lastCommit.previousSelected;
                lastCommit=null;planReview=null;preview=null;await read();
            }
            return result;
        }),
        // Background Today analysis must not occupy the command lane or
        // overwrite screen selection after navigation. The controller checks
        // the complete saved snapshot; the session checks the visible source.
        readTodayOutlook:async({workspaceRevision,planId,planRevision,sessionId}={})=>{
            try{
                const date=today();
                const matches=s=>s?.status==='training_screen_ready'&&!s.selectionLocked&&
                    s.workspaceRevision===workspaceRevision&&s.selectedPlanId===planId&&
                    s.view?.planRevision===planRevision&&s.view?.calendar?.next?.id===sessionId&&s.view?.calendar?.today===date;
                if(pending||!matches(screen))return refuse('TODAY_OUTLOOK_VIEW_STALE_OR_ACTIVE');
                const result=await controller.readTodayOutlook({workspaceRevision,planId,planRevision,sessionId,today:date});
                return !pending&&matches(screen)&&today()===date?result:refuse('TODAY_OUTLOOK_VIEW_STALE_OR_ACTIVE');
            }catch(error){return refuse(error?.code??error?.message??'TODAY_OUTLOOK_READ_FAILED');}
        },
        readTodayReadiness:async({workspaceRevision,planId,planRevision,sessionId}={})=>{
            if(pending)return refuse('TRAINING_COMMAND_PENDING');
            try{
                const current=screen,date=today();
                if(current?.status!=='training_screen_ready'||current.selectionLocked||
                    current.workspaceRevision!==workspaceRevision||current.selectedPlanId!==planId||
                    current.view?.planRevision!==planRevision||current.view?.calendar?.next?.id!==sessionId||
                    current.view?.calendar?.today!==date)return refuse('TODAY_READINESS_VIEW_STALE_OR_ACTIVE');
                const result=await controller.readTodayReadiness({workspaceRevision,planId,planRevision,sessionId,today:date,asOf:clock().wallMs,catalog:EXERCISES});
                if(pending||screen?.workspaceRevision!==workspaceRevision||screen?.selectedPlanId!==planId||
                    screen?.view?.calendar?.next?.id!==sessionId||today()!==date)return refuse('TODAY_READINESS_VIEW_STALE_OR_ACTIVE');
                return result;
            }catch(error){return refuse(error?.code??error?.message??'TODAY_READINESS_READ_FAILED');}
        },
        readLoggerHistory:({workspaceRevision,workoutId,workoutRevision}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.workoutId!==workoutId||active.revision!==workoutRevision)
                return refuse('LOGGER_HISTORY_VIEW_STALE');
            const result=await controller.readLoggerHistory({workspaceRevision,workoutId,workoutRevision});
            if(result.status==='logger_history_ready'&&(result.workspaceRevision!==workspaceRevision||
                result.workoutId!==workoutId||result.workoutRevision!==workoutRevision))return refuse('LOGGER_HISTORY_VIEW_STALE');
            return result;
        }),
        readPerformanceDashboard:({workspaceRevision,scope=null,volume=false}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision)return refuse('PERFORMANCE_VIEW_STALE');
            const asOf=clock().wallMs;
            const result=await controller.readPerformanceDashboard({scope,...(volume?{volumeAsOf:asOf,catalog:EXERCISES}:{overviewAsOf:asOf,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone})});
            if(result.status==='performance_dashboard_ready'&&result.workspaceRevision!==workspaceRevision)
                return refuse('PERFORMANCE_VIEW_STALE');
            return result;
        }),
        reviewSavedExerciseSwap:({workspaceRevision,weekId,dayId,slotId,exerciseId,gymId=null}={})=>exclusive(async()=>{
            planReview=null;preview=null;
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('SWAP_VIEW_STALE_OR_ACTIVE');
            const review=await controller.reviewSavedExerciseSwap({workspaceRevision,planId:current.selectedPlanId,weekId,dayId,slotId,exerciseId,
                gymId,catalog:EXERCISES,asOf:clock().wallMs});
            if(review.status==='operation_review')planReview={review:structuredClone(review),id:newId()};
            return review;
        }),
        readExerciseAlternatives:({workspaceRevision,weekId,dayId,slotId,gymId=null}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.status!=='training_screen_ready'||current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('SWAP_VIEW_STALE_OR_ACTIVE');
            return controller.readExerciseAlternatives({workspaceRevision,planId:current.selectedPlanId,weekId,dayId,slotId,
                gymId,catalog:EXERCISES,asOf:clock().wallMs});
        }),
        // outsidePlan: extra work beyond today's plan, logged as done (scheduled-workout).
        readLiveAdditionOptions:({workspaceRevision,workoutRevision,outsidePlan}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)return refuse('WORKOUT_VIEW_STALE');
            return controller.readLiveAdditionOptions({expectedWorkspaceRevision:workspaceRevision,expectedRevision:workoutRevision,...(outsidePlan===true?{outsidePlan:true}:{})});
        }),
        readLiveSubstitutionOptions:({workspaceRevision,workoutRevision,sourceSlotId}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)return refuse('WORKOUT_VIEW_STALE');
            return controller.readLiveSubstitutionOptions({expectedWorkspaceRevision:workspaceRevision,expectedRevision:workoutRevision,sourceSlotId});
        }),
        reviewLiveSubstitution:({workspaceRevision,workoutRevision,choice}={})=>exclusive(async()=>{
            substitutionReview=null;const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)return refuse('WORKOUT_VIEW_STALE');
            const reviewed=await controller.reviewLiveSubstitution({expectedWorkspaceRevision:workspaceRevision,expectedRevision:workoutRevision,
                choice:{...structuredClone(choice),slotId:'live-replace:'+newId()}});
            if(reviewed.status==='live_substitution_review')substitutionReview={workspaceRevision,review:structuredClone(reviewed),request:null};
            return reviewed;
        }),
        reviewLiveSubstitutionUndo:({workspaceRevision,workoutRevision,sourceSlotId}={})=>exclusive(async()=>{
            substitutionReview=null;const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)return refuse('WORKOUT_VIEW_STALE');
            const reviewed=await controller.reviewLiveSubstitutionUndo({expectedWorkspaceRevision:workspaceRevision,expectedRevision:workoutRevision,sourceSlotId});
            if(reviewed.status==='live_substitution_undo_review')substitutionReview={workspaceRevision,review:structuredClone(reviewed),request:null};
            return reviewed;
        }),
        acceptLiveSubstitution:({workspaceRevision,review,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||substitutionReview?.workspaceRevision!==workspaceRevision||JSON.stringify(review)!==JSON.stringify(substitutionReview.review))
                return refuse('EXACT_LIVE_SUBSTITUTION_APPROVAL_REQUIRED');
            if(!substitutionReview.request){
                const current=await read(),active=workoutView(current)?.activeWorkout;
                if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==review.revision)return refuse('WORKOUT_VIEW_STALE');
                const sample=clock(),projection=await controller.reviewClock(sample);
                if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
                substitutionReview.request={expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                    event:{id:newId(),workoutId:active.workoutId,expectedRevision:active.revision,at:projection.logicalNow,
                        type:substitutionReview.review.status==='live_substitution_undo_review'?'undo_live_substitution':'replace_live_exercise',review:structuredClone(substitutionReview.review),approved:true}};
            }
            const result=await controller.event(substitutionReview.request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')substitutionReview=null;
            if(result.status==='training_ready')await read();
            return result;
        }),
        reviewLiveExerciseAddition:({workspaceRevision,workoutRevision,choice,outsidePlan}={})=>exclusive(async()=>{
            additionReview=null;const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)return refuse('WORKOUT_VIEW_STALE');
            const reviewed=await controller.reviewLiveExerciseAddition({expectedWorkspaceRevision:workspaceRevision,expectedRevision:workoutRevision,
                choice:{...structuredClone(choice),slotId:'live-add:'+newId()},...(outsidePlan===true?{outsidePlan:true}:{})});
            if(reviewed.status==='live_exercise_addition_review')additionReview={workspaceRevision,review:structuredClone(reviewed),request:null};
            return reviewed;
        }),
        acceptLiveExerciseAddition:({workspaceRevision,review,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||additionReview?.workspaceRevision!==workspaceRevision||JSON.stringify(review)!==JSON.stringify(additionReview.review))
                return refuse('EXACT_LIVE_ADDITION_APPROVAL_REQUIRED');
            if(!additionReview.request){
                const current=await read(),active=workoutView(current)?.activeWorkout;
                if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==review.revision)return refuse('WORKOUT_VIEW_STALE');
                const sample=clock(),projection=await controller.reviewClock(sample);
                if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
                additionReview.request={expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                    event:{id:newId(),workoutId:active.workoutId,expectedRevision:active.revision,at:projection.logicalNow,
                        type:'add_live_exercise',review:structuredClone(additionReview.review),approved:true}};
            }
            const result=await controller.event(additionReview.request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')additionReview=null;
            if(result.status==='training_ready')await read();
            return result;
        }),
        // outsidePlan: a set beyond what today's plan has room for, logged as extra work.
        reviewLiveSetAddition:({workspaceRevision,workoutRevision,slotId,outsidePlan}={})=>exclusive(async()=>{
            supplementalReview=null;const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)return refuse('WORKOUT_VIEW_STALE');
            const reviewed=await controller.reviewLiveSetAddition({expectedWorkspaceRevision:workspaceRevision,expectedRevision:workoutRevision,choice:{slotId},
                ...(outsidePlan===true?{outsidePlan:true}:{})});
            if(reviewed.status==='live_set_addition_review')supplementalReview={review:structuredClone(reviewed),request:null};
            return reviewed;
        }),
        acceptLiveSetAddition:({review,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!supplementalReview||JSON.stringify(review)!==JSON.stringify(supplementalReview.review))
                return refuse('EXACT_SUPPLEMENTAL_SET_APPROVAL_REQUIRED');
            if(!supplementalReview.request){
                const current=await read(),active=workoutView(current)?.activeWorkout;
                if(!active||current.workspaceRevision!==review.workspaceRevision||active.revision!==review.workoutRevision)return refuse('WORKOUT_VIEW_STALE');
                const sample=clock(),projection=await controller.reviewClock(sample);
                if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
                supplementalReview.request={expectedWorkspaceRevision:review.workspaceRevision,today:today(),clockSample:sample,event:{
                    id:newId(),workoutId:active.workoutId,expectedRevision:active.revision,at:projection.logicalNow,
                    type:'add_live_set',review:structuredClone(review),approved:true}};
            }
            const result=await controller.event(supplementalReview.request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')supplementalReview=null;
            if(result.status==='training_ready')await read();
            return result;
        }),
        invalidateManualAmplifierReview,
        reviewManualAmplifier:({workspaceRevision,workoutRevision,slotId,type,straightOnly=false}={})=>exclusive(async()=>{
            invalidateManualAmplifierReview();const generation=manualAmplifierGeneration,current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)return refuse('WORKOUT_VIEW_STALE');
            const projection=await controller.reviewClock(clock()),base=active.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='working').at(-1);
            if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
            if(!base||base.status!=='performed'||projection.logicalNow>base.completedAt+30000)return refuse('MANUAL_AMPLIFIER_REST_WINDOW_EXPIRED');
            const request={expectedWorkspaceRevision:workspaceRevision,expectedRevision:workoutRevision};
            let reviewed=await controller.reviewManualAmplifier({...request,choice:{slotId,type,recordHold:true}});
            // A normal amplifier action may present a pending straight-set
            // review; otherwise request the separate extension review. A
            // dedicated straight-only action must never open that review.
            if(generation!==manualAmplifierGeneration)return refuse('MANUAL_AMPLIFIER_REVIEW_REVOKED');
            if(!straightOnly&&reviewed.reason==='MANUAL_AMPLIFIER_HOLD_NOT_PENDING')
                reviewed=await controller.reviewManualAmplifier({...request,choice:{slotId,type}});
            if(generation!==manualAmplifierGeneration)return refuse('MANUAL_AMPLIFIER_REVIEW_REVOKED');
            if(['manual_amplifier_review','manual_amplifier_hold_review'].includes(reviewed.status))manualAmplifierReview={review:structuredClone(reviewed),request:null};
            return reviewed;
        }),
        acceptManualAmplifier:({review,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!manualAmplifierReview||JSON.stringify(review)!==JSON.stringify(manualAmplifierReview.review))
                return refuse('EXACT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED');
            const approved=manualAmplifierReview,generation=manualAmplifierGeneration;
            if(!approved.request){
                const current=await read(),active=workoutView(current)?.activeWorkout;
                if(!active||current.workspaceRevision!==review.workspaceRevision||active.revision!==review.workoutRevision)return refuse('WORKOUT_VIEW_STALE');
                const sample=clock(),projection=await controller.reviewClock(sample);
                if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
                if(generation!==manualAmplifierGeneration||manualAmplifierReview!==approved)return refuse('MANUAL_AMPLIFIER_REVIEW_REVOKED');
                approved.request={expectedWorkspaceRevision:review.workspaceRevision,today:today(),clockSample:sample,event:{
                    id:newId(),workoutId:active.workoutId,expectedRevision:active.revision,at:projection.logicalNow,
                    type:review.status==='manual_amplifier_hold_review'?'record_manual_amplifier_hold':'start_manual_amplifier',review:structuredClone(review),approved:true}};
            }
            if(generation!==manualAmplifierGeneration||manualAmplifierReview!==approved)return refuse('MANUAL_AMPLIFIER_REVIEW_REVOKED');
            const result=await controller.event(approved.request);
            if(manualAmplifierReview===approved&&result.reason!=='PERSISTENCE_RESULT_UNKNOWN')invalidateManualAmplifierReview();
            if(result.status==='training_ready')await read();return result;
        }),
        removeLiveSet:({workspaceRevision,workoutRevision,rowId,accepted}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(accepted!==true||!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision||
                !active.rows.some(r=>r.id===rowId&&r.manualSupplementalSet===true&&r.status==='pending'))
                return refuse('ONLY_PENDING_SUPPLEMENTAL_SET_CAN_BE_REMOVED');
            const sample=clock(),projection=await controller.reviewClock(sample);
            if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
            const result=await controller.event({expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,event:{
                id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,at:projection.logicalNow,type:'remove_live_set',rowId,approved:true}});
            if(result.status==='training_ready')await read();return result;
        }),
        invalidateWorkoutEquipmentReview,
        readWorkoutEquipment:({workspaceRevision,slotId}={})=>exclusive(async()=>{
            invalidateWorkoutEquipmentReview();
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision)return refuse('WORKOUT_VIEW_STALE');
            const row=active.rows.find(r=>r.identity.slotId===slotId&&r.kind==='working'&&r.status==='pending');
            if(!row)return refuse('PENDING_WORKING_SET_REQUIRED');
            const saved=await controller.readGyms();
            if(saved.status!=='gym_registry_ready'||saved.workspaceRevision!==workspaceRevision)return refuse('GYM_VIEW_STALE');
            const gym=saved.registry.gyms.find(g=>g.id===row.identity.gymId&&g.active);
            const movement=gym?.movements.find(m=>m.exerciseId===row.identity.exerciseId);
            const variants=(movement?.variants??[]).filter(v=>v.active).map(v=>({
                id:v.id,label:v.label,attachments:v.attachments,defaultAttachmentId:v.defaultAttachmentId,
                ...registeredSetupMetadata(v),
                unit:gym.stocks.find(s=>s.id===v.stockId)?.inventory.unit}));
            return {status:'workout_equipment_ready',workspaceRevision,workoutRevision:active.revision,
                slotId,identity:row.identity,gymLabel:gym?.label??row.identity.gymId,variants,sourceEventId:effectiveEquipmentSwitches(active.events,slotId)?.at(-1)?.id??null};
        }),
        reviewWorkoutEquipment:({workspaceRevision,workoutRevision,slotId,equipmentInstanceId,attachmentId,calibrationLoad,sourceEventId,allowPartial=false,allowWarmups=false,allowRampResize=false,allowWarmupRestart=false,allowTechnique=false,allowLiveCoaching=false,allowTopBackoff=false}={})=>exclusive(async()=>{
            invalidateWorkoutEquipmentReview();const generation=switchGeneration;
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)return refuse('WORKOUT_VIEW_STALE');
            const request={expectedWorkspaceRevision:workspaceRevision,expectedRevision:workoutRevision,slotId,
                ...(sourceEventId?{sourceEventId}:{equipmentInstanceId,attachmentId,calibrationLoad,allowPartial,
                    allowWarmups,allowRampResize,allowWarmupRestart,allowTechnique,allowLiveCoaching,allowTopBackoff})};
            const review=sourceEventId?await controller.reviewEquipmentSwitchUndo(request):await controller.reviewEquipmentSwitch(request);
            if(generation!==switchGeneration)return refuse('EQUIPMENT_SWITCH_REVIEW_REVOKED');
            if(['equipment_switch_review','equipment_switch_undo_review'].includes(review.status))
                switchReview={workspaceRevision,review:structuredClone(review),request:null};
            return review;
        }),
        acceptWorkoutEquipment:({workspaceRevision,review,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!switchReview||switchReview.workspaceRevision!==workspaceRevision||
                JSON.stringify(review)!==JSON.stringify(switchReview.review))return refuse('EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
            const approved=switchReview,generation=switchGeneration;
            if(!approved.request){
                const current=await read(),active=workoutView(current)?.activeWorkout;
                if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==review.revision)
                    return refuse('WORKOUT_VIEW_STALE');
                const sample=clock(),projection=await controller.reviewClock(sample);
                if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
                if(generation!==switchGeneration||switchReview!==approved)return refuse('EQUIPMENT_SWITCH_REVIEW_REVOKED');
                approved.request={expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                    event:{id:newId(),workoutId:active.workoutId,expectedRevision:active.revision,at:projection.logicalNow,
                        type:review.status==='equipment_switch_undo_review'?'undo_equipment_switch':'switch_equipment',
                        review:structuredClone(approved.review),approved:true}};
            }
            if(generation!==switchGeneration||switchReview!==approved)return refuse('EQUIPMENT_SWITCH_REVIEW_REVOKED');
            const result=await controller.event(approved.request);
            if(switchReview===approved&&result.reason!=='PERSISTENCE_RESULT_UNKNOWN')invalidateWorkoutEquipmentReview();
            if(result.status==='training_ready')await read();
            return result;
        }),
        readArchivedNoteInventory:({workspaceRevision,offset=0,query='',filter='all'}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
            const result=await controller.readArchivedNoteInventory({offset,query,filter});
            if(result.status==='archived_note_inventory_ready'&&result.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
            return result;
        }),
        readExerciseNotes:({workspaceRevision,exerciseId}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
            const result=await controller.readExerciseNotes({exerciseId});
            if(result.status==='exercise_notes_ready'&&result.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
            return result;
        }),
        saveExerciseNote:({workspaceRevision,exerciseId,noteId=null,noteRevision=0,action,text,pinned=false,lasts}={})=>exclusive(async()=>{
            const key=JSON.stringify({kind:'exercise_library',workspaceRevision,exerciseId,noteId,noteRevision,action,text,pinned,...(lasts===undefined?{}:{lasts})});
            let request;
            if(noteRetry?.key===key)request=noteRetry.request;
            else{
                const current=await read();
                // A lift's note may be written during a workout too: both loggers
                // pin one from the lift's sheet. Notes change no training data.
                if(current?.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
                const view=await controller.readExerciseNotes({exerciseId});
                if(view.status!=='exercise_notes_ready'||view.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
                if(noteId!==null&&!view.notes.some(n=>n.id===noteId&&n.revision===noteRevision))return refuse('NOTE_VIEW_STALE');
                if(!['save','delete'].includes(action)||action==='delete'&&noteId===null)return refuse('INVALID_NOTE_ACTION');
                request={operationId:newId(),noteId:noteId??newId(),expectedNoteRevision:noteRevision,expectedWorkspaceRevision:workspaceRevision,
                    at:clock().wallMs,scope:view.scope,action,...(action==='save'?{text,pinned,...(lasts===undefined?{}:{lasts})}:{})};
                noteRetry={key,request};
            }
            const result=await controller.saveNote(request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')noteRetry=null;
            if(!['training_note_ready','training_note_already_applied'].includes(result.status))return result;
            await read();return {...result,dashboard:await controller.readExerciseNotes({exerciseId})};
        }),
        readWorkoutNotes:({workspaceRevision,workoutId,exerciseId=null}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
            const result=await controller.readWorkoutNotes({workoutId,exerciseId});
            if(result.status==='workout_notes_ready'&&result.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
            return result;
        }),
        saveWorkoutNote:({workspaceRevision,workoutId,exerciseId=null,noteId=null,noteRevision=0,action,text,pinned=false}={})=>exclusive(async()=>{
            const choices={workspaceRevision,workoutId,exerciseId,noteId,noteRevision,action,text,pinned};
            const key=JSON.stringify(choices);
            let request;
            if(noteRetry?.key===key)request=noteRetry.request;
            else{
                const current=await read();
                if(current?.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
                const view=await controller.readWorkoutNotes({workoutId,exerciseId});
                if(view.status!=='workout_notes_ready'||view.workspaceRevision!==workspaceRevision)return refuse('NOTES_VIEW_STALE');
                if(noteId!==null&&!view.notes.some(n=>n.id===noteId&&n.revision===noteRevision))return refuse('NOTE_VIEW_STALE');
                if(!['save','delete'].includes(action)||action==='delete'&&noteId===null)return refuse('INVALID_NOTE_ACTION');
                request={operationId:newId(),noteId:noteId??newId(),expectedNoteRevision:noteRevision,
                    expectedWorkspaceRevision:workspaceRevision,at:clock().wallMs,scope:view.scope,action,
                    ...(action==='save'?{text,pinned}:{})};
                noteRetry={key,request};
            }
            const result=await controller.saveNote(request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')noteRetry=null;
            if(!['training_note_ready','training_note_already_applied'].includes(result.status))return result;
            await read();return {...result,dashboard:await controller.readWorkoutNotes({workoutId,exerciseId})};
        }),
        saveWorkoutFeedback:({workspaceRevision,workoutId,exerciseId=null,slotId,previousEventId=null,feedback}={})=>exclusive(async()=>{
            const key=JSON.stringify({workspaceRevision,workoutId,exerciseId,slotId,previousEventId,feedback});
            let request;
            if(feedbackRetry?.key===key)request=feedbackRetry.request;
            else{
                const current=await read();
                if(current?.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('FEEDBACK_VIEW_STALE_OR_ACTIVE');
                const view=await controller.readWorkoutNotes({workoutId,exerciseId});
                if(view.status!=='workout_notes_ready'||view.workspaceRevision!==workspaceRevision||
                    !view.feedback.some(r=>r.slotId===slotId&&(r.event?.id??null)===previousEventId))
                    return refuse('FEEDBACK_VIEW_STALE');
                request={expectedWorkspaceRevision:workspaceRevision,event:{id:newId(),workoutId,slotId,
                    previousEventId,at:clock().wallMs,feedback:structuredClone(feedback)}};
                feedbackRetry={key,request};
            }
            const result=await controller.feedback(request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')feedbackRetry=null;
            if(result.status!=='training_ready')return result;
            await read();return {...result,dashboard:await controller.readWorkoutNotes({workoutId,exerciseId})};
        }),
        readInjuryDashboard:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.workspaceRevision!==workspaceRevision)return refuse('INJURY_VIEW_STALE');
            const result=await controller.readInjuryDashboard();
            if(result.status==='injury_dashboard_ready'&&result.workspaceRevision!==workspaceRevision)return refuse('INJURY_VIEW_STALE');
            return result;
        }),
        reviewInjuryChange:({workspaceRevision,action,report,injuryId,previousEventId=null}={})=>exclusive(async()=>{
            injuryReview=null;injuryAdjustment=null;
            const current=await read();
            if(current?.workspaceRevision!==workspaceRevision)return refuse('INJURY_VIEW_STALE');
            const event={id:newId(),injuryId:injuryId??newId(),previousEventId,at:clock().wallMs,action,
                report:action==='report'?structuredClone(report):null};
            const result=await controller.reviewInjuryChange({workspaceRevision,event});
            if(result.status==='injury_change_review')injuryReview=structuredClone(result);
            return result;
        }),
        acceptInjuryChange:({fingerprint,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!injuryReview||fingerprint!==injuryReview.approvalFingerprint)return refuse('EXACT_INJURY_APPROVAL_REQUIRED');
            const result=await controller.saveInjury(injuryReview.proposal.request);
            if(!['injury_event_ready','injury_already_applied'].includes(result.status)){
                if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')injuryReview=null;
                return result;
            }
            injuryReview=null;await read();
            return {...result,dashboard:await controller.readInjuryDashboard()};
        }),
        reviewInjuryWorkoutChange:({workspaceRevision,action,slotIds,sourceOperationId,load}={})=>exclusive(async()=>{
            injuryAdjustment=null;injuryReview=null;
            const current=await read();
            if(current?.workspaceRevision!==workspaceRevision||!current.selectionLocked)return refuse('INJURY_WORKOUT_VIEW_STALE');
            const request={operationId:newId(),expectedWorkspaceRevision:workspaceRevision,action,
                ...(action==='apply'||action==='reduce_load'?{slotIds:structuredClone(slotIds),...(action==='reduce_load'?{load}:{})}:{sourceOperationId})};
            const review=await controller.reviewCatalogInjuryAdjustment(request);
            if(review.status==='injury_adjustment_review')injuryAdjustment={request,review:structuredClone(review)};
            return review;
        }),
        acceptInjuryWorkoutChange:({fingerprint,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!injuryAdjustment||fingerprint!==injuryAdjustment.review.approvalFingerprint)return refuse('EXACT_INJURY_ADJUSTMENT_APPROVAL_REQUIRED');
            const result=await controller.applyCatalogInjuryAdjustment({...injuryAdjustment,
                approval:{accepted:true,fingerprint},clockSample:clock()});
            if(!['injury_adjustment_ready','injury_adjustment_already_applied'].includes(result.status)){
                if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')injuryAdjustment=null;
                return result;
            }
            injuryAdjustment=null;await read();
            return {...result,dashboard:await controller.readInjuryDashboard()};
        }),
        readGymDashboard:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision)return refuse('GYM_VIEW_STALE');
            const result=await controller.readGyms();
            if(result.status==='gym_registry_ready'&&result.workspaceRevision!==workspaceRevision)return refuse('GYM_VIEW_STALE');
            return {...result,activeWorkout:!!current.selectionLocked};
        }),
        reviewGymChange:({workspaceRevision,registryRevision,gyms,defaultGymId}={})=>exclusive(async()=>{
            gymReview=null;const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision)return refuse('GYM_VIEW_STALE_OR_ACTIVE');
            // During a workout the engine allows only a custom lift's new setups.
            const request={operationId:newId(),expectedWorkspaceRevision:workspaceRevision,
                expectedRegistryRevision:registryRevision,gyms:structuredClone(gyms),defaultGymId};
            const review=await controller.reviewGyms(request);
            if(review.status==='gym_registry_review')gymReview={request,review:structuredClone(review)};
            return review;
        }),
        acceptGymChange:({fingerprint,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!gymReview||gymReview.review.approvalFingerprint!==fingerprint)
                return refuse('EXACT_GYM_APPROVAL_REQUIRED');
            const result=await controller.saveGyms({...gymReview,approval:{accepted:true,fingerprint}});
            if(!['gym_registry_update_ready','gym_registry_already_applied'].includes(result.status)){
                if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')gymReview=null;
                return result;
            }
            gymReview=null;await read();
            return {...result,dashboard:await controller.readGyms()};
        }),
        reviewPlateCalculator:({workspaceRevision,gymId,stockId,target}={})=>exclusive(async()=>{
            const current=await read();
            if(current?.workspaceRevision!==workspaceRevision)return refuse('GYM_VIEW_STALE');
            const result=await controller.readGyms();
            if(result.status!=='gym_registry_ready')return result;
            if(result.workspaceRevision!==workspaceRevision)return refuse('GYM_VIEW_STALE');
            const stock=result.registry.gyms.find(g=>g.id===gymId&&g.active)?.stocks.find(s=>s.id===stockId);
            if(!stock)return refuse('GYM_STOCK_UNAVAILABLE');
            return controller.reviewPlates(stock.inventory,target);
        }),
        readProfileDashboard:({workspaceRevision,displayUnit}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision)return refuse('PROFILE_VIEW_STALE');
            const result=await controller.readProfileDashboard({asOf:clock().wallMs,displayUnit});
            if(result.status==='profile_dashboard_ready'&&result.workspaceRevision!==workspaceRevision)return refuse('PROFILE_VIEW_STALE');
            return result;
        }),
        reviewProfileChange:({workspaceRevision,type,value,previousEventId=null}={})=>exclusive(async()=>{
            profileReview=null;
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked&&!['exercise_setup','exercise_favorite','exercise_ban','exercise_goal','daily_checkin','block_focus'].includes(type)&&
                // A new custom lift may be made during a workout so it can be added to it;
                // the workout keeps its own copy of every lift it holds, so editing one waits.
                !(type==='custom_exercise'&&previousEventId===null))return refuse('PROFILE_VIEW_STALE_OR_ACTIVE');
            const at=clock().wallMs,requestValue=structuredClone(value);
            if(['weigh_in','body_measurement'].includes(type)&&requestValue?.measurementId===undefined){
                requestValue.measurementId=newId();
                if(requestValue.observedAt===undefined)requestValue.observedAt=at;
            }
            if(type==='custom_exercise'&&requestValue?.exerciseId===undefined)requestValue.exerciseId='custom:'+newId();
            const result=await controller.reviewProfileChange({workspaceRevision,type,value:requestValue,previousEventId,id:newId(),at});
            if(result.status==='profile_change_review')profileReview=structuredClone(result);
            return result;
        }),
        acceptProfileChange:({fingerprint,accepted,displayUnit}={})=>exclusive(async()=>{
            if(accepted!==true||!profileReview||fingerprint!==profileReview.approvalFingerprint)
                return refuse('EXACT_PROFILE_CHANGE_APPROVAL_REQUIRED');
            const result=await controller.saveProfileEvent(profileReview.proposal.request);
            if(!['profile_event_ready','profile_already_applied'].includes(result.status)){
                if(result.reason!=='PROFILE_PERSISTENCE_RESULT_UNKNOWN')profileReview=null;
                return result;
            }
            profileReview=null;await read();
            return {...result,dashboard:await controller.readProfileDashboard({asOf:clock().wallMs,displayUnit})};
        }),
        readStrengthDashboard:({workspaceRevision,displayUnit,liftSelections={},standardSelections={},equivalentScopes=[]}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision)return refuse('STRENGTH_VIEW_STALE');
            const result=await controller.readStrengthDashboard({asOf:clock().wallMs,
                timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,catalog:EXERCISES,
                displayUnit,liftSelections,standardSelections,equivalentScopes});
            if(result.status==='strength_dashboard_ready'&&result.workspaceRevision!==workspaceRevision)
                return refuse('STRENGTH_VIEW_STALE');
            return result;
        }),
        readWorkoutSearch:({workspaceRevision}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||current.workspaceRevision!==workspaceRevision||current.selectionLocked)return refuse('WORKOUT_SEARCH_STALE_OR_ACTIVE');
            const result=await controller.readWorkoutSearch({timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
            if(result.status==='workout_search_ready'&&result.workspaceRevision!==workspaceRevision)return refuse('WORKOUT_SEARCH_STALE_OR_ACTIVE');
            return result;
        }),
        readHistory:({workspaceRevision,offset=0,archiveOffset=0,archiveProgramId='',limit=20,filter={}}={})=>exclusive(async()=>{
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision)return refuse('HISTORY_VIEW_STALE');
            const result=await controller.readHistory({offset,archiveOffset,archiveProgramId,limit,filter:structuredClone(filter),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
            if(result.status==='training_history_ready'&&result.workspaceRevision!==workspaceRevision)
                return refuse('HISTORY_VIEW_STALE');
            return result;
        }),
        // Rebuild missing derived receipts only from exact completed event
        // replay. This is not a history import or an actual correction.
        reviewReceiptRepair:({workspaceRevision,workoutId}={})=>exclusive(async()=>{
            receiptRepairReview=null;
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('RECEIPT_REPAIR_VIEW_STALE_OR_ACTIVE');
            const result=await controller.reviewReceiptRepair(workoutId);
            if(result.status==='receipt_repair_review'){
                if(result.workspaceRevision!==workspaceRevision||result.workoutId!==workoutId)return refuse('RECEIPT_REPAIR_VIEW_STALE_OR_ACTIVE');
                receiptRepairReview=structuredClone(result);
            }
            return result;
        }),
        cancelReceiptRepair:()=>exclusive(async()=>{
            receiptRepairReview=null;return {status:'receipt_repair_cancelled'};
        }),
        acceptReceiptRepair:({review,accepted,offset=0,archiveOffset=0,archiveProgramId='',filter={}}={})=>exclusive(async()=>{
            if(accepted!==true||!receiptRepairReview||JSON.stringify(review)!==JSON.stringify(receiptRepairReview))
                return refuse('EXACT_RECEIPT_REPAIR_APPROVAL_REQUIRED');
            const current=await read();
            if(current.workspaceRevision!==receiptRepairReview.workspaceRevision||current.selectionLocked){
                receiptRepairReview=null;return refuse('RECEIPT_REPAIR_VIEW_STALE_OR_ACTIVE');
            }
            const result=await controller.repairReceipts({expectedWorkspaceRevision:receiptRepairReview.workspaceRevision,
                workoutId:receiptRepairReview.workoutId,review:structuredClone(receiptRepairReview),accepted:true});
            if(result.status!=='training_ready'){
                if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')receiptRepairReview=null;
                return result;
            }
            receiptRepairReview=null;await read();
            const history=await controller.readHistory({offset,archiveOffset,archiveProgramId,filter:structuredClone(filter),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
            return {...result,history};
        }),
        reviewHistoryCorrection:({workspaceRevision,workoutId,workoutRevision,rowId,actual}={})=>exclusive(async()=>{
            historyReview=null;
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('HISTORY_CORRECTION_VIEW_STALE_OR_ACTIVE');
            const result=await controller.reviewHistoryCorrection({workspaceRevision,workoutId,workoutRevision,rowId,
                actual:structuredClone(actual),id:newId(),at:clock().wallMs});
            if(result.status==='history_correction_review')historyReview=structuredClone(result);
            return result;
        }),
        reviewHistoryCorrectionUndo:({workspaceRevision,workoutId,workoutRevision,sourceEventId}={})=>exclusive(async()=>{
            historyReview=null;
            const current=await read();
            if(!['training_screen_ready','training_screen_selection_required'].includes(current?.status)||
                current.workspaceRevision!==workspaceRevision||current.selectionLocked)
                return refuse('HISTORY_CORRECTION_VIEW_STALE_OR_ACTIVE');
            const result=await controller.reviewHistoryCorrectionUndo({workspaceRevision,workoutId,workoutRevision,
                sourceEventId,id:newId(),at:clock().wallMs});
            if(result.status==='history_correction_review')historyReview=structuredClone(result);
            return result;
        }),
        acceptHistoryCorrection:({fingerprint,accepted,offset=0,archiveOffset=0,archiveProgramId='',filter={}}={})=>exclusive(async()=>{
            if(accepted!==true||!historyReview||historyReview.approvalFingerprint!==fingerprint)
                return refuse('EXACT_HISTORY_CORRECTION_APPROVAL_REQUIRED');
            // Retain identical event bytes for an uncertain persistence retry.
            const result=await controller.event(historyReview.proposal.request);
            if(result.status!=='training_ready'){
                if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')historyReview=null;
                return result;
            }
            historyReview=null;
            await read();
            const history=await controller.readHistory({offset,archiveOffset,archiveProgramId,filter:structuredClone(filter),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
            return {...result,history};
        }),
        comparePlan:({workspaceRevision,blockIds}={})=>exclusive(async()=>{
            await read();
            if(screen?.status!=='training_screen_ready'||screen.workspaceRevision!==workspaceRevision)
                return refuse('PLAN_COMPARISON_STALE');
            const result=await controller.compareBlocks({planId:screen.selectedPlanId,catalog:EXERCISES,
                ...(blockIds!==undefined?{blockIds}:{})});
            if(result.status==='plan_comparison_ready'&&(result.workspaceRevision!==screen.workspaceRevision||
                result.planRevision!==screen.view.planRevision))return refuse('PLAN_COMPARISON_STALE');
            return result;
        }),
        // ahead: what fits a workout planned for a later day, too.
        reviewSessionOnlySubstitution:({workspaceRevision,choice,ahead=false}={})=>exclusive(async()=>{
            invalidateStartReview();await read();
            if(!(startable()||ahead&&screen?.status==='training_screen_ready'&&!screen.view.activeWorkout&&screen.view.calendar?.next)||screen.workspaceRevision!==workspaceRevision)return refuse('WORKOUT_REVIEW_STALE');
            return controller.reviewSessionOnlySubstitution({expectedWorkspaceRevision:workspaceRevision,
                expectedPlanRevision:screen.view.planRevision,planId:screen.selectedPlanId,
                sessionId:screen.view.calendar.next.id,today:today(),issuedAt:clock().wallMs,choice,...(ahead?{ahead}:{})});
        }),
        // A swap saved for this day of a week under way (week-swaps.mjs) is the
        // workout's substitution unless the host names its own.
        async reviewEquipment({selections=[],substitutionChoice}={}){
            return exclusive(async()=>{
                legacyReview=null;preview=null;
                await read();
                if(!startable())return refuse('NEXT_WORKOUT_NOT_READY');
                const context={planId:screen.selectedPlanId,sessionId:screen.view.calendar.next.id,today:today()};
                let exercises=screen.view.nextSession.session.exercises;
                let substitutionReview,saved=false;
                if(substitutionChoice===undefined){substitutionChoice=savedWeekSwap();saved=substitutionChoice!==undefined;}
                if(substitutionChoice!==undefined){
                    substitutionReview=await controller.reviewSessionOnlySubstitution({expectedWorkspaceRevision:screen.workspaceRevision,
                        expectedPlanRevision:screen.view.planRevision,planId:context.planId,sessionId:context.sessionId,
                        today:context.today,issuedAt:clock().wallMs,choice:substitutionChoice});
                    if(substitutionReview.status!=='session_substitution_review'){
                        if(!saved)return substitutionReview;
                        substitutionReview=undefined;substitutionChoice=undefined;exercises=plannedExercises();
                    }else exercises=exercises.map(e=>e.slotId===substitutionReview.slotId?substitutionReview.replacement:e);
                }
                if(!validSelections(selections,exercises))return refuse('INVALID_EQUIPMENT_SELECTION');
                const inventory=await controller.readGyms();
                if(inventory.status!=='gym_registry_ready')return inventory;
                if(inventory.workspaceRevision!==screen.workspaceRevision)return refuse('WORKOUT_REVIEW_STALE');
                const registry=inventory.registry;
                const bindings=await Promise.all(exercises.map(async e=>{
                    // Choices are the registered physical identities only,
                    // not generated from exercise names or equipment types.
                    const gyms=registry.gyms.filter(g=>g.active).flatMap(g=>{
                        const movement=g.movements.find(m=>m.exerciseId===e.exerciseId);
                        const variants=(movement?.variants??[]).filter(v=>v.active).map(v=>({
                            id:v.id,label:v.label,attachments:[...v.attachments],
                            defaultAttachmentId:v.defaultAttachmentId,...registeredSetupMetadata(v)}));
                        return variants.length?[{id:g.id,label:g.label,defaultId:movement.defaultId,variants}]:[];
                    });
                    const request=bindingRequest(e,selections);
                    return {slotId:e.slotId,exerciseId:e.exerciseId,gyms,
                        request,review:await resolveWorkoutBinding(request,screen.preferredUnit??'lb')};
                }));
                const current=await controller.readTrainingScreen({planId:selected,today:today()});
                if(current.status!=='training_screen_ready'||current.workspaceRevision!==screen.workspaceRevision||
                    current.selectedPlanId!==context.planId||current.view.calendar.next?.id!==context.sessionId||
                    !current.view.canStart||today()!==context.today)
                    return refuse('WORKOUT_REVIEW_STALE');
                return {status:'screen_equipment_review',workspaceRevision:screen.workspaceRevision,...context,bindings,...(substitutionReview?{substitutionReview}:{})};
            });
        },
        reviewArchivedLoad:({workspaceRevision,slotId,selection}={})=>exclusive(async()=>{
            legacyReview=null;preview=null;
            await read();
            if(!startable()||!screen.hasArchivedLoadReference||screen.workspaceRevision!==workspaceRevision)
                return refuse('ARCHIVED_LOAD_VIEW_STALE');
            const next=screen.view.nextSession;
            const row=next.session.exercises.find(e=>e.slotId===slotId);
            if(!row||selection?.slotId!==slotId||!validSelections([selection],next.session.exercises))
                return refuse('EXACT_ARCHIVED_LOAD_SLOT_REQUIRED');
            const request={...bindingRequest(row,[selection]),expectedWorkspaceRevision:workspaceRevision,
                planId:screen.selectedPlanId,weekId:next.weekId,dayId:next.session.dayId,
                today:today(),asOf:clock().wallMs};
            const result=await controller.reviewStagedCalibration(request);
            if(result.status==='staged_calibration_review')legacyReview={request,review:structuredClone(result)};
            return result;
        }),
        acceptArchivedLoad:({fingerprint,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!legacyReview||legacyReview.review.approvalFingerprint!==fingerprint)
                return refuse('EXACT_ARCHIVED_LOAD_APPROVAL_REQUIRED');
            const {request,review}=legacyReview;legacyReview=null;
            if(today()!==request.today)return refuse('ARCHIVED_LOAD_VIEW_STALE');
            return controller.acceptStagedCalibration(request,review,{accepted:true,fingerprint});
        }),
        reviewStart:({workspaceRevision,calibrations=[],selections=[],equipmentContext,maximumMinutes=null,manualTargets=[],manualUnit,substitutionChoice,percentageDiscoverySlotIds,percentageDiscoverySequence,injuryReturnLoads=[]}={})=>exclusive(async()=>{
            invalidateStartReview();const generation=startReviewGeneration;legacyReview=null;
            await read();
            if(!startable()||screen.workspaceRevision!==workspaceRevision||
                (equipmentContext!==undefined&&(equipmentContext.planId!==screen.selectedPlanId||
                    equipmentContext.sessionId!==screen.view.calendar.next?.id||equipmentContext.today!==today())))
                return refuse('WORKOUT_REVIEW_STALE');
            if(!Array.isArray(calibrations))return refuse('CALIBRATION_REVIEW_REQUIRED');
            if(manualUnit===undefined)manualUnit=screen.preferredUnit??'lb';
            if(!['lb','kg'].includes(manualUnit))return refuse('INVALID_MANUAL_LOAD_UNIT');
            if(maximumMinutes!==null&&(!Number.isSafeInteger(maximumMinutes)||maximumMinutes<10||maximumMinutes>150))return refuse('INVALID_SHORT_SESSION_DURATION');
            const sample=clock(),date=today();
            let exercises=screen.view.nextSession.session.exercises,substitutionReview,saved=false;
            if(substitutionChoice===undefined){substitutionChoice=savedWeekSwap();saved=substitutionChoice!==undefined;}
            if(substitutionChoice!==undefined){
                substitutionReview=await controller.reviewSessionOnlySubstitution({expectedWorkspaceRevision:screen.workspaceRevision,
                    expectedPlanRevision:screen.view.planRevision,planId:screen.selectedPlanId,
                    sessionId:screen.view.calendar.next.id,today:date,issuedAt:sample.wallMs,choice:substitutionChoice});
                if(substitutionReview.status!=='session_substitution_review'){
                    if(!saved)return substitutionReview;
                    // A saved swap that no longer fits leaves the workout as planned.
                    substitutionReview=undefined;substitutionChoice=undefined;exercises=plannedExercises();
                }else exercises=exercises.map(e=>e.slotId===substitutionReview.slotId?substitutionReview.replacement:e);
            }
            startFromWeekSwap=saved&&!!substitutionReview;
            if(!Array.isArray(injuryReturnLoads)||new Set(injuryReturnLoads.map(c=>c?.slotId)).size!==injuryReturnLoads.length||
                injuryReturnLoads.some(c=>!exercises.some(e=>e.slotId===c?.slotId)||!Number.isFinite(c.load)||c.load<=0||calibrations.some(x=>x.slotId===c.slotId)))
                return refuse('INVALID_INJURY_RETURN_LOAD_SELECTION');
            const ids=new Set(calibrations.map(c=>c?.slotId));
            if(!validSelections(selections,exercises))return refuse('INVALID_EQUIPMENT_SELECTION');
            if(ids.size!==calibrations.length||calibrations.some(c=>!exercises.some(e=>e.slotId===c?.slotId)||
                typeof c.load!=='number'||!Number.isFinite(c.load)||c.load<0||
                (c.kind!==undefined&&(c.kind!=='initial_top_set'||c.load<=0||!exercises.some(e=>e.slotId===c.slotId&&e.prescription?.strengthScheme)))))return refuse('INVALID_CALIBRATION_REVIEW');
            const requiredManual=exercises.filter(e=>requiresManualPrescriptionReview(e.prescription));
            if(!Array.isArray(manualTargets)||manualTargets.length!==requiredManual.length||
                new Set(manualTargets.map(m=>m?.slotId)).size!==manualTargets.length||
                manualTargets.some(m=>!requiredManual.some(e=>e.slotId===m?.slotId&&e.sets===m.targets?.length)||
                    !Array.isArray(m.targets)||m.targets.some((t,i)=>!t||t.position!==i+1||
                        !Number.isFinite(t.load)||t.load<0||!Number.isSafeInteger(t.reps)||!Number.isSafeInteger(t.rir))))
                return refuse('EXACT_MANUAL_TARGET_INPUT_REQUIRED');
            const equipment=[],bindings=typeof controller.reviewWorkoutBindings==='function'?
                await controller.reviewWorkoutBindings(exercises.map(e=>bindingRequest(e,selections)),manualUnit):null;
            for(const [i,e] of exercises.entries()){
                const bound=bindings?bindings[i]:await resolveWorkoutBinding(bindingRequest(e,selections),manualUnit);
                if(bound.status!=='gym_binding_ready')return refuse('GYM_BINDING_REVIEW_REQUIRED',{slotId:e.slotId,review:bound});
                const c=calibrations.find(c=>c.slotId===e.slotId),manual=manualTargets.find(m=>m.slotId===e.slotId),injuryReturn=injuryReturnLoads.find(x=>x.slotId===e.slotId);
                if(bound.manualContext){
                    if(c||manual||injuryReturn)return refuse('UNCONFIGURED_LOG_ACTUAL_WEIGHT_DURING_WORKOUT',e.slotId);
                    equipment.push(structuredClone(bound.binding));continue;
                }
                // A first top/back-off calibration is explicitly chosen, not an
                // ordinary starting load or an inferred new maximum. Null source
                // makes the canonical strength review refuse any existing exact
                // history; no replacement or arbitrary load transfer is granted.
                const initialTop=c?.kind==='initial_top_set'?{approved:true,
                    // The registry exposes exerciseId on the reviewed movement, not its binding.
                    identity:{exerciseId:e.exerciseId,slotId:bound.binding.slotId,gymId:bound.binding.gymId,
                        equipmentInstanceId:bound.binding.equipmentInstanceId,attachmentId:bound.binding.attachmentId},
                    unit:bound.binding.inventory.unit,load:c.load,referenceReceiptId:null}:null;
                equipment.push({...bound.binding,...(initialTop?{strengthBasis:initialTop}:c?{calibrationLoad:c.load}:{}),
                    ...(injuryReturn?{injuryReturn:{load:injuryReturn.load,accepted:false}}:{}),
                    ...(manual?{manualPrescription:{accepted:false,targets:manual.targets.map(t=>({
                        position:t.position,load:t.load,reps:t.reps,rir:t.rir,unit:bound.binding.inventory.unit}))}}:{})});
            }
            const request={expectedWorkspaceRevision:screen.workspaceRevision,expectedPlanRevision:screen.view.planRevision,
                planId:screen.selectedPlanId,sessionId:screen.view.calendar.next.id,today:date,
                workoutId:newId(),issuedAt:sample.wallMs,clockSample:sample,equipment,
                ...(percentageDiscoverySlotIds!==undefined?{percentageDiscoverySlotIds:structuredClone(percentageDiscoverySlotIds)}:{}),
                ...(percentageDiscoverySequence!==undefined?{percentageDiscoverySequence}:{}),
                ...(substitutionReview?{sessionSubstitution:{accepted:true,choice:structuredClone(substitutionChoice),review:substitutionReview}}:{}),
                // Readiness may be on for today alone when the lifter's check-in is low.
                readiness:{catalog:EXERCISES,accepted:false},
                ...(maximumMinutes===null?{}:{shortSession:{maximumMinutes,catalog:EXERCISES,accepted:false}})};
            let result=await controller.reviewStart(request);
            // Three weeks or more without training never locks the program: it
            // goes on where it was, and the lifter picks lighter weights if needed.
            if(/^(INTERRUPTION_|CUSTOM_PLANNED_RETURN_)/.test(result?.reason??'')){request.afterBreak=true;result=await controller.reviewStart(request);}
            // A lift whose weight can't be worked out from the last visits
            // never stops the day: it is chosen in the workout instead.
            for(let k=0;k<exercises.length&&result?.reason==='LOAD_REVIEW_REQUIRED'&&loadCanBeFoundInWorkout(result.detail?.reviewed);k++){
                const slot=request.equipment.find(b=>b.slotId===result.detail.slotId);
                if(!slot||slot.findLoad||slot.inventory?.kind==='manual_actual')break;
                slot.findLoad=true;result=await controller.reviewStart(request);
            }
            if(generation!==startReviewGeneration)return refuse('WORKOUT_START_REVIEW_INVALIDATED');
            if(result.status==='workout_start_review')preview=structuredClone(result);
            return result;
        }),
        acceptStart:({peakEventAccepted=false,peakEventReview,waveRestorationAccepted=false,waveRestorationReviews,readinessAccepted=false,readinessReview,sessionSubstitutionAccepted=false,sessionSubstitutionReview,injuryReturnAccepted=false,injuryReturnReviews}={})=>exclusive(async()=>{
            if(!preview)return refuse('WORKOUT_START_REVIEW_REQUIRED');
            const request=preview.request,sample=clock();
            // A saved week swap was accepted when the lifter saved it.
            if(request.sessionSubstitution&&!startFromWeekSwap&&(sessionSubstitutionAccepted!==true||JSON.stringify(sessionSubstitutionReview)!==JSON.stringify(request.sessionSubstitution.review)))
                return refuse('EXACT_SESSION_SUBSTITUTION_APPROVAL_REQUIRED');
            if(preview.injuryReturnReviews?.length&&(injuryReturnAccepted!==true||JSON.stringify(injuryReturnReviews)!==JSON.stringify(preview.injuryReturnReviews)))
                return refuse('EXACT_INJURY_RETURN_APPROVAL_REQUIRED');
            if(preview.waveRestorationReviews?.length&&(waveRestorationAccepted!==true||
                JSON.stringify(waveRestorationReviews)!==JSON.stringify(preview.waveRestorationReviews)))
                return refuse('EXACT_WAVE_RESTORATION_APPROVAL_REQUIRED');
            if(request.readiness?.accepted===true&&(readinessAccepted!==true||JSON.stringify(readinessReview)!==JSON.stringify(request.readiness.review)))
                return refuse('EXACT_SESSION_READINESS_APPROVAL_REQUIRED');
            if(request.peakEvent&&(peakEventAccepted!==true||JSON.stringify(peakEventReview)!==JSON.stringify(request.peakEvent.review)))
                return refuse('EXACT_PEAK_EVENT_TIMING_APPROVAL_REQUIRED');
            if(request.today!==today()||sample.timebaseId!==request.clockSample.timebaseId||
                sample.elapsedMs<request.clockSample.elapsedMs||sample.elapsedMs-request.clockSample.elapsedMs>30000){
                preview=null;return refuse('WORKOUT_START_REVIEW_EXPIRED');
            }
            preview=null;
            const result=await controller.start(request);
            if(result.status==='training_ready')await read();
            return result;
        }),
        // Timer reads must not occupy the mutation gate. The durable snapshot
        // may race a set command; callers discard projections for old rows.
        reviewClock:async()=>{
            if(pending)return refuse('TRAINING_COMMAND_PENDING');
            try{
                const active=workoutView(screen)?.activeWorkout;
                if(active&&typeof controller.projectScreenClock==='function')return await controller.projectScreenClock({
                    workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,sample:clock()});
                return await controller.reviewClock(clock());
            }
            catch(error){return refuse(error?.code??error?.message??'TRAINING_CLOCK_READ_FAILED');}
        },
        acknowledgeRestAlert:({workspaceRevision,workoutRevision,alertId}={})=>exclusive(async()=>{
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                return refuse('REST_ALERT_VIEW_STALE');
            const sample=clock();
            const review=await controller.reviewRestAlert(sample);
            if(review.dueAlert?.id!==alertId)return refuse('STALE_OR_EARLY_REST_ALERT');
            const result=await controller.acknowledgeRestAlert({expectedWorkspaceRevision:workspaceRevision,clockSample:sample,alertId});
            if(result.status==='training_ready')await read();
            return result;
        }),
        reviewWorkoutAdvice:({workspaceRevision,workoutRevision,slotId}={})=>exclusive(async()=>{
            invalidateWorkoutAdvice();const generation=workoutAdviceGeneration;
            const current=await read(),active=workoutView(current)?.activeWorkout;
            if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                return refuse('WORKOUT_VIEW_STALE');
            const result=await controller.reviewWorkoutAdvice({workspaceRevision,workoutRevision,slotId,sample:clock()});
            if(generation!==workoutAdviceGeneration)return refuse('WORKOUT_ADVICE_REVOKED');
            if(result.status==='workout_advice_ready')adviceReview=structuredClone(result);
            return result;
        }),
        acceptWorkoutAdvice:({workspaceRevision,workoutRevision,kind,adviceId,accepted}={})=>exclusive(async()=>{
            const key=JSON.stringify([workspaceRevision,workoutRevision,kind,adviceId]);
            if(accepted!==true||!['live','rest'].includes(kind))return refuse('EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
            const generation=workoutAdviceGeneration;
            let request;
            if(adviceRetry?.key===key)request=adviceRetry.request;
            else{
                const advice=adviceReview?.[kind]?.advice;
                if(!advice||advice.id!==adviceId||adviceReview.workspaceRevision!==workspaceRevision||
                    adviceReview.workoutRevision!==workoutRevision)return refuse('EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
                const current=await read(),active=workoutView(current)?.activeWorkout;
                if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                    return refuse('WORKOUT_VIEW_STALE');
                const sample=clock(),projection=await controller.reviewClock(sample);
                if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
                if(generation!==workoutAdviceGeneration)return refuse('WORKOUT_ADVICE_REVOKED');
                const acceptance=reviewWorkoutTuningAcceptance(active,{kind,advice,accepted:true,expectedRevision:workoutRevision,
                    asOf:projection.logicalNow,eventId:newId()});
                if(acceptance.status!=='workout_tuning_acceptance_ready')return refuse(acceptance.reason);
                request={expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,event:acceptance.event};
                adviceRetry={key,request};
            }
            const result=await controller.event(request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN'&&generation===workoutAdviceGeneration)invalidateWorkoutAdvice();
            if(result.status==='training_ready')await read();
            return result;
        }),
        undoWorkoutAdvice:({workspaceRevision,workoutRevision,sourceEventId,accepted}={})=>exclusive(async()=>{
            if(accepted!==true)return refuse('EXACT_WORKOUT_ADVICE_APPROVAL_REQUIRED');
            const key=JSON.stringify(['undo',workspaceRevision,workoutRevision,sourceEventId]);
            if(adviceRetry&&adviceRetry.key!==key)return refuse('WORKOUT_ADVICE_SAVE_UNCONFIRMED_RETRY_REQUIRED');
            let request=adviceRetry?.request;
            if(!request){
                const current=await read(),active=workoutView(current)?.activeWorkout,prior=active?.events.at(-1);
                if(!active||current.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                    return refuse('WORKOUT_VIEW_STALE');
                if(!['accept_live_advice','accept_rest_advice'].includes(prior?.type)||prior.id!==sourceEventId)
                    return refuse('TUNING_UNDO_REQUIRES_LATEST_CHANGE');
                const generation=workoutAdviceGeneration,sample=clock(),projection=await controller.reviewClock(sample);
                if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
                if(generation!==workoutAdviceGeneration)return refuse('WORKOUT_ADVICE_REVOKED');
                request={expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,event:{
                    id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,at:projection.logicalNow,
                    type:prior.type==='accept_rest_advice'?'undo_rest_advice':'undo_live_advice',sourceEventId,approved:true}};
                adviceRetry={key,request};
            }
            const result=await controller.event(request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')invalidateWorkoutAdvice();
            if(result.status==='training_ready')await read();
            return result;
        }),
        event:({workspaceRevision,workoutRevision,type,rowId,actual,target,warmupChange,exerciseOrder,sequenceChange,rosterChange,approved}={})=>exclusive(async()=>{
            await read();
            const active=workoutView(screen)?.activeWorkout;
            if(!active||screen.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                return refuse('WORKOUT_VIEW_STALE');
            if(!['complete','skip','undo','finish','edit_actual','edit_pending','edit_manual_warmup','reorder_live_exercises','edit_live_sequence','edit_live_roster','stop_extensions','pause_workout_duration','resume_workout_duration','reset_workout_duration','discard_empty_freestyle','discard_workout'].includes(type))
                return refuse('TRAINING_SCREEN_EVENT_UNSUPPORTED');
            if(['discard_empty_freestyle','discard_workout'].includes(type)?(approved!==true||rowId!==undefined||actual!==undefined||target!==undefined||warmupChange!==undefined||exerciseOrder!==undefined||sequenceChange!==undefined||rosterChange!==undefined):approved!==undefined)
                return refuse('EXPLICIT_EMPTY_DISCARD_APPROVAL_REQUIRED');
            let reviewedTarget,reviewedWarmup,reviewedOrder,reviewedSequence,reviewedRoster;
            if(type==='edit_live_roster'){
                if(rowId!==undefined||actual!==undefined||target!==undefined||warmupChange!==undefined||exerciseOrder!==undefined||sequenceChange!==undefined)return refuse('INVALID_LIVE_ROSTER_COMMAND');
                const review=reviewLiveRosterOmission(active,rosterChange);
                if(review.status!=='live_roster_review')return review;
                reviewedRoster=structuredClone(rosterChange);
            }else if(rosterChange!==undefined)return refuse('UNEXPECTED_LIVE_ROSTER_COMMAND');
            if(type==='edit_live_sequence'){
                if(rowId!==undefined||actual!==undefined||target!==undefined||warmupChange!==undefined||exerciseOrder!==undefined)return refuse('INVALID_LIVE_SEQUENCE_COMMAND');
                const review=reviewLiveSequence(active,sequenceChange,EXERCISES);
                if(review.status!=='live_sequence_review')return review;
                reviewedSequence=structuredClone(sequenceChange);
            }else if(sequenceChange!==undefined)return refuse('UNEXPECTED_LIVE_SEQUENCE_COMMAND');
            if(type==='reorder_live_exercises'){
                if(rowId!==undefined||actual!==undefined||target!==undefined||warmupChange!==undefined)return refuse('INVALID_LIVE_ORDER_COMMAND');
                const review=reviewLiveExerciseOrder(active,exerciseOrder);
                if(review.status!=='live_exercise_order_review')return review;
                reviewedOrder=structuredClone(exerciseOrder);
            }else if(exerciseOrder!==undefined)return refuse('UNEXPECTED_LIVE_ORDER_COMMAND');
            if(type==='edit_manual_warmup'){
                if(rowId!==undefined||actual!==undefined||target!==undefined)return refuse('INVALID_MANUAL_WARMUP_COMMAND');
                const review=reviewManualWarmupChange(active,warmupChange);
                if(review.status!=='manual_warmup_review')return review;
                reviewedWarmup=structuredClone(warmupChange);
            }else if(warmupChange!==undefined)return refuse('UNEXPECTED_MANUAL_WARMUP_COMMAND');
            if(type==='edit_pending'){
                if(actual!==undefined)return refuse('UNEXPECTED_PENDING_ACTUAL');
                const row=active.rows.find(r=>r.id===rowId);
                const review=reviewOrdinaryPendingTarget(active,rowId,target,workoutView(screen).actualEntryStock?.bySlotId?.[row?.identity.slotId]);
                if(review.status!=='pending_target_review')return review;
                reviewedTarget=review.target;
            }else if(target!==undefined)return refuse('UNEXPECTED_PENDING_TARGET');
            const sample=clock(),projection=await controller.reviewClock(sample);
            if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
            const request={expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,event:{
                id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,
                type,at:projection.logicalNow,...(['discard_empty_freestyle','discard_workout'].includes(type)?{approved:true}:{}),...(rowId!==undefined?{rowId}:{}),
                ...(actual!==undefined?{actual:structuredClone(actual)}:{}),...(reviewedTarget?{target:reviewedTarget}:{}),...(reviewedWarmup?{warmupChange:reviewedWarmup,approved:true}:{}),...(reviewedOrder?{exerciseOrder:reviewedOrder,approved:true}:{}),...(reviewedSequence?{sequenceChange:reviewedSequence,approved:true}:{}),...(reviewedRoster?{rosterChange:reviewedRoster,approved:true}:{})}};
            const result=await controller.event(request);
            if(result.status==='training_ready')await read();
            return result;
        }),
        applyLevel:({workspaceRevision,workoutRevision,review,sourceEventId,accepted}={})=>exclusive(async()=>{
            if(accepted!==true||!!review===!!sourceEventId)return refuse('EXACT_LEVEL_APPROVAL_REQUIRED');
            const key=JSON.stringify([workspaceRevision,workoutRevision,review??null,sourceEventId??null]);
            if(levelRetry&&levelRetry.key!==key)return refuse('LEVEL_SAVE_UNCONFIRMED_RETRY_REQUIRED');
            let request=levelRetry?.request;
            if(!request){
                await read();const active=workoutView(screen)?.activeWorkout;
                if(!active||screen.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)return refuse('WORKOUT_VIEW_STALE');
                if(review){
                    const average=review.status==='average_working_draft_review',stock=workoutView(screen).actualEntryStock?.bySlotId?.[review.slotId];
                    const fresh=average?reviewAverageWorkingDrafts(active,{slotId:review.slotId,stock,expectedRevision:workoutRevision,drafts:review.inputDrafts}):
                        reviewRemainingWorkingLoad(active,{slotId:review.slotId,load:review.load,stock,expectedRevision:workoutRevision});
                    if(fresh.status!==(average?'average_working_draft_review':'remaining_working_load_review')||JSON.stringify(fresh)!==JSON.stringify(review))return refuse(fresh.reason??'LEVEL_REVIEW_CHANGED');
                }else if(active.events.at(-1)?.type!=='level_remaining'||active.events.at(-1)?.id!==sourceEventId)
                    return refuse('LEVEL_UNDO_REQUIRES_LATEST_CHANGE');
                const sample=clock(),projection=await controller.reviewClock(sample);
                if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
                request={expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                    event:{id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,at:projection.logicalNow,
                        approved:true,...(review?{type:'level_remaining',review:structuredClone(review)}:{type:'undo_level_remaining',sourceEventId})}};
                levelRetry={key,request};
            }
            const result=await controller.event(request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')levelRetry=null;
            if(result.status==='training_ready')await read();
            return result;
        }),
        retryLevelSave:()=>exclusive(async()=>{
            if(!levelRetry)return refuse('NO_UNCONFIRMED_LEVEL_SAVE');
            const result=await controller.event(levelRetry.request);
            if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')levelRetry=null;
            if(result.status==='training_ready')await read();
            return result;
        }),
        adjustRest:({workspaceRevision,workoutRevision,timer,remainingSeconds,dismiss=false,control}={})=>exclusive(async()=>{
            await read();const active=workoutView(screen)?.activeWorkout,t=active?.timer;
            if(!t||screen.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision||
                timerIdentity({timer})!==timerIdentity(active))
                return refuse('REST_TIMER_VIEW_STALE');
            if(control!==undefined&&(dismiss||remainingSeconds!==undefined||!['pause','resume','restart'].includes(control)))
                return refuse('INVALID_REST_CONTROL');
            if(control===undefined&&!dismiss&&(!Number.isSafeInteger(remainingSeconds)||remainingSeconds<0||remainingSeconds>900))
                return refuse('INVALID_REST_ADJUSTMENT');
            const sample=clock(),projection=await controller.reviewClock(sample);
            if(projection.status!=='workout_clock_ready')return refuse('WORKOUT_CLOCK_REVIEW_REQUIRED',projection);
            const result=await controller.event({expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                event:{id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,
                    type:control?'control_rest':dismiss?'dismiss_rest':'adjust_rest',at:projection.logicalNow,sourceRowId:t.sourceRowId,
                    startedAt:t.startedAt,expectedDeadline:t.deadline,
                    ...(control||t.control?{expectedTimerIdentity:timerIdentity(active)}:{}),
                    ...(control?{control}:dismiss?{}:{remainingSeconds})}});
            if(result.status==='training_ready')await read();
            return result;
        }),
        recoverClock:({workspaceRevision,workoutRevision,choice,accepted}={})=>exclusive(async()=>{
            if(accepted!==true)return refuse('EXPLICIT_CLOCK_RECOVERY_REQUIRED');
            await read();const active=workoutView(screen)?.activeWorkout;
            if(!active||screen.workspaceRevision!==workspaceRevision||active.revision!==workoutRevision)
                return refuse('WORKOUT_VIEW_STALE');
            const sample=clock(),review=await controller.reviewClockRecovery(sample,choice);
            if(review.status!=='workout_clock_recovery_review')return review;
            const result=await controller.event({expectedWorkspaceRevision:workspaceRevision,today:today(),clockSample:sample,
                event:{id:newId(),workoutId:active.workoutId,expectedRevision:workoutRevision,
                    type:'recover_clock',at:review.at,recovery:review,approved:true}});
            if(result.status==='training_ready')await read();
            return result;
        })
    });
}
