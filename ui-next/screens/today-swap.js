// Swap a lift in the workout's preview, today only or in the program
// (rewrite-engine/today-swap.mjs). Haiden, Dec 29: "the preview button pulls up
// the list that's swappable" and "There's also the option to update today only
// or update the program". Android: TodaySwapSheet and the same list.
import {createElement as h,Fragment,useState,useEffect} from 'react';
import {Sheet,Note,Grp,Li,Segmented} from '../kit.js';
import {todaySwapOptions,swapTodayLift} from '../../rewrite-engine/today-swap-host.mjs';

export const swapIcon=(size=20)=>h('svg',{width:size,height:size,style:{verticalAlign:'-3px'},viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
    h('path',{d:'M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7'}));
export function SwapButton({lift,onSwap}){
    return h('button',{type:'button',className:'nx-swap','data-today-swap':lift.slotId,'aria-label':'Swap '+lift.name,onClick:()=>onSwap(lift)},swapIcon());
}
const lastText=l=>l?'last '+(l.load>0?l.load+' '+l.unit+' × '+l.reps:l.reps+' reps'):'new to you';
// why: said first when Start opened it (models/start-now.mjs).
export function TodaySwapSheet({session,lift,why,onClose,onDone}){
    const [o,setO]=useState(null),[no,setNo]=useState({}),[busy,setBusy]=useState(null),[scope,setScope]=useState('today');
    useEffect(()=>{let live=true;todaySwapOptions(session,{slotId:lift.slotId}).then(x=>{if(live)setO(x);}).catch(()=>{if(live)setO({options:[]});});return ()=>{live=false;};},[]);
    const pick=async x=>{
        const key=scope+x.exerciseId;if(busy||no[key])return;setBusy(x.exerciseId);
        const r=await swapTodayLift(session,{slotId:lift.slotId,exerciseId:x.exerciseId,scope}).catch(()=>null);
        setBusy(null);
        if(r?.status==='today_lift_swapped')onDone(r);
        else setNo(n=>({...n,[key]:r?.why??'The engine couldn\'t make this swap.'}));
    };
    return h(Sheet,{title:'Swap '+lift.name,onClose},
        why&&h('p',{'data-swap-why':''},why),
        h(Segmented,{label:'What the swap changes',value:scope,onChange:v=>{if(!busy)setScope(v);},options:[{value:'today',label:'Today only'},{value:'program',label:'Also update program'}]}),
        h('p',{className:'nx-ed-small','data-swap-scope':scope},scope==='today'?'For this workout only, with the same sets. Your program stays as it is.':
            o?.mainLift?'For this workout and the same day in the rest of your program. Your other lifts stay the same.':
            o?.program===false?'This is the last week of the block with this lift, so there are no later weeks to change.':'For this workout and the same day in the rest of this block, with the same sets.'),
        scope==='program'&&o?.program===false?null:!o?h('p',{style:{color:'var(--osv)'}},'Finding lifts that fit…'):!o.options.length?h(Note,null,'No other lift does the same job with your equipment and time today.'):
        h(Grp,{label:'Lifts that fit, best match first'},o.options.map(x=>h(Li,{key:x.exerciseId,role:'button',tabIndex:0,'aria-disabled':busy?'true':undefined,'data-today-swap-to':x.exerciseId,
            style:{cursor:'pointer'},onClick:()=>void pick(x),title:x.name,
            sub:busy===x.exerciseId?'Swapping…':no[scope+x.exerciseId]??(x.planned?'Your program\'s lift':[x.muscle,lastText(x.last)].filter(Boolean).join(' · '))}))));
}
// The swap sheet and its Undo, for a screen that shows the next workout. With
// the preview open the message shows inside it (notice), where it covers nothing.
export function useTodaySwap({session,toast:app,inside,onRefresh}){
    const [lift,setLift]=useState(null),[notice,setNotice]=useState(null),toast=inside?setNotice:app;
    useEffect(()=>{if(!inside&&notice){app?.(notice);setNotice(null);}},[inside]);
    const done=r=>{setLift(null);onRefresh?.();
        toast?.({text:r.text,action:'Undo',onAction:async()=>{toast(null);const u=await swapTodayLift(session,r.undo).catch(()=>null);
            onRefresh?.();toast({text:u?.status==='today_lift_swapped'?r.from+' is back':u?.why??'Couldn\'t undo the swap.'});}});};
    return {onSwap:l=>{setNotice(null);setLift(l);},notice,onNoticeGone:()=>setNotice(null),sheet:lift&&h(TodaySwapSheet,{key:lift.slotId,session,lift,onClose:()=>setLift(null),onDone:done})};
}
