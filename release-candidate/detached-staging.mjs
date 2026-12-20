// Detached candidate bytes: no CacheStorage serving, imports, worker registration,
// active pointer changes or training writes. Only exact signed inventories survive.
import {authenticateCandidate,authenticateIncumbent} from './update-safety.mjs';
const refused=reason=>({status:'stage_unresolved',reason,mayActivate:false});
const pathsEqual=(a,b)=>Array.isArray(a)&&a.length===b.length&&
    new Set(a).size===a.length&&a.every(x=>typeof x==='string')&&
    JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    x=>x.toString(16).padStart(2,'0')).join('');
const MAX_BYTES=128*1024*1024,MAX_FILES=4096;
async function scope(envelope,pinnedKey,context,incumbent=false){
    const auth=await (incumbent?authenticateIncumbent:authenticateCandidate)(envelope,pinnedKey,context);
    if(auth.status!=='candidate_authenticated')return refused(auth.reason);
    const paths=Object.keys(auth.manifest.files).sort();
    if(paths.length>MAX_FILES||paths.reduce((n,p)=>n+auth.manifest.files[p].bytes,0)>MAX_BYTES)
        return refused('STAGE_PACKAGE_TOO_LARGE');
    return {auth,paths};
}
async function verifyRecord(record,expected,paths){
    if(record?.schema!==1||record.releaseId!==expected.manifest.releaseId||
        record.manifestFingerprint!==expected.manifestFingerprint||
        !Array.isArray(record.entries)||!pathsEqual(record.entries.map(e=>e?.path),paths))
        return false;
    for(const {path,bytes} of record.entries){
        const meta=expected.manifest.files[path];
        if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==meta.bytes||await digest(bytes)!==meta.sha256)
            return false;
    }
    return true;
}
async function stageRelease({envelope,pinnedKey,context,inventory,readAsset,staging}={},incumbent=false){
    try{
        // Freeze mutable external inputs before any asynchronous operation.
        const signed=structuredClone(envelope),ctx=structuredClone(context),key=new Uint8Array(pinnedKey);
        const result=await scope(signed,key,ctx,incumbent);
        if(!result.auth)return result;
        const {auth,paths}=result;
        if(!pathsEqual(inventory,paths))return refused('STAGE_INVENTORY_MISMATCH');
        const entries=[];
        for(const path of paths){
            const raw=await readAsset(path,auth.manifest.files[path].bytes);
            if(!(raw instanceof ArrayBuffer))return refused('STAGE_ASSET_UNAVAILABLE');
            const bytes=raw.slice(0),meta=auth.manifest.files[path];
            if(bytes.byteLength!==meta.bytes||await digest(bytes)!==meta.sha256)
                return refused('STAGE_ASSET_INTEGRITY_CONFLICT');
            entries.push({path,bytes});
        }
        const record={schema:1,releaseId:auth.manifest.releaseId,manifestFingerprint:auth.manifestFingerprint,
            envelope:signed,entries};
        if(!await staging.create(record))return refused('STAGE_ALREADY_EXISTS');
        const cold=await verifyStagedRelease({envelope:signed,pinnedKey:key,context:ctx,staging},incumbent);
        return cold.status==='staged_candidate_verified'?{...cold,status:'candidate_staged'}:cold;
    }catch{return refused('STAGE_FAILED');}
}
async function verifyStagedRelease({envelope,pinnedKey,context,staging}={},incumbent=false){
    try{
        const signed=structuredClone(envelope),ctx=structuredClone(context),key=new Uint8Array(pinnedKey);
        const result=await scope(signed,key,ctx,incumbent);
        if(!result.auth)return result;
        const {auth,paths}=result,record=await staging.read(auth.manifest.releaseId);
        if(record?.envelope?.payload!==signed.payload||record?.envelope?.signature!==signed.signature||
            !await verifyRecord(record,auth,paths))return refused('STAGED_INVENTORY_OR_BYTES_INVALID');
        return {status:'staged_candidate_verified',releaseId:auth.manifest.releaseId,
            manifestFingerprint:auth.manifestFingerprint,files:paths.length,mayActivate:false};
    }catch{return refused('STAGE_REPLAY_FAILED');}
}
// Immutable per-document read capability. The caller must bind this to an
// actual trusted document identity before serving executable bytes. It is
// intentionally NOT connected to the incumbent service worker. Never read
// an unversioned current pointer on subsequent asset requests.
async function openPinnedReleaseReader({envelope,pinnedKey,context,staging}={},incumbent=false){
    try{
        const signed=structuredClone(envelope),ctx=structuredClone(context),key=new Uint8Array(pinnedKey);
        const result=await scope(signed,key,ctx,incumbent);
        if(!result.auth)return result;
        const {auth,paths}=result,record=await staging.read(auth.manifest.releaseId);
        if(record?.envelope?.payload!==signed.payload||record?.envelope?.signature!==signed.signature||
            !await verifyRecord(record,auth,paths))return refused('STAGED_INVENTORY_OR_BYTES_INVALID');
        const entries=new Map(record.entries.map(({path,bytes})=>[path,bytes.slice(0)]));
        const releaseId=auth.manifest.releaseId;
        return Object.freeze({status:'pinned_candidate_reader',releaseId,manifestFingerprint:auth.manifestFingerprint,
            mayActivate:false,async read(requestedRelease,path){
                if(requestedRelease!==releaseId||typeof path!=='string'||!entries.has(path))
                    return refused('PINNED_ASSET_SCOPE_MISMATCH');
                const bytes=entries.get(path).slice(0),meta=auth.manifest.files[path];
                if(bytes.byteLength!==meta.bytes||await digest(bytes)!==meta.sha256)
                    return refused('PINNED_ASSET_INTEGRITY_CONFLICT');
                return {status:'pinned_asset_verified',releaseId,path,bytes};
            }});
    }catch{return refused('PINNED_ASSET_READER_FAILED');}
}
export const stageCandidate=args=>stageRelease(args,false);
export const verifyStagedCandidate=args=>verifyStagedRelease(args,false);
export const openPinnedCandidateReader=args=>openPinnedReleaseReader(args,false);
// Rollback retention never weakens the candidate monotonicity check.
// It accepts only the exact trusted incumbent identity and signed fingerprint.
export const retainIncumbent=args=>stageRelease(args,true);
export const verifyRetainedIncumbent=args=>verifyStagedRelease(args,true);
export const openPinnedIncumbentReader=args=>openPinnedReleaseReader(args,true);
// One strict IDB transaction publishes the entire detached record or nothing.
// This namespace is separate from both the update journal and training database.
export async function openCandidateStaging(indexedDB){
    const db=await new Promise((resolve,reject)=>{
        const r=indexedDB.open('pursuit-iron-isolated-detached-assets-v1',1);
        r.onupgradeneeded=()=>r.result.createObjectStore('packages');
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
        r.onblocked=()=>reject(Error('STAGE_DB_BLOCKED'));
    });
    db.onversionchange=()=>db.close();
    const read=id=>new Promise((resolve,reject)=>{
        const t=db.transaction('packages','readonly'),r=t.objectStore('packages').get(id);let value;
        r.onsuccess=()=>{value=r.result??null;};
        t.oncomplete=()=>resolve(value);t.onabort=()=>reject(t.error??Error('STAGE_READ_ABORTED'));
    });
    const create=record=>new Promise((resolve,reject)=>{
        const t=db.transaction('packages','readwrite',{durability:'strict'}),s=t.objectStore('packages'),
            r=s.get(record.releaseId);let inserted=false;
        r.onsuccess=()=>{if(r.result===undefined){s.add(record,record.releaseId);inserted=true;}};
        t.oncomplete=()=>resolve(inserted);t.onabort=()=>reject(t.error??Error('STAGE_WRITE_ABORTED'));
    });
    return {read,create,close:()=>db.close()};
}
