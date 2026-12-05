// Data-only compatibility decoder for the existing modules/program-code.js
// PI2 format. No legacy engine import, generation, implicit defaults, or
// skipped unknown exercises. Compressed input is bounded while streaming.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {EXTENDED_EXERCISE_CATALOG} from '../modules/next-engine/extended-exercise-catalog.js';
const cap=100000;
const fail=(reason,detail=null)=>({status:'legacy_share_unresolved',reason,detail});
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const nameKey=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const exact=new Map(EXERCISES.map(e=>[e.id,e]));
const legacy=new Map(EXTENDED_EXERCISE_CATALOG.map(e=>[e.id,e]));
function checksum(body){
    let h=0x811c9dc5;
    for(let i=0;i<body.length;i++){h^=body.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
    return (h%1679616).toString(36).padStart(4,'0');
}
async function boundedInflate(bytes){
    if(typeof DecompressionStream!=='function')return null;
    const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks=[];let n=0;
    try{
        for(;;){
            const r=await reader.read();if(r.done)break;
            n+=r.value.byteLength;
            if(n>cap){await reader.cancel();return null;}
            chunks.push(r.value);
        }
        const result=new Uint8Array(n);let offset=0;
        for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength;}
        return result;
    }finally{reader.releaseLock();}
}
function candidates(id){
    if(exact.has(id))return [id];
    const old=legacy.get(id);
    if(!old)return [];
    return EXERCISES.filter(e=>nameKey(e.name)===nameKey(old.name)&&
        e.flags?.barbell===old.flags?.barbell&&e.flags?.bodyweight===old.flags?.bodyweight&&
        e.flags?.compound===old.flags?.compound).map(e=>e.id);
}
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),
    b=>b.toString(16).padStart(2,'0')).join('');
export async function decodeLegacySharedWeek(input){
    try{
        if(typeof input!=='string'||input.length>140000)return fail('INVALID_PI2_CODE');
        const code=input.trim().replace(/\s+/g,'');
        if(!/^PI2-/i.test(code))return fail('INVALID_PI2_CODE');
        const rest=code.slice(4),cut=rest.lastIndexOf('-'),body=rest.slice(0,cut),sum=rest.slice(cut+1).toLowerCase();
        if(cut<=1||!/^[a-z0-9]{4}$/.test(sum)||checksum(body)!==sum)return fail('PI2_CHECKSUM_MISMATCH');
        const encoded=body.slice(1);
        if(!/^[A-Za-z0-9_-]+$/.test(encoded)||encoded.length%4===1||!['j','z'].includes(body[0]))
            return fail('INVALID_PI2_PAYLOAD');
        const decoded=atob(encoded.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(encoded.length/4)*4,'='));
        const packed=Uint8Array.from(decoded,c=>c.charCodeAt(0));
        const bytes=body[0]==='z'?await boundedInflate(packed):packed;
        if(!bytes||bytes.length>cap)return fail('PI2_COMPRESSION_OR_SIZE_UNSUPPORTED');
        const p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
        if(!p||Object.keys(p).some(k=>!['n','w','d','c'].includes(k))||
            typeof p.n!=='string'||!p.n.trim()||p.n.length>60||!int(p.w,1,104)||
            !Array.isArray(p.d)||!int(p.d.length,1,14)||!Array.isArray(p.c)||p.c.length!==4||!['hypertrophy','strength','both'].includes(p.c[0])||
            !['none','beginner','novice','intermediate','advanced'].includes(p.c[1])||typeof p.c[2]!=='string'||!/^s\d+p?$/.test(p.c[2])||![0,1].includes(p.c[3]))
            return fail('INVALID_PI2_PROGRAM');
        const days=[];
        for(const [di,d] of p.d.entries()){
            if(!Array.isArray(d)||d.length!==3||typeof d[0]!=='string'||d[0].length>40||
                !Array.isArray(d[1])||!int(d[1].length,1,30)||!int(d[2],0,d[1].length-1))return fail('INVALID_PI2_DAY',di);
            const slots=[],used=new Set();
            for(const [si,s] of d[1].entries()){
                if(!Array.isArray(s)||!int(s.length,4,6)||typeof s[0]!=='string'||!s[0]||s[0].length>160||
                    !int(s[1],1,20)||typeof s[2]!=='string'||!/^\d{1,2}(-\d{1,2})?$/.test(s[2])||
                    typeof s[3]!=='string'||s[3]!==''&&!/^[0-5]$/.test(s[3])||
                    s[4]!=null&&!int(s[4],1,900)||s[5]!==undefined&&s[5]!==1||used.has(s[0])||
                    s[5]===1&&(si===d[1].length-1||d[1][si-1]?.[5]===1))
                    return fail('PI2_SLOT_REVIEW_REQUIRED',{dayIndex:di,slotIndex:si});
                used.add(s[0]);
                const [lo,hi=lo]=s[2].split('-').map(Number);
                if(!int(lo,1,100)||!int(hi,lo,100))return fail('PI2_REP_RANGE_REVIEW_REQUIRED',{dayIndex:di,slotIndex:si});
                slots.push({dayIndex:di,slotIndex:si,legacyExerciseId:s[0],canonicalCandidates:candidates(s[0]),sets:s[1],
                    reps:[lo,hi],rir:s[3]===''?null:Number(s[3]),restSeconds:s[4]??null,linkedToNext:s[5]===1,
                    primary:si===d[2]});
            }
            days.push({label:d[0],slots,primaryIndex:d[2]});
        }
        return {status:'legacy_share_decoded',sourceFingerprint:await hash(code),title:p.n,sourceWeeks:p.w,
            sourceConfig:structuredClone(p.c),days,
            requiresExplicitPrescriptionCompletion:true,originalCustomExercisesMayHaveBeenOmittedBySender:true,mayAutoApply:false};
    }catch{return fail('PI2_DECODE_FAILED');}
}
export async function convertLegacySharedWeek(code,{phase,resolutions}={}){
    const source=await decodeLegacySharedWeek(code);
    if(source.status!=='legacy_share_decoded')return source;
    if(!Array.isArray(resolutions)||resolutions.some(r=>!r||typeof r!=='object'||Array.isArray(r))||resolutions.length!==source.days.reduce((n,d)=>n+d.slots.length,0))
        return fail('EXACT_PI2_SLOT_RESOLUTIONS_REQUIRED');
    const keys=new Set(resolutions.map(r=>JSON.stringify([r?.dayIndex,r?.slotIndex])));
    if(keys.size!==resolutions.length)return fail('DUPLICATE_PI2_SLOT_RESOLUTION');
    const sessions=[];
    for(const d of source.days){
        const exercises=[],groups=[];
        for(const s of d.slots){
            const r=resolutions.find(r=>r.dayIndex===s.dayIndex&&r.slotIndex===s.slotIndex);
            if(!r||!s.canonicalCandidates.includes(r.exerciseId)||!['primary_strength','secondary_strength','hypertrophy_compound','hypertrophy_isolation'].includes(r.role)||
                !['double','dynamic','linear','ladder','e1rm'].includes(r.method)||!['external_load','bodyweight'].includes(r.loadingMode)||
                !int(r.activeSeconds,1,600)||!int(r.setupSeconds,0,3600)||
                (s.rir===null?!int(r.rir,0,10):r.rir!==undefined&&r.rir!==s.rir)||
                (s.restSeconds===null?!int(r.restSeconds,0,900):r.restSeconds!==undefined&&r.restSeconds!==s.restSeconds)||
                (s.linkedToNext?!int(r.transitionSeconds,5,120):r.transitionSeconds!==undefined))
                return fail('EXACT_PI2_PRESCRIPTION_RESOLUTION_REQUIRED',{dayIndex:s.dayIndex,slotIndex:s.slotIndex,
                    canonicalCandidates:s.canonicalCandidates});
            exercises.push({exerciseId:r.exerciseId,sets:s.sets,reps:s.reps,rir:s.rir??r.rir,
                restSeconds:s.restSeconds??r.restSeconds,role:r.role,method:r.method,loadingMode:r.loadingMode,
                activeSeconds:r.activeSeconds,setupSeconds:r.setupSeconds});
            if(s.linkedToNext)groups.push({kind:'superset',indices:[s.slotIndex,s.slotIndex+1],transitionSeconds:r.transitionSeconds});
        }
        sessions.push({label:d.label,exercises,groups});
    }
    return {status:'shared_week_decoded',sourceFingerprint:source.sourceFingerprint,
        payload:{format:'pursuit-shared-week-v1',title:source.title,phase,sessions},
        legacySource:{format:'PI2',sourceWeeks:source.sourceWeeks,sourceConfig:source.sourceConfig,
            originalCustomExercisesMayHaveBeenOmittedBySender:true,explicitCompletion:true},mayAutoApply:false};
}
