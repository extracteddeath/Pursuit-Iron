// You stats view-model (shared engine): workouts, working sets, records,
// streaks, the next workout milestone and the best estimated 1RM, from the
// engine's own dashboards. The web You screen and the native app (through
// shared-host youStats) both show these numbers. No React, no storage.
//   achievements: readStrengthDashboard(...).achievements (stats n, prs, best, totalSets)
//   overview: readPerformanceDashboard(...).overview (streakWeeks, whole history)
//   estimated: readStrengthDashboard(...).estimated (rows {has,val,label})
//   lastFinishedAt: the newest finished workout's time, or null.
export const MILESTONES=Object.freeze([1,10,25,50,100,150,200,300,500,750,1000]);
export const milestoneAfter=n=>MILESTONES.find(m=>m>n)??(Math.floor(n/250)+1)*250;
export function youStats({achievements,overview,estimated,lastFinishedAt=null}={}){
    const stats=achievements?.stats??null;
    const workouts=stats?.n??null,target=milestoneAfter(workouts??0);
    const best=(estimated?.rows??[]).filter(r=>r.has&&Number.isFinite(r.val)).sort((a,b)=>b.val-a.val)[0];
    return {status:'you_stats_ready',
        workouts,workingSets:stats?(stats.totalSets??0):null,records:stats?.prs??null,
        currentStreakWeeks:overview?.status==='ready'&&Number.isFinite(overview.streakWeeks)?overview.streakWeeks:null,
        bestStreakWeeks:Number.isFinite(stats?.best)?stats.best:null,
        lastWorkoutAt:Number.isFinite(lastFinishedAt)?lastFinishedAt:null,
        milestone:{target,progress:(workouts??0)/target},
        bestE1rm:best?{value:Math.round(best.val),lift:best.label}:null};
}
