// Training-max review for percentage methods (Tiered Wave, Main-Lift Waves …),
// shown in workout preparation when reviewStart refuses with
// PERCENTAGE_LOAD_REVIEW_REQUIRED. One reviewed basis per engine scope
// (Rippler/J&T: 8 independent T1/T2 slots; Novice waves: 3 shared groups):
//   readInitialPercentageOptions → reviewInitialPercentageBasis (forecast)
//   → acceptPlanSettings({accepted, fingerprint}).
// Loads come only from what the athlete types and the engine's forecast;
// nothing is estimated here.
import {createElement as h,Fragment,useEffect,useState} from 'react';
import {Grp,Note,OutlineButton,Button} from '../kit.js';
import {exerciseName} from '../models/today.mjs';
import {readUnit} from '../adapters/Onboarding.js';

// Weights available for an unregistered or stock-deferred lift: the athlete
// confirms a range and step, and this becomes the exact list the engine asks
// for (manualInventory {kind:'exact'}). Nothing is written to a gym.
// The last range the athlete confirmed per exercise, kept on this device to
// prefill the next confirmation (each workout still confirms it).
export const stockMemory={get:id=>{try{return JSON.parse(localStorage.getItem('pi:ui-next-stock:'+id)??'null');}catch{return null;}},
    set:(id,v)=>{try{localStorage.setItem('pi:ui-next-stock:'+id,JSON.stringify(v));}catch{}}};
export function stockFromRange(from,to,step,unit){
    const a=Number(from),b=Number(to),d=Number(step);
    if(!(a>0&&b>=a&&d>0))return null;
    const n=Math.floor((b-a)/d+1e-9)+1;if(n>400)return null;
    return {kind:'exact',unit,loads:Array.from({length:n},(_,i)=>Number((a+i*d).toFixed(2)))};
}

const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const pending=async fn=>{let r;for(let i=0;i<40;i++){r=await fn();if(r?.reason!=='TRAINING_COMMAND_PENDING')break;await new Promise(res=>setTimeout(res,150));}return r;};
// What the athlete enters depends on the scope's basisKind.
const KIND={training_max:{one:'training max',many:'training maxes',ask:'a weight you could lift for about 1 to 3 clean reps',short:'Max'},
    one_rep_max:{one:'one-rep max',many:'one-rep maxes',ask:'your current best single',short:'1RM'},
    working_weight:{one:'starting weight',many:'starting weights',ask:'a weight you could lift for the first stage\'s reps with a rep or two to spare',short:'Weight'}};
const kindOf=scopes=>KIND[scopes[0]?.basisKind]??KIND.training_max;
const fmt=n=>Number.isInteger(n)?String(n):String(Number(n.toFixed(2)));
export function forecastText(f){
    const w=f?.forecasts?.[0];if(!w)return '';
    return 'Week '+w.absoluteWeek+': '+w.targets.map(t=>fmt(t.load)+'×'+t.reps+(t.amrap?'+':'')).join(' · ')+' '+(w.targets[0]?.unit??'');
}

export function BasisPanel({session,screen,onApproved}){
    const [opts,setOpts]=useState(null),[raw,setRaw]=useState({}),[rev,setRev]=useState({}),[busy,setBusy]=useState(false),[err,setErr]=useState(null);
    const load=async()=>{
        const r=await pending(()=>session.readInitialPercentageOptions({workspaceRevision:screen.workspaceRevision}));
        if(r?.status==='initial_percentage_options_ready')setOpts(r);else setErr('Training maxes unavailable · '+words(r?.reason??r?.status));
    };
    useEffect(()=>{void load();},[screen.workspaceRevision]);
    if(err)return h(Note,{tone:'ec',icon:'warn',title:'Can\'t review training maxes'},err);
    if(!opts)return null;
    // Today's lifts first; every scope still needs its own approval.
    const today=new Set((screen.view?.nextSession?.session?.exercises??[]).map(e=>e.slotId));
    const scopes=[...(opts.scopes??[])].sort((a,b)=>today.has(b.slotId)-today.has(a.slotId));
    const anchors=screen.view?.plan?.preferences?.anchors??[];
    const role=sp=>anchors.find(a=>sp.slotId===a.dayId+':'+a.exerciseId)?.role;
    if(!scopes.length)return null;
    const K=kindOf(scopes);
    const review=async sp=>{
        const n=Number(String(raw[sp.id]??'').trim()),b=sp.bindings[0];
        let manualInventory;
        if(b.requiresStockConfirmation){
            const st=raw[sp.id+':stock']??{};manualInventory=stockFromRange(st.from,st.to,st.step,b.unit??readUnit());
            if(!manualInventory){setRev(x=>({...x,[sp.id]:{bad:'Enter the lightest and heaviest weight you can load and the step between them'}}));return;}
            stockMemory.set(sp.exerciseId,{from:st.from,to:st.to,step:st.step});
        }
        if(!(n>0)){setRev(x=>({...x,[sp.id]:{bad:'Enter a '+(KIND[sp.basisKind]??KIND.training_max).one}}));return;}
        setBusy(true);
        const r=await pending(()=>session.reviewInitialPercentageBasis({workspaceRevision:screen.workspaceRevision,scopeId:sp.id,
            gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,load:n,...(manualInventory?{manualInventory}:{})}));
        setBusy(false);
        setRev(x=>({...x,[sp.id]:r?.status==='operation_review'?{review:r}:{bad:'Not accepted · '+words(r?.reason??r?.status)}}));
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
        h(Note,{tone:'tc',icon:'info',title:scopes.length===1?'1 '+K.one+' to set':scopes.length+' '+K.many+' to set'},
            'This method works out its loads from each lift\'s '+K.one+'. Enter '+K.ask+'. You approve each one; Pursuit never guesses it.'),
        h(Grp,{label:'Training maxes'},scopes.map(sp=>{
            const s=rev[sp.id],day=String(sp.slotId).split(':')[0].replace(/^d/,'Day '),b=sp.bindings[0];
            const tier={primary_strength:'Main lift',secondary_strength:'Secondary'}[role(sp)];
            return h('div',{key:sp.id,className:'nx-li',role:'listitem','data-basis-scope':sp.id,style:{flexWrap:'wrap',rowGap:8}},
                h('span',{className:'b'},h('span',{className:'t'},exerciseName(screen,sp.exerciseId)),
                    h('span',{className:'s'},[today.has(sp.slotId)?'Today':day,tier,(sp.firstWeek===sp.lastWeek?'week '+sp.firstWeek:'weeks '+sp.firstWeek+'–'+sp.lastWeek)].filter(Boolean).join(' · '))),
                !b?h('span',{className:'s',style:{flexBasis:'100%',color:'var(--err)'}},'Not set up at your gym yet, so its loads can\'t be worked out. Add it in Gyms.'):
                s?.review&&s.review.initialPercentageForecast?.inventory?.kind==='exact'&&b.requiresStockConfirmation?h('span',{className:'s',style:{flexBasis:'100%'}},'Using the weights you confirmed for this program only; your gym isn\'t changed.'):null,
                !b?null:
                s?.review?h(Fragment,null,
                    h('span',{className:'s',style:{flexBasis:'100%',color:'var(--os)'}},(KIND[sp.basisKind]??KIND.training_max).one.replace(/^./,c=>c.toUpperCase())+' '+fmt(s.review.initialPercentageForecast.basis.load)+' '+s.review.initialPercentageForecast.basis.unit+' · '+forecastText(s.review.initialPercentageForecast)),
                    h(OutlineButton,{onClick:()=>setRev(x=>({...x,[sp.id]:undefined})),disabled:busy},'Change'),
                    h(Button,{onClick:()=>void approve(sp),disabled:busy,'data-basis-approve':sp.id},'Approve')):
                h(Fragment,null,
                    h('label',{style:{width:104,flex:'none'}},h('span',{className:'s',style:{display:'block',fontSize:11,color:'var(--osv)',marginBottom:2}},(KIND[sp.basisKind]??KIND.training_max).short+' · '+(b?.unit??'lb')),
                        h('input',{className:'nx-fld num',inputMode:'decimal',value:raw[sp.id]??'',placeholder:'–','data-basis-load':sp.id,'aria-label':exerciseName(screen,sp.exerciseId)+' '+day+' '+(KIND[sp.basisKind]??KIND.training_max).one,
                            onChange:e=>setRaw(x=>({...x,[sp.id]:e.target.value}))})),
                    b?.requiresStockConfirmation&&h('span',{style:{flexBasis:'100%',display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}},
                        h('span',{className:'s'},'Weights you can load ('+(b.unit??readUnit())+'):'),
                        ...[['from','lightest'],['to','heaviest'],['step','step']].map(([k,l])=>h('input',{key:k,className:'nx-fld num',inputMode:'decimal',style:{width:76},placeholder:l,
                            'aria-label':exerciseName(screen,sp.exerciseId)+' '+l+' weight','data-basis-stock':k,
                            value:raw[sp.id+':stock']?.[k]??'',onChange:e=>setRaw(x=>({...x,[sp.id+':stock']:{...(x[sp.id+':stock']??{}),[k]:e.target.value}}))}))),
                    h(OutlineButton,{onClick:()=>void review(sp),disabled:busy,'data-basis-review':sp.id},'Review'),
                    s?.bad&&h('span',{className:'s',style:{flexBasis:'100%',color:'var(--err)'}},s.bad)));
        })));
}
