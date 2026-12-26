// A lift's goal: the one-rep max the lifter is working towards, against the
// best one their logged sets point to. A goal belongs to one machine or bar,
// like every record (training-profile.mjs exercise_goal). Both apps show this
// view; it never changes a weight the engine picks.
import {exerciseName} from './today-view.mjs';

const num=n=>Number(n.toFixed(1)).toLocaleString('en-US');

/** scope: a performance scope; records and goal: that scope's, from readPerformanceDashboard. */
export function liftGoalView({scope,records={},goal=null}){
    if(!scope)return {status:'lift_goal_ready',can:false,target:null,best:null,percent:null,reached:false,title:'Goal',text:'Log this lift once, then set a goal for it.',suggestion:null,unit:null,scopeId:null};
    const unit=scope.unit,best=records.estimated1RM?records.estimated1RM.value/100:null,target=goal?.targetLoad??null;
    const step=unit==='kg'?2.5:5,suggestion=best?Math.ceil(best*1.05/step)*step:null;
    const base={status:'lift_goal_ready',can:true,scopeId:scope.id,unit,target,best,suggestion,reached:false,percent:null};
    if(target===null)return {...base,title:'Set a goal',text:best?'Best so far: about '+num(best)+' '+unit+' for one rep.':'No one-rep estimate yet. Sets of up to 12 reps give one.'};
    const title='Goal · '+num(target)+' '+unit;
    if(best===null)return {...base,title,percent:0,text:'No one-rep estimate yet. Sets of up to 12 reps give one.'};
    const reached=best>=target;
    return {...base,title,reached,percent:Math.min(100,Math.floor(best/target*100)),
        text:reached?'Reached: about '+num(best)+' '+unit+' for one rep.':'About '+num(best)+' '+unit+' now, '+num(target-best)+' '+unit+' to go.'};
}

async function scopeOf(session,exerciseId,scopeId){
    const s=await session.read(),rev=s?.workspaceRevision,all=await session.readPerformanceDashboard({workspaceRevision:rev});
    if(all?.status!=='performance_dashboard_ready')return {reason:all?.reason??'HISTORY_UNAVAILABLE'};
    const mine=(all.scopes??[]).filter(x=>x.exerciseId===exerciseId).sort((a,b)=>(b.lastVerifiedAt??0)-(a.lastVerifiedAt??0));
    const scope=scopeId?mine.find(x=>x.id===scopeId):mine[0];
    if(!scope)return {s,rev,scope:null};
    const d=await session.readPerformanceDashboard({workspaceRevision:rev,scope:scope.id});
    return d?.status==='performance_dashboard_ready'?{s,rev,scope,records:d.records,goal:d.exerciseGoal}:{reason:d?.reason??'HISTORY_UNAVAILABLE'};
}
const shown=r=>r.reason?{status:'lift_goal_unavailable',reason:r.reason}:liftGoalView(r);

/** The goal on the machine this lift was last done on, or on scopeId's. */
export const liftGoalOf=async(session,{exerciseId,scopeId=null}={})=>shown(await scopeOf(session,exerciseId,scopeId));

/** Sets it, or takes it off with target null. */
export async function saveLiftGoal(session,{exerciseId,scopeId=null,target}={}){
    const r=await scopeOf(session,exerciseId,scopeId);
    if(r.reason||!r.scope)return {status:'lift_goal_not_saved',reason:r.reason??'LOGGED_SET_REQUIRED',message:'Log this lift once, then set a goal for it.'};
    if(target!==null&&!(Number.isFinite(target)&&target>0&&target<=2000))return {status:'lift_goal_not_saved',reason:'GOAL_WEIGHT_REQUIRED',message:'Enter a weight between 1 and 2,000.'};
    if(target===(r.goal?.targetLoad??null))return shown(r);
    // A goal taken off keeps its event, which the next one follows.
    const rv=await session.reviewProfileChange({workspaceRevision:r.rev,type:'exercise_goal',value:{scope:r.scope.id,targetLoad:target},previousEventId:r.goal?.eventId??null});
    const a=rv?.approvalFingerprint?await session.acceptProfileChange({fingerprint:rv.approvalFingerprint,accepted:true}):rv;
    if(!['profile_event_ready','profile_already_applied'].includes(a?.status))return {status:'lift_goal_not_saved',reason:a?.reason??'REFUSED',message:'Not saved. Try again.'};
    return liftGoalOf(session,{exerciseId,scopeId:r.scope.id});
}

/** Every goal set, nearest first, for a list of them. */
export async function liftGoalsOf(session){
    const s=await session.read(),rev=s?.workspaceRevision,all=await session.readPerformanceDashboard({workspaceRevision:rev});
    if(all?.status!=='performance_dashboard_ready')return {status:'lift_goals_unavailable',reason:all?.reason??'HISTORY_UNAVAILABLE',goals:[]};
    const goals=[],set=(await session.readProfileDashboard({workspaceRevision:rev}))?.profile?.exerciseGoals??[];
    for(const g of set.filter(x=>x.targetLoad!==null)){
        const scope=all.scopes.find(x=>x.id===g.scope);if(!scope)continue;
        const d=await session.readPerformanceDashboard({workspaceRevision:rev,scope:scope.id});
        goals.push({exerciseId:scope.exerciseId,name:exerciseName(s,scope.exerciseId),...liftGoalView({scope,records:d?.records,goal:g})});
    }
    return {status:'lift_goals_ready',goals:goals.sort((a,b)=>Number(a.reached)-Number(b.reached)||b.percent-a.percent||a.name.localeCompare(b.name))};
}
