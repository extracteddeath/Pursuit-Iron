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
export const scheduleMode=calendar=>calendar?.mode??(calendar?'strict':'flexible');
export function validateCalendar(plan){
    const c=plan.calendar;
    if(c===undefined)return true;
    const mode=scheduleMode(c);
    if(!c||c.schemaVersion!==1||!['flexible','strict'].includes(mode)||
        !int(c.minimumGapDays,1,7)||!Array.isArray(c.entries)||
        (mode==='strict'&&(dayNumber(c.anchorDate)===null||!validPatterns(c.patterns)))||
        (mode==='flexible'&&(c.anchorDate!==null||!Array.isArray(c.patterns)||c.patterns.length!==0)))return false;
    const expected=slots(plan);
    if(!expected||expected.length!==c.entries.length)return false;
    let previous=null;
    for(const [i,e] of c.entries.entries()){
        const x=expected[i],n=dayNumber(e?.date);
        if(!e||e.id!==x.id||e.weekId!==x.weekId||e.dayId!==x.dayId||
            e.absoluteWeek!==x.absoluteWeek||!['planned','skipped','issued','completed'].includes(e.status)||
            (e.status==='planned'&&(mode==='flexible'?e.date!==null:n===null))||
            (['issued','completed'].includes(e.status)&&n===null)||
            (e.status==='skipped'&&e.date!==null&&n===null)||
            (e.status==='skipped'&&(!key(e.skipReason)||dayNumber(e.resolvedOn)===null))||
            (e.recoveredSkips!==undefined&&(!Array.isArray(e.recoveredSkips)||!int(e.recoveredSkips.length,1,32)||
                e.recoveredSkips.some((h,j)=>!h||!key(h.skipReason)||dayNumber(h.resolvedOn)===null||
                    dayNumber(h.reopenedOn)===null||h.reopenedOn<h.resolvedOn||
                    (h.date!==null&&(dayNumber(h.date)===null||h.date>h.resolvedOn))||
                    (j>0&&h.resolvedOn<e.recoveredSkips[j-1].reopenedOn))))||
            (['issued','completed'].includes(e.status)&&!key(e.workoutId))||
            (x.weekStatus==='completed'&&!['completed','skipped'].includes(e.status))||
            (x.weekStatus==='planned'&&['issued','completed'].includes(e.status)))return false;
        // Skips do not impose a physical recovery interval; they still
        // retain their original scheduled date and stable identity.
        if(e.status!=='skipped'&&n!==null){
            if(previous!==null&&(n<previous||
                (mode==='strict'&&e.status==='planned'&&n-previous<c.minimumGapDays)))return false;
            previous=n;
        }
    }
    return true;
}
export function initializeCalendar(plan,{anchorDate,patterns,minimumGapDays=1,mode=patterns!==undefined?'strict':'flexible'}={}){
    if(plan.calendar!==undefined||!['strict','flexible'].includes(mode)||
        !int(minimumGapDays,1,7)||(mode==='strict'&&(dayNumber(anchorDate)===null||!validPatterns(patterns))))
        return fail('INVALID_CALENDAR_CONFIGURATION');
    const expected=slots(plan),offsets=new Map((mode==='strict'?patterns:[]).map(p=>[p.dayId,p.offset]));
    if(!expected||expected.some(s=>s.weekStatus!=='planned'||(mode==='strict'&&!offsets.has(s.dayId))))
        return fail('HISTORICAL_OR_UNMAPPED_SCHEDULE_REQUIRES_MIGRATION');
    const entries=expected.map(({weekStatus,...s})=>({...s,
        date:mode==='strict'?addCalendarDays(anchorDate,7*(s.absoluteWeek-1)+offsets.get(s.dayId)):null,status:'planned'}));
    const calendar={schemaVersion:1,mode,anchorDate:mode==='strict'?anchorDate:null,minimumGapDays,
        patterns:mode==='strict'?structuredClone(patterns):[],entries};
    if(!validateCalendar({...plan,calendar}))return fail('SCHEDULE_ORDER_OR_RECOVERY_CONFLICT');
    return {status:'calendar_ready',calendar,changes:entries.map(e=>({id:e.id,from:null,to:e.date}))};
}
export function calendarToday(plan,today){
    if(!validateCalendar(plan)||!plan.calendar||dayNumber(today)===null)return fail('CALENDAR_REQUIRED');
    const entries=plan.calendar.entries;
    const outstanding=entries.filter(e=>e.status==='planned'||e.status==='issued');
    const next=outstanding[0]??null;
    const mode=scheduleMode(plan.calendar),strict=mode==='strict';
    const missed=strict?outstanding.filter(e=>e.status==='planned'&&e.date<today):[];
    const previous=entries.filter(e=>e.status==='completed').at(-1);
    const gap=previous?dayNumber(today)-dayNumber(previous.completedOn??previous.date):null;
    return {status:'calendar_ready',today,mode,
        recoveryAdvisory:!strict&&gap!==null&&gap<plan.calendar.minimumGapDays?
            {reason:'SHORT_RECOVERY_INTERVAL',daysSincePrevious:gap,preferredGapDays:plan.calendar.minimumGapDays}:null,
        next:next?structuredClone(next):null,
        due:strict?outstanding.filter(e=>e.date===today).map(e=>structuredClone(e)):[],
        missed:missed.map(e=>structuredClone(e)),
        issueEligible:!!next&&next.status==='planned'&&(!next.recoveredSkips?.length||today>=next.recoveredSkips.at(-1).reopenedOn)&&
            (strict?next.date===today:gap===null||gap>=0)};
}
export function changeCalendar(plan,request){
    if(!validateCalendar(plan)||!plan.calendar||dayNumber(request?.today)===null)
        return fail('INVALID_CALENDAR_CHANGE');
    const calendar=structuredClone(plan.calendar),entries=calendar.entries;
    if(request.action==='set_mode')return switchCalendarMode(plan,request);
    if(request.action==='redistribute_available')return redistributeAvailableSessions(plan,request);
    const strict=scheduleMode(calendar)==='strict';
    const i=entries.findIndex(e=>e.id===request.sessionId),entry=entries[i];
    if(request.action==='restore_skipped')return restoreSkippedSession(plan,request);
    if(!entry||entry.status!=='planned')return fail('SESSION_NOT_EDITABLE');
    const week=plan.weeks.find(w=>w.id===entry.weekId);
    if(!week||week.status==='completed'||entries.some(e=>e.weekId===week.id&&e.status==='issued'))return fail('WEEK_LOCKED');
    if(request.action==='skip'){
        if(entry.recoveredSkips?.at(-1)?.reopenedOn>request.today)return fail('SKIP_BEFORE_REOPEN_DATE');
        if(!key(request.reason))return fail('SKIP_REASON_REQUIRED');
        if(strict&&entry.date>request.today)return fail('FUTURE_SKIP_REQUIRES_SEPARATE_REVIEW');
        if(!strict&&entries.find(e=>['planned','issued'].includes(e.status))?.id!==entry.id)
            return fail('FLEXIBLE_SKIP_REQUIRES_NEXT_SESSION');
        entry.status='skipped';entry.skipReason=request.reason;entry.resolvedOn=request.today;
        return {status:'calendar_ready',calendar,changes:[{id:entry.id,from:entry.date,to:entry.date,
            status:'skipped'}]};
    }
    if(!strict)return fail('FLEXIBLE_SCHEDULE_HAS_NO_DATES');
    if(!['move_session','shift_remaining'].includes(request.action)||dayNumber(request.date)===null||
        request.date<request.today)return fail('INVALID_RESCHEDULE_DATE');
    const delta=dayNumber(request.date)-dayNumber(entry.date);
    const affected=request.action==='move_session'?[entry]:entries.slice(i).filter(e=>e.status!=='skipped');
    if(affected.some(e=>e.status!=='planned'||!plan.weeks.some(w=>w.id===e.weekId&&w.status!=='completed')))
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
// Fit the remaining strict schedule into explicitly available civil dates
// within a bounded horizon. Keep the original session order and at least
// the original spacing between consecutive pending workouts. Never merge,
// duplicate, skip, or accelerate missed training. Dates outside the horizon
// remain provisional; the review distinguishes them from availability.
export function redistributeAvailableSessions(plan,request){
    const today=dayNumber(request?.today),end=dayNumber(request?.horizonEnd);
    if(!plan.calendar||!validateCalendar(plan)||scheduleMode(plan.calendar)!=='strict'||
        today===null||end===null||end<today||end-today>60||
        !Array.isArray(request.availableDates)||request.availableDates.length>61||
        new Set(request.availableDates).size!==request.availableDates.length||
        request.availableDates.some(d=>dayNumber(d)===null||dayNumber(d)<today||dayNumber(d)>end))
        return fail('INVALID_AVAILABILITY_HORIZON');
    const calendar=structuredClone(plan.calendar),entries=calendar.entries;
    if(entries.some(e=>e.status==='issued'))return fail('ISSUED_SESSION_LOCK');
    const pending=entries.filter(e=>e.status==='planned');
    if(!pending.length||pending[0].id!==request.sessionId)return fail('NEXT_PENDING_SESSION_REQUIRED');
    const first=entries.indexOf(pending[0]);
    if(entries.slice(first).some(e=>e.status==='completed'))return fail('LOCKED_HISTORY_AFTER_PENDING_SESSION');
    const last=entries.slice(0,first).findLast(e=>e.status==='completed');
    let prior=last?dayNumber(last.completedOn??last.date):null;
    if(last&&(prior===null||prior>today))return fail('INVALID_COMPLETION_CHRONOLOGY');
    const available=request.availableDates.map(dayNumber).sort((a,b)=>a-b);
    let cursor=0,previousOriginal=null,inside=0,tail=0;
    const changes=[];
    for(const e of pending){
        const original=dayNumber(e.date);
        const gap=previousOriginal===null?calendar.minimumGapDays:
            Math.max(calendar.minimumGapDays,original-previousOriginal);
        const earliest=Math.max(today,original,prior===null?today:prior+gap,
            dayNumber(e.recoveredSkips?.at(-1)?.reopenedOn)??today);
        while(cursor<available.length&&available[cursor]<earliest)cursor++;
        let chosen,availability;
        if(cursor<available.length){
            chosen=available[cursor++];availability='confirmed_by_athlete';inside++;
        }else{
            chosen=Math.max(end+1,earliest);availability='outside_reviewed_horizon';tail++;
        }
        const date=addCalendarDays(e.date,chosen-original);
        if(!date)return fail('REDISTRIBUTION_DATE_OVERFLOW');
        if(date!==e.date)changes.push({id:e.id,from:e.date,to:date,availability});
        e.date=date;prior=chosen;previousOriginal=original;
    }
    if(!validateCalendar({...plan,calendar}))return fail('REDISTRIBUTION_SCHEDULE_CONFLICT');
    return {status:'calendar_ready',calendar,changes,redistribution:{
        policyVersion:'available-dates-v1',today:request.today,horizonEnd:request.horizonEnd,
        availableDates:[...request.availableDates].sort(),confirmedSessions:inside,
        provisionalSessions:tail,sessionCount:pending.length,
        prescriptionsChanged:false,catchUpWorkAdded:false,mayAutoApply:false}};
}
// Reopen an unperformed skip, not a completed workout. This is an
// explicitly reviewed schedule correction with an append-only skip record.
// Once any later workout has been issued, require a different recovery
// strategy; never reorder actual training history.
export function restoreSkippedSession(plan,request){
    if(!plan.calendar||!validateCalendar(plan)||dayNumber(request?.today)===null)
        return fail('INVALID_SKIP_RESTORE');
    const calendar=structuredClone(plan.calendar),entries=calendar.entries;
    const i=entries.findIndex(e=>e.id===request.sessionId),e=entries[i];
    if(!e||e.status!=='skipped'||e.workoutId!==undefined||request.today<e.resolvedOn||
        !plan.weeks.some(w=>w.id===e.weekId)||entries.some(x=>x.status==='issued')||
        entries.slice(0,i).some(x=>x.status==='planned'||(x.status==='completed'&&(x.completedOn??x.date)>request.today))||
        entries.slice(i+1).some(x=>x.status==='completed'||x.status==='issued'))
        return fail('SKIP_RESTORE_REQUIRES_UNPERFORMED_TAIL');
    if((e.recoveredSkips??[]).length>=32)return fail('SKIP_RESTORE_HISTORY_LIMIT');
    const oldDate=e.date,strict=scheduleMode(calendar)==='strict';
    if(strict&&(dayNumber(request.date)===null||request.date<request.today))
        return fail('SKIP_RESTORE_DATE_REQUIRED');
    const record={date:oldDate,skipReason:e.skipReason,resolvedOn:e.resolvedOn,reopenedOn:request.today};
    e.recoveredSkips=[...(e.recoveredSkips??[]),record];e.status='planned';
    delete e.skipReason;delete e.resolvedOn;
    e.date=strict?request.date:null;
    const changes=[{id:e.id,from:oldDate,to:e.date,status:'planned',restoredSkip:record}];
    if(strict){
        // Restore at the requested date and shift future planned work
        // forward only as much as necessary, preserving existing spacing.
        const pending=entries.slice(i+1).filter(x=>x.status==='planned');
        const delta=oldDate===null?0:Math.max(0,dayNumber(e.date)-dayNumber(oldDate));
        let prior=dayNumber(e.date);
        for(const x of pending){
            const n=Math.max(dayNumber(x.date)+delta,prior+calendar.minimumGapDays,dayNumber(request.today));
            const date=addCalendarDays(x.date,n-dayNumber(x.date));
            if(!date)return fail('SKIP_RESTORE_DATE_OVERFLOW');
            if(date!==x.date)changes.push({id:x.id,from:x.date,to:date});
            x.date=date;prior=n;
        }
    }
    const next=reconcileCalendarWeeks({...plan,calendar});
    if(!validateCalendar(next))return fail('SKIP_RESTORE_SCHEDULE_CONFLICT');
    return {status:'calendar_ready',calendar,changes};
}
// Switch only future, unissued dates. History, skips, plan prescriptions,
// and session identities are immutable. A new strict anchor is the start
// of the first remaining training week, not a rewrite of the original start.
export function switchCalendarMode(plan,request){
    if(!plan.calendar||!validateCalendar(plan)||dayNumber(request?.today)===null||
        !['flexible','strict'].includes(request.mode))return fail('INVALID_SCHEDULE_MODE');
    const calendar=structuredClone(plan.calendar),mode=scheduleMode(calendar);
    if(calendar.entries.some(e=>e.status==='issued'))return fail('ISSUED_SESSION_LOCK');
    if(request.mode===mode)return {status:'calendar_ready',calendar,changes:[]};
    const pending=calendar.entries.filter(e=>e.status==='planned'),changes=[];
    if(request.mode==='flexible'){
        for(const e of pending){changes.push({id:e.id,from:e.date,to:null});e.date=null;}
        calendar.mode='flexible';calendar.anchorDate=null;calendar.patterns=[];
    }else{
        if(!pending.length||dayNumber(request.anchorDate)===null||!validPatterns(request.patterns))
            return fail('STRICT_SCHEDULE_CONFIGURATION_REQUIRED');
        const offsets=new Map(request.patterns.map(p=>[p.dayId,p.offset]));
        if(pending.some(e=>!offsets.has(e.dayId)))return fail('STRICT_SCHEDULE_PATTERN_REQUIRED');
        const firstWeek=pending[0].absoluteWeek;
        const anchor=addCalendarDays(request.anchorDate,-7*(firstWeek-1));
        if(anchor===null)return fail('STRICT_SCHEDULE_ANCHOR_UNRESOLVED');
        for(const e of pending){
            const date=addCalendarDays(anchor,7*(e.absoluteWeek-1)+offsets.get(e.dayId));
            if(!date||date<request.today)return fail('STRICT_SCHEDULE_PAST_DATE');
            changes.push({id:e.id,from:e.date,to:date});e.date=date;
        }
        calendar.mode='strict';calendar.anchorDate=anchor;calendar.patterns=structuredClone(request.patterns);
    }
    if(!validateCalendar({...plan,calendar}))return fail('SCHEDULE_ORDER_OR_RECOVERY_CONFLICT');
    return {status:'calendar_ready',calendar,changes:[{kind:'schedule_mode',from:mode,to:request.mode},...changes]};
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
    if(extra.some(s=>s.weekStatus!=='planned'))return fail('NEW_SESSIONS_MUST_BE_PLANNED');
    if(scheduleMode(calendar)==='flexible'){
        const added=extra.map(({weekStatus,...s})=>({...s,date:null,status:'planned'}));
        calendar.entries.push(...added);
        if(!validateCalendar({...next,calendar}))return fail('RENEWAL_CALENDAR_CONFLICT');
        return {status:'calendar_ready',calendar,changes:added.map(e=>({id:e.id,from:null,to:null}))};
    }
    if(extra.some(s=>!offsets.has(s.dayId)))return fail('NEW_SPLIT_REQUIRES_CALENDAR_REVIEW');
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

// Status derives from actual session resolutions, not a calendar week
// boundary. Skipped sessions never manufacture performance receipts.
export function reconcileCalendarWeeks(plan){
    const next=structuredClone(plan);
    if(!next.calendar)return next;
    for(const week of next.weeks){
        const rows=next.calendar.entries.filter(e=>e.weekId===week.id);
        if(rows.length&&rows.every(e=>e.status==='completed'||e.status==='skipped'))week.status='completed';
        else if(rows.some(e=>e.status==='issued'||e.status==='completed'))week.status='issued';
        else if(rows.some(e=>e.status==='planned'&&e.recoveredSkips?.length))week.status='planned';
    }
    return next;
}

// Read-only calendar export. All-day remains the default. A timed export
// uses an explicitly chosen floating local civil time (the importing
// calendar owns the time zone and alarm delivery), never inferred times.
export async function prepareCalendarFile(plan,options){
    const {today,horizon,stampMs,mode='all_day',time,durationMinutes,alarmMinutes}=options??{};
    if(!plan?.calendar||scheduleMode(plan.calendar)!=='strict'||!validateCalendar(plan)||dayNumber(today)===null)
        return fail('STRICT_CALENDAR_EXPORT_REQUIRED');
    if(![7,14,30].includes(horizon)||!Number.isSafeInteger(stampMs)||!Number.isFinite(new Date(stampMs).getTime())||
        !['all_day','timed'].includes(mode))return fail('INVALID_CALENDAR_EXPORT_OPTIONS');
    if(mode==='timed'&&(typeof time!=='string'||!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(time)||
        ![30,60,90,120].includes(durationMinutes)||!(alarmMinutes===null||[0,15,30,60].includes(alarmMinutes))))
        return fail('INVALID_CALENDAR_EXPORT_TIME');
    if(mode==='all_day'&&(time!==undefined||durationMinutes!==undefined||alarmMinutes!==undefined))
        return fail('ALL_DAY_EXPORT_HAS_TIMED_OPTIONS');
    const end=addCalendarDays(today,horizon-1);
    if(!end)return fail('INVALID_CALENDAR_EXPORT_OPTIONS');
    const rows=plan.calendar.entries.filter(e=>e.status==='planned'&&e.date>=today&&e.date<=end&&addCalendarDays(e.date,1)!==null);
    if(!rows.length)return fail('NO_UPCOMING_DATED_WORKOUTS');
    const dateText=date=>date.replaceAll('-',''),stamp=new Date(stampMs).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
    if(!/^\d{8}T\d{6}Z$/.test(stamp))return fail('INVALID_CALENDAR_EXPORT_OPTIONS');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Pursuit Iron//Training Calendar//EN','CALSCALE:GREGORIAN'];
    try{
        for(const row of rows){
            const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(row.id)));
            const uid=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')+'@pursuit-iron.local',uidLine='UID:'+uid;
            lines.push('BEGIN:VEVENT',uidLine.slice(0,75),' '+uidLine.slice(75),'DTSTAMP:'+stamp);
            if(mode==='all_day')lines.push('DTSTART;VALUE=DATE:'+dateText(row.date),'DTEND;VALUE=DATE:'+dateText(addCalendarDays(row.date,1)));
            else lines.push('DTSTART:'+dateText(row.date)+'T'+time.replace(':','')+'00','DURATION:PT'+durationMinutes+'M');
            lines.push('SUMMARY:Pursuit Iron workout','TRANSP:TRANSPARENT');
            if(mode==='timed'&&alarmMinutes!==null)lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Pursuit Iron workout',
                'TRIGGER:'+(alarmMinutes===0?'PT0M':'-PT'+alarmMinutes+'M'),'END:VALARM');
            lines.push('END:VEVENT');
        }
    }catch{return fail('CALENDAR_EXPORT_UNAVAILABLE');}
    lines.push('END:VCALENDAR');
    return {status:'calendar_file_ready',dates:rows.map(r=>r.date),mode,bytes:lines.join('\r\n')+'\r\n'};
}
