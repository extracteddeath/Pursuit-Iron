// Today view-model: one pure function from the session screen to plain values.
// No React, no storage. Every number shown on Today comes from here, so it
// can be unit-tested against real engine output (fixtures/).
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {dayNumber,addCalendarDays} from '../../rewrite-engine/training-calendar.mjs';

const words=id=>String(id??'').replace(/[_:-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
export const PHASES={mixed_accumulation:'Strength + hypertrophy',hypertrophy_accumulation:'Hypertrophy',strength_accumulation:'Strength',
    intensification:'Intensification',peak:'Peak',recovery:'Recovery',maintenance:'Maintenance',foundation:'Foundation'};
export const phaseTitle=p=>PHASES[p]??words(p);
const INTENTS={upper:'Upper',lower:'Lower',push:'Push',pull:'Pull',legs:'Legs',full:'Full Body',chest_back:'Chest + Back',shoulders_arms:'Shoulders + Arms'};
export const sessionTitle=s=>s?.label&&s.label!==s.dayId?s.label:(INTENTS[s?.intent]??(s?.intent?words(s.intent):'Training session'));
export function exerciseName(screen,id){
    return screen?.personalExerciseLibrary?.find?.(x=>x.entry?.id===id)?.entry?.name??EXERCISES.find(e=>e.id===id)?.name??words(id);
}
export const doseText=e=>e.sets+' × '+(Array.isArray(e.prescription?.reps)?(e.prescription.reps[0]===e.prescription.reps[1]?e.prescription.reps[0]:e.prescription.reps.join('–')):'reviewed');

export const METHODS={double:'Double progression',linear:'Linear',percentage:'Percentage',wave:'Wave loading',ladder:'Rep ladder',dynamic:'Dynamic double progression',top_set:'Top set + back-off'};
const fmtDate=iso=>{const d=new Date(iso+'T12:00:00Z');return isNaN(d)?null:d.toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});};

// Board Main "This week": Mon–Sun tiles. Done = a completed session that day,
// Today = today, a dated planned session = its short title, otherwise the date.
function weekStrip(view,titleOf){
    const today=view.calendar?.today,day=dayNumber(today);
    if(day===null||day===undefined)return null;
    const first=day-((day+3)%7+7)%7,entries=view.plan.calendar?.entries??[];
    const trained=new Set(entries.filter(e=>e.status==='completed').map(e=>dayNumber(e.completedOn??e.date)).filter(n=>n!==null&&n<=day));
    const dated=new Map(entries.filter(e=>['planned','issued'].includes(e.status)&&e.date).map(e=>[e.date,e]));
    return ['M','T','W','T','F','S','S'].map((d,i)=>{
        const n=first+i,date=addCalendarDays(today,n-day),num=String(new Date(n*86400000).getUTCDate());
        const kind=trained.has(n)?'done':n===day?'today':dated.has(date)?'planned':'';
        return {key:n,d,s:kind==='done'?'Done':kind==='today'?'Today':kind==='planned'?titleOf(dated.get(date)):num,kind,
            aria:new Date(n*86400000).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'})+(kind==='done'?', trained':kind==='today'?', today':'')};
    });
}

export function todayModel(screen){
    if(screen?.status==='training_screen_selection_required')return {state:'select',library:screen.library};
    if(screen?.status!=='training_screen_ready')return {state:'unavailable',reason:screen?.reason??'TRAINING_SCREEN_UNAVAILABLE'};
    const view=screen.view,plan=view.plan,next=view.nextSession,active=(screen.freestyleView??view).activeWorkout;
    const planName=screen.library?.find(p=>p.id===screen.selectedPlanId)?.name??'Saved training';
    const titleOf=e=>{const w=plan.weeks.find(x=>x.id===e.weekId);return sessionTitle(w?.sessions?.find(s=>s.dayId===e.dayId))||'Train';};
    const base={planName,date:fmtDate(view.calendar?.today),week:weekStrip(view,titleOf),mode:view.mode?.mode??null};
    if(active){
        const rows=active.rows.filter(r=>r.kind==='working');
        const done=rows.filter(r=>r.status==='performed').length,left=rows.filter(r=>r.status==='pending').length;
        return {...base,state:'resume',over:planName+' · in progress',title:sessionTitle(next?.session??active.session),
            dose:done+' of '+(done+left)+' working sets logged',primary:'Resume workout'};
    }
    if(!next){
        const complete=plan.weeks.length>0&&plan.weeks.every(w=>w.status==='completed');
        return {...base,state:complete?'complete':'none',over:planName+(complete?' · block complete':''),
            title:complete?'What next?':'No remaining workouts',dose:complete?'Review the block and plan the next one.':'Nothing is scheduled in this plan.'};
    }
    const week=plan.weeks.find(w=>w.id===next.weekId);
    const blockWeeks=plan.weeks.filter(w=>w.blockId===week?.blockId).length;
    const seconds=week?.audit?.days?.find(d=>d.dayId===next.session.dayId)?.seconds;
    const exercises=next.session.exercises;
    const sets=exercises.reduce((n,e)=>n+e.sets,0);
    // Percentage lifts take their loads from a training max, not from a first logged set.
    // An exercise already trained in a completed week of this plan starts from that history
    // (the start review resolves its load), so only genuinely new ones are "first time".
    const trained=new Set(plan.weeks.filter(w=>w.status==='completed').flatMap(w=>w.sessions.flatMap(x=>x.exercises.map(e=>e.exerciseId))));
    const isFirst=e=>e.prescription?.loadStatus==='calibration_or_verified_history_required'&&!e.prescription?.percentageProtocol&&!trained.has(e.exerciseId);
    const firstUse=exercises.filter(isFirst).length;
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
        // The hero insight is the one thing to know before starting. Today the
        // engine exposes first-use loads; progression notes plug in here later.
        // First exposures start without a weight: you enter it as you lift
        // (the review asks up front only where the engine requires it).
        insight:firstUse?{t:firstUse===exercises.length?'First session.':firstUse+' new '+(firstUse===1?'exercise.':'exercises.'),
            d:'No weights to enter now. Log what you lift and Pursuit progresses from it.'}:null,
        primary:'Review and start',
        outline:exercises.map((e,i)=>({n:i+1,slotId:e.slotId,name:exerciseName(screen,e.exerciseId),dose:doseText(e),
            tag:[METHODS[e.prescription?.progressionMethod]??null,isFirst(e)?'first time':null].filter(Boolean).join(' · ')})),...restFields};
}
