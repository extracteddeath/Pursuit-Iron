import {reviewProgression} from './double-progression.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {loadHundredths} from './load-inventory.mjs';

const fail=reason=>({status:'manual_issuance_unresolved',reason});
const methods=new Set(['double','dynamic','linear','ladder']);
const keys=['position','load','unit','reps','rir'];
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;

// Ordinary owned prescription: explicit set targets, no automated load
// recommendation, no bypass of the saved set count or rep/RIR contract.
// Advanced schemes, pairs and temporary/recovery adjustments are separate.
export function reviewManualPrescriptionIssuance({workspaceRevision,plan,week,session,exercise,identity,inventory,targets,issuedAt}={}){
    const p=exercise?.prescription;
    if(!p||!(p.owner==='manual'||Object.values(p.ownership??{}).includes('user'))||
        !methods.has(p.progressionMethod)||week?.phase==='recovery'||p.advancedTechnique||p.percentageProtocol||
        p.strengthScheme||p.straightCurve||p.repFlex||
        (session?.executionGroups??[]).some(g=>g.optionIds.includes(exercise.slotId)))
        return fail('MANUAL_PRESCRIPTION_CONTEXT_UNSUPPORTED');
    const band=p.manualRirRange;
    if(band!==undefined&&(!Array.isArray(band)||band.length!==2||!int(band[0],0,10)||
        !int(band[1],band[0]+1,10)||p.ownership?.rir!=='user'||!int(p.rir,band[0],band[1])))
        return fail('INVALID_OWNED_RIR_RANGE');
    // The original range remains in the plan. Select one explicit effort
    // for this ordinary exposure; mixed per-set effort needs another issuer.
    const selectedRir=band===undefined?p.rir:targets?.[0]?.rir;
    if(band!==undefined&&!int(selectedRir,band[0],band[1]))
        return fail('MANUAL_RIR_RANGE_TARGET_REQUIRED');
    const context={phase:week.phase,method:p.progressionMethod,sets:exercise.sets,reps:p.reps,rir:selectedRir};
    if(!validProgressionContext(context)||!int(p.restSeconds,0,900)||
        !Array.isArray(targets)||targets.length!==exercise.sets||
        targets.some((t,i)=>!t||Object.keys(t).length!==keys.length||keys.some(k=>!Object.hasOwn(t,k))||
            t.position!==i+1||t.rir!==selectedRir||
            (p.loadingMode==='bodyweight'?t.load!==0:!(loadHundredths(t.load)>0))))
        return fail('MANUAL_EXACT_TARGETS_REQUIRED');
    const loadingMode=p.loadingMode??'external_load';
    const reviewed=reviewProgression({identity,prescription:context,progressionContext:context,
        inventory,history:[],asOf:issuedAt,loadingMode,manualTargets:targets});
    if(reviewed.status!=='progression_review'||reviewed.reason!=='MANUAL_TARGETS_PRESERVED')
        return fail(reviewed.reason??'MANUAL_LOAD_REVIEW_REQUIRED');
    return {status:'manual_issuance_review',policyVersion:'manual-prescription-issuance-v1',
        workspaceRevision,planId:plan.id,planRevision:plan.revision,weekId:week.id,dayId:session.dayId,
        issuedAt,identity:structuredClone(identity),prescription:structuredClone(p),
        context:structuredClone(context),inventory:structuredClone(inventory),
        targets:structuredClone(reviewed.targets),mayAutoApply:false};
}
