// The next workout before it starts, and the one under way, as plain values for
// Today and its preview in both apps. Read-only. A shorter workout is worked out
// by the engine's own short-session rules, so a preview matches what Start then
// opens. It needs no start review, which would first ask for a weight for every
// lift that has none.
import {exerciseName,doseText,liftDetail,sessionTitle,METHODS,methodKey} from './today-view.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {planCustomCatalog} from './custom-exercise-catalog.mjs';
import {reviewShortSession} from './short-session.mjs';
import {todaySwappable,swappedFrom,mainLift} from './today-swap.mjs';

const TOO_SHORT=['PROTECTED_WORK_EXCEEDS_TIME_BUDGET','NO_PRODUCTIVE_WORK_FITS'];
export const PREVIEW_MINUTES=Object.freeze([45,30,20]);
const BUSY=/PENDING|STALE_OR_ACTIVE|START_REVIEW_INVALIDATED/;
const seconds=(e,n)=>n?e.setupSeconds+n*e.activeSeconds+(n-1)*e.prescription.restSeconds+(e.prescription.advancedTechnique?.extraSeconds??0):0;

// {status:'preview_ready', title, seconds, sets, lifts, lengths}. lengths holds
// one entry per asked length: 'fits' (the whole workout already fits),
// 'shorter' (seconds, sets, and sets per slot), 'too_short', or 'unavailable'
// when the engine can't shorten this workout.
export async function readSessionPreview(session,{minutes=PREVIEW_MINUTES,live=()=>true}={}){
    const ask=async fn=>{let r;for(let i=0;i<20&&live();i++){r=await fn();if(!BUSY.test(String(r?.reason??'')))break;await new Promise(x=>setTimeout(x,150));}return r;};
    const s=await ask(()=>session.read()),next=s?.view?.nextSession;
    if(s?.status!=='training_screen_ready')return {status:'preview_unavailable',reason:s?.reason??'TRAINING_SCREEN_UNAVAILABLE'};
    if(s.view.activeWorkout||s.freestyleView?.activeWorkout)return {status:'preview_unavailable',reason:'WORKOUT_IN_PROGRESS'};
    if(!next?.session?.exercises?.length)return {status:'preview_unavailable',reason:'NO_NEXT_SESSION'};
    const day=next.session,saved=(day.executionGroups??[]).reduce((n,g)=>n+(g.schedule?.savedSeconds??0),0);
    const plan=s.view.plan,week=plan?.weeks?.find(w=>w.id===next.weekId);
    const overheadSeconds=week?.audit?.days?.find(d=>d.dayId===day.dayId)?.overheadSeconds??420; // warm-up and set-up
    const total=overheadSeconds+day.exercises.reduce((n,e)=>n+seconds(e,e.sets),0)-saved;
    const swappable=todaySwappable(s);
    const lifts=day.exercises.map((e,i)=>({n:i+1,swap:swappable.has(e.slotId),main:mainLift(e),swapped:swappedFrom(s,e),slotId:e.slotId,exerciseId:e.exerciseId,name:exerciseName(s,e.exerciseId),sets:e.sets,dose:liftDetail(e),
        rir:Number.isFinite(e.prescription?.rir)?e.prescription.rir:null,restSeconds:e.prescription.restSeconds,seconds:seconds(e,e.sets),
        method:METHODS[methodKey(e.prescription)]??null}));
    const catalog=plan?planCustomCatalog(plan,EXERCISES)??EXERCISES:EXERCISES;
    const lengths=minutes.map(m=>{
        if(total<=m*60)return {minutes:m,status:'fits',seconds:total,sets:lifts.reduce((n,l)=>n+l.sets,0)};
        const short=reviewShortSession({session:day,protectedSlotIds:week?.protectedSlotIds,catalog,focus:plan?.preferences?.focus??[],maximumMinutes:m,overheadSeconds});
        if(short.status!=='short_session_review')return {minutes:m,status:TOO_SHORT.includes(short.reason)?'too_short':'unavailable',reason:short.reason??null};
        return {minutes:m,status:'shorter',seconds:short.estimatedSeconds,sets:short.selections.reduce((n,x)=>n+x.selectedSets,0),
            keep:Object.fromEntries(short.selections.map(x=>[x.slotId,x.selectedSets]))};
    });
    return {status:'preview_ready',workspaceRevision:s.workspaceRevision,title:sessionTitle(day),seconds:total,sets:lifts.reduce((n,l)=>n+l.sets,0),lifts,lengths};
}

// The workout under way, lift by lift, in its own order; null without one. sets
// counts done and still to do: 0 for a lift that a shorter workout left out.
export function workoutProgress(screen){
    const active=screen?.freestyleView?.activeWorkout??screen?.view?.activeWorkout;
    if(!active)return null;
    const by=new Map();
    for(const row of active.rows??[]){
        if(row.kind!=='working')continue;
        const id=row.identity?.slotId;
        if(!by.has(id))by.set(id,[]);
        by.get(id).push(row);
    }
    const num=x=>Number.isFinite(x)?String(Math.round(x*100)/100):null;
    const lifts=[...by].map(([slotId,rows],i)=>{
        const done=rows.filter(r=>r.status==='performed'),next=rows.find(r=>r.status==='pending'),t=next?.target??next?.issuedTarget,last=done.at(-1)?.actual;
        const reps=Array.isArray(t?.reps)?[...new Set(t.reps)].join('–'):t?.reps;
        return {n:i+1,slotId,exerciseId:rows[0].identity?.exerciseId,name:exerciseName(screen,rows[0].identity?.exerciseId),done:done.length,sets:done.length+rows.filter(r=>r.status==='pending').length,
            left:rows.filter(r=>r.status==='pending').length,
            next:next?[t?.load>0&&num(t.load)+' '+(t.unit??'lb'),reps!=null&&reps+' reps',Number.isFinite(t?.rir)&&t.rir+' RIR'].filter(Boolean).join(' · '):null,
            last:last?[last.load>0&&num(last.load)+' '+(last.unit??t?.unit??'lb'),last.reps+' reps'].filter(Boolean).join(' × '):null};
    });
    const current=lifts.find(l=>l.left>0&&l.done>0)??lifts.find(l=>l.left>0)??null;
    return {workoutId:active.workoutId,revision:active.revision,lifts,currentSlotId:current?.slotId??null,
        done:lifts.reduce((n,l)=>n+l.done,0),sets:lifts.reduce((n,l)=>n+l.sets,0),
        volume:Math.round((active.rows??[]).reduce((n,r)=>n+(r.kind==='working'&&r.status==='performed'&&Number.isFinite(r.actual?.load)?r.actual.load*(r.actual.reps??0):0),0))};
}
