import {reviewProgression} from './double-progression.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {loadHundredths} from './load-inventory.mjs';
import {compileLegacyEffortProfile} from './legacy-effort-profile.mjs';
import {validTechniqueProtocol} from './technique-runtime.mjs';

const fail=reason=>({status:'manual_issuance_unresolved',reason});
const methods=new Set(['double','dynamic','linear','ladder']);
const keys=['position','load','unit','reps','rir'];
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;

// Presentation and the scheduled owner must distinguish manually reviewed
// ordinary targets from the dedicated advanced/percentage issuers.
export const requiresManualPrescriptionReview=p=>!!p&&!p.legacyAdvancedProgression&&!p.legacyRepRangeException&&!p.legacyPercentageReference&&
    (p.owner==='manual'||Object.values(p.ownership??{}).includes('user')||p.legacyEffortProfile!==undefined);

// An owned progression method does not own or change the optional extension.
// Limit this combined path to reviewed legacy authored protocols and method-only
// ownership. Positional effort, manual dose and other schemes stay fenced.
export const reviewableOwnedLegacyTechnique=p=>!!p?.advancedTechnique&&
    p.policyVersion==='legacy-exact-baseline-v1'&&p.techniqueContext?.source==='authored'&&
    p.loadingMode==='external_load'&&p.owner!=='manual'&&p.ownership?.progressionStyle==='user'&&
    Object.entries(p.ownership).every(([k,v])=>v!=='user'||k==='progressionStyle')&&
    p.manualRirRange===undefined&&p.legacyEffortProfile===undefined&&
    ['hypertrophy_compound','hypertrophy_isolation'].includes(p.role)&&
    ['hypertrophy_accumulation','mixed_accumulation'].includes(p.techniqueContext.phase)&&
    ['intermediate','advanced'].includes(p.techniqueContext.experience)&&
    ['double','dynamic','linear'].includes(p.progressionMethod)&&validTechniqueProtocol(p.advancedTechnique);

// Ordinary owned prescription: explicit set targets, no automated load
// recommendation, no bypass of the saved set count or rep/RIR contract.
// Advanced schemes, pairs and temporary/recovery adjustments are separate.
export function reviewManualPrescriptionIssuance({workspaceRevision,plan,week,session,exercise,identity,inventory,targets,issuedAt}={}){
    const p=exercise?.prescription;
    if(!p||!(p.owner==='manual'||Object.values(p.ownership??{}).includes('user')||p.legacyEffortProfile!==undefined)||
        !methods.has(p.progressionMethod)||week?.phase==='recovery'||(p.advancedTechnique&&(!reviewableOwnedLegacyTechnique(p)||p.techniqueContext.phase!==week.phase||p.rir>3))||p.percentageProtocol||
        p.strengthScheme||p.straightCurve||p.repFlex||
        (session?.executionGroups??[]).some(g=>g.kind!=='ordered_sequence'&&g.optionIds.includes(exercise.slotId)))
        return fail('MANUAL_PRESCRIPTION_CONTEXT_UNSUPPORTED');
    const profile=p.legacyEffortProfile;
    if(profile!==undefined){
        const compiled=compileLegacyEffortProfile({profile:profile?.profile,range:profile?.range,sets:exercise.sets,role:p.role});
        if(!compiled||JSON.stringify(compiled)!==JSON.stringify(profile)||p.manualRirRange!==undefined||p.ownership?.rir==='user'||p.rir!==profile.range[1])
            return fail('INVALID_LEGACY_EFFORT_PROFILE');
    }
    const band=p.manualRirRange??profile?.range;
    if(profile===undefined&&band!==undefined&&(!Array.isArray(band)||band.length!==2||!int(band[0],0,10)||
        !int(band[1],band[0]+1,10)||p.ownership?.rir!=='user'||!int(p.rir,band[0],band[1])))
        return fail('INVALID_OWNED_RIR_RANGE');
    // Preserve the exact reviewed positional efforts. The scalar context
    // is a compatibility anchor, not an assertion of uniform effort.
    if(band!==undefined&&(!Array.isArray(targets)||targets.some(t=>!int(t?.rir,band[0],band[1]))))
        return fail('MANUAL_RIR_RANGE_TARGET_REQUIRED');
    if(profile&&targets.some((t,i)=>!profile.ranges[i]||!int(t?.rir,...profile.ranges[i])))
        return fail('LEGACY_POSITIONAL_EFFORT_TARGET_REQUIRED');
    const selectedRir=band===undefined?p.rir:Math.max(...targets.map(t=>t.rir));
    const mixed=band!==undefined&&new Set(targets.map(t=>t.rir)).size>1;
    const context={phase:week.phase,method:p.progressionMethod,sets:exercise.sets,reps:p.reps,rir:selectedRir};
    if(!validProgressionContext(context)||!int(p.restSeconds,0,900)||
        !Array.isArray(targets)||targets.length!==exercise.sets||
        targets.some((t,i)=>!t||Object.keys(t).length!==keys.length||keys.some(k=>!Object.hasOwn(t,k))||
            t.position!==i+1||(band===undefined&&t.rir!==selectedRir)||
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
        ...(mixed||profile?{manualEffort:{schemaVersion:1,range:[...band],rirByPosition:targets.map(t=>t.rir),
            ...(profile?{profile:structuredClone(profile)}:{})}}:{}),
        targets:structuredClone(reviewed.targets),mayAutoApply:false};
}
