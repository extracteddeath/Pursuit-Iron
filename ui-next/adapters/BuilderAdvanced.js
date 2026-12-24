// Advanced builder settings — board BuilderAdvanced (+ Tablet). Every row is
// a real normalizeBuilderChoices field; nothing here is decorative. Values
// live in the shared builder draft and reach the engine when the Builder's
// review step runs reviewCreatePlan, so the review shows their effect.
// The prototype's rows with no engine field (deload cadence, rep ranges by
// role, RIR ramp, variety) are left out until the engine exposes them
// (ENGINE-HANDOFF 21). Weekly ramp and the accessory set cap are real but
// limited to fixed hypertrophy programs; the review explains a refusal.
import {Adapter} from '../board.js';
import {builderDraft,ADV_DEFAULTS,EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';

const CAP_MUSCLES=[['chest','Chest'],['back','Back'],['quads','Quads'],['hamstrings','Hamstrings'],['glutes','Glutes'],['side_delts','Side delts'],
    ['rear_delts','Rear delts'],['front_delts','Front delts'],['biceps','Biceps'],['triceps','Triceps'],['calves','Calves'],['core','Core']];
const DIRECT_MUSCLES=[['lats','Lats'],['upper_back','Upper back'],['traps','Traps'],['forearms','Forearms'],...CAP_MUSCLES];
import {createElement as h,useState} from 'react';
import {DetailBar,Scroll} from '../kit.js';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
const ROWS=[
    ['Structure',[
        ['blockWeeks','Block length','weeks per block · named methods keep their own',['pick',[[null,'Goal default'],[4,'4 weeks'],[5,'5 weeks'],[6,'6 weeks'],[8,'8 weeks'],[10,'10 weeks']]]]]],
    ['Volume',[
        ['volumeApproach','Weekly volume','how many sets per muscle the engine aims for',['pick',[['minimalist','Lower'],['balanced','Balanced'],['high_volume','Higher']]]],
        ['weeklyVolumeRamp','Weekly ramp','fixed hypertrophy programs only',['pick',[['standard','Adds sets week to week'],['flat','Flat · same sets every week']]]],
        ['maximumAccessorySets','Sets per accessory','per session · fixed hypertrophy programs only',['pick',[[null,'Engine default'],[2,'Up to 2'],[3,'Up to 3'],[4,'Up to 4'],[5,'Up to 5'],[6,'Up to 6'],[8,'Up to 8']]]]]],
    ['Exercise selection',[
        ['spreadSessions','Balance sets and time','Redistribute eligible accessories between days while keeping the weekly dose.',['sw']],
        ['forearmsOnLower','Forearms on lower days','Allow isolated forearm work on Lower or Legs to ease crowded upper days.',['sw']],
        ['barbellCap','Barbell lifts per session','maximum number of barbell movements per workout',['step',0,12]],
        ['allowBodyweight','Bodyweight exercises','pull-ups, dips, push-ups',['sw']],
        ['allowTricepsOnLower','Triceps on lower days','balances upper-day time',['sw']]]],
    ['Loading',[
        ['strengthStyle','Main-lift loading','for strength-role lifts',['pick',[['top_backoff','Top set + back-off'],['straight_curve','Straight sets']]]]]],
    ['Sessions',[
        ['includeWarmups','Warm-up sets','generated before the first working set',['sw']],
        ['allowSupersets','Supersets','lets the engine pair compatible lifts',['sw']],
        ['automaticPairing','Automatic pairing','when supersets are on',['pick',[['none','Off · you choose'],['superset','Supersets'],['ordered_sequence','Ordered sequence']]]],
        ['readinessMode','Readiness review','uses recent logged training; never changes loads automatically',['pick',[['off','Off'],['advisory','Advisory'],['review','Review before starting']]]],
        ['liveAdjustmentEnabled','Live target review','suggests a change mid-workout when a set misses or is easier than planned; you approve',['sw']],
        ['lighterLoadsEnabled','Lighter weights below double progression','when live target review is on, lets it suggest a weight under what double progression set',['sw']],
        ['adaptiveRestEnabled','Adaptive rest review','suggests longer or shorter rest from your sets; you approve',['sw']]]],
    ['Direct reference minimums · up to 4 muscles',DIRECT_MUSCLES.map(([m,t])=>['min:'+m,t,'reference minimum · phase-scaled, not a guaranteed weekly total',['step',0,20]])],
    // directSessionCaps: at most 4 muscles, 2–20 direct sets each; fixed hypertrophy programs only.
    ['Session caps · up to 4 muscles',CAP_MUSCLES.map(([m,t])=>['cap:'+m,t,'most direct sets in one session',['step',0,20]])]
];

export class BuilderAdvancedAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={v:{...builderDraft.adv}};}
    putMinimum(m,n){
        const v={...this.state.v},mins={...(v.directMinimumSets??{})};
        if(n<2)delete mins[m];else{if(!(m in mins)&&Object.keys(mins).length>=4){this.setState({minimumFull:m});return;}mins[m]=n;}
        this.put('directMinimumSets',Object.keys(mins).length?mins:undefined);this.setState({minimumFull:null});
    }
    putCap(m,n){
        const v={...this.state.v},caps={...(v.directSessionCaps??{})};
        if(n<2)delete caps[m];else{if(!(m in caps)&&Object.keys(caps).length>=4){this.setState({capFull:m});return;}caps[m]=n;}
        if(Object.keys(caps).length)v.directSessionCaps=caps;else delete v.directSessionCaps;
        builderDraft.adv=v;this.session.invalidatePlanSettingsReview?.();if(builderDraft.state)builderDraft.state={...builderDraft.state,review:null};this.setState({v,capFull:null});
    }
    put(id,x){if(id==='equipment')builderDraft.equip=null;const v={...this.state.v};if(x===ADV_DEFAULTS[id]||x===undefined)delete v[id];else v[id]=x;builderDraft.adv=v;
        this.session.invalidatePlanSettingsReview?.();
        // A changed setting invalidates any review already shown.
        if(builderDraft.state)builderDraft.state={...builderDraft.state,review:null};
        this.setState({v});}
    renderVals(){
        const S=this.state;
        const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});
        const n=Object.keys(S.v).length;
        return {
            renderAdvanced:(a,model)=>h(AdvancedPanel,{a,model}),secs:ROWS.map(([t,rows])=>({t,rows:rows.map(([id,name,d,[kind,...o]])=>{
                if(id.startsWith('min:')){const m=id.slice(4),c=S.v.directMinimumSets?.[m]??0;
                    return {t:name,d:S.minimumFull===m?'Up to 4 muscles · clear another first':c?d:'Reference default',mod:!!c,isStep:true,isSw:false,isPick:false,val:c?String(c):'Default',
                        dn:()=>this.putMinimum(m,c<=2?0:c-1),up:()=>this.putMinimum(m,c?Math.min(20,c+1):2),sw:sw(false),swDisp:'none',flip:()=>{},cycle:()=>{}};}
                if(id.startsWith('cap:')){const m=id.slice(4),c=S.v.directSessionCaps?.[m]??0;
                    return {t:name,d:S.capFull===m?'Up to 4 muscles · set another to Off first':c?d:'no cap',mod:!!c,isStep:true,isSw:false,isPick:false,val:c?String(c):'Off',
                        dn:()=>this.putCap(m,c<=2?0:c-1),up:()=>this.putCap(m,c?Math.min(20,c+1):8),sw:sw(false),swDisp:'none',flip:()=>{},cycle:()=>{}};}
                const cur=id in S.v?S.v[id]:ADV_DEFAULTS[id],mod=id in S.v;
                const opts=kind==='pick'?o[0]:null,label=opts?(opts.find(x=>x[0]===cur)?.[1]??String(cur)):String(cur);
                return {t:name,d,mod,isStep:kind==='step',isSw:kind==='sw',isPick:kind==='pick',val:label,
                    dn:()=>kind==='step'&&this.put(id,Math.max(o[0],cur-1)),up:()=>kind==='step'&&this.put(id,Math.min(o[1],cur+1)),
                    sw:sw(!!cur),swDisp:kind==='sw'?'flex':'none',flip:()=>kind==='sw'&&this.put(id,!cur),
                    cycle:()=>{if(!opts)return;const i=opts.findIndex(x=>x[0]===cur);this.put(id,opts[(i+1)%opts.length][0]);}};
            })})),
            nMod:n?'('+n+')':'',reset:()=>{builderDraft.adv={};if(builderDraft.state)builderDraft.state={...builderDraft.state,review:null};this.session.invalidatePlanSettingsReview?.();this.setState({v:{}});}
        };
    }
}
function AdvancedPanel({a,model}){
 const [query,search]=useState(''),S=builderDraft.state,cur={...ADV_DEFAULTS,...a.state.v};
 const fixed=S.kind===0&&S.goal===0, cycle=S.kind===1;
 const selected=cur.excludedExerciseIds??[],q=query.toLowerCase().trim();
 const names=new Map(EXERCISES.map(e=>[e.id,e.name]));
 const results=q?EXERCISES.filter(e=>(e.name+' '+e.id.replaceAll('_',' ')).toLowerCase().includes(q)&&!selected.includes(e.id)).sort((a,b)=>a.name.localeCompare(b.name)):[];
 const chip={background:'var(--sch)',borderRadius:15,border:'none',color:'var(--os)',padding:'12px',fontSize:15,minHeight:44};
 const hint={color:'var(--osv)',fontSize:14,lineHeight:1.45};
 const section=(key,title,sub,body)=>h('details',{key,style:{padding:'0 16px',background:'var(--scl)',borderRadius:20}},
     h('summary',{style:{cursor:'pointer',fontSize:17,fontWeight:700,padding:'16px 0'}},title,h('div',{style:{...hint,fontWeight:400,marginTop:4}},sub)),body);
 const excluded=section('ex','Exclude exercises',selected.length?selected.length+' excluded from this plan':'Search the catalog to leave out a specific exercise.',
   h('div',{style:{display:'grid',gap:8,paddingBottom:16}},
   ...selected.map(id=>h('button',{key:id,style:chip,onClick:()=>a.put('excludedExerciseIds',selected.length>1?selected.filter(x=>x!==id):undefined)},'Remove exclusion · '+(names.get(id)??id))),
   h('input',{type:'search',style:{...chip,width:'100%',boxSizing:'border-box'},placeholder:'Search by exercise name','aria-label':'Search exercises to exclude',value:query,onChange:e=>search(e.target.value)}),
   q&&h('div',{style:hint},results.length?results.length+' matches · showing up to 20':'No more matching exercises'),
   ...results.slice(0,20).map(e=>h('button',{key:e.id,style:chip,disabled:selected.length>=100,onClick:()=>{a.put('excludedExerciseIds',[...selected,e.id]);search('')}},'Exclude '+e.name)),
   selected.length>=100&&h('span',null,'Remove an exclusion to add another.')));
 const auto=S.kind===2&&S.goal>0,rotate=auto&&cur.rotate;
 const rotation=auto&&section('rotation','Auto Coach blocks',rotate?'Three blocks · 10 weeks':'Single block · repeat with review',
    h('div',{style:{display:'grid',gap:10,paddingBottom:14}},
    h('div',{style:hint},(S.goal===2?'Hypertrophy → Strength → Peak':'Strength → Intensification → Peak')+' · 4, 4 and 2 weeks. Select at least one main lift. Future changes require review.'),
    h('button',{style:chip,onClick:()=>a.put('rotate',rotate?undefined:true)},rotate?'Use one block':'Use three blocks'),
    ...(rotate&&S.exp>0?[...(S.goal===1?[['intenseBlock','Intensification']]:[]),['strengthBlock','Strength'],['peakBlock','Peak']]:[]).map(([k,t])=>h('label',{key:k,style:{display:'grid',gap:6}},t+' loading',h('select',{style:chip,value:cur[k]??'',onChange:e=>a.put(k,e.target.value||undefined)},h('option',{value:''},'Plan default'),h('option',{value:'straight_curve'},'Straight sets'),h('option',{value:'top_backoff'},'Top set + back-off'))))));
 const sections=model.secs.map(({t,rows},i)=>{
   const plain=ROWS[i][1],controls=rows.map((r,j)=>{
     const [id,,,spec]=plain[j],value=cur[id];
     if(['spreadSessions','forearmsOnLower'].includes(id)&&(!['ulppl','pplul'].includes(S.split)||id==='forearmsOnLower'&&!cur.spreadSessions))return null;
     if(id==='strengthStyle'&&(S.exp===0||!cycle&&!rotate&&S.goal!==1)||id==='blockWeeks'&&rotate)return null;
     if(!r.mod&&((['maximumAccessorySets','weeklyVolumeRamp'].includes(id)&&!fixed)||(id==='automaticPairing'&&!cur.allowSupersets)||(id==='blockWeeks'&&cycle)))return null;
     const change=fn=>()=>fn();
     const desc=id==='strengthStyle'?(cycle?'Default for eligible heavy lifts. Open Blocks on review to choose a different style for each block.':'Eligible heavy lifts use this preference. The phase determines reps and effort. Lighter exposures keep their own targets.'):r.d;
     return h('div',{key:id,style:{display:'grid',gap:6,padding:'14px 0',borderTop:'1px solid var(--olv)'}},
        h('strong',null,r.t),h('div',{style:hint},desc),
        r.isPick?h('select',{'aria-label':r.t,value:String(value),style:{...chip,width:'100%'},onChange:e=>a.put(id,spec[1].find(([k])=>String(k)===e.target.value)[0])},...spec[1].map(([k,l])=>h('option',{value:String(k),key:String(k)},l))):
        r.isSw?h('button',{role:'switch','aria-checked':!!value,'aria-label':r.t,style:{...chip,background:value?'var(--p)':'var(--sch)',color:value?'var(--op)':'var(--os)'},onClick:()=>{if(id==='allowSupersets'&&value)a.put('automaticPairing','none');r.flip()}},value?'On':'Off'):
        h('div',{style:{display:'flex',gap:12,alignItems:'center'}},h('button',{style:chip,'aria-label':'Decrease '+r.t,onClick:change(r.dn)},'−'),h('b',null,r.val),h('button',{style:chip,'aria-label':'Increase '+r.t,onClick:change(r.up)},'+')));
   }).filter(Boolean);
   if(!controls.length||(!rows.some(r=>r.mod)&&((t.startsWith('Session caps')&&!fixed)||(t.startsWith('Direct')&&!(fixed||cycle&&S.goal===0&&builderDraft.blocks?.every(b=>b.phase==='hypertrophy_accumulation'))))))return null;
   const sub={Structure:'How long each training block lasts',Volume:rows[0].val+' weekly volume',Loading:rows[0].val+(cycle?' · edit each block from review':' · eligible main lifts'),Sessions:'Warm-ups, pairing, readiness and rest','Exercise selection':cur.barbellCap+' barbell '+(cur.barbellCap===1?'lift':'lifts')+' per session · bodyweight '+(cur.allowBodyweight?'allowed':'off')};
   return section(t,t,sub[t]??'Optional limits by muscle',controls);
 });
 const back=()=>a.ctx.go('Builder',{resume:1});
 return h('div',{className:'nx-screen'},h(DetailBar,{title:'Advanced settings',sub:'Changes stay in your draft',onBack:back}),
   h(Scroll,null,h('p',{style:hint},cycle?'For block length, deloads and individual loading choices, open Blocks on review.':'Hypertrophy and mixed blocks use phase rep targets. Top sets and back-offs are for eligible heavy work in strength, intensification and peak blocks.'),
   rotation,...sections,excluded,h('button',{style:chip,onClick:model.reset},'Reset advanced settings '+model.nMod)),
   h('button',{style:{...chip,margin:14,background:'var(--p)',color:'var(--op)',fontWeight:700},onClick:back},'Back to review'));
}
