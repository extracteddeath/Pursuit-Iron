import {normalizePairs} from './pair-policy.mjs';

// Independent construction kernel; not connected to the production worker.
// All dose quantities are integer milli-sets; times are exact seconds.
// The caller must supply reviewed phase targets and eligible options. No
// physiological defaults, legacy repairs, persistence or UI dependencies.
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(v);
const order=(a,b)=>a<b?-1:a>b?1:0;
const sum=(items)=>items.reduce((a,b)=>a+b,0);
const invalid=(reason)=>({status:'invalid_request',reason,proposal:null});
const unresolved=(reason,evidence)=>({status:'search_unresolved',reason,proposal:null,evidence});
const MAX_AWARDS=600;

function normalize(input){
    if(!input||!Array.isArray(input.days)||!Array.isArray(input.targets)||
        !Array.isArray(input.options)||!integer(input.days.length,1,6)||
        !integer(input.targets.length,1,100)||!integer(input.options.length,1,600))
        return null;
    const days=input.days.map(d=>d&&({
        id:d.id,maximumSeconds:d.maximumSeconds,overheadSeconds:d.overheadSeconds,
        minVisits:d.minVisits??0,maxVisits:d.maxVisits,maxBarbellVisits:d.maxBarbellVisits
    }));
    const targets=input.targets.map(t=>t&&({
        id:t.id,min:t.min,preferred:t.preferred,max:t.max,weight:t.weight
    }));
    if(days.some(d=>!d||!id(d.id)||!integer(d.maximumSeconds,1,14400)||
        !integer(d.overheadSeconds,0,d.maximumSeconds)||!integer(d.maxVisits,1,30)||
        !integer(d.minVisits,0,d.maxVisits)||!integer(d.maxBarbellVisits,0,d.maxVisits))||
        targets.some(t=>!t||!id(t.id)||!integer(t.max,0,600000)||
            !integer(t.min,0,t.max)||!integer(t.preferred,t.min,t.max)||
            !integer(t.weight,1,100))||
        new Set(days.map(d=>d.id)).size!==days.length||
        new Set(targets.map(t=>t.id)).size!==targets.length)return null;
    const dayIds=new Set(days.map(d=>d.id)),targetIds=new Set(targets.map(t=>t.id));
    const options=[];
    for(const o of input.options){
        if(!o||!id(o.id)||!id(o.exerciseId)||!dayIds.has(o.dayId)||
            typeof o.barbell!=='boolean'||(o.exclusiveGroup!==undefined&&!id(o.exclusiveGroup))||
            (o.preference!==undefined&&!integer(o.preference,0,10000))||
            (o.retained!==undefined&&typeof o.retained!=='boolean')||!integer(o.minimumVisitSets,1,20)||
            !integer(o.maximumSets,o.minimumVisitSets,20)||
            !integer(o.requiredSets,0,o.maximumSets)||
            (o.requiredSets!==0&&o.requiredSets<o.minimumVisitSets)||
            !integer(o.setupSeconds,0,7200)||!integer(o.activeSeconds,1,600)||
            !integer(o.restSeconds,0,900)||!integer(o.extensionSeconds??0,0,900)||!o.credits||typeof o.credits!=='object'||
            Array.isArray(o.credits))return null;
        const entries=Object.entries(o.credits).sort(([a],[b])=>order(a,b));
        if(entries.some(([key,v])=>!targetIds.has(key)||!integer(v,0,1000)))return null;
        const extensionCredits=Object.entries(o.extensionCredits??{});
        if(extensionCredits.some(([key,v])=>!targetIds.has(key)||!key.startsWith('fatigue.')||!integer(v,0,10000)))return null;
        options.push({id:o.id,exerciseId:o.exerciseId,dayId:o.dayId,barbell:o.barbell,
            minimumVisitSets:o.minimumVisitSets,maximumSets:o.maximumSets,
            requiredSets:o.requiredSets,exclusiveGroup:o.exclusiveGroup,preference:o.preference??0,retained:o.retained===true,setupSeconds:o.setupSeconds,
            activeSeconds:o.activeSeconds,restSeconds:o.restSeconds,credits:entries,
            extensionSeconds:o.extensionSeconds??0,extensionCredits});
    }
    if(new Set(options.map(o=>o.id)).size!==options.length||
        new Set(options.map(o=>JSON.stringify([o.dayId,o.exerciseId]))).size!==options.length)return null;
    const pairing=normalizePairs(input.pairs,options);
    if(pairing.status!=='pairs_ready')return null;
    return {pairs:pairing.pairs,days,targets:targets.sort((a,b)=>order(a.id,b.id)),
        options:options.sort((a,b)=>order(a.id,b.id))};
}

// The independent oracle below rederives all totals from final rows; the
// search uses incremental quantities only. Neither reads stored summaries.
function cost(o,n){return n===0?0:o.setupSeconds+n*o.activeSeconds+(n-1)*o.restSeconds+o.extensionSeconds;}

export function constructWeek(input){
    const model=normalize(input);
    if(!model)return invalid('INVALID_WEEK_CONTRACT');
    const first=constructCandidate(input,model,new Map());
    if(first.status==='constructed_for_review'||!['MINIMUM_DOSE_UNRESOLVED','MINIMUM_DAY_VISITS_UNRESOLVED'].includes(first.reason))
        return first;
    // Keep successful ordinary allocations unchanged. A structural dead
    // end gets a fresh construction that reserves productive visits on
    // underfilled days before the usual dose optimization. No added filler.
    const missing=first.evidence.unmet.map(t=>t.id).sort(order);
    const attempts=[first.evidence];
    const withEvidence=next=>({...next,evidence:{...next.evidence,alternativeSearch:{attempts:attempts.length,
        emphasizedTargets:missing,candidatesChecked:sum(attempts.map(a=>a.candidatesChecked))}}});
    if(model.days.some(d=>d.minVisits>0)){
        const balanced=constructCandidate(input,model,new Map(),true);
        attempts.push(balanced.evidence);
        if(balanced.status==='constructed_for_review')return withEvidence(balanced);
        for(const boost of [4,16,64]){
            const next=constructCandidate(input,model,new Map(missing.map(id=>[id,boost])),true);
            attempts.push(next.evidence);
            if(next.status==='constructed_for_review')return withEvidence(next);
        }
    }else{
        for(const boost of [4,16,64]){
            const next=constructCandidate(input,model,new Map(missing.map(id=>[id,boost])));
            attempts.push(next.evidence);
            if(next.status==='constructed_for_review')return withEvidence(next);
        }
    }
    return withEvidence(first);
}

function constructCandidate(input,model,emphasis,reserveDays=false){
    const {days,targets,options,pairs}=model;
    // All paired visits are mandatory, exact and reserved before any
    // optional awards. Their fixed time saving cannot change during search.
    const fixedSavings=new Map(days.map(d=>[d.id,0]));
    for(const pair of pairs)if(pair.schedule)
        fixedSavings.set(pair.dayId,fixedSavings.get(pair.dayId)+pair.schedule.savedSeconds);
    const counts=new Map(options.map(o=>[o.id,0]));
    const dayState=new Map(days.map(d=>[d.id,{...d,seconds:d.overheadSeconds-fixedSavings.get(d.id),visits:0,barbellVisits:0,groups:new Set()}]));
    const dose=new Map(targets.map(t=>[t.id,0]));
    const targetById=new Map(targets.map(t=>[t.id,t]));
    let candidatesChecked=0,awards=0;
    function trial(o,n){
        const before=counts.get(o.id),after=before+n,d=dayState.get(o.dayId);
        if(after>o.maximumSets||(before===0&&after<o.minimumVisitSets))return null;
        const extra=cost(o,after)-cost(o,before);
        if(d.seconds+extra>d.maximumSeconds||
            (before===0&&(d.visits>=d.maxVisits||(o.exclusiveGroup&&d.groups.has(o.exclusiveGroup))||
                (o.barbell&&d.barbellVisits>=d.maxBarbellVisits))))return null;
        let minimumGain=0,preferredGain=0;
        for(const [key,credit] of o.credits){
            const t=targetById.get(key),old=dose.get(key),next=old+n*credit;
            if(next>t.max)return null;
            minimumGain+=t.weight*(emphasis.get(key)??1)*(Math.min(next,t.min)-Math.min(old,t.min));
            preferredGain+=t.weight*(Math.min(next,t.preferred)-Math.min(old,t.preferred));
        }
        if(before===0)for(const [key,credit] of o.extensionCredits){
            const regular=o.credits.find(([k])=>k===key)?.[1]??0;
            if(dose.get(key)+n*regular+credit>targetById.get(key).max)return null;
        }
        return {o,n,extra,minimumGain,preferredGain,dayGain:reserveDays&&before===0&&d.visits<d.minVisits?1:0};
    }
    function award(a){
        const {o,n,extra}=a,old=counts.get(o.id),d=dayState.get(o.dayId);
        if(!old){d.visits++;if(o.barbell)d.barbellVisits++;if(o.exclusiveGroup)d.groups.add(o.exclusiveGroup);}
        counts.set(o.id,old+n);d.seconds+=extra;
        for(const [key,credit] of o.credits)dose.set(key,dose.get(key)+n*credit);
        if(!old)for(const [key,credit] of o.extensionCredits)dose.set(key,dose.get(key)+credit);
        awards++;
    }
    function evidence(){const unmetDays=[...dayState.values()].filter(d=>d.visits<d.minVisits).map(d=>({dayId:d.id,actual:d.visits,minimum:d.minVisits}));
        return {awards,candidatesChecked,...(unmetDays.length?{unmetDays}:{}),
        unmet:targets.filter(t=>dose.get(t.id)<t.min).map(t=>({
            id:t.id,actual:dose.get(t.id),minimum:t.min
        }))};}
    // Reserve authored lifts/retained visits before optional work.
    for(const o of options)if(o.requiredSets){
        const a=trial(o,o.requiredSets);
        if(!a)return unresolved('REQUIRED_VISIT_CONFLICT',evidence());
        award(a);
    }
    // Lexicographic target deficit improvement, then useful dose per
    // additional second, then stable option ID. No reward for filler.
    function better(a,b){
        if(!b)return true;
        if(a.dayGain!==b.dayGain)return a.dayGain>b.dayGain;
        if(a.minimumGain!==b.minimumGain)return a.minimumGain>b.minimumGain;
        const left=a.preferredGain*b.extra,right=b.preferredGain*a.extra;
        if(left!==right)return left>right;
        if(a.preferredGain!==b.preferredGain)return a.preferredGain>b.preferredGain;
        if(a.o.retained!==b.o.retained)return a.o.retained;
        if(a.o.preference!==b.o.preference)return a.o.preference>b.o.preference;
        return order(a.o.id,b.o.id)<0;
    }
    while(awards<MAX_AWARDS){
        let winner=null;
        for(const o of options){
            const n=counts.get(o.id)?1:o.minimumVisitSets;
            candidatesChecked++;
            const a=trial(o,n);
            if(a&&(a.minimumGain>0||a.preferredGain>0)&&better(a,winner))winner=a;
        }
        if(!winner)break;
        award(winner);
    }
    const stats=evidence();
    if(stats.unmet.length||stats.unmetDays?.length||awards>=MAX_AWARDS)
        return unresolved(awards>=MAX_AWARDS?'SEARCH_LIMIT':stats.unmet.length?'MINIMUM_DOSE_UNRESOLVED':'MINIMUM_DAY_VISITS_UNRESOLVED',stats);
    const rows=options.filter(o=>counts.get(o.id)>0)
        .map(o=>({optionId:o.id,sets:counts.get(o.id)}));
    const audit=auditConstructedWeek(input,rows);
    if(audit.status!=='pass')return unresolved('INDEPENDENT_AUDIT_FAILED',{...stats,audit});
    return {status:'constructed_for_review',proposal:{rows,audit},evidence:stats};
}

/** Independent full calculation, without search or incremental state.
 * This checks the declared construction constraints, NOT recovery, reps,
 * progression, equipment eligibility or other yet-unimplemented policies. */
export function auditConstructedWeek(input,rows){
    const model=normalize(input);
    if(!model||!Array.isArray(rows))return {status:'fail',issues:['INVALID_CONTRACT']};
    const {days,targets,options,pairs}=model,issues=[];
    const byId=new Map(options.map(o=>[o.id,o])),seen=new Map();
    for(const row of rows){
        const o=byId.get(row?.optionId);
        if(!o||seen.has(row.optionId)||!integer(row.sets,o.minimumVisitSets,o.maximumSets)){
            issues.push('INVALID_ROW');continue;
        }
        seen.set(row.optionId,row.sets);
    }
    for(const o of options)if((seen.get(o.id)??0)<o.requiredSets)issues.push('REQUIRED_VISIT:'+o.id);
    const measurements=days.map(d=>{
        const active=options.filter(o=>o.dayId===d.id&&seen.has(o.id));
        const serialSeconds=d.overheadSeconds+sum(active.map(o=>{
            const n=seen.get(o.id);
            return o.setupSeconds+n*o.activeSeconds+(n-1)*o.restSeconds+o.extensionSeconds;
        }));
        let savedSeconds=0;
        for(const pair of pairs.filter(p=>p.dayId===d.id)){
            const valid=pair.optionIds.every(id=>seen.get(id)===byId.get(id).requiredSets);
            if(!valid){issues.push('PAIR:'+pair.id);continue;}
            savedSeconds+=pair.schedule?.savedSeconds??0;
        }
        const seconds=serialSeconds-savedSeconds;
        const barbellVisits=active.filter(o=>o.barbell).length;
        const groups=active.map(o=>o.exclusiveGroup).filter(Boolean);
        if(new Set(groups).size!==groups.length)issues.push('EXCLUSIVE_GROUP:'+d.id);
        if(seconds>d.maximumSeconds)issues.push('TIME:'+d.id);
        if(active.length>d.maxVisits)issues.push('VISITS:'+d.id);
        if(active.length<d.minVisits)issues.push('MIN_VISITS:'+d.id);
        if(barbellVisits>d.maxBarbellVisits)issues.push('BARBELL:'+d.id);
        return {dayId:d.id,seconds,serialSeconds,savedSeconds,visits:active.length,barbellVisits};
    });
    const ledgers=targets.map(t=>{
        const actual=sum(options.map(o=>(seen.get(o.id)??0)*
            (o.credits.find(([key])=>key===t.id)?.[1]??0)+
            (seen.has(o.id)?(o.extensionCredits.find(([key])=>key===t.id)?.[1]??0):0)));
        if(actual<t.min||actual>t.max)issues.push('DOSE:'+t.id);
        return {id:t.id,actual,min:t.min,preferred:t.preferred,max:t.max};
    });
    return {status:issues.length?'fail':'pass',issues,days:measurements,ledgers,
        workingSets:sum([...seen.values()])};
}
