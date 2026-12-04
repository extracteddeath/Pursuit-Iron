import {parseStoredData,nextSessionCursor} from '../modules/engine-api.js';
import {captureLegacyProgram,captureLegacyCycle} from './legacy-capture.mjs';
import {fingerprint} from './plan-operations.mjs';
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const fail=(reason,detail=null)=>({status:'legacy_app_source_unresolved',reason,detail,packet:null});
const STORE_KEY='wpb:v1',LIVE_KEY='wpb:live';
const readRaw=storage=>({store:storage.getItem(STORE_KEY),live:storage.getItem(LIVE_KEY)});

// Compatibility with the ACTUAL saved-app container. Read only; no
// mutation, fallback backend, active program switch, or React hydration.
// Preserve exact raw store bytes for rollback and stale detection.
// The caller must run under the app's exclusive storage ownership and
// flush queued saves before this read can become a production boundary.
export async function captureLegacyAppSource(storage,{sourceId,kind,baseCatalog}={}){
    try{
        if(!storage||typeof storage.getItem!=='function'||!key(sourceId)||
            !['program','cycle'].includes(kind)||!Array.isArray(baseCatalog))
            return fail('LEGACY_APP_SOURCE_REQUEST_REQUIRED');
        const raw=readRaw(storage);
        if(typeof raw.store!=='string')return fail('LEGACY_APP_STORE_REQUIRED');
        if(raw.live!==null){
            if(typeof raw.live!=='string')return fail('LEGACY_LIVE_STATE_UNREADABLE');
            let live;
            try{live=JSON.parse(raw.live);}catch{return fail('LEGACY_LIVE_STATE_UNREADABLE');}
            if(live!==null)return fail('LEGACY_ACTIVE_WORKOUT_REQUIRES_RESOLUTION');
        }
        const parsed=parseStoredData(raw.store),saved=parsed.saved??[],cycles=parsed.cycles??[];
        if(saved.some(p=>!key(p?.id))||new Set(saved.map(p=>p.id)).size!==saved.length||
            cycles.some(c=>!key(c?.id))||new Set(cycles.map(c=>c.id)).size!==cycles.length)
            return fail('AMBIGUOUS_LEGACY_APP_IDENTITIES');
        const defs=new Map();
        for(const e of baseCatalog){
            if(!key(e?.id)||defs.has(e.id))return fail('AMBIGUOUS_LEGACY_CATALOG');
            defs.set(e.id,structuredClone(e));
        }
        const customIds=new Set();
        for(const e of parsed.custom??[]){
            if(!key(e?.id)||customIds.has(e.id)||(defs.has(e.id)&&!defs.get(e.id).custom&&!e.id.startsWith('custom-')))
                return fail('AMBIGUOUS_LEGACY_CUSTOM_EXERCISE');
            customIds.add(e.id);
            defs.set(e.id,{...structuredClone(e),equip:Array.isArray(e.equip)?structuredClone(e.equip):[]});
        }
        const legacyExercises=[...defs.values()],history=structuredClone(parsed.history??[]);
        let input,active,ids;
        if(kind==='program'){
            const program=saved.find(p=>p.id===sourceId);
            if(!program)return fail('LEGACY_APP_PROGRAM_MISSING');
            if(program.cycleId)return fail('LEGACY_LINKED_CYCLE_REQUIRED');
            input={program,legacyExercises,history,issuedSessions:[]};active=program;ids=[program.id];
        }else{
            const cycle=cycles.find(c=>c.id===sourceId);
            if(!cycle)return fail('LEGACY_APP_CYCLE_MISSING');
            ids=cycle.blockIds;active=saved.find(p=>p.id===ids[cycle.activeBlock]);
            input={cycle,programs:saved.filter(p=>ids.includes(p.id)||p.cycleId===cycle.id),
                legacyExercises,history,issuedSessions:[]};
        }
        if(ids.some(id=>Object.hasOwn(parsed.drafts??{},id)))return fail('LEGACY_UNSAVED_PROGRAM_DRAFT');
        if(!active)return fail('LEGACY_ACTIVE_BLOCK_MISSING');
        const capture=await (kind==='cycle'?captureLegacyCycle:captureLegacyProgram)(input);
        if(!['legacy_capture_ready','legacy_cycle_capture_ready'].includes(capture.status))
            return fail('LEGACY_APP_CAPTURE_UNRESOLVED',capture);
        // Use the incumbent's exact cursor rather than a date-derived week.
        // It includes the app's persisted skips and distinct-day completion.
        const cursor=nextSessionCursor(active,history);
        if(!Number.isSafeInteger(cursor.weekIndex)||cursor.weekIndex<1||
            !Number.isSafeInteger(cursor.dayIndex)||!active.days[cursor.dayIndex])
            return fail('LEGACY_APP_CURSOR_UNRESOLVED');
        const rawFingerprint=await fingerprint(raw);
        const after=readRaw(storage);
        if(raw.store!==after.store||raw.live!==after.live)return fail('LEGACY_APP_SOURCE_CHANGED_DURING_CAPTURE');
        const packet={schemaVersion:1,raw,rawFingerprint,sourceId,kind,
            source:{id:sourceId,kind,input:structuredClone(input)},capture,
            cursor:{programId:active.id,weekIndex:cursor.weekIndex,dayId:active.days[cursor.dayIndex].id},
            settings:{pinnedId:parsed.pinnedId??null,activeGymId:parsed.activeGymId??null,
                unit:parsed.unit??null,warmupCard:parsed.warmupCard??null,restScale:parsed.restScale??null},
            mayWrite:false};
        return {status:'legacy_app_source_ready',packet,sourceFingerprint:await fingerprint(packet)};
    }catch(error){return fail('LEGACY_APP_SOURCE_FAILED',String(error?.message??error));}
}
export async function verifyLegacyAppSource(storage,review){
    try{
        if(review?.status!=='legacy_app_source_ready'||await fingerprint(review.packet)!==review.sourceFingerprint)
            return fail('LEGACY_APP_SOURCE_TAMPERED');
        const current=readRaw(storage);
        if(current.store!==review.packet.raw.store||current.live!==review.packet.raw.live)
            return fail('LEGACY_APP_SOURCE_STALE');
        return {status:'legacy_app_source_verified',mayWrite:false};
    }catch(error){return fail('LEGACY_APP_SOURCE_FAILED',String(error?.message??error));}
}
