import {compilePercentagePrescription,SCHEME_REST_SECONDS} from './percentage-prescription.mjs';
import {compileStrengthCurve} from './strength-intensity-curve.mjs';
import {compileTopBackoff} from './strength-scheme.mjs';
import {compileRepFlex} from './rep-flex.mjs';
import {normalizePairs,validateCatalogPairs} from './pair-policy.mjs';
import {compileTechnique} from './technique-policy.mjs';

// Pure provisional prescription policy. Catalog practical ranges are hard
// limits; a preferred range is a soft choice. No load/history is invented.
// Set count remains the construction kernel's sole responsibility.
const roles=new Set(['primary_strength','secondary_strength','hypertrophy_compound','hypertrophy_isolation']);
// RIR runs from the block's first week to its last. Main lifts and
// accessories have their own ranges: in a hypertrophy block main lifts
// stay 2-3 from failure and accessories go 2 to 1; in a strength block
// main lifts go 3 to 1 and accessories hold 2; a peak runs main lifts
// 2 to 1 and accessories 3 to 4 (Helms et al. 2016 RIR scale; Haiden's
// SekuFit plan, Dec 25 2026).
const phaseRules={
    foundation:{primary:[5,8],secondary:[6,10],compound:[8,12],isolation:[10,20],rir:[4,3],accessoryRir:[4,3]},
    hypertrophy_accumulation:{primary:[4,10],secondary:[6,10],compound:[6,12],isolation:[10,20],rir:[3,2],accessoryRir:[2,1]},
    mixed_accumulation:{primary:[4,7],secondary:[5,9],compound:[6,12],isolation:[10,20],rir:[3,2],accessoryRir:[2,1]},
    strength_accumulation:{primary:[3,5],secondary:[5,8],compound:[6,12],isolation:[10,20],rir:[3,1],accessoryRir:[2,2]},
    intensification:{primary:[2,5],secondary:[4,7],compound:[6,10],isolation:[10,18],rir:[2,1],accessoryRir:[3,2]},
    peak:{primary:[1,3],secondary:[3,6],compound:[6,10],isolation:[10,15],rir:[2,1],accessoryRir:[3,3]},
    maintenance:{primary:[4,7],secondary:[5,10],compound:[6,12],isolation:[10,20],rir:[3,2],accessoryRir:[3,2]},
    recovery:{primary:[4,7],secondary:[6,10],compound:[8,12],isolation:[10,20],rir:[5,5],accessoryRir:[5,5]}
};
const validBand=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=100)&&v[0]<=v[1];
const intersect=(a,b)=>[Math.max(a[0],b[0]),Math.min(a[1],b[1])];
const order=(a,b)=>a<b?-1:a>b?1:0;
const SESSION_MUSCLE_ORDER=['chest','lats','upper_back','back','quads','hamstrings','glutes','front_delts','side_delts','rear_delts',
    'triceps','biceps','adductors','abductors','traps','lower_back','forearms','calves','neck','core'];

// Automatic accumulation uses a conservative effort floor for novices
// and ordinary isolation work. It changes effort, never the set budget.
// Failure remains a separately reviewed authored or technique choice;
// a terminal hypertrophy week is not permission for blanket failure.
// Explicit templates retain their authored/default prescription behavior.
// This is a provisional coaching guard, not an individual recovery limit.
// Rest by role, the same in every block so a lift keeps its rest when a
// block changes: main lifts 4 minutes, second exposures 3, compounds 2.5,
// isolations 1.5 (Schoenfeld et al. 2016: longer rest on heavy compounds).
// The phase argument is kept for callers; rest does not depend on it.
export function roleRestSeconds(role,phase){
    return role==='primary_strength'?240:role==='secondary_strength'?180:role==='hypertrophy_compound'?150:90;
}
export function visitPrescription(ex,role,phase,week=1,weeks=1,effortContext){
    if(effortContext!==undefined&&(!effortContext||
        Object.keys(effortContext).length!==2||
        !['novice','intermediate','advanced'].includes(effortContext.experience)||
        !['minimalist','balanced','high_volume'].includes(effortContext.volumeApproach)))return null;
    if(!ex||!roles.has(role)||!Object.hasOwn(phaseRules,phase)||
        !validBand(ex.practicalReps)||!Number.isSafeInteger(week)||
        !Number.isSafeInteger(weeks)||week<1||week>weeks)return null;
    const policy=phaseRules[phase];
    const kind=role==='primary_strength'?'primary':role==='secondary_strength'?'secondary':
        role==='hypertrophy_compound'?'compound':'isolation';
    const strength=kind==='primary'||kind==='secondary';
    const legal=intersect(policy[kind],ex.practicalReps);
    if(!validBand(legal))return null;
    // In a hypertrophy or general block a main lift is trained for size
    // (moderate reps, 6-10 for a press), so its hypertrophy preference
    // applies; strength preferences belong to strength phases.
    const sizePhase=['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(phase);
    const preferred=ex.preferredReps?.[strength&&!sizePhase?'strength':'hypertrophy']??(strength?ex.preferredReps?.strength:undefined);
    const overlap=validBand(preferred)?intersect(legal,preferred):null;
    const reps=validBand(overlap)?overlap:legal;
    const band=strength?policy.rir:policy.accessoryRir;
    const baseRir=weeks===1?band[0]:
        Math.round((band[0]*(weeks-week)+band[1]*(week-1))/(weeks-1));
    // A terminal peak taper must reduce accessory effort as well as
    // workload. A lower set count alone is not a recovery prescription.
    // This is an explicit provisional policy, not an individual MRV claim.
    const terminalTaper=phase==='peak'&&weeks>1&&week===weeks;
    const referenceRir=terminalTaper?Math.max(4,baseRir):phase==='recovery'?baseRir:
        Math.max(1,baseRir);
    const accumulating=['hypertrophy_accumulation','mixed_accumulation'].includes(phase);
    const floor=accumulating&&!strength&&effortContext?
        effortContext.experience==='novice'?2:kind==='isolation'?1:0:0;
    const rir=Math.max(referenceRir,floor);
    const restSeconds=roleRestSeconds(role,phase);
    const repFlex=compileRepFlex(ex,role,phase,reps);
    return {role,reps,rir,restSeconds,...(repFlex&&rir>=1?{repFlex}:{}),
        progressionMethod:'double',
        loadStatus:'calibration_or_verified_history_required',
        repSource:validBand(overlap)?'phase_and_catalog_preference':'phase_and_practical_range',
        policyVersion:'reference-prescription-v1',
        ...(effortContext?{effortContext:structuredClone(effortContext)}:{}),
        ...(rir>referenceRir?{effortAdjustment:{
            policyVersion:effortContext.experience==='novice'||effortContext.volumeApproach==='high_volume'?
                'automatic-effort-floor-v1':'automatic-effort-floor-v2',referenceRir,floor,
            reason:effortContext.experience==='novice'?'NOVICE_ACCUMULATION':
                effortContext.volumeApproach==='high_volume'?'HIGH_VOLUME_ACCUMULATION':
                    'ORDINARY_ISOLATION_ACCUMULATION'}}:{})};
}

// A week-local authored prescription owns its dose/effort, not its load
// progression. The normal progression issuer continues using verified history.
// Only ordinary personal isolation rows with an exact reviewed rest
// choice may compose effort/range with rest. No new dose, timing or
// progression method is authorized by this exception.
// Ordinary catalog prescriptions can compose independent reviewed rest and dose.
// Personal/custom rows keep their narrower existing retention contract.
function composableCatalogRest(row){
    const p=row?.prescription,q=row?.reviewedPrescription;
    return !!p&&typeof row.exerciseId==='string'&&!row.exerciseId.startsWith('custom:')&&
        ['hypertrophy_isolation','hypertrophy_compound'].includes(p.role)&&
        ['double','dynamic','linear','ladder'].includes(p.progressionMethod)&&p.progressionSelection?.source!=='manual'&&
        validReviewedRest(p)&&Object.keys(p.restAdjustment).sort().join(',')==='policyVersion,referenceSeconds,source'&&
        (!q||q.policyVersion==='reviewed-program-prescription-v1'&&q.progression==='engine'&&q.method===undefined&&
            Object.keys(q).sort().join(',')==='policyVersion,progression');
}
function composablePersonalRest(row){
    const p=row?.prescription;
    return !!p&&row.exerciseId.startsWith('custom:')&&p.role==='hypertrophy_isolation'&&
        ['double','dynamic'].includes(p.progressionMethod)&&p.progressionSelection?.source!=='manual'&&
        validReviewedRest(p)&&Object.keys(p.restAdjustment).sort().join(',')==='policyVersion,referenceSeconds,source'&&
        (!row.reviewedPrescription||row.reviewedPrescription.progression==='engine'&&row.reviewedPrescription.method===undefined&&
            Object.keys(row.reviewedPrescription).sort().join(',')==='policyVersion,progression');
}
// A swap holds the lift in its slot, never the slot's sets, reps, rest or place.
export const heldBySwapOnly=(week,row)=>!!row&&!row.userOwned&&!row.protected&&!row.reviewedPrescription&&
    week?.exerciseSwapSelections?.some(x=>x.policyVersion==='exercise-swap-selection-v1'&&x.slotId===row.slotId&&x.exerciseId===row.exerciseId)===true;
const slotHeld=(week,row)=>!!week?.protectedSlotIds?.includes(row.slotId)&&!heldBySwapOnly(week,row);
export function manualProgramPrescriptionBounds(week,session,row,catalog){
    const p=row?.prescription,ex=catalog?.find(e=>e.id===row?.exerciseId);
    const authored=row?.reviewedPrescription?.policyVersion==='reviewed-program-prescription-v1'&&row.userOwned===true;
    const authoredMethod=authored&&row.reviewedPrescription.method===p?.progressionMethod&&p?.progressionSelection?.method===p.progressionMethod&&p.progressionSelection.source==='manual'&&p.progressionSelection.reason==='EXPLICIT_METHOD_RETAINED';
    if(week?.status!=='planned'||!ex||!p||!['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification','maintenance','peak'].includes(week.phase)||
        !['hypertrophy_isolation','hypertrophy_compound'].includes(p.role)||p.policyVersion!=='reference-prescription-v1'||
        row.protected||(!authored&&(row.userOwned||slotHeld(week,row)||row.reviewedPrescription))||
        p.owner==='manual'||Object.values(p.ownership??{}).includes('user')||p.progressionSelection?.source==='manual'&&!authoredMethod||
        !['double','dynamic','linear','ladder'].includes(p.progressionMethod)||p.advancedTechnique||p.strengthScheme||p.straightCurve||
        p.percentageProtocol||p.legacyPercentageReference||p.legacyAdvancedProgression||p.legacyEffortProfile||
        p.legacyRepRangeException||p.manualRirRange||p.techniqueContext||(p.restAdjustment&&!composablePersonalRest(row)&&!composableCatalogRest(row))||
        session.executionGroups?.some(g=>g.optionIds.includes(row.slotId)))return null;
    const reps=intersect(phaseRules[week.phase][p.role==='hypertrophy_isolation'?'isolation':'compound'],ex.practicalReps);
    if(!validBand(reps))return null;
    // Peak accessories may only be made easier, with exact dose, rep range,
    // method and timing retained. Never use this scope for strength anchors,
    // independent personal rows, rest composition or specialized protocols.
    if(week.phase==='peak'){
        if(row.exerciseId.startsWith('custom:')||p.restAdjustment||authoredMethod||!Number.isSafeInteger(p.rir)||p.rir<0||p.rir>5||
            !validBand(p.reps)||p.reps[0]<reps[0]||p.reps[1]>reps[1])return null;
        return {sets:[row.sets,row.sets],reps:[...p.reps],rir:[p.rir,5],methods:[p.progressionMethod],effortOnly:true};
    }
    const minimumRir=Math.max(p.role==='hypertrophy_compound'?1:0,p.effortContext?.experience==='novice'?2:0,
        p.effortContext&&p.role==='hypertrophy_isolation'&&['hypertrophy_accumulation','mixed_accumulation'].includes(week.phase)?1:0);
    if(p.restAdjustment)return composableCatalogRest(row)?{sets:[2,20],reps,rir:[minimumRir,5],methods:[p.progressionMethod]}:
        {sets:[row.sets,row.sets],reps:[reps[0],Math.min(reps[1],p.reps[1])],rir:[minimumRir,5],methods:[p.progressionMethod]};
    return {sets:[2,20],reps,rir:[minimumRir,5],methods:(p.loadingMode??(ex.flags?.bodyweight?'bodyweight':'external_load'))==='external_load'?['double','dynamic','linear','ladder']:[p.progressionMethod]};
}
// A personal prescription owns the row, not the position in an unpaired
// isolation session. Keep all other explicit locks and specialized rows
// protected. This predicate never authorizes a dose or method change.
export function personalExerciseOrderEditable(week,session,row,catalog){
    const p=row?.prescription;
    if(!p||p.role!=='hypertrophy_isolation'||p.advancedTechnique||p.percentageProtocol||
        p.legacyPercentageReference||p.legacyAdvancedProgression||row.protected||
        p.owner==='manual'||Object.values(p.ownership??{}).includes('user')||p.progressionSelection?.source==='manual')return false;
    if(!row.userOwned&&!slotHeld(week,row)&&!row.reviewedPrescription)return true;
    const authored=row.reviewedPrescription;
    if(!row.exerciseId.startsWith('custom:')||row.userOwned!==true||
        !week.protectedSlotIds?.includes(row.slotId)||authored?.policyVersion!=='reviewed-program-prescription-v1'||
        authored.progression!=='engine'||authored.method!==undefined||Object.keys(authored).sort().join(',')!=='policyVersion,progression')return false;
    const bounds=manualProgramPrescriptionBounds(week,session,row,catalog);
    return !!bounds&&validBand(p.reps)&&row.sets>=bounds.sets[0]&&row.sets<=bounds.sets[1]&&
        p.reps[0]>=bounds.reps[0]&&p.reps[1]<=bounds.reps[1]&&Number.isSafeInteger(p.rir)&&
        p.rir>=bounds.rir[0]&&p.rir<=bounds.rir[1]&&bounds.methods.includes(p.progressionMethod);
}
// Shared UI/engine eligibility for rest-only changes to an authored
// personal row. Its existing prescription lock is never removed.
export function personalAuthoredRestEditable(week,session,row,catalog){
    if(!row?.reviewedPrescription||week?.phase==='peak')return false;
    if(row.exerciseId.startsWith('custom:'))return ['double','dynamic'].includes(row.prescription?.progressionMethod)&&
        personalExerciseOrderEditable(week,session,row,catalog);
    const q=row.reviewedPrescription,p=row.prescription;
    if(row.userOwned!==true||!week?.protectedSlotIds?.includes(row.slotId)||
        q.policyVersion!=='reviewed-program-prescription-v1'||q.progression!=='engine'||q.method!==undefined||
        Object.keys(q).sort().join(',')!=='policyVersion,progression'||p?.progressionSelection?.source==='manual')return false;
    const bounds=manualProgramPrescriptionBounds(week,session,row,catalog);
    return !!bounds&&validBand(p.reps)&&row.sets>=bounds.sets[0]&&row.sets<=bounds.sets[1]&&
        p.reps[0]>=bounds.reps[0]&&p.reps[1]<=bounds.reps[1]&&Number.isSafeInteger(p.rir)&&
        p.rir>=bounds.rir[0]&&p.rir<=bounds.rir[1]&&bounds.methods.includes(p.progressionMethod);
}
// A method chosen in the original recipe owns the method, not the
// working dose. Only this separate method-only review can replace it.
// The caller still has to prove exact saved-recipe reconstruction.
export function personalMethodSwitchBounds(week,session,row,catalog,{allowReviewedRest=false}={}){
    const p=row?.prescription,selection=p?.progressionSelection;
    if(!p||typeof row.exerciseId!=='string'||!row.exerciseId.startsWith('custom:')||row.userOwned||row.protected||row.reviewedPrescription||
        p.role!=='hypertrophy_isolation'||!['double','dynamic'].includes(p.progressionMethod))return null;
    const copy=structuredClone(row);
    if(p.restAdjustment){
        // The default remains the accepted finite guard. The exact
        // continuous caller separately establishes its saved scope.
        if(!allowReviewedRest||!validReviewedRest(p)||
            Object.keys(p.restAdjustment).sort().join(',')!=='policyVersion,referenceSeconds,source'||
            session.executionGroups?.some(g=>g.optionIds.includes(row.slotId)))return null;
        copy.prescription.restSeconds=p.restAdjustment.referenceSeconds;
        delete copy.prescription.restAdjustment;
    }
    if(selection?.source==='manual'){
        if(selection.status!=='method_selected'||selection.reason!=='EXPLICIT_METHOD_RETAINED'||
            selection.method!==p.progressionMethod||Object.keys(selection).sort().join(',')!=='method,reason,source,status')return null;
        // Ignore only the original method marker for ordinary policy
        // eligibility; never persist this projection or clear a slot lock.
        delete copy.prescription.progressionSelection;
    }
    // Project only an independently reproducible, explicitly reviewed
    // ordinary sequential or equal-dose alternating group out
    // of eligibility; the actual row, order and group stay untouched.
    let eligibilitySession=session;
    const groups=(session?.executionGroups??[]).filter(g=>g.optionIds?.includes(row.slotId));
    if(groups.length){
        if(groups.length!==1||week?.reviewedPairEdit!==true)return null;
        const group=groups[0];
        if(!['ordered_sequence','superset'].includes(group.kind)||
            (group.kind==='ordered_sequence'?group.schedule!==null:!group.schedule)||group.dayId!==session.dayId||
            group.optionIds.length!==2||group.optionIds[0]===group.optionIds[1])return null;
        const members=group.optionIds.map(id=>session.exercises?.find(e=>e.slotId===id));
        if(members.some(e=>!e||!Number.isSafeInteger(e.sets)||e.sets<2||
            e.prescription?.role!=='hypertrophy_isolation'||e.prescription?.advancedTechnique||
            e.prescription?.strengthScheme||e.prescription?.straightCurve||e.prescription?.percentageProtocol||
            e.prescription?.legacyPercentageReference||e.prescription?.legacyAdvancedProgression||
            e.prescription?.owner==='manual'||e.prescription?.restAdjustment||
            e.prescription?.legacyEffortProfile||e.prescription?.techniqueContext||
            Object.values(e.prescription?.ownership??{}).includes('user')))return null;
        const first=session.exercises.findIndex(e=>e.slotId===group.optionIds[0]);
        if(first<0||session.exercises[first+1]?.slotId!==group.optionIds[1])return null;
        const spec={id:group.id,kind:group.kind,optionIds:group.optionIds,
            ...(group.kind==='superset'?{transitionSeconds:group.schedule.transitionSeconds}:{})};
        const policy=week.constructionLimits?.swapPolicy;
        if(!policy?.pairs?.some(q=>q.id===spec.id&&q.kind===spec.kind&&
            Object.keys(q).sort().join(',')===(group.kind==='superset'?'id,kind,optionIds,transitionSeconds':'id,kind,optionIds')&&
            JSON.stringify(q.optionIds)===JSON.stringify(spec.optionIds)&&q.transitionSeconds===spec.transitionSeconds))return null;
        const defs=new Map(catalog.map(e=>[e.id,e]));
        const visits=members.map(e=>({id:e.slotId,dayId:session.dayId,exerciseId:e.exerciseId,role:e.prescription.role,
            requiredSets:e.sets,maximumSets:e.sets,activeSeconds:e.activeSeconds,restSeconds:e.prescription.restSeconds,
            barbell:defs.get(e.exerciseId)?.flags?.barbell}));
        const compiled=normalizePairs([spec],visits);
        if(compiled.status!=='pairs_ready'||JSON.stringify(compiled.pairs[0])!==JSON.stringify(group)||
            validateCatalogPairs({pairs:[spec],allowSupersets:policy.allowSupersets},visits,defs).status!=='pairs_ready')return null;
        eligibilitySession={...session,executionGroups:session.executionGroups.filter(g=>g!==group)};
    }
    const bounds=manualProgramPrescriptionBounds(week,eligibilitySession,copy,catalog);
    if(!bounds||!bounds.methods.includes('double')||!bounds.methods.includes('dynamic')||
        row.sets<bounds.sets[0]||row.sets>bounds.sets[1]||!validBand(p.reps)||
        p.reps[0]<bounds.reps[0]||p.reps[1]>bounds.reps[1]||!Number.isSafeInteger(p.rir)||p.rir<bounds.rir[0]||p.rir>bounds.rir[1])return null;
    return {sets:[row.sets,row.sets],reps:[...p.reps],rir:[p.rir,p.rir],methods:['double','dynamic']};
}
export function reviewedProgramPrescription(week,session,row,catalog,choice,{allowReviewedRest=false}={}){
    const methodOnly=!!row?.prescription&&choice?.method!==undefined&&choice.method!==row.prescription.progressionMethod&&
        choice.sets===row?.sets&&validBand(choice.reps)&&choice.reps.every((n,i)=>n===row.prescription.reps[i])&&choice.rir===row.prescription.rir;
    const bounds=(methodOnly?personalMethodSwitchBounds(week,session,row,catalog,{allowReviewedRest}):null)??manualProgramPrescriptionBounds(week,session,row,catalog);
    // Reps the row already has are not a new choice: a swapped-in lift keeps
    // the program's rep range even where its own band is narrower (Hammer or
    // Behind-the-Back Cable Curl in a Machine Curl slot), and an effort or
    // rest change, or giving the targets back, must not be refused for it.
    const sameReps=validBand(row?.prescription?.reps)&&validBand(choice?.reps)&&choice.reps.every((n,i)=>n===row.prescription.reps[i]);
    if(!bounds||!choice||!validBand(choice.reps)||!Number.isSafeInteger(choice.sets)||choice.sets<bounds.sets[0]||choice.sets>bounds.sets[1]||
        !sameReps&&(choice.reps[0]<bounds.reps[0]||choice.reps[1]>bounds.reps[1])||!Number.isSafeInteger(choice.rir)||choice.rir<bounds.rir[0]||choice.rir>bounds.rir[1]||
        choice.method!==undefined&&!bounds.methods.includes(choice.method))return null;
    if(bounds.effortOnly&&(choice.reps.some((n,i)=>n!==row.prescription.reps[i])||choice.sets!==row.sets||
        choice.rir<=row.prescription.rir||choice.method!==undefined&&choice.method!==row.prescription.progressionMethod))return null;
    const next=structuredClone(row),p=next.prescription;
    next.sets=choice.sets;
    // Do not claim a shorter measured session from a smaller rep range.
    next.activeSeconds=Math.max(row.activeSeconds,Math.ceil(row.activeSeconds*choice.reps[1]/p.reps[1]));
    if(!Number.isSafeInteger(next.activeSeconds)||next.activeSeconds<1||next.activeSeconds>600)return null;
    // A method-only change must preserve the exact dose/effort bytes.
    if(choice.sets!==row.sets||choice.reps.some((n,i)=>n!==p.reps[i])||choice.rir!==p.rir){
        p.reps=[...choice.reps];p.rir=choice.rir;p.repSource='reviewed_manual_range';
        delete p.effortAdjustment;delete p.repFlex;
        const flex=compileRepFlex(catalog.find(e=>e.id===row.exerciseId),p.role,week.phase,p.reps);
        if(flex&&p.rir>=1)p.repFlex=flex;
    }
    const changedMethod=choice.method!==undefined&&choice.method!==p.progressionMethod;
    if(changedMethod){
        // Same basic external-load methods as the canonical selector. No
        // advanced scheme, evidence or calibration is authorized here.
        if(bounds.methods.length<2)return null;
        p.progressionMethod=choice.method;
        p.progressionSelection={status:'method_selected',method:choice.method,source:'manual',reason:'EXPLICIT_METHOD_RETAINED'};
        p.loadingMode='external_load';
    }
    next.userOwned=true;
    next.reviewedPrescription={policyVersion:'reviewed-program-prescription-v1',progression:'engine',
        ...(changedMethod||row.reviewedPrescription?.method?{method:p.progressionMethod}:{})};
    return next;
}

// A reviewed longer rest interval is an explicit hypertrophy prescription,
// not an automatic fatigue inference. It must be included in construction
// timing, and is not permitted for advanced/paired protocols.
export function reviewedAccessoryRest(prescription,seconds){
    if(!prescription||!['hypertrophy_compound','hypertrophy_isolation'].includes(prescription.role)||
        !Number.isSafeInteger(seconds)||seconds<prescription.restSeconds||
        seconds>(prescription.role==='hypertrophy_compound'?300:180))return null;
    if(seconds===prescription.restSeconds)return structuredClone(prescription);
    return {...structuredClone(prescription),restSeconds:seconds,
        restAdjustment:{policyVersion:'reviewed-accessory-rest-v1',referenceSeconds:prescription.restSeconds,
            source:'explicit_review'}};
}

// A persisted rest choice must match the reviewed policy, not merely
// contain an arbitrary restAdjustment object.
export function validReviewedRest(p){
    const a=p?.restAdjustment;
    if(!a)return false;
    const reference=p.role==='hypertrophy_isolation'?90:p.role==='hypertrophy_compound'?150:null;
    return reference!==null&&a.policyVersion==='reviewed-accessory-rest-v1'&&
        a.source==='explicit_review'&&a.referenceSeconds===reference&&
        Number.isSafeInteger(p.restSeconds)&&p.restSeconds>reference&&
        p.restSeconds<=(p.role==='hypertrophy_isolation'?180:300)&&
        !p.advancedTechnique&&!p.strengthScheme&&!p.straightCurve&&!p.percentageProtocol&&
        p.progressionSelection?.source!=='manual';
}

// The ordinary rest validator deliberately rejects manual progression
// selections. Only an exact reviewed personal method-owned row with its
// recorded identity lock can prove the additional, independent rest choice.
// This validator does not authorize new edits or relax the generic guard.
export function validReviewedPersonalMethodRest(week,row){
    const p=row?.prescription,q=row?.reviewedPrescription,selection=p?.progressionSelection;
    if(!p||typeof row.exerciseId!=='string'||!row.exerciseId.startsWith('custom:')||
        row.userOwned!==true||row.protected||p.role!=='hypertrophy_isolation'||
        !['double','dynamic'].includes(p.progressionMethod)||p.loadingMode!=='external_load'||
        p.owner==='manual'||Object.values(p.ownership??{}).includes('user')||p.techniqueContext||
        p.legacyPercentageReference||p.legacyAdvancedProgression||p.legacyEffortProfile||p.legacyRepRangeException||p.manualRirRange||
        q?.policyVersion!=='reviewed-program-prescription-v1'||q.progression!=='engine'||q.method!==p.progressionMethod||
        Object.keys(q).sort().join(',')!=='method,policyVersion,progression'||
        selection?.status!=='method_selected'||selection.method!==q.method||selection.source!=='manual'||
        selection.reason!=='EXPLICIT_METHOD_RETAINED'||Object.keys(selection).sort().join(',')!=='method,reason,source,status'||
        !week?.protectedSlotIds?.includes(row.slotId)||!week.exerciseSwapSelections?.some(x=>
            x.policyVersion==='exercise-swap-selection-v1'&&x.slotId===row.slotId&&x.exerciseId===row.exerciseId)||
        !p.restAdjustment||Object.keys(p.restAdjustment).sort().join(',')!=='policyVersion,referenceSeconds,source'||
        week.sessions?.some(s=>s.executionGroups?.some(g=>g.optionIds.includes(row.slotId))))return false;
    const base=structuredClone(p);delete base.progressionSelection;
    return validReviewedRest(base);
}

/** Resolve final chosen rows by stable IDs and independently verify the
 * exact timing and prescription inputs. Does not authorize issuance.
 * A legacy numeric fixture without prescription metadata remains a
 * numeric-only review; mixed metadata cannot be represented as complete. */
export function realizePrescriptionRows(policy,phase,week,weeks,rows,catalog,blockId){
    const visits=new Map(policy.visits.map(v=>[v.id,v]));
    const definitions=new Map(catalog.map(e=>[e.id,e]));
    const selected=rows.map(r=>({row:r,visit:visits.get(r.optionId)}));
    const declared=policy.visits.some(v=>v.role!==undefined);
    if(!declared)return policy.pairs?.length?{status:'unresolved',reason:'PAIR_REQUIRES_PRESCRIPTIONS'}:{status:'numeric_only',sessions:[]};
    const sessions=policy.days.map(d=>({dayId:d.id,...(d.intent===undefined?{}:{intent:d.intent}),exercises:[]}));
    const byDay=new Map(sessions.map(d=>[d.dayId,d]));
    for(const {row,visit} of selected){
        if(!visit||!byDay.has(visit.dayId)||!roles.has(visit.role))
            return {status:'unresolved',reason:'MISSING_ROLE_OR_ID'};
        const seed=policy.seedRetainedRoster===true?policy.retainedRows?.find(r=>r.seeded===true&&r.exercise.slotId===row.optionId):null;
        if(seed){
            const e=seed.exercise;
            if(seed.dayId!==visit.dayId||e.exerciseId!==visit.exerciseId||e.prescription.role!==visit.role||
                e.activeSeconds!==visit.activeSeconds||e.setupSeconds!==visit.setupSeconds||
                e.prescription.restSeconds!==visit.restSeconds||row.sets<e.sets||row.sets>seed.maximumSets)
                return {status:'unresolved',reason:'SEEDED_PRESCRIPTION_MISMATCH',optionId:row.optionId};
            byDay.get(visit.dayId).exercises.push({...structuredClone(e),sets:row.sets});
            continue;
        }
        let prescription=visitPrescription(definitions.get(visit.exerciseId),visit.role,phase,week,weeks,visit.effortContext);
        if(visit.reviewedRestSeconds!==undefined){
            if(visit.techniqueType!==undefined||visit.strengthStyle!==undefined||visit.percentage!==undefined||
                visit.progressionSelection?.source==='manual'||(policy.pairs??[]).some(p=>p.optionIds?.includes(visit.id)))
                return {status:'unresolved',reason:'REVIEWED_REST_PROTOCOL_CONFLICT',optionId:row.optionId};
            prescription=reviewedAccessoryRest(prescription,visit.reviewedRestSeconds);
        }
        const schemeRest=visit.percentage!==undefined&&visit.schemeRestSeconds!==undefined?visit.schemeRestSeconds:null;
        // Charge the actual primer rest before construction and verify it
        // again here so the saved audit agrees with the issued prescription.
        if(visit.speedPrimer===true&&prescription)prescription.restSeconds=120;
        if(!prescription||(schemeRest??prescription.restSeconds)!==visit.restSeconds||
            schemeRest!==null&&(schemeRest!==SCHEME_REST_SECONDS[visit.percentage.scheme]||schemeRest>=prescription.restSeconds))
            return {status:'unresolved',reason:'PRESCRIPTION_OR_TIME_MISMATCH',optionId:row.optionId};
        if(visit.progressionSelection!==undefined){
            const selection=visit.progressionSelection;
            if(selection?.status!=='method_selected'||
                !['double','dynamic','linear','ladder','e1rm','wave'].includes(selection.method)||
                !['manual','auto'].includes(selection.source)||
                !['external_load','bodyweight'].includes(visit.loadingMode)||
                (visit.loadingMode==='bodyweight'&&selection.method!=='ladder'))
                return {status:'unresolved',reason:'INVALID_PROGRESSION_SELECTION',optionId:row.optionId};
            prescription.progressionMethod=selection.method;
            prescription.progressionSelection=structuredClone(selection);
            prescription.loadingMode=visit.loadingMode;
        }
        if(visit.percentage!==undefined){
            const p=compilePercentagePrescription({...visit.percentage,phase,week,weeks,blockId});
            const ex=definitions.get(visit.exerciseId);
            if(!p||p.rows.length!==row.sets||!ex.flags.barbell||
                (p.tier==='t2'?visit.role!=='secondary_strength':visit.role!=='primary_strength')||
                visit.progressionSelection?.source!=='auto'||visit.loadingMode!=='external_load'||
                visit.techniqueType!==undefined||visit.strengthStyle!==undefined||
                p.rows.some(t=>t.reps<ex.practicalReps[0]||t.reps>ex.practicalReps[1]))
                return {status:'unresolved',reason:'PERCENTAGE_PRESCRIPTION_CONFLICT',optionId:row.optionId};
            prescription.percentageProtocol=p;
            if(schemeRest!==null)prescription.restSeconds=schemeRest;
            prescription.progressionMethod='percentage';
            prescription.progressionSelection={status:'method_selected',method:'percentage',source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'};
            prescription.reps=[Math.min(...p.rows.map(t=>t.reps)),Math.max(...p.rows.map(t=>t.reps))];
            prescription.rir=Math.min(...p.rows.map(t=>t.rir));
            prescription.repSource='authored_percentage_protocol';
            delete prescription.repFlex;
        }
        if(visit.strengthStyle==='straight_curve'&&(visit.role==='primary_strength'||
            (visit.role==='secondary_strength'&&['moderate','light'].includes(visit.exposure)))&&
            ['intermediate','advanced'].includes(visit.strengthExperience)&&
            ['double','linear'].includes(prescription.progressionMethod)&&
            prescription.progressionSelection?.source!=='manual'){
            const ex=definitions.get(visit.exerciseId);
            const curve=compileStrengthCurve({phase,week,weeks,blockId,exposure:visit.exposure,
                minimumReps:['moderate','light'].includes(visit.exposure)?ex.practicalReps[0]:1,
                ...(phase==='peak'&&weeks>=2&&ex.movementFamily==='hip_hinge'&&['heavy',undefined].includes(visit.exposure)&&ex.practicalReps[0]===1?{taperReps:1}:{})});
            if(curve){
                if(curve.topReps<ex.practicalReps[0]||curve.topReps>ex.practicalReps[1])
                    return {status:'unresolved',reason:'STRAIGHT_CURVE_CATALOG_RANGE',optionId:row.optionId};
                prescription.straightCurve=curve;
                prescription.reps=[curve.topReps,curve.topReps];
                prescription.rir=curve.topRir;
                prescription.repSource='weekly_strength_curve';
                delete prescription.repFlex;
            }else if(visit.exposure!==undefined)return {status:'unresolved',reason:'EXPOSURE_CURVE_UNAVAILABLE',optionId:row.optionId};
        }
        // A back-off variation stays a little short of the top sets' effort
        // (RIR 2-3 as they reach RIR 1; Haiden's SekuFit plan).
        if(visit.optionalSingle===true)prescription.optionalSingle=true;
        if(visit.backoffOf!==undefined){
            prescription.rir=Math.max(2,prescription.rir);
            // Its first weight starts about a tenth under the day's top sets
            // (logger-prefill.mjs); after that its own effort sets the weight.
            // The plan: about 10% lighter, 10-15% on a deadlift.
            const top=definitions.get(String(visit.backoffOf).split(':').slice(1).join(':'));
            prescription.backoffStart={slotId:visit.backoffOf,permille:top?.movementFamily==='hip_hinge'?875:900};
        }
        // A speed primer: 3 x 2 at about 70% of max. Two reps with ten in
        // reserve is that load (2 + 10 reps to failure ~ 71%), so the weight
        // the engine and the logger work out from effort agrees with it.
        if(visit.speedPrimer===true){
            if(visit.role!=='secondary_strength'||phase!=='peak'||row.sets<2||row.sets>3)
                return {status:'unresolved',reason:'SPEED_PRIMER_PRESCRIPTION_MISMATCH',optionId:row.optionId};
            prescription.reps=[2,2];prescription.rir=10;
            prescription.repSource='speed_primer';prescription.speedPrimer=true;
            delete prescription.repFlex;delete prescription.straightCurve;
        }
        if(visit.strengthStyle==='top_backoff'){
            const scheme=compileTopBackoff({phase,role:visit.role,sets:row.sets,rir:prescription.rir,
                experience:visit.strengthExperience,week,weeks,blockId});
            if(scheme){
                if(scheme.rows.some(r=>r.reps[0]<definitions.get(visit.exerciseId).practicalReps[0]||
                    r.reps[1]>definitions.get(visit.exerciseId).practicalReps[1]))
                    return {status:'unresolved',reason:'STRENGTH_SCHEME_CATALOG_RANGE',optionId:row.optionId};
                prescription.strengthScheme=scheme;
                delete prescription.repFlex;
            }
        }
        if(visit.techniqueType!==undefined){
            const reviewed=compileTechnique(definitions.get(visit.exerciseId),visit.role,phase,
                visit.techniqueExperience,visit.techniqueType);
            if(reviewed.status!=='technique_compiled'||visit.techniquePhase!==phase||prescription.rir>2)
                return {status:'unresolved',reason:'TECHNIQUE_PRESCRIPTION_MISMATCH',optionId:row.optionId};
            if(visit.builderExtension)prescription.builderExtension=true;
            prescription.advancedTechnique=reviewed.proposal;
            prescription.techniqueContext={source:visit.techniqueSource==='automatic'?'automatic':
                visit.techniqueSource==='manual'?'manual':'authored',
                phase,experience:visit.techniqueExperience};
        }
        if((['named-531-deload-v1','named-531beg-deload-v1'].includes(policy.terminalMainLiftDeload)&&week===4&&weeks===4||policy.texasRecoveryDay===visit.dayId)&&visit.role.startsWith('hypertrophy_')){
            // A lighter entire session, not just a lighter main lift. Keep ordinary
            // accessory identities and rep ranges; stop well short of failure.
            prescription.rir=Math.max(4,prescription.rir);
        }
        if(prescription.advancedTechnique||['e1rm','wave'].includes(prescription.progressionMethod))delete prescription.repFlex;
        byDay.get(visit.dayId).exercises.push({slotId:visit.id,exerciseId:visit.exerciseId,
            sets:row.sets,prescription,activeSeconds:visit.activeSeconds,setupSeconds:visit.setupSeconds});
    }
    const rank={primary_strength:0,secondary_strength:1,hypertrophy_compound:2,hypertrophy_isolation:3};
    // New Builder plans: within a role, big muscles before small ones, calves
    // and core last, and the athlete's focus muscles ahead of the rest.
    const muscleRank=policy.exerciseOrder?.policyVersion==='by_muscle_v1'?e=>{
        const direct=Object.entries(definitions.get(e.exerciseId)?.muscles??{}).filter(([,v])=>v?.credit===1).map(([m])=>m);
        const place=Math.min(...direct.map(m=>SESSION_MUSCLE_ORDER.indexOf(m)).filter(i=>i>=0),SESSION_MUSCLE_ORDER.length);
        return place-(direct.some(m=>policy.exerciseOrder.first.includes(m))?100:0);
    }:()=>0;
    const seedOrder=new Map((policy.retainedRows??[]).filter(r=>r.seeded).map((r,i)=>[r.exercise.slotId,i]));
    for(const s of sessions)s.exercises.sort((a,b)=>policy.seedRetainedRoster===true?
        (seedOrder.get(a.slotId)??Infinity)-(seedOrder.get(b.slotId)??Infinity):
        rank[a.prescription.role]-rank[b.prescription.role]||muscleRank(a)-muscleRank(b)||order(a.slotId,b.slotId));
    // A speed primer day is optional in Haiden's SekuFit plan ("or full
    // rest"): its title says so wherever the day is shown, and it can be
    // skipped from the schedule like any day.
    for(const s of sessions)if(s.exercises.length&&s.exercises.every(e=>e.prescription.speedPrimer===true))s.label='Speed primer (optional)';
    const checked=validateCatalogPairs(policy,policy.visits,definitions);
    if(checked.status!=='pairs_ready')return {status:'unresolved',reason:checked.reason};
    const pairing=normalizePairs(policy.pairs,selected.map(({row,visit})=>({
        ...visit,barbell:definitions.get(visit.exerciseId).flags.barbell,
        extensionSeconds:visit.techniqueType===undefined?0:1
    })));
    if(pairing.status!=='pairs_ready')return {status:'unresolved',reason:pairing.reason};
    for(const s of sessions){
        const groups=pairing.pairs.filter(p=>p.dayId===s.dayId);
        if(!groups.length)continue;
        const bySlot=new Map(s.exercises.map(e=>[e.slotId,e]));
        const used=new Set(groups.flatMap(p=>p.optionIds));
        // Keep unpaired work first. Authored pairs are contiguous and in
        // the declared order, never alphabetically reordered.
        s.exercises=s.exercises.filter(e=>!used.has(e.slotId));
        s.executionGroups=[];
        for(const group of groups){
            const pair=group.optionIds.map(id=>bySlot.get(id));
            if(pair.some((e,i)=>!e||e.sets!==visits.get(group.optionIds[i]).requiredSets))
                return {status:'unresolved',reason:'PAIR_REQUIRED_SETS_MISMATCH'};
            s.exercises.push(...pair);
            s.executionGroups.push(structuredClone(group));
        }
    }
    return {status:'prescribed_for_review',sessions};
}
