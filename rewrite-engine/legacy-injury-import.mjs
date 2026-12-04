import {fingerprint} from './plan-operations.mjs';
import {injuryJournalIndex,INJURY_REGIONS} from './injury-journal.mjs';

const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const timestamp=n=>Number.isSafeInteger(n)&&n>0;
const fail=(reason,detail=null)=>({status:'legacy_injury_unresolved',reason,detail});
const clone=v=>structuredClone(v);
const knownParts=new Set(Object.values(INJURY_REGIONS).flat());
const impacts=['monitor','reduce','skip'],levels=['twinge','sore','sharp'];
// Snapshot migration, not invented historical event reconstruction.
// Preserve all original fields (including adjustment history and notes)
// in the local archive; imported events represent the source's saved state.
async function convert(rows){
    if(!Array.isArray(rows)||rows.length>5000)return fail('INVALID_LEGACY_INJURY_LOG');
    const events=[],ids=new Set();
    for(const row of rows){
        if(!row||!key(row.id)||ids.has(row.id)||!timestamp(row.at)||
            row.resolvedAt!=null&&(!timestamp(row.resolvedAt)||row.resolvedAt<row.at)||
            row.updatedAt!=null&&(!timestamp(row.updatedAt)||row.updatedAt<row.at))
            return fail('INVALID_LEGACY_INJURY_ID_OR_DATE',row?.id??null);
        if(row.region!=null&&!Object.hasOwn(INJURY_REGIONS,row.region)||
            row.region==null&&!knownParts.has(row.part)||
            row.part!=null&&!knownParts.has(row.part)||
            row.level!=null&&!levels.includes(row.level)||
            row.impact!=null&&!impacts.includes(row.impact)||
            row.side!=null&&!['left','right','both','unspecified'].includes(row.side)||
            row.note!=null&&typeof row.note!=='string')
            return fail('LEGACY_INJURY_FIELDS_REQUIRE_REVIEW',row.id);
        ids.add(row.id);
        const digest=await fingerprint(row.id),id='legacy-injury:'+digest;
        const report={region:row.region??null,...(row.part!=null?{part:row.part}:{}),
            side:row.side??'unspecified',level:row.level??null,
            impact:row.impact??'monitor',note:row.note??'',
            ...(row.onset!=null?{onset:row.onset}:{})};
        const created={id:id+':report',injuryId:row.id,previousEventId:null,at:row.at,action:'report',report};
        events.push(created);
        if(row.resolvedAt!=null)events.push({id:id+':resolve',injuryId:row.id,previousEventId:created.id,
            at:row.resolvedAt,action:'resolve',report:null});
    }
    const index=injuryJournalIndex(events);
    if(index.status!=='injury_index_ready')return fail('LEGACY_INJURY_CONVERSION_REFUSED',index.reason);
    return {status:'legacy_injury_converted',events};
}
export async function reviewLegacyInjuryImport(workspace,request){
    try{
        if(!workspace||!Number.isSafeInteger(workspace.revision)||workspace.revision<0||
            workspace.revision>=Number.MAX_SAFE_INTEGER||!key(request?.operationId)||
            request.expectedWorkspaceRevision!==workspace.revision)
            return fail('INVALID_OR_STALE_INJURY_IMPORT');
        if(workspace.activeWorkout)return fail('ACTIVE_WORKOUT_IMPORT_LOCK');
        if(!await verifyLegacyInjuryImports(workspace))return fail('INVALID_LEGACY_INJURY_IMPORT_HISTORY');
        const existing=injuryJournalIndex(workspace.injuryEvents);
        if(existing.status!=='injury_index_ready')return existing;
        const archive=workspace.legacyInjuryImports??[];
        if(!Array.isArray(archive)||archive.length>=100||archive.some(x=>x.operationId===request.operationId))
            return fail('INJURY_IMPORT_ID_UNAVAILABLE');
        const source=clone(request.rows),converted=await convert(source);
        if(converted.status!=='legacy_injury_converted')return converted;
        if(!source.length)return fail('NO_LEGACY_INJURIES');
        const sourceFingerprint=await fingerprint(source);
        if(archive.some(x=>x.sourceFingerprint===sourceFingerprint))return fail('LEGACY_INJURIES_ALREADY_IMPORTED');
        if(source.some(row=>existing.latest.has(row.id)))return fail('INJURY_ID_COLLISION');
        const combined=[...(workspace.injuryEvents??[]),...converted.events];
        if(injuryJournalIndex(combined).status!=='injury_index_ready')return fail('COMBINED_INJURY_HISTORY_INVALID');
        const proposal={policyVersion:'legacy-injury-import-v1',operationId:request.operationId,
            workspaceRevision:workspace.revision,workspaceFingerprint:await fingerprint(workspace),
            sourceFingerprint,source,events:converted.events,
            activeCount:source.filter(r=>r.resolvedAt==null).length,
            resolvedCount:source.filter(r=>r.resolvedAt!=null).length,
            preservesOriginalAdjustmentHistory:true,mayAutoApply:false};
        return {status:'legacy_injury_import_review',proposal,approvalFingerprint:await fingerprint(proposal)};
    }catch{return fail('INJURY_IMPORT_REVIEW_FAILED');}
}
export async function applyLegacyInjuryImport(workspace,{request,review,approval}={}){
    try{
        if(!await verifyLegacyInjuryImports(workspace))return fail('INVALID_LEGACY_INJURY_IMPORT_HISTORY');
        const archive=workspace?.legacyInjuryImports??[],prior=archive.find(x=>x.operationId===request?.operationId);
        if(prior)return await fingerprint(request.rows)===prior.sourceFingerprint&&
            approval?.accepted===true&&approval.fingerprint===prior.approvalFingerprint&&
            review?.approvalFingerprint===prior.approvalFingerprint&&
            await fingerprint(review.proposal)===prior.approvalFingerprint?
            {status:'legacy_injury_import_already_applied',workspace}:fail('INJURY_IMPORT_ID_CONFLICT');
        const fresh=await reviewLegacyInjuryImport(workspace,request);
        if(fresh.status!=='legacy_injury_import_review')return fresh;
        if(approval?.accepted!==true||approval.fingerprint!==fresh.approvalFingerprint||
            review?.approvalFingerprint!==fresh.approvalFingerprint||
            await fingerprint(review.proposal)!==fresh.approvalFingerprint)return fail('EXACT_INJURY_IMPORT_APPROVAL_REQUIRED');
        const p=fresh.proposal,record={operationId:p.operationId,sourceFingerprint:p.sourceFingerprint,
            approvalFingerprint:fresh.approvalFingerprint,source:clone(p.source),eventIds:p.events.map(e=>e.id)};
        return {status:'legacy_injury_import_ready',workspace:{...clone(workspace),revision:workspace.revision+1,
            injuryEvents:[...clone(workspace.injuryEvents??[]),...clone(p.events)],legacyInjuryImports:[...clone(archive),record]}};
    }catch{return fail('INJURY_IMPORT_APPLICATION_FAILED');}
}
export async function commitLegacyInjuryImport(store,args){
    if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')return fail('INJURY_IMPORT_STORE_REQUIRED');
    try{
        args=clone(args);const w=await store.read(),r=await applyLegacyInjuryImport(w,args);
        if(r.status!=='legacy_injury_import_ready')return r;
        if(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},r.workspace))return r;
        const retry=await applyLegacyInjuryImport(await store.read(),args);
        return retry.status==='legacy_injury_import_already_applied'?retry:fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch{return fail('PERSISTENCE_RESULT_UNKNOWN');}
}
export async function verifyLegacyInjuryImports(workspace){
    try{
        const imports=workspace?.legacyInjuryImports??[],events=workspace?.injuryEvents??[];
        if(!Array.isArray(imports)||imports.length>100||!Array.isArray(events)||
            new Set(imports.map(x=>x?.operationId)).size!==imports.length||injuryJournalIndex(events).status!=='injury_index_ready')return false;
        const byId=new Map(events.map(e=>[e.id,e])),seen=new Set();
        for(const entry of imports){
            if(!key(entry.operationId)||!Array.isArray(entry.eventIds)||
                typeof entry.approvalFingerprint!=='string'||await fingerprint(entry.source)!==entry.sourceFingerprint)
                return false;
            const rebuilt=await convert(entry.source);
            if(rebuilt.status!=='legacy_injury_converted'||rebuilt.events.length!==entry.eventIds.length)return false;
            for(const [i,e] of rebuilt.events.entries()){
                if(entry.eventIds[i]!==e.id||seen.has(e.id)||
                    await fingerprint(byId.get(e.id))!==await fingerprint(e))return false;
                seen.add(e.id);
            }
        }
        return events.every(e=>!e.id.startsWith('legacy-injury:')||seen.has(e.id));
    }catch{return false;}
}
