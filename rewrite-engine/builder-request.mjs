// The builder's draft as an engine request, for both apps. A draft is what the
// athlete picked on the builder's steps:
//   state  {kind 0 fixed program | 1 cycle | 2 Auto Coach, goal 0 hypertrophy |
//           1 strength | 2 powerbuilding, exp 0–2, split, days, len (minutes),
//           mus {muscle: 1 more | 2 maintain}}
//   adv    Advanced settings (ADV_DEFAULTS fills the rest)
//   blocks cycle blocks edited by hand [{phase, weeks, deload, strengthStyle?}]
//   equip  {list, gear?} the gym picked item by item, or the adv.equipment preset
//   lifts  Main lifts {bench|squat|deadlift|ohp: {on, imp, n, variant}};
//          null uses the goal's defaults
// builderRequest turns it into normalizeBuilderChoices input; reviewBuilderRequest
// also says, in the athlete's words, why a draft can't be built.
import {normalizeBuilderChoices,editBuilderTopology,describeBuilderConstructionFailure,describeBuilderReviewRefusal} from './browser-builder-choices.mjs';
import {methodPolicyForSplit,publicSplitName} from '../modules/next-engine/method-policy.js';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible,displayName} from './catalog-contract.mjs';
import {placeLifts,defaultLifts,fittingAnchors,LIFTS} from './main-lifts.mjs';
import {GEAR_PRESETS,gearExclusions} from './gym-gear.mjs';
import {suggestedName,freeName,nameTaken} from './program-names.mjs';

// Advanced fields map one-to-one onto normalizeBuilderChoices fields.
export const ADV_DEFAULTS=Object.freeze({spreadSessions:true,forearmsOnLower:true,blockWeeks:null,volumeApproach:'balanced',barbellCap:2,allowSupersets:true,automaticPairing:'none',
    allowBodyweight:true,allowTricepsOnLower:true,strengthStyle:'top_backoff',includeWarmups:true,equipment:'full',
    weeklyVolumeRamp:'standard',maximumAccessorySets:null,liveAdjustmentEnabled:true,lighterLoadsEnabled:false,adaptiveRestEnabled:false,readinessMode:'off',strengthBarbellCap:null,gripPause:true,amplifiers:true,lightWeeks:true});
export const EQUIPMENT_PRESETS=Object.freeze({
    full:{label:'Full gym',list:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','pullup_bar']},
    standard:{label:'Commercial basics',list:['barbell','bench','rack','dumbbell','machine','cable']},
    home:{label:'Home · barbell + dumbbells',list:['barbell','bench','rack','dumbbell','pullup_bar']},
    dumbbell:{label:'Dumbbells + bench',list:['dumbbell','bench']}
});
export const BUILDER_GOAL_PHASE=Object.freeze(['hypertrophy_accumulation','strength_accumulation','mixed_accumulation']);
// The goal's preset cycle (cycle kind) when no blocks were edited.
// A peak runs three weeks: heavy singles to triples, a lighter second week,
// then the primer and test week (Haiden's SekuFit plan, Dec 24; Dec 30: "It
// also gave me a 2 week peak cycle instead of 3").
export const BUILDER_CYCLES=Object.freeze([[['hypertrophy_accumulation',5],['mixed_accumulation',4]],[['hypertrophy_accumulation',4],['strength_accumulation',4],['peak',3]],[['hypertrophy_accumulation',5],['strength_accumulation',4],['peak',3]]]);
// Named methods run one hypertrophy block of their own length.
// How a template opens. Most fit the usual hypertrophy cycle; these methods
// can't be built as one, so they open as the program they are.
export const TEMPLATE_START=Object.freeze({strength_fb:{kind:0,goal:1},sbd_power:{kind:0,goal:1},academy_prep:{kind:0,goal:1},upper_lower_alt:{kind:0,goal:0}});
export const NAMED_WEEKS=Object.freeze({five_three_one:4,five31_beginner:4,jt:3});
const OPERATIONS=['create_program','create_cycle','create_continuous'];
const EXPERIENCE=['novice','intermediate','advanced'];

export const flattenBuilderBlocks=blocks=>blocks.flatMap(b=>[{phase:b.phase,weeks:b.weeks,...(b.strengthStyle?{strengthStyle:b.strengthStyle}:{}),
    ...(b.maximumAccessorySets!=null?{maximumAccessorySets:b.maximumAccessorySets}:{})},...(b.deload?[{phase:'recovery',weeks:1}]:[])]);
// The athlete's own Main lifts when made, otherwise the goal's defaults.
export const effectiveBuilderLifts=draft=>draft.lifts??(draft.state?defaultLifts(draft.state.goal,draft.state.split,draft.state.days,draft.state.len):null);
const advanced=draft=>({...ADV_DEFAULTS,...draft.adv});
// The gym item by item: picked, the preset's, or null when only coarse equipment was picked.
export const builderDraftGear=draft=>draft.equip?draft.equip.gear??null:GEAR_PRESETS[draft.adv?.equipment??'full'];
export const builderDraftEquipment=draft=>[...(draft.equip?.list??EQUIPMENT_PRESETS[advanced(draft).equipment].list)];
// Lifts to leave out: the athlete's own exclusions and what the gym can't do.
export const builderDraftExclusions=(draft,own=draft.adv?.excludedExerciseIds)=>[...new Set([...(own??[]),...gearExclusions(builderDraftGear(draft))])];
export const builderCycleDefaults=draft=>draft.state?BUILDER_CYCLES[draft.state.goal].map(([phase,weeks])=>({phase,weeks:advanced(draft).blockWeeks??weeks,deload:false})):null;
const named=split=>methodPolicyForSplit(split).mode==='pursuit_interpretation';

// A Priority main lift also brings its main muscle into focus (bench the
// chest, squat the quads, deadlift the hamstrings), unless the athlete set
// that muscle themselves: Haiden's SekuFit plan, with bench as its priority
// lift, starts chest at 11 direct sets against 6 to 8 for other muscles.
const PRIORITY_LIFT_MUSCLE=Object.freeze({bench:'chest',squat:'quads',deadlift:'hamstrings'});
export function builderMusclePriorities(mus,lifts){
    const out=Object.fromEntries(Object.entries(mus??{}).filter(([,v])=>v).map(([k,v])=>[k,v===1?'high':'maintenance']));
    for(const [lift,m] of Object.entries(PRIORITY_LIFT_MUSCLE))
        if(lifts?.[lift]?.on&&lifts[lift].imp==='priority'&&!Object.hasOwn(out,m))out[m]='high';
    return out;
}
// The name the builder suggests for a draft: split, days and focus muscles,
// numbered when draft.takenNames (the saved programs' names) has it.
export function builderSuggestedName(draft){
    const S=draft.state,focus=Object.entries(builderMusclePriorities(S.mus,effectiveBuilderLifts(draft))).filter(([,v])=>v==='high').map(([m])=>m);
    return freeName(suggestedName({split:S.split,days:S.days,focus}),draft.takenNames??[]);
}
export function builderRequest(draft){
    const S=draft.state,A=advanced(draft);
    const rotate=S.kind===2&&S.goal>0&&A.rotate===true;
    const phases=rotate?[[S.goal===2?'hypertrophy_accumulation':'strength_accumulation',4],[S.goal===2?'strength_accumulation':'intensification',4],['peak',2]]:
        S.kind===1?BUILDER_CYCLES[S.goal]:[[BUILDER_GOAL_PHASE[S.goal],6]];
    // Blocks edited by hand (cycle kind): used exactly, never silently replaced.
    const authored=S.kind===1&&draft.blocks?flattenBuilderBlocks(draft.blocks):null;
    const isNamed=named(S.split);
    const own=typeof draft.name==='string'?draft.name.trim().slice(0,80):'';
    const base={...(S.selectionSeed!==undefined?{selectionSeed:S.selectionSeed}:{}),name:own||builderSuggestedName(draft),operation:OPERATIONS[S.kind],
        ...(S.kind===2?{preset:'auto_coach',goal:rotate?(S.goal===2?'powerbuilding':'strength'):S.goal===0?'hypertrophy':'manual'}:{}),
        experience:EXPERIENCE[S.exp],volumeApproach:A.volumeApproach,minutes:S.len,barbellCap:A.barbellCap,...(A.strengthBarbellCap!=null&&A.strengthBarbellCap>A.barbellCap?{strengthBarbellCap:A.strengthBarbellCap}:{}),gripPause:A.gripPause!==false,amplifiers:A.amplifiers!==false,lightWeeks:A.lightWeeks!==false,
        equipment:builderDraftEquipment(draft),
        musclePriorities:builderMusclePriorities(S.mus,effectiveBuilderLifts(draft)),
        ...(draft.recoverySchedule?{scheduleMode:'strict',scheduleAnchor:draft.recoverySchedule.input.anchorDate,
            scheduleOffsets:draft.recoverySchedule.offsets}:{}),
        ...(A.allocation!==undefined?{allocation:A.allocation}:{}),
        ...(A.trapEmphasis!==undefined?{trapEmphasis:A.trapEmphasis}:{}),
        spreadSessions:A.spreadSessions,forearmsOnLower:A.forearmsOnLower,allowBodyweight:A.allowBodyweight,allowTricepsOnLower:A.allowTricepsOnLower,
        allowSupersets:A.allowSupersets,includeWarmups:A.includeWarmups,
        automaticPairing:A.allowSupersets?A.automaticPairing:'none',strengthStyle:A.strengthStyle,
        ...(A.weeklyVolumeRamp==='flat'?{weeklyVolumeRamp:'flat'}:{}),...(A.maximumAccessorySets!=null?{maximumAccessorySets:A.maximumAccessorySets}:{}),
        ...(A.directMinimumSets?{directMinimumSets:{...A.directMinimumSets}}:{}),...(A.readinessMode!=='off'?{readinessMode:A.readinessMode}:{}),
        ...(A.liveAdjustmentEnabled?{liveAdjustmentEnabled:true}:{}),...(A.liveAdjustmentEnabled&&A.lighterLoadsEnabled?{lighterLoadsEnabled:true}:{}),...(A.adaptiveRestEnabled?{adaptiveRestEnabled:true}:{}),
        ...(A.directSessionCaps?{directSessionCaps:{...A.directSessionCaps}}:{}),
        split:null,count:S.days,phases:isNamed?[{phase:'hypertrophy_accumulation',weeks:NAMED_WEEKS[S.split]??6}]:authored??phases.map(([phase,weeks])=>{
            const style=rotate&&({strength_accumulation:A.strengthBlock,intensification:A.intenseBlock,peak:A.peakBlock})[phase];
            return {phase,weeks:rotate?weeks:A.blockWeeks??weeks,...(style?{strengthStyle:style}:{})};
        }),anchors:[],excludedExerciseIds:builderDraftExclusions(draft,A.excludedExerciseIds)};
    // Main lifts: placed only where the split's own method seeds no anchors.
    const lifts=effectiveBuilderLifts(draft);
    const seeded=editBuilderTopology(base,S.split,S.days);
    // A method's own barbell lifts are part of the method: when the athlete
    // has not set a barbell cap, the cap holds them (Dec 27 sweep: Rippler,
    // GZCLP and 5/3/1 Beginner refused at default settings because a day
    // has three barbell lifts and the default cap is two).
    if(seeded.anchors.length&&draft.adv?.barbellCap===undefined){
        const need=Math.max(0,...seeded.days?.map(d=>seeded.anchors.filter(a=>a.dayId===d.id&&EXERCISES.find(e=>e.id===a.exerciseId)?.flags.barbell).length)??[0],
            ...[...new Set(seeded.anchors.map(a=>a.dayId))].map(id=>seeded.anchors.filter(a=>a.dayId===id&&EXERCISES.find(e=>e.id===a.exerciseId)?.flags.barbell).length));
        if(need>seeded.barbellCap)seeded.barbellCap=need;
    }
    if(isNamed||!lifts||seeded.anchors.length)return seeded;
    const anchors=placeLifts(S.split,S.days,lifts).anchors;
    // The goal's default lifts bend to the gym and the barbell cap. The
    // athlete's own never do: a conflict there is refused with its reason.
    const gear=new Set(base.equipment),out=new Set(base.excludedExerciseIds);
    return {...seeded,anchors:draft.lifts?anchors:fittingAnchors(anchors,A.barbellCap,EXERCISES,ex=>catalogExerciseEligible(ex,gear,A.allowBodyweight,out))};
}

const REFUSAL_TEXT={REVIEWED_STRENGTH_ANCHORS_REQUIRED:'Select at least one main lift under Main lifts to use a rotating strength or powerbuilding plan.',
    BUILDER_PERCENTAGE_FINITE_PLAN_REQUIRED:'This method runs as a fixed program or cycle, not Auto Coach. Go back and pick one of those.',
    REVIEWED_PHASE_STRATEGY_REQUIRED:'This method runs as a fixed program or cycle, not Auto Coach. Go back and pick one of those.',
    FLAT_VOLUME_RAMP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:'A flat weekly ramp works only for a fixed hypertrophy program. Change it in Advanced, or pick that program type.',
    DIRECT_SESSION_CAPS_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:'Session caps work only for a fixed hypertrophy program with no automatic pairing or custom exercises. Change them in Advanced.',
    DIRECT_MINIMUM_FINITE_HYPERTROPHY_REQUIRED:'Direct reference minimums require an ordinary finite hypertrophy program or cycle with optional recovery weeks. Change the minimums in Advanced.',
    PHASE_ACCESSORY_CAP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:'Per-block accessory caps require an ordinary finite cycle, hypertrophy blocks, and no automatic pairing or global accessory cap.',
    INVALID_REVIEWED_ATHLETE_DOSE_BOUNDS:'A direct minimum exceeds its reference ceiling. Lower the minimum or review the overall volume and muscle priority.',
    // Found by the every-setting sweep (Dec 27): these showed the engine's code.
    ALTERNATING_UPPER_LOWER_FINITE_EVEN_BLOCK_REQUIRED:'Upper / Lower Alternate runs as a fixed hypertrophy program of an even number of weeks, with no Main lifts or automatic pairing. Change those, or pick another split.',
    ACADEMY_PREP_STRENGTH_DAYS_REQUIRED:'Academy Prep runs strength blocks of two weeks or more, with a main and a second strength lift on each of its first three days. Pick the Strength goal, or another split.',
    STRENGTH_FULL_BODY_ANCHORS_REQUIRED:'Strength Full Body runs strength blocks of two weeks or more on three days, with a main and a second strength lift each day. Pick the Strength goal, or another split.',
    SBD_COMPETITION_ANCHORS_REQUIRED:'SBD Power runs strength blocks of two weeks or more, with squat, bench press and deadlift as its main lifts. Pick the Strength goal and keep those lifts, or pick another split.',
    BUILDER_PERCENTAGE_EQUIPMENT_REQUIRED:'This method loads its main lifts by percentage, which needs a barbell. Add a barbell in Equipment, or pick another split.',
    ACCESSORY_SET_CAP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED:'The accessory set cap works only for a fixed hypertrophy program with a standard split and no automatic pairing. Change it in Advanced.'};
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const refused=(reason,message)=>({status:'builder_request_refused',reason,message});

// {status:'builder_request_ready', choices, normalized} or
// {status:'builder_request_refused', reason, message}.
export function reviewBuilderRequest(draft){
    const S=draft?.state;
    if(!S||typeof S.split!=='string'||!Number.isSafeInteger(S.days))return refused('BUILDER_DRAFT_REQUIRED','Pick a split and training days first.');
    if(!named(S.split)){
        const bad=placeLifts(S.split,S.days,effectiveBuilderLifts(draft)).refused[0];
        if(bad)return refused('MAIN_LIFT_UNPLACED',LIFTS.find(l=>l.key===bad.key).name+' has '+bad.reason+'. Edit Main lifts or change the split.');
    }
    if(typeof draft.name==='string'&&nameTaken(draft.name,draft.takenNames??[]))
        return refused('PROGRAM_NAME_TAKEN','You already have a program called '+draft.name.trim()+'. Pick another name.');
    const choices=builderRequest(draft),n=normalizeBuilderChoices(choices);
    if(n.reason==='REQUIRED_LIFT_EXCLUDED'){
        const id=choices.anchors.find(a=>choices.excludedExerciseIds.includes(a.exerciseId))?.exerciseId;
        return refused(n.reason,(displayName(EXERCISES.find(e=>e.id===id))??'A main lift')+' can\'t be a main lift here. Your gym has no equipment for it, or it is on your exclusion list. Pick another version under Main lifts, or change your gym or the list.');
    }
    if(n.status!=='builder_ready')return refused(n.reason,REFUSAL_TEXT[n.reason]??'These choices don’t build · '+words(n.reason));
    const conflict=n.input.days.find(d=>choices.anchors.filter(a=>a.dayId===d.id&&EXERCISES.find(e=>e.id===a.exerciseId)?.flags.barbell).length>choices.barbellCap);
    if(conflict)return refused('MAIN_LIFTS_EXCEED_BARBELL_CAP','Day '+conflict.id.slice(1)+' needs more barbell movements than you allow. Edit workout rules or strength lifts.');
    return {status:'builder_request_ready',choices,normalized:n};
}

// What the reviewed program breaks of the athlete's choices, or null: a lift
// the gym can't do, or a session over the time cap.
export function builderProposalProblem(choices,review){
    const weeks=review?.proposal?.plan?.weeks??[];
    const selected=new Set(choices.equipment),excluded=new Set(choices.excludedExerciseIds);
    if(weeks.some(w=>w.sessions.some(d=>d.exercises.some(e=>{const ex=EXERCISES.find(x=>x.id===e.exerciseId);
        return ex&&!catalogExerciseEligible(ex,selected,choices.allowBodyweight,excluded);}))))
        return {reason:'PLAN_EQUIPMENT_UNAVAILABLE',message:'This plan requires unavailable equipment. Check your gym or choose a different split.'};
    if(weeks.some(w=>w.audit.days.some(d=>d.seconds>choices.minutes*60)))
        return {reason:'PLAN_SESSION_OVER_CAP',message:'A session exceeds your cap. Edit time, split or main lifts.'};
    return null;
}

const MUSCLE_LABEL={chest:'Chest',back:'Back',traps:'Traps',front_delts:'Front delts',lower_back:'Lower back',adductors:'Adductors',abductors:'Abductors',
    side_delts:'Side delts',rear_delts:'Rear delts',biceps:'Biceps',triceps:'Triceps',quads:'Quads',hamstrings:'Hamstrings',glutes:'Glutes',calves:'Calves',
    forearms:'Forearms',core:'Core',neck:'Neck',lats:'Lats',upper_back:'Upper back'};
// Why the engine refused to build the program, in the athlete's words.
// minutes is the draft's session cap: a short cap adds what to try.
export function explainBuilderFailure(r,minutes=null){
    if(r?.reason==='ACTIVE_WORKOUT_LOCK')return 'Finish or end your workout first, then create the program.';
    const short=minutes!==null&&minutes<40?' Try fewer main lifts, another training day or a longer cap. Your cap stays at '+minutes+' min.':'';
    const info=describeBuilderConstructionFailure(r),cause=r?.detail,slot=cause?.detail;
    if(cause?.reason==='REQUIRED_LIFT_UNAVAILABLE')return (displayName(EXERCISES.find(e=>e.id===slot.exerciseId))??'A main lift')+' cannot be placed on day '+slot.dayId?.slice(1)+'. Check Main lifts, available equipment and exclusions.'+short;
    if(info?.deficits?.length){
        // Name muscles as the app shows them: the whole-back ledger stands
        // for its parts (Lats, Upper back), never "Back" (Haiden, Dec 24).
        const muscle=d=>d.id.split('.').pop();
        const named=info.deficits.filter(d=>muscle(d)!=='back');
        const list=named.length?named:info.deficits.map(d=>({...d,id:'direct.lats'}));
        // Many muscles with none of their work: the main lifts filled the
        // sessions, so the time cap is the cause, not priorities or exclusions.
        const empty=[...new Set(list.filter(d=>d.id.startsWith('direct.')&&d.achieved===0).map(muscle))];
        const crowded=empty.length>=3;
        const timeCause=crowded||info.capacityClassification==='time_saturated_attempt';
        const advice=timeCause?(minutes!==null&&minutes<=60?'Try a longer session cap, another training day or fewer main lifts.':'Review time per session.'):'Review priorities, exercise exclusions or split.';
        const what=crowded?'had no time left for the minimum work on '+empty.length+' muscles ('+empty.slice(0,3).map(m=>MUSCLE_LABEL[m]??words(m)).join(', ')+(empty.length>3?' and others':'')+') after the main lifts. ':
            'fell short on '+(MUSCLE_LABEL[muscle(list[0])]??words(list[0].id))+': '+list[0].achieved+' of '+list[0].required+' sets in the closest attempt. ';
        return 'Week '+info.week+' '+what+advice+' Your draft is saved.'+(timeCause?'':short);}
    return (describeBuilderReviewRefusal(r)?.message??'Review your choices and try again.')+short;
}
