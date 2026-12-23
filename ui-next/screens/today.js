// Today — board Main (prototype Main.dc.html), markup and sizes copied.
// Renders todayModel; owns no training data. Parts of the board the engine
// can't back yet are left out rather than faked: the readiness check-in
// (Fresh / Normal / Beat up, sleep, RHR), "Train a different day" and
// "Skip today" in the session menu, and the block-end Coach card.
import {createElement as h,Fragment,useState,useEffect} from 'react';
import {Icon,Scroll,Sheet,Segmented} from '../kit.js';
import {todayModel,phaseTitle} from '../models/today.mjs';
import {readPendingProgression,writePendingProgression} from '../models/progression-sheet.mjs';
import {ProgressionSheet} from './progression-sheet.js';
import {OutlineButton} from '../kit.js';

const LENGTHS=[{value:null,label:'Full'},{value:45,label:'45 m'},{value:30,label:'30 m'},{value:20,label:'20 m'}];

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
    const [open,setOpen]=useState(m.state!=='rest'),[menu,setMenu]=useState(false),[len,setLen]=useState(null);
    const hero=['start','blocked','resume','complete','none','rest'].includes(m.state);
    const [early,setEarly]=useState(false);
    return h(Fragment,null,
        h('header',{className:'nx-top'},
            h('div',null,m.date&&h('div',{className:'date'},m.date),h('h1',{className:'disp'},'Today')),
            h('div',{className:'acts'},
                h('button',{type:'button',className:'nx-round','aria-label':'Search',onClick:onSearch},h(Icon,{name:'search',size:20})),
                h('button',{type:'button',className:'nx-coach','aria-label':'Open Coach',onClick:onCoach},h(Icon,{name:'star',size:20}),screen?.view?.plan?.continuous?'Auto Coach':'Coach'))),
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
                    (m.state==='start'||m.state==='blocked')&&h(Fragment,null,
                        h('div',{className:'acts'},
                            h('button',{type:'button',className:'go emph',onClick:()=>onStart(null),disabled:m.state!=='start','data-today-primary':'start'},
                                h(Icon,{name:'play',size:22}),m.primary),
                            h('button',{type:'button',className:'more','aria-label':'Session options: shorten',onClick:()=>setMenu(true)},h(Icon,{name:'down',size:22}))),
                        h('div',{className:'foot'},'Use the arrow for a shorter session.')),
                    m.state==='resume'&&h('div',{className:'acts'},h('button',{type:'button',className:'go emph',onClick:onResume,'data-today-primary':'resume'},
                        h(Icon,{name:'play',size:22}),m.primary)),
                    m.state==='rest'&&h(Fragment,null,
                        h('div',{className:'insight','data-rest-next':''},h(Icon,{name:'plan',size:18}),h('span',null,'Next: ',h('b',null,m.restNext.t),' · '+m.restNext.d)),
                        h('div',{className:'acts'},
                            h('button',{type:'button',className:'go emph',onClick:()=>setOpen(true),'data-today-primary':'see'},'See '+(m.restNext.d.startsWith('tomorrow')?'tomorrow':'next workout')),
                            (m.canEarly||onQuick)&&h('button',{type:'button',className:'more','aria-label':'Train anyway','data-rest-early':'',onClick:()=>m.canEarly?(early?onStart(null):setEarly(true)):onQuick()},h(Icon,{name:'bolt',size:22}))),
                        h('div',{className:'foot'},m.canEarly?(early?'Tap again to start it today. Later dates stay as they are.':'Rest is part of the plan. You can still start early.'):'Train anyway with a quick workout. Extra sessions don\'t move your plan forward.')),
                    (m.state==='complete'||m.state==='none')&&h('div',{className:'acts'},h('button',{type:'button',className:'go emph',onClick:onPlan},'Open Plan')))),
            m.outline&&h('section',{className:'nx-outline'},
                h('button',{type:'button','aria-expanded':open?'true':'false',onClick:()=>setOpen(!open)},
                    h('span',{className:'emph',style:{fontSize:16}},'Session outline ',h('span',{style:{color:'var(--osv)',fontWeight:500}},'· '+m.outline.length)),
                    h(Icon,{name:'down',size:22})),
                open&&m.outline.map(l=>h('div',{key:l.slotId,className:'it'},
                    h('span',{className:'emph num n'},l.n),
                    h('div',{style:{minWidth:0}},h('div',{className:'name'},l.name),l.tag&&h('div',{className:'tag'},l.tag)),
                    h('span',{className:'num dose'},l.dose)))),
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
        menu&&h(Sheet,{title:'Today\'s session',onClose:()=>setMenu(false)},
            h('div',null,
                h('div',{className:'ov',style:{marginBottom:8}},'Short on time?'),
                h(Segmented,{label:'Session length',options:LENGTHS,value:len,onChange:setLen}),
                h('div',{className:'hint',style:{marginTop:8}},'Keeps main lifts and your focus muscles first. Nothing moves to another day.')),
            h('button',{type:'button',className:'nx-btn',onClick:()=>{setMenu(false);onStart(len);}},
                len?'Review '+len+'-minute workout':'Review full workout')));
}
