import {compileTechnique} from './technique-policy.mjs';
const fail=reason=>({status:'legacy_technique_unresolved',reason});
// A protocol replacement is an explicitly reviewed change, never exact
// equivalence. Retain the old protocol and its clock in the review.
// A saved RIR 3 target is not a command to perform an extension. It can
// retain the optional protocol: runtime still requires a verified final
// actual RIR <= 2 and eligible earlier working sets. No target is lowered.
// A single existing straight set can be an optional extension base on
// archived restart only; fresh automatic selection remains multi-set.
// Never invent or remove straight working sets to migrate the technique.
const LEGACY_TECHNIQUE_SECONDS={myo_reps:75,drop_set:60,lengthened_partials:45};
export function reviewLegacyTechnique(row,{mode,exercise,phase,experience,rir,pairMigrationMode}={}){
    if(!row.technique&&!row.sourceTechnique)return {status:'legacy_technique_ready',protocol:null};
    const old=row.sourceTechnique,type=old?.type;
    // B1115: the athlete's choice. A saved amplifier (myo reps, drop set,
    // partials) is not copied into the plan: the sets, reps and method carry
    // over, and the engine decides when an amplifier applies. The original
    // is kept in the archive and in the review's changes.
    if(mode==='engine_managed'){
        if(!old||!Object.hasOwn(LEGACY_TECHNIQUE_SECONDS,type))return fail('LEGACY_TECHNIQUE_TYPE_UNRESOLVED');
        return {status:'legacy_technique_ready',protocol:null,engineManaged:true,original:structuredClone(old),
            originalCue:structuredClone(row.technique??null),legacySeconds:LEGACY_TECHNIQUE_SECONDS[type],rewriteSeconds:0};
    }
    if(mode!=='reviewed_replacement'||!old||old.appliesTo!=='last_set'||
        !['myo_reps','drop_set','lengthened_partials'].includes(type)||
        // Method-only ownership is orthogonal to the reviewed extension.
        // Keep every other owned prescription combination fenced.
        (row.protected&&!(row.ownership?.progressionStyle==='user'&&
            Object.entries(row.ownership).every(([k,v])=>v!=='user'||k==='progressionStyle')))||row.effortProfile||(row.supersetGroup&&pairMigrationMode!=='reviewed_sequential')||!Number.isSafeInteger(row.sets)||row.sets<1||row.sets>20||
        !['double','dynamic','linear'].includes(row.progressionStyle)||
        !Number.isSafeInteger(rir)||rir<0||rir>3)
        return {...fail('LEGACY_TECHNIQUE_CONTEXT_REVIEW_REQUIRED'),detail:{
            mode:mode??null,type:type??null,appliesTo:old?.appliesTo??null,protected:row.protected===true,
            effortProfile:row.effortProfile??null,paired:!!row.supersetGroup,sets:row.sets,
            progressionStyle:row.progressionStyle,rir,exerciseId:row.exerciseId,role:row.role,phase}};
    const next=compileTechnique(exercise,row.role,phase,experience,type);
    if(next.status!=='technique_compiled')return fail(next.reason);
    const legacySeconds=LEGACY_TECHNIQUE_SECONDS[type];
    return {status:'legacy_technique_ready',protocol:next.proposal,
        original:structuredClone(old),originalCue:structuredClone(row.technique),
        legacySeconds,rewriteSeconds:next.proposal.extraSeconds,conditionalOnActualRir:2};
}
