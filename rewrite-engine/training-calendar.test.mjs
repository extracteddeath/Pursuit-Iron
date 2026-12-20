import test from 'node:test';
import assert from 'node:assert/strict';
import {dayNumber,addCalendarDays,initializeCalendar,changeCalendar,calendarToday,extendCalendar,validateCalendar,prepareCalendarFile} from './training-calendar.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
const week=(n,status='planned',blockId='h',weekInBlock=n)=>({id:'p:week:'+n,absoluteWeek:n,blockId,
    phase:'hypertrophy_accumulation',weekInBlock,status,protectedSlotIds:[],
    sessions:['upper','lower','push'].map(dayId=>({dayId,exercises:[]}))});
const plan=()=>({id:'p',revision:1,policyVersion:'v1',preferences:{},weeks:[week(1),week(2)]});
const config={anchorDate:'2026-10-26',patterns:[{dayId:'upper',offset:0},{dayId:'lower',offset:2},{dayId:'push',offset:4}],minimumGapDays:1};
const ready=()=>{const p=plan(),r=initializeCalendar(p,config);assert.equal(r.status,'calendar_ready');return {...p,calendar:r.calendar};};
test('civil dates are validated and weekly schedule stays correct across DST, leap days and year boundaries',()=>{
    assert.equal(dayNumber('2026-02-29'),null);
    assert.equal(addCalendarDays('2028-02-28',1),'2028-02-29');
    assert.equal(addCalendarDays('2026-12-31',1),'2027-01-01');
    assert.equal(addCalendarDays('2026-10-31',2),'2026-11-02');
    const p=ready();
    assert.deepEqual(p.calendar.entries.map(e=>e.date),['2026-10-26','2026-10-28','2026-10-30','2026-11-02','2026-11-04','2026-11-06']);
    assert.equal(calendarToday(p,'2026-10-26').issueEligible,true);
    const bad=structuredClone(config);bad.patterns[1].offset=0;
    assert.equal(initializeCalendar(plan(),bad).reason,'SCHEDULE_ORDER_OR_RECOVERY_CONFLICT');
});
test('missed sessions are visible, never silently skipped or issued ahead of earlier training',()=>{
    const p=ready(),before=structuredClone(p),v=calendarToday(p,'2026-10-28');
    assert.equal(v.next.id,p.calendar.entries[0].id);
    assert.equal(v.missed.length,1);assert.equal(v.due.length,1);assert.equal(v.issueEligible,false);
    assert.deepEqual(p,before);
    const s=changeCalendar(p,{action:'skip',sessionId:v.next.id,today:'2026-10-28',reason:'athlete_missed'});
    assert.equal(s.status,'calendar_ready');
    const next={...p,calendar:s.calendar};
    assert.equal(calendarToday(next,'2026-10-28').issueEligible,true);
    assert.equal(s.calendar.entries[0].status,'skipped');
    assert.equal(s.calendar.entries[0].date,'2026-10-26');
    assert.deepEqual(next.weeks,p.weeks);
    assert.equal(changeCalendar(p,{action:'skip',sessionId:p.calendar.entries[2].id,today:'2026-10-28',reason:'skip'}).reason,'FUTURE_SKIP_REQUIRES_SEPARATE_REVIEW');
});
test('move and shift preserve session identities, training order and recovery spacing',()=>{
    const p=ready(),id=p.calendar.entries[0].id;
    const shift=changeCalendar(p,{action:'shift_remaining',sessionId:id,today:'2026-10-28',date:'2026-10-28'});
    assert.equal(shift.status,'calendar_ready');
    assert.deepEqual(shift.calendar.entries.map(e=>e.date),['2026-10-28','2026-10-30','2026-11-01','2026-11-04','2026-11-06','2026-11-08']);
    assert.deepEqual(shift.calendar.entries.map(e=>e.id),p.calendar.entries.map(e=>e.id));
    assert.equal(changeCalendar(p,{action:'move_session',sessionId:id,today:'2026-10-28',date:'2026-10-28'}).reason,'SCHEDULE_ORDER_OR_RECOVERY_CONFLICT');
    p.weeks[1].status='issued';p.calendar.entries[3].status='issued';p.calendar.entries[3].workoutId='issued';
    assert.equal(changeCalendar(p,{action:'shift_remaining',sessionId:id,today:'2026-10-28',date:'2026-10-28'}).reason,'RESCHEDULE_WOULD_TOUCH_LOCKED_WORK');
    assert.equal(changeCalendar(p,{action:'move_session',sessionId:p.calendar.entries[4].id,today:'2026-11-03',date:'2026-11-05'}).reason,'WEEK_LOCKED');
});
test('renewal carries accumulated schedule delay and historical entries through an archived prefix',()=>{
    let p=ready();
    const shifted=changeCalendar(p,{action:'shift_remaining',sessionId:p.calendar.entries[0].id,today:'2026-10-28',date:'2026-10-28'});
    p.calendar=shifted.calendar;
    for(const w of p.weeks)w.status='completed';
    for(const [i,e] of p.calendar.entries.entries()){e.status='completed';e.workoutId='workout-'+i;}
    const next={...p,archivedBlocks:[{blockId:'h',weeks:p.weeks}],weeks:[week(3,'planned','next',1)]};
    const r=extendCalendar(p,next);assert.equal(r.status,'calendar_ready');
    assert.deepEqual(r.calendar.entries.slice(0,6),p.calendar.entries);
    assert.deepEqual(r.calendar.entries.slice(6).map(e=>e.date),['2026-11-11','2026-11-13','2026-11-15']);
    assert.ok(validateCalendar({...next,calendar:r.calendar}));
});
test('calendar review and apply are metadata-only and cannot overwrite newer history or active training',async()=>{
    const w={revision:0,plans:[plan()],history:[{id:'history'}]};
    const req={operation:'configure_calendar',expectedWorkspaceRevision:0,sourcePlanId:'p',expectedPlanRevision:1,
        targetPolicyVersion:'v1',calendar:config};
    const r=await reviewPlanOperation(w,req);assert.equal(r.status,'operation_review',JSON.stringify(r));
    const applied=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    const current=applied.workspace,p=current.plans[0];
    assert.deepEqual(p.weeks,w.plans[0].weeks);
    const move={...req,operation:'reschedule_calendar',expectedWorkspaceRevision:1,expectedPlanRevision:2,
        calendar:{action:'shift_remaining',sessionId:p.calendar.entries[0].id,today:'2026-10-28',date:'2026-10-28'}};
    const review=await reviewPlanOperation(current,move);assert.equal(review.status,'operation_review');
    assert.deepEqual(review.proposal.plan.weeks,p.weeks);
    const active={...current,activeWorkout:{planId:'p',status:'active'}};
    assert.equal((await reviewPlanOperation(active,move)).reason,'ACTIVE_WORKOUT_LOCK');
    assert.equal((await applyPlanOperation(active,review,{accepted:true,fingerprint:review.approvalFingerprint})).reason,'STALE_REVIEW');
    const done=await applyPlanOperation(current,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(done.status,'operation_applied_for_persistence');
    assert.deepEqual(done.workspace.history,w.history);
});

test('flexible mode is default without requested dates and never generates overdue workouts',()=>{
    const p=plan(),r=initializeCalendar(p);
    assert.equal(r.status,'calendar_ready');assert.equal(r.calendar.mode,'flexible');
    p.calendar=r.calendar;
    assert.ok(p.calendar.entries.every(e=>e.date===null));
    for(const date of ['2026-10-26','2026-11-01','2027-02-05']){
        const v=calendarToday(p,date);
        assert.equal(v.issueEligible,true);assert.equal(v.next.dayId,'upper');
        assert.deepEqual(v.missed,[]);assert.deepEqual(v.due,[]);
    }
    assert.equal(changeCalendar(p,{action:'shift_remaining',sessionId:p.calendar.entries[0].id,
        today:'2026-11-01',date:'2026-11-02'}).reason,'FLEXIBLE_SCHEDULE_HAS_NO_DATES');
});
test('flexible scheduling preserves workout order with advisory rather than mandatory recovery gaps',()=>{
    const p=plan();p.calendar=initializeCalendar(p,{mode:'flexible',minimumGapDays:2}).calendar;
    p.weeks[0].status='issued';
    Object.assign(p.calendar.entries[0],{date:'2026-11-01',status:'completed',workoutId:'actual'});
    const next=calendarToday(p,'2026-11-02');
    assert.equal(next.next.dayId,'lower');assert.equal(next.issueEligible,true);
    assert.equal(next.recoveryAdvisory.reason,'SHORT_RECOVERY_INTERVAL');
    assert.equal(calendarToday(p,'2026-10-31').issueEligible,false);
    assert.equal(changeCalendar(p,{action:'skip',sessionId:p.calendar.entries[2].id,today:'2026-11-02',
        reason:'athlete_choice'}).reason,'FLEXIBLE_SKIP_REQUIRES_NEXT_SESSION');
    const skipped=changeCalendar(p,{action:'skip',sessionId:next.next.id,today:'2026-11-02',reason:'athlete_choice'});
    assert.equal(skipped.status,'calendar_ready');
    assert.equal(skipped.calendar.entries[1].date,null);
    assert.equal(calendarToday({...p,calendar:skipped.calendar},'2026-11-05').next.dayId,'push');
});
test('switching between strict and flexible affects pending dates only and retains completed history',async()=>{
    const p=ready();p.weeks[0].status='issued';
    Object.assign(p.calendar.entries[0],{status:'completed',workoutId:'actual'});
    const w={revision:0,plans:[p],history:[{id:'actual'}]};
    const req={operation:'reschedule_calendar',expectedWorkspaceRevision:0,sourcePlanId:'p',expectedPlanRevision:1,
        targetPolicyVersion:'v1',calendar:{action:'set_mode',mode:'flexible',today:'2026-10-28'}};
    const r=await reviewPlanOperation(w,req);assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence');
    const current=a.workspace,q=current.plans[0];
    assert.deepEqual(q.calendar.entries[0],p.calendar.entries[0]);
    assert.deepEqual(q.weeks,p.weeks);
    assert.equal(calendarToday(q,'2026-11-07').next.dayId,'lower');
    const strict=await reviewPlanOperation(current,{...req,expectedWorkspaceRevision:1,expectedPlanRevision:2,
        calendar:{action:'set_mode',mode:'strict',today:'2026-11-07',anchorDate:'2026-11-05',patterns:config.patterns}});
    assert.equal(strict.status,'operation_review',JSON.stringify(strict));
    assert.equal(strict.proposal.plan.calendar.entries[1].date,'2026-11-07');
    assert.deepEqual(strict.proposal.plan.calendar.entries[0],p.calendar.entries[0]);
    assert.deepEqual(strict.proposal.plan.weeks,p.weeks);
});
test('continuous renewal in flexible mode appends undated sessions even when an approved split changes',()=>{
    const p=plan();p.calendar=initializeCalendar(p).calendar;
    for(const w of p.weeks)w.status='completed';
    for(const [i,e] of p.calendar.entries.entries())Object.assign(e,{status:'completed',
        workoutId:'actual-'+i,date:addCalendarDays('2026-11-01',i*2)});
    const extra=week(3,'planned','next',1);extra.sessions=[{dayId:'full',exercises:[]}];
    const next={...p,weeks:[...p.weeks,extra]};
    const r=extendCalendar(p,next);assert.equal(r.status,'calendar_ready');
    assert.deepEqual(r.calendar.entries.slice(0,6),p.calendar.entries);
    assert.equal(r.calendar.entries[6].date,null);
    assert.equal(calendarToday({...next,calendar:r.calendar},'2026-12-01').issueEligible,true);
});

test('strict skip restoration keeps original missed date and shifts future work with stable identities',()=>{
    const p=ready(),id=p.calendar.entries[0].id;
    const skip=changeCalendar(p,{action:'skip',sessionId:id,today:'2026-10-28',reason:'work_schedule'});
    p.calendar=skip.calendar;
    const restored=changeCalendar(p,{action:'restore_skipped',sessionId:id,today:'2026-10-29',date:'2026-10-29'});
    assert.equal(restored.status,'calendar_ready',JSON.stringify(restored));
    assert.deepEqual(restored.calendar.entries.map(e=>e.date),['2026-10-29','2026-10-31','2026-11-02','2026-11-05','2026-11-07','2026-11-09']);
    assert.deepEqual(restored.calendar.entries[0].recoveredSkips,[{date:'2026-10-26',skipReason:'work_schedule',resolvedOn:'2026-10-28',reopenedOn:'2026-10-29'}]);
    assert.deepEqual(restored.calendar.entries.map(e=>e.id),p.calendar.entries.map(e=>e.id));
    const later=structuredClone(p);later.weeks[0].status='issued';
    Object.assign(later.calendar.entries[1],{status:'completed',workoutId:'later',completedOn:'2026-10-28'});
    assert.equal(changeCalendar(later,{action:'restore_skipped',sessionId:id,today:'2026-10-29',date:'2026-10-29'}).reason,'SKIP_RESTORE_REQUIRES_UNPERFORMED_TAIL');
});


test('explicit availability redistributes missed sessions without compressing spacing or changing prescriptions',async()=>{
    const p=ready(),before=structuredClone(p),w={revision:0,plans:[p],history:[{id:'historical'}]};
    const request={operation:'reschedule_calendar',expectedWorkspaceRevision:0,sourcePlanId:p.id,
        expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
        calendar:{action:'redistribute_available',sessionId:p.calendar.entries[0].id,
            today:'2026-10-28',horizonEnd:'2026-11-05',
            availableDates:['2026-11-04','2026-10-28','2026-10-29','2026-11-01']}};
    const r=await reviewPlanOperation(w,request);
    assert.equal(r.status,'operation_review',JSON.stringify(r));
    const proposed=r.proposal.plan;
    assert.deepEqual(proposed.calendar.entries.map(e=>e.date),
        ['2026-10-28','2026-11-01','2026-11-04','2026-11-07','2026-11-09','2026-11-11']);
    assert.deepEqual(proposed.calendar.entries.map(e=>e.id),p.calendar.entries.map(e=>e.id));
    assert.deepEqual(proposed.weeks,p.weeks);
    assert.equal(r.proposal.transition.redistribution.confirmedSessions,3);
    assert.equal(r.proposal.transition.redistribution.provisionalSessions,3);
    assert.equal(r.proposal.transition.redistribution.catchUpWorkAdded,false);
    assert.equal(r.mayAutoApply,false);
    assert.deepEqual(p,before);
    const accepted=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(accepted.status,'operation_applied_for_persistence',JSON.stringify(accepted));
    assert.deepEqual(accepted.workspace.history,w.history);
    assert.equal(calendarToday(accepted.workspace.plans[0],'2026-10-28').issueEligible,true);
    assert.equal((await applyPlanOperation(accepted.workspace,r,{accepted:true,fingerprint:r.approvalFingerprint})).reason,'STALE_REVIEW');
    const duplicate=structuredClone(request.calendar);duplicate.availableDates.push('2026-10-28');
    assert.equal(changeCalendar(p,duplicate).reason,'INVALID_AVAILABILITY_HORIZON');
    const outOfOrder={...request.calendar,sessionId:p.calendar.entries[1].id};
    assert.equal(changeCalendar(p,outOfOrder).reason,'NEXT_PENDING_SESSION_REQUIRED');
    const noDates=changeCalendar(p,{...request.calendar,availableDates:[]});
    assert.equal(noDates.status,'calendar_ready');
    assert.equal(noDates.calendar.entries[0].date,'2026-11-06');
    assert.equal(noDates.redistribution.confirmedSessions,0);
    const issued=structuredClone(p);issued.weeks[0].status='issued';
    Object.assign(issued.calendar.entries[0],{status:'issued',workoutId:'active'});
    assert.equal(changeCalendar(issued,request.calendar).reason,'ISSUED_SESSION_LOCK');
});
test('redistribution respects actual completion date rather than earlier nominal start date',()=>{
    const p=ready();p.weeks[0].status='issued';
    Object.assign(p.calendar.entries[0],{status:'completed',workoutId:'actual',completedOn:'2026-10-28'});
    const result=changeCalendar(p,{action:'redistribute_available',sessionId:p.calendar.entries[1].id,
        today:'2026-10-28',horizonEnd:'2026-11-01',
        availableDates:['2026-10-28','2026-10-29','2026-11-01']});
    assert.equal(result.status,'calendar_ready',JSON.stringify(result));
    assert.deepEqual(result.calendar.entries[0],p.calendar.entries[0]);
    assert.equal(result.calendar.entries[1].date,'2026-10-29');
    assert.equal(result.calendar.entries[2].date,'2026-11-01');
    assert.equal(result.redistribution.confirmedSessions,2);
});

test('calendar file export supports explicit local time and optional display alerts without changing training dates or private records',async()=>{
    const p=ready(),original=structuredClone(p),options={today:'2026-10-27',horizon:7,stampMs:Date.parse('2026-10-27T12:00:00Z')};
    const all=await prepareCalendarFile(p,options);
    assert.equal(all.status,'calendar_file_ready',JSON.stringify(all));
    assert.deepEqual(all.dates,['2026-10-28','2026-10-30','2026-11-02']);
    const lines=result=>result.bytes.replace(/\r\n /g,'').split('\r\n');
    const a=lines(all),uids=a.filter(x=>x.startsWith('UID:'));
    assert.deepEqual(a.filter(x=>x.startsWith('DTSTART;VALUE=DATE:')),all.dates.map(d=>'DTSTART;VALUE=DATE:'+d.replaceAll('-','')));
    assert.ok(!all.bytes.includes('VALARM')&&a.includes('DTSTAMP:20261027T120000Z'));
    const timed={...options,mode:'timed',time:'23:45',durationMinutes:90,alarmMinutes:30};
    const result=await prepareCalendarFile(p,timed),t=lines(result);
    assert.equal(result.status,'calendar_file_ready');
    assert.deepEqual(result.dates,all.dates);
    assert.deepEqual(t.filter(x=>x.startsWith('UID:')),uids);
    assert.deepEqual(t.filter(x=>x.startsWith('DTSTART:')),all.dates.map(d=>'DTSTART:'+d.replaceAll('-','')+'T234500'));
    assert.equal(t.filter(x=>x==='DURATION:PT90M').length,3);
    assert.equal(t.filter(x=>x==='TRIGGER:-PT30M').length,3);
    assert.equal(t.filter(x=>x==='ACTION:DISPLAY').length,3);
    assert.equal(t.filter(x=>x==='SUMMARY:Pursuit Iron workout').length,3);
    assert.equal(t.filter(x=>x==='DESCRIPTION:Pursuit Iron workout').length,3);
    assert.ok(!result.bytes.includes('p:week:')&&!result.bytes.includes('upper')&&!result.bytes.includes('TZID='));
    assert.ok(result.bytes.endsWith('END:VCALENDAR\r\n')&&result.bytes.split('\r\n').every(x=>x.length<=75));
    const startAlert=lines(await prepareCalendarFile(p,{...timed,alarmMinutes:0}));
    assert.equal(startAlert.filter(x=>x==='TRIGGER:PT0M').length,3);
    assert.ok(!(await prepareCalendarFile(p,{...timed,alarmMinutes:null})).bytes.includes('VALARM'));
    for(const overrides of [{time:''},{time:'24:00'},{time:'10:60'},{time:'10:00\r\nATTACH:bad'},{time:['10:00']},{time:{toString:()=> '10:00'}},{time:1000},{durationMinutes:0},{alarmMinutes:5}]){
        assert.equal((await prepareCalendarFile(p,{...timed,...overrides})).reason,'INVALID_CALENDAR_EXPORT_TIME');
    }
    assert.equal((await prepareCalendarFile(p,{...options,time:'10:00'})).reason,'ALL_DAY_EXPORT_HAS_TIMED_OPTIONS');
    assert.equal((await prepareCalendarFile(plan(),timed)).reason,'STRICT_CALENDAR_EXPORT_REQUIRED');
    assert.equal((await prepareCalendarFile(p,{...timed,today:'2026-12-01'})).reason,'NO_UPCOMING_DATED_WORKOUTS');
    const skipped=changeCalendar(p,{action:'skip',sessionId:p.calendar.entries[0].id,today:'2026-10-28',reason:'missed'});
    assert.equal(skipped.status,'calendar_ready');
    const onlyFuture=await prepareCalendarFile({...p,calendar:skipped.calendar},{...timed,today:'2026-10-26'});
    assert.ok(!onlyFuture.dates.includes('2026-10-26'));
    assert.deepEqual(p,original);
    console.log('M3E_TIMED_CALENDAR_EXPORT_SOURCE',JSON.stringify({allDay:true,explicitTime:true,floatingLocal:true,optionalAlert:true,privacy:true,stableIdentity:true,strictOnly:true,readOnly:true,invalidRefusal:true,dates:result.dates}));
});


test('calendar export retains event identity after rescheduling and excludes issued, completed and skipped work',async()=>{
    const p=ready(),before=structuredClone(p),options={today:'2026-10-26',horizon:14,stampMs:Date.parse('2026-10-26T12:00:00Z')};
    const eventMap=result=>new Map(result.bytes.replace(/\r\n /g,'').split('BEGIN:VEVENT\r\n').slice(1).map(event=>{
        const lines=event.split('\r\n');return [lines.find(x=>x.startsWith('UID:')),lines.find(x=>x.startsWith('DTSTART'))];
    }));
    const initial=eventMap(await prepareCalendarFile(p,options));
    const shifted=changeCalendar(p,{action:'shift_remaining',sessionId:p.calendar.entries[0].id,today:'2026-10-26',date:'2026-10-27'});
    assert.equal(shifted.status,'calendar_ready');
    const moved={...p,calendar:shifted.calendar};
    const movedEvents=eventMap(await prepareCalendarFile(moved,{...options,mode:'timed',time:'23:45',durationMinutes:90,alarmMinutes:15}));
    assert.deepEqual([...movedEvents.keys()],[...initial.keys()]);
    assert.equal([...movedEvents.values()][0],'DTSTART:20261027T234500');
    const progressed=structuredClone(moved);
    progressed.weeks[0].status='issued';
    Object.assign(progressed.calendar.entries[0],{status:'completed',workoutId:'completed-fixture'});
    Object.assign(progressed.calendar.entries[1],{status:'issued',workoutId:'issued-fixture'});
    Object.assign(progressed.calendar.entries[2],{status:'skipped',skipReason:'athlete_missed',resolvedOn:progressed.calendar.entries[2].date});
    assert.equal(validateCalendar(progressed),true);
    const remaining=await prepareCalendarFile(progressed,options);
    assert.equal(remaining.status,'calendar_file_ready');
    assert.deepEqual(remaining.dates,progressed.calendar.entries.slice(3).map(e=>e.date));
    assert.deepEqual([...eventMap(remaining).keys()],[...initial.keys()].slice(3));
    assert.deepEqual(p,before);
});
