// Read-only discovery. Preserve canonical fingerprints and every historical setup ID.
// Selecting a row still needs a matching gym binding and a reviewed load.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {gearSetups} from './gym-gear.mjs';

const labels={
    straight_bar:'Straight Bar',ez_bar:'EZ Bar',v_bar:'V-Bar',handle:'D-Handle',
    dual_rope:'Two Ropes',rope:'Rope',ankle_strap:'Ankle Strap',
    lat_bar:'Lat Bar',neutral_grip:'Neutral-Grip Bar'
};
// Additional explicit configurations. Do not expand automatic eligibility on older gyms.
const additional={
    'cable-shrug':['ez_bar'],'cable-wrist-curl':['ez_bar'],
    'cable-rdl':['ez_bar'],'straight-pulldown':['ez_bar'],
    'cable-pullover':['ez_bar'],'cable-front-raise':['ez_bar'],
    'cable-rear-delt-row':['ez_bar'],'underhand-cable-row':['ez_bar'],
    'seated-row':['straight_bar','ez_bar'],'underhand-pulldown':['ez_bar'],
    'overhead_cable_triceps':['v_bar']
};
const names={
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
    'ad-press-barbell':'AD Press (Barbell, Incline Bench)','ad-press-smith':'AD Press (Smith Machine, Incline Bench)',
    'hammer':'Dumbbell Hammer Curl','incline-hammer':'Incline Dumbbell Hammer Curl',
    'rev-grip-curl':'Reverse-Grip Barbell Curl','underhand-pushdown':'Reverse-Grip Cable Triceps Pushdown'
};
// Collapse a display choice only. Never redirect a historical record or combine PRs.
const preferred={
    'db-rdl':'db_rdl',ohp:'barbell_ohp','db-oh-ext':'db_overhead_triceps',
    'smith-incline':'incline_smith','single-cable-raise':'cable_lateral_raise',
    'oh-cable-ext':'overhead_cable_triceps',pushdown:'straight-bar-pushdown',
    'rear-fly':'db_rear_delt_raise',crunch:'bodyweight_crunch'
};
const specific={
    'seated-row:v_bar':'close-cable-row','neutral_pulldown:v_bar':'close-pulldown',
    'cable_triceps:rope':'rope-pushdown','cable_triceps:v_bar':'v-bar-pushdown',
    'cable_triceps:straight_bar':'straight-bar-pushdown','cable_triceps:ez_bar':'ez-pushdown',
    'cable_curl:ez_bar':'ez-cable-curl'
};
export function exerciseDirectory({gear=null,excludedExerciseIds=[]}={},gym=null){
    if(!(gear===null||Array.isArray(gear)&&gear.every(k=>typeof k==='string'))||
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
            const label=key==='ankle_strap'&&id==='cuff-cable-lat-raise'?'Wrist Cuff':
                key==='handle'&&(required[0]?.includes('dualcable')||id==='dual-cable-row')?'Two D-Handles':labels[key];
            if(key==='dual_rope')for(const setup of required)setup.push('attachment:rope');
            const title=names[id]??ex.name;
            row.name=key&&!title.toLowerCase().includes(label.toLowerCase())?title+' — '+label:title;
            row.setups=required;
            row.explicitOnly=extra;
            // Detailed gear codes and runtime attachment IDs are not interchangeable.
            row.bindingIds=key==='handle'?['d_handle','single_handle']:key==='straight_bar'?['straight_bar','straight']:
                key==='dual_rope'||id==='cuff-cable-lat-raise'?[]:key?[key]:[];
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
    return [...rows.values()].filter(r=>{
        if(!r.name)throw new Error('Missing canonical variant '+r.variantId);
        r.searchNames=[...new Set([r.name,...r.searchNames])];
        return !r.sourceIds.some(k=>blocked.has(k));
    });
}
