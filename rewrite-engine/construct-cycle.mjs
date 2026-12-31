import {reallocateWeek} from './weekly-reallocation.mjs';
import {prepareRetainedWeek,isOwned} from './constructive-retention.mjs';
import {constructWeek,auditConstructedWeek,visitFloorActive} from './construct-week.mjs';
import {memo,nameOf,digest} from './pure-memo.mjs';
import {catalogWeekContract,executablePredecessor} from './catalog-contract.mjs';
import {realizePrescriptionRows} from './prescription-policy.mjs';
import {selectWeekTechniques} from './automatic-techniques.mjs';
import {reserveRenewalPairs} from './pair-policy.mjs';
import {ALTERNATING_UPPER_LOWER,alternatingUpperLowerDays} from './automatic-topologies.mjs';

// Candidate cycle review, not issuance. Each week gets its explicit policy
// BEFORE construction; no post-projection multiplier or repair pass. A
// declared continuity constraint is a refusal gate, never permission to add
// filler or change a hard bound. Predecessor is the actual prior constructed
// week within this review, not simulated observed history.
const integer=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const phaseIds=new Set(['foundation','hypertrophy_accumulation','mixed_accumulation',
    'strength_accumulation','intensification','peak','maintenance','recovery']);
const fail=(reason,detail,completed=[])=>({status:'cycle_unresolved',reason,detail,
    proposal:null,evidence:{completedWeeks:completed.length,completed}});
const ratio=v=>integer(v,0,1000);
// A familiar-only taper candidate is an optional alternative, not a new
// eligibility constraint. Keep the baseline if the bounded search cannot
// satisfy the same weekly set count, focus dose, target quality or time.
// In a real taper, an otherwise equivalent familiar roster can be worth
// a small shift in daily clock balance. The original strict comparator
// remains the default for callers without the reviewed taper context.
function acceptablePeakSpread(before,after){
    const spread=a=>Math.max(...a.days.map(d=>d.seconds))-Math.min(...a.days.map(d=>d.seconds));
    const longest=Math.max(...after.days.map(d=>d.seconds));
    const beforeLongest=Math.max(...before.days.map(d=>d.seconds));
    // Keeping familiar exercises in a taper may widen the gap between the
    // shortest and longest day by ten minutes; the longest day by five.
    return spread(after)<=spread(before)+600&&longest<=beforeLongest+300;
}
// The unconstrained familiar search can meet every dose target with a
// different number of working sets. Before rejecting it for changing the
// taper, try the same bounded solver with the baseline's exact set count.
// The temporary search ledger is never part of an executable prescription;
// re-audit the selected rows against the original contract and still require
// the caller's unchanged dose, fatigue, ownership and time comparisons.
function constructSetMatchedPeakAlternative(contract,options,workingSets,allowRetry,retryUnresolved=false){
    const original={...contract,options};
    const first=constructWeek(original);
    if(!allowRetry||first.status!=='constructed_for_review'&&!retryUnresolved||first.status==='constructed_for_review'&&first.proposal.audit.workingSets===workingSets||
        !integer(workingSets,1,600)||contract.targets.length>=100)return first;
    const id='construction.peak_working_sets';
    if(contract.targets.some(t=>t.id===id))return first;
    const target={id,min:workingSets*1000,preferred:workingSets*1000,max:workingSets*1000,weight:1};
    const matched=constructWeek({...original,targets:[...contract.targets,target],
        options:options.map(o=>({...o,credits:{...o.credits,[id]:1000}}))});
    if(matched.status!=='constructed_for_review')return first;
    const audit=auditConstructedWeek(original,matched.proposal.rows);
    if(audit.status!=='pass'||audit.workingSets!==workingSets)return first;
    return {...matched,proposal:{...matched.proposal,audit},
        evidence:{...matched.evidence,setMatchedPeakRetry:true}};
}
// A second familiar-only solve can reserve the baseline's actual focused
// dose and achieved preferred dose up front. The temporary floors do not
// alter the original audit or the final comparator. No relaxed acceptance
// and no novel option is introduced by this search.
function constructDoseMatchedPeakAlternative(contract,options,baseline,focusIds,retryUnresolved=false){
    const a=baseline.proposal.audit;
    const byId=new Map(a.ledgers.map(t=>[t.id,t.actual]));
    const targets=contract.targets.map(t=>{
        const actual=byId.get(t.id);
        if(!Number.isSafeInteger(actual))return t;
        if(t.id.startsWith('fatigue.'))return {...t,max:Math.min(t.max,actual),
            preferred:Math.min(t.preferred,actual)};
        const min=Math.max(t.min,focusIds.has(t.id)?actual:Math.min(t.preferred,actual));
        return {...t,min,preferred:Math.max(t.preferred,min)};
    });
    if(targets.some(t=>t.min>t.preferred||t.preferred>t.max))return null;
    const candidate=constructSetMatchedPeakAlternative({...contract,targets},options,a.workingSets,true,retryUnresolved);
    if(candidate.status!=='constructed_for_review')return null;
    const audit=auditConstructedWeek({...contract,options},candidate.proposal.rows);
    if(audit.status!=='pass'||audit.workingSets!==a.workingSets)return null;
    return {...candidate,proposal:{...candidate.proposal,audit},evidence:{...candidate.evidence,doseMatchedPeakRetry:true}};
}
export function chooseFamiliarPeak(contract,baseline,prior,focusIds,{boundedClockTradeoff=false,doseMatchedRetry=false}={}){
    if(baseline.status!=='constructed_for_review'||!prior.size)return baseline;
    const familiar=new Set([...prior.values()].map(v=>v.exerciseId));
    const byId=new Map(contract.options.map(o=>[o.id,o]));
    const unfamiliar=result=>result.proposal.rows.filter(r=>!familiar.has(byId.get(r.optionId).exerciseId)&&!byId.get(r.optionId).requiredSets).length;
    const originalNovel=unfamiliar(baseline);
    if(!originalNovel)return baseline;
    const options=contract.options.filter(o=>o.requiredSets||o.balanceProtected||familiar.has(o.exerciseId));
    let candidate=constructSetMatchedPeakAlternative(contract,options,
        baseline.proposal.audit.workingSets,boundedClockTradeoff);
    const record=(result,reason,selected=false)=>({...result,evidence:{...result.evidence,
        familiarPeak:{reason,selected,baselineNovel:originalNovel,selectedNovel:unfamiliar(result)}}});
    const compare=candidate=>{
    if(candidate.status!=='constructed_for_review')return record(baseline,candidate.reason);
    const a=baseline.proposal.audit,b=candidate.proposal.audit;
    const actual=new Map(b.ledgers.map(t=>[t.id,t.actual]));
    const beforeRows=new Map(baseline.proposal.rows.map(r=>[r.optionId,r.sets]));
    const afterRows=new Map(candidate.proposal.rows.map(r=>[r.optionId,r.sets]));
    if(contract.options.some(o=>(o.requiredSets||o.balanceProtected)&&
        (beforeRows.get(o.id)??0)!==(afterRows.get(o.id)??0)))return record(baseline,'PROTECTED_SLOT_CHANGED');
    if(a.ledgers.some(t=>t.id.startsWith('fatigue.')&&actual.get(t.id)>t.actual))return record(baseline,'FATIGUE_INCREASED');
    const deficit=audit=>audit.ledgers.reduce((n,t)=>n+Math.max(0,t.preferred-t.actual)*(contract.targets.find(x=>x.id===t.id)?.weight??1),0);
    if(a.workingSets!==b.workingSets)return record(baseline,'WORKING_SET_COUNT_CHANGED');
    if(a.ledgers.some(t=>focusIds.has(t.id)&&actual.get(t.id)<t.actual&&(!boundedClockTradeoff||actual.get(t.id)<Math.min(t.preferred,t.actual-1000))))return record(baseline,'FOCUS_DOSE_REDUCED');
    // In a taper, a familiar week may give up a little dose to avoid a new
    // exercise: a focus target may lose one set, or more while it stays at
    // its preferred dose; about one focused set of preferred dose in all
    // (deficits are weighted); never a minimum (the audit holds every floor).
    if(deficit(b)>deficit(a)+(boundedClockTradeoff?4000:0))return record(baseline,'PREFERRED_DOSE_REDUCED');
    // A taper may spend up to four more minutes in the week to keep
    // exercises the lifter already knows instead of introducing new ones.
    const extra=b.days.reduce((n,d)=>n+d.seconds,0)-a.days.reduce((n,d)=>n+d.seconds,0);
    if(extra>(boundedClockTradeoff?240:0))return record(baseline,'TOTAL_TIME_INCREASED');
    // Preserve the verified daily clock balance as well as total duration.
    const spread=audit=>Math.max(...audit.days.map(d=>d.seconds))-Math.min(...audit.days.map(d=>d.seconds));
    if(spread(b)>spread(a)&&(!boundedClockTradeoff||!acceptablePeakSpread(a,b)))return record(baseline,'DAY_BALANCE_REGRESSED');
    if(unfamiliar(candidate)>=originalNovel)return record(baseline,'NO_NOVELTY_IMPROVEMENT');
    return record(candidate,'FAMILIAR_ALTERNATIVE_SELECTED',true);
    };
    const first=compare(candidate);
    if(first.evidence?.familiarPeak?.selected||!boundedClockTradeoff||!doseMatchedRetry||
        !['PREFERRED_DOSE_REDUCED','FOCUS_DOSE_REDUCED'].includes(first.evidence?.familiarPeak?.reason))return first;
    const matched=constructDoseMatchedPeakAlternative(contract,options,baseline,focusIds);
    if(!matched)return first;
    const second=compare(matched);
    return second.evidence?.familiarPeak?.selected?second:first;
}

// Builder blocks first try to keep each day's exercise count through the
// block; a block that cannot be built that way (a re-optimize after a
// trained week whose kept rows leave no room) is built as before.
// The Builder's per-session caps and day patterns (automatic-intent
// builderSessionWindows) shape construction only. The saved week keeps no
// trace of them, so a swap, an added set or an added lift the lifter chooses
// mid-week isn't held to them; every other limit still applies.
const CONSTRUCTION_WINDOW=/^(window\.)?(session|pattern)-/;
// A peak's test week keeps only its main-lift days, in the block's order.
function primerDays(order,kept){
    let i=0;
    for(const d of kept){while(i<order.length&&JSON.stringify(order[i])!==JSON.stringify(d))i++;if(i===order.length)return false;i++;}
    return kept.length>0&&kept.length<=order.length;
}
// The tries of a plan ask for the same cycle many times over (each day size and
// session length, and each later step that proves the one before); it is built
// once. sharedCycle's answer is the kept one: read it, never change it.
const keptCycles=memo(64,{copy:false,short:true});
export function sharedCycle(input,options={}){
    if(!Array.isArray(input?.catalog))return buildCycle(input,options);
    const {catalog,...rest}=input;
    // A block's weeks mostly share one list of visits, by far the longest part.
    // Visits may be edited in place between calls. Reuse their text only within one request.
    const visits=new Map();
    const key=v=>{if(!visits.has(v))visits.set(v,digest(JSON.stringify(v)??"none"));return visits.get(v);};
    const asked={...rest,blocks:rest.blocks?.map?.(b=>({...b,weeks:b?.weeks?.map?.(w=>({...w,visits:key(w?.visits)}))}))};
    return keptCycles(JSON.stringify([asked,options,visitFloorActive()])+nameOf(catalog),()=>buildCycle(input,options));
}
export const constructCycle=(input,options={})=>structuredClone(sharedCycle(input,options));
function buildCycle(input,options){
    const steady=constructCycleOnce(input,options,true);
    if(steady.status==='cycle_constructed_for_review'||!input?.blocks?.some?.(b=>b?.weeks?.some?.(w=>w?.varyExercises===true)))return steady;
    return constructCycleOnce(input,options,false);
}
// Reuse the same catalog, continuity and realization gates as generation.
// A supplemental visit is optional, never an authored ceiling override.
export function reconstructPriorityBlock(input,rows){
    if(input?.blocks?.length!==1||!Array.isArray(rows)||rows.length!==input.blocks[0]?.weeks?.length||
        !['hypertrophy_accumulation','mixed_accumulation'].includes(input.blocks[0]?.phase)||
        input.predecessorWeek||input.lockedWeeks?.length||input.retentionWeeks?.length||input.swapRetentionWeeks?.length)
        return fail('INVALID_PRIORITY_BLOCK',null);
    return constructCycleOnce(input,{},false,rows);
}
// Reaudit the complete sequence after a building block changes. Week
// indices are absolute here, including the unchanged strength and peak rows.
export function reconstructPriorityCycle(input,rows){
    if(!Array.isArray(input?.blocks)||!Array.isArray(rows)||
        input.blocks.reduce((n,b)=>n+b.weeks.length,0)!==rows.length||
        input.predecessorWeek||input.lockedWeeks?.length||input.retentionWeeks?.length||input.swapRetentionWeeks?.length)
        return fail('INVALID_PRIORITY_CYCLE',null);
    return constructCycleOnce(input,{},false,rows);
}
function constructCycleOnce(input,{reviewedPersonalPairPeakTaper=false}={},steadyRoster=true,priorityRows=null){
    if(!input||!Array.isArray(input.blocks)||!integer(input.blocks.length,1,8)||
        !Array.isArray(input.catalog)||!Array.isArray(input.equipment)||
        !Array.isArray(input.excludedExerciseIds)||typeof input.allowBodyweight!=='boolean')
        return fail('INVALID_CYCLE_CONTRACT',null);
    const seen=new Set();
    let total=0;
    for(const block of input.blocks){
        if(!block||typeof block.id!=='string'||!block.id||seen.has(block.id)||
            !phaseIds.has(block.phase)||!Array.isArray(block.weeks)||
            !integer(block.weeks.length,1,104))return fail('INVALID_BLOCK',block?.id??null);
        seen.add(block.id);total+=block.weeks.length;
        if(total>104)return fail('CYCLE_TOO_LONG',null);
    }
    const completed=[];
    let predecessor=null,previousLedger=null,previousDayOrder=null,initialVisits=null,predecessorRequired=null;
    let productiveBaseline=null,previousPhase=null,priorBlockVisits=null;
    if(input.predecessorWeek!==undefined){
        const first=input.blocks[0].weeks[0];
        if(!Array.isArray(first?.targets))return fail('INVALID_PREDECESSOR_TARGETS',null);
        const seed=executablePredecessor(input.predecessorWeek,input.catalog,first.targets.map(t=>t.id));
        if(seed.status!=='predecessor_ready')return fail('PREDECESSOR_REFUSED',seed);
        predecessor=seed.predecessor.workingSets;
        previousLedger=new Map(seed.predecessor.ledger.map(t=>[t.id,t.actual]));
        previousDayOrder=JSON.stringify(seed.predecessor.dayOrder);
        initialVisits=new Map(seed.predecessor.visits.map(v=>[v.id,v]));
        previousPhase=input.predecessorWeek.phase??null;
        if(previousPhase!=='recovery')productiveBaseline={sets:predecessor,ledger:previousLedger};
    }
    let lastBuildingRows=null;
    for(const block of input.blocks){
        let dayOrder=null,previousVisits=completed.length===0?initialVisits:null;
        const alternating=block.alternatingUpperLower!==undefined,parityVisits=new Map();
        // Builder blocks keep one exercise count per day: the first week's.
        let blockRoster=null,blockRows=null;
        if(alternating&&(block.alternatingUpperLower!==ALTERNATING_UPPER_LOWER||input.blocks.length!==1||input.predecessorWeek||
            block.phase!=='hypertrophy_accumulation'||block.weeks.length<2||block.weeks.length%2||
            !alternatingUpperLowerDays(block.weeks[0]?.days,0)))return fail('INVALID_ALTERNATING_UPPER_LOWER_BLOCK',block.id,completed);
        for(let index=0;index<block.weeks.length;index++){
            let policy=block.weeks[index];
            const where={blockId:block.id,weekInBlock:index+1,absoluteWeek:completed.length+1};
            if(!policy||!Array.isArray(policy.days)||
                !integer(policy.minimumWorkingSets,0,3600)||
                !integer(policy.maximumWorkingSets,policy.minimumWorkingSets,3600)||
                !ratio(policy.minimumPreviousSetRatioPermille)||
                (policy.maximumPreviousSetRatioPermille!==null&&
                    !integer(policy.maximumPreviousSetRatioPermille,0,10000))||
                (policy.maximumPreviousSetRatioPermille!==null&&
                    policy.maximumPreviousSetRatioPermille<policy.minimumPreviousSetRatioPermille))
                return fail('INVALID_WEEK_POLICY',where,completed);
            const thisOrder=JSON.stringify(policy.days.map(d=>[d?.id,d?.intent??null]));
            if(index===0&&previousDayOrder!==null&&thisOrder!==previousDayOrder&&
                block.allowSplitChangeFromPrevious!==true)
                return fail('UNAUTHORIZED_BLOCK_SPLIT_CHANGE',where,completed);
            if(alternating){
                const expected=alternatingUpperLowerDays(block.weeks[0].days,index);
                if(JSON.stringify(expected.map(d=>[d.id,d.intent]))!==thisOrder||policy.retainPreviousVisits===true)
                    return fail('INVALID_ALTERNATING_UPPER_LOWER_WEEK',where,completed);
                previousVisits=parityVisits.get(index%2)??null;
            }else if(dayOrder!==null&&thisOrder!==dayOrder&&!(policy.terminalPrimer===true&&block.phase==='peak'&&
                index===block.weeks.length-1&&primerDays(JSON.parse(dayOrder),JSON.parse(thisOrder))))
                return fail('UNAUTHORIZED_IN_BLOCK_SPLIT_CHANGE',where,completed);
            dayOrder=thisOrder;
            // Recovery is a temporary workload, not a new productive dose baseline.
            const restoringFromRecovery=previousPhase==='recovery'&&block.phase!=='recovery';
            if(restoringFromRecovery&&productiveBaseline){
                predecessor=productiveBaseline.sets;previousLedger=productiveBaseline.ledger;
            }
            const historical=input.lockedWeeks?.[where.absoluteWeek-1];
            const swapSource=input.swapRetentionWeeks?.[where.absoluteWeek-1];
            const source=input.retentionWeeks?.[where.absoluteWeek-1]??swapSource;
            const protectedBaseline=input.retainProtectedPredecessor===true?input.predecessorWeek:null;
            if(historical){
                if(historical.blockId!==block.id||historical.phase!==block.phase||historical.weekInBlock!==index+1||
                    JSON.stringify(historical.sessions.map(s=>[s.dayId,s.intent??null]))!==thisOrder)
                    return fail('LOCKED_SOURCE_TOPOLOGY_MISMATCH',where,completed);
                const seed=executablePredecessor(historical,input.catalog,policy.targets.map(t=>t.id));
                if(seed.status!=='predecessor_ready')return fail('LOCKED_SOURCE_DOSE_UNRESOLVED',{...where,seed},completed);
                predecessor=seed.predecessor.workingSets;
                previousLedger=new Map(seed.predecessor.ledger.map(t=>[t.id,t.actual]));
                previousDayOrder=thisOrder;
                previousVisits=new Map(seed.predecessor.visits.map(v=>[v.id,v]));
                if(alternating)parityVisits.set(index%2,previousVisits);
                previousPhase=block.phase;
                if(block.phase!=='recovery')productiveBaseline={sets:predecessor,ledger:previousLedger};
                completed.push({...structuredClone(historical),...where,historicalSource:true});
                continue;
            }
            if(source){
                if(source.blockId!==block.id||source.phase!==block.phase||
                    source.weekInBlock!==where.weekInBlock||
                    JSON.stringify(source.sessions.map(s=>[s.dayId,s.intent??null]))!==thisOrder)
                    return fail('RETENTION_SOURCE_TOPOLOGY_MISMATCH',where,completed);
                const retained=prepareRetainedWeek({...policy,equipment:input.equipment,
                    excludedExerciseIds:input.excludedExerciseIds,allowBodyweight:input.allowBodyweight},
                    source,input.catalog,{preserveDose:!swapSource});
                if(retained.status!=='retention_ready')
                    return fail('RETENTION_CONSTRAINT_REFUSED',{...where,retained},completed);
                policy=retained.policy;
            }
            if(protectedBaseline&&!source){
                if(block.phase!==protectedBaseline.phase||
                    thisOrder!==JSON.stringify(protectedBaseline.sessions.map(s=>[s.dayId,s.intent??null])))
                    return fail('PROTECTED_ADAPTATION_TOPOLOGY_MISMATCH',where,completed);
                const ids=new Set(protectedBaseline.protectedSlotIds??[]);
                // Same-structure maintenance may reserve every previous
                // ordinary row for this construction only. The source
                // plan's actual protection metadata remains unchanged.
                for(const s of protectedBaseline.sessions)for(const e of s.exercises)
                    if(isOwned(e)||input.retainExactMaintenancePredecessor===true)ids.add(e.slotId);
                // Retain every member of a reviewed group alongside protected
                // personal rows; partial groups cannot be independently audited.
                if(input.carryPairPredecessor===true)for(const s of protectedBaseline.sessions)
                    for(const g of s.executionGroups??[])for(const id of g.optionIds)ids.add(id);
                if(ids.size){
                    const exact={...protectedBaseline,protectedSlotIds:[...ids],
                        sessions:protectedBaseline.sessions.map(s=>({...s,
                            exercises:s.exercises.filter(e=>ids.has(e.slotId))}))};
                    // Block-scoped protocols cannot be copied into a new
                    // block with stale identities. Require dedicated review.
                    // A Builder amplifier (automatic source) is placed by this
                    // construction's own policy, not copied as a stale protocol.
                    if(exact.sessions.some(s=>s.exercises.some(e=>e.prescription?.percentageProtocol||
                        e.prescription?.straightCurve||e.prescription?.strengthScheme||
                        e.prescription?.advancedTechnique&&e.prescription.techniqueContext?.source!=='automatic')))
                        return fail('PROTECTED_PROTOCOL_RENEWAL_REQUIRES_REVIEW',where,completed);
                    const retained=prepareRetainedWeek({...policy,equipment:input.equipment,
                        excludedExerciseIds:input.excludedExerciseIds,allowBodyweight:input.allowBodyweight},
                        exact,input.catalog,{preserveDose:false});
                    if(retained.status!=='retention_ready')return fail('PROTECTED_ADAPTATION_RETENTION_REFUSED',{...where,retained},completed);
                    policy=retained.policy;
                }
            }
            // Exact same-phase retention has already reserved and audited all
            // predecessor groups. Cross-phase compilation still uses the
            // destination-policy pair reservation below.
            if(input.carryPairPredecessor===true&&!source&&!protectedBaseline){
                const reserved=reserveRenewalPairs(policy,input.predecessorWeek,input.catalog,{reviewedPersonalPeakTaper:reviewedPersonalPairPeakTaper&&block.phase==='peak'});
                if(reserved.status!=='pair_renewal_ready')return fail('PAIR_RENEWAL_CONSTRUCTION_REFUSED',{...where,reserved},completed);
                policy=reserved.policy;
            }
            const requirements=policy.minimumPreviousDoseRatios??[];
            if(!Array.isArray(requirements)||requirements.some(v=>!v||typeof v.id!=='string'||!ratio(v.permille))||
                new Set(requirements.map(v=>v.id)).size!==requirements.length||
                !Array.isArray(policy.targets))
                return fail('INVALID_DOSE_CONTINUITY_POLICY',where,completed);
            const targetById=new Map(policy.targets.map(t=>[t?.id,t]));
            if(requirements.some(v=>!targetById.has(v.id)))
                return fail('UNKNOWN_DOSE_CONTINUITY_TARGET',where,completed);
            const targets=policy.targets.map(t=>({...t}));
            const continuity=[];
            // A full-roster migration starts with every existing working
            // set fixed. Optional gains in one week must not become a
            // mandatory additional workload in a different saved week.
            // Use the exact reviewed archived dose as the ceiling on the
            // provisional cross-week minimum, not as the new target.
            const archivedSeed=source&&!swapSource&&policy.seedRetainedRoster===true&&
                policy.preserveRetainedFractionalDose===true;
            const savedDose=archivedSeed?executablePredecessor(source,input.catalog,targets.map(t=>t.id)):null;
            if(archivedSeed&&savedDose.status!=='predecessor_ready')
                return fail('MIGRATED_CONTINUITY_BASELINE_UNRESOLVED',where,completed);
            const savedLedger=archivedSeed?new Map(savedDose.predecessor.ledger.map(t=>[t.id,t.actual])):null;
            if(previousLedger!==null)for(const requirement of requirements){
                const previous=previousLedger.get(requirement.id);
                if(previous===undefined)
                    return fail('MISSING_PREDECESSOR_DOSE', {...where,targetId:requirement.id},completed);
                const target=targets.find(t=>t.id===requirement.id);
                // Continuity protects a focused muscle's dose. Between training
                // blocks it keeps its share of the raised dose; in a peak or
                // deload it never asks for more than the ordinary preferred
                // dose, so the taper is not held at the raised level.
                const productive=['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'].includes(block.phase);
                // A builder strength block holds its first week's focused dose
                // (a block does not drop volume week to week); the share applies
                // where the block begins.
                const permille=policy.varyExercises===true&&index>0&&['strength_accumulation','intensification'].includes(block.phase)?1000:requirement.permille;
                const referenceMinimum=Math.min(Math.ceil(previous*permille/1000),
                    Number.isInteger(target.basePreferred)&&!productive?Math.max(target.min,target.basePreferred):Infinity);
                const minimum=archivedSeed?Math.min(referenceMinimum,savedLedger.get(requirement.id)):referenceMinimum;
                if(minimum>target.max)
                    return fail('DOSE_CONTINUITY_CONFLICT',{...where,targetId:requirement.id,
                        previous,minimum,maximum:target.max},completed);
                const baseMin=target.min;
                target.min=Math.max(target.min,minimum);
                target.preferred=Math.max(target.preferred,target.min);
                if(Number.isInteger(target.basePreferred))target.basePreferred=Math.max(target.basePreferred,target.min);
                // The week's own minimum without the Builder's floor keeps the
                // continuity it owes the week before.
                if(Number.isInteger(target.floorMin))target.floorMin=Math.min(target.min,Math.max(target.floorMin,minimum));
                continuity.push({id:requirement.id,previous,minimum,baseMin,permille:requirement.permille,
                    ...(archivedSeed&&minimum<referenceMinimum?{referenceMinimum,
                        reason:'ARCHIVED_WEEK_DOSE_PRESERVED',archivedDose:savedLedger.get(requirement.id)}:{})});
            }
            const adapted=catalogWeekContract({...policy,targets,catalog:input.catalog,
                equipment:input.equipment,excludedExerciseIds:input.excludedExerciseIds,
                allowBodyweight:input.allowBodyweight});
            if(adapted.status!=='ready_for_construction')
                return fail('CATALOG_CONTRACT_REFUSED',{...where,adapted},completed);
            const currentOptions=new Map(adapted.contract.options.map(o=>[o.id,o]));
            // Soft cross-block preference is separate from required within-block retention.
            const rosterPredecessor=previousVisits??(policy.preferRosterContinuity===true&&thisOrder===previousDayOrder?priorBlockVisits:null);
            const prior=rosterPredecessor??new Map();
            const identityMatches=o=>{
                const before=prior.get(o.id);
                return before&&before.exerciseId===o.exerciseId&&before.dayId===o.dayId;
            };
            if(policy.retainPreviousVisits===true){
                for(const [id,before] of previousVisits??new Map()){
                    const after=currentOptions.get(id);
                    if(!after||!identityMatches(after))
                        return fail('REQUIRED_ROSTER_UNAVAILABLE',{...where,optionId:id},completed);
                    after.requiredSets=Math.max(after.requiredSets,after.minimumVisitSets);
                }
            }
            const options=adapted.contract.options.map(o=>({...o,retained:!!identityMatches(o)}));
            // A named 5/3/1 deload lowers the main lifts by load, not by sets,
            // so its 25% cut applies to the work it can reduce: last week's
            // accessories. A 3-day Beginner week has 24 fixed main sets, and a
            // cut of the whole week left too few accessory sets to reach each
            // muscle's halved deload minimum (Dec 29).
            const requiredNow=options.reduce((n,o)=>n+(o.requiredSets||0),0);
            const previousSetCap=predecessor===null||policy.maximumPreviousSetRatioPermille===null?null:
                policy.terminalMainLiftDeload!==undefined&&predecessorRequired!==null?
                    requiredNow+Math.floor(Math.max(0,predecessor-predecessorRequired)*policy.maximumPreviousSetRatioPermille/1000):
                    Math.floor(predecessor*policy.maximumPreviousSetRatioPermille/1000);
            const contract={...adapted.contract,options,preferRosterContinuity:policy.preferRosterContinuity===true,
                ...(policy.varyExercises===true?{varyExercises:true}:{}),
                ...(policy.distinctVerticalPulls===true?{distinctVerticalPulls:true}:{}),
                ...(policy.distinctRows===true?{distinctRows:true}:{}),
                ...(policy.rosterFirst===true&&rosterPredecessor?{rosterFirst:true}:policy.rosterFirstSoft===true&&rosterPredecessor?{rosterFirst:true,rosterFirstSoft:true}:{}),
                ...(policy.rosterFirstSoft===true&&rosterPredecessor&&['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'].includes(block.phase)?{holdRetainedPlacement:true}:{}),
                // A week below its block's working-set floor keeps filling any
                // day with time left; without this it could only fail the bound.
                ...(policy.minimumWorkingSets>0?{workingSetFloor:policy.minimumWorkingSets}:{}),
                ...(policy.allocationPolicy==='capacity_balanced_v1'?{allocationPolicy:policy.allocationPolicy,
                    capacityWorkingSetCap:Math.min(600,policy.maximumWorkingSets,previousSetCap??600)}:{})};
            // Preserve a descending source strength/intensification
            // workload when adding optional accessory work. Carry forward
            // no more additional sets than the preceding revised week
            // received, so its originally planned reduction is retained.
            // A fresh program and a source with ascending workload are
            // unaffected. This is an allocation constraint, not a trim
            // after prescription realization.
            let archivedStrengthCeiling=null;
            if(archivedSeed&&index>0&&['strength_accumulation','intensification'].includes(block.phase)){
                const priorSource=input.retentionWeeks?.[where.absoluteWeek-2]??input.lockedWeeks?.[where.absoluteWeek-2];
                if(priorSource?.blockId===block.id&&priorSource.audit?.status==='pass'){
                    const priorSaved=executablePredecessor(priorSource,input.catalog,[]);
                    if(priorSaved.status!=='predecessor_ready')
                        return fail('MIGRATED_STRENGTH_BASELINE_UNRESOLVED',where,completed);
                    const before=priorSaved.predecessor.workingSets,now=savedDose.predecessor.workingSets;
                    if(before>=now&&predecessor>=before)
                        archivedStrengthCeiling=Math.min(600,now+predecessor-before);
                }
            }
            let baseline;
            // A building block keeps its lifts and never lowers a lift's sets:
            // a later week starts from the previous week's rows, each at least
            // at its sets, and adds sets toward the week's dose. Doses then only
            // climb or hold (program audit BLOCK_*). Where that can't build, the
            // ordinary construction decides.
            const building=['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'].includes(block.phase);
            const kept=!priorityRows&&policy.varyExercises===true&&index>0&&building&&!alternating&&!source&&!historical&&!protectedBaseline&&blockRows!==null&&
                blockRows.every(r=>currentOptions.has(r.optionId))?blockRows:null;
            // Paired lines only distinguish lifts inside a movement family.
            // When retrying an already valid roster with its family constraints
            // removed, strip the dependent line too, after a full audit.
            const verifiedRoster=kept&&kept.some(r=>currentOptions.get(r.optionId).pairedGroup)&&
                auditConstructedWeek(contract,kept).status==='pass';
            const keptOptions=less=>contract.options.filter(o=>kept.some(r=>r.optionId===o.id)).map(o=>{
                const r=kept.find(x=>x.optionId===o.id),n=Math.min(o.maximumSets,Math.max(r.sets-less,o.minimumVisitSets));
                // A kept row is required now, whatever earned it its place;
                // the rows already stood together last week, so no family
                // limit separates them now.
                const {fillOnly,exclusiveGroup,...required}=o;
                if(verifiedRoster)delete required.pairedGroup;
                return {...required,requiredSets:Math.max(o.requiredSets,n)};});
            let heldRoster=kept&&archivedStrengthCeiling===null?constructWeek({...contract,options:keptOptions(0)}):null;
            // A week whose days are already full (a main lift's sets or rest
            // grew) can't climb. It keeps the same lifts: first at the previous
            // week's dose, then one set fewer where a lift has to give one,
            // rather than reshuffling the week's lifts.
            // A retained week never goes below the dose it keeps from its source.
            const keptSource=source&&!swapSource?executablePredecessor(source,input.catalog,
                contract.targets.map(t=>t.id).filter(id=>/^(direct|fractional|region)\./.test(id))):null;
            const keptDose=keptSource?.status==='predecessor_ready'?new Map(keptSource.predecessor.ledger.map(t=>[t.id,t.actual])):new Map();
            if(heldRoster&&heldRoster.status!=='constructed_for_review'&&previousLedger!==null){
                const held=contract.targets.map(t=>{const before=Math.max(previousLedger.get(t.id)??-1,keptDose.get(t.id)??0);
                    return Number.isInteger(previousLedger.get(t.id))&&before<t.min?{...t,min:before,preferred:Math.max(before,Math.min(t.preferred,t.max))}:t;});
                for(const less of [0,1]){
                    const r=constructWeek({...contract,options:keptOptions(less),targets:less?held.map(t=>({...t,min:Math.max(keptDose.get(t.id)??0,Math.min(t.min,(previousLedger.get(t.id)??t.min)-1000))})):held});
                    if(r.status==='constructed_for_review'){heldRoster=r;break;}
                }
            }
            if(priorityRows){
                const rows=priorityRows[completed.length],audit=auditConstructedWeek(contract,rows);
                if(audit.status!=='pass')return fail('PRIORITY_ROSTER_REFUSED',{...where,issues:audit.issues},completed);
                baseline={status:'constructed_for_review',proposal:{rows,audit},evidence:{priorityReconstruction:true}};
            }else if(heldRoster?.status==='constructed_for_review')baseline=heldRoster;
            else if(archivedStrengthCeiling!==null&&contract.targets.length<100){
                const id='construction.archived_strength_sets';
                const originalMin=savedDose.predecessor.workingSets*1000;
                const bounded={...contract,targets:[...contract.targets,{id,min:originalMin,
                    preferred:originalMin,max:archivedStrengthCeiling*1000,weight:1}],
                    options:contract.options.map(o=>({...o,credits:{...o.credits,[id]:1000}}))};
                baseline=constructWeek(bounded);
                if(baseline.status==='constructed_for_review'){
                    const audit=auditConstructedWeek(contract,baseline.proposal.rows);
                    if(audit.status!=='pass'||audit.workingSets>archivedStrengthCeiling)
                        return fail('MIGRATED_STRENGTH_CEILING_AUDIT_FAILED',where,completed);
                    baseline={...baseline,proposal:{...baseline.proposal,audit},evidence:{...baseline.evidence,
                        archivedStrengthCeiling}};
                }
            }else{
                // A later week that would drop an exercise on a day (a
                // progression set pushing one off a full day) first tries to
                // keep the first week's count; the ordinary construction
                // decides where that does not build. A 40-minute day has no
                // room to hold one: it keeps the ordinary count.
                const steady=steadyRoster&&policy.varyExercises===true&&!alternating&&blockRoster!==null&&
                    ['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'].includes(block.phase)&&!source&&
                    contract.days.every(d=>blockRoster.has(d.id)&&blockRoster.get(d.id)<=d.maxVisits&&blockRoster.get(d.id)>=(d.minVisits??0));
                const held=steady?constructWeek({...contract,days:contract.days.map(d=>d.maximumSeconds>2400?{...d,minVisits:blockRoster.get(d.id)}:d)}):null;
                // A peak tapers: a lift kept from the last building week keeps
                // at most its sets there (the taper cuts lifts and sets; it
                // never grows a kept accessory to fill the time).
                const taper=!held&&block.phase==='peak'&&policy.varyExercises===true&&!source&&lastBuildingRows!==null?
                    constructWeek({...contract,options:contract.options.map(o=>{const prev=lastBuildingRows.get(o.id);
                        return prev!==undefined&&o.maximumSets>prev?{...o,maximumSets:Math.max(prev,o.minimumVisitSets,o.requiredSets??0)}:o;})}):null;
                baseline=held?.status==='constructed_for_review'?held:taper?.status==='constructed_for_review'?taper:constructWeek(contract);
            }
            // Give the taper the strongest safe opportunity to retain exact
            // slots, not merely a previously seen exercise on another day.
            // A second candidate remains subject to the original hard audit
            // and unchanged quality/time acceptance in chooseFamiliarPeak.
            const peakContinuity=block.phase==='peak'&&policy.preferRosterContinuity===true&&!source;
            let result=peakContinuity?
                chooseFamiliarPeak(contract,baseline,prior,new Set(requirements.map(t=>t.id)),{boundedClockTradeoff:true,doseMatchedRetry:policy.doseMatchedPeakRetry===true}):baseline;
            // Match the phase selector's flat-identical exception as
            // well as its genuinely descending taper requirement. A
            // same-dose changed roster cannot be treated as a taper.
            const semanticComparable=(rows,audit)=>{
                const shared=rows.filter(r=>identityMatches(currentOptions.get(r.optionId)));
                const total=audit.workingSets;
                if(total===predecessor)return shared.length===prior.size&&shared.length===rows.length;
                return total<predecessor&&shared.length*100>=rows.length*90&&shared.length*100>=prior.size*60&&
                    shared.reduce((n,r)=>n+r.sets,0)*100>=total*90&&rows.length<=prior.size;
            };
            if(peakContinuity&&prior.size&&result.status==='constructed_for_review'){
                const protectedIds=new Set(contract.options.filter(o=>o.requiredSets||o.balanceProtected).map(o=>o.id));
                const allowed=contract.options.filter(o=>protectedIds.has(o.id)||identityMatches(o));
                // Only retry when the prior solution introduced a novel slot;
                // never remove authored/protected options to force retention.
                const hasNovel=result.proposal.rows.some(r=>!identityMatches(currentOptions.get(r.optionId))&&!protectedIds.has(r.optionId));
                if(hasNovel&&allowed.length){
                    const semantic=policy.semanticPeakSlotRetry===true&&index>0;
                    const focusIds=new Set(requirements.map(t=>t.id));
                    // Lazily search exact and one-novel-slot candidates.
                    // Stop at the first fully audited, comparable result.
                    // For the new semantic scope only, retry a failed
                    // unconstrained solve with the exact total set ledger.
                    // Try a bounded local familiar-slot exchange before rebuilding
                    // the entire taper. The greedy full solver can strand a
                    // feasible same-day substitution by reallocating unrelated
                    // dose. Preserve every other selected row and the total
                    // set count; the original audit and comparator still decide.
                    function* localCandidates(){
                        const initial=result.proposal.rows;
                        const byId=new Map(contract.options.map(o=>[o.id,o]));
                        const novel=initial.filter(r=>!protectedIds.has(r.optionId)&&!identityMatches(byId.get(r.optionId)));
                        const familiar=contract.options.filter(o=>!protectedIds.has(o.id)&&identityMatches(o));
                        function* replacements(rows,id){
                            const from=rows.find(r=>r.optionId===id);
                            if(!from)return;
                            const sourceOption=byId.get(id);
                            for(const to of familiar){
                                if(to.dayId!==sourceOption.dayId)continue;
                                const existing=rows.find(r=>r.optionId===to.id);
                                const total=(existing?.sets??0)+from.sets;
                                if(total<to.minimumVisitSets||total>to.maximumSets)continue;
                                const changed=rows.filter(r=>r.optionId!==id&&r.optionId!==to.id);
                                changed.push({optionId:to.id,sets:total});
                                changed.sort((a,b)=>a.optionId<b.optionId?-1:a.optionId>b.optionId?1:0);
                                yield changed;
                            }
                        }
                        let checked=0;
                        const review=rows=>{
                            const audit=auditConstructedWeek(contract,rows);
                            return audit.status==='pass'?{status:'constructed_for_review',proposal:{rows,audit},
                                evidence:{...result.evidence,localPeakSlotExchange:true}}:null;
                        };
                        // A familiar exercise can have moved to a different
                        // lower day. Try exact exercise-dose relocations and
                        // reciprocal day exchanges before changing exercise
                        // identity. Both rows must be eligible on their
                        // destination days; no protected slot can be moved.
                        function* relocate(rows,id,familiarOnly){
                            const from=rows.find(r=>r.optionId===id);
                            if(!from)return;
                            const source=byId.get(id);
                            for(const to of contract.options){
                                if(protectedIds.has(to.id)||to.dayId===source.dayId||
                                    to.exerciseId!==source.exerciseId||
                                    (familiarOnly&&!identityMatches(to)))continue;
                                if(rows.some(r=>r.optionId===to.id)||
                                    from.sets<to.minimumVisitSets||from.sets>to.maximumSets)continue;
                                yield rows.map(r=>r.optionId===id?{optionId:to.id,sets:from.sets}:r)
                                    .sort((a,b)=>a.optionId<b.optionId?-1:a.optionId>b.optionId?1:0);
                            }
                        }
                        for(const n of novel)for(const first of relocate(initial,n.optionId,true)){
                            if(++checked>128)break;
                            const single=review(first);
                            if(single)yield single;
                            for(const other of novel){
                                if(other.optionId===n.optionId)continue;
                                for(const rows of relocate(first,other.optionId,false)){
                                    if(++checked>128)break;
                                    const candidate=review(rows);
                                    if(candidate)yield candidate;
                                }
                                if(checked>128)break;
                            }
                        }
                        checked=0;
                        for(const n of novel)for(const rows of replacements(initial,n.optionId)){
                            if(++checked>256)return;
                            const candidate=review(rows);
                            if(candidate)yield candidate;
                        }
                        // Two complementary exchanges can be feasible even
                        // when neither alone satisfies the original ledger.
                        for(let i=0;i<novel.length;i++)for(let j=i+1;j<novel.length;j++)
                            for(const first of replacements(initial,novel[i].optionId))
                                for(const rows of replacements(first,novel[j].optionId)){
                                    if(++checked>512)return;
                                    const candidate=review(rows);
                                    if(candidate)yield candidate;
                                }
                    }
                    function* candidates(){
                        if(semantic)yield* localCandidates();
                        yield constructSetMatchedPeakAlternative(contract,allowed,result.proposal.audit.workingSets,true,semantic);
                        if(!semantic)return;
                        const matched=constructDoseMatchedPeakAlternative(contract,allowed,result,focusIds,true);
                        if(matched)yield matched;
                        const novel=contract.options.filter(o=>!protectedIds.has(o.id)&&!identityMatches(o));
                        const baselineRows=new Set(result.proposal.rows.map(r=>r.optionId));
                        const ordered=[...novel.filter(o=>baselineRows.has(o.id)),...novel.filter(o=>!baselineRows.has(o.id))];
                        // Reserve the already selected protected dose rather
                        // than asking the search to rediscover it. Cap the
                        // allowed novel working sets at the existing 10%
                        // coverage budget. These are search-only bounds;
                        // final candidates are independently audited against
                        // the original contract, and all comparators remain.
                        const originalRows=new Map(result.proposal.rows.map(r=>[r.optionId,r.sets]));
                        const cap=Math.floor(result.proposal.audit.workingSets/10);
                        const reserved=extra=>contract.options.flatMap(o=>{
                            if(protectedIds.has(o.id)){
                                const n=originalRows.get(o.id)??0;
                                return n?[{...o,requiredSets:n,minimumVisitSets:n,maximumSets:n}]:[];
                            }
                            if(identityMatches(o))return [o];
                            if(o.id!==extra?.id)return [];
                            const maximumSets=Math.min(o.maximumSets,cap);
                            return maximumSets>=o.minimumVisitSets?[{...o,maximumSets}]:[];
                        });
                        for(const extra of [null,...ordered.slice(0,12)]){
                            const limited=reserved(extra);
                            if(!limited.length)continue;
                            const candidate=constructSetMatchedPeakAlternative(contract,limited,result.proposal.audit.workingSets,true,true);
                            if(candidate.status==='constructed_for_review'){
                                const audit=auditConstructedWeek(contract,candidate.proposal.rows);
                                if(audit.status==='pass')yield {...candidate,proposal:{...candidate.proposal,audit}};
                            }
                            const doseMatched=constructDoseMatchedPeakAlternative(contract,limited,result,focusIds,true);
                            if(doseMatched){
                                const audit=auditConstructedWeek(contract,doseMatched.proposal.rows);
                                if(audit.status==='pass')yield {...doseMatched,proposal:{...doseMatched.proposal,audit}};
                            }
                        }
                    }
                    for(const exact of candidates())if(exact.status==='constructed_for_review'){
                        const a=result.proposal.audit,b=exact.proposal.audit;
                        const actual=new Map(b.ledgers.map(t=>[t.id,t.actual]));
                        const focus=new Set(requirements.map(t=>t.id));
                        const deficit=audit=>audit.ledgers.reduce((n,t)=>n+Math.max(0,t.preferred-t.actual)*
                            (contract.targets.find(x=>x.id===t.id)?.weight??1),0);
                        const rows=new Map(result.proposal.rows.map(r=>[r.optionId,r.sets]));
                        const next=new Map(exact.proposal.rows.map(r=>[r.optionId,r.sets]));
                        const comparable=policy.semanticPeakSlotRetry!==true||index===0||
                            semanticComparable(exact.proposal.rows,b);
                        if(comparable&&a.workingSets===b.workingSets&&deficit(b)<=deficit(a)&&
                            a.ledgers.every(t=>!focus.has(t.id)||actual.get(t.id)>=t.actual)&&
                            a.ledgers.every(t=>!t.id.startsWith('fatigue.')||actual.get(t.id)<=t.actual)&&
                            [...protectedIds].every(id=>(rows.get(id)??0)===(next.get(id)??0))&&
                            b.days.reduce((n,d)=>n+d.seconds,0)<=a.days.reduce((n,d)=>n+d.seconds,0)&&acceptablePeakSpread(a,b))
                            {result={...exact,evidence:{...exact.evidence,exactPeakSlotRetention:true}};break;}
                    }
                }
            }
            // A building week that can't climb holds: a muscle whose minimum
            // asks for more than last week keeps last week's dose, as the
            // program rules allow (sets climb or hold).
            if(result.status!=='constructed_for_review'&&result.reason==='MINIMUM_DOSE_UNRESOLVED'&&previousLedger!==null&&
                ['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'].includes(block.phase)){
                // The ramp (each week a little more) and continuity both climb;
                // holding keeps last week's dose, which already met its own floor.
                const climb=new Map(contract.targets.filter(t=>/^(direct|fractional|region)\./.test(t.id)&&
                    Number.isInteger(previousLedger.get(t.id))&&Math.max(previousLedger.get(t.id),keptDose.get(t.id)??0)<t.min)
                    .map(t=>[t.id,Math.max(previousLedger.get(t.id),keptDose.get(t.id)??0)]));
                if(climb.size){
                    const held={...contract,targets:contract.targets.map(t=>climb.has(t.id)&&climb.get(t.id)<t.min?
                        {...t,min:climb.get(t.id),preferred:Math.max(climb.get(t.id),Math.min(t.preferred,t.max))}:t)};
                    const holding=constructWeek(held);
                    if(holding.status==='constructed_for_review'){
                        const audit=auditConstructedWeek(held,holding.proposal.rows);
                        if(audit.status==='pass')result={...holding,proposal:{...holding.proposal,audit},evidence:{...holding.evidence,continuityHeld:[...climb.keys()]}};
                    }
                }
            }
            if(result.status!=='constructed_for_review')
                return fail('WEEK_CONSTRUCTION_REFUSED',{...where,result},completed);
            // Semantic automatic phase renewal must not publish a taper
            // that its own exact exit-evidence policy will later reject.
            // This guard is scoped to the reviewed semantic phase search;
            // older finite and nonsemantic construction contracts are intact.
            if(peakContinuity&&policy.semanticPeakSlotRetry===true&&index>0&&prior.size){
                const rows=result.proposal.rows;
                const familiar=rows.filter(r=>identityMatches(currentOptions.get(r.optionId)));
                const familiarSets=familiar.reduce((n,r)=>n+r.sets,0);
                const total=result.proposal.audit.workingSets;
                if(!semanticComparable(rows,result.proposal.audit))
                    return fail('SEMANTIC_PEAK_TAPER_ROSTER_NOT_COMPARABLE',{...where,
                        previousSlots:prior.size,currentSlots:rows.length,shared:familiar.length,
                        familiarSets,currentSets:total,
                        previousRows:[...prior.values()].map(o=>({id:o.id,dayId:o.dayId,exerciseId:o.exerciseId})),
                        novelRows:rows.filter(r=>!identityMatches(currentOptions.get(r.optionId)))},completed);
            }
            if(policy.weekly&&!source&&!historical&&!protectedBaseline&&block.phase==='hypertrophy_accumulation')
                result=reallocateWeek(contract,result,input.catalog,policy.weekly,
                    index>0&&!completed.at(-1)?.historicalSource?completed.at(-1)?.evidence?.weeklyReallocation:undefined);
            const sets=result.proposal.audit.workingSets;
            if(sets<policy.minimumWorkingSets||sets>policy.maximumWorkingSets)
                return fail('WEEK_WORKING_SET_BOUND',{...where,sets,
                    minimum:policy.minimumWorkingSets,maximum:policy.maximumWorkingSets},completed);
            const previousSetMinimum=predecessor===null?0:Math.ceil(predecessor*policy.minimumPreviousSetRatioPermille/1000);
            const retainedSetMinimum=archivedSeed?Math.min(previousSetMinimum,savedDose.predecessor.workingSets):previousSetMinimum;
            if(predecessor!==null&&(sets<retainedSetMinimum||
                (previousSetCap!==null&&sets>previousSetCap)))
                return fail('WEEK_CONTINUITY_BOUND',{...where,sets,predecessor,
                    minimumRatio:policy.minimumPreviousSetRatioPermille,
                    maximumRatio:policy.maximumPreviousSetRatioPermille},completed);
            const enhancements=policy.automaticTechniques===undefined||policy.automaticTechniques===false?
                {status:'ready',policy,audit:result.proposal.audit,evidence:{reason:'DISABLED',added:[],rejected:[]}}:
                selectWeekTechniques({policy,contract,rows:result.proposal.rows,catalog:input.catalog,
                    phase:block.phase,week:index+1,weeks:block.weeks.length});
            if(enhancements.status!=='ready'||enhancements.audit.status!=='pass')
                return fail('AUTOMATIC_TECHNIQUES_REFUSED',{...where,enhancements},completed);
            // The day-order rule is saved with each week, so a week built from
            // it (renewal, recovery, restoration, swap) keeps the same order.
            const exerciseOrder=policy.exerciseOrder??(source??completed.at(-1)??input.predecessorWeek)?.constructionLimits?.exerciseOrder;
            const realized=realizePrescriptionRows(exerciseOrder?{...enhancements.policy,exerciseOrder}:enhancements.policy,block.phase,index+1,block.weeks.length,
                result.proposal.rows,input.catalog,block.id);
            if(realized.status==='unresolved')
                return fail('PRESCRIPTION_REALIZATION_REFUSED',{...where,realized},completed);
            if(policy.retainedRows){
                const retained=new Map(policy.retainedRows.map(r=>[r.exercise.slotId,r]));
                for(const session of realized.sessions)for(const [i,e] of session.exercises.entries()){
                    const old=retained.get(e.slotId);
                    if(!old)continue;
                    const a=old.exercise;
                    if(old.dayId!==session.dayId||a.exerciseId!==e.exerciseId||
                        (old.seeded===true?(e.sets<a.sets||e.sets>old.maximumSets||JSON.stringify(a.prescription)!==JSON.stringify(e.prescription)):a.sets!==e.sets)||
                        a.activeSeconds!==e.activeSeconds||a.setupSeconds!==e.setupSeconds||
                        a.prescription.restSeconds!==e.prescription.restSeconds||
                        a.prescription.role!==e.prescription.role||
                        JSON.stringify(a.prescription.advancedTechnique??null)!==JSON.stringify(e.prescription.advancedTechnique??null))
                        return fail('RETAINED_REALIZATION_MISMATCH',{...where,slotId:e.slotId},completed);
                    session.exercises[i]=old.seeded===true?{...structuredClone(a),sets:e.sets}:structuredClone(a);retained.delete(e.slotId);
                }
                if(retained.size)return fail('RETAINED_REALIZATION_MISSING',where,completed);
            }
            // Full exact maintenance/restoration reserves every source row.
            // The realization sorter may put a valid authored pair later
            // in the session. Retain the actual reviewed session sequence
            // only after proving identical rows and group contracts. Never
            // reorder a newly allocated or phase-changing roster this way.
            if(input.retainExactMaintenancePredecessor===true&&protectedBaseline&&!source){
                const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
                for(const session of realized.sessions){
                    const before=protectedBaseline.sessions.find(s=>s.dayId===session.dayId);
                    const rows=new Map(session.exercises.map(e=>[e.slotId,e]));
                    if(!before||rows.size!==session.exercises.length||rows.size!==before.exercises.length||
                        before.exercises.some(e=>!exact(e,rows.get(e.slotId)))||
                        !exact(before.executionGroups??[],session.executionGroups??[]))
                        return fail('EXACT_MAINTENANCE_SESSION_ORDER_UNRESOLVED',{...where,dayId:session.dayId},completed);
                    session.exercises=before.exercises.map(e=>rows.get(e.slotId));
                }
            }
            const selected=new Map(result.proposal.rows.map(row=>[row.optionId,currentOptions.get(row.optionId)]));
            const rosterChanges=rosterPredecessor===null?null:{
                retained:[...selected.values()].filter(identityMatches).map(o=>o.id),
                added:[...selected.values()].filter(o=>!identityMatches(o)).map(o=>o.id),
                removed:[...prior.values()].filter(o=>{
                    const after=selected.get(o.id);
                    return !after||after.exerciseId!==o.exerciseId||after.dayId!==o.dayId;
                }).map(o=>o.id)
            };
            if(blockRoster===null)blockRoster=new Map(result.proposal.audit.days.map(d=>[d.dayId,d.visits]));
            blockRows=result.proposal.rows.map(r=>({optionId:r.optionId,sets:r.sets}));
            if(['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'].includes(block.phase))
                lastBuildingRows=new Map(blockRows.map(r=>[r.optionId,r.sets]));
            completed.push({...where,phase:block.phase,rows:result.proposal.rows,rosterChanges,
                // Persist the reviewed limits separately from measured audit
                // totals. Legacy weeks without provenance require review.
                constructionLimits:{schemaVersion:1,...(exerciseOrder?{exerciseOrder:structuredClone(exerciseOrder)}:{}),days:policy.days.map(d=>({
                    dayId:d.id,maximumSeconds:d.maximumSeconds,overheadSeconds:d.overheadSeconds,
                    maxVisits:d.maxVisits,minVisits:d.minVisits??0,maxBarbellVisits:d.maxBarbellVisits
                })),swapPolicy:{equipment:[...new Set(input.equipment)].sort(),
                    excludedExerciseIds:[...new Set(input.excludedExerciseIds)].sort(),
                    allowBodyweight:input.allowBodyweight,
                    dayEquipment:policy.days.map(d=>({dayId:d.id,
                        equipment:[...new Set(d.equipmentOverride??input.equipment)].sort()})),
                    recoveryBudgets:structuredClone(policy.recoveryBudgets??[]),
                    muscleWindowBudgets:structuredClone((policy.muscleWindowBudgets??[]).filter(w=>!CONSTRUCTION_WINDOW.test(w.id))),
                    pairs:structuredClone(policy.pairs??[]),
                    allowSupersets:policy.allowSupersets===true}},
                audit:{...enhancements.audit,ledgers:enhancements.audit.ledgers.filter(t=>!CONSTRUCTION_WINDOW.test(t.id))},evidence:result.evidence,doseContinuity:continuity,
                techniqueEvidence:enhancements.evidence,
                prescriptionStatus:realized.status,sessions:realized.sessions});
            predecessor=sets;
            predecessorRequired=result.proposal.rows.reduce((n,r)=>n+(currentOptions.get(r.optionId)?.requiredSets>0?r.sets:0),0);
            previousLedger=new Map(enhancements.audit.ledgers.map(t=>[t.id,t.actual]));
            previousDayOrder=thisOrder;
            previousVisits=selected;
            if(alternating)parityVisits.set(index%2,selected);
            previousPhase=block.phase;
            if(block.phase!=='recovery')productiveBaseline={sets:predecessor,ledger:previousLedger};
        }
        priorBlockVisits=previousVisits;
    }
    return {status:'cycle_constructed_for_review',proposal:{weeks:completed},
        evidence:{completedWeeks:completed.length}};
}
