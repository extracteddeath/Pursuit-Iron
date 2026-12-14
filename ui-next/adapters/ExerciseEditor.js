// Custom exercise — board ExerciseEditor (spec board), params {exerciseId?, name?}.
// Engine model (training-profile custom_exercise): a personal exercise is a
// name + a required catalog base it inherits muscles, equipment and movement
// from, plus notes; it can be archived. It's a durable personal library entry,
// not a programmable catalog exercise. Every save is a reviewed profile event.
// Duplicate names are refused by the engine; the UI offers the existing one or
// a variant name.
import {Adapter} from '../board.js';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';

const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const ROLE={primary_strength:'Main lift',secondary_strength:'Secondary lift'};
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'exercise';

export class ExerciseEditorAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={name:ctx.params?.name??null,base:null,notes:null,q:'',pick:false,dup:null,confirm:null,toast:''};this.p=null;}
    mount(){void this.load();}
    async load(){const p=await this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev}));this.p=p?.profile??null;this.forceUpdate();}
    current(){const id=this.ctx.params?.exerciseId;return id?(this.p?.customExercises??[]).find(c=>c.exerciseId===id)??null:null;}
    async save(value,previousEventId,label,after){
        const rv=await this.run(()=>this.session.reviewProfileChange({workspaceRevision:this.screen.workspaceRevision,type:'custom_exercise',value,previousEventId}),{refresh:false});
        if(!rv?.approvalFingerprint){
            if(rv?.reason==='DUPLICATE_CUSTOM_EXERCISE_NAME'||/DUPLICATE/.test(rv?.detail?.reason??''))this.setState({dup:value.name});
            else this.setState({toast:'Not saved · '+words(rv?.detail?.reason??rv?.reason)});
            return;
        }
        const a=await this.run(()=>this.session.acceptProfileChange({fingerprint:rv.approvalFingerprint,accepted:true}));
        if(a?.status!=='profile_event_ready'){this.setState({toast:'Not saved · '+words(a?.reason)});return;}
        this.setState({toast:label,dup:null,confirm:null});await this.load();after?.();
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),cur=this.current(),all=this.p?.customExercises??[];
        const name=S.name??cur?.name??'',notes=S.notes??cur?.notes??'',baseId=S.base??cur?.baseExerciseId??null,base=EXERCISES.find(e=>e.id===baseId);
        const q=S.q.trim().toLowerCase();
        const results=(S.pick||!base)?EXERCISES.filter(e=>!q||e.name.toLowerCase().includes(q)).slice(0,12):[];
        const mus=base?Object.entries(base.muscles??{}):[];
        const list=r=>mus.filter(([,c])=>c.role===r).map(([m])=>m.replace(/_/g,' ')).join(', ');
        const existing=S.dup?[...EXERCISES.map(e=>({id:e.id,n:e.name})),...all.map(c=>({id:c.exerciseId,n:c.name}))].find(x=>x.n.toLowerCase()===S.dup.toLowerCase()):null;
        const valid=name.trim().length>0&&name.length<=80&&!!base;
        const archived=!!cur?.archived;
        return {
            st:{s0:true},stl:[],title:cur?(archived?'Archived exercise':'Edit exercise'):'Custom exercise',
            sub:'Shows in search and history like any other',
            name,setName:e=>this.setState({name:e.target.value,dup:null}),nameLbl:'Exercise name',
            dupOn:!!S.dup,dupT:'“'+(S.dup??'')+'” already exists',
            useExisting:()=>existing?.id?.startsWith('custom:')?this.ctx.go('ExerciseEditor',{exerciseId:existing.id}):this.ctx.go('Exercises',{q:existing?.n??S.dup}),
            makeVariant:()=>set({name:name.trim()+' · '+(base?.name.split(' ')[0]??'Variant'),dup:null}),
            baseT:'Based on (required)',pickOn:S.pick||!base,
            q:S.q,setQ:e=>this.setState({q:e.target.value}),qLbl:'Search the exercise it’s like',
            results:results.map(e=>({n:e.name,d:(e.equipment??[]).join(', ')||'bodyweight',bg:e.id===baseId?'var(--pc)':'transparent',mark:e.id===baseId?'✓':'',pick:()=>set({base:e.id,pick:false,q:''})})),
            baseOn:!!base&&!S.pick,b:base?{n:base.name,d:'Inherits muscles and movement · tap to change',bg:'transparent',mark:'›',pick:()=>set({pick:true})}:{n:'',d:'',bg:'',mark:'',pick:()=>{}},
            inhOn:!!base,baseName:base?.name??'',
            inh:base?[{k:'Direct',v:list('primary')||'—'},{k:'Secondary',v:list('secondary')||'—'},{k:'Equipment',v:(base.equipment??[]).join(', ')||'bodyweight'},
                ...(ROLE[base.role]?[{k:'Role',v:ROLE[base.role]}]:[])].map(r=>({...r,c:r})).map(({k,v})=>({k,v})):[],
            notes,setNotes:e=>this.setState({notes:e.target.value}),
            archOn:!!cur,archLbl:S.confirm==='arch'?(archived?'Confirm restore':'Confirm archive'):(archived?'Restore exercise':'Archive exercise'),
            archive:()=>S.confirm!=='arch'?set({confirm:'arch'}):void this.save({...cur,exerciseId:cur.exerciseId,name:cur.name,baseExerciseId:cur.baseExerciseId,notes:cur.notes,archived:!archived},cur.eventId??null,archived?'Restored':'Archived · history kept'),
            engOn:false,createLbl:cur?'Save':'Create',
            create:()=>{if(!valid){set({toast:base?'Give it a name':'Pick the exercise it’s based on'});return;}
                const v={exerciseId:cur?.exerciseId??'custom:'+slug(name)+'-'+Date.now().toString(36),name:name.trim(),baseExerciseId:base.id,notes,archived:cur?.archived??false};
                void this.save(v,cur?.eventId??null,cur?'Saved':'Created '+v.name,()=>!cur&&this.ctx.go('Exercises'));},
            toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
}
