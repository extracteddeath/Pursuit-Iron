import {samePairIntentAfterDoseChange} from './pair-policy.mjs';
// One continuous-training policy. Presets are convenience choices, not
// separate engines or permanent modes. Every permission is independently
// editable; no preset authorizes writes to issued or completed training.
export const COACH_PERMISSIONS=Object.freeze(['volume','deload','exercises','split','phase','frequency']);
const own=(o,k)=>Object.hasOwn(o,k);
const refusal=(reason,detail=null)=>({status:'continuous_unresolved',reason,detail});
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
export function continuousPreset(preset,overrides={}){
    if(!['guided','auto_coach'].includes(preset)||!overrides||typeof overrides!=='object'||
        Array.isArray(overrides)||Object.entries(overrides).some(([k,v])=>!COACH_PERMISSIONS.includes(k)||typeof v!=='boolean'))
        return refusal('INVALID_COACH_PERMISSIONS');
    const permissions=Object.fromEntries(COACH_PERMISSIONS.map(k=>[k,
        preset==='auto_coach'&&['volume','deload','exercises','phase'].includes(k)]));
    return {status:'continuous_ready',configuration:{schemaVersion:1,kind:'continuous',
        preset,permissions:{...permissions,...overrides}}};
}
export function validContinuous(c){
    return c?.schemaVersion===1&&c.kind==='continuous'&&['guided','auto_coach'].includes(c.preset)&&
        !!c.permissions&&Object.keys(c.permissions).length===COACH_PERMISSIONS.length&&
        COACH_PERMISSIONS.every(k=>own(c.permissions,k)&&typeof c.permissions[k]==='boolean');
}
// Accept only an adapter-normalized legacy label and a complete, explicitly
// reviewed permission mapping. Unknown legacy fields remain on the original
// plan. Never infer a more permissive coach from the word "Endless".
export function reviewLegacyContinuous(plan,request){
    if(!plan||plan.continuous!==undefined||!['endless','auto_coach'].includes(plan.legacyContinuousMode)||
        !validContinuous(request?.configuration)||request.configuration.preset!==
        (plan.legacyContinuousMode==='endless'?'guided':'auto_coach'))
        return refusal('LEGACY_CONTINUOUS_MAPPING_REQUIRED');
    return {status:'continuous_migration_ready',configuration:structuredClone(request.configuration),
        originalMode:plan.legacyContinuousMode};
}
const orderedRoster=w=>w.sessions.map(s=>[s.dayId,s.exercises.map(e=>[e.slotId,e.exerciseId])]);
const schedule=w=>w.sessions.map(s=>[s.dayId,s.intent??null]);
const counts=w=>w.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e.sets])).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const groups=w=>w.sessions.map(s=>[s.dayId,s.executionGroups??[]]);
export function reviewContinuousTransition({configuration,previous,weeks,userDirectedChanges=[],reviewedPairDoseChange=false}){
    if(!validContinuous(configuration)||!previous||!Array.isArray(weeks)||!weeks.length||
        !Array.isArray(userDirectedChanges)||new Set(userDirectedChanges).size!==userDirectedChanges.length||
        userDirectedChanges.some(k=>!COACH_PERMISSIONS.includes(k)))
        return refusal('INVALID_CONTINUOUS_TRANSITION');
    const user=new Set(userDirectedChanges),changes=[];
    let before=previous;
    for(const after of weeks){
        const changed=new Set();
        if(before.sessions.length!==after.sessions.length)changed.add('frequency');
        if(!eq(schedule(before),schedule(after)))changed.add('split');
        const sameGroups=eq(groups(before),groups(after))||(reviewedPairDoseChange===true||reviewedPairDoseChange==='phase')&&
            before.sessions.length===after.sessions.length&&before.sessions.every((s,i)=>samePairIntentAfterDoseChange(s,after.sessions[i],{allowPhaseTimingChange:reviewedPairDoseChange==='phase'}));
        if(!eq(orderedRoster(before),orderedRoster(after))||!sameGroups)changed.add('exercises');
        if(!eq(counts(before),counts(after)))changed.add('volume');
        if(before.phase!==after.phase){
            changed.add('phase');
            if(after.phase==='recovery')changed.add('deload');
        }
        for(const permission of changed){
            if(!configuration.permissions[permission]&&!user.has(permission))
                return refusal('COACH_PERMISSION_REQUIRED',{permission,week:after.absoluteWeek});
            changes.push({permission,week:after.absoluteWeek,
                authority:user.has(permission)?'user_directed':'coach_permission'});
        }
        before=after;
    }
    return {status:'continuous_transition_ready',changes,
        requiresReview:true,observedAdaptationCertified:false};
}
