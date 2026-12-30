// A lift's one-rep max goal and its machines, on the lift's page in the library
// and in the logger: the Android LiftGoalCard and LiftMachinesCard. The values,
// their words and every change are rewrite-engine/lift-goal.mjs and
// lift-machines.mjs, which Android reads through the shared host.
// adapter: the screen's own, for its session and its refresh after a change.
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {Bar} from '../kit.js';
import {liftGoalOf,saveLiftGoal} from '../../rewrite-engine/lift-goal.mjs';
import {liftMachinesOf,saveLiftMachine,useLiftMachine,removeLiftMachine} from '../../rewrite-engine/lift-machines.mjs';

const number=t=>{const n=Number(String(t).trim().replace(',','.'));return n>0&&n<=2000?n:null;};
const btn=(label,onClick,{kind='out',disabled=false,...rest}={})=>h('button',{type:'button',className:'nx-btn','data-kind':kind||undefined,disabled,onClick,...rest},label);
const field=(label,value,onChange,rest={})=>h('label',{className:'nx-gyms-field'},label,h('input',{value,onChange:e=>onChange(e.target.value),...rest}));
const decimal={inputMode:'decimal',maxLength:6};

// Reads again when the lift or the workspace changes; a change runs through the adapter, so the rest of the screen follows it.
function useView(adapter,exerciseId,read){
    const [view,setView]=useState(null),[busy,setBusy]=useState(false),[wrong,setWrong]=useState('');
    const revision=adapter.screen?.workspaceRevision;
    useEffect(()=>{let live=true;void adapter.fetch(()=>read(adapter.session,{exerciseId})).then(r=>{if(live)setView(r);});return ()=>{live=false;};},[exerciseId,revision]);
    const change=async fn=>{
        setBusy(true);setWrong('');
        const r=await adapter.run(()=>adapter.fetch(()=>fn(adapter.session)));
        setBusy(false);
        if(/_ready$/.test(r?.status??''))setView(r);else if(r?.reason!=='NEEDS_WEIGHT')setWrong(r?.message??'Not saved. Try again.');
        return r;
    };
    return {view,busy,wrong,setWrong,change};
}

function Goal({adapter,exerciseId}){
    const {view:g,busy,wrong,change}=useView(adapter,exerciseId,liftGoalOf),[text,setText]=useState(null);
    if(g?.status!=='lift_goal_ready')return null;
    const save=async target=>{const r=await change(s=>saveLiftGoal(s,{exerciseId,target}));if(r?.status==='lift_goal_ready')setText(null);};
    return h('section',{className:'nx-extra','data-lift-goal':''},
        h('div',{className:'hd'},h('span',{className:'emph'},g.title),g.reached?h('span',{className:'tag'},'Reached'):g.percent!==null&&h('span',{className:'mono'},g.percent+'%')),
        g.percent!==null&&h(Bar,{value:g.percent,label:'Goal progress'}),
        h('div',{className:'s'},g.text),
        g.can&&(text!==null?h('form',{onSubmit:e=>{e.preventDefault();const t=number(text);if(t)void save(t);}},
            field('One-rep max goal ('+g.unit+')',text,setText,{...decimal,autoFocus:true}),wrong&&h('div',{className:'err',role:'alert'},wrong),
            h('div',{className:'acts'},btn('Cancel',()=>setText(null)),h('button',{type:'submit',className:'nx-btn',disabled:busy||!number(text)},'Save goal'))):
        h('div',{className:'acts'},btn(g.target===null?'Set a goal':'Change goal',()=>setText(String(g.target??g.suggestion??''))),
            g.target!==null&&btn('Remove',()=>void save(null),{disabled:busy}))));
}

function Machines({adapter,exerciseId}){
    const {view:v,busy,wrong,setWrong,change}=useView(adapter,exerciseId,liftMachinesOf);
    const [edit,setEdit]=useState(null),[needs,setNeeds]=useState(null),[first,setFirst]=useState('');
    if(v?.status!=='lift_machines_ready'||!v.can)return null;
    const unit=v.start?.unit??'lb';
    const open=m=>{const w=m?m.weights:v.start;setWrong('');setNeeds(null);
        setEdit({id:m?.id??null,own:!!m?.own,label:m?.label??'',ranged:!m||!!m.weights,low:String(w?.minimum??''),high:String(w?.maximum??''),step:String(w?.increment??'')});};
    const save=async()=>{
        const weights=edit.ranged?{minimum:number(edit.low),maximum:number(edit.high),increment:number(edit.step)}:null;
        const r=await change(s=>saveLiftMachine(s,()=>crypto.randomUUID(),{exerciseId,machineId:edit.id,label:edit.label,weights}));
        if(r?.status==='lift_machines_ready')setEdit(null);
    };
    const use=async(id,load=null)=>{
        const r=await change(s=>useLiftMachine(s,{exerciseId,machineId:id,load}));
        setNeeds(r?.reason==='NEEDS_WEIGHT'?id:null);if(r?.reason!=='NEEDS_WEIGHT')setFirst('');
    };
    const remove=async()=>{const r=await change(s=>removeLiftMachine(s,{exerciseId,machineId:edit.id}));if(r?.status==='lift_machines_ready')setEdit(null);};
    const set=(k,x)=>{setWrong('');setEdit({...edit,[k]:x});};
    const good=edit&&edit.label.trim()&&(!edit.ranged||number(edit.low)&&number(edit.high)&&number(edit.step));
    return h('section',{className:'nx-extra','data-lift-machines':''},
        h('div',{className:'hd'},h('span',{className:'emph'},'Machines')),
        h('div',{className:'s'},v.machines.length>1?'Each keeps its own weights and records. The next workout is on the one in use.':'Do this lift on more than one machine? Add each, and it keeps its own weights and records.'),
        v.machines.map(m=>h(Fragment,{key:m.id},h('div',{className:'mrow'},
            h('span',{className:'b'},h('span',{className:'t'},m.label),h('span',{className:'s'},m.text)),
            m.using?h('span',{className:'tag'},'In use'):btn('Use',()=>void use(m.id),{disabled:busy,'aria-label':'Use '+m.label}),
            btn('Edit',()=>open(m),{'aria-label':'Edit '+m.label})),
            needs===m.id&&h('form',{onSubmit:e=>{e.preventDefault();const w=number(first);if(w)void use(m.id,w);}},
                field('No history on that machine yet. First weight ('+unit+')',first,setFirst,{...decimal,autoFocus:true}),
                h('div',{className:'acts'},h('button',{type:'submit',className:'nx-btn',disabled:busy||!number(first)},'Switch'))))),
        wrong&&h('div',{className:'err',role:'alert'},wrong),
        edit?h('form',{onSubmit:e=>{e.preventDefault();if(good)void save();}},
            field('Name',edit.label,x=>set('label',x),{maxLength:40,placeholder:'Something you’ll recognize, like the maker',autoFocus:true}),
            edit.ranged&&h('div',{className:'three'},[['low','Lightest'],['high','Heaviest'],['step','Step ('+unit+')']].map(([k,l])=>h(Fragment,{key:k},field(l,edit[k],x=>set(k,x),decimal)))),
            h('div',{className:'acts'},btn('Cancel',()=>{setEdit(null);setWrong('');}),h('button',{type:'submit',className:'nx-btn',disabled:busy||!good},edit.id?'Save':'Add machine'),
                edit.own&&btn('Remove',()=>void remove(),{disabled:busy}))):
            btn('Add a machine',()=>open(null)));
}

export function LiftExtras({adapter,exerciseId}){
    return h(Fragment,null,h(Goal,{key:'g:'+exerciseId,adapter,exerciseId}),h(Machines,{key:'m:'+exerciseId,adapter,exerciseId}));
}
