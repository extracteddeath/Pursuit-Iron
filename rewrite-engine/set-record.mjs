// Is the set just logged a record? For a badge while a workout is under way,
// before the workout is saved. Same definitions as the recap's records
// (performance-records.mjs): the same equipment scope, an earlier workout to
// beat, and Epley on the reps done, up to ten. Session totals (most reps, most
// sets) say nothing about one set, so they stay with the recap.
import {performanceMetrics} from './performance-records.mjs';
import {RECAP_METRICS} from './recap-view.mjs';

const ONE_SET=['estimated1RM','heaviestLoad','highestSetVolume'];
const usable=s=>Number.isFinite(s?.load)&&s.load>=0&&s.load<=100000&&Number.isSafeInteger(s.reps)&&s.reps>0&&s.reps<=100;
const num=n=>String(Number(n.toFixed(2)));

// records: the scope's stored records ({metric:{value}}, hundredths). before:
// the lift's sets already logged in this workout. Loads in the scope's unit.
export function setRecords(records,before,set,unit='lb'){
    if(!records||!usable(set))return [];
    const cent=s=>({load:Math.round(s.load*100)/100,reps:s.reps});
    const now=performanceMetrics([cent(set)]),today=performanceMetrics((before??[]).filter(usable).map(cent));
    const reps='loadAtReps:'+set.reps;
    return [...ONE_SET,reps].flatMap(metric=>{
        const old=records[metric]?.value;
        if(!(old>0)||!(now[metric]>Math.max(old,today[metric]??0)))return [];
        const show=RECAP_METRICS[metric]?.[1]??(v=>num(v/100));
        return [{metric:metric===reps?'loadAtReps':metric,label:metric===reps?'Most load for '+set.reps+' reps':RECAP_METRICS[metric][0],
            value:show(now[metric])+' '+unit,up:'+'+show(now[metric]-old)}];
    });
}
