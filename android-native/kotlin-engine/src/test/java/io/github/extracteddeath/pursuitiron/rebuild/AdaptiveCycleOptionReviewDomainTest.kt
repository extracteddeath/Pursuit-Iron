package io.github.extracteddeath.pursuitiron.rebuild

import java.math.BigDecimal
import org.junit.Assert.*
import org.junit.Test

class AdaptiveCycleOptionReviewDomainTest {
    private fun n(s:String)=BigDecimal(s)
    private fun setup():AthleteSetupReview =
        CoachAthleteSetupDomain.review(AthleteSetupDraft(
            profileRevision="rev-1",athleteProfileId="athlete-1",
            goal=AthleteTrainingGoal.HYPERTROPHY,
            experience=AthleteExperience.ADVANCED,
            split=ComposerSplit.FULL_BODY,
            trainingWeekdays=setOf(0,2,4),
            timezoneId="America/New_York",
            sessionTimeBucket=SessionTimeBucket.FORTY_TO_SIXTY,
            hardSessionLimit=HardSessionLimit.Minutes(60),
            gym=GymProfileDraft("gym-1",LoadUnit.LB,emptyMap(),
                emptySet(),emptySet()),
            allowBodyweight=true,allowSupersets=false,
            allowTricepsOnLower=false,maxBarbellExercisesPerDay=0,
            focusedMuscles=emptySet(),reducedMuscles=emptySet(),
            excludedExerciseIds=emptySet(),lockedTrainingDays=emptySet(),
            hardTrainingDays=emptySet(),longTrainingDays=emptySet(),
            declaredRestDays=setOf(1,3,5,6)))
    private fun working()=CustomAuthoredSet(
        DraftSetType.WORKING,DraftSetLoad.ExplicitBodyweight,
        RepBand(10,15),2,55,75)
    private fun day(i:Int,sets:Int=1)=CustomTrainingDay(
        i,"Core day "+i,ComposerSessionPurpose.HYPERTROPHY,
        listOf(CustomExerciseSlot("slot-"+i,"bodyweight_crunch",
            ComposerRole.ACCESSORY,List(sets){working()},pinned=false)))
    private fun source()=CustomTrainingCycle(
        "cycle-1",4,"athlete-1",AthleteTrainingGoal.HYPERTROPHY,
        "Coach reviewed",listOf(CustomTrainingBlock(
            "block-1","Foundation",TrainingPhase.HYPERTROPHY,
            CustomBlockPurpose.TRAINING,3,
            CustomSplitIdentity.Freeform("Custom core"),
            listOf(day(0),day(2),day(4)))))
    private fun policy():AuthoredGoalProgramPolicy {
        val doses=TrainingMuscle.entries.map {muscle ->
            DeclaredMuscleDoseBounds(muscle,
                n(if(muscle==TrainingMuscle.ABS)"3" else "0"),
                n(if(muscle==TrainingMuscle.ABS)"4" else "0"),
                n(if(muscle==TrainingMuscle.ABS)"5" else "0"),
                if(muscle==TrainingMuscle.ABS)3 else 0)
        }
        return AuthoredGoalProgramPolicy(
            "coach-1","policy-1","Reviewed core volume",
            "athlete-1","rev-1",AthleteTrainingGoal.HYPERTROPHY,
            AthleteExperience.ADVANCED,ComposerSplit.FULL_BODY,
            TrainingPhase.HYPERTROPHY,3,doses,doses,
            mapOf(ComposerSessionPurpose.HYPERTROPHY to 3))
    }
    private fun inputs()=CustomCoachAuditInputs(
        policiesByPhase=mapOf(TrainingPhase.HYPERTROPHY to policy()),
        nonSetSecondsByWeekday=mapOf(0 to 200,2 to 200,4 to 200))
    private fun changed(cycle:CustomTrainingCycle,first:Int,second:Int=1)=
        cycle.copy(revision=5,blocks=listOf(
            cycle.blocks.single().copy(days=listOf(
                day(0,first),day(2,second),day(4)))))
    private fun request(
        alternatives:List<AdaptiveCycleOption>,
        permissions:CustomCycleCoachPermissions =
            CustomCycleCoachPermissions(adaptSetCount=true)
    )=AdaptiveCycleOptionRequest(
        source(),"block-1",setup(),StarterExerciseTranche.movements(),
        inputs(),permissions,alternatives)

    @Test fun recommendsAuditedFourSetsOverThreeOrFiveWithoutIssuing() {
        val base=source()
        val options=listOf(
            AdaptiveCycleOption("five",changed(base,2,2)),
            AdaptiveCycleOption("keep",base.copy(revision=5)),
            AdaptiveCycleOption("four",changed(base,2)))
        val candidate=request(options)
        val review=AdaptiveCycleOptionReviewDomain.review(candidate)
        assertEquals(AdaptiveCycleComparisonStatus.OPTIONS_COMPARED,
            review.status)
        assertEquals("four",review.recommendedOptionId)
        assertEquals(3,review.candidatesChecked)
        assertEquals(listOf(5,3,4),review.evaluated.map {
            it.coachingAudit!!.weeks.first().workingSets
        })
        assertEquals(listOf(
            AdaptiveCycleOptionStatus.READY_FOR_REVIEW,
            AdaptiveCycleOptionStatus.UNCHANGED,
            AdaptiveCycleOptionStatus.READY_FOR_REVIEW),
            review.evaluated.map {it.status})
        assertTrue(review.evaluated.all {it.qualityScore!=null})
        assertFalse(review.mayApplyAutomatically)
        assertFalse(review.mayIssueWorkout)
        assertEquals(review,AdaptiveCycleOptionReviewDomain.review(candidate))
        assertEquals(1,base.blocks.single().days.first()
            .slots.single().sets.size)
    }

    @Test fun unpermittedSetsAndUnavailableDaysNeverWin() {
        val base=source()
        val increase=AdaptiveCycleOption("extra-volume",changed(base,2))
        val newDay=day(1)
        val impossible=AdaptiveCycleOption("four-days",
            base.copy(revision=5,blocks=listOf(
                base.blocks.single().copy(
                    days=base.blocks.single().days+newDay))))
        val review=AdaptiveCycleOptionReviewDomain.review(request(
            listOf(increase,impossible),
            CustomCycleCoachPermissions(adaptSchedule=true,
                adaptDayCount=true,adaptExercises=true)))
        assertEquals(AdaptiveCycleComparisonStatus.NO_FEASIBLE_ALTERNATIVE,
            review.status)
        assertNull(review.recommendedOptionId)
        assertEquals(AdaptiveCycleOptionStatus.PERMISSION_REQUIRED,
            review.evaluated[0].status)
        assertEquals(AdaptiveCycleOptionStatus.COACH_AUDIT_FAILED,
            review.evaluated[1].status)
        assertTrue(review.evaluated[1].coachingAudit!!.issues.any {
            it.kind==CustomCoachIssueKind.ATHLETE_SCHEDULE_CONFLICT
        })
        assertTrue(review.evaluated.all {it.qualityScore==null})
    }

    @Test fun fullCycleContinuityMissingCannotBeReplacedByNiceScore() {
        val base=source()
        val existing=base.blocks.single()
        val heavy=existing.copy(weeks=1,days=listOf(
            day(0,2),day(2,2),day(4)))
        val next=existing.copy(blockId="block-2",weeks=1,
            label="Next training block")
        val proposed=base.copy(revision=5,blocks=listOf(heavy,next))
        val review=AdaptiveCycleOptionReviewDomain.review(
            request(listOf(AdaptiveCycleOption("collapsed",proposed)),
                CustomCycleCoachPermissions(adaptBlocks=true,
                    adaptSetCount=true)))
        assertEquals(AdaptiveCycleComparisonStatus.NO_FEASIBLE_ALTERNATIVE,
            review.status)
        assertEquals(AdaptiveCycleOptionStatus.COACH_POLICY_REQUIRED,
            review.evaluated.single().status)
        assertTrue(review.evaluated.single().coachingAudit!!.issues.any {
            it.kind==CustomCoachIssueKind.CONTINUITY_POLICY_MISSING
        })
        assertNull(review.recommendedOptionId)
    }

    @Test fun prospectiveAdaptationCannotSilentlyDowngradeApprovedExactStrengthTargets() {
        val fixture=GeneratedAdaptiveBlockFixture
        val program=fixture.generation()
        val exact=checkNotNull(program.policy).copy(
            policyId=CoachFirstProgramStartDomain.V15_POLICY_VERSION,
            revision=CoachFirstProgramStartDomain.V15_EXACT_STRENGTH_REVISION,
            phase=TrainingPhase.STRENGTH,
            minimumPurposeDays=mapOf(ComposerSessionPurpose.STRENGTH_SKILL to 3),
            primaryLiftMinimumDays=mapOf("bench" to 3))
        val original=fixture.cycle()
        val block=original.blocks.single().copy(phase=TrainingPhase.STRENGTH,
            days=original.blocks.single().days.map{day->
                day.copy(purpose=ComposerSessionPurpose.STRENGTH_SKILL,
                    slots=day.slots.map{slot->slot.copy(pinned=slot.exerciseId=="bench")})
            })
        val cycle=original.copy(blocks=listOf(block))
        val coaching=CustomCoachAuditInputs(mapOf(TrainingPhase.STRENGTH to exact),
            program.nonSetSecondsByWeekday)
        val downgraded=exact.copy(revision="v15")
        val unchanged=AdaptiveCycleOption("keep",cycle.copy(revision=cycle.revision+1))
        val changed=AdaptiveCycleOption("downgrade",cycle.copy(revision=cycle.revision+1))
        val context=ProspectiveBlockCoachingContext(program.setup,downgraded,program.nonSetSecondsByWeekday)
        val result=AdaptiveCycleOptionReviewDomain.review(AdaptiveCycleOptionRequest(
            cycle,block.blockId,program.setup,program.catalog,coaching,
            alternatives=listOf(unchanged,changed),prospectiveByOptionId=mapOf("downgrade" to context)))
        assertEquals(AdaptiveCycleOptionStatus.UNCHANGED,result.evaluated[0].status)
        assertEquals(AdaptiveCycleOptionStatus.PERMISSION_REQUIRED,result.evaluated[1].status)
        assertNull(result.evaluated[1].qualityScore)
        assertTrue(result.evaluated[1].explanation.contains("exact strength priorities"))
        assertEquals("keep",result.recommendedOptionId)
        assertFalse(result.mayApplyAutomatically)
    }

    @Test fun wholeCycleOptimizationPreservesStartedBlocksAndAuditsSelectedFutureBlocks() {
        val base=source()
        val first=base.blocks.single()
        val second=first.copy(blockId="second",label="Second")
        val third=first.copy(blockId="third",label="Third")
        val original=base.copy(blocks=listOf(first,second,third))
        val coaching=inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
            n("0.5"),n("0.5"),n("0.5"),n("0.5")))
        val changeSecond=second.copy(days=listOf(day(0,2),day(2),day(4)))
        val changeThird=third.copy(days=listOf(day(0),day(2,2),day(4)))
        fun review(blocks:List<CustomTrainingBlock>, protected:Int=3,
            rights:CustomCycleCoachPermissions=CustomCycleCoachPermissions(adaptSetCount=true),
            src:CustomTrainingCycle=original)=ReviewedWholeCycleOptimizationDomain.review(
            src,blocks,setup(),StarterExerciseTranche.movements(),coaching,rights,protected)
        val result=checkNotNull(review(listOf(changeSecond,changeThird)))
        assertEquals(original.revision+1,result.revision)
        assertEquals(listOf(first,changeSecond,changeThird),result.blocks)
        assertEquals(result,review(listOf(changeThird,changeSecond)))
        assertNull(review(listOf(changeSecond,changeThird),protected=4))
        assertNull(review(listOf(changeSecond,changeThird),rights=CustomCycleCoachPermissions()))
        assertNull(review(listOf(changeSecond,changeSecond)))
        assertNull(review(listOf(changeSecond.copy(weeks=2))))
        assertNull(review(listOf(second)))
        val saved=second.copy(days=second.days.map{it.copy(slots=it.slots.map{s->s.copy(pinned=true)})})
        assertNull(review(listOf(changeSecond),src=original.copy(blocks=listOf(first,saved,third))))
        assertEquals(listOf(first,second,third),original.blocks)
    }

    @Test fun remainingWeekOptimizationNeverRewritesStartedWeekOrTemplate() {
        val base=source()
        val first=base.blocks.single()
        val future=first.copy(blockId="next",label="Next")
        val original=base.copy(blocks=listOf(first,future))
        val coaching=inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
            n("0.5"),n("0.5"),n("0.5"),n("0.5")))
        val revised=first.copy(days=listOf(day(0,2),day(2),day(4)))
        val next=future.copy(days=listOf(day(0,2),day(2),day(4)))
        fun review(remaining:Boolean=true,overrideRight:Boolean=true,protected:Int=1)=
            ReviewedWholeCycleOptimizationDomain.review(original,listOf(revised,next),
                setup(),StarterExerciseTranche.movements(),coaching,
                CustomCycleCoachPermissions(adaptSetCount=true,adaptWeekOverrides=overrideRight),
                protected,remaining)
        val candidate=checkNotNull(review())
        assertEquals(original.revision+1,candidate.revision)
        assertEquals(first,candidate.blocks.first())
        assertEquals(next,candidate.blocks.last())
        val edits=candidate.weekOverrides.getValue(first.blockId)
        assertEquals(listOf(2,3),edits.map{it.weekInBlock})
        assertTrue(edits.all{it.weekday==0 && it.slotId=="slot-0" && it.sets.size==2})
        val audit=CustomCycleCoachAuditDomain.review(candidate,setup(),StarterExerciseTranche.movements(),coaching)
        assertEquals(CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,audit.status)
        assertEquals(listOf(3,4,4,4,4,4),audit.weeks.map{it.workingSets})
        assertNull(review(remaining=false))
        assertNull(review(overrideRight=false))
        assertNull(review(protected=3))
        assertTrue(original.weekOverrides.isEmpty())
    }

    @Test fun optimizationRejectsSamePhaseDoseCutsEvenWhenOrdinaryAuditPasses() {
        val base=source()
        val block=base.blocks.single()
        fun layout(coreSets:Int,pushSets:Int):CustomTrainingBlock =
            block.copy(days=listOf(0,2,4).map{weekday->
                val core=day(weekday,coreSets)
                core.copy(slots=core.slots+CustomExerciseSlot(
                    "press-"+weekday,"pushup",ComposerRole.SECONDARY,
                    List(pushSets){working()},pinned=false))
            })
        val original=base.copy(blocks=listOf(layout(6,1)))
        val bounds=policy().selectedBounds.map{it.copy(mrv=n("24"))}
        val coaching=inputs().copy(
            policiesByPhase=mapOf(TrainingPhase.HYPERTROPHY to
                policy().copy(baselineBounds=bounds,selectedBounds=bounds)),
            continuityPolicy=CustomCoachVolumeContinuityPolicy(
                n("0.5"),n("0.5"),n("0.5"),n("0.5")))
        val catalog=StarterExerciseTranche.movements()
        val athlete=setup()
        fun audit(candidate:CustomTrainingBlock)=CustomCycleCoachAuditDomain.review(
            base.copy(blocks=listOf(candidate)),athlete,catalog,coaching)
        fun review(candidate:CustomTrainingBlock,protectedWeek:Int=0)=
            ReviewedWholeCycleOptimizationDomain.review(original,listOf(candidate),
                athlete,catalog,coaching,
                CustomCycleCoachPermissions(adaptSetCount=true,adaptWeekOverrides=true),
                protectedWeek,allowRemainingWeeks=true)

        val largeCut=layout(4,1)
        val redistributed=layout(4,3)
        val moderate=layout(5,1)
        for(candidate in listOf(original.blocks.single(),largeCut,redistributed,moderate)) {
            val ordinary=audit(candidate)
            assertEquals(ordinary.issues.toString(),
                CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,ordinary.status)
        }
        assertEquals(21,audit(redistributed).weeks.first().workingSets)
        assertNull(review(largeCut))
        assertNull(review(redistributed))
        assertNull(review(redistributed,protectedWeek=1))
        val accepted=checkNotNull(review(moderate,protectedWeek=1))
        assertEquals(original.blocks,accepted.blocks)
        val after=CustomCycleCoachAuditDomain.review(accepted,athlete,catalog,coaching)
        assertEquals(listOf(21,18,18),after.weeks.map{it.workingSets})
        assertTrue(original.weekOverrides.isEmpty())
    }

    @Test fun historicalOverrideSurvivesRemainingWeekOptimization() {
        val base=source()
        val block=base.blocks.single()
        val historical=CustomWeekSlotOverride(1,0,"slot-0",
            listOf(working().copy(restSeconds=80)))
        val original=base.copy(weekOverrides=mapOf(block.blockId to listOf(historical)))
        val replacement=block.copy(days=listOf(day(0,2),day(2),day(4)))
        val coaching=inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
            n("0.5"),n("0.5"),n("0.5"),n("0.5")))
        fun review(src:CustomTrainingCycle)=ReviewedWholeCycleOptimizationDomain.review(
            src,listOf(replacement),setup(),StarterExerciseTranche.movements(),coaching,
            CustomCycleCoachPermissions(adaptSetCount=true,adaptWeekOverrides=true),1,true)
        val candidate=checkNotNull(review(original))
        assertEquals(block,candidate.blocks.single())
        val overrides=candidate.weekOverrides.getValue(block.blockId)
        assertEquals(historical,overrides.first())
        assertEquals(listOf(1,2,3),overrides.map{it.weekInBlock})
        assertNull(review(original.copy(weekOverrides=mapOf(block.blockId to
            listOf(historical.copy(weekInBlock=2))))))
    }

    @Test fun futureOptimizationProtectsExplicitProgressionAndSavedCalendarEvenWithBroadPermissions() {
        val base=source()
        val block=base.blocks.single()
        val coaching=inputs().copy(continuityPolicy=CustomCoachVolumeContinuityPolicy(
            n("0.5"),n("0.5"),n("0.5"),n("0.5")))
        val catalog=StarterExerciseTranche.movements()
        val rights=CustomCycleCoachPermissions(adaptSetCount=true,
            adaptSchedule=true,adaptSplit=true,adaptDayCount=true,
            adaptWeekOverrides=true,adaptProgressionMethod=true)
        for(method in listOf(SavedProgressionMethod.AUTO,SavedProgressionMethod.BODYWEIGHT_REPS)) {
            val explicit=block.days.first().copy(slots=block.days.first().slots.map{
                // Explicit rep progression owns a concrete target, separate
                // from its approved rep band. Exercise the valid source;
                // missing target evidence remains fail-closed below.
                it.copy(progressionMethod=method,sets=it.sets.map{set->
                    if(method==SavedProgressionMethod.BODYWEIGHT_REPS)
                        set.copy(exactRepTarget=12) else set
                })
            })
            if(method==SavedProgressionMethod.BODYWEIGHT_REPS) {
                val missing=explicit.copy(slots=explicit.slots.map{slot->
                    slot.copy(sets=slot.sets.map{it.copy(exactRepTarget=null)})
                })
                val invalid=base.copy(blocks=listOf(block.copy(days=listOf(missing,day(2),day(4)))))
                assertEquals(CustomCoachAuditStatus.INVALID_SOURCE,
                    CustomCycleCoachAuditDomain.review(invalid,setup(),catalog,coaching).status)
            }
            val saved=block.copy(days=listOf(explicit,day(2),day(4)))
            val original=base.copy(blocks=listOf(saved))
            val ordinary=CustomCycleCoachAuditDomain.review(original,setup(),catalog,coaching)
            assertEquals(ordinary.issues.toString(),
                CustomCoachAuditStatus.READY_FOR_ATHLETE_REVIEW,ordinary.status)
            fun review(replacement:CustomTrainingBlock)=ReviewedWholeCycleOptimizationDomain.review(
                original,listOf(replacement),setup(),catalog,coaching,rights,0)
            val accepted=checkNotNull(review(saved.copy(days=listOf(explicit,day(2,2),day(4)))))
            assertEquals(explicit,accepted.blocks.single().days.first())
            assertNull(review(saved.copy(days=listOf(day(0,2),day(2),day(4)))))
            assertNull(review(saved.copy(days=listOf(
                explicit.copy(slots=explicit.slots.map{it.copy(sets=it.sets+it.sets.first())}),
                day(2),day(4)))))
            assertNull(review(saved.copy(days=listOf(explicit,day(2,2),day(5)))))
            assertNull(review(saved.copy(split=CustomSplitIdentity.Freeform("Changed"),
                days=listOf(explicit,day(2,2),day(4)))))
            assertEquals(saved,original.blocks.single())
            assertTrue(original.weekOverrides.isEmpty())
        }
    }

    @Test fun automaticVolumeOptimizationUsesAuditedDoseImprovementAndStopsAtNoChange() {
        val original=source()
        val rights=CustomCycleCoachPermissions(adaptSetCount=true)
        fun propose(src:CustomTrainingCycle=original,
            permissions:CustomCycleCoachPermissions=rights,protected:Int=0)=
            GeneratedWholeCycleVolumeOptimizationDomain.propose(src,setup(),
                StarterExerciseTranche.movements(),inputs(),permissions,protected,false)
        val replacements=propose()
        assertEquals(1,replacements.size)
        val candidate=checkNotNull(ReviewedWholeCycleOptimizationDomain.review(
            original,replacements,setup(),StarterExerciseTranche.movements(),inputs(),rights,0))
        val audit=CustomCycleCoachAuditDomain.review(candidate,setup(),StarterExerciseTranche.movements(),inputs())
        assertEquals(listOf(4,4,4),audit.weeks.map{it.workingSets})
        assertEquals(replacements,propose())
        assertTrue(propose(candidate).isEmpty())
        fun evaluate(src:CustomTrainingCycle=original,
            permissions:CustomCycleCoachPermissions=rights,protected:Int=0)=
            GeneratedWholeCycleVolumeOptimizationDomain.evaluate(src,setup(),
                StarterExerciseTranche.movements(),inputs(),permissions,protected,false)
        val improved=evaluate()
        assertEquals(GeneratedWholeCycleVolumeStatus.IMPROVEMENT_FOUND,improved.status)
        assertTrue(improved.candidatesReviewed in 1..GeneratedWholeCycleVolumeOptimizationDomain.MAX_REVIEWS)
        assertEquals(GeneratedWholeCycleVolumeStatus.DOSE_TARGET_MET,evaluate(candidate).status)
        assertEquals(0,evaluate(candidate).candidatesReviewed)
        assertEquals(GeneratedWholeCycleVolumeStatus.PERMISSION_REQUIRED,
            evaluate(permissions=CustomCycleCoachPermissions()).status)
        assertEquals(GeneratedWholeCycleVolumeStatus.NO_ELIGIBLE_EDITS,evaluate(protected=1).status)
        assertEquals(GeneratedWholeCycleVolumeStatus.SOURCE_UNRESOLVED,evaluate(protected=105).status)
        assertTrue(propose(permissions=CustomCycleCoachPermissions()).isEmpty())
        assertTrue(propose(protected=1).isEmpty())
        val block=original.blocks.single()
        val pinned=block.copy(days=block.days.map{it.copy(slots=it.slots.map{s->s.copy(pinned=true)})})
        assertTrue(propose(original.copy(blocks=listOf(pinned))).isEmpty())
        assertEquals(listOf(1,1,1),original.blocks.single().days.map{it.slots.single().sets.size})
    }

    @Test fun unresolvedOriginalAndInvalidOptionIdsFailClosed() {
        val current=request(emptyList())
        assertEquals(AdaptiveCycleComparisonStatus.SOURCE_UNRESOLVED,
            AdaptiveCycleOptionReviewDomain.review(current.copy(
                approvedCycle=source().copy(goal=AthleteTrainingGoal.STRENGTH)
            )).status)
        assertThrows(IllegalArgumentException::class.java) {
            AdaptiveCycleOptionReviewDomain.review(request(
                List(9){i->AdaptiveCycleOption("option-"+i,
                    source().copy(revision=5))}))
        }
        assertThrows(IllegalArgumentException::class.java) {
            AdaptiveCycleOptionReviewDomain.review(request(
                listOf(AdaptiveCycleOption("same",source().copy(revision=5)),
                    AdaptiveCycleOption("same",source().copy(revision=5)))))
        }
    }
}
