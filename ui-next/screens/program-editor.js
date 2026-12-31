// Program editor: a week's days, what each day trains, and each lift with its
// last set, its progression and its buttons (swap, progression, more). The
// page's data and every change come from rewrite-engine/program-editor-host.mjs,
// the same calls Android makes. A change saves right away with Undo, for the
// rest of the block unless "this week only" is picked; weeks the engine keeps
// as planned are named. There is no typing: every value is a bounded stepper.
import {TermChips} from './terms.js';
import {createElement as h,Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,Chips,Segmented,Button,OutlineButton,Sheet,Snackbar,Icon} from '../kit.js';
import {programEditorOf,programSwapOptions} from '../../rewrite-engine/program-editor-host.mjs';
import {flagEditorRows,bannedIdsOf} from '../../rewrite-engine/lift-bans-host.mjs';
import {createEditorDraft} from '../../rewrite-engine/editor-draft.mjs';
import {openPlanHelper} from '../../rewrite-engine/automatic-intent.mjs';
import {settle} from '../models/gym-fit.mjs';
import {ProgressionSheet} from './progression-sheet.js';
import {PairSheet,TopologySheet,OwnLiftSheet,GymCompareSheet,MuscleSheet} from './program-editor-sheets.js';

// The session runs one command at a time and turns the next one away while it
// is busy; the page and its sheets read side by side, so each call waits its turn.
const patient=session=>new Proxy({},{get:(_,k)=>typeof session[k]==='function'?(...a)=>settle(()=>session[k](...a)):session[k]});
const fmt=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const range=([a,b])=>a===b?String(a):a+'–'+b;
const weeksText=ws=>ws?.length?(ws.length===1?'week '+ws[0]:ws.at(-1)-ws[0]===ws.length-1?'weeks '+ws[0]+'–'+ws.at(-1):'weeks '+ws.join(', ')):'';
const lastText=l=>l?(l.load>0?l.load+' '+l.unit+' × '+l.reps:l.reps+' reps'):null;
const grip=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'currentColor','aria-hidden':'true'},
    [[9,6],[15,6],[9,12],[15,12],[9,18],[15,18]].map(([x,y])=>h('circle',{key:x+'-'+y,cx:x,cy:y,r:1.8})));
const swapIcon=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
    h('path',{d:'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3'}));

function Stepper({label,value,show=String,onDn,onUp,lock,name,was}){
    return h('div',{style:{display:'flex',alignItems:'center',gap:8,minHeight:48},'data-step':name},
        h('span',{style:{flex:1,fontSize:15}},label,was!=null&&was!==value&&!lock&&h('span',{style:{display:'block',fontSize:12,color:'var(--p)'}},'was '+show(was)),typeof lock==='string'&&h('span',{style:{display:'block',fontSize:12,color:'var(--osv)'}},lock)),
        h('button',{type:'button','aria-label':'Less '+label,disabled:!!lock||!onDn,onClick:onDn,className:'nx-obtn',style:{width:48,height:48,minWidth:48,padding:0,flex:'none',fontSize:20}},'−'),
        h('span',{className:'num',style:{minWidth:56,textAlign:'center',fontSize:17,fontWeight:700}},show(value)),
        h('button',{type:'button','aria-label':'More '+label,disabled:!!lock||!onUp,onClick:onUp,className:'nx-obtn',style:{width:48,height:48,minWidth:48,padding:0,flex:'none',fontSize:20}},'+'));
}


// The blocks over their weeks, as Plan shows them.
function Weeks({v,onPick}){
    const cur=useRef(null);
    useEffect(()=>{cur.current?.scrollIntoView?.({inline:'center',block:'nearest'});},[v.weekId]);
    return h('div',{className:'nx-ed-weeks',role:'radiogroup','aria-label':'Week'},v.blocks.map(b=>h('div',{key:b.id,className:'blk','data-on':b.from<=v.week&&v.week<=b.to?'':undefined},
        h('span',{className:'bl'},b.title),h('div',{className:'ws'},v.weeks.filter(w=>w.blockId===b.id).map(w=>h('button',{key:w.id,ref:w.id===v.weekId?cur:null,type:'button',role:'radio','aria-checked':w.id===v.weekId?'true':'false',
            'aria-label':'Week '+w.week+', '+b.title+(w.deload?', deload':'')+(w.next?', next':''),'data-done':w.status==='completed'?'':undefined,onClick:()=>onPick(w.id)},'W'+w.week))))));
}
// The week by muscle; a chip opens the lifts behind it, with their sets to change.
function WeekMuscles({v,onOpen}){
    const low=v.muscles.filter(m=>m.level==='low').length;
    return h('div',{className:'nx-ed-hits nx-ed-wk','data-week-muscles':''},h('div',{className:'ov'},'Weekly sets · tap to change',low>0&&h('span',null,low+' under range')),
        h('div',{className:'chips'},v.muscles.map(m=>h('button',{key:m.key,type:'button','data-week-muscle':m.key,'data-level':m.level,'aria-label':m.label+', '+m.text+' sets'+(m.range?', '+m.levelText.toLowerCase():''),onClick:()=>onOpen(m.key)},m.label,h('b',{className:'num'},m.text)))));
}
// What the day trains; a chip opens the lifts that add up to its number.
function Hits({hits}){
    const [open,setOpen]=useState(null),sel=hits.find(x=>x.muscle===open);
    if(!hits.length)return null;
    return h('div',{className:'nx-ed-hits','data-hits':''},h('div',{className:'ov'},'This day trains'),
        h('div',{className:'chips'},hits.map(x=>h('button',{key:x.muscle,type:'button','aria-expanded':open===x.muscle?'true':'false','data-strong':x.strong?'':undefined,'data-hit':x.muscle,
            onClick:()=>setOpen(open===x.muscle?null:x.muscle)},x.label,h('b',{className:'num'},x.sets)))),
        sel&&h('div',{className:'from'},sel.from.map((f,i)=>h('div',{key:f.exerciseId+i},h('span',null,f.name),h('span',{className:'num'},f.direct?f.sets+(f.sets===1?' set':' sets'):f.sets+' × '+f.credit+' = '+f.counts)))));
}
// Each lift: name and targets, what it trains and the last set, then its buttons.
function Rows({rows,busy,onOpen,onSwap,onProgression,onMore,onMove}){
    const [drag,setDrag]=useState(null),list=useRef(null),order=rows.map((_,i)=>i);
    if(drag&&drag.to!==drag.from){order.splice(drag.from,1);order.splice(drag.to,0,drag.from);}
    // Accessories trade places with the accessories next to them.
    const reach=i=>{let a=i,b=i;while(rows[a-1]?.can.move)a--;while(rows[b+1]?.can.move)b++;return [a,b];};
    const rowAt=y=>{const r=[...(list.current?.children??[])];for(let i=0;i<r.length;i++){const q=r[i].getBoundingClientRect();if(y<q.top+q.height/2)return i;}return r.length-1;};
    const move=e=>{if(!drag)return;const [a,b]=reach(drag.from),to=Math.min(b,Math.max(a,rowAt(e.clientY)));if(to!==drag.to)setDrag({...drag,to});};
    const end=()=>{if(!drag)return;const {from,to}=drag;setDrag(null);if(from!==to)onMove(rows[from],to);};
    const key=(i,e)=>{const to=e.key==='ArrowUp'?i-1:e.key==='ArrowDown'?i+1:-1,[a,b]=reach(i);if(to>=a&&to<=b){e.preventDefault();onMove(rows[i],to);}};
    return h('div',{ref:list,className:'nx-ed-rows',role:'list','aria-label':'Lifts','data-dragging':drag?'':undefined,onPointerMove:move,onPointerUp:end,onPointerCancel:()=>setDrag(null)},
        order.map(i=>{const r=rows[i],last=lastText(r.last),[a,b]=reach(i),drags=r.can.move&&a!==b;
            return h('div',{key:r.slotId,role:'listitem',className:'row','data-slot':r.slotId,'data-drag':drag?.from===i?'':undefined},
                h('button',{type:'button',className:'grip',disabled:!drags||busy,'aria-label':drags?'Move '+r.name+'. Drag, or use the arrow keys.':r.name+' keeps its place',onKeyDown:e=>key(i,e),style:{touchAction:'none'},
                    onPointerDown:e=>{e.preventDefault();e.currentTarget.setPointerCapture?.(e.pointerId);setDrag({from:i,to:i});}},drags?grip:h('span',{className:'num'},r.pair??r.n)),
                h('div',{className:'body'},
                    h('button',{type:'button',className:'top','aria-label':'Change '+r.name,onClick:()=>onOpen(r)},
                        h('span',{className:'l'},h('span',{className:'n'},r.name,r.mainLift&&h('i',null,'Main lift'),r.own&&h('i',null,'Yours'),r.banned&&h('i',{'data-banned':'',style:{background:'var(--ec)',color:'var(--oec)'}},'Banned'),r.notInGym&&h('i',{'data-not-in-gym':'',style:{background:'var(--ec)',color:'var(--oec)'}},'Not in your gym')),
                            h('span',{className:'m'},[r.muscle,r.kind].filter(Boolean).join(' · '),last&&h(Fragment,null,' · last ',h('b',null,last))),
                            r.once&&h('span',{className:'m','data-once':''},'Your next workout has ',h('b',null,r.once),' instead')),
                        h('span',{className:'r'},h('span',{className:'dose num'},r.sets+' × '+range(r.reps)),h('span',{className:'e num'},(r.effort??'RIR '+r.rir)+' · '+fmt(r.restSeconds)+(r.amplifier?' · '+r.amplifier:'')))),
                    h('div',{className:'acts'},
                        r.progression?h('button',{type:'button',className:'prog',disabled:busy,'data-progression':r.slotId,'aria-label':'Progression for '+r.name+': '+r.progression.label,onClick:()=>onProgression(r)},
                            h(Icon,{name:'trend',size:16}),(r.progression.chosenBy==='you'?'Set by you':'Auto')+' · '+r.progression.label):h('span',{className:'prog'},'Added by you'),
                        h('span',{style:{flex:1}}),
                        r.can.swap&&h('button',{type:'button',className:'ic',disabled:busy,'data-swap':r.slotId,'aria-label':'Swap '+r.name,onClick:()=>onSwap(r)},swapIcon),
                        h('button',{type:'button',className:'ic',disabled:busy,'data-more':r.slotId,'aria-label':'More for '+r.name,onClick:()=>onMore(r)},h(Icon,{name:'more',size:20})))));}));
}
function Equipment({e,onCompare}){
    const [open,setOpen]=useState(false);
    if(!e)return null;
    return h('div',{className:'nx-ed-eq'},h('button',{type:'button',className:'hd','aria-expanded':open?'true':'false',onClick:()=>setOpen(!open),'data-equipment':''},
            h('span',{className:'l'},h('b',null,'Equipment'),h('span',null,e.groups.map(g=>g.label).join(', '))),h('span',{style:{transform:open?'rotate(180deg)':'none',display:'flex'}},h(Icon,{name:'down'}))),
        open&&h('div',{className:'in'},e.groups.map(g=>h('div',{key:g.label},h('div',{className:'ov'},g.label),h('div',{className:'tags'},g.items.map(t=>h('span',{key:t},t))))),
            e.without.length>0&&h('div',null,h('div',{className:'ov'},'Left out of this plan'),h('div',{className:'tags','data-off':''},e.without.map(t=>h('span',{key:t},t)))),
            e.barbell&&h('div',{className:'line'},'Barbell lifts this day: '+e.barbell.today+' of '+e.barbell.most+' at most'),
            h(OutlineButton,{onClick:onCompare,'data-compare-gyms':''},'Check my gyms for this day')));
}

// Sets, reps, effort and rest of one lift, changed together and saved once.
function AppendBlockSheet({v,busy,onAdd,onClose}){
    const [phase,setPhase]=useState('hypertrophy_accumulation'),limit=Math.min(12,104-v.weeks.length);
    const [length,setLength]=useState(Math.min(4,limit)),weeks=phase==='recovery'?1:length;
    const phases=[['hypertrophy_accumulation','Hypertrophy'],['strength_accumulation','Strength'],['peak','Peak'],['recovery','Deload']];
    return h(Sheet,{title:v.blocks.length===1?'Turn program into a cycle':'Add a block',onClose:busy?()=>{}:onClose},
        h('p',{className:'nx-ed-small'},'Your existing weeks stay as saved. The new block starts in week '+(v.weeks.length+1)+' with your current split and time limits.'),
        h(Chips,{label:'Training phase',value:phase,onChange:id=>{if(!busy)setPhase(id);},
            options:phases.filter(([id])=>id!=='recovery'||!v.weeks.at(-1).deload).map(([value,label])=>({value,label}))}),
        h(Stepper,{label:'Weeks',value:weeks,lock:busy||phase==='recovery',onDn:weeks>1?()=>setLength(weeks-1):null,onUp:weeks<limit?()=>setLength(weeks+1):null}),
        h(Button,{kind:'filled',full:true,disabled:busy,onClick:()=>onAdd({phase,weeks})},busy?'Building block…':'Add to draft'));
}

function TargetsSheet({r,v,busy,onSave,onSwap,onProgression,onReset,onClose}){
    const t=r.can.targets,[to,setTo]=useState({sets:r.sets,reps:[...r.reps],rir:r.rir,rest:r.restSeconds}),[scope,setScope]=useState('block');
    const put=o=>setTo({...to,...o}),step=(k,d,[lo,hi])=>({onDn:to[k]-d>=lo?()=>put({[k]:to[k]-d}):null,onUp:to[k]+d<=hi?()=>put({[k]:to[k]+d}):null});
    const lock=!t||t.effortOnly,[lo,hi]=to.reps,[rl,rh]=t?.reps??r.reps,b=v.blocks.find(x=>x.from<=v.week&&v.week<=x.to);
    const changed=to.sets!==r.sets||range(to.reps)!==range(r.reps)||to.rir!==r.rir||to.rest!==r.restSeconds;
    return h(Sheet,{title:r.name,onClose},
        v.locked?h(Note,null,v.locked):r.own?h(Note,null,'You added this lift. Its reps, effort and rest follow the week. Change its sets under More, Add your own lift.'):!t&&!r.can.rest&&h(Note,null,r.mainLift?
            'The program sets this main lift\'s sets, reps and effort. Its progression can still be changed.':'This lift\'s targets are fixed for this week.'),
        t?.effortOnly&&h('p',{className:'nx-ed-small'},'In a peak only the effort can change, so you stay fresh for the test.'),
        (t||r.can.rest)&&h('div',null,
            h(Stepper,{name:'sets',label:'Sets',value:to.sets,was:r.sets,lock,...step('sets',1,t?.sets??[to.sets,to.sets])}),
            h(Stepper,{name:'lo',label:'Reps, low',value:lo,was:r.reps[0],lock,onDn:lo-1>=rl?()=>put({reps:[lo-1,hi]}):null,onUp:lo+1<=Math.min(hi,rh)?()=>put({reps:[lo+1,hi]}):null}),
            h(Stepper,{name:'hi',label:'Reps, high',value:hi,was:r.reps[1],lock,onDn:hi-1>=Math.max(lo,rl)?()=>put({reps:[lo,hi-1]}):null,onUp:hi+1<=rh?()=>put({reps:[lo,hi+1]}):null}),
            h(Stepper,{name:'rir',label:'Reps in reserve (RIR)',value:to.rir,was:r.rir,lock:!t,...step('rir',1,t?.rir??[to.rir,to.rir])}),
            h(Stepper,{name:'rest',label:'Rest',value:to.rest,was:r.restSeconds,show:fmt,lock:!r.can.rest,...step('rest',15,r.can.rest??[to.rest,to.rest])}),
            v.week<b.to&&h(Chips,{label:'Applies to',value:scope,onChange:setScope,options:[{value:'block',label:'Weeks '+v.week+'–'+b.to},{value:'week',label:'Week '+v.week+' only'}]}),
            v.week<b.to&&scope==='block'&&(to.sets!==r.sets||to.rir!==r.rir)&&h('p',{className:'nx-ed-small'},'Sets and RIR move by the same amount in each week, so the program still builds up.')),
        (t||r.can.rest)&&h(TermChips,{ids:['rir','rest','working_set']}),
        h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},r.can.swap&&h(OutlineButton,{onClick:onSwap},'Swap'),r.can.progression&&h(OutlineButton,{onClick:onProgression},'Progression'),
            r.can.reset&&h(OutlineButton,{disabled:busy,onClick:onReset,'data-auto':''},'Back to automatic')),
        (t||r.can.rest)&&h(Button,{kind:'filled',full:true,disabled:!changed||busy,'data-save':'',style:{flex:'none',minHeight:52},
            onClick:()=>onSave({scope,...(to.sets!==r.sets?{sets:to.sets}:{}),...(range(to.reps)!==range(r.reps)?{reps:to.reps}:{}),...(to.rir!==r.rir?{rir:to.rir}:{}),...(to.rest!==r.restSeconds?{restSeconds:to.rest}:{})})},
            busy?'Saving…':'Save'));
}
function SwapSheet({session,where,r,busy,onPick,onAnything,onClose}){
    const [o,setO]=useState(null),[q,setQ]=useState(''),[no,setNo]=useState({});
    const pick=async x=>{if(busy||no[x.exerciseId])return;const why=await onPick(x);if(why)setNo(n=>({...n,[x.exerciseId]:why}));};
    useEffect(()=>{let live=true;programSwapOptions(session,where).then(x=>{if(live)setO(x);});return ()=>{live=false;};},[]);
    const rows=useMemo(()=>(o?.options??[]).filter(x=>x.name.toLowerCase().includes(q.toLowerCase().trim())),[o,q]);
    return h(Sheet,{title:'Swap '+r.name,onClose},
        !o?h('p',{style:{color:'var(--osv)'}},'Finding lifts that fit…'):h(Fragment,null,
            o.why?h(Note,null,o.why):!o.options.length?h(Note,null,'No lift does the same job with your gym\'s equipment.'):h(Fragment,null,
                h('p',{className:'nx-ed-small'},o?.mainLift?'A main lift changes to another version of it, on this day for the rest of the program.':'Best match first. The new lift keeps your '+r.sets+' sets for the rest of this block.'),
                o.options.length>8&&h('input',{className:'nx-fld',type:'search',placeholder:'Search',value:q,onChange:e=>setQ(e.target.value),'aria-label':'Search lifts'}),
                h(Grp,{label:'Lifts that fit'},rows.map(x=>h(Li,{key:x.exerciseId,role:'button',tabIndex:0,'aria-disabled':busy?'true':undefined,'data-cand':x.exerciseId,style:{cursor:'pointer'},onClick:()=>void pick(x),
                    title:x.name,sub:no[x.exerciseId]?'Not here: '+no[x.exerciseId]:[x.muscle,x.kind,lastText(x.last)?'last '+lastText(x.last):'new to you'].filter(Boolean).join(' · ')})))),
            h(OutlineButton,{onClick:onAnything},'Use any other lift')));
}

// Haiden, Dec 28: "While editing, there should be a review before saving".
// Changes go to a draft (editor-draft.mjs) until Save: the page shows the
// draft, a bar counts its changes, and Review lists each change and what it
// does to each week's sets and days before anything is saved.
function ReviewSheet({draft,count,leaving,busy,onSave,onDiscard,onClose}){
    const [r,setR]=useState(null);
    useEffect(()=>{let live=true;draft.review().then(x=>{if(live)setR(x);});return ()=>{live=false;};},[count]);
    const signed=n=>(n>0?'+':'')+n;
    // One week: before → after. Weeks in a row: the change each week.
    const delta=(m,one)=>one?m.name+' '+m.before+' → '+m.after:m.name+' '+signed(m.change);
    const dayLine=(d,one)=>[d.removed.length?d.removed.join(', ')+' out':null,d.added.length?d.added.join(', ')+' in':null,d.reordered?'new order':null,
        d.setsChange?(one?d.setsBefore+' → '+d.setsAfter+' sets':signed(d.setsChange)+' sets'):null,
        d.minutesChange?(one?d.minutesBefore+' → '+d.minutesAfter+' min':signed(d.minutesChange)+' min'):null].filter(Boolean).join(' · ');
    return h(Sheet,{title:leaving?'Save your changes?':'Review changes',onClose},
        !r?h('p',{className:'nx-ed-small'},'Checking what the changes do…'):h(Fragment,null,
            h('p',{className:'nx-ed-small'},'Nothing is saved until you press Save.'),
            h(Overline,null,count===1?'1 change':count+' changes'),
            h(Grp,{label:'Changes'},r.changes.map((c,i)=>h(Li,{key:i,'data-review-change':'',title:c.label,
                sub:[c.weeks?.length?cap(weeksText(c.weeks)):null,c.kept?.length?(c.kept.length===1?'Week ':'Weeks ')+c.kept.map(x=>x.week).join(', ')+(c.kept.length===1?' stays':' stay')+' as planned: '+c.kept[0].why:null].filter(Boolean).join(' · ')||null}))),
            r.effect.length>0&&h(Overline,null,'What it does'),
            r.effect.slice(0,6).map(w=>{const one=w.weeks.length===1;return h(Grp,{key:w.weeks.join('-'),label:cap(weeksText(w.weeks))},[
                h(Li,{key:'w','data-review-week':w.weeks.join(','),title:cap(weeksText(w.weeks))+(w.underWay?' · the days not done yet':''),
                    sub:w.muscles.length?(one?'Weekly sets: ':'Weekly sets, each week: ')+w.muscles.map(m=>delta(m,one)).join(', '):'Weekly sets stay the same'}),
                ...w.days.map(d=>h(Li,{key:d.dayId,'data-review-day':d.dayId,title:d.title,sub:dayLine(d,one)}))]);}),
            r.effect.length>6&&h('p',{className:'nx-ed-small'},'Later weeks change too.'),
            h(Button,{kind:'filled',full:true,disabled:busy,'data-review-save':'',style:{flex:'none',minHeight:52},onClick:onSave},count===1?'Save change':'Save '+count+' changes'),
            h(OutlineButton,{disabled:busy,'data-review-keep':'',onClick:onClose},'Keep editing'),
            h(OutlineButton,{disabled:busy,'data-review-discard':'',onClick:onDiscard},leaving?'Discard and leave':'Discard changes')));
}
const keptText=k=>(k.length===1?'Week ':'Weeks ')+[...new Set(k.map(x=>x.week))].join(', ')+(k.length===1?' stays':' stay')+' as planned: '+k[0].why+'.';
const cap=t=>t?t.charAt(0).toUpperCase()+t.slice(1):t;

export function ProgramEditorScreen({session:host,screen,onBack,onRefresh,onRewrite:rewrite,onLift}){
    // Haiden, Dec 30 ("Hide it for now"): Change anything rewrites a program as
    // one hand-written week, so a generated program (its blocks, ramp, light
    // weeks and amplifiers) doesn't offer it. Any other lift is added as the
    // lifter's own beside the planned one, which can then be left out.
    const onRewrite=screen.view?.plan?.constructionRecipe?null:rewrite;
    const session=useMemo(()=>patient(host),[host]);
    const draft=useMemo(()=>createEditorDraft(session),[session]);
    const plan=screen.view?.plan;
    const [v,setV]=useState(null),[weekId,setWeekId]=useState(null),[dayId,setDayId]=useState(null),[sheet,setSheet]=useState(null),[busy,setBusy]=useState(false),[said,setSaid]=useState(null),[err,setErr]=useState(null);
    const [open,setOpen]=useState(false),[count,setCount]=useState(0),[rev,setRev]=useState(0);
    useEffect(()=>{let live=true;openPlanHelper();draft.start().then(()=>{if(live)setOpen(true);});return ()=>{live=false;draft.discard();};},[draft]);
    // The page reads the draft: the program as it will be once saved.
    const ds=useMemo(()=>{const c=open?draft.session():null;return c?patient(c):null;},[open,rev]);
    // Each lift says when it's banned or needs gear the gym doesn't have (Dec 27).
    useEffect(()=>{if(!ds)return;let live=true;programEditorOf(ds,{weekId}).then(async x=>flagEditorRows(ds,x,await bannedIdsOf(ds).catch(()=>[]))).then(x=>{if(live)setV(x);});return ()=>{live=false;};},[ds,weekId,screen.workspaceRevision,screen.selectedPlanId]);
    // A change made outside the draft (a progression) joins the copy.
    const seen=useRef(screen.workspaceRevision);
    useEffect(()=>{if(seen.current===screen.workspaceRevision||!open)return;seen.current=screen.workspaceRevision;
        draft.rebase().then(x=>{if(x.status==='editor_draft_conflict')setErr({why:x.failed+' no longer fits the program. Undo it or review your changes.'});if(x.status!=='editor_draft_unavailable')setRev(n=>n+1);});},[screen.workspaceRevision]);
    // The note sits over the lifts, so it comes into view when there is one.
    const note=useRef(null);useEffect(()=>{if(err)note.current?.scrollIntoView?.({block:'center'});},[err]);
    const day=v?.days?.find(d=>d.dayId===dayId)??v?.days?.find(d=>d.next)??v?.days?.[0];
    const back=()=>{if(count>0)setSheet({kind:'review',leaving:true});else onBack();};
    if(!plan||v?.status==='program_editor_unavailable')return h('div',{className:'nx-screen'},h(DetailBar,{title:'Edit program',onBack}),h(Scroll,null,h(Note,null,'Pick or build a program first.')));
    if(!v)return h('div',{className:'nx-screen'},h(DetailBar,{title:plan.preferences?.name??'Edit program',onBack}),h(Scroll,null,h('div',{className:'nx-wait'},[72,48,160,320].map(n=>h('i',{key:n,style:{height:n}})))));
    const at=r=>({weekId:v.weekId,dayId:day.dayId,slotId:r.slotId}),where={weekId:v.weekId,dayId:day.dayId};
    const free=!v.locked&&!busy;
    const act=(method,args)=>draft.apply(method,args);
    // One change: made in the draft, said with Undo, the page read again.
    const run=async (fn,stay=false)=>{if(busy)return null;setBusy(true);setErr(null);let r;try{r=await fn();}catch{r={status:'program_not_changed',why:'It wasn\'t changed. Try again.'};}
        setBusy(false);
        // A refused swap says so on its row, so another can be picked.
        if(stay&&r.status!=='program_changed')return r.why;
        setSheet(null);
        if(r.status!=='program_changed'){setErr({why:r.why});return null;}
        setCount(draft.count);setRev(n=>n+1);
        setSaid({text:r.label+(r.weeks?.length?' · '+weeksText(r.weeks):'')+' · not saved yet',undo:'draft'});
        if(r.kept?.length)setErr({kept:true,why:keptText(r.kept)});
        return null;};
    // A muscle's new sets: the sheet stays open on what they came to, and hears which lifts kept their sets.
    const runSets=async fn=>{if(busy)return null;setBusy(true);setErr(null);let r;try{r=await fn();}catch{r={status:'program_not_changed',refused:[],why:'It wasn\'t changed. Try again.'};}
        setBusy(false);
        if(r.status==='program_changed'){setCount(draft.count);setRev(n=>n+1);setSaid({text:r.label+(r.weeks?.length?' · '+weeksText(r.weeks):'')+' · not saved yet',undo:'draft'});
            if(r.kept?.length)setErr({kept:true,why:keptText(r.kept)});}
        else if(!r.refused?.length){setSheet(null);setErr({why:r.why});}
        return r.refused??null;};
    const undo=async id=>{setSaid(null);setErr(null);setBusy(true);
        if(id==='draft'){const r=await draft.undo();setBusy(false);setCount(draft.count);setRev(n=>n+1);setSaid({text:r.status==='plan_change_undone'?'Undone':'It can\'t be undone.'});return;}
        const s=await session.read(),r=await session.undoPlanSettings({workspaceRevision:s.workspaceRevision,accepted:true,operationId:id});setBusy(false);
        if(/undone|committed/.test(r?.status??''))setSaid({text:'Undone'});else setErr({why:'It can\'t be undone any more, because the program changed after it.'});await onRefresh?.();};
    const save=async leaving=>{setBusy(true);setErr(null);const r=await draft.save();setBusy(false);setSheet(null);
        if(r.status!=='program_changed'){setErr({why:r.why});setCount(draft.count);return;}
        seen.current=null;setSaid({text:r.label+' · saved',undo:r.operationId});await onRefresh?.();
        if(leaving){onBack();return;}
        await draft.start();setCount(0);setRev(n=>n+1);};
    const discard=async leaving=>{draft.discard();setSheet(null);setCount(0);setSaid({text:'Changes discarded'});if(leaving){onBack();return;}await draft.start();setRev(n=>n+1);};
    const r=sheet?.r,close=()=>setSheet(null),over=day.minutes!==null&&day.limitMinutes!==null&&day.minutes>day.limitMinutes;
    const item=(title,sub,go,data)=>h(Li,{key:title,role:'button',tabIndex:0,style:{cursor:'pointer'},title,sub,onClick:go,trail:h(Icon,{name:'chev'}),...data});
    return h('div',{className:'nx-screen','data-program-editor':''},
        h(DetailBar,{title:v.name,sub:'Block '+v.block+' · '+v.phase+' · week '+v.weekInBlock+' of '+v.blockWeeks,onBack:back}),
        h(Scroll,null,
            v.weeks.length>1&&h(Weeks,{v,onPick:id=>{setWeekId(id);setErr(null);}}),
            v.muscles?.length>0&&h(WeekMuscles,{v,onOpen:key=>{setErr(null);setSheet({kind:'muscle',key});}}),
            h(Segmented,{label:'Day',value:day.dayId,onChange:setDayId,options:v.days.map(d=>({value:d.dayId,label:d.label}))}),
            v.locked&&h(Note,null,v.locked),
            v.underWay&&h('p',{className:'nx-ed-small'},'Week '+v.underWay+' is under way. Its days still to come take the changes you make here.'),
            err&&h('div',{ref:note},h(Note,{tone:err.kept?undefined:'ec',actions:[h(OutlineButton,{key:'x',onClick:()=>setErr(null)},'OK')]},err.why)),
            h('div',{className:'nx-ed-sum','data-day-sum':'','data-over':over?'':undefined},h('b',null,day.rows.length),day.rows.length===1?' lift':' lifts',h('b',null,day.sets),day.sets===1?' set':' sets',
                day.minutes!==null&&h(Fragment,null,h('b',null,day.minutes),day.limitMinutes?' of '+day.limitMinutes+' min':' min')),
            h(Hits,{key:v.weekId+day.dayId,hits:day.hits}),
            h(Rows,{rows:day.rows,busy:!free,onOpen:x=>setSheet({kind:'targets',r:x}),onSwap:x=>setSheet({kind:'swap',r:x}),onProgression:x=>setSheet({kind:'progression',r:x}),onMore:x=>setSheet({kind:'more',r:x}),
                onMove:(x,to)=>void run(()=>act('moveProgramLift',{...at(x),to}))}),
            h(Button,{kind:'tonal',full:true,disabled:v.workoutOpen||busy,onClick:()=>setSheet({kind:'own'}),'data-own-lifts':'',style:{flex:'none',minHeight:52}},'Add a lift to '+day.label),
            h(Equipment,{e:day.equipment,onCompare:()=>setSheet({kind:'gyms'})}),
            h(Overline,null,'More changes'),
            h(Grp,{label:'More changes'},[
                item('Pair two lifts','Alternate their sets to save time',()=>{if(free)setSheet({kind:'pair'});},{'data-pair':''}),
                v.canAppend&&item(v.blocks.length===1?'Turn program into a cycle':'Add a block','Keep existing weeks and build the next block',()=>{if(!busy)setSheet({kind:'append'});},{'data-append-block':''}),
                v.moves&&item('Move or remove lifts','Changes that keep this block\'s volume',()=>{if(free)setSheet({kind:'topo'});},{'data-topo':''}),
                onRewrite&&item('Change anything','Any lift, day or order, saved as a new version',onRewrite,{'data-rewrite':''})].filter(Boolean))),
        sheet?.kind==='append'&&h(AppendBlockSheet,{v,busy,onClose:close,onAdd:q=>void run(()=>act('appendProgramBlock',q))}),
        sheet?.kind==='targets'&&h(TargetsSheet,{key:r.slotId,r,v,busy,onClose:close,onSave:q=>void run(()=>act('setProgramTargets',{...at(r),...q})),onSwap:()=>setSheet({kind:'swap',r}),
            onProgression:()=>setSheet({kind:'progression',r}),onReset:()=>void run(()=>act('resetProgramTargets',at(r)))}),
        sheet?.kind==='swap'&&h(SwapSheet,{session:ds,where:at(r),r,busy,onClose:close,onAnything:onRewrite??(()=>setSheet({kind:'own',replacing:r.name})),onPick:x=>run(()=>act('swapProgramLift',{...at(r),exerciseId:x.exerciseId}),true)}),
        sheet?.kind==='progression'&&h(ProgressionSheet,{session,screen,dayId:day.dayId,exerciseId:r.exerciseId,current:r.progression.method,inWorkout:!!screen.view?.activeWorkout,onClose:close,onApplied:()=>void onRefresh?.(),toast:t=>setSaid({text:t})}),
        sheet?.kind==='more'&&h(Sheet,{title:r.name,onClose:close},h(Grp,{label:'Options'},[
            !r.own&&item('Sets, reps, effort and rest',r.sets+' × '+range(r.reps)+' · RIR '+r.rir+' · '+fmt(r.restSeconds),()=>setSheet({kind:'targets',r})),
            r.can.swap&&item('Swap for another lift',null,()=>setSheet({kind:'swap',r})),
            r.progression&&item('Progression',r.progression.label,()=>setSheet({kind:'progression',r})),
            !r.own&&!v.locked&&item('Pair with another lift',null,()=>setSheet({kind:'pair',first:r.slotId})),
            onLift&&item('History, charts and records',null,()=>onLift(r.exerciseId)),
            !r.banned&&item('Ban '+r.name,'Swaps it out of this program where it can, and leaves it out of new ones',()=>void run(async()=>{
                const x=await act('banLift',{exerciseId:r.exerciseId,swap:true});
                if(x.status!=='lift_banned')return {status:'program_not_changed',why:r.name+' couldn\'t be banned.'};
                const to=[...new Set((x.swapped??[]).map(q=>q.to))];
                return {status:'program_changed',label:r.name+' banned'+(to.length?' · swapped for '+to.join(' and '):''),kept:x.kept};
            }),{'data-ban':''}),
            r.own?item('Remove','You added this lift yourself',()=>void run(async()=>{const x=await act('saveOwnLift',{action:'remove',slotId:r.slotId});return x.status==='own_lift_saved'?{status:'program_changed',label:r.name+' removed'}:{status:'program_not_changed',why:r.name+' wasn\'t removed. Try again.'};}),{'data-own-remove':r.slotId}):
                v.moves?item('Move to another day or remove',null,()=>setSheet({kind:'topo'})):onRewrite&&item('Move to another day or remove','In Change anything, saved as a new version',onRewrite)].filter(Boolean))),
        sheet?.kind==='muscle'&&v.muscles.some(m=>m.key===sheet.key)&&h(MuscleSheet,{key:v.weekId+sheet.key,act,v,muscle:v.muscles.find(m=>m.key===sheet.key),busy,onClose:close,onRun:runSets,
            onPick:key=>setSheet({kind:'muscle',key}),onAdd:(d,m)=>setSheet({kind:'own',day:d,muscle:{key:m.key,label:m.label}})}),
        sheet?.kind==='own'&&h(OwnLiftSheet,{session:ds,act,screen,dayId:(sheet.day??day).dayId,dayName:(sheet.day??day).label,muscle:sheet.muscle??null,replacing:sheet.replacing??null,canMove:!!v.moves,onClose:close,onSaved:label=>{setSheet(null);setCount(draft.count);setRev(n=>n+1);setSaid({text:label+' · not saved yet',undo:'draft'});}}),
        sheet?.kind==='topo'&&h(TopologySheet,{session:ds,act,weekId:v.weekId,busy,onClose:close,onAnything:onRewrite,onRun:f=>void run(f)}),
        sheet?.kind==='gyms'&&h(GymCompareSheet,{session:ds,screen,plan,weekId:v.weekId,dayId:day.dayId,dayName:day.label,onClose:close}),
        sheet?.kind==='pair'&&h(PairSheet,{session:ds,act,where,v,first:sheet.first,busy,onClose:close,onRun:f=>void run(f)}),
        count>0&&!sheet&&h('div',{className:'nx-ed-review','data-review-bar':''},h('span',null,count===1?'1 change not saved':count+' changes not saved'),
            h(Button,{kind:'filled',disabled:busy,'data-review-open':'',onClick:()=>setSheet({kind:'review'})},'Review')),
        sheet?.kind==='review'&&h(ReviewSheet,{draft,count,leaving:!!sheet.leaving,busy,onClose:close,onSave:()=>void save(!!sheet.leaving),onDiscard:()=>void discard(!!sheet.leaving)}),
        said&&h(Snackbar,{text:said.text,onClose:()=>setSaid(null),...(said.undo?{action:'Undo',onAction:()=>void undo(said.undo)}:{})}));
}
