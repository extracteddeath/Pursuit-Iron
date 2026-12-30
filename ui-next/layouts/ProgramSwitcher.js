// Your programs: tap one to switch to it; the menu beside it archives or
// deletes it. Laid out like the Android app's ProgramSwitcherSheet. Drawn over
// the Plan tab (adapters/Plan.js overlay).
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {Sheet,Button,OutlineButton,Note} from '../kit.js';
import {programRows,removeProgram,restoreProgram,switchProgram,undoProgramChange} from '../models/programs.mjs';
import {programLiftFlags} from '../../rewrite-engine/lift-bans-host.mjs';

const dots=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'currentColor','aria-hidden':'true'},[5,12,19].map(y=>h('circle',{key:y,cx:12,cy:y,r:2})));

export function ProgramSwitcher({session,screen,go,refresh,onClose}){
    const [busy,setBusy]=useState(null),[open,setOpen]=useState(null),[ask,setAsk]=useState(null),[msg,setMsg]=useState(null),[old,setOld]=useState(false);
    const {saved,archived,locked}=programRows(screen),next=saved.find(p=>!p.current);
    // Each program says which lifts still to come are banned or need gear the gym doesn't have (Dec 27).
    const [flags,setFlags]=useState({});
    useEffect(()=>{let live=true;programLiftFlags(session).then(r=>{if(live)setFlags(Object.fromEntries((r.programs??[]).filter(p=>p.note).map(p=>[p.planId,p.note])));}).catch(()=>{});return ()=>{live=false;};},[screen.workspaceRevision]);
    const act=async(id,run,done)=>{
        if(busy)return;setBusy(id);setMsg(null);
        const r=await run().catch(()=>({ok:false,text:'Something went wrong. Nothing was changed.'}));
        await refresh();setBusy(null);setOpen(null);setAsk(null);setMsg(r.ok?done:{text:r.text,bad:true});return r.ok;
    };
    const pick=p=>{if(p.current){onClose();return;}
        void act(p.id,()=>switchProgram(session,p.id)).then(ok=>{if(ok)onClose();});};
    const row=p=>h('div',{key:p.id,className:'nx-prog','data-current':p.current?'':undefined,'data-program':p.id},
        h('div',{className:'r'},
            h('button',{type:'button',className:'go',disabled:!!busy||locked&&!p.current||p.archived,onClick:()=>pick(p),'aria-current':p.current?'true':undefined},
                h('span',{className:'n'},p.name),h('span',{className:'s'},busy===p.id?'Working…':(p.current?'Current · ':'')+p.sub),flags[p.id]&&h('span',{className:'s','data-program-flags':p.id,style:{color:'var(--err)'}},flags[p.id])),
            h('button',{type:'button',className:'m','aria-label':'Options for '+p.name,'aria-expanded':open===p.id?'true':'false',disabled:!!busy||locked,onClick:()=>{setOpen(open===p.id?null:p.id);setAsk(null);}},dots)),
        open===p.id&&(ask?h('div',{className:'q'},
            h('span',null,(ask==='delete'?'Delete '+p.name+'? Your workouts stay in History.':'Archive '+p.name+'? You can restore it any time.')+(p.current&&next?' You\'ll switch to '+next.name+'.':'')),
            h('div',{className:'a'},h(OutlineButton,{onClick:()=>setAsk(null)},'Cancel'),
                h(Button,{kind:'filled',disabled:!!busy,'data-program-confirm':ask,onClick:()=>void act(p.id,()=>removeProgram(session,screen,p.id,ask),{text:p.name+(ask==='delete'?' was deleted.':' was archived.'),undo:p.id})},ask==='delete'?'Delete':'Archive'))):
            h('div',{className:'a'},
                p.archived?h(OutlineButton,{disabled:!!busy,onClick:()=>void act(p.id,()=>restoreProgram(session,p.id),{text:p.name+' is back in your programs.'})},'Restore'):
                h(OutlineButton,{disabled:p.current&&!next,onClick:()=>setAsk('archive')},'Archive'),
                h(OutlineButton,{disabled:p.current&&!next,'data-program-delete':'',onClick:()=>setAsk('delete'),style:{color:'var(--err)'}},'Delete'),
                p.current&&h(OutlineButton,{onClick:()=>go('ImportProgram',{mode:'share'})},'Share'),
                p.current&&!next&&h('span',{className:'s'},'Your only program. Create another one before removing it.'))));
    return h(Sheet,{title:'Your programs',onClose},
        locked&&h(Note,null,'Finish your workout to switch or remove a program.'),
        msg&&h(Note,{tone:msg.bad?'ec':undefined,actions:msg.undo?h(OutlineButton,{disabled:!!busy,onClick:()=>void act(msg.undo,()=>undoProgramChange(session,msg.undo),{text:'Undone.'})},'Undo'):undefined},msg.text),
        h('div',{className:'nx-progs',role:'list','aria-label':'Your programs'},saved.map(row)),
        archived.length>0&&h(Fragment,null,
            h('button',{type:'button',className:'nx-btn','data-kind':'text','aria-expanded':old?'true':'false',onClick:()=>setOld(!old),'data-programs-archived':''},(old?'Hide':'Show')+' archived · '+archived.length),
            old&&h('div',{className:'nx-progs',role:'list','aria-label':'Archived programs'},archived.map(row))),
        h(Button,{kind:'filled',full:true,onClick:()=>go('Builder'),style:{flex:'none',minHeight:52}},'Create a program'),
        h('div',{style:{display:'flex',gap:8}},h(OutlineButton,{onClick:()=>go('ProgramLibrary',{tab:1})},'Templates'),h(OutlineButton,{onClick:()=>go('ProgramLibrary',{tab:2})},'Import a code')));
}
