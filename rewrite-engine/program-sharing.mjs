import {AUTOMATIC_TOPOLOGIES,CUSTOM_DAY_INTENTS} from './automatic-topologies.mjs';
import {convertLegacySharedWeek} from './legacy-program-share.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible,displayName} from './catalog-contract.mjs';
import {validStrengthCurve} from './strength-intensity-curve.mjs';
import {compilePercentagePrescription,validPercentagePrescription} from './percentage-prescription.mjs';
import {compileTechnique} from './technique-policy.mjs';
import {validStrengthScheme} from './strength-scheme.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {compilePairSchedule,normalizePairs,validateCatalogPairs} from './pair-policy.mjs';
import {initializeCalendar,validateCalendar} from './training-calendar.mjs';
import {validatePlanHistory} from './continuous-history.mjs';

const policy='pursuit-shared-week-v1';
const prefix='PI3-';
const maxBytes=100000;
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const fail=(reason,detail=null)=>({status:'program_share_unresolved',reason,detail});
const fields=(v,required,optional=[])=>v&&typeof v==='object'&&!Array.isArray(v)&&
    required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k)||optional.includes(k));
const phases=['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification','maintenance'];
const portableIntents=new Set([...CUSTOM_DAY_INTENTS,...Object.values(AUTOMATIC_TOPOLOGIES).flatMap(counts=>Object.values(counts).flat())]);
const roles=['primary_strength','secondary_strength','hypertrophy_compound','hypertrophy_isolation'];
const methods=['double','dynamic','linear','ladder','e1rm'];
export const WRITTEN_REPS=30;
const encoder=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true});
const bytesToBase64=bytes=>{
    let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
};
const fromBase64=s=>{
    if(!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)return null;
    const decoded=atob(s.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(s.length/4)*4,'='));
    return Uint8Array.from(decoded,x=>x.charCodeAt(0));
};
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const allowedPrescription=(p,special=false)=>p&&roles.includes(p.role)&&(methods.includes(p.progressionMethod)||special&&p.progressionMethod==='percentage'&&p.percentageProtocol)&&
    (special||!p.advancedTechnique&&!p.techniqueContext)&&(special||!p.percentageProtocol)&&!p.legacyPercentageReference&&(special||!p.strengthScheme&&!p.straightCurve)&&
    !p.manualEffort&&!p.manualRirRange&&!p.legacyEffortProfile&&(p.progressionSelection?.source!=='manual'||special&&p.percentageProtocol&&p.progressionSelection.reason==='AUTHORED_PERCENTAGE_PROTOCOL')&&!p.temporaryLoad&&!p.interruptionReturn&&p.owner!=='manual'&&
    !Object.values(p.ownership??{}).includes('user')&&
    !p.authoredTargets&&!p.amrap&&!p.failure;
const specializedPhases=['strength_accumulation','intensification','peak'];
function portableStrength(e,phase,context){
    const scheme=e.strengthScheme,curve=e.straightCurve;
    if(Object.hasOwn(e,'strengthScheme')&&!scheme||Object.hasOwn(e,'straightCurve')&&!curve)return false;
    if(!scheme&&!curve)return true;
    if(!context||!specializedPhases.includes(phase)||e.loadingMode!=='external_load'||e.repFlex||
        scheme&&curve||!e.role.endsWith('_strength'))return false;
    const c=curve??scheme?.curve;
    if(c&&(!validStrengthCurve(c,phase)||c.blockId!==context.blockId||c.week!==context.week||c.weeks!==context.weeks))
        return false;
    if(scheme){
        if(e.role!=='primary_strength'||!validStrengthScheme(scheme)||scheme.phase!==phase||scheme.sets!==e.sets||
            !fields(scheme,['policyVersion','kind','phase','sets','rows'],['curve'])||
            scheme.rows.some(r=>!fields(r,['position','kind','reps','rir','loadPermille'])))return false;
    }else if(e.role!=='primary_strength'&&(e.role!=='secondary_strength'||!c.exposure||c.exposure==='heavy'))return false;
    return true;
}
const techniqueSources=['automatic','manual','authored'];
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function portableTechnique(e,phase,ex){
    const t=e.technique;
    if(!fields(t,['type','source'])||!techniqueSources.includes(t.source)||e.sets<2||e.rir>2||
        e.loadingMode!=='external_load'||!['double','dynamic','linear'].includes(e.method)||
        e.repFlex||e.strengthScheme||e.straightCurve)return null;
    const compiled=compileTechnique(ex,e.role,phase,'intermediate',t.type);
    return compiled.status==='technique_compiled'?compiled.proposal:null;
}
// Serialize only a canonical loading-table descriptor. The actual training
// max and all previous basis revisions remain entirely local to the athlete.
function portablePercentage(e,phase,context,ex){
    const d=e.percentage;
    if(!context||!fields(d,['scheme','tier'],['dayType','stage'])||e.method!=='percentage'||
        e.loadingMode!=='external_load'||!ex?.flags?.barbell||e.repFlex||e.technique||e.strengthScheme||e.straightCurve||
        (d.tier==='t2'?e.role!=='secondary_strength':e.role!=='primary_strength'))return null;
    const p=compilePercentagePrescription({...d,phase,...context});
    if(!p||p.rows.length!==e.sets||p.rows.some(r=>r.reps<ex.practicalReps[0]||r.reps>ex.practicalReps[1])||
        !equal(e.reps,[Math.min(...p.rows.map(r=>r.reps)),Math.max(...p.rows.map(r=>r.reps))])||
        e.rir!==Math.min(...p.rows.map(r=>r.rir)))return null;
    return p;
}
function validatePayload(payload,catalog,context=null){
    if(!fields(payload,['format','title','phase','sessions'])||payload.format!==policy||
        typeof payload.title!=='string'||!payload.title.trim()||payload.title.length>120||
        !(phases.includes(payload.phase)||context&&['peak','recovery'].includes(payload.phase))||!Array.isArray(payload.sessions)||!int(payload.sessions.length,1,7))return fail('INVALID_SHARED_WEEK');
    const map=new Map(catalog.map(ex=>[ex.id,ex]));
    for(const [di,day] of payload.sessions.entries()){
        if(!fields(day,['exercises','groups'],['label','intent'])||day.intent!==undefined&&!portableIntents.has(day.intent)||day.label!==undefined&&(typeof day.label!=='string'||day.label.length>40)||!Array.isArray(day.exercises)||!int(day.exercises.length,1,30)||
            !Array.isArray(day.groups)||day.groups.length>15)return fail('INVALID_SHARED_DAY',di+1);
        for(const [i,e] of day.exercises.entries()){
            if(!fields(e,['exerciseId','sets','role','reps','rir','restSeconds','activeSeconds','setupSeconds','method','loadingMode'],(context?['repFlex','strengthScheme','straightCurve','technique','percentage']:['repFlex']))||
                !key(e.exerciseId)||!roles.includes(e.role)||!(methods.includes(e.method)||context&&e.method==='percentage')||
                !['external_load','bodyweight'].includes(e.loadingMode)||e.loadingMode==='bodyweight'&&e.method!=='ladder'||
                !int(e.activeSeconds,1,600)||!int(e.setupSeconds,0,3600)||!int(e.restSeconds,0,900)||
                (e.method!=='percentage'&&!validProgressionContext({phase:payload.phase,method:e.method,sets:e.sets,reps:e.reps,rir:e.rir,...(e.repFlex?{repFlex:e.repFlex}:{}),...(e.straightCurve?{straightCurve:e.straightCurve}:{})}))||!portableStrength(e,payload.phase,context))
                return fail('INVALID_SHARED_PRESCRIPTION',{day:di+1,exercise:i+1});
            const ex=map.get(e.exerciseId);
            if(!ex)return fail('SHARED_EXERCISE_MAPPING_REQUIRED',e.exerciseId);
            if((e.method==='percentage'||Object.hasOwn(e,'percentage'))&&!portablePercentage(e,payload.phase,context,ex))return fail('SHARED_PERCENTAGE_REVIEW_REQUIRED',e.exerciseId);
            if(Object.hasOwn(e,'technique')&&!portableTechnique(e,payload.phase,ex))return fail('SHARED_TECHNIQUE_REVIEW_REQUIRED',e.exerciseId);
            // The catalog's rep range guides what the engine picks. Someone who
            // wrote their own program decides for themselves.
            if(!Array.isArray(ex.practicalReps)||e.reps[1]>Math.max(WRITTEN_REPS,ex.practicalReps[1])||
                e.repFlex&&(e.repFlex.min<ex.practicalReps[0]||e.repFlex.max>ex.practicalReps[1]||
                    !fields(e.repFlex,['policyVersion','min','max']))||
                e.role.endsWith('_strength')&&!ex.flags?.compound||
                e.loadingMode==='bodyweight'&&!ex.flags?.bodyweight||
                e.method==='e1rm'&&(e.reps[1]>8||e.rir>4)||
                e.strengthScheme?.rows.some(r=>r.reps[0]<ex.practicalReps[0]||r.reps[1]>ex.practicalReps[1]))
                return fail('SHARED_PRESCRIPTION_CATALOG_REVIEW_REQUIRED',e.exerciseId);
        }
        if(context&&payload.phase==='recovery'&&day.exercises.some(e=>e.rir<4||e.strengthScheme||e.straightCurve))
            return fail('SHARED_RECOVERY_EFFORT_REVIEW_REQUIRED',di+1);
        const used=new Set();
        for(const g of day.groups){
            if(!fields(g,['kind','indices'],['transitionSeconds'])||!['ordered_sequence','superset'].includes(g.kind)||
                !Array.isArray(g.indices)||g.indices.length!==2||!int(g.indices[0],0,day.exercises.length-2)||
                g.indices[1]!==g.indices[0]+1||g.indices.some(i=>used.has(i))||
                // Sequential groups have ordinary independent working rows, including
                // a deliberately authored single set or strength visit. Only alternating
                // supersets impose the isolation/equal-round timing restrictions.
                g.indices.some(i=>day.exercises[i].percentage||g.kind==='superset'&&day.exercises[i].technique||
                    (g.kind==='superset'&&(day.exercises[i].sets<2||day.exercises[i].role.endsWith('_strength'))))||
                (g.kind==='superset'?!int(g.transitionSeconds,5,120):g.transitionSeconds!==undefined))
                return fail('SHARED_GROUP_REVIEW_REQUIRED',di+1);
            g.indices.forEach(i=>used.add(i));
        }
    }
    return {status:'shared_payload_ready'};
}
export async function exportSharedWeek(plan,weekId,title='Shared program'){
    return projectSharedWeek(plan,weekId,title,null);
}
async function projectSharedWeek(plan,weekId,title,context){
    try{
        if(!validatePlanHistory(plan)||!key(weekId))return fail('INVALID_SHARE_SOURCE');
        const week=plan.weeks.find(w=>w.id===weekId);
        if(!week||!(phases.includes(week.phase)||context&&['peak','recovery'].includes(week.phase))||week.accessoryRecoverySlotIds?.length)
            return fail('SPECIALIZED_SHARED_WEEK_REVIEW_REQUIRED');
        const sessions=[];
        for(const session of week.sessions){
            if(!Array.isArray(session.exercises)||!session.exercises.length)return fail('EMPTY_SHARED_DAY');
            const exercises=[],groups=[],indices=new Map();
            for(const [i,e] of session.exercises.entries()){
                const p=e.prescription;
                if(!allowedPrescription(p,!!context))return fail('SPECIALIZED_SHARED_PRESCRIPTION_REVIEW_REQUIRED',e.exerciseId);
                indices.set(e.slotId,i);
                exercises.push({exerciseId:e.exerciseId,sets:e.sets,role:p.role,reps:[...p.reps],rir:p.rir,
                    restSeconds:p.restSeconds,activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds,
                    method:p.progressionMethod,loadingMode:p.loadingMode??'external_load',...(p.repFlex?{repFlex:structuredClone(p.repFlex)}:{})});
                if(context&&p.percentageProtocol){
                    const original=p.percentageProtocol,ex=EXERCISES.find(x=>x.id===e.exerciseId);
                    const descriptor={scheme:original.scheme,tier:original.tier,
                        ...(original.dayType!==undefined?{dayType:original.dayType}:{}),
                        ...(original.stage!==undefined?{stage:original.stage}:{})};
                    if(!validPercentagePrescription(original)||p.progressionSelection?.reason!=='AUTHORED_PERCENTAGE_PROTOCOL'||
                        !equal(portablePercentage({...exercises.at(-1),percentage:descriptor},week.phase,{...context,blockId:week.blockId},ex),original))
                        return fail('SPECIALIZED_SHARED_PERCENTAGE_REVIEW_REQUIRED',e.exerciseId);
                    exercises.at(-1).percentage=descriptor;
                }
                if(context&&(p.advancedTechnique||p.techniqueContext)){
                    const tc=p.techniqueContext,ex=EXERCISES.find(x=>x.id===e.exerciseId);
                    if(!tc||!p.advancedTechnique||!techniqueSources.includes(tc.source)||tc.phase!==week.phase||
                        !['intermediate','advanced'].includes(tc.experience))
                        return fail('SPECIALIZED_SHARED_TECHNIQUE_REVIEW_REQUIRED',e.exerciseId);
                    const descriptor={type:p.advancedTechnique.type,source:tc.source};
                    const expected=portableTechnique({...exercises.at(-1),technique:descriptor},week.phase,ex);
                    if(!expected||!equal(expected,p.advancedTechnique))
                        return fail('SPECIALIZED_SHARED_TECHNIQUE_REVIEW_REQUIRED',e.exerciseId);
                    exercises.at(-1).technique=descriptor;
                }
                if(context&&(p.strengthScheme||p.straightCurve)){
                    const original={...context,blockId:week.blockId};
                    const candidate={...exercises.at(-1),...(p.strengthScheme?{strengthScheme:p.strengthScheme}:{}),
                        ...(p.straightCurve?{straightCurve:p.straightCurve}:{})};
                    if(!portableStrength(candidate,week.phase,original))
                        return fail('SPECIALIZED_SHARED_STRENGTH_REVIEW_REQUIRED',e.exerciseId);
                    if(p.strengthScheme){
                        const scheme=structuredClone(p.strengthScheme);
                        if(scheme.curve)scheme.curve.blockId=context.blockId;
                        exercises.at(-1).strengthScheme=scheme;
                    }
                    if(p.straightCurve)exercises.at(-1).straightCurve={...p.straightCurve,blockId:context.blockId};
                }
            }
            for(const g of session.executionGroups??[]){
                if(g.optionIds?.some(id=>!indices.has(id)))return fail('SHARED_GROUP_REVIEW_REQUIRED',session.dayId);
                const positions=g.optionIds.map(id=>indices.get(id));
                if(g.kind==='superset'){
                    const [a,b]=positions.map(i=>exercises[i]);
                    const schedule=a&&b&&a.sets===b.sets?compilePairSchedule(a,b,a.sets,g.schedule?.transitionSeconds):null;
                    if(!schedule||schedule.savedSeconds<=0||Object.entries(schedule).some(([k,v])=>g.schedule?.[k]!==v))
                        return fail('SHARED_GROUP_REVIEW_REQUIRED',session.dayId);
                }else if(g.schedule!=null)return fail('SHARED_GROUP_REVIEW_REQUIRED',session.dayId);
                groups.push({kind:g.kind,indices:positions,
                    ...(g.kind==='superset'?{transitionSeconds:g.schedule?.transitionSeconds}:{})});
            }
            sessions.push({...(typeof session.label==='string'?{label:session.label}:{}),...(portableIntents.has(session.intent)?{intent:session.intent}:{}),exercises,groups});
        }
        const payload={format:policy,title,phase:week.phase,sessions};
        const checked=validatePayload(payload,EXERCISES,context);if(checked.status!=='shared_payload_ready')return checked;
        if(context)return {status:'program_share_ready',payload};
        const bytes=encoder.encode(JSON.stringify(payload));if(bytes.length>maxBytes)return fail('SHARED_WEEK_TOO_LARGE');
        const hash=await digest(bytes),code=prefix+bytesToBase64(bytes)+'.'+hash;
        const text=[title,'Week '+week.absoluteWeek+' · '+week.phase.replaceAll('_',' ')+' — saved week snapshot',
            ...sessions.flatMap((d,i)=>['',d.label||'Day '+(i+1),...d.exercises.map(e=>
                displayName(EXERCISES.find(x=>x.id===e.exerciseId))+' — '+e.sets+' × '+e.reps.join('–')+' @ '+e.rir+' RIR · '+e.restSeconds+'s rest'+
                ' · '+({double:'Double progression',dynamic:'Dynamic progression',linear:'Linear progression',ladder:'Rep ladder',e1rm:'Estimated 1RM progression'}[e.method])+
                (e.loadingMode==='bodyweight'?' · Bodyweight':'')+
                (e.repFlex?' · Flexible reps '+e.repFlex.min+'–'+e.repFlex.max:'')),
                ...d.groups.map(g=>(g.kind==='superset'?'Superset':'Ordered sequence')+' · exercises '+g.indices.map(i=>i+1).join(' → ')+
                    (g.kind==='superset'?' · '+g.transitionSeconds+'s transition':''))])].join('\n');
        return {status:'program_share_ready',code,text,payload,sourceFingerprint:hash,
            includesActualHistory:false,includesGymIdentity:false,includesTrainingMax:false,mayAutoApply:false};
    }catch{return fail('SHARE_EXPORT_FAILED');}
}
export async function decodeSharedWeek(code){
    try{
        if(typeof code!=='string'||code.length>Math.ceil(maxBytes*4/3)+100||!code.startsWith(prefix))
            return fail('UNSUPPORTED_OR_INVALID_SHARE_FORMAT');
        const [encoded,hash,...extra]=code.slice(prefix.length).split('.');
        if(extra.length||!/^[a-f0-9]{64}$/.test(hash??''))return fail('INVALID_SHARE_CHECKSUM');
        const bytes=fromBase64(encoded);
        if(!bytes||bytes.length>maxBytes||bytesToBase64(bytes)!==encoded||await digest(bytes)!==hash)
            return fail('SHARE_CHECKSUM_MISMATCH');
        const payload=JSON.parse(decoder.decode(bytes)),checked=validatePayload(payload,EXERCISES);
        if(checked.status!=='shared_payload_ready')return checked;
        return {status:'shared_week_decoded',payload,sourceFingerprint:hash,mayAutoApply:false};
    }catch{return fail('SHARE_DECODE_FAILED');}
}
export async function compileSharedProgramImport(request){
    return compileSharedWeekPayload(request,null);
}
function unavailableSharedExercises(weeks,request){
    const equipment=new Set(request.equipment),catalog=new Map(EXERCISES.map(e=>[e.id,e])),missing=new Map();
    for(const [wi,week] of weeks.entries())for(const [di,day] of week.sessions.entries())for(const [ei,e] of day.exercises.entries()){
        if(catalogExerciseEligible(catalog.get(e.exerciseId),equipment,request.allowBodyweight,new Set()))continue;
        if(!missing.has(e.exerciseId))missing.set(e.exerciseId,[]);
        missing.get(e.exerciseId).push({week:wi+1,day:di+1,exercise:ei+1});
    }
    return [...missing].map(([exerciseId,occurrences])=>({exerciseId,occurrences}));
}
const unavailableResult=unavailable=>({...fail('SHARED_EXERCISE_UNAVAILABLE',unavailable[0].exerciseId),
    unavailableExerciseIds:unavailable.map(e=>e.exerciseId),unavailableExercises:unavailable});
async function compileSharedWeekPayload(request,internal){
    try{
        if(typeof request?.newPlanId!=='string'||! /^[A-Za-z0-9_.:-]{1,48}$/.test(request.newPlanId)||!key(request.targetPolicyVersion)||
            !int(request.repeatWeeks,1,16)||!Array.isArray(request.equipment)||
            request.equipment.some(x=>!key(x))||new Set(request.equipment).size!==request.equipment.length||
            typeof request.allowBodyweight!=='boolean'||typeof request.allowSupersets!=='boolean'||
            typeof request.includeWarmups!=='boolean'||
            !int(request.maximumSessionSeconds,300,14400))
            return fail('EXPLICIT_SHARED_IMPORT_PREFERENCES_REQUIRED');
        const legacy=typeof request.code==='string'&&/^\s*PI2-/i.test(request.code);
        const decoded=internal?{status:'shared_week_decoded',payload:internal.payload,sourceFingerprint:internal.sourceFingerprint}:legacy?await convertLegacySharedWeek(request.code,{phase:request.legacyPhase,resolutions:request.legacyResolutions}):await decodeSharedWeek(request.code);
        if(decoded.status!=='shared_week_decoded')return decoded;
        const checked=validatePayload(decoded.payload,EXERCISES,internal?.context??null);if(checked.status!=='shared_payload_ready')return checked;
        const payload=decoded.payload,catalog=new Map(EXERCISES.map(ex=>[ex.id,ex]));
        const equipment=new Set(request.equipment),sessions=[],summary=[];
        const unavailable=unavailableSharedExercises([payload],request);
        if(unavailable.length)return unavailableResult(unavailable);
        for(const [i,d] of payload.sessions.entries()){
            const dayId='day-'+(i+1),exercises=[],visits=[],pairs=[];
            for(const [j,e] of d.exercises.entries()){
                const def=catalog.get(e.exerciseId);
                if(!catalogExerciseEligible(def,equipment,request.allowBodyweight,new Set()))
                    return fail('SHARED_EXERCISE_UNAVAILABLE',e.exerciseId);
                let percentage=null;
                if(e.percentage){
                    if(request.allowPercentageProtocols!==true)return fail('EXPLICIT_RECIPIENT_PERCENTAGE_CONSENT_REQUIRED',e.exerciseId);
                    percentage=portablePercentage(e,payload.phase,internal?.context,def);
                    if(!percentage)return fail('SHARED_PERCENTAGE_REVIEW_REQUIRED',e.exerciseId);
                }
                let technique=null;
                if(e.technique){
                    if(request.allowAdvancedTechniques!==true||!['intermediate','advanced'].includes(request.techniqueExperience))
                        return fail('EXPLICIT_RECIPIENT_TECHNIQUE_CONSENT_REQUIRED',e.exerciseId);
                    const reviewed=compileTechnique(def,e.role,payload.phase,request.techniqueExperience,e.technique.type);
                    if(reviewed.status!=='technique_compiled')return fail(reviewed.reason,e.exerciseId);
                    technique=reviewed.proposal;
                }
                const slotId=request.newPlanId+':'+dayId+':slot-'+(j+1),prescription={role:e.role,reps:[...e.reps],rir:e.rir,
                    restSeconds:e.restSeconds,progressionMethod:e.method,loadingMode:e.loadingMode,
                    ...(e.repFlex?{repFlex:structuredClone(e.repFlex)}:{}),
                    ...(e.strengthScheme?{strengthScheme:structuredClone(e.strengthScheme)}:{}),
                    ...(e.straightCurve?{straightCurve:structuredClone(e.straightCurve)}:{}),
                    ...(percentage?{percentageProtocol:percentage,progressionSelection:{status:'method_selected',method:'percentage',source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'}}:{}),
                    ...(technique?{advancedTechnique:technique,techniqueContext:{source:e.technique.source,
                        phase:payload.phase,experience:request.techniqueExperience}}:{}),
                    loadStatus:'calibration_or_verified_history_required',policyVersion:'shared-prescription-v1'};
                exercises.push({slotId,exerciseId:e.exerciseId,sets:e.sets,activeSeconds:e.activeSeconds,
                    setupSeconds:e.setupSeconds,protected:true,prescription});
                visits.push({id:slotId,dayId,exerciseId:e.exerciseId,requiredSets:e.sets,maximumSets:e.sets,
                    activeSeconds:e.activeSeconds,restSeconds:e.restSeconds,barbell:def.flags.barbell,role:e.role,
                    ...(technique?{techniqueType:technique.type,extensionSeconds:technique.extraSeconds}:{})});
            }
            for(const [j,g] of d.groups.entries())pairs.push({id:request.newPlanId+':'+dayId+':group-'+(j+1),kind:g.kind,
                optionIds:g.indices.map(k=>exercises[k].slotId),...(g.kind==='superset'?{transitionSeconds:g.transitionSeconds}:{})});
            const compatible=validateCatalogPairs({pairs,allowSupersets:request.allowSupersets},visits,catalog);
            if(compatible.status!=='pairs_ready')return fail(compatible.reason);
            const normalized=normalizePairs(pairs,visits);if(normalized.status!=='pairs_ready')return fail(normalized.reason);
            const groups=normalized.pairs;
            const setup=e=>request.includeWarmups&&e.prescription.role==='primary_strength'?
                Math.max(e.setupSeconds,45+3*e.activeSeconds+270):request.includeWarmups&&e.prescription.role==='secondary_strength'?
                Math.max(e.setupSeconds,45+2*e.activeSeconds+150):e.setupSeconds;
            const estimatedSeconds=exercises.reduce((n,e)=>n+setup(e)+e.sets*e.activeSeconds+
                Math.max(0,e.sets-1)*e.prescription.restSeconds+(e.prescription.advancedTechnique?.extraSeconds??0),420)-groups.reduce((n,g)=>n+(g.schedule?.savedSeconds??0),0);
            if(estimatedSeconds>request.maximumSessionSeconds)return fail('SHARED_SESSION_EXCEEDS_REVIEWED_TIME',dayId);
            sessions.push({dayId,...(d.label!==undefined?{label:d.label}:{}),...(d.intent!==undefined?{intent:d.intent}:{}),exercises,...(groups.length?{executionGroups:groups}:{})});
            summary.push({dayId,workingSets:exercises.reduce((n,e)=>n+e.sets,0),estimatedSeconds,
                conservativeWarmupReserve:true,overheadSeconds:420,actualDurationMayVary:true,
                extensionSeconds:exercises.reduce((n,e)=>n+(e.prescription.advancedTechnique?.extraSeconds??0),0)});
        }
        const plan={id:request.newPlanId,revision:1,policyVersion:request.targetPolicyVersion,kind:'program',name:payload.title,
            preferences:{equipment:[...request.equipment],allowBodyweight:request.allowBodyweight,allowSupersets:request.allowSupersets,
                includeWarmups:request.includeWarmups,maximumSessionSeconds:request.maximumSessionSeconds},
            sharedImport:{policyVersion:policy,sourceFingerprint:decoded.sourceFingerprint,repeatWeeks:request.repeatWeeks,
                independentLoadCalibrationRequired:true,originalHistoryNotImported:true,
                ...(decoded.legacySource?{legacySource:structuredClone(decoded.legacySource)}:{})},
            weeks:Array.from({length:request.repeatWeeks},(_,i)=>({id:request.newPlanId+':week:'+(i+1),absoluteWeek:i+1,
                weekInBlock:i+1,blockId:'shared-week',phase:payload.phase,status:'planned',
                protectedSlotIds:sessions.flatMap(s=>s.exercises.map(e=>e.slotId)),sessions:structuredClone(sessions)}))};
        const calendar=initializeCalendar(plan,request.calendar??{});
        if(calendar.status!=='calendar_ready')return fail('SHARED_CALENDAR_REVIEW_REQUIRED',calendar.reason);
        plan.calendar=calendar.calendar;
        if(!validatePlanHistory(plan)||!validateCalendar(plan))return fail('SHARED_PLAN_CONTRACT_INVALID');
        return {status:'shared_program_compiled',plan,summary,sourceFingerprint:decoded.sourceFingerprint,mayAutoApply:false};
    }catch{return fail('SHARED_IMPORT_COMPILE_FAILED');}
}


// PI4 is a bounded, fixed-plan snapshot: every week is exported separately,
// with anonymous stable day/slot references and block boundaries. No source
// IDs, loads, dates, history, gym registry, or adaptive state cross the wire.
const cyclePolicy='pursuit-shared-cycle-v1',cyclePrefix='PI4-',cycleMaxBytes=1000000;
const specializedPolicy='pursuit-shared-cycle-v2',specializedPrefix='PI5-';
const ordinaryKind=k=>['program','cycle'].includes(k);
function validateCyclePayload(payload){
    if(!fields(payload,['format','title','kind','weeks'])||![cyclePolicy,specializedPolicy].includes(payload.format)||
        !ordinaryKind(payload.kind)||typeof payload.title!=='string'||!payload.title.trim()||payload.title.length>120||
        !Array.isArray(payload.weeks)||!int(payload.weeks.length,1,104))return fail('INVALID_SHARED_CYCLE');
    const special=payload.format===specializedPolicy;
    const blockLengths=new Map();for(const w of payload.weeks)blockLengths.set(w?.block,(blockLengths.get(w?.block)??0)+1);
    const days=new Set(),slots=new Map();
    let priorBlock=0,priorPhase=null,inBlock=0;
    const lastSlotPhase=new Map(),protocolSlots=new Map(),priorProtocolSlots=new Set();
    for(const [i,w] of payload.weeks.entries()){
        if(!fields(w,['block','weekInBlock','phase','days','week'])||
            !int(w.block,1,104)||!int(w.weekInBlock,1,104)||
            w.block!==priorBlock&&w.block!==priorBlock+1||
            w.block===priorBlock&&(w.phase!==priorPhase||w.weekInBlock!==inBlock+1)||
            w.block!==priorBlock&&w.weekInBlock!==1||
            w.phase!==w.week?.phase||w.week?.title!==payload.title)
            return fail('INVALID_SHARED_BLOCK_SEQUENCE',i+1);
        if(special&&priorPhase==='peak'&&!['peak','recovery'].includes(w.phase))
            return fail('SHARED_POST_PEAK_RESTORATION_REVIEW_REQUIRED',i+1);
        priorBlock=w.block;priorPhase=w.phase;inBlock=w.weekInBlock;
        const context=special?{blockId:'shared-block-'+w.block,week:w.weekInBlock,weeks:blockLengths.get(w.block)}:null;
        const checked=validatePayload(w.week,EXERCISES,context);
        if(checked.status!=='shared_payload_ready')return checked;
        if(!Array.isArray(w.days)||w.days.length!==w.week.sessions.length)
            return fail('INVALID_SHARED_CYCLE_DAY_REFERENCES',i+1);
        const usedDays=new Set(),usedSlots=new Set();
        for(const [di,d] of w.days.entries()){
            if(!fields(d,['ref','slots'])||!int(d.ref,1,728)||usedDays.has(d.ref)||
                !days.has(d.ref)&&d.ref!==days.size+1||
                !Array.isArray(d.slots)||d.slots.length!==w.week.sessions[di].exercises.length)
                return fail('INVALID_SHARED_CYCLE_DAY_REFERENCES',i+1);
            usedDays.add(d.ref);days.add(d.ref);
            for(const [si,ref] of d.slots.entries()){
                const ex=w.week.sessions[di].exercises[si],identity=JSON.stringify([d.ref,ex.exerciseId,ex.loadingMode]);
                if(!int(ref,1,21840)||usedSlots.has(ref)||
                    !slots.has(ref)&&ref!==slots.size+1||slots.has(ref)&&slots.get(ref)!==identity)
                    return fail('SHARED_CYCLE_SLOT_LINEAGE_REVIEW_REQUIRED',{week:i+1,day:di+1,slot:si+1});
                if(special&&w.phase==='recovery'&&lastSlotPhase.get(ref)?.index!==i-1)
                    return fail('SHARED_RECOVERY_REQUIRES_PREDECESSOR',{week:i+1,day:di+1,slot:si+1});
                const curve=ex.straightCurve??ex.strengthScheme?.curve;
                if(special&&curve?.stage==='taper'&&(lastSlotPhase.get(ref)?.block!==w.block||
                    lastSlotPhase.get(ref)?.index!==i-1||lastSlotPhase.get(ref)?.stage==='taper'))
                    return fail('SHARED_TAPER_REQUIRES_PRODUCTIVE_PREDECESSOR',{week:i+1,day:di+1,slot:si+1});
                if(ex.percentage){
                    const k=w.block+':'+ref,previous=protocolSlots.get(k);
                    if(!previous&&w.weekInBlock!==1||previous&&!equal(previous.descriptor,ex.percentage))
                        return fail('SHARED_PERCENTAGE_BLOCK_LINEAGE_REVIEW_REQUIRED',k);
                    const entry=previous??{descriptor:ex.percentage,count:0,expected:blockLengths.get(w.block),ref,block:w.block};
                    entry.count++;protocolSlots.set(k,entry);
                    // Renewal blocks depend on protocol-specific reviewed
                    // advancement. Reject unsupported noninitial staged starts.
                    if(!previous&&ex.percentage.stage!==undefined&&ex.percentage.stage!==1&&!priorProtocolSlots.has(ref))
                        return fail('SHARED_PERCENTAGE_INITIAL_STAGE_REQUIRED',k);
                    priorProtocolSlots.add(ref);
                }
                usedSlots.add(ref);slots.set(ref,identity);
                lastSlotPhase.set(ref,{block:w.block,phase:w.phase,index:i,stage:curve?.stage??null});
            }
        }
    }
    for(const [k,p] of protocolSlots)if(p.count!==p.expected)return fail('SHARED_PERCENTAGE_BLOCK_LINEAGE_REVIEW_REQUIRED',k);
    return {status:'shared_cycle_payload_ready'};
}
async function encodeCycle(payload){
    const bytes=encoder.encode(JSON.stringify(payload));
    if(bytes.length>cycleMaxBytes)return fail('SHARED_CYCLE_TOO_LARGE');
    const hash=await digest(bytes);
    return {status:'shared_cycle_encoded',code:(payload.format===specializedPolicy?specializedPrefix:cyclePrefix)+bytesToBase64(bytes)+'.'+hash,sourceFingerprint:hash};
}
// A payload written by the app itself (hand-program.mjs), checked as an import is.
export async function encodeSharedCycle(payload){
    const checked=validateCyclePayload(payload);
    return checked.status==='shared_cycle_payload_ready'?encodeCycle(payload):checked;
}
export async function exportSharedCycle(plan,title='Shared cycle',{includeSpecialized=false}={}){
    try{
        if(!validatePlanHistory(plan)||!ordinaryKind(plan.kind)||plan.continuous||plan.archivedBlocks?.length||
            plan.peakEvent||!includeSpecialized&&plan.trainingMaxBases?.length||plan.legacyPercentageMigration)
            return fail('FIXED_ORDINARY_SHARED_CYCLE_REQUIRED');
        if(typeof includeSpecialized!=='boolean')return fail('EXPLICIT_SPECIALIZED_SHARE_REQUIRED');
        const blockLengths=new Map();for(const w of plan.weeks)blockLengths.set(w.blockId,(blockLengths.get(w.blockId)??0)+1);
        const dayRefs=new Map(),slotRefs=new Map(),weeks=[];
        let block=0,lastBlock=null;
        for(const w of plan.weeks){
            if(lastBlock!==w.blockId){block++;lastBlock=w.blockId;}
            const context=includeSpecialized?{blockId:'shared-block-'+block,week:w.weekInBlock,weeks:blockLengths.get(w.blockId)}:null;
            const shared=await projectSharedWeek(plan,w.id,title,context);
            if(shared.status!=='program_share_ready')return {...shared,week:w.absoluteWeek};
            const days=w.sessions.map(s=>{
                if(!key(s.dayId))throw Error('INVALID_DAY_ID');
                if(!dayRefs.has(s.dayId))dayRefs.set(s.dayId,dayRefs.size+1);
                return {ref:dayRefs.get(s.dayId),slots:s.exercises.map(e=>{
                    if(!key(e.slotId))throw Error('INVALID_SLOT_ID');
                    if(!slotRefs.has(e.slotId))slotRefs.set(e.slotId,slotRefs.size+1);
                    return slotRefs.get(e.slotId);
                })};
            });
            weeks.push({block,weekInBlock:w.weekInBlock,phase:w.phase,days,week:shared.payload});
        }
        const payload={format:includeSpecialized?specializedPolicy:cyclePolicy,title,kind:plan.kind,weeks};
        const validated=validateCyclePayload(payload);
        if(validated.status!=='shared_cycle_payload_ready')return validated;
        const encoded=await encodeCycle(payload);
        if(encoded.status!=='shared_cycle_encoded')return encoded;
        return {...encoded,status:'program_cycle_share_ready',payload,weekCount:weeks.length,blockCount:block,
            includesActualHistory:false,includesGymIdentity:false,includesTrainingMax:false,
            includesSourceCalendar:false,includesAuthoredDayLabels:true,mayAutoApply:false};
    }catch{return fail('SHARED_CYCLE_EXPORT_FAILED');}
}
export async function decodeSharedCycle(code){
    try{
        if(typeof code!=='string'||!(code.startsWith(cyclePrefix)||code.startsWith(specializedPrefix))||code.length>Math.ceil(cycleMaxBytes*4/3)+100)
            return fail('UNSUPPORTED_OR_INVALID_CYCLE_SHARE_FORMAT');
        const [encoded,hash,...extra]=code.slice(cyclePrefix.length).split('.');
        if(extra.length||!/^[a-f0-9]{64}$/.test(hash??''))return fail('INVALID_SHARE_CHECKSUM');
        const bytes=fromBase64(encoded);
        if(!bytes||bytes.length>cycleMaxBytes||bytesToBase64(bytes)!==encoded||await digest(bytes)!==hash)
            return fail('SHARE_CHECKSUM_MISMATCH');
        const payload=JSON.parse(decoder.decode(bytes));
        if(payload.format!==(code.startsWith(specializedPrefix)?specializedPolicy:cyclePolicy))return fail('SHARED_CYCLE_FORMAT_MISMATCH');
        const checked=validateCyclePayload(payload);
        if(checked.status!=='shared_cycle_payload_ready')return checked;
        return {status:'shared_cycle_decoded',payload,sourceFingerprint:hash,mayAutoApply:false};
    }catch{return fail('SHARED_CYCLE_DECODE_FAILED');}
}
export async function compileSharedCycleImport(request){
    try{
        if(request?.repeatWeeks!==undefined)return fail('SHARED_CYCLE_LENGTH_IS_FIXED');
        const decoded=await decodeSharedCycle(request?.code);
        if(decoded.status!=='shared_cycle_decoded')return decoded;
        if(Array.isArray(request.equipment)&&request.equipment.every(key)&&new Set(request.equipment).size===request.equipment.length&&typeof request.allowBodyweight==='boolean'){
            const unavailable=unavailableSharedExercises(decoded.payload.weeks.map(w=>w.week),request);
            if(unavailable.length)return unavailableResult(unavailable);
        }
        const weeks=[],summary=[],special=decoded.payload.format===specializedPolicy;
        const blockLengths=new Map();for(const w of decoded.payload.weeks)blockLengths.set(w.block,(blockLengths.get(w.block)??0)+1);
        let base=null;
        for(const [i,w] of decoded.payload.weeks.entries()){
            // Use exactly the same reviewed catalog, pairing, warmup and
            // local capacity checks as PI3; never flatten phases or regenerate.
            const bytes=encoder.encode(JSON.stringify(w.week));
            if(bytes.length>maxBytes)return fail('SHARED_WEEK_TOO_LARGE',i+1);
            const code=prefix+bytesToBase64(bytes)+'.'+await digest(bytes);
            const context=special?{blockId:'shared-block-'+w.block,week:w.weekInBlock,weeks:blockLengths.get(w.block)}:null;
            const result=await compileSharedWeekPayload({...request,code,repeatWeeks:1,calendar:{}},
                special?{context,payload:w.week,sourceFingerprint:decoded.sourceFingerprint}:null);
            if(result.status!=='shared_program_compiled')return {...result,week:i+1};
            base??=result.plan;
            const week=result.plan.weeks[0];
            const sessions=week.sessions.map((s,di)=>{
                const refs=w.days[di],dayId='day-'+refs.ref;
                const mapping=new Map(s.exercises.map((e,si)=>[e.slotId,request.newPlanId+':slot-'+refs.slots[si]]));
                return {...s,dayId,exercises:s.exercises.map(e=>({...e,slotId:mapping.get(e.slotId)})),
                    ...(s.executionGroups?{executionGroups:s.executionGroups.map((g,gi)=>({...g,
                        id:request.newPlanId+':'+dayId+':group-'+(gi+1),dayId,
                        optionIds:g.optionIds.map(id=>mapping.get(id))}))}:{})};
            });
            weeks.push({id:request.newPlanId+':week:'+(i+1),absoluteWeek:i+1,weekInBlock:w.weekInBlock,
                blockId:'shared-block-'+w.block,phase:w.phase,status:'planned',
                protectedSlotIds:sessions.flatMap(s=>s.exercises.map(e=>e.slotId)),sessions});
            summary.push(...result.summary.map((s,di)=>({...s,absoluteWeek:i+1,block:w.block,
                phase:w.phase,dayId:sessions[di].dayId})));
        }
        const plan={id:base.id,revision:1,policyVersion:base.policyVersion,kind:decoded.payload.kind,name:decoded.payload.title,
            preferences:base.preferences,sharedImport:{policyVersion:decoded.payload.format,sourceFingerprint:decoded.sourceFingerprint,
                exactWeekCount:weeks.length,independentLoadCalibrationRequired:true,originalHistoryNotImported:true},weeks};
        if(weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.prescription.percentageProtocol))))plan.trainingMaxBases=[];
        const calendar=initializeCalendar(plan,request.calendar??{});
        if(calendar.status!=='calendar_ready')return fail('SHARED_CALENDAR_REVIEW_REQUIRED',calendar.reason);
        plan.calendar=calendar.calendar;
        if(!validatePlanHistory(plan)||!validateCalendar(plan))return fail('SHARED_PLAN_CONTRACT_INVALID');
        return {status:'shared_program_compiled',plan,summary,sourceFingerprint:decoded.sourceFingerprint,mayAutoApply:false};
    }catch{return fail('SHARED_CYCLE_IMPORT_COMPILE_FAILED');}
}
