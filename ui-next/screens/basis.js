// Training-max review for percentage methods (Tiered Wave, Main-Lift Waves …),
// shown in workout preparation when reviewStart refuses with
// PERCENTAGE_LOAD_REVIEW_REQUIRED. One reviewed basis per engine scope
// (Rippler/J&T: 8 independent T1/T2 slots; Novice waves: 3 shared groups):
//   readInitialPercentageOptions → reviewInitialPercentageBasis (forecast)
//   → acceptPlanSettings({accepted, fingerprint}).
// Loads come only from what the athlete types and the engine's forecast;
// nothing is estimated here.
import {plainReason} from '../models/plain-reason.mjs';
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {Grp,Note,OutlineButton,Button} from '../kit.js';
import {exerciseName} from '../models/today.mjs';
import {readUnit} from '../adapters/Onboarding.js';

// Weights available for an unregistered or stock-deferred lift: the athlete
// confirms a range and step, and this becomes the exact list the engine asks
// for (manualInventory {kind:'exact'}). Nothing is written to a gym.
export function stockFromRange(from,to,step,unit){
    const a=Number(from),b=Number(to),d=Number(step);
    if(!(a>0&&b>=a&&d>0))return null;
    const n=Math.floor((b-a)/d+1e-9)+1;if(n>100)return null; // engine accepts at most 100 loads
    return {kind:'exact',unit,loads:Array.from({length:n},(_,i)=>Number((a+i*d).toFixed(2)))};
}

const words=plainReason;
const pending=async fn=>{let r;for(let i=0;i<40;i++){r=await fn();if(r?.reason!=='TRAINING_COMMAND_PENDING')break;await new Promise(res=>setTimeout(res,150));}return r;};
// What the athlete enters depends on the scope's basisKind.
const KIND={training_max:{one:'training max',many:'training maxes',ask:'a weight you could lift for about 1 to 3 clean reps',short:'Max'},
    one_rep_max:{one:'one-rep max',many:'one-rep maxes',ask:'your current best single',short:'1RM'},
    working_weight:{one:'starting weight',many:'starting weights',ask:'a weight you could lift for five reps with a rep or two to spare',short:'Weight'}};
const kindOf=scopes=>KIND[scopes[0]?.basisKind]??KIND.training_max;
// Default renewal step: 5 lb / 2.5 kg, never above the engine's bound —
// 2.5% of the previous max for wave protocols, 5% otherwise.
const STEP=sp=>{const u=sp.previousBasis?.unit??'lb',cap=(sp.previousBasis?.load??0)*(sp.mode==='protocol_advance'?0.025:0.05);return String(Math.min(u==='kg'?2.5:5,Math.floor(cap*2)/2||1));};
const fmt=n=>Number.isInteger(n)?String(n):String(Number(n.toFixed(2)));
export function forecastText(f){
    const w=f?.forecasts?.[0];if(!w)return '';
    return 'Week '+w.absoluteWeek+': '+w.targets.map(t=>fmt(t.load)+'×'+t.reps+(t.amrap?'+':'')).join(' · ')+' '+(w.targets[0]?.unit??'');
}

const DISC_ONLY=new Set(['late_entry','in_week_discovery']);
export function BasisPanel({session,screen,onApproved,disc=[],setDisc=()=>{},onCount=()=>{}}){
    const [pct,setPct]=useState({});
    const [hist,setHist]=useState([]),[opts,setOpts]=useState(null),[raw,setRaw]=useState({}),[rev,setRev]=useState({}),[busy,setBusy]=useState(false),[pickReset,setPickReset]=useState({}),[err,setErr]=useState(null);
    const load=async()=>{
        const r=await pending(()=>session.readInitialPercentageOptions({workspaceRevision:screen.workspaceRevision}));
        if(r?.status==='initial_percentage_options_ready')setOpts(r);else setErr('Training maxes unavailable · '+words(r?.reason??r?.status));
    };
    useEffect(()=>{void load();},[screen.workspaceRevision]);
    // Recent quick-workout sets that can establish a training max (engine
    // discovery rule: Freestyle, same equipment, 3–8 reps at RIR 1–4, ≤7 days).
    useEffect(()=>{void (async()=>{
        const h=await pending(()=>session.readHistory({workspaceRevision:screen.workspaceRevision,limit:20}));
        // The engine's rule is relative to the app's calendar day, not the device clock.
        const td=screen.view?.calendar?.today,now=td?Date.parse(td+'T23:59:59Z'):Date.now();
        setHist((h?.workouts??[]).filter(w=>!w.planId).flatMap(w=>w.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual&&
            r.actual.reps>=3&&r.actual.reps<=8&&r.actual.rir>=1&&r.actual.rir<=4&&now-r.completedAt<=7*86400000).map(r=>({workoutId:w.workoutId,row:r}))));
    })();},[screen.workspaceRevision]);
    if(err)return h(Note,{tone:'ec',icon:'warn',title:'Can\'t review training maxes'},err);
    if(!opts)return null;
    // Today's lifts first; every scope still needs its own approval.
    const today=new Set((screen.view?.nextSession?.session?.exercises??[]).map(e=>e.slotId));
    // Initial scopes plus next-block renewals: advance (5/3/1-style) and wave
    // protocol advance (Rippler/J&T/GZCLP). Renewals take a small nominal step;
    // the engine decides from your completed block whether it is earned.
    const scopes=[...(opts.scopes??[]).map(x=>({...x,mode:'initialize'})),...(opts.advanceScopes??[]).map(x=>({...x,mode:'advance'})),
        ...(opts.protocolAdvanceScopes??[]).map(x=>({...x,mode:'protocol_advance'})),
        // GZCLP stage-3 reset: the athlete enters the lighter restart weight (absolute, not a step).
        ...(opts.protocolResetScopes??[]).map(x=>({...x,mode:'protocol_reset'})),
        // Week-two late entry (a lift omitted in week 1): discovery only — its max can
        // only come from a calibration set in today's workout, never a typed number.
        ...(opts.lateEntryScopes??[]).map(x=>({...x,mode:'late_entry'})),
        // First-week lift never issued and never given a max (block already started): also discovery only.
        ...(opts.inWeekDiscoveryScopes??[]).map(x=>({...x,mode:'in_week_discovery'})),
        // Linked 5/3/1 Beginner main + FSL share one max: renewal step, or first max from a recent set.
        ...(opts.sharedAdvanceScopes??[]).map(x=>({...x,mode:'shared_advance',slotId:x.members?.[0]?.slotId??x.id})),
        ...(opts.sharedInitialScopes??[]).map(x=>({...x,mode:'shared_initialize',slotId:x.members?.[0]?.slotId??x.id}))].sort((a,b)=>today.has(b.slotId)-today.has(a.slotId))
        // A lift offered both an advance and a stage-3 reset shows one row; the
        // athlete chooses which to review ("Restart lighter" / "Keep stage 3").
        // A lift whose max can be entered needs no second row for finding it in the workout.
        .filter((sp,_,all)=>!DISC_ONLY.has(sp.mode)||!all.some(x=>x.mode==='initialize'&&x.slotId===sp.slotId&&x.blockId===sp.blockId))
        .filter((sp,_,all)=>{const key=sp.slotId+'|'+sp.blockId,both=all.some(x=>x.mode==='protocol_reset'&&x.slotId+'|'+x.blockId===key)&&all.some(x=>x.mode==='protocol_advance'&&x.slotId+'|'+x.blockId===key);
            if(!both)return true;sp.both=true;return pickReset[key]?sp.mode==='protocol_reset':sp.mode==='protocol_advance';});
    const lateSlots=new Set(scopes.filter(x=>x.mode==='late_entry').map(x=>x.slotId));
    const discOnly=scopes.filter(x=>DISC_ONLY.has(x.mode)).length;
    const anchors=screen.view?.plan?.preferences?.anchors??[];
    const role=sp=>anchors.find(a=>sp.slotId===a.dayId+':'+a.exerciseId)?.role;
    queueMicrotask(()=>onCount(scopes.length));
    if(!scopes.length)return null;
    const K=kindOf(scopes);
    // 85/90 for reviewed renewals and linked-beginner shared discovery (engine trainingMaxPercent; 90 is the default).
    const texas=sp=>sp.groupKind==='texas-v1',first=sp=>sp.mode==='initialize'||sp.mode==='shared_initialize';
    const FRAC=new Set(['advance','shared_advance']);
    const pctArg=sp=>FRAC.has(sp.mode)&&!texas(sp)||sp.mode==='shared_initialize'&&!texas(sp)?{trainingMaxPercent:pct[sp.id]??90}:{};
    const review=async(sp,{rebuild=false}={})=>{
        const renew=!first(sp);
        const reset=sp.mode==='protocol_reset',n=Number(String(raw[sp.id]??(renew&&!reset?STEP(sp):'')).trim()),b=sp.bindings[0];
        let manualInventory;
        if(b.requiresStockConfirmation){
            const st=raw[sp.id+':stock']??{};manualInventory=stockFromRange(st.from,st.to,st.step,b.unit??readUnit(screen));
            if(!manualInventory){setRev(x=>({...x,[sp.id]:{bad:'Enter the lightest and heaviest weight you can load and the step (at most 100 weights)'}}));return;}
        }
        if(!(n>0)){setRev(x=>({...x,[sp.id]:{bad:reset?'Enter the lighter weight to restart from':renew?'Pick a step':'Enter a '+(KIND[sp.basisKind]??KIND.training_max).one}}));return;}
        setBusy(true);
        const r=await pending(()=>session.reviewInitialPercentageBasis({workspaceRevision:screen.workspaceRevision,scopeId:sp.id,
            gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,load:n,...(sp.mode!=='initialize'?{mode:sp.mode}:{}),...(first(sp)?{}:pctArg(sp)),...(manualInventory?{manualInventory}:{}),...(rebuild?{reconstructEarnedStage:true}:{})}));
        setBusy(false);
        const inner=r?.detail?.detail?.reason??r?.detail?.reason;
        const stageUp=r?.detail?.reason==='GZCLP_NEXT_STAGE_CONSTRUCTION_REQUIRED'&&!rebuild;
        setRev(x=>({...x,[sp.id]:r?.status==='operation_review'?{review:r}:{rebuild:stageUp?(r.detail.detail?.nextStage??2):null,bad:/BOUNDED/.test(inner??'')?'That step is too big for this max. Try a smaller one.':
            r?.detail?.reason==='GZCLP_NEXT_STAGE_CONSTRUCTION_REQUIRED'?'Your misses move this lift to stage '+(r.detail.detail?.nextStage??'2')+', but the next block was planned at stage '+(r.detail.detail?.previousStage??'1')+'. Review a rebuild of this lift\'s next block at stage '+(r.detail.detail?.nextStage??'2')+' (same weight, the stage\'s sets and reps).':
            [inner,r?.reason,r?.detail?.reason].includes('GZCLP_RESET_LOAD_REVIEW_REQUIRED')?(p=>'Pick a restart weight your equipment can load, between 70% and 90% of last block'+(p?' ('+fmt(p*0.7)+'–'+fmt(p*0.9)+' '+(sp.previousBasis?.unit??'lb')+')':'')+', and no heavier than your recent sets support.')(sp.previousBasis?.load):
            [inner,r?.reason,r?.detail?.reason].includes('GZCLP_RESET_REQUIRES_DIFFICULT_SINGLES')||[inner,r?.reason,r?.detail?.reason].includes('GZCLP_SECONDARY_RESET_REQUIRES_HARD_MISS')?'A restart needs a real stage-3 miss. Your last block doesn’t show one, so keep stage 3.':
            [inner,r?.detail?.reason].includes('GZCLP_AMBIGUOUS_REP_MISS_REVIEW_REQUIRED')?'Some sets came up short without being marked all-out (0 reps left), so Pursuit can\'t tell a real miss from a choice to stop. Correct those sets in history, or keep the stage.':
            'Not accepted · '+words(inner??r?.reason??r?.status)}}));
    };
    // Training max from a logged quick-workout set: the engine estimates it
    // (readPercentageDiscovery) and the basis review shows its forecast.
    const fromSet=async(sp,c)=>{
        const b=sp.bindings[0];setBusy(true);
        const d=await pending(()=>session.readPercentageDiscovery({workspaceRevision:screen.workspaceRevision,planId:screen.selectedPlanId,scopeId:sp.id,
            gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,discoverySource:{workoutId:c.workoutId,rowId:c.row.id},...(sp.mode!=='initialize'?{mode:sp.mode}:{}),...pctArg(sp)}));
        if(d?.status!=='percentage_discovery_review'){setBusy(false);setRev(x=>({...x,[sp.id]:{bad:'That set can’t set the max · '+words(d?.reason??d?.status)}}));return;}
        const r=await pending(()=>session.reviewInitialPercentageBasis({workspaceRevision:screen.workspaceRevision,scopeId:sp.id,gymId:b.gymId,
            equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,load:d.proposedLoad,discoverySource:{workoutId:c.workoutId,rowId:c.row.id},...(sp.mode!=='initialize'?{mode:sp.mode}:{}),...pctArg(sp)}));
        setBusy(false);
        setRev(x=>({...x,[sp.id]:r?.status==='operation_review'?{review:r,from:c.row.actual}:{bad:'Not accepted · '+words(r?.reason??r?.status)}}));
    };
    const approve=async sp=>{
        const r=rev[sp.id]?.review;if(!r)return;
        setBusy(true);
        const a=await pending(()=>session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint}));
        setBusy(false);
        if(/unresolved|refus/.test(a?.status??'')){setRev(x=>({...x,[sp.id]:{bad:'Not saved · '+words(a?.reason)}}));return;}
        setRev(x=>{const {[sp.id]:_,...rest}=x;return rest;});
        await onApproved?.();
    };
    return h(Fragment,null,
        (()=>{const now=scopes.filter(sp=>today.has(sp.slotId)).length;
            const renewals=scopes.filter(sp=>!first(sp)&&!DISC_ONLY.has(sp.mode)).length;
            if(discOnly&&discOnly===scopes.length)return h(Note,{tone:'tc',icon:'info',title:discOnly===1?'1 lift needs its max':discOnly+' lifts need their max'},
                (lateSlots.size?'It was left out in week 1, so there\'s no max to work from. ':'There\'s no max to work from yet. ')+'Pursuit won\'t guess one: find it with a calibration set today, then approve it.');
            if(now&&renewals===scopes.length)return h(Note,{tone:'tc',icon:'info',title:scopes.length+' '+K.many+' for the next block'},
                'Pick a small step for each. Pursuit raises a max only if your last block\'s top sets support it, otherwise it holds. You approve each one.');
            return now?h(Note,{tone:'tc',icon:'info',title:scopes.length===1?'1 '+K.one+' to set':scopes.length+' '+K.many+' to set'},
                'This method works out its loads from each lift\'s '+K.one+'. Enter '+K.ask+'. You approve each one; Pursuit never guesses it.'):
            h(Note,{tone:'pc',icon:'info',title:scopes.length+' more for later sessions'},'Today\'s lifts are set. You can set these now or before those sessions.');})(),
        h(Grp,{label:'Training maxes'},scopes.map(sp=>{
            const s=rev[sp.id],day=String(sp.slotId).split(':')[0].replace(/^d/,'Day '),b=sp.bindings[0];
            const tier={primary_strength:'Main lift',secondary_strength:'Secondary'}[role(sp)];
            return h('div',{key:sp.id,className:'nx-li',role:'listitem','data-basis-scope':sp.id,style:{flexWrap:'wrap',rowGap:8}},
                h('span',{className:'b'},h('span',{className:'t'},exerciseName(screen,sp.exerciseId)),
                    h('span',{className:'s'},[today.has(sp.slotId)?'Today':day,tier,(sp.firstWeek===sp.lastWeek?'week '+sp.firstWeek:'weeks '+sp.firstWeek+'–'+sp.lastWeek),
                    sp.mode==='protocol_reset'?'stage 3 done · restart lighter at stage 1':null,sp.mode!=='initialize'&&sp.previousBasis?'last block '+fmt(sp.previousBasis.load)+' '+sp.previousBasis.unit:null].filter(Boolean).join(' · '))),
                !b?h('span',{className:'s',style:{flexBasis:'100%',color:'var(--err)'}},'Not set up at your gym yet, so its loads can\'t be worked out. Add it in Gyms.'):
                s?.review&&s.review.initialPercentageForecast?.inventory?.kind==='exact'&&b.requiresStockConfirmation?h('span',{className:'s',style:{flexBasis:'100%'}},'Using the weights you confirmed for this program only; your gym isn\'t changed.'):null,
                !b?null:
                s?.review?h(Fragment,null,
                    h('span',{className:'s',style:{flexBasis:'100%',color:'var(--os)'}},(s.review.proposal?.transition?.earnedStageReconstruction?(t=>'Stage '+t.fromStage+' → '+t.toStage+' (earned by your misses) · ')(s.review.proposal.transition.earnedStageReconstruction):'')+(s.review.initialPercentageForecast?.evidence?.reason?(r=>/EARNED/.test(r)?'Earned: ':/HOLD.*CLOCK/.test(r)?'Held (interrupted sessions): ':/HOLD/.test(r)?'Held (your top sets didn’t support more): ':/EASED/.test(r)?'A tenth lighter after your last block: ':/CARRIED/.test(r)?'Carried over from your last block: ':'')(s.review.initialPercentageForecast.evidence.reason):'')+(s.from?'From '+fmt(s.from.load)+' × '+s.from.reps+' at RIR '+s.from.rir+': ':'')+(KIND[sp.basisKind]??KIND.training_max).one.replace(/^./,c=>c.toUpperCase())+' '+fmt(s.review.initialPercentageForecast.basis.load)+' '+s.review.initialPercentageForecast.basis.unit+' · '+forecastText(s.review.initialPercentageForecast)),
                    h(OutlineButton,{onClick:()=>setRev(x=>({...x,[sp.id]:undefined})),disabled:busy},'Change'),
                    h(Button,{onClick:()=>void approve(sp),disabled:busy,'data-basis-approve':sp.id},'Approve')):
                h(Fragment,null,
                    FRAC.has(sp.mode)&&!texas(sp)&&h('span',{style:{flexBasis:'100%',display:'flex',gap:6,alignItems:'center'},role:'radiogroup','aria-label':'Share of the estimate'},
                        h('span',{className:'s'},'Max from'),
                        [90,85].map(v=>{const on=(pct[sp.id]??90)===v;return h('button',{key:v,type:'button',role:'radio','aria-checked':on,'data-basis-pct':v,disabled:busy,
                            onClick:()=>{setPct(x=>({...x,[sp.id]:v}));setRev(x=>({...x,[sp.id]:undefined}));},
                            style:{height:34,padding:'0 12px',borderRadius:999,fontSize:13,fontWeight:700,background:on?'var(--p)':'var(--sch)',color:on?'var(--op)':'var(--os)'}},v+'%'+(v===85?' · more conservative':''));})),
                    !DISC_ONLY.has(sp.mode)&&h('label',{style:{width:104,flex:'none'}},h('span',{className:'s',style:{display:'block',fontSize:11,color:'var(--osv)',marginBottom:2}},(sp.mode==='protocol_reset'?'Restart at':!first(sp)?'Step':(KIND[sp.basisKind]??KIND.training_max).short)+' · '+(b?.unit??sp.previousBasis?.unit??'lb')),
                        h('input',{className:'nx-fld num',inputMode:'decimal',value:raw[sp.id]??(!first(sp)&&sp.mode!=='protocol_reset'?STEP(sp):''),placeholder:'–','data-basis-load':sp.id,'aria-label':exerciseName(screen,sp.exerciseId)+' '+day+' '+(KIND[sp.basisKind]??KIND.training_max).one,
                            onChange:e=>setRaw(x=>({...x,[sp.id]:e.target.value}))})),
                    b?.requiresStockConfirmation&&h('span',{style:{flexBasis:'100%',display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}},
                        h('span',{className:'s'},'Weights you can load ('+(b.unit??readUnit(screen))+'):'),
                        ...[['from','lightest'],['to','heaviest'],['step','step']].map(([k,l])=>h('input',{key:k,className:'nx-fld num',inputMode:'decimal',style:{width:76},placeholder:l,
                            'aria-label':exerciseName(screen,sp.exerciseId)+' '+l+' weight','data-basis-stock':k,
                            value:raw[sp.id+':stock']?.[k]??'',onChange:e=>setRaw(x=>({...x,[sp.id+':stock']:{...(x[sp.id+':stock']??{}),[k]:e.target.value}}))}))),
                    disc.includes(sp.slotId)||DISC_ONLY.has(sp.mode)?null:h(OutlineButton,{onClick:()=>void review(sp),disabled:busy,'data-basis-review':sp.id},'Review'),
                    // First-block 5/3/1, Rippler or J&T: find the max from a calibration set in today's workout.
                    sp.mode==='in_week_discovery'&&h('span',{className:'s',style:{flexBasis:'100%'}},today.has(sp.slotId)?
                        'No max yet, and this block has started. Find it with a calibration set today; the rest of its block comes from the max you approve.':
                        'No max yet. Find it with a calibration set in its first workout.'),
                    sp.mode==='late_entry'&&h('span',{className:'s',style:{flexBasis:'100%'}},today.has(sp.slotId)?
                        'Skipped in week 1, so it has no max yet. Find it with a calibration set today; its week 2 and 3 loads come from the max you approve.':
                        'Skipped in week 1. Find its max with a calibration set in its next workout.'),
                    // Late entry runs alone (one calibration, no sequence); choosing it replaces other picks.
                    (sp.mode==='initialize'&&sp.basisKind==='training_max'||DISC_ONLY.has(sp.mode))&&today.has(sp.slotId)&&h(OutlineButton,{disabled:busy||(!disc.includes(sp.slotId)&&disc.length>=2&&sp.mode!=='late_entry'),'data-basis-today':sp.id,
                        onClick:()=>setDisc(d=>d.includes(sp.slotId)?d.filter(x=>x!==sp.slotId):sp.mode==='late_entry'||d.some(x=>lateSlots.has(x))?[sp.slotId]:[...d,sp.slotId].slice(0,2))},
                        disc.includes(sp.slotId)?(DISC_ONLY.has(sp.mode)?'Not today':'Enter it instead'):'Find it in today’s workout'),
                    disc.includes(sp.slotId)&&h('span',{className:'s',style:{flexBasis:'100%'}},'Today starts with a calibration set for this lift. You approve the max it gives before its working sets.'),
                    sp.both&&h(OutlineButton,{onClick:()=>{const key=sp.slotId+'|'+sp.blockId;setPickReset(x=>({...x,[key]:!x[key]}));setRev(x=>({...x,[sp.id]:undefined}));},disabled:busy,'data-basis-alt':sp.id},
                        sp.mode==='protocol_reset'?'Keep stage 3 instead':'Restart lighter instead'),
                    !DISC_ONLY.has(sp.mode)&&sp.basisKind==='training_max'&&!b?.requiresStockConfirmation&&hist.filter(c=>c.row.identity.exerciseId===sp.exerciseId&&
                        ['gymId','equipmentInstanceId','attachmentId'].every(k=>c.row.identity[k]===b?.[k])).slice(0,2).map(c=>
                        h(OutlineButton,{key:c.row.id,onClick:()=>void fromSet(sp,c),disabled:busy,'data-basis-from-set':sp.id},
                            'Use '+fmt(c.row.actual.load)+' × '+c.row.actual.reps+' from '+new Date(c.row.completedAt).toLocaleDateString('en-US',{month:'short',day:'numeric'}))),
                    sp.mode==='shared_initialize'&&h('span',{className:'s',style:{flexBasis:'100%'}},texas(sp)?'One weight for the volume, recovery and intensity days.':'One max for the main sets and the lighter sets after them.'),
                    s?.bad&&h('span',{className:'s',style:{flexBasis:'100%',color:'var(--err)'}},s.bad),
                    s?.rebuild&&h(Button,{onClick:()=>void review(sp,{rebuild:true}),disabled:busy,'data-basis-rebuild':sp.id},'Review stage '+s.rebuild+' rebuild')));
        })));
}
