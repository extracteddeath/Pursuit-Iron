// The program editor's less used sheets: pair two lifts, add, move or remove a
// program lift, add your own lift, and compare your saved gyms for a day.
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {Overline,Grp,Li,Note,Chips,Button,OutlineButton,Sheet} from '../kit.js';
import {catalogExerciseEligible} from '../../rewrite-engine/catalog-contract.mjs';
import {programPairOptions,programLiftMoves} from '../../rewrite-engine/program-editor-host.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {ownLiftsOf,ownLiftOptionsOf,reviewOwnLiftOf} from '../../rewrite-engine/own-lifts-host.mjs';
import {exerciseName,sessionTitle} from '../models/today.mjs';

const fmt=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const range=([a,b])=>a===b?String(a):a+'–'+b;
function dayGear(week,dayId,plan){
    return week.constructionLimits?.swapPolicy?.dayEquipment?.find(d=>d.dayId===dayId)?.equipment??plan?.preferences?.equipment;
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

// Pair two lifts of a day: only the pairs the engine would accept are offered.
// act(method,args): the editor's change, made in its draft until Save (editor-draft.mjs).
export function PairSheet({session,act,where,v,first=null,busy,onClose,onRun}){
    const [a,setA]=useState(first),[b,setB]=useState(null),[kind,setKind]=useState(null),[scope,setScope]=useState('block'),[r,setR]=useState(null),[o,setO]=useState(null);
    const block=v.blocks.find(x=>x.from<=v.week&&v.week<=x.to);
    useEffect(()=>{let live=true;programPairOptions(session,where).then(x=>{if(live)setR(x);});return ()=>{live=false;};},[]);
    useEffect(()=>{setB(null);setKind(null);setO(null);if(!a)return;let live=true;programPairOptions(session,{...where,slotId:a,scope}).then(x=>{if(live)setO(x);});return ()=>{live=false;};},[a,scope]);
    const ways=o?.with?.find(x=>x.slotId===b)?.ways??[],chips=(label,list,value,onChange)=>h(Fragment,null,h(Overline,null,label),h(Chips,{label,value,onChange,options:list}));
    return h(Sheet,{title:'Pair lifts',onClose},!r?h('p',{className:'nx-ed-small'},'Reading this day…'):r.status!=='pair_options_ready'?h(Note,null,r.why):h(Fragment,null,
        r.pairs.length>0&&h(Overline,null,'Paired now'),r.pairs.length>0&&h(Grp,{label:'Paired now'},r.pairs.map(g=>h(Li,{key:g.groupId,title:g.label,sub:g.how,
            trail:h(OutlineButton,{disabled:busy,'data-unpair':'',onClick:()=>onRun(()=>act('unpairProgramLifts',{...where,groupId:g.groupId,scope}))},'Unpair')}))),
        v.week<block.to&&chips('Applies to',[{value:'block',label:'Weeks '+v.week+'–'+block.to},{value:'week',label:'Week '+v.week+' only'}],scope,setScope),
        chips('First',r.free.map(x=>({value:x.slotId,label:x.name})),a,setA),
        a&&!o&&h('p',{className:'nx-ed-small'},'Checking which lifts fit with it…'),
        o?.why&&h(Note,null,o.why),
        o?.with?.length>0&&chips('Second',o.with.map(x=>({value:x.slotId,label:x.name})),b,x=>{setB(x);setKind(o.with.find(c=>c.slotId===x).ways[0].kind);}),
        ways.length>1&&chips('How',ways.map(x=>({value:x.kind,label:x.label})),kind,setKind),
        ways.length===1&&h('p',{className:'nx-ed-small'},ways[0].label),
        h(Button,{kind:'filled',full:true,disabled:!kind||busy,'data-do-pair':'',style:{flex:'none',minHeight:52},onClick:()=>onRun(()=>act('pairProgramLifts',{...where,slotId:a,withSlotId:b,kind,scope}))},'Pair')));
}

// Move a program lift to another day, take it out or put one in: exactly the
// changes the engine would accept for this block.
export function TopologySheet({session,act,weekId,busy,onRun,onAnything,onClose}){
    const [o,setO]=useState(null),[to,setTo]=useState(null),[pick,setPick]=useState(null),[sets,setSets]=useState(null),[q,setQ]=useState('');
    useEffect(()=>{let live=true;programLiftMoves(session,{weekId}).then(x=>{if(live)setO(x);});return ()=>{live=false;};},[]);
    const go=(c,n)=>onRun(()=>act('changeProgramLifts',{weekId,edit:c.edit,label:c.label,sets:n}));
    const day=o?.days.find(d=>d.dayId===to),rows=(day?.add??[]).filter(x=>x.name.toLowerCase().includes(q.toLowerCase().trim()));
    return h(Sheet,{title:'Move or remove lifts',onClose},
        !o?h('p',{className:'nx-ed-small'},'Checking what fits this block… this can take a few seconds.'):o.why?h(Fragment,null,h(Note,null,o.why),h(OutlineButton,{onClick:onAnything},'Change anything')):
        day?h(Fragment,null,h(OutlineButton,{onClick:()=>{setTo(null);setPick(null);}},'Back'),
            h('input',{className:'nx-fld',type:'search',placeholder:'Search',value:q,onChange:e=>setQ(e.target.value),'aria-label':'Search lifts'}),
            h(Overline,null,'Add to '+day.label),h(Grp,{label:'Add to '+day.label},rows.map(c=>h(Li,{key:c.exerciseId,role:'button',tabIndex:0,style:{cursor:'pointer'},'data-topo-cand':c.exerciseId,title:c.name,sub:c.sets.join(', ')+(c.sets.length===1&&c.sets[0]===1?' set':' sets'),
                trail:pick===c?h('b',{style:{color:'var(--p)'}},'✓'):null,onClick:()=>{setPick(c);setSets(c.sets[0]);}}))),
            pick&&pick.sets.length>1&&h(Chips,{label:'Sets',value:sets,onChange:setSets,options:pick.sets.map(n=>({value:n,label:n+' sets'}))}),
            h(Button,{kind:'filled',full:true,disabled:!pick||busy,'data-topo-do-add':'',style:{flex:'none',minHeight:52},onClick:()=>go(pick,sets)},pick?'Add '+pick.name+' · '+sets+' sets':'Pick a lift')):
        h(Fragment,null,h('p',{className:'nx-ed-small'},'For every week of this block. Only changes that keep its volume and time are shown.'),
            o.days.filter(d=>d.lifts.length||d.add.length).map(d=>h(Fragment,{key:d.dayId},h(Overline,null,d.label),h(Grp,{label:d.label},[
                ...d.lifts.map(x=>h(Li,{key:x.slotId,title:x.name,'data-topo-slot':x.slotId,sub:h('span',{style:{display:'flex',gap:6,flexWrap:'wrap',marginTop:8}},
                    ...x.to.map(y=>h(OutlineButton,{key:y.label,disabled:busy,onClick:()=>go(y)},'To '+y.day)),x.remove&&h(OutlineButton,{key:'rm',disabled:busy,'data-topo-rm':'',onClick:()=>go(x.remove)},'Remove'))})),
                d.add.length>0&&h(Li,{key:'add',role:'button',tabIndex:0,style:{cursor:'pointer'},title:'Add a program lift',sub:d.add.length+' fit this day','data-topo-add':d.dayId,onClick:()=>{setTo(d.dayId);setQ('');}})].filter(Boolean))))));
}

// Your own lifts (rewrite-engine/own-lifts.mjs): lifts added to a day by hand,
// such as neck work, kept beside the engine's weeks. They join that day's
// workout from the next week not yet done, keep through Refresh, Optimize and
// Restart, and are never refused for length: the sheet shows how long the day
// becomes against the session length, and the lifter decides.
const ownWhy={OWN_LIFT_ALREADY_ADDED:'It\'s already added to this day.',LIFT_ALREADY_ON_THIS_DAY:'This day already has it.',
    OWN_LIFT_EXERCISE_NOT_ALLOWED:'A lift you made without a catalog lift under it, or from a barbell or bodyweight lift, is added in a workout instead.',OWN_LIFT_NOT_IN_GYM:'Your gym doesn\'t have the equipment for it.',
    OWN_LIFT_LIMIT_REACHED:'This program already has 64 of your own lifts.',PROGRAM_FINISHED:'Every week of this program is done.',ACTIVE_WORKOUT_LOCK:'Finish or discard the workout in progress first.'};
export function OwnLiftSheet({session,act,screen,dayId,dayName,onClose,onSaved}){
    const [own,setOwn]=useState(null),[opts,setOpts]=useState(null),[query,setQuery]=useState(''),[pick,setPick]=useState(null),[sets,setSets]=useState(3);
    const [rv,setRv]=useState(null),[busy,setBusy]=useState(false),[err,setErr]=useState('');
    useEffect(()=>{let live=true;(async()=>{const [a,b]=await Promise.all([ownLiftsOf(session),ownLiftOptionsOf(session,{dayId})]);if(live){setOwn(a);setOpts(b);}})();return ()=>{live=false;};},[]);
    useEffect(()=>{if(!pick){setRv(null);return;}let live=true;setRv(null);
        (async()=>{const r=await reviewOwnLiftOf(session,{action:'add',dayId,exerciseId:pick,sets});if(live)setRv(r);})();return ()=>{live=false;};},[pick,sets]);
    const lifts=own?.days?.find(d=>d.dayId===dayId)?.lifts??[];
    const rows=(opts?.options??[]).filter(o=>o.name.toLowerCase().includes(query.toLowerCase().trim())).slice(0,40);
    const save=async(edit,label)=>{setBusy(true);setErr('');const r=await act('saveOwnLift',edit);setBusy(false);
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
                    sub:[o.mine?'Your lift':null,o.muscles.map(m=>m.replace(/_/g,' ')).join(', '),o.barbellLimitText??null].filter(Boolean).join(' · ')||null,onClick:()=>setPick(o.exerciseId),
                    trail:pick===o.exerciseId?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null}))),
                pick&&h(Chips,{label:'Sets',value:sets,onChange:setSets,options:[1,2,3,4,5,6].map(n=>({value:n,label:n+(n===1?' set':' sets')}))}),
                pick&&!rv&&h('p',{style:{color:'var(--osv)'}},'Checking the day\'s length…'),
                rv?.status==='own_lift_refused'&&h(Note,{tone:'ec'},ownWhy[rv.reason]??'Can\'t add it: '+String(rv.reason??'').toLowerCase().replace(/_/g,' ')+'.'),
                first&&h('div',{'data-own-length':'',style:{fontSize:13,color:over.length?'var(--e)':'var(--osv)'}},
                    dayName+' goes from about '+first.beforeMinutes+' to '+first.afterMinutes+' min'+(first.limitMinutes!==null?' (session length '+first.limitMinutes+' min)':'')+' in week '+first.absoluteWeek+'.'+
                    (over.length?' It runs past your session length in '+span(over)+'. You can still add it.':'')),
                rv?.barbellLimitText&&h('div',{'data-own-barbell':'',style:{fontSize:13,color:'var(--e)'}},rv.barbellLimitText+' You can still add it.'),
                h(Button,{kind:'filled',full:true,disabled:busy||rv?.status!=='own_lift_review','data-own-add':'',
                    onClick:()=>void save({action:'add',dayId,exerciseId:pick,sets},rv.name+' added to '+dayName)},
                    rv?.status==='own_lift_review'?'Add '+rv.name+' · '+sets+(sets===1?' set':' sets'):'Pick a lift'))));
}

