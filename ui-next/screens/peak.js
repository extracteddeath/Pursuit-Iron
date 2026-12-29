// Meet day / peak event — prototype CoachLifecycle (Peak + Date conflict states),
// hand-ported. Engine: view.peakEventChoices (compatible unfinished peak blocks
// and their lifts), plan.peakEvent + view.peakEventAssessment (saved event and
// its timing review), reviewPlanSettings({kind:'peak_event', peakEvent:{action:
// 'set'|'clear', …}}) → acceptPlanSettings (second tap). The assessment never
// changes training dates and never authorises a maximum attempt; conflicts are
// shown as the engine reports them (an undated earliest date is "earliest", not
// a scheduled day).
import {plainReason} from '../models/plain-reason.mjs';
import {createElement as h,Fragment,useState} from 'react';
import {DetailBar,Scroll,Overline,Note,Grp,Button,OutlineButton} from '../kit.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';

const KIND=[['strength_test','Strength test'],['competition','Competition'],['training_goal','Training goal']];
const words=plainReason;
export const day=d=>d?new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}):'';
export const CONFLICT={EVENT_DATE_PASSED:()=>'The event date has passed.',
    TRAINING_INSIDE_REST_WINDOW:c=>(c.count??'Some')+' workout'+(c.count===1?'':'s')+' would fall inside your rest days before the event.'+(c.undated&&c.earliestPossibleDate?' Your flexible workouts have no dates yet; the earliest any could happen is '+day(c.earliestPossibleDate)+'.':''),
    FLEXIBLE_FORECAST_INCOMPLETE:c=>(c.count??'Some')+' remaining peak workout'+(c.count===1?' has':'s have')+' no date yet (flexible schedule).',
    PAST_PLANNED_SESSION:()=>'A planned workout is in the past and not done.',
    REQUIRED_PEAK_EXPOSURE_SKIPPED:()=>'A required peak or taper workout was skipped.',
    TAPER_FINISH_TOO_EARLY:()=>'The taper may finish too early.',PRODUCTIVE_PEAK_TOO_EARLY:()=>'The last heavy week may finish too early.'};

export function PeakScreen({session,screen,onBack,onRefresh}){
    const v=screen.view,plan=v?.plan,saved=plan?.peakEvent,choices=v?.peakEventChoices??[],as=v?.peakEventAssessment;
    const [edit,setEdit]=useState(!saved);
    const [blockId,setBlock]=useState(saved?.blockId??choices[0]?.blockId??'');
    const [date,setDate]=useState(saved?.date??'');
    const [kind,setKind]=useState(saved?.kind??'strength_test');
    const [rest,setRest]=useState(saved?.minimumRestDays??2);
    const [ids,setIds]=useState(saved?.exerciseIds??[]);
    const [pend,setPend]=useState(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
    const choice=choices.find(c=>c.blockId===blockId),today=v?.calendar?.today??'';
    const sel=ids.filter(id=>choice?.exerciseIds.includes(id));
    const valid=!!choice&&sel.length>0&&sel.length<=6&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&date>=today;
    const run=async(key,peakEvent)=>{
        setBusy(true);setMsg('');
        if(pend?.key===key){
            const a=await session.acceptPlanSettings({accepted:true,fingerprint:pend.review.approvalFingerprint});
            setPend(null);setBusy(false);
            if(a?.status==='transaction_committed'){setMsg(peakEvent.action==='clear'?'Event cleared.':'Event saved. The timing review below updates with your workouts.');setEdit(false);await onRefresh?.();}
            else setMsg('Not saved · '+words(a?.reason??a?.status));
            return;
        }
        const r=await session.reviewPlanSettings({workspaceRevision:screen.workspaceRevision,kind:'peak_event',peakEvent});
        setBusy(false);
        if(r?.status!=='operation_review'){setMsg('Can’t '+(peakEvent.action==='clear'?'clear':'save')+' this · '+words(r?.detail?.reason??r?.reason??r?.status));return;}
        setPend({key,review:r});setMsg(peakEvent.action==='clear'?'Clear the event? Tap again to confirm.':'Save this event? Tap again to confirm.');
    };
    const name=id=>exerciseName(screen,id);
    const chip=(on,t,onClick,data)=>h('button',{type:'button',onClick,disabled:busy,'aria-pressed':on,...data,
        style:{height:36,padding:'0 12px',borderRadius:999,fontSize:13,fontWeight:700,background:on?'var(--p)':'var(--sch)',color:on?'var(--op)':'var(--os)'}},(on?'✓ ':'')+t);
    return h(Fragment,null,
        h(DetailBar,{title:'Meet day',sub:saved?KIND.find(k=>k[0]===saved.kind)?.[1]+' · '+day(saved.date):'Peak for a date',onBack}),
        h(Scroll,{deep:true},
            !saved&&!choices.length&&h(Note,{tone:'tc',icon:'info',title:'No peak block to aim at yet'},
                'A meet day needs an unfinished peak block in this program, with a verified heavy week and taper before it. Build a cycle that ends in a peak to set one.'),
            saved&&as?.status==='peak_event_review'&&h(Fragment,null,
                h('div',{'data-peak-card':as.state,style:{borderRadius:24,background:as.conflicts.length?'var(--ec)':'var(--tc)',color:as.conflicts.length?'var(--oec)':'var(--otc)',padding:16,display:'flex',flexDirection:'column',gap:8}},
                    h('span',{className:'emph',style:{fontSize:18}},(KIND.find(k=>k[0]===saved.kind)?.[1]??'Event')+' · '+day(saved.date)),
                    h('span',{style:{fontSize:14}},as.daysUntilEvent===0?'Today':as.daysUntilEvent+' day'+(as.daysUntilEvent===1?'':'s')+' away'),
                    h('span',{style:{fontSize:14}},as.remainingPeakSessions+' peak workout'+(as.remainingPeakSessions===1?'':'s')+' left · '+saved.minimumRestDays+' rest day'+(saved.minimumRestDays===1?'':'s')+' before')),
                h(Grp,{label:'Lifts tested'},as.lifts.map(l=>h('div',{key:l.exerciseId,className:'nx-li',role:'listitem','data-peak-lift':l.exerciseId},
                    h('span',{className:'b'},h('span',{className:'t'},name(l.exerciseId)),
                        h('span',{className:'s'},'Heavy week: '+(l.productive?(l.productive.status==='completed'?'done '+day(l.productive.date):l.productive.date?day(l.productive.date):'not dated yet'):'missing')+
                            ' · Taper: '+(l.taper?(l.taper.status==='completed'?'done':l.taper.date?day(l.taper.date):'not dated yet'):'missing')))))),
                as.conflicts.length>0&&h(Grp,{label:'Timing to fix'},as.conflicts.map((c,i)=>h('div',{key:i,className:'nx-li',role:'listitem','data-peak-conflict':c.kind},
                    h('span',{className:'s',style:{color:'var(--os)'}},(CONFLICT[c.kind]??(()=>words(c.kind)))(c))))),
                h('span',{className:'s',style:{padding:'0 4px'}},'This review doesn’t move your workouts or approve a max attempt.'),
                !edit&&h('div',{style:{display:'flex',gap:8}},
                    h(OutlineButton,{onClick:()=>{setEdit(true);setPend(null);setMsg('');},disabled:busy,'data-peak-change':1},'Change date'),
                    h(OutlineButton,{onClick:()=>void run('clear',{action:'clear'}),disabled:busy,'data-peak-clear':1},pend?.key==='clear'?'Confirm clear':'Clear event'))),
            edit&&choices.length>0&&h(Fragment,null,
                h(Overline,null,'Peak block'),
                h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},choices.map(c=>chip(c.blockId===blockId,'Weeks '+c.firstWeek+'–'+c.lastWeek,()=>{setBlock(c.blockId);setIds([]);setPend(null);},{key:c.blockId}))),
                h(Overline,null,'Date'),
                h('input',{type:'date',className:'nx-fld',value:date,min:today,'data-peak-date':1,disabled:busy,onChange:e=>{setDate(e.target.value);setPend(null);},style:{maxWidth:220}}),
                h(Overline,null,'Event'),
                h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},KIND.map(([k,t])=>chip(kind===k,t,()=>{setKind(k);setPend(null);},{key:k}))),
                h(Overline,null,'Lifts tested'),
                h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},(choice?.exerciseIds??[]).map(id=>chip(sel.includes(id),name(id),()=>{setIds(x=>x.includes(id)?x.filter(y=>y!==id):[...x,id].slice(0,6));setPend(null);},{key:id,'data-peak-pick':id}))),
                h(Overline,null,'Rest days before'),
                h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},[1,2,3,4,5].map(n=>chip(rest===n,String(n),()=>{setRest(n);setPend(null);},{key:n}))),
                h('div',{style:{display:'flex',gap:8}},
                    h(Button,{onClick:()=>void run('set:'+JSON.stringify([blockId,date,kind,sel,rest]),{action:'set',blockId,date,kind,exerciseIds:sel,minimumRestDays:rest}),
                        disabled:busy||!valid,'data-peak-save':1},pend?.key?.startsWith('set:')?'Confirm':'Review event'),
                    saved&&h(OutlineButton,{onClick:()=>{setEdit(false);setPend(null);setMsg('');},disabled:busy},'Cancel')),
                !valid&&h('span',{className:'s'},'Pick a date from today on and at least one lift.')),
            saved&&!edit&&plan.calendar?.mode==='flexible'&&h(Forecast,{session,screen,plan,saved,today}),
            saved&&!edit&&saved.kind==='strength_test'&&as?.state==='planned_peak_completed'&&today===saved.date&&h(StrengthTest,{session,screen,saved}),
            msg&&h('span',{role:'status','data-peak-msg':1,style:{fontSize:13,fontWeight:600,color:'var(--p)',padding:'0 4px'}},msg)));
}

// Flexible schedule: try dates for the remaining peak workouts (readPeakForecast,
// read-only) and see the timing review before training. "Suggest dates" places
// them as late as possible, every other day when there's room, ending the day before the rest window (taper close to the event). That's a starting point
// you can change. Nothing is scheduled or saved here.
const addDays=(d,n)=>{const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);};
const between=(a,b)=>Math.round((new Date(b+'T12:00:00Z')-new Date(a+'T12:00:00Z'))/864e5);
function Forecast({session,screen,plan,saved,today}){
    const last=plan.calendar.entries.findLastIndex(e=>plan.weeks.some(w=>w.id===e.weekId&&w.blockId===saved.blockId));
    const pending=plan.calendar.entries.slice(0,last+1).filter(e=>e.status==='planned');
    const [dates,setDates]=useState({}),[rv,setRv]=useState(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
    if(!pending.length)return null;
    const lastOk=addDays(saved.date,-saved.minimumRestDays-1),room=between(today,lastOk)+1;
    const label=e=>{const w=plan.weeks.find(x=>x.id===e.weekId),s=w?.sessions.find(x=>x.dayId===e.dayId);return 'Week '+e.absoluteWeek+' · '+(s?sessionTitle(s):e.dayId);};
    const suggest=()=>{setRv(null);
        if(room<pending.length){setMsg(pending.length+' workouts don\'t fit in the '+Math.max(0,room)+' day'+(room===1?'':'s')+' before your rest days. Move the event later or rest fewer days.');return;}
        setMsg('');const n=pending.length,gap=room>=2*n-1?2:1;setDates(Object.fromEntries(pending.map((e,i)=>[e.id,addDays(lastOk,-(n-1-i)*gap)])));};
    const list=pending.filter(e=>dates[e.id]).map(e=>({sessionId:e.id,date:dates[e.id]}));
    const check=async()=>{setBusy(true);setMsg('');
        let r=null;for(let i=0;i<40;i++){const cur=await session.read();if(cur?.reason==='TRAINING_COMMAND_PENDING'){await new Promise(x=>setTimeout(x,150));continue;}
            r=await session.readPeakForecast({workspaceRevision:cur.workspaceRevision,forecast:list});if(/PENDING|STALE/.test(String(r?.reason??''))){await new Promise(x=>setTimeout(x,150));continue;}break;}
        setBusy(false);if(r?.status!=='peak_event_review'){setMsg('Can\'t check these dates · '+words(r?.reason??r?.status));return;}setRv(r);};
    return h(Fragment,null,
        h(Overline,null,'Plan your remaining days'),
        h('span',{className:'s',style:{padding:'0 4px'}},pending.length+' peak workout'+(pending.length===1?'':'s')+' left with no fixed day. Try dates to see if the timing works. Nothing is scheduled.'),
        h(Grp,{label:'Remaining workouts'},pending.map(e=>h('div',{key:e.id,className:'nx-li',role:'listitem',style:{gap:8}},
            h('span',{className:'b'},h('span',{className:'t'},label(e))),
            h('input',{type:'date',className:'nx-fld','aria-label':label(e),value:dates[e.id]??'',min:today,max:saved.date,'data-fc':e.id,
                onChange:ev=>{setRv(null);setDates(d=>({...d,[e.id]:ev.target.value}));},style:{maxWidth:170}})))),
        h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},
            h(OutlineButton,{onClick:suggest,disabled:busy,'data-fc-suggest':1},'Suggest dates'),
            h(Button,{onClick:()=>void check(),disabled:busy||!list.length,'data-fc-check':1},busy?'Checking…':'Check timing')),
        msg&&h(Note,{tone:'ec'},msg),
        rv&&h(Note,{tone:rv.conflicts.length?'ec':'tc',title:rv.conflicts.length?'These dates don\'t work yet':'These dates work'},
            rv.conflicts.length?rv.conflicts.map((c,i)=>{const e=c.sessionId&&pending.find(x=>x.id===c.sessionId);
                return h('div',{key:i,'data-fc-conflict':c.kind},e&&c.kind==='TRAINING_INSIDE_REST_WINDOW'?label(e)+' on '+day(c.date)+' is inside your rest days.':
                    e?label(e)+': '+(CONFLICT[c.kind]??(()=>words(c.kind)))(c):(CONFLICT[c.kind]??(()=>words(c.kind)))(c));}):
                'Heavy week and taper land before your '+saved.minimumRestDays+' rest day'+(saved.minimumRestDays===1?'':'s')+'. Train on these days to keep it that way.'));
}

// On the test day, after the planned peak and taper are done: the engine's
// optional submaximal single from your exact replayed sets. It isn't a max
// attempt and nothing is logged.
function StrengthTest({session,screen,saved}){
    const [r,setR]=useState({}),[busy,setBusy]=useState('');
    const get=async id=>{setBusy(id);let x=null;for(let i=0;i<40;i++){const cur=await session.read();if(cur?.reason==='TRAINING_COMMAND_PENDING'){await new Promise(y=>setTimeout(y,150));continue;}
        x=await session.readPeakStrengthTest({workspaceRevision:cur.workspaceRevision,exerciseId:id});if(/PENDING|STALE/.test(String(x?.reason??''))){await new Promise(y=>setTimeout(y,150));continue;}break;}
        setBusy('');setR(o=>({...o,[id]:x}));};
    return h(Fragment,null,h(Overline,null,'Test day'),
        h('span',{className:'s',style:{padding:'0 4px'}},'Optional: a heavy single based on your peak and taper sets. Not a max attempt. Skip it if you don\'t feel ready.'),
        h(Grp,{label:'Lifts'},saved.exerciseIds.map(id=>{const x=r[id],ok=x?.status==='event_strength_test_review';
            return h('div',{key:id,className:'nx-li',role:'listitem','data-test-lift':id,style:{flexWrap:'wrap',gap:8}},
                h('span',{className:'b'},h('span',{className:'t'},exerciseName(screen,id)),
                    h('span',{className:'s'},!x?'':ok?'Single: '+x.target.load+' '+x.target.unit+' × '+x.target.reps+' · RIR '+x.target.rir+' · estimated max before: '+x.priorEstimated1RM.toFixed(1)+' '+x.target.unit:
                        x.reason==='COMPLETED_ALIGNED_TEST_EVENT_REQUIRED'?'Finish the peak and taper first.':'Not available · '+words(x.reason))),
                !ok&&h(OutlineButton,{onClick:()=>void get(id),disabled:!!busy,'data-test-get':id},busy===id?'Checking…':'Show single'));})));
}
