// Today — board Main (prototype Main.dc.html), markup and sizes copied.
// Renders todayModel; owns no training data. Parts of the board the engine
// can't back yet are left out rather than faked: sleep and RHR beside the
// check-in, "Train a different day" and "Skip today" in the session menu, and
// the block-end Coach card. "How do you feel?" saves the engine's daily check-in.
import {createElement as h,Fragment,useState,useEffect} from 'react';
import {Icon,Scroll,Sheet,Bar} from '../kit.js';
import {todayModel,phaseTitle} from '../models/today.mjs';
import {readPendingProgression,writePendingProgression} from '../models/progression-sheet.mjs';
import {ProgressionSheet} from './progression-sheet.js';
import {OutlineButton} from '../kit.js';
import {SessionPreview,useSessionPreview,mins,restText,doneAround} from './session-preview.js';
import {workoutProgress,PREVIEW_MINUTES} from '../../rewrite-engine/session-preview.mjs';
import {discardWorkout} from '../models/discard-workout.mjs';
import {SwapButton,useTodaySwap} from './today-swap.js';
import {feelCard,feelCheckIn} from '../models/feel.mjs';

// "How do you feel?" (board Main): the engine's daily check-in for today. A beat-up
// day turns on readiness advice in the hero; the plan only changes if you pick an option.
function FeelCard({session,rev,date,toast,onRefresh}){
    const [saved,setSaved]=useState(undefined),[busy,setBusy]=useState(false);
    useEffect(()=>{let live=true;setSaved(undefined);
        if(rev!=null&&date)whenFree(()=>session.readProfileDashboard({workspaceRevision:rev}),()=>live).then(d=>{
            if(live)setSaved(d?.status==='profile_dashboard_ready'?d.profile.dailyCheckIns.find(c=>c.date===date)??null:null);}).catch(()=>{});
        return ()=>{live=false;};},[session,rev,date]);
    if(!session?.reviewProfileChange)return null;
    // The card is there from the start; it can be answered once today's answer is read.
    const card=feelCard(saved??null);
    const pick=async id=>{
        if(busy||saved===undefined||id===card.chosen)return;setBusy(true);
        const r=await session.reviewProfileChange({workspaceRevision:rev,type:'daily_checkin',value:feelCheckIn(id,date),previousEventId:saved?.eventId??null});
        const a=r?.approvalFingerprint?await session.acceptProfileChange({fingerprint:r.approvalFingerprint,accepted:true}):r;
        setBusy(false);
        if(!['profile_event_ready','profile_already_applied'].includes(a?.status)){toast?.('Couldn\'t save how you feel. Try again.');return;}
        setSaved({...feelCheckIn(id,date),eventId:a.workspace?.profileEvents?.at(-1)?.id??saved?.eventId??null});onRefresh?.();
    };
    return h('section',{'data-today-feel':card.chosen??'',style:{borderRadius:28,background:'var(--scl)',padding:'14px 16px',display:'flex',flexDirection:'column',gap:10}},
        h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'baseline'}},h('span',{className:'emph',style:{fontSize:16}},card.title)),
        h('div',{role:'radiogroup','aria-label':'How do you feel today',style:{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:6}},
            card.options.map(o=>h('button',{key:o.id,type:'button',role:'radio','aria-checked':o.on?'true':'false',disabled:busy,onClick:()=>void pick(o.id),'data-feel':o.id,
                style:{height:52,borderRadius:o.on?16:20,background:o.on?'var(--p)':'var(--sch)',color:o.on?'var(--op)':'var(--os)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:2,transition:'border-radius 200ms,background 200ms'}},
                h('span',{style:{fontSize:14,fontWeight:700}},o.label),h('span',{style:{fontSize:11,opacity:.85}},o.sub)))),
        h('div',{style:{fontSize:13,lineHeight:'18px',color:'var(--osv)'}},card.note));
}


// The engine takes one read at a time, and the gym notice, readiness and outlook all
// ask when Today opens. A read that meets another is refused as pending, or as
// "stale or active"; it waits and asks again, for up to 3 seconds.
async function whenFree(read,live){
    let r;for(let i=0;i<20&&live();i++){r=await read();if(!/PENDING|STALE_OR_ACTIVE/.test(String(r?.reason??'')))break;await new Promise(x=>setTimeout(x,150));}
    return r;
}

export function TodayScreen({session,screen,onStart,onResume,onPlan,onSearch,onCoach,onQuick,onRefresh,toast,notice}){
    // A progression change chosen during a workout waits here until it ends.
    const [pending,setPending]=useState(readPendingProgression),[prog,setProg]=useState(false);
    useEffect(()=>{const f=()=>setPending(readPendingProgression());addEventListener('pi:pending-progression',f);return ()=>removeEventListener('pi:pending-progression',f);},[]);
    const pendingReady=!!pending&&!screen?.selectionLocked&&!screen?.view?.activeWorkout&&!screen?.freestyleView?.activeWorkout&&pending.planId===screen?.view?.plan?.id;
    const [readiness,setReadiness]=useState(null);
    const rev=screen?.workspaceRevision,pid=screen?.selectedPlanId,pr=screen?.view?.planRevision,
        sid=screen?.view?.calendar?.next?.id,date=screen?.view?.calendar?.today,
        mode=screen?.view?.plan?.preferences?.readinessMode,locked=screen?.selectionLocked;
    useEffect(()=>{
        let live=true;
        setReadiness(null);
        // Off plans answer disabled, unless today's check-in was low.
        if(!locked&&pid&&sid&&session?.readTodayReadiness){
            whenFree(()=>session.readTodayReadiness({workspaceRevision:rev,planId:pid,planRevision:pr,sessionId:sid}),()=>live)
                .then(result=>{if(live)setReadiness(result);}).catch(()=>{});
        }
        return ()=>{live=false;};
    },[session,rev,pid,pr,sid,date,mode,locked]);
    const [outlook,setOutlook]=useState(null);
    const outlookKey=JSON.stringify([rev,pid,pr,sid,date,locked]);
    const outlookEnabled=!!session?.readTodayOutlook&&!locked&&!!pid&&!!sid&&
        !screen?.view?.activeWorkout&&!screen?.freestyleView?.activeWorkout;
    useEffect(()=>{
        let live=true;
        if(outlookEnabled)whenFree(()=>session.readTodayOutlook({workspaceRevision:rev,planId:pid,planRevision:pr,sessionId:sid}),()=>live)
            .then(result=>{if(live)setOutlook({key:outlookKey,result});})
            .catch(()=>{if(live)setOutlook({key:outlookKey,result:{status:'unavailable'}});});
        return ()=>{live=false;};
    },[session,outlookKey,outlookEnabled]);
    const currentOutlook=outlook?.key===outlookKey?outlook.result:null;
    const m=todayModel(screen,readiness,outlookEnabled?currentOutlook:undefined);
    const [open,setOpen]=useState(m.state!=='rest'),[menu,setMenu]=useState(false),[peek,setPeek]=useState(false),[drop,setDrop]=useState(false);
    // The workout under way, or the next one's times.
    const progress=m.state==='resume'?workoutProgress(screen):null;
    const preview=useSessionPreview(session,!progress&&m.outline&&!locked?JSON.stringify([rev,pid,pr,sid,date]):null,PREVIEW_MINUTES);
    const rows=progress?progress.lifts:m.outline,current=progress?.lifts.find(l=>l.slotId===progress.currentSlotId);
    // A lift swapped here is swapped for this workout alone, in every view of it.
    const swap=useTodaySwap({session,toast,onRefresh});
    const discard=async()=>{setDrop('busy');const r=await discardWorkout(session);setDrop(false);
        if(r.ok)onRefresh?.();toast?.(r.ok?'Workout discarded':'Couldn\'t discard. Open the workout and try again.');};
    const actions=(label,go,enabled)=>h('div',{className:'acts'},
        h('div',{className:'split'},
            h('button',{type:'button',className:'go emph',onClick:go,disabled:!enabled,'data-today-primary':progress?'resume':'start'},h(Icon,{name:'play',size:22}),label),
            h('button',{type:'button',className:'more','aria-label':progress?'Workout options':'Shorter workout',onClick:()=>setMenu(true),disabled:!enabled},h(Icon,{name:'down',size:22}))),
        h('button',{type:'button',className:'peek emph',onClick:()=>setPeek(true)},'Preview'));
    const hero=['start','blocked','resume','complete','none','rest'].includes(m.state);
    const [early,setEarly]=useState(false);
    return h(Fragment,null,
        h('header',{className:'nx-top'},
            h('div',null,m.date&&h('div',{className:'date'},m.date),h('h1',{className:'disp'},'Today')),
            h('div',{className:'acts'},
                h('button',{type:'button',className:'nx-round','aria-label':'Search',onClick:onSearch},h(Icon,{name:'search',size:20})),
                h('button',{type:'button',className:'nx-coach','aria-label':'Open Coach',onClick:onCoach},h(Icon,{name:'star',size:20}),m.coach?'Coach · '+m.coach:'Coach'))),
        h(Scroll,null,notice,
            pendingReady&&h('div',{className:'nx-note','data-tone':'pc','data-pending-progression':''},
                h('div',{className:'head'},h(Icon,{name:'trend',size:18}),h('span',{className:'emph t'},'Progression change ready')),
                h('div',{className:'body'},pending.label+'. You chose this during your workout; review it to apply it to your upcoming sessions.'),
                h('div',{className:'row'},h(OutlineButton,{onClick:()=>setProg(pending)},'Review'),h(OutlineButton,{onClick:()=>writePendingProgression(null)},'Discard'))),
            m.state==='select'&&h('section',{className:'nx-hero'},h('div',{className:'in'},
                h('h2',{className:'disp'},'Choose a program'),h('div',{className:'dose'},'Pick which saved program Today should follow.'),
                h('div',{className:'acts'},h('button',{type:'button',className:'go emph',onClick:onPlan},'Open programs')))),
            m.state==='unavailable'&&h('div',{className:'nx-note','data-tone':'ec',role:'alert'},
                h('div',{className:'head'},h(Icon,{name:'warn',size:18}),h('span',{className:'emph t'},'Training is unavailable')),
                h('div',{className:'body'},'Pursuit couldn\'t read your training ('+String(m.reason).toLowerCase().replace(/_/g,' ')+'). Nothing was changed.')),
            hero&&h('section',{className:'nx-hero','data-today-hero':m.state},
                h('div',{className:'blob','aria-hidden':true},h('i'),h('i')),
                h('div',{className:'in'},
                    h('div',{className:'over'},m.over),
                    h('h2',{className:'disp'},m.title),
                    h('div',{className:'dose num'},m.dose),
                    m.insight&&h('div',{className:'insight'},h(Icon,{name:'trend',size:18}),h('span',null,h('b',null,m.insight.t),' ',m.insight.d)),
                    progress&&h(Bar,{value:progress.sets?100*progress.done/progress.sets:0}),
                    current?.next&&h('div',{className:'insight'},h(Icon,{name:'trend',size:18}),h('span',null,h('b',null,current.name),' '+current.next+(current.last?' (last '+current.last+')':''))),
                    (m.state==='start'||m.state==='blocked')&&actions('Start',()=>onStart(null),m.state==='start'),
                    m.state==='resume'&&actions('Resume',onResume,true),
                    m.state==='rest'&&h(Fragment,null,
                        h('div',{className:'insight','data-rest-next':''},h(Icon,{name:'plan',size:18}),h('span',null,'Next: ',h('b',null,m.restNext.t),' · '+m.restNext.d)),
                        h('div',{className:'acts'},
                            h('button',{type:'button',className:'go emph',onClick:()=>setOpen(true),'data-today-primary':'see'},'See '+(m.restNext.d.startsWith('tomorrow')?'tomorrow':'next workout')),
                            (m.canEarly||onQuick)&&h('button',{type:'button',className:'more','aria-label':'Train anyway','data-rest-early':'',onClick:()=>m.canEarly?(early?onStart(null):setEarly(true)):onQuick()},h(Icon,{name:'bolt',size:22}))),
                        h('div',{className:'foot'},m.canEarly?(early?'Tap again to start it today. Later dates stay as they are.':'Rest is part of the plan. You can still start early.'):'Train anyway with a quick workout. Extra sessions don\'t move your plan forward.')),
                    (m.state==='complete'||m.state==='none')&&h('div',{className:'acts'},h('button',{type:'button',className:'go emph',onClick:onPlan},'Open Plan')))),
            (m.state==='start'||m.state==='blocked'||m.state==='rest')&&!locked&&h(FeelCard,{session,rev,date,toast,onRefresh}),
            rows&&h('section',{className:'nx-outline'},
                h('button',{type:'button','aria-expanded':open?'true':'false',onClick:()=>setOpen(!open)},
                    h('span',{className:'emph',style:{fontSize:16,textAlign:'left'}},'Session outline ',h('span',{style:{color:'var(--osv)',fontWeight:500}},'· '+rows.length),
                        h('span',{className:'tag',style:{display:'block',fontWeight:500,textAlign:'left'}},progress?progress.done+' of '+progress.sets+' sets done':preview?'~'+mins(preview.seconds)+' min · '+doneAround(preview.seconds):null)),
                    h(Icon,{name:'down',size:22})),
                open&&rows.map(l=>{const p=preview?.lifts.find(x=>x.slotId===l.slotId);return h('div',{key:l.slotId,className:'it','data-done':progress&&!l.left?'':undefined,'data-swaps':!progress&&m.outline?.some(x=>x.swap)?'':undefined},
                    h('span',{className:'emph num n'},progress&&l.sets&&!l.left?'✓':l.n),
                    h('div',{style:{minWidth:0}},h('div',{className:'name'},l.name),(progress?!l.sets||l.next||l.last:l.swapped||l.tag)&&h('div',{className:'tag'},progress?(!l.sets?'Left out today':l.next??'last '+l.last):l.swapped?'In for '+l.swapped+' this workout':l.tag)),
                    h('span',{className:'num dose'},progress?(l.sets?l.done+'/'+l.sets:'—'):l.dose,p&&h('span',{className:'tag'},'~'+mins(p.seconds)+' min · rest '+restText(p.restSeconds))),
                    !progress&&l.swap&&h(SwapButton,{lift:l,onSwap:swap.onSwap}));})),
            m.todayPlan&&m.todayPlan.muscles.length>0&&h('section',{className:'nx-outline nx-outlook nx-tplan','data-today-plan':'','aria-label':m.todayPlan.title},
                h('div',{className:'top'},h('span',{className:'emph hd'},m.todayPlan.title),h('span',{className:'tag'},m.todayPlan.week)),
                m.todayPlan.muscles.map(x=>{const pc=n=>(100*n/m.todayPlan.scale).toFixed(1)+'%';
                    return h('div',{key:x.key,className:'mu','data-today-plan-muscle':x.key},
                        h('div',{className:'row'},h('span',{className:'name'},x.name),h('span',{className:'num dose'},x.text)),
                        h('div',{className:'bar',role:'img','aria-label':x.name+': '+x.done+' done this week, '+x.today+' today, '+x.later+' still to come'+(x.minimum?'; minimum '+x.minimum:'')},
                            x.done>0&&h('i',{'data-k':'done',style:{width:pc(x.done)}}),h('i',{'data-k':'today',style:{width:pc(x.today)}}),x.later>0&&h('i',{'data-k':'later',style:{width:pc(x.later)}}),
                            x.minimum>0&&h('b',{style:{left:pc(x.minimum)}})),
                        h('div',{className:'tag'},x.weekText));}),
                h('div',{className:'tag lg'},h('i',{'data-k':'done'}),'Done ',h('i',{'data-k':'today'}),'Today ',h('i',{'data-k':'later'}),'Still to come ',h('b'),'Week\u2019s minimum'),
                m.todayPlan.next&&h('div',{className:'tag'},m.todayPlan.next)),
            m.weekQueue?h('section',{style:{display:'flex',flexDirection:'column',gap:10},'data-week-queue':''},
                h('div',{className:'nx-weekh'},h('div',null,h('h3',{className:'emph'},m.weekQueue.title),h('div',{className:'tag',style:{fontSize:12,color:'var(--osv)'}},m.weekQueue.sub)),
                    h('a',{href:'#plan',onClick:e=>{e.preventDefault();onPlan();}},'Plan')),
                h('div',{className:'nx-week nx-queue',role:'list',style:{gridTemplateColumns:'repeat('+m.weekQueue.days.length+',minmax(0,1fr))'}},m.weekQueue.days.map(d=>h('div',{key:d.key,role:'listitem','data-k':d.kind==='next'||d.kind==='now'?'today':d.kind==='later'?'planned':d.kind,'aria-label':d.aria},
                    h('span',{className:'d'},d.d),h('span',{className:'num s'},d.s))))):
            m.week&&h('section',{style:{display:'flex',flexDirection:'column',gap:10}},
                h('div',{className:'nx-weekh'},h('h3',{className:'emph'},'This week'),
                    h('a',{href:'#plan',onClick:e=>{e.preventDefault();onPlan();}},'Plan')),
                h('div',{className:'nx-week',role:'list'},m.week.map(d=>h('div',{key:d.key,role:'listitem','data-k':d.kind,'aria-label':d.aria},
                    h('span',{className:'d'},d.d),h('span',{className:'num s'},d.s))))),
            onQuick&&h('button',{type:'button',className:'nx-link',onClick:onQuick},
                h('div',{className:'ic'},h(Icon,{name:'bolt',size:22})),
                h('div',{style:{flex:1,minWidth:0}},h('div',{className:'emph t'},'Quick workout'),h('div',{className:'d'},'Pick lifts and go. Your program stays as it is.')),
                h(Icon,{name:'chev',size:20}))),
        prog&&h(ProgressionSheet,{session,screen,dayId:prog.dayId,exerciseId:prog.exerciseId,inWorkout:false,
            current:null,initial:prog,onClose:()=>setProg(false),onApplied:()=>onRefresh?.(),toast}),
        swap.sheet,
        peek&&rows&&!swap.sheet&&h(SessionPreview,{title:m.title,onSwap:swap.onSwap,preview,progress,rows,canStart:!!progress||m.state==='start'||m.state==='rest'&&m.canEarly,
            onClose:()=>setPeek(false),onStart:x=>{setPeek(false);progress?onResume():onStart(x);}}),
        menu&&!progress&&h(Sheet,{title:'Shorter workout',onClose:()=>setMenu(false)},
            h('div',{className:'hint'},'Today only. Keeps your main lifts and focus muscles first.'),
            ...PREVIEW_MINUTES.map(x=>{const l=preview?.lengths.find(y=>y.minutes===x);
                return h('button',{key:x,type:'button',className:'nx-btn','data-kind':'tonal',disabled:l?.status!=='shorter',onClick:()=>{setMenu(false);onStart(x);}},
                    'Start '+x+' min',h('span',{style:{fontWeight:500,opacity:.8}},!l?'':l.status==='shorter'?l.sets+' sets':l.status==='fits'?'all of it already fits':l.status==='too_short'?'too short':'not available'));})),
        menu&&progress&&h(Sheet,{title:'This workout',onClose:()=>setMenu(false)},
            h('button',{type:'button',className:'nx-btn','data-danger':'',onClick:()=>{setMenu(false);setDrop(true);}},'Discard workout')),
        drop&&progress&&h(Sheet,{title:'Discard this workout?',onClose:()=>drop!=='busy'&&setDrop(false)},
            h('div',null,(progress.done===0?'Nothing is logged yet.':progress.done===1?'The set you logged won\'t be saved.':'The '+progress.done+' sets you logged won\'t be saved.')+' Your program stays where it was. This can\'t be undone.'),
            h('div',{style:{display:'flex',gap:10}},
                h('button',{type:'button',className:'nx-btn','data-kind':'out','data-full':'',onClick:()=>setDrop(false),disabled:drop==='busy'},'Keep'),
                h('button',{type:'button',className:'nx-btn','data-danger':'','data-full':'',onClick:()=>void discard(),disabled:drop==='busy'},'Discard'))));
}
