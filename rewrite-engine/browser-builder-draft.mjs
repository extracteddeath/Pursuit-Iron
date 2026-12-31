import {validAllocation} from './regional-allocation.mjs';
import {BUILDER_EQUIPMENT,BUILDER_MUSCLES,BUILDER_PHASES,BUILDER_SPLITS,validBuilderPercentage,validCustomDayIntents} from './browser-builder-choices.mjs';
import {coachPhaseOptions} from './coach-phase.mjs';
import {validDirectSessionCaps} from './automatic-intent.mjs';

export const PLAN_BUILDER_DRAFT_KEY='wpb:rewrite-plan-builder:v1';
const maxLength=250000;
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const isId=value=>typeof value==='string'&&value.length>0&&value.length<=120;
const draftNumber=value=>value===''||Number.isFinite(value);
const choicesByField={
    operation:['create_program','create_cycle','create_continuous'],preset:['auto_coach','guided'],
    goal:['manual',...coachPhaseOptions().map(option=>option.goal)],experience:['novice','intermediate','advanced'],
    volumeApproach:['minimalist','balanced','high_volume'],split:Object.keys(BUILDER_SPLITS),
    automaticPairing:['none','ordered_sequence','superset'],strengthStyle:['straight_curve','top_backoff']
};
const toggles=['allowBodyweight','allowTricepsOnLower','allowSupersets','includeWarmups','liveAdjustmentEnabled','adaptiveRestEnabled'];
const priorityLevels=['maintenance','normal','high','specialization','primary'];
const validLift=(lift,pending=false)=>isRecord(lift)&&typeof lift.dayId==='string'&&/^d[1-6]$/.test(lift.dayId)&&
    (isId(lift.exerciseId)||pending&&lift.exerciseId==='')&&draftNumber(lift.sets)&&
    ['primary_strength','secondary_strength'].includes(lift.role)&&
    (lift.percentage===undefined||validBuilderPercentage(lift.percentage))&&
    (lift.percentageStages===undefined||lift.percentage?.scheme==='gzclp'&&Array.isArray(lift.percentageStages)&&lift.percentageStages.length>=1&&lift.percentageStages.length<=8&&lift.percentageStages.every(n=>Number.isInteger(n)&&n>=1&&n<=3));

// A partial form may have an empty name, incomplete equipment, or a number
// outside its goal range. The creation review still validates the complete intent.
function copyChoices(choices){
    if(!isRecord(choices)||typeof choices.name!=='string'||choices.name.length>80||
        !Object.entries(choicesByField).every(([field,values])=>values.includes(choices[field]))||
        !BUILDER_SPLITS[choices.split].includes(choices.count)||!draftNumber(choices.minutes)||!draftNumber(choices.barbellCap)||
        !toggles.every(field=>typeof choices[field]==='boolean')||
        !Array.isArray(choices.equipment)||!choices.equipment.every(id=>BUILDER_EQUIPMENT.includes(id))||
        !isRecord(choices.musclePriorities)||!Object.entries(choices.musclePriorities).every(([muscle,priority])=>
            BUILDER_MUSCLES.includes(muscle)&&priorityLevels.includes(priority))||
        !Array.isArray(choices.phases)||choices.phases.length<1||choices.phases.length>8||
        !choices.phases.every(phase=>isRecord(phase)&&BUILDER_PHASES.includes(phase.phase)&&draftNumber(phase.weeks))||
        !Array.isArray(choices.anchors)||!choices.anchors.every(lift=>validLift(lift))||
        !Array.isArray(choices.excludedExerciseIds)||!choices.excludedExerciseIds.every(isId))return null;
    // Optional v1 extension: old drafts are read exactly as before. New
    // scheduling fields are intent only, never a persisted calendar/proposal.
    if(choices.selectionSeed!==undefined&&(!Number.isSafeInteger(choices.selectionSeed)||choices.selectionSeed<0||choices.selectionSeed>0xffffffff))return null;
    if(choices.preferCommon!==undefined&&typeof choices.preferCommon!=="boolean")return null;
    if(choices.maximumAccessorySets!==undefined&&(!Number.isSafeInteger(choices.maximumAccessorySets)||choices.maximumAccessorySets<2||choices.maximumAccessorySets>8))return null;
    if(choices.directSessionCaps!==undefined&&!validDirectSessionCaps(choices.directSessionCaps))return null;
    if(choices.allocation!==undefined&&!validAllocation(choices.allocation))return null;
    if(choices.trapEmphasis!==undefined&&!['elevation','retraction'].includes(choices.trapEmphasis))return null;
    if(choices.weeklyVolumeRamp!==undefined&&!['standard','flat'].includes(choices.weeklyVolumeRamp))return null;
    if(choices.scheduleMode!==undefined&&!['flexible','strict'].includes(choices.scheduleMode)||
        choices.scheduleAnchor!==undefined&&(typeof choices.scheduleAnchor!=='string'||choices.scheduleAnchor.length>10)||
        choices.scheduleOffsets!==undefined&&(!isRecord(choices.scheduleOffsets)||Object.entries(choices.scheduleOffsets).some(([k,n])=>!/^d[1-6]$/.test(k)||!Number.isInteger(n)||n<0||n>6)))return null;
    if(choices.split==='custom'&&!validCustomDayIntents(choices.customDayIntents,choices.count)||
        choices.customDayIntents!==undefined&&!validCustomDayIntents(choices.customDayIntents))return null;
    if(choices.personalExerciseIds!==undefined&&(!Array.isArray(choices.personalExerciseIds)||choices.personalExerciseIds.length>30||
        choices.personalExerciseIds.some(id=>!isId(id)||!id.startsWith('custom:'))||new Set(choices.personalExerciseIds).size!==choices.personalExerciseIds.length))return null;
    return {name:choices.name,count:choices.count,minutes:choices.minutes,barbellCap:choices.barbellCap,
        ...(choices.selectionSeed!==undefined?{selectionSeed:choices.selectionSeed}:{}),
        ...(choices.preferCommon!==undefined?{preferCommon:choices.preferCommon}:{}),
        ...(choices.maximumAccessorySets!==undefined?{maximumAccessorySets:choices.maximumAccessorySets}:{}),
        ...(choices.directSessionCaps!==undefined?{directSessionCaps:{...choices.directSessionCaps}}:{}),
        ...(choices.allocation?{allocation:structuredClone(choices.allocation)}:{}),
        ...(choices.trapEmphasis?{trapEmphasis:choices.trapEmphasis}:{}),
        ...(choices.weeklyVolumeRamp!==undefined?{weeklyVolumeRamp:choices.weeklyVolumeRamp}:{}),
        ...(choices.personalExerciseIds!==undefined?{personalExerciseIds:[...choices.personalExerciseIds]}:{}),
        ...(choices.customDayIntents!==undefined?{customDayIntents:[...choices.customDayIntents]}:{}),
        ...(choices.scheduleMode!==undefined?{scheduleMode:choices.scheduleMode}:{}),
        ...(choices.scheduleAnchor!==undefined?{scheduleAnchor:choices.scheduleAnchor}:{}),
        ...(choices.scheduleOffsets!==undefined?{scheduleOffsets:{...choices.scheduleOffsets}}:{}),
        ...Object.fromEntries([...Object.keys(choicesByField),...toggles].map(field=>[field,choices[field]])),
        equipment:[...choices.equipment],musclePriorities:{...choices.musclePriorities},
        phases:choices.phases.map(({phase,weeks})=>({phase,weeks})),anchors:choices.anchors.map(copyLift),
        excludedExerciseIds:[...choices.excludedExerciseIds]};
}
function copyLift({dayId,exerciseId,sets,role,percentage,percentageStages}){return {dayId,exerciseId,sets,role,...(percentage===undefined?{}:{percentage:{...percentage}}),...(percentageStages===undefined?{}:{percentageStages:[...percentageStages]})};}
function copyDraft(draft,version=2){
    if(!isRecord(draft)||draft.step!==undefined&&(!Number.isInteger(draft.step)||draft.step<0||draft.step>(version===1?4:6))||
        (draft.choices===null&&draft.lift===null&&draft.step===undefined))return null;
    const choices=copyChoices(draft.choices),lift=validLift(draft.lift,true)?copyLift(draft.lift):null;
    if((choices===null&&draft.choices!==null)||(lift===null&&draft.lift!==null))return null;
    return {choices,lift,...(draft.step!==undefined?{step:version===1?[0,1,3,4,6][draft.step]:draft.step}:{}),...(isId(draft.applyingPlanId)?{applyingPlanId:draft.applyingPlanId}:{})};
}

// A tab-local presentation record. The caller supplies the verified workspace
// identity. The draft contains no proposal, approval, or authoritative records.
export function openBuilderDraftStore({scope,committedPlanIds=[],storage}={}){
    const getStorage=()=>storage??globalThis.sessionStorage;
    return {
        read(){
            try{
                const raw=getStorage().getItem(PLAN_BUILDER_DRAFT_KEY);
                if(!raw||raw.length>maxLength)return null;
                const value=JSON.parse(raw);
                if(![1,2].includes(value?.version)||value.scope!==scope||!scope)return null;
                const draft=copyDraft(value.draft,value.version);
                if(draft?.applyingPlanId&&committedPlanIds.includes(draft.applyingPlanId))return null;
                return draft;
            }catch{return null;}
        },
        write(draft){
            try{
                if(!scope)return false;
                const target=getStorage();
                if(draft===null)target.removeItem(PLAN_BUILDER_DRAFT_KEY);
                else{
                    const valid=copyDraft(draft);
                    if(!valid)return false;
                    const raw=JSON.stringify({version:2,scope,draft:valid});
                    if(raw.length>maxLength)return false;
                    target.setItem(PLAN_BUILDER_DRAFT_KEY,raw);
                }
                return true;
            }catch{return false;}
        }
    };
}
