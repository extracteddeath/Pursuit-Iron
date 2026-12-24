// Programs › Manage — prototype LibraryManage (All / Switch active / Options /
// Delete / Empty), hand-ported. screen.library (visible) and
// screen.archivedLibrary (archived); deleted programs are hidden by the engine
// and their workouts stay in History as "Deleted program".
//   Make active: session.select(planId) (refused while a workout is active).
//   Archive / Restore / Delete: reviewLibraryDisposition({planId, action}) →
//   second tap acceptPlanSettings. Only an inactive program; nothing is
//   physically removed. Undo: readPlanUndo({planId}) → undoPlanSettings({planId,
//   operationId}) on tap.
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,Button,OutlineButton} from '../kit.js';

const KIND={cycle:'Cycle',block:'Block',continuous:'Auto Coach',program:'Fixed'};
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const FILTERS=['All','Active','In progress','Finished','Archived'];

export function LibraryScreen({session,screen,go,onBack,onRefresh}){
    const [f,setF]=useState('All'),[q,setQ]=useState(''),[open,setOpen]=useState(null),[pend,setPend]=useState(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[undo,setUndo]=useState(null);
    const lib=screen.library??[],arch=screen.archivedLibrary??[],sel=screen.selectedPlanId,locked=!!screen.selectionLocked;
    const status=p=>arch.some(x=>x.id===p.id)?'archived':p.id===sel?'active':p.completedWeeks>=p.weeks?'finished':(p.completedWeeks||p.issuedWeeks)?'in progress':'not started';
    const all=[...lib,...arch];
    const shown=all.filter(p=>(f==='All'?!arch.some(x=>x.id===p.id):status(p)===f.toLowerCase())&&(!q.trim()||p.name.toLowerCase().includes(q.trim().toLowerCase())));
    const loadUndo=async id=>{const cur=await session.read();const u=await session.readPlanUndo({workspaceRevision:cur.workspaceRevision,planId:id});setUndo(u?.status==='plan_undo_available'?{...u,planId:id}:null);};
    useEffect(()=>{setPend(null);},[open]);
    const dispose=async(p,action)=>{
        setBusy(true);setMsg('');
        if(pend?.key===action+p.id){
            const a=await session.acceptPlanSettings({accepted:true,fingerprint:pend.review.approvalFingerprint});
            setPend(null);setBusy(false);
            if(a?.status==='transaction_committed'){setMsg(action==='delete'?p.name+' deleted. Its workouts stay in History.':action==='archive'?p.name+' archived.':p.name+' restored.');
                await onRefresh?.();await loadUndo(p.id);setOpen(null);}
            else setMsg('Not changed · '+words(a?.reason??a?.status));
            return;
        }
        const r=await session.reviewLibraryDisposition({workspaceRevision:screen.workspaceRevision,planId:p.id,action});
        setBusy(false);
        if(r?.status!=='operation_review'){setMsg(r?.reason==='LIBRARY_DISPOSITION_REQUIRES_VALID_INACTIVE_TARGET'?'Switch to another program first; the active one can’t be '+action+'d.':'Can’t '+action+' · '+words(r?.reason??r?.status));return;}
        setPend({key:action+p.id,review:r});
        setMsg(action==='delete'?'Delete '+p.name+'? It disappears from your programs; its workouts stay in History labelled “Deleted program”. Tap Delete again.':
            action==='archive'?'Archive '+p.name+'? It’s hidden from All; its history is kept. Tap Archive again.':'Restore '+p.name+' to your programs? Tap Restore again.');
    };
    const makeActive=async p=>{
        if(locked){setMsg('Finish the workout in progress first; switching doesn’t delete it.');return;}
        setBusy(true);const r=await session.select(p.id);setBusy(false);
        if(/unresolved|refus/.test(r?.status??'')){setMsg('Can’t switch · '+words(r?.reason));return;}
        await onRefresh?.();setMsg(p.name+' is now active.');setOpen(null);
    };
    const doUndo=async()=>{
        setBusy(true);const cur=await session.read();const r=await session.undoPlanSettings({workspaceRevision:cur.workspaceRevision,accepted:true,planId:undo.planId,operationId:undo.operationId});setBusy(false);
        setUndo(null);setMsg(/undone|applied/.test(r?.status??'')?'Undone.':'Can’t undo · '+words(r?.reason));await onRefresh?.();
    };
    const chip=(on,t,onClick)=>h('button',{key:t,type:'button',onClick,'aria-pressed':on,style:{height:36,padding:'0 14px',borderRadius:on?12:999,flex:'none',fontSize:13,fontWeight:700,background:on?'var(--p)':'var(--sch)',color:on?'var(--op)':'var(--os)'}},(on?'✓ ':'')+t);
    if(!all.length)return h(Fragment,null,h(DetailBar,{title:'Programs',onBack}),h(Scroll,null,
        h(Note,{tone:'tc',icon:'info',title:'No programs yet'},'Build one, start from a template or import a code.'),
        h('div',{style:{display:'flex',gap:8}},h(Button,{onClick:()=>go('Builder')},'Build'),h(OutlineButton,{onClick:()=>go('HandProgram')},'Build by hand'),h(OutlineButton,{onClick:()=>go('ProgramLibrary',{tab:2})},'Import'))));
    return h(Fragment,null,
        h(DetailBar,{title:'Programs',sub:lib.length+' program'+(lib.length===1?'':'s')+(arch.length?' · '+arch.length+' archived':''),onBack}),
        h(Scroll,{deep:true},
            h('input',{className:'nx-fld',placeholder:'Search programs',value:q,onChange:e=>setQ(e.target.value),'aria-label':'Search programs','data-lib-q':1}),
            h('div',{style:{display:'flex',gap:6,overflowX:'auto'}},FILTERS.map(t=>chip(f===t,t,()=>setF(t)))),
            undo&&h('div',{style:{display:'flex',alignItems:'center',gap:8,borderRadius:14,background:'var(--sch)',padding:'6px 6px 6px 14px'},'data-lib-undo':1},
                h('span',{style:{flex:1,fontSize:14}},'Last change: '+(all.find(x=>x.id===undo.planId)?.name??'program')+' '+(undo.operation==='manage_library_disposition'?'archived, restored or deleted':words(undo.operation))),h(OutlineButton,{onClick:()=>void doUndo(),disabled:busy},'Undo')),
            msg&&h('span',{role:'status','data-lib-msg':1,style:{fontSize:13,fontWeight:600,color:'var(--p)',padding:'0 4px'}},msg),
            h(Grp,{label:'Programs'},shown.map(p=>{const st=status(p),isOpen=open===p.id;
                return h(Fragment,{key:p.id},
                    h(Li,{title:p.name,sub:[KIND[p.kind]??words(p.kind),p.weeks+' wk',p.completedWeeks?p.completedWeeks+' done':null].filter(Boolean).join(' · '),
                        trail:h('span',{style:{fontSize:12,fontWeight:800,color:st==='active'?'var(--p)':'var(--osv)'}},st),
                        onClick:()=>setOpen(isOpen?null:p.id),style:{cursor:'pointer'},'data-lib-row':p.id}),
                    isOpen&&h('div',{className:'nx-li',style:{flexWrap:'wrap',gap:8},'data-lib-opts':p.id},
                        st==='archived'?h(OutlineButton,{onClick:()=>void dispose(p,'restore'),disabled:busy,'data-lib-restore':1},pend?.key==='restore'+p.id?'Restore':'Restore…'):
                        h(Fragment,null,
                            st!=='active'&&h(Button,{onClick:()=>void makeActive(p),disabled:busy||locked,'data-lib-activate':1},locked?'Finish the workout, then switch':'Make active'),
                            st==='active'&&h(OutlineButton,{onClick:()=>go('OptimizeRefresh'),disabled:busy},'Update or restart…'),
                            st!=='active'&&h(OutlineButton,{onClick:()=>void dispose(p,'archive'),disabled:busy,'data-lib-archive':1},pend?.key==='archive'+p.id?'Archive':'Archive…')),
                        st!=='active'&&h(OutlineButton,{onClick:()=>void dispose(p,'delete'),disabled:busy,'data-lib-delete':1,style:{color:'var(--err)'}},pend?.key==='delete'+p.id?'Delete':'Delete…'),
                        st==='active'&&h('span',{className:'s',style:{flexBasis:'100%'}},'The active program can’t be archived or deleted. Switch to another first.')));})),
            !shown.length&&h('span',{className:'s',style:{padding:'0 4px'}},'Nothing here.'),
            h('span',{className:'s',style:{padding:'0 4px'}},'Archived programs are hidden from All. Deleting keeps every workout in History, labelled “Deleted program”.')));
}
