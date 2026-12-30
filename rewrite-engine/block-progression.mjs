import {compoundReplacement} from './block-compound.mjs';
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

// Try complete combinations against one shared clock and one set of weekly
// ledgers. A failed combination never contributes a partial prescription.
function combinations(week,goals,catalog){
    const requested=goals.filter(g=>g.delta&&ledger(week.audit,g.row.target)?.actual!==g.goal*1000);
    if(!requested.length||requested.some(g=>ledger(week.audit,g.row.target)?.actual!==g.performed*1000))return [];
    const lists=requested.map(g=>candidates(week,g.row,g.delta,catalog,{}));
    if(lists.some(x=>!x.length))return [];
    const fits=[];
    let remaining=128;
    function visit(i,edits){
        if(i<lists.length){
            for(const option of lists[i]){
                if(remaining<=0)break;
                if(!edits.some(x=>x.edit.slotId===option.edit.slotId))
                    visit(i+1,[...edits,{...option,target:requested[i].row.target}]);
            }
            return;
        }
        remaining--;
        const sessions=week.sessions.map(d=>({...d,exercises:d.exercises.map(e=>{
            const change=edits.find(x=>x.edit.dayId===d.dayId&&x.edit.slotId===e.slotId);
            return change?{...e,sets:change.edit.sets}:e;
        })}));
        const audit=auditFixedSwapWeek({...week,sessions},catalog);
        if(audit?.status!=='pass'||audit.ledgers.some(t=>t.actual>t.max||t.actual<t.min||
           t.id.startsWith('direct.')&&t.actual!==(ledger(week.audit,t.id)?.actual+
               (requested.find(g=>g.row.target===t.id)?.delta??0)*1000)))return;
        const days=audit.days.map(({dayId,seconds})=>({dayId,seconds,
            limit:week.constructionLimits.days.find(d=>d.dayId===dayId).maximumSeconds}));
        fits.push({edits:edits.map(({target,exerciseId,beforeSets,edit})=>({target,exerciseId,beforeSets,edit})),days,
            slack:Math.min(...days.map(d=>d.limit-d.seconds))});
    }
    visit(0,[]);
    return fits.sort((a,b)=>b.slack-a.slack);
}

async function replacementOptions(upcoming,goals,evidence,catalog,alternatives,asOf){
    const options=[],first=upcoming[0],defs=new Map(catalog.map(x=>[x.id,x]));
    if(!alternatives||evidence.rows.some(blocksTrainingIncrease)||!Number.isSafeInteger(asOf))return options;
    for(const day of first.sessions)for(const lift of day.exercises){
        const from=defs.get(lift.exerciseId);
        if(lift.prescription.role!=='hypertrophy_compound'||!goals.some(g=>g.delta>0&&g.performed===ledger(first.audit,g.row.target)?.actual/1000&&from?.muscles[g.row.target.slice(7)])||
           evidence.rows.some(r=>r.slots.some(s=>s.slotId===lift.slotId&&['progressing','recent_progress'].includes(s.status))))continue;
        const possible=catalog.filter(to=>compoundReplacement(lift,from,to)&&
            !upcoming.some(w=>w.sessions.some(s=>s.exercises.some(x=>x.exerciseId===to.id))));
        if(!possible.length)continue;
        const where={weekId:first.id,slotId:lift.slotId,dayId:day.dayId};
        const available=await alternatives({...where,workspaceRevision:evidence.workspaceRevision});
        if(available?.replacementScope!=='unissued_automatic_block')continue;
        for(const c of available.candidates){
            const to=possible.find(x=>x.id===c.exerciseId);
            if(!to||!available.registeredCandidateIds.includes(to.id)||c.reportedFeedback?.preference?.avoid||
               ['discomfort_review','review_regression'].includes(c.history.status))continue;
            const weeks=[],timing=[];
            for(const old of upcoming){
                const w=structuredClone(old),d=w.sessions.find(s=>s.dayId===where.dayId);
                const e=d?.exercises.find(x=>x.slotId===where.slotId&&x.exerciseId===from.id);
                if(!e||w.protectedSlotIds?.includes(e.slotId)||d.executionGroups?.some(g=>g.optionIds.includes(e.slotId)))break;
                const fit=compoundReplacement(e,from,to);
                if(!fit)break;
                e.exerciseId=to.id;e.activeSeconds=fit.activeSeconds;
                const audit=auditFixedSwapWeek(w,catalog);
                if(audit?.status!=='pass'||audit.ledgers.some(t=>t.actual>t.max||
                    t.id.startsWith('direct.')&&ledger(old.audit,t.id)?.actual!==t.actual))break;
                w.audit=audit;weeks.push(w);
                timing.push({weekId:w.id,savedSeconds:fit.savedSeconds});
            }
            if(weeks.length!==upcoming.length)continue;
            options.push({weeks,swap:{...where,exerciseId:to.id,asOf},from:from.id,timing,
                lowerFatigue:compoundReplacement(lift,from,to).lowerFatigue});
        }
    }
    return options.sort((a,b)=>b.timing[0].savedSeconds-a.timing[0].savedSeconds||b.lowerFatigue.length-a.lowerFatigue.length);
}

async function coordinated({plan,evidence,feedback,targets,catalog,review,alternatives,allowCompoundReplacement,asOf},upcoming){
    if(!Array.isArray(targets)||!targets.length||targets.length>4||new Set(targets).size!==targets.length)
        return held('UNIQUE_BLOCK_TARGETS_REQUIRED');
    const goals=[];
    for(const target of targets){
        const row=evidence.rows.find(x=>x.target===target);
        if(!row)return held('OBSERVED_TARGET_REQUIRED');
        const delta=direction(row,evidence,feedback.find(f=>f.target===target)),performed=row.history.at(-1);
        goals.push({row,delta,performed,goal:performed+delta});
    }
    const result={status:'block_progression_review',planId:plan.id,planRevision:plan.revision,
        workspaceRevision:evidence.workspaceRevision,weekId:evidence.weekId,targets,mayAutoApply:false,
        goals:goals.map(({row,delta,performed,goal})=>({target:row.target,reason:row.reason,delta,performed,goal})),weeks:[]};
    const choices=allowCompoundReplacement===true?
        await replacementOptions(upcoming,goals,evidence,catalog,alternatives,asOf):[];
    choices.push({weeks:upcoming});
    let selected=choices.at(-1);
    for(const [i,original] of upcoming.entries()){
        const item={weekId:original.id,conditional:i>0,action:'hold',planned:goals.map(g=>({
            target:g.row.target,sets:ledger(original.audit,g.row.target)?.actual/1000}))};
        result.weeks.push(item);
        const required=goals.filter((g,j)=>g.delta&&g.goal!==item.planned[j].sets);
        if(!required.length){
            item.reason=goals.some((g,j)=>!g.delta&&item.planned[j].sets!==g.performed)?'REASSESS_PLANNED_RAMP':
                goals.some(g=>g.delta)?'ALREADY_PLANNED':'NO_EARNED_CHANGE';
            continue;
        }
        if(required.some(g=>ledger(original.audit,g.row.target)?.actual!==g.performed*1000)){
            item.reason='REASSESS_PLANNED_RAMP';continue;
        }
        if(plan.weeks.slice(plan.weeks.indexOf(original)+1).some(w=>w.doseContinuity?.some(t=>required.some(g=>g.row.target===t.id)))){
            item.reason='PROGRAM_PRESCRIPTION_FUTURE_DOSE_REVIEW_REQUIRED';continue;
        }
        item.reason='NO_JOINT_FIT';
        search:for(const choice of i?[selected]:choices){
            const fits=combinations(choice.weeks[i],goals,catalog);
            for(const fit of fits.slice(0,3)){
                if(!i){
                    const steps=fit.edits.map(x=>({operation:'edit_program_prescription',prescriptionEdit:x.edit}));
                    if(choice.swap)steps.unshift({operation:'replace_block_compound',compoundEdit:choice.swap});
                    const checked=await review({workspaceRevision:evidence.workspaceRevision,...(steps.length===1?
                        {kind:steps[0].operation,prescriptionEdit:steps[0].prescriptionEdit}:{kind:'edit_program_batch',batchEdits:steps})});
                    if(checked?.status!=='operation_review'){item.reason=checked?.detail?.reason??checked?.reason??'RECONSTRUCTION_REQUIRED';continue;}
                    result.fingerprint=checked.approvalFingerprint;
                    selected=choice;
                    if(choice.swap)result.replacement={...choice.swap,from:choice.from,lowerFatigue:choice.lowerFatigue,
                        timing:choice.timing,loadTransfer:'REVIEW_SEPARATELY'};
                }
                Object.assign(item,fit,{action:'joint_review',reason:i?'RECHECK_AFTER_TRAINING':'AUDITED_JOINT_CHANGE'});
                break search;
            }
        }
    }
    return result;
}

export async function reviewBlockProgression(input){
    const {plan,evidence,feedback,target,catalog,review}=input;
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
    if(input.targets!==undefined)return coordinated(input,upcoming);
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

export function blockProgressionHost(session,readAdaptive,catalog,now=Date.now){
    let pending=null;
    const build=async({target,targets,allowCompoundReplacement,feedback=[]}={},asOf=now())=>{
        pending=null;
        const evidence=await readAdaptive({feedback}),screen=await session.read();
        if(evidence.status==='adaptive_week_ready'&&screen.workspaceRevision!==evidence.workspaceRevision)return held('WORKSPACE_CHANGED');
        const result=await reviewBlockProgression({plan:screen.view?.plan,evidence,feedback,target,targets,allowCompoundReplacement,catalog,asOf,
            alternatives:q=>session.readExerciseAlternatives(q),review:q=>session.reviewPlanSettings(q)});
        if(result.fingerprint)pending={result,asOf,request:structuredClone({target,targets,allowCompoundReplacement,feedback})};
        return result;
    };
    const accept=async({accepted,fingerprint}={})=>{
        const prior=pending;
        pending=null;
        if(!prior||accepted!==true||!fingerprint||fingerprint!==prior.result.fingerprint)return held('EXACT_REVIEW_REQUIRED');
        const current=await build(prior.request,prior.asOf);
        pending=null;
        if(!same(current,prior.result))return held('REVIEW_CHANGED');
        const saved=await session.acceptPlanSettings({accepted:true,fingerprint});
        return saved.status==='transaction_committed'?{status:saved.status,weekId:current.weeks[0].weekId,
            ...(current.targets?{edits:current.weeks[0].edits,replacement:current.replacement}:{target:current.target,delta:current.delta})}:held(saved.reason??saved.status);
    };
    return {reviewBlockProgression:q=>build(q),acceptBlockProgression:accept};
}
