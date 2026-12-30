// Gyms and equipment — board Gyms (+ GymsTablet). Reads readGymDashboard;
// every edit (plate pairs, machine on/off, default gym) is one reviewed
// registry change: reviewGymChange({registryRevision, gyms, defaultGymId})
// → acceptGymChange. During a workout only what that workout uses has to stay.
//
// Gym-level setup from the original web app, which the board has no markup
// for (layouts/Gyms.js draws it): rename, new gym (blank or from a preset),
// equipment by group with search and Select all / Clear all, default gym and
// archive. Equipment is the same item-by-item list as first setup
// (models/gear.mjs): each machine, cable station and attachment. Plates, bars, dumbbells and stacks stay in Inventory.
import {plainReason} from '../models/plain-reason.mjs';
import {createElement as h} from 'react';
import {GymFitNotice} from '../screens/gym-fit.js';
import {Adapter} from '../board.js';
import {EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';
import {GEAR_GROUPS,GEAR_LABEL,GEAR_PRESETS,CABLE_STATIONS,CABLE_ATTACHMENTS,editableGear,hasGear,storedEquipment} from '../models/gear.mjs';
import {refitGym} from '../../rewrite-engine/gym-stock.mjs';
import {setDiscoveryVariantActive} from '../models/exercise-filters.mjs';
import {exerciseName} from '../models/today.mjs';

const num=n=>Number.isInteger(n)?String(n):String(Number(n.toFixed(2)));
const words=plainReason;
const clone=x=>structuredClone(x);

export class GymsAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={gym:null,q:'',name:null,adding:false,newName:'',preset:'full',confirmArchive:false};this.reg=null;}
    mount(){void this.load();}
    // The board has no snackbar slot: show results in the app's snackbar.
    snack(msg){this.ctx.toast?.(msg);}
    async load(){const g=await this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}));this.reg=g?.status==='gym_registry_ready'?g:null;this.err=this.reg?null:g?.reason;this.forceUpdate();}
    async commit(mutate,msg){
        const r0=this.reg?.registry;if(!r0)return;
        const gyms=clone(r0.gyms);let def=r0.defaultGymId;
        const res=mutate(gyms,d=>{def=d;});
        if(res===false)return false;
        const rv=await this.run(()=>this.session.reviewGymChange({workspaceRevision:this.screen.workspaceRevision,registryRevision:r0.revision,gyms,defaultGymId:def}),{refresh:false});
        if(rv?.status!=='gym_registry_review'){this.snack('Not changed · '+words(rv?.reason));return false;}
        const a=await this.run(()=>this.session.acceptGymChange({fingerprint:rv.approvalFingerprint,accepted:true}));
        if(!['gym_registry_update_ready','gym_registry_already_applied'].includes(a?.status)){this.snack('Not changed · '+words(a?.reason));return false;}
        await this.load();if(msg)this.snack(msg);return true;
    }
    // The New gym sheet. The first gym becomes the default one.
    newGymVals(reg){
        const st=this.state,set=o=>this.setState(o),taken=label=>reg.gyms.some(g=>g.label.trim().toLowerCase()===label.trim().toLowerCase());
        return {
            // New gym: blank stock; its equipment comes from a preset or from scratch.
            adding:st.adding,openAdd:()=>set({adding:true,newName:'',preset:'full'}),closeAdd:()=>set({adding:false}),
            newName:st.newName,setNewName:e=>set({newName:e.target.value}),
            presets:[...Object.entries(EQUIPMENT_PRESETS).map(([k,p])=>({k,label:p.label,sub:k==='full'?'Everything on; turn off what it lacks':GEAR_PRESETS[k].length+' items'})),
                {k:'none',label:'Start empty',sub:'Pick equipment after it is created'}].map(p=>({...p,on:st.preset===p.k,pick:()=>set({preset:p.k})})),
            createGym:()=>{const n=st.newName.trim();if(!n||n.length>80)return;if(taken(n)){this.snack('Another gym already uses that name.');return;}
                const id='gym-'+Date.now().toString(36);
                void this.commit((gs,setDef)=>{if(!gs.length)setDef(id);gs.push({id,label:n,active:true,equipment:storedEquipment(GEAR_PRESETS[st.preset]??[]),stocks:[],movements:[]});},
                    'Added '+n).then(ok=>{if(ok)set({adding:false,gym:id,name:null});});},
        };
    }
    // Gym-level setup values for layouts/Gyms.js.
    setupVals(reg,gym,gi){
        const st=this.state,set=o=>this.setState(o),busy=this.busy,isDef=gym.id===reg.defaultGymId;
        const taken=(label,except)=>reg.gyms.some(g=>g.id!==except&&g.label.trim().toLowerCase()===label.trim().toLowerCase());
        const name=st.name??gym.label,q=st.q.trim().toLowerCase();
        const gear=editableGear(gym),on=new Set(gear),cables=CABLE_STATIONS.some(k=>on.has(k));
        const save=(next,msg)=>void this.commit(gs=>{const has=new Set(next);
            if(!CABLE_STATIONS.some(k=>has.has(k)))for(const k of CABLE_ATTACHMENTS)has.delete(k);
            gs[gi].equipment=storedEquipment([...has]);if(gs[gi].stocks.length)refitGym(gs[gi]);},msg);
        const groups=GEAR_GROUPS.filter(([,items])=>cables||items[0][0]!==CABLE_ATTACHMENTS[0]).map(([label,entries])=>{
            const items=entries.map(([k])=>k).filter(k=>!q||GEAR_LABEL[k].toLowerCase().includes(q));
            const allOn=items.length>0&&items.every(k=>on.has(k));
            return {label,allOn,allLbl:allOn?'Clear all':'Select all',
                toggleAll:()=>save(allOn?gear.filter(k=>!items.includes(k)):[...gear,...items],(allOn?'Cleared ':'Added ')+label.toLowerCase()),
                items:items.map(k=>({k,label:GEAR_LABEL[k],on:on.has(k),
                    toggle:()=>save(on.has(k)?gear.filter(x=>x!==k):[...gear,k],(on.has(k)?'Removed ':'Added ')+GEAR_LABEL[k])}))};
        }).filter(g=>g.items.length);
        return {
            fitNotice:isDef&&hasGear(gym)?h(GymFitNotice,{session:this.session,screen:this.screen,go:this.ctx.go}):null,
            busy,gymId:gym.id,gymLabel:gym.label,isDefault:isDef,
            activeGyms:reg.gyms.map((g,i)=>({g,i})).filter(({g})=>g.active).map(({g,i})=>({id:g.id,t:g.label,on:i===gi,def:g.id===reg.defaultGymId,pick:()=>set({gym:g.id,name:null,confirmArchive:false})})),
            name,setName:e=>set({name:e.target.value}),nameChanged:name.trim()!==gym.label&&name.trim().length>0,
            saveName:()=>{const n=name.trim();if(!n||n.length>80)return;if(taken(n,gym.id)){this.snack('Another gym already uses that name.');return;}
                void this.commit(gs=>{gs[gi].label=n;},'Renamed to '+n).then(ok=>{if(ok)set({name:null});});},
            makeDefault:()=>{if(isDef)return;void this.commit((gs,setDef)=>{setDef(gym.id);},gym.label+' is now your default gym');},
            q:st.q,setQ:e=>set({q:e.target.value}),groups,equipCount:gear.length,unchecked:!hasGear(gym),confirmGear:()=>save(gear,'Equipment list saved'),noAttachments:cables&&!CABLE_ATTACHMENTS.some(k=>on.has(k)),
            noRack:on.has('barbell')&&!on.has('rack'),
            inventory:()=>this.ctx.go('Inventory',{gym:gym.id}),lifts:()=>this.ctx.go('GymEditor',{gym:gym.id}),
            liftCount:gym.movements.length,stockCount:gym.stocks.length,
            ...this.newGymVals(reg),
            // Archive keeps history; the default gym can't be archived.
            confirmArchive:st.confirmArchive,askArchive:()=>{if(isDef){this.snack('Make another gym the default before archiving this one.');return;}set({confirmArchive:true});},
            cancelArchive:()=>set({confirmArchive:false}),
            archive:()=>void this.commit(gs=>{gs[gi].active=false;},'Archived '+gym.label+' · its workouts stay').then(ok=>{if(ok)set({confirmArchive:false,gym:null,name:null});})
        };
    }
    renderVals(){
        const st=this.state,reg=this.reg?.registry;
        const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});
        const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
        if(!reg)return {gyms:[],units:[],bars:[],plates:[],machines:[],grids:[],maxLoad:'—',defTxt:this.err?'Unavailable':'Loading…',defFg:'var(--osv)'};
        const gi=Math.max(0,reg.gyms.findIndex(g=>g.id===(st.gym??reg.defaultGymId)));
        const gym=reg.gyms[gi];
        if(!gym)return {gyms:[],units:[],bars:[],plates:[],machines:[],grids:[],maxLoad:'—',defTxt:'No gym yet',defFg:'var(--osv)',noGym:true,busy:this.busy,...this.newGymVals(reg)};
        const barStock=gym.stocks.find(s=>s.inventory?.kind==='barbell');
        const unit=barStock?.inventory.unit??gym.stocks[0]?.inventory?.unit??'lb';
        const pairs=barStock?.inventory.platePairs??[];
        const max=barStock?barStock.inventory.barWeight+2*pairs.reduce((t,p)=>t+p.weight*p.pairs,0):0;
        const grids=gym.stocks.filter(s=>s.inventory?.kind==='grid').map(s=>({n:s.label,d:'Every '+num(s.inventory.increment)+' '+s.inventory.unit,v:num(s.inventory.minimum)+'–'+num(s.inventory.maximum)}));
        const setPairs=(w,d)=>this.commit(gs=>{const st2=gs[gi].stocks.find(s=>s.id===barStock.id);const p=st2.inventory.platePairs.find(x=>x.weight===w);const n=Math.max(0,p.pairs+d);if(n===p.pairs)return false;p.pairs=n;});
        const movs=gym.movements.flatMap(m=>m.variants.map(v=>({m,v})));
        return {
            unit,
            gyms:reg.gyms.map((g,i)=>({active:g.active,t:g.label,d:g.stocks.length+' stocks · '+g.movements.length+' lifts'+(g.id===reg.defaultGymId?' · default':''),...chip(i===gi),pick:()=>this.setState({gym:g.id})})),
            defTxt:gym.id===reg.defaultGymId?'This gym':(reg.gyms.find(g=>g.id===reg.defaultGymId)?.label??'—'),defFg:gym.id===reg.defaultGymId?'var(--p)':'var(--osv)',
            units:['lb','kg'].map(t=>({t,...seg(unit===t),pick:()=>{if(t!==unit)this.setState({deadMsg:'Changing a gym’s unit converts every stock; edit the gym to review it.'});}})),
            bars:gym.stocks.filter(s=>['barbell','smith'].includes(s.inventory?.kind)).map(s=>({n:s.label,d:s.inventory.kind==='smith'?'Counterbalanced':'Bar weight',w:num(s.inventory.barWeight??0)+' '+unit})),
            maxLoad:max?num(max)+' '+unit:'—',
            plates:pairs.slice().sort((a,b)=>b.weight-a.weight).map(p=>{const w=p.weight;return {w:num(w),n:p.pairs,vw:w>=25?'12px':(w>=10?'9px':'6px'),vh:w>=35?'36px':(w>=25?'30px':(w>=10?'24px':'16px')),c:w>=25?'var(--p)':(w>=10?'#C9A35A':'var(--osv)'),
                dn:()=>void setPairs(w,-1),upb:()=>void setPairs(w,1)};}),
            grids,
            machines:movs.slice(0,40).map(({m,v})=>({n:exerciseName(this.screen,m.exerciseId)+' · '+v.id,d:v.label+(m.defaultId===v.id?' · default':''),sw:sw(v.active),
                flip:()=>void this.commit(gs=>{const mv=gs.find(g=>g.id===gym.id)?.movements.find(x=>x.exerciseId===m.exerciseId);
                    return setDiscoveryVariantActive(mv,v.id,!v.active);},v.active?'Turned off · past workouts are kept':'Turned on')})),
            deadOn:!!st.deadMsg,deadMsg:st.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),dead0:()=>this.ctx.go('GymEditor'),
            ...this.setupVals(reg,gym,gi)
        };
    }
}
