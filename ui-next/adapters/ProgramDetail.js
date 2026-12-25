// Program detail — board ProgramDetail (spec board; Overview / Lifts / Muscles
// tabs). Everything comes from the selected plan (screen.view.plan) and its
// finished workouts (readHistory filtered to the plan):
//   Overview: block and phase, working sets per week of the current block,
//     progression methods in use, planned vs done per week.
//   Lifts: per main lift, its weekly top-set intensity (percentage methods) or
//     working sets — planned, not issued loads; issued loads come at start.
//   Muscles: direct + credited weekly sets from the week's audit ledgers.
import {Adapter} from '../board.js';
import {undoLatestPlanChange,UNDO_LABEL} from '../models/plan-undo.mjs';
import {programDetailView,doneByWeek,READINESS_MODES} from '../../rewrite-engine/program-detail-view.mjs';

const DL_WHY=[['I feel recovered','Athlete reports feeling recovered and chooses to skip the planned recovery week'],['Schedule','Athlete removes the planned recovery week for scheduling reasons'],['Event coming up','Athlete removes the planned recovery week ahead of an event']];
const RD=READINESS_MODES;

export class ProgramDetailAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={tab:0,lift:0,rdPend:null,rdMsg:'',nm:null,nmPend:null,nmMsg:''};this.done=new Map();this.known=false;}
    // Workload check (plan preference readinessMode). The engine accepts it on a
    // plan with nothing issued yet, or at a finished Auto Coach block; elsewhere
    // the review refuses and we say when it can change. Second tap confirms.
    // Rename (reviewPlanSettings kind 'rename_program'); second tap confirms.
    async rename(cur){
        const st=this.state,name=(st.nm??cur).trim();
        if(!name||name===cur){this.setState({nmMsg:name?'That’s already the name.':'Enter a name.'});return;}
        if(st.nmPend?.name===name){
            const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.nmPend.review.approvalFingerprint}));
            const ok=r?.status==='transaction_committed';
            this.setState({nmPend:null,nm:ok?null:st.nm,nmMsg:ok?'Renamed.':'Not renamed · '+String(r?.reason??r?.status).toLowerCase().replace(/_/g,' ')});return;
        }
        const r=await this.run(()=>this.session.reviewPlanSettings({workspaceRevision:this.screen.workspaceRevision,kind:'rename_program',programName:name}),{refresh:false});
        if(r?.status!=='operation_review'){this.setState({nmMsg:'Can’t rename · '+String(r?.reason??r?.status).toLowerCase().replace(/_/g,' ')});return;}
        this.setState({nmPend:{name,review:r},nmMsg:'Rename to “'+name+'”? Tap Confirm.'});
    }
    // Remove a planned recovery (deload) block: reviewPlanSettings kind 'remove_planned_deload'
    // with the athlete's reason → second tap accepts. Logged weeks never change.
    async removeDeload(blockId){
        const st=this.state;
        if(st.dlPend){const a=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.dlPend.approvalFingerprint}));
            const ok=a?.status==='transaction_committed';this.setState({dlPend:null,dlMsg:ok?'Recovery week removed. Undo from “Last change”.':'Not removed · '+String(a?.reason??a?.status).toLowerCase().replace(/_/g,' ')});void this.loadUndo();return;}
        const why=DL_WHY[st.dlWhy??0][1];
        const r=await this.run(()=>this.session.reviewPlanSettings({workspaceRevision:this.screen.workspaceRevision,kind:'remove_planned_deload',deload:{blockId,reason:why}}),{refresh:false});
        if(r?.status!=='operation_review'){this.setState({dlMsg:'Can’t remove · '+String(r?.reason??r?.status).toLowerCase().replace(/_/g,' ')});return;}
        const d=r.proposal?.diff?.find(x=>x.kind==='remove_planned_deload');
        this.setState({dlPend:r,dlMsg:'Week '+(d?.absoluteWeek??'')+' ('+(d?.previousSets??'?')+' sets) will be removed. Tap Confirm.'});
    }
    async setReadiness(mode){
        const st=this.state;
        if(st.rdPend?.mode===mode){
            const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.rdPend.review.approvalFingerprint}));
            const ok=r?.status==='transaction_committed';
            this.setState({rdPend:null,rdMsg:ok?'Saved. Applies from your next workout.':'Not changed · '+String(r?.reason??r?.status).toLowerCase().replace(/_/g,' ')});return;
        }
        const r=await this.run(()=>this.session.reviewPlanSettings({workspaceRevision:this.screen.workspaceRevision,kind:'configure_workout_reviews',workoutReviews:{readinessMode:mode}}),{refresh:false});
        if(r?.status!=='operation_review'){
            const why=r?.detail?.reason??r?.reason;
            this.setState({rdPend:null,rdMsg:why==='WORKOUT_REVIEW_PREFERENCES_REQUIRE_INACTIVE_PLAN'?'Can change before the program starts, or when an Auto Coach block is finished.':'Can’t change · '+String(why).toLowerCase().replace(/_/g,' ')});return;
        }
        this.setState({rdPend:{mode,review:r},rdMsg:'Tap '+RD.find(x=>x[0]===mode)[1]+' again to confirm.'});
    }
    mount(){void this.load();void this.loadUndo();}
    // Latest durable plan change (readPlanUndo): offered as an explicit Undo, two taps.
    async loadUndo(){const u=await this.fetch(rev=>this.session.readPlanUndo({workspaceRevision:rev}));this.pu=u?.status==='plan_undo_available'?u:null;this.forceUpdate();}
    async undoLast(){
        if(!this.state.puArm){this.setState({puArm:true});return;}
        const r=await this.run(()=>undoLatestPlanChange(this.session,this.screen.workspaceRevision,this.pu?.operationId));
        const ok=/undone|applied/.test(r?.status??'');this.setState({puArm:false,nmMsg:ok?'Undone.':'Can’t undo · '+String(r?.reason??r?.status).toLowerCase().replace(/_/g,' ')});await this.loadUndo();
    }
    async load(){
        const plan=this.screen.view?.plan;if(!plan)return;
        const all=[];let whole=true;
        for(let off=0;off<400;off+=50){
            const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,offset:off,limit:50,filter:{planId:plan.id}}));
            if(h?.status!=='training_history_ready'){whole=false;break;}
            all.push(...h.workouts);if(!h.hasMore)break;
        }
        this.done=doneByWeek(all);this.known=whole;this.forceUpdate();
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),scr=this.screen,v=scr.view,plan=v?.plan;
        const m=programDetailView(scr,{done:this.done,lift:S.lift});
        if(m.status!=='program_detail_ready')return {st:{},stl:[],planName:'No program',sub:'',tabs:[],t0:false,t1:false,t2:false,tags:[],wave:[],prog:[],weeks:[],lifts:[],liftBars:[],mus:[]};
        const bars=list=>list.map(x=>({v:x.text,h:Math.max(6,Math.round(x.height*80))+'px',bg:x.current?'var(--p)':x.future?'var(--schh)':'var(--ip)',l:x.label,lfg:x.current?'var(--p)':'var(--osv)',lw:x.current?'800':'400'}));
        const li=m.lifts.selected;
        return {
            st:{},stl:[],planName:m.name,
            ...(()=>{const cur=m.name,v=S.nm??cur;return {nmV:v,nmSet:e=>this.setState({nm:e.target.value,nmPend:null,nmMsg:''}),
                nmGo:()=>void this.rename(cur),nmBtn:S.nmPend&&S.nmPend.name===v.trim()?'Confirm':'Rename',nmMsgOn:!!S.nmMsg,nmMsg:S.nmMsg};})(),
            puOn:!!this.pu,puT:this.pu?'Last change: '+(UNDO_LABEL[this.pu.operation]??String(this.pu.operation).replace(/_/g,' ')):'',puBtn:S.puArm?'Confirm undo':'Undo',puGo:()=>void this.undoLast(),
            ...(()=>{const rb=m.recovery;if(!rb)return {dlOn:false,dlWhy:[],dlMsgOn:false};
                return {dlOn:true,dlT:rb.title,dlD:rb.detail,
                    dlWhy:DL_WHY.map(([t],i)=>{const on=(S.dlWhy??0)===i;return {t,on:on?'true':'false',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick:()=>this.setState({dlWhy:i,dlPend:null,dlMsg:''})};}),
                    dlBtn:S.dlPend?'Confirm':rb.button,dlGo:()=>void this.removeDeload(rb.blockId),dlMsgOn:!!S.dlMsg,dlMsg:S.dlMsg};})(),
            pkOn:m.peak.on,pkT:m.peak.title,
            rdOn:true,rdMsgOn:!!S.rdMsg,rdMsg:S.rdMsg,
            rdChips:m.readiness.modes.map(({key:k,text:t})=>{const on=m.readiness.mode===k,pend=S.rdPend?.mode===k;
                return {k,t,on:on?'true':'false',bg:on?'var(--p)':pend?'var(--pc)':'var(--sch)',fg:on?'var(--op)':pend?'var(--opc)':'var(--os)',pick:()=>void this.setReadiness(k)};}),
            rdNote:m.readiness.note,
            tmOn:m.trainingMaxes,
            sub:m.subtitle,
            tabs:m.tabs.map((t,k)=>({t,on:k===S.tab?'true':'false',bg:k===S.tab?'var(--s)':'transparent',pick:()=>set({tab:k})})),
            t0:S.tab===0,t1:S.tab===1,t2:S.tab===2,
            tags:m.tags.map(x=>({t:x.text,bg:x.current?'var(--p)':'var(--sch)',fg:x.current?'var(--op)':'var(--os)'})),
            heroT:m.hero.title,heroD:m.hero.detail,
            wave:bars(m.overview.wave),waveNote:m.overview.waveNote,
            prog:m.overview.methods.map(x=>({k:x.group,v:x.methods,now:false})),
            // Only the planned sets until the history is read: not "0 done".
            weeks:m.overview.weeks.map(x=>({k:x.label,v:this.known?x.value:x.planned+' planned',now:x.current})),
            lifts:m.lifts.options.map((e,k)=>{const on=k===li;return {t:e.name,on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick:()=>set({lift:k})};}),
            liftT:m.lifts.title,liftBars:bars(m.lifts.bars),liftNote:m.lifts.note,
            musT:m.muscles.title,
            mus:m.muscles.rows.map(r=>({m:r.muscle,t:r.text,d:(r.directShare*100).toFixed(1)+'%',c:(r.creditedShare*100).toFixed(1)+'%'})),
            musNote:m.muscles.note
        };
    }
}
