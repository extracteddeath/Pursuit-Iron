// The lifts a day of the program was done with, where they aren't the ones
// planned. Haiden, Dec 30: "Every screen should show the same exercises, even
// if they're swapped." A saved swap shows while its day is still to come
// (week-swaps.mjs); once the workout starts, the workout itself says which
// lifts it has, swaps made during it included. The program's own weeks,
// audits and ledgers stay as they are: only what the screens show changes.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {weekSwapRow} from './week-swaps.mjs';

// One finished or open workout's swapped slots: {weekId,dayId,slots:{slotId:
// [{slotId,exerciseId,sets}]}}, or null when it did every lift as planned. A
// lift swapped part of the way through has a row for each lift, with its sets.
export function workoutSwaps(plan,workout){
    const at=workout?.issuance;if(!at||at.freestyle||at.planId!==plan?.id)return null;
    const day=plan.weeks.find(w=>w.id===at.weekId)?.sessions.find(s=>s.dayId===at.dayId);if(!day)return null;
    const planned=new Map([...day.exercises,...(plan.ownLifts??[])].map(e=>[e.slotId,e.exerciseId]));
    const rows=(workout.rows??[]).filter(r=>r.kind==='working'&&!r.liveSubstituted),count=slot=>rows.filter(r=>r.identity.slotId===slot).length;
    const live=(workout.liveAddedExercises??[]).filter(e=>e.liveSubstitution);
    const standing=slot=>{const e=live.findLast(x=>x.liveSubstitution.sourceSlotId===slot);
        return e?[{slotId:e.identity.slotId,exerciseId:e.identity.exerciseId,sets:count(e.identity.slotId)},...standing(e.identity.slotId)]:[];};
    const slots={};
    for(const e of at.exercises??[]){
        const {slotId,exerciseId}=e.identity,after=standing(slotId);
        if(!planned.has(slotId)||planned.get(slotId)===exerciseId&&!after.length)continue;
        const done=[{slotId,exerciseId,sets:count(slotId)},...after].filter(x=>x.sets>0);
        if(done.length)slots[slotId]=done;
    }
    return Object.keys(slots).length?{weekId:at.weekId,dayId:at.dayId,slots}:null;
}
// Every such day of a program, the open workout's included (screen.view.doneLifts).
export const doneLifts=(plan,workouts)=>workouts.map(w=>workoutSwaps(plan,w)).filter(Boolean);

const slotsOf=(done,week,session)=>done?.findLast?.(d=>d.weekId===week?.id&&d.dayId===session?.dayId)?.slots??null;
// A day with the lifts it was done with in place of the ones planned.
export function sessionAsDone(plan,week,session,done,catalog=EXERCISES){
    const slots=slotsOf(done,week,session);
    if(!slots)return session;
    return {...session,exercises:session.exercises.flatMap(e=>slots[e.slotId]?.map(x=>({
        ...(x.exerciseId===e.exerciseId?e:weekSwapRow(e,x.exerciseId,catalog,week,plan)),slotId:x.slotId,sets:x.sets}))??[e])};
}
