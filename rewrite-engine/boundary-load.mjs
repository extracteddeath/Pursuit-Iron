import {curveExposure} from './strength-intensity-curve.mjs';
import {resolveLoadInventory,loadHundredths,loadAtOrBelow} from './load-inventory.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {validStrengthScheme} from './strength-scheme.mjs';
import {nonComparable} from './load-transition.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0;
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const same=(a,b)=>fields.every(k=>key(a?.[k])&&a[k]===b?.[k]);
const fail=(reason,detail=null)=>({status:'boundary_load_unresolved',reason,detail});
const phase=r=>r?.strengthScheme?.phase??r?.progressionContext?.phase;
function complete(r){
    const context=r?.strengthScheme??r?.progressionContext;
    if(!r||r.verified!==true||r.completed!==true||!key(r.receiptId)||r.shortened||r.temporaryLoad!==undefined||
        !(r.strengthScheme?validStrengthScheme(context):validProgressionContext(context))||
        r.plannedWorkingSets!==context.sets||!Array.isArray(r.sets)||r.sets.length!==context.sets||
        new Set(r.sets.map(s=>s.position)).size!==context.sets)return false;
    return r.sets.every(s=>int(s.position,1,context.sets)&&s.status==='performed'&&!nonComparable(s)&&
        loadHundredths(s.load)!==null&&int(s.reps,1,30)&&int(s.rir,0,10)&&s.reps+s.rir<=30&&
        (!r.strengthScheme||s.strengthSetKind===context.rows[s.position-1].kind));
}
// The athlete finished the workout but logged only some sets of this lift
// (the rest skipped, none for pain or with a technique or comparability
// flag). Those logged sets are real load evidence: a changed prescription
// starts from them without an increase, instead of asking for a weight.
function partial(r){
    const context=r?.progressionContext;
    if(!r||r.strengthScheme||r.verified!==true||r.completed!==true||!key(r.receiptId)||r.shortened||r.temporaryLoad!==undefined||
        !validProgressionContext(context)||r.plannedWorkingSets!==context.sets||!Array.isArray(r.sets)||r.sets.length!==context.sets||
        new Set(r.sets.map(s=>s.position)).size!==context.sets||!r.sets.every(s=>int(s.position,1,context.sets)))return false;
    const done=r.sets.filter(s=>s.status==='performed');
    return done.length>0&&done.length<context.sets&&
        r.sets.every(s=>s.status==='performed'||s.status==='skipped'&&!s.pain&&!s.techniqueBreakdown)&&
        done.every(s=>!nonComparable(s)&&loadHundredths(s.load)!==null&&loadHundredths(s.load)>0&&
            int(s.reps,1,30)&&int(s.rir,0,10)&&s.reps+s.rir<=30);
}
const capacity=s=>loadHundredths(s.load)*(30+s.reps+s.rir);
const intensityRank={foundation:0,hypertrophy_accumulation:1,mixed_accumulation:2,
    strength_accumulation:3,intensification:4,peak:5};
const firstPrescription=r=>r.strengthScheme?.rows[0]??r.progressionContext;
function eligibleIntensification(source,destination,rows,role,loadingMode,scheme,context){
    const prior=firstPrescription(source),from=intensityRank[phase(source)],to=intensityRank[destination];
    const previousCurve=source.strengthScheme?.curve??source.progressionContext?.straightCurve,
        nextCurve=scheme?.curve??context?.straightCurve;
    const adjacentCurve=!!previousCurve&&!!nextCurve&&phase(source)===destination&&
        previousCurve.blockId===nextCurve.blockId&&previousCurve.weeks===nextCurve.weeks&&
        nextCurve.week===previousCurve.week+1&&nextCurve.stage!=='taper'&&
        curveExposure(previousCurve)===curveExposure(nextCurve);
    const secondaryEligible=role==='secondary_strength'&&!!nextCurve&&curveExposure(nextCurve)!=='heavy'&&
        !!previousCurve&&curveExposure(previousCurve)===curveExposure(nextCurve);
    if((role!=='primary_strength'&&!secondaryEligible)||
        (previousCurve&&nextCurve&&curveExposure(previousCurve)!==curveExposure(nextCurve))||loadingMode!=='external_load'||!['strength_accumulation','intensification','peak'].includes(destination)||
        !Number.isInteger(from)||(!adjacentCurve&&to<=from)||rows[0].reps[0]>prior.reps[0]||
        rows[0].reps[0]+rows[0].rir>=prior.reps[0]+prior.rir||nextCurve?.stage==='taper')return false;
    // Only reliable low/moderate-rep observations at intended effort
    // can support an intensity increase. Every prior position must qualify.
    return source.sets.every(s=>{
        const p=source.strengthScheme?.rows[s.position-1]??source.progressionContext;
        return s.reps>=p.reps[0]&&s.rir>=p.rir&&s.reps<=10&&s.rir<=4&&s.reps+s.rir<=12;
    });
}

// A changed prescription starts with conservative, equipment-realizable
// loading, not an earned increment. New positions use the weakest prior
// working set. Recovery is a temporary lighter exposure, never a basis
// for productive progression. No extrapolation across equipment identity.
export function reviewBoundaryLoads({identity,context,scheme,inventory,history,asOf,restoration,loadingMode='external_load',role}={}){
    if(!(scheme?validStrengthScheme(scheme):validProgressionContext(context))||
        !Array.isArray(history)||history.length>10000||!int(asOf,1,Number.MAX_SAFE_INTEGER)||
        !['external_load','bodyweight'].includes(loadingMode))return fail('INVALID_BOUNDARY_REQUEST');
    const stock=resolveLoadInventory(inventory);
    if(stock.status!=='inventory_ready')return fail(stock.reason);
    const matches=history.filter(r=>same(r?.identity,identity)&&r.unit===stock.unit);
    if(matches.some(r=>!int(r.completedAt,1,asOf)))return fail('INVALID_BOUNDARY_HISTORY_TIME');
    matches.sort((a,b)=>b.completedAt-a.completedAt);
    const latest=matches[0],destination=scheme?.phase??context.phase;
    const incomplete=!!latest&&!scheme&&!complete(latest)&&partial(latest)&&
        destination!=='recovery'&&phase(latest)!=='recovery';
    if(!latest||!complete(latest)&&!incomplete||matches.some((r,i)=>i&&r.completedAt===matches[i-1].completedAt))
        return fail('COMPLETE_BOUNDARY_EXPOSURE_REQUIRED');
    let source=latest,reason=incomplete?'INCOMPLETE_EXPOSURE_HOLD':'CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD';
    if(incomplete){
        if(JSON.stringify(latest.progressionContext)===JSON.stringify(context))return fail('UNCHANGED_PRESCRIPTION_USE_PROGRESSION');
    }else if(destination==='recovery'){
        if(scheme||context.rir<4)return fail('RECOVERY_PRESCRIPTION_NOT_SUPPORTED');
        reason=phase(latest)==='recovery'?'RECOVERY_HOLD_VERIFIED_LOAD':'RECOVERY_TEMPORARY_LOAD';
    }else if(phase(latest)==='recovery'){
        source=matches.find(r=>phase(r)!=='recovery');
        if(!complete(source)||restoration?.approved!==true||restoration.recoveryReceiptId!==latest.receiptId||
            restoration.productiveReceiptId!==source.receiptId||latest.sets.some(s=>
                s.reps<latest.progressionContext.reps[0]||s.rir<latest.progressionContext.rir))
            return fail('REVIEWED_PRODUCTIVE_RESTORATION_REQUIRED');
        reason='RESTORE_PRODUCTIVE_BOUNDARY_LOAD';
    }else{
        const prior=latest.strengthScheme??latest.progressionContext;
        if(JSON.stringify(prior)===JSON.stringify(scheme??context))
            return fail('UNCHANGED_PRESCRIPTION_USE_PROGRESSION');
    }
    const observed=source.sets.filter(s=>s.status==='performed').sort((a,b)=>a.position-b.position);
    const weakest=observed.reduce((a,b)=>capacity(a)<=capacity(b)?a:b);
    const rows=scheme?scheme.rows:Array.from({length:context.sets},(_,i)=>({position:i+1,reps:context.reps,rir:context.rir}));
    // Bodyweight work has no lighter load to fall back to. When the last
    // exposure fell short of the new target's reps plus reserve, hold the
    // prescription at bodyweight and earn nothing: the lifter's reported
    // effort in the workout is the adjustment.
    const bodyweightShort=loadingMode==='bodyweight'&&
        rows.some((r,i)=>(observed[i]??weakest).reps+(observed[i]??weakest).rir<r.reps[0]+r.rir);
    const eligible=!bodyweightShort&&!incomplete&&source===latest&&eligibleIntensification(source,destination,rows,role,loadingMode,scheme,context);
    // A complete lift within a shortened or interrupted session is still
    // real performance, but not comparable evidence for increasing phase
    // intensity. Use the ordinary conservative capacity bounds instead.
    const intensityHold=eligible?(source.clockInterruptedExposure===true?'CLOCK_INTERRUPTED_EXPOSURE':
        source.timeLimitedSession===true?'TIME_LIMITED_SESSION':
        source.temporarySession===true||source.interruptionReturn?'TEMPORARY_EXPOSURE':null):null;
    const intensifying=eligible&&!intensityHold;
    const taper=(scheme?.curve??context?.straightCurve)?.stage==='taper';
    // For a forward phase, prescribe an explicit lower-rep top target,
    // not merely a wider band whose upper endpoint is assumed achieved.
    // Aim near the previous effort-adjusted capacity at that rep target.
    // Straight sets use the weakest comparable exposure; top/backoff
    // retains separate backoff rep targets and capacity constraints.
    const referenceReps=scheme?observed[0].reps:Math.min(...observed.map(r=>r.reps));
    const curve=scheme?.curve??context?.straightCurve;
    if(curve&&role!=='primary_strength'&&!(role==='secondary_strength'&&curveExposure(curve)!=='heavy'))
        return fail('STRENGTH_CURVE_ROLE_MISMATCH');
    const targetReps=rows.map((r,i)=>intensifying&&(!scheme||i===0)?
        Math.max(r.reps[0],Math.min(r.reps[1],referenceReps-1)):r.reps[0]);
    const caps=rows.map((r,i)=>{
        const previous=observed[i]??weakest;
        const base=loadHundredths(previous.load);
        const ceiling=Math.floor(capacity(previous)/(30+targetReps[i]+r.rir));
        // In a larger session use the weakest verified capacity even for
        // existing positions. Recovery is deliberately <=80% of actual.
        // At a verified forward phase boundary allow up to 10% greater
        // load per existing position. Additional positions cannot earn a
        // load increase; their capacity is anchored to the weakest set.
        const limit=intensifying&&i<observed.length?Math.floor(base*1100/1000):base;
        return Math.min(limit,ceiling,rows.length>observed.length?Math.floor(capacity(weakest)/(30+targetReps[i]+r.rir)):limit,
            destination==='recovery'&&phase(source)!=='recovery'?Math.floor(base*800/1000):taper?Math.floor(base*950/1000):limit);
    });
    // A bodyweight prescription stays at bodyweight. Weight the lifter added
    // on their own is extra effort, not a load the plan takes over: the next
    // exposure holds at bodyweight, and its reported effort adjusts it.
    if(loadingMode==='bodyweight'&&(stock.loads.length!==1||stock.loads[0]!==0))
        return fail('BODYWEIGHT_BOUNDARY_CAPACITY_REVIEW_REQUIRED');
    let selected;
    if(scheme){
        // Search actual stock, including downward rounding of backoffs.
        // Inverting a continuous 90% ratio first would incorrectly lower
        // 225 to 220 when 225 * .9 already snaps to a permitted 200.
        let lo=0,hi=stock.loads.length-1,top=null;
        while(lo<=hi){
            const mid=Math.floor((lo+hi)/2),candidate=stock.loads[mid];
            const backoff=loadAtOrBelow(stock.loads,Math.floor(candidate*900/1000));
            if(candidate<=caps[0]&&(backoff===null||caps.slice(1).every(n=>backoff<=n))){
                top=candidate;lo=mid+1;
            }else hi=mid-1;
        }
        selected=rows.map((r,i)=>i===0?top:top===null?null:loadAtOrBelow(stock.loads,Math.floor(top*r.loadPermille/1000)));
        if(selected.slice(1).some(n=>n>=top))return fail('BOUNDARY_BACKOFF_UNAVAILABLE');
    }else if(context.method==='dynamic'){
        selected=caps.map(n=>loadAtOrBelow(stock.loads,n));
    }else{
        selected=rows.map(()=>loadAtOrBelow(stock.loads,Math.min(...caps)));
    }
    // An easy week never waits for a weight the gym doesn't have: with nothing
    // light enough, it takes the lightest there is, never above the last one lifted.
    const easy=destination==='recovery'&&loadingMode!=='bodyweight'&&!scheme;
    if(easy){
        const lightest=stock.loads.find(n=>n>0)??null;
        selected=selected.map((n,i)=>n>0?n:lightest!==null&&lightest<=loadHundredths((observed[i]??weakest).load)?lightest:null);
    }
    const minimums=rows.map((_,i)=>loadingMode==='bodyweight'?0:
        Math.ceil(loadHundredths((observed[i]??weakest).load)*(destination==='recovery'?50:70)/100));
    const blocked=selected.findIndex((n,i)=>n===null||!easy&&n>caps[i]||(loadingMode==='bodyweight'?n!==0:n<=0)||!easy&&n<minimums[i]);
    if(blocked!==-1){
        // A straight prescription requires one load that satisfies every
        // position, not merely the first failing position's capacity.
        // Keep the precise positional evidence and disclose the shared
        // intersection separately; an empty intersection cannot be fixed
        // by registering an additional weight.
        const ceiling=caps[blocked],shared=!scheme&&context.method!=='dynamic'?
            {minimum:Math.max(...minimums),ceiling:Math.min(...caps)}:null;
        const sharedLimits=shared?{...shared,stockBelow:loadAtOrBelow(stock.loads,shared.ceiling),
            stockAbove:stock.loads.find(n=>n>shared.ceiling)??null}:null;
        return fail('BOUNDARY_LOAD_REQUIRES_CALIBRATION',{caps,position:blocked+1,unit:stock.unit,
            minimum:minimums[blocked],ceiling,stockBelow:loadAtOrBelow(stock.loads,ceiling),
            stockAbove:stock.loads.find(n=>n>ceiling)??null,
            ...(sharedLimits?{sharedLimits}:{}),...(scheme?{linkedTopBackoff:true}:{})});
    }
    if(taper)reason='PEAK_TAPER_REDUCED_DEMAND';
    else if(intensifying)reason=selected[0]>loadHundredths(observed[0].load)?
        'PHASE_INTENSITY_INCREASE':'PHASE_INTENSITY_HOLD';
    else if(context?.straightCurve&&selected.some((n,i)=>n<loadHundredths((observed[i]??weakest).load)))
        reason='STRENGTH_CURVE_CAPACITY_REDUCTION';
    return {status:'progression_review',reason,referenceId:source.receiptId,mayAutoApply:false,
        evidence:{policyVersion:'boundary-load-v3',sourcePhase:phase(source),destination,
            intensificationEligible:intensifying,...(intensityHold?{intensityHold}:{}),...(bodyweightShort?{bodyweightBelowTarget:true}:{}),taper:!!taper,priorFirstLoad:observed[0].load,selectedFirstLoad:selected[0]/100,
            priorEstimated1RM:capacity(observed[0])/3000,
            targetEstimatedDemand:selected[0]*(30+targetReps[0]+rows[0].rir)/3000,
            targetReps:targetReps[0],
            ...(source!==latest?{recoveryReceiptId:latest.receiptId}:{})},
        targets:rows.map((r,i)=>({position:i+1,load:selected[i]/100,unit:stock.unit,reps:targetReps[i],rir:r.rir,
            ...(scheme?{repRange:[...r.reps],strengthSetKind:r.kind}:{})}))};
}


// Separate re-entry calibration, not a relaxation of productive restoration.
// The normal 70%-of-productive-load band still refuses. When that band has
// no realizable stock, use two clean, replay-verified source exposures to
// construct a new conservative working prescription. No increase over
// either source's capacity or the latest recovery load is permitted.
export function reviewProductiveReentryCalibration(request={}){
    const {identity,context,scheme,inventory,history,asOf,restoration,loadingMode='external_load',role}=request;
    if(scheme||loadingMode!=='external_load'||!['hypertrophy_compound','hypertrophy_isolation'].includes(role)||
        !validProgressionContext(context)||context.phase!=='hypertrophy_accumulation'||
        !['double','dynamic'].includes(context.method)||context.straightCurve||
        !Array.isArray(history)||restoration?.approved!==true)return fail('PRODUCTIVE_REENTRY_CALIBRATION_SCOPE_REQUIRED');
    const normal=reviewBoundaryLoads({...request,restoration:{approved:true,recoveryReceiptId:restoration.recoveryReceiptId,
        productiveReceiptId:restoration.productiveReceiptId}});
    if(normal.reason!=='BOUNDARY_LOAD_REQUIRES_CALIBRATION')return fail('PRODUCTIVE_REENTRY_CALIBRATION_NOT_REQUIRED',normal);
    const stock=resolveLoadInventory(inventory);
    if(stock.status!=='inventory_ready')return fail(stock.reason);
    const matches=history.filter(r=>same(r?.identity,identity)&&r.unit===stock.unit).sort((a,b)=>b.completedAt-a.completedAt);
    const recovery=matches[0],productive=matches.find(r=>phase(r)!=='recovery');
    const clean=r=>complete(r)&&!r.timeLimitedSession&&!r.temporarySession&&!r.interruptionReturn&&
        !r.clockInterruptedExposure&&!r.mixedEquipment&&!r.manualEffort&&!r.strengthScheme&&!r.percentageProtocol;
    if(!clean(recovery)||!clean(productive)||phase(recovery)!=='recovery'||phase(productive)!=='hypertrophy_accumulation'||
        recovery.receiptId!==restoration.recoveryReceiptId||productive.receiptId!==restoration.productiveReceiptId||
        recovery.completedAt<=productive.completedAt||!int(recovery.completedAt,1,asOf)||
        recovery.sets.some(r=>r.reps<recovery.progressionContext.reps[0]||r.rir<recovery.progressionContext.rir))
        return fail('PRODUCTIVE_REENTRY_CALIBRATION_EVIDENCE_REQUIRED');
    const observed=[...recovery.sets].sort((a,b)=>a.position-b.position);
    const weakest=observed.reduce((a,b)=>capacity(a)<=capacity(b)?a:b);
    const reps=context.reps[0],rir=context.rir;
    // The recovery reference can only LOWER the already-computed productive
    // capacity ceiling. Its 70% load floor applies to this new calibration
    // reference, never retroactively to normal productive progression.
    const limits=Array.from({length:context.sets},(_,i)=>{
        const previous=observed[i]??weakest,base=loadHundredths(previous.load);
        return {position:i+1,minimum:Math.ceil(base*70/100),ceiling:Math.min(normal.detail.caps[i],base,
            Math.floor(capacity(previous)/(30+reps+rir)),
            Math.floor(capacity(weakest)/(30+reps+rir)))};
    });
    const loads=context.method==='dynamic'?limits.map(t=>loadAtOrBelow(stock.loads,t.ceiling)):
        limits.map(()=>loadAtOrBelow(stock.loads,Math.min(...limits.map(t=>t.ceiling))));
    if(loads.some((n,i)=>n===null||n<=0||n<limits[i].minimum||n>limits[i].ceiling))
        return fail('PRODUCTIVE_REENTRY_CALIBRATION_NO_SAFE_STOCK',{unit:stock.unit,limits,normalBoundary:normal.detail});
    const targets=loads.map((n,i)=>({position:i+1,load:n/100,unit:stock.unit,reps,rir}));
    const calibration={policyVersion:'productive-reentry-calibration-v1',productiveReceiptId:productive.receiptId,
        recoveryReceiptId:recovery.receiptId,identity:structuredClone(identity),context:structuredClone(context),
        inventory:structuredClone(inventory),normalBoundary:structuredClone(normal.detail),limits,targets:structuredClone(targets)};
    return {status:'progression_review',reason:'REVIEWED_PRODUCTIVE_REENTRY_CALIBRATION',referenceId:productive.receiptId,
        mayAutoApply:false,evidence:{...calibration,noEarnedIncrease:true},calibration,targets};
}


// No invented recovery exposure: a deliberately omitted isolation visit
// starts from its real last productive receipt, at a conservative recovery-
// style ceiling. The exact omission authority is validated by scheduled
// issuance before this pure calculation can become an approved workout.
export function reviewOmittedProductiveCalibration({identity,context,inventory,productive,asOf,omission}={}){
    const stock=resolveLoadInventory(inventory);
    if(stock.status!=='inventory_ready'||!validProgressionContext(context)||
        context.phase!=='hypertrophy_accumulation'||!['double','dynamic'].includes(context.method)||context.straightCurve||
        !complete(productive)||phase(productive)!==context.phase||!same(productive.identity,identity)||
        productive.unit!==stock.unit||!int(productive.completedAt,1,asOf)||
        productive.timeLimitedSession||productive.temporarySession||productive.interruptionReturn||productive.clockInterruptedExposure||
        productive.mixedEquipment||productive.manualEffort||productive.strengthScheme||productive.percentageProtocol||
        JSON.stringify(productive.progressionContext)!==JSON.stringify(context)||
        !omission||omission.slotId!==identity.slotId||omission.exerciseId!==identity.exerciseId||omission.productiveSets!==context.sets)
        return fail('OMITTED_PRODUCTIVE_CALIBRATION_EVIDENCE_REQUIRED');
    const observed=[...productive.sets].sort((a,b)=>a.position-b.position);
    const weakest=observed.reduce((a,b)=>capacity(a)<=capacity(b)?a:b);
    const reps=context.reps[0],rir=context.rir;
    const limits=observed.map((previous,i)=>({
        position:i+1,minimum:Math.ceil(loadHundredths(previous.load)*50/100),
        ceiling:Math.min(Math.floor(loadHundredths(previous.load)*80/100),
            Math.floor(capacity(previous)/(30+reps+rir)),Math.floor(capacity(weakest)/(30+reps+rir)))
    }));
    const loads=context.method==='dynamic'?limits.map(t=>loadAtOrBelow(stock.loads,t.ceiling)):
        limits.map(()=>loadAtOrBelow(stock.loads,Math.min(...limits.map(t=>t.ceiling))));
    if(loads.some((n,i)=>n===null||n<=0||n<limits[i].minimum||n>limits[i].ceiling))
        return fail('OMITTED_PRODUCTIVE_CALIBRATION_NO_SAFE_STOCK',{unit:stock.unit,limits});
    const targets=loads.map((n,i)=>({position:i+1,load:n/100,unit:stock.unit,reps,rir}));
    const calibration={policyVersion:'omitted-productive-calibration-v1',productiveReceiptId:productive.receiptId,
        identity:structuredClone(identity),context:structuredClone(context),inventory:structuredClone(inventory),
        omission:structuredClone(omission),limits,targets:structuredClone(targets)};
    return {status:'progression_review',reason:'REVIEWED_OMITTED_PRODUCTIVE_CALIBRATION',referenceId:productive.receiptId,
        mayAutoApply:false,evidence:{...calibration,noRecoveryReceipt:true,noEarnedIncrease:true},calibration,targets};
}
