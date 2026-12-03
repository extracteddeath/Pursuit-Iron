import {verifyLegacyCapture,verifyLegacyCycleCapture} from './legacy-capture.mjs';
import {fingerprint} from './plan-operations.mjs';
import {loadHundredths} from './load-inventory.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const fail=(reason,detail=null)=>({status:'legacy_load_evidence_unresolved',reason,detail,proposal:null});
const methods=new Set(['double','dynamic','linear','ladder','wave','e1rm']);
const range=(s,min,max)=>{
    if(typeof s!=='string'||!/^\s*\d+\s*(?:[-–—]\s*\d+\s*)?$/.test(s))return null;
    const n=s.match(/\d+/g).map(Number),r=[n[0],n[1]??n[0]];
    return int(r[0],min,max)&&int(r[1],r[0],max)?r:null;
};

// Read historical performance from its OWN saved prescription, not the
// currently projected roster. The result is deliberately not a verified
// rewrite receipt: the legacy log does not prove exact equipment identity,
// issued target state, or replayable completion events in every case.
export async function reviewLegacyLoadEvidence(capture,current,{asOf}={}){
    try{
        if(!int(asOf,1,Number.MAX_SAFE_INTEGER))return fail('REVIEWED_HISTORY_CUTOFF_REQUIRED');
        const cycle=capture?.status==='legacy_cycle_capture_ready';
        const v=await (cycle?verifyLegacyCycleCapture:verifyLegacyCapture)(capture,current);
        if(v.status!=='legacy_capture_verified')return fail('LEGACY_CAPTURE_NOT_CURRENT',v);
        const p=capture.packet,source=p.source;
        const programIds=new Set(cycle?p.blocks.map(b=>b.blockId):[p.programId]);
        const records=source.history.filter(r=>programIds.has(r?.programId));
        if(records.some(r=>!key(r.id))||new Set(records.map(r=>r.id)).size!==records.length)
            return fail('AMBIGUOUS_LEGACY_HISTORY_ID');
        const observations=[],unresolved=[];
        for(const r of records){
            if(!int(r.date,1,asOf)||!['lb','kg'].includes(r.unit)||
                !r.perf||typeof r.perf!=='object'||Array.isArray(r.perf)||!Object.keys(r.perf).length){
                unresolved.push({recordId:r.id,reason:'HISTORICAL_RECORD_CONTEXT_REQUIRED'});continue;
            }
            for(const [legacyId,perf] of Object.entries(r.perf)){
                const snapshot=perf?.prescription,blockers=[];
                if(!key(legacyId)||!snapshot||snapshot.schemaVersion!==1||!key(snapshot.exerciseId)||
                    !key(snapshot.engineVersion)||!int(snapshot.sets,1,20)){
                    unresolved.push({recordId:r.id,legacyExerciseId:legacyId,reason:'HISTORICAL_PRESCRIPTION_SNAPSHOT_REQUIRED'});continue;
                }
                const reps=range(snapshot.reps,1,100),rirRange=range(snapshot.rir,0,10);
                if(!reps||!rirRange||!methods.has(snapshot.progressionStyle))
                    blockers.push('HISTORICAL_PROGRESSION_CONTEXT_REQUIRED');
                if(!Array.isArray(perf.sets)||perf.sets.length!==snapshot.sets)
                    blockers.push('COMPLETE_POSITIONAL_HISTORY_REQUIRED');
                const sets=[];
                for(const [i,s] of (Array.isArray(perf.sets)?perf.sets:[]).entries()){
                    if(s?.done!==true||loadHundredths(s.w)===null||!int(s.r,1,100)){
                        blockers.push('UNVERIFIED_WORKING_SET');continue;
                    }
                    const rir=s.rirReported===true&&int(s.rir,0,10)?s.rir:null;
                    if(rir===null)blockers.push('REPORTED_EFFORT_REQUIRED');
                    if(s.pain||s.interrupted||s.nonComparable||s.techniqueBreakdown)
                        blockers.push('NONCOMPARABLE_WORKING_SET');
                    sets.push({position:i+1,load:s.w,reps:s.r,rir,unit:r.unit});
                }
                // Never substitute the current gym, equipment variant or
                // catalog-default loading convention for an observed one.
                // Preserve all original context separately in capture.source.
                observations.push({recordId:r.id,programId:r.programId,dayId:r.dayId,weekIndex:r.weekIndex,
                    recordedAt:r.date,legacyExerciseId:legacyId,exerciseId:snapshot.exerciseId,
                    originalPrescription:structuredClone(snapshot),reps,rirRange,unit:r.unit,sets,
                    blockers:[...new Set(blockers)],requiredReviews:['HISTORICAL_EQUIPMENT_IDENTITY','ISSUED_RECEIPT_EQUIVALENCE'],
                    mayAuthorizeLoad:false});
            }
        }
        observations.sort((a,b)=>a.recordedAt-b.recordedAt||a.recordId.localeCompare(b.recordId)||a.legacyExerciseId.localeCompare(b.legacyExerciseId));
        const proposal={schemaVersion:1,sourceFingerprint:p.sourceFingerprint,captureFingerprint:capture.captureFingerprint,
            asOf,observations,unresolved,mayApply:false};
        return {status:'legacy_load_evidence_ready',proposal,evidenceFingerprint:await fingerprint(proposal),mayApply:false};
    }catch(error){return fail('LEGACY_LOAD_EVIDENCE_FAILED',String(error?.message??error));}
}
