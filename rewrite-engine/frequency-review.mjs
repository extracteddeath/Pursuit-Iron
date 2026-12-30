import {reviewExerciseCredit} from './muscle-credit-review.mjs';

// Input comes from reconciled workout replay. Group by performed session,
// then by local training date so two sessions cannot inflate frequency.
export function frequencyHistory(evidence,plan,workspace){
    const snapshots=new Map(workspace.finishedWorkouts.map(w=>[w.workoutId,w]));
    const dates=new Map(plan.calendar.entries.map(e=>[e.workoutId,e.date]));
    const last=new Map();
    return evidence.replayedWeeks.map((receipts,i)=>{
        const days=new Map(),gaps=new Map();
        for(const id of evidence.weeks[i].workoutIds){
            const snapshot=snapshots.get(id),day=dates.get(id)??id,session=new Map();
            for(const r of receipts.filter(x=>x.workoutId===id)){
                const n=[...r.sets,...(r.supplementalSets??[])].filter(x=>x.status==='performed').length;
                if(!n)continue;
                const credit=reviewExerciseCredit(r.identity.exerciseId)?.proposed??{};
                for(const [m,value] of Object.entries(credit))if(value>=.5)
                    session.set(m,(session.get(m)??0)+(value===1?n:0));
            }
            for(const [m,n] of session){
                if(!days.has(m))days.set(m,new Map());
                const d=days.get(m);
                d.set(day,(d.get(day)??0)+n);
                if(n&&last.has(m)){
                    const hours=(snapshot.issuedAt-last.get(m))/3600000;
                    if(Number.isFinite(hours)&&hours>=0)gaps.set(m,Math.min(hours,gaps.get(m)??Infinity));
                }
                last.set(m,snapshot.finishedAt);
            }
        }
        return Object.fromEntries([...days].map(([m,d])=>{
            const direct=[...d.values()].filter(Boolean);
            return [m,{directDays:direct.length,secondaryOnlyDays:d.size-direct.length,
                setsByDay:direct,shortestGapHours:gaps.get(m)??null}];
        }));
    });
}

// Resolve recovery concerns before proposing extra work or changing priorities.
export function blocksTrainingIncrease(row){
    return row.action!=='hold'||row.repeatedMiss===true||row.trend==='repeated_regression'||row.reason==='RECOVERY_LIMITED';
}

export function frequencyDecision(row,history,feedback,limited){
    const current=history.at(-1),days=current.directDays;
    const result=(action,reason,proposedDays=days)=>({history,action,reason,proposedDays,mayAutoApply:false});
    if(!days||row.reason==='DISCOMFORT_REVIEW'||limited)return result('hold','REASSESS_FIRST');
    if(row.repeatedMiss||row.trend==='repeated_regression'){
        if(feedback?.recovery!=='poor'||feedback.discomfort!=='none')return result('hold','VERIFY_RECOVERY');
        const gaps=history.slice(-2).map(h=>h.shortestGapHours);
        const constraint=gaps.length===2&&gaps.every(n=>Number.isFinite(n)&&n>0&&n<168)?
            {trialGapHours:Math.max(...gaps)+1/60}:{};
        return {...result('review_spacing','REPEATED_DECLINE_WITH_POOR_RECOVERY'),...constraint};
    }
    if(feedback?.recovery==='poor')return result('hold','RECOVERY_LIMITED');
    if(row.trend==='progress')return result('keep','PRODUCTIVE_FREQUENCY');
    if(row.reason!=='REVIEW_STABLE_PLATEAU'||row.action!=='hold'||row.weeks<4||
        feedback?.recovery!=='adequate'||feedback.discomfort!=='none'||feedback.availableTime!==true||
        history.length<4||history.slice(-4).some((h,i)=>h.directDays!==days||
            h.setsByDay.reduce((a,b)=>a+b,0)!==row.history.at(i-4)))return result('hold','NO_MATCHED_TRIAL');
    const sets=row.history.at(-1),peak=Math.max(...current.setsByDay);
    if(peak-Math.min(...current.setsByDay)>=2)return result('rebalance','CONCENTRATED_DOSE');
    if(sets>=2*(days+1))return result('spread','MATCHED_PLATEAU',days+1);
    return result('keep','INSUFFICIENT_SETS_TO_SPREAD');
}
