import {parseStoredData,nextSessionCursor,endlessWaveBoundary,captureShellVolumeSnapshot,queueAutoCoachNextRoundSettings} from '../modules/engine-api.js';
import {reviewLegacyLibraryInventory} from './legacy-app-source.mjs';
import {captureLegacyProgram,captureLegacyCycle} from './legacy-capture.mjs';
import {deriveLegacyMigrationContract} from './legacy-migration-contract.mjs';
import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
import {reviewLegacyContinuous,validContinuous} from './continuous-policy.mjs';
import {deriveProductiveRenewalConstraints,deriveBrowserRenewalInputs} from './browser-renewal-inputs.mjs';
import {reviewContinuousRenewal} from './continuous-renewal.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {executablePredecessor} from './catalog-contract.mjs';
import {resolveExactCatalogRevision} from './catalog-revision.mjs';
import {fingerprint,validateWorkspace} from './plan-operations.mjs';
import {reviewAutoCoachQueuedRequest,reviewAutoCoachUnchangedRequest} from '../modules/next-engine/cycle-runtime-adapter.js';
import {reviewQueuedRenewalIntent,reviewQueuedRoundBoundary} from './legacy-queued-renewal.mjs';
import {BUILDER_SPLITS,builderDays} from './browser-builder-choices.mjs';
import {coachPhaseOptions} from './coach-phase.mjs';
const fail=(reason,detail=null)=>({status:'legacy_continuous_transfer_unresolved',reason,detail,activationBlocked:true,mayWrite:false});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const rawOf=storage=>({store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')});
const owned=o=>typeof o?.require==='function'&&typeof o?.writable==='function'&&o.writable();
const key=x=>typeof x==='string'&&x.length>0&&x.length<=80;

// Validate a queued edit with the actual source adapter. Preserve invalid
// or noncanonical archived settings verbatim for review; they are not
// permission to invent a replacement, even when the current round is sound.
async function reviewSourceQueue(cycle,baseCatalog){
    const pending=cycle.nextEngineCycle.pendingPreferences;
    if(pending===undefined)return {status:'no_queued_preferences',mayApply:false};
    try{
        if(!pending||typeof pending!=='object'||Array.isArray(pending))throw Error('INVALID_QUEUED_PREFERENCES');
        const before=await fingerprint(cycle);
        const reviewed=queueAutoCoachNextRoundSettings(cycle,structuredClone(pending),baseCatalog);
        if(await fingerprint(cycle)!==before)throw Error('SOURCE_QUEUE_CHANGED');
        if(await fingerprint(reviewed.nextEngineCycle.pendingPreferences)!==await fingerprint(pending))
            return {status:'queued_preferences_unresolved',reason:'SOURCE_QUEUE_NORMALIZATION_REQUIRES_REVIEW',mayApply:false};
        const {pendingPreferences:oldQueue,...oldSnapshot}=cycle.nextEngineCycle;
        const {pendingPreferences:newQueue,...newSnapshot}=reviewed.nextEngineCycle;
        if(await fingerprint({...cycle,nextEngineCycle:oldSnapshot})!==await fingerprint({...reviewed,nextEngineCycle:newSnapshot}))
            return {status:'queued_preferences_unresolved',reason:'SOURCE_QUEUE_CHANGED_CURRENT_ROUND',mayApply:false};
        return {status:'source_queue_validated',sourceQueueFingerprint:await fingerprint(pending),
            effectiveBoundary:'next_round_only',mayApply:false};
    }catch(error){return {status:'queued_preferences_unresolved',reason:error?.code??'SOURCE_QUEUE_VALIDATION_FAILED',mayApply:false};}
}

// Deliberately independent from ordinary library staging: a continuous
// candidate still requires verified renewal/queued-setting translation
// before it can become a materialized workspace. Read-only rehearsal.
export async function reviewLegacyContinuousTransfer(storage,{ownership,baseCatalog,inventoryFingerprint,
    kind,sourceId,configuration,newPlanId,targetPolicyVersion,engineRirResolution,includeWarmups,
    currentWeekMode,currentWeekTimeZone,manualRirMode,effortProfileMode,techniqueMigrationMode,advancedProgressionMode,repRangeMigrationMode,pairTransitionSeconds,pairMigrationMode,queuedRenewalChoices,includeQueuedTranslationOptions=false}={}){
    try{
        if(!owned(ownership)||!Array.isArray(baseCatalog)||!key(newPlanId)||!key(targetPolicyVersion)||
            !['program','cycle'].includes(kind)||!['lower','upper','exact_only'].includes(engineRirResolution)||
            !['include_unstarted','include_remaining'].includes(currentWeekMode)||typeof includeWarmups!=='boolean'||
            (pairMigrationMode!==undefined&&pairMigrationMode!=='reviewed_sequential'))
            return fail('EXACT_CONTINUOUS_TRANSFER_INTENT_REQUIRED');
        ownership.require();
        const raw=rawOf(storage);
        const inventory=await reviewLegacyLibraryInventory(storage,{ownership});
        if(inventory.status!=='legacy_library_inventory_ready'||inventory.inventoryFingerprint!==inventoryFingerprint||
            await fingerprint(raw)!==inventory.packet?.rawFingerprint)
            return fail('CONTINUOUS_TRANSFER_SOURCE_STALE');
        if(inventory.packet.blockers.some(b=>['ACTIVE_LEGACY_WORKOUT_REQUIRES_RESOLUTION','LEGACY_UNSAVED_PROGRAM_DRAFTS'].includes(b.reason)))
            return fail('CONTINUOUS_TRANSFER_HAS_UNRESOLVED_ACTIVITY');
        const parsed=parseStoredData(raw.store),source=inventory.packet.sources.find(s=>s.kind===kind&&s.id===sourceId);
        if(!source)return fail('CONTINUOUS_SOURCE_REQUIRED');
        // Custom definition overlays need the complete catalog adapter;
        // never discard them to make a continuous rehearsal pass.
        if((parsed.custom??[]).length)return fail('CONTINUOUS_CUSTOM_CATALOG_REVIEW_REQUIRED');
        let original,active,input,capture,mode,boundary,queuedPreferences=null,queuedPreferenceReview={status:'no_queued_preferences',mayApply:false};
        const sourceHistory=parsed.history.filter(h=>source.programIds.includes(h.programId));
        if(kind==='cycle'){
            original=parsed.cycles.find(c=>c.id===sourceId);
            const snap=original?.nextEngineCycle,coach=snap?.autoCoach;
            if(!original||original.onComplete!=='loop'||coach?.version!==1||!Number.isSafeInteger(coach.round)||coach.round<1||
                !['hypertrophy','strength','both'].includes(coach.goal)||!snap.baseConfig||!snap.baseRequest||
                original.done||source.issues.some(x=>x!=='AUTO_COACH_CONTINUATION_REQUIRES_REVIEW'))
                return fail('EXACT_ACTIVE_AUTO_COACH_ROUND_REQUIRED');
            mode='auto_coach';
            const programs=parsed.saved.filter(p=>source.programIds.includes(p.id));
            active=programs.find(p=>p.id===original.blockIds[original.activeBlock]);
            if(!active)return fail('CONTINUOUS_ACTIVE_PROGRAM_UNRESOLVED');
            input={cycle:original,programs,legacyExercises:baseCatalog,history:parsed.history,issuedSessions:[]};
            capture=await captureLegacyCycle(input);
            queuedPreferences=snap.pendingPreferences===undefined?null:structuredClone(snap.pendingPreferences);
            queuedPreferenceReview=await reviewSourceQueue(original,baseCatalog);
            boundary={kind:'auto_coach_round',round:coach.round,goal:coach.goal,splitPreference:coach.splitPreference??null,
                originalCycleId:original.id,continuedFrom:original.continuedFrom??null,activeBlock:original.activeBlock,
                plannedBlocks:structuredClone(snap.plannedBlocks??[]),recoveryInsertions:snap.recoveryInsertions??0,
                baseConfig:structuredClone(snap.baseConfig),baseRequest:structuredClone(snap.baseRequest)};
        }else{
            original=parsed.saved.find(p=>p.id===sourceId);
            if(!original||original.config?.endless!==true||original.config.deload!==true||original.cycleId||
                original.engineSource!=='pursuit-next'||!original.nextEngine?.request||
                source.issues.some(x=>!['PROGRAM_ENGINE_OR_CONTINUOUS_MODE_REQUIRES_REVIEW','ENDLESS_WAVE_CONTINUATION_REQUIRES_REVIEW'].includes(x))||
                (original.skips??[]).length||currentWeekMode!=='include_unstarted')
                return fail('EXACT_ENDLESS_WAVE_REVIEW_REQUIRED');
            mode='endless';active=original;
            const wave=sourceHistory.length?endlessWaveBoundary(original,parsed.history):null;
            if(sourceHistory.length&&!wave)return fail('ENDLESS_RECOVERY_ROTATION_NOT_VERIFIED');
            // A finite projection is solely an audited description of the
            // next exact saved wave. Original chronological history stays
            // outside that projection; do not convert it into new receipts.
            const projected=structuredClone(original);projected.config.endless=false;
            const total=original.config.weeks+1;
            for(let i=1;i<=total;i++)
                if(!equal(captureShellVolumeSnapshot(original,i,baseCatalog),captureShellVolumeSnapshot(projected,i,baseCatalog)))
                    return fail('ENDLESS_WAVE_PROJECTION_CHANGED',i);
            input={program:projected,legacyExercises:baseCatalog,history:parsed.history.filter(h=>h.programId!==sourceId),issuedSessions:[]};
            capture=await captureLegacyProgram(input);
            boundary={kind:wave?'verified_recovery_rotation':'unstarted_wave',historyKeys:wave?.historyKeys??[],
                nextDayId:wave?.nextDayId??original.days[0]?.id};
        }
        if(!['legacy_capture_ready','legacy_cycle_capture_ready'].includes(capture.status))
            return fail('CONTINUOUS_CAPTURE_UNRESOLVED',capture.reason);
        const cursor=nextSessionCursor(active,parsed.history);
        if(!Number.isSafeInteger(cursor.weekIndex)||cursor.weekIndex<1||!active.days[cursor.dayIndex]||
            currentWeekMode==='include_unstarted'&&cursor.dayIndex!==0||
            mode==='endless'&&(cursor.weekIndex!==1||active.days[cursor.dayIndex].id!==boundary.nextDayId))
            return fail('CONTINUOUS_CURSOR_UNRESOLVED');
        const mapping=reviewLegacyContinuous({legacyContinuousMode:mode},{configuration});
        if(mapping.status!=='continuous_migration_ready')return fail(mapping.reason);
        const programs=kind==='cycle'?input.programs:[input.program];
        const split=active.config.split;
        const request={currentWeekIndex:cursor.weekIndex,currentWeekMode,
            ...(currentWeekTimeZone!==undefined?{currentWeekTimeZone}:{}),newPlanId,targetPolicyVersion,engineRirResolution,
            ...(manualRirMode!==undefined?{manualRirMode}:{}),...(effortProfileMode!==undefined?{effortProfileMode}:{}),
            ...(techniqueMigrationMode!==undefined?{techniqueMigrationMode}:{}),...(advancedProgressionMode!==undefined?{advancedProgressionMode}:{}),...(repRangeMigrationMode!==undefined?{repRangeMigrationMode}:{}),...(pairTransitionSeconds!==undefined?{pairTransitionSeconds}:{}),
            ...(pairMigrationMode!==undefined?{pairMigrationMode}:{}),
            preferences:{name:original.name??original.config?.name??sourceId,
                ...(programs.every(p=>p.config.split===split)?{split}:{}),includeWarmups,
                allowSupersets:programs.every(p=>p.nextEngine.request.restrictions.allowSupersets===true&&!p.config.noSupersets)}};
        const derived=await deriveLegacyMigrationContract(capture,input,request);
        if(derived.status!=='legacy_contract_ready')return fail(derived.reason,derived.detail);
        const candidate=await reviewLegacyMigrationCandidate(capture,input,derived.contract);
        if(candidate.status!=='legacy_candidate_review')return fail(candidate.reason,candidate.detail);
        const plan={...candidate.proposal.plan,kind:'continuous',legacyContinuousMode:mode,continuous:structuredClone(mapping.configuration)};
        if(!validateWorkspace({revision:0,plans:[plan]}))return fail('CONTINUOUS_CANDIDATE_INVALID');
        // Future baseline preview only: use the same constraint extraction
        // as ordinary renewal, without fabricating completed weeks or a
        // construction recipe. A final peak is not the next productive
        // dose baseline; preserve the last non-taper productive week.
        const productive=plan.weeks.findLast(w=>!['recovery','peak'].includes(w.phase));
        let renewalConstraintReview={status:'renewal_baseline_unresolved',reason:'PRODUCTIVE_SOURCE_WEEK_REQUIRED',mayApply:false};
        if(productive){
            const catalog=derived.contract.catalog,bounds=productive.audit.ledgers.map(r=>({id:r.id,min:r.min,preferred:r.preferred,max:r.max,weight:1}));
            const actual=executablePredecessor(productive,catalog,bounds.map(r=>r.id));
            const constraints=deriveProductiveRenewalConstraints(productive,catalog,bounds);
            if(actual.status==='predecessor_ready'&&constraints.status==='productive_renewal_constraints_ready'&&
                actual.predecessor.workingSets===productive.audit.workingSets&&
                actual.predecessor.ledger.every(r=>r.actual===productive.audit.ledgers.find(a=>a.id===r.id)?.actual)){
                const {catalog:unusedCatalog,...common}=constraints.common;
                renewalConstraintReview={status:'renewal_baseline_review',schemaVersion:1,productiveWeekId:productive.id,
                    phase:productive.phase,workingSets:actual.predecessor.workingSets,sourceDose:actual.predecessor.ledger,
                    catalogFingerprint:await fingerprint(catalog),sourceWeekFingerprint:await fingerprint(productive),
                    constraints:common,visits:constraints.visits,protectedSlotIds:[...productive.protectedSlotIds],
                    originalSwapPolicy:structuredClone(productive.constructionLimits.swapPolicy),
                    previewOnly:true,completedBoundaryVerified:false,mayApply:false};
            }else renewalConstraintReview={status:'renewal_baseline_unresolved',reason:constraints.reason??actual.reason??'PRODUCTIVE_DOSE_AUDIT_MISMATCH',mayApply:false};
        }
        let queuedRenewalReview=null;
        const unchangedSource=mode==='auto_coach'&&queuedPreferences===null?reviewAutoCoachUnchangedRequest(original):null;
        const unchangedRenewal=unchangedSource?{settings:structuredClone(unchangedSource.settings),
            sourceFingerprint:await fingerprint(unchangedSource.settings),requestFingerprint:await fingerprint(unchangedSource.request)}:null;
        const renewalSource=unchangedSource??(queuedPreferenceReview.status==='source_queue_validated'?reviewAutoCoachQueuedRequest(original,baseCatalog):null);
        const renewalSourceFingerprint=unchangedRenewal?.sourceFingerprint??queuedPreferenceReview.sourceQueueFingerprint;
        if(queuedRenewalChoices!==undefined){
            if(mode!=='auto_coach'||!renewalSource)return fail('VALIDATED_SOURCE_QUEUE_REQUIRED');
            if(!equal(renewalSource.settings,unchangedRenewal?.settings??queuedPreferences))return fail('CONTINUOUS_QUEUE_TRANSLATION_SOURCE_MISMATCH');
            // The verified migrated terminal and productive weeks own day
            // identity. Only reuse IDs when both agree with the requested
            // ordered topology. Otherwise ordinary split consent is required.
            const topology=builderDays(queuedRenewalChoices.split,renewalSource.settings.days);
            const identity=w=>w?.sessions.map(s=>({dayId:s.dayId,intent:s.intent}));
            const last=identity(plan.weeks.at(-1)),prior=identity(productive);
            const unchangedDayIdentity=equal(last,prior)&&last?.length===topology.length&&
                last.every((d,i)=>d.intent===topology[i].intent)?last:undefined;
            queuedRenewalReview=await reviewQueuedRenewalIntent({source:renewalSource,choices:queuedRenewalChoices,catalog:derived.contract.catalog,
                sourceQueueFingerprint:renewalSourceFingerprint,configuration:mapping.configuration,unchangedDayIdentity});
        }
        const proposal={schemaVersion:1,sourceId,kind,mode,rawFingerprint:inventory.packet.rawFingerprint,inventoryFingerprint,
            sourceFingerprint:await fingerprint(original),historyFingerprint:await fingerprint(sourceHistory),archivedHistoryCount:sourceHistory.length,
            boundary,queuedPreferences,queuedPreferenceReview,renewalConstraintReview,...(unchangedRenewal?{unchangedRenewal}:{}),...(queuedRenewalReview?{queuedRenewalReview}:{}),cursor:{programId:active.id,weekIndex:cursor.weekIndex,dayId:active.days[cursor.dayIndex].id},
            reviewedCandidateFingerprint:candidate.approvalFingerprint,plan,mapping:candidate.proposal.mapping,
            representationChanges:candidate.proposal.representationChanges,
            renewalRequirements:['REVIEWED_CONTINUOUS_CONSTRUCTION_RECIPE_REQUIRED',
                ...(renewalConstraintReview.status!=='renewal_baseline_review'?['PRODUCTIVE_SOURCE_CONSTRAINT_REVIEW_REQUIRED']:[]),
                ...(queuedPreferenceReview.status==='queued_preferences_unresolved'?['QUEUED_SOURCE_PREFERENCES_REVIEW_REQUIRED']:[]),
                ...(mode==='auto_coach'?(queuedRenewalReview?.status==='queued_renewal_review'?['QUEUED_RENEWAL_BOUNDARY_CONSENT_REQUIRED']:['QUEUED_COACH_PREFERENCES_TRANSLATION_REQUIRED']):[]),
                'CONTINUOUS_RENEWAL_AND_COLD_START_ACCEPTANCE_REQUIRED'],
            activationBlocked:true,mayWrite:false};
        const reviewFingerprint=await fingerprint(proposal);
        // Presentation-only choices from the same source adapter and reviewed
        // catalog. They do not enter the candidate fingerprint or grant authority.
        let queuedTranslationOptions;
        if(includeQueuedTranslationOptions&&mode==='auto_coach'&&renewalSource){
            const source=renewalSource,r=source.request;
            if(!equal(source.settings,unchangedRenewal?.settings??queuedPreferences))return fail('CONTINUOUS_QUEUE_TRANSLATION_SOURCE_MISMATCH');
            const goal={both:'powerbuilding',strength:'strength',hypertrophy:'hypertrophy'}[source.settings.goal];
            const excluded=new Set(r.preferences.avoidedExercises??[]);
            const phases=(coachPhaseOptions().find(p=>p.goal===goal)?.phases??[]).map(p=>({...p,minWeeks:p.phase==='peak'?Math.max(2,p.minWeeks):p.minWeeks}));
            const splits=Object.entries(BUILDER_SPLITS).filter(([id,counts])=>counts.includes(source.settings.days)&&
                (source.settings.split==='auto'||id===source.settings.split)).map(([id])=>id);
            // Standard legacy volume does not distinguish balanced and high
            // volume. Leave that and unrepresented strength/placement
            // choices unresolved. Never invent a new phase duration.
            const defaults={...(source.settings.split!=='auto'&&splits.includes(source.settings.split)?{split:source.settings.split}:{}),
                ...(r.preferences.volumeApproach==='minimalist'?{volumeApproach:'minimalist'}:{})};
            const savedBlocks=boundary.plannedBlocks;
            if(unchangedRenewal&&Array.isArray(savedBlocks)&&savedBlocks.length===phases.length&&
                phases.length>0&&phases.every((p,i)=>savedBlocks[i]?.phase===p.phase&&Number.isSafeInteger(savedBlocks[i].weeks)&&
                    savedBlocks[i].weeks>=p.minWeeks&&savedBlocks[i].weeks<=p.maxWeeks))
                defaults.phaseWeeks=Object.fromEntries(phases.map((p,i)=>[p.phase,savedBlocks[i].weeks]));
            queuedTranslationOptions={...(unchangedRenewal?{unchanged:true}:{}),goal,days:source.settings.days,sourceSplit:source.settings.split,defaults,
                splits,phases,
                lifts:Object.entries(r.goal.liftPriorities??{}).filter(([,v])=>v!=='maintenance').map(([lift])=>({
                    lift,frequency:r.goal.liftFrequency?.[lift]??null,variant:r.preferences.preferredStrengthVariants?.[lift]??null,
                    exercises:derived.contract.catalog.filter(e=>!excluded.has(e.id)&&e.liftSpecificity?.[lift]>.45).map(e=>({id:e.id,name:e.name??e.id}))
                }))};
        }
        if(!owned(ownership)||!equal(raw,rawOf(storage)))return fail('CONTINUOUS_TRANSFER_SOURCE_STALE');
        return {status:'legacy_continuous_transfer_review',proposal,reviewFingerprint,activationBlocked:true,mayWrite:false,
            ...(queuedTranslationOptions?{queuedTranslationOptions}:{})};
    }catch(error){return fail('CONTINUOUS_TRANSFER_REVIEW_FAILED',String(error?.message??error));}
}

// First real renewal of a materialized source rehearsal. Verify the
// immutable original candidate and actual completed boundary; use the
// ordinary coaching/receipt/clock/permission owner for the proposal.
// A queued round is deliberately not consumed by this restoration path.
export async function reviewMaterializedLegacyContinuousRenewal(workspace,{planId,expectedWorkspaceRevision,asOf,blockId}={},catalog){
    try{
        if(workspace?.revision!==expectedWorkspaceRevision||workspace.activeWorkout||!key(blockId)||!Array.isArray(catalog))
            return fail('EXACT_CONTINUOUS_REHEARSAL_RENEWAL_REQUIRED');
        const {verifyLibraryMaterialization}=await import('./legacy-library-stage.mjs');
        if(!workspace.legacyLibraryMaterialization||!await verifyLibraryMaterialization(workspace))
            return fail('VERIFIED_CONTINUOUS_REHEARSAL_REQUIRED');
        const plan=workspace.plans.find(p=>p.id===planId),record=workspace.legacyLibraryStage.batch.results.find(r=>r.continuousRehearsal===true&&r.newPlanId===planId);
        const marker=plan?.legacyContinuousRehearsal,candidate=record?.candidate;
        const history=plan?planWeekHistory(plan):[];
        if(!marker||!candidate||marker.activationBlocked!==true||marker.candidateFingerprint!==record.candidateFingerprint||
            marker.rawFingerprint!==candidate.rawFingerprint||!equal(plan.continuous,candidate.plan.continuous)||
            !equal(plan.preferences,candidate.plan.preferences)||history.length<candidate.plan.weeks.length||
            history.some(w=>w.status!=='completed')||
            history.slice(0,candidate.plan.weeks.length).some((w,i)=>!equal({...w,status:'planned'},{...candidate.plan.weeks[i],status:'planned'})))
            return fail('EXACT_COMPLETED_CONTINUOUS_SOURCE_BOUNDARY_REQUIRED');
        if(candidate.queuedPreferences!==null)return fail('QUEUED_RENEWAL_BOUNDARY_CONSENT_REQUIRED',candidate.queuedRenewalReview);
        if(candidate.mode!=='endless')return fail('AUTO_COACH_PHASE_STRATEGY_TRANSLATION_REQUIRED');
        const baseline=candidate.renewalConstraintReview;
        catalog=await resolveExactCatalogRevision(catalog,baseline.catalogFingerprint,fingerprint);
        if(!catalog)return fail('SOURCE_PRODUCTIVE_RESTORATION_BASELINE_REQUIRED');
        if(history.length>candidate.plan.weeks.length){
            const first=history[candidate.plan.weeks.length];
            if(first.coachRecoveryDecision?.action!=='review_productive_restoration'||
                first.coachRecoveryDecision.sourceWeekId!==candidate.plan.weeks.at(-1).id)
                return fail('EXACT_FIRST_RESTORATION_REQUIRED');
            const productive=history.findLast(w=>w.phase!=='recovery');
            if(!productive||productive.audit?.status!=='pass')return fail('PRODUCTIVE_DOSE_AUDIT_REQUIRED');
            const bounds=productive.audit.ledgers.map(t=>({id:t.id,min:t.min,preferred:t.preferred,max:t.max,weight:1}));
            const inputs=await deriveBrowserRenewalInputs(plan,catalog,blockId,{verifiedLegacyProductiveBounds:bounds});
            if(inputs.status!=='renewal_inputs_ready')return inputs;
            const renewal=await reviewContinuousRenewal(workspace,{planId,expectedWorkspaceRevision,expectedPlanRevision:plan.revision,
                asOf,targetPolicyVersion:plan.policyVersion,...inputs});
            return renewal.status==='renewal_review_ready'?{...renewal,legacySourceRehearsal:true,activationBlocked:true,mayAutoApply:false}:renewal;
        }
        const productive=plan.weeks.at(-2),exit=plan.weeks.at(-1);
        if(exit.phase!=='recovery'||productive?.id!==baseline.productiveWeekId||baseline.catalogFingerprint!==await fingerprint(catalog))
            return fail('SOURCE_PRODUCTIVE_RESTORATION_BASELINE_REQUIRED');
        const bounds=productive.audit.ledgers.map(r=>({id:r.id,min:r.min,preferred:r.preferred,max:r.max,weight:1}));
        const derived=deriveProductiveRenewalConstraints(productive,catalog,bounds);
        if(derived.status!=='productive_renewal_constraints_ready')return fail(derived.reason);
        const renewal=await reviewContinuousRenewal(workspace,{planId,expectedWorkspaceRevision,expectedPlanRevision:plan.revision,
            asOf,targetPolicyVersion:plan.policyVersion,restorationConstraints:{...derived.common,blockId,weeks:1}});
        if(renewal.status!=='renewal_review_ready')return renewal;
        return {...renewal,legacySourceRehearsal:true,activationBlocked:true,mayAutoApply:false};
    }catch(error){return fail('CONTINUOUS_REHEARSAL_RENEWAL_FAILED',String(error?.message??error));}
}

// Rebuild the original source and queue on every review. The completed
// boundary preview never writes either store or grants transfer authority.
export async function reviewLegacyQueuedContinuousBoundary(storage,options,workspace,{expectedWorkspaceRevision,asOf,userDirectedChanges}={}){
    const candidate=await reviewLegacyContinuousTransfer(storage,options);
    if(candidate.status!=='legacy_continuous_transfer_review')return candidate;
    return reviewQueuedRoundBoundary({candidate:candidate.proposal,workspace,expectedWorkspaceRevision,asOf,userDirectedChanges});
}

// Presentation-only source review under the same inventory epoch and
// ownership lease. This never resolves the complete-library gate, creates
// a replacement workspace, consumes a queue, or exposes raw archive bytes.
export async function reviewInitialContinuousSource(storage,{ownership,baseCatalog,inventoryFingerprint,kind,sourceId,
    configuration,currentWeekMode,currentWeekTimeZone,engineRirResolution,includeWarmups,
    manualRirMode,effortProfileMode,techniqueMigrationMode,advancedProgressionMode,repRangeMigrationMode,pairTransitionSeconds,pairMigrationMode,queuedRenewalChoices}={}){
    try{
        const inventory=await reviewLegacyLibraryInventory(storage,{ownership});
        if(inventory.status!=='legacy_library_inventory_ready')return inventory;
        if(inventory.inventoryFingerprint!==inventoryFingerprint)return fail('CONTINUOUS_TRANSFER_SOURCE_STALE');
        const source=inventory.packet.sources.find(s=>s.kind===kind&&s.id===sourceId);
        if(!source||!validContinuous(configuration)||
            !source.issues.some(i=>['AUTO_COACH_CONTINUATION_REQUIRES_REVIEW','ENDLESS_WAVE_CONTINUATION_REQUIRES_REVIEW'].includes(i)))
            return fail('EXACT_CONTINUOUS_SOURCE_REVIEW_REQUIRED');
        const reviewed=await reviewLegacyContinuousTransfer(storage,{ownership,baseCatalog,inventoryFingerprint,kind,sourceId,
            configuration,currentWeekMode,currentWeekTimeZone,engineRirResolution,includeWarmups,manualRirMode,effortProfileMode,
            techniqueMigrationMode,advancedProgressionMode,repRangeMigrationMode,pairTransitionSeconds,pairMigrationMode,queuedRenewalChoices,includeQueuedTranslationOptions:true,newPlanId:'review-'+(await fingerprint([kind,sourceId])).slice(0,24),
            targetPolicyVersion:'rewrite-v1'});
        if(reviewed.status!=='legacy_continuous_transfer_review')return reviewed;
        const q=reviewed.proposal,baseline=q.renewalConstraintReview;
        return {status:'initial_continuous_source_review',inventoryFingerprint,reviewFingerprint:reviewed.reviewFingerprint,
            kind,sourceId,mode:q.mode,sourceIssues:[...source.issues],configuration:structuredClone(q.plan.continuous),
            cursor:structuredClone(q.cursor),archivedHistoryCount:q.archivedHistoryCount,
            boundary:{kind:q.boundary.kind,...(q.mode==='auto_coach'?{round:q.boundary.round,goal:q.boundary.goal}: {})},
            weeks:q.plan.weeks.map(w=>({absoluteWeek:w.absoluteWeek,phase:w.phase,workingSets:w.audit.workingSets,
                sessions:w.sessions.length,minutes:Math.round(w.audit.days.reduce((n,d)=>n+d.seconds,0)/60)})),
            productiveBaseline:{status:baseline.status,workingSets:baseline.workingSets??null,phase:baseline.phase??null,reason:baseline.reason??null},
            queuedPreferenceReview:structuredClone(q.queuedPreferenceReview),
            queuedPreferences:q.queuedPreferences===null?null:structuredClone(q.queuedPreferences),...(q.unchangedRenewal?{unchangedRenewal:true}:{}),
            queuedTranslationOptions:reviewed.queuedTranslationOptions??null,
            queuedRenewalReview:q.queuedRenewalReview?{status:q.queuedRenewalReview.status,reason:q.queuedRenewalReview.reason??null,
                ...(q.queuedRenewalReview.status==='queued_renewal_review'?{preferenceManifest:structuredClone(q.queuedRenewalReview.preferenceManifest),
                    sourceFrequencies:structuredClone(q.queuedRenewalReview.sourceFrequencies),sourceVariants:structuredClone(q.queuedRenewalReview.sourceVariants),
                    weeks:q.queuedRenewalReview.preview.weeks.map(w=>({phase:w.phase,workingSets:w.audit.workingSets})),mayApply:false}:{})}:null,
            renewalRequirements:[...q.renewalRequirements],
            libraryBlockers:structuredClone(inventory.packet.blockers),activationBlocked:true,mayWrite:false};
    }catch(error){return fail('CONTINUOUS_SOURCE_SUMMARY_FAILED',String(error?.message??error));}
}
