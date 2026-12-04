package io.github.extracteddeath.pursuitiron.rebuild

/**
 * New pure planning boundary. All numerical work belongs to the reviewed
 * composer, conversion, transition and independent full-cycle audit owners.
 * A proposal is NOT a permission to persist, issue, or rewrite history.
 * The persistence owner must authenticate the exact current source and
 * reviewed policy before accepting any future application.
 */
sealed interface PlanCommand {
    data class GenerateProgram(
        val seed:FirstProgramStartRequest,
        val cycleId:String,
        val title:String,
        val weeks:Int
    ):PlanCommand

    /** Generate each required phase from one athlete/calibration source.
     * Explicit phase lengths are honored; no phase is silently dropped.
     * Predecessor-aware construction remains a subsequent implementation
     * step; the existing cycle continuity review may refuse this draft. */
    data class GenerateCycle(
        val seed:FirstProgramStartRequest,
        val cycleId:String,
        val title:String,
        val phases:List<Pair<TrainingPhase,Int>>,
        val continuity:CustomCoachVolumeContinuityPolicy?,
        val performanceTargets:Set<String> = emptySet(),
        val primaryDaysByPhase:Map<TrainingPhase,Map<String,Int>> = emptyMap()
    ):PlanCommand

    data class Optimize(
        val source:CustomTrainingCycle,
        val expectedRevision:Long,
        val setup:AthleteSetupReview,
        val catalog:List<CatalogMovement>,
        val coaching:CustomCoachAuditInputs,
        val permissions:CustomCycleCoachPermissions,
        val protectedThroughWeek:Int,
        val includeRemainingWeeks:Boolean=false
    ):PlanCommand

    /**
     * Exact new draft only. Both intents preserve executable programming;
     * no source history, calendar, approved load evidence or active session
     * is copied. A later persistence owner must check the live ID registry
     * and explicitly approve the new independent plan.
     */
    data class CopyPlan(
        val source:CustomTrainingCycle,
        val expectedRevision:Long,
        val newCycleId:String,
        val title:String,
        val intent:PlanCopyIntent,
        val knownCycleIds:Set<String>,
        val setup:AthleteSetupReview,
        val catalog:List<CatalogMovement>,
        val coaching:CustomCoachAuditInputs
    ):PlanCommand

    /** Review optimization on a new independent draft, never on the
     * original cycle or its completed weeks. A failed optimization cannot
     * silently fall back to an exact copy. An already-met objective can. */
    data class OptimizeCopy(
        val copy:CopyPlan,
        val permissions:CustomCycleCoachPermissions,
        val includeRemainingWeeks:Boolean=false
    ):PlanCommand

    /** This slice only supports unchanged-policy verification. Refreshing
     * into a new policy needs a separate protected reconstruction command. */
    data class Refresh(
        val source:CustomTrainingCycle,
        val expectedRevision:Long,
        val setup:AthleteSetupReview,
        val catalog:List<CatalogMovement>,
        val coaching:CustomCoachAuditInputs
    ):PlanCommand
}

enum class PlanCopyIntent { RESTART_FROM_WEEK_ONE, DUPLICATE }

enum class PlanReviewStatus {
    REVIEWABLE, UNCHANGED, INVALID_REQUEST, STALE_SOURCE,
    CONSTRUCTION_UNRESOLVED, AUDIT_UNRESOLVED, PERMISSION_REQUIRED,
    SEARCH_UNRESOLVED, CHANGE_NOT_PROVEN
}

data class PlanReview(
    val status:PlanReviewStatus,
    val sourceRevision:Long?,
    val candidate:CustomTrainingCycle?,
    val audit:CustomCoachAudit?,
    val explanation:String,
    val cycleOptions:ReviewedWholeCycleResult?=null,
    val optimizationEvidence:GeneratedWholeCycleVolumeReview?=null
) {
    val mayApplyAutomatically:Boolean get()=false
    val mayIssueWorkout:Boolean get()=false
}

object UnifiedPlanDomain {
    fun review(command:PlanCommand):PlanReview = when(command) {
        is PlanCommand.GenerateProgram -> generateProgram(command)
        is PlanCommand.GenerateCycle -> generateCycle(command)
        is PlanCommand.Optimize -> optimize(command)
        is PlanCommand.Refresh -> refresh(command)
        is PlanCommand.CopyPlan -> copyPlan(command)
        is PlanCommand.OptimizeCopy -> optimizeCopy(command)
    }

    private fun refused(status:PlanReviewStatus,reason:String,
        revision:Long?=null,audit:CustomCoachAudit?=null,
        evidence:GeneratedWholeCycleVolumeReview?=null)=
        PlanReview(status,revision,null,audit,reason,optimizationEvidence=evidence)

    private fun ready(audit:CustomCoachAudit):Boolean =
        audit.status==CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW &&
            audit.issues.isEmpty() &&
            audit.structuralReview?.verifiedDraft!=null &&
            audit.weeks.size==audit.structuralReview?.totalWeeks

    private fun generateProgram(command:PlanCommand.GenerateProgram):PlanReview {
        if(command.weeks !in 1..26)
            return refused(PlanReviewStatus.INVALID_REQUEST,"Confirm 1–26 weeks.")
        val seed=command.seed
        val start=CoachFirstProgramStartDomain.review(seed)
        val coaching=CoachFirstProgramDraftConversionDomain
            .policyForInitialFullCycleReview(start,seed.setup)
            ?:return refused(PlanReviewStatus.CONSTRUCTION_UNRESOLVED,
                start.issues.joinToString("; "))
        val converted=CoachFirstProgramDraftConversionDomain.propose(
            start,seed.setup,seed.catalog,command.cycleId,command.title,command.weeks)
        val candidate=converted.cycle
        if(converted.status!=FirstProgramDraftStatus.READY_FOR_SAVING_DRAFT ||
            candidate==null)
            return refused(PlanReviewStatus.CONSTRUCTION_UNRESOLVED,converted.reason)
        val audit=CustomCycleCoachAuditDomain.review(candidate,seed.setup,seed.catalog,coaching)
        return if(ready(audit))
            PlanReview(PlanReviewStatus.REVIEWABLE,null,
                audit.structuralReview?.verifiedDraft,audit,converted.reason)
        else refused(PlanReviewStatus.AUDIT_UNRESOLVED,
            "The complete executable program did not pass independent review.",audit=audit)
    }

    private fun generateCycle(command:PlanCommand.GenerateCycle):PlanReview {
        val phases=command.phases.toList()
        val seed=command.seed
        if(phases.size !in 1..3 || phases.any{it.second !in 1..26} ||
            phases.map{it.first}.distinct().size!=phases.size ||
            phases.sumOf{it.second} !in 1..26 ||
            command.primaryDaysByPhase.keys.any{p->phases.none{it.first==p}} ||
            command.primaryDaysByPhase[TrainingPhase.HYPERTROPHY].orEmpty().isNotEmpty() ||
            seed.exactPrimaryDays.isNotEmpty())
            return refused(PlanReviewStatus.INVALID_REQUEST,
                "Declare unique phase lengths and explicit primary days per strength/peak phase.")
        // Never carry one phase's exact primary declarations into another.
        val starters=phases.associate { (phase,_) ->
            phase to CoachFirstProgramStartDomain.review(seed.copy(
                phase=phase,exactPrimaryDays=command.primaryDaysByPhase[phase].orEmpty()))
        }
        val options=CoachReviewedWholeCycleDomain.propose(ReviewedWholeCycleRequest(
            command.cycleId,command.title,seed.setup,seed.catalog,starters,
            phases.sumOf{it.second},command.performanceTargets.isNotEmpty(),
            command.continuity,command.performanceTargets,phases))
        val selected=options.candidates.singleOrNull()
        val audit=selected?.audit
        if(selected==null || selected.status!=ReviewedWholeCycleCandidateStatus.READY_FOR_ATHLETE_REVIEW ||
            audit==null || !ready(audit))
            return PlanReview(PlanReviewStatus.CONSTRUCTION_UNRESOLVED,null,null,
                selected?.audit,selected?.explanation?:options.explanation,options)
        return PlanReview(PlanReviewStatus.REVIEWABLE,null,
            audit.structuralReview?.verifiedDraft,audit,
            selected.explanation,options)
    }

    private fun optimize(command:PlanCommand.Optimize):PlanReview {
        val source=command.source
        if(command.expectedRevision!=source.revision)
            return refused(PlanReviewStatus.STALE_SOURCE,"The source revision changed.",source.revision)
        if(command.protectedThroughWeek !in 0..104 ||
            command.protectedThroughWeek>source.blocks.sumOf{it.weeks})
            return refused(PlanReviewStatus.INVALID_REQUEST,"Invalid protected week boundary.",source.revision)
        if(!command.permissions.adaptSetCount)
            return refused(PlanReviewStatus.PERMISSION_REQUIRED,
                "Set-count changes require permission.",source.revision)
        val evidence=GeneratedWholeCycleVolumeOptimizationDomain.evaluate(
            source,command.setup,command.catalog,command.coaching,command.permissions,
            command.protectedThroughWeek,command.includeRemainingWeeks)
        if(evidence.status!=GeneratedWholeCycleVolumeStatus.IMPROVEMENT_FOUND)
            return refused(when(evidence.status) {
                GeneratedWholeCycleVolumeStatus.DOSE_TARGET_MET -> PlanReviewStatus.UNCHANGED
                GeneratedWholeCycleVolumeStatus.SOURCE_UNRESOLVED -> PlanReviewStatus.AUDIT_UNRESOLVED
                GeneratedWholeCycleVolumeStatus.SEARCH_LIMIT_REACHED -> PlanReviewStatus.SEARCH_UNRESOLVED
                GeneratedWholeCycleVolumeStatus.PERMISSION_REQUIRED -> PlanReviewStatus.PERMISSION_REQUIRED
                else -> PlanReviewStatus.CHANGE_NOT_PROVEN
            },evidence.status.name,source.revision,evidence=evidence)
        val candidate=ReviewedWholeCycleOptimizationDomain.review(
            source,evidence.replacements,command.setup,command.catalog,command.coaching,
            command.permissions,command.protectedThroughWeek,command.includeRemainingWeeks)
            ?:return refused(PlanReviewStatus.AUDIT_UNRESOLVED,
                "The proposed edit failed protected whole-cycle review.",source.revision,evidence=evidence)
        val audit=CustomCycleCoachAuditDomain.review(candidate,command.setup,
            command.catalog,command.coaching)
        return if(ready(audit))
            PlanReview(PlanReviewStatus.REVIEWABLE,source.revision,
                audit.structuralReview?.verifiedDraft,audit,
                "Audited improvement in the declared dose objective; explicit approval required.",
                optimizationEvidence=evidence)
        else refused(PlanReviewStatus.AUDIT_UNRESOLVED,
            "The final executable candidate failed independent review.",source.revision,audit,evidence)
    }

    private fun copyPlan(command:PlanCommand.CopyPlan):PlanReview {
        val source=command.source
        if(command.expectedRevision!=source.revision)
            return refused(PlanReviewStatus.STALE_SOURCE,"The source revision changed.",source.revision)
        if(command.newCycleId==source.cycleId || command.newCycleId in command.knownCycleIds ||
            command.newCycleId.isBlank() || command.title.isBlank() || command.title.length>120)
            return refused(PlanReviewStatus.INVALID_REQUEST,
                "Choose a distinct unused cycle identity and a valid title.",source.revision)
        val sourceAudit=CustomCycleCoachAuditDomain.review(source,command.setup,
            command.catalog,command.coaching)
        val verified=sourceAudit.structuralReview?.verifiedDraft
        if(!ready(sourceAudit) || verified==null)
            return refused(PlanReviewStatus.AUDIT_UNRESOLVED,
                "The original executable cycle did not pass review.",source.revision,sourceAudit)
        // Block/day/slot identities are scoped to the cycle. Keep them
        // intact, including week overrides and authored set details, so
        // the copied draft has exactly the same executable topology.
        val copy=verified.copy(cycleId=command.newCycleId,revision=1L,title=command.title)
        val audit=CustomCycleCoachAuditDomain.review(copy,command.setup,
            command.catalog,command.coaching)
        val draft=audit.structuralReview?.verifiedDraft
        if(!ready(audit) || draft!=copy || audit.weeks!=sourceAudit.weeks)
            return refused(PlanReviewStatus.AUDIT_UNRESOLVED,
                "The new draft did not preserve the complete audited prescription.",source.revision,audit)
        val intent=when(command.intent){
            PlanCopyIntent.RESTART_FROM_WEEK_ONE -> "Restart from week one"
            PlanCopyIntent.DUPLICATE -> "Duplicate"
        }
        return PlanReview(PlanReviewStatus.REVIEWABLE,source.revision,draft,audit,
            "$intent: exact independent draft; persistence and issuance require separate approval.")
    }

    private fun optimizeCopy(command:PlanCommand.OptimizeCopy):PlanReview {
        val q=command.copy
        val copied=copyPlan(q)
        val draft=copied.candidate
        if(copied.status!=PlanReviewStatus.REVIEWABLE || draft==null)return copied
        val optimized=optimize(PlanCommand.Optimize(draft,draft.revision,q.setup,
            q.catalog,q.coaching,command.permissions,0,command.includeRemainingWeeks))
        if(optimized.status==PlanReviewStatus.UNCHANGED)
            return copied.copy(explanation=copied.explanation+
                " Reviewed dose objective already met; no optimization change.",
                optimizationEvidence=optimized.optimizationEvidence)
        if(optimized.status!=PlanReviewStatus.REVIEWABLE || optimized.candidate==null)
            return optimized.copy(sourceRevision=q.source.revision)
        // No intermediate copy is persisted: the approved final draft is
        // still the first revision of its new cycle identity.
        val proposed=optimized.candidate.copy(revision=1L)
        if(proposed.cycleId!=draft.cycleId || proposed.athleteId!=draft.athleteId ||
            proposed.goal!=draft.goal || proposed.title!=draft.title)
            return refused(PlanReviewStatus.AUDIT_UNRESOLVED,
                "Optimization changed independent draft identity.",q.source.revision,
                evidence=optimized.optimizationEvidence)
        val audit=CustomCycleCoachAuditDomain.review(proposed,q.setup,q.catalog,q.coaching)
        if(!ready(audit) || audit.structuralReview?.verifiedDraft!=proposed ||
            audit.weeks!=optimized.audit?.weeks)
            return refused(PlanReviewStatus.AUDIT_UNRESOLVED,
                "Optimized independent draft failed final review.",q.source.revision,audit,
                optimized.optimizationEvidence)
        return PlanReview(PlanReviewStatus.REVIEWABLE,q.source.revision,
            audit.structuralReview?.verifiedDraft,audit,
            "Optimized independent draft; source unchanged, explicit approval required.",
            optimizationEvidence=optimized.optimizationEvidence)
    }

    private fun refresh(command:PlanCommand.Refresh):PlanReview {
        val source=command.source
        if(command.expectedRevision!=source.revision)
            return refused(PlanReviewStatus.STALE_SOURCE,"The source revision changed.",source.revision)
        val audit=CustomCycleCoachAuditDomain.review(source,command.setup,
            command.catalog,command.coaching)
        return if(ready(audit))
            PlanReview(PlanReviewStatus.UNCHANGED,source.revision,null,audit,
                "Verification only: the supplied policy passed review; no prescriptions changed.")
        else refused(PlanReviewStatus.AUDIT_UNRESOLVED,
            "The supplied policy did not verify the saved program.",source.revision,audit)
    }
}
