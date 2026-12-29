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

// Compare the same training budget. Never select a candidate that pays
// for frequency by removing another muscle's direct work.
export function distributionFits(base,candidate,muscle,row,blocked){
    const a=reviewPlanCredits(base),b=reviewPlanCredits(candidate);
    if(a.status!=='credit_review_ready'||b.status!=='credit_review_ready'||!a.weeks.length||
        a.weeks.length!==b.weeks.length)return false;
    for(const [i,w] of b.weeks.entries()){
        const old=a.weeks[i];
        if(w.lifts.reduce((n,x)=>n+x.sets,0)!==old.lifts.reduce((n,x)=>n+x.sets,0)||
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
    const exit=b.weeks.at(-1),days=directDays(exit,muscle);
    const count=row.history.at(-1);
    return exit.muscles[muscle]?.direct===count&&days.size===row.frequency.proposedDays&&
        Math.min(...days.values())>=2&&lessConcentrated([...days.values()],row.frequency.history.at(-1).setsByDay);
}

// Compare the busiest day, then the busiest two days, and so on.
// A redistribution can improve a tied peak without lowering the maximum.
function lessConcentrated(next,previous){
    const before=[...previous].sort((a,b)=>b-a),after=next.sort((a,b)=>b-a);
    if(after.length!==before.length)return after[0]<before[0];
    let saved=0,improved=false;
    for(let i=0;i<before.length;i++){
        saved+=before[i]-after[i];
        if(saved<0)return false;
        if(saved>0)improved=true;
    }
    return improved&&saved===0;
}

function directDays(exit,muscle){
    const days=new Map();
    for(const lift of exit.lifts)if(reviewExerciseCredit(lift.exerciseId)?.proposed[muscle]===1)
        days.set(lift.dayId,(days.get(lift.dayId)??0)+lift.sets);
    return days;
}

// Keep a fresh draft from quietly redefining an athlete's completed dose.
// Use the same credit model as plan review for each historical direct set.
function trialSummary(plan,muscle,evidence,calendar){
    const weeks=reviewPlanCredits(plan).weeks,exit=weeks.at(-1);
    for(const r of evidence.rows){
        if(r.target==='direct.'+muscle)continue;
        const performed=r.frequency?.history?.slice(-4);
        if(performed?.length!==4)continue;
        // Preserve the four-week minimum through the ramp. By the exit,
        // restore the dose reached in at least three of those weeks.
        const [floor,sustained]=performed.map(h=>h.setsByDay.reduce((a,b)=>a+b,0)).sort((a,b)=>a-b);
        if((exit.muscles[r.target.slice(7)]?.direct??0)<sustained)return null;
        if(weeks.some(w=>(w.muscles[r.target.slice(7)]?.direct??0)<floor))return null;
    }
    const setsByDay=[...directDays(exit,muscle).values()];
    const margins=(calendar.timeline??[]).flatMap(d=>d.gaps.filter(g=>g.muscle===muscle)
        .map(g=>g.hours-g.required));
    return {setsByDay,peak:Math.max(...setsByDay),minimumSpareHours:margins.length?Math.min(...margins):null,
        weeklySets:weeks.map(w=>w.lifts.reduce((n,l)=>n+l.sets,0))};
}

export async function frequencyOptions(request,evidence,review,optimize){
    const {draft,target,splits=[],schedule,blocked=[]}=request;
    const hold=reason=>({status:'frequency_review_held',reason,mayAutoApply:false});
    if(evidence?.status!=='adaptive_week_ready')return hold('MATCHED_HISTORY_REQUIRED');
    if(evidence.stale||evidence.lowReadiness)return hold('RECOVERY_FIRST');
    const row=evidence.rows.find(x=>x.target===target);
    if(!row||!['rebalance','spread'].includes(row.frequency.action))return hold(row?.frequency.reason??'UNKNOWN_TARGET');
    if(blocked.includes(target.slice(7))||evidence.rows.some(blocksTrainingIncrease))return hold('RECOVERY_FIRST');
    if(!schedule||draft?.state?.kind!==0||draft.state.goal!==0||draft.state.split!==evidence.split||
        !Array.isArray(splits)||splits.length>5||splits.some(x=>typeof x!=='string'))return hold('FINITE_DRAFT_AND_AVAILABILITY_REQUIRED');
    const base=await review(draft);
    if(base.status!=='operation_review')return hold('BASELINE_REQUIRED');
    if(base.screen.workspaceRevision!==evidence.workspaceRevision)return hold('WORKSPACE_CHANGED');
    const muscle=target.slice(7),attempts=[],fits=[];
    for(const split of new Set([draft.state.split,...(evidence.blockComplete?splits:[])])){
        const changed=split!==draft.state.split;
        if(changed&&(draft.lifts&&Object.values(draft.lifts).some(l=>l?.on)||draft.adv?.allocation?.weekly||draft.adv?.trapEmphasis||Object.keys(draft.adv?.allocation?.focus??{}).length)){
            attempts.push({split,reason:'PROTECTED_TOPOLOGY'});continue;
        }
        const candidate=changed?{...draft,state:{...draft.state,split}}:draft;
        const result=await optimize({draft:candidate,schedule,blocked,balance:muscle},review);
        if(result.reason==='WORKSPACE_CHANGED')return hold('WORKSPACE_CHANGED');
        if(!result.calendar){attempts.push({split,reason:result.reason??result.status});continue;}
        const checked=await review(result.draft);
        if(checked.status==='operation_review'&&checked.screen.workspaceRevision!==evidence.workspaceRevision)
            return hold('WORKSPACE_CHANGED');
        const plan=checked.proposal?.plan;
        if(checked.status!=='operation_review'||!plan||
            (plan.preferences?.split!=null&&plan.preferences.split!==split)||
            plan.preferences?.minutes!==base.proposal.plan.preferences?.minutes||
            !distributionFits(base.proposal.plan,plan,muscle,row,blocked)){
            attempts.push({split,reason:'DISTRIBUTION_OR_COVERAGE'});continue;
        }
        const summary=trialSummary(plan,muscle,evidence,result.calendar);
        if(!summary){attempts.push({split,reason:'OBSERVED_VOLUME_LOSS'});continue;}
        fits.push({split,changed,summary,draft:result.draft,calendar:result.calendar,edits:result.edits??[]});
        if(!changed)break;
    }
    if(!fits.length)return {...hold('NO_VERIFIED_FREQUENCY_FIT'),attempts};
    // Stable sort preserves the athlete's preference order for equal trials.
    fits.sort((a,b)=>a.summary.peak-b.summary.peak||
        (b.summary.minimumSpareHours??-1)-(a.summary.minimumSpareHours??-1));
    const [best,...others]=fits;
    return {status:'frequency_proposal',target,...best,attempts,frequency:row.frequency,
        alternatives:others.map(({split,summary})=>({split,summary})),
        source:{planId:evidence.planId,weekIds:evidence.weekIds,workspaceRevision:evidence.workspaceRevision},
        mayAutoApply:false};
}
