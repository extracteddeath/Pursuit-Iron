// The lifter's own lifts as both apps read and change them (own-lifts.mjs),
// through the training screen session: the web calls these directly, Android
// through the shared host (ownLifts, ownLiftOptions, reviewOwnLift, saveOwnLift).
import {ownLiftExerciseAllowed,ownLiftRow} from './own-lifts.mjs';
import {catalogExerciseEligible,displayName} from './catalog-contract.mjs';
import {exerciseName,sessionTitle} from './today-view.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {mainMuscleKey} from './editor-muscles.mjs';
import {barbellLimitDayText,barbellLimitOptionText} from './barbell-limit-note.mjs';

// The catalog and the lifter's own lifts made from a catalog lift, each as the
// lift it's based on with its own id and name (as the engine snapshots it).
export async function catalogOf(session,s){
    const d=await session.readProfileDashboard?.({workspaceRevision:s?.workspaceRevision});
    const own=(d?.status==='profile_dashboard_ready'?d.profile?.customExercises??[]:[]).filter(x=>!x.archived&&x.baseExerciseId).flatMap(x=>{
        const base=EXERCISES.find(e=>e.id===x.baseExerciseId);
        return base&&!base.flags?.barbell&&!base.flags?.bodyweight&&x.exerciseId.length<=80?[{...structuredClone(base),id:x.exerciseId,name:x.name,custom:true}]:[];
    });
    return [...EXERCISES,...own];
}

// Each day of the selected program with the lifts added to it, and what the
// next week not yet done asks of each.
export async function ownLiftsOf(session){
    const s=await session.read(),plan=s?.view?.plan;
    if(!plan)return {status:'own_lifts_unavailable',reason:'SELECTED_PLAN_REQUIRED'};
    const next=plan.weeks.find(w=>w.status!=='completed'),catalog=await catalogOf(session,s);
    const days=(next??plan.weeks.at(-1)).sessions.map((d,i)=>{
        const lifts=(plan.ownLifts??[]).filter(l=>l.dayId===d.dayId).map(l=>{
            const row=next&&ownLiftRow(plan,next,l,catalog);
            return {slotId:l.slotId,exerciseId:l.exerciseId,name:displayName(catalog.find(e=>e.id===l.exerciseId))??exerciseName(s,l.exerciseId),sets:l.sets,fromWeek:l.fromWeek,
                next:row?{sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,restSeconds:row.prescription.restSeconds}:null};
        });
        return {dayId:d.dayId,day:i+1,label:sessionTitle(d),lifts};
    });
    return {status:'own_lifts_ready',planId:plan.id,editable:!!next&&!s.view.activeWorkout&&!plan.continuous,days};
}
// A day's barbell lifts (the program's and the lifter's own) against its
// barbell limit, with one more lift (with) counted. A lift the lifter adds
// may pass the limit; the add says so.
function dayBarbell(plan,week,dayId,catalog,withId){
    const limit=week?.constructionLimits?.days?.find(d=>d.dayId===dayId)?.maxBarbellVisits;
    if(!Number.isSafeInteger(limit))return null;
    const ids=new Set([...(week.sessions.find(d=>d.dayId===dayId)?.exercises??[]).map(e=>e.exerciseId),
        ...(plan.ownLifts??[]).filter(l=>l.dayId===dayId&&week.absoluteWeek>=l.fromWeek).map(l=>l.exerciseId),...(withId?[withId]:[])]);
    const lifts=[...ids].filter(id=>catalog.find(e=>e.id===id)?.flags?.barbell).length;
    return lifts>limit?{lifts,limit}:null;
}
// What can be added to a day: lifts with their own load that the default gym
// has the equipment for and that aren't on that day already.
export async function ownLiftOptionsOf(session,{dayId}={}){
    const s=await session.read(),plan=s?.view?.plan,next=plan?.weeks.find(w=>w.status!=='completed');
    const day=next?.sessions.find(d=>d.dayId===dayId);
    if(!day)return {status:'own_lift_options_unavailable',reason:'UNKNOWN_PROGRAM_DAY',options:[]};
    const dash=await session.readGymDashboard({workspaceRevision:s.workspaceRevision}),reg=dash?.registry;
    // The default gym's equipment, else the program's; with neither known, the
    // engine checks the lift when it's saved.
    const known=reg?.gyms?.find(g=>g.id===reg.defaultGymId)?.equipment??plan.constructionRecipe?.input?.equipment;
    const gear=Array.isArray(known)&&known.length?new Set(known):null;
    const have=new Set([...day.exercises.map(e=>e.exerciseId),...(plan.ownLifts??[]).filter(l=>l.dayId===dayId).map(l=>l.exerciseId)]);
    const catalog=await catalogOf(session,s);
    const options=catalog.filter(e=>ownLiftExerciseAllowed(e)&&!have.has(e.id)&&(!gear||catalogExerciseEligible(e,gear,true,new Set())))
        .map(e=>{const over=e.flags?.barbell?dayBarbell(plan,next,dayId,catalog,e.id):null;
            return {exerciseId:e.id,name:e.name,mine:e.custom===true,muscle:mainMuscleKey(e),muscles:Object.keys(e.muscles??{}).filter(k=>e.muscles[k].role==='primary'),
                ...(over?{barbellLimit:over,barbellLimitText:barbellLimitOptionText(over).replace(' today',' on this day')}:{})};})
        .sort((a,b)=>Number(b.mine)-Number(a.mine)||a.name.localeCompare(b.name));
    return {status:'own_lift_options_ready',dayId,options};
}
const review=async(session,edit)=>{
    const s=await session.read();
    return session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'edit_own_lifts',ownLiftEdit:edit});
};
// What an add or remove would do to the day's length in each week still to
// come, against the program's session length. Nothing is saved.
export async function reviewOwnLiftOf(session,edit){
    const r=await review(session,edit),s=await session.read();
    if(r?.status!=='operation_review')return {status:'own_lift_refused',reason:r?.reason??r?.status??'REFUSED'};
    const d=r.proposal.diff[0],min=x=>x===null?null:Math.round(x/60);
    const catalog=await catalogOf(session,s),name=displayName(catalog.find(e=>e.id===d.lift.exerciseId))??exerciseName(s,d.lift.exerciseId);
    const plan=s?.view?.plan,next=plan?.weeks.find(w=>w.status!=='completed');
    const over=d.action==='add'&&catalog.find(e=>e.id===d.lift.exerciseId)?.flags?.barbell?dayBarbell(plan,next,d.lift.dayId,catalog,d.lift.exerciseId):null;
    return {status:'own_lift_review',action:d.action,name,lift:d.lift,...(over?{barbellLimit:over,barbellLimitText:barbellLimitDayText(over)}:{}),
        weeks:d.dayLength.map(w=>({absoluteWeek:w.absoluteWeek,phase:w.phase,beforeMinutes:min(w.beforeSeconds),afterMinutes:min(w.afterSeconds),limitMinutes:min(w.maximumSeconds)}))};
}
// The same edit, reviewed and saved.
export async function saveOwnLiftOf(session,edit){
    const r=await review(session,edit);
    if(r?.status!=='operation_review')return {status:'own_lift_refused',reason:r?.reason??r?.status??'REFUSED'};
    const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
    return a?.status==='transaction_committed'?{status:'own_lift_saved',slotId:r.proposal.diff[0].lift.slotId}:{status:'own_lift_refused',reason:a?.reason??a?.status??'REFUSED'};
}
