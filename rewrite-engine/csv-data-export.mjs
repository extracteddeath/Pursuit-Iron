// Separate local CSV exports. No writes, no network, no private profile
// settings, notes or coaching authority in the exported files.
import {fingerprint} from './plan-operations.mjs';
import {readTrainingProfile} from './training-profile.mjs';
import {verifyCsvHistoryImports} from './csv-history-import.mjs';
import {dayNumber} from './training-calendar.mjs';
const fail=reason=>({status:'csv_export_unresolved',reason,mayWrite:false});
const HISTORY=['date','workout','program','exercise','set','kind','status','load','unit','reps','rir','rpe_source'];
const BODY=['observed_at','kind','site','value','unit'];
const LIMIT=50000,MAX_BYTES=8*1024*1024;
// Quoting is not spreadsheet formula protection. Refuse dangerous text
// rather than silently change the recorded values or produce executable cells.
function field(value){
    if(value===null||value===undefined)return '';
    if(typeof value==='number'&&Number.isFinite(value))return String(value);
    if(typeof value!=='string'||/^[\s\uFEFF]*[=+\-@]/.test(value)||/^[\t\r\n]/.test(value))
        throw Error('CSV_EXPORT_UNSAFE_CELL');
    return /[",\r\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value;
}
async function packet({header,rows,workspaceRevision,scope,filename}){
    if(rows.length>LIMIT)return fail('CSV_EXPORT_ROW_LIMIT');
    const csv=[header,...rows].map(row=>row.map(field).join(',')).join('\r\n')+'\r\n';
    if(new TextEncoder().encode(csv).length>MAX_BYTES)return fail('CSV_EXPORT_SIZE_LIMIT');
    return {status:'csv_export_ready',workspaceRevision,scope,filename,mediaType:'text/csv;charset=utf-8',
        csv,rowCount:rows.length,contentFingerprint:await fingerprint(csv),mayWrite:false,restorableBackup:false};
}
export async function exportReferenceHistoryCsv(w,{workspaceRevision}={}){
    try{
        if(w?.revision!==workspaceRevision)return fail('CSV_EXPORT_VIEW_STALE');
        if(!await verifyCsvHistoryImports(w))return fail('CSV_REFERENCE_HISTORY_INTEGRITY_REQUIRED');
        const rows=(w.csvHistoryImports??[]).flatMap(b=>b.rows).map(r=>[
            r.date,r.workout,r.program,r.exercise,r.set,r.kind,r.status,r.load,r.unit,r.reps,r.rir,r.rirSource]);
        return await packet({header:HISTORY,rows,workspaceRevision,scope:'reference_history',filename:'pursuit-iron-reference-history.csv'});
    }catch(e){return fail(e.message==='CSV_EXPORT_UNSAFE_CELL'?e.message:'CSV_EXPORT_INVALID');}
}
export async function exportBodyCsv(w,{workspaceRevision,asOf}={}){
    try{
        if(w?.revision!==workspaceRevision)return fail('CSV_EXPORT_VIEW_STALE');
        const p=readTrainingProfile(w,asOf);
        if(p.status!=='training_profile_ready')return fail('CSV_BODY_PROFILE_UNAVAILABLE');
        const rows=[...p.weights.map(x=>[x.observedAt,'bodyweight','bodyweight',x.mass.value,x.mass.unit]),
            ...p.bodyMeasurements.map(x=>[x.observedAt,'measurement',x.site,x.measurement.value,x.measurement.unit])]
            .sort((a,b)=>a[0]-b[0]||String(a[2]).localeCompare(String(b[2])));
        return await packet({header:BODY,rows:rows.map(([at,...r])=>[new Date(at).toISOString(),...r]),
            workspaceRevision,scope:'body_observations',filename:'pursuit-iron-body.csv'});
    }catch(e){return fail(e.message==='CSV_EXPORT_UNSAFE_CELL'?e.message:'CSV_EXPORT_INVALID');}
}
// Input is a complete revision-bound collection of replay-verified controller
// history pages, not arbitrary raw snapshots. Native rows are exported as
// reference CSV; slot and recorded exercise identity are preserved in labels.
export async function exportVerifiedHistoryCsv({workspaceRevision,workouts,historyPlans=[]}){
    try{
        if(!Number.isSafeInteger(workspaceRevision)||!Array.isArray(workouts)||!Array.isArray(historyPlans))
            return fail('CSV_EXPORT_VERIFIED_HISTORY_REQUIRED');
        const seen=new Set(),rows=[];
        for(const w of workouts){
            if(typeof w.workoutId!=='string'||seen.has(w.workoutId)||dayNumber(w.completedDate)===null||!Array.isArray(w.rows))
                return fail('CSV_EXPORT_VERIFIED_HISTORY_REQUIRED');
            seen.add(w.workoutId);
            const program=w.planName??historyPlans.find(p=>p.id===w.planId)?.name??(w.freestyle?'Freestyle':w.planId);
            if(typeof program!=='string'||!program)return fail('CSV_EXPORT_PROGRAM_UNAVAILABLE');
            const positions=new Map();
            for(const r of w.rows){
                if(!['performed','skipped'].includes(r.status)||!['working','warmup','extension'].includes(r.kind)||
                    typeof r.identity?.exerciseId!=='string'||typeof r.identity?.slotId!=='string')
                    return fail('CSV_EXPORT_UNSUPPORTED_ROW');
                const exercise=(w.customExerciseNames?.[r.identity.slotId]??r.identity.exerciseId)+' ['+r.identity.slotId+']';
                const position=(positions.get(exercise)??0)+1;positions.set(exercise,position);
                const actual=r.status==='performed'?r.actual:null,unit=actual?.unit??r.issuedTarget?.unit??r.target?.unit;
                if(!['kg','lb'].includes(unit)||r.status==='performed'&&(!actual||!Number.isFinite(actual.load)||!Number.isSafeInteger(actual.reps)))
                    return fail('CSV_EXPORT_UNSUPPORTED_ROW');
                rows.push([w.completedDate,w.workoutId,program,exercise,position,r.kind,r.status,actual?.load??null,unit,
                    actual?.reps??null,actual?.rir??null,actual?.rirSource??null]);
                if(rows.length>LIMIT)return fail('CSV_EXPORT_ROW_LIMIT');
            }
        }
        return await packet({header:HISTORY,rows,workspaceRevision,scope:'verified_workout_history',filename:'pursuit-iron-history.csv'});
    }catch(e){return fail(e.message==='CSV_EXPORT_UNSAFE_CELL'?e.message:'CSV_EXPORT_INVALID');}
}
