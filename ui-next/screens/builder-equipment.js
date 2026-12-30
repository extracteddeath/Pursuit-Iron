// Builder › Where you train — prototype BuilderPath step 4 (Equipment), hand-ported.
// The gym is picked item by item (models/gear.mjs): bars, benches, each machine,
// cable stations and attachments. The builder gets the engine's coarse list for
// it, and the lifts that gym can't do are left out.
// Exact plates, dumbbells and stacks stay in Gyms and are used when you train.
import {createElement as h,useEffect,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,Button} from '../kit.js';
import {builderDraft,EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';
import {builderDraftGear,builderDraftExclusions} from '../../rewrite-engine/builder-request.mjs';
import {BUILDER_EQUIPMENT} from '../../rewrite-engine/browser-builder-choices.mjs';
import {GEAR_GROUPS,GEAR_LABEL,GEAR_PRESETS,CABLE_STATIONS,CABLE_ATTACHMENTS,gymGear,editableGear,gearFromCoarse,gearExclusions,coarseEquipment,storedEquipment,gearChoice} from '../models/gear.mjs';

export const EQUIP_LABEL={barbell:'Barbell',bench:'Flat bench',rack:'Squat rack',dumbbell:'Dumbbells',machine:'Machines',cable:'Cable machine',
    smith:'Smith machine',inclinebench:'Adjustable / incline bench',leg_press:'Leg press',bands:'Bands',pullup_bar:'Pull-up bar'};
// The builder's list grows with the engine's (ab wheel, dip bars …); those read as the gym list names them.
export const equipLabel=k=>EQUIP_LABEL[k]??GEAR_LABEL[k]??String(k).replace(/_/g,' ');
// Gym tokens are finer than the builder's; these are the aliases.
const ALIAS={legpress:'leg_press',pullup:'pullup_bar'};
export const gymEquipment=g=>gymGear(g)?coarseEquipment(gymGear(g)):[...new Set((g.equipment??[]).map(x=>ALIAS[x]??x))].filter(x=>BUILDER_EQUIPMENT.includes(x));
// The builder's equipment from a saved gym. Gyms saved before the detailed list
// have no gear, and leave nothing out until their list is checked.
export const gymChoice=g=>({source:'gym',key:g.id,label:g.label??'Gym',list:gymEquipment(g),...(gymGear(g)?{gear:gymGear(g)}:{})});
// The detailed list the draft uses, or null for a gym saved without one.
export const draftGear=()=>builderDraftGear(builderDraft);
export const draftEditableGear=()=>draftGear()??gearFromCoarse(builderDraft.equip.list);
// Lifts to leave out: the athlete's own exclusions and what the gym can't do.
export const draftExclusions=own=>builderDraftExclusions(builderDraft,own);
export function equipSummary(){
    const e=builderDraft.equip;if(e)return e.label+' · '+(e.gear??e.list).length+' items';
    const k=builderDraft.adv?.equipment??'full';return EQUIPMENT_PRESETS[k].label;
}

export function BuilderEquipmentScreen({session,screen,onBack}){
    const [gyms,setGyms]=useState(null),[mode,setMode]=useState(builderDraft.equip?.source==='custom'?'custom':'pick');
    const [list,setList]=useState(()=>[...draftEditableGear()]);
    useEffect(()=>{(async()=>{let r=null;for(let i=0;i<40;i++){const cur=await session.read();if(cur?.reason==='TRAINING_COMMAND_PENDING'){await new Promise(x=>setTimeout(x,150));continue;}
        r=await session.readGymDashboard({workspaceRevision:cur.workspaceRevision});if(r?.reason==='TRAINING_COMMAND_PENDING'||/STALE/.test(String(r?.reason??''))){await new Promise(x=>setTimeout(x,150));continue;}break;}
        setGyms(r?.status==='gym_registry_ready'?r.registry.gyms.filter(g=>g.active):[]);})();},[]);
    const sel=builderDraft.equip?(builderDraft.equip.source==='gym'?'gym:'+builderDraft.equip.key:builderDraft.equip.source):'preset:'+(builderDraft.adv?.equipment??'full');
    const useGym=g=>{builderDraft.equip=gymChoice(g);onBack();};
    const usePreset=k=>{builderDraft.equip=null;builderDraft.adv={...builderDraft.adv,equipment:k};onBack();};
    if(mode==='custom')return h('div',{className:'nx-screen'},
        h(DetailBar,{title:'Pick by hand',sub:'Builder · equipment',onBack:()=>setMode('pick')}),
        h(Scroll,null,
            h(GearSuite,{gear:list,onChange:setList}),
            h('div',{style:{fontSize:12,color:'var(--osv)',padding:'0 4px'}},'Exact plates, dumbbells and stacks can be added later in Gyms.'),
            !list.length&&h(Note,{tone:'ec'},'Pick at least one.'),
            h(Button,{kind:'filled',full:true,disabled:!list.length,'data-use':'',
                onClick:()=>{builderDraft.equip=gearChoice(list,{source:'custom',key:'custom',label:'Picked by hand'});onBack();}},'Use these')));
    return h('div',{className:'nx-screen'},
        h(DetailBar,{title:'Where will you train?',sub:'Builder · equipment',onBack}),
        h(Scroll,null,
            h(Grp,{label:'Your gyms'},gyms===null?[h(Li,{key:'l',title:'Loading…'})]:!gyms.length?[h(Li,{key:'n',title:'No gyms set up yet',sub:'Use a preset or pick by hand'})]:
                gyms.map(g=>{const eq=gymEquipment(g);return h(Li,{key:g.id,role:'button',tabIndex:0,'data-gym':g.id,onClick:()=>useGym(g),
                    title:g.label??'Gym',sub:(gymGear(g)??eq).length+' items'+(!gymGear(g)?' · check its machines in Gyms':eq.length<BUILDER_EQUIPMENT.length?' · no '+BUILDER_EQUIPMENT.filter(x=>!eq.includes(x)).map(x=>equipLabel(x).toLowerCase()).join(', '):''),
                    trail:sel==='gym:'+g.id?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null});})),
            h(Grp,{label:'Presets'},Object.entries(EQUIPMENT_PRESETS).map(([k,v])=>h(Li,{key:k,role:'button',tabIndex:0,'data-preset':k,onClick:()=>usePreset(k),
                title:v.label,sub:v.list.map(equipLabel).join(', '),trail:sel==='preset:'+k?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null}))),
            h(Grp,{label:'Something else'},[h(Li,{key:'c',role:'button',tabIndex:0,'data-custom':'',onClick:()=>setMode('custom'),title:'Pick equipment by hand',
                sub:'For a gym that isn\'t set up yet',trail:sel==='custom'?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null})]),
            h('div',{style:{fontSize:12,color:'var(--osv)',padding:'0 4px'}},'The program only uses exercises this equipment allows. Your gym\'s plates and stacks are used to round loads when you train.')));
}

// The whole gym, item by item. Attachments show once a cable station is on.
export function GearSuite({gear,onChange,disabled=false}){
    const on=new Set(gear),cables=CABLE_STATIONS.some(k=>on.has(k));
    const chip={minHeight:44,borderRadius:14,padding:'9px 12px',fontSize:14,fontWeight:650,textAlign:'left'};
    const set=(keys,add)=>{const next=new Set(gear);for(const k of keys)add?next.add(k):next.delete(k);
        // Turning the last cable station off takes its attachments with it.
        if(!CABLE_STATIONS.some(k=>next.has(k)))for(const k of CABLE_ATTACHMENTS)next.delete(k);
        onChange([...next]);};
    return h('div',{className:'nx-gear',style:{display:'grid',gap:16}},GEAR_GROUPS.map(([label,items])=>{
        const keys=items.map(([k])=>k),count=keys.filter(k=>on.has(k)).length,all=count===keys.length;
        if(keys[0]===CABLE_ATTACHMENTS[0]&&!cables)return null;
        return h('section',{key:label,'data-gear-group':label,'aria-label':label,style:{display:'grid',gap:8}},
            h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}},
                h('strong',{style:{fontSize:14}},label+' · '+count+' of '+keys.length),
                h('button',{type:'button',disabled,'aria-label':(all?'Clear ':'Select all ')+label.toLowerCase(),style:{minHeight:44,padding:'0 8px',color:'var(--p)',fontSize:14,fontWeight:700},
                    onClick:()=>set(keys,!all)},all?'Clear all':'Select all')),
            h('div',{style:{display:'flex',flexWrap:'wrap',gap:6}},items.map(([k,title])=>h('button',{key:k,type:'button','data-gear':k,'aria-pressed':on.has(k)?'true':'false',disabled,
                style:{...chip,background:on.has(k)?'var(--p)':'var(--sch)',color:on.has(k)?'var(--op)':'var(--os)'},onClick:()=>set([k],!on.has(k))},(on.has(k)?'✓ ':'')+title))));
    }));
}
// What still looks incomplete, in words, or null.
export function gearHint(gear){
    const on=new Set(gear);
    if(!gear.length)return 'Select equipment to continue.';
    if(CABLE_STATIONS.some(k=>on.has(k))&&!CABLE_ATTACHMENTS.some(k=>on.has(k)))return 'Pick your cable attachments, or no cable exercises will be used.';
    if(on.has('barbell')&&!on.has('rack'))return 'No squat rack: squats and heavy presses from the rack are left out.';
    return null;
}
// Saves a detailed list as a gym: a new default gym, or gymId's own list.
export async function saveGearGym(session,{gear,label,gymId=null}){
    const settle=async fn=>{for(let i=0;i<40;i++){const r=await fn();if(r?.reason!=='TRAINING_COMMAND_PENDING')return r;await new Promise(x=>setTimeout(x,150));}return null;};
    const s=await settle(()=>session.read()),g=await settle(()=>session.readGymDashboard({workspaceRevision:s?.workspaceRevision}));
    if(g?.status!=='gym_registry_ready')return null;
    const taken=x=>g.registry.gyms.some(y=>y.id!==gymId&&y.label.trim().toLowerCase()===x.toLowerCase());
    let name=label.trim().slice(0,70)||'My gym';for(let n=2;taken(name);n++)name=label.trim().slice(0,70)+' '+n;
    const old=g.registry.gyms.find(x=>x.id===gymId);
    const gym=old?{...old,equipment:storedEquipment(gear)}:{id:'setup-'+Date.now().toString(36),label:name,active:true,equipment:storedEquipment(gear),movements:[],stocks:[]};
    const r=await settle(()=>session.reviewGymChange({workspaceRevision:s.workspaceRevision,registryRevision:g.registry.revision,
        gyms:old?g.registry.gyms.map(x=>x.id===gymId?gym:x):[...g.registry.gyms,gym],defaultGymId:gym.id}));
    // Exactly this list is already the saved default.
    if(r?.reason==='GYM_CONFIGURATION_UNCHANGED')return gym;
    if(r?.status!=='gym_registry_review')return null;
    const a=await settle(()=>session.acceptGymChange({accepted:true,fingerprint:r.approvalFingerprint}));
    return ['gym_registry_update_ready','gym_registry_already_applied'].includes(a?.status)?gym:null;
}

// The builder's equipment, editable in place, with the option to keep it as a gym.
export function GymChecklist({session,gear,onChange}){
    const [label,rename]=useState('My gym'),[busy,lock]=useState(false),[msg,note]=useState('');
    const field={minHeight:46,borderRadius:14,padding:'9px 12px',background:'var(--sch)',color:'var(--os)',fontSize:14,fontWeight:650};
    const save=async()=>{if(busy)return;lock(true);note('');
        const gym=await saveGearGym(session,{gear,label}).catch(()=>null);
        note(gym?'Saved '+gym.label+' as your default gym.':'Gym not saved. This list is still used for the plan.');if(gym)onChange(gear,gym);lock(false);};
    const hint=gearHint(gear);
    return h('section',{style:{display:'grid',gap:12,padding:14,borderRadius:20,background:'var(--scl)',fontSize:14}},
        h('strong',null,'Your equipment · '+gear.length+' items'),
        h('span',null,'Programs only use exercises this list allows.'),
        h(GearSuite,{gear,disabled:busy,onChange:next=>{note('');onChange(next,null);}}),
        hint&&h('strong',{role:'alert'},hint),
        h('details',null,h('summary',{style:{cursor:'pointer',padding:'12px 0'}},'Save as a new gym'),
            h('div',{style:{display:'grid',gap:8}},
            h('input',{'aria-label':'Gym name',style:{...field,width:'100%',boxSizing:'border-box'},disabled:busy,value:label,maxLength:70,onChange:e=>{note('');rename(e.target.value);}}),
            h('button',{type:'button',style:field,disabled:busy||!label.trim()||!gear.length,onClick:save},'Save '+(label.trim()||'gym')+' as my default gym'),
            msg&&h('span',{role:'status'},msg))));
}
