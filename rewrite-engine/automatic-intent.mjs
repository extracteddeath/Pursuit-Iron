import {withVisitFloor,visitFloorActive} from './construct-week.mjs';
import {methodPolicyForSplit} from '../modules/next-engine/method-policy.js';
import {auditProgram,pushPullViolation,backFocused,compactWeekMayFit} from './program-audit.mjs';
import {brachialisCurl,isCurl,FLEXIBLE_PPL_CURL_GOAL} from './curl-bias.mjs';
import {reviewSupersetOpportunities} from './pair-policy.mjs';
import {bonus} from './regional-allocation.mjs';
import {validFutureExerciseIntents,constrainFutureExerciseVisits} from './future-exercise-intent.mjs';
import {weekDose,muscleRange,AUDIT_MUSCLES} from './program-audit.mjs';
import {automaticSplitMatches,validPhulBlock,validPhatBlock,validMainLiftWaveBlock,validTexasBlock,validBeginnerWaveBlock,TIERED_WAVE_SCHEMES,validTieredWaveBlock,validGzclpBlock,validStrengthFullBlock,validSbdBlock,validAcademyPrepBlock,FULL_BODY_PATTERN_ROTATION,ALTERNATING_UPPER_LOWER,alternatingUpperLowerDays} from './automatic-topologies.mjs';
import {reviewConstrainedSession} from './constrained-session-policy.mjs';
import {compilePercentagePrescription,SCHEME_REST_SECONDS} from './percentage-prescription.mjs';
import {allocateAutomaticExposures} from './automatic-exposures.mjs';
import {catalogExerciseEligible,DAY_PATTERN_CREDITS,NOT_OFFERED,movementOf,COMMON_BONUS} from './catalog-contract.mjs';
import {SAME_LIFT} from './exercise-directory.mjs';
import {reconstructPriorityBlock,reconstructPriorityCycle} from './construct-cycle.mjs';
import {planCycle,compileCyclePolicy} from './phase-policy.mjs';
import {visitPrescription,reviewedAccessoryRest} from './prescription-policy.mjs';
import {selectProgressionMethod} from './progression-selection.mjs';
import {isPersonalSelection} from './custom-exercise-catalog.mjs';
import {memo,nameOf,copyOf} from './pure-memo.mjs';
import {planningPriorities,ownLiftParts,partLift} from './core-parts.mjs';

// First automatic request producer. These explicit versioned reference
// bands are provisional coaching defaults, not measured individual MEV/MAV/MRV.
// Retained/issued/manual fields require separate ownership review before
// persistence. No calls to old generation, ranking or repair code.
const CORE=['chest','back','side_delts','rear_delts','front_delts','biceps',
    'triceps','quads','hamstrings','glutes','calves','core'];
const PRODUCTIVE=['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'];
// Traps, forearms and neck, when chosen, also take less weekly direct work:
// rows, deadlifts and every grip already load them.
// Neck and traps sit lowest: 3 neck and about 5 trap sets a week are a
// full dose next to heavy pulls and shrug-like rows (Haiden's SekuFit plan).
const SMALL_DOSE={front_delts:[0,.6],core:[.4,.5],traps:[.4,.4],forearms:[.6,.6],neck:[.25,.25]};
const OPTIONAL=['traps','forearms','adductors','abductors','neck','lower_back'];
const MUSCLES=new Set([...CORE,...OPTIONAL]);
// Explicit per-muscle direct-set limits, not automatic inferred fatigue.
// Four selected muscles keep the independent window ledger bounded at
// every supported frequency; unspecified muscles keep ordinary policy.
export function validDirectSessionCaps(caps){
    return !!caps&&typeof caps==='object'&&!Array.isArray(caps)&&
        Object.keys(caps).length>=1&&Object.keys(caps).length<=4&&
        Object.entries(caps).every(([m,n])=>MUSCLES.has(m)&&Number.isSafeInteger(n)&&n>=2&&n<=20);
}
const INTENT={
    upper:['chest','back','side_delts','rear_delts','front_delts','biceps','triceps','traps','forearms','neck'],
    chest_back:['chest','back','traps'],
    shoulders_arms:['side_delts','rear_delts','front_delts','biceps','triceps','forearms','neck'],
    lower:['quads','hamstrings','glutes','calves','core','adductors','abductors','lower_back'],
    push:['chest','side_delts','front_delts','triceps'],
    // Neck work goes with the pull day's shrugs (Haiden's SekuFit plan
    // trains neck on upper and pull days), so it need not crowd one day.
    pull:['back','rear_delts','biceps','traps','forearms','neck'],
    legs:['quads','hamstrings','glutes','calves','core','adductors','abductors','lower_back'],
    chest:['chest','triceps','front_delts','side_delts'],
    back_day:['back','rear_delts','biceps','traps','forearms'],
    shoulders:['side_delts','rear_delts','front_delts','traps','triceps'],
    arms:['biceps','triceps','forearms','side_delts'],
    torso:['chest','back','side_delts','rear_delts','front_delts','traps'],
    limbs:['quads','hamstrings','glutes','calves','biceps','triceps','forearms','core','adductors','abductors','lower_back'],
    glute:['glutes','hamstrings','quads','abductors','adductors','calves','core','lower_back'],
    core_day:['core','adductors','abductors'],
    // Glute focus five days, new Builder plans: the fifth (core and hips)
    // day also trains glutes, a third glute day in a glute-focus week.
    glute_core_day:['core','adductors','abductors','glutes'],
    // Original day-intent muscle scopes, not generic full-body aliases.
    press_focus:['front_delts','triceps','side_delts','back'],
    deadlift_focus:['hamstrings','glutes','back','calves','core','lower_back','traps','forearms','biceps'],
    bench_focus:['chest','triceps','front_delts','side_delts','back','rear_delts'],
    squat_focus:['quads','glutes','hamstrings','calves','core','adductors','abductors','lower_back'],
    strength_full:[...MUSCLES],
    full:[...MUSCLES]
};
// The muscles each day intent trains (the program audit's frequency check).
export const DAY_INTENT_MUSCLES=INTENT;
// Weekly fractional sets per muscle (minimum, target, maximum) by experience:
// the minimum is about the least that still grows a muscle (MEV, about six
// hard sets: Israetel's volume landmarks; Schoenfeld et al. 2017; Pelland et
// al. 2024 fractional counting), the target what a block builds up to, the
// maximum a recovery ceiling. A hypertrophy block starts near the minimum and
// adds sets week to week (Haiden's SekuFit plan, Dec 25 2026: about 106 sets
// in week one of a 5-day advanced block). Program audit AUDIT_BANDS matches.
const prior={novice:[4,8,12],intermediate:[6,10,16],advanced:[6,12,20]};
// Plans built outside the Builder (saved recipes and renewals from before the
// program rules) keep the doses they were built with.
const PRIOR_BEFORE_RULES={novice:[4,6,10],intermediate:[6,9,14],advanced:[6,10,16]};
const priorities={maintenance:[650,1],normal:[1000,2],high:[1180,3],
    specialization:[1340,4],primary:[1450,5]};
const order=(a,b)=>a<b?-1:a>b?1:0;
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const id=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(s);
const fail=(reason,detail=null)=>({status:'intent_unresolved',reason,detail,proposal:null});
const curve=(entryPermille,exitPermille=entryPermille)=>({entryPermille,exitPermille});
// The weekly minimum a Builder training block holds from its first week, as
// a share of the building-week minimum (program audit PHASE_VOLUME). Week one
// aims at the preferred dose above it; the 15% below leaves room to remove or
// swap a lift without the block refusing.
const BUILDER_MINIMUM_LEVEL={hypertrophy_accumulation:850,mixed_accumulation:800,strength_accumulation:500,foundation:750};
// Each week's preferred dose as a share of the target. Hypertrophy starts
// near the minimum and builds to the target; a strength block holds about
// seven tenths of hypertrophy's first week (the main lifts get heavier, the
// accessories keep muscle: about a third to a half of the building volume
// maintains it, Bickel et al. 2011); a peak is a real taper, about three
// tenths of it and falling.
const phaseCurves={
    foundation:curve(600,750),hypertrophy_accumulation:curve(650,850),
    mixed_accumulation:curve(650,800),strength_accumulation:curve(420,420),
    intensification:curve(450,400),peak:curve(250,150),
    maintenance:curve(500),recovery:curve(400)
};
// The audit's building-week target for one muscle (program audit
// AUDIT_BANDS x volume approach), in milli-sets.
const FOCUS_TARGET={novice:8000,intermediate:10000,advanced:12000};
const FOCUS_APPROACH={minimalist:750,balanced:1000,high_volume:1200};
// Per-target curves for each focus muscle's direct and total work in one
// building block: week one at nine tenths of the audit target (raised by
// the focus's own weight), then a set every two weeks, never above the
// muscle's ceiling nor below the ordinary curve. Small muscles (front delts,
// abs, traps, forearms, neck) keep the ordinary focus dose.
function focusRampCurves(bounds,athlete,p,skipChest,upperBesidePull=false,abTwo=false){
    // A bound the athlete reviewed keeps its reviewed dose (the planner's
    // 1168 review: the ramp did not skip reviewed IDs).
    const out={},base=phaseCurves[p.phase],reviewed=new Set((athlete.reviewedDoseBounds??[]).map(t=>t.id));
    for(const t of bounds){
        const m=/^(direct|fractional)\.(.+)$/.exec(t.id);
        // Abs on two days (abTwoDays): about 4 direct sets in week one, a set
        // every three weeks, up to 6, so a rotation lift and a crunch both fit.
        if(abTwo&&m&&m[2]==='core'&&!reviewed.has(t.id)&&t.preferred>0&&t.weight<3){
            const last=Math.min(t.max,6000,4000+Math.floor((p.weeks-1)/3)*1000);
            const entry=Math.max(base.entryPermille,Math.round(Math.min(4000,t.max)*1000/t.preferred));
            const exit=Math.max(base.exitPermille,entry,Math.round(last*1000/t.preferred));
            out[t.id]=curve(Math.min(2000,entry),Math.min(2000,exit));
            continue;
        }
        if(!m||reviewed.has(t.id)||t.weight<3||t.preferred<=0||['lats','upper_back'].includes(m[2])||skipChest&&m[2]==='chest')continue;
        // Focused traps in a week with an Upper and a Pull day (ULPPL) keep
        // their small starting dose (about 5 direct sets,
        // Haiden's SekuFit plan) and then, like his other priority muscles,
        // gain a set every three weeks (SekuFit: "every 2-3 weeks"). One
        // shrug caps at 5 sets, so the ramp brings a second trap day. The
        // other small muscles keep the ordinary focus dose.
        if(m[2]==='traps'&&upperBesidePull){
            const first=Math.round(t.preferred/500)*500,last=Math.min(t.max,first+Math.floor((p.weeks-1)/3)*1000);
            const entry=Math.max(base.entryPermille,1000),exit=Math.max(base.exitPermille,entry,Math.round(last*1000/t.preferred));
            if(exit>base.exitPermille)out[t.id]=curve(Math.min(2000,entry),Math.min(2000,exit));
            continue;
        }
        if(Object.hasOwn(SMALL_DOSE,m[2]))continue;
        const lift=[0,0,1000,1180,1340,1450][t.weight]??1180;
        // Back is lats and upper back together: a back focus aims each region
        // at a focus dose (Dec 27 sweep: a back focus at 9 sets for the whole
        // back built fewer back sets than no focus, 10.5 against 12).
        const first=Math.round(FOCUS_TARGET[athlete.experience]*FOCUS_APPROACH[athlete.volumeApproach]/1000*.9*lift/1180*(m[2]==='back'?2:1)/500)*500;
        const last=Math.min(t.max,first+Math.floor((p.weeks-1)/2)*1000);
        const entry=Math.max(base.entryPermille,Math.round(Math.min(first,t.max)*1000/t.preferred));
        const exit=Math.max(base.exitPermille,entry,Math.round(last*1000/t.preferred));
        if(entry>base.entryPermille||exit>base.exitPermille)out[t.id]=curve(Math.min(2000,entry),Math.min(2000,exit));
    }
    return out;
}
function band(id,min,preferred,max,weight){
    return {id,min,preferred,max,weight};
}
export function referenceAthleteBounds(athlete,{builder=false}={}){
    if(!athlete||!Object.hasOwn(prior,athlete.experience)||
        !['minimalist','balanced','high_volume'].includes(athlete.volumeApproach)||
        !athlete.musclePriorities||typeof athlete.musclePriorities!=='object'||
        Array.isArray(athlete.musclePriorities)||
        Object.entries(planningPriorities(athlete.musclePriorities)).some(([m,p])=>!MUSCLES.has(m)||!Object.hasOwn(priorities,p)))
        return fail('INVALID_ATHLETE_INTENT');
    // Abs, obliques and serratus dose as one core here (core-parts.mjs).
    const chosen=planningPriorities(athlete.musclePriorities);
    const volume={minimalist:750,balanced:1000,high_volume:1200}[athlete.volumeApproach];
    const [lo,mid,hi]=(builder?prior:PRIOR_BEFORE_RULES)[athlete.experience];
    const bounds=[];
    for(const muscle of MUSCLES){
        const p=chosen[muscle]??(CORE.includes(muscle)?'normal':'maintenance');
        const [mult,weight]=priorities[p];
        const optional=OPTIONAL.includes(muscle)&&p==='maintenance';
        // Front delts get their work from pressing (no weekly floor of their
        // own) and abs from the bracing in heavy compounds, so both need less
        // weekly dose than the other major muscles (RP volume landmarks: MEV
        // about 0 for both; Nippard and Wolf programs: two or three ab sets a
        // session).
        const [minScale,preferredScale]=builder?SMALL_DOSE[muscle]??[1,1]:[1,1];
        const min=optional?0:Math.round(lo*mult*volume*minScale/1000);
        const preferred=optional?0:Math.round(mid*mult*volume*preferredScale/1000);
        const max=Math.round(hi*mult*volume/1000);
        bounds.push(band('fractional.'+muscle,min,preferred,max,weight));
        // Direct work has its own floor; indirect pressing/pulling cannot
        // satisfy it. Front delts may be supported by pressing unless focused.
        const directRequired=muscle!=='front_delts'||weight>=3;
        const directMin=optional||!directRequired?0:Math.round(min*(weight>=3?.75:.45));
        const directPreferred=optional||!directRequired?0:Math.round(preferred*(weight>=3?.8:.65));
        // A Maintain muscle (Builder) takes no more direct work than the
        // same muscle at Normal aims for (Dec 27 sweep: hamstrings at Maintain
        // built 7 direct sets against 5 at Normal).
        const directMax=builder&&p==='maintenance'&&!optional&&directRequired?Math.max(directPreferred,Math.round(mid*volume*preferredScale*.65/1000)):max;
        bounds.push(band('direct.'+muscle,directMin,directPreferred,directMax,weight));
        if(muscle==='back'){
            for(const region of ['lats','upper_back']){
                // Each region's ceiling is the program audit's own (its range
                // for lats or upper back in a building week): with the seated
                // cable row's full lat credit (Dec 29) a back-heavy week could
                // otherwise pass that ceiling on lats. Seven tenths of this
                // band's back ceiling was stricter than the audit and cost a
                // back-focus Upper/Lower its chest work (Dec 30).
                const audited=muscleRange(athlete,'hypertrophy_accumulation',region);
                const regionMax=audited?Math.min(max,Math.round(audited.max*1000)):Math.round(max*.7);
                bounds.push(band('region.'+region,Math.round(min*.4),
                    Math.min(regionMax,Math.round(preferred*.55)),regionMax,weight));
                // Provisional direct regional floors: do not substitute partial rows/pulls.
                // Advanced high-volume normal/focused lats use a distinct reference band;
                // ordinary phase curves still scale this dose for strength/peak/recovery.
                const higherLatDose=region==='lats'&&athlete.experience==='advanced'&&
                    athlete.volumeApproach==='high_volume'&&p!=='maintenance';
                const directRegionMin=Math.min(max,higherLatDose?Math.round(12000*mult/1000):Math.round(min*.3));
                const directRegionPreferred=Math.min(max,Math.max(directRegionMin,
                    higherLatDose?Math.round(14000*mult/1000):Math.round(preferred*.45)));
                bounds.push(band('direct.'+region,Math.min(regionMax,directRegionMin),Math.min(regionMax,directRegionPreferred),regionMax,weight));
            }
        }
    }
    // Optional reviewed athlete-specific bounds in integer milli-sets.
    // These are explicit policy inputs, not inferred physiological limits.
    // Preserve default priority weights; an override cannot silently change
    // the relative priority of a muscle or the hard equipment/time limits.
    const overrides=athlete.reviewedDoseBounds??[];
    if(!Array.isArray(overrides)||overrides.length>bounds.length||
        new Set(overrides.map(t=>t?.id)).size!==overrides.length||
        overrides.some(t=>!t||!bounds.some(b=>b.id===t.id)||
            !int(t.max,0,600000)||!int(t.min,0,t.max)||!int(t.preferred,t.min,t.max)))
        return fail('INVALID_REVIEWED_ATHLETE_DOSE_BOUNDS');
    const reviewed=new Map(overrides.map(t=>[t.id,t]));
    const merged=bounds.map(b=>{
        const t=reviewed.get(b.id);
        // A Builder plan's own reference ceilings may rise to hold a
        // method's authored lifts (construct-week); a reviewed one may not.
        return t?{...b,min:t.min,preferred:t.preferred,max:t.max}:builder?{...b,raisableCeiling:true}:b;
    });
    // Direct dose is a subset of fractional dose. Reject incompatible
    // hard bounds instead of lowering an explicitly reviewed minimum.
    for(const muscle of MUSCLES){
        const direct=merged.find(t=>t.id==='direct.'+muscle);
        const fractional=merged.find(t=>t.id==='fractional.'+muscle);
        if(direct.min>fractional.max)return fail('REVIEWED_DIRECT_FRACTIONAL_CONFLICT',muscle);
    }
    for(const region of ['lats','upper_back']){
        const direct=merged.find(t=>t.id==='direct.'+region);
        const fractional=merged.find(t=>t.id==='region.'+region);
        const back=merged.find(t=>t.id==='fractional.back');
        const directBack=merged.find(t=>t.id==='direct.back');
        if(direct.min>Math.min(fractional.max,back.max,directBack.max))
            return fail('REVIEWED_DIRECT_REGION_CONFLICT',region);
    }
    return {status:'bounds_ready',bounds:merged,source:'reference-athlete-v2-direct-region',
        assumptions:{experience:athlete.experience,volumeApproach:athlete.volumeApproach,
            empiricalIndividualLimits:false,
            ...(overrides.length?{reviewedDoseBounds:structuredClone(overrides)}:{})}};
}

// Fast builder preview. The full constructor remains authoritative for special placements.
export function previewDayMuscles(intent,split=null){return [...(INTENT[split==='glute_focus'&&intent==='core_day'?'glute_core_day':intent]??[])];}
// A symbol, so spreads carry it but saved recipes and validation never see it.
const PLAIN_CORE_DAY=Symbol('plainCoreDay');
function dayIntent(input,day){return input.visitBalance==='session_budget_v1'&&input.split==='glute_focus'&&day.intent==='core_day'&&!input[PLAIN_CORE_DAY]?'glute_core_day':day.intent;}
function matching(ex,intent,lowerTriceps){
    const direct=Object.entries(ex.muscles??{}).filter(([,v])=>v?.credit===1).map(([m])=>m);
    const allowed=INTENT[intent];
    return direct.some(m=>allowed.includes(m))||
        (lowerTriceps&&['lower','legs'].includes(intent)&&!ex.flags?.compound&&direct.includes('triceps'));
}
const CURL_TURN=15;
// The oblique lift a focus adds is a chop where the gym has a cable: it works
// the serratus too, and it is what Haiden trains.
const CHOPS=['cable-woodchop','woodchopper'],CHOP_FIRST=60;
// One draw per new draft. Resolve ties consistently across weeks and cold replay.
// Replay recipes from before common-first selection with their original pool.
const preferCommon=input=>(input.selectionSeed!==undefined||input.preferCommon===true)&&input.variationsToo!==true;
function selectionRank(seed,slot){
    let rank=seed;
    for(const c of slot)rank=Math.imul(rank^c.charCodeAt(0),16777619);
    return rank>>>0;
}
function quality(ex){
    const n=v=>Number.isFinite(v)?v:0;
    return Math.max(0,Math.min(10000,Math.round(100+10*n(ex.suitability?.hypertrophy)+
        4*n(ex.stability)+2*n(ex.loadability)-3*n(ex.fatigue?.systemic)-2*n(ex.setupCost))));
}
export function matchesRequiredPattern(ex,pattern){
    return ex?.flags?.compound&&(ex.movementFamily===pattern||
        pattern==='leg_press'&&ex.movementFamily==='squat');
}
const MIN_ACTIVE_SECONDS=35;
export function minimumVisitSeconds(anchor,compound,sets,rest){
    return visitSetup(anchor,compound)+sets*MIN_ACTIVE_SECONDS+(sets-1)*rest;
}
const visitSetup=(anchor,compound)=>anchor?405:compound?165:45;

// What the visits of a phase depend on. The builder tries one day size after
// another, and those tries share their visits: the days' set and lift limits
// aren't used here. automaticVisits gets these fields and no others.
const VISIT_FIELDS=Object.freeze(['selectionSeed','preferCommon','allocation','allowBodyweight','allowTricepsOnLower','athlete','carryPairPredecessor','curlMix','droppedSecondLifts','ownLift',
    'equipment','excludedExerciseIds','personalExerciseChoices','progressionMethod','progressionOverrides','split','strengthExposureMode','strengthStyle',
    'trapEmphasis','visitBalance','workloadPolicy','thirdCurlDay','pairedCurlTrial','variationsToo']);
const keptVisits=memo(240);
function phaseVisits(input,phase,options={}){
    if(options.personalPhaseSource||!Array.isArray(input.days)||input.days.some(d=>!d||typeof d!=='object'))return automaticVisits(input,phase,options);
    const asked={days:input.days.map(d=>({id:d.id,intent:d.intent,equipmentOverride:d.equipmentOverride,maxBarbellVisits:d.maxBarbellVisits,
        // Only whether the day is longer than an hour.
        maximumSeconds:d.maximumSeconds>3600?3601:3600}))};
    for(const k of VISIT_FIELDS)if(input[k]!==undefined)asked[k]=input[k];
    // Traps on Upper and Pull depend on the Upper day holding ten lifts,
    // which the bucketed day length above can't tell: decide it here.
    asked.trapsSecondDay=trapsSecondDay(input);
    if(input.carryPairPredecessor===true)asked.predecessorWeek=input.predecessorWeek;
    const plain=input[PLAIN_CORE_DAY];
    // The planner's own trials (extra curl days, credit for chest, the
    // two-day compound reservation, a step-up or timed transfer) ride on
    // symbols, which JSON leaves out: carry them and key on them too.
    const marks=[extraFocus,extraCredit,compactFull,stepTrial,cycleTransfer].map(k=>input[k]);
    const marked=Object.fromEntries([['f',extraFocus],['c',extraCredit],['x',compactFull],['s',stepTrial],['t',cycleTransfer]].filter(([,k])=>input[k]!==undefined).map(([n,k])=>[n,input[k]]));
    return keptVisits(JSON.stringify([asked,phase,options,plain===true,marked])+nameOf(input.catalog),()=>
        automaticVisits({...asked,catalog:input.catalog,...(plain?{[PLAIN_CORE_DAY]:plain}:{}),
            ...Object.fromEntries([extraFocus,extraCredit,compactFull,stepTrial,cycleTransfer].map((k,i)=>[k,marks[i]]).filter(([,v])=>v!==undefined))},phase,options));
}
// Keep only a bounded number of distinct choices per movement family and
// day. Exact named anchors bypass this pruning but still pass eligibility.
// The construction kernel independently prohibits duplicate family visits.
export function automaticVisits(input,phase,{compactRearDeltFallback=false,compactPullDoseFallback=false,compactCorePlacement=false,compactShoulderOnPush=false,distinctShoulderPatterns=false,compactCalfPlacement=null,personalPhaseSource=null,frontRaiseFallback=false,compoundTwoSets=false}={}){
    if(phase?.strengthStyle!==undefined){
        if(!['top_backoff','straight_curve'].includes(phase.strengthStyle)||!['strength_accumulation','intensification','peak'].includes(phase.phase))return fail('INVALID_BLOCK_LOADING');
        input={...input,strengthStyle:phase.strengthStyle};
    }
    const catalog=input.catalog,days=input.days;
    if(!Array.isArray(catalog)||!Array.isArray(days)||!Array.isArray(phase.anchors)||
        !Array.isArray(input.excludedExerciseIds)||!Array.isArray(input.equipment)||
        typeof input.allowBodyweight!=='boolean'||typeof input.allowTricepsOnLower!=='boolean'||
        days.some(d=>!d||!id(d.id)||!Object.hasOwn(INTENT,d.intent))||
        catalog.some(e=>!e||!id(e.id)||!e.muscles))
        return fail('INVALID_AUTOMATIC_VISIT_INPUT');
    const byId=new Map(catalog.map(e=>[e.id,e]));
    const byDay=new Map(days.map(d=>[d.id,d]));
    if(byId.size!==catalog.length||byDay.size!==days.length)return fail('DUPLICATE_IDENTITY');
    const excluded=new Set(input.excludedExerciseIds);
    // A personal preference is a physical replacement of a canonical
    // optional visit, never another ranked candidate or added dose.
    const personal=input.personalExerciseChoices??[];
    if(!Array.isArray(personal)||personal.length>30||new Set(personal.map(x=>x?.baseExerciseId)).size!==personal.length||
        personal.some(x=>!x||!byId.has(x.baseExerciseId)||byId.get(x.baseExerciseId).flags?.compound!==false||
            byId.get(x.exerciseId)?.custom!==true||excluded.has(x.baseExerciseId)||excluded.has(x.exerciseId)))
        return fail('INVALID_PERSONAL_EXERCISE_CHOICES');
    const personalByBase=new Map(['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(phase.phase)?
        personal.map(x=>[x.baseExerciseId,x.exerciseId]):[]);
    // Destination-phase reservation is a compiler-only candidate. It
    // does not grant phase permission, validate actual readiness or
    // authorize a persistence operation. Callers must supply the actual
    // verified productive source via a separate trusted options argument,
    // never through saved athlete intent. Keep source slot and movement
    // identity, compile the destination prescription from canonical
    // policy, and reserve a real multi-set accessory before allocation.
    const phasePersonal=new Map(),reservedPersonal=new Set();
    if(personalPhaseSource!==null){
        if(personalPhaseSource.status!=='completed'||personalPhaseSource.audit?.status!=='pass'||
            !['hypertrophy_accumulation','strength_accumulation'].includes(personalPhaseSource.phase)||
            !['hypertrophy_accumulation','strength_accumulation','peak'].includes(phase.phase)||
            personalPhaseSource.phase===phase.phase||
            !Array.isArray(personalPhaseSource.sessions)||
            personalPhaseSource.sessions.some(s=>s.executionGroups?.length)&&
                !(personalPhaseSource.reviewedPairEdit===true&&input.carryPairPredecessor===true&&
                    (personalPhaseSource.phase==='hypertrophy_accumulation'&&phase.phase==='strength_accumulation'||
                        personalPhaseSource.phase==='strength_accumulation'&&['peak','hypertrophy_accumulation'].includes(phase.phase))))
            return fail('PERSONAL_PHASE_PRODUCTIVE_SOURCE_REQUIRED');
        const chosen=new Map(personal.map(x=>[x.exerciseId,x.baseExerciseId]));
        for(const s of personalPhaseSource.sessions)for(const e of s.exercises){
            if(!e.exerciseId.startsWith('custom:'))continue;
            const baseId=chosen.get(e.exerciseId),key=JSON.stringify([s.dayId,baseId]);
            if(!baseId||!byDay.has(s.dayId)||e.slotId!==s.dayId+':'+baseId||
                !isPersonalSelection(e,personalPhaseSource)||e.prescription.role!=='hypertrophy_isolation'||
                !int(e.sets,2,20)||phasePersonal.has(key))
                return fail('PERSONAL_PHASE_PROTECTED_IDENTITY_REQUIRED',e.slotId);
            const sets=phase.phase==='peak'?Math.max(2,Math.ceil(e.sets*.67)):e.sets;
            phasePersonal.set(key,{exerciseId:e.exerciseId,slotId:e.slotId,sets});
        }
        if(!phasePersonal.size||personal.some(x=>![...phasePersonal.values()].some(r=>r.exerciseId===x.exerciseId)))
            return fail('PERSONAL_PHASE_COMPLETE_SELECTION_REQUIRED');
    }
    // A once-weekly PPL split has only one leg and one push day.
    // Core and lateral-delt isolation can also follow pulling work; shoulder flexion
    // isolation is not another vertical press. Preserve the same
    // muscle bounds, visit caps, exercise exclusions and set ceilings.
    const compactPpl=input.split==='ppl'&&(days.length===3||compactPullDoseFallback&&days.length===4);
    const compactPull=compactPullDoseFallback&&input.split==='ppl'&&days.filter(d=>d.intent==='pull').length===1;
    // Builder plans (visitBalance): coached exercise choice. One forearm
    // isolation per day, no automatic tibialis raises, wrist deviation,
    // carries or grip holds (wrist curls and reverse curls cover forearms),
    // or front-raise isolations (pressing already trains front delts; they
    // stay available as authored or personal choices), and automatic
    // compounds open with three working sets rather than two. Calf and
    // core isolations may go on any day when the split has a single leg
    // day: split labels are emphasis, and one leg day cannot hold a week's
    // calf work. With two or more leg days they stay there.
    const budgeted=input.visitBalance==='session_budget_v1',coached=budgeted;
    const LEG_INTENTS=['lower','legs','full','limbs','glute','squat_focus','deadlift_focus','strength_full'];
    const singleLegDay=days.filter(d=>LEG_INTENTS.includes(d.intent)).length<2;
    const FOREARM_ISOLATION=['wrist_flexion','wrist_extension'];
    // The source catalog still groups spinal rolling with leg curls and
    // scapular protraction with trunk work. Keep explicit choices accessible.
    // Obliques or serratus picked as a focus: a lift of its own beside the
    // crunch, so the two can share a day, or in its place on a day given to it
    // (withOwnLift below).
    const ownParts=input.ownLift?ownLiftParts(input.athlete.musclePriorities):[],ownDays=input.ownLift?.days;
    const ownPart=ex=>ownParts.find(k=>partLift(ex,k))??null;
    const offOwnDay=(ex,day)=>!!ownDays&&ex.movementFamily==='core'&&ex.muscles.core?.credit===1&&
        ![ownDays[day.id]??input.ownLift.rest??'abs'].flat().some(k=>partLift(ex,k));
    const coachedPick=(ex,day)=>!coached||phasePersonal.has(JSON.stringify([day.id,ex.id]))||!(
        (['jefferson-curl','cable-serratus','serratus-pushup'].includes(ex.id)&&ownPart(ex)===null&&
            !personalByBase.has(ex.id)&&!pairedMembers.has(JSON.stringify([day.id,ex.id]))&&
            !(Array.isArray(phase.exerciseIntents)&&phase.exerciseIntents.some(q=>q?.action==='include'&&q.exerciseId===ex.id&&
                q.dayIntent===day.intent&&days.filter(d=>d.intent===day.intent)[q.occurrence-1]===day)))||
        ['dorsiflexion','wrist_deviation','grip'].includes(ex.movementFamily)||
        !frontRaiseFallback&&ex.movementFamily==='vertical_press'&&!ex.flags.compound&&ex.muscles.front_delts?.credit===1);
    // Builder sessions past an hour have room for a second compound of a
    // distinct line: an incline press beside a flat press, a lat-biased row
    // beside an upper-back row, a lunge beside a squat. Not two variants of
    // one movement. Offered only to the session-range fill (construct-week),
    // after every floor is met with one compound per pattern; catalog
    // credits and every dose and time cap are unchanged.
    // Only where that muscle wants the volume: a high-volume athlete or a
    // high-priority muscle. Otherwise one press per day spreads the dose.
    const wants=m=>input.athlete.volumeApproach==='high_volume'||input.athlete.musclePriorities?.[m]==='high';
    const longCompound=ex=>!ex.flags.compound?null:
        ex.movementFamily==='horizontal_press'&&wants('chest')?(ex.legacyPattern==='incline-push'||/(^|[-_])inc(line)?([-_]|$)/.test(ex.id)?'incline_press':'flat_press'):
        ex.movementFamily==='horizontal_pull'&&wants('back')?(ex.legacyPart==='lats'&&ex.muscles.back?.credit===1?'lat_biased_horizontal_pull':'upper_back_row'):
        ex.movementFamily==='squat'&&wants('quads')?(ex.legacyPattern==='lunge'?'unilateral_squat':'bilateral_squat'):null;
    const pairedGroup=(ex,day)=>coached&&day&&day.maximumSeconds>3600?longCompound(ex):null;
    // Biceps and brachialis (Haiden, Dec 28): every second day that trains
    // biceps ranks brachialis curls (hammer, reverse, neutral grip) first, so
    // a week with more than one curl day holds both kinds.
    const bicepsDays=days.filter(d=>(INTENT[dayIntent(input,d)]??[]).includes('biceps')).map(d=>d.id);
    // curlMix 'first': the first, third... biceps day instead (a second
    // try when the second day's turn moves another muscle).
    // 'supinated' and 'supinated_first' turn the other way, for a week of
    // hammer curls only (a forearm focus ranks hammer curls first: a 5-day
    // full body built 19 biceps sets with no supinated curl).
    const turnParity=['first','supinated_first'].includes(input.curlMix)?0:1;
    const supinatedTurn=['supinated','supinated_first'].includes(input.curlMix);
    const curlTurnDay=day=>[true,'first','supinated','supinated_first'].includes(input.curlMix)&&day&&bicepsDays.indexOf(day.id)%2===turnParity;
    const curlTurn=(ex,day)=>curlTurnDay(day)&&isCurl(ex)&&brachialisCurl(ex)!==supinatedTurn?CURL_TURN:0;
    // A focused small muscle on a day of more than an hour may take two
    // distinct variants (a curl and a hammer curl, a pushdown and an
    // overhead extension, a shrug and a Kelso shrug, wrist flexion and
    // extension), so focus can raise its weekly dose past one visit a day.
    const focused=m=>['high','specialization','primary'].includes(input.athlete.musclePriorities?.[m]);
    // On a broad day (Upper, Full body) the second variant goes to the
    // narrower day that trains the muscle (Push, Pull, Arms) when the week
    // has one, so Upper does not carry every focused muscle twice.
    const narrow=d=>(INTENT[dayIntent(input,d)]?.length??99)<=7;
    const narrowHome=m=>days.some(d=>narrow(d)&&INTENT[dayIntent(input,d)].includes(m));
    const twice=(m,day)=>focused(m)&&(narrow(day)||!narrowHome(m));
    const variant=(ex,day)=>{
        if(!day||!(day.maximumSeconds>3600))return null;
        // Focused chest: an incline press and a flat press on the same day.
        if(ex.flags.compound)return ex.movementFamily==='horizontal_press'&&twice('chest',day)?longCompound(ex):null;
        if(ex.movementFamily==='elbow_flexion'&&twice('biceps',day))
            return ['elbow-flexion-neutral','elbow-flexion-pronated'].includes(ex.legacyPattern)?'elbow_flexion_neutral':'elbow_flexion';
        if(ex.movementFamily==='elbow_extension'&&twice('triceps',day))
            return ex.legacyPattern==='elbow-extension-overhead'||/(^|[-_])(overhead|oh)([-_]|$)/.test(ex.id)?'elbow_extension_overhead':'elbow_extension';
        // Beside an Upper day, a Pull day's trap focus takes one shrug, and the
        // second goes on Upper (Haiden's SekuFit plan shrugs on Upper and
        // Pull, Dec 30: traps twice a week rather than twice on Pull).
        if(ex.movementFamily==='shrug'&&twice('traps',day)&&!trapsSecondDay(input))return ex.id==='kelso-shrug'?'scapular_retraction_shrug':'shrug';
        if(FOREARM_ISOLATION.includes(ex.movementFamily)&&twice('forearms',day))return ex.movementFamily;
        return null;
    };
    const oneDay=m=>days.filter(d=>(INTENT[dayIntent(input,d)]??[]).includes(m)).length<=1||
        ['high','specialization','primary'].includes(input.athlete.musclePriorities?.[m]);
    const family=(ex,day)=>{
        if(input[stepTrial]&&ex.id==='step-up'&&day.intent==='lower')return 'step_up';
        const v=variant(ex,day);if(v)return v;
        if((!ownDays||Array.isArray(ownDays[day.id]))&&ownPart(ex))return 'core_'+ownPart(ex);
        if(coached&&FOREARM_ISOLATION.includes(ex.movementFamily)&&!ex.flags.compound)return 'forearm_isolation';
        // A Builder day may hold two lifts for one muscle when they train it
        // differently: an overhead triceps extension (long head, Maeo et al.
        // 2023) beside a pushdown, or a hammer curl beside a supinated curl.
        // Only for a muscle the split trains on one day a week, or one the
        // lifter focuses: otherwise one lift a day already reaches twice a week.
        if(coached&&!ex.flags.compound){
            if(ex.movementFamily==='elbow_extension'&&oneDay('triceps')&&(ex.legacyPattern==='elbow-extension-overhead'||['overhead_cable_triceps','db_overhead_triceps'].includes(ex.id)))
                return 'elbow_extension_overhead';
            if(ex.movementFamily==='elbow_flexion'&&oneDay('biceps')&&ex.legacyPattern==='elbow-flexion-neutral')return 'elbow_flexion_neutral';
        }
        // So may two presses, an incline beside a flat one (upper chest,
        // Chaves et al. 2024), and two quad compounds, a lunge or split squat
        // beside a squat, as a one-chest-day or one-leg-day split needs.
        if(coached&&oneDay('chest')&&ex.movementFamily==='horizontal_press'&&(ex.legacyPattern==='incline-push'||['incline_smith','incline_db_press'].includes(ex.id)))
            return 'incline_press';
        if(coached&&oneDay('quads')&&ex.movementFamily==='squat'&&(ex.legacyPattern==='lunge'||ex.id==='db_split_squat'))return 'lunge';
        if((compactPpl||distinctShoulderPatterns)&&ex.movementFamily==='vertical_press'&&!ex.flags.compound&&
            ['front-raise','cable-front-raise'].includes(ex.id))return 'shoulder_flexion_isolation';
        if(compactPull){
            // Distinct grip and line-of-pull options, not two equivalent
            // variants of one exercise. Catalog credits and all set caps
            // remain unchanged. Kelso is scapular retraction, not elevation.
            if(ex.movementFamily==='elbow_flexion'&&!ex.flags.compound&&
                ex.legacyPattern==='elbow-flexion-neutral')return 'elbow_flexion_neutral';
            if(ex.movementFamily==='horizontal_pull'&&ex.legacyPart==='lats'&&ex.muscles.back?.credit===1)
                return 'lat_biased_horizontal_pull';
            if(ex.movementFamily==='shrug'&&ex.id==='kelso-shrug')return 'scapular_retraction_shrug';
        }
        // A Y-raise is a side-delt raise (catalog-contract MOVEMENT_AS): it takes
        // a lateral raise's place on the day, never an overhead press's.
        // Unversioned recipes used the old catalog family. Replaying an
        // approved 1189 round must not move the Y-raise or its neighbors.
        return input.selectionSeed===undefined&&input.preferCommon!==true?ex.movementFamily:movementOf(ex);
    };
    // Three competition-lift days leave only one dedicated upper pressing
    // day. Spread small shoulder accessories across the lower-focused days
    // and permit a non-barbell press accessory after squat. This is not a
    // second strength anchor or a change to the prescribed weekly split.
    // Keep all catalog credits, equipment, exclusions, set/visit/time caps.
    const sbdThreeDayAccessory=(ex,day)=>input.split==='sbd_power'&&days.length===3&&
        ['squat_focus','deadlift_focus'].includes(day.intent)&&!ex.flags.barbell&&
        (!ex.flags.compound&&['front_delts','side_delts','rear_delts'].some(m=>ex.muscles[m]?.credit===1)||
            day.intent==='squat_focus'&&ex.flags.compound&&ex.muscles.front_delts?.credit===1);
    // An explicitly alternating three-day program has only one upper
    // day every second week. Distribute small shoulder isolation doses
    // over lower days rather than exceed that day's visit or set cap.
    // No heavy upper work, no triceps override, and no altered dose floors.
    const alternatingShoulderAccessory=(ex,day)=>input.split==='upper_lower_alt'&&day.intent==='lower'&&
        !ex.flags.compound&&!ex.flags.barbell&&['front_delts','side_delts','rear_delts'].some(m=>ex.muscles[m]?.credit===1);
    const exact=new Map(),anchorGroups=new Set(),anchorLines=new Set();
    const spread=['spread_v2','spread_upper_v2'].includes(input.workloadPolicy)&&['ulppl','pplul'].includes(input.split);
    const finisher=(ex,day)=>spread&&input.workloadPolicy==='spread_v2'&&['lower','legs'].includes(day.intent)&&
        !ex.flags.compound&&!ex.flags.barbell&&ex.muscles.forearms?.credit===1;
    // Triceps on a lower day balances the upper days' time, but not where it
    // would make three or more triceps days in a row with the days around it
    // (ULPPL's Upper, Lower, Push): with five or more days a week neighbouring
    // days mostly fall on neighbouring dates, and the triceps would get no day
    // off between them.
    const tricepsDay=d=>(INTENT[dayIntent(input,d)]??[]).includes('triceps');
    const tricepsBetween=day=>{const i=days.indexOf(day),n=days.length;
        if(n<5||i<0)return false;
        let run=1;
        for(let k=1;k<n&&tricepsDay(days[(i+n-k)%n]);k++)run++;
        for(let k=1;k<n&&tricepsDay(days[(i+k)%n]);k++)run++;
        return run>=3;};
    // A trap focus's second shrug day (Upper beside Pull) is for building
    // blocks; a strength or peak block's smaller trap dose stays on Pull.
    const buildingPhase=['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(phase.phase);
    const coreDays=days.filter(d=>(INTENT[dayIntent(input,d)]??[]).includes('core')).map(d=>d.id);
    const usable=(ex,day)=>!NOT_OFFERED.has(ex.id)&&catalogExerciseEligible(ex,new Set(day.equipmentOverride??input.equipment),
        input.allowBodyweight,excluded)&&
        !(coached&&ex.movementFamily==='shrug'&&!buildingPhase&&trapsSecondDay(input)&&day.intent==='upper')&&
        // A supinated turn's days take no hammer or reverse curl: ranking
        // alone loses to a forearm focus, which every hammer curl also feeds.
        !(supinatedTurn&&curlTurnDay(day)&&isCurl(ex)&&brachialisCurl(ex))&&
        // Abs on two days: a rotation lift on the first ab day, a crunch on
        // the second; any later ab day takes either.
        !(coached&&ex.movementFamily==='core'&&!ex.flags.compound&&abTwoDays(input)&&
            [0,1].includes(coreDays.indexOf(day.id))&&ROTATION_CORE(ex)!==(coreDays.indexOf(day.id)===0))&&
        // Where a trap focus puts its second shrug on Upper (ULPPL), a
        // triceps focus trains on Push, with its pair, and on the lower days,
        // so Upper keeps room for chest (Haiden's pick, Dec 30: an Upper
        // pushdown displaced the chest fly and held chest under its dose).
        !(coached&&ex.movementFamily==='elbow_extension'&&!ex.flags.compound&&focused('triceps')&&trapsSecondDay(input)&&day.intent==='upper'&&days.some(d=>d.intent==='push'))&&
        !(compactPull&&compactShoulderOnPush&&day.intent==='pull'&&!ex.flags.compound&&
            (ex.muscles.rear_delts?.credit===1||ex.muscles.side_delts?.credit===1))&&
        // Its glute work is thrusts, bridges and abduction, not a second
        // heavy hinge or squat beside the week's lower days.
        !(dayIntent(input,day)==='glute_core_day'&&ex.muscles.glutes?.credit===1&&!['hip_extension','hip_abduction'].includes(ex.movementFamily)&&
            !['core','adductors','abductors'].some(m=>ex.muscles[m]?.credit===1))&&
        (matching(ex,input.split==='five31_beginner'?'strength_full':dayIntent(input,day),input.allowTricepsOnLower&&!tricepsBetween(day))||
            sbdThreeDayAccessory(ex,day)||alternatingShoulderAccessory(ex,day)||
            finisher(ex,day)||
            (!ex.flags.compound&&!ex.flags.barbell&&input[extraFocus]?.some(g=>g.day===day.id&&ex.muscles[g.muscle]?.credit===1))||
            // With one leg day, calves also go on a non-leg day to train
            // twice a week, but not on a pull day, which already carries the
            // most muscles (lats, upper back, rear delts, biceps).
            // With one leg day, the classic push/pull division also spreads the
            // legs: quad isolation on push days, hamstring curls and hinges on
            // pull days, so quads and hamstrings reach their weekly minimum and
            // train twice a week (one leg day can't hold it all).
            (coached&&singleLegDay&&!ex.flags.barbell&&(
                ['push','chest'].includes(day.intent)&&ex.movementFamily==='knee_extension'||
                ['pull','back_day'].includes(day.intent)&&(ex.muscles.hamstrings?.credit??0)>=1&&['knee_flexion','hip_hinge'].includes(ex.movementFamily)))||
            // With two leg days, calves may also go on an upper day (not a
            // pull day) when the leg days can't hold their weekly minimum.
            (coached&&!singleLegDay&&!ex.flags.compound&&!ex.flags.barbell&&ex.movementFamily==='calf'&&
                days.filter(d=>LEG_INTENTS.includes(d.intent)).length===2&&['upper','push','torso','chest','shoulders','arms'].includes(day.intent)&&
                // Not on the Upper day that holds a trap focus's second shrug
                // (ULPPL): Push and Lower take the calf, Upper keeps its room.
                !(day.intent==='upper'&&trapsSecondDay(input)&&days.some(d=>d.intent==='push')))||
            (coached&&!ex.flags.compound&&!ex.flags.barbell&&['calf','core'].includes(ex.movementFamily)&&singleLegDay&&
                !(ex.movementFamily==='calf'&&['pull','back_day'].includes(day.intent)&&days.some(d=>['push','chest','shoulders','arms','upper','torso'].includes(d.intent))))||
            ((TIERED_WAVE_SCHEMES.includes(input.split)||input.split==='gzclp')&&phase.anchors.some(a=>a?.dayId===day.id&&a.exerciseId===ex.id&&a.percentage?.scheme===input.split&&a.percentage?.tier==='t2'))||
            (compactPpl&&day.intent==='pull'&&!ex.flags.compound&&
                ((!compactCorePlacement&&ex.muscles.core?.credit===1)||(ex.movementFamily==='lateral_raise'&&ex.muscles.side_delts?.credit===1)))||
            (compactPull&&compactCorePlacement&&day.intent==='push'&&!ex.flags.compound&&ex.muscles.core?.credit===1)||
            (compactPpl&&compactRearDeltFallback&&day.intent==='push'&&!ex.flags.compound&&ex.muscles.rear_delts?.credit===1)||
            (compactPpl&&days.length===3&&['push','pull'].includes(compactCalfPlacement)&&day.intent===compactCalfPlacement&&
                !ex.flags.compound&&ex.movementFamily==='calf'&&ex.muscles.calves?.credit===1));
    const overrides=input.progressionOverrides??{};
    if(!overrides||typeof overrides!=='object'||Array.isArray(overrides)||
        Object.entries(overrides).some(([slot,method])=>!id(slot)||
            !['auto','double','dynamic','linear','ladder','e1rm','wave'].includes(method)))
        return fail('INVALID_PROGRESSION_OVERRIDES');
    const requested=input.progressionMethod??'auto';
    if(!['auto','double','dynamic','linear','ladder','e1rm','wave'].includes(requested))
        return fail('INVALID_PROGRESSION_METHOD');
    // Advanced context is explicitly supplied for the exact slot and phase;
    // a future forecast never manufactures performance evidence or a wave.
    const contexts=phase.progressionContexts??{};
    if(!contexts||typeof contexts!=='object'||Array.isArray(contexts))
        return fail('INVALID_PROGRESSION_CONTEXTS');
    const choices=phase.reviewedRestChoices??[];
    if(!Array.isArray(choices)||choices.some(c=>!c||!byDay.has(c.dayId)||!byId.has(c.exerciseId)||
        !['hypertrophy_compound','hypertrophy_isolation'].includes(c.role)||!int(c.restSeconds,91,300)||
        !int(c.activeSeconds,1,600)||!int(c.setupSeconds,0,7200)||!int(c.repUpper,1,100))||
        new Set(choices.map(c=>JSON.stringify([c.dayId,c.exerciseId]))).size!==choices.length)
        return fail('INVALID_PHASE_REVIEWED_REST_CHOICES');
    const restChoices=new Map(choices.map(c=>[JSON.stringify([c.dayId,c.exerciseId]),c]));
    const suspended=phase.suspendedAmplifiers??[];
    if(!Array.isArray(suspended)||suspended.length>600||suspended.some(c=>
        !c||!id(c.dayId)||!id(c.exerciseId))||
        new Set(suspended.map(c=>JSON.stringify([c.dayId,c.exerciseId]))).size!==suspended.length)
        return fail('INVALID_PHASE_SUSPENDED_AMPLIFIERS');
    const suspendedKeys=new Set(suspended.map(c=>JSON.stringify([c.dayId,c.exerciseId])));

    let selectionFailure=null;
    function visit(ex,day,sets,maximumSets,anchorRole,exposure){
        const role=anchorRole??(ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation');
        const base=visitPrescription(ex,role,phase.phase);
        const restChoice=restChoices.get(JSON.stringify([day.id,ex.id]));
        const prescription=restChoice&&base&&restChoice.role===role?reviewedAccessoryRest(base,restChoice.restSeconds):base;
        if(!prescription||restChoice&&(restChoice.role!==role||!prescription.restAdjustment))return null;
        const activeSeconds=restChoice?Math.max(ex.flags.unilateral?70:MIN_ACTIVE_SECONDS,Math.ceil(restChoice.activeSeconds*Math.max(1,prescription.reps[1]/restChoice.repUpper))):ex.flags.unilateral?70:MIN_ACTIVE_SECONDS;
        if(activeSeconds>600)return null;
        const anchor=anchorRole!==undefined;
        const slotId=day.id+':'+ex.id;
        const context=Object.hasOwn(contexts,slotId)?contexts[slotId]:{};
        const manualMethod=Object.hasOwn(overrides,slotId)?overrides[slotId]:undefined;
        const loadingMode=ex.flags.bodyweight?'bodyweight':'external_load';
        const quickLoadChanges=!ex.flags.barbell&&!ex.flags.bodyweight&&
            [...ex.equipment,...(ex.equipmentAlternatives??[]).flat()].some(e=>
                ['dumbbell','machine','cable','smith','leg_press'].includes(e));
        let selection=selectProgressionMethod({exercise:ex,role,phase:phase.phase,
            experience:input.athlete.experience,loadingMode,quickLoadChanges,
            requestedMethod:requested,manualMethod,reps:prescription.reps,blockWeeks:phase.weeks,
            effortEvidenceReady:context?.effortEvidenceReady===true,
            approvedWaveReady:context?.approvedWaveReady===true});
        if(selection.status!=='method_selected'){
            if(anchor||manualMethod!==undefined)selectionFailure={slotId,selection};
            return null;
        }
        if(exposure!==undefined){
            if(input.athlete.experience==='novice'||loadingMode!=='external_load'||selection.source!=='auto'||
                !['double','linear','dynamic'].includes(selection.method)){
                selectionFailure={slotId,reason:'EXPOSURE_CONFLICTS_WITH_PROGRESSION_OR_EXPERIENCE'};
                return null;
            }
            // Intentional straight-set loading on moderate/light exposures
            // (including an incline variant) rather than independent dynamic
            // set loading. Never override an explicitly selected method.
            if(selection.method==='dynamic')selection={...selection,method:'double',reason:'EXPLICIT_WEEKLY_EXPOSURE'};
        }
        const automaticExposurePending=input.strengthExposureMode==='auto'&&exposure===undefined&&
            ['strength_accumulation','intensification','peak'].includes(phase.phase)&&phase.weeks>=2;
        // Builder compounds start at three sets, reserved pattern visits too,
        // except in a peak or a lighter week, where accessories keep two
        // sets so the main lifts get the time (Haiden's SekuFit plan).
        const lightPhase=['peak','recovery','maintenance'].includes(phase.phase);
        // Budget both sides of the step-up and use the compact compound
        // dose for that visit only. Existing lifts retain their ordinary limits.
        const stepUp=input[stepTrial]&&ex.id==='step-up'&&day.intent==='lower';
        const minimumVisitSets=anchor?sets:budgeted&&ex.flags.compound&&!input[compactFull]&&!compoundTwoSets&&!stepUp&&!lightPhase?Math.min(3,maximumSets):2;
        return {id:slotId,exerciseId:ex.id,dayId:day.id,progressionSelection:selection,loadingMode,
            effortContext:{experience:input.athlete.experience,volumeApproach:input.athlete.volumeApproach},
            requiredSets:sets>0&&!anchor?Math.max(sets,minimumVisitSets):sets,minimumVisitSets,maximumSets,role,
            balanceProtected:manualMethod!==undefined||Object.hasOwn(contexts,slotId),
            ...(anchor&&!automaticExposurePending&&selection.source==='auto'&&['double','linear','dynamic'].includes(selection.method)&&input.strengthStyle==='top_backoff'&&(exposure===undefined||exposure==='heavy')?{strengthStyle:'top_backoff',strengthExperience:input.athlete.experience}:{}),
             ...(role==='primary_strength'&&!automaticExposurePending&&input.strengthStyle==='straight_curve'&&
                input.athlete.experience!=='novice'&&selection.source==='auto'&&loadingMode==='external_load'&&
                ['double','linear'].includes(selection.method)?{strengthStyle:'straight_curve',strengthExperience:input.athlete.experience}:{}),
            ...(exposure!==undefined?{exposure,strengthExperience:input.athlete.experience,
                strengthStyle:exposure==='heavy'&&input.strengthStyle==='top_backoff'?'top_backoff':'straight_curve'}:{}),
            ...(input.selectionSeed!==undefined&&!anchor?{selectionRank:selectionRank(input.selectionSeed,slotId)}:{}),
            exclusiveGroup:family(ex,day),...(pairedGroup(ex,day)?{pairedGroup:pairedGroup(ex,day)}:{}),preference:Math.min(10000,quality(ex)+(!preferCommon(input)?0:COMMON_BONUS(ex.id))+bonus(input.allocation,ex.id)+(input.trapEmphasis&&input.trapEmphasis===shrugKind(ex.id)?50:0)+curlTurn(ex,day)+(ownParts.includes('obliques')&&CHOPS.includes(ex.id)?CHOP_FIRST:0)),
            setupSeconds:Math.max(visitSetup(anchor,ex.flags.compound),restChoice?.setupSeconds??0),
            activeSeconds:stepUp?Math.max(70,activeSeconds):activeSeconds,
            ...(restChoice?{reviewedRestSeconds:restChoice.restSeconds}:{}),
            ...(suspendedKeys.has(JSON.stringify([day.id,ex.id]))?{amplifierSuspended:true}:{}),
            restSeconds:prescription.restSeconds};
    }
    // A method's second lift that a session too short for both gave up
    // (planAutomaticCycle); never a main lift.
    const droppedSecond=new Set(Array.isArray(input.droppedSecondLifts)?input.droppedSecondLifts:[]);
    for(const a of phase.anchors){
        if((a?.role??'primary_strength')==='secondary_strength'&&droppedSecond.has(a.dayId+':'+a.exerciseId))continue;
        const ex=byId.get(a?.exerciseId),day=byDay.get(a?.dayId);
        if(!ex||!day||a.restSeconds!==undefined&&a.percentage===undefined||!int(a.sets,1,a.percentage===undefined?8:20)||!usable(ex,day)||!id(ex.movementFamily))
            return fail('REQUIRED_LIFT_UNAVAILABLE',a);
        const role=a.role??'primary_strength';
        if(!['primary_strength','secondary_strength'].includes(role))return fail('INVALID_ANCHOR_ROLE',a);
        if(a.exposure!==undefined&&(!['heavy','moderate','light'].includes(a.exposure)||
            !['strength_accumulation','intensification','peak'].includes(phase.phase)||phase.weeks<2||
            (role==='secondary_strength'&&a.exposure==='heavy')))
            return fail('INVALID_STRENGTH_EXPOSURE',a);
        const row=visit(ex,day,a.sets,a.sets,role,a.exposure),group=JSON.stringify([day.id,family(ex,day)]);
        if(!row)return selectionFailure?fail('PROGRESSION_SELECTION_UNRESOLVED',selectionFailure):fail('ANCHOR_PRESCRIPTION_UNAVAILABLE',a);
        if(a.percentage!==undefined){
            const spec=a.percentage;
            if(!spec||typeof spec!=='object'||Object.keys(spec).some(k=>!['scheme','tier','dayType','stage'].includes(k))||
                !ex.flags.barbell||row.loadingMode!=='external_load'||row.progressionSelection.source!=='auto'||a.exposure!==undefined||
                (spec.tier==='t2'?role!=='secondary_strength':role!=='primary_strength'))
                return fail('PERCENTAGE_ANCHOR_CONFLICT',a);
            const protocols=Array.from({length:phase.weeks},(_,i)=>compilePercentagePrescription({...spec,
                blockId:phase.id,week:i+1,weeks:phase.weeks,phase:phase.phase}));
            if(protocols.some(p=>!p||p.rows.length!==a.sets||p.rows.some(t=>t.reps<ex.practicalReps[0]||t.reps>ex.practicalReps[1])))
                return fail('PERCENTAGE_ANCHOR_DOSE_OR_REP_CONFLICT',a);
            row.percentage={scheme:spec.scheme,tier:spec.tier??'t1',...(spec.dayType!==undefined?{dayType:spec.dayType}:{}),...(spec.stage!==undefined?{stage:spec.stage}:{})};
            if(a.restSeconds!==undefined){
                if(a.restSeconds!==SCHEME_REST_SECONDS[spec.scheme]||a.restSeconds>=row.restSeconds)return fail('PERCENTAGE_ANCHOR_REST_CONFLICT',a);
                row.restSeconds=row.schemeRestSeconds=a.restSeconds;
            }
            delete row.strengthStyle;delete row.strengthExperience;
        }
        if(exact.has(row.id)||anchorGroups.has(group))return fail('CONFLICTING_REQUIRED_LIFTS',a);
        exact.set(row.id,row);anchorGroups.add(group);if(row.pairedGroup)anchorLines.add(JSON.stringify([day.id,row.pairedGroup]));
    }
    // Builder strength blocks: a main lift's heavy day follows its top sets
    // with two back-off sets of a close variation about a tenth lighter (a
    // paused bench after bench, a tempo squat after squat, a paused
    // deadlift after deadlift), as Haiden's SekuFit plan and common
    // strength programming do (Nippard, Pak): more practice at a lighter
    // load without more heavy sets. The main lift then runs straight sets.
    // Only a reviewed barbell variation of the same movement that the day's
    // equipment allows; none, and the heavy day keeps its top sets alone.
    if(budgeted&&FULL_PEAK_SPLITS.includes(input.split)&&['strength_accumulation','intensification'].includes(phase.phase)&&phase.weeks>=2&&input.athlete.experience!=='novice'){
        for(const a of phase.anchors){
            const main=byId.get(a.exerciseId),day=byDay.get(a.dayId),anchorRow=exact.get(a.dayId+':'+a.exerciseId);
            // Only a day of more than an hour has room for the extra barbell setup,
            // and only within the day's barbell cap.
            if(!(day?.maximumSeconds>3600))continue;
            if([...exact.values()].filter(v=>v.dayId===day.id&&byId.get(v.exerciseId)?.flags?.barbell).length>=(day.maxBarbellVisits??Infinity))continue;
            if(!anchorRow||(a.role??'primary_strength')!=='primary_strength'||a.percentage!==undefined||a.exposure!==undefined&&a.exposure!=='heavy')continue;
            const lift=Object.entries(main.liftSpecificity??{}).find(([,n])=>n===1)?.[0];
            if(!lift)continue;
            // The plan's squat back-off is a tempo squat (3-second lowering);
            // bench and deadlift back-offs are paused.
            const prefer=ex=>new RegExp('(^|[-_])'+(main.movementFamily==='squat'?'tempo':'pause|paused')+'([-_]|$)').test(ex.id)?1:0;
            const backoff=catalog.filter(ex=>ex.id!==main.id&&!ex.custom&&ex.flags?.barbell&&ex.flags.compound&&
                ex.movementFamily===main.movementFamily&&(ex.liftSpecificity?.[lift]??0)>=.35&&/(^|[-_])(pause|paused|tempo)([-_]|$)/.test(ex.id)&&
                ex.practicalReps[0]<=5&&ex.practicalReps[1]>=5&&usable(ex,day)&&!exact.has(day.id+':'+ex.id))
                .sort((x,y)=>(prefer(y)-prefer(x))||(y.liftSpecificity[lift]-x.liftSpecificity[lift])||order(x.id,y.id))
                .map(ex=>{const kept=selectionFailure,row=visit(ex,day,2,2,'secondary_strength');selectionFailure=kept;return row;}).find(Boolean);
            if(!backoff||droppedSecond.has(backoff.id))continue;
            backoff.backoffOf=anchorRow.id;anchorRow.backoffVariation=backoff.id;backoff.exclusiveGroup='backoff:'+anchorRow.exclusiveGroup;
            delete anchorRow.strengthStyle;delete anchorRow.strengthExperience;
            exact.set(backoff.id,backoff);
        }
    }
    // A builder peak runs its main lifts as straight sets (3 x 2-3, then
    // 2 x 1-2; Haiden's SekuFit plan), not one top set and back-offs.
    if(budgeted&&FULL_PEAK_SPLITS.includes(input.split)&&phase.phase==='peak')for(const a of phase.anchors){
        const row=exact.get(a.dayId+':'+a.exerciseId);
        if(row&&a.percentage===undefined){row.straightSets=true;delete row.strengthStyle;delete row.strengthExperience;}
    }
    // A full-body peak's day without a main lift is a speed primer: 3 x 2 of
    // the bench and the squat at about 70% of max, fast and far from failure
    // (Haiden's SekuFit plan: 65-70%, RIR 5+; dynamic-effort work as in
    // Westside and Nippard's peaking blocks). No deadlift: it is the costliest
    // to recover from the week before a test.
    if(budgeted&&phase.speedPrimer===true){
        const lifted=new Set(phase.anchors.map(a=>a.dayId)),families=new Set();
        const lifts=phase.anchors.filter(a=>(a.role??'primary_strength')==='primary_strength'&&a.percentage===undefined)
            .map(a=>byId.get(a.exerciseId)).filter(ex=>['squat','horizontal_press'].includes(ex?.movementFamily)&&
                !families.has(ex.movementFamily)&&families.add(ex.movementFamily))
            .sort((x,y)=>(x.movementFamily==='horizontal_press'?0:1)-(y.movementFamily==='horizontal_press'?0:1));
        for(const day of days.filter(d=>!lifted.has(d.id)))for(const ex of lifts){
            if(!usable(ex,day)||exact.has(day.id+':'+ex.id))continue;
            if([...exact.values()].filter(v=>v.dayId===day.id&&byId.get(v.exerciseId)?.flags?.barbell).length>=(day.maxBarbellVisits??Infinity))continue;
            const kept=selectionFailure,row=visit(ex,day,3,3,'secondary_strength');selectionFailure=kept;
            if(!row||droppedSecond.has(row.id))continue;
            row.speedPrimer=true;row.exclusiveGroup='speed:'+row.exclusiveGroup;
            delete row.strengthStyle;delete row.strengthExperience;
            exact.set(row.id,row);
        }
    }
    // Pattern emphasis is a construction constraint, not just a day label.
    // Reserve a real eligible compound for each pattern, retaining an
    // authored anchor that already meets it. Never override equipment,
    // exclusions, authored choices, barbell caps or dose/time ceilings.
    if(input[compactFull]||input.split==='full_body_patterns'){
        for(const [i,day] of days.entries()){
            const patterns=input[compactFull]?['horizontal_press','horizontal_pull',i?'hip_hinge':'squat']:FULL_BODY_PATTERN_ROTATION[i];
            for(const pattern of patterns){
                const matches=ex=>matchesRequiredPattern(ex,pattern);
                if([...exact.values()].some(v=>v.dayId===day.id&&matches(byId.get(v.exerciseId))&&v.requiredSets>=2))continue;
                const occupied=[...exact.values()].filter(v=>v.dayId===day.id&&byId.get(v.exerciseId)?.flags?.barbell).length;
                const candidates=catalog.filter(ex=>matches(ex)&&!ex.custom&&ex.source!=='pursuit_requested_variant_20261117'&&
                    !personalByBase.has(ex.id)&&usable(ex,day)&&!anchorGroups.has(JSON.stringify([day.id,family(ex,day)]))&&
                    (!ex.flags.barbell||occupied<day.maxBarbellVisits))
                    .sort((a,b)=>Number(a.flags.barbell)-Number(b.flags.barbell)||
                        Number(b.movementFamily===pattern)-Number(a.movementFamily===pattern)||quality(b)-quality(a)||order(a.id,b.id));
                let row;
                for(const ex of candidates){row=visit(ex,day,2,phase.maximumAccessorySets??4);if(row)break;}
                if(!row)return fail('FULL_BODY_PATTERN_UNAVAILABLE',{dayId:day.id,pattern});
                if(droppedSecond.has(row.id))continue;
                exact.set(row.id,row);anchorGroups.add(JSON.stringify([day.id,family(byId.get(row.exerciseId),day)]));
                if(row.pairedGroup)anchorLines.add(JSON.stringify([day.id,row.pairedGroup]));
            }
        }
    }
    // An authored pair is an explicit exercise choice, not a ranked suggestion.
    // Keep its members available before family pruning in every automatic
    // phase/queued renewal, using the same eligibility and prescription compiler.
    const pairedMembers=new Set(input.carryPairPredecessor===true?(input.predecessorWeek?.sessions??[]).flatMap(s=>
        (s.executionGroups??[]).flatMap(g=>g.optionIds.map(id=>JSON.stringify([s.dayId,s.exercises.find(e=>e.slotId===id)?.exerciseId])))):[]);
    const optional=[];
    const twinOf=new Map();
    for(const [alias,main] of Object.entries(SAME_LIFT))if(byId.has(alias)&&byId.has(main)){twinOf.set(alias,main);twinOf.set(main,alias);}
    // Only when its twin can be offered on the day: a 2-day dumbbell plan's
    // garage gym leaves out Rear Delt Fly, and hiding its twin Dumbbell
    // Rear-Delt Raise too left rear delts with no lift and the plan unbuilt.
    const sameLiftHidden=(ex,day)=>{const twin=byId.get(twinOf.get(ex.id));if(!twin||!usable(twin,day))return false;
        const a=quality(ex),b=quality(twin);return Object.hasOwn(SAME_LIFT,ex.id)?b>=a:b>a;};
    const tricepsHomes=days.filter(d=>INTENT[dayIntent(input,d)]?.includes('triceps')).length;
    for(const day of days){
        const groups=new Map();
        for(const ex of catalog){
            // One lift under two catalog names is offered once (Haiden, Dec 29:
            // Overhead Cable Extension and Overhead Cable Triceps Extension
            // back to back on one day).
            // The better-ranked name stays (the tie goes to the directory's
            // preferred one), so the merge changes no other choice.
            if(sameLiftHidden(ex,day))continue;
            // A row already placed on this day (a peak's speed primer) is not
            // offered again: one id per day and lift (Android walk, Dec 30: a
            // second Pull-day bench failed the 40-60 min home-gym ULPPL's peak,
            // and the fallback construction reshuffled every week's lifts).
            if(exact.has(day.id+':'+ex.id))continue;
            if(ex.custom===true||!id(ex.movementFamily)||ex.source==='pursuit_requested_variant_20261117'||
                !usable(ex,day)||!coachedPick(ex,day)||
                offOwnDay(ex,day)&&!phasePersonal.has(JSON.stringify([day.id,ex.id])))continue;
            // A main lift holds its movement family for the day; the
            // session-range fill may still add a compound of another line
            // beside it (an incline press beside barbell bench).
            const anchored=anchorGroups.has(JSON.stringify([day.id,family(ex,day)])),line=pairedGroup(ex,day);
            if(anchored&&(!line||anchorLines.has(JSON.stringify([day.id,line]))))continue;
            const row=visit(ex,day,0,alternatingShoulderAccessory(ex,day)||coached&&ex.movementFamily==='core'&&!ex.flags.compound&&abTwoDays(input)?Math.min(3,phase.maximumAccessorySets??4):input.split==='texas'&&day.id===days[1].id?2:input.split==='texas'&&day.id===days[2].id?Math.min(3,phase.maximumAccessorySets??4):phase.maximumAccessorySets??4);
            if(!row)continue;
            // A focus muscle's own work on a lower day (lowerDayArms) competes
            // like any other visit; otherwise it only balances a crowded week.
            const armsHere=lowerDayArms(input,phase,days,day).some(m=>ex.muscles[m]?.credit===1&&!ex.flags.compound);
            // One such lift a day for each muscle: triceps belong on Push and
            // Upper, and a leg day takes one triceps lift at most (owner
            // feedback, Dec 22: triceps work had moved to leg days).
            if(armsHere){const what=ex.muscles.triceps?.credit===1?'triceps':'forearms';row.exclusiveGroup='lower_day_'+what;
                // Up to 3 sets, small work beside the legs: forearms reached 13
                // direct sets a week with 5 and 4 sets of wrist curls on the
                // two leg days, and triceps work belongs on Push and Upper.
                row.maximumSets=Math.max(row.minimumVisitSets??1,Math.min(row.maximumSets,3));}
            if(finisher(ex,day)&&!armsHere)row.balanceOnly=true;
            // Triceps on a lower day ranks below the same work on Push or
            // Upper when the week has two such days; still available when
            // those days are full.
            if(!armsHere&&tricepsHomes>=2&&day.maximumSeconds>3600&&!matching(ex,dayIntent(input,day),false)&&matching(ex,dayIntent(input,day),true)){
                row.awayFromHome=true;
                // With the Builder's per-session caps, Push can fill its
                // triceps cap with pressing; a lower day then takes triceps
                // only to fill time, never as the week's main triceps work.
                if(budgeted)row.fillOnly=true;
            }
            const personalKey=JSON.stringify([day.id,ex.id]),reservation=phasePersonal.get(personalKey);
            if(reservation){
                if(row.id!==reservation.slotId||row.role!=='hypertrophy_isolation'||row.minimumVisitSets>reservation.sets||
                    row.maximumSets<reservation.sets||!['double','dynamic'].includes(row.progressionSelection.method)||
                    row.loadingMode!=='external_load'||row.progressionSelection.source==='manual')
                    return fail('PERSONAL_PHASE_DESTINATION_DOSE_REVIEW_REQUIRED',reservation.slotId);
                row.exerciseId=reservation.exerciseId;
                row.requiredSets=row.minimumVisitSets=row.maximumSets=reservation.sets;
                row.balanceProtected=true;reservedPersonal.add(personalKey);
            }else if(personalPhaseSource===null&&personalByBase.has(ex.id))row.exerciseId=personalByBase.get(ex.id);
            const group=family(ex,day),rows=groups.get(group)??[];
            rows.push(row);groups.set(group,rows);
        }
        const shortlisted=new Set();
        for(const rows of groups.values()){
            rows.sort((a,b)=>b.preference-a.preference||(a.selectionRank??0)-(b.selectionRank??0)||order(a.id,b.id));
            // Keep reviewed candidates available even if catalog ranking would prune them.
            const keep=r=>r.requiredSets>0||r.reviewedRestSeconds!==undefined||pairedMembers.has(JSON.stringify([r.dayId,r.exerciseId]));
            // Common lifts first (catalog-contract COMMON_LIFTS): where a movement
            // has one the gym allows, its variations stay out of the build and
            // in the swap lists.
            const common=!preferCommon(input)?[]:rows.filter(r=>COMMON_BONUS(r.exerciseId)>0&&!keep(r)),open=common.length?common:rows.filter(r=>!keep(r));
            const retained=rows.filter(keep),kept=[...retained,...open.slice(0,Math.max(0,3-retained.length))];
            for(const r of rows)if(!kept.includes(r)&&input[extraCredit]?.some(m=>{
                const ex=byId.get(r.exerciseId);
                return ex&&!ex.flags.compound&&ex.muscles[m]?.credit===.25;
            }))kept.push(r);
            if(input.thirdCurlDay===true&&input[extraFocus]&&rows[0]?.exclusiveGroup==='elbow_flexion')
                for(const v of rows)if(!kept.includes(v)&&byId.get(v.exerciseId)?.fatigue?.elbow===1)kept.push(v);
            if((input.thirdCurlDay||input.pairedCurlTrial||input[cycleTransfer])&&input[extraFocus]&&rows[0]?.exclusiveGroup==='incline_press')
                for(const v of rows)if(!kept.includes(v)&&byId.get(v.exerciseId)?.fatigue?.elbow===0)kept.push(v);
            optional.push(...kept);for(const r of kept)shortlisted.add(r);
            // The session-range fill also sees the best of each paired line
            // the shortlist left out; nothing earlier may choose them.
            const lines=new Map();
            for(const r of rows)if(r.pairedGroup&&!shortlisted.has(r)){const l=lines.get(r.pairedGroup)??[];l.push(r);lines.set(r.pairedGroup,l);}
            for(const [line,l] of lines){
                const have=kept.filter(r=>r.pairedGroup===line).length;
                for(const r of l.slice(0,Math.max(0,3-have)))optional.push({...r,fillOnly:true});
            }
        }
    }
    // Preserve the original shortlist and first-pass group. Flexion and
    // the Y raise have different direct targets, so permit both on Push
    // during the subsequent equal-dose redistribution.
    if(spread){
        for(const v of optional)if(['front-raise','cable-front-raise'].includes(v.exerciseId)&&v.exclusiveGroup==='vertical_press')v.exclusiveGroup='spread_shoulder_flexion';
    }
    if(phasePersonal.size!==reservedPersonal.size)return fail('PERSONAL_PHASE_DESTINATION_MEMBER_UNAVAILABLE');
    if(selectionFailure)return fail('PROGRESSION_SELECTION_UNRESOLVED',selectionFailure);
    let visits=[...exact.values(),...optional].sort((a,b)=>order(a.id,b.id));
    if(phase.exerciseIntents!==undefined){
        if(!validFutureExerciseIntents(phase.exerciseIntents))return fail('INVALID_FUTURE_EXERCISE_INTENT');
        if(phase.phase==='hypertrophy_accumulation'){
            const constrained=constrainFutureExerciseVisits(phase.exerciseIntents,days,catalog,visits);
            if(constrained.status!=='future_exercise_intent_constrained')return fail(constrained.reason,constrained.choice??null);
            visits=constrained.visits;
        }
    }
    if(visits.length>600)return fail('CANDIDATE_CAP_EXCEEDED',visits.length);
    if(input.strengthExposureMode==='auto'){
        const allocated=allocateAutomaticExposures({visits,catalog,days,phase,experience:input.athlete.experience,
            strengthStyle:input.strengthStyle});
        if(allocated.status!=='exposures_ready')return fail('EXPOSURE_ALLOCATION_UNRESOLVED',allocated);
        return {status:'visits_ready',visits:allocated.visits,exposureAssignments:allocated.assignments};
    }
    return {status:'visits_ready',visits};
}

// Exercises per session for Builder plans with visitBalance: about one
// exercise per eight minutes after the seven-minute warm-up allowance,
// 3 to 12. The original engine targeted 5 at 60 and 7 at 90 minutes; this
// is a ceiling, and dose minima still decide how many are used.
// Builder plans with visitBalance: at least two working sets a week of a
// vertical pull (pulldown, pull-up, chin-up), a knee-flexion curl, a hip
// hinge and a squat or leg press, where the split has a day for each.
// Pullovers and rows earned the lat ledger alone, and hinges or curls the
// hamstring ledger, so about a third of weeks had no vertical pull, many had
// no leg curl and short one-leg-day weeks had no hinge. Ledgers depend only
// on the plan's days, equipment and exclusions, never on one phase's roster,
// so renewals, recovery and restoration of the same plan share them.
const PATTERN_DAYS={vertical_pull:['upper','pull','full','torso','back_day','chest_back'],knee_flexion:['lower','legs','full','limbs','glute'],hip_hinge:['lower','legs','full','limbs','glute'],squat:['lower','legs','full','limbs','glute']};
export function verticalPullBound(input,catalog=input.catalog){
    if(input.visitBalance!=='session_budget_v1')return [];
    const equipment=new Set(input.equipment),excluded=new Set(input.excludedExerciseIds);
    // At a third of the minimums or less, a week keeps only its squat and
    // hinge: a pulldown and a leg curl then come from the day patterns and
    // the hamstring and lat doses, not a separate weekly floor.
    const lean=input.coverageSharePermille!==undefined&&input.coverageSharePermille<=300;
    return Object.entries(PATTERN_DAYS).filter(([family,intents])=>!(lean&&['vertical_pull','knee_flexion'].includes(family))&&input.days.some(d=>intents.includes(d.intent))&&
        catalog.some(e=>e.id!=='jefferson-curl'&&(family==='squat'?['squat','leg_press']:[family]).includes(e.movementFamily)&&catalogExerciseEligible(e,equipment,input.allowBodyweight,excluded)))
        .map(([family])=>({id:'pattern.'+family,min:2000,preferred:2000,max:600000,weight:1}));
}
// Two working sets a week at least of a lift for each picked part, and of a
// crunch: the parts share the week's core sets instead of adding their own.
export function ownLiftBounds(input,catalog=input.catalog){
    const parts=ownLiftParts(input.athlete?.musclePriorities);
    if(!parts.length)return [];
    const equipment=new Set(input.equipment),excluded=new Set(input.excludedExerciseIds);
    return ['abs',...parts].filter(k=>catalog.some(e=>partLift(e,k)&&catalogExerciseEligible(e,equipment,input.allowBodyweight,excluded)))
        .map(k=>({id:'pattern.'+k,min:2000,preferred:k==='abs'?2000:3000,max:600000,weight:1}));
}
// Lower bound of the Builder session range whose top is maximumSeconds.
export function sessionRangeFloor(maximumSeconds){
    const m=maximumSeconds/60;
    return 60*(m>120?120:m>90?90:m>60?60:m>40?40:m>20?20:0);
}
// A trap focus takes a second shrug day on Upper beside a Pull day (ULPPL,
// Haiden's pick, Dec 30) only where Upper has room for it: 90 minutes or more.
// At 75 minutes the shrug cost chest and biceps three sets each.
// Abs on two days (Haiden, Dec 30: "abs are once a week. I like to train my
// abs with one serratus focused lift like a high to low wood chopper, and a
// total abs workout like machine crunch"). A Builder week with exactly two
// days that train abs (Lower and Legs in ULPPL, the two lower days of an
// upper/lower week) takes a rotation lift (a cable chop, a serratus pull) on
// the first and a crunch on the second, each up to 3 sets, and the building
// blocks aim abs at about 4 sets a week rising to 6, so both days hold one.
// Full body weeks, where every day may train abs, keep their own placement.
// Abs at Maintenance keep one lift.
function abTwoDays(input){
    // A split with its own core day (Glute Focus) trains abs there; full body
    // days keep their own placement.
    return input?.visitBalance==='session_budget_v1'&&input.athlete?.musclePriorities?.core!=='maintenance'&&
        !(input.days??[]).some(d=>['core_day','full','strength_full'].includes(d.intent))&&(input.days??[]).filter(d=>(INTENT[dayIntent(input,d)]??[]).includes('core')).length===2;
}
const ROTATION_CORE=ex=>ex.movementFamily==='core'&&(ex.legacyPattern==='anti-rotation'||ex.legacySubregion==='serratus');
function trapsSecondDay(input){
    if(typeof input?.trapsSecondDay==='boolean')return input.trapsSecondDay;
    return ['high','specialization','primary'].includes(input?.athlete?.musclePriorities?.traps)&&
        (input.days??[]).some(d=>d.intent==='upper'&&sessionVisitBudget(d.maximumSeconds)>=10)&&(input.days??[]).some(d=>d.intent==='pull');
}
export function sessionVisitBudget(maximumSeconds){
    return Math.max(3,Math.min(12,Math.floor((maximumSeconds-420)/480)));
}
export function compileAutomaticIntent(input,{compactRearDeltFallback=false,compactPullDoseFallback=false,compactCorePlacement=false,compactShoulderOnPush=false,distinctShoulderPatterns=false,compactCalfPlacement=null,archivedSeedOnly=false,focusedChestPhaseExperiment=false,personalPhaseSource=null,frontRaiseFallback=false,compoundTwoSets=false}={}){
    const athlete=referenceAthleteBounds(input?.athlete,{builder:input?.visitBalance==='session_budget_v1'});
    if(athlete.status!=='bounds_ready')return athlete;
    // A Builder plan whose days can't hold every reference minimum keeps one
    // common share of each minimum and preferred dose (planBudgetedCycle finds
    // it); the share is part of the recipe, so a rebuild, renewal or edit of
    // the plan builds against the same doses.
    const share=input.coverageSharePermille;
    if(share!==undefined){
        if(input.visitBalance!=='session_budget_v1'||!int(share,COVERAGE_SHARES.at(-1),999))return fail('INVALID_COVERAGE_SHARE');
        // Each major muscle keeps two credited sets at least; a direct,
        // regional or minor floor may drop away when compounds cover it.
        athlete.bounds=athlete.bounds.map(t=>{
            const scaled=Math.round(t.min*share/1000);
            const major=MAJOR_MUSCLES.some(m=>t.id==='fractional.'+m);
            const min=!major?(scaled<1500?0:scaled):t.min>2000?Math.max(2000,scaled):t.min;
            return {...t,min,preferred:Math.max(min,Math.round(t.preferred*share/1000))};
        });
    }
    // Sessions of more than an hour have room for focus to change the
    // plan: a focused muscle (high or above) then aims at three quarters of
    // its range instead of a fifth more than normal. Floors are unchanged,
    // so nothing new can be refused for time. A reviewed athlete bound
    // keeps its reviewed dose, and chest in the reviewed five-day
    // ULPPL/PPLUL high-volume profile keeps its own reviewed chest policy.
    // Original preferred dose of each focus-raised target: taper and
    // recovery weeks keep it, so focus grows productive weeks only.
    const focusRaised=new Map();
    const reviewedChestProfile=input.athlete.experience==='advanced'&&input.athlete.volumeApproach==='high_volume'&&
        input.athlete.musclePriorities?.chest==='high'&&['ulppl','pplul'].includes(input.split)&&input.days?.length===5&&
        Array.isArray(input.equipment)&&['barbell','bench','rack','dumbbell','cable','machine','inclinebench'].every(e=>input.equipment.includes(e));
    if(Array.isArray(input.days)&&input.days.length){
        const reviewed=new Set((input.athlete.reviewedDoseBounds??[]).map(t=>t.id));
        athlete.bounds=athlete.bounds.map(b=>{
            if(b.weight<3||b.preferred<=0||reviewed.has(b.id)||reviewedChestProfile&&b.id.endsWith('.chest'))return b;
            // Builder plans aim focus at a little over half its range by the
            // block's last week (from about 8 sets in week one to 12-13 in
            // week ten for an advanced arm focus, Haiden's SekuFit plan).
            const builderPlan=input.visitBalance==='session_budget_v1';
            const share=b.id.startsWith('direct.')&&!b.id.endsWith('.lats')&&!b.id.endsWith('.upper_back')?(builderPlan?.55:.75):
                b.id.startsWith('fractional.')?(builderPlan?.6:.8):null;
            // Builder plans raise a focus by at most 30%, so a small muscle
            // with a wide range (neck, traps) does not jump to a large dose.
            const raised=share===null?b.preferred:Math.round(b.max*share);
            const preferred=share===null?b.preferred:Math.max(b.preferred,builderPlan?Math.min(raised,Math.round(b.preferred*1.3)):raised);
            if(preferred>b.preferred)focusRaised.set(b.id,b.preferred);
            // basePreferred lets a week that cannot reach every floor at the
            // raised dose fall back to the ordinary focus dose (construct-week).
            return preferred>b.preferred?{...b,preferred,basePreferred:b.preferred}:b;
        });
    }
    // Isolated candidate: emphasize hypertrophy chest volume without
    // raising the reference dose of every subsequent phase. Explicit
    // reviewed athlete bounds remain authoritative. Only the evaluated
    // 120-minute full-gym profile is eligible; shorter or different budgets
    // retain the verified reference until their own quality review passes.
    const focusedChest=input.athlete.experience==='advanced'&&input.athlete.volumeApproach==='high_volume'&&
        input.athlete.musclePriorities.chest==='high'&&['ulppl','pplul'].includes(input.split)&&
        Array.isArray(input.days)&&input.days.length===5&&input.days.every(d=>d?.maximumSeconds===7200)&&
        Array.isArray(input.equipment)&&['barbell','bench','rack','dumbbell','cable','machine','inclinebench'].every(e=>input.equipment.includes(e))&&
        !(input.athlete.reviewedDoseBounds??[]).some(t=>t.id.endsWith('.chest'));
    // Reviewed productive-phase policy, scoped to advanced focused
    // five-day full-gym profiles with verified 90/120-minute budgets.
    // Explicit false retains the exact previous reference for comparison.
    const experimentalMinutes=focusedChestPhaseExperiment&&
        input.athlete.experience==='advanced'&&input.athlete.volumeApproach==='high_volume'&&
        input.athlete.musclePriorities.chest==='high'&&['ulppl','pplul'].includes(input.split)&&
        Array.isArray(input.days)&&input.days.length===5&&
        [5400,7200].includes(input.days[0]?.maximumSeconds)&&input.days.every(d=>d?.maximumSeconds===input.days[0].maximumSeconds)&&
        Array.isArray(input.equipment)&&['barbell','bench','rack','dumbbell','cable','machine','inclinebench'].every(e=>input.equipment.includes(e))&&
        !(input.athlete.reviewedDoseBounds??[]).some(t=>t.id.endsWith('.chest'))?
        input.days[0].maximumSeconds/60:null;
    const chestDirect=athlete.bounds.find(t=>t.id==='direct.chest');
    const chestFractional=athlete.bounds.find(t=>t.id==='fractional.chest');
    const chestScale=focusedChest&&chestDirect.preferred>0&&
        Math.min(chestDirect.max,chestFractional.max)>=14000?
        Math.max(1000,Math.round(14000*1000/chestDirect.preferred)):1000;
    if(chestScale>1000&&input.phases?.some?.(p=>p?.phase==='hypertrophy_accumulation'))
        athlete.assumptions.focusedChestPolicy='advanced-five-day-chest-hypertrophy-v2';
    // Preserve the original two-day Full Body option alongside two-day Upper/Lower.
    // Both retain the same reference dose bounds and independent construction audit.
    // Other topologies still require at least three days.
    if(!Array.isArray(input.days)||!int(input.days.length,['upper_lower','full_body','full_body_patterns'].includes(input.split)?2:3,6)||
        input.days.some(d=>!d||!id(d.id)||!Object.hasOwn(INTENT,d.intent))||
        !automaticSplitMatches(input.split,input.days.map(d=>d.intent))||
        !Array.isArray(input.phases)||!int(input.phases.length,1,8))
        return fail('INVALID_OR_UNSUPPORTED_SPLIT');
    if(input.split==='upper_lower_alt'&&(
        input.phases.length!==1||input.phases[0]?.phase!=='hypertrophy_accumulation'||
        !int(input.phases[0]?.weeks,2,104)||input.phases[0].weeks%2||
        input.phases[0]?.anchors?.length!==0||input.phases[0]?.retainPreviousVisits===true||
        input.phases[0]?.automaticTechniques||input.phases[0]?.pairs?.length||
        input.personalExerciseChoices?.length||input.predecessorWeek||input.carryPairPredecessor||
        input.retainProtectedPredecessor||personalPhaseSource!==null||archivedSeedOnly))
        return fail('ALTERNATING_UPPER_LOWER_FINITE_EVEN_BLOCK_REQUIRED');
    if(input.strengthExposureMode!==undefined&&!['auto','manual'].includes(input.strengthExposureMode))
        return fail('INVALID_STRENGTH_EXPOSURE_MODE');
    const continuity=input.reviewedStrengthContinuity;
    if(continuity!==undefined&&(!continuity||typeof continuity!=='object'||Array.isArray(continuity)||
        Object.keys(continuity).some(k=>!['focusDirectPermille'].includes(k))||
        !int(continuity.focusDirectPermille,700,900)))
        return fail('INVALID_REVIEWED_STRENGTH_CONTINUITY');
    if(personalPhaseSource!==null&&(input.phases.length!==1||archivedSeedOnly))return fail('PERSONAL_PHASE_SINGLE_DESTINATION_REQUIRED');
    // The fixed Beginner variant has eight deadlift and eight squat sets
    // each week. The production catalog credits glutes 1 and .5 respectively,
    // so its mandatory fractional glute dose is 12 sets before accessories.
    // The general novice balanced reference ceiling is 10. Use a narrowly
    // scoped provisional method reference ceiling equal to the mandatory dose,
    // not a general relaxation of recovery, direct dose or user-reviewed caps.
    // Keep explicit reduced/maintenance priorities and reviewed bounds intact.
    if(input.split==='five31_beginner'&&input.athlete.experience==='novice'&&
        input.athlete.volumeApproach==='balanced'&&
        (input.athlete.musclePriorities.glutes??'normal')==='normal'&&
        !(input.athlete.reviewedDoseBounds??[]).some(t=>t.id==='fractional.glutes'||t.id==='direct.glutes')&&
        input.phases.every(p=>p&&validBeginnerWaveBlock(input.days,p.phase,p.weeks,p.anchors))){
        const squat=input.catalog?.find(e=>e.id==='back_squat'),deadlift=input.catalog?.find(e=>e.id==='conventional_deadlift');
        const glutes=athlete.bounds.find(t=>t.id==='fractional.glutes');
        if(squat?.muscles?.glutes?.credit===.5&&deadlift?.muscles?.glutes?.credit===1&&glutes?.max===10000){
            glutes.max=12000;
            athlete.assumptions.namedBeginnerGluteReference={policy:'named-beginner-mandatory-glute-v1',
                previousCeiling:10000,ceiling:12000,requiredFractionalDose:12000,empiricalIndividualLimit:false};
        }
    }
    const phases=[],exposureAssignments=[];
    for(const p of input.phases){
        if(!p||!Object.hasOwn(phaseCurves,p.phase)||!int(p.weeks,1,104)||
            (p.maximumAccessorySets!==undefined&&!int(p.maximumAccessorySets,2,8)))
            return fail('INVALID_PHASE_INTENT',p?.id);
        if(p.directSessionCaps!==undefined&&(!validDirectSessionCaps(p.directSessionCaps)||
            input.phases.length!==1||p.phase!=='hypertrophy_accumulation'||
            !['full_body','upper_lower','ppl','ulppl','pplul','custom','full_body_patterns'].includes(input.split)||
            p.muscleWindowBudgets!==undefined||p.automaticTechniques||p.reviewedProductiveContinuation||input.predecessorWeek))
            return fail('DIRECT_SESSION_CAPS_ORDINARY_FINITE_HYPERTROPHY_REQUIRED',p.id);
        if(p.weeklyVolumeRamp!==undefined&&!['standard','flat'].includes(p.weeklyVolumeRamp))
            return fail('INVALID_WEEKLY_VOLUME_RAMP',p.id);
        if(p.weeklyVolumeRamp==='flat'&&(input.phases.length!==1||p.phase!=='hypertrophy_accumulation'||
            !['full_body','upper_lower','ppl','ulppl','pplul','custom','full_body_patterns'].includes(input.split)||
            p.reviewedProductiveContinuation||input.predecessorWeek))
            return fail('FLAT_VOLUME_RAMP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED',p.id);
        if(input.split==='phul'&&!validPhulBlock(input.days,p.phase,p.anchors))
            return fail('PHUL_POWER_DAYS_REQUIRED',p.id);
        if(input.split==='phat'&&!validPhatBlock(input.days,p.phase,p.anchors))
            return fail('PHAT_POWER_DAYS_REQUIRED',p.id);
        if(input.split==='five_three_one'&&!validMainLiftWaveBlock(input.days,p.phase,p.weeks,p.anchors))
            return fail('MAIN_LIFT_WAVE_REQUIRED',p.id);
        if(input.split==='texas'&&!validTexasBlock(input.days,p.phase,p.weeks,p.anchors))
            return fail('TEXAS_LINKED_DAYS_REQUIRED',p.id);
        if(input.split==='five31_beginner'&&!validBeginnerWaveBlock(input.days,p.phase,p.weeks,p.anchors))
            return fail('BEGINNER_LINKED_WAVE_REQUIRED',p.id);
        if(TIERED_WAVE_SCHEMES.includes(input.split)&&!validTieredWaveBlock(input.split,input.days,p.phase,p.weeks,p.anchors))
            return fail('TIERED_WAVE_COMPLETE_ANCHORS_REQUIRED',p.id);
        if(input.split==='gzclp'&&!validGzclpBlock(input.days,p.phase,p.weeks,p.anchors))return fail('GZCLP_COMPLETE_TIERED_ANCHORS_REQUIRED',p.id);
        if(input.split==='academy_prep'&&!validAcademyPrepBlock(input.days,p.phase,p.weeks,p.anchors))return fail('ACADEMY_PREP_STRENGTH_DAYS_REQUIRED',p.id);
        if(input.split==='strength_fb'&&!validStrengthFullBlock(input.days,p.phase,p.weeks,p.anchors))return fail('STRENGTH_FULL_BODY_ANCHORS_REQUIRED',p.id);
        if(input.split==='sbd_power'&&!validSbdBlock(input.days,p.phase,p.weeks,p.anchors))return fail('SBD_COMPETITION_ANCHORS_REQUIRED',p.id);
        // An audited archived roster can contain an explicitly saved
        // lift outside automatic day-intent rules (e.g. deadlift on Pull).
        // For migration-only seed compilation, use the reference dose
        // policy without inventing options. Exact source rows are
        // required later by constructive retention and catalog audit.
        // Builder peaks on four or more days train full body: each main lift
        // gets its own day with two light accessories, and a day without a main
        // lift keeps two (Haiden's SekuFit plan: four full-body days of about
        // seven sets and an optional light day). Day identities stay the same.
        const fullPeak=builderFullBodyPeak(input,p);
        // A strength block may allow more barbell lifts a day than the rest of
        // the plan (the lifter's own setting), for the paused and tempo
        // back-offs after each main lift.
        const strengthCap=Number.isInteger(input.strengthBarbellCap)&&['strength_accumulation','intensification'].includes(p.phase);
        const blockInput=fullPeak?{...input,days:fullPeak}:input;
        const phaseInput=strengthCap?{...blockInput,days:blockInput.days.map(d=>({...d,maxBarbellVisits:Math.max(d.maxBarbellVisits,input.strengthBarbellCap)}))}:blockInput;
        const options=archivedSeedOnly?{status:'visits_ready',visits:[]}:
            phaseVisits(phaseInput,fullPeak?{...p,maximumAccessorySets:2,speedPrimer:true}:p,{compactRearDeltFallback,compactPullDoseFallback,compactCorePlacement,compactShoulderOnPush,distinctShoulderPatterns,compactCalfPlacement,personalPhaseSource,frontRaiseFallback,compoundTwoSets});
        if(options.status!=='visits_ready')return options;
        const alternate=input.split==='upper_lower_alt'?phaseVisits({...input,days:alternatingUpperLowerDays(input.days,1)},p,{distinctShoulderPatterns}):null;
        if(alternate&&alternate.status!=='visits_ready')return alternate;
        if(options.exposureAssignments)exposureAssignments.push({blockId:p.id,assignments:options.exposureAssignments});
        const base=phaseCurves[p.phase];
        // A reviewed same-phase continuation is not the start of a new
        // accumulation ramp. Keep the completed productive dose floor
        // inside the construction contract, not just in a post-hoc check.
        const continuation=p.reviewedProductiveContinuation;
        if(continuation!==undefined&&(!continuation||
            Object.keys(continuation).sort().join(',')!=='minimumWorkingSets,policyVersion'||
            continuation.policyVersion!=='productive-continuation-v1'||
            p.phase!=='hypertrophy_accumulation'||p.weeks!==1||
            !int(continuation.minimumWorkingSets,1,3600)))
            return fail('INVALID_PRODUCTIVE_CONTINUATION',p.id);
        const phaseCurve=continuation?curve(base.exitPermille):p.weeks===1||p.weeklyVolumeRamp==='flat'?curve(base.entryPermille):base;
        const recovery=p.phase==='recovery'||p.phase==='peak';
        // Builder plans: a focused muscle keeps about half its direct work into
        // a strength block (enough to keep it, Bickel et al. 2011) and a fifth
        // into a peak, where the main lifts take the time; the block then holds.
        // Explicit and Auto Coach plans keep their reviewed 70% continuity.
        const builderPlan=input.visitBalance==='session_budget_v1';
        // A full-body peak keeps no direct accessory dose: its accessories are
        // light work around the main lifts.
        const gripPaused=input.visitBalance==='session_budget_v1'&&input.gripPause==='on'&&['strength_accumulation','intensification','peak'].includes(p.phase);
        const doseContinuity=fullPeak?[]:athlete.bounds.filter(t=>t.id.startsWith('direct.')&&t.weight>=3&&!(gripPaused&&t.id==='direct.forearms'))
            .map(t=>({id:t.id,permille:builderPlan?(p.phase==='peak'?200:recovery?400:
                ['strength_accumulation','intensification'].includes(p.phase)?500:700):recovery?500:p.phase==='strength_accumulation'?
                (continuity?.focusDirectPermille??700):700}));
        // Builder building blocks: a focus muscle starts well above the other
        // muscles and gains a set every two weeks (Haiden's SekuFit plan: the
        // priority muscle at 11 direct sets in week one against 6 to 9 for the
        // rest, adding one set every 2-3 weeks). Week one is nine tenths of
        // the program audit's target for that level and volume approach, so a
        // focus never rests on what is left of a short day after the main
        // lifts (Haiden, Dec 27: chest at Priority gave lower chest volume).
        const focusRamp=builderPlan&&['hypertrophy_accumulation','mixed_accumulation','foundation'].includes(p.phase)&&p.weeklyVolumeRamp!=='flat'&&
            !continuation?focusRampCurves(athlete.bounds,input.athlete,p,reviewedChestProfile,trapsSecondDay(input),abTwoDays(input)):{};
        let chestTargetCurve;
        const phaseTarget=p.weeklyVolumeRamp!=='flat'&&experimentalMinutes!==null?(p.phase==='hypertrophy_accumulation'?(experimentalMinutes===120?16000:15000):
            p.phase==='strength_accumulation'?(experimentalMinutes===120?13000:11000):null):null;
        if(phaseTarget!==null&&chestDirect.preferred>0&&Math.min(chestDirect.max,chestFractional.max)>=phaseTarget){
            // Target the productive phase exit, not a blanket increase
            // to all weeks including taper. Preserve relative phase ramp.
            const scale=phaseTarget*1000/chestDirect.preferred;
            chestTargetCurve=curve(Math.round(scale*phaseCurve.entryPermille/phaseCurve.exitPermille),Math.round(scale));
            athlete.assumptions.focusedChestPolicy='productive-phase-chest-v3';
            athlete.assumptions.focusedChestExperiment={minutes:experimentalMinutes,policy:'productive-phase-chest-v3'};
        }else if(chestScale>1000&&p.phase==='hypertrophy_accumulation'&&p.weeklyVolumeRamp!=='flat'){
            chestTargetCurve=curve(Math.round(phaseCurve.entryPermille*chestScale/1000),Math.round(phaseCurve.exitPermille*chestScale/1000));
        }
        // A preferred-only target lost to competing visits in later
        // 90-minute hypertrophy weeks. Test a productive phase floor
        // drawn from the earlier reviewed 11-set reference. Do not
        // raise the strength or peak floors with it.
        const chestMinimum=experimentalMinutes===90&&p.phase==='hypertrophy_accumulation'&&chestDirect.min>0&&chestTargetCurve?
            Math.ceil(11000*1000/chestDirect.min):null;
        const chestMinimumCurve=chestMinimum!==null&&chestMinimum<=2000?
            curve(Math.ceil(chestMinimum*phaseCurve.entryPermille/phaseCurve.exitPermille),chestMinimum):null;
        phases.push({id:p.id,phase:p.phase,weeks:p.weeks,days:phaseInput.days.map((d,i)=>({...d,...(input.split==='texas'&&(i===1||i===2)?(cap=>({maxVisits:cap,maxBarbellVisits:Math.min(d.maxBarbellVisits,cap)}))(Math.min(d.maxVisits,i===1?6:8)):{}),minVisits:(fewest=>['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'].includes(p.phase)||input.visitBalance!=='session_budget_v1'?d.minVisits??fewest:Math.min(d.minVisits??fewest,fewest))(Math.min(d.maxVisits,d.intent==='full'||(input.visitBalance==='session_budget_v1'&&d.intent!=='core_day')?3:2)),balanceWorkload:true,...(input.visitBalance==='session_budget_v1'&&!['arms','core_day','shoulders_arms','shoulders'].includes(d.intent)?{minCompoundVisits:d.minCompoundVisits??1}:{}),
            // Builder day-size floors (light and short days, the session range) shape
            // building blocks only. A strength block's days are as long as their
            // heavy sets and rests make them, not filled with extra accessories
            // (Haiden's SekuFit plan: 13 to 18 sets a day), nor recovery or peak weeks.
            minimumSeconds:['hypertrophy_accumulation','mixed_accumulation','foundation'].includes(p.phase)?d.minimumSeconds:undefined,
            // Builder plans train each major muscle on every day its split
            // intends (triceps on Upper and Push), at least twice a week
            // (Schoenfeld et al. 2016): a priority in the allocator, not a bound.
            ...(input.visitBalance==='session_budget_v1'&&!Array.isArray(d.coverMuscles)&&MAJOR_MUSCLES.some(m=>(INTENT[dayIntent(input,d)]??[]).includes(m))?
                {coverMuscles:[...MAJOR_MUSCLES.filter(m=>(INTENT[dayIntent(input,d)]??[]).includes(m)),...lowerDayArms(input,p,phaseInput.days,d)]}:{}),...(['spread_v2','spread_upper_v2'].includes(input.workloadPolicy)&&['ulppl','pplul'].includes(input.split)?{spreadWorkload:true}:{})})),
            ...(input.allocation?{protectedDirect:input.allocation.floors}:{}),
            // Builder plans (not a named method, which keeps its own accessory
            // dose) give every major muscle at Normal priority or above at
            // least 4 weekly sets in a training block, within its weekly cap.
            // A week whose sessions have no time for it keeps its own floors
            // (construct-week); the time is never exceeded (Haiden, Dec 29:
            // "Yes, add both").
            ...((input.visitBalance==='session_budget_v1'&&input.weeklyFloor==='on'||input.plainWeeklyFloor==='on')&&PRODUCTIVE.includes(p.phase)&&
                methodPolicyForSplit(input.split).mode!=='pursuit_interpretation'?
                {weeklyFloor:{milliSets:WEEKLY_FLOOR,ids:weeklyFloorIds(input.athlete)}}:{}),
            ...(input.allocation?.weekly?{weekly:{...input.allocation.weekly,regional:Object.keys(input.allocation.focus??{}),
                focus:Object.keys(input.athlete.musclePriorities).filter(focusedMuscle=>['high','primary','specialization'].includes(input.athlete.musclePriorities[focusedMuscle]))}}:{}),
            visits:options.visits,doseCurve:phaseCurve,
            // Builder training blocks hold each muscle at the block's full
            // minimum from week one (program audit WEEK_MUSCLE_LOW); only the
            // preferred dose ramps across the block.
            ...(input.visitBalance==='session_budget_v1'&&Object.hasOwn(BUILDER_MINIMUM_LEVEL,p.phase)&&
                phaseCurve.entryPermille<BUILDER_MINIMUM_LEVEL[p.phase]?{minimumDoseCurve:curve(Math.min(p.weeklyVolumeRamp==='flat'?base.exitPermille:phaseCurve.exitPermille,BUILDER_MINIMUM_LEVEL[p.phase]))}:{}),
            ...(alternate?{alternatingUpperLower:{policyVersion:ALTERNATING_UPPER_LOWER,visits:alternate.visits}}:{}),
            ...(['five_three_one','five31_beginner'].includes(input.split)&&!archivedSeedOnly?{terminalMainLiftDeload:input.split==='five31_beginner'?'named-531beg-deload-v1':'named-531-deload-v1'}:{}),
            ...(input.split==='texas'&&!archivedSeedOnly?{texasRecoveryDay:input.days[1].id}:{}),
            ...(chestTargetCurve||fullPeak||Object.keys(focusRamp).length||(focusRaised.size&&!PRODUCTIVE.includes(p.phase))?{targetCurves:{
                ...focusRamp,
                ...(PRODUCTIVE.includes(p.phase)?{}:Object.fromEntries([...focusRaised].map(([id,before])=>{
                    const raised=athlete.bounds.find(t=>t.id===id).preferred;
                    return [id,curve(Math.round(phaseCurve.entryPermille*before/raised),Math.round(phaseCurve.exitPermille*before/raised))];
                }))),
                // A full-body peak's accessories serve the big muscles around the
                // main lifts; small muscles get no dose of their own.
                ...(fullPeak?Object.fromEntries(athlete.bounds.filter(t=>!MAJOR_MUSCLES.some(m=>t.id.endsWith('.'+m))&&
                    ['direct.','fractional.','region.'].some(k=>t.id.startsWith(k))).map(t=>[t.id,curve(0)])):{}),
                ...(chestTargetCurve?{'direct.chest':chestTargetCurve}:{})}}:{}),
            // The focus ramp raises the preferred dose only: each floor keeps the
            // block's own minimum curve.
            ...(chestMinimumCurve||Object.keys(focusRamp).length?{targetMinimumCurves:{
                ...Object.fromEntries(Object.keys(focusRamp).map(id=>[id,input.visitBalance==='session_budget_v1'&&Object.hasOwn(BUILDER_MINIMUM_LEVEL,p.phase)&&
                    phaseCurve.entryPermille<BUILDER_MINIMUM_LEVEL[p.phase]?curve(Math.min(p.weeklyVolumeRamp==='flat'?base.exitPermille:phaseCurve.exitPermille,BUILDER_MINIMUM_LEVEL[p.phase])):phaseCurve])),
                ...(chestMinimumCurve?{'direct.chest':chestMinimumCurve}:{})}}:{}),
            // A full-body peak holds each major muscle's credited work and no
            // separate direct, regional or pattern floor: two light accessories
            // a day cannot also carry every small muscle (Haiden's SekuFit plan
            // trains no arms, calves, traps or neck directly in its peak).
            // Builder peaks run main lifts at three sets, then two.
            ...(input.visitBalance==='session_budget_v1'&&p.phase==='peak'&&FULL_PEAK_SPLITS.includes(input.split)&&p.weeks>=2&&
                !p.anchors.some(a=>a?.percentage!==undefined)?{mainLiftTaperSets:2,
                    // and the last week is a test week: a short primer of the
                    // main lifts on their own days, nothing else. A gym with
                    // no main lift to test (dumbbells only) tapers that week
                    // like the others.
                    ...(p.anchors.some(a=>a?.role==='primary_strength')?{terminalPrimer:true}:{})}:{}),
            ...(fullPeak?{minimumDoseCurve:curve(0),targetMinimumCurves:Object.fromEntries(MAJOR_MUSCLES
                .filter(m=>athlete.bounds.some(t=>t.id==='fractional.'+m))
                .map(m=>['fractional.'+m,phaseCurve]))}:{}),
            minimumWorkingSets:continuation?.minimumWorkingSets??0,maximumWorkingSets:3600,
            // A strength block keeps about six tenths of the last hypertrophy
            // week and a peak about a third of the strength block (a real taper).
            minimumPreviousSetRatioPermille:continuation?1000:p.phase==='peak'?300:recovery?450:
                ['strength_accumulation','intensification'].includes(p.phase)?500:650,
            maximumPreviousSetRatioPermille:null,minimumPreviousDoseRatios:doseContinuity,
            recoveryBudgets:p.recoveryBudgets,muscleWindowBudgets:p.directSessionCaps!==undefined?input.days.flatMap(d=>Object.entries(p.directSessionCaps).map(([muscle,n])=>({
                id:'cap-'+d.id+'-'+muscle,kind:'direct',muscle,dayIds:[d.id],maximumMilliSets:n*1000
            }))):p.muscleWindowBudgets??builderSessionWindows(phaseInput,{peak:!!fullPeak,phase:p.phase,anchors:p.anchors}),retainPreviousVisits:p.retainPreviousVisits===true,
            preferRosterContinuity:input.preferRosterContinuity!==false,
            // A focus-raised dose ramps within the block: the later weeks add
            // sets to the exercises already chosen before any new exercise,
            // and the taper keeps them, unless that cannot reach every floor
            // (then the ordinary choice decides).
            ...(p.rosterFirst===true?{rosterFirst:true}:focusRaised.size&&(PRODUCTIVE.includes(p.phase)||p.phase==='peak')?{rosterFirstSoft:true}:{}),
            ...(input.visitBalance==='session_budget_v1'?{varyExercises:true,distinctRows:true}:{}),
            // Two pulldowns a week in a split with an Upper and a Pull day are
            // two variants where the gym has them (construct-week).
            ...(input.visitBalance==='session_budget_v1'&&input.days.some(d=>d.intent==='upper')&&input.days.some(d=>d.intent==='pull')?{distinctVerticalPulls:true}:{}),
            ...(input.exerciseOrder==='by_muscle_v1'?{exerciseOrder:{policyVersion:'by_muscle_v1',
                first:Object.entries(planningPriorities(input.athlete.musclePriorities)).filter(([,p])=>priorities[p]?.[1]>=3).map(([m])=>m).sort(order)}}:{}),
            ...(p.phase==='peak'&&p.exerciseIntents?.length?{semanticPeakSlotRetry:true}:{}),
            ...(p.phase==='peak'&&(athlete.assumptions.focusedChestPolicy==='productive-phase-chest-v3'||focusRaised.size)?{doseMatchedPeakRetry:true}:{}),
            // A full-body peak changes the days' training, not their identities;
            // so does the block after it.
            allowSplitChangeFromPrevious:p.allowSplitChangeFromPrevious===true||
                (phases.length>0&&JSON.stringify(phases.at(-1).days.map(d=>d.intent))!==JSON.stringify(phaseInput.days.map(d=>d.intent))),
            automaticTechniques:p.automaticTechniques&&typeof p.automaticTechniques==='object'?{
                ...p.automaticTechniques,experience:input.athlete.experience,
                musclePriorities:input.athlete.musclePriorities
            }:p.automaticTechniques});
        // Grip pause: a Builder strength or peak block plans no direct
        // forearm work, so grip is fresh for heavy pulls (forearm curls come
        // back with the next building block). Rows and curls still train them.
        // Amplifiers (Haiden, Dec 29: "Use all four"): in the second half of a
        // Builder building block, the last set of a focus muscle's isolation
        // lift may end with lengthened partials, myo-reps or a drop set where
        // the day's time allows. Never a barbell, bodyweight or compound lift
        // (technique-policy), and an injured lift skips it when issued.
        if(input.visitBalance==='session_budget_v1'&&input.amplifiers==='on'&&!p.automaticTechniques&&methodPolicyForSplit(input.split).mode!=='pursuit_interpretation'&&
            ['hypertrophy_accumulation','mixed_accumulation'].includes(p.phase)&&p.weeks>=4&&input.athlete.experience!=='novice'){
            phases.at(-1).automaticTechniques={enabled:true,source:'builder',
                // None in a light week: they start the week after it.
                startWeek:Math.floor(p.weeks/2)+(lightWeekIndexes(input,p).includes(Math.floor(p.weeks/2))?2:1),endWeek:p.weeks,
                weeklyMaximum:6,dailyMaximum:2,maximumAffectedDailyMilliSets:10000,experience:input.athlete.experience,
                musclePriorities:structuredClone(input.athlete.musclePriorities??{}),allowedTypes:['lengthened_partials','myo_reps','drop_set']};
        }
        if(['supinated','supinated_first'].includes(input.curlMix)&&builderPlan&&PRODUCTIVE.includes(p.phase)&&p.phase!=='strength_accumulation'&&
            ['high','specialization','primary'].includes(input.athlete.musclePriorities?.forearms)){
            const q=phases.at(-1),t=athlete.bounds.find(b=>b.id==='direct.forearms');
            if(t?.preferred>0){
                const now=q.targetCurves?.['direct.forearms']??phaseCurve,add=Math.round(2000*1000/t.preferred);
                q.targetCurves={...q.targetCurves,'direct.forearms':curve(Math.min(2000,now.entryPermille+add),Math.min(2000,now.exitPermille+add))};
            }
        }
        if(gripPaused){
            const q=phases.at(-1),ids=['direct.forearms','fractional.forearms'].filter(id=>athlete.bounds.some(t=>t.id===id));
            if(ids.length){
                q.targetCurves={...q.targetCurves,...Object.fromEntries(ids.map(id=>[id,curve(0)]))};
                if(q.targetMinimumCurves)for(const id of ids)if(q.targetMinimumCurves[id])q.targetMinimumCurves={...q.targetMinimumCurves,[id]:curve(0)};
            }
        }
    }
    return {status:'automatic_intent_compiled',assumptions:{...athlete.assumptions,
        ...(continuity?{reviewedStrengthContinuity:structuredClone(continuity)}:{})},
        ...(input.strengthExposureMode==='auto'?{exposureAssignments}:{}),
        contract:{...input,policyVersion:'explicit-phase-curves-v1',
            athleteDoseBounds:[...athlete.bounds,...verticalPullBound(input),...(input.ownLift===true?ownLiftBounds(input):[])],phases,provisionalDirectFloorQuantization:undefined,provisionalNearMissReview:undefined}};
}
// Compare actual constructed cycles, not preferred target counts. The
// reference is the previously verified rewrite policy, not the incumbent
// engine. Reject new peak identities and preserve other high-priority dose,
// hard audited constraints and productive-phase continuity.
export function reviewProductiveChestCandidate(reference,candidate,input){
    const fail=reason=>({accepted:false,reason});
    if(reference?.status!=='cycle_constructed_for_review'||candidate?.status!=='cycle_constructed_for_review')
        return fail('CONSTRUCTION_UNRESOLVED');
    const old=reference.proposal.weeks,next=candidate.proposal.weeks;
    if(old.length!==next.length||old.some((w,i)=>w.phase!==next[i].phase||w.blockId!==next[i].blockId||
        JSON.stringify(w.sessions.map(s=>s.dayId))!==JSON.stringify(next[i].sessions.map(s=>s.dayId)))||
        next.some(w=>!w.historicalSource&&w.audit?.status!=='pass'))return fail('TOPOLOGY_OR_AUDIT_CHANGED');
    const ledger=(w,m)=>w.audit?.ledgers?.find(t=>t.id==='direct.'+m)?.actual??0;
    const sum=(weeks,m)=>weeks.reduce((n,w)=>n+ledger(w,m),0);
    const focus=Object.entries(input.athlete.musclePriorities).filter(([m,p])=>m!=='chest'&&['high','specialization'].includes(p)).map(([m])=>m);
    const retention=Object.fromEntries(focus.map(m=>[m,sum(old,m)>0?Math.floor(1000*sum(next,m)/sum(old,m)):1000]));
    if(Object.values(retention).some(r=>r<950))return fail('OTHER_FOCUSED_DOSE_REDUCED');
    const productive=['hypertrophy_accumulation','strength_accumulation'];
    const phaseChest=Object.fromEntries(productive.map(p=>[p,{reference:sum(old.filter(w=>w.phase===p),'chest')/1000,
        candidate:sum(next.filter(w=>w.phase===p),'chest')/1000}]));
    if(Object.values(phaseChest).some(x=>x.candidate<x.reference)||
        !Object.values(phaseChest).some(x=>x.candidate>x.reference)||sum(next,'chest')<=sum(old,'chest'))
        return fail('PRODUCTIVE_CHEST_IMPROVEMENT_UNRESOLVED');
    const novel=(weeks,i)=>{
        const prior=i?weeks[i-1]:input.predecessorWeek;
        if(!prior)return [];
        const familiar=new Set(prior.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId)));
        return [...new Set(weeks[i].sessions.flatMap(s=>s.exercises.filter(e=>
            !e.prescription.role.endsWith('_strength')&&!familiar.has(e.exerciseId)).map(e=>e.exerciseId)))].sort();
    };
    for(const [i,w] of next.entries()){
        if(w.phase==='peak'){
            const before=novel(old,i),after=novel(next,i);
            if(after.some(id=>!before.includes(id)))return {...fail('NEW_PEAK_EXERCISE'),week:i+1,referenceNovel:before,candidateNovel:after};
            if(i&&next[i-1].phase==='peak'&&w.audit.workingSets>next[i-1].audit.workingSets)
                return fail('PEAK_WORKING_SETS_INCREASED');
        }
        if(i&&next[i-1].phase==='hypertrophy_accumulation'&&w.phase==='strength_accumulation'&&
            ledger(w,'chest')<Math.ceil(ledger(next[i-1],'chest')*.7))return fail('CHEST_STRENGTH_CONTINUITY_REDUCED');
    }
    return {accepted:true,referenceChest:sum(old,'chest')/1000,candidateChest:sum(next,'chest')/1000,
        phaseChest,retention};
}
// One try of the builder, kept: an edit asks for the same tries again and again
// (each day size, each session length, then once more to prove the result).
// The answer is shared, not copied: no caller changes it.
const keptTries=memo(240,{copy:false,short:true});
function planStrictAutomaticCycle(input,options={}){
    const {catalog,...asked}=input;
    // The planner's own trials ride on symbols, which JSON leaves out, so the
    // key names them too: without them the two-day compound reservation was
    // answered with the plan it was meant to replace (Dec 30).
    const marked=Object.fromEntries([['f',extraFocus],['c',extraCredit],['x',compactFull],['s',stepTrial],['t',cycleTransfer]].filter(([,k])=>input[k]!==undefined).map(([n,k])=>[n,input[k]]));
    return keptTries(JSON.stringify([asked,options,input[PLAIN_CORE_DAY]===true,visitFloorActive(),marked])+nameOf(catalog),()=>tryStrictAutomaticCycle(input,options));
}
function tryStrictAutomaticCycle(input,{focusedChestPhaseExperiment=true}={}){
    const run=compiled=>{
        if(compiled.status!=='automatic_intent_compiled')return compiled;
        return {...planCycle(compiled.contract,{shared:true}),assumptions:compiled.assumptions,
            ...(compiled.exposureAssignments?{exposureAssignments:compiled.exposureAssignments}:{})};
    };
    const compiled=compileAutomaticIntent(input,{focusedChestPhaseExperiment});
    let ordinary;
    if(focusedChestPhaseExperiment&&compiled.assumptions?.focusedChestPolicy==='productive-phase-chest-v3'){
        const previous=compileAutomaticIntent(input,{focusedChestPhaseExperiment:false});
        const reference=run(previous);
        const full=run(compiled),review=reviewProductiveChestCandidate(reference,full,input);
        const attempts=[{policy:'full_productive',...review}];
        let selected=review.accepted?{result:full,policy:'full_productive',review}:null;
        // Only if the full improvement fails: isolate each productive
        // curve without changing the same requested athlete, schedule,
        // anchor, retention or equipment constraints.
        if(!selected&&previous.status==='automatic_intent_compiled'){
            for(const phaseName of ['hypertrophy_accumulation','strength_accumulation']){
                const trial=structuredClone(compiled.contract);
                for(const [i,p] of trial.phases.entries())if(p.phase===phaseName){
                    const old=previous.contract.phases[i];
                    for(const k of ['targetCurves','targetMinimumCurves']){
                        if(old[k]===undefined)delete p[k];else p[k]=structuredClone(old[k]);
                    }
                }
                const result=run({...compiled,contract:trial}),r=reviewProductiveChestCandidate(reference,result,input);
                const policy='reference_'+phaseName;
                attempts.push({policy,...r});
                if(r.accepted&&(!selected||r.candidateChest>selected.review.candidateChest))
                    selected={result,policy,review:r};
            }
        }
        ordinary=selected?selected.result:reference;
        ordinary={...ordinary,assumptions:{...ordinary.assumptions,
            productiveChestSelection:{policy:selected?.policy??'verified_reference',attempts}}};
    }else ordinary=run(compiled);
    // Independent matrix exposed underdosed early chest work even with
    // ample time on advanced Full Body / Upper-Lower. Evaluate a bounded
    // improvement only against a complete reference, never on locked or
    // explicitly reviewed chest dose. The accepted candidate must retain
    // every other focused muscle and direct regional back dose.
    if(focusedChestPhaseExperiment&&ordinary.status==='cycle_constructed_for_review'&&
        ['full_body','upper_lower'].includes(input.split)&&input.athlete.experience==='advanced'&&
        input.athlete.volumeApproach==='high_volume'&&input.athlete.musclePriorities.chest==='high'&&
        input.days.every(d=>d.maximumSeconds>=7200)&&
        !(input.athlete.reviewedDoseBounds??[]).some(t=>t.id.endsWith('.chest'))&&
        !input.predecessorWeek&&!input.retentionWeeks?.length&&!input.lockedWeeks?.length&&
        ordinary.proposal.weeks.some(w=>w.phase==='hypertrophy_accumulation'&&
            (w.audit.ledgers.find(t=>t.id==='direct.chest')?.actual??0)<8000)){
        const reference=ordinary,attempts=[];
        let best=null;
        const direct=(w,m)=>w.audit.ledgers.find(t=>t.id==='direct.'+m)?.actual??0;
        for(const [entry,exit] of [[10000,12000],[8000,10000]]){
            const trial=structuredClone(compiled.contract);
            const chest=trial.athleteDoseBounds.find(t=>t.id==='direct.chest');
            if(!chest||chest.min<=0||chest.preferred<=0||exit>chest.max)continue;
            const minimum=curve(Math.ceil(entry*1000/chest.min),Math.ceil(exit*1000/chest.min));
            const preferred=curve(Math.round(Math.max(entry,12000)*1000/chest.preferred),
                Math.round(Math.max(exit,14000)*1000/chest.preferred));
            if([minimum,preferred].some(c=>c.exitPermille>2000))continue;
            for(const p of trial.phases)if(p.phase==='hypertrophy_accumulation'){
                p.targetMinimumCurves={...p.targetMinimumCurves,'direct.chest':p.weeks===1?curve(minimum.entryPermille):minimum};
                p.targetCurves={...p.targetCurves,'direct.chest':p.weeks===1?curve(preferred.entryPermille):preferred};
            }
            const old=reference.proposal.weeks;
            const productive=['hypertrophy_accumulation','strength_accumulation'];
            const regions=['lats','upper_back'];
            const total=(weeks,phase,m)=>weeks.filter(w=>w.phase===phase).reduce((n,w)=>n+direct(w,m),0);
            const evaluate=(contract,strategy)=>{
                const candidate=run({...compiled,contract}),review=reviewProductiveChestCandidate(reference,candidate,input);
                const next=candidate.proposal?.weeks??[];
                const regionalDose=next.length===old.length?productive.flatMap(phase=>regions.map(m=>({
                    phase,muscle:m,reference:total(old,phase,m),candidate:total(next,phase,m)
                }))):[];
                const regionalRetention=review.accepted&&regionalDose.length===4&&
                    regionalDose.every(t=>t.candidate*100>=t.reference*95);
                const weeklyImprovement=review.accepted&&next.every((w,i)=>w.phase!=='hypertrophy_accumulation'||
                    direct(w,'chest')>=direct(old[i],'chest'));
                attempts.push({entry,exit,strategy,...review,regionalDose,regionalRetention,weeklyImprovement});
                if(review.accepted&&regionalRetention&&weeklyImprovement&&(!best||review.candidateChest>best.review.candidateChest))
                    best={candidate,review,entry,exit};
                return {review,regionalDose,regionalRetention,weeklyImprovement};
            };
            const initial=evaluate(trial,'chest_curve');
            // Preserve the original reviewed acceptance gate. If the
            // actual candidate displaced regional back work, constrain
            // only the measured losing region/phase on one fresh trial.
            // Do not change reviewed athlete bounds or other targets.
            if(initial.review.accepted&&initial.weeklyImprovement&&!initial.regionalRetention){
                const protectedTrial=structuredClone(trial);
                let changed=false,possible=true;
                for(const loss of initial.regionalDose.filter(t=>t.candidate*100<t.reference*95)){
                    const id='direct.'+loss.muscle;
                    const bound=protectedTrial.athleteDoseBounds.find(t=>t.id===id);
                    const phases=protectedTrial.phases.filter(p=>p.phase===loss.phase);
                    const weeks=phases.reduce((n,p)=>n+p.weeks,0);
                    if(!bound?.min||!weeks||(input.athlete.reviewedDoseBounds??[]).some(t=>t.id===id)){
                        possible=false;break;
                    }
                    const required=Math.ceil(loss.reference*95/(100*weeks));
                    const scale=Math.ceil(required*1000/bound.min);
                    if(scale>2000||required>bound.max){possible=false;break;}
                    for(const p of phases){
                        const existing=p.targetMinimumCurves?.[id]??p.targetCurves?.[id]??p.doseCurve;
                        p.targetMinimumCurves={...p.targetMinimumCurves,[id]:curve(
                            Math.max(scale,existing.entryPermille),Math.max(scale,existing.exitPermille))};
                        changed=true;
                    }
                }
                if(possible&&changed)evaluate(protectedTrial,'regional_retention_floor');
            }else if(initial.review.reason==='NEW_PEAK_EXERCISE'){
                const taperTrial=structuredClone(trial);
                for(const p of taperTrial.phases)if(p.phase==='peak')p.doseMatchedPeakRetry=true;
                evaluate(taperTrial,'dose_matched_familiar_peak');
            }
        }
        ordinary={...(best?.candidate??reference),assumptions:{...(best?.candidate??reference).assumptions,
            extendedChestSelection:{policy:best?'reviewed_productive_chest_v1':'verified_reference',attempts}}};
    }
    const unmet=ordinary.detail?.result?.evidence?.unmet;
    // Only retry a diagnosed failure of the once-weekly pull exposure.
    // Successful reference programs remain byte-for-byte unchanged. No
    // dose floor, time budget, exclusions or visit/set caps are relaxed.
    const compactPull=input?.split==='ppl'&&input.days?.filter(d=>d.intent==='pull').length===1&&
        input.athlete?.experience==='advanced'&&input.athlete?.volumeApproach==='high_volume'&&
        ordinary.reason==='WEEK_CONSTRUCTION_REFUSED'&&Array.isArray(unmet)&&
        unmet.some(t=>['direct.biceps','direct.traps','direct.lats'].includes(t.id));
    if(compactPull){
        const candidate=run(compileAutomaticIntent(input,{compactPullDoseFallback:true,
            compactRearDeltFallback:true,focusedChestPhaseExperiment}));
        if(candidate.status==='cycle_constructed_for_review')return {...candidate,
            assumptions:{...candidate.assumptions,compactPullDosePolicy:'distinct_pull_patterns_v1'}};
        ordinary={...ordinary,compactPullDoseAttempt:{reason:candidate.reason,
            detail:candidate.detail}};
        // Capacity evidence: the only pull day has no time or visit slots,
        // but push has slack and the failed roster spends pull capacity on
        // optional core isolation. Try a fresh cycle with core on push/legs.
        // Never migrate an authored/issued/retained or explicitly selected slot.
        const capacity=candidate.detail?.result?.evidence?.candidateCapacity;
        const pullDay=input.days.find(d=>d.intent==='pull');
        const pull=capacity?.days?.find(d=>d.dayId===pullDay.id);
        const coreIds=new Set(input.catalog.filter(e=>!e.flags.compound&&e.muscles.core?.credit===1).map(e=>e.id));
        const protectedCore=input.phases.some(p=>p.anchors.some(a=>a.dayId===pullDay.id&&coreIds.has(a.exerciseId))||
            Object.keys(p.progressionContexts??{}).some(k=>k.startsWith(pullDay.id+':')&&coreIds.has(k.slice(pullDay.id.length+1)))||
            (p.reviewedRestChoices??[]).some(a=>a.dayId===pullDay.id&&coreIds.has(a.exerciseId))||
            (p.suspendedAmplifiers??[]).some(a=>a.dayId===pullDay.id&&coreIds.has(a.exerciseId)))||
            Object.keys(input.progressionOverrides??{}).some(k=>k.startsWith(pullDay.id+':')&&coreIds.has(k.slice(pullDay.id.length+1)));
        const pushSlack=capacity?.days?.some(d=>input.days.some(x=>x.id===d.dayId&&x.intent==='push')&&
            d.remainingSeconds>=240&&d.remainingVisits>0);
        if(pull&&pull.remainingSeconds<120&&pull.activeExercises.some(e=>coreIds.has(e.exerciseId))&&pushSlack&&
            !protectedCore&&!input.predecessorWeek&&!input.retentionWeeks?.length&&!input.lockedWeeks?.length&&
            !input.swapRetentionWeeks?.length){
            const relocated=run(compileAutomaticIntent(input,{compactPullDoseFallback:true,compactRearDeltFallback:true,
                compactCorePlacement:true,focusedChestPhaseExperiment}));
            if(relocated.status==='cycle_constructed_for_review')return {...relocated,
                assumptions:{...relocated.assumptions,compactPullDosePolicy:'core_isolation_on_push_v1'}};
            ordinary={...ordinary,compactCorePlacementAttempt:{reason:relocated.reason,detail:relocated.detail}};
            // Only reconsider provisional direct reference floors after a
            // measured near miss. Keep preferred volume and fractional
            // minima unchanged. A complete independently audited cycle is
            // required; already successful strict programs never enter here.
            const near=relocated.detail?.result?.evidence?.candidateCapacity?.deficits;
            const reviewed=new Set((input.athlete.reviewedDoseBounds??[]).map(t=>t.id));
            if(relocated.reason==='WEEK_CONSTRUCTION_REFUSED'&&near?.length&&
                near.every(t=>t.id.startsWith('direct.')&&!reviewed.has(t.id)&&
                    t.actual>0&&t.actual%1000===0&&t.minimum-t.actual>0&&t.minimum-t.actual<500)){
                const targetIds=[...new Set(near.map(t=>t.id))].sort(order);
                const trial=compileAutomaticIntent(input,{compactPullDoseFallback:true,
                    compactRearDeltFallback:true,compactCorePlacement:true,focusedChestPhaseExperiment});
                if(trial.status==='automatic_intent_compiled'){
                    const quantization={kind:'nearest_whole_reference_v1',targetIds};
                    const rounded=run({...trial,contract:{...trial.contract,provisionalDirectFloorQuantization:quantization}});
                    if(rounded.status==='cycle_constructed_for_review')return {...rounded,
                        assumptions:{...rounded.assumptions,compactPullDosePolicy:'core_isolation_on_push_v1',
                            provisionalDirectFloorQuantization:quantization}};
                    ordinary={...ordinary,provisionalDirectFloorAttempt:{targetIds,reason:rounded.reason,detail:rounded.detail}};
                    // A measured shortage after core relocation may instead
                    // be caused by shoulder isolation using a scarce pull visit.
                    // Rebuild a fresh three-day cycle with those isolation
                    // candidates on push only; every original dose floor and
                    // lat requirement is retained in the first trial.
                    const shoulderIds=new Set(input.catalog.filter(e=>!e.flags.compound&&
                        (e.muscles.side_delts?.credit===1||e.muscles.rear_delts?.credit===1)).map(e=>e.id));
                    const protectedShoulder=input.phases.some(p=>p.anchors.some(a=>a.dayId===pullDay.id&&shoulderIds.has(a.exerciseId))||
                        Object.keys(p.progressionContexts??{}).some(k=>k.startsWith(pullDay.id+':')&&shoulderIds.has(k.slice(pullDay.id.length+1)))||
                        (p.reviewedRestChoices??[]).some(a=>a.dayId===pullDay.id&&shoulderIds.has(a.exerciseId))||
                        (p.suspendedAmplifiers??[]).some(a=>a.dayId===pullDay.id&&shoulderIds.has(a.exerciseId)))||
                        Object.keys(input.progressionOverrides??{}).some(k=>k.startsWith(pullDay.id+':')&&shoulderIds.has(k.slice(pullDay.id.length+1)));
                    const roundedCapacity=rounded.detail?.result?.evidence?.candidateCapacity;
                    if(input.days.length===3&&!protectedShoulder&&roundedCapacity?.days?.find(d=>d.dayId===pullDay.id)?.activeExercises.some(e=>shoulderIds.has(e.exerciseId))){
                        const placement=compileAutomaticIntent(input,{compactPullDoseFallback:true,compactRearDeltFallback:true,
                            compactCorePlacement:true,compactShoulderOnPush:true,focusedChestPhaseExperiment});
                        const strictPlacement=run(placement);
                        if(strictPlacement.status==='cycle_constructed_for_review')return {...strictPlacement,
                            assumptions:{...strictPlacement.assumptions,compactPullDosePolicy:'shoulder_isolation_on_push_v1'}};
                        ordinary={...ordinary,compactShoulderPlacementAttempt:{reason:strictPlacement.reason,detail:strictPlacement.detail}};
                        if(placement.status==='automatic_intent_compiled'){
                            const roundedPlacement=run({...placement,contract:{...placement.contract,provisionalDirectFloorQuantization:quantization}});
                            if(roundedPlacement.status==='cycle_constructed_for_review')return {...roundedPlacement,
                                assumptions:{...roundedPlacement.assumptions,compactPullDosePolicy:'shoulder_isolation_on_push_v1',provisionalDirectFloorQuantization:quantization}};
                            ordinary={...ordinary,compactRoundedShoulderPlacementAttempt:{reason:roundedPlacement.reason,detail:roundedPlacement.detail}};
                        }
                    }
                }
            }
        }
    }
    // Fresh non-compact short-session requests with only numerical
    // reference near misses can retry the exact observed week. This is
    // deliberately not a global volume reduction; preferred targets,
    // explicit curves, continuity and fractional credits remain intact.
    if(!compactPull&&ordinary.reason==='WEEK_CONSTRUCTION_REFUSED'&&compiled.status==='automatic_intent_compiled'&&
        input.days.every(d=>d.maximumSeconds>=3600&&d.maximumSeconds<=5400)&&
        !input.predecessorWeek&&!input.retentionWeeks?.length&&!input.lockedWeeks?.length&&!input.swapRetentionWeeks?.length&&
        !input.athlete.reviewedDoseBounds?.length&&!input.reviewedStrengthContinuity){
        const entries=[],attempts=[];
        let failed=ordinary;
        for(let step=0;step<3;step++){
            const detail=failed.detail;
            const near=detail?.result?.evidence?.candidateCapacity?.deficits;
            if(failed.reason!=='WEEK_CONSTRUCTION_REFUSED'||!Number.isInteger(detail?.absoluteWeek)||!near?.length||
                near.some(t=>t.actual<=0||t.minimum<=t.actual||
                    (t.id.startsWith('direct.')?(t.actual%1000!==0||t.minimum-t.actual>500):
                    t.id.startsWith('fractional.')?t.minimum-t.actual>250:true)||
                    entries.some(e=>e.absoluteWeek===detail.absoluteWeek&&e.id===t.id)))break;
            entries.push(...near.map(t=>({absoluteWeek:detail.absoluteWeek,id:t.id,actual:t.actual,minimum:t.minimum})));
            if(entries.length>24)break;
            const review={kind:'observed_reference_near_miss_v1',entries:structuredClone(entries)};
            const candidate=run({...compiled,contract:{...compiled.contract,provisionalNearMissReview:review}});
            if(candidate.status==='cycle_constructed_for_review')return {...candidate,
                assumptions:{...candidate.assumptions,provisionalNearMissReview:review}};
            attempts.push({review,reason:candidate.reason,detail:candidate.detail});failed=candidate;
        }
        if(attempts.length)ordinary={...ordinary,provisionalNearMissAttempts:attempts};
        // The failed roster may count a front raise and a Y-raise as
        // mutually exclusive vertical presses, despite their distinct
        // actions. Rebuild the actual candidate groups, without changing
        // any muscle credit, timing, or strength anchor.
        const finalCapacity=failed.detail?.result?.evidence?.candidateCapacity;
        const shoulderMiss=finalCapacity?.deficits.some(t=>t.id==='fractional.front_delts'&&
            t.candidates.some(c=>['front-raise','cable-front-raise'].includes(c.exerciseId)&&c.blockers.includes('EXCLUSIVE_GROUP')));
        if(shoulderMiss){
            const varied=compileAutomaticIntent(input,{distinctShoulderPatterns:true,focusedChestPhaseExperiment});
            const exact=run(varied);
            if(exact.status==='cycle_constructed_for_review')return {...exact,assumptions:{...exact.assumptions,shoulderPatternPolicy:'separate_shoulder_flexion_v1'}};
            ordinary={...ordinary,distinctShoulderAttempt:{reason:exact.reason,detail:exact.detail}};
            if(entries.length&&varied.status==='automatic_intent_compiled'){
                const review={kind:'observed_reference_near_miss_v1',entries:structuredClone(entries)};
                const candidate=run({...varied,contract:{...varied.contract,provisionalNearMissReview:review}});
                if(candidate.status==='cycle_constructed_for_review')return {...candidate,assumptions:{...candidate.assumptions,
                    shoulderPatternPolicy:'separate_shoulder_flexion_v1',provisionalNearMissReview:review}};
                ordinary={...ordinary,distinctShoulderNearMissAttempt:{reason:candidate.reason,detail:candidate.detail}};
            }
        }
    }
    // Retry a diagnosed compact-PPL shoulder deficit, including when it
    // competes for the same pull-day capacity as direct upper-back work.
    // The named split, every target, equipment restriction and authored
    // lift remains intact. Allow a small rear-delt isolation visit on
    // push day when its single pull day cannot meet the declared floor.
    if(input?.split!=='ppl'||input.days?.length!==3||ordinary.reason!=='WEEK_CONSTRUCTION_REFUSED'||
        !Array.isArray(unmet)||!unmet.length||
        unmet.some(t=>!['direct.rear_delts','fractional.rear_delts','direct.upper_back'].includes(t.id))||
        !unmet.some(t=>['direct.rear_delts','fractional.rear_delts'].includes(t.id)))return ordinary;
    const alternative=run(compileAutomaticIntent(input,{compactRearDeltFallback:true,focusedChestPhaseExperiment}));
    if(alternative.status!=='cycle_constructed_for_review')return {...ordinary,
        alternativeAttempt:{reason:alternative.reason,detail:alternative.detail}};
    return {...alternative,assumptions:{...alternative.assumptions,
        compactShoulderPlacement:'rear_delt_isolation_on_push_when_pull_floor_unresolved'}};
}

// Only callers that provide an exact pre-save approval review can opt in.
// Keep all existing successful strict/near-miss outputs unchanged.
// Builder plans (visitBalance): per-target utility opens a short visit for
// every muscle a day may train, so a wide day (Upper, Full) collected far
// more exercises than a narrow one (Push), e.g. 12 vs 5, and more than its
// session reasonably holds. Search one exercise cap shared by every day and
// week, from the session budget upward, and keep the first whole cycle that
// builds, keeps each major muscle's training days and gives up at most two
// sets of preferred direct dose per week against the uncapped cycle. A
// shared cap keeps the block's roster stable. Failing that, each day keeps
// its first-week size; otherwise the uncapped cycle stands. Deterministic,
// so replays match.
// Shares tried, highest first, when the days can't hold every minimum.
const COVERAGE_SHARES=Object.freeze([900,800,700,600,500,400,300,200]);
// The 4-set weekly floor may lower the share of the other minimums a plan
// is built at, but not to a third or less, where the week gives up its leg
// curl and pulldown (generation-balance), unless the plan without the floor
// is built that low too. Otherwise the plan is built as it was without the
// floor (assumptions.weeklyFloorUnmet).
const FLOOR_SHARE_LOWEST=400;
function planBudgetedCycle(input,options){
    const built=r=>r?.status==='cycle_constructed_for_review';
    if(input.weeklyFloor!=='on'){
        const r=planBudgetedCycleSearch(input,options);
        return built(r)&&input.weeklyFloor==='off'?{...r,assumptions:{...r.assumptions,weeklyFloorUnmet:true}}:r;
    }
    const share=r=>r.assumptions?.coverageSharePermille??1000;
    const floored=planBudgetedCycleSearch(input,options);
    if(built(floored)&&share(floored)>=FLOOR_SHARE_LOWEST)return floored;
    const off=planBudgetedCycleSearch({...input,weeklyFloor:'off'},options);
    if(!built(off))return floored;
    // Below 400 only where the plan without the floor is that low already.
    if(built(floored)&&share(floored)>=share(off))return floored;
    return {...off,assumptions:{...off.assumptions,weeklyFloorUnmet:true}};
}
function planBudgetedCycleSearch(input,options,lowest=0){
    const full=planBudgetedCycleAtShare(input,options),recorded=input.coverageSharePermille;
    if(full.status==='cycle_constructed_for_review')return recorded===undefined?full:
        {...full,assumptions:{...full.assumptions,coverageSharePermille:recorded}};
    if(full.reason!=='WEEK_CONSTRUCTION_REFUSED')return full;
    // The highest common share that builds (a binary search: a lower share
    // only ever asks for less). An edit that leaves a plan less room (a
    // longer-resting scheme on one lift) may take a lower share than the
    // plan recorded; the review shows every changed row.
    const shares=COVERAGE_SHARES.filter(n=>(recorded===undefined||n<recorded)&&n>=lowest);
    let lo=0,hi=shares.length-1,best=null;
    while(lo<=hi){
        const mid=(lo+hi)>>1,shared={...input,coverageSharePermille:shares[mid]};
        const r=planBudgetedCycleAtShare(shared,options);
        if(r.status==='cycle_constructed_for_review'){best={...r,budgetedInput:{...(r.budgetedInput??shared),coverageSharePermille:shares[mid]},
            assumptions:{...r.assumptions,coverageSharePermille:shares[mid]}};hi=mid-1;}
        else lo=mid+1;
    }
    return best??full;
}
function planBudgetedCycleAtShare(input,options){
    let reference=planStrictAutomaticCycle(input,options);
    // Three exercises a day is the Builder floor; light weeks (novice, peak)
    // on six-day splits keep the ordinary two-exercise floor instead.
    if(reference.status!=='cycle_constructed_for_review'&&reference.detail?.result?.reason==='MINIMUM_DAY_VISITS_UNRESOLVED'){
        const relaxed={...input,days:input.days.map(d=>d.minVisits===undefined?{...d,minVisits:Math.min(d.maxVisits,d.intent==='full'?3:2)}:d)};
        const second=planStrictAutomaticCycle(relaxed,options);
        if(second.status==='cycle_constructed_for_review'){input=relaxed;reference={...second,budgetedInput:relaxed};}
        else if(second.detail?.result?.reason==='MINIMUM_DAY_VISITS_UNRESOLVED'&&renewedTrainingBlock(input)){
            // A saved recipe can carry day-size floors raised for its first
            // block (light and short days). A later phase built from it (a
            // strength block after hypertrophy) may not fill them; it keeps
            // the ordinary floor instead of refusing the renewal.
            const ordinary={...input,days:relaxedFloors(input.days)},third=planStrictAutomaticCycle(ordinary,options);
            if(third.status==='cycle_constructed_for_review'){input=ordinary;reference={...third,budgetedInput:ordinary};}
        }
    }
    // A saved recipe also carries the exercise cap found for its first block.
    // A later phase (hypertrophy again after a peak) may need another
    // exercise on a capped day to reach a muscle's floor: search the cap
    // again from the session budget instead of refusing the renewal.
    if(reference.status!=='cycle_constructed_for_review'&&reference.detail?.result?.reason==='MINIMUM_DOSE_UNRESOLVED'&&
        renewedTrainingBlock(input)&&input.days.some(d=>d.maxVisits<sessionVisitBudget(d.maximumSeconds))){
        const reopened={...input,days:input.days.map(d=>({...d,maxVisits:Math.max(d.maxVisits,sessionVisitBudget(d.maximumSeconds))}))};
        const second=planStrictAutomaticCycle(reopened,options);
        if(second.status==='cycle_constructed_for_review'){input=reopened;reference={...second,budgetedInput:reopened};}
    }
    if(reference.status!=='cycle_constructed_for_review')return reference;
    return capVisits(input,reference,capped=>planStrictAutomaticCycle(capped,options))??reference;
}
// The saved-recipe fallbacks below serve a training block renewed from a
// completed one; fresh plans, recovery, peak and retained restorations
// construct as before.
const renewedTrainingBlock=input=>input.predecessorWeek!==undefined&&Array.isArray(input.phases)&&
    input.phases.every(p=>['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'].includes(p.phase)&&p.retainPreviousVisits!==true);
// Day-size floors back to the ordinary minimum (two, three on full-body days).
const relaxedFloors=days=>days.map(d=>{const fewest=Math.min(d.maxVisits,d.intent==='full'?3:2);
    return {...d,minVisits:Math.min(d.minVisits??fewest,fewest)};});
// Shared by the strict and the constrained (reviewed shortfall) planners.
// Returns the capped result with budgetedInput, or null to keep reference.
// A compact roster is a preference. When a week already fits in
// nine lifts per session, do not turn a met direct target into a deficit
// just to reduce the busiest day. Compare against the original targets.
export function keepsCompactDose(before,after){
    const peak=Math.max(...before.audit.days.map(d=>d.visits));
    if(peak!==9||Math.max(...after.audit.days.map(d=>d.visits))>=peak)return true;
    const doses=new Map(after.audit.ledgers.map(t=>[t.id,t.actual]));
    return before.audit.ledgers.every(t=>{
        if(!t.id.startsWith('direct.'))return true;
        const target=Math.max(Math.ceil((t.min??0)/1000),Math.round(t.preferred/1000))*1000;
        return t.actual<target||(doses.get(t.id)??0)>=target;
    });
}
function capVisits(input,reference,plan,{reviewed=false}={}){
    const weeks=reference.proposal.weeks;
    const busiest=Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.visits)));
    const shortfall=r=>r.proposal.weeks.reduce((n,w)=>n+w.audit.ledgers.filter(t=>t.id.startsWith('direct.'))
        .reduce((m,t)=>m+Math.max(0,t.preferred-t.actual),0),0);
    // Every muscle's weekly target, direct and fractional (focus climbs
    // included): what a day's spare minutes may still serve.
    // Measured against one plan's targets (by), so two plans compare fairly.
    const underTarget=(r,by=r)=>r.proposal.weeks.reduce((n,w,i)=>{const actual=new Map(w.audit.ledgers.map(t=>[t.id,t.actual]));
        return n+(by.proposal.weeks[i]??w).audit.ledgers.filter(t=>/^(direct|fractional)\./.test(t.id))
            .reduce((m,t)=>m+Math.max(0,t.preferred-(actual.get(t.id)??0)),0);},0);
    // A reviewed shortfall plan already lists every floor it misses and the
    // floors (two sets per muscle) still hold under the cap, so only the
    // strict plan bounds the preferred dose the cap may give up.
    const allowed=reviewed?Infinity:shortfall(reference)+VISIT_BUDGET_DOSE_ALLOWANCE*weeks.length;
    // A tighter cap must not cut how many days a major muscle is trained:
    // without this, priority accessories displaced the second back exposure
    // on Upper. Counted from exercises with at least half catalog credit
    // (a squat trains the glutes, a row the rear delts).
    const defs=new Map(input.catalog.map(e=>[e.id,e]));
    // The day cover counts arms by their own sets, as the program audit counts them: a row
    // or a press is not a biceps or triceps day (Dec 27 sweep: full body
    // three days gave biceps one direct day a week; Haiden, Dec 24: low
    // direct arm work should not be able to happen).
    const ARMS=['biceps','triceps'];
    const trains=(e,m)=>(defs.get(e.exerciseId)?.muscles?.[m]?.credit??0)>=(ARMS.includes(m)?1:0.5);
    const frequency=w=>Object.fromEntries(MAJOR_MUSCLES.map(m=>[m,w.sessions.filter(s=>s.exercises.some(e=>
        (defs.get(e.exerciseId)?.muscles?.[m]?.credit??0)>=0.5)).length]));
    const armDays=w=>Object.fromEntries(MAJOR_MUSCLES.map(m=>[m,w.sessions.filter(s=>s.exercises.some(e=>trains(e,m))).length]));
    const reach=weeks.map(frequency),armReach=armDays(weeks[0]);
    // Only days whose split intent trains the muscle count (calves on Push
    // and Pull in a three-day PPL are spill, not the split's frequency).
    const intended=Object.fromEntries(MAJOR_MUSCLES.map(m=>[m,input.days.filter(d=>(INTENT[dayIntent(input,d)]??[]).includes(m)).length]));
    const keepsFrequency=r=>r.proposal.weeks.every((w,i)=>{const f=frequency(w);return MAJOR_MUSCLES.every(m=>f[m]>=Math.min(2,reach[i][m],intended[m]));});
    // Each day keeps the major muscles that need it for that frequency: a
    // priority in the allocator, not a bound (the check above decides).
    // A day also covers a muscle its split intends for it (triceps on Upper
    // and Push) when the reference week reached it fewer than twice.
    const dayIntents=new Map(input.days.map(d=>[d.id,INTENT[dayIntent(input,d)]??[]]));
    const cover=new Map(weeks[0].sessions.map(s=>[s.dayId,MAJOR_MUSCLES.filter(m=>armReach[m]<=2&&intended[m]>=2&&
        (s.exercises.some(e=>trains(e,m))||
            armReach[m]<2&&dayIntents.get(s.dayId)?.includes(m)))]));
    // Small upper focus muscles a lower day may carry (lowerDayArms).
    const building={phase:(input.phases??[]).some(q=>PRODUCTIVE.includes(q.phase))?'hypertrophy_accumulation':'peak'};
    const covered=days=>days.map(d=>{const arms=[...lowerDayArms(input,building,input.days,input.days.find(x=>x.id===d.id)??d)];
        return cover.get(d.id)?.length||arms.length?{...d,coverMuscles:[...(cover.get(d.id)??[]),...arms]}:d;});
    // Each day held at its first-week exercise count, when a later week adds one.
    const hold=(base,ws)=>{const first=new Map(ws[0].audit.days.map(d=>[d.dayId,d.visits]));
        return ws.some(w=>w.audit.days.some(d=>d.visits>first.get(d.dayId)))?
            {...base,days:covered(base.days.map(d=>({...d,maxVisits:Math.min(d.maxVisits,Math.max(d.minVisits??0,first.get(d.id)??d.maxVisits))})))}:null;};
    const accept=r=>r.status==='cycle_constructed_for_review'&&r.proposal.weeks.length===weeks.length&&shortfall(r)<=allowed&&keepsFrequency(r)&&
        weeks.every((w,i)=>keepsCompactDose(w,r.proposal.weeks[i]));
    // Light days: a cap trims the busiest day, but a day the allocator left
    // with three exercises beside two of seven (torso/limbs) stays light.
    // Raise each light day toward two below the busiest, highest first,
    // while the dose and frequency checks above still hold.
    const counts=r=>r.proposal.weeks.map(w=>w.audit.days.map(d=>d.visits));
    const spread=r=>Math.max(...counts(r).map(c=>Math.max(...c)-Math.min(...c)));
    const original=new Map(input.days.map(d=>[d.id,d.maxVisits]));
    const evenOut=(base,result,assumption)=>{
        const first=result.proposal.weeks[0].audit.days,top=Math.max(...first.map(d=>d.visits)),low=Math.min(...first.map(d=>d.visits));
        for(let floor=top-2;floor>low;floor--){
            const raise=new Set(first.filter(d=>d.visits<floor&&(original.get(d.dayId)??0)>=floor).map(d=>d.dayId));
            if(!raise.size)continue;
            const raised={...base,days:base.days.map(d=>raise.has(d.id)?{...d,minVisits:Math.max(d.minVisits??0,floor),maxVisits:Math.max(d.maxVisits,floor)}:d)};
            const trial=plan(raised);
            if(accept(trial)&&spread(trial)<spread(result))return {...trial,budgetedInput:raised,assumptions:{...trial.assumptions,sessionExerciseCap:{...assumption,lightDayFloor:floor}}};
        }
        return {...result,budgetedInput:base,assumptions:{...result.assumptions,sessionExerciseCap:assumption}};
    };
    // Short days: a day that ends well inside its session (Push at 34 of
    // 60 minutes with one press) takes one more exercise, a second compound
    // where it has one, while the day stays inside its exercise budget and
    // the week passes the same dose, frequency and time checks.
    const fill=r=>{
        const first=r.proposal.weeks[0].audit.days;
        const compounds=new Map(r.proposal.weeks[0].sessions.map(s=>[s.dayId,s.exercises.filter(e=>defs.get(e.exerciseId)?.flags?.compound).length]));
        const short=first.filter(d=>{const day=r.budgetedInput.days.find(x=>x.id===d.dayId);
            return day&&!['arms','core_day','shoulders_arms','shoulders'].includes(day.intent)&&d.seconds<0.75*day.maximumSeconds&&
                d.visits+1<=Math.min(sessionVisitBudget(day.maximumSeconds),original.get(d.dayId)??0);});
        if(!short.length)return r;
        const raised=ids=>({...r.budgetedInput,days:r.budgetedInput.days.map(d=>{const f=ids.find(x=>x.dayId===d.id);
            return f?{...d,minVisits:Math.max(d.minVisits??0,f.visits+1),maxVisits:Math.max(d.maxVisits,f.visits+1),...((compounds.get(f.dayId)??0)<2?{minCompoundVisits:2}:{})}:d;})});
        // Stop at target (Haiden, Dec 27 2026): a day takes one more exercise
        // only when it brings a muscle closer to its weekly target, never
        // just because the session has minutes left.
        const tryRaise=ids=>{const inp=raised(ids),t=plan(inp);return accept(t)&&spread(t)<=Math.max(2,spread(r))&&underTarget(t)<underTarget(r,t)?{...t,budgetedInput:inp,
            assumptions:{...t.assumptions,sessionExerciseCap:{...r.assumptions.sessionExerciseCap,filledShortDays:ids.map(x=>x.dayId)}}}:null;};
        let best=tryRaise(short);
        // One day at a time, the shortest first: a muscle short of target
        // takes its extra exercise on the lightest day, not the first in
        // the week (Dec 30: a delts-and-biceps ULPPL put hip thrusts on
        // Lower at 52 minutes and left Legs at 10 sets and 27 minutes).
        if(!best){let cur=r,done=[];for(const d of [...short].sort((a,b)=>a.seconds-b.seconds||a.visits-b.visits)){const t=tryRaise([...done,d]);if(t){cur=t;done.push(d);}}best=done.length?cur:null;}
        return best??r;
    };
    // Session range: the Builder's session choices are ranges (40 = 20-40,
    // 60 = 40-60, 90 = 60-90, 120 = 90-120, 150 = 120-150 minutes). A day
    // below the range's lower bound keeps adding useful work there (see
    // construct-week), within every maximum; a week that cannot pass the
    // same checks keeps its shorter days.
    const ranged=r=>{
        // A minimalist athlete asked for the least effective dose, not a full session.
        if(input.athlete?.volumeApproach==='minimalist')return r;
        const floored=ids=>({...r.budgetedInput,days:r.budgetedInput.days.map(d=>ids.includes(d.id)?{...d,minimumSeconds:sessionRangeFloor(d.maximumSeconds)}:d)});
        const ids=r.budgetedInput.days.filter(d=>sessionRangeFloor(d.maximumSeconds)>0).map(d=>d.id);
        if(!ids.length)return r;
        const fits=accept;
        let inp=floored(ids),t=plan(inp);
        // Where filling every day at once costs a muscle a training day
        // later in the block, fill the days one at a time and keep each
        // that still passes.
        if(!fits(t)){
            const done=[];t=null;
            for(const id of ids){const next=floored([...done,id]),u=plan(next);if(fits(u)){done.push(id);inp=next;t=u;}}
            if(!t)return r;
        }
        // A day still below its range only for want of exercises (the
        // shared cap) may open one more, up to its own budget, while the
        // days stay within two exercises of each other.
        let cur=inp;
        for(let step=0;step<3;step++){
            const first=t.proposal.weeks[0].audit.days;
            const low=first.filter(d=>{const day=cur.days.find(x=>x.id===d.dayId);return d.seconds<day.minimumSeconds&&d.visits>=day.maxVisits&&
                day.maxVisits<Math.min(sessionVisitBudget(day.maximumSeconds),original.get(d.dayId)??0);}).map(d=>d.dayId);
            if(!low.length)break;
            const next={...cur,days:cur.days.map(d=>low.includes(d.id)?{...d,maxVisits:d.maxVisits+1}:d)};
            const u=plan(next);
            if(!accept(u)||spread(u)>Math.max(2,spread(t))||underTarget(u)>=underTarget(t,u))break;
            cur=next;t=u;
        }
        return {...t,budgetedInput:cur,assumptions:{...t.assumptions,sessionExerciseCap:{...r.assumptions.sessionExerciseCap,sessionRangeFloor:true}}};
    };
    const budget=Math.max(...input.days.map(d=>sessionVisitBudget(d.maximumSeconds)));
    // Start from the average day, not the session budget: a 90-minute PHUL
    // fitted 10 exercises on one day and 5 on another inside a budget of 10.
    const mean=weeks[0].audit.days.reduce((n,d)=>n+d.visits,0)/weeks[0].audit.days.length;
    for(let cap=Math.max(3,Math.min(budget,Math.ceil(mean)));cap<busiest;cap++){
        const capped={...input,days:covered(input.days.map(d=>({...d,maxVisits:Math.min(d.maxVisits,Math.max(d.minVisits??0,cap))})))};
        const trial=plan(capped);
        if(!accept(trial))continue;
        // A day below the cap could still add an exercise late in the block.
        const held=hold(capped,trial.proposal.weeks),settled=held&&plan(held);
        if(settled&&accept(settled))return ranged(fill(evenOut(held,settled,{cap,budget,uncappedBusiestDay:busiest,heldToFirstWeek:true})));
        return ranged(fill(evenOut(capped,trial,{cap,budget,uncappedBusiestDay:busiest})));
    }
    // No shared cap holds the dose: keep each day at its first-week roster
    // size, so later weeks add sets rather than new exercises.
    const held=hold(input,weeks);
    if(held){
        const trial=plan(held);
        if(accept(trial))return ranged(fill(evenOut(held,trial,{perDay:Object.fromEntries(held.days.map(d=>[d.id,d.maxVisits])),budget,uncappedBusiestDay:busiest})));
    }
    // No cap or hold applies: the reference may still leave a light day.
    const even=ranged(fill(evenOut(input,reference,{budget,uncappedBusiestDay:busiest})));
    const cap=even.assumptions.sessionExerciseCap;
    return cap.lightDayFloor||cap.filledShortDays||cap.sessionRangeFloor?even:null;
}
// Builder plans: the reviewed shortfall plan spread two-set visits over
// every muscle (12 exercises in an hour); it takes the same shared cap.
function reviewBudgeted(input,focusedChestPhaseExperiment){
    let frontRaiseFallback=false,compoundTwoSets=false;
    const review=inp=>reviewConstrainedSession(compileAutomaticIntent(inp,{focusedChestPhaseExperiment,frontRaiseFallback,compoundTwoSets}),inp);
    let candidate=review(input);
    // A short upper day may hold no press: then a front-raise isolation may
    // cover the front-delt floor, as it can in the original construction.
    if(candidate.status!=='cycle_constructed_for_review'&&
        candidate.detail?.result?.evidence?.unmet?.some(t=>t.id.endsWith('.front_delts'))){
        frontRaiseFallback=true;
        const second=review(input);
        if(second.status==='cycle_constructed_for_review')candidate=second;else frontRaiseFallback=false;
    }
    if(candidate.status!=='cycle_constructed_for_review'&&candidate.detail?.result?.reason==='MINIMUM_DAY_VISITS_UNRESOLVED'){
        const relaxed={...input,days:input.days.map(d=>d.minVisits===undefined?{...d,minVisits:Math.min(d.maxVisits,d.intent==='full'?3:2)}:d)};
        const second=review(relaxed);
        if(second.status==='cycle_constructed_for_review'){input=relaxed;candidate=second;}
        else if(second.detail?.result?.reason==='MINIMUM_DAY_VISITS_UNRESOLVED'&&renewedTrainingBlock(input)){
            const ordinary={...input,days:relaxedFloors(input.days)},third=review(ordinary);
            if(third.status==='cycle_constructed_for_review'){input=ordinary;candidate=third;}
        }
    }
    // A short session that still cannot hold every floor: automatic
    // compounds may open with two working sets, as in the original
    // construction, so the day keeps its compound and the week its floors.
    if(candidate.status!=='cycle_constructed_for_review'&&candidate.detail?.result?.reason==='MINIMUM_DOSE_UNRESOLVED'){
        compoundTwoSets=true;
        for(const fr of [frontRaiseFallback,true]){
            frontRaiseFallback=fr;const second=review(input);
            if(second.status==='cycle_constructed_for_review'){candidate=second;break;}
        }
        if(candidate.status!=='cycle_constructed_for_review'){compoundTwoSets=false;frontRaiseFallback=false;}
    }
    if(candidate.status!=='cycle_constructed_for_review')return candidate;
    const capped=capVisits(input,candidate,review,{reviewed:true});
    if(!capped)return candidate;
    delete capped.budgetedInput;
    return capped;
}
// Builder plans cap each muscle at ten fractional sets in one session:
// per-session dose shows diminishing and then no added growth past about
// 6-10 hard sets (Remmert et al. 2025; Pelland et al. 2024 fractional
// counting), so more weekly sets go on another day. Back is lats plus upper
// back and carries no single cap. Program audit DAY_MUSCLE_OVERLOAD.
export const SESSION_CAP_MUSCLES=Object.freeze(['chest','quads','hamstrings','glutes','side_delts','rear_delts','biceps','triceps','calves','traps']);
const SESSION_CAP_MILLISETS=10000;
// Each Builder day also holds its main patterns, at least two working sets
// of each (a press on a push day, a row and a pulldown on a pull day, a squat
// and a hamstring lift on a leg day), where the gym has a lift for it.
const DAY_PATTERN_NEEDS={push:['horizontal_press'],chest:['horizontal_press'],shoulders:['vertical_press'],pull:['row','compound_vertical_pull'],back_day:['row','compound_vertical_pull'],
    upper:['horizontal_press','pull'],torso:['horizontal_press','pull'],chest_back:['horizontal_press','pull'],
    legs:['squat_or_press','hamstring'],lower:['squat_or_press','hamstring'],limbs:['squat_or_press','hamstring'],full:['press','pull','lower']};
const FULL_PEAK_SPLITS=Object.freeze(['upper_lower','ppl','ulppl','pplul','hybrid','phul','phat','bro','arnold','ppla','ula','torso_limbs','custom','full_body']);
// Splits whose peak turns full body (a full-body split already is).
const SPLIT_PEAK_SPLITS=Object.freeze(FULL_PEAK_SPLITS.filter(s=>s!=='full_body'));
function builderFullBodyPeak(input,p){
    if(input.visitBalance!=='session_budget_v1'||p.phase!=='peak'||!SPLIT_PEAK_SPLITS.includes(input.split)||
        !Array.isArray(input.days)||input.days.length<4||!Array.isArray(p.anchors)||
        !p.anchors.some(a=>(a?.role??'primary_strength')==='primary_strength'&&a.percentage===undefined)||
        p.anchors.some(a=>a?.percentage!==undefined))return null;
    const lifted=new Set(p.anchors.map(a=>a.dayId));
    return input.days.map(d=>{const cap=Math.min(d.maxVisits,lifted.has(d.id)?3:2);
        const {coverMuscles,...rest}=d;
        return {...rest,intent:'full',maxVisits:cap,...(d.minVisits!==undefined?{minVisits:Math.min(d.minVisits,cap)}:{})};});
}
function builderSessionWindows(input,{peak=false,phase=null,anchors=[]}={}){
    if(input.visitBalance!=='session_budget_v1')return undefined;
    const excluded=new Set(input.excludedExerciseIds??[]);
    const caps=input.days.flatMap(d=>SESSION_CAP_MUSCLES.map(muscle=>({id:'session-'+d.id+'-'+muscle,kind:'fractional',muscle,
        dayIds:[d.id],maximumMilliSets:SESSION_CAP_MILLISETS})));
    // Four or more full-body days already press, pull and squat or hinge
    // twice a week or more; each day then needs a lower lift and an upper one.
    const fullDays=input.days.filter(d=>d.intent==='full').length;
    // In a building block, an Upper day in a week that also has a Pull day
    // holds a row and a pulldown, so the week pulls vertically twice (Haiden,
    // Dec 29: a lat pulldown on Upper and another on Pull in his ULPPL, as in
    // Nippard's). A strength block keeps the Pull day's pulldown only, so the
    // Upper day beside its main-lift back-offs stays in line with the others.
    // Only on a day of 75 minutes or more, room for eight lifts: a shorter
    // Upper day keeps its press and its pull, and the Pull day its pulldown.
    // And only beside one main lift: an Upper day that opens with a bench
    // press and an overhead press has no room for a second compound pull
    // without pushing its arms and calves out (Dec 30: Upper at 26 sets and
    // Lower at 13 in a chest, biceps and triceps focus ULPPL).
    const mainLifts=d=>(anchors??[]).filter(a=>a?.dayId===d.id&&(a.role??'primary_strength')==='primary_strength').length;
    const pullDay=['hypertrophy_accumulation','mixed_accumulation','foundation'].includes(phase)&&input.days.some(d=>d.intent==='pull');
    const needs=d=>peak?[]:d.intent==='full'&&fullDays>=4?['upper','lower']:
        d.intent==='upper'&&pullDay&&sessionVisitBudget(d.maximumSeconds)>=8&&mainLifts(d)<=1?['horizontal_press','row','compound_vertical_pull']:DAY_PATTERN_NEEDS[d.intent]??[];
    const patterns=input.days.flatMap(d=>needs(d).filter(name=>input.catalog.some(ex=>DAY_PATTERN_CREDITS[name](ex)&&
        catalogExerciseEligible(ex,new Set(d.equipmentOverride??input.equipment),input.allowBodyweight,excluded)))
        .map(name=>({id:'pattern-'+d.id+'-'+name,kind:'daypattern',muscle:name,dayIds:[d.id],minimumMilliSets:2000,maximumMilliSets:600000})));
    return [...caps,...patterns];
}
const MAJOR_MUSCLES=Object.freeze(['chest','back','quads','hamstrings','glutes','side_delts','rear_delts','biceps','triceps','calves']);
const WEEKLY_FLOOR=4000;
// The ledgers that the Plan's "Sets by muscle" rows read: Back as its lats and
// upper back regions. A muscle the athlete set to Maintain keeps that choice.
function weeklyFloorIds(athlete){
    const normal=m=>(priorities[athlete?.musclePriorities?.[m]??'normal']?.[1]??2)>=2;
    return MAJOR_MUSCLES.filter(normal).flatMap(m=>m==='back'?['region.lats','region.upper_back']:['fractional.'+m]);
}

// Preferred direct dose (1000 = one set) per week the exercise cap may give
// up: two sets of a 60-70 set week.
const VISIT_BUDGET_DOSE_ALLOWANCE=2000;
// Fields that replay a saved plan's weeks rather than build afresh.
const REPLAY_FIELDS=Object.freeze(['lockedWeeks','retentionWeeks','swapRetentionWeeks']);
// Builder session lengths, in minutes: a plan at one length is compared with
// the plan at the length below it.
const SESSION_STEPS=Object.freeze([30,45,60,75,90,120,150,180]);
function shorterSession(input,options){
    if(input?.visitBalance!=='session_budget_v1'||options.personalPhaseSource||!Array.isArray(input.days)||!input.days.length)return null;
    const seconds=input.days[0]?.maximumSeconds;
    if(!Number.isInteger(seconds)||input.days.some(d=>d?.maximumSeconds!==seconds))return null;
    const below=SESSION_STEPS.filter(m=>m*60<seconds).pop();
    if(!below)return null;
    return x=>({...x,days:x.days.map(d=>({...d,maximumSeconds:below*60}))});
}
// The visit a week could not fit, from the construction's evidence.
function visitConflict(r){
    const seen=new Set(),walk=x=>{if(!x||typeof x!=='object'||seen.has(x))return null;seen.add(x);
        if(x.reason==='REQUIRED_VISIT_CONFLICT'&&x.evidence?.conflict)return x.evidence.conflict;
        for(const v of Object.values(x)){const f=walk(v);if(f)return f;}return null;};
    return walk(r);
}
// Only ordinary elevation variants have an unambiguous direction here.
// Incline, face and explosive shrugs remain eligible but get no bonus.
const elevation=new Set(['bb-shrug','db-shrug','cable-shrug','smith-shrug','machine-shrug','behind-shrug','trap-bar-shrug']);
const shrugKind=id=>id==='kelso-shrug'?'retraction':elevation.has(id)?'elevation':null;
export function reviewTrapAllocation(reference,candidate,emphasis){
    const reject=reason=>({accepted:false,reason});
    if(!['elevation','retraction'].includes(emphasis)||reference?.status!=='cycle_constructed_for_review'||
        candidate?.status!=='cycle_constructed_for_review')return reject('UNRESOLVED');
    const old=reference.proposal.weeks,next=candidate.proposal.weeks;
    if(old.length!==next.length)return reject('WEEKS_CHANGED');
    let gain=0;
    for(const [i,w] of old.entries()){
        const v=next[i];
        if(v.phase!==w.phase||v.blockId!==w.blockId||v.audit?.status!=='pass'||w.audit?.status!=='pass'||
            w.sessions.length!==v.sessions.length)return reject('AUDIT_OR_PHASE_CHANGED');
        let delta=0,total=0;
        for(const [j,s] of w.sessions.entries()){
            const day=v.sessions[j];
            if(s.dayId!==day.dayId||s.exercises.length!==day.exercises.length)return reject('SCHEDULE_CHANGED');
            const rows=new Map(day.exercises.map(e=>[e.slotId,e]));
            for(const e of s.exercises){
                const row=rows.get(e.slotId);
                if(!row||row.exerciseId!==e.exerciseId)return reject('ROSTER_CHANGED');
                const diff=row.sets-e.sets,kind=shrugKind(e.exerciseId);
                if(!kind&&diff)return reject('OTHER_WORK_CHANGED');
                total+=diff;
                if(kind===emphasis)delta+=diff;
            }
        }
        if(total!==0||delta<0)return reject('WEEKLY_DOSE_CHANGED');
        gain+=delta;
    }
    return gain>0?{accepted:true,gain}:reject('NO_GAIN');
}
// Biceps and brachialis curls (Haiden, Dec 28 2026: "Yes, add the check"):
// a Builder week with five or more direct curl sets should hold both a
// biceps curl and a brachialis curl (hammer, reverse, neutral grip) where
// the gym and bans allow. The plan is built as before; where a week holds
// one kind only, it is built again with brachialis curls first on every
// second biceps day (else the first, third...), and kept only if no muscle
// in any week leaves its range, falls further below it or gives up more than
// a set, and no audit rule
// it passed now fails ("Nothing should be looked at independently", Dec 24).
// Decided on every construction of the recipe, so a replay decides alike.
const CURL_MIX_SETS=5;
export function oneKindCurlWeeks(result,catalog){
    if(result?.status!=='cycle_constructed_for_review')return 0;
    const byId=new Map(catalog.map(e=>[e.id,e]));
    return result.proposal.weeks.filter(w=>{
        const curls=(w.sessions??[]).flatMap(s=>s.exercises).map(e=>[byId.get(e.exerciseId),e.sets]).filter(([ex])=>ex&&isCurl(ex));
        const all=curls.reduce((n,[,k])=>n+k,0),brach=curls.filter(([ex])=>brachialisCurl(ex)).reduce((n,[,k])=>n+k,0);
        return all>=CURL_MIX_SETS&&(brach===0||brach===all);
    }).length;
}
const SHOULDER_HEADS=['front_delts','side_delts','rear_delts'];
// On the plan's own budget (exercise cap, coverage share), so a try costs
// one construction; the review decides against the plan without it.
function withCurlMix(input,reference,focusedChestPhaseExperiment){
    // Only recipes made with the mix ('review', new Builder plans): a program
    // saved before it replays exactly as it was built.
    if(input.curlMix!=='review'||reference?.status!=='cycle_constructed_for_review'||!oneKindCurlWeeks(reference,input.catalog))return reference;
    const tried=[];
    // Which kind the weeks lack: brachialis curls (the usual case) or
    // supinated curls (every curl a hammer or reverse curl).
    const byId=new Map(input.catalog.map(e=>[e.id,e]));
    const hammersOnly=reference.proposal.weeks.some(w=>{
        const curls=(w.sessions??[]).flatMap(s=>s.exercises).map(e=>byId.get(e.exerciseId)).filter(ex=>ex&&isCurl(ex));
        return curls.length&&curls.every(ex=>brachialisCurl(ex));
    });
    // A turn to supinated curls asks two more direct forearm sets of the
    // block, so a wrist curl set keeps forearms at target (Haiden, Dec 30:
    // "Add the wrist curl set"); compileAutomaticIntent reads the turn.
    for(const turn of hammersOnly?['supinated','supinated_first']:[true,'first']){
        const candidate=planStrictAutomaticCycle({...input,curlMix:turn},{focusedChestPhaseExperiment});
        const review=reviewCurlMix(reference,candidate,input);
        if(review.accepted){delete candidate.budgetedInput;
            return {...candidate,assumptions:{...candidate.assumptions,curlMix:{accepted:true,turn,weeks:review.weeks}}};}
        tried.push(review.reason);
    }
    return {...reference,assumptions:{...reference.assumptions,curlMix:{accepted:false,reasons:tried}}};
}
export function reviewCurlMix(reference,candidate,input){
    const reject=reason=>({accepted:false,reason});
    if(reference?.status!=='cycle_constructed_for_review'||candidate?.status!=='cycle_constructed_for_review')return reject('UNRESOLVED');
    const old=reference.proposal.weeks,next=candidate.proposal.weeks;
    if(old.length!==next.length)return reject('WEEKS_CHANGED');
    const before=oneKindCurlWeeks(reference,input.catalog),after=oneKindCurlWeeks(candidate,input.catalog);
    if(after>=before)return reject('NO_GAIN');
    const lost=losesWork(reference,candidate,input);
    return lost?reject(lost):{accepted:true,weeks:before-after};
}
// Obliques or serratus as a focus (Haiden, Dec 30): a lift of its own, in the
// core work the focus already gives, with a crunch still in the week. First on
// one of the days that hold core work already, which moves nothing else; then
// as a second core lift on a day. A week with room for one core lift gives it
// to the focus. Kept only where no other muscle loses work for it, otherwise
// the plan stands as it was. Tried on the plan's own budget (withOwnLift in
// buildAutomaticCycle, one construction a try), then around the whole search,
// for the plans the other fallbacks build.
const BUILDING=['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','foundation'];
function withOwnLift(input,reference,build,{last=false}={}){
    const parts=ownLiftParts(input?.athlete?.musclePriorities);
    if(!parts.length||input.ownLift!==undefined||reference?.status!=='cycle_constructed_for_review')return reference;
    const byId=new Map(input.catalog.map(e=>[e.id,e])),all=['abs',...parts];
    const isCore=ex=>ex?.movementFamily==='core'&&ex.muscles.core?.credit===1;
    const lifts=(w,test)=>w.sessions.flatMap(s=>s.exercises.filter(e=>test(byId.get(e.exerciseId))).map(e=>({dayId:s.dayId,sets:e.sets})));
    // Peak and lighter weeks may drop core work altogether.
    const weeks=reference.proposal.weeks.map((w,i)=>({i,core:lifts(w,isCore)})).filter(x=>x.core.length&&BUILDING.includes(reference.proposal.weeks[x.i].phase));
    const held=(r,want)=>weeks.every(({i})=>{const w=r.proposal.weeks[i];return w&&want.every(k=>lifts(w,ex=>partLift(ex,k)).length>0);});
    // A part before the crunch, where a plan can't hold them all.
    const holds=r=>2*parts.filter(k=>held(r,[k])).length+(held(r,['abs'])?1:0),every=2*parts.length+1;
    // The whole search again only for a plan with no part's lift at all: a chop
    // already works both of them.
    if(!weeks.length||holds(reference)>=(last?2:every))return reference;
    const total=new Map();for(const {core} of weeks)for(const l of core)total.set(l.dayId,(total.get(l.dayId)??0)+l.sets);
    // The part takes the day with the most core sets: the extra ones are its.
    const days=[...total].sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1)).map(([id])=>id),give=ids=>({days:Object.fromEntries(parts.map((k,i)=>[ids[i],k]))});
    const more=ids=>input.days.map(d=>ids(d)?{...d,maxVisits:Math.max(d.maxVisits,Math.min(d.maxVisits+1,sessionVisitBudget(d.maximumSeconds)))}:d);
    const shared=days.slice(0,2).map(id=>({days:{[id]:[...(days.length>1?[]:['abs']),...parts]}}));
    const tries=[...(days.length>=all.length?[give(days),give([...days].reverse())]:[]).map(ownLift=>({ownLift})),
        ...shared.map(ownLift=>({ownLift,days:more(d=>Object.hasOwn(ownLift.days,d.id))})),{ownLift:true},
        ...(last?[]:[{ownLift:true,days:more(d=>days.includes(d.id))},{ownLift:true,days:more(()=>true)}]),
        ...(last?[{ownLift:{days:{},rest:parts[0]}}]:[])];
    const share=last?reference.assumptions?.coverageSharePermille:input.coverageSharePermille;
    let best=null,most=holds(reference);const seen=new Set();
    for(const x of tries){
        // Without a crunch only when nothing better was found.
        if(best&&x.ownLift.rest)break;
        const key=JSON.stringify(x);if(seen.has(key))continue;seen.add(key);
        // The same share of every dose as the plan it is measured against: the
        // saved recipe keeps that share, and has to build this plan again.
        const candidate=build({...input,...(share!==undefined?{coverageSharePermille:share}:{}),...x});
        if(candidate?.status!=='cycle_constructed_for_review'||last&&candidate.assumptions?.coverageSharePermille!==share)continue;
        const n=holds(candidate);
        if(n<=most||losesWork(reference,candidate,input))continue;
        delete candidate.budgetedInput;
        best={...candidate,assumptions:{...reference.assumptions,...candidate.assumptions,ownLift:{parts,all:n===every}}};most=n;
        if(n===every)break;
    }
    return best??reference;
}
// Why the candidate week is a worse one than the reference, or null.
function losesWork(reference,candidate,input){
    const reject=reason=>reason,old=reference.proposal.weeks,next=candidate.proposal.weeks;
    if(old.length!==next.length)return reject('WEEKS_CHANGED');
    const prefs={experience:input.athlete?.experience,volumeApproach:input.athlete?.volumeApproach,musclePriorities:input.athlete?.musclePriorities??{}};
    const r1=x=>Math.round(x*10)/10;
    // Every other rule of the program audit too (a muscle trained once a
    // week, a missing pattern): nothing it passed may now fail.
    const broken=r=>new Set(auditProgram({weeks:r.proposal.weeks,preferences:prefs},input.catalog).violations
        .map(v=>JSON.stringify([v.rule,v.week??null,v.muscle??null,v.dayId??null,v.pattern??null])));
    const had=broken(reference),fresh=[...broken(candidate)].filter(v=>!had.has(v));
    if(fresh.length)return reject('AUDIT:'+JSON.parse(fresh[0]).filter(x=>x!==null).join(':'));
    for(const [i,w] of old.entries()){
        const v=next[i];
        if(v.phase!==w.phase||v.blockId!==w.blockId)return reject('PHASE_CHANGED');
        if(w.audit?.status==='pass'&&v.audit?.status!=='pass')return reject('AUDIT_CHANGED');
        const a=weekDose(w,input.catalog),b=weekDose(v,input.catalog);
        const rows=AUDIT_MUSCLES.map(m=>[m,a[m]?.sets??0,b[m]?.sets??0,muscleRange(prefs,w.phase,m)]);
        // Shoulders as the review shows them: the three heads together.
        const heads=rows.filter(([m])=>SHOULDER_HEADS.includes(m)),ranged=heads.filter(([,,,r])=>r);
        if(ranged.length)rows.push(['shoulders',r1(heads.reduce((n,x)=>n+x[1],0)),r1(heads.reduce((n,x)=>n+x[2],0)),
            {min:r1(ranged.reduce((n,x)=>n+x[3].min,0)),max:r1(ranged.reduce((n,x)=>n+x[3].max,0))}]);
        for(const [m,was,now,range] of rows){
            // A different curl, not less work: no muscle gives up more than
            // a set a week (a biceps focus lost 4 peak sets otherwise).
            // Forearms may give up two sets where they stay at their weekly
            // target (Haiden, Dec 30: "Allow 2 sets"): every hammer curl also
            // trains them, so a turn of curls changes them most.
            const allowed=m==='forearms'&&range&&now>=(range.target??range.min)-.01?2.01:1.01;
            if(now<was-allowed)return reject('DROPPED:'+m+':'+w.week);
            if(!range)continue;
            if(was>=range.min-.01&&now<range.min-.01)return reject('BELOW_RANGE:'+m+':'+w.week);
            if(was<range.min-.01&&now<was-.01)return reject('FURTHER_BELOW:'+m+':'+w.week);
            if(was<=range.max+.01&&now>range.max+.01)return reject('ABOVE_RANGE:'+m+':'+w.week);
        }
    }
    return null;
}
// Last resort, after every other construction and fallback here has
// refused: a day short of its minimum visits only because every floor and
// preferred dose is already met (the second week of a peak taper on a core
// and hips day) may take a visit for the day itself. Every ceiling, time and
// barbell bound and the audit are unchanged, and a plan that builds without
// it is never rebuilt (Glute Focus five days on a strength cycle, Dec 29).
const dayVisitsShort=r=>JSON.stringify(r?.detail??null).includes('"MINIMUM_DAY_VISITS_UNRESOLVED"');
// The curl mix is reviewed against the plan before the priority passes
// repair it, so a mix can keep a focus muscle a set short that those passes
// would fill without it (a 65-minute upper/lower chest focus at 8 against 9
// sets). Keep the mix only if the finished plan passes its audit too.
function finishedPlanFails(input,result){
    if(result?.status!=='cycle_constructed_for_review')return true;
    const preferences={...input.athlete,split:input.split,equipment:input.equipment,
        excludedExerciseIds:input.excludedExerciseIds,allowBodyweight:input.allowBodyweight,
        ...(input.gripPause?{gripPause:input.gripPause}:{})};
    const limits=input.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds}));
    return auditProgram({...result.proposal,preferences},input.catalog,{limits}).violations.length>0;
}
function planWithDayFloor(input,options){
    let result=planAutomaticCycleSearch(input,options);
    if(input?.curlMix==='review'&&result?.assumptions?.curlMix?.accepted&&finishedPlanFails(input,result)){
        const plain=planAutomaticCycleSearch({...input,curlMix:undefined},options);
        if(!finishedPlanFails(input,plain))
            result={...plain,assumptions:{...plain.assumptions,curlMix:{accepted:false,reasons:['FINISHED_PLAN_AUDIT']}}};
    }
    if(result?.status==='cycle_constructed_for_review'||!dayVisitsShort(result))return result;
    const floor=withVisitFloor(()=>planAutomaticCycleSearch(input,options));
    return floor?.status==='cycle_constructed_for_review'?floor:result;
}
// The same prescription, apart from a Builder amplifier: which isolation's
// last set ends with one depends on the week's whole roster, so adding a lift
// can move it (Haiden's amplifiers pick, Dec 29). The planner's priority
// passes keep every set, load and rest as before; the amplifier is an extra.
function samePrescription(a,b){
    const plain=p=>{if(p?.techniqueContext?.source!=='automatic')return p;const {advancedTechnique,techniqueContext,...rest}=p;return rest;};
    return JSON.stringify(plain(a))===JSON.stringify(plain(b));
}
// Small upper focus muscles on a ULPPL or PPLUL lower day (Dec 29, from
// Haiden's SekuFit reference: a wrist curl on Lower, a triceps extension and a
// reverse wrist curl on Legs). Those muscles are fresh there, it costs the legs
// little, and it eases the crowded upper days. Only a focus muscle, only where
// the lifter allows that muscle on lower days (Forearms on lower days, Triceps
// on lower days), and triceps never where it makes three triceps days in a
// row; a wrist curl there stays small, up to 3 sets, as in that plan. A priority in the allocator, not a bound: the day's time, its exercise
// cap and each muscle's weekly ceiling still hold.
function lowerDayArms(input,p,days,d){
    if(!['ulppl','pplul'].includes(input.split)||!['lower','legs'].includes(dayIntent(input,d))||!PRODUCTIVE.includes(p.phase))return [];
    const focus=m=>['high','primary','specialization'].includes(input.athlete?.musclePriorities?.[m]);
    // Days in a row that would train the muscle with this lower day added;
    // three in a row leaves it no day off, so that lower day goes without.
    const run=m=>{const trains=x=>(INTENT[dayIntent(input,x)]??[]).includes(m),i=days.indexOf(d),n=days.length;let r=1;
        for(let k=1;k<n&&trains(days[(i+n-k)%n]);k++)r++;
        for(let k=1;k<n&&trains(days[(i+k)%n]);k++)r++;
        return r;};
    return [...(input.workloadPolicy==='spread_v2'&&focus('forearms')?['forearms']:[]),
        ...(input.allowTricepsOnLower&&focus('triceps')&&run('triceps')<3?['triceps']:[])];
}
// Light weeks (Haiden's pick, Dec 30): a Builder building block of eight weeks
// or more opens with an easier week and takes a lighter week halfway (week 6
// of 10), as in Nippard's program (66 sets in weeks 1 and 6 against 73 in
// weeks 2 to 5). A shorter block has too few hard weeks to give one up. A block
// that follows a deload the lifter set opens normally, and the lifter can turn
// both off (lightWeeks).
function lightWeekIndexes(input,p){
    if(input.visitBalance!=='session_budget_v1'||input.lightWeeks!=='on'||!['hypertrophy_accumulation','mixed_accumulation'].includes(p.phase)||
        p.weeklyVolumeRamp==='flat'||p.reviewedProductiveContinuation||p.weeks<8||methodPolicyForSplit(input.split).mode==='pursuit_interpretation')return [];
    return [...(input.phases[input.phases.indexOf(p)-1]?.phase==='recovery'?[]:[0]),Math.floor(p.weeks/2)];
}
// A light week keeps the block's lifts and its main lifts' sets; each other
// lift above two sets does one set fewer (about nine tenths of the week).
function lightenWeeks(input,base,options){
    if(base?.status!=='cycle_constructed_for_review'||options.personalPhaseSource||REPLAY_FIELDS.some(k=>input[k]?.length))return base;
    const original=base.proposal.weeks,light=new Set();let start=0;
    for(const p of input.phases){for(const k of lightWeekIndexes(input,p))light.add(start+k);start+=p.weeks;}
    if(!light.size||start!==original.length)return base;
    const compiled=compileAutomaticIntent(input,{focusedChestPhaseExperiment:options.focusedChestPhaseExperiment??true});
    if(compiled.status!=='automatic_intent_compiled')return base;
    const policy=compileCyclePolicy(compiled.contract);
    if(policy.status!=='policy_compiled')return base;
    const visitMaps=policy.contract.blocks.flatMap(b=>b.weeks.map(w=>new Map(w.visits.map(v=>[v.id,v]))));
    if(visitMaps.length!==original.length)return base;
    const rows=original.map((w,i)=>w.rows.map(({optionId,sets})=>{
        const v=visitMaps[i].get(optionId);
        const trim=light.has(i)&&v&&!v.requiredSets&&!['primary_strength','secondary_strength'].includes(v.role)&&sets>Math.max(2,v.minimumVisitSets??1);
        return {optionId,sets:sets-Number(!!trim)};
    }));
    const built=reconstructPriorityCycle(policy.contract,rows);
    if(built.status!=='cycle_constructed_for_review')return base;
    built.proposal.weeks.forEach((w,i)=>{w.evidence={...original[i].evidence,...w.evidence};if(light.has(i))w.lightWeek=true;});
    const preferences={...input.athlete,split:input.split,equipment:input.equipment,excludedExerciseIds:input.excludedExerciseIds,
        allowBodyweight:input.allowBodyweight,...(input.gripPause?{gripPause:input.gripPause}:{})};
    const limits=input.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds}));
    const count=r=>auditProgram({...r.proposal,preferences},input.catalog,{limits}).violations.length;
    if(count({proposal:built.proposal})>count(base))return base;
    return {...base,proposal:built.proposal,assumptions:{...base.assumptions,lightWeeks:[...light].sort((a,b)=>a-b).map(i=>i+1)}};
}
const AHEAD='plan ';
const planKey=(input,options)=>{const {catalog,...asked}=input;return AHEAD+JSON.stringify([asked,options])+nameOf(catalog);};
// A host with a thread to spare (the web app's worker, plan-helper.mjs) builds
// plans there. planAhead asks it and keeps the answer; the planAutomaticCycle
// call that follows with the same question then has it at once. With no helper,
// or no answer from it, that call builds the plan itself as always.
const ahead=new Map();
function keepAhead(key,result){
    ahead.delete(key);ahead.set(key,result);
    if(ahead.size>8)ahead.delete(ahead.keys().next().value);
}
let helper=null;
export function setPlanHelper(ask){helper=ask;ahead.clear();}
export const openPlanHelper=()=>helper?.open?.();
export async function planAhead(input,options={}){
    if(!helper||!input||typeof input!=='object'||input[PLAIN_CORE_DAY])return;
    const key=planKey(input,options);
    if(ahead.has(key))return;
    const result=await helper(input,options);
    if(result)keepAhead(key,result);
}
export function planAutomaticCycle(input,options={}){
    if(ahead.size&&input&&!input[PLAIN_CORE_DAY]){
        const key=planKey(input,options),kept=ahead.get(key);
        if(kept){keepAhead(key,kept);return structuredClone(kept);}
    }
    const build=x=>lightenWeeks(x,planWithWeeklyFloorGuard(x,options),options);
    let found=build(input);
    // Common lifts first: only where they leave a day short (a 40-minute
    // six-day Full Body) do the variations come back, and only if they build
    // a better plan.
    // A plan the program audit faults (a focus under its weekly target) counts
    // as short too: the variations may fill it.
    const faults=r=>{
        if(!Array.isArray(input?.days)||!input.catalog)return 0;
        const preferences={...input.athlete,split:input.split,equipment:input.equipment,excludedExerciseIds:input.excludedExerciseIds,
            allowBodyweight:input.allowBodyweight,...(input.gripPause?{gripPause:input.gripPause}:{})};
        return auditProgram({...r.proposal,preferences},input.catalog,{limits:input.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds}))}).violations.length;
    };
    const fit=r=>r?.status!=='cycle_constructed_for_review'?0:r.proposal?.assumptions?.constrainedSessionReview||r.assumptions?.constrainedSessionReview?1:
        input.visitBalance==='session_budget_v1'&&!options.personalPhaseSource?(n=>n?1.5-Math.min(n,100)/1000:2)(faults(r)):2;
    if(input&&typeof input==='object'&&preferCommon(input)&&fit(found)<2){
        const wider=build({...input,variationsToo:true});
        if(fit(wider)>fit(found)||!fit(wider)&&!fit(found))found=wider;
    }
    const result=options.personalPhaseSource?found:withOwnLift(input,found,next=>lightenWeeks(next,planWithWeeklyFloorGuard(next,options),options),{last:true});
    // For a worker that rehearses a step: the page finds the whole plan (seedBuilds).
    if(watcher&&input&&!input[PLAIN_CORE_DAY])watcher(planKey(input,options),structuredClone(result));
    return result;
}
function planWithWeeklyFloorGuard(input,options={}){
    const result=planWithDayFloor(input,options);
    // The 4-set weekly floor never costs a Builder plan its program audit: a
    // 2-day dumbbell Full Body at 60 minutes built with the floor trained
    // quads on one day only and still left lats under 4 sets, where the plan
    // without it passes. Such a plan is built without the floor and says so
    // (assumptions.weeklyFloorUnmet, recorded as weeklyFloor 'off').
    if(input?.weeklyFloor!=='on'||input.visitBalance!=='session_budget_v1'||options.personalPhaseSource||
        result?.status!=='cycle_constructed_for_review'||REPLAY_FIELDS.some(k=>input[k]?.length))return result;
    const preferences={...input.athlete,split:input.split,equipment:input.equipment,excludedExerciseIds:input.excludedExerciseIds,
        allowBodyweight:input.allowBodyweight,...(input.gripPause?{gripPause:input.gripPause}:{})};
    const limits=input.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds}));
    const fails=r=>auditProgram({...r.proposal,preferences},input.catalog,{limits}).violations.length>0;
    if(!fails(result))return result;
    const off=planWithDayFloor({...input,weeklyFloor:'off'},options);
    return off?.status==='cycle_constructed_for_review'&&!fails(off)?{...off,assumptions:{...off.assumptions,weeklyFloorUnmet:true}}:result;
}
// Search existing isolation slots only. A minor credit can complement direct
// training, never replace it or authorize a new primary exposure.
function exchangePriorityWork(policy,base,defs,focus){
    const weeks=base.proposal.weeks,block=policy.blocks[0];
    const axes=['systemic','axial','lowerBack','shoulder','elbow','knee','grip'];
    const visits=block.weeks.map(w=>new Map(w.visits.map(v=>[v.id,v])));
    const loads=ws=>ws.flatMap(w=>w.sessions.map(s=>axes.map(k=>s.exercises.reduce((n,e)=>
        n+e.sets*(defs.get(e.exerciseId)?.fatigue?.[k]??NaN),0))));
    const reference=loads(weeks);
    if(reference.some(a=>a.some(n=>!Number.isFinite(n))))return base;
    const direct=ex=>Object.keys(ex.muscles).filter(k=>ex.muscles[k].credit===1).sort().join(',');
    const mutable=v=>v&&v.role==='hypertrophy_isolation'&&!v.requiredSets&&!v.balanceProtected&&
        !v.reviewedRestSeconds&&!v.exposure&&!v.percentage&&!v.pairedGroup&&!v.amplifier&&
        v.progressionSelection?.source==='auto'&&!defs.get(v.exerciseId)?.custom;
    const slots=[];
    for(const r of weeks[0].rows){
        const old=visits[0].get(r.optionId);
        if(!mutable(old)||!visits.every(m=>mutable(m.get(old.id))))continue;
        const ex=defs.get(old.exerciseId);
        if(!['elbow_extension','elbow_flexion'].includes(ex?.movementFamily))continue;
        const counts=weeks.map(w=>w.rows.find(a=>a.optionId===old.id)?.sets);
        if(!counts.every(Number.isInteger))continue;
        const choices=[old];
        for(const v of visits[0].values()){
            if(v.id===old.id||v.dayId!==old.dayId||!mutable(v)||v.exclusiveGroup!==old.exclusiveGroup||
                v.restSeconds!==old.restSeconds||v.loadingMode!==old.loadingMode)continue;
            const alt=defs.get(v.exerciseId);
            if(!alt?.fatigue||!ex.fatigue||alt.flags.barbell||alt.flags.compound||alt.movementFamily!==ex.movementFamily||
                direct(alt)!==direct(ex)||Object.entries(ex.muscles).some(([m,c])=>(alt.muscles[m]?.credit??0)<c.credit)||
                Object.entries(alt.muscles).some(([m,c])=>c.credit>=.5&&!ex.muscles[m]))continue;
            const helps=focus.some(m=>(alt.muscles[m]?.credit??0)>(ex.muscles[m]?.credit??0));
            if(!helps&&!axes.some(k=>alt.fatigue[k]<ex.fatigue[k]))continue;
            if(visits.every(m=>mutable(m.get(v.id)))&&!choices.some(c=>{
                const e=defs.get(c.exerciseId);
                return JSON.stringify(e.muscles)===JSON.stringify(alt.muscles)&&
                    axes.every(k=>e.fatigue[k]===alt.fatigue[k])&&c.activeSeconds===v.activeSeconds;
            }))choices.push(v);
        }
        slots.push({old,counts,choices,primary:direct(ex)});
    }
    const useful=slots.some(s=>s.choices.some(v=>focus.some(m=>
        (defs.get(v.exerciseId).muscles[m]?.credit??0)>(defs.get(s.old.exerciseId).muscles[m]?.credit??0))));
    if(!useful||slots.length>9)return base;
    // Transfer sets into a complementary movement only where later weeks
    // already have room for that dose. Keep each week's total work fixed.
    const trials=[];
    function enumerate(chosen){
        if(trials.length>=256)return;
        if(chosen.length<slots.length){
            for(const v of slots[chosen.length].choices)enumerate([...chosen,v]);
            return;
        }
        const changes=chosen.filter((v,i)=>v!==slots[i].old).length;
        if(!changes)return;
        const credit=(v,m)=>defs.get(v.exerciseId).muscles[m]?.credit??0;
        const evaluate=counts=>{
            let gain=0;
            for(const [i,w] of weeks.entries())for(const m of focus){
                const t=w.audit.ledgers.find(t=>t.id==='fractional.'+m);
                if(!t||t.actual>=t.preferred)continue;
                const delta=chosen.reduce((n,v,j)=>n+credit(v,m)*counts[j][i]-credit(slots[j].old,m)*slots[j].counts[i],0);
                gain+=Math.min(delta,(t.preferred-t.actual)/1000);
            }
            if(gain>0)trials.push({chosen,counts,gain,changes});
        };
        const original=slots.map(s=>s.counts);
        evaluate(original);
        const counts=original.map(a=>a.slice());
        for(const [j,v] of chosen.entries())for(const [k,from] of chosen.entries()){
            if(v.dayId===from.dayId||slots[j].primary!==slots[k].primary||!focus.some(m=>credit(v,m)>credit(from,m)))continue;
            let moved=false;
            for(let i=weeks.length-2;i>=0;i--){
                const n=Math.min(counts[j][i+1]-counts[j][i],counts[k][i]-from.minimumVisitSets,2);
                if(n>0){counts[j][i]+=n;counts[k][i]-=n;moved=true;}
            }
            if(moved)evaluate(counts.map(a=>a.slice()));
        }
    }
    enumerate([]);
    trials.sort((a,b)=>b.gain-a.gain||a.changes-b.changes);
    const index=new Map(slots.map((s,j)=>[s.old.id,j]));
    for(const {chosen,counts} of trials.slice(0,96)){
        const rows=weeks.map((w,i)=>w.rows.map(r=>{
            const j=index.get(r.optionId);
            return j===undefined?r:{optionId:chosen[j].id,sets:counts[j][i]};
        }));
        const built=reconstructPriorityBlock(policy,rows);
        if(built.status!=='cycle_constructed_for_review')continue;
        const next=built.proposal.weeks;
        if(!next.every((w,i)=>{
            const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            return weeks[i].audit.ledgers.every(t=>ledger.get(t.id)?.actual>=t.actual&&ledger.get(t.id).preferred===t.preferred)&&
                (!i||next[i-1].audit.ledgers.every(t=>ledger.get(t.id)?.actual>=t.actual));
        }))continue;
        const after=loads(next);
        // Compare peak session, peak consecutive pair (including the weekly
        // wrap) and total for every catalog fatigue axis.
        const safe=weeks.every((w,i)=>axes.every((_,k)=>[1,2,3].every(size=>{
            const peak=a=>Math.max(...[0,1,2].map(d=>{
                let n=0;
                for(let j=0;j<size;j++)n+=a[(3*i+(size===3?0:d)+j)%a.length][k];
                return n;
            }));
            return peak(after)<=peak(reference);
        })));
        if(!safe)continue;
        for(const [i,w] of next.entries())w.evidence.priorityExchanges=slots.flatMap(({old,counts:before},j)=>
            old.id===chosen[j].id&&before[i]===counts[j][i]?[]:[{from:old.id,to:chosen[j].id,before:before[i],after:counts[j][i]}]);
        return {...base,proposal:built.proposal};
    }
    return base;
}
// The host checks fixed dates against the recovery clock. Flexible trials
// persist the minimum interval for validation at scheduled workout start.
function timedPullTransfer(policy,base,defs,cycle,flexHours){
    const weeks=base.proposal.weeks,block=policy.blocks[0];
    const [push,pull,legs]=block.weeks[0].days.map(d=>d.id);
    const options=block.weeks[0].visits.filter(v=>!v.requiredSets&&!v.balanceProtected&&!v.reviewedRestSeconds&&
        !v.amplifier&&!v.exposure&&!v.percentage&&v.progressionSelection?.source==='auto'&&!defs.get(v.exerciseId)?.custom);
    const present=new Set(weeks[0].rows.map(r=>r.optionId));
    if(!weeks.every(w=>w.rows.length===present.size&&w.rows.every(r=>present.has(r.optionId))))return base;
    const old=options.filter(v=>present.has(v.id));
    const credit=(v,m)=>defs.get(v.exerciseId).muscles[m]?.credit??0;
    const family=v=>defs.get(v.exerciseId).movementFamily;
    const fatigue=v=>defs.get(v.exerciseId).fatigue;
    const find=(day,line)=>old.find(v=>v.dayId===day&&v.exclusiveGroup===line);
    const curl=find(pull,'elbow_flexion'),hip=find(legs,'hip_extension');
    const legCurl=find(legs,'knee_flexion'),pullCurl=find(pull,'knee_flexion');
    const row=old.find(v=>v.dayId===pull&&family(v)==='horizontal_pull'&&credit(v,'biceps')===.25);
    if(!curl||!hip||(!row&&!flexHours)||old.some(v=>v.dayId===legs&&credit(v,'biceps')>=.5))return base;
    const alternatives=(from,day=from.dayId)=>options.filter(v=>v.dayId===day&&!present.has(v.id)&&
        v.exclusiveGroup===from.exclusiveGroup&&family(v)===family(from)&&!defs.get(v.exerciseId).flags.barbell&&
        Object.keys(defs.get(from.exerciseId).muscles).every(m=>credit(v,m)>=credit(from,m)));
    const fast=alternatives(hip).filter(v=>v.restSeconds<hip.restSeconds&&v.setupSeconds<=hip.setupSeconds);
    const rows=row?alternatives(row).filter(v=>credit(v,'biceps')===.5):[];
    const curls=alternatives(curl,legs).filter(v=>fatigue(v)?.elbow===1&&fatigue(v)?.systemic===1&&v.exerciseId!==curl.exerciseId);
    // Offset the additional elbow work and the shoulder load of overhead
    // extensions with lower-cost alternatives from the same movement lines.
    const relief=new Map();
    for(const v of old){
        if((flexHours&&v.dayId===push&&v.exclusiveGroup==='chest_adduction')||
            (v.dayId===push&&v.exclusiveGroup==='elbow_extension_overhead')||
            (v.dayId===pull&&credit(v,'rear_delts')===1)){
            const cheaper=alternatives(v).find(o=>fatigue(o)?.systemic<fatigue(v)?.systemic);
            if(cheaper)relief.set(v.id,cheaper.id);
        }
    }
    if(cycle){
        const press=find(push,'incline_press');
        const alt=press&&alternatives(press).find(v=>v.role===press.role&&fatigue(v).elbow<fatigue(press).elbow);
        if(alt)relief.set(press.id,alt.id);
    }
    const visits=new Map(block.weeks[0].visits.map(v=>[v.id,v]));
    // Reject a costly combination here so the search can try a smaller
    // dose before the host checks elapsed recovery and rolling workload.
    const cost=(rows,k)=>rows.reduce((n,r)=>n+r.sets*(defs.get(visits.get(r.optionId)?.exerciseId)?.fatigue?.[k]??NaN),0);
    const shifts=legCurl&&pullCurl?[0,1,2]:[0];
    const desired=Math.max(...weeks.map(w=>{
        const t=w.audit.ledgers.find(t=>t.id==='fractional.biceps');
        return t?Math.ceil((t.preferred-t.actual)/1000):0;
    }));
    if(flexHours){
        const gap=Math.min(...weeks.map(w=>{
            const t=w.audit.ledgers.find(t=>t.id==='direct.biceps');
            return t?Math.min(FLEXIBLE_PPL_CURL_GOAL,Math.round(t.preferred/1000))-t.actual/1000:0;
        }));
        if(gap<=0)return base;
        // Keep a suitable row. Replace a compound only when the actual
        // prescribed setup, work and rest leave space for a separate curl.
        // No shared-station discount is assumed.
        const lighter=new Map(relief);
        for(const v of old){
            if(v===hip||v===row||v===curl||v===pullCurl)continue;
            const alt=alternatives(v).find(o=>o.role===v.role&&o.restSeconds===v.restSeconds&&
                o.setupSeconds<=v.setupSeconds&&o.activeSeconds<=v.activeSeconds&&
                Object.keys(fatigue(v)).every(k=>fatigue(o)[k]<=fatigue(v)[k])&&
                (fatigue(o).elbow<fatigue(v).elbow||fatigue(o).systemic<fatigue(v).systemic));
            if(alt)lighter.set(v.id,alt.id);
        }
        const pullOptions=alternatives(curl).filter(v=>v.role===curl.role&&v.restSeconds===curl.restSeconds&&
            fatigue(v).elbow<fatigue(curl).elbow&&fatigue(v).systemic<=fatigue(curl).systemic);
        const direct=w=>w.audit.ledgers.find(t=>t.id==='direct.biceps').actual;
        for(let gain=gap;gain>=1;gain--)for(const lift of fast)for(const extra of curls){
            const primary=pullOptions.find(v=>v.exerciseId!==extra.exerciseId)??curl;
            for(const better of [...rows.slice(0,1),null]){
                const moves=new Map([...lighter,[hip.id,lift.id],[curl.id,primary.id]]);
                if(better)moves.set(row.id,better.id);
                for(const shift of shifts){
                    const trial=weeks.map(w=>{
                        const released=better?Math.ceil(w.rows.find(r=>r.optionId===row.id).sets*
                            (credit(better,'biceps')-credit(row,'biceps'))):0;
                        return [...w.rows.map(r=>({optionId:moves.get(r.optionId)??r.optionId,
                            sets:r.sets+(r.optionId===curl.id?-released:r.optionId===legCurl?.id?-shift:r.optionId===pullCurl?.id?shift:0)})),
                            {optionId:extra.id,sets:gain+released}];
                    });
                    if(trial.some((rs,i)=>rs.at(-1).sets<extra.minimumVisitSets||rs.at(-1).sets>extra.maximumSets||
                        Object.keys(fatigue(extra)).some(k=>!(cost(rs,k)<=cost(weeks[i].rows,k)))))continue;
                    const built=reconstructPriorityBlock(policy,trial);
                    if(built.status!=='cycle_constructed_for_review')continue;
                    const next=built.proposal.weeks;
                    if(!next.every((w,i)=>{
                        const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
                        return direct(w)===direct(weeks[i])+gain*1000&&weeks[i].audit.ledgers.every(t=>
                            ledger.get(t.id)?.actual>=t.actual&&ledger.get(t.id).preferred===t.preferred);
                    }))continue;
                    for(const [i,w] of next.entries()){
                        const changes=weeks[i].rows.flatMap((r,j)=>{
                            const after=trial[i][j];
                            return r.optionId===after.optionId&&r.sets===after.sets?[]:
                                [{from:r.optionId,to:after.optionId,before:r.sets,after:after.sets}];
                        });
                        w.evidence={...w.evidence,flexibleCurlHours:flexHours,
                            priorityExchanges:[...(weeks[i].evidence.priorityExchanges??[]),...changes],
                            timedTransfer:{from:pull,to:legs,optionId:extra.id,sets:trial[i].at(-1).sets,hamstringSetsMoved:shift}};
                    }
                    return {...base,proposal:built.proposal};
                }
            }
        }
        return base;
    }
    for(const lift of fast)for(const better of rows)for(const extra of curls){
        for(let n=Math.min(desired,extra.maximumSets);n>=extra.minimumVisitSets;n--)for(const shift of shifts){
            const moves=new Map([...relief,[hip.id,lift.id],[row.id,better.id]]);
            if(cycle){
                const lighter=alternatives(curl).find(v=>v.exerciseId!==extra.exerciseId&&v.role===curl.role&&
                    fatigue(v).systemic<fatigue(curl).systemic&&fatigue(v).elbow<fatigue(curl).elbow);
                if(lighter)moves.set(curl.id,lighter.id);
            }
            const trial=weeks.map(w=>{
                const count=w.rows.find(r=>r.optionId===row.id)?.sets;
                // A partial increase in row credit can cross the session cap.
                const delta=count*(credit(better,'biceps')-credit(row,'biceps'));
                const released=cycle?Math.ceil(delta):Math.floor(delta);
                return [...w.rows.map(r=>({optionId:moves.get(r.optionId)??r.optionId,
                    sets:r.sets+(r.optionId===curl.id?-released:r.optionId===legCurl?.id?-shift:r.optionId===pullCurl?.id?shift:0)})),
                    {optionId:extra.id,sets:n}];
            });
            if(cycle&&trial.some((rs,i)=>Object.keys(fatigue(extra)).some(k=>!(cost(rs,k)<=cost(weeks[i].rows,k)))))continue;
            const built=reconstructPriorityBlock(policy,trial);
            if(built.status!=='cycle_constructed_for_review')continue;
            if(!built.proposal.weeks.every((w,i)=>{
                const actual=new Map(w.audit.ledgers.map(t=>[t.id,t]));
                return weeks[i].audit.ledgers.every(t=>actual.get(t.id)?.actual>=t.actual&&actual.get(t.id).preferred===t.preferred)&&
                    actual.get('direct.biceps').actual>weeks[i].audit.ledgers.find(t=>t.id==='direct.biceps').actual;
            }))continue;
            for(const [i,w] of built.proposal.weeks.entries()){
                const previous=weeks[i].evidence.priorityExchanges??[];
                w.evidence.priorityExchanges=weeks[i].rows.flatMap((r,j)=>{
                    const prior=previous.find(p=>p.to===r.optionId);
                    const from=prior?.from??r.optionId,before=prior?.before??r.sets;
                    const {optionId:to,sets:after}=trial[i][j];
                    return from===to&&before===after?[]:[{from,to,before,after}];
                });
                w.evidence.timedTransfer={from:pull,to:legs,optionId:extra.id,sets:n,hamstringSetsMoved:shift};
            }
            return {...base,proposal:built.proposal};
        }
    }
    return base;
}
// In a dated, explicitly supersetted draft keep the same two biceps days.
// Reserve exact pairs in the allocator and materialize their schedules.
// An advisory estimate alone never pays for an additional set.
function pairedCurlTransfer(contract,base,defs){
    const weeks=base.proposal.weeks,block=contract.blocks[0];
    if(!weeks.every(w=>w.evidence.timedTransfer&&w.audit.ledgers.some(t=>t.id==='direct.biceps'&&
        t.actual<1000*Math.round(t.preferred/1000))))return base;
    const slot=weeks[0].evidence.timedTransfer.optionId;
    const visits=block.weeks[0].visits;
    const editable=v=>v&&!v.requiredSets&&!v.balanceProtected&&!v.reviewedRestSeconds&&!v.exposure&&
        !v.amplifier&&!v.percentage&&v.progressionSelection?.source==='auto'&&!defs.get(v.exerciseId)?.custom;
    const push=block.weeks[0].days[0].id;
    const present=new Set(weeks[0].rows.map(r=>r.optionId));
    const press=visits.find(v=>present.has(v.id)&&v.dayId===push&&v.exclusiveGroup==='incline_press');
    const curl=visits.find(v=>v.id===slot);
    if(!editable(press)||!editable(curl))return base;
    const prior=defs.get(press.exerciseId);
    const alt=visits.filter(v=>{
        const ex=defs.get(v.exerciseId);
        return editable(v)&&v.dayId===push&&v.exclusiveGroup===press.exclusiveGroup&&v.role===press.role&&
            ex.fatigue?.elbow<prior.fatigue?.elbow&&Object.entries(prior.muscles).every(([m,c])=>ex.muscles[m]?.credit>=c.credit);
    }).sort((a,b)=>b.preference-a.preference||order(a.id,b.id))[0];
    if(!alt)return base;
    const advisory=reviewSupersetOpportunities(weeks,contract.catalog,{allowSupersets:true,transitionSeconds:15});
    const prepared=block.weeks.map((w,i)=>{
        const pairs=advisory.weeks[i].sessions.flatMap(s=>s.pairs.filter(p=>!p.slotIds.includes(slot)&&
            p.slotIds.every(id=>editable(w.visits.find(v=>v.id===id)))).map((p,j)=>({
                id:s.dayId+':generated-pair:'+j,kind:'superset',optionIds:p.slotIds,transitionSeconds:15})));
        const members=new Set(pairs.flatMap(p=>p.optionIds));
        const sets=new Map(weeks[i].rows.map(r=>[r.optionId,r.sets]));
        return {...w,pairs,visits:w.visits.map(v=>members.has(v.id)?{...v,requiredSets:sets.get(v.id),maximumSets:sets.get(v.id)}:v)};
    });
    if(prepared.some(w=>!w.pairs.length))return base;
    const rows=weeks.map(w=>w.rows.map(r=>({optionId:r.optionId===press.id?alt.id:r.optionId,sets:r.sets+Number(r.optionId===slot)})));
    const result=reconstructPriorityBlock({...contract,blocks:[{...block,weeks:prepared}]},rows);
    if(result.status!=='cycle_constructed_for_review')return base;
    for(const [i,w] of result.proposal.weeks.entries()){
        const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
        if(!weeks[i].audit.ledgers.every(t=>ledger.get(t.id)?.actual>=t.actual+(t.id==='direct.biceps'?1000:0)&&
            ledger.get(t.id).preferred===t.preferred))return base;
        w.evidence={...weeks[i].evidence,timedTransfer:{...weeks[i].evidence.timedTransfer,
            sets:weeks[i].evidence.timedTransfer.sets+1},pairedCurlGain:{slot,press:alt.id}};
    }
    return {...base,proposal:result.proposal};
}
// A third exposure requires dated review or a live finish-time gate. Move a core set off push and
// spread the curl work, keeping both pull patterns above their minimum.
function thirdCurlDay(contract,base,defs){
    const weeks=base.proposal.weeks;
    if(!weeks.every(w=>{
        const direct=w.audit.ledgers.find(t=>t.id==='direct.biceps');
        return w.evidence.timedTransfer&&direct&&direct.actual<1000*Math.min(w.evidence.flexibleCurlHours?FLEXIBLE_PPL_CURL_GOAL:Infinity,Math.round(direct.preferred/1000));
    }))return base;
    const phase=contract.blocks[0],[push,pull]=phase.weeks[0].days.map(d=>d.id);
    const visits=phase.weeks[0].visits.filter(v=>!v.requiredSets&&!v.reviewedRestSeconds&&!v.balanceProtected&&
        !v.amplifier&&!v.percentage&&!v.exposure&&v.progressionSelection?.source==='auto'&&!defs.get(v.exerciseId)?.custom);
    const used=new Set(weeks[0].rows.map(r=>r.optionId));
    const find=(day,line)=>visits.find(v=>used.has(v.id)&&v.dayId===day&&v.exclusiveGroup===line);
    const curl=find(pull,'elbow_flexion'),press=find(push,'incline_press'),from=find(push,'core'),to=find(pull,'core');
    if(!curl||!press||!from||!to)return base;
    const prior=defs.get(press.exerciseId);
    const presses=visits.filter(v=>{
        const ex=defs.get(v.exerciseId);
        return v.dayId===push&&v.exclusiveGroup===press.exclusiveGroup&&v.role===press.role&&
            ex.fatigue?.elbow<prior.fatigue?.elbow&&Object.entries(prior.muscles).every(([m,c])=>ex.muscles[m]?.credit>=c.credit);
    }).sort((a,b)=>b.preference-a.preference||order(a.id,b.id));
    const curls=visits.filter(v=>v.dayId===push&&v.exclusiveGroup==='elbow_flexion'&&
        defs.get(v.exerciseId)?.fatigue?.elbow===1&&!visits.some(x=>used.has(x.id)&&x.exerciseId===v.exerciseId));
    // A lower-elbow press can load the shoulder more. Reallocate existing
    // lateral work and offset systemic cost on Pull without removing sets.
    const flexible=!!weeks[0].evidence.flexibleCurlHours;
    const side=find(push,'lateral_raise'),raise=find(push,'vertical_press'),leg=find(pull,'knee_flexion');
    const ex=v=>defs.get(v.exerciseId);
    const shifts=[0],alternatives=[];
    if(flexible){
        if(side&&raise&&[side,raise].every(v=>ex(v).muscles.side_delts?.credit===1)&&
            ex(raise).fatigue.shoulder<ex(side).fatigue.shoulder){
            for(let n=1;n<=side.maximumSets-side.minimumVisitSets;n++)
                if(weeks.every(w=>w.rows.find(r=>r.optionId===side.id)?.sets-n>=side.minimumVisitSets&&
                    w.rows.find(r=>r.optionId===raise.id)?.sets+n<=raise.maximumSets))shifts.unshift(n);
        }
        if(leg)for(const v of visits){
            if(v.dayId===pull&&!used.has(v.id)&&v.exclusiveGroup===leg.exclusiveGroup&&v.role===leg.role&&
                ex(v).fatigue.systemic<ex(leg).fatigue.systemic&&
                Object.keys(ex(leg).fatigue).every(k=>ex(v).fatigue[k]<=ex(leg).fatigue[k])&&
                Object.entries(ex(leg).muscles).every(([m,c])=>ex(v).muscles[m]?.credit>=c.credit))alternatives.push(v);
        }
    }
    alternatives.push(null);
    for(const alt of presses)for(const extra of curls)for(const shift of shifts)for(const lighter of alternatives){
        if(flexible&&ex(alt).fatigue.shoulder>prior.fatigue.shoulder&&!shift)continue;
        const rows=weeks.map(w=>[...w.rows.map(r=>{
            const id=r.optionId;
            const optionId=id===press.id?alt.id:lighter&&id===leg.id?lighter.id:id;
            const delta=id===from.id||id===curl.id?-1:id===to.id?1:id===side?.id?-shift:id===raise?.id?shift:0;
            return {optionId,sets:r.sets+delta};
        }),{optionId:extra.id,sets:2}]);
        const built=reconstructPriorityBlock(contract,rows);
        if(built.status!=='cycle_constructed_for_review')continue;
        if(!built.proposal.weeks.every((w,i)=>{
            const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            return weeks[i].audit.ledgers.every(t=>ledger.get(t.id)?.actual>=t.actual+(t.id==='direct.biceps'?1000:0)&&
                ledger.get(t.id).preferred===t.preferred);
        }))continue;
        for(const [i,w] of built.proposal.weeks.entries())w.evidence={...weeks[i].evidence,
            thirdCurlDay:{optionId:extra.id,sets:2,press:alt.id,coreTransfer:[from.id,to.id],
                ...(shift?{sideTransfer:{from:side.id,to:raise.id,sets:shift}}:{}),
                ...(lighter?{legCurl:[leg.id,lighter.id]}:{})}};
        return {...base,proposal:built.proposal};
    }
    return base;
}
const extraCredit=Symbol('complementary isolation');
const cycleTransfer=Symbol('timed building cycle');
const extraFocus=Symbol('supplemental isolation');
function priorityBlock(input,base,options){
    const phase=input?.phases?.[0];
    if(base.status!=='cycle_constructed_for_review'||input.visitBalance!=='session_budget_v1'||
        input.athlete?.volumeApproach!=='high_volume'||input.phases.length!==1||
        !['hypertrophy_accumulation','mixed_accumulation'].includes(phase.phase)||input.allocation||input.predecessorWeek||
        options.personalPhaseSource||phase?.pairs?.length||input.coverageSharePermille||
        REPLAY_FIELDS.some(k=>input[k]?.length)||phase.exerciseIntents?.length)return base;
    const weeks=base.proposal.weeks;
    const defs=new Map(input.catalog.map(e=>[e.id,e]));
    const lifts=weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>({day:s.dayId,id:e.exerciseId}))));
    const goals=[],focus=[];
    for(const [muscle,priority] of Object.entries(input.athlete.musclePriorities??{})){
        if(!['high','primary','specialization'].includes(priority))continue;
        const gaps=weeks.map(w=>{
            const t=w.audit.ledgers.find(t=>t.id==='fractional.'+muscle);
            return t?Math.round((t.preferred-t.actual)/100)/10:0;
        });
        if(Math.max(...gaps)<1)continue;
        focus.push(muscle);
        const home=new Set(lifts.filter(l=>(defs.get(l.id)?.muscles[muscle]?.credit??0)>=.5).map(l=>l.day));
        if(!home.size)continue;
        for(const [i,d] of input.days.entries()){
            // Flexible calendars can put successive sessions on consecutive
            // dates. Keep an intervening session on both sides, including wrap.
            const n=input.days.length;
            const alreadyDirect=weeks.every(w=>w.sessions.find(s=>s.dayId===d.id)?.exercises.some(e=>
                defs.get(e.exerciseId)?.muscles[muscle]?.credit===1));
            if(!alreadyDirect&&[-1,0,1].some(k=>home.has(input.days[(i+k+n)%n].id)))continue;
            // A second pattern on an existing day still needs room for a
            // minimum two-set visit every week, including the busiest week.
            if(weeks.some(w=>{
                const used=w.audit.days.find(a=>a.dayId===d.id);
                return !used||used.visits>=d.maxVisits||used.seconds>=d.maximumSeconds;
            }))continue;
            goals.push({muscle,day:d.id,gaps,alreadyDirect});
        }
    }
    const exchange=input.days.length===3&&['ppl','custom'].includes(input.split)&&focus.length&&
        !phase.anchors?.length&&!phase.automaticTechniques&&!phase.directSessionCaps;
    if(!goals.length&&!exchange)return base;
    const timed=exchange&&input.split==='ppl'&&input.timedPriority===true&&focus.includes('biceps');
    const extras=timed?[...goals,{day:input.days[2].id,muscle:'biceps'}]:goals;
    const third=timed&&input.thirdCurlDay===true&&input.athlete.experience==='advanced';
    if(third)extras.push({day:input.days[0].id,muscle:'biceps'});
    const compiled=compileAutomaticIntent({...input,[extraFocus]:extras,[extraCredit]:exchange?focus:[]},{
        compactPullDoseFallback:!!base.assumptions?.compactPullDosePolicy,
        compactRearDeltFallback:!!(base.assumptions?.compactPullDosePolicy||base.assumptions?.compactShoulderPlacement),
        focusedChestPhaseExperiment:options.focusedChestPhaseExperiment??true});
    if(compiled.status!=='automatic_intent_compiled')return base;
    const policy=compileCyclePolicy(compiled.contract);
    if(policy.status!=='policy_compiled')return base;
    const block=policy.contract.blocks[0];
    if(block.weeks.length!==weeks.length)return base;
    const candidates=[];
    const axes=['axial','lowerBack','grip','shoulder','elbow','knee'];
    for(const {day,muscle,gaps,alreadyDirect} of goals){
        for(const v of block.weeks[0].visits){
            const ex=defs.get(v.exerciseId);
            if(v.dayId!==day||!ex||ex.flags.compound||ex.flags.barbell||ex.muscles[muscle]?.credit!==1||
                v.requiredSets||v.balanceProtected||v.pairedGroup||ex.custom||!ex.fatigue||
                lifts.some(l=>l.id===ex.id)||ex.fatigue.systemic!==1||
                axes.some(k=>!Number.isFinite(ex.fatigue[k])||ex.fatigue[k]>1))continue;
            // Prefer days already carrying less of this isolation's joint load.
            const jointLoad=Math.max(...weeks.map(w=>w.sessions.find(s=>s.dayId===day).exercises.reduce((total,e)=>
                total+e.sets*axes.reduce((n,k)=>n+ex.fatigue[k]*(defs.get(e.exerciseId)?.fatigue?.[k]??Infinity),0),0)));
            if(!Number.isFinite(jointLoad))continue;
            let sets=0;
            const doses=gaps.map(g=>sets=Math.max(sets,v.minimumVisitSets,Math.min(v.maximumSets,Math.ceil(g))));
            const score=gaps.reduce((sum,g,i)=>sum+Math.min(doses[i],Math.max(0,g)),0);
            const slack=Math.min(...weeks.map(w=>input.days.find(d=>d.id===day).maximumSeconds-w.audit.days.find(d=>d.dayId===day).seconds));
            candidates.push({v,doses,score,slack,alreadyDirect,jointLoad,stress:Object.values(ex.fatigue).reduce((a,b)=>a+b,0)});
        }
    }
    candidates.sort((a,b)=>b.score-a.score||Number(a.alreadyDirect)-Number(b.alreadyDirect)||a.stress-b.stress||a.jointLoad-b.jointLoad||b.slack-a.slack||b.v.preference-a.v.preference||order(a.v.id,b.v.id));
    for(const {v,doses} of candidates.slice(0,12)){
        // Reconstruct the whole block with its original slots and doses fixed.
        // Only the builder's soft visit budget may open up, within input.days.
        const rows=weeks.map((w,i)=>[...w.rows,{optionId:v.id,sets:doses[i]}]);
        const built=reconstructPriorityBlock(policy.contract,rows);
        if(built.status!=='cycle_constructed_for_review')continue;
        if(!built.proposal.weeks.every((w,i)=>{
            const actual=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            const issued=new Map(w.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e])));
            return w.rows.length===weeks[i].rows.length+1&&issued.get(v.id)?.sets===doses[i]&&
                weeks[i].sessions.every(s=>s.exercises.every(e=>{
                    const next=issued.get(e.slotId);
                    return next?.exerciseId===e.exerciseId&&next.sets===e.sets&&
                        samePrescription(next.prescription,e.prescription);
                }))&&
                weeks[i].audit.ledgers.every(t=>actual.get(t.id)?.actual>=t.actual&&actual.get(t.id).preferred===t.preferred);
        }))continue;
        return {...built,policyVersion:policy.policyVersion,assumptions:{...compiled.assumptions,
            ...(base.assumptions?.compactPullDosePolicy?{compactPullDosePolicy:base.assumptions.compactPullDosePolicy}:{}),
            priorityExposure:{optionId:v.id,doses}},
            ...(compiled.exposureAssignments?{exposureAssignments:compiled.exposureAssignments}:{})};
    }
    const exchanged=exchange?exchangePriorityWork(policy.contract,base,defs,focus):base;
    const transfer=timed?timedPullTransfer(policy.contract,exchanged,defs,input[cycleTransfer],input.flexibleCurlHours):exchanged;
    if(timed&&input.pairedCurlTrial&&input.allowSupersets&&input.athlete.experience==='advanced')
        return pairedCurlTransfer(policy.contract,transfer,defs);
    return third?thirdCurlDay(policy.contract,transfer,defs):transfer;
}
// A pull contributes to the session ceiling and fatigue, but cannot close
// the direct curl target. Start from the fully reviewed ordinary block,
// including any priority transfers. Never reduce another muscle's work.
function improveDirectCurls(input,base,options){
    // Preserve the previously achievable allocation as the fatigue and
    // volume baseline. A wider search must also improve on that plan.
    const ordinary=allocateDirectCurls(input,base,options,false);
    if(!['ppl','custom'].includes(input?.split))return ordinary;
    return allocateDirectCurls(input,ordinary,options,true);
}
function allocateDirectCurls(input,base,options,flexible){
    if(base.status!=='cycle_constructed_for_review'||input.timedPriority||input.athlete?.experience!=='advanced'||
        !['high','primary','specialization'].includes(input.athlete.musclePriorities?.biceps)||
        input.visitBalance!=='session_budget_v1'||input.phases.length!==1||input.phases[0]?.pairs?.length||
        input.allocation||input.predecessorWeek||input.coverageSharePermille||options.personalPhaseSource||
        REPLAY_FIELDS.some(k=>input[k]?.length))return base;
    const phase=input.phases[0],weeks=base.proposal.weeks;
    if(!['hypertrophy_accumulation','mixed_accumulation'].includes(phase.phase)||phase.exerciseIntents?.length||
        phase.automaticTechniques||phase.weeklyVolumeRamp==='flat'||input.split==='upper_lower_alt')return base;
    const gaps=weeks.map(w=>{
        const t=w.audit.ledgers.find(t=>t.id==='direct.biceps');
        return t?Math.max(0,Math.round(t.preferred/1000)-t.actual/1000):0;
    });
    if(!gaps.some(n=>n>0))return base;
    const defs=new Map(input.catalog.map(e=>[e.id,e]));
    const curl=e=>isCurl(defs.get(e.exerciseId))&&defs.get(e.exerciseId).muscles.biceps?.credit===1;
    const biased=v=>brachialisCurl(defs.get(v.exerciseId));
    // Flexible calendars need an intervening session on both sides of
    // new work, including the weekly wrap. Adjacent exposures still need
    // dated review, even if the current week happens to have spare time.
    const homes=input.days.filter(d=>weeks.every(w=>w.sessions.find(s=>s.dayId===d.id)?.exercises.some(curl)));
    if(!homes.length)return base;
    if(flexible&&input.days.length>=4){
        const n=input.days.length;
        for(const [i,d] of input.days.entries()){
            const near=[-1,0,1].map(k=>input.days[(i+k+n)%n].id);
            if(!weeks.some(w=>w.sessions.some(s=>near.includes(s.dayId)&&s.exercises.some(e=>
                defs.get(e.exerciseId)?.muscles.biceps?.credit>=.5))))homes.push(d);
        }
    }
    const threeDay=flexible&&input.days.length===3;
    // A budgeted draft may already carry a reviewed coverage share.
    // Replay that exact share. Never search for a lower target.
    const share=threeDay&&base.assumptions?.coverageSharePermille;
    const extraMuscles=threeDay?['biceps','traps','glutes']:['biceps'];
    const compiled=compileAutomaticIntent({...input,...(share?{coverageSharePermille:share}:{}),
        [extraFocus]:homes.flatMap(d=>extraMuscles.map(muscle=>({day:d.id,muscle}))),
        [extraCredit]:['chest']},{compactPullDoseFallback:!!base.assumptions?.compactPullDosePolicy,
        compactRearDeltFallback:!!(base.assumptions?.compactPullDosePolicy||base.assumptions?.compactShoulderPlacement),
        focusedChestPhaseExperiment:options.focusedChestPhaseExperiment??true});
    if(compiled.status!=='automatic_intent_compiled')return base;
    const policy=compileCyclePolicy(compiled.contract);
    if(policy.status!=='policy_compiled')return base;
    const block=policy.contract.blocks[0];
    if(block.weeks.length!==weeks.length)return base;
    const visits=new Map(block.weeks[0].visits.map(v=>[v.id,v]));
    const roster=new Set(weeks[0].rows.map(r=>r.optionId));
    if(!weeks.every(w=>w.rows.length===roster.size&&w.rows.every(r=>roster.has(r.optionId)&&visits.has(r.optionId))))return base;
    const mutable=v=>!v.requiredSets&&!v.balanceProtected&&!v.reviewedRestSeconds&&!v.exposure&&!v.percentage&&
        !v.amplifier&&(flexible||!v.pairedGroup)&&v.progressionSelection?.source==='auto'&&!defs.get(v.exerciseId)?.custom;
    const available=[...visits.values()].filter(v=>mutable(v)&&block.weeks.every(w=>{
        const later=w.visits.find(a=>a.id===v.id);
        return later&&mutable(later)&&later.exerciseId===v.exerciseId;
    }));
    const current=available.filter(v=>roster.has(v.id));
    const axes=['systemic','axial','lowerBack','shoulder','elbow','knee','grip'];
    const fatigue=v=>defs.get(v.exerciseId)?.fatigue;
    const credits=v=>defs.get(v.exerciseId).muscles;
    const relief=new Map();
    // Lower-cost variants must retain the movement, all existing credits
    // and every rest interval for the same prescription role.
    for(const v of current){
        const alt=available.filter(a=>a.dayId===v.dayId&&!roster.has(a.id)&&a.pairedGroup===v.pairedGroup&&a.exclusiveGroup===v.exclusiveGroup&&
            defs.get(a.exerciseId).movementFamily===defs.get(v.exerciseId).movementFamily&&
            !defs.get(a.exerciseId).flags.barbell&&a.loadingMode===v.loadingMode&&
            (a.role===v.role?a.restSeconds===v.restSeconds:v.role==='hypertrophy_compound'&&a.role==='hypertrophy_isolation')&&
            a.activeSeconds<=v.activeSeconds&&a.setupSeconds<=v.setupSeconds&&
            Object.entries(credits(v)).every(([k,c])=>(credits(a)[k]?.credit??0)>=c.credit)&&
            Object.keys(credits(a)).every(k=>credits(v)[k]||credits(a)[k].credit<.5)&&
            axes.every(k=>fatigue(a)?.[k]<=fatigue(v)?.[k])&&
            ['elbow','grip'].some(k=>fatigue(a)[k]<fatigue(v)[k]))
            .sort((a,b)=>Number(current.some(c=>c.exerciseId===a.exerciseId))-Number(current.some(c=>c.exerciseId===b.exerciseId))||
                b.preference-a.preference)[0];
        if(alt)relief.set(v.id,alt.id);
    }
    const load=rows=>input.days.map(d=>axes.map(k=>rows.reduce((n,r)=>{
        const v=visits.get(r.optionId);
        return v.dayId===d.id?n+r.sets*(fatigue(v)?.[k]??NaN):n;
    },0)));
    const reference=weeks.map(w=>load(w.rows));
    const safe=rows=>{
        const next=rows.map(load);
        return reference.every((week,i)=>axes.every((_,k)=>{
            const max=(a,n)=>Math.max(...week.map((_,d)=>{
                let value=0;
                for(let j=0;j<n;j++)value+=a[(i+Math.floor((d+j)/week.length))%weeks.length][(d+j)%week.length][k];
                return value;
            }));
            return week.reduce((n,d)=>n+d[k],0)>=next[i].reduce((n,d)=>n+d[k],0)&&
                max(next,1)<=max(reference,1)&&max(next,2)<=max(reference,2);
        }));
    };
    if(!relief.size)return base;
    // Both grips count fully toward a single target. Preserve existing
    // work in each style and prefer complementary curls for equal gains.
    const mix=rs=>rs.reduce((a,r)=>{
        const v=visits.get(r.optionId);
        if(curl(v))a[Number(biased(v))]+=r.sets;
        return a;
    },[0,0]);
    const priorMix=weeks.map(w=>mix(w.rows));
    const preservesMix=shares=>shares.every((pair,i)=>pair.every((n,k)=>n>=priorMix[i][k]));
    const trials=[],seen=new Set();
    for(const v of available.filter(curl)){
        if(!homes.some(d=>d.id===v.dayId)||!fatigue(v))continue;
        const adding=!roster.has(v.id);
        if(adding&&(current.some(a=>a.dayId===v.dayId&&a.exclusiveGroup===v.exclusiveGroup)||
            current.filter(a=>a.dayId===v.dayId&&curl(a)).length>=2))continue;
        const counts=weeks.map(w=>w.rows.find(r=>r.optionId===v.id)?.sets??0);
        // A transfer changes only the distribution of an existing isolation
        // across days already training it. Keep both visits and weekly sets.
        const transfers=[null];
        for(const from of current.filter(a=>a.dayId===v.dayId&&!curl(a)&&a.role==='hypertrophy_isolation'))
            for(const to of current.filter(a=>a.dayId!==v.dayId&&a.exclusiveGroup===from.exclusiveGroup&&a.role===from.role&&
                JSON.stringify(credits(a))===JSON.stringify(credits(from))))transfers.push({from,to});
        // If a second pattern is needed, try filling the original curl first,
        // leaving the new lift at least its minimum productive dose.
        const partner=adding&&current.find(a=>a.dayId===v.dayId&&curl(a));
        const space=weeks.map(w=>partner?partner.maximumSets-w.rows.find(r=>r.optionId===partner.id).sets:0);
        for(let cap=Math.min(v.maximumSets+Math.max(...space),Math.max(...gaps));cap>=1;cap--){
            const gains=gaps.map((n,i)=>Math.min(n,cap,v.maximumSets-counts[i]+space[i]));
            if(gains.some(n=>n<(adding?v.minimumVisitSets:0))||!gains.some(Boolean))continue;
            for(const transfer of transfers)for(const amount of transfer?[1,2,3]:[0]){
                const rows=weeks.map((w,i)=>{
                    const topUp=partner?Math.min(space[i],gains[i]-v.minimumVisitSets):0;
                    const moved=transfer?Math.min(amount,
                        w.rows.find(r=>r.optionId===transfer.from.id).sets-transfer.from.minimumVisitSets,
                        transfer.to.maximumSets-w.rows.find(r=>r.optionId===transfer.to.id).sets):0;
                    const out=w.rows.map(r=>{
                        const delta=r.optionId===v.id?gains[i]:r.optionId===partner?.id?topUp:r.optionId===transfer?.from.id?-moved:r.optionId===transfer?.to.id?moved:0;
                        return {optionId:relief.get(r.optionId)??r.optionId,sets:r.sets+delta};
                    });
                    if(adding)out.push({optionId:v.id,sets:gains[i]-topUp});
                    return out;
                });
                if(rows.some(rs=>rs.some(r=>r.sets<visits.get(r.optionId).minimumVisitSets||r.sets>visits.get(r.optionId).maximumSets)))continue;
                const key=JSON.stringify(rows);
                if(seen.has(key))continue;
                seen.add(key);
                if(!safe(rows))continue;
                const shares=rows.map(mix);
                if(flexible&&!preservesMix(shares))continue;
                const variety=flexible?shares.reduce((n,pair)=>n+Math.min(...pair),0):0;
                trials.push({rows,gains,amount,adding,variety,score:gains.reduce((a,b)=>a+b,0)});
            }
        }
    }
    trials.sort((a,b)=>b.score-a.score||b.variety-a.variety||a.adding-b.adding||a.amount-b.amount);
    function checked(rows,gains){
        if(flexible&&!preservesMix(rows.map(mix)))return null;
        const built=reconstructPriorityBlock(policy.contract,rows);
        if(built.status!=='cycle_constructed_for_review')return null;
        if(!built.proposal.weeks.every((w,i)=>{
            const actual=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            return weeks[i].audit.ledgers.every(t=>actual.get(t.id)?.actual>=t.actual+(t.id==='direct.biceps'?1000*gains[i]:0)&&
                actual.get(t.id).preferred===t.preferred)&&(!i||built.proposal.weeks[i-1].audit.ledgers.every(t=>actual.get(t.id)?.actual>=t.actual))&&
                block.weeks[i].days.every(d=>rows[i].filter(r=>{
                    const v=visits.get(r.optionId);
                    return v.dayId===d.id&&defs.get(v.exerciseId).flags.compound;
                }).length>=(d.minCompoundVisits??0));
        }))return null;
        return built.proposal;
    }
    for(const trial of trials.slice(0,32)){
        const {gains}=trial;
        let rows=trial.rows,proposal=checked(rows,gains);
        if(!proposal)continue;
        // Undo each unnecessary substitution, rechecking the whole block.
        for(const [from,to] of relief){
            const restored=rows.map(rs=>rs.map(r=>r.optionId===to?{...r,optionId:from}:r));
            const simpler=safe(restored)&&checked(restored,gains);
            if(simpler){rows=restored;proposal=simpler;}
        }
        for(const [i,w] of proposal.weeks.entries()){
            w.evidence={...w.evidence,directCurlGain:gains[i],
                curlChanges:rows[i].flatMap((r,j)=>{
                    const before=weeks[i].rows[j];
                    return before?.optionId===r.optionId&&before.sets===r.sets?[]:
                        [{from:before?.optionId??null,to:r.optionId,before:before?.sets??0,after:r.sets}];
                })};
        }
        return {...base,proposal};
    }
    function coordinated(rows,gains){
        if(!safe(rows))return null;
        // Keep at least one compound vertical pull and preserve every
        // muscle and regional ledger even when changing movement patterns.
        const compoundPull=r=>{
            const e=defs.get(visits.get(r.optionId).exerciseId);
            return e.flags.compound&&e.movementFamily==='vertical_pull';
        };
        if(rows.some(rs=>!rs.some(compoundPull)))return null;
        // Check new exposures for every muscle, not just curls. A
        // first trap visit is fine, an additional adjacent one is not.
        const exposures=rs=>input.days.map(d=>{
            const active=new Set();
            for(const r of rs){
                const v=visits.get(r.optionId);
                if(v.dayId===d.id)for(const [muscle,c] of Object.entries(credits(v)))
                    if(c.credit>=.5)active.add(muscle);
            }
            return active;
        });
        const priorDays=weeks.flatMap(w=>exposures(w.rows)),nextDays=rows.flatMap(exposures);
        for(const [i,day] of nextDays.entries()){
            const j=(i+1)%nextDays.length;
            for(const muscle of day)if(nextDays[j].has(muscle)&&
                !(priorDays[i].has(muscle)&&priorDays[j].has(muscle)))return null;
        }
        const built=reconstructPriorityBlock(policy.contract,rows);
        if(built.status!=='cycle_constructed_for_review')return null;
        for(const [i,w] of built.proposal.weeks.entries()){
            const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            for(const t of weeks[i].audit.ledgers){
                const next=ledger.get(t.id);
                const minimum=t.id==='pattern.vertical_pull'?Math.max(t.min,t.preferred):t.actual;
                if(!next||next.preferred!==t.preferred||next.min<t.min||next.actual<minimum||
                    (t.id==='direct.biceps'&&next.actual<t.actual+1000*gains[i]))return null;
            }
            const share=mix(rows[i]);
            // One conventional set may become part of a two-set hammer
            // visit only if the direct total rises and both grips remain.
            if(share[1]<priorMix[i][1]||share[0]<Math.max(Math.min(2,priorMix[i][0]),priorMix[i][0]-1))return null;
            if(block.weeks[i].days.some(d=>rows[i].filter(r=>{
                const v=visits.get(r.optionId);
                return v.dayId===d.id&&defs.get(v.exerciseId).flags.compound;
            }).length<(d.minCompoundVisits??0)))return null;
            if(i&&built.proposal.weeks[i-1].audit.ledgers.some(t=>ledger.get(t.id)?.actual<t.actual))return null;
            const prior=new Map(weeks[i].rows.map(r=>[r.optionId,r.sets]));
            const next=new Map(rows[i].map(r=>[r.optionId,r.sets]));
            const changes=[...new Set([...prior.keys(),...next.keys()])].filter(id=>prior.get(id)!==next.get(id));
            w.evidence={...weeks[i].evidence,directCurlGain:gains[i],brachialisSets:share[1],
                coordinatedChanges:changes.map(id=>({optionId:id,before:prior.get(id)??0,after:next.get(id)??0}))};
        }
        return {...base,proposal:built.proposal};
    }
    // With one Pull day, trade row assistance for direct work without
    // giving up lat or upper-back sets. Move a hinge set only between
    // existing hinge days. Relocate hip extension to the remaining hinge
    // exposure when the Legs glute ceiling would otherwise bind.
    if(threeDay&&homes.length===1){
        const day=homes[0].id;
        const on=(d,line)=>current.find(v=>v.dayId===d&&v.exclusiveGroup===line);
        const row=on(day,'lat_biased_horizontal_pull'),hinge=on(day,'hip_hinge');
        const rear=on(day,'rear_delt');
        const lighter=rear&&available.find(v=>v.dayId===day&&v.exclusiveGroup===rear.exclusiveGroup&&fatigue(v).systemic<fatigue(rear).systemic&&credits(v).back?.credit>=credits(rear).back?.credit);
        if(row&&hinge)for(const other of input.days.filter(d=>d.id!==day)){
            const dest=on(other.id,'hip_hinge'),hip=on(other.id,'hip_extension');
            if(!dest||!hip||dest.exerciseId!==hinge.exerciseId)continue;
            const replacement=available.find(a=>a.dayId===day&&a.exclusiveGroup===hip.exclusiveGroup&&
                !roster.has(a.id)&&fatigue(a).grip<fatigue(hip).grip&&credits(a).glutes?.credit===1);
            if(!replacement)continue;
            for(const alt of available.filter(a=>a.dayId===day&&a.exclusiveGroup===row.exclusiveGroup&&
                a.role===row.role&&credits(a).biceps?.credit<credits(row).biceps?.credit)){
                for(const arm of current.filter(v=>v.dayId===day&&curl(v))){
                    const gains=weeks.map((w,i)=>Math.min(gaps[i],Math.floor(w.rows.find(r=>r.optionId===row.id).sets*
                        (credits(row).biceps.credit-credits(alt).biceps.credit))));
                    if(!gains.every(Boolean))continue;
                    for(const shift of [1,2]){
                        const rows=weeks.map((w,i)=>w.rows.map(r=>{
                            const change=r.optionId===arm.id?gains[i]:r.optionId===hinge.id?-shift:r.optionId===dest.id?shift:0;
                            const id=r.optionId===row.id?alt.id:r.optionId===hip.id?replacement.id:
                                lighter&&rear.id===r.optionId?lighter.id:relief.get(r.optionId)??r.optionId;
                            return {optionId:id,sets:r.sets+change};
                        }));
                        const result=coordinated(rows,gains);
                        if(result)return result;
                    }
                }
            }
        }
    }
    // Rebalance two existing pull exposures. Keep the compound vertical
    // pull on the first day. Replace its counterpart only if a row and
    // pullovers restore both back regions and a shrug restores trap work.
    if(threeDay&&homes.length===2){
        const [upper,lower,full]=input.days.map(d=>d.id);
        const on=(day,line)=>current.find(v=>v.dayId===day&&v.exclusiveGroup===line);
        const pick=(day,line,filter)=>available.find(v=>v.dayId===day&&v.exclusiveGroup===line&&
            !roster.has(v.id)&&!defs.get(v.exerciseId).flags.barbell&&filter(v));
        const first=on(upper,'vertical_pull'),second=on(full,'vertical_pull'),row=on(full,'horizontal_pull');
        const curlSlot=on(upper,'elbow_flexion'),tri=on(upper,'elbow_extension'),over=on(lower,'elbow_extension_overhead');
        const hip=on(lower,'hip_extension'),knee=on(lower,'knee_flexion');
        const sides=[upper,full].map(d=>on(d,'lateral_raise'));
        const lat=[upper,full].map(d=>on(d,'shoulder_extension'));
        const raises=[upper,full].map(d=>pick(d,'vertical_press',v=>credits(v).side_delts?.credit===1&&v.role==='hypertrophy_isolation'));
        const straight=pick(full,'vertical_pull',v=>!defs.get(v.exerciseId).flags.compound&&credits(v).back?.credit===1);
        const hammer=pick(upper,'elbow_flexion_neutral',biased);
        const shrug=pick(upper,'shrug',v=>credits(v).traps?.credit===1);
        const cheaper=knee&&pick(lower,'knee_flexion',v=>fatigue(v).systemic<fatigue(knee).systemic);
        if([first,second,row,curlSlot,tri,over,hip,knee,...sides,...lat,...raises,straight,hammer,shrug,cheaper].every(Boolean)&&
            defs.get(first.exerciseId).flags.compound&&credits(second).traps&&relief.has(hip.id)&&
            !on(upper,'elbow_flexion_neutral')&&!on(upper,'shrug')&&sides.every(v=>!on(v.dayId,'vertical_press'))){
            for(const gain of [2,1]){
                if(gaps.some(g=>g<gain))continue;
                const rows=weeks.map(w=>{
                    const counts=new Map(w.rows.map(r=>[r.optionId,r.sets]));
                    const add=(v,n)=>counts.set(v.id,(counts.get(v.id)??0)+n);
                    const swap=(v,id,n=counts.get(v.id))=>{counts.delete(v.id);counts.set(id,n);};
                    swap(second,straight.id,straight.minimumVisitSets);
                    swap(hip,relief.get(hip.id));
                    swap(knee,cheaper.id);
                    add(row,1);
                    add(shrug,shrug.minimumVisitSets);
                    add(hammer,hammer.minimumVisitSets);
                    add(curlSlot,gain-hammer.minimumVisitSets);
                    // Replace the secondary chest credit on the extension
                    // with pullover work on the same two back days.
                    const moved=counts.get(tri.id);
                    counts.delete(tri.id);add(over,moved);
                    const shift=Math.min(moved,lat[0].maximumSets-counts.get(lat[0].id));
                    add(lat[0],shift);add(lat[1],moved-shift);
                    const lateral=counts.get(sides[0].id)+counts.get(sides[1].id);
                    for(const v of [...raises,sides[0]])counts.set(v.id,v.minimumVisitSets);
                    counts.set(sides[1].id,Math.max(sides[1].minimumVisitSets,lateral-
                        counts.get(sides[0].id)-counts.get(raises[0].id)-counts.get(raises[1].id)));
                    return [...counts].map(([optionId,sets])=>({optionId,sets}));
                });
                const result=coordinated(rows,weeks.map(()=>gain));
                if(result)return result;
            }
        }
    }
    // Coordinated transfer on a three-day block. A lower-grip pulldown
    // can lose trap credit, so reserve a shrug on the same day. Free the
    // slot by moving extension work to a day already training triceps.
    if(threeDay){
        const on=(day,line)=>current.find(v=>v.dayId===day&&v.exclusiveGroup===line);
        const swaps=(v,filter)=>available.filter(a=>!roster.has(a.id)&&a.dayId===v.dayId&&
            a.exclusiveGroup===v.exclusiveGroup&&a.role===v.role&&a.pairedGroup===v.pairedGroup&&
            !defs.get(a.exerciseId).flags.barbell&&filter(a));
        for(const pull of current.filter(v=>v.exclusiveGroup==='vertical_pull'&&credits(v).traps)){
            const day=pull.dayId,arm=on(day,'elbow_flexion'),tri=on(day,'elbow_extension'),raise=on(day,'lateral_raise');
            if(!arm||!tri||!raise||on(day,'elbow_flexion_neutral')||on(day,'shrug'))continue;
            const alt=swaps(pull,a=>fatigue(a).grip<fatigue(pull).grip&&credits(a).back?.credit===1)[0];
            const lighter=swaps(raise,a=>fatigue(a).shoulder<fatigue(raise).shoulder)[0];
            const add=line=>available.find(v=>v.dayId===day&&v.exclusiveGroup===line&&!roster.has(v.id)&&
                !defs.get(v.exerciseId).flags.barbell&&v.role==='hypertrophy_isolation');
            const hammer=add('elbow_flexion_neutral'),shrug=add('shrug');
            if(!alt||!lighter||!hammer||!biased(hammer)||!shrug)continue;
            for(const other of input.days.filter(d=>d.id!==day)){
                const ext=on(other.id,'elbow_extension'),over=on(other.id,'elbow_extension_overhead');
                if(!ext||!over)continue;
                for(let cap=hammer.maximumSets;cap>0;cap--){
                    const gains=gaps.map(g=>Math.min(g,cap));
                    if(!gains.every(Boolean))continue;
                    const rows=weeks.map((w,i)=>{
                        const sets=v=>w.rows.find(r=>r.optionId===v.id).sets;
                        const moved=Math.min(sets(tri),over.maximumSets-sets(over));
                        const n=Math.max(hammer.minimumVisitSets,gains[i]);
                        const changes=new Map([[over.id,moved],[ext.id,sets(tri)-moved],[arm.id,gains[i]-n]]);
                        const replace=new Map([...relief,[pull.id,alt.id],[raise.id,lighter.id]]);
                        return [...w.rows.filter(r=>r.optionId!==tri.id).map(r=>({optionId:replace.get(r.optionId)??r.optionId,
                            sets:r.sets+(changes.get(r.optionId)??0)})),{optionId:shrug.id,sets:shrug.minimumVisitSets},{optionId:hammer.id,sets:n}];
                    });
                    const result=coordinated(rows,gains);
                    if(result)return result;
                }
            }
        }
    }
    return base;
}
// Rebalance the whole block, never just the weeks with spare time. A
// unilateral squat can carry the squat pattern while extensions preserve
// quad volume. Split the hip and quad accessories with Push, then use the
// released Legs time for a second chest visit. Requires a dated review.
function addTimedChest(contract,base,defs){
    const weeks=base.proposal.weeks,policies=contract.blocks.flatMap(b=>b.weeks);
    const rows=[],evidence=[],needed=new Map();
    for(const w of weeks){
        const t=w.audit.ledgers.find(t=>t.id==='fractional.chest');
        if(!w.evidence.timedTransfer||!t)return base;
        needed.set(w.blockId,Math.max(needed.get(w.blockId)??0,Math.ceil((t.preferred-t.actual)/1000)));
    }
    for(const [i,w] of weeks.entries()){
        const {days,visits}=policies[i],[push,,legs]=days;
        const byId=new Map(visits.map(v=>[v.id,v])),counts=new Map(w.rows.map(r=>[r.optionId,r.sets]));
        const selected=w.rows.map(r=>byId.get(r.optionId));
        const get=(day,line)=>selected.find(v=>v?.dayId===day.id&&v.exclusiveGroup===line);
        const fly=get(push,'chest_adduction'),squat=get(legs,'squat'),lunge=get(legs,'lunge');
        const quad=get(legs,'knee_extension'),hip=get(legs,'hip_extension'),glute=get(legs,'hip_abduction');
        const tri=get(push,'elbow_extension'),over=get(legs,'elbow_extension_overhead');
        const editable=v=>v&&!v.requiredSets&&!v.balanceProtected&&!v.reviewedRestSeconds&&!v.exposure&&
            !v.amplifier&&!v.percentage&&v.progressionSelection?.source==='auto'&&!defs.get(v.exerciseId)?.custom;
        if(![fly,squat,lunge,quad,hip,glute,tri,over].every(editable))return base;
        const match=(day,id)=>visits.find(v=>v.dayId===day.id&&v.exerciseId===id&&editable(v));
        const q=match(push,quad.exerciseId),h=match(push,hip.exerciseId);
        const a=visits.filter(v=>v.dayId===push.id&&v.exclusiveGroup===fly.exclusiveGroup&&editable(v)&&
            !defs.get(v.exerciseId).flags.barbell&&match(legs,v.exerciseId))
            .sort((x,y)=>defs.get(x.exerciseId).fatigue.systemic-defs.get(y.exerciseId).fatigue.systemic)[0];
        if(!a||!q||!h||!needed.get(w.blockId))return base;
        const b=match(legs,a.exerciseId),gain=Math.max(b.minimumVisitSets,needed.get(w.blockId));
        const kept=Math.max(a.minimumVisitSets,counts.get(fly.id)-2);
        const shifted=counts.get(fly.id)-kept;
        const spare=counts.get(squat.id)-(lunge.maximumSets-counts.get(lunge.id));
        if(spare!==1||shifted<1||gain+shifted>b.maximumSets)return base;
        const changes=new Map([[lunge.id,counts.get(squat.id)-spare],[quad.id,spare-q.minimumVisitSets],
            [hip.id,1-h.minimumVisitSets],[glute.id,-1],[tri.id,-1],[over.id,1]]);
        const trial=[...w.rows.filter(r=>r.optionId!==squat.id&&r.optionId!==fly.id)
            .map(r=>({...r,sets:r.sets+(changes.get(r.optionId)??0)})),
            {optionId:a.id,sets:kept},{optionId:b.id,sets:gain+shifted},
            {optionId:q.id,sets:q.minimumVisitSets},{optionId:h.id,sets:h.minimumVisitSets}];
        rows.push(trial);
        evidence.push({gain,shifted,from:fly.id,to:b.id,consolidated:[squat.id,lunge.id]});
    }
    const built=reconstructPriorityCycle(contract,rows);
    if(built.status!=='cycle_constructed_for_review')return base;
    for(const [i,w] of built.proposal.weeks.entries()){
        const before=weeks[i],ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
        for(const t of before.audit.ledgers){
            const next=ledger.get(t.id);
            // One squat set changes to an extension. The movement must still
            // meet its preferred dose and every muscle keeps its full credit.
            const floor=t.id==='pattern.squat'?Math.max(t.preferred,t.actual-1000):t.actual;
            if(!next||next.preferred!==t.preferred||next.actual<floor||
                (t.id==='direct.chest'&&next.actual<t.actual+1000*evidence[i].gain)||
                (t.id==='fractional.chest'&&next.actual<t.preferred))return base;
        }
        w.evidence={...before.evidence,chestTransfer:evidence[i]};
    }
    return {...base,proposal:built.proposal};
}
// Generated pairs are compiled from the final prescriptions downstream.
// Never count an assumed pairing discount when testing a proposed roster.
function optimizePriorityCycle(input,base,options){
    if(base.status!=='cycle_constructed_for_review'||input.visitBalance!=='session_budget_v1'||
        input.allocation||input.predecessorWeek||input.coverageSharePermille||options.personalPhaseSource||
        input.split==='upper_lower_alt'||REPLAY_FIELDS.some(k=>input[k]?.length)||
        input.phases.some(p=>p.pairs?.length||p.exerciseIntents?.length||p.automaticTechniques))return base;
    const original=base.proposal.weeks,defs=new Map(input.catalog.map(e=>[e.id,e]));
    const changes=[];
    let offset=0;
    for(const p of input.phases){
        const start=offset;
        offset+=p.weeks;
        if(!['hypertrophy_accumulation','mixed_accumulation'].includes(p.phase)||p.weeklyVolumeRamp==='flat')continue;
        const weeks=original.slice(start,offset);
        if(weeks.length!==p.weeks||weeks.some(w=>w.blockId!==p.id||w.phase!==p.phase))return base;
        const local={...base,proposal:{weeks}},scope={...input,[cycleTransfer]:input.timedPriority,phases:[p]};
        const next=improveDirectCurls(scope,priorityBlock(scope,local,options),options);
        if(next!==local)changes.push({start,weeks:next.proposal.weeks});
    }
    if(!changes.length||offset!==original.length)return base;
    // Compile with the real phase sequence, including each phase's loading,
    // taper, recovery windows and continuity requirements. Only reopen
    // isolation options that a successful block actually used.
    const extras=changes.flatMap(c=>c.weeks[0].sessions.flatMap(s=>s.exercises.flatMap(e=>{
        const ex=defs.get(e.exerciseId);
        if(!ex||ex.flags.compound)return [];
        return Object.keys(ex.muscles).filter(m=>ex.muscles[m].credit===1&&
            ['high','primary','specialization'].includes(input.athlete.musclePriorities[m])).map(muscle=>({day:s.dayId,muscle}));
    })));
    const chest=input.timedPriority&&input.chestTrial&&input.split==='ppl'&&input.days.length===3&&
        ['high','primary','specialization'].includes(input.athlete.musclePriorities?.chest);
    if(chest)extras.push({day:input.days[2].id,muscle:'chest'},{day:input.days[0].id,muscle:'glutes'});
    const compiled=compileAutomaticIntent({...input,[cycleTransfer]:input.timedPriority,[extraFocus]:extras,[extraCredit]:['chest']},{
        compactPullDoseFallback:!!base.assumptions?.compactPullDosePolicy,
        compactRearDeltFallback:!!(base.assumptions?.compactPullDosePolicy||base.assumptions?.compactShoulderPlacement),
        focusedChestPhaseExperiment:options.focusedChestPhaseExperiment??true});
    if(compiled.status!=='automatic_intent_compiled')return base;
    const policy=compileCyclePolicy(compiled.contract);
    if(policy.status!=='policy_compiled')return base;
    const attempt=selected=>{
        const proposed=original.slice();
        for(const c of selected)proposed.splice(c.start,c.weeks.length,...c.weeks);
        // A different next block can invalidate a spacing check made
        // against the repeated first week of the current block.
        const trains=(session,m)=>session.exercises.some(e=>defs.get(e.exerciseId)?.muscles[m]?.credit>=.5);
        for(let i=1;i<proposed.length;i++){
            if(proposed[i-1].blockId===proposed[i].blockId)continue;
            const adjacent=(weeks,m)=>trains(weeks[i-1].sessions.at(-1),m)&&trains(weeks[i].sessions[0],m);
            if(Object.keys(input.athlete.musclePriorities).some(m=>adjacent(proposed,m)&&!adjacent(original,m)))return null;
        }
        const rebuilt=reconstructPriorityCycle(policy.contract,proposed.map(w=>w.rows));
        if(rebuilt.status!=='cycle_constructed_for_review')return null;
        for(const [i,w] of rebuilt.proposal.weeks.entries()){
            const before=original[i],source=proposed[i];
            const ledgers=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            if(w.phase!==before.phase||w.blockId!==before.blockId||
                before.audit.ledgers.some(t=>!(ledgers.get(t.id)?.actual>=t.actual)||ledgers.get(t.id).preferred<t.preferred)||
                JSON.stringify(w.sessions)!==JSON.stringify(source.sessions))return null;
            w.evidence=source.evidence;
        }
        return {...base,proposal:rebuilt.proposal};
    };
    const joint=attempt(changes);
    if(joint&&chest)return addTimedChest(policy.contract,joint,defs);
    if(joint||changes.length===1)return joint??base;
    let best=base;
    const kept=[];
    for(const c of changes){
        const trial=attempt([...kept,c]);
        if(trial){kept.push(c);best=trial;}
    }
    return best;
}
// A step onto a bench is distinct from a stationary split squat. Only
// open that line during a reviewed substitution, never in the initial fill.
const stepTrial=Symbol('step-up transfer');
function improveLowerCoverage(input,base,options){
    if(base.status!=='cycle_constructed_for_review'||input.split!=='upper_lower'||input.days.length!==3||
        input.visitBalance!=='session_budget_v1'||input.phases.length!==1||input.allowSupersets||
        input.predecessorWeek||options.personalPhaseSource||input.allocation||input.coverageSharePermille||
        REPLAY_FIELDS.some(k=>input[k]?.length))return base;
    const phase=input.phases[0],weeks=base.proposal.weeks;
    if(phase.phase!=='hypertrophy_accumulation'||phase.anchors?.length||phase.exerciseIntents?.length||
        phase.pairs?.length||phase.automaticTechniques||phase.directSessionCaps)return base;
    const ham=w=>w.audit.ledgers.find(t=>t.id==='fractional.hamstrings');
    if(!weeks.every(w=>ham(w)&&ham(w).actual<Math.floor(ham(w).preferred/1000)*1000))return base;
    const compiled=compileAutomaticIntent({...input,[stepTrial]:true});
    if(compiled.status!=='automatic_intent_compiled')return base;
    const policy=compileCyclePolicy(compiled.contract);
    if(policy.status!=='policy_compiled')return base;
    const block=policy.contract.blocks[0],defs=new Map(input.catalog.map(e=>[e.id,e]));
    const mutable=v=>v&&!v.requiredSets&&!v.reviewedRestSeconds&&!v.balanceProtected&&!v.amplifier&&
        !v.exposure&&!v.percentage&&v.progressionSelection?.source==='auto'&&!defs.get(v.exerciseId)?.custom;
    const day=input.days.find(d=>d.intent==='lower')?.id;
    const used=new Set(weeks[0].rows.map(r=>r.optionId));
    const find=(line,selected)=>block.weeks[0].visits.find(v=>v.dayId===day&&v.exclusiveGroup===line&&
        used.has(v.id)===selected&&mutable(v));
    const from=find('squat',true),partner=find('lunge',true),step=find('step_up',false);
    if(!from||!partner||!step||partner.exerciseId!=='bulgarian'||!weeks.every(w=>
        w.rows.length===used.size&&w.rows.every(r=>used.has(r.optionId)))||!block.weeks.every(w=>
        [from,partner,step].every(v=>mutable(w.visits.find(o=>o.id===v.id)))))return base;
    const fatigue=v=>defs.get(v.exerciseId).fatigue;
    if(![step,partner].every(v=>Object.keys(fatigue(from)).every(k=>fatigue(v)[k]<=fatigue(from)[k])))return base;
    for(let moved=0;moved<=1;moved++){
        const rows=weeks.map(w=>w.rows.map(r=>({optionId:r.optionId===from.id?step.id:r.optionId,
            sets:r.sets+(r.optionId===from.id?-moved:r.optionId===partner.id?moved:0)})));
        const built=reconstructPriorityBlock(policy.contract,rows);
        if(built.status!=='cycle_constructed_for_review')continue;
        if(!built.proposal.weeks.every((w,i)=>{
            const before=weeks[i],ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            if(!before.rows.some(r=>r.optionId===from.id)||!before.rows.some(r=>r.optionId===partner.id)||
                ham(w).actual<=ham(before).actual||w.audit.workingSets!==before.audit.workingSets)return false;
            return before.audit.ledgers.every(t=>ledger.get(t.id)?.preferred===t.preferred&&
                (t.id.startsWith('fatigue.')?ledger.get(t.id).actual<=t.actual:ledger.get(t.id).actual>=t.actual));
        }))continue;
        for(const [i,w] of built.proposal.weeks.entries())w.evidence={...weeks[i].evidence,...w.evidence,
            lowerCoverage:{from:from.id,to:step.id,partner:partner.id,moved}};
        return {...base,proposal:built.proposal};
    }
    return base;
}
// A second construction for otherwise rejected novice weeks. Reserve a
// press and row on both days, alternating the first lower-body pattern.
// Retain the ordinary prescription on any failure, including a strict
// weekly audit failure even when the session allocator allows limited work.
const compactFull=Symbol('two-day compound reservation');
function retryFullBody(input,base,options){
    if(base.status!=='cycle_constructed_for_review'||input.split!=='full_body'||input.days.length!==2||
        input.athlete.experience!=='novice'||input.visitBalance!=='session_budget_v1'||
        input.phases.length!==1||input.allowSupersets||input.predecessorWeek||options.personalPhaseSource||
        input.allocation||REPLAY_FIELDS.some(k=>input[k]?.length))return base;
    const phase=input.phases[0];
    if(phase.phase!=='hypertrophy_accumulation'||phase.anchors?.length||phase.exerciseIntents?.length||
        phase.pairs?.length||phase.automaticTechniques||phase.directSessionCaps)return base;
    if(phase.reviewedRestChoices?.length||input.days.some(d=>d.equipmentOverride)||!compactWeekMayFit(input))return base;
    const preferences={...input.athlete,split:input.split,equipment:input.equipment,
        excludedExerciseIds:input.excludedExerciseIds,allowBodyweight:input.allowBodyweight};
    const check=result=>auditProgram({...result.proposal,preferences},input.catalog,
        {limits:input.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds}))});
    if(!check(base).violations.length)return base;
    const candidate=planWithSessionFallbacks({...input,[compactFull]:true},options);
    return candidate.status==='cycle_constructed_for_review'&&!check(candidate).violations.length?candidate:base;
}
// Keep every original set. Try the weaker side on days already training it,
// first across existing lifts, then with a new isolation on an existing day.
function repairBalance(input,base,options,defs){
    const phase=input.phases[0],weeks=base.proposal.weeks;
    if(input.phases.length!==1||phase.phase!=='hypertrophy_accumulation'||phase.anchors?.length||
        phase.directSessionCaps||weeks.length!==phase.weeks)return base;
    const preferences={...input.athlete,split:input.split,equipment:input.equipment,
        excludedExerciseIds:input.excludedExerciseIds,allowBodyweight:input.allowBodyweight};
    const limits=input.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds}));
    const audit=plan=>auditProgram({...plan,preferences},input.catalog,{limits});
    const review=audit(base.proposal),issues=review.violations;
    const balance=issues.find(v=>v.rule==='WEEK_PUSH_PULL_BALANCE');
    const gap=!balance&&issues[0];
    if(!balance&&(!gap||![3,4].includes(input.days.length)||
        !['WEEK_ONCE_A_WEEK','WEEK_MUSCLE_LOW','WEEK_FOCUS_BELOW_TARGET'].includes(gap.rule)||
        issues.some(v=>v.rule!==gap.rule||v.muscle!==gap.muscle)))return base;
    const muscle=gap?gap.muscle:balance.push<balance.pull?'chest':'back';
    const excess=v=>v.rule==='WEEK_MUSCLE_HIGH'&&v.muscle==='upper_back';
    const regional=issues.some(excess);
    if(regional&&(input.split!=='full_body'||input.days.length!==3||muscle!=='chest'||
        preferences.musclePriorities?.upper_back||preferences.musclePriorities?.lats||
        !weeks.every((_,i)=>issues.some(v=>excess(v)&&v.week===i+1))))return base;
    if(!gap&&issues.some(v=>!excess(v)&&(v.rule!=='WEEK_PUSH_PULL_BALANCE'||
        (v.push<v.pull)!==(muscle==='chest'))))return base;
    const compiled=compileAutomaticIntent(input,{focusedChestPhaseExperiment:options.focusedChestPhaseExperiment??true});
    if(compiled.status!=='automatic_intent_compiled')return base;
    const policy=compileCyclePolicy(compiled.contract);
    if(policy.status!=='policy_compiled')return base;
    const visits=policy.contract.blocks[0].weeks.map(w=>new Map(w.visits.map(v=>[v.id,v])));
    const counts=weeks.map(w=>new Map(w.rows.map(r=>[r.optionId,r.sets])));
    const mutable=(v,allowRow=false)=>v&&!v.requiredSets&&!v.reviewedRestSeconds&&!v.balanceProtected&&!v.amplifier&&
        !v.exposure&&!v.percentage&&(!v.pairedGroup||(allowRow&&v.pairedGroup==='upper_back_row'))&&
        v.progressionSelection?.source==='auto';
    if(gap)return exchangeBalanceWork({base,policy:policy.contract,visits,counts,defs,mutable,audit,review,limits,gap});
    const existing=[],extra=[];
    for(const v of visits[0].values()){
        const ex=defs.get(v.exerciseId),used=counts[0].has(v.id);
        if(!ex||ex.custom||ex.muscles[muscle]?.role!=='primary'||!visits.every((m,i)=>
            mutable(m.get(v.id))&&m.get(v.id).exerciseId===v.exerciseId&&counts[i].has(v.id)===used))continue;
        if(!used&&(ex.flags.barbell||ex.flags.compound||!weeks.every(w=>w.sessions.find(s=>s.dayId===v.dayId)
            ?.exercises.some(e=>defs.get(e.exerciseId)?.muscles[muscle]?.role==='primary'))))continue;
        (used?existing:extra).push(v);
    }
    const rank=(a,b)=>defs.get(a.exerciseId).fatigue.systemic-defs.get(b.exerciseId).fatigue.systemic||order(a.id,b.id);
    existing.sort(rank);
    // Give each existing lift first use of the budget in turn. A new
    // isolation must fit its minimum visit in every week of the block.
    const orders=existing.map(v=>[v,...existing.filter(x=>x!==v)]);
    for(const v of extra.sort(rank).slice(0,6))orders.push([v]);
    if(!regional)for(const slots of orders.slice(0,12)){
        const floor=new Map(),rows=[],changes=[];
        for(const [i,w] of weeks.entries()){
            const dose=review.weeks[i].muscles,delta=new Map(),seconds=new Map();
            const total=m=>(dose[m]?.sets??0)+[...delta].reduce((n,[id,k])=>
                n+k*(defs.get(visits[i].get(id).exerciseId).muscles[m]?.credit??0),0);
            const unbalanced=()=>pushPullViolation(total('chest'),total('front_delts'),total('back'),backFocused(preferences.musclePriorities));
            // Hold each lift's prior count as the baseline progresses.
            // This estimate only screens trials. Reconstruction prices setup,
            // work and rest, and the independent audit checks the full week.
            // Sets are added only while the week stays unbalanced, so the
            // budget is a ceiling, not a target. Four, not three: a back focus
            // at 20 sets needs push at two thirds of pull, and three pec deck
            // sets left a 90-minute Upper/Lower 0.03 short (Dec 30).
            let budget=4;
            for(const slot of slots){
                const v=visits[i].get(slot.id),before=counts[i].get(v.id)??0;
                const room=seconds.get(v.dayId)??(limits.find(x=>x.dayId===v.dayId).maximumSeconds-
                    w.audit.days.find(d=>d.dayId===v.dayId).seconds);
                const cost=v.activeSeconds+v.restSeconds;
                const min=Math.max(0,(floor.get(v.id)??v.minimumVisitSets)-before);
                const max=Math.min(budget,v.maximumSets-before,Math.floor(room/cost));
                if(min>max){budget=-1;break;}
                let add=min;
                if(add)delta.set(v.id,add);
                while(add<max&&unbalanced())delta.set(v.id,++add);
                floor.set(v.id,before+add);
                seconds.set(v.dayId,room-cost*add);
                budget-=add;
            }
            if(budget<0||unbalanced())break;
            const next=w.rows.map(r=>({optionId:r.optionId,sets:r.sets+(delta.get(r.optionId)??0)}));
            for(const [id,sets] of delta)if(!counts[i].has(id))next.push({optionId:id,sets});
            rows.push(next);
            changes.push(Object.fromEntries(delta));
        }
        if(rows.length!==weeks.length)continue;
        const built=reconstructPriorityCycle(policy.contract,rows);
        if(built.status!=='cycle_constructed_for_review'||audit(built.proposal).violations.length)continue;
        if(!built.proposal.weeks.every((w,i)=>{
            const before=weeks[i],ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            const lifts=new Map(w.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e])));
            return before.blockId===w.blockId&&w.rows.length===rows[i].length&&
                rows[i].every(r=>lifts.get(r.optionId)?.sets===r.sets)&&before.sessions.every(s=>s.exercises.every(e=>{
                const now=lifts.get(e.slotId);
                return now?.exerciseId===e.exerciseId&&now.sets===e.sets+(changes[i][e.slotId]??0)&&
                    samePrescription(now.prescription,e.prescription);
            }))&&before.audit.ledgers.every(t=>{
                const n=ledger.get(t.id);
                return n&&n.preferred===t.preferred&&n.min>=t.min&&n.max===t.max&&
                    (!/^(direct|fractional)\./.test(t.id)||n.actual>=t.actual);
            });
        }))continue;
        built.proposal.weeks.forEach((w,i)=>{w.evidence={...weeks[i].evidence,...w.evidence,balanceSets:changes[i]};});
        return {...base,proposal:built.proposal};
    }
    // A full four-day week makes room the same way as a three-day one
    // (Dec 30: an 85-minute back-focus Upper/Lower had no time for a fly).
    if([3,4].includes(input.days.length)&&muscle==='chest'){
        const exchanged=exchangeBalanceWork({base,policy:policy.contract,visits,counts,defs,mutable,extra,audit,review,limits,regional});
        if(exchanged!==base)return exchanged;
        return trimPullAccessories({base,policy:policy.contract,visits,counts,defs,mutable,audit,review,preferences});
    }
    return base;
}
// Days with no room left for pressing: a week that pulls a little too much
// gives up a set or two of a pulling isolation for a muscle that isn't a focus
// (a rear delt fly that grew from 2 to 4 sets), down to two sets, while every
// muscle stays inside the audit (Dec 30: a 3-day back-focus Upper/Lower at
// 11 pushing sets against 18.5 pulling in weeks 2 to 4).
function trimPullAccessories({base,policy,visits,counts,defs,mutable,audit,review,preferences}){
    const weeks=base.proposal.weeks,focus=m=>['high','primary','specialization'].includes(preferences.musclePriorities?.[m]);
    const rows=[];
    for(const [i,w] of weeks.entries()){
        const dose=review.weeks[i].muscles;
        let chest=dose.chest?.sets??0,front=dose.front_delts?.sets??0,back=dose.back?.sets??0;
        const next=new Map(w.rows.map(r=>[r.optionId,r.sets]));
        const cuts=[...next.keys()].map(id=>visits[i].get(id)).filter(v=>{const ex=defs.get(v?.exerciseId);
            return mutable(v)&&ex&&!ex.flags.compound&&(ex.muscles.back?.credit??0)>0&&
                !Object.entries(ex.muscles).some(([m,c])=>c?.role==='primary'&&(focus(m)||m==='back'));})
            .sort((a,b)=>(defs.get(a.exerciseId).muscles.back.credit)-(defs.get(b.exerciseId).muscles.back.credit)||order(a.id,b.id));
        for(const v of cuts){
            for(let k=0;k<2&&pushPullViolation(chest,front,back,backFocused(preferences.musclePriorities))&&next.get(v.id)>Math.max(2,v.minimumVisitSets??1);k++){
                next.set(v.id,next.get(v.id)-1);back-=defs.get(v.exerciseId).muscles.back.credit;
            }
        }
        if(pushPullViolation(chest,front,back,backFocused(preferences.musclePriorities)))return base;
        rows.push(w.rows.map(r=>({optionId:r.optionId,sets:next.get(r.optionId)})));
    }
    const built=reconstructPriorityCycle(policy,rows);
    if(built.status!=='cycle_constructed_for_review'||audit(built.proposal).violations.length)return base;
    built.proposal.weeks.forEach((w,i)=>{w.evidence={...weeks[i].evidence,...w.evidence,balanceTrim:true};});
    return {...base,proposal:built.proposal};
}

// Tight weeks: use a faster variant to make room locally, or move isolation
// work to that day from another existing exposure. Never invent rest savings.
function exchangeBalanceWork({base,policy,visits,counts,defs,mutable,extra,audit,review,limits,regional,gap}){
    const weeks=base.proposal.weeks,first=visits[0],ids=[...counts[0].keys()];
    if(!counts.every(c=>c.size===ids.length&&ids.every(id=>c.has(id)&&first.has(id))))return base;
    const ex=v=>defs.get(v.exerciseId);
    const axes=['systemic','axial','lowerBack','grip','shoulder','elbow','knee'];
    const eligible=(v,row=false)=>!ex(v).custom&&visits.every(m=>{
        const a=m.get(v.id);
        return a&&a.exerciseId===v.exerciseId&&mutable(a,row===true);
    });
    const old=ids.map(id=>first.get(id)).filter(v=>eligible(v));
    const variants=[...first.values()].filter(v=>!counts[0].has(v.id)&&!ex(v).flags.barbell&&eligible(v));
    const compatible=(v,a)=>a.exclusiveGroup===v.exclusiveGroup&&ex(a).movementFamily===ex(v).movementFamily&&
        Object.entries(ex(v).muscles).every(([m,c])=>ex(a).muscles[m]?.credit>=c.credit&&
            (c.role!=='primary'||ex(a).muscles[m].role==='primary'))&&
        axes.every(k=>ex(a).fatigue[k]<=ex(v).fatigue[k]);
    const fast=[],relief=[];
    for(const v of old)for(const a of variants){
        if(a.dayId!==v.dayId||!compatible(v,a)||
            a.setupSeconds>v.setupSeconds||a.restSeconds>v.restSeconds)continue;
        if(a.setupSeconds<v.setupSeconds&&a.activeSeconds<=v.activeSeconds)fast.push([v,a]);
        else if(a.role===v.role&&a.restSeconds===v.restSeconds&&ex(a).fatigue.shoulder<ex(v).fatigue.shoulder)
            relief.push([v,a]);
    }
    relief.sort(([a,b],[c,d])=>(b.activeSeconds-a.activeSeconds)-(d.activeSeconds-c.activeSeconds));
    const load=(rows,m,k)=>rows.reduce((sum,r)=>sum+r.sets*ex(m.get(r.optionId)).fatigue[k],0);
    let attempts=0;
    function accept(rows,evidence){
        const built=reconstructPriorityCycle(policy,rows);
        if(built.status!=='cycle_constructed_for_review')return null;
        const next=audit(built.proposal);
        if(next.violations.length)return null;
        if(!built.proposal.weeks.every((w,i)=>{
            const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            return Object.entries(review.weeks[i].muscles).every(([m,t])=>{
                const n=next.weeks[i].muscles[m];
                return n&&n.direct>=t.direct&&n.sets>=t.sets&&n.days>=t.days&&n.directDays>=t.directDays;
            })&&weeks[i].audit.ledgers.every(t=>{
                const n=ledger.get(t.id);
                return n&&n.min>=t.min&&n.preferred===t.preferred&&n.max===t.max&&
                    (!/^(direct|fractional)\./.test(t.id)||n.actual>=t.actual)&&
                    (!t.id.startsWith('fatigue.')||n.actual<=t.actual);
            });
        }))return null;
        built.proposal.weeks.forEach((w,i)=>{w.evidence={...weeks[i].evidence,...w.evidence,balanceExchange:evidence};});
        return {...base,proposal:built.proposal};
    }
    if(gap){
        // Fix one diagnosed cause at a time. Prefer a set on an existing
        // exposure. A new isolation must be available throughout the block.
        const focus=gap.muscle,frequency=gap.rule==='WEEK_ONCE_A_WEEK';
        const direct=(v,m)=>ex(v).muscles[m]?.role==='primary';
        const days=m=>new Set(ids.map(id=>first.get(id)).filter(v=>direct(v,m)).map(v=>v.dayId));
        const trained=days(focus);
        const isolations=variants.filter(v=>v.role==='hypertrophy_isolation')
            .sort((a,b)=>ex(a).fatigue.systemic-ex(b).fatigue.systemic||order(a.id,b.id));
        const targets=[...old.filter(v=>direct(v,focus)&&!frequency&&v.role==='hypertrophy_isolation'),
            ...isolations.filter(v=>direct(v,focus)&&trained.has(v.dayId)!==frequency)];
        const easier=old.flatMap(v=>isolations.filter(a=>a.dayId===v.dayId&&compatible(v,a)&&
            v.role===a.role&&a.restSeconds===v.restSeconds&&ex(a).fatigue.elbow<ex(v).fatigue.elbow)
            .map(a=>[v,a]));
        let screened=0;
        for(const target of targets.slice(0,8)){
            const fresh=!counts[0].has(target.id);
            if(frequency&&!fast.some(([v])=>v.dayId===target.dayId))continue;
            const offsets=frequency?easier.filter(([v])=>direct(v,focus)):relief;
            for(const [from,to] of fast.slice(0,4)){
                // If the added work cannot fit, move spare isolation sets
                // onto the day freed by the shorter setup. Retain both days.
                const moves=[null];
                if(from.dayId!==target.dayId)for(const src of old){
                    if(src.dayId!==target.dayId||src.role!=='hypertrophy_isolation'||src===target)continue;
                    const dst=isolations.find(a=>a.dayId===from.dayId&&compatible(src,a));
                    if(dst)moves.push([src,dst]);
                }
                for(const move of moves)for(const offset of [null,...offsets.slice(0,6)])
                for(const elbow of move?[null,...easier.filter(([v])=>ex(v).movementFamily===ex(move[0]).movementFamily).slice(0,4)]:[null]){
                    if(++screened>180)return base;
                    const replacements=[[from,to],offset,elbow].filter(Boolean);
                    const swaps=new Map(replacements.map(([v,a])=>[v.id,a.id]));
                    if(swaps.size!==replacements.length||swaps.has(target.id)||move&&swaps.has(move[0].id))continue;
                    const rows=[];
                    for(const [i,w] of weeks.entries()){
                        const m=visits[i],trial=w.rows.map(r=>({optionId:swaps.get(r.optionId)??r.optionId,
                            sets:r.sets+Number(r.optionId===target.id)}));
                        if(fresh)trial.push({optionId:target.id,sets:m.get(target.id).minimumVisitSets});
                        if(move){
                            const [src,dst]=move,donor=trial.find(r=>r.optionId===src.id);
                            const sets=m.get(dst.id).minimumVisitSets;
                            if(donor.sets<=m.get(src.id).minimumVisitSets)break;
                            donor.sets=Math.max(m.get(src.id).minimumVisitSets,donor.sets-sets);
                            trial.push({optionId:dst.id,sets});
                        }
                        if(!axes.every(k=>load(trial,m,k)<=load(w.rows,m,k)))break;
                        rows.push(trial);
                    }
                    if(rows.length!==weeks.length)continue;
                    if(++attempts>12)return base;
                    const result=accept(rows,{swaps:Object.fromEntries(swaps),added:target.id,transfer:move?.map(v=>v.id)??[]});
                    if(result)return result;
                }
            }
        }
        return base;
    }
    if(regional){
        // Only redistribute an audited excess. A second row line is an
        // automatic catalog grouping, never permission to edit a manual pair.
        const rows=ids.map(id=>first.get(id)).filter(v=>ex(v).movementFamily==='horizontal_pull'&&
            v.pairedGroup==='upper_back_row'&&eligible(v,true));
        if(new Set(rows.map(v=>v.dayId)).size<3)return base;
        const pulls=variants.filter(a=>ex(a).movementFamily==='vertical_pull'&&ex(a).flags.compound&&
            ex(a).muscles.back?.credit===1&&ex(a).legacyPart!=='upper_back');
        const rear=variants.filter(a=>ex(a).movementFamily==='rear_delt'&&ex(a).muscles.rear_delts?.credit===1)
            .sort((a,b)=>ex(a).fatigue.shoulder-ex(b).fatigue.shoulder);
        const flies=extra.filter(v=>eligible(v));
        const lighterRear=relief.filter(([v])=>ex(v).movementFamily==='rear_delt');
        // The replacement pulldown must keep the existing rear-delt day.
        // Put the extra chest work on another session with time to spare.
        function* candidates(){
            for(const row of rows){
                const same=v=>v.dayId===row.dayId;
                if(ids.some(id=>same(first.get(id))&&ex(first.get(id)).movementFamily==='vertical_pull'))continue;
                for(const pull of pulls.filter(same))
                for(const [hip,quick] of fast.filter(([v])=>same(v)))
                for(const [source,light] of lighterRear.filter(([v])=>!same(v)))
                for(const restore of rear.filter(same))
                for(const fly of flies.filter(v=>!same(v)))
                    yield {row,pull,hip,quick,source,light,restore,fly};
            }
        }
        let screened=0;
        for(const {row,pull,hip,quick,source,light,restore,fly} of candidates()){
            if(++screened>96)return base;
            const swaps=new Map([[row.id,pull.id],[hip.id,quick.id],[source.id,light.id]]);
            const trial=weeks.map((w,i)=>[
                ...w.rows.map(r=>({optionId:swaps.get(r.optionId)??r.optionId,sets:r.sets})),
                ...[fly,restore].map(v=>({optionId:v.id,sets:visits[i].get(v.id).minimumVisitSets}))]);
            if(!trial.every((rs,i)=>axes.every(k=>load(rs,visits[i],k)<=load(weeks[i].rows,visits[i],k))))continue;
            if(++attempts>12)return base;
            const built=reconstructPriorityCycle(policy,trial);
            if(built.status!=='cycle_constructed_for_review')continue;
            const next=audit(built.proposal);
            if(next.violations.length||!built.proposal.weeks.every((w,i)=>{
                const before=review.weeks[i].muscles,after=next.weeks[i].muscles;
                const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
                return after.upper_back.direct>=before.upper_back.range.target&&
                    after.upper_back.sets<before.upper_back.sets&&
                    after.upper_back.directDays>=2&&after.lats.direct>before.lats.direct&&
                    after.upper_back.direct+after.lats.direct>=before.upper_back.direct+before.lats.direct&&
                    Object.entries(before).every(([m,t])=>m==='upper_back'||(after[m]&&
                        ['sets','direct','days','directDays'].every(k=>after[m][k]>=t[k])))&&
                    weeks[i].audit.ledgers.every(t=>{
                        const n=ledger.get(t.id);
                        if(!n||n.max!==t.max)return false;
                        // Direct regional floors follow the previous reconstructed
                        // week, which no longer contains the overloaded row dose.
                        if(t.id==='direct.upper_back'||t.id==='direct.lats')return n.actual>=n.preferred;
                        return n.min>=t.min&&n.preferred===t.preferred&&
                            (!/^(direct|fractional|region)\./.test(t.id)||t.id==='region.upper_back'||n.actual>=t.actual)&&
                            (!t.id.startsWith('fatigue.')||n.actual<=t.actual);
                    });
            }))continue;
            built.proposal.weeks.forEach((w,i)=>{w.evidence={...weeks[i].evidence,...w.evidence,
                regionalBalance:{swaps:Object.fromEntries(swaps),added:[fly.id,restore.id]}};});
            return {...base,proposal:built.proposal};
        }
        return base;
    }
    for(const [from,to] of fast.slice(0,4))for(const add of extra.filter(v=>eligible(v)).slice(0,6)){
        const moves=[];
        if(from.dayId===add.dayId)moves.push(null);
        else for(const src of old)if(src.dayId===add.dayId&&src.role==='hypertrophy_isolation')
            for(const dst of old)if(dst.dayId===from.dayId&&src.role===dst.role&&compatible(src,dst)&&
                dst.id!==from.id)moves.push([src,dst]);
        for(const move of moves)for(const offset of [null,...relief.slice(0,6)]){
            if(offset&&(offset[0]===from||move?.includes(offset[0])))continue;
            const swaps=new Map([[from.id,to.id]]);
            if(offset)swaps.set(offset[0].id,offset[1].id);
            const rows=[];
            for(const [i,w] of weeks.entries()){
                const m=visits[i],sets=m.get(add.id).minimumVisitSets;
                const delta=new Map();
                if(move){
                    const [src,dst]=move;
                    const slack=limits.find(d=>d.dayId===src.dayId).maximumSeconds-w.audit.days.find(d=>d.dayId===src.dayId).seconds;
                    const cost=add.setupSeconds+sets*add.activeSeconds+(sets-1)*add.restSeconds;
                    const n=Math.max(0,Math.ceil((cost-slack)/(src.restSeconds+src.activeSeconds)));
                    if(n>2||counts[i].get(src.id)-n<m.get(src.id).minimumVisitSets||
                        counts[i].get(dst.id)+n>m.get(dst.id).maximumSets)break;
                    delta.set(src.id,-n);
                    delta.set(dst.id,n);
                }
                const trial=w.rows.map(r=>({optionId:swaps.get(r.optionId)??r.optionId,sets:r.sets+(delta.get(r.optionId)??0)}));
                trial.push({optionId:add.id,sets});
                if(!axes.every(k=>load(trial,m,k)<=load(w.rows,m,k)))break;
                rows.push(trial);
            }
            if(rows.length!==weeks.length)continue;
            if(++attempts>12)return base;
            const result=accept(rows,{swaps:Object.fromEntries(swaps),added:add.id,transfer:move?.map(v=>v.id)??[]});
            if(result)return result;
        }
    }
    return base;
}
// When both presses are anchored and the only fly is capped, distribute
// isolation work across the existing press days. Carry enough direct work
// into strength without changing the taper or adding a pressing exposure.
function bridgeChestDose(input,base,options,defs){
    const [growth,strength,peak]=input.phases;
    if(input.phases.length!==3||input.split!=='ulppl'||!input.allowTricepsOnLower||
        growth.phase!=='hypertrophy_accumulation'||growth.weeklyVolumeRamp==='flat'||
        strength.phase!=='strength_accumulation'||peak.phase!=='peak')return base;
    const original=base.proposal.weeks;
    if(!growth.anchors?.length||growth.weeks+strength.weeks+peak.weeks!==original.length||
        original.some(w=>!w.audit.ledgers.some(t=>t.id==='direct.chest')))return base;
    const preferences={...input.athlete,split:input.split,equipment:input.equipment,
        excludedExerciseIds:input.excludedExerciseIds,allowBodyweight:input.allowBodyweight};
    const limits=input.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds}));
    const audit=plan=>auditProgram({...plan,preferences},input.catalog,{limits});
    const before=audit(base.proposal);
    if(!before.violations.length||before.violations.some(v=>v.rule!=='WEEK_FOCUS_BELOW_TARGET'||
        v.muscle!=='chest'||v.phase!==growth.phase))return base;
    const compiled=compileAutomaticIntent(input,{focusedChestPhaseExperiment:options.focusedChestPhaseExperiment??true});
    if(compiled.status!=='automatic_intent_compiled')return base;
    const policy=compileCyclePolicy(compiled.contract);
    if(policy.status!=='policy_compiled')return base;
    const [h,s]=policy.contract.blocks;
    const visitMaps=policy.contract.blocks.flatMap(b=>b.weeks.map(w=>new Map(w.visits.map(v=>[v.id,v]))));
    if(visitMaps.length!==original.length||original.some((w,i)=>w.rows.some(r=>!visitMaps[i].has(r.optionId))))return base;
    const ex=v=>defs.get(v.exerciseId);
    const available=(block,used)=>block.weeks[0].visits.filter(v=>v.role==='hypertrophy_isolation'&&
        !ex(v).custom&&!ex(v).flags.barbell&&block.weeks.every((_,i)=>{
            const j=i+(block===h?0:growth.weeks),item=visitMaps[j].get(v.id);
            return item&&item.exerciseId===v.exerciseId&&!item.requiredSets&&!item.balanceProtected&&
                !item.reviewedRestSeconds&&!item.amplifier&&!item.pairedGroup&&!item.exposure&&!item.percentage&&
                item.progressionSelection?.source==='auto'&&original[j].rows.some(r=>r.optionId===v.id)===used;
        }));
    const active=available(h,true),choices=available(h,false),heavy=available(s,true),alternatives=available(s,false);
    const chest=v=>ex(v).muscles.chest?.role==='primary';
    const presses=new Set(growth.anchors.filter(a=>ex(a).movementFamily==='horizontal_press').map(a=>a.dayId));
    const fly=active.find(v=>chest(v)&&presses.has(v.dayId)&&original[0].rows.some(r=>r.optionId===v.id&&r.sets===v.maximumSets));
    if(!fly||presses.size<2)return base;
    const axes=['systemic','axial','lowerBack','grip','shoulder','elbow','knee'];
    const lighter=(v,a)=>v.dayId===a.dayId&&v.exclusiveGroup===a.exclusiveGroup&&
        ex(a).movementFamily===ex(v).movementFamily&&ex(a).fatigue.shoulder<ex(v).fatigue.shoulder&&
        axes.every(k=>ex(a).fatigue[k]<=ex(v).fatigue[k]);
    const raises=heavy.filter(v=>ex(v).movementFamily==='lateral_raise');
    const arms=heavy.filter(v=>ex(v).muscles.triceps?.role==='primary'&&
        heavy.some(o=>o!==v&&o.dayId===v.dayId&&ex(o).muscles.triceps?.role==='primary'));
    const load=(rows,m,k)=>rows.reduce((n,r)=>n+ex(m.get(r.optionId)).fatigue[k]*r.sets,0);
    function* proposals(){
        for(const replace of choices.filter(v=>lighter(fly,v)&&chest(v)))
        for(const add of choices.filter(v=>v.exerciseId===replace.exerciseId&&v.dayId!==fly.dayId&&presses.has(v.dayId)))
        for(const arm of arms)
        for(const lower of alternatives.filter(v=>v.exerciseId===arm.exerciseId&&
            input.days.some(d=>d.id===v.dayId&&['legs','lower'].includes(d.intent))))
        for(const bridge of alternatives.filter(v=>v.dayId===arm.dayId&&v.exerciseId===add.exerciseId))
        for(const raise of raises)
        for(const relief of alternatives.filter(v=>lighter(raise,v)))
            yield {replace,add,arm,lower,bridge,raise,relief};
    }
    let tried=0;
    for(const {replace,add,arm,lower,bridge,raise,relief} of proposals()){
        if(++tried>8)break;
        const rows=original.map((w,i)=>{
            const next=w.rows.map(({optionId,sets})=>({optionId,sets}));
            if(w.blockId===growth.id){
                const target=w.audit.ledgers.find(t=>t.id==='direct.chest');
                const prior=next.find(r=>r.optionId===fly.id);
                const gain=Math.max(0,Math.round((target.preferred-target.actual)/1000));
                const count=Math.max(add.minimumVisitSets,gain);
                prior.optionId=replace.id;
                prior.sets+=gain-count;
                next.push({optionId:add.id,sets:count});
            }else if(w.blockId===strength.id){
                next.find(r=>r.optionId===arm.id).optionId=lower.id;
                next.find(r=>r.optionId===raise.id).optionId=relief.id;
                next.push({optionId:bridge.id,sets:bridge.minimumVisitSets});
            }
            return next;
        });
        if(!rows.every((rs,i)=>axes.every(k=>load(rs,visitMaps[i],k)<=load(original[i].rows,visitMaps[i],k))))continue;
        const built=reconstructPriorityCycle(policy.contract,rows);
        if(built.status!=='cycle_constructed_for_review')continue;
        const after=audit(built.proposal);
        if(after.violations.length||!built.proposal.weeks.every((w,i)=>{
            if(w.blockId===peak.id)return JSON.stringify(w.sessions)===JSON.stringify(original[i].sessions);
            const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            return original[i].audit.ledgers.every(t=>{
                const n=ledger.get(t.id);
                return n&&n.max===t.max&&n.min>=t.min&&n.preferred>=t.preferred&&
                    (!/^(direct|fractional|region)\./.test(t.id)||n.actual>=t.actual);
            })&&Object.entries(before.weeks[i].muscles).every(([m,t])=>
                ['sets','direct','days','directDays'].every(k=>after.weeks[i].muscles[m]?.[k]>=t[k]));
        }))continue;
        built.proposal.weeks.forEach((w,i)=>{
            w.evidence={...original[i].evidence,...w.evidence};
            if(w.blockId===growth.id)w.evidence.chestDistribution={from:fly.id,slots:[replace.id,add.id]};
            if(w.blockId===strength.id)w.evidence.strengthBridge={added:bridge.id,transfer:[arm.id,lower.id],replacement:[raise.id,relief.id]};
        });
        return {...base,proposal:built.proposal};
    }
    return base;
}
// Add at most one set per priority on an existing exposure, starting when a direct
// shortfall persists through the end of a building block. Never assume
// pairing savings. Reconstruct the entire cycle, including phase changes.
function fillPriorityRoom(input,base,options,remaining=6,firstMuscle=null){
    if(base.status!=='cycle_constructed_for_review'||input.visitBalance!=='session_budget_v1'||
        input.allocation||input.predecessorWeek||input.coverageSharePermille||options.personalPhaseSource||
        input.timedPriority||REPLAY_FIELDS.some(k=>input[k]?.length)||
        input.phases.some(p=>p.pairs?.length||p.exerciseIntents?.length||p.automaticTechniques||p.reviewedRestChoices?.length))return base;
    const focus=Object.keys(input.athlete.musclePriorities??{}).filter(m=>m!==firstMuscle&&
        ['high','primary','specialization'].includes(input.athlete.musclePriorities[m]));
    if(!focus.length)return base;
    const original=base.proposal.weeks,defs=new Map(input.catalog.map(e=>[e.id,e])),trials=[];
    if(!firstMuscle){
        const bridged=bridgeChestDose(input,base,options,defs);
        if(bridged!==base)return bridged;
        const repaired=repairBalance(input,base,options,defs);
        if(repaired!==base)return repaired;
    }
    for(const p of input.phases){
        if(!['hypertrophy_accumulation','mixed_accumulation'].includes(p.phase))continue;
        const weeks=original.filter(w=>w.blockId===p.id);
        if(!weeks.length||weeks.length!==p.weeks)continue;
        for(const m of focus){
            const gaps=weeks.map(w=>{
                const t=w.audit.ledgers.find(t=>t.id==='direct.'+m);
                const limit=m==='biceps'&&input.split==='ppl'&&input.days.length===3?FLEXIBLE_PPL_CURL_GOAL:Infinity;
                return t?Math.min(limit,Math.round(t.preferred/1000))-t.actual/1000:0;
            });
            const start=gaps.findLastIndex(g=>g<1)+1;
            if(start===weeks.length)continue;
            const gap=Math.min(...gaps.slice(start)),from=weeks[start].absoluteWeek;
            for(const s of weeks[start].sessions)for(const e of s.exercises){
                const ex=defs.get(e.exerciseId);
                if(!ex||ex.custom||ex.muscles[m]?.role!=='primary'||ex.muscles[m].credit!==1||
                    p.anchors?.some(a=>a.dayId===s.dayId&&a.exerciseId===e.exerciseId))continue;
                const cap=input.days.find(d=>d.id===s.dayId)?.maximumSeconds;
                if(!weeks.slice(start).every(w=>{
                    const lift=w.sessions.find(d=>d.dayId===s.dayId)?.exercises.find(x=>x.slotId===e.slotId);
                    return lift?.exerciseId===e.exerciseId&&lift.prescription.progressionSelection?.source==='auto'&&
                        lift.sets<Math.min(5,p.maximumAccessorySets??5)&&w.audit.days.find(d=>d.dayId===s.dayId)?.seconds+
                        lift.activeSeconds+lift.prescription.restSeconds<=cap;
                }))continue;
                trials.push({from,block:p.id,slot:e.slotId,m,gap,stress:ex.fatigue.systemic});
            }
        }
    }
    if(!trials.length)return firstMuscle?base:addPriorityLift(input,base,options,defs);
    const compiled=compileAutomaticIntent(input,{focusedChestPhaseExperiment:options.focusedChestPhaseExperiment??true});
    if(compiled.status!=='automatic_intent_compiled')return base;
    const policy=compileCyclePolicy(compiled.contract);
    if(policy.status!=='policy_compiled')return base;
    const preferences={...input.athlete,split:input.split,equipment:input.equipment,
        excludedExerciseIds:input.excludedExerciseIds,allowBodyweight:input.allowBodyweight};
    const limits=input.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds}));
    for(const {block,slot,m,from} of trials.sort((a,b)=>b.gap-a.gap||a.stress-b.stress||order(a.slot,b.slot)).slice(0,remaining)){
        remaining--;
        const changed=w=>w.blockId===block&&w.absoluteWeek>=from;
        const rows=original.map(w=>w.rows.map(r=>({optionId:r.optionId,sets:r.sets+Number(changed(w)&&r.optionId===slot)})));
        const next=reconstructPriorityCycle(policy.contract,rows);
        if(next.status!=='cycle_constructed_for_review')continue;
        if(!next.proposal.weeks.every((w,i)=>{
            const old=original[i],ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            const lifts=new Map(w.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e])));
            return w.blockId===old.blockId&&w.rows.length===old.rows.length&&old.sessions.every(s=>s.exercises.every(e=>{
                const now=lifts.get(e.slotId);
                return now?.exerciseId===e.exerciseId&&now.sets===e.sets+Number(changed(old)&&e.slotId===slot)&&
                    samePrescription(now.prescription,e.prescription);
            }))&&old.audit.ledgers.every(t=>{
                const n=ledger.get(t.id);
                return n&&n.preferred===t.preferred&&n.min>=t.min&&n.max===t.max&&
                    (!/^(direct|fractional)\./.test(t.id)||n.actual>=t.actual+Number(changed(old)&&t.id==='direct.'+m)*1000);
            });
        }))continue;
        if(auditProgram({...next.proposal,preferences},input.catalog,{limits}).violations.length)continue;
        next.proposal.weeks.forEach((w,i)=>{w.evidence={...original[i].evidence,...w.evidence,
            ...(changed(w)?{[firstMuscle?'secondPrioritySet':'prioritySet']:{muscle:m,slot}}:{})};});
        const improved={...base,proposal:next.proposal};
        // Recompute deficits and headroom after the first addition. Both
        // passes share six reconstruction attempts across the entire cycle.
        return !firstMuscle&&remaining&&focus.length>1
            ?fillPriorityRoom(input,improved,options,remaining,m):improved;
    }
    return firstMuscle?base:addPriorityLift(input,base,options,defs);
}
// A focus muscle whose lifts all sit at their set cap can't follow its rising
// target through a building block: in Haiden's ULPPL, chest on three lifts
// stalled at 13 sets against 14.6 in week 9. Give it one more isolation on a
// day that already trains it, from the block's first week so the roster holds,
// and keep the plan only if its program audit then passes.
function addPriorityLift(input,base,options,defs){
    if(base.status!=='cycle_constructed_for_review')return base;
    const preferences={...input.athlete,split:input.split,equipment:input.equipment,
        excludedExerciseIds:input.excludedExerciseIds,allowBodyweight:input.allowBodyweight,
        ...(input.gripPause?{gripPause:input.gripPause}:{})};
    const limits=input.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds}));
    const audit=plan=>auditProgram({...plan,preferences},input.catalog,{limits});
    const original=base.proposal.weeks,before=audit(base.proposal);
    // A plan that passes can still leave a focus muscle two sets or more
    // under its dose at the end of a building block (biceps flat at 12 against
    // 14 in a 120-minute ULPPL, its Pull day at the session cap).
    const focus=m=>['high','primary','specialization'].includes(input.athlete.musclePriorities?.[m]);
    const short=before.violations.length?[]:original.flatMap((w,i)=>{
        if(!['hypertrophy_accumulation','mixed_accumulation'].includes(w.phase)||original[i+1]?.blockId===w.blockId)return [];
        return w.audit.ledgers.filter(t=>t.id.startsWith('direct.')&&focus(t.id.slice(7))&&t.actual<=Math.round(t.preferred/1000)*1000-2000)
            .map(t=>({rule:'WEEK_FOCUS_BELOW_TARGET',muscle:t.id.slice(7),week:i+1}));
    }).slice(0,1);
    const gaps=before.violations.length?before.violations:short;
    if(!gaps.length||gaps.some(v=>v.rule!=='WEEK_FOCUS_BELOW_TARGET'||v.muscle!==gaps[0].muscle))return base;
    // Every block with a gap takes the lift (a two-phase plan can fall short
    // in both building phases).
    const m=gaps[0].muscle,blocks=new Set(gaps.map(v=>original[v.week-1]?.blockId));
    if(blocks.has(undefined))return base;
    // A dose the lifter reviewed is theirs: the audit's focus target doesn't
    // raise it (focus-volume: a reviewed 6 chest sets).
    if((input.athlete.reviewedDoseBounds??[]).some(b=>b.id==='direct.'+m||b.id==='fractional.'+m))return base;
    // The plan's own visits: a plan the direct-curl pass improved was built
    // from that pass's supplemental curl days, and an accepted curl mix from
    // its turn, so compile those too.
    const curlDays=original.some(w=>w.evidence?.directCurlGain)?input.days.filter(d=>original.every(w=>w.sessions
        .find(s=>s.dayId===d.id)?.exercises.some(e=>defs.get(e.exerciseId)?.muscles.biceps?.credit===1))).map(d=>d.id):[];
    const mixed=base.assumptions?.curlMix?.accepted?{...input,curlMix:base.assumptions.curlMix.turn}:input;
    let policy=null,visitMaps=null;
    for(const extra of curlDays.length?[false,true]:[false]){
        const compiled=compileAutomaticIntent(extra?{...mixed,[extraFocus]:curlDays.map(day=>({day,muscle:'biceps'})),[extraCredit]:['chest']}:mixed,
            {...(extra?{compactPullDoseFallback:!!base.assumptions?.compactPullDosePolicy,
                compactRearDeltFallback:!!(base.assumptions?.compactPullDosePolicy||base.assumptions?.compactShoulderPlacement)}:{}),
                focusedChestPhaseExperiment:options.focusedChestPhaseExperiment??true});
        if(compiled.status!=='automatic_intent_compiled')continue;
        const compiledPolicy=compileCyclePolicy(compiled.contract);
        if(compiledPolicy.status!=='policy_compiled')continue;
        const maps=compiledPolicy.contract.blocks.flatMap(b=>b.weeks.map(w=>new Map(w.visits.map(v=>[v.id,v]))));
        if(maps.length!==original.length||original.some((w,i)=>w.rows.some(r=>!maps[i].has(r.optionId))))continue;
        policy=compiledPolicy;visitMaps=maps;break;
    }
    if(!policy)return base;
    const inBlock=original.map((w,i)=>blocks.has(w.blockId)?i:-1).filter(i=>i>=0),first=inBlock[0];
    const ex=v=>defs.get(v.exerciseId);
    const trains=(i,dayId)=>original[i].rows.some(r=>{const v=visitMaps[i].get(r.optionId);return v.dayId===dayId&&ex(v)?.muscles[m]?.role==='primary';});
    const free=(i,v)=>{const item=visitMaps[i].get(v.id);
        return item&&item.exerciseId===v.exerciseId&&item.dayId===v.dayId&&!item.requiredSets&&!item.amplifier&&!item.pairedGroup&&
            !item.exposure&&!item.percentage&&item.progressionSelection?.source==='auto'&&trains(i,v.dayId)&&
            !original[i].rows.some(r=>{const o=visitMaps[i].get(r.optionId);
                return o.id===v.id||o.dayId===v.dayId&&(o.exerciseId===v.exerciseId||v.exclusiveGroup&&o.exclusiveGroup===v.exclusiveGroup);});};
    const choices=[...visitMaps[first].values()].filter(v=>v.role==='hypertrophy_isolation'&&ex(v)&&!ex(v).custom&&
        ex(v).muscles[m]?.role==='primary'&&ex(v).muscles[m].credit===1&&inBlock.every(i=>free(i,v)))
        .sort((a,b)=>ex(a).fatigue.systemic-ex(b).fatigue.systemic||order(a.id,b.id));
    // The block after the gap bridges from the gap block's last dose (a
    // strength block after a chest-focus building block), so it may take the
    // same lift too, where its own weeks offer it (cycle-dose-bridge). Only
    // for a plan that fails its audit: one that passes keeps its next block.
    const later=add=>!before.violations.length?[]:original.map((w,i)=>i>inBlock.at(-1)&&w.blockId===original[inBlock.at(-1)+1]?.blockId&&free(i,add)?i:-1).filter(i=>i>=0);
    for(const [add,carry] of choices.slice(0,6).flatMap(v=>[[v,false],...(later(v).length?[[v,true]]:[])])){
        const carried=new Set(carry?later(add):[]);
        const rowsWith=extra=>original.map((w,i)=>[...w.rows.map(({optionId,sets})=>({optionId,sets})),
            ...(blocks.has(w.blockId)||carried.has(i)?[{optionId:add.id,sets:extra[i]}]:[])]);
        let extra=original.map(()=>add.minimumVisitSets),built=reconstructPriorityCycle(policy.contract,rowsWith(extra));
        // Where the plan still fails its audit, the added lift climbs with
        // the block: a week a set or more under the muscle's dose gives it one
        // more set, up to its maximum (a chest focus climbing from 11 to 15
        // sets over ten weeks).
        for(let pass=0;pass<4&&built.status==='cycle_constructed_for_review'&&audit(built.proposal).violations.length;pass++){
            const next=extra.map((n,i)=>{if(!blocks.has(original[i].blockId))return n;
                const t=built.proposal.weeks[i].audit.ledgers.find(t=>t.id==='direct.'+m);
                return t&&t.preferred-t.actual>=1000?Math.min(add.maximumSets,n+1):n;});
            if(next.every((n,i)=>n===extra[i]))break;
            const trial=reconstructPriorityCycle(policy.contract,rowsWith(next));
            if(trial.status!=='cycle_constructed_for_review')break;
            extra=next;built=trial;
        }
        if(built.status!=='cycle_constructed_for_review'||audit(built.proposal).violations.length)continue;
        // Every other muscle keeps its work.
        if(!built.proposal.weeks.every((w,i)=>{const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            return original[i].audit.ledgers.every(t=>!/^(direct|fractional)\./.test(t.id)||ledger.get(t.id)?.actual>=t.actual);}))continue;
        built.proposal.weeks.forEach((w,i)=>{w.evidence={...original[i].evidence,...w.evidence,
            ...(blocks.has(w.blockId)?{priorityLift:{muscle:m,added:add.id}}:{})};});
        return {...base,proposal:built.proposal};
    }
    // No new lift fits under the muscle's ceiling (two sets of a pullover put
    // a back focus at 19 of 18.9): one more set on a lift the plan already
    // has for it, in every week of the block (Dec 30: a 3-day 85-minute Full
    // Body with a back focus at 17 of 18).
    const own=[...visitMaps[first].values()].filter(v=>ex(v)&&!ex(v).custom&&ex(v).muscles[m]?.role==='primary'&&ex(v).muscles[m].credit===1&&
        inBlock.every(i=>{const item=visitMaps[i].get(v.id),row=original[i].rows.find(r=>r.optionId===v.id);
            return item&&row&&!item.requiredSets&&!item.amplifier&&!item.exposure&&!item.percentage&&item.progressionSelection?.source==='auto'&&row.sets<item.maximumSets;}))
        .sort((a,b)=>ex(a).fatigue.systemic-ex(b).fatigue.systemic||order(a.id,b.id));
    for(const v of own.slice(0,6)){
        const rows=original.map(w=>w.rows.map(({optionId,sets})=>({optionId,sets:sets+Number(blocks.has(w.blockId)&&optionId===v.id)})));
        const built=reconstructPriorityCycle(policy.contract,rows);
        if(built.status!=='cycle_constructed_for_review'||audit(built.proposal).violations.length)continue;
        if(!built.proposal.weeks.every((w,i)=>{const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            return original[i].audit.ledgers.every(t=>!/^(direct|fractional)\./.test(t.id)||ledger.get(t.id)?.actual>=t.actual);}))continue;
        built.proposal.weeks.forEach((w,i)=>{w.evidence={...original[i].evidence,...w.evidence,
            ...(blocks.has(w.blockId)?{priorityLift:{muscle:m,raised:v.id}}:{})};});
        return {...base,proposal:built.proposal};
    }
    // Or the new lift with one set fewer on another of the muscle's lifts,
    // so the muscle gains one set and the other's region keeps its ceiling
    // (that Full Body: a pullover for the lats, one row set fewer for an
    // upper back at its 13.4).
    const trims=[...visitMaps[first].values()].filter(v=>ex(v)&&ex(v).muscles[m]?.role==='primary'&&ex(v).muscles[m].credit===1&&
        inBlock.every(i=>{const item=visitMaps[i].get(v.id),row=original[i].rows.find(r=>r.optionId===v.id);
            return item&&row&&!item.requiredSets&&!item.amplifier&&!item.exposure&&!item.percentage&&item.progressionSelection?.source==='auto'&&row.sets>Math.max(2,item.minimumVisitSets??1);}))
        .sort((a,b)=>order(a.id,b.id));
    for(const add of choices.slice(0,4))for(const cut of trims){
        if(cut.dayId===add.dayId&&cut.exerciseId===add.exerciseId)continue;
        const rows=original.map(w=>[...w.rows.map(({optionId,sets})=>({optionId,sets:sets-Number(blocks.has(w.blockId)&&optionId===cut.id)})),
            ...(blocks.has(w.blockId)?[{optionId:add.id,sets:add.minimumVisitSets}]:[])]);
        const built=reconstructPriorityCycle(policy.contract,rows);
        if(built.status!=='cycle_constructed_for_review'||audit(built.proposal).violations.length)continue;
        // Every other muscle keeps its work, the trimmed lift's own aside.
        const others=new Set(Object.keys(ex(cut).muscles).filter(k=>ex(cut).muscles[k]?.credit>0&&k!==m));
        if(!built.proposal.weeks.every((w,i)=>{const ledger=new Map(w.audit.ledgers.map(t=>[t.id,t]));
            return original[i].audit.ledgers.every(t=>!/^(direct|fractional)\./.test(t.id)||others.has(t.id.split('.')[1])||ledger.get(t.id)?.actual>=t.actual);}))continue;
        built.proposal.weeks.forEach((w,i)=>{w.evidence={...original[i].evidence,...w.evidence,
            ...(blocks.has(w.blockId)?{priorityLift:{muscle:m,added:add.id,trimmed:cut.id}}:{})};});
        return {...base,proposal:built.proposal};
    }
    return base;
}
function planAutomaticCycleSearch(input,options={}){
    if(input?.trapEmphasis===undefined){
        const ordinary=planWithSessionFallbacks(input,options);
        if(input?.phases?.length>1)return fillPriorityRoom(input,optimizePriorityCycle(input,ordinary,options),options);
        const baseline=retryFullBody(input,priorityBlock(input,ordinary,options),options);
        return fillPriorityRoom(input,improveLowerCoverage(input,improveDirectCurls(input,baseline,options),options),options);
    }
    const {trapEmphasis,...base}=input;
    if(!['elevation','retraction'].includes(trapEmphasis))return fail('INVALID_TRAP_EMPHASIS');
    const reference=planWithSessionFallbacks(base,options);
    if(reference.status!=='cycle_constructed_for_review')return reference;
    const candidate=planWithSessionFallbacks(input,options);
    const review=reviewTrapAllocation(reference,candidate,trapEmphasis);
    const selected=review.accepted?candidate:reference;
    return {...selected,assumptions:{...selected.assumptions,trapAllocation:{emphasis:trapEmphasis,...review}}};
}
function planWithSessionFallbacks(input,options={}){
    // Short days (Haiden, Dec 27 2026: "Yes" to "when a day can't fit both
    // the main lift and the method's second lift, build the plan without the
    // second lift and say so"). A required visit that does not fit, or one
    // already on its day, that is not a main lift (a method's second lift, a
    // back-off, a pattern's reserved compound) is given up, and the plan says
    // which (assumptions.droppedSecondLifts). Main lifts still refuse.
    const first=planSessionCycle(input,options),recorded=Array.isArray(input?.droppedSecondLifts)?input.droppedSecondLifts:[];
    // A saved recipe records what it gave up; a rebuild says the same.
    if(first.status==='cycle_constructed_for_review')return recorded.length?{...first,assumptions:{...first.assumptions,droppedSecondLifts:[...recorded]}}:first;
    if(input?.visitBalance!=='session_budget_v1'||options.personalPhaseSource)return first;
    const main=new Set((input.phases??[]).flatMap(p=>p.anchors??[]).concat(input.anchors??[])
        .filter(a=>(a?.role??'primary_strength')==='primary_strength').map(a=>a.dayId+':'+a.exerciseId));
    const dropped=[...(Array.isArray(input.droppedSecondLifts)?input.droppedSecondLifts:[])];
    let r=first;
    for(let i=0;i<6;i++){
        // Only a day short on time; another conflict (a barbell cap, two
        // lifts of one movement) still refuses.
        const c=visitConflict(r);if(!c?.time)break;
        const slot=[c.optionId,...(c.placed??[])].find(id=>typeof id==='string'&&!main.has(id)&&!dropped.includes(id));
        if(!slot)break;
        dropped.push(slot);
        r=planSessionCycle({...input,droppedSecondLifts:[...dropped]},options);
        if(r.status==='cycle_constructed_for_review')return {...r,assumptions:{...r.assumptions,droppedSecondLifts:[...dropped]}};
    }
    return first;
}
function planSessionCycle(input,options={}){
    // A longer workout never gets fewer sets than a shorter one (Haiden, Dec
    // 27 2026). The shorter plan fits the longer session, so where it holds
    // more working sets in any week, or builds where this one cannot, it
    // stands. Decided on the fresh recipe, so a replay of saved weeks takes
    // the same path.
    const lower=shorterSession(input,options);
    if(!lower)return planAutomaticCycleLength(input,options);
    const replay=REPLAY_FIELDS.some(k=>Array.isArray(input[k])&&input[k].length);
    const fresh={...input};for(const k of REPLAY_FIELDS)delete fresh[k];
    const built=r=>r?.status==='cycle_constructed_for_review';
    const own=planAutomaticCycleLength(fresh,options),shorter=planWithSessionFallbacks(lower(fresh),options);
    const sets=r=>r.proposal.weeks.map(w=>w.audit.workingSets);
    // Measured against this length's targets: a shorter session can lower
    // them (the coverage share), so its own ledgers are not comparable.
    const under=(r,by=r)=>r.proposal.weeks.reduce((n,w,i)=>{const actual=new Map(w.audit.ledgers.map(t=>[t.id,t.actual]));
        return n+by.proposal.weeks[i].audit.ledgers.filter(t=>/^(direct|fractional)\./.test(t.id))
            .reduce((m,t)=>m+Math.max(0,t.preferred-(actual.get(t.id)??0)),0);},0);
    const total=r=>sets(r).reduce((n,x)=>n+x,0);
    // The shorter plan stands where this one has fewer sets over the block,
    // or leaves muscles further under their targets.
    // A shorter plan that gave up a second lift never replaces one that keeps it.
    // Only the same program: each week's phase and each day's kind (a
    // peak's full-body days, say) as this length builds them.
    const shape=r=>JSON.stringify(r.proposal.weeks.map(w=>[w.phase,w.sessions.map(s=>s.intent)]));
    const take=built(shorter)&&!shorter.assumptions?.droppedSecondLifts?.length&&(!built(own)||shape(own)===shape(shorter)&&
        (total(own)<total(shorter)||under(shorter,own)<under(own)));
    if(!take)return replay?planAutomaticCycleLength(input,options):own;
    const kept=replay?planWithSessionFallbacks(lower(input),options):shorter;
    // The plan holds this session's limits: it fits them, and renewals
    // check the recorded limits against the recipe.
    const asked=new Map(input.days.map(d=>[d.id,d.maximumSeconds]));
    if(built(kept))for(const w of kept.proposal.weeks)for(const d of w.constructionLimits?.days??[])if(asked.has(d.dayId))d.maximumSeconds=asked.get(d.dayId);
    return built(kept)?{...kept,assumptions:{...kept.assumptions,sessionLength:{asked:input.days[0].maximumSeconds,
        kept:kept.assumptions?.sessionLength?.kept??lower(input).days[0].maximumSeconds}}}:kept;
}
function planAutomaticCycleLength(input,options={}){
    // Glute focus five days: the core and hips day takes glute work only when
    // the block's glute volume does not drop for it. The extra glute exposure
    // can let the allocator meet the glute dose with fewer sets on the glute
    // days (15 to 12 weekly sets with glutes prioritised). Decided on the
    // fresh recipe, so a replay of saved weeks makes the same choice.
    if(input?.visitBalance==='session_budget_v1'&&input.split==='glute_focus'&&!input[PLAIN_CORE_DAY]&&
        Array.isArray(input.days)&&input.days.some(d=>d?.intent==='core_day')&&!options.personalPhaseSource){
        const fresh={...input};for(const k of REPLAY_FIELDS)delete fresh[k];
        const defs=new Map((input.catalog??[]).map(e=>[e.id,e]));
        const glutes=r=>r.status!=='cycle_constructed_for_review'?-Infinity:r.proposal.weeks.reduce((n,w)=>n+w.sessions.reduce((m,s)=>
            m+s.exercises.reduce((k,e)=>k+e.sets*(defs.get(e.exerciseId)?.muscles?.glutes?.credit??0),0),0),0);
        const withGlutes=planAutomaticCycleBody(fresh,options),plain=planAutomaticCycleBody({...fresh,[PLAIN_CORE_DAY]:true},options);
        // Half a glute set a week is the most the core and hips day may cost
        // the glute days; past that the day stays core and hips only.
        const keep=glutes(withGlutes)>=glutes(plain)-0.5*(withGlutes.proposal?.weeks?.length??0);
        const chosen=keep?input:{...input,[PLAIN_CORE_DAY]:true};
        if(REPLAY_FIELDS.some(k=>Array.isArray(input[k])&&input[k].length))return planAutomaticCycleBody(chosen,options);
        return keep?withGlutes:plain;
    }
    return planAutomaticCycleBody(input,options);
}
function planAutomaticCycleBody(input,options={}){
    // Over 90 minutes neither construction may build a split whose days
    // cannot hold its floors strictly (glute focus three days has one upper
    // day for every upper muscle) while the same plan at 90 minutes builds.
    // Then the 90-minute plan stands: it fits the longer session. Decided on
    // the fresh recipe, so a replay of saved weeks takes the same path.
    if(input?.visitBalance==='session_budget_v1'&&options.allowConstrainedReview&&!options.personalPhaseSource&&
        Array.isArray(input.days)&&input.days.some(d=>d?.maximumSeconds>5400)){
        const replay=REPLAY_FIELDS.some(k=>Array.isArray(input[k])&&input[k].length);
        const fresh={...input};for(const k of REPLAY_FIELDS)delete fresh[k];
        const built=r=>r.status==='cycle_constructed_for_review';
        const full=planAutomaticCycleOnce(fresh,options);
        if(built(full))return replay?planAutomaticCycleBodyRest(input,options):full;
        const {visitBalance,...plainFresh}=fresh,original=planAutomaticCycleOnce(plainFresh,options);
        if(built(original))return replay?planAutomaticCycleBodyRest(input,options):original;
        const clamp=x=>({...x,days:x.days.map(d=>d.maximumSeconds>5400?{...d,maximumSeconds:5400}:d)});
        const shorter=planAutomaticCycleOnce(clamp(fresh),options);
        if(!built(shorter))return original;
        return replay?planAutomaticCycleBodyRest(clamp(input),options):shorter;
    }
    return planAutomaticCycleBodyRest(input,options);
}
function planAutomaticCycleBodyRest(input,options={}){
    // A saved Builder recipe keeps visitBalance, but its plan may have been
    // built by the original construction when the Builder rules could not
    // build it. Replays of its weeks (Optimize, Refresh, renewals) use the
    // construction the fresh recipe reaches, so the kept weeks stay buildable.
    // A replay that builds under the Builder rules stands (an edit's
    // reconstruction keeps the Builder's own doses); otherwise the fresh
    // recipe decides as above.
    if(input?.visitBalance==='session_budget_v1'&&!options.personalPhaseSource&&
        REPLAY_FIELDS.some(k=>Array.isArray(input[k])&&input[k].length)){
        const kept=planAutomaticCycleOnce(input,options);
        if(kept.status==='cycle_constructed_for_review')return kept;
        const fresh={...input};for(const k of REPLAY_FIELDS)delete fresh[k];
        if(planAutomaticCycleOnce(fresh,options).status!=='cycle_constructed_for_review'&&
            (input.weeklyFloor!=='on'||planAutomaticCycleOnce({...fresh,weeklyFloor:'off'},options).status!=='cycle_constructed_for_review')){const {visitBalance,coverageSharePermille,weeklyFloor,...rest}=input;input=rest;}
        else if(input.weeklyFloor==='on'&&planAutomaticCycleOnce(fresh,options).status!=='cycle_constructed_for_review')input={...input,weeklyFloor:'off'};
    }
    const first=planAutomaticCycleOnce(input,options);
    if(first.status==='cycle_constructed_for_review'){
        return input.weeklyFloor==='off'&&input.visitBalance==='session_budget_v1'?{...first,assumptions:{...first.assumptions,weeklyFloorUnmet:true}}:first;
    }
    if(input?.visitBalance===undefined||options.personalPhaseSource)return first;
    // Where the sessions have no time for 4 weekly sets of every major
    // muscle, the Builder builds the plan without that floor and says so
    // (assumptions.weeklyFloorUnmet, recorded in the recipe as weeklyFloor
    // 'off'); the session time is never exceeded.
    if(input.weeklyFloor==='on'){
        const off=planAutomaticCycleOnce({...input,weeklyFloor:'off'},options);
        if(off.status==='cycle_constructed_for_review')return {...off,assumptions:{...off.assumptions,weeklyFloorUnmet:true}};
    }

    // The Builder rules could not build this plan at all: the original
    // construction (and its refusal, if any) decides.
    const {visitBalance,coverageSharePermille,weeklyFloor,...plain}=input;
    // The original construction keeps the Builder's 4-set floor where its
    // sessions have time for it (3-day Full Body Patterns for strength at 60
    // minutes left lats and upper back under 3 sets with 7 to 10 minutes free).
    if(weeklyFloor==='on'){
        const floored=planAutomaticCycleOnce({...plain,plainWeeklyFloor:'on'},options);
        if(floored.status==='cycle_constructed_for_review')return floored;
    }
    return planAutomaticCycleOnce(plain,options);
}
// A plan edit proves each step by building the same cycle again, often the very
// same one several times over. The build is a pure function of its input, so the
// last few answers are kept. Callers get their own copy.
const BUILT=new Map(),BUILT_LIMIT=48;
// Building takes seconds on a phone, and on the web it would hold the page
// still. The web app has a worker go through the same step first: it reports
// each cycle it built, and the page keeps those answers (ui-next/plan-worker.mjs).
let watcher=null;
export function watchBuilds(fn){watcher=fn;}
export function seedBuilds(entries){
    for(const [key,result] of entries){if(key.startsWith(AHEAD)){keepAhead(key,result);continue;}BUILT.delete(key);BUILT.set(key,result);if(BUILT.size>BUILT_LIMIT)BUILT.delete(BUILT.keys().next().value);}
}
// A cycle that builds without the short-session review is the same cycle with it
// allowed, so one answer serves both.
const STRICT_BUILD=new WeakSet();
function planAutomaticCycleOnce(input,options={}){
    const text=JSON.stringify([input,input?.[PLAIN_CORE_DAY]===true,input?.[compactFull]===true,visitFloorActive()]),keyOf=o=>JSON.stringify(o)+text;
    const key=keyOf(options),{allowConstrainedReview,...other}=options,strictKey='strict'+keyOf(other);
    let result=BUILT.get(key)??BUILT.get(strictKey);
    if(result)BUILT.delete(key);else{
        const built=buildAutomaticCycle(input,options);result=copyOf(built);
        if(STRICT_BUILD.has(built)&&built.status==='cycle_constructed_for_review'){BUILT.delete(strictKey);BUILT.set(strictKey,result);watcher?.(strictKey,result);}
        watcher?.(key,result);
    }
    BUILT.set(key,result);
    if(BUILT.size>BUILT_LIMIT)BUILT.delete(BUILT.keys().next().value);
    return copyOf(result);
}
function buildAutomaticCycle(input,{focusedChestPhaseExperiment=true,allowConstrainedReview=false,personalPhaseSource=null}={}){
    if(personalPhaseSource!==null){
        // Dedicated strict destination compilation uses the ordinary
        // allocator, continuity limits and realization/audit. No fallback
        // may discard the independently reviewed personal reservation.
        const compiled=compileAutomaticIntent(input,{focusedChestPhaseExperiment,personalPhaseSource});
        if(compiled.status!=='automatic_intent_compiled')return compiled;
        const jointPeak=personalPhaseSource.phase==='strength_accumulation'&&input.phases[0].phase==='peak'&&
            personalPhaseSource.reviewedPairEdit===true&&input.carryPairPredecessor===true;
        return {...planCycle(compiled.contract,{reviewedPersonalPairPeakTaper:jointPeak,shared:true}),assumptions:compiled.assumptions,
            ...(compiled.exposureAssignments?{exposureAssignments:compiled.exposureAssignments}:{})};
    }
    let strict=input?.visitBalance==='session_budget_v1'?planBudgetedCycle(input,{focusedChestPhaseExperiment}):
        planStrictAutomaticCycle(input,{focusedChestPhaseExperiment});
    if(strict.budgetedInput){input=strict.budgetedInput;delete strict.budgetedInput;}
    if(input?.visitBalance==='session_budget_v1')strict=withCurlMix(input,withOwnLift(input,strict,next=>planStrictAutomaticCycle(next,{focusedChestPhaseExperiment})),focusedChestPhaseExperiment);
    if(!allowConstrainedReview||strict.status==='cycle_constructed_for_review'||
        strict.reason!=='WEEK_CONSTRUCTION_REFUSED'||!input?.days?.every(d=>d.maximumSeconds<=5400)){STRICT_BUILD.add(strict);return strict;}
    // Short sessions: the reviewed shortfall plan keeps the Builder rules
    // (compound on every day, three-set compounds, pattern floors, cap);
    // without them a 40-minute leg day was leg extension, back extension and
    // curls. Otherwise the wrapper's original construction decides.
    if(input.visitBalance==='session_budget_v1'){
        const review=reviewBudgeted(input,focusedChestPhaseExperiment);
        return review.status==='cycle_constructed_for_review'?review:strict;
    }
    const compiled=compileAutomaticIntent(input,{focusedChestPhaseExperiment});
    const candidate=reviewConstrainedSession(compiled,input);
    if(candidate.status==='cycle_constructed_for_review'){
        // Only fresh, equipment-limited three-day hypertrophy PPL. Try a
        // second calf exposure, not a higher visit cap or modified priorities.
        const reference=candidate.assumptions.constrainedSessionReview;
        const eligible=input.split==='ppl'&&input.days.length===3&&input.days.every(d=>['push','pull','legs'].includes(d.intent)&&!d.equipmentOverride)&&
            new Set(input.days.map(d=>d.intent)).size===3&&input.equipment.includes('dumbbell')&&
            input.equipment.every(e=>['dumbbell','bench','inclinebench'].includes(e))&&input.phases.length===1&&
            input.phases[0].phase==='hypertrophy_accumulation'&&reference.weeks.some(w=>w.shortfalls.some(t=>t.id==='fractional.calves'));
        if(eligible){
            const attempts=[];
            for(const placement of ['push','pull']){
                const trial=reviewConstrainedSession(compileAutomaticIntent(input,{focusedChestPhaseExperiment,compactCalfPlacement:placement}),input,{calfReference:reference});
                if(trial.status!=='cycle_constructed_for_review'){attempts.push({placement,reason:trial.reason});continue;}
                const next=trial.assumptions.constrainedSessionReview.weeks;
                const gap=(w,id)=>{const t=w.shortfalls.find(t=>t.id===id);return t?t.referenceMinimum-t.actual:0;};
                const dose=(w,id)=>w.audit.ledgers.find(t=>t.id===id)?.actual??0;
                const repaired=next.length===reference.weeks.length&&next.every((w,i)=>{
                    const before=reference.weeks[i],old=candidate.proposal.weeks[i],after=trial.proposal.weeks[i];
                    return gap(w,'fractional.calves')===0&&w.shortfalls.every(t=>gap(w,t.id)<=gap(before,t.id))&&
                        before.focus.every(t=>dose(after,t.id)>=dose(old,t.id))&&after.audit.status==='pass'&&
                        after.audit.days.every(d=>d.seconds<=input.days.find(x=>x.id===d.dayId)?.maximumSeconds);
                });
                const rows=trial.proposal.weeks.map((w,i)=>({absoluteWeek:i+1,before:dose(candidate.proposal.weeks[i],'fractional.calves'),
                    after:dose(w,'fractional.calves'),minimum:reference.weeks[i].shortfalls.find(t=>t.id==='fractional.calves')?.referenceMinimum??null,
                    placements:w.sessions.filter(x=>x.exercises.some(e=>input.catalog.find(c=>c.id===e.exerciseId)?.movementFamily==='calf')).map(x=>x.dayId)}));
                const addedDay=input.days.find(d=>d.intent===placement).id;
                if(repaired&&rows.every(w=>w.after>=w.before)&&rows.some(w=>w.after>w.before&&w.placements.includes(addedDay))){
                    return {...trial,assumptions:{...trial.assumptions,constrainedSessionReview:{...trial.assumptions.constrainedSessionReview,
                        calfCoverageRepair:{policy:'compact_ppl_calf_coverage_v1',placement,rows,unchangedTimeAndPriorities:true,retainedOtherReferenceCoverage:true}}}};
                }
                attempts.push({placement,reason:'REFERENCE_COVERAGE_COMPARISON_REFUSED',rows});
            }
            return {...candidate,assumptions:{...candidate.assumptions,constrainedSessionReview:{...reference,calfCoverageAttempts:attempts}}};
        }
        return candidate;
    }
    return {...strict,constrainedSessionAttempt:{reason:candidate.reason,detail:candidate.detail}};
}
