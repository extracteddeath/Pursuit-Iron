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

function weekStrip(view){
    const today=view.calendar?.today,day=dayNumber(today);
    if(day===null||day===undefined)return null;
    const first=day-((day+3)%7+7)%7,entries=view.plan.calendar?.entries??[];
    const trained=new Set(entries.filter(e=>e.status==='completed').map(e=>dayNumber(e.completedOn??e.date)).filter(n=>n!==null&&n<=day));
    const scheduled=new Set(entries.filter(e=>['planned','issued'].includes(e.status)&&e.date).map(e=>e.date));
    return ['M','T','W','T','F','S','S'].map((label,i)=>{
        const n=first+i,date=addCalendarDays(today,n-day),d=new Date(n*86400000).getUTCDate();
        const kind=trained.has(n)?'done':n===day?'today':scheduled.has(date)?'planned':'';
        return {key:n,label,mark:trained.has(n)?'✓':String(d),kind,
            aria:new Date(n*86400000).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'})+(trained.has(n)?', trained':'')};
    });
}

export function todayModel(screen){
    if(screen?.status==='training_screen_selection_required')return {state:'select',library:screen.library};
    if(screen?.status!=='training_screen_ready')return {state:'unavailable',reason:screen?.reason??'TRAINING_SCREEN_UNAVAILABLE'};
    const view=screen.view,plan=view.plan,next=view.nextSession,active=view.activeWorkout;
    const planName=screen.library?.find(p=>p.id===screen.selectedPlanId)?.name??'Saved training';
    const lastWeek=plan.weeks.at(-1)?.absoluteWeek;
    const base={planName,week:weekStrip(view),mode:view.mode?.mode??null};
    if(active){
        const rows=active.rows.filter(r=>r.kind==='working');
        const done=rows.filter(r=>r.status==='performed').length,left=rows.filter(r=>r.status==='pending').length;
        return {...base,state:'resume',kicker:'In progress',title:sessionTitle(next?.session??active.session),
            context:planName,metrics:[[done,'Sets logged'],[left,'Sets left']],primary:'Resume workout'};
    }
    if(!next){
        const complete=plan.weeks.length>0&&plan.weeks.every(w=>w.status==='completed');
        return {...base,state:complete?'complete':'none',kicker:complete?'Block complete':'Nothing scheduled',
            title:complete?'What next?':'No remaining workouts',context:planName};
    }
    const week=plan.weeks.find(w=>w.id===next.weekId);
    const seconds=week?.audit?.days?.find(d=>d.dayId===next.session.dayId)?.seconds;
    const exercises=next.session.exercises;
    const sets=exercises.reduce((n,e)=>n+e.sets,0);
    const firstUse=exercises.filter(e=>e.prescription?.loadStatus==='calibration_or_verified_history_required').length;
    return {...base,state:view.canStart?'start':'blocked',
        kicker:phaseTitle(next.phase)+' · week '+next.absoluteWeek+(lastWeek?' of '+lastWeek:''),
        title:sessionTitle(next.session),context:planName,
        metrics:[[exercises.length,'Exercises'],[sets,'Working sets'],...(Number.isFinite(seconds)?[['~'+Math.ceil(seconds/60)+' min','Estimated']]:[])],
        note:firstUse?firstUse+(firstUse===1?' exercise needs':' exercises need')+' a starting load — you\'ll set it in the review.':null,
        primary:'Review and start',
        outline:exercises.map(e=>({slotId:e.slotId,name:exerciseName(screen,e.exerciseId),dose:doseText(e),
            rir:e.prescription?.rir??null,firstUse:e.prescription?.loadStatus==='calibration_or_verified_history_required'}))};
}
