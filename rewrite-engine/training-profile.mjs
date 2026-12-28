import {fingerprint} from './plan-operations.mjs';
import {validIndependentExerciseMetadata} from './independent-exercise-definition.mjs';
const fail=reason=>({status:'training_profile_unresolved',reason});
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const time=x=>Number.isSafeInteger(x)&&x>0&&x<=8640000000000000;
const unit=x=>['lb','kg'].includes(x);
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const mass=x=>x&&Object.keys(x).length===2&&finite(x.value)&&x.value>0&&x.value<=10000&&unit(x.unit);
const iso=x=>{
    if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
    const d=new Date(x+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===x;
};
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
// Training experience is the athlete's own, set once (onboarding) and edited
// in the profile; program creation reads it instead of asking again.
const PROFILE_KEYS=['reference','birthDate','birthEstimated','bodyWeightOverride'];
// The most lifts one lifter can ban: a bound on the saved list, as the builder's own exclusions.
export const EXERCISE_BAN_LIMIT=100;
export const PROFILE_EXPERIENCE=Object.freeze(['novice','intermediate','advanced']);
const profile=x=>(fields(x,PROFILE_KEYS)||fields(x,[...PROFILE_KEYS,'experience'])&&PROFILE_EXPERIENCE.includes(x.experience))&&
    (x.reference===null||['male','female','unadjusted'].includes(x.reference))&&
    (x.birthDate===null||iso(x.birthDate))&&typeof x.birthEstimated==='boolean'&&
    (!x.birthEstimated||x.birthDate!==null)&&(x.bodyWeightOverride===null||mass(x.bodyWeightOverride));
const blank=()=>({reference:null,birthDate:null,birthEstimated:false,bodyWeightOverride:null});
const clone=x=>structuredClone(x);
const site=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x);
const dimension=u=>['cm','in'].includes(u)?'length':u==='percent'?'ratio':null;
const observation=x=>fields(x,['value','unit'])&&finite(x.value)&&x.value>0&&
    (dimension(x.unit)==='length'&&x.value<=(x.unit==='cm'?1000:1000/2.54)||x.unit==='percent'&&x.value<=100);
const compatible=(a,b)=>dimension(a)===dimension(b);
// Goal scope is the same exact physical identity used by verified performance.
const goalScope=s=>{
    if(typeof s!=='string'||s.length>1024)return false;
    try{const parts=JSON.parse(s);return Array.isArray(parts)&&parts.length===5&&parts.slice(0,4).every(key)&&unit(parts[4])&&JSON.stringify(parts)===s;}
    catch{return false;}
};
const goalLoad=x=>finite(x)&&x>0&&x<=10000;
// Personal exercise definitions are a durable, separately reviewed library.
// They are not executable catalog entries until a separate audited mapping
// establishes programming, equipment and loading provenance.
const customId=x=>typeof x==='string'&&/^custom:[A-Za-z0-9_.:-]{1,150}$/.test(x);
const customName=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=80&&!/[\u0000-\u001f\u007f]/.test(x);
const customNotes=x=>typeof x==='string'&&x.length<=2000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x);
const customDefinition=v=>customId(v?.exerciseId)&&customName(v.name)&&customNotes(v.notes)&&typeof v.archived==='boolean'&&(
    fields(v,['exerciseId','name','baseExerciseId','notes','archived'])&&key(v.baseExerciseId)&&!customId(v.baseExerciseId)||
    fields(v,['exerciseId','name','baseExerciseId','notes','archived','independentDefinition'])&&v.baseExerciseId===null&&validIndependentExerciseMetadata(v.independentDefinition));
// A daily check-in is the lifter's own report for one local date. It is an
// input to readiness advice only; it never changes a prescription.
const dateKey=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const score=x=>Number.isSafeInteger(x)&&x>=1&&x<=5;
const shortText=(x,n)=>typeof x==='string'&&x.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x);
const checkIn=v=>fields(v,['date','energy','sleep','soreness','note'])&&dateKey(v.date)&&
    score(v.energy)&&score(v.sleep)&&score(v.soreness)&&shortText(v.note,280);
// The lifter's focus note for one plan: their words, shown with the plan and
// carried into its next-block drafts. Empty text clears it.
const blockFocus=v=>fields(v,['planId','note'])&&key(v.planId)&&shortText(v.note,500)&&v.note===v.note.trim();
// Exercise setup cues are athlete-authored text, NOT gym stock or equipment
// calibration. Preserve original field keys, even if no longer recognized.
export const validExerciseSetupFields=rows=>Array.isArray(rows)&&rows.length<=32&&
    rows.every(f=>fields(f,['key','value'])&&key(f.key)&&f.key===f.key.trim()&&
        typeof f.value==='string'&&f.value.trim().length>0&&f.value.length<=4000)&&
    new Set(rows.map(f=>f.key)).size===rows.length;
// Incumbent goals were scalars keyed by exercise, converted together with
// the saved display unit. They have no machine or attachment provenance.
// Read only the immutable materialized archive, never incumbent localStorage.
export async function readArchivedExerciseGoals(workspace){
    const stage=workspace?.legacyLibraryStage,materialized=workspace?.legacyLibraryMaterialization;
    if(!stage||!materialized)return {status:'archived_exercise_goals_ready',goals:[]};
    try{
        if(materialized.stageFingerprint!==stage.integrityFingerprint||materialized.sourceFingerprint!==stage.inventory?.rawFingerprint||
            typeof stage.archive?.store!=='string'||await fingerprint(stage.archive)!==materialized.sourceFingerprint)
            return fail('ARCHIVED_GOAL_SOURCE_MISMATCH');
        const data=JSON.parse(stage.archive.store),source=data.goals;
        if(source===undefined||source===null)return {status:'archived_exercise_goals_ready',goals:[]};
        if(typeof source!=='object'||Array.isArray(source)||Object.keys(source).length>10000)return fail('ARCHIVED_GOAL_FORMAT_REQUIRES_REVIEW');
        const goals=Object.entries(source).filter(([id])=>key(id)).map(([exerciseId,raw])=>{
            const n=typeof raw==='number'?raw:typeof raw==='string'&&/^\d+(?:\.\d+)?$/.test(raw.trim())?Number(raw):null;
            return {exerciseId,targetLoad:goalLoad(n)?n:null,unit:unit(data.unit)?data.unit:null};
        }).sort((a,b)=>a.exerciseId.localeCompare(b.exerciseId));
        return {status:'archived_exercise_goals_ready',goals};
    }catch{return fail('ARCHIVED_GOAL_SOURCE_UNREADABLE');}
}
// A copy is a new scoped goal, not an imported performance record.
// Existing goals (including a deliberate removal) are never overwritten.
export function archivedGoalCopyValue(reference,scope,prior){
    if(prior||!reference||!goalScope(scope)||!goalLoad(reference.targetLoad)||!unit(reference.unit))return null;
    const [exerciseId,,,,unitId]=JSON.parse(scope);
    return exerciseId===reference.exerciseId&&unitId===reference.unit?{scope,targetLoad:reference.targetLoad}:null;
}
const lengthSites=new Set(['waist','chest','arms','thighs','hips','shoulders','calves','neck','left_arm','right_arm','left_thigh','right_thigh','left_calf','right_calf']);
const knownDimension=s=>s==='body_fat'?'ratio':lengthSites.has(s)?'length':null;
export function trainingProfileIndex(events=[]){
    if(!Array.isArray(events)||events.length>100000)return fail('INVALID_PROFILE_HISTORY');
    const ids=new Set(),measurements=new Map(),bodyMeasurements=new Map(),bodyScopes=new Map(),goals=new Map(),customExercises=new Map(),favorites=new Map(),bans=new Map(),setups=new Map(),noteLinks=new Map(),checkIns=new Map(),focus=new Map();let settings=blank(),previous=null,unitPreference=null,at=0;
    for(const e of events){
        if(!fields(e,['id','at','type','previousEventId','value'])||!key(e.id)||ids.has(e.id)||!time(e.at)||e.at<at)
            return fail('INVALID_PROFILE_EVENT');
        if(e.type==='profile'){
            if(e.previousEventId!==(previous?.id??null)||!profile(e.value)||
                e.value.birthDate!==null&&Date.parse(e.value.birthDate+'T00:00:00Z')>e.at)return fail('INVALID_PROFILE_SETTINGS');
            settings=clone(e.value);previous=e;
        }else if(e.type==='preferred_unit'){
            if(!fields(e.value,['unit'])||!unit(e.value.unit)||
                e.previousEventId!==(unitPreference?.id??null)||e.value.unit===unitPreference?.value.unit)
                return fail('INVALID_PREFERRED_UNIT_LINEAGE');
            unitPreference=e;
        }else if(e.type==='weigh_in'||e.type==='remove_weigh_in'){
            const v=e.value,prior=measurements.get(v?.measurementId);
            if(!key(v?.measurementId)||e.previousEventId!==(prior?.id??null)||
                prior?.type==='remove_weigh_in')return fail('INVALID_WEIGH_IN_LINEAGE');
            if(e.type==='weigh_in'){
                if(!fields(v,['measurementId','observedAt','mass'])||!time(v.observedAt)||v.observedAt>e.at||!mass(v.mass)||
                    prior&&prior.value.observedAt!==v.observedAt)
                    return fail('INVALID_WEIGH_IN');
            }else if(!fields(v,['measurementId'])||prior?.type!=='weigh_in')return fail('INVALID_WEIGH_IN_REMOVAL');
            measurements.set(v.measurementId,e);
        }else if(e.type==='body_measurement'||e.type==='remove_body_measurement'){
            const v=e.value,prior=bodyMeasurements.get(v?.measurementId);
            if(!key(v?.measurementId)||e.previousEventId!==(prior?.id??null)||prior?.type==='remove_body_measurement')
                return fail('INVALID_BODY_MEASUREMENT_LINEAGE');
            if(e.type==='body_measurement'){
                if(!fields(v,['measurementId','observedAt','site','measurement'])||!time(v.observedAt)||v.observedAt>e.at||
                    !site(v.site)||!observation(v.measurement)||prior&&(prior.value.site!==v.site||
                    prior.value.observedAt!==v.observedAt||!compatible(prior.value.measurement.unit,v.measurement.unit)))
                    return fail('INVALID_BODY_MEASUREMENT');
                const d=dimension(v.measurement.unit),expected=knownDimension(v.site)??bodyScopes.get(v.site);
                if(expected&&expected!==d)return fail('AMBIGUOUS_BODY_MEASUREMENT_SCOPE');
                bodyScopes.set(v.site,d);
            }else if(!fields(v,['measurementId'])||prior?.type!=='body_measurement')return fail('INVALID_BODY_MEASUREMENT_REMOVAL');
            bodyMeasurements.set(v.measurementId,e);
        }else if(e.type==='custom_exercise'){
            const v=e.value,prior=customExercises.get(v?.exerciseId);
            if(!customDefinition(v)||e.previousEventId!==(prior?.id??null)||!prior&&v.archived||
                prior&&(v.baseExerciseId!==prior.value.baseExerciseId||JSON.stringify(v.independentDefinition??null)!==JSON.stringify(prior.value.independentDefinition??null)))
                return fail('INVALID_CUSTOM_EXERCISE_LINEAGE');
            if(!v.archived&&[...customExercises.values()].some(x=>x.value.exerciseId!==v.exerciseId&&!x.value.archived&&
                x.value.name.toLowerCase()===v.name.toLowerCase()))
                return fail('DUPLICATE_CUSTOM_EXERCISE_NAME');
            customExercises.set(v.exerciseId,e);
        }else if(e.type==='legacy_note_link'){
            const v=e.value,prior=noteLinks.get(v?.sourceExerciseId),digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
            if(!fields(v,['sourceExerciseId','targetExerciseId','sourceFingerprint','referenceFingerprint'])||!key(v.sourceExerciseId)||
                !(v.targetExerciseId===null||key(v.targetExerciseId)&&v.targetExerciseId!==v.sourceExerciseId)||
                !digest(v.sourceFingerprint)||!digest(v.referenceFingerprint)||
                e.previousEventId!==(prior?.id??null)||v.targetExerciseId===(prior?.value.targetExerciseId??null)||
                prior&&(v.sourceFingerprint!==prior.value.sourceFingerprint||v.referenceFingerprint!==prior.value.referenceFingerprint))
                return fail('INVALID_LEGACY_NOTE_LINK');
            noteLinks.set(v.sourceExerciseId,e);
        }else if(e.type==='exercise_setup'){
            const v=e.value,prior=setups.get(v?.exerciseId);
            if(!fields(v,['exerciseId','fields'])||!key(v.exerciseId)||!validExerciseSetupFields(v.fields)||
                e.previousEventId!==(prior?.id??null)||JSON.stringify(v.fields)===JSON.stringify(prior?.value.fields??[])||
                customId(v.exerciseId)&&(!customExercises.has(v.exerciseId)||v.fields.length&&customExercises.get(v.exerciseId).value.archived))
                return fail('INVALID_EXERCISE_SETUP');
            setups.set(v.exerciseId,e);
        }else if(e.type==='exercise_favorite'){
            const v=e.value,prior=favorites.get(v?.exerciseId);
            if(!fields(v,['exerciseId','favorite'])||!key(v.exerciseId)||typeof v.favorite!=='boolean'||
                e.previousEventId!==(prior?.id??null)||v.favorite===(prior?.value.favorite??false)||
                customId(v.exerciseId)&&(!customExercises.has(v.exerciseId)||v.favorite&&customExercises.get(v.exerciseId).value.archived))
                return fail('INVALID_EXERCISE_FAVORITE');
            favorites.set(v.exerciseId,e);
        }else if(e.type==='exercise_ban'){
            // A lift the lifter never wants programmed (Haiden, Dec 27). Kept in
            // the profile so web and Android share one list: new programs leave
            // it out, and programs that still hold it say so.
            const v=e.value,prior=bans.get(v?.exerciseId);
            if(!fields(v,['exerciseId','banned'])||!key(v.exerciseId)||typeof v.banned!=='boolean'||
                e.previousEventId!==(prior?.id??null)||v.banned===(prior?.value.banned??false)||
                v.banned&&[...bans.values()].filter(x=>x.value.banned).length>=EXERCISE_BAN_LIMIT)
                return fail('INVALID_EXERCISE_BAN');
            bans.set(v.exerciseId,e);
        }else if(e.type==='exercise_goal'){
            const v=e.value,prior=goals.get(v?.scope);
            if(!fields(v,['scope','targetLoad'])||!goalScope(v.scope)||
                e.previousEventId!==(prior?.id??null)||
                (v.targetLoad===null?(!prior||prior.value.targetLoad===null):!goalLoad(v.targetLoad)))
                return fail('INVALID_EXERCISE_GOAL');
            goals.set(v.scope,e);
        }else if(e.type==='daily_checkin'){
            const v=e.value,prior=checkIns.get(v?.date);
            if(!checkIn(v)||e.previousEventId!==(prior?.id??null))return fail('INVALID_DAILY_CHECKIN');
            checkIns.set(v.date,e);
        }else if(e.type==='block_focus'){
            const v=e.value,prior=focus.get(v?.planId);
            if(!blockFocus(v)||e.previousEventId!==(prior?.id??null)||v.note===(prior?.value.note??''))return fail('INVALID_BLOCK_FOCUS');
            focus.set(v.planId,e);
        }else return fail('INVALID_PROFILE_EVENT_TYPE');
        ids.add(e.id);at=e.at;
    }
    const weights=[...measurements.values()].filter(e=>e.type==='weigh_in').map(e=>({...clone(e.value),eventId:e.id}));
    if(new Set(weights.map(e=>e.observedAt)).size!==weights.length)return fail('AMBIGUOUS_WEIGH_IN_TIME');
    weights.sort((a,b)=>a.observedAt-b.observedAt);
    const body=[...bodyMeasurements.values()].filter(e=>e.type==='body_measurement').map(e=>({...clone(e.value),eventId:e.id}));
    const scopes=new Map(),dates=new Set();
    for(const e of body){
        const d=dimension(e.measurement.unit),k=e.site+':'+e.observedAt;
        if(dates.has(k)||scopes.has(e.site)&&scopes.get(e.site)!==d)return fail('AMBIGUOUS_BODY_MEASUREMENT_SCOPE');
        dates.add(k);scopes.set(e.site,d);
    }
    body.sort((a,b)=>a.observedAt-b.observedAt||a.site.localeCompare(b.site));
    return {status:'training_profile_index_ready',settings,preferredUnit:unitPreference?.value.unit??'lb',preferredUnitEventId:unitPreference?.id??null,profileEventId:previous?.id??null,profileAt:previous?.at??null,weights,bodyMeasurements:body,bodyMeasurementDimensions:Object.fromEntries(bodyScopes),exerciseGoals:[...goals.values()].map(e=>({...clone(e.value),eventId:e.id})),customExercises:[...customExercises.values()].map(e=>({...clone(e.value),eventId:e.id})),exerciseFavorites:[...favorites.values()].map(e=>({...clone(e.value),eventId:e.id})),exerciseBans:[...bans.values()].map(e=>({...clone(e.value),eventId:e.id})),exerciseSetups:[...setups.values()].map(e=>({...clone(e.value),eventId:e.id})),legacyNoteLinks:[...noteLinks.values()].map(e=>({...clone(e.value),eventId:e.id})),
        dailyCheckIns:[...checkIns.values()].map(e=>({...clone(e.value),eventId:e.id,at:e.at})).sort((a,b)=>a.date.localeCompare(b.date)),
        blockFocus:[...focus.values()].filter(e=>e.value.note).map(e=>({...clone(e.value),eventId:e.id,at:e.at})),
        blockFocusEventIds:Object.fromEntries([...focus.values()].map(e=>[e.value.planId,e.id])),events:clone(events)};
}
function ageAt(birth,asOf){
    if(!birth)return null;
    const date=new Date(asOf),[y,m,d]=birth.split('-').map(Number);
    const a=date.getUTCFullYear()-y-(date.getUTCMonth()+1<m||date.getUTCMonth()+1===m&&date.getUTCDate()<d?1:0);
    return a>=13&&a<=120?a:null;
}
export function readTrainingProfile(workspace,asOf){
    const index=trainingProfileIndex(workspace?.profileEvents);
    if(index.status!=='training_profile_index_ready')return index;
    if(!time(asOf)||index.events.at(-1)?.at>asOf)return fail('EXACT_CURRENT_PROFILE_TIME_REQUIRED');
    const latest=index.weights.at(-1),settings=index.settings;
    // A new dated observation supersedes an older scalar override;
    // editing a backdated weigh-in must not replace the current setting.
    const useOverride=!!settings.bodyWeightOverride&&(!latest||latest.observedAt<=index.profileAt);
    const weight=useOverride?settings.bodyWeightOverride:latest?.mass??null;
    return {status:'training_profile_ready',workspaceRevision:workspace?.revision,settings,preferredUnit:index.preferredUnit,preferredUnitEventId:index.preferredUnitEventId,profileEventId:index.profileEventId,
        weights:index.weights,bodyMeasurements:index.bodyMeasurements,customExercises:index.customExercises,exerciseGoals:index.exerciseGoals,exerciseFavorites:index.exerciseFavorites,exerciseBans:index.exerciseBans,exerciseSetups:index.exerciseSetups,legacyNoteLinks:index.legacyNoteLinks,dailyCheckIns:index.dailyCheckIns,blockFocus:index.blockFocus,blockFocusEventIds:index.blockFocusEventIds,bodyWeight:weight,bodyWeightSource:useOverride?'explicit_profile_override':latest?'latest_weigh_in':null,
        age:ageAt(settings.birthDate,asOf),ageEstimated:settings.birthEstimated,asOf,mayAutoApply:false};
}
// A weigh-in is historical observed mass. A scalar profile value is not a
// dated observation, so it cannot serve as a retrospective measurement.
export function reviewHistoricalBodyWeight(workspace,{at,maximumAgeDays=7}={}){
    const index=trainingProfileIndex(workspace?.profileEvents);
    if(index.status!=='training_profile_index_ready')return index;
    if(!time(at)||!Number.isSafeInteger(maximumAgeDays)||maximumAgeDays<0||maximumAgeDays>30)
        return fail('EXACT_HISTORICAL_BODYWEIGHT_REQUEST_REQUIRED');
    const entry=index.weights.filter(e=>e.observedAt<=at).at(-1);
    if(!entry||at-entry.observedAt>maximumAgeDays*86400000)return fail('HISTORICAL_WEIGH_IN_NOT_AVAILABLE');
    return {status:'historical_bodyweight_ready',at,observedAt:entry.observedAt,
        measurementId:entry.measurementId,eventId:entry.eventId,bodyWeight:entry.mass,
        ageDays:(at-entry.observedAt)/86400000,interpolated:false,mayAutoApply:false};
}
export function projectBodyWeightTrend(workspace,{displayUnit}={}){
    const index=trainingProfileIndex(workspace?.profileEvents);
    if(index.status!=='training_profile_index_ready')return index;
    if(displayUnit===undefined)displayUnit=index.preferredUnit;
    if(!unit(displayUnit))return fail('INVALID_BODYWEIGHT_DISPLAY_UNIT');
    const convert=x=>x.unit===displayUnit?x.value:x.unit==='kg'?x.value/0.45359237:x.value*0.45359237;
    const rows=index.weights.map(e=>({measurementId:e.measurementId,observedAt:e.observedAt,value:convert(e.mass),unit:displayUnit}));
    if(!rows.length)return {status:'bodyweight_trend_ready',rows:[],weeks:[],summary:null};
    const last=rows.at(-1).observedAt,groups=new Map();
    for(const r of rows){const weekIndex=Math.floor((last-r.observedAt)/604800000),group=groups.get(weekIndex)??[];group.push(r.value);groups.set(weekIndex,group);}
    const weeks=[...groups].sort(([a],[b])=>a-b).map(([weekIndex,v])=>({weekIndex,average:v.reduce((n,x)=>n+x,0)/v.length,observations:v.length}));
    const newest=weeks[0],oldest=weeks.at(-1),span=oldest.weekIndex-newest.weekIndex,round=x=>Math.round(x*100)/100;
    return {status:'bodyweight_trend_ready',displayUnit,rows,weeks,summary:span?{currentWeekAvg:round(newest.average),
        priorWeekAvg:round(oldest.average),spanWeeks:span,changeAbs:round(newest.average-oldest.average),
        changePerWeek:round((newest.average-oldest.average)/span),pctPerWeek:round((newest.average-oldest.average)/span/oldest.average*100),
        weeksOfData:weeks.length}:null,missingWeeksNotInterpolated:true};
}
// A measurement trend compares only the same explicit site and dimension.
// Raw observations are retained; gaps are not interpolated or treated as zero.
export function projectBodyMeasurementTrend(workspace,{site:requestedSite,displayUnit='cm'}={}){
    const index=trainingProfileIndex(workspace?.profileEvents);
    if(index.status!=='training_profile_index_ready')return index;
    if(!site(requestedSite)||!dimension(displayUnit))return fail('INVALID_BODY_MEASUREMENT_TREND_REQUEST');
    const selected=index.bodyMeasurements.filter(x=>x.site===requestedSite);
    const expected=knownDimension(requestedSite)??(Object.hasOwn(index.bodyMeasurementDimensions,requestedSite)?index.bodyMeasurementDimensions[requestedSite]:null);
    if(expected&&expected!==dimension(displayUnit)||selected.some(x=>!compatible(x.measurement.unit,displayUnit)))return fail('BODY_MEASUREMENT_DIMENSION_MISMATCH');
    const rows=selected.map(({measurement,observedAt,measurementId,eventId})=>({measurementId,eventId,observedAt,
        value:measurement.unit===displayUnit?measurement.value:displayUnit==='cm'?measurement.value*2.54:measurement.value/2.54,unit:displayUnit}));
    const first=rows[0],last=rows.at(-1);
    return {status:'body_measurement_trend_ready',site:requestedSite,displayUnit,rows,
        summary:rows.length>1?{change:last.value-first.value,elapsedDays:(last.observedAt-first.observedAt)/86400000,
            firstObservedAt:first.observedAt,lastObservedAt:last.observedAt}:null,missingNotInterpolated:true};
}
export async function applyProfileEvent(workspace,request){
    try{
        const index=trainingProfileIndex(workspace?.profileEvents),e=request?.event;
        if(index.status!=='training_profile_index_ready')return index;
        if(!Number.isSafeInteger(workspace?.revision)||workspace.revision<0||workspace.revision>=Number.MAX_SAFE_INTEGER-1||
            !key(e?.id))return fail('INVALID_PROFILE_REQUEST');
        const existing=index.events.find(x=>x.id===e.id);
        if(existing)return await fingerprint(existing)===await fingerprint(e)?{status:'profile_already_applied',workspace}:fail('PROFILE_EVENT_ID_CONFLICT');
        if(e.id.startsWith('legacy-profile:'))return fail('RESERVED_LEGACY_PROFILE_EVENT_ID');
        if(request.expectedWorkspaceRevision!==workspace.revision)return fail('STALE_WORKSPACE');
        if(e.type==='block_focus'&&!(workspace.plans??[]).some(p=>p.id===e.value?.planId))return fail('BLOCK_FOCUS_PLAN_REQUIRED');
        if(e.type==='preferred_unit'&&workspace.activeWorkout)return fail('PREFERRED_UNIT_ACTIVE_WORKOUT_LOCK');
        if(e.type==='legacy_note_link'){
            if(workspace.activeWorkout)return fail('LEGACY_NOTE_LINK_ACTIVE_WORKOUT_LOCK');
            const v=e.value;
            if(!fields(v,['sourceExerciseId','targetExerciseId','sourceFingerprint','referenceFingerprint'])||!key(v.sourceExerciseId))return fail('INVALID_LEGACY_NOTE_LINK');
            const {readArchivedExerciseNotes}=await import('./training-notes.mjs');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const known=id=>EXERCISES.some(x=>x.id===id)||index.customExercises.some(x=>x.exerciseId===id);
            const targetKnown=id=>EXERCISES.some(x=>x.id===id)||index.customExercises.some(x=>x.exerciseId===id&&!x.archived);
            const source=await readArchivedExerciseNotes(workspace,v.sourceExerciseId);
            if(source.status!=='archived_exercise_notes_ready'||!source.reference||
                v.sourceFingerprint!==workspace.legacyLibraryMaterialization?.sourceFingerprint||
                v.referenceFingerprint!==await fingerprint(source.reference))return fail('LEGACY_NOTE_LINK_SOURCE_REQUIRED');
            if(v.targetExerciseId!==null&&(known(v.sourceExerciseId)||!targetKnown(v.targetExerciseId)))return fail('LEGACY_NOTE_LINK_IDENTITY_REQUIRED');
        }
        if(e.type==='exercise_setup'){
            // Metadata only; the active issuance, rows and receipts are not modified.
            if(!fields(e.value,['exerciseId','fields'])||!key(e.value.exerciseId)||!validExerciseSetupFields(e.value.fields))return fail('INVALID_EXERCISE_SETUP');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const definition=index.customExercises.find(x=>x.exerciseId===e.value.exerciseId);
            if(!EXERCISES.some(x=>x.id===e.value.exerciseId)&&(!definition||definition.archived&&e.value.fields.length))return fail('EXERCISE_SETUP_REFERENCE_REQUIRED');
        }
        if(e.type==='exercise_ban'){
            // Metadata only: no saved plan, workout or receipt changes.
            if(!fields(e.value,['exerciseId','banned'])||!key(e.value.exerciseId)||typeof e.value.banned!=='boolean')return fail('INVALID_EXERCISE_BAN');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            if(e.value.banned&&!EXERCISES.some(x=>x.id===e.value.exerciseId)&&!index.customExercises.some(x=>x.exerciseId===e.value.exerciseId))
                return fail('EXERCISE_BAN_REFERENCE_REQUIRED');
        }
        if(e.type==='exercise_favorite'){
            // Metadata only; the active issuance, rows and receipts are not modified.
            if(!fields(e.value,['exerciseId','favorite'])||!key(e.value.exerciseId)||typeof e.value.favorite!=='boolean')return fail('INVALID_EXERCISE_FAVORITE');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const definition=index.customExercises.find(x=>x.exerciseId===e.value.exerciseId);
            if(!EXERCISES.some(x=>x.id===e.value.exerciseId)&&(!definition||definition.archived&&e.value.favorite))return fail('EXERCISE_FAVORITE_REFERENCE_REQUIRED');
        }
        if(e.type==='custom_exercise'){
            if(!customDefinition(e.value))return fail('INVALID_CUSTOM_EXERCISE_LINEAGE');
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            const prior=index.customExercises.find(x=>x.exerciseId===e.value.exerciseId);
            // During a workout a new custom lift may be made, so it can be added to that
            // workout; editing or archiving one waits, since the workout holds its copy.
            if(workspace.activeWorkout&&(prior||JSON.stringify(workspace.activeWorkout).includes(JSON.stringify(e.value.exerciseId))))
                return fail('CUSTOM_EXERCISE_ACTIVE_WORKOUT_LOCK');
            if(!prior&&e.value.baseExerciseId!==null&&!EXERCISES.some(x=>x.id===e.value.baseExerciseId))return fail('CUSTOM_EXERCISE_REFERENCE_REQUIRED');
            if(!e.value.archived&&EXERCISES.some(x=>x.name.toLowerCase()===e.value.name.toLowerCase()))
                return fail('CUSTOM_EXERCISE_CANONICAL_NAME_CONFLICT');
            if(!prior&&[...(workspace.plans??[])].some(p=>[...(p.archivedBlocks??[]).flatMap(b=>b.weeks),...(p.weeks??[])].some(w=>
                w.sessions.some(s=>s.exercises.some(x=>x.exerciseId===e.value.exerciseId)))))
                return fail('CUSTOM_EXERCISE_ID_ALREADY_USED');
        }
        const next=[...index.events,clone(e)],review=trainingProfileIndex(next);
        if(review.status!=='training_profile_index_ready')return review;
        return {status:'profile_event_ready',workspace:{...clone(workspace),revision:workspace.revision+1,profileEvents:next}};
    }catch{return fail('PROFILE_EVENT_APPLICATION_FAILED');}
}
export async function commitProfileEvent(store,request){
    if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')return fail('PROFILE_STORE_REQUIRED');
    try{
        request=clone(request);const w=await store.read(),r=await applyProfileEvent(w,request);
        if(r.status!=='profile_event_ready')return r;
        if(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},r.workspace))return r;
        const retry=await applyProfileEvent(await store.read(),request);
        return retry.status==='profile_already_applied'?retry:fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch{return fail('PROFILE_PERSISTENCE_RESULT_UNKNOWN');}
}

// A saved benchmark uses the actual explicit profile, not a synthetic
// demographic default. The caller supplies the selected exercise scopes.
export function savedStrengthOptions(workspace,{asOf,selections={},equivalentScopes=[],displayUnit='lb'}={}){
    const view=readTrainingProfile(workspace,asOf);
    if(view.status!=='training_profile_ready')return view;
    if(!view.bodyWeight||view.settings.reference===null)return fail('STRENGTH_PROFILE_DETAILS_REQUIRED');
    if(view.settings.birthDate!==null&&view.age===null)return fail('STRENGTH_PROFILE_AGE_REVIEW_REQUIRED');
    return {status:'saved_strength_options_ready',options:{bodyWeight:clone(view.bodyWeight),
        reference:view.settings.reference,...(view.age!==null?{age:view.age}:{}),
        selections:clone(selections),equivalentScopes:clone(equivalentScopes),displayUnit},
        provenance:{profileEventId:view.profileEventId,bodyWeightSource:view.bodyWeightSource,ageEstimated:view.ageEstimated,asOf}};
}
