import {reviewLegacyMigrationScope} from './legacy-migration-scope.mjs';
import {reviewLegacyPrescriptions} from './legacy-prescription-review.mjs';
import {createExerciseMap,EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
import {legacyMigrationExerciseMap} from './catalog-revision.mjs';
import {resolveLoadingMode} from '../modules/next-engine/loading.js';
import {fingerprint} from './plan-operations.mjs';
import {reviewLegacyPairs} from './legacy-pair-bridge.mjs';
import {reviewLegacyEffortRow} from './legacy-effort-profile.mjs';
import {reviewLegacyTechnique} from './legacy-technique-bridge.mjs';
import {reviewLegacyAdvancedProgression} from './legacy-advanced-progression.mjs';
import {reviewLegacyPercentageSuffix} from './legacy-percentage-inventory.mjs';
const fail=(reason,detail=null)=>({status:'legacy_contract_unresolved',reason,detail,contract:null});
const key=s=>typeof s==='string'&&s.length>0;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const modes=new Set(['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack','bodyweight','external_load']);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=a=>[...new Set(a)].sort();
export const savedBlockSupersets=p=>p.nextEngine?.request?.restrictions?.allowSupersets===true&&!p.config?.noSupersets;
export function legacyPairAuthorized(request,program){
    return savedBlockSupersets(program)&&(request.preferences.allowSupersets===true||request.pairPolicyMode==='saved_blocks');
}
export function legacyBlockEligibility(r){
    return {allowBodyweight:r.equipment.bodyweight==='allow',excludedExerciseIds:sorted(r.preferences.avoidedExercises)};
}

// Reproduce the incumbent's ordinary clock exactly from its documented
// estimator, rather than inventing a faster session during migration.
// Seven minutes overhead, 35 seconds per working set, 45 setup plus
// role-dependent preparation allowance, exact between-set rest.
const setup=role=>45+(role==='primary_strength'?360:
    ['secondary_strength','hypertrophy_compound'].includes(role)?120:0);
export async function deriveLegacyMigrationContract(capture,current,request={}){
    try{
        if(!key(request.newPlanId)||!key(request.targetPolicyVersion)||
            !['lower','upper','exact_only'].includes(request.engineRirResolution)||
            (request.manualRirMode!==undefined&&request.manualRirMode!=='preserve_range')||
            (request.effortProfileMode!==undefined&&request.effortProfileMode!=='reviewed_profile')||
            (request.techniqueMigrationMode!==undefined&&!['reviewed_replacement','engine_managed'].includes(request.techniqueMigrationMode))||
            (request.advancedProgressionMode!==undefined&&request.advancedProgressionMode!=='reviewed_preservation')||
            (request.repRangeMigrationMode!==undefined&&request.repRangeMigrationMode!=='reviewed_preservation')||
            (request.percentageBindings!==undefined&&!Array.isArray(request.percentageBindings))||
            (request.pairMigrationMode!==undefined&&request.pairMigrationMode!=='reviewed_sequential')||
            !request.preferences||typeof request.preferences!=='object'||Array.isArray(request.preferences)||
            typeof request.preferences.includeWarmups!=='boolean')
            return fail('REVIEWED_MIGRATION_INTENT_REQUIRED');
        const n=await reviewLegacyPrescriptions(capture,current,request);
        if(n.status!=='legacy_prescription_review_ready')return fail('LEGACY_PRESCRIPTIONS_NOT_READY',n);
        const p=capture.packet,cycle=capture.status==='legacy_cycle_capture_ready';
        const programs=cycle?p.source.programs:[p.source.program],used=new Set(n.proposal.weeks.map(w=>w.programId));
        const requests=programs.filter(p=>used.has(p.id)).map(p=>p.nextEngine?.request);
        if(request.pairPolicyMode!==undefined&&(request.pairPolicyMode!=='saved_blocks'||!cycle||
            !programs.some(savedBlockSupersets)||programs.every(savedBlockSupersets)))
            return fail('EXACT_BLOCK_PAIR_POLICY_REQUIRED');
        if(requests.some(r=>!r||!Array.isArray(r.equipment?.available)||!r.equipment.available.every(key)||
            !['allow','exclude'].includes(r.equipment.bodyweight)||!Array.isArray(r.preferences?.avoidedExercises)||
            !r.preferences.avoidedExercises.every(key)||!Array.isArray(r.schedule?.days)||
            !int(r.restrictions?.maxBarbellMovementsPerDay,0,12)))
            return fail('SAVED_LEGACY_CONSTRAINTS_REQUIRED');
        const allowBodyweight=requests[0].equipment.bodyweight==='allow',
            excludedExerciseIds=sorted(requests[0].preferences.avoidedExercises);
        // A migrated cycle may have different authored restrictions per
        // block. Bind each retained week to its own exact source policy.
        // Keep the historical uniform contract representation unchanged.
        const mixedEligibility=requests.some(r=>!same(legacyBlockEligibility(r),{allowBodyweight,excludedExerciseIds}));
        const equipment=sorted(requests.flatMap(r=>r.equipment.available)),defs=new Map();
        for(const r of requests){
            for(const [id,def] of legacyMigrationExerciseMap(createExerciseMap(r.customExercises))){
                const prior=defs.get(id);
                if(prior&&!same(prior,def))return fail('LEGACY_BLOCK_CATALOG_CONFLICT',id);
                defs.set(id,def);
            }
        }
        const percentage=request.percentageBindings===undefined?null:await reviewLegacyPercentageSuffix(capture,current,
            {...request,bindings:request.percentageBindings});
        if(percentage&&percentage.status!=='legacy_percentage_suffix_review')
            return fail('LEGACY_PERCENTAGE_SUFFIX_UNRESOLVED',percentage);
        const percentageRows=new Map((percentage?.proposal.occurrences??[]).map(o=>[
            JSON.stringify([o.reference.source.absoluteWeek,o.reference.source.dayId,o.reference.source.slotId]),o]));
        const weekContracts=[],clock=[];
        for(const w of n.proposal.weeks){
            const program=programs.find(p=>p.id===w.programId),r=program.nextEngine.request;
            const original=p.weeks[w.absoluteWeek-1],days=[],rows=[],pairs=[];
            for(const s of w.sessions){
                const prior=original.sessions.find(x=>x.dayId===s.dayId),
                    saved=r.schedule.days.find(d=>d.day===prior?.sourceDay);
                if(!saved||!Number.isFinite(saved.maxMinutes)||!Number.isFinite(prior.maximumMinutes)||
                    !int(saved.maxMinutes*60,1,14400)||!int(prior.maximumMinutes*60,1,14400)||
                    !int(s.rows.length,1,30))
                    return fail('LEGACY_DAY_CONSTRAINT_UNRESOLVED',{week:w.absoluteWeek,day:s.dayId});
                const maximumSeconds=Math.min(saved.maxMinutes,prior.maximumMinutes)*60,
                    cap=saved.maxBarbellMovements??r.restrictions.maxBarbellMovementsPerDay,
                    dayEquipment=saved.equipmentOverride??r.equipment.available;
                if(!int(cap,0,12)||!Array.isArray(dayEquipment)||!dayEquipment.every(key))
                    return fail('LEGACY_DAY_CONSTRAINT_UNRESOLVED',{week:w.absoluteWeek,day:s.dayId});
                days.push({id:s.dayId,intent:s.intent,maximumSeconds,overheadSeconds:420,
                    maxVisits:s.rows.length,maxBarbellVisits:Math.min(cap,s.rows.length),equipmentOverride:structuredClone(dayEquipment)});
                const paired=reviewLegacyPairs({session:s,catalog:defs,transitionSeconds:request.pairTransitionSeconds,
                    authorized:legacyPairAuthorized(request,program),migrationMode:request.pairMigrationMode,techniqueMigrationMode:request.techniqueMigrationMode,
                    manualRirMode:request.manualRirMode,effortProfileMode:request.effortProfileMode,advancedProgressionMode:request.advancedProgressionMode});
                if(paired.status!=='legacy_pairs_ready')return fail('LEGACY_PAIR_CONTRACT_UNRESOLVED',{week:w.absoluteWeek,day:s.dayId,paired});
                pairs.push(...paired.pairs);
                let seconds=420,techniqueLegacy=0,techniqueRewrite=0;
                for(const e of s.rows){
                    // The old resolver's explicit inventory override wins
                    // over the display mapping, then its canonical setup.
                    // Custom movements without a saved convention cannot
                    // borrow a standard exercise's loading mode.
                    const loadingConvention=e.displayLoadingMode??
                        (EXERCISE_MAP.has(e.exerciseId)?resolveLoadingMode(e.exerciseId,dayEquipment,r.equipment.loading):null);
                    // A canonical generic external-load movement (e.g. a band) can retain
                    // its prescription, but cannot inherit a guessed physical load basis.
                    if(!modes.has(loadingConvention)||loadingConvention==='external_load'&&
                        (!EXERCISE_MAP.has(e.exerciseId)||resolveLoadingMode(e.exerciseId,dayEquipment,r.equipment.loading)!=='external_load'))
                        return fail('LEGACY_LOADING_CONVENTION_UNRESOLVED',{week:w.absoluteWeek,slot:e.slotId,
                            exerciseId:e.exerciseId,legacyExerciseId:e.legacyExerciseId,displayLoadingMode:e.displayLoadingMode,
                            resolvedLoadingConvention:loadingConvention,dayEquipment,canonicalCatalog:EXERCISE_MAP.has(e.exerciseId)});
                    const effort=reviewLegacyEffortRow(e,request.effortProfileMode,{pairMigrationMode:request.pairMigrationMode});
                    if(effort.status!=='legacy_effort_ready')
                        return fail('LEGACY_EFFORT_CONTRACT_UNRESOLVED',{week:w.absoluteWeek,slot:e.slotId,effort});
                    const technique=reviewLegacyTechnique(e,{mode:request.techniqueMigrationMode,pairMigrationMode:request.pairMigrationMode,exercise:defs.get(e.exerciseId),
                        phase:w.phase,experience:r.athlete?.experience,rir:request.engineRirResolution==='upper'?e.rirRange[1]:e.rirRange[0]});
                    if(technique.status!=='legacy_technique_ready')return fail('LEGACY_TECHNIQUE_CONTRACT_UNRESOLVED',{week:w.absoluteWeek,slot:e.slotId,technique});
                    if(technique.protocol||technique.engineManaged){techniqueLegacy+=technique.legacySeconds;techniqueRewrite+=technique.rewriteSeconds;}
                    const pct=percentageRows.get(JSON.stringify([w.absoluteWeek,s.dayId,e.slotId]));
                    const advanced=reviewLegacyAdvancedProgression(e,{mode:request.advancedProgressionMode,phase:w.phase,exercise:defs.get(e.exerciseId),loadingConvention,percentage:!!pct,pairMigrationMode:request.pairMigrationMode});
                    if(advanced.status==='advanced_progression_unresolved'&&request.advancedProgressionMode!==undefined)
                        return fail(advanced.reason,{week:w.absoluteWeek,slot:e.slotId,exerciseId:e.exerciseId,detail:advanced.detail});
                    if(pct&&pct.reference.equipment.loadingMode!==loadingConvention)
                        return fail('LEGACY_PERCENTAGE_LOADING_MISMATCH',e.slotId);
                    if(e.blockers.some(x=>!['RIR_RANGE_REVIEW_REQUIRED','PAIR_CONTEXT_REVIEW_REQUIRED',...(effort.profile?['SET_EFFORT_PROFILE_REVIEW_REQUIRED']:[]),...(technique.protocol||technique.engineManaged?['ADVANCED_TECHNIQUE_REVIEW_REQUIRED']:[]),
                        ...(percentage?['PERCENTAGE_CONTEXT_REVIEW_REQUIRED']:[]),...(pct||advanced.context?['PROGRESSION_CONTEXT_REVIEW_REQUIRED']:[])].includes(x)))
                        return fail('LEGACY_ADVANCED_PRESCRIPTION_REVIEW_REQUIRED',{week:w.absoluteWeek,slot:e.slotId,blockers:e.blockers,
                            exerciseId:e.exerciseId,phase:w.phase,role:e.role,progressionStyle:e.progressionStyle,reps:e.reps,rirRange:e.rirRange,
                            advancedProgressionRows:n.proposal.weeks.flatMap(v=>v.sessions.flatMap(s=>s.rows.filter(r=>r.blockers.includes('PROGRESSION_CONTEXT_REVIEW_REQUIRED')).map(r=>({week:v.absoluteWeek,phase:v.phase,slot:r.slotId,exerciseId:r.exerciseId,role:r.role,method:r.progressionStyle,reps:r.reps,rir:r.rirRange}))))});
                    const setupSeconds=setup(e.role),activeSeconds=35;
                    rows.push({slotId:e.slotId,activeSeconds,setupSeconds,loadingConvention});
                    seconds+=setupSeconds+e.sets*activeSeconds+(e.sets-1)*e.restSeconds;
                }
                const legacySeconds=seconds-paired.legacySavings+techniqueLegacy;
                if(Math.round(legacySeconds/60)!==s.estimatedMinutes)
                    return fail('LEGACY_CLOCK_REPLAY_MISMATCH',{week:w.absoluteWeek,day:s.dayId,seconds:legacySeconds,legacyMinutes:s.estimatedMinutes});
                seconds+=techniqueRewrite-paired.rewriteSavings;
                if(seconds>maximumSeconds)
                    return fail('LEGACY_EXACT_CLOCK_EXCEEDS_CAP',{week:w.absoluteWeek,day:s.dayId,seconds,maximumSeconds});
                clock.push({absoluteWeek:w.absoluteWeek,dayId:s.dayId,seconds,legacyMinutes:s.estimatedMinutes,maximumSeconds,
                    ...(paired.pairs.length?{legacySeconds,pairClockDifferenceSeconds:paired.legacySavings-paired.rewriteSavings}:{}),
                    ...(techniqueLegacy?{legacySeconds,techniqueClockDifferenceSeconds:techniqueRewrite-techniqueLegacy}:{})});
            }
            weekContracts.push({absoluteWeek:w.absoluteWeek,days,rows,
                ...(mixedEligibility?{eligibility:legacyBlockEligibility(r)}:{}),...(pairs.length?{pairs}:{})});
        }
        const contract={currentWeekIndex:request.currentWeekIndex,
            ...(request.currentWeekMode!==undefined?{currentWeekMode:request.currentWeekMode}:{}),
            ...(request.currentWeekTimeZone!==undefined?{currentWeekTimeZone:request.currentWeekTimeZone}:{}),
            ...(request.scopeAbsoluteWeeks?{scopeAbsoluteWeeks:structuredClone(request.scopeAbsoluteWeeks)}:{}),
            newPlanId:request.newPlanId,targetPolicyVersion:request.targetPolicyVersion,
            preferences:structuredClone(request.preferences),engineRirResolution:request.engineRirResolution,
            ...(request.manualRirMode!==undefined?{manualRirMode:request.manualRirMode}:{}),
            ...(request.effortProfileMode!==undefined?{effortProfileMode:request.effortProfileMode}:{}),
            ...(request.techniqueMigrationMode!==undefined?{techniqueMigrationMode:request.techniqueMigrationMode}:{}),
            ...(request.advancedProgressionMode!==undefined?{advancedProgressionMode:request.advancedProgressionMode}:{}),
            ...(request.repRangeMigrationMode!==undefined?{repRangeMigrationMode:request.repRangeMigrationMode}:{}),
            ...(percentage?{percentageBindings:structuredClone(request.percentageBindings),percentageSuffixFingerprint:percentage.reviewFingerprint}:{}),
            ...(request.pairTransitionSeconds!==undefined?{pairTransitionSeconds:request.pairTransitionSeconds}:{}),
            ...(request.pairPolicyMode!==undefined?{pairPolicyMode:request.pairPolicyMode}:{}),
            ...(request.pairMigrationMode!==undefined?{pairMigrationMode:request.pairMigrationMode}:{}),
            catalog:[...defs.values()].map(e=>structuredClone(e)),equipment,excludedExerciseIds,allowBodyweight,weekContracts};
        const evidence={schemaVersion:1,sourceFingerprint:p.sourceFingerprint,normalizationFingerprint:n.reviewFingerprint,
            contract,clock};
        return {status:'legacy_contract_ready',contract,clock,contractFingerprint:await fingerprint(evidence),mayAutoApply:false};
    }catch(error){return fail('LEGACY_CONTRACT_FAILED',String(error?.message??error));}
}
