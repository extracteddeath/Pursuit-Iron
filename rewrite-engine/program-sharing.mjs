import {convertLegacySharedWeek} from './legacy-program-share.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible} from './catalog-contract.mjs';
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
const roles=['primary_strength','secondary_strength','hypertrophy_compound','hypertrophy_isolation'];
const methods=['double','dynamic','linear','ladder','e1rm'];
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
const allowedPrescription=p=>p&&roles.includes(p.role)&&methods.includes(p.progressionMethod)&&
    !p.advancedTechnique&&!p.percentageProtocol&&!p.legacyPercentageReference&&!p.strengthScheme&&!p.straightCurve&&
    !p.manualEffort&&!p.manualRirRange&&!p.temporaryLoad&&!p.interruptionReturn&&p.owner!=='manual'&&
    !Object.values(p.ownership??{}).includes('user')&&
    !p.authoredTargets&&!p.amrap&&!p.failure;
function validatePayload(payload,catalog){
    if(!fields(payload,['format','title','phase','sessions'])||payload.format!==policy||
        typeof payload.title!=='string'||!payload.title.trim()||payload.title.length>120||
        !phases.includes(payload.phase)||!Array.isArray(payload.sessions)||!int(payload.sessions.length,1,7))return fail('INVALID_SHARED_WEEK');
    const map=new Map(catalog.map(ex=>[ex.id,ex]));
    for(const [di,day] of payload.sessions.entries()){
        if(!fields(day,['exercises','groups'],['label'])||day.label!==undefined&&(typeof day.label!=='string'||day.label.length>40)||!Array.isArray(day.exercises)||!int(day.exercises.length,1,30)||
            !Array.isArray(day.groups)||day.groups.length>15)return fail('INVALID_SHARED_DAY',di+1);
        for(const [i,e] of day.exercises.entries()){
            if(!fields(e,['exerciseId','sets','role','reps','rir','restSeconds','activeSeconds','setupSeconds','method','loadingMode'],['repFlex'])||
                !key(e.exerciseId)||!roles.includes(e.role)||!methods.includes(e.method)||
                !['external_load','bodyweight'].includes(e.loadingMode)||e.loadingMode==='bodyweight'&&e.method!=='ladder'||
                !int(e.activeSeconds,1,600)||!int(e.setupSeconds,0,3600)||!int(e.restSeconds,0,900)||
                !validProgressionContext({phase:payload.phase,method:e.method,sets:e.sets,reps:e.reps,rir:e.rir,...(e.repFlex?{repFlex:e.repFlex}:{})}))
                return fail('INVALID_SHARED_PRESCRIPTION',{day:di+1,exercise:i+1});
            const ex=map.get(e.exerciseId);
            if(!ex)return fail('SHARED_EXERCISE_MAPPING_REQUIRED',e.exerciseId);
            if(!Array.isArray(ex.practicalReps)||e.reps[0]<ex.practicalReps[0]||e.reps[1]>ex.practicalReps[1]||
                e.repFlex&&(e.repFlex.min<ex.practicalReps[0]||e.repFlex.max>ex.practicalReps[1]||
                    !fields(e.repFlex,['policyVersion','min','max']))||
                e.role.endsWith('_strength')&&!ex.flags?.compound||
                e.loadingMode==='bodyweight'&&!ex.flags?.bodyweight||
                e.method==='e1rm'&&(e.reps[1]>8||e.rir>4))
                return fail('SHARED_PRESCRIPTION_CATALOG_REVIEW_REQUIRED',e.exerciseId);
        }
        const used=new Set();
        for(const g of day.groups){
            if(!fields(g,['kind','indices'],['transitionSeconds'])||!['ordered_sequence','superset'].includes(g.kind)||
                !Array.isArray(g.indices)||g.indices.length!==2||!int(g.indices[0],0,day.exercises.length-2)||
                g.indices[1]!==g.indices[0]+1||g.indices.some(i=>used.has(i))||
                g.indices.some(i=>day.exercises[i].sets<2||day.exercises[i].role.endsWith('_strength'))||
                (g.kind==='superset'?!int(g.transitionSeconds,5,120):g.transitionSeconds!==undefined))
                return fail('SHARED_GROUP_REVIEW_REQUIRED',di+1);
            g.indices.forEach(i=>used.add(i));
        }
    }
    return {status:'shared_payload_ready'};
}
export async function exportSharedWeek(plan,weekId,title='Shared program'){
    try{
        if(!validatePlanHistory(plan)||!key(weekId))return fail('INVALID_SHARE_SOURCE');
        const week=plan.weeks.find(w=>w.id===weekId);
        if(!week||!phases.includes(week.phase)||week.accessoryRecoverySlotIds?.length)
            return fail('SPECIALIZED_SHARED_WEEK_REVIEW_REQUIRED');
        const sessions=[];
        for(const session of week.sessions){
            if(!Array.isArray(session.exercises)||!session.exercises.length)return fail('EMPTY_SHARED_DAY');
            const exercises=[],groups=[],indices=new Map();
            for(const [i,e] of session.exercises.entries()){
                const p=e.prescription;
                if(!allowedPrescription(p))return fail('SPECIALIZED_SHARED_PRESCRIPTION_REVIEW_REQUIRED',e.exerciseId);
                indices.set(e.slotId,i);
                exercises.push({exerciseId:e.exerciseId,sets:e.sets,role:p.role,reps:[...p.reps],rir:p.rir,
                    restSeconds:p.restSeconds,activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds,
                    method:p.progressionMethod,loadingMode:p.loadingMode??'external_load',...(p.repFlex?{repFlex:structuredClone(p.repFlex)}:{})});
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
            sessions.push({...(typeof session.label==='string'?{label:session.label}:{}),exercises,groups});
        }
        const payload={format:policy,title,phase:week.phase,sessions};
        const checked=validatePayload(payload,EXERCISES);if(checked.status!=='shared_payload_ready')return checked;
        const bytes=encoder.encode(JSON.stringify(payload));if(bytes.length>maxBytes)return fail('SHARED_WEEK_TOO_LARGE');
        const hash=await digest(bytes),code=prefix+bytesToBase64(bytes)+'.'+hash;
        const text=[title,week.phase.replaceAll('_',' ')+' — saved week snapshot',
            ...sessions.flatMap((d,i)=>['',d.label||'Day '+(i+1),...d.exercises.map(e=>
                EXERCISES.find(x=>x.id===e.exerciseId).name+' — '+e.sets+' × '+e.reps.join('–')+' @ '+e.rir+' RIR · '+e.restSeconds+'s rest'),
                ...d.groups.map(g=>(g.kind==='superset'?'Superset':'Ordered sequence')+' · exercises '+g.indices.map(i=>i+1).join(' → '))])].join('\n');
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
    try{
        if(typeof request?.newPlanId!=='string'||! /^[A-Za-z0-9_.:-]{1,48}$/.test(request.newPlanId)||!key(request.targetPolicyVersion)||
            !int(request.repeatWeeks,1,16)||!Array.isArray(request.equipment)||
            request.equipment.some(x=>!key(x))||new Set(request.equipment).size!==request.equipment.length||
            typeof request.allowBodyweight!=='boolean'||typeof request.allowSupersets!=='boolean'||
            typeof request.includeWarmups!=='boolean'||
            !int(request.maximumSessionSeconds,300,14400))
            return fail('EXPLICIT_SHARED_IMPORT_PREFERENCES_REQUIRED');
        const legacy=typeof request.code==='string'&&/^\s*PI2-/i.test(request.code);
        const decoded=legacy?await convertLegacySharedWeek(request.code,{phase:request.legacyPhase,resolutions:request.legacyResolutions}):await decodeSharedWeek(request.code);
        if(decoded.status!=='shared_week_decoded')return decoded;
        const checked=validatePayload(decoded.payload,EXERCISES);if(checked.status!=='shared_payload_ready')return checked;
        const payload=decoded.payload,catalog=new Map(EXERCISES.map(ex=>[ex.id,ex]));
        const equipment=new Set(request.equipment),sessions=[],summary=[];
        for(const [i,d] of payload.sessions.entries()){
            const dayId='day-'+(i+1),exercises=[],visits=[],pairs=[];
            for(const [j,e] of d.exercises.entries()){
                const def=catalog.get(e.exerciseId);
                if(!catalogExerciseEligible(def,equipment,request.allowBodyweight,new Set()))
                    return fail('SHARED_EXERCISE_UNAVAILABLE',e.exerciseId);
                const slotId=request.newPlanId+':'+dayId+':slot-'+(j+1),prescription={role:e.role,reps:[...e.reps],rir:e.rir,
                    restSeconds:e.restSeconds,progressionMethod:e.method,loadingMode:e.loadingMode,
                    ...(e.repFlex?{repFlex:structuredClone(e.repFlex)}:{}),
                    loadStatus:'calibration_or_verified_history_required',policyVersion:'shared-prescription-v1'};
                exercises.push({slotId,exerciseId:e.exerciseId,sets:e.sets,activeSeconds:e.activeSeconds,
                    setupSeconds:e.setupSeconds,protected:true,prescription});
                visits.push({id:slotId,dayId,exerciseId:e.exerciseId,requiredSets:e.sets,maximumSets:e.sets,
                    activeSeconds:e.activeSeconds,restSeconds:e.restSeconds,barbell:def.flags.barbell,role:e.role});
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
                Math.max(0,e.sets-1)*e.prescription.restSeconds,420)-groups.reduce((n,g)=>n+(g.schedule?.savedSeconds??0),0);
            if(estimatedSeconds>request.maximumSessionSeconds)return fail('SHARED_SESSION_EXCEEDS_REVIEWED_TIME',dayId);
            sessions.push({dayId,...(d.label!==undefined?{label:d.label}:{}),exercises,...(groups.length?{executionGroups:groups}:{})});
            summary.push({dayId,workingSets:exercises.reduce((n,e)=>n+e.sets,0),estimatedSeconds,
                conservativeWarmupReserve:true,overheadSeconds:420,actualDurationMayVary:true});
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
