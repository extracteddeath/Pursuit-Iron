import {compileTechnique} from './technique-policy.mjs';
import {compileRecoveryBudgets,recoveryCredits} from './recovery-policy.mjs';
import {visitPrescription} from './prescription-policy.mjs';
import {auditConstructedWeek} from './construct-week.mjs';

// Optional enhancements are selected only after a valid straight-set roster
// exists, with that exact roster frozen. This is not a dose repair pass.
// Every trial includes its full time and stress cost and must pass the same
// independent week audit. Missing fatigue limits disable automatic additions.
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const order=(a,b)=>a<b?-1:a>b?1:0;
const types=['lengthened_partials','myo_reps','drop_set'];
const phases=new Set(['hypertrophy_accumulation','mixed_accumulation']);
const focus=new Set(['high','specialization','primary']);
const fail=(reason)=>({status:'automatic_techniques_unresolved',reason});
export function selectWeekTechniques({policy,contract,rows,catalog,phase,week,weeks}){
    const settings=policy.automaticTechniques;
    const unchanged=(reason)=>({status:'ready',policy,contract,audit:auditConstructedWeek(contract,rows),
        evidence:{reason,added:[],rejected:[]}});
    if(settings===undefined||settings===false)return unchanged('DISABLED');
    if(!settings||settings.enabled!==true||!int(settings.weeklyMaximum,0,6)||
        !int(settings.dailyMaximum,0,3)||!int(settings.maximumAffectedDailyMilliSets,2000,12000)||
        !['novice','intermediate','advanced'].includes(settings.experience)||
        !settings.musclePriorities||typeof settings.musclePriorities!=='object'||
        !Array.isArray(settings.allowedTypes)||!settings.allowedTypes.length||
        settings.allowedTypes.some(t=>!types.includes(t))||
        new Set(settings.allowedTypes).size!==settings.allowedTypes.length)
        return fail('INVALID_AUTOMATIC_TECHNIQUE_POLICY');
    if(!phases.has(phase)||settings.experience==='novice'||!settings.weeklyMaximum||!settings.dailyMaximum)
        return unchanged('PHASE_OR_EXPERIENCE_NOT_ELIGIBLE');
    const recovery=compileRecoveryBudgets(policy.recoveryBudgets,policy.days);
    if(recovery.status!=='ready')return fail(recovery.reason);
    if(!recovery.budgets.length)return unchanged('REVIEWED_RECOVERY_BUDGET_REQUIRED');
    let current=contract,currentPolicy=policy,audit=auditConstructedWeek(contract,rows);
    if(audit.status!=='pass')return fail('BASE_WEEK_AUDIT_FAILED');
    const defs=new Map(catalog.map(e=>[e.id,e]));
    const visits=new Map(policy.visits.map(v=>[v.id,v]));
    const paired=new Set((policy.pairs??[]).flatMap(p=>p.optionIds));
    const selected=rows.map(r=>({row:r,visit:visits.get(r.optionId)}));
    if(selected.some(v=>!v.visit||!defs.has(v.visit.exerciseId)))return fail('UNKNOWN_SELECTED_VISIT');
    const dailyCounts=new Map(),affected=new Set(),added=[],rejected=[];
    const muscles=ex=>Object.entries(ex.muscles).filter(([,v])=>v.credit>=.5).map(([m])=>m);
    let used=0;
    for(const {visit} of selected)if(visit.techniqueType!==undefined){
        used++;dailyCounts.set(visit.dayId,(dailyCounts.get(visit.dayId)??0)+1);
        for(const m of muscles(defs.get(visit.exerciseId)))affected.add(visit.dayId+':'+m);
    }
    const candidates=[],ineligible=[];
    for(const {row,visit} of selected){
        const ex=defs.get(visit.exerciseId);
        const reject=reason=>ineligible.push({slotId:visit.id,reason});
        if(visit.techniqueType!==undefined){reject('ALREADY_ASSIGNED');continue;}
        if(paired.has(visit.id)||visit.userOwned===true||visit.protected===true){reject('PROTECTED_OR_PAIRED');continue;}
        if(visit.reviewedRestSeconds!==undefined){reject('REVIEWED_REST_PRESCRIPTION');continue;}
        if(visit.amplifierSuspended===true){reject('OPEN_AMPLIFIER_SUSPENSION');continue;}
        if(visit.role!=='hypertrophy_isolation'||row.sets<2){reject('ROLE_OR_SET_COUNT');continue;}
        // No arbitrary three-set ceiling: the reviewed affected-muscle
        // daily dose and fatigue/time budgets already limit extension use.
        if(!Object.entries(ex.muscles).some(([m,v])=>v.credit===1&&focus.has(settings.musclePriorities[m]))){reject('MUSCLE_PRIORITY');continue;}
        const prescription=visitPrescription(ex,visit.role,phase,week,weeks,visit.effortContext);
        if(!prescription||prescription.rir>2){reject('EFFORT_NOT_ELIGIBLE');continue;}
        // Require a reviewed systemic budget covering this day. Other
        // declared dimensions also remain hard constraints.
        if(!recovery.budgets.some(b=>b.dimension==='systemic'&&b.dayIds.has(visit.dayId))){reject('NO_DAY_RECOVERY_BUDGET');continue;}
        const ms=muscles(ex);
        const dose=ms.map(m=>selected.filter(x=>x.visit.dayId===visit.dayId)
            .reduce((n,x)=>n+x.row.sets*Math.round((defs.get(x.visit.exerciseId).muscles[m]?.credit??0)*1000),0));
        if(dose.some(d=>d>settings.maximumAffectedDailyMilliSets)){reject('DAILY_MUSCLE_DOSE_LIMIT');continue;}
        const before=candidates.length;
        for(const type of types.filter(t=>settings.allowedTypes.includes(t))){
            const compiled=compileTechnique(ex,visit.role,phase,settings.experience,type);
            if(compiled.status==='technique_compiled')
                candidates.push({visit,ex,ms,technique:compiled.proposal});
        }
        if(candidates.length===before)reject('NO_ELIGIBLE_TECHNIQUE');
    }
    candidates.sort((a,b)=>a.technique.extraFatigueSetUnits-b.technique.extraFatigueSetUnits||
        a.technique.extraSeconds-b.technique.extraSeconds||order(a.visit.id,b.visit.id)||order(a.technique.type,b.technique.type));
    const chosen=new Set();
    for(const c of candidates){
        if(used>=settings.weeklyMaximum)break;
        const {visit,ex,ms,technique}=c;
        if(chosen.has(visit.id)||(dailyCounts.get(visit.dayId)??0)>=settings.dailyMaximum||
            ms.some(m=>affected.has(visit.dayId+':'+m)))continue;
        const stress=recoveryCredits(ex,visit.dayId,recovery.budgets);
        if(stress.status!=='ready'){rejected.push({slotId:visit.id,type:technique.type,reason:stress.reason});continue;}
        const trial={...current,options:current.options.map(o=>o.id===visit.id?{
            ...o,extensionSeconds:technique.extraSeconds,
            extensionCredits:Object.fromEntries(Object.entries(stress.credits).map(([id,n])=>
                [id,n*technique.extraFatigueSetUnits]))
        }:o)};
        const checked=auditConstructedWeek(trial,rows);
        if(checked.status!=='pass'){
            rejected.push({slotId:visit.id,type:technique.type,reason:'CONSTRAINT',issues:checked.issues});continue;
        }
        current=trial;audit=checked;used++;chosen.add(visit.id);
        dailyCounts.set(visit.dayId,(dailyCounts.get(visit.dayId)??0)+1);
        ms.forEach(m=>affected.add(visit.dayId+':'+m));
        currentPolicy={...currentPolicy,visits:currentPolicy.visits.map(v=>v.id===visit.id?{
            ...v,techniqueType:technique.type,techniquePhase:phase,techniqueExperience:settings.experience,
            techniqueSource:'automatic'
        }:v)};
        added.push({slotId:visit.id,type:technique.type,extraSeconds:technique.extraSeconds});
    }
    return {status:'ready',policy:currentPolicy,contract:current,audit,
        evidence:{reason:'REVIEWED_OPTIONAL_EXTENSIONS',added,rejected,ineligible,candidateCount:candidates.length}};
}


// Frozen roster only. Additional stress is capped relative to the day's
// scheduled systemic work, and still subject to every explicit budget.
export function builderExtensions({policy,contract,rows,catalog,base,phase,week,weeks}){
    const {extensions,singles,protectedMethod,experience,priorities={}}=policy.builderExtras;
    const growth=extensions&&['hypertrophy_accumulation','mixed_accumulation'].includes(phase)&&weeks>=4&&week>Math.ceil(weeks/2);
    const strength=singles&&!protectedMethod&&experience==='advanced'&&phase==='strength_accumulation'&&week>=3;
    const unchanged={status:'ready',policy,audit:base,evidence:{reason:'DISABLED',added:[],rejected:[]}};
    if((!growth&&!strength)||!['advanced','intermediate'].includes(experience))return unchanged;
    const defs=new Map(catalog.map(x=>[x.id,x])),visits=new Map(policy.visits.map(v=>[v.id,v]));
    const recovery=compileRecoveryBudgets(policy.recoveryBudgets,policy.days);
    if(recovery.status!=='ready')return unchanged;
    const used=new Set(),added=[],rejected=[];
    let audit=base;
    for(const day of policy.days){
        if(day.id===policy.texasRecoveryDay)continue;
        const selected=rows.map(r=>({n:r.sets,v:visits.get(r.optionId)})).filter(x=>x.v?.dayId===day.id);
        const work=selected.map(x=>({...x,ex:defs.get(x.v.exerciseId)}));
        if(work.some(x=>!Number.isFinite(x.ex?.fatigue?.systemic)||x.v.techniqueType))continue;
        const stress=work.reduce((s,x)=>s+x.n*x.ex.fatigue.systemic,0);
        const candidates=[];
        for(const {n,v,ex} of work){
            if(v.userOwned||v.protected||v.amplifierSuspended||v.percentage||v.reviewedRestSeconds!==undefined||
                v.progressionSelection?.source==='manual'||policy.pairs?.some(p=>p.optionIds.includes(v.id)))continue;
            const muscle=Object.keys(ex.muscles).find(m=>ex.muscles[m].credit===1);
            if(!muscle||used.has(muscle)||priorities[muscle]==='maintenance')continue;
            const focus=['primary','specialization','high'].includes(priorities[muscle]);
            if(strength){
                if(v.role!=='primary_strength'||!['barbell_bench','back_squat','conventional_deadlift'].includes(ex.id)||
                   v.exposure&&v.exposure!=='heavy'||v.setupSeconds!==405||v.activeSeconds!==35)continue;
                candidates.push({v,ex,muscle,focus,type:'optional_single',seconds:230,units:1});
            }else{
                if(v.role!=='hypertrophy_isolation'||ex.flags.compound||n<2||ex.flags.bodyweight||ex.flags.barbell)continue;
                const involved=Object.keys(ex.muscles).filter(m=>ex.muscles[m].credit>=.5);
                if(involved.some(m=>priorities[m]==='maintenance'||used.has(m)||
                    work.reduce((s,x)=>s+x.n*(x.ex.muscles[m]?.credit??0),0)>8))continue;
                const effort=visitPrescription(ex,v.role,phase,week,weeks,v.effortContext);
                if(!effort||effort.rir>2)continue;
                const types=['lengthened_partials','drop_set','myo_reps'];
                for(const type of types){
                    const t=compileTechnique(ex,v.role,phase,experience,type).proposal;
                    if(t)candidates.push({v,ex,muscle,focus,type,seconds:t.extraSeconds,units:t.extraFatigueSetUnits});
                }
            }
        }
        candidates.sort((a,b)=>Number(b.focus)-Number(a.focus)||Number(added.some(x=>x.type===a.type))-Number(added.some(x=>x.type===b.type))||
            a.units-b.units||a.seconds-b.seconds);
        for(const {v,ex,muscle,type,seconds,units} of candidates){
            const extra=ex.fatigue.systemic*units;
            if(extra>stress*(experience==='advanced' ? .12 : .08))continue;
            const costs=recoveryCredits(ex,day.id,recovery.budgets);
            if(costs.status!=='ready'||strength&&recovery.budgets.length)continue;
            const change=strength?{setupSeconds:v.setupSeconds+seconds}:{extensionSeconds:seconds,
                extensionCredits:Object.fromEntries(Object.entries(costs.credits).map(([k,n])=>[k,n*units]))};
            const trial={...contract,options:contract.options.map(o=>o.id===v.id?{...o,...change}:o)};
            const checked=auditConstructedWeek(trial,rows);
            if(checked.status!=='pass'){rejected.push({slotId:v.id,type,issues:checked.issues});continue;}
            const fields=strength?{setupSeconds:change.setupSeconds,optionalSingle:true}:
                {builderExtension:true,techniqueType:type,techniquePhase:phase,techniqueExperience:experience,techniqueSource:'automatic'};
            policy={...policy,visits:policy.visits.map(x=>x.id===v.id?{...x,...fields}:x)};
            audit=checked;contract=trial;used.add(muscle);
            if(growth)for(const m of Object.keys(ex.muscles))if(ex.muscles[m].credit>=.5)used.add(m);
            added.push({slotId:v.id,type,extraSeconds:seconds});break;
        }
        if(added.length>=(experience==='advanced'&&!protectedMethod?3:1))break;
    }
    return {status:'ready',policy,audit,evidence:{reason:'BUILDER_OPTIONAL_WORK',added,rejected}};
}
