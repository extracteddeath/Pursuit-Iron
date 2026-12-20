// Gyms and equipment — board Gyms (+ GymsTablet). Reads readGymDashboard;
// every edit (plate pairs, machine on/off, default gym) is one reviewed
// registry change: reviewGymChange({registryRevision, gyms, defaultGymId})
// → acceptGymChange. The engine refuses changes during a workout.
import {Adapter} from '../board.js';
import {setDiscoveryVariantActive} from '../models/exercise-filters.mjs';
import {exerciseName} from '../models/today.mjs';

const num=n=>Number.isInteger(n)?String(n):String(Number(n.toFixed(2)));
const clone=x=>structuredClone(x);

export class GymsAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={gym:null};this.reg=null;}
    mount(){void this.load();}
    async load(){const g=await this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}));this.reg=g?.status==='gym_registry_ready'?g:null;this.err=this.reg?null:g?.reason;this.forceUpdate();}
    async commit(mutate,msg){
        const r0=this.reg?.registry;if(!r0)return;
        const gyms=clone(r0.gyms);let def=r0.defaultGymId;
        const res=mutate(gyms,d=>{def=d;});
        if(res===false)return;
        const rv=await this.run(()=>this.session.reviewGymChange({workspaceRevision:this.screen.workspaceRevision,registryRevision:r0.revision,gyms,defaultGymId:def}),{refresh:false});
        if(rv?.status!=='gym_registry_review'){this.snack('Not changed · '+String(rv?.reason??'').toLowerCase().replace(/_/g,' '));return;}
        const a=await this.run(()=>this.session.acceptGymChange({fingerprint:rv.approvalFingerprint,accepted:true}));
        if(!['gym_registry_update_ready','gym_registry_already_applied'].includes(a?.status)){this.snack('Not changed · '+String(a?.reason??'').toLowerCase().replace(/_/g,' '));return;}
        await this.load();if(msg)this.snack(msg);
    }
    renderVals(){
        const st=this.state,reg=this.reg?.registry;
        const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});
        const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
        if(!reg)return {gyms:[],units:[],bars:[],plates:[],machines:[],grids:[],maxLoad:'—',defTxt:this.err?'Unavailable':'Loading…',defFg:'var(--osv)'};
        const gi=Math.max(0,reg.gyms.findIndex(g=>g.id===(st.gym??reg.defaultGymId)));
        const gym=reg.gyms[gi];
        const barStock=gym.stocks.find(s=>s.inventory?.kind==='barbell');
        const unit=barStock?.inventory.unit??gym.stocks[0]?.inventory?.unit??'lb';
        const pairs=barStock?.inventory.platePairs??[];
        const max=barStock?barStock.inventory.barWeight+2*pairs.reduce((t,p)=>t+p.weight*p.pairs,0):0;
        const grids=gym.stocks.filter(s=>s.inventory?.kind==='grid').map(s=>({n:s.label,d:'Every '+num(s.inventory.increment)+' '+s.inventory.unit,v:num(s.inventory.minimum)+'–'+num(s.inventory.maximum)}));
        const setPairs=(w,d)=>this.commit(gs=>{const st2=gs[gi].stocks.find(s=>s.id===barStock.id);const p=st2.inventory.platePairs.find(x=>x.weight===w);const n=Math.max(0,p.pairs+d);if(n===p.pairs)return false;p.pairs=n;});
        const movs=gym.movements.flatMap(m=>m.variants.map(v=>({m,v})));
        return {
            unit,
            gyms:reg.gyms.map((g,i)=>({t:g.label,d:g.stocks.length+' stocks · '+g.movements.length+' lifts'+(g.id===reg.defaultGymId?' · default':''),...chip(i===gi),pick:()=>this.setState({gym:g.id})})),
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
            deadOn:!!st.deadMsg,deadMsg:st.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),dead0:()=>this.ctx.go('GymEditor')
        };
    }
}
