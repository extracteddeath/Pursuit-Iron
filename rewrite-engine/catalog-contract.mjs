import {validateCatalogPairs,normalizePairs} from './pair-policy.mjs';
import {compileRecoveryBudgets,recoveryCredits} from './recovery-policy.mjs';
import {compileTechnique} from './technique-policy.mjs';
import {CORE_PARTS,partLift} from './core-parts.mjs';

// Read-only bridge from the existing exercise catalog data shape. No
// legacy generation or ranking imports. Day placement, timing and dose
// bounds must be supplied explicitly by a reviewed policy; this adapter
// does not invent them or silently omit required/retained movements.
const array=v=>Array.isArray(v);
const key=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(v);
const milli=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1&&
    Math.abs(v*1000-Math.round(v*1000))<1e-7?Math.round(v*1000):null;
const regions={chest:'chest',lats:'back',upper_back:'back',side_delts:'side_delts',
    rear_delts:'rear_delts',biceps:'biceps',triceps:'triceps',quads:'quads',
    hamstrings:'hamstrings',glutes:'glutes',calves:'calves',core:'core'};
// A day covers a muscle with an exercise that trains it at half credit or
// more (a row covers the rear delts); arms and glutes need their own
// exercise, since a press or a row alone left Upper days without curls or
// extensions, and a squat or an abduction alone left glute days short.
const covers=(ex,m)=>(ex.muscles?.[m]?.credit??0)>=(['biceps','triceps','glutes'].includes(m)?1:0.5);
// Rows whose lat work counts beyond the usual 0.4 of a row (Haiden's pick,
// Dec 30, from Nippard's program, which lists lats as a primary mover on
// both): the neutral-grip seated cable row in full, the chest-supported machine
// row at half, since its elbows-out path works the upper back more. A weekly
// pulldown is still required; this only changes how the rows count.
export const ROW_LAT_CREDIT=Object.freeze({'seated-row':1,'close-cable-row':1,chest_supported_row:.5});
export function regionalCredit(ex,region){
    const family=ex.movementFamily,part=ex.legacyPart,sub=ex.legacySubregion;
    if(region==='lats'&&Object.hasOwn(ROW_LAT_CREDIT,ex.id))return ROW_LAT_CREDIT[ex.id];
    if(region==='side_delts')return family==='lateral_raise'||sub==='side_delts'?1:0;
    if(region==='rear_delts')return family==='rear_delt'||sub==='rear_delts'?1:0;
    if(region==='lats'){
        if(part==='upper_back')return .4;
        if(part==='lats'||family==='vertical_pull'||family==='shoulder_extension')return 1;
        return family==='horizontal_pull'?.4:0;
    }
    if(region==='upper_back'){
        if(part==='lats')return family==='shoulder_extension'?0:.4;
        if(part==='upper_back'||family==='horizontal_pull')return 1;
        return family==='vertical_pull'?.4:0;
    }
    return ex.muscles[regions[region]]?.credit??0;
}
export const PATTERN_LEDGERS=Object.freeze(['vertical_pull','knee_flexion','hip_hinge','squat']);
// A day's main patterns (program audit DAY_MISSING_PATTERN), credited one per
// working set of a lift that is one: a pressing compound, a row, a pulldown
// or pull-up, any pulling compound, a squat or leg press, a hamstring hinge
// or curl, or a lower-body compound.
export const DAY_PATTERN_CREDITS=Object.freeze({
    horizontal_press:x=>x.flags?.compound===true&&x.movementFamily==='horizontal_press',
    press:x=>x.flags?.compound===true&&['horizontal_press','vertical_press'].includes(x.movementFamily),
    vertical_press:x=>x.flags?.compound===true&&x.movementFamily==='vertical_press',
    row:x=>x.flags?.compound===true&&x.movementFamily==='horizontal_pull',
    compound_vertical_pull:x=>x.flags?.compound===true&&x.movementFamily==='vertical_pull',
    pull:x=>x.flags?.compound===true&&['horizontal_pull','vertical_pull'].includes(x.movementFamily),
    upper:x=>x.flags?.compound===true&&['horizontal_press','vertical_press','horizontal_pull','vertical_pull'].includes(x.movementFamily),
    squat_or_press:x=>['squat','leg_press'].includes(x.movementFamily),
    hamstring:x=>['hip_hinge','knee_flexion'].includes(x.movementFamily)&&(x.muscles?.hamstrings?.credit??0)>=.5,
    lower:x=>x.flags?.compound===true&&['squat','leg_press','hip_hinge'].includes(x.movementFamily)});
const PATTERN_FAMILIES=Object.freeze({squat:['squat','leg_press']});
// A plan's build asks this millions of times for the same few names.
const LEDGER_NAMES=new Map();
function ledgerName(target){
    let parts=LEDGER_NAMES.get(target);
    if(!parts){const [kind,name,...extra]=target.split('.');parts={kind,name:extra.length?'':name};if(LEDGER_NAMES.size<5000)LEDGER_NAMES.set(target,parts);}
    return parts;
}
// What one set of a lift counts for one target, kept per lift: the catalog's
// entries never change while a plan is built.
const LIFT_CREDITS=new WeakMap();
function contribution(ex,target){
    let kept=LIFT_CREDITS.get(ex);
    if(!kept)LIFT_CREDITS.set(ex,kept=new Map());
    let amount=kept.get(target);
    if(amount===undefined)kept.set(target,amount=creditOf(ex,target));
    return amount;
}
function creditOf(ex,target){
    const {kind,name}=ledgerName(target);
    if(!name)return null;
    if(kind==='region')return Object.hasOwn(regions,name)?milli(regionalCredit(ex,name)):null;
    // Weekly movement-pattern ledger: one per working set of that family.
    // A hinge counts only when it trains the hamstrings (an RDL or a
    // deadlift, not a back extension, superman or rack pull), and a vertical
    // pull only when it is a pulldown or pull-up, not a straight-arm pulldown.
    if(kind==='daypattern')return Object.hasOwn(DAY_PATTERN_CREDITS,name)?(DAY_PATTERN_CREDITS[name](ex)?1000:0):null;
    // One per working set of a lift for that part of the midsection.
    if(kind==='pattern'&&CORE_PARTS.includes(name))return partLift(ex,name)?1000:0;
    if(kind==='pattern')return PATTERN_LEDGERS.includes(name)?((PATTERN_FAMILIES[name]??[name]).includes(ex.movementFamily)&&
        (name!=='hip_hinge'||(ex.muscles.hamstrings?.credit??0)>=.5)&&(name!=='vertical_pull'||ex.flags.compound===true)?1000:0):null;
    // Regional direct dose is not the aggregate back ledger or partial regional credit.
    if(kind==='direct'&&['lats','upper_back'].includes(name))
        return regionalCredit(ex,name)===1&&ex.muscles.back?.credit===1?1000:0;
    const credit=milli(ex.muscles[name]?.credit??0);
    if(credit===null)return null;
    if(kind==='fractional')return credit;
    if(kind==='direct')return credit===1000?1000:0;
    return null;
}
// What one working set of ex adds to an audit ledger (thousandths of a set), or
// 0. Screens use it to count the lifter's own lifts beside the engine's audit.
export function catalogLedgerContribution(ex,target){
    return ex?.muscles&&typeof target==='string'?contribution(ex,target)??0:0;
}
export function catalogDirectCredit(ex,muscle){
    if(!ex?.muscles||typeof muscle!=='string')return 0;
    return contribution(ex,'direct.'+muscle)??0;
}
// Lifts the catalog lists as bodyweight or generic machine work that need one
// specific piece of gear (planner review I24). Kept outside the catalog data
// so saved plans keep their catalog fingerprint; a gym lists the gear to get them.
export const GEAR_ONLY_EXERCISES=Object.freeze({'ab-wheel':['abwheel'],'wrist-roller':['wristroller'],gripper:['gripper'],'neck-harness':['neckharness'],
    'single-leg-press':['leg_press','legpress'],'leg-press-calf':['leg_press','legpress']});
// Setups a catalog lift is done on now, where the saved catalog lists others.
// Kept outside the data for the same reason. Chest-Supported Row is the row
// machine (Haiden, Dec 27); Chest-Supported Dumbbell Row is the dumbbell one.
export const SETUP_OVERRIDES=Object.freeze({chest_supported_row:Object.freeze([Object.freeze(['machinerow']),Object.freeze(['machine'])])});
// Names shown for catalog lifts whose saved name can't change: a saved plan's
// construction is fingerprinted with the catalog as it was, so the data keeps
// its name and screens show this one.
export const DISPLAY_NAMES=Object.freeze({
    // Haiden, Dec 27: the machine row, beside Chest-Supported Dumbbell Row.
    chest_supported_row:'Chest-Supported Row (Machine)',
    // Haiden, Dec 30: the serratus and obliques lift he does is a high-to-low chop.
    'cable-woodchop':'High-to-Low Cable Chop'});
export const displayName=ex=>ex?(DISPLAY_NAMES[ex.id]??ex.name):undefined;
// Catalog lifts that aren't real exercises. Their data stays (saved plans
// fingerprint the catalog), and a saved plan that has one still runs, but no
// new plan picks one and no swap offers one.
// Haiden, Dec 30: "Bent-over DB Pullover isn't a real exercise".
// Dec 30, the same for Cable Face Shrug ("not sure what that is and can't find online").
// Lifts the catalog files under another movement than the one they train:
// a Y-raise is a side-delt raise, not an overhead press. Their data stays;
// picks and swaps read the movement here (Haiden, Dec 30: a Push day had a
// cable Y-raise in its press slot, then lateral raises, and no shoulder press).
export const MOVEMENT_AS=Object.freeze({'cable-y-raise':'lateral_raise','prone-y-raise':'lateral_raise'});
export const movementOf=ex=>MOVEMENT_AS[ex?.id]??ex?.movementFamily;
// The lifts most people train, per muscle, best first (Haiden, Dec 30: "Yes,
// common lifts first", from his SekuFit plan and the lifts he swapped to).
// Builds pick them before the variations when the gym and the day allow; the
// variations stay in every swap list. COMMON_BONUS is added to a lift's
// preference, so a listed lift outranks an unlisted one of its movement.
export const COMMON_LIFTS=Object.freeze({
    lats:['wide-pulldown','lat-pulldown','pullup','assisted-pullup','one-arm-pulldown','cable-pullover'],
    upper_back:['chest_supported_row','barbell_row','seated-row','one_arm_db_row'],
    chest:['barbell_bench','low-inc-bb-bench','machine_press','incline_db_press','cable_fly','pec-deck'],
    overhead_press:['machine_ohp','barbell_ohp','seated-db-press'],
    side_delts:['cable_lateral_raise','db_lateral_raise','machine-lat-raise'],
    rear_delts:['rear_delt_fly','rear-fly','face-pull'],
    traps:['smith-shrug','bb-shrug','db-shrug'],
    biceps:['ez-cable-curl','inc-curl','preacher_curl','db_curl'],
    brachialis:['hammer','reverse-curl'],
    triceps:['overhead_cable_triceps','pushdown','lying-db-ext'],
    quads:['back_squat','hack_squat','leg_press','leg_extension','walking-lunge'],
    hamstrings:['conventional_deadlift','rdl','db_rdl','seated_leg_curl','lying-curl'],
    glutes:['machine-hip-thrust','hip-thrust','hip-abduction','adduction-machine'],
    calves:['seated-calf','standing_calf','leg-press-calf'],
    core:['machine-crunch','cable_crunch','hanging-raise','cable-woodchop'],
    forearms:['wrist-curl','reverse-wrist-curl'],
    neck:['neck-extension'],
    tibialis:['tibialis-raise'],
    lower_back:['back-ext-45']});
const COMMON_RANK=new Map();
for(const ids of Object.values(COMMON_LIFTS))ids.forEach((id,i)=>{if(!COMMON_RANK.has(id))COMMON_RANK.set(id,100-4*i);});
export const COMMON_BONUS=id=>COMMON_RANK.get(id)??0;
export const NOT_OFFERED=Object.freeze(new Set(['bent-db-pullover','cable-face-shrug']));
export function catalogExerciseEligible(ex,equipment,allowBodyweight,excluded){
    if(Object.hasOwn(GEAR_ONLY_EXERCISES,ex?.id)&&!GEAR_ONLY_EXERCISES[ex.id].some(k=>equipment.has(k)))return false;
    if(excluded.has(ex.id)||!ex.flags||typeof ex.flags.barbell!=='boolean'||
        typeof ex.flags.bodyweight!=='boolean'||!array(ex.equipment))return false;
    // The legacy assisted chin-up lacks the bodyweight flag carried by
    // assisted dips and pull-ups. Keep the stored catalog fingerprint intact.
    if((ex.id==='assisted-chinup'||ex.flags.bodyweight||ex.equipment.includes('bodyweight'))&&!allowBodyweight)return false;
    const alternatives=ex.equipmentAlternatives??[];
    if(!array(alternatives))return false;
    return (SETUP_OVERRIDES[ex.id]??[ex.equipment,...alternatives]).some(setup=>array(setup)&&setup.every(item=>
        item==='bodyweight'?allowBodyweight:equipment.has(item)));
}
const refused=(reason,detail)=>({status:'invalid_request',reason,detail,contract:null});
// Explicit same-week session windows, not inferred calendar adjacency.
// Caps are integer milli-sets; direct and fractional credits remain separate.
// Ordinary working sets only: technique fatigue extensions use their own ledger.
function compileMuscleWindows(raw,days,catalog){
    if(raw===undefined)return {status:'ready',windows:[],targets:[]};
    if(!Array.isArray(raw)||raw.length>100)return refused('INVALID_MUSCLE_WINDOWS',null);
    const validDays=new Set(days.map(d=>d.id)),muscles=new Set(catalog.flatMap(ex=>Object.keys(ex.muscles)));
    const seen=new Set(),windows=[];
    for(const w of raw){
        if(!w||typeof w.id!=='string'||! /^[A-Za-z0-9_-]{1,60}$/.test(w.id)||seen.has(w.id)||
            !['direct','fractional','daypattern'].includes(w.kind)||!(w.kind==='daypattern'?Object.hasOwn(DAY_PATTERN_CREDITS,w.muscle):muscles.has(w.muscle))||
            (w.minimumMilliSets!==undefined&&(!Number.isSafeInteger(w.minimumMilliSets)||w.minimumMilliSets<0||w.minimumMilliSets>(w.maximumMilliSets??0)))||
            !Array.isArray(w.dayIds)||!w.dayIds.length||new Set(w.dayIds).size!==w.dayIds.length||
            w.dayIds.some(d=>!validDays.has(d))||
            !Number.isSafeInteger(w.maximumMilliSets)||w.maximumMilliSets<0||w.maximumMilliSets>600000)
            return refused('INVALID_MUSCLE_WINDOW',w?.id??null);
        seen.add(w.id);
        windows.push({id:'window.'+w.id,creditKey:w.kind+'.'+w.muscle,dayIds:new Set(w.dayIds),maximumMilliSets:w.maximumMilliSets,minimumMilliSets:w.minimumMilliSets??0});
    }
    return {status:'ready',windows,targets:windows.map(w=>({id:w.id,min:w.minimumMilliSets,preferred:w.minimumMilliSets,max:w.maximumMilliSets,weight:1}))};
}
export function catalogWeekContract(input){
    if(!input||!array(input.catalog)||!array(input.days)||!array(input.targets)||
        !array(input.visits)||!array(input.equipment)||!array(input.excludedExerciseIds)||
        typeof input.allowBodyweight!=='boolean'||
        input.catalog.some(ex=>!ex||!key(ex.id)||!ex.muscles||typeof ex.muscles!=='object')||
        input.days.some(d=>!d||!key(d.id)||(d.equipmentOverride!==undefined&&!array(d.equipmentOverride)))||
        input.targets.some(t=>!t||!key(t.id))||
        input.visits.some(v=>!v||!key(v.id)||!key(v.exerciseId)||!key(v.dayId)))
        return refused('INVALID_CATALOG_CONTRACT',null);
    const catalog=new Map(input.catalog.map(ex=>[ex.id,ex]));
    const days=new Map(input.days.map(d=>[d.id,d]));
    if(catalog.size!==input.catalog.length||days.size!==input.days.length||
        new Set(input.visits.map(v=>v.id)).size!==input.visits.length)
        return refused('DUPLICATE_IDENTITY',null);
    const recovery=compileRecoveryBudgets(input.recoveryBudgets,input.days);
    if(recovery.status!=='ready')return refused(recovery.reason,recovery.detail);
    if(recovery.targets.some(t=>input.targets.some(x=>x.id===t.id)))return refused('DUPLICATE_RECOVERY_TARGET',null);
    const windows=compileMuscleWindows(input.muscleWindowBudgets,input.days,input.catalog);
    if(windows.status!=='ready')return windows;
    const derivedTargets=[...recovery.targets,...windows.targets];
    if(input.targets.length+derivedTargets.length>160||new Set([...input.targets,...derivedTargets].map(t=>t.id)).size!==input.targets.length+derivedTargets.length)
        return refused('DUPLICATE_OR_EXCESS_LEDGER_TARGETS',null);
    // Scope reuse to one contract. Equipment and fatigue windows can
    // differ by day even when the same exercise appears on multiple days.
    const targets=input.targets.map(t=>[t.id]);
    const baseCredits=new Map();
    const excluded=new Set(input.excludedExerciseIds),options=[],omitted=[];
    // Each day's equipment, once for all its visits.
    const gear=new Map(input.days.map(d=>{const set=new Set(d.equipmentOverride??input.equipment);return [d.id,{set,list:[...set].sort()}];}));
    for(const v of input.visits){
        const ex=catalog.get(v.exerciseId),day=days.get(v.dayId);
        if(!ex||!day)return refused('UNKNOWN_EXERCISE_OR_DAY',v.id);
        if(!Number.isSafeInteger(v.requiredSets)||v.requiredSets<0)
            return refused('INVALID_REQUIRED_SETS',v.id);
        if(!catalogExerciseEligible(ex,gear.get(day.id).set,
            input.allowBodyweight,excluded)){
            if(v.requiredSets>0)return refused('REQUIRED_EXERCISE_UNAVAILABLE',v.id);
            omitted.push({id:v.id,reason:'INELIGIBLE'});
            continue;
        }
        if(!baseCredits.has(ex)){
            const credits=[];
            for(const [id] of targets){
                const amount=contribution(ex,id);
                if(amount===null)return refused('INVALID_CATALOG_CREDIT',v.id+':'+id);
                if(amount)credits.push([id,amount]);
            }
            baseCredits.set(ex,credits);
        }
        const entries=baseCredits.get(ex).slice();
        for(const w of windows.windows){
            if(!w.dayIds.has(day.id))continue;
            const amount=contribution(ex,w.creditKey);
            if(amount===null)return refused('INVALID_MUSCLE_WINDOW_CREDIT',v.id+':'+w.id);
            if(amount)entries.push([w.id,amount]);
        }
        const stress=recoveryCredits(ex,day.id,recovery.budgets);
        if(stress.status!=='ready'){
            if(v.requiredSets>0)return refused(stress.reason,stress.detail);
            omitted.push({id:v.id,reason:stress.reason});continue;
        }
        let technique=null;
        if(v.techniqueType!==undefined){
            const reviewed=compileTechnique(ex,v.role,v.techniquePhase,v.techniqueExperience,v.techniqueType);
            if(reviewed.status!=='technique_compiled')return refused(reviewed.reason,v.id);
            // A fixed archived baseline may represent one original
            // straight set plus an optional reviewed extension. Ordinary
            // construction still needs at least two straight sets.
            const archivedSingle=v.archivedSingleTechnique===true&&v.requiredSets===1&&
                v.minimumVisitSets===1&&v.maximumSets===1;
            if(v.requiredSets<2&&!archivedSingle)return refused('EXPLICIT_TECHNIQUE_REQUIRES_WORKING_VISIT',v.id);
            technique=reviewed.proposal;
        }
        const extensionCredits=technique?Object.fromEntries(Object.entries(stress.credits)
            .map(([key,credit])=>[key,credit*technique.extraFatigueSetUnits])):{};
        options.push({id:v.id,exerciseId:ex.id,dayId:day.id,barbell:ex.flags.barbell,
            requiredSets:v.requiredSets,minimumVisitSets:v.minimumVisitSets,
            maximumSets:v.maximumSets,exclusiveGroup:v.exclusiveGroup,...(v.pairedGroup!==undefined?{pairedGroup:v.pairedGroup}:{}),...(v.fillOnly===true?{fillOnly:true}:{}),preference:v.preference,...(v.selectionRank!==undefined?{selectionRank:v.selectionRank}:{}),setupSeconds:v.setupSeconds,
            activeSeconds:v.activeSeconds,restSeconds:v.restSeconds,
            ...(v.balanceOnly?{balanceOnly:true}:{}),...(v.awayFromHome?{awayFromHome:true}:{}),...(day.minCompoundVisits&&ex.flags.compound?{compound:true}:{}),...(Array.isArray(day.coverMuscles)&&day.coverMuscles.some(m=>covers(ex,m))?{covers:day.coverMuscles.filter(m=>covers(ex,m))}:{}),balanceProtected:v.balanceProtected===true||v.progressionSelection?.source==='manual'||v.exposure!==undefined||v.percentage!==undefined||v.strengthStyle!==undefined,
            balanceContext:JSON.stringify([v.role??null,v.loadingMode??null,v.progressionSelection?.method??null,
                gear.get(day.id).list]),
            extensionSeconds:technique?.extraSeconds??0,extensionCredits,
            credits:{...Object.fromEntries(entries),...stress.credits}});
    }
    if(!options.length)return refused('NO_ELIGIBLE_OPTIONS',null);
    const catalogPairing=validateCatalogPairs(input,input.visits,catalog);
    if(catalogPairing.status!=='pairs_ready')return refused(catalogPairing.reason,catalogPairing.detail);
    const pairing=normalizePairs(input.pairs,options);
    if(pairing.status!=='pairs_ready')return refused(pairing.reason,pairing.detail);
    return {status:'ready_for_construction',omitted,contract:{
        days:input.days.map(({id,maximumSeconds,overheadSeconds,minVisits,maxVisits,maxBarbellVisits,balanceWorkload,spreadWorkload,minCompoundVisits,coverMuscles,minimumSeconds})=>
            ({id,maximumSeconds,overheadSeconds,...(minimumSeconds?{minimumSeconds}:{}),...(minVisits!==undefined?{minVisits}:{}),maxVisits,maxBarbellVisits,...(spreadWorkload?{spreadWorkload:true}:{}),...(minCompoundVisits?{minCompoundVisits}:{}),...(Array.isArray(coverMuscles)&&coverMuscles.length?{coverMuscles:[...coverMuscles]}:{}),...(balanceWorkload===true?{balanceWorkload}: {})})),
        targets:[...input.targets.map(({id,min,preferred,max,weight,basePreferred,raisableCeiling,floorMin,floorPreferred})=>({id,min,preferred,max,weight,...(Number.isInteger(basePreferred)?{basePreferred}:{}),...(Number.isInteger(floorMin)?{floorMin,...(Number.isInteger(floorPreferred)?{floorPreferred}:{})}:{}),...(raisableCeiling===true?{raisableCeiling:true}:{})})),...derivedTargets],
        options,pairs:input.pairs===undefined?undefined:structuredClone(input.pairs)
    }};
}

// Recompute a predecessor from executable prescriptions and the current
// catalog, never from cached audit totals or fabricated observed history.
export function executablePredecessor(week,catalog,targetIds){
    if(!Array.isArray(week?.sessions)||!Array.isArray(catalog)||!array(targetIds))
        return refused('INVALID_PREDECESSOR',null);
    const defs=new Map(catalog.map(e=>[e.id,e])),seen=new Set(),visits=[],dayIds=new Set();
    const dose=new Map(targetIds.map(id=>[id,0]));
    let workingSets=0;
    for(const day of week.sessions){
        if(!key(day?.dayId)||dayIds.has(day.dayId)||!array(day.exercises))
            return refused('INVALID_PREDECESSOR_DAY',day?.dayId);
        dayIds.add(day.dayId);
        for(const row of day.exercises){
            const ex=defs.get(row?.exerciseId);
            if(!ex||!key(row.slotId)||seen.has(row.slotId)||!Number.isSafeInteger(row.sets)||row.sets<1||row.sets>20)
                return refused('INVALID_PREDECESSOR_VISIT',row?.slotId);
            seen.add(row.slotId);workingSets+=row.sets;
            visits.push({id:row.slotId,exerciseId:row.exerciseId,dayId:day.dayId});
            for(const id of targetIds){
                const credit=contribution(ex,id);
                if(credit===null)return refused('INVALID_PREDECESSOR_CREDIT',id);
                dose.set(id,dose.get(id)+row.sets*credit);
            }
        }
    }
    return {status:'predecessor_ready',predecessor:{workingSets,
        ledger:[...dose].map(([id,actual])=>({id,actual})),
        dayOrder:week.sessions.map(s=>[s.dayId,s.intent??null]),visits}};
}
