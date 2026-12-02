package io.github.extracteddeath.pursuitiron.nativecoachstore

import io.github.extracteddeath.pursuitiron.rebuild.*

sealed interface NativeRecoveredFirstProgramReview {
    data class Ready(
        val inputs:CustomCoachAuditInputs,
        val sourceRevision:Long,
        val legacyFixedOrder:FiveDaySplitOrder?
    ):NativeRecoveredFirstProgramReview
    data object NotGenerated:NativeRecoveredFirstProgramReview
    data class Rejected(val reason:String):NativeRecoveredFirstProgramReview
}

/** Recovers the original calibrated review and can attach its proven order
 * to an untouched, unsigned draft after an explicit athlete action. */
class NativeKotlinFirstProgramReview(
    private val fence:NativeKotlinApprovalRevisionFence,
    private val identity:NativeKotlinCurrentIdentity,
    private val seeds:NativeKotlinFirstProgramSeedFileStore,
    private val sources:NativeKotlinCustomAuthoringSourceFileStore,
    private val drafts:NativeCustomCycleDraftFileStore,
    private val signoffs:NativeKotlinCustomCycleSignoffFileStore,
    private val prepared:NativeKotlinCustomWorkoutPreparedStore,
    private val issued:NativeKotlinCustomWorkoutJournalFileStore
) {
    private fun currentOwner(ownerKey:String)=identity.signedInIdentity()
        ?.takeIf {it.ownerKey==ownerKey}

    private fun evaluate(owner:NativeKotlinOwnerIdentity,cycleId:String):
        NativeRecoveredFirstProgramReview {
        fun reject(reason:String)=NativeRecoveredFirstProgramReview.Rejected(reason)
        val stored=seeds.read(owner.ownerKey,cycleId)
        if(stored is NativeFirstProgramSeedRead.Missing)
            return NativeRecoveredFirstProgramReview.NotGenerated
        val seed=(stored as? NativeFirstProgramSeedRead.Found)?.seed
            ?:return reject("Saved first-program coaching inputs cannot be verified.")
        val source=(sources.read(owner.ownerKey) as? NativeAuthoringSourceRead.Found)?.source
        val record=drafts.read(owner.ownerKey,cycleId) as? NativeCustomDraftReadResult.Found
        val draft=record?.draft
        if(source==null || draft==null ||
            source.athleteId!=owner.athleteId || draft.athleteId!=owner.athleteId ||
            source.revision!=seed.sourceRevision ||
            (draft.revision!=1L && (draft.revision!=2L || seed.fiveDayOrder==null)) ||
            record.namedReceipts.isNotEmpty() || record.tieredInitialReceipts.isNotEmpty() ||
            !CoachFirstProgramStartDomain.supportsPolicy(seed.policyVersion))
            return reject("The saved gym, program revision or generator version changed. Review the program manually.")
        val replay=CoachFirstProgramStartDomain.review(
            FirstProgramStartRequest(source.setup,source.catalog,seed.startingLoads,
                seed.bodyweightExercises,seed.phase,seed.extraFocuses,
                seed.nonSetSeconds,seed.policyVersion,seed.fiveDayOrder,seed.exactPrimaryDays))
        val conversion=CoachFirstProgramDraftConversionDomain.propose(
            replay,source.setup,source.catalog,cycleId,seed.title,seed.blockWeeks,
            includeMyoFinisher=seed.includeMyoFinisher,optionalFinisher=seed.optionalFinisher)
        val regenerated=conversion.cycle?.takeIf {
            conversion.status==FirstProgramDraftStatus.READY_FOR_SAVING_DRAFT
        } ?:return reject("The original program could not be generated for review.")
        val exact=regenerated.copy(revision=draft.revision)==draft
        val legacy=draft.revision==1L && !exact &&
            CoachFirstProgramDraftConversionDomain.matchesColdReplay(draft,regenerated)
        if(!exact && !legacy)
            return reject("Saved training draft differs from its original review.")
        val inputs=CoachFirstProgramDraftConversionDomain.policyForInitialFullCycleReview(
            replay,source.setup) ?:return reject("Original generated coaching policy is not available.")
        val audit=CustomCycleCoachAuditDomain.review(draft,source.setup,source.catalog,inputs)
        if(audit.status!=CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW ||
            audit.issues.isNotEmpty())
            return reject("The saved first program did not pass a new full-cycle audit.")
        if(currentOwner(owner.ownerKey)!=owner)return reject("The active athlete changed.")
        return NativeRecoveredFirstProgramReview.Ready(inputs,source.revision,
            seed.fiveDayOrder.takeIf {legacy})
    }

    fun recover(ownerKey:String,cycleId:String):NativeRecoveredFirstProgramReview =
        runCatching {
            fence.withOwnerTransaction(ownerKey) {
                val owner=currentOwner(ownerKey) ?:return@withOwnerTransaction NativeRecoveredFirstProgramReview
                    .Rejected("The native athlete is not active.")
                evaluate(owner,cycleId)
            }
        }.getOrElse {
            NativeRecoveredFirstProgramReview.Rejected("First-program review could not be recovered.")
        }

    fun saveRecoveredOrder(
        ownerKey:String,cycleId:String,sourceRevision:Long,shownOrder:FiveDaySplitOrder
    ):NativeCustomDraftWriteResult {
        fun reject(reason:NativeCustomDraftRefusal)=NativeCustomDraftWriteResult.Rejected(reason)
        return runCatching {
            fence.withOwnerTransaction(ownerKey) {
                val owner=currentOwner(ownerKey)
                    ?:return@withOwnerTransaction reject(NativeCustomDraftRefusal.NOT_AUTHORIZED)
                if(signoffs.read(ownerKey,cycleId)!=NativeCustomSignoffRead.Missing)
                    return@withOwnerTransaction reject(NativeCustomDraftRefusal.STALE_REVISION)
                val review=evaluate(owner,cycleId) as? NativeRecoveredFirstProgramReview.Ready
                    ?:return@withOwnerTransaction reject(NativeCustomDraftRefusal.STALE_REVISION)
                if(review.legacyFixedOrder!=shownOrder || review.sourceRevision!=sourceRevision)
                    return@withOwnerTransaction reject(NativeCustomDraftRefusal.STALE_REVISION)
                val preparations=(prepared.inventory(ownerKey) as? NativePreparedInventoryResult.Found)
                    ?:return@withOwnerTransaction reject(NativeCustomDraftRefusal.CORRUPT_RECORD)
                val workouts=(issued.inventory(ownerKey) as? NativeIssuedInventoryResult.Found)
                    ?:return@withOwnerTransaction reject(NativeCustomDraftRefusal.CORRUPT_RECORD)
                if(preparations.workouts.any {it.snapshot.stamp.cycleId==cycleId} ||
                    workouts.workouts.any {it.journal.originalSnapshot.stamp.cycleId==cycleId})
                    return@withOwnerTransaction reject(NativeCustomDraftRefusal.STALE_REVISION)
                val draft=(drafts.read(ownerKey,cycleId) as? NativeCustomDraftReadResult.Found)?.draft
                    ?:return@withOwnerTransaction reject(NativeCustomDraftRefusal.STALE_REVISION)
                val block=draft.blocks.single()
                val split=block.split as CustomSplitIdentity.Named
                if(currentOwner(ownerKey)!=owner)
                    return@withOwnerTransaction reject(NativeCustomDraftRefusal.NOT_AUTHORIZED)
                drafts.save(ownerKey,cycleId,draft.revision,draft.copy(
                    revision=draft.revision+1,blocks=listOf(block.copy(
                        split=split.copy(fiveDayOrder=shownOrder)))))
            }
        }.getOrElse {reject(NativeCustomDraftRefusal.STORAGE_UNAVAILABLE)}
    }
}
