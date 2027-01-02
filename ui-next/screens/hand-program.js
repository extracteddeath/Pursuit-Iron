// Build a program by hand, or change anything in the one you have.
// The draft lives in models/hand-draft.mjs; the shared engine
// (rewrite-engine/hand-program.mjs) says what is wrong in words, times each
// day and saves it as an ordinary program, the same as on Android.
//   params.edit: start from the active program and save a new version of it.
import {createElement as h,Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {DetailBar,Scroll,Overline,Note,Chips,Segmented,Button,OutlineButton,Sheet,Footer,Li,Grp} from '../kit.js';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {guidance} from '../../rewrite-engine/hand-guidance.mjs';
import {rankExercises} from '../../rewrite-engine/discovery-trends.mjs';
import {HAND_GOALS,HAND_LIMITS,handCopyOnly,handDraftFromPlan,handLiftDefaults,handMethods,handRepLimits,handSupersetAllowed,reviewHandProgram,saveHandProgram} from '../../rewrite-engine/hand-program.mjs';
import {addDay,addLift,clearHandDraft,copyDay,emptyHandDraft,handDraftStarted,keepHandDraft,moveDay,moveLift,readHandDraft,removeDay,removeLift,setLift} from '../models/hand-draft.mjs';
import {fitsGear,readDefaultGear} from '../models/gym-fit.mjs';
import {displayName} from '../../rewrite-engine/catalog-contract.mjs';
import {primaryRegions} from '../../rewrite-engine/exercise-groups.mjs';
import {LABEL as MUSCLE_LABEL} from '../../rewrite-engine/muscle-parts.mjs';

const byId=new Map(EXERCISES.map(e=>[e.id,e])),L=HAND_LIMITS;
const nameOf=id=>displayName(byId.get(id))??id;
const range=([a,b])=>a===b?String(a):a+'–'+b;
const fmtRest=s=>s<60?s+' s':Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const HOW={double:'Add a rep each time. At the top of the range, add weight.',dynamic:'Like double progression, but each set moves up on its own.',
    linear:'Add weight whenever every set is done.',ladder:'Add reps from workout to workout.'};
const PARTS=[['All',null],['Chest',['chest']],['Back',['lats','upper_back','traps','lower_back']],['Shoulders',['front_delts','side_delts','rear_delts']],
    ['Arms',['biceps','triceps','forearms','brachialis']],['Legs',['quads','hamstrings','glutes','calves','adductors','abductors','tibialis']],['Core',['abs','obliques','serratus']]];
const trains=(e,keys)=>!keys||primaryRegions(e).some(m=>keys.includes(m));
const small={fontSize:13,color:'var(--osv)',padding:'0 4px'};
const grip=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'currentColor','aria-hidden':'true'},
    [[9,6],[15,6],[9,12],[15,12],[9,18],[15,18]].map(([x,y])=>h('circle',{key:x+'-'+y,cx:x,cy:y,r:1.8})));

function Stepper({label,value,show=String,min,max,by=1,onChange,name}){
    const b=(sign,t)=>{const to=value+sign*by,off=to<min||to>max;
        return h('button',{type:'button','aria-label':t+' '+label,disabled:off,onClick:()=>onChange(to),className:'nx-obtn',style:{width:48,height:48,minWidth:48,padding:0,flex:'none',fontSize:20,opacity:off?.35:1}},sign<0?'−':'+');};
    return h('div',{style:{display:'flex',alignItems:'center',gap:8,minHeight:48},'data-step':name},
        h('span',{style:{flex:1,fontSize:15}},label),b(-1,'Less'),h('span',{className:'num',style:{minWidth:56,textAlign:'center',fontSize:17,fontWeight:700}},show(value)),b(1,'More'));
}
function Toggle({label,sub,on,onChange,name}){
    return h('button',{type:'button',role:'switch','aria-checked':on?'true':'false',onClick:()=>onChange(!on),'data-toggle':name,
        style:{display:'flex',alignItems:'center',gap:12,minHeight:52,width:'100%',textAlign:'left',color:'var(--os)'}},
        h('span',{style:{flex:1}},h('span',{style:{display:'block',fontSize:15}},label),sub&&h('span',{style:{display:'block',fontSize:12,color:'var(--osv)'}},sub)),
        h('span',{'aria-hidden':true,style:{width:48,height:28,borderRadius:999,flex:'none',padding:3,background:on?'var(--p)':'var(--schh)',transition:'background .15s'}},
            h('span',{style:{display:'block',width:22,height:22,borderRadius:999,background:on?'var(--op)':'var(--osv)',transform:on?'translateX(20px)':'none',transition:'transform .15s'}})));
}

// Search the whole library; tapping adds, and the sheet stays open for the next one.
function Picker({title,gear,one,used,onPick,onClose}){
    const [q,setQ]=useState(''),[part,setPart]=useState('All'),[mine,setMine]=useState(true),[more,setMore]=useState(40);
    const found=useMemo(()=>rankExercises(EXERCISES,q),[q]),keys=PARTS.find(p=>p[0]===part)[1];
    const inPart=found.filter(e=>trains(e,keys)),fit=mine&&gear?inPart.filter(e=>fitsGear(e.id,gear)):inPart,hidden=inPart.length-fit.length;
    useEffect(()=>setMore(40),[q,part,mine]);
    return h(Sheet,{title,onClose},
        h('input',{className:'nx-fld',type:'search',placeholder:'Search exercises',value:q,onChange:e=>setQ(e.target.value),'aria-label':'Search exercises','data-hand-search':''}),
        h('div',{style:{overflowX:'auto',flex:'none'}},h(Chips,{label:'Muscle',value:part,onChange:setPart,options:PARTS.map(([p])=>({value:p,label:p}))})),
        gear&&h(Toggle,{name:'mine',label:'Only what my gym has',on:mine,onChange:setMine}),
        h('div',{className:'nx-grp',role:'list','aria-label':'Exercises',style:{flex:'none'}},fit.slice(0,more).map(e=>{const has=used.has(e.id);
            return h(Li,{key:e.id,role:'button',tabIndex:0,'data-hand-pick':e.id,'aria-disabled':has?'true':undefined,onClick:()=>{if(!has)onPick(e.id);},style:{cursor:'pointer',opacity:has?.55:1},
                title:e.name,sub:primaryRegions(e).map(m=>MUSCLE_LABEL[m].toLowerCase()).join(', '),
                trail:has?'✓ added':one?'':'+'});})),
        // A search never hides a match without saying so.
        (!fit.length||q.trim()&&hidden>0)&&h(Note,null,[!fit.length&&'No exercise matches.',hidden>0&&(hidden===1?'1 match needs':hidden+' matches need')+' equipment your gym doesn\'t have. Turn off “Only what my gym has” to see '+(hidden===1?'it.':'them.')].filter(Boolean).join(' ')),
        fit.length>more&&h(OutlineButton,{onClick:()=>setMore(more+60)},'Show more'),
        !one&&h(Button,{kind:'filled',full:true,onClick:onClose,style:{position:'sticky',bottom:0,flex:'none',minHeight:52}},'Done'));
}

function LiftSheet({lift,next,after,problems,onPut,onReplace,onRemove,onClose}){
    const [lo,hi]=lift.reps,[min,max]=handRepLimits(lift.exerciseId),methods=handMethods(lift.exerciseId);
    return h(Sheet,{title:nameOf(lift.exerciseId),onClose},
        problems.map((p,i)=>h(Note,{key:i,tone:'ec'},p.text)),
        h(Stepper,{name:'sets',label:'Sets',value:lift.sets,min:1,max:L.sets,onChange:sets=>onPut({sets})}),
        h(Stepper,{name:'lo',label:'Reps, low',value:lo,min,max,onChange:v=>onPut({reps:[v,Math.max(v,hi)]})}),
        h(Stepper,{name:'hi',label:'Reps, high',value:hi,min,max,onChange:v=>onPut({reps:[Math.min(v,lo),v]})}),
        h(Stepper,{name:'rir',label:'Reps in reserve (RIR)',value:lift.rir,min:0,max:L.rir,onChange:rir=>onPut({rir})}),
        h(Stepper,{name:'rest',label:'Rest',value:lift.rest,show:fmtRest,min:0,max:L.rest,by:15,onChange:rest=>onPut({rest})}),
        methods.length>1&&h(Fragment,null,h(Overline,null,'How it progresses'),
            h(Chips,{label:'How it progresses',value:lift.method,onChange:method=>onPut({method}),options:methods.map(([value,label])=>({value,label}))})),
        h('div',{style:small},HOW[lift.method]),
        next&&!after&&(lift.withNext||handSupersetAllowed(lift,next))&&h(Toggle,{name:'superset',label:'Superset with '+nameOf(next.exerciseId),sub:'Alternate their sets',on:!!lift.withNext,onChange:withNext=>onPut({withNext})}),
        h('div',{style:{display:'flex',gap:8}},h(OutlineButton,{onClick:onReplace,'data-hand-replace':''},'Swap'),h(OutlineButton,{onClick:onRemove,'data-hand-remove':''},'Remove'),
            h(Button,{kind:'filled',full:true,onClick:onClose},'Done')));
}

// The day's lifts: tap one to change it, drag its handle to move it.
function Lifts({lifts,bad,onOpen,onMove}){
    const [drag,setDrag]=useState(null),list=useRef(null),order=lifts.map((_,i)=>i);
    if(drag&&drag.to!==drag.from){order.splice(drag.from,1);order.splice(drag.to,0,drag.from);}
    const rowAt=y=>{const rows=[...(list.current?.children??[])];for(let i=0;i<rows.length;i++){const r=rows[i].getBoundingClientRect();if(y<r.top+r.height/2)return i;}return rows.length-1;};
    const move=e=>{if(!drag)return;const to=Math.max(0,rowAt(e.clientY));if(to!==drag.to)setDrag({...drag,to});};
    const end=()=>{if(!drag)return;const {from,to}=drag;setDrag(null);if(from!==to)onMove(from,to);};
    const key=(i,e)=>{const to=e.key==='ArrowUp'?i-1:e.key==='ArrowDown'?i+1:-1;if(to>=0&&to<lifts.length){e.preventDefault();onMove(i,to);}};
    return h('div',{ref:list,className:'nx-lineup',role:'list','aria-label':'Exercises','data-dragging':drag?'':undefined,onPointerMove:move,onPointerUp:end,onPointerCancel:end},
        order.map((i,at)=>{const l=lifts[i],paired=l.withNext?'Superset with the next':lifts[i-1]?.withNext?'Superset with the one above':'';
            return h('div',{key:l.exerciseId+':'+i,role:'listitem',className:'row','data-drag':drag?.from===i?'':undefined,style:{background:'var(--scl)'}},
                h('button',{type:'button',className:'go','data-hand-lift':l.exerciseId,onClick:()=>onOpen(i)},h('span',{className:'i mono'},at+1),
                    h('span',{className:'b'},h('span',{className:'n'},nameOf(l.exerciseId)),
                        h('span',{className:'s',style:bad.has(i)?{color:'var(--e)'}:undefined},bad.has(i)?'Needs a change':l.sets+' × '+range(l.reps)+' · RIR '+l.rir+' · '+fmtRest(l.rest)+(paired?' · '+paired:'')))),
                h('button',{type:'button',className:'grip','aria-label':'Move '+nameOf(l.exerciseId)+'. Drag, or use the arrow keys.',onKeyDown:e=>key(i,e),style:{touchAction:'none'},
                    onPointerDown:e=>{e.preventDefault();e.currentTarget.setPointerCapture?.(e.pointerId);setDrag({from:i,to:i});}},grip));}));
}

export function HandProgramScreen({session,screen,params={},onBack,onSaved}){
    const plan=screen?.view?.plan,edit=!!params.edit&&!!plan,copyOnly=edit&&handCopyOnly(plan);
    const from=()=>{const kept=readHandDraft();
        // An unfinished draft comes back, unless it belongs to something else.
        if(handDraftStarted(kept)&&(edit?kept.replaces===plan.id:!kept.replaces))return {draft:kept,resumed:true};
        const d=edit?handDraftFromPlan(plan):emptyHandDraft();return {draft:d??emptyHandDraft(),resumed:false};};
    const [first]=useState(from),[draft,setDraft]=useState(first.draft),[resumed,setResumed]=useState(first.resumed);
    const [at,setAt]=useState(0),[sheet,setSheet]=useState(null),[gym,setGym]=useState(null),[busy,setBusy]=useState(false),[tried,setTried]=useState(false),[failed,setFailed]=useState([]);
    useEffect(()=>{let live=true;readDefaultGear(session,screen).then(g=>{if(live)setGym(g);}).catch(()=>{});return ()=>{live=false;};},[]);
    const put=next=>{setDraft(next);keepHandDraft(next);setFailed([]);};
    const i=Math.min(at,draft.days.length-1),day=draft.days[i],review=useMemo(()=>reviewHandProgram(draft),[draft]);
    const here=review.problems.filter(p=>p.day===i&&p.lift!=null),bad=new Set(here.map(p=>p.lift)),sums=review.days[i];
    const sets=review.days.reduce((n,d)=>n+d.sets,0),label=(d,k)=>d.label?.trim()||'Day '+(k+1);
    const shown=tried?[...review.problems,...failed]:failed,active=!!screen?.view?.activeWorkout;
    const save=async()=>{
        setTried(true);if(!review.ready){const p=review.problems.find(p=>p.day!=null);if(p)setAt(p.day);document.querySelector('.nx-scroll')?.scrollTo({top:0,behavior:'smooth'});return;}
        setBusy(true);setFailed([]);
        try{
            const r=await saveHandProgram(session,draft,gym?.gym?.equipment??[]);
            if(r.status==='hand_program_saved'){clearHandDraft();await onSaved(draft.name.trim(),r);return;}
            setFailed(r.problems??[{text:'The program wasn\'t saved. Try again.'}]);document.querySelector('.nx-scroll')?.scrollTo({top:0,behavior:'smooth'});
        }catch{setFailed([{text:'The program wasn\'t saved. Your draft is still here; try again.'}]);}
        finally{setBusy(false);}
    };
    const startOver=()=>{clearHandDraft();const d=edit?handDraftFromPlan(plan):null;setDraft(d??emptyHandDraft());setAt(0);setResumed(false);setTried(false);setSheet(null);};
    const guide=useMemo(()=>draft.guided?guidance(draft,i,id=>fitsGear(id,gym?.gear),review):null,[draft,i,gym,review]);
    const add=id=>put(addLift(draft,i,guide?guide.choose(id):handLiftDefaults(id,draft.goal))),open=sheet?.kind==='lift'?day.lifts[sheet.j]:null;
    return h('div',{className:'nx-screen','data-hand-program':edit?'edit':'new'},
        h(DetailBar,{title:edit?'Change anything':'Build by hand',sub:draft.days.length+(draft.days.length===1?' day':' days')+' · '+sets+' sets a week',onBack}),
        h(Scroll,null,
            shown.length>0&&h(Note,{tone:'ec',title:review.ready?'Not saved':'Before you can save'},shown.map((p,k)=>h('div',{key:k},p.text))),
            resumed&&h(Note,{title:'Picked up where you left off',actions:[h(OutlineButton,{key:'k',onClick:()=>setResumed(false)},'Keep going'),h(OutlineButton,{key:'s',onClick:startOver,'data-hand-restart':''},'Start over')]}),
            edit&&h(Note,null,copyOnly?'This creates a separate program that repeats one week. Your original blocks and workouts stay in the library.':'Saving makes a new version that starts at week 1, with every week the same. Your last weights carry over, and the old version moves to Archived.',
                draft.simplified?' Percentages and top sets become plain sets and reps.':'',draft.leftOut?.length?' '+draft.leftOut.length+' of your own exercises can\'t be written here and are left out.':''),
            h('input',{className:'nx-fld',placeholder:'Program name',value:draft.name,maxLength:L.name,onChange:e=>put({...draft,name:e.target.value}),'aria-label':'Program name','data-hand-name':''}),
            h(Segmented,{label:'Goal',value:draft.goal,onChange:goal=>put({...draft,goal}),options:HAND_GOALS.map(([value,label])=>({value,label:value==='both'?'Both':label}))}),
            h('div',null,h(Stepper,{name:'weeks',label:'Weeks',value:draft.weeks,min:1,max:L.weeks,onChange:weeks=>put({...draft,weeks})}),
                h(Toggle,{name:'deload',label:'Deload week at the end',sub:'Fewer sets, lighter',on:draft.deload,onChange:deload=>put({...draft,deload})})),
            h(Toggle,{name:'guided',label:'Guide my exercise choices',sub:'Choose sets, reps and progression for new lifts only.',
                on:!!guide,onChange:guided=>put({...draft,guided})}),
            guide&&h(Segmented,{label:'Training experience',value:draft.experience??'intermediate',onChange:experience=>put({...draft,experience}),
                options:['novice','intermediate','advanced'].map(value=>({value,label:value[0].toUpperCase()+value.slice(1)}))}),
            sets>0&&h('details',{'data-hand-volume':''},
                h('summary',{style:{cursor:'pointer',padding:12}},'Weekly muscle balance'),
                h('p',{style:small},'Direct sets count the main muscle. Assistance shows partial credit from other exercises.'),
                h(Grp,{label:'Weekly muscle balance'},(guide?.bands??review.muscles).map(m=>h(Li,{key:m.id,title:m.name+(m.range?' · '+Math.ceil(m.range.min)+'–'+Math.floor(m.range.max)+' sets':'')+(m.excess?' · above range':m.gap>0?' · low direct work':''),
                    sub:m.days===1?'1 direct day':m.days+' direct days',trail:m.direct+' direct · '+m.assisted+' assisted'})))),
            h(Overline,null,'Days'),
            h('div',{style:{display:'flex',gap:8,alignItems:'center',overflowX:'auto'}},h(Chips,{label:'Day',value:i,onChange:setAt,options:draft.days.map((d,k)=>({value:k,label:label(d,k)+(tried&&review.problems.some(p=>p.day===k)?' !':'')}))}),
                draft.days.length<L.days&&h(OutlineButton,{onClick:()=>{put(addDay(draft));setAt(draft.days.length);},'data-hand-add-day':'',style:{flex:'none'}},'+ Day')),
            h('div',{style:{display:'flex',gap:8}},
                h('input',{className:'nx-fld',value:day.label,maxLength:L.label,placeholder:'Day '+(i+1),onChange:e=>put({...draft,days:draft.days.map((d,k)=>k===i?{...d,label:e.target.value}:d)}),'aria-label':'Day name','data-hand-day-name':''}),
                h(OutlineButton,{onClick:()=>setSheet({kind:'day'}),'aria-label':'Day options','data-hand-day':'',style:{flex:'none'}},'•••')),
            day.lifts.length>0&&h('div',{style:small,'data-hand-sum':''},day.lifts.length+(day.lifts.length===1?' exercise · ':' exercises · ')+sums.sets+' sets · about '+sums.minutes+' min'),
            guide&&guide.suggestions.length>0&&h(Note,{title:'Suggestions for '+label(day,i)},
                h('p',null,'Based on weekly direct sets. Tap to add one, then edit any target.'),
                guide.suggestions.map(({muscle:m,row:r})=>h(OutlineButton,{key:r.exerciseId,type:'button',style:{height:'auto',minHeight:48,whiteSpace:'normal'},
                    onClick:()=>add(r.exerciseId)},m.name+' · '+m.direct+' direct · + '+nameOf(r.exerciseId)+' · '+r.sets+' × '+range(r.reps)+' · '+handMethods(r.exerciseId).find(x=>x[0]===r.method)[1]))),
            h(Lifts,{lifts:day.lifts,bad,onOpen:j=>setSheet({kind:'lift',j}),onMove:(a,b)=>put(moveLift(draft,i,a,b))}),
            day.lifts.length<L.lifts&&h(Button,{kind:'tonal',full:true,onClick:()=>setSheet({kind:'add'}),'data-hand-add':'',style:{flex:'none',minHeight:52}},'Add exercises')),
        h(Footer,null,h(Button,{kind:'filled',full:true,disabled:busy||active,onClick:()=>void save(),'data-hand-save':''},active?'Finish your workout to save':busy?'Saving…':copyOnly?'Save separate copy':edit?'Save new version':'Save program')),
        sheet?.kind==='add'&&h(Picker,{title:'Add to '+label(day,i),gear:gym?.gear,used:new Set(day.lifts.map(l=>l.exerciseId)),onPick:add,onClose:()=>setSheet(null)}),
        sheet?.kind==='swap'&&h(Picker,{title:'Swap '+nameOf(day.lifts[sheet.j].exerciseId),gear:gym?.gear,one:true,used:new Set(day.lifts.map(l=>l.exerciseId)),onClose:()=>setSheet(null),
            onPick:id=>{const old=day.lifts[sheet.j],d=handLiftDefaults(id,draft.goal),[min,max]=handRepLimits(id);
                put(setLift(draft,i,sheet.j,{exerciseId:id,reps:old.reps[0]>=min&&old.reps[1]<=max?old.reps:d.reps,method:handMethods(id).some(([m])=>m===old.method)?old.method:d.method}));setSheet({kind:'lift',j:sheet.j});}}),
        open&&h(LiftSheet,{lift:open,next:day.lifts[sheet.j+1],after:!!day.lifts[sheet.j-1]?.withNext,problems:here.filter(p=>p.lift===sheet.j),onPut:o=>put(setLift(draft,i,sheet.j,o)),
            onReplace:()=>setSheet({kind:'swap',j:sheet.j}),onRemove:()=>{setSheet(null);put(removeLift(draft,i,sheet.j));},onClose:()=>setSheet(null)}),
        sheet?.kind==='day'&&h(Sheet,{title:label(day,i),onClose:()=>setSheet(null)},h(Grp,{label:'Day options'},[
            draft.days.length<L.days&&['Copy this day',()=>{put(copyDay(draft,i));setAt(i+1);}],
            i>0&&['Move earlier',()=>{put(moveDay(draft,i,i-1));setAt(i-1);}],
            i<draft.days.length-1&&['Move later',()=>{put(moveDay(draft,i,i+1));setAt(i+1);}],
            ['Delete this day',()=>{put(removeDay(draft,i));setAt(Math.max(0,i-1));}]].filter(Boolean).map(([t,go])=>h(Li,{key:t,role:'button',tabIndex:0,style:{cursor:'pointer'},onClick:()=>{setSheet(null);go();},title:t})))));
}
