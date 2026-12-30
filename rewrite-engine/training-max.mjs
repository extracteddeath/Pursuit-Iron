import {heldMax,unreadBlock} from './held-max.mjs';
import {clockInterruptedExposure} from './workout-clock.mjs';
import {reviewRecoveredBlock,validPercentageRecalibrations} from './percentage-recalibration.mjs';
import {reviewSupplementalGroup,validSupplementalGroups,requiresSupplementalBasis} from './supplemental-basis.mjs';
import {reviewWaveRenewal} from './wave-renewal.mjs';
import {verifiedPercentageLateEntry,verifySameWorkoutPercentageBasis} from './percentage-omission.mjs';
import {reviewTexasGroup,validTexasGroups,texasSlots} from './texas-progression.mjs';
import {reviewRampVolumeProgression} from './ramp-volume-progression.mjs';
import {reviewNsunsProgression} from './nsuns-progression.mjs';
import {reviewGzclpProgression} from './gzclp-progression.mjs';
import {planWeekHistory,validatePlanHistory,dayStillToTrain} from './continuous-history.mjs';
import {validateCalendar} from './training-calendar.mjs';
import {validPercentagePrescription,reviewProtocolLoads,validPercentageLateEntry} from './percentage-prescription.mjs';
import {reviewGymBinding} from './gym-registry.mjs';
import {isUnconfiguredWorkoutIdentity} from './manual-workout-context.mjs';
import {restoreWorkout,workoutReceipts,workoutExerciseBySlot} from './session-runtime.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';
import {loadHundredths,resolveLoadInventory} from './load-inventory.mjs';
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const same=(a,b)=>fields.every(k=>key(a?.[k])&&a[k]===b?.[k]);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(reason,detail=null)=>({status:'training_max_unresolved',reason,detail});
function rows(plan,blockId,identity){
    return planWeekHistory(plan).filter(w=>w.blockId===blockId).flatMap(w=>w.sessions.flatMap(s=>
        s.exercises.filter(e=>e.slotId===identity.slotId&&e.exerciseId===identity.exerciseId)
            .map(e=>({week:w,session:s,exercise:e,protocol:e.prescription?.percentageProtocol}))));
}
function validBlock(r,blockId){
    return r.length>0&&r.length===r[0].protocol?.weeks&&r.every((x,i)=>validPercentagePrescription(x.protocol)&&
        x.protocol.blockId===blockId&&x.protocol.week===i+1&&x.week.weekInBlock===i+1&&
        x.exercise.sets===x.protocol.rows.length&&x.protocol.scheme===r[0].protocol.scheme&&
        x.protocol.tier===r[0].protocol.tier&&x.protocol.stage===r[0].protocol.stage&&x.protocol.dayType===r[0].protocol.dayType&&
        x.protocol.weeks===r.length&&x.protocol.basisKind===r[0].protocol.basisKind);
}
export function validTrainingMaxRegistry(plan){
    if(plan.trainingMaxBases===undefined)return plan.percentageRecalibrations===undefined;
    if(!Array.isArray(plan.trainingMaxBases)||plan.trainingMaxBases.length>2000)return false;
    const keys=new Set();
    for(const b of plan.trainingMaxBases){
        if(!b||b.planId!==plan.id||!['training_max','working_weight','one_rep_max'].includes(b.kind)||b.approved!==true||
            !key(b.blockId)||!key(b.revision)||!int(b.approvedAt,1,Number.MAX_SAFE_INTEGER)||
            !loadHundredths(b.load)||!['lb','kg'].includes(b.unit)||!fields.every(k=>key(b.identity?.[k])))return false;
        if(b.discovery!==undefined){
            const d=b.discovery,n=estimateStrengthNumerator(d?.actual);
            if(!d||!['initial-percentage-discovery-v1','same-workout-percentage-v1'].includes(d.policyVersion)||!key(d.workoutId)||!key(d.rowId)||
                !fields.every(k=>key(d.sourceIdentity?.[k]))||
                !['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>d.sourceIdentity[k]===b.identity[k])||
                b.kind!=='training_max'||d.actual?.unit!==b.unit||!int(d.actual.reps,3,8)||!int(d.actual.rir,1,4)||
                d.actual.pain||d.actual.interrupted||d.actual.nonComparable||d.actual.techniqueBreakdown||
                !int(d.completedAt,1,b.approvedAt)||n===null||d.estimated1RM!==n/3000||
                (d.trainingMaxPercent!==undefined&&![85,90].includes(d.trainingMaxPercent))||
                d.proposedTrainingMax!==Math.floor(n*(d.trainingMaxPercent??90)/3000)/100||b.load!==d.proposedTrainingMax)return false;
        }
        if(b.staleReplacement!==undefined){
            const lineage=b.staleReplacement;
            if(!Array.isArray(lineage)||!lineage.length||lineage.length>20||b.kind!=='training_max'||
                b.discovery?.policyVersion!=='initial-percentage-discovery-v1'||b.sharedGroup!==undefined||
                new Set([...lineage.map(x=>x?.revision),b.revision]).size!==lineage.length+1||
                lineage.some((x,i)=>!x||Object.keys(x).sort().join(',')!=='approvedAt,load,revision'||
                    !key(x.revision)||!loadHundredths(x.load)||!int(x.approvedAt,1,b.approvedAt)||
                    (lineage[i+1]?.approvedAt??b.approvedAt)-x.approvedAt<42*86400000)||
                b.discovery.completedAt<=lineage.at(-1).approvedAt)return false;
        }
        const k=JSON.stringify([b.blockId,b.identity.slotId]);
        const block=rows(plan,b.blockId,b.identity);
        if(keys.has(k)||!validBlock(block,b.blockId)||block[0].protocol.basisKind!==b.kind||
            (b.renewalCapacityPercent!==undefined&&(![85,90].includes(b.renewalCapacityPercent)||b.discovery!==undefined||b.kind!=='training_max'||!['531','531beg'].includes(block[0].protocol.scheme)))||
            (b.discovery?.lateEntry!==undefined&&(!validPercentageLateEntry(b.discovery.lateEntry,block[0].protocol)||
                b.discovery.policyVersion!=='same-workout-percentage-v1'||b.sharedGroup!==undefined||
                b.discovery.sourceIdentity.slotId!==b.identity.slotId||block[0].week.status!=='completed'))||
            (b.sharedGroup!==undefined&&!['texas-v1','531beg-fsl-v1'].includes(b.sharedGroup)))return false;
        keys.add(k);
    }
    return validTexasGroups(plan)&&validSupplementalGroups(plan)&&validPercentageRecalibrations(plan);
}
export function findTrainingMaxBasis(plan,blockId,identity){
    return (plan.trainingMaxBases??[]).find(b=>b.blockId===blockId&&b.identity.slotId===identity.slotId);
}
// Shared by individual and atomic linked initial discovery. This returns
// only a replayed observation and exact registered stock, never approval.
function reviewDiscoveryActual(workspace,request){
    const source=request.discoverySource,percent=request.trainingMaxPercent??90;
    if(![85,90].includes(percent)||!source||Object.keys(source).sort().join(',')!=='rowId,workoutId'||
        !key(source.rowId)||!key(source.workoutId)||!int(request.asOf,1,Number.MAX_SAFE_INTEGER)||
        !['lb','kg'].includes(request.unit)||!fields.every(k=>key(request.identity?.[k]))||
        isUnconfiguredWorkoutIdentity(request.identity))return fail('EXACT_PERCENTAGE_DISCOVERY_SCOPE_REQUIRED');
    const active=workspace.activeWorkout,finished=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===source.workoutId);
    const snapshot=active?.workoutId===source.workoutId?active:finished.length===1?finished[0]:null;
    if(!snapshot||active&&snapshot!==active||active&&finished.length||!snapshot.issuance?.freestyle||
        snapshot.issuance.shortSession||snapshot.issuance.temporarySession||snapshot.issuance.interruptionReturn)
        return fail('EXACT_FREESTYLE_DISCOVERY_WORKOUT_REQUIRED');
    const replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||!eq(replay.state,snapshot))return fail('PERCENTAGE_DISCOVERY_REPLAY_REQUIRED');
    const state=replay.state,row=state.rows.find(r=>r.id===source.rowId),actual=row?.actual;
    const issued=state.issuance.exercises.find(e=>e.identity.slotId===row?.identity?.slotId);
    const samePhysical=(a,b)=>['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>key(a?.[k])&&a[k]===b?.[k]);
    if(!row||row.kind!=='working'||row.status!=='performed'||!issued||!samePhysical(issued.identity,row.identity)||
        !samePhysical(row.identity,request.identity)||issued.percentageProtocol||issued.technique||
        state.issuance.executionGroups?.some(g=>g.optionIds.includes(row.identity.slotId))||
        !int(row.completedAt,1,request.asOf)||request.asOf-row.completedAt>7*86400000||
        actual?.unit!==request.unit||!int(actual.reps,3,8)||!int(actual.rir,1,4)||actual.rirSource==='prefilled'||
        row.injuryLoadProtection||row.manualSupplementalSet||actual.pain||actual.interrupted||actual.nonComparable||actual.techniqueBreakdown||
        clockInterruptedExposure(state,row.identity.slotId))
        return fail('CLEAN_COMPARABLE_DISCOVERY_SET_REQUIRED');
    if(!active){
        if(state.status!=='finished'||!int(state.finishedAt,row.completedAt,request.asOf))return fail('FINISHED_DISCOVERY_REQUIRED');
        const receipts=workoutReceipts(state),stored=(workspace.coachingReceipts??[]).filter(r=>r.workoutId===state.workoutId);
        if(receipts.status!=='receipts_ready'||stored.length!==receipts.receipts.length||
            receipts.receipts.some(r=>!stored.some(s=>eq(s,r))))return fail('EXACT_DISCOVERY_RECEIPTS_REQUIRED');
    }
    const bound=reviewGymBinding(workspace,request.identity),stock=resolveLoadInventory(bound.binding?.inventory);
    if(bound.status!=='gym_binding_ready'||bound.logicalPercentageStock||bound.binding.manualInventory||
        stock.status!=='inventory_ready'||stock.unit!==request.unit||!stock.loads.includes(loadHundredths(actual.load)))
        return fail('EXACT_REGISTERED_DISCOVERY_STOCK_REQUIRED');
    const n=estimateStrengthNumerator(actual);
    if(n===null)return fail('RELIABLE_DISCOVERY_EFFORT_REQUIRED');
    const load=Math.floor(n*percent/3000)/100;
    const evidence={policyVersion:'initial-percentage-discovery-v1',workoutId:state.workoutId,rowId:row.id,
        sourceIdentity:structuredClone(row.identity),actual:structuredClone(actual),completedAt:row.completedAt,
        estimated1RM:n/3000,proposedTrainingMax:load,
        ...(request.trainingMaxPercent!==undefined?{trainingMaxPercent:percent}:{})};
    return {status:'discovery_actual_ready',evidence,load,inventory:structuredClone(bound.binding.inventory),requiresWorkoutFinish:!!active};
}

// First scoped discovery route: a clean, actual registered Freestyle
// working set may propose a conservative initial training max for a
// separate unissued individual percentage block. Active review is read-only;
// commit requires the same completed replay and exact stored receipts.
// Never modify an issued target or transfer across physical equipment.
export function reviewInitialPercentageDiscovery({workspace,plan,request}={}){
    const source=request?.discoverySource,percent=request?.trainingMaxPercent??90;
    if(![85,90].includes(percent))return fail('EXPLICIT_TRAINING_MAX_PERCENT_REQUIRED');
    if(!workspace||!plan||!validatePlanHistory(plan)||!validateCalendar(plan)||!validTrainingMaxRegistry(plan)||
        !key(request?.blockId)||!key(request?.revision)||!int(request?.asOf,1,Number.MAX_SAFE_INTEGER)||
        !['lb','kg'].includes(request.unit)||!fields.every(k=>key(request.identity?.[k]))||
        !source||Object.keys(source).sort().join(',')!=='rowId,workoutId'||!key(source.rowId)||!key(source.workoutId)||
        isUnconfiguredWorkoutIdentity(request.identity))return fail('EXACT_PERCENTAGE_DISCOVERY_SCOPE_REQUIRED');
    const target=rows(plan,request.blockId,request.identity);
    if(!validBlock(target,request.blockId)||target.some(x=>!dayStillToTrain(plan,x.week,x.session.dayId))||
        target[0].protocol.basisKind!=='training_max'||!['531','rippler','jt'].includes(target[0].protocol.scheme)||
        findTrainingMaxBasis(plan,request.blockId,request.identity)||
        requiresSupplementalBasis(plan,request.blockId,request.identity.exerciseId)||
        texasSlots(plan,request.blockId,request.identity.exerciseId).length>=3||
        planWeekHistory(plan).some(w=>w.absoluteWeek<target[0].week.absoluteWeek&&
            w.sessions.some(s=>s.exercises.some(e=>e.slotId===request.identity.slotId&&e.exerciseId===request.identity.exerciseId&&e.prescription?.percentageProtocol))))
        return fail('UNISSUED_INDIVIDUAL_INITIAL_TRAINING_MAX_REQUIRED');
    const observed=reviewDiscoveryActual(workspace,request);
    if(observed.status!=='discovery_actual_ready')return observed;
    const {evidence,load,inventory}=observed;
    const basis={approved:true,planId:plan.id,blockId:request.blockId,kind:'training_max',
        identity:structuredClone(request.identity),revision:request.revision,approvedAt:request.asOf,load,unit:request.unit};
    const forecasts=[];
    for(const x of target){
        const forecast=reviewProtocolLoads({protocol:x.protocol,basis,identity:request.identity,planId:plan.id,
            inventory,asOf:request.asOf});
        if(forecast.status!=='progression_review')return fail('DISCOVERY_PERCENTAGE_STOCK_FORECAST_UNRESOLVED',forecast);
        forecasts.push({weekId:x.week.id,targets:forecast.targets});
    }
    return {status:'percentage_discovery_review',policyVersion:'initial-percentage-discovery-v1',
        evidence,proposedLoad:load,unit:request.unit,forecasts,requiresWorkoutFinish:observed.requiresWorkoutFinish,mayAutoApply:false};
}
// Beginner main + FSL share one conservative initial training max, not
// two independently selected loads. Texas uses working weight, not TM.
export function reviewSharedInitialPercentageDiscovery({workspace,plan,request}={}){
    if(!workspace||!plan||!request||request.groupKind!=='531beg-fsl-v1'||
        !validatePlanHistory(plan)||!validateCalendar(plan)||!validTrainingMaxRegistry(plan)||
        !key(request.blockId)||!key(request.revision)||!Array.isArray(request.groupIdentities)||
        request.groupIdentities.length!==2)return fail('EXACT_SHARED_INITIAL_DISCOVERY_REQUIRED');
    const ids=request.groupIdentities;
    const observed=reviewDiscoveryActual(workspace,{...request,identity:ids[0]});
    if(observed.status!=='discovery_actual_ready')return observed;
    // The canonical group reviewer independently checks both unissued
    // members, exact physical scope, tier order and no predecessor.
    const group=reviewSupplementalGroup({workspace,plan,request:{...request,action:'initialize',
        load:observed.load,trainingMaxPercent:undefined,discoverySource:undefined}});
    if(group.status!=='training_max_review')return group;
    const forecasts=[];
    for(const [i,basis] of group.bases.entries()){
        const bound=reviewGymBinding(workspace,ids[i]);
        if(bound.status!=='gym_binding_ready'||bound.logicalPercentageStock||bound.binding.manualInventory||
            !eq(bound.binding.inventory,observed.inventory))return fail('EXACT_SHARED_DISCOVERY_STOCK_REQUIRED');
        for(const row of rows(plan,request.blockId,ids[i])){
            const forecast=reviewProtocolLoads({protocol:row.protocol,basis,identity:ids[i],planId:plan.id,
                inventory:observed.inventory,asOf:request.asOf});
            if(forecast.status!=='progression_review')return fail('DISCOVERY_PERCENTAGE_STOCK_FORECAST_UNRESOLVED',forecast);
            forecasts.push({weekId:row.week.id,slotId:ids[i].slotId,targets:forecast.targets});
        }
    }
    return {status:'percentage_discovery_review',policyVersion:'initial-percentage-discovery-v1',
        evidence:observed.evidence,proposedLoad:observed.load,unit:request.unit,forecasts,
        bases:group.bases.map(b=>({...b,discovery:structuredClone(observed.evidence)})),
        requiresWorkoutFinish:observed.requiresWorkoutFinish,mayAutoApply:false};
}
// Read-only proposal to reassess an old, still entirely unissued individual
// training max from a NEW completed physical calibration. Never rewrite a
// registered basis in place, infer a safe load, or treat the proposal as
// an approval. Replacement is a separate future reviewed transaction.
export function reviewStaleInitialTrainingMax({workspace,plan,request}={}){
    if(!workspace||workspace.activeWorkout||!plan||!request||!validTrainingMaxRegistry(plan)||
        !validatePlanHistory(plan)||!validateCalendar(plan)||
        !int(request.asOf,1,Number.MAX_SAFE_INTEGER)||!key(request.expectedBasisRevision)||
        !key(request.revision)||!key(request.blockId)||!fields.every(k=>key(request.identity?.[k]))||
        ![85,90].includes(request.trainingMaxPercent))return fail('STALE_MAX_EXACT_REVIEW_REQUIRED');
    const prior=findTrainingMaxBasis(plan,request.blockId,request.identity);
    if(!prior||!same(prior.identity,request.identity)||prior.kind!=='training_max'||prior.unit!==request.unit||
        prior.revision!==request.expectedBasisRevision||prior.revision===request.revision||prior.sharedGroup!==undefined||
        request.asOf-prior.approvedAt<42*86400000||
        (plan.percentageRecalibrations??[]).some(r=>r.blockId===prior.blockId&&r.slotId===prior.identity.slotId))
        return fail('STALE_UNISSUED_INDIVIDUAL_BASIS_REQUIRED');
    const target=rows(plan,request.blockId,request.identity);
    if(!validBlock(target,request.blockId)||target.some(x=>x.week.status!=='planned'||
        !plan.calendar.entries.some(e=>e.weekId===x.week.id&&e.dayId===x.session.dayId&&e.status==='planned'&&!e.workoutId))||
        (workspace.finishedWorkouts??[]).some(w=>w.issuance?.planId===plan.id&&
            w.issuance.exercises?.some(e=>e.percentageProtocol?.blockId===prior.blockId&&e.identity.slotId===prior.identity.slotId)))
        return fail('STALE_MAX_ISSUED_BLOCK_PROTECTED');
    const hypothetical={...structuredClone(plan),trainingMaxBases:plan.trainingMaxBases.filter(b=>b!==prior).map(b=>structuredClone(b))};
    const discovery=reviewInitialPercentageDiscovery({workspace,plan:hypothetical,request});
    if(discovery.status!=='percentage_discovery_review'||discovery.requiresWorkoutFinish||
        discovery.evidence.completedAt<=prior.approvedAt)return fail('FRESH_COMPLETED_MAX_EVIDENCE_REQUIRED',discovery);
    const physical=r=>['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>r.identity?.[k]===request.identity[k]);
    const newer=(workspace.finishedWorkouts??[]).some(w=>w.workoutId!==discovery.evidence.workoutId&&
        w.finishedAt>=discovery.evidence.completedAt&&w.rows?.some(r=>r.kind==='working'&&r.status==='performed'&&physical(r)));
    if(newer)return fail('LATEST_PHYSICAL_MAX_EVIDENCE_REQUIRED');
    return {status:'stale_training_max_review',policyVersion:'stale-initial-training-max-v1',
        workspaceRevision:workspace.revision,planRevision:plan.revision,previousBasis:structuredClone(prior),
        daysSinceApproval:Math.floor((request.asOf-prior.approvedAt)/86400000),
        proposedLoad:discovery.proposedLoad,unit:discovery.unit,evidence:discovery.evidence,
        forecasts:discovery.forecasts,mayApply:false,mayAutoApply:false};
}
// Replacement is an explicit plan operation, not a mutable registry edit.
export function reviewStaleInitialTrainingMaxReplacement({workspace,plan,request}={}){
    const reviewed=reviewStaleInitialTrainingMax({workspace,plan,request});
    if(reviewed.status!=='stale_training_max_review')return reviewed;
    if(request.load!==reviewed.proposedLoad)return fail('EXACT_STALE_MAX_PROPOSAL_REQUIRED');
    const prior=reviewed.previousBasis;
    const lineage=[...(prior.staleReplacement??[]),{revision:prior.revision,load:prior.load,approvedAt:prior.approvedAt}];
    const basis={approved:true,planId:plan.id,blockId:prior.blockId,kind:prior.kind,
        identity:structuredClone(prior.identity),revision:request.revision,approvedAt:request.asOf,load:reviewed.proposedLoad,
        unit:prior.unit,discovery:structuredClone(reviewed.evidence),staleReplacement:lineage};
    const next={...structuredClone(plan),revision:plan.revision+1,trainingMaxBases:plan.trainingMaxBases.map(b=>
        b.blockId===prior.blockId&&b.identity.slotId===prior.identity.slotId?basis:structuredClone(b))};
    if(!validTrainingMaxRegistry(next))return fail('STALE_MAX_REPLACEMENT_REGISTRY_INVALID');
    return {status:'stale_training_max_replacement_review',reviewed,basis,plan:next,mayAutoApply:false};
}
// A conservative reviewed advancement, not an automatic e1RM-driven TM.
// All four prior sessions must replay cleanly, with the same basis.
// Productive top work supplies a ceiling; deload work never supplies one.
export function reviewTrainingMax(input={}){
    const review=reviewEarnedMax(input);
    if(input.request?.action!=='advance'||input.request.groupIdentities!==undefined||input.request.resetLoad!==undefined||!unreadBlock(review))return review;
    const {workspace,plan,request}=input,held=heldMax({workspace,plan,request,predecessor:request.predecessorBlockId,identities:[request.identity],inventory:request.inventory});
    const target=held&&rows(plan,request.blockId,request.identity)[0];
    return target?{status:'training_max_review',policyVersion:'training-max-v1',basis:{approved:true,planId:plan.id,blockId:request.blockId,kind:target.protocol.basisKind,
        identity:structuredClone(request.identity),revision:request.revision,approvedAt:request.asOf,load:held.load/100,unit:request.unit},
        evidence:{...held.evidence,refused:review.detail?.reason??review.reason},mayAutoApply:false}:review;
}
function reviewEarnedMax({workspace,plan,request}={}){
    if(!plan||!validatePlanHistory(plan)||!validateCalendar(plan)||!validTrainingMaxRegistry(plan)||
        !request||!['initialize','advance','recover'].includes(request.action)||
        !key(request.blockId)||!key(request.revision)||!int(request.asOf,1,Number.MAX_SAFE_INTEGER)||
        !['lb','kg'].includes(request.unit)||(request.groupIdentities===undefined&&!fields.every(k=>key(request.identity?.[k])))||
        workspace?.activeWorkout)return fail('INVALID_TRAINING_MAX_REQUEST');
    if(request.trainingMaxPercent!==undefined&&(![85,90].includes(request.trainingMaxPercent)||!(request.action==='initialize'&&request.discoverySource!==undefined&&(request.groupIdentities===undefined||request.groupKind==='531beg-fsl-v1')||request.action==='advance'&&request.discoverySource===undefined)))
        return fail('TRAINING_MAX_PERCENT_INITIAL_DISCOVERY_ONLY');
    if(request.discoverySource!==undefined&&request.groupIdentities!==undefined){
        if(request.action!=='initialize'||request.groupKind!=='531beg-fsl-v1')return fail('INITIAL_INDIVIDUAL_DISCOVERY_ONLY');
        const discovered=reviewSharedInitialPercentageDiscovery({workspace,plan,request});
        if(discovered.status!=='percentage_discovery_review'||discovered.requiresWorkoutFinish||
            loadHundredths(request.load)!==loadHundredths(discovered.proposedLoad))
            return fail('EXACT_FINISHED_SHARED_DISCOVERY_APPROVAL_REQUIRED',discovered);
        return {status:'training_max_review',policyVersion:'supplemental-basis-v1',bases:discovered.bases,
            evidence:{reason:'ATHLETE_APPROVED_DISCOVERED_SHARED_BASIS',discovery:discovered.evidence},mayAutoApply:false};
    }
    if(request.discoverySource!==undefined&&request.action!=='initialize')return fail('INITIAL_INDIVIDUAL_DISCOVERY_ONLY');
    if(request.groupIdentities?.some?.(isUnconfiguredWorkoutIdentity))return fail('LOGICAL_SHARED_PERCENTAGE_UNSUPPORTED');
    if(request.trainingMaxPercent!==undefined&&request.action==='advance'&&request.groupIdentities!==undefined&&request.groupKind!=='531beg-fsl-v1')return fail('RENEWAL_CAPACITY_PERCENT_SCOPE_REQUIRED');
    if(request.groupIdentities!==undefined)return request.groupKind==='531beg-fsl-v1'?
        reviewSupplementalGroup({workspace,plan,request}):request.groupKind===undefined||request.groupKind==='texas-v1'?
            reviewTexasGroup({workspace,plan,request}):fail('UNKNOWN_SHARED_BASIS_GROUP');
    if(requiresSupplementalBasis(plan,request.blockId,request.identity.exerciseId))return fail('SUPPLEMENTAL_SHARED_BASIS_REQUIRED');
    if(texasSlots(plan,request.blockId,request.identity.exerciseId).length>=3)return fail('TEXAS_SHARED_BASIS_REQUIRED');
    const target=rows(plan,request.blockId,request.identity);
    if(!validBlock(target,request.blockId)||target.some(x=>!dayStillToTrain(plan,x.week,x.session.dayId))||
        findTrainingMaxBasis(plan,request.blockId,request.identity))return fail('UNISSUED_UNBOUND_PERCENTAGE_BLOCK_REQUIRED');
    if(request.trainingMaxPercent!==undefined&&request.action==='advance'&&!['531','531beg'].includes(target[0].protocol.scheme))return fail('RENEWAL_CAPACITY_PERCENT_SCOPE_REQUIRED');
    const prior=planWeekHistory(plan).filter(w=>w.absoluteWeek<target[0].week.absoluteWeek);
    const priorBlocks=[...new Set(prior.map(w=>w.blockId))].reverse();
    const predecessor=priorBlocks.find(id=>rows(plan,id,request.identity).some(x=>x.protocol));
    const logical=isUnconfiguredWorkoutIdentity(request.identity);
    if(logical){
        if(!['initialize','advance'].includes(request.action)||!['rippler','jt','gzclp'].includes(target[0].protocol.scheme))return fail('LOGICAL_PERCENTAGE_INITIAL_SCOPE_ONLY');
        const bound=reviewGymBinding(workspace,{...request.identity,manualInventory:request.inventory});
        if(bound.status!=='gym_binding_ready'||!bound.logicalPercentageStock||bound.binding.inventory.unit!==request.unit||!eq(bound.binding.inventory,request.inventory))
            return fail('EXACT_LOGICAL_PERCENTAGE_STOCK_REQUIRED');
    }
    if(request.action==='recover'){
        if(!predecessor||request.predecessorBlockId!==predecessor||prior.at(-1)?.blockId!==predecessor)
            return fail('IMMEDIATE_RECOVERY_PREDECESSOR_REQUIRED');
        const old=rows(plan,predecessor,request.identity);
        if(!validBlock(old,predecessor)||old.some(x=>x.week.status!=='completed'))
            return fail('COMPLETED_RECOVERY_PREDECESSOR_REQUIRED');
        return reviewRecoveredBlock({workspace,plan,request,old,target,predecessor});
    }
    let load,evidence;
    if(request.action==='initialize'){
        // A block passed without a max (every day skipped) has none to go on from.
        if(predecessor&&(plan.trainingMaxBases??[]).some(b=>b.blockId===predecessor&&b.identity.slotId===request.identity.slotId))return fail('PRIOR_PERCENTAGE_BLOCK_REQUIRES_ADVANCEMENT_REVIEW');
        if(target[0].protocol.stage!==undefined&&target[0].protocol.stage!==1)return fail('GZCLP_INITIAL_STAGE_REQUIRED');
        load=loadHundredths(request.load);
        if(!load)return fail('EXPLICIT_TRAINING_MAX_REQUIRED');
        if(request.discoverySource!==undefined){
            const discovery=reviewInitialPercentageDiscovery({workspace,plan,request});
            if(discovery.status!=='percentage_discovery_review'||discovery.requiresWorkoutFinish||load!==loadHundredths(discovery.proposedLoad))
                return fail('EXACT_FINISHED_DISCOVERY_APPROVAL_REQUIRED',discovery);
            evidence={reason:'ATHLETE_APPROVED_DISCOVERED_INITIAL_BASIS',discovery:discovery.evidence};
        }else evidence={reason:'ATHLETE_SELECTED_INITIAL_BASIS'};
    }else if((target[0].protocol.scheme==='gzclp'&&target[0].protocol.stage!==undefined)||['nsuns','madcow','gvt'].includes(target[0].protocol.scheme)){
        const scheme=target[0].protocol.scheme,gz=scheme==='gzclp',ns=scheme==='nsuns';
        if(!gz&&!ns&&target[0].protocol.tier!=='t1')return fail('PRIMARY_RAMP_VOLUME_REQUIRED');
        if(target.length!==1)return fail('SINGLE_EXPOSURE_RENEWAL_BLOCK_REQUIRED');
        if(!predecessor||request.predecessorBlockId!==predecessor)return fail('IMMEDIATE_PERCENTAGE_PREDECESSOR_REQUIRED');
        const old=rows(plan,predecessor,request.identity);
        if(!validBlock(old,predecessor)||old.length!==1||old[0].week.status!=='completed'||
            old[0].protocol.scheme!==target[0].protocol.scheme||(gz&&(old[0].protocol.stage===undefined||old[0].protocol.tier!==target[0].protocol.tier))||
            prior.at(-1)?.blockId!==predecessor||(!gz&&!ns&&(old[0].protocol.tier!=='t1'||old[0].protocol.phase!==target[0].protocol.phase)))return fail(gz?'COMPLETED_GZCLP_STAGE_REQUIRED':ns?'COMPLETED_NSUNS_EXPOSURE_REQUIRED':'COMPLETED_RAMP_VOLUME_EXPOSURE_REQUIRED');
        const x=old[0],entry=plan.calendar?.entries.find(e=>e.weekId===x.week.id&&e.dayId===x.session.dayId);
        const snapshots=workspace.finishedWorkouts??[];
        if(!Array.isArray(snapshots)||snapshots.length>20000||
            new Set(snapshots.map(w=>w.workoutId)).size!==snapshots.length)return fail('INVALID_TRAINING_MAX_HISTORY');
        const snap=snapshots.find(w=>w.workoutId===entry?.workoutId),replay=restoreWorkout(snap);
        if(entry?.status!=='completed'||replay.status!=='session_ready'||replay.state.status!=='finished'||
            replay.state.finishedAt!==snap.finishedAt||!int(snap.finishedAt,1,request.asOf)||
            request.asOf-snap.finishedAt>42*86400000||
            replay.state.issuance.planId!==plan.id||replay.state.issuance.weekId!==x.week.id||
            replay.state.issuance.dayId!==x.session.dayId||replay.state.issuance.shortSession||replay.state.issuance.temporarySession)
            return fail('EXACT_COMPLETED_PROTOCOL_REPLAY_REQUIRED',x.week.id);
        if(clockInterruptedExposure(replay.state,request.identity.slotId))return fail('CLOCK_INTERRUPTED_PROTOCOL_REASSESSMENT_REQUIRED',x.week.id);
        const issued=workoutExerciseBySlot(replay.state,request.identity.slotId);
        const basis=issued?.percentageBasis,registered=findTrainingMaxBasis(plan,predecessor,request.identity);
        if(!issued||!same(issued.identity,request.identity)||!eq(issued.percentageProtocol,x.protocol)||issued.unit!==request.unit||
            !registered||!eq(registered,basis)||request.revision===basis.revision)
            return fail('TRAINING_MAX_BASIS_CHANGED');
        if(!gz&&request.resetLoad!==undefined)return fail(ns?'NSUNS_RESET_REASSESSMENT_REQUIRED':'RAMP_VOLUME_RESET_REASSESSMENT_REQUIRED');
        if(logical&&(!issued.logicalPercentageStock||!eq(issued.percentageInventory,request.inventory)))return fail('LOGICAL_RENEWAL_EXACT_COMPARABLE_STOCK_REQUIRED');
        if(!gz&&!ns&&!eq(issued.percentageInventory,request.inventory))return fail('RAMP_VOLUME_INVENTORY_CHANGED');
        const reviewed=(gz?reviewGzclpProgression:ns?reviewNsunsProgression:reviewRampVolumeProgression)({protocol:x.protocol,basis,inventory:request.inventory,
            working:replay.state.rows.filter(r=>r.kind==='working'&&same(r.identity,request.identity)),
            increment:request.increment,resetLoad:request.resetLoad});
        if(reviewed.status!==(gz?'gzclp_review':ns?'nsuns_review':'ramp_volume_review'))return fail(gz?'GZCLP_PROGRESSION_UNRESOLVED':ns?'NSUNS_PROGRESSION_UNRESOLVED':'RAMP_VOLUME_PROGRESSION_UNRESOLVED',reviewed);
        if(gz&&reviewed.nextStage!==target[0].protocol.stage)return fail('GZCLP_NEXT_STAGE_CONSTRUCTION_REQUIRED',reviewed);
        load=loadHundredths(reviewed.nextLoad);
        evidence={...reviewed,predecessorBlockId:predecessor,previousBasis:structuredClone(basis),workoutId:snap.workoutId};
    }else{
        const wave=['rippler','jt'].includes(target[0].protocol.scheme);
        if(!wave&&!['531','531beg'].includes(target[0].protocol.scheme))return fail('PROTOCOL_SPECIFIC_RENEWAL_REQUIRED');
        if(!predecessor||request.predecessorBlockId!==predecessor)return fail('IMMEDIATE_PERCENTAGE_PREDECESSOR_REQUIRED');
        const old=rows(plan,predecessor,request.identity);
        if(!validBlock(old,predecessor)||old.some(x=>x.week.status!=='completed')||
            old[0].protocol.scheme!==target[0].protocol.scheme||old[0].protocol.tier!==target[0].protocol.tier||(!wave&&target[0].protocol.tier!=='t1'))
            return fail('COMPATIBLE_COMPLETED_MAIN_LIFT_BLOCK_REQUIRED');
        const finished=workspace.finishedWorkouts??[];
        if(!Array.isArray(finished)||finished.length>20000||new Set(finished.map(w=>w.workoutId)).size!==finished.length)
            return fail('INVALID_TRAINING_MAX_HISTORY');
        const snapshots=new Map(finished.map(w=>[w.workoutId,w]));
        if(wave&&(prior.at(-1)?.blockId!==predecessor||request.resetLoad!==undefined||old.length!==target.length||
            ![3,4].includes(old.length)||(target[0].protocol.scheme==='rippler'&&old.length!==3)))return fail('COMPLETE_IMMEDIATE_WAVE_REQUIRED');
        const registeredBasis=findTrainingMaxBasis(plan,predecessor,request.identity);
        const late=wave?registeredBasis?.discovery?.lateEntry:undefined;
        if(late&&(!verifySameWorkoutPercentageBasis(workspace,registeredBasis,request.asOf)||
            !eq(verifiedPercentageLateEntry(workspace,plan,old[1]?.protocol,request.identity,request.inventory,request.asOf),late)))
            return fail('EXACT_PERCENTAGE_OMISSION_REPLAY_REQUIRED');
        const samples=[],exposures=[],clockInterruptedWorkoutIds=[];let basis=null,previousTime=0;
        for(const x of old){
            const entry=plan.calendar?.entries.find(e=>e.weekId===x.week.id&&e.dayId===x.session.dayId);
            const snap=snapshots.get(entry?.workoutId),replay=restoreWorkout(snap);
            if(entry?.status!=='completed'||replay.status!=='session_ready'||replay.state.status!=='finished'||
                replay.state.finishedAt!==snap.finishedAt||!int(snap.finishedAt,previousTime+1,request.asOf)||
                replay.state.issuance.planId!==plan.id||replay.state.issuance.weekId!==x.week.id||
                replay.state.issuance.dayId!==x.session.dayId||replay.state.issuance.shortSession||replay.state.issuance.temporarySession)
                return fail('EXACT_COMPLETED_PROTOCOL_REPLAY_REQUIRED',x.week.id);
            previousTime=snap.finishedAt;
            if(late){
                if(!eq(replay.state,snap))return fail('EXACT_PERCENTAGE_OMISSION_REPLAY_REQUIRED');
                const receipts=workoutReceipts(replay.state);
                if(receipts.status!=='receipts_ready'||!['receipts','extensionReceipts','warmupReceipts'].every(k=>
                    eq(receipts[k],(workspace[k==='receipts'?'coachingReceipts':k]??[]).filter(r=>r.workoutId===snap.workoutId))))
                    return fail('EXACT_LATE_ENTRY_RENEWAL_RECEIPTS_REQUIRED');
                if(x.protocol.week===1){
                    if(snap.workoutId!==late.omittedWorkoutId||snap.partialPercentageCompletion?.eventId!==late.omissionEventId)
                        return fail('EXACT_PERCENTAGE_OMISSION_REPLAY_REQUIRED');
                    exposures.push({protocol:x.protocol,omitted:true,workoutId:snap.workoutId});
                    continue;
                }
            }
            const clockInterrupted=clockInterruptedExposure(replay.state,request.identity.slotId);
            if(clockInterrupted){
                if(wave)return fail('CLOCK_INTERRUPTED_PROTOCOL_REASSESSMENT_REQUIRED',x.week.id);
                clockInterruptedWorkoutIds.push(snap.workoutId);
            }
            const issued=workoutExerciseBySlot(replay.state,request.identity.slotId);
            if(!issued||!same(issued.identity,request.identity)||!eq(issued.percentageProtocol,x.protocol)||issued.unit!==request.unit||
                (basis&&!eq(basis,issued.percentageBasis)))return fail('TRAINING_MAX_BASIS_CHANGED');
            basis=issued.percentageBasis;
            if(logical&&issued.logicalPercentageStock!==true)return fail('LOGICAL_RENEWAL_EXACT_COMPARABLE_STOCK_REQUIRED');
            if(wave&&!eq(issued.percentageInventory,request.inventory))return fail('WAVE_INVENTORY_CHANGED');
            const work=replay.state.rows.filter(r=>r.kind==='working'&&same(r.identity,request.identity));
            if(wave){exposures.push({protocol:x.protocol,working:work,workoutId:snap.workoutId});continue;}
            if(work.length!==x.protocol.rows.length||work.some(r=>r.status!=='performed'||r.target.owner!=='prescription'||
                r.actual.load!==r.issuedTarget.load||r.actual.reps<r.issuedTarget.reps||
                !int(r.actual.rir,r.issuedTarget.rir,10)||r.actual.pain||r.actual.interrupted||
                r.actual.nonComparable||r.actual.techniqueBreakdown))
                return fail('SUCCESSFUL_PROTOCOL_EFFORT_REQUIRED',x.week.id);
            const top=work.at(-1).actual,n=x.protocol.deload||clockInterrupted?null:estimateStrengthNumerator(top);
            if(!x.protocol.deload&&!clockInterrupted&&n===null)return fail('RELIABLE_PRODUCTIVE_PROTOCOL_EFFORT_REQUIRED');
            samples.push({workoutId:snap.workoutId,week:x.protocol.week,load:top.load,reps:top.reps,rir:top.rir,
                estimated1RM:n===null?null:n/3000,numerator:n});
        }
        const previous=loadHundredths(basis?.load),registered=findTrainingMaxBasis(plan,predecessor,request.identity);
        if(!previous||basis.unit!==request.unit||request.revision===basis.revision||
            (wave&&!registered)||(registered&&!eq(registered,basis))||request.asOf-previousTime>42*86400000)
            return fail('STALE_OR_INCOMPATIBLE_TRAINING_MAX');
        if(wave){
            const reviewed=reviewWaveRenewal({exposures,nextProtocols:target.map(x=>x.protocol),basis,
                inventory:request.inventory,increment:request.increment,...(late?{verifiedLateEntry:late}:{})});
            if(reviewed.status!=='wave_renewal_review')return fail('WAVE_RENEWAL_UNRESOLVED',reviewed);
            load=loadHundredths(reviewed.nextLoad);
            evidence={...reviewed,predecessorBlockId:predecessor,previousBasis:structuredClone(basis),
                workoutIds:exposures.map(x=>x.workoutId)};
        }else{
        const step=loadHundredths(request.increment);
        // Athlete chooses a small nominal step; never use stock rounding
        // to enlarge the training max. At least two productive estimates
        // must support 90% of capacity, and latest productive work too.
        if(!step||step>(request.unit==='lb'?1000:500)||step*100>previous*5)
            return fail('BOUNDED_TRAINING_MAX_INCREMENT_REQUIRED');
        const productiveInterrupted=samples.slice(0,3).some(s=>s.numerator===null);
        const estimates=samples.slice(0,3).map(s=>s.numerator).sort((a,b)=>a-b);
        const cap=productiveInterrupted?null:Math.floor(Math.min(estimates[1],samples[2].numerator)*(request.trainingMaxPercent??90)/3000);
        load=cap!==null&&previous+step<=cap?previous+step:previous;
        evidence={reason:productiveInterrupted?'TRAINING_MAX_HOLD_CLOCK_INTERRUPTION':load>previous?'TRAINING_MAX_EARNED_INCREMENT':'TRAINING_MAX_HOLD_CAPACITY',
            predecessorBlockId:predecessor,previousBasis:structuredClone(basis),samples,
            supportedTrainingMax:cap===null?null:cap/100,requestedIncrement:step/100,
            ...(request.trainingMaxPercent!==undefined?{renewalCapacityPercent:request.trainingMaxPercent}:{}),
            ...(clockInterruptedWorkoutIds.length?{clockInterruptedWorkoutIds}: {})};
        }
    }
    const basis={approved:true,planId:plan.id,blockId:request.blockId,kind:target[0].protocol.basisKind,
        identity:structuredClone(request.identity),revision:request.revision,approvedAt:request.asOf,load:load/100,unit:request.unit,
        ...(evidence.discovery?{discovery:structuredClone(evidence.discovery)}:{}),
        ...(evidence.renewalCapacityPercent!==undefined?{renewalCapacityPercent:evidence.renewalCapacityPercent}:{})};
    if(logical&&target.some(x=>reviewProtocolLoads({protocol:x.protocol,basis,identity:request.identity,planId:plan.id,inventory:request.inventory,asOf:request.asOf}).status!=='progression_review'))
        return fail('LOGICAL_PERCENTAGE_STOCK_FORECAST_UNRESOLVED');
    return {status:'training_max_review',policyVersion:'training-max-v1',basis,evidence,mayAutoApply:false};
}

// An unissued, individually owned initial block may be rebound. Never
// transfer a numerical training max, discard a completed exposure, or
// silently split a shared basis. Active and mid-block replacements need
// a different authority because their historical basis must survive.
export function reviewInitialPercentageEquipmentRebind({workspace,plan,request}={}){
    if(!workspace||workspace.activeWorkout||!plan||!validatePlanHistory(plan)||!validateCalendar(plan)||
        !validTrainingMaxRegistry(plan)||!request||!key(request.blockId)||!key(request.revision)||
        !int(request.asOf,1,Number.MAX_SAFE_INTEGER)||!fields.every(k=>key(request.identity?.[k])))
        return fail('INVALID_PERCENTAGE_EQUIPMENT_REBIND');
    const prior=findTrainingMaxBasis(plan,request.blockId,request.identity);
    if(!prior||prior.discovery!==undefined||prior.sharedGroup!==undefined||prior.revision!==request.expectedBasisRevision||
        prior.revision===request.revision||request.asOf<=prior.approvedAt||
        prior.unit!==request.unit||same(prior.identity,request.identity)||
        prior.identity.exerciseId!==request.identity.exerciseId||prior.identity.gymId!==request.identity.gymId||
        (plan.percentageRecalibrations??[]).some(r=>r.blockId===request.blockId&&r.slotId===request.identity.slotId))
        return fail('EXACT_INDIVIDUAL_INITIAL_BASIS_REQUIRED');
    const target=rows(plan,request.blockId,request.identity);
    if(!validBlock(target,request.blockId)||target.some(x=>x.week.status!=='planned'||
        !plan.calendar.entries.some(e=>e.weekId===x.week.id&&e.dayId===x.session.dayId&&e.status==='planned'))||
        planWeekHistory(plan).some(w=>w.absoluteWeek<target[0].week.absoluteWeek&&
            w.sessions.some(s=>s.exercises.some(e=>e.slotId===request.identity.slotId&&e.prescription?.percentageProtocol)))||
        (workspace.coachingReceipts??[]).some(r=>r.identity?.slotId===request.identity.slotId&&r.identity?.exerciseId===request.identity.exerciseId)||
        (workspace.finishedWorkouts??[]).some(w=>w.issuance?.exercises?.some(e=>e.identity?.slotId===request.identity.slotId&&e.identity?.exerciseId===request.identity.exerciseId)))
        return fail('UNISSUED_INITIAL_PERCENTAGE_BLOCK_REQUIRED');
    const bound=reviewGymBinding(workspace,{slotId:request.identity.slotId,exerciseId:request.identity.exerciseId,
        gymId:request.identity.gymId,equipmentInstanceId:request.identity.equipmentInstanceId,attachmentId:request.identity.attachmentId});
    if(bound.status!=='gym_binding_ready')return fail('EXACT_DESTINATION_GYM_BINDING_REQUIRED',bound);
    const {inventory,...identity}=bound.binding;
    if(!same({exerciseId:request.identity.exerciseId,...identity},request.identity)||inventory.unit!==request.unit||
        !loadHundredths(request.load))return fail('EXPLICIT_DESTINATION_BASIS_REQUIRED');
    const basis={...structuredClone(prior),identity:structuredClone(request.identity),revision:request.revision,
        approvedAt:request.asOf,load:request.load};
    const forecasts=[];
    for(const x of target){
        const r=reviewProtocolLoads({protocol:x.protocol,basis,identity:request.identity,planId:plan.id,inventory,asOf:request.asOf});
        if(r.status!=='progression_review')return fail('DESTINATION_PERCENTAGE_STOCK_UNAVAILABLE',r);
        forecasts.push({week:x.protocol.week,targets:r.targets});
    }
    const next={...structuredClone(plan),revision:plan.revision+1,trainingMaxBases:plan.trainingMaxBases.map(b=>
        b.blockId===prior.blockId&&b.identity.slotId===prior.identity.slotId?basis:structuredClone(b))};
    if(!validTrainingMaxRegistry(next))return fail('DESTINATION_BASIS_REGISTRY_INVALID');
    return {status:'percentage_equipment_rebind_review',policyVersion:'initial-percentage-equipment-rebind-v1',
        previousBasis:structuredClone(prior),basis,inventory:structuredClone(inventory),forecasts,plan:next,mayAutoApply:false};
}
