import {resolveLoadInventory,loadHundredths,loadAtOrBelow} from './load-inventory.mjs';
import {reviewWarmups} from './warmup-policy.mjs';
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const key=s=>typeof s==='string'&&s.trim().length>0&&s.length<=160;
const hash=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=reason=>({status:'legacy_percentage_issuance_unresolved',reason});
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const roles=['primary_strength','secondary_strength','hypertrophy_compound','hypertrophy_isolation'];

// Pure detached occurrence contract. The async compatibility adapter
// checks source freshness and explicit approval before creating this
// exercise. Runtime replay checks the reviewed shape and physical stock,
// not a signature or proof of consent; scheduled binding is separate.
export function compileReviewedLegacyPercentage({reference,referenceFingerprint,role,rirByPosition,occurrence}={}){
    const p=reference,s=p?.source,eqp=p?.equipment;
    if(!p||p.schemaVersion!==1||p.referenceOnly!==true||p.mayAuthorizeLoad!==false||
        !hash(referenceFingerprint)||!hash(p.sourceFingerprint)||!hash(p.scopeFingerprint)||
        !s||!key(s.programId)||!key(s.dayId)||!key(s.slotId)||!key(s.exerciseId)||!key(s.legacyExerciseId)||
        !int(s.absoluteWeek,1,104)||!int(s.weekIndex,1,104)||!roles.includes(role)||
        !occurrence||!key(occurrence.workoutId)||!key(occurrence.planRevision)||
        !int(occurrence.issuedAt,1,Number.MAX_SAFE_INTEGER)||
        !int(p.setBudget,1,20)||!int(p.restSeconds,0,900)||
        !Array.isArray(p.targets)||p.targets.length!==p.setBudget||
        !Array.isArray(rirByPosition)||rirByPosition.length!==p.setBudget||
        !eqp||!['gymId','machineInstanceId','attachmentId'].every(k=>key(eqp[k]))||
        !['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack'].includes(eqp.loadingMode))
        return fail('LEGACY_PERCENTAGE_OCCURRENCE_REVIEW_REQUIRED');
    const stock=resolveLoadInventory(p.inventory);
    if(stock.status!=='inventory_ready'||stock.unit!==p.savedBasis?.unit||
        !loadHundredths(p.savedBasis?.load))return fail('LEGACY_PERCENTAGE_INVENTORY_CHANGED');
    const targets=[];
    for(const [i,t] of p.targets.entries()){
        const selected=rirByPosition[i],band=t?.rirRange;
        if(!t||t.position!==i+1||!int(t.reps,1,100)||typeof t.amrap!=='boolean'||
            !Array.isArray(band)||band.length!==2||!int(band[0],0,10)||!int(band[1],band[0],10)||
            t.rir!==(band[0]+band[1])/2||t.unit!==stock.unit||
            !Number.isFinite(t.pct)||t.pct<=0||t.pct>1||
            !Number.isFinite(t.rawLoad)||t.rawLoad<=0||
            !loadHundredths(t.load)||loadHundredths(t.load)!==loadAtOrBelow(stock.loads,Math.floor(t.rawLoad*100+1e-7)))
            return fail('INVALID_REVIEWED_LEGACY_PERCENTAGE_TARGET');
        if(t.amrap?(!eq(band,[0,0])||!int(selected,1,3)):!int(selected,band[0],band[1]))
            return fail('EXPLICIT_PERCENTAGE_EFFORT_REVIEW_REQUIRED');
        targets.push({kind:'working',load:t.load,unit:t.unit,reps:t.reps,rir:selected,owner:'manual',
            restSeconds:p.restSeconds,amrap:t.amrap});
    }
    const destination=occurrence.shadowDestination;
    if(destination&&typeof destination.includeWarmups!=='boolean')return fail('EXPLICIT_SHADOW_WARMUP_POLICY_REQUIRED');
    const warmups=reviewWarmups({role,workingTargets:targets,inventory:p.inventory,
        enabled:destination?.includeWarmups===true,loadingMode:'external_load',paired:false});
    if(warmups.status!=='warmup_ready')return fail('LEGACY_PERCENTAGE_WARMUP_UNRESOLVED');
    const identity={exerciseId:s.exerciseId,slotId:s.slotId,gymId:eqp.gymId,
        equipmentInstanceId:eqp.machineInstanceId,attachmentId:eqp.attachmentId};
    return {status:'legacy_percentage_issuance_compiled',exercise:{identity,unit:stock.unit,role,
        targets:[...warmups.targets,...targets],legacyPercentage:{schemaVersion:1,reference:structuredClone(p),referenceFingerprint,
            occurrence:structuredClone(occurrence),rirByPosition:[...rirByPosition],
            repOutPolicy:'optional_reserve_limited',mayAutoApply:false}}};
}
export function validReviewedLegacyPercentage(exercise,input){
    const x=exercise.legacyPercentage;
    if(!x||x.schemaVersion!==1||x.mayAutoApply!==false||x.repOutPolicy!=='optional_reserve_limited'||
        !hash(x.approvalFingerprint)||
        input.shortSession!==undefined||input.temporarySession!==undefined||input.interruptionReturn!==undefined||
        exercise.progressionContext||exercise.strengthScheme||exercise.percentageProtocol||exercise.percentageBasis||
        exercise.percentageInventory||exercise.manualEffort||exercise.technique||exercise.livePolicy||
        exercise.temporaryLoad||exercise.interruptionReturn)return false;
    const scheduled=x.occurrence?.shadowDestination;
    if(scheduled){
        if(input.legacyPercentageShadow!==true||!key(scheduled.planId)||!key(scheduled.weekId)||!key(scheduled.dayId)||
            input.planId!==scheduled.planId||input.weekId!==scheduled.weekId||input.dayId!==scheduled.dayId||
            scheduled.dayId!==x.reference?.source?.dayId||scheduled.slotId!==exercise.identity.slotId||
            !hash(scheduled.manifestFingerprint))return false;
    }else if(input.planId!==undefined||input.weekId!==undefined||input.dayId!==undefined||input.legacyPercentageShadow!==undefined)return false;
    const rebuilt=compileReviewedLegacyPercentage({reference:x.reference,referenceFingerprint:x.referenceFingerprint,
        role:exercise.role,rirByPosition:x.rirByPosition,occurrence:x.occurrence});
    return rebuilt.status==='legacy_percentage_issuance_compiled'&&
        fields.every(k=>exercise.identity[k]===rebuilt.exercise.identity[k])&&
        exercise.unit===rebuilt.exercise.unit&&eq(exercise.targets,rebuilt.exercise.targets)&&
        eq(x,{...rebuilt.exercise.legacyPercentage,approvalFingerprint:x.approvalFingerprint})&&
        x.occurrence.workoutId===input.workoutId&&x.occurrence.planRevision===input.planRevision&&
        x.occurrence.issuedAt===input.issuedAt;
}
