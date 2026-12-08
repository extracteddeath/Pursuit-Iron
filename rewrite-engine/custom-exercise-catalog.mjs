import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {trainingProfileIndex} from './training-profile.mjs';
// Scope custom mappings to reviewed live additions, never global recipes.
export function liveCustomExerciseSnapshots(workspace){
    const profile=trainingProfileIndex(workspace?.profileEvents);
    if(profile.status!=='training_profile_index_ready')return null;
    return profile.customExercises.filter(d=>!d.archived).flatMap(d=>{
        const base=EXERCISES.find(e=>e.id===d.baseExerciseId);
        if(!base||base.flags?.barbell||base.flags?.bodyweight||d.exerciseId.length>80)return [];
        return [{schemaVersion:1,definition:structuredClone(d),entry:{...structuredClone(base),id:d.exerciseId,name:d.name,custom:true}}];
    });
}
export function validLiveCustomSnapshot(s,id){
    const d=s?.definition,e=s?.entry;
    return s?.schemaVersion===1&&typeof id==='string'&&id.startsWith('custom:')&&d?.exerciseId===id&&d.archived===false&&
        typeof d.eventId==='string'&&d.eventId.length>0&&typeof d.baseExerciseId==='string'&&!d.baseExerciseId.startsWith('custom:')&&
        e?.id===id&&e.name===d.name&&e.custom===true&&e.flags?.barbell===false&&e.flags?.bodyweight===false&&
        typeof e.movementFamily==='string'&&Array.isArray(e.equipment)&&!!e.muscles&&typeof e.muscles==='object';
}
export function mergeHistoricalCustomCatalog(canonical,workouts){
    const catalog=[...canonical],seen=new Map(catalog.map(e=>[e.id,e]));
    const doseShape=e=>({movementFamily:e.movementFamily,legacyPart:e.legacyPart,legacySubregion:e.legacySubregion,muscles:e.muscles});
    for(const w of workouts)for(const ex of w.liveAddedExercises??[]){
        const id=ex.identity.exerciseId;if(!id.startsWith('custom:'))continue;
        if(!validLiveCustomSnapshot(ex.customCatalog,id))return null;
        const entry=ex.customCatalog.entry,prior=seen.get(id);
        if(prior){if(!prior.custom||JSON.stringify(doseShape(prior))!==JSON.stringify(doseShape(entry)))return null;}
        else{catalog.push(structuredClone(entry));seen.set(id,entry);}
    }
    return catalog;
}
