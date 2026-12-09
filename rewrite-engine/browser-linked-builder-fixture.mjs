// Shared development-only fixture: actual builder choices and exact explicit linked parts.
// A separate balanced full-body profile accommodates three bench exposures;
// it does not alter the accepted advanced high-volume ULPPL fixture.
export function linkedBuilderFixture(scheme){
    if(!['531beg','texas'].includes(scheme))throw Error('Unsupported linked fixture');
    const supplemental=scheme==='531beg',groupKind=supplemental?'531beg-fsl-v1':'texas-v1',
        parts=supplemental?['t1','t2']:['tx_volume','tx_recovery','tx_intensity'],
        keys=supplemental?['531beg-main','531beg-fsl']:['texas-volume','texas-recovery','texas-intensity'],
        sets=supplemental?[3,5]:[5,2,1],weeks=supplemental?4:1;
    const anchors=parts.map((part,i)=>({dayId:'d'+(i+1),exerciseId:'barbell_bench',sets:sets[i],
        role:supplemental&&i===1?'secondary_strength':'primary_strength',
        percentage:{scheme,tier:supplemental?part:'t1',...(!supplemental?{dayType:part}:{})}}));
    const ordinary={dayId:'d3',exerciseId:'back_squat',sets:3,role:'primary_strength'};
    const choices={name:'Mounted linked '+scheme,operation:'create_program',preset:'auto_coach',goal:'manual',
        experience:'advanced',volumeApproach:'balanced',split:'full_body',count:3,minutes:180,barbellCap:2,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
        automaticPairing:'none',liveAdjustmentEnabled:false,adaptiveRestEnabled:false,scheduleMode:'flexible',
        strengthStyle:'top_backoff',phases:[{phase:'strength_accumulation',weeks}],anchors:[ordinary],
        excludedExerciseIds:['conventional_deadlift','barbell_ohp']};
    return {choices,anchors,ordinary,parts,keys,sets,weeks,groupKind};
}
