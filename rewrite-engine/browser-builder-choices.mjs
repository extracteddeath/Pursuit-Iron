import {validAllocation} from './regional-allocation.mjs';
import {AUTOMATIC_SPLIT_FREQUENCIES,automaticSplitIntents,CUSTOM_DAY_INTENTS,CUSTOM_SPLIT_FREQUENCIES,validCustomDayIntents,validPhulBlock,validPhatBlock,validMainLiftWaveBlock,MAIN_LIFT_WAVE_DEFAULTS,validTexasBlock,TEXAS_DAY_TYPES,TEXAS_LIFTS,validBeginnerWaveBlock,BEGINNER_MAIN_LIFTS,TIERED_WAVE_SCHEMES,TIERED_WAVE_PRIMARY,TIERED_WAVE_SECONDARY,validTieredWaveBlock,validGzclpBlock,validStrengthFullBlock,validSbdBlock,validAcademyPrepBlock} from './automatic-topologies.mjs';
export {CUSTOM_DAY_INTENTS,validCustomDayIntents};
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {validDirectSessionCaps,referenceAthleteBounds} from './automatic-intent.mjs';
import {continuousPreset} from './continuous-policy.mjs';
import {reviewCoachPhaseStrategy} from './coach-phase.mjs';
import {dayNumber} from './training-calendar.mjs';

// Normalize athlete-owned choices, never choose exercises or dose here.
// Stable day identities and explicit anchors enter the same automatic
// constructor used by comparison benchmarks, Optimize and Restart.
export const BUILDER_SPLITS=Object.freeze({...AUTOMATIC_SPLIT_FREQUENCIES,custom:CUSTOM_SPLIT_FREQUENCIES});
export const DEFAULT_BUILDER_EQUIPMENT=Object.freeze(['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press']);
// Parallel dip bars are separate from assisted and seated machines. Explicit opt-in only. Old default plans, drafts and recipes retain the prior list.
export const BUILDER_EQUIPMENT=Object.freeze([...DEFAULT_BUILDER_EQUIPMENT,'bands','pullup_bar','abwheel','wristroller','gripper','neckharness','dip']);
export const BUILDER_MUSCLES=Object.freeze(['chest','back','side_delts','rear_delts','front_delts','biceps','triceps','quads','hamstrings','glutes','calves','core','traps','forearms','adductors','abductors','neck','lower_back',
    // Core's parts, each a choice of its own (core-parts.mjs); core stays for programs and drafts from before.
    'abs','obliques','serratus']);
export const BUILDER_PHASES=Object.freeze(['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification','peak','maintenance','recovery']);
// The rest of the builder's choice space, one table each so the validator and
// any host listing the options (shared-host builderOptions) read the same ones.
export const BUILDER_OPERATIONS=Object.freeze(['create_program','create_cycle','create_continuous']);
export const BUILDER_EXPERIENCE=Object.freeze(['novice','intermediate','advanced']);
export const BUILDER_VOLUME_APPROACHES=Object.freeze(['minimalist','balanced','high_volume']);
export const BUILDER_STRENGTH_STYLES=Object.freeze(['straight_curve','top_backoff']);
export const BUILDER_PRIORITY_LEVELS=Object.freeze(['maintenance','normal','high','specialization','primary']);
export const BUILDER_MINUTES=Object.freeze({min:20,max:240});
export const BUILDER_BARBELL_CAP=Object.freeze({min:0,max:12});
export const BUILDER_PHASE_COUNT=Object.freeze({min:1,max:8});
// Finite reviewed lift loading, including exact authored linked exposures.
export const BUILDER_PERCENTAGE_OPTIONS=Object.freeze([
    {scheme:'531',label:'5/3/1 main lift',sets:3,weeks:[4]},
    {scheme:'nsuns',label:'nSuns main lift',sets:9,weeks:[1]},
    {scheme:'madcow',label:'Madcow ramp',sets:5,weeks:[1]},
    {scheme:'gvt',label:'German Volume Training',sets:10,weeks:[1]},
    {scheme:'rippler',label:'Rippler wave',sets:5,weeks:[3]},
    {scheme:'rippler',key:'rippler-t2',label:'Rippler · secondary wave',sets:3,weeks:[3],tier:'t2'},
    {scheme:'jt',label:'J&T wave',sets:6,weeks:[3,4]},
    {scheme:'jt',key:'jt-t2',label:'J&T · secondary wave',sets:3,weeks:[3,4],tier:'t2'},
    {scheme:'gzclp',label:'GZCLP stage 1',sets:5,weeks:[1],stage:1},
    {scheme:'gzclp',key:'gzclp-t2',label:'GZCLP secondary stage 1',sets:3,weeks:[1],stage:1,tier:'t2'},
    {scheme:'531beg',key:'531beg-main',label:'5/3/1 Beginner · main lift',sets:3,weeks:[4],group:'531beg-fsl-v1'},
    {scheme:'531beg',key:'531beg-fsl',label:'5/3/1 Beginner · FSL',sets:5,weeks:[4],tier:'t2',group:'531beg-fsl-v1'},
    {scheme:'texas',key:'texas-volume',label:'Texas Method · volume',sets:5,weeks:[1],dayType:'tx_volume',group:'texas-v1'},
    {scheme:'texas',key:'texas-recovery',label:'Texas Method · recovery',sets:2,weeks:[1],dayType:'tx_recovery',group:'texas-v1'},
    {scheme:'texas',key:'texas-intensity',label:'Texas Method · intensity',sets:1,weeks:[1],dayType:'tx_intensity',group:'texas-v1'}
].map(x=>Object.freeze({...x,key:x.key??x.scheme,tier:x.tier??'t1',role:x.tier==='t2'?'secondary_strength':'primary_strength',weeks:Object.freeze(x.weeks)})));
// A main lift's chosen sets are its ceiling (Priority 5, Normal 4): a
// hypertrophy or general block runs it as 3 sets of moderate reps, a strength
// block at 3 top sets on its heavy day (the engine adds two back-off sets of
// a close variation) and its full count on a second exposure, a peak at 3
// in its first week and 2 after (Haiden's SekuFit plan, Dec 25 2026).
// Named strength methods (SBD Power, Academy Prep, Strength Full Body,
// Texas) keep their own reviewed main-lift dose.
export const PLAIN_MAIN_LIFT_SPLITS=Object.freeze(['full_body','upper_lower','ppl','ulppl','pplul','hybrid','phul','phat','bro','arnold','ppla','ula','torso_limbs','custom']);
export function mainLiftPhaseSets(sets,phase,role='primary_strength',split=null){
    if(split!==null&&!PLAIN_MAIN_LIFT_SPLITS.includes(split))
        return phase==='peak'?Math.min(2,sets):['strength_accumulation','intensification'].includes(phase)?sets:Math.min(3,sets);
    return phase==='peak'?Math.min(3,sets):['strength_accumulation','intensification'].includes(phase)?
        (role==='primary_strength'?Math.min(3,sets):sets):Math.min(3,sets);
}
export function builderPercentageOption(spec){
    return spec&&BUILDER_PERCENTAGE_OPTIONS.find(x=>x.scheme===spec.scheme&&x.tier===spec.tier&&x.stage===spec.stage&&x.dayType===spec.dayType);
}
export function validBuilderPercentage(spec){
    return !!builderPercentageOption(spec)&&Object.keys(spec).every(k=>['scheme','tier','stage','dayType'].includes(k));
}
// Complete linked groups are required; no standalone basis for partial groups.
function completeBuilderPercentageGroups(anchors,days){
    const ordered=anchors.slice().sort((a,b)=>days.findIndex(d=>d.id===a.dayId)-days.findIndex(d=>d.id===b.dayId));
    for(const scheme of ['531beg','texas']){
        const linked=ordered.filter(a=>a.percentage?.scheme===scheme);
        for(const exerciseId of new Set(linked.map(a=>a.exerciseId))){
            const members=linked.filter(a=>a.exerciseId===exerciseId),parts=members.map(a=>scheme==='531beg'?a.percentage.tier:a.percentage.dayType);
            if(scheme==='531beg'?(parts.length!==2||!parts.includes('t1')||!parts.includes('t2')):
                parts.join(',')!=='tx_volume,tx_recovery,tx_intensity')return false;
            if(new Set(members.map(a=>a.dayId)).size!==members.length)return false;
        }
    }
    return true;
}
// Explicit finite-cycle intent; actual predecessor evidence still governs issuance.
export function validBuilderStageSequence(stages){
    return Array.isArray(stages)&&stages.length>=1&&stages.length<=8&&
        stages.every(n=>Number.isInteger(n)&&n>=1&&n<=3)&&stages[0]===1&&
        stages.every((n,i)=>i===0||n===stages[i-1]||n===stages[i-1]+1||stages[i-1]===3&&n===1);
}
const fail=reason=>({status:'builder_unresolved',reason});
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
export function builderDays(split,count,customDayIntents){
    const sequence=automaticSplitIntents(split,count,customDayIntents);
    return sequence?sequence.map((intent,i)=>({id:'d'+(i+1),intent})):[];
}
// Schedule edits retain every authored exposure. A removed day remains an
// unresolved assignment until the athlete moves or removes it explicitly.
// The builder draft accepts d1–d6 even if the selected split has fewer days.
export function editBuilderTopology(q,split,count){
    if(!BUILDER_SPLITS[split]?.includes(count))return q;
    const next={...q,split,count,anchors:q.anchors.map(a=>({...a}))};
    if(['phul','phat'].includes(split)&&q.split!==split){
        if(!next.anchors.length)next.anchors=[
            {dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
            {dayId:'d1',exerciseId:'barbell_row',sets:3,role:'secondary_strength'},
            {dayId:'d2',exerciseId:'back_squat',sets:3,role:'primary_strength'},
            {dayId:'d2',exerciseId:'rdl',sets:3,role:'secondary_strength'}];
        if(q.phases.length===1&&q.phases[0].phase==='hypertrophy_accumulation')
            next.phases=[{...q.phases[0],phase:'mixed_accumulation'}];
    }
    if(split==='five_three_one'&&q.split!==split){
        // Do not erase authored lifts or change explicitly authored block lengths.
        if(!next.anchors.length)next.anchors=MAIN_LIFT_WAVE_DEFAULTS.map((exerciseId,i)=>({dayId:'d'+(i+1),exerciseId,sets:3,role:'primary_strength',percentage:{scheme:'531',tier:'t1'}}));
        if(q.phases.length===1&&q.phases[0].phase==='hypertrophy_accumulation')
            next.phases=[{...q.phases[0],phase:'strength_accumulation'}];
    }
    if(split==='texas'&&q.split!==split){
        if(!next.anchors.length){
            next.anchors=TEXAS_DAY_TYPES.flatMap((dayType,i)=>TEXAS_LIFTS.map(exerciseId=>({dayId:'d'+(i+1),exerciseId,sets:[5,2,1][i],role:'primary_strength',percentage:{scheme:'texas',tier:'t1',dayType}})));
            // A fresh default hypertrophy block is not an authored Texas prescription.
            if(q.phases.length===1&&q.phases[0].phase==='hypertrophy_accumulation')next.phases=[{phase:'strength_accumulation',weeks:1}];
        }
    }
    if(split==='five31_beginner'&&q.split!==split){
        if(!next.anchors.length){
            next.anchors=BEGINNER_MAIN_LIFTS.flatMap((_,i)=>['t1','t2'].map((tier,j)=>({dayId:'d'+(i+1),exerciseId:BEGINNER_MAIN_LIFTS[(i+j)%3],sets:[3,5][j],role:['primary_strength','secondary_strength'][j],percentage:{scheme:'531beg',tier}})));
            if(q.phases.length===1&&q.phases[0].phase==='hypertrophy_accumulation')next.phases=[{...q.phases[0],phase:'strength_accumulation'}];
        }
    }
    if(TIERED_WAVE_SCHEMES.includes(split)&&q.split!==split&&!next.anchors.length){
        next.anchors=TIERED_WAVE_PRIMARY.flatMap((exerciseId,i)=>[
            {dayId:'d'+(i+1),exerciseId,sets:split==='rippler'?5:6,role:'primary_strength',percentage:{scheme:split,tier:'t1'}},
            {dayId:'d'+(i+1),exerciseId:TIERED_WAVE_SECONDARY[i],sets:3,role:'secondary_strength',percentage:{scheme:split,tier:'t2'}}]);
        if(q.phases.length===1&&q.phases[0].phase==='hypertrophy_accumulation')
            next.phases=[{...q.phases[0],phase:'strength_accumulation',weeks:split==='rippler'?3:q.phases[0].weeks}];
    }
    if(split==='gzclp'&&q.split!==split&&!next.anchors.length){
        next.anchors=TIERED_WAVE_PRIMARY.flatMap((exerciseId,i)=>[
            {dayId:'d'+(i+1),exerciseId,sets:5,role:'primary_strength',percentage:{scheme:'gzclp',tier:'t1',stage:1}},
            {dayId:'d'+(i+1),exerciseId:TIERED_WAVE_SECONDARY[i],sets:3,role:'secondary_strength',percentage:{scheme:'gzclp',tier:'t2',stage:1}}]);
        if(q.phases.length===1&&q.phases[0].phase==='hypertrophy_accumulation')next.phases=[{phase:'strength_accumulation',weeks:1}];
    }
    if(split==='strength_fb'&&q.split!==split&&!next.anchors.length){
        // Bench/squat default with an incline exposure. Authored selections
        // can replace these; never erase an existing anchor or force deadlift.
        next.anchors=[
            {dayId:'d1',exerciseId:'back_squat',sets:3,role:'primary_strength'},
            {dayId:'d1',exerciseId:'barbell_bench',sets:2,role:'secondary_strength'},
            {dayId:'d2',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
            {dayId:'d2',exerciseId:'back_squat',sets:2,role:'secondary_strength'},
            {dayId:'d3',exerciseId:'back_squat',sets:3,role:'primary_strength'},
            {dayId:'d3',exerciseId:'incline_db_press',sets:2,role:'secondary_strength'}];
        if(q.phases.length===1&&q.phases[0].phase==='hypertrophy_accumulation')
            next.phases=[{...q.phases[0],phase:'strength_accumulation'}];
    }
    if(split==='academy_prep'&&q.split!==split&&!next.anchors.length){
        next.anchors=[
            {dayId:'d1',exerciseId:'back_squat',sets:3,role:'primary_strength'},
            {dayId:'d1',exerciseId:'barbell_bench',sets:2,role:'secondary_strength'},
            {dayId:'d2',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
            {dayId:'d2',exerciseId:'back_squat',sets:2,role:'secondary_strength'},
            {dayId:'d3',exerciseId:'incline_db_press',sets:3,role:'primary_strength'},
            {dayId:'d3',exerciseId:'back_squat',sets:2,role:'secondary_strength'}];
        if(q.phases.length===1&&q.phases[0].phase==='hypertrophy_accumulation')
            next.phases=[{...q.phases[0],phase:'strength_accumulation'}];
    }
    if(split==='sbd_power'&&q.split!==split&&!next.anchors.length){
        next.anchors=['back_squat','barbell_bench','conventional_deadlift',...(count===4?['barbell_bench']:[])].map((exerciseId,i)=>
            ({dayId:'d'+(i+1),exerciseId,sets:i===3?3:4,role:i===3?'secondary_strength':'primary_strength'}));
        if(q.phases.length===1&&q.phases[0].phase==='hypertrophy_accumulation')
            next.phases=[{...q.phases[0],phase:'strength_accumulation'}];
    }
    if(split==='custom'){
        const defaults={3:['upper','lower','full'],4:['upper','lower','push','pull'],
            5:['upper','lower','pull','push','legs'],6:['upper','lower','push','pull','legs','full']};
        const previous=q.customDayIntents??[];
        next.customDayIntents=Array.from({length:count},(_,i)=>
            CUSTOM_DAY_INTENTS.includes(previous[i])?previous[i]:defaults[count][i]);
    }
    return next;
}
// Removing a block explicitly removes only its corresponding authored stage.
// Appending an unreviewed block leaves a missing trailing stage. Removing an
// existing block must still remove its corresponding stage, even when the
// list is incomplete; otherwise the edit could silently align the wrong stages.
export function removeBuilderBlock(q,index){
    if(!Number.isInteger(index)||index<1||index>=q.phases.length)return q;
    return {...q,phases:q.phases.filter((_,i)=>i!==index),anchors:q.anchors.map(a=>
        Array.isArray(a.percentageStages)&&index<a.percentageStages.length?{...a,percentageStages:a.percentageStages.filter((_,i)=>i!==index)}:a)};
}
export function unresolvedBuilderAnchors(q){
    const days=builderDays(q.split,q.count,q.customDayIntents);
    return q.anchors.filter(a=>!days.some(d=>d.id===a.dayId));
}
// New Builder plans cap exercises per session by its length and narrow the
// exercise-count gap between days (construct-week visitBalance). Saved
// recipes without this field keep their original construction.
const SESSION_VISIT_BALANCE='session_budget_v1';
// They also order each day by muscle (prescription-policy), focus muscles
// first; without the field a day's accessories stay in catalog order.
const EXERCISE_ORDER='by_muscle_v1';
export function normalizeBuilderChoices(q){
    if(!q||typeof q.name!=='string'||!q.name.trim()||q.name.trim().length>80||
        !BUILDER_OPERATIONS.includes(q.operation)||
        !BUILDER_EXPERIENCE.includes(q.experience)||
        !BUILDER_VOLUME_APPROACHES.includes(q.volumeApproach)||
        !integer(q.minutes,BUILDER_MINUTES.min,BUILDER_MINUTES.max)||!integer(q.barbellCap,BUILDER_BARBELL_CAP.min,BUILDER_BARBELL_CAP.max)||
        q.weeklyVolumeRamp!==undefined&&!['standard','flat'].includes(q.weeklyVolumeRamp)||
        q.readinessMode!==undefined&&!['off','advisory','review'].includes(q.readinessMode)||
        !Array.isArray(q.equipment)||!q.equipment.length||new Set(q.equipment).size!==q.equipment.length||
        q.equipment.some(e=>!BUILDER_EQUIPMENT.includes(e))||
        !q.musclePriorities||Object.entries(q.musclePriorities).some(([m,v])=>!BUILDER_MUSCLES.includes(m)||
            !BUILDER_PRIORITY_LEVELS.includes(v))||
        !['allowBodyweight','allowTricepsOnLower','allowSupersets','includeWarmups'].every(k=>typeof q[k]==='boolean')||
        (q.automaticPairing!==undefined&&!['none','ordered_sequence','superset'].includes(q.automaticPairing)||q.automaticPairing==='superset'&&!q.allowSupersets)||
        !['liveAdjustmentEnabled','lighterLoadsEnabled','adaptiveRestEnabled'].every(k=>q[k]===undefined||typeof q[k]==='boolean')||
        !BUILDER_STRENGTH_STYLES.includes(q.strengthStyle)||
        q.strengthBarbellCap!==undefined&&!integer(q.strengthBarbellCap,q.barbellCap,BUILDER_BARBELL_CAP.max)||
        q.selectionSeed!==undefined&&!integer(q.selectionSeed,0,0xffffffff)||
        q.gripPause!==undefined&&typeof q.gripPause!=='boolean'||
        q.amplifiers!==undefined&&typeof q.amplifiers!=='boolean'||
        q.lightWeeks!==undefined&&typeof q.lightWeeks!=='boolean'||
        !Array.isArray(q.phases)||!integer(q.phases.length,BUILDER_PHASE_COUNT.min,BUILDER_PHASE_COUNT.max)||
        q.phases.some(p=>!BUILDER_PHASES.includes(p.phase)||!integer(p.weeks,1,104))||
        q.phases.reduce((n,p)=>n+p.weeks,0)>104||
        q.operation==='create_program'&&q.phases.length!==1)return fail('INVALID_BUILDER_CHOICES');
    if(q.phases.some(p=>p.strengthStyle!==undefined&&(!['create_cycle','create_continuous'].includes(q.operation)||!['strength_accumulation','intensification','peak'].includes(p.phase)||!['straight_curve','top_backoff'].includes(p.strengthStyle)||!Array.isArray(q.anchors)||q.anchors.some(a=>a?.percentage))))return fail('INVALID_BLOCK_LOADING');
    if(q.maximumAccessorySets!==undefined&&(!integer(q.maximumAccessorySets,2,8)||q.operation!=='create_program'||
        q.phases.length!==1||q.phases[0].phase!=='hypertrophy_accumulation'||
        !['full_body','upper_lower','ppl','ulppl','pplul','custom'].includes(q.split)||
        q.automaticPairing&&q.automaticPairing!=='none'||q.personalExerciseIds?.length||!Array.isArray(q.anchors)||q.anchors.some(a=>a.percentage!==undefined)))
        return fail('ACCESSORY_SET_CAP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED');
    if(q.weeklyVolumeRamp==='flat'&&(q.operation!=='create_program'||q.phases.length!==1||q.phases[0].phase!=='hypertrophy_accumulation'||
        !['full_body','upper_lower','ppl','ulppl','pplul','custom','full_body_patterns'].includes(q.split)))return fail('FLAT_VOLUME_RAMP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED');
    if(q.directSessionCaps!==undefined&&(!validDirectSessionCaps(q.directSessionCaps)||q.operation!=='create_program'||
        q.phases.length!==1||q.phases[0].phase!=='hypertrophy_accumulation'||
        !['full_body','upper_lower','ppl','ulppl','pplul','custom','full_body_patterns'].includes(q.split)||
        q.automaticPairing&&q.automaticPairing!=='none'||q.personalExerciseIds?.length))
        return fail('DIRECT_SESSION_CAPS_ORDINARY_FINITE_HYPERTROPHY_REQUIRED');
    const ordinary=['full_body','upper_lower','ppl','ulppl','pplul','custom','full_body_patterns'].includes(q.split);
    if(q.allocation!==undefined&&(!validAllocation(q.allocation)||!ordinary||q.operation!=='create_program'||
        q.phases.length!==1||q.phases[0].phase!=='hypertrophy_accumulation'||q.personalExerciseIds?.length||
        q.phases[0].weeks!==q.allocation.floors.length||Object.keys(q.allocation.focus).some(m=>!['high','primary','specialization'].includes(q.musclePriorities[m]))))
        return fail('ALLOCATION_REQUIRES_MATCHED_HYPERTROPHY_BLOCK');
    if(q.trapEmphasis!==undefined&&(!['elevation','retraction'].includes(q.trapEmphasis)||!ordinary||
        !['high','specialization','primary'].includes(q.musclePriorities.traps)||q.operation!=='create_program'||
        q.phases.length!==1||q.phases[0].phase!=='hypertrophy_accumulation'||q.personalExerciseIds?.length||
        q.automaticPairing&&q.automaticPairing!=='none'))return fail('FOCUSED_TRAP_HYPERTROPHY_REQUIRED');
    const direct=q.directMinimumSets;
    let reviewedDoseBounds;
    if(direct!==undefined){
        if(!direct||typeof direct!=='object'||Array.isArray(direct)||Object.keys(direct).length<1||Object.keys(direct).length>4||
            Object.entries(direct).some(([m,n])=>![...BUILDER_MUSCLES,'lats','upper_back'].includes(m)||!integer(n,2,20))||
            !ordinary||q.operation==='create_continuous'||!q.phases.some(p=>p.phase==='hypertrophy_accumulation')||
            q.phases.some(p=>p.phase!=='hypertrophy_accumulation'&&(q.operation!=='create_cycle'||p.phase!=='recovery'))||
            q.personalExerciseIds?.length||(!Array.isArray(q.anchors)||q.anchors.some(a=>a?.percentage!==undefined)))
            return fail('DIRECT_MINIMUM_FINITE_HYPERTROPHY_REQUIRED');
        const athlete={experience:q.experience,volumeApproach:q.volumeApproach,musclePriorities:q.musclePriorities};
        const reference=referenceAthleteBounds(athlete,{builder:true});
        if(reference.status!=='bounds_ready')return fail('DIRECT_MINIMUM_REFERENCE_UNAVAILABLE');
        reviewedDoseBounds=Object.entries(direct).sort(([a],[b])=>a.localeCompare(b)).map(([m,n])=>{
            const original=reference.bounds.find(t=>t.id==='direct.'+m),min=n*1000;
            return original?{id:original.id,min,preferred:Math.max(min,original.preferred),max:original.max}:null;
        });
        const checked=referenceAthleteBounds({...athlete,reviewedDoseBounds},{builder:true});
        if(checked.status!=='bounds_ready')return fail(checked.reason);
    }
    const perPhaseCap=q.phases.some(p=>p.maximumAccessorySets!==undefined);
    if(perPhaseCap&&(!ordinary||q.operation!=='create_cycle'||q.maximumAccessorySets!==undefined||
        q.automaticPairing&&q.automaticPairing!=='none'||q.personalExerciseIds?.length||(!Array.isArray(q.anchors)||q.anchors.some(a=>a?.percentage!==undefined))||
        q.phases.some(p=>p.maximumAccessorySets!==undefined&&(p.phase!=='hypertrophy_accumulation'||!integer(p.maximumAccessorySets,2,8)))))
        return fail('PHASE_ACCESSORY_CAP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED');
    const days=builderDays(q.split,q.count,q.customDayIntents).map(d=>({...d,maximumSeconds:q.minutes*60,
        overheadSeconds:420,maxVisits:12,maxBarbellVisits:q.barbellCap}));
    if(!days.length)return fail('INVALID_SPLIT_FREQUENCY');
    const scheduleMode=q.scheduleMode??'flexible';
    if(!['flexible','strict'].includes(scheduleMode))return fail('INVALID_BUILDER_SCHEDULE_MODE');
    let calendar={mode:'flexible'};
    if(scheduleMode==='strict'){
        const offsets=q.scheduleOffsets;
        if(dayNumber(q.scheduleAnchor)===null||!offsets||typeof offsets!=='object'||Array.isArray(offsets)||
            Object.entries(offsets).some(([k,n])=>!/^d[1-6]$/.test(k)||!integer(n,0,6)))return fail('BUILDER_STRICT_DATES_REQUIRED');
        const patterns=days.map(d=>({dayId:d.id,offset:offsets[d.id]}));
        if(patterns.some((p,i)=>!integer(p.offset,0,6)||i>0&&p.offset<=patterns[i-1].offset))return fail('BUILDER_STRICT_ORDER_REQUIRED');
        calendar={mode:'strict',anchorDate:q.scheduleAnchor,patterns,minimumGapDays:1};
    }
    if(!Array.isArray(q.anchors)||q.anchors.some(a=>!days.some(d=>d.id===a.dayId)||
        typeof a.exerciseId!=='string'||!a.exerciseId||!integer(a.sets,1,a.percentage===undefined?8:20)||
        !['primary_strength','secondary_strength'].includes(a.role))||
        new Set(q.anchors.map(a=>a.dayId+':'+a.exerciseId)).size!==q.anchors.length)
        return fail('INVALID_LIFT_SELECTION');
    if(q.anchors.some(a=>a.percentageStages!==undefined&&(a.percentage?.scheme!=='gzclp'||q.operation!=='create_cycle'||
        !validBuilderStageSequence(a.percentageStages)||a.percentageStages.length!==q.phases.length)))return fail('BUILDER_GZCLP_STAGE_SEQUENCE_REQUIRED');
    if(q.split==='phul'&&q.phases.some(p=>!validPhulBlock(days,p.phase,q.anchors)))
        return fail('PHUL_POWER_DAYS_REQUIRED');
    if(q.split==='phat'&&q.phases.some(p=>!validPhatBlock(days,p.phase,q.anchors)))
        return fail('PHAT_POWER_DAYS_REQUIRED');
    if(q.split==='five_three_one'&&q.phases.some(p=>!validMainLiftWaveBlock(days,p.phase,p.weeks,q.anchors)))
        return fail('MAIN_LIFT_WAVE_REQUIRED');
    if(q.split==='texas'&&q.phases.some(p=>!validTexasBlock(days,p.phase,p.weeks,q.anchors)))
        return fail('TEXAS_LINKED_DAYS_REQUIRED');
    if(q.split==='five31_beginner'&&q.phases.some(p=>!validBeginnerWaveBlock(days,p.phase,p.weeks,q.anchors)))
        return fail('BEGINNER_LINKED_WAVE_REQUIRED');
    if(TIERED_WAVE_SCHEMES.includes(q.split)&&q.phases.some(p=>!validTieredWaveBlock(q.split,days,p.phase,p.weeks,q.anchors)))
        return fail('TIERED_WAVE_COMPLETE_ANCHORS_REQUIRED');
    if(q.split==='gzclp'&&q.phases.some(p=>!validGzclpBlock(days,p.phase,p.weeks,q.anchors)))return fail('GZCLP_COMPLETE_TIERED_ANCHORS_REQUIRED');
    if(q.split==='upper_lower_alt'&&(q.operation!=='create_program'||q.phases.length!==1||
        q.phases[0].phase!=='hypertrophy_accumulation'||q.phases[0].weeks<2||q.phases[0].weeks%2||
        q.anchors.length||q.personalExerciseIds?.length||q.automaticPairing&&q.automaticPairing!=='none'))
        return fail('ALTERNATING_UPPER_LOWER_FINITE_EVEN_BLOCK_REQUIRED');
    if(q.split==='academy_prep'&&q.phases.some(p=>!validAcademyPrepBlock(days,p.phase,p.weeks,q.anchors)))return fail('ACADEMY_PREP_STRENGTH_DAYS_REQUIRED');
    if(q.split==='strength_fb'&&q.phases.some(p=>!validStrengthFullBlock(days,p.phase,p.weeks,q.anchors)))return fail('STRENGTH_FULL_BODY_ANCHORS_REQUIRED');
    if(q.split==='sbd_power'&&q.phases.some(p=>!validSbdBlock(days,p.phase,p.weeks,q.anchors)))return fail('SBD_COMPETITION_ANCHORS_REQUIRED');
    const authoredPercentage=q.anchors.filter(a=>a.percentage!==undefined);
    if(authoredPercentage.length){
        if(q.operation==='create_continuous')return fail('BUILDER_PERCENTAGE_FINITE_PLAN_REQUIRED');
        if(!q.equipment.includes('barbell'))return fail('BUILDER_PERCENTAGE_EQUIPMENT_REQUIRED');
        for(const a of authoredPercentage){
            const o=builderPercentageOption(a.percentage);
            if(!validBuilderPercentage(a.percentage)||a.role!==o.role)return fail('BUILDER_PERCENTAGE_SPEC_REQUIRED');
            if(a.sets!==o.sets)return fail('BUILDER_PERCENTAGE_DOSE_REQUIRED');
            if(q.phases.some((p,i)=>!o.weeks.includes(p.weeks)||!compilePercentagePrescription({...a.percentage,
                blockId:'block'+i,week:1,weeks:p.weeks,phase:p.phase})))return fail('BUILDER_PERCENTAGE_PHASE_REQUIRED');
        }
        if(!completeBuilderPercentageGroups(authoredPercentage,days))return fail('BUILDER_LINKED_PERCENTAGE_GROUP_REQUIRED');
    }
    if(!Array.isArray(q.excludedExerciseIds)||q.excludedExerciseIds.some(id=>typeof id!=='string'||!id)||
        new Set(q.excludedExerciseIds).size!==q.excludedExerciseIds.length)return fail('INVALID_EXCLUSIONS');
    if(q.anchors.some(a=>q.excludedExerciseIds.includes(a.exerciseId)))return fail('REQUIRED_LIFT_EXCLUDED');
    const personalExerciseIds=q.personalExerciseIds??[];
    if(!Array.isArray(personalExerciseIds)||personalExerciseIds.length>30||new Set(personalExerciseIds).size!==personalExerciseIds.length||
        personalExerciseIds.some(id=>typeof id!=='string'||!id.startsWith('custom:')||id.length>80)||
        personalExerciseIds.length&&(q.operation==='create_continuous'&&(!['manual','hypertrophy'].includes(q.goal)||q.phases.length!==1||q.automaticPairing&&q.automaticPairing!=='none')||
            !q.phases.some(p=>['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(p.phase))))
        return fail('PERSONAL_EXERCISE_BUILDER_SCOPE_REQUIRED');
    const workload=['ulppl','pplul'].includes(q.split)&&q.spreadSessions===true?
        {workloadPolicy:q.forearmsOnLower===true?'spread_v2':'spread_upper_v2'}:{};
    // A glute focus split prioritises glutes unless the athlete set glutes
    // themselves: otherwise its glute days carried the same glute dose as any
    // split (about five direct sets a week). The saved preferences carry the
    // same map as the construction, or the plan review refuses the mismatch.
    const musclePriorities={...(q.split==='glute_focus'&&q.musclePriorities.glutes===undefined?{glutes:'high'}:{}),...structuredClone(q.musclePriorities)};
    const preferences={...workload,...(q.allocation?{allocation:structuredClone(q.allocation)}:{}),...(q.trapEmphasis?{trapEmphasis:q.trapEmphasis}:{}),name:q.name.trim(),split:q.split,days:q.count,minutes:q.minutes,experience:q.experience,
        ...(q.split==='custom'?{customDayIntents:[...q.customDayIntents]}:{}),
        ...(personalExerciseIds.length?{personalExerciseIds:[...personalExerciseIds]}:{}),
        ...(q.maximumAccessorySets!==undefined?{maximumAccessorySets:q.maximumAccessorySets}:{}),
        ...(q.directSessionCaps!==undefined?{directSessionCaps:structuredClone(q.directSessionCaps)}:{}),
        ...(q.weeklyVolumeRamp!==undefined?{weeklyVolumeRamp:q.weeklyVolumeRamp}:{}),
        ...(reviewedDoseBounds?{reviewedDoseBounds:structuredClone(reviewedDoseBounds)}:{}),
        volumeApproach:q.volumeApproach,musclePriorities:structuredClone(musclePriorities),
        focus:Object.keys(musclePriorities).filter(m=>['high','specialization','primary'].includes(musclePriorities[m])),
        equipment:[...q.equipment],barbellCap:q.barbellCap,...(q.strengthBarbellCap!==undefined?{strengthBarbellCap:q.strengthBarbellCap}:{}),gripPause:q.gripPause===false?'off':'on',amplifiers:q.amplifiers===false?'off':'on',lightWeeks:q.lightWeeks===false?'off':'on',allowBodyweight:q.allowBodyweight,
        allowTricepsOnLower:q.allowTricepsOnLower,allowSupersets:q.allowSupersets,includeWarmups:q.includeWarmups,
        strengthStyle:q.strengthStyle,anchors:structuredClone(q.anchors),excludedExerciseIds:[...q.excludedExerciseIds],
        ...(q.automaticPairing&&q.automaticPairing!=='none'?{automaticPairing:q.automaticPairing}:{}),
        ...(q.readinessMode!==undefined?{readinessMode:q.readinessMode}:{}),
        ...(q.liveAdjustmentEnabled!==undefined?{liveAdjustmentEnabled:q.liveAdjustmentEnabled}:{}),
        ...(q.lighterLoadsEnabled!==undefined?{lighterLoadsEnabled:q.lighterLoadsEnabled}:{}),
        ...(q.adaptiveRestEnabled!==undefined?{adaptiveRestEnabled:q.adaptiveRestEnabled}:{})};
    const input={...workload,...(q.allocation?{allocation:structuredClone(q.allocation)}:{}),...(q.trapEmphasis?{trapEmphasis:q.trapEmphasis}:{}),visitBalance:SESSION_VISIT_BALANCE,
        // Builder plans made from Dec 29 on hold each major muscle at 4 weekly
        // sets (automatic-intent); a saved recipe without it replays as built.
        weeklyFloor:'on',curlMix:'review',...(q.preferCommon===true?{preferCommon:true}:{}),...(q.selectionSeed!==undefined?{selectionSeed:q.selectionSeed}:{}),
        // Strength and peak blocks pause direct forearm work so grip stays
        // fresh for heavy pulls (Haiden, Dec 29: "Use all four"); a strength
        // block may allow more barbell lifts a day than the rest of the plan.
        gripPause:q.gripPause===false?'off':'on',amplifiers:q.amplifiers===false?'off':'on',lightWeeks:q.lightWeeks===false?'off':'on',...(q.strengthBarbellCap!==undefined?{strengthBarbellCap:q.strengthBarbellCap}:{}),exerciseOrder:EXERCISE_ORDER,athlete:{experience:q.experience,volumeApproach:q.volumeApproach,musclePriorities,
        ...(reviewedDoseBounds?{reviewedDoseBounds:structuredClone(reviewedDoseBounds)}:{})},
        split:q.split,days,equipment:[...q.equipment],allowBodyweight:q.allowBodyweight,
        allowTricepsOnLower:q.allowTricepsOnLower,allowSupersets:q.allowSupersets,
        excludedExerciseIds:[...q.excludedExerciseIds],strengthExposureMode:'auto',strengthStyle:q.strengthStyle,
        phases:q.phases.map((p,i)=>({id:'block'+i,phase:p.phase,weeks:p.weeks,...(p.strengthStyle?{strengthStyle:p.strengthStyle}:{}),
            // Up to five sets of one accessory for higher volume or an
            // advanced lifter, four otherwise (program audit DAY_LIFT_SETS).
            maximumAccessorySets:p.maximumAccessorySets??q.maximumAccessorySets??(q.volumeApproach==='high_volume'||q.experience==='advanced'?5:4),
            ...(q.directSessionCaps!==undefined?{directSessionCaps:structuredClone(q.directSessionCaps)}:{}),
            ...(q.weeklyVolumeRamp!==undefined?{weeklyVolumeRamp:q.weeklyVolumeRamp}:{}),
            anchors:q.anchors.map(a=>{
                const {percentageStages,...base}=a;
                if(percentageStages){const stage=percentageStages[i];return {...base,sets:base.percentage.tier==='t2'?3:[5,6,10][stage-1],percentage:{...base.percentage,stage}};}
                // A main lift's sets are its ceiling (Priority 5, Normal 4), not
                // where every block starts: hypertrophy blocks run it as 3 sets of
                // moderate reps, strength blocks at 3 top sets plus back-offs on
                // the heavy day and its full count on a second exposure, a peak
                // at 2 (Haiden's SekuFit plan, Dec 25 2026).
                if(base.percentage!==undefined)return {...base,sets:p.phase==='peak'?Math.min(2,a.sets):a.sets};
                return {...base,sets:mainLiftPhaseSets(a.sets,p.phase,a.role??'primary_strength',q.split)};
            })}))};
    let configuration;
    if(q.operation==='create_continuous'){
        const rotate=q.goal!==undefined&&q.goal!=='manual';
        if(rotate){
            const strategy=reviewCoachPhaseStrategy(q.goal,q.phases);
            if(strategy.status!=='phase_strategy_ready')return strategy;
            // A one-week peak has no same-phase two-week evidence. The
            // custom/manual builder still permits that fixed plan.
            if(q.phases.some(p=>p.phase==='peak'&&p.weeks<2))
                return fail('AUTO_ROTATION_REQUIRES_TWO_WEEK_PEAK');
            if(q.goal!=='hypertrophy'&&!q.anchors.some(a=>a.role==='primary_strength'))
                return fail('REVIEWED_STRENGTH_ANCHORS_REQUIRED');
            preferences.goal=strategy.goal;preferences.phaseStrategy=strategy.phaseStrategy;
        }
        const r=continuousPreset(q.preset,rotate?{}:{phase:false});
        if(r.status!=='continuous_ready')return r;
        configuration=r.configuration;
    }
    return {status:'builder_ready',operation:q.operation,kind:'automatic',preferences,input,configuration,calendar};
}


// Report actual failed review evidence. A bounded search failure is not a
// mathematical infeasibility certificate. No settings or doses are changed.
export function describeBuilderConstructionFailure(result){
    if(result?.reason!=='CONSTRUCTION_UNRESOLVED')return null;
    const construction=result.detail;
    if(!construction||construction.reason!=='WEEK_CONSTRUCTION_REFUSED')return null;
    const original=construction.detail;
    const alternative=construction.compactPullDoseAttempt?.detail;
    const candidates=[original,alternative,construction.compactCorePlacementAttempt?.detail,
        construction.provisionalDirectFloorAttempt?.detail,construction.compactShoulderPlacementAttempt?.detail,
        construction.compactRoundedShoulderPlacementAttempt?.detail].filter(d=>Array.isArray(d?.result?.evidence?.unmet));
    if(!candidates.length)return null;
    const constrained=construction.constrainedSessionAttempt?.detail;
    const constrainedEvidence=constrained?.result?.evidence;
    const usableConstrained=construction.constrainedSessionAttempt?.reason==='WEEK_CONSTRUCTION_REFUSED'&&
        constrainedEvidence?.candidateCapacity&&Array.isArray(constrainedEvidence.unmet);
    const last=usableConstrained?constrained:candidates.sort((a,b)=>(b.absoluteWeek??0)-(a.absoluteWeek??0)||
        a.result.evidence.unmet.reduce((n,t)=>n+t.minimum-t.actual,0)-
        b.result.evidence.unmet.reduce((n,t)=>n+t.minimum-t.actual,0))[0];
    const e=last.result.evidence;
    if(!['MINIMUM_DOSE_UNRESOLVED','MINIMUM_DAY_VISITS_UNRESOLVED','REQUIRED_VISIT_CONFLICT','SEARCH_LIMIT'].includes(last.result.reason))return null;
    const capacity=e.candidateCapacity;
    const nearest=capacity?.kind==='nearest_partial_allocation_not_feasibility_proof'&&
        Array.isArray(capacity.deficits)&&Array.isArray(capacity.days);
    const deficitSource=nearest?capacity.deficits:e.unmet;
    const deficits=deficitSource.filter(t=>typeof t.id==='string'&&Number.isFinite(t.actual)&&Number.isFinite(t.minimum)&&t.minimum>t.actual)
        .map(t=>({id:t.id,achieved:t.actual/1000,
            // Direct credits are indivisible; a strict floor of 6.054
            // requires seven executable sets. Do not round the hard bound
            // downward or pretend the athlete performed a partial set.
            required:t.id.startsWith('direct.')?Math.ceil(t.minimum/1000):t.minimum/1000,
            ...(t.id.startsWith('direct.')?{calculatedMinimum:t.minimum/1000}:{}),
            ...(nearest?{candidateCount:t.candidateCount,availableCount:t.availableCount,
                blockedBy:{...t.blockedBy},dayIds:[...new Set((t.candidates??[]).map(c=>c.dayId))]}:{})}));
    const sessionCapacity=nearest?capacity.days.map(d=>({id:d.dayId,usedMinutes:Math.round(d.seconds/60*10)/10,
        maximumMinutes:d.maximumSeconds/60,remainingSeconds:d.remainingSeconds,visits:d.visits,maxVisits:d.maxVisits})):null;
    const allBlocked=nearest&&deficits.length>0&&deficits.every(d=>d.availableCount===0);
    const timeBlocked=allBlocked&&deficits.every(d=>d.candidateCount>0&&d.blockedBy.TIME_CAP===d.candidateCount);
    const missingCandidates=nearest&&deficits.some(d=>d.candidateCount===0);
    const displaced=usableConstrained?(e.jointCoverageAttempt??e.coverageReservationAttempt)?.evidence?.unmet??[]:[];
    return {week:last.absoluteWeek??null,reason:last.result.reason,deficits,
        ...(usableConstrained?{constrainedCoverage:true,competingCoverage:displaced.map(t=>({id:t.id,achieved:t.actual/1000,
            required:t.id.startsWith('direct.')?Math.ceil(t.minimum/1000):t.minimum/1000}))}:{}),
        days:(e.unmetDays??[]).map(d=>({id:d.dayId,achieved:d.actual,required:d.minimum})),
        ...(nearest?{sessionCapacity,capacityClassification:missingCandidates?'no_eligible_candidates':
            timeBlocked?'time_saturated_attempt':allBlocked?'capacity_blocked_attempt':'unresolved_search'}:{})};
}


// A refusal is not a plan, and an unresolved search is not proof that the
// requested training is impossible. Keep only stable reason codes in the
// presentation; never expose the raw request, stack or archived data.
export function describeBuilderReviewRefusal(result){
    if(!result||result.status==='operation_review')return null;
    const safeCode=value=>typeof value==='string'&&/^[A-Z][A-Z0-9_]{1,95}$/.test(value)?value:null;
    const reason=safeCode(result.reason)??'PLAN_REVIEW_UNRESOLVED';
    const detail=reason==='CONSTRUCTION_UNRESOLVED'?safeCode(result.detail?.reason):null;
    const message=({
        PLAN_CREATION_STALE:'The saved workspace changed during review. Review the current choices again.',
        ACTIVE_WORKOUT_LOCK:'Finish or safely leave the active workout before creating a separate plan.',
        CREATION_SCHEDULE_START_MUST_NOT_PRECEDE_TODAY:'Choose a first training date that is today or later.',
        EXACT_BUILDER_PERSONAL_EQUIPMENT_REQUIRED:'Review the availability and equipment of your selected personal exercises.',
        NORMALIZED_CREATION_CHOICES_REQUIRED:'Check the training choices before requesting a new review.',
        CONSTRUCTION_UNRESOLVED:'The engine could not construct an audited plan from these exact choices. Review the requested lifts, schedule, equipment and volume. This does not establish that every possible allocation is infeasible.'
    })[reason]??'The engine did not approve this training plan. Review the saved choices and try again. No automatic changes have been made.';
    return {reason,detail,message};
}
