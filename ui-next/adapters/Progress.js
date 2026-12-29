// Progress — boards Progress / ProgressTablet.
// Overview: readStrengthDashboard (1,000 lb club, standards) and
// readPerformanceDashboard.overview.recentImprovements (verified records).
// Lift trends and History: readHistory (replayed finished workouts).
// Volume: the muscle map (readMuscleMap) and weekly working sets from history
// vs the plan's sets. Body: readProfileDashboard (weights, measurements);
// logging a bodyweight uses reviewProfileChange → acceptProfileChange.
import {createElement as h} from 'react';
import {ShareCardSheet} from '../screens/share-card.js';
import {consistencyModel} from '../models/consistency.mjs';
import {Adapter} from '../board.js';
import {strengthClubValues} from '../models/strength-values.mjs';
import {recordedScopeTrends,civilMonday} from '../models/discovery-trends.mjs';
import {readWeeklyVolume} from '../../rewrite-engine/weekly-volume.mjs';
import {readMuscleMap} from '../../rewrite-engine/muscle-map-view.mjs';
import {readPlanWeeks} from '../../rewrite-engine/plan-weeks.mjs';
import {catalogOf} from '../../rewrite-engine/own-lifts-host.mjs';
import {startingPoints} from '../../rewrite-engine/starting-points.mjs';
import {strengthView,readStrengthSelected} from '../../rewrite-engine/strength-view.mjs';
import {standardsCard} from '../models/strength-card.mjs';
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
    constructor(ctx){super(ctx);this.state={tab:ctx.params?.tab??'ov',len:'in'};this.d={};this.loading=true;}
    mount(){void this.load();}
    overlay(){const c=this.state.shareStd;return c?h(ShareCardSheet,{card:c,onClose:()=>this.setState({shareStd:null})}):null;}
    unmount(){this.loadGeneration=(this.loadGeneration??0)+1;}
    async load(){
        const generation=this.loadGeneration=(this.loadGeneration??0)+1;
        const current=()=>generation===this.loadGeneration;
        const now=new Date(),localToday=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
        const [hist,perf,str,prof,volume,map,pw,sv]=await Promise.all([
            this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50})),
            this.fetch(rev=>this.session.readPerformanceDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readStrengthDashboard({workspaceRevision:rev})),
            this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev})),
            this.fetch(async(rev,screen)=>{
                return readWeeklyVolume(this.session,{workspaceRevision:rev,screen,today:screen.view?.calendar?.today??localToday,isCurrent:current});
            }),
            this.fetch(async(rev,screen)=>readMuscleMap(this.session,{workspaceRevision:rev,screen,today:screen.view?.calendar?.today??localToday,isCurrent:current})),
            // The program's weeks, planned and done, as Android's chart draws them.
            this.fetch(async(rev,screen)=>screen.view?.plan?readPlanWeeks(this.session,screen,await catalogOf(this.session,screen)):null),
            // Strength standards and score over time, as Android reads them (shared strength-view.mjs).
            this.fetch(async rev=>{const profile=(await this.session.readProfileDashboard({workspaceRevision:rev}))?.profile;
                const unit=profile?.settings?.unit==='kg'?'kg':'lb';
                return strengthView(await readStrengthSelected(extra=>this.session.readStrengthDashboard({workspaceRevision:rev,displayUnit:unit,...extra})),profile);})]);
        if(!current())return;
        this.d={hist:hist?.status==='training_history_ready'?hist:null,perf:perf?.status==='performance_dashboard_ready'?perf:null,
            str:str?.status==='strength_dashboard_ready'?str:null,prof:prof?.status==='profile_dashboard_ready'?prof:null,volume:volume?.status==='weekly_volume_ready'?volume:null,map,pw:pw?.status==='plan_weeks_ready'&&pw.weeks.length?pw:null};
        this.d.sv=sv?.status==='strength_ready'?sv:null;
        this.loading=false;this.forceUpdate();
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
        // From the first week with anything logged or planned, never seven empty weeks first.
        const rows0=volume?.rows??[],first=rows0.findIndex(w=>w.actual>0||w.planned>0||w.extraActual>0);
        const dose=first<0?rows0.slice(-1):rows0.slice(first),mx=Math.max(1,...dose.flatMap(w=>[w.actual,w.planned??0]))*1.1;
        const weeksV=dose.map((w,i)=>({v:w.actual,l:new Date(w.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}),
            h:(w.actual/mx*72).toFixed(1)+'%',ph:(Math.max(0,w.planned??0)/mx*0.72*(this.ctx.wide?140:120)).toFixed(2)+'px',
            phFull:(Math.max(0,w.planned??0)/mx*0.72*220).toFixed(2)+'px',
            plannedKnown:w.planned!==null,planned:w.planned,extraActual:w.extraActual,skippedPlanned:w.skippedPlanned,
            c:i===dose.length-1?'var(--p)':'var(--pc)'}));
        const volumeScope=volume?.scope==='selected_program'?'Selected program · logged vs dated plan':'All logged sets';
        const extra=dose.reduce((n,w)=>n+w.extraActual,0);
        const volumeNote=volume?(dose.some(w=>w.planned!==null)?'Line = dated plan. Skipped sessions retain planned dose.':'No dated target available; logged sets only.')+(extra?' '+extra+' extra sets outside the selected program.':''):'Weekly history unavailable.';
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
        // The program's weeks: sets planned and done, the week under way picked.
        const pw=this.d.pw?.planId===(plan?.id??null)?this.d.pw:null,cur=pw?Math.max(0,pw.weeks.findIndex(w=>w.current)):0;
        const pick=Math.min(Math.max(0,st.pwPick??cur),Math.max(0,(pw?.weeks.length??1)-1));
        const pwMax=pw?Math.max(1,...pw.weeks.map(w=>Math.max(w.planned,w.done))):1;
        const progWeeks=pw?{max:pwMax,current:cur,pick,weeks:pw.weeks.map((w,i)=>({l:'W'+w.week,phase:w.phase,planned:w.planned,done:w.done,on:i===pick,future:i>cur,
                pick:()=>this.setState({pwPick:i}),ph:(w.planned/pwMax*100).toFixed(1)+'%',dh:(w.done/pwMax*100).toFixed(1)+'%',
                c:i>cur?'var(--schh)':w.done>=w.planned&&w.planned>0?'var(--suc)':i===cur?'var(--p)':'var(--amb)'})),
            badge:(()=>{const w=pw.weeks[pick];if(pick>cur)return ['planned','var(--sch)','var(--osv)'];const d=w.done-w.planned;
                // The week under way isn't short of its plan until it ends (build 1183, as Android).
                if(pick===cur&&d<0)return ['so far','var(--sch)','var(--osv)'];
                return [d===0?'on plan':d>0?'+'+d+' vs plan':d+' vs plan',d>=0?'var(--sucC)':'var(--ambC)',d>=0?'var(--oSucC)':'var(--oAmbC)'];})()}:null;
        // First logged sets of lifts with no record yet: where each one starts.
        const recorded=new Set([...groups.values()].map(g=>g.ex).filter(Boolean));
        const starts=(hist?.hasMore===false?startingPoints(workouts,{recorded}):[]).map(x=>({n:exerciseName(s,x.exerciseId),head:x.head,detail:x.detail,
            when:x.at?new Date(x.at).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'',go:()=>this.ctx.go('LiftDetail',{exerciseId:x.exerciseId})}));
        const layout={progWeeks,starts,muscle:{map:this.d.map,mode:st.mapMode,setMode:k=>this.setState({mapMode:k}),open:st.muscle??null,onOpen:k=>this.setState({muscle:k}),
                onLift:id=>this.ctx.go('LiftDetail',{exerciseId:id})},
            vault,prChips,vaultCount:allGroups.length,tab,setTab:k=>this.setState({tab:k}),
            standards:()=>this.ctx.go('StrengthStandards'),logWeight:()=>this.ctx.go('Body'),allHistory:()=>this.ctx.go('HistoryList'),
            lift:id=>()=>this.ctx.go('LiftDetail',{exerciseId:id}),
            weighIns:weights.slice(-6).reverse().map(x=>({v:num(x.value)+' '+unit,d:new Date(x.at).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})})),
            bwAvg:(()=>{const cut=(weights.at(-1)?.at??0)-7*86400000,w=weights.filter(x=>x.at>cut);return w.length?num(Math.round(w.reduce((a,x)=>a+x.value,0)/w.length*10)/10)+' '+unit:'';})(),
            scoreN:stdOk&&Number.isFinite(str.standards.overall)?Math.round(str.standards.overall):null,scoreTier:stdOk?str.standards.overallLevel??'':'',
            // The club card shows once a squat, bench or deadlift is logged, and the score row once
            // standards exist; your details are asked for only in You (Haiden's audit, Dec 29).
            clubAny:!!(actualClub.hasAny||estimatedClub.hasAny),scoreOk:false,showStarts:!!st.allStarts,moreStarts:()=>this.setState({allStarts:!st.allStarts}),
            stand:standardsCard(this.d.sv,()=>this.ctx.go('StrengthStandards'),()=>this.ctx.go('StrengthStandards'),()=>{const c=standardsCard(this.d.sv);if(c)this.setState({shareStd:{kicker:'Pursuit Iron · Strength standards',
                title:c.level?c.level+' · '+c.score+'/100':'Strength standards',line:c.who??'',weighedLine:'',rows:c.lifts.map(x=>({name:x.n,value:x.level+(x.ratio?' · '+x.ratio:'')}))}});})};
        return {
            layout,loading:this.loading,
            tabs:[['ov','Overview'],['vol','Volume'],['body','Body'],['hi','History']].map(([k,t])=>({t,on:tab===k?'true':'false',bg:tab===k?'var(--s)':'transparent',pick:()=>this.setState({tab:k})})),
            ov,volTab:tab==='vol',body:tab==='body',hi:tab==='hi',
            ...this.timeVals(workouts),
            clubPct:Math.round(actualClub.thousandPct)+'%',clubDash:(actualClub.thousandPct/100*251.3).toFixed(1)+' 252',clubAria:Math.round(actualClub.totalLb)+' of 1000 pounds, actual',
            clubV:actualClub.hasAny?num(Math.round(lifted))+' '+actualClub.unit:'—',clubSub1:missing.length?'Log '+missing.join(', ').toLowerCase()+' to complete your total':'Squat + bench + deadlift, heaviest logged',
            clubSub2:est?'Estimated from e1RM:':'',clubEst:estimatedClub.hasAny?num(Math.round(est))+' '+estimatedClub.unit:'',
            scoreV:stdOk?String(str.standards.score??'—'):'—',scoreT:stdOk?'Strength Score':'Strength Score',
            scoreD:stdOk?(str.standards.summary??''):'Add bodyweight, sex and age in You to see standards',
            prSub:imp.length?'Recent · '+imp.length:'None yet',prs,trends,
            weeksV,volumeScope,volumeNote,volumeEvidence:volume?{scope:volume.scope,rows:volume.rows,window:volume.window}:null,
            bwV:bw?num(bw.value)+' '+unit:'No entries',bwD:bw&&bw0&&bw!==bw0?((bw.value-bw0.value>=0?'+':'−')+num(Math.abs(bw.value-bw0.value))+' since '+new Date(bw0.at).toLocaleDateString('en-US',{month:'short',day:'numeric'})):'',bwPts,
            lenU:['in','cm'].map(t=>({t,on:st.len===t?'true':'false',bg:st.len===t?'var(--s)':'transparent',pick:()=>this.setState({len:t})})),meas,
            consistency:consistencyModel(workouts.map(w=>w.finishedAt),Date.now()),
            hist:workouts.slice(0,20).map(w=>{const ses=plan?.weeks?.find(x=>x.id===w.weekId)?.sessions?.find(x=>x.dayId===w.dayId);
                // The lifts logged, not the lifts planned (audit, Dec 29), as Android's history counts them.
                const done=w.rows.filter(r=>r.kind==='working'&&r.status==='performed'),lifts=new Set(done.map(r=>r.identity.slotId)).size,sets=done.length;
                const prs=w.recapEvidence?.records?.groups?.length??0,dur=w.recapEvidence?.duration?.durationMs;
                return {wd:WD(w.finishedAt),d:new Date(w.finishedAt).getDate(),n:ses?sessionTitle(ses):'Workout',
                    s:lifts+(lifts===1?' lift · ':' lifts · ')+sets+(sets===1?' set':' sets')+(dur>=60000?' · '+Math.round(dur/60000)+' min':''),pr:prs?prs+(prs===1?' PR':' PRs'):'',href:'Session.dc.html?workoutId='+encodeURIComponent(w.workoutId)};}),
            deadOn:!!st.deadMsg,deadMsg:st.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),
            dead0:()=>this.ctx.go('Body')
        };
    }
}

