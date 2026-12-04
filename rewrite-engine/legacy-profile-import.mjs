import {verifyLegacySettings} from './legacy-settings.mjs';
import {trainingProfileIndex} from './training-profile.mjs';
import {fingerprint} from './plan-operations.mjs';
const fail=(reason,detail=null)=>({status:'legacy_profile_unresolved',reason,detail});
const clone=x=>structuredClone(x);
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const time=x=>Number.isSafeInteger(x)&&x>0&&x<=8640000000000000;
const unit=x=>['lb','kg'].includes(x);
const number=x=>(typeof x==='number'||typeof x==='string'&&/^\d+(?:\.\d+)?$/.test(x.trim()))&&Number.isFinite(Number(x))?Number(x):null;
const empty=x=>x===null||x===undefined||x==='';
const owns=o=>typeof o?.writable==='function'&&typeof o?.require==='function'&&o.writable();
function sourceOf(data){
    return Object.fromEntries(['unit','bodyweight','sex','birth','birthEst','age','bwLog','savedAt'].filter(k=>Object.hasOwn(data,k)).map(k=>[k,clone(data[k])]));
}
function compile(source,request){
    if(!source||!key(request?.operationId)||!time(request.at)||
        !Array.isArray(request.missingWeightUnits)||new Set(request.missingWeightUnits.map(x=>x?.observedAt)).size!==request.missingWeightUnits.length||
        request.missingWeightUnits.some(x=>!time(x?.observedAt)||!unit(x.unit)))return fail('EXPLICIT_LEGACY_PROFILE_REVIEW_REQUIRED');
    if(!Array.isArray(source.bwLog??[])||(source.bwLog??[]).length>10000||
        !empty(source.sex)&&!['male','female'].includes(source.sex)||
        source.birthEst!==undefined&&typeof source.birthEst!=='boolean')return fail('LEGACY_PROFILE_FIELDS_REQUIRE_REVIEW');
    const reference=empty(source.sex)?null:source.sex;
    // Older age-only snapshots are retained in the archive, never
    // converted to an invented birthday without explicit resolution.
    let birthDate=empty(source.birth)?null:source.birth,birthEstimated=!!source.birthEst&&birthDate!==null;
    if(birthDate===null&&!empty(source.age)){
        if(!Object.hasOwn(request,'reviewedBirthDate')||!(request.reviewedBirthDate===null||typeof request.reviewedBirthDate==='string'))
            return fail('LEGACY_AGE_ONLY_REQUIRES_REVIEW');
        birthDate=request.reviewedBirthDate;birthEstimated=birthDate!==null;
    }else if(request.reviewedBirthDate!==undefined)return fail('LEGACY_BIRTH_OVERRIDE_NOT_ALLOWED');
    let bodyWeightOverride=null;
    if(!empty(source.bodyweight)){
        const value=number(source.bodyweight);
        if(value===null||value<=0)return fail('LEGACY_PROFILE_BODYWEIGHT_REQUIRES_REVIEW');
        const selectedUnit=unit(source.unit)?source.unit:request.missingProfileUnit;
        if(!unit(selectedUnit)||unit(source.unit)&&request.missingProfileUnit!==undefined)return fail('LEGACY_PROFILE_UNIT_REQUIRES_REVIEW');
        bodyWeightOverride={value,unit:selectedUnit};
    }else if(request.missingProfileUnit!==undefined)return fail('UNMATCHED_LEGACY_PROFILE_UNIT_REVIEW');
    const events=[],used=new Set(),dates=new Set();
    const rows=[...(source.bwLog??[])].sort((a,b)=>(a?.date??0)-(b?.date??0));
    for(const row of rows){
        const value=number(row?.w);
        if(!time(row?.date)||row.date>request.at||dates.has(row.date)||value===null||value<=0)
            return fail('LEGACY_WEIGH_IN_REQUIRES_REVIEW',row?.date??null);
        dates.add(row.date);
        const decision=request.missingWeightUnits.find(x=>x.observedAt===row.date);
        // A current display unit is not proof of a historical weigh-in unit.
        const recorded=unit(row.unit)?row.unit:empty(row.unit)?decision?.unit:null;
        if(!unit(recorded)||unit(row.unit)&&decision)return fail('LEGACY_WEIGH_IN_UNIT_REQUIRES_REVIEW',row.date);
        if(decision)used.add(row.date);
        const id='legacy-profile:weight:'+row.date;
        events.push({id,at:request.at,type:'weigh_in',previousEventId:null,
            value:{measurementId:id,observedAt:row.date,mass:{value,unit:recorded}}});
    }
    if(used.size!==request.missingWeightUnits.length)return fail('UNMATCHED_LEGACY_WEIGH_IN_UNIT_REVIEW');
    if(reference!==null||birthDate!==null||bodyWeightOverride!==null)
        events.push({id:'legacy-profile:settings',at:request.at,type:'profile',previousEventId:null,
            value:{reference,birthDate,birthEstimated,bodyWeightOverride}});
    if(!events.length)return fail('NO_LEGACY_PROFILE_DATA');
    const index=trainingProfileIndex(events);
    if(index.status!=='training_profile_index_ready')return fail('LEGACY_PROFILE_CONVERSION_REFUSED',index.reason);
    return {status:'legacy_profile_compiled',events,weights:index.weights.length};
}
async function sourceReview(storage,ownership,capture){
    if(!owns(ownership))return fail('LEGACY_SOURCE_OWNERSHIP_REQUIRED');
    ownership.require();
    const verified=await verifyLegacySettings(storage,capture);
    if(verified.status!=='legacy_settings_verified')return verified;
    const raw={store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')};
    if(await fingerprint(raw)!==verified.packet.sourceFingerprint)return fail('LEGACY_PROFILE_SOURCE_CHANGED');
    return {status:'legacy_profile_source_ready',sourceFingerprint:verified.packet.sourceFingerprint,source:sourceOf(JSON.parse(raw.store))};
}
export async function verifyLegacyProfileArchive(workspace){
    try{
        const a=workspace?.legacyProfileImport,events=workspace?.profileEvents??[],index=trainingProfileIndex(events);
        if(index.status!=='training_profile_index_ready')return false;
        const reserved=events.filter(e=>e.id.startsWith('legacy-profile:'));
        if(!a)return !reserved.length;
        const {archiveFingerprint,...rest}=a;
        if(a.schemaVersion!==1||await fingerprint(rest)!==archiveFingerprint||!key(a.operationId)||
            a.operationId!==a.request?.operationId||!Array.isArray(a.eventIds))return false;
        const compiled=compile(a.source,a.request);
        return compiled.status==='legacy_profile_compiled'&&
            await fingerprint(reserved)===await fingerprint(compiled.events)&&
            await fingerprint(a.eventIds)===await fingerprint(compiled.events.map(e=>e.id));
    }catch{return false;}
}
export async function reviewLegacyProfileImport(workspace,storage,ownership,capture,request){
    try{
        if(workspace?.activeWorkout)return fail('ACTIVE_WORKOUT_IMPORT_LOCK');
        if(!Number.isSafeInteger(workspace?.revision)||workspace.revision<0||request?.expectedWorkspaceRevision!==workspace.revision||
            workspace.legacyProfileImport||(workspace.profileEvents??[]).length)
            return fail('INITIAL_PROFILE_IMPORT_REQUIRED');
        const source=await sourceReview(storage,ownership,capture);
        if(source.status!=='legacy_profile_source_ready')return source;
        const compiled=compile(source.source,request);
        if(compiled.status!=='legacy_profile_compiled')return compiled;
        const proposal={policyVersion:'legacy-profile-import-v1',workspaceRevision:workspace.revision,
            workspaceFingerprint:await fingerprint(workspace),sourceFingerprint:source.sourceFingerprint,
            captureFingerprint:capture.approvalFingerprint,source:source.source,request:clone(request),events:compiled.events,
            weights:compiled.weights,mayAutoApply:false};
        return {status:'legacy_profile_import_review',proposal,approvalFingerprint:await fingerprint(proposal)};
    }catch{return fail('LEGACY_PROFILE_IMPORT_REVIEW_FAILED');}
}
export async function commitLegacyProfileImport(store,storage,ownership,{capture,request,review,approval}={}){
    try{
        if(!owns(ownership)||typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')return fail('LEGACY_PROFILE_STORE_REQUIRED');
        ownership.require();
        const w=await store.read();
        if(review?.status!=='legacy_profile_import_review'||review.proposal.captureFingerprint!==capture?.approvalFingerprint||
            await fingerprint(review.proposal.request)!==await fingerprint(request)||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_LEGACY_PROFILE_APPROVAL_REQUIRED');
        if(!await verifyLegacyProfileArchive(w))return fail('INVALID_LEGACY_PROFILE_ARCHIVE');
        const source=await sourceReview(storage,ownership,capture);
        if(source.status!=='legacy_profile_source_ready')return source;
        if(w.legacyProfileImport)return w.legacyProfileImport.approvalFingerprint===review.approvalFingerprint?
            {status:'legacy_profile_already_imported',workspace:w}:fail('LEGACY_PROFILE_ALREADY_IMPORTED');
        const fresh=await reviewLegacyProfileImport(w,storage,ownership,capture,request);
        if(fresh.status!=='legacy_profile_import_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
            return fail('LEGACY_PROFILE_REVIEW_CHANGED',fresh.reason);
        const p=fresh.proposal,archive={schemaVersion:1,operationId:request.operationId,approvalFingerprint:fresh.approvalFingerprint,
            sourceFingerprint:p.sourceFingerprint,source:clone(p.source),request:clone(request),eventIds:p.events.map(e=>e.id)};
        const next={...clone(w),revision:w.revision+1,profileEvents:clone(p.events),
            legacyProfileImport:{...archive,archiveFingerprint:await fingerprint(archive)}};
        if(!await verifyLegacyProfileArchive(next))return fail('INVALID_LEGACY_PROFILE_IMPORT_RESULT');
        const verified=await verifyLegacySettings(storage,capture);
        if(verified.status!=='legacy_settings_verified')return verified;
        ownership.require();if(!owns(ownership))return fail('LEGACY_SOURCE_OWNERSHIP_REQUIRED');
        if(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},next))
            return {status:'legacy_profile_imported',workspace:next};
        return fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch{return fail('LEGACY_PROFILE_PERSISTENCE_RESULT_UNKNOWN');}
}
