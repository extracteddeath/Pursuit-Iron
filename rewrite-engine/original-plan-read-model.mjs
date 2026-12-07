import {executablePredecessor} from './catalog-contract.mjs';
// Read model for the ORIGINAL Plan presentation, not a legacy program or an engine compatibility shim.
// All displayed dose comes from exact saved prescriptions; unknown estimates remain null.
export function projectOriginalPlan(view,name,displayName,exerciseName,phaseTitle,phasePurpose){
    const plan=view.plan,entries=plan.calendar.entries,bySession=new Map(entries.map(e=>[JSON.stringify([e.weekId,e.dayId]),e]));
    const next=view.nextSession,entryFor=(w,s)=>bySession.get(JSON.stringify([w.id,s.dayId]));
    const current=next?.absoluteWeek??plan.weeks.at(-1)?.absoluteWeek;
    const weeks=plan.weeks.map(w=>{
        const days=w.sessions.map(s=>{
            const entry=entryFor(w,s),seconds=w.audit?.days?.find(d=>d.dayId===s.dayId)?.seconds;
            return {dayId:s.dayId,label:displayName(s),done:entry?.status==='completed',skipped:entry?.status==='skipped',
                sets:s.exercises.reduce((n,e)=>n+e.sets,0),minutes:Number.isFinite(seconds)?Math.ceil(seconds/60):null,
                lead:s.exercises[0]?exerciseName(s.exercises[0].exerciseId):null,exCount:s.exercises.length,session:s,entry};
        });
        return {id:w.id,week:w.absoluteWeek,phaseKey:w.phase,current:w.absoluteWeek===current,
            status:w.absoluteWeek===current?'now':w.status==='completed'?'past':'todo',isDeload:w.phase==='recovery',
            total:days.length,done:days.filter(d=>d.done).length,sets:days.reduce((n,d)=>n+d.sets,0),
            minutes:days.every(d=>d.minutes!==null)?days.reduce((n,d)=>n+d.minutes,0):null,days,source:w};
    });
    const sessionsDone=entries.filter(e=>e.status==='completed').length;
    return {program:{id:plan.id,name},plan:{weeks,phases:[...new Set(weeks.map(w=>w.phaseKey))].map(key=>({key,label:phaseTitle(key)})),
        currentWeek:current,totalWeeks:weeks.length,sessionsDone,sessionsTotal:entries.length,
        percentDone:entries.length?Math.round(100*sessionsDone/entries.length):0,
        upNext:next?{week:next.absoluteWeek,dayId:next.session.dayId}:null},
        projection:{title:x=>x,dayName:x=>x,days:(_p,w)=>w.days.length,
            weekIntent:(_p,n)=>{const w=weeks.find(w=>w.week===n);return w?{label:phaseTitle(w.phaseKey),detail:phasePurpose(w.phaseKey)}:null;},
            session:(_p,w,d,isNext)=>({day:{primaryIndex:-1},parts:[],rows:isNext?d.session.exercises.map(e=>({
                id:e.slotId,slot:e.slotId,ex:{name:exerciseName(e.exerciseId)},cell:{sets:e.sets,range:e.prescription?.reps?.join('–')??'Reviewed',
                    rir:e.prescription?.rir,rest:e.prescription?.restSeconds}})):[]})}};
}

// Selected-week planned dose, never actual logged history. Use the rewrite's
// canonical catalog ledger; distinguish direct from fractional and regional credit.
// Saved bounds are usable only if the exact executable ledger still agrees.
export function projectOriginalWeekVolume(week,catalog){
    if(!week||!Array.isArray(catalog)||!catalog.length)return {status:'unavailable'};
    const muscles=[...new Set(catalog.flatMap(e=>Object.keys(e.muscles??{})))].sort();
    const names=[...new Set([...muscles,'lats','upper_back'])];
    const ids=[...new Set([...names.map(m=>'direct.'+m),...muscles.map(m=>'fractional.'+m),'region.lats','region.upper_back'])];
    const result=executablePredecessor(week,catalog,ids);
    if(result.status!=='predecessor_ready')return {status:'unavailable',reason:result.reason};
    const ledger=new Map(result.predecessor.ledger.map(t=>[t.id,t.actual]));
    const audited=new Map(week.audit?.status==='pass'&&Array.isArray(week.audit.ledgers)?week.audit.ledgers.map(t=>[t.id,t]):[]);
    const boundsFor=(id,actual)=>{
        const b=audited.get(id);
        return b&&b.actual===actual&&[b.min,b.preferred,b.max].every(Number.isSafeInteger)&&
            b.min>=0&&b.min<=b.preferred&&b.preferred<=b.max?
            {minimum:b.min/1000,target:b.preferred/1000,maximum:b.max/1000}:null;
    };
    const row=(id,kind)=>{const actual=ledger.get(id);return {id,name:id.split('.')[1],kind,sets:actual/1000,bounds:boundsFor(id,actual)};};
    const direct=ids.filter(id=>id.startsWith('direct.')).map(id=>row(id,'direct')).filter(r=>r.sets>0||r.bounds?.minimum>0);
    const credited=ids.filter(id=>!id.startsWith('direct.')).map(id=>row(id,id.startsWith('region.')?'regional':'fractional')).filter(r=>r.sets>0||r.bounds?.minimum>0);
    return {status:'ready',weekId:week.id,workingSets:result.predecessor.workingSets,direct,credited};
}
