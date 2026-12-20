import {resolveLoadInventory,loadHundredths} from './load-inventory.mjs';
import {reviewProgression} from './double-progression.mjs';
import {nonComparable} from './load-transition.mjs';
import {reviewWarmups} from './warmup-policy.mjs';
import {validStrengthScheme,reviewTopBackoff} from './strength-scheme.mjs';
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
    if(state.events.some(e=>e.type==='edit_manual_warmup'&&e.warmupChange?.slotId===request.slotId))return fail('MANUAL_WARMUP_EQUIPMENT_REVIEW_REQUIRED');
    const warmups=rows.filter(r=>r.kind==='warmup'),working=rows.filter(r=>r.kind==='working');
    const ordinary=['hypertrophy_isolation','hypertrophy_compound'].includes(ex?.role);
    const straightStrength=['primary_strength','secondary_strength'].includes(ex?.role)&&
        ex?.progressionContext?.method==='double'&&!ex.progressionContext.straightCurve&&
        ['strength_accumulation','hypertrophy_accumulation','mixed_accumulation','foundation'].includes(ex.progressionContext.phase);
    const topBackoff=ex?.role==='primary_strength'&&validStrengthScheme(ex.strengthScheme)&&
        ex.strengthScheme.phase==='strength_accumulation'&&(!ex.strengthScheme.curve||ex.strengthScheme.curve.week===1);
    if(!ex||!working.length||(!ordinary&&!straightStrength&&!topBackoff)||
        (topBackoff?ex.strengthScheme.sets!==working.length:(!['double','dynamic'].includes(ex.progressionContext?.method)||
        ex.progressionContext.sets!==working.length))||ex.percentageProtocol||
        ex.legacyPercentage||ex.manualEffort||ex.temporaryLoad||ex.interruptionReturn||
        ex.amplifierHold||ex.amplifierReentry||state.issuance.shortSession||state.issuance.temporarySession||
        state.issuance.interruptionReturn||state.executionGroups?.some(g=>g.optionIds.includes(request.slotId)))
        return fail('SPECIALIZED_EQUIPMENT_SWITCH_REVIEW_REQUIRED');
    // Strength slots with warmups are eligible only before the first
    // warmup or working set. Keep the original number of row identities;
    // changed ramp length requires a separate insertion/omission review.
    if(topBackoff&&(request.allowTopBackoff!==true||request.historyPartition!==undefined||
        request.calibrationLoad!==undefined||rows.some(r=>r.kind==='working'&&r.status!=='pending')))
        return fail('NEW_TOP_BACKOFF_BASIS_REVIEW_REQUIRED');
    if(!topBackoff&&request.strengthBasis!==undefined)return fail('STRENGTH_BASIS_NOT_APPLICABLE');
    if(ex.technique&&(request.allowTechnique!==true||!ordinary||rows.some(r=>r.status!=='pending')||request.historyReceipt!==undefined))
        return fail('UNSTARTED_NEW_EQUIPMENT_TECHNIQUE_REVIEW_REQUIRED');
    if(ex.livePolicy&&request.allowLiveCoaching!==true)return fail('EQUIPMENT_LIVE_POLICY_REVIEW_REQUIRED');
    const completedWarmups=warmups.filter(r=>r.status!=='pending'),pendingWarmups=warmups.filter(r=>r.status==='pending');
    const restartingWarmups=completedWarmups.length>0;
    if((warmups.length||straightStrength||topBackoff)&&(request.allowWarmups!==true||working.some(r=>r.status!=='pending')||
        (restartingWarmups&&(request.allowWarmupRestart!==true||completedWarmups.some(r=>r.status!=='performed')||
            warmups.some((r,i)=>i<completedWarmups.length?r.status!=='performed':r.status!=='pending')))))
        return fail('UNSTARTED_WARMUP_EQUIPMENT_REVIEW_REQUIRED');
    if(rows.length!==warmups.length+working.length)return fail('SPECIALIZED_EQUIPMENT_SWITCH_REVIEW_REQUIRED');
    const pending=working.filter(r=>r.status==='pending'),resolved=working.filter(r=>r.status!=='pending'),partial=resolved.length>0;
    if(partial&&(request.allowPartial!==true||!pending.length||resolved.some(r=>r.status!=='performed')||
        working.some((r,i)=>i<resolved.length?r.status!=='performed':r.status!=='pending')))
        return fail('UNSTARTED_ORDINARY_WORK_REQUIRED');
    if(rows.some(r=>r.target.owner!=='prescription'||
        r.issuedTarget.owner!=='prescription'||!same(r.target,r.issuedTarget)||
        r.issuedTarget.repBridge||r.issuedTarget.amrap||r.issuedTarget.percentage||r.issuedTarget.failure))
        return fail('UNSTARTED_ORDINARY_WORK_REQUIRED');
    if(!pending.length)return fail('UNSTARTED_ORDINARY_WORK_REQUIRED');
    const from=pending[0].identity,to=request.identity;
    if([...pending,...pendingWarmups].some(r=>!equalIdentity(r.identity,from))||rows.some(r=>r.identity.exerciseId!==from.exerciseId||r.identity.gymId!==from.gymId||r.identity.slotId!==from.slotId)||from.exerciseId!==to.exerciseId||
        from.slotId!==to.slotId||equalIdentity(from,to))return fail('DISTINCT_SAME_MOVEMENT_EQUIPMENT_REQUIRED');
    // Changing a slot within a workout must not silently change gyms.
    if(from.gymId!==to.gymId)return fail('MID_WORKOUT_GYM_CHANGE_REQUIRES_REVIEW');
    const stock=resolveLoadInventory(request.inventory),load=loadHundredths(request.calibrationLoad);
    if(stock.status!=='inventory_ready')return fail('EXACT_NEW_EQUIPMENT_CALIBRATION_REQUIRED');
    if(stock.unit!==rows[0].issuedTarget.unit)return fail('MID_WORKOUT_UNIT_CHANGE_REQUIRES_REVIEW');
    let evidence=null,targets;
    const local=resolved.filter(r=>equalIdentity(r.identity,to));
    if(topBackoff){
        const basis=request.strengthBasis;
        const h=request.historyReceipt;
        if(h&&(!equalIdentity(h.identity,to)||h.unit!==stock.unit||h.verified!==true||h.completed!==true||
            !validStrengthScheme(h.strengthScheme)||h.mixedEquipment||h.shortened||h.timeLimitedSession||h.temporarySession||
            h.temporaryLoad||h.interruptionReturn||h.manualEffort||h.clockInterruptedExposure||h.percentageProtocol||
            h.plannedWorkingSets!==h.strengthScheme.sets||!Array.isArray(h.sets)||h.sets.length!==h.plannedWorkingSets||
            h.sets.some(r=>r.status!=='performed'||nonComparable(r)||r.recordIneligible||r.rir===null)))
            return fail('EXISTING_EQUIPMENT_HISTORY_REQUIRES_SPECIALIZED_REVIEW');
        if((!h||basis!==undefined)&&(!basis||!equalIdentity(basis.identity,to)||basis.referenceReceiptId!==(h?.receiptId??null)||basis.approved!==true))
            return fail('NEW_TOP_BACKOFF_BASIS_REVIEW_REQUIRED');
        const reviewed=reviewTopBackoff({scheme:ex.strengthScheme,identity:to,inventory:request.inventory,
            basis,history:h?[h]:[],asOf:state.issuance.issuedAt});
        if(reviewed.status!=='progression_review'||reviewed.targets.length!==working.length)
            return fail(reviewed.reason??'NEW_TOP_BACKOFF_BASIS_REVIEW_REQUIRED');
        targets=pending.map((r,i)=>{const {position,...prescription}=reviewed.targets[i];
            return {rowId:r.id,target:{...structuredClone(r.issuedTarget),...prescription}};});
        evidence={...(basis!==undefined?{strengthBasis:structuredClone(basis)}:{}),...(h?{historyReceipt:structuredClone(h)}:{}),progressionReason:reviewed.reason,referenceId:reviewed.referenceId};
    }else if(local.length){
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
            h.plannedWorkingSets!==working.length||!Array.isArray(h.sets)||h.sets.length!==working.length||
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
            reviewed.targets.length!==working.length||reviewed.targets.some(t=>t.repBridge||t.load<=0||!stock.loads.includes(loadHundredths(t.load))))
            return fail('EXISTING_EQUIPMENT_PROGRESSION_REVIEW_REQUIRED');
        targets=pending.map(r=>({rowId:r.id,target:{...structuredClone(r.issuedTarget),
            load:reviewed.targets[r.position-1].load,reps:reviewed.targets[r.position-1].reps,rir:reviewed.targets[r.position-1].rir}}));
        evidence={historyReceipt:structuredClone(h),...(partition?{historyPartition:structuredClone(partition)}:{}),progressionReason:reviewed.reason,referenceId:h.receiptId};
    }else{
        if(load===null||load<=0||!stock.loads.includes(load))return fail('EXACT_NEW_EQUIPMENT_CALIBRATION_REQUIRED');
        targets=pending.map(r=>({rowId:r.id,target:{...structuredClone(r.issuedTarget),
            load:load/100,reps:ex.progressionContext.reps[0],rir:ex.progressionContext.rir}}));
    }
    let rampReplacement;
    const rampWasEnabled=ex.warmupsEnabled===true||ex.targets.some(t=>t.kind==='warmup');
    if(rampWasEnabled){
        const ramp=reviewWarmups({role:ex.role,workingTargets:targets.map(t=>t.target),inventory:request.inventory,enabled:true});
        if(ramp.status!=='warmup_ready')return fail('EQUIPMENT_WARMUP_ROW_COUNT_REVIEW_REQUIRED');
        if(restartingWarmups||ramp.targets.length!==pendingWarmups.length){
            if(!restartingWarmups&&request.allowRampResize!==true)return fail('EQUIPMENT_WARMUP_ROW_COUNT_REVIEW_REQUIRED');
            rampReplacement={removedRowIds:pendingWarmups.map(r=>r.id),addedRows:ramp.targets.map((target,i)=>({
                id:JSON.stringify([request.slotId,'equipment-warmup',state.revision,i+1]),
                identity:structuredClone(to),kind:'warmup',position:null,issuedTarget:structuredClone(target),
                target:structuredClone(target),status:'pending',actual:null,completedAt:null}))};
            if(rampReplacement.addedRows.some(r=>state.rows.some(x=>x.id===r.id)))return fail('EQUIPMENT_WARMUP_ID_CONFLICT');
        }else targets=[...pendingWarmups.map((r,i)=>({rowId:r.id,target:ramp.targets[i]})),...targets];
    }
    return {status:'equipment_switch_review',policyVersion:'unstarted-equipment-switch-v1',
        workoutId:state.workoutId,revision:state.revision,slotId:request.slotId,
        ...(partial?{partial:true,preservedRowIds:resolved.map(r=>r.id)}:{}),
        ...(straightStrength||topBackoff||warmups.length?{warmupAware:true}:{}),
        ...(topBackoff?{topBackoffAware:true}:{}),
        ...(restartingWarmups?{warmupRestart:true,preservedWarmupRowIds:completedWarmups.map(r=>r.id)}:{}),
        ...(ex.technique?{techniqueInventory:structuredClone(request.inventory)}:{}),
        ...(ex.livePolicy?{liveInventory:structuredClone(request.inventory)}:{}),
        ...(rampReplacement?{rampReplacement}:{}),
        from:structuredClone(from),identity:structuredClone(to),inventory:structuredClone(request.inventory),
        ...(evidence?evidence:{calibrationLoad:load/100}),targets,mayAutoApply:false};
}
export function applyUnstartedEquipmentSwitch(state,event){
    const q=event?.review;
    if(event.approved!==true||q?.status!=='equipment_switch_review')
        return fail('EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    const fresh=reviewUnstartedEquipmentSwitch(state,{expectedRevision:state.revision,slotId:q.slotId,
        identity:q.identity,inventory:q.inventory,calibrationLoad:q.calibrationLoad,historyReceipt:q.historyReceipt,historyPartition:q.historyPartition,allowPartial:q.partial===true,allowWarmups:q.warmupAware===true,allowRampResize:q.rampReplacement!==undefined,allowWarmupRestart:q.warmupRestart===true,allowTechnique:q.techniqueInventory!==undefined,allowLiveCoaching:q.liveInventory!==undefined,allowTopBackoff:q.topBackoffAware===true,strengthBasis:q.strengthBasis});
    if(fresh.status!=='equipment_switch_review')return fresh;
    if(!same(fresh,q))return fail('EXACT_EQUIPMENT_SWITCH_APPROVAL_REQUIRED');
    const next=structuredClone(state);
    for(const t of q.targets){
        const row=next.rows.find(r=>r.id===t.rowId);
        row.identity=structuredClone(q.identity);
        row.issuedTarget=structuredClone(t.target);row.target=structuredClone(t.target);
    }
    if(q.rampReplacement){
        const removed=new Set(q.rampReplacement.removedRowIds);
        next.rows=next.rows.filter(r=>!removed.has(r.id));
        const index=next.rows.findIndex(r=>r.identity.slotId===q.slotId&&r.kind==='working');
        next.rows.splice(index,0,...structuredClone(q.rampReplacement.addedRows));
    }
    return {status:'equipment_switch_applied',state:next};
}

// Effective switch stack; an undone proposal is historical evidence,
// not an active equipment assignment. No recursive replay is needed.
export function effectiveEquipmentSwitches(events,slotId){
    const stack=[];
    for(const e of events??[]){
        if(e.type==='switch_equipment'&&e.review?.slotId===slotId)stack.push(e);
        else if(e.type==='undo_equipment_switch'&&e.review?.slotId===slotId){
            if(stack.at(-1)?.id!==e.review.sourceEventId)return null;
            stack.pop();
        }
    }
    return stack;
}
export function equipmentAssignmentProjection(issuance,events,slotId){
    const ex=issuance?.exercises?.find(e=>e.identity.slotId===slotId);
    if(!ex)return null;
    const stack=effectiveEquipmentSwitches(events,slotId);
    if(!stack)return null;
    const rows=new Map(ex.targets.map((target,i)=>[JSON.stringify([slotId,i+1]),
        {rowId:JSON.stringify([slotId,i+1]),identity:structuredClone(ex.identity),target:structuredClone(target)}]));
    for(const e of stack){
        for(const t of e.review.targets??[]){
            if(!rows.has(t.rowId))return null;
            rows.set(t.rowId,{rowId:t.rowId,identity:structuredClone(e.review.identity),target:structuredClone(t.target)});
        }
        if(e.review.rampReplacement){
            for(const id of e.review.rampReplacement.removedRowIds)if(!rows.delete(id))return null;
            for(const r of e.review.rampReplacement.addedRows){
                if(rows.has(r.id))return null;
                rows.set(r.id,{rowId:r.id,identity:structuredClone(r.identity),target:structuredClone(r.target)});
            }
        }
    }
    return rows;
}
export function reviewEquipmentSwitchUndo(state,request){
    if(state?.status!=='active'||request?.expectedRevision!==state.revision||!key(request.slotId))
        return fail('INVALID_OR_STALE_EQUIPMENT_UNDO');
    const stack=effectiveEquipmentSwitches(state.events,request.slotId),source=stack?.at(-1);
    if(!source||source.id!==request.sourceEventId)return fail('LATEST_EQUIPMENT_SWITCH_REQUIRED');
    const switched=source.review,affected=new Set(switched.targets.map(t=>t.rowId));
    const inserted=switched.rampReplacement?.addedRows??[],removed=switched.rampReplacement?.removedRowIds??[];
    const touched=new Set([...affected,...inserted.map(r=>r.id),...removed]);
    // Preserve unrelated events and timers. Any action on a switched
    // row after approval (including a completed then unchecked row)
    // requires a separate decision rather than a silent reversal.
    const index=state.events.findIndex(e=>e.id===source.id);
    const later=state.events.slice(index+1);
    if(later.some(e=>touched.has(e.rowId)||
        e.type==='switch_equipment'&&e.review?.slotId===request.slotId&&
        effectiveEquipmentSwitches(state.events,request.slotId)?.some(x=>x.id===e.id)))
        return fail('EQUIPMENT_SWITCH_ROWS_CHANGED');
    for(const t of switched.targets){
        const row=state.rows.find(r=>r.id===t.rowId);
        if(!row||row.status!=='pending'||row.actual!==null||row.completedAt!==null||
            !equalIdentity(row.identity,switched.identity)||!same(row.issuedTarget,t.target)||!same(row.target,t.target))
            return fail('EQUIPMENT_SWITCH_ROWS_CHANGED');
    }
    if(inserted.some(r=>!same(state.rows.find(x=>x.id===r.id),r))||removed.some(id=>state.rows.some(r=>r.id===id)))
        return fail('EQUIPMENT_SWITCH_ROWS_CHANGED');
    const before=equipmentAssignmentProjection(state.issuance,state.events.slice(0,index),request.slotId);
    if(!before||[...affected,...removed].some(id=>!before.has(id)))return fail('EQUIPMENT_SWITCH_REPLAY_REQUIRED');
    return {status:'equipment_switch_undo_review',policyVersion:'equipment-switch-undo-v1',
        workoutId:state.workoutId,revision:state.revision,slotId:request.slotId,sourceEventId:source.id,
        restoredTargets:[...affected].map(id=>before.get(id)),
        ...(switched.rampReplacement?{rampUndo:{removeRowIds:inserted.map(r=>r.id),restoreRows:removed.map(id=>{
            const t=before.get(id);return {id,identity:structuredClone(t.identity),kind:'warmup',position:null,
                issuedTarget:structuredClone(t.target),target:structuredClone(t.target),status:'pending',actual:null,completedAt:null};
        })}}:{}),mayAutoApply:false};
}
export function applyEquipmentSwitchUndo(state,event){
    const q=event?.review;
    if(event.approved!==true||q?.status!=='equipment_switch_undo_review')return fail('EXACT_EQUIPMENT_UNDO_APPROVAL_REQUIRED');
    const fresh=reviewEquipmentSwitchUndo(state,{expectedRevision:state.revision,slotId:q.slotId,sourceEventId:q.sourceEventId});
    if(fresh.status!=='equipment_switch_undo_review')return fresh;
    if(!same(fresh,q))return fail('EXACT_EQUIPMENT_UNDO_APPROVAL_REQUIRED');
    const next=structuredClone(state);
    for(const t of q.restoredTargets){
        const row=next.rows.find(r=>r.id===t.rowId);
        row.identity=structuredClone(t.identity);row.issuedTarget=structuredClone(t.target);row.target=structuredClone(t.target);
    }
    if(q.rampUndo){
        const ids=new Set(q.rampUndo.removeRowIds);next.rows=next.rows.filter(r=>!ids.has(r.id));
        const index=next.rows.findIndex(r=>r.identity.slotId===q.slotId&&r.kind==='working');
        next.rows.splice(index,0,...structuredClone(q.rampUndo.restoreRows));
    }
    return {status:'equipment_switch_applied',state:next};
}
export function equipmentActualDependency(state,row){
    return effectiveEquipmentSwitches(state.events,row.identity.slotId)?.some(e=>
        e.review?.currentActualRowIds?.includes(row.id))===true;
}

// Only the equipment inventory changes, never the authored protocol or
// coaching permission. Reversal restores the prior event-derived stock.
export function effectiveEquipmentInventory(state,slotId,kind){
    const stack=effectiveEquipmentSwitches(state.events,slotId);
    if(!stack)return null;
    const key=kind==='technique'?'techniqueInventory':'liveInventory';
    return stack.at(-1)?.review?.[key];
}
