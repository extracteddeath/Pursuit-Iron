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
export const weekSwapFor=(plan,weekId,dayId)=>(plan?.weekSwaps??[]).find(q=>q.weekId===weekId&&q.dayId===dayId)??null;
// The swaps that still apply: their day is still open and its lift is still the one swapped.
export function liveWeekSwaps(plan){
    return (plan?.weekSwaps??[]).filter(q=>{const w=plan.weeks.find(x=>x.id===q.weekId);
        return weekSwapDayOpen(plan,w,q.dayId)&&w.sessions.find(s=>s.dayId===q.dayId)?.exercises.some(e=>e.slotId===q.slotId);});
}
const oneSided=(catalog,id)=>catalog.find(e=>e.id===id)?.flags?.unilateral===true;
// The row as the day's workout will do it, as reviewSessionOnlySubstitution
// builds its replacement: the same sets, reps, effort and rest; a one-arm lift
// takes each set twice, so its working time doubles.
export function weekSwapRow(row,exerciseId,catalog){
    const out={...structuredClone(row),exerciseId};
    if(oneSided(catalog,exerciseId)&&!oneSided(catalog,row.exerciseId))out.activeSeconds=Math.min(600,row.activeSeconds*2);
    return out;
}
// A day of an issued week as it will be done, for the views (Today, Plan).
export function sessionWithWeekSwap(plan,week,session,catalog){
    const q=weekSwapFor(plan,week?.id,session?.dayId);
    if(!q||!weekSwapDayOpen(plan,week,session.dayId))return session;
    return {...session,exercises:session.exercises.map(e=>e.slotId===q.slotId?weekSwapRow(e,q.exerciseId,catalog):e)};
}
// A week's ledgers with its saved swaps made: each swapped lift's sets
// counted for the lift that will be done, not the one planned.
export function weekLedgersWithWeekSwaps(plan,week,ledgers,catalog){
    const swaps=liveWeekSwaps(plan).filter(q=>q.weekId===week?.id);
    if(!swaps.length||!catalog)return ledgers;
    const out=new Map(ledgers.map(l=>[l.id,{...l}]));
    for(const q of swaps){
        const row=week.sessions.find(s=>s.dayId===q.dayId)?.exercises.find(e=>e.slotId===q.slotId);
        const from=catalog.find(e=>e.id===row?.exerciseId),to=catalog.find(e=>e.id===q.exerciseId);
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
