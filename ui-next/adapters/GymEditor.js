// Gym editor — board GymEditor (spec board; state from the action):
//   s0 the gym: name, default toggle, units, movements, add movement, archive
//   s3 archive confirmation
// Every change is one reviewed registry change (readGymDashboard →
// reviewGymChange({registryRevision, gyms, defaultGymId}) → acceptGymChange),
// approved with a second tap. Adding a movement registers it with one of the
// gym's existing stocks — nothing about the equipment is invented.
// Machine variants: tapping a lift adds another setup (B, C…) after review; labels and
// attachments aren't editable yet. The inventory editor (s1, Inventory) isn't ported.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {exerciseName} from '../models/today.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';

const words=plainReason;
const clone=x=>structuredClone(x);
const STOCK_FOR={barbell:'barbell',dumbbell:'dumbbell',cable:'cable',machine:'machine',leg_press:'machine',smith:'machine'};

export class GymEditorAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={s:0,adding:false,q:'',stock:null,pending:null,toast:''};this.reg=null;}
    mount(){void this.load();}
    async load(){const g=await this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}));this.reg=g?.status==='gym_registry_ready'?g:null;
        if(!this.reg)this.setState({toast:'Gyms unavailable · '+words(g?.reason)});else this.forceUpdate();}
    gym(){const r=this.reg?.registry;return r?.gyms.find(g=>g.id===(this.ctx.params?.gym??r.defaultGymId))??r?.gyms[0];}
    // First tap reviews and explains; the second tap (same key) applies.
    async change(key,label,mutate){
        const r0=this.reg?.registry;if(!r0)return;
        const p=this.state.pending;
        if(p?.key===key){
            const a=await this.run(()=>this.session.acceptGymChange({fingerprint:p.review.approvalFingerprint,accepted:true}));
            this.setState({pending:null,toast:['gym_registry_update_ready','gym_registry_already_applied'].includes(a?.status)?'Saved · '+label:'Not saved · '+words(a?.reason)});
            await this.load();return true;
        }
        const gyms=clone(r0.gyms);let def=r0.defaultGymId;
        if(mutate(gyms,d=>{def=d;})===false)return;
        const rv=await this.run(()=>this.session.reviewGymChange({workspaceRevision:this.screen.workspaceRevision,registryRevision:r0.revision,gyms,defaultGymId:def}),{refresh:false});
        if(rv?.status!=='gym_registry_review'){this.setState({toast:'Can’t change · '+words(rv?.reason)});return;}
        this.setState({pending:{key,review:rv},toast:label+'? Tap again to confirm.'});
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),reg=this.reg?.registry,gym=this.gym();
        const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});
        const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
        if(!gym)return {st:{s0:true},stl:[],gymName:'Gym',moves:[],catalog:[],stocks:[],dsw:sw(false),toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})};
        const gi=reg.gyms.indexOf(gym),isDef=reg.defaultGymId===gym.id;
        const units=[...new Set(gym.stocks.map(s=>s.inventory?.unit).filter(Boolean))];
        const stockLabel=id=>gym.stocks.find(s=>s.id===id)?.label??id;
        const have=new Set(gym.movements.map(m=>m.exerciseId));
        const q=S.q.trim().toLowerCase();
        const catalog=S.adding?EXERCISES.filter(e=>!have.has(e.id)&&!String(e.id).startsWith('custom:')&&(!q||e.name.toLowerCase().includes(q))).slice(0,20):[];
        const guess=e=>{const k=(e.equipment??[]).map(x=>STOCK_FOR[x]).find(Boolean);return gym.stocks.find(s=>k&&(s.id.includes(k)||String(s.inventory?.kind).includes(k)))?.id;};
        return {
            st:{s0:S.s===0,s1:false,s2:false,s3:S.s===3},stl:[],
            gymName:gym.label,
            dsw:sw(isDef),toggleDefault:()=>{if(isDef){set({toast:'Make another gym the default to change this.'});return;}
                void this.change('default','Make '+gym.label+' the default gym',(gs,setDef)=>setDef(gym.id));},
            unitsTxt:units.join(', ')||'No stock yet',unitsTag:units.length>1?'Mixed':(units[0]??''),
            movesTitle:gym.movements.length+' exercises set up here',
            moves:gym.movements.slice().sort((a,b)=>exerciseName(this.screen,a.exerciseId).localeCompare(exerciseName(this.screen,b.exerciseId))).map(m=>({
                n:exerciseName(this.screen,m.exerciseId),d:m.variants.map(v=>v.id+': '+(v.label??'')+' · '+stockLabel(v.stockId)+(v.active?'':' · off')).join(' · '),
                // Tap: add another registered setup for this lift (machine B, C…), loading from the
                // selected stock or the first setup's. Equipment switch in a workout picks between them.
                open:()=>{const used=new Set(m.variants.map(v=>v.id)),id='ABCDEFGHIJ'.split('').find(x=>!used.has(x));
                    if(!id){set({toast:'This lift already has 10 setups.'});return;}
                    const sid=S.stock??m.variants[0]?.stockId,n=exerciseName(this.screen,m.exerciseId);
                    void this.change('var:'+m.exerciseId+':'+id,'Add setup '+id+' for '+n+' (loads from '+stockLabel(sid)+')',gs=>{
                        const mm=gs[gi].movements.find(x=>x.exerciseId===m.exerciseId);
                        mm.variants.push({id,label:'Setup '+id,stockId:sid,active:true,attachments:['none'],defaultAttachmentId:'none'});});}})),
            addLbl:S.adding?'Done':'Add exercise',
            a:{b0:()=>{},b1:()=>{},b2:()=>{},b3:()=>set({adding:!S.adding}),b4:()=>{if(isDef){set({toast:'The default gym can’t be archived.'});return;}set({s:3});},
                b5:()=>{},b6:()=>void this.change('archive','Archive '+gym.label,gs=>{gs[gi].active=false;}).then(ok=>{if(ok)this.ctx.go('Gyms');}),b7:()=>set({s:0,pending:null})},
            adding:S.adding,q:S.q,setQ:e=>this.setState({q:e.target.value}),
            stocks:gym.stocks.map(s=>({t:s.label,...chip((S.stock??'')===s.id),pick:()=>set({stock:s.id,pending:null})})),
            catalog:catalog.map(e=>{const sid=S.stock??guess(e);return {n:e.name,d:sid?'Loads from '+stockLabel(sid):'Pick where its loads come from above',
                add:()=>{if(!sid){set({toast:'Pick where its loads come from first.'});return;}
                    void this.change('add:'+e.id+':'+sid,'Add '+e.name+' (loads from '+stockLabel(sid)+')',gs=>{gs[gi].movements.push({exerciseId:e.id,defaultId:'A',
                        variants:[{id:'A',label:'Standard',stockId:sid,active:true,attachments:['none'],defaultAttachmentId:'none'}]});
                        gs[gi].equipment=[...new Set([...(gs[gi].equipment??[]),...(e.equipment??[])])];});}};}),
            addNote:'Each exercise uses one of this gym’s stocks. Change plates and machines in Inventory.',
            archiveTitle:'Archive '+gym.label+'?',archiveText:'It disappears from gym pickers. Its workouts and machine histories stay.',
            toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
}
