// A program week's sets for every muscle, as Plan, the program page and the
// recap show them: the engine's ledgers with the week's swaps and the
// lifter's own lifts counted in, and the groups the ledgers lump together
// told apart (muscle-parts.mjs). Every muscle has a row, also with no sets.
import {MUSCLES,ledgersWithParts} from './muscle-parts.mjs';
import {muscleRows} from './muscle-rows.mjs';
import {sessionWithOwnLifts,weekLedgersWithOwnLifts} from './own-lifts.mjs';
import {sessionWithWeekSwap,weekLedgersWithWeekSwaps} from './week-swaps.mjs';
import {sessionAsDone} from './done-lifts.mjs';
import {catalogLedgerContribution} from './catalog-contract.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

// A day as it will be done, or was: the week's swaps, then the lifter's own
// lifts, then what the day's workout had in their place. done is
// screen.view.doneLifts (done-lifts.mjs); every screen that lists a day's
// lifts reads them here, so all of them show the same.
const saved=(plan,week,s,catalog)=>sessionWithOwnLifts(plan,week,sessionWithWeekSwap(plan,week,s,catalog),catalog);
export const shownSession=(plan,week,s,catalog=EXERCISES,done=null)=>sessionAsDone(plan,week,saved(plan,week,s,catalog),done,catalog);
export const shownSessions=(plan,week,catalog=EXERCISES,done=null)=>(week?.sessions??[]).map(s=>shownSession(plan,week,s,catalog,done));
// The week's ledgers with the sets of each lift swapped in a workout counted
// for the lift that was done.
function ledgersAsDone(plan,week,ledgers,catalog,done){
    const out=new Map(ledgers.map(l=>[l.id,{...l}])),lift=id=>catalog.find(e=>e.id===id);
    for(const s of week.sessions){
        const before=saved(plan,week,s,catalog),after=sessionAsDone(plan,week,before,done,catalog);
        if(after===before)continue;
        const kept=new Set(before.exercises.filter(e=>after.exercises.includes(e)));
        for(const [rows,sign] of [[before.exercises,-1],[after.exercises,1]])for(const e of rows){
            const ex=lift(e.exerciseId);if(!ex||kept.has(e))continue;
            for(const id of new Set([...Object.keys(ex.muscles??{}).flatMap(m=>['direct.'+m,'fractional.'+m]),'direct.lats','direct.upper_back','region.lats','region.upper_back'])){
                const d=catalogLedgerContribution(ex,id)*e.sets*sign;if(!d)continue;
                const t=out.get(id)??{id,actual:0,min:0};out.set(id,{...t,actual:Math.max(0,t.actual+d)});
            }
        }
    }
    return [...out.values()];
}
export const shownLedgers=(plan,week,catalog=EXERCISES,done=null)=>week?
    ledgersWithParts(ledgersAsDone(plan,week,weekLedgersWithWeekSwaps(plan,week,weekLedgersWithOwnLifts(plan,week,catalog),catalog),catalog,done),shownSessions(plan,week,catalog,done),catalog):[];
export const weekMuscleRows=(plan,week,catalog=EXERCISES,done=null)=>week?muscleRows(shownLedgers(plan,week,catalog,done),MUSCLES,{empty:true}):[];
