// ui-next kit: stateless presentation components that mirror the definitive
// prototype boards. No engine imports, storage, or training decisions here —
// screens pass plain view-model values in and callbacks out.
import {createElement as h,Fragment,useEffect,useId} from 'react';

const cx=(...a)=>a.filter(Boolean).join(' ');

export function Frame({nav,children}){
    return h('div',{className:'nx-frame'},h('div',{className:'nx-main'},children),nav);
}
export function AppBar({title,sub,onBack,actions}){
    return h('header',{className:cx('nx-appbar',onBack&&'deep')},
        onBack&&h(IconButton,{icon:'back',label:'Back',onClick:onBack}),
        h('div',{style:{flex:1,minWidth:0}},h('h1',{className:'t-disp t-headline'},title),sub&&h('p',{className:'t-small t-mute'},sub)),
        actions);
}
export function Scroll({children,wide=false}){
    return h('main',{className:'nx-scroll'},wide?children:h('div',{className:'nx-col'},children));
}
export function Card({tone,hero=false,children,className,...rest}){
    return h('section',{...rest,'data-tone':tone,className:cx('nx-card',hero&&'nx-hero',className)},children);
}
export function Overline({children}){return h('div',{className:'t-over',style:{padding:'0 4px'}},children);}
export function Group({children,label}){return h('div',{className:'nx-group',role:label?'group':undefined,'aria-label':label},children);}
export function Row({title,sub,lead,trail,onClick,state,...rest}){
    const inner=[lead&&h('span',{key:'l',className:'lead'},lead),
        h('span',{key:'b',className:'body'},h('span',{className:'title'},title),sub&&h('span',{className:'sub'},sub)),
        trail!==undefined?h('span',{key:'t',className:'trail'},trail):onClick&&h('span',{key:'t',className:'trail'},h(Icon,{name:'chev',size:18}))];
    return onClick?h('button',{...rest,type:'button',className:'nx-row tap',onClick,'data-state':state},inner):
        h('div',{...rest,className:'nx-row','data-state':state},inner);
}
export function Button({kind='filled',size,full,icon,children,...rest}){
    return h('button',{type:'button',...rest,className:'nx-btn','data-kind':kind,'data-size':size,'data-full':full?'':undefined},
        icon&&h(Icon,{name:icon,size:18}),children);
}
export function IconButton({icon,label,tone,onClick,...rest}){
    return h('button',{type:'button',...rest,className:'nx-ibtn','data-tone':tone,'aria-label':label,title:label,onClick},h('span',null,h(Icon,{name:icon,size:22})));
}
export function Chips({options,value,onChange,label,multi=false}){
    return h('div',{className:'nx-chips',role:multi?'group':'radiogroup','aria-label':label},
        options.map(o=>{const on=multi?value.includes(o.value):value===o.value;
            return h('button',{key:String(o.value),type:'button',className:'nx-chip',role:multi?'checkbox':'radio','aria-checked':on?'true':'false',
                disabled:o.disabled,onClick:()=>onChange(o.value)},h('span',null,on&&!multi?'✓ ':'',o.label));}));
}
export function Segmented({options,value,onChange,label}){
    return h('div',{className:'nx-seg',role:'radiogroup','aria-label':label},
        options.map(o=>h('button',{key:o.value,type:'button',role:'radio','aria-checked':value===o.value?'true':'false',onClick:()=>onChange(o.value)},o.label)));
}
export function Metrics({items}){
    return h('dl',{className:'nx-metrics'},items.map(([v,l])=>h('div',{key:l},h('dt',null,l),h('dd',{className:'t-disp num'},v))));
}
export function Facts({items}){
    return h('dl',{className:'nx-dl'},items.map(([k,v])=>h('div',{key:k},h('dt',null,k),h('dd',{className:'num'},v))));
}
export function NumberField({label,value,unit,onChange,...rest}){
    const id=useId();
    return h('div',{className:'nx-field'},h('label',{htmlFor:id},label+(unit?' · '+unit:'')),
        h('input',{id,inputMode:'decimal',value,onFocus:e=>e.target.select(),onChange:e=>onChange(e.target.value),...rest}));
}
export function Tag({tone,children}){return h('span',{className:'nx-tag','data-tone':tone},children);}
export function Bar({value}){return h('div',{className:'nx-bar',role:'progressbar','aria-valuenow':Math.round(value),'aria-valuemin':0,'aria-valuemax':100},h('i',{style:{width:Math.max(0,Math.min(100,value))+'%'}}));}
export function Banner({tone='tc',icon='info',title,children,actions}){
    return h(Card,{tone,role:tone==='ec'?'alert':'status'},
        h('div',{style:{display:'flex',gap:10,alignItems:'flex-start'}},h(Icon,{name:icon,size:20}),
            h('div',{style:{flex:1,display:'flex',flexDirection:'column',gap:4}},title&&h('strong',{className:'t-emph t-title-m'},title),children&&h('div',{className:'t-body'},children))),
        actions&&h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},actions));
}
export function WeekStrip({days}){
    return h('div',{className:'nx-week',role:'list'},days.map(d=>h('div',{key:d.key,role:'listitem','data-k':d.kind,'aria-label':d.aria},d.label,h('b',null,d.mark??'·'))));
}
export function Sheet({title,sub,onClose,children,foot}){
    useEffect(()=>{const k=e=>{if(e.key==='Escape')onClose?.();};addEventListener('keydown',k);return ()=>removeEventListener('keydown',k);},[onClose]);
    return h(Fragment,null,h('div',{className:'nx-scrim',onClick:onClose}),
        h('section',{className:'nx-sheet',role:'dialog','aria-modal':'true','aria-label':title},
            h('div',{className:'handle'}),
            h('div',{className:'head'},h('div',{style:{flex:1}},h('h2',{className:'t-emph t-title'},title),sub&&h('p',{className:'t-small t-mute'},sub)),
                onClose&&h(IconButton,{icon:'close',label:'Close',onClick:onClose})),
            h('div',{className:'content'},children),foot&&h('div',{className:'nx-foot'},foot)));
}
export function Snackbar({text,action,onAction,onClose}){
    useEffect(()=>{const t=setTimeout(()=>onClose?.(),6000);return ()=>clearTimeout(t);},[text]);
    return h('div',{className:'nx-snack',role:'status'},h('span',{style:{flex:1}},text),action&&h(Button,{kind:'text',size:'s',onClick:onAction},action));
}
export function Footer({children}){return h('div',{className:'nx-foot'},children);}
export function NavBar({items,current,onGo}){
    return h('nav',{className:'nx-nav','aria-label':'Primary'},items.map(i=>h('a',{key:i.id,href:'#'+i.id,'aria-current':current===i.id?'page':undefined,
        onClick:e=>{e.preventDefault();onGo(i.id);}},h('span',{className:'pill'},h(Icon,{name:i.icon,size:22})),i.label)));
}
const P={back:'M15 6l-6 6 6 6',chev:'M9 6l6 6-6 6',close:'M6 6l12 12M18 6L6 18',check:'M5 12l5 5 9-10',plus:'M12 5v14M5 12h14',
    play:'M7 5l12 7-12 7z',info:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01',warn:'M12 3l10 18H2zM12 10v5M12 18h.01',
    today:'M3 11l9-7 9 7v9H3zM9 20v-6h6v6',plan:'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',progress:'M4 19l5-6 4 3 7-9',
    library:'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12',you:'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-4 4-6 8-6s7 2 8 6',
    clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',gym:'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12',lock:'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
    more:'M12 5h.01M12 12h.01M12 19h.01',search:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4'};
export function Icon({name,size=20}){
    return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:P[name]??P.info}));
}
