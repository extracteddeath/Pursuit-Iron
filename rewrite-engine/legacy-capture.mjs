// Compatibility boundary only. Never use incumbent planning or repairs.
import {captureShellVolumeSnapshot} from '../modules/next-engine/volume-repair.js';
import {getNextShellCell,shellDayForWeek} from '../modules/next-engine/shell-projection.js';
import {fingerprint} from './plan-operations.mjs';

const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=(reason,detail=null)=>({status:'legacy_capture_unresolved',reason,detail,packet:null});
// This packet is evidence for a subsequent migration review, NOT a new
// executable rewrite plan. Preserve original persisted bytes and identity
// even when an old prescription is not supported by the new engine.
export async function captureLegacyProgram({program,legacyExercises,history=[],issuedSessions=[]}={}){
    try{
        if(!program||!key(program.id)||program.engineSource!=='pursuit-next'||
            !key(program.engineSourceVersion)||!program.nextEngine?.request||
            !int(program.config?.weeks,1,104)||!Array.isArray(program.days)||
            !Array.isArray(legacyExercises)||!Array.isArray(history)||!Array.isArray(issuedSessions))
            return fail('INVALID_OR_UNSUPPORTED_LEGACY_SOURCE');
        const totalWeeks=program.config.weeks+(program.config.deload===true?1:0);
        if(totalWeeks>104)return fail('LEGACY_EXECUTABLE_LENGTH_UNSUPPORTED');
        if(program.config.endless===true)return fail('LEGACY_ENDLESS_CAPTURE_REQUIRES_MIGRATION');
        const source=structuredClone({program,legacyExercises,history,issuedSessions});
        const sourceFingerprint=await fingerprint(source);
        const weeks=[],locks=[];
        // A partial history record locks its entire week for migration.
        // Preserve issued snapshots exactly; do not infer completion from
        // calendar dates, active pointers, or generated prescriptions.
        for(const [kind,records] of [['history',history],['issued',issuedSessions]]){
            for(const record of records){
                if(record?.programId!==program.id)continue;
                if(!int(record.weekIndex,1,totalWeeks)||!key(record.dayId)||
                    !program.days.some(d=>d.id===record.dayId))
                    return fail('UNMAPPED_LEGACY_ACTIVITY',{kind,id:record?.id??null});
                locks.push({kind,weekIndex:record.weekIndex,dayId:record.dayId});
            }
        }
        // Scheduled skips are immutable scheduling decisions, not
        // performed training or load evidence. Preserve their week scope.
        if(program.skips!==undefined&&!Array.isArray(program.skips))
            return fail('UNMAPPED_LEGACY_SCHEDULE_SKIP');
        for(const s of program.skips??[]){
            if(s?.programId!==program.id||!int(s.week,1,totalWeeks)||!key(s.dayId)||
                !program.days.some(d=>d.id===s.dayId)||!Number.isFinite(s.at))
                return fail('UNMAPPED_LEGACY_SCHEDULE_SKIP');
            locks.push({kind:'scheduled_skip',weekIndex:s.week,dayId:s.dayId});
        }
        for(let index=1;index<=totalWeeks;index++){
            const view=captureShellVolumeSnapshot(program,index,legacyExercises);
            if(!view||view.missing||view.sessions.length!==program.days.length)
                return fail('LEGACY_EXECUTABLE_PROJECTION_INCOMPLETE',index);
            const sessions=[],seen=new Set();
            for(const session of view.sessions){
                const day=program.days.find(d=>d.id===session.shellDayId);
                const resolved=day&&shellDayForWeek(program,day,index);
                if(!resolved||!Array.isArray(resolved.exercises)||resolved.exercises.length!==session.exercises.length)
                    return fail('LEGACY_ROSTER_PROJECTION_MISMATCH',{week:index,dayId:session.shellDayId});
                const exercises=[];
                for(const row of session.exercises){
                    const slot=row.shellSlot,cell=getNextShellCell(program,resolved,slot,index);
                    if(!int(slot,0,resolved.exercises.length-1)||row.shellId!==resolved.exercises[slot]||
                        !key(row.exerciseId)||!key(row.shellKey)||seen.has(row.shellKey)||
                        !cell||cell.missing||!int(cell.sets,1,20)||cell.sets!==row.sets)
                        return fail('LEGACY_PRESCRIPTION_UNRESOLVED',{week:index,slot:row.shellKey});
                    seen.add(row.shellKey);
                    exercises.push({slotId:row.shellKey,legacyExerciseId:row.shellId,
                        exerciseId:row.exerciseId,sets:row.sets,protected:Object.values(cell.ownership??{}).includes('user'),
                        resolvedCell:structuredClone(cell),projectedPrescription:structuredClone(row)});
                }
                sessions.push({dayId:day.id,intent:session.intent,estimatedMinutes:session.estimatedMinutes,
                    maximumMinutes:session.maxMinutes??null,sourceDay:session.day??null,exercises});
            }
            const weekLocks=locks.filter(x=>x.weekIndex===index);
            weeks.push({weekIndex:index,phase:index>program.config.weeks?'recovery':program.nextEngine.program.phase,
                locked:weekLocks.length>0,locks:weekLocks,sessions,
                workingSets:sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0),
                muscleLedger:structuredClone(view.muscleLedger)});
        }
        if(sourceFingerprint!==await fingerprint({program,legacyExercises,history,issuedSessions}))
            return fail('LEGACY_SOURCE_CHANGED_DURING_CAPTURE');
        const packet={schemaVersion:1,sourceFingerprint,source,programId:program.id,
            sourceEngineVersion:program.engineSourceVersion,weeks,mayApply:false};
        return {status:'legacy_capture_ready',packet,captureFingerprint:await fingerprint(packet)};
    }catch(error){return fail('LEGACY_CAPTURE_FAILED',String(error?.message??error));}
}
export async function verifyLegacyCapture(capture,current){
    if(capture?.status!=='legacy_capture_ready'||!capture.packet)return fail('LEGACY_CAPTURE_REQUIRED');
    try{
        if(await fingerprint(capture.packet)!==capture.captureFingerprint)return fail('LEGACY_CAPTURE_TAMPERED');
        const rebuilt=await captureLegacyProgram(current);
        if(rebuilt.status!=='legacy_capture_ready')return rebuilt;
        if(rebuilt.captureFingerprint!==capture.captureFingerprint)return fail('LEGACY_CAPTURE_STALE');
        return {status:'legacy_capture_verified',mayApply:false};
    }catch(error){return fail('LEGACY_CAPTURE_FAILED',String(error?.message??error));}
}

// Group the exact saved cycle, not a reconstructed list of previews.
// Keep block-local identities and absolute positions separate. Activity
// on a later block does not prove completion of an earlier block.
export async function captureLegacyCycle({cycle,programs,legacyExercises,history=[],issuedSessions=[]}={}){
    try{
        if(!cycle||!key(cycle.id)||cycle.engineSource!=='pursuit-next'||
            !Array.isArray(cycle.blockIds)||!int(cycle.blockIds.length,1,104)||
            new Set(cycle.blockIds).size!==cycle.blockIds.length||
            !Array.isArray(cycle.blockMeta)||cycle.blockMeta.length!==cycle.blockIds.length||
            !int(cycle.activeBlock,0,cycle.blockIds.length-1)||
            !Array.isArray(programs)||new Set(programs.map(p=>p?.id)).size!==programs.length||
            !Array.isArray(legacyExercises)||!Array.isArray(history)||!Array.isArray(issuedSessions))
            return fail('INVALID_LEGACY_CYCLE');
        const source=structuredClone({cycle,programs,legacyExercises,history,issuedSessions});
        const sourceFingerprint=await fingerprint(source),blocks=[],weeks=[];
        const listed=new Set(cycle.blockIds);
        if(programs.some(p=>p?.cycleId===cycle.id&&!listed.has(p.id)))
            return fail('UNLISTED_LEGACY_CYCLE_BLOCK');
        for(const [index,id] of cycle.blockIds.entries()){
            const program=programs.find(p=>p.id===id),meta=cycle.blockMeta[index];
            if(!program||program.cycleId!==cycle.id||meta?.id!==id||
                meta.phase!==program.nextEngine?.program?.phase||meta.weeks!==program.config?.weeks)
                return fail('LEGACY_CYCLE_BLOCK_MISMATCH',{index,id});
            const capture=await captureLegacyProgram({program,legacyExercises,history,issuedSessions});
            if(capture.status!=='legacy_capture_ready')return fail('LEGACY_CYCLE_BLOCK_UNRESOLVED',{index,id,capture});
            // Avoid duplicating full source/history/catalog in every block.
            const {source:ignored,...packet}=capture.packet;
            blocks.push({blockId:id,index,meta:structuredClone(meta),capture:packet});
            for(const week of packet.weeks)weeks.push({blockId:id,blockIndex:index,absoluteWeek:weeks.length+1,...week});
            if(weeks.length>104)return fail('LEGACY_EXECUTABLE_LENGTH_UNSUPPORTED');
        }
        if(sourceFingerprint!==await fingerprint({cycle,programs,legacyExercises,history,issuedSessions}))
            return fail('LEGACY_SOURCE_CHANGED_DURING_CAPTURE');
        const packet={schemaVersion:1,sourceFingerprint,source,cycleId:cycle.id,
            activeBlock:cycle.activeBlock,blocks,weeks,mayApply:false};
        return {status:'legacy_cycle_capture_ready',packet,captureFingerprint:await fingerprint(packet)};
    }catch(error){return fail('LEGACY_CAPTURE_FAILED',String(error?.message??error));}
}
export async function verifyLegacyCycleCapture(capture,current){
    try{
        if(capture?.status!=='legacy_cycle_capture_ready'||!capture.packet)return fail('LEGACY_CAPTURE_REQUIRED');
        if(await fingerprint(capture.packet)!==capture.captureFingerprint)return fail('LEGACY_CAPTURE_TAMPERED');
        const rebuilt=await captureLegacyCycle(current);
        if(rebuilt.status!=='legacy_cycle_capture_ready')return rebuilt;
        if(rebuilt.captureFingerprint!==capture.captureFingerprint)return fail('LEGACY_CAPTURE_STALE');
        return {status:'legacy_capture_verified',mayApply:false};
    }catch(error){return fail('LEGACY_CAPTURE_FAILED',String(error?.message??error));}
}
