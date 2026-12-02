package io.github.extracteddeath.pursuitiron.rebuild

import java.math.BigDecimal
import org.junit.Assert.*
import org.junit.Test

class CoachWeekComposerTest {
    private fun n(v:String)=BigDecimal(v)
    private fun credit(m:TrainingMuscle)=DeclaredMuscleCredit(
        m,MuscleCreditRole.DIRECT,BigDecimal.ONE)
    private fun bounds(vararg specific:DeclaredMuscleDoseBounds)=
        TrainingMuscle.entries.map {muscle->
            specific.firstOrNull {it.muscle==muscle} ?:dose(muscle,"0","0","0")
        }
    private fun dose(m:TrainingMuscle,min:String,max:String,cap:String,
        directDays:Int=0)=DeclaredMuscleDoseBounds(m,n(min),n(max),n(cap),directDays)
    private val available=VerifiedLoadStock.Totals(LoadUnit.LB,
        LoadBasis.DUMBBELL_PER_HAND,listOf(n("25"),n("30"),n("35"),n("40")))
    private fun option(id:String,m:TrainingMuscle,pattern:ComposerPattern,
        focus: Set<ComposerFocus> = setOf(ComposerFocus.FULL_BODY),
        equipment:ComposerEquipment=ComposerEquipment.Verified(
            LoadUnit.LB,n("30"),available),
        required:Int=0,visits:Int=3,gap:Int=2,priority:Int=1)=
        ComposerExerciseOption(id,pattern,focus,equipment,listOf(credit(m)),
            workSeconds=90,restSeconds=180,
            minimumSetsPerVisit=2,maximumSetsPerVisit=4,
            maximumVisits=visits,requiredVisits=required,
            minimumCalendarDayGap=gap,priority=priority)
    private val chest=TrainingMuscle.CHEST
    private val lats=TrainingMuscle.LATS
    private val quads=TrainingMuscle.QUADS
    private val chestOption=option("db-press",chest,ComposerPattern.HORIZONTAL_PRESS)
    private val backOption=option("db-row",lats,ComposerPattern.HORIZONTAL_PULL)
    private val legOption=option("goblet-squat",quads,ComposerPattern.SQUAT)
    // A fourth compatible pattern makes 2-pattern days possible across
    // Monday/Sunday without violating repeated-exercise recovery gaps.
    private val chestFly=option("chest-fly",chest,ComposerPattern.ISOLATION,
        gap=1)
    private fun days(calendar:List<Int> = listOf(0,2,4,6),
        focuses:List<ComposerFocus> = List(calendar.size){ComposerFocus.FULL_BODY},
        min:Int=18,max:Int?=50,hard:Int?=null,overhead:Int=600)=
        calendar.indices.map {i->
            ComposerDay(calendar[i],focuses[i],
                DeclaredSessionWindow(min,max,hard,overhead))
        }
    private fun base(
        exerciseOptions:List<ComposerExerciseOption> =
            listOf(chestOption,backOption,legOption,chestFly),
        bands:List<DeclaredMuscleDoseBounds> =
            bounds(dose(chest,"4","8","9",2),dose(lats,"4","8","9",2),
                dose(quads,"4","8","9",2)),
        schedule:List<ComposerDay> = days(),
        split:ComposerSplit=ComposerSplit.FULL_BODY,
        patterns:Int=2,
        maxPerDay:Int=4
    )=ComposerRequest(split,TrainingPhase.HYPERTROPHY,
        schedule,bands,exerciseOptions,maxPerDay,patterns)

    @Test fun confirmedZeroStockIsNotAnIssuedMachineOrDumbbellProgramLoad() {
        for(basis in listOf(LoadBasis.DUMBBELL_PER_HAND,
            LoadBasis.MACHINE_STACK,LoadBasis.CABLE_STACK,
            LoadBasis.SMITH_TOTAL,LoadBasis.EXERCISE_OVERRIDE,
            LoadBasis.ASSISTANCE_COUNTERWEIGHT)) {
            val stock=VerifiedLoadStock.Totals(LoadUnit.LB,basis,
                listOf(n("0"),n("5"),n("30")))
            val invalid=chestOption.copy(requiredVisits=2,
                equipment=ComposerEquipment.Verified(LoadUnit.LB,n("0"),stock))
            val result=CoachWeekComposer.compose(base(
                exerciseOptions=listOf(invalid,backOption,legOption,chestFly)))
            assertTrue("Stock 0 must not authorize issued $basis",
                invalid.exerciseId in result.excludedUnverifiedExerciseIds)
            assertEquals(2,result.missingRequiredVisits[invalid.exerciseId])
            assertTrue(result.visits.none{it.exerciseId==invalid.exerciseId})
        }
        // Landmine load means ADDED plates; the bar itself still carries mass.
        val landmine=VerifiedLoadStock.Totals(
            LoadUnit.LB,LoadBasis.LANDMINE_ADDED_PLATES,
            listOf(n("0"),n("5"),n("30")))
        val valid=chestOption.copy(requiredVisits=2,
            equipment=ComposerEquipment.Verified(LoadUnit.LB,n("0"),landmine))
        val approved=CoachWeekComposer.compose(base(
            exerciseOptions=listOf(valid,backOption,legOption,chestFly)))
        assertFalse(approved.excludedUnverifiedExerciseIds.contains(valid.exerciseId))
        assertEquals(2,approved.visits.count{it.exerciseId==valid.exerciseId})
    }

    @Test fun fourDayWeekBuildsRealDaysAndFulfillsDeclaredMuscleTargets() {
        val request=base()
        val output=CoachWeekComposer.compose(request)
        assertEquals(ComposerStatus.FEASIBLE_DRAFT_FOR_REVIEW,output.status)
        assertFalse(output.canIssueTargets)
        assertTrue(output.audit.satisfiesDeclaredHardConstraints)
        assertTrue(output.audit.daysWithoutWorkingSets.isEmpty())
        assertTrue(output.audit.daysOutsidePreferredWindow.isEmpty())
        assertTrue(output.daysBelowPatternPreference.isEmpty())
        assertTrue(output.missingRequiredVisits.isEmpty())
        assertTrue(output.visits.groupBy {it.dayIndex}.values.all {
            it.map {v->v.pattern}.distinct().size>=2
        })
        for(m in listOf(chest,lats,quads)) {
            val actual=checkNotNull(output.audit.muscles[m])
            assertTrue(actual.effectiveWorkingSets>=n("4"))
            assertTrue(actual.effectiveWorkingSets<=n("9"))
            assertTrue(actual.directTrainingDays>=2)
        }
        assertEquals(output.visits.sumOf {it.sets},output.week.exposures.size)
        assertTrue(output.week.exposures.all {it.kind==ExposureSetKind.WORKING})
    }

    @Test fun plannedDurationDoesNotInventARecoveryPeriodAfterWorkoutEnds() {
        val request=base()
        val result=CoachWeekComposer.compose(request)
        val byDay=result.week.exposures.groupBy {it.dayIndex}
        for(session in result.sessions) {
            val finalVisit=checkNotNull(session.orderedVisits.lastOrNull())
            val finalKey=finalVisit.exerciseId+":d"+session.dayIndex+
                ":s"+(finalVisit.sets-1)
            val exposures=checkNotNull(byDay[session.dayIndex])
            assertEquals(0,exposures.single {it.setKey==finalKey}.restSeconds)
            assertTrue(exposures.filter {it.setKey!=finalKey}.all {
                it.restSeconds==180
            })
            val expected=exposures.sumOf {
                it.activeSeconds.toLong()+it.restSeconds
            }+request.days[session.dayIndex].window.declaredNonSetSeconds
            assertEquals(expected,result.audit.sessions[session.dayIndex].declaredSeconds)
        }
        assertFalse(result.canIssueTargets)
    }

    @Test fun rebalanceExchangesOccupiedExerciseSlotToRepairMissingMuscleDose() {
        val original=base(
            exerciseOptions=listOf(chestOption,backOption,legOption),
            schedule=days(listOf(0,2,4),min=1,max=90),
            bands=bounds(dose(chest,"2","4","6",1),
                dose(lats,"2","4","6",1),dose(quads,"2","4","6",1)),
            patterns=1,maxPerDay=1)
        val authored=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"db-press",ComposerPattern.HORIZONTAL_PRESS,2))
        val before=WeeklyDoseFeasibilityDomain.audit(
            DeclaredTrainingWeek(original.phase,3,
                original.days.map {it.window},
                authored.flatMap {visit ->
                    (0 until visit.sets).map {ordinal ->
                        val option=original.exercises.first {
                            it.exerciseId==visit.exerciseId
                        }
                        PlannedWorkingExposure(
                            visit.exerciseId+":d"+visit.dayIndex+":s"+ordinal,
                            visit.dayIndex,ExposureSetKind.WORKING,
                            option.credits,option.workSeconds,option.restSeconds)
                    }
                },original.bounds))
        assertEquals(DoseFinding.BELOW_MEV,
            before.muscles[quads]?.finding)
        val repaired=CoachWeekComposer.rebalanceForReview(original,authored,
            ComposerRepairPermissions(mayReplaceExercises=true))
        assertEquals(3,repaired.size)
        assertTrue(repaired.any {it.exerciseId=="goblet-squat"})
        assertEquals(1,repaired.count {it.exerciseId=="db-press"})
        assertEquals(1,repaired.count {it.exerciseId=="db-row"})
        assertEquals(authored,authored.toList())
        assertEquals(repaired,CoachWeekComposer.rebalanceForReview(original,authored,
            ComposerRepairPermissions(mayReplaceExercises=true)))
    }

    @Test fun rebalanceMovesVisitIntoEmptyDayWithoutInventingSets() {
        val schedule=days(listOf(0,2,4),min=1,max=90)
        val request=base(
            exerciseOptions=listOf(chestOption,backOption,legOption),
            schedule=schedule,
            bands=bounds(dose(chest,"2","4","6",1),
                dose(lats,"2","4","6",1),dose(quads,"2","4","6",1)),
            patterns=1,maxPerDay=2)
        val authored=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(1,"goblet-squat",ComposerPattern.SQUAT,2))
        val repaired=CoachWeekComposer.rebalanceForReview(request,authored,
            ComposerRepairPermissions(mayMoveVisits=true))
        assertEquals(3,repaired.map {it.dayIndex}.distinct().size)
        assertEquals(authored.map {it.exerciseId}.toSet(),
            repaired.map {it.exerciseId}.toSet())
        assertEquals(6,repaired.sumOf {it.sets})
        assertTrue(repaired.all {it.dayIndex in 0..2})
        assertEquals(3,authored.size)
    }

    @Test fun repairingAnotherMuscleNeverTradesAwayAlreadyMetPinnedAppearances() {
        val primary=chestOption.copy(requiredVisits=2,maximumVisits=2)
        val rowPinned=backOption.copy(requiredVisits=1,maximumVisits=1)
        val request=base(
            exerciseOptions=listOf(primary,rowPinned,legOption),
            schedule=days(listOf(0,2,4),min=1,max=90),
            bands=bounds(dose(chest,"0","4","8",0),
                dose(lats,"0","2","8",0),
                dose(quads,"2","2","5",1)),
            patterns=1,maxPerDay=1)
        val authored=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"db-press",ComposerPattern.HORIZONTAL_PRESS,2))
        val repaired=CoachWeekComposer.rebalanceForReview(request,authored)
        assertEquals(2,repaired.count {it.exerciseId=="db-press"})
        assertEquals(1,repaired.count {it.exerciseId=="db-row"})
        assertEquals(0,repaired.count {it.exerciseId=="goblet-squat"})
        assertEquals(authored,repaired)
        assertEquals(3,authored.size)
    }

    @Test fun repairDoesNotBreakAlreadySatisfiedDirectMuscleTargets() {
        val noPin=chestOption.copy(requiredVisits=0,maximumVisits=2)
        val rowNoPin=backOption.copy(requiredVisits=0,maximumVisits=1)
        val request=base(
            exerciseOptions=listOf(noPin,rowNoPin,legOption),
            schedule=days(listOf(0,2,4),min=1,max=90),
            bands=bounds(dose(chest,"4","4","8",2),
                dose(lats,"2","2","8",1),
                dose(quads,"2","2","5",1)),
            patterns=1,maxPerDay=1)
        val authored=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"db-press",ComposerPattern.HORIZONTAL_PRESS,2))
        val repaired=CoachWeekComposer.rebalanceForReview(request,authored)
        assertEquals(2,repaired.count {it.exerciseId=="db-press"})
        assertEquals(0,repaired.count {it.exerciseId=="goblet-squat"})
        assertEquals(3,repaired.size)
    }

    @Test fun rebalanceCannotRemovePinnedVisitsOrInventEquipment() {
        val required=chestOption.copy(requiredVisits=2,maximumVisits=2,
            minimumCalendarDayGap=2)
        val unavailable=legOption.copy(
            equipment=ComposerEquipment.Verified(LoadUnit.LB,n("32.5"),available))
        val request=base(
            exerciseOptions=listOf(required,backOption,unavailable),
            schedule=days(listOf(0,2,4),min=1,max=90),
            bands=bounds(dose(chest,"4","6","8",2),
                dose(lats,"2","4","6",1),dose(quads,"2","4","6",1)),
            patterns=1,maxPerDay=1)
        val authored=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"db-press",ComposerPattern.HORIZONTAL_PRESS,2))
        val repaired=CoachWeekComposer.rebalanceForReview(request,authored)
        assertEquals(2,repaired.count {it.exerciseId=="db-press"})
        assertTrue(repaired.none {it.exerciseId=="goblet-squat"})
        assertTrue(repaired.any {it.exerciseId=="db-row"})
        assertThrows(IllegalArgumentException::class.java) {
            CoachWeekComposer.rebalanceForReview(request,
                authored+ComposerVisit(0,"goblet-squat",ComposerPattern.SQUAT,2))
        }
    }

    @Test fun identicalInputsYieldIdenticalWeekWithoutWritingWorkoutTargets() {
        val request=base()
        val first=CoachWeekComposer.compose(request)
        val second=CoachWeekComposer.compose(request)
        assertEquals(first.visits,second.visits)
        assertEquals(first.week,second.week)
        assertEquals(first.audit,second.audit)
        assertFalse(first.canIssueTargets)
        assertEquals(4,request.exercises.size)
    }

    @Test fun requiredAuthoredExercisesAreNeverSilentlyDropped() {
        val must=chestOption.copy(requiredVisits=2,priority=10)
        val output=CoachWeekComposer.compose(base(exerciseOptions=listOf(
            must,backOption,legOption)))
        assertTrue(output.visits.count {it.exerciseId==must.exerciseId}>=2)
        assertFalse(must.exerciseId in output.missingRequiredVisits)
        assertEquals(2,must.requiredVisits)
    }

    @Test fun unavailableEquipmentIsRejectedEvenWhenExerciseIsPinned() {
        val invalid=chestOption.copy(requiredVisits=2,
            equipment=ComposerEquipment.Verified(LoadUnit.LB,n("32.5"),available))
        val output=CoachWeekComposer.compose(base(exerciseOptions=listOf(
            invalid,backOption,legOption)))
        assertTrue(invalid.exerciseId in output.excludedUnverifiedExerciseIds)
        assertEquals(2,output.missingRequiredVisits[invalid.exerciseId])
        assertTrue(output.visits.none {it.exerciseId==invalid.exerciseId})
        assertEquals(ComposerStatus.CONSTRAINTS_UNRESOLVED,output.status)
    }

    @Test fun unverifiedInventoryDoesNotBecomeAHomeGymWeight() {
        val invalid=chestOption.copy(equipment=ComposerEquipment.Verified(
            LoadUnit.KG,n("30"),available))
        val output=CoachWeekComposer.compose(base(exerciseOptions=listOf(
            invalid,backOption,legOption)))
        assertTrue(invalid.exerciseId in output.excludedUnverifiedExerciseIds)
        assertFalse(output.audit.satisfiesDeclaredHardConstraints)
    }

    @Test fun verifiedBodyweightIsExplicitAndDoesNotRequirePhantomPlates() {
        val body=chestOption.copy(equipment=ComposerEquipment.Bodyweight)
        val report=CoachWeekComposer.compose(base(exerciseOptions=listOf(
            body,backOption,legOption)))
        assertFalse(body.exerciseId in report.excludedUnverifiedExerciseIds)
        assertTrue(report.visits.any {it.exerciseId==body.exerciseId})
    }

    @Test fun cyclicalRecoveryGapBlocksSundayMondayRepeatAsRealCalendarDays() {
        val chestOnly=chestOption.copy(requiredVisits=2,maximumVisits=2,
            minimumCalendarDayGap=2,
            allowedFocus=setOf(ComposerFocus.FULL_BODY))
        val schedule=days(listOf(0,3,6))
        val other=option("rows",lats,ComposerPattern.HORIZONTAL_PULL,
            gap=1,visits=3)
        val leg=option("legs",quads,ComposerPattern.SQUAT,gap=1,visits=3)
        val result=CoachWeekComposer.compose(base(
            exerciseOptions=listOf(chestOnly,other,leg),
            schedule=schedule,
            bands=bounds(dose(chest,"2","4","5",1),dose(lats,"2","6","8",1),
                dose(quads,"2","6","8",1))))
        val chestDays=result.visits.filter {it.exerciseId=="db-press"}
            .map {schedule[it.dayIndex].calendarDay}
        assertTrue(chestDays.size>=2)
        assertFalse(0 in chestDays && 6 in chestDays)
    }

    @Test fun impossibleMuscleDoseIsReportedWithoutFabricatedExercises() {
        val one=chestOption.copy(maximumVisits=1,maximumSetsPerVisit=2,
            minimumSetsPerVisit=2)
        val result=CoachWeekComposer.compose(base(
            exerciseOptions=listOf(one,backOption,legOption),
            bands=bounds(dose(chest,"8","10","12",2),
                dose(lats,"4","6","8",1),dose(quads,"4","6","8",1))))
        assertEquals(ComposerStatus.CONSTRAINTS_UNRESOLVED,result.status)
        assertEquals(DoseFinding.BELOW_MEV,result.audit.muscles[chest]?.finding)
        assertFalse(result.canIssueTargets)
        assertTrue(result.explanations.isNotEmpty())
    }

    @Test fun requiredSurplusDoesNotFreezeProductiveWorkForOtherMuscles() {
        val press=chestOption.copy(minimumSetsPerVisit=4,
            maximumSetsPerVisit=4,requiredVisits=1,maximumVisits=1)
        val row=backOption.copy(maximumVisits=1)
        val leg=legOption.copy(minimumSetsPerVisit=2,
            maximumSetsPerVisit=2,maximumVisits=1)
        val request=base(exerciseOptions=listOf(press,row,leg),
            schedule=days(calendar=listOf(0,2,4),min=30,max=60,
                overhead=300),patterns=1,
            bands=bounds(dose(chest,"2","2","5",1),
                dose(lats,"2","4","5",1),dose(quads,"2","2","2",1)))
        val authored=listOf(
            ComposerVisit(0,press.exerciseId,press.pattern,4),
            ComposerVisit(1,row.exerciseId,row.pattern,2),
            ComposerVisit(2,leg.exerciseId,leg.pattern,2))
        val result=CoachWeekComposer.rebalanceForReview(request,authored,
            ComposerRepairPermissions(mayAdjustSets=true))
        assertEquals(4,result.single{it.exerciseId==press.exerciseId}.sets)
        assertEquals(4,result.single{it.exerciseId==row.exerciseId}.sets)
        assertEquals(2,result.single{it.exerciseId==leg.exerciseId}.sets)
        assertEquals(8,authored.sumOf{it.sets})
    }

    @Test fun noJunkSetsAreAddedPastMavToFakeLongSession() {
        val schedule=days(min=75,max=90,overhead=300)
        val request=base(schedule=schedule,
            bands=bounds(dose(chest,"2","2","2",1),
                dose(lats,"2","2","2",1),dose(quads,"2","2","2",1)))
        val result=CoachWeekComposer.compose(request)
        assertTrue(result.audit.daysOutsidePreferredWindow.isNotEmpty())
        assertEquals(ComposerStatus.CONSTRAINTS_UNRESOLVED,result.status)
        assertTrue(result.audit.muscles.values.all {
            it.finding!=DoseFinding.ABOVE_MRV
        })
        assertTrue(result.explanations.any {it.contains("time range")})
    }

    @Test fun upperLowerFocusRejectsLegOptionsOnUpperAndViceVersa() {
        val schedule=days(focuses=listOf(ComposerFocus.UPPER,ComposerFocus.LOWER,
            ComposerFocus.UPPER,ComposerFocus.LOWER))
        val push=chestOption.copy(allowedFocus=setOf(ComposerFocus.UPPER))
        val pull=backOption.copy(allowedFocus=setOf(ComposerFocus.UPPER))
        val legs=legOption.copy(allowedFocus=setOf(ComposerFocus.LOWER))
        val result=CoachWeekComposer.compose(base(exerciseOptions=listOf(
            push,pull,legs),schedule=schedule,split=ComposerSplit.UPPER_LOWER,
            bands=bounds(dose(chest,"2","6","8",1),
                dose(lats,"2","6","8",1),dose(quads,"2","6","8",1)),
            patterns=1))
        assertTrue(result.visits.all {visit->
            val f=schedule[visit.dayIndex].focus
            when(visit.exerciseId) {
                "goblet-squat" -> f==ComposerFocus.LOWER
                else -> f==ComposerFocus.UPPER
            }
        })
    }

    @Test fun pplAndUlpplSchedulesAreSupportedWithExplicitFocus() {
        val full=listOf(ComposerFocus.UPPER,ComposerFocus.LOWER,
            ComposerFocus.PUSH,ComposerFocus.PULL,ComposerFocus.LEGS)
        val schedule=days(listOf(0,1,2,4,5),full)
        val choices=listOf(
            chestOption.copy(allowedFocus=setOf(ComposerFocus.UPPER,ComposerFocus.PUSH)),
            backOption.copy(allowedFocus=setOf(ComposerFocus.UPPER,ComposerFocus.PULL)),
            legOption.copy(allowedFocus=setOf(ComposerFocus.LOWER,ComposerFocus.LEGS)))
        val result=CoachWeekComposer.compose(base(exerciseOptions=choices,
            schedule=schedule,split=ComposerSplit.ULPPL,patterns=1,
            bands=bounds(dose(chest,"2","6","8",1),dose(lats,"2","6","8",1),
                dose(quads,"2","6","8",1))))
        assertTrue(result.visits.isNotEmpty())
        assertEquals(5,result.audit.sessions.size)
        val ppl=days(listOf(0,2,4),listOf(
            ComposerFocus.PUSH,ComposerFocus.PULL,ComposerFocus.LEGS))
        val pplResult=CoachWeekComposer.compose(base(
            exerciseOptions=choices.map {opt->
                opt.copy(allowedFocus=when(opt.exerciseId) {
                    "db-press" -> setOf(ComposerFocus.PUSH)
                    "db-row" -> setOf(ComposerFocus.PULL)
                    else -> setOf(ComposerFocus.LEGS)
                })
            },
            schedule=ppl,split=ComposerSplit.PUSH_PULL_LEGS,patterns=1))
        assertEquals(3,pplResult.audit.sessions.size)
        assertTrue(pplResult.visits.isNotEmpty())
    }

    @Test fun illFormedSchedulesAndInventedCreditsAreRejected() {
        val original=base()
        val invalid=listOf(
            original.copy(days=days(listOf(0,0,2,4))),
            original.copy(days=days(listOf(0,4,2,6))),
            original.copy(days=days(listOf(0,2))),
            original.copy(split=ComposerSplit.UPPER_LOWER),
            original.copy(exercises=listOf(chestOption,chestOption)),
            original.copy(exercises=listOf(chestOption.copy(
                credits=listOf(credit(chest),credit(chest))))),
            original.copy(exercises=listOf(chestOption.copy(workSeconds=0))),
            original.copy(exercises=listOf(chestOption.copy(requiredVisits=4))),
            original.copy(exercises=listOf(chestOption.copy(
                minimumSetsPerVisit=5,maximumSetsPerVisit=4)))
        )
        invalid.forEach {request ->
            assertThrows(IllegalArgumentException::class.java) {
                CoachWeekComposer.compose(request)
            }
        }
    }

    @Test fun sharedRecoveryFloorAlsoProtectsRepeatsOfSameExercise() {
        val grouped=chestOption.copy(
            minimumCalendarDayGap=1,recoveryGroup="heavy-bench",
            minimumGroupCalendarDayGap=2,
            maximumVisits=3,requiredVisits=2)
        val schedule=days(listOf(0,1,4),min=1,max=90)
        val result=CoachWeekComposer.compose(base(
            exerciseOptions=listOf(grouped,backOption,legOption,chestFly),
            schedule=schedule,patterns=1,
            bands=bounds(dose(chest,"4","8","10",1),
                dose(lats,"2","6","8",1),dose(quads,"2","6","8",1))))
        val groupedVisits=result.visits.filter {
            it.exerciseId==grouped.exerciseId
        }
        assertTrue(groupedVisits.size>=2)
        for(a in groupedVisits)for(b in groupedVisits) {
            if(a.dayIndex==b.dayIndex)continue
            val gap=kotlin.math.abs(schedule[a.dayIndex].calendarDay-
                schedule[b.dayIndex].calendarDay)
            assertTrue(minOf(gap,7-gap)>=2)
        }
        assertFalse(result.canIssueTargets)
    }

    @Test fun relatedHeavyMovementsRespectSharedRecoveryAcrossExerciseIds() {
        val first=chestOption.copy(exerciseId="bench-a",
            requiredVisits=1,recoveryGroup="heavy-press",
            minimumGroupCalendarDayGap=2)
        val second=chestOption.copy(exerciseId="bench-b",
            requiredVisits=1,recoveryGroup="heavy-press",
            minimumGroupCalendarDayGap=2)
        val schedule=days(calendar=listOf(0,1,4))
        val report=CoachWeekComposer.compose(base(
            exerciseOptions=listOf(first,second,backOption,legOption),
            schedule=schedule,patterns=1,
            bands=bounds(dose(chest,"4","8","10",1),
                dose(lats,"2","6","8",1),dose(quads,"2","6","8",1))))
        assertTrue(report.visits.any {it.exerciseId=="bench-a"})
        assertTrue(report.visits.any {it.exerciseId=="bench-b"})
        assertTrue(report.missingRequiredVisits.isEmpty())
        val heavy=report.visits.filter {
            it.exerciseId=="bench-a" || it.exerciseId=="bench-b"
        }
        for(a in heavy)for(b in heavy) {
            if(a.dayIndex==b.dayIndex)continue
            val gap=kotlin.math.abs(schedule[a.dayIndex].calendarDay-
                schedule[b.dayIndex].calendarDay)
            assertTrue(minOf(gap,7-gap)>=2)
        }
    }

    @Test fun malformedRecoveryGroupsCannotBypassTheScheduleAudit() {
        for(bad in listOf(
            chestOption.copy(recoveryGroup="Invalid Group!"),
            chestOption.copy(recoveryGroup="heavy-press",minimumGroupCalendarDayGap=0),
            chestOption.copy(recoveryGroup="heavy-press",minimumGroupCalendarDayGap=7)
        )) {
            assertThrows(IllegalArgumentException::class.java) {
                CoachWeekComposer.compose(base(exerciseOptions=listOf(bad,backOption,legOption)))
            }
        }
    }


    @Test fun authoredMainLiftStartsBeforeHigherPriorityOtherPrimary() {
        val required=chestOption.copy(exerciseId="main-bench",
            role=ComposerRole.PRIMARY,priority=1,
            requiredVisits=3,maximumVisits=3,minimumCalendarDayGap=1)
        val other=chestOption.copy(exerciseId="other-bench",
            role=ComposerRole.PRIMARY,priority=10,
            requiredVisits=3,maximumVisits=3,minimumCalendarDayGap=1)
        val schedule=days(calendar=listOf(0,2,4),min=1,max=90)
        val request=base(
            exerciseOptions=listOf(required,other,backOption,legOption),
            schedule=schedule,patterns=1,maxPerDay=4,
            bands=bounds(dose(chest,"12","20","24",1),
                dose(lats,"2","8","12",1),dose(quads,"2","8","12",1)))
            .copy(sessionIntents=listOf(
                ComposerSessionIntent(0,ComposerSessionPurpose.STRENGTH_SKILL,
                    "main-bench")))
        val result=CoachWeekComposer.compose(request)
        assertTrue(result.missingRequiredVisits.isEmpty())
        val first=result.sessions.first()
        assertTrue(first.requiredPrimaryScheduled)
        assertEquals("main-bench",first.orderedVisits.first().exerciseId)
        assertTrue(first.orderedVisits.any {it.exerciseId=="other-bench"})
        assertFalse(result.canIssueTargets)
    }

    @Test fun strengthDayPreservesExplicitMainLiftAndPlacesItBeforeAccessories() {
        val heavy=chestOption.copy(exerciseId="bench-primary",
            role=ComposerRole.PRIMARY,priority=8,
            requiredVisits=0,minimumCalendarDayGap=1,
            maximumVisits=1)
        val accessory=chestFly.copy(role=ComposerRole.ACCESSORY,priority=10)
        val request=base(exerciseOptions=listOf(heavy,accessory,backOption,legOption),
            patterns=1).copy(sessionIntents=listOf(
                ComposerSessionIntent(0,ComposerSessionPurpose.STRENGTH_SKILL,
                    "bench-primary")))
        val result=CoachWeekComposer.compose(request)
        assertEquals(emptySet<Int>(),result.daysWithUnmetPrimary)
        val monday=result.sessions.first()
        assertEquals(ComposerSessionPurpose.STRENGTH_SKILL,monday.purpose)
        assertEquals("bench-primary",monday.primaryExerciseId)
        assertTrue(monday.requiredPrimaryScheduled)
        assertEquals("bench-primary",monday.orderedVisits.first().exerciseId)
        assertFalse(result.canIssueTargets)
    }

    @Test fun unavailableMainLiftCannotBeSilentlyReplacedByAnotherPress() {
        val heavy=chestOption.copy(exerciseId="bench-primary",
            role=ComposerRole.PRIMARY,
            equipment=ComposerEquipment.Verified(LoadUnit.LB,n("32.5"),available))
        val substitute=chestFly.copy(role=ComposerRole.ACCESSORY)
        val report=CoachWeekComposer.compose(base(
            exerciseOptions=listOf(heavy,substitute,backOption,legOption),
            patterns=1).copy(sessionIntents=listOf(
                ComposerSessionIntent(0,ComposerSessionPurpose.STRENGTH_SKILL,
                    "bench-primary"))))
        assertEquals(setOf(0),report.daysWithUnmetPrimary)
        assertEquals(ComposerStatus.CONSTRAINTS_UNRESOLVED,report.status)
        assertFalse(report.sessions.first().requiredPrimaryScheduled)
        assertTrue("bench-primary" in report.excludedUnverifiedExerciseIds)
        assertTrue(report.explanations.any {it.contains("main lift")})
    }

    @Test fun dayIntentMustReferToRealPrimaryWithCompatibleDayFocus() {
        val valid=base(exerciseOptions=listOf(
            chestOption.copy(role=ComposerRole.PRIMARY),backOption,legOption))
        val bad=listOf(
            valid.copy(sessionIntents=listOf(
                ComposerSessionIntent(0,ComposerSessionPurpose.STRENGTH_SKILL,"db-row"))),
            valid.copy(sessionIntents=listOf(
                ComposerSessionIntent(0,ComposerSessionPurpose.HYPERTROPHY,"not-a-lift"))),
            valid.copy(sessionIntents=listOf(
                ComposerSessionIntent(4,ComposerSessionPurpose.STRENGTH_SKILL,"db-press"))),
            valid.copy(sessionIntents=listOf(
                ComposerSessionIntent(0,ComposerSessionPurpose.HYPERTROPHY),
                ComposerSessionIntent(0,ComposerSessionPurpose.STRENGTH_SKILL)))
        )
        bad.forEach {request ->
            assertThrows(IllegalArgumentException::class.java) {
                CoachWeekComposer.compose(request)
            }
        }
    }

    @Test fun ordinaryDaysKeepPurposeUnknownWithoutFakingStrengthIntent() {
        val result=CoachWeekComposer.compose(base())
        assertEquals(4,result.sessions.size)
        assertTrue(result.sessions.all {
            it.purpose==ComposerSessionPurpose.UNSPECIFIED &&
                it.primaryExerciseId==null && it.requiredPrimaryScheduled
        })
    }


    @Test fun rebalanceAddsMissingVerifiedVisitsInsteadOfLeavingDaysUnderfilled() {
        val request=base(
            exerciseOptions=listOf(chestOption,backOption,legOption),
            bands=bounds(dose(chest,"2","8","9"),
                dose(lats,"2","8","9"),dose(quads,"2","8","9")),
            schedule=days(listOf(0,2,4),min=1,max=90),
            patterns=2,maxPerDay=2)
        // One valid movement per day is not the best available week:
        // each day can carry two distinct patterns without breaking spacing.
        val seed=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"goblet-squat",ComposerPattern.SQUAT,2))
        val repaired=CoachWeekComposer.rebalanceForReview(request,seed,
            ComposerRepairPermissions(mayAddVisits=true))
        assertEquals(6,repaired.size)
        assertTrue(request.days.indices.all {day->
            repaired.filter {it.dayIndex==day}.map {it.pattern}.distinct().size==2
        })
        assertTrue(repaired.groupBy {it.exerciseId}.values.all {it.size<=3})
        assertTrue(repaired.all {it.sets in 2..4})
    }

    @Test fun rebalanceIncreasesExistingSetsToReachMinimumDose() {
        val onlyChest=chestOption.copy(maximumVisits=1)
        val request=base(
            exerciseOptions=listOf(onlyChest),
            bands=bounds(dose(chest,"3","4","4")),
            schedule=days(listOf(0,2,4),min=1,max=90),
            patterns=1,maxPerDay=1)
        val seed=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2))
        val repaired=CoachWeekComposer.rebalanceForReview(request,seed,
            ComposerRepairPermissions(mayAdjustSets=true))
        assertEquals(1,repaired.size)
        assertTrue(repaired.single().sets in 3..4)
        assertEquals("db-press",repaired.single().exerciseId)
    }


    @Test fun adaptiveRepairNeverPushesAnAlreadyInRangeDayPastItsPreferredMax() {
        val request=base(
            exerciseOptions=listOf(chestOption,backOption,legOption),
            bands=bounds(dose(chest,"2","8","9"),
                dose(lats,"2","8","9"),dose(quads,"2","8","9")),
            schedule=days(listOf(0,2,4),min=1,max=26),
            patterns=2,maxPerDay=2)
        val seed=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(0,"goblet-squat",ComposerPattern.SQUAT,2),
            ComposerVisit(1,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"goblet-squat",ComposerPattern.SQUAT,2))
        // Each seed day already fits in 25 minutes including declared setup.
        // One more set would exceed the explicitly preferred 26-minute max.
        val repaired=CoachWeekComposer.rebalanceForReview(request,seed,
            ComposerRepairPermissions(mayAdjustSets=true,mayAddVisits=true))
        assertEquals(6,repaired.size)
        assertTrue(repaired.all {it.sets==2})
        assertEquals((0..2).toSet(),repaired.map {it.dayIndex}.toSet())
    }


    @Test fun defaultReviewCannotSilentlyReplaceAnAuthoredExercise() {
        val request=base(
            exerciseOptions=listOf(chestOption,backOption,legOption),
            schedule=days(listOf(0,2,4),min=1,max=90),
            bands=bounds(dose(chest,"2","4","6",1),
                dose(lats,"2","4","6",1),dose(quads,"2","4","6",1)),
            patterns=1,maxPerDay=1)
        val authored=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"db-press",ComposerPattern.HORIZONTAL_PRESS,2))
        assertEquals(authored,CoachWeekComposer.rebalanceForReview(request,authored))
        val setOnly=CoachWeekComposer.rebalanceForReview(request,authored,
            ComposerRepairPermissions(mayAdjustSets=true))
        assertEquals(authored.map {it.exerciseId to it.dayIndex},
            setOnly.map {it.exerciseId to it.dayIndex})
        assertEquals(authored.size,setOnly.size)
        val replacement=CoachWeekComposer.rebalanceForReview(request,authored,
            ComposerRepairPermissions(mayReplaceExercises=true))
        assertTrue(replacement.any {it.exerciseId=="goblet-squat"})
        assertTrue(replacement.all {it.sets==2})
    }

    @Test fun independentRepairPermissionsDoNotGrantOtherEditTypes() {
        val request=base(
            exerciseOptions=listOf(chestOption,backOption,legOption),
            schedule=days(listOf(0,2,4),min=1,max=90),
            bands=bounds(dose(chest,"2","8","9"),
                dose(lats,"2","8","9"),dose(quads,"2","8","9")),
            patterns=2,maxPerDay=2)
        val seed=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"goblet-squat",ComposerPattern.SQUAT,2))
        val setOnly=CoachWeekComposer.rebalanceForReview(request,seed,
            ComposerRepairPermissions(mayAdjustSets=true))
        assertEquals(seed.map {it.exerciseId to it.dayIndex},
            setOnly.map {it.exerciseId to it.dayIndex})
        val added=CoachWeekComposer.rebalanceForReview(request,seed,
            ComposerRepairPermissions(mayAddVisits=true))
        assertTrue(added.size>seed.size)
        assertTrue(seed.all {it in added})
        assertTrue(added.all {it.sets==2})
    }


    @Test fun requiredAthleteExerciseCannotBeOutvotedByLargeMevDeficit() {
        val required=chestOption.copy(requiredVisits=1,maximumVisits=1)
        val back=backOption.copy(maximumVisits=3)
        val request=base(
            exerciseOptions=listOf(required,back),
            schedule=days(listOf(0,2,4),min=1,max=90),
            bands=bounds(dose(chest,"0","4","4"),
                dose(lats,"12","12","12",3)),
            patterns=1,maxPerDay=1)
        // Three back visits could meet the entire lat dose but would
        // silently omit the explicit athlete-required chest exercise.
        val draft=CoachWeekComposer.compose(request)
        assertEquals(1,draft.visits.count {it.exerciseId=="db-press"})
        assertTrue(draft.missingRequiredVisits.isEmpty())
        assertEquals(DoseFinding.BELOW_MEV,draft.audit.muscles[lats]?.finding)
        assertEquals(ComposerStatus.CONSTRAINTS_UNRESOLVED,draft.status)
        assertFalse(draft.canIssueTargets)
    }

    @Test fun namedPrimaryExerciseCannotBeOutvotedByUnrelatedMuscleDose() {
        val primary=chestOption.copy(role=ComposerRole.PRIMARY,
            maximumVisits=1,requiredVisits=0)
        val back=backOption.copy(maximumVisits=3)
        val request=base(
            exerciseOptions=listOf(primary,back),
            schedule=days(listOf(0,2,4),min=1,max=90),
            bands=bounds(dose(chest,"0","4","4"),
                dose(lats,"12","12","12",3)),
            patterns=1,maxPerDay=1).copy(
                sessionIntents=listOf(ComposerSessionIntent(
                    0,ComposerSessionPurpose.STRENGTH_SKILL,"db-press")))
        val draft=CoachWeekComposer.compose(request)
        assertEquals("db-press",draft.sessions[0].primaryExerciseId)
        assertTrue(draft.sessions[0].requiredPrimaryScheduled)
        assertTrue(draft.daysWithUnmetPrimary.isEmpty())
        assertEquals(DoseFinding.BELOW_MEV,draft.audit.muscles[lats]?.finding)
        assertEquals(ComposerStatus.CONSTRAINTS_UNRESOLVED,draft.status)
    }


    @Test fun boundedPairExchangeRepairsTwoFullDaysWithoutExtraVisits() {
        val longPress=chestOption.copy(maximumVisits=1,
            minimumSetsPerVisit=2,maximumSetsPerVisit=2,
            workSeconds=300,restSeconds=180)
        val shortRow=backOption.copy(maximumVisits=1,
            minimumSetsPerVisit=2,maximumSetsPerVisit=2,
            workSeconds=90,restSeconds=60)
        val shortSquat=legOption.copy(maximumVisits=1,
            minimumSetsPerVisit=2,maximumSetsPerVisit=2,
            workSeconds=90,restSeconds=60)
        val schedule=listOf(
            ComposerDay(0,ComposerFocus.FULL_BODY,
                DeclaredSessionWindow(1,6,null,0)),
            ComposerDay(2,ComposerFocus.FULL_BODY,
                DeclaredSessionWindow(12,16,null,0)),
            ComposerDay(4,ComposerFocus.FULL_BODY,
                DeclaredSessionWindow(1,6,null,0)))
        val request=base(
            exerciseOptions=listOf(longPress,shortRow,shortSquat),
            bands=bounds(dose(chest,"0","2","4"),
                dose(lats,"0","2","4"),dose(quads,"0","2","4")),
            schedule=schedule,patterns=1,maxPerDay=1)
        val authored=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"goblet-squat",ComposerPattern.SQUAT,2))
        // A single move would empty an occupied day and violate the
        // one-exercise cap on the destination. The pair must move together.
        assertEquals(authored,CoachWeekComposer.rebalanceForReview(
            request,authored))
        val repaired=CoachWeekComposer.rebalanceForReview(
            request,authored,ComposerRepairPermissions(mayMoveVisits=true))
        assertEquals(3,repaired.size)
        assertEquals(1,repaired.single {it.exerciseId=="db-press"}.dayIndex)
        assertEquals(0,repaired.single {it.exerciseId=="db-row"}.dayIndex)
        assertEquals(2,repaired.single {it.exerciseId=="goblet-squat"}.dayIndex)
        assertTrue(repaired.all {it.sets==2})
        assertEquals(authored.map {it.exerciseId}.toSet(),
            repaired.map {it.exerciseId}.toSet())
        assertEquals(repaired,CoachWeekComposer.rebalanceForReview(
            request,authored,ComposerRepairPermissions(mayMoveVisits=true)))
    }

    @Test fun pairExchangeCannotIgnoreDayFocus() {
        val upperPress=chestOption.copy(maximumVisits=1,
            allowedFocus=setOf(ComposerFocus.UPPER))
        val lowerSquat=legOption.copy(maximumVisits=1,
            allowedFocus=setOf(ComposerFocus.LOWER))
        val upperRow=backOption.copy(maximumVisits=1,
            allowedFocus=setOf(ComposerFocus.UPPER))
        val schedule=days(listOf(0,2,4),
            focuses=listOf(ComposerFocus.UPPER,ComposerFocus.LOWER,
                ComposerFocus.UPPER),min=1,max=90)
        val request=base(
            exerciseOptions=listOf(upperPress,lowerSquat,upperRow),
            bands=bounds(dose(chest,"0","4","6"),
                dose(lats,"0","4","6"),dose(quads,"0","4","6")),
            schedule=schedule,split=ComposerSplit.UPPER_LOWER,
            patterns=1,maxPerDay=1)
        val authored=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"goblet-squat",ComposerPattern.SQUAT,2),
            ComposerVisit(2,"db-row",ComposerPattern.HORIZONTAL_PULL,2))
        val repaired=CoachWeekComposer.rebalanceForReview(
            request,authored,ComposerRepairPermissions(mayMoveVisits=true))
        assertEquals(authored,repaired)
    }


    @Test fun generatedAndAuthoredSearchShareTheSameVolumeCeiling() {
        val limitedChest=chestOption.copy(maximumVisits=1,
            minimumSetsPerVisit=2,maximumSetsPerVisit=4)
        val onceBack=backOption.copy(maximumVisits=1)
        val onceLeg=legOption.copy(maximumVisits=1)
        val request=base(
            exerciseOptions=listOf(limitedChest,onceBack,onceLeg),
            bands=bounds(dose(chest,"2","2","2"),
                dose(lats,"2","2","4"),dose(quads,"2","2","4")),
            schedule=days(listOf(0,2,4),min=1,max=90),
            patterns=1,maxPerDay=1)
        val authored=listOf(
            ComposerVisit(0,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(1,"db-row",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(2,"goblet-squat",ComposerPattern.SQUAT,2))
        val reviewed=CoachWeekComposer.rebalanceForReview(
            request,authored,ComposerRepairPermissions(mayAdjustSets=true))
        assertEquals(2,reviewed.single {it.exerciseId=="db-press"}.sets)
        val generated=CoachWeekComposer.compose(request)
        assertEquals(2,generated.visits.single {it.exerciseId=="db-press"}.sets)
        assertEquals(DoseFinding.WITHIN_BOUNDS,
            generated.audit.muscles[chest]?.finding)
        assertFalse(generated.canIssueTargets)
    }


    @Test fun equivalentVerifiedFreeWeightReplacementAvoidsUnnecessaryCableCrowding() {
        val cableStock=VerifiedLoadStock.Totals(LoadUnit.LB,
            LoadBasis.CABLE_STACK,listOf(n("30")))
        val cable=ComposerEquipment.Verified(LoadUnit.LB,n("30"),cableStock)
        val cableChest=option("cable-chest",chest,
            ComposerPattern.HORIZONTAL_PRESS,equipment=cable,
            visits=1,gap=1)
        val cableBack=option("cable-back",lats,
            ComposerPattern.HORIZONTAL_PULL,equipment=cable,
            visits=1,gap=1)
        val dbChest=chestOption.copy(maximumVisits=1)
        val dbBack=backOption.copy(maximumVisits=1)
        val dbLeg=legOption.copy(maximumVisits=1)
        fun request(options:List<ComposerExerciseOption>)=base(
            exerciseOptions=options,
            bands=bounds(dose(chest,"4","4","8",1),
                dose(lats,"2","2","8",1),
                dose(quads,"2","2","8",1)),
            schedule=days(listOf(0,2,4),min=1,max=90,overhead=0),
            patterns=1,maxPerDay=2)
        val original=listOf(
            ComposerVisit(0,"cable-chest",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(0,"cable-back",ComposerPattern.HORIZONTAL_PULL,2),
            ComposerVisit(1,"db-press",ComposerPattern.HORIZONTAL_PRESS,2),
            ComposerVisit(2,"goblet-squat",ComposerPattern.SQUAT,2))
        val available=listOf(cableChest,cableBack,dbChest,dbBack,dbLeg)
        val candidate=request(available)
        val reviewed=CoachWeekComposer.rebalanceForReview(candidate,original,
            ComposerRepairPermissions(mayReplaceExercises=true))
        assertEquals(original.size,reviewed.size)
        assertTrue(reviewed.any {it.dayIndex==0 && it.exerciseId=="db-row"})
        assertFalse(reviewed.any {it.exerciseId=="cable-back"})
        assertTrue(reviewed.any {it.exerciseId=="cable-chest"})
        assertEquals(original.sumOf {it.sets},reviewed.sumOf {it.sets})
        assertEquals(reviewed,CoachWeekComposer.rebalanceForReview(candidate,
            original,ComposerRepairPermissions(mayReplaceExercises=true)))

        // Diversity is NEVER permission to invent stock or to remove a
        // required pinned movement. The exact authored arrangement remains.
        assertEquals(original,CoachWeekComposer.rebalanceForReview(
            request(available.filterNot {it.exerciseId=="db-row"}),original,
            ComposerRepairPermissions(mayReplaceExercises=true)))
        assertEquals(original,CoachWeekComposer.rebalanceForReview(
            request(available.map {
                if(it.exerciseId=="cable-back")it.copy(requiredVisits=1) else it
            }),original,ComposerRepairPermissions(mayReplaceExercises=true)))
    }

    @Test fun feasibleWeekHasSearchEvidenceWithoutClaimingWorkoutIssuance() {
        val first=CoachWeekComposer.compose(base())
        val second=CoachWeekComposer.compose(base())
        assertEquals(ComposerSearchConclusion.FEASIBLE_CANDIDATE_FOUND,
            first.searchEvidence.conclusion)
        assertTrue(first.searchEvidence.provableInputConflicts.isEmpty())
        assertTrue(first.searchEvidence.candidateEvaluations>0)
        assertEquals(first.searchEvidence,second.searchEvidence)
        assertFalse(first.canIssueTargets)
    }

    @Test fun impossibleVolumeIsProvenByOptimisticVerifiedCatalogUpperBound() {
        val only=chestOption.copy(maximumVisits=1,maximumSetsPerVisit=2,
            minimumSetsPerVisit=2)
        val result=CoachWeekComposer.compose(base(
            exerciseOptions=listOf(only,backOption,legOption),
            bands=bounds(dose(chest,"8","10","12",2),
                dose(lats,"4","6","8",1),dose(quads,"4","6","8",1))))
        assertEquals(ComposerSearchConclusion.PROVEN_CONFLICT_WITH_CURRENT_INPUTS,
            result.searchEvidence.conclusion)
        assertTrue(result.searchEvidence.provableInputConflicts.any {
            it.contains("CHEST") && it.contains("optimistic maximum dose")
        })
        assertFalse(result.canIssueTargets)
    }

    @Test fun unavailableRequiredEquipmentIsAProvenInputConflict() {
        val invalid=chestOption.copy(requiredVisits=2,
            equipment=ComposerEquipment.Verified(LoadUnit.LB,n("32.5"),available))
        val result=CoachWeekComposer.compose(base(
            exerciseOptions=listOf(invalid,backOption,legOption)))
        assertEquals(ComposerSearchConclusion.PROVEN_CONFLICT_WITH_CURRENT_INPUTS,
            result.searchEvidence.conclusion)
        assertTrue(result.searchEvidence.provableInputConflicts.any {
            it.contains("db-press") && it.contains("no verified eligible placement")
        })
    }

    @Test fun underlengthPreferenceIsNotMistakenForProvenInfeasibility() {
        val request=base(schedule=days(min=75,max=90,overhead=300),
            bands=bounds(dose(chest,"2","2","2",1),
                dose(lats,"2","2","2",1),dose(quads,"2","2","2",1)))
        val result=CoachWeekComposer.compose(request)
        assertEquals(ComposerStatus.CONSTRAINTS_UNRESOLVED,result.status)
        assertTrue(result.searchEvidence.provableInputConflicts.isEmpty())
        assertTrue(result.searchEvidence.conclusion==
            ComposerSearchConclusion.UNRESOLVED_LOCAL_SEARCH ||
            result.searchEvidence.conclusion==
                ComposerSearchConclusion.SEARCH_BUDGET_REACHED)
        assertTrue(result.explanations.any {it.contains("may exist")})
    }


    @Test fun strengthAndPeakPairSingleSetAccessoriesWithoutChangingDoseOrAnchors() {
        val curl=option("curl",TrainingMuscle.BICEPS,ComposerPattern.ISOLATION,
            required=1,visits=1,gap=1).copy(role=ComposerRole.ACCESSORY,
                minimumSetsPerVisit=1,maximumSetsPerVisit=3)
        val cable= curl.copy(exerciseId="cable-curl")
        val anchors=listOf(chestOption,backOption,legOption).map {
            it.copy(role=ComposerRole.PRIMARY,requiredVisits=1,
                maximumVisits=1,maximumSetsPerVisit=2)
        }
        val request=base(exerciseOptions=anchors+listOf(curl,cable),
            bands=bounds(dose(chest,"2","2","2",1),dose(lats,"2","2","2",1),
                dose(quads,"2","2","2",1),dose(TrainingMuscle.BICEPS,"4","4","4",1)),
            schedule=days(listOf(0,2,4),min=1,max=90),patterns=1,maxPerDay=4)
        val seed=anchors.mapIndexed {index,option ->
            ComposerVisit(index,option.exerciseId,option.pattern,2)
        }+listOf(ComposerVisit(0,curl.exerciseId,curl.pattern,1),
            ComposerVisit(0,cable.exerciseId,cable.pattern,3))
        val permissions=ComposerRepairPermissions(mayAdjustSets=true)
        for(phase in listOf(TrainingPhase.STRENGTH,TrainingPhase.PEAK)) {
            val opted=request.copy(phase=phase,preferProductiveAccessoryPairs=true)
            val repaired=CoachWeekComposer.rebalanceForReview(opted,seed,permissions)
            assertEquals(seed.take(3),repaired.take(3))
            assertEquals(seed.map{it.dayIndex to it.exerciseId},
                repaired.map{it.dayIndex to it.exerciseId})
            assertEquals(listOf(2,2),repaired.drop(3).map{it.sets})
            assertEquals(seed.sumOf{it.sets},repaired.sumOf{it.sets})
            assertEquals(seed,CoachWeekComposer.rebalanceForReview(opted,seed))
            assertEquals(seed,CoachWeekComposer.rebalanceForReview(
                opted.copy(preferProductiveAccessoryPairs=false),seed,permissions))
            val protected=opted.copy(exercises=opted.exercises.map {
                if(it.exerciseId==cable.exerciseId)it.copy(minimumSetsPerVisit=3)
                else it
            })
            assertEquals(seed,CoachWeekComposer.rebalanceForReview(protected,seed,permissions))
        }
        assertEquals(seed,CoachWeekComposer.rebalanceForReview(
            request.copy(preferProductiveAccessoryPairs=true),seed,permissions))
    }

    @Test fun consolidateShortCurlVisitsWithoutMergingMuscleIdentities() {
        val curl=option("curl",TrainingMuscle.BICEPS,ComposerPattern.ISOLATION,
            gap=1).copy(role=ComposerRole.ACCESSORY)
        val hammer=option("hammer",TrainingMuscle.BRACHIALIS,ComposerPattern.ISOLATION,
            gap=1).copy(role=ComposerRole.ACCESSORY)
        val press=chestOption.copy(requiredVisits=1,maximumVisits=1)
        val row=backOption.copy(requiredVisits=1,maximumVisits=1)
        val squat=legOption.copy(requiredVisits=1,maximumVisits=1)
        val request=base(exerciseOptions=listOf(curl,hammer,press,row,squat),
            bands=bounds(dose(chest,"2","2","2",1),dose(lats,"2","2","2",1),
                dose(quads,"2","2","2",1),
                dose(TrainingMuscle.BICEPS,"4","4","4",1),
                dose(TrainingMuscle.BRACHIALIS,"4","4","4",1)),
            schedule=days(listOf(0,2,4),min=1,max=90),
            patterns=1,maxPerDay=4).copy(preferConsolidatedAccessories=true)
        val seed=listOf(
            ComposerVisit(0,press.exerciseId,press.pattern,2),
            ComposerVisit(1,row.exerciseId,row.pattern,2),
            ComposerVisit(2,squat.exerciseId,squat.pattern,2),
            ComposerVisit(0,curl.exerciseId,curl.pattern,2),
            ComposerVisit(1,curl.exerciseId,curl.pattern,2),
            ComposerVisit(0,hammer.exerciseId,hammer.pattern,2),
            ComposerVisit(1,hammer.exerciseId,hammer.pattern,2))
        val permission=ComposerRepairPermissions.GENERATED_DRAFT
        val result=CoachWeekComposer.rebalanceForReview(request,seed,permission)
        val arms=result.filter{it.exerciseId in setOf("curl","hammer")}
        assertEquals(2,arms.size)
        assertEquals(setOf("curl","hammer"),arms.map{it.exerciseId}.toSet())
        assertTrue(arms.all{it.sets==4})
        assertEquals(2,arms.map{it.dayIndex}.distinct().size)
        assertEquals(seed.sumOf{it.sets},result.sumOf{it.sets})
        assertEquals(seed,CoachWeekComposer.rebalanceForReview(request,seed))
        val protected=request.copy(bounds=request.bounds.map{
            if(it.muscle==TrainingMuscle.BICEPS)
                it.copy(minimumDirectDays=2) else it})
        val retained=CoachWeekComposer.rebalanceForReview(protected,seed,permission)
        assertEquals(2,retained.count{it.exerciseId=="curl"})
        val pinned=request.copy(exercises=request.exercises.map{
            if(it.exerciseId=="hammer")it.copy(requiredVisits=2) else it})
        assertEquals(2,CoachWeekComposer.rebalanceForReview(pinned,seed,permission)
            .count{it.exerciseId=="hammer"})
        val capped=request.copy(exercises=request.exercises.map{
            if(it.exerciseId=="hammer")it.copy(maximumSetsPerVisit=3) else it})
        assertEquals(2,CoachWeekComposer.rebalanceForReview(capped,seed,permission)
            .count{it.exerciseId=="hammer"})
        assertEquals(4,CoachWeekComposer.rebalanceForReview(
            request.copy(preferConsolidatedAccessories=false),seed,permission)
            .count{it.exerciseId in setOf("curl","hammer")})
    }


    @Test fun lowerDayPermissionAllowsIsolatedTricepsButNotUpperCompoundReplacement() {
        val upper=setOf(ComposerFocus.UPPER,ComposerFocus.FULL_BODY)
        val lower=setOf(ComposerFocus.LOWER,ComposerFocus.FULL_BODY)
        val press=option("press",chest,ComposerPattern.HORIZONTAL_PRESS,
            focus=upper,required=2,visits=2,gap=1).copy(role=ComposerRole.PRIMARY)
        val squat=option("squat",quads,ComposerPattern.SQUAT,
            focus=lower,required=2,visits=2,gap=1).copy(role=ComposerRole.PRIMARY)
        val extension=option("extension",TrainingMuscle.TRICEPS,
            ComposerPattern.ISOLATION,focus=upper,required=3,visits=3,gap=1)
            .copy(role=ComposerRole.ACCESSORY)
        val compound=option("close-grip-press",TrainingMuscle.TRICEPS,
            ComposerPattern.HORIZONTAL_PRESS,focus=upper,gap=1)
            .copy(role=ComposerRole.SECONDARY)
        val schedule=days(listOf(0,1,3,4),
            listOf(ComposerFocus.UPPER,ComposerFocus.LOWER,
                ComposerFocus.UPPER,ComposerFocus.LOWER),min=1,max=90)
        val request=base(exerciseOptions=listOf(press,squat,extension,compound),
            bands=bounds(dose(chest,"4","4","4",2),dose(quads,"4","4","4",2),
                dose(TrainingMuscle.TRICEPS,"6","6","6",3)),
            schedule=schedule,split=ComposerSplit.UPPER_LOWER,
            patterns=1,maxPerDay=2)
        val allowed=CoachWeekComposer.compose(request.copy(allowDirectTricepsOnLower=true))
        assertEquals(ComposerStatus.FEASIBLE_DRAFT_FOR_REVIEW,allowed.status)
        assertEquals(3,allowed.visits.count{it.exerciseId=="extension"})
        val lowerVisits=allowed.visits.filter{it.dayIndex in setOf(1,3)}
        assertTrue(lowerVisits.any{it.exerciseId=="extension"})
        assertTrue(lowerVisits.none{it.exerciseId=="close-grip-press"})
        for(day in setOf(1,3))
            assertTrue(lowerVisits.any{it.dayIndex==day && it.exerciseId=="squat"})
        val denied=CoachWeekComposer.compose(request.copy(allowDirectTricepsOnLower=false))
        assertEquals(ComposerStatus.CONSTRAINTS_UNRESOLVED,denied.status)
        assertTrue(denied.visits.none{it.dayIndex in setOf(1,3) &&
            it.exerciseId in setOf("extension","close-grip-press")})
    }

}
