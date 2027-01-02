import {sessionWithOwnLifts,ownLiftCatalog,ownCustomSnapshots} from './own-lifts.mjs';
import {ledgersWithParts} from './muscle-parts.mjs';
import {sessionWithWeekSwap,weekSwapDayOpen} from './week-swaps.mjs';
import {doneLifts} from './done-lifts.mjs';
import {exportReferenceHistoryCsv,exportBodyCsv,exportVerifiedHistoryCsv} from './csv-data-export.mjs';
import {reviewScheduledPercentageDiscovery} from './scheduled-workout.mjs';
import {verifiedPercentageLateEntry,verifiedUnissuedFirstWeekSlot} from './percentage-omission.mjs';
import {reviewProgramIntegrity} from './program-integrity.mjs';
import {reviewFinishedWorkoutRemovalPreflight,reviewFinishedWorkoutRemoval,commitFinishedWorkoutRemoval,reviewFinishedWorkoutRemovalUndo,commitFinishedWorkoutRemovalUndo,readFinishedWorkoutRemovals} from './finished-workout-removal.mjs';
import {inspectCsvHistoryMapping,reviewCsvHistoryImport,commitCsvHistoryImport,readCsvHistoryImports} from './csv-history-import.mjs';
import {trainingProfileIndex,readTrainingProfile,applyProfileEvent,commitProfileEvent,projectBodyWeightTrend,projectBodyMeasurementTrend,reviewHistoricalBodyWeight,savedStrengthOptions,readArchivedExerciseGoals,archivedGoalCopyValue} from './training-profile.mjs';
import {isUnconfiguredWorkoutIdentity} from './manual-workout-context.mjs';
import {readGymRegistry,reviewGymRegistryUpdate,commitGymRegistryUpdate,reviewGymBinding,reviewPlanGymCoverage,reviewUnconfiguredWorkoutBinding,historyEquipmentLabels,registeredSetupMetadata} from './gym-registry.mjs';
import {reviewLegacyInjuryImport,commitLegacyInjuryImport} from './legacy-injury-import.mjs';
import {readInjuryJournal,applyInjuryEvent,commitInjuryEvent,reviewInjuryRestrictions} from './injury-journal.mjs';
import {reviewCatalogInjuryRestrictions,reviewCatalogInjuryAdjustment,commitCatalogInjuryAdjustment} from './injury-catalog.mjs';
import {reviewInjuryAdjustment,commitInjuryAdjustment,latestUndoableInjuryAdjustment,latestUndoableInjuryLoadAdjustment} from './injury-adjustment.mjs';
import {reviewStrengthClub} from './strength-club.mjs';
import {reviewAchievements} from './achievements.mjs';
import {warmFinishedWorkout,referenceOnlyHistoryCoverage,reviewPerformanceReceipts,performanceComparisonContext,reviewPRNotifications} from './performance-records.mjs';
import {decodeLegacySharedWeek} from './legacy-program-share.mjs';
import {exportSharedWeek,decodeSharedWeek,exportSharedCycle,decodeSharedCycle} from './program-sharing.mjs';
import {projectStrengthProfile} from './strength-profile.mjs';
import {projectStrengthStandards,projectStrengthStandardsTrend,projectStrengthScoreAttribution} from './strength-standards.mjs';
import {reviewPlanComparison} from './plan-comparison.mjs';
import {reviewProgramScenario} from './program-scenario.mjs';
import {reviewTodayOutlook} from './today-outlook.mjs';
import {reviewPlateLoading,resolveLoadInventory} from './load-inventory.mjs';
import {effectiveEquipmentSwitches} from './equipment-switch.mjs';
import {createEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup} from './workspace-backup.mjs';
import {readTrainingNotes,readPinnedWorkoutNotes,commitTrainingNote,readArchivedExerciseNotes,readArchivedExerciseNoteInventory} from './training-notes.mjs';
import {liftNotesView} from './lift-notes-view.mjs';
import {exerciseFeedbackIndex} from './exercise-feedback.mjs';
import {reviewLegacyLibraryInventory,verifyLegacyLibraryInventory} from './legacy-app-source.mjs';
import {reviewLibraryStage,commitLibraryStage,verifyLibraryStageArchive,reviewLibraryCutoverContinuity,readArchivedLegacyHistory,commitReviewedLibraryMaterialization,verifyLibraryMaterialization} from './legacy-library-stage.mjs';
import {reviewPlanOperation,fingerprint,restoreSavedConstruction,automaticSwapWeeks} from './plan-operations.mjs';
import {reviewExerciseAlternatives,canReplaceRecordedSwap,swapHeld,takesLoading,swapLoading} from './exercise-alternatives.mjs';
import {reviewMigratedConstruction} from './migrated-construction-inputs.mjs';
import {reviewStagedLegacyCalibration,acceptStagedLegacyCalibration} from './staged-legacy-calibration.mjs';
import {independentExerciseFitsGym} from './independent-exercise-definition.mjs';
import {commitPlanReview,undoPlanCommit,readExactPlanUndo,readCoachingDecisionHistory,undoCoachingDecision,declineCoachingReview,commitAutomaticMinorCoachAdjustment} from './plan-transactions.mjs';
import {calendarToday,dayNumber} from './training-calendar.mjs';
import {peakEventChoices,reviewPeakEvent,reviewEventStrengthTest} from './peak-event.mjs';
import {validPercentagePrescription,reviewProtocolLoads} from './percentage-prescription.mjs';
import {percentageBasisHistory} from './percentage-recalibration.mjs';
import {reviewInitialPercentageDiscovery,reviewSharedInitialPercentageDiscovery,reviewStaleInitialTrainingMax} from './training-max.mjs';
import {requiresSupplementalBasis,supplementalSlots} from './supplemental-basis.mjs';
import {texasSlots} from './texas-progression.mjs';
import {reviewContinuousRenewal} from './continuous-renewal.mjs';
import {native531WaveOptions} from './browser-531-wave-options.mjs';
import {reviewVolumeExperimentOutcome,reviewVolumeExperiment,reviewVolumeExperimentReversal} from './observed-volume.mjs';
import {deriveBrowserRenewalInputs,deriveVolumeExperimentTemplate} from './browser-renewal-inputs.mjs';
import {planWeekHistory,dayStillToTrain} from './continuous-history.mjs';
import {trainingModeView} from './training-mode-view.mjs';
import {reviewSessionReadiness,readinessCheckIn,readinessModeFor} from './session-readiness.mjs';
import {restoreWorkout,reviewLiveSubstitutionUndo,workoutExerciseBySlot,workoutReceipts,freestyleStockInventory,freestyleDeferredConvention} from './session-runtime.mjs';
import {executablePredecessor} from './catalog-contract.mjs';
import {liveCustomExerciseSnapshots,mergeHistoricalCustomCatalog,freestyleCatalogEntry,planCustomCatalog} from './custom-exercise-catalog.mjs';
import {projectWorkoutClock,projectWorkoutDuration,reviewRestAlert,reconcileRestAlert} from './workout-clock.mjs';
import {reviewLiveAdjustment,reviewAdaptiveRest,reviewWorkoutTuning} from './live-adjustment.mjs';
import {reportedEffortEvidence} from './draft-set-effort.mjs';
import {verifyManualAmplifierDecisionProvenance,verifyIssuedAmplifierDecisionProvenance} from './amplifier-progression.mjs';
import {reviewFreestyleIssuance,reviewSavedFreestyleIssuance,readFreestyleRoutines,reviewFreestyleRoutineChange,reviewFreestyleRoutine,startScheduledWorkout,applyScheduledWorkoutEvent,applyClockedScheduledTraining,commitScheduledTraining,reviewScheduledPerformance,createStrictScheduledPerformanceReader,
    reviewScheduledWorkoutClock,reviewScheduledRestAlert,reviewScheduledClockRecovery,reviewActiveEffortReconciliation,
    reviewFinishedReceiptRepair,verifyFreestyleProgressionProvenance,reviewScheduledEquipmentSwitch,reviewScheduledEquipmentSwitchUndo,readScheduledLiveAdditionOptions,reviewScheduledLiveExerciseAddition,readScheduledLiveSubstitutionOptions,reviewScheduledLiveSubstitution,reviewScheduledLiveSetAddition,reviewScheduledManualAmplifier,reviewSessionOnlySubstitution} from './scheduled-workout.mjs';

const refused=(reason,detail=null)=>({status:'controller_unresolved',reason,detail});
const clone=v=>structuredClone(v);
// No gym, or a gym without this movement: the lift still runs, with the weights typed in.
const WITHOUT_GYM=new Set(['ACTIVE_GYM_REQUIRED','GYM_MOVEMENT_NOT_CONFIGURED']);
// Keep the exact ordered materialization identity shared across read-only
// History and Performance projections; never use it as mutation authority.
async function orderedHistoryIdentity(workspace){
    const bytes=new TextEncoder().encode(JSON.stringify(workspace));
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    return {historySnapshot:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),snapshotBytes:bytes.byteLength};
}
// A prompt to report how a particular visit felt. Never infer tolerance
// or clearance from the presence of a report, or expose the answers in History.
function straightSetReports(state,index){
    return state.events.filter(e=>e.type==='record_manual_amplifier_hold').map(e=>{
        const {slotId,baseRowId}=e.review;
        const feedback=index.latest?.get(JSON.stringify([state.workoutId,slotId]))?.feedback;
        const exerciseId=state.rows.find(r=>r.id===baseRowId)?.identity.exerciseId;
        return {slotId,exerciseId,missing:index.status==='feedback_index_ready'?
            ['fatigue','discomfort'].filter(k=>!feedback?.[k]):null};
    });
}
// A final set with more than two reps in reserve cannot trigger a new
// extension. It can still qualify for the separately approved straight sets.
function straightReviewSlot(w,active){
    if(!active?.timer||active.timer.control)return null;
    const last=active.rows.find(r=>r.id===active.timer.sourceRowId);
    if(last?.kind!=='working'||!(last.actual?.rir>2))return null;
    const slotId=last.identity.slotId;
    if(active.rows.some(r=>r.kind==='working'&&r.identity.slotId===slotId&&r.status!=='performed')||
        !w.extensionReceipts?.some(r=>r.slotId===slotId&&r.identity?.exerciseId===last.identity.exerciseId))return null;
    const review=reviewScheduledManualAmplifier(w,{expectedWorkspaceRevision:w.revision,expectedRevision:active.revision,
        choice:{slotId,type:'drop_set',recordHold:true}});
    return review.status==='manual_amplifier_hold_review'?slotId:null;
}
// Display-only exact stock; never substitute history or another physical scope.
function registeredConvention(stock){
    if(stock?.inventory.kind==='barbell')return 'barbell_total';
    if(stock?.id==='rack:dumbbell')return 'dumbbell_per_hand';
    return stock?.inventory.convention??null;
}
function actualEntryStock(w,active){
    if(!active)return null;
    const registry=readGymRegistry(w),bySlotId=Object.create(null);
    const gyms=registry.status==='gym_registry_ready'?registry.registry.gyms.filter(g=>g.active):[];
    // The gym as it is now: plates taken out or added while training count at once.
    const now=identity=>{
        const gym=gyms.find(g=>g.id===identity.gymId),movement=gym?.movements.find(m=>m.exerciseId===identity.exerciseId);
        const variant=movement?.variants.find(v=>v.id===identity.equipmentInstanceId&&v.active&&v.attachments.includes(identity.attachmentId));
        return gym?.stocks.find(s=>s.id===variant?.stockId)?.inventory;
    };
    for(const slotId of new Set(active.rows.map(r=>r.identity.slotId))){
        const row=active.rows.find(r=>r.identity.slotId===slotId),ex=workoutExerciseBySlot(active,slotId);
        const switches=effectiveEquipmentSwitches(active.events,slotId);
        if(!ex||!switches)continue;
        let stock=switches.at(-1)?.review?.inventory;
        if(!switches.length){
            stock=active.issuance.freestyle?.inventory.find(x=>x.slotId===slotId)?.inventory??(ex.liveAddition===true?ex.inventory:ex.livePolicy?.inventory??ex.technique?.inventory??ex.percentageInventory??ex.firstExposureLoad?.inventory);
        }
        const current=now(row.identity);
        if(['barbell','smith'].includes(current?.kind)&&(!stock||stock.kind===current.kind&&stock.unit===current.unit))stock=current;
        else if(!stock)stock=current;
        const resolved=resolveLoadInventory(stock);
        if(resolved.status==='inventory_ready'&&resolved.unit===row.target.unit)bySlotId[slotId]={unit:resolved.unit,loads:resolved.loads,
            ...(['barbell','smith'].includes(stock?.kind)?{plateInventory:clone(stock)}:{})};
    }
    // The plates this gym has, for a bar lift it has no setup for (an EZ bar, a
    // landmine): the bar is drawn with these, never with plates it doesn't have.
    const used=active.rows.map(r=>r.identity.gymId),gym=gyms.find(g=>used.includes(g.id))??gyms.find(g=>g.id===registry.registry.defaultGymId);
    const bar=['barbell','smith'].map(kind=>gym?.stocks.find(s=>s.inventory?.kind===kind)?.inventory).find(Boolean);
    return {bySlotId,...(bar?{gymBar:clone(bar)}:{})};
}
// Original Progress overview, derived from actual completed workouts only.
// Civil-day windows follow the supplied reporting zone, not 24-hour offsets.
// The performance projection already verifies the entire available history;
// replay recent snapshots for exact rows and timer evidence. Never pool units.
function progressOverview(w,performance,asOf,timeZone){
    if(!Number.isSafeInteger(asOf)||asOf<=0)return {status:'unavailable',reason:'INVALID_REPORTING_TIME'};
    let formatter;
    try{formatter=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});}
    catch{return {status:'unavailable',reason:'INVALID_REPORTING_ZONE'};}
    const civil=at=>{
        const p=Object.fromEntries(formatter.formatToParts(at).map(x=>[x.type,x.value]));
        return dayNumber(p.year+'-'+p.month+'-'+p.day);
    };
    const end=civil(asOf);if(end===null)return {status:'unavailable',reason:'INVALID_REPORTING_DATE'};
    const date=n=>new Date(n*86400000).toISOString().slice(0,10);
    const days=Array.from({length:28},(_,i)=>({date:date(end-27+i),workouts:0}));
    const week={workouts:0,workingSets:0,totalReps:0,loadVolumeByUnit:{lb:0,kg:0},durationMs:0,incompleteDurations:0};
    const visits=new Map(),trainedWeeks=new Set();
    const monday=n=>n-((n+3)%7+7)%7;
    for(const snapshot of w.finishedWorkouts??[]){
        if(snapshot.finishedAt>asOf)continue;
        const day=civil(snapshot.finishedAt);if(day===null||day>end)continue;
        // The enclosing performance review has already replay-verified all finished workouts.
        trainedWeeks.add(monday(day));
        if(day<end-55)continue;
        const replay=restoreWorkout(snapshot);
        if(replay.status!=='session_ready'||replay.state.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snapshot))
            return {status:'unavailable',reason:'FINISHED_WORKOUT_REPLAY_REQUIRED'};
        const s=replay.state,rows=s.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual);
        if(day>=end-27)days[day-(end-27)].workouts++;
        const scopes=new Set(rows.map(r=>JSON.stringify([r.identity.exerciseId,r.identity.gymId,r.identity.equipmentInstanceId,r.identity.attachmentId,r.actual.unit])));
        for(const scope of scopes)visits.set(scope,(visits.get(scope)??0)+1);
        if(day<end-6)continue;
        week.workouts++;week.workingSets+=rows.length;
        for(const r of rows){week.totalReps+=r.actual.reps;if(Object.hasOwn(week.loadVolumeByUnit,r.actual.unit))week.loadVolumeByUnit[r.actual.unit]+=r.actual.load*r.actual.reps;}
        const duration=projectWorkoutDuration(s,s.finishedAt);
        if(duration)week.durationMs+=duration.durationMs;
        if(!duration||duration.durationIncomplete)week.incompleteDurations++;
    }
    const inWeek=at=>at<=asOf&&civil(at)>=end-6&&civil(at)<=end;
    const recent=performance.events.filter(e=>inWeek(e.completedAt)).sort((a,b)=>b.completedAt-a.completedAt||a.id.localeCompare(b.id));
    // Improvements in replayed history are not automatically verified PRs
    // when an older source is missing. Use completion's exact coverage gate.
    const known=new Set((w.finishedWorkouts??[]).map(s=>s.workoutId));
    const unmatchedReceipts=(w.coachingReceipts??[]).filter(r=>!known.has(r.workoutId));
    const unknownHistoricalCoverage=referenceOnlyHistoryCoverage(w).unknown;
    const byWorkout=new Map();
    for(const e of recent){const list=byWorkout.get(e.workoutId)??[];list.push(e);byWorkout.set(e.workoutId,list);}
    let verifiedRecordCount=0,withheldRecordCount=0;
    for(const [workoutId,events] of byWorkout){
        const reviewed=reviewPRNotifications({events,workoutId,unmatchedReceipts,unknownHistoricalCoverage});
        if(reviewed.status!=='pr_notifications_ready')return {status:'unavailable',reason:'WEEKLY_PR_REVIEW_UNRESOLVED'};
        verifiedRecordCount+=reviewed.notifications.reduce((n,g)=>n+g.metrics.length,0);
        withheldRecordCount+=reviewed.withheldEventIds.length;
    }
    const eligible=[...visits].map(([scope,workouts])=>({scope,workouts,points:performance.strengthEvidence
        .filter(p=>p.scope===scope&&p.completedAt<=asOf&&civil(p.completedAt)>=end-55)
        .sort((a,b)=>a.completedAt-b.completedAt||a.workoutId.localeCompare(b.workoutId))}))
        .filter(v=>v.points.length>=2).sort((a,b)=>b.workouts-a.workouts||b.points.at(-1).completedAt-a.points.at(-1).completedAt||a.scope.localeCompare(b.scope));
    const featured=eligible[0];
    let streakWeeks=0,cursor=trainedWeeks.has(monday(end))?monday(end):monday(end)-7;
    while(trainedWeeks.has(cursor)){streakWeeks++;cursor-=7;}
    return {status:'ready',asOf,timeZone:formatter.resolvedOptions().timeZone,from:date(end-6),through:date(end),
        days,week,trainedDays:days.filter(d=>d.workouts>0).length,streakWeeks,improvementCount:recent.length,verifiedRecordCount,withheldRecordCount,
        recentImprovements:recent.slice(0,3),featured:featured?{scope:featured.scope,workouts:featured.workouts,
            first:featured.points[0].estimated1RM,latest:featured.points.at(-1).estimated1RM,
            points:featured.points.slice(-12).map(p=>({workoutId:p.workoutId,completedAt:p.completedAt,estimated1RM:p.estimated1RM}))}:null,
        partial:performance.historyCoverage.scope==='replay_history_only'};
}
// Actual volume is a controller projection of replay-verified working rows,
// never the current plan or archived reference-only evidence.
function loggedProgressVolume(w,catalog,asOf,coverage){
    if(!Number.isSafeInteger(asOf)||asOf<=0||!Array.isArray(catalog)||!catalog.length)
        return {status:'unavailable'};
    const since=asOf-7*86400000;
    const recent=(w.finishedWorkouts??[]).filter(s=>s.finishedAt>=since&&s.finishedAt<=asOf);
    const sessions=[],replayed=[];
    for(const [i,snapshot] of recent.entries()){
        const replay=restoreWorkout(snapshot);
        if(replay.status!=='session_ready'||replay.state.status!=='finished'||
            JSON.stringify(replay.state)!==JSON.stringify(snapshot))return {status:'unavailable'};
        replayed.push(replay.state);
        sessions.push({dayId:'logged-'+i,exercises:replay.state.rows.filter(r=>r.kind==='working'&&r.status==='performed')
            .map((r,j)=>({slotId:'logged-'+i+'-'+j,exerciseId:r.identity.exerciseId,sets:1}))});
    }
    catalog=mergeHistoricalCustomCatalog(catalog,replayed);
    if(!catalog)return {status:'unavailable',reason:'CUSTOM_EXERCISE_HISTORY_CREDIT_REVIEW_REQUIRED'};
    const muscles=[...new Set(catalog.flatMap(e=>Object.keys(e.muscles??{})))].sort();
    const ids=[...new Set([...muscles,'lats','upper_back'])].map(m=>'direct.'+m).concat(muscles.map(m=>'fractional.'+m),['region.lats','region.upper_back']);
    const result=executablePredecessor({sessions},catalog,ids);
    if(result.status!=='predecessor_ready')return {status:'unavailable',reason:result.reason};
    // The parts the plan's breakdowns tell apart (abs, obliques, serratus,
    // brachialis, tibialis) counted the same way, so a week done as planned logs
    // the planned sets (muscle-parts.mjs).
    const rows=ledgersWithParts(result.predecessor.ledger,sessions,catalog).filter(r=>r.actual>0).map(r=>({id:r.id,name:r.id.split('.')[1],sets:r.actual/1000}));
    // Recovery evidence is descriptive: count actual direct exposures and the
    // last verified completion, not a prediction of physiological readiness.
    const directIds=ids.filter(id=>id.startsWith('direct.')), exposure=new Map();
    for(const [i,session] of sessions.entries()){
        const dose=executablePredecessor({sessions:[session]},catalog,directIds);
        if(dose.status!=='predecessor_ready')return {status:'unavailable',reason:dose.reason};
        for(const row of dose.predecessor.ledger){
            if(row.actual<=0)continue;
            const prev=exposure.get(row.id);
            exposure.set(row.id,{sessions:(prev?.sessions??0)+1,
                lastCompletedAt:Math.max(prev?.lastCompletedAt??0,replayed[i].finishedAt)});
        }
    }
    // Exposures are counted on the catalog's own muscles; a part (brachialis) has none of its own.
    const recovery=rows.filter(r=>r.id.startsWith('direct.')&&exposure.has(r.id)).map(r=>{
        const evidence=exposure.get(r.id);
        return {...r,...evidence,hoursSinceCompletion:Math.floor((asOf-evidence.lastCompletedAt)/3600000)};
    });
    return {status:'ready',workouts:recent.length,workingSets:result.predecessor.workingSets,
        partial:coverage.scope==='replay_history_only',direct:rows.filter(r=>r.id.startsWith('direct.')),
        credited:rows.filter(r=>r.id.startsWith('fractional.')),
        // Lats and upper back credited work (views of back work, not extra sets).
        regions:rows.filter(r=>r.id.startsWith('region.')),recovery};
}
// Display-only actuals. Never feed these into load selection. Match the
// physical equipment and exact working-set position; do not merge sessions
// or copy a different machine's numbers. Bound interactive history replay.
const performanceScope=r=>JSON.stringify([r.identity.exerciseId,r.identity.gymId,
    r.identity.equipmentInstanceId,r.identity.attachmentId,r.target.unit]);
// Supplemental rows remain visible in verified history, but must not
// become the previous prescribed value when a future plan changes dose.
// Draft estimates reuse only reported effort on the first straight working set.
function draftEffortEvidence(w,active){
    if(!active||!Array.isArray(w.finishedWorkouts)||!Array.isArray(w.coachingReceipts))return {};
    const byRowId={};
    for(const row of active.rows.filter(r=>r.kind==='working'&&r.position===1&&r.status==='pending')){
        const slot=row.identity.slotId,ex=workoutExerciseBySlot(active,slot);
        const inventory=ex?.livePolicy?.inventory;
        if(inventory?.kind!=='barbell'||!Number.isInteger(row.target.rir)||ex.temporaryLoad||ex.amplifierHold||ex.amplifierReentry||row.manualSupplementalSet||ex.technique||ex.strengthScheme||
            active.issuance.freestyle||active.executionGroups?.length||effectiveEquipmentSwitches(active.events,slot)?.length!==0)continue;
        const bound=reviewGymBinding(w,row.identity);
        if(bound.status!=='gym_binding_ready'||JSON.stringify(bound.binding.inventory)!==JSON.stringify(inventory)||
            inventory.unit!==row.target.unit)continue;
        const history=(w.finishedWorkouts??[]).filter(s=>s.rows.some(r=>r.kind==='working'&&r.identity.slotId===slot))
            .sort((a,b)=>b.finishedAt-a.finishedAt).slice(0,3);
        if(history.length!==3||new Set(history.map(s=>s.workoutId)).size!==3||new Set(history.map(s=>s.finishedAt)).size!==3)continue;
        const observations=[];
        for(const snapshot of history){
            if(!(snapshot.finishedAt<active.issuedAt&&active.issuedAt-snapshot.finishedAt<=42*86400000))break;
            const replay=restoreWorkout(snapshot);
            if(replay.status!=='session_ready'||replay.state.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snapshot))break;
            const prior=workoutExerciseBySlot(snapshot,slot);
            if(!prior||JSON.stringify(prior.livePolicy)!==JSON.stringify(ex.livePolicy)||JSON.stringify(prior.livePolicy?.inventory)!==JSON.stringify(inventory)||prior.technique||prior.strengthScheme||
                snapshot.issuance.planId!==active.issuance.planId||snapshot.executionGroups?.length||
                effectiveEquipmentSwitches(snapshot.events,slot)?.length!==0)break;
            const receipts=workoutReceipts(snapshot);
            if(receipts.status!=='receipts_ready')break;
            const candidates=receipts.receipts.filter(r=>r.identity.slotId===slot);
            const receipt=candidates[0];
            if(candidates.length!==1||receipt.mixedEquipment||receipt.supplementalSets?.length||receipt.shortened||receipt.temporarySession||
                receipt.temporaryLoad!==undefined||receipt.timeLimitedSession||receipt.unit!==row.target.unit||
                !receipt.verified||!receipt.completed||receipt.sets.some(s=>s.status!=='performed'||s.pain||s.interrupted||
                    s.nonComparable||s.techniqueBreakdown||s.recordIneligible)||
                !['exerciseId','slotId','equipmentInstanceId','attachmentId','gymId'].every(k=>row.identity[k]&&receipt.identity[k]===row.identity[k]))break;
            const saved=(w.coachingReceipts??[]).filter(r=>r.receiptId===receipt.receiptId);
            if(saved.length!==1||JSON.stringify(saved[0])!==JSON.stringify(receipt))break;
            const context=performanceComparisonContext(snapshot,receipt),actual=receipt.sets.find(s=>s.position===1);
            if(context.clockInterruptedExposure||context.observedTechnique||!Number.isInteger(actual?.rir)||actual.rir<0||actual.rir>10||
                !(actual.load>0)||!Number.isInteger(actual.reps)||actual.reps<1||actual.reps>10)break;
            // The logger can prefill prescribed RIR. Old rows do not record
            // interaction with that control, so matching values cannot establish reported effort.
            const performed=snapshot.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slot&&r.position===1);
            if(performed.length!==1||performed[0].target.restSeconds!==row.target.restSeconds||performed[0].actual?.rir!==actual.rir)break;
            const effortSource=reportedEffortEvidence(performed[0]);
            if(!['reported','legacy_different'].includes(effortSource))break;
            observations.push({load:actual.load,reps:actual.reps,rir:actual.rir,receiptId:receipt.receiptId,effortSource});
        }
        if(observations.length!==3||observations.some(s=>s.load!==observations[0].load||s.reps!==observations[0].reps))continue;
        const values=observations.map(s=>s.rir),low=Math.min(...values),high=Math.max(...values);
        if(high-low>1)continue;
        byRowId[row.id]={method:'reported-first-set-v1',workspaceRevision:w.revision,workoutId:active.workoutId,
            workoutRevision:active.revision,rowId:row.id,asOf:active.issuedAt,identity:clone(row.identity),unit:row.target.unit,
            plannedRir:row.target.rir,load:observations[0].load,reps:observations[0].reps,low,high,receiptIds:observations.map(s=>s.receiptId),
            effortSources:observations.map(s=>s.effortSource)};
    }
    return byRowId;
}

export function previousWorkoutActuals(w,active){
    const comparable=r=>r.kind==='working'&&!r.manualSupplementalSet;
    const scopes=new Set(active.rows.filter(comparable).map(performanceScope)),last=new Map();
    const snapshots=w.finishedWorkouts??[];
    if(!Array.isArray(snapshots)||snapshots.some(s=>!s||!Number.isFinite(s.finishedAt)||!Array.isArray(s.rows)))
        return {status:'previous_actuals_unresolved'};
    // Scan newest-first across the available replay history. The cheap
    // identity prefilter avoids replaying unrelated workouts; each scope
    // is resolved at its first matching visit, including ambiguity.
    // Do not let an arbitrary global recent-workout cutoff hide a sparse lift.
    const recent=[...snapshots].sort((a,b)=>b.finishedAt-a.finishedAt||a.workoutId.localeCompare(b.workoutId));
    let examined=0,replayed=0;
    for(const snapshot of recent){
        examined++;
        if(!scopes.size)break;
        if(!snapshot.rows.some(r=>comparable(r)&&r.status==='performed'&&r.identity&&r.target&&scopes.has(performanceScope(r))))continue;
        replayed++;
        const replay=restoreWorkout(snapshot);
        if(replay.status!=='session_ready'||replay.state.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snapshot))
            return {status:'previous_actuals_unresolved'};
        const matches=new Map();
        for(const r of replay.state.rows){
            if(!comparable(r)||r.status!=='performed')continue;
            const scope=performanceScope(r);
            if(!scopes.has(scope))continue;
            const rows=matches.get(scope)??[];rows.push(r);matches.set(scope,rows);
        }
        for(const [scope,rows] of matches){
            // Multiple visits at the same equipment are ambiguous for
            // position-based comparison. Withhold rather than guess.
            const unique=new Set(rows.map(r=>r.position)).size===rows.length;
            last.set(scope,unique?{workoutId:snapshot.workoutId,finishedAt:snapshot.finishedAt,rows}:null);
            scopes.delete(scope);
        }
    }
    const byRowId=Object.fromEntries(active.rows.filter(comparable).flatMap(r=>{
        const visit=last.get(performanceScope(r)),prior=visit?.rows.find(x=>x.position===r.position);
        return prior?[[r.id,{workoutId:visit.workoutId,finishedAt:visit.finishedAt,actual:clone(prior.actual)}]]:[];
    }));
    // A back-off variation's link to the day's top sets, for its first weight.
    const i=active.issuance,session=w.plans?.find(p=>p.id===i?.planId)?.weeks?.find(x=>x.id===i?.weekId)?.sessions?.find(s=>s.dayId===i?.dayId);
    const backoffs=Object.fromEntries((session?.exercises??[]).filter(e=>e.prescription?.backoffStart&&
        active.rows.some(r=>r.identity?.slotId===e.prescription.backoffStart.slotId))
        .map(e=>[e.slotId,clone(e.prescription.backoffStart)]));
    return {status:'previous_actuals_ready',byRowId,...(Object.keys(backoffs).length?{backoffs}:{}),historyLimit:recent.length,limited:false,examined,replayed,
        coverage:referenceOnlyHistoryCoverage(w)};
}

// The web UI's rewrite-side boundary. No numerical prescriptions are
// synthesized here. All review and mutation commands delegate to the
// existing owners; no incumbent fallback, automatic approval or rebase.
// Durable snapshots, not React state, own the current revisions.
// Discovery for an individually owned initial percentage basis. The
// actual plan operation remains the sole approval and commit authority.
function initialPercentageScopes(plan,mode='initialize'){
    const rows=planWeekHistory(plan).flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription?.percentageProtocol)
        .map(e=>({week:w,dayId:s.dayId,exercise:e,protocol:e.prescription.percentageProtocol}))));
    const groups=new Map();
    for(const row of rows){
        const id=JSON.stringify([row.week.blockId,row.exercise.slotId,row.exercise.exerciseId]);
        const group=groups.get(id)??[];group.push(row);groups.set(id,group);
    }
    return [...groups.entries()].flatMap(([id,group])=>{
        const first=group[0],{blockId}=first.week,{slotId,exerciseId}=first.exercise;
        const previousBasis=(plan.trainingMaxBases??[]).find(b=>b.blockId===blockId&&b.identity.slotId===slotId);
        if(group.length!==first.protocol.weeks||group.some(x=>!dayStillToTrain(plan,x.week,x.dayId)||!validPercentagePrescription(x.protocol))||
            requiresSupplementalBasis(plan,blockId,exerciseId)||texasSlots(plan,blockId,exerciseId).length>=3)return [];
        const prior=rows.filter(x=>x.week.absoluteWeek<first.week.absoluteWeek&&x.exercise.slotId===slotId&&x.exercise.exerciseId===exerciseId);
        if(mode==='protocol_advance'||mode==='protocol_reset'){
            const protocol=first.protocol,scheme=protocol.scheme,wave=['rippler','jt'].includes(scheme),staged=scheme==='gzclp'&&protocol.stage!==undefined;
            if(previousBasis||!prior.length||(!wave&&!staged&&protocol.tier!=='t1')||(!wave&&!staged&&!['nsuns','madcow','gvt'].includes(scheme)))return [];
            const predecessorBlockId=prior.at(-1).week.blockId,predecessor=prior.filter(x=>x.week.blockId===predecessorBlockId);
            const basis=(plan.trainingMaxBases??[]).find(b=>b.blockId===predecessorBlockId&&b.identity.slotId===slotId&&b.identity.exerciseId===exerciseId);
            if(!basis||basis.sharedGroup!==undefined||planWeekHistory(plan).filter(w=>w.absoluteWeek<first.week.absoluteWeek).at(-1)?.blockId!==predecessorBlockId||
                predecessor.some(x=>x.week.status!=='completed'||!validPercentagePrescription(x.protocol)||x.protocol.scheme!==scheme||x.protocol.tier!==protocol.tier)||
                predecessor.length!==group.length)return [];
            if(wave&&(![3,4].includes(group.length)||(scheme==='rippler'&&group.length!==3)||
                predecessor.some((x,i)=>x.protocol.phase!==group[i].protocol.phase||JSON.stringify(x.protocol.rows)!==JSON.stringify(group[i].protocol.rows))))return [];
            if(!wave&&group.length!==1)return [];
            const priorStage=predecessor[0].protocol.stage;
            // Authored target stages can become stale after actual hard
            // misses. Keep the exact predecessor scope discoverable;
            // canonical review still decides the earned stage and load.
            if(staged&&(!priorStage||(mode==='protocol_reset'&&priorStage!==3)))return [];
            if(!staged&&mode==='protocol_reset')return [];
            if(['madcow','gvt'].includes(scheme)&&predecessor[0].protocol.phase!==protocol.phase)return [];
            return [{id,blockId,slotId,exerciseId,rows:group,previousBasis:basis,predecessorBlockId,
                ...(staged?{priorStage,nextStage:protocol.stage}:{})}];
        }
        if(mode==='advance'||mode==='recover'){
            if(previousBasis||first.protocol.scheme!=='531'||first.protocol.tier!=='t1'||!prior.length)return [];
            const predecessorBlockId=prior.at(-1).week.blockId,predecessor=prior.filter(x=>x.week.blockId===predecessorBlockId);
            const basis=(plan.trainingMaxBases??[]).find(b=>b.blockId===predecessorBlockId&&b.identity.slotId===slotId&&b.identity.exerciseId===exerciseId);
            if(!basis||basis.sharedGroup!==undefined||predecessor.length!==4||
                predecessor.some(x=>x.week.status!=='completed'||x.protocol.scheme!=='531'||x.protocol.tier!=='t1'))return [];
            if(mode==='recover'&&planWeekHistory(plan).filter(w=>w.absoluteWeek<first.week.absoluteWeek).at(-1)?.blockId!==predecessorBlockId)return [];
            const effective=percentageBasisHistory(plan,predecessorBlockId,basis.identity).at(-1)?.basis;
            if(!effective)return [];
            return [{id,blockId,slotId,exerciseId,rows:group,previousBasis:mode==='recover'?effective:basis,predecessorBlockId}];
        }
        const before=prior.at(-1)?.week.blockId;
        // A block passed without a max (every day skipped) leaves this one to start fresh.
        if(before&&(mode!=='initialize'||(plan.trainingMaxBases??[]).some(b=>b.blockId===before&&b.identity.slotId===slotId))||(mode==='initialize'?!!previousBasis:!previousBasis||previousBasis.sharedGroup!==undefined||
            (plan.percentageRecalibrations??[]).some(r=>r.blockId===blockId&&r.slotId===slotId)))return [];
        return [{id,blockId,slotId,exerciseId,rows:group,previousBasis:previousBasis??null}];
    });
}
// Discover the exact completed prefix and still-unissued suffix of an
// individual percentage block. Actual effort/gap eligibility stays in the
// canonical recalibration review; this projection cannot authorize it.
function individualRecalibrationScopes(plan){
    const all=planWeekHistory(plan);
    return (plan.trainingMaxBases??[]).flatMap(initial=>{
        if(initial.sharedGroup!==undefined)return [];
        const {blockId,identity}=initial,{exerciseId,slotId}=identity;
        const rows=all.filter(w=>w.blockId===blockId).flatMap(w=>w.sessions.flatMap(s=>s.exercises
            .filter(e=>e.slotId===slotId&&e.exerciseId===exerciseId).map(exercise=>({week:w,exercise,protocol:exercise.prescription?.percentageProtocol}))));
        if(rows.length<2||rows.some((r,i)=>!validPercentagePrescription(r.protocol)||r.protocol.week!==i+1||
            r.protocol.weeks!==rows.length||r.exercise.sets!==r.protocol.rows.length))return [];
        const first=rows.findIndex(r=>r.week.status==='planned'),history=percentageBasisHistory(plan,blockId,identity),last=history.at(-1);
        if(first<1||!last||last.fromWeek>=first+1||rows.slice(0,first).some(r=>r.week.status!=='completed')||
            rows.slice(first).some(r=>r.week.status!=='planned'))return [];
        return [{id:JSON.stringify([blockId,slotId,exerciseId]),blockId,slotId,exerciseId,rows:rows.slice(first),
            previousBasis:last.basis,fromWeek:first+1}];
    });
}
// Discover complete shared scopes from saved prescriptions. This is only
// a read projection; the canonical group review must approve every member.
function sharedPercentageScopes(plan,mode){
    const history=planWeekHistory(plan),bases=plan.trainingMaxBases??[],groups=[],
        recalibrate=['shared_recalibrate','shared_return_recalibrate'].includes(mode),recover=mode==='shared_recover';
    const blocks=[...new Set(history.map(w=>w.blockId))];
    for(const blockId of blocks){
        const weeks=history.filter(w=>w.blockId===blockId);
        if(!weeks.length)continue;
        const exerciseIds=[...new Set(weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>
            ['531beg','texas'].includes(e.prescription?.percentageProtocol?.scheme)).map(e=>e.exerciseId))))];
        for(const exerciseId of exerciseIds){
            for(const groupKind of ['531beg-fsl-v1','texas-v1']){
                const supplemental=groupKind==='531beg-fsl-v1',readRows=id=>supplemental?supplementalSlots(plan,id,exerciseId):texasSlots(plan,id,exerciseId);
                const parts=supplemental?['t1','t2']:['tx_volume','tx_recovery','tx_intensity'],field=supplemental?'tier':'dayType',count=supplemental?4:1;
                const partition=rows=>{
                    const members=parts.map(part=>{
                        const selected=rows.filter(r=>r.protocol[field]===part);
                        const slotId=selected[0]?.exercise.slotId;
                        return selected.length===count&&slotId&&selected.every((r,i)=>r.exercise.slotId===slotId&&
                            r.protocol.week===i+1&&r.week.weekInBlock===i+1&&r.protocol.weeks===count&&
                            r.exercise.sets===r.protocol.rows.length&&validPercentagePrescription(r.protocol))?
                            {slotId,part,rows:selected}:null;
                    });
                    if(rows.length!==count*parts.length||members.some(m=>!m)||new Set(members.map(m=>m.slotId)).size!==parts.length||
                        (!supplemental&&!rows.every((r,i)=>r.protocol.dayType===parts[i])))return null;
                    return members;
                };
                const members=partition(readRows(blockId));
                if(!members||!recalibrate&&members.some(m=>m.rows.some(r=>!dayStillToTrain(plan,r.week,r.session.dayId))))continue;
                if(recalibrate){
                    if(!supplemental)continue; // Texas has no mid-block shared recalibration.
                    const index=weeks.findIndex(w=>w.status==='planned'),fromWeek=index+1;
                    if(index<1||weeks.slice(0,index).some(w=>w.status!=='completed')||weeks.slice(index).some(w=>w.status!=='planned'))continue;
                    const initial=members.map(m=>bases.find(b=>b.blockId===blockId&&b.identity.slotId===m.slotId&&b.identity.exerciseId===exerciseId));
                    if(initial.some(b=>!b||b.sharedGroup!==groupKind))continue;
                    const timelines=initial.map(b=>percentageBasisHistory(plan,blockId,b.identity));
                    if(timelines.some(t=>!t.length||t.at(-1).fromWeek>=fromWeek))continue;
                    const previousBases=timelines.map(t=>t.at(-1).basis);
                    if(previousBases.some(b=>b.load!==previousBases[0].load||b.unit!==previousBases[0].unit||b.revision!==previousBases[0].revision||
                        ['gymId','equipmentInstanceId','attachmentId'].some(k=>b.identity[k]!==previousBases[0].identity[k])))continue;
                    const suffix=members.map(m=>({...m,rows:m.rows.slice(index)}));
                    groups.push({id:JSON.stringify([blockId,exerciseId,groupKind]),blockId,exerciseId,groupKind,members:suffix,
                        rows:suffix.flatMap(m=>m.rows),previousBases,fromWeek});
                    continue;
                }
                if(members.some(m=>bases.some(b=>b.blockId===blockId&&b.identity.slotId===m.slotId)))continue;
                const priorBlocks=blocks.slice(0,blocks.indexOf(blockId)),predecessorBlockId=priorBlocks.findLast(id=>readRows(id).length);
                let previousBases=[];
                if(mode==='shared_initialize'){
                    if(predecessorBlockId&&members.some(m=>bases.some(b=>b.blockId===predecessorBlockId&&b.identity.slotId===m.slotId)))continue;
                }else if(mode==='shared_advance'||recover){
                    if(!predecessorBlockId||priorBlocks.at(-1)!==predecessorBlockId)continue;
                    const preceding=partition(readRows(predecessorBlockId));
                    if(!preceding||preceding.some((m,i)=>m.slotId!==members[i].slotId||m.rows.some(r=>r.week.status!=='completed')))continue;
                    previousBases=members.map(m=>bases.find(b=>b.blockId===predecessorBlockId&&b.identity.slotId===m.slotId&&b.identity.exerciseId===exerciseId));
                    if(previousBases.some(b=>!b||b.sharedGroup!==groupKind))continue;
                    if(recover)previousBases=previousBases.map(b=>percentageBasisHistory(plan,predecessorBlockId,b.identity).at(-1)?.basis);
                    if(previousBases.some(b=>!b)||previousBases.some(b=>
                        b.load!==previousBases[0].load||b.unit!==previousBases[0].unit||b.revision!==previousBases[0].revision||
                        ['gymId','equipmentInstanceId','attachmentId'].some(k=>b.identity[k]!==previousBases[0].identity[k])))continue;
                }else continue;
                groups.push({id:JSON.stringify([blockId,exerciseId,groupKind]),blockId,exerciseId,groupKind,members,
                    rows:members.flatMap(m=>m.rows),previousBases,predecessorBlockId:predecessorBlockId??null});
            }
        }
    }
    return groups;
}
function sharedStock(workspace,scope,selection){
    const identityKeys=['gymId','equipmentInstanceId','attachmentId'];
    if(!identityKeys.every(k=>typeof selection[k]==='string'&&selection[k].length))return null;
    const groupIdentities=scope.members.map(m=>({exerciseId:scope.exerciseId,slotId:m.slotId,
        gymId:selection.gymId,equipmentInstanceId:selection.equipmentInstanceId,attachmentId:selection.attachmentId}));
    const reviews=groupIdentities.map(identity=>reviewGymBinding(workspace,identity));
    if(reviews.some(r=>r.status!=='gym_binding_ready'))return null;
    const first=reviews[0],inventory=first.binding.inventory;
    if(!['lb','kg'].includes(inventory.unit)||reviews.some(r=>JSON.stringify(r.binding.inventory)!==JSON.stringify(inventory)))return null;
    if(scope.previousBases.length&&scope.previousBases.some((b,i)=>b.unit!==inventory.unit||
        Object.keys(groupIdentities[i]).some(k=>b.identity[k]!==groupIdentities[i][k])))return null;
    return {groupIdentities,inventory,gymLabel:first.gymLabel,equipmentLabel:first.equipmentLabel};
}
// The next workout's lifts that were logged before, so their weight carries on.
// Every prescription asks for "calibration or verified history", so this is what
// tells a lift with no weight yet from the others.
function liftsLoggedBefore(w,session){
    const want=new Set(session.exercises.map(e=>e.exerciseId)),found=[],workouts=w.finishedWorkouts??[];
    for(let i=workouts.length-1;i>=0&&want.size;i--)for(const r of workouts[i].rows??[])
        if(r.kind==='working'&&r.status==='performed'&&want.delete(r.identity?.exerciseId))found.push(r.identity.exerciseId);
    return found;
}
export function createBrowserTrainingController(store,{legacyMigration=null,originalRecovery=null,historyReadMetrics=null}={}){
    // One immutable snapshot result; no persistent cache or approval authority.
    let topologyDiscoveryCache=null,loggerHistoryCache=null,historyRecordCache=null;
    const strictHistoryReader=createStrictScheduledPerformanceReader();
    if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')
        throw new Error('REWRITE_WORKSPACE_STORE_REQUIRED');
    // Bind the source and origin owner at construction; a screen command
    // cannot substitute a different store, catalog or ownership object.
    const migration=legacyMigration===null?null:{
        storage:legacyMigration.storage,ownership:legacyMigration.ownership,
        baseCatalog:clone(legacyMigration.baseCatalog)
    };
    function migrationReady(){
        if(typeof migration?.storage?.getItem!=='function'||typeof migration?.ownership?.require!=='function'||
            typeof migration?.ownership?.writable!=='function'||!Array.isArray(migration?.baseCatalog))return false;
        migration.ownership.require();
        return migration.ownership.writable();
    }
    function projectView(w,request){
        const {planId,today}=request??{};
        const plan=w.plans.find(p=>p.id===planId);
        if(!plan)return refused('SELECTED_PLAN_REQUIRED');
        const calendar=calendarToday(plan,today);
        if(calendar.status!=='calendar_ready')return refused(calendar.reason,calendar);
        const week=plan.weeks.find(v=>v.id===calendar.next?.weekId);
        const session=week?.sessions.find(s=>s.dayId===calendar.next?.dayId);
        if(calendar.next&&(!week||!session))return refused('NEXT_SESSION_PROJECTION_UNRESOLVED');
        let active=null;
        if(w.activeWorkout&&!w.activeWorkout.issuance?.freestyle){
            const replay=restoreWorkout(w.activeWorkout);
            if(replay.status!=='session_ready')return refused('ACTIVE_WORKOUT_REPLAY_REQUIRED');
            active=replay.state;
        }
        const pinnedNotes=active?readPinnedWorkoutNotes(w,[...new Set(active.rows.map(r=>r.identity.exerciseId))]):null;
        const previousActuals=active?previousWorkoutActuals(w,active):null;
        const upcoming=session?clone(sessionWithOwnLifts(plan,week,sessionWithWeekSwap(plan,week,session,ownLiftCatalog(w)),ownLiftCatalog(w))):null;
        return {status:'training_view_ready',workspaceRevision:w.revision,pinnedNotes,previousActuals,draftEffort:draftEffortEvidence(w,active),actualEntryStock:actualEntryStock(w,active),
            planRevision:plan.revision,plan:clone(plan),calendar,
            mode:trainingModeView(plan),
            peakEventChoices:active?[]:peakEventChoices(plan,today),
            peakEventAssessment:plan.peakEvent?reviewPeakEvent({plan,today}):null,
            nextSession:session?{weekId:week.id,absoluteWeek:week.absoluteWeek,
                // With a swap saved for this day of a week under way (week-swaps.mjs): the lift that will be done.
                phase:week.phase,session:upcoming}:null,
            loggedBefore:upcoming?liftsLoggedBefore(w,upcoming):[],
            // Where a day was done with other lifts than planned (done-lifts.mjs), for every screen that lists them.
            doneLifts:doneLifts(plan,[...(w.finishedWorkouts??[]),...(active?[active]:[])]),
            activeWorkout:active?clone(active):null,straightReviewSlot:straightReviewSlot(w,active),
            canStart:!plan.libraryDisposition&&!w.activeWorkout&&calendar.issueEligible,
            canResume:!!active};
    }
    async function readView(request){return projectView(await store.read(),clone(request));}
    let clockView=null;
    // For what only reads, over and over during a workout: no copy of the workspace.
    const readSaved=async()=>store.readSaved?store.readSaved():store.read();
    // Home, Plan and Workout derive from one durable snapshot. A running
    // workout owns selection even if the screen requested a different plan.
    async function readTrainingScreen({planId,today}={}){
        clockView=null;
        const w=await readSaved();
        const cycle=w.sekuFit?{sekuFit:{week:w.sekuFit.week,day:w.sekuFit.day,active:!!w.sekuFit.active,
            sessions:w.sekuFit.history.filter(h=>h.logs.some(l=>!l.skip)).map(h=>({
                week:h.week,day:h.day,label:h.label,date:h.date,finishedAt:h.finishedAt,sets:h.logs.filter(l=>!l.skip).length,
                exercises:[...new Set(h.logs.filter(l=>!l.skip).map(l=>l.id))]}))}}:{};
        const activeId=w.activeWorkout?.issuance?.planId;
        if(w.activeWorkout?.issuance?.effortEvidencePolicy===undefined&&w.activeWorkout?.events?.some(e=>e.actual?.rirSource==='prefilled')){
            const replay=restoreWorkout(w.activeWorkout);
            if(replay.reason==='TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED'){
                const review=await reviewActiveEffortReconciliation(w,{expectedWorkspaceRevision:w.revision,expectedRevision:w.activeWorkout.revision});
                if(review.status!=='active_effort_reconciliation_review')return refused(review.reason);
                return {status:'training_screen_effort_recovery_required',workspaceRevision:w.revision,selectionLocked:true,library:[],effortRecovery:review};
            }
        }
        let freestyleView=null;
        if(w.activeWorkout?.issuance?.freestyle){
            const r=restoreWorkout(w.activeWorkout);
            if(r.status!=='session_ready'||JSON.stringify(r.state)!==JSON.stringify(w.activeWorkout))return refused('ACTIVE_WORKOUT_REPLAY_REQUIRED');
            const active=r.state;
            freestyleView={activeWorkout:clone(active),pinnedNotes:readPinnedWorkoutNotes(w,[...new Set(active.rows.map(r=>r.identity.exerciseId))]),previousActuals:previousWorkoutActuals(w,active),actualEntryStock:actualEntryStock(w,active)};
            clockView={workspaceRevision:w.revision,state:clone(active),anchor:clone(w.workoutClockAnchor),acknowledgedId:w.restAlertAcknowledgedId};
        }
        const visiblePlans=w.plans.filter(p=>!p.libraryDisposition);
        const validId=id=>visiblePlans.some(p=>p.id===id)?id:null;
        const requested=activeId??validId(planId)??validId(w.selectedTrainingPlanId)??
            validId(w.legacyLibraryMaterialization?.selectedPlanId)??(visiblePlans.length===1?visiblePlans[0].id:null);
        const personalExerciseOptions=w.activeWorkout?[]:(liveCustomExerciseSnapshots(w)??[]).filter(s=>s.entry.flags?.compound===false&&
            reviewGymBinding(w,{slotId:'builder:'+s.entry.id,exerciseId:s.entry.id}).status==='gym_binding_ready');
        const profile=trainingProfileIndex(w.profileEvents);
        // Read-only discovery projection, not a construction catalog.
        // entry: the lift as the catalog row it moves and loads like, with its own
        // id and name, for a lift made from a catalog lift (the apps name it from this).
        const ownEntries=ownCustomSnapshots(w);
        const personalExerciseLibrary=profile.status==='training_profile_index_ready'?profile.customExercises.map(d=>({
            exerciseId:d.exerciseId,name:d.name,baseExerciseId:d.baseExerciseId,notes:d.notes,archived:d.archived,
            ...(ownEntries.has(d.exerciseId)?{entry:clone(ownEntries.get(d.exerciseId).entry)}:{})
        })):null;
        const exerciseFavorites=profile.status==='training_profile_index_ready'?profile.exerciseFavorites:null;
        const exerciseBans=profile.status==='training_profile_index_ready'?profile.exerciseBans.filter(x=>x.banned).map(x=>x.exerciseId):[];
        const exerciseSetups=profile.status==='training_profile_index_ready'?profile.exerciseSetups:null;
        const preferredUnit=profile.status==='training_profile_index_ready'?profile.preferredUnit:'lb',preferredUnitEventId=profile.status==='training_profile_index_ready'?profile.preferredUnitEventId:null;
        // These are read-only labels for registered setups, not suggested
        // prescriptions. Never infer an angle from a catalog name or cues.
        const setupRegistry=readGymRegistry(w);
        const setupGyms=setupRegistry.status==='gym_registry_ready'?setupRegistry.registry.gyms:[];
        const registeredExerciseSetups=setupGyms.filter(g=>g.active).flatMap(g=>g.movements.flatMap(m=>
            m.variants.filter(v=>v.active).map(v=>({exerciseId:m.exerciseId,gymId:g.id,gymLabel:g.label,
                equipmentInstanceId:v.id,equipmentLabel:v.label,loadingConvention:registeredConvention(g.stocks.find(stock=>stock.id===v.stockId)),attachments:[...v.attachments],
                defaultAttachmentId:v.defaultAttachmentId,isDefault:g.id===setupRegistry.registry.defaultGymId&&v.id===m.defaultId,
                ...registeredSetupMetadata(v)}))));
        const activeEquipmentLabels=Object.fromEntries((w.activeWorkout?.rows??[]).map(row=>[row.id,
            historyEquipmentLabels(setupRegistry.status==='gym_registry_ready'?setupRegistry.registry:null,row.identity)]));
        const libraryEntry=p=>({id:p.id,revision:p.revision,kind:p.kind??'program',
            name:p.preferences?.name??p.name??p.id,split:p.preferences?.split??null,
            weeks:p.weeks.length,plannedWeeks:p.weeks.filter(w=>w.status==='planned').length,
            issuedWeeks:p.weeks.filter(w=>w.status==='issued').length,completedWeeks:p.weeks.filter(w=>w.status==='completed').length,
            mode:trainingModeView(p),...(p.libraryDisposition?{libraryDisposition:p.libraryDisposition}:{})});
        const library=visiblePlans.map(libraryEntry),archivedLibrary=w.plans.filter(p=>p.libraryDisposition==='archived').map(libraryEntry);
        if(!requested||!w.plans.some(p=>p.id===requested)){
            if(activeId)return refused('ACTIVE_WORKOUT_PLAN_REQUIRED');
            return {...cycle,status:'training_screen_selection_required',workspaceRevision:w.revision,library,...(archivedLibrary.length?{archivedLibrary}:{}),personalExerciseOptions,personalExerciseLibrary,exerciseFavorites,exerciseBans,exerciseSetups,registeredExerciseSetups,activeEquipmentLabels,preferredUnit,preferredUnitEventId,...(freestyleView?{freestyleView,selectionLocked:true,workoutClockAnchor:clone(w.workoutClockAnchor)}:{})};
        }
        const view=projectView(w,{planId:requested,today});
        if(view.status!=='training_view_ready')return view;
        if(view.activeWorkout)clockView={workspaceRevision:w.revision,state:clone(view.activeWorkout),anchor:clone(w.workoutClockAnchor),acknowledgedId:w.restAlertAcknowledgedId};
        return {...cycle,status:'training_screen_ready',workspaceRevision:w.revision,library,...(archivedLibrary.length?{archivedLibrary}:{}),personalExerciseOptions,personalExerciseLibrary,exerciseFavorites,exerciseBans,exerciseSetups,registeredExerciseSetups,activeEquipmentLabels,preferredUnit,preferredUnitEventId,
            selectedPlanId:requested,selectionLocked:!!w.activeWorkout,view,...(freestyleView?{freestyleView}:{}),
            hasArchivedLoadReference:w.legacyLibraryMaterialization?.plans.some(p=>p.planId===requested)===true,
            hasArchivedConstructionReference:!!w.legacyLibraryMaterialization&&(w.legacyLibraryMaterialization.plans.some(p=>p.planId===requested)||!!view.plan?.archivedRestartSource),
            workoutClockAnchor:w.workoutClockAnchor?clone(w.workoutClockAnchor):null};
    }
    // Review does not alter the store, and the returned proposal is not a
    // grant of consent. Exact revision-bound acceptance stays in CAS.
    return Object.freeze({
        readView,
        readTrainingScreen,
        cycleCommand:async(request,today)=>(await import('./sekufit.mjs')).cycleCommand(store,request,today),
        async rehearsalSource(){return store.read();},
        // History, records and strength replay every finished workout, once each
        // time the app is opened. Done here one at a time, with pause() between,
        // so the first of those screens doesn't hold the page still.
        async warmHistory(pause){
            for(const snapshot of [...(await readSaved()).finishedWorkouts??[]].reverse()){warmFinishedWorkout(snapshot);await pause();}
        },
        // A controller over an in-memory copy of the workspace as it is now:
        // a program can be built and changed there to show what it would be,
        // and nothing reaches the saved workspace (lift swaps while creating).
        async builderStage(){
            // A minimal store can publish one reviewed revision only.
            // Multi-write drafts require the store's atomic stage.
            if(!store.builderStage){
                const base=await store.read();
                let staged=base,guard=null;
                const controller=createBrowserTrainingController({
                    read:async()=>structuredClone(staged),
                    async compareAndSwap(expected,next){
                        if(expected.revision!==staged.revision||expected.fingerprint!==await fingerprint(staged)||
                            next.revision!==staged.revision+1)return false;
                        guard??=structuredClone(expected);staged=structuredClone(next);return true;
                    }
                });
                return {controller,commit:async()=>staged.revision===base.revision+1&&store.compareAndSwap(guard,staged)};
            }
            const stage=await store.builderStage();
            return {controller:createBrowserTrainingController(stage.store),commit:stage.commit};
        },
        async scratchController(){
            let w=await store.read();
            return createBrowserTrainingController({read:async()=>structuredClone(w),
                compareAndSwap:async(expected,next)=>{if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;w=structuredClone(next);return true;}});
        },
        // Each program in the library (archived ones left out) with the lift ids
        // of its weeks still to come, the lifter's own lifts included. Read-only;
        // screens flag banned lifts and lifts the gym can't do from it.
        async readLibraryLifts(){
            const w=await store.read();
            return {status:'library_lifts_ready',workspaceRevision:w.revision,programs:(w.plans??[]).filter(p=>!p.archived).map(p=>({planId:p.id,name:p.preferences?.name??'Program',
                lifts:[...new Set((p.weeks??[]).filter(x=>x.status!=='completed').flatMap(x=>(x.sessions??[]).flatMap(d=>[...d.exercises.map(e=>e.exerciseId),
                    ...(p.ownLifts??[]).filter(l=>l.dayId===d.dayId&&x.absoluteWeek>=l.fromWeek).map(l=>l.exerciseId)])))]}))};
        },
        async readFreestyleDashboard(){
            const w=await store.read(),r=readFreestyleRoutines(w);
            if(r.status!=='freestyle_routines_ready')return r;
            const registry=readGymRegistry(w);
            const options=[];
            if(registry.status==='gym_registry_ready')for(const gym of registry.registry.gyms.filter(g=>g.active)){
                for(const m of gym.movements){
                    const ex=freestyleCatalogEntry(w,m.exerciseId)?.entry;
                    if(!ex||typeof ex.flags?.compound!=='boolean'||!independentExerciseFitsGym(ex,gym))continue;
                    for(const v of m.variants.filter(v=>v.active))for(const attachmentId of v.attachments){
                        const identity={exerciseId:ex.id,slotId:'freestyle-option',gymId:gym.id,equipmentInstanceId:v.id,attachmentId};
                        const b=reviewGymBinding(w,identity),stock=b.status==='gym_binding_ready'?freestyleStockInventory(ex.id,b.binding.inventory):null;
                        const deferred=b.status==='gym_binding_deferred'&&freestyleDeferredConvention(ex.id,b.binding.inventory)?b.binding.inventory:null;
                        if(stock?.status!=='inventory_ready'&&!deferred)continue;
                        options.push({exerciseId:ex.id,gymId:gym.id,equipmentInstanceId:v.id,attachmentId,unit:deferred?deferred.unit:stock.unit,
                            loads:deferred?[]:stock.loads.map(n=>n/100),...(deferred?{deferredStock:clone(deferred)}:{}),name:ex.name,gymLabel:gym.label,equipmentLabel:v.label,...registeredSetupMetadata(v)});
                    }
                }
            }
            const sources=[];
            if(!w.activeWorkout)for(const s of [...(w.finishedWorkouts??[])].reverse()){
                if(!s.issuance?.freestyle||reviewFinishedReceiptRepair(w,s.workoutId).status!=='receipt_repair_not_needed')continue;
                const candidate=reviewFreestyleRoutine(s,'Routine');
                if(candidate.status==='freestyle_routine_review')sources.push({workoutId:s.workoutId,revision:s.revision,finishedAt:s.finishedAt,
                    exerciseCount:candidate.choices.length,workingSets:candidate.choices.reduce((n,x)=>n+x.targets.length,0)});
            }
            return {...r,options,sources,activeWorkout:!!w.activeWorkout};
        },
        async reviewFreestyleStart(request){return reviewFreestyleIssuance(await store.read(),clone(request));},
        async reviewSavedFreestyleStart(request){return reviewSavedFreestyleIssuance(await store.read(),clone(request));},
        async startFreestyle(command){return commitScheduledTraining(store,clone(command),'freestyle_start');},
        async reviewFreestyleRoutineChange(request){return reviewFreestyleRoutineChange(await store.read(),clone(request));},
        async saveFreestyleRoutine(command){return commitScheduledTraining(store,clone(command),'freestyle_routine');},
        async readNativeWaveOptions({workspaceRevision,planId}={}){
            const w=await store.read(),plan=w.plans.find(p=>p.id===planId);
            if(w.revision!==workspaceRevision||!plan||w.activeWorkout)return refused('NATIVE_WAVE_VIEW_STALE_OR_ACTIVE');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const r=native531WaveOptions(w,plan,EXERCISES);
            if(r.status!=='native_wave_options_ready')return r;
            const {constraints,...display}=r;
            return {...display,workspaceRevision,planId};
        },
        async reviewNativeWaveAppend({workspaceRevision,planId,choices,blockId,basisRevision,asOf}={}){
            const w=await store.read(),plan=w.plans.find(p=>p.id===planId);
            if(w.revision!==workspaceRevision||!plan||w.activeWorkout)return refused('NATIVE_WAVE_VIEW_STALE_OR_ACTIVE');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const options=native531WaveOptions(w,plan,EXERCISES);
            if(options.status!=='native_wave_options_ready')return options;
            const reviewed=await reviewPlanOperation(w,{operation:'renew_531_wave',sourcePlanId:plan.id,expectedPlanRevision:plan.revision,
                expectedWorkspaceRevision:w.revision,targetPolicyVersion:plan.policyVersion,
                wave:{blockId,revision:basisRevision,asOf,choices:clone(choices),constraints:options.constraints}});
            if(reviewed.status!=='operation_review')return reviewed;
            // Display-only projection from the already canonical reviewed append.
            // A forecast never grants approval or replaces the canonical basis.
            const {transition,plan:proposed}=reviewed.proposal,forecasts=[];
            for(const r of transition.reviews){
                const basis=r.basis,stock=reviewGymBinding(w,basis.identity);
                if(stock.status!=='gym_binding_ready')return refused('NATIVE_WAVE_FORECAST_STOCK_REQUIRED');
                const targets=[];
                for(const week of proposed.weeks.filter(x=>transition.appendedWeekIds.includes(x.id))){
                    const row=week.sessions.flatMap(x=>x.exercises).find(x=>x.slotId===basis.identity.slotId);
                    const f=reviewProtocolLoads({protocol:row?.prescription?.percentageProtocol,basis,identity:basis.identity,
                        inventory:stock.binding.inventory,planId:proposed.id,asOf});
                    if(f.status!=='progression_review')return refused('NATIVE_WAVE_FORECAST_UNRESOLVED',f);
                    targets.push({weekId:week.id,week:week.absoluteWeek,targets:clone(f.targets)});
                }
                forecasts.push({slotId:basis.identity.slotId,identity:clone(basis.identity),unit:basis.unit,
                    previous:r.evidence.previousBasis.load,proposed:basis.load,reason:r.evidence.reason,
                    gymLabel:stock.gymLabel,equipmentLabel:stock.equipmentLabel,
                    requestedIncrement:r.evidence.requestedIncrement,samples:clone(r.evidence.samples),weeks:targets});
            }
            return {...reviewed,nativeWaveForecast:{forecasts,sourceWeeks:options.sourceWeeks,weekDays:clone(options.constraints.weekDays)}};
        },
        async readInitialPercentageOptions({workspaceRevision,planId,today,asOf}={}){
            const w=await store.read(),plan=w.plans.find(p=>p.id===planId);
            if(w.revision!==workspaceRevision||w.activeWorkout||!plan)return refused('PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE');
            const registry=readGymRegistry(w);
            if(registry.status!=='gym_registry_ready')return registry;
            const project=scope=>{
                const {id,blockId,slotId,exerciseId,rows,previousBasis,predecessorBlockId,fromWeek,priorStage,nextStage}=scope;
                const bindings=registry.registry.gyms.filter(g=>g.active).flatMap(g=>{
                    if(previousBasis&&g.id!==previousBasis.identity.gymId)return [];
                    const movement=g.movements.find(m=>m.exerciseId===exerciseId);
                    return (movement?.variants??[]).filter(v=>v.active).flatMap(v=>v.attachments.flatMap(attachmentId=>{
                        const sameEquipment=previousBasis&&v.id===previousBasis.identity.equipmentInstanceId&&attachmentId===previousBasis.identity.attachmentId;
                        if(previousBasis&&((predecessorBlockId||fromWeek)?!sameEquipment:sameEquipment))return [];
                        const request={slotId,exerciseId,gymId:g.id,equipmentInstanceId:v.id,attachmentId},review=reviewGymBinding(w,request);
                        if(review.status==='gym_binding_deferred'&&!previousBasis)
                            return [{id:JSON.stringify([g.id,v.id,attachmentId]),gymId:g.id,equipmentInstanceId:v.id,attachmentId,
                                gymLabel:review.gymLabel,equipmentLabel:review.equipmentLabel,unit:review.binding.inventory.unit,
                                deferredStock:true,requiresStockConfirmation:true,...(review.previousStock?{previousStock:clone(review.previousStock)}:{})}];
                        if(review.status!=='gym_binding_ready'||!['lb','kg'].includes(review.binding.inventory.unit)||
                            previousBasis&&review.binding.inventory.unit!==previousBasis.unit)return [];
                        return [{id:JSON.stringify([g.id,v.id,attachmentId]),gymId:g.id,equipmentInstanceId:v.id,attachmentId,
                            gymLabel:review.gymLabel,equipmentLabel:review.equipmentLabel,unit:review.binding.inventory.unit}];
                    }));
                });
                if((!previousBasis||predecessorBlockId&&isUnconfiguredWorkoutIdentity(previousBasis.identity))&&['rippler','jt','gzclp'].includes(rows[0].protocol.scheme)){
                    const logical=reviewUnconfiguredWorkoutBinding(w,{slotId,exerciseId});
                    if(logical.status==='gym_binding_ready'&&(!previousBasis||['gymId','equipmentInstanceId','attachmentId'].every(k=>logical.binding[k]===previousBasis.identity[k]))){
                        const b=logical.binding;
                        bindings.push({id:JSON.stringify([b.gymId,b.equipmentInstanceId,b.attachmentId]),gymId:b.gymId,
                            equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,gymLabel:logical.gymLabel,
                            equipmentLabel:'Unregistered equipment · confirm loads',unit:previousBasis?.unit??null,deferredStock:true,
                            requiresStockConfirmation:true,logicalPercentageStock:true});
                    }
                }
                return {id,blockId,slotId,exerciseId,scheme:rows[0].protocol.scheme,basisKind:rows[0].protocol.basisKind,
                    firstWeek:rows[0].week.absoluteWeek,lastWeek:rows.at(-1).week.absoluteWeek,bindings,
                    ...(previousBasis?{previousBasis:clone(previousBasis)}:{}),...(predecessorBlockId?{predecessorBlockId}:{}),...(fromWeek?{fromWeek}:{}),...(priorStage?{priorStage,nextStage}:{})};
            };
            const scopes=initialPercentageScopes(plan).map(project);
            // Late entry is not an initial-basis text field. Project only
            // the current exact calendar occurrence and replay-proven
            // registered stock, so UI does not infer eligibility from
            // a missing training-max value or a mutable history flag.
            const lateEntryScopes=[];
            const cal=Number.isSafeInteger(asOf)&&asOf>0&&dayNumber(today)!==null?calendarToday(plan,today):null;
            const week=cal?.issueEligible?plan.weeks.find(x=>x.id===cal.next?.weekId):null;
            const session=week?.sessions.find(s=>s.dayId===cal.next.dayId);
            if(week?.weekInBlock===2&&week.status==='planned'&&session){
                for(const e of session.exercises){
                    const protocol=e.prescription?.percentageProtocol;
                    if(!protocol||!validPercentagePrescription(protocol)||!['rippler','jt'].includes(protocol.scheme)||
                        protocol.week!==2||plan.trainingMaxBases?.some(b=>b.blockId===protocol.blockId&&b.identity.slotId===e.slotId))continue;
                    const block=planWeekHistory(plan).filter(w=>w.blockId===protocol.blockId);
                    if(block.length!==protocol.weeks||block.some((w,i)=>w.weekInBlock!==i+1||w.status!==(i===0?'completed':'planned')))continue;
                    const bindings=registry.registry.gyms.filter(g=>g.active).flatMap(g=>{
                        const movement=g.movements.find(m=>m.exerciseId===e.exerciseId);
                        return (movement?.variants??[]).filter(v=>v.active).flatMap(v=>v.attachments.flatMap(attachmentId=>{
                            const identity={exerciseId:e.exerciseId,slotId:e.slotId,gymId:g.id,equipmentInstanceId:v.id,attachmentId};
                            const bound=reviewGymBinding(w,identity);
                            if(bound.status!=='gym_binding_ready'||bound.binding.manualInventory)return [];
                            const lateEntry=verifiedPercentageLateEntry(w,plan,protocol,identity,bound.binding.inventory,asOf);
                            return lateEntry?[{id:JSON.stringify([g.id,v.id,attachmentId]),gymId:g.id,equipmentInstanceId:v.id,attachmentId,
                                gymLabel:bound.gymLabel,equipmentLabel:bound.equipmentLabel,unit:bound.binding.inventory.unit,lateEntry}]:[];
                        }));
                    });
                    if(bindings.length===1)lateEntryScopes.push({id:JSON.stringify([protocol.blockId,e.slotId,e.exerciseId]),
                        mode:'late_entry',blockId:protocol.blockId,slotId:e.slotId,exerciseId:e.exerciseId,scheme:protocol.scheme,
                        basisKind:protocol.basisKind,firstWeek:week.absoluteWeek,lastWeek:block.at(-1).absoluteWeek,
                        discoveryOnly:true,lateEntry:clone(bindings[0].lateEntry),bindings});
                }
            }
            // Distinct from a week-two omitted-slot recovery: this day has
            // never issued. Do not expose a typed max or label it omitted.
            const inWeekDiscoveryScopes=[];
            if(week?.weekInBlock===1&&week.status==='issued'&&session){
                for(const e of session.exercises){
                    const protocol=e.prescription?.percentageProtocol;
                    if(!protocol||!validPercentagePrescription(protocol)||
                        !verifiedUnissuedFirstWeekSlot(w,plan,week,session.dayId,e.slotId,e.exerciseId,asOf)||
                        requiresSupplementalBasis(plan,protocol.blockId,e.exerciseId)||texasSlots(plan,protocol.blockId,e.exerciseId).length>=3)continue;
                    const all=planWeekHistory(plan),block=all.filter(x=>x.blockId===protocol.blockId);
                    if(block.length!==protocol.weeks||block.some((x,i)=>x.weekInBlock!==i+1||x.status!==(i===0?'issued':'planned'))||
                        all.some(x=>x.absoluteWeek<week.absoluteWeek&&x.sessions.some(d=>d.exercises.some(y=>y.slotId===e.slotId&&y.exerciseId===e.exerciseId&&y.prescription?.percentageProtocol))))continue;
                    const rows=block.flatMap(x=>x.sessions.flatMap(d=>d.exercises.filter(y=>y.slotId===e.slotId&&y.exerciseId===e.exerciseId)
                        .map(exercise=>({week:x,exercise,protocol:exercise.prescription.percentageProtocol}))));
                    if(rows.length!==block.length||rows.some((x,i)=>!validPercentagePrescription(x.protocol)||x.protocol.week!==i+1||
                        x.protocol.scheme!==protocol.scheme||x.protocol.tier!==protocol.tier))continue;
                    const scope=project({id:JSON.stringify([protocol.blockId,e.slotId,e.exerciseId]),blockId:protocol.blockId,
                        slotId:e.slotId,exerciseId:e.exerciseId,rows});
                    scope.bindings=scope.bindings.filter(b=>!b.deferredStock&&!(w.coachingReceipts??[]).some(r=>
                        r.identity?.exerciseId===e.exerciseId&&r.identity.gymId===b.gymId&&
                        r.identity.equipmentInstanceId===b.equipmentInstanceId&&r.identity.attachmentId===b.attachmentId));
                    if(scope.bindings.length)inWeekDiscoveryScopes.push({...scope,mode:'in_week_discovery',discoveryOnly:true});
                }
            }
            const rebindScopes=initialPercentageScopes(plan,'rebind').filter(x=>
                !(w.coachingReceipts??[]).some(r=>r.identity?.slotId===x.slotId&&r.identity?.exerciseId===x.exerciseId)&&
                !(w.finishedWorkouts??[]).some(f=>f.issuance?.exercises?.some(e=>e.identity?.slotId===x.slotId&&e.identity?.exerciseId===x.exerciseId)))
                .map(project);
            const advanceScopes=initialPercentageScopes(plan,'advance').map(project),
                recoverScopes=initialPercentageScopes(plan,'recover').map(project),recalibrationScopes=individualRecalibrationScopes(plan).map(project),
                protocolAdvanceScopes=initialPercentageScopes(plan,'protocol_advance').map(project),
                protocolResetScopes=initialPercentageScopes(plan,'protocol_reset').map(project);
            const projectShared=scope=>{
                const bindings=registry.registry.gyms.filter(g=>g.active).flatMap(g=>{
                    const movement=g.movements.find(m=>m.exerciseId===scope.exerciseId);
                    return (movement?.variants??[]).filter(v=>v.active).flatMap(v=>v.attachments.flatMap(attachmentId=>{
                        const b=sharedStock(w,scope,{gymId:g.id,equipmentInstanceId:v.id,attachmentId});
                        return b?[{id:JSON.stringify([g.id,v.id,attachmentId]),gymId:g.id,equipmentInstanceId:v.id,attachmentId,
                            gymLabel:b.gymLabel,equipmentLabel:b.equipmentLabel,unit:b.inventory.unit}]:[];
                    }));
                });
                return {id:scope.id,blockId:scope.blockId,exerciseId:scope.exerciseId,groupKind:scope.groupKind,
                    scheme:scope.rows[0].protocol.scheme,basisKind:scope.rows[0].protocol.basisKind,
                    firstWeek:Math.min(...scope.rows.map(r=>r.week.absoluteWeek)),lastWeek:Math.max(...scope.rows.map(r=>r.week.absoluteWeek)),
                    members:scope.members.map(m=>({slotId:m.slotId,part:m.part})),bindings,
                    ...(scope.previousBases.length?{previousBasis:clone(scope.previousBases[0]),predecessorBlockId:scope.predecessorBlockId}:{}),
                    ...(scope.fromWeek?{fromWeek:scope.fromWeek}:{})};
            };
            const sharedInitialScopes=sharedPercentageScopes(plan,'shared_initialize').map(projectShared),
                sharedAdvanceScopes=sharedPercentageScopes(plan,'shared_advance').map(projectShared),
                sharedRecoverScopes=sharedPercentageScopes(plan,'shared_recover').map(projectShared),
                sharedRecalibrationScopes=sharedPercentageScopes(plan,'shared_recalibrate').map(projectShared);
            return {status:'initial_percentage_options_ready',workspaceRevision,planId,scopes,lateEntryScopes,inWeekDiscoveryScopes,rebindScopes,advanceScopes,sharedInitialScopes,sharedAdvanceScopes,
                recoverScopes,recalibrationScopes,sharedRecoverScopes,sharedRecalibrationScopes,protocolAdvanceScopes,protocolResetScopes};
        },
        async reviewSameWorkoutPercentage({workspaceRevision,workoutRevision,slotId,basisRevision,trainingMaxPercent}={}){
            return reviewScheduledPercentageDiscovery(await store.read(),{expectedWorkspaceRevision:workspaceRevision,
                expectedRevision:workoutRevision,slotId,basisRevision,trainingMaxPercent});
        },
        async readPercentageDiscovery({workspaceRevision,planId,scopeId,gymId,equipmentInstanceId,attachmentId,discoverySource,trainingMaxPercent,mode='initialize',asOf}={}){
            const w=await store.read(),plan=w.plans.find(p=>p.id===planId);
            if(w.revision!==workspaceRevision||!plan)return refused('PERCENTAGE_DISCOVERY_VIEW_STALE');
            if(mode==='shared_initialize'){
                const scope=sharedPercentageScopes(plan,mode).find(x=>x.id===scopeId);
                if(scope?.groupKind!=='531beg-fsl-v1')return refused('EXACT_SHARED_INITIAL_DISCOVERY_REQUIRED');
                const bound=sharedStock(w,scope,{gymId,equipmentInstanceId,attachmentId});
                if(!bound)return refused('EXACT_SHARED_PERCENTAGE_EQUIPMENT_REQUIRED');
                return reviewSharedInitialPercentageDiscovery({workspace:w,plan,request:{blockId:scope.blockId,groupKind:scope.groupKind,
                    groupIdentities:bound.groupIdentities,unit:bound.inventory.unit,revision:'discovery-preview',asOf,discoverySource,trainingMaxPercent}});
            }
            if(!['initialize','replace_stale'].includes(mode))return refused('INVALID_PERCENTAGE_DISCOVERY_MODE');
            const scope=initialPercentageScopes(plan,mode).find(x=>x.id===scopeId);
            if(!scope)return refused('INDIVIDUAL_INITIAL_PERCENTAGE_SCOPE_REQUIRED');
            const identity={exerciseId:scope.exerciseId,slotId:scope.slotId,gymId,equipmentInstanceId,attachmentId};
            const binding=reviewGymBinding(w,identity);
            if(binding.status!=='gym_binding_ready')return refused('EXACT_REGISTERED_DISCOVERY_STOCK_REQUIRED',binding);
            if(mode==='replace_stale')return reviewStaleInitialTrainingMax({workspace:w,plan,request:{blockId:scope.blockId,identity,
                unit:binding.binding.inventory.unit,revision:'discovery-preview',expectedBasisRevision:scope.previousBasis?.revision,asOf,discoverySource,trainingMaxPercent}});
            return reviewInitialPercentageDiscovery({workspace:w,plan,request:{blockId:scope.blockId,identity,
                unit:binding.binding.inventory.unit,revision:'discovery-preview',asOf,discoverySource,...(trainingMaxPercent!==undefined?{trainingMaxPercent}:{})}});
        },
        async reviewInitialPercentageBasis({workspaceRevision,planId,scopeId,gymId,equipmentInstanceId,attachmentId,load,asOf,basisRevision,manualInventory,discoverySource,trainingMaxPercent,reconstructEarnedStage=false,mode='initialize'}={}){
            const w=await store.read(),plan=w.plans.find(p=>p.id===planId);
            if(w.revision!==workspaceRevision||w.activeWorkout||!plan)return refused('PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE');
            if(mode==='late_entry')return refused('EXACT_IN_WORKOUT_LATE_ENTRY_REQUIRED');
            if(mode==='in_week_discovery')return refused('EXACT_IN_WORKOUT_FIRST_WEEK_DISCOVERY_REQUIRED');
            if(typeof reconstructEarnedStage!=='boolean'||reconstructEarnedStage&&!['protocol_advance','protocol_reset'].includes(mode))return refused('GZCLP_EARNED_STAGE_SCOPE_REQUIRED');
            if(trainingMaxPercent!==undefined&&(![85,90].includes(trainingMaxPercent)||!(['initialize','replace_stale','shared_initialize'].includes(mode)&&discoverySource!==undefined||['advance','shared_advance'].includes(mode)&&discoverySource===undefined)))return refused('TRAINING_MAX_PERCENT_INITIAL_DISCOVERY_ONLY');
            if(discoverySource!==undefined&&(!['initialize','replace_stale','shared_initialize'].includes(mode)||manualInventory!==undefined))return refused('INITIAL_INDIVIDUAL_DISCOVERY_ONLY');
            if(manualInventory!==undefined&&mode!=='initialize'&&!(['protocol_advance','protocol_reset'].includes(mode)&&gymId?.startsWith('unconfigured-training-v1')))return refused('INITIAL_INDIVIDUAL_DEFERRED_STOCK_ONLY');
            if(['shared_initialize','shared_advance','shared_recover','shared_recalibrate','shared_return_recalibrate'].includes(mode)){
                const scope=sharedPercentageScopes(plan,mode).find(x=>x.id===scopeId);
                if(!scope)return refused('EXACT_SHARED_PERCENTAGE_SCOPE_REQUIRED');
                const bound=sharedStock(w,scope,{gymId,equipmentInstanceId,attachmentId});
                if(!bound)return refused('EXACT_SHARED_PERCENTAGE_EQUIPMENT_REQUIRED');
                const advance=mode==='shared_advance',recover=mode==='shared_recover',recalibrate=['shared_recalibrate','shared_return_recalibrate'].includes(mode);
                const common={groupKind:scope.groupKind,groupIdentities:bound.groupIdentities,blockId:scope.blockId,
                    unit:bound.inventory.unit,asOf,revision:basisRevision};
                const request={operation:recalibrate?'recalibrate_percentage':'configure_training_max',sourcePlanId:plan.id,
                    targetPolicyVersion:plan.policyVersion,expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
                    ...(recalibrate?{recalibration:{...common,load,inventory:bound.inventory,fromWeek:scope.fromWeek,
                        ...(mode==='shared_return_recalibrate'?{cause:'interruption'}:{})}}:
                        {trainingMax:{...common,action:advance?'advance':recover?'recover':'initialize',
                            ...(advance?{predecessorBlockId:scope.predecessorBlockId,increment:load,inventory:bound.inventory,...(trainingMaxPercent!==undefined?{trainingMaxPercent}:{})}:
                                recover?{predecessorBlockId:scope.predecessorBlockId,load,inventory:bound.inventory}:{load,...(discoverySource!==undefined?{discoverySource:clone(discoverySource)}:{}),...(trainingMaxPercent!==undefined?{trainingMaxPercent}:{})})}})};
                const review=await reviewPlanOperation(w,request);
                if(review.status!=='operation_review')return review;
                const canonical=recalibrate?review.proposal.transition.recalibration:review.proposal.transition.trainingMax,
                    bases=recalibrate?canonical.records?.map(r=>r.basis):canonical.bases,forecasts=[];
                if(!Array.isArray(bases)||bases.length!==scope.members.length)return refused('EXACT_SHARED_PERCENTAGE_BASIS_REQUIRED');
                for(const [i,member] of scope.members.entries()){
                    const basis=bases[i],identity=bound.groupIdentities[i];
                    for(const row of member.rows){
                        const f=reviewProtocolLoads({protocol:row.protocol,basis,identity,planId:plan.id,inventory:bound.inventory,asOf});
                        if(f.status!=='progression_review')return refused('SHARED_PERCENTAGE_STOCK_FORECAST_UNRESOLVED',f);
                        forecasts.push({weekId:row.week.id,absoluteWeek:row.week.absoluteWeek,slotId:member.slotId,part:member.part,targets:f.targets});
                    }
                }
                return {...review,initialPercentageForecast:{basis:clone(bases[0]),bases:clone(bases),groupKind:scope.groupKind,
                    mode,gymLabel:bound.gymLabel,equipmentLabel:bound.equipmentLabel,inventory:clone(bound.inventory),forecasts,
                    evidence:clone(canonical.evidence),...(scope.previousBases.length?{previousBasis:clone(scope.previousBases[0]),previousBases:clone(scope.previousBases)}:{}),
                    ...(recalibrate?{records:clone(canonical.records),effectiveWeek:scope.fromWeek}:{})}};
            }
            const recalibrate=['recalibrate','return_recalibrate'].includes(mode),recover=mode==='recover',
                protocolAdvance=mode==='protocol_advance'||mode==='protocol_reset';
            if(!['initialize','rebind','replace_stale','advance','recover','recalibrate','return_recalibrate','protocol_advance','protocol_reset'].includes(mode))return refused('INVALID_INITIAL_PERCENTAGE_MODE');
            const scope=(recalibrate?individualRecalibrationScopes(plan):initialPercentageScopes(plan,mode)).find(x=>x.id===scopeId);
            if(!scope)return refused('INDIVIDUAL_INITIAL_PERCENTAGE_SCOPE_REQUIRED');
            if(![gymId,equipmentInstanceId,attachmentId].every(x=>typeof x==='string'&&x.length))return refused('EXACT_PERCENTAGE_STOCK_REQUIRED');
            const {blockId,slotId,exerciseId,rows}=scope;
            const binding=reviewGymBinding(w,{slotId,exerciseId,gymId,equipmentInstanceId,attachmentId,...(manualInventory!==undefined?{manualInventory:clone(manualInventory)}:{})});
            if(binding.status!=='gym_binding_ready'||!['lb','kg'].includes(binding.binding.inventory.unit))return refused('EXACT_PERCENTAGE_STOCK_REQUIRED',binding);
            if(binding.logicalPercentageStock&&(!['initialize','protocol_advance','protocol_reset'].includes(mode)||!['rippler','jt','gzclp'].includes(rows[0].protocol.scheme)))return refused('LOGICAL_PERCENTAGE_INITIAL_SCOPE_ONLY');
            const identity={exerciseId,slotId,gymId,equipmentInstanceId,attachmentId},inventory=binding.binding.inventory;
            const rebind=mode==='rebind',advance=mode==='advance'||protocolAdvance,previousBasis=scope.previousBasis;
            if((advance||recover||recalibrate)&&(!['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>identity[k]===previousBasis.identity[k])||
                previousBasis.unit!==inventory.unit))return refused('EXACT_PREDECESSOR_PERCENTAGE_EQUIPMENT_REQUIRED');
            const common={blockId,identity,unit:inventory.unit,asOf,revision:basisRevision};
            if(mode==='replace_stale'){
                const request={operation:'configure_training_max',sourcePlanId:plan.id,targetPolicyVersion:plan.policyVersion,
                    expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,trainingMax:{...common,action:'replace_stale',
                        expectedBasisRevision:scope.previousBasis?.revision,load,discoverySource:clone(discoverySource),trainingMaxPercent}};
                const review=await reviewPlanOperation(w,request);
                if(review.status!=='operation_review')return review;
                const replacement=review.proposal.transition.staleMaxReplacement;
                return {...review,initialPercentageForecast:{mode,basis:clone(replacement.basis),previousBasis:clone(replacement.reviewed.previousBasis),
                    inventory:clone(inventory),forecasts:clone(replacement.reviewed.forecasts),evidence:clone(replacement.reviewed.evidence),
                    gymLabel:binding.gymLabel,equipmentLabel:binding.equipmentLabel,scheme:rows[0].protocol.scheme}};
            }
            const request={operation:recalibrate?'recalibrate_percentage':rebind?'rebind_percentage_equipment':'configure_training_max',sourcePlanId:plan.id,targetPolicyVersion:plan.policyVersion,
                expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
                ...(recalibrate?{recalibration:{...common,load,inventory,fromWeek:scope.fromWeek,...(mode==='return_recalibrate'?{cause:'interruption'}:{})}}:
                    rebind?{equipmentRebind:{...common,load,expectedBasisRevision:previousBasis.revision}}:
                    {trainingMax:{...common,action:advance?'advance':recover?'recover':'initialize',
                        ...(reconstructEarnedStage?{reconstructEarnedStage:true}:{}),
                        ...(advance?{predecessorBlockId:scope.predecessorBlockId,...(mode==='protocol_reset'?{resetLoad:load}:{increment:load}),...(protocolAdvance?{inventory}:{}),...(trainingMaxPercent!==undefined?{trainingMaxPercent}:{})}:recover?{predecessorBlockId:scope.predecessorBlockId,load,inventory}:{load,...(discoverySource!==undefined?{discoverySource:clone(discoverySource)}:{}),...(trainingMaxPercent!==undefined?{trainingMaxPercent}:{}),...(binding.logicalPercentageStock?{inventory}:{})})}})};
            const review=await reviewPlanOperation(w,request);
            if(review.status!=='operation_review')return review;
            const transition=review.proposal.transition,
                basis=recalibrate?transition.recalibration.record.basis:rebind?transition.equipmentRebind.basis:transition.trainingMax.basis,forecasts=[];
            const forecastRows=transition.earnedStageReconstruction?rows.map(row=>{
                const week=review.proposal.plan.weeks.find(w=>w.id===row.week.id);
                const exercise=week.sessions.flatMap(s=>s.exercises).find(e=>e.slotId===slotId);
                return {...row,protocol:exercise.prescription.percentageProtocol};
            }):rows;
            for(const row of forecastRows){
                const forecast=reviewProtocolLoads({protocol:row.protocol,basis,identity,planId:plan.id,inventory,asOf});
                if(forecast.status!=='progression_review')return refused('INITIAL_PERCENTAGE_STOCK_FORECAST_UNRESOLVED',forecast);
                forecasts.push({weekId:row.week.id,absoluteWeek:row.week.absoluteWeek,targets:forecast.targets});
            }
            return {...review,initialPercentageForecast:{basis:clone(basis),gymLabel:binding.gymLabel,equipmentLabel:binding.equipmentLabel,
                inventory:clone(inventory),forecasts,mode,scheme:rows[0].protocol.scheme,...(binding.binding.manualInventory?{deferredStock:true,requiresWorkoutStockConfirmation:true}:{}),...(binding.logicalPercentageStock?{logicalPercentageStock:true}:{}),...(previousBasis?{previousBasis:clone(previousBasis)}:{}),
                ...(advance||recover?{evidence:clone(transition.trainingMax.evidence)}:recalibrate?{evidence:clone(transition.recalibration.evidence),
                    effectiveWeek:scope.fromWeek,record:clone(transition.recalibration.record)}:{})}};
        },
        async readPeakForecast({workspaceRevision,planId,today,forecast}={}){
            const w=await store.read(),plan=w.plans.find(p=>p.id===planId);
            if(w.revision!==workspaceRevision||w.activeWorkout||!plan?.peakEvent)return refused('PEAK_EVENT_VIEW_STALE_OR_ACTIVE');
            return reviewPeakEvent({plan,today,forecast:clone(forecast)});
        },
        async readPeakStrengthTest({workspaceRevision,planId,today,asOf,exerciseId}={}){
            const w=await store.read(),plan=w.plans.find(p=>p.id===planId);
            if(w.revision!==workspaceRevision||w.activeWorkout||!plan?.peakEvent)return refused('PEAK_EVENT_VIEW_STALE_OR_ACTIVE');
            const schedule=reviewPeakEvent({plan,today});
            if(schedule.status!=='peak_event_review'||schedule.state!=='planned_peak_completed'||schedule.event.kind!=='strength_test'||today!==schedule.event.date)
                return refused('COMPLETED_ALIGNED_TEST_EVENT_REQUIRED');
            const lift=schedule.lifts.find(l=>l.exerciseId===exerciseId);
            if(!lift?.productive||!lift.taper)return refused('EXACT_TEST_LIFT_REQUIRED');
            const finished=w.finishedWorkouts??[];
            let identity=null;
            for(const exposure of [lift.productive,lift.taper]){
                const entry=plan.calendar.entries.find(e=>e.id===exposure.sessionId),matches=finished.filter(x=>x.workoutId===entry?.workoutId);
                if(matches.length!==1)return refused('EXACT_PEAK_WORKOUT_REPLAY_REQUIRED');
                const snapshot=matches[0],replay=restoreWorkout(snapshot);
                if(replay.status!=='session_ready'||JSON.stringify(replay.state)!==JSON.stringify(snapshot))return refused('EXACT_PEAK_WORKOUT_REPLAY_REQUIRED');
                const receipts=workoutReceipts(replay.state),stored=(w.coachingReceipts??[]).filter(r=>r.workoutId===snapshot.workoutId);
                if(receipts.status!=='receipts_ready'||stored.length!==receipts.receipts.length||receipts.receipts.some(r=>!stored.some(x=>JSON.stringify(x)===JSON.stringify(r))))
                    return refused('EXACT_PEAK_RECEIPTS_REQUIRED');
                const top=replay.state.rows.find(r=>r.kind==='working'&&r.identity.slotId===exposure.slotId&&r.position===1&&r.status==='performed');
                if(!top)return refused('SUCCESSFUL_COMPARABLE_PEAK_WORK_REQUIRED');
                const exact=Object.fromEntries(['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].map(k=>[k,top.identity[k]]));
                if(identity&&JSON.stringify(identity)!==JSON.stringify(exact))return refused('EXACT_TEST_EQUIPMENT_REQUIRED');
                identity=exact;
            }
            const binding=reviewGymBinding(w,identity);
            if(binding.status!=='gym_binding_ready'||Object.keys(identity).some(k=>k!=='exerciseId'&&binding.binding[k]!==identity[k]))
                return refused('TEST_LOAD_STOCK_REVIEW_REQUIRED');
            return reviewEventStrengthTest({plan,today,asOf,finishedWorkouts:finished,identity,inventory:binding.binding.inventory});
        },
        // Selecting a plan changes only durable presentation preference.
        // Issued workouts own their plan; stale selection cannot overwrite it.
        async selectTrainingPlan({planId,expectedWorkspaceRevision}={}){
            try{
                const current=await store.read();
                if(current.activeWorkout)return refused('ACTIVE_WORKOUT_OWNS_SELECTION');
                if(current.revision!==expectedWorkspaceRevision)return refused('TRAINING_SELECTION_STALE');
                if(!current.plans.some(p=>p.id===planId&&!p.libraryDisposition))return refused('SELECTED_PLAN_REQUIRED');
                // Re-selecting the only plan (or the durable migrated default)
                // need not dirty the workspace or expire an otherwise valid review.
                const implicit=current.selectedTrainingPlanId===undefined&&
                    (current.legacyLibraryMaterialization?.selectedPlanId===planId||
                        current.plans.length===1&&current.plans[0].id===planId);
                if(current.selectedTrainingPlanId===planId||implicit)
                    return {status:'training_selection_ready',workspaceRevision:current.revision};
                const next={...clone(current),revision:current.revision+1,selectedTrainingPlanId:planId};
                delete next.operationUndo;
                const swapped=await store.compareAndSwap({revision:current.revision,fingerprint:await fingerprint(current)},next);
                return swapped===true?{status:'training_selection_ready',workspaceRevision:next.revision}:
                    refused('CONCURRENT_WORKSPACE_CHANGE');
            }catch(error){return refused(error?.code??'TRAINING_SELECTION_PERSISTENCE_UNKNOWN');}
        },
        // Display-only timer projection from the already replay-verified
        // screen snapshot. Every mutating event still reads durable data
        // and verifies the clock/revision again before compare-and-swap.
        async projectScreenClock({workspaceRevision,workoutRevision,sample}={}){
            // A separate screen read may be rebuilding the cached view.
            // Fall back to the durable exact revision rather than interpreting
            // a temporarily absent cache as an unavailable clock.
            if(typeof store.assertCurrent==='function')store.assertCurrent();
            if(typeof store.assertCurrent!=='function'||!clockView||clockView.workspaceRevision!==workspaceRevision||clockView.state.revision!==workoutRevision){
                const w=await store.read();
                if(w.revision!==workspaceRevision||w.activeWorkout?.revision!==workoutRevision)return refused('WORKOUT_CLOCK_VIEW_STALE');
                return {...reviewScheduledWorkoutClock(w,clone(sample)),restAlert:reviewScheduledRestAlert(w,clone(sample)).dueAlert??null,
                    workspaceRevision,workoutRevision};
            }
            const projection=projectWorkoutClock(clockView.state,clockView.anchor,clone(sample));
            const alert=reconcileRestAlert(reviewRestAlert(clockView.state,clockView.anchor,clone(sample)),null,clockView.acknowledgedId);
            return {...projection,restAlert:alert.dueAlert??null,workspaceRevision,workoutRevision};
        },
        async compareBlocks(request){request=clone(request);return reviewPlanComparison({...request,workspace:await store.read()});},
        // One revision-bound history page from the durable owner. Legacy
        // records remain separately labelled archival evidence, not replayed
        // actuals or invented progression receipts.
        // Logger needs only four exact visits and a verified historical best
        // for each active homogeneous scope. Avoid the full History page,
        // archived-library read and a second performance dashboard replay.
        async readLoggerHistory({workspaceRevision,workoutId,workoutRevision}={}){
            const w=await store.read(),active=w.activeWorkout;
            if(w.revision!==workspaceRevision||active?.workoutId!==workoutId||active?.revision!==workoutRevision)
                return refused('LOGGER_HISTORY_VIEW_STALE');
            // Same-revision repeats (e.g. reopen the history detail) reuse only a
            // byte-equivalent workspace fingerprint. A revision alone is not
            // evidence: imported/corrupted history at the same revision misses.
            const snapshotKey=await fingerprint(w);
            if(loggerHistoryCache?.snapshotKey===snapshotKey)return {...clone(loggerHistoryCache.result),performanceReplays:0,replayedVisits:0,reusedVisits:0,retainedReplayStates:0,examined:0,cacheHit:true};
            const restored=restoreWorkout(active);
            if(restored.status!=='session_ready'||JSON.stringify(restored.state)!==JSON.stringify(active))
                return refused('ACTIVE_WORKOUT_REPLAY_REQUIRED');
            const exact=r=>{
                const id=r?.identity,unit=r?.status==='performed'?r.actual?.unit:(r?.target??r?.issuedTarget)?.unit;
                const fields=[id?.exerciseId,id?.gymId,id?.equipmentInstanceId,id?.attachmentId,unit];
                return fields.every(x=>typeof x==='string'&&x.length)&&['lb','kg'].includes(unit)?JSON.stringify(fields):null;
            };
            const bySlot=new Map();
            for(const row of active.rows.filter(r=>r.kind==='working'&&r.status!=='skipped')){
                const values=bySlot.get(row.identity.slotId)??[];values.push(exact(row));bySlot.set(row.identity.slotId,values);
            }
            const scopes=[...new Set([...bySlot.values()].filter(x=>x[0]&&x.every(v=>v===x[0])).map(x=>x[0]))].sort();
            const byScope=Object.fromEntries(scopes.map(scope=>[scope,{best:null,sessions:[]}]));
            const snapshots=w.finishedWorkouts??[];
            if(!Array.isArray(snapshots)||snapshots.some(x=>!x||typeof x.workoutId!=='string'||!Number.isFinite(x.finishedAt)||!Array.isArray(x.rows))||
                new Set(snapshots.map(x=>x.workoutId)).size!==snapshots.length)return refused('INVALID_LOGGER_HISTORY');
            if(!scopes.length)return {status:'logger_history_ready',workspaceRevision,workoutId,workoutRevision,byScope,
                examined:0,replayedVisits:0,performanceReplays:0,mayAutoApply:false};
            // Select only the raw candidates for the four most recent visits
            // per scope. They are not trusted until the full replay succeeds.
            // This bounds retained replay state even for years of one lift.
            const ordered=[...snapshots].sort((a,b)=>b.finishedAt-a.finishedAt||a.workoutId.localeCompare(b.workoutId));
            const counts=new Map(scopes.map(scope=>[scope,0])),candidateIds=new Set();
            for(const snapshot of ordered){
                if(!counts.size)break;
                const matches=new Set(snapshot.rows.filter(r=>r.kind==='working'&&r.status==='performed').map(exact));
                for(const scope of matches)if(counts.has(scope)){
                    candidateIds.add(snapshot.workoutId);
                    const n=counts.get(scope)+1;if(n===4)counts.delete(scope);else counts.set(scope,n);
                }
            }
            const replayed=new Map();
            let exactHistory=true;
            const perf=reviewScheduledPerformance(w,undefined,(snapshot,state)=>{
                // Replay can reconstruct a valid event stream despite a
                // tampered materialized row. It is not exact saved history.
                if(JSON.stringify(snapshot)!==JSON.stringify(state))exactHistory=false;
                if(candidateIds.has(snapshot.workoutId))replayed.set(snapshot.workoutId,state);
            });
            const verifiedHistory=exactHistory&&perf.status==='performance_review';
            const complete=verifiedHistory&&perf.historyCoverage?.scope==='available_replay_history';
            if(complete)for(const scope of scopes){
                const value=perf.records[scope]?.estimated1RM?.value;
                if(Number.isFinite(value)&&value>0)byScope[scope].best=value/100;
            }
            const wanted=new Set(scopes);let examined=0,replayedVisits=0,reusedVisits=0;
            for(const snapshot of ordered){
                if(!wanted.size)break;
                examined++;
                if(!snapshot.rows.some(r=>r.kind==='working'&&r.status==='performed'&&wanted.has(exact(r))))continue;
                const verified=verifiedHistory?replayed.get(snapshot.workoutId):null;
                const replay=verified?{status:'session_ready',state:verified}:restoreWorkout(snapshot);
                if(replay.status!=='session_ready'||replay.state.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snapshot)||
                    !verifyFreestyleProgressionProvenance(w,replay.state)||!verifyManualAmplifierDecisionProvenance(w,replay.state)||
                    !verifyIssuedAmplifierDecisionProvenance(w,replay.state))
                    return refused('LOGGER_HISTORY_REPLAY_REQUIRED',snapshot.workoutId);
                if(verified)reusedVisits++;else replayedVisits++;
                for(const scope of [...wanted]){
                    const rows=replay.state.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&exact(r)===scope);
                    if(rows.length)byScope[scope].sessions.push({at:replay.state.finishedAt,workoutId:replay.state.workoutId,rows:clone(rows)});
                    if(byScope[scope].sessions.length===4)wanted.delete(scope);
                }
            }
            const result={status:'logger_history_ready',workspaceRevision,workoutId,workoutRevision,byScope,
                examined,replayedVisits,reusedVisits,retainedReplayStates:replayed.size,performanceReplays:1,historyCoverage:exactHistory?(perf.historyCoverage??null):null,historyIntegrity:verifiedHistory?'exact':'unresolved',mayAutoApply:false};
            loggerHistoryCache={snapshotKey,result:clone(result)};
            return result;
        },
        async readPerformanceDashboard({scope=null,volumeAsOf=null,catalog=null,overviewAsOf=null,timeZone='UTC'}={}){
            const w=await store.read();
            const performance=reviewScheduledPerformance(w,{includeStrengthEvidence:true,includeRecency:true,requireExactHistory:true});
            if(performance.status!=='performance_review')return performance;
            const profileIndex=trainingProfileIndex(w.profileEvents);
            if(profileIndex.status!=='training_profile_index_ready')return profileIndex;
            const customNames=new Map(profileIndex.customExercises.map(d=>[d.exerciseId,d]));
            const gymRead=readGymRegistry(w),registry=gymRead.status==='gym_registry_ready'?gymRead.registry:null;
            const scopes=Object.keys(performance.records).sort().map(id=>{
                const [exerciseId,gymId,equipmentInstanceId,attachmentId,unit]=JSON.parse(id);
                const custom=customNames.get(exerciseId);
                return {id,exerciseId,gymId,equipmentInstanceId,attachmentId,unit,
                    equipmentLabels:historyEquipmentLabels(registry,{exerciseId,gymId,equipmentInstanceId,attachmentId}),
                    lastVerifiedAt:performance.latestVerifiedByScope[id],
                    ...(custom?{exerciseName:custom.name,customArchived:custom.archived}: {})};
            });
            if(scope!==null&&!scopes.some(s=>s.id===scope))return refused('PERFORMANCE_SCOPE_UNAVAILABLE');
            const selected=scope===null?null:scopes.find(s=>s.id===scope);
            const exerciseGoal=selected?profileIndex.exerciseGoals.find(g=>g.scope===scope)??null:null;
            const archiveGoals=await readArchivedExerciseGoals(w);
            const legacyGoals=archiveGoals.status==='archived_exercise_goals_ready'?archiveGoals.goals:[];
            const legacyGoalCopy=selected?archivedGoalCopyValue(legacyGoals.find(g=>g.exerciseId===selected.exerciseId),scope,exerciseGoal):null;
            const plateaus=[];
            if(selected)for(const [id,result] of Object.entries(performance.plateaus)){
                const [planId,slot,phase]=JSON.parse(id);
                const [recordScope,dayId,slotId]=JSON.parse(slot);
                if(recordScope===scope)plateaus.push({id,planId,dayId,slotId,phase,...clone(result)});
            }
            const series=selected?performance.strengthEvidence.filter(e=>e.scope===scope):[];
            const events=selected?performance.events.filter(e=>e.scope===scope):[];
            return {status:'performance_dashboard_ready',workspaceRevision:w.revision,...(await orderedHistoryIdentity(w)),
                scopes,selected,exerciseGoal,legacyGoals,legacyGoalCopy,legacyGoalIssue:archiveGoals.reason??null,records:selected?clone(performance.records[scope]):{},
                strengthEvidence:series.slice(-30),strengthEvidenceTotal:series.length,
                events:events.slice(-30).reverse(),eventTotal:events.length,plateaus,
                historyCoverage:clone(performance.historyCoverage),
                ...(overviewAsOf!==null?{overview:progressOverview(w,performance,overviewAsOf,timeZone)}:{}),
                ...(volumeAsOf!==null?{loggedVolume:loggedProgressVolume(w,catalog,volumeAsOf,performance.historyCoverage)}:{})};
        },
        // Read-only preview. Same replay-based policy as workout issuance;
        // never an approval token and never an automatic load adjustment.
        async readTodayOutlook(request={}){
            request=clone(request);
            const w=await store.read(),source=await fingerprint(w);
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const result=reviewTodayOutlook(w,request,EXERCISES);
            if(await fingerprint(await store.read())!==source)return refused('TODAY_OUTLOOK_SOURCE_CHANGED');
            return result;
        },
        async readTodayReadiness({workspaceRevision,planId,planRevision,sessionId,today,asOf,catalog}={}){
            const w=await store.read(),plan=w.plans.find(p=>p.id===planId&&!p.libraryDisposition);
            if(w.revision!==workspaceRevision||w.activeWorkout||!plan||plan.revision!==planRevision)
                return refused('TODAY_READINESS_VIEW_STALE_OR_ACTIVE');
            const calendar=calendarToday(plan,today);
            if(calendar.status!=='calendar_ready'||calendar.next?.id!==sessionId||calendar.next?.status!=='planned')
                return refused('TODAY_READINESS_SESSION_STALE');
            const checkIn=readinessCheckIn(w.profileEvents,today),mode=readinessModeFor(plan.preferences.readinessMode??'off',checkIn);
            if(!['advisory','review'].includes(mode))return {status:'today_readiness_disabled',workspaceRevision,planId,planRevision,sessionId,today};
            const session=plan.weeks.find(x=>x.id===calendar.next.weekId)?.sessions.find(x=>x.dayId===calendar.next.dayId);
            const exactCatalog=session?.exercises.some(e=>e.exerciseId.startsWith('custom:'))?planCustomCatalog(plan,catalog):catalog;
            if(!session||!exactCatalog)return refused('TODAY_READINESS_CATALOG_REQUIRED');
            const review=reviewSessionReadiness({session,catalog:exactCatalog,budgets:plan.preferences.readinessBudgets,
                muscleBudgets:plan.preferences.readinessMuscleBudgets,finishedWorkouts:w.finishedWorkouts??[],coachingReceipts:w.coachingReceipts??[],
                checkIn,asOf,workspaceRevision,planId,planRevision,sessionId});
            if(review.status!=='readiness_ready')return {status:'today_readiness_unavailable',reason:review.reason,workspaceRevision,planId,planRevision,sessionId,today};
            return {status:'today_readiness_ready',workspaceRevision,planId,planRevision,sessionId,today,mode,review,mayAutoApply:false};
        },
        async readStrengthDashboard({asOf,timeZone,catalog,displayUnit,liftSelections={},standardSelections={},equivalentScopes=[]}={}){
            const w=await store.read(),finished=w.finishedWorkouts??[];
            const performance=reviewScheduledPerformance(w,{includeStrengthEvidence:true,requireExactHistory:true});
            if(performance.status!=='performance_review')return performance;
            const profile=readTrainingProfile(w,asOf);
            if(profile.status!=='training_profile_ready')return profile;
            if(displayUnit===undefined)displayUnit=profile.preferredUnit;
            if(finished.some(s=>s.finishedAt>asOf))return refused('STRENGTH_PROFILE_TIME_PRECEDES_HISTORY');
            const bodyWeight=profile.bodyWeight??undefined;
            const lifts=projectStrengthProfile(performance,{selections:liftSelections,displayUnit,bodyWeight});
            const lifted=reviewStrengthClub(finished,{unit:displayUnit,mode:'lifted'});
            const estimated=reviewStrengthClub(finished,{unit:displayUnit,mode:'estimated'});
            if(lifts.status!=='strength_profile_ready')return lifts;
            if(lifted.status!=='strength_club_review')return lifted;
            if(estimated.status!=='strength_club_review')return estimated;
            const ids=new Set(finished.map(s=>s.workoutId));
            const unmatched=new Set((w.coachingReceipts??[]).filter(r=>!ids.has(r.workoutId)).map(r=>r.workoutId));
            const reference=referenceOnlyHistoryCoverage(w);
            if(reference.rawRecords===null)return refused('RAW_HISTORY_COVERAGE_UNRESOLVED');
            const achievements=reviewAchievements(finished,{timeZone,catalog,bodyWeight,
                unmatchedHistoryCount:unmatched.size+reference.rawRecords,archivedHistoryCount:reference.archivedRecords});
            if(achievements.status!=='achievements_ready')return achievements;
            const options=savedStrengthOptions(w,{asOf,selections:standardSelections,equivalentScopes,displayUnit});
            const standards=options.status==='saved_strength_options_ready'?
                projectStrengthStandards(performance,options.options):options;
            const trend=standards.status==='strength_standards_ready'?
                projectStrengthStandardsTrend(performance,options.options):null;
            // Share-card favorites keep exact equipment histories separate.
            // Only a movement with one verified scope can show one unambiguous
            // estimate; multiple scopes are counted, never pooled.
            const favoriteRecordScopes=new Map();
            for(const [scope,records] of Object.entries(performance.records)){
                const [exerciseId,,,,unit]=JSON.parse(scope);
                const group=favoriteRecordScopes.get(exerciseId)??[];
                group.push({unit,estimated1RM:records.estimated1RM?.value??null});
                favoriteRecordScopes.set(exerciseId,group);
            }
            const favoriteRecords=Object.fromEntries([...favoriteRecordScopes].map(([id,group])=>[id,{
                scopeCount:group.length,...(group.length===1?group[0]:{})}]));
            return {status:'strength_dashboard_ready',workspaceRevision:w.revision,displayUnit,
                lifts,lifted,estimated,achievements,standards,trend,favoriteRecords,
                profile:{bodyWeight:profile.bodyWeight,reference:profile.settings.reference,age:profile.age},
                historyCoverage:clone(performance.historyCoverage)};
        },
        // Bounded, replay-verified discovery, separate from reference-only
        // archive rows. The exact History lookup replays the selected workout.
        async readWorkoutSearch({timeZone='UTC'}={}){
            let formatter;
            try{formatter=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});}
            catch{return refused('INVALID_HISTORY_TIME_ZONE');}
            const w=await store.read(),snapshots=w.finishedWorkouts??[];
            if(new Set(snapshots.map(s=>s.workoutId)).size!==snapshots.length)return refused('DUPLICATE_FINISHED_WORKOUT');
            const ordered=[...snapshots].sort((a,b)=>b.finishedAt-a.finishedAt||a.workoutId.localeCompare(b.workoutId));
            const workouts=[];
            for(const snapshot of ordered.slice(0,100)){
                const replay=restoreWorkout(snapshot);
                if(replay.status!=='session_ready'||replay.state.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snapshot))
                    return refused('FINISHED_WORKOUT_REPLAY_REQUIRED');
                const s=replay.state,plan=w.plans.find(p=>p.id===s.issuance.planId);
                const customNames=new Map([...(s.issuance.exercises??[]),...(s.liveAddedExercises??[])].filter(e=>e.customCatalog).map(e=>[e.identity.slotId,e.customCatalog.entry.name]));
                const performed=[...new Map(s.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual).map(r=>[r.identity.exerciseId,{id:r.identity.exerciseId,recordedName:customNames.get(r.identity.slotId)??null}])).values()];
                const date=Object.fromEntries(formatter.formatToParts(s.finishedAt).map(p=>[p.type,p.value]));
                workouts.push({workoutId:s.workoutId,dayId:s.issuance.freestyle?'Freestyle':s.issuance.dayId,planId:s.issuance.planId,planName:s.issuance.freestyle?'Freestyle':plan?.libraryDisposition==='deleted'?'Deleted program':plan?.preferences?.name??plan?.name??s.issuance.planId,
                    finishedAt:s.finishedAt,date:date.year+'-'+date.month+'-'+date.day,performed});
            }
            return {status:'workout_search_ready',workspaceRevision:w.revision,workouts,total:snapshots.length,complete:workouts.length===snapshots.length};
        },
        async readHistory({offset=0,archiveOffset=0,archiveProgramId='',limit=20,filter={},timeZone='UTC'}={}){
            if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(archiveOffset)||archiveOffset<0||
                !Number.isSafeInteger(limit)||limit<1||limit>50)return refused('INVALID_HISTORY_PAGE');
            if(typeof archiveProgramId!=='string'||archiveProgramId.length>160)return refused('INVALID_ARCHIVED_HISTORY_QUERY');
            if(!filter||typeof filter!=='object'||Array.isArray(filter)||Object.keys(filter).some(k=>!['from','to','planId','exerciseId','workoutId','equipmentScope'].includes(k)))
                return refused('INVALID_HISTORY_FILTER');
            const {from='',to='',planId='',exerciseId='',workoutId='',equipmentScope=''}=filter;
            if(typeof from!=='string'||typeof to!=='string'||typeof planId!=='string'||typeof exerciseId!=='string'||exerciseId.length>160||typeof workoutId!=='string'||workoutId.length>160||
                from&&dayNumber(from)===null||to&&dayNumber(to)===null||from&&to&&from>to||
                planId.length>160||typeof equipmentScope!=='string'||equipmentScope.length>1024||equipmentScope&&!exerciseId)return refused('INVALID_HISTORY_FILTER');
            let formatter;
            try{formatter=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});}
            catch{return refused('INVALID_HISTORY_TIME_ZONE');}
            const civil=ms=>{
                if(!Number.isSafeInteger(ms)||!Number.isFinite(new Date(ms).valueOf()))return null;
                const parts=Object.fromEntries(formatter.formatToParts(ms).map(x=>[x.type,x.value]));
                const result=parts.year+'-'+parts.month+'-'+parts.day;
                return dayNumber(result)===null?null:result;
            };
            const w=await store.read(),snapshots=w.finishedWorkouts??[];
            const ids=new Set(snapshots.map(s=>s.workoutId));
            if(ids.size!==snapshots.length)return refused('DUPLICATE_FINISHED_WORKOUT');
            if(workoutId&&!ids.has(workoutId))return refused('HISTORY_WORKOUT_UNAVAILABLE');
            const ordered=[...snapshots].sort((a,b)=>b.finishedAt-a.finishedAt||a.workoutId.localeCompare(b.workoutId));
            const historyPlans=[...new Set(ordered.map(s=>s.issuance?.planId).filter(id=>typeof id==='string'))].map(id=>{
                const p=w.plans.find(p=>p.id===id);
                return {id,name:p?.libraryDisposition==='deleted'?'Deleted program':p?.preferences?.name??p?.name??id,
                    ...(p?.libraryDisposition?{libraryDisposition:p.libraryDisposition}:{})};});
            if(planId&&!historyPlans.some(p=>p.id===planId))return refused('HISTORY_PLAN_UNAVAILABLE');
            // Use recorded working-row identities as the search index, not
            // today's catalog or archived legacy guesses. Like date/program
            // indexes, every returned workout is independently replayed below.
            const performed=s=>(s.rows??[]).filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual);
            const gymRead=readGymRegistry(w),registry=gymRead.status==='gym_registry_ready'?gymRead.registry:null;
            const movementIndex=new Map(),scopeIndex=new Map();
            // Exact recorded identity and actual unit; never consult today's
            // default machine or compare mixed units as a single scope.
            const scopeKey=r=>JSON.stringify([r.identity.exerciseId,r.identity.gymId,r.identity.equipmentInstanceId,r.identity.attachmentId,r.actual.unit]);
            for(const s of ordered){
                const names=new Map([...(s.issuance?.exercises??[]),...(s.liveAddedExercises??[])].filter(e=>e.customCatalog).map(e=>[e.identity.slotId,e.customCatalog.entry.name]));
                for(const r of performed(s)){
                    const id=r.identity?.exerciseId;
                    if(typeof id==='string'&&!movementIndex.has(id))movementIndex.set(id,{id,...(names.has(r.identity.slotId)?{recordedName:names.get(r.identity.slotId)}:{})});
                    if(typeof id==='string'){
                        const key=scopeKey(r);
                        if(!scopeIndex.has(key))scopeIndex.set(key,{key,exerciseId:id,gymId:r.identity.gymId,equipmentInstanceId:r.identity.equipmentInstanceId,
                            attachmentId:r.identity.attachmentId,unit:r.actual.unit,labels:historyEquipmentLabels(registry,r.identity)});
                    }
                }
            }
            if(exerciseId&&!movementIndex.has(exerciseId))return refused('HISTORY_EXERCISE_UNAVAILABLE');
            if(equipmentScope&&scopeIndex.get(equipmentScope)?.exerciseId!==exerciseId)return refused('HISTORY_EQUIPMENT_SCOPE_UNAVAILABLE');
            const filtered=ordered.filter(s=>{
                if(workoutId&&s.workoutId!==workoutId)return false;
                if(planId&&s.issuance?.planId!==planId)return false;
                if(exerciseId&&!performed(s).some(r=>r.identity?.exerciseId===exerciseId&&(!equipmentScope||scopeKey(r)===equipmentScope)))return false;
                if(!from&&!to)return true;
                const day=civil(s.finishedAt);
                return day!==null&&(!from||day>=from)&&(!to||day<=to);
            });
            const workouts=[];
            let reportIndex;
            // Historical PRs must use the complete replayed record, never
            // the filtered page or the current workout alone. Keep History
            // usable when record authority is unavailable.
            // Strict replay compares ordered JSON materialization; the general
            // canonical fingerprint sorts object keys. Bind this read-local
            // cache to ordered saved bytes so even a property reorder cannot
            // reuse authority from an earlier exact replay.
            const measure=typeof historyReadMetrics==='function';
            const hashStart=measure?performance.now():0;
            const {historySnapshot,snapshotBytes}=await orderedHistoryIdentity(w);
            const hashMs=measure?performance.now()-hashStart:0;
            const reviewStart=measure?performance.now():0;
            let globalReplayPasses=0,cacheHit=false,recapHistory=null,receiptMetrics=null;
            const page=filtered.slice(offset,offset+limit);
            if(page.length){
                if(historyRecordCache?.snapshotKey===historySnapshot){
                    recapHistory=historyRecordCache;cacheHit=true;
                }else{
                    const {result:perf,metrics}=strictHistoryReader(w,{requireExactHistory:true});
                    receiptMetrics=metrics;globalReplayPasses=1;
                    const eventsByWorkout=new Map();
                    if(perf.status==='performance_review')for(const e of perf.events){
                        const events=eventsByWorkout.get(e.workoutId)??[];
                        events.push(e);eventsByWorkout.set(e.workoutId,events);
                    }
                    // One controller-local snapshot; no workout replay states,
                    // persistent index, or approval authority retained.
                    recapHistory={snapshotKey:historySnapshot,available:perf.status==='performance_review',eventsByWorkout};
                    historyRecordCache=recapHistory;
                }
            }
            const globalReviewMs=measure?performance.now()-reviewStart:0;
            const recapUnmatched=(w.coachingReceipts??[]).filter(r=>!ids.has(r.workoutId));
            const recapUnknown=referenceOnlyHistoryCoverage(w).unknown;
            for(const snapshot of page){
                const r=restoreWorkout(snapshot);
                if(r.status!=='session_ready'||r.state.status!=='finished'||JSON.stringify(r.state)!==JSON.stringify(snapshot))
                    return refused('FINISHED_WORKOUT_REPLAY_REQUIRED');
                const state=r.state;
                if(!verifyFreestyleProgressionProvenance(w,state))return refused('FREESTYLE_PROGRESSION_PROVENANCE_REQUIRED');
                if(!verifyManualAmplifierDecisionProvenance(w,state))return refused('MANUAL_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
                if(!verifyIssuedAmplifierDecisionProvenance(w,state))return refused('ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
                const reports=state.events.some(e=>e.type==='record_manual_amplifier_hold')?
                    straightSetReports(state,reportIndex??=exerciseFeedbackIndex(w.exerciseFeedbackEvents)):[];
                // Recap-only projection: use the same clock and performance
                // authority as Progress, scoped to this already replayed workout.
                // A single visit can establish an estimate, never an all-time PR.
                const duration=projectWorkoutDuration(state,state.finishedAt);
                const receiptReview=workoutReceipts(state);
                const recapPerformance=receiptReview.status==='receipts_ready'?reviewPerformanceReceipts(
                    receiptReview.receipts.map(receipt=>({...receipt,...performanceComparisonContext(state,receipt)})),
                    {includeStrengthEvidence:true}):null;
                const recapPR=recapHistory?.available?reviewPRNotifications({events:recapHistory.eventsByWorkout.get(state.workoutId)??[],workoutId:state.workoutId,
                    unmatchedReceipts:recapUnmatched,unknownHistoricalCoverage:recapUnknown}):null;
                const recapEvidence={duration:duration?{durationMs:duration.durationMs,incomplete:duration.durationIncomplete}:null,
                    records:recapPR?.status==='pr_notifications_ready'?{available:true,withheld:recapPR.withheldEventIds.length,
                        groups:recapPR.notifications.map(g=>({scope:g.scope,metrics:g.metrics.map(m=>({metric:m.metric,previous:m.previous,value:m.value}))}))}:{available:false,withheld:0,groups:[]},
                    // Local verified record metrics, not global PR awards. Keep the
                    // compact load-at-reps evidence needed by exercise discovery.
                    scopeMetrics:recapPerformance?.status==='performance_review'?Object.entries(recapPerformance.records).map(([scope,records])=>({scope,
                        heaviestLoad:records.heaviestLoad?.value??null,estimated1RM:records.estimated1RM?.value??null,
                        loadAtReps:Object.entries(records).filter(([k])=>k.startsWith('loadAtReps:')).map(([k,r])=>({reps:Number(k.slice(11)),load:r.value}))})):null,
                    strengthAvailable:recapPerformance?.status==='performance_review',
                    strength:recapPerformance?.status==='performance_review'?recapPerformance.strengthEvidence.map(e=>({scope:e.scope,estimated1RM:e.estimated1RM})):[]};
                const lastCorrection=state.events.at(-1);
                const historyCorrectionUndo=lastCorrection?.type==='correct_finished_actual'&&lastCorrection.undoCorrectionId===undefined?
                    {sourceEventId:lastCorrection.id,rowId:lastCorrection.rowId,at:lastCorrection.at,mayReview:!w.activeWorkout}:null;
                workouts.push({workoutId:state.workoutId,revision:state.revision,issuedAt:state.issuance.issuedAt,finishedAt:state.finishedAt,recapEvidence,historyCorrectionUndo,
                    ...(reports.length?{straightSetReports:reports}:{}),
                    ...(state.issuance.freestyle?.progression?{freestyleProgression:clone(state.issuance.freestyle.progression)}:{}),
                    planId:state.issuance.planId,dayId:state.issuance.dayId,weekId:state.issuance.weekId,...(state.issuance.freestyle?{freestyle:true}:{}),
                    ...(w.plans.find(p=>p.id===state.issuance.planId)?.libraryDisposition==='deleted'?{planName:'Deleted program',libraryDisposition:'deleted'}:{}),
                    completedDate:civil(state.finishedAt),rows:clone(state.rows),
                    equipmentLabelsByRowId:Object.fromEntries(state.rows.map(row=>[row.id,historyEquipmentLabels(registry,row.identity)])),
                    customExerciseNames:Object.fromEntries([...(state.issuance.exercises??[]),...(state.liveAddedExercises??[])].filter(e=>e.customCatalog).map(e=>[e.identity.slotId,e.customCatalog.entry.name]))});
            }
            const archive=await readArchivedLegacyHistory(w,{offset:archiveOffset,limit,includeProgramIndex:true,...(archiveProgramId?{programId:archiveProgramId}:{})});
            if(archive.status!=='archived_history_ready')return archive;
            if(measure)historyReadMetrics({snapshotBytes,hashMs,globalReviewMs,globalReplayPasses,cacheHit,pageReplays:page.length,receiptMetrics});
            return {status:'training_history_ready',workspaceRevision:w.revision,historySnapshot,
                workouts,total:filtered.length,allTotal:snapshots.length,offset,limit,hasMore:offset+limit<filtered.length,
                filter:{from,to,planId,...(exerciseId?{exerciseId}:{}),...(workoutId?{workoutId}:{}),...(equipmentScope?{equipmentScope}:{})},historyPlans,historyExercises:[...movementIndex.values()],
                // The unique recorded scopes also allow choosing exercise and equipment
                // in one draft, before submitting. This is read-only discovery.
                historyEquipmentScopes:exerciseId?[...scopeIndex.values()].filter(s=>s.exerciseId===exerciseId):[],
                historyEquipmentScopeIndex:[...scopeIndex.values()],timeZone:formatter.resolvedOptions().timeZone,
                archive,activeWorkout:!!w.activeWorkout};
        },
        // Dry-run the same historical correction reducer that owns commit.
        // Preserve recorded flags/unit; the UI can only change load/reps/RIR.
        async reviewHistoryCorrection({workspaceRevision,workoutId,workoutRevision,rowId,id,at,actual}={}){
            const w=await store.read();
            if(w.revision!==workspaceRevision||w.activeWorkout)return refused('HISTORY_CORRECTION_VIEW_STALE_OR_ACTIVE');
            const snapshot=w.finishedWorkouts?.find(s=>s.workoutId===workoutId);
            const row=snapshot?.rows.find(r=>r.id===rowId);
            if(!row||snapshot.revision!==workoutRevision||row.status!=='performed'||!row.actual||
                !actual||typeof actual.load!=='number'||!Number.isSafeInteger(actual.reps)||
                !(actual.rir===null||Number.isSafeInteger(actual.rir)))
                return refused('EXACT_HISTORY_ACTUAL_REQUIRED');
            const corrected={...clone(row.actual),load:actual.load,reps:actual.reps,rir:actual.rir};
            // An old explicit confirmation belongs to its original performance.
            // A correction does not automatically confirm the effort of the edited set.
            if(corrected.rir===null)delete corrected.rirSource;
            else if(['load','reps','rir'].some(k=>corrected[k]!==row.actual[k]))corrected.rirSource='prefilled';
            const request={expectedWorkspaceRevision:workspaceRevision,event:{
                id,at,workoutId,expectedRevision:workoutRevision,type:'correct_finished_actual',rowId,
                before:clone(row.actual),actual:corrected}};
            const result=applyScheduledWorkoutEvent(w,request);
            if(result.status!=='training_ready')return result;
            if(result.reason!=='HISTORY_ACTUAL_CORRECTED'||result.performance?.status!=='performance_review')
                return refused('HISTORY_CORRECTION_REVIEW_UNAVAILABLE');
            const proposal={request,correction:result.correction};
            return {status:'history_correction_review',proposal,approvalFingerprint:await fingerprint(proposal)};
        },
        async reviewHistoryCorrectionUndo({workspaceRevision,workoutId,workoutRevision,sourceEventId,id,at}={}){
            const w=await store.read();
            if(w.revision!==workspaceRevision||w.activeWorkout)return refused('HISTORY_CORRECTION_VIEW_STALE_OR_ACTIVE');
            const snapshot=w.finishedWorkouts?.find(s=>s.workoutId===workoutId);
            const prior=snapshot?.events.at(-1);
            if(snapshot?.revision!==workoutRevision||prior?.type!=='correct_finished_actual'||
                prior.undoCorrectionId!==undefined||prior.id!==sourceEventId)
                return refused('HISTORY_UNDO_REQUIRES_LATEST_CORRECTION');
            const request={expectedWorkspaceRevision:workspaceRevision,event:{
                id,at,workoutId,expectedRevision:workoutRevision,type:'correct_finished_actual',
                rowId:prior.rowId,before:clone(prior.actual),actual:clone(prior.before),undoCorrectionId:prior.id}};
            const result=applyScheduledWorkoutEvent(w,request);
            if(result.status!=='training_ready')return result;
            if(result.reason!=='HISTORY_ACTUAL_CORRECTED'||result.performance?.status!=='performance_review')
                return refused('HISTORY_CORRECTION_REVIEW_UNAVAILABLE');
            const proposal={request,correction:{...result.correction,undoCorrectionId:prior.id}};
            return {status:'history_correction_review',proposal,approvalFingerprint:await fingerprint(proposal)};
        },
        async readLibrary(){
            const w=await store.read();
            return {workspaceRevision:w.revision,plans:clone(w.plans),
                activeWorkoutId:w.activeWorkout?.workoutId??null};
        },
        async inspectLegacyLibrary(){
            if(!migrationReady())return refused('LEGACY_MIGRATION_SOURCE_NOT_BOUND_OR_OWNED');
            return reviewLegacyLibraryInventory(migration.storage,{ownership:migration.ownership});
        },
        async reviewLegacyLibraryStage({inventory,requests,replaceStageFingerprint}={}){
            if(!migrationReady())return refused('LEGACY_MIGRATION_SOURCE_NOT_BOUND_OR_OWNED');
            return reviewLibraryStage(await store.read(),migration.storage,
                {ownership:migration.ownership,baseCatalog:migration.baseCatalog,inventory:clone(inventory),requests:clone(requests),replaceStageFingerprint});
        },
        async acceptLegacyLibraryStage({inventory,requests,review,approval,operationId,replaceStageFingerprint}={}){
            if(!migrationReady())return refused('LEGACY_MIGRATION_SOURCE_NOT_BOUND_OR_OWNED');
            return commitLibraryStage(store,migration.storage,{ownership:migration.ownership,
                baseCatalog:migration.baseCatalog,inventory:clone(inventory),requests:clone(requests),
                review:clone(review),approval:clone(approval),operationId,replaceStageFingerprint});
        },
        async readLegacyLibraryStage(){
            const w=await store.read(),stage=w.legacyLibraryStage;
            if(stage===undefined)return {status:'library_stage_absent',workspaceRevision:w.revision};
            if(!await verifyLibraryStageArchive(w))return refused('LEGACY_LIBRARY_STAGE_INTEGRITY_REQUIRED');
            const current=migrationReady()?await verifyLegacyLibraryInventory(migration.storage,{
                status:'legacy_library_inventory_ready',packet:stage.inventory,
                inventoryFingerprint:stage.batch.inventoryFingerprint},{ownership:migration.ownership}):null;
            // Deliberately omit raw bytes and candidate plan payloads from
            // the ordinary view. A reviewed archive is not active training.
            return {status:'library_stage_view_ready',workspaceRevision:w.revision,
                stagedAtRevision:stage.stagedAtRevision,stageFingerprint:stage.integrityFingerprint,sourceCurrent:current===null?null:
                    current.status==='legacy_library_inventory_verified',
                activeSource:clone(stage.inventory.activeSource),history:clone(stage.inventory.history),
                sources:stage.batch.results.map(r=>({kind:r.kind,sourceId:r.sourceId,status:r.status,
                    ...(r.newPlanId!==undefined?{newPlanId:r.newPlanId}:{}),
                    ...(r.protectedThrough!==undefined?{protectedThrough:r.protectedThrough}:{})})),
                activationBlocked:true,mayActivate:false};
        },
        async reviewLegacyCutover({requests,today,calendarChoices}={}){
            if(!migrationReady())return refused('LEGACY_MIGRATION_SOURCE_NOT_BOUND_OR_OWNED');
            return reviewLibraryCutoverContinuity(await store.read(),migration.storage,
                {ownership:migration.ownership,baseCatalog:migration.baseCatalog,requests:clone(requests),today,calendarChoices:clone(calendarChoices)});
        },
        async materializeReviewedLegacyLibrary({requests,today,calendarChoices,review,approval,operationId}={}){
            if(!migrationReady())return refused('LEGACY_MIGRATION_SOURCE_NOT_BOUND_OR_OWNED');
            return commitReviewedLibraryMaterialization(store,migration.storage,{
                ownership:migration.ownership,baseCatalog:migration.baseCatalog,requests:clone(requests),today,
                calendarChoices:clone(calendarChoices),review:clone(review),approval:clone(approval),operationId});
        },
        // Verified read-only receipt projection; no raw archive or draft payload.
        async readMigrationInventory({workspaceRevision}={}){
            const w=await store.read();
            if(w.revision!==workspaceRevision)return refused('MIGRATION_INVENTORY_STALE');
            const m=w.legacyLibraryMaterialization,stage=w.legacyLibraryStage;
            if(!m)return {status:'migration_inventory_absent',workspaceRevision:w.revision};
            if(!await verifyLibraryMaterialization(w))return refused('LEGACY_LIBRARY_MATERIALIZATION_INTEGRITY_REQUIRED');
            const sources=[];
            for(const source of stage.inventory.sources){
                const result=stage.batch.results.find(r=>r.kind===source.kind&&r.sourceId===source.id);
                if(!result)return refused('MIGRATION_INVENTORY_SOURCE_UNRESOLVED');
                const link=m.plans.find(r=>r.kind===source.kind&&r.sourceId===source.id);
                if((result.status==='suffix_reviewed')!==!!link)return refused('MIGRATION_INVENTORY_SOURCE_UNRESOLVED');
                const current=link?w.plans.find(p=>p.id===link.planId):null;
                sources.push({kind:source.kind,sourceId:source.id,programIds:clone(source.programIds),historyRows:source.historyRows,
                    disposition:result.status,originallySelected:stage.inventory.activeSource?.kind===source.kind&&stage.inventory.activeSource?.id===source.id,
                    planId:link?.planId??null,currentPlanName:current?(current.preferences?.name??current.name??current.id):null,
                    currentPlanExists:!!current,issues:clone(source.issues)});
            }
            return {status:'migration_inventory_ready',workspaceRevision:w.revision,sourceFingerprint:m.sourceFingerprint,
                materializedAtRevision:m.materializedAtRevision,sources,archivedDraftIds:clone(stage.batch.archivedDraftIds??[]),
                history:clone(stage.inventory.history),referenceOnly:true};
        },
        async readLegacyLibraryMaterialization(){
            const w=await store.read();
            if(!w.legacyLibraryMaterialization)return {status:'library_materialization_absent'};
            if(!await verifyLibraryMaterialization(w))return refused('LEGACY_LIBRARY_MATERIALIZATION_INTEGRITY_REQUIRED');
            return {status:'library_materialization_ready',receipt:clone(w.legacyLibraryMaterialization),
                productionActivation:false,mayActivate:false};
        },
        async readArchivedHistory(request){
            return readArchivedLegacyHistory(await store.read(),clone(request));
        },
        async readExerciseAlternatives({workspaceRevision,planId,weekId,dayId,slotId,catalog,asOf,gymId=null}={}){
            const w=await store.read(),p=w.plans.find(x=>x.id===planId);
            if(w.revision!==workspaceRevision||!p||w.activeWorkout)return refused('SWAP_VIEW_STALE_OR_ACTIVE');
            const week=p.weeks.find(x=>x.id===weekId),row=week?.sessions.find(x=>x.dayId===dayId)?.exercises.find(x=>x.slotId===slotId);
            // The next day of a week under way takes a swap for that workout (week-swaps.mjs).
            const openDay=weekSwapDayOpen(p,week,dayId);
            if(!row||week.status!=='planned'&&!openDay)return refused('PLANNED_EXERCISE_REQUIRED');
            const saved=await restoreSavedConstruction(p,catalog);
            if(saved.status!=='saved_construction_ready')return saved;
            const input=saved.construction.input;
            const day=(saved.construction.kind==='explicit'?input.phases?.find(x=>x.id===week.blockId)?.days:input.days)?.find(x=>x.id===dayId);
            const equipment=day?.equipmentOverride??input.equipment;
            if(!day||!Array.isArray(equipment)||typeof input.allowBodyweight!=='boolean')
                return refused('SWAP_ORIGINAL_CONSTRAINTS_REQUIRED');
            const registry=readGymRegistry(w);
            if(registry.status!=='gym_registry_ready')return registry;
            const gym=registry.registry.gyms.find(g=>g.active&&g.id===(gymId??registry.registry.defaultGymId));
            if(gymId!==null&&!gym)return refused('ACTIVE_GYM_REQUIRED');
            // Rank exact default equipment only. Do not join historical
            // receipts across gyms or use a guessed load/attachment.
            const bindings=gym?gym.movements.flatMap(m=>{
                const v=m.variants.find(x=>x.active&&x.id===m.defaultId),stock=gym.stocks.find(s=>s.id===v?.stockId);
                return v&&stock?[{exerciseId:m.exerciseId,gymId:gym.id,equipmentInstanceId:v.id,
                    attachmentId:v.defaultAttachmentId,unit:stock.inventory.unit}]:[];
            }):[];
            const fullBlock=p.weeks.filter(x=>x.blockId===week.blockId);
            const personal=!p.continuous&&!p.customCatalogSnapshots&&fullBlock.every(x=>x.status==='planned'&&['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(x.phase)&&x.sessions.find(s=>s.dayId===dayId)?.exercises.some(e=>e.slotId===slotId&&e.exerciseId===row.exerciseId&&e.sets>=2))?
                (liveCustomExerciseSnapshots(w)??[]).filter(s=>s.definition.baseExerciseId===row.exerciseId&&s.entry.flags?.compound===false&&bindings.some(b=>b.exerciseId===s.entry.id&&reviewGymBinding(w,{slotId,exerciseId:b.exerciseId,gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId}).status==='gym_binding_ready')):[];
            const scopedCatalog=[...input.catalog,...personal.map(s=>s.entry)];
            const review=reviewExerciseAlternatives({workspace:w,planId,weekId,dayId,slotId,catalog:scopedCatalog,
                equipment,allowBodyweight:input.allowBodyweight,excludedExerciseIds:input.excludedExerciseIds??[],bindings,asOf,
                ...(openDay?{openDayOfIssuedWeek:true}:{}),
                ...(canReplaceRecordedSwap(row,week,row.exerciseId)?{replaceRecordedExerciseId:row.exerciseId}:{})});
            if(review.status!=='swap_review_ready')return review;
            return {...review,candidateNames:Object.fromEntries(scopedCatalog.filter(e=>e.id.startsWith('custom:')).map(e=>[e.id,e.name])),gyms:registry.registry.gyms.filter(g=>g.active).map(g=>({id:g.id,label:g.label})),
                gymId:gym?.id??null,registeredCandidateIds:bindings.map(b=>b.exerciseId),
                registeredCandidateSetups:bindings.map(b=>({...b,labels:historyEquipmentLabels(registry.registry,b)})),
                sourceWorkingSets:row.sets,prescription:clone(row.prescription),
                replacementScope:(saved.construction.kind==='automatic'?
                    automaticSwapWeeks(p,week.blockId,dayId,slotId,week):
                    p.weeks.filter(x=>x.blockId===week.blockId)).every(x=>x.status==='planned'&&
                        x.sessions.find(s=>s.dayId===dayId)?.exercises.some(e=>e.slotId===slotId&&e.exerciseId===row.exerciseId))?
                    (saved.construction.kind==='automatic'?'unissued_automatic_block':'entire_unissued_explicit_block'):null};
        },
        async reviewSavedExerciseSwap({workspaceRevision,planId,weekId,dayId,slotId,exerciseId,catalog,asOf,gymId=null}={}){
            const w=await store.read(),p=w.plans.find(x=>x.id===planId);
            if(w.revision!==workspaceRevision||!p||w.activeWorkout)return refused('SWAP_VIEW_STALE_OR_ACTIVE');
            const saved=await restoreSavedConstruction(p,catalog);
            if(saved.status!=='saved_construction_ready')return saved;
            const week=p.weeks.find(x=>x.id===weekId),row=week?.sessions.find(x=>x.dayId===dayId)?.exercises.find(x=>x.slotId===slotId);
            if(!row||week.status!=='planned')return refused('PLANNED_EXERCISE_REQUIRED');
            const automatic=saved.construction.kind==='automatic';
            const weeks=automatic?automaticSwapWeeks(p,week.blockId,dayId,slotId,week):p.weeks.filter(x=>x.blockId===week.blockId);
            if(!weeks.length||weeks.some(x=>x.status!=='planned'||!x.sessions.find(s=>s.dayId===dayId)?.exercises.some(e=>e.slotId===slotId&&e.exerciseId===row.exerciseId)))
                return refused('UNISSUED_BLOCK_SWAP_REQUIRED');
            const construction=clone(saved.construction);
            const phase=construction.input.phases.find(x=>x.id===week.blockId),visit=phase?.visits?.find(v=>v.id===slotId&&v.dayId===dayId);
            if(!automatic&&(!visit||visit.exerciseId!==row.exerciseId||phase.weeks!==weeks.length))return refused('SAVED_SWAP_VISIT_REQUIRED');
            const registry=readGymRegistry(w);
            if(registry.status!=='gym_registry_ready')return registry;
            const gym=registry.registry.gyms.find(g=>g.active&&g.id===(gymId??registry.registry.defaultGymId));
            if(gymId!==null&&!gym)return refused('ACTIVE_GYM_REQUIRED');
            const bindings=gym?gym.movements.flatMap(m=>{
                const v=m.variants.find(x=>x.active&&x.id===m.defaultId),stock=gym.stocks.find(s=>s.id===v?.stockId);
                return v&&stock?[{exerciseId:m.exerciseId,gymId:gym.id,equipmentInstanceId:v.id,
                    attachmentId:v.defaultAttachmentId,unit:stock.inventory.unit}]:[];
            }):[];
            const inWeek=x=>x.sessions.find(s=>s.dayId===dayId)?.exercises.find(e=>e.slotId===slotId);
            const recorded=weeks.some(x=>swapHeld(inWeek(x),x))&&weeks.every(x=>!swapHeld(inWeek(x),x)||canReplaceRecordedSwap(inWeek(x),x,row.exerciseId));
            if(exerciseId.startsWith('custom:')){
                const custom=(liveCustomExerciseSnapshots(w)??[]).find(s=>s.entry.id===exerciseId&&s.definition.baseExerciseId===row.exerciseId&&s.entry.flags?.compound===false);
                if(p.continuous||p.customCatalogSnapshots||!custom||!bindings.some(b=>b.exerciseId===exerciseId))return refused('EXACT_CUSTOM_REPLACEMENT_SCOPE_REQUIRED');
                construction.input.catalog=[...construction.input.catalog,custom.entry];
            }
            if(!automatic){
                // A loaded lift for a bodyweight one progresses by load (swapLoading).
                const from=construction.input.catalog.find(e=>e.id===row.exerciseId),to=construction.input.catalog.find(e=>e.id===exerciseId);
                const loading=takesLoading(from,to)?swapLoading(row,to,week.phase,weeks.length):null;
                if(takesLoading(from,to)&&!loading)return refused('LOADING_CHANGE_UNAVAILABLE');
                visit.exerciseId=exerciseId;
                if(loading){visit.loadingMode=loading.loadingMode;visit.progressionSelection=structuredClone(loading.progressionSelection);}
            }
            const weekIds=weeks.map(x=>x.id);
            return reviewPlanOperation(w,{operation:'swap_exercise',sourcePlanId:p.id,expectedWorkspaceRevision:workspaceRevision,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,scopeWeekIds:weekIds,
                construction,recordConstructionRecipe:true,
                exerciseSwap:{weekIds,dayId,slotId,exerciseId,asOf,bindings,
                    ...(recorded?{replaceRecordedExerciseId:row.exerciseId}:{})}});
        },
        // Explicit on-demand replay; do not scan months of receipts during
        // ordinary screen navigation or each workout set.
        async readMigratedQueuedPreferences({workspaceRevision,planId}={}){
            const {readMigratedQueuedPreferences}=await import('./plan-operations.mjs');
            return readMigratedQueuedPreferences(await store.read(),{expectedWorkspaceRevision:workspaceRevision,planId});
        },
        async readCoachProposalLimits({workspaceRevision,planId,weekId}={}){
            const {readCoachProposalLimits}=await import('./coach-proposal-limits.mjs');
            return readCoachProposalLimits(await store.read(),{planId,weekId,expectedWorkspaceRevision:workspaceRevision});
        },
        // Display-only block evidence, independent of the decision/approval
        // lifecycle. Count calendar-resolved targets, never pending sessions
        // or unrelated visits. Verify every completed session against replay.
        async readCoachBlockEvidence({workspaceRevision,planId,planRevision,blockId,asOf}={}){
            const w=await store.read(),plan=w.plans.find(p=>p.id===planId&&!p.libraryDisposition);
            if(w.revision!==workspaceRevision||!plan||plan.revision!==planRevision||w.activeWorkout)
                return refused('COACH_BLOCK_VIEW_STALE_OR_ACTIVE');
            if(!Number.isSafeInteger(asOf)||asOf<1)return refused('COACH_BLOCK_TIME_REQUIRED');
            const weeks=plan.weeks.filter(x=>x.blockId===blockId),expected=new Map();
            if(!weeks.length)return refused('COACH_BLOCK_UNAVAILABLE');
            for(const week of weeks)for(const day of week.sessions){
                const key=JSON.stringify([week.id,day.dayId]);
                if(expected.has(key)||day.exercises.some(e=>!Number.isSafeInteger(e.sets)||e.sets<1))return refused('COACH_BLOCK_DOSE_UNRESOLVED');
                expected.set(key,day.exercises.reduce((n,e)=>n+e.sets,0));
            }
            const weekIds=new Set(weeks.map(x=>x.id)),entries=plan.calendar?.entries?.filter(e=>weekIds.has(e.weekId));
            if(!Array.isArray(entries)||entries.length!==expected.size)return refused('COACH_BLOCK_CALENDAR_REQUIRED');
            const seen=new Set(),completedIds=new Set(),snapshots=w.finishedWorkouts??[];
            if(new Set(snapshots.map(x=>x.workoutId)).size!==snapshots.length)return refused('DUPLICATE_FINISHED_WORKOUT');
            const byId=new Map(snapshots.map(x=>[x.workoutId,x]));
            let resolvedPlanned=0,scheduledPlanned=0,skippedPlanned=0,completed=0,skipped=0,remaining=0,performed=0,rirCount=0,rirDifference=0;
            for(const entry of entries){
                const key=JSON.stringify([entry.weekId,entry.dayId]),dose=expected.get(key);
                if(dose===undefined||seen.has(key))return refused('COACH_BLOCK_CALENDAR_REQUIRED');
                seen.add(key);scheduledPlanned+=dose;
                if(entry.status==='planned'||entry.status==='issued'){remaining++;continue;}
                resolvedPlanned+=dose;
                if(entry.status==='skipped'){skipped++;skippedPlanned+=dose;continue;}
                if(entry.status!=='completed'||completedIds.has(entry.workoutId))return refused('COACH_BLOCK_CALENDAR_REQUIRED');
                const snapshot=byId.get(entry.workoutId),replay=restoreWorkout(snapshot);
                if(replay.status!=='session_ready'||replay.state.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snapshot)||
                    replay.state.finishedAt>asOf||replay.state.issuance.planId!==planId||replay.state.issuance.weekId!==entry.weekId||replay.state.issuance.dayId!==entry.dayId||
                    !verifyFreestyleProgressionProvenance(w,replay.state)||!verifyManualAmplifierDecisionProvenance(w,replay.state)||!verifyIssuedAmplifierDecisionProvenance(w,replay.state))
                    return refused('COACH_BLOCK_REPLAY_REQUIRED',entry.workoutId);
                completedIds.add(entry.workoutId);completed++;
                for(const row of replay.state.rows.filter(r=>r.kind==='working'&&r.status==='performed')){
                    performed++;
                    const a=row.actual,t=row.target??row.issuedTarget;
                    if(Number.isInteger(t?.rir)&&['reported','legacy_different'].includes(reportedEffortEvidence(row))&&
                        !a.pain&&!a.interrupted&&!a.nonComparable&&!a.techniqueBreakdown){
                        rirCount++;rirDifference+=a.rir-t.rir;
                    }
                }
            }
            const performance=reviewScheduledPerformance(w,{requireExactHistory:true});
            let recordGroups=null;
            if(performance.status==='performance_review'&&performance.historyCoverage?.scope==='available_replay_history')
                recordGroups=new Set(performance.events.filter(e=>completedIds.has(e.workoutId)).map(e=>JSON.stringify([e.workoutId,e.scope]))).size;
            // The adaptive assessment is a current-decision window, not a
            // historical block statistic. Expose its actual week identities
            // rather than attaching today's assessment to a previous block.
            let assessment=null,assessmentScope=null;
            const history=planWeekHistory(plan),current=plan.weeks.find(x=>x.status!=='completed')??plan.weeks.at(-1);
            if(plan.continuous&&current?.blockId===blockId){
                const {assessContinuousCoaching,reviewRecoveryExit}=await import('./coach-assessment.mjs');
                const context={plan,receipts:w.coachingReceipts??[],asOf,finishedWorkouts:snapshots};
                const last=history.at(-1);
                const candidate=last?.phase==='recovery'&&last.status==='completed'?reviewRecoveryExit(context):assessContinuousCoaching(context);
                const evidenceWeeks=(candidate.evidence??[]).map(e=>history.find(x=>x.id===e.weekId));
                const evidenceIds=new Set(evidenceWeeks.map(x=>x?.id));
                const sourceReceipts=context.receipts.filter(x=>x.planId===planId&&evidenceIds.has(x.weekId));
                const sources=snapshots.filter(x=>x.issuance?.planId===planId&&evidenceIds.has(x.issuance.weekId));
                const sourceIds=new Set(sources.map(x=>x.workoutId));
                const exact=evidenceWeeks.every(Boolean)&&sourceReceipts.every(x=>sourceIds.has(x.workoutId))&&
                    sources.every(x=>{const q=restoreWorkout(x);return q.status==='session_ready'&&q.state.status==='finished'&&
                        JSON.stringify(q.state)===JSON.stringify(x)&&q.state.finishedAt<=asOf&&
                        verifyFreestyleProgressionProvenance(w,q.state)&&verifyManualAmplifierDecisionProvenance(w,q.state)&&
                        verifyIssuedAmplifierDecisionProvenance(w,q.state);});
                if(exact){
                    assessment=candidate;
                    assessmentScope={kind:'current_decision_window',weeks:evidenceWeeks.map(x=>({weekId:x.id,blockId:x.blockId,absoluteWeek:x.absoluteWeek})),
                        crossesBlock:evidenceWeeks.some(x=>x.blockId!==blockId)};
                }
            }
            return {status:'coach_block_evidence_ready',workspaceRevision,planId,planRevision,blockId,
                scheduledPlanned,resolvedPlanned,skippedPlanned,completed,skipped,remaining,performed,rirCount,
                averageRirDifference:rirCount?rirDifference/rirCount:null,recordGroups,assessment,assessmentScope,mayAutoApply:false};
        },
        async readCoachComparability({workspaceRevision,planId,catalog,asOf}={}){
            const w=await store.read(),p=w.plans.find(x=>x.id===planId);
            if(w.revision!==workspaceRevision||!p?.continuous||w.activeWorkout)return refused('COACH_EVIDENCE_VIEW_STALE_OR_ACTIVE');
            const {reviewObservedVolume}=await import('./observed-volume.mjs');
            const evidence=reviewObservedVolume({workspace:w,planId,catalog,asOf,includeComparabilityDiagnostics:true,includeMuscles:true});
            return {...evidence,workspaceRevision:w.revision};
        },
        async readVolumeExperiment({workspaceRevision,planId,catalog,asOf}={}){
            const w=await store.read(),p=w.plans.find(x=>x.id===planId);
            if(w.revision!==workspaceRevision||!p?.continuous||w.activeWorkout)return refused('VOLUME_EXPERIMENT_VIEW_STALE_OR_ACTIVE');
            const outcome=reviewVolumeExperimentOutcome({workspace:w,planId,catalog,asOf});
            if(outcome.status!=='volume_experiment_review')return outcome;
            const decision=(p.volumeExperimentDecisions??[]).find(d=>d.experimentWeekId===outcome.experimentWeekId&&
                JSON.stringify(d.outcome)===JSON.stringify(outcome));
            const reversal=planWeekHistory(p).find(x=>x.volumeExperimentResolution?.experimentWeekId===outcome.experimentWeekId);
            return {status:'volume_experiment_view_ready',workspaceRevision:w.revision,planId,planRevision:p.revision,
                outcome,decision:decision?clone(decision):null,reversalPendingOrRecorded:!!reversal,
                currentWeekId:planWeekHistory(p).at(-1)?.id??null};
        },
        async reviewVolumeChange({workspaceRevision,planId,catalog,asOf,blockId,selection}={}){
            const w=await store.read(),p=w.plans.find(x=>x.id===planId);
            if(w.revision!==workspaceRevision||!p?.continuous||w.activeWorkout)return refused('VOLUME_EXPERIMENT_VIEW_STALE_OR_ACTIVE');
            if(p.legacyContinuousRehearsal&&!p.legacyQueuedRenewal)return refused('REVIEWED_RENEWAL_CONSTRAINTS_REQUIRED');
            const q=clone(selection);
            if(!q||!['increase','reverse'].includes(q.disposition))return refused('VOLUME_EXPERIMENT_SELECTION_REQUIRED');
            const evidence=(q.disposition==='reverse'?reviewVolumeExperimentReversal:reviewVolumeExperiment)({
                workspace:w,planId,catalog,asOf,target:q.target,feedback:q.feedback});
            if(evidence.status!=='volume_experiment_review')return evidence;
            const inputs=await deriveBrowserRenewalInputs(p,catalog,blockId);
            if(inputs.status!=='renewal_inputs_ready')return inputs;
            if(q.selectedSlotId===undefined){
                // This first step is a candidate list, not a plan approval.
                return {status:'volume_candidates_ready',workspaceRevision:w.revision,planId,
                    candidates:evidence.candidates,selection:q};
            }
            const candidate=evidence.candidates.find(c=>c.slotId===q.selectedSlotId);
            const derived=deriveVolumeExperimentTemplate(inputs,candidate);
            if(derived.status!=='volume_experiment_template_ready')return derived;
            const result=await reviewContinuousRenewal(w,{planId,expectedWorkspaceRevision:w.revision,
                expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,asOf,
                templates:{...inputs.templates,review_volume_experiment:derived.template},
                recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints,
                volumeExperiment:q});
            if(result.status!=='renewal_review_ready')return result;
            if(result.experimentReview?.status==='operation_review')return result.experimentReview;
            // Never silently substitute a maintenance or recovery proposal
            // when the user requested an experimental alternative.
            return result.experimentReview??result.volumeExperiment??refused('VOLUME_EXPERIMENT_ALTERNATIVE_UNAVAILABLE');
        },
        async reviewRenewedOrdinaryReconstruction(request){
            const {reviewRenewedOrdinaryReconstruction}=await import('./plan-operations.mjs');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            return reviewRenewedOrdinaryReconstruction(await store.read(),clone(request),EXERCISES);
        },
        // Read-only editor fit diagnostics. Use the exact same saved
        // catalog, audit and reconstruction gates as a real prescription
        // review. Each requested week is evaluated independently against
        // this snapshot; no staged approval or write is returned.
        async readProgramTopologyOptions(request={}){
            request=clone(request);
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const {readProgramTopologyOptions}=await import('./plan-operations.mjs');
            const snapshot=await store.read();
            const snapshotKey=await fingerprint(snapshot),requestKey=await fingerprint(request);
            if(topologyDiscoveryCache?.snapshotKey!==snapshotKey)
                topologyDiscoveryCache={snapshotKey,results:new Map()};
            const cache=topologyDiscoveryCache;
            if(cache.results.has(requestKey))return clone(cache.results.get(requestKey));
            // A previously verified full-block result already contains
            // the exact day view (including all move destinations).
            // Project only the exact optional-day request shape, on the
            // same immutable snapshot. Unknown/invalid days and all
            // uncached requests still use the original review.
            let projected=null;
            if(typeof request.dayId==='string'&&request.dayId.length>0&&
                Object.keys(request).sort().join(',')==='blockId,dayId,expectedPlanRevision,expectedWorkspaceRevision,planId'){
                const {dayId,...wholeRequest}=request;
                const whole=cache.results.get(await fingerprint(wholeRequest));
                const day=whole?.days.find(d=>d.dayId===dayId);
                if(day)projected={...clone(whole),dayId,days:[clone(day)]};
            }
            const result=projected??await readProgramTopologyOptions(snapshot,request,EXERCISES);
            // Confirm that even an external store writer did not change the
            // snapshot during discovery; revision alone is insufficient.
            const after=await store.read();
            if(await fingerprint(after)!==snapshotKey)return refused('STALE_WORKSPACE');
            // Keep a small bounded set of exact day/block results for the
            // same immutable snapshot. Switching days cannot evict a
            // full-block result unless the bounded cache is exhausted.
            if(result.status==='program_topology_options_ready'&&topologyDiscoveryCache===cache){
                if(cache.results.size>=8)cache.results.delete(cache.results.keys().next().value);
                cache.results.set(requestKey,clone(result));
            }
            return result;
        },
        async readProgramPairCompatibility(request={}){
            request=clone(request);
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const {reviewPlannedPairCompatibility}=await import('./plan-operations.mjs');
            return reviewPlannedPairCompatibility(await store.read(),request,EXERCISES);
        },
        async readProgramPrescriptionFit(request={}){
            request=clone(request);
            const w=await store.read(),p=w.plans.find(x=>x.id===request.planId);
            const edits=request.prescriptionEdits;
            if(!p||w.revision!==request.workspaceRevision||p.revision!==request.planRevision||
                !Array.isArray(edits)||edits.length<1||edits.length>32||
                Object.keys(request).sort().join(',')!=='planId,planRevision,prescriptionEdits,workspaceRevision'||
                edits.some(q=>!q||typeof q.weekId!=='string'||typeof q.dayId!=='string'||typeof q.slotId!=='string'))
                return refused('EXACT_PROGRAM_PRESCRIPTION_FIT_REQUEST_REQUIRED');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const saved=await restoreSavedConstruction(p,EXERCISES);
            if(saved.status!=='saved_construction_ready')return refused(saved.reason??'SAVED_CONSTRUCTION_REVIEW_REQUIRED');
            const results=[];
            for(const [index,prescriptionEdit] of edits.entries()){
                const reviewed=await reviewPlanOperation(w,{operation:'edit_program_prescription',sourcePlanId:p.id,
                    expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
                    catalog:saved.construction.input.catalog,prescriptionEdit});
                results.push({index,weekId:prescriptionEdit.weekId,dayId:prescriptionEdit.dayId,slotId:prescriptionEdit.slotId,
                    status:reviewed.status==='operation_review'?'fits':'refused',
                    ...(reviewed.status==='operation_review'?{diff:clone(reviewed.proposal.diff)}:
                        {reason:reviewed.reason??'PRESCRIPTION_REVIEW_REQUIRED',detail:clone(reviewed.detail??null)})});
            }
            return {status:'program_prescription_fit_ready',workspaceRevision:w.revision,planRevision:p.revision,
                planId:p.id,results,independentWeeks:true,mayAutoApply:false};
        },
        async readProgramScenario(request={}){
            request=clone(request);
            const w=await store.read(),source=await fingerprint(w);
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const result=await reviewProgramScenario(w,request,EXERCISES);
            if(await fingerprint(await store.read())!==source)return refused('PROGRAM_SCENARIO_SOURCE_CHANGED');
            return result;
        },
        async reviewPlan(request){request=clone(request);return reviewPlanOperation(await store.read(),request);},
        async reviewLibraryDisposition({workspaceRevision,planId,planRevision,action}={}){
            const w=await store.read(),p=w.plans.find(x=>x.id===planId);
            if(!p||p.revision!==planRevision||w.revision!==workspaceRevision)return refused('LIBRARY_DISPOSITION_STALE');
            return reviewPlanOperation(w,{operation:'manage_library_disposition',sourcePlanId:p.id,
                expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,libraryAction:action});
        },
        async reviewMigratedPlan(request,catalog){
            request=clone(request);catalog=clone(catalog);
            const w=await store.read(),p=w.plans.find(p=>p.id===request.planId);
            if(!p||!['optimize','refresh'].includes(request.operation))return refused('MIGRATED_PLAN_OPERATION_UNSUPPORTED');
            const start=request.fromWeekId===undefined?-1:p.weeks.findIndex(week=>week.id===request.fromWeekId);
            if(request.fromWeekId!==undefined&&(typeof request.fromWeekId!=='string'||start<0||p.weeks.slice(start).some(week=>week.status!=='planned')))
                return refused('INVALID_RECONSTRUCTION_SUFFIX');
            const scope=(start>=0?p.weeks.slice(start):p.weeks.filter(week=>week.status==='planned')).map(week=>week.id);
            if(!scope.length)return refused('NO_UNISSUED_WEEKS');
            const mapped=await reviewMigratedConstruction(w,request,catalog);
            if(mapped.status!=='migrated_construction_ready')return mapped;
            const q={operation:request.operation,sourcePlanId:p.id,
                expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
                scopeWeekIds:scope,construction:mapped.construction,recordConstructionRecipe:true,
                retentionMode:'constructive'};
            const first=await reviewPlanOperation(w,q);
            if(mapped.construction.input.seedRetainedRoster===true||first.status!=='operation_unresolved'||
                !['CONSTRUCTION_UNRESOLVED','DOSE_REDUCTION_REQUIRES_REVIEW','PROTECTED_PROGRAMMING_CHANGED'].includes(first.reason))return first;
            const seeded=await reviewPlanOperation(w,{...q,construction:{...q.construction,input:{...q.construction.input,
                seedRetainedRoster:true,seedAccessoryCap:request.volumeApproach==='high_volume'?5:4}}});
            return seeded.status==='operation_unresolved'?{...first,seededAttempt:{reason:seeded.reason,detail:seeded.detail}}:seeded;
        },
        async reviewRenewal(request){request=clone(request);return reviewContinuousRenewal(await store.read(),request);},
        async applyAutomaticMinorCoach(request){return commitAutomaticMinorCoachAdjustment(store,clone(request));},
        // Controller owns the boundary identity and timestamp. Read-only
        // screen rendering never invokes this command or changes a plan.
        async applyAutomaticMinorCoachBoundary({planId,expectedWorkspaceRevision,asOf}={}){
            const w=await store.read(),p=w.plans.find(x=>x.id===planId),history=p?planWeekHistory(p):[];
            const refuse=reason=>({status:'transaction_unresolved',reason});
            if(w.revision!==expectedWorkspaceRevision||w.activeWorkout||!p)
                return refuse('AUTOMATIC_MINOR_COACH_STALE_OR_ACTIVE');
            if(p.continuous?.minorAutoEnabled!==true)return refuse('AUTOMATIC_MINOR_COACH_OPT_IN_REQUIRED');
            if(!history.length||history.some(x=>x.status!=='completed'))
                return refuse('TRAINING_BOUNDARY_NOT_COMPLETED');
            const sourceWeekId=history.at(-1).id;
            const key=await fingerprint({planId,sourceWeekId,policy:'automatic-minor-boundary-v1'});
            // A previous Undo cannot be bypassed by changing the clock,
            // plan revision or presenting a new screen instance.
            if((w.operationJournal??[]).some(r=>r.kind==='commit'&&r.planId===planId&&
                r.decision?.automaticMinorAdjustment?.sourceWeekId===sourceWeekId))
                return refuse('AUTOMATIC_MINOR_COACH_BOUNDARY_ALREADY_DECIDED');
            return commitAutomaticMinorCoachAdjustment(store,{planId,expectedWorkspaceRevision,asOf,
                blockId:'minor-'+key.slice(0,48),operationId:'auto-minor-'+key});
        },
        async reviewReconsideredRenewal(request){
            const {reviewReconsideredRenewal}=await import('./reconsidered-renewal.mjs');
            return reviewReconsideredRenewal(await store.read(),clone(request));
        },
        async reviewLegacyContinuousRenewal(request,catalog){
            const {reviewMaterializedLegacyContinuousRenewal}=await import('./legacy-continuous-transfer.mjs');
            return reviewMaterializedLegacyContinuousRenewal(await store.read(),clone(request),clone(catalog));
        },
        async readCoachingDecisionHistory(request){return readCoachingDecisionHistory(await store.read(),clone(request));},
        async acceptPlan(review,approval,operationId,{selectPlan=false,recordedAt}={}){
            return commitPlanReview(store,clone(review),clone(approval),operationId,{selectPlan,recordedAt});
        },
        async readPlanUndo(request){return readExactPlanUndo(await store.read(),clone(request));},
        async undoPlan(request){return undoPlanCommit(store,clone(request));},
        async undoCoachingDecision(request){return undoCoachingDecision(store,clone(request));},
        async declineCoachingReview(review,request){return declineCoachingReview(store,clone(review),clone(request));},
        async reviewSessionOnlySubstitution(request){return reviewSessionOnlySubstitution(await store.read(),clone(request));},
        async reviewStart(request){
            request=clone(request);
            const w=await store.read();
            // Review the exact same clock-aware issuance owner that commits
            // the transaction. The proposed clock anchor remains read-only.
            const project=()=>request?.clockSample!==undefined?
                applyClockedScheduledTraining(w,request,'start'):startScheduledWorkout(w,request);
            let r=project();
            // Build the read-only issuance preview with the exact timing
            // review. The screen must obtain separate explicit consent
            // before invoking start; direct start still validates it.
            if(r.reason==='PEAK_EVENT_TIMING_REVIEW_REQUIRED'&&r.detail?.status==='peak_event_review'&&request.peakEvent===undefined){
                request.peakEvent={accepted:true,review:clone(r.detail)};
                r=project();
            }
            // Only construct a read-only projection; screen acceptance must
            // independently acknowledge the exact readiness evidence before start.
            if(r.reason==='SESSION_READINESS_REVIEW_REQUIRED'&&r.detail?.status==='readiness_ready'&&
                request.readiness?.accepted===false&&request.readiness.review===undefined){
                request.readiness={...request.readiness,accepted:true,review:clone(r.detail)};
                r=project();
            }
            // Build an exact read-only start preview for each source-bound
            // advanced row. Only accepting the complete preview may start.
            // The scheduled owner recompiles each review at commit time.
            const reviewedAdvanced=new Set(),reviewedRestoration=new Set(),reviewedManual=new Set(),reviewedInjuryReturn=new Set(),waveRestorations=[],injuryReturnReviews=[];
            while(reviewedAdvanced.size+reviewedRestoration.size+reviewedManual.size+reviewedInjuryReturn.size<request.equipment.length*4){
                const {slotId,reviewed,restoration}=r.detail??{};
                const binding=request.equipment.find(e=>e.slotId===slotId);
                if(!binding)break;
                if(r.reason==='EXACT_LEGACY_ADVANCED_ISSUANCE_REVIEW_REQUIRED'){
                    if(reviewedAdvanced.has(slotId)||reviewed?.status!=='legacy_advanced_issuance_review'||binding.legacyAdvancedApproval!==undefined)break;
                    reviewedAdvanced.add(slotId);binding.legacyAdvancedApproval={accepted:true,review:clone(reviewed)};
                }else if(r.reason==='EXACT_INJURY_RETURN_APPROVAL_REQUIRED'){
                    const review=r.detail?.review,choice=binding.injuryReturn;
                    if(reviewedInjuryReturn.has(slotId)||review?.status!=='injury_return_review'||choice?.accepted!==false||choice.review!==undefined||choice.load!==review.selectedLoad)break;
                    reviewedInjuryReturn.add(slotId);binding.injuryReturn={load:choice.load,accepted:true,review:clone(review)};
                    injuryReturnReviews.push(clone(review));
                }else if(r.reason==='EXACT_MANUAL_PRESCRIPTION_REVIEW_REQUIRED'){
                    // Only explicit target input can enter the read-only
                    // preview. The scheduled owner validates inventory,
                    // effort bands, position, prescription and exact consent.
                    const manual=binding.manualPrescription;
                    if(reviewedManual.has(slotId)||reviewed?.status!=='manual_issuance_review'||
                        manual?.accepted!==false||manual.review!==undefined||!Array.isArray(manual.targets))break;
                    reviewedManual.add(slotId);
                    binding.manualPrescription={accepted:true,targets:clone(manual.targets),review:clone(reviewed)};
                }else if(r.reason==='ACCESSORY_RESTORATION_APPROVAL_REQUIRED'||
                    ['POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED','POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED'].includes(r.reason)){
                    // Native mixed-wave or same-plan post-peak recovery has
                    // verified both replayed receipt IDs. Re-enter the same
                    // canonical issuer for a read-only preview; no consent
                    // is stored or start performed by this projection.
                    if(reviewedRestoration.has(slotId)||binding.restoration!==undefined)break;
                    const {recoveryReceiptId,productiveReceiptId}=r.detail??{};
                    if(typeof recoveryReceiptId!=='string'||typeof productiveReceiptId!=='string'||recoveryReceiptId===productiveReceiptId)break;
                    const recovery=(w.coachingReceipts??[]).find(x=>x.receiptId===recoveryReceiptId),
                        productive=(w.coachingReceipts??[]).find(x=>x.receiptId===productiveReceiptId);
                    if(!recovery||!productive)break;
                    let crossPlan;
                    if(r.detail.sourcePlanId!==undefined){
                        // The canonical cross-cycle boundary binds both plan revisions,
                        // destination visit, context, scheme and inventory. Preserve
                        // every field, never collapse it to two receipt IDs.
                        const {sourcePlanId,sourcePlanRevision,destinationPlanId,destinationPlanRevision,
                            destinationWeekId,destinationDayId,destinationContext,destinationScheme,inventory}=r.detail;
                        const source=w.plans.find(p=>p.id===sourcePlanId),destination=w.plans.find(p=>p.id===destinationPlanId),
                            entry=destination?.calendar?.entries.find(e=>e.id===request.sessionId);
                        if(!source||!destination||sourcePlanId===destinationPlanId||destinationPlanId!==request.planId||
                            source.revision!==sourcePlanRevision||destination.revision!==destinationPlanRevision||
                            entry?.weekId!==destinationWeekId||entry?.dayId!==destinationDayId||
                            recovery.planId!==sourcePlanId||productive.planId!==sourcePlanId||!destinationContext||
                            destinationScheme===undefined||inventory===undefined)break;
                        crossPlan=clone({sourcePlanId,sourcePlanRevision,destinationPlanId,destinationPlanRevision,
                            destinationWeekId,destinationDayId,destinationContext,destinationScheme,inventory});
                    }
                    reviewedRestoration.add(slotId);binding.restoration={approved:true,recoveryReceiptId,productiveReceiptId,...crossPlan};
                    waveRestorations.push({slotId,recoveryReceiptId,productiveReceiptId,recovery:clone(recovery),productive:clone(productive),...(crossPlan?{crossPlan}:{})});
                }else if(r.reason==='EXACT_OMITTED_PRODUCTIVE_START_REVIEW_REQUIRED'){
                    const q=restoration?.omittedRecoveryCalibration;
                    if(reviewedRestoration.has(slotId)||binding.restoration!==undefined||restoration?.approved!==true||
                        restoration.recoveryReceiptId!==undefined||q?.policyVersion!=='omitted-productive-calibration-v1'||
                        reviewed?.status!=='progression_review'||reviewed.referenceId!==restoration.productiveReceiptId)break;
                    const productive=(w.coachingReceipts??[]).find(x=>x.receiptId===restoration.productiveReceiptId);
                    if(!productive||productive.planId!==request.planId||productive.identity?.slotId!==slotId)break;
                    reviewedRestoration.add(slotId);binding.restoration=clone(restoration);
                    waveRestorations.push({slotId,productiveReceiptId:productive.receiptId,productive:clone(productive),
                        omittedRecoveryCalibration:clone(q)});
                }else if(r.reason==='EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED'){
                    if(reviewedRestoration.has(slotId)||binding.restoration!==undefined||restoration?.approved!==true||
                        reviewed?.status!=='progression_review'||reviewed.referenceId!==restoration.productiveReceiptId)break;
                    const {recoveryReceiptId,productiveReceiptId}=restoration;
                    const recovery=(w.coachingReceipts??[]).find(x=>x.receiptId===recoveryReceiptId),
                        productive=(w.coachingReceipts??[]).find(x=>x.receiptId===productiveReceiptId);
                    if(!recovery||!productive||recoveryReceiptId===productiveReceiptId||
                        recovery.planId!==request.planId||productive.planId!==request.planId||
                        recovery.identity?.slotId!==slotId||productive.identity?.slotId!==slotId||
                        recovery.completedAt<=productive.completedAt)break;
                    reviewedRestoration.add(slotId);binding.restoration=clone(restoration);
                    // Ordinary observed-recovery restoration needs the same
                    // explicit, source-bound load disclosure and approval as
                    // wave and post-peak restoration. Do not auto-apply it.
                    waveRestorations.push({slotId,recoveryReceiptId,productiveReceiptId,recovery:clone(recovery),productive:clone(productive),ordinaryRecovery:true,
                        ...(restoration.reentryCalibration?{reentryCalibration:clone(restoration.reentryCalibration)}:{})});
                }else break;
                r=project();
            }
            // Obtain the short-session review from the actual issuance
            // inputs, including warmups and protected work. Nothing is
            // committed here: the screen still requires explicit approval
            // of the complete resulting workout before calling start().
            if(request.shortSession?.accepted===false&&request.shortSession.review===undefined&&
                r.reason==='EXACT_SHORT_SESSION_REVIEW_REQUIRED'&&r.detail?.status==='short_session_review'){
                request.shortSession={...request.shortSession,accepted:true,review:clone(r.detail)};
                r=project();
            }
            if(r.status!=='training_ready')return r;
            const waveRestorationReviews=waveRestorations.map(x=>{
                const exercise=r.workspace.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===x.slotId),
                    receipt=r.reviews?.find(e=>e.slotId===x.slotId);
                if(!exercise||receipt?.referenceId!==x.productiveReceiptId||
                    x.reentryCalibration&&JSON.stringify(exercise.productiveReentryCalibration)!==JSON.stringify(x.reentryCalibration)||
                    x.omittedRecoveryCalibration&&JSON.stringify(exercise.omittedProductiveCalibration)!==JSON.stringify(x.omittedRecoveryCalibration))return null;
                const summarize=q=>({receiptId:q.receiptId,workoutId:q.workoutId,completedAt:q.completedAt,
                    sets:q.sets.map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir}))});
                return {slotId:x.slotId,identity:clone(exercise.identity),unit:exercise.unit,
                    ...(x.omittedRecoveryCalibration?{recovery:null,omittedRecoveryCalibration:clone(x.omittedRecoveryCalibration)}:{recovery:summarize(x.recovery)}),productive:summarize(x.productive),
                    targets:clone(exercise.targets.filter(t=>t.kind==='working')),reason:receipt.reason,...(x.ordinaryRecovery?{ordinaryRecovery:true}:{}),...(x.crossPlan?{crossPlan:x.crossPlan}:{}),
                    ...(x.reentryCalibration?{reentryCalibration:clone(x.reentryCalibration)}:{})};
            });
            if(waveRestorationReviews.some(x=>!x))return refused('EXACT_WAVE_RESTORATION_PREVIEW_REQUIRED');
            // Labels are presentation-only; exact identities, sources and
            // targets in the approval object are deliberately unchanged.
            const waveRestorationLabels=Object.fromEntries(waveRestorationReviews.map(x=>{
                const binding=reviewGymBinding(w,x.identity);
                const names=binding.status==='gym_binding_ready'?{gym:binding.gymLabel,equipment:binding.equipmentLabel}:null;
                if(x.crossPlan){
                    const source=w.plans.find(p=>p.id===x.crossPlan.sourcePlanId),destination=w.plans.find(p=>p.id===x.crossPlan.destinationPlanId);
                    return [x.slotId,{...names,sourcePlan:source.preferences?.name??source.name??source.id,
                        destinationPlan:destination.preferences?.name??destination.name??destination.id}];
                }
                return [x.slotId,names];
            }));
            return {status:'workout_start_review',workspaceRevision:w.revision,
                ...(waveRestorationReviews.length?{waveRestorationReviews,waveRestorationLabels}:{}),
                ...(injuryReturnReviews.length?{injuryReturnReviews}:{}),
                request,issuance:clone(r.workspace.activeWorkout.issuance),
                rows:clone(r.workspace.activeWorkout.rows),
                reviews:clone(r.reviews??[]),
                ...(r.workspace.workoutClockAnchor?{clockAnchor:clone(r.workspace.workoutClockAnchor)}:{}),mayAutoApply:false};
        },
        async start(request){return commitScheduledTraining(store,clone(request),'start');},
        async event(request){return commitScheduledTraining(store,clone(request),'event');},
        async reviewActiveEffortReconciliation(request){return reviewActiveEffortReconciliation(await store.read(),clone(request));},
        async acceptActiveEffortReconciliation(request){return commitScheduledTraining(store,clone(request),'active_effort_reconciliation');},
        async feedback(request){return commitScheduledTraining(store,clone(request),'exercise_feedback');},
        async acknowledgeRestAlert(request){return commitScheduledTraining(store,clone(request),'rest_alert_ack');},
        async reviewWorkoutAdvice({workspaceRevision,workoutRevision,slotId,sample}={}){
            const w=await readSaved();
            if(w.revision!==workspaceRevision||w.activeWorkout?.revision!==workoutRevision)
                return refused('WORKOUT_VIEW_STALE');
            const replay=restoreWorkout(w.activeWorkout);
            if(replay.status!=='session_ready')return refused('ACTIVE_WORKOUT_REPLAY_REQUIRED');
            const projection=reviewScheduledWorkoutClock(w,sample);
            if(projection.status!=='workout_clock_ready')return projection;
            const tuning=reviewWorkoutTuning(replay.state,{slotId,expectedRevision:workoutRevision,asOf:projection.logicalNow});
            if(tuning.status!=='workout_tuning_review')return refused(tuning.reason);
            return {status:'workout_advice_ready',workspaceRevision,workoutRevision,slotId,live:tuning.live,rest:tuning.rest};
        },
        async reviewClock(sample){sample=clone(sample);return reviewScheduledWorkoutClock(await readSaved(),sample);},
        async reviewRestAlert(sample,previous){sample=clone(sample);previous=clone(previous);
            return reviewScheduledRestAlert(await readSaved(),sample,previous);},
        async reviewClockRecovery(sample,choice){sample=clone(sample);choice=clone(choice);
            return reviewScheduledClockRecovery(await store.read(),sample,choice);},
        reviewPlates(inventory,target){return reviewPlateLoading(clone(inventory),target);},
        inspectCsvHistoryMapping({csv,exerciseColumn}={}){return inspectCsvHistoryMapping(csv,{exerciseColumn});},
        async reviewCsvHistoryImport(request){return reviewCsvHistoryImport(await store.read(),clone(request));},
        async acceptCsvHistoryImport(args){return commitCsvHistoryImport(store,clone(args));},
        async readCsvHistoryImports(request){return readCsvHistoryImports(await store.read(),clone(request));},
        async readCsvExport({workspaceRevision,scope,asOf,timeZone='UTC'}={}){
            const initial=await store.read();
            if(initial.revision!==workspaceRevision)return refused('CSV_EXPORT_VIEW_STALE');
            const initialFingerprint=await fingerprint(initial);
            let result;
            if(scope==='reference_history')result=await exportReferenceHistoryCsv(initial,{workspaceRevision});
            else if(scope==='body_observations')result=await exportBodyCsv(initial,{workspaceRevision,asOf});
            else if(scope==='verified_workout_history'){
                const workouts=[];
                let offset=0,historyPlans=[],total=null;
                do{
                    const page=await this.readHistory({offset,limit:50,timeZone});
                    if(page.status!=='training_history_ready')return page;
                    if(page.workspaceRevision!==workspaceRevision||total!==null&&page.total!==total||
                        page.total>50000||page.offset!==offset)return refused('CSV_EXPORT_VIEW_STALE_OR_LIMIT');
                    total=page.total;historyPlans=page.historyPlans;workouts.push(...page.workouts);
                    offset+=page.workouts.length;
                    if(page.hasMore&&!page.workouts.length)return refused('CSV_EXPORT_HISTORY_PAGE_INCOMPLETE');
                    if(!page.hasMore)break;
                }while(offset<total);
                if(workouts.length!==total)return refused('CSV_EXPORT_HISTORY_PAGE_INCOMPLETE');
                result=await exportVerifiedHistoryCsv({workspaceRevision,workouts,historyPlans});
            }else return refused('CSV_EXPORT_SCOPE_REQUIRED');
            const after=await store.read();
            return after.revision===workspaceRevision&&await fingerprint(after)===initialFingerprint?result:refused('CSV_EXPORT_VIEW_STALE');
        },
        async reviewFinishedWorkoutRemovalPreflight(request){
            const w=await store.read(),{EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
            const result=await reviewFinishedWorkoutRemovalPreflight(w,catalog,clone(request));
            const after=await store.read();
            return after.revision===w.revision&&await fingerprint(after)===await fingerprint(w)?result:
                refused('REMOVAL_VIEW_STALE');
        },
        async reviewFinishedWorkoutRemoval(request){const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');return reviewFinishedWorkoutRemoval(await store.read(),catalog,clone(request));},
        async acceptFinishedWorkoutRemoval(args){const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');return commitFinishedWorkoutRemoval(store,catalog,clone(args));},
        async readFinishedWorkoutRemovals(request){return readFinishedWorkoutRemovals(await store.read(),clone(request));},
        async reviewFinishedWorkoutRemovalUndo(request){return reviewFinishedWorkoutRemovalUndo(await store.read(),clone(request));},
        async acceptFinishedWorkoutRemovalUndo(args){return commitFinishedWorkoutRemovalUndo(store,clone(args));},
        async readProgramIntegrity({workspaceRevision,asOf}={}){
            const w=await store.read();
            const {EXERCISES:catalog}=await import('../modules/next-engine/exercise-db.js');
            const result=await reviewProgramIntegrity(w,catalog,{workspaceRevision,asOf});
            const after=await store.read();
            return after.revision===workspaceRevision?result:refused('PROGRAM_INTEGRITY_VIEW_STALE_OR_INVALID');
        },
        async reviewOriginalRecovery(revision){return typeof originalRecovery==='function'?originalRecovery(revision):refused('ORIGINAL_RECOVERY_REQUIRES_AUTHORIZED_BROWSER');},
        async exportBackup(password){return createEncryptedWorkspaceBackup(await store.read(),password);},
        async reviewRestore(backup,password){return reviewWorkspaceRestore(await store.read(),backup,password);},
        async restoreBackup(request){return restoreWorkspaceBackup(store,clone(request));},
        async readWorkoutNotes({workoutId,exerciseId=null}={}){
            const w=await store.read();
            const snapshot=w.activeWorkout?.workoutId===workoutId?w.activeWorkout:
                (w.finishedWorkouts??[]).find(s=>s.workoutId===workoutId);
            if(!snapshot)return refused('WORKOUT_NOT_AVAILABLE');
            const replay=restoreWorkout(snapshot);
            if(replay.status!=='session_ready')return replay;
            const state=replay.state;
            const exercises=[...new Set(state.rows.map(r=>r.identity.exerciseId))];
            if(exerciseId!==null&&!exercises.includes(exerciseId))return refused('WORKOUT_EXERCISE_NOT_AVAILABLE');
            const scope=exerciseId===null?{kind:'session',workoutId}:{kind:'exercise',exerciseId};
            const notes=readTrainingNotes(w,scope);
            if(notes.status!=='training_notes_ready')return notes;
            const index=exerciseFeedbackIndex(w.exerciseFeedbackEvents);
            if(index.status!=='feedback_index_ready')return index;
            const performed=state.status==='finished'?[...new Map(state.rows.filter(r=>r.kind==='working'&&r.status==='performed')
                .map(r=>[r.identity.slotId,{slotId:r.identity.slotId,exerciseId:r.identity.exerciseId}])).values()]:[];
            const reports=performed.length&&state.events.some(e=>e.type==='record_manual_amplifier_hold')&&
                JSON.stringify(state)===JSON.stringify(snapshot)&&verifyManualAmplifierDecisionProvenance(w,state)?
                straightSetReports(state,index):[];
            const feedback=performed.map(r=>{
                const report=reports.find(x=>x.slotId===r.slotId);
                return {...r,event:clone(index.latest.get(JSON.stringify([workoutId,r.slotId]))??null),
                    ...(report?{straightSetReport:report}:{})};
            });
            return {status:'workout_notes_ready',workspaceRevision:w.revision,workoutId,exerciseId,scope,exercises,
                notes:notes.notes,feedback,finished:state.status==='finished'};
        },
        async readArchivedNoteInventory(options={}){
            const w=await store.read(),profile=trainingProfileIndex(w.profileEvents);
            if(profile.status!=='training_profile_index_ready')return profile;
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const catalog=[...EXERCISES.map(e=>({id:e.id,name:e.name})),...profile.customExercises.map(e=>({id:e.exerciseId,name:e.name}))];
            const {offset,limit,query,filter}=options;
            const result=await readArchivedExerciseNoteInventory(w,{catalog,offset,limit,query,filter});
            if(result.status!=='archived_note_inventory_ready')return result;
            return {...result,activeWorkout:!!w.activeWorkout,
                targets:catalog.filter(e=>!profile.customExercises.some(x=>x.exerciseId===e.id&&x.archived)).sort((a,b)=>a.name.localeCompare(b.name)),
                rows:result.rows.map(row=>({...row,link:profile.legacyNoteLinks.find(x=>x.sourceExerciseId===row.exerciseId)??null}))};
        },
        async readExerciseNotes({exerciseId}={}){
            const w=await store.read(),profile=trainingProfileIndex(w.profileEvents);
            if(profile.status!=='training_profile_index_ready')return profile;
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            if(!EXERCISES.some(e=>e.id===exerciseId)&&!profile.customExercises.some(e=>e.exerciseId===exerciseId))return refused('NOTE_EXERCISE_UNAVAILABLE');
            const scope={kind:'exercise',exerciseId},notes=readTrainingNotes(w,scope);
            if(notes.status!=='training_notes_ready')return notes;
            const archived=await readArchivedExerciseNotes(w,exerciseId),linked=[];
            for(const link of profile.legacyNoteLinks.filter(x=>x.targetExerciseId===exerciseId)){
                const reference=await readArchivedExerciseNotes(w,link.sourceExerciseId);
                if(reference.status!=='archived_exercise_notes_ready'||!reference.reference||
                    link.sourceFingerprint!==w.legacyLibraryMaterialization?.sourceFingerprint||link.referenceFingerprint!==await fingerprint(reference.reference))
                    return refused('LEGACY_NOTE_LINK_SOURCE_REQUIRED');
                linked.push({...reference.reference,linkEventId:link.eventId});
            }
            return {status:'exercise_notes_ready',workspaceRevision:w.revision,exerciseId,scope,notes:notes.notes,liftNotes:liftNotesView(w,exerciseId),activeWorkout:!!w.activeWorkout,
                linked,archived:archived.status==='archived_exercise_notes_ready'?archived.reference:null,archiveIssue:archived.status!=='archived_exercise_notes_ready'?archived.reason:null};
        },
        async readNotes(scope){return readTrainingNotes(await store.read(),clone(scope));},
        async saveNote(request){return commitTrainingNote(store,clone(request));},
        async readProfileDashboard({asOf,displayUnit}={}){
            const w=await store.read(),profile=readTrainingProfile(w,asOf);
            if(profile.status!=='training_profile_ready')return profile;
            if(displayUnit===undefined)displayUnit=profile.preferredUnit;
            const weight=projectBodyWeightTrend(w,{displayUnit});
            if(weight.status!=='bodyweight_trend_ready')return weight;
            const measurements=[...new Set(profile.bodyMeasurements.map(r=>r.site))].map(site=>
                projectBodyMeasurementTrend(w,{site,displayUnit:profile.bodyMeasurements.find(r=>r.site===site).measurement.unit}));
            if(measurements.some(r=>r.status!=='body_measurement_trend_ready'))return refused('BODY_MEASUREMENT_TREND_UNRESOLVED');
            return {status:'profile_dashboard_ready',workspaceRevision:w.revision,profile,weight,measurements,displayUnit,activeWorkout:!!w.activeWorkout};
        },
        async reviewProfileChange({workspaceRevision,id,at,type,value,previousEventId}={}){
            const w=await store.read();
            // A new custom lift may be made during a workout, to be added to it; the
            // workout keeps its own copy of each lift it holds, so edits wait.
            if(w.revision!==workspaceRevision||w.activeWorkout&&!['exercise_setup','exercise_favorite','exercise_ban','exercise_goal','daily_checkin','block_focus'].includes(type)&&
                !(type==='custom_exercise'&&previousEventId===null))return refused('PROFILE_VIEW_STALE_OR_ACTIVE');
            if(type==='exercise_goal'){
                const performance=reviewScheduledPerformance(w);
                if(performance.status!=='performance_review')return performance;
                if(typeof value?.scope!=='string'||!Object.hasOwn(performance.records,value.scope))return refused('EXACT_GOAL_EQUIPMENT_SCOPE_REQUIRED');
            }
            if(type==='legacy_note_link'){
                if(!value||typeof value.sourceExerciseId!=='string'||Object.keys(value).length!==2||!Object.hasOwn(value,'targetExerciseId'))return refused('INVALID_LEGACY_NOTE_LINK');
                const source=await readArchivedExerciseNotes(w,value.sourceExerciseId);
                if(source.status!=='archived_exercise_notes_ready'||!source.reference)return refused('LEGACY_NOTE_LINK_SOURCE_REQUIRED');
                value={...value,sourceFingerprint:w.legacyLibraryMaterialization?.sourceFingerprint,referenceFingerprint:await fingerprint(source.reference)};
            }
            const request={expectedWorkspaceRevision:workspaceRevision,event:{id,at,type,value:clone(value),previousEventId}};
            const result=await applyProfileEvent(w,request);
            if(result.status!=='profile_event_ready')return result;
            const after=readTrainingProfile(result.workspace,at);
            if(after.status!=='training_profile_ready')return after;
            const proposal={request,after:{settings:after.settings,bodyWeight:after.bodyWeight,bodyWeightSource:after.bodyWeightSource,age:after.age,
                ...(type==='custom_exercise'?{customExercise:after.customExercises.find(x=>x.exerciseId===request.event.value.exerciseId)}:{}),
                ...(type==='exercise_favorite'?{exerciseFavorite:after.exerciseFavorites.find(x=>x.exerciseId===request.event.value.exerciseId)}:{}),
                ...(type==='exercise_setup'?{exerciseSetup:after.exerciseSetups.find(x=>x.exerciseId===request.event.value.exerciseId)}:{}),
                ...(type==='daily_checkin'?{dailyCheckIn:after.dailyCheckIns.find(x=>x.date===request.event.value.date)}:{}),
                ...(type==='block_focus'?{blockFocus:after.blockFocus.find(x=>x.planId===request.event.value.planId)??null}:{}),
                ...(type==='legacy_note_link'?{legacyNoteLink:after.legacyNoteLinks.find(x=>x.sourceExerciseId===request.event.value.sourceExerciseId)}:{})}};
            return {status:'profile_change_review',proposal,approvalFingerprint:await fingerprint(proposal)};
        },
        async readTrainingProfile(asOf){return readTrainingProfile(await store.read(),asOf);},
        async saveProfileEvent(request){return commitProfileEvent(store,clone(request));},
        async bodyWeightTrend(options){return projectBodyWeightTrend(await store.read(),clone(options));},
        async bodyMeasurementTrend(options){return projectBodyMeasurementTrend(await store.read(),clone(options));},
        async historicalBodyWeight(request){return reviewHistoricalBodyWeight(await store.read(),clone(request));},
        async savedStrengthStandards(request){
            const w=await store.read(),r=savedStrengthOptions(w,clone(request));
            if(r.status!=='saved_strength_options_ready')return r;
            const performance=reviewScheduledPerformance(w,{includeStrengthEvidence:true,requireExactHistory:true});
            if(performance.status!=='performance_review')return performance;
            if(performance.strengthEvidence.some(e=>e.completedAt>request.asOf))return refused('STRENGTH_PROFILE_TIME_PRECEDES_HISTORY');
            const view=projectStrengthStandards(performance,r.options);
            return {...view,profileProvenance:r.provenance};
        },
        async savedStrengthAttribution(request,historical){
            const w=await store.read(),r=savedStrengthOptions(w,clone(request));
            if(r.status!=='saved_strength_options_ready')return r;
            if(historical?.at>=request.asOf)return refused('HISTORICAL_SCORE_MUST_PRECEDE_CURRENT_PROFILE');
            const weight=reviewHistoricalBodyWeight(w,clone(historical));
            if(weight.status!=='historical_bodyweight_ready')return weight;
            const performance=reviewScheduledPerformance(w,{includeStrengthEvidence:true,requireExactHistory:true});
            if(performance.status!=='performance_review')return performance;
            if(performance.strengthEvidence.some(e=>e.completedAt>request.asOf))return refused('STRENGTH_PROFILE_TIME_PRECEDES_HISTORY');
            const view=projectStrengthScoreAttribution(performance,r.options,{at:weight.at,bodyWeight:weight.bodyWeight});
            return {...view,profileProvenance:r.provenance,historicalWeightProvenance:weight};
        },
        async strengthStandardsTrend(options){return projectStrengthStandardsTrend(reviewScheduledPerformance(await store.read(),{includeStrengthEvidence:true,requireExactHistory:true}),clone(options));},
        async strengthScoreAttribution(options,historical){return projectStrengthScoreAttribution(reviewScheduledPerformance(await store.read(),{includeStrengthEvidence:true,requireExactHistory:true}),clone(options),clone(historical));},
        async strengthStandards(options){return projectStrengthStandards(reviewScheduledPerformance(await store.read(),{includeStrengthEvidence:true,requireExactHistory:true}),clone(options));},
        async exportSharedWeek({planId,weekId,title}={}){
            const w=await store.read();return exportSharedWeek(w.plans.find(p=>p.id===planId),weekId,title);
        },
        async exportSharedCycle({planId,title,includeSpecialized=false}={}){
            const w=await store.read();return exportSharedCycle(w.plans.find(p=>p.id===planId),title,{includeSpecialized});
        },
        async decodeSharedCycle(code){return decodeSharedCycle(code);},
        async decodeSharedWeek(code){return typeof code==='string'&&/^\s*PI2-/i.test(code)?decodeLegacySharedWeek(code):decodeSharedWeek(code);},
        async strengthProfile(options){options=clone(options);return projectStrengthProfile(reviewScheduledPerformance(await store.read()),options);},
        async strengthClub(options){return reviewStrengthClub((await store.read()).finishedWorkouts??[],clone(options));},
        async achievements(options){
            const w=await store.read(),finished=w.finishedWorkouts??[],ids=new Set(finished.map(s=>s.workoutId));
            const unmatched=new Set((w.coachingReceipts??[]).filter(r=>!ids.has(r.workoutId)).map(r=>r.workoutId));
            // Imported raw history is not independently replayable yet.
            // Do not present a partial board as the user's complete lifetime level.
            const reference=referenceOnlyHistoryCoverage(w);
            if(reference.rawRecords===null)return refused('RAW_HISTORY_COVERAGE_UNRESOLVED');
            return reviewAchievements(finished,{...clone(options),unmatchedHistoryCount:unmatched.size+reference.rawRecords,
                archivedHistoryCount:reference.archivedRecords});
        },
        async readLiveAdditionOptions(request){return readScheduledLiveAdditionOptions(await store.read(),clone(request));},
        async reviewLiveSubstitutionUndo({expectedWorkspaceRevision,expectedRevision,sourceSlotId}={}){
            const w=await store.read(),restored=restoreWorkout(w.activeWorkout);
            if(w.revision!==expectedWorkspaceRevision||restored.status!=='session_ready'||restored.state.revision!==expectedRevision)return refused('WORKOUT_VIEW_STALE');
            return reviewLiveSubstitutionUndo(restored.state,sourceSlotId);
        },
        async readLiveSubstitutionOptions(request){return readScheduledLiveSubstitutionOptions(await store.read(),clone(request));},
        async reviewLiveSubstitution(request){return reviewScheduledLiveSubstitution(await store.read(),clone(request));},
        async reviewLiveExerciseAddition(request){return reviewScheduledLiveExerciseAddition(await store.read(),clone(request));},
        async reviewLiveSetAddition(request){return reviewScheduledLiveSetAddition(await store.read(),clone(request));},
        async reviewManualAmplifier(request){return reviewScheduledManualAmplifier(await store.read(),clone(request));},
        async reviewEquipmentSwitchUndo(request){return reviewScheduledEquipmentSwitchUndo(await store.read(),clone(request));},
        async reviewEquipmentSwitch(request){return reviewScheduledEquipmentSwitch(await store.read(),clone(request));},
        async readGyms(){const w=await store.read(),r=readGymRegistry(w);if(r.status!=='gym_registry_ready')return r;
            const profile=trainingProfileIndex(w.profileEvents);
            if(profile.status!=='training_profile_index_ready')return profile;
            return {...r,preferredUnit:profile.preferredUnit,preferredUnitEventId:profile.preferredUnitEventId,customMovements:(liveCustomExerciseSnapshots(w,{includeIndependent:true})??[]).map(s=>({id:s.entry.id,name:s.entry.name})),
                customMovementNames:profile.customExercises.map(d=>({id:d.exerciseId,name:d.name,archived:d.archived}))};},
        async readPlanGymCoverage(request={}){
            request=clone(request);
            const w=await store.read(),source=await fingerprint(w);
            const result=reviewPlanGymCoverage(w,request);
            if(await fingerprint(await store.read())!==source)return refused('PLAN_GYM_COVERAGE_SOURCE_CHANGED');
            return result;
        },
        async reviewGyms(request){return reviewGymRegistryUpdate(await store.read(),clone(request));},
        async saveGyms(args){return commitGymRegistryUpdate(store,clone(args));},
        async reviewGymBinding(request){return reviewGymBinding(await store.read(),clone(request));},
        // Every lift of a workout from one read of the saved data: a read copies
        // all of it, and one per lift was most of the time Start took.
        async reviewWorkoutBindings(requests,unit){
            const w=await store.read(),out=[];
            for(const request of clone(requests)){
                let r=reviewGymBinding(w,request);
                if(WITHOUT_GYM.has(r.reason))r=reviewUnconfiguredWorkoutBinding(w,{...request,unit});
                out.push(clone(r));
            }
            return out;
        },
        async reviewUnconfiguredWorkoutBinding(request){return reviewUnconfiguredWorkoutBinding(await store.read(),clone(request));},
        async reviewStagedCalibration(request){return reviewStagedLegacyCalibration(await store.read(),clone(request));},
        async acceptStagedCalibration(request,review,approval){return acceptStagedLegacyCalibration(await store.read(),clone(request),clone(review),clone(approval));},
        async readInjuryDashboard(){
            const w=await store.read(),journal=readInjuryJournal(w);
            if(journal.status!=='injury_journal_ready')return journal;
            const latest=new Map(journal.history.map(e=>[e.injuryId,e]));
            // Keep the existing current-event reports contract. A resolved
            // injury has a null latest report, but its validated last report
            // remains available for description and an explicit reopen.
            const grouped=new Map();
            for(const e of journal.history){
                const list=grouped.get(e.injuryId)??[];list.push(e);grouped.set(e.injuryId,list);
            }
            const injuryHistory=[...latest.values()].filter(e=>e.action!=='remove').reverse().map(e=>{
                const history=grouped.get(e.injuryId),last=history.findLast(x=>x.action==='report');
                return {injuryId:e.injuryId,latestEventId:e.id,state:e.action==='resolve'?'resolved':'active',
                    lastReport:structuredClone(last.report),lastReportEventId:last.id,history:structuredClone(history)};
            });
            const restrictions=w.activeWorkout?reviewCatalogInjuryRestrictions(w):null;
            const undoOperationId=latestUndoableInjuryAdjustment(w);
            return {status:'injury_dashboard_ready',workspaceRevision:w.revision,
                reports:[...latest.values()].filter(e=>e.action!=='remove').reverse(),active:journal.active,injuryHistory,
                restrictions,undoOperationId,undoLoadOperationId:latestUndoableInjuryLoadAdjustment(w),activeWorkout:!!w.activeWorkout};
        },
        async reviewInjuryChange({workspaceRevision,event}={}){
            const w=await store.read();
            if(w.revision!==workspaceRevision)return refused('INJURY_VIEW_STALE');
            const request={expectedWorkspaceRevision:workspaceRevision,event:clone(event)};
            const result=await applyInjuryEvent(w,request);
            if(result.status!=='injury_event_ready')return result;
            const after=readInjuryJournal(result.workspace);
            const restrictions=w.activeWorkout?reviewCatalogInjuryRestrictions(result.workspace):null;
            const proposal={request,active:after.active,restrictions};
            return {status:'injury_change_review',proposal,approvalFingerprint:await fingerprint(proposal)};
        },
        async readInjuries(){return readInjuryJournal(await store.read());},
        async reviewLegacyInjuries(request){return reviewLegacyInjuryImport(await store.read(),clone(request));},
        async importLegacyInjuries(args){return commitLegacyInjuryImport(store,clone(args));},
        async saveInjury(request){return commitInjuryEvent(store,clone(request));},
        async reviewCatalogInjuryRestrictions(){return reviewCatalogInjuryRestrictions(await store.read());},
        async reviewCatalogInjuryAdjustment(request){return reviewCatalogInjuryAdjustment(await store.read(),clone(request));},
        async applyCatalogInjuryAdjustment(args){return commitCatalogInjuryAdjustment(store,clone(args));},
        async reviewInjuryRestrictions(parts){return reviewInjuryRestrictions(await store.read(),clone(parts));},
        async reviewInjuryAdjustment(request,parts){return reviewInjuryAdjustment(await store.read(),clone(request),clone(parts));},
        async applyInjuryAdjustment(args){return commitInjuryAdjustment(store,clone(args));},
        async reviewPerformance(){return reviewScheduledPerformance(await store.read());},
        async reviewReceiptRepair(workoutId){return reviewFinishedReceiptRepair(await store.read(),workoutId);},
        async repairReceipts(request){return commitScheduledTraining(store,clone(request),'history_receipt_repair');}
    });
}
