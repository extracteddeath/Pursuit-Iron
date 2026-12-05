import {prepareRetainedWeek,isOwned} from './constructive-retention.mjs';
import {constructWeek,auditConstructedWeek} from './construct-week.mjs';
import {catalogWeekContract,executablePredecessor} from './catalog-contract.mjs';
import {realizePrescriptionRows} from './prescription-policy.mjs';
import {selectWeekTechniques} from './automatic-techniques.mjs';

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
    return spread(after)<=spread(before)+300&&longest<=beforeLongest+300;
}
// The unconstrained familiar search can meet every dose target with a
// different number of working sets. Before rejecting it for changing the
// taper, try the same bounded solver with the baseline's exact set count.
// The temporary search ledger is never part of an executable prescription;
// re-audit the selected rows against the original contract and still require
// the caller's unchanged dose, fatigue, ownership and time comparisons.
function constructSetMatchedPeakAlternative(contract,options,workingSets,allowRetry){
    const original={...contract,options};
    const first=constructWeek(original);
    if(!allowRetry||first.status!=='constructed_for_review'||first.proposal.audit.workingSets===workingSets||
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
// The ordinary solver optimizes soft targets; it may find a familiar
// roster that misses a comparator even though a feasible quality-matched
// alternative exists. Turn the existing acceptance evidence into temporary
// search bounds, then re-audit against the untouched executable contract.
function constructQualityMatchedPeakAlternative(contract,options,baseline,focusIds){
    const before=baseline.proposal.audit,workingSets=before.workingSets;
    if(!integer(workingSets,1,600)||contract.targets.length>=100)return null;
    const id='construction.peak_working_sets';
    if(contract.targets.some(t=>t.id===id))return null;
    const actual=new Map(before.ledgers.map(t=>[t.id,t.actual]));
    const rows=new Map(baseline.proposal.rows.map(r=>[r.optionId,r.sets]));
    const targets=contract.targets.map(t=>{
        const observed=actual.get(t.id);
        if(t.id.startsWith('fatigue.')){
            const max=Math.min(t.max,observed);
            return {...t,max,preferred:Math.min(t.preferred,max)};
        }
        const min=Math.max(t.min,focusIds.has(t.id)?observed:Math.min(t.preferred,observed));
        return {...t,min,preferred:Math.max(t.preferred,min)};
    });
    const constrainedOptions=options.flatMap(o=>{
        if(!o.requiredSets&&!o.balanceProtected)return [{...o,credits:{...o.credits,[id]:1000}}];
        const sets=rows.get(o.id)??0;
        return sets?[{...o,requiredSets:sets,maximumSets:sets,credits:{...o.credits,[id]:1000}}]:[];
    });
    const matched=constructWeek({...contract,options:constrainedOptions,
        targets:[...targets,{id,min:workingSets*1000,preferred:workingSets*1000,max:workingSets*1000,weight:1}]});
    if(matched.status!=='constructed_for_review')return matched;
    const audit=auditConstructedWeek(contract,matched.proposal.rows);
    if(audit.status!=='pass'||audit.workingSets!==workingSets)return null;
    return {...matched,proposal:{...matched.proposal,audit},
        evidence:{...matched.evidence,qualityMatchedPeakRetry:true}};
}
export function chooseFamiliarPeak(contract,baseline,prior,focusIds,{boundedClockTradeoff=false}={}){
    if(baseline.status!=='constructed_for_review'||!prior.size)return baseline;
    const familiar=new Set([...prior.values()].map(v=>v.exerciseId));
    const byId=new Map(contract.options.map(o=>[o.id,o]));
    const unfamiliar=result=>result.proposal.rows.filter(r=>!familiar.has(byId.get(r.optionId).exerciseId)&&!byId.get(r.optionId).requiredSets).length;
    const originalNovel=unfamiliar(baseline);
    if(!originalNovel)return baseline;
    const options=contract.options.filter(o=>o.requiredSets||o.balanceProtected||familiar.has(o.exerciseId));
    const a=baseline.proposal.audit;
    const beforeRows=new Map(baseline.proposal.rows.map(r=>[r.optionId,r.sets]));
    const deficit=audit=>audit.ledgers.reduce((n,t)=>n+Math.max(0,t.preferred-t.actual)*(contract.targets.find(x=>x.id===t.id)?.weight??1),0);
    const spread=audit=>Math.max(...audit.days.map(d=>d.seconds))-Math.min(...audit.days.map(d=>d.seconds));
    const refusal=candidate=>{
        if(candidate?.status!=='constructed_for_review')return candidate?.reason??'QUALITY_MATCH_UNRESOLVED';
        const b=candidate.proposal.audit,actual=new Map(b.ledgers.map(t=>[t.id,t.actual]));
        const afterRows=new Map(candidate.proposal.rows.map(r=>[r.optionId,r.sets]));
        if(contract.options.some(o=>(o.requiredSets||o.balanceProtected)&&
            (beforeRows.get(o.id)??0)!==(afterRows.get(o.id)??0)))return 'PROTECTED_SLOT_CHANGED';
        if(a.ledgers.some(t=>t.id.startsWith('fatigue.')&&actual.get(t.id)>t.actual))return 'FATIGUE_INCREASED';
        if(a.workingSets!==b.workingSets)return 'WORKING_SET_COUNT_CHANGED';
        if(a.ledgers.some(t=>focusIds.has(t.id)&&actual.get(t.id)<t.actual))return 'FOCUS_DOSE_REDUCED';
        if(deficit(b)>deficit(a))return 'PREFERRED_DOSE_REDUCED';
        if(b.days.reduce((n,d)=>n+d.seconds,0)>a.days.reduce((n,d)=>n+d.seconds,0))return 'TOTAL_TIME_INCREASED';
        if(spread(b)>spread(a)&&(!boundedClockTradeoff||!acceptablePeakSpread(a,b)))return 'DAY_BALANCE_REGRESSED';
        if(unfamiliar(candidate)>=originalNovel)return 'NO_NOVELTY_IMPROVEMENT';
        return null;
    };
    const record=(result,reason,selected=false,qualityRetry=null)=>({...result,evidence:{...result.evidence,
        familiarPeak:{reason,selected,baselineNovel:originalNovel,selectedNovel:unfamiliar(result),
            ...(qualityRetry?{qualityRetry}:{})}}});
    // Preserve the already audited baseline and try bounded, same-day
    // replacements of novel visits. This avoids reconstructing unrelated
    // rows and gives a feasible familiar roster a second search route.
    // All proposals pass the independent original audit and comparators.
    const localReplacement=()=>{
        let current=baseline,attempts=0;
        const lex=(x,y)=>x<y?-1:x>y?1:0;
        for(let pass=0;pass<3&&unfamiliar(current)>0;pass++){
            const selected=new Map(current.proposal.rows.map(r=>[r.optionId,r.sets]));
            const novel=current.proposal.rows.filter(r=>{
                const o=byId.get(r.optionId);
                return !familiar.has(o.exerciseId)&&!o.requiredSets&&!o.balanceProtected;
            });
            let best=null;
            for(const row of novel){
                const from=byId.get(row.optionId);
                const alternatives=options.filter(o=>o.dayId===from.dayId&&familiar.has(o.exerciseId)&&
                    !o.requiredSets&&!o.balanceProtected&&
                    (selected.get(o.id)??0)+row.sets>=o.minimumVisitSets&&
                    (selected.get(o.id)??0)+row.sets<=o.maximumSets);
                // Prefer an exact credit match and a comparable clock cost
                // before less similar legal replacements. No fuzzy identity.
                const distance=o=>contract.targets.reduce((n,t)=>n+Math.abs((from.credits[t.id]??0)-(o.credits[t.id]??0)),0);
                alternatives.sort((x,y)=>distance(x)-distance(y)||lex(x.id,y.id));
                for(const to of alternatives.slice(0,12)){
                    if(attempts>=96)break;
                    attempts++;
                    const rows=current.proposal.rows.filter(r=>r.optionId!==row.optionId&&r.optionId!==to.id);
                    rows.push({optionId:to.id,sets:(selected.get(to.id)??0)+row.sets});
                    rows.sort((x,y)=>lex(x.optionId,y.optionId));
                    const audit=auditConstructedWeek(contract,rows);
                    if(audit.status!=='pass')continue;
                    const result={...current,proposal:{rows,audit}};
                    if(refusal(result)||unfamiliar(result)>=unfamiliar(current))continue;
                    if(!best||unfamiliar(result)<unfamiliar(best)||
                        deficit(audit)<deficit(best.proposal.audit))best=result;
                }
                if(attempts>=96)break;
            }
            // Two substitutions can compensate for one another's dose or
            // fatigue differences. When no single legal step remains, try
            // simultaneous same-day replacements of the remaining novel
            // visits. Only complete proposals reach the original auditor.
            if(!best&&novel.length>=2){
                const moves=novel.map(row=>{
                    const from=byId.get(row.optionId);
                    return options.filter(o=>o.dayId===from.dayId&&familiar.has(o.exerciseId)&&
                        !o.requiredSets&&!o.balanceProtected&&
                        (selected.get(o.id)??0)+row.sets>=o.minimumVisitSets&&
                        (selected.get(o.id)??0)+row.sets<=o.maximumSets)
                        .sort((x,y)=>{
                            const distance=o=>contract.targets.reduce((n,t)=>n+Math.abs((from.credits[t.id]??0)-(o.credits[t.id]??0)),0);
                            return distance(x)-distance(y)||lex(x.id,y.id);
                        }).slice(0,6).map(to=>({from:row.optionId,to:to.id,sets:row.sets}));
                });
                outer:for(let i=0;i<moves.length;i++)for(let j=i+1;j<moves.length;j++){
                    for(const x of moves[i])for(const y of moves[j]){
                        if(attempts>=192)break outer;
                        attempts++;
                        const counts=new Map(selected);
                        counts.delete(x.from);counts.delete(y.from);
                        for(const m of [x,y])counts.set(m.to,(counts.get(m.to)??0)+m.sets);
                        if([...counts].some(([id,n])=>n>byId.get(id).maximumSets))continue;
                        const rows=[...counts].map(([optionId,sets])=>({optionId,sets})).sort((x,y)=>lex(x.optionId,y.optionId));
                        const audit=auditConstructedWeek(contract,rows);
                        if(audit.status!=='pass')continue;
                        const result={...current,proposal:{rows,audit}};
                        if(refusal(result)||unfamiliar(result)>=unfamiliar(current))continue;
                        if(!best||unfamiliar(result)<unfamiliar(best)||
                            (unfamiliar(result)===unfamiliar(best)&&deficit(audit)<deficit(best.proposal.audit)))best=result;
                    }
                }
            }
            if(!best)break;
            current=best;
        }
        return current===baseline?null:{...current,evidence:{...current.evidence,peakReplacementAttempts:attempts}};
    };
    const candidate=constructSetMatchedPeakAlternative(contract,options,a.workingSets,boundedClockTradeoff);
    const reason=refusal(candidate);
    if(!reason)return record(candidate,'FAMILIAR_ALTERNATIVE_SELECTED',true);
    // One additional bounded search only for actual dose-quality failures.
    // No existing comparator is relaxed; the successful original result
    // remains the fallback if the stricter search cannot find an alternative.
    if(boundedClockTradeoff&&['FOCUS_DOSE_REDUCED','PREFERRED_DOSE_REDUCED'].includes(reason)){
        const matched=constructQualityMatchedPeakAlternative(contract,options,baseline,focusIds);
        const retry=refusal(matched);
        if(!retry)return record(matched,'FAMILIAR_ALTERNATIVE_SELECTED',true,'QUALITY_MATCHED');
        const repaired=localReplacement();
        if(repaired)return record(repaired,'FAMILIAR_ALTERNATIVE_SELECTED',true,'AUDITED_LOCAL_REPLACEMENT');
        return record(baseline,reason,false,retry);
    }
    return record(baseline,reason);
}

export function constructCycle(input){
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
    let predecessor=null,previousLedger=null,previousDayOrder=null,initialVisits=null;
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
    for(const block of input.blocks){
        let dayOrder=null,previousVisits=completed.length===0?initialVisits:null;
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
            if(dayOrder!==null&&thisOrder!==dayOrder)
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
                for(const s of protectedBaseline.sessions)for(const e of s.exercises)if(isOwned(e))ids.add(e.slotId);
                if(ids.size){
                    const exact={...protectedBaseline,protectedSlotIds:[...ids],
                        sessions:protectedBaseline.sessions.map(s=>({...s,
                            exercises:s.exercises.filter(e=>ids.has(e.slotId))}))};
                    // Block-scoped protocols cannot be copied into a new
                    // block with stale identities. Require dedicated review.
                    if(exact.sessions.some(s=>s.exercises.some(e=>e.prescription?.percentageProtocol||
                        e.prescription?.straightCurve||e.prescription?.strengthScheme||e.prescription?.advancedTechnique)))
                        return fail('PROTECTED_PROTOCOL_RENEWAL_REQUIRES_REVIEW',where,completed);
                    const retained=prepareRetainedWeek({...policy,equipment:input.equipment,
                        excludedExerciseIds:input.excludedExerciseIds,allowBodyweight:input.allowBodyweight},
                        exact,input.catalog,{preserveDose:false});
                    if(retained.status!=='retention_ready')return fail('PROTECTED_ADAPTATION_RETENTION_REFUSED',{...where,retained},completed);
                    policy=retained.policy;
                }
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
            if(previousLedger!==null)for(const requirement of requirements){
                const previous=previousLedger.get(requirement.id);
                if(previous===undefined)
                    return fail('MISSING_PREDECESSOR_DOSE', {...where,targetId:requirement.id},completed);
                const minimum=Math.ceil(previous*requirement.permille/1000);
                const target=targets.find(t=>t.id===requirement.id);
                if(minimum>target.max)
                    return fail('DOSE_CONTINUITY_CONFLICT',{...where,targetId:requirement.id,
                        previous,minimum,maximum:target.max},completed);
                target.min=Math.max(target.min,minimum);
                target.preferred=Math.max(target.preferred,target.min);
                continuity.push({id:requirement.id,previous,minimum,permille:requirement.permille});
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
            const contract={...adapted.contract,options,preferRosterContinuity:policy.preferRosterContinuity===true};
            const baseline=constructWeek(contract);
            // Give the taper the strongest safe opportunity to retain exact
            // slots, not merely a previously seen exercise on another day.
            // A second candidate remains subject to the original hard audit
            // and unchanged quality/time acceptance in chooseFamiliarPeak.
            const peakContinuity=block.phase==='peak'&&policy.preferRosterContinuity===true&&!source;
            let result=peakContinuity?
                chooseFamiliarPeak(contract,baseline,prior,new Set(requirements.map(t=>t.id)),{boundedClockTradeoff:true}):baseline;
            if(peakContinuity&&prior.size&&result.status==='constructed_for_review'){
                const protectedIds=new Set(contract.options.filter(o=>o.requiredSets||o.balanceProtected).map(o=>o.id));
                const allowed=contract.options.filter(o=>protectedIds.has(o.id)||identityMatches(o));
                // Only retry when the prior solution introduced a novel slot;
                // never remove authored/protected options to force retention.
                const hasNovel=result.proposal.rows.some(r=>!prior.has(r.optionId)&&!protectedIds.has(r.optionId));
                if(hasNovel&&allowed.length){
                    const exact=constructSetMatchedPeakAlternative(contract,allowed,result.proposal.audit.workingSets,true);
                    if(exact.status==='constructed_for_review'){
                        const a=result.proposal.audit,b=exact.proposal.audit;
                        const actual=new Map(b.ledgers.map(t=>[t.id,t.actual]));
                        const focus=new Set(requirements.map(t=>t.id));
                        const deficit=audit=>audit.ledgers.reduce((n,t)=>n+Math.max(0,t.preferred-t.actual)*
                            (contract.targets.find(x=>x.id===t.id)?.weight??1),0);
                        const rows=new Map(result.proposal.rows.map(r=>[r.optionId,r.sets]));
                        const next=new Map(exact.proposal.rows.map(r=>[r.optionId,r.sets]));
                        if(a.workingSets===b.workingSets&&deficit(b)<=deficit(a)&&
                            a.ledgers.every(t=>!focus.has(t.id)||actual.get(t.id)>=t.actual)&&
                            a.ledgers.every(t=>!t.id.startsWith('fatigue.')||actual.get(t.id)<=t.actual)&&
                            [...protectedIds].every(id=>(rows.get(id)??0)===(next.get(id)??0))&&
                            b.days.reduce((n,d)=>n+d.seconds,0)<=a.days.reduce((n,d)=>n+d.seconds,0)&&acceptablePeakSpread(a,b))
                            result={...exact,evidence:{...exact.evidence,exactPeakSlotRetention:true}};
                    }
                }
            }
            if(result.status!=='constructed_for_review')
                return fail('WEEK_CONSTRUCTION_REFUSED',{...where,result},completed);
            const sets=result.proposal.audit.workingSets;
            if(sets<policy.minimumWorkingSets||sets>policy.maximumWorkingSets)
                return fail('WEEK_WORKING_SET_BOUND',{...where,sets,
                    minimum:policy.minimumWorkingSets,maximum:policy.maximumWorkingSets},completed);
            if(predecessor!==null&&(sets*1000<predecessor*policy.minimumPreviousSetRatioPermille||
                (policy.maximumPreviousSetRatioPermille!==null&&
                    sets*1000>predecessor*policy.maximumPreviousSetRatioPermille)))
                return fail('WEEK_CONTINUITY_BOUND',{...where,sets,predecessor,
                    minimumRatio:policy.minimumPreviousSetRatioPermille,
                    maximumRatio:policy.maximumPreviousSetRatioPermille},completed);
            const enhancements=policy.automaticTechniques===undefined||policy.automaticTechniques===false?
                {status:'ready',policy,audit:result.proposal.audit,evidence:{reason:'DISABLED',added:[],rejected:[]}}:
                selectWeekTechniques({policy,contract,rows:result.proposal.rows,catalog:input.catalog,
                    phase:block.phase,week:index+1,weeks:block.weeks.length});
            if(enhancements.status!=='ready'||enhancements.audit.status!=='pass')
                return fail('AUTOMATIC_TECHNIQUES_REFUSED',{...where,enhancements},completed);
            const realized=realizePrescriptionRows(enhancements.policy,block.phase,index+1,block.weeks.length,
                result.proposal.rows,input.catalog,block.id);
            if(realized.status==='unresolved')
                return fail('PRESCRIPTION_REALIZATION_REFUSED',{...where,realized},completed);
            if(policy.retainedRows){
                const retained=new Map(policy.retainedRows.map(r=>[r.exercise.slotId,r]));
                for(const session of realized.sessions)for(const [i,e] of session.exercises.entries()){
                    const old=retained.get(e.slotId);
                    if(!old)continue;
                    const a=old.exercise;
                    if(old.dayId!==session.dayId||a.exerciseId!==e.exerciseId||a.sets!==e.sets||
                        a.activeSeconds!==e.activeSeconds||a.setupSeconds!==e.setupSeconds||
                        a.prescription.restSeconds!==e.prescription.restSeconds||
                        a.prescription.role!==e.prescription.role||
                        JSON.stringify(a.prescription.advancedTechnique??null)!==JSON.stringify(e.prescription.advancedTechnique??null))
                        return fail('RETAINED_REALIZATION_MISMATCH',{...where,slotId:e.slotId},completed);
                    session.exercises[i]=structuredClone(a);retained.delete(e.slotId);
                }
                if(retained.size)return fail('RETAINED_REALIZATION_MISSING',where,completed);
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
            completed.push({...where,phase:block.phase,rows:result.proposal.rows,rosterChanges,
                // Persist the reviewed limits separately from measured audit
                // totals. Legacy weeks without provenance require review.
                constructionLimits:{schemaVersion:1,days:policy.days.map(d=>({
                    dayId:d.id,maximumSeconds:d.maximumSeconds,overheadSeconds:d.overheadSeconds,
                    maxVisits:d.maxVisits,minVisits:d.minVisits??0,maxBarbellVisits:d.maxBarbellVisits
                })),swapPolicy:{equipment:[...new Set(input.equipment)].sort(),
                    excludedExerciseIds:[...new Set(input.excludedExerciseIds)].sort(),
                    allowBodyweight:input.allowBodyweight,
                    dayEquipment:policy.days.map(d=>({dayId:d.id,
                        equipment:[...new Set(d.equipmentOverride??input.equipment)].sort()})),
                    recoveryBudgets:structuredClone(policy.recoveryBudgets??[]),
                    muscleWindowBudgets:structuredClone(policy.muscleWindowBudgets??[]),
                    pairs:structuredClone(policy.pairs??[]),
                    allowSupersets:policy.allowSupersets===true}},
                audit:enhancements.audit,evidence:result.evidence,doseContinuity:continuity,
                techniqueEvidence:enhancements.evidence,
                prescriptionStatus:realized.status,sessions:realized.sessions});
            predecessor=sets;
            previousLedger=new Map(enhancements.audit.ledgers.map(t=>[t.id,t.actual]));
            previousDayOrder=thisOrder;
            previousVisits=selected;
            previousPhase=block.phase;
            if(block.phase!=='recovery')productiveBaseline={sets:predecessor,ledger:previousLedger};
        }
        priorBlockVisits=previousVisits;
    }
    return {status:'cycle_constructed_for_review',proposal:{weeks:completed},
        evidence:{completedWeeks:completed.length}};
}
