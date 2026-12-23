// What a set to do starts with in the logger, for both apps: the engine's
// target. A first exposure may be issued with no weight: the lifter enters the
// first set, later sets of that lift start from the last weight logged today,
// and with nothing logged today from what was lifted on this set last time
// (same unit). The engine still checks every weight that is logged.
// rows: the workout's rows; previousActuals: the training view's previousActuals.
export function loggerPrefill(row,rows=[],previousActuals=null){
    const t=row?.target??row?.issuedTarget??{};
    const reps=Array.isArray(t.reps)?t.reps[0]:t.reps??null;
    if(t.load!=null||row?.kind!=='working')return {load:t.load??null,reps,source:t.load!=null?'target':null};
    const prev=rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.identity?.slotId===row.identity?.slotId&&r.actual&&r.actual.unit===t.unit)
        .sort((a,b)=>(a.completedAt??0)-(b.completedAt??0)).at(-1);
    if(prev)return {load:prev.actual.load,reps,source:'today'};
    const last=previousActuals?.byRowId?.[row.id]?.actual;
    if(last&&last.unit===t.unit&&Number.isFinite(last.load))return {load:last.load,reps,source:'last_time'};
    return {load:null,reps,source:null};
}
