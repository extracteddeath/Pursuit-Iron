// Cycle explorer — prototype CycleExplorer (Current / Past block / Draft block),
// hand-ported. Read-only from view.plan: blocks in order (done / now / planned),
// working sets per week as bars, and each week's sessions with their calendar
// status (done / today / next / omitted counts from finished workouts). A Coach
// draft isn't part of the plan until approved, so drafts open in Coach; removing
// a planned recovery week lives on the program page (reviewed there).
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,OutlineButton} from '../kit.js';
import {phaseTitle,sessionTitle} from '../models/today.mjs';
import {shownSessions} from '../../rewrite-engine/week-muscles.mjs';
import {screenOwnLiftCatalog} from '../../rewrite-engine/own-lifts.mjs';

const md=d=>d?new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}):'';

export function CycleScreen({session,screen,go,onBack}){
    const v=screen.view,plan=v?.plan;
    const blocks=[...new Set((plan?.weeks??[]).map(w=>w.blockId))];
    const nowWeek=plan?.weeks.find(w=>w.id===v?.nextSession?.weekId)??plan?.weeks.find(w=>w.status!=='completed')??plan?.weeks.at(-1);
    const [sel,setSel]=useState(nowWeek?.blockId??blocks[0]);
    const [hist,setHist]=useState(null);
    useEffect(()=>{let live=true;void (async()=>{
        const out=[];for(let off=0;off<200;off+=50){let r;for(let i=0;i<40;i++){r=await session.readHistory({workspaceRevision:screen.workspaceRevision,offset:off,limit:50,filter:{planId:plan?.id}});if(r?.reason!=='TRAINING_COMMAND_PENDING')break;await new Promise(z=>setTimeout(z,150));}
            if(r?.status!=='training_history_ready')break;out.push(...r.workouts);if(!r.hasMore)break;}
        if(live)setHist(out);})();return ()=>{live=false;};},[screen.workspaceRevision]);
    // The days with their swaps, edits and the lifter's own lifts, as Plan shows them.
    const cat=screenOwnLiftCatalog(screen),shown=w=>shownSessions(plan,w,cat,v.doneLifts),sets=w=>shown(w).reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
    if(!plan)return h(Fragment,null,h(DetailBar,{title:'Cycle',onBack}),h(Scroll,null,h(Note,{tone:'tc',icon:'info',title:'No program'},'Pick a program first.')));
    const weeks=plan.weeks.filter(w=>w.blockId===sel),bi=blocks.indexOf(sel);
    const state=b=>{const ws=plan.weeks.filter(w=>w.blockId===b);return ws.every(w=>w.status==='completed')?'done':b===nowWeek?.blockId?'now':'planned';};
    const cal=plan.calendar?.entries??[];
    const byWeek=new Map();for(const w of hist??[]){const k=w.weekId+'|'+w.dayId;byWeek.set(k,w);}
    const st=state(sel),mx=Math.max(1,...weeks.map(sets));
    const prs=(hist??[]).filter(w=>weeks.some(x=>x.id===w.weekId)).reduce((t,w)=>t+(w.recapEvidence?.records?.groups?.length??0),0);
    const lastDone=cal.filter(e=>weeks.some(w=>w.id===e.weekId)&&e.status==='completed').at(-1);
    const sessRows=weeks.flatMap(w=>shown(w).map(s=>{
        const same=w.sessions.filter(x=>sessionTitle(x)===sessionTitle(s)),tag=same.length>1?' '+'ABCD'[same.indexOf(s)]:'';
        const e=cal.find(x=>x.weekId===w.id&&x.dayId===s.dayId),fin=byWeek.get(w.id+'|'+s.dayId);
        const work=fin?fin.rows.filter(r=>r.kind==='working'):[],done=work.filter(r=>r.status==='performed').length,om=work.length-done;
        const isNext=v.nextSession?.weekId===w.id&&v.nextSession?.session?.dayId===s.dayId;
        const sub=e?.status==='completed'||fin?('done '+(e?.completedOn?md(e.completedOn):'')+(work.length?' · '+done+'/'+work.length+(om?' · '+om+' omitted':''):'')):
            isNext?'next · '+s.exercises.reduce((n,x)=>n+x.sets,0)+' sets':(e?.date&&plan.calendar?.mode==='strict'?md(e.date)+' · ':'')+s.exercises.reduce((n,x)=>n+x.sets,0)+' sets';
        return {key:w.id+s.dayId,title:'Week '+w.weekInBlock+' · '+sessionTitle(s)+tag,sub,isNext};}));
    return h(Fragment,null,
        h(DetailBar,{title:'Cycle',sub:(screen.library?.find(x=>x.id===screen.selectedPlanId)?.name??'Program')+' · '+blocks.length+' block'+(blocks.length===1?'':'s'),onBack}),
        h(Scroll,{deep:true},
            h('div',{role:'tablist','aria-label':'Blocks',style:{display:'flex',gap:6,overflowX:'auto'}},blocks.map((b,i)=>{const on=b===sel,s=state(b);
                return h('button',{key:b,role:'tab','aria-selected':on,'data-block-tab':i+1,onClick:()=>setSel(b),
                    style:{height:40,padding:'0 14px',borderRadius:on?12:999,flex:'none',fontSize:14,fontWeight:700,background:on?'var(--p)':'var(--sch)',color:on?'var(--op)':'var(--os)'}},
                    (on?'✓ ':'')+'B'+(i+1)+' · '+(s==='done'?'done':s==='now'?'now':'planned'));})),
            h('div',{style:{borderRadius:24,background:st==='now'?'var(--pc)':'var(--scl)',color:st==='now'?'var(--opc)':'var(--os)',padding:16,display:'flex',flexDirection:'column',gap:10}},
                h('span',{className:'emph',style:{fontSize:16}},'Block '+(bi+1)+' · '+phaseTitle(weeks[0]?.phase)+(weeks.length>1?' → '+phaseTitle(weeks.at(-1).phase):'').replace(/ → (.*)$/,(m,x)=>x===phaseTitle(weeks[0]?.phase)?'':m)+' · '+weeks.length+' week'+(weeks.length===1?'':'s')),
                h('span',{style:{fontSize:13}},st==='done'?'Finished '+(lastDone?.completedOn?md(lastDone.completedOn):'')+' · read-only · '+weeks.map(sets).join(' / ')+' sets'+(prs?' · '+prs+' PR'+(prs===1?'':'s'):''):
                    st==='now'?'Week '+(nowWeek.weekInBlock)+' now'+(v.nextSession?' · next: '+sessionTitle(v.nextSession.session):''):'Not started · weeks are issued when the block starts'),
                h('div',{style:{display:'grid',gridTemplateColumns:'repeat('+weeks.length+',1fr)',gap:6,alignItems:'end',height:96}},weeks.map(w=>{const n=sets(w),cur=w.id===nowWeek?.id;
                    return h('div',{key:w.id,style:{display:'flex',flexDirection:'column',alignItems:'center',gap:4}},
                        h('span',{className:'num',style:{fontSize:11,fontWeight:700}},String(n)),
                        h('div',{style:{width:'100%',height:Math.max(6,Math.round(n/mx*60)),borderRadius:8,background:w.status==='completed'||cur?'currentColor':'var(--schh)',opacity:w.phase==='recovery'?0.5:1}}),
                        h('span',{style:{fontSize:11,fontWeight:cur?800:600}},'W'+w.weekInBlock+(w.phase==='recovery'?' · R':'')));}))),
            h(Grp,{label:'Sessions'},sessRows.map(r=>h(Li,{key:r.key,title:r.title,sub:r.sub,'data-cycle-session':r.isNext?'next':'',
                trail:r.isNext?h('span',{style:{fontSize:12,fontWeight:800,color:'var(--p)'}},'NEXT'):null}))),
            h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},
                plan.continuous&&st==='now'&&plan.weeks.filter(w=>w.blockId===sel).every(w=>w.status==='completed')&&h(OutlineButton,{onClick:()=>go('Coach')},'Review the next block'),
                weeks.some(w=>w.phase==='recovery'&&w.status==='planned')&&h(OutlineButton,{onClick:()=>go('ProgramDetail'),'data-cycle-deload':1},'Remove the recovery week…'),
                h(OutlineButton,{onClick:()=>go('Main')},'Back to today')),
            plan.continuous&&h('span',{className:'s',style:{padding:'0 4px'}},'Auto Coach drafts the next block when this one ends; drafts open in Coach until you approve them.')));
}
