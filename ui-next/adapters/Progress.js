// Progress — boards Progress / ProgressTablet.
// Overview: readStrengthDashboard (1,000 lb club, standards) and
// readPerformanceDashboard.overview.recentImprovements (verified records).
// Lift trends and History: readHistory (replayed finished workouts).
// Volume: weekly working sets from history vs the plan's sets; muscle sets
// from catalog credit. Body: readProfileDashboard (weights, measurements);
// logging a bodyweight uses reviewProfileChange → acceptProfileChange.
import {Adapter} from '../board.js';
import {recordedScopeTrends} from '../models/discovery-trends.mjs';
import {recapRecordScope} from '../models/recap-volume.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';

const num=n=>Number.isInteger(n)?n.toLocaleString('en-US'):Number(n.toFixed(1)).toLocaleString('en-US');
const WD=t=>new Date(t).toLocaleDateString('en-US',{weekday:'short'});
const METRIC={estimated1RM:v=>'e1RM '+num(v/100),heaviestLoad:v=>'Heaviest '+num(v/100),totalLoadVolume:v=>'Session workload '+num(Math.round(v/100)),
    highestSetVolume:v=>'Set workload '+num(Math.round(v/100)),totalReps:v=>v+' total reps',workingSets:v=>v+' working sets'};
const metricTag=m=>METRIC[m.metric]?.(m.value)??m.metric.replace(/^repsAtLoad:(\d+)/,(_,l)=>'Reps at '+num(l/100)+': '+m.value).replace(/^loadAtReps:(\d+)/,(_,r)=>num(m.value/100)+' × '+r);
const scopeEx=s=>{try{return JSON.parse(s)[0];}catch{return null;}};
const monday=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()-((d.getDay()+6)%7)*86400000;};

export class ProgressAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={tab:ctx.params?.tab??'ov',len:'in'};this.d={};}
    mount(){void this.load();}
    async load(){
        const [hist,perf,str,prof]=await Promise.all([
            this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50})),
            this.fetch(rev=>this.session.readPerformanceDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readStrengthDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev}))]);
        this.d={hist:hist?.status==='training_history_ready'?hist:null,perf:perf?.status==='performance_dashboard_ready'?perf:null,
            str:str?.status==='strength_dashboard_ready'?str:null,prof:prof?.status==='profile_dashboard_ready'?prof:null};
        this.forceUpdate();
    }
    // Planned vs actual session time per day type (planned: the week's audit seconds for that day;
    // actual: first completed set to finish). Last 4 of each; needs 2+ to show.
    timeVals(workouts){
        const plan=this.screen.view?.plan,weeks=new Map((plan?.weeks??[]).map(w=>[w.id,w]));
        const by=new Map();
        for(const w of workouts){if(w.planId!==plan?.id||!w.weekId)continue;
            const wk=weeks.get(w.weekId),ses=wk?.sessions?.find(x=>x.dayId===w.dayId),planned=wk?.audit?.days?.find(d=>d.dayId===w.dayId)?.seconds;
            const first=Math.min(...w.rows.map(r=>r.completedAt).filter(Number.isFinite));
            if(!ses||!Number.isFinite(planned)||!Number.isFinite(first)||!Number.isFinite(w.finishedAt))continue;
            // Engine's clock duration (includes setup) when complete; else first set → finish.
            const dur=w.recapEvidence?.duration;const act=dur?.incomplete===false&&Number.isFinite(dur.durationMs)?dur.durationMs/1000:(w.finishedAt-first)/1000;if(act<60)continue;
            const k=sessionTitle(ses),l=by.get(k)??[];if(l.length<4)l.push({planned,act});by.set(k,l);}
        const rows=[...by.entries()].filter(([,l])=>l.length>=2).map(([d,l])=>{const p=Math.round(l.reduce((a,x)=>a+x.planned,0)/l.length/60),a=Math.round(l.reduce((s2,x)=>s2+x.act,0)/l.length/60),diff=a-p;
            return {d,v:p+' → '+a+' min',diff:(diff>0?'+':diff<0?'−':'±')+Math.abs(diff),fg:diff>=10?'var(--err)':'var(--osv)',over:diff};});
        const worst=rows.slice().sort((x,y)=>y.over-x.over)[0];
        return {timeOn:rows.length>0,timeRows:rows,
            timeNote:'Average of your last 4 of each, start to finish.'+(worst&&worst.over>=10?' '+worst.d+' runs about '+worst.over+' min long; on a busy day pick a shorter session in the start review.':'')};
    }
    renderVals(){
        const st=this.state,{hist,perf,str,prof}=this.d,s=this.screen;
        const tab=st.tab,ov=tab==='ov';
        const workouts=hist?.workouts??[];
        // 1,000 lb club
        const sum=rows=>rows?.filter(r=>r.has).reduce((t,r)=>t+r.val,0)??0;
        const lifted=sum(str?.lifted?.rows),est=sum(str?.estimated?.rows),missing=(str?.lifted?.rows??[]).filter(r=>!r.has).map(r=>r.label);
        const stdOk=str?.standards?.status&&!/unresolved/.test(str.standards.status);
        // Recent PRs: verified improvements grouped by exercise + workout
        const imp=perf?.overview?.recentImprovements??[];
        const groups=new Map();
        for(const m of imp){const k=m.scope+'|'+m.workoutId;if(!groups.has(k))groups.set(k,{ex:scopeEx(m.scope),at:m.completedAt,ms:[]});groups.get(k).ms.push(m);}
        const prs=[...groups.values()].sort((a,b)=>b.at-a.at).slice(0,3).map(g=>({n:exerciseName(s,g.ex),when:WD(g.at),
            tags:g.ms.sort((a,b)=>(b.metric==='estimated1RM')-(a.metric==='estimated1RM')).slice(0,3).map(m=>{const unit=recapRecordScope(m.scope)?.unit;return metricTag(m)+(unit&&(['estimated1RM','heaviestLoad','totalLoadVolume','highestSetVolume'].includes(m.metric)||m.metric.startsWith('loadAtReps:')||m.metric.startsWith('repsAtLoad:'))?' '+unit:'');})}));
        // Recorded estimates must never join different physical setups or
        // units. Do not infer bodyweight/band resistance or custom load semantics.
        const catalog=new Map(EXERCISES.map(e=>[e.id,e]));
        const series=recordedScopeTrends(workouts,id=>{const e=catalog.get(id);
            return !!e&&e.flags?.bodyweight===false&&Array.isArray(e.equipment)&&e.equipment.length>0&&!e.equipment.includes('bands');});
        const line=vals=>{const lo=Math.min(...vals),hi=Math.max(...vals),span=hi-lo||1;return vals.map((v,i)=>(2+i*68/Math.max(1,vals.length-1)).toFixed(1)+','+(25-(v-lo)/span*22).toFixed(1)).join(' ');};
        const look={up:['var(--pc)','var(--opc)','var(--p)'],flat:['var(--tc)','var(--otc)','var(--gold, #7A5A12)'],mixed:['var(--schh)','var(--osv)','var(--osv)']};
        const trends=series.filter(x=>x.points.length>=2).slice(0,4).map((x,i)=>{
            const v=x.points.map(p=>p.value),d=v.at(-1)-v[0],k=d>0.5?'up':Math.abs(d)<=0.5?'flat':'mixed';
            const labels=perf?.scopes?.find(y=>y.id===x.scope)?.equipmentLabels;
            const scopeLabel=[labels?.gymLabel??x.gymId,labels?.equipmentLabel??x.equipmentInstanceId,
                labels?.attachmentLabel??(x.attachmentId==='none'?null:x.attachmentId)].filter(Boolean).join(' · ');
            return {n:exerciseName(s,x.exerciseId)+' · '+scopeLabel,e:num(Math.round(v.at(-1)))+' '+x.unit,pts:line(v),
                s:k==='up'?'Estimate up':k==='flat'?'Estimate steady':'Estimate down',
                scope:x.scope,bg:look[k][0],fg:look[k][1],c:look[k][2],line:i?'1px solid var(--schh)':'0'};});
        // Volume: working sets per week (actual) vs planned
        const plan=s.view?.plan,entries=plan?.calendar?.entries??[];
        const byWeek=new Map();for(const w of workouts){const k=monday(w.finishedAt);byWeek.set(k,(byWeek.get(k)??0)+w.rows.filter(r=>r.kind==='working'&&r.status==='performed').length);}
        const weekKeys=[...byWeek.keys()].sort((a,b)=>a-b).slice(-8);
        const plannedSets=plan?.weeks?.[0]?.sessions?.reduce((t,x)=>t+x.exercises.reduce((n,e)=>n+e.sets,0),0)??0;
        const mx=Math.max(1,plannedSets,...weekKeys.map(k=>byWeek.get(k)))*1.1;
        const weeksV=weekKeys.map((k,i)=>{const v=byWeek.get(k);return {v,l:new Date(k).toLocaleDateString('en-US',{month:'short',day:'numeric'}),h:(v/mx*72).toFixed(1)+'%',
            ph:plannedSets?(plannedSets/v*100).toFixed(1)+'%':'0%',c:i===weekKeys.length-1?'var(--p)':'var(--pc)'};});
        const thisWeek=monday(Date.now()),direct=new Map(),credit=new Map();
        for(const w of workouts.filter(w=>w.finishedAt>=thisWeek))for(const r of w.rows)if(r.kind==='working'&&r.status==='performed'){
            for(const [m,c] of Object.entries(EXERCISES.find(e=>e.id===r.identity.exerciseId)?.muscles??{})){
                if(c.role==='primary')direct.set(m,(direct.get(m)??0)+1);else credit.set(m,(credit.get(m)??0)+(c.credit??0.5));}}
        const mus=[...new Set([...direct.keys(),...credit.keys()])].map(m=>[m,direct.get(m)??0,credit.get(m)??0]).sort((a,b)=>(b[1]+b[2])-(a[1]+a[2])).slice(0,8);
        const vmx=Math.max(8,...mus.map(m=>m[1]+m[2]))*1.1;
        const words=x=>x.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
        // Body
        const weights=(prof?.profile?.weights??[]).slice().sort((a,b)=>a.at-b.at);
        const unit=prof?.displayUnit??'lb';
        const bw=weights.at(-1),bw0=weights[0];
        const bwPts=weights.length>1?(()=>{const v=weights.map(x=>x.value),lo=Math.min(...v),hi=Math.max(...v),span=hi-lo||1;return v.map((x,i)=>(4+i*315/(v.length-1)).toFixed(0)+','+(64-(x-lo)/span*58).toFixed(1)).join(' ');})():'';
        const meas=(prof?.measurements??[]).slice(0,6).map((m,i)=>({n:words(m.kind??m.label??'Measurement'),v:num(m.value)+' '+(m.unit??st.len),dl:'—',dc:'var(--osv)',line:i?'1px solid var(--schh)':'0'}));
        return {
            tabs:[['ov','Overview'],['vol','Volume'],['body','Body'],['hi','History']].map(([k,t])=>({t,on:tab===k?'true':'false',bg:tab===k?'var(--s)':'transparent',pick:()=>this.setState({tab:k})})),
            ov,volTab:tab==='vol',body:tab==='body',hi:tab==='hi',
            ...this.timeVals(workouts),
            clubPct:Math.round(Math.min(1,lifted/1000)*100)+'%',clubDash:(Math.min(1,lifted/1000)*251.3).toFixed(1)+' 252',clubAria:Math.round(lifted)+' of 1000 pounds, actual',
            clubV:lifted?num(Math.round(lifted))+' lb':'—',clubSub1:missing.length?'Log '+missing.join(', ').toLowerCase()+' to complete your total':'Squat + bench + deadlift, heaviest logged',
            clubSub2:est?'Estimated from e1RM:':'',clubEst:est?num(Math.round(est))+' lb':'',
            scoreV:stdOk?String(str.standards.score??'—'):'—',scoreT:stdOk?'Strength Score':'Strength Score',
            scoreD:stdOk?(str.standards.summary??''):'Add bodyweight, sex and age in You to see standards',
            prSub:imp.length?'Recent · '+imp.length:'None yet',prs,trends,
            weeksV,vol:mus.map(([m,d,c])=>({m:words(m),d:(d/vmx*100).toFixed(1)+'%',c:(c/vmx*100).toFixed(1)+'%',t:Math.round(d+c)})),
            bwV:bw?num(bw.value)+' '+unit:'No entries',bwD:bw&&bw0&&bw!==bw0?((bw.value-bw0.value>=0?'+':'−')+num(Math.abs(bw.value-bw0.value))+' since '+new Date(bw0.at).toLocaleDateString('en-US',{month:'short',day:'numeric'})):'',bwPts,
            lenU:['in','cm'].map(t=>({t,on:st.len===t?'true':'false',bg:st.len===t?'var(--s)':'transparent',pick:()=>this.setState({len:t})})),meas,
            hist:workouts.slice(0,20).map(w=>{const ses=plan?.weeks?.find(x=>x.id===w.weekId)?.sessions?.find(x=>x.dayId===w.dayId);
                const lifts=new Set(w.rows.map(r=>r.identity.slotId)).size,sets=w.rows.filter(r=>r.kind==='working'&&r.status==='performed').length;
                const prs=w.recapEvidence?.records?.groups?.length??0,dur=w.recapEvidence?.duration?.durationMs;
                return {wd:WD(w.finishedAt),d:new Date(w.finishedAt).getDate(),n:ses?sessionTitle(ses):'Workout',
                    s:lifts+' lifts · '+sets+' sets'+(dur>=60000?' · '+Math.round(dur/60000)+' min':''),pr:prs?prs+(prs===1?' PR':' PRs'):'',href:'Session.dc.html?workoutId='+encodeURIComponent(w.workoutId)};}),
            deadOn:!!st.deadMsg,deadMsg:st.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),
            dead0:()=>this.ctx.go('Body')
        };
    }
}
