// Program detail view-model (shared engine): the selected plan's Overview,
// Lifts and Muscles tabs as plain values, from the session screen and the
// plan's finished workouts. The web Program detail screen and the native app
// (through shared-host programDetail) both render it. No React, no storage.
//   Overview: block and phase, working sets per week of the current block,
//     progression methods in use, planned vs done per week.
//   Lifts: per main lift, its weekly top-set intensity (percentage methods) or
//     working sets — planned, not issued loads; issued loads come at start.
//   Muscles: direct + credited weekly sets from the week's audit ledgers.
import {exerciseName,phaseTitle,METHODS,methodKey} from './today-view.mjs';
import {publicSplitName} from '../modules/next-engine/method-policy.js';
import {muscleRows} from './muscle-rows.mjs';
import {sessionWithOwnLifts,weekLedgersWithOwnLifts} from './own-lifts.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const MODES={fixed_cycle:'Fixed cycle',fixed_block:'Fixed block',continuous:'Auto Coach',auto_coach:'Auto Coach'};
const SPLITS={full_body:'Full body',upper_lower:'Upper / Lower',ppl:'Push / Pull / Legs',ulppl:'ULPPL',pplul:'PPLUL'};
export const PROGRAM_MUSCLES=Object.freeze([['chest','Chest'],['back','Back'],['quads','Quads'],['hamstrings','Hamstrings'],['glutes','Glutes'],
    ['side_delts','Side delts'],['rear_delts','Rear delts'],['front_delts','Front delts'],['biceps','Biceps'],['triceps','Triceps'],
    ['calves','Calves'],['core','Abs'],['traps','Traps'],['forearms','Forearms']]);
const ROLE={primary_strength:'Main lifts',secondary_strength:'Secondary lifts'};
export const READINESS_MODES=Object.freeze([['off','Off'],['advisory','Advice'],['review','Ask me']]);
export const setsOf=w=>w.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);

// Working sets done and not done per week, from readHistory pages of the plan.
export function doneByWeek(workouts){
    const done=new Map();
    for(const w of workouts??[]){const r=(w.rows??[]).filter(x=>x.kind==='working'),d=done.get(w.weekId)??{done:0,omit:0};
        d.done+=r.filter(x=>x.status==='performed').length;d.omit+=r.filter(x=>x.status!=='performed').length;done.set(w.weekId,d);}
    return done;
}

// Bars scaled to the tallest (0–1 height), the current week marked.
const bars=(list,cur)=>{const mx=Math.max(1,...list.map(x=>x.v));
    return list.map(x=>({text:x.label??String(x.v),value:x.v,height:x.v/mx,label:x.l,current:x.id===cur,future:!!x.future}));};

// catalog: where the lifter's own lifts are found, so the week's sets and
// muscles count them as the workout does.
export function programDetailView(screen,{done=new Map(),lift=0,catalog=EXERCISES}={}){
    const v=screen?.view,plan=v?.plan;
    if(!plan)return {status:'no_program'};
    const lib=screen.library?.find?.(p=>p.id===screen.selectedPlanId);
    const cur=plan.weeks.find(w=>w.id===v.nextSession?.weekId)??plan.weeks.find(w=>w.status!=='completed')??plan.weeks.at(-1);
    const blocks=[...new Set(plan.weeks.map(w=>w.blockId))],bi=blocks.indexOf(cur.blockId);
    const block=plan.weeks.filter(w=>w.blockId===cur.blockId);
    const phases=[...new Set(block.map(w=>w.phase))].map(phaseTitle);
    const mode=MODES[v.mode?.mode]??(plan.continuous?'Auto Coach':blocks.length>1?'Fixed cycle':'Fixed program');
    const p=plan.preferences??{},nextBlock=blocks[bi+1];
    const setsOf=w=>w.sessions.reduce((n,s)=>n+sessionWithOwnLifts(plan,w,s,catalog).exercises.reduce((m,e)=>m+e.sets,0),0);
    // Overview
    const wave=bars(block.map(w=>({id:w.id,v:setsOf(w),l:'W'+w.weekInBlock,future:w.status==='planned'&&w.id!==cur.id})),cur.id);
    const ex=block.flatMap(w=>w.sessions.flatMap(s=>s.exercises));
    const groups=new Map();
    for(const e of ex){const k=ROLE[e.prescription?.role]??'Accessories';const m=e.prescription?.percentageProtocol?.scheme?
        publicSplitName(e.prescription.percentageProtocol.scheme)+' percentages':METHODS[methodKey(e.prescription)]??String(methodKey(e.prescription)??'').replace(/_/g,' ');
        const g=groups.get(k)??new Map();g.set(m,(g.get(m)??0)+1);groups.set(k,g);}
    const methods=[...groups].map(([group,g])=>({group,methods:[...g].sort((a,b)=>b[1]-a[1]).map(([m])=>m).filter(Boolean).join(' · ')}));
    const weeks=block.map(w=>{const d=done.get(w.id),pl=setsOf(w);
        const tail=w.status==='completed'?(d?.omit?' · '+d.omit+' omitted':' · done'):w.id===cur.id&&d?' · in progress':w.status==='planned'?' · planned':'';
        return {label:'Week '+w.weekInBlock+(w.phase!==block[0].phase?' · '+phaseTitle(w.phase):''),value:pl+' / '+(d?.done??0)+tail,
            planned:pl,done:d?.done??0,current:w.id===cur.id};});
    // Lifts
    const uniq=l=>[...new Map(l.map(e=>[e.exerciseId,e])).values()];
    let mains=uniq(ex.filter(e=>ROLE[e.prescription?.role]));
    // No main lifts (hypertrophy plans): the exercises with the most sets.
    if(!mains.length){const tot=new Map();for(const e of ex)tot.set(e.exerciseId,(tot.get(e.exerciseId)??0)+e.sets);
        mains=uniq(ex).sort((a,b)=>tot.get(b.exerciseId)-tot.get(a.exerciseId)).slice(0,5);}
    const li=Math.min(Math.max(0,lift|0),Math.max(0,mains.length-1)),main=mains[li];
    const perWeek=main?block.map(w=>{const e=w.sessions.flatMap(s=>s.exercises).find(x=>x.exerciseId===main.exerciseId);
        const pp=e?.prescription?.percentageProtocol,top=pp?Math.max(...pp.rows.map(r=>r.permille))/10:null;
        return {id:w.id,v:top??(e?.sets??0),label:top!=null?top+'%':String(e?.sets??0),l:'W'+w.weekInBlock,future:w.status==='planned'&&w.id!==cur.id};}):[];
    const pct=main?.prescription?.percentageProtocol;
    // Muscles
    const rows=muscleRows(weekLedgersWithOwnLifts(plan,cur,catalog),PROGRAM_MUSCLES).sort((a,b)=>b.dv+b.fv-a.dv-a.fv);
    const mx=Math.max(8,...rows.map(r=>r.dv+r.fv))*1.1;
    const prio=Object.entries(p.musclePriorities??{}).filter(([,x])=>x==='high').map(([k])=>PROGRAM_MUSCLES.find(m=>m[0]===k)?.[1]??k);
    // A planned recovery week the lifter may remove.
    const rb=plan.weeks.find(w=>w.phase==='recovery'&&w.status==='planned');
    const recovery=rb?(()=>{const n=plan.weeks.filter(w=>w.blockId===rb.blockId).length,sets=plan.weeks.filter(w=>w.blockId===rb.blockId).reduce((t,w)=>t+setsOf(w),0);
        return {blockId:rb.blockId,title:'Planned recovery '+(n===1?'week':'weeks')+' · week '+rb.absoluteWeek,
            detail:sets+' sets planned. Removing it brings the following weeks forward; nothing you logged changes. Pick why; it’s noted with the change.',
            button:'Remove recovery '+(n===1?'week':'weeks')};})():null;
    return {status:'program_detail_ready',planId:plan.id,
        name:lib?.name??p.name??'Program',
        subtitle:'Block '+(bi+1)+' of '+blocks.length+' · week '+cur.weekInBlock+' of '+block.length+' · '+phaseTitle(cur.phase),
        tags:[{text:'Block '+(bi+1)+' · now',current:true},{text:mode,current:false}],
        hero:{title:phases.join(' → '),
            detail:[p.days?p.days+' days':'',SPLITS[p.split]??(p.split?publicSplitName(p.split):''),
                block.length+' weeks'+(nextBlock?' · then block '+(bi+2)+' ('+phaseTitle(plan.weeks.find(w=>w.blockId===nextBlock).phase)+')':plan.continuous?' · then Auto Coach drafts the next block':' · last block')].filter(Boolean).join(' · ')},
        tabs:['Overview','Lifts','Muscles'],
        overview:{wave,waveNote:'Planned working sets. Future weeks can change with your results until they are issued.',methods,weeks},
        lifts:{options:mains.map(e=>({exerciseId:e.exerciseId,name:exerciseName(screen,e.exerciseId)})),selected:li,
            title:main?exerciseName(screen,main.exerciseId)+(pct?' · top set, % of training max':' · working sets / week'):'No main lifts in this block',
            bars:bars(perWeek,cur.id),
            note:'Week '+cur.weekInBlock+' is today’s position. '+(pct?'Loads are worked out when each session starts, from your training max and your equipment.':'Loads come from your last sessions when each workout starts.')},
        muscles:{title:'Weekly sets by muscle · week '+cur.weekInBlock+' · direct + credited',
            rows:rows.map(r=>({key:r.k,muscle:r.m,text:Math.round(r.dv)+(r.fv>=0.5?' + '+Math.round(r.fv):''),direct:r.dv,credited:r.fv,directShare:r.dv/mx,creditedShare:r.fv/mx})),
            note:prio.length?'Focus muscles you chose: '+prio.join(', ')+'.':'Credited sets count part of a set toward muscles that assist.'},
        recovery,
        peak:{on:!!plan.peakEvent||(v?.peakEventChoices?.length??0)>0,title:plan.peakEvent?'Meet day · '+new Date(plan.peakEvent.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}):'Set a meet day'},
        readiness:{mode:p.readinessMode??'off',modes:READINESS_MODES.map(([key,text])=>({key,text})),
            note:'Before each workout, compares your actual work in the last 24–36 hours plus today’s plan with planning budgets. Advice shows a note; Ask me needs a tick before you start. It never changes your loads.'},
        // Training maxes only matter for programs with percentage lifts.
        trainingMaxes:(plan.trainingMaxBases?.length??0)>0||plan.weeks.some(w=>w.sessions.some(x=>x.exercises.some(e=>e.prescription?.percentageProtocol)))};
}
