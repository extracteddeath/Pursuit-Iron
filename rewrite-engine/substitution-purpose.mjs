// Independent review of candidates already accepted by the session engine.
// Do not change old muscle ledgers or infer muscle length from cable attachment.
import {EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';

function index(groups){
    const result=new Map();
    for(const [tag,list] of Object.entries(groups))for(const id of list.split(' ')){
        if(result.has(id)||!EXERCISE_MAP.has(id))throw new Error('Invalid purpose mapping '+id);
        result.set(id,tag);
    }
    return result;
}
const action=index({
    squat_adduction:'adductor-sumo cossack-squat',isometric_adduction:'copenhagen',
    trunk_resisted_row:'renegade-row',squeeze_press:'squeeze-press svend-press',
    shoulder_flexion:'front-raise cable-front-raise plate-front-raise',
    y_raise:'cable-y-raise prone-y-raise', explosive_press:'push-press',
    upright_row:'upright-row db-upright-row cable-upright-row',
    multiplanar_raise:'db-lu-raise db-6-way-raise',
    shoulder_extension:'straight-pulldown',
    straight_arm_protraction:'serratus-pushup cable-serratus',
    rear_row:'cable-rear-delt-row',face_pull:'face-pull low-to-high-face-pull bands-face-pull',
    dip:'dips-chest dips-tri assisted-dip machine-dip bench-dip',
    triceps_press:'cgbp diamond-pushup jm-press california-press',
    spine_roll:'jefferson-curl',back_extension:'superman back-ext-45',
    knee_flexion_hip_extension:'ghr',ballistic_hinge:'kb-swing',
    floor_pull:'conventional_deadlift deadlift sumo-dl trap-bar-deadlift snatch-deadlift deficit-barbell-deadlift paused-deadlift',
    partial_pull:'rack-pull',hip_kickback:'glute-kickback-machine cable-kickback',
    reverse_hyper:'reverse-hyper',leg_press:'single-leg-press',
    split_squat:'db_split_squat split-squat bulgarian bw-bulgarian',
    lunge:'walking-lunge bw-lunge reverse-lunge db-deficit-lunge smith-reverse-lunge curtsy-lunge step-through-lunge',
    step_up:'step-up db-deficit-step-up',isometric_squat:'wall-sit',
    scapular_retraction:'kelso-shrug',explosive_shrug:'power-shrug',
    radial_deviation:'hammer-radial-dev cable-radial-dev',ulnar_deviation:'hammer-ulnar-dev band-ulnar-dev',
    neck_flexion:'neck-curl',neck_extension:'neck-extension',neck_lateral:'neck-lateral',
    pinch:'plate-pinch',carry:'farmers suitcase-carry',hang:'dead-hang towel-hang',
    crush:'gripper',wrist_roll:'wrist-roller',
    trunk_flexion:'cable_crunch dumbbell_crunch bodyweight_crunch crunch machine-crunch decline-situp situp db-weighted-crunch',
    rotation:'bicycle russian-twist cable-woodchop woodchopper windshield-wiper',
    anti_rotation:'pallof',anti_extension:'plank weighted-plank ab-wheel dead-bug hollow-hold stir-pot dragon-flag',
    lateral_hold:'side-plank',lateral_flexion:'oblique-crunch hanging-oblique cable-side-bend',
    pelvic_curl:'reverse-crunch cable-reverse-crunch',leg_raise:'hanging-raise hanging-knee leg-raise toes-to-bar v-up',
    compression_hold:'l-sit',alternating_knee_drive:'mountain-climber'
});
const position=index({
    neutral_curl:'hammer cross-hammer rope-hammer-curl pinwheel-curl',incline_neutral:'incline-hammer',
    pronated_curl:'reverse-curl rev-grip-curl',
    overhead:'overhead_cable_triceps db_overhead_triceps oh-cable-ext db-oh-ext ez-oh-ext bands-tricep-ext leaning-cable-ohext',
    arm_at_side:'cable_triceps pushdown rope-pushdown ez-pushdown v-bar-pushdown straight-bar-pushdown dual-rope-pushdown single-pushdown underhand-pushdown',
    arm_behind:'cable-tri-kickback tricep-kickback inc-curl bayesian-curl cable-behind-back-curl',
    arm_forward:'preacher_curl spider-curl concentration-curl',
    lying_extension:'skullcrusher lying-db-ext tate-press',
    hip_flexed:'seated_leg_curl',prone:'lying-curl single-lying-curl',standing:'standing-curl',
    knee_bent:'seated-calf',knee_extended:'standing_calf smith-calf bw-calf bw-single-calf donkey-calf leg-press-calf single-leg-press-calf hack-calf',
    reclined:'ad-press-smith ad-press-barbell',upright:'barbell_ohp ohp seated-ohp seated-db-press smith-ohp',
    supported:'chest_supported_row cs-db-row seal-row inc-db-row t-bar-chest-supported helms-row',
    hinged:'barbell_row underhand-row pendlay-row deficit-pendlay-row yates-row',
    incline:'inc-bb-bench incline_db_press incline_smith smith-incline incline-machine-press incline-cable-press low-inc-bb-bench low-incline-db high-inc-db-press high-inc-bb-bench',
    flat:'barbell_bench db-bench smith-bench db-neutral-press',
    decline:'decline-bench decline-db-press',floor:'floor-press db-floor-press'
});
const holds=new Set('copenhagen plank weighted-plank side-plank l-sit hollow-hold wall-sit dead-hang towel-hang plate-pinch'.split(' '));
export function movementProfile(id){
    const e=EXERCISE_MAP.get(id);
    if(!e)return null;
    const direct=Object.keys(e.muscles).filter(k=>e.muscles[k].role==='primary');
    const dose=holds.has(id)?'hold':['farmers','suitcase-carry'].includes(id)?'carry':'reps';
    return {action:action.get(id)??e.movementFamily,position:position.get(id)??null,direct,dose,
        fatigue:{...e.fatigue},stability:e.stability,setupCost:e.setupCost,
        reps:dose==='reps'?[...e.practicalReps]:null};
}

export function comparePurpose(sourceId,candidateId,{repRange=null,protectedLift=false}={}){
    const a=movementProfile(sourceId),b=movementProfile(candidateId);
    if(!a||!b)return {tier:'unknown',reasons:['UNMAPPED']};
    const reasons=[];
    const lost=a.direct.filter(k=>!b.direct.includes(k));
    if(protectedLift&&sourceId!==candidateId)reasons.push('PROTECTED_LIFT');
    if(a.action!==b.action)reasons.push('ACTION_CHANGED');
    if(lost.length||!a.direct.length)reasons.push('DIRECT_TARGET');
    if(a.dose!==b.dose)reasons.push('DOSE_UNIT');
    const changed=reasons.length>0;
    if(a.position!==b.position)reasons.push('POSITION_REVIEW');
    if(a.action==='neck'||b.action==='neck')reasons.push('VERIFY_DIRECTION');
    if(a.dose!=='reps'||b.dose!=='reps')reasons.push('VERIFY_DURATION_OR_DISTANCE');
    if(repRange!==null&&(!b.reps||!Array.isArray(repRange)||repRange.length!==2||
        !repRange.every(Number.isSafeInteger)||repRange[0]>repRange[1]||
        repRange[0]<b.reps[0]||repRange[1]>b.reps[1]))reasons.push('REP_RANGE');
    const increased=Object.keys(a.fatigue).filter(k=>b.fatigue[k]>a.fatigue[k]);
    if(increased.length)reasons.push('HIGHER_DEMAND');
    if(b.stability<a.stability)reasons.push('LESS_STABLE');
    return {tier:changed?'changed':reasons.length?'review':'similar',reasons,lost,increased,
        sourcePosition:a.position,candidatePosition:b.position,action:b.action};
}

// Stable ties retain the upstream personal and equipment ranking. No extra
// candidates, substitutions, set changes, loading permissions or writes.
export function rankReviewedSwaps(sourceId,options,context){
    const order={similar:0,review:1,changed:2,unknown:3};
    return options.map(option=>({...option,purpose:comparePurpose(sourceId,option.exerciseId,context)}))
        .sort((a,b)=>order[a.purpose.tier]-order[b.purpose.tier]);
}
