// Data and backup, laid out like the Android app's "Your data" rows: the backup
// file, the automatic copies kept on this device, moving data, the engine and
// the check. Values come from adapters/Data.js (render(vals)).
import {createElement as h,Fragment} from 'react';
import {DetailBar,Scroll} from '../kit.js';
import {Group} from './parts.js';

const chev=h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':'true',className:'chev'},h('path',{d:'M9 6l6 6-6 6'}));
const Row=({t,s,cta,onClick,...rest})=>h(onClick?'button':'div',{...(onClick?{type:'button',onClick}:{}),className:'nx-arow nx-drow',...rest},
    h('span',{className:'b'},h('span',{className:'t'},t),s&&h('span',{className:'s'},s)),cta?h('span',{className:'cta'},cta):onClick&&chev);
const Part=({title,children})=>h('section',{style:{display:'flex',flexDirection:'column',gap:8}},h('div',{className:'ov',role:'heading','aria-level':2},title),children);

export function render(v){
    const C=v.copies;
    return h(Fragment,null,
        h(DetailBar,{title:'Data and backup',onBack:v.back}),
        h(Scroll,null,
            h('section',{className:'nx-dhero'},
                h('div',{className:'ov'},'Backup file'),h('div',{className:'disp'},v.bkTitle),h('div',{className:'num'},v.bkSub),
                C?.file&&h('div',{className:'num','data-last-file':''},C.file),
                h('div',{className:'acts'},h('button',{type:'button',className:'go emph',onClick:v.backup},v.bkCta),h('button',{type:'button',className:'alt',onClick:v.reminders},'Reminders'))),
            h(Part,{title:'Automatic copies'},
                h(Group,{label:'Automatic copies'},C?.rows.length?C.rows.map(r=>h(Row,{key:r.id,t:r.title,s:r.detail,cta:'Restore','data-auto-copy':r.kind,onClick:()=>v.openCopy(r)})):
                    h(Row,{t:C?C.latest:'Looking for copies…'})),
                C?.failed&&h('div',{className:'nx-note','data-tone':'ec',role:'alert'},h('div',{className:'body'},C.failed)),
                C&&h('div',{className:'hint'},C.note)),
            h(Part,{title:'Restore and move'},h(Group,{label:'Restore and move'},
                h(Row,{t:'Restore from backup',s:'Replaces this device · you save a safety copy first',onClick:v.openRestore}),
                h(Row,{t:'Export history as CSV',s:'Every set, for spreadsheets',cta:'Export',onClick:v.csv}),
                h(Row,{t:'Import CSV',s:v.csvInSub,cta:'Choose',onClick:v.csvIn}),
                h(Row,{t:'Share or add a program',s:'Program codes, no account needed',cta:'Open',onClick:v.share}))),
            h(Part,{title:'Training engine'},h(Group,{label:'Training engine'},h(Row,{t:v.engTitle,s:v.engSub}))),
            h(Part,{title:'Diagnostics'},h(Group,{label:'Diagnostics'},
                h(Row,{t:'Check my programs',s:v.testSub,cta:v.testCta,onClick:v.runTest}),
                (v.testRows??[]).map((r,i)=>h('div',{key:i,className:'nx-dtest'},h('i',{style:{background:r.c}}),h('span',null,r.t))))),
        ),
        v.deadOn&&h('div',{role:'status'},h('button',{type:'button',className:'nx-dmsg',onClick:v.deadHide},v.deadMsg)));
}
