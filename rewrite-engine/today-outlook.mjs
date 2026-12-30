// Planned training facts only; not a readiness, recovery or progress forecast.
import {calendarToday} from './training-calendar.mjs';
import {validatePlanHistory} from './continuous-history.mjs';
import {planCustomCatalog} from './custom-exercise-catalog.mjs';
import {executablePredecessor} from './catalog-contract.mjs';
import {auditFixedSwapWeek} from './plan-operations.mjs';
const fail=reason=>({status:'today_outlook_unresolved',reason,mayAutoApply:false});
const int=n=>Number.isSafeInteger(n)&&n>=0;

export function reviewTodayOutlook(workspace,request,catalog){
    const {workspaceRevision,planId,planRevision,sessionId,today}=request??{};
    const p=workspace?.plans?.find(x=>x.id===planId&&!x.libraryDisposition);
    if(!p||workspace.activeWorkout||workspace.revision!==workspaceRevision||p.revision!==planRevision||
        !validatePlanHistory(p))return fail('TODAY_OUTLOOK_SOURCE_STALE_OR_ACTIVE');
    const cal=calendarToday(p,today);
    if(cal.status!=='calendar_ready'||cal.next?.id!==sessionId||cal.next?.status!=='planned')return fail('TODAY_OUTLOOK_SESSION_STALE');
    const week=p.weeks.find(w=>w.id===cal.next.weekId),day=week?.sessions.find(d=>d.dayId===cal.next.dayId);
    const audit=week?.audit;
    if(!day||audit?.status!=='pass'||!Array.isArray(audit.ledgers)||!Array.isArray(audit.days))
        return fail('TODAY_OUTLOOK_AUDIT_REQUIRED');
    const exactCatalog=planCustomCatalog(p,catalog);
    if(!exactCatalog)return fail('TODAY_OUTLOOK_CATALOG_REQUIRED');
    const recomputed=auditFixedSwapWeek(week,exactCatalog);
    const normalized=x=>({...x,ledgers:[...x.ledgers].map(({actual,...t})=>t).sort((a,b)=>a.id.localeCompare(b.id))});
    if(recomputed?.status!=='pass'||JSON.stringify(normalized(recomputed))!==JSON.stringify(normalized(audit)))
        return fail('TODAY_OUTLOOK_AUDIT_MISMATCH');
    const targets=audit.ledgers.filter(t=>typeof t.id==='string'&&t.id.startsWith('direct.'));
    if(targets.some(t=>!int(t.actual))||new Set(targets.map(t=>t.id)).size!==targets.length)
        return fail('TODAY_OUTLOOK_LEDGER_REQUIRED');
    const ids=targets.map(t=>t.id);
    const whole=executablePredecessor(week,exactCatalog,ids);
    const single=executablePredecessor({sessions:[day]},exactCatalog,ids);
    if(whole.status!=='predecessor_ready'||single.status!=='predecessor_ready'||
        whole.predecessor.workingSets!==audit.workingSets||
        whole.predecessor.ledger.some((t,i)=>t.actual!==targets[i].actual))
        return fail('TODAY_OUTLOOK_LEDGER_MISMATCH');
    const entries=p.calendar.entries.filter(e=>e.weekId===week.id);
    const times=audit.days.filter(d=>d.dayId===day.dayId);
    if(times.length!==1||!int(times[0].seconds))return fail('TODAY_OUTLOOK_TIMING_REQUIRED');
    const following=p.weeks.find(w=>w.absoluteWeek>week.absoluteWeek&&w.blockId!==week.blockId);
    const remaining=p.calendar.entries.filter(e=>e.weekId===week.id&&['planned','issued'].includes(e.status));
    return {status:'today_outlook_ready',workspaceRevision,planId,planRevision,sessionId,today,
        evidence:'saved_plan_and_calendar_recomputed_dose',durationMeaning:'audited_plan_estimate_not_observed_duration',
        muscleCoverage:'audited_direct_target_ledgers_only',
        session:{dayId:day.dayId,phase:week.phase,workingSets:single.predecessor.workingSets,exercises:day.exercises.length,
            auditedPlannedSeconds:times[0].seconds,directMilliSets:Object.fromEntries(single.predecessor.ledger.map(t=>[t.id,t.actual]))},
        week:{weekId:week.id,absoluteWeek:week.absoluteWeek,plannedWorkingSets:whole.predecessor.workingSets,
            directMilliSets:Object.fromEntries(whole.predecessor.ledger.map(t=>[t.id,t.actual])),
            completedCalendarSessions:entries.filter(e=>e.status==='completed').length,
            explicitlySkippedSessions:entries.filter(e=>e.status==='skipped').length,
            outstandingCalendarSessions:remaining.length},
        nextPlannedBlock:following?{blockId:following.blockId,phase:following.phase,absoluteWeek:following.absoluteWeek}:null,
        scheduling:{missedSessionCount:cal.missed.length,mode:cal.mode,scheduledDate:cal.next.date??null,issueEligible:cal.issueEligible},
        mayAutoApply:false};
}
