import {resolveLoadInventory,loadHundredths} from './load-inventory.mjs';
import {availableIncrease,nonComparable} from './load-transition.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {clockInterruptedExposure} from './workout-clock.mjs';
import {planWeekHistory,validatePlanHistory} from './continuous-history.mjs';
// Exact legacy advanced intent is not an executable load prescription.
// This intermediate representation is explicit, source-bound and protected.
// The generic rewrite wave engine uses approved percentage exposures, not
// the incumbent's rolling rep wave. Do not infer either those exposures
// or an effort-adjusted strength baseline from a saved future plan.
const methods=new Set(['wave','e1rm']);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const range=(r,a,b)=>Array.isArray(r)&&r.length===2&&int(r[0],a,b)&&int(r[1],r[0],b);
const fail=(reason,detail=null)=>({status:'advanced_progression_unresolved',reason,detail});
export function reviewLegacyAdvancedProgression(row,{mode,phase,exercise,loadingConvention,percentage=false,pairMigrationMode}={}){
    if(!methods.has(row?.progressionStyle)||percentage)return {status:'advanced_progression_ready',context:null};
    if(mode!=='reviewed_preservation')return fail('EXACT_ADVANCED_PROGRESSION_PRESERVATION_REQUIRED');
    if(!exercise||exercise.id!==row.exerciseId||!exercise.flags?.compound||!['primary_strength','secondary_strength'].includes(row.role)||
        !['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification','peak','maintenance','recovery'].includes(phase)||
        !['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack','external_load'].includes(loadingConvention)||
        !int(row.sets,1,20)||!range(row.reps,1,100)||!range(row.rirRange,0,10)||!int(row.restSeconds,0,900)||
        row.effortProfile||row.technique||row.sourceTechnique||(row.supersetGroup&&pairMigrationMode!=='reviewed_sequential'))
        return fail('LEGACY_ADVANCED_PROGRESSION_CONTEXT_REQUIRES_REVIEW',{method:row.progressionStyle,role:row.role,phase});
    return {status:'advanced_progression_ready',context:{schemaVersion:1,method:row.progressionStyle,
        phase,role:row.role,exerciseId:row.exerciseId,slotId:row.slotId,sets:row.sets,reps:[...row.reps],rirRange:[...row.rirRange],
        restSeconds:row.restSeconds,loadingConvention,sourceOwnership:structuredClone(row.ownership??{}),
        requirement:row.progressionStyle==='wave'?'REVIEWED_LEGACY_WAVE_CONTEXT_REQUIRED':'VERIFIED_E1RM_OR_EXPLICIT_CALIBRATION_REQUIRED',
        issuanceBlocked:true,mayAuthorizeLoad:false}};
}

// Source-specific issuing policy. The saved plan already defines the
// changing rep ranges of the legacy rep wave, not a percentage wave.
// Do not invent a training max, history or a new wave ordinal. An explicit
// calibration is a target, never a receipt. Future recommendations can
// use only the latest replayed, full, same-stock exposure in this plan.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const sameIdentity=(a,b)=>a&&b&&fields.every(k=>a[k]===b[k]);
// A completed archived block remains an authoritative prescription source.
// The day and week chronology are explicit, not inferred from a slot name.
function priorSource(plan,week,session,receipt,identity){
    if(!session||receipt.dayId!==session.dayId||
        (plan.archivedBlocks?.length&&!validatePlanHistory(plan)))return null;
    const history=planWeekHistory(plan),sources=history.filter(w=>w.id===receipt.weekId),current=history.filter(w=>w.id===week.id);
    if(sources.length!==1||current.length!==1||history.indexOf(sources[0])>=history.indexOf(current[0]))return null;
    const sourceWeek=sources[0],days=sourceWeek.sessions.filter(s=>s.dayId===receipt.dayId);
    if(sourceWeek.status!=='completed'||days.length!==1)return null;
    const rows=days[0].exercises.filter(e=>e.slotId===identity.slotId&&e.exerciseId===identity.exerciseId);
    return rows.length===1?{sourceWeek,sourceRow:rows[0]}:null;
}
function exactCompletedReplay(workspace,receipt){
    const snapshots=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===receipt.workoutId);
    const replay=snapshots.length===1?restoreWorkout(snapshots[0]):null;
    if(replay?.status!=='session_ready'||replay.state.status!=='finished'||
        !workoutReceipts(replay.state).receipts?.some(r=>same(r,receipt)))return null;
    return replay.state;
}
export function legacyAdvancedContext(week,e){
    const p=e?.prescription,a=p?.legacyAdvancedProgression,x=p?.legacyRepRangeException;
    if(!a&&!x)return null;
    if(p.policyVersion!=='legacy-exact-baseline-v1'||p.loadingMode!=='external_load'||!week.protectedSlotIds?.includes(e.slotId)||
        !['primary_strength','secondary_strength'].includes(p.role)||!range(p.reps,1,100)||!int(p.rir,0,10)||
        !int(e.sets,1,20)||!int(p.restSeconds,0,900)||p.advancedTechnique||p.legacyEffortProfile||p.manualRirRange||
        p.percentageProtocol||p.legacyPercentageReference||p.strengthScheme||p.straightCurve||p.repFlex||
        p.owner==='manual'||Object.values(p.ownership??{}).includes('user'))return null;
    if(a&&(a.schemaVersion!==1||a.issuanceBlocked!==true||a.mayAuthorizeLoad!==false||
        !methods.has(a.method)||a.method!==p.progressionMethod||a.phase!==week.phase||a.role!==p.role||
        a.slotId!==e.slotId||a.exerciseId!==e.exerciseId||a.sets!==e.sets||!same(a.reps,p.reps)||
        !range(a.rirRange,0,10)||p.rir!==a.rirRange[1]||a.restSeconds!==p.restSeconds||
        a.loadingConvention!==p.legacyLoadingConvention||!same(a.sourceOwnership,p.ownership)))return null;
    if(x&&(x.schemaVersion!==1||x.issuanceBlocked!==true||x.mayAuthorizeLoad!==false||
        x.phase!==week.phase||x.exerciseId!==e.exerciseId||x.slotId!==e.slotId||!same(x.savedRange,p.reps)||
        !range(x.catalogRange,1,100)||p.reps[0]>=x.catalogRange[0]))return null;
    if(!a&&!['double','dynamic','linear','ladder'].includes(p.progressionMethod))return null;
    return {schemaVersion:1,method:p.progressionMethod,phase:week.phase,role:p.role,sets:e.sets,reps:[...p.reps],rir:p.rir,
        rirRange:a?[...a.rirRange]:[p.rir,p.rir],restSeconds:p.restSeconds,loadingConvention:p.legacyLoadingConvention,
        ...(a?{advanced:structuredClone(a)}:{}),...(x?{rangeException:structuredClone(x)}:{})};
}
export function reviewLegacyAdvancedIssuance({workspace,plan,week,session,exercise,identity,inventory,calibrationLoad,issuedAt,verifyReceipt}={}){
    const context=legacyAdvancedContext(week,exercise),stock=resolveLoadInventory(inventory);
    if(!context||stock.status!=='inventory_ready'||!sameIdentity(identity,{...identity,exerciseId:exercise.exerciseId,slotId:exercise.slotId})||
        !fields.every(k=>typeof identity[k]==='string'&&identity[k])||!int(issuedAt,1,Number.MAX_SAFE_INTEGER)||
        (session.executionGroups??[]).some(g=>g.kind!=='ordered_sequence'&&g.optionIds.includes(exercise.slotId)))
        return fail('LEGACY_ADVANCED_ISSUANCE_CONTEXT_REQUIRED');
    // Range exceptions are review-only calibration/hold. No load increase
    // is earned from an out-of-catalog target or high-rep e1RM estimate.
    const history=(workspace.coachingReceipts??[]).filter(r=>sameIdentity(r.identity,identity)&&r.unit===stock.unit);
    if(history.some(r=>!int(r.completedAt,1,issuedAt)))return fail('LEGACY_ADVANCED_HISTORY_TIME_UNRESOLVED');
    history.sort((a,b)=>b.completedAt-a.completedAt);
    const prior=history[0];let load,reason,referenceId=null;
    if(prior){
        if(history[1]?.completedAt===prior.completedAt||prior.planId!==plan.id||prior.verified!==true||prior.completed!==true||
            prior.mixedEquipment||prior.shortened||prior.timeLimitedSession||prior.temporarySession||
            prior.temporaryLoad||prior.interruptionReturn||prior.manualEffort||prior.percentageProtocol||prior.strengthScheme||!workspace.finishedWorkouts?.some(w=>w.workoutId===prior.workoutId)||
            typeof verifyReceipt!=='function'||verifyReceipt(prior.receiptId))
            return fail('LEGACY_ADVANCED_COMPARABLE_REPLAY_REQUIRED',prior.receiptId);
        const archived=prior.legacyAdvancedIssuance?.context;
        const origin=priorSource(plan,week,session,prior,identity);
        if(!origin)return fail('LEGACY_ADVANCED_SOURCE_DAY_OR_WEEK_REVIEW_REQUIRED',prior.receiptId);
        const {sourceWeek,sourceRow}=origin;
        const saved=sourceRow?.prescription,ordinary=prior.progressionContext;
        const old=archived??ordinary;
        if(!sourceRow||!saved||saved.legacyLoadingConvention!==context.loadingConvention||saved.role!==context.role||
            (archived?!same(archived,legacyAdvancedContext(sourceWeek,sourceRow)):
                !validProgressionContext(ordinary)||ordinary.straightCurve||prior.strengthScheme||prior.percentageProtocol||prior.manualEffort||
                saved.progressionMethod!==ordinary.method||sourceWeek.phase!==ordinary.phase||sourceRow.sets!==ordinary.sets||!same(saved.reps,ordinary.reps)||saved.rir!==ordinary.rir))
            return fail('LEGACY_ADVANCED_PRIOR_PRESCRIPTION_REVIEW_REQUIRED',prior.receiptId);
        const rows=prior.sets;
        if(!Array.isArray(rows)||rows.length!==old.sets||prior.plannedWorkingSets!==old.sets||
            rows.some((r,i)=>r.position!==i+1||r.status!=='performed'||nonComparable(r)||!int(r.rir,0,10)||
                !int(r.reps,1,100)||r.rir<old.rir||r.reps<old.reps[0]||!(loadHundredths(r.load)>0))||
            new Set(rows.map(r=>r.load)).size!==1)
            return fail('LEGACY_ADVANCED_FULL_CONTROLLED_EXPOSURE_REQUIRED',prior.receiptId);
        const baseline=loadHundredths(rows[0].load);
        if(!stock.loads.includes(baseline))return fail('VERIFIED_LOAD_NOT_AVAILABLE');
        if(calibrationLoad!==undefined&&loadHundredths(calibrationLoad)!==baseline)
            return fail('LEGACY_ADVANCED_PRIOR_LOAD_REVIEW_REQUIRED',prior.receiptId);
        // A clock recovery between completed sets cannot establish a
        // continuous effort/capacity exposure. Keep the exact replayed
        // physical load when it still supports the new minimum, but do
        // not earn an increment. Recovery outside the slot is unrelated.
        const replay=exactCompletedReplay(workspace,prior);
        if(!replay)return fail('LEGACY_ADVANCED_COMPARABLE_REPLAY_REQUIRED',prior.receiptId);
        const interrupted=clockInterruptedExposure(replay,identity.slotId);
        // A change in programmed rest is a new effort context, not an
        // earned load increase. Repeat a supported verified load once;
        // the next clean same-rest exposure can earn normal progression.
        const restChanged=saved.restSeconds!==context.restSeconds;
        referenceId=prior.receiptId;load=baseline;
        reason=interrupted?'LEGACY_ADVANCED_CLOCK_INTERRUPTED_HOLD':restChanged?
            'LEGACY_ADVANCED_CHANGED_REST_HOLD':'LEGACY_ADVANCED_HOLD_VERIFIED_LOAD';
        const reliable=rows.every(r=>estimateStrengthNumerator(r)!==null)&&context.reps[1]<=8&&context.rir<=4;
        const compatible=!interrupted&&!restChanged&&!!archived&&old.method===context.method&&old.phase===context.phase&&old.sets===context.sets&&
            !old.rangeException&&!context.rangeException&&context.phase!=='recovery'&&
            rows.every(r=>r.reps>=old.reps[1]);
        const next=compatible&&((context.method==='e1rm'&&reliable)||
            (context.method==='wave'&&same(old.reps,context.reps)))?
            availableIncrease(stock.loads,baseline,rows,context.reps[0],context.rir).load:null;
        // Do not interpret a changed phase/range or missing e1RM evidence
        // as an earned jump. Require the old exposure to support today's
        // minimum repetitions and reserve, or stop for review.
        if(old.phase==='recovery'||context.phase==='recovery'||rows.some(r=>r.reps+r.rir<context.reps[0]+context.rir))
            return fail('LEGACY_ADVANCED_CHANGED_CAPACITY_REVIEW_REQUIRED',prior.receiptId);
        if(next!==null){load=next;reason=context.method==='wave'?'LEGACY_REP_WAVE_EARNED_INCREMENT':'LEGACY_E1RM_EARNED_INCREMENT';}
    }else{
        load=loadHundredths(calibrationLoad);
        if(context.phase==='recovery'||!(load>0)||!stock.loads.includes(load))return fail('LEGACY_ADVANCED_EXPLICIT_CALIBRATION_REQUIRED');
        reason='LEGACY_ADVANCED_EXPLICIT_CALIBRATION';
    }
    const targets=Array.from({length:context.sets},()=>({kind:'working',owner:'prescription',load:load/100,unit:stock.unit,
        reps:context.reps[0],rir:context.rir,restSeconds:context.restSeconds}));
    return {status:'legacy_advanced_issuance_review',policyVersion:'legacy-advanced-issuance-v1',
        workspaceRevision:workspace.revision,planId:plan.id,planRevision:plan.revision,weekId:week.id,dayId:session.dayId,
        issuedAt,identity:structuredClone(identity),context,inventory:structuredClone(inventory),referenceId,reason,targets,mayAutoApply:false};
}
// Replay validates the exact reviewed targets and source identity. No
// generic progression context is supplied: ordinary progression must not
// interpret a legacy wave receipt as a new method's evidence.
export function validLegacyAdvancedIssued(exercise,input){
    const r=exercise.legacyAdvancedIssuance,c=r?.context,stock=resolveLoadInventory(r?.inventory);
    const reasons=['LEGACY_ADVANCED_EXPLICIT_CALIBRATION','LEGACY_ADVANCED_HOLD_VERIFIED_LOAD',
        'LEGACY_ADVANCED_CLOCK_INTERRUPTED_HOLD','LEGACY_ADVANCED_CHANGED_REST_HOLD',
        'LEGACY_REP_WAVE_EARNED_INCREMENT','LEGACY_E1RM_EARNED_INCREMENT'];
    if(!r||!reasons.includes(r.reason)||
        (r.reason==='LEGACY_ADVANCED_EXPLICIT_CALIBRATION'?r.referenceId!==null:
            typeof r.referenceId!=='string'||!r.referenceId||r.referenceId.length>1024)||
        (r.reason==='LEGACY_REP_WAVE_EARNED_INCREMENT'&&c?.method!=='wave')||
        (r.reason==='LEGACY_E1RM_EARNED_INCREMENT'&&c?.method!=='e1rm')||
        r.status!=='legacy_advanced_issuance_review'||r.policyVersion!=='legacy-advanced-issuance-v1'||r.mayAutoApply!==false||
        r.planId!==input.planId||String(r.planRevision)!==input.planRevision||r.weekId!==input.weekId||r.dayId!==input.dayId||
        r.issuedAt!==input.issuedAt||!sameIdentity(r.identity,exercise.identity)||!c||c.role!==exercise.role||
        exercise.progressionContext||exercise.percentageProtocol||exercise.legacyPercentage||exercise.strengthScheme||
        exercise.technique||exercise.livePolicy||exercise.manualEffort||exercise.temporaryLoad||exercise.interruptionReturn||
        exercise.amplifierHold||exercise.amplifierReentry||exercise.warmupsEnabled!==undefined||
        input.shortSession||input.temporarySession||input.interruptionReturn||stock.status!=='inventory_ready'||stock.unit!==exercise.unit||
        !int(c.sets,1,20)||!range(c.reps,1,100)||!range(c.rirRange,0,10)||!int(c.rir,c.rirRange[0],c.rirRange[1])||
        !Array.isArray(r.targets)||!same(r.targets,exercise.targets.filter(t=>t.kind==='working'))||r.targets.length!==c.sets||
        new Set(r.targets.map(t=>t.load)).size!==1||
        r.targets.some(t=>Object.keys(t).sort().join(',')!=='kind,load,owner,reps,restSeconds,rir,unit'||
            t.kind!=='working'||t.owner!=='prescription'||t.unit!==stock.unit||t.reps!==c.reps[0]||
            t.rir!==c.rir||t.restSeconds!==c.restSeconds||!(loadHundredths(t.load)>0)||!stock.loads.includes(loadHundredths(t.load))))return false;
    const p={policyVersion:'legacy-exact-baseline-v1',loadingMode:'external_load',role:c.role,reps:c.reps,rir:c.rir,
        restSeconds:c.restSeconds,progressionMethod:c.method,legacyLoadingConvention:c.loadingConvention,
        ownership:c.advanced?.sourceOwnership??{},legacyAdvancedProgression:c.advanced,legacyRepRangeException:c.rangeException};
    return same(legacyAdvancedContext({phase:c.phase,protectedSlotIds:[exercise.identity.slotId]},
        {slotId:exercise.identity.slotId,exerciseId:exercise.identity.exerciseId,sets:c.sets,prescription:p}),c);
}

// Exit from the dedicated source method into an ordinary saved row.
// Hold a replayed compatible load; this is a transition, not a new PR,
// an automatic increment or a fictitious ordinary historical receipt.
export function reviewLegacyAdvancedExit({workspace,plan,week,session,exercise,identity,inventory,issuedAt,calibrationLoad,verifyReceipt}={}){
    const stock=resolveLoadInventory(inventory),p=exercise?.prescription;
    if(stock.status!=='inventory_ready'||!p)return null;
    const matches=(workspace.coachingReceipts??[]).filter(r=>sameIdentity(r.identity,identity)&&r.unit===stock.unit)
        .sort((a,b)=>b.completedAt-a.completedAt),r=matches[0];
    if(!r?.legacyAdvancedIssuance)return null;
    const old=r.legacyAdvancedIssuance.context;
    const context={phase:week.phase,method:p.progressionMethod,sets:exercise.sets,reps:p.reps,rir:p.rir};
    const origin=priorSource(plan,week,session,r,identity);
    if(!origin)return fail('LEGACY_ADVANCED_SOURCE_DAY_OR_WEEK_REVIEW_REQUIRED',r.receiptId);
    const {sourceWeek,sourceRow}=origin;
    const rows=r.sets;
    if(!validProgressionContext(context)||p.policyVersion!=='legacy-exact-baseline-v1'||p.loadingMode!=='external_load'||
        p.advancedTechnique||p.legacyEffortProfile||p.manualRirRange||p.strengthScheme||p.straightCurve||p.percentageProtocol||
        p.repFlex||p.owner==='manual'||Object.values(p.ownership??{}).includes('user')||p.role!==old.role||p.legacyLoadingConvention!==old.loadingConvention||
        old.phase==='recovery'||context.phase==='recovery'||r.planId!==plan.id||r.verified!==true||r.completed!==true||
        matches.some(x=>!int(x.completedAt,1,issuedAt))||matches[1]?.completedAt===r.completedAt||
        r.mixedEquipment||r.shortened||r.timeLimitedSession||r.temporarySession||r.temporaryLoad||r.interruptionReturn||
        typeof verifyReceipt!=='function'||verifyReceipt(r.receiptId)||!exactCompletedReplay(workspace,r)||
        !sourceRow||!same(old,legacyAdvancedContext(sourceWeek,sourceRow))||
        !Array.isArray(rows)||rows.length!==old.sets||r.plannedWorkingSets!==old.sets||
        rows.some((s,i)=>s.position!==i+1||s.status!=='performed'||nonComparable(s)||!int(s.rir,old.rir,10)||
            !int(s.reps,old.reps[0],100)||s.reps+s.rir<context.reps[0]+context.rir)||new Set(rows.map(s=>s.load)).size!==1)
        return fail('LEGACY_ADVANCED_EXIT_REVIEW_REQUIRED',r.receiptId);
    const load=loadHundredths(rows[0].load);
    if(!(load>0)||!stock.loads.includes(load)||calibrationLoad!==undefined&&loadHundredths(calibrationLoad)!==load)
        return fail('LEGACY_ADVANCED_EXIT_LOAD_REVIEW_REQUIRED',r.receiptId);
    return {status:'progression_review',reason:'LEGACY_ADVANCED_EXIT_HOLD_VERIFIED_LOAD',referenceId:r.receiptId,mayAutoApply:false,
        targets:Array.from({length:context.sets},(_,i)=>({position:i+1,load:load/100,unit:stock.unit,reps:context.reps[0],rir:context.rir}))};
}
