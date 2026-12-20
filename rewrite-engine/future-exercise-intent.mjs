// Semantic future preferences are independent of week, block and slot IDs.
// The occurrence is 1-based among days with the same intent in schedule order.
// Initially only ordinary hypertrophy isolation preferences are executable.
// Other phases retain the preference without forcing recovery or peak work.
import {AUTOMATIC_TOPOLOGIES,CUSTOM_DAY_INTENTS} from './automatic-topologies.mjs';
const intents=new Set([...CUSTOM_DAY_INTENTS,...Object.values(AUTOMATIC_TOPOLOGIES).flatMap(x=>Object.values(x).flat())]);
const key=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const identity=q=>JSON.stringify([q.dayIntent,q.occurrence,q.exerciseId,q.role]);
export function validFutureExerciseIntents(choices){
    return Array.isArray(choices)&&choices.length<=16&&choices.every(q=>q&&
        Object.keys(q).sort().join(',')==='action,dayIntent,exerciseId,occurrence,role'&&
        ['include','exclude'].includes(q.action)&&intents.has(q.dayIntent)&&
        Number.isSafeInteger(q.occurrence)&&q.occurrence>=1&&q.occurrence<=6&&
        key(q.exerciseId)&&q.role==='hypertrophy_isolation')&&
        new Set(choices.map(identity)).size===choices.length;
}
export function mapFutureExerciseIntents(choices,days,catalog){
    if(!validFutureExerciseIntents(choices)||!Array.isArray(days)||!Array.isArray(catalog))
        return {status:'future_exercise_intent_unresolved',reason:'INVALID_FUTURE_EXERCISE_INTENT'};
    const mapped=[];
    for(const choice of choices){
        const day=days.filter(d=>d.intent===choice.dayIntent)[choice.occurrence-1],
            def=catalog.find(e=>e.id===choice.exerciseId);
        if(!day||!key(day.id??day.dayId)||!def||def.flags?.compound!==false||def.flags?.barbell!==false||def.flags?.bodyweight!==false)
            return {status:'future_exercise_intent_unresolved',reason:'FUTURE_EXERCISE_DESTINATION_MAPPING_REQUIRED',choice};
        mapped.push({...choice,dayId:day.id??day.dayId});
    }
    return {status:'future_exercise_intent_mapped',mapped};
}
export function constrainFutureExerciseVisits(choices,days,catalog,visits){
    const mapping=mapFutureExerciseIntents(choices,days,catalog);
    if(mapping.status!=='future_exercise_intent_mapped')return mapping;
    let next=structuredClone(visits);
    for(const q of mapping.mapped){
        const sameMovement=v=>v.dayId===q.dayId&&v.exerciseId===q.exerciseId;
        const matches=next.filter(sameMovement);
        if(matches.some(v=>v.role!==q.role||v.balanceProtected||v.progressionSelection?.source==='manual'||v.techniqueType!==undefined)||
            matches.length>1)
            return {status:'future_exercise_intent_unresolved',reason:'FUTURE_EXERCISE_PROTECTED_VISIT',choice:q};
        if(q.action==='exclude'){
            if(matches.some(v=>v.requiredSets>0))
                return {status:'future_exercise_intent_unresolved',reason:'FUTURE_EXERCISE_REQUIRED_VISIT',choice:q};
            next=next.filter(v=>!sameMovement(v));
        }else{
            const v=matches[0];
            if(!v||v.maximumSets<2)
                return {status:'future_exercise_intent_unresolved',reason:'FUTURE_EXERCISE_NOT_ELIGIBLE',choice:q};
            v.requiredSets=Math.max(2,v.requiredSets??0,v.minimumVisitSets??0);
            if(v.requiredSets>v.maximumSets)
                return {status:'future_exercise_intent_unresolved',reason:'FUTURE_EXERCISE_NOT_ELIGIBLE',choice:q};
        }
    }
    return {status:'future_exercise_intent_constrained',visits:next,mapped:mapping.mapped};
}
export function auditFutureExerciseIntent(choices,weeks,catalog){
    if(!validFutureExerciseIntents(choices)||!Array.isArray(weeks))
        return {status:'future_exercise_intent_unresolved',reason:'INVALID_FUTURE_EXERCISE_INTENT'};
    const applied=[],deferred=[];
    for(const week of weeks){
        if(week.phase!=='hypertrophy_accumulation'){deferred.push({weekId:week.id??null,phase:week.phase});continue;}
        const mapping=mapFutureExerciseIntents(choices,week.sessions,catalog);
        if(mapping.status!=='future_exercise_intent_mapped')return mapping;
        for(const q of mapping.mapped){
            const day=week.sessions.find(d=>d.dayId===q.dayId),
                rows=day.exercises.filter(e=>e.exerciseId===q.exerciseId);
            if(q.action==='exclude'?rows.length!==0:rows.length!==1||rows[0].prescription?.role!==q.role||rows[0].sets<2)
                return {status:'future_exercise_intent_unresolved',reason:'FUTURE_EXERCISE_REVIEW_REQUIRED',weekId:week.id??null,choice:q};
        }
        applied.push({weekId:week.id??null,phase:week.phase,mapped:mapping.mapped});
    }
    return {status:'future_exercise_intent_audited',applied,deferred};
}
