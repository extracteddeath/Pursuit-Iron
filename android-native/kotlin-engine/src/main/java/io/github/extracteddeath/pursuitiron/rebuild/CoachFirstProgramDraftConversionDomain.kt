package io.github.extracteddeath.pursuitiron.rebuild

import java.util.Collections
import java.math.BigDecimal

/**
 * Convert a FULLY audited first-program prescription to the EXISTING custom
 * training-cycle draft format. It does not create another program owner and
 * it does not approve or issue workouts. The native host must re-review the
 * current athlete/gym source, verify a shown preview and perform a fenced CAS
 * save after explicit athlete confirmation.
 */
enum class FirstProgramDraftStatus {
    READY_FOR_SAVING_DRAFT, INCOMPLETE_SOURCE, UNRESOLVED_PRESCRIPTION,
    CYCLE_REVIEW_FAILED
}
data class FirstProgramDraftReview(
    val status:FirstProgramDraftStatus,
    val cycle:CustomTrainingCycle?,
    val reason:String,
    /** Complete reviewed per-slot baseline/specialist progression assignments.
     * Not persisted or activated until a separate native owner handoff. */
    val progressionPlan:ProgramProgressionPlan.Ready?=null,
    /** Full-cycle audited optional-finisher estimates keyed by the original
     * generated day index. Empty when no optional full-cycle review ran. */
    val auditedMinutesByDayIndex:Map<Int,Long> = emptyMap()
) {
    val mayIssueWorkout:Boolean get()=false
    val mayApproveProgram:Boolean get()=false
}
object CoachFirstProgramDraftConversionDomain {
    private val id=Regex("^[A-Za-z0-9][A-Za-z0-9_:-]{0,79}$")

    /**
     * Review inputs from the EXACT generated policy and already audited
     * per-weekday non-set time. This is not a newly inferred coach threshold.
     * A custom-program edit invalidates this handoff; it must be re-audited.
     */
    fun policyForInitialFullCycleReview(
        reviewed:FirstProgramStartReview,
        setup:AthleteSetupReview
    ):CustomCoachAuditInputs? {
        val athlete=setup.reviewed ?:return null
        val generated=reviewed.generation ?:return null
        val policy=reviewed.policy ?:return null
        val draft=reviewed.prescription ?:return null
        val request=generated.candidate?.catalogReview?.composedRequest
            ?:return null
        if(!setup.mayReviewProgramCandidate ||
            reviewed.status!=FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW ||
            generated.status!=AthleteGenerationStatus.GENERATED_FOR_REVIEW ||
            draft.status!=PrescriptionDraftStatus.COMPLETE_FOR_REVIEW ||
            draft.composer.visits!=generated.candidate?.catalogReview?.draft?.visits ||
            policy.athleteId!=athlete.athleteProfileId ||
            policy.athleteRevision!=athlete.profileRevision ||
            policy.goal!=athlete.goal ||
            policy.experience!=athlete.experience ||
            policy.split!=athlete.split ||
            policy.trainingDays!=athlete.trainingWeekdays.size ||
            request.days.map{it.calendarDay}.toSet()!=athlete.trainingWeekdays)
            return null
        val time=request.days.associate{day->
            day.calendarDay to day.window.declaredNonSetSeconds
        }
        if(time.size!=athlete.trainingWeekdays.size)
            return null
        return CustomCoachAuditInputs(
            policiesByPhase=mapOf(policy.phase to policy),
            nonSetSecondsByWeekday=Collections.unmodifiableMap(time),
            continuityPolicy=if(policy.phase==TrainingPhase.PEAK &&
                policy.policyId==CoachFirstProgramStartDomain.V15_POLICY_VERSION)
                CustomCoachVolumeContinuityPolicy(BigDecimal("0.20"),BigDecimal("0.34"))
            else null)
    }

    /** Present the EXISTING full-cycle audit, never independently add mini-set
     * or rest estimates in Compose. A missing audited day is not a zero. */
    internal fun auditedFirstWeekMinutes(
        audit:CustomCoachAudit,dayIndexToWeekday:Map<Int,Int>
    ):Map<Int,Long>? {
        if(audit.status!=CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW ||
            audit.issues.isNotEmpty() || dayIndexToWeekday.isEmpty() ||
            dayIndexToWeekday.keys.any{it<0} ||
            dayIndexToWeekday.values.toSet().size!=dayIndexToWeekday.size)return null
        val week=audit.weeks.singleOrNull{it.absoluteWeek==1} ?:return null
        if(week.estimatedSecondsByDay.keys!=dayIndexToWeekday.values.toSet())return null
        val result=linkedMapOf<Int,Long>()
        for((index,weekday) in dayIndexToWeekday) {
            val seconds=week.estimatedSecondsByDay[weekday] ?:return null
            if(seconds !in 1..10_000_000L)return null
            result[index]=(seconds+59L)/60L
        }
        return Collections.unmodifiableMap(result)
    }

    /** Only a fresh v15 generated peak is eligible. Existing authored,
     * issued and historical prescriptions never enter this route. Reuse
     * the persisted week override format and independently audit every
     * proposed reduction against the exact source policy and inventory.
     * Conservative planning ceilings are provisional; no issuance here. */
    internal fun taperedPeakForReview(
        cycle:CustomTrainingCycle,
        setup:AthleteSetupReview,
        catalog:List<CatalogMovement>,
        inputs:CustomCoachAuditInputs
    ):CustomTrainingCycle? {
        val block=cycle.blocks.singleOrNull() ?:return null
        if(block.phase!=TrainingPhase.PEAK || block.purpose!=CustomBlockPurpose.TRAINING ||
            block.weeks !in 2..4 || cycle.weekOverrides.isNotEmpty() ||
            inputs.policiesByPhase[TrainingPhase.PEAK]?.policyId!=
                CoachFirstProgramStartDomain.V15_POLICY_VERSION ||
            inputs.continuityPolicy==null)return null
        fun audit(candidate:CustomTrainingCycle)=runCatching {
            CustomCycleCoachAuditDomain.review(candidate,setup,catalog,inputs)
        }.getOrNull()?.takeIf {
            it.status==CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW &&
                it.issues.isEmpty() && it.weeks.size==block.weeks
        }
        val opening=audit(cycle) ?:return null
        val openingSets=opening.weeks.first().workingSets
        var current=cycle
        // Keep two useful accessory sets where possible. Primary/secondary,
        // pinned and amplified visits are untouched, as are physical loads
        // and warmups. Each successive week must genuinely reduce work.
        for(week in 2..block.weeks) {
            val before=audit(current) ?:return null
            val recipe=before.structuralReview?.let {
                CustomTrainingCycleDomain.week(it,week)
            } ?:return null
            val slots=recipe.days.flatMap {day->day.slots.map {day.weekday to it}}
                .filter {(_,slot)->slot.role==ComposerRole.ACCESSORY && !slot.pinned &&
                    slot.sets.count{it.type==DraftSetType.WORKING}>2 &&
                    slot.sets.none{it.amplifier!=null}}
                .sortedWith(compareByDescending<Pair<Int,CustomExerciseSlot>> {
                    it.second.sets.count{set->set.type==DraftSetType.WORKING}
                }.thenBy{it.first}.thenBy{it.second.slotId})
            var accepted=0
            val desired=(openingSets/12).coerceIn(1,4)
            for((weekday,slot) in slots.take(24)) {
                if(accepted>=desired)break
                val finalWorking=slot.sets.indexOfLast {it.type==DraftSetType.WORKING}
                if(finalWorking<0)continue
                val revised=slot.sets.filterIndexed {i,_->i!=finalWorking}
                val additions=(week..block.weeks).map {w->
                    CustomWeekSlotOverride(w,weekday,slot.slotId,revised)
                }
                val existing=current.weekOverrides[block.blockId].orEmpty()
                    .filterNot {edit->edit.weekInBlock>=week &&
                        edit.weekday==weekday && edit.slotId==slot.slotId}
                val candidate=current.copy(weekOverrides=mapOf(
                    block.blockId to Collections.unmodifiableList(existing+additions)))
                val checked=audit(candidate) ?:continue
                if(checked.weeks.zipWithNext().any {(left,right)->
                    right.workingSets>left.workingSets
                })continue
                current=candidate
                accepted++
            }
            if(accepted==0)return null
        }
        val final=audit(current) ?:return null
        if(final.weeks.zipWithNext().any {(left,right)->right.workingSets>=left.workingSets})
            return null
        return current
    }

    /** Older first-program drafts saved the order in their calibration only. */
    fun matchesColdReplay(saved:CustomTrainingCycle,replayed:CustomTrainingCycle):Boolean {
        if(saved==replayed)return true
        val block=replayed.blocks.singleOrNull() ?:return false
        val split=block.split as? CustomSplitIdentity.Named ?:return false
        if(split.fiveDayOrder==null)return false
        return saved==replayed.copy(blocks=listOf(block.copy(
            split=split.copy(fiveDayOrder=null))))
    }

    fun propose(
        reviewed:FirstProgramStartReview,
        setup:AthleteSetupReview,
        curatedCatalog:List<CatalogMovement>,
        cycleId:String,
        title:String,
        firstBlockWeeks:Int,
        includeMyoFinisher:Boolean=false,
        optionalFinisher:CustomAmplifierKind?=null
    ):FirstProgramDraftReview {
        fun reject(status:FirstProgramDraftStatus,message:String)=
            FirstProgramDraftReview(status,null,message)
        val athlete=setup.reviewed
        val generated=reviewed.generation
        val prescribed=reviewed.prescription
        val composed=generated?.candidate?.catalogReview?.composedRequest
        val selected=generated?.candidate?.catalogReview?.draft
        val policy=reviewed.policy
        if(athlete==null || !setup.mayReviewProgramCandidate ||
            !id.matches(cycleId) || title.isBlank() || title.length>120 ||
            firstBlockWeeks !in 1..52 || policy==null ||
            policy.athleteId!=athlete.athleteProfileId ||
            policy.athleteRevision!=athlete.profileRevision ||
            policy.goal!=athlete.goal || policy.split!=athlete.split)
            return reject(FirstProgramDraftStatus.INCOMPLETE_SOURCE,
                "The verified athlete, program identity, or starting policy is missing.")
        if(reviewed.status!=FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW ||
            generated==null ||
            generated.status!=AthleteGenerationStatus.GENERATED_FOR_REVIEW ||
            prescribed==null || composed==null || selected==null ||
            prescribed.status!=PrescriptionDraftStatus.COMPLETE_FOR_REVIEW ||
            prescribed.composer.visits!=selected.visits ||
            prescribed.sessions.size!=athlete.trainingWeekdays.size ||
            prescribed.finalAudit?.satisfiesDeclaredHardConstraints!=true ||
            prescribed.finalAudit?.daysOutsidePreferredWindow?.isNotEmpty()!=false ||
            prescribed.sessions.any {it.exercises.isEmpty() ||
                it.exercises.any {e->e.sets.none {s->
                    s.type==DraftSetType.WORKING
                }} })
            return reject(FirstProgramDraftStatus.UNRESOLVED_PRESCRIPTION,
                "The original generated exercise, muscle-dose, time or set review is incomplete.")
        val fixedOrder=reviewed.fiveDayOrder
        if(fixedOrder!=null && (athlete.split!=ComposerSplit.ULPPL ||
            composed.days.sortedBy {it.calendarDay}.map {it.focus}!=fixedOrder.focuses))
            return reject(FirstProgramDraftStatus.UNRESOLVED_PRESCRIPTION,
                "The reviewed workout days do not match the chosen split order.")
        if(includeMyoFinisher && optionalFinisher!=null)
            return reject(FirstProgramDraftStatus.UNRESOLVED_PRESCRIPTION,"Choose only one optional finisher.")
        val finisherProposal=if(includeMyoFinisher) {
            val choice=CoachFirstProgramMyoFinisherDomain.recommend(
                prescribed.sessions,curatedCatalog,policy.phase,athlete.experience)
                ?:return reject(FirstProgramDraftStatus.UNRESOLVED_PRESCRIPTION,
                    "No reviewed stable isolation accessory with 12–20 reps and suitable effort is available for optional myo-reps.")
            FirstProgramFinisherProposal(choice,CoachFirstProgramMyoFinisherDomain.prescribedTechnique())
        } else if(optionalFinisher!=null)
            CoachFirstProgramMyoFinisherDomain.recommendTechnique(prescribed.sessions,curatedCatalog,
                policy.phase,athlete.experience,athlete.gym.confirmedStock,optionalFinisher)
                ?:return reject(FirstProgramDraftStatus.UNRESOLVED_PRESCRIPTION,
                    "No compatible final working set with verified stock is available for the selected technique.")
        else null
        val finisher=finisherProposal?.choice
        // A source-authored required PRIMARY visit may be a companion
        // skill sharing a session with the named main lift (e.g. ULPPL
        // squat + conventional deadlift). It must survive conversion into
        // four-month custom/adaptive blocks as an athlete-protected slot,
        // not become removable just because it isn't the day header.
        val hardPinnedPrimaryIds=composed.exercises.filter {
            it.role==ComposerRole.PRIMARY && it.requiredVisits>0
        }.map{it.exerciseId}.toSet()
        val days=prescribed.sessions.map {session->
            val day=composed.days.getOrNull(session.dayIndex)
                ?:return reject(FirstProgramDraftStatus.UNRESOLVED_PRESCRIPTION,
                    "A workout day is missing from the generated calendar.")
            CustomTrainingDay(
                day.calendarDay,
                day.focus.name.replace('_',' ').lowercase()
                    .replaceFirstChar{it.uppercase()},
                session.purpose,
                Collections.unmodifiableList(
                    session.exercises.mapIndexed {index,exercise ->
                        CustomExerciseSlot(
                            "first_${day.calendarDay}_${index}",
                            exercise.exerciseId,exercise.role,
                            Collections.unmodifiableList(exercise.sets.mapIndexed {setIndex,set ->
                                CustomAuthoredSet(
                                    set.type,set.load,set.targetReps,
                                    set.targetRir,set.activeSeconds,
                                    set.restSeconds,
                                    amplifier=if(finisher?.dayIndex==session.dayIndex &&
                                        finisher.exerciseIndex==index &&
                                        finisher.exerciseId==exercise.exerciseId &&
                                        finisher.setIndex==setIndex &&
                                        finisher.setKey==set.stableSetKey)
                                        finisherProposal?.technique
                                    else null)
                            }),
                            pinned=exercise.role==ComposerRole.PRIMARY &&
                                (exercise.exerciseId in hardPinnedPrimaryIds ||
                                    generated.intents.any { intent ->
                                        intent.weekday==day.calendarDay &&
                                            intent.requiredPrimaryExerciseId==exercise.exerciseId
                                    }))
                    }))
        }
        val next=CustomTrainingCycle(
            cycleId,1,athlete.athleteProfileId,athlete.goal,title,
            listOf(CustomTrainingBlock(
                "first-block","Starting block",policy.phase,
                CustomBlockPurpose.TRAINING,firstBlockWeeks,
                CustomSplitIdentity.Named(athlete.split,fixedOrder),
                Collections.unmodifiableList(days))),
            authorNote="Provisional ${policy.policyId} plan. Review training responses and actual fatigue before advancing."
        )
        val available=CustomExerciseAuthoringDomain.picker(setup,curatedCatalog)
            .map{it.availability}
        val complete=runCatching {
            CustomTrainingCycleDomain.review(next,available)
        }.getOrNull()
        if(complete?.verifiedDraft==null)
            return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                "The generated week did not pass the independent native custom-cycle inventory/structure review.")
        val auditedMinutes=if(finisherProposal!=null) {
            val inputs=policyForInitialFullCycleReview(reviewed,setup)
                ?:return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                    "The original first-program coaching policy is unavailable.")
            val audit=runCatching {
                CustomCycleCoachAuditDomain.review(next,setup,curatedCatalog,inputs)
            }.getOrNull()
            if(audit?.status!=CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW ||
                audit.issues.isNotEmpty())
                return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                    "The optional finisher exceeds the current full-cycle coaching, fatigue or session-time review; use straight sets instead.")
            auditedFirstWeekMinutes(audit,prescribed.sessions.associate {
                it.dayIndex to composed.days[it.dayIndex].calendarDay
            }) ?:return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                "The optional finisher's complete reviewed day durations are unavailable.")
        } else emptyMap()
        // A generator must account for the progression route of EVERY saved
        // slot. Do this only after the fully-authored cycle passed inventory
        // and source review; never guess a weight from an unreviewed draft.
        val weeklyIntent=policy.policyId in setOf(
            CoachFirstProgramStartDomain.POLICY_VERSION,
            CoachFirstProgramStartDomain.V15_POLICY_VERSION)
        val reviewedAuto=weeklyIntent || policy.policyId==CoachFirstProgramStartDomain.V13_POLICY_VERSION
        // A v15 taper owns real weekly prescriptions. Review the final
        // authored source before assigning routes, so an accessory with a
        // taper override is not compared to its former untapered hold.
        val reviewedSource=if(policy.policyId==CoachFirstProgramStartDomain.V15_POLICY_VERSION &&
            policy.phase==TrainingPhase.PEAK && firstBlockWeeks>1) {
            val inputs=policyForInitialFullCycleReview(reviewed,setup)
                ?:return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                    "The versioned peak continuity policy is missing.")
            taperedPeakForReview(next,setup,curatedCatalog,inputs)
                ?:return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                    "A progressive 2–4 week peak cannot preserve the reviewed muscle dose, frequency and time constraints. Review the phase length or targets; a flat block is not a tapered peak.")
        } else next
        val progressionPlan=BasicProgramProgressionPlanDomain.review(
            reviewedSource,reviewedCatalog=curatedCatalog.associateBy{it.exerciseId},
            experience=athlete.experience,reviewedAuto=reviewedAuto)
            as? ProgramProgressionPlan.Ready
            ?:return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                "A complete source-bound progression plan could not be assigned.")
        if(progressionPlan.assignments.size !=
            reviewedSource.blocks.sumOf{block->block.days.sumOf{day->day.slots.size}})
            return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                "A generated exercise was left without an explicit progression route.")

        // Freeze the selected *method* in the very same cycle DTO saved by
        // the authenticated native draft store. A transient preview-only
        // map would disappear after cold launch, letting Auto silently pick
        // a different progression. Special/peak/periodized visits remain
        // null: these are authored source schemes, not basic overload.
        // Historical v1–v11 generated programs are frozen source receipts.
        // Their authored custom-cycle bytes and approval fingerprints must
        // remain identical on cold replay. Only explicitly versioned v12+
        // generation persists methods into its actual saved slot records.
        val persistChoices=reviewedAuto || policy.policyId==
            CoachFirstProgramStartDomain.V12_POLICY_VERSION
        fun storedMethod(decision:ProgramProgressionAssignment):SavedProgressionMethod? =
            if(weeklyIntent && decision.weeklyAutoEligible)SavedProgressionMethod.AUTO
            else BasicProgramProgressionPlanDomain.savedChoice(decision)
        val selectedByKey=progressionPlan.assignments.associateBy{it.key}
        val persistedBlocks=reviewedSource.blocks.map{block->
            val savedDays=block.days.map{day->
                val savedSlots=day.slots.map{slot->
                    val key=ProgramProgressionSlotKey(
                        block.blockId,day.weekday,slot.slotId)
                    val decision=selectedByKey[key]
                        ?:return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                            "A generated slot has no source-linked progression decision.")
                    if(persistChoices) {
                        val selectedMethod=storedMethod(decision)
                        // Newly generated source AUTHORIZES the starting rung
                        // explicitly. The rep floor is a conservative, reviewed
                        // initial prescription chosen at program construction,
                        // never an inferred historical target on cold replay.
                        val initializesReps=selectedMethod in setOf(
                            SavedProgressionMethod.REP_TARGETS,
                            SavedProgressionMethod.LADDER,
                            SavedProgressionMethod.BODYWEIGHT_REPS)
                        slot.copy(progressionMethod=selectedMethod,
                            sets=if(initializesReps)Collections.unmodifiableList(
                                slot.sets.map{set->
                                    if(set.type==DraftSetType.WORKING && set.exactRepTarget==null)
                                        set.copy(exactRepTarget=set.reps.minimum)
                                    else set
                                }) else slot.sets)
                    } else slot
                }
                day.copy(slots=Collections.unmodifiableList(savedSlots))
            }
            block.copy(days=Collections.unmodifiableList(savedDays))
        }
        val persisted=reviewedSource.copy(blocks=Collections.unmodifiableList(persistedBlocks))
        // Re-review the identical cycle structure AFTER freezing choices,
        // using the same equipment and catalog sources. This refuses a
        // selection that could not be replayed on app restart.
        val persistedReview=runCatching{
            CustomTrainingCycleDomain.review(persisted,available)
        }.getOrNull()
        val replay=BasicProgramProgressionPlanDomain.review(
            persisted,reviewedCatalog=curatedCatalog.associateBy{it.exerciseId},
            experience=athlete.experience,reviewedAuto=reviewedAuto) as? ProgramProgressionPlan.Ready
        if(persistedReview?.verifiedDraft==null || replay==null ||
            replay.assignments.size!=progressionPlan.assignments.size ||
            replay.assignments.zip(progressionPlan.assignments).any{(actual,planned)->
                actual.key!=planned.key ||
                    actual.authoredWeekNumbers!=planned.authoredWeekNumbers ||
                    actual.route!=planned.route ||
                    actual.basicStrategy!=planned.basicStrategy ||
                    (persistChoices && actual.savedMethod != storedMethod(planned))
            })
            return reject(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,
                "Saved progression choices could not reproduce the original reviewed program.")
        return FirstProgramDraftReview(
            FirstProgramDraftStatus.READY_FOR_SAVING_DRAFT,
            persisted,
            if(includeMyoFinisher)
                "Optional myo-reps on one reviewed accessory have passed the full-cycle audit. Explicit program approval and workout issuance are still required."
            else if(finisherProposal!=null)
                "The selected optional finisher has passed the full-cycle audit. Explicit program approval and workout issuance are still required."
            else "Reviewed native draft; still requires full-cycle coaching audit, athlete consent and separate workout approval.",
            replay,auditedMinutes)
    }
}
