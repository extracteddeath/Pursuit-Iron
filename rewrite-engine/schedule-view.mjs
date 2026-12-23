// The program's schedule for a native host, as plain values, and the calendar
// request each choice stands for. The calendar rules stay with
// training-calendar and the reviewed calendar operation.
import {dayNumber,addCalendarDays} from './training-calendar.mjs';
import {sessionTitle} from './today-view.mjs';

const weekday=date=>((dayNumber(date)+3)%7+7)%7; // 0 is Monday
const dayIds=plan=>[...new Set(plan.calendar.entries.map(e=>e.dayId))];

// An offset counts from the anchor date, which can be any weekday.
const onDay=(pc,id)=>{const p=pc.patterns.find(x=>x.dayId===id);return p?(weekday(pc.anchorDate)+p.offset)%7:null;};

// upcoming holds the sessions still to do, in order; a missed one is overdue.
export function scheduleView(screen,limit=8){
    const v=screen?.view,plan=v?.plan,cal=v?.calendar;
    if(screen?.status!=='training_screen_ready'||!plan?.calendar||!cal)return {status:'schedule_unavailable',planId:null};
    const pc=plan.calendar,fixed=pc.mode==='strict',missed=new Set((cal.missed??[]).map(e=>e.id));
    const title=e=>sessionTitle(plan.weeks.find(w=>w.id===e.weekId)?.sessions?.find(s=>s.dayId===e.dayId));
    const row=e=>({id:e.id,title:title(e),week:e.absoluteWeek,date:e.date??null,missed:missed.has(e.id)});
    return {status:'schedule_ready',planId:plan.id,fixed,today:cal.today,canStart:!!v.canStart,
        days:dayIds(plan).map(id=>({title:title(pc.entries.find(e=>e.dayId===id)),weekday:fixed?onDay(pc,id):null})),
        upcoming:pc.entries.filter(e=>e.status==='planned').slice(0,limit).map(row),
        skipped:pc.entries.filter(e=>e.status==='skipped').slice(-5).map(row)};
}

// choice.action: weekdays {weekdays:[0..6]}, any_day, move {sessionId,date,rest},
// skip {sessionId} or restore {sessionId}. Null when it isn't one of these.
export function scheduleRequest(screen,choice={}){
    const plan=screen?.view?.plan,today=screen?.view?.calendar?.today;
    if(!plan?.calendar||!today)return null;
    const {action,sessionId}=choice;
    if(action==='any_day')return {action:'set_mode',mode:'flexible'};
    if(action==='weekdays'){
        const ids=dayIds(plan),days=[...new Set(choice.weekdays??[])].filter(d=>Number.isInteger(d)&&d>=0&&d<=6).sort((a,b)=>a-b);
        if(days.length!==ids.length)return null;
        // The next workout goes on the first chosen day from today on, the rest
        // follow in order. A week already under way keeps its workouts' places.
        const now=weekday(today),next=plan.calendar.entries.find(e=>e.status==='planned');
        if(next?.dayId===ids[0]){
            const ahead=days.map(d=>(d-now+7)%7).sort((a,b)=>a-b);
            return {action:'set_mode',mode:'strict',anchorDate:addCalendarDays(today,ahead[0]),patterns:ids.map((dayId,i)=>({dayId,offset:ahead[i]-ahead[0]}))};
        }
        const monday=addCalendarDays(today,-now),anchorDate=days[0]>=now?monday:addCalendarDays(monday,7);
        return {action:'set_mode',mode:'strict',anchorDate,patterns:ids.map((dayId,i)=>({dayId,offset:days[i]}))};
    }
    if(typeof sessionId!=='string')return null;
    if(action==='move')return {action:choice.rest===true?'shift_remaining':'move_session',sessionId,date:choice.date};
    if(action==='skip')return {action:'skip',sessionId,reason:'Skipped from schedule'};
    if(action==='restore')return {action:'restore_skipped',sessionId,...(plan.calendar.mode==='strict'?{date:today}:{})};
    return null;
}
