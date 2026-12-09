import {verifyLibraryMaterialization} from './legacy-library-stage.mjs';
import {captureLegacyAppSource} from './legacy-app-source.mjs';
import {compileAutomaticIntent} from './automatic-intent.mjs';
import {executablePredecessor} from './catalog-contract.mjs';
import {fingerprint} from './plan-operations.mjs';
import {EXERCISES as LEGACY_EXERCISES} from '../modules/engine-api.js';
const fail=(reason,detail=null)=>({status:'migrated_construction_unresolved',reason,detail});
const clone=structuredClone,same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=a=>[...new Set(a)].sort();

// Construct phase templates from reviewed archived athlete intent and
// current audited executable topology. Never infer an individualized
// volume approach from the incumbent's ambiguous "standard" setting.
export async function reviewMigratedConstruction(workspace,{planId,expectedWorkspaceRevision,volumeApproach,allowTricepsOnLower}={},catalog){
    try{
        if(workspace?.revision!==expectedWorkspaceRevision||workspace.activeWorkout||
            !['minimalist','balanced','high_volume'].includes(volumeApproach)||typeof allowTricepsOnLower!=='boolean')
            return fail('EXACT_MIGRATED_CONSTRUCTION_CHOICES_REQUIRED');
        if(!workspace.legacyLibraryMaterialization||!await verifyLibraryMaterialization(workspace))
            return fail('VERIFIED_MATERIALIZED_LIBRARY_REQUIRED');
        const plan=workspace.plans.find(p=>p.id===planId);
        const stage=workspace.legacyLibraryStage;
        const restart=plan?.archivedRestartSource;
        const result=stage.batch.results.find(r=>r.status==='suffix_reviewed'&&(restart?
            r.sourceId===restart.sourceId&&r.kind===restart.kind:r.newPlanId===planId));
        if(!plan||!result||plan.continuous||plan.archivedBlocks?.length||plan.legacyPercentageMigration||
            plan.preferences.reviewedDoseBounds?.length||plan.preferences.reviewedStrengthContinuity)
            return fail('MIGRATED_PLAN_REQUIRES_DEDICATED_REVIEW');
        const archive=stage.archive,storage={getItem:k=>k==='wpb:v1'?archive.store:k==='wpb:live'?archive.live:null};
        // The verified materialization already bound the exact original
        // draft archive consent. Reuse only those reviewed IDs; do not
        // read or regenerate the unsaved edits as the source prescription.
        const captured=await captureLegacyAppSource(storage,{sourceId:result.sourceId,kind:result.kind,baseCatalog:LEGACY_EXERCISES,
            archiveDraftIds:stage.batch.archivedDraftIds});
        if(captured.status!=='legacy_app_source_ready'||captured.packet.rawFingerprint!==stage.inventory.rawFingerprint||
            captured.sourceFingerprint!==result.sourceFingerprint)
            return fail('MIGRATED_SOURCE_ARCHIVE_UNRESOLVED');
        let mapping;
        if(restart){
            const original=captured.packet.capture.packet.weeks;
            if(restart.schemaVersion!==1||restart.archiveFingerprint!==stage.integrityFingerprint||
                restart.sourceFingerprint!==captured.sourceFingerprint||plan.weeks.length!==original.length||
                plan.weeks.some((w,i)=>w.absoluteWeek!==i+1||w.phase!==original[i].phase||
                    !same(w.sessions.map(s=>[s.dayId,s.intent]),original[i].sessions.map(s=>[s.dayId,s.intent]))))
                return fail('ARCHIVED_RESTART_TOPOLOGY_CHANGED');
            mapping=plan.weeks.map((w,i)=>({weekId:w.id,legacyProgramId:result.kind==='cycle'?original[i].blockId:result.sourceId}));
        }else{
            const sourcePlan=result.candidate.plan;
            mapping=result.candidate.mapping;
            if(plan.weeks.length!==sourcePlan.weeks.length||
                plan.weeks.some((w,i)=>w.id!==sourcePlan.weeks[i].id||w.blockId!==sourcePlan.weeks[i].blockId||
                    w.phase!==sourcePlan.weeks[i].phase||!same(w.sessions.map(s=>[s.dayId,s.intent]),sourcePlan.weeks[i].sessions.map(s=>[s.dayId,s.intent]))))
                return fail('MIGRATED_TOPOLOGY_CHANGED');
        }
        const source=captured.packet.source.input;
        const programs=result.kind==='cycle'?source.programs:[source.program];
        const groups=[];
        for(const week of plan.weeks){
            if(groups.at(-1)?.[0].blockId!==week.blockId)groups.push([]);
            groups.at(-1).push(week);
        }
        let common=null,athlete=null,bounds=null,requiresSeed=false;const phases=[],evidence=[];
        for(const group of groups){
            const first=group[0],legacyId=mapping.find(m=>m.weekId===first.id)?.legacyProgramId;
            const original=programs.find(p=>p.id===legacyId),r=original?.nextEngine?.request;
            const split=original?.nextEngine?.program?.split?.family;
            if(!r||!split||!['novice','intermediate','advanced'].includes(r.athlete?.experience)||
                !r.goal?.musclePriorities||r.preferences?.athleteResponse||r.preferences?.responseCapacityScale!==undefined||
                r.customExercises?.length||!['auto','double','dynamic','linear','ladder'].includes(r.preferences?.progressionStyle??'auto'))
                return fail('MIGRATED_ATHLETE_OR_ADVANCED_INTENT_REVIEW_REQUIRED',legacyId);
            if(group.some(w=>mapping.find(m=>m.weekId===w.id)?.legacyProgramId!==legacyId||
                w.audit?.status!=='pass'||w.constructionLimits?.schemaVersion!==1))
                return fail('MIGRATED_BLOCK_AUDIT_REQUIRED',first.blockId);
            const a={experience:r.athlete.experience,volumeApproach,musclePriorities:clone(r.goal.musclePriorities)};
            if(athlete&&!same(athlete,a))return fail('MIGRATED_BLOCK_ATHLETE_INTENT_CONFLICT');
            athlete=a;
            const policy=first.constructionLimits.swapPolicy;
            const c={equipment:sorted(policy.equipment),excludedExerciseIds:sorted(policy.excludedExerciseIds),
                allowBodyweight:policy.allowBodyweight,allowSupersets:policy.allowSupersets===true};
            if(common&&!same(common,c))return fail('MIGRATED_BLOCK_ELIGIBILITY_CONFLICT');
            common=c;
            const days=first.sessions.map(s=>{
                const limits=group.map(w=>w.constructionLimits.days.find(d=>d.dayId===s.dayId));
                const stocks=group.map(w=>w.constructionLimits.swapPolicy.dayEquipment.find(d=>d.dayId===s.dayId));
                if(limits.some(x=>!x)||stocks.some(x=>!x)||stocks.some(x=>!same(sorted(x.equipment),sorted(stocks[0].equipment)))||
                    limits.some(x=>x.overheadSeconds!==limits[0].overheadSeconds))
                    throw Error('MIGRATED_DAY_CONSTRAINT_CONFLICT');
                return {id:s.dayId,intent:s.intent,maximumSeconds:Math.min(...limits.map(x=>x.maximumSeconds)),
                    overheadSeconds:limits[0].overheadSeconds,minVisits:Math.max(...limits.map(x=>x.minVisits)),
                    maxVisits:Math.min(...limits.map(x=>x.maxVisits)),maxBarbellVisits:Math.min(...limits.map(x=>x.maxBarbellVisits)),
                    equipmentOverride:sorted(stocks[0].equipment)};
            });
            // Do not infer strength preferences from lift names. Use the
            // actual reviewed day/exercise/role practice of this block,
            // requiring the same identities in every week.
            const anchorsFor=w=>w.sessions.flatMap(s=>s.exercises.filter(e=>['primary_strength','secondary_strength'].includes(e.prescription.role))
                .map(e=>({dayId:s.dayId,exerciseId:e.exerciseId,role:e.prescription.role,sets:e.sets})));
            const anchors=anchorsFor(first),identity=rows=>rows.map(({dayId,exerciseId,role})=>[dayId,exerciseId,role]);
            if(group.some(w=>!same(identity(anchorsFor(w)),identity(anchors))))
                return fail('MIGRATED_STRENGTH_EXPOSURE_CONFLICT',first.blockId);
            // Any varying recovery/window budget requires a separate
            // review; the original caps are never broadened.
            if(group.some(w=>!same(w.constructionLimits.swapPolicy.recoveryBudgets??[],policy.recoveryBudgets??[])||
                !same(w.constructionLimits.swapPolicy.muscleWindowBudgets??[],policy.muscleWindowBudgets??[])))
                return fail('MIGRATED_BLOCK_RECOVERY_CONSTRAINT_CONFLICT');
            const intent={catalog,athlete:a,split,days,...c,allowTricepsOnLower,
                strengthExposureMode:'auto',progressionMethod:r.preferences?.progressionStyle??'auto',phases:[{id:first.blockId,phase:first.phase,weeks:group.length,
                    anchors,maximumAccessorySets:volumeApproach==='high_volume'?5:4,
                    recoveryBudgets:clone(policy.recoveryBudgets??[]),muscleWindowBudgets:clone(policy.muscleWindowBudgets??[]),
                    allowSplitChangeFromPrevious:phases.length>0&&!same(phases.at(-1).days.map(d=>[d.id,d.intent]),days.map(d=>[d.id,d.intent]))}]};
            let compiled=compileAutomaticIntent(intent);
            if(compiled.reason==='REQUIRED_LIFT_UNAVAILABLE'){
                // Original practice remains explicit and is validated by
                // the exact catalog/clock audit, not by automatic split
                // suggestions. Refuse a fresh roster in this case.
                compiled=compileAutomaticIntent(intent,{archivedSeedOnly:true});
                requiresSeed=true;
            }
            if(compiled.status!=='automatic_intent_compiled')return fail('MIGRATED_AUTOMATIC_INTENT_UNRESOLVED',compiled);
            if(bounds&&!same(bounds,compiled.contract.athleteDoseBounds))return fail('MIGRATED_BLOCK_DOSE_CONFLICT');
            bounds=compiled.contract.athleteDoseBounds;
            // The incumbent used positional shell slot IDs, whereas
            // automatic options use day + canonical exercise identity.
            // Rebind only unambiguous saved identities. Otherwise required
            // strength practice appears twice and retention refuses it.
            const byMovement=new Map(),bySlot=new Map();
            for(const w of group)for(const s of w.sessions)for(const e of s.exercises){
                const key=JSON.stringify([s.dayId,e.exerciseId]);
                if(!byMovement.has(key))byMovement.set(key,new Set());
                byMovement.get(key).add(e.slotId);
                if(!bySlot.has(e.slotId))bySlot.set(e.slotId,new Set());
                bySlot.get(e.slotId).add(key);
            }
            const phase=compiled.contract.phases[0];
            phase.visits=phase.visits.map(v=>{
                const k=JSON.stringify([v.dayId,v.exerciseId]),ids=byMovement.get(k);
                if(ids?.size!==1)return v;
                const id=[...ids][0];
                if(bySlot.get(id)?.size!==1)return v;
                const saved=group.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.slotId===id)));
                // The exact retained prescription owns the working-set
                // count. A generated minimum must not veto a legal old
                // single or different weekly strength-set pattern.
                return {...v,id,
                    requiredSets:v.requiredSets>0?Math.min(v.requiredSets,...saved.map(e=>e.sets)):0,
                    minimumVisitSets:Math.min(v.minimumVisitSets,...saved.map(e=>e.sets)),
                    maximumSets:Math.max(v.maximumSets,...saved.map(e=>e.sets))};
            });
            phases.push(phase);
            evidence.push({blockId:first.blockId,legacyProgramId:legacyId,split,days:days.map(d=>d.id),weeks:group.length,
                anchors,progressionMethod:r.preferences?.progressionStyle??'auto',maximumSeconds:days.map(d=>d.maximumSeconds)});
        }
        // Migration continuity is not a fresh-plan prescription. A
        // provisional reference minimum that exceeds the saved actual
        // dose is a preference to pursue, not grounds to invalidate the
        // athlete's existing plan. Keep the reference preferred and cap;
        // lower only reference minima to an observed executable baseline.
        // Exact per-week direct AND fractional floors are enforced during
        // constructive retention, so no existing dose can be lost.
        const referenceBounds=clone(bounds),adjustments=[],baselines=new Map();
        // One exact ledger recomputation per week. The earlier target-first
        // loop rebuilt the entire catalog and traversed every exercise once
        // per muscle/region, which was unnecessary on long cycles.
        for(const w of plan.weeks){
            const baseline=executablePredecessor(w,catalog,bounds.map(t=>t.id));
            if(baseline.status!=='predecessor_ready')return fail('MIGRATED_DOSE_BASELINE_UNRESOLVED',w.id);
            baselines.set(w.id,new Map(baseline.predecessor.ledger.map(t=>[t.id,t.actual])));
        }
        for(const t of bounds){
            let minimum=t.min;
            for(const phase of phases){
                const group=groups.find(g=>g[0].blockId===phase.id);
                const curve=phase.targetMinimumCurves?.[t.id]??phase.targetCurves?.[t.id]??phase.doseCurve;
                for(const [i,w] of group.entries()){
                    const scale=group.length===1?curve.entryPermille:
                        Math.round((curve.entryPermille*(group.length-1-i)+curve.exitPermille*i)/(group.length-1));
                    if(!scale)continue;
                    const actual=baselines.get(w.id).get(t.id);
                    // The provisional reference ceiling is not a measured
                    // athlete limit. Retain an already audited above-band
                    // dose exactly, but never allocate additional work to
                    // that ledger. The exception is per-week and must be
                    // recomputed from the actual retained source.
                    if(actual>t.max){
                        adjustments.push({weekId:w.id,id:t.id,referenceMaximum:t.max,retainedMaximum:actual});
                        requiresSeed=true;
                    }
                    minimum=Math.min(minimum,Math.floor(actual*1000/scale));
                }
            }
            if(minimum<t.min){adjustments.push({id:t.id,referenceMinimum:t.min,continuityMinimum:minimum});t.min=minimum;}
        }
        return {status:'migrated_construction_ready',construction:{kind:'explicit',preferences:clone(plan.preferences),
            input:{policyVersion:'explicit-phase-curves-v1',catalog:clone(catalog),...common,athleteDoseBounds:bounds,phases,
                preserveRetainedFractionalDose:true,preserveAboveReferenceDose:true,...(requiresSeed?{seedRetainedRoster:true,seedAccessoryCap:volumeApproach==='high_volume'?5:4}:{})}},
            evidence:{sourceFingerprint:stage.inventory.rawFingerprint,workspaceRevision:workspace.revision,
                planRevision:plan.revision,planFingerprint:await fingerprint(plan),athlete,allowTricepsOnLower,blocks:evidence,referenceBounds,adjustments,requiresSeed},
            mayAutoApply:false};
    }catch(e){return fail(e?.message??'MIGRATED_CONSTRUCTION_FAILED');}
}
