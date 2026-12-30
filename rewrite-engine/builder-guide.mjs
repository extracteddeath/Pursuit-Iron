// What the builder shows while the athlete chooses, for both apps: the splits
// that fit their days in order of fit, and where their Main lifts land.
// Read-only: it explains a draft (builder-request.mjs) and never builds one.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {methodPolicyForSplit,publicSplitName} from '../modules/next-engine/method-policy.js';
import {previewDayMuscles} from './automatic-intent.mjs';
import {BUILDER_SPLITS,builderDays,editBuilderTopology} from './browser-builder-choices.mjs';
import {ADV_DEFAULTS,builderDraftEquipment,builderDraftExclusions,effectiveBuilderLifts} from './builder-request.mjs';
import {catalogExerciseEligible} from './catalog-contract.mjs';
import {CORE_PARTS,LABEL,withParts} from './muscle-parts.mjs';
import {LIFTS,IMPORTANCE,defaultLift,fittingAnchors,placeLifts} from './main-lifts.mjs';

const DAY={full:'Full',upper:'Upper',lower:'Lower',push:'Push',pull:'Pull',legs:'Legs',chest:'Chest',back_day:'Back',shoulders:'Shoulders',arms:'Arms',
    chest_back:'Chest + Back',shoulders_arms:'Shoulders + Arms',torso:'Torso',limbs:'Limbs',glute:'Glutes',core_day:'Core'};
const muscleName=m=>LABEL[m]??m;
const exercise=id=>EXERCISES.find(e=>e.id===id);
const named=split=>methodPolicyForSplit(split).mode==='pursuit_interpretation';
export const builderDayLabel=intent=>DAY[intent]??String(intent).replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
export const recommendedSplit=days=>days<=3?'full_body':days===4?'upper_lower':days===5?'ulppl':'ppl';

function conditions(draft){
    const A={...ADV_DEFAULTS,...draft.adv},gear=new Set(builderDraftEquipment(draft)),excluded=new Set(builderDraftExclusions(draft));
    return {A,gear,eligible:e=>catalogExerciseEligible(e,gear,A.allowBodyweight,excluded)};
}
// Default lifts bend to the gym and the barbell cap, as builderRequest bends them; the athlete's own don't.
const placed=(draft,plan,{A,eligible})=>draft.lifts?plan.anchors:fittingAnchors(plan.anchors,A.barbellCap,EXERCISES,eligible);

// Every split that runs on the draft's days, best fit first. Custom needs its
// own day editor, so it isn't offered.
export function builderSplitChoices(draft){
    const S=draft.state,mus=S.mus??{},c=conditions(draft),{A,gear}=c;
    const available=EXERCISES.filter(e=>(A.barbellCap||!e.flags.barbell)&&c.eligible(e));
    const focus=Object.keys(mus).filter(k=>mus[k]===1);
    const direct=new Set(available.flatMap(e=>[e,withParts(e)].flatMap(x=>Object.keys(x.muscles??{}).filter(m=>x.muscles[m].credit===1))));
    const missing=focus.filter(k=>!direct.has(k));
    const ranked=Object.keys(BUILDER_SPLITS).filter(k=>k!=='custom'&&BUILDER_SPLITS[k].includes(S.days)).map(k=>{
        const method=named(k),p=placeLifts(k,S.days,effectiveBuilderLifts({...draft,state:{...S,split:k}}));
        const seeded=editBuilderTopology({split:null,anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:6}]},k,S.days).anchors;
        const lifts=seeded.length?seeded:placed(draft,p,c);
        const upper=p.days.filter(d=>LIFTS[0].fits.includes(d.intent)).length,lower=p.days.filter(d=>LIFTS[1].fits.includes(d.intent)).length;
        const limit=p.days.find(d=>lifts.filter(a=>d.id===a.dayId&&exercise(a.exerciseId)?.flags.barbell).length>A.barbellCap);
        const unavailable=lifts.find(a=>!available.some(e=>e.id===a.exerciseId));
        const groups=p.days.map(d=>previewDayMuscles(d.intent,k));
        const thin=groups.filter(g=>g.length&&g.filter(m=>direct.has(m)).length<2).length;
        const hits=focus.reduce((sum,m)=>sum+Math.min(2,groups.filter(g=>g.includes(CORE_PARTS.includes(m)?'core':m)&&direct.has(m)).length),0);
        const issue=!gear.size?'Select equipment':!available.length?'No eligible exercises':!seeded.length&&p.refused.length?'Reduce main lift frequency or change split':
            limit?'Day '+limit.id.slice(1)+' exceeds your barbell limit':unavailable?(exercise(unavailable.exerciseId)?.name??'Required lift')+' unavailable · check gym or exclusions':
            missing.length?'No direct option for '+missing.map(muscleName).join(', '):method&&S.kind===2?'Check Auto Coach compatibility':'';
        const target=S.days<=3?S.days:2;
        const score=(k===recommendedSplit(S.days)?3:0)-Math.abs(upper-target)-Math.abs(lower-target)-(issue?40:0)-(method?12:0)
            +(S.goal!==0&&upper>=2&&lower>=2?3:0)+(S.exp===0&&k==='full_body'?4:0)+hits*2-thin*4
            -(S.len<=35?groups.filter(g=>g.length>8).length:0)+(k==='glute_focus'&&focus.includes('glutes')?5:0);
        return {id:k,name:publicSplitName(k),method,days:p.days.map(d=>builderDayLabel(d.intent)),score,issue,
            reason:issue||(method?'Method sets its own lifts':upper+' bench days · '+lower+' squat days')+(focus.length?' · '+hits+' priority matches':'')};
    }).sort((a,b)=>b.score-a.score);
    return ranked.map((x,i)=>({...x,recommended:i===0&&x.score>-10}));
}

// ' (flat, incline)': only where a version other than the usual one is picked.
const versionsText=(l,x)=>{const v=x.n>1?[x.first,x.variant]:[x.first];return v.some(Boolean)?' ('+[...new Set(v)].map(i=>l.extra[i]?.[1].toLowerCase()).join(', ')+')':'';};
const liftLabel=only=>a=>{
    const l=LIFTS.find(x=>x.main===a.exerciseId||x.extra.some(e=>e[0]===a.exerciseId));
    const version=l.extra.find(e=>e[0]===a.exerciseId)?.[1]??'';
    return a.role==='primary_strength'?l.name:version+' '+l.name.toLowerCase()+(only.has(l.key)?'':' (lighter)');
};
// The Main lifts step: each of the big four with its choices and days,
// what every day gets, and what doesn't fit. chosen is the draft's lifts
// filled in, to edit and send back as draft.lifts.
export function builderLiftChoices(draft){
    const S=draft.state,name=publicSplitName(S.split),title=name+' '+S.days+' days';
    const own=effectiveBuilderLifts(draft),chosen=Object.fromEntries(LIFTS.map(l=>[l.key,{...defaultLift(),...own?.[l.key]}]));
    const base={split:name,method:named(S.split),chosen,importance:IMPORTANCE.map(([id,label])=>({id,label})),lifts:[],days:[],warnings:[],refused:null,fit:null,summary:''};
    if(base.method)return {...base,summary:'Set by '+name};
    const c=conditions(draft),plan=placeLifts(S.split,S.days,chosen),anchors=placed(draft,plan,c);
    const label=(d,i)=>'Day '+(i+1)+' · '+builderDayLabel(d.intent),labels=plan.days.map(label);
    const main=(a,l)=>a.exerciseId===l.main||l.extra.some(e=>e[0]===a.exerciseId);
    const where=l=>plan.days.flatMap((d,i)=>anchors.some(a=>a.dayId===d.id&&main(a,l))?[labels[i]]:[]);
    const lifts=LIFTS.map(l=>{
        const x=chosen[l.key],on=where(l);
        // Which version each day trains, by the days it lands on.
        const named=plan.byLift[l.key]?.map(id=>labels[plan.days.findIndex(d=>d.id===id)])??[],later=named.slice(1).join(' + ');
        const versions=!x.on?[]:x.n===1?[{key:'first',label:named[0]??'Version'}]:[{key:'first',label:named[0]??'First of the week'},{key:'variant',label:later||'Later in the week'}];
        const heavy=x.on&&x.n>1&&anchors.find(a=>a.role==='primary_strength'&&main(a,l));
        return {key:l.key,name:l.name,variants:l.extra.map(e=>e[1]),days:on,versions,
            note:!x.on||x.n<2?null:heavy?'The '+l.extra[0][1].toLowerCase()+' day trains heaviest: '+labels[plan.days.findIndex(d=>d.id===heavy.dayId)]+'.':null,
            detail:!x.on?'Not trained as a main lift. Its muscles are still covered.':on.length?on.join(' + '):
                plan.byLift[l.key]?.length?'Left out: your gym or barbell limit rules it out':"Can't be placed on this split"};
    });
    const warnings=plan.days.flatMap((d,i)=>{
        const ex=anchors.filter(a=>a.dayId===d.id).map(a=>exercise(a.exerciseId)).filter(Boolean),missing=ex.filter(e=>!c.eligible(e));
        return [ex.filter(e=>e.flags.barbell).length>c.A.barbellCap?'Day '+(i+1)+' exceeds the barbell limit of '+c.A.barbellCap+'. Change frequency or workout rules.':null,
            missing.length?missing.map(e=>e.name).join(', ')+' unavailable on day '+(i+1)+'. Check equipment and exclusions.':null].filter(Boolean);
    });
    const on=LIFTS.filter(l=>chosen[l.key].on),fits=lifts.filter(l=>l.days.length).map(l=>l.name.toLowerCase()+' '+l.days.join(' + ')).join(', ');
    // Trained once a week, a version is that lift's work, not a lighter day beside it.
    const only=new Set(LIFTS.filter(l=>chosen[l.key].on&&chosen[l.key].n===1).map(l=>l.key));
    return {...base,lifts,warnings,
        days:plan.days.map((d,i)=>({name:labels[i],lifts:anchors.filter(a=>a.dayId===d.id).map(liftLabel(only)).join(' · ')||'Accessory work only'})),
        refused:plan.refused.length?{title:"Doesn't fit "+title,text:plan.refused.map(r=>LIFTS.find(l=>l.key===r.key).name+': '+r.reason).join(' · ')+'. Lower its days per week or pick another split.'}:null,
        fit:!plan.refused.length&&fits?{title:'Fits '+title,text:fits.replace(/^./,x=>x.toUpperCase())+'.'}:null,
        summary:on.length?on.map(l=>l.name+' '+chosen[l.key].n+'×'+versionsText(l,chosen[l.key])).join(' · '):'None yet. Pick big lifts to train heavy, and flat or incline for each day.'};
}
