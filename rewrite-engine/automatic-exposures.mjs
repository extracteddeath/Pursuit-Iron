import {compileStrengthCurve} from './strength-intensity-curve.mjs';

const phases=new Set(['strength_accumulation','intensification','peak']);
const order=(a,b)=>a<b?-1:a>b?1:0;
const fail=reason=>({status:'exposure_unresolved',reason});
const family=ex=>{
    const ranked=Object.entries(ex?.liftSpecificity??{}).filter(([,n])=>Number.isFinite(n)&&n>=.5&&n<=1)
        .sort((a,b)=>b[1]-a[1]||order(a[0],b[0]));
    return !ranked.length||(ranked.length>1&&ranked[0][1]===ranked[1][1])?null:ranked[0];
};
function compatible(v,ex,phase,exposure){
    if(!ex?.flags?.compound||v.loadingMode!=='external_load'||v.progressionSelection?.source!=='auto'||
        !['double','linear','dynamic'].includes(v.progressionSelection.method)||
        !Array.isArray(ex.practicalReps)||exposure==='heavy'&&v.role!=='primary_strength')return false;
    for(const week of [1,phase.weeks,Math.max(1,phase.weeks-1)]){
        const c=compileStrengthCurve({phase:phase.phase,week,weeks:phase.weeks,blockId:phase.id,exposure,
            minimumReps:exposure==='heavy'?1:ex.practicalReps[0]});
        if(!c||c.topReps<ex.practicalReps[0]||c.topReps>ex.practicalReps[1])return false;
    }
    return true;
}
// Apply only to already-selected exact anchors. No roster, set, timing,
// frequency, split or muscle dose change. Ordered days are not assumed to
// be calendar dates. Manual methods and authored exposures reserve their
// slots; no claim that a prescribed dose guarantees individual recovery.
export function allocateAutomaticExposures({visits,catalog,days,phase,experience,strengthStyle}={}){
    if(!Array.isArray(visits)||!Array.isArray(catalog)||!Array.isArray(days)||!phase)
        return fail('INVALID_EXPOSURE_ALLOCATION');
    if(!phases.has(phase.phase)||phase.weeks<2||experience==='novice')
        return {status:'exposures_ready',visits,assignments:[],reason:'PHASE_OR_EXPERIENCE_NOT_ELIGIBLE'};
    const defs=new Map(catalog.map(e=>[e.id,e])),dayIndex=new Map(days.map((d,i)=>[d.id,i]));
    const groups=new Map(),assignments=[],replacements=new Map();
    for(const v of visits){
        if(!v.requiredSets||!['primary_strength','secondary_strength'].includes(v.role))continue;
        // A back-off variation keeps its own lighter straight sets.
        if(v.backoffOf!==undefined){assignments.push({slotId:v.id,exposure:null,reason:'BACKOFF_VARIATION_RETAINED'});continue;}
        const ex=defs.get(v.exerciseId),f=family(ex);
        if(!f){assignments.push({slotId:v.id,exposure:v.exposure??null,reason:'NO_UNAMBIGUOUS_LIFT_FAMILY'});continue;}
        const g=groups.get(f[0])??[];
        g.push({v,ex,family:f[0],specificity:f[1],index:dayIndex.get(v.dayId)});groups.set(f[0],g);
    }
    for(const [group,items] of groups){
        items.sort((a,b)=>a.index-b.index||order(a.v.id,b.v.id));
        const fixed=items.filter(x=>x.v.percentage!==undefined||x.v.exposure!==undefined||x.v.progressionSelection?.source!=='auto'||
            !['double','linear','dynamic'].includes(x.v.progressionSelection?.method));
        for(const x of fixed)assignments.push({slotId:x.v.id,family:group,exposure:x.v.exposure??null,
            reason:x.v.exposure!==undefined?'AUTHORED_EXPOSURE_RETAINED':'EXPLICIT_OR_ADVANCED_METHOD_RETAINED'});
        const open=items.filter(x=>!fixed.includes(x));
        // A manual primary may already carry heavy work; reserve that
        // family's heavy opportunity instead of adding another blindly.
        const reserved=fixed.find(x=>x.v.exposure==='heavy'||(x.v.exposure===undefined&&x.v.role==='primary_strength'));
        const ranked=open.filter(x=>compatible(x.v,x.ex,phase,'heavy'))
            .sort((a,b)=>b.specificity-a.specificity||
                (b.ex.suitability?.strength??0)-(a.ex.suitability?.strength??0)||
                a.index-b.index||order(a.v.id,b.v.id));
        const heavy=reserved??ranked[0];
        const dist=x=>heavy?Math.min(Math.abs(x.index-heavy.index),days.length-Math.abs(x.index-heavy.index)):days.length;
        const assign=(x,exposure,reason)=>{
            const v=x.v,style=exposure==='heavy'&&strengthStyle==='top_backoff'&&v.backoffVariation===undefined&&v.straightSets!==true&&v.requiredSets>=2&&v.requiredSets<=6&&
                [1,phase.weeks,Math.max(1,phase.weeks-1)].every(week=>{
                    const c=compileStrengthCurve({phase:phase.phase,week,weeks:phase.weeks,blockId:phase.id});
                    return c&&c.backoffReps>=x.ex.practicalReps[0]&&c.backoffReps<=x.ex.practicalReps[1];
                })?'top_backoff':'straight_curve';
            const progressionSelection=v.progressionSelection.method==='dynamic'?
                {...v.progressionSelection,method:'double',reason:'AUTOMATIC_WEEKLY_EXPOSURE'}:v.progressionSelection;
            replacements.set(v.id,{...v,exposure,strengthStyle:style,strengthExperience:experience,progressionSelection});
            assignments.push({slotId:v.id,family:group,exposure,reason});
        };
        if(heavy&&!reserved)assign(heavy,'heavy','MOST_SPECIFIC_PRIMARY_LIFT');
        const rest=open.filter(x=>x!==heavy).sort((a,b)=>dist(b)-dist(a)||a.index-b.index||order(a.v.id,b.v.id));
        let moderateUsed=fixed.some(x=>x.v.exposure==='moderate');
        for(const x of rest){
            // Reserve moderate work for a sufficiently separated variation
            // (incline bench, for example); repeated primary practice is light.
            const variant=!heavy||x.v.exerciseId!==heavy.v.exerciseId;
            const moderate=!moderateUsed&&variant&&dist(x)>1&&compatible(x.v,x.ex,phase,'moderate');
            const preferred=moderate?'moderate':'light';
            if(compatible(x.v,x.ex,phase,preferred)){
                assign(x,preferred,moderate?'SEPARATED_VARIANT':'LOWER_DEMAND_REPEAT');
                if(moderate)moderateUsed=true;
            }else assignments.push({slotId:x.v.id,family:group,exposure:null,reason:'PRACTICAL_RANGE_OR_METHOD_RETAINED'});
        }
    }
    return {status:'exposures_ready',policyVersion:'automatic-exposure-v1',
        visits:visits.map(v=>replacements.get(v.id)??v),assignments:assignments.sort((a,b)=>order(a.slotId,b.slotId))};
}
