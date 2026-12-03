import {restoreWorkout} from './session-runtime.mjs';

// Readiness advice from actual elapsed time and replayed work, not from
// scheduled weekdays. Catalog stress points are planning heuristics, not
// physiological measurements. Never change a prescription here.
const HOUR=3600000;
const dimensions=['systemic','axial','lowerBack','grip','shoulder','elbow','knee'];
const defaults=[
    {dimension:'systemic',hours:24,maximumPoints:60},
    {dimension:'axial',hours:36,maximumPoints:35},
    {dimension:'lowerBack',hours:36,maximumPoints:30}
];
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0;
const fail=(reason,detail=null)=>({status:'readiness_unresolved',reason,detail});
const points=(ex,d)=>{
    const n=ex?.fatigue?.[d];
    return typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=10&&
        Math.abs(n*100-Math.round(n*100))<1e-7?Math.round(n*100):null;
};
const overlaps=(a,b)=>Object.entries(a?.muscles??{}).some(([m,v])=>v?.credit>=.5&&b?.muscles?.[m]?.credit>=.5);

export function reviewSessionReadiness({session,catalog,finishedWorkouts=[],coachingReceipts=[],asOf,
    budgets=defaults,workspaceRevision,planId,planRevision,sessionId}={}){
    if(!int(asOf,1,Number.MAX_SAFE_INTEGER)||!int(workspaceRevision,0,Number.MAX_SAFE_INTEGER)||
        !int(planRevision,1,Number.MAX_SAFE_INTEGER)||!key(planId)||!key(sessionId)||
        !Array.isArray(session?.exercises)||!int(session.exercises.length,1,30)||
        !Array.isArray(catalog)||!int(catalog.length,1,5000)||
        !Array.isArray(finishedWorkouts)||finishedWorkouts.length>20000||
        !Array.isArray(coachingReceipts)||coachingReceipts.length>200000||
        !Array.isArray(budgets)||!int(budgets.length,1,7)||
        budgets.some(b=>!dimensions.includes(b?.dimension)||!int(b.hours,1,72)||!int(b.maximumPoints,1,6000))||
        new Set(budgets.map(b=>b.dimension)).size!==budgets.length)return fail('INVALID_READINESS_REQUEST');
    const defs=new Map(catalog.map(e=>[e?.id,e]));
    if(defs.size!==catalog.length||catalog.some(e=>!key(e?.id)))return fail('AMBIGUOUS_READINESS_CATALOG');
    const current=session.exercises.map(e=>({e,ex:defs.get(e.exerciseId)}));
    if(current.some(({e,ex})=>!ex?.muscles||!int(e.sets,1,20)||
        budgets.some(b=>points(ex,b.dimension)===null)))return fail('READINESS_CATALOG_METADATA_REQUIRED');
    if(finishedWorkouts.some(w=>!key(w?.workoutId)||!int(w.finishedAt,1,asOf))||
        new Set(finishedWorkouts.map(w=>w.workoutId)).size!==finishedWorkouts.length)
        return fail('INVALID_FINISHED_WORKOUT_CHRONOLOGY');
    const recent=finishedWorkouts.filter(w=>asOf-w.finishedAt<=72*HOUR)
        .sort((a,b)=>a.finishedAt-b.finishedAt||a.workoutId.localeCompare(b.workoutId));
    if(recent.length>24)return fail('RECENT_WORKOUT_REPLAY_LIMIT');
    const recentIds=new Set(recent.map(w=>w.workoutId));
    const missing=coachingReceipts.filter(r=>int(r?.completedAt,1,asOf)&&asOf-r.completedAt<=72*HOUR&&
        !recentIds.has(r.workoutId)).map(r=>r.receiptId);
    const history=[],signals=[],overlap=new Map();
    for(const snapshot of recent){
        const replay=restoreWorkout(snapshot);
        if(replay.status!=='session_ready'||replay.state.status!=='finished'||
            replay.state.finishedAt!==snapshot.finishedAt)
            return fail('READINESS_HISTORY_REPLAY_FAILED',snapshot.workoutId);
        const rows=replay.state.rows.filter(r=>['working','extension'].includes(r.kind)&&r.status==='performed');
        for(const row of rows){
            const ex=defs.get(row.identity.exerciseId);
            if(!ex?.muscles||budgets.some(b=>points(ex,b.dimension)===null))
                return fail('READINESS_CATALOG_METADATA_REQUIRED',row.identity.exerciseId);
            if(!int(row.completedAt,1,snapshot.finishedAt))return fail('INVALID_ACTUAL_SET_TIME',row.id);
            const elapsed=asOf-row.completedAt;
            const actual=row.actual;
            const relevant=current.filter(x=>overlaps(x.ex,ex));
            if(elapsed<=48*HOUR&&actual?.pain===true&&relevant.length)
                signals.push({kind:'recent_discomfort',workoutId:snapshot.workoutId,
                    exerciseId:row.identity.exerciseId,affectedSlotIds:relevant.map(x=>x.e.slotId)});
            const hard=actual?.rir!==null&&Number.isInteger(actual?.rir)&&
                (actual.rir<=1||(Number.isInteger(row.issuedTarget.rir)&&row.issuedTarget.rir-actual.rir>=2));
            if(elapsed<=36*HOUR&&hard)for(const x of relevant){
                const a=overlap.get(x.e.slotId)??{hardSets:0,workoutIds:new Set()};
                a.hardSets++;a.workoutIds.add(snapshot.workoutId);overlap.set(x.e.slotId,a);
            }
            history.push({workoutId:snapshot.workoutId,elapsed,ex,kind:row.kind});
        }
    }
    const stress=budgets.map(b=>{
        const planned=current.reduce((n,{e,ex})=>n+e.sets*points(ex,b.dimension),0);
        const actual=history.filter(r=>r.elapsed<=b.hours*HOUR).reduce((n,r)=>n+points(r.ex,b.dimension),0);
        const entry={dimension:b.dimension,hours:b.hours,plannedPoints:planned/100,
            recentPoints:actual/100,combinedPoints:(planned+actual)/100,maximumPoints:b.maximumPoints};
        // Do not flag an unrelated previous workout, or a plan-only
        // budget problem as a compressed scheduling problem.
        if(planned>0&&actual>0&&planned+actual>b.maximumPoints*100)
            signals.push({kind:'combined_stress_budget',...entry});
        return entry;
    });
    for(const [slotId,a] of overlap)if(a.hardSets>=2)signals.push({kind:'recent_overlapping_hard_work',
        slotId,hardSets:a.hardSets,workoutIds:[...a.workoutIds]});
    if(missing.length)signals.push({kind:'unreplayed_recent_history',receiptIds:missing.slice(0,30),count:missing.length});
    return {status:'readiness_ready',policyVersion:'session-readiness-v1',workspaceRevision,planId,planRevision,
        sessionId,asOf,reviewRequired:signals.length>0,historyComplete:missing.length===0,
        reviewedWorkoutIds:recent.map(w=>w.workoutId),stress,signals,
        recommendation:signals.length?'REVIEW_SESSION_OPTIONS':'NO_SPECIFIC_READINESS_SIGNAL',
        mayAutoApply:false};
}
