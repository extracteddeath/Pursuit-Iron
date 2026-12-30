// Gyms & equipment, laid out like the Android app's GymsAndEquipmentScreen
// (gym switcher with New gym, gym profile, equipment, inventory), with the
// gym-level setup the original web app had and the board left out: rename,
// new gym from a preset, equipment by group with search and Select all /
// Clear all, default gym and archive. Values come from adapters/Gyms.js.
// Every change is one reviewed registry change made by the adapter.
import {createElement as h,Fragment} from 'react';
import {Scroll,Sheet} from '../kit.js';
import {Badge,Group,ActionRow,Header} from './parts.js';

const search=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':'true'},h('circle',{cx:11,cy:11,r:7}),h('path',{d:'M20 20l-3.5-3.5'}));
const plus=h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.2,strokeLinecap:'round','aria-hidden':'true'},h('path',{d:'M12 5v14M5 12h14'}));
const check=h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:3,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':'true'},h('path',{d:'M5 12l5 5 9-10'}));

function Switcher(v){
    return h('div',{className:'nx-chips nx-gyms-switch',role:'radiogroup','aria-label':'Gym'},
        v.activeGyms.map(g=>h('button',{key:g.id,type:'button',className:'nx-chip',role:'radio','aria-checked':g.on?'true':'false',onClick:g.pick},
            h('span',null,g.on&&check,g.t,g.def?' · default':''))),
        h('button',{type:'button',className:'nx-chip nx-gyms-new',onClick:v.openAdd,disabled:v.busy},h('span',null,plus,'New gym')));
}
function Profile(v){
    return h('section',{className:'nx-gyms-card','aria-label':'Gym profile'},
        h('div',{className:'ov',role:'heading','aria-level':2},'GYM PROFILE'),
        h('label',{className:'nx-gyms-field'},h('span',null,'Gym name'),
            h('input',{value:v.name,maxLength:80,onChange:v.setName,disabled:v.busy,'aria-label':'Gym name'})),
        v.nameChanged&&h('button',{type:'button',className:'nx-btn',disabled:v.busy,onClick:v.saveName},'Save name'),
        h('div',{className:'nx-gyms-row'},
            h('span',{className:'b'},h('span',{className:'t'},'Default gym'),h('span',{className:'s'},v.isDefault?'Workouts and new programs use this gym':'Use this gym for workouts and new programs')),
            h('button',{type:'button',role:'switch','aria-checked':v.isDefault?'true':'false','aria-label':'Default gym',className:'nx-switch',
                disabled:v.busy,'aria-readonly':v.isDefault?'true':undefined,onClick:v.makeDefault},h('span',null))));
}
function Equipment(v){
    return h('section',{className:'nx-gyms-card','aria-label':'Equipment'},
        h('div',{className:'ov',role:'heading','aria-level':2},'EQUIPMENT · '+v.equipCount),
        h('div',{className:'s'},'Programs only use exercises this equipment allows.'),
        h('label',{className:'nx-search'},search,h('input',{type:'search',value:v.q,onChange:v.setQ,placeholder:'Filter equipment by name','aria-label':'Filter equipment by name'})),
        v.groups.length?v.groups.map(g=>h('div',{key:g.label,className:'nx-gyms-group'},
            h('div',{className:'hd'},h('span',null,g.label),h('button',{type:'button',className:'nx-btn','data-kind':'text',disabled:v.busy,onClick:g.toggleAll},g.allLbl)),
            h('div',{className:'nx-gyms-chips'},g.items.map(e=>h('button',{key:e.k,type:'button','aria-pressed':e.on?'true':'false',
                className:'nx-gyms-eq',disabled:v.busy,onClick:e.toggle},e.on&&check,e.label))))):
            h('div',{className:'s'},'No equipment matches.'),
        v.unchecked&&h('div',{className:'nx-gyms-note',role:'note'},'This gym was saved before machines and attachments were listed one by one. Turn off what it lacks, or ',
            h('button',{type:'button',className:'nx-btn','data-kind':'text',disabled:v.busy,onClick:v.confirmGear},'save it as shown')),
        v.noAttachments&&h('div',{className:'nx-gyms-note',role:'note'},'No cable attachments picked, so cable exercises are left out.'),
        v.noRack&&h('div',{className:'nx-gyms-note',role:'note'},'No squat rack: squats and heavy presses from the rack are left out.'));
}
function Stock(v){
    const plates=v.plates.filter(p=>p.n>0).length;
    return h(Fragment,null,
        h('div',{className:'ov',role:'heading','aria-level':2,style:{padding:'0 4px'}},'INVENTORY'),
        h(Group,{label:'Inventory'},
            h(ActionRow,{badge:h(Badge,{shape:'pill',size:40,bg:'var(--pc)',fg:'var(--opc)'},'kg'),title:'Plates, bars, dumbbells and stacks',
                sub:v.stockCount?(v.bars.map(b=>b.n+' '+b.w).join(' · ')||'No barbell')+(plates?' · '+plates+' plate sizes':'')+(v.maxLoad!=='—'?' · max '+v.maxLoad:''):'Nothing set up yet',
                onClick:v.inventory}),
            h(ActionRow,{badge:h(Badge,{shape:'clover4',size:40,bg:'var(--ambC)',fg:'var(--oAmbC)'},String(v.liftCount)),title:'Exercises and machines',
                sub:v.liftCount?v.liftCount+' exercises set up here':'Add the exercises you do here',onClick:v.lifts})));
}
function Archive(v){
    return h('section',{className:'nx-gyms-card','aria-label':'Archive'},
        v.confirmArchive?h(Fragment,null,
            h('div',{className:'t'},'Archive '+v.gymLabel+'?'),
            h('div',{className:'s'},'It leaves the gym pickers. Its workouts and machine histories stay.'),
            h('div',{className:'nx-gyms-acts'},h('button',{type:'button',className:'nx-btn','data-kind':'out',onClick:v.cancelArchive},'Cancel'),
                h('button',{type:'button',className:'nx-btn','data-danger':'',disabled:v.busy,onClick:v.archive},'Archive gym'))):
            h('button',{type:'button',className:'nx-btn','data-kind':'out','data-full':'',onClick:v.askArchive,disabled:v.busy},'Archive gym'));
}
function NewGym(v){
    if(!v.adding)return null;
    return h(Sheet,{title:'New gym',label:'New gym',onClose:v.closeAdd},
        h('label',{className:'nx-gyms-field'},h('span',null,'Gym name'),h('input',{value:v.newName,maxLength:80,onChange:v.setNewName,'aria-label':'New gym name',placeholder:'Home gym'})),
        h('div',{className:'ov'},'START FROM'),
        h('div',{role:'radiogroup','aria-label':'Start from',className:'nx-gyms-presets'},v.presets.map(p=>h('button',{key:p.k,type:'button',role:'radio','aria-checked':p.on?'true':'false',onClick:p.pick},
            h('span',{className:'t'},p.label),h('span',{className:'s'},p.sub)))),
        h('div',{className:'s'},'Plates, bars and dumbbells are added in Inventory afterwards. Nothing is assumed.'),
        h('button',{type:'button',className:'nx-btn','data-full':'',disabled:v.busy||!v.newName.trim(),onClick:v.createGym},'Create gym'));
}

export function render(v){
    const back=h('button',{type:'button',className:'nx-round','aria-label':'Back',onClick:()=>v.$go('back')},
        h('svg',{width:22,height:22,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':'true'},h('path',{d:'M15 6l-6 6 6 6'})));
    if(!v.activeGyms)return h(Fragment,null,h(Header,{title:'Gyms & equipment'},back),h(Scroll,null,v.noGym?h('section',{className:'nx-gyms-card'},h('div',{className:'t'},'Set up your gym'),
        h('div',{className:'s'},'Programs only use what your gym has. Start from a preset, then turn off what it lacks.'),
        h('button',{type:'button',className:'nx-btn','data-full':'',onClick:v.openAdd},'Add your gym')):h('div',{className:'nx-empty'},v.defTxt)),NewGym(v));
    return h(Fragment,null,
        h(Header,{title:'Gyms & equipment'},back),
        h(Scroll,null,v.fitNotice,Switcher(v),Profile(v),Equipment(v),Stock(v),Archive(v)),
        NewGym(v));
}
