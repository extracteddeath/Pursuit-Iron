import {reviewExerciseCredit,reviewPlanCredits,comparePlanCredits} from './muscle-credit-review.mjs';

// Movement preferences, never regional hypertrophy percentages.
export const regions={
 chest:['incline','flat','chest_adduction'],back:['lats','upper_back','vertical_pull','horizontal_pull','shoulder_extension'],
 side_delts:['lateral_raise','upright_row'],rear_delts:['rear_delt','face_pull','rear_row'],
 front_delts:['vertical_press','shoulder_flexion'],biceps:['supinated','neutral','pronated','arm_forward','arm_behind'],
 triceps:['overhead','arm_at_side','lying_extension','triceps_press'],quads:['knee_extension','squat','leg_press','split_squat','lunge'],
 hamstrings:['hip_hinge','knee_flexion','hip_flexed','prone'],glutes:['hip_extension','hip_kickback','lunge','squat'],
 calves:['knee_bent','knee_extended'],core:['trunk_flexion','anti_extension','rotation','anti_rotation','lateral_hold','leg_raise'],
 forearms:['wrist_extension','wrist_flexion','grip','radial_deviation','ulnar_deviation'],
 lower_back:['back_extension','floor_pull'],neck:['neck_extension','neck_flexion','neck_lateral'],
 adductors:['hip_adduction','isometric_adduction'],abductors:['hip_abduction'],traps:['elevation','retraction']
};
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const known=m=>Object.hasOwn(regions,m);
const validMin=x=>record(x)&&Object.entries(x).every(([m,n])=>(known(m)||['lats','upper_back'].includes(m))&&Number.isSafeInteger(n)&&n>=0&&n<=100);
export const validAllocation=x=>record(x)&&record(x.focus)&&Object.entries(x.focus).every(([m,k])=>known(m)&&regions[m].includes(k))&&
 Array.isArray(x.floors)&&x.floors.length>0&&x.floors.length<=52&&x.floors.every(validMin)&&(x.weekly===undefined||record(x.weekly)&&Array.isArray(x.weekly.reserve)&&
 (x.weekly.balance===undefined||known(x.weekly.balance)||['lats','upper_back'].includes(x.weekly.balance))&&
 (x.weekly.budgets===undefined||Array.isArray(x.weekly.budgets)&&x.weekly.budgets.length===x.floors.length&&
    x.weekly.budgets.every(row=>record(row)&&Object.entries(row).every(([k,v])=>/^d[1-6]$/.test(k)&&Number.isSafeInteger(v)&&v>0&&v<=86400)))&&
 Array.isArray(x.weekly.roster)&&x.weekly.roster.length===x.floors.length&&
 x.weekly.roster.every(w=>Array.isArray(w)&&w.length<=180&&w.every(e=>Array.isArray(e)&&e.length===2&&
    typeof e[0]==='string'&&e[0].length<=160&&Number.isSafeInteger(e[1])&&e[1]>0&&e[1]<=100))&&
 x.weekly.reserve.length===x.floors.length&&x.weekly.reserve.every(validMin)&&Array.isArray(x.weekly.blocked)&&
 x.weekly.blocked.every(m=>known(m)||['lats','upper_back'].includes(m)));
const cache=new Map();
export function matches(id,m,k){
 if(!cache.has(id))cache.set(id,reviewExerciseCredit(id));
 const c=cache.get(id);
 if(c?.proposed[m]!==1)return false;
 if(k==='lats'||k==='upper_back')return c.proposed[k]===1;
 if(k==='neutral')return ['neutral_curl','incline_neutral'].includes(c.position);
 if(k==='pronated')return c.position==='pronated_curl';
 if(k==='supinated')return ['db_curl','bb_curl','inc-curl','preacher_curl','bayesian-curl','concentration-curl'].includes(id);
 if(k==='grip')return ['carry','pinch','hang','crush'].includes(c.action);
 if(k==='elevation')return ['bb-shrug','db-shrug','cable-shrug','smith-shrug','machine-shrug','behind-shrug','trap-bar-shrug'].includes(id);
 if(k==='retraction')return c.action==='scapular_retraction';
 return c.position===k||c.action===k;
}
export const bonus=(x,id)=>x&&Object.entries(x.focus).some(([m,k])=>matches(id,m,k))?50:0;
const count=(w,m,k)=>w.lifts.reduce((n,e)=>n+(matches(e.exerciseId,m,k)?e.sets:0),0);
export async function prioritize({draft,add=[],focus={},minimum={}}={},review,trial={}){
 const refuse=(reason,detail={})=>({status:'priority_review_required',reason,...detail});
 if(!draft?.state||!Array.isArray(add)||add.some(m=>!known(m))||!validMin(minimum)||!validAllocation({focus,floors:[{}]}))
    return refuse('INVALID_PRIORITY_REQUEST');
 const base=await review(draft);
 if(base?.status!=='operation_review')return base;
 const original=base.proposal.plan,a=reviewPlanCredits(original);
 if(a.status!=='credit_review_ready'||a.weeks.some(w=>w.unknown.length||!w.hasDirectFloors))return refuse('INCOMPLETE_BASELINE');
 const mus={...draft.state.mus,...Object.fromEntries(add.map(m=>[m,1]))};
 const priorities=new Set([...Object.keys(mus).filter(m=>mus[m]===1),...(original.preferences?.focus??[])]);
 if(Object.keys(focus).some(m=>!priorities.has(m)))return refuse('SELECT_PRIORITY_FIRST');
 if(trial.rotate){
    for(const m of trial.rotate){
        delete mus[m];
        priorities.delete(m);
    }
 }
 const attempts=[];
 // An explicit minimum may itself prevent construction. For an existing
 // priority, the original reviewed week is still a valid search seed.
 let retry=!trial.minutes&&!trial.rotate&&!Object.keys(focus).length&&
    Object.keys(minimum).length&&add.every(m=>draft.state.mus?.[m]===1)?{draft,before:a}:null;
 const added=add.some(m=>draft.state.mus?.[m]!==1);
 for(const mode of (added?['all','priority','surplus','weekly']:['preference','all','weekly'])){
    if(mode==='weekly'&&!retry)break;
    const protectAll=mode==='all'||(!added&&mode!=='weekly');
    const floors=a.weeks.map(w=>{
        const f={...minimum};
        for(const [m,v] of Object.entries(w.muscles)){
            if(!known(m)&&!['lats','upper_back'].includes(m))continue;
            const protectedMuscle=protectAll||priorities.has(m)||(['lats','upper_back'].includes(m)&&priorities.has('back'));
            const keep=Math.max(Math.ceil(v.minimum??0),protectedMuscle?v.direct:Math.ceil(.8*v.direct));
            f[m]=Math.max(f[m]??0,keep,draft.adv?.allocation?.floors?.[w.weekNumber-1]?.[m]??0);
        }
        return f;
    });
    const enforce=floors.map((row,i)=>mode==='preference'||mode==='priority'?
        {...draft.adv?.allocation?.floors?.[i],...Object.fromEntries(Object.entries(row).filter(([m])=>
            Object.hasOwn(minimum,m)||mode==='priority'&&priorities.has(m)))}:row);
    let proposal={...draft,state:{...draft.state,mus,...(trial.minutes?{len:trial.minutes}:{})},adv:{...draft.adv,allocation:{focus:{...draft.adv?.allocation?.focus,...focus},floors:enforce}}};
    if(mode==='weekly')proposal=weeklyDraft(retry.draft,retry.before,floors,trial.blocked??[],retry.budgets);
    const r=await review(proposal);
    if(r?.status!=='operation_review'){attempts.push({mode,protectAll,reason:r?.reason,message:r?.message});continue;}
    if(r.screen.workspaceRevision!==base.screen.workspaceRevision)return refuse('WORKSPACE_CHANGED');
    const plan=r.proposal.plan,b=reviewPlanCredits(plan),comparison=comparePlanCredits(original,plan);
    if(comparison.status!=='credit_comparison_ready')return refuse(comparison.reason);
    let edits;
    if(mode!=='weekly')retry={draft:proposal,before:b,budgets:trial.schedule?.(plan,proposal).detail?.budgets};
    else if(!(edits=safeChanges(retry.before,b,trial.blocked??[],priorities,plan))) {
        attempts.push({mode,reason:'NO_SAFE_WEEKLY_EXCHANGE'});continue;
    }
    const deficits=[],actions=[];
    if((trial.blocked??[]).some(m=>b.weeks.some((w,i)=>(w.muscles[m]?.direct??0)>(a.weeks[i].muscles[m]?.direct??0))))
        return refuse('RECOVERY_CONSTRAINT');
    for(const [i,w] of b.weeks.entries()){
        const prior=a.weeks[i];
        for(const [m,n] of Object.entries(floors[i])){
            const actual=w.muscles[m]?.direct??0;
            const required=Math.max(n,Math.ceil(w.muscles[m]?.minimum??0));
            if(actual<required)deficits.push({week:i+1,m,actual,required});
        }
        for(const [m,k] of Object.entries(proposal.adv.allocation.focus)){
            const from=count(prior,m,k),to=count(w,m,k);
            actions.push({week:i+1,m,k,from,to});
            if(to<from||!to)deficits.push({week:i+1,m,k,actual:to,required:Math.max(1,from)});
        }
    }
    for(const m of add)if(draft.state.mus?.[m]!==1&&!b.weeks.some((w,i)=>(w.muscles[m]?.direct??0)>(a.weeks[i].muscles[m]?.direct??0)))
        deficits.push({m,reason:'NO_DIRECT_GAIN'});
    if(!deficits.length){
        const scheduled=trial.schedule?.(plan,proposal);
        if(scheduled?.reason){
            attempts.push({mode,reason:scheduled.reason,detail:scheduled.detail});
            continue;
        }
        const losses=comparison.weeks.flatMap(w=>w.changes.filter(c=>c.delta<0).map(c=>({week:w.weekNumber,...c})));
        return {status:'priority_proposal',...(mode==='weekly'?{redistributed:true,edits}:{}),...(trial.report?{timing:measure(plan,proposal.state)}:{}),draft:proposal,...scheduled,comparison,actions,protectAll:!losses.length,losses,attempts};
    }
    attempts.push({mode,protectAll,deficits});
 }
 return refuse('NO_VERIFIED_FIT',{attempts,minutes:draft.state.len,add,minimum,focus});
}

// Compare every counterfactual to the same original plan. Rebuilding the
// reference at a longer cap would move the athlete's protected targets.
function measure(plan,state){
 const weeks=[];
 for(const w of plan.weeks){
    const days=w.audit?.days;
    if(w.audit?.status!=='pass'||!Array.isArray(days)||days.length!==state.days||
       new Set(days.map(d=>d.dayId)).size!==days.length||
       days.some(d=>!Number.isSafeInteger(d.seconds)||d.seconds<=0||d.seconds>state.len*60||
          !w.sessions.some(s=>s.dayId===d.dayId)))return null;
    weeks.push(days.map(({dayId,seconds})=>({dayId,seconds})));
 }
 return {weeks,maximumSeconds:Math.max(...weeks.flat().map(d=>d.seconds))};
}
export async function priorityOptions(request,review){
 const {draft,add,minutes=[],rotate=[],focus={},minimum={}}=request??{};
 const cap=draft?.state?.len;
 const fail=reason=>({status:'priority_review_required',reason});
 if(!Number.isSafeInteger(cap)||!Array.isArray(add)||!add.length||add.some(m=>!known(m)||draft.state.mus?.[m]===1)||
    new Set(add).size!==add.length||!Array.isArray(minutes)||minutes.length>4||
    minutes.some(n=>!Number.isSafeInteger(n)||n<=cap||n>240||n%5)||
    !Array.isArray(rotate)||new Set(rotate).size!==rotate.length||!record(focus)||!validMin(minimum)||
    rotate.some(m=>!known(m)||draft.state.mus?.[m]!==1||Object.hasOwn(focus,m)||
      draft.adv?.allocation?.focus?.[m]||m==='traps'&&draft.adv?.trapEmphasis))return fail('INVALID_PRIORITY_OPTIONS');
 const base=await review(draft);
 if(base?.status!=='operation_review')return base;
 const original=base.proposal.plan,first=measure(original,draft.state);
 if(!first)return fail('UNVERIFIED_ORIGINAL_TIMING');
 const tryPlan=async trial=>prioritize({draft,add,focus,minimum},d=>d===draft?base:review(d),{...trial,blocked:request.blocked,schedule:request.schedule,report:true});
 const current=await tryPlan({});
 const verified=x=>x.status==='priority_proposal'&&x.timing;
 const blocked=x=>x.reason==='NO_VERIFIED_FIT';
 if(!verified(current)&&!blocked(current))return current.status==='priority_proposal'?fail('UNVERIFIED_TIMING'):current;
 const result={status:'priority_options',originalMinutes:cap,current,alternatives:[],rotation:null};
 if(verified(current))return result;
 if(rotate.length){
    const next=await tryPlan({rotate});
    if(!verified(next)&&!blocked(next))return fail(next.reason??'UNVERIFIED_TIMING');
    result.rotation=verified(next)?{status:'rotation_preview',rotate,add,
        blocks:[{draft,timing:first},{draft:next.draft,timing:next.timing}],
        comparison:next.comparison,losses:next.losses,actions:next.actions,
        recheckBeforeTransition:true}:next;
 }
 for(const n of [...new Set(minutes)].sort((a,b)=>a-b)){
    const next=await tryPlan({minutes:n});
    if(!verified(next)&&!blocked(next))return fail(next.reason??'UNVERIFIED_TIMING');
    result.alternatives.push({...next,minutes:n});
    if(verified(next)&&next.protectAll)break;
 }
 return result;
}

function weeklyDraft(draft,before,reserve,blocked,budgets,balance){
    const roster=before.weeks.map(w=>w.lifts.map(e=>[e.slotId,e.sets]).sort());
    const allocation=draft.adv?.allocation??{focus:{},floors:before.weeks.map(()=>({}))};
    return {...draft,adv:{...draft.adv,allocation:{...allocation,weekly:{roster,reserve,blocked,...(balance?{balance}:{}),...(budgets?{budgets}:{})}}}};
}

// Reject incidental roster changes or lost targets from a different fallback.
function safeChanges(before,after,blocked,priorities,plan){
    if(after.weeks.length!==before.weeks.length)return null;
    const edits=[];
    const ordered=plan.weeks.flatMap(w=>w.sessions);
    for(const [i,w] of before.weeks.entries()){
        const v=after.weeks[i];
        if(v.unknown.length||v.lifts.length!==w.lifts.length||v.sessionFit.some(d=>d.withinTime!==true))return null;
        let net=0;
        for(const e of w.lifts){
            const next=v.lifts.find(x=>x.slotId===e.slotId&&x.exerciseId===e.exerciseId&&x.dayId===e.dayId);
            if(!next){
                const swap=plan.weeks[i].evidence?.weeklyReallocation?.find(x=>x.replacement&&x.from===e.slotId);
                const added=swap&&v.lifts.find(x=>x.slotId===swap.to&&x.exerciseId===swap.exerciseId&&x.dayId===e.dayId);
                if(!added||w.lifts.some(x=>x.slotId===swap.to))return null;
                const session=plan.weeks[i].sessions.find(d=>d.dayId===added.dayId);
                const index=ordered.indexOf(session);
                if(index<0)return null;
                for(const muscle of swap.addedExposure){
                    for(const neighbor of [ordered[index-1],ordered[index+1]]){
                        if(neighbor?.exercises.some(x=>(reviewExerciseCredit(x.exerciseId)?.proposed[muscle]??0)>=.5))return null;
                    }
                }
                net+=added.sets-e.sets;
                edits.push({week:w.weekNumber,dayId:e.dayId,exerciseId:e.exerciseId,
                    replacementExerciseId:added.exerciseId,from:e.sets,to:added.sets,step:swap.step,
                    fromCompound:swap.fromCompound,toCompound:swap.toCompound,addedExposure:swap.addedExposure});
                continue;
            }
            if(e.sets!==next.sets){
                net+=next.sets-e.sets;
                edits.push({week:w.weekNumber,dayId:e.dayId,exerciseId:e.exerciseId,from:e.sets,to:next.sets});
            }
        }
        if(net)return null;
        for(const [m,x] of Object.entries(w.muscles)){
            const y=v.muscles[m]?.direct??0;
            if(blocked.includes(m)&&y>x.direct)return null;
            if(y<x.direct&&(priorities.has(m)||y<Math.ceil(x.direct*.8)||
                y<Math.ceil(x.minimum??0)||y<(w.directTargets.find(t=>t.muscle===m)?.preferred??0)))return null;
        }
    }
    return edits.length?edits:null;
}

export async function optimizeDraftWeek({draft,blocked=[],schedule=null,budgets=null,balance=null}={},review){
    if(schedule){
        const baseline=await review(draft);
        if(baseline?.status!=='operation_review')return baseline;
        const original=baseline.proposal.plan;
        const fallback=schedule(original,draft);
        const checked=reviewPlanCredits(original);
        if(checked.status!=='credit_review_ready'||checked.weeks.some(w=>w.unknown.length||!w.hasDirectFloors))
            return {status:'weekly_optimization_held',reason:'INCOMPLETE_BASELINE'};
        let candidate,conflict;
        // Try the ordinary exchanges first. If the best roster cannot be
        // scheduled, retry without the conflicting increase before holding.
        for(let attempt=0;attempt<2;attempt++){
            let plan;
            const result=await optimizeDraftWeek({draft,blocked,balance,budgets:conflict?.detail?.budgets??fallback.detail?.budgets},async d=>{
                if(d===draft)return baseline;
                const r=await review(d);
                plan=r?.proposal?.plan;
                return r;
            });
            if(result.status!=='weekly_optimization_proposal'){
                if(result.status!=='weekly_optimization_held'||!['NO_SAFE_WEEKLY_EXCHANGE','TARGETS_ALREADY_MET','NO_DIRECT_IMPROVEMENT'].includes(result.reason))return result;
                break;
            }
            candidate=schedule(plan,result.draft);
            if(candidate.calendar)return {...result,...candidate};
            conflict=candidate;
            const muscle=candidate.detail?.muscle??result.edits.filter(e=>e.to>e.from||e.replacementExerciseId)
                .flatMap(e=>Object.keys(reviewExerciseCredit(e.replacementExerciseId??e.exerciseId)?.proposed??{}))
                .find(m=>known(m)&&!blocked.includes(m));
            if(!muscle||blocked.includes(muscle))break;
            blocked=[...blocked,muscle];
        }
        if(!fallback.calendar)return conflict??fallback;
        return {status:'calendar_optimization_proposal',...fallback,edits:[],mayAutoApply:false,
            after:checked.weeks.map(w=>w.directTargets.filter(t=>t.additionalWholeSets>0)),
            ...(conflict?{rejectedExchange:conflict}:{})};
    }
    const hold=reason=>({status:'weekly_optimization_held',reason});
    if(!Array.isArray(blocked)||blocked.some(m=>!known(m)&&!['lats','upper_back'].includes(m)))return hold('INVALID_RECOVERY_CONSTRAINT');
    const base=await review(draft);
    if(base?.status!=='operation_review')return base;
    const original=base.proposal.plan,a=reviewPlanCredits(original);
    if(a.status!=='credit_review_ready'||a.weeks.some(w=>w.unknown.length||!w.hasDirectFloors))return hold('INCOMPLETE_BASELINE');
    const gaps=r=>r.weeks.map(w=>w.directTargets.filter(t=>t.additionalWholeSets>0));
    const before=gaps(a);
    if(!balance&&!budgets&&!before.flat().length)return hold('TARGETS_ALREADY_MET');
    const proposal=weeklyDraft(draft,a,a.weeks.map(()=>({})),blocked,budgets,balance);
    const r=await review(proposal);
    if(r?.status!=='operation_review')return r;
    if(r.screen.workspaceRevision!==base.screen.workspaceRevision)return hold('WORKSPACE_CHANGED');
    const plan=r.proposal.plan,b=reviewPlanCredits(plan),comparison=comparePlanCredits(original,plan);
    if(comparison.status!=='credit_comparison_ready')return hold(comparison.reason);
    const priorities=new Set(original.preferences?.focus??[]);
    const edits=safeChanges(a,b,blocked,priorities,plan);
    if(!edits)return hold('NO_SAFE_WEEKLY_EXCHANGE');
    const after=gaps(b);
    const missing=rows=>rows.flat().reduce((n,t)=>n+t.additionalWholeSets,0);
    if(missing(after)>missing(before)||!balance&&!budgets&&missing(after)===missing(before))return hold('NO_DIRECT_IMPROVEMENT');
    return {status:'weekly_optimization_proposal',draft:proposal,edits,comparison,before,after,
        timing:b.weeks.map(w=>w.sessionFit),blocked,mayAutoApply:false};
}
