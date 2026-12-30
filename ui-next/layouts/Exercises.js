// Exercises tab, laid out like the Android app's ExercisesScreen: search,
// category chips, a grouped list with shaped category badges, TODAY chips and
// a favourite star per row. A lift opens in a sheet on a phone and beside
// the list on a wide screen (Overview / History / Alternatives). Values come
// from adapters/Exercises.js.
import {createElement as h,Fragment} from 'react';
import {Scroll,Sheet} from '../kit.js';
import {Badge,Header} from './parts.js';

// Android ExerciseLibraryRow: badge shape and colour by body area.
const LOOK={Legs:['cookie9','var(--pc)','var(--opc)'],Chest:['clover4','var(--ambC)','var(--oAmbC)'],Shoulders:['clover4','var(--ambC)','var(--oAmbC)'],
    'Upper back':['sunny','var(--ampC)','var(--oAmpC)'],Lats:['sunny','var(--ampC)','var(--oAmpC)'],'Lower back':['sunny','var(--ampC)','var(--oAmpC)'],Arms:['pill','var(--sucC)','var(--oSucC)'],Core:['pill','var(--sucC)','var(--oSucC)']};
const look=cat=>LOOK[cat]??['cookie9','var(--schh)','var(--p)'];
const star=on=>h('svg',{width:20,height:20,viewBox:'0 0 24 24','aria-hidden':'true',fill:on?'currentColor':'none',stroke:'currentColor',strokeWidth:1.8,strokeLinejoin:'round'},
    h('path',{d:'M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z'}));
const search=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':'true'},h('circle',{cx:11,cy:11,r:7}),h('path',{d:'M20 20l-3.5-3.5'}));

function Row(v,e,i,wide){
    const [shape,bg,fg]=look(e.cat),sel=wide&&e.id===v.selId;
    return h('div',{key:e.id,className:'nx-exrow',role:'listitem','data-sel':sel?'':undefined},
        h('button',{type:'button',className:'main',onClick:e.open,'aria-current':sel?'true':undefined},
            h(Badge,{shape,size:42,bg,fg},e.ab),
            h('span',{className:'b'},h('span',{className:'n'},e.n),h('span',{className:'s'},e.m)),
            e.today&&h('span',{className:'today'},'TODAY'),
            wide&&e.e1&&h('span',{className:'e1 mono'},e.e1)),
        !wide&&h('button',{type:'button',className:'star','data-on':e.fav?'':undefined,'aria-pressed':e.fav?'true':'false',
            'aria-label':(e.fav?'Remove ':'Add ')+e.n+(e.fav?' from favourites':' to favourites'),onClick:e.star,disabled:v.busy},star(e.fav)));
}
function List(v,wide){
    return h(Fragment,null,
        h('label',{className:'nx-search'},search,h('input',{type:'search',value:v.q,onChange:wide?v.setQ:v.search,placeholder:v.searchPh,'aria-label':'Search exercises'})),
        h('div',{className:'nx-chips',role:'radiogroup','aria-label':'Show'},v.fl.map(c=>h('button',{key:c.t,type:'button',className:'nx-chip',role:'radio','aria-checked':c.on,onClick:c.pick},h('span',null,c.t)))),
        h('div',{className:'nx-foot-note'},v.countTxt),
        v.empty?h('div',{className:'nx-empty'},'No exercise matches. ',v.q&&h('button',{type:'button',className:'nx-link-inline',onClick:v.dead0},'Create “'+v.q+'”')):
            h('div',{className:'nx-gr',role:'list','aria-label':'Exercises'},v.list.map((e,i)=>Row(v,e,i,wide))),
        h('button',{type:'button',className:'nx-btn','data-kind':'out','data-full':'',onClick:v.dead1},'Add a custom exercise'));
}
function Detail(v){
    const d=v.sel;if(!d?.n)return null;
    const [shape,bg,fg]=look(v.list.find(e=>e.id===v.selId)?.cat);
    return h('div',{className:'nx-exd'},
        h('div',{className:'hd'},h(Badge,{shape,size:56,bg,fg},d.ab),
            h('div',{className:'b'},h('div',{className:'n emph',role:'heading','aria-level':2},d.n),h('div',{className:'s'},d.m)),
            h('button',{type:'button',className:'star','data-on':v.favOn==='true'?'':undefined,'aria-pressed':v.favOn,'aria-label':v.favLbl,onClick:v.flipFav},star(v.favOn==='true'))),
        h('div',{className:'nx-seg',role:'tablist','aria-label':'Exercise details'},v.tabs.map(t=>h('button',{key:t.t,type:'button',role:'tab','aria-selected':String(t.on),onClick:t.go},t.t))),
        v.tOver&&h(Fragment,null,
            h('div',{className:'nx-mini'},[[d.e1,'Best e1RM'],[d.top,'Heaviest'],[d.plan,'In plan']].map(([x,l])=>h('div',{key:l},h('div',{className:'v mono'},x),h('div',{className:'l'},l)))),
            h('section',{className:'nx-wk'},
                h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':3},'Estimated 1RM trend'),h('span',{className:'s'},v.gain)),
                v.pts?h('svg',{viewBox:'0 0 420 140',className:'nx-exchart','aria-hidden':'true'},
                    h('path',{d:v.area,fill:'color-mix(in srgb,var(--p) 16%,transparent)'}),
                    h('polyline',{points:v.pts,fill:'none',stroke:'var(--p)',strokeWidth:3,strokeLinejoin:'round',strokeLinecap:'round'}),
                    h('path',{d:v.dots,fill:'var(--p)'})):h('div',{className:'nx-foot-note'},'Log two sessions of this lift to see a trend.'),
                v.pts&&h('div',{className:'axis'},h('span',null,v.axis0),h('span',null,v.axis1)),
                h('div',{className:'nx-foot-note'},v.sessTxt)),
            v.extras,
            h('section',{className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':3},'Muscles')),
                h('div',{className:'nx-mchips'},v.mus.map(m=>h('span',{key:m.t,style:{background:m.bg,color:m.fg,boxShadow:m.bd==='none'?undefined:m.bd}},m.t))),
                h('div',{className:'nx-foot-note'},'Filled: direct work. Outlined: secondary, credited at its share.')),
            h('section',{className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':3},v.setupHead)),
                v.variants.length>1&&h('div',{className:'nx-chips',role:'radiogroup','aria-label':'Variant'},v.variants.map(c=>h('button',{key:c.t,type:'button',className:'nx-chip',role:'radio','aria-checked':c.on,onClick:c.pick},h('span',null,c.t)))),
                h('div',{className:'nx-foot-note'},v.setupTxt),h('div',{className:'nx-foot-note'},'Available at: '+v.availTxt)),
            h('button',{type:'button',className:'nx-btn','data-kind':'tonal','data-full':'',onClick:v.dead4},'Open full lift history')),
        v.tHist&&(v.hist.length?h('div',{className:'nx-gr'},v.hist.map((x,i)=>h('div',{key:i,className:'nx-exh'},
            h('div',{className:'r1'},h('span',{className:'n'},x.d),h('span',{className:'mono'},x.e===('—')?'':'e1RM '+x.e)),
            h('div',{className:'s'},x.s.join(' · '))))):h('div',{className:'nx-empty'},'No sessions of this lift yet.')),
        v.tAlt&&(v.alts.length?h('div',{className:'nx-gr'},v.alts.map((a,i)=>h('div',{key:i,className:'nx-exh'},
            h('div',{className:'r1'},h('span',{className:'n'},a.n),h('span',{className:'tag'},a.s)),h('div',{className:'s'},a.m)))):
            h('div',{className:'nx-empty'},'No alternatives fit this gym.')));
}

export function render(v){
    if(v.$wide)return h('div',{className:'nx-expanes'},h('div',{className:'list'},h('h1',{className:'disp nx-exttl'},'Exercises'),List(v,true)),h('div',{className:'pane'},Detail(v)));
    return h(Fragment,null,
        h(Header,{title:'Exercises'}),
        h(Scroll,null,List(v,false)),
        v.sheet&&h(Sheet,{title:'',label:(v.sel?.n??'Exercise')+' details',onClose:v.close},Detail(v)));
}
