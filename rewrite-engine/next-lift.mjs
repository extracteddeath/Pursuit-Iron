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
// The group a lift takes turns in. Only a superset does; an ordered pair is one
// lift after the other, so it stays in list order.
export const turnGroup=group=>group?.kind==='superset'?group.id:null;
// The arrow beside it (Haiden, Dec 29) goes back through the list one lift at a
// time, finished or not, since that is how a logged set is looked at again. A
// lift swapped away whole (gone) has nothing to show. null on the first one.
export function previousLift(lifts,current){
    for(let i=current-1;i>=0;i--)if(!lifts[i].gone)return i;
    return null;
}
// What the bar says. With no other lift left the button finishes the workout;
// `done` is true once nothing is left at all, so it can stand out.
export function nextLiftBar(lifts,current){
    const next=nextOpenLift(lifts,current),done=!lifts.some(l=>l.open),back=previousLift(lifts,current),
        behind={back,backSpoken:back===null?'No previous exercise':'Previous exercise: '+lifts[back].name};
    return next===null?{next,done,text:'Finish workout',spoken:'Finish workout',...behind}:
        {next,done,text:'Next · '+workoutNavLabel(lifts[next].name),spoken:'Next exercise: '+lifts[next].name,...behind};
}
