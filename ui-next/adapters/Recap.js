// Workout recap — board Recap. Shown after Finish (params.workoutId) or for
// the latest finished workout. Reads readHistory (rows + recapEvidence:
// duration, records, strength) and the next scheduled session. The session
// feel (Easy / Right / Hard) is saved as per-exercise fatigue feedback with
// saveWorkoutFeedback, the closest field the engine records.
import {Adapter} from '../board.js';
import {readRecapHistory} from '../models/recap-history.mjs';
import {recapVolume,recapVolumeDisplay,recapRecordScope} from '../models/recap-volume.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {sessionTitle,exerciseName,doseText,phaseTitle,METHODS,methodKey} from '../models/today.mjs';

const fmt=ms=>{const s=Math.max(0,Math.round(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?h+':'+String(m).padStart(2,'0')+':'+String(s%60).padStart(2,'0'):m+':'+String(s%60).padStart(2,'0');};
const num=n=>Number.isInteger(n)?String(n):String(Number(Number(n).toFixed(1)));
const rad=(i,n)=>n===1?'24px':i===0?'24px 24px 8px 8px':i===n-1?'8px 8px 24px 24px':'8px';
const METRIC={estimated1RM:['Estimated 1RM',v=>num(v/100)],heaviestLoad:['Heaviest load',v=>num(v/100)],totalLoadVolume:['Most volume',v=>Math.round(v/100).toLocaleString('en-US')],
    highestSetVolume:['Best set volume',v=>Math.round(v/100).toLocaleString('en-US')],totalReps:['Most reps',v=>String(v)],workingSets:['Most sets',v=>String(v)]};
const FEEL=[['Easy','had more in me','low'],['Right','as planned','moderate'],['Hard','ground it out','high']];

export class RecapAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={share:false,fmt:0,w:true,feel:null};this.hist=null;}
    mount(){void this.load();}
    async load(){
        const id=this.ctx.params?.workoutId;
        const r=await this.fetch(rev=>readRecapHistory(q=>this.session.readHistory(q),rev,id));
        if(id!==this.ctx.params?.workoutId)return;
        if(r?.status==='training_history_ready'){this.hist=r;this.err=null;}
        else{this.hist=null;this.err=r?.reason??r?.status??'unknown';}
        this.forceUpdate();
    }
    workout(){
        const id=this.ctx.params?.workoutId,w=this.hist?.selected;
        return w&&(!id||w.workoutId===id)?w:null;
    }
    renderVals(){
        // Freestyle history is valid even when no scheduled plan is selected.
        const st=this.state,w=this.workout(),v=this.screen?.view??{};
        const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});
        const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
        const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        if(!w)return {recapOver:'Workout complete',recapTitle:this.err?'History unavailable':this.hist?'No finished workouts yet':'Loading…',recapSub:this.err?String(this.err).toLowerCase().replace(/_/g,' '):'',hero:[],prs:[],prsOn:false,next:[],mus:[],feel:[],fmts:[],cardPrs:[],sw1:sw(false)};
        const plan=v.plan?.id===w.planId?v.plan:null,week=plan?.weeks?.find(x=>x.id===w.weekId),session=week?.sessions?.find(s=>s.dayId===w.dayId);
        const historicalPlan=this.hist?.historyPlans?.find(p=>p.id===w.planId);
        const title=session?sessionTitle(session):w.planName??historicalPlan?.name??(w.freestyle?'Quick workout':'Workout');
        const work=w.rows.filter(r=>r.kind==='working'),done=work.filter(r=>r.status==='performed'&&r.actual);
        const volume=recapVolumeDisplay(recapVolume(work,id=>EXERCISES.find(e=>e.id===id)));
        const groups=w.recapEvidence?.records?.available?w.recapEvidence.records.groups:[];
        const prs=groups.flatMap(g=>{const scope=recapRecordScope(g.scope);if(!scope)return [];
            const {exerciseId:id,unit}=scope;
            const m=g.metrics.find(x=>x.metric==='estimated1RM')??g.metrics.find(x=>METRIC[x.metric])??g.metrics[0];if(!m)return [];
            const [label,show]=METRIC[m.metric]??[m.metric.replace(/^repsAtLoad:(\d+)/,(_,l)=>'Most reps at '+num(l/100)+' '+unit).replace(/^loadAtReps:(\d+)/,(_,r)=>'Most load for '+r+' reps'),x=>num(m.metric.startsWith('loadAtReps:')?x/100:x)];
            const up=m.previous!=null?'+'+(show(m.value-m.previous)):'new';
            const measured=['estimated1RM','heaviestLoad','totalLoadVolume','highestSetVolume'].includes(m.metric)||m.metric.startsWith('loadAtReps:');
            return [{n:exerciseName(this.screen,id),d:label+(g.metrics.length>1?' · +'+(g.metrics.length-1)+' more':''),v:show(m.value)+(measured?' '+unit:''),up}];});
        const dur=w.recapEvidence?.duration;
        const when=new Date(w.finishedAt);
        // Next scheduled session (what this program does next time).
        const next=v.nextSession;
        const nextEx=next?.session?.exercises??[];
        // Sets this week by primary muscle: finished workouts in this ISO week; today's share darker.
        const inWeek=this.hist?.workouts??[];
        const muscleSets=new Map(),today=new Map();
        for(const x of inWeek)for(const r of x.rows)if(r.kind==='working'&&r.status==='performed'){
            for(const [m,c] of Object.entries(EXERCISES.find(e=>e.id===r.identity.exerciseId)?.muscles??{}))if(c.role==='primary'){
                muscleSets.set(m,(muscleSets.get(m)??0)+1);if(x.workoutId===w.workoutId)today.set(m,(today.get(m)??0)+1);}
        }
        const mus=[...muscleSets.entries()].sort((a,b)=>(today.get(b[0])??0)-(today.get(a[0])??0)||b[1]-a[1]).slice(0,6);
        const mx=Math.max(1,...mus.map(m=>m[1]))*1.1;
        const words=s=>s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
        const feelPick=async i=>{
            this.setState({feel:i});
            const slots=[...new Set(done.map(r=>r.identity.slotId))];
            for(const slotId of slots){
                const notes=await this.session.readWorkoutNotes?.({workspaceRevision:this.screen.workspaceRevision,workoutId:w.workoutId});
                const prev=notes?.feedback?.find(f=>f.slotId===slotId)?.event;
                const fb={...(prev?.feedback??{}),fatigue:FEEL[i][2]};
                if(prev?.feedback?.fatigue===fb.fatigue)continue;
                const r=await this.run(()=>this.session.saveWorkoutFeedback({workspaceRevision:this.screen.workspaceRevision,workoutId:w.workoutId,slotId,previousEventId:prev?.id??null,feedback:fb}));
                if(r?.status!=='training_ready'){this.snack('Feeling not saved · '+String(r?.reason??'').toLowerCase().replace(/_/g,' '));return;}
            }
        };
        return {
            recapOver:'Workout complete · '+when.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}),
            recapTitle:title,
            recapSub:week?'Week '+week.weekInBlock+' of '+plan.weeks.filter(x=>x.blockId===week.blockId).length+' · '+phaseTitle(week.phase)+'.':'',
            hero:[[dur?fmt(dur.durationMs)+(dur.incomplete?'+':''):'—','time'],[done.length+'/'+work.length,'sets'],[volume.heroValue,volume.heroLabel],[String(prs.length),prs.length===1?'PR':'PRs']].map(([v,l])=>({v,l})),
            prsOn:prs.length>0,prSub:prs.length+' today',
            prs:prs.map((p,i)=>({...p,rad:rad(i,prs.length)})),
            nextSub:next?sessionTitle(next.session)+' · week '+next.absoluteWeek:'Nothing scheduled',
            nextNote:'Current schedule, not the session that historically followed this workout. Loads are set when you review it before starting.',
            volumeDetail:volume.detail,
            next:nextEx.map(e=>({ic:'·',n:exerciseName(this.screen,e.exerciseId),why:METHODS[methodKey(e.prescription)]??'',t:doseText(e),bg:'var(--sch)',fg:'var(--osv)'})),
            mus:mus.map(([m,n])=>{const t=today.get(m)??0;return {n:words(m),v:n+(t?' · +'+t:''),wk:(n/mx*100).toFixed(1)+'%',tx:((n-t)/mx*100).toFixed(1)+'%',td:(t/mx*100).toFixed(1)+'%',tg:'-10%'};}),
            feel:FEEL.map(([t,d],i)=>({t,d,...chip(st.feel===i),r:st.feel===i?'16px':'999px',pick:()=>void feelPick(i)})),
            feelTxt:st.feel==null?'':['Logged. Auto Coach reads this alongside your RIR.','Logged. Matches what your RIR said.','Logged. Auto Coach weighs this when it drafts the next block.'][st.feel],
            share:st.share,openShare:()=>this.setState({share:true}),closeShare:()=>this.setState({share:false}),
            fmts:['Story','Square'].map((t,i)=>({t,...seg(st.fmt===i),pick:()=>this.setState({fmt:i})})),
            cardW:st.fmt===0?'168px':'236px',cardH:st.fmt===0?'298px':'236px',
            sw1:sw(st.w),flipW:()=>this.setState({w:!st.w}),cardVol:st.w&&volume.detail?' · '+volume.detail:'',
            cardPrs:prs.map(p=>({n:p.n,v:st.w?p.v:'PR'}))
        };
    }
}
