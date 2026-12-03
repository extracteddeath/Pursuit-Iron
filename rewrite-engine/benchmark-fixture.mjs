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
