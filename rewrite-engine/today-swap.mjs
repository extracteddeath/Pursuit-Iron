// Swapping a lift right from Today, for both apps. Haiden, Dec 29: "The ai
// studio one has the ability to swap from the today screen."
//
// The swap is for the next workout alone. It is kept beside the program
// (week-swaps.mjs), so Today, Plan, the preview and the started workout read
// the same lift, and the program's own weeks stay as they are. The options and
// the swap itself are in today-swap-host.mjs.
import {swappableLift} from './exercise-alternatives.mjs';
import {exerciseName} from './today-view.mjs';

const PHASES=['foundation','hypertrophy_accumulation','mixed_accumulation'];
// The lift the program has in this slot of the next workout.
export function plannedLift(plan,next,slotId){
    return plan?.weeks?.find(w=>w.id===next?.weekId)?.sessions.find(d=>d.dayId===next?.session?.dayId)?.exercises.find(e=>e.slotId===slotId)??null;
}
// The name of the lift that e, a row of the next workout, stands in for; else null.
export function swappedFrom(screen,e){
    const p=plannedLift(screen?.view?.plan,screen?.view?.nextSession,e?.slotId);
    return p&&p.exerciseId!==e.exerciseId?exerciseName(screen,p.exerciseId):null;
}
// Which lifts of the next workout have a swap button: the ones the engine can
// swap for one workout (not the main lifts, and not in a deload or a peak).
export function todaySwappable(screen){
    const plan=screen?.view?.plan,next=screen?.view?.nextSession,week=plan?.weeks?.find(w=>w.id===next?.weekId);
    if(!week||!week.constructionLimits?.swapPolicy||week.volumeExperiment||week.accessoryRecoverySlotIds?.length||!PHASES.includes(week.phase)||
        plan.customCatalogSnapshots||plan.legacyPercentageMigration||screen.view.activeWorkout||screen.freestyleView?.activeWorkout||screen.selectionLocked)return new Set();
    return new Set(next.session.exercises.map(e=>plannedLift(plan,next,e.slotId)).filter(e=>swappableLift(e,week,week.sessions.find(d=>d.dayId===next.session.dayId))).map(e=>e.slotId));
}
