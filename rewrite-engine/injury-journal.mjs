import {fingerprint} from './plan-operations.mjs';
import {restoreWorkout,workoutExercises} from './session-runtime.mjs';

// Preserve incumbent region vocabulary and severity choices. These are
// athlete-reported training restrictions, not medical interpretations.
export const INJURY_REGIONS=Object.freeze({
    shoulder:['shoulders'],elbow:['biceps','triceps','forearms'],wrist:['forearms'],
    hip:['glutes','adductors','abductors'],knee:['quads','hamstrings'],ankle:['calves'],
    neck:['neck','traps'],upper_back:['upper_back','traps','lats'],lower_back:['lower_back'],
    chest:['chest'],core:['abs']
});
const impactOf={twinge:'monitor',sore:'reduce',sharp:'skip'};
export const defaultInjuryImpact=level=>Object.hasOwn(impactOf,level)?impactOf[level]:null;
const parts=new Set(Object.values(INJURY_REGIONS).flat());
function validOnset(s){
    if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
    const date=new Date(s+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===s;
}
const sides=['left','right','both','unspecified'];
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const fail=reason=>({status:'injury_unresolved',reason});
function validReport(r){
    return r&&Object.keys(r).every(k=>['region','part','side','level','impact','note','onset'].includes(k))&&
        (Object.hasOwn(INJURY_REGIONS,r.region)?(r.part===undefined||parts.has(r.part)):
            r.region===null&&parts.has(r.part))&&sides.includes(r.side)&&
        (r.onset===undefined||r.onset===null||validOnset(r.onset))&&
        (r.level===null||Object.hasOwn(impactOf,r.level))&&
        ['monitor','reduce','skip'].includes(r.impact)&&
        typeof r.note==='string'&&r.note.length<=4000;
}
export function injuryJournalIndex(events=[]){
    if(!Array.isArray(events)||events.length>100000)return fail('INVALID_INJURY_HISTORY');
    const latest=new Map(),ids=new Set();
    for(const e of events){
        if(!e||Object.keys(e).some(k=>!['id','injuryId','previousEventId','at','action','report'].includes(k))||
            !key(e.id)||!key(e.injuryId)||ids.has(e.id)||
            !int(e.at,1,Number.MAX_SAFE_INTEGER)||
            !['report','resolve','remove'].includes(e.action)||
            (e.action==='report'?!validReport(e.report):e.report!==null))
            return fail('INVALID_INJURY_EVENT');
        const prior=latest.get(e.injuryId);
        if(e.previousEventId!==(prior?.id??null)||prior&&e.at<prior.at||
            prior?.action==='remove'||e.action!=='report'&&prior?.action!=='report'&&
            !(e.action==='remove'&&prior?.action==='resolve'))
            return fail('INVALID_INJURY_LINEAGE');
        latest.set(e.injuryId,e);ids.add(e.id);
    }
    return {status:'injury_index_ready',latest};
}
// Removal is a journal tombstone, not physical erasure of prior reports.
// A separate explicit privacy-erasure operation would need its own contract.
export function readInjuryJournal(workspace){
    const index=injuryJournalIndex(workspace?.injuryEvents);
    if(index.status!=='injury_index_ready')return index;
    return {status:'injury_journal_ready',active:[...index.latest.values()].filter(e=>e.action==='report')
        .sort((a,b)=>b.at-a.at||(a.id<b.id?-1:1)).map(e=>structuredClone(e)),
        history:structuredClone(workspace?.injuryEvents??[])};
}
export async function applyInjuryEvent(w,request){
    try{
        const index=injuryJournalIndex(w?.injuryEvents),e=request?.event;
        if(index.status!=='injury_index_ready')return index;
        if(!int(w?.revision,0,Number.MAX_SAFE_INTEGER-1)||!e||!key(e.id))
            return fail('INVALID_INJURY_REQUEST');
        const events=w.injuryEvents??[],prior=events.find(x=>x.id===e.id);
        if(prior)return await fingerprint(prior)===await fingerprint(e)?
            {status:'injury_already_applied',workspace:w}:fail('INJURY_EVENT_ID_CONFLICT');
        if(e.id.startsWith('legacy-injury:'))return fail('RESERVED_INJURY_IMPORT_EVENT_ID');
        if(request.expectedWorkspaceRevision!==w.revision)return fail('STALE_WORKSPACE');
        const nextEvents=[...events,structuredClone(e)],checked=injuryJournalIndex(nextEvents);
        if(checked.status!=='injury_index_ready')return checked;
        return {status:'injury_event_ready',workspace:{...structuredClone(w),
            revision:w.revision+1,injuryEvents:nextEvents}};
    }catch{return fail('INVALID_INJURY_REQUEST');}
}
export async function commitInjuryEvent(store,request){
    if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')
        return fail('INJURY_STORE_REQUIRED');
    try{
        request=structuredClone(request);
        const w=await store.read(),r=await applyInjuryEvent(w,request);
        if(r.status!=='injury_event_ready')return r;
        if(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},r.workspace))return r;
        const retry=await applyInjuryEvent(await store.read(),request);
        return retry.status==='injury_already_applied'?retry:fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch{return fail('PERSISTENCE_RESULT_UNKNOWN');}
}
// Read-only exact workout review. exerciseParts is a reviewed canonical
// catalog projection (primary and secondary legacy muscle identifiers).
// Unknown coverage is surfaced, not treated as evidence of safety.
export function reviewInjuryRestrictions(workspace,exerciseParts){
    const journal=readInjuryJournal(workspace);
    if(journal.status!=='injury_journal_ready')return journal;
    if(!exerciseParts||typeof exerciseParts!=='object'||Array.isArray(exerciseParts)||
        Object.values(exerciseParts).some(p=>!Array.isArray(p)||!p.length||p.some(x=>!key(x))))
        return fail('INVALID_INJURY_CATALOG_PROJECTION');
    const replay=restoreWorkout(workspace?.activeWorkout);
    if(replay.status!=='session_ready'||replay.state.status!=='active')return fail('ACTIVE_WORKOUT_REQUIRED');
    const state=replay.state,slots=[],unknownExerciseIds=[];
    for(const e of workoutExercises(state)){
        const {slotId,exerciseId}=e.identity,parts=Object.hasOwn(exerciseParts,exerciseId)?exerciseParts[exerciseId]:null;
        if(!parts){unknownExerciseIds.push(exerciseId);continue;}
        const matches=journal.active.filter(x=>(INJURY_REGIONS[x.report.region]??[x.report.part]).some(p=>parts.includes(p)));
        if(!matches.length)continue;
        const rank={monitor:0,reduce:1,skip:2};
        const impact=matches.reduce((a,b)=>rank[b.report.impact]>rank[a]?b.report.impact:a,'monitor');
        const rows=state.rows.filter(r=>r.identity.slotId===slotId);
        const pending=rows.filter(r=>r.kind==='working'&&r.status==='pending');
        const keep=impact==='skip'?0:impact==='reduce'?Math.ceil(pending.length/2):pending.length;
        const structured=!!e.technique||!!e.strengthScheme||!!e.percentageProtocol||
            (state.executionGroups??[]).some(g=>g.optionIds.includes(slotId))||
            rows.some(r=>r.kind==='extension'&&r.status==='pending');
        slots.push({slotId,exerciseId,impact,injuryEventIds:matches.map(x=>x.id),
            completedWorkingSets:rows.filter(r=>r.kind==='working'&&r.status==='performed').length,
            pendingWorkingSets:pending.length,proposedRemainingWorkingSets:keep,
            proposedSkipRowIds:pending.slice(keep).map(r=>r.id),
            pendingWarmupRowIds:rows.filter(r=>r.kind==='warmup'&&r.status==='pending').map(r=>r.id),
            structuredProtocolReviewRequired:structured});
    }
    return {status:'injury_restrictions_review',workspaceRevision:workspace.revision,
        workoutId:state.workoutId,workoutRevision:state.revision,slots,
        unknownExerciseIds:[...new Set(unknownExerciseIds)],mayAutoApply:false,
        areaMatchingIsNotDiagnosis:true};
}
