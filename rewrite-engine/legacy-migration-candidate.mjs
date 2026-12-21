import {reviewLegacyPrescriptions} from './legacy-prescription-review.mjs';
import {reviewLegacyMigrationScope} from './legacy-migration-scope.mjs';
import {initializeCalendar,validateCalendar,calendarToday} from './training-calendar.mjs';
import {catalogWeekContract,executablePredecessor} from './catalog-contract.mjs';
import {constructWeek} from './construct-week.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {validatePlanHistory} from './continuous-history.mjs';
import {fingerprint} from './plan-operations.mjs';
import {reviewLegacyPairs} from './legacy-pair-bridge.mjs';
import {reviewLegacyEffortRow} from './legacy-effort-profile.mjs';
import {reviewLegacyTechnique} from './legacy-technique-bridge.mjs';
import {reviewLegacyAdvancedProgression} from './legacy-advanced-progression.mjs';
import {reviewLegacyPercentageSuffix} from './legacy-percentage-inventory.mjs';
import {createExerciseMap,EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
import {legacyMigrationExerciseMap} from './catalog-revision.mjs';
import {resolveLoadingMode} from '../modules/next-engine/loading.js';
import {legacyBlockEligibility,legacyPairAuthorized,savedBlockSupersets} from './legacy-migration-contract.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(s);
const fail=(reason,detail=null)=>({status:'legacy_candidate_unresolved',reason,detail,proposal:null});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const modes=new Set(['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack','bodyweight','external_load']);
const order=(a,b)=>a<b?-1:a>b?1:0;

// Construct an EXACT ordinary baseline for the future suffix. This is
// not Optimize: every saved movement, order, set count, rep band, rest,
// role and method is retained. A separately reviewed scalar RIR is the
// only allowed prescription representation change. Advanced protocols,
// unsupported pairs and advanced protocols remain explicit boundaries.
// User-owned RIR ranges can retain their full band for manual issuance.
export async function reviewLegacyMigrationCandidate(capture,current,request={}){
    try{
        if(!key(request.newPlanId)||!key(request.targetPolicyVersion)||
            !request.preferences||typeof request.preferences!=='object'||Array.isArray(request.preferences)||
            !['lower','upper','exact_only'].includes(request.engineRirResolution)||
            (request.manualRirMode!==undefined&&request.manualRirMode!=='preserve_range')||
            (request.effortProfileMode!==undefined&&request.effortProfileMode!=='reviewed_profile')||
            (request.techniqueMigrationMode!==undefined&&!['reviewed_replacement','engine_managed'].includes(request.techniqueMigrationMode))||
            (request.advancedProgressionMode!==undefined&&request.advancedProgressionMode!=='reviewed_preservation')||
            (request.repRangeMigrationMode!==undefined&&request.repRangeMigrationMode!=='reviewed_preservation')||
            (request.percentageBindings!==undefined&&!Array.isArray(request.percentageBindings))||
            (request.pairMigrationMode!==undefined&&request.pairMigrationMode!=='reviewed_sequential')||
            !Array.isArray(request.catalog)||!Array.isArray(request.equipment)||
            !Array.isArray(request.excludedExerciseIds)||typeof request.allowBodyweight!=='boolean'||
            !Array.isArray(request.weekContracts))return fail('REVIEWED_MIGRATION_CONTRACT_REQUIRED');
        const normalized=await reviewLegacyPrescriptions(capture,current,request);
        if(normalized.status!=='legacy_prescription_review_ready')return fail('LEGACY_PRESCRIPTIONS_NOT_READY',normalized);
        const p=capture.packet,source=p.source,cycle=capture.status==='legacy_cycle_capture_ready';
        const requestedWeeks=normalized.proposal.weeks;
        if(request.weekContracts.length!==requestedWeeks.length||
            request.weekContracts.some((w,i)=>w.absoluteWeek!==requestedWeeks[i].absoluteWeek))
            return fail('EXACT_SUFFIX_CONTRACT_REQUIRED');
        const catalog=new Map(request.catalog.map(e=>[e.id,e]));
        if(catalog.size!==request.catalog.length)return fail('DUPLICATE_MIGRATION_CATALOG');
        const percentage=request.percentageBindings===undefined?null:await reviewLegacyPercentageSuffix(capture,current,
            {...request,bindings:request.percentageBindings});
        if(percentage&&percentage.status!=='legacy_percentage_suffix_review')
            return fail('LEGACY_PERCENTAGE_SUFFIX_UNRESOLVED',percentage);
        if(percentage&&request.percentageSuffixFingerprint!==percentage.reviewFingerprint)
            return fail('LEGACY_PERCENTAGE_SUFFIX_FINGERPRINT_MISMATCH');
        const percentageRows=new Map((percentage?.proposal.occurrences??[]).map(o=>[
            JSON.stringify([o.reference.source.absoluteWeek,o.reference.source.dayId,o.reference.source.slotId]),o]));
        const savedPrograms=cycle?source.programs:[source.program],used=new Set(requestedWeeks.map(w=>w.programId));
        if(request.pairPolicyMode!==undefined&&(request.pairPolicyMode!=='saved_blocks'||!cycle||
            !savedPrograms.some(savedBlockSupersets)||savedPrograms.every(savedBlockSupersets)))
            return fail('EXACT_BLOCK_PAIR_POLICY_REQUIRED');
        const savedPolicies=savedPrograms.filter(p=>used.has(p.id)).map(p=>legacyBlockEligibility(p.nextEngine.request));
        const mixedEligibility=savedPolicies.some(p=>!equal(p,savedPolicies[0]));
        const weeks=[],mapping=[],changes=[];
        let previousBlock=null,weekInBlock=0,blockOrdinal=0;
        for(const [i,w] of requestedWeeks.entries()){
            const original=p.weeks[w.absoluteWeek-1],contract=request.weekContracts[i];
            const program=cycle?source.programs.find(x=>x.id===w.programId):source.program;
            const oldCatalog=legacyMigrationExerciseMap(createExerciseMap(program.nextEngine.request.customExercises));
            const localEligibility=legacyBlockEligibility(program.nextEngine.request);
            if(mixedEligibility?!equal(contract.eligibility,localEligibility):contract.eligibility!==undefined)
                return fail('EXACT_BLOCK_ELIGIBILITY_CONTRACT_REQUIRED',w.absoluteWeek);
            const eligibility=mixedEligibility?localEligibility:request;
            if(!Array.isArray(contract.days)||!Array.isArray(contract.rows)||
                !equal(contract.days.map(d=>[d.id,d.intent??null]),w.sessions.map(s=>[s.dayId,s.intent??null]))||
                contract.rows.length!==w.sessions.flatMap(s=>s.rows).length||
                new Set(contract.rows.map(r=>r.slotId)).size!==contract.rows.length)
                return fail('EXACT_WEEK_TIMING_CONTRACT_REQUIRED',w.absoluteWeek);
            const sessions=[],visits=[],protectedSlotIds=[],pairs=[];
            for(const s of w.sessions){
                const day=contract.days.find(d=>d.id===s.dayId),prior=original.sessions.find(d=>d.dayId===s.dayId);
                if(!Number.isFinite(prior.maximumMinutes)||prior.maximumMinutes<=0||
                    !int(day.maximumSeconds,1,14400)||day.maximumSeconds>prior.maximumMinutes*60)
                    return fail('LEGACY_SESSION_CAP_UNRESOLVED',{week:w.absoluteWeek,day:s.dayId});
                const paired=reviewLegacyPairs({session:s,catalog,transitionSeconds:request.pairTransitionSeconds,
                    authorized:legacyPairAuthorized(request,program),migrationMode:request.pairMigrationMode,techniqueMigrationMode:request.techniqueMigrationMode,
                    manualRirMode:request.manualRirMode,effortProfileMode:request.effortProfileMode,advancedProgressionMode:request.advancedProgressionMode});
                if(paired.status!=='legacy_pairs_ready')return fail('LEGACY_PAIR_CANDIDATE_UNRESOLVED',{week:w.absoluteWeek,day:s.dayId,paired});
                pairs.push(...paired.pairs);
                if(paired.pairs.length)changes.push({absoluteWeek:w.absoluteWeek,dayId:s.dayId,field:'supersetTiming',
                    legacySavings:paired.legacySavings,rewriteSavings:paired.rewriteSavings,transitionSeconds:request.pairTransitionSeconds,
                    ...(paired.pairs.some(p=>p.kind==='ordered_sequence')?{orderedSequences:paired.pairs.filter(p=>p.kind==='ordered_sequence').map(p=>({
                        slotIds:[...p.optionIds],before:'superset',after:'ordered_sequence',timeSavingsSeconds:0}))}:{})});
                const exercises=[];
                for(const row of s.rows){
                    const t=contract.rows.find(x=>x.slotId===row.slotId),old=oldCatalog.get(row.exerciseId),ex=catalog.get(row.exerciseId);
                    if(!t||!old||!ex||!equal(Object.entries(old.muscles).sort(([a],[b])=>order(a,b)),
                        Object.entries(ex.muscles).sort(([a],[b])=>order(a,b))))
                        return fail('LEGACY_CATALOG_DOSE_IDENTITY_MISMATCH',{week:w.absoluteWeek,slot:row.slotId});
                    const effort=reviewLegacyEffortRow(row,request.effortProfileMode,{pairMigrationMode:request.pairMigrationMode});
                    if(effort.status!=='legacy_effort_ready'||(effort.profile&&w.phase==='recovery'))
                        return fail('LEGACY_EFFORT_CANDIDATE_UNRESOLVED',{week:w.absoluteWeek,slot:row.slotId,effort});
                    const technique=reviewLegacyTechnique(row,{mode:request.techniqueMigrationMode,pairMigrationMode:request.pairMigrationMode,exercise:ex,
                        phase:w.phase,experience:program.nextEngine.request.athlete?.experience,
                        rir:request.engineRirResolution==='upper'?row.rirRange[1]:row.rirRange[0]});
                    if(technique.status!=='legacy_technique_ready')return fail('LEGACY_TECHNIQUE_CANDIDATE_UNRESOLVED',{week:w.absoluteWeek,slot:row.slotId,technique});
                    const pct=percentageRows.get(JSON.stringify([w.absoluteWeek,s.dayId,row.slotId]));
                    const advanced=reviewLegacyAdvancedProgression(row,{mode:request.advancedProgressionMode,phase:w.phase,exercise:ex,loadingConvention:t.loadingConvention,percentage:!!pct,pairMigrationMode:request.pairMigrationMode});
                    if(advanced.status==='advanced_progression_unresolved'&&request.advancedProgressionMode!==undefined)
                        return fail(advanced.reason,{week:w.absoluteWeek,slot:row.slotId,exerciseId:row.exerciseId,detail:advanced.detail});
                    if(pct&&pct.reference.equipment.loadingMode!==t.loadingConvention)
                        return fail('LEGACY_PERCENTAGE_LOADING_MISMATCH',row.slotId);
                    if(row.blockers.some(b=>!['RIR_RANGE_REVIEW_REQUIRED','PAIR_CONTEXT_REVIEW_REQUIRED',...(effort.profile?['SET_EFFORT_PROFILE_REVIEW_REQUIRED']:[]),...(technique.protocol||technique.engineManaged?['ADVANCED_TECHNIQUE_REVIEW_REQUIRED']:[]),
                        ...(percentage?['PERCENTAGE_CONTEXT_REVIEW_REQUIRED']:[]),...(pct||advanced.context?['PROGRESSION_CONTEXT_REVIEW_REQUIRED']:[])].includes(b)))
                        return fail('LEGACY_ADVANCED_PRESCRIPTION_REVIEW_REQUIRED',{week:w.absoluteWeek,slot:row.slotId,blockers:row.blockers,
                            exerciseId:row.exerciseId,phase:w.phase,role:row.role,progressionStyle:row.progressionStyle,reps:row.reps,rirRange:row.rirRange,
                            advancedProgressionRows:requestedWeeks.flatMap(v=>v.sessions.flatMap(s=>s.rows.filter(r=>r.blockers.includes('PROGRESSION_CONTEXT_REVIEW_REQUIRED')).map(r=>({week:v.absoluteWeek,phase:v.phase,slot:r.slotId,exerciseId:r.exerciseId,role:r.role,method:r.progressionStyle,reps:r.reps,rir:r.rirRange}))))});
                    if(row.sourceAutoProgression==='auto')changes.push({absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId,
                        field:'autoProgressionResolution',before:'auto',after:row.progressionStyle,
                        ...(row.incumbentAutoMethod?{incumbentAutoMethod:row.incumbentAutoMethod}:{})});
                    const [lo,hi]=row.rirRange;
                    const manualRange=lo!==hi&&row.ownership.rir==='user';
                    if(manualRange&&request.manualRirMode!=='preserve_range'||
                        lo!==hi&&!manualRange&&!effort.profile&&!pct&&!advanced.context&&request.engineRirResolution==='exact_only')
                        return fail('LEGACY_RIR_RANGE_REQUIRES_EXACT_REPRESENTATION',{week:w.absoluteWeek,slot:row.slotId});
                    // The scalar is a compatibility anchor only; no manual
                    // target may be issued from it without explicit consent.
                    const rir=manualRange||effort.profile||pct||advanced.context?hi:request.engineRirResolution==='upper'?hi:lo;
                    if(lo!==hi&&!manualRange&&!effort.profile&&!pct&&!advanced.context)changes.push({absoluteWeek:w.absoluteWeek,slotId:row.slotId,field:'rir',before:[lo,hi],after:rir});
                    // Generic loading is permitted only when the original canonical
                    // resolver agrees. Do not relabel it as a stack or a bar.
                    const savedRequest=program.nextEngine.request,savedDay=savedRequest.schedule.days.find(d=>d.day===prior.sourceDay);
                    const savedGeneric=EXERCISE_MAP.has(row.exerciseId)&&savedDay&&
                        resolveLoadingMode(row.exerciseId,savedDay.equipmentOverride??savedRequest.equipment.available,savedRequest.equipment.loading)==='external_load';
                    if(!modes.has(t.loadingConvention)||(row.displayLoadingMode!==null&&row.displayLoadingMode!==t.loadingConvention)||
                        (t.loadingConvention==='external_load'&&!savedGeneric)||(savedGeneric&&row.displayLoadingMode===null&&t.loadingConvention!=='external_load')||
                        !int(t.activeSeconds,1,600)||!int(t.setupSeconds,0,7200))
                        return fail('LEGACY_LOADING_OR_TIMING_REVIEW_REQUIRED',{week:w.absoluteWeek,slot:row.slotId});
                    // The migrated execution group is compiled against the
                    // incumbent's 35-second working-set clock. Do not allow
                    // an independent numeric contract to change that clock
                    // while retaining a different issued group schedule.
                    if(row.supersetGroup&&t.activeSeconds!==35)
                        return fail('LEGACY_PAIR_ACTIVE_CLOCK_MISMATCH',{week:w.absoluteWeek,slot:row.slotId});
                    const loadingMode=t.loadingConvention==='bodyweight'?'bodyweight':'external_load';
                    // An explicitly reviewed, truly unloaded engine-owned double
                    // progression has no load increment. Retain the original
                    // rep band/effort and record its ladder representation.
                    const bodyweightDouble=loadingMode==='bodyweight'&&row.progressionStyle==='double'&&
                        request.advancedProgressionMode==='reviewed_preservation'&&!row.protected&&
                        row.ownership.progressionStyle==='engine'&&old.flags?.bodyweight&&ex.flags?.bodyweight&&
                        equal(old.equipment,['bodyweight'])&&equal(ex.equipment,['bodyweight'])&&
                        !pct&&!advanced.context&&!effort.profile&&!technique.protocol&&savedDay&&
                        resolveLoadingMode(row.exerciseId,savedDay.equipmentOverride??savedRequest.equipment.available,savedRequest.equipment.loading)==='bodyweight';
                    // Retain a reviewed archival strength range that sits below
                    // the preferred catalog window (lower edge under the catalog's,
                    // upper edge not above it). This is exactly the shape
                    // legacyAdvancedContext issues at runtime, behind the same
                    // start review and with issuanceBlocked/mayAuthorizeLoad:false.
                    // It is not a new-generation eligibility change or load
                    // authorization. Both source and destination definitions
                    // must agree on the same practical range. Ranges above the
                    // catalog window still refuse: the runtime has no issuer for them.
                    const outside=row.reps[0]<ex.practicalReps?.[0]||row.reps[1]>ex.practicalReps?.[1];
                    const rangeException=outside&&request.repRangeMigrationMode==='reviewed_preservation'&&
                        ex.flags?.compound&&old.flags?.compound&&equal(old.practicalReps,ex.practicalReps)&&
                        ['primary_strength','secondary_strength'].includes(row.role)&&
                        ['strength_accumulation','intensification','peak'].includes(w.phase)&&loadingMode==='external_load'&&
                        !row.protected&&!pct&&!effort.profile&&!technique.protocol&&(!row.supersetGroup||request.pairMigrationMode==='reviewed_sequential')&&
                        row.reps[0]>=1&&row.reps[0]<ex.practicalReps[0]&&row.reps[1]<=ex.practicalReps[1];
                    // Any other saved range outside the catalog window carries over as
                    // its overlap with that window (saved 5–9 against 6–10 → 6–9): every
                    // rep target stays inside what the lifter saved, and the change is
                    // listed in the review. A saved per-set effort profile is compiled
                    // from the RIR range, set count and role only, never the reps, so it
                    // carries over unchanged beside the fitted range. Rows whose reps
                    // belong to another contract (percentage, saved advanced progression,
                    // authored technique) keep refusing, as does a range with no overlap.
                    const catalogWindow=ex.practicalReps;
                    const fittedReps=outside&&!rangeException&&request.repRangeMigrationMode==='reviewed_preservation'&&
                        !pct&&!advanced.context&&!technique.protocol&&Array.isArray(catalogWindow)&&
                        Math.max(row.reps[0],catalogWindow[0])<=Math.min(row.reps[1],catalogWindow[1])?
                        [Math.max(row.reps[0],catalogWindow[0]),Math.min(row.reps[1],catalogWindow[1])]:null;
                    const plannedReps=fittedReps??row.reps;
                    const context={phase:w.phase,method:bodyweightDouble?'ladder':row.progressionStyle,sets:row.sets,reps:plannedReps,rir};
                    if(bodyweightDouble)changes.push({absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId,
                        field:'bodyweightProgressionResolution',before:'double',after:'ladder'});
                    if((!pct&&!advanced.context&&!validProgressionContext(context))||(loadingMode==='bodyweight'&&context.method!=='ladder')||
                        (outside&&!rangeException&&!fittedReps))
                        return fail('LEGACY_CONTEXT_NOT_REPRESENTABLE',{week:w.absoluteWeek,slot:row.slotId,exerciseId:row.exerciseId,exerciseName:typeof ex.name==='string'?ex.name:null,
                            role:row.role,context,loadingMode,practicalReps:ex.practicalReps,advanced:advanced.context??null,
                            contextValid:validProgressionContext(context),
                            allRangeConflicts:requestedWeeks.flatMap(v=>v.sessions.flatMap(s=>s.rows.filter(r=>{
                                const e=catalog.get(r.exerciseId);return e&&(r.reps[0]<e.practicalReps?.[0]||r.reps[1]>e.practicalReps?.[1]);
                            }).map(r=>({week:v.absoluteWeek,phase:v.phase,slot:r.slotId,exerciseId:r.exerciseId,role:r.role,method:r.progressionStyle,reps:r.reps,practicalReps:catalog.get(r.exerciseId).practicalReps}))))});
                    if(fittedReps)changes.push({absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId,field:'repRangeFitToCatalog',
                        before:[...row.reps],after:[...fittedReps],catalogRange:[...catalogWindow]});
                    const prescription={role:row.role,reps:[...plannedReps],rir,restSeconds:row.restSeconds,
                        progressionMethod:context.method,loadingMode,ownership:structuredClone(row.ownership),
                        legacyLoadingConvention:t.loadingConvention,policyVersion:'legacy-exact-baseline-v1',
                        ...(manualRange?{manualRirRange:[lo,hi]}:{}),
                        ...(effort.profile?{legacyEffortProfile:effort.profile}: {}),
                        ...(technique.protocol?{advancedTechnique:technique.protocol,techniqueContext:{source:'authored',phase:w.phase,
                            experience:program.nextEngine.request.athlete.experience}}: {}),
                        ...(pct?{legacyPercentageReference:structuredClone(pct)}:{}),
                        ...(advanced.context?{legacyAdvancedProgression:advanced.context}:{}),
                        ...(rangeException?{legacyRepRangeException:{schemaVersion:1,phase:w.phase,exerciseId:row.exerciseId,slotId:row.slotId,
                            savedRange:[...row.reps],catalogRange:[...ex.practicalReps],issuanceBlocked:true,mayAuthorizeLoad:false}}:{})};
                    if(row.protected||effort.profile||technique.protocol||pct||advanced.context||rangeException)protectedSlotIds.push(row.slotId);
                    if(rangeException)changes.push({absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId,field:'legacyRepRangeException',
                        before:[...row.reps],after:structuredClone(prescription.legacyRepRangeException),issuanceBlocked:true});
                    if(advanced.context)changes.push({absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId,field:'advancedProgression',
                        before:row.progressionStyle,after:structuredClone(advanced.context),issuanceBlocked:true});
                    if(pct)changes.push({absoluteWeek:w.absoluteWeek,slotId:row.slotId,field:'percentageReference',
                        sourceWeek:pct.reference.source.weekIndex,targets:structuredClone(pct.reference.targets),
                        issuanceBlocked:true});
                    if(technique.protocol){
                        if(loadingMode!=='external_load')return fail('LEGACY_TECHNIQUE_LOADING_UNSUPPORTED',row.slotId);
                        changes.push({absoluteWeek:w.absoluteWeek,slotId:row.slotId,field:'advancedTechnique',
                            before:technique.original,originalCue:technique.originalCue,after:technique.protocol,
                            legacySeconds:technique.legacySeconds,rewriteSeconds:technique.rewriteSeconds,
                            conditionalOnActualRir:technique.conditionalOnActualRir});
                    }
                    if(technique.engineManaged)changes.push({absoluteWeek:w.absoluteWeek,slotId:row.slotId,field:'engineManagedTechnique',
                        before:technique.original,originalCue:technique.originalCue,after:null,
                        legacySeconds:technique.legacySeconds,rewriteSeconds:0});
                    const e={slotId:row.slotId,exerciseId:row.exerciseId,sets:row.sets,prescription,
                        activeSeconds:t.activeSeconds,setupSeconds:t.setupSeconds};
                    exercises.push(e);
                    visits.push({id:e.slotId,exerciseId:e.exerciseId,dayId:s.dayId,
                        role:row.role,requiredSets:e.sets,minimumVisitSets:e.sets,maximumSets:e.sets,
                        activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds,restSeconds:prescription.restSeconds,
                        ...(technique.protocol?{techniqueType:technique.protocol.type,techniquePhase:w.phase,
                            techniqueExperience:program.nextEngine.request.athlete.experience,
                            ...(e.sets===1?{archivedSingleTechnique:true}:{})}:{})});
                }
                sessions.push({dayId:s.dayId,intent:s.intent,exercises,...(paired.pairs.length?{executionGroups:paired.executionGroups}:{})});
            }
            if(!equal(pairs,contract.pairs??[]))return fail('LEGACY_PAIR_CONTRACT_MISMATCH',w.absoluteWeek);
            const targetIds=Object.keys(original.muscleLedger).sort(order).flatMap(m=>['direct.'+m,'fractional.'+m]);
            const baseline=executablePredecessor({sessions},request.catalog,targetIds);
            if(baseline.status!=='predecessor_ready'||baseline.predecessor.workingSets!==original.workingSets)
                return fail('LEGACY_BASELINE_DOSE_UNRESOLVED',w.absoluteWeek);
            for(const t of baseline.predecessor.ledger){
                const [kind,m]=t.id.split('.'),old=original.muscleLedger[m][kind==='direct'?'directSets':'fractionalSets'];
                // Incumbent ledger rounds fractional dose to tenths.
                if((kind==='direct'?t.actual/1000:Math.round(t.actual/100)/10)!==old)
                    return fail('LEGACY_MUSCLE_LEDGER_MISMATCH',{week:w.absoluteWeek,target:t.id});
            }
            const targets=baseline.predecessor.ledger.map(t=>({id:t.id,min:t.actual,preferred:t.actual,max:t.actual,weight:1}));
            const adapted=catalogWeekContract({catalog:request.catalog,equipment:request.equipment,
                excludedExerciseIds:eligibility.excludedExerciseIds,allowBodyweight:eligibility.allowBodyweight,
                days:contract.days,visits,targets,allowSupersets:request.pairPolicyMode==='saved_blocks'?legacyPairAuthorized(request,program):request.preferences.allowSupersets===true,pairs,
                recoveryBudgets:contract.recoveryBudgets,muscleWindowBudgets:contract.muscleWindowBudgets});
            if(adapted.status!=='ready_for_construction')return fail('LEGACY_BASELINE_CONTRACT_REFUSED',{week:w.absoluteWeek,adapted});
            const built=constructWeek(adapted.contract);
            if(built.status!=='constructed_for_review'||built.proposal.audit.status!=='pass'||
                built.proposal.audit.workingSets!==original.workingSets||
                visits.some(v=>!built.proposal.rows.some(r=>r.optionId===v.id&&r.sets===v.requiredSets)))
                return fail('LEGACY_BASELINE_AUDIT_REFUSED',{week:w.absoluteWeek,built});
            const blockKey=JSON.stringify([w.programId,w.phase]);
            if(blockKey!==previousBlock){previousBlock=blockKey;weekInBlock=0;blockOrdinal++;}
            const week={id:request.newPlanId+':week:'+(i+1),absoluteWeek:i+1,weekInBlock:++weekInBlock,
                blockId:request.newPlanId+':block:'+blockOrdinal,phase:w.phase,status:'planned',
                // Preserve the exact reviewed construction limits, not a
                // fresh generator's defaults. Future swaps must use the
                // same saved day/equipment restrictions and pairing policy.
                constructionLimits:{schemaVersion:1,days:contract.days.map(d=>({
                    dayId:d.id,maximumSeconds:d.maximumSeconds,overheadSeconds:d.overheadSeconds,
                    maxVisits:d.maxVisits,minVisits:d.minVisits??0,maxBarbellVisits:d.maxBarbellVisits
                })),swapPolicy:{equipment:[...new Set(request.equipment)].sort(),
                    excludedExerciseIds:[...new Set(eligibility.excludedExerciseIds)].sort(),
                    allowBodyweight:eligibility.allowBodyweight,
                    dayEquipment:contract.days.map(d=>({dayId:d.id,
                        equipment:[...new Set(d.equipmentOverride??request.equipment)].sort()})),
                    recoveryBudgets:structuredClone(contract.recoveryBudgets??[]),
                    muscleWindowBudgets:structuredClone(contract.muscleWindowBudgets??[]),
                    pairs:structuredClone(pairs),
                    allowSupersets:legacyPairAuthorized(request,program)}},
                protectedSlotIds,sessions,audit:built.proposal.audit};
            weeks.push(week);mapping.push({weekId:week.id,legacyProgramId:w.programId,
                legacyWeekIndex:w.weekIndex,legacyAbsoluteWeek:w.absoluteWeek});
        }
        const plan={id:request.newPlanId,revision:1,policyVersion:request.targetPolicyVersion,
            kind:blockOrdinal>1?'cycle':'program',preferences:structuredClone(request.preferences),weeks,
            ...(percentage?{legacyPercentageMigration:{activationBlocked:true,manifestFingerprint:percentage.reviewFingerprint,
                sessionCaps:request.weekContracts.flatMap((c,i)=>c.days.map(d=>({weekId:weeks[i].id,dayId:d.id,maximumSeconds:d.maximumSeconds})))}}:{})};
        if(percentage&&(!equal(mapping,percentage.proposal.mapping.map(m=>({weekId:m.weekId,legacyProgramId:m.legacyProgramId,
            legacyWeekIndex:m.legacyWeekIndex,legacyAbsoluteWeek:m.legacyAbsoluteWeek})))||
            weeks.reduce((n,w)=>n+w.audit.workingSets,0)!==percentage.proposal.totalWorkingSets))
            return fail('LEGACY_PERCENTAGE_CANDIDATE_MAPPING_MISMATCH');
        if(request.currentWeekMode==='include_remaining'){
            const scope=await reviewLegacyMigrationScope(capture,current,request),boundary=scope.proposal?.currentWeekBoundary;
            const first=plan.weeks[0];
            if(!boundary||mapping[0].legacyAbsoluteWeek!==boundary.absoluteWeek||percentage)
                return fail('PARTIAL_WEEK_BOUNDARY_UNRESOLVED');
            const initial=initializeCalendar(plan);
            if(initial.status!=='calendar_ready')return fail('PARTIAL_WEEK_CALENDAR_UNRESOLVED',initial);
            plan.calendar=initial.calendar;
            for(const r of boundary.resolutions){
                const entry=plan.calendar.entries.find(e=>e.weekId===first.id&&e.dayId===r.dayId);
                if(!entry)return fail('PARTIAL_WEEK_CALENDAR_UNRESOLVED',r.dayId);
                if(r.kind==='recorded_skip')Object.assign(entry,{status:'skipped',resolvedOn:r.date,
                    skipReason:'legacy_recorded_skip'});
                else Object.assign(entry,{status:'completed',date:r.date,completedOn:r.date,
                    workoutId:'legacy-log:'+r.legacyRecordId,legacyRecordId:r.legacyRecordId,legacyReplayVerified:false});
            }
            // The whole existing current week remains immutable; only the
            // unperformed sessions are eligible for new issuance.
            first.status=boundary.resolutions.some(r=>r.kind==='legacy_logged')?'issued':'planned';
            first.protectedSlotIds=[...new Set(first.sessions.flatMap(s=>s.exercises.map(e=>e.slotId)))];
            plan.legacyCurrentWeekBoundary=structuredClone(boundary);
            const today=boundary.resolutions.at(-1).date;
            if(!validateCalendar(plan)||calendarToday(plan,today).next?.dayId!==boundary.nextDayId)
                return fail('PARTIAL_WEEK_CALENDAR_CURSOR_MISMATCH');
        }
        if(!validatePlanHistory(plan))return fail('LEGACY_CANDIDATE_HISTORY_INVALID');
        const proposal={schemaVersion:1,sourceFingerprint:p.sourceFingerprint,
            normalizationFingerprint:normalized.reviewFingerprint,protectedThrough:normalized.proposal.protectedThrough,
            sourceId:cycle?p.cycleId:p.programId,plan,mapping,representationChanges:changes,
            sourcePreferences:cycle?structuredClone(source.cycle.nextEngineCycle?.baseConfig??null):structuredClone(source.program.config),
            activationBlocked:true,mayAutoApply:false};
        return {status:'legacy_candidate_review',proposal,approvalFingerprint:await fingerprint(proposal),mayAutoApply:false};
    }catch(error){return fail('LEGACY_CANDIDATE_FAILED',String(error?.message??error));}
}
