import {dayNumber,scheduleMode,validateCalendar} from './training-calendar.mjs';
import {planWeekHistory,validatePlanHistory} from './continuous-history.mjs';
import {validStrengthCurve} from './strength-intensity-curve.mjs';
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=(reason,detail=null)=>({status:'peak_event_unresolved',reason,detail});
const curve=e=>e.prescription?.strengthScheme?.curve??e.prescription?.straightCurve;
const primary=e=>e.prescription?.role==='primary_strength';
function peakBlock(plan,id){
    return planWeekHistory(plan).filter(w=>w.blockId===id&&w.phase==='peak');
}
export function validPeakEvent(plan,event=plan.peakEvent){
    if(event===undefined)return true;
    if(!event||event.policyVersion!=='peak-event-v1'||!key(event.blockId)||
        dayNumber(event.date)===null||!['competition','strength_test','training_goal'].includes(event.kind)||
        !Array.isArray(event.exerciseIds)||!int(event.exerciseIds.length,1,6)||
        event.exerciseIds.some(x=>!key(x))||new Set(event.exerciseIds).size!==event.exerciseIds.length||
        !int(event.minimumRestDays,1,7))return false;
    const weeks=peakBlock(plan,event.blockId);
    if(weeks.length<2)return false;
    const last=weeks.at(-1),previous=weeks.at(-2);
    return event.exerciseIds.every(id=>[previous,last].every(w=>w.sessions.some(s=>s.exercises.some(e=>
        e.exerciseId===id&&primary(e)&&validStrengthCurve(curve(e),w.phase)&&
        curve(e).blockId===w.blockId&&curve(e).week===w.weekInBlock&&curve(e).weeks===weeks.length&&
        (w===last?curve(e).stage==='taper':curve(e).stage!=='taper')))));
}
// Event configuration is metadata only. Flexible scheduling is not
// converted to strict scheduling; dates in a forecast are not promises.
export function configurePeakEvent(plan,request){
    if(!validatePlanHistory(plan)||!validateCalendar(plan)||dayNumber(request?.today)===null)
        return fail('INVALID_PEAK_EVENT_REQUEST');
    if(request.action==='clear')return {status:'peak_event_ready',event:null};
    if(request.action!=='set'||dayNumber(request.date)===null||request.date<request.today)
        return fail('FUTURE_PEAK_EVENT_DATE_REQUIRED');
    const event={policyVersion:'peak-event-v1',blockId:request.blockId,date:request.date,
        kind:request.kind,exerciseIds:request.exerciseIds,minimumRestDays:request.minimumRestDays??2};
    if(!validPeakEvent(plan,event)||!peakBlock(plan,event.blockId).some(w=>w.status==='planned'))
        return fail('COMPATIBLE_UNFINISHED_PEAK_BLOCK_REQUIRED');
    return {status:'peak_event_ready',event:structuredClone(event)};
}
export function reviewPeakEvent({plan,today,forecast=[]}={}){
    if(!validatePlanHistory(plan)||!validateCalendar(plan)||!plan.calendar||
        !plan.peakEvent||!validPeakEvent(plan)||dayNumber(today)===null||
        !Array.isArray(forecast)||forecast.length>624)return fail('INVALID_PEAK_EVENT_REVIEW');
    const event=plan.peakEvent,deadline=dayNumber(event.date),now=dayNumber(today);
    const weeks=peakBlock(plan,event.blockId),last=weeks.at(-1);
    const weekIds=new Set(weeks.map(w=>w.id));
    const entries=plan.calendar.entries.filter(e=>weekIds.has(e.weekId));
    const pending=plan.calendar.entries.filter(e=>e.status==='planned');
    const dates=new Map();
    if(forecast.length&&scheduleMode(plan.calendar)!=='flexible')return fail('STRICT_EVENT_USES_CALENDAR');
    for(const f of forecast){
        if(!pending.some(e=>e.id===f?.sessionId)||dates.has(f.sessionId)||
            dayNumber(f.date)===null||f.date<today)return fail('INVALID_EVENT_FORECAST');
        dates.set(f.sessionId,f.date);
    }
    const dateOf=e=>e.status==='completed'?e.completedOn??e.date:e.status==='issued'?e.startedOn??e.date:
        e.status==='planned'?e.date??dates.get(e.id)??null:null;
    const active=plan.calendar.entries.filter(e=>e.status!=='skipped');
    const known=active.map(e=>({entry:e,date:dateOf(e)})).filter(x=>x.date!==null);
    if(known.some(x=>dayNumber(x.date)===null)||known.some((x,i)=>i&&x.date<known[i-1].date))
        return fail('EVENT_FORECAST_CHRONOLOGY');
    const conflicts=[],lifts=[];
    const add=(kind,extra={})=>conflicts.push({kind,...extra});
    if(now>deadline)add('EVENT_DATE_PASSED');
    const cutoff=deadline-event.minimumRestDays;
    const preceding=active.slice(0,active.findLastIndex(e=>weekIds.has(e.weekId))+1);
    const undated=preceding.filter(e=>e.status==='planned'&&!dateOf(e));
    if(undated.length)add('FLEXIBLE_FORECAST_INCOMPLETE',{count:undated.length});
    for(const e of preceding){
        const d=dateOf(e);
        if(d&&dayNumber(d)>cutoff)add('TRAINING_INSIDE_REST_WINDOW',{sessionId:e.id,date:d});
        if(e.status==='planned'&&d&&d<today)add('PAST_PLANNED_SESSION',{sessionId:e.id,date:d});
    }
    for(const exerciseId of event.exerciseIds){
        const rows=entries.flatMap(e=>{
            const w=weeks.find(w=>w.id===e.weekId),s=w.sessions.find(s=>s.dayId===e.dayId);
            return s.exercises.filter(x=>x.exerciseId===exerciseId&&primary(x)&&validStrengthCurve(curve(x),w.phase))
                .map(x=>({sessionId:e.id,weekId:w.id,slotId:x.slotId,status:e.status,date:dateOf(e),
                    stage:curve(x).stage}));
        });
        const productive=rows.filter(x=>x.stage!=='taper'&&x.status!=='skipped').at(-1);
        const taper=rows.filter(x=>x.weekId===last.id&&x.stage==='taper'&&x.status!=='skipped').at(-1);
        if(!productive||!taper)add('REQUIRED_PEAK_EXPOSURE_SKIPPED',{exerciseId});
        if(taper?.date&&deadline-dayNumber(taper.date)>7)add('TAPER_FINISH_TOO_EARLY',{exerciseId,date:taper.date});
        if(productive?.date&&deadline-dayNumber(productive.date)>14)add('PRODUCTIVE_PEAK_TOO_EARLY',{exerciseId,date:productive.date});
        lifts.push({exerciseId,productive:productive??null,taper:taper??null});
    }
    const complete=entries.every(e=>e.status==='completed')&&preceding.every(e=>e.status==='completed'||e.status==='skipped');
    const state=conflicts.length?'review_required':complete?'planned_peak_completed':'forecast_aligned';
    return {status:'peak_event_review',policyVersion:'peak-event-v1',planId:plan.id,planRevision:plan.revision,
        today,event:structuredClone(event),mode:scheduleMode(plan.calendar),daysUntilEvent:deadline-now,
        remainingPeakSessions:entries.filter(e=>e.status==='planned'||e.status==='issued').length,
        forecast:structuredClone(forecast),lifts,conflicts,state,mayAutoApply:false,
        testAutomaticallyAuthorized:false};
}
