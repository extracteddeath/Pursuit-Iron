// The muscle map on Progress › Volume: tap a muscle on the body, or in the list
// under it, for its lifts and this week's sets. Everything shown comes from
// rewrite-engine/muscle-map-view.mjs, as on Android.
import {createElement as h} from 'react';
import {Sheet} from '../kit.js';

const FILL={none:'var(--schh)',low:'color-mix(in srgb,var(--p) 38%,var(--schh))',some:'color-mix(in srgb,var(--p) 62%,var(--schh))',ok:'var(--p)',high:'var(--gold,#E0A030)'};

export function MuscleMap({map,mode,setMode,onOpen}){
    if(map?.status!=='muscle_map_ready')return h('section',{className:'nx-wk'},h('div',{className:'hd'},h('span',{className:'emph'},'Muscle map')),h('div',{className:'nx-empty'},'Your weekly sets can’t be read right now.'));
    const side=map.hasPlan&&mode!=='done'?'planned':'done',of=k=>map.muscles.find(m=>m.key===k)[side];
    const rows=map.muscles.filter(m=>m.range||m.done.sets>0||m.planned?.sets>0),used=new Set(map.muscles.map(m=>m[side].level));
    const top=Math.max(1,...rows.map(m=>m[side].sets));
    return h('section',{className:'nx-wk','data-muscle-map':side},
            h('div',{className:'hd'},h('span',{className:'emph'},'Muscle map'),h('span',{className:'s'},'Tap a muscle')),
            map.hasPlan&&h('div',{className:'nx-seg',role:'radiogroup','aria-label':'Sets to show'},[['planned',map.plannedLabel],['done',map.doneLabel]].map(([k,t])=>
                h('button',{key:k,type:'button',role:'radio','aria-checked':side===k?'true':'false',onClick:()=>setMode(k)},t))),
            h('div',{className:'nx-body'},map.figures.map(f=>h('figure',{key:f.id},
                h('svg',{viewBox:`0 0 ${map.width} ${map.height}`,role:'img','aria-label':f.label+' of the body. The same muscles are listed below.'},
                    f.outline.map((d,i)=>h('path',{key:i,d,fill:'var(--sch)'})),
                    f.muscles.map(r=>h('g',{key:r.key,'data-muscle':r.key,onClick:()=>onOpen(r.key),style:{cursor:'pointer'}},h('title',null,map.muscles.find(x=>x.key===r.key).label),
                        r.paths.map((d,i)=>h('path',{key:i,d,fill:FILL[of(r.key).level]}))))),
                h('figcaption',null,f.label)))),
            h('div',{className:'nx-body-key'},map.levels.filter(l=>used.has(l.id)).map(l=>h('span',{key:l.id},h('i',{style:{background:FILL[l.id]}}),l.label))),
            h('div',{className:'nx-mus'},rows.map(x=>h('button',{key:x.key,type:'button',className:'row',onClick:()=>onOpen(x.key),'aria-label':x.label+', '+x[side].text},h('span',{className:'m'},x.label),
                h('span',{className:'bar'},h('b',{style:{width:(x[side].sets/top*100).toFixed(1)+'%',background:FILL[x[side].level]}})),h('span',{className:'t mono'},x[side].sets)))),
            h('div',{className:'nx-foot-note'},map.note));
}
// The tapped muscle: its lifts this week, planned and done. A lift opens its details.
export function MuscleSheet({map,open,onOpen,onLift}){
    const m=open&&map?.muscles?.find(x=>x.key===open);
    return m?h(Sheet,{title:m.label,onClose:()=>onOpen(null)},
            [m.planned&&[map.plannedLabel,m.planned,'No lift in this week of your program trains it.'],[map.doneLabel,m.done,'Nothing logged for it yet this week.']].filter(Boolean).map(([title,s,none])=>
                h('section',{key:title,className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph'},title),h('span',{className:'s'},s.text)),
                    s.lifts.length?h('div',{className:'nx-gr'},s.lifts.map((l,i)=>h('button',{key:i,type:'button',className:'nx-note',onClick:()=>onLift(l.exerciseId)},
                        h('span',{className:'t'},l.name),h('span',{className:'s'},l.text)))):h('div',{className:'nx-empty'},none)))):null;
}
