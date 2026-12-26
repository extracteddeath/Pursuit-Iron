// The program editor's less used sheets: pair two lifts, add, move or remove a
// program lift, add your own lift, and compare your saved gyms for a day.
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {Overline,Grp,Li,Note,Chips,Button,OutlineButton,Sheet} from '../kit.js';
import {catalogExerciseEligible} from '../../rewrite-engine/catalog-contract.mjs';
import {editorWhy as why} from '../../rewrite-engine/program-editor-host.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {ownLiftsOf,ownLiftOptionsOf,reviewOwnLiftOf,saveOwnLiftOf} from '../../rewrite-engine/own-lifts-host.mjs';
import {exerciseName,sessionTitle} from '../models/today.mjs';

const fmt=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const range=([a,b])=>a===b?String(a):a+'–'+b;
// Day label that stays unique when several days share a generic title.
const dayLabel=(week,dayId)=>{const i=week.sessions.findIndex(x=>x.dayId===dayId),t=sessionTitle(week.sessions[i]);
    const dup=week.sessions.filter(x=>sessionTitle(x)===t).length>1;return dup||!t?'Day '+(i+1)+(t&&t!=='Training session'?' · '+t:''):t;};
function exerciseSearch(query,update,choices,screen){
    const rows=choices.filter(x=>exerciseName(screen,x.exerciseId).toLowerCase().includes(query.toLowerCase().trim()));
    return {rows,field:h('label',{style:{display:'grid',gap:6}},'Search eligible exercises · '+rows.length,
        h('input',{type:'search',placeholder:'Exercise name',value:query,onChange:e=>update(e.target.value),
            style:{background:'var(--sch)',color:'var(--os)',fontSize:16,borderRadius:16,padding:12,minHeight:48}}),
        !rows.length&&h('small',null,'No matches. Try another name.'))};
}
function dayGear(week,dayId,plan){
    return week.constructionLimits?.swapPolicy?.dayEquipment?.find(d=>d.dayId===dayId)?.equipment??plan?.preferences?.equipment;
}
function fitsSavedPlan(plan,choice,week,dayId){
    const p=plan?.preferences,ex=EXERCISES.find(e=>e.id===choice.exerciseId);
    const gear=dayGear(week,dayId,plan);if(!ex||!Array.isArray(gear))return true;
    return catalogExerciseEligible(ex,new Set(gear),p?.allowBodyweight!==false,new Set(p?.excludedExerciseIds??[]));
}
// Which of your saved gyms can run this day as planned, and what each one lacks.
export function GymCompareSheet({session,screen,plan,weekId,dayId,dayName,onClose}){
    const [r,setR]=useState(null);
    useEffect(()=>{let live=true;session.readPlanGymCoverage({workspaceRevision:screen.workspaceRevision,weekId}).then(x=>{
        if(live)setR(x?.status==='plan_gym_coverage_ready'&&x.planId===plan.id&&x.weekId===weekId?x:{gyms:null});}).catch(()=>{if(live)setR({gyms:null});});return ()=>{live=false;};},[weekId,dayId]);
    const need={confirm_loads:'confirm its weights',setup_required:'not set up',stock_incompatible:'weights don\'t fit'};
    return h(Sheet,{title:dayName+' at your gyms',onClose},
        !r?h('p',{style:{color:'var(--osv)'}},'Checking your gyms…'):!r.gyms?h(Note,null,'Your gyms couldn\'t be checked. Close this and try again.'):
        !r.gyms.length?h(Note,null,'You have no saved gym yet.'):
        r.gyms.map(g=>{const rows=g.days.find(d=>d.dayId===dayId)?.rows??[],open=rows.filter(x=>x.state!=='registered');
            return h(Grp,{key:g.gymId,label:g.gymLabel},[h(Li,{key:'g',title:g.gymLabel+(g.isDefault?' · default':''),sub:open.length?rows.length-open.length+' of '+rows.length+' lifts ready':'Every lift is ready'}),
                ...open.map(x=>h(Li,{key:x.slotId,title:exerciseName(screen,x.exerciseId),trail:need[x.state]??x.state.replace(/_/g,' ')}))]);}));
}

export function PairSheet({session,screen,week,block,day,groups,first=null,onClose,onPair,onUnpair}){
    const [a,setA]=useState(first),[b,setB]=useState(null),[kind,setKind]=useState(null),[scope,setScope]=useState('block'),[cmp,setCmp]=useState(null);
    const free=day.exercises.filter(e=>!groups.some(g=>g.optionIds.includes(e.slotId)));
    const nm=id=>exerciseName(screen,day.exercises.find(e=>e.slotId===id)?.exerciseId);
    const weekIds=scope==='block'?block.filter(w=>block.indexOf(w)>=block.indexOf(week)).map(w=>w.id):[week.id];
    // Partners come from the engine's compatibility read: only pairs it would accept are offered.
    useEffect(()=>{setB(null);setKind(null);setCmp(null);if(!a)return;let live=true;(async()=>{const s=await session.read();
        const r=await session.readProgramPairCompatibility({workspaceRevision:s.workspaceRevision,weekIds,dayId:day.dayId,slotId:a});if(live)setCmp(r);})();
        return ()=>{live=false;};},[a,scope]);
    const ok=cmp?.status==='planned_pair_compatibility_ready',cands=ok?cmp.candidates.filter(c=>c.eligible):[];
    const opts=cands.find(c=>c.slotId===b)?.options.filter(o=>o.eligible)??[];
    const KIND={superset:'Superset · alternate sets',ordered_sequence:'One after the other'};
    const pick=opts.find(o=>o.kind===kind)??null;
    return h(Sheet,{title:'Pair exercises',onClose},
        groups.length>0&&h(Fragment,null,h(Overline,null,'Paired now'),h(Grp,{label:'Pairs'},groups.map((g,i)=>h(Li,{key:g.id,title:String.fromCharCode(65+i)+' · '+g.optionIds.map(nm).join(' + '),
            sub:g.kind==='superset'?'Superset':'One after the other',trail:h(OutlineButton,{onClick:()=>onUnpair(g,scope)},'Unpair')})))),
        h(Overline,null,'Applies to'),h(Chips,{label:'Applies to',value:scope,onChange:setScope,options:[{value:'week',label:'Week '+week.absoluteWeek+' only'},{value:'block',label:'Rest of block'}]}),
        h(Overline,null,'First'),h(Chips,{label:'First',value:a,onChange:setA,options:free.map(e=>({value:e.slotId,label:exerciseName(screen,e.exerciseId)}))}),
        a&&!cmp&&h('div',{style:{fontSize:13,color:'var(--osv)'}},'Checking which exercises fit with it…'),
        a&&cmp&&!ok&&h(Note,{tone:'ec'},'Can\'t pair here: '+why(cmp.reason)),
        a&&ok&&(cands.length?h(Fragment,null,h(Overline,null,'Second'),
            h(Chips,{label:'Second',value:b,onChange:v=>{setB(v);const o=cands.find(c=>c.slotId===v)?.options.filter(x=>x.eligible)??[];setKind(o[0]?.kind??null);},
                options:cands.map(c=>({value:c.slotId,label:exerciseName(screen,c.exerciseId)}))})):
            h(Note,null,nm(a)+' can\'t be paired with anything on this day (equipment, muscles or rest).')),
        b&&opts.length>0&&h(Fragment,null,h(Overline,null,'How'),h(Chips,{label:'How',value:kind,onChange:setKind,options:opts.map(o=>({value:o.kind,label:KIND[o.kind]??words(o.kind)}))})),
        h(Button,{kind:'filled',full:true,disabled:!pick,onClick:()=>onPair(pick),'data-do-pair':''},'Pair'));
}

// Add / move / remove (finite plans): the engine's options read lists exactly the actions it
// would accept for this block, with their reviewed edit; only those are offered. The read can take
// several seconds, so it runs only when this sheet opens. Each action is reviewed again on tap.
const TOPO_SCOPE={EXACT_UNISSUED_ORDINARY_TOPOLOGY_BLOCK_REQUIRED:'Only before this block has been edited, paired or started.',
    EXACT_EXPLICIT_TOPOLOGY_RECIPE_REQUIRED:'Not available for this kind of program yet.',EXACT_FINITE_TOPOLOGY_SCOPE_REQUIRED:'Not available for this kind of program yet.'};
export function TopologySheet({session,screen,week,plan,onClose,onApply}){
    const [o,setO]=useState(null),[add,setAdd]=useState(null),[sets,setSets]=useState(null);
    useEffect(()=>{let live=true;(async()=>{const s=await session.read();
        const r=await session.readProgramTopologyOptions({workspaceRevision:s.workspaceRevision,blockId:week.blockId});if(live)setO(r);})();return ()=>{live=false;};},[]);
    const ok=o?.status==='program_topology_options_ready',dname=id=>dayLabel(week,id);
    const [query,update]=useState('');
    const days=ok?o.days.map(d=>{
        const addCandidates=(d.addCandidates??[]).filter(x=>fitsSavedPlan(plan,x,week,d.dayId));
        return {...d,addCandidates,canAdd:d.canAdd&&addCandidates.length>0};
    }):[];
    const search=exerciseSearch(query,v=>{update(v);setSets(null);},add?.addCandidates??[],screen);
    const any=days.some(d=>d.canAdd||d.slots?.some(x=>x.canRemove||x.destinations?.some(y=>y.eligible)));
    return h(Sheet,{title:'Add, move or remove',onClose},
        !o?h('p',{style:{color:'var(--osv)'}},'Checking what fits this block… this can take a few seconds.'):
        !ok||!any?h(Note,null,!ok?'Can\'t change exercises here: '+(TOPO_SCOPE[o.reason]??why(o.reason)):(TOPO_SCOPE[o.scopeReason]??'Nothing can be added, moved or removed in this block without breaking its volume or time limits.')):
        h(Fragment,null,
            h('div',{style:{fontSize:13,color:'var(--osv)'}},'Applies to every week of this block. Only changes that keep the block within its volume and time limits are shown.'),
            days.map(d=>h(Grp,{key:d.dayId,label:dname(d.dayId)},[
                ...(d.slots??[]).flatMap(x=>{const mv=(x.destinations??[]).filter(y=>y.eligible);if(!x.canRemove&&!mv.length)return [];
                    return [h(Li,{key:x.slotId,title:exerciseName(screen,x.exerciseId),'data-topo-slot':x.slotId,
                        trail:h('span',{style:{display:'flex',gap:6,flexWrap:'wrap',justifyContent:'flex-end'}},
                            ...mv.map(y=>h(OutlineButton,{key:y.dayId,onClick:()=>onApply(exerciseName(screen,x.exerciseId)+' moved to '+dname(y.dayId),y.topologyEdit),'data-topo-move':y.dayId},'Move to '+dname(y.dayId))),
                            x.canRemove&&h(OutlineButton,{key:'rm',onClick:()=>onApply(exerciseName(screen,x.exerciseId)+' removed',x.remove.topologyEdit),'data-topo-rm':''},'Remove'))})];}),
                d.canAdd&&h(Li,{key:'add',role:'button',tabIndex:0,title:'Add an exercise',sub:d.addCandidates.length+' fit this day',onClick:()=>{setAdd(d);setSets(null);update("");},'data-topo-add':d.dayId})])),
            add&&h(Fragment,null,h(Overline,null,'Add to '+dname(add.dayId)),
                search.field,h(Grp,{label:'Exercises that fit'},search.rows.map(c=>h(Li,{key:c.slotId,role:'button',tabIndex:0,'data-topo-cand':c.exerciseId,
                    title:exerciseName(screen,c.exerciseId),sub:c.allowedSets.length===1?c.allowedSets[0]+' sets':c.allowedSets.join(' / ')+' sets',
                    trail:sets?.slotId===c.slotId?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null,
                    onClick:()=>setSets({slotId:c.slotId,exerciseId:c.exerciseId,n:c.allowedSets[0],allowed:c.allowedSets})}))),
                sets&&sets.allowed.length>1&&h(Chips,{label:'Sets',value:sets.n,onChange:n=>setSets({...sets,n}),options:sets.allowed.map(n=>({value:n,label:n+' sets'}))}),
                h(Button,{kind:'filled',full:true,disabled:!sets,'data-topo-do-add':'',
                    onClick:()=>onApply(exerciseName(screen,sets.exerciseId)+' added to '+dname(add.dayId),{action:'add',blockId:week.blockId,dayId:add.dayId,exerciseId:sets.exerciseId,sets:sets.n,slotId:sets.slotId})},
                    sets?'Add '+exerciseName(screen,sets.exerciseId)+' · '+sets.n+' sets':'Pick an exercise'))));
}

// Your own lifts (rewrite-engine/own-lifts.mjs): lifts added to a day by hand,
// such as neck work, kept beside the engine's weeks. They join that day's
// workout from the next week not yet done, keep through Refresh, Optimize and
// Restart, and are never refused for length: the sheet shows how long the day
// becomes against the session length, and the lifter decides.
const ownWhy={OWN_LIFT_ALREADY_ADDED:'It\'s already added to this day.',LIFT_ALREADY_ON_THIS_DAY:'This day already has it.',
    OWN_LIFT_EXERCISE_NOT_ALLOWED:'A lift you made without a catalog lift under it, or from a barbell or bodyweight lift, is added in a workout instead.',OWN_LIFT_NOT_IN_GYM:'Your gym doesn\'t have the equipment for it.',
    OWN_LIFT_LIMIT_REACHED:'This program already has 64 of your own lifts.',PROGRAM_FINISHED:'Every week of this program is done.',ACTIVE_WORKOUT_LOCK:'Finish or discard the workout in progress first.'};
export function OwnLiftSheet({session,screen,dayId,dayName,onClose,onSaved}){
    const [own,setOwn]=useState(null),[opts,setOpts]=useState(null),[query,setQuery]=useState(''),[pick,setPick]=useState(null),[sets,setSets]=useState(3);
    const [rv,setRv]=useState(null),[busy,setBusy]=useState(false),[err,setErr]=useState('');
    useEffect(()=>{let live=true;(async()=>{const [a,b]=await Promise.all([ownLiftsOf(session),ownLiftOptionsOf(session,{dayId})]);if(live){setOwn(a);setOpts(b);}})();return ()=>{live=false;};},[]);
    useEffect(()=>{if(!pick){setRv(null);return;}let live=true;setRv(null);
        (async()=>{const r=await reviewOwnLiftOf(session,{action:'add',dayId,exerciseId:pick,sets});if(live)setRv(r);})();return ()=>{live=false;};},[pick,sets]);
    const lifts=own?.days?.find(d=>d.dayId===dayId)?.lifts??[];
    const rows=(opts?.options??[]).filter(o=>o.name.toLowerCase().includes(query.toLowerCase().trim())).slice(0,40);
    const save=async(edit,label)=>{setBusy(true);setErr('');const r=await saveOwnLiftOf(session,edit);setBusy(false);
        if(r.status==='own_lift_saved')onSaved(label);else setErr(ownWhy[r.reason]??'Not saved: '+String(r.reason??'').toLowerCase().replace(/_/g,' ')+'.');};
    const weeks=rv?.status==='own_lift_review'?rv.weeks:[];
    const over=weeks.filter(w=>w.limitMinutes!==null&&w.afterMinutes>w.limitMinutes);
    const span=ws=>ws.length?(ws[0].absoluteWeek===ws.at(-1).absoluteWeek?'week '+ws[0].absoluteWeek:'weeks '+ws[0].absoluteWeek+'–'+ws.at(-1).absoluteWeek):'';
    const first=weeks[0];
    return h(Sheet,{title:'Your own lifts · '+dayName,onClose},
        !own||!opts?h('p',{style:{color:'var(--osv)'}},'Reading this program…'):h(Fragment,null,
            h('div',{style:{fontSize:13,color:'var(--osv)'}},'Lifts you add join this day\'s workout from the next week not yet done, after the program\'s lifts. They keep through Refresh, Optimize and Restart. A deload week takes half the sets.'),
            err&&h(Note,{tone:'ec'},err),
            lifts.length>0&&h(Grp,{label:'Added to this day'},lifts.map(l=>h(Li,{key:l.slotId,'data-own-row':l.slotId,title:l.name,
                sub:l.next?l.next.sets+' × '+range(l.next.reps)+' · RIR '+l.next.rir+' · '+fmt(l.next.restSeconds)+' rest':l.sets+' sets',
                trail:h(OutlineButton,{disabled:busy||!own.editable,onClick:()=>void save({action:'remove',slotId:l.slotId},l.name+' removed'),'data-own-remove':l.slotId},'Remove')}))),
            !own.editable?h(Note,null,'Lifts can be added when no workout is in progress and the program has weeks left.'):h(Fragment,null,
                h(Overline,null,'Add a lift'),
                h('label',{style:{display:'grid',gap:6}},'Search · '+rows.length+(rows.length===40?'+':''),
                    h('input',{type:'search',placeholder:'Exercise name, like neck',value:query,onChange:e=>{setQuery(e.target.value);},'data-own-search':'',
                        style:{background:'var(--sch)',color:'var(--os)',fontSize:16,borderRadius:16,padding:12,minHeight:48}})),
                h(Grp,{label:'Lifts your gym has'},rows.map(o=>h(Li,{key:o.exerciseId,role:'button',tabIndex:0,'data-own-cand':o.exerciseId,title:o.name,
                    sub:[o.mine?'Your lift':null,o.muscles.map(m=>m.replace(/_/g,' ')).join(', ')].filter(Boolean).join(' · ')||null,onClick:()=>setPick(o.exerciseId),
                    trail:pick===o.exerciseId?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null}))),
                pick&&h(Chips,{label:'Sets',value:sets,onChange:setSets,options:[1,2,3,4,5,6].map(n=>({value:n,label:n+(n===1?' set':' sets')}))}),
                pick&&!rv&&h('p',{style:{color:'var(--osv)'}},'Checking the day\'s length…'),
                rv?.status==='own_lift_refused'&&h(Note,{tone:'ec'},ownWhy[rv.reason]??'Can\'t add it: '+String(rv.reason??'').toLowerCase().replace(/_/g,' ')+'.'),
                first&&h('div',{'data-own-length':'',style:{fontSize:13,color:over.length?'var(--e)':'var(--osv)'}},
                    dayName+' goes from about '+first.beforeMinutes+' to '+first.afterMinutes+' min'+(first.limitMinutes!==null?' (session length '+first.limitMinutes+' min)':'')+' in week '+first.absoluteWeek+'.'+
                    (over.length?' It runs past your session length in '+span(over)+'. You can still add it.':'')),
                h(Button,{kind:'filled',full:true,disabled:busy||rv?.status!=='own_lift_review','data-own-add':'',
                    onClick:()=>void save({action:'add',dayId,exerciseId:pick,sets},rv.name+' added to '+dayName)},
                    rv?.status==='own_lift_review'?'Add '+rv.name+' · '+sets+(sets===1?' set':' sets'):'Pick a lift'))));
}

