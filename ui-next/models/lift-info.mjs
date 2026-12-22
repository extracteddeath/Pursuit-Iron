// Exercise info sheet in the workout logger (Overview / Charts / History /
// About), laid out like the AI Studio Android lift sheet. Every number comes
// from the engine for one exact equipment scope:
// - records (heaviest, best e1RM, best set, best session, heaviest load for
//   each rep count) from readPerformanceDashboard({scope}).records;
// - the e1RM line from the engine's replayed strength evidence;
// - strength level from readStrengthDashboard's standards (a versioned
//   heuristic benchmark, not a population percentile);
// - counts and sums (sets logged, tonnage, average reps, rep ranges, session
//   volume) are plain totals of the logged working sets in that scope.
import {recordedRowScope} from './discovery-trends.mjs';

const r1=n=>Math.round(n*10)/10;
const sum=a=>a.reduce((n,x)=>n+x,0);

// Logged working sets per session for one exact scope, oldest first.
export function liftSessions(workouts,scope){
    const out=[];
    for(const w of workouts??[]){
        const rows=(w.rows??[]).filter(r=>recordedRowScope(r)===scope)
            .map(r=>({load:r.actual.load,reps:r.actual.reps,rir:r.actual.rir??null}))
            .filter(r=>Number.isFinite(r.load)&&r.load>=0&&Number.isSafeInteger(r.reps)&&r.reps>0);
        if(rows.length)out.push({workoutId:w.workoutId,t:w.finishedAt,rows,tonnage:sum(rows.map(r=>r.load*r.reps))});
    }
    return out.sort((a,b)=>a.t-b.t||String(a.workoutId).localeCompare(String(b.workoutId)));
}

export const REP_RANGES=[['1–5',1,5],['6–10',6,10],['11–15',11,15],['16+',16,Infinity]];

// Strength level for this exact scope, from the engine's standards choices.
export function liftStrengthLevel(standards,scope,bodyWeight){
    if(standards?.status!=='strength_standards_ready')
        return {ready:false,reason:standards?.reason??'STRENGTH_STANDARDS_UNAVAILABLE'};
    const row=Object.values(standards.choices??{}).flat().find(c=>c.scope===scope);
    if(!row)return {ready:false,reason:'NO_STANDARD_FOR_LIFT'};
    const unit=row.unit,score=Math.round((row.levelIndex+(row.levelIndex===5?0:row.within))*20);
    const bw=bodyWeight&&bodyWeight.value>0?(bodyWeight.unit===unit?bodyWeight.value:bodyWeight.unit==='kg'?bodyWeight.value/0.45359237:bodyWeight.value*0.45359237):null;
    return {ready:true,unit,score,level:row.level,levelIndex:row.levelIndex,within:row.within,
        e1rm:row.sourceLoad,ratio:bw?Math.round(row.benchmarkLoad/bw*100)/100:null,
        next:row.nextMilestone?{level:row.nextMilestone.level,load:row.nextMilestone.load,toGo:Math.max(0,Math.ceil(row.nextMilestone.load-row.sourceLoad))}:null,
        cross:row.crossExerciseEstimate,reference:row.referenceId};
}

export function liftInfoModel({workouts,scope,records={},strengthPoints=[],standards=null,bodyWeight=null}){
    const sessions=liftSessions(workouts,scope);
    const sets=sessions.flatMap(s=>s.rows);
    const rec=k=>records?.[k]&&Number.isFinite(records[k].value)?records[k]:null;
    const hund=k=>rec(k)?{v:rec(k).value/100,at:rec(k).completedAt}:null;
    const points=strengthPoints.slice().sort((a,b)=>a.completedAt-b.completedAt).map(p=>({t:p.completedAt,v:p.estimated1RM/100,workoutId:p.workoutId}));
    const e1ByWorkout=new Map(points.map(p=>[p.workoutId,p.v]));
    const first=points[0],last=points.at(-1);
    const repMax=[];
    for(let n=1;n<=15;n++){
        const keys=Object.keys(records??{}).filter(k=>k.startsWith('loadAtReps:')&&(n<15?Number(k.slice(11))===n:Number(k.slice(11))>=15));
        const best=keys.map(k=>records[k]).filter(r=>Number.isFinite(r?.value)).sort((a,b)=>b.value-a.value||a.completedAt-b.completedAt)[0];
        if(best)repMax.push({reps:n,label:n<15?n+'RM':'15RM+',load:best.value/100,at:best.completedAt});
    }
    return {
        sessionCount:sessions.length,
        stats:{sets:sets.length,tonnage:sum(sets.map(r=>r.load*r.reps)),avgReps:sets.length?r1(sum(sets.map(r=>r.reps))/sets.length):null},
        level:liftStrengthLevel(standards,scope,bodyWeight),
        series:{
            e1rm:points.map(p=>({t:p.t,v:p.v})),
            volume:sessions.map(s=>({t:s.t,v:s.tonnage})),
            ranges:REP_RANGES.map(([label,lo,hi])=>({label,v:sets.filter(r=>r.reps>=lo&&r.reps<=hi).length}))},
        trend:first&&last&&points.length>1?{delta:r1(last.v-first.v),pct:first.v>0?r1((last.v-first.v)/first.v*100):null}:null,
        tiles:{heaviest:hund('heaviestLoad'),bestE1rm:hund('estimated1RM'),bestSet:hund('highestSetVolume'),bestSession:hund('totalLoadVolume')},
        repMax,
        history:sessions.slice().reverse().map(s=>({t:s.t,workoutId:s.workoutId,sets:s.rows,tonnage:s.tonnage,e1rm:e1ByWorkout.get(s.workoutId)??null}))
    };
}

// Warm-up calculator stock: the logger's own loadable weights, as an exact
// inventory; a barbell's empty bar opens the ramp.
export function warmupStock(ex){
    const loads=(ex?.loads??[]).filter(x=>x>0);
    if(!loads.length)return null;
    return {inventory:{kind:'exact',unit:ex.unit,loads},emptyBar:ex.bar&&Number.isFinite(ex.barWeight)&&loads.includes(ex.barWeight)?ex.barWeight:null};
}
