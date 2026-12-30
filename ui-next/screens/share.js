// Share and import — prototype ImportProgram, hand-ported.
// Share: exportProgramShare for the active program (this week or the whole
// cycle) → copy, system share sheet, or download as a .txt file. Codes carry
// structure only, never history or loads.
// Import: paste or open a code → choose where you'll train and the limits →
// reviewProgramShare (a review, nothing saved) → a preview built from the
// reviewed plan → "Add program" (second tap) → acceptPlanSettings.
// Codes are long (a week is ~10 KB, a cycle ~90 KB), so we never show the code
// itself; we show its kind and size.
import {plainReason} from '../models/plain-reason.mjs';
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,Chips,Segmented,Button,OutlineButton} from '../kit.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';

const words=plainReason;
// Reads and reviews retry while another command is pending or the view is a revision behind.
async function fresh(session,fn){let r=null;for(let i=0;i<40;i++){const s=await session.read();
    if(s?.reason==='TRAINING_COMMAND_PENDING'){await new Promise(x=>setTimeout(x,150));continue;}
    r=await fn(s);if(r?.reason==='TRAINING_COMMAND_PENDING'||/STALE/.test(String(r?.reason??''))){await new Promise(x=>setTimeout(x,150));continue;}return r;}return r;}
const kindOf=c=>/^PI2-/i.test(c)?'legacy':/^PI3-/.test(c)?'week':/^PI[45]-/.test(c)?'cycle':null;
const WHY={UNSUPPORTED_SHARE_CODE:'That isn\'t a Pursuit Iron program code.',INACTIVE_SHARE_VIEW_REQUIRED:'Finish your workout first.',
    SHARED_PERCENTAGE_REVIEW_REQUIRED:'This program uses percentage-of-max loading, which can\'t be imported here yet.',
    LEGACY_SHARE_MAPPING_REVIEW_REQUIRED:'This is a code from the old app. Importing old codes isn\'t available here yet.'};

export function ShareScreen({session,screen,params,onBack,onImported}){
    const [mode,setMode]=useState(params?.mode==='share'?'share':'import');
    return mode==='share'?h(ShareOut,{session,screen,onBack,toImport:()=>setMode('import')}):h(ImportIn,{session,screen,code0:params?.code??'',onBack,onImported});
}

function ShareOut({session,screen,onBack}){
    const plan=screen.view?.plan,[kind,setKind]=useState('cycle'),[res,setRes]=useState(null),[msg,setMsg]=useState('');
    const week=plan?.weeks.find(w=>w.status==='planned')??plan?.weeks[0];
    const make=async()=>{setMsg('');setRes(null);
        const r=await fresh(session,s=>session.exportProgramShare({workspaceRevision:s.workspaceRevision,kind,title:(plan.preferences?.name??'Program').slice(0,100),...(kind==='week'?{weekId:week.id}:{})}));
        if(!['program_share_ready','program_cycle_share_ready'].includes(r?.status)){setMsg('No code: '+(WHY[r?.reason]??words(r?.reason??r?.status)));return;}setRes(r.code);};
    useEffect(()=>{void make();},[kind]);
    const name=plan?.preferences?.name??'Program',file=(name.replace(/[^A-Za-z0-9 _.-]/g,'').trim()||'program')+(kind==='week'?' week':'')+'.txt';
    const copy=async()=>{try{await navigator.clipboard.writeText(res);setMsg('Code copied. Paste it to whoever you\'re sharing with.');}catch{setMsg('Couldn\'t copy. Use Download instead.');}};
    const shareText=async()=>{try{await navigator.share({title:name,text:res});}catch(e){if(e?.name!=='AbortError')setMsg('Sharing isn\'t available here. Use Copy or Download.');}};
    const download=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([res],{type:'text/plain'}));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
    if(!plan)return h('div',{className:'nx-screen'},h(DetailBar,{title:'Share',onBack}),h(Scroll,null,h(Note,null,'Pick a program first.')));
    return h('div',{className:'nx-screen'},h(DetailBar,{title:'Share '+name,sub:'Codes carry structure only, never history',onBack}),
        h(Scroll,null,
            h(Segmented,{label:'What to share',value:kind,onChange:setKind,options:[{value:'week',label:'Week '+(week?.absoluteWeek??1)},{value:'cycle',label:'Whole program'}]}),
            h(Note,{title:res?(kind==='week'?'Week code ready':'Program code ready'):'Making the code…'},
                'Split, days, exercises, sets, rep ranges and progression. No loads, no history, no notes.'+(res?' · '+Math.ceil(res.length/1024)+' KB':'')),
            msg&&h(Note,{tone:/^No code|Couldn|isn't/.test(msg)?'ec':undefined},msg),
            h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},
                h(Button,{kind:'filled',disabled:!res,onClick:()=>void copy(),'data-copy':''},'Copy code'),
                typeof navigator!=='undefined'&&navigator.share&&h(OutlineButton,{disabled:!res,onClick:()=>void shareText()},'Share as text'),
                h(OutlineButton,{disabled:!res,onClick:download,'data-dl':''},'Download')),
            h('div',{style:{fontSize:12,color:'var(--osv)'}},'Anyone with the code can import a copy. Their loads come from their own history.')));
}

function ImportIn({session,screen,code0,onBack,onImported}){
    const [code,setCode]=useState(code0),[gyms,setGyms]=useState([]),[gym,setGym]=useState(null);
    const [mins,setMins]=useState(75),[weeks,setWeeks]=useState(4),[warm,setWarm]=useState(true),[ss,setSs]=useState(true),[bw,setBw]=useState(true);
    const [rv,setRv]=useState(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
    // Percentage-of-max programs need the importer's explicit yes; never assumed.
    const [pctAsk,setPctAsk]=useState(false),[pct,setPct]=useState(false),[missing,setMissing]=useState(null);
    useEffect(()=>{(async()=>{for(let i=0;i<40;i++){const s=await session.read();if(s?.reason==='TRAINING_COMMAND_PENDING'){await new Promise(x=>setTimeout(x,150));continue;}
        const r=await session.readGymDashboard({workspaceRevision:s.workspaceRevision});if(/STALE|PENDING/.test(String(r?.reason??''))){await new Promise(x=>setTimeout(x,150));continue;}
        const gs=r?.status==='gym_registry_ready'?r.registry.gyms.filter(g=>g.active):[];setGyms(gs);setGym(gs.find(g=>g.id===r.registry.defaultGymId)?.id??gs[0]?.id??null);break;}})();},[]);
    const c=code.trim(),kind=kindOf(c),ok=!!kind&&c.length>40;
    const reset=()=>{setRv(null);setMsg('');setMissing(null);};
    const open=e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>2e6){setMsg('That file is too large to be a program code.');return;}
        const rd=new FileReader();rd.onload=()=>{setCode(String(rd.result).trim());reset();};rd.readAsText(f);};
    const g=gyms.find(x=>x.id===gym);
    const review=async()=>{
        setBusy(true);reset();
        try{
            if(kind==='legacy'){setMsg(WHY.LEGACY_SHARE_MAPPING_REVIEW_REQUIRED);return;}
            if(!g){setMsg('Set up a gym first, so the import only uses equipment you have.');return;}
            const r=await fresh(session,s=>session.reviewProgramShare({workspaceRevision:s.workspaceRevision,code:c,repeatWeeks:weeks,equipment:[...new Set(g.equipment)],
                allowBodyweight:bw,allowSupersets:ss,includeWarmups:warm,maximumSessionSeconds:mins*60,...(pct?{allowPercentageProtocols:true}:{}),legacyMapping:null}));
            if(r?.status!=='operation_review'){
                if(r?.reason==='SHARED_EXERCISE_UNAVAILABLE')setMissing(r.unavailableExercises??[{exerciseId:String(r.detail),occurrences:[]}]);
                else if(r?.reason==='EXPLICIT_RECIPIENT_PERCENTAGE_CONSENT_REQUIRED'&&!pct)setPctAsk(true);
                else setMsg(WHY[r?.reason]??('Can\'t import: '+words(r?.reason??r?.status)+'.'));
                return;}
            setRv(r);
        }finally{setBusy(false);}
    };
    const add=async()=>{setBusy(true);const a=await session.acceptPlanSettings({accepted:true,fingerprint:rv.approvalFingerprint});setBusy(false);
        if(a?.status==='transaction_committed'){onImported?.();return;}setMsg('Not added: '+words(a?.reason??a?.status)+'. Review again.');setRv(null);};
    const p=rv?.proposal?.plan,w0=p?.weeks?.[0];
    const ex=new Set(p?.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId)))??[]);
    const mins0=w0?.audit?.days?.map(d=>Math.round(d.seconds/60))??[];
    return h('div',{className:'nx-screen'},h(DetailBar,{title:'Import a program',sub:'Paste a code someone shared with you',onBack}),
        h(Scroll,null,
            !rv&&h(Fragment,null,
                h('textarea',{'aria-label':'Program code',value:code,rows:4,spellCheck:false,placeholder:'Paste a code (starts with PI3-, PI4- or PI5-)',
                    onChange:e=>{setCode(e.target.value);reset();},'data-code':'',
                    style:{width:'100%',boxSizing:'border-box',borderRadius:16,border:'1px solid var(--ol)',background:'var(--scl)',color:'var(--os)',padding:12,fontFamily:'inherit',fontSize:14,resize:'vertical',wordBreak:'break-all'}}),
                h('div',{style:{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}},
                    h('label',{className:'nx-obtn',style:{cursor:'pointer',display:'inline-flex',alignItems:'center',height:40,padding:'0 16px',borderRadius:999,boxShadow:'inset 0 0 0 1px var(--ol)',fontWeight:700,fontSize:14}},
                        'Open file',h('input',{type:'file',accept:'.txt,text/plain',onChange:open,style:{display:'none'}})),
                    c&&h('span',{style:{fontSize:13,color:kind?'var(--osv)':'var(--err)'}},kind==='week'?'One week · '+Math.ceil(c.length/1024)+' KB':kind==='cycle'?'Whole program · '+Math.ceil(c.length/1024)+' KB':
                        kind==='legacy'?'Old app code':c.length>8?'Not a program code':'')),
                h(Overline,null,'Train at'),
                gyms.length?h(Chips,{label:'Gym',value:gym,onChange:v=>{setGym(v);reset();},options:gyms.map(x=>({value:x.id,label:(x.label??'Gym')+' · '+(x.equipment?.length??0)+' items'}))}):
                    h('div',{style:{fontSize:13,color:'var(--osv)'}},'No gyms yet. Set one up in Gyms so only exercises you can do are used.'),
                h(Overline,null,'Longest session'),
                h(Chips,{label:'Longest session',value:mins,onChange:v=>{setMins(v);reset();},options:[45,60,75,90,120].map(m=>({value:m,label:m+' min'}))}),
                kind==='week'&&h(Fragment,null,h(Overline,null,'Repeat this week for'),
                    h(Chips,{label:'Weeks',value:weeks,onChange:v=>{setWeeks(v);reset();},options:[2,4,6,8].map(n=>({value:n,label:n+' weeks'}))})),
                h(Overline,null,'Allow'),
                h(Chips,{label:'Allow',multi:true,value:[warm&&'warm',ss&&'ss',bw&&'bw'].filter(Boolean),onChange:v=>{setWarm(v.includes('warm'));setSs(v.includes('ss'));setBw(v.includes('bw'));reset();},
                    options:[{value:'warm',label:'Warm-up sets'},{value:'ss',label:'Supersets'},{value:'bw',label:'Bodyweight exercises'}]}),
                missing&&h(Note,{tone:'ec',title:missing.length+(missing.length===1?' exercise needs':' exercises need')+' equipment '+(g?.label??'this gym')+' doesn\'t have'},
                    missing.map(m=>h('div',{key:m.exerciseId},exerciseName(screen,m.exerciseId)+(m.occurrences?.length?' · '+m.occurrences.length+(m.occurrences.length===1?' time':' times')+
                        ' (day '+[...new Set(m.occurrences.map(o=>o.day))].join(', ')+')':''))),
                    h('div',{style:{marginTop:4}},'Nothing is swapped without you. Pick a gym that has them'+(!bw?', or allow bodyweight exercises':'')+'.')),
                pctAsk&&h(Note,{title:'This program uses percentage-of-max loading'},
                    'Its heavy work is written as % of a max. Your maxes come from your own history or a test you do. None are imported from the person who shared it.',
                    h('label',{style:{display:'flex',gap:8,alignItems:'center',marginTop:8}},h('input',{type:'checkbox',checked:pct,onChange:e=>{setPct(e.target.checked);setRv(null);},'data-pct':''}),'Use percentage-of-max loading')),
                msg&&h(Note,{tone:'ec'},msg),
                h(Button,{kind:'filled',full:true,disabled:!ok||busy||(pctAsk&&!pct),onClick:()=>void review(),'data-preview':''},busy?'Checking…':'Preview')),
            rv&&p&&h(Fragment,null,
                h(Note,{title:p.preferences?.name??p.name??'Shared program'},
                    [p.weeks.length+' weeks',(w0?.sessions.length??0)+' days a week',ex.size+' exercises',mins0.length?'~'+Math.min(...mins0)+'–'+Math.max(...mins0)+' min':null].filter(Boolean).join(' · ')),
                h(Grp,{label:'Week 1'},(w0?.sessions??[]).map((s,i)=>h(Li,{key:s.dayId,title:'Day '+(i+1)+(s.label??(sessionTitle(s)!=='Training session'?sessionTitle(s):'')?' · '+(s.label??sessionTitle(s)):''),
                    sub:s.exercises.map(e=>exerciseName(screen,e.exerciseId)+' '+e.sets+'×'+(Array.isArray(e.prescription?.reps)?e.prescription.reps.join('–'):e.prescription?.reps??'')).join(' · ')}))),
                h('div',{style:{fontSize:12,color:'var(--osv)'}},'Loads come from your history, or from your first sets for new lifts. Nothing is guessed. It becomes your active program; the current one stays in Programs with its history.'),
                msg&&h(Note,{tone:'ec'},msg),
                h('div',{style:{display:'flex',gap:8}},h(OutlineButton,{onClick:reset},'Change options'),
                    h(Button,{kind:'filled',full:true,disabled:busy,onClick:()=>void add(),'data-add':''},busy?'Adding…':'Add program')))));
}
