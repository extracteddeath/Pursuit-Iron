// One native-portable topology authority for automatic construction and builder.
// Preserve the rewrite's supported frequencies and original main topology
// sequences for each restored family. These are weekly structures, not
// branded loading protocols; do not expose protocol-dependent families here
// until their dose and progression contracts are implemented.
const repeat=(pattern,n)=>Array.from({length:n},(_,i)=>pattern[i%pattern.length]);
const byFrequency=(pattern,counts)=>Object.fromEntries(counts.map(n=>[n,repeat(pattern,n)]));
const raw={
    full_body:byFrequency(['full'],[2,3,4,5,6]),
    full_body_patterns:byFrequency(['full'],[2,3,4,5,6]),
    upper_lower:byFrequency(['upper','lower'],[2,3,4,5,6]),
    upper_lower_alt:{3:['upper','lower','upper']},
    phul:{4:['upper','lower','upper','lower']},
    phat:{5:['upper','lower','back_day','legs','chest']},
    five_three_one:{4:['press_focus','deadlift_focus','bench_focus','squat_focus']},
    texas:{3:['strength_full','strength_full','strength_full']},
    five31_beginner:{3:['squat_focus','bench_focus','deadlift_focus']},
    rippler:{4:['squat_focus','bench_focus','deadlift_focus','press_focus']},
    jt:{4:['squat_focus','bench_focus','deadlift_focus','press_focus']},
    gzclp:{4:['squat_focus','bench_focus','deadlift_focus','press_focus']},
    strength_fb:{3:['strength_full','strength_full','strength_full']},
    academy_prep:{3:['strength_full','strength_full','strength_full'],4:['strength_full','strength_full','strength_full','full']},
    sbd_power:{3:['squat_focus','bench_focus','deadlift_focus'],4:['squat_focus','bench_focus','deadlift_focus','upper']},
    ppl:byFrequency(['push','pull','legs'],[3,4,5,6]),
    ulppl:{5:['upper','lower','push','pull','legs']},
    pplul:{5:['push','pull','legs','upper','lower']},
    arnold:{6:['chest_back','shoulders_arms','legs','chest_back','shoulders_arms','legs']},
    hybrid:{5:['upper','lower','push','pull','legs']},
    bro:{5:['chest','back_day','shoulders','legs','arms'],6:['chest','back_day','shoulders','legs','arms','legs']},
    glute_focus:{3:['glute','upper','glute'],4:['glute','upper','glute','upper'],5:['glute','upper','glute','upper','core_day']},
    torso_limbs:{4:['torso','limbs','torso','limbs'],5:['torso','limbs','torso','limbs','torso']},
    ppla:{4:['push','pull','legs','shoulders_arms'],5:['push','pull','legs','upper','shoulders_arms']},
    ula:{5:['upper','lower','upper','lower','arms']}
};
export const AUTOMATIC_TOPOLOGIES=Object.freeze(Object.fromEntries(Object.entries(raw).map(([split,counts])=>
    [split,Object.freeze(Object.fromEntries(Object.entries(counts).map(([n,intents])=>[n,Object.freeze(intents)])))])));
export const AUTOMATIC_SPLIT_FREQUENCIES=Object.freeze(Object.fromEntries(Object.entries(AUTOMATIC_TOPOLOGIES).map(([split,counts])=>
    [split,Object.freeze(Object.keys(counts).map(Number))])));
// Custom is an authored stable weekly sequence, not an automatic family
// alias. Explicit choices are required at the engine boundary.
export const CUSTOM_DAY_INTENTS=Object.freeze(['full','upper','lower','push','pull','legs','chest','back_day','shoulders','arms','chest_back','shoulders_arms','torso','limbs','glute','core_day']);
export const CUSTOM_SPLIT_FREQUENCIES=Object.freeze([3,4,5,6]);
export function validCustomDayIntents(intents,count=intents?.length){
    return CUSTOM_SPLIT_FREQUENCIES.includes(count)&&Array.isArray(intents)&&intents.length===count&&
        intents.every(intent=>CUSTOM_DAY_INTENTS.includes(intent));
}
export function automaticSplitIntents(split,count,customDayIntents){
    if(split==='custom')return validCustomDayIntents(customDayIntents,count)?Object.freeze([...customDayIntents]):null;
    return Object.hasOwn(AUTOMATIC_TOPOLOGIES,split)&&Number.isInteger(count)?
        AUTOMATIC_TOPOLOGIES[split][count]??null:null;
}
export function automaticSplitMatches(split,intents){
    if(split==='custom')return validCustomDayIntents(intents);
    const expected=Array.isArray(intents)?automaticSplitIntents(split,intents.length):null;
    return !!expected&&expected.every((intent,i)=>intent===intents[i]);
}

export function validPhulBlock(days,phase,anchors){
    return phase==='mixed_accumulation'&&Array.isArray(anchors)&&days.length===4&&
        days.slice(0,2).every(d=>anchors.some(a=>a?.dayId===d.id&&a.role==='primary_strength'))&&
        anchors.every(a=>a&&days.slice(0,2).some(d=>d.id===a.dayId)&&
            ['primary_strength','secondary_strength'].includes(a.role)&&!a.percentage);
}

// PHAT retains the original five-day split, with two power sessions and three
// hypertrophy sessions. Require actual strength roles rather than a renamed split.
export function validPhatBlock(days,phase,anchors){
    return phase==='mixed_accumulation'&&Array.isArray(anchors)&&days.length===5&&
        days.slice(0,2).every(d=>anchors.some(a=>a?.dayId===d.id&&a.role==='primary_strength'))&&
        anchors.every(a=>a&&days.slice(0,2).some(d=>d.id===a.dayId)&&
            ['primary_strength','secondary_strength'].includes(a.role)&&!a.percentage);
}

// Named main-lift wave is deliberately distinct from arbitrary authored 5/3/1
// slots on other splits. Preserve the original four main-lift day identities.
export const MAIN_LIFT_WAVE_DEFAULTS=Object.freeze(['barbell_ohp','conventional_deadlift','barbell_bench','back_squat']);
export function validMainLiftWaveBlock(days,phase,weeks,anchors){
    return phase==='strength_accumulation'&&weeks===4&&days.length===4&&Array.isArray(anchors)&&anchors.length===4&&
        days.every((day,i)=>anchors.some(a=>a?.dayId===day.id&&a.exerciseId===MAIN_LIFT_WAVE_DEFAULTS[i]&&
            a.sets===3&&a.role==='primary_strength'&&a.percentage?.scheme==='531'&&a.percentage?.tier==='t1'&&
            Object.keys(a.percentage).length===2&&a.exposure===undefined&&a.percentageStages===undefined));
}


// Named Texas interpretation: two linked lifts, with real volume/recovery/intensity
// prescriptions for each, not an ordinary full-body alias. One week per basis block.
export const TEXAS_DAY_TYPES=Object.freeze(['tx_volume','tx_recovery','tx_intensity']);
export const TEXAS_LIFTS=Object.freeze(['back_squat','barbell_bench']);
export function validTexasBlock(days,phase,weeks,anchors){
    return phase==='strength_accumulation'&&weeks===1&&days.length===3&&Array.isArray(anchors)&&anchors.length===6&&
        days.every((d,i)=>TEXAS_LIFTS.every(exerciseId=>anchors.some(a=>a?.dayId===d.id&&a.exerciseId===exerciseId&&
            a.sets===[5,2,1][i]&&a.role==='primary_strength'&&a.percentage?.scheme==='texas'&&a.percentage?.tier==='t1'&&
            a.percentage?.dayType===TEXAS_DAY_TYPES[i]&&Object.keys(a.percentage).length===3&&a.exposure===undefined&&a.percentageStages===undefined)));
}


export const BEGINNER_MAIN_LIFTS=Object.freeze(['back_squat','barbell_bench','conventional_deadlift']);
export function validBeginnerWaveBlock(days,phase,weeks,anchors){
    return phase==='strength_accumulation'&&weeks===4&&days.length===3&&Array.isArray(anchors)&&anchors.length===6&&
        days.every((d,i)=>['t1','t2'].every((tier,j)=>anchors.some(a=>a?.dayId===d.id&&a.exerciseId===BEGINNER_MAIN_LIFTS[(i+j)%3]&&
            a.sets===[3,5][j]&&a.role===['primary_strength','secondary_strength'][j]&&a.percentage?.scheme==='531beg'&&a.percentage?.tier===tier&&
            Object.keys(a.percentage).length===2&&a.exposure===undefined&&a.percentageStages===undefined)));
}

/** Fixed original four-day tiered wave variant. Secondary exposures use
 * separate exact slot bases, not the primary slot's unreviewed estimate.
 * A future reviewed editable variant can extend this contract explicitly. */
export const TIERED_WAVE_SCHEMES=Object.freeze(['rippler','jt']);
export const TIERED_WAVE_PRIMARY=Object.freeze(['back_squat','barbell_bench','conventional_deadlift','barbell_ohp']);
export const TIERED_WAVE_SECONDARY=Object.freeze(['rdl','barbell_ohp','back_squat','barbell_bench']);
export function validTieredWaveBlock(split,days,phase,weeks,anchors){
    return TIERED_WAVE_SCHEMES.includes(split)&&
        phase==='strength_accumulation'&&(split==='rippler'?weeks===3:[3,4].includes(weeks))&&
        days.length===4&&Array.isArray(anchors)&&anchors.length===8&&
        days.every((d,i)=>['t1','t2'].every((tier,j)=>anchors.some(a=>a?.dayId===d.id&&
            a.exerciseId===(j?TIERED_WAVE_SECONDARY:TIERED_WAVE_PRIMARY)[i]&&
            a.sets===(j?3:split==='rippler'?5:6)&&a.role===(j?'secondary_strength':'primary_strength')&&
            a.percentage?.scheme===split&&a.percentage?.tier===tier&&Object.keys(a.percentage).length===2&&
            a.exposure===undefined&&a.percentageStages===undefined)));
}


// Fixed four-day original-inspired GZCLP variant. Both tiers have an
// independently reviewed stage and working-weight basis for each slot.
// Future stage choices are intent only; completed exact work authorizes renewal.
export function validGzclpBlock(days,phase,weeks,anchors){
    return phase==='strength_accumulation'&&weeks===1&&days.length===4&&Array.isArray(anchors)&&anchors.length===8&&
        days.every((d,i)=>['t1','t2'].every((tier,j)=>anchors.some(a=>{
            const p=a?.percentage,stage=p?.stage;
            return a?.dayId===d.id&&a.exerciseId===(j?TIERED_WAVE_SECONDARY:TIERED_WAVE_PRIMARY)[i]&&
                a.role===(j?'secondary_strength':'primary_strength')&&[1,2,3].includes(stage)&&a.sets===(j?3:[5,6,10][stage-1])&&
                p.scheme==='gzclp'&&p.tier===tier&&Object.keys(p).length===3&&a.exposure===undefined;
        })));
}


// Strength Full Body is a distinct three-day strength structure, not
// generic full-body hypertrophy with a strength label. Require a primary
// and a different secondary anchor on every day; the catalog and full
// construction audit remain responsible for feasibility and dose.
export function validStrengthFullBlock(days,phase,weeks,anchors){
    return phase==='strength_accumulation'&&Number.isInteger(weeks)&&weeks>=2&&days.length===3&&
        Array.isArray(anchors)&&anchors.length===6&&
        days.every(d=>{
            const rows=anchors.filter(a=>a?.dayId===d.id),primary=rows.find(a=>a.role==='primary_strength'),secondary=rows.find(a=>a.role==='secondary_strength');
            return rows.length===2&&!!primary&&!!secondary&&primary.exerciseId!==secondary.exerciseId&&
                rows.every(a=>Number.isInteger(a.sets)&&a.sets>=2&&a.sets<=5&&a.percentage===undefined&&a.percentageStages===undefined);
        })&&new Set(anchors.filter(a=>a.role==='primary_strength').map(a=>a.exerciseId)).size>=2;
}

// Fixed SBD strength wave: separate competition lift days and an optional
// upper secondary bench exposure. Uses actual straight/top-backoff strength
// curves rather than a generic named hypertrophy split or a fabricated TM.
export function validSbdBlock(days,phase,weeks,anchors){
    return phase==='strength_accumulation'&&Number.isInteger(weeks)&&weeks>=2&&[3,4].includes(days.length)&&
        Array.isArray(anchors)&&anchors.length===days.length&&days.every((d,i)=>anchors.some(a=>a?.dayId===d.id&&
            a.exerciseId===['back_squat','barbell_bench','conventional_deadlift','barbell_bench'][i]&&
            a.role===(i===3?'secondary_strength':'primary_strength')&&a.sets===(i===3?3:4)&&
            a.percentage===undefined&&a.percentageStages===undefined&&a.exposure===undefined));
}

// Three strength exposures and optional general full-body day.
// This is strength preparation, not a running or test prediction program.
export function validAcademyPrepBlock(days,phase,weeks,anchors){
    return Array.isArray(days)&&[3,4].includes(days.length)&&
        days.slice(0,3).every(d=>d.intent==='strength_full')&&
        (days.length===3||days[3].intent==='full')&&
        validStrengthFullBlock(days.slice(0,3),phase,weeks,anchors);
}

// Stable within-week lower/upper movement pattern emphasis. All sessions
// remain full-body; reserve two real compound visits, then let the same
// allocator fill the remaining dose. No alternating week or forced barbell.
export const FULL_BODY_PATTERN_ROTATION=Object.freeze([
    ['squat','horizontal_press'],['hip_hinge','vertical_pull'],
    ['leg_press','horizontal_pull'],['hip_hinge','vertical_press'],
    ['squat','vertical_pull'],['leg_press','horizontal_press']
].map(Object.freeze));

// Explicitly selected, finite alternating upper/lower method.
// Day IDs stay stable; the actual intent flips each week.
export const ALTERNATING_UPPER_LOWER='upper-lower-alternate-v1';
export function alternatingUpperLowerDays(days,index){
    if(!Array.isArray(days)||days.length!==3||!Number.isSafeInteger(index)||index<0||
        days.some((d,i)=>d?.intent!==['upper','lower','upper'][i]))return null;
    return days.map(d=>({...d,intent:index%2?(d.intent==='upper'?'lower':'upper'):d.intent}));
}
