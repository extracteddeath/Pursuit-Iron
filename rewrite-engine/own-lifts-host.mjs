// The lifter's own lifts as both apps read and change them (own-lifts.mjs),
// through the training screen session: the web calls these directly, Android
// through the shared host (ownLifts, ownLiftOptions, reviewOwnLift, saveOwnLift).
import {ownLiftExerciseAllowed,ownLiftRow} from './own-lifts.mjs';
import {catalogExerciseEligible} from './catalog-contract.mjs';
import {exerciseName,sessionTitle} from './today-view.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

// Each day of the selected program with the lifts added to it, and what the
// next week not yet done asks of each.
export async function ownLiftsOf(session){
    const s=await session.read(),plan=s?.view?.plan;
    if(!plan)return {status:'own_lifts_unavailable',reason:'SELECTED_PLAN_REQUIRED'};
    const next=plan.weeks.find(w=>w.status!=='completed');
    const days=(next??plan.weeks.at(-1)).sessions.map((d,i)=>{
        const lifts=(plan.ownLifts??[]).filter(l=>l.dayId===d.dayId).map(l=>{
            const row=next&&ownLiftRow(plan,next,l,EXERCISES);
            return {slotId:l.slotId,exerciseId:l.exerciseId,name:exerciseName(s,l.exerciseId),sets:l.sets,fromWeek:l.fromWeek,
                next:row?{sets:row.sets,reps:row.prescription.reps,rir:row.prescription.rir,restSeconds:row.prescription.restSeconds}:null};
        });
        return {dayId:d.dayId,day:i+1,label:sessionTitle(d),lifts};
    });
    return {status:'own_lifts_ready',planId:plan.id,editable:!!next&&!s.view.activeWorkout&&!plan.continuous,days};
}
// What can be added to a day: lifts with their own load that the default gym
// has the equipment for and that aren't on that day already.
export async function ownLiftOptionsOf(session,{dayId}={}){
    const s=await session.read(),plan=s?.view?.plan,next=plan?.weeks.find(w=>w.status!=='completed');
    const day=next?.sessions.find(d=>d.dayId===dayId);
    if(!day)return {status:'own_lift_options_unavailable',reason:'UNKNOWN_PROGRAM_DAY',options:[]};
    const dash=await session.readGymDashboard({workspaceRevision:s.workspaceRevision}),reg=dash?.registry;
    const gear=new Set(reg?.gyms?.find(g=>g.id===reg.defaultGymId)?.equipment??plan.constructionRecipe?.input?.equipment??[]);
    const have=new Set([...day.exercises.map(e=>e.exerciseId),...(plan.ownLifts??[]).filter(l=>l.dayId===dayId).map(l=>l.exerciseId)]);
    const options=EXERCISES.filter(e=>ownLiftExerciseAllowed(e)&&!have.has(e.id)&&catalogExerciseEligible(e,gear,true,new Set()))
        .map(e=>({exerciseId:e.id,name:e.name,muscles:Object.keys(e.muscles??{}).filter(k=>e.muscles[k].role==='primary')}))
        .sort((a,b)=>a.name.localeCompare(b.name));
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
    return {status:'own_lift_review',action:d.action,name:exerciseName(s,d.lift.exerciseId),lift:d.lift,
        weeks:d.dayLength.map(w=>({absoluteWeek:w.absoluteWeek,phase:w.phase,beforeMinutes:min(w.beforeSeconds),afterMinutes:min(w.afterSeconds),limitMinutes:min(w.maximumSeconds)}))};
}
// The same edit, reviewed and saved.
export async function saveOwnLiftOf(session,edit){
    const r=await review(session,edit);
    if(r?.status!=='operation_review')return {status:'own_lift_refused',reason:r?.reason??r?.status??'REFUSED'};
    const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
    return a?.status==='transaction_committed'?{status:'own_lift_saved',slotId:r.proposal.diff[0].lift.slotId}:{status:'own_lift_refused',reason:a?.reason??a?.status??'REFUSED'};
}
