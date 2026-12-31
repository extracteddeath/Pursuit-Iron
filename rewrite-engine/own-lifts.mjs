// Lifts the lifter adds to a program themselves (plan.ownLifts), such as neck
// work that a generated program doesn't schedule. They're kept beside the
// engine's weeks, not inside them: the generated weeks, their audits and their
// recipe stay exactly as the engine built them, so Refresh, Optimize, edits
// and copies work as before, and each own lift joins its day's workout when
// that workout is issued, with the prescription and progression of an
// ordinary accessory for that week's phase.
//
// plan.ownLifts: [{slotId,dayId,exerciseId,sets,fromWeek}]
//   slotId    'own:'+dayId+':'+exerciseId, the lift's identity in workouts
//   fromWeek  the first absoluteWeek it joins (weeks already done keep what
//             they had)
// A recovery (deload) week takes half the sets, at least one. A lift loaded by
// bodyweight (pull-ups, dips) climbs the rep ladder, as in a program written by
// hand; every other lift uses double progression.
import {visitPrescription} from './prescription-policy.mjs';
import {catalogExerciseEligible,catalogLedgerContribution} from './catalog-contract.mjs';
import {liveCustomExerciseSnapshots} from './custom-exercise-catalog.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

// Not a training limit: every list the engine saves has a bound, so a bad save
// can't grow without end. Far more than a program's days hold in practice.
export const OWN_LIFT_LIMIT=64;
const key=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
export const ownLiftSlotId=(dayId,exerciseId)=>'own:'+dayId+':'+exerciseId;
export const isOwnLiftSlot=id=>typeof id==='string'&&id.startsWith('own:');

export function validOwnLifts(list){
    return Array.isArray(list)&&list.length>=1&&list.length<=OWN_LIFT_LIMIT&&list.every(q=>q&&
        Object.keys(q).sort().join(',')==='dayId,exerciseId,fromWeek,sets,slotId'&&
        key(q.dayId)&&key(q.exerciseId)&&q.slotId===ownLiftSlotId(q.dayId,q.exerciseId)&&
        int(q.sets,1,8)&&int(q.fromWeek,1,104))&&
        new Set(list.map(q=>q.slotId)).size===list.length;
}

const role=ex=>ex.flags?.compound?'hypertrophy_compound':'hypertrophy_isolation';
const effortOf=plan=>{
    const x=plan?.preferences?.experience,v=plan?.preferences?.volumeApproach;
    return ['novice','intermediate','advanced'].includes(x)&&['minimalist','balanced','high_volume'].includes(v)?{experience:x,volumeApproach:v}:undefined;
};
// Any catalog lift can be added, loaded or bodyweight, and any lift the
// lifter made from a catalog lift (custom:), which moves, loads and
// progresses like the lift it's based on and keeps its own history.
export function ownLiftExerciseAllowed(ex){
    return !!ex&&!!ex.flags&&Array.isArray(ex.practicalReps)&&(!String(ex.id).startsWith('custom:')||ex.custom===true);
}
// The lifter's own lifts made from a catalog lift, as the engine snapshots
// them for a workout (custom-exercise-catalog.mjs), by id.
export function ownCustomSnapshots(workspace){
    return new Map((liveCustomExerciseSnapshots(workspace)??[]).filter(s=>s.schemaVersion===1).map(s=>[s.entry.id,s]));
}
// What own lifts are chosen from: the catalog and the lifter's own lifts.
export function ownLiftCatalog(workspace){
    return [...EXERCISES,...[...ownCustomSnapshots(workspace).values()].map(s=>s.entry)];
}
// The same, from a training screen alone (the web's Plan board): the catalog
// and the lifter's lifts that the screen lists with a full catalog entry.
export function screenOwnLiftCatalog(screen){
    const own=(screen?.personalExerciseLibrary??[]).map(x=>x?.entry).filter(e=>e&&String(e.id).startsWith('custom:')&&e.muscles&&e.flags);
    return [...EXERCISES,...own.map(e=>({...e,custom:true}))];
}
const bodyweight=ex=>ex.flags?.bodyweight===true;
export const ownLiftSets=(lift,week)=>week.phase==='recovery'?Math.max(1,Math.ceil(lift.sets/2)):lift.sets;

// The lift as that week's workout row, or null when the week's phase gives no
// prescription for it.
export function ownLiftRow(plan,week,lift,catalog){
    const ex=catalog.find(e=>e.id===lift.exerciseId);
    if(!ownLiftExerciseAllowed(ex))return null;
    const weeks=plan.weeks.filter(w=>w.blockId===week.blockId).length||1;
    const p=visitPrescription(ex,role(ex),week.phase,Math.min(week.weekInBlock,weeks),weeks,effortOf(plan));
    if(!p)return null;
    return {slotId:lift.slotId,exerciseId:ex.id,sets:ownLiftSets(lift,week),
        prescription:bodyweight(ex)?
            {...p,progressionMethod:'ladder',progressionSelection:{status:'method_selected',method:'ladder',source:'auto',reason:'BODYWEIGHT_REP_PROGRESSION'},loadingMode:'bodyweight'}:
            {...p,progressionSelection:{status:'method_selected',method:'double',source:'auto',reason:'ROBUST_REP_FIRST_DEFAULT'},loadingMode:'external_load'},
        activeSeconds:ex.flags.unilateral?70:35,setupSeconds:45};
}
// Seconds the lift adds to its day: setup, the sets and the rests between them.
export const ownLiftSeconds=row=>row?row.setupSeconds+row.sets*row.activeSeconds+(row.sets-1)*row.prescription.restSeconds:0;

// The session as it is issued: the engine's rows, then the lifter's own lifts
// for that day that aren't already in it.
export function sessionWithOwnLifts(plan,week,session,catalog){
    const lifts=(plan?.ownLifts??[]).filter(l=>l.dayId===session?.dayId&&week.absoluteWeek>=l.fromWeek);
    if(!lifts.length||!catalog)return session;
    const have=new Set(session.exercises.map(e=>e.exerciseId)),rows=[];
    for(const l of lifts){
        if(have.has(l.exerciseId))continue;
        const row=ownLiftRow(plan,week,l,catalog);
        if(row){rows.push(row);have.add(l.exerciseId);}
    }
    return rows.length?{...session,exercises:[...session.exercises,...rows]}:session;
}

// The week's muscle ledgers with the lifter's own lifts counted in, for the
// Plan and program screens' weekly sets. The engine's audit stays as built
// (see the top of this file); this is only a view, so 4 sets of a crunch added
// by hand show under Abs like any other lift (Haiden, Dec 27). A lift counts
// in the weeks it joins, at that week's sets, as sessionWithOwnLifts issues it.
// Each lift's sets counted as the catalog credits them, for a week without an audit.
function liftLedgers(week,catalog){
    const out=new Map(),byId=new Map(catalog.map(e=>[e.id,e]));
    for(const s of week?.sessions??[])for(const e of s.exercises??[]){
        const ex=byId.get(e.exerciseId);if(!ex||!Number.isFinite(e.sets))continue;
        for(const id of new Set([...Object.keys(ex.muscles??{}).flatMap(m=>['direct.'+m,'fractional.'+m]),'direct.lats','direct.upper_back','region.lats','region.upper_back'])){
            const d=catalogLedgerContribution(ex,id)*e.sets;if(!d)continue;
            const t=out.get(id)??{id,actual:0,min:0};out.set(id,{...t,actual:t.actual+d});
        }
    }
    return [...out.values()];
}
export function weekLedgersWithOwnLifts(plan,week,catalog){
    // A program written by hand has no audit: its ledgers come from its lifts
    // (Haiden, Dec 30: Change anything showed 0 sets for every muscle).
    const base=week?.audit?.ledgers??(catalog?liftLedgers(week,catalog):[]);
    const lifts=(plan?.ownLifts??[]).filter(l=>week&&week.absoluteWeek>=l.fromWeek);
    if(!lifts.length||!catalog)return base;
    const out=new Map(base.map(l=>[l.id,{...l}]));
    for(const l of lifts){
        const s=week.sessions?.find(d=>d.dayId===l.dayId),ex=catalog.find(e=>e.id===l.exerciseId);
        if(!s||!ex||s.exercises.some(e=>e.exerciseId===l.exerciseId))continue;
        const row=ownLiftRow(plan,week,l,catalog);
        if(!row)continue;
        const ids=[...Object.keys(ex.muscles??{}).flatMap(m=>['direct.'+m,'fractional.'+m]),'direct.lats','direct.upper_back','region.lats','region.upper_back'];
        for(const id of new Set(ids)){
            const c=catalogLedgerContribution(ex,id);
            if(!c)continue;
            const t=out.get(id)??{id,actual:0,min:0};
            t.actual+=c*row.sets;out.set(id,t);
        }
    }
    return [...out.values()];
}

// What adding (or removing) one lift does to each week still to come: the
// day's planned minutes before and after, against the program's session
// length. Nothing is refused for length; the lifter sees it and decides.
export function ownLiftDayLength(plan,lifts,dayId,catalog){
    const first=plan.weeks.find(w=>w.status!=='completed');
    return plan.weeks.filter(w=>w.status!=='completed').map(w=>{
        const s=w.sessions.find(d=>d.dayId===dayId);
        if(!s)return null;
        // The engine's audited minutes for the day; a program without an
        // audit (one written by hand) is timed from its rows the same way.
        const rowSeconds=e=>{const n=Number.isSafeInteger(e.sets)?e.sets:0,rest=e.prescription?.restSeconds??90;
            return n?(e.setupSeconds??45)+n*(e.activeSeconds??35)+(n-1)*rest:0;};
        const base=w.audit?.days?.find(d=>d.dayId===dayId)?.seconds??(s.exercises.length?s.exercises.reduce((n,e)=>n+rowSeconds(e),0):null);
        const own=l=>w.absoluteWeek>=l.fromWeek&&l.dayId===dayId&&!s.exercises.some(e=>e.exerciseId===l.exerciseId);
        const extra=(list)=>list.filter(own).reduce((n,l)=>n+ownLiftSeconds(ownLiftRow(plan,w,l,catalog)),0);
        const cap=w.constructionLimits?.days?.find(d=>d.dayId===dayId)?.maximumSeconds??null;
        return {weekId:w.id,absoluteWeek:w.absoluteWeek,phase:w.phase,current:w===first,
            beforeSeconds:base===null?null:base+extra(plan.ownLifts??[]),afterSeconds:base===null?null:base+extra(lifts),maximumSeconds:cap};
    }).filter(Boolean);
}

// The lifter's edit to plan.ownLifts, checked. q is
//   {action:'add',dayId,exerciseId,sets}  or  {action:'remove',slotId}
// Returns {status:'own_lifts_ready',ownLifts,lift,dayLength} or a refusal.
export function reviewOwnLiftEdit(plan,q,catalog,{equipment,allowBodyweight=true,excludedExerciseIds=[]}={}){
    const refuse=reason=>({status:'own_lifts_refused',reason});
    const list=plan.ownLifts??[];
    const next=plan.weeks.find(w=>w.status!=='completed');
    if(!next)return refuse('PROGRAM_FINISHED');
    if(q?.action==='remove'){
        if(Object.keys(q).sort().join(',')!=='action,slotId')return refuse('INVALID_OWN_LIFT_EDIT');
        const lift=list.find(l=>l.slotId===q.slotId);
        if(!lift)return refuse('OWN_LIFT_NOT_FOUND');
        const after=list.filter(l=>l.slotId!==q.slotId);
        return {status:'own_lifts_ready',ownLifts:after,lift,dayLength:ownLiftDayLength(plan,after,lift.dayId,catalog)};
    }
    if(q?.action!=='add'||Object.keys(q).sort().join(',')!=='action,dayId,exerciseId,sets'||!key(q.dayId)||!key(q.exerciseId))
        return refuse('INVALID_OWN_LIFT_EDIT');
    if(!int(q.sets,1,8))return refuse('OWN_LIFT_SETS_OUT_OF_RANGE');
    if(list.length>=OWN_LIFT_LIMIT)return refuse('OWN_LIFT_LIMIT_REACHED');
    if(!plan.weeks.some(w=>w.status!=='completed'&&w.sessions.some(d=>d.dayId===q.dayId)))return refuse('UNKNOWN_PROGRAM_DAY');
    const ex=catalog.find(e=>e.id===q.exerciseId);
    if(!ownLiftExerciseAllowed(ex))return refuse('OWN_LIFT_EXERCISE_NOT_ALLOWED');
    if(Array.isArray(equipment)&&!catalogExerciseEligible(ex,new Set(equipment),allowBodyweight,new Set(excludedExerciseIds)))
        return refuse('OWN_LIFT_NOT_IN_GYM');
    const slotId=ownLiftSlotId(q.dayId,q.exerciseId);
    if(list.some(l=>l.slotId===slotId))return refuse('OWN_LIFT_ALREADY_ADDED');
    if(plan.weeks.filter(w=>w.status!=='completed').every(w=>w.sessions.find(d=>d.dayId===q.dayId)?.exercises.some(e=>e.exerciseId===q.exerciseId)))
        return refuse('LIFT_ALREADY_ON_THIS_DAY');
    const lift={slotId,dayId:q.dayId,exerciseId:q.exerciseId,sets:q.sets,fromWeek:next.absoluteWeek};
    if(!plan.weeks.some(w=>w.absoluteWeek>=lift.fromWeek&&ownLiftRow(plan,w,lift,catalog)))return refuse('OWN_LIFT_PRESCRIPTION_UNAVAILABLE');
    const after=[...list,lift];
    return {status:'own_lifts_ready',ownLifts:after,lift,dayLength:ownLiftDayLength(plan,after,q.dayId,catalog)};
}

// A copy (Restart, Duplicate) starts again at week 1 with the same days, so
// each own lift on a day the copy still has joins from its first week.
export function carriedOwnLifts(source,next,{copy=false}={}){
    if(!validOwnLifts(source?.ownLifts??null))return undefined;
    const days=new Set(next.weeks.flatMap(w=>w.sessions.map(d=>d.dayId)));
    const kept=source.ownLifts.filter(l=>days.has(l.dayId)).map(l=>copy?{...l,fromWeek:1}:{...l});
    return kept.length?kept:undefined;
}
