package io.github.extracteddeath.pursuitiron.rebuild

import java.math.BigDecimal
import org.junit.Assert.*
import org.junit.Test

class CustomCycleCoachAuditDomainTest {
    private fun n(s:String)=BigDecimal(s)
    private fun setup(
        selected:Set<Int> = setOf(0,2,4),
        excluded:Set<String> = emptySet(),
        gym:GymProfileDraft=GymProfileDraft("gym-1",LoadUnit.LB,emptyMap(),emptySet(),emptySet()),
        maxBarbells:Int=0
    ):AthleteSetupReview = CoachAthleteSetupDomain.review(AthleteSetupDraft(
        profileRevision="rev-1",athleteProfileId="athlete-1",
        goal=AthleteTrainingGoal.HYPERTROPHY,
        experience=AthleteExperience.ADVANCED,
        split=ComposerSplit.FULL_BODY,
        trainingWeekdays=selected,timezoneId="America/New_York",
        sessionTimeBucket=SessionTimeBucket.FORTY_TO_SIXTY,
        hardSessionLimit=HardSessionLimit.Minutes(60),
        gym=gym,
        allowBodyweight=true,allowSupersets=false,
        allowTricepsOnLower=false,maxBarbellExercisesPerDay=maxBarbells,
        focusedMuscles=emptySet(),reducedMuscles=emptySet(),
        excludedExerciseIds=excluded,lockedTrainingDays=emptySet(),
        hardTrainingDays=emptySet(),longTrainingDays=emptySet(),
        declaredRestDays=(0..6).filterNot{it in selected}.toSet()
    ))
    private fun authoredSet()=CustomAuthoredSet(
        DraftSetType.WORKING,DraftSetLoad.ExplicitBodyweight,
        RepBand(10,15),2,55,75)
    private fun authoredDay(day:Int)=CustomTrainingDay(
        day,"Core $day",ComposerSessionPurpose.HYPERTROPHY,
        listOf(CustomExerciseSlot("slot-$day","bodyweight_crunch",
            ComposerRole.ACCESSORY,listOf(authoredSet()))))
    private fun cycle(
        weeks:Int=3,
        days:List<CustomTrainingDay> = listOf(0,2,4).map(::authoredDay),
        overrides:Map<String,List<CustomWeekSlotOverride>> = emptyMap()
    )=CustomTrainingCycle("cycle-1",4,"athlete-1",
        AthleteTrainingGoal.HYPERTROPHY,"My fully custom plan",
        listOf(CustomTrainingBlock("block-1","Foundation",
            TrainingPhase.HYPERTROPHY,CustomBlockPurpose.TRAINING,
            weeks,CustomSplitIdentity.Freeform("Custom core"),days)),
        overrides)
    private fun bounds(absMev:String="3",absMrv:String="5")=
        TrainingMuscle.entries.map {m ->
            DeclaredMuscleDoseBounds(
                muscle=m,
                mev=if(m==TrainingMuscle.ABS)n(absMev) else n("0"),
                mav=if(m==TrainingMuscle.ABS)n("4") else n("0"),
                mrv=if(m==TrainingMuscle.ABS)n(absMrv) else n("0"),
                minimumDirectDays=if(m==TrainingMuscle.ABS)3 else 0)
        }
    private fun policy(
        bounds:List<DeclaredMuscleDoseBounds> = bounds()
    )=AuthoredGoalProgramPolicy(
        policyId="coach-1",revision="policy-1",rationale="Reviewed core dosage",
        athleteId="athlete-1",athleteRevision="rev-1",
        goal=AthleteTrainingGoal.HYPERTROPHY,
        experience=AthleteExperience.ADVANCED,
        split=ComposerSplit.FULL_BODY,phase=TrainingPhase.HYPERTROPHY,
        trainingDays=3,baselineBounds=bounds,
        selectedBounds=bounds,
        minimumPurposeDays=mapOf(ComposerSessionPurpose.HYPERTROPHY to 3)
    )
    private fun inputs(
        policy:AuthoredGoalProgramPolicy?=policy(),
        nonSet:Map<Int,Int> = mapOf(0 to 200,2 to 200,4 to 200)
    )=CustomCoachAuditInputs(
        policiesByPhase=if(policy==null)emptyMap()
            else mapOf(TrainingPhase.HYPERTROPHY to policy),
        nonSetSecondsByWeekday=nonSet)

    @Test fun exactUserAuthoredCycleCanReachReviewNotIssuance() {
        val source=cycle()
        val result=CustomCycleCoachAuditDomain.review(
            source,setup(),StarterExerciseTranche.movements(),inputs())
        assertEquals(result.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,result.status)
        assertEquals(3,result.weeks.size)
        assertEquals(listOf(0,2,4),result.weeks.first()
            .estimatedSecondsByDay.keys.toList())
        assertEquals(3,result.weeks.first().workingSets)
        assertEquals(n("3"),result.weeks.first()
            .totalSetCredits.getValue(TrainingMuscle.ABS))
        assertEquals(3,result.weeks.first()
            .directDays.getValue(TrainingMuscle.ABS))
        assertEquals(330L,result.weeks.first()
            .estimatedSecondsByDay.getValue(0))
        assertEquals(source,result.structuralReview!!.verifiedDraft)
        assertFalse(result.mayPublishApprovedProgram)
        assertFalse(result.mayIssueWorkout)
        assertFalse(result.mayAlterWorkoutHistory)
    }

    @Test fun v15TaperRealizesThreeDistinctWeeksWithProtectedSlotsAndExactDose() {
        val catalog=StarterExerciseTranche.movements()
        val core=catalog.single{it.exerciseId=="bodyweight_crunch"}
        val main=core.copy(exerciseId="taper-main",familyId="taper-main-family",
            role=ComposerRole.PRIMARY)
        val movements=catalog+main
        val days=listOf(0,2,4).map {day->
            CustomTrainingDay(day,"Day $day",ComposerSessionPurpose.STRENGTH_SKILL,
                listOf(CustomExerciseSlot("main-$day",main.exerciseId,
                    ComposerRole.PRIMARY,List(2){authoredSet()}),
                    CustomExerciseSlot("accessory-$day",core.exerciseId,
                        ComposerRole.ACCESSORY,List(4){authoredSet()},pinned=day==0)))
        }
        val block=CustomTrainingBlock("block-1","Peak",TrainingPhase.PEAK,
            CustomBlockPurpose.TRAINING,3,CustomSplitIdentity.Named(ComposerSplit.FULL_BODY),
            days)
        val source=cycle().copy(blocks=listOf(block))
        val bands=bounds(absMev="3",absMrv="30")
        val peak=policy(bands).copy(
            policyId=CoachFirstProgramStartDomain.V15_POLICY_VERSION,
            revision="v15",phase=TrainingPhase.PEAK,
            minimumPurposeDays=mapOf(ComposerSessionPurpose.STRENGTH_SKILL to 3),
            primaryLiftMinimumDays=mapOf(main.exerciseId to 3))
        val input=inputs().copy(policiesByPhase=mapOf(TrainingPhase.PEAK to peak),
            continuityPolicy=CustomCoachVolumeContinuityPolicy(n("0.20"),n("0.34")))
        val reviewed=setup()
        val before=CustomCycleCoachAuditDomain.review(source,reviewed,movements,input)
        assertEquals(before.issues.toString(),CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,before.status)
        val candidate=checkNotNull(CoachFirstProgramDraftConversionDomain.taperedPeakForReview(
            source,reviewed,movements,input))
        val audit=CustomCycleCoachAuditDomain.review(candidate,reviewed,movements,input)
        assertEquals(audit.issues.toString(),CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,audit.status)
        assertEquals(listOf(18,17,16),audit.weeks.map{it.workingSets})
        assertEquals(listOf(n("18"),n("17"),n("16")),
            audit.weeks.map{it.directSets.getValue(TrainingMuscle.ABS)})
        assertEquals(source.blocks,candidate.blocks)
        assertTrue(source.weekOverrides.isEmpty())
        assertTrue(candidate.weekOverrides.values.flatten().all{
            it.weekInBlock>=2 && it.weekday!=0 && it.slotId.startsWith("accessory-")
        })
        for(week in 1..3) {
            val resolved=checkNotNull(CustomTrainingCycleDomain.week(
                checkNotNull(audit.structuralReview),week))
            assertEquals(days.map{it.weekday},resolved.days.map{it.weekday})
            assertEquals(days.map{it.slots.first()},resolved.days.map{it.slots.first()})
            assertEquals(days.first(),resolved.days.first())
            assertTrue(resolved.days.all{it.slots.last().sets.size>=2})
            assertFalse(resolved.canIssueWorkout)
        }
        assertNull(CoachFirstProgramDraftConversionDomain.taperedPeakForReview(
            source,reviewed,movements,input.copy(continuityPolicy=null)))
        assertNull(CoachFirstProgramDraftConversionDomain.taperedPeakForReview(
            source,reviewed,movements,input.copy(continuityPolicy=
                CustomCoachVolumeContinuityPolicy(n("0"),n("0")))))
    }

    @Test fun exactStrengthPolicyAuditsEveryWeekAndRejectsUnrequestedExtraPrimaryDays() {
        val catalog=StarterExerciseTranche.movements()
        val core=catalog.single{it.exerciseId=="bodyweight_crunch"}
        val main=core.copy(exerciseId="exact-main",familyId="exact-main-family",
            role=ComposerRole.PRIMARY)
        val movements=catalog+main
        fun primary(day:Int)=CustomExerciseSlot("main-$day",main.exerciseId,
            ComposerRole.PRIMARY,listOf(authoredSet()),pinned=true)
        val days=listOf(0,2,4).map {day->
            val support=CustomExerciseSlot("accessory-$day",core.exerciseId,
                ComposerRole.ACCESSORY,listOf(authoredSet()))
            CustomTrainingDay(day,"Day $day",
                if(day==4)ComposerSessionPurpose.GENERAL_PREPARATION
                else ComposerSessionPurpose.STRENGTH_SKILL,
                if(day==4)listOf(support) else listOf(primary(day),support))
        }
        val block=CustomTrainingBlock("block-1","Strength",TrainingPhase.STRENGTH,
            CustomBlockPurpose.TRAINING,3,CustomSplitIdentity.Named(ComposerSplit.FULL_BODY),days)
        val source=cycle().copy(blocks=listOf(block))
        val bands=bounds(absMev="3",absMrv="10")
        val exact=policy(bands).copy(
            policyId=CoachFirstProgramStartDomain.V15_POLICY_VERSION,
            revision=CoachFirstProgramStartDomain.V15_EXACT_STRENGTH_REVISION,
            phase=TrainingPhase.STRENGTH,
            minimumPurposeDays=mapOf(ComposerSessionPurpose.STRENGTH_SKILL to 2,
                ComposerSessionPurpose.GENERAL_PREPARATION to 1),
            primaryLiftMinimumDays=mapOf(main.exerciseId to 2))
        fun audit(c:CustomTrainingCycle,p:AuthoredGoalProgramPolicy=exact)=
            CustomCycleCoachAuditDomain.review(c,setup(),movements,
                inputs().copy(policiesByPhase=mapOf(TrainingPhase.STRENGTH to p)))
        assertTrue(exact.hasExactStrengthTargets)
        val valid=audit(source)
        assertEquals(valid.issues.toString(),CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,valid.status)
        assertEquals(3,valid.weeks.size)
        val extra=source.copy(blocks=listOf(block.copy(days=days.map{day->
            if(day.weekday==4)day.copy(slots=listOf(primary(4))+day.slots) else day
        })))
        val excess=audit(extra)
        assertEquals(3,excess.issues.count{it.kind==CustomCoachIssueKind.PRIMARY_SKILL_FREQUENCY})
        assertFalse(excess.mayIssueWorkout)
        val missing=source.copy(blocks=listOf(block.copy(days=days.map{day->
            if(day.weekday==0)day.copy(slots=day.slots.filter{it.exerciseId!=main.exerciseId})
            else day
        })))
        val deficit=audit(missing)
        assertEquals(3,deficit.issues.count{it.kind==CustomCoachIssueKind.PRIMARY_SKILL_FREQUENCY})
        assertFalse(deficit.mayIssueWorkout)
        val legacy=exact.copy(revision="v15")
        assertFalse(legacy.hasExactStrengthTargets)
        assertTrue(audit(extra,legacy).issues.none{it.kind==CustomCoachIssueKind.PRIMARY_SKILL_FREQUENCY})
        assertEquals(source,valid.structuralReview?.verifiedDraft)
    }

    private fun mixedScopeTransition(expand:Boolean):CustomCoachAudit {
        val main=StarterExerciseTranche.movements().single {
            it.exerciseId=="bodyweight_crunch"
        }.copy(exerciseId="scope-main",familyId="scope-main-family",
            role=ComposerRole.PRIMARY)
        fun block(id:String,phase:TrainingPhase,current:Boolean)=CustomTrainingBlock(
            id,id,phase,CustomBlockPurpose.TRAINING,1,
            CustomSplitIdentity.Freeform("Scope transition"),
            listOf(0,2,4).map { day->
                val mainSets=if(expand && !current)2 else 1
                CustomTrainingDay(day,"Day $day",
                    if(phase==TrainingPhase.HYPERTROPHY)
                        ComposerSessionPurpose.HYPERTROPHY
                    else ComposerSessionPurpose.STRENGTH_SKILL,
                    listOf(CustomExerciseSlot("main-$day","scope-main",
                        ComposerRole.PRIMARY,List(mainSets){authoredSet()}))+
                        if(current)listOf(CustomExerciseSlot("hip-$day",
                            "side-lying-abduction",ComposerRole.ACCESSORY,
                            listOf(authoredSet()))) else emptyList())
            })
        fun scopedPolicy(phase:TrainingPhase,current:Boolean):AuthoredGoalProgramPolicy {
            val rows=(if(current)TrainingMuscleCoverage.current
                else TrainingMuscleCoverage.legacyV1).map { muscle->
                DeclaredMuscleDoseBounds(muscle,n("0"),n("0"),n("20"),0)
            }
            return policy(rows).copy(phase=phase,
                minimumPurposeDays=mapOf((if(phase==TrainingPhase.HYPERTROPHY)
                    ComposerSessionPurpose.HYPERTROPHY
                    else ComposerSessionPurpose.STRENGTH_SKILL) to 3))
        }
        val source=cycle(weeks=1).copy(blocks=listOf(
            block("scope-before",TrainingPhase.HYPERTROPHY,!expand),
            block("scope-after",TrainingPhase.STRENGTH,expand)))
        return CustomCycleCoachAuditDomain.review(source,setup(),
            StarterExerciseTranche.movements()+main,
            inputs().copy(policiesByPhase=mapOf(
                TrainingPhase.HYPERTROPHY to scopedPolicy(TrainingPhase.HYPERTROPHY,!expand),
                TrainingPhase.STRENGTH to scopedPolicy(TrainingPhase.STRENGTH,expand)),
                continuityPolicy=CustomCoachVolumeContinuityPolicy(
                    n("1"),if(expand)n("1") else n("0"))))
    }

    @Test fun newlyTrackedHipDoseIsNotAFabricatedRiseFromZero() {
        val result=mixedScopeTransition(expand=true)
        assertEquals(result.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,result.status)
        assertEquals(listOf(6,6),result.weeks.map{it.workingSets})
        assertFalse(result.weeks[0].directSets.containsKey(TrainingMuscle.HIP_ABDUCTORS))
        assertEquals(n("3"),result.weeks[1].directSets[TrainingMuscle.HIP_ABDUCTORS])
    }

    @Test fun retiringHipTrackingDoesNotInventADropToZero() {
        val result=mixedScopeTransition(expand=false)
        assertEquals(result.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,result.status)
        assertEquals(listOf(6,3),result.weeks.map{it.workingSets})
        assertEquals(n("3"),result.weeks[0].directSets[TrainingMuscle.HIP_ABDUCTORS])
        assertFalse(result.weeks[1].directSets.containsKey(TrainingMuscle.HIP_ABDUCTORS))
    }

    @Test fun fullCycleCoachAuditAccepts376ButNeverUnverifiedOverCapacityCatalog() {
        val canonical=StarterExerciseTranche.movements()
        val first=CoachExerciseCatalogDomain.MAX_CATALOG_ENTRIES
        fun synthetic(extra:Int):List<CatalogMovement> {
            val prototype=canonical.first()
            return canonical+(1..extra).map {index->
                prototype.copy(
                    exerciseId="unavailable-audit-catalog-$index",
                    familyId="unavailable-audit-family-$index",
                    variantId="provisional",
                    equipmentId="absent-physical-station",
                    expectedLoadBasis=LoadBasis.EXERCISE_OVERRIDE,
                    requiredFacilityIds=emptySet(),
                    attachmentId=null,
                    recoveryGroupId=null,
                    minimumRecoveryGroupDayGap=1)
            }
        }
        val baseline=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),canonical,inputs())
        assertEquals(CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,
            baseline.status)
        val widened=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),synthetic(376-canonical.size),inputs())
        assertEquals("Valid catalog expansion must not block the same authored cycle: ${widened.issues}",
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,widened.status)
        assertEquals(baseline.weeks,widened.weeks)
        assertEquals(baseline.structuralReview?.verifiedDraft,
            widened.structuralReview?.verifiedDraft)
        assertFalse(widened.mayPublishApprovedProgram)
        assertFalse(widened.mayIssueWorkout)
        val tooLarge=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),synthetic(first+1-canonical.size),inputs())
        assertTrue(tooLarge.issues.any{
            it.kind==CustomCoachIssueKind.CATALOG_UNVERIFIED})
        assertNotEquals(CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,
            tooLarge.status)
    }

    @Test fun namedReviewStillEnforcesOrdinaryFullCycleTimeAndStockChecks() {
        val stock=VerifiedLoadStock.Barbell(LoadUnit.LB,n("10"),
            mapOf(n("5") to 4,n("2.5") to 2))
        val reviewedSetup=setup(gym=GymProfileDraft("gym-1",LoadUnit.LB,
            mapOf("straight-bar" to stock),setOf("flat-bench","rack"),emptySet()),
            maxBarbells=1)
        val base=cycle(days=listOf(0,2,4).map{day->authoredDay(day).copy(
            slots=listOf(CustomExerciseSlot("slot-$day","barbell_bench",ComposerRole.PRIMARY,
                listOf(authoredSet().copy(load=DraftSetLoad.Verified(LoadUnit.LB,
                    LoadBasis.BARBELL_TOTAL,n("20")))))))})
        val stamp=CustomWorkoutSourceStamp("athlete-1","rev-1","cycle-1",base.revision,"gym-1",1)
        val key=CustomNamedPercentageWeekKey("block-1",1,0,"slot-0")
        val request=NamedPercentageRequest(BasicProgressionScope("athlete-1","cycle-1","gym-1",
            "block-1","block-1:d0","barbell_bench",null,LoadUnit.LB,LoadBasis.BARBELL_TOTAL),
            NamedPercentageScheme.FIVE_THREE_ONE,PercentageTier.PRIMARY,PercentageDayRole.STANDARD,
            PercentageReferenceKind.TRAINING_MAX,n("30"),true,1,3,1,stock)
        val draft=(CustomPercentageDraftDomain.review(CustomPercentageDraftSource(
            base,stamp,"block-1",1,0,"slot-0"),request) as CustomPercentageDraftResult.Proposed)
            .proposal.draft
        val evidence=listOf(CustomNamedPercentageWeekEvidence(key,request))
        val catalog=StarterExerciseTranche.movements()
        val tooLong=inputs(nonSet=mapOf(0 to 3600,2 to 200,4 to 200))
        val exact=CustomCycleCoachAuditDomain.reviewNamedForReview(draft,reviewedSetup,catalog,
            tooLong,stamp.copy(cycleRevision=draft.revision),evidence)
        assertEquals(exact.issues.toString(),draft,exact.structuralReview?.verifiedDraft)
        assertEquals(listOf(3,3,3),exact.weeks.map{it.workingSets})
        assertTrue(exact.issues.any{it.kind==CustomCoachIssueKind.SESSION_HARD_LIMIT})
        assertNotEquals(CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,exact.status)
        assertFalse(exact.mayIssueWorkout)
        val ordinary=CustomCycleCoachAuditDomain.review(draft,reviewedSetup,catalog,tooLong)
        assertNull(ordinary.structuralReview?.verifiedDraft)
        val missing=CustomCycleCoachAuditDomain.reviewNamedForReview(draft,reviewedSetup,catalog,
            tooLong,stamp.copy(cycleRevision=draft.revision),emptyList())
        assertNull(missing.structuralReview?.verifiedDraft)
    }

    @Test fun specialistSnapshotPreservesReviewedIntentAndCannotBypassWholeCycleAudit() {
        val stock=VerifiedLoadStock.Barbell(LoadUnit.LB,n("10"),
            mapOf(n("5") to 4,n("2.5") to 2))
        val reviewedSetup=setup(gym=GymProfileDraft("gym-1",LoadUnit.LB,
            mapOf("straight-bar" to stock),setOf("flat-bench","rack"),emptySet()),
            maxBarbells=1)
        val base=cycle(days=listOf(0,2,4).map{day->authoredDay(day).copy(
            slots=listOf(CustomExerciseSlot("slot-$day","barbell_bench",ComposerRole.PRIMARY,
                listOf(authoredSet().copy(load=DraftSetLoad.Verified(LoadUnit.LB,
                    LoadBasis.BARBELL_TOTAL,n("20")))))))})
        val stamp=CustomWorkoutSourceStamp("athlete-1","rev-1","cycle-1",base.revision,"gym-1",1)
        val key=CustomNamedPercentageWeekKey("block-1",1,0,"slot-0")
        val request=NamedPercentageRequest(BasicProgressionScope("athlete-1","cycle-1","gym-1",
            "block-1","block-1:d0","barbell_bench",null,LoadUnit.LB,LoadBasis.BARBELL_TOTAL),
            NamedPercentageScheme.FIVE_THREE_ONE,PercentageTier.PRIMARY,PercentageDayRole.STANDARD,
            PercentageReferenceKind.TRAINING_MAX,n("30"),true,1,3,1,stock)
        val draft=(CustomPercentageDraftDomain.review(CustomPercentageDraftSource(
            base,stamp,"block-1",1,0,"slot-0"),request) as CustomPercentageDraftResult.Proposed)
            .proposal.draft
        val evidence=listOf(CustomNamedPercentageWeekEvidence(key,request))
        val catalog=StarterExerciseTranche.movements()
        val chest=TrainingMuscle.entries.map{muscle->
            val main=muscle==TrainingMuscle.CHEST
            DeclaredMuscleDoseBounds(muscle,n(if(main)"3" else "0"),
                n(if(main)"4" else "0"),n("5"),if(main)3 else 0)
        }
        val coach=inputs(policy=policy(chest))
        fun review(week:Int=1,day:Int=0,proof:List<CustomNamedPercentageWeekEvidence> = evidence,
            coaching:CustomCoachAuditInputs=coach,source:CustomTrainingCycle=draft)=
            CustomWorkoutSnapshotDomain.reviewNamedForConsent(source,reviewedSetup,catalog,1,
                coaching,proof,week,day)
        val projected=review()
        assertTrue(projected.toString(),projected is CustomWorkoutSnapshotResult.Preview)
        val snapshot=(projected as CustomWorkoutSnapshotResult.Preview).snapshot
        val set=snapshot.slots.single().sets.single()
        val original=draft.weekOverrides.getValue("block-1").single().sets.single()
        assertEquals(original,set.prescription)
        assertEquals("cycle-1:w1:d0:slot-0:s1",set.setKey)
        assertEquals(5,set.prescription.exactRepTarget)
        assertEquals(n("25"),(set.prescription.load as DraftSetLoad.Verified).value)
        assertTrue(set.prescription.percentageIntent!!.repOut)
        assertEquals(stamp.copy(cycleRevision=draft.revision),snapshot.stamp)
        assertEquals(200,snapshot.declaredNonSetSeconds)
        assertFalse(snapshot.isIssued)
        assertFalse(snapshot.mayRecordSets)
        assertFalse(snapshot.mayFinishWorkout)
        val next=(review(week=2) as CustomWorkoutSnapshotResult.Preview).snapshot
        assertNull(next.slots.single().sets.single().prescription.percentageIntent)
        assertEquals(n("20"),(next.slots.single().sets.single().prescription.load as DraftSetLoad.Verified).value)
        assertTrue(CustomWorkoutSnapshotDomain.preview(draft,reviewedSetup,catalog,1,1,0)
            is CustomWorkoutSnapshotResult.Rejected)
        assertTrue(CustomWorkoutSnapshotDomain.reviewForConsent(draft,reviewedSetup,catalog,1,coach,1,0)
            is CustomWorkoutSnapshotResult.Rejected)
        assertTrue(review(proof=emptyList()) is CustomWorkoutSnapshotResult.Rejected)
        assertTrue(review(week=2,proof=listOf(evidence.single().copy(request=request.copy(
            confirmedReference=n("35"))))) is CustomWorkoutSnapshotResult.Rejected)
        assertTrue(review(week=2,coaching=coach.copy(nonSetSecondsByWeekday=mapOf(0 to 3600,2 to 200,4 to 200)))
            is CustomWorkoutSnapshotResult.Rejected)
        val changed=draft.copy(weekOverrides=mapOf("block-1" to listOf(
            draft.weekOverrides.getValue("block-1").single().copy(sets=listOf(
                original.copy(load=DraftSetLoad.Verified(LoadUnit.LB,LoadBasis.BARBELL_TOTAL,n("20"))))))))
        assertTrue(review(week=2,source=changed) is CustomWorkoutSnapshotResult.Rejected)
    }

    @Test fun initialTierRequiresExactIndependentEvidenceAcrossWholeCycle() {
        val stock=VerifiedLoadStock.Barbell(LoadUnit.LB,n("10"),
            mapOf(n("5") to 4,n("2.5") to 2))
        val reviewedSetup=setup(gym=GymProfileDraft("gym-1",LoadUnit.LB,
            mapOf("straight-bar" to stock),setOf("flat-bench","rack"),emptySet()),
            maxBarbells=1)
        val base=cycle(days=listOf(0,2,4).map{day->authoredDay(day).copy(
            slots=listOf(CustomExerciseSlot("slot-$day","barbell_bench",ComposerRole.PRIMARY,
                listOf(authoredSet().copy(load=DraftSetLoad.Verified(LoadUnit.LB,
                    LoadBasis.BARBELL_TOTAL,n("20")))))))})
        val stamp=CustomWorkoutSourceStamp("athlete-1","rev-1","cycle-1",base.revision,"gym-1",1)
        val key=CustomNamedPercentageWeekKey("block-1",1,0,"slot-0")
        val request=TieredLinearRequest("initial-workout",BasicProgressionScope(
            "athlete-1","cycle-1","gym-1","block-1","block-1:d0",
            "barbell_bench",null,LoadUnit.LB,LoadBasis.BARBELL_TOTAL),
            PercentageTier.PRIMARY,TieredLinearState(0,n("25")),true,emptyList(),
            stock,n("5"),1,sourceSlotId="slot-0")
        val draft=(CustomPercentageDraftDomain.reviewTiered(CustomPercentageDraftSource(
            base,stamp,"block-1",1,0,"slot-0"),request) as CustomPercentageDraftResult.Proposed)
            .proposal.draft
        val evidence=CustomTieredInitialWeekEvidence(key,request)
        val catalog=StarterExerciseTranche.movements()
        val chest=TrainingMuscle.entries.map{muscle->
            val main=muscle==TrainingMuscle.CHEST
            DeclaredMuscleDoseBounds(muscle,n(if(main)"3" else "0"),
                n(if(main)"4" else "0"),n("5"),if(main)3 else 0)
        }
        val coach=inputs(policy=policy(chest))
        val current=stamp.copy(cycleRevision=draft.revision)
        val audit=CustomCycleCoachAuditDomain.reviewSpecialistForReview(
            draft,reviewedSetup,catalog,coach,current,emptyList(),listOf(evidence))
        assertEquals(audit.toString(),CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,audit.status)
        fun preview(proof:List<CustomTieredInitialWeekEvidence> =listOf(evidence),
            week:Int=1,source:CustomTrainingCycle=draft,coaching:CustomCoachAuditInputs=coach)=
            CustomWorkoutSnapshotDomain.reviewSpecialistForConsent(source,reviewedSetup,catalog,
                1,coaching,emptyList(),proof,week,0)
        val result=preview()
        assertTrue(result.toString(),result is CustomWorkoutSnapshotResult.Preview)
        val snap=(result as CustomWorkoutSnapshotResult.Preview).snapshot
        val target=snap.slots.single().sets.single().prescription
        assertEquals(draft.weekOverrides.getValue("block-1").single().sets.single(),target)
        assertEquals(3,target.exactRepTarget)
        assertEquals(n("25"),(target.load as DraftSetLoad.Verified).value)
        assertEquals(0,target.percentageIntent!!.tierStage)
        assertTrue(target.percentageIntent!!.repOut)
        assertFalse(snap.isIssued)
        assertFalse(snap.mayRecordSets)
        assertFalse(snap.mayFinishWorkout)
        assertTrue(CustomWorkoutSnapshotDomain.reviewNamedForConsent(draft,reviewedSetup,
            catalog,1,coach,emptyList(),1,0) is CustomWorkoutSnapshotResult.Rejected)
        assertTrue(CustomWorkoutSnapshotDomain.reviewForConsent(draft,reviewedSetup,
            catalog,1,coach,1,0) is CustomWorkoutSnapshotResult.Rejected)
        assertTrue(preview(emptyList()) is CustomWorkoutSnapshotResult.Rejected)
        assertTrue(preview(listOf(evidence,evidence)) is CustomWorkoutSnapshotResult.Rejected)
        for(changed in listOf(request.copy(initialState=TieredLinearState(0,n("30"))),
            request.copy(initialState=TieredLinearState(1,n("25"))),
            request.copy(initialStateConfirmed=false),request.copy(recovery=true),
            request.copy(sourceSlotId="other-slot"),request.copy(verifiedStock=null))) {
            assertTrue(changed.toString(),preview(listOf(evidence.copy(request=changed)),week=2)
                is CustomWorkoutSnapshotResult.Rejected)
        }
        assertTrue(preview(week=2,coaching=coach.copy(
            nonSetSecondsByWeekday=mapOf(0 to 3600,2 to 200,4 to 200)))
            is CustomWorkoutSnapshotResult.Rejected)
        val next=(preview(week=2) as CustomWorkoutSnapshotResult.Preview).snapshot
        assertNull(next.slots.single().sets.single().prescription.percentageIntent)
    }

    @Test fun consecutiveTierProofsPreserveHistoricalTargetsAndAuditEveryTransition() {
        val stock=VerifiedLoadStock.Barbell(LoadUnit.LB,n("10"),
            mapOf(n("5") to 4,n("2.5") to 2))
        val reviewedSetup=setup(gym=GymProfileDraft("gym-1",LoadUnit.LB,
            mapOf("straight-bar" to stock),setOf("flat-bench","rack"),emptySet()),
            maxBarbells=1)
        val base=cycle(days=listOf(0,2,4).map{day->authoredDay(day).copy(
            slots=listOf(CustomExerciseSlot("slot-$day","barbell_bench",ComposerRole.PRIMARY,
                listOf(authoredSet().copy(load=DraftSetLoad.Verified(LoadUnit.LB,
                    LoadBasis.BARBELL_TOTAL,n("20")))))))})
        val stamp=CustomWorkoutSourceStamp("athlete-1","rev-1","cycle-1",base.revision,"gym-1",1)
        fun key(week:Int)=CustomNamedPercentageWeekKey("block-1",week,0,"slot-0")
        val scope=BasicProgressionScope("athlete-1","cycle-1","gym-1","block-1","block-1:d0",
            "barbell_bench",null,LoadUnit.LB,LoadBasis.BARBELL_TOTAL)
        val initial=TieredLinearRequest("initial-workout",scope,PercentageTier.PRIMARY,
            TieredLinearState(0,n("25")),true,emptyList(),stock,n("5"),1,sourceSlotId="slot-0")
        fun edit(c:CustomTrainingCycle,week:Int,request:TieredLinearRequest)=
            (CustomPercentageDraftDomain.reviewTiered(CustomPercentageDraftSource(c,
                stamp.copy(cycleRevision=c.revision),"block-1",week,0,"slot-0"),request)
                as CustomPercentageDraftResult.Proposed).proposal.draft
        fun exposure(request:TieredLinearRequest,order:Long,reps:Int):TieredLinearExposure {
            val result=TieredLinearProgressionDomain.review(request) as TieredLinearResult.Candidate
            return TieredLinearExposure(request.nextWorkoutId,order,scope,request.tier,
                result.state.stage,result.targets,result.targets.map{t->
                    WorkingSetFact(t.ordinal,SetOutcome.COMPLETED,t.load,reps,0,t.load,2)},
                !result.recovery,"slot-0",result.state.load.takeIf{result.recovery})
        }
        val first=edit(base,1,initial)
        val completed=exposure(initial,1,5)
        val light=initial.copy(nextWorkoutId="light-workout",completed=listOf(completed),recovery=true)
        val second=edit(first,2,light)
        val last=initial.copy(nextWorkoutId="next-workout",
            completed=listOf(completed,exposure(light,2,8)))
        val draft=edit(second,3,last)
        val root=listOf(CustomTieredInitialWeekEvidence(key(1),initial))
        val proofs=listOf(CustomTieredTransitionWeekEvidence(key(2),light),
            CustomTieredTransitionWeekEvidence(key(3),last))
        val current=stamp.copy(cycleRevision=draft.revision)
        val catalog=StarterExerciseTranche.movements()
        val chest=TrainingMuscle.entries.map{muscle->
            val main=muscle==TrainingMuscle.CHEST
            DeclaredMuscleDoseBounds(muscle,n(if(main)"3" else "0"),
                n(if(main)"4" else "0"),n("5"),if(main)3 else 0)
        }
        val coach=inputs(policy=policy(chest))
        fun audit(p:List<CustomTieredTransitionWeekEvidence> = proofs,
            roots:List<CustomTieredInitialWeekEvidence> = root)=
            CustomNamedPercentageCycleAuditDomain.reviewWithTierHistory(draft,current,emptyList(),roots,p)
        assertEquals(CustomNamedPercentageCycleAudit.Verified(3),audit())
        assertEquals(CustomNamedPercentageCycleAudit.Verified(3),audit(proofs.reversed()))
        fun preview(week:Int,p:List<CustomTieredTransitionWeekEvidence> = proofs)=
            CustomWorkoutSnapshotDomain.reviewSpecialistForConsent(draft,reviewedSetup,catalog,
                1,coach,emptyList(),root,week,0,p)
        val expected=listOf(n("25"),n("15"),n("30"))
        for(week in 1..3) {
            val result=preview(week)
            assertTrue(result.toString(),result is CustomWorkoutSnapshotResult.Preview)
            val snapshot=(result as CustomWorkoutSnapshotResult.Preview).snapshot
            val target=snapshot.slots.single().sets.single().prescription
            assertEquals(expected[week-1],(target.load as DraftSetLoad.Verified).value)
            assertEquals(week!=2,target.percentageIntent!!.repOut)
            assertEquals(week==2,target.percentageIntent!!.recovery)
            assertFalse(snapshot.isIssued)
        }
        assertTrue(audit(proofs.dropLast(1)) is CustomNamedPercentageCycleAudit.Refused)
        assertTrue(audit(roots=emptyList()) is CustomNamedPercentageCycleAudit.Refused)
        val invalid=listOf(last.copy(initialState=TieredLinearState(0,n("30"))),
            last.copy(maximumAuthorizedIncrease=n("10")),
            last.copy(completed=last.completed.drop(1)),
            last.copy(completed=last.completed.reversed()),
            last.copy(completed=listOf(completed.copy(workoutId="wrong-id"),last.completed.last())),
            last.copy(completed=listOf(completed.copy(observations=completed.observations.map{
                it.copy(actualReps=2)}),last.completed.last())),
            last.copy(completed=listOf(completed,last.completed.last().copy(
                issuedTargets=last.completed.last().issuedTargets.map{it.copy(repOut=true)}))))
        for(bad in invalid) {
            val changed=listOf(proofs.first(),proofs.last().copy(request=bad))
            assertTrue(bad.toString(),audit(changed) is CustomNamedPercentageCycleAudit.Refused)
            assertTrue(preview(1,changed) is CustomWorkoutSnapshotResult.Rejected)
        }
        // An inconsistent later correction cannot turn an issued historical
        // target into a different prescription. Its frozen proof still audits.
        assertEquals(CustomNamedPercentageCycleAudit.Verified(3),audit())
        assertTrue(CustomWorkoutSnapshotDomain.reviewSpecialistForConsent(draft,reviewedSetup,
            catalog,1,coach,emptyList(),root,1,0) is CustomWorkoutSnapshotResult.Rejected)
        assertTrue(CustomWorkoutSnapshotDomain.reviewForConsent(draft,reviewedSetup,catalog,
            1,coach,1,0) is CustomWorkoutSnapshotResult.Rejected)
    }

    @Test fun noAuthoredPolicyOrTimeEvidenceMeansNeverApproved() {
        val result=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),StarterExerciseTranche.movements())
        assertEquals(CustomCoachAuditStatus.COACHING_POLICY_REQUIRED,result.status)
        assertTrue(result.issues.any {
            it.kind==CustomCoachIssueKind.REVIEWED_POLICY_MISSING
        })
        assertTrue(result.issues.any {
            it.kind==CustomCoachIssueKind.NON_SET_TIME_UNDECLARED
        })
        assertTrue(result.weeks.all{it.estimatedSecondsByDay.values.all {v->v==null}})
        assertFalse(result.mayIssueWorkout)
    }

    @Test fun everyOverrideWeekIsMeasuredWithoutRewritingOtherWeeks() {
        val extra=List(6){authoredSet()}
        val overrides=mapOf("block-1" to listOf(
            CustomWeekSlotOverride(2,0,"slot-0",extra)))
        val result=CustomCycleCoachAuditDomain.review(
            cycle(overrides=overrides),setup(),
            StarterExerciseTranche.movements(),inputs())
        assertEquals(CustomCoachAuditStatus.COACHING_POLICY_REQUIRED,result.status)
        assertEquals(3,result.weeks[0].workingSets)
        assertEquals(8,result.weeks[1].workingSets)
        assertEquals(3,result.weeks[2].workingSets)
        assertTrue(result.issues.any {
            it.kind==CustomCoachIssueKind.CONTINUITY_POLICY_MISSING
        })
        assertTrue(result.issues.any {
            it.kind==CustomCoachIssueKind.ABOVE_WEEKLY_MRV &&
            it.location.startsWith("week.2.")
        })
        assertFalse(result.issues.any {
            it.kind==CustomCoachIssueKind.ABOVE_WEEKLY_MRV &&
            it.location.startsWith("week.1.")
        })
        assertEquals(1,cycle(overrides=overrides).blocks.single()
            .days.first().slots.single().sets.size)
    }

    @Test fun disabledMovementOrDifferentCalendarBlocksCoachReview() {
        val result=CustomCycleCoachAuditDomain.review(
            cycle(),setup(excluded=setOf("bodyweight_crunch")),
            StarterExerciseTranche.movements(),inputs())
        assertEquals(CustomCoachAuditStatus.INVALID_SOURCE,result.status)
        assertTrue(result.issues.any{
            it.kind==CustomCoachIssueKind.EXCLUDED_EXERCISE
        })
        assertTrue(result.issues.any{
            it.kind==CustomCoachIssueKind.INVALID_CUSTOM_CYCLE
        })
        val mismatch=CustomCycleCoachAuditDomain.review(
            cycle(days=listOf(authoredDay(0),authoredDay(2))),
            setup(),StarterExerciseTranche.movements(),inputs())
        assertTrue(mismatch.issues.any{
            it.kind==CustomCoachIssueKind.ATHLETE_SCHEDULE_CONFLICT
        })
        assertNotEquals(CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,
            mismatch.status)
    }

    @Test fun malformedPoliciesAndImpossibleTimeCapsAreActionable() {
        val bad=policy().copy(revision="bad revision")
        val denied=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),StarterExerciseTranche.movements(),
            inputs(policy=bad))
        assertTrue(denied.issues.any{
            it.kind==CustomCoachIssueKind.GOAL_POLICY_UNRESOLVED
        })
        val over=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),StarterExerciseTranche.movements(),
            inputs(nonSet=mapOf(0 to 3600,2 to 200,4 to 200)))
        assertTrue(over.issues.any{
            it.kind==CustomCoachIssueKind.SESSION_HARD_LIMIT
        })
    }
    private fun twoBlockCycle(recoverySecond: Boolean = false): CustomTrainingCycle {
        val source=cycle(weeks=1)
        val original=source.blocks.single()
        val first=original.copy(days=original.days.map { day ->
            if(day.weekday==4) day else day.copy(slots=day.slots.map {
                it.copy(sets=listOf(authoredSet(),authoredSet()))
            })
        })
        val second=original.copy(
            blockId="block-2",
            label="Next training block",
            purpose=if(recoverySecond) CustomBlockPurpose.RECOVERY
                else CustomBlockPurpose.TRAINING,
            days=original.days.map { day -> day.copy(slots=day.slots.map {
                it.copy(sets=listOf(authoredSet()))
            }) }
        )
        return source.copy(blocks=listOf(first,second))
    }

    private fun intraBlockFiveToThreeWeekCycle(): CustomTrainingCycle {
        val heavierSets=listOf(authoredSet(),authoredSet())
        val overrides=mapOf("block-1" to listOf(
            CustomWeekSlotOverride(1,0,"slot-0",heavierSets),
            CustomWeekSlotOverride(1,2,"slot-2",heavierSets)))
        return cycle(weeks=3,overrides=overrides)
    }

    @Test fun withinBlockDropNeedsExplicitContinuityEvenWhenBothWeeksMeetMev() {
        val original=intraBlockFiveToThreeWeekCycle()
        val audit=CustomCycleCoachAuditDomain.review(original,setup(),
            StarterExerciseTranche.movements(),inputs())
        assertEquals(listOf(5,3,3),audit.weeks.map {it.workingSets})
        assertEquals(CustomCoachAuditStatus.COACHING_POLICY_REQUIRED,audit.status)
        assertTrue(audit.issues.any {
            it.kind==CustomCoachIssueKind.CONTINUITY_POLICY_MISSING
        })
        assertTrue(audit.issues.none {
            it.kind in setOf(CustomCoachIssueKind.BELOW_WEEKLY_MEV,
                CustomCoachIssueKind.ABOVE_WEEKLY_MRV)
        })
        assertFalse(audit.mayIssueWorkout)
        assertEquals(1,original.blocks.single().days.first()
            .slots.single().sets.size)
    }

    @Test fun smallerWithinBlockDropLimitRefusesOtherwiseIndividuallyValidWeeks() {
        val audit=CustomCycleCoachAuditDomain.review(
            intraBlockFiveToThreeWeekCycle(),setup(),
            StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.25"),n("0.25"))))
        assertEquals(CustomCoachAuditStatus.UNRESOLVED,audit.status)
        assertTrue(audit.issues.any {
            it.kind==CustomCoachIssueKind.UNJUSTIFIED_BLOCK_VOLUME_DROP &&
                it.location.contains("week.2.block.block-1")
        })
        assertTrue(audit.issues.any {
            it.kind==CustomCoachIssueKind.DIRECT_MUSCLE_DROP &&
                it.location.contains("week.2.ABS")
        })
    }

    @Test fun explicitlyApprovedWithinBlockDoseTransitionCanPassFullAudit() {
        val original=intraBlockFiveToThreeWeekCycle()
        val audit=CustomCycleCoachAuditDomain.review(
            original,setup(),StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.5"),n("0.5"))))
        assertEquals(audit.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,audit.status)
        assertTrue(audit.issues.none {
            it.kind in setOf(CustomCoachIssueKind.CONTINUITY_POLICY_MISSING,
                CustomCoachIssueKind.UNJUSTIFIED_BLOCK_VOLUME_DROP,
                CustomCoachIssueKind.DIRECT_MUSCLE_DROP)
        })
        assertEquals(listOf(5,3,3),audit.weeks.map {it.workingSets})
        assertFalse(audit.mayIssueWorkout)
    }

    private fun intraBlockThreeToFiveWeekCycle(): CustomTrainingCycle {
        val ramp=listOf(authoredSet(),authoredSet())
        val overrides=mapOf("block-1" to listOf(
            CustomWeekSlotOverride(2,0,"slot-0",ramp),
            CustomWeekSlotOverride(2,2,"slot-2",ramp),
            CustomWeekSlotOverride(3,0,"slot-0",ramp),
            CustomWeekSlotOverride(3,2,"slot-2",ramp)))
        return cycle(weeks=3,overrides=overrides)
    }

    @Test fun weeklyVolumeRampNeedsReviewedIncreaseCeilingEvenInsideMevMrv() {
        val source=intraBlockThreeToFiveWeekCycle()
        val missing=CustomCycleCoachAuditDomain.review(
            source,setup(),StarterExerciseTranche.movements(),inputs())
        assertEquals(listOf(3,5,5),missing.weeks.map {it.workingSets})
        assertEquals(CustomCoachAuditStatus.COACHING_POLICY_REQUIRED,
            missing.status)
        assertTrue(missing.issues.any {
            it.kind==CustomCoachIssueKind.CONTINUITY_POLICY_MISSING
        })
        val dropOnly=CustomCycleCoachAuditDomain.review(
            source,setup(),StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.5"),n("0.5"))))
        assertEquals(CustomCoachAuditStatus.COACHING_POLICY_REQUIRED,
            dropOnly.status)
        assertTrue(dropOnly.issues.any {
            it.kind==CustomCoachIssueKind.CONTINUITY_POLICY_MISSING
        })
    }

    @Test fun cappedWeeklyRampRejectsOversizedSetsAndMuscleSpecificIncrease() {
        val result=CustomCycleCoachAuditDomain.review(
            intraBlockThreeToFiveWeekCycle(),setup(),
            StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.5"),n("0.5"),n("0.5"),n("0.5"))))
        assertEquals(CustomCoachAuditStatus.UNRESOLVED,result.status)
        assertTrue(result.issues.any {
            it.kind==CustomCoachIssueKind.UNJUSTIFIED_TRAINING_VOLUME_SPIKE &&
                it.location.contains("week.2.block.block-1")
        })
        assertTrue(result.issues.any {
            it.kind==CustomCoachIssueKind.DIRECT_MUSCLE_SPIKE &&
                it.location.contains("week.2.ABS")
        })
        assertFalse(result.mayIssueWorkout)
    }

    @Test fun explicitlyAuthorizedWeeklyRampCanPassWithoutInventingAnySets() {
        val source=intraBlockThreeToFiveWeekCycle()
        val review=CustomCycleCoachAuditDomain.review(
            source,setup(),StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.5"),n("0.5"),n("0.75"),n("0.75"))))
        assertEquals(review.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,review.status)
        assertTrue(review.issues.none {
            it.kind in setOf(CustomCoachIssueKind.CONTINUITY_POLICY_MISSING,
                CustomCoachIssueKind.UNJUSTIFIED_TRAINING_VOLUME_SPIKE,
                CustomCoachIssueKind.DIRECT_MUSCLE_SPIKE)
        })
        assertEquals(listOf(3,5,5),review.weeks.map {it.workingSets})
        assertEquals(1,source.blocks.single().days.first()
            .slots.single().sets.size)
        assertFalse(review.mayIssueWorkout)
    }

    @Test fun unexplainedBlockVolumeCollapseIsNotApproved() {
        val cycle=twoBlockCycle()
        val audit=CustomCycleCoachAuditDomain.review(
            cycle,setup(),StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.25"),n("0.25"))))
        assertEquals(listOf(5,3),audit.weeks.map {it.workingSets})
        assertEquals(CustomCoachAuditStatus.UNRESOLVED,audit.status)
        assertTrue(audit.issues.any {
            it.kind==CustomCoachIssueKind.UNJUSTIFIED_BLOCK_VOLUME_DROP &&
                it.location.contains("block-2")
        })
        assertTrue(audit.issues.any {
            it.kind==CustomCoachIssueKind.DIRECT_MUSCLE_DROP &&
                it.location.contains("ABS")
        })
        assertFalse(audit.mayIssueWorkout)
        assertEquals(5,cycle.blocks.first().days.flatMap { it.slots }
            .flatMap { it.sets }.count {it.type==DraftSetType.WORKING})
    }

    @Test fun expresslyReviewedTransitionLimitCanAcceptThreeOfFiveSets() {
        val result=CustomCycleCoachAuditDomain.review(
            twoBlockCycle(),setup(),StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.5"),n("0.5"))))
        assertEquals(result.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,result.status)
        assertTrue(result.issues.none {
            it.kind in setOf(CustomCoachIssueKind.UNJUSTIFIED_BLOCK_VOLUME_DROP,
                CustomCoachIssueKind.DIRECT_MUSCLE_DROP)
        })
    }

    @Test fun declaredRecoveryBlockIsNotMisreportedAsNormalTrainingCollapse() {
        val result=CustomCycleCoachAuditDomain.review(
            twoBlockCycle(recoverySecond=true),setup(),
            StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.1"),n("0.1"))))
        assertTrue(result.issues.none {
            it.kind in setOf(CustomCoachIssueKind.UNJUSTIFIED_BLOCK_VOLUME_DROP,
                CustomCoachIssueKind.DIRECT_MUSCLE_DROP)
        })
    }

    @Test fun missingContinuityPolicyBlocksTwoTrainingBlocksEvenIfBothMeetMev() {
        val audit=CustomCycleCoachAuditDomain.review(
            twoBlockCycle(),setup(),StarterExerciseTranche.movements(),
            inputs())
        assertEquals(listOf(5,3),audit.weeks.map { it.workingSets })
        assertEquals(CustomCoachAuditStatus.COACHING_POLICY_REQUIRED,audit.status)
        assertTrue(audit.issues.any {
            it.kind==CustomCoachIssueKind.CONTINUITY_POLICY_MISSING
        })
        assertFalse(audit.mayIssueWorkout)
    }

    @Test fun invalidContinuityPolicyNeverPassesSilently() {
        val result=CustomCycleCoachAuditDomain.review(
            twoBlockCycle(),setup(),StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("1.5"),n("-0.1"))))
        assertEquals(CustomCoachAuditStatus.UNRESOLVED,result.status)
        assertTrue(result.issues.any {
            it.kind==CustomCoachIssueKind.CONTINUITY_POLICY_INVALID
        })
    }

    private fun completeUserPolicyRequest():CustomCoachPolicyAuthoringRequest {
        val complete=TrainingMuscle.entries.associateWith{m->
            if(m==TrainingMuscle.ABS)
                CustomMuscleDoseEntry("3","4","5","3")
            else CustomMuscleDoseEntry("0","0","0","0")
        }
        return CustomCoachPolicyAuthoringRequest(
            phases=listOf(CustomPhasePolicyEntry(
                phase=TrainingPhase.HYPERTROPHY,
                policyId="athlete-coach-1",revision="policy-v1",
                rationale="Explicitly reviewed athlete core-dose prescription",
                baseline=complete,selected=complete,
                minimumPurposeDays=mapOf(
                    ComposerSessionPurpose.HYPERTROPHY to "3"))),
            nonSetSecondsByWeekday=mapOf(0 to "200",2 to "200",4 to "200")
        )
    }

    @Test fun explicitCompleteCurrentMusclePolicyCanReachExactCoachAudit() {
        val result=CustomCoachPolicyAuthoringDomain.inspect(
            cycle(),setup(),completeUserPolicyRequest())
        assertTrue(result.toString(),
            result is CustomCoachPolicyAuthoringResult.Ready)
        val inputs=(result as CustomCoachPolicyAuthoringResult.Ready).inputs
        assertEquals(TrainingMuscleCoverage.current.size,inputs.policiesByPhase.getValue(
            TrainingPhase.HYPERTROPHY).selectedBounds.size)
        assertEquals(n("3"),inputs.policiesByPhase.getValue(
            TrainingPhase.HYPERTROPHY).selectedBounds.first{
                it.muscle==TrainingMuscle.ABS}.mev)
        assertEquals(200,inputs.nonSetSecondsByWeekday[0])
        val audit=CustomCycleCoachAuditDomain.review(cycle(),setup(),
            StarterExerciseTranche.movements(),inputs)
        assertEquals(audit.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,audit.status)
        assertFalse(audit.mayIssueWorkout)
    }

    @Test fun blankPolicyCannotBeInferredAsZeroOrApproved() {
        val missing=completeUserPolicyRequest().copy(phases=emptyList())
        val result=CustomCoachPolicyAuthoringDomain.inspect(cycle(),setup(),
            missing)
        assertTrue(result.toString(),
            result is CustomCoachPolicyAuthoringResult.Blocked)
        val base=completeUserPolicyRequest()
        val absentZero=base.copy(phases=base.phases.map{phase->
            phase.copy(selected=phase.selected-
                TrainingMuscle.WRIST_EXTENSORS)
        })
        val rejected=CustomCoachPolicyAuthoringDomain.inspect(cycle(),setup(),
            absentZero)
        assertTrue(rejected.toString(),
            rejected is CustomCoachPolicyAuthoringResult.Blocked)
        assertTrue((rejected as CustomCoachPolicyAuthoringResult.Blocked)
            .missingOrInvalid.any{it.contains("complete muscle target scope")})
    }

    @Test fun invalidMuscleDoseAndUnreviewedOverheadNeverBecomePolicy() {
        val base=completeUserPolicyRequest()
        val bad=base.copy(phases=base.phases.map{phase->
            phase.copy(selected=phase.selected+(
                TrainingMuscle.ABS to CustomMuscleDoseEntry(
                    "8","4","5","4")))
        },nonSetSecondsByWeekday=mapOf(0 to "200",2 to "",4 to "200"))
        val denied=CustomCoachPolicyAuthoringDomain.inspect(cycle(),setup(),bad)
        assertTrue(denied.toString(),
            denied is CustomCoachPolicyAuthoringResult.Blocked)
        val issues=(denied as CustomCoachPolicyAuthoringResult.Blocked)
            .missingOrInvalid
        assertTrue(issues.any{it.contains("ABS")})
        assertTrue(issues.any{it.contains("Day 3")})
    }

    @Test fun continuityCeilingsAreOnlyKeptWhenExplicitAndValid() {
        val base=completeUserPolicyRequest()
        val complete=base.copy(
            totalDropFraction="0.20",directDropFraction="0.25",
            totalRiseFraction="0.10",directRiseFraction="0.15")
        val ready=CustomCoachPolicyAuthoringDomain.inspect(cycle(),setup(),
            complete) as CustomCoachPolicyAuthoringResult.Ready
        val retained=checkNotNull(ready.inputs.continuityPolicy)
        assertEquals(n("0.20"),retained.maximumTotalWorkingSetDropFraction)
        assertEquals(n("0.15"),retained.maximumDirectMuscleRiseFraction)
        assertNull((CustomCoachPolicyAuthoringDomain.inspect(
            cycle(),setup(),base) as CustomCoachPolicyAuthoringResult.Ready)
            .inputs.continuityPolicy)
        assertTrue(CustomCoachPolicyAuthoringDomain.inspect(cycle(),setup(),
            base.copy(totalDropFraction="0.2",directDropFraction="",
                totalRiseFraction="0.1")) is
                    CustomCoachPolicyAuthoringResult.Blocked)
        assertTrue(CustomCoachPolicyAuthoringDomain.inspect(cycle(),setup(),
            base.copy(totalDropFraction="2",directDropFraction="0.4")) is
                    CustomCoachPolicyAuthoringResult.Blocked)
    }

    @Test fun missingCoachTargetsStillPermitFactualAuthoredEvidenceWithoutApprovingDose() {
        val audited=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),StarterExerciseTranche.movements())
        assertEquals(CustomCoachAuditStatus.COACHING_POLICY_REQUIRED,audited.status)
        val result=CustomCoachPolicyEvidenceDomain.review(audited)
        assertTrue(result.toString(),
            result is CustomCoachPolicyEvidenceReview.Reviewed)
        val evidence=(result as CustomCoachPolicyEvidenceReview.Reviewed).evidence
        val phase=evidence.phaseWorkloads.getValue(TrainingPhase.HYPERTROPHY)
        assertEquals(3,phase.trainingWeekCount)
        assertEquals(3,phase.minimumWorkingSets)
        assertEquals(3,phase.maximumWorkingSets)
        assertEquals(n("3"),phase.muscleRanges.getValue(
            TrainingMuscle.ABS).minimumWeeklyCredit)
        assertEquals(n("0"),phase.muscleRanges.getValue(
            TrainingMuscle.WRIST_EXTENSORS).maximumWeeklyCredit)
        assertEquals(3,phase.muscleRanges.getValue(
            TrainingMuscle.ABS).minimumDirectWeekdays)
        assertEquals(130L,phase.minimumKnownSecondsByDay[0])
        assertEquals(2,evidence.transitions.size)
        assertEquals(n("0.000"),
            evidence.transitions.first().workingSetChangeFraction)
        assertFalse(evidence.canSupplyDoseTargets)
        assertFalse(evidence.canSupplyContinuityCeilings)
        assertFalse(evidence.canIssueWorkout)
    }

    @Test fun evidenceTracksActualTrainingDropsAcrossBlockAndRecoveryBoundaries() {
        val authored=twoBlockCycle(recoverySecond=false)
        val inspected=CustomCycleCoachAuditDomain.review(
            authored,setup(),StarterExerciseTranche.movements())
        val result=CustomCoachPolicyEvidenceDomain.review(inspected)
        assertTrue(result.toString(),
            result is CustomCoachPolicyEvidenceReview.Reviewed)
        val evidence=(result as CustomCoachPolicyEvidenceReview.Reviewed).evidence
        assertEquals(2,evidence.phaseWorkloads.getValue(
            TrainingPhase.HYPERTROPHY).trainingWeekCount)
        assertEquals(3,evidence.phaseWorkloads.getValue(
            TrainingPhase.HYPERTROPHY).minimumWorkingSets)
        assertEquals(5,evidence.phaseWorkloads.getValue(
            TrainingPhase.HYPERTROPHY).maximumWorkingSets)
        assertEquals(n("-0.400"),
            evidence.transitions.single().workingSetChangeFraction)
        val withRecovery=CustomCycleCoachAuditDomain.review(
            twoBlockCycle(recoverySecond=true),setup(),
            StarterExerciseTranche.movements())
        val recoveryEvidence=CustomCoachPolicyEvidenceDomain.review(withRecovery)
        assertTrue(recoveryEvidence.toString(),
            recoveryEvidence is CustomCoachPolicyEvidenceReview.Reviewed)
        assertTrue((recoveryEvidence as CustomCoachPolicyEvidenceReview.Reviewed)
            .evidence.transitions.isEmpty())
    }

    @Test fun unverifiedCatalogStructureAndSourceCannotGenerateFakeVolumeEvidence() {
        val missingCatalog=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),emptyList())
        assertEquals(CustomCoachPolicyEvidenceReview.Rejected(
            CustomCoachEvidenceRefusal.UNVERIFIED_CATALOG),
            CustomCoachPolicyEvidenceDomain.review(missingCatalog))
        val mismatch=CustomCycleCoachAuditDomain.review(
            cycle(),setup(excluded=setOf("bodyweight_crunch")),
            StarterExerciseTranche.movements())
        assertTrue(CustomCoachPolicyEvidenceDomain.review(mismatch) is
            CustomCoachPolicyEvidenceReview.Rejected)
        val invalid=CustomCycleCoachAuditDomain.review(
            cycle(days=emptyList()),setup(),StarterExerciseTranche.movements())
        assertTrue(CustomCoachPolicyEvidenceDomain.review(invalid) is
            CustomCoachPolicyEvidenceReview.Rejected)
    }

    @Test fun actionableCoachReviewIsReadOnlyForFullyCompliantCustomCycle() {
        val authored=cycle()
        val audit=CustomCycleCoachAuditDomain.review(
            authored,setup(),StarterExerciseTranche.movements(),inputs())
        val result=CustomCoachActionReviewDomain.review(audit)
        assertTrue(result.toString(),
            result is CustomCoachActionReviewResult.Reviewed)
        val review=(result as CustomCoachActionReviewResult.Reviewed).review
        assertTrue(review.findings.toString(),review.findings.isEmpty())
        assertEquals(authored.revision,review.cycleRevision)
        assertFalse(review.mayApplyChange)
        assertFalse(review.mayApprovePolicy)
        assertFalse(review.mayIssueWorkout)
        assertEquals(authored,audit.structuralReview?.verifiedDraft)
    }

    @Test fun unreviewedVolumeDropIsDescribedNotCalledUnsafeOrAutoCorrected() {
        val authored=intraBlockFiveToThreeWeekCycle()
        val audit=CustomCycleCoachAuditDomain.review(
            authored,setup(),StarterExerciseTranche.movements())
        val result=CustomCoachActionReviewDomain.review(audit)
        assertTrue(result.toString(),result is CustomCoachActionReviewResult.Reviewed)
        val findings=(result as CustomCoachActionReviewResult.Reviewed)
            .review.findings
        assertTrue(findings.any{
            it.status==CustomCoachFindingStatus.COACH_POLICY_BLOCKER &&
                it.location=="continuity"
        })
        val observed=findings.single{
            it.status==CustomCoachFindingStatus.OBSERVED_CHANGE
        }
        assertEquals(2,observed.absoluteWeek)
        assertEquals("block-1",observed.blockId)
        assertTrue(observed.explanation.contains("5 working sets"))
        assertTrue(observed.explanation.contains("3 in training week 2"))
        assertTrue(observed.options.any{
            it.kind==CustomCoachActionKind.EDIT_AUTHORED_WEEK
        })
        assertFalse(findings.any{
            it.status==CustomCoachFindingStatus.CONFIRMED_POLICY_VIOLATION
        })
        assertEquals(authored,audit.structuralReview?.verifiedDraft)
    }

    @Test fun reviewedContinuityViolationUsesAuditedWeekAndDoesNotDoubleCountChange() {
        val audit=CustomCycleCoachAuditDomain.review(
            intraBlockFiveToThreeWeekCycle(),setup(),
            StarterExerciseTranche.movements(),
            inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.25"),n("0.25"))))
        val result=CustomCoachActionReviewDomain.review(audit)
        assertTrue(result.toString(),result is CustomCoachActionReviewResult.Reviewed)
        val findings=(result as CustomCoachActionReviewResult.Reviewed)
            .review.findings
        val violation=findings.single{
            it.status==CustomCoachFindingStatus.CONFIRMED_POLICY_VIOLATION &&
                it.title=="Decline exceeds the reviewed continuity policy" &&
                it.location.startsWith("week.2.block.")
        }
        assertEquals(2,violation.absoluteWeek)
        assertEquals("block-1",violation.blockId)
        assertTrue(violation.options.any{
            it.kind==CustomCoachActionKind.EDIT_AUTHORED_WEEK
        })
        assertFalse(findings.any{
            it.status==CustomCoachFindingStatus.OBSERVED_CHANGE &&
                it.absoluteWeek==2
        })
    }

    @Test fun coachedVolumeViolationOffersInspectionNotAnUnvalidatedNewNumber() {
        val audit=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),StarterExerciseTranche.movements(),
            inputs(policy=policy(bounds=bounds(absMev="4",absMrv="5"))))
        val result=CustomCoachActionReviewDomain.review(audit)
        assertTrue(result.toString(),result is CustomCoachActionReviewResult.Reviewed)
        val findings=(result as CustomCoachActionReviewResult.Reviewed)
            .review.findings
        assertTrue(findings.any{
            it.status==CustomCoachFindingStatus.CONFIRMED_POLICY_VIOLATION &&
                it.title=="Below the reviewed weekly volume minimum" &&
                it.absoluteWeek==1 &&
                it.explanation.contains("MEV")
        })
        assertFalse(findings.any{it.options.any{option->
            option.explanation.contains("raise it to ") ||
                option.explanation.contains("lower it to ")
        }})
    }

    private fun compareWeek(
        source: CustomTrainingCycle = cycle(),
        replacement: List<CustomAuthoredSet>? = List(3) { authoredSet() },
        reviewedInputs: CustomCoachAuditInputs = inputs().copy(
            continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("1"),n("1"),n("1"),n("1")))
    ): CustomCoachWeekEditReview {
        val result=CustomCoachWeekEditDomain.review(source,source.revision,
            2,0,"slot-0",replacement,setup(),
            StarterExerciseTranche.movements(),reviewedInputs)
        assertTrue(result.toString(),result is CustomCoachWeekEditResult.Reviewed)
        return (result as CustomCoachWeekEditResult.Reviewed).review
    }

    @Test fun selectedWeekCorrectionComparesExactDoseTimeAndPreservesEveryOtherDay() {
        val original=cycle()
        val reviewed=compareWeek(original)
        assertEquals(listOf(3,3,3),reviewed.before.weeks.map{it.workingSets})
        assertEquals(listOf(3,5,3),reviewed.after.weeks.map{it.workingSets})
        assertEquals(n("5"),reviewed.after.weeks[1].directSets.getValue(TrainingMuscle.ABS))
        assertEquals(3,reviewed.after.weeks[1].directDays.getValue(TrainingMuscle.ABS))
        assertEquals(330L,reviewed.before.weeks[1].estimatedSecondsByDay[0])
        assertEquals(590L,reviewed.after.weeks[1].estimatedSecondsByDay[0])
        assertEquals(original.blocks,reviewed.proposal.draft.blocks)
        assertEquals(original,reviewed.proposal.receipt.original)
        assertEquals(listOf(CustomWeekSlotOverride(2,0,"slot-0",List(3){authoredSet()})),
            reviewed.proposal.draft.weekOverrides.getValue("block-1"))
        assertEquals(1,reviewed.originalSets.size)
        assertEquals(3,reviewed.proposedSets.size)
        assertFalse(reviewed.mayIssueWorkout)
        assertFalse(reviewed.mayApprovePolicy)
        assertFalse(reviewed.restoresBlockSets)
    }

    @Test fun correctionReportsResolvedCeilingWithoutClaimingUnchangedIssuesWereFixed() {
        val source=cycle(overrides=mapOf("block-1" to listOf(
            CustomWeekSlotOverride(2,0,"slot-0",List(6){authoredSet()}))))
        val fixed=compareWeek(source)
        assertTrue(fixed.resolvedIssues.any {
            it.kind==CustomCoachIssueKind.ABOVE_WEEKLY_MRV
        })
        assertTrue(fixed.introducedIssues.isEmpty())
        assertEquals(CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,fixed.after.status)
        val partial=compareWeek(source,List(5){authoredSet()})
        assertTrue(partial.remainingIssues.any {
            it.kind==CustomCoachIssueKind.ABOVE_WEEKLY_MRV
        })
        assertFalse(partial.resolvedIssues.any {
            it.kind==CustomCoachIssueKind.ABOVE_WEEKLY_MRV
        })
        assertEquals(CustomCoachAuditStatus.UNRESOLVED,partial.after.status)
    }

    @Test fun wholeCycleComparisonExposesNewViolationsInTheFollowingUneditedWeek() {
        val reviewed=compareWeek(reviewedInputs=inputs().copy(
            continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.25"),n("0.25"),n("0.25"),n("0.25"))))
        assertTrue(reviewed.before.issues.isEmpty())
        assertTrue(reviewed.introducedIssues.any {
            it.kind==CustomCoachIssueKind.UNJUSTIFIED_TRAINING_VOLUME_SPIKE &&
                it.location.startsWith("week.2.")
        })
        assertTrue(reviewed.introducedIssues.any {
            it.kind==CustomCoachIssueKind.UNJUSTIFIED_BLOCK_VOLUME_DROP &&
                it.location.startsWith("week.3.")
        })
        assertEquals(3,reviewed.after.weeks[2].workingSets)
    }

    @Test fun explicitRestoreRemovesOnlyTheSelectedOverrideAndKeepsOtherAuthoredWeeks() {
        val other=CustomWeekSlotOverride(3,2,"slot-2",List(2){authoredSet()})
        val source=cycle(overrides=mapOf("block-1" to listOf(
            CustomWeekSlotOverride(2,0,"slot-0",List(6){authoredSet()}),other)))
        val reviewed=compareWeek(source,null)
        assertTrue(reviewed.restoresBlockSets)
        assertEquals(listOf(3,3,4),reviewed.after.weeks.map{it.workingSets})
        assertEquals(listOf(other),reviewed.proposal.draft.weekOverrides["block-1"])
        assertEquals(source.blocks,reviewed.proposal.draft.blocks)
    }

    @Test fun manualComparisonWithoutCoachingPolicyShowsFactsAndUnresolvedRequirements() {
        val reviewed=compareWeek(reviewedInputs=CustomCoachAuditInputs())
        assertEquals(5,reviewed.after.weeks[1].workingSets)
        assertEquals(CustomCoachAuditStatus.COACHING_POLICY_REQUIRED,reviewed.after.status)
        assertTrue(reviewed.remainingIssues.any {
            it.kind==CustomCoachIssueKind.REVIEWED_POLICY_MISSING
        })
        assertFalse(reviewed.after.issues.any {
            it.kind==CustomCoachIssueKind.BELOW_WEEKLY_MEV ||
                it.kind==CustomCoachIssueKind.ABOVE_WEEKLY_MRV
        })
        assertTrue(reviewed.after.weeks.all {
            it.estimatedSecondsByDay.values.all {seconds->seconds==null}
        })
    }

    @Test fun warmupOnlyChangePreservesWorkingDoseWhileIncreasingKnownTime() {
        val reviewed=compareWeek(replacement=listOf(
            authoredSet().copy(type=DraftSetType.WARMUP),authoredSet()))
        assertEquals(3,reviewed.after.weeks[1].workingSets)
        assertEquals(n("3"),reviewed.after.weeks[1].totalSetCredits[TrainingMuscle.ABS])
        assertEquals(260L,reviewed.after.weeks[1].knownSecondsByDay[0])
    }

    @Test fun weekComparisonRejectsStaleSourceInvalidSelectionImpossibleLoadsAndNoOps() {
        fun result(revision:Long=4,week:Int=2,day:Int=0,slot:String="slot-0",
            sets:List<CustomAuthoredSet>?=List(3){authoredSet()},
            catalog:List<CatalogMovement> = StarterExerciseTranche.movements())=
            CustomCoachWeekEditDomain.review(cycle(),revision,week,day,slot,
                sets,setup(),catalog,inputs())
        fun reason(value:CustomCoachWeekEditResult)=
            (value as CustomCoachWeekEditResult.Rejected).reason
        assertEquals(CustomCoachWeekEditRefusal.STALE_REVISION,reason(result(revision=3)))
        assertEquals(CustomCoachWeekEditRefusal.INVALID_SELECTION,reason(result(week=4)))
        assertEquals(CustomCoachWeekEditRefusal.INVALID_SELECTION,reason(result(day=1)))
        assertEquals(CustomCoachWeekEditRefusal.INVALID_SELECTION,reason(result(slot="missing")))
        assertEquals(CustomCoachWeekEditRefusal.SOURCE_UNVERIFIED,reason(result(catalog=emptyList())))
        assertEquals(CustomCoachWeekEditRefusal.NO_CHANGE,reason(result(sets=null)))
        assertEquals(CustomCoachWeekEditRefusal.NO_CHANGE,reason(result(sets=listOf(authoredSet()))))
        assertEquals(CustomCoachWeekEditRefusal.INVALID_SETS,reason(result(sets=emptyList())))
        assertEquals(CustomCoachWeekEditRefusal.INVALID_SETS,reason(result(sets=listOf(
            authoredSet().copy(load=DraftSetLoad.Verified(LoadUnit.LB,
                LoadBasis.DUMBBELL_PER_HAND,n("25")))))))
    }

    @Test fun unverifiedCatalogOrAuthoredStructureCannotYieldCoachOptions() {
        val noCatalog=CustomCycleCoachAuditDomain.review(
            cycle(),setup(),emptyList())
        assertTrue(CustomCoachActionReviewDomain.review(noCatalog) is
            CustomCoachActionReviewResult.Rejected)
        val malformed=CustomCycleCoachAuditDomain.review(
            cycle(days=emptyList()),setup(),StarterExerciseTranche.movements())
        assertTrue(CustomCoachActionReviewDomain.review(malformed) is
            CustomCoachActionReviewResult.Rejected)
    }

    @Test fun advancedWorkoutNeedsExplicitFollowupActiveTimeForFullCoachAudit() {
        fun authored(seconds:Int?)=cycle(days=listOf(0,2,4).map{day->
            if(day!=0)authoredDay(day)
            else authoredDay(day).copy(slots=authoredDay(day).slots.map{slot->
                slot.copy(sets=slot.sets.map{set->
                    set.copy(amplifier=CustomSetAmplifier(
                        CustomAmplifierKind.MYO_REPS,5,20,
                        followUpActiveSeconds=seconds))
                })
            })
        })
        val old=CustomCycleCoachAuditDomain.review(
            authored(null),setup(),StarterExerciseTranche.movements(),inputs())
        assertNotEquals(CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,old.status)
        assertTrue(old.issues.any{
            it.kind==CustomCoachIssueKind.NON_SET_TIME_UNDECLARED &&
                it.location=="amplifiers"
        })
        assertNull(old.weeks.first().estimatedSecondsByDay.getValue(0))
        assertEquals(330L,old.weeks.first().estimatedSecondsByDay.getValue(2))
        val reviewed=CustomCycleCoachAuditDomain.review(
            authored(60),setup(),StarterExerciseTranche.movements(),inputs())
        assertEquals(reviewed.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,reviewed.status)
        assertEquals(410L,reviewed.weeks.first()
            .estimatedSecondsByDay.getValue(0))
        assertEquals(210L,reviewed.weeks.first()
            .knownSecondsByDay.getValue(0))
        assertEquals(330L,reviewed.weeks.first()
            .estimatedSecondsByDay.getValue(2))
        val invalid=CustomTrainingCycleDomain.review(
            authored(0),listOf(CustomExerciseAvailability(
                "bodyweight_crunch",null,true)))
        assertTrue(invalid.issues.any{
            it.kind==CustomCycleIssueKind.INVALID_SET
        })
        assertFalse(invalid.canIssueWorkout)
    }

    @Test fun weekSpecificAmplifierCannotBypassFullTimeAudit() {
        fun authored(seconds:Int?)=cycle(overrides=mapOf("block-1" to listOf(
            CustomWeekSlotOverride(2,0,"slot-0",listOf(
                authoredSet().copy(amplifier=CustomSetAmplifier(
                    CustomAmplifierKind.MYO_REPS,4,20,
                    followUpActiveSeconds=seconds,followUpRounds=3)))))))
        val unknown=CustomCycleCoachAuditDomain.review(
            authored(null),setup(),StarterExerciseTranche.movements(),inputs())
        assertNotEquals(CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,unknown.status)
        assertTrue(unknown.issues.any {
            it.kind==CustomCoachIssueKind.NON_SET_TIME_UNDECLARED &&
                it.location=="amplifiers"
        })
        assertEquals(330L,unknown.weeks[0].estimatedSecondsByDay[0])
        assertNull(unknown.weeks[1].estimatedSecondsByDay[0])
        assertEquals(330L,unknown.weeks[2].estimatedSecondsByDay[0])
        val measured=CustomCycleCoachAuditDomain.review(
            authored(75),setup(),StarterExerciseTranche.movements(),inputs())
        assertEquals(measured.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,measured.status)
        assertEquals(465L,measured.weeks[1].estimatedSecondsByDay[0])
        assertEquals(330L,measured.weeks[1].estimatedSecondsByDay[2])
        assertTrue(measured.weeks.all{it.workingSets==3})
        assertFalse(measured.mayIssueWorkout)
    }

    @Test fun reviewedWeekSecondsCountEveryAdvancedRestAndActiveStage() {
        val amp=CustomSetAmplifier(CustomAmplifierKind.MYO_REPS,4,20,
            followUpActiveSeconds=75,followUpRounds=3)
        val baseline=cycle()
        val block=baseline.blocks.single()
        val first=block.days.first()
        val enhanced=first.copy(slots=first.slots.map { slot->
            slot.copy(sets=slot.sets.map {set->
                set.copy(amplifier=amp)
            })
        })
        val candidate=baseline.copy(blocks=listOf(block.copy(days=
            listOf(enhanced)+block.days.drop(1))))
        val review=CustomCycleCoachAuditDomain.review(
            candidate,setup(),StarterExerciseTranche.movements(),inputs())
        assertEquals(review.issues.toString(),
            CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,review.status)
        val week=review.weeks.first()
        assertEquals(265L,week.knownSecondsByDay[0])
        assertEquals(465L,week.estimatedSecondsByDay[0])
        assertEquals(130L,week.knownSecondsByDay[2])
        assertEquals(130L,week.knownSecondsByDay[4])
        assertEquals(265L,CustomWorkoutTimingDomain.setSeconds(
            enhanced.slots.single().sets.single()))
        assertFalse(review.mayIssueWorkout)
    }

}
