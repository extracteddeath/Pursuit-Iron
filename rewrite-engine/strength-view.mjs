// Strength levels and the squat, bench and deadlift total for a native host, as
// plain values from the strength dashboard. Levels are the engine's benchmark
// by bodyweight, sex and age, not a population percentile. A lift counts toward
// the score only by its own record; estimates carried over from a related lift
// show on that lift alone.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {displayName} from './catalog-contract.mjs';

// The selection the score uses: the first equipment of each lift that has a
// standard of its own.
export function strengthSelections(dashboard){
    const pick={};
    for(const [id,rows] of Object.entries(dashboard?.standards?.choices??{})){
        const own=rows.find(r=>!r.crossExerciseEstimate);if(own)pick[id]=own.scope;
    }
    return pick;
}
// The strength dashboard as the web Strength screens read it: each standard
// on its own equipment, and each lift's first scope. read(extra) returns
// readStrengthDashboard with those extra fields.
export async function readStrengthSelected(read){
    let d=await read({});
    if(d?.status==='strength_dashboard_ready'){
        const ls=Object.fromEntries(Object.entries(d.lifts?.choices??{}).filter(([,v])=>v.length).map(([k,v])=>[k,v[0].scope]));
        d=await read({standardSelections:strengthSelections(d),liftSelections:ls});
    }
    return d;
}
// The lifts a related estimate is read as.
const REFERENCE={'bb-bench':'bench press','inc-bb-bench':'incline bench press','decline-bench':'decline bench press',ohp:'overhead press','seated-ohp':'seated overhead press','bb-row':'barbell row','stiff-deadlift':'stiff-leg deadlift'};
// The six steps of the ladder, Untrained to Elite (strength-standards.mjs).
const LEVELS=['Untrained','Beginner','Novice','Intermediate','Advanced','Elite'];
const toGo=(row,load)=>row.nextMilestone?{level:row.nextMilestone.level,load:row.nextMilestone.load,toGo:Math.max(0,Math.ceil(row.nextMilestone.load-load))}:null;

// profile is the profile dashboard's (settings, age, bodyWeight).
export function strengthView(dashboard,profile){
    if(dashboard?.status!=='strength_dashboard_ready')return {status:'strength_unavailable',reason:dashboard?.reason??dashboard?.status??'STRENGTH_UNAVAILABLE'};
    const {standards:st,lifted,estimated,displayUnit:unit}=dashboard,mass=profile?.bodyWeight??null;
    const bodyWeight=mass?Math.round((mass.unit===unit?mass.value:mass.unit==='kg'?mass.value/0.45359237:mass.value*0.45359237)*10)/10:null;
    const ready=st?.status==='strength_standards_ready',name=id=>displayName(EXERCISES.find(e=>e.id===id))??id;
    const row=r=>({exerciseId:r.identity.exerciseId,name:name(r.identity.exerciseId),load:r.sourceLoad,level:r.level,levelIndex:r.levelIndex,
        within:r.within,score:Math.round((r.levelIndex+(r.levelIndex===5?0:r.within))*20),
        ratio:bodyWeight?Math.round(r.benchmarkLoad/bodyWeight*100)/100:null,related:r.crossExerciseEstimate?REFERENCE[r.referenceId]??r.referenceId:null,next:toGo(r,r.sourceLoad)});
    // One level for each lift: its best equipment.
    const levels=new Map();
    for(const r of ready?Object.values(st.choices).flat():[]){
        const x=row(r),was=levels.get(x.exerciseId);if(!was||x.score>was.score)levels.set(x.exerciseId,x);
    }
    const weakest=ready&&st.patterns.length?st.patterns.reduce((a,b)=>b.score<a.score?b:a).scope:null;
    const club=(c,k)=>c?.rows?.find(r=>r.id===k);
    // Score over time (the old Progress card, Haiden, Dec 29): the engine's replayed
    // score at each workout, the change since the first point, and the level bands.
    const pts=dashboard.trend?.status==='strength_standards_trend_ready'?dashboard.trend.points.map(p=>({at:p.at,score:p.overall})):[];
    const trend={points:pts,change:pts.length>1?pts[pts.length-1].score-pts[0].score:null,
        bands:LEVELS.map((name,i)=>({name,from:i*20,to:i===5?100:(i+1)*20}))};
    return {status:'strength_ready',unit,bodyWeight,reference:profile?.settings?.reference??null,age:profile?.age??null,
        missing:[...(bodyWeight?[]:['body_weight']),...(profile?.settings?.reference?[]:['reference'])],
        score:ready?st.overall:null,level:ready?st.overallLevel:null,
        lifts:(ready?st.selected:[]).map(r=>({...row(r),weakest:r.scope===weakest})),levels:[...levels.values()].sort((a,b)=>b.score-a.score),
        levelNames:LEVELS,trend,
        club:{complete:estimated?.complete===true,estimated:estimated?.total??0,lifted:lifted?.total??0,liftedComplete:lifted?.complete===true,
            rows:(estimated?.rows??[]).map(r=>({label:r.label,estimated:r.has?r.val:null,lifted:club(lifted,r.id)?.has?club(lifted,r.id).val:null}))}};
}
