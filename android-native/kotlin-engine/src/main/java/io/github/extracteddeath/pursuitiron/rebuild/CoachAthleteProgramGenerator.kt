package io.github.extracteddeath.pursuitiron.rebuild

import java.util.Collections
import kotlin.math.abs

/**
 * First source-backed generation pass: builds the week FOCUS and day PURPOSE
 * placements and schedules named priority lifts from an explicitly authored
 * policy. It delegates exercise/sets to the independently audited catalog
 * composer. It does not invent MEV/MAV/MRV, working loads or primary frequency.
 */
data class AthleteProgramGenerationRequest(
    val setup:AthleteSetupReview,
    val phase:TrainingPhase,
    val policy:AuthoredGoalProgramPolicy?,
    val catalog:List<CatalogMovement>,
    val choices:List<CatalogExerciseChoice>,
    val nonSetSecondsByWeekday:Map<Int,Int>,
    val maximumExercisesPerDay:Int,
    val preferredPatternsPerDay:Int,
    /**
     * Explicit distribution for unpaired split days. E.g. UL for 5 days
     * needs one UPPER or LOWER choice; ULPPL for 6 needs one extra focus.
     * Empty for 4-day UL, 3/6-day PPL, 5-day ULPPL and Full Body.
     */
    val extraFocuses:List<ComposerFocus> = emptyList(),
    /**
     * Default preserves authored/custom exercise selections byte-for-byte.
     * Only explicit opt-in permits pruning unpinned offered catalog options.
     */
    val selectFromOfferedCatalog:Boolean=false,
    val maximumSelectedOptions:Int=32,
    val visitTimings:List<ComposerVisitTiming> = emptyList(),
    /**
     * Source-audited hypertrophy -> strength exercise continuity. Supplying
     * no evidence retains existing native generation exactly. Explicit
     * adaptation is required; saved custom blocks are never edited here.
     */
    val sourceStrengthArms:StrengthSourceArmReview?=null,
    /** Explicit new-policy opt-in; old generated requests replay unchanged. */
    val preferProductiveAccessoryPairs:Boolean=false,
    /** Explicit ordered day intent in ascending confirmed weekday order.
     * Null preserves historical adaptive placement. A fixed request must
     * match the declared split counts; never substitute a different order. */
    val fixedFocusOrder:List<ComposerFocus>?=null,
    /** Explicit review-only lock: named primary targets are exact distinct-day
     * frequencies, not minimums. Existing callers retain minimum semantics. */
    val exactPrimaryLiftDays:Boolean=false
)
enum class AthleteGenerationStatus {
    INPUTS_UNRESOLVED, PLACEMENTS_UNRESOLVED, GENERATED_FOR_REVIEW
}
enum class AthleteGenerationIssueKind {
    SETUP_UNRESOLVED, POLICY_UNRESOLVED, FOCUS_DISTRIBUTION_INVALID,
    PRIMARY_EXERCISE_UNAVAILABLE, SCHEDULE_CONFLICT, COMPOSED_WEEK_UNRESOLVED,
    EXERCISE_SELECTION_UNRESOLVED
}
data class AthleteGenerationIssue(
    val field:String,
    val kind:AthleteGenerationIssueKind,
    val explanation:String
)
data class AthleteProgramGenerationReview(
    val status:AthleteGenerationStatus,
    val issues:List<AthleteGenerationIssue>,
    val focusByWeekday:Map<Int,ComposerFocus>,
    val intents:List<AthleteCalendarIntent>,
    val candidate:AthleteCatalogCandidateReview?,
    val exerciseSelection:AthleteExerciseSelectionReview?=null,
    /** Bounded selection evidence; a feasible candidate is not a global
     * optimum or proof that athlete-specific cycle progression is finished. */
    val search:AthleteGenerationSearchEvidence=AthleteGenerationSearchEvidence()
) {
    val mayIssueWorkout:Boolean get()=false
    val maySaveProgram:Boolean get()=false
}
data class AthleteGenerationSearchEvidence(
    val placementsChecked:Int=0,
    val draftsAudited:Int=0,
    val feasibleWeeksCompared:Int=0,
    val searchBudgetReached:Boolean=false
)
object CoachAthleteProgramGenerator {
    private const val MAX_ASSIGNMENTS=16000
    /** Do not turn a bounded candidate review into an unbounded search. */
    private const val MAX_COMPOSED_CANDIDATES=32
    /** Search a handful of feasible weeks instead of returning the first. */
    private const val MAX_FEASIBLE_CANDIDATES=5
    /** Alternative primary-lift placements considered per focus/purpose layout. */
    private const val MAX_PRIMARY_PLACEMENTS_PER_LAYOUT=8
    /** Explore a bounded set before ranking; the first DFS leaves are not the best schedules. */
    private const val MAX_RAW_PRIMARY_PLACEMENTS_PER_LAYOUT=64

    private fun focusCounts(split:ComposerSplit,days:Int,
        extra:List<ComposerFocus>):Map<ComposerFocus,Int>? {
        val counts=linkedMapOf<ComposerFocus,Int>()
        when(split) {
            ComposerSplit.FULL_BODY -> counts[ComposerFocus.FULL_BODY]=days
            ComposerSplit.UPPER_LOWER -> {
                counts[ComposerFocus.UPPER]=days/2
                counts[ComposerFocus.LOWER]=days/2
            }
            ComposerSplit.PUSH_PULL_LEGS -> {
                for(focus in listOf(ComposerFocus.PUSH,ComposerFocus.PULL,
                    ComposerFocus.LEGS))counts[focus]=days/3
            }
            ComposerSplit.ULPPL -> {
                for(focus in listOf(ComposerFocus.UPPER,ComposerFocus.LOWER,
                    ComposerFocus.PUSH,ComposerFocus.PULL,ComposerFocus.LEGS))
                    counts[focus]=1
            }
        }
        val outstanding=days-counts.values.sum()
        if(extra.size!=outstanding ||
            extra.any {it !in counts.keys})return null
        for(value in extra)counts[value]=counts.getValue(value)+1
        return counts
    }

    private fun <T:Any> arrangements(counts:Map<T,Int>):List<List<T>> {
        val options=counts.keys.toList()
        val remaining=counts.toMutableMap()
        val result=mutableListOf<List<T>>()
        fun rec(path:MutableList<T>) {
            if(path.size==counts.values.sum()) {
                result+=path.toList()
                return
            }
            for(item in options)if(remaining.getValue(item)>0) {
                remaining[item]=remaining.getValue(item)-1
                path+=item
                rec(path)
                path.removeAt(path.lastIndex)
                remaining[item]=remaining.getValue(item)+1
            }
        }
        rec(mutableListOf())
        return result
    }

    private fun betterLong(a:List<Long>,b:List<Long>):Boolean {
        for(i in a.indices)if(a[i]!=b[i])return a[i]<b[i]
        return false
    }

    /**
     * Prefer actual repeated movement exposures spaced over the CIRCULAR
     * seven-day week. All declarations remain hard-checked by the composer:
     * this is a tie-breaking quality preference, never a silent new gap.
     *
     * A gap of one calendar day gets a larger penalty than a gap of two.
     * Only distinct training days count: one exercise's sets are not
     * independent appearances, and unrelated exercises remain independent.
     */
    internal fun repeatLiftSpacingPenalty(
        visits:List<ComposerVisit>,weekdays:List<Int>
    ):Long {
        var penalty=0L
        for(days in visits.groupBy {it.exerciseId}.values) {
            val appearances=days.map {visit ->
                weekdays[visit.dayIndex]
            }.distinct().sorted()
            if(appearances.size<2)continue
            for(index in appearances.indices) {
                val today=appearances[index]
                val next=if(index==appearances.lastIndex)
                    appearances.first()+7 else appearances[index+1]
                val gap=next-today
                penalty+=when(gap) {
                    1 -> 100L
                    2 -> 20L
                    else -> 0L
                }
            }
        }
        return penalty
    }

    /**
     * Count actual adjacent exposures across the circular week. These are
     * SOFT quality signals, not invented mandatory rest days: the composer
     * already enforces source-authored minimum calendar and recovery gaps.
     * Distinct exercise days count once even if they contain many sets.
     */
    internal fun adjacentRepeatCount(
        visits:List<ComposerVisit>,
        focus:List<ComposerFocus>,
        weekdays:List<Int>
    ):Long {
        fun adjacent(a:Int,b:Int):Boolean {
            val gap=abs(a-b)
            return minOf(gap,7-gap)==1
        }
        var count=0L
        // Split names are not recovery partitions. Upper/Push and
        // Upper/Pull share upper-body exposure; Lower/Legs share lower-body
        // exposure. Full Body overlaps every specialized day. Conversely,
        // Push/Pull should not be treated as an identical training stimulus.
        fun overlapping(a:ComposerFocus,b:ComposerFocus):Boolean =
            a==b || a==ComposerFocus.FULL_BODY ||
                b==ComposerFocus.FULL_BODY ||
                (a==ComposerFocus.UPPER &&
                    b in setOf(ComposerFocus.PUSH,ComposerFocus.PULL)) ||
                (b==ComposerFocus.UPPER &&
                    a in setOf(ComposerFocus.PUSH,ComposerFocus.PULL)) ||
                (a==ComposerFocus.LOWER && b==ComposerFocus.LEGS) ||
                (a==ComposerFocus.LEGS && b==ComposerFocus.LOWER)
        for(i in focus.indices)for(j in 0 until i)
            if(overlapping(focus[i],focus[j]) &&
                adjacent(weekdays[i],weekdays[j]))
                count++
        for(group in visits.groupBy {it.exerciseId}.values) {
            val days=group.map{weekdays[it.dayIndex]}.distinct().sorted()
            for(i in days.indices)for(j in 0 until i)
                if(adjacent(days[i],days[j]))count++
        }
        return count
    }

    /**
     * Rank ONLY audited feasible weeks; nothing here can waive MEV/MRV,
     * frequency, equipment, preferred session window or authored primary
     * requirements. We do not synthesize new exercises, reps or sets.
     */
    internal fun qualityScore(
        draft:ComposerDraft,
        focus:List<ComposerFocus>,
        purpose:List<ComposerSessionPurpose>,
        weekdays:List<Int>
    ):List<Long> {
        val recovery=spacingPenalty(weekdays,focus.map {it.name}).toLong()
        val purposes=spacingPenalty(weekdays,purpose.map {it.name}).toLong()
        val repeatedLiftSpacing=repeatLiftSpacingPenalty(draft.visits,weekdays)
        val mavGap=draft.audit.muscles.values.sumOf {
            if(it.gapToMav.signum()>0)
                it.gapToMav.multiply(java.math.BigDecimal("1000")).toLong()
            else 0L
        }
        val request=draft.week
        val minutes=draft.audit.sessions.map {it.roundedMinutes}
        val variation=(minutes.maxOrNull() ?:0L)-(minutes.minOrNull() ?:0L)
        // A feasible 40–60 minute workout closer to 50 is preferred, but
        // a gap to authored MAV takes precedence over decorative duration.
        val sessionFit=draft.audit.sessions.sumOf {session->
            val bounds=request.windows[session.dayIndex]
            val preferred=if(bounds.preferredMaximumMinutes==null)
                bounds.preferredMinimumMinutes.toLong()
            else (bounds.preferredMinimumMinutes.toLong()+
                bounds.preferredMaximumMinutes.toLong())/2L
            abs(session.roundedMinutes-preferred)
        }
        // Avoid immediately repeating the same focus/lift first. Once
        // critical spacing is equal, prefer ACTUAL authored MAV delivery
        // over aesthetic purpose ordering or a prettier duration spread.
        // All compared weeks have already passed every HARD coach constraint.
        val adjacent=adjacentRepeatCount(draft.visits,focus,weekdays)
        return listOf(adjacent,mavGap,recovery+repeatedLiftSpacing,
            purposes,sessionFit,variation)
    }

    // An explicit minimum is not a cap. A third (or later) primary
    // exposure can win when it materially improves audited dose or recovery.
    // Extra mandatory exposures lose only when those substantive factors
    // tie; cosmetic duration and purpose ordering cannot justify them.
    internal fun primaryPlacementQuality(
        quality:List<Long>,extraPrimary:Int
    ):List<Long> {
        require(quality.size==6 && extraPrimary>=0)
        return quality.take(3)+extraPrimary.toLong()+quality.drop(3)
    }

    private fun spacingPenalty(calendar:List<Int>,categories:List<String>):Int {
        var penalty=0
        for(i in categories.indices)for(j in 0 until i) {
            val raw=abs(calendar[i]-calendar[j])
            val gap=minOf(raw,7-raw)
            if(categories[i]==categories[j] && gap<2)
                penalty+=100
        }
        return penalty
    }

    private fun validPrimary(
        id:String,
        athlete:ReviewedAthleteSetup,
        catalog:Map<String,CatalogMovement>,
        choices:Map<String,CatalogExerciseChoice>
    ):Boolean {
        val spec=catalog[id] ?:return false
        val choice=choices[id] ?:return false
        if(spec.role!=ComposerRole.PRIMARY ||
            spec.creditStatus!=CatalogCreditStatus.AUTHOR_REVIEWED_PROVISIONAL ||
            spec.creditReviewReference==null ||
            id in athlete.excludedExerciseIds ||
            !athlete.gym.availableFacilities.containsAll(spec.requiredFacilityIds) ||
            (spec.attachmentId!=null &&
                spec.attachmentId !in athlete.gym.availableAttachments))
            return false
        if(spec.equipmentId==null)
            return athlete.allowBodyweight &&
                spec.expectedLoadBasis==null && choice.selectedLoad==null
        val stock=athlete.gym.confirmedStock[spec.equipmentId] ?:return false
        if(stock.basis!=spec.expectedLoadBasis ||
            stock.unit!=athlete.gym.unit ||
            (stock.basis.countsTowardBarbellLimit &&
                athlete.maxBarbellExercisesPerDay==0))
            return false
        val load=choice.selectedLoad ?:return false
        val inspected=EquipmentLoadDomain.inspect(stock,load,stock.unit)
        return KotlinSetNumberAuthorityDomain.validPrescribedLoad(
            load,stock.basis) && inspected is LoadInspection.Confirmed &&
            inspected.exact
    }

    internal fun placements(
        calendar:List<Int>,
        focus:List<ComposerFocus>,
        purpose:List<ComposerSessionPurpose>,
        policy:AuthoredGoalProgramPolicy,
        catalog:Map<String,CatalogMovement>,
        choices:Map<String,CatalogExerciseChoice>
    ):List<List<AthleteCalendarIntent>> {
        val liftIds=policy.primaryLiftMinimumDays.keys.sorted()
        val used=mutableMapOf<String,MutableList<Int>>()
        val assigned=mutableListOf<AthleteCalendarIntent>()
        val found=mutableListOf<List<AthleteCalendarIntent>>()
        fun gapOkay(id:String,day:Int):Boolean {
            val spec=catalog.getValue(id)
            val choice=choices.getValue(id)
            val group=spec.recoveryGroupId ?:choice.recoveryGroup
            for((other,dates) in used) {
                val otherSpec=catalog.getValue(other)
                val otherChoice=choices.getValue(other)
                val otherGroup=otherSpec.recoveryGroupId ?:otherChoice.recoveryGroup
                val required=when {
                    other==id -> maxOf(choice.minimumCalendarDayGap,
                        if(group!=null)maxOf(choice.minimumGroupCalendarDayGap,
                            spec.minimumRecoveryGroupDayGap)else 1)
                    group!=null && group==otherGroup ->
                        maxOf(choice.minimumGroupCalendarDayGap,
                            spec.minimumRecoveryGroupDayGap,
                            otherChoice.minimumGroupCalendarDayGap,
                            otherSpec.minimumRecoveryGroupDayGap)
                    else ->1
                }
                for(otherDay in dates) {
                    val raw=abs(day-otherDay)
                    if(minOf(raw,7-raw)<required)return false
                }
            }
            return true
        }
        fun solve(index:Int) {
            if(found.size>=MAX_RAW_PRIMARY_PLACEMENTS_PER_LAYOUT)return
            if(index==calendar.size) {
                if(liftIds.all {
                    used[it].orEmpty().size>=policy.primaryLiftMinimumDays.getValue(it)
                })found+=assigned.toList()
                return
            }
            val day=calendar[index]
            val skill=purpose[index]==ComposerSessionPurpose.STRENGTH_SKILL
            val available=liftIds.filter {id ->
                focus[index] in catalog.getValue(id).permittedFocus &&
                    used[id].orEmpty().size<choices.getValue(id).maximumVisits &&
                    gapOkay(id,day)
            }.sortedWith(compareByDescending<String> {
                policy.primaryLiftMinimumDays.getValue(it)-used[it].orEmpty().size
            }.thenBy {it})
            val options:List<String?> = if(skill)available else
                listOf(null)+available
            for(id in options) {
                assigned+=AthleteCalendarIntent(day,purpose[index],id)
                if(id!=null)used.getOrPut(id){mutableListOf()}.add(day)
                // Optimistic forward check: each required lift still needs
                // enough ELIGIBLE remaining weekdays and unused visit budget.
                // Calendar slots are not interchangeable across U/L/P/P/L.
                val stillPossible=liftIds.all {lift->
                    val scheduled=used[lift].orEmpty().size
                    val missing=(policy.primaryLiftMinimumDays.getValue(lift)-
                        scheduled).coerceAtLeast(0)
                    val spareVisits=choices.getValue(lift).maximumVisits-scheduled
                    val eligibleDays=((index+1) until calendar.size).count {j->
                        focus[j] in catalog.getValue(lift).permittedFocus &&
                            gapOkay(lift,calendar[j])
                    }
                    missing<=spareVisits && missing<=eligibleDays
                }
                if(stillPossible)solve(index+1)
                if(id!=null)used.getValue(id).removeAt(
                    used.getValue(id).lastIndex)
                assigned.removeAt(assigned.lastIndex)
                if(found.size>=MAX_RAW_PRIMARY_PLACEMENTS_PER_LAYOUT)break
            }
        }
        solve(0)
        // DFS-first-eight can spend every slot on adjacent bench days
        // while overlooking a better distributed candidate. Rank a bounded
        // look-ahead sample by minimal required primary slots and circular
        // seven-day spacing before expensive whole-program audits.
        fun recoveryPenalty(plan:List<AthleteCalendarIntent>):Int {
            var penalty=0
            for(id in liftIds) {
                val days=plan.filter {it.requiredPrimaryExerciseId==id}
                    .map {it.weekday}.sorted()
                if(days.size<2)continue
                for(i in days.indices) {
                    val next=if(i==days.lastIndex)days.first()+7 else days[i+1]
                    penalty+=when(next-days[i]) {
                        1 ->100
                        2 ->20
                        else ->0
                    }
                }
            }
            return penalty
        }
        fun pinnedCount(plan:List<AthleteCalendarIntent>)=
            plan.count {it.requiredPrimaryExerciseId!=null}
        val sorted=found.sortedWith(
            compareBy<List<AthleteCalendarIntent>> {plan->
                pinnedCount(plan)-policy.primaryLiftMinimumDays.values.sum()
            }.thenBy {recoveryPenalty(it)}
                .thenBy {plan->
                    plan.joinToString("|") {intent->
                        intent.requiredPrimaryExerciseId ?: "~"
                    }
                }
        )
        // Preserve a small number of optional higher-frequency alternatives.
        // Extra named primary exposures may be needed to reach actual MEV;
        // favoring only minimal pins would hide these from the full dose audit.
        val minimum=policy.primaryLiftMinimumDays.values.sum()
        val extraFrequency=sorted.filter {pinnedCount(it)>minimum}
            .distinctBy {pinnedCount(it)}
            .take(2)
        val preferred=sorted.filter {it !in extraFrequency}
            .take(MAX_PRIMARY_PLACEMENTS_PER_LAYOUT-extraFrequency.size)
        val ranked=(preferred+extraFrequency).take(MAX_PRIMARY_PLACEMENTS_PER_LAYOUT)
        return Collections.unmodifiableList(ranked.map {
            Collections.unmodifiableList(it.toList())
        })
    }

    fun generate(input:AthleteProgramGenerationRequest):
        AthleteProgramGenerationReview {
        val issues=mutableListOf<AthleteGenerationIssue>()
        fun fail(field:String,kind:AthleteGenerationIssueKind,message:String) {
            issues+=AthleteGenerationIssue(field,kind,message)
        }
        var evaluated=0
        var drafted=0
        var feasibleCompared=0
        var budgetReached=false
        fun result(status:AthleteGenerationStatus,
            focuses:Map<Int,ComposerFocus> =emptyMap(),
            intents:List<AthleteCalendarIntent> =emptyList(),
            candidate:AthleteCatalogCandidateReview?=null,
            selection:AthleteExerciseSelectionReview?=null
        )=AthleteProgramGenerationReview(status,
            Collections.unmodifiableList(issues.toList()),
            Collections.unmodifiableMap(LinkedHashMap(focuses)),
            Collections.unmodifiableList(intents.toList()),candidate,selection,
            AthleteGenerationSearchEvidence(evaluated,drafted,feasibleCompared,
                budgetReached))

        val athlete=input.setup.reviewed?.takeIf {
            input.setup.mayReviewProgramCandidate
        }
        if(athlete==null) {
            fail("setup",AthleteGenerationIssueKind.SETUP_UNRESOLVED,
                "Confirm the athlete, gym and calendar before generating a plan.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        val policy=input.policy
        if(policy==null) {
            fail("policy",AthleteGenerationIssueKind.POLICY_UNRESOLVED,
                "Provide an athlete-specific, versioned goal and phase coaching policy.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        val weekdays=athlete.trainingWeekdays.sorted()
        val counts=focusCounts(athlete.split,weekdays.size,input.extraFocuses)
        if(counts==null) {
            fail("extraFocuses",
                AthleteGenerationIssueKind.FOCUS_DISTRIBUTION_INVALID,
                "Select each extra Upper/Lower, PPL or ULPPL day explicitly.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        val fixedOrder=input.fixedFocusOrder?.toList()
        if(fixedOrder!=null && (fixedOrder.size!=weekdays.size ||
            fixedOrder.groupingBy {it}.eachCount()!=counts)) {
            fail("fixedFocusOrder",AthleteGenerationIssueKind.FOCUS_DISTRIBUTION_INVALID,
                "The fixed weekday order must match the confirmed split and extra day choices.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        val purposeCounts=policy.minimumPurposeDays
        if(purposeCounts.isEmpty() ||
            purposeCounts.keys.any {it==ComposerSessionPurpose.UNSPECIFIED} ||
            purposeCounts.values.any {it<=0} ||
            purposeCounts.values.sum()!=weekdays.size) {
            fail("policy.minimumPurposeDays",
                AthleteGenerationIssueKind.POLICY_UNRESOLVED,
                "State the exact whole-week distribution of training purposes; the generator does not invent leftover session roles.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        if(policy.primaryLiftMinimumDays.size>weekdays.size ||
            policy.primaryLiftMinimumDays.values.any {
                it !in 1..weekdays.size
            } || policy.primaryLiftMinimumDays.values.sum()>weekdays.size) {
            fail("policy.primaryLiftMinimumDays",
                AthleteGenerationIssueKind.POLICY_UNRESOLVED,
                "The named lift frequencies must fit into the week with one primary lift per day.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        if((input.phase==TrainingPhase.STRENGTH ||
            input.phase==TrainingPhase.PEAK) &&
            (policy.primaryLiftMinimumDays.isEmpty() ||
                policy.minimumPurposeDays[
                    ComposerSessionPurpose.STRENGTH_SKILL]==null)) {
            fail("policy.primaryLiftMinimumDays",
                AthleteGenerationIssueKind.POLICY_UNRESOLVED,
                "Strength and peak phases must name primary lifts and skill-day counts.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        if(input.sourceStrengthArms!=null &&
            (!input.selectFromOfferedCatalog ||
                input.phase!=TrainingPhase.STRENGTH)) {
            fail("sourceStrengthArms",
                AthleteGenerationIssueKind.EXERCISE_SELECTION_UNRESOLVED,
                "Preserve direct arms only from a verified prior hypertrophy block when the athlete has opted into adapting the future strength exercise menu. Peak and custom-locked plans remain unchanged.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        // Exact skill targets must be representable by the actual offered
        // exercise visit budgets, and every named slot must be a skill day.
        // Do not expand equipment/recovery budgets or substitute lower counts.
        val exactMode=input.exactPrimaryLiftDays || policy.hasExactStrengthTargets
        val exactTargets=if(exactMode)policy.primaryLiftMinimumDays
            else emptyMap()
        if(exactMode && (input.phase==TrainingPhase.HYPERTROPHY ||
            exactTargets.isEmpty() ||
            purposeCounts[ComposerSessionPurpose.STRENGTH_SKILL]!=exactTargets.values.sum() ||
            exactTargets.any { (id,count) ->
                val offered=input.choices.filter{it.exerciseId==id}
                offered.size!=1 || offered.single().maximumVisits<count ||
                    offered.single().requiredVisits>count
            })) {
            fail("exactPrimaryLiftDays",AthleteGenerationIssueKind.POLICY_UNRESOLVED,
                "Exact primary frequencies must match the strength-skill day count and confirmed exercise visit limits.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        val effectiveCatalog=if(policy.hasExactStrengthTargets)
            input.catalog.map{CoachGoalProgramPolicyDomain.effectiveMovement(it,policy)} else input.catalog
        val offeredChoices=if(exactMode)input.choices.map { choice ->
            exactTargets[choice.exerciseId]?.let {count->
                choice.copy(requiredVisits=count,maximumVisits=count)
            } ?:choice
        } else input.choices
        // Non-destructive choice mode is the default: custom authoring
        // remains authoritative until the athlete explicitly opts into
        // screening a larger, source-backed offer pool.
        val selection=if(input.selectFromOfferedCatalog)
            CoachAthleteExerciseSelectionDomain.review(
                AthleteExerciseSelectionRequest(input.setup,policy,
                    effectiveCatalog,offeredChoices,counts.keys,
                    input.preferredPatternsPerDay,
                    input.maximumSelectedOptions,
                    input.sourceStrengthArms))
        else null
        if(selection!=null &&
            selection.status!=AthleteSelectionStatus.SHORTLIST_FOR_REVIEW) {
            fail("exerciseSelection",
                AthleteGenerationIssueKind.EXERCISE_SELECTION_UNRESOLVED,
                "The offered catalog cannot reliably cover the author's direct-muscle and split-day requirements.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED,
                selection=selection)
        }
        val chosen=selection?.choices ?:offeredChoices
        if(input.visitTimings.size>128 || input.visitTimings.any {timing->
            input.choices.none{it.exerciseId==timing.exerciseId}
        }) {
            fail("visitTimings",AthleteGenerationIssueKind.COMPOSED_WEEK_UNRESOLVED,
                "Session timing must refer to an offered exercise and remain within the review budget.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED,selection=selection)
        }
        val catalog=effectiveCatalog.associateBy {it.exerciseId}
        val choices=chosen.associateBy {it.exerciseId}
        val ids=policy.primaryLiftMinimumDays.keys
        if(catalog.size!=input.catalog.size ||
            choices.size!=chosen.size ||
            ids.any {!validPrimary(it,athlete,catalog,choices)}) {
            fail("primaryLifts",
                AthleteGenerationIssueKind.PRIMARY_EXERCISE_UNAVAILABLE,
                "A named primary is not a reviewed, selected, physically loadable movement in this gym.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED,
                selection=selection)
        }
        val phaseCount=if(input.phase==TrainingPhase.HYPERTROPHY)
            ComposerSessionPurpose.HYPERTROPHY else
            ComposerSessionPurpose.STRENGTH_SKILL
        if((purposeCounts[phaseCount] ?: 0)<1) {
            fail("policy.minimumPurposeDays",
                AthleteGenerationIssueKind.POLICY_UNRESOLVED,
                "The policy lacks its phase-specific training purpose.")
            return result(AthleteGenerationStatus.INPUTS_UNRESOLVED)
        }
        // Use the same true-overlap recovery model when ordering bounded
        // focus arrangements. A normal Push/Pull pairing is not an
        // artificial conflict that should consume the search budget.
        val focuses=if(fixedOrder!=null) listOf(fixedOrder) else
            arrangements(counts).sortedWith(compareBy<List<ComposerFocus>> {
            adjacentRepeatCount(emptyList(),it,weekdays)
        }.thenBy {it.joinToString(",") {focus ->focus.name}})
        val purposes=arrangements(purposeCounts).sortedWith(
            compareBy<List<ComposerSessionPurpose>> {
                spacingPenalty(weekdays,it.map {p ->p.name})
            }.thenBy {it.joinToString(",") {p ->p.name}})
        data class ViablePlacement(
            val focuses:Map<Int,ComposerFocus>,
            val intents:List<AthleteCalendarIntent>,
            val review:AthleteCatalogCandidateReview,
            val score:List<Int>
        )
        fun better(a:List<Int>,b:List<Int>):Boolean {
            for(i in a.indices)if(a[i]!=b[i])return a[i]<b[i]
            return false
        }
        var best:ViablePlacement?=null
        var strongest:ViablePlacement?=null
        var strongestScore:List<Long>?=null
        search@ for(focus in focuses)for(purpose in purposes) {
            if(evaluated>=MAX_ASSIGNMENTS ||
                drafted>=MAX_COMPOSED_CANDIDATES ||
                feasibleCompared>=MAX_FEASIBLE_CANDIDATES) {
                budgetReached=true
                break@search
            }
            val alternatives=placements(
                weekdays,focus,purpose,policy,catalog,choices)
            if(alternatives.isEmpty()) {
                evaluated++
                continue
            }
            for(plans in alternatives) {
                if(evaluated>=MAX_ASSIGNMENTS ||
                    drafted>=MAX_COMPOSED_CANDIDATES ||
                    feasibleCompared>=MAX_FEASIBLE_CANDIDATES) {
                    budgetReached=true
                    break@search
                }
                evaluated++
                // Reject unverified phase-specific policy before composing sets.
                val policyReview=CoachGoalProgramPolicyDomain.review(
                    athlete,input.phase,policy.selectedBounds,plans,policy)
                if(policyReview.status!=GoalPolicyStatus.MATCHED_FOR_REVIEW)
                    continue
                drafted++
                val byDay=weekdays.indices.associate {weekdays[it] to focus[it]}
            val proposal=CoachAthleteCatalogCandidateDomain.review(
                AthleteCatalogCandidateRequest(
                    input.setup,input.phase,byDay,
                    policy.selectedBounds,input.nonSetSecondsByWeekday,plans,
                    effectiveCatalog,chosen,input.maximumExercisesPerDay,
                    input.preferredPatternsPerDay,policy,
                    input.visitTimings.filter {t->chosen.any{it.exerciseId==t.exerciseId}},
                    preferProductiveAccessoryPairs=input.preferProductiveAccessoryPairs))
            val actual=proposal.realization
            if(proposal.status==AthleteCandidateStatus.CANDIDATE_FOR_REVIEW &&
                actual?.status==GoalRealizationStatus.DELIVERED_FOR_REVIEW) {
                val week=checkNotNull(proposal.catalogReview?.draft)
                if(exactMode && exactTargets.any { (id,count) ->
                    val actualDays=week.visits.filter{it.exerciseId==id}
                        .map{it.dayIndex}.toSet()
                    val skillDays=week.sessions.filter{
                        it.purpose==ComposerSessionPurpose.STRENGTH_SKILL &&
                            it.orderedVisits.any{visit->visit.exerciseId==id}
                    }.map{it.dayIndex}.toSet()
                    actualDays.size!=count || actualDays!=skillDays
                })continue
                feasibleCompared++
                // Compare actual recovery and productive dose before
                // preferring fewer mandatory primary exposures. The
                // authored frequency is a minimum, not an exact cap.
                val extraPrimary=(plans.count {it.requiredPrimaryExerciseId!=null}-
                    policy.primaryLiftMinimumDays.values.sum()).coerceAtLeast(0)
                val score=primaryPlacementQuality(
                    qualityScore(week,focus,purpose,weekdays),extraPrimary)
                if(strongestScore==null ||
                    betterLong(score,checkNotNull(strongestScore))) {
                    strongest=ViablePlacement(byDay,plans,proposal,emptyList())
                    strongestScore=score
                }
                continue
            }

            // Rank actual unresolved drafts by unmet authored promises
            // before soft time preferences. A locally incomplete first
            // arrangement must not hide another materially better option.
            val draft=proposal.catalogReview?.draft
            val score=listOf(
                if(draft==null)1 else 0,
                draft?.missingRequiredVisits?.values?.sum() ?: 1000,
                draft?.daysWithUnmetPrimary?.size ?: 1000,
                draft?.audit?.muscles?.values?.count {
                    it.gapToMev.signum()>0 || it.missingDirectDays>0 ||
                        it.excessAboveMrv.signum()>0
                } ?: 1000,
                draft?.audit?.daysWithoutWorkingSets?.size ?: 1000,
                draft?.audit?.daysOutsidePreferredWindow?.size ?: 1000,
                proposal.issues.size
            )
            if(best==null || better(score,checkNotNull(best).score))
                best=ViablePlacement(byDay,plans,proposal,score)
            }
        }
        val selected=strongest
        if(selected!=null)
            return result(AthleteGenerationStatus.GENERATED_FOR_REVIEW,
                selected.focuses,selected.intents,selected.review,selection)
        val closest=best
        if(closest!=null) {
            fail("composedWeek",AthleteGenerationIssueKind.COMPOSED_WEEK_UNRESOLVED,
                "The closest checked week still needs coach review of muscle dose, recovery, exercise distribution, time or gym constraints.")
            return result(AthleteGenerationStatus.PLACEMENTS_UNRESOLVED,
                closest.focuses,closest.intents,closest.review,selection)
        }
        fail("weekdays",AthleteGenerationIssueKind.SCHEDULE_CONFLICT,
            "No bounded split/day/priority-lift placement meets the confirmed calendar, eligibility and circular recovery rules.")
        return result(AthleteGenerationStatus.PLACEMENTS_UNRESOLVED,
            selection=selection)
    }
}
