import {planCycle} from './phase-policy.mjs';
import {planAutomaticCycle} from './automatic-intent.mjs';

// Review/apply boundary, independent of UI and persistence. Canonical
// bytes reject unsupported values; Web Crypto works in modern browsers
// and Node. Fingerprints identify content, not authenticate a caller.
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=(reason,detail=null)=>({status:'operation_unresolved',reason,detail,proposal:null});
const order=(a,b)=>a<b?-1:a>b?1:0;
function canonical(v){
    if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
    if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
    if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
    if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)
        return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort(order)
            .map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
    throw new TypeError('UNSUPPORTED_CANONICAL_VALUE');
}
const same=(a,b)=>canonical(a)===canonical(b);
async function fingerprint(v){
    const bytes=new TextEncoder().encode(canonical(v));
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
const operations=new Set(['create_program','create_cycle','optimize','refresh','restart','duplicate']);
const edits=new Set(['optimize','refresh']);
const copies=new Set(['restart','duplicate']);
const locked=new Set(['issued','completed']);
function validateWorkspace(w){
    if(!w||!int(w.revision,0,Number.MAX_SAFE_INTEGER-1)||!Array.isArray(w.plans)||w.plans.length>1000)return false;
    const ids=new Set();
    for(const p of w.plans){
        if(!p||!key(p.id)||ids.has(p.id)||!int(p.revision,1,Number.MAX_SAFE_INTEGER-1)||
            !key(p.policyVersion)||!p.preferences||typeof p.preferences!=='object'||
            !Array.isArray(p.weeks)||!int(p.weeks.length,1,104))return false;
        ids.add(p.id);
        if(p.weeks.some((week,i)=>!week||!key(week.id)||week.absoluteWeek!==i+1||
            !['planned','issued','completed'].includes(week.status)||
            !Array.isArray(week.sessions)||!Array.isArray(week.protectedSlotIds)||
            new Set(week.protectedSlotIds).size!==week.protectedSlotIds.length||
            week.protectedSlotIds.some(id=>!key(id))||
            !key(week.blockId)||!key(week.phase)||!int(week.weekInBlock,1,104))||
            new Set(p.weeks.map(w=>w.id)).size!==p.weeks.length)return false;
    }
    return true;
}
const executable=w=>({blockId:w.blockId,phase:w.phase,weekInBlock:w.weekInBlock,
    absoluteWeek:w.absoluteWeek,sessions:w.sessions});
const topology=w=>({blockId:w.blockId,phase:w.phase,weekInBlock:w.weekInBlock,
    absoluteWeek:w.absoluteWeek,days:w.sessions.map(s=>s.dayId)});
function bySlot(w){
    const result=new Map();
    for(const s of w.sessions){
        if(!key(s?.dayId)||!Array.isArray(s.exercises))return null;
        for(const e of s.exercises){
            if(!key(e?.slotId)||!key(e.exerciseId)||!int(e.sets,1,20)||!e.prescription||result.has(e.slotId))return null;
            result.set(e.slotId,{dayId:s.dayId,exercise:e});
        }
    }
    return result;
}
const manual=e=>e.userOwned===true||e.protected===true||
    e.prescription?.owner==='manual'||e.prescription?.progressionSelection?.source==='manual'||
    Object.values(e.prescription?.ownership??{}).includes('user');
function protectedSlots(week){
    const slots=bySlot(week);
    if(!slots)return null;
    const ids=new Set(week.protectedSlotIds);
    for(const [id,row] of slots)if(manual(row.exercise))ids.add(id);
    if([...ids].some(id=>!slots.has(id)))return null;
    return [...ids].sort(order);
}
function checkProtection(before,after){
    const ids=protectedSlots(before),a=bySlot(before),b=bySlot(after);
    if(!ids||!a||!b)return 'INVALID_PROTECTED_ROSTER';
    for(const id of ids)if(!b.has(id)||!same(a.get(id),b.get(id)))return 'PROTECTED_SLOT_CHANGED:'+id;
    // Explicit authored order/paired groups are protected as a whole.
    for(const session of before.sessions)if(session.executionGroups?.length){
        const next=after.sessions.find(s=>s.dayId===session.dayId);
        if(!next||!same(session.executionGroups,next.executionGroups??[]))return 'PROTECTED_GROUP_CHANGED:'+session.dayId;
    }
    return null;
}
// Conservative first policy: edits cannot silently contract actual
// straight work or direct muscle work. Recompute from executable rows,
// not a cached volume summary. Explicit reduction review is a future path.
function doseFor(week,catalog){
    const slots=bySlot(week),direct=new Map();
    if(!slots)return null;
    let sets=0;
    for(const {exercise} of slots.values()){
        const ex=catalog.get(exercise.exerciseId);
        if(!ex?.muscles)return null;
        sets+=exercise.sets;
        for(const [m,c] of Object.entries(ex.muscles))if(c.credit===1)
            direct.set(m,(direct.get(m)??0)+exercise.sets);
    }
    return {sets,direct};
}
function contraction(before,after,catalog){
    const a=doseFor(before,catalog),b=doseFor(after,catalog);
    if(!a||!b)return {reason:'SOURCE_DOSE_NOT_RECOMPUTABLE'};
    if(b.sets<a.sets)return {reason:'WORKING_SET_CONTRACTION',before:a.sets,after:b.sets};
    for(const [muscle,sets] of a.direct)if((b.direct.get(muscle)??0)<sets)
        return {reason:'DIRECT_DOSE_CONTRACTION',muscle,before:sets,after:b.direct.get(muscle)??0};
    return null;
}
function summarize(before,after){
    const a=before?bySlot(before):new Map(),b=bySlot(after);
    const sets=m=>[...m.values()].reduce((n,r)=>n+r.exercise.sets,0);
    return {week:after.absoluteWeek,previousSets:sets(a),proposedSets:sets(b),
        added:[...b.keys()].filter(id=>!a.has(id)),removed:[...a.keys()].filter(id=>!b.has(id)),
        changed:[...b.keys()].filter(id=>a.has(id)&&!same(a.get(id),b.get(id)))};
}
export async function reviewPlanOperation(workspace,request){
    try{
        if(!validateWorkspace(workspace)||!request||!operations.has(request.operation)||
            request.expectedWorkspaceRevision!==workspace.revision||
            !key(request.targetPolicyVersion)||!request.construction||
            !['automatic','explicit'].includes(request.construction.kind))
            return fail('INVALID_OPERATION_OR_STALE_WORKSPACE');
        const op=request.operation,isEdit=edits.has(op),isCopy=copies.has(op),existing=isEdit||isCopy;
        const source=existing?workspace.plans.find(p=>p.id===request.sourcePlanId):null;
        if(existing&&(!source||source.revision!==request.expectedPlanRevision))
            return fail('STALE_OR_MISSING_SOURCE');
        const id=isEdit?source.id:request.newPlanId;
        if(!key(id)||(!isEdit&&workspace.plans.some(p=>p.id===id)))return fail('PLAN_ID_CONFLICT');
        // Existing preferences are not reinterpreted by Optimize/Refresh.
        // The construction input must be the explicit normalized preference
        // snapshot; validation of its mapping remains an adapter boundary.
        const preferences=existing?source.preferences:request.preferences;
        if(!preferences||typeof preferences!=='object'||
            !same(preferences,request.construction.preferences))return fail('PREFERENCE_SNAPSHOT_MISMATCH');
        const result=request.construction.kind==='automatic'?
            planAutomaticCycle(request.construction.input):planCycle(request.construction.input);
        if(result.status!=='cycle_constructed_for_review')return fail('CONSTRUCTION_UNRESOLVED',result);
        const weeks=result.proposal.weeks;
        if(weeks.some(w=>w.prescriptionStatus!=='prescribed_for_review'||w.audit.status!=='pass'||!bySlot(w)))
            return fail('EXECUTABLE_AUDIT_REQUIRED');
        if(op==='create_program'&&new Set(weeks.map(w=>w.blockId)).size!==1)
            return fail('PROGRAM_REQUIRES_ONE_BLOCK');
        if(existing&&(source.weeks.length!==weeks.length||
            weeks.some((w,i)=>!same(topology(w),topology(source.weeks[i])))))
            return fail('UNAUTHORIZED_PLAN_TOPOLOGY_CHANGE');
        let scope=null;
        if(isEdit){
            if(!Array.isArray(request.scopeWeekIds)||!request.scopeWeekIds.length||
                new Set(request.scopeWeekIds).size!==request.scopeWeekIds.length||
                request.scopeWeekIds.some(id=>!source.weeks.some(w=>w.id===id&&w.status==='planned')))
                return fail('INVALID_OR_LOCKED_SCOPE');
            scope=new Set(request.scopeWeekIds);
        }
        const catalog=new Map(request.construction.input.catalog.map(e=>[e.id,e]));
        const proposed=[],diff=[];
        for(const [i,w] of weeks.entries()){
            const old=source?.weeks[i];
            if(isEdit&&!scope.has(old.id)){
                // Construction used its own preceding executable week. If
                // it differs from the protected predecessor, refuse rather
                // than certify continuity against the wrong source.
                if(!same(executable(old),executable(w)))
                    return fail('OUTSIDE_SCOPE_OR_PREDECESSOR_DIFFERS',{week:old.id});
                proposed.push(structuredClone(old));continue;
            }
            if(old){
                const conflict=checkProtection(old,w);
                if(conflict)return fail('PROTECTED_PROGRAMMING_CHANGED',{week:old.id,conflict});
                const loss=contraction(old,w,catalog);
                if(loss)return fail('DOSE_REDUCTION_REQUIRES_REVIEW',{week:old.id,...loss});
            }
            const next={...(isEdit?structuredClone(old):{}),...structuredClone(w),id:isEdit?old.id:id+':week:'+(i+1),status:'planned',
                protectedSlotIds:old?protectedSlots(old):[]};
            proposed.push(next);diff.push(summarize(old,next));
        }
        const plan={...(isEdit?structuredClone(source):{}),id,revision:isEdit?source.revision+1:1,policyVersion:request.targetPolicyVersion,
            preferences:structuredClone(preferences),weeks:proposed,
            ...(isCopy?{derivedFrom:{planId:source.id,revision:source.revision,operation:op}}:{})};
        if(isEdit&&source.policyVersion===plan.policyVersion&&
            proposed.every((w,i)=>same(executable(w),executable(source.weeks[i]))))
            return {status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE',proposal:null};
        const envelope={schemaVersion:1,operation:op,workspaceRevision:workspace.revision,
            workspaceFingerprint:await fingerprint(workspace),sourcePlanId:source?.id??null,
            sourcePlanRevision:source?.revision??null,scopeWeekIds:scope?[...scope].sort(order):null,
            plan,diff};
        return {status:'operation_review',proposal:envelope,approvalFingerprint:await fingerprint(envelope),
            mayAutoApply:false};
    }catch(e){return fail('OPERATION_CONTRACT_INVALID',String(e?.message??e));}
}

// Return the next workspace value only. An adapter must use a real
// compare-and-swap transaction; this function never writes storage.
export async function applyPlanOperation(workspace,review,approval){
    try{
        if(!validateWorkspace(workspace)||review?.status!=='operation_review'||
            !review.proposal||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||
            await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_APPROVAL_REQUIRED');
        const p=review.proposal;
        if(p.schemaVersion!==1||!operations.has(p.operation))return fail('INVALID_REVIEW_ENVELOPE');
        if(p.workspaceRevision!==workspace.revision||p.workspaceFingerprint!==await fingerprint(workspace))
            return fail('STALE_REVIEW');
        const current=workspace.plans.find(x=>x.id===p.plan.id);
        if(edits.has(p.operation)){
            if(!current||current.id!==p.sourcePlanId||current.revision!==p.sourcePlanRevision||
                p.plan.revision!==current.revision+1)return fail('STALE_SOURCE');
            if(current.weeks.length!==p.plan.weeks.length||!same(current.preferences,p.plan.preferences))return fail('PROTECTED_PLAN_CHANGED');
            const allowed=new Set(p.scopeWeekIds??[]);
            if(current.weeks.some((w,i)=>!allowed.has(w.id)&&!same(w,p.plan.weeks[i])||
                locked.has(w.status)&&!same(w,p.plan.weeks[i])))
                return fail('PROTECTED_WEEK_CHANGED');
            for(const [i,w] of current.weeks.entries())if(allowed.has(w.id)&&checkProtection(w,p.plan.weeks[i]))return fail('PROTECTED_SLOT_CHANGED');
        }else if(current)return fail('PLAN_ID_CONFLICT');
        const plans=edits.has(p.operation)?workspace.plans.map(x=>x.id===p.plan.id?structuredClone(p.plan):structuredClone(x)):
            [...structuredClone(workspace.plans),structuredClone(p.plan)];
        const next={...structuredClone(workspace),revision:workspace.revision+1,plans};
        if(!validateWorkspace(next))return fail('INVALID_RESULT_WORKSPACE');
        return {status:'operation_applied_for_persistence',workspace:next,appliedFingerprint:review.approvalFingerprint};
    }catch(e){return fail('APPLY_CONTRACT_INVALID',String(e?.message??e));}
}
