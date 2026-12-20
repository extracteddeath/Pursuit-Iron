import {independentAuthoredRotationHistory,isPersonalSelection} from './custom-exercise-catalog.mjs';
import {planWeekHistory,validatePlanHistory} from './continuous-history.mjs';
import {validateCalendar} from './training-calendar.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewBoundaryLoads} from './boundary-load.mjs';
import {nonComparable} from './load-transition.mjs';
import {validPercentagePrescription} from './percentage-prescription.mjs';

const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(reason,detail=null)=>({status:'accessory_recovery_unresolved',reason,detail});
const same=(a,b)=>['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>a?.[k]===b?.[k]);
const validTime=(t,asOf)=>Number.isSafeInteger(t)&&t>0&&t<=asOf&&asOf-t<=42*86400000;
const userOwned=e=>e?.userOwned===true||e?.protected===true||e?.prescription?.owner==='manual'||
    e?.prescription?.progressionSelection?.source==='manual'||Object.values(e?.prescription?.ownership??{}).includes('user');

export function validAccessoryRecoveryWeek(week){
    const ids=week.accessoryRecoverySlotIds;
    if(ids===undefined)return true;
    const rows=week.sessions.flatMap(s=>s.exercises);
    const main=rows.filter(e=>e.prescription.percentageProtocol);
    return Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length&&
        week.phase==='strength_accumulation'&&week.weekInBlock===4&&main.length>0&&
        main.every(e=>{const p=e.prescription.percentageProtocol;return validPercentagePrescription(p)&&
            p.scheme==='531'&&p.deload===true&&p.blockId===week.blockId&&p.week===4;})&&
        ids.every(id=>rows.filter(e=>e.slotId===id).length===1)&&
        rows.filter(e=>ids.includes(e.slotId)).every(e=>{
            const p=e.prescription;
            return !p.percentageProtocol&&!p.legacyPercentageReference&&!p.advancedTechnique&&!p.legacyEffortProfile&&
                !p.strengthScheme&&!p.straightCurve&&!p.manualRirRange&&!userOwned(e)&&!week.protectedSlotIds.includes(e.slotId)&&
                ['double','dynamic','linear'].includes(p.progressionMethod)&&p.loadingMode==='external_load'&&
                Number.isInteger(p.rir)&&p.rir>=4&&p.rir<=10;
        });
}

// No inferred recovery evidence. Verify the actual scheduled workout,
// replay its events and reconstruct the exact receipt from that replay.
function exactReceipt(workspace,plan,week,session,identity,receipt,asOf,recovery){
    if(!receipt||!validTime(receipt.completedAt,asOf)||receipt.planId!==plan.id||
        receipt.weekId!==week.id||receipt.dayId!==session.dayId||receipt.shortened||receipt.timeLimitedSession||
        receipt.temporaryLoad||receipt.temporarySession||receipt.interruptionReturn)return false;
    const entry=plan.calendar.entries.find(e=>e.weekId===week.id&&e.dayId===session.dayId);
    const matches=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===receipt.workoutId);
    if(entry?.status!=='completed'||entry.workoutId!==receipt.workoutId||matches.length!==1)return false;
    const snapshot=matches[0],replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||!eq(replay.state,snapshot)||snapshot.status!=='finished'||
        snapshot.issuance.planId!==plan.id||snapshot.issuance.weekId!==week.id||
        snapshot.issuance.dayId!==session.dayId||snapshot.finishedAt!==receipt.completedAt)return false;
    const rebuilt=workoutReceipts(replay.state).receipts?.find(r=>same(r.identity,identity));
    const prescription=session.exercises.find(e=>e.slotId===identity.slotId&&e.exerciseId===identity.exerciseId);
    const c=receipt.progressionContext;
    if(!eq(rebuilt,receipt)||!prescription)return false;
    const p=prescription.prescription;
    if(p.strengthScheme){
        if(recovery||!eq(receipt.strengthScheme,p.strengthScheme)||receipt.plannedWorkingSets!==prescription.sets||
            receipt.strengthScheme.phase!==week.phase)return false;
    }else if(receipt.strengthScheme||c?.phase!==(recovery?'recovery':week.phase)||
        c.sets!==prescription.sets||c.method!==p.progressionMethod||
        !eq(c.reps,p.reps)||c.rir!==p.rir||
        !eq(c.straightCurve??null,p.straightCurve??null))return false;
    const rows=snapshot.rows.filter(r=>r.kind==='working'&&same(r.identity,identity));
    return rows.length===prescription.sets&&rows.every(r=>r.status==='performed'&&
        r.actual.load===r.issuedTarget.load&&r.actual.reps>=r.issuedTarget.reps&&
        Number.isInteger(r.actual.rir)&&r.actual.rir>=r.issuedTarget.rir&&!nonComparable(r.actual)&&
        r.target.owner==='prescription');
}

// null: ordinary path unchanged. Mixed 5/3/1 weeks keep their strength
// phase for main lifts, but designated accessories use recovery context.
export function reviewAccessoryRecoveryBoundary({workspace,plan,week,session,exercise,identity,context,inventory,asOf,restoration}){
    const weeks=planWeekHistory(plan),i=weeks.findIndex(w=>w.id===week.id),prior=weeks[i-1],productive=weeks[i-2];
    const slot=exercise.slotId,entering=week.accessoryRecoverySlotIds?.includes(slot)===true,
        returning=prior?.accessoryRecoverySlotIds?.includes(slot)===true;
    if(!entering&&!returning)return reviewPostPeakAccessoryBoundary({
        workspace,plan,week,session,exercise,identity,context,inventory,asOf,restoration,prior,productive});
    if(!validAccessoryRecoveryWeek(week)||!prior||!validAccessoryRecoveryWeek(prior)||
        (entering?(prior.blockId!==week.blockId||prior.weekInBlock!==3||context.phase!=='recovery'):
            (!productive||productive.blockId!==prior.blockId||productive.weekInBlock!==3||week.weekInBlock!==1||
                week.blockId===prior.blockId||context.phase==='recovery')))
        return fail('EXACT_ACCESSORY_RECOVERY_BOUNDARY_REQUIRED',slot);
    const matching=(workspace.coachingReceipts??[]).filter(r=>same(r.identity,identity)&&r.unit===inventory.unit)
        .sort((a,b)=>b.completedAt-a.completedAt);
    const sourceWeek=entering?prior:productive,sourceSession=sourceWeek.sessions.find(s=>s.dayId===session.dayId);
    const source=matching[entering?0:1];
    if(!sourceSession||!exactReceipt(workspace,plan,sourceWeek,sourceSession,identity,source,asOf,false))
        return fail('VERIFIED_PRODUCTIVE_ACCESSORY_EXPOSURE_REQUIRED',slot);
    if(entering&&context.rir<=source.progressionContext.rir)return fail('ACCESSORY_RECOVERY_EFFORT_NOT_REDUCED',slot);
    if(returning){
        const previousSession=prior.sessions.find(s=>s.dayId===session.dayId),recovery=matching[0];
        if(!previousSession||!exactReceipt(workspace,plan,prior,previousSession,identity,recovery,asOf,true))
            return fail('ACCESSORY_RECOVERY_REASSESSMENT_REQUIRED',slot);
        if(restoration?.approved!==true||restoration.recoveryReceiptId!==recovery.receiptId||
            restoration.productiveReceiptId!==source.receiptId)
            return fail('ACCESSORY_RESTORATION_APPROVAL_REQUIRED',{slotId:slot,
                recoveryReceiptId:recovery.receiptId,productiveReceiptId:source.receiptId});
    }
    const reviewed=reviewBoundaryLoads({identity,context,inventory,history:matching,asOf,restoration,
        loadingMode:exercise.prescription.loadingMode,role:exercise.prescription.role});
    return reviewed.status==='progression_review'?reviewed:fail('ACCESSORY_RECOVERY_LOAD_UNRESOLVED',reviewed);
}


// The final peak week keeps its peak phase (unlike a standalone recovery
// week). Its reduced-effort accessory receipt must not become the next
// block's productive baseline. This authority is deliberately limited to
// retained ordinary externally loaded accessories in the same plan.
function reviewPostPeakAccessoryBoundary({workspace,plan,week,session,exercise,identity,
    context,inventory,asOf,restoration,prior,productive,evidencePlan=plan}){
    const p=exercise.prescription,slot=exercise.slotId;
    if(!['hypertrophy_compound','hypertrophy_isolation'].includes(p.role)||
        context.phase==='peak'||context.phase==='recovery'||week.weekInBlock!==1||
        prior?.phase!=='peak'||(evidencePlan.id===plan.id&&prior.blockId===week.blockId)||prior.weekInBlock<2||
        productive?.phase!=='peak'||productive.blockId!==prior.blockId||
        productive.weekInBlock!==prior.weekInBlock-1)return null;
    const taperSession=prior.sessions.find(s=>s.dayId===session.dayId),
        taperRow=taperSession?.exercises.find(e=>e.slotId===slot&&e.exerciseId===identity.exerciseId);
    if(!taperRow||taperRow.prescription.rir<4)return null;
    let sourceWeek=productive,sourceSession=productive.sessions.find(s=>s.dayId===session.dayId),
        sourceRow=sourceSession?.exercises.find(e=>e.slotId===slot&&e.exerciseId===identity.exerciseId);
    // Some audited peaks rotate a small accessory subset: a familiar
    // productive accessory may be absent in the penultimate peak week
    // and present only in the taper. Never substitute the taper for
    // productive capacity. For an exact same-plan reviewed Coach exit,
    // recover only the original pre-peak productive identity.
    const decision=week.coachPhaseDecision,history=planWeekHistory(plan);
    const independentExit=evidencePlan.id===plan.id&&decision?.policyVersion==='coach-phase-decision-v1'&&
        decision.fromPhase==='peak'&&decision.nextPhase==='hypertrophy_accumulation'&&
        decision.sourceWeekId===prior.id&&eq(decision.evidenceWeekIds,[productive.id,prior.id])&&
        !!decision.nativeReplay&&!!independentAuthoredRotationHistory(plan);
    // Continuous personal selection protects the exercise identity, not
    // the engine-owned dose or load. Only an exact schema-3 selection in
    // this reviewed rotation may cross its identity lock; all ordinary
    // manual/protected prescription guards remain in force.
    const independentCustom=independentExit&&identity.exerciseId.startsWith('custom:');
    const catalogSnapshot=independentExit?plan.customCatalogSnapshots.find(x=>x.entry.id===identity.exerciseId):null;
    const blockedProtection=(w,row)=>{
        if(!independentCustom)return w.protectedSlotIds.includes(slot);
        const selections=(w.exerciseSwapSelections??[]).filter(x=>x.slotId===slot);
        return catalogSnapshot?.schemaVersion!==3||!isPersonalSelection(row,w)||
            selections.length!==1||!eq(Object.keys(selections[0]).sort(),['exerciseId','policyVersion','slotId']);
    };
    // The explicitly authored independent rotation returns to its actual
    // productive training, not merely the penultimate reduced-dose peak.
    // Keep the existing generic and cross-plan taper behavior unchanged.
    if(independentExit){
        const firstPeak=history.findIndex(w=>w.blockId===prior.blockId),baseline=history[firstPeak-1];
        const candidate=baseline?.sessions.find(s=>s.dayId===session.dayId);
        const row=candidate?.exercises.find(e=>e.slotId===slot&&e.exerciseId===identity.exerciseId);
        if(baseline?.phase!=='strength_accumulation'||baseline.status!=='completed'||baseline.audit?.status!=='pass'||
            productive.audit?.status!=='pass'||prior.audit?.status!=='pass'||!row||blockedProtection(baseline,row))
            return fail('VERIFIED_PRE_PEAK_PRODUCTIVE_ACCESSORY_REQUIRED',slot);
        sourceWeek=baseline;sourceSession=candidate;sourceRow=row;
    }
    if(!sourceRow&&evidencePlan.id===plan.id&&decision?.policyVersion==='coach-phase-decision-v1'&&
        decision.fromPhase==='peak'&&decision.nextPhase===week.phase&&decision.sourceWeekId===prior.id&&
        eq(decision.evidenceWeekIds,[productive.id,prior.id])&&
        sourceSession&&!sourceSession.exercises.some(e=>e.slotId===slot)&&
        !(workspace.coachingReceipts??[]).some(r=>r.planId===plan.id&&r.weekId===productive.id&&r.dayId===session.dayId&&r.identity?.slotId===slot)){
        const firstPeak=history.findIndex(w=>w.blockId===prior.blockId),baseline=history[firstPeak-1];
        const candidate=baseline?.sessions.find(s=>s.dayId===session.dayId);
        const row=candidate?.exercises.find(e=>e.slotId===slot&&e.exerciseId===identity.exerciseId);
        if(baseline?.status==='completed'&&!['peak','recovery'].includes(baseline.phase)&&
            baseline.audit?.status==='pass'&&productive.audit?.status==='pass'&&prior.audit?.status==='pass'&&row&&
            !baseline.protectedSlotIds.includes(slot)){
            sourceWeek=baseline;sourceSession=candidate;sourceRow=row;
        }
    }
    const ordinary=e=>e&&!e.prescription.strengthScheme&&!e.prescription.straightCurve&&
        !e.prescription.percentageProtocol&&!e.prescription.legacyPercentageReference&&
        !e.prescription.advancedTechnique&&!e.prescription.legacyEffortProfile&&
        !userOwned(e)&&
        !e.prescription.manualRirRange&&(e.prescription.loadingMode??'external_load')==='external_load'&&
        ['double','dynamic','linear'].includes(e.prescription.progressionMethod);
    const penultimateRow=productive.sessions.find(s=>s.dayId===session.dayId)?.exercises.find(e=>e.slotId===slot&&e.exerciseId===identity.exerciseId);
    if(!ordinary(exercise)||!ordinary(taperRow)||!ordinary(sourceRow)||
        blockedProtection(prior,taperRow)||blockedProtection(productive,penultimateRow)||blockedProtection(week,exercise)||
        sourceRow.prescription.rir>=taperRow.prescription.rir)
        return fail('POST_PEAK_ACCESSORY_REASSESSMENT_REQUIRED',slot);
    const matching=(workspace.coachingReceipts??[]).filter(r=>same(r.identity,identity)&&r.unit===inventory.unit&&
        (!independentExit||r.planId===plan.id)).sort((a,b)=>b.completedAt-a.completedAt);
    const taper=matching[0],sourceMatches=independentExit?matching.filter(r=>r.weekId===sourceWeek.id&&r.dayId===session.dayId):[matching[1]],
        source=sourceMatches[0];
    if(independentExit){
        const custom=catalogSnapshot;
        const exactCatalog=r=>{
            const snap=workspace.finishedWorkouts?.find(w=>w.workoutId===r?.workoutId);
            const ex=snap?.issuance.exercises.filter(x=>same(x.identity,identity));
            return ex?.length===1&&eq(ex[0].customCatalog??null,custom??null);
        };
        if(sourceMatches.length!==1||!source||!taper||source.completedAt>=taper.completedAt||
            matching.some((r,i)=>i>0&&r.completedAt===matching[i-1].completedAt)||
            !exactCatalog(source)||!exactCatalog(taper))
            return fail('VERIFIED_PRE_PEAK_PRODUCTIVE_ACCESSORY_REQUIRED',slot);
    }
    if(!exactReceipt(workspace,evidencePlan,sourceWeek,sourceSession,identity,source,asOf,false))
        return fail('VERIFIED_PRE_TAPER_ACCESSORY_REQUIRED',slot);
    if(!exactReceipt(workspace,evidencePlan,prior,taperSession,identity,taper,asOf,false))
        return fail('POST_PEAK_ACCESSORY_REASSESSMENT_REQUIRED',slot);
    if(restoration?.approved!==true||restoration.recoveryReceiptId!==taper.receiptId||
        restoration.productiveReceiptId!==source.receiptId||independentExit&&Object.keys(restoration).sort().join(',')!=='approved,productiveReceiptId,recoveryReceiptId')
        return fail('POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED',{slotId:slot,
            recoveryReceiptId:taper.receiptId,productiveReceiptId:source.receiptId});
    // Re-use the ordinary boundary authority, including capacity and
    // added-position limits. Exclude the taper from progression evidence;
    // no restoration may exceed the pre-taper verified loading capacity.
    const reviewed=reviewBoundaryLoads({identity,context,inventory,history:[source],asOf,
        loadingMode:p.loadingMode??'external_load',role:p.role});
    if(reviewed.status!=='progression_review')return fail('POST_PEAK_ACCESSORY_LOAD_UNRESOLVED',reviewed);
    return {...reviewed,reason:'RESTORE_PRE_PEAK_ACCESSORY_BASELINE',evidence:{...reviewed.evidence,
        taperReceiptId:taper.receiptId,productiveReceiptId:source.receiptId,
        ...(sourceWeek.id!==productive.id?{prePeakProductiveWeekId:sourceWeek.id}:{} )}};
}


// Same-plan main-lift return after a confirmed terminal peak curve.
// The latest taper is a safety gate, never a new progression baseline.
// A new rep prescription is recalculated from the last productive
// exposure; this is not blanket restoration of the old peak weight.
export function reviewPostPeakStrengthBoundary({workspace,plan,week,session,exercise,identity,
    context,inventory,asOf,restoration,strengthBasis,evidencePlan=plan,priorOverride,productiveOverride}){
    const weeks=planWeekHistory(plan),i=weeks.findIndex(w=>w.id===week.id),
        prior=priorOverride??weeks[i-1],productive=productiveOverride??weeks[i-2],slot=exercise.slotId,p=exercise.prescription;
    if(!p.role?.endsWith('_strength')||['peak','recovery'].includes(week.phase)||week.weekInBlock!==1||
        prior?.phase!=='peak'||(evidencePlan.id===plan.id&&prior.blockId===week.blockId))return null;
    const find=w=>w?.sessions.find(s=>s.dayId===session.dayId);
    const taperSession=find(prior),taperRow=taperSession?.exercises.find(e=>e.slotId===slot&&e.exerciseId===identity.exerciseId);
    const curve=e=>e?.prescription.strengthScheme?.curve??e?.prescription.straightCurve;
    const taperCurve=curve(taperRow);
    const sourceSession=find(productive),sourceRow=sourceSession?.exercises.find(e=>e.slotId===slot&&e.exerciseId===identity.exerciseId);
    const sourceCurve=curve(sourceRow),nextCurve=curve(exercise);
    // Ordinary automatic strength prescriptions also taper effort in the
    // terminal peak week. They have no explicit intensity curve, but the
    // actual adjacent authored prescriptions are still authoritative.
    const genericTaper=!taperCurve&&taperRow?.prescription.role?.endsWith('_strength')&&
        taperRow.prescription.policyVersion==='reference-prescription-v1'&&
        taperRow.prescription.rir>=4;
    if(taperCurve?.stage!=='taper'&&!genericTaper)return null;
    const exposure=c=>c?.exposure??'heavy';
    const ordinary=e=>e&&e.prescription.role?.endsWith('_strength')&&!e.prescription.percentageProtocol&&
        !e.prescription.legacyPercentageReference&&!e.prescription.advancedTechnique&&
        !e.prescription.legacyEffortProfile&&!e.prescription.manualRirRange&&!userOwned(e)&&
        (e.prescription.loadingMode??'external_load')==='external_load';
    if(!ordinary(exercise)||!ordinary(sourceRow)||!ordinary(taperRow)||strengthBasis!==undefined||
        !['double','linear','dynamic','e1rm'].includes(p.progressionMethod)||
        prior.protectedSlotIds.includes(slot)||productive?.protectedSlotIds.includes(slot)||week.protectedSlotIds.includes(slot)||
        productive?.phase!=='peak'||productive.blockId!==prior.blockId||productive.weekInBlock!==prior.weekInBlock-1||
        (genericTaper?(!!sourceCurve||sourceRow.prescription.policyVersion!=='reference-prescription-v1'||
            sourceRow.prescription.rir>=taperRow.prescription.rir||
            (nextCurve&&exposure(nextCurve)!=='heavy')):
            (!sourceCurve||sourceCurve.stage==='taper'||sourceCurve.blockId!==prior.blockId||
            sourceCurve.week!==productive.weekInBlock||sourceCurve.weeks!==taperCurve.weeks||
            taperCurve.blockId!==prior.blockId||taperCurve.week!==prior.weekInBlock||
            exposure(sourceCurve)!==exposure(taperCurve)||(nextCurve&&exposure(nextCurve)!==exposure(sourceCurve))))||
        taperRow.prescription.role!==sourceRow.prescription.role)
        return fail('POST_PEAK_STRENGTH_REASSESSMENT_REQUIRED',slot);
    const matching=(workspace.coachingReceipts??[]).filter(r=>same(r.identity,identity)&&r.unit===inventory.unit)
        .sort((a,b)=>b.completedAt-a.completedAt);
    const [taper,source]=matching;
    if(!exactReceipt(workspace,evidencePlan,productive,sourceSession,identity,source,asOf,false))
        return fail('VERIFIED_PRE_TAPER_STRENGTH_REQUIRED',slot);
    if(!exactReceipt(workspace,evidencePlan,prior,taperSession,identity,taper,asOf,false))
        return fail('POST_PEAK_STRENGTH_REASSESSMENT_REQUIRED',slot);
    if(restoration?.approved!==true||restoration.recoveryReceiptId!==taper.receiptId||
        restoration.productiveReceiptId!==source.receiptId)
        return fail('POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED',{slotId:slot,
            recoveryReceiptId:taper.receiptId,productiveReceiptId:source.receiptId});
    const reviewed=reviewBoundaryLoads({identity,context,scheme:p.strengthScheme,inventory,history:[source],asOf,
        loadingMode:p.loadingMode??'external_load',role:p.role});
    if(reviewed.status!=='progression_review')return fail('POST_PEAK_STRENGTH_LOAD_UNRESOLVED',reviewed);
    return {...reviewed,reason:'RESTORE_PRE_PEAK_STRENGTH_CAPACITY',evidence:{...reviewed.evidence,
        taperReceiptId:taper.receiptId,productiveReceiptId:source.receiptId}};
}


// A distinct cycle with the same exercise/slot/equipment identity can
// otherwise inherit a temporary peak taper as its normal baseline.
// Never invent a slot mapping or rewrite either cycle's history.
export function reviewCrossPlanPeakBoundary(args){
    const {workspace,plan,week,exercise,identity,inventory,restoration}=args;
    const matching=(workspace.coachingReceipts??[]).filter(r=>same(r.identity,identity)&&r.unit===inventory.unit)
        .sort((a,b)=>b.completedAt-a.completedAt);
    const latest=matching[0];
    if(!latest||latest.planId===plan.id)return null;
    const isCurveTaper=(latest.strengthScheme?.curve??latest.progressionContext?.straightCurve)?.stage==='taper';
    const isGenericStrengthTaper=!latest.strengthScheme&&!latest.progressionContext?.straightCurve&&
        exercise.prescription.role?.endsWith('_strength')&&latest.progressionContext?.phase==='peak'&&
        latest.progressionContext.rir>=4;
    const isAccessoryTaper=['hypertrophy_compound','hypertrophy_isolation'].includes(exercise.prescription.role)&&
        latest.progressionContext?.phase==='peak'&&latest.progressionContext.rir>=4;
    if(!isCurveTaper&&!isGenericStrengthTaper&&!isAccessoryTaper)return null;
    const source=workspace.plans.find(p=>p.id===latest.planId);
    if(!source||!validatePlanHistory(source)||!source.calendar||!validateCalendar(source)||
        source.weeks.some(w=>w.status!=='completed')||week.absoluteWeek!==1||week.weekInBlock!==1||
        ['peak','recovery'].includes(week.phase)||matching.some(r=>!Number.isSafeInteger(r.completedAt)||r.completedAt>args.asOf)||
        new Set(matching.map(r=>r.receiptId)).size!==matching.length||
        matching.some((r,i)=>i>0&&r.completedAt===matching[i-1].completedAt))
        return fail('CROSS_PLAN_PEAK_HISTORY_REVIEW_REQUIRED',exercise.slotId);
    const history=planWeekHistory(source),prior=history.at(-1),productive=history.at(-2);
    if(prior?.id!==latest.weekId||prior.phase!=='peak'||productive?.phase!=='peak'||
        productive.blockId!==prior.blockId||productive.weekInBlock!==prior.weekInBlock-1)
        return fail('CROSS_PLAN_PEAK_HISTORY_REVIEW_REQUIRED',exercise.slotId);
    // Receipt IDs alone are not consent to transfer to a different
    // destination or a changed prescription. Bind the review to both
    // plan revisions, the exact destination visit and physical stock.
    const binding={sourcePlanId:source.id,sourcePlanRevision:source.revision,
        destinationPlanId:plan.id,destinationPlanRevision:plan.revision,
        destinationWeekId:week.id,destinationDayId:args.session.dayId,
        destinationContext:structuredClone(args.context),
        destinationScheme:structuredClone(exercise.prescription.strengthScheme??null),
        inventory:structuredClone(inventory)};
    const scoped={...args,evidencePlan:source,
        restoration:Object.entries(binding).every(([k,v])=>eq(restoration?.[k],v))?restoration:undefined};
    const reviewed=isCurveTaper||isGenericStrengthTaper?
        reviewPostPeakStrengthBoundary({...scoped,priorOverride:prior,productiveOverride:productive}):
        reviewPostPeakAccessoryBoundary({...scoped,prior,productive});
    if(!reviewed)return fail('CROSS_PLAN_PEAK_HISTORY_REVIEW_REQUIRED',exercise.slotId);
    if(reviewed.status!=='progression_review'){
        if(reviewed.reason.endsWith('_RESTORATION_APPROVAL_REQUIRED'))
            return {...reviewed,detail:{...reviewed.detail,...binding}};
        return reviewed;
    }
    return {...reviewed,evidence:{...reviewed.evidence,sourcePlanId:source.id,destinationPlanId:plan.id}};
}
