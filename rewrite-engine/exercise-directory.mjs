// Read-only discovery. Preserve canonical fingerprints and every historical setup ID.
// Selecting a row still needs a matching gym binding and a reviewed load.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {gearSetups} from './gym-gear.mjs';

const labels={
    straight_bar:'Straight Bar',ez_bar:'EZ Bar',v_bar:'V-Bar',handle:'D-Handle',
    dual_rope:'Double Rope',wrist_cuff:'Wrist Cuff',rope:'Rope',ankle_strap:'Ankle Cuff',
    lat_bar:'Lat Bar',neutral_grip:'Neutral-Grip Bar'
};
// Additional explicit configurations. Do not expand automatic eligibility on older gyms.
const additional={
    'cable-shrug':['ez_bar'],'cable-wrist-curl':['ez_bar'],
    'cable-rdl':['ez_bar'],
    'cable-front-raise':['ez_bar'],
    'cable-rear-delt-row':['ez_bar'],'underhand-cable-row':['ez_bar'],
    'seated-row':['straight_bar','ez_bar'],'underhand-pulldown':['ez_bar'],
    'overhead_cable_triceps':['v_bar','dual_rope'], 'face-pull':['dual_rope'],
    'straight-pulldown':['ez_bar','dual_rope'], 'cable-pullover':['ez_bar','dual_rope'],
    'single-cable-rear-fly':['wrist_cuff'],'cable-cross-body-extension':['wrist_cuff'],
    'single-pushdown':['wrist_cuff'],'cable-tri-kickback':['wrist_cuff']
};
const names={
    'cuff-cable-lat-raise':'Cable Lateral Raise','cross-hammer':'Cross-Body Dumbbell Hammer Curl',
    cable_triceps:'Cable Triceps Pushdown',pushdown:'Cable Triceps Pushdown',
    'straight-bar-pushdown':'Cable Triceps Pushdown','v-bar-pushdown':'Cable Triceps Pushdown',
    'rope-pushdown':'Cable Triceps Pushdown','ez-pushdown':'Cable Triceps Pushdown',
    'dual-rope-pushdown':'Cable Triceps Pushdown','single-pushdown':'Single-Arm Cable Triceps Pushdown',
    'oh-cable-ext':'Overhead Cable Triceps Extension','ez-cable-curl':'Cable Curl',
    'single-cable-raise':'Single-Arm Cable Lateral Raise',cable_lateral_raise:'Single-Arm Cable Lateral Raise',
    'cable-kickback':'Cable Glute Kickback','cable-tri-kickback':'Cable Triceps Kickback',
    'cable-behind-back-curl':'Behind-the-Back Cable Biceps Curl',
    'cable-cross-body-extension':'Cross-Body Cable Triceps Extension',
    'ohp':'Barbell Overhead Press','db-rdl':'Dumbbell Romanian Deadlift',
    'db-oh-ext':'Dumbbell Overhead Triceps Extension','tricep-kickback':'Dumbbell Triceps Kickback',
    'bands-tricep-ext':'Banded Overhead Triceps Extension','bw-bulgarian':'Bodyweight Bulgarian Split Squat',
    'bw-single-calf':'Single-Leg Bodyweight Calf Raise','inc-bb-bench':'Incline Barbell Bench Press',
    'smith-incline':'Incline Smith Machine Press',incline_smith:'Incline Smith Machine Press',
    'front-raise':'Dumbbell Front Raise','rear-fly':'Dumbbell Rear-Delt Fly',
    'upright-row':'Barbell Upright Row','floor-press':'Barbell Floor Press',
    'db-hip-thrust':'Dumbbell Hip Thrust','wrist-curl':'Dumbbell Wrist Curl',
    'reverse-wrist-curl':'Dumbbell Reverse Wrist Curl','behind-shrug':'Behind-the-Back Barbell Shrug',
    'pin-bench':'Barbell Pin Bench Press','pin-press-ohp':'Barbell Overhead Pin Press',
    'pause-bench':'Barbell Bench Press (3-Second Pause)',
    'ad-press-barbell':'Anterior Deltoid Press (Barbell, Reclined)','ad-press-smith':'Anterior Deltoid Press (Smith Machine, Reclined)',
    'hammer':'Dumbbell Hammer Curl','incline-hammer':'Incline Dumbbell Hammer Curl',
    'rev-grip-curl':'Reverse-Grip Barbell Curl','underhand-pushdown':'Reverse-Grip Cable Triceps Pushdown'
};
// Collapse a display choice only. Never redirect a historical record or combine PRs.
// The generator also builds with the preferred entry only (SAME_LIFT), so a
// plan never holds one lift twice under two names.
const preferred={
    deadlift:'conventional_deadlift','pinwheel-curl':'cross-hammer',
    'incline-shrug':'db-incline-shrug','glute-bridge':'bodyweight-floor-glute-bridge',
    'db-rdl':'db_rdl',ohp:'barbell_ohp','db-oh-ext':'db_overhead_triceps',
    'smith-incline':'incline_smith','single-cable-raise':'cable_lateral_raise',
    'oh-cable-ext':'overhead_cable_triceps',pushdown:'straight-bar-pushdown',
    'rear-fly':'db_rear_delt_raise',crunch:'bodyweight_crunch'
};
// Also the same lift under a second legacy name (Dec 30 catalog check), kept
// apart in the directory's display: the generator offers only the first name.
export const SAME_LIFT=Object.freeze({...preferred,'pause-bench':'paused_bench','hip-thrust':'hip_thrust',
    'standing-cable-abduction':'cable-abduction','split-squat':'db_split_squat'});
const specific={
    'seated-row:v_bar':'close-cable-row','neutral_pulldown:v_bar':'close-pulldown',
    'cable_triceps:rope':'rope-pushdown','cable_triceps:v_bar':'v-bar-pushdown',
    'cable_triceps:straight_bar':'straight-bar-pushdown','cable_triceps:ez_bar':'ez-pushdown',
    'cable_curl:ez_bar':'ez-cable-curl'
};
// Curated executions only. Extra requirements are additive to the base setup.
// Do not multiply every grip by every station, support and angle.
const executions={
    barbell_bench:['Wide Grip','Reverse Grip'],
    'inc-bb-bench':['Close Grip','Wide Grip'],
    'smith-bench':['Close Grip','Reverse Grip'],
    incline_db_press:['Neutral Grip','Semi-Neutral Grip'],
    'db-bench':['Semi-Neutral Grip','Single Arm'],
    'db-floor-press':['Neutral Grip','Single Arm'],
    'seated-db-press':['Neutral Grip','Single Arm'],
    'db-shoulder':['Standing Neutral Grip','Standing Single Arm'],
    barbell_ohp:['Close Grip','Wide Grip'],
    pullup:['Neutral Grip','Wide Grip','Close Grip'],
    chinup:['Close Grip'], 'assisted-pullup':['Neutral Grip','Wide Grip'],
    barbell_row:['Wide Overhand Grip','Close Overhand Grip'],
    'cs-db-row':['Incline Neutral Grip','Incline Overhand Grip','Incline Underhand Grip'],
    'one_arm_db_row':['Elbow Out','Elbow Tucked'],
    'single-cable-row:handle':['Overhand Grip','Underhand Grip'],
    'one-arm-pulldown:handle':['Half Kneeling','Seated Underhand Grip','Seated Neutral Grip'],
    'lat-pulldown:lat_bar':['Close Overhand Grip'],
    'neutral_pulldown:neutral_grip':['Wide Grip'],
    'seated-row:neutral_grip':['Wide Grip'],
    'single-pushdown:handle':['Underhand Grip'],
    'cable_curl:straight_bar':['Reverse Grip','Close Grip','Wide Grip'],
    'ez-cable-curl:ez_bar':['Reverse Grip','Close Grip','Wide Grip'],
    'bb-curl':['Close Grip','Wide Grip'], 'ez-curl':['Inner Grip','Outer Grip'],
    db_curl:['Seated Supinated','Standing Alternating'],
    hammer:['Seated','Standing Alternating'],
    'db_lateral_raise':['Leaning Single Arm'],
    'cable_lateral_raise:handle':['Low Pulley','Wrist-Height Pulley'],
    'cuff-cable-lat-raise:wrist_cuff':['Behind the Back','Leaning','Seated','Low Pulley','Wrist-Height Pulley'],
    'cable-woodchop:handle':['High to Low'], 'cable-woodchop:rope':['High to Low'],
    'leg_press':['High Foot Placement','Low Foot Placement','Wide Stance'],
    leg_extension:['Single Leg'], seated_leg_curl:['Single Leg'],standing_calf:['Single Leg'],
    'smith-squat':['Heels Elevated'],rdl:['B-Stance'],db_rdl:['B-Stance'],
    conventional_deadlift:['Double Overhand Grip','Mixed Grip','Hook Grip']
};
const families=[
    ['barbell_ohp','seated-ohp','smith-ohp','ad-press-barbell','ad-press-smith','db-shoulder','seated-db-press','machine_ohp'],
    ['straight-bar-pushdown','rope-pushdown','dual-rope-pushdown','v-bar-pushdown','ez-pushdown','single-pushdown','underhand-pushdown'],
    ['cable_curl','ez-cable-curl','single-cable-curl'],
    ['cable_lateral_raise','cuff-cable-lat-raise','leaning-lat-raise','seated-cable-lat-raise','cable-behind-back-lateral'],
    ['straight-pulldown','cable-pullover'],
    ['bayesian-curl','cable-behind-back-curl'],
    ['seated-row','wide-cable-row','close-cable-row','underhand-cable-row','rope-cable-row','dual-cable-row','single-cable-row'],
    ['lat-pulldown','wide-pulldown','close-pulldown','neutral_pulldown','underhand-pulldown','one-arm-pulldown'],
    ['cable-abduction','standing-cable-abduction'],['db-bench','db-neutral-press'],
    ['hip_thrust','hip-thrust'],['inc-db-row','cs-db-row']
];
const family=new Map(families.flatMap(ids=>ids.map(id=>[id,ids[0]])));
function expand(row,have){
    const base={...row,selectionGroup:family.get(row.exerciseId)??row.exerciseId,execution:null};
    return [base,...(executions[row.variantId]??[]).map(execution=>{
        const name=row.name+' — '+execution;
        const extra=execution.startsWith('Incline ')?['inclinebench']:execution.startsWith('Seated')&&['hammer','db_curl','cuff-cable-lat-raise'].includes(row.exerciseId)?['bench']:[];
        const setups=row.setups.map(s=>[...new Set([...s.filter(k=>!(k==='bench'&&extra.includes('inclinebench'))),...extra])]);
        return {...base,variantId:row.variantId+'@'+execution.toLowerCase().replaceAll(' ','-'),
            execution,name,searchNames:[name,...row.searchNames],manualExecution:true,explicitOnly:true,requiresSetupReview:true,
            setups,gearMatch:have===null?null:setups.some(s=>s.every(k=>have.has(k)))};
    })];
}

// A match permits comparison only. Recheck completed work, effort and stock before progression.
// Legacy records missing an execution or setup stay visible without automatic load transfer.
export function variationHistoryScope(row,prior,current){
    if(!row||!prior||!current||!row.sourceIds.includes(current.exerciseId)||
        current.variantId!==row.variantId)return 'review';
    if(!row.sourceIds.includes(prior.exerciseId))return 'unrelated';
    if(prior.exerciseId!==current.exerciseId||prior.variantId!==current.variantId)return 'review';
    if(row.attachment&&!row.bindingIds.includes(current.attachmentId))return 'review';
    if(!row.attachment&&current.attachmentId!=='none')return 'review';
    return ['gymId','equipmentInstanceId','attachmentId','unit','loadingMode','side','setupId'].every(k=>
        typeof current[k]==='string'&&current[k].trim()&&current[k]===prior[k])?'comparable':'review';
}

export function exerciseDirectory({gear=null,excludedExerciseIds=[],selectedVariantIds=[]}={},gym=null){
    if(!Array.isArray(selectedVariantIds)||!selectedVariantIds.every(k=>typeof k==='string')||!(gear===null||Array.isArray(gear)&&gear.every(k=>typeof k==='string'))||
        !Array.isArray(excludedExerciseIds)||!excludedExerciseIds.every(k=>typeof k==='string'))
        throw new TypeError('Invalid directory filters');
    const have=gear===null?null:new Set(gear),blocked=new Set(excludedExerciseIds);
    if(have?.has('dualcable'))have.add('cable');
    const movements=new Map((gym?.movements??[]).map(m=>[m.exerciseId,m]));
    const rows=new Map();
    for(const ex of EXERCISES){
        const cable=ex.equipment.includes('cable');
        const setups=gearSetups(ex)??[];
        const options=cable?setups.map(s=>s.find(k=>k.startsWith('attachment:'))?.slice(11)):[null];
        for(const key of new Set([...options,...(additional[ex.id]??[])])){
            if(cable&&!Object.hasOwn(labels,key))throw new Error('Unknown attachment for '+ex.id);
            const id=specific[ex.id+':'+key]??preferred[ex.id]??ex.id;
            const variantId=id+(key?':'+key:'');
            if(!rows.has(variantId))rows.set(variantId,{variantId,exerciseId:id,attachment:key,sourceIds:[],searchNames:[]});
            const row=rows.get(variantId);
            row.sourceIds.push(ex.id);
            row.searchNames.push(ex.name);
            if(id!==ex.id)continue;
            const extra=(additional[id]??[]).includes(key);
            const required=extra?[setups[0].map(k=>k.startsWith('attachment:')?'attachment:'+key:k)]:
                setups.filter(s=>!key||s.includes('attachment:'+key)).map(s=>[...s]);
            const label=
                key==='handle'&&(required[0]?.includes('dualcable')||id==='dual-cable-row')?'Two D-Handles':labels[key];
            const title=names[id]??ex.name;
            row.name=key&&!title.toLowerCase().includes(label.toLowerCase())?title+' — '+label:title;
            row.setups=required;
            row.explicitOnly=extra;
            // Detailed gear codes and runtime attachment IDs are not interchangeable.
            row.bindingIds=key==='handle'?['d_handle','single_handle']:key==='straight_bar'?['straight_bar','straight']:
                key?[key]:[];
            row.requiresSetupReview=!!key;
            row.gearMatch=have===null||!required.length?null:required.some(s=>s.every(k=>have.has(k)));
            if(row.gearMatch&&key&&!row.bindingIds.length)row.gearMatch=null;
            // Match only this exercise's active, registered attachment. No default
            // fallback, alias transfer or implicit permission to issue a load.
            if(key)row.stationOptions=row.gearMatch===false?[]:
                (movements.get(id)?.variants??[]).filter(v=>v.active).flatMap(v=>
                    row.bindingIds.filter(k=>v.attachments.includes(k)).map(attachmentId=>({
                        gymId:gym.id,exerciseId:id,equipmentInstanceId:v.id,attachmentId
                    })));
        }
    }
    const choices=[...rows.values()].filter(r=>{
        if(!r.name)throw new Error('Missing canonical variant '+r.variantId);
        r.searchNames=[...new Set([r.name,...r.searchNames])];
        return !r.sourceIds.some(k=>blocked.has(k));
    });
    const all=choices.flatMap(row=>expand(row,have));
    const selected=new Set(selectedVariantIds);
    const used=new Set(all.filter(r=>selected.has(r.variantId)).map(r=>r.selectionGroup));
    return all.map(row=>({...row,repeatsSelection:used.has(row.selectionGroup)}));
}
