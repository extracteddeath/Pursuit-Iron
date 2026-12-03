import {prepareRetainedWeek} from './constructive-retention.mjs';
import {constructWeek} from './construct-week.mjs';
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
            const source=input.retentionWeeks?.[where.absoluteWeek-1];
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
                    source,input.catalog);
                if(retained.status!=='retention_ready')
                    return fail('RETENTION_CONSTRAINT_REFUSED',{...where,retained},completed);
                policy=retained.policy;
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
            const result=constructWeek(contract);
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
