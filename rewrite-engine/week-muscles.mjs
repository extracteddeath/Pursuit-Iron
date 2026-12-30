// A program week's sets for every muscle, as Plan, the program page and the
// recap show them: the engine's ledgers with the week's swaps and the
// lifter's own lifts counted in, and the groups the ledgers lump together
// told apart (muscle-parts.mjs). Every muscle has a row, also with no sets.
import {MUSCLES,ledgersWithParts} from './muscle-parts.mjs';
import {muscleRows} from './muscle-rows.mjs';
import {sessionWithOwnLifts,weekLedgersWithOwnLifts} from './own-lifts.mjs';
import {sessionWithWeekSwap,weekLedgersWithWeekSwaps} from './week-swaps.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

// The week's days as they will be done.
export const shownSessions=(plan,week,catalog=EXERCISES)=>(week?.sessions??[]).map(s=>sessionWithOwnLifts(plan,week,sessionWithWeekSwap(plan,week,s,catalog),catalog));
export const shownLedgers=(plan,week,catalog=EXERCISES)=>week?
    ledgersWithParts(weekLedgersWithWeekSwaps(plan,week,weekLedgersWithOwnLifts(plan,week,catalog),catalog),shownSessions(plan,week,catalog),catalog):[];
export const weekMuscleRows=(plan,week,catalog=EXERCISES)=>week?muscleRows(shownLedgers(plan,week,catalog),MUSCLES,{empty:true}):[];
