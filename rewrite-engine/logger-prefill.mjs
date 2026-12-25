// What a set to do starts with in the logger, for both apps: the engine's
// target. A first exposure may be issued with no weight: the lifter enters the
// first set, later sets of that lift start from the last weight logged today,
// and with nothing logged today from what was lifted on this set last time
// (same unit). The engine still checks every weight that is logged.
// When this set asks for more reps than were done then, the
// start is lighter, rounded down to a weight in stock (the gym's, if saved).
// rows: the workout's rows; previousActuals: the training view's previousActuals.
const lighter=(last,reps,rir,stock)=>{
    // An unrated set is taken as done at the effort asked for now.
    const did=last.reps+(last.rir??rir??0),asked=reps+(rir??0);
    if(!(last.load>0)||!(last.reps>0)||!(reps>last.reps)||!(asked>did))return last.load;
    const load=last.load*(1+did/30)/(1+asked/30),step=last.unit==='kg'?2.5:5;
    const fit=stock.length?[...stock].sort((a,b)=>a-b).filter(x=>x>0&&x<=load+1e-6).at(-1):Math.floor(load/step+1e-6)*step;
    return fit||last.load;
};
export function loggerPrefill(row,rows=[],previousActuals=null,stock=[]){
    const t=row?.target??row?.issuedTarget??{};
    const reps=Array.isArray(t.reps)?t.reps[0]:t.reps??null;
    if(t.load!=null||row?.kind!=='working')return {load:t.load??null,reps,source:t.load!=null?'target':null};
    const prev=rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.identity?.slotId===row.identity?.slotId&&r.actual&&r.actual.unit===t.unit)
        .sort((a,b)=>(a.completedAt??0)-(b.completedAt??0)).at(-1);
    if(prev)return {load:prev.actual.load,reps,source:'today'};
    const last=previousActuals?.byRowId?.[row.id]?.actual;
    if(last&&last.unit===t.unit&&Number.isFinite(last.load))return {load:lighter(last,reps,t.rir,stock),reps,source:'last_time'};
    return {load:null,reps,source:null};
}
