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
import {exerciseName,phaseTitle,METHODS} from '../models/today.mjs';
import {publicSplitName} from '../../modules/next-engine/method-policy.js';

const MODES={fixed_cycle:'Fixed cycle',fixed_block:'Fixed block',continuous:'Auto Coach',auto_coach:'Auto Coach'};
const SPLITS={full_body:'Full body',upper_lower:'Upper / Lower',ppl:'Push / Pull / Legs',ulppl:'ULPPL',pplul:'PPLUL'};
const MUS=[['chest','Chest'],['back','Back'],['quads','Quads'],['hamstrings','Hamstrings'],['glutes','Glutes'],['side_delts','Side delts'],['rear_delts','Rear delts'],
    ['front_delts','Front delts'],['biceps','Biceps'],['triceps','Triceps'],['calves','Calves'],['abs','Abs'],['traps','Traps'],['forearms','Forearms']];
const ROLE={primary_strength:'Main lifts',secondary_strength:'Secondary lifts'};
const DL_WHY=[['I feel recovered','Athlete reports feeling recovered and chooses to skip the planned recovery week'],['Schedule','Athlete removes the planned recovery week for scheduling reasons'],['Event coming up','Athlete removes the planned recovery week ahead of an event']];
const RD=[['off','Off'],['advisory','Advice'],['review','Ask me']];
const setsOf=w=>w.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);

export class ProgramDetailAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={tab:0,lift:0,rdPend:null,rdMsg:'',nm:null,nmPend:null,nmMsg:''};this.done=new Map();}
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
        for(let off=0;off<400;off+=50){
            const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,offset:off,limit:50,filter:{planId:plan.id}}));
            if(h?.status!=='training_history_ready')break;
            for(const w of h.workouts){const r=w.rows.filter(x=>x.kind==='working'),d=this.done.get(w.weekId)??{done:0,omit:0};
                d.done+=r.filter(x=>x.status==='performed').length;d.omit+=r.filter(x=>x.status!=='performed').length;this.done.set(w.weekId,d);}
            if(!h.hasMore)break;
        }
        this.forceUpdate();
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),scr=this.screen,v=scr.view,plan=v?.plan;
        if(!plan)return {st:{},stl:[],planName:'No program',sub:'',tabs:[],t0:false,t1:false,t2:false,tags:[],wave:[],prog:[],weeks:[],lifts:[],liftBars:[],mus:[]};
        const lib=scr.library?.find(p=>p.id===scr.selectedPlanId);
        const cur=plan.weeks.find(w=>w.id===v.nextSession?.weekId)??plan.weeks.find(w=>w.status!=='completed')??plan.weeks.at(-1);
        const blocks=[...new Set(plan.weeks.map(w=>w.blockId))],bi=blocks.indexOf(cur.blockId);
        const block=plan.weeks.filter(w=>w.blockId===cur.blockId);
        const phases=[...new Set(block.map(w=>w.phase))].map(phaseTitle);
        const mode=MODES[v.mode?.mode]??(plan.continuous?'Auto Coach':blocks.length>1?'Fixed cycle':'Fixed program');
        const p=plan.preferences??{};
        const nextBlock=blocks[bi+1];
        const bars=(list,cur)=>{const mx=Math.max(1,...list.map(x=>x.v));
            return list.map(x=>({v:x.label??String(x.v),h:Math.max(6,Math.round(x.v/mx*80))+'px',bg:x.id===cur?'var(--p)':x.future?'var(--schh)':'var(--ip)',l:x.l,lfg:x.id===cur?'var(--p)':'var(--osv)',lw:x.id===cur?'800':'400'}));};
        // Overview
        const wave=bars(block.map(w=>({id:w.id,v:setsOf(w),l:'W'+w.weekInBlock,future:w.status==='planned'&&w.id!==cur.id})),cur.id);
        const ex=block.flatMap(w=>w.sessions.flatMap(s=>s.exercises));
        const groups=new Map();for(const e of ex){const k=ROLE[e.prescription?.role]??'Accessories';const m=e.prescription?.percentageProtocol?.scheme?
            publicSplitName(e.prescription.percentageProtocol.scheme)+' percentages':METHODS[e.prescription?.progressionMethod]??String(e.prescription?.progressionMethod??'').replace(/_/g,' ');
            const g=groups.get(k)??new Map();g.set(m,(g.get(m)??0)+1);groups.set(k,g);}
        const prog=[...groups].map(([k,g])=>({k,v:[...g].sort((a,b)=>b[1]-a[1]).map(([m])=>m).filter(Boolean).join(' · '),now:false}));
        const weeks=block.map(w=>{const d=this.done.get(w.id),pl=setsOf(w);
            const tail=w.status==='completed'?(d?.omit?' · '+d.omit+' omitted':' · done'):w.id===cur.id&&d?' · in progress':w.status==='planned'?' · planned':'';
            return {k:'Week '+w.weekInBlock+(w.phase!==block[0].phase?' · '+phaseTitle(w.phase):''),v:pl+' / '+(d?.done??0)+tail,now:w.id===cur.id};});
        // Lifts
        const uniq=l=>[...new Map(l.map(e=>[e.exerciseId,e])).values()];
        let mains=uniq(ex.filter(e=>ROLE[e.prescription?.role]));
        // No main lifts (hypertrophy plans): the exercises with the most sets.
        if(!mains.length){const tot=new Map();for(const e of ex)tot.set(e.exerciseId,(tot.get(e.exerciseId)??0)+e.sets);
            mains=uniq(ex).sort((a,b)=>tot.get(b.exerciseId)-tot.get(a.exerciseId)).slice(0,5);}
        const li=Math.min(S.lift,Math.max(0,mains.length-1)),main=mains[li];
        const perWeek=main?block.map(w=>{const e=w.sessions.flatMap(s=>s.exercises).find(x=>x.exerciseId===main.exerciseId);
            const pp=e?.prescription?.percentageProtocol;
            const top=pp?Math.max(...pp.rows.map(r=>r.permille))/10:null;
            return {id:w.id,v:top??(e?.sets??0),label:top!=null?top+'%':String(e?.sets??0),l:'W'+w.weekInBlock,future:w.status==='planned'&&w.id!==cur.id};}):[];
        const pct=main?.prescription?.percentageProtocol;
        // Muscles
        const L=new Map((cur.audit?.ledgers??[]).map(l=>[l.id,l]));
        const rows=MUS.map(([k,m])=>{const d=L.get('direct.'+k),f=L.get('fractional.'+k);if(!d&&!f)return null;
            const dv=(d?.actual??0)/1000,fv=Math.max(0,((f?.actual??0)-(d?.actual??0))/1000);return {m,dv,fv};}).filter(r=>r&&r.dv+r.fv>0).sort((a,b)=>b.dv+b.fv-a.dv-a.fv);
        const mx=Math.max(8,...rows.map(r=>r.dv+r.fv))*1.1;
        const prio=Object.entries(p.musclePriorities??{}).filter(([,x])=>x==='high').map(([k])=>MUS.find(m=>m[0]===k)?.[1]??k);
        const tabs=['Overview','Lifts','Muscles'];
        return {
            st:{},stl:[],planName:lib?.name??p.name??'Program',
            ...(()=>{const cur=lib?.name??p.name??'Program',v=S.nm??cur;return {nmV:v,nmSet:e=>this.setState({nm:e.target.value,nmPend:null,nmMsg:''}),
                nmGo:()=>void this.rename(cur),nmBtn:S.nmPend&&S.nmPend.name===v.trim()?'Confirm':'Rename',nmMsgOn:!!S.nmMsg,nmMsg:S.nmMsg};})(),
            puOn:!!this.pu,puT:this.pu?'Last change: '+(UNDO_LABEL[this.pu.operation]??String(this.pu.operation).replace(/_/g,' ')):'',puBtn:S.puArm?'Confirm undo':'Undo',puGo:()=>void this.undoLast(),
            ...(()=>{const rb=plan.weeks.find(w=>w.phase==='recovery'&&w.status==='planned');if(!rb)return {dlOn:false,dlWhy:[],dlMsgOn:false};
                const n=plan.weeks.filter(w=>w.blockId===rb.blockId).length,sets=plan.weeks.filter(w=>w.blockId===rb.blockId).reduce((t,w)=>t+setsOf(w),0);
                return {dlOn:true,dlT:'Planned recovery '+(n===1?'week':'weeks')+' · week '+rb.absoluteWeek,dlD:sets+' sets planned. Removing it brings the following weeks forward; nothing you logged changes. Pick why; it’s noted with the change.',
                    dlWhy:DL_WHY.map(([t],i)=>{const on=(S.dlWhy??0)===i;return {t,on:on?'true':'false',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick:()=>this.setState({dlWhy:i,dlPend:null,dlMsg:''})};}),
                    dlBtn:S.dlPend?'Confirm':'Remove recovery '+(n===1?'week':'weeks'),dlGo:()=>void this.removeDeload(rb.blockId),dlMsgOn:!!S.dlMsg,dlMsg:S.dlMsg};})(),
            pkOn:!!plan.peakEvent||(v?.peakEventChoices?.length??0)>0,pkT:plan.peakEvent?'Meet day · '+new Date(plan.peakEvent.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}):'Set a meet day',
            rdOn:true,rdMsgOn:!!S.rdMsg,rdMsg:S.rdMsg,
            rdChips:RD.map(([k,t])=>{const on=(p.readinessMode??'off')===k,pend=S.rdPend?.mode===k;
                return {k,t,on:on?'true':'false',bg:on?'var(--p)':pend?'var(--pc)':'var(--sch)',fg:on?'var(--op)':pend?'var(--opc)':'var(--os)',pick:()=>void this.setReadiness(k)};}),
            rdNote:'Before each workout, compares your actual work in the last 24–36 hours plus today’s plan with planning budgets. Advice shows a note; Ask me needs a tick before you start. It never changes your loads.',
            // Training maxes only matter for programs with percentage lifts.
            tmOn:(plan.trainingMaxBases?.length??0)>0||plan.weeks.some(w=>w.sessions.some(x=>x.exercises.some(e=>e.prescription?.percentageProtocol))),
            sub:'Block '+(bi+1)+' of '+blocks.length+' · week '+cur.weekInBlock+' of '+block.length+' · '+phaseTitle(cur.phase),
            tabs:tabs.map((t,k)=>({t,on:k===S.tab?'true':'false',bg:k===S.tab?'var(--s)':'transparent',pick:()=>set({tab:k})})),
            t0:S.tab===0,t1:S.tab===1,t2:S.tab===2,
            tags:[{t:'Block '+(bi+1)+' · now',bg:'var(--p)',fg:'var(--op)'},{t:mode,bg:'var(--sch)',fg:'var(--os)'}],
            heroT:phases.join(' → '),
            heroD:[p.days?p.days+' days':'',SPLITS[p.split]??(p.split?publicSplitName(p.split):''),
                block.length+' weeks'+(nextBlock?' · then block '+(bi+2)+' ('+phaseTitle(plan.weeks.find(w=>w.blockId===nextBlock).phase)+')':plan.continuous?' · then Auto Coach drafts the next block':' · last block')].filter(Boolean).join(' · '),
            wave,waveNote:'Planned working sets. Future weeks can change with your results until they are issued.',
            prog,weeks,
            lifts:mains.map((e,k)=>{const on=k===li;return {t:exerciseName(scr,e.exerciseId),on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick:()=>set({lift:k})};}),
            liftT:main?exerciseName(scr,main.exerciseId)+(pct?' · top set, % of training max':' · working sets / week'):'No main lifts in this block',
            liftBars:bars(perWeek,cur.id),
            liftNote:'Week '+cur.weekInBlock+' is today’s position. '+(pct?'Loads are worked out when each session starts, from your training max and your equipment.':'Loads come from your last sessions when each workout starts.'),
            musT:'Weekly sets by muscle · week '+cur.weekInBlock+' · direct + credited',
            mus:rows.map(r=>({m:r.m,t:Math.round(r.dv)+(r.fv>=0.5?' + '+Math.round(r.fv):''),d:(r.dv/mx*100).toFixed(1)+'%',c:(r.fv/mx*100).toFixed(1)+'%'})),
            musNote:prio.length?'Focus muscles you chose: '+prio.join(', ')+'.':'Credited sets count part of a set toward muscles that assist.'
        };
    }
}
