import {curlShare} from './curl-bias.mjs';
import {EXERCISE_MAP,EXERCISES} from '../modules/next-engine/exercise-db.js';
import {reviewPlanCredits} from './muscle-credit-review.mjs';
import {effectiveBuilderLifts} from './builder-request.mjs';

const axes=['systemic','axial','lowerBack','shoulder','elbow','knee','grip'];
const blank=()=>Object.fromEntries(axes.map(k=>[k,0]));
const above=(a,b)=>axes.some(k=>a[k]>b[k]);
const lower=(a,b)=>!above(a,b)&&above(b,a);
const sum=rows=>rows.reduce((n,e)=>n+e.sets,0);

// Relative catalogue costs for scheduled work, not a readiness prediction.
// Scan elapsed windows continuously, including across a change of block.
function inspectSchedule(loads,limit,reference){
    // When no original calendar fits, compare both sequences on the same
    // candidate start times. This is a workload comparison only.
    const project=reference&&!limit?inspectSchedule(reference):null;
    return timeline=>{
        const ceiling=limit??project?.(timeline).summary;
        const summary={};
        for(const hours of [72,168]){
            const peak=blank(),total=blank();
            let left=0;
            for(const [i,d] of timeline.entries()){
                const start=Date.parse(d.start);
                while(left<i&&Date.parse(timeline[left].start)<=start-hours*3600000){
                    for(const k of axes)total[k]-=loads[left][k];
                    left++;
                }
                for(const k of axes){
                    total[k]+=loads[i][k];
                    peak[k]=Math.max(peak[k],total[k]);
                }
            }
            if(ceiling&&above(peak,ceiling[hours]))return null;
            summary[hours]=peak;
        }
        return {summary,improves:prior=>[72,168].every(h=>!above(summary[h],prior.summary[h]))&&
            [72,168].some(h=>lower(summary[h],prior.summary[h]))};
    };
}

function anchors(w){
    return w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription?.role?.endsWith('_strength'))
        .map(e=>JSON.stringify([e.exerciseId,e.sets,e.prescription]))).sort().join('\n');
}

function describe(plan,reference,blocked,priorityTransfer=false){
    const credits=reviewPlanCredits(plan),loads=[],weeks=[];
    const fail=(reason,week,muscle)=>({reason,week,muscle});
    if(credits.status!=='credit_review_ready'||!credits.weeks.length)return fail('CREDITS_REQUIRED');
    if(reference&&reference.weeks.length!==credits.weeks.length)return fail('WEEK_COUNT_CHANGED');
    const focus=reference?.focus??plan.preferences.focus??[];
    for(const [i,w] of credits.weeks.entries()){
        const source=plan.weeks[i],old=reference?.weeks[i],n=i+1;
        if(source.audit?.status!=='pass'||w.unknown.length||w.sessionFit.some(d=>!d.withinTime))
            return fail('UNVERIFIED_WEEK',n);
        const main=anchors(source),sets=sum(w.lifts);
        if(old&&(w.phase!==old.phase||w.weekInBlock!==old.weekInBlock||w.sessionFit.length!==old.days))
            return fail('PHASE_CHANGED',n);
        if(old&&main!==old.main)return fail('MAIN_LIFT_CHANGED',n);
        if(old&&(priorityTransfer?sets<old.sets:sets!==old.sets))return fail('WEEKLY_VOLUME_CHANGED',n);
        const stress=blank();
        for(const s of source.sessions){
            const day=blank();
            for(const e of s.exercises){
                const f=EXERCISE_MAP.get(e.exerciseId)?.fatigue;
                // A Builder amplifier (an automatic technique on an isolation's
                // last set) is left out of this comparison: the technique policy
                // caps it per day and per week the same way in every plan
                // compared here, and which isolation carries it follows the
                // week's roster, so it can move onto a lift a priority pass
                // adds. Any other technique is still unmodeled.
                const automatic=e.prescription?.techniqueContext?.source==='automatic';
                if(e.prescription?.advancedTechnique&&!automatic||!f||axes.some(k=>!Number.isFinite(f[k])))
                    return fail('UNMODELED_WORKLOAD',n);
                for(const k of axes)day[k]+=e.sets*f[k];
            }
            loads.push(day);
            for(const k of axes)stress[k]+=day[k];
        }
        const direct=Object.fromEntries(Object.entries(w.muscles).map(([m,x])=>[m,x.direct]));
        if(old){
            for(const [m,count] of Object.entries(old.direct))if((direct[m]??0)<count)
                return fail('DIRECT_VOLUME_LOSS',n,m);
            if(priorityTransfer)for(const [m,v] of Object.entries(old.muscles)){
                const next=w.muscles[m];
                if(!next||Math.round((next.direct+next.secondary)*1000)<Math.round((v.direct+v.secondary)*1000))
                    return fail('CREDIT_VOLUME_LOSS',n,m);
            }
            for(const m of blocked)if((direct[m]??0)>(old.direct[m]??0)||
                (w.muscles[m]?.secondary??0)>(old.muscles[m]?.secondary??0))return fail('RECOVERY_CONSTRAINT',n,m);
            if(above(stress,old.stress))return fail('WEEKLY_WORKLOAD_INCREASE',n);
        }
        const targets=old?.targets??w.directTargets.filter(t=>focus.includes(t.muscle));
        const missing=targets.reduce((v,t)=>v+Math.max(0,t.preferred-(direct[t.muscle]??0)),0);
        weeks.push({phase:w.phase,weekInBlock:w.weekInBlock,days:w.sessionFit.length,sets,main,
            muscles:w.muscles,direct,stress,targets,missing});
    }
    return {weeks,loads,focus};
}

// Recheck the reviewed draft on save as well as during the calendar search.
export function priorityInspection(original,plan){
    const base=describe(original,null,[]);
    if(base.reason)return null;
    const next=describe(plan,base,[],true);
    if(next.reason||!next.weeks.every((w,i)=>w.direct.biceps>base.weeks[i].direct.biceps))return null;
    return inspectSchedule(next.loads,null,base.loads);
}

export async function programOptions({draft,splits=[],schedule,blocked=[],observed},review){
    const attempts=[],fits=[];
    const hold=reason=>({status:'program_review_held',reason,attempts,mayAutoApply:false});
    if(!draft?.state||![0,1].includes(draft.state.kind)||!schedule||!Array.isArray(splits)||
        splits.length>5||splits.some(s=>typeof s!=='string'||!s))return hold('FINITE_DRAFT_AND_AVAILABILITY_REQUIRED');
    if(observed?.stale||observed?.lowReadiness)return hold('RECOVERY_FIRST');
    const first=await review(draft);
    if(first.status!=='operation_review')return hold(first.reason??'BASELINE_REQUIRED');
    const base=describe(first.proposal.plan,null,blocked);
    if(base.reason)return hold(base.reason);
    const lifts=effectiveBuilderLifts(draft);
    let limit;
    for(const split of new Set([draft.state.split,...splits])){
        const changed=split!==draft.state.split;
        if(changed&&(draft.adv?.allocation||draft.adv?.trapEmphasis||draft.state.split==='custom'||
            split==='custom'||observed&&!observed.blockComplete||blocked.length)){
            attempts.push({split,reason:'PROTECTED_TOPOLOGY'});continue;
        }
        const candidate=changed?{...draft,lifts,state:{...draft.state,split}}:draft;
        const built=changed?await review(candidate):first;
        if(built.status!=='operation_review'){attempts.push({split,reason:built.reason??built.status});continue;}
        if(built.screen.workspaceRevision!==first.screen.workspaceRevision)return hold('WORKSPACE_CHANGED');
        const plan=built.proposal.plan;
        if(plan.preferences.split!==split||plan.preferences.minutes!==draft.state.len)
            return hold('DRAFT_MISMATCH');
        let report=changed?describe(plan,base,blocked):base;
        if(report.reason){attempts.push({split,...report});continue;}
        let scheduled=schedule(plan,candidate,inspectSchedule(report.loads,limit,changed?base.loads:null));
        if(!scheduled.calendar){attempts.push({split,reason:scheduled.reason,detail:scheduled.detail});continue;}
        // A third-day curl changes frequency. Only a dated, independently
        // reviewed draft can establish the rest interval and rolling workload.
        if(!changed&&split==='ppl'&&draft.state.days===3&&!blocked.length&&base.focus.includes('biceps')&&
            scheduled.draft?.recoverySchedule&&base.weeks.some(w=>w.missing>0)){
            const ceiling=scheduled.calendar.workload;
            const paired=draft.adv?.automaticPairing==='superset'&&draft.adv.allowSupersets===true;
            for(const mode of paired?['ordinary','paired','third']:['ordinary','third','chest']){
                const third=mode==='third',chest=mode==='chest';
                if(chest&&(draft.state.kind!==1||!base.focus.includes('chest')||!scheduled.draft.recoverySchedule.priorityTrial||
                    scheduled.draft.recoverySchedule.thirdCurlDay))continue;
                if(third&&scheduled.draft.recoverySchedule.pairedCurlTrial)break;
                if(third&&(!scheduled.draft.recoverySchedule.priorityTrial||draft.state.exp!==2))break;
                const trial=structuredClone(scheduled.draft),cal=trial.recoverySchedule;
                cal.priorityTrial=true;
                if(third)cal.thirdCurlDay=true;
                if(mode==='paired')cal.pairedCurlTrial=true;
                cal.input.byMuscle={...cal.input.byMuscle,biceps:Math.max(48,cal.input.byMuscle?.biceps??cal.input.minimumHours)};
                if(chest){
                    cal.chestTrial=true;
                    for(const m of ['chest','quads','glutes'])cal.input.byMuscle[m]=Math.max(48,cal.input.byMuscle[m]??cal.input.minimumHours);
                }
                const r=await review(trial,{searchPriorityDates:true});
                if(r.status==='operation_review'&&r.screen.workspaceRevision===first.screen.workspaceRevision){
                    const next=describe(r.proposal.plan,chest?report:base,blocked,true);
                    if(!next.reason&&next.weeks.every((w,i)=>chest?w.direct.chest>report.weeks[i].direct.chest:w.direct.biceps>report.weeks[i].direct.biceps)){
                        const compare=inspectSchedule(next.loads,chest?scheduled.calendar.workload:ceiling);
                        const sameDates=inspectSchedule(next.loads,null,chest?report.loads:base.loads);
                        const fit=schedule(r.proposal.plan,trial,timeline=>sameDates(timeline)&&compare(timeline));
                        if(fit.calendar){scheduled=fit;report=next;}
                        else attempts.push({split,reason:fit.reason});
                    }else attempts.push({split,reason:next.reason??'NO_PRIORITY_GAIN'});
                }else attempts.push({split,reason:r.reason??'PRIORITY_REVIEW_HELD'});
            }
        }
        const {calendar}=scheduled;
        if(!changed)limit=calendar.workload;
        const weeks=report.weeks.map(({phase,weekInBlock,sets,days,direct,missing})=>({
            phase,weekInBlock,sets,days,focusSets:Object.fromEntries(base.focus.map(m=>[m,direct[m]??0])),missing}));
        const summary={split,weeks,missing:weeks.reduce((n,w)=>n+w.missing,0),
            minimumSpareHours:calendar.minimumSpareHours,maximumSeconds:Math.max(...calendar.timeline.map(d=>d.seconds))};
        fits.push({...scheduled,summary,changed});
    }
    if(!fits.length)return hold('NO_VERIFIED_PROGRAM_FIT');
    // Keep the original split when its protected targets are just as well served.
    fits.sort(({summary:a,changed:x},{summary:b,changed:y})=>a.missing-b.missing||Number(x)-Number(y)||
        (b.minimumSpareHours??-1)-(a.minimumSpareHours??-1)||a.maximumSeconds-b.maximumSeconds);
    const [best,...rest]=fits;
    return {status:'calendar_optimization_proposal',...best,attempts,workspaceRevision:first.screen.workspaceRevision,
        alternatives:rest.map(x=>x.summary),mayAutoApply:false};
}

// Flexible weeks have no timestamps. Compare peak workloads over contiguous
// sessions, including transitions between weeks. Actual spacing is gated at start.
export function flexiblePrioritySafe(original,plan,two=null){
    const base=describe(original,null,[]);
    if(base.reason)return false;
    const prior=two?describe(two,base,[],true):base;
    if(prior.reason)return false;
    // The requested draft sets the weekly workload ceiling. Also protect
    // every muscle gain and short-window peak from the two-day alternative.
    const reference={...prior,weeks:prior.weeks.map((w,i)=>({...w,stress:base.weeks[i].stress}))};
    const next=describe(plan,reference,[],true);
    if(next.reason||!next.weeks.every((w,i)=>w.direct.biceps>prior.weeks[i].direct.biceps))return false;
    const share=w=>curlShare(w.sessions.flatMap(s=>s.exercises),EXERCISES);
    for(const [i,w] of plan.weeks.entries()){
        const a=share((two??original).weeks[i]),b=share(w);
        if(two){
            const hours=w.evidence?.flexibleCurlHours;
            if(!Number.isInteger(hours)||hours<48||w.sessions.length!==3||
                !w.sessions.every(s=>share({sessions:[s]}))||
                w.audit.days.reduce((n,d)=>n+d.seconds,0)+3*hours*3600>168*3600)return false;
        }
        if(!a||!b||b.of<=a.of||b.sets<a.sets||b.of-b.sets<a.of-a.sets)return false;
    }
    function peak(loads,count){
        const result=blank(),sum=blank();
        for(let i=0;i<loads.length+count-1;i++){
            for(const k of axes){
                sum[k]+=loads[i%loads.length][k];
                if(i>=count)sum[k]-=loads[i-count][k];
                result[k]=Math.max(result[k],sum[k]);
            }
        }
        return result;
    }
    if(two)for(const count of [1,2])
        if(above(peak(next.loads,count),peak(prior.loads,count)))return false;
    for(let count=1;count<=base.loads.length;count++)
        if(above(peak(next.loads,count),peak(base.loads,count)))return false;
    return true;
}

export function flexibleWorkloadDelta(two,three){
    const before=describe(two,null,[]),after=describe(three,null,[]);
    return after.weeks.map((w,i)=>Object.fromEntries(axes.map(k=>[k,w.stress[k]-before.weeks[i].stress[k]])));
}
