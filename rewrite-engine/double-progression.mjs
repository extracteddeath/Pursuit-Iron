import {validEquipmentReceiptPartition,outsideEquipmentPosition} from './mixed-equipment-receipts.mjs';
import {validRepFlex,bridgeLoad,acceptedBelowRange,rebuildBridge,validIssuedBridge} from './rep-flex.mjs';
import {reviewPhaseLoadContinuity} from './phase-load-continuity.mjs';
import {availableIncrease,availableDecrease,nonComparable} from './load-transition.mjs';
import {resolveLoadInventory,loadHundredths,loadAtOrBelow,nextLoadAbove} from './load-inventory.mjs';
import {reviewEstimatedStrength} from './strength-loading.mjs';

// Independent progression authority: straight-set and positional double progression.
// Only explicit completed, verified, compatible working-set evidence can
// authorize a change. No fabricated history, implicit unit conversion or
// borrowing from a different gym, machine, attachment or exercise slot.
// Unsupported methods and unapproved mixed-load schemes are explicit review boundaries.
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const identityFields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const validIdentity=x=>x&&identityFields.every(k=>text(x[k]));
const sameIdentity=(a,b)=>identityFields.every(k=>a[k]===b[k]);
const refused=(reason,detail=null)=>({status:'progression_unresolved',reason,detail,targets:null});
const review=(reason,rows,referenceId)=>({status:'progression_review',reason,
    referenceId,targets:rows,mayAutoApply:false});
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
// An issued below-range bridge is a reviewed target, not an actual rep
// count. Unknown effort or an uneven exposure must not silently replace it
// with the higher nominal minimum. Only retain the exact same-load bridge.
const heldBelowBridge=(row,p)=>row?.status==='performed'&&row.reps<p.reps[0]&&
    row.issuedBridge?.reps<p.reps[0]&&validIssuedBridge(row.issuedBridge,p,row.load,row.issuedBridge.reps)?
    structuredClone(row.issuedBridge):null;
// Above-range work has a different guard: retain only a target that
// was actually reached at the issued load, and never treat known
// insufficient reserve as proof of capacity. Unknown effort permits
// a repeat, not an earned increment. No policy or stock extrapolation.
const heldAboveBridge=(row,p)=>row?.status==='performed'&&
    row.issuedBridge?.kind==='build_above_range'&&row.reps>=row.issuedBridge.reps&&
    (row.rir===null||row.rir>=p.rir)&&
    validIssuedBridge(row.issuedBridge,p,row.load,row.issuedBridge.reps)?
        structuredClone(row.issuedBridge):null;
const heldReviewedBridge=(row,p)=>heldBelowBridge(row,p)??heldAboveBridge(row,p);

export function reviewDoubleProgression(request){
    return reviewProgression(request,'double');
}
export function reviewDynamicProgression(request){
    return reviewProgression(request,'dynamic');
}
export function reviewProgression(request,requiredMethod=request?.prescription?.method){
    const p=request?.prescription;
    if(!validRepFlex(p))return refused('INVALID_REP_FLEX_POLICY');
    if(!validIdentity(request?.identity)||!p||!int(p.sets,1,20)||
        !Array.isArray(p.reps)||p.reps.length!==2||!int(p.reps[0],1,100)||
        !int(p.reps[1],p.reps[0],100)||!int(p.rir,0,10)||
        !int(request.asOf,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(request.history)||
        request.history.length>10000||!['external_load','bodyweight'].includes(request.loadingMode))
        return refused('INVALID_PROGRESSION_REQUEST');
    if(!['double','dynamic','linear','ladder','e1rm'].includes(p.method)||p.method!==requiredMethod)
        return refused('METHOD_NOT_IMPLEMENTED',p.method);
    if(request.loadingMode==='bodyweight'&&p.method!=='ladder')return refused('BODYWEIGHT_POLICY_REQUIRED');
    // Bodyweight-only ladders represent no external load, not zero total
    // resistance. Weighted/assisted variants require their own policy.
    const bodyweight=request.loadingMode==='bodyweight';
    if(bodyweight&&request.calibrationLoad!==undefined&&request.calibrationLoad!==0)
        return refused('BODYWEIGHT_ZERO_ADDED_LOAD_REQUIRED');
    if(bodyweight&&(!request.inventory||request.inventory.kind!=='exact'||
        !Array.isArray(request.inventory.loads)||request.inventory.loads.length!==1||
        request.inventory.loads[0]!==0))return refused('BODYWEIGHT_ONLY_INVENTORY_REQUIRED');
    const inventory=resolveLoadInventory(request.inventory);
    if(inventory.status!=='inventory_ready')return refused(inventory.reason);
    const [minReps,maxReps]=p.reps;
    const flexPolicy={...p,phase:request.progressionContext?.phase??p.phase,
        ...(bodyweight||p.advancedTechnique||p.percentageProtocol?{repFlex:undefined}:{})};
    const rows=(loads,reps)=>loads.map((load,i)=>({
        position:i+1,load:load/100,unit:inventory.unit,reps:reps[i],rir:p.rir
    }));
    // Explicit manual prescription is never changed by a progression review.
    if(request.manualTargets!==undefined){
        const m=request.manualTargets;
        if(!Array.isArray(m)||m.length!==p.sets)return refused('INVALID_MANUAL_TARGETS');
        const seen=new Set();
        for(const row of m){
            if(!row||!int(row.position,1,p.sets)||seen.has(row.position)||
                row.unit!==inventory.unit||!int(row.reps,minReps,maxReps)||
                !int(row.rir,0,10)||!inventory.loads.includes(loadHundredths(row.load)))
                return refused('MANUAL_TARGET_REVIEW_REQUIRED');
            seen.add(row.position);
        }
        return review('MANUAL_TARGETS_PRESERVED',structuredClone(m).sort((a,b)=>a.position-b.position),null);
    }
    // History is a typed receipt; a malformed compatible newest receipt
    // cannot be bypassed to award progression from older, better results.
    const sameEquipment=request.history.filter(h=>h&&validIdentity(h.identity)&&
        sameIdentity(h.identity,request.identity)&&h.unit===inventory.unit);
    if(sameEquipment.some(h=>!int(h.completedAt,1,Number.MAX_SAFE_INTEGER)))
        return refused('INVALID_COMPATIBLE_RECEIPT_TIME');
    const matching=request.history.filter(h=>h&&validIdentity(h.identity)&&
        sameIdentity(h.identity,request.identity)&&h.unit===inventory.unit&&
        int(h.completedAt,1,request.asOf));
    matching.sort((a,b)=>b.completedAt-a.completedAt);
    if(matching.length>1&&matching[0].completedAt===matching[1].completedAt)
        return refused('AMBIGUOUS_LATEST_RECEIPT');
    if(matching[0]?.temporaryLoad!==undefined)return refused('TEMPORARY_RETURN_REVIEW_REQUIRED',matching[0].receiptId);
    if(matching[0]?.percentageProtocol!==undefined)return refused('PERCENTAGE_TRANSITION_REVIEW_REQUIRED',matching[0].receiptId);
    if(matching[0]?.mixedEquipment===true){
        const h=matching[0],partition=request.history.filter(r=>r.workoutId===h.workoutId&&r.identity?.slotId===h.identity.slotId);
        if(!validEquipmentReceiptPartition(partition)||h.verified!==true||h.completed!==true||
            !['double','dynamic'].includes(p.method)||bodyweight||h.progressionContext?.phase==='recovery'||
            h.progressionContext?.phase==='peak'||h.progressionContext?.straightCurve||
            JSON.stringify(h.progressionContext)!==JSON.stringify(request.progressionContext)||
            h.plannedWorkingSets!==p.sets||h.clockInterruptedExposure||h.temporaryLoad||h.temporarySession||
            h.shortened||h.timeLimitedSession||h.interruptionReturn||h.manualEffort||h.strengthScheme||h.percentageProtocol||h.legacyPercentage)
            return refused('MIXED_EQUIPMENT_EXPOSURE_REQUIRES_REVIEW',h.receiptId);
        const observed=h.sets.filter(s=>!outsideEquipmentPosition(s));
        if(!observed.length||observed.some(s=>s.status!=='performed'||nonComparable(s)||s.recordIneligible||
            !int(s.reps,minReps,100)||!int(s.rir,p.rir,10)||!inventory.loads.includes(loadHundredths(s.load))||s.load<=0))
            return refused('MIXED_EQUIPMENT_EXPOSURE_REQUIRES_REVIEW',h.receiptId);
        const loads=observed.map(s=>loadHundredths(s.load)),weakest=Math.min(...loads);
        if(p.method==='double'&&new Set(loads).size!==1)return refused('MIXED_EQUIPMENT_EXPOSURE_REQUIRES_REVIEW',h.receiptId);
        // Conservative new prescription, not fabricated performance.
        // Hold known actual loads; absent dynamic positions use the lowest
        // verified load on this same physical machine. No earned increment.
        const byPosition=new Map(observed.map(s=>[s.position,loadHundredths(s.load)]));
        return {...review('HOLD_AFTER_MIXED_EQUIPMENT_EXPOSURE',rows(Array.from({length:p.sets},(_,i)=>
            byPosition.get(i+1)??weakest),Array(p.sets).fill(minReps)),h.receiptId),
            evidence:{mixedEquipmentHold:{observedPositions:observed.map(s=>s.position),
                calibrationPositions:h.sets.filter(outsideEquipmentPosition).map(s=>s.position),mayAutoIncrease:false}}};
    }
    const continuity=reviewPhaseLoadContinuity(request,matching,inventory);
    if(continuity)return continuity;
    const h=matching[0];
    if(!h){
        if(p.method==='e1rm')return refused('E1RM_VERIFIED_EXPOSURE_REQUIRED');
        const baseline=loadHundredths(bodyweight?0:request.calibrationLoad);
        if(baseline===null||!inventory.loads.includes(baseline))
            return refused('CALIBRATION_REQUIRED');
        return review('EXPLICIT_CALIBRATION',rows(Array(p.sets).fill(baseline),Array(p.sets).fill(minReps)),null);
    }
    if(h.verified!==true||h.completed!==true||!text(h.receiptId)||
        !int(h.plannedWorkingSets,1,20)||!Array.isArray(h.sets))
        return refused('LATEST_RECEIPT_NOT_VERIFIED');
    const positions=new Map();
    for(const row of h.sets){
        if(!row||!int(row.position,1,h.plannedWorkingSets)||positions.has(row.position)||
            !['performed','skipped'].includes(row.status))
            return refused('INVALID_RECEIPT_POSITION');
        if(row.status==='performed'&&(!int(row.reps,1,100)||
            loadHundredths(row.load)===null||
            !(row.rir===null||int(row.rir,0,10))))
            return refused('INVALID_PERFORMED_SET');
        // A bodyweight ladder progresses at bodyweight. Weight the lifter
        // added on their own is extra effort; the ladder reads the set at
        // bodyweight and the next rung holds there.
        positions.set(row.position,bodyweight&&row.status==='performed'&&row.load!==0?{...row,load:0}:row);
    }
    if(positions.size!==h.plannedWorkingSets)return refused('INCOMPLETE_RECEIPT');
    const performed=[...positions.values()].filter(r=>r.status==='performed');
    if(performed.some(nonComparable))return refused('NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED',h.receiptId);
    // First-session weight discovery may be uneven or incomplete. Keep the
    // actual evidence; do not manufacture a performed set or grant an increase.
    // Omitted positions had no issued weight, so only the observed minimum
    // registered weight may seed the next prescription.
    if(h.firstExposureLoad==='first-exposure-load-v2'&&
        !bodyweight&&['double','dynamic','linear'].includes(p.method)&&
        !h.mixedEquipment&&!h.temporarySession&&!h.temporaryLoad&&!h.interruptionReturn&&
        !h.clockInterruptedExposure&&!h.manualEffort&&!h.percentageProtocol&&!h.strengthScheme&&
        !h.progressionContext?.straightCurve&&JSON.stringify(h.progressionContext)===JSON.stringify(request.progressionContext)&&
        h.plannedWorkingSets===p.sets&&
        (performed.length!==p.sets||new Set(performed.map(s=>s.load)).size!==1&&p.method!=='dynamic')){
        if(!performed.length)return refused('FIRST_EXPOSURE_NO_ACTUAL_LOAD',h.receiptId);
        const loads=performed.map(s=>loadHundredths(s.load));
        if(performed.some(s=>s.recordIneligible||s.load<=0||s.reps<minReps||
            s.rir!==null&&s.rir<p.rir)||loads.some(n=>n===null||!inventory.loads.includes(n)))
            return refused('FIRST_EXPOSURE_BASELINE_REVIEW_REQUIRED',h.receiptId);
        const weakest=Math.min(...loads);
        return {...review('FIRST_EXPOSURE_CONSERVATIVE_BASELINE',rows(Array.from({length:p.sets},(_,i)=>
            p.method==='dynamic'&&positions.get(i+1)?.status==='performed'?loadHundredths(positions.get(i+1).load):weakest),
            Array(p.sets).fill(minReps)),h.receiptId),
            evidence:{observedPositions:performed.map(s=>s.position),
                omittedPositions:[...positions.values()].filter(s=>s.status==='skipped').map(s=>s.position),mayAutoIncrease:false}};
    }
    if(h.partialLiveSubstitution===true){
        // A reviewed substitution is an incomplete source exposure, not
        // failed work. Preserve actuals and the unperformed target provenance;
        // no increment or penalty from the replaced positions.
        const skipped=[...positions.values()].filter(r=>r.status==='skipped');
        if(bodyweight||!['double','dynamic','linear'].includes(p.method)||h.plannedWorkingSets!==p.sets||
            !performed.length||!skipped.length||skipped.some(r=>r.omissionReason!=='LIVE_SUBSTITUTION')||
            h.mixedEquipment||h.shortened||h.temporarySession||h.temporaryLoad||h.interruptionReturn||
            h.manualEffort||h.percentageProtocol||h.strengthScheme||h.progressionContext?.straightCurve||
            JSON.stringify(h.progressionContext)!==JSON.stringify(request.progressionContext))
            return refused('PARTIAL_SUBSTITUTION_CONTEXT_REVIEW_REQUIRED',h.receiptId);
        const held=Array.from({length:p.sets},(_,i)=>loadHundredths(positions.get(i+1).status==='performed'?
            positions.get(i+1).load:positions.get(i+1).issuedLoad));
        if(held.some(n=>n===null||n<=0||!inventory.loads.includes(n))||
            (p.method!=='dynamic'&&new Set(held).size!==1))
            return refused('PARTIAL_SUBSTITUTION_LOAD_REVIEW_REQUIRED',h.receiptId);
        return {...review('HOLD_AFTER_PARTIAL_SUBSTITUTION',rows(held,Array(p.sets).fill(minReps)),h.receiptId),
            evidence:{observedPositions:performed.map(r=>r.position),substitutedPositions:skipped.map(r=>r.position),mayAutoIncrease:false}};
    }
    if(h.shortened===true){
        // A deliberately shorter exposure does not earn a new increment
        // or justify regression. Omitted targets are issued intent, NOT
        // actual performance; hold them explicitly for the next full visit.
        if(h.plannedWorkingSets!==p.sets)return refused('SHORT_EXPOSURE_CONTEXT_CHANGED',h.receiptId);
        const held=[];
        for(let i=1;i<=p.sets;i++){
            const row=positions.get(i),actual=row?.status==='performed';
            if(!actual&&row?.omissionReason!=='TIME_LIMIT')return refused('SHORT_EXPOSURE_REVIEW_REQUIRED',h.receiptId);
            const load=loadHundredths(actual?row.load:row.issuedLoad);
            if(load===null||!inventory.loads.includes(load))return refused('SHORT_EXPOSURE_LOAD_UNAVAILABLE',h.receiptId);
            // Preserve reviewed out-of-range intent during a shortened visit.
            // Omitted rows carry issuedLoad/issuedReps, not actual performance.
            // Reconstitute only the bounded target under the exact typed policy;
            // do not add fields to historical receipts or grant a new increment.
            if(!actual&&!int(row.issuedReps,1,100))
                return refused('SHORT_EXPOSURE_OMITTED_TARGET_REVIEW_REQUIRED',{position:i,receiptId:h.receiptId});
            let reps=actual?clamp(row.reps,minReps,maxReps):row.issuedReps,repBridge;
            const issued=actual?row.issuedBridge?.reps:row.issuedReps;
            if(issued!==undefined&&(issued<minReps||issued>maxReps)){
                if(!h.progressionContext||!request.progressionContext)
                    return refused('SHORT_EXPOSURE_BRIDGE_REVIEW_REQUIRED',{position:i,receiptId:h.receiptId});
                const bridge=actual?row.issuedBridge:{
                    load,reps:issued,kind:issued<minReps?'rebuild_into_range':'build_above_range',
                    nominalReps:[...p.reps],min:p.repFlex?.min,max:p.repFlex?.max,policyVersion:p.repFlex?.policyVersion};
                if(!validIssuedBridge(bridge,flexPolicy,load/100,issued)||
                    (actual&&(row.reps<issued||row.rir===null||row.rir<p.rir)))
                    return refused('SHORT_EXPOSURE_BRIDGE_REVIEW_REQUIRED',{position:i,receiptId:h.receiptId});
                reps=issued;repBridge=structuredClone(bridge);
            }
            held.push({position:i,load:load/100,unit:inventory.unit,
                reps,rir:p.rir,...(repBridge?{repBridge}:{})});
        }
        if(p.method!=='dynamic'&&new Set(held.map(t=>t.load)).size!==1)
            return refused('SHORT_EXPOSURE_MIXED_LOAD_REVIEW_REQUIRED',h.receiptId);
        if(p.method==='e1rm')return refused('SHORT_EXPOSURE_STRENGTH_REVIEW_REQUIRED',h.receiptId);
        if(p.method==='ladder'){
            const weakest=held.reduce((a,b)=>a.reps<=b.reps?a:b);
            held.forEach(t=>{t.reps=weakest.reps;if(weakest.repBridge)t.repBridge=structuredClone(weakest.repBridge);else delete t.repBridge;});
        }
        return {...review('HOLD_AFTER_TIME_LIMITED_EXPOSURE',held,h.receiptId),
            evidence:{observedPositions:performed.map(r=>r.position),
                omittedPositions:[...positions.values()].filter(r=>r.status==='skipped').map(r=>r.position),
                ...(held.some(t=>t.repBridge)?{heldBridgePositions:held.filter(t=>t.repBridge).map(t=>t.position)}:{})}};
    }
    if(!performed.length)return refused('NO_PERFORMED_WORK');
    if(p.method==='dynamic')return reviewPositional(request,h,positions,inventory);
    if(p.method==='e1rm')return reviewEstimatedStrength(request,h,positions,inventory);
    const uniqueLoads=new Set(performed.map(r=>loadHundredths(r.load)));
    if(uniqueLoads.size!==1){
        // The lifter changed the weight between sets. Next time holds the weight
        // most of the sets used (the lighter one on a tie), with each set's own
        // reps at that weight. Nothing is increased.
        const sets=n=>performed.filter(r=>loadHundredths(r.load)===n),kept=[...uniqueLoads].filter(n=>inventory.loads.includes(n))
            .sort((a,b)=>sets(b).length-sets(a).length||a-b)[0];
        if(kept===undefined)return refused('VERIFIED_LOAD_NOT_AVAILABLE');
        const at=new Map(sets(kept).map(r=>[r.position,r.reps])),reps=Array.from({length:p.sets},(_,i)=>clamp(at.get(i+1)??minReps,minReps,maxReps));
        return review('HOLD_AFTER_MIXED_LOADS',rows(Array(p.sets).fill(kept),p.method==='ladder'?reps.fill(Math.min(...reps)):reps),h.receiptId);
    }
    const baseline=[...uniqueLoads][0];
    if(!inventory.loads.includes(baseline))return refused('VERIFIED_LOAD_NOT_AVAILABLE');
    const allComplete=performed.length===h.plannedWorkingSets&&h.plannedWorkingSets===p.sets;
    const earned=allComplete&&performed.every(r=>r.reps>=(p.method==='linear'?minReps:maxReps)&&r.rir!==null&&r.rir>=p.rir);
    let blockedIncrease=null;
    if(earned){
        const step=availableIncrease(inventory.loads,baseline,performed,minReps,p.rir);
        const next=step.load;blockedIncrease=step.reason;
        if(next!==null)return review(p.method==='linear'?'LINEAR_COMPLETE_EXPOSURE':'ALL_SETS_EARNED_NEXT_INCREMENT',
            rows(Array(p.sets).fill(next),Array(p.sets).fill(minReps)),h.receiptId);
        const bridge=allComplete?bridgeLoad({p:flexPolicy,loads:inventory.loads,baseline,observed:performed,blockedReason:step.reason}):null;
        if(bridge)return {...review('REP_RANGE_BRIDGE',rows(Array(p.sets).fill(bridge.load),Array(p.sets).fill(bridge.reps))
            .map(r=>({...r,repBridge:structuredClone(bridge)})),h.receiptId),evidence:{bridge}};
    }
    // A reduction requires explicit difficult below-range performance,
    // not merely an incomplete session or absent RIR. One available
    // step down at most; do not jump to theoretical loads or max reps.
    const hardMisses=performed.filter(r=>r.reps<minReps&&r.rir!==null&&r.rir<=p.rir&&!acceptedBelowRange(r,flexPolicy));
    // Bodyweight has no lighter step: its ladder below repeats the lowest
    // rung in range, and the lifter's reported effort does the rest.
    if(hardMisses.length>=Math.ceil(p.sets/2)&&!bodyweight){
        const step=availableDecrease(inventory.loads,baseline),lower=step.load;
        // With no lighter weight near enough (a 20 lb dumbbell above a 15), the
        // weight stays and the reps start over.
        return review(lower!==null?'REPEATED_VERIFIED_HARD_MISS':step.reason,
            rows(Array(p.sets).fill(lower??baseline),Array(p.sets).fill(minReps)),h.receiptId);
    }
    if(allComplete&&performed.some(r=>acceptedBelowRange(r,flexPolicy))&&performed.every(r=>
        r.rir!==null&&r.rir>=p.rir&&(r.reps>=minReps||acceptedBelowRange(r,flexPolicy)))){
        const rebuilt=Array.from({length:p.sets},(_,i)=>{
            const observed=positions.get(i+1),b=rebuildBridge(observed,flexPolicy);
            const reps=b?.reps??clamp(observed.reps,minReps,maxReps);
            return {position:i+1,load:baseline/100,unit:inventory.unit,reps,rir:p.rir,
                ...(b?.bridge?{repBridge:b.bridge}:{})};
        });
        if(p.method==='ladder'){
            const weakest=rebuilt.reduce((a,b)=>a.reps<=b.reps?a:b);
            return review('REP_RANGE_BRIDGE_REBUILD',rebuilt.map(r=>({
                ...r,reps:weakest.reps,...(weakest.repBridge?{repBridge:structuredClone(weakest.repBridge)}:{})})),h.receiptId);
        }
        return review('REP_RANGE_BRIDGE_REBUILD',rebuilt,h.receiptId);
    }
    const heldBridges=performed.map(row=>({position:row.position,bridge:heldReviewedBridge(row,flexPolicy)})).filter(x=>x.bridge);
    if(heldBridges.length){
        // Ordinary skipped rows lack issued target provenance. Do not
        // borrow another position's bridge or construct a higher target.
        if(!allComplete)return refused('INCOMPLETE_REP_BRIDGE_REVIEW_REQUIRED',h.receiptId);
        const held=Array.from({length:p.sets},(_,i)=>{
            const observed=positions.get(i+1),bridge=heldReviewedBridge(observed,flexPolicy);
            return {position:i+1,load:baseline/100,unit:inventory.unit,
                reps:bridge?.reps??clamp(observed.reps,minReps,maxReps),rir:p.rir,
                ...(bridge?{repBridge:bridge}:{})};
        });
        if(p.method==='ladder'){
            const weakest=held.reduce((a,b)=>a.reps<=b.reps?a:b);
            held.forEach(t=>{t.reps=weakest.reps;if(weakest.repBridge)t.repBridge=structuredClone(weakest.repBridge);else delete t.repBridge;});
        }
        return {...review('HOLD_REVIEWED_REP_BRIDGE',held,h.receiptId),
            evidence:{heldBridgePositions:held.filter(t=>t.repBridge).map(t=>t.position)}};
    }
    if(p.method==='ladder'){
        // A ladder advances a common rung only when every required row
        // completes it with sufficient reserve. Incomplete or uneven work
        // repeats the lowest verified rung. No fabricated higher rung.
        const rung=clamp(Math.min(...performed.map(r=>r.reps)),minReps,maxReps);
        const advance=allComplete&&performed.every(r=>r.rir!==null&&r.rir>p.rir&&r.reps>=rung);
        const target=advance?Math.min(maxReps,rung+1):rung;
        const reason=earned&&bodyweight?'BODYWEIGHT_LADDER_COMPLETE':
            earned?blockedIncrease:advance?'LADDER_NEXT_RUNG':'LADDER_REPEAT_RUNG';
        return review(reason,rows(Array(p.sets).fill(baseline),Array(p.sets).fill(target)),h.receiptId);
    }
    const repTargets=Array.from({length:p.sets},(_,i)=>{
        const observed=positions.get(i+1);
        if(observed?.status!=='performed')return minReps;
        const canAdvance=observed.rir!==null&&observed.rir>p.rir&&observed.reps>=minReps;
        return clamp(observed.reps+(canAdvance?1:0),minReps,maxReps);
    });
    return review(earned?blockedIncrease:allComplete?'HOLD_VERIFIED_LOAD':'HOLD_INCOMPLETE_EXPOSURE',
        rows(Array(p.sets).fill(baseline),repTargets),h.receiptId);
}

// Dynamic double progression treats each performed position as a separate
// evidence stream, never the heaviest set or a compressed list of rows.
// The caller may explicitly calibrate missing positions. A changed set
// count is a new prescription; it cannot earn a load increase in this review.
function reviewPositional(request,h,positions,inventory){
    const p=request.prescription,[minReps,maxReps]=p.reps;
    const flexPolicy={...p,phase:request.progressionContext?.phase??p.phase,
        ...(p.advancedTechnique||p.percentageProtocol?{repFlex:undefined}:{})};
    const explicit=request.positionBaselines??[];
    if(!Array.isArray(explicit)||explicit.length>p.sets)
        return refused('INVALID_POSITION_BASELINES');
    const baselines=new Map();
    for(const b of explicit){
        const load=loadHundredths(b?.load);
        if(!b||!int(b.position,1,p.sets)||baselines.has(b.position)||
            b.unit!==inventory.unit||load===null||!inventory.loads.includes(load))
            return refused('INVALID_POSITION_BASELINES');
        baselines.set(b.position,load);
    }
    const targets=[],evidence=[];
    const sameSetCount=h.plannedWorkingSets===p.sets&&[...positions.values()].every(r=>r.status==='performed');
    for(let i=1;i<=p.sets;i++){
        const observed=positions.get(i);
        if(observed?.status!=='performed'){
            if(!baselines.has(i))return refused('POSITION_CALIBRATION_REQUIRED',
                {position:i,receiptId:h.receiptId});
            targets.push({position:i,load:baselines.get(i)/100,unit:inventory.unit,reps:minReps,rir:p.rir});
            evidence.push({position:i,reason:'EXPLICIT_POSITION_CALIBRATION'});
            continue;
        }
        const baseline=loadHundredths(observed.load);
        if(!inventory.loads.includes(baseline))return refused('VERIFIED_LOAD_NOT_AVAILABLE',
            {position:i,receiptId:h.receiptId});
        let load=baseline,reps=clamp(observed.reps,minReps,maxReps),reason='HOLD_VERIFIED_POSITION',repBridge=null;
        if(sameSetCount&&observed.reps>=maxReps&&observed.rir!==null&&observed.rir>=p.rir){
            const step=availableIncrease(inventory.loads,baseline,[observed],minReps,p.rir),next=step.load;
            if(next!==null){
                load=next;reps=minReps;reason='POSITION_EARNED_INCREMENT';
            }else{
                const b=bridgeLoad({p:flexPolicy,loads:inventory.loads,baseline,observed:[observed],blockedReason:step.reason});
                if(b){load=b.load;reps=b.reps;repBridge=b;reason='REP_RANGE_BRIDGE';}
                else {
                    const held=heldAboveBridge(observed,flexPolicy);
                    if(held){reps=held.reps;repBridge=held;reason='HOLD_REVIEWED_REP_BRIDGE';}
                    else reason=step.reason;
                }
            }
        }else if(sameSetCount&&acceptedBelowRange(observed,flexPolicy)){
            const b=rebuildBridge(observed,flexPolicy);reps=b.reps;repBridge=b.bridge;reason='REP_RANGE_BRIDGE_REBUILD';
        }else if(observed.reps<minReps&&observed.rir!==null&&observed.rir<=p.rir&&!acceptedBelowRange(observed,flexPolicy)){
            const step=availableDecrease(inventory.loads,baseline),next=step.load;
            load=next??baseline;reps=minReps;reason=next===null?step.reason:'VERIFIED_POSITION_HARD_MISS';
        }else if(heldReviewedBridge(observed,flexPolicy)){
            repBridge=heldReviewedBridge(observed,flexPolicy);reps=repBridge.reps;reason='HOLD_REVIEWED_REP_BRIDGE';
        }else if(observed.rir!==null&&observed.rir>p.rir&&observed.reps>=minReps){
            reps=clamp(observed.reps+1,minReps,maxReps);reason='POSITION_EARNED_REP';
        }
        targets.push({position:i,load:load/100,unit:inventory.unit,reps,rir:p.rir,...(repBridge?{repBridge}:{})});
        evidence.push({position:i,reason,observedLoad:observed.load,observedReps:observed.reps,
            observedRir:observed.rir});
    }
    return {...review('POSITIONAL_DOUBLE_PROGRESSION',targets,h.receiptId),evidence};
}
