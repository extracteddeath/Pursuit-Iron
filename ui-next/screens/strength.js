// Builder › Main lifts — prototype StrengthPriorities (step 5), hand-ported.
// Choices live in builderDraft.lifts and reach the engine as builder anchors.
// What the screen says about them is the shared engine's builderLiftChoices.
// Named methods (5/3/1, Texas, SBD …) set their own main lifts: read-only here.
import {createElement as h,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,Chips,Segmented,Button} from '../kit.js';
import {builderDraft} from '../models/builder-draft.mjs';
import {builderLiftChoices} from '../../rewrite-engine/builder-guide.mjs';

export function StrengthScreen({onBack}){
    const S=builderDraft.state,[,redraw]=useState(0);
    if(!S)return h('div',{className:'nx-screen'},h(DetailBar,{title:'Main lifts',onBack}),h(Scroll,null,h(Note,null,'Start a new program first.')));
    const m=builderLiftChoices(builderDraft),named=m.method;
    const set=(k,o)=>{builderDraft.lifts={...m.chosen,[k]:{...m.chosen[k],...o}};redraw(n=>n+1);};
    return h('div',{className:'nx-screen'},
        h(DetailBar,{title:'Main lifts',sub:'Builder · '+m.split+' · '+S.days+' days',onBack}),
        h(Scroll,null,
            m.warnings.map((w,i)=>h(Note,{key:i,tone:'ec'},w)),
            named?h(Note,{title:m.split+' sets its own main lifts'},'This method decides which lifts are trained heavy and on which day. Pick a general split to choose them yourself.'):
            [h('p',{key:'i',style:{margin:'0 4px',fontSize:14,color:'var(--osv)'}},'Pick which of the big four you train as main lifts. None are required.'),
            ...m.lifts.map(l=>{const c=m.chosen[l.key];
                return h('div',{key:l.key,className:'nx-card','data-lift':l.key,style:{borderRadius:24,background:'var(--scl)',padding:16,display:'flex',flexDirection:'column',gap:10}},
                    h('div',{style:{display:'flex',alignItems:'center',gap:12}},
                        h('span',{style:{flex:1}},h('span',{className:'emph',style:{display:'block',fontSize:17}},l.name),
                            h('span',{style:{display:'block',fontSize:13,color:'var(--osv)'}},l.detail)),
                        h('button',{type:'button',role:'switch','aria-checked':c.on?'true':'false','aria-label':l.name+' as a main lift',onClick:()=>set(l.key,{on:!c.on}),
                            style:{width:52,height:32,borderRadius:999,flex:'none',border:c.on?'none':'2px solid var(--ol)',background:c.on?'var(--p)':'var(--schh)',position:'relative',padding:0}},
                            h('i',{style:{position:'absolute',top:c.on?4:6,left:c.on?24:6,width:c.on?24:16,height:c.on?24:16,borderRadius:999,background:c.on?'var(--op)':'var(--ol)'}}))),
                    c.on&&[h(Overline,{key:'io'},'Importance'),
                        h(Chips,{key:'ic',label:'Importance',value:c.imp,onChange:v=>set(l.key,{imp:v}),options:m.importance.map(x=>({value:x.id,label:x.label}))}),
                        h(Overline,{key:'fo'},'Per week'),
                        h(Segmented,{key:'fs',label:'Per week',value:c.n,onChange:v=>set(l.key,{n:v}),options:[1,2,3].map(n=>({value:n,label:n+'×'}))}),
                        l.versions.map(v=>h('div',{key:v.key,style:{display:'flex',flexDirection:'column',gap:10}},h(Overline,null,v.label),
                            h(Chips,{label:l.name+', '+v.label.toLowerCase(),value:c[v.key],onChange:x=>set(l.key,{[v.key]:x}),options:l.variants.map((t,i)=>({value:i,label:t}))}))),
                        l.note&&h('div',{key:'vn',style:{fontSize:12,color:'var(--osv)'}},l.note)]);
            }),
            m.refused?h(Note,{key:'r',tone:'ec',title:m.refused.title},m.refused.text):m.fit&&h(Note,{key:'f',title:m.fit.title},m.fit.text),
            h(Grp,{key:'d',label:'Days'},m.days.map(d=>h(Li,{key:d.name,title:d.name,sub:d.lifts})))],
            h(Button,{kind:'filled',full:true,onClick:onBack,disabled:!!m.refused},'Done')));
}
