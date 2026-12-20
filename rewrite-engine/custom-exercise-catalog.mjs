import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {floorGluteBridgeDefinition,resolveExactCatalogRevision} from './catalog-revision.mjs';
import {trainingProfileIndex} from './training-profile.mjs';
import {independentExerciseEntry} from './independent-exercise-definition.mjs';
import {normalizePairs,validateCatalogPairs,samePairIntentAfterDoseChange} from './pair-policy.mjs';
import {visitPrescription,validReviewedRest,validReviewedPersonalMethodRest} from './prescription-policy.mjs';
import {selectProgressionMethod} from './progression-selection.mjs';
// Scope custom mappings to reviewed live additions, never global recipes.
export function liveCustomExerciseSnapshots(workspace,{includeIndependent=false}={}){
    const profile=trainingProfileIndex(workspace?.profileEvents);
    if(profile.status!=='training_profile_index_ready')return null;
    return profile.customExercises.filter(d=>!d.archived).flatMap(d=>{
        if(d.baseExerciseId===null){
            const entry=includeIndependent&&d.exerciseId.length<=80?independentExerciseEntry(d):null;
            return entry?[{schemaVersion:2,definition:structuredClone(d),entry}]:[];
        }
        const base=EXERCISES.find(e=>e.id===d.baseExerciseId);
        if(!base||base.flags?.barbell||base.flags?.bodyweight||d.exerciseId.length>80)return [];
        return [{schemaVersion:1,definition:structuredClone(d),entry:{...structuredClone(base),id:d.exerciseId,name:d.name,custom:true}}];
    });
}
// Separate prospective planning authority. These are explicitly reviewed
// budget points, not measured fatigue or automatic ranking estimates.
// The original independent Quick definition remains unchanged.
const fatigueDimensions=['systemic','axial','lowerBack','grip','shoulder','elbow','knee'];
export function independentPlannedSnapshot(snapshot,planning){
    if(snapshot?.schemaVersion!==2||!validLiveCustomSnapshot(snapshot,snapshot?.entry?.id)||
        !planning||Object.keys(planning).sort().join(',')!=='exerciseId,fatigue,policyVersion'||
        planning.policyVersion!=='authored-independent-fatigue-v1'||planning.exerciseId!==snapshot.entry.id||
        !planning.fatigue||Object.keys(planning.fatigue).sort().join(',')!==[...fatigueDimensions].sort().join(',')||
        fatigueDimensions.some(k=>!Number.isSafeInteger(planning.fatigue[k])||planning.fatigue[k]<0||planning.fatigue[k]>10)||
        planning.fatigue.systemic<1)return null;
    return {schemaVersion:3,definition:structuredClone(snapshot.definition),planning:structuredClone(planning),
        entry:{...structuredClone(snapshot.entry),fatigue:structuredClone(planning.fatigue)}};
}
export function validLiveCustomSnapshot(s,id){
    const d=s?.definition,e=s?.entry;
    if(s?.schemaVersion===3){
        const base=independentExerciseEntry(d);
        if(!base||Object.keys(s).sort().join(',')!=='definition,entry,planning,schemaVersion')return false;
        const derived=independentPlannedSnapshot({schemaVersion:2,definition:d,entry:base},s.planning);
        return !!derived&&d.exerciseId===id&&JSON.stringify(derived)===JSON.stringify(s);
    }
    if(s?.schemaVersion===2)return typeof id==='string'&&id.startsWith('custom:')&&id.length<=80&&d?.exerciseId===id&&d.archived===false&&
        typeof d.eventId==='string'&&d.eventId.length>0&&!!independentExerciseEntry(d)&&JSON.stringify(e)===JSON.stringify(independentExerciseEntry(d));
    return s?.schemaVersion===1&&typeof id==='string'&&id.startsWith('custom:')&&d?.exerciseId===id&&d.archived===false&&
        typeof d.eventId==='string'&&d.eventId.length>0&&typeof d.baseExerciseId==='string'&&!d.baseExerciseId.startsWith('custom:')&&
        e?.id===id&&e.name===d.name&&e.custom===true&&e.flags?.barbell===false&&e.flags?.bodyweight===false&&
        typeof e.movementFamily==='string'&&Array.isArray(e.equipment)&&!!e.muscles&&typeof e.muscles==='object';
}
// Freestyle initially supports explicitly mapped, loaded isolation movements.
export function validFreestyleCustomSnapshot(snapshot,id){
    if(!validLiveCustomSnapshot(snapshot,id)||snapshot.entry.flags?.compound!==false)return false;
    if(snapshot.schemaVersion===2)return true;
    const base=EXERCISES.find(e=>e.id===snapshot.definition.baseExerciseId);
    return !!base&&base.flags?.compound===false&&base.flags?.barbell===false&&base.flags?.bodyweight===false&&
        JSON.stringify(snapshot.entry)===JSON.stringify({...base,id,name:snapshot.definition.name,custom:true});
}
export function freestyleCatalogEntry(workspace,id){
    const canonical=EXERCISES.find(e=>e.id===id);
    if(canonical)return {entry:canonical};
    const customCatalog=(liveCustomExerciseSnapshots(workspace,{includeIndependent:true})??[]).find(s=>s.entry.id===id);
    return validFreestyleCustomSnapshot(customCatalog,id)?{entry:customCatalog.entry,customCatalog}:null;
}
export function mergeHistoricalCustomCatalog(canonical,workouts){
    const catalog=[...canonical],seen=new Map(catalog.map(e=>[e.id,e]));
    const doseShape=e=>({movementFamily:e.movementFamily,legacyPart:e.legacyPart,legacySubregion:e.legacySubregion,muscles:e.muscles});
    for(const w of workouts)for(const ex of [...(w.issuance?.exercises??[]),...(w.liveAddedExercises??[])]){
        const id=ex.identity.exerciseId;if(!id.startsWith('custom:'))continue;
        if(!validLiveCustomSnapshot(ex.customCatalog,id))return null;
        const entry=ex.customCatalog.entry,prior=seen.get(id);
        if(prior){if(!prior.custom||JSON.stringify(doseShape(prior))!==JSON.stringify(doseShape(entry)))return null;}
        else{catalog.push(structuredClone(entry));seen.set(id,entry);}
    }
    return catalog;
}

// Exact plan-local extension; never mutate the canonical catalog.
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const customId=id=>typeof id==='string'&&id.startsWith('custom:');
export function planCustomCatalog(plan,canonical=EXERCISES){
    const snapshots=plan?.customCatalogSnapshots;
    if(snapshots===undefined)return Array.isArray(canonical)&&!canonical.some(e=>customId(e?.id))?canonical:null;
    if(!Array.isArray(snapshots)||!snapshots.length||snapshots.length>30)return null;
    const ids=new Set(),entries=[];
    for(const s of snapshots){
        const id=s?.entry?.id,base=EXERCISES.find(e=>e.id===s?.definition?.baseExerciseId);
        if(!validLiveCustomSnapshot(s,id)||ids.has(id)||(s.schemaVersion!==3&&(!base||base.flags?.compound!==false||
            !equal(s.entry,{...base,id,name:s.definition.name,custom:true}))))return null;
        ids.add(id);entries.push(structuredClone(s.entry));
    }
    const expanded=[...EXERCISES,...entries];
    if(equal(canonical,EXERCISES)||equal(canonical,expanded))return expanded;
    // When the canonical catalog is eventually appended, a reconstruction
    // may still explicitly supply the exact previous complete catalog.
    // No arbitrary prefix or different custom snapshot is authorized.
    const addition=floorGluteBridgeDefinition();
    if(equal(EXERCISES.at(-1),addition)){
        const old=EXERCISES.slice(0,-1),oldExpanded=[...old,...entries];
        if(equal(canonical,old)||equal(canonical,oldExpanded))return oldExpanded;
    }
    return null;
}
// Historical recipe restoration only. Validate saved personal definitions
// against the actual base movements, then require exact custom suffix and
// the original complete recipe hash. This never admits a new custom row.
export async function resolveSavedCustomCatalogRevision(plan,catalog,expectedFingerprint,fingerprint){
    const verified=planCustomCatalog(plan);
    if(!verified||!validPlannedCustomRows(plan)||!Array.isArray(catalog))return null;
    const entries=plan.customCatalogSnapshots.map(s=>s.entry);
    const incoming=catalog.filter(e=>customId(e?.id));
    if(incoming.length&&!equal(incoming,entries))return null;
    const expanded=incoming.length?catalog:[...catalog,...entries];
    if(!equal(expanded.slice(-entries.length),entries))return null;
    const exact=await resolveExactCatalogRevision(expanded,expectedFingerprint,fingerprint,{verifiedCustomEntries:entries});
    if(!exact)return null;
    // A historical recipe must use the validated canonical base and
    // snapshot entries; an exact fingerprint alone is not catalog authority.
    const validated=planCustomCatalog(plan,exact);
    return validated&&equal(validated,exact)?exact:null;
}
// Explicit independent guided authority: either maintenance-only or an
// explicitly opted-in recovery/restoration trio. No exercise, split,
// frequency, automatic minor, or unrestricted phase authority.
export function independentGuidedPermissions(c){
    const p=c?.permissions;
    return c?.preset==='guided'&&!!p&&c.minorAutoEnabled===undefined&&
        ['exercises','split','frequency'].every(k=>p[k]===false)&&
        (['volume','deload','phase'].every(k=>p[k]===false)||
         ['volume','deload','phase'].every(k=>p[k]===true));
}
// Explicit authored rotation is a separate bounded authority from generic
// automatic programming. Every renewed block must be the exact original
// phase prescription, with one durable decision and completed evidence.
export function independentAuthoredRotationHistory(plan){
    const weeks=plan?.weeks,phases=plan?.constructionRecipe?.input?.phases,
        sequence=['hypertrophy_accumulation','strength_accumulation','peak'];
    if(!Array.isArray(weeks)||!plan.continuous||plan.continuous.permissions?.phase!==true||
        plan.archivedBlocks?.length||!plan.customCatalogSnapshots?.some(s=>s.schemaVersion===3)||
        phases&&(!equal(phases.map(p=>p.phase),sequence)||phases.some(p=>!Number.isSafeInteger(p.weeks)||p.weeks<2||p.weeks>12)))
        return null;
    const blocks=[];
    for(const w of weeks){
        const last=blocks.at(-1);
        if(last?.[0].blockId===w.blockId)last.push(w);else blocks.push([w]);
    }
    if(blocks.length<3||!equal(blocks.slice(0,3).map(b=>b[0].phase),sequence)||
        blocks.slice(0,3).some((block,i)=>block.length<2||block.length>(i===2?3:12)||
            phases&&(block[0].blockId!==phases[i].id||block.length!==phases[i].weeks)||
            block.some((w,j)=>w.weekInBlock!==j+1||w.phase!==sequence[i]||w.coachPhaseDecision||
                w.coachRecoveryDecision||w.coachMaintenanceDecision)))return null;
    const original=blocks.slice(0,3),rounds=[],interludes=[],decisionBlocks=[];
    let start=original.flat().length,tailIndex=start,lastRevision=0,lastAsOf=0;
    for(let i=3;i<blocks.length;i++){
        const block=blocks[i],w=block[0],d=w.coachPhaseDecision;
        if(!d){
            // Reviewed recovery and exact productive bridges never advance
            // the authored phase cursor. Validate their own chronology and
            // require full replay before a later phase is authorized.
            const recovery=w.coachRecoveryDecision,maintenance=w.coachMaintenanceDecision,
                q=recovery??maintenance,prior=weeks.slice(start-2,start),exit=prior[1],baseline=prior[0];
            const revision=recovery?.nativeReplay?.sourcePlanRevision??maintenance?.sourcePlanRevision;
            if(!phases||block.length!==1||interludes.length>=16||!q||!!recovery===!!maintenance||
                w.weekInBlock!==1||prior.length!==2||weeks.slice(0,start).some(x=>x.status!=='completed')||
                !Number.isSafeInteger(revision)||revision<=lastRevision||!Number.isSafeInteger(q.asOf)||q.asOf<=lastAsOf||
                q.sourceWeekId!==exit.id||exit.phase==='peak'||w.phase==='peak')return null;
            if(recovery){
                if(q.policyVersion!=='coach-recovery-decision-v1'||!q.nativeReplay||
                    q.fromPhase!==exit.phase||q.nextPhase!==w.phase||
                    !equal(q.evidenceWeekIds,prior.map(x=>x.id))||
                    (q.action==='review_recovery_week'?
                        w.phase!=='recovery'||!['hypertrophy_accumulation','strength_accumulation'].includes(exit.phase)||baseline.phase!==exit.phase:
                        q.action!=='review_productive_restoration'||exit.phase!=='recovery'||w.phase!==baseline.phase))return null;
            }else{
                const bridge=q.action==='review_evidence_maintenance';
                if(q.policyVersion!=='coach-maintenance-decision-v1'||!['review_maintain_structure','review_evidence_maintenance'].includes(q.action)||
                    !['hypertrophy_accumulation','strength_accumulation'].includes(w.phase)||w.phase!==exit.phase||
                    !equal(q.evidenceWeekIds,(bridge?[exit]:prior).map(x=>x.id))||
                    (bridge?exit.coachRecoveryDecision?.action!=='review_productive_restoration'||baseline.phase!=='recovery':baseline.phase!==exit.phase)||
                    !equal(w.sessions,exit.sessions)||!equal(w.protectedSlotIds,exit.protectedSlotIds)||
                    !equal(w.exerciseSwapSelections??[],exit.exerciseSwapSelections??[])||
                    !equal(w.audit.ledgers.map(t=>[t.id,t.actual]).sort(),exit.audit.ledgers.map(t=>[t.id,t.actual]).sort()))return null;
            }
            interludes.push(block);decisionBlocks.push(block);start+=block.length;
            lastRevision=revision;lastAsOf=q.asOf;
            continue;
        }
        if(!phases||rounds.length>=8)return null;
        const phaseIndex=(3+rounds.length)%3;
        const expected=original[phaseIndex],prior=weeks.slice(start-2,start),native=d.nativeReplay;
        if(block.length!==expected.length||d.policyVersion!=='coach-phase-decision-v1'||!native||
            !Number.isSafeInteger(native.sourcePlanRevision)||native.sourcePlanRevision<=lastRevision||
            !Number.isSafeInteger(d.asOf)||d.asOf<=lastAsOf||prior.length!==2||
            prior.some(w=>w.status!=='completed'||w.phase!==d.fromPhase)||
            weeks.slice(0,start).some(w=>w.status!=='completed')||
            d.sourceWeekId!==prior[1].id||!equal(d.evidenceWeekIds,prior.map(w=>w.id))||
            d.nextPhase!==expected[0].phase||d.fromPhase!==original[(phaseIndex+2)%3][0].phase||
            block.some((w,j)=>w.phase!==expected[j].phase||w.weekInBlock!==j+1||
                w.coachRecoveryDecision||w.coachMaintenanceDecision||j>0&&w.coachPhaseDecision||
                !equal(w.sessions,expected[j].sessions)||!equal(w.audit,expected[j].audit)||
                !equal(w.protectedSlotIds,expected[j].protectedSlotIds)||
                !equal(w.exerciseSwapSelections??[],expected[j].exerciseSwapSelections??[])))return null;
        rounds.push(block);decisionBlocks.push(block);start+=block.length;tailIndex=start;
        lastRevision=native.sourcePlanRevision;lastAsOf=d.asOf;
    }
    const recent=weeks.slice(-2);
    return {original,rounds,interludes,decisionBlocks,tailIndex,atBoundary:start===weeks.length&&
        recent.length===2&&recent[0].phase===recent[1].phase&&recent[1].phase!=='recovery',
        nextIndex:(3+rounds.length)%3};
}
export function independentMaintenanceScope(plan){
    const c=plan?.continuous,p=plan?.preferences;
    if(!plan?.customCatalogSnapshots?.some(s=>s.schemaVersion===3)||
        !independentGuidedPermissions(c)||p?.phaseStrategy||p?.goal&&p.goal!=='manual'||
        (!plan.constructionRecipe?false:plan.constructionRecipe.kind!=='explicit')||
        plan.archivedBlocks?.length||plan.futureBlockIntent||plan.peakEvent||
        !Array.isArray(plan.weeks)||!plan.weeks.length)return false;
    const weeks=plan.weeks,phases=plan.constructionRecipe?.input?.phases;
    const hasPeak=weeks.some(w=>w.phase==='peak'),rotation=hasPeak?independentAuthoredRotationHistory(plan):null;
    if(hasPeak&&!rotation||!hasPeak&&weeks.some(w=>w.coachPhaseDecision))return false;
    const originalCount=rotation?rotation.original.flat().length:0;
    const actualLedger=w=>w.audit.ledgers.map(t=>[t.id,t.actual]).sort();
    return weeks.every((w,i)=>{
        if(w.audit?.status!=='pass'||w.reviewedPairEdit||w.reviewedExerciseOrder||
            w.volumeExperiment||w.volumeExperimentResolution||w.amplifierSuspension||w.amplifierRestoration||
            !w.sessions.every(s=>!s.executionGroups?.length&&s.exercises.every(e=>
                !e.userOwned&&!e.protected&&!e.reviewedPrescription&&
                (e.prescription?.role==='hypertrophy_isolation'||!customId(e.exerciseId)&&
                    (e.prescription?.role==='hypertrophy_compound'||['strength_accumulation','peak','recovery'].includes(w.phase)&&
                    ['primary_strength','secondary_strength'].includes(e.prescription?.role)))&&
                ['double','dynamic'].includes(e.prescription.progressionMethod)&&!e.prescription.restAdjustment&&
                !e.prescription.advancedTechnique&&!e.prescription.percentageProtocol&&!e.prescription.strengthScheme&&
                !e.prescription.straightCurve&&!e.prescription.legacyAdvancedProgression&&!e.prescription.legacyPercentageReference&&
                !e.prescription.legacyEffortProfile&&!e.prescription.manualRirRange&&
                e.prescription.owner!=='manual'&&e.prescription.progressionSelection?.source!=='manual'&&
                !Object.values(e.prescription.ownership??{}).includes('user')&&e.sets>=2)))return false;
        const decision=w.coachRecoveryDecision,prior=weeks[i-1],baseline=weeks[i-2];
        // Complete original and reviewed rotation blocks have already
        // passed exact structural comparison; retain all row guards above.
        if(rotation&&[...rotation.original,...rotation.rounds].some(block=>block.includes(w)))return true;
        if(w.coachPhaseDecision)return false;
        if(!decision){
            if(!['hypertrophy_accumulation','strength_accumulation',...(hasPeak?['peak']:[])].includes(w.phase)||prior?.phase==='recovery')return false;
            if(!prior||prior.phase===w.phase)return true;
            // Only the original explicitly reviewed phase boundary may
            // change phase; a generated maintenance round never may.
            const phases=plan.constructionRecipe?.input?.phases;
            return !w.coachMaintenanceDecision&&(
                prior.phase==='hypertrophy_accumulation'&&w.phase==='strength_accumulation'&&
                (!phases||[2,3].includes(phases.length)&&phases[1].id===w.blockId&&phases[1].phase===w.phase)||
                hasPeak&&i<originalCount&&prior.phase==='strength_accumulation'&&w.phase==='peak'&&
                (!phases||phases[2].id===w.blockId&&phases[2].phase===w.phase));
        }
        if(!c.permissions.deload||i<2||!prior||!baseline||prior.status!=='completed'||baseline.status!=='completed'||
            decision.policyVersion!=='coach-recovery-decision-v1'||decision.sourceWeekId!==prior.id||
            decision.fromPhase!==prior.phase||decision.nextPhase!==w.phase||
            !equal(decision.evidenceWeekIds,[baseline.id,prior.id])||
            decision.temporaryAccessoryOmissions||decision.restoredTemporaryAccessoryOmissions||
            !equal(w.protectedSlotIds,prior.protectedSlotIds))return false;
        if(w.phase==='recovery')return decision.action==='review_recovery_week'&&
            ['hypertrophy_accumulation','strength_accumulation'].includes(prior.phase)&&baseline.phase===prior.phase&&
            w.sessions.length===prior.sessions.length&&prior.sessions.every((s,j)=>{
                const t=w.sessions[j];
                return t.dayId===s.dayId&&t.exercises.length===s.exercises.length&&
                    s.exercises.every((e,k)=>reviewedPersonalRecoveryRow(e,t.exercises[k]));
            })&&w.audit.workingSets*100>=prior.audit.workingSets*50&&
            w.audit.workingSets*100<=prior.audit.workingSets*75;
        return ['hypertrophy_accumulation','strength_accumulation'].includes(w.phase)&&decision.action==='review_productive_restoration'&&
            prior.phase==='recovery'&&baseline.phase===w.phase&&
            equal(w.sessions,baseline.sessions)&&equal(actualLedger(w),actualLedger(baseline));
    });
}
export function reviewPlannedCustomCatalog(workspace,source,construction){
    const input=construction?.input,catalog=input?.catalog;
    if(!Array.isArray(catalog))return {status:'custom_scope_unresolved'};
    const ids=catalog.filter(e=>customId(e?.id)).map(e=>e.id);
    const independentChoices=input.independentPlanningChoices;
    if(independentChoices!==undefined&&(!Array.isArray(independentChoices)||!independentChoices.length||
        independentChoices.length>30||new Set(independentChoices.map(q=>q?.exerciseId)).size!==independentChoices.length||
        independentChoices.some(q=>!ids.includes(q?.exerciseId))||construction.kind!=='explicit'||
        source?.continuous&&!independentMaintenanceScope(source)||source&& !equal(independentChoices,source.constructionRecipe?.input.independentPlanningChoices)))
        return {status:'custom_scope_unresolved'};
    if(source?.customCatalogSnapshots?.some(s=>s.schemaVersion===3)&&!independentChoices)
        return {status:'custom_scope_unresolved'};
    if(!ids.length&&!source?.customCatalogSnapshots)return input.personalExerciseChoices?.length?
        {status:'custom_scope_unresolved'}:{status:'custom_scope_ready',snapshots:null};
    if(construction.kind==='automatic'){
        // Automatic intent never ranks personal definitions. Existing
        // reviewed protected rows are the only automatic reconstruction source.
        if(source){
            const snapshots=source.customCatalogSnapshots;
            if(!snapshots||workspace.activeWorkout||!validPlannedCustomRows(source)||
                !equal(planCustomCatalog(source,catalog),catalog)||
                !equal(input.personalExerciseChoices??[],source.constructionRecipe?.input.personalExerciseChoices??[]))
                return {status:'custom_scope_unresolved'};
            return {status:'custom_scope_ready',snapshots:structuredClone(snapshots)};
        }
        const choices=input.personalExerciseChoices,available=liveCustomExerciseSnapshots(workspace);
        if(workspace.activeWorkout||!Array.isArray(choices)||!choices.length||choices.length>30||
            !available||new Set(choices.map(x=>x?.baseExerciseId)).size!==choices.length||
            !equal(choices.map(x=>x?.exerciseId),ids))return {status:'custom_scope_unresolved'};
        const snapshots=choices.map(x=>available.find(s=>s.entry.id===x?.exerciseId&&s.definition.baseExerciseId===x?.baseExerciseId));
        if(snapshots.some(x=>!x)||!equal(planCustomCatalog({customCatalogSnapshots:snapshots}),catalog)||
            choices.some(x=>Object.keys(x).sort().join(',')!=='baseExerciseId,exerciseId'||
                input.excludedExerciseIds?.some(id=>id===x.baseExerciseId||id===x.exerciseId)))
            return {status:'custom_scope_unresolved'};
        return {status:'custom_scope_ready',snapshots:structuredClone(snapshots)};
    }
    // Strength continuation is not a general new explicit personal plan.
    // Only a completed, already verified continuous strength boundary (or
    // its immediate recovery exit) may supply the one-week source roster.
    const history=source?[...(source.archivedBlocks??[]).flatMap(b=>b.weeks),...source.weeks]:[];
    const exit=history.at(-1),productive=exit?.phase==='recovery'?history.at(-2):exit;
    const strengthContinuation=!!source?.continuous&&input.phases?.length===1&&input.phases[0].weeks===1&&
        productive?.phase==='strength_accumulation'&&productive.status==='completed'&&exit?.status==='completed'&&
        validPlannedCustomRows(source);
    // Finite, explicitly authored independent isolation can accompany
    // ordinary canonical strength work. It is not a main strength lift,
    // an automatic ranking candidate or a permission to adapt phases.
    const finiteIndependentStrength=!!independentChoices?.length&&!source?.archivedBlocks?.length&&
        (!source?.continuous||independentMaintenanceScope(source)&&
            equal(input.phases,source.constructionRecipe?.input?.phases));
    // A finite authored peak is deliberately separate from autonomous
    // phase rotation. Preserve the exact strength roster; independently
    // audit the realized taper below before admitting the saved program.
    const finiteIndependentPeak=finiteIndependentStrength&&
        Array.isArray(input.phases)&&equal(input.phases.map(p=>p.phase),
            ['hypertrophy_accumulation','strength_accumulation','peak'])&&
        Number.isSafeInteger(input.phases[2].weeks)&&input.phases[2].weeks>=2&&input.phases[2].weeks<=3;
    if(construction.kind!=='explicit'||workspace.activeWorkout||!ids.length||
        !Array.isArray(input.phases)||input.phases.some(p=>!['foundation','hypertrophy_accumulation','mixed_accumulation',...(source?.continuous?['recovery']:[]),...(strengthContinuation||finiteIndependentStrength?['strength_accumulation']:[]),...(finiteIndependentPeak?['peak']:[])].includes(p.phase)||!Array.isArray(p.visits)))
        return {status:'custom_scope_unresolved'};
    const available=source?.customCatalogSnapshots??(liveCustomExerciseSnapshots(workspace,{includeIndependent:!!independentChoices})??[])
        .flatMap(s=>s.schemaVersion===2?[independentPlannedSnapshot(s,independentChoices?.find(q=>q.exerciseId===s.entry.id))].filter(Boolean):[s]);
    if(!available)return {status:'custom_scope_unresolved'};
    const snapshots=ids.map(id=>available.find(s=>s.entry.id===id));
    if(snapshots.some(s=>!s)||source?.customCatalogSnapshots&&!equal(snapshots,source.customCatalogSnapshots)||
        !equal(planCustomCatalog({customCatalogSnapshots:snapshots},source?catalog:EXERCISES),catalog))return {status:'custom_scope_unresolved'};
    if(!equal(snapshots.filter(s=>s.schemaVersion===3).map(s=>s.planning),independentChoices??[]))
        return {status:'custom_scope_unresolved'};
    if(finiteIndependentStrength&&input.phases.some(p=>['strength_accumulation','peak'].includes(p.phase)&&
        p.visits.some(v=>customId(v.exerciseId)&&(snapshots.find(s=>s.entry.id===v.exerciseId)?.schemaVersion!==3||
            v.progressionSelection!==undefined||v.reviewedRestSeconds!==undefined||v.effortContext!==undefined))))
        return {status:'custom_scope_unresolved'};
    const visits=input.phases.flatMap(p=>p.visits.filter(v=>customId(v.exerciseId)));
    if(ids.some(id=>!visits.some(v=>v.exerciseId===id))||visits.some(v=>{
        const snapshot=snapshots.find(s=>s.entry.id===v.exerciseId);
        return !snapshot||input.excludedExerciseIds?.includes(snapshot.definition.baseExerciseId)||
            snapshot.schemaVersion===3&&(v.requiredSets!==v.maximumSets||v.minimumVisitSets<2||
                !Number.isSafeInteger(v.minimumVisitSets)||v.progressionSelection?.source==='manual'||v.exclusiveGroup!==undefined)||

            v.role!=='hypertrophy_isolation'||v.requiredSets<2||v.techniqueType!==undefined||v.strengthStyle!==undefined||v.percentage!==undefined;
    })||input.phases.some(p=>(p.pairs??[]).some(g=>g.optionIds?.some(id=>p.visits.some(v=>v.id===id&&customId(v.exerciseId))))))
        return {status:'custom_scope_unresolved'};
    return {status:'custom_scope_ready',snapshots:structuredClone(snapshots)};
}
// A recorded choice owns movement identity, not a manually authored dose.
// Only this narrow category can participate in reviewed temporary recovery.
export function isPersonalSelection(e,w){
    const p=e?.prescription;
    return !!p&&customId(e.exerciseId)&&w?.protectedSlotIds?.includes(e.slotId)&&
        w.exerciseSwapSelections?.some(x=>x.policyVersion==='exercise-swap-selection-v1'&&x.slotId===e.slotId&&x.exerciseId===e.exerciseId)===true&&
        !e.userOwned&&!e.protected&&p.owner!=='manual'&&p.progressionSelection?.source!=='manual'&&
        !Object.values(p.ownership??{}).includes('user')&&!p.restAdjustment&&!p.advancedTechnique&&!p.strengthScheme&&!p.straightCurve&&!p.percentageProtocol;
}
// A week-local rest choice is permitted only in a first, exact explicit
// productive block, never at its renewal boundary. This preserves Coach's
// separate phase/recovery authority and all recorded identity locks.
export function continuousPersonalRestScope(plan,week){
    return !!plan?.continuous&&!!plan.customCatalogSnapshots&&!plan.archivedBlocks?.length&&!plan.futureBlockIntent&&
        plan.constructionRecipe?.kind==='explicit'&&plan.constructionRecipe.input?.phases?.length===1&&
        plan.constructionRecipe.input.phases[0].phase==='hypertrophy_accumulation'&&
        plan.weeks.length===plan.constructionRecipe.input.phases[0].weeks&&
        plan.weeks.every(w=>w.blockId===plan.weeks[0].blockId&&w.phase==='hypertrophy_accumulation'&&!w.coachPhaseDecision&&!w.coachRecoveryDecision)&&
        plan.weeks.slice(0,-1).some(w=>w.id===week?.id);
}
export function continuousPersonalRestSelection(week,session,row){
    const p=row?.prescription;
    if(!p||week?.status!=='planned'||p.role!=='hypertrophy_isolation'||!['double','dynamic'].includes(p.progressionMethod)||
        session.executionGroups?.some(g=>g.optionIds.includes(row.slotId)))return false;
    const base=structuredClone(row);
    // Only the exact method-only review may coexist with an interior
    // rest choice. Project its ownership out of identity eligibility,
    // not the persisted row. Independent recipe replay is still required.
    if(row.reviewedPrescription){
        const q=row.reviewedPrescription,selection=p.progressionSelection;
        if(row.userOwned!==true||row.protected||q.policyVersion!=='reviewed-program-prescription-v1'||
            q.progression!=='engine'||q.method!==p.progressionMethod||
            Object.keys(q).sort().join(',')!=='method,policyVersion,progression'||
            selection?.status!=='method_selected'||selection.method!==q.method||selection.source!=='manual'||
            selection.reason!=='EXPLICIT_METHOD_RETAINED'||Object.keys(selection).sort().join(',')!=='method,reason,source,status'||
            p.loadingMode!=='external_load')return false;
        delete base.reviewedPrescription;delete base.userOwned;delete base.prescription.progressionSelection;
    }
    if(p.restAdjustment){
        if(!(validReviewedRest(p)||validReviewedPersonalMethodRest(week,row))||Object.keys(p.restAdjustment).sort().join(',')!=='policyVersion,referenceSeconds,source')return false;
        base.prescription.restSeconds=p.restAdjustment.referenceSeconds;delete base.prescription.restAdjustment;
    }
    return isPersonalSelection(base,week);
}
// A method-only review may temporarily project out its exact recorded
// identity lock for eligibility. It never returns or writes a changed
// executable row. The caller must still replay the exact saved recipe.
export function continuousPersonalMethodReviewWeek(plan,week,session,row){
    if(!continuousPersonalRestScope(plan,week)||!row||row.reviewedPrescription||
        !continuousPersonalRestSelection(week,session,row))return null;
    return {...week,protectedSlotIds:week.protectedSlotIds.filter(id=>id!==row.slotId)};
}
export function reviewedPersonalRecoveryRow(productive,recovery){
    const p=productive?.prescription,q=recovery?.prescription;
    return !!p&&!!q&&productive.slotId===recovery.slotId&&productive.exerciseId===recovery.exerciseId&&
        productive.activeSeconds===recovery.activeSeconds&&productive.setupSeconds===recovery.setupSeconds&&
        recovery.sets===Math.max(2,Math.ceil(productive.sets*.5))&&
        q.rir===5&&q.role===p.role&&q.restSeconds===p.restSeconds&&q.progressionMethod===p.progressionMethod&&
        equal(q.progressionSelection??null,p.progressionSelection??null)&&equal(q.loadingMode??null,p.loadingMode??null);
}
// Cross-phase personal selection owns exact identity, not the old
// phase's effort curve. Verify the full ordinary destination prescription
// independently of the allocator; do not accept manually owned changes.
export function reviewedPersonalStrengthRow(source,sourceWeek,target,targetWeek,blockWeeks,entry){
    const destination=targetWeek.phase,sourcePhase=sourceWeek.phase;
    const validTransition=sourcePhase==='hypertrophy_accumulation'&&destination==='strength_accumulation'||
        sourcePhase==='strength_accumulation'&&['peak','hypertrophy_accumulation'].includes(destination);
    const sets=destination==='peak'?Math.max(2,Math.ceil(source?.sets*.67)):source?.sets;
    if(!entry||entry.id!==source?.exerciseId||!isPersonalSelection(source,sourceWeek)||
        !validTransition||target.slotId!==source.slotId||target.exerciseId!==source.exerciseId||target.sets!==sets||
        target.sets<2||target.activeSeconds!==source.activeSeconds||target.setupSeconds!==source.setupSeconds||
        !source.prescription.effortContext)return false;
    const p=visitPrescription(entry,'hypertrophy_isolation',targetWeek.phase,targetWeek.weekInBlock,blockWeeks,source.prescription.effortContext);
    if(!p)return false;
    const selection=selectProgressionMethod({exercise:entry,role:p.role,phase:targetWeek.phase,
        experience:source.prescription.effortContext.experience,loadingMode:'external_load',requestedMethod:'auto',
        reps:p.reps,blockWeeks});
    if(selection.status!=='method_selected'||!['double','dynamic'].includes(selection.method))return false;
    return equal(target,{...source,prescription:{...p,progressionMethod:selection.method,progressionSelection:selection,loadingMode:'external_load'}});
}
export function validPlannedCustomRows(plan){
    const history=[...(plan?.archivedBlocks??[]).flatMap(b=>b.weeks),...(plan?.weeks??[])];
    const rows=history.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>customId(e.exerciseId)).map(e=>({w,s,e}))));
    const reviewedRecovery=({w,s,e})=>{
        const prior=history[history.indexOf(w)-1],decision=w.coachRecoveryDecision;
        const source=prior?.sessions.find(d=>d.dayId===s.dayId)?.exercises.find(x=>x.slotId===e.slotId);
        return !!plan.continuous&&decision?.policyVersion==='coach-recovery-decision-v1'&&decision.action==='review_recovery_week'&&
            decision.sourceWeekId===prior?.id&&decision.nextPhase==='recovery'&&prior.phase!=='recovery'&&
            isPersonalSelection(source,prior)&&isPersonalSelection(e,w)&&reviewedPersonalRecoveryRow(source,e);
    };
    if(!rows.length)return plan?.customCatalogSnapshots===undefined;
    if(!planCustomCatalog(plan)||plan.continuous&&plan.customCatalogSnapshots.some(s=>s.schemaVersion===3)&&!independentMaintenanceScope(plan))return false;
    const ids=new Set(plan.customCatalogSnapshots.map(s=>s.entry.id));
    const catalog=new Map(planCustomCatalog(plan).map(e=>[e.id,e]));
    const validPersonalPair=({w,s,e})=>{
        const groups=(s.executionGroups??[]).filter(g=>g.optionIds.includes(e.slotId));
        if(!groups.length)return true;
        if(w.reviewedPairEdit!==true||groups.length!==1)return false;
        const g=groups[0],members=g.optionIds.map(id=>s.exercises.find(x=>x.slotId===id));
        if(members.some(x=>!x||x.sets<2||x.prescription.role!=='hypertrophy_isolation'||x.prescription.advancedTechnique||
            x.prescription.percentageProtocol||x.prescription.legacyPercentageReference||x.prescription.legacyAdvancedProgression||
            x.prescription.strengthScheme||x.prescription.straightCurve||x.prescription.owner==='manual'))return false;
        const i=s.exercises.findIndex(x=>x.slotId===g.optionIds[0]);
        if(i<0||s.exercises[i+1]?.slotId!==g.optionIds[1])return false;
        const spec={id:g.id,kind:g.kind,optionIds:g.optionIds,...(g.kind==='superset'?{transitionSeconds:g.schedule?.transitionSeconds}:{})};
        const policy=w.constructionLimits?.swapPolicy;
        if(!policy?.pairs?.some(x=>equal(x,spec)))return false;
        const visits=members.map(x=>({id:x.slotId,dayId:s.dayId,exerciseId:x.exerciseId,role:x.prescription.role,
            requiredSets:x.sets,maximumSets:x.sets,activeSeconds:x.activeSeconds,restSeconds:x.prescription.restSeconds,
            barbell:catalog.get(x.exerciseId)?.flags?.barbell}));
        const compiled=normalizePairs([spec],visits);
        return compiled.status==='pairs_ready'&&equal(compiled.pairs[0],g)&&
            validateCatalogPairs({allowSupersets:policy.allowSupersets,pairs:[spec]},visits,catalog).status==='pairs_ready';
    };
    const reviewedStrength=({w,s,e})=>{
        const block=history.filter(p=>p.blockId===w.blockId),decision=block[0]?.coachPhaseDecision,
            boundary=history[history.indexOf(block[0])-1];
        if(!plan.continuous||decision?.policyVersion!=='coach-phase-decision-v1'||
            decision.sourceWeekId!==boundary?.id||boundary.status!=='completed'||decision.fromPhase!==boundary.phase||
            decision.nextPhase!==w.phase||!isPersonalSelection(e,w))return false;
        // Restore from the productive strength block, not the taper.
        const prior=boundary.phase==='peak'&&w.phase==='hypertrophy_accumulation'?
            history.slice(0,history.findIndex(p=>p.blockId===boundary.blockId)).findLast(p=>p.phase!=='recovery'):boundary;
        if(!prior)return false;
        const hasGroups=[boundary,prior,w].some(week=>week.sessions.some(d=>d.executionGroups?.length));
        const exactIntent=(before,after)=>before.sessions.length===after.sessions.length&&before.sessions.every(d=>{
            const next=after.sessions.find(x=>x.dayId===d.dayId);
            return next&&samePairIntentAfterDoseChange(d,next,{allowPhaseTimingChange:true});
        });
        const exactPairDose=(before,after,taper)=>before.sessions.every(d=>(d.executionGroups??[]).every(g=>g.optionIds.every(id=>{
            const a=d.exercises.find(x=>x.slotId===id),b=after.sessions.find(x=>x.dayId===d.dayId)?.exercises.find(x=>x.slotId===id);
            return a&&b&&a.prescription.role==='hypertrophy_isolation'&&b.prescription.role==='hypertrophy_isolation'&&
                a.exerciseId===b.exerciseId&&a.sets>=2&&b.sets===(taper?Math.max(2,Math.ceil(a.sets*.67)):a.sets);
        })));
        const pairedStrength=hasGroups&&[boundary,prior,w].every(x=>x.reviewedPairEdit===true)&&
            exactIntent(boundary,w)&&exactIntent(prior,w)&&exactPairDose(prior,w,w.phase==='peak')&&
            (boundary===prior||exactIntent(prior,boundary)&&exactPairDose(prior,boundary,true));
        if(hasGroups&&!pairedStrength)return false;
        const source=prior?.sessions.find(d=>d.dayId===s.dayId)?.exercises.find(x=>x.slotId===e.slotId);
        return !!prior&&prior.status==='completed'&&(pairedStrength||prior.sessions.every(d=>!d.executionGroups?.length))&&
            reviewedPersonalStrengthRow(source,prior,e,w,block.length,catalog.get(e.exerciseId));
    };
    // A one-week ordinary strength maintenance/restoration is the exact
    // executable productive prescription, not another phase decision.
    // The full roster, order, groups and personal locks must be identical.
    // Each prior personal row is independently validated by rows.every.
    const reviewedStrengthContinuation=({w,e})=>{
        if(!plan.continuous||w.phase!=='strength_accumulation'||w.weekInBlock!==1||w.coachPhaseDecision||
            history.filter(x=>x.blockId===w.blockId).length!==1)return false;
        const index=history.indexOf(w),exit=history[index-1],restoring=exit?.phase==='recovery',
            prior=restoring?history[index-2]:exit,decision=w.coachRecoveryDecision;
        if(!prior||prior.phase!=='strength_accumulation'||prior.status!=='completed'||exit?.status!=='completed'||
            (restoring?decision?.policyVersion!=='coach-recovery-decision-v1'||decision.action!=='review_productive_restoration'||
                decision.sourceWeekId!==exit.id||decision.fromPhase!=='recovery'||decision.nextPhase!=='strength_accumulation':decision!==undefined))
            return false;
        return isPersonalSelection(e,w)&&prior.audit?.status==='pass'&&w.audit?.status==='pass'&&
            prior.audit.workingSets===w.audit.workingSets&&equal(prior.sessions,w.sessions)&&
            equal(prior.protectedSlotIds,w.protectedSlotIds)&&
            equal(prior.exerciseSwapSelections??[],w.exerciseSwapSelections??[])&&
            equal(prior.audit.ledgers.map(t=>[t.id,t.actual]).sort(),w.audit.ledgers.map(t=>[t.id,t.actual]).sort());
    };
    // Composed manual method + reviewed rest is authorized only in an
    // original productive continuous interior week. Historical completed
    // weeks remain valid after renewal/archive; the current recipe may
    // describe the later block. No new finite/paired authorization.
    const originalBlock=history.filter(w=>w.blockId===history[0]?.blockId);
    const validComposedRest=({w,e})=>{
        if(!e.prescription.restAdjustment||e.prescription.progressionSelection?.source!=='manual')return true;
        return !!plan.continuous&&originalBlock.length>=2&&
            originalBlock.slice(0,-1).includes(w)&&originalBlock.every(w=>
                w.phase==='hypertrophy_accumulation'&&!w.coachPhaseDecision&&!w.coachRecoveryDecision)&&
            validReviewedPersonalMethodRest(w,e);
    };
    // Ordinary finite strength/peak accessory: independently derive the exact
    // phase prescription from the validated catalog and block duration.
    // A stored role, set count or arbitrary RIR alone is not authority.
    const finiteIndependentStrengthRow=({w,s,e})=>{
        const snapshot=plan.customCatalogSnapshots.find(x=>x.entry.id===e.exerciseId);
        const block=history.filter(x=>x.blockId===w.blockId),rotation=plan.continuous?independentAuthoredRotationHistory(plan):null;
        const rotationRow=!!rotation?.rounds.some(b=>b.includes(w));
        if(plan.archivedBlocks?.length||!['strength_accumulation','peak'].includes(w.phase)||
            plan.continuous&&(!independentMaintenanceScope(plan)||w.coachMaintenanceDecision||
                plan.constructionRecipe&&!rotationRow&&!plan.constructionRecipe.input.phases.some(p=>p.id===w.blockId&&p.phase===w.phase))||
            snapshot?.schemaVersion!==3||w.coachPhaseDecision&&!rotationRow||w.coachRecoveryDecision||
            e.userOwned||e.protected||e.reviewedPrescription||w.reviewedPairEdit||
            s.executionGroups?.some(g=>g.optionIds.includes(e.slotId))||
            !block.length||block.some((x,i)=>x.phase!==w.phase||x.weekInBlock!==i+1))return false;
        const expected=visitPrescription(snapshot.entry,'hypertrophy_isolation',w.phase,w.weekInBlock,block.length);
        return !!expected&&equal(e.prescription,expected);
    };
    // Finite independent peak must actually taper from its immediately
    // preceding strength block. Check the executable roster and all
    // prescriptions, not only the independent row or a claimed set total.
    // Keep this separate from the existing reviewed mapped Coach path.
    const peakBlocks=[...new Set(history.filter(w=>w.phase==='peak').map(w=>w.blockId))];
    if(plan.customCatalogSnapshots.some(x=>x.schemaVersion===3)&&peakBlocks.length>1&&
        !independentAuthoredRotationHistory(plan))return false;
    if(plan.customCatalogSnapshots.some(x=>x.schemaVersion===3))for(const blockId of peakBlocks){
        const peakWeeks=history.filter(w=>w.blockId===blockId);
        const index=history.indexOf(peakWeeks[0]),prior=history[index-1],count=peakWeeks.length;
        if(plan.archivedBlocks?.length||plan.peakEvent||!prior||prior.phase!=='strength_accumulation'||
            count<2||count>3||(!plan.continuous&&index+count!==history.length)||
            (blockId===peakBlocks[0]?(!equal([...new Set(history.slice(0,index+count).map(w=>w.phase))],['hypertrophy_accumulation','strength_accumulation','peak'])||
                history.slice(0,index+count).some(w=>w.coachPhaseDecision||w.coachRecoveryDecision)):
                !independentAuthoredRotationHistory(plan))||
            prior.audit?.status!=='pass'||!prior.sessions.some(s=>s.exercises.some(e=>
                ['primary_strength','secondary_strength'].includes(e.prescription?.role))))return false;
        const sum=w=>w.sessions.reduce((n,s)=>n+s.exercises.reduce((k,e)=>k+e.sets,0),0);
        const total=sum(prior);
        if(total!==prior.audit.workingSets)return false;
        let last=total;
        for(const [i,w] of peakWeeks.entries()){
            const sets=sum(w);
            if(w.blockId!==peakWeeks[0].blockId||w.weekInBlock!==i+1||w.audit?.status!=='pass'||
                sets!==w.audit.workingSets||sets>=total||sets*100<total*45||sets>last||
                w.sessions.length!==prior.sessions.length||w.reviewedPairEdit||w.reviewedExerciseOrder||
                !equal(w.protectedSlotIds,prior.protectedSlotIds))return false;
            for(const [j,s] of w.sessions.entries()){
                const old=prior.sessions[j];
                if(s.dayId!==old.dayId||s.intent!==old.intent||s.executionGroups?.length||
                    old.executionGroups?.length||s.exercises.length!==old.exercises.length)return false;
                for(const [k,e] of s.exercises.entries()){
                    const p=old.exercises[k],entry=catalog.get(e.exerciseId);
                    const expected=visitPrescription(entry,p.prescription.role,'peak',i+1,count);
                    if(!expected||e.slotId!==p.slotId||e.exerciseId!==p.exerciseId||
                        e.sets<2||e.sets>p.sets||e.userOwned||e.protected||e.reviewedPrescription||
                        e.activeSeconds!==p.activeSeconds||e.setupSeconds!==p.setupSeconds||
                        !equal(e.prescription,expected)||i===count-1&&e.prescription.rir<4)return false;
                }
            }
            last=sets;
        }
    }
    return rows.every(({w,s,e})=>ids.has(e.exerciseId)&&e.sets>=2&&validComposedRest({w,e})&&
        (['foundation','mixed_accumulation'].includes(w.phase)||
            w.phase==='hypertrophy_accumulation'&&(history.find(p=>p.blockId===w.blockId)?.coachPhaseDecision?.fromPhase!=='peak'||
                plan.customCatalogSnapshots.some(x=>x.schemaVersion===3)&&independentMaintenanceScope(plan)||reviewedStrength({w,s,e}))||
            w.phase==='recovery'&&reviewedRecovery({w,s,e})||
            ['strength_accumulation','peak'].includes(w.phase)&&(reviewedStrength({w,s,e})||reviewedStrengthContinuation({w,e})||finiteIndependentStrengthRow({w,s,e})))&&
        e.prescription?.role==='hypertrophy_isolation'&&['double','dynamic'].includes(e.prescription.progressionMethod)&&
        !e.prescription.advancedTechnique&&!e.prescription.strengthScheme&&!e.prescription.percentageProtocol&&
        !e.prescription.legacyAdvancedProgression&&!e.prescription.legacyPercentageReference&&!e.prescription.straightCurve&&
        !e.prescription.legacyRepRangeException&&e.prescription.owner!=='manual'&&!Object.values(e.prescription.ownership??{}).includes('user')&&
        (e.prescription.loadingMode??'external_load')==='external_load'&&
        validPersonalPair({w,s,e}))&&
        [...ids].every(id=>rows.some(({e})=>e.exerciseId===id));
}
