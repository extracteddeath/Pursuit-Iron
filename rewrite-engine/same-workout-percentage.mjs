import {validPercentagePrescription,reviewProtocolLoads,validPercentageLateEntry} from './percentage-prescription.mjs';
import {resolveLoadInventory,loadHundredths} from './load-inventory.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';
import {isUnconfiguredWorkoutIdentity} from './manual-workout-context.mjs';
import {clockInterruptedExposure} from './workout-clock.mjs';
import {firstExposureWarmups} from './warmup-policy.mjs';

const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const fail=reason=>({status:'same_workout_percentage_unresolved',reason});
export const discoveryPolicy='same-workout-percentage-v1';

// Calibration is deliberately a non-working row. Percentage rows have a
// real rep prescription but NO issued load until explicit approval.
export function deferredPercentageTargets(protocol,unit,restSeconds,preparationRole,lateEntry){
    if(!validPercentagePrescription(protocol)||(lateEntry===undefined?protocol.week!==1:
        !validPercentageLateEntry(lateEntry,protocol)||protocol.week!==lateEntry.fromWeek)||protocol.basisKind!=='training_max'||
        !['531','rippler','jt'].includes(protocol.scheme)||!['lb','kg'].includes(unit)||!int(restSeconds,1,900))return null;
    const preparation=preparationRole===undefined?[]:firstExposureWarmups({role:preparationRole,unit,enabled:true});
    if(!preparation)return null;
    return [...preparation,{kind:'warmup',owner:'prescription',load:null,unit,reps:5,rir:2,restSeconds:Math.max(180,restSeconds)},
        ...protocol.rows.map(t=>({kind:'working',owner:'prescription',load:null,unit,reps:t.reps,rir:t.rir,
            restSeconds,amrap:t.amrap,permille:t.permille,percentage:true}))];
}
export function validDeferredPercentageExercise(ex,input){
    const d=ex?.deferredPercentage,stock=resolveLoadInventory(ex?.percentageInventory);
    return d?.policyVersion===discoveryPolicy&&Object.keys(d).every(k=>['policyVersion','preparationRole','restSeconds','lateEntry'].includes(k))&&
        (d.preparationRole===undefined||d.preparationRole===ex.role)&&
        (d.lateEntry===undefined||validPercentageLateEntry(d.lateEntry,ex.percentageProtocol)&&!input.percentageDiscoverySequence)&&
        key(input?.planId)&&!input.freestyle&&!input.shortSession&&!input.temporarySession&&!input.interruptionReturn&&
        !input.sessionSubstitution&&!input.peakEvent&&!input.executionGroups?.some(g=>g.optionIds.includes(ex.identity.slotId))&&
        !isUnconfiguredWorkoutIdentity(ex.identity)&&!ex.percentageBasis&&!ex.firstExposureLoad&&!ex.logicalPercentageStock&&
        !ex.progressionContext&&!ex.strengthScheme&&!ex.technique&&!ex.livePolicy&&!ex.temporaryLoad&&
        !ex.manualEffort&&!ex.legacyPercentage&&!ex.legacyAdvancedIssuance&&ex.role?.endsWith('_strength')&&
        stock.status==='inventory_ready'&&stock.unit===ex.unit&&stock.loads.some(n=>n>0)&&
        eq(ex.targets,deferredPercentageTargets(ex.percentageProtocol,ex.unit,d.restSeconds,d.preparationRole,d.lateEntry));
}
export function sameWorkoutPercentageReview(state,{slotId,basisRevision,trainingMaxPercent}={}){
    const percent=trainingMaxPercent??90;
    if(![85,90].includes(percent))return fail('EXPLICIT_TRAINING_MAX_PERCENT_REQUIRED');
    const ex=state?.issuance?.exercises?.find(e=>e.identity.slotId===slotId);
    if(state?.status!=='active'||!key(basisRevision)||!ex||!validDeferredPercentageExercise(ex,state.issuance)||
        state.percentageDiscoveries?.some(d=>d.slotId===slotId))return fail('UNRESOLVED_DEFERRED_PERCENTAGE_SLOT_REQUIRED');
    const rows=state.rows.filter(r=>r.identity.slotId===slotId),originalIndex=ex.targets.filter(t=>t.kind==='warmup').length-1,
        retries=rows.filter(r=>r.percentageCalibrationRetry===true),index=originalIndex+retries.length,
        calibration=rows[index],actual=calibration?.actual,preparation=rows.slice(0,index);
    if(retries.length>1||retries.length===1&&(calibration!==retries[0]||calibration.retrySourceRowId!==rows[originalIndex]?.id)||
        calibration?.kind!=='warmup'||calibration.status!=='performed'||rows.length!==ex.targets.length+retries.length||
        preparation.some(r=>r.kind!=='warmup'||r.status!=='performed'||r.completedAt>calibration.completedAt||
            r.actual?.pain||r.actual?.interrupted||r.actual?.nonComparable||r.actual?.techniqueBreakdown||r.actual?.load>actual?.load)||
        rows.slice(index+1).some(r=>r.kind!=='working'||r.status!=='pending'||r.issuedTarget.load!==null||
            !eq(r.target,r.issuedTarget))||!eq(calibration.issuedTarget,ex.targets[originalIndex])||
        !int(calibration.completedAt,state.issuedAt,state.lastEventAt)||actual?.unit!==ex.unit||
        !int(actual.reps,3,8)||!int(actual.rir,1,4)||actual.rirSource==='prefilled'||
        actual.pain||actual.interrupted||actual.nonComparable||actual.techniqueBreakdown||
        clockInterruptedExposure(state,slotId))return fail('CLEAN_SAME_WORKOUT_CALIBRATION_REQUIRED');
    // A recovered clock invalidates elapsed-duration evidence, not a completed
    // discrete calibration actual. The caller replays the exact workout and
    // re-reviews at its current revision; no working set may have started.
    // Actual pain, interruption, non-comparability and technique flags above
    // still refuse the source. Never require an athlete to log a performed set twice.
    const stock=resolveLoadInventory(ex.percentageInventory),n=estimateStrengthNumerator(actual);
    if(stock.status!=='inventory_ready'||!stock.loads.includes(loadHundredths(actual.load))||n===null)
        return fail('EXACT_CALIBRATION_STOCK_AND_EFFORT_REQUIRED');
    const load=Math.floor(n*percent/3000)/100;
    const discovery={policyVersion:discoveryPolicy,workoutId:state.workoutId,rowId:calibration.id,
        sourceIdentity:structuredClone(ex.identity),actual:structuredClone(actual),completedAt:calibration.completedAt,
        estimated1RM:n/3000,proposedTrainingMax:load,
        ...(trainingMaxPercent!==undefined?{trainingMaxPercent:percent}:{}),
        ...(ex.deferredPercentage.lateEntry?{lateEntry:structuredClone(ex.deferredPercentage.lateEntry)}:{})};
    const basis={approved:true,planId:state.issuance.planId,blockId:ex.percentageProtocol.blockId,kind:'training_max',
        identity:structuredClone(ex.identity),revision:basisRevision,approvedAt:state.lastEventAt,load,unit:ex.unit,discovery};
    const review=reviewProtocolLoads({protocol:ex.percentageProtocol,basis,identity:ex.identity,planId:basis.planId,
        inventory:ex.percentageInventory,asOf:state.lastEventAt});
    if(review.status!=='progression_review')return fail('SAME_WORKOUT_PERCENTAGE_FORECAST_UNRESOLVED');
    const targets=review.targets.map(({position,...t})=>({...t,kind:'working',owner:'prescription',restSeconds:ex.deferredPercentage.restSeconds}));
    return {status:'same_workout_percentage_review',policyVersion:discoveryPolicy,workoutId:state.workoutId,
        revision:state.revision,slotId,basisRevision,...(trainingMaxPercent!==undefined?{trainingMaxPercent}:{}),basis,targets,mayAutoApply:false};
}
export function effectivePercentageExercise(state,ex){
    const approved=state?.percentageDiscoveries?.find(d=>d.slotId===ex.identity.slotId);
    return approved?{...ex,percentageBasis:approved.basis,targets:[...ex.targets.filter(t=>t.kind==='warmup'),...approved.targets]}:ex;
}
