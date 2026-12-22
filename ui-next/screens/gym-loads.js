// Weights and machines for a gym (B1128, Haiden: onboarding includes the full
// gym setup). Bar and plates, Smith bar, dumbbell range and the cable stack
// with its attachments. The engine registers it as the default gym with real
// stocks (shared-host hostGymDraft, the same mapping the native app uses), so
// targets round to loads this gym can actually make.
import {createElement as h} from 'react';
import {hostGymDraft} from '../../rewrite-engine/shared-host.mjs';

const PLATES={lb:[45,35,25,10,5,2.5],kg:[25,20,15,10,5,2.5,1.25]};
const ATTACH=[['rope','Rope'],['straight_bar','Straight bar'],['ez_bar','EZ bar'],['v_bar','V-bar'],['d_handle','Handle'],
    ['single_handle','Single handle'],['lat_bar','Lat bar'],['ankle_strap','Ankle strap'],['neutral_grip','Neutral grip']];
export function defaultLoads(unit){
    const lb=unit!=='kg';
    return {barWeight:lb?45:20,plates:Object.fromEntries(PLATES[lb?'lb':'kg'].map(w=>[w,w===(lb?45:20)?4:2])),
        smithBar:lb?15:7,db:{min:lb?5:2,max:lb?100:40,step:lb?5:2},cable:{min:lb?5:2.5,max:lb?200:90,step:lb?5:2.5},
        attachments:['rope','straight_bar','v_bar','d_handle','single_handle','lat_bar']};
}
// The engine's gym for this setup. Only equipment that is on gets a stock.
export function gymForSetup({id,label,unit,equipment,loads}){
    const L=loads??defaultLoads(unit),on=k=>equipment.includes(k);
    const platePairs=Object.entries(L.plates).map(([w,n])=>({weight:Number(w),pairs:Number(n)})).filter(p=>p.pairs>0);
    return hostGymDraft({id,label,unit,equipment:[...equipment],
        ...(on('barbell')?{barbell:{barWeight:Number(L.barWeight),platePairs}}:{}),
        ...(on('smith')?{smith:{barWeight:Number(L.smithBar),platePairs}}:{}),
        ...(on('dumbbell')?{dumbbells:{minimum:Number(L.db.min),maximum:Number(L.db.max),increment:Number(L.db.step)}}:{}),
        ...(on('cable')?{stations:[{id:'cables',label:'Cable machine',kind:'cable',minimum:Number(L.cable.min),maximum:Number(L.cable.max),
            increment:Number(L.cable.step),attachments:L.attachments}]}:{})});
}
// Register (or replace) it as the default gym: one reviewed change, accepted.
export async function saveGymSetup(session,setup){
    const s=await session.read(),g=await session.readGymDashboard({workspaceRevision:s.workspaceRevision});
    if(g?.status!=='gym_registry_ready')return {ok:false,reason:g?.reason};
    const gym=gymForSetup(setup),reg=g.registry;
    const rv=await session.reviewGymChange({workspaceRevision:s.workspaceRevision,registryRevision:reg.revision,
        gyms:[...reg.gyms.filter(x=>x.id!==gym.id),gym],defaultGymId:gym.id});
    if(rv?.status!=='gym_registry_review')return {ok:false,reason:rv?.reason};
    const a=await session.acceptGymChange({fingerprint:rv.approvalFingerprint,accepted:true});
    return ['gym_registry_update_ready','gym_registry_already_applied'].includes(a?.status)?{ok:true,gym}:{ok:false,reason:a?.reason};
}

const box={display:'grid',gap:10,padding:14,borderRadius:20,background:'var(--scl)',fontSize:14};
const num={boxSizing:'border-box',width:'100%',padding:'10px 12px',borderRadius:12,border:'1px solid var(--ol)',color:'var(--os)',background:'var(--sch)',fontSize:16};
function Num({label,value,onChange,step='any',name}){
    return h('label',{style:{display:'grid',gap:4,fontWeight:600,fontSize:13}},label,
        h('input',{type:'number',inputMode:'decimal',min:0,step,value,name,'aria-label':label,style:num,onChange:e=>onChange(e.target.value)}));
}
export function GymLoads({unit,equipment,loads,onChange}){
    const L=loads,set=patch=>onChange({...L,...patch}),on=k=>equipment.includes(k),u=unit==='kg'?'kg':'lb';
    const parts=[];
    if(on('barbell'))parts.push(h('section',{key:'bar',style:box,'data-gym-loads':'barbell'},h('strong',null,'Barbell and plates'),
        h(Num,{label:'Bar ('+u+')',name:'barWeight',value:L.barWeight,onChange:v=>set({barWeight:v})}),
        h('span',{style:{fontSize:12,color:'var(--osv)'}},'Pairs of each plate'),
        h('div',{style:{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:8}},
            Object.keys(L.plates).map(w=>h(Num,{key:w,label:w+' '+u,name:'plate-'+w,step:1,value:L.plates[w],onChange:v=>set({plates:{...L.plates,[w]:v}})})))));
    if(on('smith'))parts.push(h('section',{key:'smith',style:box,'data-gym-loads':'smith'},h('strong',null,'Smith machine'),
        h(Num,{label:'Smith bar ('+u+')',name:'smithBar',value:L.smithBar,onChange:v=>set({smithBar:v})})));
    if(on('dumbbell'))parts.push(h('section',{key:'db',style:box,'data-gym-loads':'dumbbell'},h('strong',null,'Dumbbells'),
        h('div',{style:{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:8}},
            h(Num,{label:'Lightest',name:'db-min',value:L.db.min,onChange:v=>set({db:{...L.db,min:v}})}),
            h(Num,{label:'Heaviest',name:'db-max',value:L.db.max,onChange:v=>set({db:{...L.db,max:v}})}),
            h(Num,{label:'Step',name:'db-step',value:L.db.step,onChange:v=>set({db:{...L.db,step:v}})}))));
    if(on('cable'))parts.push(h('section',{key:'cable',style:box,'data-gym-loads':'cable'},h('strong',null,'Cable stack'),
        h('div',{style:{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:8}},
            h(Num,{label:'Lightest',name:'cable-min',value:L.cable.min,onChange:v=>set({cable:{...L.cable,min:v}})}),
            h(Num,{label:'Heaviest',name:'cable-max',value:L.cable.max,onChange:v=>set({cable:{...L.cable,max:v}})}),
            h(Num,{label:'Step',name:'cable-step',value:L.cable.step,onChange:v=>set({cable:{...L.cable,step:v}})})),
        h('span',{style:{fontSize:12,color:'var(--osv)'}},'Attachments you have'),
        h('div',{style:{display:'flex',flexWrap:'wrap',gap:6}},ATTACH.map(([k,t])=>{const has=L.attachments.includes(k);
            return h('button',{key:k,type:'button','aria-pressed':has,'data-attachment':k,style:{minHeight:40,borderRadius:12,padding:'6px 10px',fontSize:13,fontWeight:650,
                background:has?'var(--p)':'var(--sch)',color:has?'var(--op)':'var(--os)'},
                onClick:()=>set({attachments:has?L.attachments.filter(x=>x!==k):[...L.attachments,k]})},t);}))));
    if(on('machine')||on('leg_press'))parts.push(h('div',{key:'m',style:{fontSize:12,color:'var(--osv)',lineHeight:1.4}},
        'Machines: you log the weight you use the first time, and the app works from there. Stacks for each machine can be added in Gyms.'));
    return parts.length?h('div',{style:{display:'grid',gap:10}},h('div',{className:'ov',style:{marginTop:4}},'Weights at your gym'),...parts):null;
}
// A number problem the engine would refuse, in plain words, or null.
export function loadsProblem(equipment,L){
    const bad=x=>!(Number(x)>=0)||String(x).trim()==='';
    if(equipment.includes('barbell')&&(bad(L.barWeight)||Object.values(L.plates).some(n=>!Number.isInteger(Number(n))||Number(n)<0)))return 'Check the bar weight and plate counts.';
    if(equipment.includes('dumbbell')&&(bad(L.db.min)||!(Number(L.db.step)>0)||Number(L.db.min)>Number(L.db.max)))return 'Check the dumbbell range and step.';
    if(equipment.includes('cable')&&(bad(L.cable.min)||!(Number(L.cable.step)>0)||Number(L.cable.min)>Number(L.cable.max)))return 'Check the cable stack range and step.';
    return null;
}
