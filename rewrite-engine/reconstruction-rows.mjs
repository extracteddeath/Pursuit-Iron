// What Refresh, Restart or Duplicate would change, as rows both apps show
// before the lifter applies it: working sets over the weeks it touches, then
// each muscle whose direct sets a week change (at most eight), from the
// engine's own reconstruction review (proposal.diff). restartRows is what a
// restart makes and keeps, as the web's restart review lists it.
import {doseReductionRows} from './dose-reductions.mjs';
// Sets a reviewed Refresh or Restart would remove, one row per muscle, shown
// before the lifter approves it.
const fewer=review=>doseReductionRows(review?.proposal?.transition?.doseReductions).map(x=>({label:'Fewer sets',value:x.text}));
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
const n=(k,one)=>k+' '+one+(k===1?'':'s');

export function reconstructionRows(review){
    const diff=review?.proposal?.diff??[];if(!diff.length)return [];
    const sum=f=>diff.reduce((n,d)=>n+f(d),0);
    const out=[{label:'Working sets',value:sum(d=>d.previousSets)+' → '+sum(d=>d.proposedSets)+' over '+diff.length+' week'+(diff.length===1?'':'s')}];
    const m=new Map();
    for(const d of diff)for(const x of d.doseComparison?.ledger??[])if(x.id.startsWith('direct.')){const o=m.get(x.id)??{b:0,a:0};o.b+=x.before;o.a+=x.after;m.set(x.id,o);}
    const ch=[...m].filter(([,o])=>o.b!==o.a).map(([id,o])=>({label:cap(words(id.slice(7))),value:o.b/1000/diff.length+' → '+o.a/1000/diff.length+' sets / week'}));
    return [...out,...fewer(review),...(ch.length?ch.slice(0,8):[{label:'Muscles',value:'same sets per muscle'}])];
}

// original: a restart of an Auto Coach program's original round (the engine's
// restartScope); archived: a whole original program carried over from the old
// app. name(id) names an exercise for a saved draft's left-out lifts.
export function restartRows(review,{original=false,archived=false,name=id=>words(id)}={}){
    const first=reconstructionRows(review).slice(0,1);
    if(archived){
        const w=review?.proposal?.plan?.weeks?.length,c=review?.proposal?.transition?.representationChanges?.length;
        return [{label:'New',value:'the whole original program from week 1'+(w?' ('+n(w,'week')+')':'')+' on the current engine, active from your next workout'},
            {label:'This one',value:'kept in your library · every workout kept'},
            ...(c?[{label:'Converted',value:n(c,'training technique')+' the current engine runs differently'}]:[]),...first];
    }
    if(original){
        const t=review?.proposal?.transition,left=t?.excludedRenewalWeekIds?.length??0,d=t?.pendingFutureIntent;
        const draft=d?' ('+Object.keys(d.proposed??{}).map(x=>x==='minutes'?'session '+d.before?.minutes+' → '+d.proposed.minutes+' min'
            :x==='excludedExerciseIds'?'never suggest: '+((d.proposed.excludedExerciseIds??[]).map(name).join(', ')||'none'):x).join(' · ')+')':'';
        return [{label:'New',value:'a copy of the original '+(t?.originalRoundWeeks??'?')+'-week round, active from your next workout'},
            {label:'Not included',value:n(left,'later week')+' Auto Coach added as renewals'},
            {label:'This one',value:'kept in your library'+(t?.sourceHistoryPreserved?' · every workout kept':'')},
            ...(t?.pendingFutureIntent?[{label:'Saved draft',value:'stays on this program; not copied'+draft}]:[])];
    }
    return [{label:'New',value:'a fresh copy, active from your next workout'},{label:'This one',value:'kept in your library · every workout kept'},...first,...fewer(review)];
}
