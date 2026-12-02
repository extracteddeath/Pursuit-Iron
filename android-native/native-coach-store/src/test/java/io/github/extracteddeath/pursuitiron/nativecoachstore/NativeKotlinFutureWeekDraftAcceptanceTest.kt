package io.github.extracteddeath.pursuitiron.nativecoachstore

import io.github.extracteddeath.pursuitiron.rebuild.*
import java.math.BigDecimal
import org.junit.Assert.*
import org.junit.Test

class NativeKotlinFutureWeekDraftAcceptanceTest {
    private fun cycle(reps:Int=10)=CustomTrainingCycle(
        "cycle1",2,"athlete1",AthleteTrainingGoal.HYPERTROPHY,
        "Future week",listOf(CustomTrainingBlock(
            "base","Base",TrainingPhase.HYPERTROPHY,
            CustomBlockPurpose.TRAINING,4,
            CustomSplitIdentity.Freeform("custom"),
            listOf(CustomTrainingDay(0,"Core",ComposerSessionPurpose.HYPERTROPHY,
                listOf(CustomExerciseSlot("slot0","bodyweight_crunch",
                    ComposerRole.ACCESSORY,listOf(CustomAuthoredSet(
                        DraftSetType.WORKING,DraftSetLoad.ExplicitBodyweight,
                        RepBand(reps,15),2,45,75)))))))))

    private fun result(
        cycle:CustomTrainingCycle=cycle(),
        history:Long=17,
        consent:Long=3,
        permissions:Long=5,
        assistance:Long=6
    )=NativeFutureWeekProposalResult.Reviewed(
        ReviewedFutureWeekProgression(
            ReviewedFutureWeekProgressionStatus.CANDIDATE_FOR_ATHLETE_REVIEW,
            null,cycle,null,3,"slot0","Verified proposal"),1,2,
        history,permissions,consent,assistance)

    private fun selection()=NativeFutureWeekDraftSelection(
        "owner1","cycle1",3,0,"slot0",CoachReadiness.NORMAL,
        false,BigDecimal("5"),CustomRepForecastPolicy.TARGET_RIR_V2)

    @Test fun onlyExactAuditedNextRevisionIsEligible() {
        val good=result()
        assertTrue(NativeKotlinFutureWeekDraftAcceptance.eligible(good))
        assertFalse(NativeKotlinFutureWeekDraftAcceptance.eligible(
            good.copy(proposal=good.proposal.copy(
                status=ReviewedFutureWeekProgressionStatus.HOLD_WITHOUT_AMENDMENT))))
        assertFalse(NativeKotlinFutureWeekDraftAcceptance.eligible(
            good.copy(proposal=good.proposal.copy(candidate=null))))
        assertFalse(NativeKotlinFutureWeekDraftAcceptance.eligible(
            good.copy(proposal=good.proposal.copy(changedSlotId=null))))
        assertFalse(NativeKotlinFutureWeekDraftAcceptance.eligible(
            good.copy(proposal=good.proposal.copy(candidate=cycle().copy(revision=3)))))
    }

    @Test fun confirmationDigestBindsAllMutableAuthorityAndActualTargets() {
        val s=selection()
        val v=result()
        val original=NativeKotlinFutureWeekDraftAcceptance.fingerprint(s,v)
        assertEquals(64,original.length)
        fun different(s:NativeFutureWeekDraftSelection=selection(),
            v:NativeFutureWeekProposalResult.Reviewed=result()) {
            assertNotEquals(original,
                NativeKotlinFutureWeekDraftAcceptance.fingerprint(s,v))
        }
        different(v=result(history=18))
        different(v=result(consent=4))
        different(v=result(permissions=6))
        different(v=result(assistance=7))
        different(v=v.copy(machineRosterRevision=7))
        different(v=v.copy(gymSourceRevision=3))
        different(v=v.copy(cycleRevision=2,
            proposal=v.proposal.copy(candidate=cycle().copy(revision=3))))
        different(v=result(cycle(reps=11)))
        different(s=s.copy(readiness=CoachReadiness.LOW))
        different(s=s.copy(movementRestricted=true))
        different(s=s.copy(maximumAuthorizedIncrease=BigDecimal("7")))
        different(s=s.copy(slotId="other_slot"))
        different(s=s.copy(forecast=CustomRepForecastPolicy.TARGET_RIR_TREND_V3))
        // Decimal format is normalized, so identical gym increments
        // produce the same consent fingerprint.
        assertEquals(original,NativeKotlinFutureWeekDraftAcceptance.fingerprint(
            s.copy(maximumAuthorizedIncrease=BigDecimal("5.0")),v))
    }

    @Test fun selectedScopeRejectsDuplicateForeignAndDifferentWeekChoices() {
        val owner=NativeKotlinSelectedWeekOptimizationAcceptance
        val a=selection()
        val b=a.copy(weekday=2,slotId="slot2")
        assertTrue(owner.valid(listOf(a,b)))
        assertTrue(owner.valid(listOf(a,a.copy(weekday=2))))
        assertFalse(owner.valid(emptyList()))
        assertFalse(owner.valid(listOf(a,a)))
        assertFalse(owner.valid(listOf(a,b.copy(ownerKey="foreign"))))
        assertFalse(owner.valid(listOf(a,b.copy(cycleId="foreign"))))
        assertFalse(owner.valid(listOf(a,b.copy(absoluteWeek=4))))
        assertFalse(owner.valid(List(13){a.copy(slotId="slot"+it)}))
    }

    @Test fun selectedConfirmationBindsEveryReviewAndCombinedPrescription() {
        val owner=NativeKotlinSelectedWeekOptimizationAcceptance
        val a=selection()
        val b=a.copy(weekday=2,slotId="slot2")
        val va=result()
        val vb=result().let{it.copy(proposal=it.proposal.copy(changedSlotId="slot2"))}
        val combined=cycle(11)
        fun digest(selections:List<NativeFutureWeekDraftSelection> =listOf(a,b),
            reviews:List<NativeFutureWeekProposalResult.Reviewed> =listOf(va,vb),
            target:CustomTrainingCycle=combined)=owner.fingerprint(selections,reviews,target)
        val original=digest()
        assertEquals(64,original.length)
        assertEquals(original,digest(listOf(b,a),listOf(vb,va)))
        assertNotEquals(original,digest(listOf(a),listOf(va)))
        assertNotEquals(original,digest(reviews=listOf(va,vb.copy(historyManifestRevision=18))))
        assertNotEquals(original,digest(reviews=listOf(va,vb.copy(consentRevision=4))))
        assertNotEquals(original,digest(reviews=listOf(va,vb.copy(permissionRevision=6))))
        assertNotEquals(original,digest(reviews=listOf(va,vb.copy(machineRosterRevision=9))))
        assertNotEquals(original,digest(target=cycle(12)))
        assertNotEquals(original,digest(selections=listOf(a,b.copy(readiness=CoachReadiness.LOW))))
    }

    @Test fun wholeCycleVolumeReviewCannotInventLoadsTargetsOrExerciseIdentity() {
        val old=cycle().blocks.single()
        val day=old.days.single()
        val slot=day.slots.single()
        val set=slot.sets.single()
        fun replacement(next:CustomExerciseSlot)=old.copy(days=listOf(day.copy(slots=listOf(next))))
        fun allowed(next:CustomExerciseSlot)=NativeKotlinWholeCycleOptimizationAcceptance.sourceDerivedVolume(
            old,replacement(next))
        assertTrue(allowed(slot.copy(sets=listOf(set,set))))
        assertFalse(allowed(slot.copy(sets=listOf(set,set.copy(reps=RepBand(12,15))))))
        assertFalse(allowed(slot.copy(sets=listOf(set.copy(targetRir=1)))))
        assertFalse(allowed(slot.copy(exerciseId="different")))
        assertFalse(allowed(slot.copy(progressionMethod=SavedProgressionMethod.MANUAL)))
        assertFalse(allowed(slot.copy(sets=emptyList())))
        assertFalse(NativeKotlinWholeCycleOptimizationAcceptance.sourceDerivedVolume(
            old,old.copy(weeks=old.weeks+1)))
    }

    @Test fun wholeCycleBoundaryUsesOlderRevisionHistoryAndProtectsEveryOutstandingSession() {
        val owner=NativeKotlinWholeCycleOptimizationAcceptance
        val finished=NativeCustomInventoryFact("done","cycle1",2,0,true,true)
        val unrelated=NativeCustomInventoryFact("other","cycle2",10,0,false,false)
        assertEquals(0,owner.protectedThrough(emptyList(),"cycle1",emptyList()))
        assertEquals(5,owner.protectedThrough(listOf(finished,unrelated),"cycle1",listOf(5,1)))
        assertEquals(2,owner.protectedThrough(listOf(finished),"cycle1",emptyList()))
        assertNull(owner.protectedThrough(listOf(finished.copy(completed=false)),"cycle1",emptyList()))
        assertNull(owner.protectedThrough(listOf(finished.copy(issued=false,completed=false)),"cycle1",emptyList()))
        assertNull(owner.protectedThrough(emptyList(),"cycle1",listOf(105)))
    }

    @Test fun preparedOrIssuedWeekAndAnyUnfinishedSessionBlockSaving() {
        val p=NativeFutureWeekProposalInventoryPolicy
        assertFalse(p.blocks(emptyList(),"cycle1",3))
        assertFalse(p.blocks(listOf(NativeCustomInventoryFact(
            "old","cycle1",2,0,true,true)),"cycle1",3))
        assertFalse(p.blocks(listOf(NativeCustomInventoryFact(
            "other","another",3,0,true,false)),"cycle1",3))
        assertTrue(p.blocks(listOf(NativeCustomInventoryFact(
            "prepared","cycle1",3,2,false,false)),"cycle1",3))
        assertTrue(p.blocks(listOf(NativeCustomInventoryFact(
            "issued","cycle1",3,0,true,false)),"cycle1",3))
        assertTrue(p.blocks(listOf(NativeCustomInventoryFact(
            "finished-target","cycle1",3,0,true,true)),"cycle1",3))
        assertTrue(p.blocks(listOf(NativeCustomInventoryFact(
            "unfinished-other-week","cycle1",2,2,true,false)),"cycle1",3))
    }
}
