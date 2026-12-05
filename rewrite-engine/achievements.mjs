import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewPerformanceReceipts,performanceComparisonContext} from './performance-records.mjs';

// Preserve all 55 incumbent milestone IDs, labels, thresholds and XP awards.
// The numerical evidence is rebuilt from independently replayed working sets;
// cached volume, planned targets, warmups and unverified imports do not earn XP.
export const ACHIEVEMENT_DEFINITIONS=Object.freeze([
    Object.freeze({"id":"first","category":"Showing up","icon":"🌱","label":"First Step","description":"Log your first workout","target":1,"metric":"n","xp":10}),
    Object.freeze({"id":"five","category":"Showing up","icon":"🔥","label":"Getting Going","description":"5 workouts logged","target":5,"metric":"n","xp":20}),
    Object.freeze({"id":"fifteen","category":"Showing up","icon":"💪","label":"Committed","description":"15 workouts logged","target":15,"metric":"n","xp":40}),
    Object.freeze({"id":"fifty","category":"Showing up","icon":"🏋️","label":"Iron Habit","description":"50 workouts logged","target":50,"metric":"n","xp":100}),
    Object.freeze({"id":"century","category":"Showing up","icon":"🏆","label":"Century","description":"100 workouts logged","target":100,"metric":"n","xp":250}),
    Object.freeze({"id":"veteran","category":"Showing up","icon":"🗿","label":"Veteran","description":"250 workouts logged","target":250,"metric":"n","xp":600}),
    Object.freeze({"id":"halfk","category":"Showing up","icon":"🛡️","label":"Ironclad","description":"500 workouts logged","target":500,"metric":"n","xp":1500}),
    Object.freeze({"id":"week3","category":"Consistency","icon":"📅","label":"Week Warrior","description":"3 workouts in one week","target":3,"metric":"maxInWeek","xp":15}),
    Object.freeze({"id":"week5","category":"Consistency","icon":"🗓️","label":"Five in Seven","description":"5 workouts in one week","target":5,"metric":"maxInWeek","xp":30}),
    Object.freeze({"id":"streak3","category":"Consistency","icon":"⚡","label":"On a Roll","description":"Train 3 weeks straight","target":3,"metric":"best","xp":40}),
    Object.freeze({"id":"streak8","category":"Consistency","icon":"🔗","label":"Unbroken","description":"Train 8 weeks straight","target":8,"metric":"best","xp":120}),
    Object.freeze({"id":"streak26","category":"Consistency","icon":"🧱","label":"Half a Year","description":"Train 26 weeks straight","target":26,"metric":"best","xp":400}),
    Object.freeze({"id":"streak52","category":"Consistency","icon":"👑","label":"Year of Iron","description":"Train 52 weeks straight","target":52,"metric":"best","xp":900}),
    Object.freeze({"id":"fullmonth","category":"Consistency","icon":"📆","label":"Solid Month","description":"4 straight weeks with 3+ workouts each","target":4,"metric":"bestFullRun","xp":60}),
    Object.freeze({"id":"comeback","category":"Consistency","icon":"🔄","label":"Back at It","description":"Return to training after a break of 2 weeks or more","target":1,"metric":"comeback","xp":20}),
    Object.freeze({"id":"year1","category":"Consistency","icon":"🎂","label":"One Year In","description":"A year between your first and latest workout","target":365,"metric":"spanDays","xp":300}),
    Object.freeze({"id":"year2","category":"Consistency","icon":"🌳","label":"Two Years In","description":"Two years between your first and latest workout","target":730,"metric":"spanDays","xp":700}),
    Object.freeze({"id":"pr1","category":"Getting stronger","icon":"🎯","label":"New Best","description":"Beat a previous best on any lift","target":1,"metric":"prs","xp":15}),
    Object.freeze({"id":"pr10","category":"Getting stronger","icon":"💥","label":"Record Breaker","description":"Set 10 personal records","target":10,"metric":"prs","xp":60}),
    Object.freeze({"id":"pr50","category":"Getting stronger","icon":"🚀","label":"PR Machine","description":"Set 50 personal records","target":50,"metric":"prs","xp":250}),
    Object.freeze({"id":"pr100","category":"Getting stronger","icon":"🌟","label":"Unstoppable","description":"Set 100 personal records","target":100,"metric":"prs","xp":500}),
    Object.freeze({"id":"prday3","category":"Getting stronger","icon":"🎆","label":"Big Day","description":"Set 3 personal records in one session","target":3,"metric":"bestPrDay","xp":80}),
    Object.freeze({"id":"prday5","category":"Getting stronger","icon":"🎇","label":"Perfect Storm","description":"Set 5 personal records in one session","target":5,"metric":"bestPrDay","xp":150}),
    Object.freeze({"id":"bwBench","category":"Getting stronger","icon":"🏅","label":"Bodyweight Bench","description":"Bench press your own bodyweight","target":1,"metric":"benchR","xp":120}),
    Object.freeze({"id":"bwSquat","category":"Getting stronger","icon":"🦿","label":"Squat 1.5×","description":"Squat 1.5× your bodyweight","target":1.5,"metric":"squatR","xp":150}),
    Object.freeze({"id":"bwDead","category":"Getting stronger","icon":"🐘","label":"Deadlift 2×","description":"Deadlift 2× your bodyweight","target":2,"metric":"deadR","xp":180}),
    Object.freeze({"id":"bwBench15","category":"Getting stronger","icon":"🥇","label":"Bench 1.5×","description":"Bench press 1.5× your bodyweight","target":1.5,"metric":"benchR","xp":220}),
    Object.freeze({"id":"bwSquat2","category":"Getting stronger","icon":"🦵","label":"Squat 2×","description":"Squat 2× your bodyweight","target":2,"metric":"squatR","xp":260}),
    Object.freeze({"id":"bwDead25","category":"Getting stronger","icon":"🐋","label":"Deadlift 2.5×","description":"Deadlift 2.5× your bodyweight","target":2.5,"metric":"deadR","xp":300}),
    Object.freeze({"id":"bigThree4","category":"Getting stronger","icon":"🏛️","label":"Total Package","description":"Bench + squat + deadlift equal to 4× your bodyweight","target":4,"metric":"bigThreeR","xp":350}),
    Object.freeze({"id":"bigThree5","category":"Getting stronger","icon":"⚜️","label":"Elite Total","description":"Bench + squat + deadlift equal to 5× your bodyweight","target":5,"metric":"bigThreeR","xp":800}),
    Object.freeze({"id":"variety25","category":"Breadth","icon":"🧭","label":"Explorer","description":"Train 25 different exercises","target":25,"metric":"seenExercises.size","xp":60}),
    Object.freeze({"id":"variety50","category":"Breadth","icon":"🗺️","label":"Well Rounded","description":"Train 50 different exercises","target":50,"metric":"seenExercises.size","xp":150}),
    Object.freeze({"id":"variety100","category":"Breadth","icon":"🌐","label":"Cartographer","description":"Train 100 different exercises","target":100,"metric":"seenExercises.size","xp":300}),
    Object.freeze({"id":"parts8","category":"Breadth","icon":"🧩","label":"Full Coverage","description":"Train 8 different muscle groups in one week","target":8,"metric":"bestPartsWeek","xp":80}),
    Object.freeze({"id":"earlybird","category":"When you train","icon":"🌅","label":"Early Bird","description":"10 workouts started before 7am","target":10,"metric":"earlyBird","xp":50}),
    Object.freeze({"id":"nightowl","category":"When you train","icon":"🌙","label":"Night Owl","description":"10 workouts started after 9pm","target":10,"metric":"nightOwl","xp":50}),
    Object.freeze({"id":"weekend25","category":"When you train","icon":"🎽","label":"Weekend Warrior","description":"25 workouts on a Saturday or Sunday","target":25,"metric":"weekendCount","xp":70}),
    Object.freeze({"id":"vol1","category":"Tonnage","icon":"🪨","label":"Tonnage","description":"50k total volume lifted","target":50000,"metric":"totalVol","xp":40}),
    Object.freeze({"id":"vol2","category":"Tonnage","icon":"⛰️","label":"Heavy Mover","description":"250k total volume lifted","target":250000,"metric":"totalVol","xp":150}),
    Object.freeze({"id":"vol3","category":"Tonnage","icon":"🌋","label":"Million Club","description":"1M total volume lifted","target":1000000,"metric":"totalVol","xp":500}),
    Object.freeze({"id":"vol4","category":"Tonnage","icon":"🌌","label":"Mountain Mover","description":"5M total volume lifted","target":5000000,"metric":"totalVol","xp":1500}),
    Object.freeze({"id":"vol5","category":"Tonnage","icon":"🪐","label":"Continental","description":"10M total volume lifted","target":10000000,"metric":"totalVol","xp":3000}),
    Object.freeze({"id":"bigSession","category":"Tonnage","icon":"💣","label":"Monster Session","description":"15k volume in a single workout","target":15000,"metric":"maxSessionVol","xp":90}),
    Object.freeze({"id":"hours10","category":"Time under the bar","icon":"🕐","label":"Ten Hours","description":"10 hours of logged training","target":10,"metric":"totalHours","xp":30}),
    Object.freeze({"id":"hours50","category":"Time under the bar","icon":"⏳","label":"Fifty Hours","description":"50 hours of logged training","target":50,"metric":"totalHours","xp":100}),
    Object.freeze({"id":"hours100","category":"Time under the bar","icon":"🕰️","label":"Hundred Hours","description":"100 hours of logged training","target":100,"metric":"totalHours","xp":200}),
    Object.freeze({"id":"hours500","category":"Time under the bar","icon":"🗼","label":"Five Hundred Hours","description":"500 hours of logged training","target":500,"metric":"totalHours","xp":800}),
    Object.freeze({"id":"sets1k","category":"Sets & reps","icon":"🧮","label":"Set Collector","description":"1,000 sets logged","target":1000,"metric":"totalSets","xp":80}),
    Object.freeze({"id":"sets10k","category":"Sets & reps","icon":"🏗️","label":"Ten Thousand Sets","description":"10,000 sets logged","target":10000,"metric":"totalSets","xp":400}),
    Object.freeze({"id":"reps10k","category":"Sets & reps","icon":"🔁","label":"Ten Thousand Reps","description":"10,000 reps logged","target":10000,"metric":"totalReps","xp":80}),
    Object.freeze({"id":"reps100k","category":"Sets & reps","icon":"♾️","label":"Hundred Thousand Reps","description":"100,000 reps logged","target":100000,"metric":"totalReps","xp":500}),
    Object.freeze({"id":"lift50","category":"Devotion","icon":"🤝","label":"Old Faithful","description":"Train the same exercise in 50 sessions","target":50,"metric":"maxLiftSessions","xp":100}),
    Object.freeze({"id":"lift100","category":"Devotion","icon":"🪢","label":"Lifelong Lift","description":"Train the same exercise in 100 sessions","target":100,"metric":"maxLiftSessions","xp":250}),
    Object.freeze({"id":"bigThreeWeek","category":"Devotion","icon":"🎳","label":"The Big Three","description":"Squat, bench and deadlift all in one week","target":1,"metric":"bigThreeWeek","xp":60})
]);
const LEVEL_TITLES=[[1,'Newcomer'],[5,'Regular'],[10,'Dedicated'],[16,'Iron Disciple'],[22,'Forged'],
    [30,'Relentless'],[40,'Iron Veteran'],[50,'Legend'],[65,'Titan'],[80,'Mythic']];
const DAY=86400000;
const KG_PER_LB=.45359237;
const big=['barbell_bench','back_squat','conventional_deadlift'];
const fail=reason=>({status:'achievements_unresolved',reason,mayAutoApply:false});
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const unit=u=>u==='lb'||u==='kg';
const toLb=(n,u)=>u==='kg'?n/KG_PER_LB:n;
const validAt=n=>Number.isSafeInteger(n)&&n>0&&n<=8640000000000000;
function dayInZone(formatter,at){
    const f=Object.fromEntries(formatter.formatToParts(new Date(at)).map(x=>[x.type,x.value]));
    const d=new Date(0);d.setUTCFullYear(Number(f.year),Number(f.month)-1,Number(f.day));d.setUTCHours(0,0,0,0);
    return {day:d.getTime()/DAY,dow:d.getUTCDay(),hour:Number(f.hour)};
}
export function achievementLevel(sessions,milestones){
    if(!Number.isSafeInteger(sessions)||sessions<0||!Array.isArray(milestones)||
        new Set(milestones.map(m=>m?.id)).size!==milestones.length||
        milestones.some(m=>!ACHIEVEMENT_DEFINITIONS.some(d=>d.id===m?.id)||typeof m.done!=='boolean'))
        return fail('INVALID_ACHIEVEMENT_LEVEL_INPUT');
    const done=new Set(milestones.filter(m=>m.done).map(m=>m.id));
    const xp=sessions*8+ACHIEVEMENT_DEFINITIONS.filter(d=>done.has(d.id)).reduce((n,d)=>n+d.xp,0);
    const level=Math.max(1,Math.floor(1+Math.sqrt(xp/8))),base=8*(level-1)**2,next=8*level**2;
    return {level,xp,xpIntoLevel:xp-base,xpForLevel:next-base,progress:(xp-base)/(next-base),
        title:LEVEL_TITLES.filter(([n])=>n<=level).at(-1)[1]};
}
// Time-zone badges are unavailable until an explicit reporting zone is
// supplied. Tonnage thresholds always use pounds (converted from kg) so
// toggling display units cannot change awards. Bodyweight ratios refer
// to the selected current weight and are estimated, not competition records.
// Exact training duration is not recoverable from issue/finish wall time
// alone; elapsed idle time must never award training-hours milestones.
export function reviewAchievements(snapshots,{timeZone,bodyWeight,catalog,unmatchedHistoryCount=0,archivedHistoryCount=0}={}){
    try{
        if(!Array.isArray(snapshots)||!Number.isSafeInteger(unmatchedHistoryCount)||unmatchedHistoryCount<0||
            (archivedHistoryCount!==null&&(!Number.isSafeInteger(archivedHistoryCount)||archivedHistoryCount<0))||
            bodyWeight!==undefined&&(!positive(bodyWeight?.value)||!unit(bodyWeight?.unit))||
            catalog!==undefined&&(!Array.isArray(catalog)||new Set(catalog.map(e=>e?.id)).size!==catalog.length||
            catalog.some(e=>typeof e?.id!=='string'||!e.id)))return fail('INVALID_ACHIEVEMENT_REQUEST');
        let formatter=null;
        if(timeZone!==undefined){
            if(typeof timeZone!=='string'||!timeZone)return fail('EXPLICIT_REPORTING_ZONE_REQUIRED');
            try{formatter=new Intl.DateTimeFormat('en-US',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});}
            catch{return fail('INVALID_REPORTING_ZONE');}
        }
        const parts=new Map((catalog??[]).map(e=>[e.id,e.legacyPart??e.part??null]));
        const workouts=[],ids=new Set(),receipts=[];
        for(const snapshot of snapshots){
            const replay=restoreWorkout(snapshot),s=replay.state;
            if(replay.status!=='session_ready'||ids.has(s.workoutId)||!validAt(s.issuedAt)||!validAt(s.finishedAt)||
                s.finishedAt<s.issuedAt)return fail('FINISHED_WORKOUT_REPLAY_REQUIRED');
            ids.add(s.workoutId);
            const r=workoutReceipts(s);
            if(r.status!=='receipts_ready')return fail(r.reason);
            receipts.push(...r.receipts.map(x=>({...x,...performanceComparisonContext(s,x)})));
            const actual=r.receipts.flatMap(x=>x.sets.filter(y=>y.status==='performed').map(y=>({...y,exerciseId:x.identity.exerciseId,unit:x.unit})));
            if(actual.length)workouts.push({id:s.workoutId,at:s.issuedAt,actual});
        }
        workouts.sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
        const performance=reviewPerformanceReceipts(receipts);
        if(performance.status!=='performance_review')return fail(performance.reason);
        const weeks=new Map(),exercises=new Map(),prDays=new Map();
        let totalSets=0,totalReps=0,totalVol=0,maxSessionVol=0,earlyBird=0,nightOwl=0,weekendCount=0,comeback=0;
        let prior=null,unknownParts=0;
        for(const w of workouts){
            if(prior!==null&&w.at-prior>=14*DAY)comeback=1;
            prior=w.at;
            const performedIds=new Set(w.actual.map(x=>x.exerciseId));
            for(const id of performedIds)exercises.set(id,(exercises.get(id)??0)+1);
            totalSets+=w.actual.length;totalReps+=w.actual.reduce((sum,x)=>sum+x.reps,0);
            const tonnage=w.actual.reduce((sum,x)=>sum+toLb(x.load,x.unit)*x.reps,0);
            totalVol+=tonnage;maxSessionVol=Math.max(maxSessionVol,tonnage);
            if(formatter){
                const d=dayInZone(formatter,w.at),k=d.day-(d.dow+6)%7;
                const week=weeks.get(k)??{n:0,ids:new Set(),parts:new Set()};
                week.n++;
                for(const id of performedIds){
                    week.ids.add(id);const part=parts.get(id);
                    if(typeof part==='string'&&part)week.parts.add(part);else unknownParts++;
                }
                weeks.set(k,week);
                if(d.hour<7)earlyBird++;
                if(d.hour>=21)nightOwl++;
                if(d.dow===0||d.dow===6)weekendCount++;
            }
        }
        // Preserve one e1RM milestone PR per lift/session; distinct load,
        // reps and volume notifications never multiply the old XP award.
        for(const e of performance.events.filter(e=>e.metric==='estimated1RM')){
            const ex=JSON.parse(e.scope)[0],day=prDays.get(e.workoutId)??new Set();
            day.add(ex);prDays.set(e.workoutId,day);
        }
        const bestLift=new Map();
        for(const [scope,records] of Object.entries(performance.records)){
            const [id,,,,u]=JSON.parse(scope),record=records.estimated1RM;
            if(big.includes(id)&&record)bestLift.set(id,Math.max(bestLift.get(id)??0,toLb(record.value/100,u)));
        }
        const ratios=big.map(id=>bodyWeight&&bestLift.has(id)?bestLift.get(id)/toLb(bodyWeight.value,bodyWeight.unit):null);
        const [benchR,squatR,deadR]=ratios;
        let maxInWeek=0,bestPartsWeek=0,bigThreeWeek=0,best=0,bestFullRun=0,run=0,fullRun=0,last=null;
        for(const [k,w] of [...weeks].sort(([a],[b])=>a-b)){
            const consec=last!==null&&k-last===7;last=k;
            run=consec?run+1:1;fullRun=w.n>=3?(consec?fullRun+1:1):0;
            best=Math.max(best,run);bestFullRun=Math.max(bestFullRun,fullRun);
            maxInWeek=Math.max(maxInWeek,w.n);bestPartsWeek=Math.max(bestPartsWeek,w.parts.size);
            if(big.every(id=>w.ids.has(id)))bigThreeWeek=1;
        }
        const n=workouts.length,stats={n,comeback,spanDays:n>1?Math.floor((workouts.at(-1).at-workouts[0].at)/DAY):0,
            prs:[...prDays.values()].reduce((s,x)=>s+x.size,0),bestPrDay:Math.max(0,...[...prDays.values()].map(x=>x.size)),
            benchR,squatR,deadR,bigThreeR:ratios.every(x=>x!==null)?ratios.reduce((s,x)=>s+x,0):null,
            'seenExercises.size':exercises.size,maxLiftSessions:Math.max(0,...exercises.values()),
            totalVol,maxSessionVol,totalSets,totalReps,totalHours:null,
            maxInWeek:formatter?maxInWeek:null,best:formatter?best:null,bestFullRun:formatter?bestFullRun:null,
            bestPartsWeek:formatter&&catalog!==undefined?bestPartsWeek:null,bigThreeWeek:formatter?bigThreeWeek:null,
            earlyBird:formatter?earlyBird:null,nightOwl:formatter?nightOwl:null,weekendCount:formatter?weekendCount:null};
        const milestones=ACHIEVEMENT_DEFINITIONS.map(d=>{
            const value=stats[d.metric]??null;
            return {...d,value,done:value!==null&&value>=d.target,progress:value===null?null:Math.min(1,value/d.target),
                evidence:value===null?'unavailable':'replayed_actuals'};
        });
        return {status:'achievements_ready',milestones,level:achievementLevel(n,milestones),stats,
            timeZone:timeZone??null,tonnageUnit:'lb',strengthRatiosEstimated:true,unknownParts,unmatchedHistoryCount,
            ...(archivedHistoryCount!==0?{archivedHistoryCount}:{}),
            coverage:unmatchedHistoryCount||archivedHistoryCount!==0?'partial_replay_history':'available_replay_history',mayAutoApply:false};
    }catch{return fail('ACHIEVEMENT_REPLAY_FAILED');}
}
