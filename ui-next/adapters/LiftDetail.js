// Lift detail — board LiftDetail (spec board). One exercise, one physical
// identity at a time: readPerformanceDashboard({scope}) gives the identity's
// scopes, records and e1RM evidence; per-session top load, reps at a load and
// workload come from readHistory rows with that exact identity. Different
// equipment (Smith vs barbell, another gym) is its own line, never joined.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {readCompleteScopedHistory,completeLiftStrengthEvidence} from '../models/discovery-trends.mjs';
import {exerciseName} from '../models/today.mjs';

const num=n=>Number.isInteger(n)?n.toLocaleString('en-US'):Number(n.toFixed(1)).toLocaleString('en-US');
const D=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const RANGES=[['3 months',92],['1 year',366],['All',null]];
const sameId=(a,s)=>a.exerciseId===s.exerciseId&&a.gymId===s.gymId&&a.equipmentInstanceId===s.equipmentInstanceId&&(a.attachmentId??'none')===(s.attachmentId??'none');

export class LiftDetailAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={metric:0,range:0,scope:null,toast:''};this.dash=null;this.hist=null;}
    mount(){void this.load();}
    unmount(){this.readGeneration=(this.readGeneration??0)+1;}
    async load(scope=this.state.scope){
        const generation=this.readGeneration=(this.readGeneration??0)+1;
        const ex=this.ctx.params?.exerciseId;
        const current=()=>generation===this.readGeneration&&ex===this.ctx.params?.exerciseId;
        this.dash=null;this.hist=null;this.strengthSeries=null;
        this.setState({scope,toast:''});
        const snapshot=await this.fetch(async rev=>{
            if(!current())return {status:'history_unavailable',reason:'HISTORY_READ_SUPERSEDED'};
            const all=await this.session.readPerformanceDashboard({workspaceRevision:rev});
            if(all?.status!=='performance_dashboard_ready')return all;
            const mine=(all.scopes??[]).filter(s=>s.exerciseId===ex);
            const pick=scope??mine.slice().sort((a,b)=>(b.lastVerifiedAt??0)-(a.lastVerifiedAt??0))[0]?.id??null;
            if(!current())return {status:'history_unavailable',reason:'HISTORY_READ_SUPERSEDED'};
            if(!pick)return {status:'lift_snapshot_ready',mine,pick,dash:null,workouts:[]};
            if(!mine.some(s=>s.id===pick))return {status:'history_unavailable',reason:'LIFT_SCOPE_UNAVAILABLE'};
            const dash=await this.session.readPerformanceDashboard({workspaceRevision:rev,scope:pick});
            if(dash?.status!=='performance_dashboard_ready')return dash;
            if(all.historySnapshot!==dash.historySnapshot)return {status:'history_unavailable',reason:'LIFT_STRENGTH_SOURCE_MISMATCH'};
            const hist=await readCompleteScopedHistory((offset,limit)=>this.session.readHistory({
                workspaceRevision:rev,offset,limit,filter:{exerciseId:ex,equipmentScope:pick}}),{isCurrent:current,workspaceRevision:rev,filter:{exerciseId:ex,equipmentScope:pick}});
            if(hist.status!=='training_history_ready')return hist;
            const strength=completeLiftStrengthEvidence(hist,dash,pick);
            if(strength.status!=='lift_strength_evidence_ready')return strength;
            return {status:'lift_snapshot_ready',mine,pick,dash,workouts:hist.workouts,strengthSeries:strength.points};
        });
        if(!current())return;
        if(snapshot?.status!=='lift_snapshot_ready'){
            this.setState({toast:'History unavailable · '+plainReason(snapshot?.reason??'try again')});
            return;
        }
        this.scopes=snapshot.mine;this.dash=snapshot.dash;this.hist=snapshot.workouts;this.strengthSeries=snapshot.strengthSeries??[];
        this.setState({scope:snapshot.pick});
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),scr=this.screen,ex=this.ctx.params?.exerciseId;
        const sc=this.dash?.selected,unit=sc?.unit??'lb';
        const chip=(t,on,pick)=>({t:(on?'✓ ':'')+t,on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick});
        const since=RANGES[S.range][1]?Date.now()-RANGES[S.range][1]*86400000:0;
        // Sessions with this exact identity.
        const sess=(this.hist??[]).map(w=>{const rows=w.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual&&sc&&r.actual.unit===sc.unit&&sameId(r.identity,sc));
            return rows.length?{t:w.finishedAt,rows}:null;}).filter(x=>x&&x.t>=since).sort((a,b)=>a.t-b.t);
        const loads=sess.flatMap(s=>s.rows.map(r=>r.actual.load)).filter(x=>x>0);
        // Reps-at load: the most common working load across these sessions.
        const freq={};for(const l of loads)freq[l]=(freq[l]??0)+1;
        const atLoad=Number(Object.entries(freq).sort((a,b)=>b[1]-a[1]||b[0]-a[0])[0]?.[0]??0);
        const ev=(this.strengthSeries??[]).filter(e=>e.completedAt>=since).sort((a,b)=>a.completedAt-b.completedAt);
        const series=[
            ev.map(e=>({t:e.completedAt,v:e.estimated1RM/100})),
            sess.map(s=>({t:s.t,v:Math.max(...s.rows.map(r=>r.actual.load))})),
            sess.map(s=>({t:s.t,v:Math.max(0,...s.rows.filter(r=>r.actual.load===atLoad).map(r=>r.actual.reps))})).filter(p=>p.v>0),
            sess.map(s=>({t:s.t,v:s.rows.reduce((a,r)=>a+r.actual.load*r.actual.reps,0)}))][S.metric];
        const names=['e1RM','Top load',atLoad?'Reps at '+num(atLoad):'Reps at a load','Workload'];
        const unitTxt=[unit+' e1RM',unit+' top set','reps at '+num(atLoad)+' '+unit,unit+' per session'][S.metric];
        const last=series.at(-1),first=series[0];
        const vs=series.map(p=>p.v),lo=Math.min(...vs),hi=Math.max(...vs),span=hi-lo||1;
        const pts=series.map((p,i)=>({x:series.length>1?Math.round(i*326/(series.length-1)):163,y:hi===lo?70:Math.round(127-(p.v-lo)/span*114)}));
        const R=this.dash?.records??{},rec=k=>R[k];
        const best=rec('estimated1RM'),heavy=rec('heaviestLoad');
        const other=(this.scopes??[]).length-1;
        const label=s=>[s.equipmentLabels?.gymLabel,s.equipmentLabels?.equipmentLabel].filter(Boolean).join(' · ')+' · '+s.unit;
        const enough=series.length>=3;
        return {
            st:{},stl:[],title:exerciseName(scr,ex),sub:sc?label(sc):'No logged sets yet',
            metrics:names.map((t,k)=>chip(t,k===S.metric,()=>set({metric:k}))),
            filters:[...RANGES.map(([t],k)=>chip(t,k===S.range,()=>set({range:k}))),
                ...(this.scopes??[]).map(s=>chip(label(s),s.id===S.scope,()=>void this.load(s.id)))],
            big:last?num(last.v):'—',bigSub:last?unitTxt+(first&&series.length>1?' · '+(last.v-first.v>=0?'+':'')+num(last.v-first.v)+' since '+D(first.t):''):'',
            hasChart:enough,noChart:!enough,
            noChartTxt:!sc?'Log this lift once and its history shows here.':series.length+' session'+(series.length===1?'':'s')+' so far. A trend needs 3 comparable sessions'+(S.range<2?' (try All)':'')+'.',
            pts:pts.map(p=>p.x+','+p.y).join(' '),dots:pts,chartAria:names[S.metric]+' over '+series.length+' sessions',
            from:first?D(first.t):'',to:last?D(last.t):'',
            rows:[
                ...(best?[{k:'Best estimated max',v:num(best.value/100)+' '+unit+' · '+D(best.completedAt)}]:[]),
                ...(heavy?[{k:'Heaviest',v:num(heavy.value/100)+' '+unit+' · '+D(heavy.completedAt)}]:[]),
                {k:'Sessions',v:sess.length+' with this equipment'+(other>0?' · '+other+' other equipment line'+(other===1?'':'s')+' kept separate':'')}],
            toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
}
