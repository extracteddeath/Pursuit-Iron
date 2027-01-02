// History — board HistoryList (spec board). Finished workouts from
// readHistory, newest first, 50 per page (Load older). Program / exercise
// filters are the engine's own (filter.planId / filter.exerciseId, from
// historyPlans / historyExercises); search matches exercise and program names;
// "This month" and "With PRs" narrow the loaded page. Calendar view marks
// training days of a month (from/to filter). Rows open Session.
// "Imported" shows workouts from another app's file (rewrite-engine/history-file.mjs,
// as Android lists them), labelled reference-only; they never feed coaching.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';
import {importedWorkouts} from '../../rewrite-engine/history-file.mjs';
import {plannedWorking} from '../../rewrite-engine/recap-view.mjs';

const WD=t=>new Date(t).toLocaleDateString('en-US',{weekday:'short'});
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const monday=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()-((d.getDay()+6)%7)*86400000;};

export class HistoryListAdapter extends Adapter{
    constructor(ctx){super(ctx);const n=new Date();
        this.state={view:0,q:'',plan:'',ex:'',month:false,prs:false,cal:{y:n.getFullYear(),m:n.getMonth()},day:null,toast:''};this.list=[];this.more=false;this.meta=null;}
    mount(){void this.load(true);void this.loadImports();void this.loadRemovals();}
    // Undo for a deleted workout: only while the engine still offers it (mayUndo).
    async loadRemovals(){
        if(!this.session.readFinishedWorkoutRemovals)return;
        const r=await this.fetch(rev=>this.session.readFinishedWorkoutRemovals({workspaceRevision:rev,offset:0,limit:5}));
        this.rmEntry=(r?.entries??[]).find(e=>e.mayUndo)??null;this.forceUpdate();
    }
    async undoRemoval(e){
        if(!this.state.rmConfirm){this.setState({rmConfirm:true});return;}
        const rv=await this.run(()=>this.session.reviewFinishedWorkoutRemovalUndo({workspaceRevision:this.screen.workspaceRevision,removalId:e.removalId}),{refresh:false});
        if(!rv?.approvalFingerprint){this.setState({rmConfirm:false,toast:'Can’t undo · '+plainReason(rv?.reason??'')});return;}
        const r=await this.run(()=>this.session.acceptFinishedWorkoutRemoval({fingerprint:rv.approvalFingerprint,accepted:true}));
        const ok=/undone|already_applied/.test(r?.status??'');
        this.setState({rmConfirm:false,toast:ok?'Workout restored':'Not restored · '+plainReason(r?.reason??'')});
        await this.loadRemovals();void this.load(true);
    }
    async loadImports(){
        const r=await this.fetch(()=>importedWorkouts(this.session));
        this.imports=r?.workouts??[];this.forceUpdate();
    }
    filter(){const S=this.state,f={};
        if(S.plan)f.planId=S.plan;if(S.ex)f.exerciseId=S.ex;
        if(S.view===1){const a=new Date(S.cal.y,S.cal.m,1),b=new Date(S.cal.y,S.cal.m+1,0);f.from=ymd(a);f.to=ymd(b);}
        return f;}
    async load(reset){
        const off=reset?0:this.list.length;
        const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,offset:off,limit:50,filter:this.filter()}));
        if(h?.status!=='training_history_ready'){this.setState({toast:'History unavailable · '+plainReason(h?.reason??'')});return;}
        this.list=reset?h.workouts:[...this.list,...h.workouts];this.more=!!h.hasMore;this.meta=h;this.forceUpdate();
    }
    title(w){
        const plan=this.screen.view?.plan;
        const ses=plan&&w.planId===plan.id?plan.weeks?.find(x=>x.id===w.weekId)?.sessions?.find(x=>x.dayId===w.dayId):null;
        if(ses)return sessionTitle(ses);
        if(!w.planId)return 'Quick workout';
        if(w.libraryDisposition==='deleted')return 'Deleted program'+(w.dayId?' · '+w.dayId.replace(/^d/,'Day '):'');
        const p=(this.meta?.historyPlans??[]).find(x=>x.id===w.planId||x.planId===w.planId);
        return (p?.name??p?.label??'Workout')+(w.dayId?' · '+w.dayId.replace(/^d/,'Day '):'');
    }
    renderVals(){
        const S=this.state,set=(o,reload)=>{this.setState(o);if(reload)queueMicrotask(()=>void this.load(true));},scr=this.screen;
        const chip=(t,on,pick)=>({t:(on?'✓ ':'')+t,on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick});
        const q=S.q.trim().toLowerCase(),now=new Date(),m0=new Date(now.getFullYear(),now.getMonth(),1).getTime();
        const names=w=>[this.title(w),...new Set(w.rows.map(r=>exerciseName(scr,r.identity.exerciseId)))].join(' ').toLowerCase();
        let rows=this.list.filter(w=>(!q||names(w).includes(q))&&(!S.month||w.finishedAt>=m0)&&(!S.prs||(w.recapEvidence?.records?.groups?.length??0)>0)&&
            (S.view!==1||!S.day||w.completedDate===S.day));
        const cycle=scr.sekuFit?.sessions??[];
        if(!S.plan&&!S.prs&&!S.imp&&cycle.length){
            const bounds=this.filter();
            for(const h of cycle){
                if(S.ex&&!h.exercises.includes(S.ex)||S.view===1&&(h.date<bounds.from||h.date>bounds.to||S.day&&S.day!==h.date))continue;
                const finishedAt=h.finishedAt??new Date(h.date+'T12:00:00').getTime();
                if(S.month&&finishedAt<m0)continue;
                if(q&&!['SekuFit Advanced',h.label,...h.exercises.map(id=>id==='cable-serratus-punch'?'Cable Serratus Punch':exerciseName(scr,id))].join(' ').toLowerCase().includes(q))continue;
                rows.push({finishedAt,cycle:h});
            }
            rows.sort((a,b)=>b.finishedAt-a.finishedAt);
        }
        const toRow=w=>{
            if(w.cycle)return {n:WD(w.finishedAt)+' '+new Date(w.finishedAt).getDate()+' · '+w.cycle.label,
                d:'SekuFit Advanced · Week '+w.cycle.week+' · '+w.cycle.sets+' sets',
                href:'SekuFit.dc.html?history='+w.cycle.week+'-'+w.cycle.day};
            const sets=plannedWorking(w.rows),done=sets.filter(r=>r.status==='performed').length;
            const prs=w.recapEvidence?.records?.groups?.length??0,dur=w.recapEvidence?.duration?.durationMs;
            return {n:WD(w.finishedAt)+' '+new Date(w.finishedAt).getDate()+' · '+this.title(w),
                d:(done<sets.length?done+' of '+sets.length+' sets · finished early':done+' sets')+(dur>=60000?' · '+Math.round(dur/60000)+' min':'')+(prs?' · '+prs+(prs===1?' PR':' PRs'):''),
                href:'Session.dc.html?workoutId='+encodeURIComponent(w.workoutId)};};
        // Group by week: This week, Last week, then "Week of Mon D".
        const thisMon=monday(Date.now()),groups=[];
        for(const w of rows){const mk=monday(w.finishedAt);
            const t=mk===thisMon?'This week':mk===thisMon-7*86400000?'Last week':'Week of '+new Date(mk).toLocaleDateString('en-US',{month:'short',day:'numeric'})+(new Date(mk).getFullYear()!==now.getFullYear()?', '+new Date(mk).getFullYear():'');
            let g=groups.at(-1);if(!g||g.t!==t){g={t,rows:[]};groups.push(g);}g.rows.push(toRow(w));}
        const plans=this.meta?.historyPlans??[],exs=this.meta?.historyExercises??[];
        const planName=p=>p.name??p.label??'Program';
        const imp=this.imports??[];
        const chips=[...(imp.length?[chip('Imported · '+imp.length,S.imp,()=>set({imp:!S.imp,view:0}))]:[]),
            ...plans.slice(0,4).map(p=>{const id=p.id??p.planId;return chip(planName(p),S.plan===id,()=>set({plan:S.plan===id?'':id},true));}),
            ...(S.ex?[chip(exerciseName(scr,S.ex),true,()=>set({ex:''},true))]:[]),
            ...(S.view===0?[chip('This month',S.month,()=>set({month:!S.month})),chip('With PRs',S.prs,()=>set({prs:!S.prs}))]:[])];
        // Exercise filter from search: an exact exercise name narrows on the engine.
        const hit=q.length>2?exs.map(e=>e.exerciseId??e.id??e).find(id=>exerciseName(scr,id).toLowerCase()===q):null;
        // Calendar
        const first=new Date(S.cal.y,S.cal.m,1),lead=(first.getDay()+6)%7,days=new Date(S.cal.y,S.cal.m+1,0).getDate();
        const trained=new Set(this.list.map(w=>w.completedDate));
        if(!S.plan)for(const h of cycle)if(!S.ex||h.exercises.includes(S.ex))trained.add(h.date);
        const cal=[...Array(lead)].map(()=>({t:'',aria:'',bg:'transparent',fg:'var(--os)',w:'400',pick:()=>{}})).concat([...Array(days)].map((_,k)=>{
            const d=ymd(new Date(S.cal.y,S.cal.m,k+1)),on=trained.has(d),sel=S.day===d;
            return {t:String(k+1),aria:d+(on?' · trained':''),bg:sel?'var(--p)':on?'var(--pc)':'transparent',fg:sel?'var(--op)':on?'var(--opc)':'var(--osv)',w:on?'800':'400',
                pick:()=>on&&set({day:sel?null:d})};}));
        const shift=k=>{const d=new Date(S.cal.y,S.cal.m+k,1);set({cal:{y:d.getFullYear(),m:d.getMonth()},day:null},true);};
        const base=this.meta?.allTotal??this.meta?.total,total=base==null?base:base+cycle.length;
        return {
            st:{},stl:[],sub:total!=null?total+' workout'+(total===1?'':'s'):'Loading…',
            views:['List','Calendar'].map((t,k)=>({t,on:k===S.view?'true':'false',bg:k===S.view?'var(--s)':'transparent',pick:()=>set({view:k,day:null},true)})),
            q:S.q,setQ:e=>{const v=e.target.value;this.setState({q:v});},
            chips:hit&&!S.ex?[chip('Only '+exerciseName(scr,hit),false,()=>set({ex:hit,q:''},true)),...chips]:chips,
            isCal:S.view===1,monthTxt:first.toLocaleDateString('en-US',{month:'long',year:'numeric'}),cal,prevM:()=>shift(-1),nextM:()=>shift(1),
            groups:S.imp?(()=>{const q=S.q.trim().toLowerCase(),gs=[];for(const g of imp){const names=g.lifts.map(x=>x.name);if(q&&!(g.title+' '+g.source+' '+names.join(' ')).toLowerCase().includes(q))continue;
                const t=new Date(g.date+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'});const T='Imported · '+t;let G=gs.at(-1);if(!G||G.t!==T){G={t:T,rows:[]};gs.push(G);}
                G.rows.push({n:new Date(g.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',day:'numeric'})+' · '+g.title,d:g.text+' · '+names.slice(0,3).join(', ')+(names.length>3?' +'+(names.length-3):'')+' · '+g.source+', reference only',href:'HistoryList.dc.html'});}return gs;})():S.view===1&&!S.day?[]:groups,
            empty:this.meta&&!rows.length&&(S.view===0||S.day),emptyTxt:S.view===1?'Nothing logged that day.':'Try a different word or clear filters.',
            clear:()=>set({q:'',plan:'',ex:'',month:false,prs:false,day:null},true),
            hasOlder:this.more&&S.view===0,older:()=>void this.load(false),
            rmOn:!!this.rmEntry,rmTxt:S.rmConfirm?'Put the deleted workout back?':'Workout deleted',rmLbl:S.rmConfirm?'Confirm':'Undo',rmUndo:()=>void this.undoRemoval(this.rmEntry),
            a:{},toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
}
