import {normalizePairs} from './pair-policy.mjs';
import {memo} from './pure-memo.mjs';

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
        !integer(input.targets.length,1,160)||!integer(input.options.length,1,600))
        return null;
    if(input.capacityWorkingSetCap!==undefined&&!integer(input.capacityWorkingSetCap,0,600))return null;
    if(input.workingSetFloor!==undefined&&!integer(input.workingSetFloor,1,3600))return null;
    if(input.rosterFirst!==undefined&&input.rosterFirst!==true)return null;
    if(input.holdRetainedPlacement!==undefined&&input.holdRetainedPlacement!==true)return null;
    if(input.rosterFirstSoft!==undefined&&input.rosterFirstSoft!==true)return null;
    const days=input.days.map(d=>d&&({
        id:d.id,maximumSeconds:d.maximumSeconds,overheadSeconds:d.overheadSeconds,
        minVisits:d.minVisits??0,maxVisits:d.maxVisits,maxBarbellVisits:d.maxBarbellVisits,
        balanceWorkload:d.balanceWorkload===true,spreadWorkload:d.spreadWorkload===true,
        minCompoundVisits:Number.isInteger(d.minCompoundVisits)?d.minCompoundVisits:0,
        coverMuscles:Array.isArray(d.coverMuscles)?d.coverMuscles.filter(m=>typeof m==='string'):[],
        minimumSeconds:Number.isInteger(d.minimumSeconds)&&d.minimumSeconds>0?Math.min(d.minimumSeconds,d.maximumSeconds):0
    }));
    const targets=input.targets.map(t=>t&&({
        id:t.id,min:t.min,preferred:t.preferred,max:t.max,weight:t.weight,...(t.raisableCeiling===true?{raisableCeiling:true}:{})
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
            typeof o.barbell!=='boolean'||(o.exclusiveGroup!==undefined&&!id(o.exclusiveGroup))||(o.pairedGroup!==undefined&&!id(o.pairedGroup))||
            (o.selectionRank!==undefined&&!integer(o.selectionRank,0,0xffffffff))||
            (o.preference!==undefined&&!integer(o.preference,0,10000))||
            (o.retained!==undefined&&typeof o.retained!=='boolean')||
            (o.balanceProtected!==undefined&&typeof o.balanceProtected!=='boolean')||
            (o.balanceContext!==undefined&&typeof o.balanceContext!=='string')||!integer(o.minimumVisitSets,1,20)||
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
            requiredSets:o.requiredSets,exclusiveGroup:o.exclusiveGroup,...(o.pairedGroup!==undefined?{pairedGroup:o.pairedGroup}:{}),...(o.fillOnly===true?{fillOnly:true}:{}),preference:o.preference??0,selectionRank:o.selectionRank??0,retained:o.retained===true,balanceProtected:o.balanceProtected===true,
            balanceOnly:o.balanceOnly===true,awayFromHome:o.awayFromHome===true,compound:o.compound===true,covers:Array.isArray(o.covers)?o.covers.filter(m=>typeof m==='string'):[],balanceContext:o.balanceContext??null,setupSeconds:o.setupSeconds,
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

// A focus-raised preferred dose is soft. When a week cannot reach every
// floor with it, build the same week at the ordinary focus dose instead of
// refusing; floors, ceilings, options and time limits are unchanged.
// Set only while planAutomaticCycle retries a plan that every ordinary
// construction refused for a day short of its visits. Synchronous, so it
// cannot leak into another construction.
let visitFloorFallback=false;
export const visitFloorActive=()=>visitFloorFallback;
export function withVisitFloor(run){
    visitFloorFallback=true;
    try{return run();}finally{visitFloorFallback=false;}
}
const unfloor=input=>({...input,targets:input.targets.map(t=>{
    if(!Number.isInteger(t.floorMin))return t;
    const {floorMin,floorPreferred,...rest}=t;
    const min=Math.min(rest.min,floorMin);
    return {...rest,min,preferred:Math.max(min,Math.min(rest.preferred,floorPreferred??rest.preferred))};
})});
export function constructWeek(input){
    // The Builder's 4-set weekly floor only fills a gap: a week whose own
    // minimums already give every floored muscle 4 sets is built exactly as
    // it would be without the floor. Raising a minimum the week meets anyway
    // still changed which accessories fit (ULPPL at 60 minutes traded a rear
    // delt fly for front delt work).
    if(Array.isArray(input?.targets)&&input.targets.some(t=>Number.isInteger(t.floorMin))){
        const own=constructWeekPlain(unfloor(input));
        if(own.status==='constructed_for_review'){
            const actual=new Map(own.proposal.audit.ledgers.map(t=>[t.id,t.actual]));
            if(input.targets.every(t=>!Number.isInteger(t.floorMin)||(actual.get(t.id)??0)>=t.min))return own;
            const floored=constructWeekPlain(input);
            if(floored.status==='constructed_for_review'&&floored.evidence?.weeklyFloorUnmet!==true)return floored;
            // The search can miss a week that a swap would reach: PPL 5 days
            // at 40 minutes for strength, four exercises a day, had a row's
            // sets to spare for rear delts. Start from the week built on its
            // own minimums and exchange visits on the same day, within every
            // time, dose and visit bound, until the floor is met.
            const model=normalize(input);
            const exchanged=model&&exchangeStrandedVisits(input,model,{rows:own.proposal.rows,stats:own.evidence??{}},{timeLimited:true});
            return exchanged?balanceWorkload(input,model,exchanged):floored;
        }
    }
    return constructWeekPlain(input);
}
// The same week is asked for by several tries of a plan; it is built once.
const keptWeeks=memo(600);
function constructWeekPlain(input){
    return keptWeeks(JSON.stringify(input)+visitFloorFallback,()=>buildWeek(input));
}
function buildWeek(input){
    const result=constructWeekOnce(input);
    if(result.status!=='search_unresolved'||!Array.isArray(input?.targets))return result;
    const lowered=t=>Number.isInteger(t?.basePreferred)&&t.basePreferred<t.preferred;
    const ordinaryDose=input.targets.some(lowered)?{...input,targets:input.targets.map(t=>lowered(t)?{...t,preferred:Math.max(t.min,t.basePreferred)}:t)}:null;
    // A soft roster-first week also may choose freely, as a plan without focus would.
    const free=c=>{const {rosterFirst,rosterFirstSoft,holdRetainedPlacement,...rest}=c;return rest;};
    for(const attempt of [ordinaryDose,input.rosterFirstSoft===true?free(input):null,ordinaryDose&&input.rosterFirstSoft===true?free(ordinaryDose):null]){
        if(!attempt)continue;
        const r=constructWeekOnce(attempt);
        if(r.status==='constructed_for_review')return r;
    }
    // A Builder week whose sessions cannot also fit the 4-set weekly floor of
    // every major muscle keeps the week's own minimums instead (phase-policy
    // floorMin); its time and every other bound stay as they are.
    if(input.targets.some(t=>Number.isInteger(t.floorMin))){
        const own=constructWeekPlain(unfloor(input));
        if(own.status==='constructed_for_review')return {...own,evidence:{...own.evidence,weeklyFloorUnmet:true}};
    }
    // planAutomaticCycle's last resort (see withVisitFloor).
    if(visitFloorFallback&&result.reason==='MINIMUM_DAY_VISITS_UNRESOLVED'){
        const floor=constructVisitFloor(input);
        if(floor)return floor;
    }
    return result;
}
function constructVisitFloor(input){
    const model=normalize(input);
    if(!model||input.allocationPolicy==='capacity_balanced_v1'||!model.days.some(d=>d.minVisits>0))return null;
    const floor=constructCandidate(input,{...model,visitFloor:true},new Map(),true);
    return floor.status==='constructed_for_review'?balanceWorkload(input,model,{...floor,evidence:{...floor.evidence,visitFloor:true}}):null;
}
function constructWeekOnce(input){
    const model=normalize(input);
    if(!model)return invalid('INVALID_WEEK_CONTRACT');
    // Separate allocation policy for an explicitly reviewed constrained
    // request. One coverage-first, time-normalized construction; do not
    // confuse its soft reference objectives with hard executable minima.
    if(input.allocationPolicy==='capacity_balanced_v1'){
        let seed=null;
        const result=constructCandidate(input,model,new Map(),model.days.some(d=>d.minVisits>0),(rows,stats)=>{
            seed={rows,stats,deficit:sum(stats.unmet.map(t=>t.minimum-t.actual))};
        },true,true);
        if(result.status==='constructed_for_review')return balanceWorkload(input,model,result);
        if(!seed)return result;
        // Reuse the bounded same-session repair operators rather than
        // reducing coverage or introducing another weighting search.
        // Independently audited moves must also satisfy the taper cap.
        if(seed.stats.unmet.length<=4&&!seed.stats.unmetDays?.length&&
            seed.stats.unmet.every(t=>t.minimum-t.actual<=2500)){
            for(const repair of [()=>exchangeStrandedVisits(input,model,seed,{timeLimited:true}),
                ()=>redistributeStrandedSets(input,model,seed,true)]){
                const candidate=repair();
                if(candidate?.status==='constructed_for_review'&&candidate.proposal.audit.status==='pass')
                    return balanceWorkload(input,model,candidate);
            }
        }
        // Reserve diagnosed bottleneck coverage before discretionary work.
        // One structural retry, no changed targets or arbitrary weight boost.
        const reservationIds=seed.stats.unmet.map(t=>t.id).sort(order);
        if(reservationIds.length&&reservationIds.length<=4&&!seed.stats.unmetDays?.length){
            const reserved=constructCandidate(input,model,new Map(),model.days.some(d=>d.minVisits>0),undefined,true,true,reservationIds);
            if(reserved.status==='constructed_for_review')return balanceWorkload(input,model,{...reserved,
                evidence:{...reserved.evidence,coverageReservation:reservationIds}});
            // If reserving one anatomical region displaces another,
            // reserve the jointly competing coverage as one bundle.
            // All targets, timing and authored work remain unchanged.
            const displaced=reserved.evidence?.unmet??[];
            const jointIds=[...new Set([...reservationIds,...displaced.map(t=>t.id)])].sort(order);
            const backShoulder=id=>/^(direct|fractional|region)\.(lats|upper_back|rear_delts|back)$/.test(id);
            let joint;
            if(displaced.length&&jointIds.length<=8&&jointIds.length>reservationIds.length&&
                jointIds.every(backShoulder)&&!reserved.evidence?.unmetDays?.length){
                joint=constructCandidate(input,model,new Map(),model.days.some(d=>d.minVisits>0),undefined,true,true,jointIds);
                if(joint.status==='constructed_for_review')return balanceWorkload(input,model,{...joint,
                    evidence:{...joint.evidence,coverageReservation:jointIds,coordinatedCoverage:true}});
            }
            return {...result,evidence:{...result.evidence,candidateCapacity:diagnoseStrandedCapacity(input,model,seed),
                coverageReservationAttempt:{ids:reservationIds,reason:reserved.reason,evidence:reserved.evidence},
                ...(joint?{jointCoverageAttempt:{ids:jointIds,reason:joint.reason,evidence:joint.evidence}}:{})}};
        }
        return {...result,evidence:{...result.evidence,candidateCapacity:diagnoseStrandedCapacity(input,model,seed)}};
    }
    // Keep partial rows private; only the final independently audited exchange
    // may become a proposal. Ordinary and existing alternative successes win.
    const stranded=[];
    let bestDiagnostic=null;
    const run=(emphasis,reserveDays=false,timeDensity=false)=>constructCandidate(input,model,emphasis,reserveDays,(rows,stats)=>{
        const deficit=sum(stats.unmet.map(t=>t.minimum-t.actual));
        const dayDeficit=sum((stats.unmetDays??[]).map(d=>d.minimum-d.actual));
        if(!bestDiagnostic||dayDeficit<bestDiagnostic.dayDeficit||
            (dayDeficit===bestDiagnostic.dayDeficit&&deficit<bestDiagnostic.deficit))
            bestDiagnostic={rows,stats,deficit,dayDeficit};
        if(stats.unmet.length&&stats.unmet.length<=4&&!stats.unmetDays?.length&&
            stats.unmet.every(t=>t.minimum-t.actual<=2500)){
            if(!stranded.some(s=>JSON.stringify(s.rows)===JSON.stringify(rows)))
                stranded.push({rows,stats,deficit});
        }
    },timeDensity);
    const first=run(new Map());
    if(first.status==='constructed_for_review')return balanceWorkload(input,model,first);
    if(!['MINIMUM_DOSE_UNRESOLVED','MINIMUM_DAY_VISITS_UNRESOLVED'].includes(first.reason))return first;
    // Keep successful ordinary allocations unchanged. A structural dead
    // end gets a fresh construction that reserves productive visits on
    // underfilled days before the usual dose optimization. No added filler.
    const missing=first.evidence.unmet.map(t=>t.id).sort(order);
    const attempts=[first.evidence];
    const withEvidence=next=>({...next,evidence:{...next.evidence,alternativeSearch:{attempts:attempts.length,
        emphasizedTargets:missing,candidatesChecked:sum(attempts.map(a=>a.candidatesChecked))}}});
    if(model.days.some(d=>d.minVisits>0)){
        const balanced=run(new Map(),true);
        attempts.push(balanced.evidence);
        if(balanced.status==='constructed_for_review')return balanceWorkload(input,model,withEvidence(balanced));
        for(const boost of [4,16,64]){
            const next=run(new Map(missing.map(id=>[id,boost])),true);
            attempts.push(next.evidence);
            if(next.status==='constructed_for_review')return balanceWorkload(input,model,withEvidence(next));
        }
    }else{
        for(const boost of [4,16,64]){
            const next=run(new Map(missing.map(id=>[id,boost])));
            attempts.push(next.evidence);
            if(next.status==='constructed_for_review')return balanceWorkload(input,model,withEvidence(next));
        }
    }
    // A near-feasible solution can be stranded by early competing awards.
    // Re-run the exact contract with individual remaining deficits emphasized,
    // including deficits exposed by the initial alternative searches. Never
    // accept a partial result or change a hard bound. Bound work to six trials.
    const near=attempts.filter(e=>e.unmet?.length>0&&e.unmet.length<=4&&
        e.unmet.every(t=>t.minimum-t.actual<=2500)).sort((a,b)=>
            a.unmet.reduce((n,t)=>n+t.minimum-t.actual,0)-b.unmet.reduce((n,t)=>n+t.minimum-t.actual,0))[0];
    if(near){
        const targets=[...new Set(near.unmet.map(t=>t.id))].sort(order);
        const trials=[new Map(targets.map(id=>[id,128])),...targets.map(id=>new Map([[id,128]])),
            new Map(targets.map(id=>[id,512]))];
        for(const emphasis of trials){
            const next=run(emphasis,model.days.some(d=>d.minVisits>0));
            attempts.push(next.evidence);
            if(next.status==='constructed_for_review')return balanceWorkload(input,model,withEvidence(next));
        }
    }
    // A full exercise-visit budget can strand an otherwise feasible week.
    // Search the nearest failed rosters only after all existing paths fail.
    for(const seed of stranded.sort((a,b)=>a.deficit-b.deficit).slice(0,3)){
        const exchanged=exchangeStrandedVisits(input,model,seed);
        if(exchanged) return balanceWorkload(input,model,withEvidence(exchanged));
    }
    // Existing roster continuity is a preference, not an authored set claim.
    // Reallocate surplus sets within a session without dropping any visit.
    // Only run after all verified construction paths have failed.
    for(const seed of stranded.sort((a,b)=>a.deficit-b.deficit).slice(0,3)){
        const redistributed=redistributeStrandedSets(input,model,seed);
        if(redistributed)return balanceWorkload(input,model,withEvidence(redistributed));
    }
    // A strict time-neutral exchange may miss an otherwise legal move
    // when a day has some remaining time. Spend only that declared slack
    // after all previous paths have failed; never extend the session cap.
    for(const seed of stranded.sort((a,b)=>a.deficit-b.deficit).slice(0,3)){
        const redistributed=redistributeStrandedSets(input,model,seed,true);
        if(redistributed)return balanceWorkload(input,model,withEvidence(redistributed));
    }
    // The ordinary minimum-gain rule rewards a two-set new visit more
    // than a one-set increment even when setup/rest make it less efficient.
    // On short-session failure, try one cost-normalized minimum-gain
    // allocation. Preserve all bounds and independent auditing; successful
    // ordinary, exchange and redistribution paths remain untouched.
    if(model.days.every(d=>d.maximumSeconds<=5400)){
        const efficient=run(new Map(),model.days.some(d=>d.minVisits>0),true);
        attempts.push(efficient.evidence);
        if(efficient.status==='constructed_for_review')return balanceWorkload(input,model,withEvidence({...efficient,
            evidence:{...efficient.evidence,minimumGainPolicy:'time_density_v1'}}));
    }
    // A week that cannot meet its floors with one compound per movement
    // family may take a second compound of a distinct line (an incline
    // beside a flat press, a lat row beside an upper-back row) on a long
    // Builder day, before refusing. Every bound and the audit are unchanged.
    if(!model.pairAll&&model.options.some(o=>o.pairedGroup&&o.credits.some(([k])=>missing.includes(k)))){
        const pairedModel={...model,pairAll:true},reserve=model.days.some(d=>d.minVisits>0);
        let focus=missing;
        for(const boost of [1,16,64]){
            const next=constructCandidate(input,pairedModel,boost===1?new Map():new Map(focus.map(id=>[id,boost])),reserve);
            attempts.push(next.evidence);
            if(next.status==='constructed_for_review')return balanceWorkload(input,model,withEvidence({...next,
                evidence:{...next.evidence,pairedCompounds:true}}));
            focus=[...new Set([...focus,...(next.evidence.unmet??[]).map(t=>t.id)])].sort(order);
        }
    }
    const failed=withEvidence(first);
    return bestDiagnostic?{...failed,evidence:{...failed.evidence,
        candidateCapacity:diagnoseStrandedCapacity(input,model,bestDiagnostic)}}:failed;
}

// Bounded time-neutral redistribution within an existing roster. Never
// touch required/protected rows, fixed pair timing or extension work. A
// preferred retained identity may change its optional set count, not vanish.
function redistributeStrandedSets(input,model,seed,useRemainingTime=false){
    const {options,targets,pairs,days}=model;
    const paired=new Set(pairs.flatMap(p=>p.optionIds));
    const eligible=options.filter(o=>!o.requiredSets&&!o.balanceProtected&&
        !paired.has(o.id)&&!o.extensionSeconds&&!o.extensionCredits.length);
    const credits=new Map(eligible.map(o=>[o.id,new Map(o.credits)]));
    const credit=(o,id)=>credits.get(o.id).get(id)??0;
    let rows=seed.rows,audit=auditRows(input,model,rows);
    let checked=0;
    const moves=[];
    for(let step=0;step<6;step++){
        const counts=new Map(rows.map(r=>[r.optionId,r.sets]));
        const actual=new Map(audit.ledgers.map(t=>[t.id,t.actual]));
        const unmet=targets.filter(t=>actual.get(t.id)<t.min);
        const slack=new Map(days.map(d=>[d.id,d.maximumSeconds-audit.days.find(a=>a.dayId===d.id).seconds]));
        if(!unmet.length)break;
        let best=null;
        for(const add of eligible){
            const n=counts.get(add.id)??0;
            if(!n||n>=add.maximumSets||!unmet.some(t=>credit(add,t.id)>0))continue;
            for(const drop of eligible){
                const m=counts.get(drop.id)??0;
                if(add.id===drop.id||add.dayId!==drop.dayId||m<=drop.minimumVisitSets)continue;
                for(let up=1;up<=Math.min(3,add.maximumSets-n);up++){
                    for(let down=1;down<=Math.min(3,m-drop.minimumVisitSets);down++){
                        checked++;
                        const delta=cost(add,n+up)-cost(add,n)+cost(drop,m-down)-cost(drop,m);
                        if(delta>(useRemainingTime?Math.max(0,slack.get(add.dayId)):0)||up<down)continue;
                        let gain=0,loss=0,valid=true;
                        for(const t of targets){
                            const before=actual.get(t.id),after=before+up*credit(add,t.id)-down*credit(drop,t.id);
                            if(after>t.max||after<Math.min(before,t.min)){valid=false;break;}
                            gain+=Math.min(after,t.min)-Math.min(before,t.min);
                            loss+=t.weight*(Math.min(before,t.preferred)-Math.min(after,t.preferred));
                        }
                        if(!valid||gain<=0)continue;
                        if(!best||gain>best.gain||(gain===best.gain&&loss<best.loss)||
                            (gain===best.gain&&loss===best.loss&&delta<best.delta))
                            best={add,drop,up,down,gain,loss,delta};
                    }
                }
            }
        }
        if(!best)break;
        const next=rows.map(r=>r.optionId===best.add.id?{...r,sets:r.sets+best.up}:
            r.optionId===best.drop.id?{...r,sets:r.sets-best.down}:r);
        const review=auditRows(input,model,next);
        if(review.issues.some(i=>!unmet.some(t=>i==='DOSE:'+t.id)))break;
        moves.push({dayId:best.add.dayId,added:best.add.id,removed:best.drop.id,
            addedSets:best.up,removedSets:best.down,secondsDelta:best.delta});
        rows=next;audit=review;
        if(audit.status==='pass')return {status:'constructed_for_review',proposal:{rows,audit},
            evidence:{...seed.stats,unmet:[],setRedistribution:{moves,candidatesChecked:checked,useRemainingTime}}};
    }
    return null;
}

// Evidence only. A nearest partial allocation is not an executable week,
// and its blockers describe this roster rather than proving infeasibility.
function diagnoseStrandedCapacity(input,model,seed){
    const audit=auditRows(input,model,seed.rows);
    const counts=new Map(seed.rows.map(r=>[r.optionId,r.sets]));
    const actual=new Map(audit.ledgers.map(t=>[t.id,t.actual]));
    const targets=new Map(model.targets.map(t=>[t.id,t]));
    const paired=new Set(model.pairs.flatMap(p=>p.optionIds));
    const byDay=new Map(model.days.map(d=>{
        const a=audit.days.find(x=>x.dayId===d.id);
        const active=model.options.filter(o=>o.dayId===d.id&&counts.has(o.id));
        return [d.id,{d,a,active}];
    }));
    const days=[...byDay.values()].map(({d,a,active})=>({
        dayId:d.id,seconds:a.seconds,maximumSeconds:d.maximumSeconds,
        remainingSeconds:d.maximumSeconds-a.seconds,visits:a.visits,maxVisits:d.maxVisits,
        remainingVisits:d.maxVisits-a.visits,barbellVisits:a.barbellVisits,maxBarbellVisits:d.maxBarbellVisits,
        activeExercises:active.map(o=>({exerciseId:o.exerciseId,optionId:o.id,sets:counts.get(o.id),
            protected:!!(o.requiredSets||o.retained||o.balanceProtected||paired.has(o.id)||o.extensionSeconds||o.extensionCredits.length)}))
    }));
    const deficits=seed.stats.unmet.map(t=>{
        const candidates=model.options.filter(o=>o.credits.some(([id,c])=>id===t.id&&c>0)).map(o=>{
            const before=counts.get(o.id)??0,n=before?1:o.minimumVisitSets;
            const {d,a,active}=byDay.get(o.dayId),blockers=[];
            if(before+n>o.maximumSets)blockers.push('SET_CAP');
            if(a.seconds+cost(o,before+n)-cost(o,before)>d.maximumSeconds)blockers.push('TIME_CAP');
            if(!before&&a.visits>=d.maxVisits)blockers.push('VISIT_CAP');
            if(!before&&o.barbell&&a.barbellVisits>=d.maxBarbellVisits)blockers.push('BARBELL_CAP');
            if(!before&&o.exclusiveGroup&&active.some(x=>x.exclusiveGroup===o.exclusiveGroup))blockers.push('EXCLUSIVE_GROUP');
            const maximumTargets=new Set();
            for(const [id,c] of o.credits)if(actual.get(id)+n*c>targets.get(id).max)maximumTargets.add(id);
            if(!before)for(const [id,c] of o.extensionCredits){
                const regular=o.credits.find(([k])=>k===id)?.[1]??0;
                if(actual.get(id)+n*regular+c>targets.get(id).max)maximumTargets.add(id);
            }
            if(maximumTargets.size)blockers.push('DOSE_CAP');
            return {optionId:o.id,exerciseId:o.exerciseId,dayId:o.dayId,activeSets:before,
                maximumSets:o.maximumSets,additionalSets:n,blockers,maximumTargets:[...maximumTargets]};
        });
        const blockedBy={};
        for(const c of candidates)for(const reason of c.blockers)blockedBy[reason]=(blockedBy[reason]??0)+1;
        return {...t,candidateCount:candidates.length,availableCount:candidates.filter(c=>!c.blockers.length).length,
            blockedBy,candidates:candidates.sort((a,b)=>a.blockers.length-b.blockers.length||order(a.optionId,b.optionId)).slice(0,8)};
    });
    return {kind:'nearest_partial_allocation_not_feasibility_proof',days,deficits};
}

// One-for-one same-day optional visit exchange. No extra visits, authored
// claims, retained work, pair schedules, technique extensions or target
// bounds may be changed. A failed candidate must not lose any satisfied
// minimum or worsen an existing deficit. This is not a partial issuance.
function exchangeStrandedVisits(input,model,seed,{timeLimited=false}={}){
    const {days,targets,options,pairs}=model;
    const paired=new Set(pairs.flatMap(p=>p.optionIds));
    const movable=o=>!o.requiredSets&&!o.retained&&!o.balanceProtected&&
        !paired.has(o.id)&&!o.extensionSeconds&&!o.extensionCredits.length;
    const credit=(o,id)=>o.credits.find(([k])=>k===id)?.[1]??0;
    let rows=seed.rows,audit=auditRows(input,model,rows);
    const moves=[];
    let checked=0;
    for(let step=0;step<3;step++){
        const counts=new Map(rows.map(r=>[r.optionId,r.sets]));
        const current=new Map(audit.ledgers.map(t=>[t.id,t.actual]));
        const unmet=targets.filter(t=>current.get(t.id)<t.min);
        if(!unmet.length)break;
        const full=new Set(audit.days.filter(a=>a.visits===days.find(d=>d.id===a.dayId).maxVisits).map(a=>a.dayId));
        let best=null;
        for(const add of options){
            if(counts.has(add.id)||!movable(add)||(!timeLimited&&!full.has(add.dayId))||
                !unmet.some(t=>credit(add,t.id)>0))continue;
            for(const drop of options){
                if(drop.dayId!==add.dayId||!counts.has(drop.id)||!movable(drop))continue;
                const oldSets=counts.get(drop.id);
                const day=audit.days.find(d=>d.dayId===add.dayId);
                const cap=days.find(d=>d.id===add.dayId);
                if(day.barbellVisits-Number(drop.barbell)+Number(add.barbell)>cap.maxBarbellVisits)continue;
                if(add.exclusiveGroup&&options.some(o=>o.id!==drop.id&&counts.has(o.id)&&o.dayId===add.dayId&&o.exclusiveGroup===add.exclusiveGroup))continue;
                for(let n=add.minimumVisitSets;n<=add.maximumSets;n++){
                    if(day.seconds-cost(drop,oldSets)+cost(add,n)>cap.maximumSeconds)break;
                    if(input.capacityWorkingSetCap!==undefined&&audit.workingSets-oldSets+n>input.capacityWorkingSetCap)continue;
                    let gain=0,preferredLoss=0,valid=true;
                    for(const t of targets){
                        const before=current.get(t.id),after=before-credit(drop,t.id)*oldSets+credit(add,t.id)*n;
                        if(after>t.max||after<Math.min(before,t.min)){valid=false;break;}
                        gain+=Math.min(after,t.min)-Math.min(before,t.min);
                        preferredLoss+=t.weight*(Math.min(before,t.preferred)-Math.min(after,t.preferred));
                    }
                    if(!valid||gain<=0)continue;
                    checked++;
                    if(!best||gain>best.gain||(gain===best.gain&&preferredLoss<best.preferredLoss)||
                        (gain===best.gain&&preferredLoss===best.preferredLoss&&Math.abs(n-oldSets)<Math.abs(best.n-best.oldSets)))
                        best={add,drop,n,oldSets,gain,preferredLoss};
                }
            }
        }
        if(!best)break;
        const next=rows.filter(r=>r.optionId!==best.drop.id).concat({optionId:best.add.id,sets:best.n})
            .sort((a,b)=>order(a.optionId,b.optionId));
        const review=auditRows(input,model,next);
        // An interim failure may contain only the previously unmet dose
        // ledgers; all other independently calculated constraints must pass.
        if(review.issues.some(i=>!unmet.some(t=>i==='DOSE:'+t.id)))break;
        moves.push({dayId:best.add.dayId,removed:best.drop.id,added:best.add.id,removedSets:best.oldSets,addedSets:best.n});
        rows=next;audit=review;
        if(audit.status==='pass')return {status:'constructed_for_review',proposal:{rows,audit},evidence:{
            ...seed.stats,unmet:[],visitExchange:{moves,candidatesChecked:checked}}};
    }
    return null;
}

// Bounded, dose-neutral redistribution after construction. Identical
// exercises preserve all non-window ledgers; explicit ceiling-only muscle
// windows may redistribute within their declared limits. Hard claims, pairs
// and technique extensions are not moved.
function balanceWorkload(input,model,result){
    if(model.days.length<2||!model.days.every(d=>d.balanceWorkload))return result;
    const {days,options,pairs,targets}=model;
    const windowCaps=new Map(targets.filter(t=>t.id.startsWith('window.')&&t.min===0&&t.preferred===0).map(t=>[t.id,t.max]));
    const windowActual=new Map(result.proposal.audit.ledgers.filter(t=>windowCaps.has(t.id)).map(t=>[t.id,t.actual]));
    const paired=new Set(pairs.flatMap(p=>p.optionIds));
    const eligible=options.filter(o=>!o.requiredSets&&!o.balanceProtected&&!paired.has(o.id)&&!o.extensionSeconds&&!o.extensionCredits.length);
    const groups=new Map();
    for(const o of eligible){
        const key=JSON.stringify([o.exerciseId,o.credits.filter(([id])=>!windowCaps.has(id)),o.balanceContext]);
        const group=groups.get(key)??[];group.push(o);groups.set(key,group);
    }
    const spread=days.every(d=>d.spreadWorkload);
    const counts=new Map(result.proposal.rows.map(r=>[r.optionId,r.sets]));
    const n=o=>counts.get(o.id)??0;
    const states=new Map(days.map(d=>[d.id,{...d,seconds:result.proposal.audit.days.find(a=>a.dayId===d.id).seconds,
        active:new Set(options.filter(o=>o.dayId===d.id&&n(o)>0).map(o=>o.id))}]));
    const byId=new Map(options.map(o=>[o.id,o]));
    // Normalize working sets to a 24-set reference alongside clock use.
    // This is a ranking weight, never a volume floor or ceiling.
    const score=(d,seconds,delta=0)=>(spread?((d.sets+delta)/24)**2:0)+((seconds-d.overheadSeconds)/Math.max(1,d.maximumSeconds-d.overheadSeconds))**2;
    for(const d of states.values())d.sets=sum([...d.active].map(id=>counts.get(id)));
    const start=result.proposal.audit.days.map(d=>d.seconds);
    let moves=0;
    for(;moves<32;moves++){
        let best=null;
        for(const group of groups.values())for(const from of group){
            const a=n(from);if(!a)continue;
            const source=states.get(from.dayId);
            for(const to of group){
                if(from.dayId===to.dayId)continue;
                const b=n(to),dest=states.get(to.dayId);
                if(!b&&(dest.active.size>=dest.maxVisits||
                    (to.exclusiveGroup&&[...dest.active].some(id=>byId.get(id).exclusiveGroup===to.exclusiveGroup))||
                    (to.barbell&&[...dest.active].filter(id=>byId.get(id).barbell).length>=dest.maxBarbellVisits)))continue;
                const windowDelta=new Map();
                for(const [id,credit] of from.credits)if(windowCaps.has(id))windowDelta.set(id,-credit);
                for(const [id,credit] of to.credits)if(windowCaps.has(id))windowDelta.set(id,(windowDelta.get(id)??0)+credit);
                for(let k=1;k<=Math.min(a,to.maximumSets-b);k++){
                    if([...windowDelta].some(([id,delta])=>windowActual.get(id)+delta*k>windowCaps.get(id)||windowActual.get(id)+delta*k<0))continue;
                    const after=a-k,next=b+k;
                    // Evening out days may not open a new two-set visit:
                    // that adds an exercise to save a set's worth of time.
                    if(spread&&!b&&next<3&&dest.maximumSeconds>3600)continue;
                    // In a training block that holds placement, evening out may
                    // trim last week's visit but never move it whole to another day.
                    if(input.holdRetainedPlacement===true&&!after&&from.retained)continue;
                    if((after&&after<from.minimumVisitSets)||next<to.minimumVisitSets||
                        (!after&&source.active.size<=source.minVisits))continue;
                    const s=source.seconds+cost(from,after)-cost(from,a);
                    const t=dest.seconds+cost(to,next)-cost(to,b);
                    if(s>source.maximumSeconds||t>dest.maximumSeconds)continue;
                    // A split may introduce setup time; do not increase total
                    // session time. Prefer moves preserving previous visit IDs.
                    if(s+t>source.seconds+dest.seconds)continue;
                    const gain=score(source,source.seconds)+score(dest,dest.seconds)-score(source,s,-k)-score(dest,t,k);
                    if(gain<=1e-9)continue;
                    const churn=(!after&&from.retained?1:0)+(!b?1:0);
                    if(!best||gain>best.gain+1e-9||(Math.abs(gain-best.gain)<=1e-9&&churn<best.churn))
                        best={from,to,after,next,source,dest,s,t,gain,churn,windowDelta,k};
                }
            }
        }
        if(!best)break;
        const {from,to,after,next,source,dest,s,t,windowDelta,k}=best;
        for(const [id,delta] of windowDelta)windowActual.set(id,windowActual.get(id)+delta*k);
        counts.set(from.id,after);counts.set(to.id,next);
        if(!after)source.active.delete(from.id);dest.active.add(to.id);
        source.seconds=s;dest.seconds=t;source.sets-=k;dest.sets+=k;
    }
    if(!moves)return result;
    const rows=options.filter(o=>n(o)>0).map(o=>({optionId:o.id,sets:n(o)}));
    const audit=auditRows(input,model,rows);
    const before=result.proposal.audit;
    if(audit.status!=='pass'||audit.workingSets!==before.workingSets||
        audit.ledgers.some((t,i)=>t.id!==before.ledgers[i].id||
            (windowCaps.has(t.id)?t.actual!==windowActual.get(t.id):t.actual!==before.ledgers[i].actual)))return result;
    return {...result,proposal:{rows,audit},evidence:{...result.evidence,
        workloadBalance:{moves,beforeSeconds:start,afterSeconds:audit.days.map(d=>d.seconds)}}};
}

function constructCandidate(input,model,emphasis,reserveDays=false,onStranded,timeDensity=false,capacityBalanced=false,reservationIds=[]){
    const {days,targets,options,pairs}=model;
    const floorWeek=Array.isArray(input?.targets)&&input.targets.some(t=>Number.isInteger(t.floorMin));
    // All paired visits are mandatory, exact and reserved before any
    // optional awards. Their fixed time saving cannot change during search.
    const fixedSavings=new Map(days.map(d=>[d.id,0]));
    for(const pair of pairs)if(pair.schedule)
        fixedSavings.set(pair.dayId,fixedSavings.get(pair.dayId)+pair.schedule.savedSeconds);
    const counts=new Map(options.map(o=>[o.id,0]));
    const dayState=new Map(days.map(d=>[d.id,{...d,seconds:d.overheadSeconds-fixedSavings.get(d.id),visits:0,barbellVisits:0,compounds:0,covered:new Set(),groups:new Set(),rows:new Set()}]));
    const dose=new Map(targets.map(t=>[t.id,0]));
    const targetById=new Map(targets.map(t=>[t.id,t]));
    // Work a method or the athlete authored (main lifts, retained visits) is
    // not refused by a Builder plan's reference ceiling: that ceiling rises
    // to hold it, and optional work still stops at the ceiling (Dec 27 sweep: Rippler for a
    // Minimalist beginner refused because its own squat and deadlift sets
    // passed the quads and glutes ceilings).
    const requiredCredit=new Map();
    for(const o of options)if(o.requiredSets)for(const [key,credit] of o.credits)requiredCredit.set(key,(requiredCredit.get(key)??0)+o.requiredSets*credit);
    // Only a Builder reference ceiling rises; a reviewed or explicit one stays.
    const ceiling=t=>t.raisableCeiling?Math.max(t.max,requiredCredit.get(t.id)??0):t.max;
    let candidatesChecked=0,awards=0,workingSets=0;
    const family=o=>o.exclusiveGroup==='spread_shoulder_flexion'&&days.every(d=>d.spreadWorkload)?'vertical_press':o.exclusiveGroup;
    // The session-range fill may add a second compound of a distinct line
    // (pairedGroup); every earlier step keeps one per movement family.
    let filling=false;
    const pairAll=model.pairAll===true;
    const group=o=>(filling||pairAll)&&o.pairedGroup?o.pairedGroup:family(o);
    // A front raise beside a shoulder press: the search doesn't pick the two
    // together, but balanceWorkload may move one there, so a week that has
    // both can be built again as it stands (every set change does that).
    const taken=(o,d)=>o.requiredSets?d.rows.has((filling||pairAll)&&o.pairedGroup||o.exclusiveGroup):d.groups.has(group(o));
    const usedDays=new Map();
    function trial(o,n){
        // Last week's placement of a balance-only visit is the roster now.
        if(o.balanceOnly&&!o.requiredSets&&!(input.rosterFirst===true&&o.retained))return null;
        // Fill-only work never opens a day, except a row the week must keep.
        if(o.fillOnly&&!filling&&!pairAll&&!(o.requiredSets>0))return null;
        const before=counts.get(o.id),after=before+n,d=dayState.get(o.dayId);
        if(after>o.maximumSets||(before===0&&after<o.minimumVisitSets)||
            (input.capacityWorkingSetCap!==undefined&&workingSets+n>input.capacityWorkingSetCap))return null;
        const extra=cost(o,after)-cost(o,before);
        if(d.seconds+extra>d.maximumSeconds||
            (before===0&&(d.visits>=d.maxVisits||(o.exclusiveGroup&&taken(o,d))||
                (o.barbell&&d.barbellVisits>=d.maxBarbellVisits))))return null;
        let minimumGain=0,preferredGain=0,focusGain=0;
        for(const [key,credit] of o.credits){
            const t=targetById.get(key),old=dose.get(key),next=old+n*credit;
            if(next>ceiling(t))return null;
            if(old<t.min){minimumGain+=t.weight*(emphasis.get(key)??1)*(Math.min(next,t.min)-Math.min(old,t.min));
                if(emphasis.has(key))focusGain+=t.weight*(Math.min(next,t.min)-Math.min(old,t.min));}
            if(old>=t.preferred)continue;
            if(capacityBalanced&&t.preferred>0){
                // Concave normalized utility: initial useful sets earn
                // more than late sets on already well-covered muscles.
                // Direct and regional ledgers support coverage but do not
                // triple-count the same anatomical stimulus. These are
                // coaching utility weights, not biological response curves.
                const a=Math.min(old,t.preferred),b=Math.min(next,t.preferred);
                const family=t.id==='direct.lats'?220:t.id==='direct.upper_back'?140:
                    t.id.startsWith('fractional.')?100:t.id.startsWith('direct.')?(t.weight>=3?100:55):40;
                preferredGain+=t.weight*family*(b-a)*(2*t.preferred-a-b)/t.preferred/t.preferred;
            }else preferredGain+=t.weight*(Math.min(next,t.preferred)-Math.min(old,t.preferred));
        }
        if(before===0)for(const [key,credit] of o.extensionCredits){
            const regular=o.credits.find(([k])=>k===key)?.[1]??0;
            if(dose.get(key)+n*regular+credit>ceiling(targetById.get(key)))return null;
        }
        // Builder plans: a day without a compound opens one before more
        // isolations (a priority, not a hard bound; the audit is unchanged).
        return {o,n,extra,minimumGain,preferredGain,focusGain,dayGain:reserveDays&&before===0&&d.visits<d.minVisits?1:0,
            compoundGain:before===0&&o.compound&&d.compounds<d.minCompoundVisits?1:0,
            // Under a shared exercise cap, keep a muscle on each day it needs
            // to stay trained twice a week (planBudgetedCycle's coverMuscles).
            // A muscle still trained on fewer than two days counts double, so
            // a second triceps day comes before a second rear-delt exercise.
            coverGain:before===0?o.covers.filter(m=>d.coverMuscles.includes(m)&&!d.covered.has(m))
                .reduce((n,m)=>n+([...dayState.values()].filter(x=>x.covered.has(m)).length<2?2:1),0):0};
    }
    // No row on more than two days a week (Haiden, Dec 30, Full Body: the
    // chest-supported row was on four of five days). A row that would open
    // on a third day becomes another row on that day with the same sets
    // where one fits (his pick: back keeps its volume), else it stays.
    const isRow=o=>o.compound&&o.exclusiveGroup==='horizontal_pull';
    const rowDays=o=>[...(usedDays.get(o.exerciseId)??[])].filter(day=>day!==o.dayId).length;
    function rowSwap(a){
        if(input.distinctRows!==true||counts.get(a.o.id)||!isRow(a.o)||rowDays(a.o)<2)return null;
        // The closest row first: the same credits (lats against upper back,
        // biceps, rear delts) so the week's other doses hold.
        const credit=new Map(a.o.credits),distance=x=>{const c=new Map(x.credits);
            return [...new Set([...credit.keys(),...c.keys()])].reduce((n,k)=>n+Math.abs((credit.get(k)??0)-(c.get(k)??0)),0);};
        const swaps=options.filter(x=>x!==a.o&&x.dayId===a.o.dayId&&isRow(x)&&!counts.get(x.id)&&rowDays(x)<2&&!x.balanceOnly&&!x.fillOnly)
            .sort((x,y)=>distance(x)-distance(y)||y.preference-x.preference||order(x.id,y.id));
        for(const x of swaps){const b=trial(x,a.n);if(b)return b;}
        return null;
    }
    function award(a){
        a=rowSwap(a)??a;
        const {o,n,extra}=a,old=counts.get(o.id),d=dayState.get(o.dayId);
        if(!old){d.visits++;if(o.exerciseId!==undefined){if(!usedDays.has(o.exerciseId))usedDays.set(o.exerciseId,new Set());usedDays.get(o.exerciseId).add(o.dayId);}if(o.compound)d.compounds++;for(const m of o.covers)d.covered.add(m);if(o.barbell)d.barbellVisits++;if(o.exclusiveGroup){d.groups.add(group(o));d.rows.add((filling||pairAll)&&o.pairedGroup||o.exclusiveGroup);}if(o.pairedGroup){d.groups.add(o.pairedGroup);d.rows.add(o.pairedGroup);}}
        counts.set(o.id,old+n);d.seconds+=extra;workingSets+=n;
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
        // Which visit did not fit, and the required ones already on its day:
        // the Builder may then build the week without a method's second lift.
        if(!a)return unresolved('REQUIRED_VISIT_CONFLICT',{...evidence(),conflict:{optionId:o.id,dayId:o.dayId,
            time:dayState.get(o.dayId).seconds+cost(o,counts.get(o.id)+o.requiredSets)-cost(o,counts.get(o.id))>dayState.get(o.dayId).maximumSeconds,
            placed:options.filter(x=>x.requiredSets&&x.dayId===o.dayId&&counts.get(x.id)>0).map(x=>x.id)}});
        award(a);
    }
    // Lexicographic target deficit improvement, then useful dose per
    // additional second, then stable option ID. No reward for filler.
    // Builder plans (days with a session range) leave headroom: work that
    // only adds preferred dose may not take any muscle past halfway between
    // its preferred dose and its maximum. The rest is room for sets the
    // lifter adds, not volume spent because a compound credits it too.
    const headroom=days.some(d=>d.minimumSeconds>0);
    const pastHeadroom=(o,n)=>headroom&&o.credits.some(([key,credit])=>{const t=targetById.get(key);
        return /^(fractional|direct)\./.test(key)&&t.max>t.preferred&&dose.get(key)+credit*n>t.preferred+(t.max-t.preferred)/2;});
    // Builder plans spread the week: work counts for more on a day that
    // still has room than on one that is nearly full, so one day does not
    // carry the arms, neck and traps while another runs short.
    const roomy=x=>{if(!headroom)return 1;const d=dayState.get(x.o.dayId);
        return d.maximumSeconds>0?Math.max(0.5,Math.min(1.25,1.4-d.seconds/d.maximumSeconds)):1;};
    function better(a,b){
        if(!b)return true;
        // Roster first (added lifts on an unchanged schedule): exercises the
        // athlete already does come before any new one that still helps.
        if(input.rosterFirst===true&&a.o.retained!==b.o.retained)return a.o.retained;
        if(a.dayGain!==b.dayGain)return a.dayGain>b.dayGain;
        if(a.compoundGain!==b.compoundGain)return a.compoundGain>b.compoundGain;
        // A retry that emphasizes the minimums the first try left unmet places
        // them before spreading a muscle over more days: six full-body days
        // each covering back with a row filled the weekly back ceiling before
        // any lat work (Dec 29). The first try is unchanged, and so is every
        // week without the Builder's weekly floor (the planner's PPL, tight
        // three-day and two-day reviews were built on the plain order).
        if(emphasis.size&&floorWeek&&a.focusGain!==b.focusGain)return a.focusGain>b.focusGain;
        if(a.coverGain!==b.coverGain)return a.coverGain>b.coverGain;
        if(timeDensity){
            const left=a.minimumGain*Math.max(1,b.extra),right=b.minimumGain*Math.max(1,a.extra);
            if(left!==right)return left>right;
        }
        if(headroom){const left=a.minimumGain*roomy(a),right=b.minimumGain*roomy(b);if(left!==right)return left>right;}
        if(a.minimumGain!==b.minimumGain)return a.minimumGain>b.minimumGain;
        // Builder plans vary the week: an exercise already on another day
        // counts for less than a different exercise of similar value, so a
        // second exposure picks another press, curl or extension when one
        // fits as well. Dose and time checks are unchanged.
        // An exercise the athlete already does on that day (roster continuity)
        // is never a repeat: variety is chosen once, not rotated each week.
        const repeat=x=>input.varyExercises===true&&!(input.preferRosterContinuity===true&&x.o.retained)&&
            !counts.get(x.o.id)&&[...(usedDays.get(x.o.exerciseId)??[])].some(day=>day!==x.o.dayId);
        const bonus=x=>(input.preferRosterContinuity===true&&x.o.retained?115:100)*(repeat(x)?0.8:1)*(x.o.awayFromHome?0.5:1)*roomy(x);
        const left=a.preferredGain*b.extra*bonus(a),right=b.preferredGain*a.extra*bonus(b);
        if(left!==right)return left>right;
        if(a.preferredGain!==b.preferredGain)return a.preferredGain>b.preferredGain;
        if(a.o.retained!==b.o.retained)return a.o.retained;
        if(a.o.preference!==b.o.preference)return a.o.preference>b.o.preference;
        if(a.o.selectionRank!==b.o.selectionRank)return a.o.selectionRank<b.o.selectionRank;
        return order(a.o.id,b.o.id)<0;
    }
    // Preallocate scarce, previously stranded coverage while all remaining
    // time is available. Choose useful multi-muscle work per second and
    // use the same trial checks as the ordinary allocator.
    for(let step=0;step<12&&reservationIds.some(id=>dose.get(id)<targetById.get(id).min);step++){
        let winner=null;
        for(const o of options){
            const n=counts.get(o.id)?1:o.minimumVisitSets;
            candidatesChecked++;
            const a=trial(o,n);if(!a)continue;
            const gain=o.credits.reduce((sum,[id,c])=>sum+(reservationIds.includes(id)?
                Math.min(n*c,Math.max(0,targetById.get(id).min-dose.get(id))):0),0);
            if(!gain)continue;
            if(!winner||gain*winner.a.extra>winner.gain*a.extra||
                (gain*winner.a.extra===winner.gain*a.extra&&better(a,winner.a)))winner={a,gain};
        }
        if(!winner)break;
        award(winner.a);
    }
    // In a split with an Upper and a Pull day (distinctVerticalPulls), a
    // week's second pulldown or pull-up is another variant where the day
    // has one (Haiden, Dec 29: a lat pulldown on Upper and a wide-grip one on
    // Pull): a vertical pull already on another day waits while a different
    // one on this day is still open. Any of them is taken when none other is.
    const verticalPull=o=>o.compound&&o.credits.some(([k,c])=>k==='pattern.vertical_pull'&&c>=1000);
    const elsewhere=o=>[...(usedDays.get(o.exerciseId)??[])].some(day=>day!==o.dayId);
    const repeatPull=o=>input.distinctVerticalPulls===true&&!counts.get(o.id)&&verticalPull(o)&&elsewhere(o)&&
        options.some(x=>x!==o&&x.dayId===o.dayId&&verticalPull(x)&&!counts.get(x.id)&&!elsewhere(x)&&!x.balanceOnly&&!x.fillOnly&&trial(x,x.minimumVisitSets));
    while(awards<MAX_AWARDS){
        let winner=null;
        for(const o of options){
            const n=counts.get(o.id)?1:o.minimumVisitSets;
            candidatesChecked++;
            if(repeatPull(o))continue;
            const a=trial(o,n);
            if(a&&a.minimumGain===0&&a.dayGain===0&&a.compoundGain===0&&pastHeadroom(o,n))continue;
            if(a&&(a.minimumGain>0||a.preferredGain>0||(model.visitFloor===true&&a.dayGain>0))&&better(a,winner))winner=a;
        }
        if(!winner)break;
        award(winner);
    }
    // Session range (Builder plans): a day below the lower bound of its
    // session range keeps adding useful work, sets on exercises it already
    // has before new exercises, up to halfway between each muscle's
    // preferred dose and its maximum and the day's own exercise, barbell
    // and time limits. Muscles still below
    // their preferred dose and prioritised muscles come first.
    filling=true;
    if(targets.every(t=>dose.get(t.id)>=t.min)&&[...dayState.values()].every(d=>d.visits>=d.minVisits))while(awards<MAX_AWARDS){
        let winner=null,best=0;
        for(const o of options){
            const d=dayState.get(o.dayId);
            // A week bound to keep its predecessor's working sets (a new
            // topology for the next block) also fills any day with time left.
            const short=d.minimumSeconds&&d.seconds<d.minimumSeconds,below=workingSets<(input.workingSetFloor??0);
            if((!short&&!below)||o.balanceOnly)continue;
            const old=counts.get(o.id),n=old?1:o.minimumVisitSets;
            if(!below&&pastHeadroom(o,n))continue;
            // A Builder day fills toward each muscle's dose for this week and a
            // little past it (15%), not to its maximum: the block adds sets week
            // to week, so most time left in an early week stays time left
            // (Haiden's SekuFit plan, Dec 25 2026).
            // A focus muscle (weight 3 and up) may take a short day past its
            // dose, still within the headroom above: that is the useful work a
            // day below its session range adds (Haiden, Dec 29: fill
            // hypertrophy days to the range's low end with work for focus
            // muscles or muscles below their target, no filler).
            if(!below&&headroom&&o.credits.some(([key,credit])=>{const t=targetById.get(key);
                return credit>=500&&/^(fractional|direct)\./.test(key)&&t.preferred>0&&t.weight<3&&dose.get(key)+credit*n>t.preferred;}))continue;
            candidatesChecked++;
            const a=trial(o,n);if(!a)continue;
            let value=0;
            for(const [key,credit] of o.credits){const t=targetById.get(key);if(!t.preferred)continue;
                value+=t.weight*(emphasis.get(key)??1)*credit*n*t.preferred/Math.max(t.preferred,dose.get(key));}
            if(value<=0)continue;
            const score=value/Math.max(1,a.extra)*(old?1.5:1);
            if(score>best||(score===best&&winner&&order(o.id,winner.o.id)<0)){best=score;winner=a;}
        }
        if(!winner)break;
        award(winner);
    }
    filling=false;
    const stats=evidence();
    const rows=options.filter(o=>counts.get(o.id)>0)
        .map(o=>({optionId:o.id,sets:counts.get(o.id)}));
    if(stats.unmet.length||stats.unmetDays?.length||awards>=MAX_AWARDS){
        if(awards<MAX_AWARDS)onStranded?.(rows,stats);
        return unresolved(awards>=MAX_AWARDS?'SEARCH_LIMIT':stats.unmet.length?'MINIMUM_DOSE_UNRESOLVED':'MINIMUM_DAY_VISITS_UNRESOLVED',stats);
    }
    const audit=auditRows(input,model,rows);
    if(audit.status!=='pass')return unresolved('INDEPENDENT_AUDIT_FAILED',{...stats,audit});
    return {status:'constructed_for_review',proposal:{rows,audit},evidence:stats};
}

/** Independent full calculation, without search or incremental state.
 * This checks the declared construction constraints, NOT recovery, reps,
 * progression, equipment eligibility or other yet-unimplemented policies. */
export function auditConstructedWeek(input,rows){
    return auditRows(input,normalize(input),rows);
}

// Internal callers already validated this contract. Recompute every total
// from the selected rows, without using the allocator's running counters.
function auditRows(input,model,rows){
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
        // A paired second compound counts under its own line.
        const groups=active.map(o=>o.pairedGroup&&active.some(x=>x!==o&&x.exclusiveGroup===o.exclusiveGroup)?o.pairedGroup:o.exclusiveGroup).filter(Boolean);
        if(new Set(groups).size!==groups.length)issues.push('EXCLUSIVE_GROUP:'+d.id);
        if(seconds>d.maximumSeconds)issues.push('TIME:'+d.id);
        if(active.length>d.maxVisits)issues.push('VISITS:'+d.id);
        if(active.length<d.minVisits)issues.push('MIN_VISITS:'+d.id);
        if(barbellVisits>d.maxBarbellVisits)issues.push('BARBELL:'+d.id);
        return {dayId:d.id,seconds,serialSeconds,savedSeconds,visits:active.length,barbellVisits};
    });
    // Authored work may pass a muscle's ceiling (constructCandidate).
    const requiredCredit=new Map();
    for(const o of options)if(o.requiredSets)for(const [key,credit] of o.credits)requiredCredit.set(key,(requiredCredit.get(key)??0)+o.requiredSets*credit);
    const totals=new Map();
    for(const [id,n] of seen){
        const o=byId.get(id);
        for(const [key,c] of o.credits)totals.set(key,(totals.get(key)??0)+n*c);
        for(const [key,c] of o.extensionCredits)totals.set(key,(totals.get(key)??0)+c);
    }
    const ledgers=targets.map(t=>{
        const actual=totals.get(t.id)??0;
        if(actual<t.min||actual>(t.raisableCeiling?Math.max(t.max,requiredCredit.get(t.id)??0):t.max))issues.push('DOSE:'+t.id);
        return {id:t.id,actual,min:t.min,preferred:t.preferred,max:t.max};
    });
    const workingSets=sum([...seen.values()]);
    if(input.capacityWorkingSetCap!==undefined&&workingSets>input.capacityWorkingSetCap)issues.push('CAPACITY_WORKING_SET_CAP');
    return {status:issues.length?'fail':'pass',issues,days:measurements,ledgers,workingSets};
}
