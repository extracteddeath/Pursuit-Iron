// The workout before it starts, or as far as it has got: its time, each lift's
// time and rest, and a shorter version for less time. Every number is the
// engine's (rewrite-engine/session-preview.mjs).
import {TermChips} from './terms.js';
import {createElement as h,useState,useEffect} from 'react';
import {Icon,Sheet,Snackbar} from '../kit.js';
import {SwapButton,swapIcon} from './today-swap.js';
import {readSessionPreview} from '../../rewrite-engine/session-preview.mjs';

export const mins=s=>Math.ceil(s/60);
export const restText=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
export const doneAround=(s,now=Date.now())=>'Done around '+new Date(now+s*1000).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const NOTE={fits:()=>'all of it',shorter:l=>l.sets+' sets',too_short:()=>'too short',unavailable:()=>'not available'};

// The next workout's times, and its shorter versions once `minutes` asks for them.
export function useSessionPreview(session,key,minutes){
    const [got,setGot]=useState(null),ask=JSON.stringify([key,minutes]);
    useEffect(()=>{
        let live=true;
        if(key)readSessionPreview(session,{minutes,live:()=>live}).then(r=>{if(live)setGot({key,ask,r});}).catch(()=>{});
        return ()=>{live=false;};
    },[session,ask]);
    return got?.key===key&&got.r?.status==='preview_ready'?{...got.r,complete:got.ask===ask}:null;
}

// progress: the workout under way (workoutProgress), else null.
export function SessionPreview({title,preview,progress,rows,canStart,onStart,onSwap,onClose,notice,onNoticeGone}){
    const [pick,setPick]=useState(null);
    const length=!progress&&preview?.lengths.find(l=>l.minutes===pick&&l.status==='shorter')||null;
    const swaps=!progress&&!!onSwap&&rows.some(r=>r.swap);
    const seconds=length?.seconds??preview?.seconds,sets=progress?progress.sets:length?.sets??preview?.sets;
    return h(Sheet,{title,label:'Session preview',fixed:true,onClose},
        h('div',{className:'nx-prev-sum'},
            h('div',null,h('div',{className:'disp num'},progress?progress.done+' of '+progress.sets:seconds?mins(seconds)+' min':'…'),
                h('div',null,progress?'working sets done':(sets??'…')+' working sets · '+rows.filter(r=>length?.keep[r.slotId]!==0).length+' exercises')),
            !progress&&seconds&&h('div',{style:{textAlign:'right'}},doneAround(seconds))),
        !progress&&h('div',null,
            h('div',{className:'ov',style:{marginBottom:8}},'Time available'),
            h('div',{className:'nx-prev-times',role:'radiogroup','aria-label':'Time available'},[null,45,30,20].map(m=>{
                const l=m&&preview?.lengths.find(x=>x.minutes===m),on=pick===m;
                return h('button',{key:String(m),type:'button',role:'radio','aria-checked':on?'true':'false',disabled:m!==null&&l?.status!=='shorter',onClick:()=>setPick(m)},
                    h('b',null,m?m+' min':'Full'),h('span',null,m?(l?NOTE[l.status](l):'…'):preview?'~'+mins(preview.seconds)+' min':'…'));}))),
        swaps&&h('div',{className:'hint','data-swap-hint':''},'Tap ',swapIcon(16),' to swap a lift.',rows.some(r=>r.main&&!r.swap)&&' Main lifts stay the same all program, so their weights can build. To train others, pick them under Strength lifts in a new program.'),
        h('div',{className:'nx-prev-list',role:'list'},rows.map(r=>{
            const p=preview?.lifts.find(x=>x.slotId===r.slotId),keep=length?.keep[r.slotId];
            const main=swaps&&r.main&&!r.swap;
            return h('div',{key:r.slotId,role:'listitem','data-main':main?'':undefined,'data-swaps':swaps?'':undefined,'data-out':keep===0||progress&&!r.sets?'':undefined},
                h('span',{className:'n num'},r.n),
                h('div',{style:{minWidth:0}},h('div',{className:'name'},r.name),!progress&&r.swapped&&h('div',{className:'tag'},'In for '+r.swapped+' this workout'),main&&h('div',{className:'tag'},'Main lift, stays in your program'),
                    h('div',{className:'tag num'},progress?!r.sets?'Left out today':r.done+'/'+r.sets+' done'+(r.next?' · next '+r.next:''):
                        keep===0?'Left out today':keep!=null&&p&&keep<p.sets?keep+' of '+p.sets+' sets':r.dose+(p?.rir!=null?' · '+p.rir+' RIR':''))),
                p&&keep!==0&&h('div',{className:'r num'},(keep==null||keep===p.sets)&&h('b',null,'~'+mins(p.seconds)+' min'),h('span',null,'rest '+restText(p.restSeconds))),
                !progress&&onSwap&&r.swap&&h(SwapButton,{lift:r,onSwap}));})),
        !progress&&h(TermChips,{ids:['rir','rest']}),
        length&&h('div',{className:'hint'},'Today only. Keeps your main lifts and focus muscles first, with the same rest.'),
        // What a swap made here just did, above Start as on Android.
        notice&&!progress&&h(Snackbar,{key:notice.text,...notice,onClose:onNoticeGone}),
        h('button',{type:'button',className:'nx-btn',disabled:!canStart,onClick:()=>onStart(length?.minutes??null)},h(Icon,{name:'play',size:20}),
            progress?'Resume workout':length?'Start '+length.minutes+'-minute workout':'Start workout'));
}
