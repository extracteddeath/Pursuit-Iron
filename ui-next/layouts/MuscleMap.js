// The muscle map on Progress › Volume: tap a muscle on the body, or in the list
// under it, for its lifts and this week's sets. Everything shown comes from
// rewrite-engine/muscle-map-view.mjs, as on Android.
import {TermChips} from '../screens/terms.js';
import {setsWithCredit} from '../../rewrite-engine/muscle-rows.mjs';
import {createElement as h} from 'react';
import {Sheet} from '../kit.js';

// Where a muscle stands: none dark, under amber, in range green, over red;
// trained with no range of its own in the primary color. The week so far uses
// the same colors against the days done (rewrite-engine/muscle-map-view.mjs).
const FILL={none:'var(--schh)',low:'var(--amb)',ok:'var(--suc)',high:'var(--err)',some:'color-mix(in srgb,var(--p) 70%,var(--schh))'};
const n1=n=>String(Math.round(n*10)/10),n0=n=>String(Math.round(n));

export function MuscleMap({map,mode,setMode,onOpen}){
    if(map?.status!=='muscle_map_ready')return h('section',{className:'nx-wk'},h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Muscle map')),h('div',{className:'nx-empty'},'Your weekly sets can’t be read right now.'));
    const side=map.hasPlan&&mode!=='done'?'planned':'done',of=k=>map.muscles.find(m=>m.key===k)[side];
    const rows=map.muscles,used=new Set(map.muscles.map(m=>m[side].level));
    const levels=(side==='done'?map.doneLevels??map.levels:map.levels).filter(l=>used.has(l.id));
    const top=Math.max(1,...rows.map(m=>Math.max(m[side].sets,m.range?.max??0,m.done.soFar??0)))*1.05,pct=n=>(Math.min(n,top)/top*100).toFixed(1)+'%';
    const right=m=>side==='planned'?(m.range?setsWithCredit(m.planned.direct,m.planned.credited)+' / '+n0(m.range.min)+'–'+n0(m.range.max):setsWithCredit(m.planned.direct,m.planned.credited)):
        m.done.soFar!=null?n1(m.done.sets)+' / '+n1(m.done.soFar):n1(m.done.sets);
    return h('section',{className:'nx-wk','data-muscle-map':side},
            h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Muscle map'),h('span',{className:'s'},'Tap a muscle')),
            map.hasPlan&&h('div',{className:'nx-seg',role:'radiogroup','aria-label':'Sets to show'},[['planned',map.plannedLabel],['done',map.doneLabel]].map(([k,t])=>
                h('button',{key:k,type:'button',role:'radio','aria-checked':side===k?'true':'false',onClick:()=>setMode(k)},t))),
            h('div',{className:'nx-body'},map.figures.map(f=>h('figure',{key:f.id},
                h('svg',{viewBox:`0 0 ${map.width} ${map.height}`,role:'img','aria-label':f.label+' of the body. The same muscles are listed below.'},
                    f.outline.map((d,i)=>h('path',{key:i,d,fill:'var(--sch)'})),
                    f.muscles.map(r=>h('g',{key:r.key,'data-muscle':r.key,'data-level':of(r.key).level,onClick:()=>onOpen(r.key),style:{cursor:'pointer'}},h('title',null,map.muscles.find(x=>x.key===r.key).label),
                        r.paths.map((d,i)=>h('path',{key:i,d,fill:FILL[of(r.key).level],stroke:'var(--s)',strokeWidth:.6,strokeLinejoin:'round'}))))),
                h('figcaption',null,f.label)))),
            h('div',{className:'nx-body-key'},levels.map(l=>h('span',{key:l.id},h('i',{style:{background:FILL[l.id]}}),l.label)),
                h('span',{key:'rng'},h('i',{className:'rng'}),'Weekly range'),side==='done'&&map.hasPlan&&h('span',{key:'tick'},h('i',{className:'tick'}),'Planned for the days done')),
            h('div',{className:'nx-mmap'},rows.map(x=>h('button',{key:x.key,type:'button',className:'row','data-row':x.key,onClick:()=>onOpen(x.key),'aria-label':x.label+', '+x[side].text},h('span',{className:'m'},x.label),
                h('span',{className:'bar'},
                    x.range&&h('i',{className:'rng',style:{left:pct(x.range.min),width:`calc(${pct(x.range.max)} - ${pct(x.range.min)})`}}),
                    h('b',{style:{width:pct(x[side].sets),background:FILL[x[side].level]}}),
                    side==='done'&&x.done.soFar>0&&h('i',{className:'tick',style:{left:pct(x.done.soFar)}})),
                h('span',{className:'t mono'},right(x))))),
            side==='done'&&map.hasPlan&&h('div',{className:'nx-foot-note'},map.daysDone?'Each muscle against what your program had for the '+(map.daysDone===1?'day':map.daysDone+' days')+' you’ve done this week.':'No day of your program done yet this week.'),
            h('div',{className:'nx-foot-note'},map.note),
            h(TermChips,{ids:['weekly_range','direct_sets']}));
}
// The tapped muscle: its lifts this week, planned and done. A lift opens its details.
export function MuscleSheet({map,open,onOpen,onLift}){
    const m=open&&map?.muscles?.find(x=>x.key===open);
    return m?h(Sheet,{title:m.label,onClose:()=>onOpen(null)},
            [m.planned&&[map.plannedLabel,m.planned,'No lift in this week of your program trains it.'],[map.doneLabel,m.done,'Nothing logged for it yet this week.']].filter(Boolean).map(([title,s,none])=>
                h('section',{key:title,className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':3},title),h('span',{className:'s'},s.text)),
                    s.lifts.length?h('div',{className:'nx-gr'},s.lifts.map((l,i)=>h('button',{key:i,type:'button',className:'nx-note',onClick:()=>onLift(l.exerciseId)},
                        h('span',{className:'t'},l.name),h('span',{className:'s'},l.text)))):h('div',{className:'nx-empty'},none)))):null;
}
