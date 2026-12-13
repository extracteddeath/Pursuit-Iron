// Workout preparation (board WorkoutPrep; brief T02, T03).
// Protocol: session.reviewStart(form) → exact review → session.acceptStart().
// Every form change re-requests the review, so what is shown is always what
// the engine would issue. Nothing starts until the athlete taps Start.
import {createElement as h,Fragment,useEffect,useRef,useState} from 'react';
import {AppBar,Scroll,Card,Overline,Chips,Group,Row,Button,Banner,NumberField,Tag,Footer,Facts} from '../kit.js';
import {prepModel,calibrationSlots,calibrationRequest,TIME_CHOICES} from '../models/prep.mjs';

export function PrepScreen({session,screen,onBack,onStarted}){
    const slots=calibrationSlots(screen);
    const [loads,setLoads]=useState({}),[minutes,setMinutes]=useState(null);
    const [review,setReview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(null);
    const ticket=useRef(0);
    const calibrations=calibrationRequest(slots,loads);
    useEffect(()=>{
        if(calibrations===null){setReview(null);return;}
        const mine=++ticket.current;setBusy(true);
        const t=setTimeout(async()=>{
            // The session runs one command at a time; wait our turn instead of
            // showing a refusal for a review that was merely queued.
            let r;
            for(let i=0;i<40;i++){
                r=await session.reviewStart({workspaceRevision:screen.workspaceRevision,calibrations,maximumMinutes:minutes});
                if(r?.reason!=='TRAINING_COMMAND_PENDING'||mine!==ticket.current)break;
                await new Promise(res=>setTimeout(res,150));
            }
            if(mine===ticket.current){setReview(r);setBusy(false);}
        },250);
        return ()=>clearTimeout(t);
    },[JSON.stringify(calibrations),minutes]);
    const m=prepModel(screen,review,{minutes});
    const start=async()=>{
        setBusy(true);setError(null);
        const r=await session.acceptStart({});
        setBusy(false);
        if(r.status==='training_ready'||r.status==='training_screen_ready')onStarted(r);
        else setError(String(r.reason??r.status).toLowerCase().replace(/_/g,' '));
    };
    return h(Fragment,null,
        h(AppBar,{title:m.title,sub:m.sub,onBack}),
        h(Scroll,null,
            h(Overline,null,'Time'),
            h(Chips,{label:'Session length',options:TIME_CHOICES,value:minutes,onChange:setMinutes}),
            m.summary&&h(Card,{tone:'pc'},
                h('div',{style:{display:'flex',gap:16}},
                    h('div',{style:{flex:1}},h('p',{className:'t-small'},'Planned'),h('p',{className:'t-disp num t-title-m'},m.summary.before.sets+' sets · ~'+m.summary.before.minutes+' min')),
                    h('div',{style:{flex:1}},h('p',{className:'t-small'},'Today'),h('p',{className:'t-disp num t-title-m'},m.summary.after.sets+' sets · ~'+m.summary.after.minutes+' min'))),
                h('p',{className:'t-small'},'Main lifts and focus muscles are kept; accessories are dropped first. The '+m.summary.omitted+' dropped sets are recorded as omitted, not failed. Times are estimates.')),
            slots.length>0&&h(Fragment,null,
                h(Overline,null,'Starting loads · first time'),
                h(Card,{tone:'tc'},h('p',{className:'t-body'},'These exercises have no history yet. Choose a load you could lift for the top of the rep range with the target reps in reserve. Pursuit progresses from what you log.')),
                h(Group,{label:'Starting loads'},slots.map(s=>h('div',{key:s.slotId,className:'nx-row'},
                    h('span',{className:'body'},h('span',{className:'title'},s.name),h('span',{className:'sub'},(s.reps?.join('–')??'')+' reps · RIR '+s.rir)),
                    h('div',{style:{width:120}},h(NumberField,{label:'Load',unit:'lb',value:loads[s.slotId]??'',
                        onChange:v=>setLoads(x=>({...x,[s.slotId]:v})),'data-calibration':s.slotId})))))),
            calibrations===null&&slots.length>0&&h('p',{className:'t-small t-mute',style:{padding:'0 4px'}},'Enter every starting load to see the full review.'),
            m.refusal&&h(Banner,{tone:'ec',icon:'warn',title:'Can\'t start yet'},m.refusal),
            m.ready&&h(Fragment,null,
                h(Overline,null,m.sets+' working sets · '+m.warmups+' warm-ups'),
                h(Group,{label:'Exercises'},m.groups.map(g=>h(Row,{key:g.slotId,state:g.allOmitted?'omit':undefined,title:g.name,
                    sub:[g.allOmitted?'Omitted today':g.dose,g.warmups?'+'+g.warmups+' warm-ups':null,g.omitted&&!g.allOmitted?g.omitted+' set'+(g.omitted>1?'s':'')+' omitted':null].filter(Boolean).join(' · '),
                    trail:g.reason?h(Tag,{tone:g.reason.startsWith('Kept')?'p':undefined},g.reason.replace(/^Kept · |^Dropped first · /,'')):g.firstUse?h(Tag,{tone:'tc'},'First'):null})))),
            error&&h(Banner,{tone:'ec',icon:'warn',title:'Didn\'t start'},error+'. Your choices are kept.')),
        h(Footer,null,h(Button,{kind:'text',onClick:onBack},'Cancel'),
            h(Button,{full:true,icon:'play',disabled:busy||!m.ready,onClick:start,'data-prep-start':true,'data-prep-minutes':String(m.ready?(m.summary?minutes:'full'):'')},busy?'Checking…':minutes?'Start '+minutes+'-minute workout':'Start workout')));
}
