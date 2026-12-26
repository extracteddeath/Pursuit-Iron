// Exercise info sheet for the workout logger, laid out like the AI Studio
// Android lift sheet: Overview (today's prescription, strength level, totals,
// warm-up calculator, today's options), Charts (e1RM / volume / rep ranges,
// best marks, best weight by rep count), History and About. Values come from
// adapters/Workout.js (liftInfo) and models/lift-info.mjs; nothing here
// computes training numbers.
import {createElement as h,Fragment} from 'react';
import {Sheet} from '../kit.js';
import {Ring,Wavy} from './parts.js';

const seg=(items,label)=>h('div',{className:'nx-seg',role:'tablist','aria-label':label},
    items.map(t=>h('button',{key:t.t,type:'button',role:'tab','aria-selected':t.on?'true':'false','aria-checked':t.on?'true':'false',onClick:t.go},t.t)));
const chips=(items,label)=>h('div',{className:'nx-chips',role:'radiogroup','aria-label':label},
    items.map(c=>h('button',{key:c.t,type:'button',className:'nx-chip',role:'radio','aria-checked':c.on?'true':'false',onClick:c.go},h('span',null,c.t))));
const tile=(v,l,s)=>h('div',{key:l,className:'tile'},h('div',{className:'v mono'},v),h('div',{className:'l'},l),s&&h('div',{className:'s'},s));

function Line({pts,aria}){
    if(pts.length<2)return null;
    const W=420,H=150,lo=Math.min(...pts.map(p=>p.v)),hi=Math.max(...pts.map(p=>p.v)),span=hi-lo||1;
    const xy=pts.map((p,i)=>[Math.round(8+i*(W-16)/(pts.length-1)),Math.round(H-12-(p.v-lo)/span*(H-30))]);
    const line=xy.map(p=>p.join(',')).join(' ');
    return h('svg',{viewBox:`0 0 ${W} ${H}`,className:'chart',role:'img','aria-label':aria},
        h('path',{d:'M'+xy.map(p=>p.join(',')).join(' L')+` L${xy.at(-1)[0]},${H} L${xy[0][0]},${H} Z`,fill:'color-mix(in srgb,var(--p) 14%,transparent)'}),
        h('polyline',{points:line,fill:'none',stroke:'var(--p)',strokeWidth:3,strokeLinejoin:'round',strokeLinecap:'round'}),
        xy.map(([x,y],i)=>h('circle',{key:i,cx:x,cy:y,r:i===xy.length-1?5:3,fill:'var(--p)'})));
}
function Bars({items,aria}){
    const hi=Math.max(1,...items.map(b=>b.v));
    return h('div',{className:'bars',role:'img','aria-label':aria},items.map(b=>h('div',{key:b.label,className:'col'},
        h('span',{className:'n mono'},b.v),h('span',{className:'track'},h('b',{style:{height:Math.max(4,Math.round(b.v/hi*100))+'%'}})),h('span',{className:'l'},b.label))));
}

function Overview(v){
    const L=v.level;
    return h(Fragment,null,
        h('section',{className:'card rx'},
            h('div',{className:'top'},h('span',{className:'big emph'},v.rx),h('span',{className:'rest'},'Rest '+v.rest)),
            h('div',{className:'prog'},h('div',{className:'b'},h('span',{className:'t'},v.progLbl),v.progDesc&&h('span',{className:'s'},v.progDesc)),
                h('button',{type:'button',className:'nx-btn','data-kind':'tonal',onClick:v.openProg},'Change')),
            v.whyRows.length>0&&h('button',{type:'button',className:'why','aria-expanded':v.whyOpen?'true':'false',onClick:v.toggleWhy},
                h('span',null,'Why this prescription'),h('span',{className:'chev',style:{transform:v.whyOpen?'rotate(90deg)':'none'}},'›')),
            v.whyOpen&&h('div',{className:'kv'},v.whyRows.map(r=>h('div',{key:r.k},h('span',null,r.k),h('span',{className:'mono'},r.v))),
                v.whyText&&h('p',null,v.whyText))),
        h('section',{className:'card lvl'},
            L.ready?h(Fragment,null,
                h('div',{className:'row'},h(Ring,{value:L.score,size:72,stroke:8,label:'Strength score '+L.score+' of 100'}),
                    h('div',{className:'b'},h('span',{className:'t'},L.level+(L.ratio!=null?' · '+L.ratio.toFixed(2)+'× BW':'')),
                        h('span',{className:'s'},'Est. 1RM '+v.n0(L.e1rm)+' '+L.unit+(L.cross?' · as '+v.refName:'')))),
                L.next?h(Fragment,null,h('div',{className:'nxt'},h('span',null,'Progress to '+L.next.level),h('span',{className:'mono'},'+'+L.next.toGo+' '+L.unit+' to go')),
                    h(Wavy,{progress:L.within,label:'Progress to '+L.next.level})):h('div',{className:'s'},'Top level reached.'),
                h('div',{className:'foot'},'Pursuit strength levels: a benchmark by bodyweight, not a population percentile.')):
                h('div',{className:'s'},v.levelWhy)),
        v.extras,
        h('div',{className:'tiles three'},tile(v.n0(v.stats.sets),'Sets logged'),tile(v.big(v.stats.tonnage),'Tonnage',v.unit),tile(v.stats.avgReps??'—','Avg reps')),
        v.warm&&h('section',{className:'card warm'},
            h('div',{className:'hd'},h('span',{className:'emph'},'Warm-up calculator'),h('span',{className:'s'},v.warm.gear)),
            h('div',{className:'step'},h('button',{type:'button','aria-label':'Lighter',onClick:v.warm.down,disabled:!v.warm.down},'−'),
                h('span',{className:'mono'},v.warm.w),h('button',{type:'button','aria-label':'Heavier',onClick:v.warm.up,disabled:!v.warm.up},'+')),
            seg(v.warm.presets,'Warm-up preset'),
            v.warm.rows.length?h('div',{className:'nx-gr'},v.warm.rows.map((r,i)=>h('div',{key:i,className:'wrow'},
                h('span',{className:'k mono'},'W'+(i+1)),h('span',{className:'b'},h('span',{className:'t'},r.t),h('span',{className:'s'},r.s)),
                h('span',{className:'v mono'},r.v)))):h('div',{className:'s'},v.warm.none)),
        v.acts.length>0&&h('section',{className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph'},'Today')),
            h('div',{className:'nx-gr'},v.acts.map(a=>h('button',{key:a.t,type:'button',className:'act',onClick:a.go,style:{color:a.fg}},
                h('span',{className:'t'},a.t),h('span',{className:'s'},a.d))))));
}
function Charts(v){
    const c=v.chart;
    return h(Fragment,null,
        h('section',{className:'card'},
            h('div',{className:'hd'},h('span',{className:'emph'},'Performance analytics'),h('span',{className:'s'},c.sub)),
            seg(c.tabs,'Chart'),
            c.kind==='bars'?h(Bars,{items:c.bars,aria:c.aria}):c.pts.length>1?h(Fragment,null,h(Line,{pts:c.pts,aria:c.aria}),
                h('div',{className:'axis'},h('span',null,c.from),h('span',null,c.to))):h('div',{className:'s'},c.empty)),
        h('div',{className:'tiles'},v.tiles.map(t=>tile(t.v,t.l,t.s))),
        h('section',{className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph'},'Best weight by rep count'),h('span',{className:'s'},'All-time, this equipment')),
            v.repMax.length?h('div',{className:'nx-gr'},v.repMax.map(r=>h('div',{key:r.label,className:'rm'},
                h('span',{className:'k mono'},r.label),h('span',{className:'v mono'},r.v),h('span',{className:'s'},r.at)))):h('div',{className:'s'},'Log a working set to start your rep records.')));
}
function History(v){
    return v.hist.length?h('div',{className:'nx-gr'},v.hist.map(x=>h('div',{key:x.k,className:'hrow'},
        h('div',{className:'r1'},h('span',{className:'t'},x.d),h('span',{className:'mono'},x.e)),
        h('div',{className:'s mono'},x.sets),h('div',{className:'s'},x.vol)))):h('div',{className:'nx-empty'},'No sessions of this lift on this equipment yet.');
}
function About(v){
    return h(Fragment,null,
        h('section',{className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph'},'Muscles')),
            h('div',{className:'nx-mchips'},v.mus.map(m=>h('span',{key:m.t,style:{background:m.bg,color:m.fg}},m.t))),
            h('div',{className:'s'},'Filled: direct work. Outlined: secondary.')),
        v.equip&&h('section',{className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph'},'Equipment')),h('div',{className:'s'},v.equip)),
        h('section',{className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph'},'Pinned note')),
            h('div',{className:'s'},v.pin||'No notes showing. A note can stay for good, until your next session, or while an injury is open.'),
            h('button',{type:'button',className:'nx-btn','data-kind':'out',onClick:v.openPin},v.pin?'Edit notes':'Add a note')),
        h('button',{type:'button',className:'nx-btn','data-kind':'tonal',onClick:v.openNotes},'Notes for this workout'));
}

export function LiftInfo(v){
    return h(Sheet,{title:v.title,label:v.title+' details',onClose:v.close},
        h('div',{className:'nx-lift','data-lift-info':''},
            v.sub&&h('div',{className:'sub'},v.sub),
            seg(v.tabs,'Exercise details'),
            v.loading&&h('div',{className:'s'},'Loading your history…'),
            v.err&&h('div',{className:'s err'},v.err),
            v.tab==='overview'&&Overview(v),v.tab==='charts'&&Charts(v),v.tab==='history'&&History(v),v.tab==='about'&&About(v)));
}
