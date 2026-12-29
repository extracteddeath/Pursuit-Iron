import {validStrengthScheme} from './strength-scheme.mjs';
import {validStrengthCurve,curveExposure} from './strength-intensity-curve.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';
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
        const scheme=p.strengthScheme,priorScheme=r.strengthScheme;
        const curve=p.straightCurve??scheme?.curve,priorCurve=r.progressionContext?.straightCurve??priorScheme?.curve;
        const advanced=!!(scheme||curve);
        const compatibleCurve=curve&&priorCurve&&validStrengthCurve(curve,week.phase)&&
            validStrengthCurve(priorCurve,week.phase)&&curve.blockId===priorCurve.blockId&&
            curve.weeks===priorCurve.weeks&&curve.week===priorCurve.week+1&&
            curveExposure(curve)===curveExposure(priorCurve)&&curve.stage!=='taper'&&priorCurve.stage!=='taper';
        const compatibleScheme=scheme&&priorScheme&&validStrengthScheme(scheme)&&validStrengthScheme(priorScheme)&&
            scheme.sets===priorScheme.sets&&scheme.phase===priorScheme.phase&&scheme.phase===week.phase&&
            (curve?compatibleCurve:!priorCurve&&eq(scheme.rows,priorScheme.rows));
        const compatibleStraight=!scheme&&!priorScheme&&r.progressionContext&&
            r.progressionContext.phase===week.phase&&r.progressionContext.method===p.progressionMethod&&
            (curve?compatibleCurve:!priorCurve&&eq(r.progressionContext.reps,p.reps)&&r.progressionContext.rir===p.rir);
        if(matches[1]?.completedAt===r.completedAt||!verify(r)||r.verified!==true||r.completed!==true||
            !int(r.completedAt,1,asOf)||r.shortened||r.temporarySession||r.timeLimitedSession||
            r.percentageProtocol||r.temporaryLoad||
            p.percentageProtocol||p.advancedTechnique||
            p.owner==='manual'||Object.values(p.ownership??{}).includes('user')||
            p.progressionSelection?.source==='manual'||
            !['double','dynamic','linear','ladder',...(advanced?['e1rm']:[])].includes(p.progressionMethod)||
            (p.loadingMode??'external_load')!=='external_load'||week.phase==='recovery'||week.phase==='peak'||
            (session.executionGroups??[]).some(g=>g.optionIds.includes(e.slotId))||
            b.restoration?.approved||b.strengthBasis!==undefined||!(scheme?compatibleScheme:compatibleStraight)||
            r.plannedWorkingSets!==e.sets||r.sets.length!==e.sets)
            return fail('INTERRUPTION_SLOT_REPLAN_REQUIRED',e.slotId);
        const rows=[...r.sets].sort((a,b)=>a.position-b.position);
        if(rows.some((s,i)=>s.position!==i+1||s.status!=='performed'||s.pain||s.interrupted||
            s.nonComparable||s.techniqueBreakdown||!int(s.reps,priorScheme?priorScheme.rows[i].reps[0]:r.progressionContext.reps[0],100)||
            !int(s.rir,priorScheme?priorScheme.rows[i].rir:r.progressionContext.rir,10)||!loadHundredths(s.load)||
            (scheme&&s.strengthSetKind!==priorScheme.rows[i].kind)))
            return fail('INTERRUPTION_CLEAN_BASELINE_REQUIRED',e.slotId);
        const top=loadAtOrBelow(stock.loads,Math.floor(loadHundredths(rows[0].load)*reduction/1000));
        // No lighter top set in stock: there is nothing to step back to (never read null as 0).
        if(top===null||top<=0)return fail('INTERRUPTION_STOCK_STEP_UNAVAILABLE',e.slotId);
        const targets=rows.map((s,i)=>{
            const row=scheme?.rows[i],limit=Math.floor(loadHundredths(s.load)*reduction/1000);
            const load=loadAtOrBelow(stock.loads,row?.kind==='backoff'?Math.min(limit,Math.floor(top*900/1000)):limit);
            return {position:s.position,load:load/100,unit:stock.unit,reps:row?.reps[0]??p.reps[0],rir:row?.rir??p.rir,
                ...(row?{repRange:[...row.reps],strengthSetKind:row.kind}:{})};
        });
        if(advanced&&targets.some((t,i)=>{
            const capacity=estimateStrengthNumerator(rows[i]);
            return capacity===null||loadHundredths(t.load)*(30+t.reps+t.rir)>capacity;
        }))return fail('INTERRUPTION_STRENGTH_CAPACITY_REQUIRED',e.slotId);
        if(targets.some((t,i)=>!t.load||loadHundredths(t.load)*100<loadHundredths(rows[i].load)*(slotGap>=42?75:80)||loadHundredths(t.load)>=loadHundredths(rows[i].load))||
            (!scheme&&p.progressionMethod!=='dynamic'&&new Set(targets.map(t=>t.load)).size!==1))
            return fail('INTERRUPTION_STOCK_STEP_UNAVAILABLE',e.slotId);
        adjustments.push({slotId:e.slotId,referenceId:r.receiptId,days:slotGap,reductionPermille:reduction,targets});
    }
    if(!adjustments.length)return {status:'interruption_not_required'};
    return {status:'interruption_review',policyVersion:'interruption-return-v1',
        workspaceRevision:workspace.revision,planId:plan.id,planRevision:plan.revision,sessionId,asOf,
        days:gap,adjustments,mayAutoApply:false};
}
