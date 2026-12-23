// Read-only weekly volume comparison. Calendar dates are athlete-local
// civil days; actuals come from replayed completed history, not plan weeks.
import {dayNumber,addCalendarDays,scheduleMode} from './training-calendar.mjs';
import {planWeekHistory} from './continuous-history.mjs';
const monday=d=>{const n=dayNumber(d);return n===null?null:addCalendarDays(d,-(((n+3)%7+7)%7));};
export function volumeWindow(today,weeks=8){
    const end=monday(today);
    if(!end||!Number.isSafeInteger(weeks)||weeks<1||weeks>52)return null;
    const from=addCalendarDays(end,-7*(weeks-1));
    return from?{from,to:today,weeks:Array.from({length:weeks},(_,i)=>addCalendarDays(from,i*7))}:null;
}
const unresolved=reason=>({status:'weekly_volume_unavailable',reason,rows:[]});
export function weeklyVolume({today,plan=null,history,weeks=8}={}){
    const window=volumeWindow(today,weeks);
    if(!window||history?.status!=='training_history_ready'||history.hasMore!==false||!Array.isArray(history.workouts))
        return unresolved('COMPLETE_DATED_HISTORY_REQUIRED');
    const rows=new Map(window.weeks.map(date=>[date,{date,actual:0,allActual:0,extraActual:0,planned:null,skippedPlanned:0,scheduledSessions:0,completedSessions:0}]));
    const seen=new Set();
    for(const w of history.workouts){
        if(!w.workoutId||seen.has(w.workoutId)||dayNumber(w.completedDate)===null||!Array.isArray(w.rows))return unresolved('INVALID_REPLAYED_HISTORY');
        seen.add(w.workoutId);
        if(w.completedDate<window.from||w.completedDate>window.to)continue;
        const row=rows.get(monday(w.completedDate));
        if(!row)continue;
        const n=w.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual).length;
        row.allActual+=n;
        if(!plan||(!w.freestyle&&w.planId===plan.id)){row.actual+=n;row.completedSessions++;}
        else row.extraActual+=n;
    }
    const entries=plan?.calendar?.entries;
    const dated=Array.isArray(entries)?entries.filter(e=>dayNumber(e.date)!==null):[];
    // A flexible plan's calendar has no future civil target. Never infer
    // one from its template, or extrapolate outside a dated plan's horizon.
    if(plan&&scheduleMode(plan.calendar)==='strict'&&dated.length){
        const weeksById=new Map(planWeekHistory(plan).map(w=>[w.id,w]));
        const dates=dated.map(e=>e.date).sort(),first=monday(dates[0]),last=monday(dates.at(-1));
        for(const row of rows.values())if(row.date>=first&&row.date<=last)row.planned=0;
        const sessionIds=new Set();
        for(const e of dated){
            const id=JSON.stringify([e.weekId,e.dayId]);
            if(sessionIds.has(id))return unresolved('DUPLICATE_CALENDAR_SESSION');
            sessionIds.add(id);
            const row=rows.get(monday(e.date));if(!row)continue;
            const session=weeksById.get(e.weekId)?.sessions?.find(s=>s.dayId===e.dayId);
            if(!session||!Array.isArray(session.exercises)||session.exercises.some(x=>!Number.isSafeInteger(x.sets)||x.sets<0))
                return unresolved('EXACT_CALENDAR_DOSE_REQUIRED');
            const sets=session.exercises.reduce((n,x)=>n+x.sets,0);
            row.planned+=sets;row.scheduledSessions++;
            if(e.status==='skipped')row.skippedPlanned+=sets;
        }
    }
    return {status:'weekly_volume_ready',scope:plan?'selected_program':'all_recorded',planId:plan?.id??null,
        window:{from:window.from,to:window.to},rows:[...rows.values()]};
}

// One read for both apps (web Progress, shared-host weeklyVolume): the finished
// workouts of the last eight weeks against the plan, on one workspace revision.
import {readCompleteScopedHistory} from './discovery-trends.mjs';
export async function readWeeklyVolume(session,{workspaceRevision,screen,today=null,isCurrent=()=>true}){
    const day=today??screen?.view?.calendar?.today;
    const win=volumeWindow(day);
    if(!win)return {status:'weekly_volume_unavailable',reason:'INVALID_VOLUME_WINDOW'};
    const filter={from:win.from,to:win.to};
    const history=await readCompleteScopedHistory((offset,limit)=>session.readHistory({workspaceRevision,offset,limit,filter}),{isCurrent,workspaceRevision,filter});
    if(history.status!=='training_history_ready')return history;
    return {...weeklyVolume({today:day,plan:screen?.view?.plan??null,history}),workspaceRevision,today:day,workouts:history.workouts};
}
