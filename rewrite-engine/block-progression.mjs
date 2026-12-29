import {auditFixedSwapWeek} from './plan-operations.mjs';
import {reviewedProgramPrescription} from './prescription-policy.mjs';
import {catalogDirectCredit} from './catalog-contract.mjs';
import {blocksTrainingIncrease} from './frequency-review.mjs';

const held=reason=>({status:'block_progression_held',reason,mayAutoApply:false});
const ledger=(audit,id)=>audit.ledgers.find(t=>t.id===id);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// A trial is anchored to performed work. Never compound a delta on top
// of an existing ramp or forecast the athlete's response to the trial.
function direction(row,evidence,feedback){
    if(row.action==='reduce_review')return -1;
    if(row.reason==='REVIEW_STABLE_PLATEAU'&&row.trialReady&&row.stable&&row.weeks>=4&&
       feedback?.wantsDoseExperiment===true&&feedback.availableTime===true&&
       feedback.recovery==='adequate'&&feedback.discomfort==='none'&&
       !evidence.rows.some(x=>blocksTrainingIncrease(x)||x.trend==='mixed'||x.latestMiss))return 1;
    return 0;
}

function candidates(week,row,delta,catalog,item){
    const options=[];
    for(const day of week.sessions)for(const lift of day.exercises){
        const p=lift.prescription,ex=catalog.find(x=>x.id===lift.exerciseId);
        if(p.role!=='hypertrophy_isolation'||lift.userOwned||lift.reviewedPrescription||
           !row.slots.some(x=>x.dayId===day.dayId&&x.slotId===lift.slotId&&x.exerciseId===lift.exerciseId&&
               (delta>0||x.repeatedMiss||x.trend==='repeated_regression'))||
           catalogDirectCredit(ex,row.target.slice(7))!==1000)continue;
        // Even a muscle without a ledger must not lose work to this edit.
        if(delta<0&&Object.entries(ex.muscles).some(([m,v])=>m!==row.target.slice(7)&&v.credit>0))continue;
        const edit={weekId:week.id,dayId:day.dayId,slotId:lift.slotId,sets:lift.sets+delta,reps:p.reps,rir:p.rir};
        if(edit.sets>6||!reviewedProgramPrescription(week,day,lift,catalog,edit))continue;
        const sessions=week.sessions.map(d=>d!==day?d:{...d,exercises:d.exercises.map(e=>e===lift?{...e,sets:edit.sets}:e)});
        const audit=auditFixedSwapWeek({...week,sessions},catalog);
        if(audit?.issues?.includes('TIME:'+day.dayId)){
            const cap=week.constructionLimits.days.find(d=>d.dayId===day.dayId).maximumSeconds;
            const required=audit.days.find(d=>d.dayId===day.dayId).seconds;
            (item.overruns??=[]).push({dayId:day.dayId,exerciseId:lift.exerciseId,secondsOver:required-cap});
        }
        if(audit?.status!=='pass'||ledger(audit,row.target)?.actual!==ledger(week.audit,row.target).actual+delta*1000||
           audit.ledgers.some(t=>t.actual>t.max||t.actual<t.min||
               t.id.startsWith('direct.')&&t.id!==row.target&&t.actual!==ledger(week.audit,t.id)?.actual))continue;
        const limit=week.constructionLimits.days.find(d=>d.dayId===day.dayId).maximumSeconds;
        const seconds=audit.days.find(d=>d.dayId===day.dayId).seconds;
        const beforeSeconds=week.audit.days.find(d=>d.dayId===day.dayId).seconds;
        options.push({edit,exerciseId:lift.exerciseId,beforeSets:lift.sets,beforeSeconds,seconds,limit});
    }
    return options.sort((a,b)=>delta>0?(b.limit-b.seconds)-(a.limit-a.seconds):b.beforeSeconds-a.beforeSeconds);
}

// Each review considers one muscle. Re-read the other muscles and the
// remaining time from the saved plan after any accepted change.
export async function reviewBlockProgression({plan,evidence,feedback,target,catalog,review}){
    if(evidence?.status!=='adaptive_week_ready')return held(evidence?.reason??'MATCHED_HISTORY_REQUIRED');
    if(!plan||plan.id!==evidence.planId||plan.revision!==evidence.planRevision)return held('PLAN_CHANGED');
    if(evidence.stale||evidence.lowReadiness)return held('REASSESS_RECOVERY');
    const index=plan.weeks.findIndex(w=>w.id===evidence.weekId),exit=plan.weeks[index];
    if(!exit||exit.status!=='completed'||!exit.blockId)return held('COMPLETED_WEEK_REQUIRED');
    const upcoming=[];
    for(const week of plan.weeks.slice(index+1)){
        if(week.blockId!==exit.blockId||week.phase!==exit.phase||week.status!=='planned')break;
        upcoming.push(week);
    }
    if(!upcoming.length)return held('NO_REMAINING_ACCUMULATION_WEEKS');
    const row=evidence.rows.find(x=>x.target===target);
    if(!row)return held('OBSERVED_TARGET_REQUIRED');
    const delta=direction(row,evidence,feedback.find(f=>f.target===target));
    let reason=row.reason;
    if(!delta&&reason==='REVIEW_STABLE_PLATEAU'){
        if(!row.trialReady)reason='MATCHED_REPS_AND_EFFORT_REQUIRED';
        else reason=feedback.some(f=>f.target===target&&f.wantsDoseExperiment===true)?'REASSESS_RECOVERY':'TRIAL_OPT_IN_REQUIRED';
    }
    const performed=row.history.at(-1),goal=performed+delta;
    const result={status:'block_progression_review',planId:plan.id,planRevision:plan.revision,
        workspaceRevision:evidence.workspaceRevision,weekId:exit.id,target,history:row.history,
        trend:row.trend,reason,delta,goal,mayAutoApply:false,weeks:[]};
    for(const [i,w] of upcoming.entries()){
        const planned=ledger(w.audit,target)?.actual/1000;
        const item={weekId:w.id,planned:Number.isInteger(planned)?planned:null,action:'hold',conditional:i>0};
        result.weeks.push(item);
        if(!delta){
            item.reason=planned!==performed&&['KEEP_PRODUCTIVE_DOSE','RECOVERY_LIMITED'].includes(reason)?
                'REASSESS_PLANNED_RAMP':reason;
            continue;
        }
        if(planned===goal){item.reason='ALREADY_PLANNED';continue;}
        if(planned!==performed){item.reason='REASSESS_PLANNED_RAMP';continue;}
        item.reason='NO_AUDITED_ISOLATION_FIT';
        for(const option of candidates(w,row,delta,catalog,item)){
            if(plan.weeks.slice(index+i+2).some(next=>next.doseContinuity?.some(t=>t.id===target))){
                item.reason='PROGRAM_PRESCRIPTION_FUTURE_DOSE_REVIEW_REQUIRED';
                break;
            }
            if(i===0){
                const checked=await review({workspaceRevision:evidence.workspaceRevision,
                    kind:'edit_program_prescription',prescriptionEdit:option.edit});
                if(checked?.status!=='operation_review'){
                    item.reason=checked?.reason??'RECONSTRUCTION_REQUIRED';
                    continue;
                }
                result.fingerprint=checked.approvalFingerprint;
            }
            Object.assign(item,option,{action:delta>0?'add_review':'reduce_review',
                reason:i?'RECHECK_AFTER_TRAINING':'AUDITED_ONE_SET_CHANGE'});
            break;
        }
    }
    return result;
}

export function blockProgressionHost(session,readAdaptive,catalog){
    let pending=null;
    const review=async({target,feedback=[]}={})=>{
        pending=null;
        const evidence=await readAdaptive({feedback}),screen=await session.read();
        if(evidence.status==='adaptive_week_ready'&&screen.workspaceRevision!==evidence.workspaceRevision)return held('WORKSPACE_CHANGED');
        const result=await reviewBlockProgression({plan:screen.view?.plan,evidence,feedback,target,catalog,
            review:q=>session.reviewPlanSettings(q)});
        if(result.fingerprint)pending={result,feedback:structuredClone(feedback)};
        return result;
    };
    const accept=async({accepted,fingerprint}={})=>{
        const prior=pending;
        pending=null;
        if(!prior||accepted!==true||!fingerprint||fingerprint!==prior.result.fingerprint)return held('EXACT_REVIEW_REQUIRED');
        const current=await review({target:prior.result.target,feedback:prior.feedback});
        pending=null;
        if(!same(current,prior.result))return held('REVIEW_CHANGED');
        const saved=await session.acceptPlanSettings({accepted:true,fingerprint});
        return saved.status==='transaction_committed'?{status:saved.status,weekId:current.weeks[0].weekId,
            target:current.target,delta:current.delta}:held(saved.reason??saved.status);
    };
    return {reviewBlockProgression:review,acceptBlockProgression:accept};
}
