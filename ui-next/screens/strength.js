// Builder › Strength lifts — prototype StrengthPriorities (step 5), hand-ported.
// Choices live in builderDraft.lifts and reach the engine as builder anchors
// through Builder.choices(); see models/strength-lifts.mjs for placement.
// Named methods (5/3/1, Texas, SBD …) set their own main lifts: read-only here.
import {createElement as h,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,Chips,Segmented,Button} from '../kit.js';
import {catalogExerciseEligible} from '../../rewrite-engine/catalog-contract.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {builderDraft,ADV_DEFAULTS,EQUIPMENT_PRESETS} from '../models/builder-draft.mjs';
import {LIFTS,IMPORTANCE,defaultLift,placeLifts,effectiveLifts} from '../models/strength-lifts.mjs';
import {methodPolicyForSplit,publicSplitName} from '../../modules/next-engine/method-policy.js';

const INTENT={full:'Full',upper:'Upper',lower:'Lower',push:'Push',pull:'Pull',legs:'Legs',chest:'Chest',back_day:'Back',shoulders:'Shoulders',arms:'Arms',
    chest_back:'Chest + Back',shoulders_arms:'Shoulders + Arms',torso:'Torso',limbs:'Limbs',glute:'Glutes',core_day:'Core'};
import {draftExclusions} from './builder-equipment.js';
const dayName=(d,i)=>'Day '+(i+1)+' · '+(INTENT[d.intent]??String(d.intent).replace(/_/g,' '));

const liftLabel=a=>{const l=LIFTS.find(x=>x.main===a.exerciseId||x.extra.some(e=>e[0]===a.exerciseId));
    return a.role==='primary_strength'?l.name:(l.extra.find(e=>e[0]===a.exerciseId)?.[1]??'')+' '+l.name.toLowerCase()+' (lighter)';};

export function StrengthScreen({onBack}){
    const S=builderDraft.state;
    const [lifts,setLifts]=useState(()=>Object.fromEntries(LIFTS.map(l=>[l.key,{...defaultLift(),...(effectiveLifts(builderDraft)?.[l.key]??{})}])));
    if(!S)return h('div',{className:'nx-screen'},h(DetailBar,{title:'Strength lifts',onBack}),h(Scroll,null,h(Note,null,'Start a new program first.')));
    const named=methodPolicyForSplit(S.split).mode==='pursuit_interpretation';
    const set=(k,o)=>{const next={...lifts,[k]:{...lifts[k],...o}};setLifts(next);builderDraft.lifts=next;};
    const plan=placeLifts(S.split,S.days,lifts),days=plan.days;
    const A={...ADV_DEFAULTS,...builderDraft.adv},gear=new Set(builderDraft.equip?.list??EQUIPMENT_PRESETS[A.equipment].list);
    const warnings=days.flatMap((d,i)=>{
        const ex=plan.anchors.filter(a=>a.dayId===d.id).map(a=>EXERCISES.find(e=>e.id===a.exerciseId)).filter(Boolean);
        const missing=ex.filter(e=>!catalogExerciseEligible(e,gear,A.allowBodyweight,new Set(draftExclusions(A.excludedExerciseIds))));
        return [ex.filter(e=>e.flags.barbell).length>A.barbellCap?'Day '+(i+1)+' exceeds the barbell limit of '+A.barbellCap+'. Change frequency or workout rules.':null,
            missing.length?missing.map(e=>e.name).join(', ')+' unavailable on day '+(i+1)+'. Check equipment and exclusions.':null].filter(Boolean);
    });
    const where=k=>(plan.byLift[k]??[]).map(id=>{const i=days.findIndex(d=>d.id===id);return dayName(days[i],i);}).join(' + ');
    const any=LIFTS.some(l=>lifts[l.key].on);
    const fitLine=LIFTS.filter(l=>plan.byLift[l.key]?.length).map(l=>l.name.toLowerCase()+' '+where(l.key)).join(', ');
    return h('div',{className:'nx-screen'},
        h(DetailBar,{title:'Strength lifts',sub:'Builder · '+publicSplitName(S.split)+' · '+S.days+' days',onBack}),
        h(Scroll,null,
            !named&&warnings.map((w,i)=>h(Note,{key:i,tone:'ec'},w)),
            named?h(Note,{title:publicSplitName(S.split)+' sets its own main lifts'},'This method decides which lifts are trained heavy and on which day. Pick a general split to choose them yourself.'):
            [h('p',{key:'i',style:{margin:'0 4px',fontSize:14,color:'var(--osv)'}},'Pick which of the big four you train as main lifts. None are required.'),
            ...LIFTS.map(l=>{const c=lifts[l.key];
                return h('div',{key:l.key,className:'nx-card','data-lift':l.key,style:{borderRadius:24,background:'var(--scl)',padding:16,display:'flex',flexDirection:'column',gap:10}},
                    h('div',{style:{display:'flex',alignItems:'center',gap:12}},
                        h('span',{style:{flex:1}},h('span',{className:'emph',style:{display:'block',fontSize:17}},l.name),
                            h('span',{style:{display:'block',fontSize:13,color:'var(--osv)'}},c.on?(plan.byLift[l.key]?.length?where(l.key):'Can\'t be placed on this split'):'Not trained as a main lift. Its muscles are still covered.')),
                        h('button',{type:'button',role:'switch','aria-checked':c.on?'true':'false','aria-label':l.name+' as a main lift',onClick:()=>set(l.key,{on:!c.on}),
                            style:{width:52,height:32,borderRadius:999,flex:'none',border:c.on?'none':'2px solid var(--ol)',background:c.on?'var(--p)':'var(--schh)',position:'relative',padding:0}},
                            h('i',{style:{position:'absolute',top:c.on?4:6,left:c.on?24:6,width:c.on?24:16,height:c.on?24:16,borderRadius:999,background:c.on?'var(--op)':'var(--ol)'}}))),
                    c.on&&[h(Overline,{key:'io'},'Importance'),
                        h(Chips,{key:'ic',label:'Importance',value:c.imp,onChange:v=>set(l.key,{imp:v}),options:IMPORTANCE.map(([v,t])=>({value:v,label:t}))}),
                        h(Overline,{key:'fo'},'Per week'),
                        h(Segmented,{key:'fs',label:'Per week',value:c.n,onChange:v=>set(l.key,{n:v}),options:[1,2,3].map(n=>({value:n,label:n+'×'}))}),
                        c.n>1&&[h(Overline,{key:'vo'},'Later exposures'),
                            h(Chips,{key:'vc',label:'Later exposures',value:c.variant,onChange:v=>set(l.key,{variant:v}),options:l.extra.map(([,t],i)=>({value:i,label:t}))}),
                            h('div',{key:'vn',style:{fontSize:12,color:'var(--osv)'}},'Lighter than the main exposure.')]]);
            }),
            plan.refused.length?h(Note,{key:'r',tone:'ec',title:'Doesn\'t fit '+publicSplitName(S.split)+' '+S.days+' days'},
                plan.refused.map(r=>LIFTS.find(l=>l.key===r.key).name+': '+r.reason).join(' · ')+'. Lower its days per week or pick another split.'):
            any&&h(Note,{key:'f',title:'Fits '+publicSplitName(S.split)+' '+S.days+' days'},fitLine.replace(/^./,x=>x.toUpperCase())+'.'),
            h(Grp,{key:'d',label:'Days'},days.map((d,i)=>h(Li,{key:d.id,title:dayName(d,i),
                sub:plan.anchors.filter(a=>a.dayId===d.id).map(liftLabel).join(' · ')||'Accessory work only'})))],
            h(Button,{kind:'filled',full:true,onClick:onBack,disabled:!named&&plan.refused.length>0},'Done')));
}
