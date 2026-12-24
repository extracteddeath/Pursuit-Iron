import {builderDays} from './browser-builder-choices.mjs';
import {reviewCoachPhaseStrategy} from './coach-phase.mjs';
import {planAutomaticCycle,referenceAthleteBounds} from './automatic-intent.mjs';
import {executablePredecessor} from './catalog-contract.mjs';
import {EXERCISES as canonicalCatalog} from '../modules/next-engine/exercise-db.js';
import {fingerprint} from './plan-operations.mjs';
import {resolveExactCatalogRevision} from './catalog-revision.mjs';
import {validContinuous,reviewContinuousTransition,COACH_PERMISSIONS} from './continuous-policy.mjs';
import {validateCalendar} from './training-calendar.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {assessContinuousCoaching,reviewRecoveryExit} from './coach-assessment.mjs';
const fail=(reason,detail=null)=>({status:'queued_renewal_unresolved',reason,detail,mayApply:false});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0;
const clone=structuredClone;
// Explicit choices resolve differences in the two engines. The old
// adapter remains the authority for the queued settings, physical stock,
// bans, requested frequencies and muscle priorities. This review creates
// no new plan, completed boundary, permission or receipt.
export async function reviewQueuedRenewalIntent({source,choices,catalog,sourceQueueFingerprint,configuration,unchangedDayIdentity}={}){
    try{
        const settings=source?.settings,r=source?.request;
        if(!settings||!r||await fingerprint(settings)!==sourceQueueFingerprint||!validContinuous(configuration)||
            configuration.preset!=='auto_coach'||!Array.isArray(catalog)||!choices||
            !['minimalist','balanced','high_volume'].includes(choices.volumeApproach)||
            !['straight_curve','top_backoff'].includes(choices.strengthStyle)||typeof choices.allowTricepsOnLower!=='boolean'||
            !Array.isArray(choices.anchors)||!Array.isArray(choices.phases))
            return fail('EXACT_QUEUED_RENEWAL_CHOICES_REQUIRED');
        if(settings.split!=='auto'&&choices.split!==settings.split)return fail('QUEUED_FIXED_SPLIT_MISMATCH');
        const topology=builderDays(choices.split,settings.days);
        // A compatible unchanged source may retain its exact persisted
        // day IDs. This is identity continuity, not permission to alter
        // a split. Reject any changed order/intent or ambiguous identity.
        const retainDays=unchangedDayIdentity!==undefined;
        if(retainDays&&(!Array.isArray(unchangedDayIdentity)||unchangedDayIdentity.length!==topology.length||
            new Set(unchangedDayIdentity.map(d=>d.dayId)).size!==topology.length||
            unchangedDayIdentity.some((d,i)=>!key(d.dayId)||d.intent!==topology[i]?.intent)))
            return fail('UNCHANGED_SOURCE_DAY_IDENTITY_MISMATCH');
        const dayMap=new Map(topology.map((d,i)=>[d.id,retainDays?unchangedDayIdentity[i].dayId:d.id]));
        if(!topology.length||r.schedule.days.length!==topology.length)return fail('QUEUED_SPLIT_FREQUENCY_REVIEW_REQUIRED');
        const goal={both:'powerbuilding',strength:'strength',hypertrophy:'hypertrophy'}[settings.goal];
        const phase=reviewCoachPhaseStrategy(goal,choices.phases);
        if(phase.status!=='phase_strategy_ready'||choices.phases.some(p=>p.phase==='peak'&&p.weeks<2))
            return fail('QUEUED_PHASE_LENGTH_REVIEW_REQUIRED',phase);
        // The archived old request may contain independently configured
        // day constraints. Transfer each ordered day without broadening it.
        const days=topology.map((d,i)=>{
            const old=r.schedule.days[i];
            return {...d,id:dayMap.get(d.id),maximumSeconds:old.maxMinutes*60,overheadSeconds:420,maxVisits:12,
                maxBarbellVisits:old.maxBarbellMovements??r.restrictions.maxBarbellMovementsPerDay,
                ...(old.equipmentOverride?{equipmentOverride:clone(old.equipmentOverride)}:{})};
        });
        const excluded=[...new Set(r.preferences.avoidedExercises??[])].sort(),defs=new Map(catalog.map(e=>[e.id,e]));
        const selected=Object.entries(r.goal.liftPriorities??{}).filter(([,v])=>v!=='maintenance');
        const anchors=[];
        for(const a of choices.anchors){
            if(!a||!key(a.lift)||!selected.some(([id])=>id===a.lift)||!dayMap.has(a.dayId)||
                !key(a.exerciseId)||excluded.includes(a.exerciseId)||!(defs.get(a.exerciseId)?.liftSpecificity?.[a.lift]>.45)||
                !['primary_strength','secondary_strength'].includes(a.role)||!int(a.sets,1,8))return fail('QUEUED_STRENGTH_ANCHOR_MISMATCH',{
                    anchor:a,selected,available:defs.has(a?.exerciseId),excluded:excluded.includes(a?.exerciseId),specificity:defs.get(a?.exerciseId)?.liftSpecificity??null});
            anchors.push({lift:a.lift,dayId:dayMap.get(a.dayId),exerciseId:a.exerciseId,sets:a.sets,role:a.role});
        }
        if(new Set(anchors.map(a=>a.dayId+':'+a.exerciseId)).size!==anchors.length)return fail('QUEUED_DUPLICATE_ANCHOR');
        for(const [lift] of selected){
            const exposures=anchors.filter(a=>a.lift===lift),frequency=r.goal.liftFrequency?.[lift],variant=r.preferences.preferredStrengthVariants?.[lift];
            if(!exposures.length||new Set(exposures.map(a=>a.dayId)).size!==exposures.length||
                frequency!==undefined&&exposures.length!==frequency||!exposures.some(a=>a.role==='primary_strength')||
                variant&&!exposures.some(a=>a.exerciseId===variant))
                return fail('QUEUED_STRENGTH_FREQUENCY_OR_VARIANT_MISMATCH',{lift,frequency,variant});
        }
        if(goal!=='hypertrophy'&&!anchors.some(a=>a.role==='primary_strength'))return fail('QUEUED_STRENGTH_SELECTION_REQUIRED');
        if(!['auto','double','dynamic','linear','ladder'].includes(r.preferences.progressionStyle??'auto'))
            return fail('QUEUED_ADVANCED_METHOD_REVIEW_REQUIRED');
        const input={catalog,athlete:{experience:r.athlete.experience,volumeApproach:choices.volumeApproach,
            musclePriorities:clone(r.goal.musclePriorities)},split:choices.split,days,equipment:clone(r.equipment.available),
            allowBodyweight:r.equipment.bodyweight==='allow',allowTricepsOnLower:choices.allowTricepsOnLower,
            allowSupersets:r.restrictions.allowSupersets,excludedExerciseIds:excluded,
            progressionMethod:r.preferences.progressionStyle??'auto',strengthExposureMode:'auto',strengthStyle:choices.strengthStyle,
            phases:choices.phases.map((p,i)=>({id:'queued-block-'+(i+1),phase:p.phase,weeks:p.weeks,
                maximumAccessorySets:choices.volumeApproach==='high_volume'?5:4,
                anchors:anchors.map(({lift,...a})=>({...a,sets:p.phase==='peak'?Math.min(a.sets,2):a.sets}))}))};
        const constructed=planAutomaticCycle(input,{allowConstrainedReview:false});
        if(constructed.status!=='cycle_constructed_for_review')return fail('QUEUED_RENEWAL_CONSTRUCTION_UNRESOLVED',constructed);
        const {catalog:unused,...recipeInput}=input;
        const preferenceManifest={schemaVersion:1,goal,split:input.split,days:days.length,
            sessionLimits:days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds,maxBarbellVisits:d.maxBarbellVisits,
                ...(d.equipmentOverride?{equipmentOverride:clone(d.equipmentOverride)}:{})})),
            experience:input.athlete.experience,volumeApproach:input.athlete.volumeApproach,musclePriorities:clone(input.athlete.musclePriorities),
            equipment:clone(input.equipment),allowBodyweight:input.allowBodyweight,allowSupersets:input.allowSupersets,
            allowTricepsOnLower:input.allowTricepsOnLower,excludedExerciseIds:clone(input.excludedExerciseIds),
            strengthStyle:input.strengthStyle,progressionMethod:input.progressionMethod,anchors:clone(anchors),phaseStrategy:clone(phase.phaseStrategy)};
        // No implicit boundary, recipe installation or acceptance. This is
        // a prospective exact reviewed new-round plan, not present training.
        return {status:'queued_renewal_review',schemaVersion:1,sourceQueueFingerprint,sourceRequestFingerprint:await fingerprint(r),
            catalogFingerprint:await fingerprint(catalog),sourceSchedule:clone(r.schedule),sourceStrengthSelection:clone(r.goal.liftPriorities),
            sourceFrequencies:clone(r.goal.liftFrequency),sourceVariants:clone(r.preferences.preferredStrengthVariants??{}),
            sourceAdaptTrainingSplit:settings.adaptTrainingSplit,choices:clone(choices),goal,phaseStrategy:phase.phaseStrategy,
            configuration:clone(configuration),preferenceManifest,construction:{kind:'automatic',input:recipeInput},preview:constructed.proposal,
            effectiveBoundary:'next_round_only',completedBoundaryVerified:false,mayApply:false};
    }catch(error){return fail(error?.message??'QUEUED_RENEWAL_TRANSLATION_FAILED');}
}

// Review a completed source round against the already reviewed prospective
// next-round programming. This is evidence for a later explicit transition
// transaction, not an append or materialization operation. In particular,
// an unstarted or merely marked-complete round never qualifies.
export async function reviewQueuedRoundBoundary({candidate,workspace,expectedWorkspaceRevision,asOf,userDirectedChanges=[],includeExecutableCandidate=false}={}){
    try{
        const queue=candidate?.queuedRenewalReview,source=candidate?.plan;
        if(candidate?.mode!=='auto_coach'||candidate.activationBlocked!==true||queue?.status!=='queued_renewal_review'||
            queue.effectiveBoundary!=='next_round_only'||queue.mayApply!==false||
            !source||await fingerprint(candidate.unchangedRenewal?.settings??candidate.queuedPreferences)!==queue.sourceQueueFingerprint||
            (candidate.unchangedRenewal&&(candidate.queuedPreferences!==null||candidate.queuedPreferenceReview?.status!=='no_queued_preferences'||
                candidate.unchangedRenewal.sourceFingerprint!==queue.sourceQueueFingerprint||
                candidate.unchangedRenewal.requestFingerprint!==queue.sourceRequestFingerprint))||
            workspace?.revision!==expectedWorkspaceRevision||workspace.activeWorkout||
            !int(asOf,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(userDirectedChanges)||
            new Set(userDirectedChanges).size!==userDirectedChanges.length||userDirectedChanges.some(k=>!COACH_PERMISSIONS.includes(k)))
            return fail('EXACT_QUEUED_ROUND_BOUNDARY_INTENT_REQUIRED');
        const plan=workspace.plans?.find(p=>p.id===source.id);
        if(!plan||plan.archivedBlocks?.length||!validateCalendar(plan)||
            JSON.stringify(plan.preferences)!==JSON.stringify(source.preferences)||
            JSON.stringify(plan.continuous)!==JSON.stringify(source.continuous)||
            plan.policyVersion!==source.policyVersion||plan.weeks.length!==source.weeks.length||
            plan.weeks.some((w,i)=>w.status!=='completed'||
                JSON.stringify({...w,status:'planned'})!==JSON.stringify({...source.weeks[i],status:'planned'})))
            return fail('EXACT_COMPLETED_SOURCE_ROUND_REQUIRED');
        const snapshots=workspace.finishedWorkouts??[],receipts=workspace.coachingReceipts??[];
        if(!Array.isArray(snapshots)||!Array.isArray(receipts)||
            new Set(snapshots.map(w=>w.workoutId)).size!==snapshots.length||
            new Set(receipts.map(r=>r.receiptId)).size!==receipts.length)
            return fail('QUEUED_BOUNDARY_HISTORY_AMBIGUOUS');
        const byId=new Map(snapshots.map(w=>[w.workoutId,w])),receiptGroups=new Map();
        for(const r of receipts){const rows=receiptGroups.get(r.workoutId)??[];rows.push(r);receiptGroups.set(r.workoutId,rows);}
        const evidence=[];let last=0;
        for(const week of plan.weeks)for(const session of week.sessions){
            const entry=plan.calendar.entries.find(e=>e.weekId===week.id&&e.dayId===session.dayId);
            const snapshot=byId.get(entry?.workoutId);
            if(entry?.status!=='completed'||!snapshot||!int(snapshot.finishedAt,last+1,asOf))
                return fail('QUEUED_BOUNDARY_EXACT_COMPLETION_REQUIRED',entry?.id??null);
            const replay=restoreWorkout(snapshot);
            if(replay.status!=='session_ready'||replay.state.status!=='finished'||
                JSON.stringify(replay.state)!==JSON.stringify(snapshot)||
                snapshot.issuance.planId!==plan.id||snapshot.issuance.weekId!==week.id||
                snapshot.issuance.dayId!==session.dayId||snapshot.issuance.shortSession||
                snapshot.issuance.temporarySession||snapshot.issuance.interruptionReturn)
                return fail('QUEUED_BOUNDARY_REPLAY_REQUIRED',snapshot.workoutId);
            const projected=workoutReceipts(replay.state),stored=receiptGroups.get(snapshot.workoutId)??[];
            if(projected.status!=='receipts_ready'||projected.receipts.length!==session.exercises.length||
                stored.length!==projected.receipts.length||projected.receipts.some(r=>
                    !stored.some(s=>JSON.stringify(s)===JSON.stringify(r))||
                    !session.exercises.some(e=>e.slotId===r.identity.slotId&&e.exerciseId===r.identity.exerciseId&&e.sets===r.plannedWorkingSets)||
                    r.sets.some(s=>s.status!=='performed'||s.pain||s.interrupted||s.techniqueBreakdown||s.nonComparable||s.rir===null)))
                return fail('QUEUED_BOUNDARY_COMPARABLE_RECEIPTS_REQUIRED',snapshot.workoutId);
            last=snapshot.finishedAt;evidence.push({workoutId:snapshot.workoutId,weekId:week.id,dayId:session.dayId,
                finishedAt:last,receiptIds:projected.receipts.map(r=>r.receiptId),fingerprint:await fingerprint(snapshot)});
        }
        if(snapshots.filter(w=>w.issuance?.planId===plan.id).length!==evidence.length||
            receipts.filter(r=>r.planId===plan.id).length!==evidence.reduce((n,e)=>n+e.receiptIds.length,0))
            return fail('QUEUED_BOUNDARY_HISTORY_COVERAGE_MISMATCH');
        const exit=plan.weeks.at(-1),assessment=(exit.phase==='recovery'?reviewRecoveryExit:assessContinuousCoaching)({
            plan,receipts,finishedWorkouts:snapshots,asOf});
        if(assessment.status!=='coach_assessment_ready'||!['maintain','return_review'].includes(assessment.state))
            return fail('QUEUED_BOUNDARY_RECOVERY_OR_ATHLETE_REVIEW_REQUIRED',assessment);
        const weeks=queue.preview?.weeks;
        if(!Array.isArray(weeks)||!weeks.length||weeks.some(w=>w.audit?.status!=='pass'))return fail('QUEUED_BOUNDARY_AUDITED_PROGRAM_REQUIRED');
        const next=weeks.map((w,i)=>({...w,absoluteWeek:plan.weeks.length+i+1}));
        const transition=reviewContinuousTransition({configuration:plan.continuous,previous:exit,weeks:next,userDirectedChanges});
        if(transition.status!=='continuous_transition_ready')return fail(transition.reason,transition.detail);
        // A queued request must not silently discard an individually
        // protected prescription. List the exact protected slots requiring
        // a separate athlete review before any future transaction.
        const protectedSource=plan.weeks.findLast(w=>!['peak','recovery'].includes(w.phase))??exit;
        const first=next[0],protectedConflicts=protectedSource.sessions.flatMap(s=>s.exercises.filter(e=>
            protectedSource.protectedSlotIds.includes(e.slotId)||e.userOwned||e.protected||e.prescription?.owner==='manual'||
            Object.values(e.prescription?.ownership??{}).includes('user')).map(e=>{
                const retained=first.sessions.find(d=>d.dayId===s.dayId)?.exercises.find(n=>n.slotId===e.slotId);
                return JSON.stringify(retained)===JSON.stringify(e)?null:{dayId:s.dayId,slotId:e.slotId,exerciseId:e.exerciseId};
            }).filter(Boolean));
        const programming=await reviewQueuedProgrammingContinuity(queue,protectedSource,userDirectedChanges,includeExecutableCandidate);
        const {executableCandidate,...programmingReview}=programming;
        const proposal={schemaVersion:1,workspaceRevision:workspace.revision,planId:plan.id,planRevision:plan.revision,
            sourceRound:candidate.boundary.round,sourceFingerprint:candidate.sourceFingerprint,rawFingerprint:candidate.rawFingerprint,
            sourceQueueFingerprint:queue.sourceQueueFingerprint,queuedProgrammingFingerprint:await fingerprint(queue.preview),
            sourceBoundaryWeekId:exit.id,sourceRoundFingerprint:await fingerprint(source),asOf,completedEvidence:evidence,
            assessment,transition,protectedConflicts,programming:programmingReview,userDirectedChanges:[...userDirectedChanges],
            nextRoundSummary:next.map(w=>({absoluteWeek:w.absoluteWeek,phase:w.phase,workingSets:w.audit.workingSets})),
            activationBlocked:true,mayApply:false};
        return {status:'queued_completed_boundary_review',proposal,reviewFingerprint:await fingerprint(proposal),
            ...(executableCandidate?{executableCandidate}:{}),mayApply:false};
    }catch(error){return fail(error?.message??'QUEUED_BOUNDARY_REVIEW_FAILED');}
}

// Distinguish an attractive fresh-cycle preview from an executable,
// predecessor-aware continuation. A user-requested shorter split can
// reduce capacity; expose actual dose loss rather than equating a valid
// independent cycle with continuity. No automatic override is authorized.
async function reviewQueuedProgrammingContinuity(queue,productive,userDirectedChanges,includeExecutableCandidate=false){
    const unavailable=(reason,detail=null)=>({status:'queued_programming_continuity_unresolved',reason,detail,mayApply:false});
    const historicalCatalog=await resolveExactCatalogRevision(canonicalCatalog,queue.catalogFingerprint,fingerprint);
    if(!productive||productive.audit?.status!=='pass'||!historicalCatalog)
        return unavailable('EXACT_PRODUCTIVE_CATALOG_REQUIRED');
    const ids=[...new Set([...productive.audit.ledgers,...queue.preview.weeks.flatMap(w=>w.audit.ledgers)]
        .map(t=>t.id).filter(id=>/^(direct|fractional|region)\./.test(id)))].sort();
    const measure=week=>{
        const r=executablePredecessor(week,historicalCatalog,ids);
        if(r.status!=='predecessor_ready'||r.predecessor.workingSets!==week.audit.workingSets)return null;
        if(r.predecessor.ledger.some(t=>week.audit.ledgers.some(a=>a.id===t.id&&a.actual!==t.actual)))return null;
        return {weekId:week.id??null,phase:week.phase,workingSets:r.predecessor.workingSets,
            minutes:Math.round(week.audit.days.reduce((n,d)=>n+d.seconds,0)/60*10)/10,
            dose:Object.fromEntries(r.predecessor.ledger.map(t=>[t.id,t.actual]))};
    };
    const baseline=measure(productive);
    const initial=measure(queue.preview.weeks[0]);
    if(!baseline||!initial)return unavailable('EXECUTABLE_SOURCE_OR_QUEUED_DOSE_AUDIT_REQUIRED');
    const compare=next=>({workingSetsDelta:next.workingSets-baseline.workingSets,
        minutesDelta:Math.round((next.minutes-baseline.minutes)*10)/10,
        doseLoss:ids.filter(id=>next.dose[id]<baseline.dose[id]).map(id=>({id,before:baseline.dose[id],after:next.dose[id],delta:next.dose[id]-baseline.dose[id]}))});
    const freshComparison=compare(initial);
    const input={...clone(queue.construction.input),catalog:historicalCatalog,predecessorWeek:productive,
        ...(productive.sessions.some(s=>s.executionGroups?.length)?{carryPairPredecessor:true}:{})};
    const topology=w=>JSON.stringify(w.sessions.map(s=>[s.dayId,s.intent??null]));
    const splitChanged=topology(productive)!==topology(queue.preview.weeks[0]),frequencyChanged=productive.sessions.length!==queue.preview.weeks[0].sessions.length;
    const topologyReview={splitChanged,frequencyChanged,
        explicitlyReviewed:(!splitChanged||userDirectedChanges.includes('split'))&&(!frequencyChanged||userDirectedChanges.includes('frequency')),
        mayApply:false};
    // Use the existing reviewed first-block split-transition option only
    // for the exact user-directed change. No later block gets permission
    // and no minimum dose, time, equipment or strength anchor is relaxed.
    if((splitChanged||frequencyChanged)&&topologyReview.explicitlyReviewed)
        input.phases[0].allowSplitChangeFromPrevious=true;
    const trial=planAutomaticCycle(input,{allowConstrainedReview:false});
    const sourceFingerprint=await fingerprint(productive);
    if(trial.status!=='cycle_constructed_for_review'){
        return {status:'queued_programming_continuity_review',sourceFingerprint,baseline,initial,freshComparison,topologyReview,
            predecessorAware:{status:'unresolved',reason:trial.reason??'CONSTRUCTION_UNRESOLVED',
                detail:trial.detail?.absoluteWeek??trial.detail?.reason??null},
            requiresSeparateDoseReview:true,mayApply:false};
    }
    // The new-round recipe is not authority to discard authored groups.
    // Check the executable predecessor-aware candidate, not just the
    // preliminary queue preview. Slot IDs can differ between rounds.
    const pairConflicts=[];
    for(const day of productive.sessions)for(const group of day.executionGroups??[]){
        const members=group.optionIds.map(id=>day.exercises.find(e=>e.slotId===id)?.exerciseId);
        for(const week of trial.proposal.weeks){
            const next=week.sessions.find(s=>s.dayId===day.dayId);
            const match=next?.executionGroups?.find(g=>g.kind===group.kind&&g.optionIds.length===2&&
                g.optionIds.every((id,i)=>next.exercises.find(e=>e.slotId===id)?.exerciseId===members[i]));
            if(!match||members.some(id=>!id)||group.kind==='ordered_sequence'&&match.schedule!=null||
                group.kind==='superset'&&match.schedule?.transitionSeconds!==group.schedule?.transitionSeconds)
                pairConflicts.push({week:week.absoluteWeek,dayId:day.dayId,groupId:group.id,kind:group.kind,exerciseIds:members});
        }
    }
    if(pairConflicts.length)return {status:'queued_programming_continuity_review',sourceFingerprint,baseline,initial,freshComparison,topologyReview,
        predecessorAware:{status:'unresolved',reason:'AUTHORED_PAIR_RENEWAL_REVIEW_REQUIRED',detail:pairConflicts},
        requiresSeparateDoseReview:true,mayApply:false};
    const revised=measure(trial.proposal.weeks[0]);
    if(!revised)return unavailable('CONTINUITY_TRIAL_DOSE_AUDIT_REQUIRED');
    const revisedComparison=compare(revised);
    // One detached, preference-only trial, not a revised athlete prescription.
    // Preserve every reference minimum and maximum; never make an infeasible
    // historical dose a hard floor. Compare actual executable results.
    let dosePreferenceTrial={status:'not_needed',mayApply:false};
    const targetIds=new Set(['direct.back','direct.lats','direct.upper_back','direct.rear_delts','direct.triceps',
        'fractional.back','fractional.rear_delts','fractional.triceps','region.lats','region.upper_back']);
    const deficits=revisedComparison.doseLoss.filter(d=>targetIds.has(d.id));
    if(!includeExecutableCandidate&&deficits.length&&topologyReview.explicitlyReviewed&&input.phases[0].phase==='hypertrophy_accumulation'&&
        !(input.athlete.reviewedDoseBounds??[]).length){
        const reference=referenceAthleteBounds(input.athlete,{builder:input.visitBalance==='session_budget_v1'});
        if(reference.status==='bounds_ready'){
            const proposed=reference.bounds.filter(b=>deficits.some(d=>d.id===b.id)).map(b=>({
                id:b.id,min:b.min,max:b.max,preferred:Math.min(b.max,Math.max(b.preferred,Math.ceil(baseline.dose[b.id]*1000/850)))
            })).filter(b=>b.preferred>reference.bounds.find(x=>x.id===b.id).preferred);
            if(proposed.length){
                const alternativeInput={...input,athlete:{...input.athlete,reviewedDoseBounds:proposed}};
                const alternative=planAutomaticCycle(alternativeInput,{allowConstrainedReview:false});
                if(alternative.status!=='cycle_constructed_for_review'){
                    dosePreferenceTrial={status:'unresolved',reason:alternative.reason??'CONSTRUCTION_UNRESOLVED',
                        proposedPreferences:proposed,mayApply:false};
                }else{
                    const actual=measure(alternative.proposal.weeks[0]);
                    if(!actual){
                        dosePreferenceTrial={status:'unresolved',reason:'EXECUTABLE_DOSE_AUDIT_REQUIRED',proposedPreferences:proposed,mayApply:false};
                    }else{
                        const comparison=compare(actual);
                        const deficit=week=>[...targetIds].reduce((sum,id)=>sum+Math.max(0,(baseline.dose[id]??0)-(week.dose[id]??0)),0);
                        const newLoss=ids.filter(id=>actual.dose[id]<Math.min(baseline.dose[id],revised.dose[id]));
                        const improves=deficit(actual)<deficit(revised)&&!newLoss.length&&actual.workingSets>=Math.min(baseline.workingSets,revised.workingSets);
                        dosePreferenceTrial={status:improves?'improved_for_separate_review':'no_nonregressive_improvement',
                            proposedPreferences:proposed,initial:actual,comparison,newLoss,
                            targetDeficitBefore:deficit(revised),targetDeficitAfter:deficit(actual),
                            fingerprint:await fingerprint(alternative.proposal),
                            workingSets:alternative.proposal.weeks.map(w=>w.audit.workingSets),mayApply:false};
                    }
                }
            }else dosePreferenceTrial={status:'reference_preference_ceiling',mayApply:false};
        }else dosePreferenceTrial={status:'unresolved',reason:reference.reason,mayApply:false};
    }
    return {status:'queued_programming_continuity_review',sourceFingerprint,baseline,initial,freshComparison,topologyReview,
        predecessorAware:{status:'audited',fingerprint:await fingerprint(trial.proposal),initial:revised,comparison:revisedComparison,
            workingSets:trial.proposal.weeks.map(w=>w.audit.workingSets),dosePreferenceTrial},
        ...(includeExecutableCandidate?{executableCandidate:clone(trial.proposal)}:{}),
        requiresSeparateDoseReview:freshComparison.doseLoss.length>0||freshComparison.workingSetsDelta<0||
            revisedComparison.doseLoss.length>0||revisedComparison.workingSetsDelta<0,
        mayApply:false};
}
