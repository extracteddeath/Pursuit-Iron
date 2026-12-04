import {resolveLoadInventory,loadHundredths} from './load-inventory.mjs';
import {reviewProgression} from './double-progression.mjs';
import {nonComparable} from './load-transition.mjs';
import {validEquipmentReceiptPartition,outsideEquipmentPosition} from './mixed-equipment-receipts.mjs';
const fail=reason=>({status:'equipment_switch_unresolved',reason});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const keys=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const key=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const equalIdentity=(a,b)=>keys.every(k=>a?.[k]===b?.[k]);
// Safe first scope: an unstarted ordinary isolation slot. The immutable
// issuance stays in the event stream. No work, technique, warmup, manual
// target, group, temporary or strength prescription can be rewritten.
export function reviewUnstartedEquipmentSwitch(state,request){
    if(state?.status!=='active'||request?.expectedRevision!==state.revision||
        !key(request.slotId)||!keys.every(k=>key(request.identity?.[k])))
        return fail('INVALID_OR_STALE_EQUIPMENT_SWITCH');
    const ex=state.issuance.exercises.find(e=>e.identity.slotId===request.slotId),
        rows=state.rows.filter(r=>r.identity.slotId===request.slotId);
    if(!ex||!rows.length||!['hypertrophy_isolation','hypertrophy_compound'].includes(ex.role)||
        !['double','dynamic'].includes(ex.progressionContext?.method)||
        ex.progressionContext.sets!==rows.length||ex.technique||ex.strengthScheme||ex.percentageProtocol||
        ex.legacyPercentage||ex.livePolicy||ex.manualEffort||ex.temporaryLoad||ex.interruptionReturn||
        ex.amplifierHold||ex.amplifierReentry||state.issuance.shortSession||state.issuance.temporarySession||
        state.issuance.interruptionReturn||state.executionGroups?.some(g=>g.optionIds.includes(request.slotId)))
        return fail('SPECIALIZED_EQUIPMENT_SWITCH_REVIEW_REQUIRED');
    const pending=rows.filter(r=>r.status==='pending'),resolved=rows.filter(r=>r.status!=='pending'),partial=resolved.length>0;
    if(partial&&(request.allowPartial!==true||!pending.length||resolved.some(r=>r.status!=='performed')||
        rows.some((r,i)=>i<resolved.length?r.status!=='performed':r.status!=='pending')))
        return fail('UNSTARTED_ORDINARY_WORK_REQUIRED');
    if(rows.some(r=>r.kind!=='working'||r.target.owner!=='prescription'||
        r.issuedTarget.owner!=='prescription'||!same(r.target,r.issuedTarget)||
        r.issuedTarget.repBridge||r.issuedTarget.amrap||r.issuedTarget.percentage||r.issuedTarget.failure))
        return fail('UNSTARTED_ORDINARY_WORK_REQUIRED');
    if(!pending.length)return fail('UNSTARTED_ORDINARY_WORK_REQUIRED');
    const from=pending[0].identity,to=request.identity;
    if(pending.some(r=>!equalIdentity(r.identity,from))||rows.some(r=>r.identity.exerciseId!==from.exerciseId||r.identity.gymId!==from.gymId||r.identity.slotId!==from.slotId)||from.exerciseId!==to.exerciseId||
        from.slotId!==to.slotId||equalIdentity(from,to))return fail('DISTINCT_SAME_MOVEMENT_EQUIPMENT_REQUIRED');
    // Changing a slot within a workout must not silently change gyms.
    if(from.gymId!==to.gymId)return fail('MID_WORKOUT_GYM_CHANGE_REQUIRES_REVIEW');
    const stock=resolveLoadInventory(request.inventory),load=loadHundredths(request.calibrationLoad);
    if(stock.status!=='inventory_ready')return fail('EXACT_NEW_EQUIPMENT_CALIBRATION_REQUIRED');
    if(stock.unit!==rows[0].issuedTarget.unit)return fail('MID_WORKOUT_UNIT_CHANGE_REQUIRES_REVIEW');
    let evidence=null,targets;
    const local=resolved.filter(r=>equalIdentity(r.identity,to));
    if(local.length){
        if(request.historyReceipt!==undefined||request.historyPartition!==undefined||request.calibrationLoad!==undefined)
            return fail('CURRENT_EQUIPMENT_ACTUALS_TAKE_PRECEDENCE');
        if(local.some(r=>!r.actual||r.actual.unit!==stock.unit||nonComparable(r.actual)||r.actual.recordIneligible||
            !Number.isInteger(r.actual.reps)||r.actual.reps<ex.progressionContext.reps[0]||
            !Number.isInteger(r.actual.rir)||r.actual.rir<ex.progressionContext.rir||
            !stock.loads.includes(loadHundredths(r.actual.load))||r.actual.load<=0))
            return fail('CURRENT_EQUIPMENT_ACTUAL_REVIEW_REQUIRED');
        const held=Math.min(...local.map(r=>r.actual.load));
        targets=pending.map(r=>({rowId:r.id,target:{...structuredClone(r.issuedTarget),load:held,
            reps:ex.progressionContext.reps[0],rir:ex.progressionContext.rir}}));
        evidence={currentActualRowIds:local.map(r=>r.id),progressionReason:'HOLD_CURRENT_WORKOUT_EQUIPMENT_LOAD'};
    }else if(request.historyReceipt!==undefined){
        const h=request.historyReceipt,c=ex.progressionContext;
        if(!h||request.calibrationLoad!==undefined||!equalIdentity(h.identity,to)||h.unit!==stock.unit||
            !same(h.progressionContext,c)||h.verified!==true||h.completed!==true||
            h.plannedWorkingSets!==rows.length||!Array.isArray(h.sets)||h.sets.length!==rows.length||
            h.sets.some(s=>!outsideEquipmentPosition(s)&&(s.status!=='performed'||nonComparable(s)||s.recordIneligible||s.rir===null))||
            h.shortened||h.timeLimitedSession||h.temporarySession||h.temporaryLoad||h.interruptionReturn||
            h.manualEffort||h.strengthScheme||h.percentageProtocol||h.legacyPercentage||h.clockInterruptedExposure)
            return fail('EXISTING_EQUIPMENT_HISTORY_REQUIRES_SPECIALIZED_REVIEW');
        const partition=request.historyPartition;
        if(h.mixedEquipment===true?(!validEquipmentReceiptPartition(partition)||!partition.some(r=>same(r,h))):partition!==undefined)
            return fail('EXISTING_EQUIPMENT_PARTITION_REVIEW_REQUIRED');
        const reviewed=reviewProgression({identity:to,prescription:{...c},progressionContext:c,
            loadingMode:'external_load',inventory:request.inventory,asOf:state.issuance.issuedAt,history:partition??[h]});
        if(reviewed.status!=='progression_review'||reviewed.referenceId!==h.receiptId||
            reviewed.targets.length!==rows.length||reviewed.targets.some(t=>t.repBridge||t.load<=0||!stock.loads.includes(loadHundredths(t.load))))
            return fail('EXISTING_EQUIPMENT_PROGRESSION_REVIEW_REQUIRED');
        targets=pending.map(r=>({rowId:r.id,target:{...structuredClone(r.issuedTarget),
            load:reviewed.targets[r.position-1].load,reps:reviewed.targets[r.position-1].reps,rir:reviewed.targets[r.position-1].rir}}));
        evidence={historyReceipt:structuredClone(h),...(partition?{historyPartition:structuredClone(partition)}:{}),progressionReason:reviewed.reason,referenceId:h.receiptId};
    }else{
        if(load===null||load<=0||!stock.loads.includes(load))return fail('EXACT_NEW_EQUIPMENT_CALIBRATION_REQUIRED');
        targets=pending.map(r=>({rowId:r.id,target:{...structuredClone(r.issuedTarget),
            load:load/100,reps:ex.progressionContext.reps[0],rir:ex.progressionContext.rir}}));
    }
    return {status:'equipment_switch_review',policyVersion:'unstarted-equipment-switch-v1',
        workoutId:state.workoutId,revision:state.revision,slotId:request.slotId,
        ...(partial?{partial:true,preservedRowIds:resolved.map(r=>r.id)}:{}),
        from:structuredClone(from),identity:structuredClone(to),inventory:structuredClone(request.inventory),
        ...(evidence?evidence:{calibrationLoad:load/100}),targets,mayAutoApply:false};
}
export function applyUnstartedEquipmentSwitch(state,event){
    const q=event?.review;
    if(event.approved!==true||q?.status!=='equipment_switch_review')
        return fail('EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    const fresh=reviewUnstartedEquipmentSwitch(state,{expectedRevision:state.revision,slotId:q.slotId,
        identity:q.identity,inventory:q.inventory,calibrationLoad:q.calibrationLoad,historyReceipt:q.historyReceipt,historyPartition:q.historyPartition,allowPartial:q.partial===true});
    if(fresh.status!=='equipment_switch_review')return fresh;
    if(!same(fresh,q))return fail('EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    const next=structuredClone(state);
    for(const t of q.targets){
        const row=next.rows.find(r=>r.id===t.rowId);
        row.identity=structuredClone(q.identity);
        row.issuedTarget=structuredClone(t.target);row.target=structuredClone(t.target);
    }
    return {status:'equipment_switch_applied',state:next};
}
