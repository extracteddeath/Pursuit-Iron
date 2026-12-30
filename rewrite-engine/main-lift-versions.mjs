// The big four, the versions each can be trained as (flat, incline or close-grip
// bench), and changing one for another in a program under way. On its own, so
// Today can read it without loading the builder.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible} from './catalog-contract.mjs';

export const LIFTS=Object.freeze([
    {key:'bench',name:'Bench press',main:'barbell_bench',extra:[['barbell_bench','Flat'],['inc-bb-bench','Incline'],['cgbp','Close-grip']],
        fits:['full','upper','push','chest','torso','chest_back']},
    {key:'squat',name:'Squat',main:'back_squat',extra:[['back_squat','Back'],['front-squat','Front'],['box-squat','Box']],
        fits:['full','lower','legs','limbs']},
    {key:'deadlift',name:'Deadlift',main:'conventional_deadlift',extra:[['conventional_deadlift','Conventional'],['sumo-dl','Sumo'],['rdl','Romanian']],
        fits:['full','lower','legs','limbs','glute']},
    {key:'ohp',name:'Overhead press',main:'barbell_ohp',extra:[['barbell_ohp','Standing'],['seated-ohp','Seated'],['machine_ohp','Machine']],
        fits:['full','upper','push','shoulders','torso','shoulders_arms']}
]);
// Only the lift itself is trained heaviest: an incline, front or seated version
// can't take the lowest reps, so it is the lighter exposure wherever it falls.
export function weighted(l,picks,sets){
    const heavy=picks.findIndex(p=>p.exerciseId===l.main),top=Math.max(0,heavy);
    return picks.map((p,i)=>({...p,sets:i===top?sets:Math.max(2,sets-1),role:i===heavy?'primary_strength':'secondary_strength'}));
}
const liftOf=id=>LIFTS.find(l=>l.main===id||l.extra.some(e=>e[0]===id))??null;
// The other versions of a main lift, for changing it in a program under way.
export const mainLiftVersions=id=>(liftOf(id)?.extra??[]).map(e=>e[0]).filter(x=>x!==id);
// Whether a program's main lift can be changed to another version: one the
// builder made, not a method's own percentage lift.
export const changeableMainLift=(plan,e)=>/_strength$/.test(e?.prescription?.role??'')&&!e.prescription.percentageProtocol&&
    plan?.constructionRecipe?.kind==='automatic'&&!plan.continuous&&!plan.customCatalogSnapshots&&mainLiftVersions(e.exerciseId).length>0;
// The versions this program can have on that day: with the equipment it was
// made for, and none it leaves out.
export function mainLiftVersionsIn(plan,week,dayId,e){
    if(!changeableMainLift(plan,e))return [];
    const p=week?.constructionLimits?.swapPolicy,gear=new Set(p?.dayEquipment?.find(d=>d.dayId===dayId)?.equipment??p?.equipment??[]),out=new Set(p?.excludedExerciseIds??[]);
    return mainLiftVersions(e.exerciseId).filter(id=>{const ex=EXERCISES.find(x=>x.id===id);return ex&&(!p||catalogExerciseEligible(ex,gear,p.allowBodyweight,out));});
}
// The day's lift that is this main lift: in its own slot, or, once the program
// has another version of it, in that version's.
export const mainLiftOnDay=(session,slotId,exerciseId)=>session?.exercises.find(e=>e.slotId===slotId)??
    session?.exercises.find(e=>/_strength$/.test(e.prescription?.role??'')&&(e.exerciseId===exerciseId||mainLiftVersions(exerciseId).includes(e.exerciseId)))??null;
// A program's main lifts with one of them changed to another version of it on
// its day. null when that day has the version already, or it isn't one.
export function changeMainLift(anchors,{dayId,from,to}){
    const l=liftOf(from),at=anchors.findIndex(a=>a.dayId===dayId&&a.exerciseId===from);
    if(!l||at<0||!mainLiftVersions(from).includes(to)||anchors.some(a=>a.dayId===dayId&&a.exerciseId===to))return null;
    const next=anchors.map((a,i)=>i===at?{...a,exerciseId:to}:{...a}),mine=next.filter(a=>liftOf(a.exerciseId)===l);
    if(mine.some(a=>a.percentage!==undefined||a.exposure!==undefined))return null;
    // Each day keeps its sets; which one is the heavy one can move.
    const done=weighted(l,mine,0);
    return next.map(a=>mine.includes(a)?{...a,role:done[mine.indexOf(a)].role}:a);
}
