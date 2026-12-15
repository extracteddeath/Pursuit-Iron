import {restoreWorkout} from './session-runtime.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';
import {loadHundredths,loadAtOrBelow,resolveLoadInventory} from './load-inventory.mjs';
import {nonComparable} from './load-transition.mjs';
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
    return event.exerciseIds.every(id=>[previous,last].every(w=>eligiblePeakRows(w,last,weeks.length,id).length>0));
}
function eligiblePeakRows(w,last,count,id){
    return w.sessions.flatMap(s=>s.exercises.filter(e=>
        e.exerciseId===id&&primary(e)&&validStrengthCurve(curve(e),w.phase)&&
        curve(e).blockId===w.blockId&&curve(e).week===w.weekInBlock&&curve(e).weeks===count&&
        (w===last?curve(e).stage==='taper':curve(e).stage!=='taper')));
}
function exactPeakEventSlots(plan,event){
    const weeks=peakBlock(plan,event.blockId),last=weeks.at(-1),previous=weeks.at(-2);
    // New event approval needs a matching productive and taper slot.
    // Keep the historical schema validator compatible with previously
    // persisted metadata; the forecast flags any unmatched lift instead
    // of making a previously saved workspace unreadable.
    return event.exerciseIds.every(id=>eligiblePeakRows(last,last,weeks.length,id).some(t=>
        eligiblePeakRows(previous,last,weeks.length,id).some(p=>p.slotId===t.slotId)));
}
// Enumerate only lifts the existing exact event validator supports. A
// picker does not confer authorization to change a plan or start a test.
export function peakEventChoices(plan,today){
    if(!validatePlanHistory(plan)||!validateCalendar(plan)||dayNumber(today)===null||plan.customCatalogSnapshots)return [];
    const blocks=[...new Set(plan.weeks.filter(w=>w.phase==='peak'&&w.status==='planned').map(w=>w.blockId))];
    return blocks.flatMap(blockId=>{
        const weeks=peakBlock(plan,blockId);
        const exerciseIds=[...new Set(weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(primary).map(e=>e.exerciseId))))].filter(id=>
            configurePeakEvent(plan,{action:'set',today,date:today,kind:'strength_test',blockId,exerciseIds:[id],minimumRestDays:2}).status==='peak_event_ready');
        return exerciseIds.length?[{blockId,firstWeek:weeks[0].absoluteWeek,lastWeek:weeks.at(-1).absoluteWeek,exerciseIds}]:[];
    });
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
    if(!validPeakEvent(plan,event)||!exactPeakEventSlots(plan,event)||!peakBlock(plan,event.blockId).some(w=>w.status==='planned'))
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
    // Even without a forecast, remaining undated workouts cannot fit a
    // rest window whose cutoff is already before today. Do not invent
    // session dates or claim that moving the event is authorized.
    if(undated.length&&now>cutoff)add('TRAINING_INSIDE_REST_WINDOW',{
        count:undated.length,earliestPossibleDate:today,undated:true});
    for(const e of preceding){
        const d=dateOf(e);
        if(d&&dayNumber(d)>cutoff)add('TRAINING_INSIDE_REST_WINDOW',{sessionId:e.id,date:d});
        if(e.status==='planned'&&d&&d<today)add('PAST_PLANNED_SESSION',{sessionId:e.id,date:d});
    }
    for(const exerciseId of event.exerciseIds){
        const rows=entries.flatMap(e=>{
            const w=weeks.find(w=>w.id===e.weekId),s=w.sessions.find(s=>s.dayId===e.dayId);
            const eligible=new Set(eligiblePeakRows(w,last,weeks.length,exerciseId));
            return s.exercises.filter(x=>eligible.has(x))
                .map(x=>({sessionId:e.id,weekId:w.id,slotId:x.slotId,status:e.status,date:dateOf(e),
                    stage:curve(x).stage}));
        });
        // The final productive week and taper must both survive on the
        // same exact slot. A skipped final productive exposure cannot
        // borrow an earlier week's different intensity as its baseline.
        const penultimate=weeks.at(-2);
        const productiveRows=rows.filter(x=>x.weekId===penultimate.id&&x.stage!=='taper'&&x.status!=='skipped');
        const taper=rows.filter(x=>x.weekId===last.id&&x.stage==='taper'&&x.status!=='skipped'&&
            productiveRows.some(p=>p.slotId===x.slotId)).at(-1);
        const productive=taper?productiveRows.filter(x=>x.slotId===taper.slotId).at(-1):null;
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

// An optional submaximal test preview, never an issued workout or a
// predicted maximum. Competition attempts need a separate authority.
export function reviewEventStrengthTest({plan,today,asOf,finishedWorkouts,identity,inventory}={}){
    const schedule=reviewPeakEvent({plan,today});
    if(schedule.status!=='peak_event_review'||schedule.state!=='planned_peak_completed'||
        schedule.event.kind!=='strength_test'||today!==schedule.event.date)
        return fail('COMPLETED_ALIGNED_TEST_EVENT_REQUIRED');
    if(!int(asOf,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(finishedWorkouts)||finishedWorkouts.length>20000||
        !['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>key(identity?.[k])))
        return fail('INVALID_EVENT_TEST_CONTEXT');
    const stock=resolveLoadInventory(inventory);
    if(stock.status!=='inventory_ready')return fail(stock.reason);
    const lift=schedule.lifts.find(l=>l.exerciseId===identity.exerciseId);
    if(!lift||lift.productive?.slotId!==identity.slotId||lift.taper?.slotId!==identity.slotId)
        return fail('EXACT_TEST_LIFT_REQUIRED');
    if(finishedWorkouts.some(w=>!key(w?.workoutId)||!int(w.finishedAt,1,asOf))||
        new Set(finishedWorkouts.map(w=>w.workoutId)).size!==finishedWorkouts.length)
        return fail('AMBIGUOUS_EVENT_TEST_HISTORY');
    const snapshots=new Map(finishedWorkouts.map(w=>[w.workoutId,w]));
    const observed=[];
    for(const entry of [lift.productive,lift.taper]){
        const scheduled=plan.calendar.entries.find(e=>e.id===entry.sessionId);
        const snap=snapshots.get(scheduled?.workoutId);
        const replay=restoreWorkout(snap);
        if(replay.status!=='session_ready'||replay.state.status!=='finished'||
            replay.state.finishedAt!==snap.finishedAt||replay.state.issuance.planId!==plan.id||
            replay.state.issuance.weekId!==scheduled.weekId||replay.state.issuance.dayId!==scheduled.dayId||
            replay.state.issuance.shortSession||replay.state.issuance.temporarySession)
            return fail('EXACT_PEAK_WORKOUT_REPLAY_REQUIRED',entry.sessionId);
        const work=replay.state.rows.filter(r=>r.kind==='working'&&r.identity.slotId===identity.slotId);
        const planned=planWeekHistory(plan).find(w=>w.id===scheduled.weekId)?.sessions
            .find(s=>s.dayId===scheduled.dayId)?.exercises.find(e=>e.slotId===identity.slotId);
        if(!planned||work.length!==planned.sets||!work.length||work.some(r=>r.status!=='performed'||
            !Object.keys(identity).every(k=>r.identity[k]===identity[k])||r.actual.unit!==stock.unit||
            r.target.owner!=='prescription'||nonComparable(r.actual)||r.actual.load!==r.issuedTarget.load||
            r.actual.reps<r.issuedTarget.reps||r.actual.rir===null||r.actual.rir<r.issuedTarget.rir))
            return fail('SUCCESSFUL_COMPARABLE_PEAK_WORK_REQUIRED',entry.sessionId);
        const top=work.find(r=>r.position===1).actual,estimate=estimateStrengthNumerator(top);
        // Taper may deliberately use high reserve; do not extrapolate it.
        if(entry===lift.productive&&estimate===null)return fail('RELIABLE_PEAK_EFFORT_REQUIRED');
        observed.push({workoutId:snap.workoutId,finishedAt:snap.finishedAt,load:top.load,
            reps:top.reps,rir:top.rir,estimate});
    }
    const [productive,taper]=observed;
    if(productive.finishedAt>=taper.finishedAt||asOf-taper.finishedAt<plan.peakEvent.minimumRestDays*86400000)
        return fail('EVENT_TEST_REST_WINDOW_INCOMPLETE');
    if(finishedWorkouts.some(w=>w.finishedAt>asOf-plan.peakEvent.minimumRestDays*86400000))
        return fail('RECENT_TRAINING_REQUIRES_TEST_REVIEW');
    const ceiling=Math.min(loadHundredths(productive.load),Math.floor(productive.estimate/33));
    const load=loadAtOrBelow(stock.loads,ceiling);
    if(load===null||load<=0||load*100<loadHundredths(productive.load)*90)
        return fail('TEST_LOAD_STOCK_REVIEW_REQUIRED');
    return {status:'event_strength_test_review',policyVersion:'event-test-v1',planId:plan.id,
        planRevision:plan.revision,event:structuredClone(plan.peakEvent),asOf,identity:structuredClone(identity),
        referenceWorkouts:observed,priorEstimated1RM:productive.estimate/3000,
        target:{load:load/100,unit:stock.unit,reps:1,rir:2},
        mayAutoApply:false,testAutomaticallyAuthorized:false,
        reason:'OPTIONAL_SUBMAXIMAL_SINGLE_REVIEW'};
}
