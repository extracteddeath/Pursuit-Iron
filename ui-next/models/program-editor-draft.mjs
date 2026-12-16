// Stable, UI-only Program editor draft scopes. No engine review authority.
const sameRow=(d,dayId,slotId)=>d.dayId===dayId&&d.slotId===slotId;
const index=(block,id)=>block.findIndex(w=>w.id===id);
export function draftCovers(d,w,block){
    const anchor=index(block,d.weekId),at=index(block,w.id);
    return anchor>=0&&at>=0&&(d.scope==='block'?at>=anchor:at===anchor);
}
export function draftEntry(drafts,block,week,dayId,slotId){
    return drafts.find(d=>sameRow(d,dayId,slotId)&&draftCovers(d,week,block));
}
export function draftTarget(d,block,w,e){
    const base=block.find(x=>x.id===d.weekId)?.sessions.find(s=>s.dayId===d.dayId)?.exercises.find(x=>x.slotId===d.slotId);
    if(!base||!e||base.exerciseId!==e.exerciseId||(d.exerciseId!==undefined&&d.exerciseId!==e.exerciseId)||!draftCovers(d,w,block))return null;
    const v=d.values,p=e.prescription,bp=base.prescription;
    return {sets:v.sets!=null?e.sets+(v.sets-base.sets):e.sets,reps:v.reps??p.reps,
        rir:v.rir!=null?Math.max(0,p.rir+(v.rir-bp.rir)):p.rir,rest:v.rest??p.restSeconds,method:v.method??p.progressionMethod};
}
export function putProgramDraft(drafts,block,week,dayId,e,values,name){
    const current=draftEntry(drafts,block,week,dayId,e.slotId);
    const base=current&&block.find(x=>x.id===current.weekId)?.sessions.find(s=>s.dayId===dayId)?.exercises.find(x=>x.slotId===e.slotId);
    if(current&&(!base||base.exerciseId!==e.exerciseId))return drafts;
    // Steppers show the selected week's values. Convert them back into
    // the anchor week's values so the same relative change is preserved.
    const v={...values};
    if(base&&v.sets!=null)v.sets+=base.sets-e.sets;
    if(base&&v.rir!=null)v.rir+=base.prescription.rir-e.prescription.rir;
    const next=current?{...current,values:{...current.values,...v}}:
        {weekId:week.id,dayId,slotId:e.slotId,exerciseId:e.exerciseId,scope:drafts.some(d=>sameRow(d,dayId,e.slotId))?'week':'block',name,values:v};
    return current?drafts.map(d=>d===current?next:d):[...drafts,next];
}
export function changeDraftScope(drafts,block,current,scope){
    if(!current||!['week','block'].includes(scope))return null;
    const next={...current,scope};
    if(drafts.some(d=>d!==current&&sameRow(d,current.dayId,current.slotId)&&block.some(w=>draftCovers(d,w,block)&&draftCovers(next,w,block))))return null;
    return drafts.map(d=>d===current?next:d);
}
export function exactProgramEditDiff(diff,step){
    const q=step.prescriptionEdit??step.restEdit;
    if(!q||!diff||diff.weekId!==q.weekId||diff.dayId!==q.dayId||diff.slotId!==q.slotId)return false;
    if(step.restEdit)return diff.kind==='program_rest'&&diff.to===q.restSeconds;
    const t=diff.to;
    return diff.kind==='program_prescription'&&!!t&&t.sets===q.sets&&t.rir===q.rir&&Array.isArray(t.reps)&&
        t.reps.length===q.reps.length&&t.reps.every((n,i)=>n===q.reps[i])&&
        t.method===(q.method??diff.from?.method);
}
export function programDraftSourceMatches(screen,source){
    const p=screen?.view?.plan;
    return !!p&&p.id===source.planId&&screen.workspaceRevision===source.workspaceRevision&&p.revision===source.planRevision&&!screen.selectionLocked;
}

// Exact draft preview, preserving the canonical per-week phase and prescription.
// This describes requested values only: a phase's engine policy and audit
// still decide whether they may be saved.
export function programDraftPreview(d,block){
    return block.filter(w=>draftCovers(d,w,block)).map(w=>{
        const day=w.sessions.find(s=>s.dayId===d.dayId),e=day?.exercises.find(x=>x.slotId===d.slotId);
        const to=draftTarget(d,block,w,e);
        if(!to)return {weekId:w.id,week:w.absoluteWeek,phase:w.phase,status:'unavailable'};
        const p=e.prescription,from={sets:e.sets,reps:[...p.reps],rir:p.rir,rest:p.restSeconds,method:p.progressionMethod};
        const base=block.find(x=>x.id===d.weekId)?.sessions.find(s=>s.dayId===d.dayId)?.exercises.find(x=>x.slotId===d.slotId);
        const rawRir=d.values.rir!=null?p.rir+d.values.rir-base.prescription.rir:p.rir;
        return {weekId:w.id,week:w.absoluteWeek,phase:w.phase,status:'requested',from,to:{...to,reps:[...to.reps]},rirFloored:rawRir<0};
    });
}

// Reconcile only against the exact plan returned by our own approved review,
// never an unrelated fresh read. Residuals are absolute, single-week intent:
// an already committed relative change must not be added a second time.
export function remainingProgramDrafts(drafts,originalBlock,committedWeeks,reasonFor=()=>undefined){
    const out=[];
    for(const d of drafts)for(const w of originalBlock.filter(w=>draftCovers(d,w,originalBlock))){
        const old=w.sessions.find(s=>s.dayId===d.dayId)?.exercises.find(e=>e.slotId===d.slotId);
        const desired=draftTarget(d,originalBlock,w,old);
        const cur=committedWeeks.find(x=>x.id===w.id)?.sessions.find(s=>s.dayId===d.dayId)?.exercises.find(e=>e.slotId===d.slotId);
        const same=!!desired&&!!cur&&old.exerciseId===cur.exerciseId;
        const values={};
        if(desired)for(const [k,v] of Object.entries(desired)){
            const current=k==='sets'?cur?.sets:k==='rest'?cur?.prescription.restSeconds:k==='method'?cur?.prescription.progressionMethod:cur?.prescription[k];
            if(Object.hasOwn(d.values,k)&&(!same||JSON.stringify(v)!==JSON.stringify(current)))values[k]=structuredClone(v);
        }
        if(!desired)Object.assign(values,structuredClone(d.values));
        if(Object.keys(values).length)out.push({weekId:w.id,dayId:d.dayId,slotId:d.slotId,exerciseId:d.exerciseId??old?.exerciseId,
            scope:'week',name:d.name,values,why:reasonFor(d,w)??(!same?'original exercise unavailable':'Not yet saved')});
    }
    return out;
}

// Advisory timing projection for ordinary unpaired reviewed prescriptions.
// The saved per-week/day construction limit is more specific than the plan
// preference. Do not invent a timing estimate for unsupported protocols.
export function programDayTimePreview(week,day,block,drafts,defaultMinutes){
    const limit=week?.constructionLimits?.days?.find(x=>x.dayId===day?.dayId)?.maximumSeconds;
    const maximumSeconds=Number.isFinite(limit)&&limit>0?limit:Number.isFinite(defaultMinutes)&&defaultMinutes>0?defaultMinutes*60:null;
    const audited=week?.audit?.days?.find(x=>x.dayId===day?.dayId)?.seconds;
    const baseSeconds=Number.isFinite(audited)&&audited>=0?audited:null;
    let requestedSeconds=baseSeconds;
    if(!week||!day||baseSeconds===null)return {baseSeconds,requestedSeconds:null,maximumSeconds,over:false};
    for(const e of day.exercises){
        const d=draftEntry(drafts,block,week,day.dayId,e.slotId);
        if(!d)continue;
        const t=draftTarget(d,block,week,e),p=e.prescription;
        if(!t||p.advancedTechnique||day.executionGroups?.some(g=>g.optionIds.includes(e.slotId))||
            !Number.isFinite(e.activeSeconds)||e.activeSeconds<=0||!Number.isFinite(p.reps?.[1])||p.reps[1]<=0||
            !Number.isSafeInteger(t.sets)||t.sets<1||!Number.isFinite(t.rest)||t.rest<0){
            requestedSeconds=null;break;
        }
        const active=Math.max(e.activeSeconds,Math.ceil(e.activeSeconds*t.reps[1]/p.reps[1]));
        requestedSeconds+=t.sets*active+(t.sets-1)*t.rest-e.sets*e.activeSeconds-(e.sets-1)*p.restSeconds;
    }
    return {baseSeconds,requestedSeconds,maximumSeconds,over:requestedSeconds!==null&&maximumSeconds!==null&&requestedSeconds>maximumSeconds};
}

// Review identity is checked at the screen boundary before accepting any
// engine fingerprint, including structural changes with no numeric draft.
export function programReviewSourceMatches(review,source,operation){
    const p=review?.proposal;
    return review?.status==='operation_review'&&review.mayAutoApply===false&&!!p&&
        p.operation===operation&&p.workspaceRevision===source.workspaceRevision&&p.sourcePlanId===source.planId&&
        p.sourcePlanRevision===source.planRevision&&p.plan?.id===source.planId&&
        Number.isSafeInteger(p.plan?.revision)&&p.plan.revision>source.planRevision;
}
export function exactProgramResetDiff(diff,q,row){
    const from=diff?.from,p=row?.prescription;
    return !!q&&!!p&&diff?.kind==='program_prescription_reset'&&diff.weekId===q.weekId&&diff.dayId===q.dayId&&
        diff.slotId===q.slotId&&diff.exerciseId===row.exerciseId&&diff.restPreserved===true&&
        from?.sets===row.sets&&from.rir===p.rir&&from.method===p.progressionMethod&&
        JSON.stringify(from.reps)===JSON.stringify(p.reps);
}

// The sandbox uses the same ordered absolute steps as the finite save.
// If any draft cannot be resolved, do not certify a partial hypothetical.
export function programScenarioSteps(drafts,block,plan){
    const steps=[];
    for(const d of drafts){
        const covered=block.filter(w=>draftCovers(d,w,block)).reverse();
        if(!covered.length)return null;
        for(const w of covered){
        const e=plan?.weeks?.find(x=>x.id===w.id)?.sessions.find(x=>x.dayId===d.dayId)?.exercises.find(x=>x.slotId===d.slotId);
        const t=e&&draftTarget(d,block,w,e),p=e?.prescription;
        if(!t||!p)return null;
        const q={weekId:w.id,dayId:d.dayId,slotId:d.slotId};
        if(t.sets!==e.sets||JSON.stringify(t.reps)!==JSON.stringify(p.reps)||t.rir!==p.rir||t.method!==p.progressionMethod)
            steps.push({operation:'edit_program_prescription',prescriptionEdit:{...q,sets:t.sets,reps:[...t.reps],rir:t.rir,
                ...(t.method!==p.progressionMethod?{method:t.method}:{})}});
        if(t.rest!==p.restSeconds)steps.push({operation:'edit_program_rest',restEdit:{...q,restSeconds:t.rest}});
        }
    }
    return steps.length>=1&&steps.length<=32?steps:null;
}
// Require full comparable evidence, not just arithmetically valid supplied
// deltas. Missing catalog targets stay unknown, never synthesized as zero.
function exactScenarioWeekEvidence(w,steps,changes){
    const valid=n=>Number.isSafeInteger(n)&&n>=0;
    const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
    const targets=x=>record(x)&&Object.entries(x).every(([k,n])=>k.startsWith('direct.')&&valid(n));
    const b=w.before,a=w.after,d=w.delta;
    if(!b||!a||!d||!targets(b.directMilliSets)||!targets(a.directMilliSets)||!record(d.directMilliSets))return false;
    const shared=Object.keys(b.directMilliSets).filter(k=>Object.hasOwn(a.directMilliSets,k));
    if(Object.keys(d.directMilliSets).length!==shared.length||!shared.every(k=>Object.hasOwn(d.directMilliSets,k)&&
        d.directMilliSets[k]===a.directMilliSets[k]-b.directMilliSets[k]))return false;
    const days=x=>Array.isArray(x.days)&&x.days.length>0&&x.days.every(y=>typeof y?.dayId==='string'&&y.dayId.length>0&&valid(y.auditedPlannedSeconds)&&valid(y.workingSets))&&
        new Set(x.days.map(y=>y.dayId)).size===x.days.length&&
        x.days.reduce((n,y)=>n+y.auditedPlannedSeconds,0)===x.auditedPlannedSeconds&&x.days.reduce((n,y)=>n+y.workingSets,0)===x.workingSets;
    if(!days(b)||!days(a)||b.days.length!==a.days.length)return false;
    const states=new Map(b.days.map(y=>[y.dayId,{...y}]));
    let total=b.workingSets;
    const direct={...b.directMilliSets};
    for(const change of changes.filter(x=>x.weekId===w.weekId)){
        const day=states.get(change.dayId);
        if(!day||change.previousSets!==total||!valid(change.beforeSeconds)||!valid(change.afterSeconds)||change.beforeSeconds!==day.auditedPlannedSeconds)return false;
        let sets=0;
        if(change.kind==='program_prescription'){
            if(!valid(change.from?.sets)||!valid(change.to?.sets)||change.from.sets<1||change.to.sets<1||!Array.isArray(change.ledgerChanges))return false;
            sets=change.to.sets-change.from.sets;
        }else if(change.kind!=='program_rest'||change.ledgerChanges!==undefined)return false;
        if(!valid(day.workingSets+sets)||!valid(total+sets)||change.proposedSets!==total+sets)return false;
        total+=sets;day.workingSets+=sets;day.auditedPlannedSeconds=change.afterSeconds;
        const seen=new Set();
        for(const item of change.ledgerChanges??[]){
            if(typeof item?.id!=='string'||seen.has(item.id)||!valid(item.from)||!valid(item.to))return false;
            seen.add(item.id);
            if(Object.hasOwn(direct,item.id)){
                if(direct[item.id]!==item.from)return false;
                direct[item.id]=item.to;
            }
        }
    }
    const capacity=w.capacity;
    if(capacity?.meaning!=='saved_construction_limits_not_recovery_capacity'||!Array.isArray(capacity.days)||!Array.isArray(capacity.direct)||
        capacity.days.length!==b.days.length||new Set(capacity.days.map(d=>d.dayId)).size!==b.days.length||
        capacity.direct.length!==shared.length||new Set(capacity.direct.map(t=>t.id)).size!==shared.length)return false;
    for(const day of capacity.days){
        const before=b.days.find(d=>d.dayId===day.dayId),after=a.days.find(d=>d.dayId===day.dayId);
        if(!before||!after||!valid(day.maximumSeconds)||day.maximumSeconds<1||!valid(day.beforeRemainingSeconds)||!valid(day.afterRemainingSeconds)||
            day.maximumSeconds-before.auditedPlannedSeconds!==day.beforeRemainingSeconds||day.maximumSeconds-after.auditedPlannedSeconds!==day.afterRemainingSeconds)return false;
    }
    for(const target of capacity.direct){
        if(!shared.includes(target.id)||!['min','preferred','max','before','after'].every(k=>valid(target[k]))||
            target.min>target.preferred||target.preferred>target.max||target.before!==b.directMilliSets[target.id]||target.after!==a.directMilliSets[target.id]||
            target.before<target.min||target.before>target.max||target.after<target.min||target.after>target.max)return false;
    }
    return total===a.workingSets&&a.days.every(y=>states.get(y.dayId)?.workingSets===y.workingSets&&
        states.get(y.dayId)?.auditedPlannedSeconds===y.auditedPlannedSeconds)&&shared.every(k=>direct[k]===a.directMilliSets[k])&&steps.every(s=>{
        const edit=s.prescriptionEdit??s.restEdit;
        return edit.weekId!==w.weekId||states.has(edit.dayId);
    });
}
export function exactProgramScenario(result,source,steps){
    if(result?.status!=='program_scenario_ready'||!source||!Array.isArray(steps)||!steps.length||
        result.workspaceRevision!==source.workspaceRevision||result.planId!==source.planId||result.planRevision!==source.planRevision||
        result.mayAutoApply!==false||result.requiresFreshReview!==true||result.protectedWeeksUnchanged!==true||
        result.evidence!=='engine_reviewed_planned_audits'||result.durationMeaning!=='audited_plan_estimate_not_observed_duration'||
        result.muscleCoverage!=='audited_direct_target_ledgers_only'||
        !Array.isArray(result.changes)||result.changes.length!==steps.length||
        !steps.every((st,i)=>exactProgramEditDiff(result.changes[i],st))||
        Object.hasOwn(result,'approvalFingerprint')||Object.hasOwn(result,'proposal'))return null;
    const ids=new Set(steps.map(s=>(s.prescriptionEdit??s.restEdit).weekId));
    const valid=n=>Number.isSafeInteger(n)&&n>=0;
    if(!Array.isArray(result.weeks)||result.weeks.length!==ids.size||
        new Set(result.weeks.map(w=>w.weekId)).size!==ids.size||
        result.weeks.some(w=>!ids.has(w.weekId)||!Number.isSafeInteger(w.absoluteWeek)||w.absoluteWeek<1||
            !w.before||!w.after||!w.delta||
            !['workingSets','auditedPlannedSeconds'].every(k=>valid(w.before[k])&&valid(w.after[k])&&w.delta[k]===w.after[k]-w.before[k])||
            !exactScenarioWeekEvidence(w,steps,result.changes)))return null;
    return result;
}
