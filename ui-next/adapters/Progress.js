// Progress — boards Progress / ProgressTablet.
// Overview: readStrengthDashboard (1,000 lb club, standards) and
// readPerformanceDashboard.overview.recentImprovements (verified records).
// Lift trends and History: readHistory (replayed finished workouts).
// Volume: weekly working sets from history vs the plan's sets; muscle sets
// from catalog credit. Body: readProfileDashboard (weights, measurements);
// logging a bodyweight uses reviewProfileChange → acceptProfileChange.
import {Adapter} from '../board.js';
import {strengthClubValues} from '../models/strength-values.mjs';
import {recordedScopeTrends,civilMonday,readCompleteScopedHistory} from '../models/discovery-trends.mjs';
import {weeklyVolume,volumeWindow} from '../models/weekly-volume.mjs';
import {recapRecordScope} from '../models/recap-volume.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';

const num=n=>Number.isInteger(n)?n.toLocaleString('en-US'):Number(n.toFixed(1)).toLocaleString('en-US');
const WD=t=>new Date(t).toLocaleDateString('en-US',{weekday:'short'});
const METRIC={estimated1RM:v=>'e1RM '+num(v/100),heaviestLoad:v=>'Heaviest '+num(v/100),totalLoadVolume:v=>'Session workload '+num(Math.round(v/100)),
    highestSetVolume:v=>'Set workload '+num(Math.round(v/100)),totalReps:v=>v+' total reps',workingSets:v=>v+' working sets'};
const metricTag=m=>METRIC[m.metric]?.(m.value)??m.metric.replace(/^repsAtLoad:(\d+)/,(_,l)=>'Reps at '+num(l/100)+': '+m.value).replace(/^loadAtReps:(\d+)/,(_,r)=>num(m.value/100)+' × '+r);
const scopeEx=s=>{try{return JSON.parse(s)[0];}catch{return null;}};
const monday=civilMonday;

export class ProgressAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={tab:ctx.params?.tab??'ov',len:'in'};this.d={};}
    mount(){void this.load();}
    unmount(){this.loadGeneration=(this.loadGeneration??0)+1;}
    async load(){
        const generation=this.loadGeneration=(this.loadGeneration??0)+1;
        const current=()=>generation===this.loadGeneration;
        const [hist,perf,str,prof,volume]=await Promise.all([
            this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50})),
            this.fetch(rev=>this.session.readPerformanceDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readStrengthDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev})),
            this.fetch(async(rev,screen)=>{
                const now=new Date(),localToday=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
                const today=screen.view?.calendar?.today??localToday;
                const window=volumeWindow(today);
                if(!window)return {status:'weekly_volume_unavailable',reason:'INVALID_VOLUME_WINDOW'};
                const history=await readCompleteScopedHistory((offset,limit)=>this.session.readHistory({workspaceRevision:rev,offset,limit,filter:{from:window.from,to:window.to}}),{isCurrent:current,workspaceRevision:rev,filter:{from:window.from,to:window.to}});
                if(history.status!=='training_history_ready')return history;
                return {...weeklyVolume({today,plan:screen.view?.plan??null,history}),workspaceRevision:rev,today,workouts:history.workouts};
            })]);
        if(!current())return;
        this.d={hist:hist?.status==='training_history_ready'?hist:null,perf:perf?.status==='performance_dashboard_ready'?perf:null,
            str:str?.status==='strength_dashboard_ready'?str:null,prof:prof?.status==='profile_dashboard_ready'?prof:null,volume:volume?.status==='weekly_volume_ready'?volume:null};
        this.forceUpdate();
    }
    // Planned vs actual session time per day type (planned: the week's audit seconds for that day;
    // actual: complete measured engine duration). Last 4 of each; needs 2+ to show.
    timeVals(workouts){
        const plan=this.screen.view?.plan,weeks=new Map((plan?.weeks??[]).map(w=>[w.id,w]));
        const by=new Map();
        for(const w of workouts){if(w.planId!==plan?.id||!w.weekId)continue;
            const wk=weeks.get(w.weekId),ses=wk?.sessions?.find(x=>x.dayId===w.dayId),planned=wk?.audit?.days?.find(d=>d.dayId===w.dayId)?.seconds;
            if(!ses||!Number.isFinite(planned))continue;
            // The duration authority excludes unknown clock intervals. Never
            // substitute wall time or first-set-to-finish for full duration.
            const dur=w.recapEvidence?.duration;
            if(dur?.incomplete!==false||!Number.isFinite(dur.durationMs)||dur.durationMs<60000)continue;
            const act=dur.durationMs/1000;
            const k=sessionTitle(ses),l=by.get(k)??[];if(l.length<4)l.push({planned,act});by.set(k,l);}
        const rows=[...by.entries()].filter(([,l])=>l.length>=2).map(([d,l])=>{const p=Math.round(l.reduce((a,x)=>a+x.planned,0)/l.length/60),a=Math.round(l.reduce((s2,x)=>s2+x.act,0)/l.length/60),diff=a-p;
            return {d,v:p+' → '+a+' min',diff:(diff>0?'+':diff<0?'−':'±')+Math.abs(diff),fg:diff>=10?'var(--err)':'var(--osv)',over:diff};});
        const worst=rows.slice().sort((x,y)=>y.over-x.over)[0];
        return {timeOn:rows.length>0,timeRows:rows,
            timeNote:'Average of up to 4 sessions with complete measured duration.'+(worst&&worst.over>=10?' '+worst.d+' runs about '+worst.over+' min long; on a busy day pick a shorter session in the start review.':'')};
    }
    renderVals(){
        const st=this.state,{hist,perf,str,prof}=this.d,s=this.screen;
        const tab=st.tab,ov=tab==='ov';
        const workouts=hist?.workouts??[];
        // 1,000 lb club
        const actualClub=strengthClubValues(str?.lifted),estimatedClub=strengthClubValues(str?.estimated,'estimated');
        const lifted=actualClub.total,est=estimatedClub.total,missing=(str?.lifted?.rows??[]).filter(r=>!r.has).map(r=>r.label);
        const stdOk=str?.standards?.status&&!/unresolved/.test(str.standards.status);
        // Recent PRs: verified improvements grouped by exercise + workout
        const imp=perf?.overview?.recentImprovements??[];
        const groups=new Map();
        for(const m of imp){const k=m.scope+'|'+m.workoutId;if(!groups.has(k))groups.set(k,{ex:scopeEx(m.scope),at:m.completedAt,ms:[]});groups.get(k).ms.push(m);}
        // PR Vault (Android layout): every verified improvement group, newest
        // first, filtered by the kind of record that leads it.
        const kind=m=>m.metric==='estimated1RM'?'e1rm':m.metric==='heaviestLoad'||m.metric.startsWith('loadAtReps:')?'weight':
            m.metric==='totalReps'||m.metric.startsWith('repsAtLoad:')?'reps':'volume';
        const lead=g=>g.ms.slice().sort((a,b)=>(b.metric==='estimated1RM')-(a.metric==='estimated1RM'))[0];
        const tagOf=m=>{const unit=recapRecordScope(m.scope)?.unit;return metricTag(m)+(unit&&(['estimated1RM','heaviestLoad','totalLoadVolume','highestSetVolume'].includes(m.metric)||m.metric.startsWith('loadAtReps:')||m.metric.startsWith('repsAtLoad:'))?' '+unit:'');};
        const prf=st.prf??'all',allGroups=[...groups.values()].sort((a,b)=>b.at-a.at);
        const vault=allGroups.filter(g=>prf==='all'||kind(lead(g))===prf).slice(0,10).map(g=>{const m=lead(g),rest=g.ms.filter(x=>x!==m);
            return {n:exerciseName(s,g.ex),when:new Date(g.at).toLocaleDateString('en-US',{month:'short',day:'numeric'}),k:kind(m),head:tagOf(m),
                detail:rest.slice(0,2).map(tagOf).join(' · '),go:()=>g.ex&&this.ctx.go('LiftDetail',{exerciseId:g.ex})};});
        const prChips=[['all','All'],['e1rm','e1RM'],['weight','Weight'],['reps','Reps'],['volume','Volume']]
            .map(([k,t])=>({k,t,on:prf===k,pick:()=>this.setState({prf:k})}));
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
                id:x.exerciseId,k,scope:x.scope,bg:look[k][0],fg:look[k][1],c:look[k][2],line:i?'1px solid var(--schh)':'0'};});
        // Exact date-window history is independent of the recent 50 rows.
        // The chart compares the selected program to its own current dated
        // schedule, or shows all logged sets when there is no selected plan.
        const plan=s.view?.plan,volume=this.d.volume?.workspaceRevision===s.workspaceRevision&&this.d.volume.planId===(plan?.id??null)?this.d.volume:null;
        const dose=volume?.rows??[],mx=Math.max(1,...dose.flatMap(w=>[w.actual,w.planned??0]))*1.1;
        const weeksV=dose.map((w,i)=>({v:w.actual,l:new Date(w.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}),
            h:(w.actual/mx*72).toFixed(1)+'%',ph:(Math.max(0,w.planned??0)/mx*0.72*(this.ctx.wide?140:120)).toFixed(2)+'px',
            phFull:(Math.max(0,w.planned??0)/mx*0.72*220).toFixed(2)+'px',
            plannedKnown:w.planned!==null,planned:w.planned,extraActual:w.extraActual,skippedPlanned:w.skippedPlanned,
            c:i===dose.length-1?'var(--p)':'var(--pc)'}));
        const volumeScope=volume?.scope==='selected_program'?'Selected program · logged vs dated plan':'All logged sets';
        const extra=dose.reduce((n,w)=>n+w.extraActual,0);
        const volumeNote=volume?(dose.some(w=>w.planned!==null)?'Line = dated plan. Skipped sessions retain planned dose.':'No dated target available; logged sets only.')+(extra?' '+extra+' extra sets outside the selected program.':''):'Weekly history unavailable.';
        const thisWeek=volume?.rows.at(-1)?.date,direct=new Map(),credit=new Map();
        for(const w of (volume?.workouts??[]).filter(w=>thisWeek&&w.completedDate>=thisWeek))for(const r of w.rows)if(r.kind==='working'&&r.status==='performed'){
            for(const [m,c] of Object.entries(EXERCISES.find(e=>e.id===r.identity.exerciseId)?.muscles??{})){
                if(c.role==='primary')direct.set(m,(direct.get(m)??0)+1);else credit.set(m,(credit.get(m)??0)+(c.credit??0.5));}}
        const mus=[...new Set([...direct.keys(),...credit.keys()])].map(m=>[m,direct.get(m)??0,credit.get(m)??0]).sort((a,b)=>(b[1]+b[2])-(a[1]+a[2])).slice(0,8);
        const vmx=Math.max(8,...mus.map(m=>m[1]+m[2]))*1.1;
        const words=x=>x.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
        // Body
        // Weigh-ins are {observedAt, mass:{value, unit}}; show them in the display unit.
        const unit=prof?.displayUnit??'lb';
        const weights=(prof?.profile?.weights??[]).filter(w=>Number.isFinite(w?.mass?.value)&&Number.isFinite(w?.observedAt))
            .map(w=>({at:w.observedAt,value:w.mass.unit===unit?w.mass.value:Math.round(w.mass.value*(unit==='kg'?0.45359237:1/0.45359237)*10)/10}))
            .sort((a,b)=>a.at-b.at);
        const bw=weights.at(-1),bw0=weights[0];
        const bwPts=weights.length>1?(()=>{const v=weights.map(x=>x.value),lo=Math.min(...v),hi=Math.max(...v),span=hi-lo||1;return v.map((x,i)=>(4+i*315/(v.length-1)).toFixed(0)+','+(64-(x-lo)/span*58).toFixed(1)).join(' ');})():'';
        const meas=(prof?.measurements??[]).slice(0,6).map((m,i)=>({n:words(m.kind??m.label??'Measurement'),v:num(m.value)+' '+(m.unit??st.len),dl:'—',dc:'var(--osv)',line:i?'1px solid var(--schh)':'0'}));
        const layout={vault,prChips,vaultCount:allGroups.length,tab,setTab:k=>this.setState({tab:k}),
            standards:()=>this.ctx.go('StrengthStandards'),logWeight:()=>this.ctx.go('Body'),
            lift:id=>()=>this.ctx.go('LiftDetail',{exerciseId:id}),
            weighIns:weights.slice(-6).reverse().map(x=>({v:num(x.value)+' '+unit,d:new Date(x.at).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})})),
            bwAvg:(()=>{const cut=(weights.at(-1)?.at??0)-7*86400000,w=weights.filter(x=>x.at>cut);return w.length?num(Math.round(w.reduce((a,x)=>a+x.value,0)/w.length*10)/10)+' '+unit:'';})(),
            scoreN:stdOk&&Number.isFinite(str.standards.overall)?Math.round(str.standards.overall):null,scoreTier:stdOk?str.standards.overallLevel??'':''};
        return {
            layout,
            tabs:[['ov','Overview'],['vol','Volume'],['body','Body'],['hi','History']].map(([k,t])=>({t,on:tab===k?'true':'false',bg:tab===k?'var(--s)':'transparent',pick:()=>this.setState({tab:k})})),
            ov,volTab:tab==='vol',body:tab==='body',hi:tab==='hi',
            ...this.timeVals(workouts),
            clubPct:Math.round(actualClub.thousandPct)+'%',clubDash:(actualClub.thousandPct/100*251.3).toFixed(1)+' 252',clubAria:Math.round(actualClub.totalLb)+' of 1000 pounds, actual',
            clubV:actualClub.hasAny?num(Math.round(lifted))+' '+actualClub.unit:'—',clubSub1:missing.length?'Log '+missing.join(', ').toLowerCase()+' to complete your total':'Squat + bench + deadlift, heaviest logged',
            clubSub2:est?'Estimated from e1RM:':'',clubEst:estimatedClub.hasAny?num(Math.round(est))+' '+estimatedClub.unit:'',
            scoreV:stdOk?String(str.standards.score??'—'):'—',scoreT:stdOk?'Strength Score':'Strength Score',
            scoreD:stdOk?(str.standards.summary??''):'Add bodyweight, sex and age in You to see standards',
            prSub:imp.length?'Recent · '+imp.length:'None yet',prs,trends,
            weeksV,volumeScope,volumeNote,volumeEvidence:volume?{scope:volume.scope,rows:volume.rows,window:volume.window}:null,vol:mus.map(([m,d,c])=>({m:words(m),d:(d/vmx*100).toFixed(1)+'%',c:(c/vmx*100).toFixed(1)+'%',t:Math.round(d+c)})),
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
