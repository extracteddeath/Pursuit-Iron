import {verifyLegacySettings} from './legacy-settings.mjs';
import {verifyLegacyGymArchive} from './captured-gym-import.mjs';
import {readGymRegistry} from './gym-registry.mjs';
import {fingerprint} from './plan-operations.mjs';

const fail=(reason,detail=null)=>({status:'legacy_machine_history_unresolved',reason,detail});
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const physical=s=>key(s)&&!['__legacy_machine__','__unknown_gym__'].includes(s);
const number=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))?Number(v):null;
const explicit=(values,valid)=>{
    const present=values.filter(v=>v!==undefined&&v!==null);
    return present.length&&present.every(v=>valid(v)&&v===present[0])?present[0]:null;
};
const modes=['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack','bodyweight'];
// Display-only projection of archived incumbent actuals. A user's original
// machine assignment is virtual and reversible, never a rewrite of a
// logged set or an authority to advance a load. In particular, a machine
// assignment is NOT evidence of the attachment, unit or loading mode.
export async function reviewCapturedLegacyMachineHistory(workspace,storage,ownership,capture,request={}){
    try{
        if(typeof ownership?.require!=='function'||typeof ownership?.writable!=='function'||!ownership.writable())
            return fail('LEGACY_SOURCE_OWNERSHIP_REQUIRED');
        ownership.require();
        if(!workspace?.legacyGymImport||!await verifyLegacyGymArchive(workspace))
            return fail('VERIFIED_LEGACY_GYM_ARCHIVE_REQUIRED');
        const verified=await verifyLegacySettings(storage,capture);
        if(verified.status!=='legacy_settings_verified')return verified;
        if(workspace.legacyGymImport.sourceFingerprint!==verified.packet.sourceFingerprint)
            return fail('LEGACY_GYM_HISTORY_SOURCE_CHANGED');
        if(!physical(request.gymId)||!key(request.exerciseId)||!key(request.legacyExerciseId)||
            !(physical(request.equipmentInstanceId)||request.equipmentInstanceId==='__legacy_machine__')||
            request.dayId!==undefined&&!key(request.dayId)||request.programId!==undefined&&!key(request.programId))
            return fail('EXACT_LEGACY_HISTORY_SCOPE_REQUIRED');
        const registry=readGymRegistry(workspace);
        if(registry.status!=='gym_registry_ready')return registry;
        const gym=registry.registry.gyms.find(g=>g.id===request.gymId),movement=gym?.movements.find(m=>m.exerciseId===request.exerciseId);
        const mapping=workspace.legacyGymImport.mappings.find(m=>m.gymId===request.gymId&&m.legacyExerciseId===request.legacyExerciseId);
        if(!movement||!(mapping?mapping.exerciseId===request.exerciseId:request.exerciseId===request.legacyExerciseId))
            return fail('EXPLICIT_LEGACY_MOVEMENT_MAPPING_REQUIRED');
        if(request.equipmentInstanceId!=='__legacy_machine__'&&!movement.variants.some(v=>v.id===request.equipmentInstanceId))
            return fail('UNKNOWN_HISTORICAL_MACHINE');
        const raw={store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')};
        if(await fingerprint(raw)!==verified.packet.sourceFingerprint)return fail('LEGACY_GYM_HISTORY_SOURCE_CHANGED');
        const history=JSON.parse(raw.store).history??[];
        if(!Array.isArray(history)||history.length>100000)return fail('INVALID_LEGACY_MACHINE_HISTORY');
        const records=[],unresolved=[],ids=new Set();
        for(const entry of history){
            if(!entry||typeof entry!=='object'||Array.isArray(entry))continue;
            if(request.dayId!==undefined&&entry.dayId!==request.dayId||
                request.programId!==undefined&&entry.programId!==request.programId)continue;
            const perf=entry.perf&&Object.hasOwn(entry.perf,request.legacyExerciseId)?entry.perf[request.legacyExerciseId]:null;
            if(!perf)continue;
            if(entry.gymId!==request.gymId){
                if(!physical(entry.gymId))unresolved.push({workoutId:entry.id??null,reason:'HISTORICAL_GYM_UNKNOWN'});
                continue;
            }
            if(!key(entry.id)||ids.has(entry.id)||!Number.isSafeInteger(entry.date)||entry.date<=0||
                !['lb','kg'].includes(entry.unit)){
                return fail('AMBIGUOUS_LEGACY_MACHINE_HISTORY',entry.id??null);
            }
            ids.add(entry.id);
            if(perf.prescription?.schemaVersion===1&&
                ![request.exerciseId,request.legacyExerciseId].includes(perf.prescription.exerciseId)){
                unresolved.push({workoutId:entry.id,reason:'HISTORICAL_MOVEMENT_CONFLICT'});continue;
            }
            if(!Array.isArray(perf.sets)){
                unresolved.push({workoutId:entry.id,reason:'POSITIONAL_ACTUALS_REQUIRED'});continue;
            }
            const working=perf.sets.filter(s=>s&&!s.warm&&!s.sub);
            const indexed=working.some(s=>s.workingSetIndex!==undefined);
            const positions=new Set();
            for(const [i,s] of working.entries()){
                const position=indexed?s.workingSetIndex:i;
                if(!Number.isSafeInteger(position)||position<0||position>1000||positions.has(position))
                    return fail('AMBIGUOUS_LEGACY_WORKING_POSITION',{workoutId:entry.id,position});
                positions.add(position);
                const load=number(s.w),reps=number(s.r);
                if(s.done===false||load===null||load<0||!Number.isSafeInteger(reps)||reps<1||reps>100)continue;
                if(explicit([entry.gymId,perf.gymId,s.gymId],physical)!==request.gymId||
                    s.exerciseId!=null&&![request.exerciseId,request.legacyExerciseId].includes(s.exerciseId)){
                    unresolved.push({workoutId:entry.id,position,reason:'HISTORICAL_SET_SCOPE_CONFLICT'});continue;
                }
                const recorded=s.machineInstanceId??perf.machineInstanceId??'__legacy_machine__';
                if(recorded!=='__legacy_machine__'&&!movement.variants.some(v=>v.id===recorded)){
                    unresolved.push({workoutId:entry.id,position,reason:'HISTORICAL_MACHINE_UNKNOWN'});continue;
                }
                const effective=recorded==='__legacy_machine__'?(movement.legacyHistoryMachineId??recorded):recorded;
                if(effective!==request.equipmentInstanceId)continue;
                const rir=number(s.rir),attachmentId=explicit([s.attachmentId,perf.attachmentId,perf.prescription?.attachmentId],physical);
                const loadingMode=explicit([s.loadingMode,perf.loadingMode,perf.prescription?.loadingMode],v=>modes.includes(v));
                records.push({workoutId:entry.id,recordedAt:entry.date,programId:entry.programId??null,dayId:entry.dayId??null,
                    exerciseId:request.exerciseId,legacyExerciseId:request.legacyExerciseId,gymId:request.gymId,
                    recordedMachineInstanceId:recorded,effectiveMachineInstanceId:effective,
                    association:recorded===effective?'recorded_or_unassigned':'explicit_virtual_original_machine',
                    position:position+1,load,reps,unit:entry.unit,
                    rir:s.rirReported===true&&Number.isInteger(rir)&&rir>=0&&rir<=10?rir:null,
                    attachmentId,loadingMode,completionEvidence:s.done===true?'explicit':'legacy_implicit',
                    adverse:!!(s.pain||s.interrupted||s.nonComparable||s.techniqueBreakdown),
                    mayAuthorizeLoad:false});
            }
        }
        const after=await verifyLegacySettings(storage,capture);
        if(after.status!=='legacy_settings_verified')return after;
        ownership.require();
        if(!ownership.writable())return fail('LEGACY_SOURCE_OWNERSHIP_REQUIRED');
        records.sort((a,b)=>a.recordedAt-b.recordedAt||a.workoutId.localeCompare(b.workoutId)||a.position-b.position);
        return {status:'legacy_machine_history_ready',sourceFingerprint:verified.packet.sourceFingerprint,
            registryRevision:registry.registry.revision,scope:structuredClone(request),records,unresolved,
            referenceOnly:true,mayAuthorizeLoad:false,mayAutoApply:false};
    }catch{return fail('LEGACY_MACHINE_HISTORY_REVIEW_FAILED');}
}
