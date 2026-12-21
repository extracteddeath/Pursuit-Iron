import {fingerprint,validateWorkspace} from './plan-operations.mjs';
import {captureLegacyAppSource,archiveOnlyDisposition,archiveOnlyResult,archiveOnlyReview,reviewLegacyLibraryCandidates,reviewLegacyLibraryInventory,verifyLegacyLibraryInventory,prepareInitialTransferProgramming} from './legacy-app-source.mjs';
import {initializeCalendar,calendarToday,switchCalendarMode,dayNumber} from './training-calendar.mjs';
const fail=(reason,detail=null)=>({status:'library_stage_unresolved',reason,detail});
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const rawOf=storage=>({store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')});
const ownerReady=o=>typeof o?.require==='function'&&typeof o?.writable==='function'&&o.writable();
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validBase=w=>validateWorkspace(w)&&!w.activeWorkout&&w.plans.length===0&&w.legacyLibraryMaterialization===undefined;
// The full stage payload and raw archive are still fingerprinted every time.
// Memoize only successful, exact continuous archive replays during this
// process to avoid reconstructing an entire queued round on each read.
const verifiedContinuousArchives=new Set();
 
// Raw inventory blockers remain immutable evidence. An explicitly accepted
// rehearsal disposition resolves only its own exact supported source issues
// for an inactive archive, never a global blocker or a production handoff.
// Durable verification independently replays the candidate from raw bytes.
export function unresolvedStageBlockers(inventory,batch){
    return inventory.blockers.filter(b=>{
        if(b.reason==='LEGACY_UNSAVED_PROGRAM_DRAFTS')
            return !Array.isArray(batch.archivedDraftIds)||!equal(batch.archivedDraftIds,b.ids)||!equal(b.ids,inventory.drafts);
        if(b.reason!=='LEGACY_SOURCE_REQUIRES_REVIEW')return true;
        const source=inventory.sources.find(s=>s.kind===b.kind&&s.id===b.id);
        const result=batch.results.find(r=>r.kind===b.kind&&r.sourceId===b.id);
        if(source&&equal(source.issues,b.issues)&&['inactive_cycle_archived','inactive_program_archived'].includes(result?.status)&&
            result.evidence?.referenceOnly===true&&result.evidence.rawFingerprint===inventory.rawFingerprint&&
            equal(result.evidence.issues,b.issues)&&!(inventory.activeSource?.kind===b.kind&&inventory.activeSource?.id===b.id))return false;
        if(!source||!equal(source.issues,b.issues)||!result||
            result.continuousRehearsal!==true||result.status!=='suffix_reviewed'||
            result.continuousRequest?.acceptInactiveSourceArchive!==true||
            result.continuousRequest?.disposition!=='migrate_continuous_rehearsal'||
            result.candidate?.activationBlocked!==true||result.candidate?.mayWrite!==false||
            result.candidate?.rawFingerprint!==inventory.rawFingerprint||
            result.candidate?.inventoryFingerprint!==batch.inventoryFingerprint||
            result.candidate?.renewalConstraintReview?.status!=='renewal_baseline_review'||
            result.candidate?.mode==='auto_coach'&&result.candidate?.queuedRenewalReview?.status!=='queued_renewal_review')
            return true;
        const supported=b.kind==='cycle'&&result.candidate.mode==='auto_coach'?
            ['AUTO_COACH_CONTINUATION_REQUIRES_REVIEW']:
            b.kind==='program'&&result.candidate.mode==='endless'?
                ['PROGRAM_ENGINE_OR_CONTINUOUS_MODE_REQUIRES_REVIEW','ENDLESS_WAVE_CONTINUATION_REQUIRES_REVIEW']:null;
        return !supported||!equal([...b.issues].sort(),[...supported].sort());
    });
}

// A durable migration checkpoint is only a read-only archive plus reviewed
// candidates. It does not activate a plan, populate performance receipts,
// replace history, or give the legacy engine continuing write authority.
// Keep original bytes once, and bind every reviewed suffix to the inventory.
export async function verifyLibraryStageArchive(w){
    try{
        const a=w?.legacyLibraryStage;
        if(a===undefined)return true;
        if(!a||!key(a.operationId)||!a.archive||typeof a.archive.store!=='string'||
            !(a.archive.live===null||typeof a.archive.live==='string')||
            !a.inventory||!a.batch||a.activationBlocked!==true||
            a.schemaVersion!==1||!Number.isSafeInteger(a.stagedAtRevision)||a.stagedAtRevision<1||
            a.stagedAtRevision>w.revision)return false;
        const {integrityFingerprint,...payload}=a;
        if(await fingerprint(payload)!==integrityFingerprint||
            await fingerprint(a.archive)!==a.inventory.rawFingerprint||
            await fingerprint(a.inventory)!==a.batch.inventoryFingerprint||
            a.batch.rawFingerprint!==a.inventory.rawFingerprint||
            a.batch.activationBlocked!==true||a.inventory.activationBlocked!==true||
            a.batch.mayWrite!==false||a.inventory.mayWrite!==false||
            a.batch.unresolvedSources!==0||
            !Array.isArray(a.batch.results)||!Array.isArray(a.inventory.sources)||
            a.batch.results.length!==a.inventory.sources.length||
            a.batch.reviewedSources!==a.inventory.sources.length||
            !equal(a.batch.inventoryBlockers,a.inventory.blockers)||
            unresolvedStageBlockers(a.inventory,a.batch).length)return false;
        // Rebuild the inventory from the archived original bytes. Hashes
        // alone only prove internal consistency: a self-consistent edited
        // archive manifest could otherwise omit a saved program or history.
        // This adapter is read-only and never touches the live legacy store.
        const archiveStorage={getItem:key=>key==='wpb:v1'?a.archive.store:
            key==='wpb:live'?a.archive.live:null};
        const archiveInventory=await reviewLegacyLibraryInventory(archiveStorage,
            {ownership:{require(){},writable:()=>true}});
        if(archiveInventory.status!=='legacy_library_inventory_ready'||
            archiveInventory.inventoryFingerprint!==a.batch.inventoryFingerprint||
            !equal(archiveInventory.packet,a.inventory))return false;
        const seen=new Set(),ids=new Set();
        for(const r of a.batch.results){
            const identity=JSON.stringify([r.kind,r.sourceId]);
            const source=a.inventory.sources.find(s=>s.kind===r.kind&&s.id===r.sourceId);
            if(seen.has(identity)||!source||(r.continuousRehearsal!==true&&!['inactive_cycle_archived','inactive_program_archived'].includes(r.status)&&source.issues.length)||
                (r.continuousRehearsal!==undefined&&r.continuousRehearsal!==true))return false;
            if(r.continuousRehearsal===true){
                if(r.status!=='suffix_reviewed'||r.continuousRequest?.disposition!=='migrate_continuous_rehearsal'||
                    r.continuousRequest.sourceId!==r.sourceId||r.continuousRequest.kind!==r.kind||r.continuousRequest.newPlanId!==r.newPlanId||
                    r.candidate?.rawFingerprint!==a.inventory.rawFingerprint||r.candidate?.inventoryFingerprint!==a.batch.inventoryFingerprint||
                    r.candidate?.sourceFingerprint!==r.sourceFingerprint||!r.candidate?.plan?.continuous||
                    r.candidate.renewalConstraintReview?.status!=='renewal_baseline_review'||
                    r.candidate.mode==='auto_coach'&&r.candidate.queuedRenewalReview?.status!=='queued_renewal_review')return false;
                if(!verifiedContinuousArchives.has(integrityFingerprint)){
                    const {EXERCISES}=await import('../modules/engine-api.js');
                    const {reviewLegacyContinuousTransfer}=await import('./legacy-continuous-transfer.mjs');
                    const replay=await reviewLegacyContinuousTransfer(archiveStorage,{...structuredClone(r.continuousRequest),
                        ownership:{require(){},writable:()=>true},baseCatalog:EXERCISES,inventoryFingerprint:a.batch.inventoryFingerprint});
                    if(replay.status!=='legacy_continuous_transfer_review'||replay.reviewFingerprint!==r.candidateFingerprint||
                        !equal(replay.proposal,r.candidate))return false;
                }
            }
            if(archiveOnlyResult(r)){
                if(r.kind!==(r.status==='inactive_program_archived'?'program':'cycle')||r.newPlanId!==undefined||r.candidate!==undefined)return false;
                const [review,expected]=archiveOnlyReview(r.status);
                const reviewed=await review(archiveStorage,a.inventory,r.sourceId);
                if(reviewed.status!==expected||
                    reviewed.evidenceFingerprint!==r.evidenceFingerprint||!equal(reviewed.evidence,r.evidence))return false;
                seen.add(identity);continue;
            }
            if(ids.has(r.newPlanId)||!key(r.newPlanId)||r.status!=='suffix_reviewed'||r.candidate?.activationBlocked!==true||
                r.candidate?.plan?.id!==r.newPlanId||r.candidate?.sourceId!==r.sourceId||
                await fingerprint(r.candidate)!==r.candidateFingerprint||
                !validateWorkspace({revision:0,plans:[r.candidate.plan]}))return false;
            seen.add(identity);ids.add(r.newPlanId);
        }
        if(a.batch.results.some(r=>r.continuousRehearsal===true)){
            if(verifiedContinuousArchives.size>=4)verifiedContinuousArchives.delete(verifiedContinuousArchives.values().next().value);
            verifiedContinuousArchives.add(integrityFingerprint);
        }
        return true;
    }catch{return false;}
}
export async function reviewLibraryStage(workspace,storage,{ownership,inventory,baseCatalog,requests,replaceStageFingerprint}={}){
    try{
        if(!validBase(workspace))return fail('EMPTY_INACTIVE_UNSTAGED_PLAN_LIBRARY_REQUIRED');
        if(!ownerReady(ownership))return fail('LEGACY_LIBRARY_OWNERSHIP_REQUIRED');
        ownership.require();
        if(!ownership.writable())return fail('LEGACY_LIBRARY_OWNERSHIP_REQUIRED');
        const prior=workspace.legacyLibraryStage;
        if(prior!==undefined){
            // A staged suffix can fail the later cursor review. Permit an
            // explicit corrected review against the SAME original source,
            // rather than requiring a database reset or dropping the archive.
            if(replaceStageFingerprint!==prior.integrityFingerprint||!await verifyLibraryStageArchive(workspace))
                return fail('EXACT_PRIOR_LIBRARY_STAGE_REQUIRED');
            if(inventory?.packet?.rawFingerprint!==prior.inventory.rawFingerprint||
                !equal(prior.archive,rawOf(storage)))
                return fail('LIBRARY_RESTAGE_ORIGINAL_SOURCE_CHANGED');
        }else if(replaceStageFingerprint!==undefined)return fail('EXACT_PRIOR_LIBRARY_STAGE_REQUIRED');
        const batch=await reviewLegacyLibraryCandidates(storage,{ownership,inventory,baseCatalog,requests});
        if(batch.status!=='legacy_library_candidates_reviewed')return batch;
        const unresolvedBlockers=unresolvedStageBlockers(inventory.packet,batch.packet);
        if(batch.packet.unresolvedSources||unresolvedBlockers.length)
            return fail('COMPLETE_RESOLVED_LIBRARY_REQUIRED',{unresolvedSources:batch.packet.unresolvedSources,blockers:unresolvedBlockers,
                sources:batch.packet.results.filter(r=>r.status==='source_unresolved').map(({kind,sourceId,reason,detail})=>({kind,sourceId,reason,detail}))});
        const archive=rawOf(storage);
        if(await fingerprint(archive)!==inventory.packet.rawFingerprint||!ownerReady(ownership))
            return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        const proposal={schemaVersion:1,workspaceRevision:workspace.revision,workspaceFingerprint:await fingerprint(workspace),
            inventory:structuredClone(inventory.packet),batch:structuredClone(batch.packet),
            ...(prior!==undefined?{replacesStageFingerprint:prior.integrityFingerprint}:{}),activationBlocked:true};
        return {status:'library_stage_review',proposal,approvalFingerprint:await fingerprint(proposal),mayAutoApply:false};
    }catch(error){return fail('LIBRARY_STAGE_REVIEW_FAILED',String(error?.message??error));}
}
export async function commitLibraryStage(store,storage,{ownership,inventory,baseCatalog,requests,review,approval,operationId,replaceStageFingerprint}={}){
    try{
        if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function'||!key(operationId)||
            !ownerReady(ownership)||review?.status!=='library_stage_review'||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
            return fail('EXACT_LIBRARY_STAGE_APPROVAL_REQUIRED');
        ownership.require();
        const current=await store.read(),prior=current.legacyLibraryStage;
        if(prior!==undefined){
            if(prior.operationId===operationId&&prior.approvalFingerprint===review.approvalFingerprint&&
                await verifyLibraryStageArchive(current))return {status:'library_stage_already_applied',workspace:current};
            if(replaceStageFingerprint!==prior.integrityFingerprint||prior.operationId===operationId)
                return fail('LIBRARY_STAGE_ALREADY_EXISTS');
        }
        const fresh=await reviewLibraryStage(current,storage,{ownership,inventory,baseCatalog,requests,replaceStageFingerprint});
        if(fresh.status!=='library_stage_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
            return fail('LIBRARY_STAGE_REVIEW_STALE',fresh);
        const archive=rawOf(storage),payload={schemaVersion:1,operationId,approvalFingerprint:review.approvalFingerprint,
            archive,inventory:fresh.proposal.inventory,batch:fresh.proposal.batch,
            stagedAtRevision:current.revision+1,
            ...(fresh.proposal.replacesStageFingerprint?{replacesStageFingerprint:fresh.proposal.replacesStageFingerprint}:{}),
            activationBlocked:true};
        const next={...structuredClone(current),revision:current.revision+1,
            legacyLibraryStage:{...payload,integrityFingerprint:await fingerprint(payload)}};
        if(!await verifyLibraryStageArchive(next))return fail('LIBRARY_STAGE_ARCHIVE_INVALID');
        const source=await verifyLegacyLibraryInventory(storage,inventory,{ownership});
        if(source.status!=='legacy_library_inventory_verified'||!ownerReady(ownership)||!equal(archive,rawOf(storage)))
            return fail('LEGACY_LIBRARY_INVENTORY_STALE');
        const swapped=await store.compareAndSwap({revision:current.revision,fingerprint:fresh.proposal.workspaceFingerprint},next);
        if(swapped!==true){
            const latest=await store.read(),a=latest.legacyLibraryStage;
            if(a?.operationId===operationId&&a.approvalFingerprint===review.approvalFingerprint&&await verifyLibraryStageArchive(latest))
                return {status:'library_stage_already_applied',workspace:latest};
            return fail('CONCURRENT_LIBRARY_STAGE_CHANGE');
        }
        return {status:'library_stage_committed',workspace:next};
    }catch(error){return fail('LIBRARY_STAGE_PERSISTENCE_RESULT_UNKNOWN',String(error?.message??error));}
}

// Read-only cutover rehearsal. Rebuild the approved staged candidates from
// the current original source before constructing a calendar. A protected
// suffix alone is not sufficient: its first pending session must be the
// incumbent cursor, not a later week. No activation or history conversion.
// Strict scheduling must reproduce the actual saved weekdays, not
// the phase generator's default day assignments. Relative offsets are
// measured from the explicitly selected first-week civil-date anchor.
function reviewedLegacySchedule(captured,candidate,plan,choice,today){
    if(choice===undefined||choice.mode==='flexible')return {status:'calendar_ready',calendar:plan.calendar};
    const anchor=dayNumber(choice.anchorDate);
    if(choice.mode!=='strict'||anchor===null)return {status:'calendar_unresolved',reason:'STRICT_ANCHOR_REQUIRED'};
    const anchorWeekday=((anchor+4)%7+7)%7,patterns=new Map(),input=captured.packet.source.input;
    const programs=captured.packet.kind==='cycle'?input.programs:[input.program];
    for(const m of candidate.mapping){
        const program=programs.find(p=>p.id===m.legacyProgramId),week=plan.weeks.find(w=>w.id===m.weekId);
        if(!program||!week||!program.schedule)return {status:'calendar_unresolved',reason:'SAVED_WEEKDAY_PATTERN_REQUIRED'};
        const schedule=Array.from({length:7},(_,i)=>program.schedule[i]??null);
        for(const session of week.sessions){
            const matches=schedule.flatMap((id,i)=>id===session.dayId?[i]:[]);
            if(matches.length!==1)return {status:'calendar_unresolved',reason:'SAVED_WEEKDAY_PATTERN_AMBIGUOUS'};
            const offset=(matches[0]-anchorWeekday+7)%7;
            if(patterns.has(session.dayId)&&patterns.get(session.dayId)!==offset)
                return {status:'calendar_unresolved',reason:'SAVED_WEEKDAY_PATTERN_CONFLICT'};
            patterns.set(session.dayId,offset);
        }
    }
    return switchCalendarMode(plan,{today,mode:'strict',anchorDate:choice.anchorDate,
        patterns:[...patterns].map(([dayId,offset])=>({dayId,offset}))});
}
// Both preflight and durable materialization use the same cursor and calendar checks.
async function reviewCandidateContinuity(workspace,storage,{ownership,baseCatalog,inventory,rebuilt,today,calendarChoices}){
    const refuse=(reason,detail=null)=>({status:'library_cutover_unresolved',reason,detail,mayActivate:false});
        const planned=rebuilt.packet.results.filter(r=>r.status==='suffix_reviewed');
        if(calendarChoices!==undefined&&(!Array.isArray(calendarChoices)||calendarChoices.length!==planned.length||
            calendarChoices.some(c=>!c||!key(c.planId)||!['flexible','strict'].includes(c.mode)||
                (c.mode==='flexible'&&c.anchorDate!==undefined))||
            new Set(calendarChoices.map(c=>c.planId)).size!==calendarChoices.length||
            planned.some(r=>!calendarChoices.some(c=>c.planId===r.newPlanId))))
            return refuse('EXACT_CALENDAR_CHOICES_REQUIRED');
        const sources=[],plans=[];
        for(const result of rebuilt.packet.results){
            if(archiveOnlyResult(result)){
                sources.push({kind:result.kind,sourceId:result.sourceId,status:result.status});continue;
            }
            let captured,cursor;const plan=structuredClone(result.candidate.plan);
            if(result.continuousRehearsal===true){
                // This is a complete-library *rehearsal*, never an authority
                // transfer. The separate adapter rebuilt the exact source
                // cursor in the reviewed batch. A strict schedule still
                // requires a dedicated source mapping, not a downgrade.
                cursor=result.candidate.cursor;
                const choice=calendarChoices?.find(c=>c.planId===plan.id);
                if(choice?.mode!=='flexible')return refuse('CONTINUOUS_REHEARSAL_EXACT_FLEXIBLE_CHOICE_REQUIRED',result.sourceId);
                plan.legacyContinuousRehearsal={schemaVersion:1,sourceId:result.sourceId,sourceFingerprint:result.sourceFingerprint,
                    candidateFingerprint:result.candidateFingerprint,rawFingerprint:inventory.packet.rawFingerprint,activationBlocked:true};
            }else{
                captured=await captureLegacyAppSource(storage,{sourceId:result.sourceId,kind:result.kind,baseCatalog,archiveDraftIds:rebuilt.packet.archivedDraftIds});
                if(captured.status!=='legacy_app_source_ready'||captured.sourceFingerprint!==result.sourceFingerprint)
                    return refuse('CUTOVER_SOURCE_CHANGED',result.sourceId);
                cursor=captured.packet.cursor;
            }
            if(plan.legacyPercentageMigration)
                return refuse('PERCENTAGE_ACTIVATION_REQUIRES_REVIEW',result.sourceId);
            if(!plan.calendar){
                const initialized=initializeCalendar(plan);
                if(initialized.status!=='calendar_ready')return refuse('CUTOVER_CALENDAR_UNRESOLVED',result.sourceId);
                plan.calendar=initialized.calendar;
            }
            const choice=calendarChoices?.find(c=>c.planId===plan.id);
            const schedule=result.continuousRehearsal===true?{status:'calendar_ready',calendar:plan.calendar}:reviewedLegacySchedule(captured,result.candidate,plan,choice,today);
            if(schedule.status!=='calendar_ready')return refuse('CUTOVER_SAVED_SCHEDULE_UNRESOLVED',{sourceId:result.sourceId,reason:schedule.reason});
            plan.calendar=schedule.calendar;
            const view=calendarToday(plan,today);
            const mapping=result.candidate.mapping.find(m=>m.weekId===view.next?.weekId);
            // A rest day before the next strict session is not a cursor
            // mismatch. A past due workout still requires a reschedule.
            const futureStrict=view.mode==='strict'&&view.next?.status==='planned'&&view.next.date>today;
            if(view.status!=='calendar_ready'||(!view.issueEligible&&!futureStrict)||!mapping||
                mapping.legacyProgramId!==cursor.programId||mapping.legacyWeekIndex!==cursor.weekIndex||
                view.next.dayId!==cursor.dayId)
                return refuse('CUTOVER_NEXT_SESSION_MISMATCH',{sourceId:result.sourceId,cursor,
                    candidate:mapping?{programId:mapping.legacyProgramId,weekIndex:mapping.legacyWeekIndex,
                        dayId:view.next?.dayId??null}:null});
            plans.push(plan);
            sources.push({kind:result.kind,sourceId:result.sourceId,status:'cursor_preserved',
                newPlanId:plan.id,next:structuredClone(cursor),...(result.continuousRehearsal===true?{continuousRehearsal:true,activationBlocked:true}:{}),workingSets:plan.weeks.reduce((n,w)=>n+w.audit.workingSets,0),
                calendar:{mode:view.mode,nextDate:view.next.date,issueEligibleToday:view.issueEligible,explicitChoice:choice!==undefined}});
        }
        if(!validateWorkspace({...workspace,plans}))return refuse('CUTOVER_PLAN_LIBRARY_INVALID');
        const current=await verifyLegacyLibraryInventory(storage,inventory,{ownership});
        if(current.status!=='legacy_library_inventory_verified'||!ownerReady(ownership))
            return refuse('LEGACY_LIBRARY_INVENTORY_STALE');
        const selected=inventory.packet.activeSource;
        const selectedPlanId=selected?sources.find(s=>s.sourceId===selected.id&&s.kind===selected.kind)?.newPlanId??null:null;
        if(selected&&!selectedPlanId)return refuse('CUTOVER_SELECTED_PLAN_UNRESOLVED');
    return {status:'candidate_continuity_ready',sources,plans,selectedPlanId};
}

export async function reviewLibraryCutoverContinuity(workspace,storage,{ownership,baseCatalog,requests,today,calendarChoices}={}){
    const refuse=(reason,detail=null)=>({status:'library_cutover_unresolved',reason,detail,mayActivate:false});
    try{
        const stage=workspace?.legacyLibraryStage;
        if(!validBase(workspace)||!stage||!await verifyLibraryStageArchive(workspace))
            return refuse('VERIFIED_INACTIVE_LIBRARY_STAGE_REQUIRED');
        if(!ownerReady(ownership))return refuse('LEGACY_LIBRARY_OWNERSHIP_REQUIRED');
        ownership.require();
        const inventory={status:'legacy_library_inventory_ready',packet:stage.inventory,
            inventoryFingerprint:stage.batch.inventoryFingerprint};
        const rebuilt=await reviewLegacyLibraryCandidates(storage,{ownership,inventory,baseCatalog,requests});
        if(rebuilt.status!=='legacy_library_candidates_reviewed'||!equal(rebuilt.packet,stage.batch))
            return refuse('STAGED_LIBRARY_REPLAY_MISMATCH',rebuilt.reason??null);
        const continuity=await reviewCandidateContinuity(workspace,storage,{ownership,baseCatalog,inventory,rebuilt,today,calendarChoices});
        if(continuity.status!=='candidate_continuity_ready')return continuity;
        const {sources,plans,selectedPlanId}=continuity;
        const proposal={schemaVersion:1,workspaceRevision:workspace.revision,workspaceFingerprint:await fingerprint(workspace),
            stageFingerprint:stage.integrityFingerprint,sourceFingerprint:stage.inventory.rawFingerprint,
            today,selectedPlanId,sources,plans,activationBlocked:true};
        return {status:'library_cutover_continuity_review',proposal,reviewFingerprint:await fingerprint(proposal),
            mayActivate:false,mayAutoApply:false};
    }catch(error){return refuse('LIBRARY_CUTOVER_REVIEW_FAILED',String(error?.message??error));}
}


// Preflight calendar continuity without creating an archive or initializing
// IndexedDB. Rebuild the exact reviewed candidate and reject stale choices.
export async function reviewInitialTransferContinuity(storage,{ownership,baseCatalog,inventoryFingerprint,choices,
    programmingFingerprint,today,sourceCalendars}={}){
    const refuse=(reason,detail=null)=>({status:'initial_transfer_continuity_unresolved',reason,detail,activationBlocked:true,mayWrite:false});
    try{
        const prepared=await prepareInitialTransferProgramming(storage,{ownership,baseCatalog,inventoryFingerprint,choices});
        if(prepared.status!=='initial_transfer_prepared')return refuse(prepared.reason??'TRANSFER_PROGRAMMING_UNRESOLVED');
        const {inventory,batch,requests}=prepared;
        if(batch.reviewFingerprint!==programmingFingerprint)return refuse('TRANSFER_PROGRAMMING_REVIEW_STALE');
        if(batch.packet.unresolvedSources||unresolvedStageBlockers(inventory.packet,batch.packet).length)
            return refuse('COMPLETE_RESOLVED_LIBRARY_REQUIRED');
        if(dayNumber(today)===null)return refuse('EXPLICIT_REVIEW_DATE_REQUIRED');
        const planned=requests.filter(r=>!archiveOnlyDisposition(r));
        const identity=q=>JSON.stringify([q.kind,q.sourceId]);
        if(!Array.isArray(sourceCalendars)||sourceCalendars.length!==planned.length||
            new Set(sourceCalendars.map(identity)).size!==sourceCalendars.length||
            planned.some(r=>!sourceCalendars.some(c=>identity(c)===identity(r)))||
            sourceCalendars.some(c=>!['strict','flexible'].includes(c.mode)||
                (c.mode==='strict'?dayNumber(c.anchorDate)===null:c.anchorDate!==undefined)))
            return refuse('EXACT_CALENDAR_CHOICES_REQUIRED');
        const calendarChoices=planned.map(r=>{
            const c=sourceCalendars.find(c=>identity(c)===identity(r));
            return {planId:r.newPlanId,mode:c.mode,...(c.mode==='strict'?{anchorDate:c.anchorDate}:{})};
        });
        const result=await reviewCandidateContinuity({revision:0,plans:[],history:[],activeWorkout:null},storage,
            {ownership,baseCatalog,inventory,rebuilt:batch,today,calendarChoices});
        if(result.status!=='candidate_continuity_ready')return refuse(result.reason,result.detail);
        const proposal={inventoryFingerprint,programmingFingerprint,today,sourceCalendars:structuredClone(sourceCalendars),
            selectedPlanId:result.selectedPlanId,sources:result.sources};
        return {status:'initial_transfer_continuity_review',...proposal,reviewFingerprint:await fingerprint(proposal),
            activationBlocked:true,mayWrite:false};
    }catch(error){return refuse('LIBRARY_CUTOVER_REVIEW_FAILED',String(error?.message??error));}
}

// Exact archived history is a separate, reference-only view. Keep the
// saved units, raw set flags, notes and deleted-program records. Never
// synthesize workout receipts or include these rows in automatic progression.
export async function readArchivedLegacyHistory(workspace,{offset=0,limit=50,programId,includeProgramIndex=false}={}){
    const refused=(reason)=>({status:'archived_history_unresolved',reason});
    try{
        if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>200||
            (programId!==undefined&&!key(programId))||typeof includeProgramIndex!=='boolean')return refused('INVALID_ARCHIVED_HISTORY_QUERY');
        const stage=workspace?.legacyLibraryStage;
        if(!stage)return {status:'archived_history_ready',records:[],total:0,offset,hasMore:false,referenceOnly:true,...(includeProgramIndex?{allTotal:0,programs:[],programId:programId??''}:{})};
        if(!await verifyLibraryStageArchive(workspace))return refused('LEGACY_LIBRARY_STAGE_INTEGRITY_REQUIRED');
        const raw=JSON.parse(stage.archive.store),history=raw.history??[];
        if(!Array.isArray(history)||history.length!==stage.inventory.history.total)
            return refused('ARCHIVED_HISTORY_COVERAGE_MISMATCH');
        // Retain the original ordinal even for repeated/missing legacy IDs.
        // No deduplication, guessed dates, or inferred units.
        const matching=[];
        for(const [ordinal,record] of history.entries()){
            if(programId!==undefined&&record?.programId!==programId)continue;
            matching.push({ordinal,record});
        }
        // Completed cycles are not executable plans. Expose their exact saved
        // identity and coverage beside the reference-only history, even when
        // no workout was logged. The full original bytes travel in encrypted
        // workspace backups; no archived record grants issuance authority.
        const savedName=(item,fallback)=>typeof item?.name==='string'&&item.name.trim()?item.name.trim():
            typeof item?.config?.name==='string'&&item.config.name.trim()?item.config.name.trim():fallback;
        const describeCycle=r=>{
            const cycle=raw.cycles.find(c=>c.id===r.sourceId);
            const blocks=r.evidence.programIds.map(id=>({id,name:savedName(raw.saved.find(p=>p.id===id),id)}));
            return {id:r.sourceId,name:savedName(cycle,r.sourceId),blocks,historyRows:r.evidence.historyRows,referenceOnly:true};
        };
        // Optional discovery projection: only exact original program IDs, with
        // missing/invalid IDs still retained in the unfiltered archive.
        const programs=new Map();
        if(includeProgramIndex)for(const record of history){
            const id=record?.programId;
            if(!key(id))continue;
            const previous=programs.get(id);
            if(previous)previous.count++;
            else programs.set(id,{id,name:savedName(raw.saved.find(p=>p.id===id),id),count:1});
        }
        if(includeProgramIndex&&programId!==undefined&&!programs.has(programId))return refused('ARCHIVED_HISTORY_PROGRAM_UNAVAILABLE');
        const completedCycles=stage.batch.results.filter(r=>r.status==='completed_cycle_archived').map(describeCycle);
        const inactiveCycles=stage.batch.results.filter(r=>r.status==='inactive_cycle_archived').map(r=>({...describeCycle(r),issues:r.evidence.issues}));
        const inactivePrograms=stage.batch.results.filter(r=>r.status==='inactive_program_archived').map(r=>({id:r.sourceId,
            name:savedName(raw.saved.find(p=>p.id===r.sourceId),r.sourceId),historyRows:r.evidence.historyRows,
            hiddenQuickWorkout:r.evidence.hiddenQuickWorkout===true,issues:r.evidence.issues}));
        const drafts=(stage.batch.archivedDraftIds??[]).map(id=>({id,name:savedName(raw.drafts?.[id],id),draft:structuredClone(raw.drafts?.[id]??null)}));
        return {status:'archived_history_ready',sourceFingerprint:stage.inventory.rawFingerprint,
            ...(includeProgramIndex?{allTotal:history.length,programs:[...programs.values()],programId:programId??'',
                coverage:{savedSource:stage.inventory.history.savedSource,
                    deletedOrUnknownSource:stage.inventory.history.deletedOrUnknownSource,
                    ambiguousSource:stage.inventory.history.ambiguousSource,
                    withoutUsableProgramId:history.length-[...programs.values()].reduce((sum,p)=>sum+p.count,0)}}:{}),
            ...(completedCycles.length?{completedCycles}:{}),
            ...(inactiveCycles.length?{inactiveCycles}:{}),...(inactivePrograms.length?{inactivePrograms}:{}),...(drafts.length?{drafts}:{}),
            records:matching.slice(offset,offset+limit).map(({ordinal,record})=>({
                ordinal,record:structuredClone(record),replayVerified:false,mayAuthorizeLoad:false})),
            total:matching.length,offset,hasMore:offset+limit<matching.length,referenceOnly:true};
    }catch{return refused('ARCHIVED_HISTORY_READ_FAILED');}
}

// Materialize the exact reviewed executable library into the rewrite
// workspace. This is not production engine authority: the incumbent
// application remains frozen until a separate exclusive routing handoff.
// The archive remains immutable evidence, even after training progresses.
export async function verifyLibraryMaterialization(workspace){
    try{
        const m=workspace?.legacyLibraryMaterialization;
        if(m===undefined)return true;
        const stage=workspace.legacyLibraryStage;
        if(!stage||!await verifyLibraryStageArchive(workspace)||m.schemaVersion!==1||
            !key(m.operationId)||!key(m.approvalFingerprint)||m.stageFingerprint!==stage.integrityFingerprint||
            m.sourceFingerprint!==stage.inventory.rawFingerprint||m.productionActivation!==false||
            !Number.isSafeInteger(m.materializedAtRevision)||m.materializedAtRevision<=stage.stagedAtRevision||
            m.materializedAtRevision>workspace.revision||!Array.isArray(m.plans))return false;
        const {integrityFingerprint,...payload}=m;
        if(await fingerprint(payload)!==integrityFingerprint)return false;
        const expected=stage.batch.results.filter(r=>r.status==='suffix_reviewed');
        if(m.plans.length!==expected.length||new Set(m.plans.map(x=>x.planId)).size!==m.plans.length||
            expected.some(r=>!m.plans.some(x=>x.planId===r.newPlanId&&x.sourceId===r.sourceId&&
                x.kind===r.kind&&x.candidateFingerprint===r.candidateFingerprint&&
                typeof x.initialPlanFingerprint==='string'&&/^[0-9a-f]{64}$/.test(x.initialPlanFingerprint))))return false;
        const selected=stage.inventory.activeSource;
        const selectedId=selected?expected.find(r=>r.sourceId===selected.id&&r.kind===selected.kind)?.newPlanId:null;
        if(m.selectedPlanId!==selectedId)return false;
        // After legitimate edits or deletions the receipt describes the
        // initial library, not a lock on future plan operations.
        if(workspace.revision===m.materializedAtRevision){
            if(workspace.plans.length!==m.plans.length||workspace.activeWorkout)return false;
            for(const x of m.plans){
                const plan=workspace.plans.find(p=>p.id===x.planId);
                if(!plan||await fingerprint(plan)!==x.initialPlanFingerprint)return false;
            }
        }
        return true;
    }catch{return false;}
}
export async function commitReviewedLibraryMaterialization(store,storage,{ownership,baseCatalog,requests,today,
    calendarChoices,review,approval,operationId}={}){
    const refuse=(reason,detail=null)=>({status:'library_materialization_unresolved',reason,detail,mayActivate:false});
    try{
        if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function'||!key(operationId)||
            !ownerReady(ownership)||review?.status!=='library_cutover_continuity_review'||
            approval?.accepted!==true||approval.fingerprint!==review.reviewFingerprint||
            await fingerprint(review.proposal)!==review.reviewFingerprint)
            return refuse('EXACT_LIBRARY_MATERIALIZATION_APPROVAL_REQUIRED');
        ownership.require();
        if(!ownership.writable())return refuse('LEGACY_LIBRARY_OWNERSHIP_REQUIRED');
        const current=await store.read(),prior=current.legacyLibraryMaterialization;
        if(prior!==undefined){
            if(prior.operationId===operationId&&prior.approvalFingerprint===review.reviewFingerprint&&
                await verifyLibraryMaterialization(current))
                return {status:'library_materialization_already_applied',workspace:current,mayActivate:false};
            return refuse('LIBRARY_ALREADY_MATERIALIZED');
        }
        if(!Array.isArray(calendarChoices))return refuse('EXPLICIT_CALENDAR_CHOICES_REQUIRED');
        const fresh=await reviewLibraryCutoverContinuity(current,storage,{ownership,baseCatalog,requests,today,calendarChoices});
        if(fresh.status!=='library_cutover_continuity_review'||fresh.reviewFingerprint!==review.reviewFingerprint)
            return refuse('LIBRARY_MATERIALIZATION_REVIEW_STALE',fresh.reason??null);
        const stage=current.legacyLibraryStage,p=fresh.proposal,plans=structuredClone(p.plans);
        const entries=[];
        for(const r of stage.batch.results.filter(x=>x.status==='suffix_reviewed')){
            const plan=plans.find(x=>x.id===r.newPlanId);
            if(!plan)return refuse('MATERIALIZED_PLAN_MISSING');
            entries.push({kind:r.kind,sourceId:r.sourceId,planId:plan.id,candidateFingerprint:r.candidateFingerprint,
                initialPlanFingerprint:await fingerprint(plan)});
        }
        const payload={schemaVersion:1,operationId,approvalFingerprint:fresh.reviewFingerprint,
            stageFingerprint:stage.integrityFingerprint,sourceFingerprint:stage.inventory.rawFingerprint,
            materializedAtRevision:current.revision+1,selectedPlanId:p.selectedPlanId,
            plans:entries,productionActivation:false};
        const next={...structuredClone(current),revision:current.revision+1,plans,
            legacyLibraryMaterialization:{...payload,integrityFingerprint:await fingerprint(payload)}};
        if(!validateWorkspace(next)||!await verifyLibraryMaterialization(next))
            return refuse('MATERIALIZED_LIBRARY_INVALID');
        const inventory={status:'legacy_library_inventory_ready',packet:stage.inventory,
            inventoryFingerprint:stage.batch.inventoryFingerprint};
        const source=await verifyLegacyLibraryInventory(storage,inventory,{ownership});
        if(source.status!=='legacy_library_inventory_verified'||!ownerReady(ownership)||!equal(stage.archive,rawOf(storage)))
            return refuse('LEGACY_LIBRARY_INVENTORY_STALE');
        if(await store.compareAndSwap({revision:current.revision,fingerprint:p.workspaceFingerprint},next)!==true){
            const latest=await store.read(),m=latest.legacyLibraryMaterialization;
            if(m?.operationId===operationId&&m.approvalFingerprint===fresh.reviewFingerprint&&
                await verifyLibraryMaterialization(latest))
                return {status:'library_materialization_already_applied',workspace:latest,mayActivate:false};
            return refuse('CONCURRENT_LIBRARY_MATERIALIZATION_CHANGE');
        }
        return {status:'library_materialized',workspace:next,mayActivate:false};
    }catch(error){return refuse('LIBRARY_MATERIALIZATION_RESULT_UNKNOWN',String(error?.message??error));}
}

// Build an initial transfer entirely in memory using the same reviewed
// imports and CAS commands as the durable workspace. No partial settings,
// archive or plan write can survive a refused review. This capability is
// not an activation command and deliberately has no database handle.
export async function reviewInitialTransferAssembly(storage,{ownership,baseCatalog,inventoryFingerprint,choices,
    programmingFingerprint,continuityFingerprint,today,sourceCalendars,settings,operationId}={}){
    const refuse=(reason,detail=null)=>({status:'initial_transfer_assembly_unresolved',reason,detail,mayWrite:false,activationBlocked:true});
    try{
        if(!ownerReady(ownership)||!key(operationId)||operationId.length>120||
            !settings||typeof settings!=='object'||Array.isArray(settings)||
            !Object.hasOwn(settings,'gym')||!Object.hasOwn(settings,'profile')||typeof settings.injuries!=='boolean')
            return refuse('EXACT_TRANSFER_SETTINGS_CHOICES_REQUIRED');
        const original=rawOf(storage);
        if(storage.getItem('wpb:engine-authority-v1')!==null)return refuse('ENGINE_AUTHORITY_FENCE_PRESENT');
        const stillCurrent=()=>ownerReady(ownership)&&equal(original,rawOf(storage))&&storage.getItem('wpb:engine-authority-v1')===null;
        const preflight=await reviewInitialTransferContinuity(storage,{ownership,baseCatalog,inventoryFingerprint,choices,
            programmingFingerprint,today,sourceCalendars});
        if(preflight.status!=='initial_transfer_continuity_review')return refuse(preflight.reason,preflight.detail);
        if(preflight.reviewFingerprint!==continuityFingerprint)return refuse('TRANSFER_CONTINUITY_REVIEW_STALE');
        const prepared=await prepareInitialTransferProgramming(storage,{ownership,baseCatalog,inventoryFingerprint,choices});
        if(prepared.status!=='initial_transfer_prepared'||prepared.batch.reviewFingerprint!==programmingFingerprint)
            return refuse('TRANSFER_PROGRAMMING_REVIEW_STALE');
        const {inventory,requests}=prepared;
        const {captureLegacySettings}=await import('./legacy-settings.mjs');
        const {reviewCapturedLegacyGyms,commitCapturedLegacyGyms}=await import('./captured-gym-import.mjs');
        const {reviewCapturedLegacyInjuries,commitCapturedLegacyInjuries}=await import('./captured-injury-import.mjs');
        const {reviewLegacyProfileImport,commitLegacyProfileImport}=await import('./legacy-profile-import.mjs');
        const capture=await captureLegacySettings(storage);
        if(capture.status!=='legacy_settings_captured'||capture.packet.sourceFingerprint!==inventory.packet.rawFingerprint||!stillCurrent())
            return refuse(capture.reason??'LEGACY_SETTINGS_SOURCE_STALE');
        const data=JSON.parse(original.store),hasValue=x=>x!==null&&x!==undefined&&x!=='';
        const hasProfile=['bodyweight','sex','birth','age'].some(k=>hasValue(data[k]))||
            (data.bwLog??[]).length>0||Object.keys(data.measurements??{}).length>0;
        const hasGyms=capture.packet.gyms.length>0,hasInjuries=capture.packet.injuryLog.length>0;
        if((hasGyms?(!settings.gym||typeof settings.gym!=='object'):settings.gym!==null)||
            (hasProfile?(!settings.profile||typeof settings.profile!=='object'):settings.profile!==null)||
            settings.injuries!==hasInjuries)
            return refuse('COMPLETE_SOURCE_SETTINGS_REVIEW_REQUIRED',{hasGyms,hasInjuries,hasProfile});
        let workspace={revision:0,plans:[],history:[],activeWorkout:null};
        const store={
            read:async()=>structuredClone(workspace),
            compareAndSwap:async(expected,next)=>{
                if(!stillCurrent()||expected.revision!==workspace.revision||
                    expected.fingerprint!==await fingerprint(workspace)||next.revision!==workspace.revision+1||
                    !validateWorkspace(next)||!stillCurrent())return false;
                workspace=structuredClone(next);return true;
            }
        };
        const approve=review=>({accepted:true,fingerprint:review.approvalFingerprint??review.reviewFingerprint});
        if(hasGyms){
            const request={...structuredClone(settings.gym),operationId:operationId+':gym',expectedWorkspaceRevision:workspace.revision};
            const review=await reviewCapturedLegacyGyms(workspace,storage,ownership,capture,request);
            if(review.status!=='captured_gym_import_review')return refuse(review.reason??'GYM_SETTINGS_UNRESOLVED',review.detail);
            const applied=await commitCapturedLegacyGyms(store,storage,ownership,{capture,request,review,approval:approve(review)});
            if(applied.status!=='legacy_gym_import_ready')return refuse(applied.reason??'GYM_SETTINGS_UNRESOLVED');
        }
        if(hasInjuries){
            const id=operationId+':injuries',review=await reviewCapturedLegacyInjuries(workspace,storage,ownership,capture,id);
            if(review.status!=='captured_injury_import_review')return refuse(review.reason??'INJURY_SETTINGS_UNRESOLVED',review.detail);
            const applied=await commitCapturedLegacyInjuries(store,storage,ownership,{capture,operationId:id,review,approval:approve(review)});
            if(applied.status!=='legacy_injury_import_ready')return refuse(applied.reason??'INJURY_SETTINGS_UNRESOLVED');
        }
        if(hasProfile){
            const request={...structuredClone(settings.profile),operationId:operationId+':profile',expectedWorkspaceRevision:workspace.revision};
            const review=await reviewLegacyProfileImport(workspace,storage,ownership,capture,request);
            if(review.status!=='legacy_profile_import_review')return refuse(review.reason??'PROFILE_SETTINGS_UNRESOLVED',review.detail);
            const applied=await commitLegacyProfileImport(store,storage,ownership,{capture,request,review,approval:approve(review)});
            if(applied.status!=='legacy_profile_imported')return refuse(applied.reason??'PROFILE_SETTINGS_UNRESOLVED');
        }
        const stage=await reviewLibraryStage(workspace,storage,{ownership,inventory,baseCatalog,requests});
        if(stage.status!=='library_stage_review')return refuse(stage.reason??'LIBRARY_STAGE_UNRESOLVED');
        const staged=await commitLibraryStage(store,storage,{ownership,inventory,baseCatalog,requests,review:stage,
            approval:approve(stage),operationId:operationId+':stage'});
        if(staged.status!=='library_stage_committed')return refuse(staged.reason??'LIBRARY_STAGE_UNRESOLVED');
        const calendarChoices=requests.filter(q=>!archiveOnlyDisposition(q)).map(q=>{
            const c=sourceCalendars.find(x=>x.kind===q.kind&&x.sourceId===q.sourceId);
            return {planId:q.newPlanId,mode:c.mode,...(c.mode==='strict'?{anchorDate:c.anchorDate}:{})};
        });
        const continuity=await reviewLibraryCutoverContinuity(workspace,storage,{ownership,baseCatalog,requests,today,calendarChoices});
        if(continuity.status!=='library_cutover_continuity_review'||
            !equal(continuity.proposal.sources,preflight.sources)||continuity.proposal.selectedPlanId!==preflight.selectedPlanId)
            return refuse(continuity.reason??'TRANSFER_CONTINUITY_REVIEW_STALE');
        const materialized=await commitReviewedLibraryMaterialization(store,storage,{ownership,baseCatalog,requests,today,calendarChoices,
            review:continuity,approval:approve(continuity),operationId:operationId+':materialize'});
        if(materialized.status!=='library_materialized'||!await verifyLibraryMaterialization(workspace)||!stillCurrent())
            return refuse(materialized.reason??'TRANSFER_ASSEMBLY_UNRESOLVED');
        const proposal={schemaVersion:1,operationId,inventoryFingerprint,programmingFingerprint,continuityFingerprint,
            sourceFingerprint:inventory.packet.rawFingerprint,workspaceFingerprint:await fingerprint(workspace),
            workspaceRevision:workspace.revision,materializationFingerprint:workspace.legacyLibraryMaterialization.integrityFingerprint,
            settings:{gym:hasGyms,injuries:hasInjuries,profile:hasProfile},selectedPlanId:preflight.selectedPlanId,
            planCount:workspace.plans.length,archivedHistoryCount:inventory.packet.history.total,activationBlocked:true};
        const approvalFingerprint=await fingerprint(proposal);
        if(!stillCurrent())return refuse('LEGACY_LIBRARY_INVENTORY_STALE');
        return {status:'initial_transfer_assembly_review',proposal,approvalFingerprint,workspace:structuredClone(workspace),
            mayWrite:false,activationBlocked:true};
    }catch(error){return refuse('TRANSFER_ASSEMBLY_FAILED',String(error?.message??error));}
}

// A receipt records the exact initial assembly approval, separate from
// subsequent training history. Before first authority or discard, the
// entire original assembled workspace must still match it byte-for-byte
// in canonical representation. An activated workspace cannot be discarded.
export async function verifyInitialTransferAssemblyReceipt(workspace){
    try{
        const r=workspace?.initialTransferAssembly;
        if(r===undefined)return true;
        const {approvalFingerprint,proposal}=r??{};
        if(!proposal||proposal.schemaVersion!==1||!key(proposal.operationId)||
            proposal.activationBlocked!==true||await fingerprint(proposal)!==approvalFingerprint||
            proposal.workspaceRevision!==workspace.legacyLibraryMaterialization?.materializedAtRevision||
            proposal.materializationFingerprint!==workspace.legacyLibraryMaterialization?.integrityFingerprint||
            proposal.sourceFingerprint!==workspace.legacyLibraryStage?.inventory?.rawFingerprint||
            proposal.selectedPlanId!==workspace.legacyLibraryMaterialization?.selectedPlanId||
            proposal.planCount!==workspace.legacyLibraryMaterialization?.plans.length||
            proposal.archivedHistoryCount!==workspace.legacyLibraryStage?.inventory?.history.total||
            !Number.isSafeInteger(workspace.revision)||workspace.revision<proposal.workspaceRevision||
            !await verifyLibraryMaterialization(workspace))return false;
        if(workspace.revision===proposal.workspaceRevision){
            const {initialTransferAssembly,...assembled}=workspace;
            if(await fingerprint(assembled)!==proposal.workspaceFingerprint||
                workspace.engineAuthority!==undefined||workspace.activeWorkout||
                (workspace.finishedWorkouts??[]).length||(workspace.coachingReceipts??[]).length)
                return false;
        }
        return true;
    }catch{return false;}
}
export async function reviewSavedInitialTransfer(workspace,storage,ownership){
    const refuse=reason=>({status:'saved_initial_transfer_unresolved',reason,mayWrite:false,mayActivate:false});
    try{
        if(!ownerReady(ownership)||storage.getItem('wpb:engine-authority-v1')!==null)
            return refuse('INACTIVE_TRANSFER_LEASE_REQUIRED');
        const r=workspace?.initialTransferAssembly;
        if(!r||workspace.engineAuthority!==undefined||workspace.revision!==r.proposal?.workspaceRevision||
            !await verifyInitialTransferAssemblyReceipt(workspace))
            return refuse('EXACT_INACTIVE_INITIAL_TRANSFER_REQUIRED');
        const source=rawOf(storage),sourceMatches=equal(source,workspace.legacyLibraryStage.archive);
        const proposal={schemaVersion:1,operationId:r.proposal.operationId,assemblyApprovalFingerprint:r.approvalFingerprint,
            workspaceRevision:workspace.revision,workspaceFingerprint:await fingerprint(workspace),
            sourceFingerprint:await fingerprint(source),sourceMatches,planCount:r.proposal.planCount,
            archivedHistoryCount:r.proposal.archivedHistoryCount,selectedPlanId:r.proposal.selectedPlanId,
            settings:structuredClone(r.proposal.settings),mayActivate:false};
        const reviewFingerprint=await fingerprint(proposal);
        if(!ownerReady(ownership)||storage.getItem('wpb:engine-authority-v1')!==null||!equal(source,rawOf(storage)))
            return refuse('INACTIVE_TRANSFER_REVIEW_STALE');
        return {status:'saved_initial_transfer_review',proposal,reviewFingerprint,mayWrite:false,mayActivate:false};
    }catch{return refuse('INACTIVE_TRANSFER_REVIEW_FAILED');}
}
