import {planWeekHistory} from './continuous-history.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {exerciseFeedbackIndex,summarizeExerciseFeedback} from './exercise-feedback.mjs';
import {reviewPerformanceReceipts,performanceComparisonContext} from './performance-records.mjs';

const fail=reason=>({status:'effectiveness_unresolved',reason,mayAutoApply:false});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const identity=r=>JSON.stringify([r.dayId,r.identity.slotId,r.identity.exerciseId,
    r.identity.gymId,r.identity.equipmentInstanceId,r.identity.attachmentId,r.unit]);
const adverse=r=>r.sets.some(s=>s.pain===true);
// Extract from the replayed runtime, not an athlete-entered amplifier
// count. A prescribed but unexecuted protocol is not a full exposure.
export function amplifierExposure(state,receipt){
    const slot=receipt.identity.slotId;
    const issued=state.issuance.exercises.find(e=>e.identity.slotId===slot);
    const protocol=issued?.technique?.protocol??state.events.find(e=>e.type==='start_manual_amplifier'&&e.review?.slotId===slot)?.review.protocol;
    const work=state.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slot);
    const extensions=state.rows.filter(r=>r.kind==='extension'&&r.identity.slotId===slot);
    const performed=extensions.filter(r=>r.status==='performed');
    const pain=performed.some(r=>r.actual?.pain===true);
    const adverse=performed.some(r=>r.actual?.pain||r.actual?.techniqueBreakdown||
        r.actual?.interrupted||r.actual?.nonComparable||r.actual?.reps<r.issuedTarget.repRange[0]);
    const status=!protocol?'straight_only':adverse?'adverse':performed.length===protocol.stages.length?
        'completed':performed.length?'partial':'not_performed';
    return {type:protocol?.type??null,status,performedStages:performed.length,
        plannedStages:protocol?.stages.length??0,pain,adverse,
        resolution:work.at(-1)?.extensionResolution??null,
        ...(issued?.amplifierHold?{hold:structuredClone(issued.amplifierHold)}:{})};
}
export function reviewAmplifierEffectiveness(exposures,flag,performance,feedback,{scheduled=false}={}){
    const latest=exposures.at(-1);
    if(!latest)return {status:'insufficient_evidence',mayAutoApply:false};
    const adverse=exposures.some(e=>e.adverse);
    // A Builder amplifier starts partway through its block by plan (Haiden's
    // Dec 29 pick), so the straight weeks before its first issue are not a
    // change of protocol. Any other change still holds for comparable evidence.
    let from=0;
    if(scheduled&&latest.type)while(from<exposures.length-1&&exposures[from].status==='straight_only'&&!exposures[from].adverse)from++;
    const changed=exposures.slice(from).some(e=>e.type!==latest.type||e.status!==latest.status);
    const recommendation=adverse||flag==='review_discomfort'?'review_suspend_extension':
        ['review_stalled_high_fatigue','review_reported_fatigue','review_preference'].includes(flag)?
            'review_recovery_before_extension':
        changed?'hold_extension_changes_until_comparable':
        latest.type&&latest.status!=='completed'?'review_incomplete_extension':
        performance?.status==='plateau_candidate'?'review_plateau_before_extension':
        latest.type?'maintain_reviewed_protocol':'no_extension_indicated';
    return {status:'amplifier_review',recommendation,exposures:structuredClone(exposures),
        adverse,changed,reportedFatigue:feedback.fatigue,mayAutoApply:false,measuredHypertrophy:false};
}
// Local advisory evidence only. Never infer measured growth or alter a
// program from subjective reports. Keep machine, attachment, day and slot
// identities separate; do not combine across phases or interrupted weeks.
export function reviewExercisePerformanceAdvice(performance,flag){
    const trend=performance?.trend??null;
    const recommendation=flag==='review_discomfort'?'REVIEW_DISCOMFORT_BEFORE_PROGRESSING':
        ['review_stalled_high_fatigue','review_reported_fatigue'].includes(flag)?'REVIEW_LOCAL_RECOVERY_AND_DOSE':
        flag==='review_preference'?'REVIEW_EXERCISE_ALTERNATIVES':
        trend==='repeated_regression'?'REVIEW_LOCAL_REGRESSION_AND_RECOVERY':
        trend==='mixed_performance'?'REVIEW_TRADEOFFS_KEEP_CURRENT_DOSE':
        trend==='single_regression'?'COLLECT_ANOTHER_COMPARABLE_EXPOSURE':
        performance?.status==='plateau_candidate'?'REVIEW_PLATEAU_CAUSES_BEFORE_DOSE_CHANGE':
        ['progressing','recent_progress'].includes(performance?.status)?'MAINTAIN_PRODUCTIVE_PRESCRIPTION':
        'COLLECT_COMPARABLE_EVIDENCE';
    return {policyVersion:'exercise-performance-advice-v1',recommendation,trend,
        receiptId:performance?.receiptId??null,mayAutoApply:false};
}
export function reviewExerciseEffectiveness({workspace,planId,asOf,productiveBeforeRecovery=false}={}){
    const plan=workspace?.plans?.find(p=>p.id===planId);
    if(!plan||!Number.isSafeInteger(asOf)||asOf<1)return fail('INVALID_EFFECTIVENESS_REQUEST');
    const history=planWeekHistory(plan),boundary=history.findLast(w=>w.status==='completed');
    // A recovery week is not evidence that an adverse amplifier response
    // has resolved. Review the preceding productive block on restoration.
    const exit=productiveBeforeRecovery&&boundary?.phase==='recovery'?
        history.slice(0,history.indexOf(boundary)).findLast(w=>w.status==='completed'&&w.phase!=='recovery'):boundary;
    if(!exit||['recovery','peak'].includes(exit.phase))return fail('PRODUCTIVE_EVIDENCE_REQUIRED');
    const weeks=[];
    for(let i=history.indexOf(exit);i>=0&&weeks.length<4;i--){
        const w=history[i];
        if(w.status!=='completed'||w.phase!==exit.phase)break;
        weeks.unshift(w);
    }
    const snapshots=workspace.finishedWorkouts??[],stored=workspace.coachingReceipts??[],
        events=workspace.exerciseFeedbackEvents??[];
    if(!Array.isArray(snapshots)||snapshots.length>20000||!Array.isArray(stored)||stored.length>20000||
        new Set(snapshots.map(s=>s.workoutId)).size!==snapshots.length||
        new Set(stored.map(r=>r.receiptId)).size!==stored.length||
        exerciseFeedbackIndex(events).status!=='feedback_index_ready')return fail('INVALID_LOCAL_EVIDENCE');
    const feedback=exerciseFeedbackIndex(events.filter(e=>e.at<=asOf));
    // Discomfort looks across the whole run of this phase, skipped weeks included: the
    // comparison window above stops at a skipped week, and a skipped week must not clear
    // pain faster than training cleanly (Haiden's engine audit, Dec 29). Review only.
    const phaseWeeks=new Set();
    for(let i=history.indexOf(exit);i>=0&&phaseWeeks.size<8&&history[i].phase===exit.phase;i--)phaseWeeks.add(history[i].id);
    const earlier=stored.filter(r=>r.planId===plan.id&&phaseWeeks.has(r.weekId)&&r.completedAt<=asOf&&asOf-r.completedAt<=42*86400000);
    const byId=new Map(snapshots.map(s=>[s.workoutId,s])),receiptMap=new Map(stored.map(r=>[r.receiptId,r]));
    const streams=new Map(),amplifiers=new Map(),comparisonContexts=new Map(),weekOrder=new Map(weeks.map((w,i)=>[w.id,i]));
    for(const week of weeks){
        for(const session of week.sessions){
            const entry=plan.calendar?.entries?.find(e=>e.weekId===week.id&&e.dayId===session.dayId);
            const snapshot=byId.get(entry?.workoutId);
            if(entry?.status!=='completed'||!snapshot)return fail('EXACT_COMPLETED_WORKOUT_REQUIRED');
            const replay=restoreWorkout(snapshot);
            if(replay.status!=='session_ready'||replay.state.status!=='finished'||
                replay.state.issuance.planId!==plan.id||replay.state.issuance.weekId!==week.id||
                replay.state.issuance.dayId!==session.dayId||replay.state.finishedAt>asOf||
                asOf-replay.state.finishedAt>42*86400000)return fail('FRESH_WORKOUT_REPLAY_REQUIRED');
            const result=workoutReceipts(replay.state);
            if(result.status!=='receipts_ready'||result.receipts.length!==session.exercises.length||
                result.receipts.some(r=>!same(r,receiptMap.get(r.receiptId))||
                    !session.exercises.some(e=>e.slotId===r.identity.slotId&&e.exerciseId===r.identity.exerciseId&&e.sets===r.plannedWorkingSets)))
                return fail('EXACT_RECEIPT_REPLAY_REQUIRED');
            for(const r of result.receipts){
                amplifiers.set(r.receiptId,amplifierExposure(replay.state,r));
                comparisonContexts.set(r.receiptId,performanceComparisonContext(replay.state,r));
                const k=identity(r),series=streams.get(k)??[];
                const previous=series.at(-1);
                if(previous&&previous.completedAt>=r.completedAt)return fail('AMBIGUOUS_EXPOSURE_CHRONOLOGY');
                // Never bridge a missed exposure or equipment change.
                if(previous&&weekOrder.get(r.weekId)!==weekOrder.get(previous.weekId)+1)
                    streams.set(k,[r]);
                else{series.push(r);streams.set(k,series);}
            }
        }
    }
    const exercises=[];
    for(const series of streams.values()){
        const latest=series.at(-1);
        if(latest.weekId!==exit.id)continue;
        const summary=summarizeExerciseFeedback(feedback,series,asOf);
        const exposures=series.map(r=>amplifiers.get(r.receiptId));
        // Objective straight-set comparisons must not span changed or
        // adverse extension exposure. Start a fresh comparable window.
        let first=exposures.length-1;
        const last=exposures.at(-1);
        while(first>0&&!last.adverse&&!exposures[first-1].adverse&&
            exposures[first-1].type===last.type&&exposures[first-1].status===last.status)first--;
        const comparable=last.adverse||['partial','not_performed'].includes(last.status)?[]:series.slice(first);
        const performance=reviewPerformanceReceipts(comparable.map(r=>({...r,...comparisonContexts.get(r.receiptId)})));
        if(performance.status!=='performance_review')return fail('PERFORMANCE_EVIDENCE_UNRESOLVED');
        const plateau=Object.values(performance.plateaus).find(p=>p.receiptId===latest.receiptId);
        const lastTwo=series.slice(-2);
        const repeated=lastTwo.length===2&&lastTwo.every(r=>{
            const report=summarizeExerciseFeedback(feedback,[r],asOf);
            return report.stimulus.low===1&&report.fatigue.high===1;
        });
        const before=earlier.filter(r=>identity(r)===identity(latest)&&!series.some(x=>x.receiptId===r.receiptId));
        const hurt=series.some(adverse)||exposures.some(e=>e.pain)||summary.discomfort.limiting>0||
            before.some(adverse)||summarizeExerciseFeedback(feedback,before,asOf).discomfort.limiting>0;
        const flag=hurt?'review_discomfort':
            summary.preference.avoid>=2?'review_preference':
            repeated&&plateau?.status==='plateau_candidate'?'review_stalled_high_fatigue':
            repeated?'review_reported_fatigue':
            plateau?.trend==='repeated_regression'?'review_repeated_regression':
            plateau?.status==='plateau_candidate'?'review_plateau':'no_specific_review_signal';
        exercises.push({identity:structuredClone(latest.identity),dayId:latest.dayId,unit:latest.unit,
            exposures:series.length,receiptIds:series.map(r=>r.receiptId),feedback:summary,
            performance:plateau??{status:'insufficient_comparable_history'},flag,
            performanceAdvice:reviewExercisePerformanceAdvice(plateau,flag),
            amplifier:reviewAmplifierEffectiveness(exposures,flag,plateau,summary,{scheduled:exit.sessions
                .find(d=>d.dayId===latest.dayId)?.exercises.find(e=>e.slotId===latest.identity.slotId)
                ?.prescription?.techniqueContext?.source==='automatic'}),mayAutoApply:false});
    }
    return {status:'effectiveness_review',policyVersion:'exercise-effectiveness-v1',planId,phase:exit.phase,
        weekIds:weeks.map(w=>w.id),exercises,measuredMuscleGrowth:false,mayAutoApply:false};
}

// Gate proposed intensity only; straight-set training is not blocked.
// Match exact day and movement even if a new phase assigns a new slot ID.
// History remains advisory and never authorizes unreviewed removal of
// athlete-owned protocols. A blocked proposal needs a separate review.
export function auditAmplifierCarryover(weeks,review){
    if(review?.status!=='effectiveness_review')return {status:'amplifier_carryover_unavailable',
        reason:review?.reason??'EXACT_EFFECTIVENESS_EVIDENCE_REQUIRED',mayAutoApply:false};
    const blocked=review.exercises.filter(e=>['review_suspend_extension','review_recovery_before_extension',
        'hold_extension_changes_until_comparable','review_incomplete_extension','review_plateau_before_extension']
        .includes(e.amplifier?.recommendation));
    const conflicts=[];
    for(const week of weeks)for(const day of week.sessions)for(const e of day.exercises){
        if(!e.prescription?.advancedTechnique)continue;
        const prior=blocked.find(x=>x.dayId===day.dayId&&x.identity.exerciseId===e.exerciseId);
        if(prior)conflicts.push({weekId:week.id,dayId:day.dayId,slotId:e.slotId,exerciseId:e.exerciseId,
            type:e.prescription.advancedTechnique.type,source:e.prescription.techniqueContext?.source??'unclassified',
            recommendation:prior.amplifier.recommendation,receiptIds:[...prior.receiptIds]});
    }
    return conflicts.length?{status:'amplifier_carryover_review_required',conflicts,mayAutoApply:false}:
        {status:'amplifier_carryover_pass',conflicts:[],mayAutoApply:false};
}

// A single, explicit choice to suspend an automatic extension at a
// completed productive boundary. Exact receipts bind the decision to
// current evidence; authored/locked prescriptions need a different path.
export function reviewAmplifierSuspension({workspace,planId,asOf,selection}={}){
    const plan=workspace?.plans?.find(p=>p.id===planId),week=plan?.weeks?.at(-1);
    if(!week||plan.weeks.some(w=>w.status!=='completed')||selection?.weekId!==week.id||
        selection?.approved!==true||!Array.isArray(selection.receiptIds)||
        plan.continuous?.permissions?.exercises!==true)
        return fail('EXPLICIT_AMPLIFIER_SUSPENSION_REVIEW_REQUIRED');
    const review=reviewExerciseEffectiveness({workspace,planId,asOf});
    if(review.status!=='effectiveness_review')return review;
    const day=week.sessions.find(d=>d.dayId===selection.dayId),row=day?.exercises.find(e=>e.slotId===selection.slotId);
    const p=row?.prescription;
    const evidence=review.exercises.find(e=>e.dayId===selection.dayId&&e.identity.slotId===selection.slotId&&
        e.identity.exerciseId===row?.exerciseId);
    if(!row||!p?.advancedTechnique||p.techniqueContext?.source!=='automatic'||
        week.protectedSlotIds?.includes(row.slotId)||row.userOwned||row.protected||p.owner==='manual'||
        p.progressionSelection?.source==='manual'||Object.values(p.ownership??{}).includes('user')||
        day.executionGroups?.some(g=>g.optionIds.includes(row.slotId))||
        selection.type!==p.advancedTechnique.type||!evidence||
        !same(selection.receiptIds,evidence.receiptIds)||
        !['review_suspend_extension','review_recovery_before_extension','review_incomplete_extension']
            .includes(evidence.amplifier?.recommendation))
        return fail('ELIGIBLE_AUTOMATIC_AMPLIFIER_SUSPENSION_REQUIRED');
    return {status:'amplifier_suspension_review',policyVersion:'amplifier-suspension-v1',
        planId,planRevision:plan.revision,weekId:week.id,dayId:day.dayId,slotId:row.slotId,
        exerciseId:row.exerciseId,type:p.advancedTechnique.type,receiptIds:[...evidence.receiptIds],
        reason:evidence.amplifier.recommendation,protocol:structuredClone(p.advancedTechnique),
        context:structuredClone(p.techniqueContext),mayAutoApply:false};
}

// Suspension stays open until an exact reviewed resolution, including
// across rolling history. Later automatic generation cannot forget it.
export function openAmplifierSuspensions(plan){
    const active=new Map(),history=planWeekHistory(plan);
    for(const seed of plan.amplifierSuspensionSeeds??[]){
        if(seed.policyVersion==='amplifier-suspension-v1'&&seed.copyOrigin&&
            seed.suspensionWeekId===history[0]?.id)
            active.set(JSON.stringify([seed.dayId,seed.exerciseId]),structuredClone(seed));
    }
    for(const week of history){
        const b=week.amplifierRestoration;
        for(const a of [week.amplifierSuspension,...(week.recoveryAmplifierSuspensions??[])])if(a?.policyVersion==='amplifier-suspension-v1'){
            const key=JSON.stringify([a.dayId,a.exerciseId]),prior=active.get(key);
            // A multi-week suspension is one decision, not a new decision
            // every week. Preserve the first suspended week's identity.
            if(!prior||prior.sourceWeekId!==a.sourceWeekId)
                active.set(key,{...a,suspensionWeekId:week.id});
        }
        if(b?.policyVersion==='amplifier-restoration-v1'){
            const key=JSON.stringify([b.dayId,b.exerciseId]),prior=active.get(key);
            if(prior?.suspensionWeekId===b.suspensionWeekId)active.delete(key);
        }
    }
    return [...active.values()];
}
export function reviewAmplifierRestoration({workspace,planId,asOf,selection}={}){
    const plan=workspace?.plans?.find(p=>p.id===planId),week=plan?.weeks?.at(-1);
    if(!week||plan.weeks.some(w=>w.status!=='completed')||selection?.approved!==true||
        selection.weekId!==week.id||plan.continuous?.permissions?.exercises!==true)
        return fail('EXPLICIT_AMPLIFIER_RESTORATION_REVIEW_REQUIRED');
    const day=week.sessions.find(d=>d.dayId===selection.dayId),row=day?.exercises.find(e=>e.slotId===selection.slotId);
    // A phase transition can assign a new slot ID to the same day and
    // movement. Match the exact open decision and current executable row;
    // fresh evidence still belongs exclusively to the current slot.
    const prior=openAmplifierSuspensions(plan).find(a=>a.suspensionWeekId===selection.suspensionWeekId&&
        a.dayId===selection.dayId&&a.exerciseId===row?.exerciseId&&a.type===selection.type);
    const p=row?.prescription;
    if(!prior||!row||row.exerciseId!==prior.exerciseId||p?.advancedTechnique||p?.restAdjustment||
        prior.context?.source!=='automatic'||prior.context.phase!==week.phase||
        week.protectedSlotIds?.includes(row.slotId)||row.userOwned||row.protected||p.owner==='manual'||
        p.progressionSelection?.source==='manual'||Object.values(p.ownership??{}).includes('user')||
        day.executionGroups?.some(g=>g.optionIds.includes(row.slotId)))
        return fail('ELIGIBLE_SUSPENDED_AMPLIFIER_REQUIRED');
    const review=reviewExerciseEffectiveness({workspace,planId,asOf});
    if(review.status!=='effectiveness_review')return review;
    const evidence=review.exercises.find(e=>e.dayId===prior.dayId&&e.identity.slotId===row.slotId&&
        e.identity.exerciseId===prior.exerciseId);
    const history=planWeekHistory(plan),start=history.findIndex(w=>w.id===prior.suspensionWeekId);
    const receipts=(workspace.coachingReceipts??[]).filter(r=>evidence?.receiptIds.includes(r.receiptId));
    const recent=evidence?.receiptIds.slice(-2)??[];
    const matched=recent.map(id=>receipts.find(r=>r.receiptId===id));
    if(start<0||recent.length!==2||!same(selection.receiptIds,recent)||
        matched.some(r=>!r||history.findIndex(w=>w.id===r.weekId)<start||
            r.sets.some(s=>s.status!=='performed'||s.pain||s.interrupted||s.nonComparable||
                s.techniqueBreakdown||s.recordIneligible||s.rir===null))||
        evidence.amplifier.exposures.slice(-2).some(e=>e.status!=='straight_only')||
        !['progressing','recent_progress'].includes(evidence.performance.status))
        return fail('FRESH_COMPARABLE_STRAIGHT_SET_PROGRESS_REQUIRED');
    const index=exerciseFeedbackIndex((workspace.exerciseFeedbackEvents??[]).filter(e=>e.at<=asOf));
    if(index.status!=='feedback_index_ready'||matched.some(r=>{
        const f=summarizeExerciseFeedback(index,[r],asOf);
        return f.discomfort.none!==1||f.fatigue.low+f.fatigue.moderate!==1||f.stimulus.low>0||f.preference.avoid>0;
    }))return fail('FRESH_TOLERATED_EXERCISE_FEEDBACK_REQUIRED');
    return {status:'amplifier_restoration_review',policyVersion:'amplifier-restoration-v1',
        planId,planRevision:plan.revision,weekId:week.id,suspensionWeekId:prior.suspensionWeekId,
        dayId:prior.dayId,slotId:row.slotId,originalSlotId:prior.slotId,exerciseId:prior.exerciseId,type:prior.type,
        protocol:structuredClone(prior.protocol),context:structuredClone(prior.context),receiptIds:recent,mayAutoApply:false};
}

// A recovery boundary may restore productive straight work while keeping
// adverse automatic extensions suspended. Derive decisions from the
// completed productive evidence and exact baseline, never from a template.
export function reviewRecoveryAmplifierSuspensions({workspace,plan,asOf}={}){
    const history=planWeekHistory(plan),boundary=history.at(-1),baseline=history.at(-2);
    if(boundary?.phase!=='recovery'||boundary.status!=='completed'||!baseline||baseline.status!=='completed')
        return fail('COMPLETED_RECOVERY_BOUNDARY_REQUIRED');
    const candidates=baseline.sessions.flatMap(d=>d.exercises.filter(e=>
        e.prescription?.advancedTechnique&&e.prescription.techniqueContext?.source==='automatic'&&
        !baseline.protectedSlotIds?.includes(e.slotId)&&!e.userOwned&&!e.protected&&
        e.prescription.owner!=='manual'&&e.prescription.progressionSelection?.source!=='manual'&&
        !Object.values(e.prescription.ownership??{}).includes('user')&&
        !d.executionGroups?.some(g=>g.optionIds.includes(e.slotId))).map(e=>({d,e})));
    if(!candidates.length)return {status:'recovery_amplifier_review',suspensions:[]};
    const evidence=reviewExerciseEffectiveness({workspace,planId:plan.id,asOf,productiveBeforeRecovery:true});
    if(evidence.status!=='effectiveness_review'){
        // A calendar-backed completed history claims exact workout
        // provenance. Missing or damaged replay cannot authorize renewed
        // automatic intensity. Legacy receipt-only imports remain separate.
        if(plan.calendar)return fail('RECOVERY_AMPLIFIER_REPLAY_REQUIRED');
        return {status:'recovery_amplifier_review',suspensions:[],evidenceUnavailable:evidence.reason};
    }
    const suspensions=[];
    for(const {d,e} of candidates){
        const observed=evidence.exercises.find(x=>x.dayId===d.dayId&&x.identity.slotId===e.slotId&&x.identity.exerciseId===e.exerciseId);
        const reason=observed?.amplifier?.recommendation;
        if(!['review_suspend_extension','review_recovery_before_extension','hold_extension_changes_until_comparable',
            'review_incomplete_extension','review_plateau_before_extension'].includes(reason))continue;
        suspensions.push({policyVersion:'amplifier-suspension-v1',sourceWeekId:baseline.id,dayId:d.dayId,
            slotId:e.slotId,exerciseId:e.exerciseId,type:e.prescription.advancedTechnique.type,
            receiptIds:[...observed.receiptIds],reason,protocol:structuredClone(e.prescription.advancedTechnique),
            context:structuredClone(e.prescription.techniqueContext)});
    }
    return {status:'recovery_amplifier_review',suspensions,mayAutoApply:false};
}
