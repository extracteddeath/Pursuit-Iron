import {independentMaintenanceScope,independentAuthoredRotationHistory} from './custom-exercise-catalog.mjs';
import {openAmplifierSuspensions} from './exercise-effectiveness.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {assessContinuousCoaching} from './coach-assessment.mjs';
import {validReviewedRest} from './prescription-policy.mjs';
import {validFutureExerciseIntents} from './future-exercise-intent.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const refuse=(reason,detail=null)=>({status:'phase_selection_unresolved',reason,detail});
const cycles={
    hypertrophy:['hypertrophy_accumulation'],
    strength:['strength_accumulation','intensification','peak'],
    powerbuilding:['hypertrophy_accumulation','strength_accumulation','peak']
};
const durations={
    hypertrophy_accumulation:[4,12],strength_accumulation:[3,8],
    intensification:[3,6],peak:[1,3]
};
// Shared reviewed strategy contract for the builder and renewal selector.
// UI may offer these choices, but never choose a phase on behalf of the athlete.
export function coachPhaseOptions(){
    return Object.entries(cycles).map(([goal,sequence])=>({goal,phases:sequence.map(phase=>({
        phase,minWeeks:durations[phase][0],maxWeeks:durations[phase][1]
    }))}));
}
export function reviewCoachPhaseStrategy(goal,phases){
    const sequence=cycles[goal];
    if(!sequence||!Array.isArray(phases)||phases.length!==sequence.length||
        phases.some((p,i)=>p?.phase!==sequence[i]||!int(p.weeks,...durations[p.phase])))
        return refuse('REVIEWED_PHASE_STRATEGY_REQUIRED');
    return {status:'phase_strategy_ready',goal,phaseStrategy:{schemaVersion:1,
        weeksByPhase:Object.fromEntries(phases.map(p=>[p.phase,p.weeks]))}};
}
const anchors=w=>w.sessions.flatMap(s=>s.exercises.filter(e=>
    ['primary_strength','secondary_strength'].includes(e.prescription?.role))
    .map(e=>({dayId:s.dayId,exerciseId:e.exerciseId,slotId:e.slotId,role:e.prescription.role,sets:e.sets})));
const roster=w=>new Set(w.sessions.flatMap(s=>s.exercises.map(e=>JSON.stringify([s.dayId,e.slotId,e.exerciseId]))));
const schedule=w=>w.sessions.map(s=>[s.dayId,s.intent??null]);
// A builder's last primer week has only the primary lifts. Identify it
// from the recorded program and executed weeks, never from an arbitrary
// shortened roster. Receipt and saved recipe replay still gate approval.
export function terminalPrimerBaseline(plan,assessment){
    const history=planWeekHistory(plan),[base,prep,exit]=history.slice(-3);
    const recipe=plan.constructionRecipe,peak=recipe?.input?.phases?.at(-1);
    if(!exit||!plan.calendar?.entries||recipe?.kind!=='automatic'||!plan.preferences?.phaseStrategy||
        peak?.phase!=='peak'||peak.weeks!==2||peak.id!==exit.blockId||!Array.isArray(peak.anchors)||!peak.anchors.length||
        !Array.isArray(recipe.input.days)||!same(schedule(base),recipe.input.days.map(d=>[d.id,d.intent??null]))||
        !['strength_accumulation','intensification'].includes(base.phase)||
        prep.phase!=='peak'||exit.phase!=='peak'||prep.blockId!==exit.blockId||
        prep.weekInBlock!==1||exit.weekInBlock!==2||exit.absoluteWeek!==prep.absoluteWeek+1||
        prep.absoluteWeek!==base.absoluteWeek+1||!same(schedule(base).map(([id])=>[id,'full']),schedule(prep))||
        assessment.state!=='maintain'||assessment.evidence.length<2||
        !same(assessment.evidence.slice(-2).map(e=>e.weekId),[prep.id,exit.id])||
        assessment.evidence.some(e=>e.performed!==e.planned||e.comparable!==e.performed||e.hardMisses!==0))return null;
    for(const w of [base,prep,exit]){
        const rows=w.sessions.flatMap(d=>d.exercises);
        if(w.status!=='completed'||w.audit?.status!=='pass'||w.protectedSlotIds?.length||
            rows.some(e=>e.prescription?.percentageProtocol||e.reviewedPrescription||e.prescription?.progressionSelection?.source==='manual')||
            w.audit.workingSets!==rows.reduce((n,e)=>n+e.sets,0)||rows.some(e=>e.userOwned||e.protected)||
            w.sessions.some(s=>s.executionGroups?.length))return null;
    }
    const required=anchors(base),primary=required.filter(a=>a.role==='primary_strength');
    const matches=(a,b)=>a.dayId===b.dayId&&a.exerciseId===b.exerciseId&&a.role===b.role;
    if(!primary.length||required.length!==peak.anchors.length||!required.every(a=>peak.anchors.some(b=>matches(a,b)))||
        !same(schedule(exit),schedule(prep).filter(([id])=>primary.some(a=>a.dayId===id)))||
        exit.sessions.flatMap(d=>d.exercises).length!==primary.length||anchors(exit).length!==primary.length||
        exit.audit.workingSets>=prep.audit.workingSets||prep.audit.workingSets>=base.audit.workingSets||
        !primary.every(a=>[prep,exit].every(w=>anchors(w).some(b=>matches(a,b)&&a.slotId===b.slotId&&int(b.sets,1,a.sets)))))return null;
    return base;
}
function comparableRoster(a,b){
    const x=roster(a),y=roster(b),shared=[...x].filter(id=>y.has(id)).length;
    const anchorIdentity=w=>anchors(w).map(({dayId,exerciseId,slotId,role})=>[dayId,exerciseId,slotId,role]);
    if(!same(schedule(a),schedule(b))||!same(anchorIdentity(a),anchorIdentity(b)))return null;
    const ordinary=shared*100>=Math.max(x.size,y.size)*80?
        {kind:'ordinary',previousSlots:x.size,currentSlots:y.size,shared}:null;
    // A planned peak taper can remove accessory visits while keeping the
    // remaining work highly familiar. Do not apply this exception to
    // productive blocks, changed anchors, nonadjacent weeks or unaudited
    // forecasts. Require both slot and actual working-set coverage.
    const rows=w=>w.sessions.flatMap(s=>s.exercises.map(e=>({
        id:JSON.stringify([s.dayId,e.slotId,e.exerciseId]),sets:e.sets})));
    const before=rows(a),after=rows(b),total=rs=>rs.reduce((n,r)=>n+r.sets,0);
    const priorSets=total(before),currentSets=total(after),
        familiarSets=total(after.filter(r=>x.has(r.id)));
    if(a.phase!=='peak'||b.phase!=='peak'||a.blockId!==b.blockId||
        b.weekInBlock!==a.weekInBlock+1||b.absoluteWeek!==a.absoluteWeek+1)return ordinary;
    // A flat, identical roster remains ordinary comparability, not a
    // claimed taper exception (including historical unaudited plans).
    if(shared===x.size&&shared===y.size&&currentSets===priorSets)return ordinary;
    // A genuine taper is classified by its actual dose reduction even when
    // the roster also meets the ordinary overlap threshold.
    if(
        a.audit?.status!=='pass'||b.audit?.status!=='pass'||
        a.audit.workingSets!==priorSets||b.audit.workingSets!==currentSets||
        before.length!==x.size||after.length!==y.size||!priorSets||!currentSets||
        currentSets>=priorSets||y.size>x.size||
        shared*100<x.size*60||shared*100<y.size*90||familiarSets*100<currentSets*90)
        return null;
    return {kind:'planned_peak_taper',previousSlots:x.size,currentSlots:y.size,shared,
        previousSets:priorSets,currentSets,familiarSets};
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// The athlete chooses the goal and reviewed block lengths. Coach chooses
// the next eligible phase at a real completed boundary, never merely by date.
// Initial rotation is explicit and bounded; event-specific taper selection
// and individualized phase durations are later policies.
export function selectCoachPhase({plan,receipts,asOf,finishedWorkouts}={}){
    if(plan?.continuous?.permissions?.phase!==true)return refuse('COACH_PHASE_PERMISSION_REQUIRED');
    // A completed, reviewed explicit H/S/P cycle can return to its
    // original productive H block; a generic phase preference is not
    // authority to synthesize a new independent exercise prescription.
    const rotation=independentAuthoredRotationHistory(plan);
    if(rotation?.atBoundary&&plan.constructionRecipe?.kind==='explicit'){
        const history=planWeekHistory(plan),exit=history.at(-1),destination=rotation.original[rotation.nextIndex];
        if(!independentMaintenanceScope(plan)||history.some(w=>w.status!=='completed')||rotation.rounds.length>=8)
            return refuse('EXACT_INDEPENDENT_PHASE_BOUNDARY_REQUIRED');
        const assessment=assessContinuousCoaching({plan,receipts,asOf,finishedWorkouts});
        const recent=history.slice(-2),baseline=exit.phase==='peak'?history.findLast(w=>w.phase==='strength_accumulation'):exit;
        if(!baseline||assessment.status!=='coach_assessment_ready'||assessment.state!=='maintain'||
            assessment.evidence.length!==2||assessment.evidence.some((e,i)=>e.weekId!==recent[i].id||
                e.performed!==e.planned||e.comparable!==e.performed||e.hardMisses!==0)||
            !comparableRoster(recent[0],recent[1]))return refuse('PHASE_TRANSITION_EVIDENCE_REQUIRED',assessment);
        return {status:'phase_selection_ready',policyVersion:exit.phase==='peak'?'independent-authored-peak-exit-v1':'independent-authored-phase-rotation-v1',
            fromPhase:exit.phase,nextPhase:destination[0].phase,weeks:destination.length,sourceWeekId:exit.id,
            productiveAnchorWeekId:baseline.id,assessment,mayAutoApply:false};
    }
    if(plan.customCatalogSnapshots?.some(s=>s.schemaVersion===3)&&plan.weeks?.at(-1)?.phase==='peak')
        return refuse('EXACT_INDEPENDENT_PEAK_BOUNDARY_REQUIRED');
    const strategy=plan.preferences?.phaseStrategy,sequence=cycles[plan.preferences?.goal];
    if(!sequence||strategy?.schemaVersion!==1||!strategy.weeksByPhase||
        Object.keys(strategy.weeksByPhase).length!==sequence.length||
        sequence.some(p=>!int(strategy.weeksByPhase[p],...durations[p])))
        return refuse('REVIEWED_PHASE_STRATEGY_REQUIRED');
    const history=plan.weeks?planWeekHistory(plan):[],exit=history.at(-1);
    if(!exit||history.some(w=>w.status!=='completed')||!sequence.includes(exit.phase))
        return refuse('COMPLETED_PRODUCTIVE_BOUNDARY_REQUIRED');
    let productiveWeeks=0;
    for(let i=history.length-1;i>=0;i--){
        const w=history[i];if(w.phase==='recovery')continue;
        if(w.phase!==exit.phase)break;
        productiveWeeks++;
    }
    const requiredWeeks=strategy.weeksByPhase[exit.phase];
    if(productiveWeeks<requiredWeeks)
        return refuse('MINIMUM_PHASE_DURATION_NOT_MET',{phase:exit.phase,productiveWeeks,requiredWeeks,remainingWeeks:requiredWeeks-productiveWeeks});
    const assessment=assessContinuousCoaching({plan,receipts,asOf,finishedWorkouts});
    // Chronology belongs to the shared assessment. Retain the public
    // phase-specific refusal code while exposing the common evidence cause.
    if(assessment.reason==='PRODUCTIVE_RECEIPT_CHRONOLOGY_CONFLICT')
        return refuse('PHASE_RECEIPT_CHRONOLOGY_CONFLICT',assessment);
    // A one-week peak must not borrow its preceding strength block's
    // observations as same-phase readiness. Explicit athlete review is
    // required until a dedicated peak-exit performance policy exists.
    if(assessment.status!=='coach_assessment_ready'||assessment.state!=='maintain'||
        assessment.evidence.at(-1)?.weekId!==exit.id||
        assessment.evidence.some(e=>e.performed!==e.planned||e.comparable!==e.performed||
            e.hardMisses!==0))return refuse('PHASE_TRANSITION_EVIDENCE_REQUIRED',assessment);
    const lastTwo=history.slice(-2);
    const primer=terminalPrimerBaseline(plan,assessment);
    const rosterEvidence=primer?{kind:'terminal_primer',productiveWeekId:primer.id}:comparableRoster(lastTwo[0],lastTwo[1]);
    if(!rosterEvidence)return refuse('PHASE_TRANSITION_ROSTER_NOT_COMPARABLE');
    const nextPhase=sequence[(sequence.indexOf(exit.phase)+1)%sequence.length];
    const exitAnchors=anchors(exit);
    let requiredAnchors=exitAnchors,productiveAnchorWeekId=exit.id;
    // Peak temporarily reduces the dose of strength exposures. Renewals
    // must not carry that reduced set budget into the next cycle, where
    // another peak would compound the reduction. Only a matching prior
    // productive roster is a valid restoration source.
    if(primer){requiredAnchors=anchors(primer);productiveAnchorWeekId=primer.id;}else if(exit.phase==='peak'&&nextPhase!=='peak'){
        const priorPhase=sequence[(sequence.indexOf('peak')+sequence.length-1)%sequence.length];
        const firstPeak=history.findIndex(w=>w.blockId===exit.blockId);
        const baseline=history.slice(0,firstPeak).findLast(w=>w.phase!=='recovery');
        const anchorKey=a=>JSON.stringify([a.dayId,a.exerciseId,a.slotId,a.role]);
        const baselineAnchors=baseline?anchors(baseline):[];
        if(!baseline||baseline.phase!==priorPhase||!same(schedule(baseline),schedule(exit))||
            baselineAnchors.length!==exitAnchors.length||
            new Set(baselineAnchors.map(anchorKey)).size!==baselineAnchors.length||
            exitAnchors.some(a=>!baselineAnchors.some(b=>anchorKey(b)===anchorKey(a)&&
                int(b.sets,1,8)&&b.sets>=a.sets)))
            return refuse('PRE_PEAK_ANCHOR_BASELINE_REQUIRED');
        requiredAnchors=exitAnchors.map(a=>({...a,sets:baselineAnchors.find(b=>anchorKey(b)===anchorKey(a)).sets}));
        productiveAnchorWeekId=baseline.id;
    }
    if(['strength_accumulation','intensification','peak'].includes(nextPhase)&&
        !requiredAnchors.some(a=>a.role==='primary_strength'))
        return refuse('REVIEWED_STRENGTH_ANCHORS_REQUIRED');
    return {status:'phase_selection_ready',policyVersion:'coach-phase-rotation-v1',
        fromPhase:exit.phase,nextPhase,weeks:strategy.weeksByPhase[nextPhase],
        sourceWeekId:exit.id,productiveWeeks,requiredAnchors,productiveAnchorWeekId,rosterEvidence,assessment,mayAutoApply:false};
}
export function compileCoachPhase({plan,receipts,asOf,template,finishedWorkouts}={}){
    const selection=selectCoachPhase({plan,receipts,asOf,finishedWorkouts});
    if(selection.status!=='phase_selection_ready')return selection;
    if(!template||!Array.isArray(template.phases)||template.phases.length!==1||
        !Array.isArray(template.days))return refuse('ONE_PHASE_TEMPLATE_REQUIRED');
    const phase=template.phases[0],exit=plan.weeks.at(-1);
    if(!phase?.id||planWeekHistory(plan).some(w=>w.blockId===phase.id))return refuse('PHASE_ID_CONFLICT');
    if(!same(template.days.map(d=>[d.id,d.intent??null]),schedule(selection.rosterEvidence?.kind==='terminal_primer'?planWeekHistory(plan).find(w=>w.id===selection.productiveAnchorWeekId):exit)))
        return refuse('COACH_PHASE_SPLIT_MISMATCH');
    // Future semantic isolation choices belong to the persisted, separately
    // approved preferences, not to the caller's next-phase template. Carry
    // the identical intent through strength/peak (where the compiler defers
    // it) and into the next hypertrophy phase. Do not accept a template
    // that silently introduces, replaces or clears the choices.
    const intents=plan.preferences?.exerciseIntents;
    if(intents!==undefined&&!validFutureExerciseIntents(intents)||
        !same(intents??null,phase.exerciseIntents??null))
        return refuse('COACH_PHASE_EXERCISE_INTENT_MISMATCH');
    // No template may invent or replace a strength anchor. Peak reduces
    // exposures' sets, not their frequency. All other volume is constructed
    // by the common phase/athlete policy.
    const nextAnchors=selection.requiredAnchors.map(({dayId,exerciseId,role,sets})=>({
        dayId,exerciseId,role,sets:selection.nextPhase==='peak'?Math.max(1,Math.ceil(sets*.67)):sets}));
    // The productive baseline owns reviewed rest. A temporary peak
    // omission must not erase it when the movement returns next cycle.
    const history=planWeekHistory(plan),baseline=history.find(w=>w.id===selection.productiveAnchorWeekId);
    const restChoices=new Map();
    for(const week of new Set([baseline,exit]))for(const day of week.sessions)for(const e of day.exercises){
        const p=e.prescription;
        if(!p.restAdjustment)continue;
        if(!validReviewedRest(p)||!int(e.activeSeconds,1,600)||!int(e.setupSeconds,0,7200))
            return refuse('PHASE_REVIEWED_REST_PROVENANCE_REQUIRED',e.slotId);
        restChoices.set(JSON.stringify([day.dayId,e.exerciseId]),{dayId:day.dayId,exerciseId:e.exerciseId,
            role:p.role,restSeconds:p.restSeconds,activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds,
            repUpper:p.reps[1],sourceWeekId:week.id});
    }
    const reviewedRestChoices=[...restChoices.values()];
    // Carry a pending suspension into the next phase's optional
    // amplifier selection. Do not exclude the movement itself.
    const suspendedAmplifiers=openAmplifierSuspensions(plan).map(a=>({dayId:a.dayId,exerciseId:a.exerciseId}));

    const next={...structuredClone(phase),phase:selection.nextPhase,weeks:selection.weeks,reviewedRestChoices,suspendedAmplifiers,
        anchors:nextAnchors,allowSplitChangeFromPrevious:false};
    delete next.progressionContexts; // future phase does not own verified load/effort evidence
    // A same-phase one-week productive floor is not a cross-phase curve.
    // The next phase is constrained by its own audited phase policy.
    delete next.reviewedProductiveContinuation;
    return {status:'phase_compiled',input:{...structuredClone(template),phases:[next]},
        evidence:{...selection,reviewedRestChoices,suspendedAmplifiers,action:'review_next_phase',
            ...(intents?.length?{semanticPhaseIntent:true}:{})}};
}
export function auditCoachPhase(weeks,selection,previous){
    if(!Array.isArray(weeks)||weeks.length!==selection.weeks||
        weeks.some(w=>w.phase!==selection.nextPhase))return refuse('PHASE_EXECUTABLE_MISMATCH');
    const previousSets=previous.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0);
    const peak=selection.nextPhase==='peak';
    let last=null,previousWeek=null;
    for(const w of weeks){
        // Independently verify realized semantic phase rows, not just
        // the solver's selected option IDs. Reject an incompatible taper
        // before approval, including a changed schedule/anchor identity,
        // mismatched dose ledger or fragmented ordinary accessory dose.
        // Older explicit and legacy phase review contracts are unchanged.
        if(selection.semanticPhaseIntent===true){
            const realized=w.sessions.flatMap(s=>s.exercises);
            const actual=realized.reduce((n,e)=>n+e.sets,0);
            if(w.audit?.status!=='pass'||w.audit.workingSets!==actual||
                roster(w).size!==realized.length||
                realized.some(e=>!int(e.sets,1,20)))
                return refuse('SEMANTIC_PHASE_REALIZED_DOSE_MISMATCH',w.absoluteWeek);
            if(realized.some(e=>['hypertrophy_isolation','hypertrophy_compound'].includes(e.prescription?.role)&&
                e.sets<2&&!e.userOwned&&!e.protected&&!w.protectedSlotIds?.includes(e.slotId)))
                return refuse('SEMANTIC_PHASE_FRAGMENTED_ACCESSORY_DOSE',w.absoluteWeek);
            if(peak&&previousWeek&&(!comparableRoster(previousWeek,w)||
                previousWeek.blockId!==w.blockId||w.weekInBlock!==previousWeek.weekInBlock+1||
                w.absoluteWeek!==previousWeek.absoluteWeek+1))
                return refuse('SEMANTIC_PHASE_REALIZED_TAPER_NOT_COMPARABLE',w.absoluteWeek);
        }
        for(const suspended of selection.suspendedAmplifiers??[]){
            if(w.sessions.some(d=>d.dayId===suspended.dayId&&d.exercises.some(e=>
                e.exerciseId===suspended.exerciseId&&e.prescription.advancedTechnique)))
                return refuse('PHASE_SUSPENDED_AMPLIFIER_REINTRODUCED',{week:w.absoluteWeek,exerciseId:suspended.exerciseId});
        }
        for(const choice of selection.reviewedRestChoices??[]){
            const matching=w.sessions.find(s=>s.dayId===choice.dayId)?.exercises.filter(e=>e.exerciseId===choice.exerciseId)??[];
            if(matching.some(e=>e.prescription.role!==choice.role||!validReviewedRest(e.prescription)||
                e.prescription.restSeconds!==choice.restSeconds||
                e.activeSeconds<Math.ceil(choice.activeSeconds*Math.max(1,e.prescription.reps[1]/choice.repUpper))||
                e.setupSeconds<choice.setupSeconds))
                return refuse('PHASE_REVIEWED_REST_CHANGED',{week:w.absoluteWeek,exerciseId:choice.exerciseId});
        }
        const rows=anchors(w),sets=w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0);
        if(rows.length!==selection.requiredAnchors.length||selection.requiredAnchors.some(a=>
            !rows.some(r=>r.dayId===a.dayId&&r.exerciseId===a.exerciseId&&r.role===a.role&&
                r.sets===(peak?Math.max(1,Math.ceil(a.sets*.67)):a.sets))))
            return refuse('PHASE_STRENGTH_EXPOSURE_CHANGED',w.absoluteWeek);
        // The same floors the constructor keeps between blocks: a strength
        // block keeps at least half of the last week's sets, a peak 30%
        // (automatic-intent minimumPreviousSetRatioPermille).
        if(sets*100<previousSets*(peak?30:50))return refuse('PHASE_PRODUCTIVE_DOSE_COLLAPSE',w.absoluteWeek);
        if(peak&&((last!==null&&sets>last)||sets>=previousSets))return refuse('PEAK_TAPER_NOT_PROGRESSIVE',w.absoluteWeek);
        last=sets;previousWeek=w;
    }
    return {status:'phase_audit_pass'};
}
