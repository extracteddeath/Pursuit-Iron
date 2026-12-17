// Builder › Blocks — prototype CycleEditor, hand-ported for a new custom cycle.
// The engine takes the cycle as ordered builder `phases` ([{phase, weeks}], 1–8
// entries, ≤104 weeks). "Deload at the end" adds a 1-week recovery phase after
// the block. The full construction check runs in the builder's review; this
// screen checks the shape and limits as you edit (normalizeBuilderChoices).
// Per-block split, lifts and focus (in the prototype) need per-phase builder
// inputs the engine doesn't take yet; they're kept as Proposed there.
import {createElement as h,Fragment,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,Chips,Button,OutlineButton,Sheet} from '../kit.js';
import {builderDraft} from '../models/builder-draft.mjs';

export const GOALS=[['foundation','Foundation','technique and base volume'],['hypertrophy_accumulation','Hypertrophy','muscle, moderate loads'],
    ['mixed_accumulation','Mixed','size and strength'],['strength_accumulation','Strength','heavier, fewer reps'],
    ['intensification','Intensification','heavy, lower volume'],['peak','Peak','sharpen for a test or meet'],['maintenance','Maintain','keep what you have, less time']];
const LENS=[2,3,4,5,6,8,10,12];
export const goalName=p=>GOALS.find(g=>g[0]===p)?.[1]??p;
export const flattenBlocks=blocks=>blocks.flatMap(b=>[{phase:b.phase,weeks:b.weeks,...(b.strengthStyle?{strengthStyle:b.strengthStyle}:{}),...(b.maximumAccessorySets!=null?{maximumAccessorySets:b.maximumAccessorySets}:{})},...(b.deload?[{phase:'recovery',weeks:1}]:[])]);
export function blocksSummary(blocks){
    const w=flattenBlocks(blocks).reduce((n,p)=>n+p.weeks,0),d=blocks.filter(b=>b.deload).length;
    return blocks.length+(blocks.length===1?' block':' blocks')+' · '+w+' weeks'+(d?' · '+d+(d===1?' deload':' deloads'):'');
}
const endDate=(today,weeks)=>{const t=new Date((today??new Date().toISOString().slice(0,10))+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+weeks*7);
    return t.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});};

export function Timeline({blocks,choose}){
    let at=1;
    const colors=['var(--p)','var(--osv)','var(--os)'];
    return h('section',{'aria-label':'Cycle timeline',style:{display:'grid',gap:6,background:'var(--scl)',borderRadius:20,padding:14}},
        h('strong',null,'Cycle timeline'),
        h('div',{'aria-hidden':true,style:{display:'flex',gap:3,height:12,margin:'6px 0'}},blocks.flatMap((b,i)=>[
            h('span',{key:i,style:{flex:b.weeks,borderRadius:6,background:colors[i%3]}}),
            b.deload&&h('span',{key:'rest'+i,style:{flex:1,borderRadius:6,background:'var(--ov)'}})])),
        blocks.map((b,i)=>{
            const first=at,last=first+b.weeks-1;at=last+1+(b.deload?1:0);
            const loading=['strength_accumulation','intensification','peak'].includes(b.phase)?
                (b.strengthStyle??builderDraft.adv?.strengthStyle??'top_backoff')==='straight_curve'?'Straight sets':'Top set + back-off':'Phase rep targets';
            return h('button',{key:i,onClick:()=>choose(i),style:{display:'grid',gap:4,textAlign:'left',background:'transparent',color:'var(--os)',padding:'9px 0',minHeight:54,borderLeft:'4px solid '+colors[i%3],paddingLeft:10}},
                h('strong',null,'Weeks '+first+'–'+last+' · '+goalName(b.phase)+' ›'),
                h('span',null,loading+(b.deload?' · Deload week '+(last+1):'')));
        }));
}
export function CycleEditorScreen({screen,defaults,onBack,initialBlock}){
    const [blocks,setBlocks]=useState(()=>builderDraft.blocks??defaults??[{phase:'hypertrophy_accumulation',weeks:5,deload:true},{phase:'strength_accumulation',weeks:4,deload:false}]);
    const [open,setOpen]=useState(()=>Number.isInteger(initialBlock)&&blocks[initialBlock]?initialBlock:null);
    const flat=flattenBlocks(blocks),weeks=flat.reduce((n,p)=>n+p.weeks,0);
    const problems=[flat.length>8&&'At most 8 blocks, counting deload weeks ('+flat.length+' now). Remove a block or a deload.',
        weeks>104&&'At most 104 weeks in total ('+weeks+' now).'].filter(Boolean);
    const save=next=>{setBlocks(next);builderDraft.blocks=next;if(builderDraft.state)builderDraft.state={...builderDraft.state,review:null};};
    const put=(i,o)=>save(blocks.map((b,j)=>j===i?{...b,...o}:b));
    const move=(i,d)=>{const n=blocks.slice();[n[i],n[i+d]]=[n[i+d],n[i]];save(n);};
    const b=open!=null?blocks[open]:null;
    return h('div',{className:'nx-screen'},
        h(DetailBar,{title:'Blocks',sub:'Custom cycle · '+blocksSummary(blocks),onBack}),
        h(Scroll,null,
            h(Timeline,{blocks,choose:setOpen}),h(Grp,{label:'In order'},blocks.map((x,i)=>h(Li,{key:i,role:'button',tabIndex:0,'data-block':i,onClick:()=>setOpen(i),
                title:h('span',null,h('span',{className:'num',style:{display:'inline-block',minWidth:24,color:'var(--osv)'}},String(i+1)),goalName(x.phase)),
                sub:x.weeks+' wk · '+(!['strength_accumulation','intensification','peak'].includes(x.phase)?'Phase rep targets':x.strengthStyle==='straight_curve'?'Straight sets':x.strengthStyle==='top_backoff'?'Top set + back-off':'Plan default')+(x.deload?' · deload week after':' · no deload')+(x.maximumAccessorySets!=null?' · accessories ≤'+x.maximumAccessorySets+' sets':'')}))),
            h('div',{style:{display:'flex',justifyContent:'space-between',fontSize:14,padding:'0 4px'}},h('span',null,'Total'),h('b',null,weeks+' weeks · ends '+endDate(screen.view?.calendar?.today,weeks))),
            problems.map((p,i)=>h(Note,{key:i,tone:'ec'},p)),
            h(OutlineButton,{disabled:blocks.length>=8,onClick:()=>{save([...blocks,{phase:'strength_accumulation',weeks:4,deload:false}]);setOpen(blocks.length);},'data-add-block':''},'Add block'),
            h('div',{style:{fontSize:12,color:'var(--osv)'}},'Every block uses the split, days and lifts you chose in the builder. The review checks the whole cycle against the engine\'s limits before anything is created.'),
            h(Button,{kind:'filled',full:true,disabled:problems.length>0,onClick:onBack},'Done')),
        b&&h(Sheet,{title:'Block '+(open+1),onClose:()=>setOpen(null)},
            h(Overline,null,'Goal'),
            h(Chips,{label:'Goal',value:b.phase,onChange:v=>{const x={...b,phase:v};if(!['strength_accumulation','intensification','peak'].includes(v))delete x.strengthStyle;save(blocks.map((item,i)=>i===open?x:item))},options:GOALS.map(([v,t])=>({value:v,label:t}))}),
            h('div',{style:{fontSize:12,color:'var(--osv)'}},GOALS.find(g=>g[0]===b.phase)?.[2]),
            h(Overline,null,'Main lifts in this block'),
            ['strength_accumulation','intensification','peak'].includes(b.phase)?h(Chips,{label:'Block loading',value:b.strengthStyle??'default',onChange:v=>{const next={...b};if(v==='default')delete next.strengthStyle;else next.strengthStyle=v;save(blocks.map((x,i)=>i===open?next:x))},options:[{value:'default',label:'Plan default'},{value:'straight_curve',label:'Straight sets'},{value:'top_backoff',label:'Top set + back-off'}]}):h(Note,null,'Uses the block’s rep and effort targets. Top sets and back-offs do not apply here.'),
            h(Note,null,(b.phase==='peak'?'Peak reduces main lifts to at most two sets per exposure. ':b.phase==='hypertrophy_accumulation'?'Hypertrophy builds volume across the block. ':'')+'Lighter exposures and deloads keep their own targets.'),
            h(Overline,null,'Length'),
            h(Chips,{label:'Length',value:b.weeks,onChange:v=>put(open,{weeks:v}),options:LENS.map(n=>({value:n,label:n+' wk'}))}),
            (b.phase==='hypertrophy_accumulation'||b.maximumAccessorySets!=null)&&h(Fragment,null,
                h(Overline,null,'Accessory sets per visit'),
                h(Chips,{label:'Accessory sets per visit',value:b.maximumAccessorySets??null,onChange:v=>put(open,{maximumAccessorySets:v}),options:[{value:null,label:'Default'},...[2,3,4,5,6,7,8].map(n=>({value:n,label:String(n)}))]}),
                h('div',{style:{fontSize:12,color:'var(--osv)'}},'Ordinary hypertrophy blocks only. The engine reviews time, dose and exercise constraints before creation.')),
            h(Overline,null,'Deload'),
            h(Chips,{label:'Deload',value:!!b.deload,onChange:v=>put(open,{deload:v}),options:[{value:true,label:'Deload week after'},{value:false,label:'No deload'}]}),
            h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}},
                h(OutlineButton,{disabled:open===0,onClick:()=>{move(open,-1);setOpen(open-1);}},'Move earlier'),
                h(OutlineButton,{disabled:open===blocks.length-1,onClick:()=>{move(open,1);setOpen(open+1);}},'Move later'),
                h(OutlineButton,{disabled:blocks.length<=1,onClick:()=>{save(blocks.filter((_,j)=>j!==open));setOpen(null);},'data-remove-block':''},'Remove')),
            h(Button,{kind:'filled',full:true,onClick:()=>setOpen(null),style:{flex:'none',minHeight:52,marginTop:8}},'Done')));
}
