package io.github.extracteddeath.pursuitiron.nativecoachstore

import io.github.extracteddeath.pursuitiron.rebuild.*
import java.security.MessageDigest
import java.util.Collections

/**
 * Athlete-reviewed candidate acceptance for an EXISTING custom-cycle draft.
 *
 * The current gym/profile is the only source of authority in this slice.
 * A future split/day-count change may be saved only as a NON-ISSUABLE
 * athlete-reviewed draft, with a full prospective setup + policy audit.
 * The matching future gym/source and separate cycle signoff must still be
 * activated before a future workout can be issued. Never update workout
 * grants, signoffs, journals, historical observations or active sessions.
 *
 * Preview and acceptance both read and audit the exact full cycle under the
 * same owner fence as draft/source/signoff stores. Caller-provided source,
 * cached badges, or an "approved" boolean cannot replace these reads.
 */
data class NativeAdaptiveCycleDraftCandidate(
    val ownerKey:String,
    val cycleId:String,
    val targetBlockId:String,
    val optionId:String,
    val expectedDraftRevision:Long,
    val expectedSourceRevision:Long,
    val proposedCycle:CustomTrainingCycle,
    val coaching:CustomCoachAuditInputs,
    val coachPermissions:CustomCycleCoachPermissions,
    val expectedPermissionRevision:Long,
    /** Reviewed future-block context: a proposed schedule, NOT an active source. */
    val prospective:ProspectiveBlockCoachingContext?=null
)

enum class NativeAdaptiveCycleDraftRefusal {
    INVALID_REQUEST, NOT_AUTHORIZED, ASSISTANCE_DISABLED, DRAFT_MISSING, SOURCE_MISSING,
    DRAFT_CHANGED, SOURCE_CHANGED, UNRELATED_BLOCK_CHANGED,
    TARGET_NOT_FUTURE_BLOCK, FUTURE_PROFILE_REQUIRES_APPROVAL,
    COACH_REVIEW_UNRESOLVED,
    PERMISSION_REQUIRED, PERMISSIONS_NOT_APPROVED, PERMISSIONS_CHANGED,
    CURRENT_CYCLE_NOT_SIGNED_OFF, CONFIRMATION_REQUIRED, REVIEW_CHANGED,
    ASSISTANCE_UNAVAILABLE,
    FUTURE_CONTEXT_STORAGE_REJECTED, DRAFT_STORAGE_REJECTED, STORAGE_UNAVAILABLE
}
sealed interface NativeAdaptiveCycleDraftPreview {
    data class Ready(
        val optionId:String,
        val reviewedFingerprint:String,
        val changes:List<CustomCycleChange>,
        val currentDraftRevision:Long,
        val currentSourceRevision:Long
    ):NativeAdaptiveCycleDraftPreview {
        val mayIssueWorkout:Boolean get()=false
        val mayApplyAutomatically:Boolean get()=false
    }
    data class Rejected(val reason:NativeAdaptiveCycleDraftRefusal):
        NativeAdaptiveCycleDraftPreview
}
sealed interface NativeAdaptiveCycleDraftDecision {
    data class Saved(val newDraftRevision:Long,val optionId:String):
        NativeAdaptiveCycleDraftDecision {
        /** Saving a draft is NOT program signoff or session issuance. */
        val mayIssueWorkout:Boolean get()=false
        val isSignedOff:Boolean get()=false
    }
    data class Rejected(val reason:NativeAdaptiveCycleDraftRefusal):
        NativeAdaptiveCycleDraftDecision
}

class NativeKotlinAdaptiveCycleDraftAcceptance(
    private val fence:NativeKotlinApprovalRevisionFence,
    private val identity:NativeKotlinCurrentIdentity,
    private val drafts:NativeCustomCycleDraftFileStore,
    private val sources:NativeKotlinCustomAuthoringSourceFileStore,
    private val permissionStore:NativeKotlinAdaptiveCyclePermissionFileStore,
    private val cycleSignoffs:NativeKotlinCustomCycleSignoffFileStore,
    private val futureStore:NativeKotlinFutureBlockContextFileStore,
    private val coachingSettings:NativeKotlinCoachAssistanceSettingsStore
) {
    private val id=Regex("^[A-Za-z0-9][A-Za-z0-9_:-]{0,79}$")
    private val digest=Regex("^[a-f0-9]{64}$")
    private val maxRevision=9_007_199_254_740_990L

    private fun owner(key:String):NativeKotlinOwnerIdentity? {
        if(!id.matches(key))return null
        return runCatching{identity.signedInIdentity()}.getOrNull()
            ?.takeIf{it.ownerKey==key && id.matches(it.athleteId)}
    }
    private fun valid(c:NativeAdaptiveCycleDraftCandidate):Boolean =
        listOf(c.ownerKey,c.cycleId,c.targetBlockId,c.optionId).all(id::matches) &&
            c.optionId!="keep_current" &&
            c.expectedDraftRevision in 1..maxRevision &&
            c.expectedSourceRevision in 1..maxRevision &&
            c.expectedPermissionRevision in 1..maxRevision &&
            c.proposedCycle.cycleId==c.cycleId &&
            c.proposedCycle.revision==c.expectedDraftRevision+1 &&
            c.proposedCycle.blocks.count{it.blockId==c.targetBlockId}==1

    private fun evaluate(
        c:NativeAdaptiveCycleDraftCandidate
    ):NativeAdaptiveCycleDraftPreview {
        if(!valid(c))return NativeAdaptiveCycleDraftPreview.Rejected(
            NativeAdaptiveCycleDraftRefusal.INVALID_REQUEST)
        val signed=owner(c.ownerKey)
            ?:return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.NOT_AUTHORIZED)
        // The athlete's current, cold-readable owner-scoped opt-outs are an
        // independent source of truth; caller-supplied policy is NOT proof.
        // Re-read under the same owner fence at preview AND accept.
        val savedSettings=(coachingSettings.read(c.ownerKey)
            as? NativeCoachSettingsRead.Current)?.settings
            ?:return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.ASSISTANCE_UNAVAILABLE)
        if(savedSettings.ownerKey!=c.ownerKey ||
            savedSettings.athleteId!=signed.athleteId)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.ASSISTANCE_UNAVAILABLE)
        if(!savedSettings.policy.coachingSuggestionsEnabled)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.ASSISTANCE_DISABLED)
        // Caller-provided toggles alone are not authorization. Reopen the
        // current versioned, athlete-approved rights under the owner fence.
        val rights=when(val read=permissionStore.read(c.ownerKey,c.cycleId)) {
            is NativeAdaptivePermissionRead.Found->read.receipt
            else->return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.PERMISSIONS_NOT_APPROVED)
        }
        if(rights.athleteId!=signed.athleteId ||
            rights.revision!=c.expectedPermissionRevision)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.PERMISSIONS_CHANGED)
        val requested=CustomCycleChangeKind.entries.filter {
            c.coachPermissions.permits(it)
        }.toSet()
        if(requested!=rights.allowedKinds)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.PERMISSION_REQUIRED)
        val draft=when(val found=drafts.read(c.ownerKey,c.cycleId)) {
            is NativeCustomDraftReadResult.Found -> found.draft
            is NativeCustomDraftReadResult.Missing,
            is NativeCustomDraftReadResult.Deleted ->
                return NativeAdaptiveCycleDraftPreview.Rejected(
                    NativeAdaptiveCycleDraftRefusal.DRAFT_MISSING)
            else ->return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)
        }
        if(draft.revision!=c.expectedDraftRevision ||
            draft.athleteId!=signed.athleteId ||
            c.proposedCycle.athleteId!=signed.athleteId)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.DRAFT_CHANGED)
        val authoring=when(val read=sources.read(c.ownerKey)) {
            is NativeAuthoringSourceRead.Found ->read.source
            else ->return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.SOURCE_MISSING)
        }
        if(authoring.revision!=c.expectedSourceRevision ||
            authoring.athleteId!=signed.athleteId)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.SOURCE_CHANGED)
        // The full training policy cannot be invented by a Compose caller.
        // Its exact contents must match a durable, previously audited and
        // athlete-signed baseline cycle. Each source/draft/policy edit
        // automatically stales this receipt. Recheck under the SAME lock
        // at preview and at commit before writing the new draft.
        val approved=cycleSignoffs.read(c.ownerKey,c.cycleId,c.coaching)
        if(approved !is NativeCustomSignoffRead.Found ||
            !approved.isCurrent ||
            approved.receipt.cycleRevision!=c.expectedDraftRevision ||
            approved.receipt.sourceRevision!=c.expectedSourceRevision)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.CURRENT_CYCLE_NOT_SIGNED_OFF)

        val original=draft.blocks.singleOrNull{it.blockId==c.targetBlockId}
            ?:return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.INVALID_REQUEST)
        val updated=c.proposedCycle.blocks.single{it.blockId==c.targetBlockId}
        // A one-block choice can never clandestinely rewrite another block,
        // the athlete's cycle title, or other blocks' weekly overrides.
        if(draft.blocks.map{it.blockId}!=c.proposedCycle.blocks.map{it.blockId} ||
            draft.blocks.filter{it.blockId!=c.targetBlockId}!=
                c.proposedCycle.blocks.filter{it.blockId!=c.targetBlockId} ||
            draft.weekOverrides.filterKeys{it!=c.targetBlockId}!=
                c.proposedCycle.weekOverrides.filterKeys{it!=c.targetBlockId} ||
            draft.title!=c.proposedCycle.title ||
            draft.authorNote!=c.proposedCycle.authorNote ||
            draft.goal!=c.proposedCycle.goal ||
            draft.athleteId!=c.proposedCycle.athleteId)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.UNRELATED_BLOCK_CHANGED)

        // A changed future split/calendar is eligible ONLY as a DRAFT when
        // accompanied by the specific reviewed prospective block context.
        // Merely changing the caller-provided split is never sufficient.
        val changedSchedule=original.split!=updated.split ||
            original.days.map{it.weekday}!=updated.days.map{it.weekday}
        // A prospective calendar is ONLY valid for a later block. Changing
        // the first/current block would rewrite an already active schedule,
        // even though the proposal is marked non-issuable. Do not permit a
        // future-context file to be staged for that block.
        if(changedSchedule &&
            draft.blocks.indexOfFirst{it.blockId==c.targetBlockId}<=0)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.TARGET_NOT_FUTURE_BLOCK)
        if(changedSchedule && c.prospective==null)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.FUTURE_PROFILE_REQUIRES_APPROVAL)
        if(!changedSchedule && c.prospective!=null)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.INVALID_REQUEST)
        val comparison=runCatching{
            AdaptiveCycleOptionReviewDomain.review(
                AdaptiveCycleOptionRequest(draft,c.targetBlockId,
                    authoring.setup,authoring.catalog,c.coaching,
                    c.coachPermissions,listOf(AdaptiveCycleOption(
                        c.optionId,c.proposedCycle)),
                    if(c.prospective==null)emptyMap()
                    else mapOf(c.optionId to c.prospective)))
        }.getOrNull() ?:return NativeAdaptiveCycleDraftPreview.Rejected(
            NativeAdaptiveCycleDraftRefusal.COACH_REVIEW_UNRESOLVED)
        val review=comparison.evaluated.singleOrNull()
            ?:return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.COACH_REVIEW_UNRESOLVED)
        if(review.status==AdaptiveCycleOptionStatus.PERMISSION_REQUIRED)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.PERMISSION_REQUIRED)
        // Optional progression can be disabled without disabling structural
        // cycle or exercise recommendations. An authored rep/load change is
        // still an ordinary manual edit via the custom editor; this API is
        // exclusively for COACH-proposed draft adaptations.
        if(!savedSettings.policy.offersProgression &&
            review.transition?.differences?.any {
                it.kind==CustomCycleChangeKind.LOADS ||
                    it.kind==CustomCycleChangeKind.REPS
            }==true)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.ASSISTANCE_DISABLED)
        val expectedStatus=if(changedSchedule)
            AdaptiveCycleOptionStatus.PROSPECTIVE_REVIEW_REQUIRED
            else AdaptiveCycleOptionStatus.READY_FOR_REVIEW
        val expectedComparison=if(changedSchedule)
            AdaptiveCycleComparisonStatus.PROSPECTIVE_OPTIONS_ONLY
            else AdaptiveCycleComparisonStatus.OPTIONS_COMPARED
        if(comparison.status!=expectedComparison ||
            review.status!=expectedStatus ||
            review.transition?.status!=
                CustomCycleTransitionStatus.READY_FOR_ATHLETE_REVIEW ||
            review.coachingAudit?.status!=
                CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW ||
            review.coachingAudit?.issues?.isNotEmpty()!=false)
            return NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.COACH_REVIEW_UNRESOLVED)

        val prior=NativeCustomCycleSignoffFingerprint.calculate(
            draft,authoring,c.coaching)
        val next=NativeCustomCycleSignoffFingerprint.calculate(
            c.proposedCycle,authoring,c.coaching)
        // Bind ALL future setup facts, the full future authored policy
        // (not just its revision), the future session overhead and every
        // continuity ceiling. Any altered prospective offer invalidates a
        // previously displayed approval fingerprint.
        val future=c.prospective?.let {context->
            val futureProfile=authoring.copy(setup=context.setup)
            val policyInputs=CustomCoachAuditInputs(
                mapOf(updated.phase to context.policy),
                context.nonSetSecondsByWeekday,
                c.coaching.continuityPolicy)
            NativeCustomCycleSignoffFingerprint.calculate(
                c.proposedCycle,futureProfile,policyInputs)
        } ?: "no-prospective-context"
        val scope=listOf(c.ownerKey,c.cycleId,c.targetBlockId,c.optionId,
            prior,next,future,c.expectedPermissionRevision.toString(),
            rights.allowedKinds.sortedBy{it.name}.joinToString(","),
            // Even changing STANDARD -> another enabled mode must invalidate
            // an approval displayed before the settings revision changed.
            savedSettings.revision.toString(),
            savedSettings.policy.coachingSuggestionsEnabled.toString(),
            savedSettings.policy.progressionSuggestionsEnabled.toString(),
            savedSettings.policy.fatigueAdaptationEnabled.toString()
        ).joinToString("\u0000")
        val sha=MessageDigest.getInstance("SHA-256")
            .digest(scope.toByteArray(Charsets.UTF_8))
            .joinToString(""){"%02x".format(it.toInt() and 255)}
        return NativeAdaptiveCycleDraftPreview.Ready(c.optionId,sha,
            Collections.unmodifiableList(checkNotNull(review.transition).differences),
            draft.revision,authoring.revision)
    }

    fun preview(c:NativeAdaptiveCycleDraftCandidate):NativeAdaptiveCycleDraftPreview {
        if(!valid(c))return NativeAdaptiveCycleDraftPreview.Rejected(
            NativeAdaptiveCycleDraftRefusal.INVALID_REQUEST)
        return runCatching{fence.withOwnerTransaction(c.ownerKey){evaluate(c)}}
            .getOrElse{NativeAdaptiveCycleDraftPreview.Rejected(
                NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)}
    }

    /**
     * A fresh, exact on-screen review fingerprint and user confirmation are
     * required. Re-read/re-audit inside owner lock; save ONE revision-CAS
     * draft record only. Its previous signoff is now stale by revision.
     */
    fun accept(
        c:NativeAdaptiveCycleDraftCandidate,
        expectedReviewedFingerprint:String,
        athleteConfirmed:Boolean
    ):NativeAdaptiveCycleDraftDecision {
        if(!athleteConfirmed)return NativeAdaptiveCycleDraftDecision.Rejected(
            NativeAdaptiveCycleDraftRefusal.CONFIRMATION_REQUIRED)
        if(!digest.matches(expectedReviewedFingerprint))
            return NativeAdaptiveCycleDraftDecision.Rejected(
                NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
        return runCatching {
            fence.withOwnerTransaction(c.ownerKey) {
                val reviewed=evaluate(c)
                if(reviewed is NativeAdaptiveCycleDraftPreview.Rejected)
                    return@withOwnerTransaction NativeAdaptiveCycleDraftDecision.Rejected(
                        reviewed.reason)
                val ready=reviewed as NativeAdaptiveCycleDraftPreview.Ready
                if(ready.reviewedFingerprint!=expectedReviewedFingerprint)
                    return@withOwnerTransaction NativeAdaptiveCycleDraftDecision.Rejected(
                        NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
                // Write the companion before the draft's one-file CAS. An
                // interruption can leave an inert prepared record, NEVER a
                // future schedule that can issue a workout. read() verifies
                // the committed draft and current source fingerprints.
                if(c.prospective!=null) {
                    val source=(sources.read(c.ownerKey)
                        as? NativeAuthoringSourceRead.Found)?.source
                        ?:return@withOwnerTransaction NativeAdaptiveCycleDraftDecision.Rejected(
                            NativeAdaptiveCycleDraftRefusal.SOURCE_CHANGED)
                    if(!futureStore.stage(c.ownerKey,c.cycleId,c.targetBlockId,
                            c.proposedCycle,source,expectedReviewedFingerprint,
                            c.prospective))
                        return@withOwnerTransaction NativeAdaptiveCycleDraftDecision.Rejected(
                            NativeAdaptiveCycleDraftRefusal.FUTURE_CONTEXT_STORAGE_REJECTED)
                }
                // No historical workout, source record or consent is written.
                when(drafts.save(c.ownerKey,c.cycleId,c.expectedDraftRevision,
                    c.proposedCycle)) {
                    is NativeCustomDraftWriteResult.Committed ->
                        NativeAdaptiveCycleDraftDecision.Saved(
                            c.proposedCycle.revision,c.optionId)
                    else ->NativeAdaptiveCycleDraftDecision.Rejected(
                        NativeAdaptiveCycleDraftRefusal.DRAFT_STORAGE_REJECTED)
                }
            }
        }.getOrElse { NativeAdaptiveCycleDraftDecision.Rejected(
            NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE) }
    }
}

/**
 * First durable whole-cycle optimization scope: source-derived volume edits
 * of entirely unstarted blocks. No new load, exercise, manual prescription,
 * topology, recovery week or specialized numerical evidence may be invented.
 * Broader roster regeneration needs separate authenticated provenance.
 */
data class NativeWholeCycleOptimizationSelection(
    val ownerKey:String,
    val cycleId:String,
    val expectedRevision:Long,
    val replacements:List<CustomTrainingBlock>,
    val includeRemainingWeeks:Boolean=false,
    /** No caller prescriptions when automatic candidate generation is requested. */
    val generateVolumeCandidate:Boolean=false
)

sealed interface NativeWholeCycleOptimizationPreview {
    data class Ready(val fingerprint:String,val candidate:CustomTrainingCycle,
        val protectedThroughWeek:Int,val changedBlockIds:List<String>,
        internal val undoRecord:NativeOptimizationUndoRecord):
        NativeWholeCycleOptimizationPreview {
        val mayIssueWorkout:Boolean get()=false
        val mayApplyAutomatically:Boolean get()=false
    }
    /** No draft write is offered, including on a bounded search result. */
    data class NoChange(val result:GeneratedWholeCycleVolumeReview):NativeWholeCycleOptimizationPreview
    data class Rejected(val reason:NativeAdaptiveCycleDraftRefusal):
        NativeWholeCycleOptimizationPreview
}

sealed interface NativeOptimizationUndoPreview {
    data class Ready(val fingerprint:String,val candidate:CustomTrainingCycle):NativeOptimizationUndoPreview {
        val mayIssueWorkout:Boolean get()=false
    }
    data class Rejected(val reason:NativeAdaptiveCycleDraftRefusal):NativeOptimizationUndoPreview
}

class NativeKotlinWholeCycleOptimizationAcceptance(
    private val fence:NativeKotlinApprovalRevisionFence,
    private val identity:NativeKotlinCurrentIdentity,
    private val drafts:NativeCustomCycleDraftFileStore,
    private val sources:NativeKotlinCustomAuthoringSourceFileStore,
    private val permissions:NativeKotlinAdaptiveCyclePermissionFileStore,
    private val signoffs:NativeKotlinCustomCycleSignoffFileStore,
    private val settings:NativeKotlinCoachAssistanceSettingsStore,
    private val history:NativeKotlinMixedHistoryReadCoordinator,
    private val outstanding:NativeKotlinCustomOutstandingWorkoutInventory,
    private val futureContexts:NativeKotlinFutureBlockContextFileStore
) {
    companion object {
        internal fun sourceDerivedVolume(old:CustomTrainingBlock,next:CustomTrainingBlock):Boolean {
            if(next.copy(days=old.days)!=old || old.days.size!=next.days.size)return false
            return old.days.zip(next.days).all{(a,b)->
                b.copy(slots=a.slots)==a && a.slots.size==b.slots.size &&
                    a.slots.zip(b.slots).all{(prior,proposed)->
                        if(proposed.copy(sets=prior.sets)!=prior)false
                        else if(prior.sets==proposed.sets)true
                        else {
                            val common=minOf(prior.sets.size,proposed.sets.size)
                            val last=prior.sets.lastOrNull()
                            common>0 && prior.sets.take(common)==proposed.sets.take(common) &&
                                last?.type==DraftSetType.WORKING &&
                                prior.sets.count{it.type==DraftSetType.WORKING}>=1 &&
                                proposed.sets.count{it.type==DraftSetType.WORKING}>=1 &&
                                prior.sets.filter{it.type!=DraftSetType.WORKING}==
                                    proposed.sets.filter{it.type!=DraftSetType.WORKING} &&
                                proposed.sets.drop(common).all{it==last}
                        }
                    }
            }
        }
        internal fun protectedThrough(sessions:List<NativeCustomInventoryFact>,cycleId:String,
            completedWeeks:List<Int>):Int? {
            val relevant=sessions.filter{it.cycleId==cycleId}
            if(relevant.any{!it.completed} || completedWeeks.any{it !in 1..104})return null
            return (relevant.map{it.absoluteWeek}+completedWeeks).maxOrNull() ?:0
        }
    }

    private val id=Regex("^[A-Za-z0-9][A-Za-z0-9_:-]{0,79}$")
    private fun evaluate(s:NativeWholeCycleOptimizationSelection):NativeWholeCycleOptimizationPreview {
        fun reject(reason:NativeAdaptiveCycleDraftRefusal)=NativeWholeCycleOptimizationPreview.Rejected(reason)
        if(!id.matches(s.ownerKey) || !id.matches(s.cycleId) ||
            s.expectedRevision !in 1..9_007_199_254_740_990L ||
            s.replacements.size>104 ||
            (s.generateVolumeCandidate && s.replacements.isNotEmpty()) ||
            (!s.generateVolumeCandidate && s.replacements.isEmpty()))
            return reject(NativeAdaptiveCycleDraftRefusal.INVALID_REQUEST)
        val owner=identity.signedInIdentity()?.takeIf{it.ownerKey==s.ownerKey}
            ?:return reject(NativeAdaptiveCycleDraftRefusal.NOT_AUTHORIZED)
        val found=drafts.read(s.ownerKey,s.cycleId) as? NativeCustomDraftReadResult.Found
            ?:return reject(NativeAdaptiveCycleDraftRefusal.DRAFT_MISSING)
        val original=found.draft
        if(original.revision!=s.expectedRevision || original.athleteId!=owner.athleteId)
            return reject(NativeAdaptiveCycleDraftRefusal.DRAFT_CHANGED)
        if(found.namedReceipts.isNotEmpty() || found.tieredInitialReceipts.isNotEmpty())
            return reject(NativeAdaptiveCycleDraftRefusal.COACH_REVIEW_UNRESOLVED)
        val gym=(sources.read(s.ownerKey) as? NativeAuthoringSourceRead.Found)?.source
            ?:return reject(NativeAdaptiveCycleDraftRefusal.SOURCE_MISSING)
        val approved=signoffs.recoverReviewedInputs(s.ownerKey,s.cycleId) as? NativeCustomSavedCoachReview.Ready
            ?:return reject(NativeAdaptiveCycleDraftRefusal.CURRENT_CYCLE_NOT_SIGNED_OFF)
        if(gym.athleteId!=owner.athleteId || approved.receipt.cycleRevision!=original.revision ||
            approved.receipt.sourceRevision!=gym.revision)
            return reject(NativeAdaptiveCycleDraftRefusal.SOURCE_CHANGED)
        val grant=(permissions.read(s.ownerKey,s.cycleId) as? NativeAdaptivePermissionRead.Found)?.receipt
            ?:return reject(NativeAdaptiveCycleDraftRefusal.PERMISSIONS_NOT_APPROVED)
        if(grant.athleteId!=owner.athleteId || grant.ownerKey!=s.ownerKey || grant.cycleId!=s.cycleId ||
            CustomCycleChangeKind.SET_COUNT !in grant.allowedKinds)
            return reject(NativeAdaptiveCycleDraftRefusal.PERMISSION_REQUIRED)
        val assistance=(settings.read(s.ownerKey) as? NativeCoachSettingsRead.Current)?.settings
            ?:return reject(NativeAdaptiveCycleDraftRefusal.ASSISTANCE_UNAVAILABLE)
        if(assistance.ownerKey!=s.ownerKey || assistance.athleteId!=owner.athleteId ||
            !assistance.policy.coachingSuggestionsEnabled)
            return reject(NativeAdaptiveCycleDraftRefusal.ASSISTANCE_DISABLED)
        // Do not orphan any accepted future-context companion by changing
        // the draft's revision. A dedicated context migration is required.
        val contexts=futureContexts.inventoryOwner(s.ownerKey) as? NativeFutureContextInventory.Verified
            ?:return reject(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)
        if(contexts.records.any{it.cycleId==s.cycleId})
            return reject(NativeAdaptiveCycleDraftRefusal.FUTURE_PROFILE_REQUIRES_APPROVAL)
        val (read,completions)=history.readForCustomCoaching(s.ownerKey,owner.athleteId)
        val timeline=(read as? NativeKotlinMixedHistoryReadResult.Review)?.timeline
            ?:return reject(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)
        val completedIds=timeline.completions.filterIsInstance<NativeKotlinMixedHistoryCompletion.Custom>()
            .map{it.manifest.workoutId}.toSet()
        val inventory=outstanding.inspect(s.ownerKey,owner.athleteId,completedIds) as? NativeCustomInventoryReview.Reviewed
            ?:return reject(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)
        val boundary=protectedThrough(inventory.sessions,s.cycleId,completions.filter{
            it.snapshot.stamp.cycleId==s.cycleId
        }.map{it.snapshot.absoluteWeek})
            ?:return reject(NativeAdaptiveCycleDraftRefusal.TARGET_NOT_FUTURE_BLOCK)
        val rights=CustomCycleCoachPermissions(adaptSetCount=true,
            adaptWeekOverrides=CustomCycleChangeKind.WEEK_OVERRIDES in grant.allowedKinds)
        val generated=if(s.generateVolumeCandidate)
            GeneratedWholeCycleVolumeOptimizationDomain.evaluate(original,gym.setup,gym.catalog,
                approved.inputs,rights,boundary,s.includeRemainingWeeks) else null
        if(generated!=null && generated.replacements.isEmpty()) {
            if(identity.signedInIdentity()!=owner)return reject(NativeAdaptiveCycleDraftRefusal.NOT_AUTHORIZED)
            if(generated.status==GeneratedWholeCycleVolumeStatus.SOURCE_UNRESOLVED)
                return reject(NativeAdaptiveCycleDraftRefusal.COACH_REVIEW_UNRESOLVED)
            if(generated.status==GeneratedWholeCycleVolumeStatus.PERMISSION_REQUIRED)
                return reject(NativeAdaptiveCycleDraftRefusal.PERMISSION_REQUIRED)
            return NativeWholeCycleOptimizationPreview.NoChange(generated)
        }
        val replacements=generated?.replacements ?:s.replacements
        if(replacements.isEmpty())return reject(NativeAdaptiveCycleDraftRefusal.COACH_REVIEW_UNRESOLVED)
        if(replacements.any{next->
                val old=original.blocks.singleOrNull{it.blockId==next.blockId}
                old==null || !sourceDerivedVolume(old,next)
            })return reject(NativeAdaptiveCycleDraftRefusal.PERMISSION_REQUIRED)
        val candidate=ReviewedWholeCycleOptimizationDomain.review(original,replacements,
            gym.setup,gym.catalog,approved.inputs,rights,boundary,s.includeRemainingWeeks)
            ?:return reject(NativeAdaptiveCycleDraftRefusal.COACH_REVIEW_UNRESOLVED)
        val scope=listOf("native-whole-cycle-volume-v1",s.ownerKey,s.cycleId,
            NativeCustomCycleSignoffFingerprint.calculate(original,gym,approved.inputs),
            NativeCustomCycleSignoffFingerprint.calculate(candidate,gym,approved.inputs),
            approved.receipt.recordRevision.toString(),grant.revision.toString(),
            assistance.revision.toString(),timeline.manifestRevision.toString(),
            boundary.toString(),s.includeRemainingWeeks.toString(),
            s.generateVolumeCandidate.toString()).joinToString("\u0000")
        val fingerprint=MessageDigest.getInstance("SHA-256").digest(scope.toByteArray(Charsets.UTF_8))
            .joinToString(""){"%02x".format(it.toInt() and 255)}
        if(identity.signedInIdentity()!=owner)return reject(NativeAdaptiveCycleDraftRefusal.NOT_AUTHORIZED)
        return NativeWholeCycleOptimizationPreview.Ready(fingerprint,candidate,boundary,
            Collections.unmodifiableList(original.blocks.filter{old->
                candidate.blocks.single{it.blockId==old.blockId}!=old ||
                    candidate.weekOverrides[old.blockId]!=original.weekOverrides[old.blockId]
            }.map{it.blockId}),NativeOptimizationUndoRecord("native-whole-cycle-volume-v1",
                original,gym.revision,timeline.manifestRevision,approved.receipt.recordRevision))
    }

    /**
     * Undo is a fresh unsigned revision, not rollback of a revision counter
     * or restoration of a prior consent. Refuse any intervening history,
     * source, consent, draft or outstanding-work change.
     */
    fun previewUndo(ownerKey:String,cycleId:String,expectedRevision:Long):NativeOptimizationUndoPreview =
        runCatching{fence.withOwnerTransaction(ownerKey){
            evaluateUndo(ownerKey,cycleId,expectedRevision)
        }}.getOrElse{NativeOptimizationUndoPreview.Rejected(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)}

    private fun evaluateUndo(ownerKey:String,cycleId:String,expectedRevision:Long):NativeOptimizationUndoPreview {
        fun reject(reason:NativeAdaptiveCycleDraftRefusal)=NativeOptimizationUndoPreview.Rejected(reason)
        if(!id.matches(ownerKey) || !id.matches(cycleId) ||
            expectedRevision !in 2..9_007_199_254_740_990L)
            return reject(NativeAdaptiveCycleDraftRefusal.INVALID_REQUEST)
        val owner=identity.signedInIdentity()?.takeIf{it.ownerKey==ownerKey}
            ?:return reject(NativeAdaptiveCycleDraftRefusal.NOT_AUTHORIZED)
        val current=drafts.read(ownerKey,cycleId) as? NativeCustomDraftReadResult.Found
            ?:return reject(NativeAdaptiveCycleDraftRefusal.DRAFT_MISSING)
        val undo=current.optimizationUndo ?:return reject(NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
        if(current.draft.revision!=expectedRevision || current.draft.athleteId!=owner.athleteId)
            return reject(NativeAdaptiveCycleDraftRefusal.DRAFT_CHANGED)
        val source=(sources.read(ownerKey) as? NativeAuthoringSourceRead.Found)?.source
            ?:return reject(NativeAdaptiveCycleDraftRefusal.SOURCE_MISSING)
        if(source.athleteId!=owner.athleteId || source.revision!=undo.sourceRevision)
            return reject(NativeAdaptiveCycleDraftRefusal.SOURCE_CHANGED)
        // Old consent must still be the same archived receipt. Never use it
        // as current consent or change its record revision.
        val consent=signoffs.read(ownerKey,cycleId) as? NativeCustomSignoffRead.Found
            ?:return reject(NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
        if(consent.receipt.recordRevision!=undo.consentRevision ||
            consent.receipt.cycleRevision!=undo.prior.revision ||
            consent.receipt.sourceRevision!=undo.sourceRevision)
            return reject(NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
        val contexts=futureContexts.inventoryOwner(ownerKey) as? NativeFutureContextInventory.Verified
            ?:return reject(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)
        if(contexts.records.any{it.cycleId==cycleId})
            return reject(NativeAdaptiveCycleDraftRefusal.FUTURE_PROFILE_REQUIRES_APPROVAL)
        val (read,completions)=history.readForCustomCoaching(ownerKey,owner.athleteId)
        val timeline=(read as? NativeKotlinMixedHistoryReadResult.Review)?.timeline
            ?:return reject(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)
        if(timeline.manifestRevision!=undo.historyRevision)
            return reject(NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
        val completedIds=timeline.completions.filterIsInstance<NativeKotlinMixedHistoryCompletion.Custom>()
            .map{it.manifest.workoutId}.toSet()
        val inventory=outstanding.inspect(ownerKey,owner.athleteId,completedIds) as? NativeCustomInventoryReview.Reviewed
            ?:return reject(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)
        if(protectedThrough(inventory.sessions,cycleId,completions.filter{
                it.snapshot.stamp.cycleId==cycleId
            }.map{it.snapshot.absoluteWeek})==null)
            return reject(NativeAdaptiveCycleDraftRefusal.TARGET_NOT_FUTURE_BLOCK)
        val candidate=undo.prior.copy(revision=expectedRevision+1)
        val digest=MessageDigest.getInstance("SHA-256")
        digest.update(listOf("native-optimization-undo-v1",ownerKey,cycleId,
            undo.policyVersion,undo.sourceRevision.toString(),undo.historyRevision.toString(),
            undo.consentRevision.toString(),consent.receipt.fingerprintSha256).joinToString("\u0000").toByteArray(Charsets.UTF_8))
        digest.update(MessageDigest.getInstance("SHA-256").digest(NativeCustomCycleDraftCodec.encode(current.draft)))
        digest.update(NativeCustomCycleDraftCodec.encode(candidate))
        val fingerprint=digest.digest().joinToString(""){"%02x".format(it.toInt() and 255)}
        if(identity.signedInIdentity()!=owner)return reject(NativeAdaptiveCycleDraftRefusal.NOT_AUTHORIZED)
        return NativeOptimizationUndoPreview.Ready(fingerprint,candidate)
    }

    fun acceptUndo(ownerKey:String,cycleId:String,expectedRevision:Long,
        shownFingerprint:String,athleteConfirmed:Boolean):NativeAdaptiveCycleDraftDecision {
        if(!athleteConfirmed)return NativeAdaptiveCycleDraftDecision.Rejected(
            NativeAdaptiveCycleDraftRefusal.CONFIRMATION_REQUIRED)
        if(!Regex("^[a-f0-9]{64}$").matches(shownFingerprint))
            return NativeAdaptiveCycleDraftDecision.Rejected(NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
        return runCatching{fence.withOwnerTransaction(ownerKey){
            val review=evaluateUndo(ownerKey,cycleId,expectedRevision)
            val ready=review as? NativeOptimizationUndoPreview.Ready
                ?:return@withOwnerTransaction NativeAdaptiveCycleDraftDecision.Rejected(
                    (review as NativeOptimizationUndoPreview.Rejected).reason)
            if(ready.fingerprint!=shownFingerprint)
                return@withOwnerTransaction NativeAdaptiveCycleDraftDecision.Rejected(NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
            // Normal CAS clears the consumed predecessor. Consent remains stale.
            when(drafts.save(ownerKey,cycleId,expectedRevision,ready.candidate)) {
                is NativeCustomDraftWriteResult.Committed ->NativeAdaptiveCycleDraftDecision.Saved(
                    ready.candidate.revision,"undo-whole-cycle-volume")
                else ->NativeAdaptiveCycleDraftDecision.Rejected(NativeAdaptiveCycleDraftRefusal.DRAFT_STORAGE_REJECTED)
            }
        }}.getOrElse{NativeAdaptiveCycleDraftDecision.Rejected(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)}
    }

    fun preview(selection:NativeWholeCycleOptimizationSelection):NativeWholeCycleOptimizationPreview =
        runCatching{fence.withOwnerTransaction(selection.ownerKey){evaluate(selection)}}
            .getOrElse{NativeWholeCycleOptimizationPreview.Rejected(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)}

    fun accept(selection:NativeWholeCycleOptimizationSelection,shownFingerprint:String,
        athleteConfirmed:Boolean):NativeAdaptiveCycleDraftDecision {
        if(!athleteConfirmed)return NativeAdaptiveCycleDraftDecision.Rejected(
            NativeAdaptiveCycleDraftRefusal.CONFIRMATION_REQUIRED)
        if(!Regex("^[a-f0-9]{64}$").matches(shownFingerprint))
            return NativeAdaptiveCycleDraftDecision.Rejected(NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
        return runCatching{fence.withOwnerTransaction(selection.ownerKey){
            val reviewed=evaluate(selection)
            val ready=reviewed as? NativeWholeCycleOptimizationPreview.Ready
                ?:return@withOwnerTransaction NativeAdaptiveCycleDraftDecision.Rejected(
                    (reviewed as? NativeWholeCycleOptimizationPreview.Rejected)?.reason
                        ?:NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
            if(ready.fingerprint!=shownFingerprint)
                return@withOwnerTransaction NativeAdaptiveCycleDraftDecision.Rejected(
                    NativeAdaptiveCycleDraftRefusal.REVIEW_CHANGED)
            when(drafts.saveOptimized(selection.ownerKey,selection.cycleId,selection.expectedRevision,
                ready.candidate,ready.undoRecord)) {
                is NativeCustomDraftWriteResult.Committed ->NativeAdaptiveCycleDraftDecision.Saved(
                    ready.candidate.revision,"whole-cycle-volume")
                else ->NativeAdaptiveCycleDraftDecision.Rejected(NativeAdaptiveCycleDraftRefusal.DRAFT_STORAGE_REJECTED)
            }
        }}.getOrElse{NativeAdaptiveCycleDraftDecision.Rejected(NativeAdaptiveCycleDraftRefusal.STORAGE_UNAVAILABLE)}
    }
}
