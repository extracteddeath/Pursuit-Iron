// Builder › Where you train — prototype BuilderPath step 4 (Equipment), hand-ported.
// The builder takes a coarse equipment list (BUILDER_EQUIPMENT). A saved gym is
// mapped onto it; nothing is guessed: a token is on only if the gym lists it.
// Exact plates, dumbbells and stacks stay in Gyms and are used when you train.
import {createElement as h,useEffect,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,Button} from '../kit.js';
import {builderDraft,EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';
import {BUILDER_EQUIPMENT} from '../../rewrite-engine/browser-builder-choices.mjs';

export const EQUIP_LABEL={barbell:'Barbell',bench:'Flat bench',rack:'Squat rack',dumbbell:'Dumbbells',machine:'Machines',cable:'Cable machine',
    smith:'Smith machine',inclinebench:'Adjustable / incline bench',leg_press:'Leg press',bands:'Bands',pullup_bar:'Pull-up bar'};
const EQUIP_GROUP=[['Bars and racks',['barbell','rack','smith']],['Benches',['bench','inclinebench']],['Free weights',['dumbbell','bands']],
    ['Machines',['machine','cable','leg_press','pullup_bar']]];
const NEEDS={inclinebench:'Needed for incline press',rack:'Needed for squats and heavy presses',bench:'Needed for bench press'};
// Gym tokens are finer than the builder's; these are the aliases.
const ALIAS={legpress:'leg_press',pullup:'pullup_bar'};
export const gymEquipment=g=>[...new Set((g.equipment??[]).map(x=>ALIAS[x]??x))].filter(x=>BUILDER_EQUIPMENT.includes(x));
export function equipSummary(){
    const e=builderDraft.equip;if(e)return e.label+' · '+e.list.length+' kinds of equipment';
    const k=builderDraft.adv?.equipment??'full';return EQUIPMENT_PRESETS[k].label;
}

export function BuilderEquipmentScreen({session,screen,onBack}){
    const [gyms,setGyms]=useState(null),[mode,setMode]=useState(builderDraft.equip?.source==='custom'?'custom':'pick');
    const [list,setList]=useState(()=>builderDraft.equip?.list??[...EQUIPMENT_PRESETS[builderDraft.adv?.equipment??'full'].list]);
    useEffect(()=>{(async()=>{let r=null;for(let i=0;i<40;i++){const cur=await session.read();if(cur?.reason==='TRAINING_COMMAND_PENDING'){await new Promise(x=>setTimeout(x,150));continue;}
        r=await session.readGymDashboard({workspaceRevision:cur.workspaceRevision});if(r?.reason==='TRAINING_COMMAND_PENDING'||/STALE/.test(String(r?.reason??''))){await new Promise(x=>setTimeout(x,150));continue;}break;}
        setGyms(r?.status==='gym_registry_ready'?r.registry.gyms.filter(g=>g.active):[]);})();},[]);
    const sel=builderDraft.equip?(builderDraft.equip.source==='gym'?'gym:'+builderDraft.equip.key:builderDraft.equip.source):'preset:'+(builderDraft.adv?.equipment??'full');
    const useGym=g=>{builderDraft.equip={source:'gym',key:g.id,label:g.label??'Gym',list:gymEquipment(g)};onBack();};
    const usePreset=k=>{builderDraft.equip=null;builderDraft.adv={...builderDraft.adv,equipment:k};onBack();};
    if(mode==='custom')return h('div',{className:'nx-screen'},
        h(DetailBar,{title:'Pick by hand',sub:'Builder · equipment',onBack:()=>setMode('pick')}),
        h(Scroll,null,
            EQUIP_GROUP.map(([g,ks])=>h(Grp,{key:g,label:g},ks.map(k=>{const on=list.includes(k);
                return h(Li,{key:k,role:'checkbox','aria-checked':on?'true':'false',tabIndex:0,'data-eq':k,title:EQUIP_LABEL[k],sub:NEEDS[k],
                    onClick:()=>setList(l=>on?l.filter(x=>x!==k):[...l,k]),
                    trail:h('span',{'aria-hidden':'true',style:{width:24,height:24,borderRadius:6,flex:'none',display:'grid',placeItems:'center',
                        border:on?'none':'2px solid var(--ol)',background:on?'var(--p)':'transparent',color:'var(--op)',fontSize:16,fontWeight:900}},on?'✓':'')});}))),
            h('div',{style:{fontSize:12,color:'var(--osv)',padding:'0 4px'}},'Exact plates, dumbbells and stacks can be added later in Gyms.'),
            !list.length&&h(Note,{tone:'ec'},'Pick at least one.'),
            h(Button,{kind:'filled',full:true,disabled:!list.length,'data-use':'',
                onClick:()=>{builderDraft.equip={source:'custom',key:'custom',label:'Picked by hand',list:BUILDER_EQUIPMENT.filter(x=>list.includes(x))};onBack();}},'Use these')));
    return h('div',{className:'nx-screen'},
        h(DetailBar,{title:'Where will you train?',sub:'Builder · equipment',onBack}),
        h(Scroll,null,
            h(Grp,{label:'Your gyms'},gyms===null?[h(Li,{key:'l',title:'Loading…'})]:!gyms.length?[h(Li,{key:'n',title:'No gyms set up yet',sub:'Use a preset or pick by hand'})]:
                gyms.map(g=>{const eq=gymEquipment(g);return h(Li,{key:g.id,role:'button',tabIndex:0,'data-gym':g.id,onClick:()=>useGym(g),
                    title:g.label??'Gym',sub:(g.equipment?.length??0)+' items'+(eq.length<BUILDER_EQUIPMENT.length?' · no '+BUILDER_EQUIPMENT.filter(x=>!eq.includes(x)).map(x=>EQUIP_LABEL[x].toLowerCase()).join(', '):''),
                    trail:sel==='gym:'+g.id?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null});})),
            h(Grp,{label:'Presets'},Object.entries(EQUIPMENT_PRESETS).map(([k,v])=>h(Li,{key:k,role:'button',tabIndex:0,'data-preset':k,onClick:()=>usePreset(k),
                title:v.label,sub:v.list.map(x=>EQUIP_LABEL[x]).join(', '),trail:sel==='preset:'+k?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null}))),
            h(Grp,{label:'Something else'},[h(Li,{key:'c',role:'button',tabIndex:0,'data-custom':'',onClick:()=>setMode('custom'),title:'Pick equipment by hand',
                sub:'For a gym that isn\'t set up yet',trail:sel==='custom'?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null})]),
            h('div',{style:{fontSize:12,color:'var(--osv)',padding:'0 4px'}},'The program only uses exercises this equipment allows. Your gym\'s plates and stacks are used to round loads when you train.')));
}
