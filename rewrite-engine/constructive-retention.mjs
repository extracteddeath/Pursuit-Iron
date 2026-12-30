import {catalogWeekContract,executablePredecessor} from './catalog-contract.mjs';
import {validReviewedRest,validReviewedPersonalMethodRest} from './prescription-policy.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {compileTechnique} from './technique-policy.mjs';
import {compileLegacyEffortProfile} from './legacy-effort-profile.mjs';

const fail=(reason,detail=null)=>({status:'retention_unresolved',reason,detail});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const isOwned=e=>e.userOwned===true||e.protected===true||
    e.prescription?.owner==='manual'||e.prescription?.progressionSelection?.source==='manual'||
    Object.values(e.prescription?.ownership??{}).includes('user');
export const authoredTechnique=e=>!!e.prescription?.advancedTechnique&&e.prescription?.techniqueContext?.source!=='automatic';
export function retainedIds(week){
    const ids=new Set(week.protectedSlotIds??[]);
    for(const s of week.sessions){
        for(const e of s.exercises)if(isOwned(e)||authoredTechnique(e)||e.prescription?.restAdjustment||e.prescription?.role?.endsWith('_strength'))ids.add(e.slotId);
        for(const g of s.executionGroups??[])for(const id of g.optionIds)ids.add(id);
    }
    return ids;
}
// Retention is an input constraint, not a post-construction patch to sets.
// Authored rows are reserved before optional allocation. Fixed source
// prescriptions are restored only when the same audited visit/count/timing
// was selected; advanced techniques need their original compile context.
export function prepareRetainedWeek(policy,source,catalog,{preserveDose=true}={}){
    const owned=retainedIds(source),seed=policy.seedRetainedRoster===true&&preserveDose;
    if(seed&&policy.preserveRetainedFractionalDose===true){
        // The archive recorded actual per-week visit caps, which may
        // change through a taper. A block-wide minimum cap can refuse
        // a perfectly valid earlier roster. Reuse only the audited
        // original day's exact limits and stock; never relax the source.
        const limits=source.constructionLimits,swap=limits?.swapPolicy;
        if(limits?.schemaVersion!==1||source.audit?.status!=='pass'||!swap||
            !Array.isArray(limits.days)||!Array.isArray(swap.dayEquipment)||
            !same([...new Set(swap.equipment)].sort(),[...new Set(policy.equipment)].sort())||
            !same([...new Set(swap.excludedExerciseIds)].sort(),[...new Set(policy.excludedExerciseIds)].sort())||
            swap.allowBodyweight!==policy.allowBodyweight)
            return fail('MIGRATED_SEEDED_CLOCK_CONTRACT_REQUIRED');
        const days=[];
        for(const d of policy.days){
            const original=limits.days.find(x=>x.dayId===d.id),stock=swap.dayEquipment.find(x=>x.dayId===d.id);
            if(!original||!stock||!same([...new Set(stock.equipment)].sort(),
                [...new Set(d.equipmentOverride??policy.equipment)].sort()))
                return fail('MIGRATED_SEEDED_DAY_CONTRACT_MISMATCH',d.id);
            days.push({...d,maximumSeconds:original.maximumSeconds,overheadSeconds:original.overheadSeconds,
                minVisits:original.minVisits,maxVisits:original.maxVisits,maxBarbellVisits:original.maxBarbellVisits,
                equipmentOverride:structuredClone(stock.equipment)});
        }
        if(days.length!==limits.days.length)return fail('MIGRATED_SEEDED_DAY_CONTRACT_MISMATCH');
        policy={...policy,days,recoveryBudgets:structuredClone(swap.recoveryBudgets??[]),
            muscleWindowBudgets:structuredClone(swap.muscleWindowBudgets??[]),
            allowSupersets:swap.allowSupersets===true,pairs:structuredClone(swap.pairs??[])};
    }
    if(seed&&source.sessions.some(s=>s.exercises.some(e=>
        e.prescription?.legacyPercentageReference||e.prescription?.percentageProtocol||
        e.prescription?.strengthScheme||e.prescription?.straightCurve)))
        return fail('SEEDED_ADVANCED_ROSTER_REQUIRES_REVIEW');
    const ids=seed?new Set(source.sessions.flatMap(s=>s.exercises.map(e=>e.slotId))):owned;
    const rows=new Map(),unranked=new Set(),visits=new Map((seed?[]:policy.visits).map(v=>[v.id,structuredClone(v)]));
    const defs=new Map(catalog.map(e=>[e.id,e])),days=new Set(policy.days.map(d=>d.id));
    // The exact reviewed week owns its full grouping, including an
    // explicitly empty list after unpairing. Do not merge stale block pairs.
    const exactPairs=source.reviewedPairEdit===true;
    const pairs=exactPairs?[]:structuredClone(policy.pairs??[]),pairedIds=new Set();
    if(exactPairs)policy={...policy,allowSupersets:source.constructionLimits?.swapPolicy?.allowSupersets===true};
    for(const s of source.sessions)for(const g of s.executionGroups??[]){
        const pair={id:g.id,kind:g.kind,optionIds:[...g.optionIds],
            ...(g.schedule?{transitionSeconds:g.schedule.transitionSeconds}:{})};
        const existing=pairs.find(p=>p.id===g.id);
        if(existing&&(existing.kind!==pair.kind||!same(existing.optionIds,pair.optionIds)||
            (pair.kind==='superset'&&existing.transitionSeconds!==pair.transitionSeconds)))
            return fail('RETAINED_PAIR_CONFLICT',g.id);
        if(!existing)pairs.push(pair);
        g.optionIds.forEach(id=>pairedIds.add(id));
    }
    for(const s of source.sessions)for(const e of s.exercises){
        if(!ids.has(e.slotId))continue;
        const ex=defs.get(e.exerciseId),p=e.prescription;
        if(!ex||!days.has(s.dayId)||rows.has(e.slotId)||!int(e.sets,1,20)||
            !int(e.activeSeconds,1,600)||!int(e.setupSeconds,0,7200)||!int(p?.restSeconds,0,900)||
            !Array.isArray(p.reps)||p.reps.length!==2||!int(p.reps[0],1,100)||!int(p.reps[1],p.reps[0],100)||
            !int(p.rir,0,10))return fail('INVALID_RETAINED_PRESCRIPTION',e.slotId);
        const prior=visits.get(e.slotId);
        if(prior&&(prior.exerciseId!==e.exerciseId||prior.dayId!==s.dayId)){
            // An exact recorded automatic accessory replacement retains
            // its original slot identity even though the automatic intent
            // still proposes the former movement. Only same-family
            // engine-owned visits may be displaced; all other identity
            // conflicts remain refused.
            const recorded=source.exerciseSwapSelections?.some(x=>x.policyVersion==='exercise-swap-selection-v1'&&
                x.slotId===e.slotId&&x.exerciseId===e.exerciseId)&&source.protectedSlotIds?.includes(e.slotId);
            if(!recorded||prior.dayId!==s.dayId||!['hypertrophy_isolation','hypertrophy_compound'].includes(prior.role)||
                prior.role!==p.role||prior.progressionSelection?.source==='manual'||prior.percentage||prior.techniqueType||
                prior.strengthStyle||defs.get(prior.exerciseId)?.movementFamily!==ex.movementFamily)
                return fail('RETAINED_SLOT_IDENTITY_CONFLICT',e.slotId);
        }
        // Sets the lifter set themselves stand, whatever number the engine would
        // have given that visit; the week's time and audit still have to hold.
        if(prior&&!e.reviewedPrescription&&(prior.requiredSets>e.sets||prior.maximumSets<e.sets||prior.minimumVisitSets>e.sets))
            return fail('RETAINED_SET_BOUND_CONFLICT',e.slotId);
        const context=p.techniqueContext;
        const recovered=p.advancedTechnique&&context&&context.phase===source.phase&&
            ['intermediate','advanced'].includes(context.experience)&&['manual','authored','automatic'].includes(context.source);
        if(seed&&p.legacyEffortProfile&&(!owned.has(e.slotId)||
            !same(p.legacyEffortProfile,compileLegacyEffortProfile({profile:p.legacyEffortProfile.profile,
                range:p.legacyEffortProfile.range,sets:e.sets,role:p.role}))))
            return fail('RETAINED_EFFORT_PROFILE_MISMATCH',e.slotId);
        if(seed&&p.advancedTechnique){
            const protocol=recovered?compileTechnique(ex,p.role,source.phase,context.experience,p.advancedTechnique.type):null;
            if(protocol?.status!=='technique_compiled'||!same(protocol.proposal,p.advancedTechnique)||!owned.has(e.slotId))
                return fail('RETAINED_TECHNIQUE_PROTOCOL_MISMATCH',e.slotId);
        }
        if(p.advancedTechnique&&prior?.techniqueType!==p.advancedTechnique.type&&!recovered)
            return fail('RETAINED_TECHNIQUE_CONTEXT_REQUIRED',e.slotId);
        if(p.advancedTechnique&&prior?.techniqueType!==undefined&&prior.techniqueType!==p.advancedTechnique.type)
            return fail('RETAINED_TECHNIQUE_CHANGE',e.slotId);
        if(!p.advancedTechnique&&prior?.techniqueType!==undefined)
            return fail('RETAINED_TECHNIQUE_CHANGE',e.slotId);
        // A seeded migration candidate preserves the entire original
        // roster. Only ordinary, engine-owned accessory rows in a
        // productive phase may gain sets. No new movements or pairs.
        const cap=policy.seedAccessoryCap??4;
        const expandable=seed&&!owned.has(e.slotId)&&!p.advancedTechnique&&!p.legacyEffortProfile&&
            !p.manualRirRange&&!p.restAdjustment&&!pairedIds.has(e.slotId)&&
            ['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'].includes(source.phase)&&
            ['hypertrophy_compound','hypertrophy_isolation'].includes(p.role)&&
            ['double','dynamic','linear','ladder'].includes(p.progressionMethod)&&
            validProgressionContext({phase:source.phase,method:p.progressionMethod,sets:e.sets,reps:p.reps,rir:p.rir})&&
            Object.values(p.ownership??{}).every(v=>v==='engine');
        const maximumSets=expandable?Math.max(e.sets,cap):e.sets;
        const fixed={...prior,id:e.slotId,exerciseId:e.exerciseId,dayId:s.dayId,
            role:p.role,requiredSets:e.sets,minimumVisitSets:e.sets,maximumSets,
            // A speed primer's visit carries the lift's ordinary rest, as it was
            // built; realization sets the primer's own shorter rest again.
            activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds,
            restSeconds:p.speedPrimer===true&&prior?.speedPrimer===true?prior.restSeconds:p.restSeconds,
            retained:true,protected:true,...(seed?{}:{exclusiveGroup:prior?.exclusiveGroup??ex.movementFamily})};
        if(!seed&&!prior?.exclusiveGroup)unranked.add(e.slotId);
        delete fixed.reviewedRestSeconds;
        const exactMethodRest=validReviewedPersonalMethodRest(source,e);
        if(p.restAdjustment){
            if(!validReviewedRest(p)&&!exactMethodRest)return fail('RETAINED_REST_PROVENANCE_REQUIRED',e.slotId);
            fixed.reviewedRestSeconds=p.restSeconds;
        }
        if(recovered){
            fixed.techniqueType=p.advancedTechnique.type;fixed.techniquePhase=context.phase;
            fixed.techniqueExperience=context.experience;fixed.techniqueSource=context.source;
            if(e.sets===1&&p.policyVersion==='legacy-exact-baseline-v1'&&p.legacyLoadingConvention)
                fixed.archivedSingleTechnique=true;
        }
        // The reserved row's exact prescription is restored by the
        // existing retained-row realization. Audit the base rest/timing
        // without supplying a second manual selection to the generator.
        // This exception needs the exact method+identity provenance above.
        if(p.progressionSelection&&!exactMethodRest){fixed.progressionSelection=structuredClone(p.progressionSelection);fixed.loadingMode=p.loadingMode;}
        else{delete fixed.progressionSelection;delete fixed.loadingMode;}
        visits.set(e.slotId,fixed);rows.set(e.slotId,{dayId:s.dayId,exercise:structuredClone(e),...(seed?{maximumSets,seeded:true}:{})});
        // Remove duplicate aliases of this exact movement, never another
        // mandatory visit. Keep explicit ordered finisher members distinct.
        for(const [id,v] of visits)if(id!==e.slotId&&v.dayId===s.dayId&&v.exerciseId===e.exerciseId){
            if(v.requiredSets>0||ids.has(id))return fail('RETAINED_DUPLICATE_REQUIRED_VISIT',id);
            visits.delete(id);
        }
    }
    if(rows.size!==ids.size)return fail('RETAINED_SLOT_NOT_FOUND');
    // Two required rows the source session already held together (a flat
    // and an incline press, an upper-back and a lat row on a long Builder
    // day) stay together. Only a row with no current group takes a
    // group of its own; optional visits in its family stay excluded.
    for(const slotId of unranked){
        const v=visits.get(slotId);
        if(v?.exclusiveGroup&&[...visits].some(([id,x])=>id!==slotId&&x.dayId===v.dayId&&x.requiredSets>0&&x.exclusiveGroup===v.exclusiveGroup))
            v.exclusiveGroup=v.exclusiveGroup+'.'+slotId;
    }
    // The same for kept rows that did carry a group: two required rows of
    // one family on a day (two shrugs a Builder day held together) keep
    // both, each in a group of its own
    // (a lunge kept beside the squat a scheme now issues from its anchor).
    for(const slotId of ids){
        if(unranked.has(slotId))continue;
        const v=visits.get(slotId);
        if(v?.exclusiveGroup&&[...visits].some(([id,x])=>id!==slotId&&x.dayId===v.dayId&&x.requiredSets>0&&x.exclusiveGroup===v.exclusiveGroup))
            v.exclusiveGroup=v.exclusiveGroup+'.'+slotId;
    }
    // Authored ordered finishers can intentionally use related movement
    // families. Keep their reserved members but exclude other optional
    // visits in those families; this is not a global duplicate bypass.
    for(const pair of pairs.filter(p=>p.kind==='ordered_sequence'&&p.optionIds.every(id=>pairedIds.has(id)))){
        const a=visits.get(pair.optionIds[0]),b=visits.get(pair.optionIds[1]);
        if(a?.exclusiveGroup&&a.exclusiveGroup===b?.exclusiveGroup&&a.dayId===b.dayId){
            for(const [id,v] of visits)if(!pair.optionIds.includes(id)&&v.dayId===a.dayId&&v.exclusiveGroup===a.exclusiveGroup){
                if(v.requiredSets>0)return fail('RETAINED_FINISHER_FAMILY_CONFLICT',id);
                visits.delete(id);
            }
            delete b.exclusiveGroup;
        }
    }
    let targets=structuredClone(policy.targets);
    if(preserveDose){
        const direct=new Set(targets.map(t=>t.id));
        const wanted=new Set();
        for(const s of source.sessions)for(const e of s.exercises)
            for(const [m,c] of Object.entries(defs.get(e.exerciseId)?.muscles??{}))if(c.credit===1)wanted.add('direct.'+m);
        if([...wanted].some(id=>!direct.has(id)))return fail('SOURCE_DIRECT_DOSE_TARGET_REQUIRED',[...wanted].filter(id=>!direct.has(id)));
        const baseline=executablePredecessor(source,catalog,targets.map(t=>t.id));
        if(baseline.status!=='predecessor_ready')return fail('SOURCE_DOSE_UNRESOLVED',baseline);
        const dose=new Map(baseline.predecessor.ledger.map(t=>[t.id,t.actual]));
        for(const t of targets)if(t.id.startsWith('direct.')||(policy.preserveRetainedFractionalDose===true&&(t.id.startsWith('fractional.')||t.id.startsWith('region.')))){
            if(dose.get(t.id)>t.max){
                if(!seed||policy.preserveAboveReferenceDose!==true||source.audit?.status!=='pass'||
                    !Number.isSafeInteger(dose.get(t.id)))return fail('SOURCE_DOSE_EXCEEDS_CAP',t.id);
                // Exact preservation only: this is not additional volume
                // capacity. All ordinary timing/recovery audits still apply.
                t.max=dose.get(t.id);
            }
            t.min=Math.max(t.min,dose.get(t.id));t.preferred=Math.max(t.preferred,t.min);
        }
    }
    // With every slot locked, replay the exact roster. Optional additions would change the saved week.
    if(source.exactResetRoster===true&&!seed&&source.sessions.every(s=>s.exercises.every(e=>ids.has(e.slotId))))
        for(const [id,v] of visits)if(!ids.has(id)&&!v.requiredSets)visits.delete(id);
    const next={...policy,visits:[...visits.values()],targets,pairs,
        automaticTechniques:seed?false:policy.automaticTechniques,retainedRows:[...rows.values()]};
    const audited=catalogWeekContract({...next,catalog,equipment:policy.equipment,
        excludedExerciseIds:policy.excludedExerciseIds,allowBodyweight:policy.allowBodyweight});
    if(audited.status!=='ready_for_construction')return fail('RETAINED_CONTRACT_REFUSED',audited);
    return {status:'retention_ready',policy:next,retained:[...ids].sort()};
}
