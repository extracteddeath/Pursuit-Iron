import {compilePairSchedule,validateCatalogPairs} from './pair-policy.mjs';
import {reviewLegacyEffortRow} from './legacy-effort-profile.mjs';
const fail=(reason,detail=null)=>({status:'legacy_pairs_unresolved',reason,detail});
// Retain representable saved supersets and the narrowly supported authored
// hammer -> reverse EZ-bar finisher as a serial ordered sequence. The old
// 75% clock overlap is evidence, not the new rest policy.
const authoredDose=e=>e.protected===true&&['sets','reps','rir','rest'].some(k=>e.ownership?.[k]==='user');
const authoredFinisher=(a,b,terminal)=>terminal&&a.exerciseId==='hammer'&&b.exerciseId==='reverse-curl'&&
    [a,b].every(e=>authoredDose(e)&&e.role==='hypertrophy_isolation'&&!e.technique&&!e.sourceTechnique&&!e.effortProfile&&
        Number.isSafeInteger(e.restSeconds)&&e.restSeconds>=0&&e.restSeconds<=900)&&
    Number.isSafeInteger(a.sets)&&a.sets>=2&&a.sets<=20&&a.sets===b.sets;
export function reviewLegacyPairs({session,catalog,transitionSeconds,authorized,migrationMode,techniqueMigrationMode,manualRirMode,effortProfileMode,advancedProgressionMode}={}){
    if(migrationMode!==undefined&&migrationMode!=='reviewed_sequential')return fail('INVALID_PAIR_MIGRATION_MODE');
    const rows=session?.rows;
    if(!Array.isArray(rows))return fail('INVALID_LEGACY_PAIR_ROWS');
    const groups=new Map();
    for(const [i,row] of rows.entries())if(row.supersetGroup!=null){
        if(typeof row.supersetGroup!=='string'||!row.supersetGroup)return fail('INVALID_LEGACY_PAIR_ID');
        const g=groups.get(row.supersetGroup)??[];g.push({row,i});groups.set(row.supersetGroup,g);
    }
    if(!groups.size)return {status:'legacy_pairs_ready',pairs:[],executionGroups:[],legacySavings:0,rewriteSavings:0};
    if(migrationMode!=='reviewed_sequential'&&(authorized!==true||!Number.isSafeInteger(transitionSeconds)||transitionSeconds<5||transitionSeconds>120))
        return fail('LEGACY_PAIR_REVIEW_REQUIRED');
    const pairs=[],executionGroups=[],visits=[];
    let legacySavings=0,rewriteSavings=0;
    for(const [id,g] of groups){
        if(g.length!==2||g[1].i!==g[0].i+1)return fail('LEGACY_PAIR_NOT_CONTIGUOUS',id);
        const [a,b]=g.map(x=>x.row);
        if(migrationMode==='reviewed_sequential'){
            // Explicit source-level choice, not an automatic fallback from
            // a failed superset. Preserve contiguous identities, each
            // prescription and full serial clock. Ordinary compound/strength
            // rows retain warmups; advanced issuance still requires review.
            const unsupported=[a,b].map(e=>{
                const reasons=[];
                if(!catalog.get(e.exerciseId))reasons.push('EXERCISE_CATALOG_UNRESOLVED');
                if(!['hypertrophy_isolation','hypertrophy_compound','primary_strength','secondary_strength'].includes(e.role))
                    reasons.push('EXERCISE_ROLE_UNSUPPORTED');
                if(!Number.isSafeInteger(e.sets)||e.sets<1||e.sets>20||
                    !Number.isSafeInteger(e.restSeconds)||e.restSeconds<0||e.restSeconds>900)
                    reasons.push('SETS_OR_REST_UNRESOLVED');
                if(e.technique||e.sourceTechnique){
                    if(!['myo_reps','drop_set','lengthened_partials'].includes(e.sourceTechnique?.type)||
                        e.sourceTechnique?.appliesTo!=='last_set')reasons.push('SAVED_INTENSIFIER_UNSUPPORTED');
                    else if(!['reviewed_replacement','engine_managed'].includes(techniqueMigrationMode))reasons.push('REVIEW_SAVED_INTENSIFIER');
                }
                if(e.effortProfile){
                    const effort=reviewLegacyEffortRow(e,effortProfileMode,{pairMigrationMode:migrationMode});
                    if(effort.status!=='legacy_effort_ready')reasons.push(effortProfileMode==='reviewed_profile'?
                        effort.reason:'REVIEW_SAVED_EFFORT_PROFILE');
                }
                if(e.ownership?.rir==='user'&&e.rirRange?.[0]!==e.rirRange?.[1]&&manualRirMode!=='preserve_range')
                    reasons.push('PRESERVE_MANUAL_RIR_RANGE');
                // The enclosing contract and candidate independently validate the exact
                // advanced source context. A serial group adds no alternate load policy.
                if((e.blockers??[]).includes('PROGRESSION_CONTEXT_REVIEW_REQUIRED')&&advancedProgressionMode!=='reviewed_preservation')
                    reasons.push('PAIRED_ADVANCED_PROGRESSION_REVIEW_REQUIRED');
                if((e.blockers??[]).includes('PERCENTAGE_CONTEXT_REVIEW_REQUIRED'))reasons.push('PAIRED_PERCENTAGE_CONTEXT_REVIEW_REQUIRED');
                return {slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets,rirRange:e.rirRange??null,
                    progressionStyle:e.progressionStyle??null,effortProfile:e.effortProfile??null,
                    technique:e.sourceTechnique?.type??null,reasons};
            }).filter(e=>e.reasons.length);
            if(unsupported.length)return fail('LEGACY_SEQUENTIAL_PAIR_REQUIRES_SUPPORTED_ORDINARY_ROWS',{pairId:id,rows:unsupported});
            const pair={id,kind:'ordered_sequence',optionIds:[a.slotId,b.slotId]};
            pairs.push(pair);
            visits.push(...[a,b].map(e=>({id:e.slotId,exerciseId:e.exerciseId,role:e.role})));
            executionGroups.push({...pair,dayId:session.dayId,schedule:null});
            legacySavings+=Math.round(Math.min((a.sets-1)*a.restSeconds,(b.sets-1)*b.restSeconds)*.75);
            continue;
        }
        if(authoredFinisher(a,b,g[1].i===rows.length-1)){
            if(![a,b].every(e=>catalog.get(e.exerciseId)))return fail('LEGACY_FINISHER_CATALOG_UNRESOLVED',id);
            // Do not infer an automatic superset from shared muscle work.
            // Charge the full serial clock, retain both saved prescriptions,
            // and let the enclosing reviewed migration reject a tight cap.
            const pair={id,kind:'ordered_sequence',optionIds:[a.slotId,b.slotId]};
            pairs.push(pair);
            visits.push(...[a,b].map(e=>({id:e.slotId,exerciseId:e.exerciseId,role:e.role})));
            executionGroups.push({...pair,dayId:session.dayId,schedule:null});
            legacySavings+=Math.round(Math.min((a.sets-1)*a.restSeconds,(b.sets-1)*b.restSeconds)*.75);
            continue;
        }
        if(a.sets!==b.sets||a.sets<2||[a,b].some(e=>e.protected||(e.technique&&techniqueMigrationMode!=='engine_managed')||e.effortProfile))
            return fail('LEGACY_PAIR_REQUIRES_EXACT_COMPATIBILITY',id);
        const schedule=compilePairSchedule({activeSeconds:35,restSeconds:a.restSeconds},
            {activeSeconds:35,restSeconds:b.restSeconds},a.sets,transitionSeconds);
        if(!schedule||schedule.savedSeconds<=0)return fail('LEGACY_PAIR_CLOCK_UNRESOLVED',id);
        const pair={id,kind:'superset',optionIds:[a.slotId,b.slotId],transitionSeconds};
        pairs.push(pair);
        visits.push(...[a,b].map(e=>({id:e.slotId,exerciseId:e.exerciseId,role:e.role})));
        executionGroups.push({id,kind:'superset',dayId:session.dayId,optionIds:pair.optionIds,schedule});
        legacySavings+=Math.round(Math.min((a.sets-1)*a.restSeconds,(b.sets-1)*b.restSeconds)*.75);
        rewriteSavings+=schedule.savedSeconds;
    }
    const checked=validateCatalogPairs({pairs,allowSupersets:true},visits,catalog);
    if(checked.status!=='pairs_ready')return fail(checked.reason,checked.detail);
    return {status:'legacy_pairs_ready',pairs,executionGroups,legacySavings,rewriteSavings};
}
