// Training terms: a small "RIR?" chip next to a word opens what it means, with
// an example, how the app uses it and where the meaning comes from. You ›
// Training terms lists them all. The words are rewrite-engine/training-terms.mjs,
// as on Android (ui/components/TrainingTerms.kt).
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {DetailBar,Scroll,Sheet,Overline,Grp,Li,OutlineButton} from '../kit.js';
import {trainingTerms,trainingTerm} from '../../rewrite-engine/training-terms.mjs';

const OPEN='pi:term';
export const openTerm=id=>dispatchEvent(new CustomEvent(OPEN,{detail:id}));
export function TermChip({id,label}){
    const t=trainingTerm(id);
    return t&&h('button',{type:'button',className:'nx-term','data-term':id,'aria-label':'What does '+(label??t.name)+' mean?',onClick:e=>{e.stopPropagation();openTerm(id);}},(label??t.short??t.name)+'?');
}
export const TermChips=({ids})=>h('div',{className:'nx-terms'},ids.map(x=>{const [id,label]=Array.isArray(x)?x:[x];return h(TermChip,{key:id,id,label});}));
// Drawn once by the app, over whatever is open, so a chip works inside a sheet too.
export function TermHost({onAll}){
    const [id,setId]=useState(null);
    useEffect(()=>{const f=e=>setId(e.detail);addEventListener(OPEN,f);return ()=>removeEventListener(OPEN,f);},[]);
    const t=id&&trainingTerm(id);
    return t?h(Sheet,{title:t.name,onClose:()=>setId(null)},
        t.short&&h('div',{className:'nx-ed-small'},'Also written '+t.short),
        h('p',{className:'nx-term-what'},t.what),
        h('div',{className:'nx-term-ex'},h('div',{className:'ov'},'Example'),t.example),
        h('div',null,h('div',{className:'ov',style:{marginBottom:4}},'In this app'),t.app),
        t.source&&h('div',{className:'nx-ed-small'},'Source: ',h('a',{href:t.source.url,target:'_blank',rel:'noopener noreferrer'},t.source.label)),
        onAll&&h(OutlineButton,{onClick:()=>{setId(null);onAll();}},'All training terms')):null;
}
export function TermsScreen({onBack}){
    const g=trainingTerms();
    return h(Fragment,null,h(DetailBar,{title:g.title,onBack}),
        h(Scroll,null,h('p',{className:'nx-ed-small'},g.note),
            g.groups.map(x=>h(Fragment,{key:x.name},h(Overline,null,x.name),
                h(Grp,{label:x.name},x.terms.map(t=>h(Li,{key:t.id,role:'button',tabIndex:0,style:{cursor:'pointer'},'data-term-row':t.id,onClick:()=>openTerm(t.id),
                    onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openTerm(t.id);}},
                    title:t.name+(t.short?' ('+t.short+')':''),sub:t.what})))))));
}
