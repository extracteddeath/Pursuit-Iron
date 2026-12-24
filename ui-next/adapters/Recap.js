// Workout recap — board Recap. Shown after Finish (params.workoutId) or for
// the latest finished workout. Reads readHistory (rows + recapEvidence:
// duration, records, strength) and the next scheduled session. The session
// feel (Easy / Right / Hard) is saved as per-exercise fatigue feedback with
// saveWorkoutFeedback, the closest field the engine records.
import {Adapter} from '../board.js';
import {readRecapHistory} from '../models/recap-history.mjs';
import {recapModel} from '../../rewrite-engine/recap-view.mjs';

const rad=(i,n)=>n===1?'24px':i===0?'24px 24px 8px 8px':i===n-1?'8px 8px 24px 24px':'8px';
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
        // Every value both apps show comes from the shared recap model.
        const M=recapModel(this.screen,this.hist,this.ctx.params?.workoutId??null);
        const prs=M.records.map(p=>({n:p.name,d:p.detail,v:p.value,up:p.up}));
        const when=new Date(M.finishedAt),volume=M.volume,next=M.next;
        const mx=Math.max(1,...M.muscles.map(m=>m.week))*1.1;
        const feelPick=async i=>{
            this.setState({feel:i});
            const slots=M.feedbackSlotIds;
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
            recapTitle:M.title,
            recapSub:M.subtitle,
            hero:[[M.duration?M.duration.text:'—','time'],[M.sets.done+'/'+M.sets.total,'sets'],[volume.heroValue,volume.heroLabel],[String(prs.length),prs.length===1?'PR':'PRs']].map(([v,l])=>({v,l})),
            prsOn:prs.length>0,prSub:prs.length+' today',
            prs:prs.map((p,i)=>({...p,rad:rad(i,prs.length)})),
            nextSub:next?next.title+' · week '+next.absoluteWeek:'Nothing scheduled',
            nextNote:'Current schedule, not the session that historically followed this workout. Loads are set when you review it before starting.',
            volumeDetail:volume.detail,
            next:(next?.exercises??[]).map(e=>({ic:'·',n:e.name,why:e.method,t:e.dose,bg:'var(--sch)',fg:'var(--osv)'})),
            mus:M.muscles.map(({name,week:n,today:t})=>({n:name,v:n+(t?' · +'+t:''),wk:(n/mx*100).toFixed(1)+'%',tx:((n-t)/mx*100).toFixed(1)+'%',td:(t/mx*100).toFixed(1)+'%',tg:'-10%'})),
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
