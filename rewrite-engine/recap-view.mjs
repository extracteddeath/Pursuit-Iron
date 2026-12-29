// The workout recap shown after Finish, as plain values for both apps: the web
// Recap (ui-next adapters/Recap.js) and Android (shared-host recap). Read-only.
// Text that both apps show (records, volume, muscles, what comes next) is built
// here, so the two say the same thing; layout, colour and the date's locale are
// each app's own.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {readRecapHistory} from './recap-history.mjs';
import {recapVolume,recapVolumeDisplay,recapRecordScope} from './recap-volume.mjs';
import {sessionTitle,exerciseName,doseText,phaseTitle,METHODS,methodKey} from './today-view.mjs';

const num=n=>Number.isInteger(n)?String(n):String(Number(Number(n).toFixed(1)));
export const RECAP_METRICS=Object.freeze({estimated1RM:['Estimated 1RM',v=>num(v/100)],heaviestLoad:['Heaviest load',v=>num(v/100)],
    totalLoadVolume:['Most volume',v=>Math.round(v/100).toLocaleString('en-US')],highestSetVolume:['Best set volume',v=>Math.round(v/100).toLocaleString('en-US')],
    totalReps:['Most reps',v=>String(v)],workingSets:['Most sets',v=>String(v)]});
const MEASURED=['estimated1RM','heaviestLoad','totalLoadVolume','highestSetVolume'];
const words=s=>s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
export const durationText=ms=>{const s=Math.max(0,Math.round(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);
    return h?h+':'+String(m).padStart(2,'0')+':'+String(s%60).padStart(2,'0'):m+':'+String(s%60).padStart(2,'0');};

// One record line: the lift's headline metric and how far it moved.
function recordLine(screen,g){
    const scope=recapRecordScope(g.scope);if(!scope)return null;
    const {exerciseId,unit}=scope;
    const m=g.metrics.find(x=>x.metric==='estimated1RM')??g.metrics.find(x=>RECAP_METRICS[x.metric])??g.metrics[0];if(!m)return null;
    const [label,show]=RECAP_METRICS[m.metric]??[m.metric.replace(/^repsAtLoad:(\d+)/,(_,l)=>'Most reps at '+num(l/100)+' '+unit).replace(/^loadAtReps:(\d+)/,(_,r)=>'Most load for '+r+' reps'),
        x=>num(m.metric.startsWith('loadAtReps:')?x/100:x)];
    const measured=MEASURED.includes(m.metric)||m.metric.startsWith('loadAtReps:');
    return {exerciseId,name:exerciseName(screen,exerciseId),metric:m.metric,label,more:g.metrics.length-1,
        detail:label+(g.metrics.length>1?' · +'+(g.metrics.length-1)+' more':''),value:show(m.value)+(measured?' '+unit:''),
        up:m.previous!=null?'+'+show(m.value-m.previous):'new'};
}

// From readRecapHistory's result and the training screen.
// A workout's working sets for its "done of total": sets moved to a swapped-in lift, and
// sets a shorter workout left out, were never asked of this workout (Dec 29 audit).
export const plannedWorking=rows=>rows.filter(r=>r.kind==='working'&&!(r.status==='skipped'&&(r.liveSubstituted===true||r.omissionReason==='LIVE_SUBSTITUTION'||r.omissionReason==='TIME_LIMIT')));
export function recapModel(screen,hist,workoutId=null){
    const w=hist?.selected;
    if(!w||workoutId&&w.workoutId!==workoutId)return {status:'recap_unavailable',reason:hist?.reason??(hist?'NO_FINISHED_WORKOUT':'HISTORY_UNAVAILABLE')};
    const v=screen?.view??{},plan=v.plan?.id===w.planId?v.plan:null,week=plan?.weeks?.find(x=>x.id===w.weekId),session=week?.sessions?.find(s=>s.dayId===w.dayId);
    const historicalPlan=hist.historyPlans?.find(p=>p.id===w.planId);
    const work=plannedWorking(w.rows),done=work.filter(r=>r.status==='performed'&&r.actual);
    const records=(w.recapEvidence?.records?.available?w.recapEvidence.records.groups:[]).map(g=>recordLine(screen,g)).filter(Boolean);
    const dur=w.recapEvidence?.duration;
    // Sets this week by primary muscle: finished workouts in this calendar week, and this workout's share.
    const weekSets=new Map(),todaySets=new Map();
    for(const x of hist.workouts??[])for(const r of x.rows)if(r.kind==='working'&&r.status==='performed'){
        for(const [m,c] of Object.entries(EXERCISES.find(e=>e.id===r.identity.exerciseId)?.muscles??{}))if(c.role==='primary'){
            weekSets.set(m,(weekSets.get(m)??0)+1);if(x.workoutId===w.workoutId)todaySets.set(m,(todaySets.get(m)??0)+1);}
    }
    const muscles=[...weekSets.entries()].sort((a,b)=>(todaySets.get(b[0])??0)-(todaySets.get(a[0])??0)||b[1]-a[1]).slice(0,6)
        .map(([id,n])=>({id,name:words(id),week:n,today:todaySets.get(id)??0}));
    const next=v.nextSession;
    return {status:'recap_ready',workspaceRevision:screen?.workspaceRevision??null,workoutId:w.workoutId,finishedAt:w.finishedAt,completedDate:w.completedDate,
        title:session?sessionTitle(session):w.planName??historicalPlan?.name??(w.freestyle?'Quick workout':'Workout'),
        subtitle:week?'Week '+week.weekInBlock+' of '+plan.weeks.filter(x=>x.blockId===week.blockId).length+' · '+phaseTitle(week.phase)+'.':'',
        duration:dur?{ms:dur.durationMs,incomplete:!!dur.incomplete,text:durationText(dur.durationMs)+(dur.incomplete?'+':'')}:null,
        sets:{done:done.length,total:work.length},volume:recapVolumeDisplay(recapVolume(work,id=>EXERCISES.find(e=>e.id===id))),
        records,muscles,
        next:next?{title:sessionTitle(next.session),absoluteWeek:next.absoluteWeek,
            exercises:(next.session?.exercises??[]).map(e=>({exerciseId:e.exerciseId,name:exerciseName(screen,e.exerciseId),method:METHODS[methodKey(e.prescription)]??'',dose:doseText(e)}))}:null,
        feedbackSlotIds:[...new Set(done.map(r=>r.identity.slotId))]};
}

// One call for a host: the latest finished workout, or workoutId's.
export async function readRecap(session,{workoutId=null}={}){
    const screen=await session.read();
    const hist=await readRecapHistory(q=>session.readHistory(q),screen?.workspaceRevision,workoutId);
    if(hist?.status!=='training_history_ready')return {status:'recap_unavailable',reason:hist?.reason??'HISTORY_UNAVAILABLE'};
    return recapModel(screen,hist,workoutId);
}
