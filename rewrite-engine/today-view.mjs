// Today view-model (shared engine): one pure function from the session screen to plain values.
// The web app and the native app (through shared-host today) both use it.
// No React, no storage. Every number shown on Today comes from here, so it
// can be unit-tested against real engine output (fixtures/).
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {dayNumber,addCalendarDays} from './training-calendar.mjs';
import {displayName,catalogLedgerContribution} from './catalog-contract.mjs';
import {screenOwnLiftCatalog} from './own-lifts.mjs';
import {sessionWithWeekSwap} from './week-swaps.mjs';
import {swappedFrom,todaySwappable,mainLift} from './today-swap.mjs';
import {LABEL,ORDER,catalogWithParts} from './muscle-parts.mjs';
import {shownLedgers,shownSession} from './week-muscles.mjs';

const words=id=>String(id??'').replace(/[_:-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
export const PHASES={mixed_accumulation:'Strength + hypertrophy',hypertrophy_accumulation:'Hypertrophy',strength_accumulation:'Strength',
    intensification:'Intensification',peak:'Peak',recovery:'Recovery',maintenance:'Maintenance',foundation:'Foundation'};
export const phaseTitle=p=>PHASES[p]??words(p);
const INTENTS={upper:'Upper',lower:'Lower',push:'Push',pull:'Pull',legs:'Legs',full:'Full Body',chest_back:'Chest + Back',shoulders_arms:'Shoulders + Arms'};
export const sessionTitle=s=>s?.label&&s.label!==s.dayId?s.label:(INTENTS[s?.intent]??(s?.intent?words(s.intent):'Training session'));
export function exerciseName(screen,id){
    // The engine lists the lifter's own lifts as {exerciseId,name}; older views as {entry}.
    const own=screen?.personalExerciseLibrary?.find?.(x=>x.entry?.id===id||x.exerciseId===id);
    return own?.entry?.name??own?.name??displayName(EXERCISES.find(e=>e.id===id))??words(id);
}
export const doseText=e=>e.sets+' × '+(Array.isArray(e.prescription?.reps)?(e.prescription.reps[0]===e.prescription.reps[1]?e.prescription.reps[0]:e.prescription.reps.join('–')):'reviewed');
// A lift's line wherever a plan is shown (Plan, Today, preview, editor, creation):
// sets × reps, the effort and any amplifier, so every screen says the same
// (Haiden, Dec 30: "The plan tab isn't showing amplifiers, RIR").
export const AMPLIFIER_NAMES=Object.freeze({drop_set:'Drop set',myo_reps:'Myo-reps',rest_pause:'Rest-pause',lengthened_partials:'Lengthened partials'});
// A peak's speed sets and its test-week primers are set by load, not by
// effort: Haiden's SekuFit plan gives 65-70% of 1RM for speed work and 70-75%
// for the primers, far from failure. Their RIR (9 or 10) only tells the load
// table how light to go, so the lifter reads the percentage.
export const effortText=p=>!p?null:p.speedPrimer?'65–70% 1RM, fast':p.straightCurve?.stage==='taper'&&p.rir>=8?'70–75% 1RM':
    Number.isFinite(p.rir)?'RIR '+p.rir:null;
export const liftDetail=e=>[doseText(e),effortText(e?.prescription),
    AMPLIFIER_NAMES[e?.prescription?.advancedTechnique?.type]??null].filter(Boolean).join(' · ');

export const METHODS={double:'Double progression',linear:'Linear',percentage:'Percentage',wave:'Wave loading',ladder:'Rep ladder',dynamic:'Dynamic double progression',top_set:'Top set + back-off',
    straight_curve:'Strength curve',e1rm:'e1RM autoregulation'};
// The method the athlete actually trains: a main lift on a strength scheme
// runs a top set and back-offs (or straight sets) on the block's intensity
// curve, whatever rep method sits underneath it.
export function methodKey(p){
    if(!p)return null;
    if(p.strengthScheme?.kind==='top_backoff')return 'top_set';
    if(p.strengthScheme||p.straightCurve)return 'straight_curve';
    return p.progressionMethod??null;
}
const fmtDate=iso=>{const d=new Date(iso+'T12:00:00Z');return isNaN(d)?null:d.toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});};

// Board Main "This week": Mon–Sun tiles. Done = a completed session that day,
// Today = today, a dated planned session = its short title, otherwise the date.
function weekStrip(view,titleOf){
    const today=view.calendar?.today,day=dayNumber(today);
    if(day===null||day===undefined)return null;
    const first=day-((day+3)%7+7)%7,entries=view.plan?.calendar?.entries??[];
    const trained=new Set(entries.filter(e=>e.status==='completed').map(e=>dayNumber(e.completedOn??e.date)).filter(n=>n!==null&&n<=day));
    const dated=new Map(entries.filter(e=>['planned','issued'].includes(e.status)&&e.date).map(e=>[e.date,e]));
    return ['M','T','W','T','F','S','S'].map((d,i)=>{
        const n=first+i,date=addCalendarDays(today,n-day),num=String(new Date(n*86400000).getUTCDate());
        const kind=trained.has(n)?'done':n===day?'today':dated.has(date)?'planned':'';
        return {key:n,d,s:kind==='done'?'Done':kind==='today'?'Today':kind==='planned'?titleOf(dated.get(date)):num,kind,
            aria:new Date(n*86400000).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'})+(kind==='done'?', trained':kind==='today'?', today':'')};
    });
}

// The planned outlook as the lifter reads it: where the week stands, about how
// long today's workout runs, and today's direct sets per muscle in plain names,
// largest first. Muscles with no direct sets are left out, and so is back as a
// whole where its regions (lats, upper back, lower back) are listed.
export function outlookView(o){
    if(!o)return null;
    const w=o.week,parts=['Week '+w.absoluteWeek];
    if(w.completedCalendarSessions)parts.push(w.completedCalendarSessions+' done');
    if(w.explicitlySkippedSessions)parts.push(w.explicitlySkippedSessions+' skipped');
    parts.push(w.outstandingCalendarSessions+(w.outstandingCalendarSessions===1?' workout':' workouts')+' to go');
    const entries=Object.entries(o.session.directMilliSets??{}).map(([id,n])=>[id.replace(/^direct\./,''),n/1000]).filter(([,n])=>n>0);
    const regions=entries.some(([k])=>['lats','upper_back','lower_back'].includes(k));
    const muscles=entries.filter(([k])=>!(regions&&k==='back')).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))
        .map(([key,sets])=>({key,name:LABEL[key]??key.replace(/_/g,' ').replace(/^\w/,c=>c.toUpperCase()),sets,text:sets+(sets===1?' set':' sets')}));
    return {title:'Today\'s plan',week:parts.join(' · '),minutes:Math.ceil(o.session.auditedPlannedSeconds/60),
        time:'About '+Math.ceil(o.session.auditedPlannedSeconds/60)+' min',muscles,
        next:o.nextPlannedBlock?'Next block: '+phaseTitle(o.nextPlannedBlock.phase)+' from week '+o.nextPlannedBlock.absoluteWeek:null};
}

// The week under way on a flexible schedule, where days have no dates: its
// workouts in order, done, next or still to come (Haiden's audit, Dec 29: the
// strip showed only dates). Null on fixed weekdays, which keep the Mon–Sun strip.
export function weekQueue(screen){
    const view=screen?.view,plan=view?.plan;
    // During a program workout the queue still shows, with that workout under way (audit, Dec 29).
    const issued=!screen?.freestyleView?.activeWorkout&&!view?.activeWorkout?.issuance?.freestyle?view?.activeWorkout?.issuance:null;
    const at=issued?.weekId?{weekId:issued.weekId,dayId:issued.dayId,now:true}:view?.nextSession?{weekId:view.nextSession.weekId,dayId:view.nextSession.session?.dayId}:null;
    if(!plan||!at||view.calendar?.mode==='strict')return null;
    const week=plan.weeks.find(w=>w.id===at.weekId);if(!week)return null;
    const entries=plan.calendar?.entries??[],status=d=>entries.find(e=>e.weekId===week.id&&e.dayId===d.dayId)?.status;
    const days=week.sessions.map((d,i)=>{const st=status(d),kind=st==='completed'?'done':st==='skipped'?'skipped':d.dayId===at.dayId?(at.now?'now':'next'):'later';
        const t=sessionTitle(d);
        return {key:d.dayId,d:t==='Training session'?'Day '+(i+1):t,s:kind==='done'?'Done':kind==='skipped'?'Skipped':kind==='next'?'Next':kind==='now'?'In progress':'',kind,
            aria:'Day '+(i+1)+', '+t+(kind==='later'?'':', '+kind)};});
    const done=days.filter(x=>x.kind==='done').length;
    return {title:'This week',sub:done+' of '+days.length+(days.length===1?' workout':' workouts')+' done',days};
}

// Today's plan: what the next workout trains and where that leaves each
// muscle's week. Each muscle trained today (half a direct set or more; back as
// its regions, abs, obliques and serratus apart) shows today's direct sets and the week's planned direct sets,
// split into days done, today and days still to come, with the week's minimum
// from the week's audit. Days are as they will be done: a day still to come in
// a week under way takes its swaps and edits (week-swaps.mjs), then the
// lifter's own lifts. Done days count as planned, not as logged.
const r1=n=>Math.round(n*10)/10;
function directSets(session,catalog){
    const out={};
    for(const e of session?.exercises??[]){
        const ex=catalog.find(x=>x.id===e.exerciseId);
        for(const k of ORDER){const c=ex?catalogLedgerContribution(ex,'direct.'+k):0;if(c)out[k]=(out[k]??0)+c*e.sets/1000;}
    }
    return out;
}
export function todayPlanView(screen){
    const view=screen?.view,plan=view?.plan,next=view?.nextSession;
    const week=plan?.weeks?.find(w=>w.id===next?.weekId);
    if(!week||view?.activeWorkout||screen?.freestyleView?.activeWorkout)return null;
    const cat=screenOwnLiftCatalog(screen),entries=plan.calendar?.entries??[];
    const shown=d=>shownSession(plan,week,d,cat,view.doneLifts);
    const status=d=>entries.find(e=>e.weekId===week.id&&e.dayId===d.dayId)?.status,parts=catalogWithParts(cat);
    const todayDay=week.sessions.find(d=>d.dayId===next.session?.dayId)??next.session;
    const today=directSets(shown(todayDay),parts),done={},later={};
    for(const d of week.sessions){
        if(d.dayId===todayDay.dayId||status(d)==='skipped')continue;
        const into=status(d)==='completed'?done:later;
        for(const [k,n] of Object.entries(directSets(shown(d),parts)))into[k]=(into[k]??0)+n;
    }
    const mins=new Map(shownLedgers(plan,week,cat,view.doneLifts).map(l=>[l.id,(l.min??0)/1000]));
    const muscles=ORDER.filter(k=>(today[k]??0)>=.5).map(k=>{
        const t=r1(today[k]),d=r1(done[k]??0),l=r1(later[k]??0),w=r1(d+t+l),m=r1(mins.get('direct.'+k)??0);
        return {key:k,name:LABEL[k],today:t,done:d,later:l,week:w,minimum:m,
            text:t+(t===1?' set':' sets'),weekText:w+' this week'+(m>w?', under '+m:'')};
    }).sort((a,b)=>b.today-a.today||b.week-a.week||a.name.localeCompare(b.name));
    const scale=Math.max(1,...muscles.map(x=>Math.max(x.week,x.minimum)));
    const completed=week.sessions.filter(d=>status(d)==='completed').length,skipped=week.sessions.filter(d=>status(d)==='skipped').length;
    const i=plan.weeks.indexOf(week),nb=plan.weeks.slice(i+1).find(w=>w.blockId!==week.blockId);
    return {title:'Today\'s plan',
        week:completed+' of '+week.sessions.length+(week.sessions.length===1?' workout':' workouts')+' done this week'+(skipped?', '+skipped+' skipped':''),
        muscles,scale,legend:'Bars: done this week, today, still to come. The mark is the week\'s minimum.',
        next:nb?'Next block: '+phaseTitle(nb.phase)+' from week '+nb.absoluteWeek:null};
}

// A planned outlook must match the currently visible plan, date and session.
// It is not observed volume or a readiness score.
export function exactTodayOutlook(screen,result){
    const v=screen?.view,n=v?.nextSession;
    if(result?.status!=='today_outlook_ready'||screen?.status!=='training_screen_ready'||screen.selectionLocked||
        v?.activeWorkout||screen.freestyleView?.activeWorkout||!n||
        result.workspaceRevision!==screen.workspaceRevision||result.planId!==screen.selectedPlanId||
        result.planRevision!==v.planRevision||result.sessionId!==v.calendar?.next?.id||result.today!==v.calendar?.today||
        result.session?.dayId!==n.session?.dayId||result.week?.weekId!==n.weekId||
        result.evidence!=='saved_plan_and_calendar_recomputed_dose'||result.mayAutoApply!==false)return null;
    return result;
}

export function todayModel(screen,readiness=null,outlook=undefined){
    const ready=screen?.status==='training_screen_ready',select=screen?.status==='training_screen_selection_required';
    if(!ready&&!select)return {state:'unavailable',reason:screen?.reason??'TRAINING_SCREEN_UNAVAILABLE'};
    const view=screen.view??{},plan=view.plan,next=view.nextSession;
    const quick=screen.freestyleView?.activeWorkout,active=quick??view.activeWorkout;
    const planName=screen.library?.find(p=>p.id===screen.selectedPlanId)?.name??'Saved training';
    const titleOf=e=>{const w=plan?.weeks?.find(x=>x.id===e.weekId);return sessionTitle(w?.sessions?.find(s=>s.dayId===e.dayId));};
    // Who drives the program; "Review" when Auto Coach waits at a finished block.
    const c=plan?.continuous,coach=!plan?null:c?.preset!=='auto_coach'?'Guided':plan.weeks.length&&plan.weeks.every(w=>w.status==='completed')?'Review':'Auto';
    const base={coach,planName,date:fmtDate(view.calendar?.today),week:weekStrip(view,titleOf),mode:view.mode?.mode??null};
    // An issued workout has priority over program selection and upcoming plans.
    if(active){
        const rows=(active.rows??[]).filter(r=>r.kind==='working');
        const done=rows.filter(r=>r.status==='performed').length,left=rows.filter(r=>r.status==='pending').length;
        const issued=active.issuance;
        const session=plan?.weeks?.find(w=>w.id===issued?.weekId)?.sessions?.find(s=>s.dayId===issued?.dayId);
        const freestyle=!!quick||!!issued?.freestyle;
        return {...base,state:'resume',over:(freestyle?'Quick workout':planName)+' · in progress',
            title:freestyle?'Quick workout':sessionTitle(session??active.session),
            dose:done+' of '+(done+left)+' working sets logged',primary:'Resume workout',weekQueue:freestyle?null:weekQueue(screen)};
    }
    if(select)return {state:'select',library:screen.library};
    if(!plan)return {state:'unavailable',reason:'TRAINING_PLAN_UNAVAILABLE'};
    if(!next){
        const complete=plan.weeks.length>0&&plan.weeks.every(w=>w.status==='completed');
        return {...base,state:complete?'complete':'none',over:planName+(complete?' · block complete':''),
            title:complete?'What next?':'No remaining workouts',dose:complete?'Review the block and plan the next one.':'Nothing is scheduled in this plan.'};
    }
    const week=plan.weeks.find(w=>w.id===next.weekId);
    const blockWeeks=plan.weeks.filter(w=>w.blockId===week?.blockId).length;
    const audited=exactTodayOutlook(screen,outlook);
    const seconds=outlook===undefined?week?.audit?.days?.find(d=>d.dayId===next.session.dayId)?.seconds:audited?.session.auditedPlannedSeconds;
    // A saved swap for this day of a week under way (week-swaps.mjs) is the lift that will be done.
    const exercises=sessionWithWeekSwap(plan,week,next.session,EXERCISES).exercises;
    const sets=exercises.reduce((n,e)=>n+e.sets,0);
    // The lifts Today can swap for this workout, and what a swapped one stands in for.
    const swappable=todaySwappable(screen);
    // A plan's completed-week status cannot establish actual comparable
    // history, especially after skipped sets or an equipment change. The
    // issuance review owns that decision; do not announce a first exposure.
    // Every prescription asks for calibration or history, so only a loaded
    // lift never logged has no weight yet (view.loggedBefore, browser-training-controller.mjs).
    const before=new Set(view.loggedBefore??[]);
    const bodyweight=e=>!!EXERCISES.find(x=>x.id===e.exerciseId)?.flags?.bodyweight;
    const needsReview=e=>!before.has(e.exerciseId)&&!bodyweight(e)&&e.prescription?.loadStatus==='calibration_or_verified_history_required'&&!e.prescription?.percentageProtocol;
    const reviewCount=exercises.filter(needsReview).length;
    // Only disclose authoritative calendar signals. A preferred gap is
    // scheduling advice, not a measured recovery or fatigue diagnosis.
    const missed=view.calendar?.missed??[],advisory=view.calendar?.recoveryAdvisory;
    const schedulingInsight=missed.length?{t:'Schedule review needed.',
        d:missed.length+' overdue '+(missed.length===1?'session':'sessions')+'. Review dates or skip explicitly in your program.'}:
        advisory?.reason==='SHORT_RECOVERY_INTERVAL'&&Number.isSafeInteger(advisory.daysSincePrevious)&&Number.isSafeInteger(advisory.preferredGapDays)?
            {t:'A rest day comes first.',d:(advisory.daysSincePrevious===0?'You already trained today':'Your last workout was '+advisory.daysSincePrevious+' '+(advisory.daysSincePrevious===1?'day':'days')+' ago')+
                ', and this one plans '+advisory.preferredGapDays+' '+(advisory.preferredGapDays===1?'day':'days')+' of rest first. You can still start now.'}:null;
    const evidence=readiness?.status==='today_readiness_ready'&&readiness.workspaceRevision===screen.workspaceRevision&&
        readiness.planId===screen.selectedPlanId&&readiness.planRevision===view.planRevision&&
        readiness.sessionId===view.calendar?.next?.id&&readiness.today===view.calendar?.today?readiness.review:null;
    const recent=evidence?.reviewedWorkoutIds?.length??0;
    // The lifter's own check-in comes first: their words, then the options.
    const said=evidence?.signals?.find(x=>x.kind==='self_reported_low_readiness');
    const words={energy:'low energy',sleep:'poor sleep',soreness:'soreness'};
    const checkInInsight=said?{t:'You said today is a hard day.',
        d:'Your check-in shows '+said.low.map(k=>words[k]).join(' and ')+'. You can shorten the workout or lighten weights before starting. Nothing changes unless you choose it.'}:null;
    const readinessInsight=checkInInsight??(evidence?.reviewRequired?{t:evidence.historyComplete?'Review recent training before starting.':'Recent training evidence is incomplete.',
        d:evidence.historyComplete?(recent+' recent '+(recent===1?'workout reviewed':'workouts reviewed')+'. Review recovery and session options before starting.'):
            'Some recent records could not be replayed. Review your training before changing loads.'}:null);
    const over=[planName,week?.weekInBlock&&blockWeeks?'Week '+week.weekInBlock+' of '+blockWeeks:'Week '+next.absoluteWeek,phaseTitle(next.phase)].join(' · ');
    // Fixed weekdays: when the next workout is dated after today, today is a rest
    // day. Starting early stays possible (the engine decides via canStart).
    const today=view.calendar?.today,nd=view.calendar?.next?.date;
    const rest=view.calendar?.mode==='strict'&&today&&nd&&nd>today;
    const gap=rest?dayNumber(nd)-dayNumber(today):0;
    const restFields=rest?{state:'rest',over:'Rest day',title:'Recover',dose:gap===1?'Back at it tomorrow.':gap+' days until your next workout.',
        restNext:{t:sessionTitle(next.session),d:[gap===1?'tomorrow':fmtDate(nd),phaseTitle(next.phase),Number.isFinite(seconds)?'~'+Math.ceil(seconds/60)+' min':null].filter(Boolean).join(' · ')},
        canEarly:!!view.canStart}:{};
    return {...base,state:view.canStart?'start':'blocked',over,title:sessionTitle(next.session),
        dose:exercises.length+' exercises · '+sets+' working sets'+(Number.isFinite(seconds)?' · ~'+Math.ceil(seconds/60)+' min':''),
        insight:schedulingInsight??readinessInsight??(reviewCount?{t:(reviewCount===1?'1 lift':reviewCount+' lifts')+' without a weight yet.',
            d:'Pick it during the workout: a weight you can lift for the target reps with the RIR shown. Next time builds from it.'}:null),
        primary:'Start workout',outlook:audited,outlookView:outlookView(audited),todayPlan:todayPlanView(screen),weekQueue:weekQueue(screen),
        outline:exercises.map((e,i)=>({n:i+1,slotId:e.slotId,swap:swappable.has(e.slotId),main:mainLift(e),swapped:swappedFrom(screen,e),exerciseId:e.exerciseId,name:exerciseName(screen,e.exerciseId),dose:liftDetail(e),
            tag:[METHODS[methodKey(e.prescription)]??null,needsReview(e)?'weight set in workout':null].filter(Boolean).join(' · ')})),...restFields};
}
