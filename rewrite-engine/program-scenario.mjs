// Read-only exact hypothetical edits. The real review engine remains the
// sole authority; this projection cannot be committed as an approval.
import {reviewPlanOperation,restoreSavedConstruction,fingerprint,auditFixedSwapWeek} from './plan-operations.mjs';

const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(reason,detail=null)=>({status:'program_scenario_unresolved',reason,detail,mayAutoApply:false});
const integer=n=>Number.isSafeInteger(n)&&n>=0;
function exactAudit(week,catalog){
    try{
        const fresh=auditFixedSwapWeek(week,catalog);
        const normalized=a=>({...a,ledgers:[...a.ledgers].map(({actual,...t})=>t).sort((x,y)=>x.id.localeCompare(y.id))});
        return fresh?.status==='pass'&&equal(normalized(fresh),normalized(week.audit));
    }catch{return false;}
}
function plannedAudit(week){
    const a=week?.audit;
    if(week?.status!=='planned'||a?.status!=='pass'||!integer(a.workingSets)||
        !Array.isArray(a.days)||a.days.length!==week.sessions.length||
        new Set(a.days.map(d=>d.dayId)).size!==a.days.length||
        !week.sessions.every(s=>a.days.some(d=>d.dayId===s.dayId&&integer(d.seconds)))||
        !Array.isArray(a.ledgers)||new Set(a.ledgers.map(t=>t.id)).size!==a.ledgers.length||
        a.ledgers.some(t=>typeof t.id!=='string'||!integer(t.actual)))return null;
    const dayDose=new Map();
    for(const session of week.sessions){
        if(dayDose.has(session.dayId)||!Array.isArray(session.exercises)||session.exercises.some(e=>!integer(e.sets)||e.sets<1))return null;
        dayDose.set(session.dayId,session.exercises.reduce((n,e)=>n+e.sets,0));
    }
    if([...dayDose.values()].reduce((n,v)=>n+v,0)!==a.workingSets)return null;
    return {workingSets:a.workingSets,auditedPlannedSeconds:a.days.reduce((n,d)=>n+d.seconds,0),
        days:a.days.map(d=>({dayId:d.dayId,auditedPlannedSeconds:d.seconds,workingSets:dayDose.get(d.dayId)})),
        directMilliSets:Object.fromEntries(a.ledgers.filter(t=>t.id.startsWith('direct.')).map(t=>[t.id,t.actual]))};
}
// Capacity is the saved construction envelope, not an individualized
// recovery estimate. Require identical limits before/after the edit.
function capacityEvidence(old,next,before,after){
    const sourceLimits=old.constructionLimits?.days,resultLimits=next.constructionLimits?.days;
    if(!Array.isArray(sourceLimits)||!equal(sourceLimits,resultLimits)||
        sourceLimits.length!==before.days.length||before.days.length!==after.days.length)return null;
    const days=[];
    for(const b of before.days){
        const a=after.days.find(x=>x.dayId===b.dayId),limit=sourceLimits.find(x=>x.dayId===b.dayId)?.maximumSeconds;
        if(!a||!integer(limit)||limit<1||b.auditedPlannedSeconds>limit||a.auditedPlannedSeconds>limit)return null;
        days.push({dayId:b.dayId,maximumSeconds:limit,beforeRemainingSeconds:limit-b.auditedPlannedSeconds,
            afterRemainingSeconds:limit-a.auditedPlannedSeconds});
    }
    const direct=[];
    for(const [id,b] of Object.entries(before.directMilliSets)){
        if(!Object.hasOwn(after.directMilliSets,id))continue;
        const a=after.directMilliSets[id],x=old.audit.ledgers.find(t=>t.id===id),y=next.audit.ledgers.find(t=>t.id===id);
        if(!x||!y||!['min','preferred','max'].every(k=>integer(x[k])&&x[k]===y[k])||
            x.min>x.preferred||x.preferred>x.max||b<x.min||b>x.max||a<x.min||a>x.max)return null;
        direct.push({id,min:x.min,preferred:x.preferred,max:x.max,before:b,after:a});
    }
    return {meaning:'saved_construction_limits_not_recovery_capacity',days,direct};
}
export async function reviewProgramScenario(workspace,request,catalog){
    const p=workspace?.plans?.find(x=>x.id===request?.planId&&!x.libraryDisposition);
    const steps=request?.steps;
    if(!p||workspace.activeWorkout||workspace.revision!==request.workspaceRevision||p.revision!==request.planRevision||
        Object.keys(request).sort().join(',')!=='planId,planRevision,steps,workspaceRevision'||
        !Array.isArray(steps)||steps.length<1||steps.length>32)return fail('EXACT_PROGRAM_SCENARIO_SOURCE_REQUIRED');
    const fields={edit_program_prescription:'prescriptionEdit',edit_program_rest:'restEdit'};
    if(steps.some(s=>!fields[s?.operation]||Object.keys(s).sort().join(',')!==[fields[s.operation],'operation'].sort().join(',')||
        !p.weeks.some(w=>w.id===s[fields[s.operation]]?.weekId&&w.status==='planned')))
        return fail('EXACT_PROGRAM_SCENARIO_STEP_REQUIRED');
    if(p.continuous)return fail('FINITE_SCENARIO_SCOPE_REQUIRED');
    const saved=await restoreSavedConstruction(p,catalog);
    if(saved.status!=='saved_construction_ready')return fail(saved.reason??'SAVED_CONSTRUCTION_REVIEW_REQUIRED');
    // The saved executable fingerprint does not include materialized audits.
    // Independently recompute each affected source week before comparing it.
    const scope=new Set(steps.map(s=>s[fields[s.operation]].weekId));
    const exactCatalog=saved.construction.input.catalog;
    for(const w of p.weeks)if(scope.has(w.id)&&!exactAudit(w,exactCatalog))
        return fail('PROGRAM_SCENARIO_SOURCE_AUDIT_MISMATCH',w.id);
    const operation=steps.length===1?steps[0].operation:'edit_program_batch';
    const sourceFingerprint=await fingerprint(workspace);
    const reviewed=await reviewPlanOperation(workspace,{sourcePlanId:p.id,expectedPlanRevision:p.revision,
        expectedWorkspaceRevision:workspace.revision,targetPolicyVersion:p.policyVersion,catalog:saved.construction.input.catalog,
        ...(steps.length===1?steps[0]:{operation,batchEdits:steps})});
    if(reviewed.status!=='operation_review')return fail(reviewed.reason??'PROGRAM_SCENARIO_REVIEW_REQUIRED',structuredClone(reviewed.detail??null));
    const q=reviewed.proposal,next=q.plan;
    if(q.workspaceFingerprint!==sourceFingerprint||q.sourcePlanId!==p.id||q.sourcePlanRevision!==p.revision||
        q.workspaceRevision!==workspace.revision||q.operation!==operation||next.id!==p.id||
        q.scopeWeekIds?.length!==scope.size||q.scopeWeekIds.some(id=>!scope.has(id))||
        next.weeks.length!==p.weeks.length||p.weeks.some((w,i)=>w.id!==next.weeks[i].id||(!scope.has(w.id)&&!equal(w,next.weeks[i])))||
        !equal(p.calendar,next.calendar)||!equal(p.preferences,next.preferences)||q.diff.length!==steps.length)
        return fail('PROGRAM_SCENARIO_SCOPE_CHANGED');
    // Exact ordered review trace is evidence, never a commit token.
    const weeks=[];
    for(const [i,w] of p.weeks.entries())if(scope.has(w.id)){
        if(!exactAudit(next.weeks[i],exactCatalog))return fail('PROGRAM_SCENARIO_RESULT_AUDIT_MISMATCH',w.id);
        const before=plannedAudit(w),after=plannedAudit(next.weeks[i]);
        if(!before||!after)return fail('PROGRAM_SCENARIO_AUDIT_REQUIRED',w.id);
        const directMilliSets={};
        // A missing ledger is unknown, never imputed as zero. Only the
        // audited target keys shared by both plans have a numeric delta.
        for(const [id,n] of Object.entries(before.directMilliSets))
            if(Object.hasOwn(after.directMilliSets,id))directMilliSets[id]=after.directMilliSets[id]-n;
        const changes=q.diff.filter(d=>d.weekId===w.id);
        let runningSets=before.workingSets;
        const dayState=new Map(before.days.map(d=>[d.dayId,{...d}]));
        const targets={...before.directMilliSets};
        for(const change of changes){
            const day=dayState.get(change.dayId),delta=change.kind==='program_prescription'?change.to.sets-change.from.sets:0;
            if(!day||change.previousSets!==runningSets||change.proposedSets!==runningSets+delta||
                change.beforeSeconds!==day.auditedPlannedSeconds||!integer(change.afterSeconds)||
                !integer(day.workingSets+delta))return fail('PROGRAM_SCENARIO_EDIT_TRACE_MISMATCH',w.id);
            runningSets+=delta;day.workingSets+=delta;day.auditedPlannedSeconds=change.afterSeconds;
            const ledgerIds=new Set();
            for(const item of change.ledgerChanges??[]){
                if(ledgerIds.has(item.id)||!integer(item.from)||!integer(item.to))return fail('PROGRAM_SCENARIO_EDIT_TRACE_MISMATCH',w.id);
                ledgerIds.add(item.id);
                if(Object.hasOwn(targets,item.id)){
                    if(targets[item.id]!==item.from)return fail('PROGRAM_SCENARIO_EDIT_TRACE_MISMATCH',w.id);
                    targets[item.id]=item.to;
                }
            }
        }
        if(runningSets!==after.workingSets||after.days.some(d=>!equal(d,dayState.get(d.dayId)))||
            Object.keys(directMilliSets).some(id=>targets[id]!==after.directMilliSets[id]))
            return fail('PROGRAM_SCENARIO_EDIT_TRACE_MISMATCH',w.id);
        const capacity=capacityEvidence(w,next.weeks[i],before,after);
        if(!capacity)return fail('PROGRAM_SCENARIO_CAPACITY_EVIDENCE_REQUIRED',w.id);
        weeks.push({weekId:w.id,absoluteWeek:w.absoluteWeek,phase:w.phase,before,after,capacity,
            delta:{workingSets:after.workingSets-before.workingSets,
                auditedPlannedSeconds:after.auditedPlannedSeconds-before.auditedPlannedSeconds,directMilliSets}});
    }
    return {status:'program_scenario_ready',workspaceRevision:workspace.revision,planId:p.id,planRevision:p.revision,
        evidence:'engine_reviewed_planned_audits',durationMeaning:'audited_plan_estimate_not_observed_duration',
        muscleCoverage:'audited_direct_target_ledgers_only',weeks,changes:structuredClone(q.diff),
        protectedWeeksUnchanged:true,mayAutoApply:false,requiresFreshReview:true};
}
