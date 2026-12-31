// Remove a lift, or move it to another day, in the weeks still to come of a
// saved plan: one block or the whole cycle (Haiden, Dec 30: "Move to another
// day or remove" lost every block but one). The lift goes as it is, with its
// sets, reps, effort, rest and any amplifier. Nothing is rebuilt: each week
// that changes is checked again on its own (auditFixedSwapWeek), and the
// change goes on the plan's one edit list when it is saved (plan-document.mjs),
// so a cycle keeps every block and every earlier edit.
import {movementOf} from './catalog-contract.mjs';

const MAIN=new Set(['primary_strength','secondary_strength']);
const no=(reason,detail=null)=>({status:'plan_lift_edit_refused',reason,...(detail?{detail}:{})});
const findSlot=(w,slotId)=>{for(const d of w.sessions){const e=d.exercises.find(x=>x.slotId===slotId);if(e)return {day:d,exercise:e};}return null;};
const inGroup=(day,slotId)=>(day.executionGroups??[]).some(g=>!Array.isArray(g.optionIds)||g.optionIds.includes(slotId));

// q: {action:'remove'|'move', slotId, dayId (move: the day it goes to),
// scope:'block'|'cycle', blockId (the block the lifter is in)}.
// audit(week) is the week's own check (auditFixedSwapWeek with the catalog).
export function planLiftEdit(plan,q,catalog,audit){
    if(!plan||!Array.isArray(plan.weeks))return no('PLAN_REQUIRED');
    if(!q||!['remove','move'].includes(q.action)||typeof q.slotId!=='string'||!['block','cycle'].includes(q.scope??'block')||
        typeof q.blockId!=='string'||q.action==='move'&&typeof q.dayId!=='string')return no('INVALID_PLAN_LIFT_EDIT');
    const scope=q.scope??'block',defs=new Map(catalog.map(e=>[e.id,e]));
    const weeks=structuredClone(plan.weeks),changed=[],kept=[];
    const origin=weeks.find(w=>w.status==='planned'&&w.blockId===q.blockId&&
        (q.weekId===undefined||w.id===q.weekId)&&findSlot(w,q.slotId));
    const selected=origin&&findSlot(origin,q.slotId);
    if(!selected||q.exerciseId!==undefined&&q.exerciseId!==selected.exercise.exerciseId||
        q.fromDay!==undefined&&q.fromDay!==selected.day.dayId)return no('LIFT_CHANGED');
    const exerciseId=selected.exercise.exerciseId,fromDay=selected.day.dayId;
    if(q.action==='move'&&!origin.sessions.some(d=>d.dayId===q.dayId))return no('NO_SUCH_DAY');
    for(const [i,w] of weeks.entries()){
        if(w.status!=='planned'||scope==='block'&&w.blockId!==q.blockId)continue;
        const at=findSlot(w,q.slotId);
        if(!at){kept.push({week:w.absoluteWeek,why:'NOT_IN_WEEK'});continue;}
        // A swap may reuse the slot in another block. Never move or delete its replacement.
        if(exerciseId!==at.exercise.exerciseId){kept.push({week:w.absoluteWeek,why:'OTHER_LIFT'});continue;}
        if(MAIN.has(at.exercise.prescription?.role))return no('MAIN_LIFT',{week:w.absoluteWeek});
        if(inGroup(at.day,q.slotId))return no('PAIRED_LIFT',{week:w.absoluteWeek});
        if(q.action==='move'){
            if(at.day.dayId===q.dayId){kept.push({week:w.absoluteWeek,why:'ALREADY_THERE'});continue;}
            const to=w.sessions.find(d=>d.dayId===q.dayId);
            if(!to){kept.push({week:w.absoluteWeek,why:'NO_SUCH_DAY'});continue;}
            if(at.day.exercises.length===1)return no('LAST_LIFT_OF_DAY',{week:w.absoluteWeek});
            const ex=defs.get(at.exercise.exerciseId),family=ex?movementOf(ex):null;
            if(to.exercises.some(e=>e.exerciseId===at.exercise.exerciseId||family&&defs.get(e.exerciseId)&&movementOf(defs.get(e.exerciseId))===family))
                return no('SAME_LIFT_ON_DAY',{week:w.absoluteWeek});
            at.day.exercises=at.day.exercises.filter(e=>e.slotId!==q.slotId);
            to.exercises.push(at.exercise);
        }else{
            at.day.exercises=at.day.exercises.filter(e=>e.slotId!==q.slotId);
            if(!at.day.exercises.length)return no('LAST_LIFT_OF_DAY',{week:w.absoluteWeek});
            w.rows=(w.rows??[]).filter(r=>r.optionId!==q.slotId);
            w.protectedSlotIds=(w.protectedSlotIds??[]).filter(id=>id!==q.slotId);
            if(w.exerciseSwapSelections)w.exerciseSwapSelections=w.exerciseSwapSelections.filter(x=>x.slotId!==q.slotId);
            if(w.accessoryRecoverySlotIds)w.accessoryRecoverySlotIds=w.accessoryRecoverySlotIds.filter(id=>id!==q.slotId);
        }
        const checked=audit(w);
        if(!checked||checked.status!=='pass')return no('WEEK_CHECK_FAILED',{week:w.absoluteWeek,
            short:(checked?.ledgers??[]).filter(t=>t.actual<t.min).map(t=>({id:t.id,actual:t.actual,min:t.min})),
            issues:(checked?.issues??[]).slice(0,5)});
        w.audit=checked;
        changed.push(i);
    }
    if(!changed.length)return no(kept.length?'NOTHING_TO_CHANGE':'NO_WEEK_TO_CHANGE',{kept});
    const next={...plan,weeks};
    return {status:'plan_lift_edit_ready',plan:next,exerciseId,fromDay,
        weekIds:changed.map(i=>weeks[i].id),weeks:changed.map(i=>weeks[i].absoluteWeek),kept};
}
