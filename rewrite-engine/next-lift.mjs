import {workoutNavLabel} from '../modules/workout-nav-labels.js';

// The one button at the bottom of a workout (Haiden, Dec 29): the next lift in
// the list that still has sets to do, not simply the one after. Looks on from
// the lift on screen and then back at the start, so a skipped or half-done lift
// comes up again and a finished one doesn't.
// lifts: [{name, open, group}] in today's order. open: a set is left to do.
// group: lifts done back to back share one; they alternate until all are done.
export function nextOpenLift(lifts,current){
    const n=lifts.length,on=[...Array(Math.max(0,n-1)).keys()].map(i=>(current+1+i)%n).filter(i=>lifts[i].open);
    const group=lifts[current]?.group??null;
    return on.find(i=>group!==null&&lifts[i].group===group)??on[0]??null;
}
// What the button says. With no other lift left it finishes the workout; `done`
// is true once nothing is left at all, so it can stand out.
export function nextLiftBar(lifts,current){
    const next=nextOpenLift(lifts,current),done=!lifts.some(l=>l.open);
    return next===null?{next,done,text:'Finish workout',spoken:'Finish workout'}:
        {next,done,text:'Next · '+workoutNavLabel(lifts[next].name),spoken:'Next exercise: '+lifts[next].name};
}
