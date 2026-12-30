// Lift swaps for the days still to come in a week already under way
// (plan.weekSwaps). Haiden, Dec 28: an edit should show in Today and Plan, and
// a swap should also change the days not done yet this week ("Yes").
//
// A week under way (status 'issued') keeps its weeks, audits and recipe as
// they are: the engine never rewrites a week a workout came from. A week swap
// is kept beside it, like the lifter's own lifts, and the day's workout takes
// it when it starts, as the engine's one-workout substitution
// (scheduled-workout.mjs reviewSessionOnlySubstitution): the same candidates,
// the same check that the week keeps its sets and the day its time, and the
// issued workout keeps both lifts' identities.
//
// plan.weekSwaps: [{weekId,dayId,slotId,exerciseId}], one per day (a workout
// takes one substitution).
import {catalogLedgerContribution} from './catalog-contract.mjs';
import {takesLoading,swapLoading,withLoading} from './exercise-alternatives.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
const key=x=>typeof x==='string'&&x.length>0&&x.length<=160;
// Not a training limit: every list the engine saves has a bound.
export const WEEK_SWAP_LIMIT=32;

export function validWeekSwaps(list){
    return Array.isArray(list)&&list.length>=1&&list.length<=WEEK_SWAP_LIMIT&&list.every(q=>q&&
        Object.keys(q).sort().join(',')==='dayId,exerciseId,slotId,weekId'&&key(q.weekId)&&key(q.dayId)&&key(q.slotId)&&key(q.exerciseId))&&
        new Set(list.map(q=>q.weekId+'\u0000'+q.dayId)).size===list.length;
}
const entryOf=(plan,weekId,dayId)=>plan?.calendar?.entries?.find(e=>e.weekId===weekId&&e.dayId===dayId)??null;
// A day that a week swap can still change: its week is under way and the day
// hasn't been started, done or skipped.
export const weekSwapDayOpen=(plan,week,dayId)=>week?.status==='issued'&&entryOf(plan,week.id,dayId)?.status==='planned';
// A swap picked in Today is for the next workout alone, which can be the first
// of a planned week: it is saved as a second swap is (plan.weekEdits 'to',
// below), so the program's own weeks stay as they are. It holds while the day
// is still to come and the lift planned there is still the one swapped.
export const todaySwapDayOpen=(plan,week,dayId)=>weekSwapDayOpen(plan,week,dayId)||
    week?.status==='planned'&&week.sessions.some(s=>s.dayId===dayId)&&(entryOf(plan,week.id,dayId)?.status??'planned')==='planned';
const plannedDaySwaps=(plan,week,session)=>week?.status==='planned'&&session&&todaySwapDayOpen(plan,week,session.dayId)?
    (plan.weekEdits??[]).filter(q=>q.to&&q.weekId===week.id&&q.dayId===session.dayId&&
        session.exercises.some(e=>e.slotId===q.slotId&&e.exerciseId===q.exerciseId)):[];
const doDaySwaps=(plan,week,exercises,swaps)=>exercises.map(e=>{const q=swaps.find(x=>x.slotId===e.slotId&&x.exerciseId===e.exerciseId);
    return q?weekSwapRow(e,q.to,EXERCISES,week,plan):e;});
// A swap made in the editor before Dec 29 (build 1176) reached the weeks after
// the one under way only. For such a program, an open day of the week under
// way takes the swap the next week of its block holds for that lift: the
// first one, as a workout takes one.
function derivedWeekSwap(plan,weekId,dayId){
    const week=plan?.weeks?.find(w=>w.id===weekId),day=week?.sessions.find(s=>s.dayId===dayId);
    if(!day||!weekSwapDayOpen(plan,week,dayId))return null;
    const next=plan.weeks.find(w=>w.blockId===week.blockId&&w.absoluteWeek===week.absoluteWeek+1&&w.status==='planned');
    const there=next?.sessions.find(s=>s.dayId===dayId);
    for(const e of day.exercises){
        const t=there?.exercises.find(x=>x.slotId===e.slotId);
        if(t&&t.exerciseId!==e.exerciseId&&next.exerciseSwapSelections?.some(x=>x.slotId===e.slotId&&x.exerciseId===t.exerciseId))
            return {weekId,dayId,slotId:e.slotId,exerciseId:t.exerciseId};
    }
    return null;
}
export const weekSwapFor=(plan,weekId,dayId)=>(plan?.weekSwaps??[]).find(q=>q.weekId===weekId&&q.dayId===dayId)??derivedWeekSwap(plan,weekId,dayId);
// The swaps that still apply: their day is still open and its lift is still the one swapped.
export function liveWeekSwaps(plan){
    const derived=(plan?.weeks??[]).filter(w=>w.status==='issued').flatMap(w=>w.sessions.map(d=>
        (plan.weekSwaps??[]).some(q=>q.weekId===w.id&&q.dayId===d.dayId)?null:derivedWeekSwap(plan,w.id,d.dayId)).filter(Boolean));
    return [...(plan?.weekSwaps??[]),...derived].filter(q=>{const w=plan.weeks.find(x=>x.id===q.weekId);
        return weekSwapDayOpen(plan,w,q.dayId)&&w.sessions.find(s=>s.dayId===q.dayId)?.exercises.some(e=>e.slotId===q.slotId);});
}
const oneSided=(catalog,id)=>catalog.find(e=>e.id===id)?.flags?.unilateral===true;
// The row as the day's workout will do it, as reviewSessionOnlySubstitution
// builds its replacement: the same sets, reps, effort and rest; a one-arm lift
// takes each set twice, so its working time doubles.
// A loaded lift for a bodyweight one progresses by load (swapLoading).
export function weekSwapRow(row,exerciseId,catalog,week,plan){
    const out={...structuredClone(row),exerciseId};
    const from=catalog.find(e=>e.id===row.exerciseId),to=catalog.find(e=>e.id===exerciseId);
    if(week&&takesLoading(from,to))out.prescription=withLoading(row.prescription,
        swapLoading(row,to,week.phase,plan?.weeks?.filter(w=>w.blockId===week.blockId).length));
    if(oneSided(catalog,exerciseId)&&!oneSided(catalog,row.exerciseId))out.activeSeconds=Math.min(600,row.activeSeconds*2);
    return out;
}
// A day of an issued week as it will be done, for the views (Today, Plan).
export function sessionWithWeekSwap(plan,week,session,catalog){
    session=sessionWithWeekEdits(plan,week,session);
    const q=weekSwapFor(plan,week?.id,session?.dayId);
    if(!q||!weekSwapDayOpen(plan,week,session.dayId))return session;
    return {...session,exercises:session.exercises.map(e=>e.slotId===q.slotId?weekSwapRow(e,q.exerciseId,catalog,week,plan):e)};
}
// A week's ledgers with its saved swaps made: each swapped lift's sets
// counted for the lift that will be done, not the one planned.
export function weekLedgersWithWeekSwaps(plan,week,ledgers,catalog){
    const swaps=[...liveWeekSwaps(plan).filter(q=>q.weekId===week?.id),
        ...(week?.status==='issued'?week.sessions.filter(d=>weekSwapDayOpen(plan,week,d.dayId)).flatMap(d=>daySwapEdits(plan,week,d))
            .map(q=>({weekId:q.weekId,dayId:q.dayId,slotId:q.slotId,exerciseId:q.to,from:q.exerciseId})):[]),
        ...(week?.status==='planned'?week.sessions.flatMap(d=>plannedDaySwaps(plan,week,d))
            .map(q=>({weekId:q.weekId,dayId:q.dayId,slotId:q.slotId,exerciseId:q.to,from:q.exerciseId})):[])];
    const edits=(plan?.weekEdits??[]).filter(q=>q.slotId&&q.weekId===week?.id&&weekSwapDayOpen(plan,week,q.dayId));
    if(!swaps.length&&!edits.length||!catalog)return ledgers;
    const out=new Map(ledgers.map(l=>[l.id,{...l}]));
    // A lift's new sets count for it (the lift planned there; a swap below
    // moves them with the rest of its sets).
    for(const q of edits){
        const row=week.sessions.find(s=>s.dayId===q.dayId)?.exercises.find(e=>e.slotId===q.slotId&&e.exerciseId===q.exerciseId);
        const ex=catalog.find(e=>e.id===row?.exerciseId);
        if(!row||!ex||q.sets===row.sets)continue;
        for(const id of new Set([...Object.keys(ex.muscles??{}).flatMap(m=>['direct.'+m,'fractional.'+m]),'direct.lats','direct.upper_back','region.lats','region.upper_back'])){
            const d=catalogLedgerContribution(ex,id)*(q.sets-row.sets);
            if(!d)continue;
            const t=out.get(id)??{id,actual:0,min:0};t.actual=Math.max(0,t.actual+d);out.set(id,t);
        }
    }
    for(const q of swaps){
        const day=week.sessions.find(s=>s.dayId===q.dayId),row=sessionWithWeekEdits(plan,week,day)?.exercises.find(e=>e.slotId===q.slotId);
        const from=catalog.find(e=>e.id===(q.from??row?.exerciseId)),to=catalog.find(e=>e.id===q.exerciseId);
        if(!row||!from||!to)continue;
        const ids=new Set([...[from,to].flatMap(ex=>Object.keys(ex.muscles??{}).flatMap(m=>['direct.'+m,'fractional.'+m])),'direct.lats','direct.upper_back','region.lats','region.upper_back']);
        for(const id of ids){
            const d=(catalogLedgerContribution(to,id)-catalogLedgerContribution(from,id))*row.sets;
            if(!d)continue;
            const t=out.get(id)??{id,actual:0,min:0};t.actual=Math.max(0,t.actual+d);out.set(id,t);
        }
    }
    return [...out.values()];
}

// ---- Edits for the days still to come in a week under way ----
// Haiden, Dec 29: "The edited program still doesn't match". A swap reached
// this week's open days (above), but new sets, reps, effort or rest, and a
// lift moved within its day, started with next week: Today, Plan and the
// workout kept the old ones while the editor showed the new. They are kept
// beside the week the same way (plan.weekEdits), and each open day is done
// with them: the views show them and the day's workout is issued with them.
//
// plan.weekEdits:
//   {weekId,dayId,slotId,exerciseId,sets,prescription}  a lift's targets, as
//       the engine reviewed them (plan-operations.mjs reviewWeekSwapsOperation);
//       exerciseId is the lift planned there, so a later swap leaves it be
//   {weekId,dayId,order}  the day's lifts in this order (slot ids)
//   {weekId,dayId,slotId,exerciseId,to}  a second swap on a day that already
//       has one (a workout takes one swap through plan.weekSwaps): the lift
//       planned there (exerciseId) is done as another (to). Haiden, Dec 29:
//       "The last exercise on the list is still showing the old one". Also a
//       swap picked in Today for the first workout of a planned week.
export const WEEK_EDIT_LIMIT=64;
const TARGET_KEYS='dayId,exerciseId,prescription,sets,slotId,weekId',ORDER_KEYS='dayId,order,weekId',SWAP_KEYS='dayId,exerciseId,slotId,to,weekId';
export function validWeekEdits(list){
    return Array.isArray(list)&&list.length>=1&&list.length<=WEEK_EDIT_LIMIT&&list.every(q=>{
        const keys=q&&typeof q==='object'?Object.keys(q).sort().join(','):'';
        if(!key(q?.weekId)||!key(q?.dayId))return false;
        if(keys===TARGET_KEYS)return key(q.slotId)&&key(q.exerciseId)&&Number.isSafeInteger(q.sets)&&q.sets>=1&&q.sets<=20&&
            !!q.prescription&&typeof q.prescription==='object'&&Array.isArray(q.prescription.reps);
        if(keys===ORDER_KEYS)return Array.isArray(q.order)&&q.order.length>=2&&q.order.length<=40&&q.order.every(key)&&new Set(q.order).size===q.order.length;
        if(keys===SWAP_KEYS)return key(q.slotId)&&key(q.exerciseId)&&key(q.to)&&q.to!==q.exerciseId;
        return false;
    })&&new Set(list.map(q=>JSON.stringify([q.weekId,q.dayId,q.slotId??null,!!q.to]))).size===list.length;
}
// The next week of the same block, as planned (where a lifter's earlier
// edits are; programs edited before Dec 29 have only those).
const nextInBlock=(plan,week)=>plan?.weeks?.find(w=>w.blockId===week?.blockId&&w.absoluteWeek===week.absoluteWeek+1&&w.status==='planned')??null;
// The order a day is done in: one saved for it, or for a program reordered
// before Dec 29, the order the next week of its block has for that day.
function dayOrder(plan,week,session){
    const saved=(plan?.weekEdits??[]).find(q=>q.order&&q.weekId===week.id&&q.dayId===session.dayId)?.order;
    const ids=session.exercises.map(e=>e.slotId);
    const same=o=>Array.isArray(o)&&o.length===ids.length&&o.every(id=>ids.includes(id));
    if(same(saved))return saved;
    const next=nextInBlock(plan,week);
    if(saved===undefined&&next?.reviewedExerciseOrder?.includes(session.dayId)){
        const o=next.sessions.find(s=>s.dayId===session.dayId)?.exercises.map(e=>e.slotId);
        if(same(o)&&!session.executionGroups?.length)return o;
    }
    return null;
}
// The day's swaps beyond its one week swap: saved ones, and swaps that the
// next week of its block holds (recorded by the editor) for lifts that neither
// a week swap nor a saved edit covers, as for a day whose second swap was left
// out of the week before Dec 29.
export function daySwapEdits(plan,week,session){
    const saved=(plan?.weekEdits??[]).filter(q=>q.to&&q.weekId===week.id&&q.dayId===session.dayId);
    const one=(plan?.weekSwaps??[]).find(q=>q.weekId===week.id&&q.dayId===session.dayId)??derivedWeekSwap(plan,week.id,session.dayId);
    const next=nextInBlock(plan,week),there=next?.sessions.find(s=>s.dayId===session.dayId);
    const derived=session.exercises.flatMap(e=>{
        if(one?.slotId===e.slotId||saved.some(q=>q.slotId===e.slotId))return [];
        const t=there?.exercises.find(x=>x.slotId===e.slotId);
        return t&&t.exerciseId!==e.exerciseId&&next.exerciseSwapSelections?.some(x=>x.slotId===e.slotId&&x.exerciseId===t.exerciseId)?
            [{weekId:week.id,dayId:session.dayId,slotId:e.slotId,exerciseId:e.exerciseId,to:t.exerciseId}]:[];
    });
    return [...saved,...derived];
}
// A day of a week under way with its saved edits made, while it is still to
// come. Other days and weeks are returned as they are.
// activeDayId: the day of the workout under way, done with its edits too.
export function sessionWithWeekEdits(plan,week,session,activeDayId=null){
    const picked=plannedDaySwaps(plan,week,session);
    if(picked.length)return {...session,exercises:doDaySwaps(plan,week,session.exercises,picked)};
    if(!session||week?.status!=='issued'||session.dayId!==activeDayId&&!weekSwapDayOpen(plan,week,session.dayId))return session;
    const edits=(plan.weekEdits??[]).filter(q=>q.slotId&&q.sets!==undefined&&q.weekId===week.id&&q.dayId===session.dayId);
    const swaps=daySwapEdits(plan,week,session);
    const order=dayOrder(plan,week,session);
    if(!edits.length&&!swaps.length&&!order)return session;
    let exercises=session.exercises.map(e=>{const q=edits.find(x=>x.slotId===e.slotId&&x.exerciseId===e.exerciseId);
        return q?{...structuredClone(e),sets:q.sets,prescription:structuredClone(q.prescription),userOwned:true,
            reviewedPrescription:{policyVersion:'reviewed-program-prescription-v1',progression:'engine'}}:e;});
    exercises=doDaySwaps(plan,week,exercises,swaps);
    if(order)exercises=order.map(id=>exercises.find(e=>e.slotId===id));
    return {...session,exercises};
}
// A week's sessions with its open days' edits made (the week itself, its
// audit and every finished day stay as they are).
export function weekSessionsWithEdits(plan,week,activeDayId=null){
    return week.sessions.map(s=>sessionWithWeekEdits(plan,week,s,activeDayId));
}
