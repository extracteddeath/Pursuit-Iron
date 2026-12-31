// The muscle map on both apps' Volume tab: the body (body-map-art.mjs), and for
// each muscle its sets in the program's current week and the sets done since
// Monday, with the lifts behind them. Sets count as they do in the cycle review
// and the program audit: 1 for a lift's target muscle, less for a helper. Back
// shows as lats, upper back and lower back, and every muscle is listed, also
// with no sets (muscle-parts.mjs). Read-only; both apps render it as is.
import {shownSession,shownSessions} from './week-muscles.mjs';
import {ORDER,LABEL,muscleDose,partRange} from './muscle-parts.mjs';
import {splitCredit} from './muscle-rows.mjs';
import {sessionTitle,phaseTitle} from './today-view.mjs';
import {readWeeklyVolume} from './weekly-volume.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {BODY_ART,BODY_SIZE} from './body-map-art.mjs';

const setsText=n=>`${n} ${n===1?'set':'sets'}`;
export const MAP_LEVELS=Object.freeze({none:'No sets',low:'Under its range',ok:'In its range',high:'Over its range',some:'Trained'});
// The week so far: each muscle against the program's sets for the days done.
export const DONE_LEVELS=Object.freeze({none:'Not trained yet',low:'Behind the days done',ok:'On track',high:'Past its range',some:'Trained'});

// Behind when more than half a set short of what the days done planned for it.
function doneLevel(done,soFar,range){
    if(range&&done>range.max+.01)return 'high';
    if(soFar===null)return level(done,range);
    if(done<soFar-.5)return 'low';
    return done>0?'ok':soFar>0?'low':'none';
}
function level(sets,range){
    if(!(sets>0))return 'none';
    if(!range)return 'some';
    return sets<range.min-.01?'low':sets>range.max+.01?'high':'ok';
}
// One entry for a lift on a day, or for a lift over the week when where is null.
function liftRow(l,where){
    // Keep fractional credit until the weekly total is rounded.
    const counts=Math.round(l.sets*l.credit*1000)/1000;
    return {exerciseId:l.exerciseId,name:l.name,sets:l.sets,counts,direct:l.direct,
        text:[where,setsText(l.sets),counts===l.sets?null:`counts as ${counts}`].filter(Boolean).join(' · ')};
}
// Two days with the same name are told apart by their place in the week.
function dayTitles(week){
    const all=(week?.sessions??[]).map(s=>sessionTitle(s));
    return new Map((week?.sessions??[]).map((s,i)=>[s.dayId,all.filter(t=>t===all[i]).length>1?`${all[i]}, day ${i+1}`:all[i]]));
}
function perLift(lifts){
    const by=new Map();
    for(const l of lifts){const x=by.get(l.exerciseId);if(x)x.sets+=l.sets;else by.set(l.exerciseId,{...l});}
    return [...by.values()].sort((a,b)=>b.sets*b.credit-a.sets*a.credit).map(l=>liftRow(l,null));
}
// A lifter's own lift counts as the catalog lift it was made from.
export function catalogWithCustom(customExercises=[]){
    const base=new Map(EXERCISES.map(e=>[e.id,e]));
    return [...EXERCISES,...customExercises.filter(x=>base.has(x.baseExerciseId)).map(x=>({...base.get(x.baseExerciseId),id:x.exerciseId,name:x.name}))];
}

// plan: the selected program, or null; weekId: its current week; workouts: the
// finished workouts since Monday, any program or none.
// doneLifts: where a day was done with other lifts than planned (done-lifts.mjs).
export function muscleMapView({plan=null,weekId=null,workouts=[],customExercises=[],doneLifts=null}={}){
    const catalog=catalogWithCustom(customExercises),index=plan?Math.max(0,plan.weeks.findIndex(w=>w.id===weekId)):-1,week=plan?.weeks[index]??null;
    const planned=week?muscleDose({sessions:shownSessions(plan,week,catalog,doneLifts)},catalog):{},titles=dayTitles(week);
    // The days of this program done this week, as the program planned them.
    const daysDone=plan?workouts.filter(w=>!w.freestyle&&w.planId===plan.id).map(w=>{const wk=plan.weeks.find(x=>x.id===w.weekId),d=wk?.sessions?.find(x=>x.dayId===w.dayId);return d?shownSession(plan,wk,d,catalog,doneLifts):null;}).filter(Boolean):[];
    const soFarDose=week?muscleDose({sessions:daysDone},catalog):null;
    const done=muscleDose({sessions:workouts.map(w=>{const sets=new Map();
        for(const r of w.rows)if(r.kind==='working'&&r.status==='performed'&&r.actual)sets.set(r.identity.exerciseId,(sets.get(r.identity.exerciseId)??0)+1);
        return {dayId:w.workoutId,exercises:[...sets].map(([exerciseId,n])=>({exerciseId,sets:n}))};})},catalog);
    const muscles=ORDER.map(key=>{
        const range=plan&&week?partRange(plan.preferences,week.phase,key):null,p=planned[key],d=done[key];
        const plan1=p?.sets??0,done1=d?.sets??0;
        return {key,label:LABEL[key],range:range?{min:range.min,max:range.max}:null,
            planned:week?{sets:plan1,...splitCredit(p?.lifts),level:level(plan1,range),text:setsText(plan1)+(range?` · range ${range.min}–${range.max}`:''),
                lifts:(p?.lifts??[]).map(l=>liftRow(l,titles.get(l.dayId)??null))}:null,
            done:{sets:done1,soFar:soFarDose?soFarDose[key]?.sets??0:null,level:doneLevel(done1,soFarDose?soFarDose[key]?.sets??0:null,range),
                text:week?`${done1} of ${soFarDose[key]?.sets??0} so far · ${setsText(plan1)} this week`:setsText(done1)+(range?` · range ${range.min}–${range.max}`:''),
                lifts:perLift(d?.lifts??[])}};
    });
    const regions=side=>Object.entries(BODY_ART[side].muscles).map(([key,paths])=>({key,paths}));
    return {status:'muscle_map_ready',hasPlan:!!week,week:week?index+1:null,
        plannedLabel:week?`Planned · week ${index+1}`:null,doneLabel:'Week so far',daysDone:daysDone.length,phase:week?phaseTitle(week.phase):null,
        width:BODY_SIZE.width,height:BODY_SIZE.height,
        figures:[['front','Front'],['back','Back']].map(([id,label])=>({id,label,outline:BODY_ART[id].outline,muscles:regions(id)})),
        muscles,levels:Object.entries(MAP_LEVELS).map(([id,label])=>({id,label})),doneLevels:Object.entries(DONE_LEVELS).map(([id,label])=>({id,label})),
        note:'Direct sets, then +n for the sets other lifts add to the muscle.'};
}

// One read for both apps, on one workspace revision. today: the phone's own
// date, for a lifter with no program.
export async function readMuscleMap(session,{workspaceRevision,screen,today=null,isCurrent=()=>true}){
    const v=screen?.view,plan=v?.plan??null;
    const profile=await session.readProfileDashboard({workspaceRevision});
    const volume=await readWeeklyVolume(session,{workspaceRevision,screen,today,isCurrent});
    if(volume.status!=='weekly_volume_ready')return {status:'muscle_map_unavailable',reason:volume.reason??volume.status};
    const monday=volume.rows.at(-1)?.date;
    const weekId=v?.nextSession?.weekId??v?.activeWorkout?.issuance?.weekId??[...plan?.weeks??[]].reverse().find(w=>w.status==='completed')?.id??null;
    return {...muscleMapView({plan,weekId,workouts:volume.workouts.filter(w=>w.completedDate>=monday),
        customExercises:profile?.profile?.customExercises??[],doneLifts:v?.doneLifts??null}),workspaceRevision};
}
