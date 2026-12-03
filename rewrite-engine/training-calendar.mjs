import {planWeekHistory} from './continuous-history.mjs';

// Calendar dates are athlete-local civil dates, never elapsed 24h periods.
// No implicit current date/time zone; UI supplies today's local ISO date.
const fail=(reason,detail=null)=>({status:'calendar_unresolved',reason,detail});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const DAY=86400000;
export function dayNumber(date){
    if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'1900-01-01'||date>'9999-12-31')return null;
    const ms=Date.parse(date+'T00:00:00.000Z');
    return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date?ms/DAY:null;
}
export function addCalendarDays(date,days){
    const n=dayNumber(date);
    if(n===null||!int(days,-1000000,1000000))return null;
    const result=new Date((n+days)*DAY);
    if(!Number.isFinite(result.getTime()))return null;
    const iso=result.toISOString().slice(0,10);
    return dayNumber(iso)!==null?iso:null;
}
const sessionId=(planId,weekId,dayId)=>JSON.stringify([planId,weekId,dayId]);
function slots(plan){
    const out=[],ids=new Set();
    for(const week of planWeekHistory(plan)){
        if(!key(week.id)||!Array.isArray(week.sessions))return null;
        for(const session of week.sessions){
            const id=sessionId(plan.id,week.id,session.dayId);
            if(!key(session.dayId)||ids.has(id))return null;
            ids.add(id);out.push({id,weekId:week.id,dayId:session.dayId,
                absoluteWeek:week.absoluteWeek,weekStatus:week.status});
        }
    }
    return out;
}
function validPatterns(patterns){
    return Array.isArray(patterns)&&patterns.length>0&&patterns.length<=30&&
        patterns.every(p=>key(p?.dayId)&&int(p.offset,0,6))&&
        new Set(patterns.map(p=>p.dayId)).size===patterns.length;
}
export function validateCalendar(plan){
    const c=plan.calendar;
    if(c===undefined)return true;
    if(!c||c.schemaVersion!==1||dayNumber(c.anchorDate)===null||
        !int(c.minimumGapDays,1,7)||!validPatterns(c.patterns)||!Array.isArray(c.entries))return false;
    const expected=slots(plan);
    if(!expected||expected.length!==c.entries.length)return false;
    let previous=null;
    for(const [i,e] of c.entries.entries()){
        const x=expected[i],n=dayNumber(e?.date);
        if(!e||e.id!==x.id||e.weekId!==x.weekId||e.dayId!==x.dayId||
            e.absoluteWeek!==x.absoluteWeek||n===null||!['planned','skipped','issued','completed'].includes(e.status)||
            (e.status==='skipped'&&(!key(e.skipReason)||dayNumber(e.resolvedOn)===null))||
            (['issued','completed'].includes(e.status)&&!key(e.workoutId))||
            (x.weekStatus==='completed'&&!['completed','skipped'].includes(e.status))||
            (x.weekStatus==='planned'&&['issued','completed'].includes(e.status)))return false;
        // Skips do not impose a physical recovery interval; they still
        // retain their original scheduled date and stable identity.
        if(e.status!=='skipped'){
            if(previous!==null&&n-previous<c.minimumGapDays)return false;
            previous=n;
        }
    }
    return true;
}
export function initializeCalendar(plan,{anchorDate,patterns,minimumGapDays=1}={}){
    if(plan.calendar!==undefined||dayNumber(anchorDate)===null||!validPatterns(patterns)||
        !int(minimumGapDays,1,7))return fail('INVALID_CALENDAR_CONFIGURATION');
    const expected=slots(plan),offsets=new Map(patterns.map(p=>[p.dayId,p.offset]));
    if(!expected||expected.some(s=>s.weekStatus!=='planned'||!offsets.has(s.dayId)))
        return fail('HISTORICAL_OR_UNMAPPED_SCHEDULE_REQUIRES_MIGRATION');
    const entries=expected.map(({weekStatus,...s})=>({...s,
        date:addCalendarDays(anchorDate,7*(s.absoluteWeek-1)+offsets.get(s.dayId)),status:'planned'}));
    const calendar={schemaVersion:1,anchorDate,minimumGapDays,patterns:structuredClone(patterns),entries};
    if(!validateCalendar({...plan,calendar}))return fail('SCHEDULE_ORDER_OR_RECOVERY_CONFLICT');
    return {status:'calendar_ready',calendar,changes:entries.map(e=>({id:e.id,from:null,to:e.date}))};
}
export function calendarToday(plan,today){
    if(!validateCalendar(plan)||!plan.calendar||dayNumber(today)===null)return fail('CALENDAR_REQUIRED');
    const entries=plan.calendar.entries;
    const outstanding=entries.filter(e=>e.status==='planned'||e.status==='issued');
    const next=outstanding[0]??null;
    const missed=outstanding.filter(e=>e.status==='planned'&&e.date<today);
    return {status:'calendar_ready',today,
        next:next?structuredClone(next):null,
        due:outstanding.filter(e=>e.date===today).map(e=>structuredClone(e)),
        missed:missed.map(e=>structuredClone(e)),
        issueEligible:!!next&&next.status==='planned'&&next.date===today};
}
export function changeCalendar(plan,request){
    if(!validateCalendar(plan)||!plan.calendar||dayNumber(request?.today)===null)
        return fail('INVALID_CALENDAR_CHANGE');
    const calendar=structuredClone(plan.calendar),entries=calendar.entries;
    const i=entries.findIndex(e=>e.id===request.sessionId),entry=entries[i];
    if(!entry||entry.status!=='planned')return fail('SESSION_NOT_EDITABLE');
    const week=plan.weeks.find(w=>w.id===entry.weekId);
    if(!week||week.status!=='planned')return fail('WEEK_LOCKED');
    if(request.action==='skip'){
        if(!key(request.reason))return fail('SKIP_REASON_REQUIRED');
        if(entry.date>request.today)return fail('FUTURE_SKIP_REQUIRES_SEPARATE_REVIEW');
        entry.status='skipped';entry.skipReason=request.reason;entry.resolvedOn=request.today;
        return {status:'calendar_ready',calendar,changes:[{id:entry.id,from:entry.date,to:entry.date,
            status:'skipped'}]};
    }
    if(!['move_session','shift_remaining'].includes(request.action)||dayNumber(request.date)===null||
        request.date<request.today)return fail('INVALID_RESCHEDULE_DATE');
    const delta=dayNumber(request.date)-dayNumber(entry.date);
    const affected=request.action==='move_session'?[entry]:entries.slice(i).filter(e=>e.status!=='skipped');
    if(affected.some(e=>e.status!=='planned'||plan.weeks.find(w=>w.id===e.weekId)?.status!=='planned'))
        return fail('RESCHEDULE_WOULD_TOUCH_LOCKED_WORK');
    const changes=[];
    for(const e of affected){
        const date=addCalendarDays(e.date,delta);
        if(!date||date<request.today)return fail('RESCHEDULE_OUTSIDE_ALLOWED_DATES');
        if(date!==e.date)changes.push({id:e.id,from:e.date,to:date});
        e.date=date;
    }
    if(!validateCalendar({...plan,calendar}))return fail('SCHEDULE_ORDER_OR_RECOVERY_CONFLICT');
    return {status:'calendar_ready',calendar,changes};
}
// Renewal retains every date and historical identity. New blocks use
// the existing day offsets and shift as a whole to preserve spacing.
export function extendCalendar(previous,next){
    if(previous.calendar===undefined)return {status:'calendar_ready',calendar:undefined,changes:[]};
    if(!validateCalendar(previous))return fail('INVALID_PREDECESSOR_CALENDAR');
    const calendar=structuredClone(previous.calendar),old=calendar.entries;
    const expected=slots(next),offsets=new Map(calendar.patterns.map(p=>[p.dayId,p.offset]));
    if(!expected||expected.length<old.length||old.some((e,i)=>e.id!==expected[i].id))
        return fail('CALENDAR_HISTORY_CHANGED');
    const extra=expected.slice(old.length);
    if(extra.some(s=>!offsets.has(s.dayId)||s.weekStatus!=='planned'))return fail('NEW_SPLIT_REQUIRES_CALENDAR_REVIEW');
    const last=old.filter(e=>e.status!=='skipped').at(-1);
    // Maintain accumulated delay relative to the original weekly template.
    const originalLast=last?addCalendarDays(calendar.anchorDate,7*(last.absoluteWeek-1)+offsets.get(last.dayId)):null;
    if(last&&!originalLast)return fail('PREDECESSOR_CALENDAR_OFFSET_REQUIRED');
    const delay=last?Math.max(0,dayNumber(last.date)-dayNumber(originalLast)):0;
    const added=extra.map(({weekStatus,...s})=>({...s,
        date:addCalendarDays(calendar.anchorDate,7*(s.absoluteWeek-1)+offsets.get(s.dayId)+delay),status:'planned'}));
    calendar.entries.push(...added);
    if(!validateCalendar({...next,calendar}))return fail('RENEWAL_CALENDAR_CONFLICT');
    return {status:'calendar_ready',calendar,changes:added.map(e=>({id:e.id,from:null,to:e.date}))};
}
