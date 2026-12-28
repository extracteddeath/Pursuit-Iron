// Every week of the selected program as plain values: its block, its days,
// sets planned and done, and the sets each muscle gets. Read-only. A native
// Plan or Progress screen draws these instead of working them out itself.
// Planned sets and muscles come from the plan and its audit; done sets are
// the performed working sets in completed workouts of that plan week.
import {phaseTitle,sessionTitle,exerciseName,doseText} from './today-view.mjs';
import {muscleRows} from './muscle-rows.mjs';
import {sessionWithOwnLifts,weekLedgersWithOwnLifts,ownLiftSeconds} from './own-lifts.mjs';
import {sessionWithWeekSwap,weekLedgersWithWeekSwaps} from './week-swaps.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const MUSCLES=[['chest','Chest'],['back','Back'],['quads','Quads'],['hamstrings','Hamstrings'],['glutes','Glutes'],
    ['front_delts','Front delts'],['side_delts','Side delts'],['rear_delts','Rear delts'],['biceps','Biceps'],['triceps','Triceps'],
    ['forearms','Forearms'],['traps','Traps'],['calves','Calves'],['core','Abs'],['adductors','Adductors'],['abductors','Abductors']];
const setsOf=s=>s.exercises.reduce((n,x)=>n+x.sets,0);

// The program's blocks over its weeks, in order: number, title (its phase; a
// recovery block is the deload), first and last week (1-based), and whether
// it holds currentId's week. Both apps draw these over the week chips.
export function planBlocks(weeks,currentId=null){
    const out=[];
    (weeks??[]).forEach((w,i)=>{
        const last=out.at(-1);
        if(last&&w.blockId&&w.blockId===weeks[last.toWeek-1].blockId){last.toWeek=i+1;last.current||=w.id===currentId;}
        else out.push({n:out.length+1,title:w.phase==='recovery'?'Deload':phaseTitle(w.phase),fromWeek:i+1,toWeek:i+1,current:w.id===currentId});
    });
    return out;
}

// catalog: what own lifts are found in (the catalog and the lifter's lifts made
// from it); the plain catalog when the host gives none.
export function planWeeks(screen,workouts=[],catalog=EXERCISES){
    const v=screen?.view,plan=v?.plan;
    if(screen?.status!=='training_screen_ready'||!plan)return {status:'plan_weeks_unavailable',planId:null,weeks:[]};
    const entries=plan.calendar?.entries??[],next=v.nextSession,done=new Map();
    for(const w of workouts){
        if(w.freestyle||w.planId!==plan.id)continue;
        done.set(w.weekId,(done.get(w.weekId)??0)+w.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual).length);
    }
    const current=next?.weekId??v.activeWorkout?.issuance?.weekId??null,blocks=planBlocks(plan.weeks,current);
    const blockOf=i=>blocks.find(b=>i+1>=b.fromWeek&&i+1<=b.toWeek);
    return {status:'plan_weeks_ready',planId:plan.id,blocks,weeks:plan.weeks.map((w,i)=>({
        week:i+1,id:w.id,phase:phaseTitle(w.phase),blockId:w.blockId??null,block:blockOf(i).n,blockTitle:blockOf(i).title,current:w.id===current,
        planned:w.sessions.reduce((n,s)=>n+setsOf(sessionWithOwnLifts(plan,w,s,catalog)),0),done:done.get(w.id)??0,
        muscles:muscleRows(weekLedgersWithWeekSwaps(plan,w,weekLedgersWithOwnLifts(plan,w,catalog),catalog),MUSCLES).map(r=>({id:r.k,name:r.m,direct:r.dv,credited:r.fv,minimum:r.mev})),
        days:w.sessions.map(engine=>{
            // The day as it is issued: the engine's rows, then the lifter's own lifts.
            // A day still to come in a week under way takes its saved swap (week-swaps.mjs).
            const s=sessionWithOwnLifts(plan,w,sessionWithWeekSwap(plan,w,engine,catalog),catalog),e=entries.find(x=>x.weekId===w.id&&x.dayId===s.dayId),audited=w.audit?.days?.find(d=>d.dayId===s.dayId)?.seconds,
                secs=Number.isFinite(audited)?audited+s.exercises.slice(engine.exercises.length).reduce((n,x)=>n+ownLiftSeconds(x),0):audited;
            return {dayId:s.dayId,title:sessionTitle(s),lifts:s.exercises.length,sets:setsOf(s),minutes:Number.isFinite(secs)?Math.ceil(secs/60):null,
                done:e?.status==='completed',next:w.id===next?.weekId&&s.dayId===next?.session?.dayId,date:e?.completedOn??e?.date??null,
                preview:s.exercises.map(x=>({name:exerciseName(screen,x.exerciseId),dose:doseText(x),slotId:x.slotId,exerciseId:x.exerciseId}))};
        })}))};
}

// planWeeks with the selected program's finished workouts, every page of
// them, on one workspace revision: the read both apps' Plan and Progress use.
export async function readPlanWeeks(session,screen,catalog=EXERCISES){
    const planId=screen?.view?.plan?.id,workouts=[];
    if(!planId)return planWeeks(screen);
    for(let offset=0,more=true;more;offset+=50){
        const page=await session.readHistory({workspaceRevision:screen.workspaceRevision,offset,limit:50,filter:{planId}});
        // A program with no finished workout yet has no history: nothing done.
        if(page?.reason==='HISTORY_PLAN_UNAVAILABLE')break;
        if(page?.status!=='training_history_ready')return {status:'plan_weeks_unavailable',reason:page?.reason??'HISTORY_UNAVAILABLE',planId,weeks:[]};
        workouts.push(...page.workouts);more=page.hasMore===true&&page.workouts.length>0;
    }
    return planWeeks(screen,workouts,catalog);
}
