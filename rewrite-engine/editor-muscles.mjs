// The week by muscle in the program editor (Haiden, Dec 29: brought over from
// the AI Studio app): each muscle's sets across the week, its range, and every
// lift that adds to it, with what its sets can change to. Counted as every
// other screen counts them: direct sets, then the sets other lifts credit
// (muscle-rows.mjs), against the range the muscle map and the cycle review
// use (muscle-parts.mjs). Every muscle is listed, so one with no sets can be
// given a lift from here. Read-only; the change is editor-muscle-sets.mjs.
import {LABEL,ORDER,muscleDose,partRange} from './muscle-parts.mjs';
import {setsWithCredit,splitCredit} from './muscle-rows.mjs';

const r1=n=>Math.round(n*10)/10;
export const MUSCLE_LEVELS=Object.freeze({low:'Under its range',ok:'In its range',high:'Over its range',some:'No range set'});
const level=(sets,range)=>!range?'some':sets<range.min-.01?'low':sets>range.max+.01?'high':'ok';
// A muscle's numbers from its lifts, the one sum behind the page and the preview.
function totals(lifts,range){
    const {direct,credited}=splitCredit(lifts),sets=r1(direct+credited),at=level(sets,range);
    return {sets,direct:r1(direct),credited:r1(credited),text:setsWithCredit(direct,credited),level:at,levelText:MUSCLE_LEVELS[at]};
}
const fixedWhy=(r,locked)=>locked??(r.can.targets?.effortOnly?'In a peak only the effort can change, so you stay fresh for the test.':
    r.mainLift?'The program sets this main lift\'s sets.':'This lift\'s sets are fixed for this week.');

// days: the editor's days with their rows; locked: why the week can't change.
export function weekMuscles({plan,week,days,catalog,locked=null}){
    const by=new Map();
    for(const d of days)for(const r of d.rows){
        const one=muscleDose({sessions:[{dayId:d.dayId,exercises:[{exerciseId:r.exerciseId,sets:r.sets}]}]},catalog);
        const limits=locked?null:r.own?(plan.continuous?null:[1,8]):r.can.targets&&!r.can.targets.effortOnly?[...r.can.targets.sets]:null;
        for(const [m,x] of Object.entries(one))for(const l of x.lifts)by.set(m,[...(by.get(m)??[]),
            {dayId:d.dayId,day:d.label,slotId:r.slotId,exerciseId:r.exerciseId,name:r.name,sets:r.sets,credit:l.credit,direct:l.direct,limits,why:limits?null:fixedWhy(r,locked)}]);
    }
    return ORDER.map(key=>{
        const q=partRange(plan.preferences,week.phase,key),range=q?{min:q.min,max:q.max}:null;
        const lifts=(by.get(key)??[]).sort((a,b)=>Number(b.direct)-Number(a.direct));
        return {key,label:LABEL[key],range,...totals(lifts,range),lifts};
    });
}
// The same muscle with other sets for some of its lifts, before anything is
// changed: sets is {[dayId+' '+slotId]:n}.
export const liftKey=l=>l.dayId+' '+l.slotId;
export function muscleWithSets(muscle,sets={}){
    const lifts=muscle.lifts.map(l=>({...l,sets:sets[liftKey(l)]??l.sets}));
    return {...muscle,...totals(lifts,muscle.range),lifts};
}
// The muscles a lift can be added for: every one a set of it counts for in
// full, its main one first, with back as the part it trains most.
export function liftMuscles(ex){
    const dose=muscleDose({sessions:[{dayId:'d',exercises:[{exerciseId:ex.id,sets:1}]}]},[ex]);
    return Object.entries(dose).filter(([k,x])=>k!=='back'&&x.direct>0).map(([k])=>k);
}
