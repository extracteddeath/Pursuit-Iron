package io.github.extracteddeath.pursuitiron.rebuild

import java.math.BigDecimal
import java.util.Collections

/**
 * G2: rank COMPLETE proposed cycle alternatives, never split labels alone.
 * This read-only evaluator delegates all hard constraints and athlete
 * permissions to the existing custom transition and full-cycle auditors.
 * The candidate producer remains a separate unfinished engineering gate.
 */
data class AdaptiveCycleOption(
    val optionId:String,
    val proposedCycle:CustomTrainingCycle
)

data class AdaptiveCycleOptionRequest(
    val approvedCycle:CustomTrainingCycle,
    val targetBlockId:String,
    val athleteSetup:AthleteSetupReview,
    val catalog:List<CatalogMovement>,
    val coaching:CustomCoachAuditInputs,
    val permissions:CustomCycleCoachPermissions=CustomCycleCoachPermissions(),
    val alternatives:List<AdaptiveCycleOption>,
    val prospectiveByOptionId:Map<String,ProspectiveBlockCoachingContext> =
        emptyMap(),
    /**
     * Explicit separately reviewed setup for the SOURCE target block.
     * Required after activating an adaptive split/gym change: historical
     * blocks retain their original context while the active block keeps its
     * previously approved prospective setup. Native ownership must verify
     * this context against its durable activation record.
     */
    val sourceProspectiveByBlockId:Map<String,ProspectiveBlockCoachingContext> =
        emptyMap()
)

enum class AdaptiveCycleOptionStatus {
    READY_FOR_REVIEW, UNCHANGED, PROSPECTIVE_REVIEW_REQUIRED,
    PERMISSION_REQUIRED, INVALID_CYCLE,
    COACH_POLICY_REQUIRED, COACH_AUDIT_FAILED
}

data class AdaptiveCycleOptionAssessment(
    val optionId:String,
    val status:AdaptiveCycleOptionStatus,
    val transition:CustomCycleTransitionReview?,
    val coachingAudit:CustomCoachAudit?,
    /** Comparable only after full audit and permission checks pass. */
    val qualityScore:List<BigDecimal>?,
    val explanation:String
) {
    val mayApplyAutomatically:Boolean get()=false
    val mayIssueWorkout:Boolean get()=false
}

enum class AdaptiveCycleComparisonStatus {
    SOURCE_UNRESOLVED, NO_FEASIBLE_ALTERNATIVE, OPTIONS_COMPARED,
    PROSPECTIVE_OPTIONS_ONLY
}
data class AdaptiveCycleComparison(
    val status:AdaptiveCycleComparisonStatus,
    val sourceAudit:CustomCoachAudit,
    val evaluated:List<AdaptiveCycleOptionAssessment>,
    val recommendedOptionId:String?,
    val candidatesChecked:Int,
    /** Future schedule candidates require separate acceptance. */
    val recommendedProspectiveOptionId:String?=null,
    /** A review-only exception for narrowly identified target-block
     * continuity defects; never permission to edit an issued week. */
    val sourceRepairRequired:Boolean=false
) {
    val mayApplyAutomatically:Boolean get()=false
    val mayIssueWorkout:Boolean get()=false
}

object AdaptiveCycleOptionReviewDomain {
    private const val MAX_OPTIONS=8
    private val id=Regex("^[A-Za-z0-9][A-Za-z0-9_:-]{0,79}$")
    private val zero=BigDecimal.ZERO
    private val weekPath=Regex("^week\\.(\\d+)(?:\\.|$)")
    private val repairableContinuity=setOf(
        CustomCoachIssueKind.UNJUSTIFIED_BLOCK_VOLUME_DROP,
        CustomCoachIssueKind.DIRECT_MUSCLE_DROP,
        CustomCoachIssueKind.UNJUSTIFIED_TRAINING_VOLUME_SPIKE,
        CustomCoachIssueKind.DIRECT_MUSCLE_SPIKE)

    /**
     * Permit full candidate review when the sole source defects are audited
     * continuity violations on the named target. Invalid athlete, gym,
     * missing policy, unrelated block defects or malformed source stay closed.
     * This is NEVER authority to change current/previously issued workouts.
     */
    private fun repairableSource(
        source:CustomCoachAudit,targetBlockId:String
    ):Boolean =
        source.status==CustomCoachAuditStatus.UNRESOLVED &&
        source.structuralReview?.verifiedDraft!=null &&
        source.issues.isNotEmpty() &&
        source.issues.all {issue->
            if(issue.kind !in repairableContinuity)false
            else {
                val weekNumber=weekPath.find(issue.location)
                    ?.groupValues?.get(1)?.toIntOrNull()
                weekNumber!=null && source.weeks.any {
                    it.absoluteWeek==weekNumber &&
                        it.blockId==targetBlockId &&
                        it.blockPurpose==CustomBlockPurpose.TRAINING
                }
            }
        }

    /** No other block, override, phase, goal or cycle authoring may move. */
    private fun confinedRepair(
        old:CustomTrainingCycle,new:CustomTrainingCycle,target:String
    ):Boolean {
        val before=old.blocks.singleOrNull {it.blockId==target}
            ?:return false
        val after=new.blocks.singleOrNull {it.blockId==target}
            ?:return false
        return before.purpose==CustomBlockPurpose.TRAINING &&
            after.purpose==CustomBlockPurpose.TRAINING &&
            before.phase==after.phase &&
            old.blocks.map {it.blockId}==new.blocks.map {it.blockId} &&
            old.blocks.filterNot {it.blockId==target}==
                new.blocks.filterNot {it.blockId==target} &&
            old.weekOverrides.filterKeys {it!=target}==
                new.weekOverrides.filterKeys {it!=target} &&
            old.goal==new.goal && old.authorNote==new.authorNote &&
            old.title==new.title
    }

    internal fun doseDeviation(
        weeks:List<CustomCoachWeekMeasurement>,policy:AuthoredGoalProgramPolicy
    ):BigDecimal=weeks.fold(zero){total,week->
        total.add(policy.selectedBounds.fold(zero){subtotal,bound->
            subtotal.add((week.totalSetCredits[bound.muscle] ?:zero).subtract(bound.mav).abs())
        })
    }

    private fun better(a:List<BigDecimal>,b:List<BigDecimal>):Boolean {
        for (i in a.indices) {
            val comparison=a[i].compareTo(b[i])
            if(comparison!=0)return comparison<0
        }
        return false
    }

    /**
     * Lexicographic soft score, only for independently audited candidates.
     * In strength/peak blocks, preserve the existing athlete-specific named
     * lift practice (measured across EVERY resolved week, including overrides)
     * before comparing proximity to explicitly authored muscle-dose targets.
     * No universal 2x frequency is imposed and no extra practice is invented.
     * Then compare goal-policy dose deviation, circular same-lift clustering,
     * slot churn, duration imbalance and change count. These are explainable
     * coaching preferences, not a scientific claim of global optimality.
     */
    private fun score(
        source:CustomTrainingCycle,proposed:CustomTrainingCycle,
        blockId:String,sourceAudit:CustomCoachAudit,
        audit:CustomCoachAudit,policy:AuthoredGoalProgramPolicy,
        changes:List<CustomCycleChange>
    ):List<BigDecimal> {
        val continuityLoss=if(policy.phase==TrainingPhase.HYPERTROPHY)
            zero else NamedLiftPracticeContinuityDomain.lostDays(
                sourceAudit.structuralReview,audit.structuralReview,
                blockId,policy.primaryLiftMinimumDays.keys)
        val weeks=audit.weeks.filter {
            it.blockId==blockId && it.blockPurpose==CustomBlockPurpose.TRAINING
        }
        val deviation=doseDeviation(weeks,policy)
        val newer=proposed.blocks.single {it.blockId==blockId}
        val older=source.blocks.single {it.blockId==blockId}
        var recovery=0
        val appearances=newer.days.flatMap {day ->
            day.slots.map {slot -> slot.exerciseId to day.weekday}
        }.groupBy({it.first},{it.second})
        for(days in appearances.values) {
            val sorted=days.distinct().sorted()
            if(sorted.size<=1)continue
            for(i in sorted.indices) {
                val gap=(if(i==sorted.lastIndex)sorted.first()+7
                    else sorted[i+1])-sorted[i]
                recovery+=when(gap) {1->100;2->20;else->0}
            }
        }
        val before=older.days.flatMap {day ->
            day.slots.map {slot ->
                day.weekday.toString()+":"+slot.slotId+":"+slot.exerciseId
            }
        }.toSet()
        val after=newer.days.flatMap {day ->
            day.slots.map {slot ->
                day.weekday.toString()+":"+slot.slotId+":"+slot.exerciseId
            }
        }.toSet()
        val churn=(before-after).size+(after-before).size
        val imbalance=weeks.sumOf {week ->
            val seconds=week.estimatedSecondsByDay.values.filterNotNull()
            if(seconds.isEmpty())0L
            else (seconds.maxOrNull() ?: 0L)-(seconds.minOrNull() ?: 0L)
        }
        return Collections.unmodifiableList(listOf(continuityLoss,deviation,
            BigDecimal(recovery),BigDecimal(churn),BigDecimal(imbalance),
            BigDecimal(changes.size)))
    }

    fun review(request:AdaptiveCycleOptionRequest):AdaptiveCycleComparison {
        require(id.matches(request.targetBlockId))
        require(request.alternatives.size<=MAX_OPTIONS)
        require(request.alternatives.all {id.matches(it.optionId)} &&
            request.alternatives.map {it.optionId}.distinct().size==
                request.alternatives.size)
        require(request.prospectiveByOptionId.keys.all {key->
            request.alternatives.any {it.optionId==key}
        })
        require(request.sourceProspectiveByBlockId.keys.all {
            it==request.targetBlockId
        })
        val source=request.approvedCycle
        val sourceAudit=CustomCycleCoachAuditDomain.review(
            source,request.athleteSetup,request.catalog,request.coaching,
            request.sourceProspectiveByBlockId)
        val sourceBlock=source.blocks.singleOrNull {
            it.blockId==request.targetBlockId
        }
        val needsRepair=repairableSource(sourceAudit,request.targetBlockId)
        if(sourceBlock==null ||
            (sourceAudit.status!=CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW &&
                !needsRepair))
            return AdaptiveCycleComparison(
                AdaptiveCycleComparisonStatus.SOURCE_UNRESOLVED,sourceAudit,
                emptyList(),null,0)
        val available=CustomExerciseAuthoringDomain.picker(
            request.athleteSetup,request.catalog).map {it.availability}
        val assessed=request.alternatives.map {option ->
            val prospective=request.prospectiveByOptionId[option.optionId]
            val retainedContext=request.sourceProspectiveByBlockId[request.targetBlockId]
            val effectiveContext=prospective ?:retainedContext
            val approvedPolicy=retainedContext?.policy ?:request.coaching.policiesByPhase[sourceBlock.phase]
            val candidatePolicy=effectiveContext?.policy ?:request.coaching.policiesByPhase[sourceBlock.phase]
            // A schedule or dosage review is not permission to remove a
            // named strength preference or downgrade exact days to minima.
            // Preference changes need their own explicit reviewed workflow.
            val strengthPreferenceConflict=approvedPolicy?.hasExactStrengthTargets==true &&
                (candidatePolicy?.hasExactStrengthTargets!=true ||
                    candidatePolicy.primaryLiftMinimumDays!=approvedPolicy.primaryLiftMinimumDays)
            val change=CustomCycleTransitionDomain.review(
                source,option.proposedCycle,available,
                CustomCycleEditOrigin.COACH_SUGGESTION,request.permissions)
            // Even a permitted structural edit is not a coached program:
            // audit every proposed week and inter-block transition.
            val audit=CustomCycleCoachAuditDomain.review(
                option.proposedCycle,request.athleteSetup,
                request.catalog,request.coaching,
                if(effectiveContext==null)emptyMap()
                else mapOf(request.targetBlockId to effectiveContext))
            val block=option.proposedCycle.blocks.singleOrNull {
                it.blockId==request.targetBlockId
            }
            val repairScopeInvalid=needsRepair &&
                !confinedRepair(source,option.proposedCycle,request.targetBlockId)
            val status=when {
                repairScopeInvalid ||
                    block==null || change.status in setOf(
                    CustomCycleTransitionStatus.INVALID_SOURCE_OR_CANDIDATE,
                    CustomCycleTransitionStatus.STALE_REVISION) ||
                    audit.status==CustomCoachAuditStatus.INVALID_SOURCE ->
                    AdaptiveCycleOptionStatus.INVALID_CYCLE
                strengthPreferenceConflict ->AdaptiveCycleOptionStatus.PERMISSION_REQUIRED
                audit.status==CustomCoachAuditStatus.COACHING_POLICY_REQUIRED ->
                    AdaptiveCycleOptionStatus.COACH_POLICY_REQUIRED
                audit.status!=CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW ->
                    AdaptiveCycleOptionStatus.COACH_AUDIT_FAILED
                change.status==CustomCycleTransitionStatus.PERMISSION_REQUIRED ->
                    AdaptiveCycleOptionStatus.PERMISSION_REQUIRED
                change.status==CustomCycleTransitionStatus.NO_CHANGE &&
                    prospective==null ->AdaptiveCycleOptionStatus.UNCHANGED
                prospective!=null ->
                    AdaptiveCycleOptionStatus.PROSPECTIVE_REVIEW_REQUIRED
                else -> AdaptiveCycleOptionStatus.READY_FOR_REVIEW
            }
            val eligible=status==AdaptiveCycleOptionStatus.READY_FOR_REVIEW ||
                status==AdaptiveCycleOptionStatus.UNCHANGED ||
                status==AdaptiveCycleOptionStatus.PROSPECTIVE_REVIEW_REQUIRED
            val policy=effectiveContext?.policy ?:
                block?.let {request.coaching.policiesByPhase[it.phase]}
            val quality=if(eligible && policy!=null)
                score(source,option.proposedCycle,request.targetBlockId,
                    sourceAudit,audit,policy,change.differences) else null
            val explanation=when(status) {
                AdaptiveCycleOptionStatus.READY_FOR_REVIEW ->
                    "Audited option: requires explicit athlete approval."
                AdaptiveCycleOptionStatus.UNCHANGED ->
                    "Keep this block; no training targets changed."
                AdaptiveCycleOptionStatus.PROSPECTIVE_REVIEW_REQUIRED ->
                    "Audited future schedule, but changing the approved split or training days still requires explicit athlete acceptance."
                AdaptiveCycleOptionStatus.PERMISSION_REQUIRED ->
                    if(strengthPreferenceConflict)
                        "The candidate changes reviewed exact strength priorities. Review and confirm those preferences separately before adapting the block."
                    else "Missing adaptive permissions: "+
                        change.blockedKinds.joinToString(",") {it.name}
                AdaptiveCycleOptionStatus.INVALID_CYCLE ->
                    if(repairScopeInvalid)
                        "A continuity repair may only modify the target block and its own overrides, never another block, phase, or cycle identity."
                    else "Invalid cycle identity, revision, exercises or equipment."
                AdaptiveCycleOptionStatus.COACH_POLICY_REQUIRED ->
                    "Missing phase policy or training-volume continuity limits."
                AdaptiveCycleOptionStatus.COACH_AUDIT_FAILED ->
                    "Full-cycle schedule, dose, time or continuity audit failed."
            }
            AdaptiveCycleOptionAssessment(option.optionId,status,
                change,audit,quality,explanation)
        }
        val ranking=Comparator<AdaptiveCycleOptionAssessment> {a,b ->
            val x=checkNotNull(a.qualityScore)
            val y=checkNotNull(b.qualityScore)
            when {
                better(x,y)->-1
                better(y,x)->1
                else->a.optionId.compareTo(b.optionId)
            }
        }
        val eligible=assessed.filter {
            it.qualityScore!=null &&
                it.status!=AdaptiveCycleOptionStatus.PROSPECTIVE_REVIEW_REQUIRED
        }
        val future=assessed.filter {
            it.qualityScore!=null &&
                it.status==AdaptiveCycleOptionStatus.PROSPECTIVE_REVIEW_REQUIRED
        }
        val best=eligible.minWithOrNull(ranking)
        val futureBest=future.minWithOrNull(ranking)
        return AdaptiveCycleComparison(
            when {
                best!=null ->AdaptiveCycleComparisonStatus.OPTIONS_COMPARED
                futureBest!=null ->
                    AdaptiveCycleComparisonStatus.PROSPECTIVE_OPTIONS_ONLY
                else ->AdaptiveCycleComparisonStatus.NO_FEASIBLE_ALTERNATIVE
            },
            sourceAudit,Collections.unmodifiableList(assessed),
            best?.optionId,assessed.size,futureBest?.optionId,
            sourceRepairRequired=needsRepair)
    }
}

/**
 * Whole-cycle optimization review, confined to explicitly selected,
 * entirely unstarted training blocks. Candidate blocks come from the
 * existing generator, not a second planner. This does not authenticate
 * historical/prepared/issued week evidence or authorize a native write.
 */
object ReviewedWholeCycleOptimizationDomain {
    private val meaningfulMuscleDose = BigDecimal(6)

    // Same-phase Optimize preserves established work. These review floors
    // are separate from the phase audit and its athlete-specific MEV/MRV.
    private fun retainsDose(
        before:CustomCoachWeekMeasurement,
        after:CustomCoachWeekMeasurement
    ):Boolean {
        if(before.blockId!=after.blockId || before.phase!=after.phase ||
            after.blockPurpose!=CustomBlockPurpose.TRAINING)return false
        val totalFloor=if(before.phase==TrainingPhase.HYPERTROPHY)85 else 70
        if(before.workingSets>=16 && after.workingSets*100<before.workingSets*totalFloor)
            return false
        val muscleFloor=if(before.phase==TrainingPhase.PEAK)BigDecimal("0.50")
            else BigDecimal("0.75")
        return before.totalSetCredits.all{(muscle,dose)->
            dose<meaningfulMuscleDose ||
                (after.totalSetCredits[muscle] ?:BigDecimal.ZERO)>=dose.multiply(muscleFloor)
        } && before.directSets.all{(muscle,dose)->
            dose<meaningfulMuscleDose ||
                (after.directSets[muscle] ?:BigDecimal.ZERO)>=dose.multiply(muscleFloor)
        }
    }

    fun review(
        source:CustomTrainingCycle,
        replacements:List<CustomTrainingBlock>,
        setup:AthleteSetupReview,
        catalog:List<CatalogMovement>,
        inputs:CustomCoachAuditInputs,
        permissions:CustomCycleCoachPermissions,
        lastProtectedAbsoluteWeek:Int,
        allowRemainingWeeks:Boolean=false
    ):CustomTrainingCycle? {
        if(source.revision !in 1..9_007_199_254_740_990L ||
            lastProtectedAbsoluteWeek !in 0..104 ||
            replacements.isEmpty() || replacements.size>source.blocks.size ||
            replacements.map{it.blockId}.distinct().size!=replacements.size)return null
        val selected=replacements.associateBy{it.blockId}
        if(selected.keys.any{id->source.blocks.none{it.blockId==id}})return null
        val originalAudit=CustomCycleCoachAuditDomain.review(source,setup,catalog,inputs)
        if(originalAudit.status!=CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW)return null
        val templates=linkedMapOf<String,CustomTrainingBlock>()
        val overrides=source.weekOverrides.toMutableMap()
        var firstWeek=1
        for(old in source.blocks) {
            val next=selected[old.blockId]
            if(next!=null) {
                val started=firstWeek<=lastProtectedAbsoluteWeek
                if((started && (!allowRemainingWeeks ||
                        firstWeek+old.weeks-1<=lastProtectedAbsoluteWeek ||
                        !permissions.adaptWeekOverrides)) ||
                    old.purpose!=CustomBlockPurpose.TRAINING ||
                    next.copy(days=old.days)!=old ||
                    old.days.map{it.weekday to it.purpose}!=next.days.map{it.weekday to it.purpose} ||
                    source.weekOverrides[old.blockId].orEmpty().any{
                        !started || firstWeek+it.weekInBlock-1>lastProtectedAbsoluteWeek
                    })return null
                for(day in old.days) {
                    val updated=next.days.singleOrNull{it.weekday==day.weekday} ?:return null
                    for(slot in day.slots) {
                        val protected=slot.pinned || slot.attachmentId!=null ||
                            slot.machineInstanceId!=null || slot.progressionMethod!=null ||
                            slot.supersetGroup!=null || slot.coachNote.isNotBlank() ||
                            slot.sets.any{it.amplifier!=null || it.exactRepTarget!=null ||
                                it.percentageIntent!=null}
                        if(protected && updated.slots.singleOrNull{it.slotId==slot.slotId}!=slot)
                            return null
                    }
                }
                if(started) {
                    // Retain the entire template and every protected week.
                    // The current partial week is deliberately protected too.
                    val added=mutableListOf<CustomWeekSlotOverride>()
                    for((prior,updated) in old.days.zip(next.days)) {
                        if(updated.copy(slots=prior.slots)!=prior ||
                            prior.slots.size!=updated.slots.size)return null
                        for((a,b) in prior.slots.zip(updated.slots)) {
                            if(b.copy(sets=a.sets)!=a)return null
                            if(a.sets==b.sets)continue
                            for(week in (lastProtectedAbsoluteWeek-firstWeek+2)..old.weeks)
                                added+=CustomWeekSlotOverride(week,prior.weekday,a.slotId,
                                    Collections.unmodifiableList(b.sets.toList()))
                        }
                    }
                    if(added.isNotEmpty())overrides[old.blockId]=Collections.unmodifiableList(
                        (source.weekOverrides[old.blockId].orEmpty()+added)
                            .sortedWith(compareBy<CustomWeekSlotOverride>{it.weekInBlock}
                            .thenBy{it.weekday}.thenBy{it.slotId}))
                } else templates[old.blockId]=next
            }
            firstWeek+=old.weeks
        }
        val candidate=source.copy(revision=source.revision+1,
            blocks=Collections.unmodifiableList(source.blocks.map{templates[it.blockId] ?:it}),
            weekOverrides=Collections.unmodifiableMap(overrides))
        val available=CustomExerciseAuthoringDomain.picker(setup,catalog).map{it.availability}
        val transition=CustomCycleTransitionDomain.review(source,candidate,available,
            CustomCycleEditOrigin.COACH_SUGGESTION,permissions)
        if(transition.status!=CustomCycleTransitionStatus.READY_FOR_ATHLETE_REVIEW)return null
        val audit=CustomCycleCoachAuditDomain.review(candidate,setup,catalog,inputs)
        if(audit.status!=CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW ||
            audit.issues.isNotEmpty())return null
        val candidateWeeks=audit.weeks.associateBy{it.absoluteWeek}
        val preserved=originalAudit.weeks.filter{
            it.blockId in selected && it.absoluteWeek>lastProtectedAbsoluteWeek &&
                it.blockPurpose==CustomBlockPurpose.TRAINING
        }.all{prior->
            candidateWeeks[prior.absoluteWeek]?.let{retainsDose(prior,it)}==true
        }
        return candidate.takeIf{preserved}
    }
}

/**
 * Bounded deterministic volume candidate producer. Reuses the adaptive
 * dose objective and whole-cycle review; never creates load or roster
 * prescriptions. A strictly better audited dose score is required.
 * Peak and recovery templates remain unchanged.
 */
enum class GeneratedWholeCycleVolumeStatus {
    IMPROVEMENT_FOUND, DOSE_TARGET_MET, NO_IMPROVEMENT_FOUND,
    NO_ELIGIBLE_EDITS, NO_FEASIBLE_EDIT, SEARCH_LIMIT_REACHED,
    SOURCE_UNRESOLVED, PERMISSION_REQUIRED
}
data class GeneratedWholeCycleVolumeReview(
    val status:GeneratedWholeCycleVolumeStatus,
    val replacements:List<CustomTrainingBlock>,
    val candidatesReviewed:Int,
    val feasibleCandidates:Int
)

object GeneratedWholeCycleVolumeOptimizationDomain {
    const val MAX_REVIEWS=32
    const val MAX_EDITS=4

    fun propose(
        source:CustomTrainingCycle,setup:AthleteSetupReview,catalog:List<CatalogMovement>,
        inputs:CustomCoachAuditInputs,permissions:CustomCycleCoachPermissions,
        protectedThroughWeek:Int,includeRemainingWeeks:Boolean
    ):List<CustomTrainingBlock> = evaluate(source,setup,catalog,inputs,permissions,
        protectedThroughWeek,includeRemainingWeeks).replacements

    fun evaluate(
        source:CustomTrainingCycle,setup:AthleteSetupReview,catalog:List<CatalogMovement>,
        inputs:CustomCoachAuditInputs,permissions:CustomCycleCoachPermissions,
        protectedThroughWeek:Int,includeRemainingWeeks:Boolean
    ):GeneratedWholeCycleVolumeReview {
        if(!permissions.adaptSetCount)return GeneratedWholeCycleVolumeReview(
            GeneratedWholeCycleVolumeStatus.PERMISSION_REQUIRED,emptyList(),0,0)
        val baseline=CustomCycleCoachAuditDomain.review(source,setup,catalog,inputs)
        if(protectedThroughWeek !in 0..104 ||
            baseline.status!=CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW)
            return GeneratedWholeCycleVolumeReview(GeneratedWholeCycleVolumeStatus.SOURCE_UNRESOLVED,emptyList(),0,0)
        fun score(audit:CustomCoachAudit):BigDecimal=audit.weeks
            .filter{it.blockPurpose==CustomBlockPurpose.TRAINING}
            .groupBy{it.phase}.entries.fold(BigDecimal.ZERO){sum,(phase,weeks)->
                sum.add(AdaptiveCycleOptionReviewDomain.doseDeviation(weeks,
                    checkNotNull(inputs.policiesByPhase[phase])))
            }
        var bestScore=score(baseline)
        var selected=emptyMap<String,CustomTrainingBlock>()
        var reviews=0
        var feasible=0
        fun result():GeneratedWholeCycleVolumeReview {
            val replacements=Collections.unmodifiableList(source.blocks.mapNotNull{selected[it.blockId]})
            val status=when {
                replacements.isNotEmpty()->GeneratedWholeCycleVolumeStatus.IMPROVEMENT_FOUND
                bestScore.signum()==0->GeneratedWholeCycleVolumeStatus.DOSE_TARGET_MET
                reviews==0->GeneratedWholeCycleVolumeStatus.NO_ELIGIBLE_EDITS
                reviews>=MAX_REVIEWS->GeneratedWholeCycleVolumeStatus.SEARCH_LIMIT_REACHED
                feasible==0->GeneratedWholeCycleVolumeStatus.NO_FEASIBLE_EDIT
                else->GeneratedWholeCycleVolumeStatus.NO_IMPROVEMENT_FOUND
            }
            return GeneratedWholeCycleVolumeReview(status,replacements,reviews,feasible)
        }
        if(bestScore.signum()==0)return result()
        repeat(MAX_EDITS) {
            var winner:Map<String,CustomTrainingBlock>?=null
            var winnerScore=bestScore
            for(original in source.blocks) {
                if(reviews>=MAX_REVIEWS)break
                if(original.purpose!=CustomBlockPurpose.TRAINING ||
                    original.phase==TrainingPhase.PEAK)continue
                val firstWeek=source.blocks.takeWhile{it.blockId!=original.blockId}.sumOf{it.weeks}+1
                if(firstWeek+original.weeks-1<=protectedThroughWeek ||
                    firstWeek<=protectedThroughWeek && (!includeRemainingWeeks || !permissions.adaptWeekOverrides) ||
                    source.weekOverrides[original.blockId].orEmpty().any{
                        firstWeek+it.weekInBlock-1>protectedThroughWeek
                    })continue
                val current=selected[original.blockId] ?:original
                for((dayIndex,day) in current.days.withIndex()) {
                    if(reviews>=MAX_REVIEWS)break
                    for((slotIndex,slot) in day.slots.withIndex()) {
                        if(reviews>=MAX_REVIEWS)break
                        if(slot.role!=ComposerRole.ACCESSORY || slot.pinned ||
                            slot.attachmentId!=null || slot.machineInstanceId!=null ||
                            slot.progressionMethod!=null || slot.supersetGroup!=null ||
                            slot.coachNote.isNotBlank() || slot.sets.any{
                                it.amplifier!=null || it.exactRepTarget!=null || it.percentageIntent!=null
                            })continue
                        val last=slot.sets.lastOrNull()?.takeIf{it.type==DraftSetType.WORKING} ?:continue
                        val working=slot.sets.count{it.type==DraftSetType.WORKING}
                        val variants=buildList {
                            if(slot.sets.size<20)add(slot.sets+last)
                            if(working>2)add(slot.sets.dropLast(1))
                        }
                        for(sets in variants) {
                            if(reviews>=MAX_REVIEWS)break
                            val updatedDay=day.copy(slots=day.slots.mapIndexed{i,s->
                                if(i==slotIndex)s.copy(sets=sets) else s})
                            val updated=current.copy(days=current.days.mapIndexed{i,d->
                                if(i==dayIndex)updatedDay else d})
                            val choices=selected+(original.blockId to updated)
                            reviews++
                            val candidate=ReviewedWholeCycleOptimizationDomain.review(
                                source,choices.values.toList(),setup,catalog,inputs,permissions,
                                protectedThroughWeek,includeRemainingWeeks) ?:continue
                            val audit=CustomCycleCoachAuditDomain.review(candidate,setup,catalog,inputs)
                            if(audit.status!=CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW)continue
                            feasible++
                            val value=score(audit)
                            if(value<winnerScore) {
                                winnerScore=value
                                winner=choices
                            }
                        }
                    }
                }
            }
            val found=winner ?:return result()
            selected=found
            bestScore=winnerScore
            if(bestScore.signum()==0)return result()
        }
        return result()
    }
}
