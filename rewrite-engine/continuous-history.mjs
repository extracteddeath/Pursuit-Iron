import {validTemporaryRecoveryRoster} from './continuous-policy.mjs';
// Logical rolling history. Archived blocks retain the exact original weeks;
// no renumbering, aggregation, or deletion. A persistence adapter can later
// store these immutable segments separately. This module performs no I/O.
const fail=(reason,detail=null)=>({status:'history_unresolved',reason,detail});
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
export const ACTIVE_WEEK_LIMIT=104;

// A lift's day that hasn't been trained: in a week still to come, a later day
// of the week under way, or a day that was skipped. Its max can still be set
// (training-max.mjs).
export const dayStillToTrain=(plan,week,dayId)=>week.status==='planned'||
    !!plan.calendar?.entries?.some(e=>e.weekId===week.id&&e.dayId===dayId&&['planned','skipped'].includes(e.status)&&!e.workoutId);
export function planWeekHistory(plan){
    return [...(plan.archivedBlocks??[]).flatMap(b=>b.weeks),...plan.weeks];
}
export function validatePlanHistory(plan){
    if(!Array.isArray(plan?.weeks)||!int(plan.weeks.length,1,ACTIVE_WEEK_LIMIT)||
        (plan.archivedBlocks!==undefined&&!Array.isArray(plan.archivedBlocks)))return false;
    const archives=plan.archivedBlocks??[],blockIds=new Set(),weekIds=new Set();
    if(archives.length&&!plan.continuous)return false;
    let ordinal=0;
    function valid(w){
        if(!w||!key(w.id)||weekIds.has(w.id)||w.absoluteWeek!==++ordinal||
            !['planned','issued','completed'].includes(w.status)||!Array.isArray(w.sessions)||
            !Array.isArray(w.protectedSlotIds)||w.protectedSlotIds.some(id=>!key(id))||
            new Set(w.protectedSlotIds).size!==w.protectedSlotIds.length||
            !key(w.blockId)||!key(w.phase)||!int(w.weekInBlock,1,104))return false;
        weekIds.add(w.id);return true;
    }
    for(const b of archives){
        if(!b||!key(b.blockId)||blockIds.has(b.blockId)||!Array.isArray(b.weeks)||
            !int(b.weeks.length,1,104))return false;
        blockIds.add(b.blockId);
        if(b.weeks.some((w,i)=>!valid(w)||w.status!=='completed'||w.blockId!==b.blockId||
            w.weekInBlock!==i+1||w.phase!==b.weeks[0].phase))return false;
    }
    let block=null,inBlock=0,phase=null;
    for(const w of plan.weeks){
        if(!valid(w))return false;
        if(w.blockId!==block){
            if(blockIds.has(w.blockId))return false;
            block=w.blockId;phase=w.phase;inBlock=0;blockIds.add(block);
        }
        if(w.weekInBlock!==++inBlock||w.phase!==phase)return false;
    }
    // New decision metadata must point to its own immediate completed
    // source window. Historical plans without this metadata remain readable.
    const history=planWeekHistory(plan);
    if(plan.preferences?.split==='upper_lower_alt'){
        if(plan.continuous||archives.length||history.length<2||history.length%2||
            history.some((w,i)=>w.blockId!==history[0].blockId||w.phase!=='hypertrophy_accumulation'||
                w.sessions.length!==3||w.sessions.some((s,j)=>s.dayId!==history[0].sessions[j]?.dayId||
                    s.intent!==(i%2?['lower','upper','lower']:['upper','lower','upper'])[j])))return false;
    }
    for(const [i,w] of history.entries()){
        const topology=w.renewedTopologyDecision;
        if(topology!==undefined){
            const prior=history.slice(i-2,i),initial=topology?.sourceBoundary==='initial_native',
                layoutStart=topology?.sourceActiveFirstWeekId===undefined?null:history.findIndex(old=>old.id===topology.sourceActiveFirstWeekId);
            if((layoutStart!==null&&(layoutStart<0||layoutStart>=i||i-layoutStart>ACTIVE_WEEK_LIMIT||
                history[layoutStart].weekInBlock!==1||typeof topology.sourceHadArchivedBlocks!=='boolean'||
                !/^[a-f0-9]{64}$/.test(topology.sourceHistoryLayoutFingerprint??'')))||
                (layoutStart===null&&(topology?.sourceHadArchivedBlocks!==undefined||topology?.sourceHistoryLayoutFingerprint!==undefined)))return false;
            if(!plan.continuous||i<(initial?2:3)||!topology||topology.policyVersion!=='renewed-topology-decision-v1'||
                (topology.sourceBoundary!==undefined&&!initial)||w.weekInBlock!==1||
                w.phase!=='hypertrophy_accumulation'||w.coachMaintenanceDecision||w.coachRecoveryDecision||w.coachPhaseDecision||w.futureIntentDecision||
                !int(topology.sourcePlanRevision,1,plan.revision)||!int(topology.asOf,1,Number.MAX_SAFE_INTEGER)||
                !/^[a-f0-9]{64}$/.test(topology.sourcePlanFingerprint??'')||!topology.sourcePreferences||!topology.sourceRecipe||!topology.choices||
                !Array.isArray(topology.evidenceWeekIds)||topology.evidenceWeekIds.length!==2||
                prior.some((p,j)=>p.id!==topology.evidenceWeekIds[j]||p.status!=='completed'||p.phase!==w.phase)||
                (!initial&&prior.at(-1)?.coachMaintenanceDecision?.action!=='review_maintain_structure')||
                (initial&&history.slice(0,i).some((old,j)=>old.blockId!==history[0].blockId||old.weekInBlock!==j+1||
                    old.coachMaintenanceDecision||old.coachRecoveryDecision||old.coachPhaseDecision||old.futureIntentDecision||old.renewedTopologyDecision)))return false;
        }
        const maintenance=w.coachMaintenanceDecision;
        if(maintenance!==undefined){
            const bridge=maintenance?.action==='review_evidence_maintenance',prior=history.slice(i-(bridge?1:2),i);
            const layoutStart=maintenance?.sourceActiveFirstWeekId===undefined?null:history.findIndex(p=>p.id===maintenance.sourceActiveFirstWeekId);
            if((layoutStart!==null&&(layoutStart<0||layoutStart>=i||i-layoutStart>ACTIVE_WEEK_LIMIT||
                    history[layoutStart].weekInBlock!==1||! /^[0-9a-f]{64}$/.test(maintenance.sourceHistoryLayoutFingerprint)))||
                (layoutStart===null&&maintenance?.sourceHistoryLayoutFingerprint!==undefined))return false;
            if(!plan.continuous||i<2||w.weekInBlock!==1||!maintenance||w.coachRecoveryDecision!==undefined||w.coachPhaseDecision!==undefined||
                maintenance.policyVersion!=='coach-maintenance-decision-v1'||!['review_maintain_structure','review_evidence_maintenance'].includes(maintenance.action)||
                (bridge&&(i<3||history[i-2].phase!=='recovery'||history[i-3].phase!==w.phase||
                    prior[0]?.coachRecoveryDecision?.action!=='review_productive_restoration'||!prior[0]?.coachRecoveryDecision?.nativeReplay||
                    !history[i-2].coachRecoveryDecision?.nativeReplay))||
                !int(maintenance.asOf,1,Number.MAX_SAFE_INTEGER)||!int(maintenance.sourcePlanRevision,1,plan.revision)||
                !/^[0-9a-f]{64}$/.test(maintenance.sourceRecipeFingerprint)||!/^[0-9a-f]{64}$/.test(maintenance.templateFingerprint)||
                !Array.isArray(maintenance.evidenceWeekIds)||maintenance.evidenceWeekIds.length!==(bridge?1:2)||prior.length!==(bridge?1:2)||
                prior.some((p,j)=>p.id!==maintenance.evidenceWeekIds[j]||p.status!=='completed'||p.phase!==w.phase)||
                maintenance.sourceWeekId!==prior.at(-1).id||['peak','recovery'].includes(w.phase))return false;
        }
        const recovery=w.coachRecoveryDecision;
        if(recovery!==undefined){
            const prior=history.slice(i-2,i),restoring=recovery?.action==='review_productive_restoration',native=recovery?.nativeReplay;
            const layoutStart=native?.sourceActiveFirstWeekId===undefined?null:history.findIndex(p=>p.id===native.sourceActiveFirstWeekId);
            if(native!==undefined&&(!native||!['review_recovery_week','review_productive_restoration'].includes(recovery.action)||
                !['constraintsFingerprint,sourcePlanRevision,sourceRecipeFingerprint','constraintsFingerprint,sourceActiveFirstWeekId,sourceHistoryLayoutFingerprint,sourcePlanRevision,sourceRecipeFingerprint'].includes(Object.keys(native).sort().join(','))||
                (layoutStart!==null&&(layoutStart<0||layoutStart>=i||i-layoutStart>ACTIVE_WEEK_LIMIT||
                    history[layoutStart].weekInBlock!==1||! /^[0-9a-f]{64}$/.test(native.sourceHistoryLayoutFingerprint)))||
                (layoutStart===null&&native.sourceHistoryLayoutFingerprint!==undefined)||
                !int(native.sourcePlanRevision,1,plan.revision)||! /^[0-9a-f]{64}$/.test(native.sourceRecipeFingerprint)||
                ! /^[0-9a-f]{64}$/.test(native.constraintsFingerprint)))return false;
            if(recovery?.temporaryAccessoryOmissions!==undefined&&(!native||recovery.action!=='review_recovery_week'||
                recovery.restoredTemporaryAccessoryOmissions!==undefined||
                !validTemporaryRecoveryRoster(prior[1],w,recovery.temporaryAccessoryOmissions)))return false;
            const omitted=prior[1]?.coachRecoveryDecision?.temporaryAccessoryOmissions;
            if(recovery?.restoredTemporaryAccessoryOmissions!==undefined||restoring&&omitted!==undefined){
                if(!native||!restoring||!Array.isArray(omitted)||
                    JSON.stringify(recovery.restoredTemporaryAccessoryOmissions)!==JSON.stringify(omitted)||
                    !validTemporaryRecoveryRoster(prior[0],prior[1],omitted)||
                    JSON.stringify(w.sessions)!==JSON.stringify(prior[0].sessions)||
                    w.audit?.workingSets!==prior[0].audit?.workingSets)return false;
            }
            if(!plan.continuous||i<2||w.weekInBlock!==1||!recovery||w.coachPhaseDecision!==undefined||
                recovery.policyVersion!=='coach-recovery-decision-v1'||!int(recovery.asOf,1,Number.MAX_SAFE_INTEGER)||
                !['review_recovery_week','review_volume_reduction','review_productive_restoration'].includes(recovery.action)||
                !Array.isArray(recovery.evidenceWeekIds)||recovery.evidenceWeekIds.length!==2||
                prior.length!==2||prior.some((p,j)=>p.id!==recovery.evidenceWeekIds[j]||p.status!=='completed')||
                recovery.sourceWeekId!==prior[1].id||recovery.fromPhase!==prior[1].phase||recovery.nextPhase!==w.phase||
                (restoring?(prior[1].phase!=='recovery'||prior[0].phase==='recovery'||w.phase!==prior[0].phase):
                    (prior[0].phase!==prior[1].phase||prior[1].phase==='recovery'||
                        w.phase!==(recovery.action==='review_recovery_week'?'recovery':prior[1].phase))))
                return false;
        }
        const d=w.coachPhaseDecision;
        if(d===undefined)continue;
        const native=d?.nativeReplay;
        if(native!==undefined&&(!native||Object.keys(native).sort().join(',')!=='sourcePlanRevision,sourceRecipeFingerprint,templateFingerprint'||
            !int(native.sourcePlanRevision,1,plan.revision)||! /^[0-9a-f]{64}$/.test(native.sourceRecipeFingerprint)||
            ! /^[0-9a-f]{64}$/.test(native.templateFingerprint)))return false;
        const prior=history.slice(i-2,i);
        if(!plan.continuous||i<2||w.weekInBlock!==1||!d||
            d.policyVersion!=='coach-phase-decision-v1'||!int(d.asOf,1,Number.MAX_SAFE_INTEGER)||
            !Array.isArray(d.evidenceWeekIds)||d.evidenceWeekIds.length!==2||
            prior.length!==2||prior.some((p,j)=>p.id!==d.evidenceWeekIds[j]||
                p.status!=='completed'||p.phase!==d.fromPhase)||
            d.sourceWeekId!==prior[1].id||d.nextPhase!==w.phase)
            return false;
    }
    return true;
}
export function appendContinuousWeeks(plan,appended){
    if(!plan?.continuous||!validatePlanHistory(plan)||!Array.isArray(appended)||
        !int(appended.length,1,ACTIVE_WEEK_LIMIT)||plan.weeks.some(w=>w.status!=='completed'))
        return fail('INVALID_APPEND_HISTORY');
    const past=planWeekHistory(plan),ids=new Set(past.map(w=>w.id)),
        blocks=new Set(past.map(w=>w.blockId));
    if(appended.some((w,i)=>!w||w.absoluteWeek!==past.length+i+1||w.status!=='planned'||
        ids.has(w.id)||blocks.has(w.blockId)))return fail('APPEND_IDENTITY_CONFLICT');
    const archives=structuredClone(plan.archivedBlocks??[]),active=structuredClone(plan.weeks);
    // Move entire completed prefix blocks. The newly generated block(s)
    // remain active. Never split a block or archive issued/planned work.
    while(active.length+appended.length>ACTIVE_WEEK_LIMIT){
        const first=active[0]?.blockId;
        if(!first)return fail('ACTIVE_WINDOW_CAPACITY_UNRESOLVED');
        let n=0;while(n<active.length&&active[n].blockId===first)n++;
        const weeks=active.splice(0,n);
        archives.push({blockId:first,weeks});
    }
    const next={...plan,archivedBlocks:archives,weeks:[...active,...structuredClone(appended)]};
    if(!validatePlanHistory(next))return fail('APPENDED_HISTORY_INVALID');
    return {status:'history_ready',weeks:next.weeks,archivedBlocks:next.archivedBlocks,
        archivedThisAppend:archives.slice((plan.archivedBlocks??[]).length).map(b=>({
            blockId:b.blockId,firstWeek:b.weeks[0].absoluteWeek,lastWeek:b.weeks.at(-1).absoluteWeek})),
        totalWeeks:past.length+appended.length};
}
