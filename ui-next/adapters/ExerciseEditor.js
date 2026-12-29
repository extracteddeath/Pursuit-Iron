// Custom exercise — board ExerciseEditor (spec board), params {exerciseId?, name?}.
// Engine model (training-profile custom_exercise): a personal exercise is a
// name + a required catalog base it inherits muscles, equipment and movement
// from, plus notes; it can be archived. It's a durable personal library entry,
// not a programmable catalog exercise. Every save is a reviewed profile event.
// Duplicate names are refused by the engine; the UI offers the existing one or
// a variant name.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {regionOf} from '../../rewrite-engine/exercise-groups.mjs';

const words=plainReason;
const ROLE={primary_strength:'Main lift',secondary_strength:'Secondary lift'};
// Independent isolation definitions (engine: independent-exercise-definition.mjs).
const FAM=[['elbow_flexion','Curl','biceps'],['elbow_extension','Triceps extension','triceps'],['lateral_raise','Lateral raise','side_delts'],['rear_delt','Rear delt','rear_delts'],
    ['chest_adduction','Chest fly','chest'],['knee_flexion','Leg curl','hamstrings'],['knee_extension','Leg extension','quads'],['calf','Calf raise','calves'],
    ['wrist_flexion','Wrist curl','forearms'],['wrist_extension','Reverse wrist curl','forearms'],['hip_abduction','Hip abduction','abductors'],
    ['hip_adduction','Hip adduction','adductors'],['shoulder_elevation','Shrug','traps'],['core','Core','core']];
const SECS=['chest','biceps','triceps','side_delts','rear_delts','front_delts','forearms','traps','quads','hamstrings','glutes','calves','core','adductors','abductors'];
const MW=m=>m.replace(/_/g,' ').replace('delts','delts');
const REPS=[[6,12],[8,15],[10,20],[12,25]];
const chip=(t,on,pick)=>({t,on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',pick});
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'exercise';

export class ExerciseEditorAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={name:ctx.params?.name??null,base:null,notes:null,q:'',pick:false,dup:null,confirm:null,toast:'',mode:'base',fam:'elbow_flexion',equip:'cable',secs:[],reps:1};this.p=null;}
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
        const list=r=>mus.filter(([,c])=>c.role===r).map(([m])=>regionOf(base,m).replace(/_/g,' ')).join(', ');
        const existing=S.dup?[...EXERCISES.map(e=>({id:e.id,n:e.name})),...all.map(c=>({id:c.exerciseId,n:c.name}))].find(x=>x.n.toLowerCase()===S.dup.toLowerCase()):null;
        const indep=cur?!!cur.independentDefinition:S.mode==='indep',def=cur?.independentDefinition;
        const valid=name.trim().length>0&&name.length<=80&&(indep||!!base);
        const famK=def?.movementFamily??S.fam,prim=FAM.find(x=>x[0]===famK)?.[2];
        const defVal=()=>({schemaVersion:1,equipment:[S.equip],movementFamily:S.fam,loadingMode:'external_load',practicalReps:[...REPS[S.reps]],
            muscles:{[prim]:{role:'primary',credit:1},...Object.fromEntries(S.secs.filter(m=>m!==prim).map(m=>[m,{role:'secondary',credit:.5}]))}});
        const archived=!!cur?.archived;
        return {
            st:{s0:true},stl:[],title:cur?(archived?'Archived exercise':'Edit exercise'):'Custom exercise',
            sub:'Shows in search and history like any other',
            name,setName:e=>this.setState({name:e.target.value,dup:null}),nameLbl:'Exercise name',
            dupOn:!!S.dup,dupT:'“'+(S.dup??'')+'” already exists',
            useExisting:()=>existing?.id?.startsWith('custom:')?this.ctx.go('ExerciseEditor',{exerciseId:existing.id}):this.ctx.go('Exercises',{q:existing?.n??S.dup}),
            makeVariant:()=>set({name:name.trim()+' · '+(base?.name.split(' ')[0]??'Variant'),dup:null}),
            modes:cur?[]:[['base','Like an existing one'],['indep','Define it yourself']].map(([k,t])=>({k,t,on:S.mode===k?'true':'false',bg:S.mode===k?'var(--s)':'transparent',pick:()=>set({mode:k})})),
            defOn:indep,baseHdOn:!indep,
            fams:indep?FAM.map(([k,t,m])=>chip(t.toLowerCase()===MW(m)?t:t+' · '+MW(m),famK===k,cur?()=>{}:()=>set({fam:k,secs:S.secs.filter(x=>x!==m)}))):[],
            equips:indep?['machine','cable','dumbbell'].map(e=>chip(e[0].toUpperCase()+e.slice(1),(def?.equipment?.[0]??S.equip)===e,cur?()=>{}:()=>set({equip:e}))):[],
            secs:indep?SECS.filter(m=>m!==prim).map(m=>{const on=def?def.muscles[m]?.role==='secondary':S.secs.includes(m);
                return chip(MW(m),on,cur?()=>{}:()=>set({secs:on?S.secs.filter(x=>x!==m):[...S.secs,m].slice(0,3)}));}):[],
            reps:indep?REPS.map((r,i)=>chip(r[0]+'–'+r[1],def?JSON.stringify(def.practicalReps)===JSON.stringify(r):S.reps===i,cur?()=>{}:()=>set({reps:i}))):[],
            defNote:cur?'These can’t change once saved; rename or archive is still possible. Make a new one for a different movement.':'Isolation lifts only. You choose what it trains; nothing is borrowed from another exercise. It can be used in Quick workouts on your registered equipment, not yet in programs.',
            baseT:'Based on (required)',pickOn:!indep&&(S.pick||!base),
            q:S.q,setQ:e=>this.setState({q:e.target.value}),qLbl:'Search the exercise it’s like',
            results:results.map(e=>({n:e.name,d:(e.equipment??[]).join(', ')||'bodyweight',bg:e.id===baseId?'var(--pc)':'transparent',mark:e.id===baseId?'✓':'',pick:()=>set({base:e.id,pick:false,q:''})})),
            baseOn:!indep&&!!base&&!S.pick,b:base?{n:base.name,d:'Inherits muscles and movement · tap to change',bg:'transparent',mark:'›',pick:()=>set({pick:true})}:{n:'',d:'',bg:'',mark:'',pick:()=>{}},
            inhOn:!indep&&!!base,baseName:base?.name??'',
            inh:base?[{k:'Direct',v:list('primary')||'—'},{k:'Secondary',v:list('secondary')||'—'},{k:'Equipment',v:(base.equipment??[]).join(', ')||'bodyweight'},
                ...(ROLE[base.role]?[{k:'Role',v:ROLE[base.role]}]:[])].map(r=>({...r,c:r})).map(({k,v})=>({k,v})):[],
            notes,setNotes:e=>this.setState({notes:e.target.value}),
            archOn:!!cur,archLbl:S.confirm==='arch'?(archived?'Confirm restore':'Confirm archive'):(archived?'Restore exercise':'Archive exercise'),
            archive:()=>S.confirm!=='arch'?set({confirm:'arch'}):void this.save({exerciseId:cur.exerciseId,name:cur.name,baseExerciseId:cur.baseExerciseId,notes:cur.notes,archived:!archived,
                ...(cur.independentDefinition?{independentDefinition:structuredClone(cur.independentDefinition)}:{})},cur.eventId??null,archived?'Restored':'Archived · history kept'),
            createLbl:cur?'Save':'Create',
            create:()=>{if(!valid){set({toast:(indep||base)?'Give it a name':'Pick the exercise it’s based on'});return;}
                const v={exerciseId:cur?.exerciseId??'custom:'+slug(name)+'-'+Date.now().toString(36),name:name.trim(),baseExerciseId:indep?null:base.id,notes,archived:cur?.archived??false,
                    ...(indep?{independentDefinition:cur?structuredClone(cur.independentDefinition):defVal()}:{})};
                void this.save(v,cur?.eventId??null,cur?'Saved':'Created '+v.name,()=>!cur&&this.ctx.go('Exercises'));},
            toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
}
