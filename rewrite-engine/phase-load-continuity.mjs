import {validStrengthCurve} from './strength-intensity-curve.mjs';
import {validRepFlex} from './rep-flex.mjs';
import {loadHundredths} from './load-inventory.mjs';
import {nonComparable} from './load-transition.mjs';

const phases=new Set(['foundation','hypertrophy_accumulation','mixed_accumulation',
    'strength_accumulation','intensification','peak','maintenance','recovery']);
const methods=new Set(['double','dynamic','linear','ladder','e1rm']);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
export function validProgressionContext(c){
    return !!c&&validRepFlex(c)&&phases.has(c.phase)&&methods.has(c.method)&&int(c.sets,1,20)&&
        Array.isArray(c.reps)&&c.reps.length===2&&int(c.reps[0],1,100)&&int(c.reps[1],c.reps[0],100)&&
        int(c.rir,0,10)&&(c.straightCurve===undefined||
            (validStrengthCurve(c.straightCurve,c.phase)&&['double','linear'].includes(c.method)&&
                c.reps[0]===c.straightCurve.topReps&&c.reps[1]===c.straightCurve.topReps&&
                c.rir===c.straightCurve.topRir&&c.repFlex===undefined));
}
const equal=(a,b)=>a.phase===b.phase&&a.method===b.method&&a.sets===b.sets&&
    a.reps[0]===b.reps[0]&&a.reps[1]===b.reps[1]&&a.rir===b.rir&&
    (a.repFlex?.min??null)===(b.repFlex?.min??null)&&
    (a.repFlex?.max??null)===(b.repFlex?.max??null)&&
    (a.repFlex?.policyVersion??null)===(b.repFlex?.policyVersion??null);
const fail=reason=>({status:'progression_unresolved',reason,targets:null});
function verified(r){
    return r?.verified===true&&r.completed===true&&key(r.receiptId)&&validProgressionContext(r.progressionContext)&&
        r.plannedWorkingSets===r.progressionContext.sets&&Array.isArray(r.sets)&&
        r.sets.length===r.plannedWorkingSets&&new Set(r.sets.map(s=>s.position)).size===r.sets.length&&
        r.sets.every(s=>int(s.position,1,r.plannedWorkingSets)&&
            ['performed','skipped'].includes(s.status)&&(s.status==='skipped'||
                (loadHundredths(s.load)!==null&&int(s.reps,1,100)&&(s.rir===null||int(s.rir,0,10)))));
}
// null means ordinary progression may proceed. Legacy untyped receipts
// retain isolated compatibility behavior until migrated; a typed stream
// never falls back to an untyped or wrong-phase history automatically.
export function reviewPhaseLoadContinuity(request,matching,inventory){
    const current=request.progressionContext,latest=matching[0];
    if(current===undefined&&!matching.some(r=>r.progressionContext!==undefined))return null;
    if(!validProgressionContext(current)||!equal(current,{...request.prescription,phase:current.phase})||
        JSON.stringify(current.straightCurve??null)!==JSON.stringify(request.prescription.straightCurve??null))
        return fail('CURRENT_PROGRESSION_CONTEXT_REQUIRED');
    if(!latest)return current.straightCurve?.stage==='taper'?fail('TAPER_REQUIRES_PRODUCTIVE_HISTORY'):null;
    if(!verified(latest))return fail('VERIFIED_PRESCRIPTION_CONTEXT_REQUIRED');
    if(current.phase==='recovery')return fail('APPROVED_RECOVERY_LOAD_REQUIRED');
    let source=latest,reason='PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD';
    if(latest.progressionContext.phase==='recovery'){
        const approval=request.restoration;
        source=matching.find(r=>r.progressionContext?.phase!=='recovery');
        if(!approval||approval.approved!==true||approval.recoveryReceiptId!==latest.receiptId||
            approval.productiveReceiptId!==source?.receiptId||!verified(source)||
            latest.sets.some(s=>s.status!=='performed'||nonComparable(s)||s.rir===null||
                s.reps<latest.progressionContext.reps[0]||s.rir<latest.progressionContext.rir))
            return fail('REVIEWED_PRODUCTIVE_RESTORATION_REQUIRED');
        reason='RESTORE_VERIFIED_PRODUCTIVE_LOAD';
    }else if(current.straightCurve){
        const old=latest.progressionContext.straightCurve,next=current.straightCurve;
        if(!old||old.blockId!==next.blockId||old.weeks!==next.weeks||next.week!==old.week+1||old.exposure!==next.exposure||
            next.stage==='taper'||!equal(current,latest.progressionContext)||
            latest.sets.some(s=>s.status==='performed'&&s.rir!==null&&s.rir<current.rir))
            return fail('CHANGED_STRENGTH_CURVE_REVIEW_REQUIRED');
        return null;
    }else if(equal(current,latest.progressionContext)&&!latest.progressionContext.straightCurve)return null;
    // A shortened ordinary accessory visit can support a changed, no
    // greater dose at the same load if the actual sets support the new
    // minimum demand. Omitted targets constrain intent, never capacity.
    // Dynamic continuation is restricted to retained performed positions.
    // Never borrow positions, extrapolate additional volume, cross phase
    // or enter recovery/strength-specialized prescriptions.
    if(source===latest&&source.shortened===true){
        const prior=source.progressionContext,observed=source.sets.filter(s=>s.status==='performed'),
            omitted=source.sets.filter(s=>s.status==='skipped');
        const supportedPhase=['foundation','hypertrophy_accumulation','mixed_accumulation','maintenance'];
        if(!supportedPhase.includes(current.phase)||current.phase!==prior.phase||
            current.method!==prior.method||!['double','dynamic','linear','ladder'].includes(current.method)||
            current.straightCurve||prior.straightCurve||current.sets>prior.sets||observed.length<2||!omitted.length||
            source.temporarySession||source.temporaryLoad!==undefined||source.percentageProtocol||source.strengthScheme||
            source.mixedEquipment||source.interruptionReturn||source.manualEffort)
            return fail('SHORT_EXPOSURE_CHANGED_CONTEXT_REVIEW_REQUIRED');
        const demand=current.reps[0]+current.rir;
        if(request.loadingMode==='bodyweight'){
            // A zero-added-load ladder may retain only actual completed
            // positions. An omitted bodyweight target is intent, not a
            // measured capacity or authority for additional repetitions.
            const retained=Array.from({length:current.sets},(_,i)=>observed.find(s=>s.position===i+1));
            if(current.method!=='ladder'||inventory.loads.length!==1||inventory.loads[0]!==0||
                current.sets<2||retained.some(s=>!s)||source.clockInterruptedExposure||source.legacyPercentage||
                observed.some(s=>loadHundredths(s.load)!==0||nonComparable(s)||s.recordIneligible||s.rir===null||
                    s.reps+s.rir>30||s.reps<prior.reps[0]||s.rir<prior.rir||s.reps+s.rir<demand)||
                omitted.some(s=>s.omissionReason!=='TIME_LIMIT'||loadHundredths(s.issuedLoad)!==0||
                    !int(s.issuedReps,prior.reps[0],prior.reps[1])))
                return fail('SHORT_EXPOSURE_CHANGED_CAPACITY_REVIEW_REQUIRED');
            return {status:'progression_review',reason:'SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD',referenceId:source.receiptId,
                targets:retained.map(s=>({position:s.position,load:0,unit:inventory.unit,reps:current.reps[0],rir:current.rir})),
                evidence:{previousContext:structuredClone(prior),currentContext:structuredClone(current),
                    observedPositions:observed.map(s=>s.position),omittedPositions:omitted.map(s=>s.position),
                    zeroAddedLoadRetainedPositions:true},mayAutoApply:false};
        }
        if(current.method==='dynamic'){
            // A reduced positional prescription may reuse each retained
            // actual independently. No omitted position can establish
            // a baseline, even if its issued target was well formed.
            const retained=Array.from({length:current.sets},(_,i)=>observed.find(s=>s.position===i+1));
            if(retained.some(s=>!s))return fail('SHORT_EXPOSURE_CHANGED_POSITION_REVIEW_REQUIRED');
            if(observed.some(s=>nonComparable(s)||s.recordIneligible||s.rir===null||
                s.reps+s.rir>30||s.reps<prior.reps[0]||s.rir<prior.rir)||
                retained.some(s=>s.load<=0||!inventory.loads.includes(loadHundredths(s.load))||s.reps+s.rir<demand)||
                omitted.some(s=>s.omissionReason!=='TIME_LIMIT'||!loadHundredths(s.issuedLoad)||
                    !int(s.issuedReps,prior.reps[0],prior.reps[1])))
                return fail('SHORT_EXPOSURE_CHANGED_CAPACITY_REVIEW_REQUIRED');
            return {status:'progression_review',reason:'SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD',referenceId:source.receiptId,
                targets:retained.map(s=>({position:s.position,load:s.load,unit:inventory.unit,reps:current.reps[0],rir:current.rir})),
                evidence:{previousContext:structuredClone(prior),currentContext:structuredClone(current),
                    observedPositions:observed.map(s=>s.position),omittedPositions:omitted.map(s=>s.position)},mayAutoApply:false};
        }
        const loads=observed.map(s=>loadHundredths(s.load)),baseline=loads[0];
        if(baseline===null||baseline<=0||!inventory.loads.includes(baseline)||loads.some(n=>n!==baseline)||
            observed.some(s=>nonComparable(s)||s.recordIneligible||s.rir===null||
                s.reps+s.rir>30||s.reps+s.rir<demand||s.reps<prior.reps[0]||s.rir<prior.rir)||
            omitted.some(s=>s.omissionReason!=='TIME_LIMIT'||loadHundredths(s.issuedLoad)!==baseline||
                !int(s.issuedReps,prior.reps[0],prior.reps[1])||s.issuedReps+prior.rir<demand))
            return fail('SHORT_EXPOSURE_CHANGED_CAPACITY_REVIEW_REQUIRED');
        return {status:'progression_review',reason:'SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD',referenceId:source.receiptId,
            targets:Array.from({length:current.sets},(_,i)=>({position:i+1,load:baseline/100,unit:inventory.unit,
                reps:current.reps[0],rir:current.rir})),
            evidence:{previousContext:structuredClone(prior),currentContext:structuredClone(current),
                observedPositions:observed.map(s=>s.position),omittedPositions:omitted.map(s=>s.position)},mayAutoApply:false};
    }
    // A fully completed productive exposure can support a smaller ordinary
    // dose without a fresh calibration. Preserve only exact registered
    // loads, never infer capacity from fewer sets or award an increment.
    // Increasing the dose and changing methods/phases remain separate reviews.
    if(source===latest&&current.sets<source.plannedWorkingSets&&current.sets>=2&&
        current.phase===source.progressionContext.phase&&
        ['foundation','hypertrophy_accumulation','mixed_accumulation','maintenance'].includes(current.phase)&&
        current.method===source.progressionContext.method&&['double','dynamic','linear','ladder'].includes(current.method)&&
        (request.loadingMode==='external_load'||request.loadingMode==='bodyweight'&&current.method==='ladder'&&
            inventory.loads.length===1&&inventory.loads[0]===0)&&!current.straightCurve&&!source.progressionContext.straightCurve){
        const prior=source.progressionContext,ordered=[...source.sets].sort((a,b)=>a.position-b.position);
        const loads=ordered.map(s=>loadHundredths(s.load));
        // Some sets were left out and the rest were done: there is nothing
        // adverse to review. The boundary review holds what was lifted.
        if(ordered.some(s=>s.status==='skipped')&&ordered.some(s=>s.status==='performed'))return fail('CHANGED_PRESCRIPTION_CALIBRATION_REQUIRED');
        if(source.shortened||source.temporarySession||source.temporaryLoad!==undefined||
            source.percentageProtocol||source.strengthScheme||source.legacyPercentage||source.mixedEquipment||
            source.interruptionReturn||source.manualEffort||source.clockInterruptedExposure||
            ordered.some((s,i)=>s.status!=='performed'||nonComparable(s)||s.recordIneligible||
                s.rir===null||s.reps+s.rir>30||
                request.loadingMode!=='bodyweight'&&(s.reps<prior.reps[0]||s.rir<prior.rir)||
                loads[i]===null||(request.loadingMode==='bodyweight'?loads[i]!==0:loads[i]<=0)||
                !inventory.loads.includes(loads[i]))||
            (current.method!=='dynamic'&&new Set(loads).size!==1))
            return {...fail('FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED'),detail:{receiptId:source.receiptId,
                prior:structuredClone(prior),current:structuredClone(current),actuals:ordered.map(s=>({position:s.position,status:s.status,load:s.load,reps:s.reps,rir:s.rir})),
                timeLimited:!!source.timeLimitedSession,temporary:!!source.temporarySession,clockInterrupted:!!source.clockInterruptedExposure}};
        // A clean complete source may require a lower weight for a harder
        // rep/effort demand. Distinguish capacity from adverse evidence;
        // only this reason can enter the bounded scheduled transfer.
        // Bodyweight has no lighter load: hold it and let the lifter's
        // reported effort carry the shortfall.
        const below=ordered.some(s=>s.reps+s.rir<current.reps[0]+current.rir||s.reps<prior.reps[0]||s.rir<prior.rir);
        if(below&&request.loadingMode!=='bodyweight')
            return fail(source.timeLimitedSession?'FULL_EXPOSURE_REDUCED_DOSE_REVIEW_REQUIRED':'FULL_EXPOSURE_REDUCED_DOSE_CAPACITY_TRANSFER_REQUIRED');
        // A fully performed visit within a shortened session has exact
        // positional actuals. Hold only those observed registered loads
        // at a smaller dose; never use omitted sibling work to infer
        // capacity or authorize a harder-demand transfer.
        return {status:'progression_review',reason,referenceId:source.receiptId,
            targets:loads.slice(0,current.sets).map((load,i)=>({position:i+1,load:load/100,
                unit:inventory.unit,reps:current.reps[0],rir:current.rir})),
            evidence:{previousContext:structuredClone(prior),currentContext:structuredClone(current),
                ...(source.timeLimitedSession?{completeVisitInTimeLimitedSession:true}:{}),
                ...(below?{bodyweightBelowTarget:true}:{})},mayAutoApply:false};
    }
    // Leaving a strength curve is a prescription boundary even when the
    // last week's numerical targets match the new ordinary prescription.
    // Reuse verified capacity, not an earned ordinary increment.
    if(current.method==='e1rm'||current.method!==source.progressionContext.method||
        current.sets!==source.plannedWorkingSets||source.sets.some(s=>s.status!=='performed'||
            nonComparable(s)||s.rir===null||s.reps+s.rir>30))
        return fail('CHANGED_PRESCRIPTION_CALIBRATION_REQUIRED');
    const ordered=[...source.sets].sort((a,b)=>a.position-b.position);
    const loads=ordered.map(s=>loadHundredths(s.load));
    // A bodyweight ladder at zero added load has nothing lighter to move
    // to. Short of the new target, it holds bodyweight at the new reps.
    const bodyweight=request.loadingMode==='bodyweight'&&current.method==='ladder'&&
        inventory.loads.length===1&&inventory.loads[0]===0&&loads.every(n=>n===0);
    const below=ordered.some(s=>s.reps+s.rir<current.reps[0]+current.rir);
    if((current.method!=='dynamic'&&new Set(loads).size!==1)||
        loads.some(n=>!inventory.loads.includes(n))||below&&!bodyweight)
        return fail('CHANGED_PRESCRIPTION_CAPACITY_REVIEW_REQUIRED');
    return {status:'progression_review',reason,referenceId:source.receiptId,
        targets:loads.map((load,i)=>({position:i+1,load:load/100,unit:inventory.unit,
            reps:current.reps[0],rir:current.rir})),
        evidence:{previousContext:structuredClone(source.progressionContext),currentContext:structuredClone(current),
            ...(latest!==source?{recoveryReceiptId:latest.receiptId}:{}),...(below?{bodyweightBelowTarget:true}:{})},mayAutoApply:false};
}
