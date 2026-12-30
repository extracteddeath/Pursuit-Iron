// The lifts that can take one's place in the next workout, and the swap itself,
// for both apps (today-swap.mjs says which lifts have a swap button).
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {rankReviewedSwaps} from './substitution-purpose.mjs';
import {gearAllows} from './gym-gear.mjs';
import {changeableMainLift,mainLiftOnDay} from './main-lift-versions.mjs';
import {defaultGear,lastSets,mainLiftOptions,mainMuscle,swapProgramLift} from './program-editor-host.mjs';
import {bannedIdsOf} from './lift-bans-host.mjs';
import {exerciseName} from './today-view.mjs';
import {plannedLift,programLiftId} from './today-swap.mjs';

// The engine answers one thing at a time, and Today reads several when it
// opens: an answer refused only for that is asked again.
async function free(ask){
    let r;for(let i=0;i<40;i++){r=await ask();if(r?.reason!=='TRAINING_COMMAND_PENDING')break;await new Promise(x=>setTimeout(x,150));}
    return r;
}
// Which weeks have it: a block's line-up can leave some out.
const weeksText=w=>w.length<2?'week '+w[0]:w.length>2&&w.at(-1)-w[0]===w.length-1?'weeks '+w[0]+' to '+w.at(-1):'weeks '+w.slice(0,-1).join(', ')+' and '+w.at(-1);
const no=(reason,why)=>({status:'today_lift_not_swapped',reason:reason??'SWAP_REFUSED',why});
const WHY={
    SESSION_SUBSTITUTION_CANDIDATE_INELIGIBLE:'That lift doesn\'t fit this workout.',
    WEEK_SWAP_DAY_NOT_OPEN:'This workout has started already.',
    ACTIVE_WORKOUT_LOCK:'Finish the workout you have open first.',
};
const why=(r,detail)=>r==='SESSION_SUBSTITUTION_DOSE_OR_TIME_REFUSED'?(detail?.issues?.length&&detail.issues.every(i=>i.startsWith('DOSE:'))?
    'That lift would leave a muscle with too few or too many sets this week.':'That lift would make the workout run past its time.'):WHY[r]??'The engine couldn\'t make this swap.';

// The week a change to the program starts from: this one while none of it is
// done, else the next one of its block that still has the lift. The days left
// this week take the same change (program-editor-host.mjs). Null in a block's
// last week: there is nothing after this workout to change.
// A main lift changes in the whole program, so any later week will do.
function programWeek(plan,next,slotId){
    const here=plan?.weeks.find(w=>w.id===next.weekId);if(!here)return null;
    const main=changeableMainLift(plan,plannedLift(plan,next,slotId)),shownId=next.session.exercises.find(e=>e.slotId===slotId)?.exerciseId;
    return plan.weeks.find(w=>w.blockId===here.blockId&&w.absoluteWeek>=here.absoluteWeek&&w.status==='planned'&&
        mainLiftOnDay(w.sessions.find(d=>d.dayId===next.session.dayId),slotId,shownId))??(main?plan.weeks.find(w=>w.status==='planned'&&
        mainLiftOnDay(w.sessions.find(d=>d.dayId===next.session.dayId),slotId,shownId)):null)??null;
}

// What the engine takes in place of one lift of the next workout, best first.
// A lift already swapped starts with the one the program has.
export async function todaySwapOptions(session,{slotId}={}){
    const none=reason=>({status:'swap_options_unavailable',reason,options:[]});
    const s=await free(()=>session.read()),n=s?.view?.nextSession;
    if(s?.status!=='training_screen_ready'||!n)return none(s?.reason??'NO_NEXT_SESSION');
    const own0=plannedLift(s.view.plan,n,slotId);
    if(changeableMainLift(s.view.plan,own0)){
        const shown=n.session.exercises.find(e=>e.slotId===slotId)??own0,prog=programLiftId(s.view.plan,n,slotId,shown.exerciseId);
        return {status:'swap_options_ready',slotId,program:!!programWeek(s.view.plan,n,slotId),mainLift:true,
            options:(await mainLiftOptions(session,s,s.view.plan.weeks.find(w=>w.id===n.weekId),n.session,shown)).map(o=>o.exerciseId===prog?{...o,planned:true}:o).sort((a,b)=>!!b.planned-!!a.planned)};
    }
    const r=await free(()=>session.readExerciseAlternatives({workspaceRevision:s.workspaceRevision,weekId:n.weekId,dayId:n.session.dayId,slotId}));
    if(r?.status!=='swap_review_ready')return none(r?.reason??'SWAP_REFUSED');
    // Lifts the gym has the equipment for and the lifter hasn't banned, as the editor's list.
    const byId=new Map(EXERCISES.map(e=>[e.id,e])),gear=await free(()=>defaultGear(session,s)),banned=new Set(await bannedIdsOf(session)),
        fits=id=>!banned.has(id)&&(!gear||!byId.has(id)||gearAllows(byId.get(id),gear));
    const last=await lastSets(session,s,r.candidates.map(c=>c.exerciseId));
    const option=id=>({exerciseId:id,name:exerciseName(s,id),equipment:[...(byId.get(id)?.equipment??[])],
        muscle:mainMuscle(byId.get(id)),last:last.get(id)??null});
    const shown=n.session.exercises.find(e=>e.slotId===slotId),planned=plannedLift(s.view.plan,n,slotId);
    const taken=new Set(n.session.exercises.map(e=>e.exerciseId)),options=[];
    for(const c of r.candidates.filter(c=>!taken.has(c.exerciseId)&&fits(c.exerciseId)).slice(0,20)){
        const v=await free(()=>session.reviewSessionOnlySubstitution({workspaceRevision:s.workspaceRevision,ahead:true,choice:{slotId,exerciseId:c.exerciseId}}));
        if(v?.status==='session_substitution_review')options.push(option(c.exerciseId));
    }
    const p=planned?.prescription??shown?.prescription,reps=p?.reps;
    const repRange=Number.isSafeInteger(reps)?[reps,reps]:Array.isArray(reps)?reps:null;
    const ranked=rankReviewedSwaps(planned?.exerciseId??shown?.exerciseId,options,{repRange,protectedLift:!!p?.strengthScheme});
    const own=programLiftId(s.view.plan,n,slotId,shown?.exerciseId),back=own&&shown&&own!==shown.exerciseId?[{...option(own),planned:true}]:[];
    return {status:'swap_options_ready',slotId,program:!!programWeek(s.view.plan,n,slotId),options:[...back,...ranked]};
}

// Swaps one lift of the next workout, for it alone or (scope 'program') for
// this workout and the rest of the block, as the program editor does it.
// undo is the call that takes it back.
export async function swapTodayLift(session,{slotId,exerciseId,scope='today',operationId=null}={}){
    const s=await free(()=>session.read()),n=s?.view?.nextSession,all=scope==='program';
    if(s?.status!=='training_screen_ready'||!n)return no(s?.reason??'NO_NEXT_SESSION','There is no workout to swap a lift in.');
    if(s.view.activeWorkout||s.freestyleView?.activeWorkout)return no('ACTIVE_WORKOUT_LOCK',WHY.ACTIVE_WORKOUT_LOCK);
    const from=n.session.exercises.find(e=>e.slotId===slotId)?.exerciseId,planned=programLiftId(s.view.plan,n,slotId,n.session.exercises.find(e=>e.slotId===slotId)?.exerciseId);
    if(!from)return no('LIFT_NOT_FOUND','That lift isn\'t in this workout any more.');
    if(from===exerciseId&&(!all||planned===exerciseId))return no('SAME_LIFT','That lift is already in this workout.');
    // A main lift changed in the program takes its new version's slot.
    let at=slotId;
    const shown=async()=>{const e=mainLiftOnDay((await free(()=>session.read()))?.view?.nextSession?.session,slotId,from);at=e?.slotId??slotId;return e?.exerciseId;};
    let weeks=[],peak=null;
    if(all){
        // Undo right after: the engine takes its own last change back.
        const back=operationId?await free(()=>session.undoPlanSettings({workspaceRevision:s.workspaceRevision,accepted:true,operationId})):null;
        if(!/^transaction_(undone|committed)$/.test(back?.status??'')){
            const w=programWeek(s.view.plan,n,slotId);
            if(!w)return no('NO_LATER_WEEK','No later week of this block has that lift. Swap it for today only.');
            const there=mainLiftOnDay(w.sessions.find(d=>d.dayId===n.session.dayId),slotId,from);
            const r=there.exerciseId===exerciseId?{status:'program_changed',weeks:[],operationId:null}:await swapProgramLift(session,{weekId:w.id,dayId:n.session.dayId,slotId:there.slotId,exerciseId});
            if(r.status!=='program_changed')return no(r.reason,r.why);
            weeks=r.weeks;operationId=r.operationId;peak=r.kept?.some(k=>/^peak weeks/.test(k.why))?there.exerciseId:null;
        }else operationId=null;
    }
    // This workout too, when the program's change didn't reach it (its own swap stood in the way).
    if(!all||await shown()!==exerciseId){
        const now=await free(()=>session.read()),r=await free(()=>session.reviewPlanSettings({workspaceRevision:now.workspaceRevision,kind:'edit_week_swaps',
            weekSwapEdit:{action:'set',weekId:n.weekId,dayId:n.session.dayId,slotId:at,exerciseId}}));
        const a=r?.status==='operation_review'?await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint}):null;
        if(a?.status!=='transaction_committed'&&!all)return no(r?.reason??a?.reason,why(r?.reason??a?.reason,r?.detail));
        if(a?.status==='transaction_committed')operationId=null;
    }
    if(await shown()!==exerciseId)return no('SWAP_NOT_SHOWN',all?'The program has it from its next week, but this workout couldn\'t take it.':why());
    const name=exerciseName(s,exerciseId),span=[...new Set(weeks)].sort((a,b)=>a-b);
    return {status:'today_lift_swapped',slotId:at,exerciseId,scope:all?'program':'today',name,from:exerciseName(s,from),
        text:all?name+(span.length?' in your program, '+weeksText(span)+(peak?'. Peak weeks keep '+exerciseName(s,peak)+'.':''):' is back in your program'):
            exerciseId===planned?name+' is back in this workout':name+' for this workout only',
        undo:{slotId:at,exerciseId:from,scope:all?'program':'today',...(all&&operationId?{operationId}:{})}};
}
