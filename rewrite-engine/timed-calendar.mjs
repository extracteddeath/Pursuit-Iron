import {dayNumber} from './training-calendar.mjs';
import {reviewExerciseCredit} from './muscle-credit-review.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';

const hour=3600000;
const fail=(reason,detail)=>({status:'calendar_review_held',reason,detail});
const validHours=n=>Number.isFinite(n)&&n>=0&&n<=168;
const muscles=id=>{
    const credit=reviewExerciseCredit(id);
    return credit?Object.keys(credit.proposed).filter(m=>credit.proposed[m]>=.5):null;
};

// Use workout finish as a conservative upper bound for the last performed
// set. A skipped exercise cannot restart its recovery clock.
export function recoveryClock(workspace,now){
    if(workspace.activeWorkout)return fail('WORKOUT_IN_PROGRESS');
    const ends=new Map(),seen=new Set();
    for(const snapshot of workspace.finishedWorkouts??[]){
        if(!Number.isSafeInteger(snapshot.finishedAt)||snapshot.finishedAt>now)return fail('INVALID_COMPLETION_TIME');
        if(snapshot.finishedAt<now-168*hour)continue;
        const replay=restoreWorkout(snapshot);
        if(seen.has(snapshot.workoutId)||replay.status!=='session_ready'||replay.state.status!=='finished'||
            replay.state.finishedAt!==snapshot.finishedAt)return fail('UNVERIFIED_COMPLETION');
        seen.add(snapshot.workoutId);
        const receipts=workoutReceipts(replay.state).receipts;
        if(!Array.isArray(receipts))return fail('UNVERIFIED_COMPLETION');
        for(const r of receipts){
            if(![...r.sets,...(r.supplementalSets??[])].some(s=>s.status==='performed'))continue;
            const keys=muscles(r.identity.exerciseId);
            if(!keys)return fail('UNMAPPED_HISTORY');
            for(const m of keys)ends.set(m,Math.max(ends.get(m)??0,snapshot.finishedAt));
        }
    }
    return {status:'clock_ready',now,ends};
}

// One explicitly zoned window per available local date. Reuse weekday
// offsets, never a fixed number of milliseconds, across a clock change.
export function fitCalendar(plan,input,clock,fixed=null,inspect=null){
    if(clock.status!=='clock_ready')return clock;
    const {anchorDate,windows,minimumHours,byMuscle={}}=input??{};
    const anchor=dayNumber(anchorDate),weeks=plan.weeks;
    if(anchor===null||!validHours(minimumHours)||!minimumHours||!Array.isArray(windows)||
        !windows.length||windows.length>364||!byMuscle||typeof byMuscle!=='object'||Array.isArray(byMuscle)||
        Object.values(byMuscle).some(n=>!validHours(n)||!n))return fail('INVALID_RECOVERY_CALENDAR');
    const ids=weeks[0].sessions.map(s=>s.dayId),slots=new Map();
    // A taper may omit sessions. Keep its remaining days on the original
    // weekday offsets instead of compacting them into the start of the week.
    if(!ids.length||ids.length>7||new Set(ids).size!==ids.length||weeks.some(w=>{
        if(!w.sessions.length)return true;
        if(w.sessions.length!==ids.length&&!['peak','recovery'].includes(w.phase))return true;
        let last=-1;
        for(const s of w.sessions){
            const index=ids.indexOf(s.dayId);
            if(index<=last)return true;
            last=index;
        }
        return false;
    }))
        return fail('CHANGING_SPLIT_REQUIRES_REVIEW');
    for(const w of windows){
        const start=w?.start,local=typeof start==='string'?dayNumber(start.slice(0,10)):null;
        if(local===null||!/^.{10}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-](0\d|1[0-4]):[0-5]\d)$/.test(start)||
            !Number.isSafeInteger(Date.parse(start))||local<anchor||local>=anchor+weeks.length*7||slots.has(local-anchor)||
            !Number.isSafeInteger(w.minutes)||w.minutes<1||w.minutes>1440||
            (w.dayIds!==undefined&&(!Array.isArray(w.dayIds)||w.dayIds.some(id=>!ids.includes(id)))))
            return fail('INVALID_AVAILABILITY');
        slots.set(local-anchor,{...w,ms:Date.parse(start)});
    }
    const sessions=[],frequency=weeks.map(()=>({}));
    for(const [i,week] of weeks.entries())for(const s of week.sessions){
        const seconds=week.audit.days.find(d=>d.dayId===s.dayId)?.seconds;
        if(!Number.isSafeInteger(seconds)||seconds<=0||seconds>plan.preferences.minutes*60)return fail('INVALID_DURATION');
        const keys=new Set(),direct=new Set();
        for(const e of s.exercises){
            const exercised=reviewExerciseCredit(e.exerciseId)?.proposed;
            if(!exercised)return fail('UNMAPPED_EXERCISE');
            for(const [m,credit] of Object.entries(exercised)){
                if(credit>=.5)keys.add(m);
                if(credit===1)direct.add(m);
            }
        }
        for(const m of keys){
            const count=frequency[i][m]??={directDays:0,secondaryOnlyDays:0};
            if(direct.has(m))count.directDays++;
            else count.secondaryOnlyDays++;
        }
        sessions.push({week:i+1,dayId:s.dayId,seconds,keys});
    }
    let best=null,conflict=null,nearest=null;
    function evaluate(offsets){
        const budgets=weeks.map(()=>({}));
        let over=0;
        for(const {week,dayId,seconds} of sessions){
            const slot=slots.get((week-1)*7+offsets[dayId]);
            if(!slot||slot.ms<clock.now||slot.dayIds&&!slot.dayIds.includes(dayId))return;
            budgets[week-1][dayId]=slot.minutes*60;
            over+=Math.max(0,seconds-slot.minutes*60);
        }
        if(over){
            if(!nearest||over<nearest.over)nearest={over,budgets};
            return;
        }
        const last=new Map(clock.ends),timeline=[];
        let finish=clock.now,margin=Infinity;
        for(const {week,dayId,seconds,keys} of sessions){
            const slot=slots.get((week-1)*7+offsets[dayId]);
            if(!slot||slot.ms<finish||seconds>slot.minutes*60||slot.dayIds&&!slot.dayIds.includes(dayId))return;
            finish=slot.ms+seconds*1000;
            const gaps=[];
            for(const m of keys){
                if(last.has(m)){
                    const elapsed=slot.ms-last.get(m),required=Object.hasOwn(byMuscle,m)?byMuscle[m]:minimumHours;
                    const gap={muscle:m,hours:elapsed/hour,required,source:clock.ends.get(m)===last.get(m)?'logged':'planned'};
                    if(elapsed<required*hour){
                        conflict??={week,dayId,start:slot.start,...gap};
                        return;
                    }
                    margin=Math.min(margin,elapsed-required*hour);
                    gaps.push(gap);
                }
                last.set(m,finish);
            }
            timeline.push({week,dayId,start:slot.start,seconds,availableMinutes:slot.minutes,gaps});
        }
        const workload=inspect?.(timeline);
        if(inspect&&!workload){conflict??={reason:'WORKLOAD_LIMIT'};return;}
        if(!best||margin>best.margin||margin===best.margin&&workload?.improves(best.workload))
            best={margin,offsets:{...offsets},timeline,workload};
    }
    function search(index,start,offsets){
        if(index===ids.length)return evaluate(offsets);
        const id=ids[index];
        for(let n=start;n<=7-ids.length+index;n++){
            if(fixed&&fixed[id]!==n||!slots.has(n))continue;
            search(index+1,n+1,{...offsets,[id]:n});
        }
    }
    search(0,0,{});
    if(!best)return fail(conflict?.reason??(conflict?'RECOVERY_HOURS_SHORT':'NO_AVAILABLE_PATTERN'),conflict??nearest);
    return {status:'calendar_fit',frequency,offsets:best.offsets,timeline:best.timeline,
        ...(best.workload?{workload:best.workload.summary}:{}),minimumSpareHours:Number.isFinite(best.margin)?best.margin/hour:null};
}

// A flexible proposal promises a minimum elapsed interval, not a date.
export function flexibleCurlStart(session,minimumHours,clock){
    if(!Number.isInteger(minimumHours)||minimumHours<48||minimumHours>168)
        return fail('INVALID_CURL_INTERVAL');
    const targets=session.exercises.map(e=>muscles(e.exerciseId));
    if(targets.includes(null))return fail('UNMAPPED_EXPOSURE');
    if(!targets.some(row=>row.includes('biceps')))return null;
    if(clock.status!=='clock_ready')return clock;
    const last=clock.ends.get('biceps');
    if(last===undefined)return null;
    const eligibleAt=last+minimumHours*hour;
    return clock.now<eligibleAt?fail('BICEPS_RECOVERY_REQUIRED',{eligibleAt,minimumHours}):null;
}
