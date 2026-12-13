import {compilePairSchedule,validateCatalogPairs} from './pair-policy.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=v=>typeof v==='string'&&v.length>0&&v.length<=160;
const bad=reason=>({status:'groups_unresolved',reason});

// Freestyle has no measured active duration. A fixed 30s planning
// estimate is used ONLY to review feasibility; groupRestTimer uses actual
// completion times and each original rest requirement. No time credit is
// granted to a scheduled program. Canonical initial slots only; local stock
// must already be validated by the Freestyle issuance/replay authority.
export function freestyleSupersetSchedule(exercises,rows,inventory,optionIds){
    if(!Array.isArray(optionIds)||optionIds.length!==2||optionIds[0]===optionIds[1])return null;
    const members=optionIds.map(id=>exercises.find(e=>e.identity.slotId===id));
    if(members.some(e=>!e||e.customCatalog||e.role!=='hypertrophy_isolation')||
        members[0].identity.equipmentInstanceId===members[1].identity.equipmentInstanceId||
        optionIds.some(id=>{const i=inventory.find(x=>x.slotId===id);return !i||i.manualStock&&(i.inventory?.kind!=='exact'||!Array.isArray(i.inventory.loads)||!i.inventory.loads.length);}))return null;
    const [ar,br]=optionIds.map(id=>rows.filter(r=>r.identity.slotId===id));
    if(ar.length<2||ar.length!==br.length||[ar,br].some(rs=>rs.some(r=>r.kind!=='working'||r.manualSupplementalSet||
        r.target.owner!=='manual'||r.target.restSeconds!==rs[0].issuedTarget.restSeconds||
        r.issuedTarget.restSeconds!==rs[0].issuedTarget.restSeconds||JSON.stringify(r.target)!==JSON.stringify(r.issuedTarget))))return null;
    const visits=members.map(e=>({id:e.identity.slotId,exerciseId:e.identity.exerciseId,role:e.role}));
    if(validateCatalogPairs({allowSupersets:true,pairs:[{id:'freestyle-reviewed',kind:'superset',optionIds}]},visits,new Map(EXERCISES.map(e=>[e.id,e]))).status!=='pairs_ready')return null;
    const schedule=compilePairSchedule({activeSeconds:30,restSeconds:ar[0].issuedTarget.restSeconds},
        {activeSeconds:30,restSeconds:br[0].issuedTarget.restSeconds},ar.length,20);
    return schedule?.savedSeconds>0?schedule:null;
}

// The issued execution group is checked against the actual issued rows,
// not accepted as an independent timer or mutable estimate.
export function compileRuntimeGroups(input,rows){
    const groups=input.executionGroups??[];
    if(!Array.isArray(groups)||groups.length>15)return bad('INVALID_EXECUTION_GROUPS');
    const used=new Set(),ids=new Set(),out=[];
    const exercises=new Map(input.exercises.map(e=>[e.identity.slotId,e]));
    for(const g of groups){
        if(!g||!key(g.id)||ids.has(g.id)||!['superset','ordered_sequence'].includes(g.kind)||
            !Array.isArray(g.optionIds)||g.optionIds.length!==2||
            g.optionIds[0]===g.optionIds[1]||g.optionIds.some(s=>used.has(s)||!exercises.has(s)))
            return bad('INVALID_EXECUTION_GROUP');
        const [a,b]=g.optionIds.map(s=>exercises.get(s));
        const [ar,br]=g.optionIds.map(s=>rows.filter(r=>r.identity.slotId===s));
        if(g.kind==='superset'&&(a.technique!==undefined||b.technique!==undefined))
            return bad('GROUP_REQUIRES_WORKING_ROWS_ONLY');
        if(g.kind==='superset'&&[ar,br].some(rs=>rs.length<2||rs.some(r=>r.kind!=='working')))
            return bad('GROUP_REQUIRES_WORKING_ROWS_ONLY');
        // Serial execution retains each member's own preparatory rows.
        if(g.kind==='ordered_sequence'&&[ar,br].some(rs=>!rs.some(r=>r.kind==='working')||
            rs.some(r=>!['warmup','working'].includes(r.kind))))
            return bad('ORDERED_SEQUENCE_REQUIRES_ORDINARY_ROWS');
        const ai=input.exercises.indexOf(a),bi=input.exercises.indexOf(b);
        if(bi!==ai+1)return bad('GROUP_ORDER_NOT_CONTIGUOUS');
        let schedule=null,ordered;
        if(g.kind==='superset'){
            if((input.freestyle?!input.freestyle.pairedRoutine:input.allowSupersets!==true)||a.role!=='hypertrophy_isolation'||b.role!=='hypertrophy_isolation'||
                ar.length!==br.length||!g.schedule)
                return bad('SUPERSET_NOT_AUTHORIZED_OR_INCOMPATIBLE');
            if([ar,br].some(rs=>rs.some(r=>r.issuedTarget.restSeconds!==rs[0].issuedTarget.restSeconds)))
                return bad('SUPERSET_REST_NOT_UNIFORM');
            schedule=input.freestyle?freestyleSupersetSchedule(input.exercises,rows,input.freestyle.inventory,g.optionIds):compilePairSchedule({activeSeconds:a.activeSeconds,restSeconds:ar[0].issuedTarget.restSeconds},
                {activeSeconds:b.activeSeconds,restSeconds:br[0].issuedTarget.restSeconds},
                ar.length,g.schedule.transitionSeconds);
            if(!schedule||schedule.savedSeconds<=0||
                Object.entries(schedule).some(([k,v])=>g.schedule[k]!==v))
                return bad('SUPERSET_SCHEDULE_MISMATCH');
            ordered=ar.flatMap((r,i)=>[r.id,br[i].id]);
        }else{
            if(g.schedule!==null&&g.schedule!==undefined)return bad('ORDERED_SEQUENCE_NO_SAVINGS');
            ordered=[...ar,...br].map(r=>r.id);
        }
        out.push({id:g.id,kind:g.kind,optionIds:[...g.optionIds],rowIds:ordered,schedule});
        ids.add(g.id);g.optionIds.forEach(s=>used.add(s));
    }
    return {status:'groups_ready',groups:out};
}
export function groupFor(state,rowId){
    return (state.executionGroups??[]).find(g=>g.rowIds.includes(rowId));
}
const orderedRows=(state,g)=>g.rowIds.map(id=>state.rows.find(r=>r.id===id));
export function groupAllowsResolve(state,row){
    const group=groupFor(state,row.id);
    // Once a group starts, resolve it before starting a different exercise.
    // Skipping is an explicit resolution, never a fabricated performance.
    const active=(state.executionGroups??[]).find(g=>{
        const rs=orderedRows(state,g);
        return rs.some(r=>r.status!=='pending')&&rs.some(r=>r.status==='pending');
    });
    if(active&&active.id!==group?.id)return false;
    return !group||orderedRows(state,group).find(r=>r.status==='pending')?.id===row.id;
}
// Presentation must follow the same executable row order as the reducer.
// A started superset alternates slots; stored rows are grouped by exercise.
// Pending extensions take precedence over ordinary working rows.
export function nextWorkoutFocusRow(state){
    if(!Array.isArray(state?.rows))return null;
    return state.rows.find(r=>r.kind==='extension'&&r.status==='pending')??
        state.rows.find(r=>r.status==='pending'&&groupAllowsResolve(state,r))??null;
}
export function groupAllowsUndo(state,row){
    const group=groupFor(state,row.id);
    if(!group)return true;
    const rs=orderedRows(state,group),i=rs.findIndex(r=>r.id===row.id);
    return rs.slice(i+1).every(r=>r.status==='pending');
}

// Planned timing is an estimate. Runtime uses actual completion times,
// not the projected duration of a set. Countdown is advisory: a logged
// completion is not proof of when the athlete began the following set.
export function groupRestTimer(state,group,at){
    const rs=orderedRows(state,group),performed=rs.filter(r=>r.status==='performed');
    const source=performed.at(-1),pending=rs.find(r=>r.status==='pending');
    if(!source)return null;
    // Clock recovery can move the logical timestamp across an unknown
    // interval. Do not treat that interval as earned group recovery
    // when a skip/undo changes the next required member.
    const recovery=state.events?.findLast(e=>e.type==='recover_clock');
    const restReference=r=>Math.max(r.completedAt,recovery?.at??0);
    let seconds=source.target.restSeconds;
    // A serial extension is part of its own exercise, not an extra
    // superset round. Charge intra-extension rest until that protocol
    // resolves, then resume the base set's ordinary rest before B.
    if(group.kind==='ordered_sequence'){
        if(pending?.kind==='extension')seconds=pending.restBeforeSeconds;
        else if(source.kind==='extension')seconds=state.rows.find(r=>r.id===source.baseRowId).target.restSeconds;
    }
    let deadline=restReference(source)+seconds*1000;
    if(group.kind==='superset'&&pending){
        const same=performed.filter(r=>r.identity.slotId===pending.identity.slotId).at(-1);
        // A longer member's unmatched tail is straight work, not a
        // station transition. Its own full actual rest remains required.
        const sameStationTail=group.schedule.kind==='unequal_live_v1'&&source.identity.slotId===pending.identity.slotId;
        deadline=restReference(source)+(sameStationTail?0:group.schedule.transitionSeconds)*1000;
        if(same)deadline=Math.max(deadline,restReference(same)+
            Math.max(same.issuedTarget.restSeconds,same.target.restSeconds)*1000);
    }
    return deadline>at?{sourceRowId:source.id,startedAt:restReference(source),deadline,
        executionGroupId:group.id,nextRowId:pending?.id??null}:null;
}
