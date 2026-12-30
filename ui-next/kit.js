// ui-next kit: stateless presentation components copied from the definitive
// prototype boards (markup, sizes and icons match Main / WorkoutPrep). No
// engine imports, storage or training decisions here — screens pass plain
// view-model values in and callbacks out.
import {createElement as h,Fragment,useEffect,useRef} from 'react';

const svg=(size,kids,{fill='none',sw=2.2,...rest}={})=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill,stroke:fill==='none'?'currentColor':undefined,
    strokeWidth:sw,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,...rest},kids);
const p=d=>h('path',{d});
const ICONS={
    back:s=>svg(s,p('M15 6l-6 6 6 6')),chev:s=>svg(s,p('M9 6l6 6-6 6')),down:s=>svg(s,p('M6 9l6 6 6-6')),
    search:s=>svg(s,[h('circle',{key:1,cx:11,cy:11,r:7}),h('path',{key:2,d:'M20 20l-4-4'})]),
    star:s=>svg(s,p('M12 3l2.4 5.2L20 9l-4 4 1 5.6L12 16l-5 2.6L8 13 4 9l5.6-.8z')),
    trend:s=>svg(s,p('M4 17l6-6 4 4 6-8')),play:s=>svg(s,p('M8 5v14l11-7z'),{fill:'currentColor'}),
    more:s=>svg(s,[5,12,19].map(y=>h('circle',{key:y,cx:12,cy:y,r:2})),{fill:'currentColor'}),
    bolt:s=>svg(s,p('M13 3L5 14h6l-1 7 8-11h-6z')),info:s=>svg(s,p('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01')),
    warn:s=>svg(s,p('M12 3l10 18H2zM12 10v5M12 18h.01')),
    lift:s=>svg(s,p('M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12'),{sw:2.4}),
    today:(s,sw)=>svg(s,p('M3 11l9-7 9 7v9H3z'),{sw}),
    plan:(s,sw)=>svg(s,[h('rect',{key:1,x:4,y:5,width:16,height:15,rx:3}),h('path',{key:2,d:'M4 10h16M9 3v4M15 3v4'})],{sw}),
    progress:(s,sw)=>svg(s,p('M4 19l5-6 4 3 7-9'),{sw}),library:(s,sw)=>svg(s,p('M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12'),{sw}),
    you:(s,sw)=>svg(s,[h('circle',{key:1,cx:12,cy:8,r:4}),h('path',{key:2,d:'M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6'})],{sw}),
    // You's rows, as Android's (History, FitnessCenter, MonitorWeight, Healing, Calculate, Settings).
    history:(s,sw)=>svg(s,p('M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3'),{sw:sw??2}),
    scale:(s,sw)=>svg(s,[h('rect',{key:1,x:4,y:4,width:16,height:16,rx:4}),h('path',{key:2,d:'M8.5 9.5a5 5 0 0 1 7 0L13 12M12 12l-1.5-2.5'})],{sw:sw??2}),
    injury:(s,sw)=>svg(s,[h('rect',{key:1,x:2.5,y:8,width:19,height:8,rx:4,transform:'rotate(-45 12 12)'}),h('path',{key:2,d:'M10 12h.01M12 10h.01M14 12h.01M12 14h.01'})],{sw:sw??2}),
    tools:(s,sw)=>svg(s,[h('rect',{key:1,x:5,y:3,width:14,height:18,rx:3}),h('path',{key:2,d:'M8.5 7h7M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h3.5'})],{sw:sw??2}),
    settings:(s,sw)=>svg(s,[h('circle',{key:1,cx:12,cy:12,r:3}),h('path',{key:2,d:'M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1'})],{sw:sw??2}),
};
export function Icon({name,size=20,sw}){return (ICONS[name]??ICONS.info)(size,sw);}

export function Frame({nav,children}){return h('div',{className:'nx-frame','data-shell-nav':nav?'':undefined},h('div',{className:'nx-main'},children),nav);}
export function Scroll({children,deep=false}){return h('main',{className:'nx-scroll'+(deep?' deep':'')},h('div',{className:'nx-col'},children));}
// Detail header: back + emphasised title + sub (WorkoutPrep).
export function DetailBar({title,sub,onBack}){
    return h('header',{className:'nx-appbar'},
        h('button',{type:'button',className:'back','aria-label':'Back',onClick:onBack},h(Icon,{name:'back',size:24})),
        h('div',{style:{flex:1,minWidth:0}},h('h1',{className:'emph'},title),sub&&h('div',{className:'sub'},sub)));
}
export function Overline({children}){return h('div',{className:'ov',role:'heading','aria-level':2,style:{padding:'0 4px'}},children);}
// Tinted note card with optional icon title, body and outlined actions.
export function Note({tone,icon,title,children,actions}){
    return h('div',{className:'nx-note','data-tone':tone,role:tone==='ec'?'alert':undefined},
        (icon||title)&&h('div',{className:'head'},icon&&h(Icon,{name:icon,size:18}),title&&h('span',{className:'emph t'},title)),
        children&&h('div',{className:'body'},children),
        actions&&h('div',{className:'row'},actions));
}
export function OutlineButton({children,...rest}){return h('button',{type:'button',className:'nx-obtn',...rest},children);}
export function Grp({children,label}){return h('div',{className:'nx-grp',role:label?'list':undefined,'aria-label':label},children);}
export function Li({title,sub,trail,...rest}){
    return h('div',{className:'nx-li',role:'listitem',...rest},
        h('span',{className:'b'},h('span',{className:'t'},title),sub&&h('span',{className:'s'},sub)),
        trail&&h('span',{className:'r'},trail));
}
// multi: value is an array; tapping toggles membership (filter chips).
export function Chips({options,value,onChange,label,multi}){
    return h('div',{className:'nx-chips',role:multi?'group':'radiogroup','aria-label':label},options.map(o=>{const on=multi?value.includes(o.value):value===o.value;
        const tap=()=>onChange(multi?(on?value.filter(x=>x!==o.value):[...value,o.value]):o.value);
        return h('button',{key:String(o.value),type:'button',className:'nx-chip',role:multi?'checkbox':'radio','aria-checked':on?'true':'false',onClick:tap},
            h('span',null,(on?'✓ ':'')+o.label));}));
}
export function Segmented({options,value,onChange,label}){
    return h('div',{className:'nx-seg',role:'radiogroup','aria-label':label},options.map(o=>h('button',{key:String(o.value),type:'button',
        role:'radio','aria-checked':value===o.value?'true':'false',className:'num',onClick:()=>onChange(o.value)},o.label)));
}
export function Button({kind,full,children,...rest}){
    return h('button',{type:'button',...rest,className:'nx-btn','data-kind':kind,'data-full':full?'':undefined},children);
}
export function Bar({value,label}){return h('div',{className:'nx-bar',role:'progressbar','aria-label':label,'aria-valuenow':Math.round(value),'aria-valuemin':0,'aria-valuemax':100},h('i',{style:{width:value+'%'}}));}
export function Footer({children}){return h('div',{className:'nx-foot'},h('div',null,children));}
// fixed: only the list inside scrolls; what is around it (Start) stays in view.
export function Sheet({title,label,fixed,onClose,children}){
    useEffect(()=>{const k=e=>{if(e.key==='Escape')onClose?.();};addEventListener('keydown',k);return ()=>removeEventListener('keydown',k);},[onClose]);
    return h(Fragment,null,h('button',{type:'button',className:'nx-scrim','aria-label':'Close',onClick:onClose}),
        h('section',{className:'nx-sheet',role:'dialog','data-fixed':fixed?'':undefined,'aria-modal':'true','aria-label':label??title},
            onClose?h('button',{type:'button',className:'handle','aria-label':'Close',onClick:onClose}):h('div',{className:'handle'}),h('h2',{className:'disp'},title),children));
}
// A short message in the theme's own colors. It leaves by itself unless `stay`,
// and a swipe to either side puts it away sooner. A press that never travels
// sideways stays a press, so its button keeps working.
export function Snackbar({text,action,onAction,onClose,stay}){
    const bar=useRef(null),drag=useRef(null),close=useRef(onClose);close.current=onClose;
    useEffect(()=>{if(stay)return;const t=setTimeout(()=>close.current?.(),action?10000:6000);return ()=>clearTimeout(t);},[text,stay]);
    // An open sheet makes room for it at its foot (kit.css), so it covers nothing there.
    useEffect(()=>{const el=bar.current,root=el?.closest('.nx');if(!root||el.closest('.nx-sheet'))return;root.style.setProperty('--snack-h',el.offsetHeight+'px');return ()=>root.style.removeProperty('--snack-h');},[text]);
    const at=(x,ms)=>{const s=bar.current?.style;if(!s)return;s.transition=ms?`transform ${ms}ms ease-out,opacity ${ms}ms ease-out`:'none';s.transform=x?`translateX(${x}px)`:'';s.opacity=x?String(Math.max(.15,1-Math.abs(x)/bar.current.offsetWidth)):'';};
    const down=e=>{if(onClose&&e.isPrimary&&e.button===0)drag.current={id:e.pointerId,x:e.clientX,t:e.timeStamp,dx:0,on:false};};
    const move=e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;d.dx=e.clientX-d.x;
        if(!d.on&&Math.abs(d.dx)>8){d.on=true;bar.current.setPointerCapture?.(e.pointerId);}
        if(d.on)at(d.dx,0);};
    const end=e=>{const d=drag.current;drag.current=null;if(!d?.on)return;
        const far=Math.abs(d.dx),fast=far/Math.max(1,e.timeStamp-d.t)>.5;
        if(e.type==='pointerup'&&(far>96||far>32&&fast)){at(Math.sign(d.dx)*(bar.current.offsetWidth+24),160);setTimeout(()=>close.current?.(),160);}
        else at(0,160);};
    return h('div',{ref:bar,className:'nx-snack',role:'status',onPointerDown:down,onPointerMove:move,onPointerUp:end,onPointerCancel:end},h('span',{style:{flex:1}},text),
        action&&h('button',{type:'button',className:'act',onClick:onAction},action));
}
// Android navigation: a floating pill toolbar with a detached start/resume
// button on phones; a rail with that button on top at ≥840px.
export function NavBar({items,current,onGo,fab}){
    const fabEl=fab&&h('button',{type:'button',className:'nx-fab','aria-label':fab.active?'Resume workout':'Start workout','data-active':fab.active?'':undefined,
        'data-nav-fab':fab.active?'resume':'start',onClick:fab.onClick},h(Icon,{name:fab.active?'lift':'play',size:28}));
    return h('nav',{className:'nx-nav','aria-label':'Primary'},
        h('div',{className:'bar'},items.map(i=>{const on=current===i.id;
            return h('a',{key:i.id,href:'#'+i.id,'aria-current':on?'page':undefined,onClick:e=>{e.preventDefault();onGo(i.id);}},
                h('span',{className:'pill'},h(Icon,{name:i.icon,size:22,sw:on?2.2:1.8})),h('span',{className:'lbl'},i.label));})),
        fabEl);
}
