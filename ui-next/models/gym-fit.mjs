// A saved program and the gym it is trained in. When the gym changes, or the
// program was made before gyms were listed item by item, some of its lifts may
// need equipment the gym doesn't have. This finds them, and turns the program's
// own saved settings into builder choices for this gym, so it can be rebuilt
// with the same goal, split, days, time and remaining blocks. (Swapping lifts
// one by one was tried first: the engine could replace only about half.)
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {coarseEquipment,gearAllows,gearExclusions,gymGear} from './gear.mjs';

const byId=new Map(EXERCISES.map(e=>[e.id,e]));
// Lifts outside the catalog (the athlete's own) are theirs to judge.
export const fitsGear=(exerciseId,gear)=>!gear||!byId.has(exerciseId)||gearAllows(byId.get(exerciseId),gear);

export async function settle(fn){for(let i=0;i<60;i++){const r=await fn();if(r?.reason!=='TRAINING_COMMAND_PENDING')return r;await new Promise(x=>setTimeout(x,150));}return null;}
// The default gym's detailed list: {gym, gear}, or null when it has none.
export async function readDefaultGear(session,screen){
    const d=await settle(()=>session.readGymDashboard({workspaceRevision:screen.workspaceRevision}));
    const gym=d?.status==='gym_registry_ready'?d.registry.gyms.find(g=>g.id===d.registry.defaultGymId):null,gear=gym?gymGear(gym):null;
    return gear?{gym,gear}:null;
}
const ahead=view=>{
    const done=new Set((view.plan.calendar?.entries??[]).filter(e=>e.status&&e.status!=='planned').map(e=>e.weekId+'|'+e.dayId));
    return (view.plan.weeks??[]).filter(w=>!w.status||w.status==='planned').map(w=>({...w,sessions:(w.sessions??[]).filter(d=>!done.has(w.id+'|'+d.dayId))})).filter(w=>w.sessions.length);
};
// Lifts still to be trained that the gym can't do, by exercise.
export function programMisfits(view,gear){
    if(!view?.plan||!gear)return [];
    return [...new Set(ahead(view).flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))].filter(id=>!fitsGear(id,gear));
}
// More exclusions than an athlete picks by hand came from an earlier gym's list.
const HAND_PICKED=12;
// The program's settings as builder choices for this gym, from its current
// block on, or null for one the builder can't repeat (percentage programs keep
// their own training maxes, and imported plans have no settings).
export function choicesForGym(view,gear,gymLabel){
    const plan=view?.plan,p=plan?.preferences,recipe=plan?.constructionRecipe,phases=recipe?.input?.phases;
    if(!p?.split||!Array.isArray(phases)||!phases.length||(p.anchors??[]).some(a=>a.percentage))return null;
    const block=ahead(view)[0]?.blockId,at=Math.max(0,phases.findIndex(x=>x.id===block));
    // An Auto Coach goal with a set order of blocks starts that order again.
    const ordered=!!plan.continuous&&['strength','powerbuilding'].includes(p.goal);
    const left=(ordered?phases:phases.slice(at)).map(x=>({phase:x.phase,weeks:x.weeks,...(x.strengthStyle?{strengthStyle:x.strengthStyle}:{})}));
    const own=p.excludedExerciseIds??[],continuous=!!plan.continuous;
    const suffix=' · '+String(gymLabel??'').trim(),name=String(p.name??'My program');
    const q={name:(name.endsWith(suffix)?name:name.slice(0,Math.max(1,80-suffix.length))+suffix).slice(0,80),
        operation:continuous?'create_continuous':left.length>1?'create_cycle':'create_program',
        ...(continuous?{preset:'auto_coach',goal:p.goal??'manual'}:{}),
        experience:p.experience,volumeApproach:p.volumeApproach,minutes:p.minutes,barbellCap:p.barbellCap,
        equipment:coarseEquipment(gear),musclePriorities:structuredClone(p.musclePriorities??{}),
        ...(p.workloadPolicy?{spreadSessions:true,forearmsOnLower:p.workloadPolicy==='spread_v2'}:{}),
        allowBodyweight:p.allowBodyweight,allowTricepsOnLower:p.allowTricepsOnLower,allowSupersets:p.allowSupersets,includeWarmups:p.includeWarmups,
        automaticPairing:p.automaticPairing??'none',strengthStyle:p.strengthStyle,split:p.split,count:p.days,phases:left,
        anchors:(p.anchors??[]).filter(a=>fitsGear(a.exerciseId,gear)).map(a=>({...a})),
        excludedExerciseIds:[...new Set([...(own.length<=HAND_PICKED?own:[]),...gearExclusions(gear)])]};
    for(const k of ['customDayIntents','personalExerciseIds','maximumAccessorySets','directSessionCaps','weeklyVolumeRamp','readinessMode','liveAdjustmentEnabled','lighterLoadsEnabled','adaptiveRestEnabled'])
        if(p[k]!==undefined)q[k]=structuredClone(p[k]);
    return q;
}
