// Swapping a lift right from Today, for both apps. Haiden, Dec 29: "The ai
// studio one has the ability to swap from the today screen."
//
// "There's also the option to update today only or update the program": a swap
// for the next workout alone is kept beside the program (week-swaps.mjs), so
// Today, Plan, the preview and the started workout read the same lift and the
// program's own weeks stay as they are; one for the program is the program
// editor's own swap. The options and the swap are in today-swap-host.mjs.
import {mainLiftOnDay,mainLiftVersionsIn} from './main-lift-versions.mjs';
import {swappableLift} from './exercise-alternatives.mjs';
import {exerciseName} from './today-view.mjs';

const PHASES=['foundation','hypertrophy_accumulation','mixed_accumulation'];
// The lift the program has in this slot of the next workout.
export function plannedLift(plan,next,slotId){
    return plan?.weeks?.find(w=>w.id===next?.weekId)?.sessions.find(d=>d.dayId===next?.session?.dayId)?.exercises.find(e=>e.slotId===slotId)??null;
}
// The program's own lift for that slot: the one planned this week, or the lift
// shown when a later week of the block has it. A week under way keeps its plan
// when the program changes; the days left take the new lift beside it.
export function programLiftId(plan,next,slotId,shownId){
    const week=plan?.weeks?.find(w=>w.id===next?.weekId),planned=plannedLift(plan,next,slotId)?.exerciseId??null;
    if(!week||!shownId||planned===shownId)return planned;
    const later=plan.weeks.find(w=>w.blockId===week.blockId&&w.absoluteWeek>week.absoluteWeek&&w.status==='planned');
    return mainLiftOnDay(later?.sessions.find(d=>d.dayId===next.session.dayId),slotId,shownId)?.exerciseId===shownId?shownId:planned;
}
// The name of the lift that e, a row of the next workout, stands in for; else null.
export function swappedFrom(screen,e){
    const id=programLiftId(screen?.view?.plan,screen?.view?.nextSession,e?.slotId,e?.exerciseId);
    return id&&id!==e.exerciseId?exerciseName(screen,id):null;
}
// A main lift: its loads and tests are planned on that lift, so it only changes
// to another version of itself (flat to incline bench; main-lifts.mjs), and a
// method's percentage lift not at all.
export const mainLift=e=>/_strength$/.test(e?.prescription?.role??'')||!!e?.prescription?.strengthScheme||!!e?.prescription?.percentageProtocol?.scheme;
// Which lifts of the next workout have a swap button: the ones the engine can
// swap for one workout (not the main lifts, and not in a deload or a peak).
export function todaySwappable(screen){
    const plan=screen?.view?.plan,next=screen?.view?.nextSession,week=plan?.weeks?.find(w=>w.id===next?.weekId);
    const main=!week||plan.legacyPercentageMigration||screen.view.activeWorkout||screen.freestyleView?.activeWorkout||screen.selectionLocked?[]:
        next.session.exercises.map(e=>plannedLift(plan,next,e.slotId)).filter(e=>mainLiftVersionsIn(plan,week,next.session.dayId,e).length).map(e=>e.slotId);
    if(!week||!week.constructionLimits?.swapPolicy||week.volumeExperiment||week.accessoryRecoverySlotIds?.length||!PHASES.includes(week.phase)||
        plan.customCatalogSnapshots||plan.legacyPercentageMigration||screen.view.activeWorkout||screen.freestyleView?.activeWorkout||screen.selectionLocked)return new Set(main);
    return new Set([...main,...next.session.exercises.map(e=>plannedLift(plan,next,e.slotId)).filter(e=>swappableLift(e,week,week.sessions.find(d=>d.dayId===next.session.dayId))).map(e=>e.slotId)]);
}
