// What a set to do starts with in the logger, for both apps: the engine's
// target. A first exposure may be issued with no weight: the lifter enters the
// first set, later sets of that lift start from the last weight logged today,
// and with nothing logged today from what was lifted on this set last time
// (same unit). The engine still checks every weight that is logged.
// When this set asks for other reps and more reps plus reserve than were done
// then (more reps, or a speed double after heavy triples), the start is lighter by the
// same effort rule the engine loads with, rounded down to a weight in stock.
// A back-off variation's first weight is about a tenth under the day's top
// sets (Haiden's SekuFit plan; 12.5% on a deadlift), before its own history.
// rows: the workout's rows; previousActuals: the training view's previousActuals.
const lighter=(last,reps,rir,stock)=>{
    // An unrated set is taken as done at the effort asked for now.
    const did=last.reps+(last.rir??rir??0),asked=reps+(rir??0);
    if(!(last.load>0)||!(last.reps>0)||reps===last.reps||!(asked>did))return last.load;
    return fit(last.load*(1+did/30)/(1+asked/30),last.unit,stock)||last.load;
};
const fit=(load,unit,stock)=>{
    const step=unit==='kg'?2.5:5;
    return stock.length?[...stock].sort((a,b)=>a-b).filter(x=>x>0&&x<=load+1e-6).at(-1)??null:Math.floor(load/step+1e-6)*step;
};
// A set that was logged and then un-logged keeps what was logged for it, until
// something else changes its target. events: the workout's own events.
const MOVES=new Set(['level_remaining','undo_level_remaining','switch_equipment','undo_equipment_switch']);
function unlogged(row,events){
    if(row?.status!=='pending'||!Array.isArray(events))return null;
    const of=events.filter(e=>e.rowId===row.id||MOVES.has(e.type)&&e.review?.slotId===row.identity?.slotId);
    if(of.at(-1)?.type!=='undo')return null;
    const was=of.slice(0,-1).findLast(e=>e.type!=='undo');
    return ['complete','edit_actual'].includes(was?.type)&&was.actual&&was.actual.unit===(row.target??row.issuedTarget)?.unit?was.actual:null;
}
export function loggerPrefill(row,rows=[],previousActuals=null,stock=[],events=null){
    const kept=unlogged(row,events);
    if(kept)return {load:kept.load,reps:kept.reps,rir:kept.rir??null,source:'unlogged'};
    const t=row?.target??row?.issuedTarget??{};
    const reps=Array.isArray(t.reps)?t.reps[0]:t.reps??null;
    if(t.load!=null||row?.kind!=='working')return {load:t.load??null,reps,source:t.load!=null?'target':null};
    const prev=rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.identity?.slotId===row.identity?.slotId&&r.actual&&r.actual.unit===t.unit)
        .sort((a,b)=>(a.completedAt??0)-(b.completedAt??0)).at(-1);
    if(prev)return {load:prev.actual.load,reps,source:'today'};
    const link=previousActuals?.backoffs?.[row.identity?.slotId];
    const top=link?Math.max(0,...rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.identity?.slotId===link.slotId&&
        r.actual?.unit===t.unit&&r.actual.load>0).map(r=>r.actual.load)):0;
    if(top>0&&Number.isInteger(link.permille)&&link.permille>0&&link.permille<1000){
        const load=fit(top*link.permille/1000,t.unit,stock);
        if(load>0)return {load,reps,source:'top_set'};
    }
    const last=previousActuals?.byRowId?.[row.id]?.actual;
    if(last&&last.unit===t.unit&&Number.isFinite(last.load))return {load:lighter(last,reps,t.rir,stock),reps,source:'last_time'};
    return {load:null,reps,source:null};
}
