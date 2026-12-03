import {verifyLegacyCapture,verifyLegacyCycleCapture} from './legacy-capture.mjs';
import {fingerprint} from './plan-operations.mjs';
import {loadHundredths} from './load-inventory.mjs';
import {validIssuedRoster} from '../modules/next-engine/workout-history-adapter.js';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const fail=(reason,detail=null)=>({status:'legacy_load_evidence_unresolved',reason,detail,proposal:null});
const methods=new Set(['double','dynamic','linear','ladder','wave','e1rm']);
const physicalId=s=>key(s)&&!['__legacy_machine__','__unknown_gym__'].includes(s);
const modes=new Set(['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack','bodyweight']);
const explicit=(values,valid)=>{
    const present=values.filter(v=>v!==undefined&&v!==null);
    return present.length&&present.every(v=>valid(v)&&v===present[0])?present[0]:null;
};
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
        const programs=new Map((cycle?source.programs:[source.program]).map(p=>[p.id,p]));
        const observations=[],unresolved=[];
        for(const r of records){
            if(!int(r.date,1,asOf)||!['lb','kg'].includes(r.unit)||
                !r.perf||typeof r.perf!=='object'||Array.isArray(r.perf)||!Object.keys(r.perf).length){
                unresolved.push({recordId:r.id,reason:'HISTORICAL_RECORD_CONTEXT_REQUIRED'});continue;
            }
            const issued=r.issuedRoster;
            const rosterValid=issued!=null&&validIssuedRoster(programs.get(r.programId),r,r.dayId);
            for(const [legacyId,perf] of Object.entries(r.perf)){
                const snapshot=perf?.prescription,blockers=[];
                if(!key(legacyId)||!snapshot||snapshot.schemaVersion!==1||!key(snapshot.exerciseId)||
                    !key(snapshot.engineVersion)||!int(snapshot.sets,1,20)){
                    unresolved.push({recordId:r.id,legacyExerciseId:legacyId,reason:'HISTORICAL_PRESCRIPTION_SNAPSHOT_REQUIRED'});continue;
                }
                // The original issued roster establishes slot provenance;
                // neither today's roster nor a unique exercise name can.
                let issuedSlot=null,issuedStatus='missing';
                if(issued!=null){
                    if(!rosterValid)issuedStatus='invalid';
                    else{
                        const matches=issued.slots.map((s,i)=>({s,i})).filter(({s})=>s.legacyId===legacyId);
                        if(matches.length!==1)issuedStatus='ambiguous';
                        else{
                            const {s,i}=matches[0],q=s.prescription;
                            const fields=['schemaVersion','exerciseId','engineVersion','sets','reps','rir','rest','role','tech','progressionStyle','effortProfile'];
                            const equivalent=fields.every(k=>JSON.stringify(q[k]??null)===JSON.stringify(snapshot[k]??null));
                            issuedStatus=equivalent?'matched':'prescription_mismatch';
                            if(equivalent)issuedSlot={slotId:r.dayId+':'+i,position:i,
                                prescription:structuredClone(q)};
                        }
                    }
                }
                if(issuedStatus!=='matched')blockers.push('ISSUED_ROSTER_EQUIVALENCE_REQUIRED');
                if(snapshot.setTargets!==undefined||snapshot.mixedLoadReceipt!==undefined||snapshot.mixedLoadStatus!==undefined||
                    snapshot.tech||snapshot.effortProfile||['wave','e1rm'].includes(snapshot.progressionStyle))
                    blockers.push('ADVANCED_ISSUED_TARGET_REPLAY_REQUIRED');
                const reps=range(snapshot.reps,1,100),rirRange=range(snapshot.rir,0,10);
                if(!reps||!rirRange||!methods.has(snapshot.progressionStyle))
                    blockers.push('HISTORICAL_PROGRESSION_CONTEXT_REQUIRED');
                const working=(Array.isArray(perf.sets)?perf.sets:[]).filter(s=>s&&!s.warm&&!s.sub);
                const positioned=working.some(s=>s.workingSetIndex!==undefined);
                const positions=new Set(),sets=[];
                for(const [i,s] of working.entries()){
                    const index=positioned?s.workingSetIndex:i;
                    if(!int(index,0,snapshot.sets-1)||positions.has(index)){
                        blockers.push('AMBIGUOUS_WORKING_SET_POSITION');continue;
                    }
                    positions.add(index);
                    if(s.done!==true||loadHundredths(s.w)===null||!int(s.r,1,100)){
                        blockers.push('UNVERIFIED_WORKING_SET');continue;
                    }
                    const rir=s.rirReported===true&&int(s.rir,0,10)?s.rir:null;
                    if(rir===null)blockers.push('REPORTED_EFFORT_REQUIRED');
                    if(s.pain||s.interrupted||s.nonComparable||s.techniqueBreakdown)
                        blockers.push('NONCOMPARABLE_WORKING_SET');
                    // Set-level machine switches are legitimate: a
                    // performance default applies only when not stamped.
                    // Gym or canonical exercise conflicts cannot be guessed.
                    const gymId=explicit([r.gymId,perf.gymId,s.gymId],physicalId);
                    const machineInstanceId=physicalId(s.machineInstanceId??perf.machineInstanceId)?
                        (s.machineInstanceId??perf.machineInstanceId):null;
                    const loadingMode=explicit([s.loadingMode,perf.loadingMode,snapshot.loadingMode],v=>modes.has(v));
                    const attachmentId=explicit([s.attachmentId,perf.attachmentId,snapshot.attachmentId],physicalId);
                    const movementMatches=s.exerciseId==null||s.exerciseId===legacyId||s.exerciseId===snapshot.exerciseId;
                    if(!gymId||!machineInstanceId||!loadingMode||!attachmentId||!movementMatches)
                        blockers.push('HISTORICAL_EQUIPMENT_IDENTITY_REQUIRED');
                    sets.push({position:index+1,load:s.w,reps:s.r,rir,unit:r.unit,
                        equipment:{gymId,machineInstanceId,loadingMode,attachmentId,movementMatches}});
                }
                if(positions.size!==snapshot.sets||sets.length!==snapshot.sets)
                    blockers.push('COMPLETE_POSITIONAL_HISTORY_REQUIRED');
                sets.sort((a,b)=>a.position-b.position);
                const scopes=new Set(sets.map(s=>JSON.stringify(s.equipment)));
                if(scopes.size>1)blockers.push('MIXED_HISTORICAL_EQUIPMENT_SCOPE');
                // Never substitute the current gym, equipment variant or
                // catalog-default loading convention for an observed one.
                // Preserve all original context separately in capture.source.
                observations.push({recordId:r.id,programId:r.programId,dayId:r.dayId,weekIndex:r.weekIndex,
                    recordedAt:r.date,legacyExerciseId:legacyId,exerciseId:snapshot.exerciseId,
                    originalPrescription:structuredClone(snapshot),reps,rirRange,unit:r.unit,sets,
                    equipmentScope:scopes.size===1?sets[0].equipment:null,
                    issuedStatus,issuedSlot,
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
