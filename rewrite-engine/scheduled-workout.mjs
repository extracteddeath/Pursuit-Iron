import {flexibleCurlStart,recoveryClock} from './timed-calendar.mjs';
import {reservedRemovedWorkoutIds} from './finished-workout-removal-journal.mjs';
import {verifiedPercentageLateEntry,verifiedUnissuedFirstWeekSlot,verifySameWorkoutPercentageBasis,verifyInitialPercentageReplacementSource} from './percentage-omission.mjs';
export {verifySameWorkoutPercentageBasis} from './percentage-omission.mjs';
import {deferredPercentageTargets,sameWorkoutPercentageReview,discoveryPolicy} from './same-workout-percentage.mjs';
import {reviewExerciseAlternatives,canReplaceRecordedSwap,withLoading} from './exercise-alternatives.mjs';
import {validUnconfiguredWorkoutBinding,isUnconfiguredWorkoutIdentity,UNCONFIGURED_GYM_ID,unconfiguredDefaultGymId,validLogicalReplacementStock,unconfiguredWorkoutBinding} from './manual-workout-context.mjs';
import {reviewClockTrainingHistory,constrainClockStrengthProgression} from './clock-training-evidence.mjs';
import {captureWorkoutClock,projectWorkoutClock,reviewWorkoutClockRecovery,reviewRestAlert,reconcileRestAlert,acknowledgeRestAlert} from './workout-clock.mjs';
import {validAmplifierHistory} from './amplifier-history.mjs';
import {reviewInterruptionReturn} from './interruption-return.mjs';
import {percentageBasisHistory} from './percentage-recalibration.mjs';
import {requiresSupplementalBasis} from './supplemental-basis.mjs';
import {texasSlots} from './texas-progression.mjs';
import {findTrainingMaxBasis,validTrainingMaxRegistry} from './training-max.mjs';
import {reviewProtocolLoads} from './percentage-prescription.mjs';
import {reviewPeakEvent,validPeakEvent} from './peak-event.mjs';
import {reviewSharedStrength,constrainSharedStrength} from './shared-strength.mjs';
import {reviewInjuryReturnLoad,verifyIssuedInjuryReturnSource} from './injury-return.mjs';
import {reviewTemporaryLoads,temporaryReturnHistory} from './temporary-load.mjs';
import {reviewSessionReadiness,readinessCheckIn,readinessModeFor} from './session-readiness.mjs';
import {reviewStrengthEvidence,constrainStrengthIncrease} from './strength-evidence.mjs';
import {reviewBoundaryLoads,reviewProductiveReentryCalibration,reviewOmittedProductiveCalibration} from './boundary-load.mjs';
import {validTemporaryRecoveryRoster} from './continuous-policy.mjs';
import {validAccessoryRecoveryWeek,reviewAccessoryRecoveryBoundary,reviewPostPeakStrengthBoundary,reviewCrossPlanPeakBoundary} from './accessory-recovery.mjs';
import {reviewTopBackoff} from './strength-scheme.mjs';
import {reviewWarmups,warmupSetupSeconds,firstExposureWarmups} from './warmup-policy.mjs';
import {reviewShortSession} from './short-session.mjs';
import {calendarToday,initializeCalendar,validateCalendar,scheduleMode,dayNumber} from './training-calendar.mjs';
import {validatePlanHistory,planWeekHistory} from './continuous-history.mjs';
import {reviewProgression} from './double-progression.mjs';
import {constrainAmplifierProgression,reviewAutomaticAmplifierHold,reviewManualAmplifierLineage,verifyManualAmplifierDecisionProvenance,verifyIssuedAmplifierDecisionProvenance} from './amplifier-progression.mjs';
import {reviewManualPrescriptionIssuance} from './manual-prescription-issuance.mjs';
import {reviewLegacyAdvancedIssuance,reviewLegacyAdvancedExit} from './legacy-advanced-progression.mjs';
import {compileReviewedLegacyPercentage} from './legacy-percentage-issuance-contract.mjs';
import {resolveLoadInventory,loadHundredths,validDeferredInventory,confirmDeferredInventory} from './load-inventory.mjs';
import {compileTechnique} from './technique-policy.mjs';
import {reviewManualAmplifier,reviewManualAmplifierHold} from './technique-runtime.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts,validFreestyleIssuance,freestyleStockInventory,freestyleDeferredConvention,validFreestyleManualStock,reviewManualWarmupChange,reviewLiveSequence,reviewLiveExerciseAddition,reviewLiveSubstitution,compatibleLiveSubstitution,reviewLiveSubstitutionSource,swapRole,activeLiveSubstitutionReviews,reviewLiveRosterOmission,reviewLiveSetAddition,hasManualAmplifierHold,workoutExercises,workoutExerciseBySlot,substitutedActiveSeconds,reviewRemainingWorkingLoad,reviewAverageWorkingDrafts} from './session-runtime.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {sessionWithOwnLifts,ownLiftCatalog,ownCustomSnapshots,isOwnLiftSlot} from './own-lifts.mjs';
import {independentExerciseFitsGym} from './independent-exercise-definition.mjs';
import {liveCustomExerciseSnapshots,mergeHistoricalCustomCatalog,planCustomCatalog,validPlannedCustomRows,freestyleCatalogEntry,independentAuthoredRotationHistory} from './custom-exercise-catalog.mjs';
import {reviewFinishedPerformance,createStrictFinishedPerformanceReader,reviewPRNotifications,referenceOnlyHistoryCoverage} from './performance-records.mjs';
import {applyExerciseFeedback} from './exercise-feedback.mjs';
import {selectCoachPhase} from './coach-phase.mjs';
import {assessContinuousCoaching,reviewRecoveryExit} from './coach-assessment.mjs';
import {fingerprint,auditFixedSwapWeek,weekWithEdits} from './plan-operations.mjs';
import {sessionWithWeekEdits} from './week-swaps.mjs';
import {verifyCoachingDecisionLineage} from './plan-transactions.mjs';
import {visitPrescription} from './prescription-policy.mjs';
import {readInjuryJournal} from './injury-journal.mjs';
import {injuryAmplifierHold} from './injury-parts.mjs';
import {reviewUnstartedEquipmentSwitch,reviewEquipmentSwitchUndo,equipmentAssignmentProjection} from './equipment-switch.mjs';
import {reviewGymBinding,readGymRegistry,reviewUnconfiguredWorkoutBinding} from './gym-registry.mjs';
import {validateGymBindings} from './gym-registry.mjs';
import {copyWorkspace,copyHistory,keepWorkspace} from './history-sharing.mjs';

const fail=(reason,detail=null)=>({status:'training_unresolved',reason,detail});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const resolved=e=>e.status==='completed'||e.status==='skipped';
const validWorkspace=w=>w&&int(w.revision,0,Number.MAX_SAFE_INTEGER-1)&&Array.isArray(w.plans)&&
    Array.isArray(w.coachingReceipts??[])&&Array.isArray(w.finishedWorkouts??[])&&
    new Set(w.plans.map(p=>p.id)).size===w.plans.length;
const planFor=(w,id)=>w.plans.find(p=>p.id===id);
const nextState=(w,plan)=>({...copyWorkspace(w),revision:w.revision+1,
    plans:w.plans.map(p=>p.id===plan.id?plan:structuredClone(p))});
const ready=(workspace,reason,extra={})=>({status:'training_ready',reason,workspace,...extra});
const owned=p=>p.owner==='manual'||Object.values(p.ownership??{}).includes('user');
// A lift with no history finds its weight from the rep and RIR target, whoever
// chose its method, sets or rest. Only a prescription that carries its own
// manual targets is left out: those are the lifter's numbers, not ours.
// A protected (lifter-authored) lift protects its dose, not a guessed load.
const manualTargets=p=>p.owner==='manual';
// Refusals that mean "the last visits don't give a weight", never bad data,
// pain, an injury, a missing training max or a choice only the athlete makes.
const FIND_LOAD_REASONS=new Set(['CALIBRATION_REQUIRED','NO_PERFORMED_WORK','INCOMPLETE_RECEIPT','FIRST_EXPOSURE_NO_ACTUAL_LOAD','FIRST_EXPOSURE_BASELINE_REVIEW_REQUIRED',
    'COMPLETE_BOUNDARY_EXPOSURE_REQUIRED','FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED','FULL_EXPOSURE_REDUCED_DOSE_CAPACITY_TRANSFER_REQUIRED',
    'CHANGED_PRESCRIPTION_CALIBRATION_REQUIRED','CHANGED_PRESCRIPTION_CAPACITY_REVIEW_REQUIRED','CHANGED_STRENGTH_CURVE_REVIEW_REQUIRED',
    'CHANGED_STRENGTH_SCHEME_BASIS_REVIEW_REQUIRED','SHORT_EXPOSURE_CHANGED_CAPACITY_REVIEW_REQUIRED','SHORT_EXPOSURE_CHANGED_CONTEXT_REVIEW_REQUIRED',
    'SHORT_EXPOSURE_CHANGED_POSITION_REVIEW_REQUIRED','BOUNDARY_LOAD_REQUIRES_CALIBRATION','BOUNDARY_BACKOFF_UNAVAILABLE',
    'COMPLETE_COMPARABLE_STRENGTH_EXPOSURE_REQUIRED','TOP_SET_CAPACITY_REVIEW_REQUIRED','BACKOFF_LOAD_UNAVAILABLE','BACKOFF_DECREASE_REVIEW_REQUIRED',
    'TIME_LIMITED_STRENGTH_CAPACITY_REVIEW_REQUIRED','CHANGED_STRENGTH_EFFORT_CAPACITY_REVIEW_REQUIRED','APPROVED_TOP_SET_BASIS_REQUIRED',
    'VERIFIED_LOAD_NOT_AVAILABLE','POSITION_CALIBRATION_REQUIRED','INCOMPLETE_REP_BRIDGE_REVIEW_REQUIRED','MIXED_EQUIPMENT_EXPOSURE_REQUIRES_REVIEW',
    'PARTIAL_SUBSTITUTION_CONTEXT_REVIEW_REQUIRED','PARTIAL_SUBSTITUTION_LOAD_REVIEW_REQUIRED','PERCENTAGE_TRANSITION_REVIEW_REQUIRED','TEMPORARY_RETURN_REVIEW_REQUIRED',
    'SHORT_EXPOSURE_BRIDGE_REVIEW_REQUIRED','SHORT_EXPOSURE_CONTEXT_CHANGED','SHORT_EXPOSURE_LOAD_UNAVAILABLE','SHORT_EXPOSURE_MIXED_LOAD_REVIEW_REQUIRED',
    'SHORT_EXPOSURE_OMITTED_TARGET_REVIEW_REQUIRED','SHORT_EXPOSURE_REVIEW_REQUIRED','SHORT_EXPOSURE_STRENGTH_REVIEW_REQUIRED',
    'BODYWEIGHT_BOUNDARY_CAPACITY_REVIEW_REQUIRED','TAPER_REQUIRES_PRODUCTIVE_HISTORY','APPROVED_RECOVERY_LOAD_REQUIRED',
    // A deload done harder than planned can't show the earlier loads are ready to come back.
    'REVIEWED_PRODUCTIVE_RESTORATION_REQUIRED']);
// Pain, an interruption or a technique flag on the lift's last visit still goes to review.
function latestVisitFlagged(history,identity,unit){
    const latest=history.filter(h=>h?.unit===unit&&Object.keys(identity).every(k=>h.identity?.[k]===identity[k])).sort((a,b)=>b.completedAt-a.completedAt)[0];
    return !!latest?.sets?.some(r=>r.pain||r.interrupted||r.techniqueBreakdown||r.nonComparable);
}
export const loadCanBeFoundInWorkout=reviewed=>reviewed?.status!=='progression_review'&&FIND_LOAD_REASONS.has(reviewed?.reason);
function loadContext(week,e){
    const p=e.prescription;
    return {phase:week.accessoryRecoverySlotIds?.includes(e.slotId)?'recovery':week.phase,method:p.progressionMethod,sets:e.sets,reps:[...p.reps],rir:p.rir,
        ...(p.repFlex?{repFlex:structuredClone(p.repFlex)}:{}),
        ...(p.straightCurve?{straightCurve:structuredClone(p.straightCurve)}:{})};
}

// A standing-consent reduction may authorize conservative loading only
// for the exact adjacent, replayed productive exposures it was based on.
// A journal receipt alone is not workout evidence. Recheck the full
// two-week window and the exact changed row at each issuance.
function automaticMinorReductionAuthority(workspace,plan,week,previous,session,exercise){
    const equalRows=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const decision=week.coachRecoveryDecision,history=planWeekHistory(plan),i=history.findIndex(w=>w.id===week.id),
        evidence=history.slice(i-2,i),journal=workspace.operationJournal??[];
    if(i<2||week.weekInBlock!==1||decision?.policyVersion!=='coach-recovery-decision-v1'||
        decision.action!=='review_volume_reduction'||decision.sourceWeekId!==previous?.id||
        decision.fromPhase!==week.phase||decision.nextPhase!==week.phase||
        week.phase!=='hypertrophy_accumulation'||!verifyCoachingDecisionLineage(workspace)||
        !equalRows(decision.evidenceWeekIds,evidence.map(w=>w.id))||
        evidence.some(w=>w.status!=='completed'||w.phase!==week.phase||w.audit?.status!=='pass'))
        return null;
    const commits=journal.filter(r=>r.kind==='commit'&&r.planId===plan.id&&
        r.decision?.automaticMinorAdjustment?.blockId===week.blockId);
    const commit=commits[0],authority=commit?.decision?.automaticMinorAdjustment;
    if(commits.length!==1||authority.sourceWeekId!==previous.id||authority.asOf!==decision.asOf||
        journal.some(r=>r.kind==='undo'&&r.commitId===commit.id)||commit.workspaceRevision>workspace.revision||
        commit.decision.resultPlanRevision>plan.revision||previous.sessions.length!==week.sessions.length)
        return null;
    const old=previous.sessions.find(d=>d.dayId===session.dayId)?.exercises.find(e=>e.slotId===exercise.slotId);
    if(!old||old.sets!==exercise.sets+1||exercise.sets<2||old.prescription.role!=='hypertrophy_isolation'||
        !equalRows({...old,sets:exercise.sets},exercise))return null;
    for(const w of evidence)for(const day of w.sessions){
        const entries=plan.calendar?.entries.filter(e=>e.weekId===w.id&&e.dayId===day.dayId)??[];
        const entry=entries[0],saved=(workspace.finishedWorkouts??[]).filter(s=>s.workoutId===entry?.workoutId);
        if(entries.length!==1||entry.status!=='completed'||saved.length!==1)return null;
        const replay=restoreWorkout(saved[0]);
        if(replay.status!=='session_ready'||!equalRows(replay.state,saved[0])||replay.state.status!=='finished'||
            replay.state.issuance.planId!==plan.id||replay.state.issuance.weekId!==w.id||
            replay.state.issuance.dayId!==day.dayId||replay.state.issuance.shortSession||
            replay.state.issuance.temporarySession||replay.state.issuance.interruptionReturn||
            !equalRows(replay.state.issuance.executionGroups??[],day.executionGroups??[]))return null;
        const projected=workoutReceipts(replay.state),stored=(workspace.coachingReceipts??[]).filter(r=>r.workoutId===entry.workoutId);
        if(projected.status!=='receipts_ready'||projected.receipts.length!==day.exercises.length||
            stored.length!==projected.receipts.length||projected.receipts.some(r=>!stored.some(s=>equalRows(s,r))||
                r.sets.some(t=>t.status!=='performed'||t.pain||t.interrupted||t.techniqueBreakdown||t.nonComparable)))return null;
    }
    const prefix={...plan,weeks:history.slice(0,i),archivedBlocks:[]};
    const assessment=assessContinuousCoaching({plan:prefix,receipts:workspace.coachingReceipts,finishedWorkouts:workspace.finishedWorkouts,asOf:decision.asOf});
    if(assessment.status!=='coach_assessment_ready'||assessment.evidence.length!==2||
        !assessment.evidence.every(e=>e.planned===e.performed&&e.planned===e.comparable&&
            e.signals.some(s=>s.slotId===exercise.slotId&&s.hardMisses>0))||
        assessment.reason!=='REPEATED_BROAD_HARD_MISSES')return null;
    return {operationId:commit.id,consentOperationId:authority.consentOperationId,sourceWeekId:previous.id};
}

// Index saved workout projections once per issuance. Only matching recent
// identities are replayed; a valid legacy receipt without an event stream
// keeps its existing explicit migration policy. A known missing/corrupt
// projection must never become a reason to progress from older actuals.
// Calibration-only abandoned attempts are real auxiliary history, not
// working exposures. Exclude them from progression only after exact replay
// and reconciliation, not just because a saved flag claims abandonment.
function verifiedAbandonedCalibration(workspace,snapshot){
    if(!snapshot?.abandonedPercentageDiscovery||!snapshot.events?.some(e=>e.type==='abandon_percentage_discovery')||
        workspace.plans.some(p=>(p.trainingMaxBases??[]).some(b=>b.discovery?.workoutId===snapshot.workoutId)))return false;
    const replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||JSON.stringify(replay.state)!==JSON.stringify(snapshot))return false;
    const receipts=workoutReceipts(replay.state);
    return receipts.status==='receipts_ready'&&!receipts.receipts.length&&!receipts.extensionReceipts.length&&
        !(workspace.coachingReceipts??[]).some(r=>r.workoutId===snapshot.workoutId)&&
        !(workspace.extensionReceipts??[]).some(r=>r.workoutId===snapshot.workoutId)&&
        JSON.stringify(receipts.warmupReceipts)===JSON.stringify((workspace.warmupReceipts??[]).filter(r=>r.workoutId===snapshot.workoutId));
}
function knownProgressionEvidence(workspace,asOf){
    const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
    const scope=(identity,unit)=>JSON.stringify([...fields.map(k=>identity?.[k]),unit]);
    const latest=new Map(),byWorkout=new Map(),stored=new Map(),replays=new Map();
    for(const snapshot of workspace.finishedWorkouts??[]){
        const group=byWorkout.get(snapshot.workoutId)??[];
        group.push(snapshot);byWorkout.set(snapshot.workoutId,group);
    }
    for(const snapshot of workspace.finishedWorkouts??[]){
        if(!Number.isSafeInteger(snapshot.finishedAt)||snapshot.finishedAt>asOf)continue;
        if(byWorkout.get(snapshot.workoutId)?.length===1&&verifiedAbandonedCalibration(workspace,snapshot))continue;
        const hasSwitch=snapshot.events?.some(e=>e.type==='switch_equipment');
        // An exactly replayed, entirely replaced slot is not a missing
        // receipt. Never trust a snapshot's omission flags alone.
        const hasReplacement=snapshot.events?.some(e=>e.type==='replace_live_exercise');
        const replacementReplay=hasReplacement?restoreWorkout(snapshot):null;
        const replaced=replacementReplay?.status==='session_ready'&&replacementReplay.state.status==='finished'&&
            JSON.stringify(replacementReplay.state)===JSON.stringify(snapshot)?replacementReplay.state:null;
        for(const ex of snapshot.issuance?.exercises??[]){
            if(replaced){
                const rows=replaced.rows.filter(r=>r.identity.slotId===ex.identity.slotId&&r.kind==='working');
                if(rows.length&&rows.every(r=>r.liveSubstituted===true&&r.status==='skipped'&&r.actual===null)&&
                    !((workspace.coachingReceipts??[]).some(r=>r.workoutId===snapshot.workoutId&&r.identity.slotId===ex.identity.slotId)))continue;
            }
            const projection=hasSwitch?equipmentAssignmentProjection(snapshot.issuance,snapshot.events,ex.identity.slotId):null;
            // Use the final row assignments rather than the union of
            // all proposed machines; unused or undone scopes have no exposure.
            const scopes=new Set((projection?[...projection.values()].filter(r=>r.target.kind==='working').map(r=>r.identity):[ex.identity]).map(i=>scope(i,ex.unit)));
            for(const k of scopes){
                const prior=latest.get(k);
                if(!prior||snapshot.finishedAt>prior.finishedAt)latest.set(k,{snapshot,finishedAt:snapshot.finishedAt,ambiguous:false});
                else if(snapshot.finishedAt===prior.finishedAt)prior.ambiguous=true;
            }
        }
    }
    for(const r of workspace.coachingReceipts??[]){
        const group=stored.get(r.receiptId)??[];
        group.push(r);stored.set(r.receiptId,group);
    }
    function compare(snapshot,identity,unit){
        if(byWorkout.get(snapshot.workoutId)?.length!==1)return 'AMBIGUOUS_KNOWN_WORKOUT';
        if(!replays.has(snapshot.workoutId)){
            const replay=restoreWorkout(snapshot);
            replays.set(snapshot.workoutId,replay.status==='session_ready'&&replay.state.status==='finished'&&
                replay.state.finishedAt===snapshot.finishedAt?
                workoutReceipts(replay.state):null);
        }
        const derived=replays.get(snapshot.workoutId);
        if(derived?.status!=='receipts_ready')return 'KNOWN_WORKOUT_REPLAY_REQUIRED';
        if(snapshot.issuance?.exercises?.some(e=>e.injuryReturn&&e.identity.slotId===identity.slotId&&
            !verifyIssuedInjuryReturnSource(workspace,snapshot,e)))return 'INJURY_RETURN_SOURCE_RECONCILIATION_REQUIRED';
        const slotReceipts=derived.receipts.filter(r=>r.identity.slotId===identity.slotId);
        const receipt=slotReceipts.find(r=>scope(r.identity,r.unit)===scope(identity,unit));
        if(!receipt||slotReceipts.some(r=>{const rows=stored.get(r.receiptId)??[];
            return rows.length!==1||JSON.stringify(rows[0])!==JSON.stringify(r);}))
            return 'KNOWN_WORKOUT_RECEIPT_REPAIR_REQUIRED';
        return null;
    }
    return (identity,unit,referenceId)=>{
        const known=latest.get(scope(identity,unit));
        if(known?.ambiguous)return 'AMBIGUOUS_KNOWN_WORKOUT';
        const problem=known&&compare(known.snapshot,identity,unit);
        if(problem)return problem;
        // A phase/return authority may explicitly select an older receipt.
        // If that receipt has a known event stream, verify it as well.
        if(referenceId!==undefined&&referenceId!==null){
            const rows=stored.get(referenceId)??[];
            if(rows.length>1)return 'AMBIGUOUS_KNOWN_RECEIPT';
            const sources=rows.length===1?byWorkout.get(rows[0].workoutId):null;
            if(sources?.length)return compare(sources[0],identity,unit);
        }
        return null;
    };
}

// A verified issue is generated from the exact current planned session,
// not a second program generation or an arbitrary UI-provided roster.
// Equipment binding and calibration are explicit adapter inputs. Named
// percentage/wave and manual-owned targets require dedicated authorities.
// First unscheduled authority slice. This returns an exact reviewed runtime
// candidate, never writes an active session or invents a calendar entry.
// Only registered physical stock and explicitly authored ordinary targets
// are allowed. The later durable lifecycle must use this same issuer.
function freestyleReviewedBinding(workspace,identity,manualInventory){
    const source=reviewGymBinding(workspace,identity);
    if(manualInventory===undefined)return source;
    if(source.status!=='gym_binding_deferred')return fail('VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN');
    const convention=freestyleDeferredConvention(identity.exerciseId,source.binding.inventory);
    if(!convention)return fail('FREESTYLE_DEFERRED_STOCK_SCOPE_REFUSED');
    const b=reviewGymBinding(workspace,{...identity,manualInventory,loadingConvention:convention});
    if(b.status!=='gym_binding_ready')return b;
    const registry=readGymRegistry(workspace),gym=registry.registry?.gyms.find(g=>g.id===identity.gymId);
    if(!gym)return fail('FREESTYLE_EXACT_STOCK_REQUIRED');
    const limit=({machine_stack:'machine',cable_stack:'machine',dumbbell_per_hand:'dumbbell'})[convention];
    const manualStock={accepted:true,registryRevision:b.registryRevision,stockId:b.stockId,source:structuredClone(source.binding.inventory),
        limits:gym.stocks.map(s=>s.inventory).filter(i=>validDeferredInventory(i)&&i.scope==='limit:'+limit)};
    if(!validFreestyleManualStock(identity.exerciseId,{inventory:b.binding.inventory,manualStock},manualInventory))return fail('FREESTYLE_MANUAL_STOCK_INVALID');
    return {...b,manualStock};
}
function freestyleStockForSlot(state,slotId){
    return state.issuance.freestyle.inventory.find(x=>x.slotId===slotId)??workoutExerciseBySlot(state,slotId);
}
function compileFreestyleChoices(workspace,choices){
    if(!Array.isArray(choices)||!int(choices.length,1,30))
        return fail('FREESTYLE_EXERCISES_REQUIRED');
    const journal=readInjuryJournal(workspace);
    if(journal.status!=='injury_journal_ready'||journal.active.length)
        return fail('FREESTYLE_INJURY_REVIEW_REQUIRED');
    const exercises=[],inventory=[],slots=new Set(),gymIds=new Set();
    for(const q of choices){
        if(!q||!['attachmentId,equipmentInstanceId,exerciseId,gymId,slotId,targets','attachmentId,equipmentInstanceId,exerciseId,gymId,manualInventory,slotId,targets'].includes(Object.keys(q).sort().join(','))||
            !['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>key(q[k]))||
            slots.has(q.slotId)||!Array.isArray(q.targets)||!int(q.targets.length,1,20))
            return fail('EXACT_FREESTYLE_EXERCISE_REQUIRED');
        const mapped=freestyleCatalogEntry(workspace,q.exerciseId),ex=mapped?.entry;
        // Exact canonical or explicitly mapped personal isolation movement.
        // Bodyweight continues to require zero-only registered stock.
        if(!ex||typeof ex.flags?.compound!=='boolean')
            return fail('FREESTYLE_MOVEMENT_REVIEW_REQUIRED');
        if(!independentExerciseFitsGym(ex,workspace.gymRegistry?.gyms.find(g=>g.active&&g.id===q.gymId)))
            return fail('INDEPENDENT_EXERCISE_EQUIPMENT_REQUIRED');
        slots.add(q.slotId);gymIds.add(q.gymId);
        const identity=Object.fromEntries(['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].map(k=>[k,q[k]]));
        const b=freestyleReviewedBinding(workspace,identity,q.manualInventory),stock=b.status==='gym_binding_ready'?freestyleStockInventory(ex.id,b.binding.inventory):null;
        if(stock?.status!=='inventory_ready')return fail(b.reason??'FREESTYLE_EXACT_STOCK_REQUIRED');
        const targets=[];
        for(const t of q.targets){
            if(!t||Object.keys(t).sort().join(',')!=='load,reps,restSeconds,rir,unit'||
                t.unit!==stock.unit||!(t.load===null&&!b.manualStock&&stock.loads.some(n=>n>0)||stock.loads.includes(loadHundredths(t.load)))||
                !int(t.reps,1,100)||!int(t.rir,0,10)||!int(t.restSeconds,0,900))
                return fail('FREESTYLE_INVALID_TARGET_OR_STOCK');
            targets.push({load:t.load,reps:t.reps,rir:t.rir,restSeconds:t.restSeconds,unit:t.unit,kind:'working',owner:'manual'});
        }
        exercises.push({identity,unit:stock.unit,role:ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation',targets,...(mapped.customCatalog?{customCatalog:structuredClone(mapped.customCatalog)}:{})});
        inventory.push({slotId:q.slotId,inventory:structuredClone(b.binding.inventory),...(b.manualStock?{manualStock:b.manualStock}:{})});
    }
    if(gymIds.size!==1)return fail('FREESTYLE_SINGLE_GYM_REQUIRED');
    return {status:'freestyle_choices_ready',exercises,inventory};
}
function recompileFreestyleRoutineStock(workspace,routineId,confirmations){
    const registry=readFreestyleRoutines(workspace);
    if(registry.status!=='freestyle_routines_ready')return registry;
    const routine=registry.routines.find(r=>r.routineId===routineId);
    if(!routine)return fail('FREESTYLE_ROUTINE_UNAVAILABLE');
    if(!Array.isArray(confirmations)||!confirmations.length||confirmations.length>30||
        confirmations.some(c=>!c||Object.keys(c).sort().join(',')!=='manualInventory,slotId'||!key(c.slotId)||!routine.choices.some(q=>q.slotId===c.slotId))||
        new Set(confirmations.map(c=>c.slotId)).size!==confirmations.length)return fail('EXACT_ROUTINE_STOCK_CONFIRMATION_REQUIRED');
    const choices=routine.choices.map(q=>{
        const c=confirmations.find(x=>x.slotId===q.slotId);
        return {...structuredClone(q),...(c?{manualInventory:structuredClone(c.manualInventory)}:{})};
    });
    const compiled=compileFreestyleChoices(workspace,choices);
    if(compiled.status!=='freestyle_choices_ready')return compiled;
    if(!matchingFreestyleCustomRoutine(workspace,routine,compiled.exercises))return fail('FREESTYLE_CUSTOM_DEFINITION_CHANGED');
    if(compiled.inventory.filter(x=>x.manualStock).length!==confirmations.length)return fail('EXACT_ROUTINE_STOCK_CONFIRMATION_REQUIRED');
    return {...compiled,routine,choices};
}
export function reviewFreestyleIssuance(workspace,request){
    if(!validWorkspace(workspace)||!request||request.expectedWorkspaceRevision!==workspace.revision||
        !key(request.workoutId)||!int(request.issuedAt,1,Number.MAX_SAFE_INTEGER)||
        !['choices,expectedWorkspaceRevision,issuedAt,workoutId','choices,emptyGymId,expectedWorkspaceRevision,issuedAt,workoutId','choices,expectedWorkspaceRevision,issuedAt,progressionRoutineId,workoutId','choices,expectedWorkspaceRevision,issuedAt,reconfirmedRoutineId,workoutId','choices,expectedWorkspaceRevision,issuedAt,pairedRoutineId,workoutId'].includes(Object.keys(request).sort().join(',')))
        return fail('INVALID_OR_STALE_FREESTYLE_REQUEST');
    if(workspace.activeWorkout)return fail('ACTIVE_WORKOUT_REQUIRES_RESUME');
    if(reservedRemovedWorkoutIds(workspace).has(request.workoutId)||(workspace.finishedWorkouts??[]).some(w=>w.workoutId===request.workoutId)||
        (workspace.coachingReceipts??[]).some(r=>r.workoutId===request.workoutId))
        return fail('WORKOUT_ID_ALREADY_USED');
    if(freestyleCalendarConflict(workspace,request.workoutId))return fail('FREESTYLE_AUTHORITY_CONFLICT');
    let progression;
    if(Object.hasOwn(request,'progressionRoutineId')){
        progression=reviewFreestyleProgressionChoices(workspace,request.progressionRoutineId,request.issuedAt);
        if(progression.status!=='freestyle_progression_ready')return progression;
        if(JSON.stringify(progression.choices)!==JSON.stringify(request.choices))return fail('EXACT_FREESTYLE_PROGRESSION_REQUIRED');
    }
    let compiled,reconfirmed,paired;
    if(progression?.executionGroups?.length){
        const registry=readFreestyleRoutines(workspace);if(registry.status!=='freestyle_routines_ready')return registry;
        paired=registry.routines.find(r=>r.routineId===progression.routineId);
        if(!paired||JSON.stringify(paired.executionGroups)!==JSON.stringify(progression.executionGroups))return fail('EXACT_SAVED_PAIRED_ROUTINE_REQUIRED');
        compiled=compileFreestyleChoices(workspace,request.choices);
    }else if(Object.hasOwn(request,'pairedRoutineId')){
        const registry=readFreestyleRoutines(workspace);
        if(registry.status!=='freestyle_routines_ready')return registry;
        paired=registry.routines.find(r=>r.routineId===request.pairedRoutineId);
        if(!paired?.executionGroups?.length||JSON.stringify(paired.choices)!==JSON.stringify(request.choices))return fail('EXACT_SAVED_PAIRED_ROUTINE_REQUIRED');
        compiled=compileFreestyleChoices(workspace,paired.choices);
        if(compiled.status!=='freestyle_choices_ready')return compiled;
        if(!matchingFreestyleCustomRoutine(workspace,paired,compiled.exercises)||compiled.inventory.some(x=>x.manualStock))return fail('PAIRED_ROUTINE_REQUIRES_EXACT_REGISTERED_STOCK');
    }else if(Object.hasOwn(request,'reconfirmedRoutineId')){
        if(!Array.isArray(request.choices))return fail('EXACT_ROUTINE_STOCK_CONFIRMATION_REQUIRED');
        reconfirmed=recompileFreestyleRoutineStock(workspace,request.reconfirmedRoutineId,request.choices.filter(q=>q?.manualInventory!==undefined).map(q=>({slotId:q.slotId,manualInventory:q.manualInventory})));
        if(reconfirmed.status!=='freestyle_choices_ready')return reconfirmed;
        if(JSON.stringify(request.choices)!==JSON.stringify(reconfirmed.choices))return fail('EXACT_ROUTINE_STOCK_CONFIRMATION_REQUIRED');
        compiled=reconfirmed;
        if(reconfirmed.routine.executionGroups?.length)paired=reconfirmed.routine;
    }else if(Object.hasOwn(request,'emptyGymId')){
        if(!key(request.emptyGymId)||!Array.isArray(request.choices)||request.choices.length)return fail('EXACT_EMPTY_FREESTYLE_REQUIRED');
        const journal=readInjuryJournal(workspace),registry=readGymRegistry(workspace);
        if(journal.status!=='injury_journal_ready'||journal.active.length)return fail('FREESTYLE_INJURY_REVIEW_REQUIRED');
        const gym=registry.status==='gym_registry_ready'&&registry.registry.gyms.find(g=>g.active&&g.id===request.emptyGymId);
        if(!gym||!gym.movements.some(m=>{
            const ex=freestyleCatalogEntry(workspace,m.exerciseId)?.entry;
            return ex&&typeof ex.flags?.compound==='boolean'&&independentExerciseFitsGym(ex,gym)&&m.variants.some(v=>v.active&&v.attachments.some(attachmentId=>{
                const b=reviewGymBinding(workspace,{exerciseId:m.exerciseId,slotId:'freestyle-empty-option',gymId:gym.id,equipmentInstanceId:v.id,attachmentId});
                const stock=b.status==='gym_binding_ready'?freestyleStockInventory(ex.id,b.binding.inventory):null;
                return stock?.status==='inventory_ready'||b.status==='gym_binding_deferred'&&!!freestyleDeferredConvention(ex.id,b.binding.inventory);
            }));
        }))return fail('FREESTYLE_EXACT_STOCK_REQUIRED');
        compiled={status:'freestyle_choices_ready',exercises:[],inventory:[]};
    }else compiled=compileFreestyleChoices(workspace,request.choices);
    if(compiled.status!=='freestyle_choices_ready')return compiled;
    const {exercises,inventory}=compiled;
    const issuance={workoutId:request.workoutId,planRevision:'freestyle-v1',issuedAt:request.issuedAt,
        freestyle:{schemaVersion:1,kind:'authored_unscheduled',inventory,...(Object.hasOwn(request,'emptyGymId')?{emptyGymId:request.emptyGymId}:{}),
            ...(paired?{pairedRoutine:{policyVersion:'freestyle-paired-routine-v1',accepted:true,routineId:paired.routineId,saveOperationId:paired.saveOperationId,workspaceRevision:workspace.revision}}:{}),
            ...(reconfirmed?{reconfirmedRoutine:{policyVersion:'freestyle-reconfirmed-routine-v1',accepted:true,routineId:reconfirmed.routine.routineId,saveOperationId:reconfirmed.routine.saveOperationId,workspaceRevision:workspace.revision}}:{}),
            ...(progression?{progression:{policyVersion:'freestyle-progression-v1',accepted:true,workspaceRevision:workspace.revision,
                routineId:progression.routineId,saveOperationId:progression.saveOperationId,decisions:structuredClone(progression.decisions)}}:{})},exercises,...(paired?{executionGroups:structuredClone(paired.executionGroups)}:{})};
    const candidate=issueWorkout(issuance);
    if(candidate.status!=='session_ready')return fail(candidate.reason);
    return {status:'freestyle_issuance_review',workspaceRevision:workspace.revision,request:structuredClone(request),
        state:candidate.state,workingSets:candidate.state.rows.length,mayAutoApply:false,...(progression?{progression}:{})};
}
export function acceptFreestyleIssuanceReview(workspace,request,review,approval){
    const fresh=reviewFreestyleIssuance(workspace,request);
    if(fresh.status!=='freestyle_issuance_review')return fresh;
    if(approval?.accepted!==true||JSON.stringify(fresh)!==JSON.stringify(review))
        return fail('EXACT_FREESTYLE_APPROVAL_REQUIRED');
    return {status:'freestyle_runtime_candidate_ready',state:fresh.state};
}
// Internal command candidate: persistent activation stays inaccessible from
// the UI until plan-independent selection/resume and routine management are
// wired. It uses the same workspace revision, CAS and monotonic clock.
export function startFreestyleWorkout(workspace,command){
    const q=command?.request;
    if(command?.clockSample?.wallMs!==q?.issuedAt)return fail('EXACT_ISSUANCE_CLOCK_SAMPLE_REQUIRED');
    const checked=acceptFreestyleIssuanceReview(workspace,q,command.review,command.approval);
    if(checked.status!=='freestyle_runtime_candidate_ready')return checked;
    const captured=captureWorkoutClock(checked.state,command.clockSample);
    if(captured.status!=='workout_clock_anchor')return fail(captured.reason);
    const next={...copyWorkspace(workspace),revision:workspace.revision+1,activeWorkout:checked.state,workoutClockAnchor:captured.anchor};
    delete next.restAlertAcknowledgedId;
    return ready(next,'FREESTYLE_WORKOUT_STARTED',{unscheduled:true});
}
function freestyleCalendarConflict(workspace,workoutId){
    return workspace.plans.some(p=>p.calendar?.entries.some(e=>e.workoutId===workoutId));
}
function applyFreestyleEvent(workspace,state,event){
    if(!validFreestyleIssuance(state.issuance)||!verifyFreestyleProgressionProvenance(workspace,state)||JSON.stringify(restoreWorkout(workspace.activeWorkout).state)!==JSON.stringify(workspace.activeWorkout)||
        freestyleCalendarConflict(workspace,state.workoutId))return fail('FREESTYLE_AUTHORITY_CONFLICT');
    if(event.type==='discard_empty_freestyle'){
        if(event.approved!==true||Object.keys(event).sort().join(',')!=='approved,at,expectedRevision,id,type,workoutId'||
            !key(event.id)||event.workoutId!==state.workoutId||event.expectedRevision!==state.revision||
            !int(event.at,state.lastEventAt,Number.MAX_SAFE_INTEGER)||!state.issuance.freestyle.emptyGymId||
            state.rows.length||workoutExercises(state).length||
            (workspace.trainingNotes??[]).some(n=>n.scope?.kind==='session'&&n.scope.workoutId===state.workoutId))
            return fail('ONLY_UNRECORDED_EMPTY_FREESTYLE_CAN_BE_DISCARDED');
        const next={...copyWorkspace(workspace),revision:workspace.revision+1,activeWorkout:null};
        delete next.workoutClockAnchor;delete next.restAlertAcknowledgedId;
        return ready(next,'EMPTY_FREESTYLE_DISCARDED');
    }
    if(event.type==='add_live_set'){
        const fresh=reviewFreestyleLiveSet(workspace,{expectedWorkspaceRevision:workspace.revision,expectedRevision:state.revision,choice:{slotId:event.review?.slotId}});
        if(fresh.status!=='live_set_addition_review'||event.approved!==true||JSON.stringify(fresh)!==JSON.stringify(event.review))
            return fail(fresh.reason??'EXACT_SUPPLEMENTAL_SET_APPROVAL_REQUIRED',fresh);
    }
    if(event.type==='add_live_exercise'){
        const fresh=reviewFreestyleLiveAddition(workspace,{expectedWorkspaceRevision:workspace.revision,expectedRevision:state.revision,choice:event.review?.choice});
        if(fresh.status!=='live_exercise_addition_review'||event.approved!==true||JSON.stringify(fresh)!==JSON.stringify(event.review))
            return fail(fresh.reason??'EXACT_FREESTYLE_ADDITION_APPROVAL_REQUIRED',fresh);
    }
    const applied=reduceWorkout(state,event);
    if(applied.status!=='session_ready')return fail(applied.reason);
    const next={...copyWorkspace(workspace),revision:workspace.revision+1,activeWorkout:applied.state};
    if(applied.state.status!=='finished')return ready(next,'EVENT_APPLIED');
    const receipts=workoutReceipts(applied.state);
    if(receipts.status!=='receipts_ready')return fail('WORKOUT_RECEIPTS_UNRESOLVED');
    const ids=new Set((workspace.coachingReceipts??[]).map(r=>r.receiptId));
    if(receipts.receipts.some(r=>ids.has(r.receiptId)))return fail('DUPLICATE_WORKOUT_RECEIPT');
    return publishCompletedWorkout(workspace,next,applied.state,receipts,false,true);
}
// A saved routine candidate is explicit authored intent from a completed
// unscheduled source, not an auto-generated progression or copied actual.
// Skipped visits are excluded; all retained issued targets are preserved.
export function reviewFreestyleRoutine(snapshot,name){
    const replay=restoreWorkout(snapshot);
    if(typeof name!=='string'||!name.trim()||name.trim().length>80||
        replay.status!=='session_ready'||replay.state.status!=='finished'||
        JSON.stringify(replay.state)!==JSON.stringify(snapshot)||
        snapshot.issuance.freestyle?.kind!=='authored_unscheduled'||snapshot.issuance.freestyle.schemaVersion!==1||
        snapshot.issuance.planId!==undefined||snapshot.issuance.weekId!==undefined||snapshot.issuance.dayId!==undefined||
        snapshot.planRevision!=='freestyle-v1'||snapshot.executionGroups?.some(g=>!['ordered_sequence','superset'].includes(g.kind)||(g.kind==='ordered_sequence'?g.schedule!==null:!g.schedule))||
        snapshot.rows.some(r=>!['working','warmup'].includes(r.kind)||r.kind==='warmup'&&r.manualWarmup!==true||r.manualAmplifier))
        return fail('EXACT_FINISHED_FREESTYLE_REQUIRED');
    const choices=[];
    for(const slotId of new Set(snapshot.rows.map(r=>r.identity.slotId))){
        const e=workoutExerciseBySlot(snapshot,slotId);
        if(!e)return fail('FREESTYLE_ROUTINE_SCOPE_CHANGED');
        const rows=snapshot.rows.filter(r=>r.identity.slotId===e.identity.slotId&&r.kind==='working'&&r.status==='performed');
        if(!rows.length)continue;
        if(rows.some(r=>JSON.stringify(r.identity)!==JSON.stringify(e.identity)))return fail('FREESTYLE_ROUTINE_SCOPE_CHANGED');
        choices.push({...structuredClone(e.identity),targets:rows.map(r=>Object.fromEntries(
            ['load','unit','reps','rir','restSeconds'].map(k=>[k,k==='load'&&r.target.load===null?r.actual.load:r.target[k]])))});
    }
    if(!choices.length)return fail('FREESTYLE_ROUTINE_NO_COMPLETED_WORK');
    const executionGroups=[];
    for(const g of snapshot.executionGroups??[]){
        const i=choices.findIndex(q=>q.slotId===g.optionIds[0]);
        const rows=snapshot.rows.filter(r=>g.optionIds.includes(r.identity.slotId));
        const [ar,br]=g.optionIds.map(id=>rows.filter(r=>r.identity.slotId===id));
        const expected=g.kind==='superset'?ar.flatMap((r,j)=>[r.id,br[j]?.id]):rows.map(r=>r.id);
        if(i<0||choices[i+1]?.slotId!==g.optionIds[1]||rows.some(r=>r.kind==='working'&&(r.status!=='performed'||r.manualSupplementalSet))||
            (g.kind==='superset'&&(ar.length!==br.length||rows.some(r=>r.kind!=='working')))||
            JSON.stringify(g.rowIds)!==JSON.stringify(expected))
            return fail('PAIRED_ROUTINE_COMPLETE_SOURCE_REQUIRED');
        executionGroups.push({id:g.id,kind:g.kind,optionIds:[...g.optionIds],schedule:structuredClone(g.schedule)});
    }
    return {status:'freestyle_routine_review',sourceWorkoutId:snapshot.workoutId,sourceRevision:snapshot.revision,
        name:name.trim(),choices,...(executionGroups.length?{executionGroups}:{}),mayAutoApply:false};
}

// Append-only saved routine intent. A later actual-only correction cannot
// change a saved routine's original authored targets or delete its history.
// Custom snapshots are immutable historical definitions, not the current
// editable library. Verify their actual profile event before using a receipt.
function verifyFreestyleCustomLineage(workspace,state){
    const events=workspace.profileEvents??[];
    return workoutExercises(state).filter(e=>e.identity.exerciseId.startsWith('custom:')).every(e=>{
        const d=e.customCatalog?.definition;
        const event=events.find(x=>x.id===d?.eventId&&x.type==='custom_exercise');
        return !!event&&event.at<=state.issuance.issuedAt&&
            JSON.stringify({...event.value,eventId:event.id})===JSON.stringify(d);
    });
}
function freestyleRoutineSource(workspace,workoutId,revision){
    const matches=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===workoutId);
    if(matches.length!==1||freestyleCalendarConflict(workspace,workoutId))return null;
    const snapshot=matches[0],replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||replay.state.status!=='finished'||!validFreestyleIssuance(replay.state.issuance)||
        JSON.stringify(replay.state)!==JSON.stringify(snapshot)||!verifyFreestyleCustomLineage(workspace,replay.state)||!int(revision,1,snapshot.revision))return null;
    const derived=workoutReceipts(replay.state);
    if(derived.status!=='receipts_ready'||!['coachingReceipts','extensionReceipts','warmupReceipts'].every(name=>{
        const expected=name==='coachingReceipts'?derived.receipts:derived[name];
        return JSON.stringify((workspace[name]??[]).filter(r=>r.workoutId===workoutId))===JSON.stringify(expected);
    }))return null;
    if(revision===snapshot.revision)return snapshot;
    if(snapshot.events.slice(revision).some(e=>e.type!=='correct_finished_actual'))return null;
    const original=restoreWorkout({...snapshot,revision,events:snapshot.events.slice(0,revision)});
    return original.status==='session_ready'&&original.state.status==='finished'?original.state:null;
}
function freestyleSavedRoutine(workspace,q){
    const source=freestyleRoutineSource(workspace,q.sourceWorkoutId,q.sourceRevision);
    if(!source||q.at<source.finishedAt)return null;
    const review=reviewFreestyleRoutine(source,q.name);
    return review.status==='freestyle_routine_review'?{routineId:q.routineId,saveOperationId:q.operationId,savedAt:q.at,
        name:review.name,sourceWorkoutId:review.sourceWorkoutId,sourceRevision:review.sourceRevision,choices:review.choices,...(review.executionGroups?{executionGroups:review.executionGroups}:{})}:null;
}
export function readFreestyleRoutines(workspace){
    if(!validWorkspace(workspace)||!Array.isArray(workspace.freestyleRoutineEvents??[])||
        (workspace.freestyleRoutineEvents??[]).length>1000)return fail('FREESTYLE_ROUTINE_REGISTRY_INVALID');
    const operations=new Set(),savedIds=new Set(),active=new Map(),events=workspace.freestyleRoutineEvents??[];
    for(const e of events){
        const q=e?.request;
        if(!q||!key(q.operationId)||operations.has(q.operationId)||!key(q.routineId)||
            !int(q.expectedWorkspaceRevision,0,workspace.revision-1)||!int(q.at,1,Number.MAX_SAFE_INTEGER)||
            !['save','remove'].includes(q.action))return fail('FREESTYLE_ROUTINE_EVENT_INVALID');
        operations.add(q.operationId);
        if(q.action==='save'){
            if(Object.keys(q).sort().join(',')!=='action,at,expectedWorkspaceRevision,name,operationId,routineId,sourceRevision,sourceWorkoutId'||
                Object.keys(e).sort().join(',')!=='request,routine'||savedIds.has(q.routineId)||!key(q.sourceWorkoutId))
                return fail('FREESTYLE_ROUTINE_SAVE_INVALID');
            const routine=freestyleSavedRoutine(workspace,q);
            if(!routine||JSON.stringify(e.routine)!==JSON.stringify(routine))return fail('FREESTYLE_ROUTINE_SOURCE_CONFLICT');
            savedIds.add(q.routineId);active.set(q.routineId,routine);
        }else{
            const existing=active.get(q.routineId);
            if(Object.keys(q).sort().join(',')!=='action,at,expectedWorkspaceRevision,operationId,routineId,saveOperationId'||
                Object.keys(e).join(',')!=='request'||!existing||q.saveOperationId!==existing.saveOperationId||q.at<existing.savedAt)
                return fail('FREESTYLE_ROUTINE_REMOVAL_INVALID');
            active.delete(q.routineId);
        }
    }
    return {status:'freestyle_routines_ready',workspaceRevision:workspace.revision,
        routines:[...active.values()].sort((a,b)=>b.savedAt-a.savedAt||a.routineId.localeCompare(b.routineId))};
}
export function reviewFreestyleRoutineChange(workspace,request){
    const registry=readFreestyleRoutines(workspace);
    if(registry.status!=='freestyle_routines_ready')return registry;
    if(workspace.activeWorkout||request?.expectedWorkspaceRevision!==workspace.revision||!key(request.operationId)||!key(request.routineId)||
        !int(request.at,1,Number.MAX_SAFE_INTEGER)||!['save','remove'].includes(request.action))
        return fail('FREESTYLE_ROUTINE_CHANGE_STALE_OR_ACTIVE');
    const events=workspace.freestyleRoutineEvents??[];
    if(events.some(e=>e.request.operationId===request.operationId))return fail('FREESTYLE_ROUTINE_OPERATION_ID_USED');
    let event;
    if(request.action==='save'){
        if(events.some(e=>e.request.routineId===request.routineId))return fail('FREESTYLE_ROUTINE_ID_USED');
        const routine=freestyleSavedRoutine(workspace,request);
        if(!routine||workspace.finishedWorkouts.find(w=>w.workoutId===request.sourceWorkoutId)?.revision!==request.sourceRevision)
            return fail('FREESTYLE_ROUTINE_SOURCE_REQUIRED');
        event={request:structuredClone(request),routine};
    }else event={request:structuredClone(request)};
    const next={...workspace,revision:workspace.revision+1,freestyleRoutineEvents:[...events,event]};
    const checked=readFreestyleRoutines(next);
    if(checked.status!=='freestyle_routines_ready')return checked;
    return {status:'freestyle_routine_change_review',workspaceRevision:workspace.revision,request:structuredClone(request),event,
        routineCount:checked.routines.length,mayAutoApply:false};
}
export function applyFreestyleRoutineChange(workspace,command){
    const registry=readFreestyleRoutines(workspace);
    if(registry.status!=='freestyle_routines_ready')return registry;
    const existing=(workspace.freestyleRoutineEvents??[]).find(e=>e.request.operationId===command?.request?.operationId);
    if(existing)return command?.approval?.accepted===true&&JSON.stringify(existing.request)===JSON.stringify(command.request)&&
        JSON.stringify(existing)===JSON.stringify(command.review?.event)?ready(workspace,'ALREADY_APPLIED'):fail('FREESTYLE_ROUTINE_OPERATION_ID_CONFLICT');
    const fresh=reviewFreestyleRoutineChange(workspace,command?.request);
    if(fresh.status!=='freestyle_routine_change_review')return fresh;
    if(command.approval?.accepted!==true||JSON.stringify(command.review)!==JSON.stringify(fresh))
        return fail('EXACT_FREESTYLE_ROUTINE_APPROVAL_REQUIRED');
    const next={...copyWorkspace(workspace),revision:workspace.revision+1,
        freestyleRoutineEvents:[...structuredClone(workspace.freestyleRoutineEvents??[]),fresh.event]};
    return ready(next,command.request.action==='save'?'FREESTYLE_ROUTINE_SAVED':'FREESTYLE_ROUTINE_REMOVED');
}
// Opt-in, exact-scope progression. No changes to saved routine intent.
function matchingFreestyleCustomRoutine(workspace,routine,exercises){
    const custom=exercises.filter(e=>e.customCatalog);
    if(!custom.length)return true;
    const original=freestyleRoutineSource(workspace,routine.sourceWorkoutId,routine.sourceRevision);
    return !!original&&custom.every(e=>JSON.stringify(workoutExerciseBySlot(original,e.identity.slotId)?.customCatalog)===JSON.stringify(e.customCatalog));
}
// Compare actual execution topology, not ephemeral group ids. A re-pair
// before the first actual is valid; a completed unrelated or unpaired
// exposure is not evidence for progressing either member.
function exactFreestylePairedSource(routine,state){
    const shape=groups=>(groups??[]).map(g=>({kind:g.kind,optionIds:g.optionIds,schedule:g.schedule}));
    if(!routine.executionGroups?.length||!state||JSON.stringify(shape(routine.executionGroups))!==JSON.stringify(shape(state.executionGroups)))return false;
    const work=state.rows.filter(r=>r.kind==='working');
    if(work.length!==routine.choices.reduce((n,q)=>n+q.targets.length,0)||
        JSON.stringify([...new Set(work.map(r=>r.identity.slotId))])!==JSON.stringify(routine.choices.map(q=>q.slotId)))return false;
    return routine.choices.every(q=>{
        const rs=work.filter(r=>r.identity.slotId===q.slotId);
        return rs.length===q.targets.length&&!freestyleStockForSlot(state,q.slotId)?.manualStock&&
            rs.every((r,i)=>r.position===i+1&&r.status==='performed'&&!r.manualSupplementalSet&&
                ['slotId','exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>r.identity[k]===q[k])&&
                r.target.unit===q.targets[i].unit&&r.target.restSeconds===q.targets[i].restSeconds&&
                r.target.rir===q.targets[i].rir&&JSON.stringify(r.target)===JSON.stringify(r.issuedTarget));
    })&&state.executionGroups.every(g=>{
        const members=g.optionIds.map(id=>state.rows.filter(r=>r.identity.slotId===id));
        if(g.kind==='ordered_sequence')return JSON.stringify(g.rowIds)===JSON.stringify(members.flat().map(r=>r.id));
        const [a,b]=members;
        if(g.kind!=='superset'||!g.schedule||a.length!==b.length||members.flat().some(r=>r.kind!=='working'))return false;
        const order=a.flatMap((r,i)=>[r,b[i]]);
        if(JSON.stringify(g.rowIds)!==JSON.stringify(order.map(r=>r.id))||
            JSON.stringify(state.events.filter(e=>e.type==='complete'&&g.rowIds.includes(e.rowId)).map(e=>e.rowId))!==JSON.stringify(g.rowIds)||
            state.events.some(e=>e.type==='recover_clock'&&e.at>=order[0].completedAt&&e.at<=order.at(-1).completedAt))return false;
        // Recorded completion intervals are necessary evidence, not a
        // claim about actual time at rest. No clock-recovery jump, guessed
        // duration or timer dismissal can manufacture an eligible source.
        return order.every((r,i)=>int(r.completedAt,1,Number.MAX_SAFE_INTEGER)&&
            (!i||r.completedAt-order[i-1].completedAt>=g.schedule.transitionSeconds*1000)&&
            (i<2||r.completedAt-order[i-2].completedAt>=order[i-2].issuedTarget.restSeconds*1000));
    });
}
export function reviewFreestyleProgressionChoices(workspace,routineId,asOf){
    if(!validWorkspace(workspace)||workspace.activeWorkout||!key(routineId)||!int(asOf,1,Number.MAX_SAFE_INTEGER))
        return fail('INACTIVE_FREESTYLE_PROGRESSION_REQUIRED');
    const registry=readFreestyleRoutines(workspace);
    if(registry.status!=='freestyle_routines_ready')return registry;
    const routine=registry.routines.find(r=>r.routineId===routineId);
    if(!routine)return fail('FREESTYLE_ROUTINE_UNAVAILABLE');
    const paired=routine.executionGroups?.length>0;
    const compiled=compileFreestyleChoices(workspace,routine.choices);
    if(compiled.status!=='freestyle_choices_ready')return compiled;
    if(!matchingFreestyleCustomRoutine(workspace,routine,compiled.exercises))return fail('FREESTYLE_CUSTOM_DEFINITION_CHANGED');
    const scope=(r,q)=>['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>r?.identity?.[k]===q[k]);
    const targetView=t=>Object.fromEntries(['load','unit','reps','rir','restSeconds'].map(k=>[k,t[k]]));
    const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    let pairedSource=null;
    if(paired){
        if(routine.choices.some(q=>q.targets.length<2||!q.targets.every(t=>equal(targetView(t),targetView(q.targets[0])))))return fail('PAIRED_PROGRESSION_UNIFORM_MULTISET_REQUIRED');
        const recent=(workspace.finishedWorkouts??[]).filter(w=>w?.issuance?.freestyle&&(w.workoutId===routine.sourceWorkoutId||w.finishedAt>=routine.savedAt)&&w.rows?.some(r=>r.kind==='working'&&routine.choices.some(q=>scope(r,q)&&r.target.unit===q.targets[0].unit))).sort((a,b)=>b.finishedAt-a.finishedAt||a.workoutId.localeCompare(b.workoutId));
        const latest=recent[0];
        if(!latest||latest.finishedAt>asOf||recent[1]?.finishedAt===latest.finishedAt)return fail('PAIRED_PROGRESSION_SOURCE_UNRESOLVED');
        pairedSource=freestyleRoutineSource(workspace,latest.workoutId,latest.revision);
        if(!exactFreestylePairedSource(routine,pairedSource))return fail('PAIRED_PROGRESSION_EXACT_EXECUTION_REQUIRED');
    }
    const choices=[],decisions=[];
    for(const q of routine.choices){
        const chosen=structuredClone(q),first=q.targets[0],issued=compiled.exercises.find(e=>e.identity.slotId===q.slotId);
        const d={slotId:q.slotId,exerciseId:q.exerciseId,unit:first.unit,sets:q.targets.length,action:'hold',
            reason:'No eligible completed session; retain authored targets',previous:targetView(first),next:targetView(first),sourceWorkoutId:null};
        const add=()=>{choices.push(chosen);decisions.push(d);};
        if(q.targets.length<2||!q.targets.every(t=>equal(targetView(t),targetView(first)))){
            d.reason='Nonuniform or single-set routine; retain authored targets';add();continue;
        }
        const matching=r=>r.kind==='working'&&!r.manualSupplementalSet&&scope(r,q)&&r.target?.unit===first.unit;
        const recent=(workspace.finishedWorkouts??[]).filter(w=>w?.issuance?.freestyle&&
            (w.workoutId===routine.sourceWorkoutId||w.finishedAt>=routine.savedAt)&&Array.isArray(w.rows)&&w.rows.some(matching))
            .sort((a,b)=>b.finishedAt-a.finishedAt||a.workoutId.localeCompare(b.workoutId));
        const latest=recent[0];if(!latest){add();continue;}
        if(latest.finishedAt>asOf||recent[1]?.finishedAt===latest.finishedAt)return fail('FREESTYLE_PROGRESSION_TIME_SCOPE_UNRESOLVED');
        const verified=freestyleRoutineSource(workspace,latest.workoutId,latest.revision);
        if(!verified)return fail('FREESTYLE_PROGRESSION_EXACT_RECEIPT_REQUIRED');
        if(paired?verified.workoutId!==pairedSource.workoutId:verified.executionGroups?.some(g=>g.optionIds.some(id=>verified.rows.some(r=>r.identity.slotId===id&&matching(r)))))return fail('PAIRED_SOURCE_PROGRESSION_REQUIRES_REVIEW');
        if(verified.rows.filter(matching).some(r=>freestyleStockForSlot(verified,r.identity.slotId)?.manualStock))return fail('FREESTYLE_PROGRESSION_REQUIRES_REGISTERED_SOURCE');
        if(issued.customCatalog&&JSON.stringify(workoutExerciseBySlot(verified,q.slotId)?.customCatalog)!==JSON.stringify(issued.customCatalog))return fail('FREESTYLE_CUSTOM_DEFINITION_CHANGED');
        d.sourceWorkoutId=verified.workoutId;d.sourceRevision=verified.revision;d.sourceCompletedAt=verified.finishedAt;
        const rows=verified.rows.filter(matching),last=rows[0]?.issuedTarget;
        if(!last||rows.length!==q.targets.length||rows.some((r,i)=>r.identity.slotId!==q.slotId||r.position!==i+1||
            !equal(targetView(r.issuedTarget),targetView(last))||!equal(targetView(r.target),targetView(r.issuedTarget)))||
            last.load===null||last.load<first.load||last.rir!==first.rir||last.restSeconds!==first.restSeconds||last.reps<first.reps||last.reps>first.reps+4){
            if(paired)return fail('PAIRED_PROGRESSION_EXACT_PRESCRIPTION_REQUIRED');
            d.reason='Latest scope differs from routine; retain authored targets';add();continue;
        }
        const stock=freestyleStockInventory(q.exerciseId,compiled.inventory.find(x=>x.slotId===q.slotId)?.inventory);
        if(stock.status!=='inventory_ready'||stock.unit!==last.unit||!stock.loads.includes(loadHundredths(last.load)))
            return fail('FREESTYLE_PROGRESSION_EXACT_STOCK_REQUIRED');
        chosen.targets=chosen.targets.map(()=>targetView(last));d.previous=targetView(last);d.next=targetView(last);
        d.actualSets=rows.map(r=>r.status==='performed'?{position:r.position,load:r.actual.load,reps:r.actual.reps,rir:r.actual.rir}:{position:r.position,status:r.status});
        if(!rows.every(r=>r.status==='performed'&&r.actual?.load===last.load&&r.actual.unit===last.unit&&
            Number.isSafeInteger(r.actual.rir)&&r.actual.rir>=last.rir&&r.actual.reps>=last.reps+1&&
            !['pain','interrupted','nonComparable','techniqueBreakdown'].some(k=>r.actual[k]===true))){
            d.reason='Not all prescribed sets exceeded target at requested effort; hold';add();continue;
        }
        const catalog=issued.customCatalog?.entry??EXERCISES.find(e=>e.id===q.exerciseId),cap=Math.min(first.reps+4,catalog?.practicalReps?.[1]??first.reps);
        const load=loadHundredths(last.load),nextLoad=stock.loads.filter(n=>n>load).sort((a,b)=>a-b)[0];
        d.stockEvidence={registryRevision:workspace.gymRegistry.revision,unit:stock.unit,
            currentLoad:load/100,nextRegisteredLoad:nextLoad===undefined?null:nextLoad/100,
            withinTenPercent:nextLoad!==undefined&&10*nextLoad<=11*load};
        let next=targetView(last);
        if(last.reps>=first.reps+2&&d.stockEvidence.withinTenPercent){
            next={...next,load:nextLoad/100,reps:first.reps};d.action='load';d.reason='Next registered load within 10 percent';
        }else if(last.reps<cap){
            next={...next,reps:last.reps+1};d.action='reps';d.reason='All prescribed sets exceeded target; add one rep';
        }else d.reason=last.load===0?'Bodyweight rep cap reached; retain targets':'Rep cap reached; no small registered load increase';
        chosen.targets=chosen.targets.map(()=>structuredClone(next));d.next=next;add();
    }
    return {status:'freestyle_progression_ready',routineId,saveOperationId:routine.saveOperationId,choices,decisions,...(paired?{executionGroups:structuredClone(routine.executionGroups)}:{}),mayAutoApply:false};
}
// Validate the durable accepted evidence against original routine intent and
// the exact historical source revision, not today's equipment defaults.
export function verifyFreestyleProgressionProvenance(workspace,state){
    if(state?.issuance?.freestyle&&!verifyFreestyleCustomLineage(workspace,state))return false;
    const reconfirmed=state?.issuance?.freestyle?.reconfirmedRoutine,paired=state?.issuance?.freestyle?.pairedRoutine;
    if(paired){
        const events=workspace.freestyleRoutineEvents??[],saved=events.find(e=>e.request?.action==='save'&&e.request.routineId===paired.routineId&&e.request.operationId===paired.saveOperationId);
        if(!saved||paired.workspaceRevision>=workspace.revision||saved.request.expectedWorkspaceRevision>=paired.workspaceRevision||saved.request.at>state.issuance.issuedAt||
            events.some(e=>e.request?.action==='remove'&&e.request.routineId===paired.routineId&&e.request.expectedWorkspaceRevision<paired.workspaceRevision))return false;
        const routine=freestyleSavedRoutine(workspace,saved.request),exercises=state.issuance.exercises;
        if(!routine?.executionGroups?.length||!validFreestyleIssuance(state.issuance)||JSON.stringify(routine)!==JSON.stringify(saved.routine)||JSON.stringify(routine.executionGroups)!==JSON.stringify(state.issuance.executionGroups)||routine.choices.length!==exercises.length||!matchingFreestyleCustomRoutine(workspace,routine,exercises)||
            routine.choices.some((q,i)=>{const e=exercises[i];return !['slotId','exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>q[k]===e.identity[k])||
                !state.issuance.freestyle.progression&&JSON.stringify(q.targets)!==JSON.stringify(e.targets.map(t=>Object.fromEntries(['load','unit','reps','rir','restSeconds'].map(k=>[k,t[k]]))));}))return false;
    }
    if(reconfirmed){
        const saved=(workspace.freestyleRoutineEvents??[]).find(e=>e.request?.action==='save'&&e.request.routineId===reconfirmed.routineId&&e.request.operationId===reconfirmed.saveOperationId);
        if(!saved||reconfirmed.workspaceRevision>=workspace.revision||saved.request.expectedWorkspaceRevision>=reconfirmed.workspaceRevision||saved.request.at>state.issuance.issuedAt||
            (workspace.freestyleRoutineEvents??[]).some(e=>e.request?.action==='remove'&&e.request.routineId===reconfirmed.routineId&&e.request.expectedWorkspaceRevision<reconfirmed.workspaceRevision))return false;
        const routine=freestyleSavedRoutine(workspace,saved.request),exercises=state.issuance.exercises;
        if(!routine||!validFreestyleIssuance(state.issuance)||JSON.stringify(routine)!==JSON.stringify(saved.routine)||routine.choices.length!==exercises.length||!!routine.executionGroups?.length!==!!paired||!matchingFreestyleCustomRoutine(workspace,routine,exercises)||
            routine.choices.some((q,i)=>{const e=exercises[i];return !['slotId','exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>q[k]===e.identity[k])||
                JSON.stringify(q.targets)!==JSON.stringify(e.targets.map(t=>Object.fromEntries(['load','unit','reps','rir','restSeconds'].map(k=>[k,t[k]]))));}))return false;
    }
    const p=state?.issuance?.freestyle?.progression;
    if(!p)return true;
    if(!validFreestyleIssuance(state.issuance)||p.workspaceRevision>=workspace.revision)return false;
    const events=workspace.freestyleRoutineEvents??[];
    const saved=events.find(e=>e.request?.action==='save'&&e.request.routineId===p.routineId&&e.request.operationId===p.saveOperationId);
    if(!saved||saved.request.at>state.issuance.issuedAt||saved.request.expectedWorkspaceRevision>=p.workspaceRevision||
        events.some(e=>e.request?.action==='remove'&&e.request.routineId===p.routineId&&e.request.expectedWorkspaceRevision<p.workspaceRevision))return false;
    const routine=freestyleSavedRoutine(workspace,saved.request);
    if(!routine||JSON.stringify(saved.routine)!==JSON.stringify(routine)||routine.choices.length!==p.decisions.length||!matchingFreestyleCustomRoutine(workspace,routine,state.issuance.exercises)||!!routine.executionGroups?.length!==!!paired)return false;
    if(paired&&(new Set(p.decisions.map(d=>d.sourceWorkoutId)).size!==1||p.decisions.some(d=>!d.sourceWorkoutId||!d.actualSets)))return false;
    const tv=t=>Object.fromEntries(['load','unit','reps','rir','restSeconds'].map(k=>[k,t[k]]));
    const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    for(const [i,d] of p.decisions.entries()){
        const q=routine.choices[i],ex=state.issuance.exercises[i],first=q.targets[0];
        if(!['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>q[k]===ex.identity[k])||
            d.sets!==q.targets.length)return false;
        if(d.sourceWorkoutId===null){if(d.action!=='hold'||!eq(ex.targets.map(tv),q.targets.map(tv)))return false;continue;}
        const source=freestyleRoutineSource(workspace,d.sourceWorkoutId,d.sourceRevision);
        if(!source||paired&&!exactFreestylePairedSource(routine,source)||ex.customCatalog&&JSON.stringify(workoutExerciseBySlot(source,q.slotId)?.customCatalog)!==JSON.stringify(ex.customCatalog)||source.finishedAt!==d.sourceCompletedAt||source.finishedAt>state.issuance.issuedAt||
            source.workoutId!==routine.sourceWorkoutId&&source.finishedAt<routine.savedAt)return false;
        const rows=source.rows.filter(r=>r.kind==='working'&&!r.manualSupplementalSet&&
            ['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>r.identity[k]===q[k])&&r.target.unit===first.unit);
        if(!rows.length||rows.some(r=>freestyleStockForSlot(source,r.identity.slotId)?.manualStock))return false;
        if(!d.actualSets){if(d.action!=='hold'||!eq(ex.targets.map(tv),q.targets.map(tv)))return false;continue;}
        if(rows.length!==q.targets.length||rows.some((r,j)=>r.identity.slotId!==q.slotId||r.position!==j+1||
            !eq(tv(r.issuedTarget),tv(d.previous))||!eq(tv(r.target),tv(r.issuedTarget)))||
            !eq(d.actualSets,rows.map(r=>r.status==='performed'?{position:r.position,load:r.actual.load,reps:r.actual.reps,rir:r.actual.rir}:{position:r.position,status:r.status})))return false;
        if(d.action!=='hold'&&rows.some(r=>r.status!=='performed'||r.actual?.unit!==d.unit||
            ['pain','interrupted','nonComparable','techniqueBreakdown'].some(k=>r.actual[k]===true)))return false;
        if(d.action==='load'&&d.next.reps!==first.reps)return false;
    }
    return true;
}
export function reviewSavedFreestyleIssuance(workspace,{routineId,workoutId,issuedAt,expectedWorkspaceRevision,progression=false,stockConfirmations}={}){
    const registry=readFreestyleRoutines(workspace);
    if(registry.status!=='freestyle_routines_ready')return registry;
    const routine=registry.routines.find(r=>r.routineId===routineId);
    if(!routine)return fail('FREESTYLE_ROUTINE_UNAVAILABLE');
    if(typeof progression!=='boolean'||progression&&stockConfirmations!==undefined)return fail('INVALID_FREESTYLE_PROGRESSION_CHOICE');
    if(stockConfirmations!==undefined){
        const compiled=recompileFreestyleRoutineStock(workspace,routineId,stockConfirmations);
        if(compiled.status!=='freestyle_choices_ready')return compiled;
        return reviewFreestyleIssuance(workspace,{workoutId,issuedAt,expectedWorkspaceRevision,choices:compiled.choices,reconfirmedRoutineId:routineId});
    }
    if(progression){
        const proposed=reviewFreestyleProgressionChoices(workspace,routineId,issuedAt);
        if(proposed.status!=='freestyle_progression_ready')return proposed;
        return reviewFreestyleIssuance(workspace,{workoutId,issuedAt,expectedWorkspaceRevision,choices:proposed.choices,progressionRoutineId:routineId});
    }
    const compiled=compileFreestyleChoices(workspace,routine.choices);
    if(compiled.status!=='freestyle_choices_ready')return compiled;
    if(!matchingFreestyleCustomRoutine(workspace,routine,compiled.exercises))return fail('FREESTYLE_CUSTOM_DEFINITION_CHANGED');
    return reviewFreestyleIssuance(workspace,{workoutId,issuedAt,expectedWorkspaceRevision,choices:routine.choices,...(routine.executionGroups?.length?{pairedRoutineId:routineId}:{})});
}

// Read-only, one-session substitution authority. The exact source week
// stays intact; audit a detached candidate and retain both identities in
// the issued workout. Continuous (Auto Coach) plans may swap too: the
// replacement's sets count as performed work for the week, never as
// comparable progression evidence for the planned exercise (see
// coach-assessment). Already-issued week edits stay out of scope.
export function reviewSessionOnlySubstitution(workspace,request){
    if(!validWorkspace(workspace)||workspace.activeWorkout||request?.expectedWorkspaceRevision!==workspace.revision||
        dayNumber(request.today)===null||!int(request.issuedAt,1,Number.MAX_SAFE_INTEGER)||
        !key(request.choice?.slotId)||!key(request.choice?.exerciseId))
        return fail('INVALID_OR_STALE_SESSION_SUBSTITUTION');
    const plan=planFor(workspace,request.planId);
    if(!plan||plan.revision!==request.expectedPlanRevision||!validatePlanHistory(plan)||!validateCalendar(plan)||
        plan.customCatalogSnapshots||plan.legacyPercentageMigration)
        return fail('SESSION_SUBSTITUTION_PLAN_REVIEW_REQUIRED');
    const next=calendarToday(plan,request.today);
    // ahead: only asking what fits, for a workout planned on a later date.
    if(!next.issueEligible&&!(request.ahead===true&&next.next?.status==='planned')||next.next?.id!==request.sessionId)return fail('NEXT_SESSION_NOT_ELIGIBLE');
    // A week under way is checked with its open days' edits (week-swaps.mjs).
    const week=weekWithEdits(plan,plan.weeks.find(w=>w.id===next.next.weekId),EXERCISES),session=week?.sessions.find(s=>s.dayId===next.next.dayId);
    const row=session?.exercises.find(e=>e.slotId===request.choice.slotId),policy=week?.constructionLimits?.swapPolicy;
    // A week under way may take one too, for a day not yet started (week-swaps.mjs).
    if(!row||!['planned','issued'].includes(week.status)||!policy||week.volumeExperiment||week.accessoryRecoverySlotIds?.length||
        !['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(week.phase))
        return fail('SESSION_SUBSTITUTION_ORDINARY_PLANNED_SLOT_REQUIRED');
    const equipment=policy.dayEquipment?.find(d=>d.dayId===session.dayId)?.equipment;
    if(!Array.isArray(equipment))return fail('SWAP_ORIGINAL_CONSTRAINTS_REQUIRED');
    const planned=plan.weeks.find(w=>w.id===week.id).sessions.find(d=>d.dayId===session.dayId)?.exercises.find(e=>e.slotId===row.slotId);
    const alternatives=reviewExerciseAlternatives({workspace,planId:plan.id,weekId:week.id,dayId:session.dayId,
        slotId:row.slotId,catalog:EXERCISES,equipment,allowBodyweight:policy.allowBodyweight,
        excludedExerciseIds:policy.excludedExerciseIds??[],asOf:request.issuedAt,openDayOfIssuedWeek:week.status==='issued',
        ...(canReplaceRecordedSwap(planned,week,planned?.exerciseId)?{replaceRecordedExerciseId:planned.exerciseId}:{})});
    if(alternatives.status!=='swap_review_ready'||!alternatives.candidates.some(x=>x.exerciseId===request.choice.exerciseId))
        return fail('SESSION_SUBSTITUTION_CANDIDATE_INELIGIBLE',alternatives.reason??null);
    const before=auditFixedSwapWeek(week,EXERCISES);
    // The saved week's audit, apart from what each ledger counts: a credit rule
    // that changed since the week was saved (the seated cable row's lat credit,
    // Dec 30) moves those counts and nothing the lifter did. Days, sets, issues
    // and every ledger's range must still match exactly.
    const auditShape=x=>x&&JSON.stringify({...x,ledgers:[...x.ledgers].map(({actual,...t})=>t).sort((a,b)=>a.id.localeCompare(b.id))});
    if(before?.status!=='pass'||auditShape(before)!==auditShape(week.audit))
        return fail('SESSION_SUBSTITUTION_SOURCE_AUDIT_REQUIRED');
    const replacement={...structuredClone(row),exerciseId:request.choice.exerciseId};
    // A loaded lift for a bodyweight one progresses by load (swapLoading).
    replacement.prescription=withLoading(row.prescription,alternatives.candidates.find(x=>x.exerciseId===request.choice.exerciseId).loading);
    // A one-arm (or one-leg) lift takes each set twice: its working time
    // doubles, and the week's audit checks the day still fits.
    replacement.activeSeconds=substitutedActiveSeconds(row,replacement.exerciseId);
    const candidate=structuredClone(week),day=candidate.sessions.find(s=>s.dayId===session.dayId);
    day.exercises=day.exercises.map(e=>e.slotId===row.slotId?replacement:e);
    const after=auditFixedSwapWeek(candidate,EXERCISES);
    if(after?.status!=='pass'||after.workingSets!==before.workingSets)
        return fail('SESSION_SUBSTITUTION_DOSE_OR_TIME_REFUSED',after);
    return {status:'session_substitution_review',policyVersion:'session-substitution-v1',
        workspaceRevision:workspace.revision,planId:plan.id,planRevision:plan.revision,
        sessionId:next.next.id,weekId:week.id,dayId:session.dayId,today:request.today,asOf:request.issuedAt,
        slotId:row.slotId,sourceExerciseId:row.exerciseId,replacementExerciseId:replacement.exerciseId,
        source:structuredClone(row),replacement:structuredClone(replacement),
        audit:{beforeSets:before.workingSets,afterSets:after.workingSets,
            beforeSeconds:before.days.find(d=>d.dayId===session.dayId).seconds,
            afterSeconds:after.days.find(d=>d.dayId===session.dayId).seconds,
            maximumSeconds:week.constructionLimits.days.find(d=>d.dayId===session.dayId).maximumSeconds},
        mayAutoApply:false};
}
export function startScheduledWorkout(workspace,request){return startWorkout(workspace,request,false);}
// Explicit detached pilot entry. Never called by the persistent command adapter.
export function startLegacyPercentageShadowWorkout(workspace,request){return startWorkout(workspace,request,true);}
function startWorkout(workspace,request,shadow){
    if(!validWorkspace(workspace)||!request||request.expectedWorkspaceRevision!==workspace.revision||
        dayNumber(request.today)===null||!key(request.workoutId)||!int(request.issuedAt,1,Number.MAX_SAFE_INTEGER))
        return fail('INVALID_OR_STALE_START_REQUEST');
    const active=workspace.activeWorkout;
    if(active)return fail('ACTIVE_WORKOUT_REQUIRES_RESUME');
    if(reservedRemovedWorkoutIds(workspace).has(request.workoutId)||(workspace.finishedWorkouts??[]).some(w=>w.workoutId===request.workoutId)||
        (workspace.coachingReceipts??[]).some(r=>r.workoutId===request.workoutId))
        return fail('WORKOUT_ID_ALREADY_USED');
    const source=planFor(workspace,request.planId);
    if(!source||source.revision!==request.expectedPlanRevision||!validatePlanHistory(source)||!validAmplifierHistory(source)||!validateCalendar(source)||!validPeakEvent(source)||!validTrainingMaxRegistry(source))
        return fail('STALE_OR_INVALID_PLAN');
    if(source.libraryDisposition!==undefined)return fail('PROGRAM_NOT_IN_ACTIVE_LIBRARY');
    const migrated=source.legacyPercentageMigration!==undefined||source.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.prescription?.legacyPercentageReference!==undefined)));
    if(migrated&&!shadow)return fail('LEGACY_PERCENTAGE_SCHEDULED_ISSUANCE_NOT_READY');
    if(shadow&&(!migrated||source.legacyPercentageMigration?.activationBlocked!==true||
        workspace.legacyPercentageShadow!==true||workspace.plans.length!==1||typeof source.preferences.includeWarmups!=='boolean'||
        request.shortSession!==undefined||request.readiness?.temporaryLoads!==undefined))
        return fail('LEGACY_PERCENTAGE_SHADOW_CONTEXT_REQUIRED');
    const plan=structuredClone(source);
    if(!plan.calendar){
        const created=initializeCalendar(plan);
        if(created.status!=='calendar_ready')return fail('CALENDAR_MIGRATION_REQUIRED',created);
        plan.calendar=created.calendar;
    }
    const today=calendarToday(plan,request.today);
    if(!today.issueEligible||today.next?.id!==request.sessionId)return fail('NEXT_SESSION_NOT_ELIGIBLE',today);
    const week=plan.weeks.find(w=>w.id===today.next.weekId);
    let session=week?.sessions.find(s=>s.dayId===today.next.dayId),sessionSubstitution=null;
    if(!week||!session||week.status==='completed'||!session.exercises.length)return fail('PLANNED_SESSION_REQUIRED');
    // The lifter's own lifts for this day join it here (own-lifts.mjs).
    // A lift the lifter made (custom:) carries its own snapshot, like a live
    // addition of it, not the plan's planned custom catalog.
    const ownCustom=ownCustomSnapshots(workspace);
    // A day still to come in a week under way is done with its edits (week-swaps.mjs).
    session=sessionWithWeekEdits(plan,week,session);
    session=sessionWithOwnLifts(plan,week,session,ownLiftCatalog(workspace));
    if(request.sessionSubstitution!==undefined){
        if(shadow||request.shortSession!==undefined||request.readiness?.temporaryLoads!==undefined)
            return fail('SESSION_SUBSTITUTION_CONFLICT');
        const q=request.sessionSubstitution;
        const review=reviewSessionOnlySubstitution(workspace,{...request,choice:q?.choice});
        if(review.status!=='session_substitution_review')return review;
        if(q.accepted!==true||JSON.stringify(q.review)!==JSON.stringify(review))
            return fail('EXACT_SESSION_SUBSTITUTION_APPROVAL_REQUIRED',review);
        sessionSubstitution=review;
        session={...structuredClone(session),exercises:session.exercises.map(e=>e.slotId===review.slotId?
            structuredClone(review.replacement):structuredClone(e))};
    }
    if(week.evidence?.flexibleCurlHours!==undefined){
        const hold=flexibleCurlStart(session,week.evidence.flexibleCurlHours,recoveryClock(workspace,request.issuedAt));
        if(hold)return fail(hold.reason,hold.detail);
    }
    if(!validAccessoryRecoveryWeek(week))return fail('INVALID_ACCESSORY_RECOVERY_WEEK');
    const customRows=session.exercises.filter(e=>e.exerciseId.startsWith('custom:')&&!isOwnLiftSlot(e.slotId));
    if(customRows.length&&(!source.customCatalogSnapshots||!validPlannedCustomRows(source)||
        request.readiness?.temporaryLoads!==undefined||shadow))
        return fail('PLANNED_CUSTOM_ISSUANCE_REVIEW_REQUIRED');
    if(!Array.isArray(request.equipment)||request.equipment.length!==session.exercises.length||
        new Set(request.equipment.map(e=>e.slotId)).size!==request.equipment.length)
        return fail('EXACT_EQUIPMENT_BINDINGS_REQUIRED');
    const discoverySlots=request.percentageDiscoverySlotIds;
    const discoverySequence=request.percentageDiscoverySequence;
    if(discoverySequence!==undefined&&(discoverySequence!=='per-slot-v1'||!Array.isArray(discoverySlots)||discoverySlots.length!==2))
        return fail('EXACT_PERCENTAGE_DISCOVERY_SEQUENCE_REQUIRED');
    if(discoverySlots!==undefined&&(!Array.isArray(discoverySlots)||!int(discoverySlots.length,1,2)||
        new Set(discoverySlots).size!==discoverySlots.length||
        !discoverySlots.every(id=>session.exercises.some(e=>e.slotId===id&&e.prescription?.percentageProtocol))||
        new Set(session.exercises.filter(e=>discoverySlots.includes(e.slotId)).map(e=>e.exerciseId)).size!==discoverySlots.length||
        typeof plan.preferences.includeWarmups!=='boolean'||shadow||request.shortSession||request.sessionSubstitution||request.readiness?.temporaryLoads||
        source.peakEvent||source.customCatalogSnapshots||source.legacyContinuousRehearsal))
        return fail('SAME_WORKOUT_PERCENTAGE_DISCOVERY_SCOPE_REQUIRED');
    const bindings=validateGymBindings(workspace,session,request.equipment);
    if(bindings.status==='gym_registry_unresolved')return fail(bindings.reason,bindings.detail);
    if(customRows.length&&bindings.status!=='gym_bindings_ready')return fail('CUSTOM_PLANNED_EXACT_GYM_REQUIRED');
    // afterBreak: the lifter trains on with the usual weights and changes them in
    // the workout. A break never ends a program (browser-training-screen.mjs).
    if(request.afterBreak!==undefined&&request.afterBreak!==true)return fail('INVALID_AFTER_BREAK_REQUEST');
    const interruption=request.afterBreak?{status:'interruption_not_required'}:
        reviewInterruptionReturn({workspace,plan,session,week,sessionId:today.next.id,equipment:request.equipment,asOf:request.issuedAt});
    if(interruption.status==='interruption_unresolved')return fail('INTERRUPTION_REPLAN_REQUIRED',interruption);
    const returning=interruption.status==='interruption_review';
    if(customRows.length&&returning)return fail('CUSTOM_PLANNED_RETURN_REVIEW_REQUIRED');
    if(returning&&(request.shortSession!==undefined||request.readiness?.temporaryLoads!==undefined))
        return fail('INTERRUPTION_RETURN_CONFLICT');
    if(returning&&(request.interruptionReturn?.accepted!==true||
        JSON.stringify(request.interruptionReturn.review)!==JSON.stringify(interruption)))
        return fail('INTERRUPTION_RETURN_REVIEW_REQUIRED',interruption);
    let peakEvent=null;
    if(plan.peakEvent&&week.absoluteWeek<=Math.max(...plan.weeks.filter(w=>w.blockId===plan.peakEvent.blockId).map(w=>w.absoluteWeek))){
        const forecast=scheduleMode(plan.calendar)==='flexible'?
            [{sessionId:today.next.id,date:request.today}]:[];
        peakEvent=reviewPeakEvent({plan,today:request.today,forecast});
        if(peakEvent.status!=='peak_event_review')return fail('PEAK_EVENT_REVIEW_UNRESOLVED',peakEvent);
        const immediate=peakEvent.conflicts.some(c=>c.kind==='EVENT_DATE_PASSED'||
            (c.kind==='TRAINING_INSIDE_REST_WINDOW'&&c.sessionId===today.next.id));
        if(immediate&&(request.peakEvent?.accepted!==true||
            JSON.stringify(request.peakEvent.review)!==JSON.stringify(peakEvent)))
            return fail('PEAK_EVENT_TIMING_REVIEW_REQUIRED',peakEvent);
    }
    const sharedStrengthMode=plan.preferences.sharedStrengthMode??'off';
    if(!['off','advisory','guard'].includes(sharedStrengthMode))return fail('INVALID_SHARED_STRENGTH_MODE');
    const savedReadinessMode=plan.preferences.readinessMode??'off';
    if(!['off','advisory','review'].includes(savedReadinessMode))return fail('INVALID_READINESS_MODE');
    const checkIn=readinessCheckIn(workspace.profileEvents,request.today),readinessMode=readinessModeFor(savedReadinessMode,checkIn);
    let readiness=null;
    if(readinessMode!=='off'){
        // Only the exact saved plan-local extension may provide current
        // personal movement metadata. Readiness remains advisory/reviewed;
        // temporary personal load changes retain their separate refusal.
        const readinessCatalog=customRows.length&&Array.isArray(request.readiness?.catalog)?
            planCustomCatalog(plan,request.readiness.catalog):request.readiness?.catalog;
        if(customRows.length&&(!Array.isArray(request.readiness?.catalog)||!readinessCatalog))
            return fail('EXACT_PLANNED_CUSTOM_CATALOG_REQUIRED');
        readiness=reviewSessionReadiness({session,catalog:readinessCatalog,
            budgets:plan.preferences.readinessBudgets,muscleBudgets:plan.preferences.readinessMuscleBudgets,finishedWorkouts:workspace.finishedWorkouts??[],
            coachingReceipts:workspace.coachingReceipts??[],asOf:request.issuedAt,checkIn,
            workspaceRevision:workspace.revision,planId:plan.id,planRevision:plan.revision,sessionId:today.next.id});
        if(readiness.status!=='readiness_ready')return fail('READINESS_EVIDENCE_UNRESOLVED',readiness);
        if(readinessMode==='review'&&readiness.reviewRequired&&
            (request.readiness?.accepted!==true||JSON.stringify(request.readiness.review)!==JSON.stringify(readiness)))
            return fail('SESSION_READINESS_REVIEW_REQUIRED',readiness);
    }
    const temporaryRequest=request.readiness?.temporaryLoads;
    if(temporaryRequest!==undefined&&(!readiness?.reviewRequired||!readiness.historyComplete||
        readiness.signals.some(s=>s.kind==='recent_discomfort')||request.shortSession!==undefined||week.phase==='recovery'||
        !Array.isArray(temporaryRequest.slotIds)||!temporaryRequest.slotIds.length||
        new Set(temporaryRequest.slotIds).size!==temporaryRequest.slotIds.length||
        temporaryRequest.slotIds.some(id=>!session.exercises.some(e=>e.slotId===id))))
        return fail('TEMPORARY_LOAD_REVIEW_NOT_AVAILABLE');
    let shortReview=null;
    const temporaryReviews=[];
    const exercises=[],reviews=[],timingExercises=[];
    // Reuse the same annotated evidence once per issuance, not once per
    // lift. Actual receipts remain the authority for ordinary baselines.
    let clockStrengthHistory,knownEvidence;
    const checkKnownEvidence=(identity,unit,referenceId)=>{
        knownEvidence??=knownProgressionEvidence(workspace,request.issuedAt);
        return knownEvidence(identity,unit,referenceId)??null;
    };
    const strengthHistory=()=>{
        clockStrengthHistory??=reviewClockTrainingHistory(workspace.coachingReceipts??[],workspace.finishedWorkouts??[]);
        return clockStrengthHistory;
    };
    for(const e of session.exercises){
        const p=e.prescription,b=request.equipment.find(b=>b.slotId===e.slotId);
        const customCatalog=isOwnLiftSlot(e.slotId)?ownCustom.get(e.exerciseId):source.customCatalogSnapshots?.find(x=>x.entry.id===e.exerciseId);
        if(customCatalog?.schemaVersion===3&&(bindings.status!=='gym_bindings_ready'||!independentExerciseFitsGym(customCatalog.entry,
            workspace.gymRegistry?.gyms.find(g=>g.active&&g.id===b?.gymId))))
            return fail('CUSTOM_PLANNED_ORDINARY_EXACT_STOCK_REQUIRED',e.slotId);
        const independentPeakExit=week.weekInBlock===1&&week.coachPhaseDecision?.policyVersion==='coach-phase-decision-v1'&&
            week.coachPhaseDecision.fromPhase==='peak'&&week.coachPhaseDecision.nextPhase==='hypertrophy_accumulation'&&
            !!week.coachPhaseDecision.nativeReplay&&!!independentAuthoredRotationHistory(plan);
        // The exact independent rotation is an all-row reviewed return.
        // A missing or unsupported boundary may not silently fall through
        // to ordinary progression or an unconfigured/manual stock issuer.
        if(independentPeakExit&&(bindings.status!=='gym_bindings_ready'||b?.inventory?.kind==='manual_actual'||
            b?.manualInventory!==undefined||b?.manualPrescription!==undefined||b?.strengthBasis!==undefined||
            b?.positionBaselines!==undefined||b?.calibrationLoad!==undefined||returning||temporaryRequest!==undefined||
            request.shortSession!==undefined))
            return fail('INDEPENDENT_POST_PEAK_EXACT_STOCK_AND_RESTORATION_REQUIRED',e.slotId);
        const customPeakRestorationRequested=customCatalog?.schemaVersion===3&&independentPeakExit&&b.restoration!==undefined;
        const customRestorationRequested=!!customCatalog&&b.restoration!==undefined&&!customPeakRestorationRequested;
        if(customCatalog&&(b.manualPrescription!==undefined||b.manualInventory!==undefined||b.strengthBasis!==undefined||
            customRestorationRequested&&(!plan.continuous||week.coachRecoveryDecision?.policyVersion!=='coach-recovery-decision-v1'||
                week.coachRecoveryDecision.action!=='review_productive_restoration')))
            return fail('CUSTOM_PLANNED_ORDINARY_EXACT_STOCK_REQUIRED',e.slotId);
        const legacyAdvanced=p?.legacyRepRangeException!==undefined||p?.legacyAdvancedProgression!==undefined;
        if(!b||!p||!Array.isArray(p.reps)||p.progressionMethod==='wave'&&!legacyAdvanced||(p.progressionMethod==='percentage')!==!!p.percentageProtocol)
            return fail('PRESCRIPTION_REQUIRES_DEDICATED_ISSUER',e.slotId);
        // An explicit incompatible starting load must never disappear
        // during bodyweight normalization or a prescription-boundary review.
        if(p.loadingMode==='bodyweight'&&b.calibrationLoad!==undefined&&b.calibrationLoad!==0)
            return fail('BODYWEIGHT_ZERO_ADDED_LOAD_REQUIRED',e.slotId);
        // No physical stock has been recorded. Log actual loads in a
        // separate logical scope; never use this as an exact inventory,
        // award automatic increments or transfer a registered-machine load.
        if(b.inventory?.kind==='manual_actual'){
            // With no saved weights there is nothing to set a top set, back-off
            // or curve from: the lift is trained as straight sets of its reps.
            const {straightCurve,...plain}=loadContext(week,e);
            const context=p.strengthScheme||straightCurve||plain.method==='e1rm'?{...plain,method:['double','dynamic','linear'].includes(plain.method)?plain.method:'double'}:plain;
            const bodyweight=p.loadingMode==='bodyweight'&&context.method==='ladder'&&EXERCISES.some(x=>x.id===e.exerciseId&&x.flags?.bodyweight===true);
            // A protected straight strength anchor protects the dose, not a guessed load.
            // In a logical scope, record actuals only.
            const straightStrength=['primary_strength','secondary_strength'].includes(p.role)&&!bodyweight;
            const identity={exerciseId:e.exerciseId,slotId:e.slotId,gymId:b.gymId,
                equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId};
            if(!validUnconfiguredWorkoutBinding(e.exerciseId,b)||customCatalog||legacyAdvanced||shadow||returning||
                temporaryRequest!==undefined||p.percentageProtocol||
                // A planned amplifier (drop set, partials) starts like the lift: the
                // lifter enters its loads. Only one they chose themselves waits.
                p.advancedTechnique&&p.techniqueContext?.source!=='automatic'||
                p.legacyLoadingConvention||manualTargets(p)||
                !straightStrength&&!['hypertrophy_compound','hypertrophy_isolation'].includes(p.role)||
                (!bodyweight&&!['double','dynamic','linear'].includes(context.method))||
                (!bodyweight&&(p.loadingMode??'external_load')!=='external_load'))
                return fail('UNCONFIGURED_MANUAL_LOAD_NOT_SUPPORTED',e.slotId);
            const problem=checkKnownEvidence(identity,b.inventory.unit);
            if(problem)return fail(problem,e.slotId);
            // Zero added resistance is an intrinsic property of a catalog
            // bodyweight ladder, not a registered machine or guessed stock.
            const reviewedLadder=bodyweight?reviewProgression({identity,prescription:context,
                progressionContext:context,loadingMode:'bodyweight',asOf:request.issuedAt,
                inventory:{kind:'exact',unit:b.inventory.unit,loads:[0]},history:workspace.coachingReceipts??[]}):null;
            // Sets left out or reps missed say nothing about added weight here:
            // hold bodyweight from the bottom of the rep range.
            const heldLadder=!!reviewedLadder&&loadCanBeFoundInWorkout(reviewedLadder)&&!latestVisitFlagged(workspace.coachingReceipts??[],identity,b.inventory.unit);
            const ladder=heldLadder?null:reviewedLadder;
            if(ladder&&ladder.status!=='progression_review')return fail('LOAD_REVIEW_REQUIRED',{slotId:e.slotId,reviewed:ladder});
            if(ladder?.referenceId){
                const evidenceProblem=checkKnownEvidence(identity,b.inventory.unit,ladder.referenceId);
                if(evidenceProblem)return fail(evidenceProblem,e.slotId);
                if(!workspace.finishedWorkouts?.some(w=>w.workoutId===(workspace.coachingReceipts??[]).find(r=>r.receiptId===ladder.referenceId)?.workoutId))
                    return fail('BODYWEIGHT_LOGICAL_HISTORY_REPLAY_REQUIRED',e.slotId);
            }
            timingExercises.push({...e});
            exercises.push({identity,unit:b.inventory.unit,role:p.role,activeSeconds:e.activeSeconds,progressionContext:context,
                firstExposureLoad:{policyVersion:bodyweight?'unconfigured-bodyweight-v1':'unconfigured-manual-load-v1',inventory:structuredClone(b.inventory)},
                targets:Array.from({length:e.sets},(_,i)=>({kind:'working',owner:'prescription',load:bodyweight?0:null,
                    unit:b.inventory.unit,reps:ladder?.targets[i].reps??p.reps[0],rir:p.rir,restSeconds:p.restSeconds}))});
            reviews.push({slotId:e.slotId,reason:ladder?.reason??'UNCONFIGURED_MANUAL_LOAD',referenceId:ladder?.referenceId??null});
            continue;
        }
        const inventory=resolveLoadInventory(b.inventory);
        if(inventory.status!=='inventory_ready'||!key(b.gymId)||!key(b.equipmentInstanceId)||!key(b.attachmentId))
            return fail('EQUIPMENT_BINDING_UNRESOLVED',e.slotId);
        const identity={exerciseId:e.exerciseId,slotId:e.slotId,gymId:b.gymId,
            equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId};
        if(legacyAdvanced){
            if(shadow||returning||temporaryRequest!==undefined||request.shortSession!==undefined||b.manualPrescription!==undefined||b.percentageBasis!==undefined||b.strengthBasis!==undefined)
                return fail('LEGACY_ADVANCED_SESSION_CONFLICT',e.slotId);
            const problem=checkKnownEvidence(identity,inventory.unit);
            if(problem)return fail(problem,e.slotId);
            const reviewed=reviewLegacyAdvancedIssuance({workspace,plan,week,session,exercise:e,identity,inventory:b.inventory,
                calibrationLoad:b.calibrationLoad,issuedAt:request.issuedAt,verifyReceipt:id=>checkKnownEvidence(identity,inventory.unit,id)});
            if(reviewed.status!=='legacy_advanced_issuance_review')return fail('LEGACY_ADVANCED_LOAD_REVIEW_REQUIRED',{slotId:e.slotId,reviewed});
            if(b.legacyAdvancedApproval?.accepted!==true||JSON.stringify(b.legacyAdvancedApproval.review)!==JSON.stringify(reviewed))
                return fail('EXACT_LEGACY_ADVANCED_ISSUANCE_REVIEW_REQUIRED',{slotId:e.slotId,reviewed});
            const warmups=reviewWarmups({role:p.role,workingTargets:reviewed.targets,inventory:b.inventory,
                enabled:plan.preferences.includeWarmups!==false,loadingMode:'external_load',paired:false});
            if(warmups.status!=='warmup_ready')return fail('WARMUP_REVIEW_REQUIRED',{slotId:e.slotId,warmups});
            const setupSeconds=warmupSetupSeconds(e,warmups.targets);
            if(setupSeconds===null)return fail('WORKOUT_TIMING_UNRESOLVED',e.slotId);
            timingExercises.push({...e,setupSeconds});
            exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,
                legacyAdvancedIssuance:structuredClone(reviewed),targets:[...warmups.targets,...reviewed.targets]});
            reviews.push({slotId:e.slotId,reason:reviewed.reason,referenceId:reviewed.referenceId});continue;
        }
        if(b.legacyAdvancedApproval!==undefined)return fail('LEGACY_ADVANCED_APPROVAL_NOT_APPLICABLE',e.slotId);
        if(p.legacyPercentageReference!==undefined){
            const o=p.legacyPercentageReference,d=o.destination,r=o.reference;
            if(!shadow||returning||temporaryRequest!==undefined||request.shortSession!==undefined||
                !week.protectedSlotIds.includes(e.slotId)||p.loadingMode!=='external_load'||
                d.weekId!==week.id||d.blockId!==week.blockId||d.absoluteWeek!==week.absoluteWeek||
                d.weekInBlock!==week.weekInBlock||d.dayId!==session.dayId||d.slotId!==e.slotId||d.exerciseId!==e.exerciseId||
                r.setBudget!==e.sets||r.restSeconds!==p.restSeconds||r.phase!==week.phase||
                r.equipment.loadingMode!==p.legacyLoadingConvention||
                r.equipment.gymId!==b.gymId||r.equipment.machineInstanceId!==b.equipmentInstanceId||
                r.equipment.attachmentId!==b.attachmentId||JSON.stringify(r.inventory)!==JSON.stringify(b.inventory)||
                b.manualPrescription!==undefined||b.percentageBasis!==undefined||
                (session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId)))
                return fail('LEGACY_PERCENTAGE_SHADOW_BINDING_MISMATCH',e.slotId);
            const consent=b.legacyPercentageApproval;
            const compiled=compileReviewedLegacyPercentage({reference:r,referenceFingerprint:o.referenceFingerprint,
                role:p.role,rirByPosition:consent?.rirByPosition,occurrence:{workoutId:request.workoutId,
                    planRevision:String(plan.revision),issuedAt:request.issuedAt,shadowDestination:{
                        planId:plan.id,weekId:week.id,dayId:session.dayId,slotId:e.slotId,
                        manifestFingerprint:plan.legacyPercentageMigration.manifestFingerprint,includeWarmups:plan.preferences.includeWarmups}}});
            if(compiled.status!=='legacy_percentage_issuance_compiled'||consent?.accepted!==true||
                JSON.stringify(consent.review)!==JSON.stringify(compiled.exercise)||
                typeof consent.approvalFingerprint!=='string'||!/^[0-9a-f]{64}$/.test(consent.approvalFingerprint))
                return fail('EXACT_LEGACY_PERCENTAGE_SHADOW_APPROVAL_REQUIRED',{slotId:e.slotId,compiled});
            compiled.exercise.legacyPercentage.approvalFingerprint=consent.approvalFingerprint;
            const setupSeconds=warmupSetupSeconds(e,compiled.exercise.targets.filter(t=>t.kind==='warmup'));
            if(setupSeconds===null)return fail('WORKOUT_TIMING_UNRESOLVED',e.slotId);
            exercises.push({...compiled.exercise,activeSeconds:e.activeSeconds});timingExercises.push({...e,setupSeconds});
            reviews.push({slotId:e.slotId,reason:'REVIEWED_LEGACY_PERCENTAGE_SHADOW',referenceId:o.referenceFingerprint});
            continue;
        }
        if(b.legacyPercentageApproval!==undefined)return fail('LEGACY_PERCENTAGE_APPROVAL_NOT_APPLICABLE',e.slotId);
        if(owned(p)||p.legacyEffortProfile!==undefined){
            if(returning||temporaryRequest!==undefined||request.shortSession!==undefined)
                return fail('MANUAL_PRESCRIPTION_SESSION_CONFLICT',e.slotId);
            const reviewed=reviewManualPrescriptionIssuance({workspaceRevision:workspace.revision,plan,week,session,
                exercise:e,identity,inventory:b.inventory,targets:b.manualPrescription?.targets,issuedAt:request.issuedAt});
            if(reviewed.status!=='manual_issuance_review'||b.manualPrescription?.accepted!==true||
                JSON.stringify(b.manualPrescription.review)!==JSON.stringify(reviewed))
                return fail('EXACT_MANUAL_PRESCRIPTION_REVIEW_REQUIRED',{slotId:e.slotId,reviewed});
            const targets=reviewed.targets.map(({position,...t})=>({...t,kind:'working',owner:'manual',restSeconds:p.restSeconds}));
            const warmups=reviewWarmups({role:p.role,workingTargets:targets,inventory:b.inventory,
                enabled:plan.preferences.includeWarmups!==false,loadingMode:p.loadingMode??'external_load',paired:false});
            if(warmups.status!=='warmup_ready')return fail('WARMUP_REVIEW_REQUIRED',{slotId:e.slotId,warmups});
            const setupSeconds=warmupSetupSeconds(e,warmups.targets);
            if(setupSeconds===null)return fail('WORKOUT_TIMING_UNRESOLVED',e.slotId);
            timingExercises.push({...e,setupSeconds});
            const manualInjuryHold=p.advancedTechnique?injuryAmplifierHold(workspace,identity.exerciseId,p.advancedTechnique.type):null;
            exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,
                progressionContext:reviewed.context,...(reviewed.manualEffort?{manualEffort:structuredClone(reviewed.manualEffort)}:{}),
                targets:[...warmups.targets,...targets],...(p.advancedTechnique&&!manualInjuryHold?{technique:{
                    protocol:structuredClone(p.advancedTechnique),inventory:structuredClone(b.inventory)}}:{}),
                ...(manualInjuryHold?{injuryAmplifierHold:manualInjuryHold}:{})});
            reviews.push({slotId:e.slotId,reason:'MANUAL_TARGETS_PRESERVED',referenceId:null});
            continue;
        }
        if(b.manualPrescription!==undefined||p.manualRirRange!==undefined)return fail('MANUAL_PRESCRIPTION_NOT_OWNED',e.slotId);
        if(p.percentageProtocol){
            const protocol=p.percentageProtocol;
            if(protocol.blockId!==week.blockId||protocol.week!==week.weekInBlock||protocol.phase!==week.phase||
                p.loadingMode!=='external_load'||p.advancedTechnique||p.strengthScheme||p.straightCurve||
                p.repFlex||p.progressionSelection?.reason!=='AUTHORED_PERCENTAGE_PROTOCOL'||
                temporaryRequest?.slotIds.includes(e.slotId)||
                (session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId)))
                return fail('PERCENTAGE_ISSUANCE_CONFLICT',e.slotId);
            const basisHistory=percentageBasisHistory(plan,protocol.blockId,identity);
            const registered=basisHistory.filter(x=>x.fromWeek<=protocol.week).at(-1)?.basis;
            if(protocol.scheme==='531beg'&&requiresSupplementalBasis(plan,protocol.blockId,identity.exerciseId)&&
                registered?.sharedGroup!=='531beg-fsl-v1')return fail('SUPPLEMENTAL_SHARED_BASIS_REQUIRED',e.slotId);
            if(protocol.scheme==='texas'&&texasSlots(plan,protocol.blockId,identity.exerciseId).length>=3&&registered?.sharedGroup!=='texas-v1')return fail('TEXAS_SHARED_BASIS_REQUIRED',e.slotId);
            if(discoverySlots?.includes(e.slotId)){
                // This lift needs its own saved weights. The day's machines without
                // any (gym_bindings_mixed) don't stand in its way.
                // A missing working receipt must not masquerade as a fresh exposure.
                // Only a uniquely replayed and reconciled abandoned calibration is ignored.
                const lateEntry=protocol.week===2&&discoverySlots.length===1&&!discoverySequence?
                    verifiedPercentageLateEntry(workspace,plan,protocol,identity,b.inventory,request.issuedAt):null;
                const evidenceProblem=lateEntry?null:checkKnownEvidence(identity,inventory.unit);
                if(evidenceProblem)return fail(evidenceProblem,e.slotId);
                const rows=planWeekHistory(plan).filter(w=>w.blockId===protocol.blockId);
                const firstWeekUnissued=protocol.week===1&&verifiedUnissuedFirstWeekSlot(workspace,plan,week,session.dayId,e.slotId,e.exerciseId,request.issuedAt);
                if(registered||b.percentageBasis!==undefined||b.calibrationLoad!==undefined||b.manualInventory!==undefined||
                    returning||temporaryRequest||isUnconfiguredWorkoutIdentity(identity)||!['gym_bindings_ready','gym_bindings_mixed'].includes(bindings.status)||protocol.week!==1&&!lateEntry||
                    requiresSupplementalBasis(plan,protocol.blockId,identity.exerciseId)||texasSlots(plan,protocol.blockId,identity.exerciseId).length>=3||
                    rows.length!==protocol.weeks||rows.some((w,i)=>w.weekInBlock!==i+1||w.status!==(i===0?(lateEntry?'completed':firstWeekUnissued?'issued':'planned'):'planned'))||
                    planWeekHistory(plan).some(w=>w.absoluteWeek<week.absoluteWeek&&(!lateEntry||w.blockId!==protocol.blockId)&&w.sessions.some(d=>d.exercises.some(x=>x.slotId===e.slotId&&x.exerciseId===e.exerciseId&&x.prescription?.percentageProtocol)))||
                    (workspace.coachingReceipts??[]).some(x=>x.identity?.exerciseId===identity.exerciseId&&x.identity?.gymId===identity.gymId&&x.identity?.equipmentInstanceId===identity.equipmentInstanceId&&x.identity?.attachmentId===identity.attachmentId))
                    return fail('UNISSUED_REGISTERED_INITIAL_PERCENTAGE_DISCOVERY_REQUIRED',e.slotId);
                const preparationRole=plan.preferences.includeWarmups?p.role:undefined;
                const targets=deferredPercentageTargets(protocol,inventory.unit,p.restSeconds,preparationRole,lateEntry??undefined);
                if(!targets||targets.filter(t=>t.kind==='working').length!==e.sets)return fail('DEFERRED_PERCENTAGE_PRESCRIPTION_UNRESOLVED',e.slotId);
                const setupSeconds=warmupSetupSeconds(e,targets.filter(t=>t.kind==='warmup'));
                if(setupSeconds===null)return fail('WORKOUT_TIMING_UNRESOLVED',e.slotId);
                const audit=week.audit?.days?.find(d=>d.dayId===session.dayId),cap=week.constructionLimits?.days?.find(d=>d.dayId===session.dayId);
                if(audit&&cap&&audit.seconds+Math.max(0,setupSeconds-e.setupSeconds)>cap.maximumSeconds)
                    return fail('CALIBRATION_EXCEEDS_AUDITED_SESSION_TIME',e.slotId);
                timingExercises.push({...e,setupSeconds});
                exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,
                    percentageProtocol:structuredClone(protocol),percentageInventory:structuredClone(b.inventory),
                    deferredPercentage:{policyVersion:discoveryPolicy,restSeconds:p.restSeconds,...(preparationRole?{preparationRole}:{}),
                        ...(lateEntry?{lateEntry}:{})},targets});
                reviews.push({slotId:e.slotId,reason:lateEntry?'SAME_WORKOUT_PERCENTAGE_LATE_ENTRY_REQUIRED':'SAME_WORKOUT_PERCENTAGE_CALIBRATION_REQUIRED',referenceId:lateEntry?.omittedWorkoutId??null});
                continue;
            }
            if(plan.trainingMaxBases!==undefined&&(!registered||
                (b.percentageBasis!==undefined&&JSON.stringify(b.percentageBasis)!==JSON.stringify(registered))))
                return fail('REGISTERED_TRAINING_MAX_REQUIRED',e.slotId);
            const basis=registered??b.percentageBasis;
            if(!verifyInitialPercentageReplacementSource(workspace,basis,request.issuedAt)||basisHistory.some(x=>!verifyInitialPercentageReplacementSource(workspace,x.basis,request.issuedAt)))
                return fail('INITIAL_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED',e.slotId);
            if(!verifySameWorkoutPercentageBasis(workspace,basis,request.issuedAt)||basisHistory.some(x=>!verifySameWorkoutPercentageBasis(workspace,x.basis,request.issuedAt)))
                return fail('SAME_WORKOUT_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED',e.slotId);
            const reviewed=reviewProtocolLoads({protocol,basis,identity,planId:plan.id,
                inventory:b.inventory,history:workspace.coachingReceipts??[],asOf:request.issuedAt,...(basisHistory.length?{basisHistory}:{})});
            if(reviewed.status!=='progression_review'||reviewed.targets.length!==e.sets)
                return fail('PERCENTAGE_LOAD_REVIEW_REQUIRED',{slotId:e.slotId,reviewed});
            // A percentage block requires consecutive exposures, not just
            // a plausible last receipt. Verify every known source in this
            // block against the original workout replay before issuing.
            const previous=(workspace.coachingReceipts??[]).filter(r=>r.planId===plan.id&&
                r.percentageProtocol?.blockId===protocol.blockId&&r.unit===inventory.unit&&
                Object.keys(identity).every(k=>r.identity?.[k]===identity[k]));
            for(const receipt of previous){
                const problem=checkKnownEvidence(identity,inventory.unit,receipt.receiptId);
                if(problem)return fail(problem,e.slotId);
            }
            const targets=reviewed.targets.map(({position,...t})=>({...t,kind:'working',
                owner:'prescription',restSeconds:p.restSeconds}));
            const warmups=reviewWarmups({role:p.role,workingTargets:targets,inventory:b.inventory,
                enabled:plan.preferences.includeWarmups!==false,loadingMode:'external_load',paired:false});
            if(warmups.status!=='warmup_ready')return fail('WARMUP_REVIEW_REQUIRED',{slotId:e.slotId,warmups});
            const setupSeconds=warmupSetupSeconds(e,warmups.targets);
            if(setupSeconds===null)return fail('WORKOUT_TIMING_UNRESOLVED',e.slotId);
            timingExercises.push({...e,setupSeconds});
            exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,
                percentageProtocol:structuredClone(protocol),percentageBasis:structuredClone(basis),
                percentageInventory:structuredClone(b.inventory),...(b.logicalPercentageStock===true?{logicalPercentageStock:true}:{}),targets:[...warmups.targets,...targets]});
            reviews.push({slotId:e.slotId,reason:reviewed.reason,referenceId:reviewed.referenceId,
                percentageBasis:structuredClone(basis)});
            continue;
        }
        const progressionContext=loadContext(week,e);
        const boundaryRequest={workspace,plan,week,session,exercise:e,identity,
            context:progressionContext,inventory:b.inventory,asOf:request.issuedAt,restoration:b.restoration};
        const peakBoundaryRequest={...boundaryRequest,strengthBasis:b.strengthBasis};
        // Independent custom history is plan-owned, including the peak
        // boundary; never borrow another plan's taper or approval.
        const accessoryBoundary=(customCatalog?.schemaVersion===3||independentPeakExit?null:reviewCrossPlanPeakBoundary(peakBoundaryRequest))??
            reviewAccessoryRecoveryBoundary(boundaryRequest)??reviewPostPeakStrengthBoundary(peakBoundaryRequest);
        if(accessoryBoundary&&accessoryBoundary.status!=='progression_review')
            return fail(accessoryBoundary.reason,accessoryBoundary.detail);
        if(independentPeakExit&&(accessoryBoundary?.reason!=='RESTORE_PRE_PEAK_ACCESSORY_BASELINE'||
            !accessoryBoundary.evidence?.prePeakProductiveWeekId||accessoryBoundary.evidence?.sourcePlanId!==undefined))
            return fail('INDEPENDENT_POST_PEAK_EXACT_PRODUCTIVE_REVIEW_REQUIRED',e.slotId);
        if(customPeakRestorationRequested&&(accessoryBoundary?.reason!=='RESTORE_PRE_PEAK_ACCESSORY_BASELINE'||
            !accessoryBoundary.evidence?.prePeakProductiveWeekId||accessoryBoundary.evidence?.sourcePlanId!==undefined))
            return fail('CUSTOM_PLANNED_RESTORATION_APPROVAL_MISMATCH',e.slotId);
        if(accessoryBoundary&&(returning||temporaryRequest!==undefined||request.shortSession!==undefined))
            return fail('ACCESSORY_RECOVERY_SESSION_CONFLICT',e.slotId);
        const curve=p.straightCurve??p.strengthScheme?.curve;
        if(curve&&(curve.blockId!==week.blockId||curve.week!==week.weekInBlock))
            return fail('STRENGTH_CURVE_WEEK_MISMATCH',e.slotId);
        if(curve&&p.role!=='primary_strength'&&!(p.role==='secondary_strength'&&
            ['moderate','light'].includes(curve.exposure)))return fail('STRENGTH_CURVE_ROLE_MISMATCH',e.slotId);
        const returnAdjustment=returning?interruption.adjustments.find(a=>a.slotId===e.slotId):null;
        if(returnAdjustment){
            const targets=returnAdjustment.targets.map(({position,...t})=>({...t,kind:'working',
                owner:'prescription',restSeconds:p.restSeconds}));
            const warmups=reviewWarmups({role:p.role,workingTargets:targets,inventory:b.inventory,
                enabled:plan.preferences.includeWarmups!==false,loadingMode:p.loadingMode??'external_load',paired:false});
            if(warmups.status!=='warmup_ready')return fail('WARMUP_REVIEW_REQUIRED',{slotId:e.slotId,warmups});
            const setupSeconds=warmupSetupSeconds(e,warmups.targets);
            if(setupSeconds===null)return fail('WORKOUT_TIMING_UNRESOLVED',e.slotId);
            timingExercises.push({...e,setupSeconds});
            exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,
                ...(p.strengthScheme?{strengthScheme:structuredClone(p.strengthScheme)}:{progressionContext}),
                interruptionReturn:structuredClone(returnAdjustment),
                targets:[...warmups.targets,...targets]});
            reviews.push({slotId:e.slotId,reason:'APPROVED_INTERRUPTION_RETURN',referenceId:returnAdjustment.referenceId});
            continue;
        }
        const knownProblem=checkKnownEvidence(identity,inventory.unit);
        if(knownProblem)return fail(knownProblem,e.slotId);
        // Authored independent planning authority is plan-owned. Select
        // its history before any progression or temporary-return review,
        // not merely at the final receipt verification. Another program
        // with the same physical identity cannot calibrate this one.
        const progressionHistory=customCatalog?.schemaVersion===3?
            (workspace.coachingReceipts??[]).filter(r=>r.planId===plan.id):workspace.coachingReceipts??[];
        const returnHistory=temporaryReturnHistory({identity,unit:inventory.unit,
            history:progressionHistory,asOf:request.issuedAt});
        if(returnHistory.status==='temporary_load_unresolved')return fail('TEMPORARY_RETURN_UNRESOLVED',{slotId:e.slotId,review:returnHistory});
        const history=returnHistory.history;
        // A consented restored week still needs the exact productive and
        // recovery exposure on this stock. Offer that pair in the read-only
        // start preview; do not grant arbitrary or cross-plan restoration.
        const decision=week.coachRecoveryDecision;
        let reviewedCustomRestoration=null;
        const omitted=decision?.restoredTemporaryAccessoryOmissions?.find(o=>o.slotId===e.slotId);
        const omittedRequested=b.restoration?.omittedRecoveryCalibration!==undefined;
        if(omitted||omittedRequested){
            const weeks=planWeekHistory(plan),baseline=weeks.find(x=>x.id===decision?.evidenceWeekIds?.[0]),
                recoveryWeek=weeks.find(x=>x.id===decision?.evidenceWeekIds?.[1]);
            const oldDay=baseline?.sessions.find(d=>d.dayId===session.dayId),
                oldExercise=oldDay?.exercises.find(x=>x.slotId===e.slotId);
            const recoveryEntry=plan.calendar?.entries.find(x=>x.weekId===recoveryWeek?.id&&x.dayId===session.dayId);
            const snapshots=(workspace.finishedWorkouts??[]).filter(x=>x.workoutId===recoveryEntry?.workoutId);
            const replay=snapshots.length===1?restoreWorkout(snapshots[0]):null;
            const derived=replay?.status==='session_ready'?workoutReceipts(replay.state):null;
            const matching=history.filter(r=>r.unit===inventory.unit&&Object.keys(identity).every(k=>r.identity?.[k]===identity[k]))
                .sort((a,b)=>b.completedAt-a.completedAt);
            const productive=matching[0];
            const clock=strengthHistory(),annotated=clock.status==='clock_evidence_ready'?clock.history.find(r=>r.receiptId===productive?.receiptId):null;
            if(!omitted||!decision.nativeReplay||decision.action!=='review_productive_restoration'||
                recoveryWeek?.status!=='completed'||baseline?.status!=='completed'||
                !validTemporaryRecoveryRoster(baseline,recoveryWeek,recoveryWeek.coachRecoveryDecision?.temporaryAccessoryOmissions)||
                JSON.stringify(decision.restoredTemporaryAccessoryOmissions)!==JSON.stringify(recoveryWeek.coachRecoveryDecision.temporaryAccessoryOmissions)||
                JSON.stringify(oldExercise)!==JSON.stringify(e)||omitted.dayId!==session.dayId||
                recoveryEntry?.status!=='completed'||replay?.state?.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snapshots[0])||
                replay.state.issuance.planId!==plan.id||replay.state.issuance.weekId!==recoveryWeek.id||replay.state.issuance.dayId!==session.dayId||
                replay.state.issuance.exercises.some(x=>x.identity.slotId===e.slotId)||
                derived?.status!=='receipts_ready'||!['receipts','extensionReceipts','warmupReceipts'].every(k=>
                    JSON.stringify(derived[k])===JSON.stringify((workspace[k==='receipts'?'coachingReceipts':k]??[]).filter(r=>r.workoutId===snapshots[0].workoutId)))||
                (workspace.coachingReceipts??[]).some(r=>r.planId===plan.id&&r.weekId===recoveryWeek.id&&r.identity?.slotId===e.slotId)||
                !productive||productive.planId!==plan.id||productive.weekId!==baseline.id||productive.dayId!==session.dayId||
                matching[1]?.completedAt===productive.completedAt||productive.completedAt>=snapshots[0].finishedAt||
                !annotated||!workspace.finishedWorkouts?.some(x=>x.workoutId===productive.workoutId)||
                checkKnownEvidence(identity,inventory.unit,productive.receiptId)||customCatalog||returning||temporaryRequest||request.shortSession||
                accessoryBoundary||returnHistory.status!=='ordinary_history'||b.calibrationLoad!==undefined||
                b.positionBaselines!==undefined||b.strengthBasis!==undefined)
                return fail('EXACT_OMITTED_PRODUCTIVE_SOURCE_REQUIRED',e.slotId);
            const calibrated=reviewOmittedProductiveCalibration({identity,context:progressionContext,inventory:b.inventory,
                productive:annotated,asOf:request.issuedAt,omission:omitted});
            if(calibrated.status!=='progression_review')return fail('LOAD_REVIEW_REQUIRED',{slotId:e.slotId,reviewed:calibrated});
            const restoration={approved:true,productiveReceiptId:productive.receiptId,
                omittedRecoveryCalibration:{...calibrated.calibration,recoveryWeekId:recoveryWeek.id,
                    omittedWorkoutId:snapshots[0].workoutId}};
            if(!omittedRequested)return fail('EXACT_OMITTED_PRODUCTIVE_START_REVIEW_REQUIRED',{slotId:e.slotId,restoration,reviewed:calibrated});
            if(JSON.stringify(b.restoration)!==JSON.stringify(restoration))
                return fail('OMITTED_PRODUCTIVE_CALIBRATION_APPROVAL_MISMATCH',e.slotId);
            reviewedCustomRestoration={...calibrated,calibration:restoration.omittedRecoveryCalibration};
        }
        const reentryRequested=b.restoration?.reentryCalibration!==undefined;
        // A supplied ordinary approval must traverse the same source-week
        // verification as its read-only preview. Do not let a caller bypass
        // the exact native decision by supplying only two receipt IDs.
        const nativeRestorationRequested=!omitted&&!customCatalog&&!reentryRequested&&b.restoration!==undefined&&
            decision?.action==='review_productive_restoration'&&!!decision.nativeReplay&&
            returnHistory.status==='ordinary_history'&&!accessoryBoundary&&!returning&&!temporaryRequest&&!request.shortSession;
        if(!omitted&&(b.restoration===undefined||customRestorationRequested||reentryRequested||nativeRestorationRequested)&&decision?.action==='review_productive_restoration'&&
            returnHistory.status==='ordinary_history'&&!accessoryBoundary&&!returning&&!temporaryRequest&&!request.shortSession){
            const matching=history.filter(r=>r.unit===inventory.unit&&
                ['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>r.identity?.[k]===identity[k]))
                .sort((a,b)=>b.completedAt-a.completedAt);
            const recovery=matching[0],productive=matching.find(r=>(r.strengthScheme?.phase??r.progressionContext?.phase)!=='recovery');
            if(recovery?.progressionContext?.phase==='recovery'&&productive&&
                recovery.planId===plan.id&&productive.planId===plan.id&&
                recovery.weekId===decision.sourceWeekId&&recovery.weekId===decision.evidenceWeekIds?.[1]&&
                productive.weekId===decision.evidenceWeekIds?.[0]&&
                recovery.completedAt>productive.completedAt&&recovery.completedAt<=decision.asOf&&
                matching[1]?.completedAt!==recovery.completedAt&&
                [recovery,productive].every(r=>workspace.finishedWorkouts?.some(w=>w.workoutId===r.workoutId)&&
                    !checkKnownEvidence(identity,inventory.unit,r.receiptId))&&
                (!customCatalog||plan.continuous&&decision.policyVersion==='coach-recovery-decision-v1'&&
                    decision.fromPhase==='recovery'&&decision.nextPhase===week.phase&&
                    [recovery,productive].every(r=>r.dayId===session.dayId&&
                        workspace.finishedWorkouts.some(w=>w.workoutId===r.workoutId&&
                            w.issuance?.exercises.some(x=>Object.keys(identity).every(k=>x.identity?.[k]===identity[k])&&
                                JSON.stringify(x.customCatalog)===JSON.stringify(customCatalog)))))){
                const restoration={approved:true,recoveryReceiptId:recovery.receiptId,productiveReceiptId:productive.receiptId};
                if(customRestorationRequested&&JSON.stringify(b.restoration)!==JSON.stringify(restoration))
                    return fail('CUSTOM_PLANNED_RESTORATION_APPROVAL_MISMATCH',e.slotId);
                if(nativeRestorationRequested&&JSON.stringify(b.restoration)!==JSON.stringify(restoration))
                    return fail('EXACT_NATIVE_PRODUCTIVE_RESTORATION_APPROVAL_MISMATCH',e.slotId);
                const boundaryRequest={identity,context:progressionContext,scheme:p.strengthScheme,
                    inventory:b.inventory,history,asOf:request.issuedAt,restoration,
                    loadingMode:p.loadingMode??'external_load',role:p.role};
                const reviewed=reviewBoundaryLoads(boundaryRequest);
                if(reviewed.status!=='progression_review'){
                    // Re-entry is a separate reviewed prescription, never an
                    // implicit relaxation of the productive restoration band.
                    const eligible=reviewed.reason==='BOUNDARY_LOAD_REQUIRES_CALIBRATION'&&
                        !customCatalog&&!owned(p)&&!e.userOwned&&!e.protected&&!week.protectedSlotIds?.includes(e.slotId)&&
                        p.progressionSelection?.source!=='manual'&&!p.advancedTechnique&&!p.legacyAdvancedProgression&&
                        !p.legacyPercentageReference&&!p.manualRirRange&&!b.calibrationLoad&&!b.positionBaselines&&!b.strengthBasis&&
                        !(session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId))&&
                        decision.policyVersion==='coach-recovery-decision-v1'&&decision.fromPhase==='recovery'&&
                        decision.nextPhase===week.phase&&[recovery,productive].every(r=>r.dayId===session.dayId);
                    if(eligible){
                        const clock=strengthHistory();
                        const annotated=clock.status==='clock_evidence_ready'?new Map(clock.history.map(r=>[r.receiptId,r])):null;
                        if(annotated?.has(recovery.receiptId)&&annotated.has(productive.receiptId)){
                            const calibration=reviewProductiveReentryCalibration({...boundaryRequest,
                                history:history.map(r=>annotated.get(r.receiptId)??r)});
                            if(calibration.status==='progression_review'){
                                const approval={...restoration,reentryCalibration:calibration.calibration};
                                if(!reentryRequested)return fail('EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED',
                                    {slotId:e.slotId,restoration:approval,reviewed:calibration});
                                if(JSON.stringify(b.restoration)!==JSON.stringify(approval))
                                    return fail('PRODUCTIVE_REENTRY_CALIBRATION_APPROVAL_MISMATCH',e.slotId);
                                reviewedCustomRestoration=calibration;
                            }
                        }
                    }
                    if(!reviewedCustomRestoration)return fail('LOAD_REVIEW_REQUIRED',{slotId:e.slotId,restoration,reviewed});
                }else{
                    if(reentryRequested)return fail('PRODUCTIVE_REENTRY_CALIBRATION_NOT_REQUIRED',e.slotId);
                    if(!customRestorationRequested&&!nativeRestorationRequested)
                        return fail('EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED',{slotId:e.slotId,restoration,reviewed});
                    reviewedCustomRestoration=reviewed;
                }
            }
        }
        if(customRestorationRequested&&!reviewedCustomRestoration)
            return fail('CUSTOM_PLANNED_RESTORATION_APPROVAL_MISMATCH',e.slotId);
        if(reentryRequested&&reviewedCustomRestoration?.reason!=='REVIEWED_PRODUCTIVE_REENTRY_CALIBRATION')
            return fail('PRODUCTIVE_REENTRY_CALIBRATION_APPROVAL_MISMATCH',e.slotId);
        if(nativeRestorationRequested&&!reviewedCustomRestoration)
            return fail('EXACT_NATIVE_PRODUCTIVE_RESTORATION_APPROVAL_MISMATCH',e.slotId);
        const legacyExit=!accessoryBoundary&&!p.strengthScheme&&!curve&&returnHistory.status==='ordinary_history'?reviewLegacyAdvancedExit({workspace,plan,week,session,exercise:e,identity,inventory:b.inventory,
            issuedAt:request.issuedAt,calibrationLoad:b.calibrationLoad,verifyReceipt:id=>checkKnownEvidence(identity,inventory.unit,id)}):null;
        let reviewed=reviewedCustomRestoration??accessoryBoundary??legacyExit??(p.strengthScheme?reviewTopBackoff({scheme:p.strengthScheme,identity,
            inventory:b.inventory,basis:b.strengthBasis,history,asOf:request.issuedAt}):reviewProgression({identity,prescription:{...progressionContext},
            progressionContext,loadingMode:p.loadingMode??'external_load',asOf:request.issuedAt,
            inventory:b.inventory,calibrationLoad:b.calibrationLoad,positionBaselines:b.positionBaselines,
            restoration:b.restoration,history}));
        // A set left out last time (dynamic progression) holds that set's own
        // issued weight from that workout, so the next visit can start. A
        // position that has no issued weight (new, or never loaded) still
        // asks for calibration. No other position's weight is borrowed.
        if(reviewed.reason==='POSITION_CALIBRATION_REQUIRED'&&progressionContext.method==='dynamic'&&
            b.positionBaselines===undefined&&b.calibrationLoad===undefined&&b.restoration===undefined&&
            !accessoryBoundary&&!legacyExit&&!reviewedCustomRestoration&&!owned(p)&&p.progressionSelection?.source!=='manual'&&
            (p.loadingMode??'external_load')==='external_load'&&returnHistory.status==='ordinary_history'){
            const receipt=history.find(h=>h.receiptId===reviewed.detail?.receiptId);
            const snapshot=receipt&&(workspace.finishedWorkouts??[]).find(w=>w.workoutId===receipt.workoutId);
            const issuedRows=snapshot?.rows?.filter(r=>r.kind==='working'&&Object.keys(identity).every(k=>r.identity?.[k]===identity[k]))??[];
            const omitted=(receipt?.sets??[]).filter(x=>x.status==='skipped');
            const baselines=omitted.map(x=>{const row=issuedRows.find(r=>r.position===x.position&&r.status==='skipped');
                const load=row?.issuedTarget?.load;return Number.isFinite(load)&&load>0&&inventory.loads.includes(loadHundredths(load))?
                    {position:x.position,load,unit:inventory.unit}:null;});
            if(receipt?.unit===inventory.unit&&omitted.length&&baselines.every(Boolean)){
                const held=reviewProgression({identity,prescription:{...progressionContext},progressionContext,loadingMode:'external_load',
                    asOf:request.issuedAt,inventory:b.inventory,positionBaselines:baselines,history});
                if(held.status==='progression_review')reviewed={...held,evidence:[...(held.evidence??[]),{heldOmittedPositions:baselines.map(x=>x.position)}]};
            }
        }
        let injuryReturn=null,injuryReturnAvailability=null;
        const injuryReturnScopeExcluded=reviewed.reason!=='NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED'||!['hypertrophy_compound','hypertrophy_isolation'].includes(p.role)||
                bindings.status!=='gym_bindings_ready'||shadow||returning||temporaryRequest!==undefined||request.shortSession||request.sessionSubstitution||
                source.peakEvent||customCatalog||accessoryBoundary||legacyExit||p.strengthScheme||curve||p.advancedTechnique||owned(p)||
                p.progressionSelection?.source==='manual'||e.userOwned||e.protected||week.protectedSlotIds?.includes(e.slotId)||
                (p.loadingMode??'external_load')!=='external_load'||b.calibrationLoad!==undefined||b.positionBaselines!==undefined||b.restoration!==undefined||
                (session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId));
        if(reviewed.reason==='NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED'&&!injuryReturnScopeExcluded&&b.injuryReturn===undefined){
            // This is availability only, not a selected load or consent.
            // Reuse the full source reconciliation with the lowest positive
            // registered stock, then expose only the exact eligible ceiling.
            const minimum=inventory.loads.find(n=>n>0);
            const availability=minimum===undefined?null:reviewInjuryReturnLoad({workspace,plan,week,session,identity,
                context:progressionContext,inventory:b.inventory,load:minimum/100,issuedAt:request.issuedAt,
                sessionId:today.next.id,referenceId:reviewed.detail});
            if(availability?.status==='injury_return_review')
                injuryReturnAvailability={inventory:availability.inventory,maximumReviewLoad:availability.maximumReviewLoad,
                    referenceId:availability.referenceId,requiresAthleteSelection:true,medicalSafetyEstablished:false,mayAutoApply:false};
        }
        if(b.injuryReturn!==undefined){
            if(injuryReturnScopeExcluded)return fail('INJURY_RETURN_SCOPE_UNSUPPORTED',e.slotId);
            injuryReturn=reviewInjuryReturnLoad({workspace,plan,week,session,identity,context:progressionContext,inventory:b.inventory,
                load:b.injuryReturn.load,issuedAt:request.issuedAt,sessionId:today.next.id,referenceId:reviewed.detail});
            if(injuryReturn.status!=='injury_return_review')return fail(injuryReturn.reason,e.slotId);
            if(b.injuryReturn.accepted!==true||JSON.stringify(b.injuryReturn.review)!==JSON.stringify(injuryReturn))
                return fail('EXACT_INJURY_RETURN_APPROVAL_REQUIRED',{slotId:e.slotId,review:injuryReturn});
            reviewed={status:'progression_review',reason:'REVIEWED_INJURY_RETURN_BASELINE',referenceId:injuryReturn.referenceId,targets:injuryReturn.targets,mayAutoApply:false};
        }
        // A genuinely new ordinary exercise does not need a pre-workout
        // calibration. Keep every other refusal (invalid explicit load,
        // missing/corrupt history, special method, recovery) authoritative.
        const exactFirstHistory=history.filter(h=>h?.unit===inventory.unit&&Object.keys(identity).every(k=>h.identity?.[k]===identity[k]));
        // A genuinely new productive strength exposure may select the
        // working weight during training, including a top set. Existing
        // history, specialized boundaries and taper/max testing stay fenced.
        const topDiscovery=!!p.strengthScheme&&reviewed.reason==='APPROVED_TOP_SET_BASIS_REQUIRED';
        const straightDiscovery=!p.strengthScheme&&reviewed.reason==='CALIBRATION_REQUIRED'&&
            ['double','linear','dynamic'].includes(progressionContext.method);
        if((topDiscovery||straightDiscovery)&&!exactFirstHistory.length&&b.calibrationLoad===undefined&&
            b.strengthBasis===undefined&&b.positionBaselines===undefined&&b.restoration===undefined&&
            b.manualPrescription===undefined&&b.manualInventory===undefined&&
            !accessoryBoundary&&!legacyExit&&!reviewedCustomRestoration&&!legacyAdvanced&&!customCatalog&&
            !shadow&&!returning&&!temporaryRequest&&!request.shortSession&&returnHistory.status==='ordinary_history'&&
            !p.advancedTechnique&&!p.percentageProtocol&&!manualTargets(p)&&
            ['primary_strength','secondary_strength'].includes(p.role)&&
             // A lift with no history finds its weight during the workout from
             // the rep and RIR target, in any phase and week but recovery: the
             // athlete is never asked for a weight before starting.
             week.phase!=='recovery'&&sharedStrengthMode==='off'&&
            (p.loadingMode??'external_load')==='external_load'&&inventory.loads.some(n=>n>0)&&
            !(session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId))){
            const enabled=plan.preferences.includeWarmups!==false;
            const warmups=firstExposureWarmups({role:p.role,unit:inventory.unit,enabled});
            const setupSeconds=warmupSetupSeconds(e,warmups);
            if(setupSeconds===null)return fail('WORKOUT_TIMING_UNRESOLVED',e.slotId);
            const targets=Array.from({length:e.sets},(_,i)=>{
                const row=p.strengthScheme?.rows[i];
                return {kind:'working',owner:'prescription',load:null,unit:inventory.unit,
                    reps:row?.reps[0]??p.reps[0],rir:row?.rir??p.rir,restSeconds:p.restSeconds,
                    ...(row?{strengthSetKind:row.kind,repRange:[...row.reps]}:{})};
            });
            timingExercises.push({...e,setupSeconds});
            exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,
                ...(p.strengthScheme?{strengthScheme:structuredClone(p.strengthScheme)}:{progressionContext}),
                firstExposureLoad:{policyVersion:'first-strength-discovery-v1',inventory:structuredClone(b.inventory),warmups:enabled},
                targets:[...warmups,...targets]});
            reviews.push({slotId:e.slotId,reason:'FIRST_STRENGTH_DISCOVERY',referenceId:null});
            continue;
        }
        // A skipped first exposure is still no load evidence, including
        // when the next prescription changes within the productive phase.
        // Only exact, replay-verified all-skipped first exposures qualify.
        // The continuity review happens before the boundary-load fallback
        // below. A completely unperformed initial visit with changed reps,
        // sets or RIR reports CHANGED_PRESCRIPTION_CALIBRATION_REQUIRED here,
        // not COMPLETE_BOUNDARY_EXPOSURE_REQUIRED (that is the later result).
        const unperformedBoundary=reviewed.status==='progression_unresolved'&&
            reviewed.reason==='CHANGED_PRESCRIPTION_CALIBRATION_REQUIRED';
        const exactSkippedFirstVisit=h=>{
            if(h.firstExposureLoad!=='first-exposure-load-v2'||h.verified!==true||h.completed!==true||
                !Array.isArray(h.sets)||h.sets.length!==h.plannedWorkingSets||!h.sets.length||
                h.sets.some(s=>s.status!=='skipped')||checkKnownEvidence(identity,inventory.unit,h.receiptId))return false;
            const saved=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===h.workoutId);
            if(saved.length!==1)return false;
            if(!unperformedBoundary)return true;
            if(h.progressionContext?.phase!==progressionContext.phase||h.progressionContext?.method!==progressionContext.method||
                h.progressionContext?.straightCurve||h.temporarySession||h.temporaryLoad!==undefined||h.interruptionReturn||
                h.mixedEquipment||h.shortened||h.timeLimitedSession||h.manualEffort||h.percentageProtocol||h.strengthScheme||h.legacyPercentage)return false;
            const replay=restoreWorkout(saved[0]);
            if(replay.status!=='session_ready'||JSON.stringify(replay.state)!==JSON.stringify(saved[0]))return false;
            const ex=replay.state.issuance.exercises.find(x=>x.identity.slotId===identity.slotId);
            const rows=replay.state.rows.filter(x=>x.identity.slotId===identity.slotId&&x.kind==='working');
            return ex?.firstExposureLoad?.policyVersion==='first-exposure-load-v2'&&
                rows.length===h.plannedWorkingSets&&rows.every(r=>r.status==='skipped'&&r.actual===null&&r.issuedTarget.load===null&&!r.omissionReason);
        };
        // Every earlier visit was a first visit with no set done: there is no
        // evidence to review, whatever changed since (fewer sets, a boundary).
        // Find the weight during the workout instead of blocking it.
        const onlyUnperformedFirstVisits=(reviewed.reason==='FIRST_EXPOSURE_NO_ACTUAL_LOAD'||unperformedBoundary||
            reviewed.reason==='FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED')&&
            exactFirstHistory.length>0&&exactFirstHistory.every(exactSkippedFirstVisit);
        const firstExposureEligibility={
            startingEvidence:reviewed.reason==='CALIBRATION_REQUIRED'&&!exactFirstHistory.length||onlyUnperformedFirstVisits,
            noExplicitLoad:b.calibrationLoad===undefined&&b.positionBaselines===undefined&&b.restoration===undefined&&b.strengthBasis===undefined&&b.manualPrescription===undefined&&b.manualInventory===undefined,
            ordinaryBoundary:!accessoryBoundary&&!legacyExit&&!reviewedCustomRestoration&&!legacyAdvanced,
            ordinarySession:!shadow&&!returning&&!temporaryRequest&&returnHistory.status==='ordinary_history',
            ordinaryPrescription:!p.strengthScheme&&!curve&&!p.advancedTechnique&&!p.percentageProtocol&&!manualTargets(p),
            accessoryRole:['hypertrophy_compound','hypertrophy_isolation'].includes(p.role),
            ordinaryMethod:['double','dynamic','linear'].includes(progressionContext.method),
            productivePhase:progressionContext.phase!=='recovery',
            externalStock:(p.loadingMode??'external_load')==='external_load'&&inventory.loads.some(n=>n>0)
        };
        if(Object.values(firstExposureEligibility).every(Boolean)){
            const targets=Array.from({length:e.sets},()=>({kind:'working',owner:'prescription',load:null,
                unit:inventory.unit,reps:p.reps[0],rir:p.rir,restSeconds:p.restSeconds}));
            timingExercises.push({...e});
            exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,progressionContext,
                ...(customCatalog?{customCatalog:structuredClone(customCatalog)}:{}),
                firstExposureLoad:{policyVersion:'first-exposure-load-v2',inventory:structuredClone(b.inventory)},targets});
            reviews.push({slotId:e.slotId,reason:'FIRST_EXPOSURE_LOAD_UNSET',referenceId:null});
            continue;
        }
        // A native, already reviewed productive block may prescribe a
        // smaller visit after repeated comparable hard misses. That is
        // not successful progression. Use the exact adjacent completed
        // visit to calculate a strictly LOWER registered load; never
        // bypass the ordinary adverse-evidence refusal for other plans,
        // pain, unknown effort, interrupted work or manual ownership.
        if(reviewed.reason==='FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED'&&
            source.continuous&&source.constructionRecipe&&!customCatalog&&
            !accessoryBoundary&&!returning&&!temporaryRequest&&!request.shortSession&&
            returnHistory.status==='ordinary_history'&&['hypertrophy_compound','hypertrophy_isolation'].includes(p.role)&&
            !owned(p)&&!e.userOwned&&!e.protected&&!week.protectedSlotIds?.includes(e.slotId)&&
            p.progressionSelection?.source!=='manual'&&!p.advancedTechnique&&!p.legacyAdvancedProgression&&
            !p.legacyPercentageReference&&!p.strengthScheme&&!curve&&
            (p.loadingMode??'external_load')==='external_load'){
            const weeks=planWeekHistory(source),i=weeks.findIndex(w=>w.id===week.id),previous=weeks[i-1],
                first=weeks.find(w=>w.blockId===week.blockId&&w.weekInBlock===1),decision=first?.coachPhaseDecision;
            const old=previous?.sessions.find(d=>d.dayId===session.dayId)?.exercises.find(x=>x.slotId===e.slotId&&x.exerciseId===e.exerciseId);
            const clock=strengthHistory(),reference=clock.history?.find(r=>r.receiptId===reviewed.detail?.receiptId);
            const actual=reference?.sets,prior=reference?.progressionContext;
            const saved=workspace.finishedWorkouts?.filter(w=>w.workoutId===reference?.workoutId)??[];
            const automatic=automaticMinorReductionAuthority(workspace,source,week,previous,session,e);
            const native=source.constructionRecipe.kind==='automatic'&&decision?.policyVersion==='coach-phase-decision-v1'&&
                decision.nativeReplay&&decision.nextPhase===week.phase&&previous?.blockId===week.blockId&&previous.weekInBlock+1===week.weekInBlock;
            if((native||automatic)&&previous?.status==='completed'&&
                previous.audit?.status==='pass'&&week.audit?.status==='pass'&&old&&old.sets>e.sets&&
                !old.userOwned&&!old.protected&&!previous.protectedSlotIds?.includes(e.slotId)&&!owned(old.prescription)&&
                old.prescription.progressionSelection?.source!=='manual'&&!old.prescription.advancedTechnique&&
                reference?.planId===source.id&&reference.weekId===previous.id&&reference.dayId===session.dayId&&
                JSON.stringify(prior)===JSON.stringify(loadContext(previous,old))&&
                clock.status==='clock_evidence_ready'&&saved.length===1&&!checkKnownEvidence(identity,inventory.unit,reference.receiptId)&&
                !reference.shortened&&!reference.timeLimitedSession&&!reference.temporarySession&&reference.temporaryLoad===undefined&&
                !reference.mixedEquipment&&!reference.interruptionReturn&&!reference.manualEffort&&!reference.clockInterruptedExposure&&
                !reference.strengthScheme&&!reference.percentageProtocol&&!reference.legacyPercentage&&
                Array.isArray(actual)&&actual.length===old.sets&&actual.every(r=>r.status==='performed'&&
                    !r.pain&&!r.interrupted&&!r.nonComparable&&!r.techniqueBreakdown&&!r.recordIneligible&&
                    int(r.rir,0,prior.rir)&&int(r.reps,1,prior.reps[0]-1)&&
                    loadHundredths(r.load)>0&&inventory.loads.includes(loadHundredths(r.load)))){
                const lower=reviewBoundaryLoads({identity,context:progressionContext,inventory:b.inventory,
                    history:[reference],asOf:request.issuedAt,loadingMode:'external_load',role:p.role});
                if(lower.status==='progression_review'&&lower.referenceId===reference.receiptId&&
                    lower.targets.every(t=>t.load<actual.find(r=>r.position===t.position)?.load)){
                    reviewed={...lower,evidence:{...lower.evidence,reviewedNativeHardMissReduction:{
                        receiptId:reference.receiptId,previousSets:old.sets,nextSets:e.sets,
                        ...(automatic?{automaticMinorAdjustment:automatic}:{}),
                        priorMinimumReps:prior.reps[0],priorTargetRir:prior.rir,
                        positions:lower.targets.map(t=>{const row=actual.find(r=>r.position===t.position);
                            return {position:t.position,previousLoad:row.load,previousReps:row.reps,previousRir:row.rir,
                                nextLoad:t.load,unit:t.unit};})}}};
                }
            }
        }
        const reducedDoseCapacityTransfer=reviewed.reason==='FULL_EXPOSURE_REDUCED_DOSE_CAPACITY_TRANSFER_REQUIRED';
        // Only known prescription-boundary refusals can invoke the
        // conservative transfer authority. Never bypass bad history,
        // manual ownership, pain, incomplete work or explicit basis errors.
        if(reviewed.status!=='progression_review'&&[
            'APPROVED_RECOVERY_LOAD_REQUIRED','CHANGED_PRESCRIPTION_CALIBRATION_REQUIRED',
            'FULL_EXPOSURE_REDUCED_DOSE_CAPACITY_TRANSFER_REQUIRED',
            'CHANGED_PRESCRIPTION_CAPACITY_REVIEW_REQUIRED','VERIFIED_PRESCRIPTION_CONTEXT_REQUIRED',
            'CHANGED_STRENGTH_SCHEME_BASIS_REVIEW_REQUIRED','CHANGED_STRENGTH_CURVE_REVIEW_REQUIRED',
            'REVIEWED_PRODUCTIVE_RESTORATION_REQUIRED',
            ...(b.strengthBasis===undefined?['APPROVED_TOP_SET_BASIS_REQUIRED']:[])
        ].includes(reviewed.reason)){
            reviewed=reviewBoundaryLoads({identity,context:progressionContext,scheme:p.strengthScheme,
                inventory:b.inventory,history,asOf:request.issuedAt,
                restoration:b.restoration,loadingMode:p.loadingMode??'external_load',role:p.role});
        }else if(reviewed.reason==='PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD'&&p.role==='primary_strength'){
            const transition=reviewBoundaryLoads({identity,context:progressionContext,
                inventory:b.inventory,history,asOf:request.issuedAt,
                loadingMode:p.loadingMode??'external_load',role:p.role});
            if(transition.status==='progression_review'&&transition.evidence.intensificationEligible)
                reviewed=transition;
            else if(transition.status==='progression_review'&&transition.evidence.intensityHold)
                reviewed={...reviewed,evidence:{...reviewed.evidence,intensityHold:transition.evidence.intensityHold}};
        }
        // A reduced-dose hold is deliberately narrower than a generic
        // changed-prescription boundary. Verify clock evidence from the
        // actual workout before retaining those loads; never fall through
        // to the more permissive capacity transfer on an adverse source.
        if(reviewed.status==='progression_review'&&(reviewed.evidence?.zeroAddedLoadRetainedPositions||reducedDoseCapacityTransfer||
            reviewed.reason==='PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD'&&
            reviewed.evidence?.previousContext?.sets>progressionContext.sets)){
            const clock=strengthHistory();
            if(clock.status!=='clock_evidence_ready')return fail('REDUCED_DOSE_CLOCK_EVIDENCE_REQUIRED',clock);
            const reference=clock.history.find(r=>r.receiptId===reviewed.referenceId);
            const saved=workspace.finishedWorkouts?.filter(w=>w.workoutId===reference?.workoutId)??[];
            // A long gap in the middle of the lift holds it at the heaviest set
            // done. It never stops the workout from starting.
            const top=reference?.clockInterruptedExposure?Math.max(...reference.sets.filter(r=>r.status==='performed').map(r=>r.load)):null;
            if(top!==null&&reviewed.targets.some(t=>t.load>top))reviewed={...reviewed,reason:'HOLD_AFTER_CLOCK_INTERRUPTION',
                targets:reviewed.targets.map(t=>t.load>top?{...t,load:top}:t)};
            if(!reference||saved.length!==1||
                checkKnownEvidence(identity,inventory.unit,reviewed.referenceId))
                return fail('REDUCED_DOSE_EXACT_EXPOSURE_REQUIRED',e.slotId);
        }
        // Ordinary primary-strength phase boundaries also need exact clock
        // evidence before awarding intensity. Specialized schemes already
        // have their own clock/strength guards below. Recompute the ordinary
        // boundary with annotated receipts; never alter persisted evidence.
        if(reviewed.reason==='PHASE_INTENSITY_INCREASE'&&!curve&&!p.strengthScheme&&p.progressionMethod!=='e1rm'){
            const clock=strengthHistory();
            if(clock.status!=='clock_evidence_ready')return fail('STRENGTH_CLOCK_EVIDENCE_REQUIRED',clock);
            const annotated=new Map(clock.history.map(r=>[r.receiptId,r]));
            if(annotated.get(reviewed.referenceId)?.clockInterruptedExposure===true){
                reviewed=reviewBoundaryLoads({identity,context:progressionContext,inventory:b.inventory,
                    history:history.map(r=>annotated.get(r.receiptId)??r),asOf:request.issuedAt,
                    loadingMode:p.loadingMode??'external_load',role:p.role});
            }
        }
        if(reviewed.status==='progression_review'&&reviewed.referenceId&&
            (curve||p.strengthScheme||p.progressionMethod==='e1rm')&&b.strengthBasis===undefined&&
            b.restoration?.approved!==true&&progressionContext.phase!=='recovery'&&curve?.stage!=='taper'){
            const clock=strengthHistory();
            if(clock.status!=='clock_evidence_ready')return fail('STRENGTH_CLOCK_EVIDENCE_REQUIRED',clock);
            const annotated=new Map(clock.history.map(r=>[r.receiptId,r]));
            const evidence=reviewStrengthEvidence({identity,unit:inventory.unit,
                history:history.map(r=>annotated.get(r.receiptId)??r),asOf:request.issuedAt,
                scheme:p.strengthScheme,progressionContext});
            if(evidence.status==='evidence_unresolved')return fail('STRENGTH_EVIDENCE_REVIEW_REQUIRED',evidence);
            reviewed=constrainStrengthIncrease(reviewed,evidence,inventory,p.strengthScheme);
            if(reviewed.status==='progression_review'&&evidence.status==='evidence_limited')
                reviewed={...reviewed,evidence:{...reviewed.evidence,strengthTrend:evidence}};
        }
        if((reviewed.status!=='progression_review'||reviewed.targets.length!==e.sets)&&b.findLoad===true&&loadCanBeFoundInWorkout(reviewed)&&
            b.calibrationLoad===undefined&&b.positionBaselines===undefined&&b.restoration===undefined&&b.strengthBasis===undefined&&
            b.manualPrescription===undefined&&b.manualInventory===undefined&&b.injuryReturn===undefined&&
            !accessoryBoundary&&!legacyExit&&!reviewedCustomRestoration&&!legacyAdvanced&&!shadow&&!returning&&!temporaryRequest&&
            returnHistory.status==='ordinary_history'&&!p.advancedTechnique&&!p.percentageProtocol&&!manualTargets(p)&&
            (p.loadingMode==='bodyweight'?inventory.loads.includes(0):(p.loadingMode??'external_load')==='external_load'&&inventory.loads.some(n=>n>0))&&
            !latestVisitFlagged(history,identity,inventory.unit)){
            // No target can be derived from what was done (sets left out, a
            // lift skipped, reps missed before a changed prescription). The
            // athlete picks the weight in the workout, starting from the last
            // one; it is evidence from there on. Nothing is increased.
            if(p.loadingMode==='bodyweight'&&progressionContext.method==='ladder'){
                timingExercises.push({...e});
                exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,progressionContext,
                    ...(customCatalog?{customCatalog:structuredClone(customCatalog)}:{}),
                    targets:Array.from({length:e.sets},()=>({kind:'working',owner:'prescription',load:0,unit:inventory.unit,reps:p.reps[0],rir:p.rir,restSeconds:p.restSeconds}))});
                reviews.push({slotId:e.slotId,reason:'LOAD_FOUND_IN_WORKOUT',referenceId:null});
                continue;
            }
            const strength=['primary_strength','secondary_strength'].includes(p.role);
            const enabled=plan.preferences.includeWarmups!==false&&strength;
            const warmups=strength?firstExposureWarmups({role:p.role,unit:inventory.unit,enabled}):[];
            const ordinary=p.loadingMode!=='bodyweight'&&(strength?!request.shortSession&&!customCatalog&&!(session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId)):
                !p.strengthScheme&&!curve&&['double','dynamic','linear'].includes(progressionContext.method));
            const setupSeconds=ordinary?strength?warmupSetupSeconds(e,warmups):e.setupSeconds:null;
            if(ordinary&&setupSeconds!==null){
                timingExercises.push(strength?{...e,setupSeconds}:{...e});
                exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,
                    ...(p.strengthScheme?{strengthScheme:structuredClone(p.strengthScheme)}:{progressionContext}),
                    ...(customCatalog?{customCatalog:structuredClone(customCatalog)}:{}),
                    firstExposureLoad:strength?{policyVersion:'first-strength-discovery-v1',inventory:structuredClone(b.inventory),warmups:enabled}:
                        {policyVersion:'first-exposure-load-v2',inventory:structuredClone(b.inventory)},
                    targets:[...warmups,...Array.from({length:e.sets},(_,i)=>{const row=p.strengthScheme?.rows[i];
                        return {kind:'working',owner:'prescription',load:null,unit:inventory.unit,reps:row?.reps[0]??p.reps[0],
                            rir:row?.rir??p.rir,restSeconds:p.restSeconds,...(row?{strengthSetKind:row.kind,repRange:[...row.reps]}:{})};})]});
                reviews.push({slotId:e.slotId,reason:'LOAD_FOUND_IN_WORKOUT',referenceId:null});
                continue;
            }
        }
        if(reviewed.status!=='progression_review'||reviewed.targets.length!==e.sets)
            return fail('LOAD_REVIEW_REQUIRED',{slotId:e.slotId,reviewed,...(injuryReturnAvailability?{injuryReturnAvailability}:{}),...(unperformedBoundary&&exactFirstHistory.length&&exactFirstHistory.every(h=>h.sets?.every(r=>r.status==='skipped'))?{
                firstExposureDiagnostic:{...firstExposureEligibility,
                    historyChecks:exactFirstHistory.map(h=>({firstExposure:h.firstExposureLoad==='first-exposure-load-v2',
                        verified:h.verified===true,completed:h.completed===true,samePhase:h.progressionContext?.phase===progressionContext.phase,
                        exactCount:h.sets?.length===h.plannedWorkingSets,snapshotExists:!!workspace.finishedWorkouts?.some(w=>w.workoutId===h.workoutId),
                        knownEvidence:checkKnownEvidence(identity,inventory.unit,h.receiptId)}))}
            }:{})});
        const sourceProblem=checkKnownEvidence(identity,inventory.unit,reviewed.referenceId);
        if(sourceProblem)return fail(sourceProblem,e.slotId);
        // An explicitly changed personal method must use a replayable actual
        // exposure on its exact saved definition and physical identity.
        // Calibration of genuinely new stock remains the ordinary explicit
        // path; a legacy or incomplete exposure cannot masquerade as a
        // verified change of method.
        if(customCatalog&&reviewed.referenceId){
            const reference=history.find(r=>r.receiptId===reviewed.referenceId);
            if(customCatalog.schemaVersion===3){
                // Independent planned fatigue metadata and identity are
                // plan-owned, not borrowed from a Quick or other plan.
                const snapshots=(workspace.finishedWorkouts??[]).filter(s=>s.workoutId===reference?.workoutId);
                const replay=snapshots.length===1?restoreWorkout(snapshots[0]):null;
                const exact=replay?.status==='session_ready'?replay.state.issuance.exercises.find(x=>
                    Object.keys(identity).every(k=>x.identity?.[k]===identity[k])):null;
                const priorReceipts=replay?.status==='session_ready'?workoutReceipts(replay.state):null;
                if(!reference||reference.planId!==plan.id||!exact||
                    JSON.stringify(exact.customCatalog)!==JSON.stringify(customCatalog)||
                    replay.state.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snapshots[0])||
                    priorReceipts?.status!=='receipts_ready'||
                    !priorReceipts.receipts.some(r=>JSON.stringify(r)===JSON.stringify(reference)))
                    return fail('EXACT_INDEPENDENT_PLANNED_PROGRESSION_SOURCE_REQUIRED',e.slotId);
            }
            const priorMethodRow=reference?.planId===plan.id?plan.weeks.find(w=>w.id===reference.weekId)?.sessions
                .find(s=>s.dayId===reference.dayId)?.exercises.find(x=>x.slotId===e.slotId&&x.exerciseId===e.exerciseId):null;
            // The subsequent canonical week is also a real boundary after
            // a week-local override. Preserve the same evidence fence on
            // exit, rather than treating a prior dynamic set as a new PR.
            if((e.reviewedPrescription?.method!==undefined||priorMethodRow?.reviewedPrescription?.method!==undefined)&&
                reference?.progressionContext?.method!==progressionContext.method){
                const completed=workspace.finishedWorkouts?.find(w=>w.workoutId===reference?.workoutId);
                const exact=completed?.issuance?.exercises?.find(x=>Object.keys(identity).every(k=>x.identity?.[k]===identity[k]));
                if(!reference||!exact||JSON.stringify(exact.customCatalog)!==JSON.stringify(customCatalog)||
                    reference.shortened||reference.temporarySession||reference.temporaryLoad!==undefined||reference.mixedEquipment||
                    reference.interruptionReturn||reference.manualEffort||reference.timeLimitedSession||reference.clockInterruptedExposure||
                    reference.sets.some(s=>s.status!=='performed'||s.recordIneligible||s.rir===null))
                    return fail('EXACT_PERSONAL_METHOD_BOUNDARY_EXPOSURE_REQUIRED',e.slotId);
                if(reviewed.reason!=='CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD')
                    return fail('EXACT_PERSONAL_METHOD_BOUNDARY_HOLD_REQUIRED',e.slotId);
            }
        }
        if(reviewed.targets.some(t=>!inventory.loads.includes(loadHundredths(t.load))))
            return fail('TARGET_LOAD_NOT_AVAILABLE',e.slotId);
        if(sharedStrengthMode!=='off'&&p.role?.endsWith('_strength')){
            const clock=strengthHistory();
            if(clock.status!=='clock_evidence_ready')return fail('STRENGTH_CLOCK_EVIDENCE_REQUIRED',clock);
            const shared=reviewSharedStrength({identity,unit:inventory.unit,history:clock.history,
                asOf:request.issuedAt,catalog:request.sharedStrength?.catalog??[]});
            if(shared.status!=='shared_strength_ready')return fail('SHARED_STRENGTH_REVIEW_REQUIRED',{slotId:e.slotId,shared});
            if(sharedStrengthMode==='guard'&&returnHistory.status==='ordinary_history'&&
                !p.progressionSelection?.source?.startsWith('manual')&&
                (curve||p.strengthScheme||p.progressionMethod==='e1rm')&&
                b.strengthBasis===undefined&&b.restoration?.approved!==true&&
                progressionContext.phase!=='recovery'&&curve?.stage!=='taper'){
                const baseline=history.find(r=>r.receiptId===reviewed.referenceId&&
                    Object.keys(identity).every(k=>r.identity?.[k]===identity[k])&&r.unit===inventory.unit);
                reviewed=constrainSharedStrength(reviewed,shared,inventory,baseline,p.strengthScheme);
            }
            reviewed={...reviewed,evidence:{...reviewed.evidence,sharedStrength:reviewed.evidence?.sharedStrength??{...shared,limited:false}}};
        }
        // Shared snapshots protect authored set/rep prescriptions, not an
        // unsafe progression after a local adverse extension. Preserve the
        // same replay-based guard on portable ordinary accessory exposures.
        const portableAccessory=plan.sharedImport?.policyVersion==='pursuit-shared-cycle-v2'&&
            p.policyVersion==='shared-prescription-v1'&&['hypertrophy_compound','hypertrophy_isolation'].includes(p.role);
        if(!accessoryBoundary&&!p.strengthScheme&&!curve&&!owned(p)&&
            p.progressionSelection?.source!=='manual'&&!e.userOwned&&
            (portableAccessory||!e.protected&&!week.protectedSlotIds?.includes(e.slotId))&&
            returnHistory.status==='ordinary_history'&&!injuryReturn){
            reviewed=constrainAmplifierProgression({workspace,reviewed,identity,unit:inventory.unit,
                context:progressionContext,inventory});
            if(reviewed.status!=='progression_review')
                return fail('AMPLIFIER_PROGRESSION_REVIEW_REQUIRED',{slotId:e.slotId,reviewed});
        }
        if(!accessoryBoundary&&(p.strengthScheme||curve||p.progressionMethod==='e1rm')&&
            !owned(p)&&p.progressionSelection?.source!=='manual'&&!e.userOwned&&!e.protected&&
            !week.protectedSlotIds?.includes(e.slotId)&&returnHistory.status==='ordinary_history'&&
            b.strengthBasis===undefined&&b.restoration?.approved!==true&&progressionContext.phase!=='recovery'&&curve?.stage!=='taper'){
            const clock=strengthHistory();
            if(clock.status!=='clock_evidence_ready')return fail('STRENGTH_CLOCK_EVIDENCE_REQUIRED',clock);
            reviewed=constrainClockStrengthProgression(reviewed,clock.history,inventory,p.strengthScheme);
            if(reviewed.status!=='progression_review')return fail('STRENGTH_CLOCK_CAPACITY_REVIEW_REQUIRED',{slotId:e.slotId,reviewed});
        }
        if(returnHistory.status==='temporary_return_review'){
            // Prior normal performance can be reconsidered, but a temporary
            // exposure cannot award an increase. Explicit approval includes
            // the actual next prescription, not a blanket return toggle.
            if(reviewed.targets.some((t,i)=>!returnHistory.originalTargets[i]||
                t.load>returnHistory.originalTargets[i].load))
                return fail('TEMPORARY_RETURN_REQUIRES_CALIBRATION',e.slotId);
            const review={policyVersion:'temporary-return-v1',workspaceRevision:workspace.revision,
                planId:plan.id,planRevision:plan.revision,sessionId:today.next.id,issuedAt:request.issuedAt,
                slotId:e.slotId,temporaryReceiptIds:returnHistory.temporaryReceiptIds,
                baselineReceiptId:returnHistory.baselineReceiptId,targets:structuredClone(reviewed.targets)};
            if(b.temporaryReturn?.accepted!==true||JSON.stringify(b.temporaryReturn.review)!==JSON.stringify(review))
                return fail('TEMPORARY_RETURN_REVIEW_REQUIRED',review);
        }
        let temporaryLoad=null;
        if(temporaryRequest?.slotIds.includes(e.slotId)){
            if(!p.role?.endsWith('_strength')||p.progressionSelection?.source==='manual'||
                p.advancedTechnique||curve?.stage==='taper'||b.restoration?.approved||
                (session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId)))
                return fail('TEMPORARY_LOAD_SLOT_UNSUPPORTED',e.slotId);
            if(!readiness.signals.some(s=>s.kind==='combined_stress_budget'||
                (s.kind==='recent_overlapping_hard_work'&&s.slotId===e.slotId)))
                return fail('TEMPORARY_LOAD_NO_RELEVANT_SIGNAL',e.slotId);
            temporaryLoad=reviewTemporaryLoads({targets:reviewed.targets,inventory:b.inventory,
                referenceId:reviewed.referenceId??null,topBackoff:!!p.strengthScheme});
            if(temporaryLoad.status!=='temporary_load_review')return fail('TEMPORARY_LOAD_UNRESOLVED',{slotId:e.slotId,review:temporaryLoad});
            temporaryReviews.push({slotId:e.slotId,review:temporaryLoad});
        }
        // Retain a local exposure hold until the exact prior adverse
        // receipt and two consecutive tolerated held workouts are reviewed.
        // An authored protocol is still optional runtime work. Preserve
        // its saved prescription, but do not let its source bypass a
        // verified local adverse exposure. Manually owned target issuance
        // has its separate explicit review path above.
        const holdReview=p.advancedTechnique&&['automatic','authored','manual'].includes(p.techniqueContext?.source)?
            reviewAutomaticAmplifierHold({workspace,identity,unit:inventory.unit,context:progressionContext,
                asOf:request.issuedAt,type:p.advancedTechnique.type,guard:reviewed.evidence?.amplifierGuard}):
            {status:'hold_review',hold:null};
        if(holdReview.status!=='hold_review')
            return fail('AMPLIFIER_EXPOSURE_HOLD_REVIEW_REQUIRED',{slotId:e.slotId,review:holdReview});
        const amplifierHold=holdReview.hold;
        // An active injury on the lift's area skips its planned extension (Dec 29).
        const injuryHold=p.advancedTechnique&&!amplifierHold?injuryAmplifierHold(workspace,identity.exerciseId,p.advancedTechnique.type):null;
        const targets=(temporaryLoad?.targets??reviewed.targets).map(({position,...t})=>({...t,kind:'working',
            owner:'prescription',restSeconds:p.restSeconds}));
        const warmups=reviewWarmups({role:p.role,workingTargets:targets,inventory:b.inventory,
            enabled:plan.preferences.includeWarmups!==false,loadingMode:p.loadingMode??'external_load',
            paired:(session.executionGroups??[]).some(g=>g.kind==='superset'&&g.optionIds.includes(e.slotId))});
        if(warmups.status!=='warmup_ready')return fail('WARMUP_REVIEW_REQUIRED',{slotId:e.slotId,warmups});
        const setupSeconds=warmupSetupSeconds(e,warmups.targets);
        if(setupSeconds===null)return fail('WORKOUT_TIMING_UNRESOLVED',e.slotId);
        timingExercises.push({...e,setupSeconds});
        // Live coaching is optional, locally derived and isolated from
        // strength schemes, recovery/temporary work and authored protocols.
        const liveEligible=(plan.preferences.liveAdjustmentEnabled===true||plan.preferences.adaptiveRestEnabled===true)&&
            ['hypertrophy_accumulation','mixed_accumulation'].includes(progressionContext.phase)&&
            ['hypertrophy_compound','hypertrophy_isolation'].includes(p.role)&&
            ['double','dynamic','ladder'].includes(progressionContext.method)&&
            (p.loadingMode??'external_load')==='external_load'&&
            !returning&&!accessoryBoundary&&!curve&&!temporaryLoad&&!injuryReturn&&temporaryRequest===undefined&&
            request.shortSession===undefined&&!p.strengthScheme&&!p.advancedTechnique&&
            p.owner!=='manual'&&p.progressionSelection?.source!=='manual'&&
            !Object.values(p.ownership??{}).includes('user')&&!e.userOwned&&!e.protected&&
            !week.protectedSlotIds?.includes(e.slotId)&&
            !(session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId))&&
            targets.every(t=>t.load>0&&!t.repBridge&&!t.failure&&!t.amrap);
        exercises.push({identity,unit:inventory.unit,role:p.role,activeSeconds:e.activeSeconds,
            ...(customCatalog?{customCatalog:structuredClone(customCatalog)}:{}),
            ...(['primary_strength','secondary_strength'].includes(p.role)&&!temporaryLoad&&
                (!p.strengthScheme&&!progressionContext.straightCurve&&progressionContext.method==='double'||
                    p.role==='primary_strength'&&p.strengthScheme?.phase==='strength_accumulation'&&
                    (!p.strengthScheme.curve||p.strengthScheme.curve.week===1))?{warmupsEnabled:plan.preferences.includeWarmups!==false&&
                    (p.loadingMode??'external_load')==='external_load'}:{}),
            ...(liveEligible?{livePolicy:{enabled:plan.preferences.liveAdjustmentEnabled===true,
                ...(plan.preferences.adaptiveRestEnabled===true?{adaptiveRest:true}:{}),
                ...(plan.preferences.lighterLoadsEnabled===true?{lighterLoads:true}:{}),role:p.role,method:progressionContext.method,
                reps:[...p.reps],rir:p.rir,inventory:structuredClone(b.inventory)}}:{}),
            ...(temporaryLoad?{temporaryLoad:structuredClone(temporaryLoad)}:{}),
            ...(injuryReturn?{injuryReturn:structuredClone(injuryReturn)}:{}),
            ...(reviewed.reason==='REVIEWED_PRODUCTIVE_REENTRY_CALIBRATION'?{productiveReentryCalibration:structuredClone(reviewed.calibration)}:{}),
            ...(reviewed.reason==='REVIEWED_OMITTED_PRODUCTIVE_CALIBRATION'?{omittedProductiveCalibration:structuredClone(reviewed.calibration)}:{}),
            ...(p.strengthScheme?{strengthScheme:structuredClone(p.strengthScheme)}:{progressionContext}),targets:[...warmups.targets,...targets],...(amplifierHold?{amplifierHold}:{}),...(holdReview.reentry&&!injuryHold?{amplifierReentry:structuredClone(holdReview.reentry)}:{}),...(p.advancedTechnique&&!amplifierHold&&!injuryHold?{technique:{
                protocol:structuredClone(p.advancedTechnique),inventory:structuredClone(b.inventory)}}:{}),...(injuryHold?{injuryAmplifierHold:injuryHold}:{})});
        // Fixed stock is an inventory fact, not a different progression
        // method. Expose the exact replay-checked receipt behind this review
        // for both straight and positional methods, including changed
        // weekly prescriptions. Never infer a previous actual from a target.
        const zeroBodyweight=p.loadingMode==='bodyweight'&&p.progressionMethod==='ladder'&&
            b.inventory?.kind==='exact'&&b.inventory.loads?.length===1&&b.inventory.loads[0]===0&&
            targets.every(t=>t.load===0);
        const exactSource=((p.loadingMode??'external_load')==='external_load'||zeroBodyweight)&&!temporaryLoad&&
            returnHistory.status==='ordinary_history'&&!accessoryBoundary&&reviewed.referenceId?
            history.find(r=>r.receiptId===reviewed.referenceId&&r.planId===plan.id&&r.unit===inventory.unit&&
                Object.keys(identity).every(k=>r.identity?.[k]===identity[k])&&
                (!zeroBodyweight||r.progressionContext?.method==='ladder'&&r.sets?.every(s=>s.load===0))):null;
        const fixedSource=!zeroBodyweight&&b.inventory?.kind==='exact'&&b.inventory.loads?.length===1?exactSource:null;
        // Presentation-only evidence for ordinary same-plan, same-slot
        // progression on multi-weight equipment. The canonical review and
        // known-workout replay above already verified the selected receipt.
        // Do not imply comparable performance for partial or adverse sets,
        // mixed equipment, or other specialized transition paths.
        const performanceReference=exactSource?.verified===true&&exactSource.completed===true&&
            !exactSource.mixedEquipment&&!exactSource.temporarySession&&!exactSource.shortened&&!exactSource.timeLimitedSession&&
            !exactSource.percentageProtocol&&!exactSource.legacyPercentage&&!exactSource.legacyAdvancedIssuance&&
            (exactSource.progressionContext||exactSource.strengthScheme)&&
            Number.isSafeInteger(exactSource.plannedWorkingSets)&&exactSource.plannedWorkingSets>0&&
            exactSource.sets?.length===exactSource.plannedWorkingSets&&
            new Set(exactSource.sets.map(s=>s.position)).size===exactSource.plannedWorkingSets&&
            exactSource.sets.every(s=>s.status==='performed'&&Number.isSafeInteger(s.position)&&s.position>=1&&s.position<=exactSource.plannedWorkingSets&&
                loadHundredths(s.load)!==null&&Number.isSafeInteger(s.reps)&&s.reps>0&&
                !s.pain&&!s.interrupted&&!s.nonComparable&&!s.techniqueBreakdown)?
            {receiptId:exactSource.receiptId,completedAt:exactSource.completedAt,unit:exactSource.unit,
                previousPrescription:structuredClone(exactSource.strengthScheme??exactSource.progressionContext),
                previousKind:exactSource.strengthScheme?'top_backoff':'ordinary',
                ...(zeroBodyweight?{loadingMode:'bodyweight'}:{}),
                actualSets:[...exactSource.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir,
                    ...(s.strengthSetKind?{strengthSetKind:s.strengthSetKind}:{})}))}:null;
        const fixedStockReference=fixedSource?.verified===true&&fixedSource.completed===true&&
            fixedSource.progressionContext&&fixedSource.sets?.length===fixedSource.plannedWorkingSets&&
            fixedSource.sets.every(s=>s.status==='performed'&&loadHundredths(s.load)===inventory.loads[0]&&
                Number.isSafeInteger(s.reps)&&s.reps>0)&&
            targets.every(t=>loadHundredths(t.load)===inventory.loads[0])?
            {load:inventory.loads[0]/100,unit:inventory.unit,
                previousContext:structuredClone(fixedSource.progressionContext),currentContext:structuredClone(progressionContext),
                actualSets:[...fixedSource.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir}))}:null;
        reviews.push({slotId:e.slotId,reason:reviewed.reason,referenceId:reviewed.referenceId??null,
            ...(reviewed.reason==='REVIEWED_PRODUCTIVE_REENTRY_CALIBRATION'?{productiveReentryCalibration:structuredClone(reviewed.calibration)}:{}),
            ...(reviewed.reason==='REVIEWED_OMITTED_PRODUCTIVE_CALIBRATION'?{omittedProductiveCalibration:structuredClone(reviewed.calibration)}:{}),
            ...(fixedStockReference?{fixedStockReference}:performanceReference?{performanceReference}:{}),
            ...(reviewed.evidence?.reviewedNativeHardMissReduction&&performanceReference?
                {nativeHardMissReduction:structuredClone(reviewed.evidence.reviewedNativeHardMissReduction)}:{}),
            // Replay-checked receipt from the same exact physical scope. The
            // progression authority distinguishes actuals from issued omissions.
            ...(reviewed.reason==='HOLD_AFTER_TIME_LIMITED_EXPOSURE'&&reviewed.evidence?.heldBridgePositions?.length?
                {shortBridgeReference:{receiptId:reviewed.referenceId,
                    observedPositions:[...reviewed.evidence.observedPositions],omittedPositions:[...reviewed.evidence.omittedPositions],
                    heldBridgePositions:[...reviewed.evidence.heldBridgePositions]}}:{}),
            ...(['HOLD_AFTER_TIME_LIMITED_EXPOSURE','SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD'].includes(reviewed.reason)&&!reviewed.evidence?.heldBridgePositions?.length&&reviewed.evidence?.omittedPositions?.length?
                {shortOmissionReference:{receiptId:reviewed.referenceId,
                    observedPositions:[...reviewed.evidence.observedPositions],omittedPositions:[...reviewed.evidence.omittedPositions]}}:{}),
            // The positional authority already evaluated each exact set.
            // Expose its decisions without reinterpreting or transferring load.
            ...(reviewed.reason==='POSITIONAL_DOUBLE_PROGRESSION'&&Array.isArray(reviewed.evidence)&&reviewed.evidence.length===e.sets?
                {positionDecisions:reviewed.evidence.map(d=>({position:d.position,reason:d.reason,...(d.observedLoad!==undefined?{observedLoad:d.observedLoad,observedReps:d.observedReps,observedRir:d.observedRir}:{})}))}:{}),
            ...(reviewed.evidence?.intensityHold?{intensityHold:reviewed.evidence.intensityHold}:{}),
            ...(reviewed.evidence?.clockStrengthGuard?{clockStrengthGuard:structuredClone(reviewed.evidence.clockStrengthGuard)}:{}),
            ...(reviewed.evidence?.strengthTrend?{strengthTrend:structuredClone(reviewed.evidence.strengthTrend)}:{}),
            ...(reviewed.evidence?.amplifierGuard?{amplifierGuard:structuredClone(reviewed.evidence.amplifierGuard)}:{}),
            ...(amplifierHold?{amplifierHold:structuredClone(amplifierHold)}:{}),
            ...(holdReview.reentry?{amplifierReentry:structuredClone(holdReview.reentry)}:{}),
            ...(reviewed.evidence?.sharedStrength?{sharedStrength:structuredClone(reviewed.evidence.sharedStrength)}:{})});
    }
    if(request.equipment.some(b=>b.injuryReturn!==undefined&&!exercises.some(e=>e.identity.slotId===b.slotId&&e.injuryReturn)))
        return fail('INJURY_RETURN_SCOPE_UNSUPPORTED');
    if(temporaryRequest!==undefined){
        const review={policyVersion:'temporary-session-v1',readiness,adjustments:temporaryReviews};
        if(temporaryRequest.accepted!==true||JSON.stringify(temporaryRequest.review)!==JSON.stringify(review))
            return fail('EXACT_TEMPORARY_LOAD_REVIEW_REQUIRED',review);
    }
    if(request.shortSession!==undefined){
        const q=request.shortSession;
        // Personal exercise credit comes from the verified saved catalog,
        // never from a caller-supplied replacement definition. Ordinary
        // legacy catalog requests retain their existing compatibility.
        const shortCatalog=customRows.length?planCustomCatalog(source,q.catalog):q.catalog;
        if(!shortCatalog)return fail('EXACT_PLANNED_CUSTOM_CATALOG_REQUIRED');
        shortReview=reviewShortSession({session:{...session,exercises:timingExercises},protectedSlotIds:week.protectedSlotIds,
            catalog:shortCatalog,focus:plan.preferences.focus??[],maximumMinutes:q.maximumMinutes,
            overheadSeconds:week.audit?.days?.find(d=>d.dayId===session.dayId)?.overheadSeconds??420});
        if(shortReview.status!=='short_session_review'||q.accepted!==true||
            JSON.stringify(q.review)!==JSON.stringify(shortReview))return fail('EXACT_SHORT_SESSION_REVIEW_REQUIRED',shortReview);
    }
    if(discoverySlots?.length>1){
        const audit=week.audit?.days?.find(d=>d.dayId===session.dayId),cap=week.constructionLimits?.days?.find(d=>d.dayId===session.dayId);
        const added=timingExercises.reduce((n,e)=>n+Math.max(0,e.setupSeconds-session.exercises.find(x=>x.slotId===e.slotId).setupSeconds),0);
        if(audit&&cap&&audit.seconds+added>cap.maximumSeconds)return fail('CALIBRATION_EXCEEDS_AUDITED_SESSION_TIME',session.dayId);
    }
    if(shadow){
        const caps=plan.legacyPercentageMigration.sessionCaps;
        const cap=Array.isArray(caps)&&caps.find(c=>c.weekId===week.id&&c.dayId===session.dayId);
        const audit=week.audit?.days?.find(d=>d.dayId===session.dayId);
        const added=timingExercises.reduce((n,e)=>n+Math.max(0,e.setupSeconds-session.exercises.find(x=>x.slotId===e.slotId).setupSeconds),0);
        if(!cap||!int(cap.maximumSeconds,1,14400)||!audit||!int(audit.seconds,1,14400)||!int(added,0,14400)||
            audit.seconds+added>cap.maximumSeconds)
            return fail('LEGACY_PERCENTAGE_SHADOW_CLOCK_EXCEEDS_CAP',{dayId:session.dayId,plannedSeconds:audit?.seconds,added,maximumSeconds:cap?.maximumSeconds});
    }
    const issued=issueWorkout({workoutId:request.workoutId,planRevision:String(plan.revision),
        planId:plan.id,weekId:week.id,dayId:session.dayId,issuedAt:request.issuedAt,
        exercises,executionGroups:structuredClone(session.executionGroups??[]),
        ...(discoverySequence!==undefined?{percentageDiscoverySequence:discoverySequence}:{}),
        allowSupersets:(week.constructionLimits?.swapPolicy?.allowSupersets??plan.preferences.allowSupersets)===true,
        ...(shadow?{legacyPercentageShadow:true}:{}),
        ...(shortReview?{shortSession:shortReview}:{}),
        ...(sessionSubstitution?{sessionSubstitution:structuredClone(sessionSubstitution)}:{}),
        ...(readiness?{readiness:structuredClone(readiness)}:{}),
        ...(temporaryReviews.length?{temporarySession:true}:{}),
        ...(peakEvent?{peakEvent:structuredClone(peakEvent)}:{}),
        ...(returning?{interruptionReturn:structuredClone(interruption)}:{})});
    if(issued.status!=='session_ready')return fail('ISSUANCE_UNRESOLVED',issued.reason);
    const entry=plan.calendar.entries.find(e=>e.id===today.next.id);
    entry.status='issued';entry.workoutId=request.workoutId;entry.startedOn=request.today;
    if(scheduleMode(plan.calendar)==='flexible')entry.date=request.today;
    week.status='issued';plan.revision++;
    if(!validateCalendar(plan))return fail('ISSUED_CALENDAR_CONFLICT');
    const next=nextState(workspace,plan);next.activeWorkout=issued.state;
    return ready(next,'WORKOUT_ISSUED',{reviews,recoveryAdvisory:today.recoveryAdvisory,...(readiness?{readiness}:{}),...(peakEvent?{peakEvent}:{})});
}

// Persist every runtime event against the workspace revision. Finishing
// the runtime, publishing receipts and resolving the calendar are one
// replacement value for an atomic store, never three independent writes.
// Only registered equipment with no prior matching exposure may use
// explicit new-machine calibration. Returning to a known scope needs
// the normal history/progression review rather than a manual shortcut.
export function reviewScheduledEquipmentSwitch(workspace,request){
    if(workspace?.gymRegistry===undefined||request?.expectedWorkspaceRevision!==workspace.revision)
        return fail('REGISTERED_GYM_AND_CURRENT_WORKSPACE_REQUIRED');
    const replay=restoreWorkout(workspace.activeWorkout);
    if(replay.status!=='session_ready'||replay.state.status!=='active')return fail('ACTIVE_WORKOUT_REPLAY_REQUIRED');
    const state=replay.state,row=state.rows.find(r=>r.identity.slotId===request.slotId&&r.status==='pending')??state.rows.find(r=>r.identity.slotId===request.slotId);
    if(!row)return fail('ACTIVE_SLOT_REQUIRED');
    const b=reviewGymBinding(workspace,{slotId:request.slotId,exerciseId:row.identity.exerciseId,
        gymId:row.identity.gymId,equipmentInstanceId:request.equipmentInstanceId,attachmentId:request.attachmentId});
    if(b.status!=='gym_binding_ready')return b;
    const {inventory,...binding}=b.binding,identity={exerciseId:row.identity.exerciseId,...binding};
    const sameScope=x=>['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>x?.[k]===identity[k]);
    const local=state.rows.some(r=>r.kind==='working'&&r.status==='performed'&&sameScope(r.identity));
    if(local)return reviewUnstartedEquipmentSwitch(state,{expectedRevision:request.expectedRevision,slotId:request.slotId,
        identity,inventory,calibrationLoad:request.calibrationLoad,allowPartial:request.allowPartial===true,allowWarmups:request.allowWarmups===true,allowRampResize:request.allowRampResize===true,allowWarmupRestart:request.allowWarmupRestart===true,allowTechnique:request.allowTechnique===true,allowLiveCoaching:request.allowLiveCoaching===true,allowTopBackoff:request.allowTopBackoff===true,strengthBasis:request.strengthBasis});
    const all=(workspace.coachingReceipts??[]).filter(r=>sameScope(r.identity));
    if(all.some(r=>r.unit!==inventory.unit||!int(r.completedAt,1,state.issuance.issuedAt)))
        return fail('EXISTING_EQUIPMENT_UNIT_OR_TIME_REVIEW_REQUIRED');
    const matching=[...all].sort((a,b)=>b.completedAt-a.completedAt),latest=matching[0];
    const known=knownProgressionEvidence(workspace,state.issuance.issuedAt)(identity,inventory.unit,latest?.receiptId);
    if(known)return fail(known);
    let historyPartition;
    if(latest){
        if(request.calibrationLoad!==undefined)return fail('EXISTING_EQUIPMENT_CALIBRATION_FORBIDDEN');
        if(matching[1]?.completedAt===latest.completedAt)return fail('AMBIGUOUS_LATEST_RECEIPT');
        const snapshot=(workspace.finishedWorkouts??[]).find(w=>w.workoutId===latest.workoutId);
        if(!snapshot)return fail('EXISTING_EQUIPMENT_REPLAY_REQUIRED');
        const replayed=restoreWorkout(snapshot),receipts=replayed.status==='session_ready'?workoutReceipts(replayed.state):null;
        if(receipts?.status!=='receipts_ready'||!receipts.receipts.some(r=>JSON.stringify(r)===JSON.stringify(latest)))
            return fail('EXISTING_EQUIPMENT_REPLAY_REQUIRED');
        if(latest.mixedEquipment===true)historyPartition=receipts.receipts.filter(r=>r.identity.slotId===identity.slotId);
        const ex=replayed.state.issuance.exercises.find(e=>e.identity.slotId===identity.slotId);
        if(!ex||ex.technique||ex.amplifierHold||ex.amplifierReentry||
            replayed.state.executionGroups?.some(g=>g.optionIds.includes(identity.slotId))||
            snapshot.events.some(e=>e.type==='recover_clock'))return fail('EXISTING_EQUIPMENT_HISTORY_REQUIRES_SPECIALIZED_REVIEW');
    }
    return reviewUnstartedEquipmentSwitch(state,{expectedRevision:request.expectedRevision,slotId:request.slotId,
        identity,inventory,calibrationLoad:request.calibrationLoad,allowPartial:request.allowPartial===true,allowWarmups:request.allowWarmups===true,allowRampResize:request.allowRampResize===true,allowWarmupRestart:request.allowWarmupRestart===true,allowTechnique:request.allowTechnique===true,allowLiveCoaching:request.allowLiveCoaching===true,allowTopBackoff:request.allowTopBackoff===true,strengthBasis:request.strengthBasis,...(latest?{historyReceipt:latest}:{}) ,...(historyPartition?{historyPartition}:{})});
}
export function reviewScheduledEquipmentSwitchUndo(workspace,request){
    if(workspace?.gymRegistry===undefined||request?.expectedWorkspaceRevision!==workspace.revision)
        return fail('REGISTERED_GYM_AND_CURRENT_WORKSPACE_REQUIRED');
    const replay=restoreWorkout(workspace.activeWorkout);
    if(replay.status!=='session_ready')return fail('ACTIVE_WORKOUT_REPLAY_REQUIRED');
    return reviewEquipmentSwitchUndo(replay.state,request);
}
// Ad-hoc work is audited against the original issued week's limits but
// remains a distinct event and receipt, never a regenerated plan.
// outsidePlan: extra work the lifter did beyond today's plan (time, volume,
// phase or a second lift of a movement). It is logged, never prescribed.
function liveAdditionContext(workspace,request,{outsidePlan=false}={}){
    if(!validWorkspace(workspace)||request?.expectedWorkspaceRevision!==workspace.revision)return fail('WORKOUT_VIEW_STALE');
    const restored=restoreWorkout(workspace.activeWorkout),state=restored.state;
    if(restored.status!=='session_ready'||state.status!=='active'||request.expectedRevision!==state.revision)
        return fail('WORKOUT_VIEW_STALE');
    if(state.issuance.shortSession||state.issuance.temporarySession||state.issuance.interruptionReturn||state.issuance.peakEvent||
        state.issuance.legacyPercentageShadow||state.executionGroups?.length||state.issuance.executionGroups?.length||
        state.issuance.exercises.some(e=>e.technique||e.strengthScheme||e.percentageProtocol||e.legacyPercentage||e.legacyAdvancedIssuance||e.manualEffort)||
        state.rows.some(r=>r.kind==='extension'||r.manualWarmup||r.target.restSeconds!==r.issuedTarget.restSeconds)||
        state.events.some(e=>['switch_equipment','undo_equipment_switch'].includes(e.type)))
        return fail('LIVE_ADDITION_REQUIRES_ORDINARY_WORKOUT');
    const journal=readInjuryJournal(workspace);
    if(journal.status!=='injury_journal_ready'||journal.active.length)return fail('LIVE_ADDITION_REQUIRES_UNRESTRICTED_WORKOUT');
    // The workout's day as it was issued, with its edits (week-swaps.mjs).
    const plan=planFor(workspace,state.issuance.planId),week=weekWithEdits(plan,plan?.weeks.find(w=>w.id===state.issuance.weekId),EXERCISES,state.issuance.dayId);
    const day=week?.sessions.find(s=>s.dayId===state.issuance.dayId),limits=week?.constructionLimits,policy=limits?.swapPolicy;
    if(!day||week.status!=='issued'||!outsidePlan&&(!['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(week.phase)||
        !policy||week.audit?.status!=='pass'||!limits.days.some(d=>d.dayId===day.dayId)))
        return fail('LIVE_ADDITION_REQUIRES_AUDITED_PRODUCTIVE_SESSION');
    const gyms=new Set(state.rows.map(r=>r.identity.gymId)),saved=readGymRegistry(workspace);
    if(saved.status!=='gym_registry_ready')return fail('LIVE_ADDITION_EXACT_GYM_REQUIRED');
    // Lifts whose weights aren't set up (machines with no registered stack)
    // are logged under their gym's unconfigured scope. They belong to the same
    // gym, so they don't block a swap or addition of a registered lift there.
    const registeredGyms=new Set(state.rows.filter(r=>!isUnconfiguredWorkoutIdentity(r.identity)).map(r=>r.identity.gymId));
    if(registeredGyms.size!==1)return fail('LIVE_ADDITION_EXACT_GYM_REQUIRED');
    const gym=saved.registry.gyms.find(g=>g.active&&registeredGyms.has(g.id));
    if(!gym||state.rows.some(r=>isUnconfiguredWorkoutIdentity(r.identity)&&unconfiguredDefaultGymId(r.identity)!==gym.id))
        return fail('LIVE_ADDITION_EXACT_GYM_REQUIRED');
    const custom=liveCustomExerciseSnapshots(workspace),baseCatalog=planCustomCatalog(plan),auditCatalog=baseCatalog&&mergeHistoricalCustomCatalog(baseCatalog,[state]);
    if(!custom||!auditCatalog)return fail('LIVE_ADDITION_CUSTOM_CATALOG_REVIEW_REQUIRED');
    const byId=new Map([...auditCatalog,...custom.map(x=>x.entry)].map(e=>[e.id,e])),existing=workoutExercises(state);
    const existingIds=new Set(existing.map(e=>e.identity.exerciseId)),families=new Set(existing.map(e=>byId.get(e.identity.exerciseId)?.movementFamily));
    const allowed=policy?.dayEquipment?.find(d=>d.dayId===day.dayId)?.equipment??(outsidePlan?gym.equipment:[]);
    const supports=(ex,eq)=>[ex.equipment,...(ex.equipmentAlternatives??[])].some(group=>group.every(k=>eq.includes(k)));
    const options=[];
    // A barbell lift the lifter adds beyond the day's barbell limit is allowed
    // (it's their own work) and carries the count, so the add can warn.
    const barbellLimit=week.constructionLimits?.days?.find(d=>d.dayId===day.dayId)?.maxBarbellVisits??Infinity,
        barbellLifts=existing.filter(e=>byId.get(e.identity.exerciseId)?.flags?.barbell).length;
    for(const m of gym.movements){
        const ex=byId.get(m.exerciseId),customCatalog=custom.find(x=>x.entry.id===m.exerciseId);
        if(m.exerciseId.startsWith('custom:')&&!customCatalog)continue;
        const excluded=policy?.excludedExerciseIds??[];
        // Outside the plan, a barbell lift can be added too: it's the lifter's
        // extra work, logged as done, and the plan's barbell limits don't apply.
        if(!ex||!ex.flags||!outsidePlan&&ex.flags.barbell||ex.flags.bodyweight||existingIds.has(ex.id)||!outsidePlan&&families.has(ex.movementFamily)||
            excluded.includes(ex.id)||customCatalog&&excluded.includes(customCatalog.definition.baseExerciseId)||!supports(ex,allowed)||!supports(ex,gym.equipment))continue;
        const role=ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation';
        const p=visitPrescription(ex,role,week.phase,week.weekInBlock,plan.weeks.filter(w=>w.blockId===week.blockId).length)??
            (outsidePlan?{reps:[6,20],rir:2,restSeconds:role==='hypertrophy_isolation'?90:150}:null);
        if(!p)continue;
        for(const v of m.variants.filter(v=>v.active)){
            const raw=gym.stocks.find(s=>s.id===v.stockId)?.inventory,stock=resolveLoadInventory(raw);
            const loads=stock.loads.filter(n=>n>0);
            if(stock.status!=='inventory_ready'||!loads.length)continue;
            for(const attachmentId of v.attachments)options.push({exerciseId:ex.id,name:ex.name,gymId:gym.id,gymLabel:gym.label,equipmentInstanceId:v.id,
                equipmentLabel:v.label,attachmentId,unit:stock.unit,loads:loads.map(n=>n/100),role,
                reps:p.reps,rir:Math.max(1,p.rir),restSeconds:p.restSeconds,...(customCatalog?{customCatalog}: {}),
                ...(outsidePlan&&ex.flags.barbell&&barbellLifts+1>barbellLimit?{barbellLimit:{lifts:barbellLifts+1,limit:barbellLimit}}:{})});
        }
    }
    // Outside the plan, a bodyweight lift is offered even when the gym lists
    // no movement for it: it is logged at zero added load under the gym's
    // unrecorded scope. Gear the gym doesn't list (a pull-up bar, a dip
    // station) is named on the option rather than hiding the lift. Lifts
    // that take external load (assisted machines, bands, a dumbbell) stay
    // with their registered stock above.
    if(outsidePlan){
        const unit=state.rows.find(r=>r.kind==='working')?.target.unit??'lb',offered=new Set(options.map(o=>o.exerciseId));
        const own=new Set(['bodyweight','pullup_bar','pullup','dip']),gear=[...gym.equipment,'bodyweight'];
        for(const ex of EXERCISES){
            if(!ex.flags?.bodyweight||offered.has(ex.id)||existingIds.has(ex.id)||(policy?.excludedExerciseIds??[]).includes(ex.id))continue;
            const groups=[ex.equipment,...(ex.equipmentAlternatives??[])].filter(g=>g.every(k=>own.has(k)));
            if(!groups.length)continue;
            const binding=unconfiguredWorkoutBinding({slotId:'live-add-option',exerciseId:ex.id,unit,defaultGymId:gym.id});
            if(!binding)continue;
            const role=ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation';
            const p=visitPrescription(ex,role,week.phase,week.weekInBlock,plan.weeks.filter(w=>w.blockId===week.blockId).length)??
                {reps:[6,20],rir:2,restSeconds:role==='hypertrophy_isolation'?90:150};
            const missing=groups.some(g=>g.every(k=>gear.includes(k)))?null:[...new Set(groups[0].filter(k=>k!=='bodyweight'))];
            options.push({exerciseId:ex.id,name:ex.name,gymId:binding.gymId,gymLabel:gym.label,equipmentInstanceId:binding.equipmentInstanceId,
                equipmentLabel:'Bodyweight',attachmentId:binding.attachmentId,unit,loads:[0],role,reps:p.reps,rir:Math.max(1,p.rir),restSeconds:p.restSeconds,
                bodyweight:true,...(missing?{gearMissing:missing}:{})});
        }
    }
    return {status:'live_addition_context_ready',state,plan,week,day,options,auditCatalog,registryRevision:saved.registry.revision};
}
// Manual live additions never create an automatic progression exposure.
// A repeat custom addition may display its last exact, replay-verified
// physical equipment receipt, even when the available stock has changed.
export function reviewCustomLiveAdditionReference(workspace,scope,asOf){
    const fields=['exerciseId','gymId','equipmentInstanceId','attachmentId'];
    const sameScope=r=>r?.unit===scope?.unit&&fields.every(k=>r.identity?.[k]===scope?.[k]);
    if(!validWorkspace(workspace)||!scope?.exerciseId?.startsWith('custom:')||!fields.every(k=>key(scope[k]))||
        !['lb','kg'].includes(scope.unit)||!int(asOf,1,Number.MAX_SAFE_INTEGER))return {status:'unavailable'};
    const matches=(workspace.coachingReceipts??[]).filter(sameScope);
    if(matches.some(r=>!int(r.completedAt,1,Number.MAX_SAFE_INTEGER)||r.completedAt>asOf))return {status:'unavailable'};
    if(!matches.length)return {status:'no_verified_reference'};
    const latest=Math.max(...matches.map(r=>r.completedAt)),candidates=matches.filter(r=>r.completedAt===latest);
    if(candidates.length!==1)return {status:'unavailable'};
    const receipt=candidates[0],snapshots=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===receipt.workoutId);
    if(snapshots.length!==1)return {status:'unavailable'};
    const replay=restoreWorkout(snapshots[0]);
    if(replay.status!=='session_ready'||replay.state.status!=='finished'||JSON.stringify(replay.state)!==JSON.stringify(snapshots[0]))return {status:'unavailable'};
    const derived=workoutReceipts(replay.state),verified=derived.receipts?.find(r=>r.receiptId===receipt.receiptId);
    if(derived.status!=='receipts_ready'||!verified||JSON.stringify(verified)!==JSON.stringify(receipt)||
        receipt.liveAddition!==true||receipt.mixedEquipment||!receipt.sets.length||
        receipt.sets.some(r=>r.status!=='performed'||r.pain||r.interrupted||r.techniqueBreakdown||r.recordIneligible))
        return {status:'unavailable'};
    return {status:'reference_ready',receiptId:receipt.receiptId,workoutId:receipt.workoutId,completedAt:receipt.completedAt,
        unit:receipt.unit,sets:receipt.sets.map(({position,load,reps,rir})=>({position,load,reps,rir})),mayAutoApply:false};
}
// Freestyle additions have no weekly plan audit. The same authored-choice
// compiler checks current registered physical stock; the event preserves
// exact prior rows and exposes only this workout's additional working dose.
function freestyleLiveContext(workspace,request){
    if(!validWorkspace(workspace)||request?.expectedWorkspaceRevision!==workspace.revision)return fail('WORKOUT_VIEW_STALE');
    const replay=restoreWorkout(workspace.activeWorkout),state=replay.state;
    if(replay.status!=='session_ready'||state.status!=='active'||request.expectedRevision!==state.revision||
        !validFreestyleIssuance(state.issuance)||JSON.stringify(state)!==JSON.stringify(workspace.activeWorkout))
        return fail('WORKOUT_VIEW_STALE');
    const journal=readInjuryJournal(workspace),saved=readGymRegistry(workspace);
    if(journal.status!=='injury_journal_ready'||journal.active.length)return fail('FREESTYLE_INJURY_REVIEW_REQUIRED');
    if(saved.status!=='gym_registry_ready')return fail('FREESTYLE_EXACT_STOCK_REQUIRED');
    const gym=saved.registry.gyms.find(g=>g.active&&g.id===(state.issuance.freestyle.emptyGymId??state.issuance.exercises[0]?.identity.gymId));
    if(!gym||workoutExercises(state).length>=30)return fail('FREESTYLE_ADDITION_SCOPE_REFUSED');
    const used=new Set(workoutExercises(state).map(e=>e.identity.exerciseId)),options=[];
    for(const m of gym.movements){
        const ex=freestyleCatalogEntry(workspace,m.exerciseId)?.entry;
        if(!ex||typeof ex.flags?.compound!=='boolean'||used.has(ex.id)||!independentExerciseFitsGym(ex,gym))continue;
        for(const v of m.variants.filter(v=>v.active)){
            for(const attachmentId of v.attachments){
                const binding=reviewGymBinding(workspace,{exerciseId:ex.id,slotId:'freestyle-add-option',gymId:gym.id,equipmentInstanceId:v.id,attachmentId});
                const stock=binding.status==='gym_binding_ready'?freestyleStockInventory(ex.id,binding.binding.inventory):null;
                const deferred=binding.status==='gym_binding_deferred'&&freestyleDeferredConvention(ex.id,binding.binding.inventory)?binding.binding.inventory:null;
                if(stock?.status!=='inventory_ready'&&!deferred)continue;
                options.push({exerciseId:ex.id,name:ex.name,gymId:gym.id,gymLabel:gym.label,equipmentInstanceId:v.id,equipmentLabel:v.label,
                    attachmentId,unit:deferred?deferred.unit:stock.unit,loads:deferred?[]:stock.loads.map(n=>n/100),...(deferred?{deferredStock:structuredClone(deferred)}:{}),role:ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation',
                    reps:[1,100],rir:2,restSeconds:90});
            }
        }
    }
    return {status:'freestyle_live_context_ready',state,options,registryRevision:saved.registry.revision};
}
function reviewFreestyleLiveAddition(workspace,request){
    const c=freestyleLiveContext(workspace,request),q=request?.choice;
    if(c.status!=='freestyle_live_context_ready')return c;
    if(!q||!['attachmentId,equipmentInstanceId,exerciseId,gymId,load,reps,restSeconds,rir,sets,slotId,unit','attachmentId,equipmentInstanceId,exerciseId,gymId,load,manualInventory,reps,restSeconds,rir,sets,slotId,unit'].includes(Object.keys(q).sort().join(','))||
        !key(q.slotId)||!q.slotId.startsWith('live-add:')||!int(q.sets,1,20)||
        workoutExercises(c.state).some(e=>e.identity.slotId===q.slotId))return fail('EXACT_FREESTYLE_ADDITION_REQUIRED');
    if(!c.options.some(o=>['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>o[k]===q[k])&&(o.unit===q.unit||o.deferredStock&&o.unit===null)&&!!o.deferredStock===Object.hasOwn(q,'manualInventory')))
        return fail('FREESTYLE_ADDITION_SCOPE_REFUSED');
    const choice={...Object.fromEntries(['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].map(k=>[k,q[k]])),...(Object.hasOwn(q,'manualInventory')?{manualInventory:q.manualInventory}:{}),
        targets:Array.from({length:q.sets},()=>Object.fromEntries(['load','reps','rir','restSeconds','unit'].map(k=>[k,q[k]])))};
    const compiled=compileFreestyleChoices(workspace,[choice]);
    if(compiled.status!=='freestyle_choices_ready')return compiled;
    const ex=compiled.exercises[0],{inventory,manualStock}=compiled.inventory[0];
    const beforeSets=c.state.rows.filter(r=>r.kind==='working').length;
    const review={status:'live_exercise_addition_review',policyVersion:'freestyle-live-addition-v1',workoutId:c.state.workoutId,revision:c.state.revision,
        choice:structuredClone(q),identity:ex.identity,inventory,role:ex.role,...(manualStock?{manualStock}:{}),...(ex.customCatalog?{customCatalog:structuredClone(ex.customCatalog)}:{}),audit:{beforeSets,afterSets:beforeSets+q.sets}};
    const checked=reviewLiveExerciseAddition(c.state,review);
    return checked.status==='live_exercise_addition_ready'?review:fail(checked.reason);
}
export function readScheduledLiveAdditionOptions(workspace,request){
    if(workspace?.activeWorkout?.issuance?.freestyle){
        const c=freestyleLiveContext(workspace,request);
        return c.status==='freestyle_live_context_ready'?{status:'live_addition_options_ready',freestyle:true,workspaceRevision:workspace.revision,workoutRevision:c.state.revision,options:c.options,registryRevision:c.registryRevision}:c;
    }
    const c=liveAdditionContext(workspace,request,{outsidePlan:request?.outsidePlan===true});
    if(c.status!=='live_addition_context_ready')return c;
    return {status:'live_addition_options_ready',...(request?.outsidePlan===true?{outsidePlan:true}:{}),workspaceRevision:workspace.revision,workoutRevision:c.state.revision,
        options:c.options.map(o=>o.customCatalog?{...o,priorActual:reviewCustomLiveAdditionReference(workspace,o,c.state.issuance.issuedAt)}:o),registryRevision:c.registryRevision};
}
// The day as it is being done: the planned rows, a lift swapped before the
// start, each swap made since in the order made, and (extras) the lifts the
// lifter added. A lift split after logged sets, and one added mid-workout,
// is beyond the day's planned visit count: time and dose still bound the day,
// the construction's visit cap doesn't. week is a copy to audit; rowOf maps a
// workout slot to its row there (null for one the plan doesn't count).
function liveDayWeek(c,{extras}){
    const week=structuredClone(c.week),day=week.sessions.find(s=>s.dayId===c.day.dayId),slots=new Map(day.exercises.map(e=>[e.slotId,e.slotId]));
    const rowOf=slotId=>day.exercises.find(e=>e.slotId===slots.get(slotId))??null;
    const start=c.state.issuance.sessionSubstitution,first=start&&rowOf(start.slotId);
    // The week's own swap list may already have put it in (week-swaps.mjs).
    if(first&&first.exerciseId!==start.replacementExerciseId)Object.assign(first,structuredClone(start.replacement));
    let splits=0;
    const swap=(sourceSlotId,to)=>{
        const row=rowOf(sourceSlotId),replaced=to.sets;
        if(!row)return null;
        const kept=row.sets-replaced,moved={...row,exerciseId:to.exerciseId,activeSeconds:to.activeSeconds,setupSeconds:to.setupSeconds,sets:replaced};
        if(kept>0){
            day.exercises.splice(day.exercises.indexOf(row)+1,0,{...moved,slotId:to.slotId});row.sets=kept;
            slots.set(to.slotId,to.slotId);splits++;
        }else{Object.assign(row,moved);slots.set(to.slotId,row.slotId);slots.delete(sourceSlotId);}
        return row;
    };
    const add=row=>{day.exercises.push(row);slots.set(row.slotId,row.slotId);splits++;};
    for(const e of c.state.liveAddedExercises??[]){
        const row={slotId:e.identity.slotId,exerciseId:e.identity.exerciseId,sets:e.targets.length,activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds};
        if(e.liveSubstitution)swap(e.liveSubstitution.sourceSlotId,row);
        else if(extras)add({...row,prescription:{role:e.role,restSeconds:e.targets[0].restSeconds}});
    }
    return {week,day,rowOf,swap,add,audit:catalog=>auditFixedSwapWeek(week,catalog,{splitVisits:{[day.dayId]:splits}})};
}
const daySeconds=(audit,dayId)=>audit.days.find(d=>d.dayId===dayId).seconds;
// A lift as an ordinary accessory row to find its alternatives with: what it
// is doing today, without what holds it in the program (a swap for today never
// touches the program).
function todayRow(plan,issued,omit,timing){
    const reps=omit.targets.map(t=>t.reps),first=omit.targets[0],
        bodyweight=EXERCISES.find(e=>e.id===issued.identity.exerciseId)?.flags?.bodyweight===true;
    return {slotId:issued.identity.slotId,exerciseId:issued.identity.exerciseId,sets:omit.workingSets,...timing,
        prescription:{role:swapRole(issued.role),reps:[Math.min(...reps),Math.max(...reps)],rir:first.rir,restSeconds:first.restSeconds,
            loadingMode:bodyweight?'bodyweight':'external_load',
            ...(bodyweight?{progressionMethod:'ladder',progressionSelection:{status:'method_selected',method:'ladder',source:'auto'},
                effortContext:{experience:plan.preferences?.experience??'intermediate'}}:{})}};
}
// How a lift without saved weights is loaded: per hand, on a stack, or both. A
// named machine (a hack squat, a calf raise) is one its catalog entry lists as
// an alternative. None for a barbell or Smith lift.
function typedConventions(ex){
    if(!ex||ex.flags?.barbell||ex.equipment.some(k=>['barbell','smith'].includes(k)))return [];
    const kinds=new Set([ex.equipment,...(ex.equipmentAlternatives??[]).filter(g=>!g.some(k=>['barbell','smith'].includes(k)))].flat());
    return [...(kinds.has('dumbbell')?['dumbbell_per_hand']:[]),...(kinds.has('cable')?['cable_stack']:[]),...(kinds.has('machine')?['machine_stack']:[])];
}
// What one lift of the workout can be swapped to for the sets still to do.
// A planned lift is checked against its audited week, as the program would.
// Everything else (a lift added today, the lifter's own, one already swapped
// in, one the program holds in place, a week without that audit such as a
// strength or recovery block) is swapped outside it, as an added lift can be:
// the same movement and muscles for the same sets, for today only, and the
// review says so (outsidePlan). The rest of the workout, whatever was added,
// left out or swapped in it, never closes a lift's swap.
function liveSubstitutionContext(workspace,request){
    if(!validWorkspace(workspace)||request?.expectedWorkspaceRevision!==workspace.revision)return fail('WORKOUT_VIEW_STALE');
    const restored=restoreWorkout(workspace.activeWorkout),state=restored.state,slot=request?.sourceSlotId;
    if(restored.status!=='session_ready'||state.status!=='active'||request.expectedRevision!==state.revision)
        return fail('WORKOUT_VIEW_STALE');
    if(state.issuance.peakEvent||state.issuance.legacyPercentageShadow)return fail('LIVE_SUBSTITUTION_REQUIRES_ORDINARY_SESSION');
    if(!state.issuance.planId)return fail('LIVE_SUBSTITUTION_REQUIRES_PLANNED_WORKOUT');
    const prior=activeLiveSubstitutionReviews(state),issued=workoutExerciseBySlot(state,slot),omit=reviewLiveSubstitutionSource(state,slot);
    if(!prior||!issued||omit.status!=='live_roster_review')return fail(omit.reason??'LIVE_SUBSTITUTION_PROTECTED_SLOT');
    const plan=planFor(workspace,state.issuance.planId),week=weekWithEdits(plan,plan?.weeks.find(w=>w.id===state.issuance.weekId),EXERCISES,state.issuance.dayId);
    const day=week?.sessions.find(s=>s.dayId===state.issuance.dayId),policy=week?.constructionLimits?.swapPolicy,saved=readGymRegistry(workspace);
    if(!day||week.status!=='issued')return fail('LIVE_SUBSTITUTION_REQUIRES_PLANNED_WORKOUT');
    if(saved.status!=='gym_registry_ready')return fail('LIVE_SUBSTITUTION_EXACT_GYM_REQUIRED');
    // The gym this lift is done in; one without saved weights belongs to its
    // gym too, and one done with typed-in weights may have no gym at all.
    const loose=isUnconfiguredWorkoutIdentity(issued.identity),
        gym=saved.registry.gyms.find(g=>g.active&&g.id===(loose?unconfiguredDefaultGymId(issued.identity):issued.identity.gymId))??null;
    if(!gym&&issued.identity.gymId!==UNCONFIGURED_GYM_ID)return fail('LIVE_SUBSTITUTION_EXACT_GYM_REQUIRED');
    const c={state,plan,week,day,issued,omit,gym},auditShape=a=>a&&JSON.stringify({...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((a,b)=>a.id.localeCompare(b.id))});
    const dayEquipment=policy?.dayEquipment?.find(d=>d.dayId===day.dayId)?.equipment,excludedExerciseIds=policy?.excludedExerciseIds??[];
    const alternatives=(row,equipment,project)=>{
        // The alternatives policy expects a planned week. Use a read-only
        // projection of this issued week.
        const copy=structuredClone(plan),w=copy.weeks.find(w=>w.id===week.id);w.status='planned';project?.(w);
        const own=issued.customCatalog?.entry;
        return reviewExerciseAlternatives({workspace:{...workspace,plans:workspace.plans.map(p=>p.id===copy.id?copy:p)},
            planId:copy.id,weekId:week.id,dayId:day.dayId,slotId:row.slotId,catalog:own?[...EXERCISES,own]:EXERCISES,equipment,
            allowBodyweight:policy?.allowBodyweight??true,excludedExerciseIds,asOf:state.lastEventAt});
    };
    const planned=()=>{
        if(swapRole(issued.role)!==issued.role)return null;
        if(!['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(week.phase)||week.audit?.status!=='pass'||
            !dayEquipment||!week.constructionLimits.days.some(d=>d.dayId===day.dayId))return null;
        const original=day.exercises.find(e=>e.slotId===slot);
        if(!original||original.exerciseId!==issued.identity.exerciseId||original.sets!==omit.workingSets+omit.preservedSets||
            original.exerciseId.startsWith('custom:')||issued.customCatalog)return null;
        const source=auditFixedSwapWeek(week,EXERCISES);
        if(source?.status!=='pass'||auditShape(source)!==auditShape(week.audit))return null;
        const live=liveDayWeek(c,{extras:false}),before=live.audit(EXERCISES);
        if(before?.status!=='pass'||!live.rowOf(slot))return null;
        const found=alternatives(original,dayEquipment.filter(k=>!gym||gym.equipment.includes(k)));
        return found.status==='swap_review_ready'?{row:original,live,before,found}:null;
    };
    const inPlan=planned();
    let row=inPlan?.row,found=inPlan?.found;
    if(!inPlan){
        const from=day.exercises.find(e=>e.slotId===slot);
        row=todayRow(plan,issued,omit,{activeSeconds:issued.activeSeconds??from?.activeSeconds??35,setupSeconds:issued.setupSeconds??from?.setupSeconds??45});
        found=alternatives(row,(gym?.equipment??dayEquipment??plan.preferences?.equipment??[]).filter(k=>typeof k==='string'),w=>{
            const d=w.sessions.find(s=>s.dayId===day.dayId);w.protectedSlotIds=[];d.executionGroups=[];d.exercises=[row];
        });
        if(found.status!=='swap_review_ready')return fail(found.reason);
    }
    // A lift with no saved weights (a machine whose stack was never entered)
    // still belongs to its gym, so the lifts set up there can replace it too.
    const options=[];
    for(const a of found.candidates){
        const movement=gym?.movements.find(m=>m.exerciseId===a.exerciseId),ex=EXERCISES.find(e=>e.id===a.exerciseId);
        if(!ex||ex.flags.bodyweight||!compatibleLiveSubstitution(issued,ex)||
            workoutExercises(state).some(e=>e.identity.exerciseId===ex.id))continue;
        if(!movement?.variants.some(v=>v.active)){
            // Without saved weights, a dumbbell, cable or machine lift takes
            // whatever weight is on it, as a planned one does; a barbell or
            // Smith lift needs the gym's own setup.
            if(!typedConventions(ex).length)continue;
            const scope=reviewUnconfiguredWorkoutBinding(workspace,{slotId:slot,exerciseId:ex.id,unit:issued.unit});
            if(scope.status==='gym_binding_ready'&&(gym?unconfiguredDefaultGymId(scope.binding)===gym.id:scope.binding.gymId===issued.identity.gymId)){
                const b=scope.binding;
                options.push({exerciseId:ex.id,name:ex.name,gymId:b.gymId,gymLabel:scope.gymLabel,equipmentInstanceId:b.equipmentInstanceId,
                    equipmentLabel:scope.equipmentLabel,attachmentId:b.attachmentId,unit:issued.unit,loads:[],requiresManualInventory:true});
            }
            continue;
        }
        if(!movement)continue;
        for(const v of movement.variants.filter(v=>v.active))for(const attachmentId of v.attachments){
            const binding=reviewGymBinding(workspace,{slotId:slot,exerciseId:ex.id,gymId:gym.id,equipmentInstanceId:v.id,attachmentId});
            const stock=binding.status==='gym_binding_ready'?resolveLoadInventory(binding.binding.inventory):null;
            if(stock?.status!=='inventory_ready'||stock.unit!==issued.unit)continue;
            const loads=stock.loads.filter(n=>n>0).map(n=>n/100);
            if(!loads.length)continue;
            options.push({exerciseId:ex.id,name:ex.name,gymId:gym.id,gymLabel:gym.label,equipmentInstanceId:v.id,
                equipmentLabel:v.label,attachmentId,unit:stock.unit,loads});
        }
    }
    return {...c,status:'live_substitution_context_ready',row,inPlan,options};
}
export function readScheduledLiveSubstitutionOptions(workspace,request){
    const c=liveSubstitutionContext(workspace,request);
    return c.status==='live_substitution_context_ready'?{status:'live_substitution_options_ready',
        workspaceRevision:workspace.revision,workoutRevision:c.state.revision,sourceSlotId:c.row.slotId,
        sourceExerciseId:c.row.exerciseId,sets:c.omit.workingSets,...(c.omit.preservedSets?{preservedSets:c.omit.preservedSets}:{}),
        ...(c.inPlan?{}:{outsidePlan:true}),options:c.options}:c;
}
export function reviewScheduledLiveSubstitution(workspace,request){
    const q=request?.choice,c=liveSubstitutionContext(workspace,{...request,sourceSlotId:q?.sourceSlotId});
    if(c.status!=='live_substitution_context_ready')return c;
    // The chosen lift decides: typed-in weights, or its own saved equipment.
    const typed=Object.hasOwn(q??{},'manualInventory');
    if(!q||Object.keys(q).sort().join(',')!==(typed?'attachmentId,equipmentInstanceId,exerciseId,gymId,load,manualInventory,slotId,sourceSlotId,unit':'attachmentId,equipmentInstanceId,exerciseId,gymId,load,slotId,sourceSlotId,unit')||
        !key(q.slotId)||!q.slotId.startsWith('live-replace:')||
        !c.options.some(o=>!!o.requiresManualInventory===typed&&['exerciseId','gymId','equipmentInstanceId','attachmentId','unit'].every(k=>o[k]===q[k])&&
            (typed?validLogicalReplacementStock(q.manualInventory,q.unit)&&q.manualInventory.loads.includes(q.load):o.loads.includes(q.load))))
        return fail('EXACT_LIVE_SUBSTITUTION_CHOICE_REQUIRED');
    const identity=Object.fromEntries(['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].map(k=>[k,q[k]]));
    // For a logical movement at a saved default gym, every applicable
    // saved limit remains authoritative. No physical stock is inferred.
    if(typed&&c.gym){
        const modes=typedConventions(EXERCISES.find(e=>e.id===q.exerciseId));
        const limits=c.gym.stocks.map(s=>s.inventory).filter(i=>validDeferredInventory(i)&&i.scope.startsWith('limit:'));
        // Only explicit supported conventions are executable in this slice.
        if(!modes.length||
            modes.some(convention=>confirmDeferredInventory({kind:'deferred',scope:'logical-replacement',unit:q.unit,convention},
                q.manualInventory,convention,limits).status!=='inventory_ready'))
            return fail('LOGICAL_SUBSTITUTION_SAVED_STOCK_LIMIT_REQUIRED');
    }
    const b=typed?{status:'gym_binding_ready',binding:{inventory:q.manualInventory}}:reviewGymBinding(workspace,identity);
    if(b.status!=='gym_binding_ready')return fail('LIVE_SUBSTITUTION_EXACT_STOCK_REQUIRED');
    // A one-arm (or one-leg) lift for a two-sided one takes each set twice.
    const replacement=EXERCISES.find(e=>e.id===q.exerciseId),partial=!!c.omit.preservedRowIds?.length,
        activeSeconds=replacement.flags.unilateral&&!(EXERCISES.find(e=>e.id===c.row.exerciseId)??c.issued.customCatalog?.entry)?.flags?.unilateral?Math.min(600,c.row.activeSeconds*2):c.row.activeSeconds,
        setupSeconds=Math.max(c.row.setupSeconds,replacement.flags.compound?165:45);
    let audit;
    if(c.inPlan){
        const {live,before}=c.inPlan;
        live.swap(q.sourceSlotId,{slotId:q.slotId,exerciseId:q.exerciseId,sets:c.omit.workingSets,activeSeconds,setupSeconds});
        const after=live.audit(EXERCISES);
        if(after?.status!=='pass'||after.workingSets!==before.workingSets)return fail('LIVE_SUBSTITUTION_DOSE_OR_TIME_REFUSED',after);
        audit={beforeSets:before.workingSets,afterSets:after.workingSets,beforeSeconds:daySeconds(before,c.day.dayId),
            afterSeconds:daySeconds(after,c.day.dayId),maximumSeconds:c.week.constructionLimits.days.find(d=>d.dayId===c.day.dayId).maximumSeconds};
    }else{
        // For today only, as it is done: exact set count and time arithmetic.
        const sets=c.state.rows.filter(r=>r.kind==='working'&&!r.liveSubstituted).length,
            beforeSeconds=Math.max(1,c.week.audit?.days?.find(d=>d.dayId===c.day.dayId)?.seconds??1),
            afterSeconds=Math.max(1,beforeSeconds+c.omit.workingSets*(activeSeconds-c.row.activeSeconds)+setupSeconds-(c.omit.preservedSets?0:c.row.setupSeconds));
        audit={beforeSets:sets,afterSets:sets,beforeSeconds,afterSeconds,maximumSeconds:Math.max(beforeSeconds,afterSeconds)};
    }
    const review={status:'live_substitution_review',policyVersion:typed?(partial||c.gym?'live-substitution-logical-v2':'live-substitution-logical-v1'):partial?'live-substitution-v2':'live-substitution-v1',workoutId:c.state.workoutId,
        revision:c.state.revision,choice:structuredClone(q),identity,sourceRowIds:c.omit.rowIds,...(partial?{preservedRowIds:c.omit.preservedRowIds}:{}),role:swapRole(c.issued.role),
        inventory:structuredClone(b.binding.inventory),activeSeconds,setupSeconds,...(c.inPlan?{}:{outsidePlan:true}),audit};
    const checked=reviewLiveSubstitution(c.state,review);
    return checked.status==='live_substitution_ready'?review:fail(checked.reason);
}
export function reviewScheduledLiveExerciseAddition(workspace,request){
    if(workspace?.activeWorkout?.issuance?.freestyle)return reviewFreestyleLiveAddition(workspace,request);
    const outside=request?.outsidePlan===true;
    const c=liveAdditionContext(workspace,request,{outsidePlan:outside}),q=request?.choice;
    if(c.status!=='live_addition_context_ready')return c;
    if(!q||Object.keys(q).sort().join(',')!=='attachmentId,equipmentInstanceId,exerciseId,gymId,load,reps,restSeconds,rir,sets,slotId,unit'||
        !key(q.slotId)||!q.slotId.startsWith('live-add:')||!(outside?int(q.sets,1,10)&&int(q.rir,0,5):int(q.sets,2,4)&&int(q.rir,1,5)))return fail('EXACT_LIVE_ADDITION_REQUIRED');
    const option=c.options.find(o=>['exerciseId','gymId','equipmentInstanceId','attachmentId','unit'].every(k=>o[k]===q[k]));
    if(!option||!(outside?int(q.reps,1,30)&&int(q.restSeconds,0,600):int(q.reps,...option.reps)&&int(q.restSeconds,option.restSeconds,option.role==='hypertrophy_isolation'?180:300)))
        return fail('LIVE_ADDITION_CATALOG_OR_SCOPE_REFUSED');
    const identity=Object.fromEntries(['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].map(k=>[k,q[k]]));
    // A bodyweight lift outside the plan: zero added load is the lift itself,
    // not a registered stock.
    const b=option.bodyweight?{status:'gym_binding_ready',binding:{inventory:{kind:'exact',unit:q.unit,loads:[0]}}}:reviewGymBinding(workspace,identity);
    const stock=b.status==='gym_binding_ready'?resolveLoadInventory(b.binding.inventory):null;
    if(stock?.status!=='inventory_ready'||stock.unit!==q.unit||!stock.loads.includes(loadHundredths(q.load))||(option.bodyweight?q.load!==0:q.load<=0))
        return fail('LIVE_ADDITION_EXACT_STOCK_REQUIRED');
    const ex=option.customCatalog?.entry??EXERCISES.find(e=>e.id===q.exerciseId),activeSeconds=Math.max(ex.flags.unilateral?70:35,q.reps*4*(ex.flags.unilateral?2:1)),
        setupSeconds=ex.flags.compound?165:45;
    if(outside){
        // Logged as done, beyond today's plan: no plan audit, exact time arithmetic.
        const beforeSets=c.state.rows.filter(r=>r.kind==='working').length,beforeSeconds=Math.max(1,c.week.audit?.days?.find(d=>d.dayId===c.day.dayId)?.seconds??1);
        const afterSeconds=beforeSeconds+setupSeconds+q.sets*activeSeconds+(q.sets-1)*q.restSeconds;
        const review={status:'live_exercise_addition_review',policyVersion:'live-exercise-addition-v1',workoutId:c.state.workoutId,revision:c.state.revision,
            choice:structuredClone(q),identity,inventory:structuredClone(b.binding.inventory),role:option.role,activeSeconds,setupSeconds,outsidePlan:true,
            ...(option.customCatalog?{customCatalog:structuredClone(option.customCatalog)}:{}),
            ...(option.barbellLimit?{barbellLimit:{...option.barbellLimit}}:{}),
            audit:{beforeSets,afterSets:beforeSets+q.sets,beforeSeconds,afterSeconds,maximumSeconds:afterSeconds}};
        const validated=reviewLiveExerciseAddition(c.state,review);
        return validated.status==='live_exercise_addition_ready'?review:fail(validated.reason);
    }
    const auditShape=a=>a&&JSON.stringify([a.status,a.workingSets,a.days.map(d=>[d.dayId,d.seconds]),
        [...a.ledgers].sort((a,b)=>a.id.localeCompare(b.id)).map(t=>[t.id,t.actual,t.min,t.preferred,t.max])]);
    const sourceAudit=auditFixedSwapWeek(c.week,planCustomCatalog(c.plan));
    if(sourceAudit?.status!=='pass'||auditShape(sourceAudit)!==auditShape(c.week.audit))return fail('LIVE_ADDITION_SOURCE_AUDIT_REQUIRED');
    // What was swapped or added today counts first: with no room left for that,
    // there is none for one more, and the lift is extra work outside the plan.
    const live=liveDayWeek(c,{extras:true}),{day}=live,before=live.audit(c.auditCatalog);
    if(before?.status!=='pass')return fail('LIVE_ADDITION_DOSE_OR_TIME_REFUSED',before);
    live.add({slotId:q.slotId,exerciseId:q.exerciseId,sets:q.sets,activeSeconds,setupSeconds,prescription:{role:option.role,restSeconds:q.restSeconds}});
    const after=live.audit(option.customCatalog?[...c.auditCatalog,option.customCatalog.entry]:c.auditCatalog);
    if(after?.status!=='pass'||after.workingSets!==before.workingSets+q.sets)return fail('LIVE_ADDITION_DOSE_OR_TIME_REFUSED',after);
    const review={status:'live_exercise_addition_review',policyVersion:'live-exercise-addition-v1',workoutId:c.state.workoutId,revision:c.state.revision,
        choice:structuredClone(q),identity,inventory:structuredClone(b.binding.inventory),role:option.role,activeSeconds,setupSeconds,
        ...(option.customCatalog?{customCatalog:structuredClone(option.customCatalog)}:{}),
        audit:{beforeSets:before.workingSets,afterSets:after.workingSets,beforeSeconds:before.days.find(d=>d.dayId===day.dayId).seconds,
            afterSeconds:after.days.find(d=>d.dayId===day.dayId).seconds,maximumSeconds:c.week.constructionLimits.days.find(d=>d.dayId===day.dayId).maximumSeconds}};
    const validated=reviewLiveExerciseAddition(c.state,review);
    return validated.status==='live_exercise_addition_ready'?review:fail(validated.reason);
}
// Scheduled authority for one supplemental ordinary working set. Recompute
// the complete audit and exact stock at commit; replay independently checks
// the approved event and preserves the original prescribed exposure.
function reviewFreestyleLiveSet(workspace,request){
    if(!validWorkspace(workspace)||request?.expectedWorkspaceRevision!==workspace.revision)return fail('WORKOUT_VIEW_STALE');
    const replay=restoreWorkout(workspace.activeWorkout),state=replay.state,q=request.choice;
    if(replay.status!=='session_ready'||state.status!=='active'||state.revision!==request.expectedRevision||
        !validFreestyleIssuance(state.issuance)||JSON.stringify(state)!==JSON.stringify(workspace.activeWorkout))
        return fail('WORKOUT_VIEW_STALE');
    if(!q||Object.keys(q).join(',')!=='slotId'||!key(q.slotId))return fail('EXACT_SUPPLEMENTAL_SLOT_REQUIRED');
    const journal=readInjuryJournal(workspace);
    if(journal.status!=='injury_journal_ready'||journal.active.length)return fail('FREESTYLE_INJURY_REVIEW_REQUIRED');
    const ex=workoutExerciseBySlot(state,q.slotId);
    const base=state.rows.filter(r=>r.identity.slotId===q.slotId&&r.kind==='working').at(-1);
    if(!ex||!base?.actual)return fail('FREESTYLE_SUPPLEMENTAL_REQUIRES_CLEAN_COMPLETED_SLOT');
    const original=freestyleStockForSlot(state,q.slotId),b=freestyleReviewedBinding(workspace,base.identity,original?.manualStock?original.inventory:undefined);
    if(b.status!=='gym_binding_ready'||original?.manualStock&&JSON.stringify(original.manualStock)!==JSON.stringify(b.manualStock))return fail('SUPPLEMENTAL_SET_EXACT_STOCK_REQUIRED');
    const target={load:base.actual.load,reps:base.issuedTarget.reps,rir:base.issuedTarget.rir,unit:base.actual.unit,restSeconds:base.issuedTarget.restSeconds};
    const count=state.rows.filter(r=>r.kind==='working').length;
    const review={status:'live_set_addition_review',policyVersion:'freestyle-supplemental-set-v1',workspaceRevision:workspace.revision,
        workoutRevision:state.revision,workoutId:state.workoutId,slotId:q.slotId,baseRowId:base.id,identity:structuredClone(base.identity),
        target,inventory:structuredClone(b.binding.inventory),audit:{beforeSets:count,afterSets:count+1},mayAutoApply:false};
    const valid=reviewLiveSetAddition(state,review);
    return valid.status==='live_set_addition_ready'?review:fail(valid.reason);
}
export function reviewScheduledLiveSetAddition(workspace,request){
    if(workspace?.activeWorkout?.issuance?.freestyle)return reviewFreestyleLiveSet(workspace,request);
    // outsidePlan: a set the lifter did beyond what today's plan has room
    // for (time or weekly sets). Logged as extra work, with no plan audit;
    // it was never part of prescribed progression either way.
    const outside=request?.outsidePlan===true;
    const c=liveAdditionContext(workspace,request,{outsidePlan:outside}),q=request?.choice;
    if(c.status!=='live_addition_context_ready')return c;
    if(!q||Object.keys(q).sort().join(',')!=='slotId'||!key(q.slotId))return fail('EXACT_SUPPLEMENTAL_SLOT_REQUIRED');
    if(hasManualAmplifierHold(c.state,q.slotId))return fail('MANUAL_AMPLIFIER_HOLD_PROTECTS_WORK');
    const ex=c.state.issuance.exercises.find(e=>e.identity.slotId===q.slotId);
    const rows=c.state.rows.filter(r=>r.identity.slotId===q.slotId&&r.kind==='working');
    const original=c.day.exercises.find(e=>e.slotId===q.slotId);
    if(!ex||!original||!['hypertrophy_isolation','hypertrophy_compound'].includes(ex.role)||
        ex.amplifierHold||ex.amplifierReentry||ex.progressionContext?.straightCurve||
        c.week.protectedSlotIds?.includes(q.slotId)||!rows.length||rows.length!==original.sets||rows.length>=20||
        rows.some(r=>r.status!=='performed'||r.target.owner!=='prescription'||r.issuedTarget.repBridge||
            r.issuedTarget.amrap||r.issuedTarget.failure||r.issuedTarget.percentage||
            !r.actual||r.actual.pain||r.actual.interrupted||r.actual.nonComparable||r.actual.techniqueBreakdown||
            JSON.stringify(r.identity)!==JSON.stringify(ex.identity)))
        return fail('SUPPLEMENTAL_SET_REQUIRES_CLEAN_COMPLETED_ORDINARY_SLOT');
    if(c.state.rows.some(r=>r.kind==='extension'||r.manualSupplementalSet))return fail('SUPPLEMENTAL_SET_REQUIRES_RECONCILED_EXTRAS');
    const base=rows.at(-1),b=reviewGymBinding(workspace,base.identity);
    const stock=b.status==='gym_binding_ready'?resolveLoadInventory(b.binding.inventory):null;
    if(stock?.status!=='inventory_ready'||stock.unit!==base.actual.unit||base.actual.load<=0||
        !stock.loads.includes(loadHundredths(base.actual.load)))return fail('SUPPLEMENTAL_SET_EXACT_STOCK_REQUIRED');
    if(outside){
        const target={load:base.actual.load,reps:base.issuedTarget.reps,rir:Math.max(1,base.issuedTarget.rir??1),unit:base.actual.unit,
            restSeconds:base.issuedTarget.restSeconds};
        if(!int(target.reps,1,100)||!int(target.rir,1,10)||!int(original.activeSeconds,1,600))return fail('SUPPLEMENTAL_SET_TARGET_UNRESOLVED');
        const beforeSets=c.state.rows.filter(r=>r.kind==='working').length,
            beforeSeconds=Math.max(1,c.week.audit?.days?.find(d=>d.dayId===c.day.dayId)?.seconds??1),
            afterSeconds=beforeSeconds+original.activeSeconds+target.restSeconds;
        const review={status:'live_set_addition_review',policyVersion:'manual-supplemental-set-v1',
            workspaceRevision:workspace.revision,workoutRevision:c.state.revision,workoutId:c.state.workoutId,
            slotId:q.slotId,baseRowId:base.id,identity:structuredClone(base.identity),target,inventory:structuredClone(b.binding.inventory),
            outsidePlan:true,audit:{beforeSets,afterSets:beforeSets+1,activeSeconds:original.activeSeconds,beforeSeconds,afterSeconds,maximumSeconds:afterSeconds},
            mayAutoApply:false};
        const valid=reviewLiveSetAddition(c.state,review);
        return valid.status==='live_set_addition_ready'?review:fail(valid.reason);
    }
    const auditShape=a=>a&&JSON.stringify([a.status,a.workingSets,a.days.map(d=>[d.dayId,d.seconds]),
        [...a.ledgers].sort((a,b)=>a.id.localeCompare(b.id)).map(t=>[t.id,t.actual,t.min,t.preferred,t.max])]);
    const sourceAudit=auditFixedSwapWeek(c.week,planCustomCatalog(c.plan));
    if(sourceAudit?.status!=='pass'||auditShape(sourceAudit)!==auditShape(c.week.audit))return fail('SUPPLEMENTAL_SET_SOURCE_AUDIT_REQUIRED');
    const live=liveDayWeek(c,{extras:true}),{day}=live,before=live.audit(c.auditCatalog);
    if(before?.status!=='pass'||!live.rowOf(q.slotId))return fail('SUPPLEMENTAL_SET_EXISTING_AUDIT_REQUIRED');
    const row=live.rowOf(q.slotId);
    row.sets+=1;
    const target={load:base.actual.load,reps:base.issuedTarget.reps,rir:Math.max(1,base.issuedTarget.rir??1),unit:base.actual.unit,
        restSeconds:base.issuedTarget.restSeconds};
    // The supplemental set can use the final actual load, but may not
    // demand greater rep work than the audited ordinary prescription.
    if(!int(target.reps,1,100)||!int(target.rir,1,10))return fail('SUPPLEMENTAL_SET_TARGET_UNRESOLVED');
    const after=live.audit(c.auditCatalog);
    if(after?.status!=='pass'||after.workingSets!==before.workingSets+1)return fail('SUPPLEMENTAL_SET_DOSE_OR_TIME_REFUSED',after);
    const review={status:'live_set_addition_review',policyVersion:'manual-supplemental-set-v1',
        workspaceRevision:workspace.revision,workoutRevision:c.state.revision,workoutId:c.state.workoutId,
        slotId:q.slotId,baseRowId:base.id,identity:structuredClone(base.identity),target,inventory:structuredClone(b.binding.inventory),
        audit:{beforeSets:before.workingSets,afterSets:after.workingSets,activeSeconds:row.activeSeconds,
            beforeSeconds:before.days.find(d=>d.dayId===day.dayId).seconds,afterSeconds:after.days.find(d=>d.dayId===day.dayId).seconds,
            maximumSeconds:c.week.constructionLimits.days.find(d=>d.dayId===day.dayId).maximumSeconds},
        mayAutoApply:false};
    const valid=reviewLiveSetAddition(c.state,review);
    return valid.status==='live_set_addition_ready'?review:fail(valid.reason);
}
export function reviewScheduledManualAmplifier(workspace,request){
    const c=liveAdditionContext(workspace,request),q=request?.choice;
    if(c.status!=='live_addition_context_ready')return c;
    if(!q||!['slotId,type','recordHold,slotId,type'].includes(Object.keys(q).sort().join(','))||
        (q.recordHold!==undefined&&q.recordHold!==true)||!['drop_set','myo_reps','lengthened_partials','rest_pause'].includes(q.type)||!key(q.slotId))
        return fail('EXACT_MANUAL_AMPLIFIER_REQUIRED');
    const ex=c.state.issuance.exercises.find(e=>e.identity.slotId===q.slotId),original=c.day.exercises.find(e=>e.slotId===q.slotId);
    if(!ex||!original||c.week.protectedSlotIds?.includes(q.slotId)||c.state.liveAddedExercises?.length||c.state.rows.some(r=>r.manualSupplementalSet))
        return fail('MANUAL_AMPLIFIER_REQUIRES_ORDINARY_AUDITED_SLOT');
    const definition=c.auditCatalog.find(e=>e.id===ex.identity.exerciseId),experience=c.plan.preferences?.experience;
    const compiled=compileTechnique(definition,ex.role,c.week.phase,experience,q.type);
    if(compiled.status!=='technique_compiled')return fail(compiled.reason);
    const base=c.state.rows.filter(r=>r.identity.slotId===q.slotId&&r.kind==='working').at(-1),b=base&&reviewGymBinding(workspace,base.identity);
    if(b?.status!=='gym_binding_ready')return fail('MANUAL_AMPLIFIER_EXACT_STOCK_REQUIRED');
    // An ordinary workout can have no automatic technique/hold marker.
    // Manual extension must not bypass an adverse exact-scope exposure.
    const lineage=reviewManualAmplifierLineage({workspace,identity:base.identity,unit:base.actual?.unit??ex.unit,
        planId:c.plan.id,dayId:c.day.dayId,context:ex.progressionContext,asOf:c.state.lastEventAt,type:q.type});
    if(lineage.status!=='hold_review')return fail('MANUAL_AMPLIFIER_HISTORY_REVIEW_REQUIRED',lineage);
    if(lineage.hold||lineage.reentry?.policyVersion==='amplifier-reentry-v1'){
        if(q.recordHold===true&&lineage.hold){
            const held={status:'manual_amplifier_hold_review',policyVersion:'manual-amplifier-hold-v1',
                workspaceRevision:workspace.revision,workoutRevision:c.state.revision,workoutId:c.state.workoutId,
                slotId:q.slotId,type:q.type,baseRowId:base.id,hold:lineage.hold,
                actuals:c.state.rows.filter(r=>r.kind==='working'&&r.identity.slotId===q.slotId)
                    .map(r=>({id:r.id,actual:structuredClone(r.actual),target:structuredClone(r.target)})),mayAutoApply:false};
            if(reviewManualAmplifierHold(c.state,held).status==='manual_amplifier_hold_ready')return held;
        }
        return fail('MANUAL_AMPLIFIER_SUSPENDED_PENDING_REENTRY',lineage);
    }
    // A straight-only request cannot be converted into permission to add
    // extension stages, including when a manual reentry is now available.
    if(q.recordHold===true)return fail('MANUAL_AMPLIFIER_HOLD_NOT_PENDING');
    const shape=a=>a&&JSON.stringify([a.status,a.workingSets,a.days.map(d=>[d.dayId,d.seconds]),
        [...a.ledgers].sort((a,b)=>a.id.localeCompare(b.id)).map(t=>[t.id,t.actual,t.min,t.preferred,t.max])]);
    const before=auditFixedSwapWeek(c.week,planCustomCatalog(c.plan));
    if(before?.status!=='pass'||shape(before)!==shape(c.week.audit))return fail('MANUAL_AMPLIFIER_SOURCE_AUDIT_REQUIRED');
    const candidate=structuredClone(c.week),day=candidate.sessions.find(s=>s.dayId===c.day.dayId),row=day.exercises.find(e=>e.slotId===q.slotId);
    row.prescription.advancedTechnique=structuredClone(compiled.proposal);
    row.prescription.techniqueContext={phase:c.week.phase,experience,source:'authored'};
    const after=auditFixedSwapWeek(candidate,c.auditCatalog);
    if(after?.status!=='pass'||after.workingSets!==before.workingSets)return fail('MANUAL_AMPLIFIER_FATIGUE_OR_TIME_REFUSED',after);
    const review={status:'manual_amplifier_review',policyVersion:'manual-amplifier-v1',workspaceRevision:workspace.revision,
        workoutRevision:c.state.revision,workoutId:c.state.workoutId,slotId:q.slotId,baseRowId:base.id,
        protocol:compiled.proposal,inventory:structuredClone(b.binding.inventory),
        ...(lineage.reentry?{reentry:structuredClone(lineage.reentry)}:{}),
        audit:{workingSets:before.workingSets,extraFatigueSetUnits:compiled.proposal.extraFatigueSetUnits,
            beforeSeconds:before.days.find(d=>d.dayId===day.dayId).seconds,afterSeconds:after.days.find(d=>d.dayId===day.dayId).seconds,
            maximumSeconds:c.week.constructionLimits.days.find(d=>d.dayId===day.dayId).maximumSeconds},mayAutoApply:false};
    const verified=reviewManualAmplifier(c.state,review);
    return verified.status==='manual_amplifier_ready'?{...review,stages:verified.rows.map(r=>({stage:r.stage,load:r.target.load,unit:r.target.unit,reps:[...r.target.repRange],restBeforeSeconds:r.restBeforeSeconds}))}:fail(verified.reason);
}
// Level preview uses the actual workout equipment authority. Never trust
// a weight list supplied by a UI. Freestyle may use its reviewed local stock.
export function reviewScheduledRemainingWorkingLoad(workspace,{expectedWorkspaceRevision,expectedRevision,slotId,load,averageDrafts}={}){
    if(!validWorkspace(workspace)||workspace.revision!==expectedWorkspaceRevision)return fail('STALE_WORKSPACE');
    const replay=restoreWorkout(workspace.activeWorkout);
    if(replay.status!=='session_ready'||JSON.stringify(replay.state)!==JSON.stringify(workspace.activeWorkout))return fail('ACTIVE_WORKOUT_REPLAY_REQUIRED');
    const state=replay.state,row=state.rows.find(r=>r.identity.slotId===slotId&&r.kind==='working'&&r.status==='pending');
    if(!row)return fail('NO_REMAINING_WORKING_SETS');
    let stock;
    if(state.issuance.freestyle){
        const inventory=freestyleStockForSlot(state,slotId)?.inventory;
        stock=freestyleStockInventory(row.identity.exerciseId,inventory);
    }else{
        const binding=reviewGymBinding(workspace,row.identity);
        if(binding.status==='gym_binding_ready')stock=resolveLoadInventory(binding.binding.inventory);
    }
    if(stock?.status!=='inventory_ready')return fail('LEVEL_REQUIRES_EXACT_STOCK');
    return averageDrafts!==undefined?reviewAverageWorkingDrafts(state,{slotId,stock,expectedRevision,drafts:averageDrafts}):reviewRemainingWorkingLoad(state,{slotId,load,stock,expectedRevision});
}
// A transitional active snapshot may be independently reconstructed but
// must not acquire a new persisted policy as a side effect of logging.
export async function reviewActiveEffortReconciliation(workspace,{expectedWorkspaceRevision,expectedRevision}={}){
    if(!validWorkspace(workspace)||workspace.revision!==expectedWorkspaceRevision||
        workspace.activeWorkout?.revision!==expectedRevision)return fail('STALE_WORKSPACE');
    const source=workspace.activeWorkout,replay=restoreWorkout(source);
    if(replay.reason!=='TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED'||source.status!=='active'||
        replay.state.issuance.effortEvidencePolicy!=='reported-effort-v1')return fail('NO_TRANSITIONAL_EFFORT_RECONCILIATION');
    const candidate=replay.state,unmarked=structuredClone(candidate);delete unmarked.issuance.effortEvidencePolicy;
    if(JSON.stringify(unmarked)!==JSON.stringify(source)||JSON.stringify(restoreWorkout(candidate).state)!==JSON.stringify(candidate))
        return fail('EXACT_TRANSITIONAL_EFFORT_REPLAY_REQUIRED');
    if(candidate.issuance.freestyle){
        if(!validFreestyleIssuance(candidate.issuance)||!verifyFreestyleProgressionProvenance(workspace,candidate))
            return fail('FREESTYLE_RECONCILIATION_AUTHORITY_REQUIRED');
    }else{
        const plan=planFor(workspace,candidate.issuance.planId);
        const entry=plan?.calendar?.entries.find(e=>e.workoutId===candidate.workoutId&&e.status==='issued');
        if(!plan||!validateCalendar(plan)||!entry||entry.weekId!==candidate.issuance.weekId||entry.dayId!==candidate.issuance.dayId||
            !verifyIssuedAmplifierDecisionProvenance(workspace,candidate)||!verifyManualAmplifierDecisionProvenance(workspace,candidate))
            return fail('TRANSITIONAL_EFFORT_WORKOUT_AUTHORITY_REQUIRED');
    }
    return {status:'active_effort_reconciliation_review',policyVersion:'reported-effort-v1',workspaceRevision:workspace.revision,
        workoutRevision:source.revision,workoutId:source.workoutId,sourceFingerprint:await fingerprint(source),
        candidateFingerprint:await fingerprint(candidate),mayAutoApply:false};
}
export async function applyActiveEffortReconciliation(workspace,request){
    const q=request?.review;
    if(request?.accepted!==true||q?.status!=='active_effort_reconciliation_review')return fail('EXACT_EFFORT_RECONCILIATION_APPROVAL_REQUIRED');
    // Identical retry after commit is harmless; no second revision.
    if(workspace?.revision===q.workspaceRevision+1&&workspace.activeWorkout?.workoutId===q.workoutId&&
        workspace.activeWorkout.revision===q.workoutRevision&&workspace.activeWorkout.issuance.effortEvidencePolicy===q.policyVersion&&
        await fingerprint(workspace.activeWorkout)===q.candidateFingerprint){
        const source=structuredClone(workspace.activeWorkout);delete source.issuance.effortEvidencePolicy;
        if(await fingerprint(source)===q.sourceFingerprint)return ready(workspace,'ALREADY_APPLIED');
    }
    const fresh=await reviewActiveEffortReconciliation(workspace,{expectedWorkspaceRevision:q.workspaceRevision,expectedRevision:q.workoutRevision});
    if(fresh.status!=='active_effort_reconciliation_review'||JSON.stringify(fresh)!==JSON.stringify(q))
        return fail(fresh.reason??'EFFORT_RECONCILIATION_REVIEW_CHANGED');
    const candidate=restoreWorkout(workspace.activeWorkout).state;
    return ready({...copyWorkspace(workspace),revision:workspace.revision+1,activeWorkout:candidate},'EFFORT_POLICY_RECONCILED');
}
// The registry must match the replayed active approval events in BOTH directions.
// In particular, a fabricated basis for an unresolved slot must not become an
// orphan when the athlete abandons or approve another slot over damaged state.
function activePercentageRegistryMatches(plan,state){
    const decisions=state.percentageDiscoveries??[];
    const owned=(plan.trainingMaxBases??[]).filter(b=>b.discovery?.workoutId===state.workoutId);
    if(!decisions.length&&!owned.length)return true;
    return validTrainingMaxRegistry(plan)&&owned.length===decisions.length&&decisions.every(d=>
        JSON.stringify(findTrainingMaxBasis(plan,d.basis.blockId,d.basis.identity))===JSON.stringify(d.basis)&&
        owned.some(b=>JSON.stringify(b)===JSON.stringify(d.basis)));
}
// The session review is read-only. The plan registry and future stock
// forecast are independently checked before one atomic event commit.
export function reviewScheduledPercentageDiscovery(workspace,{expectedWorkspaceRevision,expectedRevision,slotId,basisRevision,trainingMaxPercent}={}){
    if(!validWorkspace(workspace)||workspace.revision!==expectedWorkspaceRevision)return fail('PERCENTAGE_DISCOVERY_WORKSPACE_STALE');
    const replay=restoreWorkout(workspace.activeWorkout),state=replay.state;
    if(replay.status!=='session_ready'||state.revision!==expectedRevision||
        JSON.stringify(state)!==JSON.stringify(workspace.activeWorkout))return fail('ACTIVE_WORKOUT_REPLAY_REQUIRED');
    const review=sameWorkoutPercentageReview(state,{slotId,basisRevision,trainingMaxPercent});
    if(review.status!=='same_workout_percentage_review')return review;
    const plan=planFor(workspace,review.basis.planId),identity=review.basis.identity;
    const ex=state.issuance.exercises.find(e=>e.identity.slotId===slotId);
    if(plan&&!activePercentageRegistryMatches(plan,state))return fail('SAME_WORKOUT_PERCENTAGE_REGISTRY_RECONCILIATION_REQUIRED');
    if(!plan||!validTrainingMaxRegistry(plan)||findTrainingMaxBasis(plan,review.basis.blockId,identity)||
        !plan.calendar?.entries.some(e=>e.status==='issued'&&e.workoutId===state.workoutId&&e.weekId===state.issuance.weekId&&e.dayId===state.issuance.dayId))
        return fail('EXACT_DEFERRED_PERCENTAGE_PLAN_REQUIRED');
    const bound=reviewGymBinding(workspace,identity);
    // The plates may have been edited since the workout started; it keeps its own.
    if(bound.status!=='gym_binding_ready'||bound.binding.manualInventory||bound.binding.inventory.unit!==ex.percentageInventory?.unit)
        return fail('EXACT_DEFERRED_PERCENTAGE_STOCK_REQUIRED');
    const block=planWeekHistory(plan).filter(w=>w.blockId===review.basis.blockId),forecasts=[];
    if(block.length!==ex.percentageProtocol.weeks)return fail('EXACT_DEFERRED_PERCENTAGE_BLOCK_REQUIRED');
    const lateEntry=ex.deferredPercentage.lateEntry,fromWeek=lateEntry?.fromWeek??1;
    if(lateEntry&&JSON.stringify(verifiedPercentageLateEntry(workspace,plan,ex.percentageProtocol,identity,ex.percentageInventory,state.lastEventAt))!==JSON.stringify(lateEntry))
        return fail('EXACT_PERCENTAGE_OMISSION_REPLAY_REQUIRED');
    for(const [i,w] of block.entries()){
        const rows=w.sessions.flatMap(d=>d.exercises.filter(e=>e.slotId===slotId&&e.exerciseId===identity.exerciseId));
        const protocol=rows[0]?.prescription.percentageProtocol;
        if(rows.length!==1||protocol?.week!==i+1||protocol.scheme!==ex.percentageProtocol.scheme||
            protocol.tier!==ex.percentageProtocol.tier||w.status!==(i+1<fromWeek?'completed':i+1===fromWeek?'issued':'planned')||
            (i+1===fromWeek&&JSON.stringify(protocol)!==JSON.stringify(ex.percentageProtocol)))
            return fail('EXACT_DEFERRED_PERCENTAGE_BLOCK_REQUIRED');
        if(i+1<fromWeek)continue;
        const forecast=reviewProtocolLoads({protocol,basis:review.basis,identity,planId:plan.id,inventory:ex.percentageInventory,asOf:review.basis.approvedAt});
        if(forecast.status!=='progression_review')return fail('SAME_WORKOUT_PERCENTAGE_BLOCK_FORECAST_UNRESOLVED',forecast);
        forecasts.push({weekId:w.id,targets:forecast.targets});
    }
    const next={...plan,trainingMaxBases:[...(plan.trainingMaxBases??[]),review.basis]};
    if(!validTrainingMaxRegistry(next))return fail('INVALID_DEFERRED_PERCENTAGE_BASIS');
    return {...review,forecasts,workspaceRevision:workspace.revision,planRevision:plan.revision};
}
export function applyScheduledWorkoutEvent(workspace,request){
    return applyScheduledWorkoutEventInternal(workspace,request,false);
}
function applyScheduledWorkoutEventInternal(workspace,request,clockReviewed){
    if(!validWorkspace(workspace)||!request||!request.event)return fail('INVALID_TRAINING_EVENT');
    const event=request.event;
    const finished=(workspace.finishedWorkouts??[]).find(w=>w.workoutId===event.workoutId);
    if(finished){
        const prior=finished.events.find(e=>e.id===event.id);
        if(prior)return JSON.stringify(prior)===JSON.stringify(event)?
            ready(workspace,'ALREADY_APPLIED'):fail('FINISHED_WORKOUT_EVENT_CONFLICT');
        if(event.type==='correct_finished_actual')return correctFinishedWorkout(workspace,request,finished);
        return fail('FINISHED_WORKOUT_EVENT_CONFLICT');
    }
    if(!workspace.activeWorkout)return fail('ACTIVE_WORKOUT_REQUIRED');
    const restored=restoreWorkout(workspace.activeWorkout);
    if(restored.status!=='session_ready')return fail('ACTIVE_WORKOUT_REPLAY_FAILED',restored.reason);
    const prior=restored.state.events.find(e=>e.id===event.id);
    if(prior)return JSON.stringify(prior)===JSON.stringify(event)?
        ready(workspace,'ALREADY_APPLIED'):fail('EVENT_ID_CONFLICT');
    if(request.expectedWorkspaceRevision!==workspace.revision)return fail('STALE_WORKSPACE');
    if(restored.reason==='TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED')return fail('TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED');
    if(!clockReviewed&&(workspace.workoutClockAnchor!==undefined||['recover_clock','pause_workout_duration','resume_workout_duration','reset_workout_duration'].includes(event.type)))
        return fail('CLOCKED_EVENT_REQUIRES_CLOCK_AUTHORITY');
    const state=restored.state;
    if(event.type==='level_remaining'){
        const q=event.review,average=q?.status==='average_working_draft_review',fresh=reviewScheduledRemainingWorkingLoad(workspace,{expectedWorkspaceRevision:workspace.revision,
            expectedRevision:state.revision,slotId:q?.slotId,load:q?.load,...(average?{averageDrafts:q.inputDrafts}: {})});
        if(event.approved!==true||fresh.status!==(average?'average_working_draft_review':'remaining_working_load_review')||JSON.stringify(fresh)!==JSON.stringify(q))
            return fail(fresh.reason??'EXACT_LEVEL_APPROVAL_REQUIRED',fresh);
    }
    // Discard: the athlete throws the active workout away. Nothing is
    // recorded; a scheduled session goes back to the calendar as planned and
    // any training max approved inside it is revoked. Only an explicit,
    // approved event for the current revision applies.
    if(event.type==='discard_workout'){
        if(event.approved!==true||Object.keys(event).sort().join(',')!=='approved,at,expectedRevision,id,type,workoutId'||
            !key(event.id)||event.workoutId!==state.workoutId||event.expectedRevision!==state.revision||
            !int(event.at,state.lastEventAt??0,Number.MAX_SAFE_INTEGER))return fail('EXPLICIT_WORKOUT_DISCARD_APPROVAL_REQUIRED');
        let next={...copyWorkspace(workspace),revision:workspace.revision+1};
        if(state.issuance.freestyle===undefined){
            const source=planFor(workspace,state.issuance.planId);
            const plan=source&&structuredClone(source),entry=plan?.calendar?.entries.find(e=>e.workoutId===state.workoutId&&e.status==='issued');
            if(!entry)return fail('ISSUED_CALENDAR_LINK_MISSING');
            if(plan.trainingMaxBases?.some(b=>b.discovery?.workoutId===state.workoutId)){
                plan.trainingMaxBases=plan.trainingMaxBases.filter(b=>b.discovery?.workoutId!==state.workoutId);
                if(!validTrainingMaxRegistry(plan))return fail('DISCARDED_WORKOUT_REGISTRY_CONFLICT');
            }
            entry.status='planned';delete entry.workoutId;delete entry.startedOn;
            if(scheduleMode(plan.calendar)==='flexible')entry.date=null;
            const week=plan.weeks.find(w=>w.id===entry.weekId);
            if(!week)return fail('ISSUED_WEEK_MISSING');
            week.status=plan.calendar.entries.some(e=>e.weekId===week.id&&e.status!=='planned')?'issued':'planned';
            plan.revision++;
            if(!validateCalendar(plan))return fail('DISCARDED_WORKOUT_CALENDAR_CONFLICT');
            next=nextState(workspace,plan);
        }
        next.activeWorkout=null;
        if(next.trainingNotes)next.trainingNotes=next.trainingNotes.filter(n=>!(n.scope?.kind==='session'&&n.scope.workoutId===state.workoutId));
        delete next.workoutClockAnchor;delete next.restAlertAcknowledgedId;
        return ready(next,'WORKOUT_DISCARDED');
    }
    if(state.issuance.freestyle!==undefined)return applyFreestyleEvent(workspace,state,event);
    // A cold-replayed active trial must still possess its original
    // predecessor authority before recording another optional stage.
    // Straight sets, explicit stop, and final actual-history publication
    // remain available; a damaged decision must not trap the athlete.
    const optionalStage=event.type==='complete'&&state.rows.find(r=>r.id===event.rowId&&r.kind==='extension'&&r.status==='pending');
    if(optionalStage){
        const slotId=optionalStage.identity.slotId;
        if(!verifyIssuedAmplifierDecisionProvenance(workspace,state,slotId))
            return fail('ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
        if(!verifyManualAmplifierDecisionProvenance(workspace,state,slotId))
            return fail('MANUAL_AMPLIFIER_DECISION_PROVENANCE_REQUIRED');
    }
    const source=planFor(workspace,state.issuance.planId);
    if(!source||!validateCalendar(source))return fail('ISSUED_PLAN_MISSING');
    if(!activePercentageRegistryMatches(source,state))return fail('SAME_WORKOUT_PERCENTAGE_REGISTRY_RECONCILIATION_REQUIRED');
    for(const ex of state.issuance.exercises.filter(e=>e.deferredPercentage?.lateEntry)){
        if(JSON.stringify(verifiedPercentageLateEntry(workspace,source,ex.percentageProtocol,ex.identity,ex.percentageInventory,event.at))!==JSON.stringify(ex.deferredPercentage.lateEntry))
            return fail('EXACT_PERCENTAGE_OMISSION_REPLAY_REQUIRED');
    }
    const entry=source.calendar?.entries.find(e=>e.workoutId===state.workoutId&&e.status==='issued');
    if(!entry||entry.weekId!==state.issuance.weekId||entry.dayId!==state.issuance.dayId)
        return fail('ISSUED_CALENDAR_LINK_MISSING');
    if(event.type==='edit_live_sequence'&&(event.sequenceChange?.action==='add_superset'||['convert','select'].includes(event.sequenceChange?.action)&&event.sequenceChange.kind==='superset')){
        const reviewed=reviewLiveSequence(state,event.sequenceChange,EXERCISES);
        if(reviewed.status!=='live_sequence_review'||event.approved!==true)return fail(reviewed.reason??'EXPLICIT_LIVE_SEQUENCE_APPROVAL_REQUIRED');
    }
    if(['start_manual_amplifier','record_manual_amplifier_hold'].includes(event.type)){
        const q=event.review,held=event.type==='record_manual_amplifier_hold',
            reviewed=reviewScheduledManualAmplifier(workspace,{expectedWorkspaceRevision:workspace.revision,
                expectedRevision:state.revision,choice:{slotId:q?.slotId,type:held?q?.type:q?.protocol?.type,...(held?{recordHold:true}:{})}});
        if(reviewed.status!==(held?'manual_amplifier_hold_review':'manual_amplifier_review')||
            event.approved!==true||JSON.stringify(reviewed)!==JSON.stringify(q))
            return fail(reviewed.reason??'EXACT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED',reviewed);
    }
    if(event.type==='add_live_set'){
        const reviewed=reviewScheduledLiveSetAddition(workspace,{expectedWorkspaceRevision:workspace.revision,
            expectedRevision:state.revision,choice:{slotId:event.review?.slotId},...(event.review?.outsidePlan===true?{outsidePlan:true}:{})});
        if(reviewed.status!=='live_set_addition_review'||event.approved!==true||JSON.stringify(reviewed)!==JSON.stringify(event.review))
            return fail(reviewed.reason??'EXACT_SUPPLEMENTAL_SET_APPROVAL_REQUIRED',reviewed);
    }
    if(event.type==='add_live_exercise'){
        const reviewed=reviewScheduledLiveExerciseAddition(workspace,{expectedWorkspaceRevision:workspace.revision,
            expectedRevision:state.revision,choice:event.review?.choice,...(event.review?.outsidePlan===true?{outsidePlan:true}:{})});
        if(reviewed.status!=='live_exercise_addition_review'||event.approved!==true||JSON.stringify(reviewed)!==JSON.stringify(event.review))
            return fail(reviewed.reason??'EXACT_LIVE_ADDITION_APPROVAL_REQUIRED',reviewed);
    }
    if(event.type==='replace_live_exercise'){
        const reviewed=reviewScheduledLiveSubstitution(workspace,{expectedWorkspaceRevision:workspace.revision,
            expectedRevision:state.revision,choice:event.review?.choice});
        if(reviewed.status!=='live_substitution_review'||event.approved!==true||JSON.stringify(reviewed)!==JSON.stringify(event.review))
            return fail(reviewed.reason??'EXACT_LIVE_SUBSTITUTION_APPROVAL_REQUIRED',reviewed);
    }
    if(event.type==='edit_manual_warmup'){
        const review=reviewManualWarmupChange(state,event.warmupChange);
        if(review.status!=='manual_warmup_review'||event.approved!==true)return fail(review.reason??'EXPLICIT_MANUAL_WARMUP_APPROVAL_REQUIRED');
        if(event.warmupChange.action==='add'){
            const identity=review.identity,b=reviewGymBinding(workspace,identity);
            const stock=b.status==='gym_binding_ready'?resolveLoadInventory(b.binding.inventory):null;
            if(stock?.status!=='inventory_ready'||stock.unit!==review.target.unit||!stock.loads.includes(loadHundredths(review.target.load)))
                return fail('MANUAL_WARMUP_REQUIRES_VERIFIED_STOCK');
        }
    }
    if(event.type==='undo_equipment_switch'){
        const q=event.review,reviewed=reviewScheduledEquipmentSwitchUndo(workspace,{expectedWorkspaceRevision:workspace.revision,
            expectedRevision:state.revision,slotId:q?.slotId,sourceEventId:q?.sourceEventId});
        if(reviewed.status!=='equipment_switch_undo_review'||event.approved!==true||JSON.stringify(reviewed)!==JSON.stringify(q))
            return fail(reviewed.reason??'EXACT_EQUIPMENT_UNDO_APPROVAL_REQUIRED',reviewed);
    }
    if(event.type==='switch_equipment'){
        const q=event.review;
        const reviewed=reviewScheduledEquipmentSwitch(workspace,{expectedWorkspaceRevision:workspace.revision,
            expectedRevision:state.revision,slotId:q?.slotId,equipmentInstanceId:q?.identity?.equipmentInstanceId,
            attachmentId:q?.identity?.attachmentId,calibrationLoad:q?.calibrationLoad,allowPartial:q?.partial===true,allowWarmups:q?.warmupAware===true,allowRampResize:q?.rampReplacement!==undefined,allowWarmupRestart:q?.warmupRestart===true,allowTechnique:q?.techniqueInventory!==undefined,allowLiveCoaching:q?.liveInventory!==undefined,allowTopBackoff:q?.topBackoffAware===true,strengthBasis:q?.strengthBasis});
        if(reviewed.status!=='equipment_switch_review'||event.approved!==true||JSON.stringify(reviewed)!==JSON.stringify(q))
            return fail(reviewed.reason??'EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED',reviewed);
    }
    if(event.type==='approve_percentage_discovery'){
        const fresh=reviewScheduledPercentageDiscovery(workspace,{expectedWorkspaceRevision:workspace.revision,expectedRevision:state.revision,
            slotId:event.review?.slotId,basisRevision:event.review?.basisRevision,trainingMaxPercent:event.review?.trainingMaxPercent});
        if(event.approved!==true||fresh.status!=='same_workout_percentage_review'||
            JSON.stringify(fresh)!==JSON.stringify(request.percentageDiscoveryReview))
            return fail(fresh.reason??'EXACT_SAME_WORKOUT_PERCENTAGE_APPROVAL_REQUIRED',fresh);
        const {forecasts,workspaceRevision,planRevision,...runtimeReview}=fresh;
        if(JSON.stringify(runtimeReview)!==JSON.stringify(event.review))return fail('EXACT_SAME_WORKOUT_PERCENTAGE_APPROVAL_REQUIRED');
        const applied=reduceWorkout(state,event);
        if(applied.status!=='session_ready')return fail(applied.reason);
        const plan={...structuredClone(source),revision:source.revision+1,
            trainingMaxBases:[...structuredClone(source.trainingMaxBases??[]),structuredClone(fresh.basis)]};
        if(!validTrainingMaxRegistry(plan))return fail('INVALID_DEFERRED_PERCENTAGE_BASIS');
        const next=nextState(workspace,plan);next.activeWorkout=applied.state;
        return ready(next,'PERCENTAGE_DISCOVERY_APPROVED',{review:fresh});
    }
    const applied=reduceWorkout(state,event);
    if(applied.status!=='session_ready')return fail(applied.reason);
    if(applied.state.status!=='finished'){
        return ready({...keepWorkspace(workspace),revision:workspace.revision+1,
            activeWorkout:applied.state},'EVENT_APPLIED');
    }
    if(dayNumber(request.today)===null||request.today<entry.startedOn)return fail('COMPLETION_DATE_REQUIRED');
    const receipts=workoutReceipts(applied.state);
    if(receipts.status!=='receipts_ready')return fail('WORKOUT_RECEIPTS_UNRESOLVED');
    const old=workspace.coachingReceipts??[],ids=new Set(old.map(r=>r.receiptId));
    if(receipts.receipts.some(r=>ids.has(r.receiptId)))return fail('DUPLICATE_WORKOUT_RECEIPT');
    const plan=structuredClone(source),done=plan.calendar.entries.find(e=>e.id===entry.id);
    if(applied.state.abandonedPercentageDiscovery){
        if(receipts.receipts.length||receipts.extensionReceipts.length)return fail('ABANDONED_CALIBRATION_RECEIPT_CONFLICT');
        // All decisions in this active occurrence were reconciled above. A partial
        // multi-slot abandonment revokes exactly those initial bases, not other
        // plan history. The abandoned snapshot retains its full event stream.
        const decisions=state.percentageDiscoveries??[];
        if(decisions.length){
            const owned=(plan.trainingMaxBases??[]).filter(b=>b.discovery?.workoutId===state.workoutId);
            if(owned.length!==decisions.length||decisions.some(d=>!owned.some(b=>JSON.stringify(b)===JSON.stringify(d.basis))))
                return fail('ABANDONED_CALIBRATION_REGISTRY_CONFLICT');
            plan.trainingMaxBases=plan.trainingMaxBases.filter(b=>!owned.some(x=>JSON.stringify(x)===JSON.stringify(b)));
            if(!validTrainingMaxRegistry(plan))return fail('ABANDONED_CALIBRATION_REGISTRY_CONFLICT');
        }
        done.status='planned';delete done.workoutId;delete done.startedOn;
        if(scheduleMode(plan.calendar)==='flexible')done.date=null;
        const week=plan.weeks.find(w=>w.id===entry.weekId);
        if(!week)return fail('ISSUED_WEEK_MISSING');
        week.status=plan.calendar.entries.some(e=>e.weekId===week.id&&e.status!=='planned')?'issued':'planned';
        plan.revision++;
        if(!validateCalendar(plan))return fail('ABANDONED_CALIBRATION_CALENDAR_CONFLICT');
        const saved=publishCompletedWorkout(workspace,nextState(workspace,plan),applied.state,receipts,false,false);
        return {...saved,reason:'PERCENTAGE_CALIBRATION_ABANDONED',reopenedSessionId:done.id};
    }
    done.status='completed';done.completedOn=request.today;
    const week=plan.weeks.find(w=>w.id===entry.weekId);
    if(!week)return fail('ISSUED_WEEK_MISSING');
    if(plan.calendar.entries.filter(e=>e.weekId===week.id).every(resolved))week.status='completed';
    plan.revision++;
    if(!validateCalendar(plan))return fail('COMPLETED_CALENDAR_CONFLICT');
    return publishCompletedWorkout(workspace,nextState(workspace,plan),applied.state,receipts,week.status==='completed',false);
}
// Common completion publication: one actual-history and receipt authority.
function publishCompletedWorkout(workspace,next,state,receipts,weekCompleted,unscheduled){
    const old=workspace.coachingReceipts??[];
    next.activeWorkout=null;
    next.finishedWorkouts=[...copyHistory(workspace.finishedWorkouts??[]),state];
    next.coachingReceipts=[...copyHistory(old),...receipts.receipts];
    next.extensionReceipts=[...copyHistory(workspace.extensionReceipts??[]),...receipts.extensionReceipts];
    next.warmupReceipts=[...copyHistory(workspace.warmupReceipts??[]),...receipts.warmupReceipts];
    // Return only newly earned events for this completion. Historical
    // records remain a derived view of finished snapshots; retries use
    // ALREADY_APPLIED above and cannot award the same PR again.
    // A damaged history must not prevent the athlete saving today's work.
    const performance=reviewScheduledPerformance(next);
    const replayedWorkoutIds=new Set(next.finishedWorkouts.map(w=>w.workoutId));
    const performanceUpdate=performance.status==='performance_review'?{
        status:performance.status,historyCoverage:performance.historyCoverage,
        events:performance.events.filter(e=>e.workoutId===state.workoutId),
        prNotifications:reviewPRNotifications({events:performance.events,workoutId:state.workoutId,
            unmatchedReceipts:next.coachingReceipts.filter(r=>!replayedWorkoutIds.has(r.workoutId)),
            unknownHistoricalCoverage:referenceOnlyHistoryCoverage(next).unknown}),
        plateaus:Object.fromEntries(Object.entries(performance.plateaus)
            .filter(([,p])=>receipts.receipts.some(r=>r.receiptId===p.receiptId)))
    }:performance;
    return ready(next,'WORKOUT_COMPLETED',{weekCompleted,...(unscheduled?{unscheduled:true}:{}),
        receipts:receipts.receipts,performance:performanceUpdate});
}

// Corrections update one finished snapshot and its receipts atomically.
// Existing issued targets, actuals of other workouts, and calendar entries
// are historical facts; they are never retroactively reissued.
function correctFinishedWorkout(workspace,request,snapshot){
    if(workspace.activeWorkout)return fail('ACTIVE_WORKOUT_LOCK');
    if(request.expectedWorkspaceRevision!==workspace.revision)return fail('STALE_WORKSPACE');
    const replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||replay.state.status!=='finished'||
        JSON.stringify(replay.state)!==JSON.stringify(snapshot)||
        workspace.finishedWorkouts.filter(w=>w.workoutId===snapshot.workoutId).length!==1)
        return fail('FINISHED_WORKOUT_REPLAY_REQUIRED');
    const before=workoutReceipts(replay.state);
    const stored=(workspace.coachingReceipts??[]).filter(r=>r.workoutId===snapshot.workoutId);
    if(before.status!=='receipts_ready'||stored.length!==before.receipts.length||
        before.receipts.some(r=>!stored.some(s=>JSON.stringify(s)===JSON.stringify(r))))
        return fail('HISTORY_RECEIPT_RECONCILIATION_REQUIRED');
    const storedExtensions=(workspace.extensionReceipts??[]).filter(r=>r.workoutId===snapshot.workoutId);
    const storedWarmups=(workspace.warmupReceipts??[]).filter(r=>r.workoutId===snapshot.workoutId);
    const equalRows=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    if(!equalRows(storedExtensions,before.extensionReceipts)||!equalRows(storedWarmups,before.warmupReceipts))
        return fail('HISTORY_AUXILIARY_RECEIPT_RECONCILIATION_REQUIRED');
    const corrected=reduceWorkout(replay.state,request.event);
    if(corrected.status!=='session_ready')return fail(corrected.reason);
    const after=workoutReceipts(corrected.state);
    if(after.status!=='receipts_ready')return fail('CORRECTED_RECEIPTS_UNRESOLVED');
    const replacements=new Map(after.receipts.map(r=>[r.receiptId,r]));
    if(replacements.size!==stored.length||stored.some(r=>!replacements.has(r.receiptId)))
        return fail('CORRECTION_RECEIPT_IDENTITY_CONFLICT');
    // Explicit percentage training-max bases and recalibrations may
    // depend on this movement's earlier history. Do not silently change
    // the evidence behind an approved basis; specialized review follows.
    const edited=replay.state.rows.find(r=>r.id===request.event.rowId);
    const correctedReceiptId=before.receipts.find(r=>r.identity.slotId===edited.identity.slotId&&
        ['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>r.identity[k]===edited.identity[k]))?.receiptId??
        JSON.stringify([snapshot.workoutId,edited.identity.slotId]);
    if(workspace.finishedWorkouts.some(w=>w.workoutId!==snapshot.workoutId&&w.events?.some(e=>
        e.type==='switch_equipment'&&(e.review?.referenceId===correctedReceiptId||e.review?.historyPartition?.some(r=>r.receiptId===correctedReceiptId)))))
        return fail('HISTORY_EQUIPMENT_SWITCH_DECISION_REASSESSMENT_REQUIRED',correctedReceiptId);
    // Initial discovery evidence belongs to the exact completed source
    // row, including Freestyle. A generic actual correction must not
    // retroactively invalidate an approved training max.
    if(workspace.plans.some(p=>(p.trainingMaxBases??[]).some(b=>
        b.discovery?.workoutId===snapshot.workoutId&&b.discovery.rowId===edited.id)))
        return fail('HISTORY_PERCENTAGE_DISCOVERY_REASSESSMENT_REQUIRED',correctedReceiptId);
    const editedExercise=workoutExerciseBySlot(replay.state,edited.identity.slotId);
    // Only the latest verified top/backoff exposure can be corrected without
    // a separate downstream strength review. Later or ambiguous same-equipment
    // receipts (including imported ones) may underpin an approved load basis.
    const sameMovement=i=>i?.exerciseId===edited.identity.exerciseId&&i?.gymId===edited.identity.gymId&&
        i?.equipmentInstanceId===edited.identity.equipmentInstanceId&&i?.attachmentId===edited.identity.attachmentId;
    if((editedExercise?.strengthScheme||editedExercise?.percentageProtocol)&&(
        (workspace.coachingReceipts??[]).some(r=>r.receiptId!==correctedReceiptId&&sameMovement(r.identity)&&
            (!Number.isSafeInteger(r.completedAt)||r.completedAt>=snapshot.finishedAt))||
        workspace.finishedWorkouts.some(w=>w.workoutId!==snapshot.workoutId&&
            (!Number.isSafeInteger(w.finishedAt)||w.finishedAt>=snapshot.finishedAt)&&
            w.issuance?.exercises?.some(e=>sameMovement(e.identity)))))
        return fail('HISTORY_STRENGTH_DECISION_REASSESSMENT_REQUIRED',correctedReceiptId);
    if(workspace.plans.some(p=>planWeekHistory(p).some(w=>
        [w.amplifierSuspension,w.amplifierRestoration,...(w.recoveryAmplifierSuspensions??[])]
            .some(a=>a?.receiptIds?.includes(correctedReceiptId))))||
        workspace.finishedWorkouts.some(w=>w.issuance?.exercises?.some(e=>
            e.amplifierHold?.receiptId===correctedReceiptId||
            e.amplifierReentry?.adverseReceiptId===correctedReceiptId||
            e.amplifierReentry?.heldReceiptIds?.includes(correctedReceiptId)))||
        workspace.finishedWorkouts.some(w=>w.events?.some(e=>
            e.type==='record_manual_amplifier_hold'&&e.review?.hold?.receiptId===correctedReceiptId||
            e.type==='start_manual_amplifier'&&(e.review?.reentry?.adverseReceiptId===correctedReceiptId||
                e.review?.reentry?.heldReceiptIds?.includes(correctedReceiptId)))))
        return fail('HISTORY_AMPLIFIER_DECISION_REASSESSMENT_REQUIRED',correctedReceiptId);
    // Explicit lighter-session and interruption-return decisions have
    // receipt-bound or workout-wide readiness evidence. Do not allow
    // edits to silently change the basis of those accepted prescriptions.
    if(workspace.finishedWorkouts.some(w=>w.workoutId!==snapshot.workoutId&&(
        (w.issuance?.temporarySession===true&&
            w.issuance?.readiness?.reviewedWorkoutIds?.includes(snapshot.workoutId))||
        w.issuance?.exercises?.some(e=>e.temporaryLoad?.referenceId===correctedReceiptId||
            e.interruptionReturn?.referenceId===correctedReceiptId||e.injuryReturn?.referenceId===correctedReceiptId))))
        return fail('HISTORY_RECOVERY_DECISION_REASSESSMENT_REQUIRED',correctedReceiptId);
    // The dose experiment's stable baseline includes the entire working
    // roster, not just the selected muscle. Keep approved evidence intact
    // until an explicit decision reassessment can reconcile it. Follow-up
    // actuals remain editable until a retention/closure/reversal is approved.
    const experimentPlan=planFor(workspace,replay.state.issuance.planId);
    let phaseDependencies=[],recoveryDependencies=[];
    if(experimentPlan){
        const weeks=planWeekHistory(experimentPlan),weekId=replay.state.issuance.weekId;
        const depends=weeks.some((w,i)=>{
            const e=w.volumeExperiment;
            if(!e)return false;
            if(e.baselineWeekIds?.includes(weekId))return true;
            // A recorded keep/close decision stays in history; correcting a
            // follow-up actual makes it stale, so the trial is shown for a
            // fresh review rather than refusing the correction (register
            // I19, A069). A reversal already changed the plan from that
            // evidence, so its follow-up weeks stay locked.
            const reversed=weeks.some(v=>v.volumeExperimentResolution?.experimentWeekId===w.id);
            return reversed&&weeks.slice(i,i+4).some(v=>v.id===weekId);
        });
        if(depends)return fail('HISTORY_VOLUME_DECISION_REASSESSMENT_REQUIRED',correctedReceiptId);
        // Phase decisions use ordinary working-set evidence. A warmup
        // edit or extension-only edit is not itself a phase assessment
        // input; their independent safety/lineage guards still apply.
        if(edited.kind==='working'){
            phaseDependencies=weeks.filter(w=>w.coachPhaseDecision?.evidenceWeekIds.includes(weekId));
            recoveryDependencies=weeks.filter(w=>w.coachRecoveryDecision?.evidenceWeekIds.includes(weekId));
        }
    }
    const relatedBases=workspace.plans.flatMap(p=>(p.trainingMaxBases??[]).filter(b=>sameMovement(b.identity)));
    if(editedExercise?.percentageProtocol){
        // Initial athlete-selected main-lift basis is independent of actual
        // performance. Keep it unchanged. Limit this path to one registered
        // unshared basis and no recalibration; later or cross-plan bases
        // may depend on the original exposure and need separate review.
        const plan=planFor(workspace,replay.state.issuance.planId);
        const basis=editedExercise.percentageBasis;
        if(!plan||!validTrainingMaxRegistry(plan)||relatedBases.length!==1||
            !equalRows(relatedBases[0],basis)||basis.planId!==plan.id||
            basis.blockId!==editedExercise.percentageProtocol.blockId||
            workspace.plans.some(p=>(p.percentageRecalibrations??[]).some(r=>
                r.receiptId===correctedReceiptId||sameMovement(r.basis?.identity))))
            return fail('HISTORY_TRAINING_MAX_REVIEW_REQUIRED');
    }else if(relatedBases.length)return fail('HISTORY_TRAINING_MAX_REVIEW_REQUIRED');
    const next={...copyWorkspace(workspace),revision:workspace.revision+1,
        finishedWorkouts:workspace.finishedWorkouts.map(w=>w.workoutId===snapshot.workoutId?
            corrected.state:structuredClone(w)),
        coachingReceipts:(workspace.coachingReceipts??[]).map(r=>r.workoutId===snapshot.workoutId?
            replacements.get(r.receiptId):structuredClone(r))};
    if(storedExtensions.length){
        let i=0;
        next.extensionReceipts=workspace.extensionReceipts.map(r=>r.workoutId===snapshot.workoutId?
            structuredClone(after.extensionReceipts[i++]):structuredClone(r));
    }
    if(storedWarmups.length){
        const warmups=new Map(after.warmupReceipts.map(r=>[r.rowId,r]));
        if(warmups.size!==storedWarmups.length||storedWarmups.some(r=>!warmups.has(r.rowId)))
            return fail('CORRECTION_WARMUP_IDENTITY_CONFLICT');
        next.warmupReceipts=workspace.warmupReceipts.map(r=>r.workoutId===snapshot.workoutId?
            structuredClone(warmups.get(r.rowId)):structuredClone(r));
    }
    // Reassessment is permitted only when every original phase selection
    // remains exactly equivalent under the corrected evidence. Other
    // dependency guards above still apply. Never rewrite issued plans.
    const approval=request.event.phaseReassessment;
    if(phaseDependencies.length){
        const history=planWeekHistory(experimentPlan),decisions=[];
        for(const w of phaseDependencies){
            const decision=w.coachPhaseDecision,i=history.findIndex(x=>x.id===w.id);
            const prefix={...experimentPlan,weeks:history.slice(0,i),archivedBlocks:[]};
            const context={plan:prefix,asOf:decision.asOf};
            const prior=selectCoachPhase({...context,receipts:workspace.coachingReceipts,finishedWorkouts:workspace.finishedWorkouts});
            const revised=selectCoachPhase({...context,receipts:next.coachingReceipts,finishedWorkouts:next.finishedWorkouts});
            if(prior.status!=='phase_selection_ready'||revised.status!=='phase_selection_ready'||
                prior.sourceWeekId!==decision.sourceWeekId||prior.fromPhase!==decision.fromPhase||
                prior.nextPhase!==decision.nextPhase||
                !equalRows(prior.assessment.evidence.map(e=>e.weekId),decision.evidenceWeekIds)||
                !equalRows(prior,revised))
                return fail('HISTORY_COACH_PHASE_REASSESSMENT_REQUIRED',{
                    status:'phase_history_reassessment_unresolved',decisionWeekId:w.id,
                    reason:'ORIGINAL_PHASE_EVIDENCE_CHANGED',prior,revised});
            decisions.push({decisionWeekId:w.id,decision:structuredClone(decision),assessment:prior.assessment});
        }
        const {phaseReassessment:ignored,recoveryReassessment:ignoredRecovery,...event}=request.event;
        const review={status:'phase_history_reassessment_review',policyVersion:'phase-history-reassessment-v1',
            workspaceRevision:workspace.revision,event:structuredClone(event),decisions,mayAutoApply:false};
        if(approval?.accepted!==true||!equalRows(approval.review,review))
            return fail('HISTORY_COACH_PHASE_REASSESSMENT_REQUIRED',review);
    }else if(approval!==undefined)return fail('UNEXPECTED_PHASE_HISTORY_REASSESSMENT');
    const recoveryApproval=request.event.recoveryReassessment;
    if(recoveryDependencies.length){
        const history=planWeekHistory(experimentPlan),decisions=[];
        // A load or adverse-flag correction may change a later productive
        // restoration baseline even if its broad recovery class is unchanged.
        // This bounded path therefore permits only rep/RIR actual corrections.
        const {reps:oldReps,rir:oldRir,...oldActual}=edited.actual;
        const {reps:newReps,rir:newRir,...newActual}=request.event.actual;
        if(!equalRows(oldActual,newActual))
            return fail('HISTORY_COACH_RECOVERY_REASSESSMENT_REQUIRED',{
                status:'recovery_history_reassessment_unresolved',reason:'RECOVERY_LOAD_OR_ADVERSE_EVIDENCE_CHANGED'});
        for(const w of recoveryDependencies){
            const decision=w.coachRecoveryDecision,i=history.findIndex(x=>x.id===w.id);
            const prefix={...experimentPlan,weeks:history.slice(0,i),archivedBlocks:[]};
            const context={plan:prefix,asOf:decision.asOf};
            const assess=decision.action==='review_productive_restoration'?reviewRecoveryExit:assessContinuousCoaching;
            const prior=assess({...context,receipts:workspace.coachingReceipts,finishedWorkouts:workspace.finishedWorkouts});
            const revised=assess({...context,receipts:next.coachingReceipts,finishedWorkouts:next.finishedWorkouts});
            if(prior.status!=='coach_assessment_ready'||revised.status!=='coach_assessment_ready'||
                !prior.recommendations.some(r=>r.kind===decision.action&&r.authority==='coach')||
                !equalRows(prefix.weeks.slice(-2).map(x=>x.id),decision.evidenceWeekIds)||
                !equalRows(prior,revised))
                return fail('HISTORY_COACH_RECOVERY_REASSESSMENT_REQUIRED',{
                    status:'recovery_history_reassessment_unresolved',decisionWeekId:w.id,
                    reason:'ORIGINAL_RECOVERY_EVIDENCE_CHANGED',prior,revised});
            decisions.push({decisionWeekId:w.id,decision:structuredClone(decision),assessment:prior});
        }
        const {phaseReassessment:ignoredPhase,recoveryReassessment:ignoredRecovery,...event}=request.event;
        const review={status:'recovery_history_reassessment_review',policyVersion:'recovery-history-reassessment-v1',
            workspaceRevision:workspace.revision,event:structuredClone(event),decisions,mayAutoApply:false};
        if(recoveryApproval?.accepted!==true||!equalRows(recoveryApproval.review,review))
            return fail('HISTORY_COACH_RECOVERY_REASSESSMENT_REQUIRED',review);
    }else if(recoveryApproval!==undefined)return fail('UNEXPECTED_RECOVERY_HISTORY_REASSESSMENT');
    const performance=reviewScheduledPerformance(next);
    const affectedLaterWorkouts=next.finishedWorkouts.filter(w=>w.finishedAt>snapshot.finishedAt&&
        w.issuance.exercises.some(e=>e.identity.exerciseId===edited.identity.exerciseId&&
            e.identity.gymId===edited.identity.gymId&&e.identity.equipmentInstanceId===edited.identity.equipmentInstanceId&&
            e.identity.attachmentId===edited.identity.attachmentId)).map(w=>w.workoutId);
    return ready(next,'HISTORY_ACTUAL_CORRECTED',{performance,
        correction:{workoutId:snapshot.workoutId,rowId:edited.id,affectedLaterWorkouts,
            priorIssuancePreserved:true,notifyNewPR:false,...(phaseDependencies.length?{phaseReassessmentPreserved:true}:{}),
            ...(recoveryDependencies.length?{recoveryReassessmentPreserved:true}:{})}});
}

// A missing derived receipt is repairable only from a complete, exactly
// replayed and calendar-linked finished workout. Never infer actuals from
// a legacy summary, overwrite conflicting receipt bytes or issue new work.
export function reviewFinishedReceiptRepair(workspace,workoutId){
    if(!validWorkspace(workspace)||!key(workoutId)||workspace.activeWorkout)
        return fail('INACTIVE_WORKSPACE_AND_WORKOUT_REQUIRED');
    const snapshots=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===workoutId);
    if(snapshots.length!==1)return fail('EXACT_FINISHED_SNAPSHOT_REQUIRED');
    const snapshot=snapshots[0],r=restoreWorkout(snapshot);
    const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    if(r.status!=='session_ready'||r.state.status!=='finished'||!eq(r.state,snapshot))
        return fail('EXACT_FINISHED_SNAPSHOT_REPLAY_REQUIRED');
    if(!verifyManualAmplifierDecisionProvenance(workspace,r.state))
        return fail('FINISHED_MANUAL_AMPLIFIER_AUTHORITY_REQUIRED');
    if(!verifyIssuedAmplifierDecisionProvenance(workspace,r.state))
        return fail('FINISHED_ISSUED_AMPLIFIER_AUTHORITY_REQUIRED');
    if(r.state.issuance.freestyle!==undefined){
        if(!validFreestyleIssuance(r.state.issuance)||!verifyFreestyleProgressionProvenance(workspace,r.state)||freestyleCalendarConflict(workspace,workoutId))
            return fail('FINISHED_FREESTYLE_AUTHORITY_REQUIRED');
    }else{
        const plan=planFor(workspace,r.state.issuance.planId);
        if(!plan||!validatePlanHistory(plan)||!validateCalendar(plan))
            return fail('FINISHED_CALENDAR_LINK_REQUIRED');
        const links=plan.calendar?.entries.filter(e=>e.workoutId===workoutId&&e.status==='completed'&&
            e.weekId===r.state.issuance.weekId&&e.dayId===r.state.issuance.dayId)??[];
        if(links.length!==1)return fail('FINISHED_CALENDAR_LINK_REQUIRED');
    }
    const derived=workoutReceipts(r.state);
    if(derived.status!=='receipts_ready')return fail('WORKOUT_RECEIPTS_UNRESOLVED');
    const missing={},orderRepair=[];
    const groups=[
        ['coachingReceipts',derived.receipts,v=>v.receiptId],
        ['extensionReceipts',derived.extensionReceipts,v=>JSON.stringify([v.workoutId,v.baseRowId,v.stage])],
        ['warmupReceipts',derived.warmupReceipts,v=>JSON.stringify([v.workoutId,v.rowId])]
    ];
    for(const [name,expected,id] of groups){
        const all=workspace[name]??[];
        if(!Array.isArray(all))return fail('INVALID_RECEIPT_COLLECTION',name);
        const expectedById=new Map(expected.map(v=>[id(v),v]));
        if(expectedById.size!==expected.length)return fail('DUPLICATE_DERIVED_RECEIPT',name);
        const seen=new Set();
        // A duplicate identity outside the target workout also conflicts.
        for(const v of all){
            if(!v||typeof v!=='object')return fail('INVALID_RECEIPT_COLLECTION',name);
            const k=id(v);
            if(v.workoutId!==workoutId&&!expectedById.has(k))continue;
            if(seen.has(k)||!expectedById.has(k)||!eq(expectedById.get(k),v))
                return fail('CONFLICTING_STORED_RECEIPT',name);
            seen.add(k);
        }
        missing[name]=expected.filter(v=>!seen.has(id(v))).map(v=>structuredClone(v));
        const actualOrder=all.filter(v=>v.workoutId===workoutId).map(id);
        const expectedOrder=expected.filter(v=>seen.has(id(v))).map(id);
        if(!eq(actualOrder,expectedOrder))orderRepair.push(name);
    }
    if(Object.values(missing).every(rows=>rows.length===0)&&orderRepair.length===0)
        return {status:'receipt_repair_not_needed',workoutId,mayAutoApply:false};
    return {status:'receipt_repair_review',policyVersion:'missing-receipt-repair-v1',
        workspaceRevision:workspace.revision,workoutId,snapshotRevision:snapshot.revision,
        missing,orderRepair,mayAutoApply:false};
}
export function applyFinishedReceiptRepair(workspace,request){
    if(request?.expectedWorkspaceRevision!==workspace?.revision)return fail('STALE_WORKSPACE');
    const reviewed=reviewFinishedReceiptRepair(workspace,request?.workoutId);
    if(reviewed.status==='receipt_repair_not_needed')return ready(workspace,'ALREADY_APPLIED');
    if(reviewed.status!=='receipt_repair_review')return reviewed;
    if(request?.accepted!==true||JSON.stringify(request.review)!==JSON.stringify(reviewed))
        return fail('EXACT_RECEIPT_REPAIR_APPROVAL_REQUIRED',reviewed);
    const next={...copyWorkspace(workspace),revision:workspace.revision+1};
    const source=workspace.finishedWorkouts.find(w=>w.workoutId===reviewed.workoutId);
    const derived=workoutReceipts(restoreWorkout(source).state);
    const canonical={coachingReceipts:derived.receipts,extensionReceipts:derived.extensionReceipts,
        warmupReceipts:derived.warmupReceipts};
    // Replace only the target workout's derived projection, in canonical
    // replay order. Preserve every unrelated receipt and its relative order.
    const later=new Set(workspace.finishedWorkouts.filter(w=>w.finishedAt>source.finishedAt).map(w=>w.workoutId));
    for(const name of Object.keys(reviewed.missing)){
        if(!reviewed.missing[name].length&&!reviewed.orderRepair.includes(name))continue;
        const existing=workspace[name]??[],first=existing.findIndex(v=>v.workoutId===reviewed.workoutId);
        const unrelated=existing.filter(v=>v.workoutId!==reviewed.workoutId);
        const nextKnown=unrelated.findIndex(v=>later.has(v.workoutId));
        const insert=first<0?(nextKnown<0?unrelated.length:nextKnown):first;
        unrelated.splice(insert,0,...canonical[name]);
        next[name]=structuredClone(unrelated);
    }
    return ready(next,'MISSING_HISTORY_RECEIPTS_REPAIRED',{repair:reviewed,notifyNewPR:false});
}

// Explicit history read also supports a reopened application. Do not
// mistake missing historical replay coverage for an all-time record.
export function reviewScheduledPerformance(workspace,options,onReplay){
    if(!validWorkspace(workspace))return {status:'performance_unresolved',reason:'INVALID_WORKSPACE'};
    const snapshots=workspace.finishedWorkouts??[];
    // Analytics must not silently reconcile inconsistent materialized
    // history. Keep the older event-replay/repair contract opt-in separate.
    let mismatch=null;
    const strict=options?.requireExactHistory===true;
    const result=reviewFinishedPerformance(snapshots,options,strict?(snapshot,state)=>{
        if(mismatch===null&&snapshot!==state&&JSON.stringify(snapshot)!==JSON.stringify(state))mismatch=snapshot.workoutId;
        if(typeof onReplay==='function')onReplay(snapshot,state);
    }:onReplay);
    if(result.status!=='performance_review')return result;
    if(mismatch!==null)return {status:'performance_unresolved',reason:'EXACT_PERFORMANCE_HISTORY_MISMATCH',workoutId:mismatch};
    return finishScheduledPerformance(workspace,snapshots,result);
}
// Every changed workspace must revalidate cross-workout provenance and
// coverage, even if all local reducer-derived receipts were reusable.
export function createStrictScheduledPerformanceReader(){
    const read=createStrictFinishedPerformanceReader();
    return (workspace,options={})=>{
        if(!validWorkspace(workspace))return {result:{status:'performance_unresolved',reason:'INVALID_WORKSPACE'},metrics:{replayed:0,reused:0}};
        const snapshots=workspace.finishedWorkouts??[];
        const {result,metrics}=read(snapshots,options);
        return {result:result.status==='performance_review'?finishScheduledPerformance(workspace,snapshots,result):result,metrics};
    };
}
function finishScheduledPerformance(workspace,snapshots,result){
    // A structurally valid workout can still carry an unsupported
    // cross-workout technique decision. Withhold derived PRs and trends
    // rather than certify that decision through Progress. The completion
    // writer deliberately saves actuals even when performance is unresolved.
    for(const snapshot of snapshots){
        if(!verifyIssuedAmplifierDecisionProvenance(workspace,snapshot))
            return {status:'performance_unresolved',reason:'ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED',workoutId:snapshot.workoutId};
        if(!verifyManualAmplifierDecisionProvenance(workspace,snapshot))
            return {status:'performance_unresolved',reason:'MANUAL_AMPLIFIER_DECISION_PROVENANCE_REQUIRED',workoutId:snapshot.workoutId};
    }
    const known=new Set(snapshots.map(s=>s.workoutId));
    const unmatched=(workspace.coachingReceipts??[]).filter(r=>!known.has(r.workoutId)).length;
    const reference=referenceOnlyHistoryCoverage(workspace);
    return {...result,historyCoverage:{replayedWorkouts:known.size,unmatchedReceipts:unmatched,
        ...(reference.unknown?{referenceOnly:reference}:{}),
        scope:unmatched||reference.unknown?'replay_history_only':'available_replay_history'}};
}

// Clock-aware command adapter. The same CAS replacement commits the
// event and its elapsed-clock anchor. Existing wall-time callers remain
// compatible, but cannot mutate a clock-bound active workout without
// supplying its next exact observation.
export function reviewScheduledWorkoutClock(workspace,sample){
    const replay=restoreWorkout(workspace?.activeWorkout);
    if(replay.status!=='session_ready')return fail('ACTIVE_WORKOUT_REPLAY_REQUIRED');
    if(replay.reason==='TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED')return fail(replay.reason);
    return projectWorkoutClock(replay.state,workspace.workoutClockAnchor,sample);
}
// Platform delivery acknowledgement is separate from training events.
export function reviewScheduledRestAlert(workspace,sample,previous){
    if(!workspace?.activeWorkout)return reconcileRestAlert({status:'rest_alert_idle'},previous);
    const replay=restoreWorkout(workspace.activeWorkout);
    const review=replay.reason==='TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED'?
        {status:'rest_alert_unresolved',reason:replay.reason,alert:null}:
        replay.status==='session_ready'?reviewRestAlert(replay.state,workspace.workoutClockAnchor,sample):
        {status:'rest_alert_unresolved',reason:'ACTIVE_WORKOUT_REPLAY_REQUIRED'};
    return {...reconcileRestAlert(review,previous,workspace.restAlertAcknowledgedId),review};
}
function applyRestAlertAcknowledgement(workspace,request){
    if(request?.expectedWorkspaceRevision!==workspace.revision)return fail('STALE_WORKSPACE');
    const review=reviewScheduledRestAlert(workspace,request.clockSample).review;
    const ack=acknowledgeRestAlert(review,request.alertId,workspace.restAlertAcknowledgedId);
    if(ack.status!=='rest_alert_ack_ready')return fail(ack.reason);
    if(ack.reason==='ALREADY_ACKNOWLEDGED')return ready(workspace,'ALREADY_APPLIED');
    return ready({...copyWorkspace(workspace),revision:workspace.revision+1,
        restAlertAcknowledgedId:ack.acknowledgedId},ack.reason);
}
export function reviewScheduledClockRecovery(workspace,sample,choice){
    const replay=restoreWorkout(workspace?.activeWorkout);
    if(replay.status!=='session_ready')return fail('ACTIVE_WORKOUT_REPLAY_REQUIRED');
    if(replay.reason==='TRANSITIONAL_EFFORT_POLICY_REVIEW_REQUIRED')return fail(replay.reason);
    return reviewWorkoutClockRecovery(replay.state,workspace.workoutClockAnchor,sample,choice);
}
export function applyClockedScheduledTraining(workspace,request,kind){
    if(kind==='start'){
        const sample=request?.clockSample;
        if(sample?.wallMs!==request?.issuedAt)return fail('EXACT_ISSUANCE_CLOCK_SAMPLE_REQUIRED');
        const result=startScheduledWorkout(workspace,request);
        if(result.status!=='training_ready')return result;
        const captured=captureWorkoutClock(result.workspace.activeWorkout,sample);
        if(captured.status!=='workout_clock_anchor')return fail(captured.reason);
        return {...result,workspace:{...result.workspace,workoutClockAnchor:captured.anchor}};
    }
    if(kind!=='event')return fail('INVALID_CLOCKED_TRAINING_COMMAND');
    const event=request?.event,sample=request?.clockSample;
    // Retry the original event bytes rather than re-dating a successful
    // command on a different clock sample after process recovery.
    const previous=(workspace?.activeWorkout?.workoutId===event?.workoutId?workspace.activeWorkout.events?.find(e=>e.id===event?.id):null)||
        workspace?.finishedWorkouts?.find(w=>w.workoutId===event?.workoutId)?.events?.find(e=>e.id===event?.id);
    if(previous)return applyScheduledWorkoutEvent(workspace,request);
    if(event?.type==='recover_clock'){
        const reviewed=reviewScheduledClockRecovery(workspace,sample,event.recovery?.choice);
        if(reviewed.status!=='workout_clock_recovery_review')return fail(reviewed.reason,reviewed);
        if(event.approved!==true||JSON.stringify(event.recovery)!==JSON.stringify(reviewed)||event.at!==reviewed.at)
            return fail('EXACT_APPROVED_CLOCK_RECOVERY_REQUIRED',reviewed);
    }else{
        const clock=reviewScheduledWorkoutClock(workspace,sample);
        if(clock.status!=='workout_clock_ready')return fail(clock.reason,clock);
        if(event?.at!==clock.logicalNow)return fail('EXACT_PROJECTED_EVENT_TIME_REQUIRED',clock);
    }
    const result=applyScheduledWorkoutEventInternal(workspace,request,true);
    if(result.status!=='training_ready'||result.reason==='ALREADY_APPLIED')return result;
    const next={...result.workspace};
    if(next.activeWorkout){
        const captured=captureWorkoutClock(next.activeWorkout,sample);
        if(captured.status!=='workout_clock_anchor')return fail(captured.reason);
        next.workoutClockAnchor=captured.anchor;
    }else{delete next.workoutClockAnchor;delete next.restAlertAcknowledgedId;}
    return {...result,workspace:next};
}

export async function commitScheduledTraining(store,request,kind){
    if(!store||typeof store.read!=='function'||typeof store.compareAndSwap!=='function'||
        !['start','freestyle_start','freestyle_routine','event','exercise_feedback','rest_alert_ack','history_receipt_repair','active_effort_reconciliation'].includes(kind))return fail('INVALID_TRAINING_STORE');
    try{
        const current=await (store.readSaved?.()??store.read());
        if(current?.legacyPercentageShadow===true||current?.activeWorkout?.issuance?.legacyPercentageShadow===true)
            return fail('LEGACY_PERCENTAGE_SHADOW_PERSISTENCE_FORBIDDEN');
        const clocked=kind==='start'?request?.clockSample!==undefined:
            kind==='event'&&(current.workoutClockAnchor!==undefined||request?.clockSample!==undefined);
        const result=kind==='active_effort_reconciliation'?await applyActiveEffortReconciliation(current,request):
            kind==='freestyle_routine'?applyFreestyleRoutineChange(current,request):
            kind==='freestyle_start'?startFreestyleWorkout(current,request):
            kind==='history_receipt_repair'?applyFinishedReceiptRepair(current,request):
            kind==='rest_alert_ack'?applyRestAlertAcknowledgement(current,request):
            clocked?applyClockedScheduledTraining(current,request,kind):
            kind==='start'?startScheduledWorkout(current,request):kind==='exercise_feedback'?
            applyExerciseFeedback(current,request):applyScheduledWorkoutEvent(current,request);
        if(result.status!=='training_ready'||result.reason==='ALREADY_APPLIED')return result;
        if(await store.compareAndSwap({revision:current.revision,fingerprint:await fingerprint(current)},result.workspace)!==true)
            return fail('CONCURRENT_WORKSPACE_CHANGE');
        return result;
    }catch(e){return fail('PERSISTENCE_RESULT_UNKNOWN',String(e?.message??e));}
}
