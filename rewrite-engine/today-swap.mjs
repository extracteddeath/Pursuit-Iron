// Swapping a lift right from Today, for both apps. Haiden, Dec 29: "The ai
// studio one has the ability to swap from the today screen."
//
// The swap is for the next workout alone. It is kept beside the program
// (week-swaps.mjs), so Today, Plan, the preview and the started workout read
// the same lift, and the program's own weeks stay as they are.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {rankReviewedSwaps} from './substitution-purpose.mjs';
import {swappableLift} from './exercise-alternatives.mjs';
import {exerciseName} from './today-view.mjs';

const no=(reason,why)=>({status:'today_lift_not_swapped',reason:reason??'SWAP_REFUSED',why});
const WHY={
    SESSION_SUBSTITUTION_CANDIDATE_INELIGIBLE:'That lift doesn\'t fit this workout.',
    SESSION_SUBSTITUTION_DOSE_OR_TIME_REFUSED:'That lift would make the workout run past its time.',
    WEEK_SWAP_DAY_NOT_OPEN:'This workout has started already.',
    ACTIVE_WORKOUT_LOCK:'Finish the workout you have open first.',
};
const why=r=>WHY[r]??'The engine couldn\'t make this swap.';
const PHASES=['foundation','hypertrophy_accumulation','mixed_accumulation'];
// The lift the program has in this slot of the next workout.
export function plannedLift(plan,next,slotId){
    return plan?.weeks?.find(w=>w.id===next?.weekId)?.sessions.find(d=>d.dayId===next?.session?.dayId)?.exercises.find(e=>e.slotId===slotId)??null;
}
// The name of the lift that e, a row of the next workout, stands in for; else null.
export function swappedFrom(screen,e){
    const p=plannedLift(screen?.view?.plan,screen?.view?.nextSession,e?.slotId);
    return p&&p.exerciseId!==e.exerciseId?exerciseName(screen,p.exerciseId):null;
}
// Which lifts of the next workout have a swap button: the ones the engine can
// swap for one workout (not the main lifts, and not in a deload or a peak).
export function todaySwappable(screen){
    const plan=screen?.view?.plan,next=screen?.view?.nextSession,week=plan?.weeks?.find(w=>w.id===next?.weekId);
    if(!week||!week.constructionLimits?.swapPolicy||week.volumeExperiment||week.accessoryRecoverySlotIds?.length||!PHASES.includes(week.phase)||
        plan.customCatalogSnapshots||plan.legacyPercentageMigration||screen.view.activeWorkout||screen.freestyleView?.activeWorkout||screen.selectionLocked)return new Set();
    return new Set(next.session.exercises.map(e=>plannedLift(plan,next,e.slotId)).filter(e=>swappableLift(e,week,week.sessions.find(d=>d.dayId===next.session.dayId))).map(e=>e.slotId));
}

// What the engine takes in place of one lift of the next workout, best first.
// A lift already swapped starts with the one the program has.
export async function todaySwapOptions(session,{slotId}={}){
    const none=reason=>({status:'swap_options_unavailable',reason,options:[]});
    const s=await session.read(),n=s?.view?.nextSession;
    if(s?.status!=='training_screen_ready'||!n)return none(s?.reason??'NO_NEXT_SESSION');
    const r=await session.readExerciseAlternatives({workspaceRevision:s.workspaceRevision,weekId:n.weekId,dayId:n.session.dayId,slotId});
    if(r?.status!=='swap_review_ready')return none(r?.reason??'SWAP_REFUSED');
    const option=id=>({exerciseId:id,name:exerciseName(s,id),equipment:[...(EXERCISES.find(e=>e.id===id)?.equipment??[])]});
    const shown=n.session.exercises.find(e=>e.slotId===slotId),planned=plannedLift(s.view.plan,n,slotId);
    const taken=new Set(n.session.exercises.map(e=>e.exerciseId)),options=[];
    for(const c of r.candidates.filter(c=>!taken.has(c.exerciseId)).slice(0,20)){
        const v=await session.reviewSessionOnlySubstitution({workspaceRevision:s.workspaceRevision,choice:{slotId,exerciseId:c.exerciseId}});
        if(v?.status==='session_substitution_review')options.push(option(c.exerciseId));
    }
    const p=planned?.prescription??shown?.prescription,reps=p?.reps;
    const repRange=Number.isSafeInteger(reps)?[reps,reps]:Array.isArray(reps)?reps:null;
    const ranked=rankReviewedSwaps(planned?.exerciseId??shown?.exerciseId,options,{repRange,protectedLift:!!p?.strengthScheme});
    const back=planned&&shown&&planned.exerciseId!==shown.exerciseId?[{...option(planned.exerciseId),planned:true}]:[];
    return {status:'swap_options_ready',slotId,options:[...back,...ranked]};
}

// Swaps one lift of the next workout. undo is the call that takes it back.
export async function swapTodayLift(session,{slotId,exerciseId}={}){
    const s=await session.read(),n=s?.view?.nextSession;
    if(s?.status!=='training_screen_ready'||!n)return no(s?.reason??'NO_NEXT_SESSION','There is no workout to swap a lift in.');
    if(s.view.activeWorkout||s.freestyleView?.activeWorkout)return no('ACTIVE_WORKOUT_LOCK',WHY.ACTIVE_WORKOUT_LOCK);
    const from=n.session.exercises.find(e=>e.slotId===slotId)?.exerciseId;
    if(!from)return no('LIFT_NOT_FOUND','That lift isn\'t in this workout any more.');
    if(from===exerciseId)return no('SAME_LIFT','That lift is already in this workout.');
    const r=await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'edit_week_swaps',
        weekSwapEdit:{action:'set',weekId:n.weekId,dayId:n.session.dayId,slotId,exerciseId}});
    const a=r?.status==='operation_review'?await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint}):null;
    if(a?.status!=='transaction_committed')return no(r?.reason??a?.reason,why(r?.reason??a?.reason));
    const after=(await session.read())?.view?.nextSession?.session?.exercises.find(e=>e.slotId===slotId)?.exerciseId;
    if(after!==exerciseId)return no('SWAP_NOT_SHOWN',why());
    const planned=plannedLift(s.view.plan,n,slotId)?.exerciseId;
    return {status:'today_lift_swapped',slotId,exerciseId,name:exerciseName(s,exerciseId),from:exerciseName(s,from),
        text:exerciseId===planned?exerciseName(s,exerciseId)+' is back in this workout':exerciseName(s,exerciseId)+' for this workout only',
        undo:{slotId,exerciseId:from}};
}
