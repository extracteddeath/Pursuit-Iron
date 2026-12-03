import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {loadHundredths,loadAtOrBelow,resolveLoadInventory} from './load-inventory.mjs';
const DAY=86400000;
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const key=x=>typeof x==='string'&&x.length>0;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const same=(a,b)=>fields.every(k=>key(a?.[k])&&a[k]===b?.[k]);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(reason,detail=null)=>({status:'interruption_unresolved',reason,detail});
// Provisional planning thresholds, not physiological detraining estimates.
// An ordinary split rotation or irregular calendar alone is not an absence.
export function reviewInterruptionReturn({workspace,plan,session,sessionId,week,equipment,asOf}={}){
    if(!int(asOf,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(workspace?.finishedWorkouts??[])||
        !Array.isArray(workspace?.coachingReceipts??[])||!Array.isArray(session?.exercises)||
        !Array.isArray(equipment)||!key(sessionId))return fail('INVALID_INTERRUPTION_REQUEST');
    const snapshots=workspace.finishedWorkouts??[],receipts=workspace.coachingReceipts??[];
    if(snapshots.length>20000||receipts.length>200000)return fail('INTERRUPTION_HISTORY_LIMIT');
    // Count actual performed training across plans, not scheduled dates or
    // empty completed sessions. Missing recent receipts cannot prove a gap.
    const performed=receipts.filter(r=>r?.sets?.some(s=>s.status==='performed'));
    if(!performed.length)return {status:'interruption_not_required'};
    if(performed.some(r=>!int(r.completedAt,1,asOf)))return fail('INVALID_INTERRUPTION_CHRONOLOGY');
    const latestTime=performed.reduce((n,r)=>Math.max(n,r.completedAt),0);
    const gap=Math.floor((asOf-latestTime)/DAY);
    // A recent return session may leave other slots untouched. Review
    // their own stale history until each has a fresh actual exposure.
    const recentReturn=performed.filter(r=>r.interruptionReturn&&asOf-r.completedAt<=21*DAY)
        .sort((a,b)=>b.completedAt-a.completedAt)[0];
    const recentPercentageReturn=(workspace.plans??[]).some(p=>(p.percentageRecalibrations??[]).some(r=>
        r.interruption&&int(r.basis?.approvedAt,1,asOf)&&asOf-r.basis.approvedAt<=21*DAY));
    if(gap<21&&!recentReturn&&!recentPercentageReturn)return {status:'interruption_not_required'};
    if(new Set(snapshots.map(s=>s.workoutId)).size!==snapshots.length||
        new Set(receipts.map(r=>r.receiptId)).size!==receipts.length)return fail('AMBIGUOUS_INTERRUPTION_HISTORY');
    const byId=new Map(snapshots.map(s=>[s.workoutId,s])),cache=new Map();
    const verify=r=>{
        if(!key(r.workoutId))return false;
        const snap=byId.get(r.workoutId);
        if(!snap)return false;
        let replay=cache.get(snap.workoutId);
        if(!replay){
            const rebuilt=restoreWorkout(snap);
            if(rebuilt.status!=='session_ready'||rebuilt.state.status!=='finished'||
                rebuilt.state.finishedAt!==snap.finishedAt)return false;
            replay=workoutReceipts(rebuilt.state).receipts;cache.set(snap.workoutId,replay);
        }
        return replay?.some(x=>x.receiptId===r.receiptId&&eq(x,r));
    };
    if(!performed.filter(r=>r.completedAt===latestTime).every(verify))return fail('INTERRUPTION_LATEST_REPLAY_REQUIRED');
    if(gap>90)return fail('LONG_INTERRUPTION_REPLAN_REQUIRED',{days:gap});
    if(recentReturn&&!verify(recentReturn))return fail('INTERRUPTION_RETURN_REPLAY_REQUIRED');
    const adjustments=[];
    for(const e of session.exercises){
        const p=e.prescription,b=equipment.find(x=>x.slotId===e.slotId);
        if(!p||!b)return fail('INTERRUPTION_EQUIPMENT_REQUIRED',e.slotId);
        const stock=resolveLoadInventory(b.inventory);
        const identity={exerciseId:e.exerciseId,slotId:e.slotId,gymId:b.gymId,
            equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId};
        if(stock.status!=='inventory_ready')return fail('INTERRUPTION_STOCK_REQUIRED',e.slotId);
        const matches=receipts.filter(r=>same(r?.identity,identity)&&r.unit===stock.unit)
            .sort((a,b)=>b.completedAt-a.completedAt);
        if(!matches.length)return fail('INTERRUPTION_NEW_SLOT_CALIBRATION_REQUIRED',e.slotId);
        const r=matches[0],slotGap=Math.floor((asOf-r.completedAt)/DAY);
        if(gap<21&&slotGap<21)continue;
        if(slotGap>90)return fail('LONG_INTERRUPTION_REPLAN_REQUIRED',{slotId:e.slotId,days:slotGap});
        if(p.percentageProtocol){
            const approved=(plan.percentageRecalibrations??[]).find(a=>a.interruption&&
                a.blockId===week.blockId&&a.slotId===e.slotId&&a.fromWeek===week.weekInBlock&&
                a.receiptId===r.receiptId&&same(a.basis?.identity,identity)&&a.basis.unit===stock.unit&&
                eq(a.interruption.inventory,b.inventory)&&int(a.basis.approvedAt,r.completedAt+1,asOf)&&
                asOf-a.basis.approvedAt<=7*DAY);
            if(!approved||!verify(r))return fail('PERCENTAGE_INTERRUPTION_RECALIBRATION_REQUIRED',e.slotId);
            continue;
        }
        const reduction=slotGap>=42?850:900;
        if(matches[1]?.completedAt===r.completedAt||!verify(r)||r.verified!==true||r.completed!==true||
            !int(r.completedAt,1,asOf)||r.shortened||r.temporarySession||r.timeLimitedSession||
            r.percentageProtocol||r.strengthScheme||r.temporaryLoad||
            p.percentageProtocol||p.strengthScheme||p.straightCurve||p.advancedTechnique||
            p.owner==='manual'||Object.values(p.ownership??{}).includes('user')||
            p.progressionSelection?.source==='manual'||
            !['double','dynamic','linear','ladder'].includes(p.progressionMethod)||
            (p.loadingMode??'external_load')!=='external_load'||week.phase==='recovery'||week.phase==='peak'||
            (session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId))||
            b.restoration?.approved||!r.progressionContext||
            r.progressionContext.phase!==week.phase||r.progressionContext.method!==p.progressionMethod||
            r.plannedWorkingSets!==e.sets||r.sets.length!==e.sets||
            !eq(r.progressionContext.reps,p.reps)||r.progressionContext.rir!==p.rir)
            return fail('INTERRUPTION_SLOT_REPLAN_REQUIRED',e.slotId);
        const rows=[...r.sets].sort((a,b)=>a.position-b.position);
        if(rows.some((s,i)=>s.position!==i+1||s.status!=='performed'||s.pain||s.interrupted||
            s.nonComparable||s.techniqueBreakdown||!int(s.reps,p.reps[0],100)||
            !int(s.rir,p.rir,10)||!loadHundredths(s.load)))
            return fail('INTERRUPTION_CLEAN_BASELINE_REQUIRED',e.slotId);
        const targets=rows.map(s=>({position:s.position,load:loadAtOrBelow(stock.loads,
            Math.floor(loadHundredths(s.load)*reduction/1000))/100,unit:stock.unit,reps:p.reps[0],rir:p.rir}));
        if(targets.some((t,i)=>!t.load||t.load*100<rows[i].load*(slotGap>=42?75:80)||t.load>=rows[i].load)||
            (p.progressionMethod!=='dynamic'&&new Set(targets.map(t=>t.load)).size!==1))
            return fail('INTERRUPTION_STOCK_STEP_UNAVAILABLE',e.slotId);
        adjustments.push({slotId:e.slotId,referenceId:r.receiptId,days:slotGap,reductionPermille:reduction,targets});
    }
    if(!adjustments.length)return {status:'interruption_not_required'};
    return {status:'interruption_review',policyVersion:'interruption-return-v1',
        workspaceRevision:workspace.revision,planId:plan.id,planRevision:plan.revision,sessionId,asOf,
        days:gap,adjustments,mayAutoApply:false};
}
