// Workout preparation — board WorkoutPrep (prototype WorkoutPrep.dc.html),
// markup and sizes copied. States: Review, Starting loads (calibrate),
// Shortened, Not feasible, Loading.
// Protocol: session.reviewStart(form) → exact review → session.acceptStart().
// Every form change re-requests the review, so what is shown is always what
// the engine would issue. Nothing starts until the athlete taps Start.
// Not shown yet: "Where" (gym choice) and "Custom" length — the engine
// offers one active gym. Custom length: any whole number of minutes, 10–150.
import {createElement as h,Fragment,useEffect,useRef,useState} from 'react';
import {DetailBar,Scroll,Overline,Chips,Grp,Li,Note,OutlineButton,Footer,Button,Bar,Sheet} from '../kit.js';
import {BasisPanel,stockFromRange} from './basis.js';
import {exerciseName} from '../models/today.mjs';
import {CONFLICT,day as pkDay} from './peak.js';
import {resolveLoadInventory} from '../../rewrite-engine/load-inventory.mjs';
import {requiresManualPrescriptionReview} from '../../rewrite-engine/manual-prescription-issuance.mjs';
import {prepModel,calibrationSlots,calibrationRequest,calibrationRefusal,TIME_CHOICES,customMinutes} from '../models/prep.mjs';

// Refusals that mean a percentage basis (training max etc.) still needs review.
const BASIS_REASONS=['PERCENTAGE_LOAD_REVIEW_REQUIRED','REGISTERED_TRAINING_MAX_REQUIRED'];

export function PrepScreen({session,screen,initialMinutes=null,onBack,onStarted,onRefresh}){
    const [need,setNeed]=useState([]);
    const slots=calibrationSlots(screen,need);
    const [loads,setLoads]=useState({}),[choice,setChoice]=useState(initialMinutes),[customRaw,setCustomRaw]=useState('');
    const custom=choice==='custom',minutes=custom?customMinutes(customRaw):choice;
    const setMinutes=v=>setChoice(v);
    const customBad=custom&&customRaw.trim()!==''&&minutes===null;
    const [review,setReview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(null);
    const ticket=useRef(0);
    const calibrations=calibrationRequest(slots,loads);
    // Lifts whose approved basis uses weights you confirmed (no registered gym
    // stock): the engine needs that list again for each workout, as a
    // workout-local selection. Never stored: the athlete confirms it each time.
    const logical=(screen.view?.nextSession?.session?.exercises??[]).flatMap(e=>{
        const b=(screen.view?.plan?.trainingMaxBases??[]).find(x=>x.identity?.slotId===e.slotId&&String(x.identity?.gymId).startsWith('unconfigured-training-v1'));
        return b?[{slotId:e.slotId,exerciseId:e.exerciseId,identity:b.identity,unit:b.unit}]:[];});
    const [stockRaw,setStockRaw]=useState({});
    // Lifts bound to gym equipment whose loads are confirmed per workout
    // (deferred stock, e.g. a machine that came over from the original app
    // without its weights). The engine names them one at a time
    // (GYM_BINDING_REVIEW_REQUIRED · gym_binding_deferred); each needs the
    // weights available today, and a unit when the stock has none. Nothing
    // is saved to the gym.
    const [deferred,setDeferred]=useState({});
    const deferredList=Object.values(deferred).filter(d=>(screen.view?.nextSession?.session?.exercises??[]).some(e=>e.slotId===d.slotId));
    const stockRows=[...logical.map(l=>({...l,unitFixed:true})),...deferredList.filter(d=>!logical.some(l=>l.slotId===d.slotId))
        .map(d=>({slotId:d.slotId,exerciseId:d.exerciseId,identity:d.identity,unit:d.unit??stockRaw[d.slotId]?.unit??null,unitFixed:d.unit!=null,equipmentLabel:d.equipmentLabel,deferred:true}))];
    // Swap for today (session-only substitution): one exercise, this workout only.
    const [sub,setSub]=useState(null),[swapFor,setSwapFor]=useState(null),[subMsg,setSubMsg]=useState('');
    const subArgs=sub?{substitutionChoice:{slotId:sub.slotId,exerciseId:sub.exerciseId}}:{};
    // Same-workout percentage calibration: today's lifts (1–2) whose training max is found in this workout.
    const [disc,setDisc]=useState([]),[seq,setSeq]=useState(false),[basisN,setBasisN]=useState(0),[waveOk,setWaveOk]=useState(false),[readyOk,setReadyOk]=useState(false);
    // Injury return: after a resolved "lighter" report, the next exposure needs a load the athlete picks.
    const [irInfo,setIrInfo]=useState({}),[irLoads,setIrLoads]=useState({}),[irOk,setIrOk]=useState(false),[pkOk,setPkOk]=useState(false);
    // Last time: the heaviest performed working set per exercise (same slot first) from recent history.
    const [last,setLast]=useState(null);
    useEffect(()=>{let live=true;(async()=>{
        let h0=null;
        for(let i=0;i<40&&live;i++){const cur=await session.read();
            h0=cur?.workspaceRevision!=null?await session.readHistory({workspaceRevision:cur.workspaceRevision,limit:50}):null;
            if(h0?.status==='training_history_ready')break;await new Promise(r=>setTimeout(r,200));}
        if(!live||!h0?.workouts)return;
        const bySlot={},byEx={};
        for(const w of h0.workouts){for(const r of w.rows){if(r.kind!=='working'||r.status!=='performed'||r.actual?.load==null)continue;
            const v={load:r.actual.load,reps:r.actual.reps,unit:r.actual.unit,at:w.finishedAt??w.completedAt};
            for(const [m,key] of [[bySlot,r.identity.slotId],[byEx,r.identity.exerciseId]]){const o=m[key];
                if(!o||o.wid===w.workoutId&&(v.load>o.load||v.load===o.load&&v.reps>o.reps))m[key]={...v,wid:w.workoutId};}}}
        setLast({bySlot,byEx});})();return ()=>{live=false;};},[screen.workspaceRevision]);
    // Lifts whose sets you set yourself in the original app (a saved manual
    // prescription): the engine starts them only from exact targets for every
    // set. Each set takes the saved reps and effort; you confirm one weight
    // for the lift, filled from your last workout of it when there is one.
    const manualEx=(screen.view?.nextSession?.session?.exercises??[]).filter(e=>requiresManualPrescriptionReview(e.prescription));
    const [manualLoads,setManualLoads]=useState({}),[manualFrom,setManualFrom]=useState({});
    useEffect(()=>{
        if(!manualEx.length||!last)return;
        const add={},why={};
        for(const e of manualEx){
            if((manualLoads[e.slotId]??'')!==''||manualFrom[e.slotId]||e.prescription.loadingMode==='bodyweight')continue;
            const unit=e.unit??screen.preferredUnit??'lb',l=last?.bySlot?.[e.slotId]??last?.byEx?.[e.exerciseId];
            if(l&&l.unit===unit){add[e.slotId]=String(l.load);why[e.slotId]='last time';}
        }
        if(Object.keys(add).length){setManualLoads(x=>({...add,...x}));setManualFrom(x=>({...x,...why}));}
    },[last,manualEx.map(e=>e.slotId).join()]);
    const manualTargets=manualEx.some(e=>e.prescription.loadingMode!=='bodyweight'&&!(Number(manualLoads[e.slotId])>=0&&(manualLoads[e.slotId]??'')!==''))?null:
        manualEx.map(e=>{const p=e.prescription,band=p.legacyEffortProfile?.ranges??null;
            return {slotId:e.slotId,targets:Array.from({length:e.sets},(_,i)=>({position:i+1,load:p.loadingMode==='bodyweight'?0:Number(manualLoads[e.slotId]),
                reps:p.reps[0],rir:(band?.[i]??p.manualRirRange??[p.rir,p.rir])[1]}))};});
    const manualArgs=manualEx.length&&manualTargets?{manualTargets}:{};
    const irArgs=Object.keys(irLoads).length?{injuryReturnLoads:Object.entries(irLoads).map(([slotId,load])=>({slotId,load}))}:{};
    const discArgs=disc.length?{percentageDiscoverySlotIds:disc,...(seq&&disc.length===2?{percentageDiscoverySequence:'per-slot-v1'}:{})}:{};
    const selections=stockRows.map(l=>{const r=stockRaw[l.slotId]??{},inv=l.unit&&(!l.deferred||r.confirmed)?stockFromRange(r.from,r.to,r.step,l.unit):null;
        return inv?{slotId:l.slotId,gymId:l.identity.gymId,equipmentInstanceId:l.identity.equipmentInstanceId,attachmentId:l.identity.attachmentId,manualInventory:inv}:null;});
    const stockMissing=selections.some(x=>!x);
    useEffect(()=>{
        if(calibrations===null||(manualEx.length&&!manualTargets)||stockMissing||(custom&&minutes===null)){setReview(null);return;}
        const mine=++ticket.current;setBusy(true);
        const t=setTimeout(async()=>{
            // The session runs one command at a time; wait our turn instead of
            // showing a refusal for a review that was merely queued.
            let r;
            for(let i=0;i<40;i++){
                r=await session.reviewStart({workspaceRevision:screen.workspaceRevision,calibrations,maximumMinutes:minutes,...(selections.length?{selections}:{}),...discArgs,...irArgs,...subArgs,...manualArgs});
                if(r?.reason!=='TRAINING_COMMAND_PENDING'||mine!==ticket.current)break;
                await new Promise(res=>setTimeout(res,150));
            }
            if(mine!==ticket.current)return;
            // Ask only for loads the engine actually requires, one refusal at a time.
            // A lift returning from an injury-protected session: learn the exact stock
            // and the ceiling by reviewing its lightest protected actual, then let
            // the athlete choose (never pre-selected).
            const irSlot=r?.reason==='LOAD_REVIEW_REQUIRED'&&r.detail?.reviewed?.reason==='NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED'?r.detail.slotId:null;
            const av=irSlot&&r.detail?.injuryReturnAvailability;
            if(irSlot&&!irInfo[irSlot]&&av?.requiresAthleteSelection===true){
                // 20eab15a: the refusal carries the exact stock and ceiling; no probe needed.
                const inv=resolveLoadInventory(av.inventory);
                const opts=inv?.status==='inventory_ready'?inv.loads.map(x=>x/100).filter(x=>x<=av.maximumReviewLoad).sort((a,b)=>b-a).slice(0,5):[];
                const ex=screen.view?.nextSession?.session?.exercises?.find(e=>e.slotId===irSlot);
                setIrInfo(o=>({...o,[irSlot]:{max:av.maximumReviewLoad,unit:av.inventory?.unit??'lb',opts,exerciseId:ex?.exerciseId}}));
                setReview(r);setBusy(false);return;
            }
            if(irSlot&&!irInfo[irSlot]){
                const h=await session.readHistory({workspaceRevision:screen.workspaceRevision,offset:0,limit:10});
                const prot=(h?.workouts??[]).flatMap(w=>w.rows).filter(x=>x.identity?.slotId===irSlot&&x.injuryLoadProtection&&x.status==='performed'&&x.actual?.load>0);
                const probe=prot.length?Math.min(...prot.map(x=>x.actual.load)):null;
                const pr=probe!=null?await session.reviewStart({workspaceRevision:screen.workspaceRevision,calibrations,maximumMinutes:minutes,...(selections.length?{selections}:{}),...discArgs,...subArgs,...manualArgs,
                    injuryReturnLoads:[...(irArgs.injuryReturnLoads??[]),{slotId:irSlot,load:probe}]}):null;
                const rv=pr?.injuryReturnReviews?.find(x=>x.identity.slotId===irSlot);
                if(mine!==ticket.current)return;
                const inv=rv?resolveLoadInventory(rv.inventory):null;
                const opts=inv?.status==='inventory_ready'?inv.loads.map(x=>x/100).filter(x=>x<=rv.maximumReviewLoad).sort((a,b)=>b-a).slice(0,5):[];
                setIrInfo(o=>({...o,[irSlot]:{max:rv?.maximumReviewLoad??null,unit:rv?.inventory?.unit??'lb',opts,exerciseId:rv?.identity.exerciseId}}));
                setReview(r);setBusy(false);return;
            }
            // A swap the engine won't take today: drop it and say why (the rest of the form stays).
            if(sub&&/^SESSION_SUBSTITUTION|^SWAP_ORIGINAL/.test(String(r?.reason??''))){
                setSubMsg(sub.name+' can\'t replace '+sub.from+' today: '+String(r.reason==='SESSION_SUBSTITUTION_DOSE_OR_TIME_REFUSED'?'it would change the workout\'s sets or time':
                    r.reason==='SESSION_SUBSTITUTION_ORDINARY_PLANNED_SLOT_REQUIRED'?'this lift is fixed by the program':r.reason.toLowerCase().replace(/_/g,' '))+'.');
                setSub(null);setBusy(false);return;}
            const dr=r?.reason==='GYM_BINDING_REVIEW_REQUIRED'&&r.detail?.review?.status==='gym_binding_deferred'?r.detail.review:null;
            if(dr?.binding&&!deferred[dr.binding.slotId]){const b=dr.binding;
                setDeferred(x=>({...x,[b.slotId]:{slotId:b.slotId,exerciseId:dr.exerciseId,equipmentLabel:dr.equipmentLabel,
                    unit:['lb','kg'].includes(b.inventory?.unit)?b.inventory.unit:null,
                    identity:{gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId}}}));}
            const slot=calibrationRefusal(r);
            if(slot&&!need.includes(slot)){setBusy(false);setNeed(n=>[...n,slot]);return;}
            setReview(r);setBusy(false);
        },250);
        return ()=>clearTimeout(t);
    },[JSON.stringify(calibrations),JSON.stringify(selections),minutes,custom,need.join(),screen.workspaceRevision,disc.join(),seq,JSON.stringify(irLoads),Object.keys(irInfo).join(),JSON.stringify(sub),JSON.stringify(selections),JSON.stringify(manualTargets)]);
    // No session to start (e.g. the block is finished and the next one isn't approved yet).
    if(!screen.view?.nextSession)return h('div',{style:{padding:16,display:'flex',flexDirection:'column',gap:12}},
        h(Note,{tone:'tc',icon:'info',title:'Nothing to start yet'},'Your current block is finished. Review the next one in Coach to keep training, or start a quick workout.'));
    const m=prepModel(screen,calibrations===null?null:review,{minutes});
    const start=async()=>{
        setBusy(true);setError(null);
        const waves=review?.waveRestorationReviews;
        const rd=review?.request?.readiness;
        const r=await session.acceptStart({...(waves?.length?{waveRestorationAccepted:true,waveRestorationReviews:waves}:{}),
            ...(rd?.accepted===true?{readinessAccepted:true,readinessReview:rd.review}:{}),
            ...(review?.injuryReturnReviews?.length?{injuryReturnAccepted:true,injuryReturnReviews:review.injuryReturnReviews}:{}),
            ...(review?.request?.peakEvent?{peakEventAccepted:true,peakEventReview:review.request.peakEvent.review}:{}),
            // The swap was chosen and shown on this screen; Start is its approval.
            ...(review?.request?.sessionSubstitution?{sessionSubstitutionAccepted:true,sessionSubstitutionReview:review.request.sessionSubstitution.review}:{})});
        setBusy(false);
        if(r.status==='training_ready'||r.status==='training_screen_ready')onStarted(r);
        else setError(String(r.reason??r.status).toLowerCase().replace(/_/g,' '));
    };
    const needLoads=slots.length>0&&calibrations===null||manualEx.length>0&&!manualTargets;
    const loading=!needLoads&&!stockMissing&&!(custom&&minutes===null)&&(busy||!review);
    const shortened=m.ready&&m.summary;
    return h(Fragment,null,
        h(DetailBar,{title:m.title,sub:m.sub,onBack}),
        h(Scroll,{deep:true},
            h(Overline,null,'Time'),
            h(Chips,{label:'Session length',options:TIME_CHOICES,value:choice,onChange:setMinutes}),
            custom&&h('label',{style:{display:'flex',alignItems:'center',gap:12,padding:'0 4px'}},
                h('input',{className:'nx-fld num',inputMode:'numeric',value:customRaw,placeholder:'e.g. 35',style:{width:104},'aria-label':'Custom session length in minutes',
                    'data-prep-custom':true,autoFocus:true,onChange:e=>setCustomRaw(e.target.value)}),
                h('span',{style:{fontSize:13,color:customBad?'var(--err)':'var(--osv)'}},customBad?'Enter 10 to 150 minutes':'minutes · 10 to 150')),
            stockRows.length>0&&h(Fragment,null,
                h(Note,{tone:'tc',icon:'info',title:'Confirm the weights you can load'},deferredList.length?
                    'Your gym doesn\'t have the weights saved for '+(stockRows.length===1?'this lift':'these lifts')+', so today\'s loads come from the weights you confirm here. Your gym isn\'t changed.':
                    'These lifts aren\'t set up at your gym, so today\'s loads come from the weights you confirm here. Your gym isn\'t changed.'),
                h(Grp,{label:'Available weights'},stockRows.map(l=>h('div',{key:l.slotId,className:'nx-li',role:'listitem','data-prep-stock':l.slotId,style:{flexWrap:'wrap',rowGap:6}},
                    h('span',{className:'b',style:{flexBasis:'100%'}},h('span',{className:'t'},exerciseName(screen,l.exerciseId)),
                        h('span',{className:'s'},(l.equipmentLabel&&l.equipmentLabel!==exerciseName(screen,l.exerciseId)?l.equipmentLabel+' · ':'')+'Lightest, heaviest and step'+(l.unit?' in '+l.unit:''))),
                    !l.unitFixed&&h('span',{role:'radiogroup','aria-label':exerciseName(screen,l.exerciseId)+' unit',style:{display:'flex',gap:6}},['lb','kg'].map(u=>h('button',{key:u,type:'button',role:'radio',
                        'aria-checked':l.unit===u?'true':'false','data-prep-stock-unit':u,className:'nx-btn','data-kind':l.unit===u?undefined:'out',style:{height:40,padding:'0 14px'},
                        onClick:()=>setStockRaw(x=>({...x,[l.slotId]:{...(x[l.slotId]??{}),unit:u}}))},u))),
                    ...['from','to','step'].map(k=>h('input',{key:k,className:'nx-fld num',inputMode:'decimal',style:{width:72,flex:'1 1 64px'},placeholder:{from:'Lightest',to:'Heaviest',step:'Step'}[k],value:stockRaw[l.slotId]?.[k]??'','data-prep-stock-field':k,
                        'aria-label':exerciseName(screen,l.exerciseId)+' '+k,onChange:e=>{const v=e.target.value;setStockRaw(x=>({...x,[l.slotId]:{...(x[l.slotId]??{}),[k]:v}}));}})),
                    l.deferred&&h('label',{style:{display:'flex',alignItems:'center',gap:8,width:'100%',fontSize:13}},
                        h('input',{type:'checkbox',checked:!!stockRaw[l.slotId]?.confirmed,'data-prep-stock-confirm':l.slotId,
                            onChange:e=>{const v=e.target.checked;setStockRaw(x=>({...x,[l.slotId]:{...(x[l.slotId]??{}),confirmed:v}}));}}),
                        'These weights are available on this equipment today'))))),
            manualEx.length>0&&h(Fragment,null,
                h(Note,{tone:'tc',icon:'info',title:manualEx.length===1?'1 lift uses your saved sets':manualEx.length+' lifts use your saved sets'},
                    'You set these up yourself in your program. Each set uses your saved reps and effort; confirm the weight for today.'),
                h(Grp,{label:'Saved sets'},manualEx.map(e=>{const p=e.prescription,bw=p.loadingMode==='bodyweight',unit=e.unit??screen.preferredUnit??'lb';
                    return h('div',{key:e.slotId,className:'nx-li',role:'listitem','data-manual-slot':e.slotId},
                        h('span',{className:'b'},h('span',{className:'t'},exerciseName(screen,e.exerciseId)),
                            h('span',{className:'s'},e.sets+' × '+(p.reps[0]===p.reps[1]?p.reps[0]:p.reps[0]+'–'+p.reps[1])+' reps'+(manualFrom[e.slotId]&&!bw?' · '+manualFrom[e.slotId]:''))),
                        bw?h('span',{className:'s'},'Bodyweight'):h('label',{style:{width:104,flex:'none'}},h('span',{className:'s',style:{display:'block',fontSize:11,color:'var(--osv)',marginBottom:2}},'Load · '+unit),
                            h('input',{className:'nx-fld num',inputMode:'decimal',value:manualLoads[e.slotId]??'',placeholder:'–','data-manual-load':e.slotId,
                                'aria-label':exerciseName(screen,e.exerciseId)+' load in '+(unit==='kg'?'kilograms':'pounds'),onFocus:ev=>ev.target.select(),
                                onChange:ev=>{const v=ev.target.value.replace(/[^0-9.]/g,'');setManualLoads(x=>({...x,[e.slotId]:v}));}})));}))),
            slots.length>0&&h(Fragment,null,
                h(Note,{tone:'tc',icon:'info',title:slots.length===1?'1 exercise needs a starting load':slots.length+' exercises need a starting load'},
                    'No history yet for '+(slots.length===1?'this lift':'these lifts')+'. Pick a load you could lift for the top of the rep range with the target reps in reserve. Everything else starts without a weight — enter it as you train.'),
                h(Grp,{label:'Starting loads'},slots.map(s=>h('div',{key:s.slotId,className:'nx-li',role:'listitem'},
                    h('span',{className:'b'},h('span',{className:'t'},s.name),h('span',{className:'s'},(s.reps?.join('–')??'')+' reps · RIR '+s.rir)),
                    h('label',{style:{width:104,flex:'none'}},h('span',{className:'s',style:{display:'block',fontSize:11,color:'var(--osv)',marginBottom:2}},'Load · lb'),
                        h('input',{className:'nx-fld num',inputMode:'decimal',value:loads[s.slotId]??'',placeholder:'–','data-calibration':s.slotId,
                            'aria-label':s.name+' starting load in pounds',onFocus:e=>e.target.select(),onChange:e=>setLoads(x=>({...x,[s.slotId]:e.target.value}))})))))),
            needLoads&&h('span',{style:{fontSize:12,lineHeight:'17px',color:'var(--osv)'}},'Enter every starting load to see the full review.'),
            loading&&h('div',{className:'nx-note'},h('span',{className:'emph',style:{fontSize:15,lineHeight:'19px'}},'Preparing today…'),
                h(Bar,{value:60,label:'Getting the workout ready'}),h('span',{style:{fontSize:12,lineHeight:'17px',color:'var(--osv)'}},'Matching equipment and rounding loads to your plates.')),
            // Lists only scopes still awaiting a reviewed basis; renders nothing otherwise.
            h(BasisPanel,{session,screen,onApproved:onRefresh,disc,setDisc,onCount:setBasisN}),
            disc.length===2&&h('label',{style:{display:'flex',gap:10,alignItems:'center',fontSize:13,lineHeight:'18px',color:'var(--os)'}},
                h('input',{type:'checkbox',checked:seq,'data-disc-seq':'1',onChange:e=>setSeq(e.target.checked)}),'One lift at a time: train the first lift’s sets as soon as its max is approved, before the second calibration.'),
            // A required max with nothing to set it from here (block already under way): say so, don't go blank.
            !loading&&review?.reason==='REGISTERED_TRAINING_MAX_REQUIRED'&&!basisN&&h(Note,{tone:'ec',icon:'warn',title:'Can\'t start yet'},
                (typeof review.detail==='string'?exerciseName(screen,review.detail.split(':').slice(1).join(':')):'A lift')+' has no training max, and this block has already started, so it can\'t be set here. Pursuit won\'t guess one.'),
            !loading&&m.refusal&&!BASIS_REASONS.includes(review?.reason)&&(minutes?h(Note,{tone:'ec',icon:'warn',title:minutes+' minutes can\'t fit the required work',
                    actions:[m.minimum&&m.minimum<=150?h(OutlineButton,{key:'min',onClick:()=>{setChoice('custom');setCustomRaw(String(m.minimum));}},m.minimum+' min'):
                        minutes<45&&h(OutlineButton,{key:'up',onClick:()=>setMinutes(minutes===20?30:45)},(minutes===20?30:45)+' min'),
                        h(OutlineButton,{key:'full',onClick:()=>setMinutes(null)},'Full session')]},m.refusal):
                h(Note,{tone:'ec',icon:'warn',title:'Can\'t start yet'},m.refusal)),
            !loading&&shortened&&h(Note,{tone:'pc'},
                h('div',{style:{display:'flex',alignItems:'center',gap:10}},
                    h('div',{style:{display:'flex',flexDirection:'column',gap:2,flex:1}},h('span',{style:{fontSize:12,lineHeight:'17px',color:'var(--osv)'}},'Before'),
                        h('span',{className:'disp num',style:{fontSize:16,lineHeight:'18px'}},m.summary.before.sets+' sets · '+m.summary.before.minutes+' min')),
                    h('div',{style:{display:'flex',flexDirection:'column',gap:2,flex:1}},h('span',{style:{fontSize:12,lineHeight:'17px',color:'var(--osv)'}},'After'),
                        h('span',{className:'disp num',style:{fontSize:16,lineHeight:'18px'}},m.summary.after.sets+' sets · ≈'+m.summary.after.minutes+' min'))),
                h('span',{style:{display:'block',marginTop:8}},'Kept: '+(m.groups.filter(g=>!g.allOmitted&&g.reason?.startsWith('Kept ·')).map(g=>g.name).join(', ')||'main lifts')+
                    '. Dropped first: accessories. Times are estimates.')),
            // Loads restored after a peak, recovery or omission: shown with the evidence they
            // come from and started only with explicit consent (never applied silently).
            !loading&&m.ready&&review?.request?.peakEvent&&h(PeakTiming,{a:review.issuance?.peakEvent??review.request.peakEvent.review,ok:pkOk,setOk:setPkOk}),
            Object.keys(irInfo).length>0&&h(InjuryReturn,{screen,info:irInfo,loads:irLoads,setLoad:(k,v)=>{setIrOk(false);setIrLoads(o=>({...o,[k]:v}));},reviews:review?.injuryReturnReviews,ok:irOk,setOk:setIrOk}),
            !loading&&m.ready&&review?.issuance?.readiness&&h(Readiness,{screen,r:review.issuance.readiness,ask:review.request?.readiness?.accepted===true,ok:readyOk,setOk:setReadyOk}),
            !loading&&m.ready&&review?.waveRestorationReviews?.length>0&&h(WaveRestore,{screen,reviews:review.waveRestorationReviews,ok:waveOk,setOk:setWaveOk}),
            !loading&&m.ready&&h(Fragment,null,
                !shortened&&h(Overline,null,m.sets+' working sets'+(m.minutes?'':'')),
                h(Grp,{label:'Exercises'},m.groups.map(g=>h(Li,{key:g.slotId,title:g.name,'data-slot':g.slotId,
                    sub:g.allOmitted?h(Fragment,null,h('s',null,g.fullDose),' omitted today'):
                        h(Fragment,null,g.dose,g.unset?' · weight as you go':null,g.omitted?h(Fragment,null,' ',h('b',null,'(−'+g.omitted+')')):null,sinceLast(g,last)),
                    trail:sub?.slotId===g.slotId?h('span',{style:{display:'flex',alignItems:'center',gap:6}},h('span',{style:{fontSize:12,color:'var(--p)',fontWeight:700}},'today only'),
                            h(OutlineButton,{onClick:()=>{setSub(null);setSubMsg('');},'data-unswap':g.slotId},'Undo')):
                        h('span',{style:{display:'flex',alignItems:'center',gap:6}},g.warmups&&!g.allOmitted?'+'+g.warmups+' warm-ups':null,
                            !g.allOmitted&&h(OutlineButton,{onClick:()=>setSwapFor(g),'data-swap':g.slotId,'aria-label':'Swap '+g.name+' for today'},'Swap'))}))),
                subMsg&&h(Note,{tone:'ec'},subMsg),
                sub&&h('span',{style:{fontSize:12,lineHeight:'17px',color:'var(--osv)'}},sub.name+' replaces '+sub.from+' for this workout only. Same sets; your program isn\'t changed.'),
                shortened&&h('span',{style:{fontSize:12,lineHeight:'17px',color:'var(--osv)'}},'Omitted work is recorded as omitted for today, not done. Progression doesn\'t treat it as failed.')),
            error&&h(Note,{tone:'ec',icon:'warn',title:'Didn\'t start'},error+'. Your choices are kept.')),
        swapFor&&h(SwapToday,{session,screen,g:swapFor,onClose:()=>setSwapFor(null),onPick:(c)=>{setSubMsg('');setSub({slotId:swapFor.slotId,exerciseId:c,from:swapFor.name,name:exerciseName(screen,c)});setSwapFor(null);}}),
        h(Footer,null,
            shortened&&h(Button,{kind:'text',onClick:()=>setMinutes(null)},'Back to full'),
            h(Button,{full:true,disabled:busy||!m.ready||(review?.waveRestorationReviews?.length>0&&!waveOk)||(review?.request?.readiness?.accepted===true&&!readyOk)||(Object.keys(irInfo).length>0&&!(review?.injuryReturnReviews?.length&&irOk))||(!!review?.request?.peakEvent&&!pkOk),onClick:start,'data-prep-start':true,'data-prep-minutes':String(m.ready?(m.summary?minutes:'full'):'')},
                busy&&!loading?'Starting…':minutes&&shortened?'Start '+minutes+' min':'Start workout')));
}

const WAVE_WHY={RESTORE_PRODUCTIVE_BOUNDARY_LOAD:'Rebuilt from your sets before the lighter weeks',RESTORE_PRE_PEAK_STRENGTH_CAPACITY:'Strength lift: rebuilt from your sets before the peak',RESTORE_PRE_PEAK_ACCESSORY_BASELINE:'Accessory: rebuilt from your sets before the peak',
    REVIEWED_PRODUCTIVE_REENTRY_CALIBRATION:'Re-entry calibration: a conservative load from your last two clean sessions, not a restored max',
    REVIEWED_OMITTED_PRODUCTIVE_CALIBRATION:'Returning after it was left out: a conservative load from your last clean session'};
const setsTxt=(x,u)=>x?.sets?.length?x.sets.length+' × '+x.sets[0].load+' '+u+' × '+x.sets[0].reps+(x.sets[0].rir!=null?' @ RIR '+x.sets[0].rir:''):null;
const day=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});
// A saved meet day: starting a peak/taper workout needs the athlete to see the
// exact timing review (acceptStart peakEventAccepted + the same review).
export function PeakTiming({a,ok,setOk}){
    const c=a?.conflicts??[];
    return h(Fragment,null,
        h(Note,{tone:c.length?'ec':'tc',icon:'info',title:'Meet day · '+pkDay(a?.event?.date)+(a?.daysUntilEvent===0?' (today)':a?.daysUntilEvent!=null?' · '+a.daysUntilEvent+' days':'')},
            c.length?c.map(x=>(CONFLICT[x.kind]??(()=>String(x.kind).toLowerCase().replace(/_/g,' ')))(x)).join(' '):'Timing fits your event. This doesn’t approve a max attempt.'),
        setOk&&h('label',{style:{display:'flex',gap:10,alignItems:'center',fontSize:14,lineHeight:'19px'}},
            h('input',{type:'checkbox',checked:ok,'data-peak-ok':'1',onChange:e=>setOk(e.target.checked)}),'I’ve seen the event timing and want to train as planned'));
}

// Returning to a lift after a resolved injury report. The athlete chooses a
// load from exact stock at or below the protected baseline; the engine reviews
// it. Not medical clearance; nothing is chosen for them.
export function InjuryReturn({screen,info,loads,setLoad,reviews,ok,setOk}){
    return h(Fragment,null,
        h(Note,{tone:'tc',icon:'info',title:'Coming back from a sore spot'},
            'Last time you trained this lighter because something hurt. Pick a starting weight you’re comfortable with. It can’t be above what you lifted then. This isn’t medical clearance: stop if it hurts.'),
        Object.entries(info).map(([slot,x])=>{const rv=reviews?.find(r=>r.identity.slotId===slot),cur=loads[slot];
            return h(Grp,{key:slot,label:exerciseName(screen,x.exerciseId)},
                h('div',{className:'nx-li',style:{flexDirection:'column',alignItems:'stretch',gap:10}},
                    h('span',{style:{fontSize:16,fontWeight:600}},exerciseName(screen,x.exerciseId)),
                    x.opts.length?h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'},role:'radiogroup','aria-label':'Starting weight'},
                        x.opts.map(v=>h('button',{key:v,type:'button',role:'radio','aria-checked':cur===v,'data-ir-load':v,onClick:()=>setLoad(slot,v),
                            style:{height:40,padding:'0 14px',borderRadius:999,fontSize:14,fontWeight:700,background:cur===v?'var(--p)':'var(--sch)',color:cur===v?'var(--op)':'var(--os)'}},v+' '+x.unit))):
                        h('span',{style:{fontSize:13,color:'var(--osv)'}},'No weight on this equipment is at or below last time’s. Swap or skip this lift today.'),
                    h('span',{style:{fontSize:12,color:'var(--osv)'}},x.max!=null?'Up to '+x.max+' '+x.unit+' (what you lifted while protecting it).':''),
                    rv&&h('span',{style:{fontSize:14},'data-ir-targets':''},rv.targets.length+' × '+rv.targets[0].reps+' @ '+rv.selectedLoad+' '+x.unit+' · RIR '+rv.targets[0].rir)));}),
        reviews?.length>0&&h('label',{style:{display:'flex',gap:10,alignItems:'center',fontSize:14,lineHeight:'19px'}},
            h('input',{type:'checkbox',checked:ok,'data-ir-ok':'1',onChange:e=>setOk(e.target.checked)}),'I chose this weight myself and will stop if it hurts'));
}

// Workload check: actual recent work in elapsed hours plus today's plan, against
// fixed planning budgets. Advice only; it never changes a prescription.
const DIM={systemic:'Overall',axial:'Spine loading',lowerBack:'Lower back',grip:'Grip',shoulder:'Shoulders',elbow:'Elbows',knee:'Knees'};
const words=s=>String(s??'').toLowerCase().replace(/_/g,' ');
const hrs=n=>n>=48&&n%24===0?n/24+' days':n+' h';
function readinessLine(screen,x){
    if(x.kind==='combined_stress_budget')return (DIM[x.dimension]??words(x.dimension))+' stress: '+x.recentPoints+' points in the last '+hrs(x.hours)+' plus '+x.plannedPoints+' today. Budget '+x.maximumPoints+'.';
    if(x.kind==='combined_muscle_workload')return words(x.muscle)+': '+(x.recentMilliSets/1000)+' sets in the last '+hrs(x.hours)+' plus '+(x.plannedMilliSets/1000)+' today. Budget '+(x.maximumMilliSets/1000)+'.';
    if(x.kind==='recent_overlapping_hard_work'){const e=screen.view.nextSession?.session?.exercises?.find(e=>e.slotId===x.slotId);
        return (e?exerciseName(screen,e.exerciseId):'One lift')+': '+x.hardSets+' hard sets of overlapping work recently';}
    if(x.kind==='unreplayed_recent_history')return x.count+' recent '+(x.count===1?'workout':'workouts')+' couldn’t be counted';
    if(x.kind==='recent_discomfort')return 'Discomfort logged recently';
    return words(x.kind);
}
function Readiness({screen,r,ask,ok,setOk}){
    const sig=r.signals??[];
    if(!sig.length)return h('div',{className:'nx-li','data-readiness':'clear',style:{fontSize:13,color:'var(--osv)'}},'Workload check: nothing stands out from your recent workouts.');
    return h(Fragment,null,
        h(Note,{tone:'tc',icon:'info',title:'Recent work overlaps today'},
            'Counted from the actual time since your last workouts, not weekdays. These are planning budgets, not a measure of how you feel. Nothing in today’s workout changes.'),
        h(Grp,{label:'Workload check'},sig.slice(0,6).map((x,i)=>h('div',{key:i,className:'nx-li',role:'listitem','data-readiness-signal':x.kind},h('span',{className:'s'},readinessLine(screen,x))))),
        ask&&h('label',{style:{display:'flex',gap:10,alignItems:'center',fontSize:14,lineHeight:'19px'}},
            h('input',{type:'checkbox',checked:ok,'data-readiness-ok':'1',onChange:e=>setOk(e.target.checked)}),'I’ve seen this and want to train as planned'),
        !ask&&h('div',{style:{fontSize:12,color:'var(--osv)',padding:'0 4px'}},'Advice only. You can shorten the session above or start as planned.'));
}

// Without setOk its screen's own button is the go-ahead (start-ask.js).
export function WaveRestore({screen,reviews,ok,setOk}){
    return h(Fragment,null,
        h(Note,{tone:'tc',icon:'info',title:reviews.length===1?'1 lift returns to earlier loads':reviews.length+' lifts return to earlier loads'},
            'After a lighter phase, these start from what you actually lifted before it. Check them, then '+(setOk?'confirm to start.':'start.')),
        h(Grp,{label:'Restored loads'},reviews.map(r=>{const src=r.productive??r.reentryCalibration?.productive??r.omittedRecoveryCalibration?.productive;
            const rec=r.recovery,t=r.targets?.filter(x=>x.kind==='working')??[];
            const special=r.reentryCalibration||r.omittedRecoveryCalibration;
            return h('div',{key:r.slotId,className:'nx-li',role:'listitem','data-wave':r.slotId,style:{flexDirection:'column',alignItems:'stretch',gap:4}},
                h('span',{className:'t'},exerciseName(screen,r.identity.exerciseId)+(special?' · calibration':'')),
                h('span',{className:'s'},WAVE_WHY[r.reason]??String(r.reason??'').toLowerCase().replace(/_/g,' ')),
                h('span',{className:'s num'},[src&&('Before: '+setsTxt(src,r.unit)+(src.completedAt?' · '+day(src.completedAt):'')),rec&&('Lighter phase: '+setsTxt(rec,r.unit)),
                    t.length&&('Today: '+t.length+' × '+t[0].load+' '+r.unit+' × '+t[0].reps+(t[0].rir!=null?' @ RIR '+t[0].rir:''))].filter(Boolean).join(' · ')));})),
        setOk&&h('label',{style:{display:'flex',gap:10,alignItems:'center',fontSize:14,lineHeight:'19px'}},
            h('input',{type:'checkbox',checked:ok,'data-wave-ok':'1',onChange:e=>setOk(e.target.checked)}),'I’ve checked these loads'));
}

// "What changed since last time": today's top working target vs last session's heaviest set.
function sinceLast(g,last){
    const l=last?.bySlot?.[g.slotId]??last?.byEx?.[g.exerciseId];
    if(!l||!g.top||g.top.load==null||g.top.unit!==l.unit)return null;
    const d=Math.round((g.top.load-l.load)*100)/100;
    const txt=d>0?'+'+d+' '+l.unit:d<0?'−'+(-d)+' '+l.unit:'same weight';
    return h('span',{className:'num','data-since':g.slotId,style:{display:'block',fontSize:12,color:d>0?'var(--p)':'var(--osv)'}},'Last time '+l.load+' '+l.unit+' × '+l.reps+' · '+txt);
}

// Swap for today: the program's own alternatives for this slot (same muscles,
// your equipment, best match first). The start review checks the swap keeps the
// workout's sets and time, and refuses it otherwise.
function SwapToday({session,screen,g,onClose,onPick}){
    const [alt,setAlt]=useState(null);
    useEffect(()=>{(async()=>{const n=screen.view.calendar.next;let r=null;
        for(let i=0;i<40;i++){const cur=await session.read();if(cur?.reason==='TRAINING_COMMAND_PENDING'){await new Promise(x=>setTimeout(x,150));continue;}
            r=await session.readExerciseAlternatives({workspaceRevision:cur.workspaceRevision,weekId:n.weekId,dayId:n.dayId,slotId:g.slotId});
            if(/PENDING|STALE/.test(String(r?.reason??''))){await new Promise(x=>setTimeout(x,150));continue;}break;}
        setAlt(r);})();},[]);
    const c=alt?.candidates??[];
    return h(Sheet,{title:'Swap '+g.name+' for today',onClose},
        h('div',{style:{fontSize:13,color:'var(--osv)'}},'This workout only. Same sets. The program keeps '+g.name+' next time.'),
        !alt?h('p',null,'Finding alternatives…'):alt.status!=='swap_review_ready'?h(Note,null,'No swap for this lift today.'):!c.length?h(Note,null,'Nothing else trains the same muscles with your equipment.'):
        h(Grp,{label:'Alternatives'},c.slice(0,8).map(x=>h(Li,{key:x.exerciseId,role:'button',tabIndex:0,onClick:()=>onPick(x.exerciseId),'data-swap-to':x.exerciseId,
            title:exerciseName(screen,x.exerciseId),sub:x.history?.exposures?'done '+x.history.exposures+'×':'new to you · first weight from your first set'}))));
}
