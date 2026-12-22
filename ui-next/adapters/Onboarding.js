// First run — board Onboarding (+ Tablet). Shown on Today when the workspace
// has no saved program (screen status training_screen_selection_required with
// an empty library).
//   Start fresh: experience and gym type seed the builder draft (experience,
//   equipment preset), then "Build my program" opens the Builder.
//   Restore a backup / Upgrade from the old app: the existing reviewed import
//   flows (Data and backup). Nothing is restored or migrated from this screen.
// Units: the engine's durable preferred unit (profile event preferred_unit,
// reviewed and accepted; #1336 item 22). Registered stock and logged units are
// never converted.
import {createElement as h} from 'react';
const profileKey='pi:optional-profile:v1';
export function readProfile(){
    try{return JSON.parse(localStorage.getItem(profileKey))||{};}catch{return {};}
}
function profileForm(a){
    const S=a.state, saved=readProfile();
    const field=(k,label,opts={})=>h('label',{key:k,style:{display:'grid',gap:5,fontWeight:600}},label,
        h('input',{name:k,defaultValue:saved[k]??'',autoComplete:'off',...opts,
        style:{boxSizing:'border-box',width:'100%',padding:'13px 16px',borderRadius:16,border:'1px solid var(--ol)',color:'var(--os)',background:'var(--sch)',fontSize:16}}));
    const button=(label,fn,primary=false)=>h('button',{type:fn?'button':'submit',onClick:fn,style:{padding:'14px 18px',fontSize:16,fontWeight:650,borderRadius:30,background:primary?'var(--p)':'var(--sch)',color:primary?'var(--op)':'var(--os)'}},label);
    const editing=a.ctx.params?.profile==="1"; const finish=()=>editing?a.ctx.go("back"):a.setState({step:3,problem:''});
    return h('form',{style:{display:'grid',gap:15},onSubmit:e=>{
        e.preventDefault();
        const p=Object.fromEntries([...new FormData(e.currentTarget)].map(([k,v])=>[k,v.trim()]).filter(([,v])=>v));
        if(p.weight)p.unit=S.unit;
        delete p.gender;
        try{if(Object.keys(p).length)localStorage.setItem(profileKey,JSON.stringify(p));else localStorage.removeItem(profileKey);}
        catch{a.setState({problem:'Could not save this profile. You can skip it.'});return;}
        // The engine's strength profile drives the standards: sex, age and body weight.
        const ei=['novice','intermediate','advanced'].indexOf(p.experience);
        void saveStrengthProfile(a,p).finally(()=>{if(ei>=0)a.setState({exp:ei,expSaved:ei,expTouched:true});finish();});
    }},h('h1',{className:'disp',style:{fontSize:28,margin:0}},'About you'),
    h('div',{style:{lineHeight:1.45,color:'var(--osv)'}},'All fields are optional. Your standards choice, age and body weight set your strength standards; they don’t change your plan.'),
    field('name','Name',{maxLength:60}),
    // Strength standards are published for male and female lifters; this sets which table they use.
    h('label',{key:'sex',style:{display:'grid',gap:5,fontWeight:600}},'Strength standards',
        h('select',{name:'sex',defaultValue:saved.sex??'','aria-label':'Strength standards table',
            style:{boxSizing:'border-box',width:'100%',padding:'13px 16px',borderRadius:16,border:'1px solid var(--ol)',color:'var(--os)',background:'var(--sch)',fontSize:16}},
            h('option',{value:''},'Prefer not to say (no standards)'),h('option',{value:'male'},'Male'),h('option',{value:'female'},'Female'))),
    // B1128: experience lives in the profile; program creation reads it.
    h('label',{key:'experience',style:{display:'grid',gap:5,fontWeight:600}},'Training experience',
        h('select',{key:'exp-'+S.exp,name:'experience',defaultValue:['novice','intermediate','advanced'][S.exp]??'intermediate','aria-label':'Training experience',
            style:{boxSizing:'border-box',width:'100%',padding:'13px 16px',borderRadius:16,border:'1px solid var(--ol)',color:'var(--os)',background:'var(--sch)',fontSize:16}},
            h('option',{value:'novice'},'New to lifting'),h('option',{value:'intermediate'},'Intermediate'),h('option',{value:'advanced'},'Advanced'))),
    field('age','Age in years',{type:'number',min:1,max:125,step:1,inputMode:'numeric'}),
    field('weight','Body weight ('+S.unit+')',{type:'number',min:0.01,step:'any',inputMode:'decimal',defaultValue:saved.unit===S.unit?saved.weight??'':''}),
    saved.weight&&saved.unit!==S.unit?h('div',null,'Saved weight is '+saved.weight+' '+saved.unit+'. Enter the new value or skip to keep it. Saving a blank field clears it.'):null,
    S.problem?h('div',{role:'alert'},S.problem):null,button(editing?'Save profile':'Save and continue',null,true),
    editing?button('Cancel',finish):button('Skip for now',finish),editing?null:button('Back',()=>a.setState({step:1})),
    Object.keys(saved).length?button('Clear saved profile',()=>{try{localStorage.removeItem(profileKey);finish()}catch{a.setState({problem:'Could not clear profile.'})}}):null);
}
import {Adapter} from '../board.js';
import {GymChecklist,gymEquipment} from '../screens/builder-equipment.js';
import {GymLoads,defaultLoads,loadsProblem,saveGymSetup} from '../screens/gym-loads.js';
import {builderDraft,resetBuilderDraft,EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';

// The engine's preferred unit for new manual weights (defaults to lb).
export const readUnit=screen=>screen?.preferredUnit==='kg'?'kg':'lb';
export async function savePreferredUnit(adapter,unit){
    const s=adapter.screen;if(readUnit(s)===unit)return true;
    const rv=await adapter.run(()=>adapter.session.reviewProfileChange({workspaceRevision:s.workspaceRevision,type:'preferred_unit',value:{unit},previousEventId:s.preferredUnitEventId??null}),{refresh:false});
    if(rv?.status!=='profile_change_review')return false;
    const r=await adapter.run(()=>adapter.session.acceptProfileChange({fingerprint:rv.approvalFingerprint,accepted:true}));
    return r?.status==='profile_event_ready';
}
async function saveStrengthProfile(a,p){
    try{
        const dash=await a.fetch(rev=>a.session.readProfileDashboard({workspaceRevision:rev})),cur=dash?.profile;
        const change=async(type,value,previousEventId)=>{const s=a.screen;
            const rv=await a.run(()=>a.session.reviewProfileChange({workspaceRevision:s.workspaceRevision,type,value,previousEventId}),{refresh:false});
            if(rv?.approvalFingerprint)await a.run(()=>a.session.acceptProfileChange({fingerprint:rv.approvalFingerprint,accepted:true}));};
        const age=Number(p.age);
        const sexed=p.sex==='male'||p.sex==='female',experience=['novice','intermediate','advanced'].includes(p.experience)?p.experience:null;
        if(sexed||experience){
            const birthDate=Number.isSafeInteger(age)&&age>0?(new Date().getFullYear()-age)+'-07-01':cur?.settings?.birthDate;
            await change('profile',{...(cur?.settings??{}),...(sexed?{reference:p.sex,...(birthDate?{birthDate,birthEstimated:Number.isSafeInteger(age)&&age>0?true:cur?.settings?.birthEstimated}:{})}:{}),
                ...(experience?{experience}:{})},cur?.profileEventId??null);
        }
        const w=Number(p.weight);
        if(Number.isFinite(w)&&w>0)await change('weigh_in',{measurementId:'w-'+Date.now().toString(36),observedAt:Date.now()-1000,mass:{value:w,unit:p.unit??'lb'}},null);
    }catch{}
}
const GYMS=[['Full gym','Barbells, machines, cables','full'],['Home gym','Rack, barbell, dumbbells','home'],['Dumbbells only','Adjustable or fixed','dumbbell']];

export class OnboardingAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={step:ctx.params?.profile==='1'?2:0,path:0,unit:readUnit(ctx.screen),exp:1,gym:0};}
    mount(){
        void this.fetch(rev=>this.session.readProfileDashboard({workspaceRevision:rev})).then(d=>{
            const i=['novice','intermediate','advanced'].indexOf(d?.profile?.settings?.experience);
            if(i>=0&&!this.state.expTouched)this.setState({exp:i,expSaved:i});
        });
        void this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev})).then(r=>{
            if(r?.status!=='gym_registry_ready')return;
            const gyms=r.registry.gyms.filter(g=>g.active&&gymEquipment(g).length);
            const def=gyms.find(g=>g.id===r.registry.defaultGymId);
            this.setState({gyms,...(def&&!this.state.touched?{savedGym:def,gear:gymEquipment(def)}:{})});
        });
    }
    gear(){return this.state.gear??EQUIPMENT_PRESETS[GYMS[this.state.gym][2]].list;}
    async saveGym(){
        if(this.savingGym)return;
        const S=this.state,loads=S.loads??defaultLoads(S.unit),problem=loadsProblem(this.gear(),loads);
        if(problem){this.setState({problem});return;}
        this.savingGym=true;
        try{
            const r=await saveGymSetup(this.session,{id:'my-gym',label:GYMS[S.gym][0],unit:S.unit,equipment:this.gear(),loads});
            if(!r.ok){this.setState({problem:'Your gym wasn’t saved. Check the numbers and try again.'});return;}
            this.setState({savedGym:r.gym,gear:this.gear(),loads,problem:'',step:2});
        }finally{this.savingGym=false;}
    }
    async finish(){
        // B1128: the experience picked here is saved to the profile once;
        // program creation reads it from there.
        if(this.state.expSaved!==this.state.exp)await saveStrengthProfile(this,{experience:['novice','intermediate','advanced'][this.state.exp]});
        if(builderDraft.state){this.ctx.go('Builder',{resume:'1'});return;}
        resetBuilderDraft();
        builderDraft.state={step:0,fromSetup:true,kind:1,goal:0,exp:this.state.exp,days:4,len:60,split:'upper_lower',mus:{},review:null,msg:''};
        builderDraft.adv={equipment:GYMS[this.state.gym][2]};
        const g=this.state.savedGym;
        builderDraft.equip={source:g?'gym':'custom',key:g?.id??'setup',label:g?.label??GYMS[this.state.gym][0]+' setup',list:[...this.gear()]};
        this.ctx.go('Builder',{resume:'1'});
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o);
        const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
        const card=on=>({on:on?'true':'false',r:on?'16px':'24px',bg:on?'var(--p)':'var(--scl)',fg:on?'var(--op)':'var(--os)'});
        return {
            bars:[0,1,2,3].map(i=>i<=S.step?'var(--p)':'var(--schh)'),
            s0:S.step===0,s1new:S.step===1,s1restore:false,profile:S.step===2?profileForm(this):null,s2:S.step===3,showFoot:S.step<2,
            // Choosing the unit here is the explicit consent; the engine reviews it first.
            units:['lb','kg'].map(t=>({t,...seg(S.unit===t),pick:async()=>{set({unit:t});if(!await savePreferredUnit(this,t))set({unit:readUnit(this.screen)});}})),
            paths:[builderDraft.state?['Resume saved program draft','Keep your choices and return to the builder']:['Start fresh','Build a program from your goal, schedule and gym'],['Restore a backup','Bring back programs, history and settings from a file'],['Import reference history','Use a compatible Pursuit CSV.'],...(!builderDraft.state?[['Browse templates','Compare splits and named programs before choosing.']]:[])]
                .map((p,i)=>({t:p[0],d:p[1],...card(S.path===i),pick:()=>set({path:i})})),
            exp:[['New to lifting','Under a year of consistent training'],['Intermediate','1–4 years; you know RIR and progression'],['Advanced','4+ years; progress takes planning']]
                .map((e,i)=>({t:e[0],d:e[1],...card(S.exp===i),pick:()=>set({exp:i,expTouched:true})})),
            gyms:[...GYMS.map((g,i)=>({t:g[0],d:g[1],...card(!S.savedGym&&S.gym===i),pick:()=>set({gym:i,gear:null,savedGym:null,touched:true})})),
                ...(S.gyms??[]).map(g=>({t:g.label,d:'Saved gym',...card(S.savedGym?.id===g.id),pick:()=>set({savedGym:g,gear:gymEquipment(g),touched:true})}))],
            gearCheck:S.step===1?h('div',{style:{display:'grid',gap:12}},
                h(GymChecklist,{session:this.session,list:this.gear(),allowSave:false,onChange:(gear,g)=>set({gear,savedGym:g??null,touched:true})}),
                // B1128: the full gym setup, saved as the default gym on Continue.
                S.savedGym&&S.savedGym.id!=='host:my-gym'?null:h(GymLoads,{unit:S.unit,equipment:this.gear(),loads:S.loads??defaultLoads(S.unit),onChange:loads=>set({loads,problem:''})}),
                S.problem&&S.step===1?h('div',{role:'alert',style:{color:'var(--err)',fontWeight:600}},S.problem):null):null,
            restoreTitle:'',restoreText:'',restoreRows:[],
            doneTitle:'Now, your program',doneText:['New to lifting','Intermediate','Advanced'][S.exp]+' · '+(S.savedGym?.label??GYMS[S.gym][0])+' · '+this.gear().length+' equipment types · '+S.unit+'. Next, choose your schedule, supersets and barbell limit. You can edit everything before you create the plan.',
            doneHref:'',doneCta:builderDraft.state?'Resume saved program draft':'Build my program',done:()=>this.finish(),
            back:()=>S.step>0&&set({step:S.step-1}),backFg:S.step>0?'var(--p)':'var(--ol)',
            // Restore and upgrade use the existing reviewed flows in Data and backup.
            next:()=>{if(S.step===1&&!this.gear().length)return;if(S.step===1&&(!S.savedGym||S.savedGym.id==='host:my-gym')){void this.saveGym();return;}if(S.step===0&&S.path===0&&builderDraft.state){this.finish();return;}if(S.step===0&&S.path===3){this.ctx.go('ProgramLibrary',{tab:'1'});return;}if(S.step===0&&S.path>0){this.ctx.go('Data');return;}set({step:Math.min(2,S.step+1)});},
            nextLbl:S.step===0&&S.path===3?'View templates':S.step===0&&S.path>0?'Open Data and backup':'Continue'
        };
    }
}
