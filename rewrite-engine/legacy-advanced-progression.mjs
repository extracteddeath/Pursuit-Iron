import {resolveLoadInventory,loadHundredths} from './load-inventory.mjs';
import {availableIncrease,nonComparable} from './load-transition.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';
// Exact legacy advanced intent is not an executable load prescription.
// This intermediate representation is explicit, source-bound and protected.
// The generic rewrite wave engine uses approved percentage exposures, not
// the incumbent's rolling rep wave. Do not infer either those exposures
// or an effort-adjusted strength baseline from a saved future plan.
const methods=new Set(['wave','e1rm']);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const range=(r,a,b)=>Array.isArray(r)&&r.length===2&&int(r[0],a,b)&&int(r[1],r[0],b);
const fail=(reason,detail=null)=>({status:'advanced_progression_unresolved',reason,detail});
export function reviewLegacyAdvancedProgression(row,{mode,phase,exercise,loadingConvention,percentage=false}={}){
    if(!methods.has(row?.progressionStyle)||percentage)return {status:'advanced_progression_ready',context:null};
    if(mode!=='reviewed_preservation')return fail('EXACT_ADVANCED_PROGRESSION_PRESERVATION_REQUIRED');
    if(!exercise||exercise.id!==row.exerciseId||!exercise.flags?.compound||!['primary_strength','secondary_strength'].includes(row.role)||
        !['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification','peak','maintenance','recovery'].includes(phase)||
        !['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack','external_load'].includes(loadingConvention)||
        !int(row.sets,1,20)||!range(row.reps,1,100)||!range(row.rirRange,0,10)||!int(row.restSeconds,0,900)||
        row.effortProfile||row.technique||row.sourceTechnique||row.supersetGroup)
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
        (session.executionGroups??[]).some(g=>g.optionIds.includes(exercise.slotId)))
        return fail('LEGACY_ADVANCED_ISSUANCE_CONTEXT_REQUIRED');
    // Range exceptions are review-only calibration/hold. No load increase
    // is earned from an out-of-catalog target or high-rep e1RM estimate.
    const history=(workspace.coachingReceipts??[]).filter(r=>sameIdentity(r.identity,identity)&&r.unit===stock.unit&&r.completedAt<=issuedAt)
        .sort((a,b)=>b.completedAt-a.completedAt);
    const prior=history[0];let load,reason,referenceId=null;
    if(prior){
        if(history[1]?.completedAt===prior.completedAt||prior.planId!==plan.id||prior.verified!==true||prior.completed!==true||
            !prior.legacyAdvancedIssuance||prior.legacyAdvancedIssuance.context.loadingConvention!==context.loadingConvention||
            prior.legacyAdvancedIssuance.context.role!==context.role||prior.mixedEquipment||prior.shortened||prior.timeLimitedSession||
            prior.temporaryLoad||prior.interruptionReturn||!workspace.finishedWorkouts?.some(w=>w.workoutId===prior.workoutId)||
            typeof verifyReceipt!=='function'||verifyReceipt(prior.receiptId))
            return fail('LEGACY_ADVANCED_COMPARABLE_REPLAY_REQUIRED',prior.receiptId);
        const old=prior.legacyAdvancedIssuance.context,rows=prior.sets;
        if(!Array.isArray(rows)||rows.length!==old.sets||prior.plannedWorkingSets!==old.sets||
            rows.some((r,i)=>r.position!==i+1||r.status!=='performed'||nonComparable(r)||!int(r.rir,0,10)||
                !int(r.reps,1,100)||r.rir<old.rir||r.reps<old.reps[0]||!(loadHundredths(r.load)>0))||
            new Set(rows.map(r=>r.load)).size!==1)
            return fail('LEGACY_ADVANCED_FULL_CONTROLLED_EXPOSURE_REQUIRED',prior.receiptId);
        const baseline=loadHundredths(rows[0].load);
        if(!stock.loads.includes(baseline))return fail('VERIFIED_LOAD_NOT_AVAILABLE');
        if(calibrationLoad!==undefined&&loadHundredths(calibrationLoad)!==baseline)
            return fail('LEGACY_ADVANCED_PRIOR_LOAD_REVIEW_REQUIRED',prior.receiptId);
        referenceId=prior.receiptId;load=baseline;reason='LEGACY_ADVANCED_HOLD_VERIFIED_LOAD';
        const reliable=rows.every(r=>estimateStrengthNumerator(r)!==null)&&context.reps[1]<=8&&context.rir<=4;
        const compatible=old.method===context.method&&old.phase===context.phase&&old.sets===context.sets&&
            !old.rangeException&&!context.rangeException&&context.phase!=='recovery'&&
            rows.every(r=>r.reps>=old.reps[1]);
        const next=compatible&&((context.method==='e1rm'&&reliable)||
            (context.method==='wave'&&same(old.reps,context.reps)))?
            availableIncrease(stock.loads,baseline,rows,context.reps[0],context.rir).load:null;
        // Do not interpret a changed phase/range or missing e1RM evidence
        // as an earned jump. Require the old exposure to support today's
        // minimum repetitions and reserve, or stop for review.
        if(rows.some(r=>r.reps+r.rir<context.reps[0]+context.rir))
            return fail('LEGACY_ADVANCED_CHANGED_CAPACITY_REVIEW_REQUIRED',prior.receiptId);
        if(next!==null){load=next;reason=context.method==='wave'?'LEGACY_REP_WAVE_EARNED_INCREMENT':'LEGACY_E1RM_EARNED_INCREMENT';}
    }else{
        load=loadHundredths(calibrationLoad);
        if(!(load>0)||!stock.loads.includes(load))return fail('LEGACY_ADVANCED_EXPLICIT_CALIBRATION_REQUIRED');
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
    if(!r||r.status!=='legacy_advanced_issuance_review'||r.policyVersion!=='legacy-advanced-issuance-v1'||r.mayAutoApply!==false||
        r.planId!==input.planId||String(r.planRevision)!==input.planRevision||r.weekId!==input.weekId||r.dayId!==input.dayId||
        r.issuedAt!==input.issuedAt||!sameIdentity(r.identity,exercise.identity)||!c||c.role!==exercise.role||
        exercise.progressionContext||exercise.percentageProtocol||exercise.legacyPercentage||exercise.strengthScheme||
        exercise.technique||exercise.livePolicy||exercise.manualEffort||exercise.temporaryLoad||exercise.interruptionReturn||
        input.shortSession||input.temporarySession||input.interruptionReturn||stock.status!=='inventory_ready'||stock.unit!==exercise.unit||
        !int(c.sets,1,20)||!range(c.reps,1,100)||!range(c.rirRange,0,10)||!int(c.rir,c.rirRange[0],c.rirRange[1])||
        !same(r.targets,exercise.targets.filter(t=>t.kind==='working'))||r.targets.length!==c.sets||
        r.targets.some(t=>t.kind!=='working'||t.owner!=='prescription'||t.unit!==stock.unit||t.reps!==c.reps[0]||
            t.rir!==c.rir||t.restSeconds!==c.restSeconds||!(loadHundredths(t.load)>0)||!stock.loads.includes(loadHundredths(t.load))))return false;
    const p={policyVersion:'legacy-exact-baseline-v1',loadingMode:'external_load',role:c.role,reps:c.reps,rir:c.rir,
        restSeconds:c.restSeconds,progressionMethod:c.method,legacyLoadingConvention:c.loadingConvention,
        ownership:c.advanced?.sourceOwnership??{},legacyAdvancedProgression:c.advanced,legacyRepRangeException:c.rangeException};
    return same(legacyAdvancedContext({phase:c.phase,protectedSlotIds:[exercise.identity.slotId]},
        {slotId:exercise.identity.slotId,exerciseId:exercise.identity.exerciseId,sets:c.sets,prescription:p}),c);
}
