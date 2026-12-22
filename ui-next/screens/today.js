// Today — board Main (prototype Main.dc.html), markup and sizes copied.
// Renders todayModel; owns no training data. Parts of the board the engine
// can't back yet are left out rather than faked: the readiness check-in
// (Fresh / Normal / Beat up, sleep, RHR), "Train a different day" and
// "Skip today" in the session menu, and the block-end Coach card.
import {createElement as h,Fragment,useState,useEffect} from 'react';
import {Icon,Scroll,Sheet,Bar} from '../kit.js';
import {todayModel,phaseTitle} from '../models/today.mjs';
import {readPendingProgression,writePendingProgression} from '../models/progression-sheet.mjs';
import {ProgressionSheet} from './progression-sheet.js';
import {OutlineButton} from '../kit.js';
import {SessionPreview,useSessionPreview,mins,restText,doneAround} from './session-preview.js';
import {workoutProgress,PREVIEW_MINUTES} from '../../rewrite-engine/session-preview.mjs';
import {discardWorkout} from '../models/discard-workout.mjs';

const NO_LENGTHS=[];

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
        if(!locked&&pid&&sid&&['advisory','review'].includes(mode)&&session?.readTodayReadiness){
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
    // The workout under way, or the next one's times. The shorter versions each
    // cost the engine a start review, so they are read only for an open preview.
    const progress=m.state==='resume'?workoutProgress(screen):null;
    const preview=useSessionPreview(session,!progress&&m.outline&&!locked?JSON.stringify([rev,pid,pr,sid,date]):null,peek||menu?PREVIEW_MINUTES:NO_LENGTHS);
    const rows=progress?progress.lifts:m.outline,current=progress?.lifts.find(l=>l.slotId===progress.currentSlotId);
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
            rows&&h('section',{className:'nx-outline'},
                h('button',{type:'button','aria-expanded':open?'true':'false',onClick:()=>setOpen(!open)},
                    h('span',{className:'emph',style:{fontSize:16,textAlign:'left'}},'Session outline ',h('span',{style:{color:'var(--osv)',fontWeight:500}},'· '+rows.length),
                        h('span',{className:'tag',style:{display:'block',fontWeight:500,textAlign:'left'}},progress?progress.done+' of '+progress.sets+' sets done':preview?'~'+mins(preview.seconds)+' min · '+doneAround(preview.seconds):null)),
                    h(Icon,{name:'down',size:22})),
                open&&rows.map(l=>{const p=preview?.lifts.find(x=>x.slotId===l.slotId);return h('div',{key:l.slotId,className:'it','data-done':progress&&!l.left?'':undefined},
                    h('span',{className:'emph num n'},progress&&l.sets&&!l.left?'✓':l.n),
                    h('div',{style:{minWidth:0}},h('div',{className:'name'},l.name),(progress?!l.sets||l.next||l.last:l.tag)&&h('div',{className:'tag'},progress?(!l.sets?'Left out today':l.next??'last '+l.last):l.tag)),
                    h('span',{className:'num dose'},progress?(l.sets?l.done+'/'+l.sets:'—'):l.dose,p&&h('span',{className:'tag'},'~'+mins(p.seconds)+' min · rest '+restText(p.restSeconds))));})),
            m.outlook&&h('section',{className:'nx-outline','data-today-outlook':'ready','aria-label':'Planned training outlook'},
                h('div',{className:'emph'},'Planned training outlook'),
                h('div',{className:'tag'},'Program week '+m.outlook.week.absoluteWeek+' · '+m.outlook.week.completedCalendarSessions+' completed, '+m.outlook.week.explicitlySkippedSessions+' skipped, '+m.outlook.week.outstandingCalendarSessions+' outstanding calendar sessions'),
                h('div',{className:'tag'},'Estimated session duration: '+Math.ceil(m.outlook.session.auditedPlannedSeconds/60)+' min'),
                Object.entries(m.outlook.session.directMilliSets).map(([id,n])=>h('div',{key:id,className:'it','data-outlook-target':id},
                    h('span',null,id.slice(7).replace(/_/g,' ')),h('span',{className:'num'},(n/1000)+' direct planned sets'))),
                m.outlook.nextPlannedBlock&&h('div',{className:'tag'},'Next saved block: '+phaseTitle(m.outlook.nextPlannedBlock.phase)+' · week '+m.outlook.nextPlannedBlock.absoluteWeek)),
            outlookEnabled&&currentOutlook&&!m.outlook&&h('div',{className:'nx-note','data-today-outlook':'unavailable',role:'status'},'Audited outlook unavailable. Your saved session can still be reviewed.'),
            m.week&&h('section',{style:{display:'flex',flexDirection:'column',gap:10}},
                h('div',{className:'nx-weekh'},h('h3',{className:'emph'},'This week'),
                    h('a',{href:'#plan',onClick:e=>{e.preventDefault();onPlan();}},'Plan')),
                h('div',{className:'nx-week',role:'list'},m.week.map(d=>h('div',{key:d.key,role:'listitem','data-k':d.kind,'aria-label':d.aria},
                    h('span',{className:'d'},d.d),h('span',{className:'num s'},d.s))))),
            onQuick&&h('button',{type:'button',className:'nx-link',onClick:onQuick},
                h('div',{className:'ic'},h(Icon,{name:'bolt',size:22})),
                h('div',{style:{flex:1,minWidth:0}},h('div',{className:'emph t'},'Quick workout'),h('div',{className:'d'},'Pick lifts or a routine and go. Your plan stays put.')),
                h(Icon,{name:'chev',size:20}))),
        prog&&h(ProgressionSheet,{session,screen,dayId:prog.dayId,exerciseId:prog.exerciseId,inWorkout:false,
            current:null,initial:prog,onClose:()=>setProg(false),onApplied:()=>onRefresh?.(),toast}),
        peek&&rows&&h(SessionPreview,{title:m.title,preview,progress,rows,canStart:!!progress||m.state==='start'||m.state==='rest'&&m.canEarly,
            onClose:()=>setPeek(false),onStart:x=>{setPeek(false);progress?onResume():onStart(x);}}),
        menu&&!progress&&h(Sheet,{title:'Shorter workout',onClose:()=>setMenu(false)},
            h('div',{className:'hint'},'Today only. Keeps your main lifts and focus muscles first.'),
            ...PREVIEW_MINUTES.map(x=>{const l=preview?.lengths.find(y=>y.minutes===x);
                return h('button',{key:x,type:'button',className:'nx-btn','data-kind':'tonal',disabled:l?.status!=='shorter',onClick:()=>{setMenu(false);onStart(x);}},
                    'Start '+x+' min',h('span',{style:{fontWeight:500,opacity:.8}},!l?'checking…':l.status==='shorter'?l.sets+' sets':l.status==='fits'?'all of it already fits':l.status==='too_short'?'too short':'not available'));})),
        menu&&progress&&h(Sheet,{title:'This workout',onClose:()=>setMenu(false)},
            h('button',{type:'button',className:'nx-btn','data-danger':'',onClick:()=>{setMenu(false);setDrop(true);}},'Discard workout')),
        drop&&progress&&h(Sheet,{title:'Discard this workout?',onClose:()=>drop!=='busy'&&setDrop(false)},
            h('div',null,(progress.done===0?'Nothing is logged yet.':progress.done===1?'The set you logged won\'t be saved.':'The '+progress.done+' sets you logged won\'t be saved.')+' Your program stays where it was. This can\'t be undone.'),
            h('div',{style:{display:'flex',gap:10}},
                h('button',{type:'button',className:'nx-btn','data-kind':'out','data-full':'',onClick:()=>setDrop(false),disabled:drop==='busy'},'Keep'),
                h('button',{type:'button',className:'nx-btn','data-danger':'','data-full':'',onClick:()=>void discard(),disabled:drop==='busy'},'Discard'))));
}
