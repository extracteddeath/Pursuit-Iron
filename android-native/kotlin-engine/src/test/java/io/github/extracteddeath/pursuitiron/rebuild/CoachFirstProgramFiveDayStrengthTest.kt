package io.github.extracteddeath.pursuitiron.rebuild

import java.math.BigDecimal
import org.junit.Assert.*
import org.junit.Test

/**
 * The real five-day ULPPL source path, not a mocked set of desired labels.
 * A 2 bench / 2 squat / 1 conventional deadlift strength week has five
 * physical exposures on FOUR strength-skill days: a verified lower day
 * contains both squat and deadlift. No sixth day or cross-lift load transfer.
 */
class CoachFirstProgramFiveDayStrengthTest {
    private fun n(v:String)=BigDecimal(v)
    private val bar=VerifiedLoadStock.Barbell(LoadUnit.LB,n("45"),
        mapOf(n("45") to 2,n("25") to 2,n("10") to 2,n("5") to 2))
    private val dumbbells=VerifiedLoadStock.Totals(LoadUnit.LB,
        LoadBasis.DUMBBELL_PER_HAND,listOf(n("15"),n("20"),n("25"),n("30"),
            n("35"),n("40"),n("45"),n("50")))
    private fun setup(gym:GymProfileDraft=GymProfileDraft(
        "five-day-gym",LoadUnit.LB,
        mapOf("straight-bar" to bar,"dumbbell-rack" to dumbbells),
        setOf("flat-bench","incline-bench","rack"),emptySet()
    ))=CoachAthleteSetupDomain.review(AthleteSetupDraft(
        profileRevision="revision-5day",athleteProfileId="athlete-5day",
        goal=AthleteTrainingGoal.POWERBUILDING,
        experience=AthleteExperience.ADVANCED,
        split=ComposerSplit.ULPPL,
        trainingWeekdays=setOf(0,1,3,4,5),
        timezoneId="America/New_York",
        sessionTimeBucket=SessionTimeBucket.FORTY_TO_SIXTY,
        hardSessionLimit=HardSessionLimit.NO_HARD_LIMIT,
        gym=gym,allowBodyweight=false,allowSupersets=false,
        allowTricepsOnLower=false,maxBarbellExercisesPerDay=2,
        focusedMuscles=emptySet(),reducedMuscles=emptySet(),
        excludedExerciseIds=emptySet(),lockedTrainingDays=emptySet(),
        hardTrainingDays=emptySet(),longTrainingDays=emptySet(),
        declaredRestDays=setOf(2,6)
    ))
    private fun calibrations()=linkedMapOf(
        "barbell_bench" to n("135"),"back_squat" to n("155"),
        "conventional_deadlift" to n("185"),
        "incline_db_press" to n("30"),
        "one_arm_db_row" to n("30"),
        "db_lateral_raise" to n("20"),
        "db_curl" to n("20"),
        "db_overhead_triceps" to n("20"),
        "db_calf_raise" to n("30"),
        // Independently calibrated hinge support, not a second heavy
        // conventional deadlift or an inferred cross-exercise load.
        "db_rdl" to n("30"),
        "db_split_squat" to n("30"),
        "db_rear_delt_raise" to n("20")
    )
    private fun input(
        reviewed:AthleteSetupReview=setup(),
        starts:Map<String,BigDecimal> =calibrations(),
        phase:TrainingPhase=TrainingPhase.STRENGTH,
        // Match the production first-program default: 15 minutes of declared
        // non-set/setup time, instead of forcing a 35-minute overhead into
        // a 40–60-minute bucket before the actual lifts are counted.
        overhead:Int=900,
        version:String=CoachFirstProgramStartDomain.POLICY_VERSION
    )=FirstProgramStartRequest(reviewed,
        StarterExerciseTranche.movements(),starts,emptySet(),phase,
        nonSetSecondsPerDay=overhead,policyVersion=version)

    @Test fun fixedOrderSurvivesFirstProgramReviewAndDraftConversion() {
        val orderByChoice=mapOf(
            FiveDaySplitOrder.ULPPL to listOf("Upper","Lower","Push","Pull","Legs"),
            FiveDaySplitOrder.PPLUL to listOf("Push","Pull","Legs","Upper","Lower")
        )
        for((order,labels) in orderByChoice) {
            val request=input().copy(fiveDayOrder=order)
            val review=CoachFirstProgramStartDomain.review(request)
            assertEquals("$order: ${review.issues}",
                FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW,review.status)
            val converted=CoachFirstProgramDraftConversionDomain.propose(
                review,request.setup,request.catalog,"fixed-order","Fixed order",4)
            assertEquals(converted.reason,FirstProgramDraftStatus.READY_FOR_SAVING_DRAFT,
                converted.status)
            val cycle=checkNotNull(converted.cycle)
            val block=cycle.blocks.single()
            assertEquals(CustomSplitIdentity.Named(ComposerSplit.ULPPL,order),block.split)
            val legacy=cycle.copy(blocks=listOf(block.copy(
                split=CustomSplitIdentity.Named(ComposerSplit.ULPPL))))
            assertTrue(CoachFirstProgramDraftConversionDomain.matchesColdReplay(legacy,cycle))
            assertFalse(CoachFirstProgramDraftConversionDomain.matchesColdReplay(
                legacy.copy(revision=2),cycle))
            assertFalse(CoachFirstProgramDraftConversionDomain.matchesColdReplay(
                legacy.copy(blocks=listOf(legacy.blocks.single().copy(days=block.days.map {
                    if(it.weekday==0)it.copy(label="Edited") else it
                }))),cycle))
            val days=block.days
            assertEquals(listOf(0,1,3,4,5),days.map{it.weekday})
            assertEquals(labels,days.map{it.label})
            assertTrue(days.all {day ->
                day.slots.any {slot -> slot.sets.any {it.type==DraftSetType.WORKING}}
            })
        }
    }

    @Test fun explicitBenchSquatTargetsBypassLegacyDeadliftCompanionOffer() {
        val source=input(version=CoachFirstProgramStartDomain.V15_POLICY_VERSION)
            .copy(fiveDayOrder=FiveDaySplitOrder.ULPPL,
                exactPrimaryDays=mapOf("barbell_bench" to 2,"back_squat" to 2))
        val candidate=CoachFirstProgramStartDomain.review(source)
        assertEquals(1,candidate.phasePoliciesChecked)
        assertEquals(source.exactPrimaryDays,candidate.policy?.primaryLiftMinimumDays)
        assertEquals(4,candidate.policy?.minimumPurposeDays?.get(ComposerSessionPurpose.STRENGTH_SKILL))
        assertTrue(candidate.issues.none{it.contains("bench 2 / squat 2 / deadlift 1")})
        if(candidate.status==FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW) {
            val week=checkNotNull(candidate.generation?.candidate?.catalogReview?.draft)
            for((id,count) in source.exactPrimaryDays) {
                assertEquals(count,week.visits.filter{it.exerciseId==id}
                    .map{it.dayIndex}.distinct().size)
            }
        } else {
            assertEquals(FirstProgramStartStatus.DRAFT_NEEDS_REVIEW,candidate.status)
            assertTrue(candidate.issues.any{it.contains("no alternative count or named lift")})
        }
        assertFalse(candidate.mayIssueWorkout)
    }

    @Test fun calibratedInclineOwnsExplicitStrengthDayWithoutChangingCatalog() {
        val source=input(starts=calibrations()-"conventional_deadlift",
            version=CoachFirstProgramStartDomain.V15_POLICY_VERSION).copy(
            fiveDayOrder=FiveDaySplitOrder.ULPPL,
            exactPrimaryDays=mapOf("barbell_bench" to 1,"incline_db_press" to 1,"back_squat" to 2))
        val incline=source.catalog.single{it.exerciseId=="incline_db_press"}
        assertEquals(ComposerRole.SECONDARY,incline.role)
        assertTrue(CoachGoalProgramPolicyDomain.eligibleExactStrengthPrimary(incline,TrainingPhase.STRENGTH))
        val review=CoachFirstProgramStartDomain.review(source)
        assertEquals(source.exactPrimaryDays,review.policy?.primaryLiftMinimumDays)
        assertEquals(review.issues.toString()+"; candidate="+review.generation?.candidate?.issues,
            FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW,review.status)
        val policy=checkNotNull(review.policy)
        assertEquals(ComposerRole.PRIMARY,CoachGoalProgramPolicyDomain.effectiveMovement(incline,policy).role)
        assertEquals(incline,CoachGoalProgramPolicyDomain.effectiveMovement(incline,policy.copy(revision="v15")))
        val converted=CoachFirstProgramDraftConversionDomain.propose(review,source.setup,
            source.catalog,"explicit-incline","Flat and incline",3)
        assertEquals(converted.reason,FirstProgramDraftStatus.READY_FOR_SAVING_DRAFT,converted.status)
        val cycle=checkNotNull(converted.cycle)
        val inputs=checkNotNull(CoachFirstProgramDraftConversionDomain.policyForInitialFullCycleReview(review,source.setup))
        val audit=CustomCycleCoachAuditDomain.review(cycle,source.setup,source.catalog,inputs)
        assertEquals(audit.issues.toString(),CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,audit.status)
        assertEquals(3,audit.weeks.size)
        for((id,count) in source.exactPrimaryDays) {
            val days=cycle.blocks.single().days.filter{day->day.slots.any{it.exerciseId==id}}
            assertEquals(count,days.size)
            assertTrue(days.all{it.purpose==ComposerSessionPurpose.STRENGTH_SKILL})
            for(day in days) {
                val slot=day.slots.single{it.exerciseId==id}
                assertEquals(ComposerRole.PRIMARY,slot.role)
                assertTrue(slot.pinned)
                val working=slot.sets.filter{it.type==DraftSetType.WORKING}
                assertTrue(working.isNotEmpty())
                assertTrue(working.all{(it.load as? DraftSetLoad.Verified)?.value?.compareTo(source.startingLoads.getValue(id))==0})
            }
        }
        val inclineDay=cycle.blocks.single().days.single{day->day.slots.any{it.exerciseId==incline.exerciseId}}
        val raw=CustomWorkoutSnapshotDomain.preview(cycle,source.setup,source.catalog,1,1,inclineDay.weekday)
        assertEquals(CustomWorkoutSnapshotResult.Rejected(CustomWorkoutSnapshotRefusal.INCOMPATIBLE_VARIANT),raw)
        for(week in 1..3) {
            val result=CustomWorkoutSnapshotDomain.reviewForConsent(cycle,source.setup,
                source.catalog,1,inputs,week,inclineDay.weekday)
            assertTrue(result.toString(),result is CustomWorkoutSnapshotResult.Preview)
            val snapshot=(result as CustomWorkoutSnapshotResult.Preview).snapshot
            val slot=snapshot.slots.single{it.exerciseId==incline.exerciseId}
            assertEquals(ComposerRole.PRIMARY,slot.role)
            assertEquals(incline.variantId,slot.variantId)
            assertFalse(snapshot.isIssued)
        }
        assertEquals(ComposerRole.SECONDARY,incline.role)
        assertFalse(audit.mayIssueWorkout)
    }

    @Test fun explicitStrengthTargetsRejectUnsupportedPolicyAndInvalidCalibration() {
        val valid=input(version=CoachFirstProgramStartDomain.V15_POLICY_VERSION)
            .copy(exactPrimaryDays=mapOf("barbell_bench" to 2,"back_squat" to 2))
        val invalid=listOf(
            valid.copy(policyVersion=CoachFirstProgramStartDomain.POLICY_VERSION),
            valid.copy(phase=TrainingPhase.HYPERTROPHY),
            valid.copy(exactPrimaryDays=mapOf("barbell_bench" to 0)),
            valid.copy(exactPrimaryDays=mapOf("barbell_bench" to 3,"back_squat" to 3)),
            valid.copy(exactPrimaryDays=mapOf("db_curl" to 2)),
            valid.copy(startingLoads=valid.startingLoads-"barbell_bench"))
        for(request in invalid) {
            val result=CoachFirstProgramStartDomain.review(request)
            assertEquals(FirstProgramStartStatus.INVALID_CALIBRATION,result.status)
            assertNull(result.prescription)
            assertFalse(result.mayIssueWorkout)
        }
    }

    @Test fun fixedFiveDayOrderRefusesAnExtraFocus() {
        val review=CoachFirstProgramStartDomain.review(input(
            phase=TrainingPhase.HYPERTROPHY).copy(
            extraFocuses=listOf(ComposerFocus.UPPER),fiveDayOrder=FiveDaySplitOrder.PPLUL))
        assertEquals(FirstProgramStartStatus.INVALID_CALIBRATION,review.status)
        assertNull(review.prescription)
    }

    @Test fun calibratedFiveDayULPPLCanReviewTwoBenchTwoSquatOneDeadliftWithNoLoadTransfer() {
        val result=CoachFirstProgramStartDomain.review(input())
        assertEquals(
            result.issues.joinToString(" | ")+
                " | candidate="+result.generation?.candidate?.issues+
                " | week="+result.generation?.candidate?.catalogReview?.draft?.let{
                    "primaryMissing="+it.daysWithUnmetPrimary+
                    "; requiredMissing="+it.missingRequiredVisits+
                    "; dose="+it.audit.muscles.values.filter {m->
                        m.gapToMev.signum()>0 || m.missingDirectDays>0 ||
                            m.excessAboveMrv.signum()>0
                    }.map{m->m.muscle to m.gapToMev}+
                    "; time="+it.audit.daysOutsidePreferredWindow+
                    "; sessions="+it.audit.sessions.map{day->
                        "${day.dayIndex}:${day.roundedMinutes}m:${day.finding}"
                    }
                },
            FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW,
            result.status)
        assertEquals(1,result.phasePoliciesChecked)
        assertEquals(mapOf("barbell_bench" to 2,"back_squat" to 2),
            result.policy?.primaryLiftMinimumDays)
        val generation=checkNotNull(result.generation)
        assertEquals(AthleteGenerationStatus.GENERATED_FOR_REVIEW,
            generation.status)
        val week=checkNotNull(generation.candidate?.catalogReview?.draft)
        val weekdays=checkNotNull(generation.candidate?.catalogReview
            ?.composedRequest).days.map{it.calendarDay}
        assertEquals(5,week.sessions.size)
        assertEquals(4,week.sessions.count{
            it.purpose==ComposerSessionPurpose.STRENGTH_SKILL
        })
        val visits=week.visits
        fun days(id:String)=visits.filter{it.exerciseId==id}
            .map{weekdays[it.dayIndex]}.toSet()
        assertEquals(2,days("barbell_bench").size)
        assertEquals(2,days("back_squat").size)
        assertEquals(1,days("conventional_deadlift").size)
        val deadliftIndex=visits.single{
            it.exerciseId=="conventional_deadlift"
        }.dayIndex
        assertEquals(ComposerSessionPurpose.STRENGTH_SKILL,
            week.sessions[deadliftIndex].purpose)
        assertTrue(week.sessions[deadliftIndex].orderedVisits.any{
            it.exerciseId=="back_squat"
        })
        // Three independently calibrated barbell skills must keep three
        // distinct working loads in the actual prescription. Comparing the
        // fixture to itself would not catch a cross-exercise weight transfer.
        val expectedLoads=mapOf("barbell_bench" to n("135"),
            "back_squat" to n("155"),"conventional_deadlift" to n("185"))
        val prescribed=checkNotNull(result.prescription)
        for((exerciseId,calibrated) in expectedLoads) {
            val actual=prescribed.sessions.flatMap {it.exercises}
                .filter {it.exerciseId==exerciseId}
            assertTrue("$exerciseId was never prescribed",actual.isNotEmpty())
            val working=actual.flatMap {it.sets }
                .filter {it.type==DraftSetType.WORKING}
            assertTrue("$exerciseId has no working sets",working.isNotEmpty())
            assertTrue("$exerciseId silently borrowed another load: $working",
                working.all {
                    (it.load as? DraftSetLoad.Verified)?.value==calibrated
                })
        }
        assertTrue(week.audit.satisfiesDeclaredHardConstraints)
        assertTrue(checkNotNull(result.prescription).finalAudit
            ?.daysOutsidePreferredWindow?.isEmpty()==true)
        assertFalse(result.mayIssueWorkout)
        assertFalse(result.maySaveProgram)
        // Do not stop at a correct preview: the actual four-week authored
        // cycle must preserve the companion deadlift as a protected exercise
        // and pass the same native all-week coaching audit.
        val source=input()
        val converted=CoachFirstProgramDraftConversionDomain.propose(
            result,source.setup,source.catalog,
            "five-day-first-block","ULPPL strength",4)
        assertEquals(converted.reason,
            FirstProgramDraftStatus.READY_FOR_SAVING_DRAFT,
            converted.status)
        val block=checkNotNull(converted.cycle).blocks.single()
        assertEquals(4,block.weeks)
        val visitsByDay=block.days.flatMap{day->
            day.slots.map{day.weekday to it}
        }
        val companion=visitsByDay.single{
            it.second.exerciseId=="conventional_deadlift"
        }
        assertTrue(companion.second.pinned)
        assertEquals(2,visitsByDay.count{
            it.second.exerciseId=="barbell_bench" && it.second.pinned
        })
        assertEquals(2,visitsByDay.count{
            it.second.exerciseId=="back_squat" && it.second.pinned
        })
        val auditInputs=checkNotNull(CoachFirstProgramDraftConversionDomain
            .policyForInitialFullCycleReview(result,source.setup))
        val audit=CustomCycleCoachAuditDomain.review(
            checkNotNull(converted.cycle),source.setup,source.catalog,auditInputs)
        assertEquals(audit.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,audit.status)
        assertEquals(result,CoachFirstProgramStartDomain.review(input()))
    }

    @Test fun strengthAndPeakKeepTheFiveDayTargetButV6SavedPolicyReplays() {
        val peak=CoachFirstProgramStartDomain.review(
            input(phase=TrainingPhase.PEAK))
        assertEquals(mapOf("barbell_bench" to 2,"back_squat" to 2),
            peak.policy?.primaryLiftMinimumDays)
        assertEquals(1,peak.phasePoliciesChecked)
        // A v7 "peak" label or minimum-days policy is not proof the real
        // composed peak week contains the requested exercise exposures.
        assertEquals("Peak week is not fully reviewable: ${peak.issues}",
            FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW,peak.status)
        val peakWeek=checkNotNull(peak.generation?.candidate?.catalogReview?.draft)
        val peakVisits=peakWeek.visits
        val benchDays=peakVisits.filter{it.exerciseId=="barbell_bench"}
            .map{it.dayIndex}.toSet()
        val squatDays=peakVisits.filter{it.exerciseId=="back_squat"}
            .map{it.dayIndex}.toSet()
        val deadliftDays=peakVisits.filter{it.exerciseId=="conventional_deadlift"}
            .map{it.dayIndex}.toSet()
        assertEquals(2,benchDays.size)
        assertEquals(2,squatDays.size)
        assertEquals(1,deadliftDays.size)
        assertTrue(deadliftDays.single() in squatDays)
        assertTrue(benchDays.intersect(squatDays).isEmpty())
        assertTrue(peakWeek.audit.satisfiesDeclaredHardConstraints)
        assertTrue(checkNotNull(peak.prescription?.finalAudit)
            .daysOutsidePreferredWindow.isEmpty())
        assertFalse(peak.mayIssueWorkout)
        // This is not proof of an individualized taper or meet-day peak.
        val previous=CoachFirstProgramStartDomain.review(input(
            version=CoachFirstProgramStartDomain.V6_POLICY_VERSION))
        assertEquals("first-program-reference-v6",previous.policy?.policyId)
        assertEquals("v6",previous.policy?.revision)
        assertTrue(CoachFirstProgramStartDomain.supportsPolicy(
            CoachFirstProgramStartDomain.V6_POLICY_VERSION))
        assertEquals("v14",CoachFirstProgramStartDomain.review(input())
            .policy?.revision)
        val savedV7=CoachFirstProgramStartDomain.review(input(
            version=CoachFirstProgramStartDomain.V7_POLICY_VERSION))
        assertEquals("v7",savedV7.policy?.revision)
        assertEquals(mapOf("barbell_bench" to 2,"back_squat" to 2),
            savedV7.policy?.primaryLiftMinimumDays)
        assertEquals(FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW,
            savedV7.status)
    }

    @Test fun v15StrengthAuditsEveryExecutableWeekForBothFixedOrders() {
        val expectedFrequencies=mapOf("barbell_bench" to 2,"back_squat" to 2,
            "conventional_deadlift" to 1)
        val expectedLoads=mapOf("barbell_bench" to n("135"),
            "back_squat" to n("155"),"conventional_deadlift" to n("185"))
        for(order in FiveDaySplitOrder.entries) {
            val baseline=input().copy(fiveDayOrder=order)
            val old=CoachFirstProgramStartDomain.review(baseline)
            val source=baseline.copy(policyVersion=CoachFirstProgramStartDomain.V15_POLICY_VERSION)
            val candidate=CoachFirstProgramStartDomain.review(source)
            assertEquals("$order: ${candidate.issues}",
                FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW,candidate.status)
            assertTrue(checkNotNull(candidate.generation?.candidate?.catalogReview
                ?.composedRequest).preferProductiveAccessoryPairs)
            val draft=CoachFirstProgramDraftConversionDomain.propose(candidate,source.setup,
                source.catalog,"v15-strength","Reviewed strength",4)
            assertEquals("$order: ${draft.reason}",
                FirstProgramDraftStatus.READY_FOR_SAVING_DRAFT,draft.status)
            val cycle=checkNotNull(draft.cycle)
            assertEquals(CustomSplitIdentity.Named(ComposerSplit.ULPPL,order),
                cycle.blocks.single().split)
            val inputs=checkNotNull(CoachFirstProgramDraftConversionDomain
                .policyForInitialFullCycleReview(candidate,source.setup))
            val audit=CustomCycleCoachAuditDomain.review(cycle,source.setup,source.catalog,inputs)
            assertEquals("$order: ${audit.issues}",
                CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,audit.status)
            assertEquals(4,audit.weeks.size)
            val review=checkNotNull(audit.structuralReview)
            for(number in 1..4) {
                val week=checkNotNull(CustomTrainingCycleDomain.week(review,number))
                assertEquals(listOf(0,1,3,4,5),week.days.map{it.weekday})
                val slots=week.days.flatMap{day->day.slots.map{day.weekday to it}}
                for((id,frequency) in expectedFrequencies) {
                    val matching=slots.filter{it.second.exerciseId==id}
                    assertEquals("$order week $number $id",frequency,
                        matching.map{it.first}.distinct().size)
                    assertTrue(matching.all{it.second.pinned})
                    val sets=matching.flatMap{it.second.sets}
                        .filter{it.type==DraftSetType.WORKING}
                    assertTrue(sets.isNotEmpty())
                    assertTrue("$order week $number $id: $sets",sets.all{
                        (it.load as? DraftSetLoad.Verified)?.value==expectedLoads.getValue(id)
                    })
                }
                val accessories=slots.filter{it.second.role==ComposerRole.ACCESSORY}
                assertTrue("$order week $number has no accessory work",accessories.isNotEmpty())
                val singles=accessories.count{it.second.sets.count{
                    set->set.type==DraftSetType.WORKING}==1}
                println("V15 strength $order week $number: ${audit.weeks[number-1].workingSets} working sets; $singles single-set accessory visits of ${accessories.size}")
            }
            assertFalse(draft.mayIssueWorkout)
            assertFalse(draft.mayApproveProgram)
            assertEquals(old,CoachFirstProgramStartDomain.review(baseline))
        }
    }

    @Test fun v15PeakReviewUsesRealWeekOverridesOrExplicitlyRefusesUnsafeTaper() {
        val legacy=input(phase=TrainingPhase.PEAK)
        val old=CoachFirstProgramStartDomain.review(legacy)
        val source=legacy.copy(policyVersion=CoachFirstProgramStartDomain.V15_POLICY_VERSION)
        val candidate=CoachFirstProgramStartDomain.review(source)
        assertEquals(candidate.issues.toString(),
            FirstProgramStartStatus.PRESCRIBED_DRAFT_FOR_REVIEW,candidate.status)
        assertEquals("v15",candidate.policy?.revision)
        assertTrue(checkNotNull(candidate.generation?.candidate?.catalogReview
            ?.composedRequest).preferProductiveAccessoryPairs)
        for(length in 2..4) {
            val draft=CoachFirstProgramDraftConversionDomain.propose(candidate,source.setup,
                source.catalog,"v15-peak-$length","Reviewed peak",length)
            if(draft.status==FirstProgramDraftStatus.READY_FOR_SAVING_DRAFT) {
                val cycle=checkNotNull(draft.cycle)
                val inputs=checkNotNull(CoachFirstProgramDraftConversionDomain
                    .policyForInitialFullCycleReview(candidate,source.setup))
                val audit=CustomCycleCoachAuditDomain.review(cycle,source.setup,source.catalog,inputs)
                assertEquals(audit.issues.toString(),CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,audit.status)
                assertEquals(length,cycle.blocks.single().weeks)
                assertEquals(length,audit.weeks.size)
                assertTrue(audit.weeks.zipWithNext().all{(before,after)->after.workingSets<before.workingSets})
                val review=checkNotNull(audit.structuralReview)
                val weeks=(1..length).map{checkNotNull(CustomTrainingCycleDomain.week(review,it))}
                for(week in weeks) {
                    val slots=week.days.flatMap{day->day.slots.map{day.weekday to it}}
                    for((id,frequency) in mapOf("barbell_bench" to 2,"back_squat" to 2,
                        "conventional_deadlift" to 1))
                        assertEquals(frequency,slots.filter{it.second.exerciseId==id}.map{it.first}.distinct().size)
                    assertTrue(slots.filter{it.second.role==ComposerRole.ACCESSORY}.all{
                        it.second.sets.count{set->set.type==DraftSetType.WORKING}>=2
                    })
                }
                assertTrue(cycle.weekOverrides.values.flatten().all { it.weekInBlock in 2..length })
                val replay=BasicProgramProgressionPlanDomain.review(cycle,
                    reviewedCatalog=source.catalog.associateBy{it.exerciseId},
                    experience=checkNotNull(source.setup.reviewed).experience,reviewedAuto=true)
                    as ProgramProgressionPlan.Ready
                for((blockId,edits) in cycle.weekOverrides) for(edit in edits) {
                    val assignment=replay.assignments.single {
                        it.key==ProgramProgressionSlotKey(blockId,edit.weekday,edit.slotId)
                    }
                    assertEquals(ProgramProgressionRoute.AUTHORED_WEEKLY_PERIODIZATION,assignment.route)
                    assertTrue(edit.weekInBlock in assignment.authoredWeekNumbers)
                    assertNull(assignment.basicStrategy)
                }
            } else {
                // No unsafe flat fallback, fabricated taper or approval.
                assertEquals(FirstProgramDraftStatus.CYCLE_REVIEW_FAILED,draft.status)
                assertTrue(draft.reason,draft.reason.contains("progressive 2–4 week peak"))
                assertNull(draft.cycle)
            }
            assertFalse(draft.mayIssueWorkout)
            assertFalse(draft.mayApproveProgram)
        }
        assertEquals(old,CoachFirstProgramStartDomain.review(legacy))
    }

    @Test fun impossibleGymAndTimeNeverQuietlyReduceTheNamedSkillFrequency() {
        val absentBar=setup(GymProfileDraft("no-barbell",LoadUnit.LB,
            mapOf("dumbbell-rack" to dumbbells),
            setOf("flat-bench","incline-bench","rack"),emptySet()))
        val absent=CoachFirstProgramStartDomain.review(
            input(reviewed=absentBar))
        assertEquals(FirstProgramStartStatus.INVALID_CALIBRATION,absent.status)
        assertFalse(absent.mayIssueWorkout)
        // The failed v7 rehearsal with 35 minutes of non-set overhead
        // had correct named lifts but sessions lasting 60–80 minutes.
        // The product must refuse that 40–60-minute preview rather than
        // silently hide the violation or reduce the required 2/2/1 visits.
        val cramped=CoachFirstProgramStartDomain.review(input(overhead=2100))
        assertEquals(FirstProgramStartStatus.DRAFT_NEEDS_REVIEW,cramped.status)
        assertEquals(mapOf("barbell_bench" to 2,"back_squat" to 2),
            cramped.policy?.primaryLiftMinimumDays)
        assertFalse(cramped.mayIssueWorkout)
                val tooLong=CoachFirstProgramStartDomain.review(input(overhead=3600))
        assertEquals(FirstProgramStartStatus.DRAFT_NEEDS_REVIEW,tooLong.status)
        assertEquals(mapOf("barbell_bench" to 2,"back_squat" to 2),
            tooLong.policy?.primaryLiftMinimumDays)
        assertTrue(tooLong.issues.any{
            it.contains("No lower-frequency substitution was silently accepted")
        })
        assertFalse(tooLong.mayIssueWorkout)
        assertEquals(1,tooLong.phasePoliciesChecked)
    }

    @Test fun noUncalibratedDeadliftOrRomanianHingeCanPretendToBeConventionalSkill() {
        val without=calibrations()-"conventional_deadlift"
        val alternative=CoachFirstProgramStartDomain.review(input(
            starts=without+("db_rdl" to n("30"))))
        assertFalse(alternative.issues.any{it.contains(
            "bench 2 / squat 2 / deadlift 1 goal")})
        assertFalse(alternative.chosenExerciseIds.contains("conventional_deadlift"))
        assertFalse(alternative.mayIssueWorkout)
    }
}
