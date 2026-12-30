// You tab, laid out like the Android app's YouScreen: profile hero, a 2×2
// stat grid, the strength standards card, the next workout milestone with a
// wavy bar, and grouped rows into history, gyms, bodyweight, injuries, tools
// and settings. Values come from adapters/You.js (render(vals)).
import {createElement as h,Fragment} from 'react';
import {Scroll} from '../kit.js';
import {Badge,Ring,Wavy,Group,ActionRow,Header,Waiting,gear} from './parts.js';

export function render(v){
    const L=v.layout??{};
    return h(Fragment,null,
        h(Header,{title:'You'},h('button',{type:'button',className:'nx-round','aria-label':'Settings',onClick:L.settings},gear)),
        h(Scroll,null,
            h('section',{className:'nx-yhero'},
                h(Badge,{shape:'cookie9',size:64,bg:'var(--p)',fg:'var(--op)'},h('span',{className:'ini'},v.initial)),
                h('div',{className:'b'},h('div',{className:'n emph'},v.name),h('div',{className:'s'},v.youSub)),
                h('button',{type:'button',className:'nx-obtn',onClick:L.editProfile},'Edit')),
            v.loading?h(Waiting,{label:'Loading your numbers',heights:[68,68,96,120]}):h(Fragment,null,
            h('div',{className:'nx-tiles'},(L.tiles??[]).map(t=>h('div',{key:t.l,className:'nx-tile'},h('div',{className:'v mono'},t.v),h('div',{className:'l'},t.l)))),
            h('button',{type:'button',className:'nx-ystd',onClick:L.standards,'data-you-standards':''},
                h('div',{className:'top'},
                    h(Ring,{value:L.std?.score,size:64,track:'color-mix(in srgb,var(--opc) 18%,transparent)',color:'var(--opc)',label:v.scoreAria}),
                    h('div',{className:'b'},h('div',{className:'ov'},'Strength standards'),h('div',{className:'t emph'},v.stdLvl),h('div',{className:'s'},v.stdNext)),
                    h('svg',{width:22,height:22,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':'true'},h('path',{d:'M9 6l6 6-6 6'}))),
                (L.std?.ratios??[]).length>0&&h('div',{className:'ratios'},L.std.ratios.map(r=>h('div',{key:r.lift},
                    h('div',{className:'l'},r.lift),h('div',{className:'r emph'},r.ratio),h('div',{className:'k'},r.tier))))),
            h('section',{className:'nx-ymile'},
                h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Next milestone'),h('span',{className:'s'},L.mile?.count)),
                h(Wavy,{progress:L.mile?.progress??0,label:'Workouts toward the next milestone'}),
                h('div',{className:'tiles'},(L.mile?.tiles??[]).map(t=>h('div',{key:t.l},h('div',{className:'v emph'},t.v),h('div',{className:'l'},t.l)))))),
            h(Group,{label:'You'},(L.rows??[]).map(r=>h(ActionRow,{key:r.t,badge:r.badge,icon:r.icon,title:r.t,sub:r.s,trail:r.trail,onClick:r.go,danger:r.danger}))),
            v.deadOn&&h('div',{className:'nx-note','data-tone':'pc'},h('div',{className:'body'},v.deadMsg))));
}
