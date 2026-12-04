import {EXERCISES} from '../modules/next-engine/exercise-db.js';

// Shared exact automatic input for quality acceptance and performance.
export function focusedCycleFixture(minutes=120){
    const days=['upper','lower','push','pull','legs'].map((intent,i)=>({
        id:'d'+(i+1),intent,maximumSeconds:minutes*60,overheadSeconds:420,maxVisits:12,maxBarbellVisits:2}));
    const anchors=[
        {dayId:'d1',exerciseId:'barbell_bench',sets:3},
        {dayId:'d2',exerciseId:'back_squat',sets:3},
        {dayId:'d3',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'},
        {dayId:'d5',exerciseId:'back_squat',sets:3}
    ];
    const preferences={split:'ulppl',volumeApproach:'high_volume',allowTricepsOnLower:true,
        focus:['chest','triceps','biceps','traps','forearms']};
    const input={athlete:{experience:'advanced',volumeApproach:'high_volume',
        musclePriorities:{chest:'high',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'}},
        split:'ulppl',days,catalog:EXERCISES,equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        allowBodyweight:false,allowTricepsOnLower:true,excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
        strengthExposureMode:'auto',strengthStyle:'top_backoff',
        phases:['hypertrophy_accumulation','strength_accumulation','peak'].map((phase,i)=>({
            id:'block'+i,phase,weeks:[10,5,3][i],maximumAccessorySets:5,
            anchors:anchors.map(a=>({...a,sets:phase==='peak'?2:a.sets}))
        }))};
    return {preferences,input};
}

export function commonIntentFixture(api,minutes){
    const {input}=focusedCycleFixture(minutes);
    // The incumbent supports standard/minimalist, not high_volume.
    // Balanced vs standard is common intent, not identical dose policy.
    input.athlete.volumeApproach='balanced';
    const focus=Object.fromEntries(Object.entries(input.athlete.musclePriorities)
        .filter(([,p])=>p!=='maintenance').map(([m,p])=>[m,p==='specialization'?2:1]));
    const config={name:'Paired benchmark',unit:'lb',goal:'both',experience:'advanced',
        split:'ulppl',days:5,session:minutes===90?'s90':'s120',weeks:10,progression:'auto',deload:false,
        equipment:[...input.equipment.filter(e=>e!=='leg_press'),'legpress'],
        focus,focusList:Object.keys(focus),reduce:['front_delts'],barbellCap:2,noBodyweight:true,
        noSupersets:true,volumeApproach:'standard',
        strengthPreferences:{bench_press:{priority:'high',frequency:2,secondaryExerciseId:'incline_db_press'},
            back_squat:{priority:'high',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}};
    const seed=7010,banned=[...input.excludedExerciseIds];
    const normalized=api.shellConfigToNextRequest(config,banned,api.EXERCISES,seed);
    input.excludedExerciseIds=[...new Set([...banned,...normalized.preferences.avoidedExercises])].sort();
    input.equipment=input.equipment.filter(e=>normalized.equipment.available.includes(e));
    const blocks=input.phases.map(p=>({phase:p.phase,weeks:p.weeks,split:'ulppl',days:5}));
    return {input,config,seed,banned,normalized,blocks,focus:Object.keys(focus),
        definitions:new Map(input.catalog.map(e=>[e.id,e]))};
}
