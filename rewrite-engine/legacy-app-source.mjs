import {parseStoredData,nextSessionCursor} from '../modules/engine-api.js';
import {captureLegacyProgram,captureLegacyCycle} from './legacy-capture.mjs';
import {fingerprint} from './plan-operations.mjs';
import {deriveLegacyMigrationContract,savedBlockSupersets} from './legacy-migration-contract.mjs';
import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const fail=(reason,detail=null)=>({status:'legacy_app_source_unresolved',reason,detail,packet:null});
const STORE_KEY='wpb:v1',LIVE_KEY='wpb:live';
const readRaw=storage=>({store:storage.getItem(STORE_KEY),live:storage.getItem(LIVE_KEY)});
// A loop is not a fixed cycle. Even a completed round can have queued
// settings and continuation obligations. Never reinterpret a coach as
// fixed training merely because all current blocks can be captured.
function continuousCycleIssue(cycle){
    const snap=cycle?.nextEngineCycle;
    if(snap?.autoCoach!==undefined||snap?.pendingPreferences!==undefined||
        cycle?.templateId==='auto_coach'||snap?.templateId==='auto_coach')
        return 'AUTO_COACH_CONTINUATION_REQUIRES_REVIEW';
    if(cycle?.onComplete==='loop')return 'LOOP_CYCLE_CONTINUATION_REQUIRES_REVIEW';
    return null;
}

// Compatibility with the ACTUAL saved-app container. Read only; no
// mutation, fallback backend, active program switch, or React hydration.
// Preserve exact raw store bytes for rollback and stale detection.
// The caller must run under the app's exclusive storage ownership and
// flush queued saves before this read can become a production boundary.
export async function captureLegacyAppSource(storage,{sourceId,kind,baseCatalog,archiveDraftIds}={}){
    try{
        if(!storage||typeof storage.getItem!=='function'||!key(sourceId)||
            !['program','cycle'].includes(kind)||!Array.isArray(baseCatalog))
            return fail('LEGACY_APP_SOURCE_REQUEST_REQUIRED');
        const raw=readRaw(storage);
        if(typeof raw.store!=='string')return fail('LEGACY_APP_STORE_REQUIRED');
        if(raw.live!==null){
            if(typeof raw.live!=='string')return fail('LEGACY_LIVE_STATE_UNREADABLE');
            let live;
            try{live=JSON.parse(raw.live);}catch{return fail('LEGACY_LIVE_STATE_UNREADABLE');}
            if(live!==null)return fail('LEGACY_ACTIVE_WORKOUT_REQUIRES_RESOLUTION');
        }
        const parsed=parseStoredData(raw.store),saved=parsed.saved??[],cycles=parsed.cycles??[];
        if(saved.some(p=>!key(p?.id))||new Set(saved.map(p=>p.id)).size!==saved.length||
            cycles.some(c=>!key(c?.id))||new Set(cycles.map(c=>c.id)).size!==cycles.length)
            return fail('AMBIGUOUS_LEGACY_APP_IDENTITIES');
        const defs=new Map();
        for(const e of baseCatalog){
            if(!key(e?.id)||defs.has(e.id))return fail('AMBIGUOUS_LEGACY_CATALOG');
            defs.set(e.id,structuredClone(e));
        }
        const customIds=new Set();
        for(const e of parsed.custom??[]){
            if(!key(e?.id)||customIds.has(e.id)||(defs.has(e.id)&&!defs.get(e.id).custom&&!e.id.startsWith('custom-')))
                return fail('AMBIGUOUS_LEGACY_CUSTOM_EXERCISE');
            customIds.add(e.id);
            defs.set(e.id,{...structuredClone(e),equip:Array.isArray(e.equip)?structuredClone(e.equip):[]});
        }
        const legacyExercises=[...defs.values()],history=structuredClone(parsed.history??[]);
        let input,active,ids;
        if(kind==='program'){
            const program=saved.find(p=>p.id===sourceId);
            if(!program)return fail('LEGACY_APP_PROGRAM_MISSING');
            if(program.cycleId)return fail('LEGACY_LINKED_CYCLE_REQUIRED');
            input={program,legacyExercises,history,issuedSessions:[]};active=program;ids=[program.id];
        }else{
            const cycle=cycles.find(c=>c.id===sourceId);
            if(!cycle)return fail('LEGACY_APP_CYCLE_MISSING');
            const continuationIssue=continuousCycleIssue(cycle);
            if(continuationIssue)return fail(continuationIssue);
            ids=cycle.blockIds;active=saved.find(p=>p.id===ids[cycle.activeBlock]);
            input={cycle,programs:saved.filter(p=>ids.includes(p.id)||p.cycleId===cycle.id),
                legacyExercises,history,issuedSessions:[]};
        }
        const draftIds=Object.keys(parsed.drafts??{}).sort();
        if(archiveDraftIds!==undefined&&(!Array.isArray(archiveDraftIds)||JSON.stringify(archiveDraftIds)!==JSON.stringify(draftIds)))
            return fail('EXACT_DRAFT_ARCHIVE_CONSENT_REQUIRED');
        if(ids.some(id=>Object.hasOwn(parsed.drafts??{},id))&&archiveDraftIds===undefined)return fail('LEGACY_UNSAVED_PROGRAM_DRAFT');
        if(!active)return fail('LEGACY_ACTIVE_BLOCK_MISSING');
        const capture=await (kind==='cycle'?captureLegacyCycle:captureLegacyProgram)(input);
        if(!['legacy_capture_ready','legacy_cycle_capture_ready'].includes(capture.status))
            return fail('LEGACY_APP_CAPTURE_UNRESOLVED',capture);
        // Use the incumbent's exact cursor rather than a date-derived week.
        // It includes the app's persisted skips and distinct-day completion.
        const cursor=nextSessionCursor(active,history);
        if(!Number.isSafeInteger(cursor.weekIndex)||cursor.weekIndex<1||
            !Number.isSafeInteger(cursor.dayIndex)||!active.days[cursor.dayIndex])
            return fail('LEGACY_APP_CURSOR_UNRESOLVED');
        const rawFingerprint=await fingerprint(raw);
        const after=readRaw(storage);
        if(raw.store!==after.store||raw.live!==after.live)return fail('LEGACY_APP_SOURCE_CHANGED_DURING_CAPTURE');
        const packet={schemaVersion:1,raw,rawFingerprint,sourceId,kind,
            source:{id:sourceId,kind,input:structuredClone(input)},capture,
            cursor:{programId:active.id,weekIndex:cursor.weekIndex,dayId:active.days[cursor.dayIndex].id},
            settings:{pinnedId:parsed.pinnedId??null,activeGymId:parsed.activeGymId??null,
                unit:parsed.unit??null,warmupCard:parsed.warmupCard??null,restScale:parsed.restScale??null},
            mayWrite:false};
        return {status:'legacy_app_source_ready',packet,sourceFingerprint:await fingerprint(packet)};
    }catch(error){return fail('LEGACY_APP_SOURCE_FAILED',String(error?.message??error));}
}
export async function verifyLegacyAppSource(storage,review){
    try{
        if(review?.status!=='legacy_app_source_ready'||await fingerprint(review.packet)!==review.sourceFingerprint)
            return fail('LEGACY_APP_SOURCE_TAMPERED');
        const current=readRaw(storage);
        if(current.store!==review.packet.raw.store||current.live!==review.packet.raw.live)
            return fail('LEGACY_APP_SOURCE_STALE');
        return {status:'legacy_app_source_verified',mayWrite:false};
    }catch(error){return fail('LEGACY_APP_SOURCE_FAILED',String(error?.message??error));}
}

// A selected-source migration is not a library cutover. Inventory every
// program and cycle, history (including deleted-program history), drafts,
// custom definitions and settings in the exact source before claiming
// complete coverage. This is read-only evidence, not activation or load
// authorization. Unknown/unsupported sources are visible, never dropped.
export async function reviewLegacyLibraryInventory(storage,{ownership}={}){
    try{
        if(typeof storage?.getItem!=='function'||typeof ownership?.require!=='function'||
            typeof ownership?.writable!=='function')return fail('LEGACY_LIBRARY_OWNERSHIP_REQUIRED');
        ownership.require();
        if(!ownership.writable())return fail('LEGACY_LIBRARY_OWNERSHIP_REQUIRED');
        const raw=readRaw(storage);
        if(typeof raw.store!=='string')return fail('LEGACY_APP_STORE_REQUIRED');
        let live=null;
        if(raw.live!==null){try{live=JSON.parse(raw.live);}catch{return fail('LEGACY_LIVE_STATE_UNREADABLE');}}
        const parsed=parseStoredData(raw.store),saved=parsed.saved??[],cycles=parsed.cycles??[],history=parsed.history??[];
        if(saved.some(p=>!key(p?.id))||cycles.some(c=>!key(c?.id))||
            new Set(saved.map(p=>p.id)).size!==saved.length||
            new Set(cycles.map(c=>c.id)).size!==cycles.length)
            return fail('AMBIGUOUS_LEGACY_APP_IDENTITIES');
        const byId=new Map(saved.map(p=>[p.id,p])),claimed=new Set(),sources=[],blockers=[];
        if(live!==null)blockers.push({reason:'ACTIVE_LEGACY_WORKOUT_REQUIRES_RESOLUTION'});
        const drafts=Object.keys(parsed.drafts??{}).sort();
        if(drafts.length)blockers.push({reason:'LEGACY_UNSAVED_PROGRAM_DRAFTS',ids:drafts});
        const unsupported=p=>p.engineSource!=='pursuit-next'||!p.nextEngine?.request||p.config?.endless===true;
        for(const cycle of cycles){
            const ids=cycle.blockIds,missing=ids.filter(id=>!byId.has(id)),
                conflicting=ids.filter(id=>claimed.has(id)||byId.get(id)?.cycleId!==cycle.id),
                unlisted=saved.filter(p=>p.cycleId===cycle.id&&!ids.includes(p.id)).map(p=>p.id);
            const issues=[];
            if(!ids.length||new Set(ids).size!==ids.length||missing.length||conflicting.length||unlisted.length)
                issues.push('CYCLE_TOPOLOGY_REQUIRES_REVIEW');
            if(cycle.engineSource!=='pursuit-next'||ids.some(id=>byId.has(id)&&unsupported(byId.get(id))))
                issues.push('CYCLE_ENGINE_OR_CONTINUOUS_MODE_REQUIRES_REVIEW');
            const continuationIssue=continuousCycleIssue(cycle);
            if(continuationIssue)issues.push(continuationIssue);
            for(const id of ids)if(byId.has(id))claimed.add(id);
            sources.push({kind:'cycle',id:cycle.id,programIds:[...ids],issues,missing,conflicting,unlisted});
        }
        for(const p of saved.filter(p=>!claimed.has(p.id))){
            const issues=[];
            if(p.cycleId)issues.push('UNMAPPED_LINKED_PROGRAM');
            if(unsupported(p))issues.push('PROGRAM_ENGINE_OR_CONTINUOUS_MODE_REQUIRES_REVIEW');
            if(p.config?.endless===true)issues.push('ENDLESS_WAVE_CONTINUATION_REQUIRES_REVIEW');
            sources.push({kind:'program',id:p.id,programIds:[p.id],issues});
        }
        const sourceByProgram=new Map();
        for(const s of sources)for(const id of s.programIds){
            if(!sourceByProgram.has(id))sourceByProgram.set(id,[]);
            sourceByProgram.get(id).push({kind:s.kind,id:s.id});
        }
        const historyCoverage={savedSource:0,deletedOrUnknownSource:0,ambiguousSource:0};
        for(const entry of history){
            const mapped=byId.has(entry.programId)?sourceByProgram.get(entry.programId)??[]:[];
            if(mapped.length===1)historyCoverage.savedSource++;
            else if(mapped.length>1)historyCoverage.ambiguousSource++;
            else historyCoverage.deletedOrUnknownSource++;
        }
        for(const s of sources){
            if(s.issues.length)blockers.push({kind:s.kind,id:s.id,reason:'LEGACY_SOURCE_REQUIRES_REVIEW',issues:s.issues});
            s.historyRows=history.filter(h=>s.programIds.includes(h.programId)).length;
        }
        const pinnedId=parsed.pinnedId??null;
        // A pin to a program that is no longer saved (a restored backup, an
        // older delete path) is ignored by the original app: pickActiveProgram
        // (modules/training-domain/analytics.js) falls back to the most recently
        // trained saved program, then the active block of an unfinished cycle,
        // then the newest program. Resolve the current source the same way, so
        // the plan that carries over as current is the one the lifter sees.
        const danglingPin=pinnedId!==null&&!byId.has(pinnedId);
        const shownProgramId=!danglingPin?pinnedId:
            (history.map(h=>h?.programId).find(id=>byId.has(id))??
            (()=>{const c=cycles.find(c=>!c.done&&Array.isArray(c.blockIds)&&c.blockIds.length);
                const id=c?.blockIds[c.activeBlock||0];return byId.has(id)?id:null;})()??
            saved.slice().sort((a,b)=>b.createdAt-a.createdAt)[0]?.id??null);
        const activeSource=shownProgramId===null?null:(sourceByProgram.get(shownProgramId)??[]);
        if(shownProgramId!==null&&activeSource.length!==1)
            blockers.push({reason:'PINNED_PROGRAM_IDENTITY_UNRESOLVED',id:shownProgramId});
        if(historyCoverage.ambiguousSource)
            blockers.push({reason:'LEGACY_HISTORY_SOURCE_AMBIGUOUS',count:historyCoverage.ambiguousSource});
        // The raw store is the rollback/archive authority. No legacy
        // summary is converted into a replay-verified training receipt.
        const rawFingerprint=await fingerprint(raw);
        const after=readRaw(storage);
        if(!ownership.writable()||after.store!==raw.store||after.live!==raw.live)
            return fail('LEGACY_LIBRARY_SOURCE_CHANGED_DURING_CAPTURE');
        const packet={schemaVersion:1,rawFingerprint,pinnedId,...(danglingPin?{danglingPinnedId:true,shownProgramId}:{}),activeSource:activeSource?.length===1?activeSource[0]:null,
            sources,history:{total:history.length,...historyCoverage,requiresArchive:history.length>0},
            drafts,customExerciseCount:(parsed.custom??[]).length,gymCount:(parsed.gyms??[]).length,
            sourceFields:Object.keys(JSON.parse(raw.store)).sort(),blockers,
            activationBlocked:true,mayWrite:false};
        return {status:'legacy_library_inventory_ready',packet,inventoryFingerprint:await fingerprint(packet)};
    }catch(error){return fail('LEGACY_LIBRARY_INVENTORY_FAILED',String(error?.message??error));}
}

export async function verifyLegacyLibraryInventory(storage,review,options){
    try{
        if(review?.status!=='legacy_library_inventory_ready'||await fingerprint(review.packet)!==review.inventoryFingerprint)
            return fail('LEGACY_LIBRARY_INVENTORY_TAMPERED');
        const fresh=await reviewLegacyLibraryInventory(storage,options);
        if(fresh.status!=='legacy_library_inventory_ready')return fresh;
        if(fresh.inventoryFingerprint!==review.inventoryFingerprint)return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        return {status:'legacy_library_inventory_verified',activationBlocked:true,mayWrite:false};
    }catch(error){return fail('LEGACY_LIBRARY_INVENTORY_FAILED',String(error?.message??error));}
}


// Review the complete inventory in one immutable source epoch. A successful
// per-program candidate cannot be mistaken for complete library coverage.
// Every source has an explicit disposition; unsupported sources, active
// workouts, drafts and the protected current-week prefix remain blockers.
// This is a read-only batch review, not a storage or activation transaction.
// Completed fixed cycles are archive-only by explicit choice, never by
// inferred history counts. The original records remain in the raw archive.
// Do not let a currently pinned source silently disappear from selection.
export async function reviewCompletedLegacyCycleArchive(storage,inventory,sourceId){
    try{
        const s=inventory?.sources?.find(x=>x.kind==='cycle'&&x.id===sourceId);
        if(!s||s.issues.length||inventory.activeSource?.id===sourceId&&inventory.activeSource?.kind==='cycle')
            return fail('COMPLETED_CYCLE_ARCHIVE_REQUIRES_INACTIVE_SOURCE');
        const raw=readRaw(storage);
        if(await fingerprint(raw)!==inventory.rawFingerprint)return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        const parsed=parseStoredData(raw.store);
        const cycle=parsed.cycles?.find(c=>c.id===sourceId);
        if(cycle?.done!==true)return fail('COMPLETED_CYCLE_ARCHIVE_REQUIRES_EXPLICIT_COMPLETION');
        if(raw.live!==null&&JSON.parse(raw.live)!==null||
            s.programIds.some(id=>Object.hasOwn(parsed.drafts??{},id)))
            return fail('COMPLETED_CYCLE_ARCHIVE_HAS_UNRESOLVED_ACTIVITY');
        const evidence={schemaVersion:1,sourceId,programIds:[...s.programIds],
            rawFingerprint:inventory.rawFingerprint,completion:'saved_cycle_done',historyRows:s.historyRows};
        return {status:'completed_cycle_archive_review',evidence,evidenceFingerprint:await fingerprint(evidence)};
    }catch(error){return fail('COMPLETED_CYCLE_ARCHIVE_REVIEW_FAILED',String(error?.message??error));}
}

// Archive an unsupported inactive cycle without interpreting its topology.
// Refuse any overlap with another source, especially the pinned active block.
// Exact original bytes (including missing-link evidence) are the archive.
export async function reviewInactiveLegacyCycleArchive(storage,inventory,sourceId){
    try{
        const s=inventory?.sources?.find(x=>x.kind==='cycle'&&x.id===sourceId);
        if(!s||!s.issues.length||!inventory.activeSource||inventory.activeSource.kind==='cycle'&&inventory.activeSource.id===sourceId)
            return fail('INACTIVE_INCOMPATIBLE_CYCLE_REQUIRED');
        const raw=readRaw(storage);
        if(await fingerprint(raw)!==inventory.rawFingerprint)return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        if(raw.live!==null&&JSON.parse(raw.live)!==null)return fail('LEGACY_ACTIVE_WORKOUT_REQUIRES_RESOLUTION');
        const parsed=parseStoredData(raw.store),cycle=parsed.cycles.find(c=>c.id===sourceId);
        if(!cycle)return fail('LEGACY_APP_CYCLE_MISSING');
        const programIds=[...new Set([...s.programIds,...(s.unlisted??[])])];
        if(programIds.includes(inventory.pinnedId)||inventory.sources.some(x=>x!==s&&x.programIds.some(id=>programIds.includes(id))))
            return fail('INACTIVE_ARCHIVE_OVERLAPS_ANOTHER_SOURCE');
        const evidence={schemaVersion:1,sourceId,programIds,rawFingerprint:inventory.rawFingerprint,
            issues:[...s.issues],historyRows:(parsed.history??[]).filter(h=>programIds.includes(h.programId)).length,referenceOnly:true};
        return {status:'inactive_cycle_archive_review',evidence,evidenceFingerprint:await fingerprint(evidence)};
    }catch(error){return fail('INACTIVE_CYCLE_ARCHIVE_REVIEW_FAILED',String(error?.message??error));}
}
// Archive an inactive saved program instead of carrying it over: a saved
// quick workout the library no longer shows, or an inactive program the
// new engine cannot replay. Its exact original bytes and history rows stay
// in the raw archive; nothing is interpreted, dropped or rewritten. The
// pinned program, a program inside another source and one with an unsaved
// draft are refused.
export async function reviewInactiveLegacyProgramArchive(storage,inventory,sourceId){
    try{
        const s=inventory?.sources?.find(x=>x.kind==='program'&&x.id===sourceId);
        if(!s||inventory.pinnedId===sourceId||inventory.activeSource?.kind==='program'&&inventory.activeSource?.id===sourceId)
            return fail('INACTIVE_PROGRAM_ARCHIVE_REQUIRES_INACTIVE_SOURCE');
        const raw=readRaw(storage);
        if(await fingerprint(raw)!==inventory.rawFingerprint)return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        if(raw.live!==null&&JSON.parse(raw.live)!==null)return fail('LEGACY_ACTIVE_WORKOUT_REQUIRES_RESOLUTION');
        const parsed=parseStoredData(raw.store),program=parsed.saved.find(p=>p.id===sourceId);
        if(!program)return fail('LEGACY_APP_PROGRAM_MISSING');
        if(Object.hasOwn(parsed.drafts??{},sourceId))return fail('INACTIVE_PROGRAM_ARCHIVE_HAS_UNRESOLVED_ACTIVITY');
        if(inventory.sources.some(x=>x!==s&&x.programIds.includes(sourceId)))return fail('INACTIVE_ARCHIVE_OVERLAPS_ANOTHER_SOURCE');
        const evidence={schemaVersion:1,sourceId,programIds:[sourceId],rawFingerprint:inventory.rawFingerprint,
            issues:[...s.issues],hiddenQuickWorkout:program.quick===true,
            historyRows:(parsed.history??[]).filter(h=>h.programId===sourceId).length,referenceOnly:true};
        return {status:'inactive_program_archive_review',evidence,evidenceFingerprint:await fingerprint(evidence)};
    }catch(error){return fail('INACTIVE_PROGRAM_ARCHIVE_REVIEW_FAILED',String(error?.message??error));}
}
export const archiveOnlyDisposition=q=>['archive_completed_cycle','archive_incompatible_inactive_cycle','archive_inactive_program'].includes(q.disposition);
export const archiveOnlyResult=r=>['completed_cycle_archived','inactive_cycle_archived','inactive_program_archived'].includes(r.status);
// The source kind each archive-only disposition applies to.
export const archiveOnlyKind=q=>q.disposition==='archive_inactive_program'?'program':'cycle';
// Re-run the exact archive review that produced an archive-only result.
export function archiveOnlyReview(status){
    return status==='inactive_program_archived'?[reviewInactiveLegacyProgramArchive,'inactive_program_archive_review']:
        status==='inactive_cycle_archived'?[reviewInactiveLegacyCycleArchive,'inactive_cycle_archive_review']:
        [reviewCompletedLegacyCycleArchive,'completed_cycle_archive_review'];
}
export async function reviewLegacyLibraryCandidates(storage,{ownership,inventory,baseCatalog,requests}={}){
    try{
        const verified=await verifyLegacyLibraryInventory(storage,inventory,{ownership});
        if(verified.status!=='legacy_library_inventory_verified')return verified;
        if(!Array.isArray(baseCatalog)||!Array.isArray(requests)||requests.length!==inventory.packet.sources.length)
            return fail('COMPLETE_LIBRARY_REQUEST_REQUIRED');
        const identity=x=>JSON.stringify([x.kind,x.sourceId??x.id]);
        const bySource=new Map(requests.map(q=>[identity(q),q]));
        if(bySource.size!==requests.length||inventory.packet.sources.some(s=>!bySource.has(identity(s)))||
            requests.some(q=>archiveOnlyDisposition(q)?
                q.kind!==archiveOnlyKind(q)||q.newPlanId!==undefined:
                (q.disposition!==undefined&&!['migrate_suffix','migrate_continuous_rehearsal'].includes(q.disposition))||!key(q.newPlanId)||!key(q.targetPolicyVersion))||
            new Set(requests.filter(q=>!archiveOnlyDisposition(q)).map(q=>q.newPlanId)).size!==
                requests.filter(q=>!archiveOnlyDisposition(q)).length)
            return fail('EXACT_LIBRARY_SOURCE_MAPPING_REQUIRED');
        const drafts=inventory.packet.drafts;
        const archiveDraftIds=requests.every(q=>Array.isArray(q.archiveDraftIds)&&JSON.stringify(q.archiveDraftIds)===JSON.stringify(drafts))&&drafts.length?drafts:undefined;
        if(requests.some(q=>q.archiveDraftIds!==undefined)&&!archiveDraftIds)return fail('EXACT_DRAFT_ARCHIVE_CONSENT_REQUIRED');
        const results=[];
        for(const s of inventory.packet.sources){
            const q=bySource.get(identity(s));
            const result={kind:s.kind,sourceId:s.id,...(q.newPlanId!==undefined?{newPlanId:q.newPlanId}:{})};
            if(archiveOnlyDisposition(q)){
                const archived={archive_completed_cycle:'completed_cycle_archived',archive_incompatible_inactive_cycle:'inactive_cycle_archived',
                    archive_inactive_program:'inactive_program_archived'}[q.disposition];
                const [review,reviewed]=archiveOnlyReview(archived);
                const archive=await review(storage,inventory.packet,s.id);
                if(archive.status!==reviewed){
                    results.push({...result,status:'source_unresolved',reason:archive.reason});continue;
                }
                results.push({...result,status:archived,evidence:archive.evidence,
                    evidenceFingerprint:archive.evidenceFingerprint});continue;
            }
            if(q.disposition==='migrate_continuous_rehearsal'){
                // Only the dedicated reviewed continuous adapter may
                // resolve these inventory issues. Do not pass the source
                // through fixed-cycle capture or discard queued settings.
                const {reviewLegacyContinuousTransfer}=await import('./legacy-continuous-transfer.mjs');
                const continuous=await reviewLegacyContinuousTransfer(storage,{...structuredClone(q),ownership,baseCatalog,inventoryFingerprint:inventory.inventoryFingerprint});
                if(continuous.status!=='legacy_continuous_transfer_review'||continuous.proposal.renewalConstraintReview.status!=='renewal_baseline_review'){
                    results.push({...result,status:'source_unresolved',reason:continuous.reason??'CONTINUOUS_RENEWAL_BASELINE_REQUIRED',detail:continuous.detail??null});continue;
                }
                if(continuous.proposal.mode==='auto_coach'&&continuous.proposal.queuedRenewalReview?.status!=='queued_renewal_review'){
                    results.push({...result,status:'source_unresolved',reason:'CONTINUOUS_QUEUED_TRANSLATION_REQUIRED',detail:continuous.proposal.queuedRenewalReview??null});continue;
                }
                results.push({...result,status:'suffix_reviewed',continuousRehearsal:true,continuousRequest:structuredClone(q),
                    sourceFingerprint:continuous.proposal.sourceFingerprint,candidateFingerprint:continuous.reviewFingerprint,
                    candidate:structuredClone(continuous.proposal)});continue;
            }
            if(s.issues.length){
                results.push({...result,status:'source_unresolved',reason:'INVENTORY_SOURCE_REQUIRES_REVIEW',detail:s.issues});continue;
            }
            const captured=await captureLegacyAppSource(storage,{sourceId:s.id,kind:s.kind,baseCatalog,archiveDraftIds});
            if(captured.status!=='legacy_app_source_ready'){
                results.push({...result,status:'source_unresolved',reason:captured.reason});continue;
            }
            const {capture,source,cursor,rawFingerprint}=captured.packet;
            if(rawFingerprint!==inventory.packet.rawFingerprint)return fail('LEGACY_LIBRARY_INVENTORY_STALE');
            // The incumbent cursor, not a caller-selected earlier week,
            // determines the protected prefix. Other numeric construction
            // constraints are rebuilt by the same saved-source authority.
            if(q.currentWeekMode==='include_unstarted'){
                const active=s.kind==='cycle'?source.input.programs.find(p=>p.id===cursor.programId):source.input.program;
                if(active?.days[0]?.id!==cursor.dayId){results.push({...result,status:'source_unresolved',reason:'CURRENT_WEEK_CURSOR_NOT_AT_FIRST_DAY'});continue;}
            }
            const derived=await deriveLegacyMigrationContract(capture,source.input,{
                ...structuredClone(q),currentWeekIndex:cursor.weekIndex});
            if(derived.status!=='legacy_contract_ready'){
                results.push({...result,status:'source_unresolved',reason:derived.reason,detail:derived.detail??null});continue;
            }
            const candidate=await reviewLegacyMigrationCandidate(capture,source.input,derived.contract);
            if(candidate.status!=='legacy_candidate_review'){
                results.push({...result,status:'source_unresolved',reason:candidate.reason,detail:candidate.detail??null});continue;
            }
            results.push({...result,status:'suffix_reviewed',sourceFingerprint:captured.sourceFingerprint,
                contractFingerprint:derived.contractFingerprint,candidateFingerprint:candidate.approvalFingerprint,
                protectedThrough:candidate.proposal.protectedThrough,candidate:structuredClone(candidate.proposal)});
        }
        const fresh=await verifyLegacyLibraryInventory(storage,inventory,{ownership});
        if(fresh.status!=='legacy_library_inventory_verified')return fresh;
        const packet={schemaVersion:1,inventoryFingerprint:inventory.inventoryFingerprint,
            rawFingerprint:inventory.packet.rawFingerprint,results,
            ...(archiveDraftIds?{archivedDraftIds:[...archiveDraftIds]}:{}),
            reviewedSources:results.filter(r=>r.status==='suffix_reviewed'||archiveOnlyResult(r)).length,
            unresolvedSources:results.filter(r=>r.status==='source_unresolved').length,
            inventoryBlockers:structuredClone(inventory.packet.blockers),
            // A suffix does not migrate the current week, legacy history,
            // load evidence or settings. Even a complete batch is not
            // consent to activate or permission to discard any raw data.
            activationBlocked:true,mayWrite:false};
        return {status:'legacy_library_candidates_reviewed',packet,reviewFingerprint:await fingerprint(packet)};
    }catch(error){return fail('LEGACY_LIBRARY_CANDIDATE_REVIEW_FAILED',String(error?.message??error));}
}

// Presentation-only preflight for the incumbent data/backup screen.
// Do not expose the raw archive or confuse inventory coverage with an
// approved migration candidate. Labels are read from the same raw epoch.
export async function reviewInitialLegacyTransfer(storage,{ownership}={}){
    try{
        const original=readRaw(storage);
        const inventory=await reviewLegacyLibraryInventory(storage,{ownership});
        if(inventory.status!=='legacy_library_inventory_ready')return inventory;
        if(await fingerprint(original)!==inventory.packet.rawFingerprint||
            !ownership.writable()||!sameRaw(original,readRaw(storage)))
            return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        const parsed=JSON.parse(original.store),normalized=parseStoredData(original.store),p=inventory.packet;
        const sources=await Promise.all(p.sources.map(async s=>{
            const saved=(s.kind==='cycle'?parsed.cycles:parsed.saved)?.find(x=>x?.id===s.id);
            const name=typeof saved?.name==='string'&&saved.name.trim()?saved.name.trim():
                typeof saved?.config?.name==='string'&&saved.config.name.trim()?saved.config.name.trim():s.id;
            // Presentation hints only. Never change the fingerprinted inventory or
            // authorize a write based on these hints. The candidate review still
            // independently re-reads and verifies the exact saved cursor.
            let nextWorkout=null;
            try{
                const cycle=s.kind==='cycle'?normalized.cycles.find(c=>c.id===s.id):null;
                const activeId=cycle?cycle.blockIds[cycle.activeBlock??0]:s.id;
                const active=normalized.saved.find(x=>x.id===activeId);
                if(active?.days?.length&&!cycle?.done){
                    const cursor=nextSessionCursor(active,normalized.history);
                    if(Number.isSafeInteger(cursor.weekIndex)&&cursor.weekIndex>0&&Number.isSafeInteger(cursor.dayIndex)&&active.days[cursor.dayIndex])
                        nextWorkout={week:cursor.weekIndex,day:active.days[cursor.dayIndex].label??active.days[cursor.dayIndex].id,
                            currentWeekMode:cursor.dayIndex===0?'include_unstarted':'include_remaining'};
                }
            }catch{/* unresolved cursor remains a manual review, never a guessed week */}
            const autoCoach=s.kind==='cycle'&&s.issues.includes('AUTO_COACH_CONTINUATION_REQUIRES_REVIEW');
            const unchangedAutoCoach=autoCoach&&saved?.nextEngineCycle?.autoCoach?.version===1&&
                saved.nextEngineCycle.pendingPreferences===undefined;
            // Only the existing exact archive review can certify a completed
            // inactive source. A hint never resolves blockers by itself.
            const completedArchive=s.kind==='cycle'&&saved?.done===true?
                await reviewCompletedLegacyCycleArchive(storage,p,s.id):null;
            const inactiveArchive=s.kind==='cycle'&&s.issues.length?await reviewInactiveLegacyCycleArchive(storage,p,s.id):null;
            const programArchive=s.kind==='program'?await reviewInactiveLegacyProgramArchive(storage,p,s.id):null;
            return {kind:s.kind,id:s.id,name,programCount:s.programIds.length,historyRows:s.historyRows,
                ...(inactiveArchive?.status==='inactive_cycle_archive_review'?{inactiveArchiveReady:true}:{}),
                ...(programArchive?.status==='inactive_program_archive_review'?{programArchiveReady:true}:{}),
                ...(s.kind==='program'&&saved?.quick===true?{hiddenQuickWorkout:true}:{}),
                ...(completedArchive?.status==='completed_cycle_archive_review'?{completedArchiveReady:true}:{}),
                current:p.activeSource?.kind===s.kind&&p.activeSource?.id===s.id,issues:[...s.issues],nextWorkout,
                ...(typeof parsed.warmupCard==='boolean'?{savedWarmupChecklist:parsed.warmupCard?'yes':'no'}:{}),
                ...(unchangedAutoCoach?{renewalKind:'unchanged_auto_coach'}:{})};
        }));
        if(!ownership.writable()||!sameRaw(original,readRaw(storage)))return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        return {status:'initial_transfer_inventory_ready',sources,history:structuredClone(p.history),
            draftCount:p.drafts.length,...(p.drafts.length?{draftIds:[...p.drafts]}:{}),customExerciseCount:p.customExerciseCount,gymCount:p.gymCount,
            blockers:structuredClone(p.blockers),inventoryFingerprint:inventory.inventoryFingerprint,
            activationBlocked:true,mayWrite:false};
    }catch(error){return fail('LEGACY_LIBRARY_INVENTORY_FAILED',String(error?.message??error));}
}
function sameRaw(a,b){return a.store===b.store&&a.live===b.live;}

// Preview every source from the exact inventory the user saw. This first
// supported route preserves ordinary fixed-plan programming; advanced
// representations without an explicit contract remain unresolved.
// The preview never initializes or writes the replacement database.
export async function prepareInitialTransferProgramming(storage,{ownership,baseCatalog,inventoryFingerprint,choices}={}){
    try{
        const original=readRaw(storage);
        const inventory=await reviewLegacyLibraryInventory(storage,{ownership});
        if(inventory.status!=='legacy_library_inventory_ready')return inventory;
        const p=inventory.packet;
        if(inventory.inventoryFingerprint!==inventoryFingerprint||
            await fingerprint(original)!==p.rawFingerprint||!ownership.writable())
            return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        // Only exact, explicitly accepted continuous dispositions may resolve source blockers.
        // Global blockers still refuse before construction.
        if(p.blockers.some(b=>!['LEGACY_SOURCE_REQUIRES_REVIEW','LEGACY_UNSAVED_PROGRAM_DRAFTS'].includes(b.reason)))return fail('LEGACY_LIBRARY_BLOCKERS_REQUIRE_RESOLUTION');
        const identity=x=>JSON.stringify([x.kind,x.sourceId??x.id]);
        if(!Array.isArray(choices)||!choices.length||choices.length!==p.sources.length||
            new Set(choices.map(identity)).size!==choices.length||
            p.sources.some(s=>!choices.some(q=>identity(q)===identity(s))))
            return fail('EXACT_LIBRARY_SOURCE_MAPPING_REQUIRED');
        const parsed=parseStoredData(original.store),requests=[];
        for(const s of p.sources){
            const q=choices.find(q=>identity(q)===identity(s));
            if(archiveOnlyDisposition(q)){
                if(s.kind!==archiveOnlyKind(q))return fail(s.kind==='cycle'?'INACTIVE_PROGRAM_ARCHIVE_REQUIRES_INACTIVE_SOURCE':'COMPLETED_CYCLE_ARCHIVE_REQUIRES_INACTIVE_SOURCE');
                requests.push({kind:s.kind,sourceId:s.id,disposition:q.disposition});continue;
            }
            const continuous=q.disposition==='migrate_continuous_rehearsal';
            if(continuous&&q.acceptInactiveSourceArchive!==true)return fail('EXPLICIT_INACTIVE_CONTINUOUS_ARCHIVE_CONSENT_REQUIRED');
            if((!continuous&&q.disposition!=='migrate_suffix')||!['include_unstarted','include_remaining'].includes(q.currentWeekMode)||
                !['lower','upper','exact_only'].includes(q.engineRirResolution)||typeof q.includeWarmups!=='boolean'||
                (q.manualRirMode!==undefined&&q.manualRirMode!=='preserve_range')||
                (q.effortProfileMode!==undefined&&q.effortProfileMode!=='reviewed_profile')||
                (q.techniqueMigrationMode!==undefined&&!['reviewed_replacement','engine_managed'].includes(q.techniqueMigrationMode))||
                (q.advancedProgressionMode!==undefined&&q.advancedProgressionMode!=='reviewed_preservation')||
                (q.repRangeMigrationMode!==undefined&&q.repRangeMigrationMode!=='reviewed_preservation')||
                (q.pairTransitionSeconds!==undefined&&(!Number.isSafeInteger(q.pairTransitionSeconds)||q.pairTransitionSeconds<5||q.pairTransitionSeconds>120))||
                (q.pairMigrationMode!==undefined&&q.pairMigrationMode!=='reviewed_sequential')||
                (q.currentWeekMode==='include_remaining'&&(typeof q.currentWeekTimeZone!=='string'||!q.currentWeekTimeZone)))
                return fail('REVIEWED_MIGRATION_INTENT_REQUIRED');
            const programs=s.programIds.map(id=>parsed.saved.find(x=>x.id===id));
            const saved= s.kind==='cycle'?parsed.cycles.find(c=>c.id===s.id):programs[0];
            const split=programs[0]?.config?.split;
            const planId='legacy:'+s.kind+':'+(await fingerprint([s.kind,s.id])).slice(0,40);
            if(continuous){
                requests.push({kind:s.kind,sourceId:s.id,disposition:q.disposition,newPlanId:planId,
                    targetPolicyVersion:'rewrite-v1',acceptInactiveSourceArchive:true,configuration:structuredClone(q.configuration),
                    currentWeekMode:q.currentWeekMode,engineRirResolution:q.engineRirResolution,includeWarmups:q.includeWarmups,
                    ...Object.fromEntries(['currentWeekTimeZone','manualRirMode','effortProfileMode','techniqueMigrationMode','advancedProgressionMode','repRangeMigrationMode','pairTransitionSeconds','pairMigrationMode','queuedRenewalChoices'].filter(k=>q[k]!==undefined).map(k=>[k,structuredClone(q[k])]))});
                continue;
            }
            requests.push({kind:s.kind,sourceId:s.id,disposition:q.disposition,newPlanId:planId,
                targetPolicyVersion:'rewrite-v1',currentWeekMode:q.currentWeekMode,
                ...(q.currentWeekMode==='include_remaining'?{currentWeekTimeZone:q.currentWeekTimeZone}:{}),
                engineRirResolution:q.engineRirResolution,
                ...(q.manualRirMode!==undefined?{manualRirMode:q.manualRirMode}:{}),
                ...(q.effortProfileMode!==undefined?{effortProfileMode:q.effortProfileMode}:{}),
                ...(q.techniqueMigrationMode!==undefined?{techniqueMigrationMode:q.techniqueMigrationMode}:{}),
                ...(q.advancedProgressionMode!==undefined?{advancedProgressionMode:q.advancedProgressionMode}:{}),
                ...(q.repRangeMigrationMode!==undefined?{repRangeMigrationMode:q.repRangeMigrationMode}:{}),
                ...(q.pairTransitionSeconds!==undefined?{pairTransitionSeconds:q.pairTransitionSeconds}:{}),
                ...(q.pairMigrationMode!==undefined?{pairMigrationMode:q.pairMigrationMode}:{}),
                ...(s.kind==='cycle'&&programs.some(savedBlockSupersets)&&!programs.every(savedBlockSupersets)?{pairPolicyMode:'saved_blocks'}:{}),preferences:{
                    name:typeof saved?.name==='string'&&saved.name.trim()?saved.name:s.id,
                    ...(typeof split==='string'&&programs.every(x=>x.config?.split===split)?{split}:{}),
                    includeWarmups:q.includeWarmups,allowSupersets:programs.every(x=>x.nextEngine?.request?.restrictions?.allowSupersets===true&&!x.config?.noSupersets)
                }});
        }
        if(p.drafts.length){
            if(!choices.every(q=>Array.isArray(q.archiveDraftIds)&&JSON.stringify(q.archiveDraftIds)===JSON.stringify(p.drafts)))
                return fail('EXACT_DRAFT_ARCHIVE_CONSENT_REQUIRED');
            for(const request of requests)request.archiveDraftIds=[...p.drafts];
        }
        const batch=await reviewLegacyLibraryCandidates(storage,{ownership,inventory,baseCatalog,requests});
        if(batch.status!=='legacy_library_candidates_reviewed')return batch;
        if(p.blockers.length){
            const {unresolvedStageBlockers}=await import('./legacy-library-stage.mjs');
            if(unresolvedStageBlockers(p,batch.packet).length)return fail('LEGACY_LIBRARY_BLOCKERS_REQUIRE_RESOLUTION');
        }
        if(!ownership.writable()||!sameRaw(original,readRaw(storage)))return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        return {status:'initial_transfer_prepared',inventory,requests,batch};
    }catch(error){return fail('LEGACY_LIBRARY_CANDIDATE_REVIEW_FAILED',String(error?.message??error));}
}
export async function reviewInitialTransferProgramming(storage,options={}){
    try{
        const prepared=await prepareInitialTransferProgramming(storage,options);
        if(prepared.status!=='initial_transfer_prepared')return prepared;
        const {inventory,batch}=prepared;
        const inventoryFingerprint=inventory.inventoryFingerprint;
        const sources=batch.packet.results.map(r=>{
            const entry={kind:r.kind,id:r.sourceId,status:r.status};
            if(r.status==='source_unresolved')return {...entry,reason:r.reason,
                detailReason:typeof r.detail?.reason==='string'?r.detail.reason:
                    typeof r.detail?.paired?.reason==='string'?r.detail.paired.reason:
                     typeof r.detail?.technique?.reason==='string'?r.detail.technique.reason:
                     typeof r.detail?.effort?.reason==='string'?r.detail.effort.reason:null,
                // Expose only controlled diagnostic codes, never raw archive
                // contents or logged exercise data from nested scope errors.
                scopeReasons:(()=>{const reasons=[];let d=r.detail;for(let i=0;i<5&&d&&typeof d==='object';i++,d=d.detail){if(typeof d.reason==='string'&&/^[A-Z][A-Z0-9_]+$/.test(d.reason))reasons.push(d.reason);}return reasons;})(),
                ...(r.reason==='LEGACY_ADVANCED_PRESCRIPTION_REVIEW_REQUIRED'?{prescriptionIssue:{
                    week:Number.isSafeInteger(r.detail?.week)?r.detail.week:null,
                    exerciseId:typeof r.detail?.exerciseId==='string'?r.detail.exerciseId.slice(0,160):null,
                    blockers:Array.isArray(r.detail?.blockers)?r.detail.blockers.filter(x=>typeof x==='string'&&/^[A-Z][A-Z0-9_]+$/.test(x)).slice(0,30):[]
                }}:{}),
                // Which saved row could not be represented, in controlled
                // fields only: plan prescription values, never logged data.
                ...(r.reason==='LEGACY_CONTEXT_NOT_REPRESENTABLE'?{contextIssue:(()=>{
                    const d=r.detail??{},reps=a=>Array.isArray(a)&&a.length===2&&a.every(Number.isSafeInteger)?[a[0],a[1]]:null;
                    const saved=reps(d.context?.reps),catalog=reps(d.practicalReps);
                    return {week:Number.isSafeInteger(d.week)?d.week:null,
                        exerciseId:typeof d.exerciseId==='string'?d.exerciseId.slice(0,160):null,
                        exerciseName:typeof d.exerciseName==='string'?d.exerciseName.slice(0,80):null,
                        phase:typeof d.context?.phase==='string'?d.context.phase.slice(0,40):null,
                        role:typeof d.role==='string'?d.role.slice(0,40):null,
                        method:typeof d.context?.method==='string'?d.context.method.slice(0,40):null,
                        savedReps:saved,catalogReps:catalog,
                        cause:d.contextValid===false?'progression_context':d.loadingMode==='bodyweight'&&d.context?.method!=='ladder'?'bodyweight_method':
                            saved&&catalog&&saved[1]>catalog[1]?'reps_above_catalog':saved&&catalog&&saved[0]<catalog[0]?'reps_below_catalog':'other'};
                })()}:{}),
                ...(['LEGACY_TECHNIQUE_CONTRACT_UNRESOLVED','LEGACY_TECHNIQUE_CANDIDATE_UNRESOLVED'].includes(r.reason)?{techniqueIssue:{
                    week:Number.isSafeInteger(r.detail?.week)?r.detail.week:null,
                    slot:typeof r.detail?.slot==='string'?r.detail.slot.slice(0,160):null,
                    exerciseId:typeof r.detail?.technique?.detail?.exerciseId==='string'?r.detail.technique.detail.exerciseId.slice(0,160):null,
                    type:typeof r.detail?.technique?.detail?.type==='string'?r.detail.technique.detail.type.slice(0,80):null
                }}:{}),
                ...(r.detail?.paired?{pairIssue:{week:r.detail.week,day:r.detail.day,reason:r.detail.paired.reason,
                    ...(typeof r.detail.paired.detail==='string'?{pairId:r.detail.paired.detail}:
                        r.detail.paired.detail?.pairId?{pairId:r.detail.paired.detail.pairId,
                            rows:structuredClone(r.detail.paired.detail.rows??[])}:{})}}:{})};
            if(archiveOnlyResult(r))return {...entry,historyRows:r.evidence.historyRows};
            return {...entry,protectedThrough:r.protectedThrough??null,
                ...(r.continuousRehearsal?{continuousRehearsal:true,mode:r.candidate.mode,renewalRequirements:structuredClone(r.candidate.renewalRequirements)}:{}),
                weeks:r.candidate.plan.weeks.map((w,i)=>({legacyWeek:r.candidate.mapping[i].legacyAbsoluteWeek,
                    phase:w.phase,workingSets:w.audit.workingSets,
                    sessions:w.sessions.map(s=>({dayId:s.dayId,workingSets:s.exercises.reduce((n,e)=>n+e.sets,0)}))})),
                representationChanges:r.candidate.representationChanges.length,
                preservedRepresentations:r.candidate.plan.weeks.flatMap((w,i)=>w.sessions.flatMap(s=>s.exercises.flatMap(e=>{
                    const p=e.prescription,where={legacyWeek:r.candidate.mapping[i].legacyAbsoluteWeek,dayId:s.dayId,slotId:e.slotId};
                    return [...(p.manualRirRange?[{...where,field:'manual RIR range',value:p.manualRirRange}]:[]),
                        ...(p.legacyEffortProfile?[{...where,field:'progressive RIR profile',value:p.legacyEffortProfile.ranges}]:[]),
                        ...(p.legacyAdvancedProgression?[{...where,field:'saved '+p.legacyAdvancedProgression.method+' progression',value:{reps:p.reps,rirRange:p.legacyAdvancedProgression.rirRange,sets:e.sets,loadingConvention:p.legacyAdvancedProgression.loadingConvention,requiresReviewedIssuance:true}}]:[]),
                        ...(p.legacyRepRangeException?[{...where,field:'saved rep-range exception',value:{savedRange:p.legacyRepRangeException.savedRange,catalogRange:p.legacyRepRangeException.catalogRange,requiresReviewedIssuance:true}}]:[])];
                }))),
                representationDetails:r.candidate.representationChanges.map(c=>({
                    legacyWeek:c.absoluteWeek,dayId:c.dayId??null,slotId:c.slotId??null,field:c.field,
                    ...(c.before!==undefined?{before:structuredClone(c.before)}:{}),
                    ...(c.after!==undefined?{after:structuredClone(c.after)}:{}),
                    ...(c.transitionSeconds!==undefined?{transitionSeconds:c.transitionSeconds,legacySavings:c.legacySavings,rewriteSavings:c.rewriteSavings}:{}),
                    ...(c.orderedSequences?.length?{orderedSequences:structuredClone(c.orderedSequences)}:{}),
                    ...(c.conditionalOnActualRir!==undefined?{conditionalOnActualRir:c.conditionalOnActualRir}:{}),
                    ...(c.originalCue!==undefined?{originalCue:c.originalCue}:{}),
                    ...(c.incumbentAutoMethod?{incumbentAutoMethod:c.incumbentAutoMethod}:{})
                }))};
        });
        return {status:'initial_transfer_programming_review',inventoryFingerprint,reviewFingerprint:batch.reviewFingerprint,
            sources,reviewedSources:batch.packet.reviewedSources,unresolvedSources:batch.packet.unresolvedSources,
            activationBlocked:true,mayWrite:false};
    }catch(error){return fail('LEGACY_LIBRARY_CANDIDATE_REVIEW_FAILED',String(error?.message??error));}
}
