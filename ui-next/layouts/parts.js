// Shared pieces for the hand-built Android layouts (ui-next/layouts/*):
// the Material 3 Expressive badge shapes, the score ring and the wavy
// progress bar, drawn as SVG so they follow the palette variables.
import {createElement as h} from 'react';
import {Icon} from '../kit.js';

// Closed path for a shape in a size×size box. cookie9/cookie4: scalloped
// circles; clover4: four rounded lobes; sunny: eight soft points; pill: a
// rounded square.
export function shapePath(kind,size){
    const c=size/2,r=size/2;
    if(kind==='pill'){const k=size*0.3;return `M${k},0H${size-k}A${k},${k} 0 0 1 ${size},${k}V${size-k}A${k},${k} 0 0 1 ${size-k},${size}H${k}A${k},${k} 0 0 1 0,${size-k}V${k}A${k},${k} 0 0 1 ${k},0Z`;}
    const [n,depth]={cookie9:[9,0.075],cookie4:[4,0.12],clover4:[4,0.13],sunny:[8,0.09]}[kind]??[9,0.075];
    const pts=[];
    for(let i=0;i<=180;i++){const a=i/180*Math.PI*2-Math.PI/2,rr=r*(1-depth)+r*depth*Math.cos(n*(a+Math.PI/2));
        pts.push((c+rr*Math.cos(a)).toFixed(2)+','+(c+rr*Math.sin(a)).toFixed(2));}
    return 'M'+pts.join('L')+'Z';
}
export function Badge({shape='cookie9',size=42,bg='var(--pc)',fg='var(--opc)',children,label}){
    return h('span',{className:'nx-badge',style:{width:size,height:size,color:fg},role:label?'img':undefined,'aria-label':label,'aria-hidden':label?undefined:'true'},
        h('svg',{width:size,height:size,viewBox:`0 0 ${size} ${size}`,'aria-hidden':'true'},h('path',{d:shapePath(shape,size),fill:bg})),
        h('span',{className:'in'},children));
}
// Score ring: value 0–100, or null for "—".
export function Ring({value,size=64,stroke=7,text,track='var(--schh)',color='var(--p)',fg='inherit',label}){
    const r=(size-stroke)/2,c=2*Math.PI*r,v=value===null||value===undefined?0:Math.max(0,Math.min(100,value));
    return h('span',{className:'nx-ring',style:{width:size,height:size,color:fg},role:'img','aria-label':label},
        h('svg',{width:size,height:size,viewBox:`0 0 ${size} ${size}`,'aria-hidden':'true'},
            h('circle',{cx:size/2,cy:size/2,r,fill:'none',stroke:track,strokeWidth:stroke}),
            v>0&&h('circle',{cx:size/2,cy:size/2,r,fill:'none',stroke:color,strokeWidth:stroke,strokeLinecap:'round',
                strokeDasharray:(c*v/100).toFixed(1)+' '+c.toFixed(1),transform:`rotate(-90 ${size/2} ${size/2})`})),
        h('span',{className:'in mono'},text??(value===null||value===undefined?'—':String(Math.round(value)))));
}
// Wavy bar: the filled part waves, the rest is a flat track.
export function Wavy({progress,height=12,label}){
    const W=320,p=Math.max(0,Math.min(1,progress||0)),x1=p*W,y=height/2,a=height/4;
    let d='M0,'+y.toFixed(1);for(let x=2;x<=x1;x+=2)d+=' L'+x+','+(y+a*Math.sin(x/18*2*Math.PI)).toFixed(2);
    return h('svg',{className:'nx-wavy',viewBox:`0 0 ${W} ${height}`,preserveAspectRatio:'none',height,role:'progressbar',
        'aria-valuenow':Math.round(p*100),'aria-valuemin':0,'aria-valuemax':100,'aria-label':label},
        p>0&&h('path',{d,fill:'none',stroke:'var(--p)',strokeWidth:4,strokeLinecap:'round',vectorEffect:'non-scaling-stroke'}),
        x1+10<W&&h('path',{d:`M${Math.min(W,x1+10)},${y} L${W},${y}`,fill:'none',stroke:'var(--schh)',strokeWidth:4,strokeLinecap:'round',vectorEffect:'non-scaling-stroke'}));
}
// Grouped rows (outer corners 24, inner 6), Android's groupedCardShape. The rows are
// buttons, and stay buttons to a screen reader.
export function Group({children,label}){return h('div',{className:'nx-gr',role:'group','aria-label':label},children);}
export function ActionRow({badge,icon,title,sub,trail,onClick,danger}){
    return h('button',{type:'button',className:'nx-arow',onClick},
        h('span',{className:'bdg','data-danger':danger?'':undefined,'data-icon':icon?'':undefined},icon?h(Icon,{name:icon,size:20}):badge),
        h('span',{className:'b'},h('span',{className:'t'},title),sub&&h('span',{className:'s'},sub)),
        trail&&h('span',{className:'r'},trail),
        h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':'true',className:'chev'},h('path',{d:'M9 6l6 6-6 6'})));
}
export function Header({title,children}){
    return h('header',{className:'nx-top'},h('div',null,h('h1',{className:'disp'},title)),children&&h('div',{className:'acts'},children));
}
export const gear=h('svg',{width:22,height:22,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':'true'},
    h('circle',{cx:12,cy:12,r:3}),h('path',{d:'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'}));

// Blocks the size of what is coming, while a screen's numbers are read. Never
// zeros, dashes or "nothing yet" before the answer is known.
export function Waiting({label='Loading',heights=[120,96,96]}){
    return h('div',{className:'nx-wait',role:'status','aria-label':label},heights.map((x,i)=>h('i',{key:i,style:{height:x}})));
}
