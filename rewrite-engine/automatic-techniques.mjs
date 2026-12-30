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
// Newly reviewed variants require explicit slot selection so previously
// saved automatic policies keep their original candidate pool.
const reviewedPartials=new Set(['seated-calf','rear-fly','lying-db-ext']);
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
    // Inclusive, one-based weeks within this block. An explicit window
    // narrows automatic selection only. Authored techniques stay intact.
    if(settings.startWeek!==undefined||settings.endWeek!==undefined){
        const {startWeek=1,endWeek=weeks}=settings;
        if(!int(weeks,1,104)||!int(week,1,weeks)||!int(startWeek,1,weeks)||!int(endWeek,startWeek,weeks))
            return fail('INVALID_AUTOMATIC_TECHNIQUE_WINDOW');
        if(week<startWeek||week>endWeek)return unchanged('OUTSIDE_AUTOMATIC_TECHNIQUE_WINDOW');
    }
    if(settings.slotIds!==undefined&&(!Array.isArray(settings.slotIds)||!settings.slotIds.length||
        settings.slotIds.some(id=>typeof id!=='string'||!id.trim())||
        new Set(settings.slotIds).size!==settings.slotIds.length))
        return fail('INVALID_AUTOMATIC_TECHNIQUE_SLOTS');
    const recovery=compileRecoveryBudgets(policy.recoveryBudgets,policy.days);
    if(recovery.status!=='ready')return fail(recovery.reason);
    // Builder amplifiers (Haiden, Dec 29) rest on the week's own time cap,
    // the daily affected-muscle dose and the week audit instead of a
    // reviewed recovery budget.
    const builder=settings.source==='builder';
    if(!recovery.budgets.length&&!builder)return unchanged('REVIEWED_RECOVERY_BUDGET_REQUIRED');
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
        if(settings.slotIds&&!settings.slotIds.includes(visit.id)){reject('OUTSIDE_REVIEWED_SLOTS');continue;}
        if(visit.techniqueType!==undefined){reject('ALREADY_ASSIGNED');continue;}
        if(paired.has(visit.id)||visit.userOwned===true||visit.protected===true){reject('PROTECTED_OR_PAIRED');continue;}
        if(visit.reviewedRestSeconds!==undefined){reject('REVIEWED_REST_PRESCRIPTION');continue;}
        if(visit.amplifierSuspended===true){reject('OPEN_AMPLIFIER_SUSPENSION');continue;}
        if(visit.role!=='hypertrophy_isolation'||row.sets<2){reject('ROLE_OR_SET_COUNT');continue;}
        // A personal copy of a lift (Custom) keeps straight sets: a saved
        // plan's custom rows take no technique, so the Builder's amplifiers
        // leave them out (Dec 30: a Custom triceps copy got one and the plan
        // could no longer be created).
        if(ex?.custom||String(visit.exerciseId).startsWith('custom:')){reject('CUSTOM_EXERCISE');continue;}
        // No arbitrary three-set ceiling: the reviewed affected-muscle
        // daily dose and fatigue/time budgets already limit extension use.
        if(!Object.entries(ex.muscles).some(([m,v])=>v.credit===1&&focus.has(settings.musclePriorities[m]))){reject('MUSCLE_PRIORITY');continue;}
        const prescription=visitPrescription(ex,visit.role,phase,week,weeks,visit.effortContext);
        if(!prescription||prescription.rir>2){reject('EFFORT_NOT_ELIGIBLE');continue;}
        // Require a reviewed systemic budget covering this day. Other
        // declared dimensions also remain hard constraints.
        if(!builder&&!recovery.budgets.some(b=>b.dimension==='systemic'&&b.dayIds.has(visit.dayId))){reject('NO_DAY_RECOVERY_BUDGET');continue;}
        const ms=muscles(ex);
        const dose=ms.map(m=>selected.filter(x=>x.visit.dayId===visit.dayId)
            .reduce((n,x)=>n+x.row.sets*Math.round((defs.get(x.visit.exerciseId).muscles[m]?.credit??0)*1000),0));
        if(dose.some(d=>d>settings.maximumAffectedDailyMilliSets)){reject('DAILY_MUSCLE_DOSE_LIMIT');continue;}
        const before=candidates.length;
        for(const type of types.filter(t=>settings.allowedTypes.includes(t))){
            if(type==='lengthened_partials'&&reviewedPartials.has(ex.id)&&!settings.slotIds)continue;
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
