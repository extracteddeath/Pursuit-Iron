import {reviewFinishedPerformance} from './performance-records.mjs';

// Exact catalog IDs only: no Smith, incline, RDL, paused or custom-name
// inference. This is an all-time training-log total, not a meet result.
export const CLUB_LIFTS=Object.freeze([
    Object.freeze({id:'back_squat',label:'Squat'}),
    Object.freeze({id:'barbell_bench',label:'Bench'}),
    Object.freeze({id:'conventional_deadlift',label:'Deadlift'})
]);
export const CLUB_TIERS_LB=Object.freeze([600,800,1000,1200,1500]);
const KG_PER_LB=0.45359237;
const pounds=(value,unit)=>unit==='kg'?value/KG_PER_LB:value;
const display=(value,unit)=>unit==='kg'?value*KG_PER_LB:value;
const fail=reason=>({status:'strength_club_unresolved',reason});

// Rebuild from immutable completed workout events. Never trust a supplied
// trend, target, cached record, user-facing summary, or warmup load.
export function reviewStrengthClub(snapshots,{unit='lb',mode='lifted'}={}){
    if(!['lb','kg'].includes(unit)||!['lifted','estimated'].includes(mode))
        return fail('INVALID_CLUB_VIEW');
    const reviewed=reviewFinishedPerformance(snapshots);
    if(reviewed.status!=='performance_review')return fail(reviewed.reason);
    const metric=mode==='lifted'?'heaviestLoad':'estimated1RM';
    const rows=CLUB_LIFTS.map(lift=>{
        let best=null;
        for(const [scope,records] of Object.entries(reviewed.records)){
            const [exerciseId,gymId,equipmentInstanceId,attachmentId,sourceUnit]=JSON.parse(scope);
            if(exerciseId!==lift.id||!['lb','kg'].includes(sourceUnit))continue;
            const record=records[metric];
            if(!record||record.value<=0)continue;
            const value=record.value/100,lb=pounds(value,sourceUnit);
            const candidate={value,sourceUnit,lb,gymId,equipmentInstanceId,attachmentId,
                workoutId:record.workoutId,completedAt:record.completedAt,scope};
            if(!best||lb>best.lb||lb===best.lb&&(candidate.completedAt<best.completedAt||
                candidate.completedAt===best.completedAt&&scope<best.scope))best=candidate;
        }
        return {...lift,has:best!==null,val:best?display(best.lb,unit):0,
            source:best,estimated:mode==='estimated'};
    });
    const complete=rows.every(r=>r.has);
    const totalLb=rows.reduce((sum,row)=>sum+(row.source?.lb??0),0);
    const reached=complete?CLUB_TIERS_LB.filter(t=>totalLb>=t):[];
    const current=reached.at(-1)??null;
    const next=complete?(CLUB_TIERS_LB.find(t=>t>totalLb)??1500):1000;
    const maxedOut=complete&&current===1500;
    const span=next-(current??0);
    const clamp=n=>Math.max(0,Math.min(100,n));
    return {status:'strength_club_review',unit,mode,rows,complete,hasAny:rows.some(r=>r.has),
        totalLb,total:display(totalLb,unit),reached,current,next,maxedOut,
        pct:maxedOut||span<=0?100:clamp((totalLb-(current??0))/span*100),
        remaining:maxedOut?0:display(Math.max(0,next-totalLb),unit),
        thousandTarget:display(1000,unit),thousandRemaining:display(Math.max(0,1000-totalLb),unit),
        thousandPct:clamp(totalLb/10),inThousand:complete&&totalLb>=1000,
        actualAchievement:mode==='lifted'&&complete&&totalLb>=1000,
        evidenceScope:'replayed_workouts_only',isCompetitionTotal:false};
}
