// Swap a lift right from Today or its preview, for that workout alone
// (rewrite-engine/today-swap.mjs). Haiden, Dec 29: "The ai studio one has the
// ability to swap from the today screen." Android: TodaySwapButton and the same list.
import {createElement as h,Fragment,useState,useEffect} from 'react';
import {Sheet,Note,Grp,Li} from '../kit.js';
import {todaySwapOptions,swapTodayLift} from '../../rewrite-engine/today-swap-host.mjs';

const icon=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
    h('path',{d:'M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7'}));
export function SwapButton({lift,onSwap}){
    return h('button',{type:'button',className:'nx-swap','data-today-swap':lift.slotId,'aria-label':'Swap '+lift.name+' for this workout',onClick:()=>onSwap(lift)},icon);
}
const lastText=l=>l?'last '+(l.load>0?l.load+' '+l.unit+' × '+l.reps:l.reps+' reps'):'new to you';
export function TodaySwapSheet({session,lift,onClose,onDone}){
    const [o,setO]=useState(null),[no,setNo]=useState({}),[busy,setBusy]=useState(null);
    useEffect(()=>{let live=true;todaySwapOptions(session,{slotId:lift.slotId}).then(x=>{if(live)setO(x);}).catch(()=>{if(live)setO({options:[]});});return ()=>{live=false;};},[]);
    const pick=async x=>{
        if(busy||no[x.exerciseId])return;setBusy(x.exerciseId);
        const r=await swapTodayLift(session,{slotId:lift.slotId,exerciseId:x.exerciseId}).catch(()=>null);
        setBusy(null);
        if(r?.status==='today_lift_swapped')onDone(r);
        else setNo(n=>({...n,[x.exerciseId]:r?.why??'The engine couldn\'t make this swap.'}));
    };
    return h(Sheet,{title:'Swap '+lift.name,onClose},
        h('p',{className:'nx-ed-small'},'For this workout only, with the same sets. Your program stays as it is.'),
        !o?h('p',{style:{color:'var(--osv)'}},'Finding lifts that fit…'):!o.options.length?h(Note,null,'No other lift does the same job with your equipment and time today.'):
        h(Grp,{label:'Lifts that fit, best match first'},o.options.map(x=>h(Li,{key:x.exerciseId,role:'button',tabIndex:0,'aria-disabled':busy?'true':undefined,'data-today-swap-to':x.exerciseId,
            style:{cursor:'pointer'},onClick:()=>void pick(x),title:x.name,
            sub:busy===x.exerciseId?'Swapping…':no[x.exerciseId]??(x.planned?'Your program\'s lift':[x.muscle,lastText(x.last)].filter(Boolean).join(' · '))}))));
}
// The swap sheet and its Undo, for a screen that shows the next workout.
export function useTodaySwap({session,toast,onRefresh}){
    const [lift,setLift]=useState(null);
    const done=r=>{setLift(null);onRefresh?.();
        toast?.({text:r.text,action:'Undo',onAction:async()=>{toast(null);const u=await swapTodayLift(session,r.undo).catch(()=>null);
            onRefresh?.();toast({text:u?.status==='today_lift_swapped'?r.from+' is back':u?.why??'Couldn\'t undo the swap.'});}});};
    return {onSwap:setLift,sheet:lift&&h(TodaySwapSheet,{key:lift.slotId,session,lift,onClose:()=>setLift(null),onDone:done})};
}
