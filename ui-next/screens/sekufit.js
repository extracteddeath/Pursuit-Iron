import {createElement as h,useState,useEffect,useRef} from 'react';
import {Scroll,DetailBar,Note,Button,OutlineButton,Overline,Segmented} from '../kit.js';
import {title,mains,catalog,nextSet,peakTargets,prescription,priorities,emphasis,available,restDays} from '../../rewrite-engine/sekufit.mjs';

const name=id=>catalog.get(id).name;
const input=(label,key,value,required=false,step='any')=>h('label',{key,style:{display:'grid',gap:6}},label,
    h('input',{className:'nx-fld',name:key,type:'number',min:0,step,required,defaultValue:value??'',inputMode:step===1?'numeric':'decimal'}));
const check=(text,key,value='yes')=>h('label',{key:key+value,style:{display:'flex',gap:12,alignItems:'center',minHeight:46}},
    h('input',{type:'checkbox',name:key,value}),text);
const form=(send,fn,...content)=>h('form',{style:{display:'grid',gap:12},onSubmit:e=>{
    e.preventDefault();void send(fn(new FormData(e.currentTarget),e.nativeEvent.submitter?.value));
}},...content);
const submit=text=>h(Button,{kind:'filled',full:true,type:'submit'},text);
const button=(text,action)=>h(OutlineButton,{type:'button',onClick:action},text);
const range=(a,b)=>a===b||b==null?a:a+'–'+b;
const methods={double:'Double progression',dynamic:'Dynamic double',wave:'Strength wave',peak:'Peak',hold:'Static maintenance',
    single:'Overwarm single',backoff:'Back-off',primer:'Primer',speed:'Speed',test:'Test'};
const number=(f,k)=>f.get(k)?Number(f.get(k)):null;
const values=(f,keys)=>Object.fromEntries(keys.filter(k=>f.get(k)).map(k=>[k,Number(f.get(k))]));
function Weights({recent,max={}}){
    return h('div',{style:{display:'grid',gap:12}},
        h(Overline,null,'Starting weights · optional'),
        h('div',null,'Enter any known one-rep maxes. Leave the rest blank to use recent lifts or estimate from completed sets as you train.'),
        mains.map(id=>h('div',{key:id},input(name(id),id,max[id]),
            recent[id]&&h('small',null,'Recent lift · '+recent[id].source))));
}
function Setup({send,recent}){
    return form(send,(f,choice)=>({type:'create',config:{unit:f.get('unit'),step:+f.get('step'),max:choice==='auto'?{}:values(f,mains),
        alternate:Object.fromEntries(f.getAll('alternate').map(x=>[x,true]))}}),
        h(Note,{title:'18 weeks · 5 days per week'},'Weeks 1–10 build size, with deloads in weeks 5 and 10. Weeks 11–15 build strength. Weeks 16–18 taper into testing. Your current program stays saved. Open this cycle from Programs → Yours.'),
        h('label',null,'Load unit ',h('select',{name:'unit'},h('option',null,'lb'),h('option',null,'kg'))),
        input('Smallest load increase','step',2.5,true),
        h(Weights,{recent}),
        h('details',null,h('summary',null,'Exercise options for weeks 1–10'),
            check('Incline cable fly instead of pec deck','alternate','fly'),check('Romanian deadlift instead of deadlift','alternate','rdl'),
            check('Rope instead of straight-bar pushdown','alternate','rope'),check('Standing calf raise on Legs','alternate','standing')),
        submit('Save SekuFit Advanced'),
        h(OutlineButton,{type:'submit',value:'auto'},'Skip maxes · estimate as I train'));
}
function Day({cycle:s,send,today}){
    const {week:w,day:d}=s;
    const [choices,setChoices]=useState({recovered:[],single:[],extra:[],fatigue:false});
    const {label,out,phase}=prescription(w,d,{...choices,alternate:s.config.alternate});
    const speed=w>=16&&w<=17&&d===4,test=w===18&&d===1;
    const rows=out.filter(r=>r.n===1&&r.mode!=='single');
    const remain=test?2-restDays(s,today):0;
    const used=s.history.filter(h=>h.week===17).reduce((n,h)=>n+h.logs.length,0);
    const remaining=6-(used-4*d)-choices.extra.length;
    const option=(text,key,id)=>{
        const checked=choices[key].includes(id);
        return h('label',{key:key+id,style:{display:'flex',gap:12,alignItems:'center',minHeight:48}},
            h('input',{type:'checkbox',name:key,value:id,checked,disabled:choices.fatigue||key==='extra'&&!checked&&remaining<=0,
                onChange:()=>setChoices(c=>({...c,[key]:c[key].includes(id)?c[key].filter(x=>x!==id):[...c[key],id]}))}),text);
    };
    const restOnly=speed&&used>16;
    return form(send,()=>({type:'start',...choices}),
        h(Note,{title:phase+' · '+label},restOnly?'Rest day · weekly taper limit reached':out.length+' scheduled sets'),
        !restOnly&&out.filter(r=>r.n===1).map(r=>h('div',{key:r.mode+r.id},(r.pair?'SS-'+r.pair+' · ':'')+name(r.id)+' · '+
            (r.mode==='single'?'Overwarm single':r.sets+' × '+range(r.lo,r.hi))+(r.amp?' · '+(r.amp==='drop'?'Final drop set':'Final lengthened partials'):''))),
        emphasis(w)&&priorities(d).map(id=>option('Recovered for one more set of '+name(id),'recovered',id)),
        [14,15].includes(w)&&rows.filter(r=>r.mode==='wave').map(r=>option('Optional single · '+name(r.id),'single',r.id)),
        w===17&&!speed&&available(w,d).slice(1).map(([id])=>option('Second light set · '+name(id),'extra',id)),
        w===17&&!speed&&h('div',null,remaining===0?'All 22 sets allocated for this week.':'Adding sets replaces the optional speed day to keep the week at 22 sets or fewer.'),
        speed?button('Take a full rest day',()=>send({type:'rest'})):w<16&&h('label',{style:{display:'flex',gap:12,alignItems:'center',minHeight:48}},
            h('input',{type:'checkbox',name:'fatigue',checked:choices.fatigue,
                onChange:e=>setChoices({fatigue:e.target.checked,recovered:[],single:[],extra:[]})}),'Fatigued · hold increases and skip optional work'),
        speed&&!restOnly&&h('div',null,'Rest if you feel joint or general fatigue.'),
        w===18&&h(Note,null,'Take 2–3 full rest days between the primer and your test.'),
        remain>0?h('div',null,'Test available after '+remain+' more full rest day(s).',button('Check date',()=>send({type:'read'}))):restOnly?null:submit('Start workout'));
}
function Timer({until}){
    const [now,tick]=useState(Date.now);
    useEffect(()=>{if(!until||until<=Date.now())return;
        const t=setInterval(()=>{tick(Date.now());if(Date.now()>=until)clearInterval(t);},1000);
        return ()=>clearInterval(t);},[until]);
    return until>now?h('strong',null,'Rest · '+Math.ceil((until-now)/1000)+' s'):null;
}
function Workout({cycle:s,send}){
    const r=nextSet(s),a=s.active,unit=s.config.unit;
    const undo=a.logs.length>0&&button('Undo last set',()=>send({type:'undo'}));
    if(!r)return h('div',null,h(Note,{title:a.label},'All sets recorded'),button('Finish workout',()=>send({type:'finish'})),undo);
    const {mode,amp}=r;
    return form(send,f=>({type:'log',load:number(f,'load'),reps:number(f,'reps'),rir:number(f,'rir'),speed:f.has('speed'),
        step:number(f,'step'),extension:{load:number(f,'drop'),reps:number(f,'more'),skip:f.has('skip')}}),
        h(Timer,{until:a.restUntil}),
        h(Note,{title:(r.pair?'SS-'+r.pair+' · ':'')+name(r.id)},'Set '+r.n+' of '+r.sets+' · '+methods[mode]+' · '+(a.logs.length+1)+'/'+a.out.length),
        h('strong',null,range(r.lo,r.hi)+' reps'+(r.rir.length?' · RIR '+range(...r.rir)+(r.rir[0]===5?'+':''):'')+
            (r.pct?' · '+r.pct+'% '+(mode==='backoff'?'of today’s main lift':'1RM'):'')+(r.rest?' · Rest '+r.rest+' s':' · Alternate immediately')),
        r.note&&h('div',null,r.note),
        input('Load ('+unit+')','load',r.load,true),input('Reps completed','reps',null,true,1),input('Actual RIR','rir',null,true),
        mode==='wave'&&check('Bar speed held','speed'),
        ['dynamic','double','wave'].includes(mode)&&h('details',null,h('summary',null,'Load increase for this lift'),input('Smallest increment','step',s.config.steps[r.id]??s.config.step)),
        amp&&h(Note,{title:amp==='drop'?'Final drop set':'Final lengthened partials'},
            amp==='drop'&&input('Reduced load','drop'),input('Additional reps','more',null,false,1),check('Skip extension','skip')),
        submit('Log set'),['single','test'].includes(mode)&&button('Skip attempt',()=>send({type:'log',skip:true})),undo);
}
function Peak({cycle:s,send,missing,workoutCount,train}){
    const tests=s.history.find(x=>x.week===18&&x.day===1)??(s.week===18&&s.day===1?s.active:null);
    const {unit,max}=s.config;
    return h('div',null,
        !tests&&(!s.active||s.week<=10)&&s.week<=18&&form(send,f=>({type:'maxes',max:values(f,mains)}),
            h(Weights,{recent:s.priorMax??{},max}),
            submit('Update percentage targets'),
            button(Object.keys(max).length?'Continue training':'Skip maxes · estimate as I train',train)),
        h(Note,{title:'Peak loads · '+unit},
            'Manual maxes take priority. Automatic estimates use completed sets of 1–10 reps for the exact lift, or regular workouts from the last 42 days. Regular workouts on this profile · '+workoutCount+'.'),
        mains.map(id=>{
            const t=peakTargets(s,id);
            return h(Note,{key:id,title:name(id)},t?h('div',null,
                h('div',null,t.source+' · '+(t.estimated?'Estimated 1RM ':t.source==='Manual max'?'':'Single ')+t.value+' '+unit),
                h('div',null,'Week 16 · '+t.week16+' '+unit+'   /   Week 17 · '+t.week17+' '+unit),
                h('div',null,'Primer · '+t.primer+' '+unit+'   /   Test · '+[t.opener,t.second,t.third].join(' → ')+' '+unit)):
                missing[id]??'No qualifying set before this session. Enter a max between workouts.');
        }),
        (tests||s.week>18)&&h(Note,{title:'Peak · PR tracker'},mains.map(id=>{
            const results=tests?.logs.filter(l=>l.id===id)??[];
            const best=Math.max(0,...results.filter(l=>l.reps===1).map(l=>l.load));
            return h('p',{key:id},name(id)+' · '+(best?best+' '+unit+(best>max[id]?' · New PR':''):'No successful attempt'),
                h('br'),results.map(l=>l.skip?'Skipped':l.load+' '+unit+(l.reps?' ✓':' missed')).join(' · '));
        })),
        h('p',null,'Week 16 · 90% doubles or triples. Week 17 · 95% openers. Week 18 · Primer, 2–3 full days off, then test.'));
}
function History({cycle:s,selected}){
    return h('details',{open:selected?true:undefined},h('summary',null,'SekuFit history · '+s.history.filter(x=>x.logs.length).length),
        s.history.filter(x=>!selected||selected===x.week+'-'+x.day).reverse().map(x=>h('details',{key:x.week+'-'+x.day,open:selected?true:undefined},h('summary',null,x.date+' · '+x.label),
            x.logs.map((l,i)=>h('p',{key:i},name(l.id)+' · '+(l.skip?'Skipped':l.load+' '+s.config.unit+' × '+l.reps+' · RIR '+l.rir)+
                (l.extension?' · '+l.amp+' '+(l.extension.skip?'skipped':l.extension.load+' × '+l.extension.reps):''))))));
}
export function SekuFitScreen({session,onBack,history,initialTab}){
    const [tab,setTab]=useState(initialTab==='peak'?'peak':'train');
    const [view,setView]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),lock=useRef(false);
    async function send(action){
        if(lock.current)return;
        lock.current=true;setBusy(true);setError('');
        try{
            const request={...action,revision:view?.revision};
            let r=await session.cycleCommand(request);
            for(let i=0;i<20&&r?.reason==='TRAINING_COMMAND_PENDING';i++){
                await new Promise(resolve=>setTimeout(resolve,100));r=await session.cycleCommand(request);
            }
            if(r.status==='cycle_ready'){
                setView(r);
                if(r.cycle?.week>18)setTab('peak');
                else if(request.type==='maxes')setTab('peak');
            }else setError(r.reason||'Could not save.');
        }catch{setError('Could not confirm the save. Reload to check your last set.');}
        finally{lock.current=false;setBusy(false);}
    }
    useEffect(()=>{void send({type:'read'});},[]);
    useEffect(()=>{
        if(view?.cycle?.week!==18||view.cycle.day!==1||view.cycle.active)return;
        const refresh=()=>{if(!document.hidden)void send({type:'read'});};
        document.addEventListener('visibilitychange',refresh);
        return ()=>document.removeEventListener('visibilitychange',refresh);
    },[view]);
    const s=view?.cycle;
    // On short screens a drop set or keyboard may leave the next lift above the viewport.
    const root=useRef(null);
    useEffect(()=>{
        const scroller=root.current?.querySelector('.nx-scroll');
        if(scroller)scroller.scrollTop=0;
    },[view?.revision,error,tab]);
    return h('div',{ref:root,className:'nx-screen','data-sekufit':''},
        h(DetailBar,{title,sub:s?s.week>18?'Cycle complete':'Week '+s.week+' · Day '+(s.day+1):'Template',onBack}),
        h(Scroll,null,error&&h(Note,{tone:'ec',title:'Check this step'},error,button('Reload',()=>send({type:'read'}))),
            history?null:view?.locked?h(Note,null,'Finish your current workout before training here.'):view&&h('fieldset',{disabled:busy,style:{border:0,minWidth:0,padding:0,margin:0}},
                s&&s.week<=18&&h(Segmented,{label:'Cycle',options:[{label:'Train',value:'train'},{label:'Peak',value:'peak'}],value:tab,onChange:setTab}),
                !s?h(Setup,{send,recent:view.recent}):h('div',{hidden:tab!=='train'},s.week<=18&&h(s.active?Workout:Day,{key:s.active?[s.week,s.day,s.active.logs.length].join('-'):view.revision,cycle:s,send,today:view.today})),
                s&&tab==='peak'&&h(Peak,{cycle:s,send,missing:view.missing,workoutCount:view.workoutCount,train:()=>setTab('train')})),
            s&&h(History,{cycle:s,selected:history})));
}
