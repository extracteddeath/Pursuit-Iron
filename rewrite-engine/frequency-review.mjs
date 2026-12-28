import {reviewExerciseCredit,reviewPlanCredits} from './muscle-credit-review.mjs';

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
        history.slice(-4).some(h=>h.directDays!==days))return result('hold','NO_MATCHED_TRIAL');
    const sets=row.history.at(-1),peak=Math.max(...current.setsByDay);
    if(peak>Math.ceil(sets/days))return result('rebalance','CONCENTRATED_DOSE');
    if(sets>=2*(days+1))return result('spread','MATCHED_PLATEAU',days+1);
    return result('keep','INSUFFICIENT_SETS_TO_SPREAD');
}

// Compare the same training budget. Never select a candidate that pays
// for frequency by removing another muscle's direct work.
export function distributionFits(base,candidate,muscle,row,blocked){
    const a=reviewPlanCredits(base),b=reviewPlanCredits(candidate);
    if(a.status!=='credit_review_ready'||b.status!=='credit_review_ready'||!a.weeks.length||
        a.weeks.length!==b.weeks.length)return false;
    for(const [i,w] of b.weeks.entries()){
        const old=a.weeks[i];
        if(w.lifts.reduce((n,x)=>n+x.sets,0)>old.lifts.reduce((n,x)=>n+x.sets,0)||
            w.muscles[muscle]?.direct!==old.muscles[muscle]?.direct||
            w.phase!==old.phase||w.unknown.length||old.unknown.length||!w.hasDirectFloors||
            w.sessionFit.some(d=>!d.withinTime)||w.sessionFit.length!==old.sessionFit.length)return false;
        for(const [m,x] of Object.entries(old.muscles)){
            const y=w.muscles[m]?.direct??0;
            if(y<x.direct||y<(w.muscles[m]?.minimum??0))return false;
        }
        for(const m of blocked)if((w.muscles[m]?.direct??0)>(old.muscles[m]?.direct??0)||
            (w.muscles[m]?.secondary??0)>(old.muscles[m]?.secondary??0))return false;
    }
    const exit=b.weeks.at(-1),days=new Map();
    for(const lift of exit.lifts)if(reviewExerciseCredit(lift.exerciseId)?.proposed[muscle]===1)
        days.set(lift.dayId,(days.get(lift.dayId)??0)+lift.sets);
    const count=row.history.at(-1);
    return exit.muscles[muscle]?.direct===count&&days.size===row.frequency.proposedDays&&
        Math.min(...days.values())>=2&&Math.max(...days.values())<Math.max(...row.frequency.history.at(-1).setsByDay);
}

export async function frequencyOptions(request,evidence,review,optimize){
    const {draft,target,splits=[],schedule,blocked=[]}=request;
    const hold=reason=>({status:'frequency_review_held',reason,mayAutoApply:false});
    if(evidence?.status!=='adaptive_week_ready')return hold('MATCHED_HISTORY_REQUIRED');
    const row=evidence.rows.find(x=>x.target===target);
    if(!row||!['rebalance','spread'].includes(row.frequency.action))return hold(row?.frequency.reason??'UNKNOWN_TARGET');
    if(blocked.includes(target.slice(7))||evidence.rows.some(x=>x.action!=='hold'||x.repeatedMiss||
        x.trend==='repeated_regression'||x.reason==='RECOVERY_LIMITED'))return hold('RECOVERY_FIRST');
    if(!schedule||draft?.state?.kind!==0||draft.state.goal!==0||draft.state.split!==evidence.split||
        !Array.isArray(splits)||splits.length>5||splits.some(x=>typeof x!=='string'))return hold('FINITE_DRAFT_AND_AVAILABILITY_REQUIRED');
    const base=await review(draft);
    if(base.status!=='operation_review')return hold('BASELINE_REQUIRED');
    const muscle=target.slice(7),attempts=[];
    for(const split of new Set([draft.state.split,...(evidence.blockComplete?splits:[])])){
        const changed=split!==draft.state.split;
        if(changed&&(draft.lifts&&Object.values(draft.lifts).some(l=>l?.on)||draft.adv?.allocation?.weekly||draft.adv?.trapEmphasis||Object.keys(draft.adv?.allocation?.focus??{}).length)){
            attempts.push({split,reason:'PROTECTED_TOPOLOGY'});continue;
        }
        const candidate=changed?{...draft,state:{...draft.state,split}}:draft;
        const result=await optimize({draft:candidate,schedule,blocked,balance:muscle},review);
        if(!result.calendar){attempts.push({split,reason:result.reason??result.status});continue;}
        const checked=await review(result.draft);
        if(checked.status!=='operation_review'||checked.screen.workspaceRevision!==evidence.workspaceRevision||
            !distributionFits(base.proposal.plan,checked.proposal.plan,muscle,row,blocked)){
            attempts.push({split,reason:'DISTRIBUTION_OR_COVERAGE'});continue;
        }
        return {status:'frequency_proposal',target,split,changed,attempts,frequency:row.frequency,
            draft:result.draft,calendar:result.calendar,mayAutoApply:false};
    }
    return {...hold('NO_VERIFIED_FREQUENCY_FIT'),attempts};
}
