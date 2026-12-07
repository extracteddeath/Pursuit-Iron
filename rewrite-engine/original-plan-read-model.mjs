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
