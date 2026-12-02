import {constructWeek} from './construct-week.mjs';
import {catalogWeekContract} from './catalog-contract.mjs';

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
    let predecessor=null;
    for(const block of input.blocks){
        let dayOrder=null;
        for(let index=0;index<block.weeks.length;index++){
            const policy=block.weeks[index];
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
            const thisOrder=JSON.stringify(policy.days.map(d=>d?.id));
            if(dayOrder!==null&&thisOrder!==dayOrder)
                return fail('UNAUTHORIZED_IN_BLOCK_SPLIT_CHANGE',where,completed);
            dayOrder=thisOrder;
            const adapted=catalogWeekContract({...policy,catalog:input.catalog,
                equipment:input.equipment,excludedExerciseIds:input.excludedExerciseIds,
                allowBodyweight:input.allowBodyweight});
            if(adapted.status!=='ready_for_construction')
                return fail('CATALOG_CONTRACT_REFUSED',{...where,adapted},completed);
            const result=constructWeek(adapted.contract);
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
            completed.push({...where,phase:block.phase,rows:result.proposal.rows,
                audit:result.proposal.audit,evidence:result.evidence});
            predecessor=sets;
        }
    }
    return {status:'cycle_constructed_for_review',proposal:{weeks:completed},
        evidence:{completedWeeks:completed.length}};
}
