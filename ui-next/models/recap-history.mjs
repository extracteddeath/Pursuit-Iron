// Read exact finished-workout recap and its full local calendar week using one
// workspace revision. Never substitute a newer workout or mix revisions.
const refused=reason=>({status:'recap_unavailable',reason});
export function recapWeek(date){
    if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
    const d=new Date(date+'T12:00:00Z');
    if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==date)return null;
    d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
    const from=d.toISOString().slice(0,10);
    d.setUTCDate(d.getUTCDate()+6);
    return {from,to:d.toISOString().slice(0,10)};
}
export async function readRecapHistory(readHistory,workspaceRevision,workoutId){
    const read=async q=>{
        const p=await readHistory({workspaceRevision,...q});
        if(p?.status==='training_history_ready'&&p.workspaceRevision!==workspaceRevision)
            return refused('HISTORY_VIEW_STALE');
        return p;
    };
    const first=await read({limit:1,...(workoutId?{filter:{workoutId}}:{})});
    if(first?.status!=='training_history_ready')return first??refused('HISTORY_UNAVAILABLE');
    const selected=first.workouts?.[0];
    if(!selected)return workoutId?refused('HISTORY_WORKOUT_UNAVAILABLE'):{...first,selected:null};
    if(workoutId&&selected.workoutId!==workoutId)return refused('HISTORY_WORKOUT_UNAVAILABLE');
    const filter=recapWeek(selected.completedDate);
    if(!filter)return refused('INVALID_RECAP_DATE');
    const workouts=[],ids=new Set();let total=null;
    for(let offset=0;;){
        const p=await read({offset,limit:50,filter});
        if(p?.status!=='training_history_ready')return p??refused('HISTORY_UNAVAILABLE');
        if(!Number.isSafeInteger(p.total)||p.total<0||p.offset!==offset||
            (total!==null&&p.total!==total)||!Array.isArray(p.workouts)||p.workouts.length!==Math.min(50,p.total-offset))
            return refused('INVALID_RECAP_HISTORY_PAGE');
        total=p.total;
        for(const w of p.workouts){
            if(!w.workoutId||ids.has(w.workoutId)||typeof w.completedDate!=='string'||w.completedDate<filter.from||w.completedDate>filter.to)
                return refused('INVALID_RECAP_HISTORY_PAGE');
            ids.add(w.workoutId);workouts.push(w);
        }
        offset+=p.workouts.length;
        if(p.hasMore!==(offset<total))return refused('INVALID_RECAP_HISTORY_PAGE');
        if(!p.hasMore)break;
    }
    const exact=workouts.find(w=>w.workoutId===selected.workoutId);
    if(!exact||exact.revision!==selected.revision)return refused('HISTORY_VIEW_STALE');
    return {...first,selected:exact,workouts,week:filter};
}
