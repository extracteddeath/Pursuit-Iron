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

const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const pending=async fn=>{let r;for(let i=0;i<40;i++){r=await fn();if(r?.reason!=='TRAINING_COMMAND_PENDING')break;await new Promise(res=>setTimeout(res,150));}return r;};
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
    const review=async sp=>{
        const n=Number(String(raw[sp.id]??'').trim()),b=sp.bindings[0];
        if(!(n>0)){setRev(x=>({...x,[sp.id]:{bad:'Enter a training max'}}));return;}
        setBusy(true);
        const r=await pending(()=>session.reviewInitialPercentageBasis({workspaceRevision:screen.workspaceRevision,scopeId:sp.id,
            gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,load:n}));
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
        h(Note,{tone:'tc',icon:'info',title:scopes.length===1?'1 training max to set':scopes.length+' training maxes to set'},
            'This method sets its loads from a percentage of each lift\'s training max. Enter a weight you could lift for about 1 to 3 clean reps. You approve each one; Pursuit never guesses it.'),
        h(Grp,{label:'Training maxes'},scopes.map(sp=>{
            const s=rev[sp.id],day=String(sp.slotId).split(':')[0].replace(/^d/,'Day '),b=sp.bindings[0];
            const tier={primary_strength:'Main lift',secondary_strength:'Secondary'}[role(sp)];
            return h('div',{key:sp.id,className:'nx-li',role:'listitem','data-basis-scope':sp.id,style:{flexWrap:'wrap',rowGap:8}},
                h('span',{className:'b'},h('span',{className:'t'},exerciseName(screen,sp.exerciseId)),
                    h('span',{className:'s'},[today.has(sp.slotId)?'Today':day,tier,'weeks '+sp.firstWeek+'–'+sp.lastWeek].filter(Boolean).join(' · '))),
                !b?h('span',{className:'s',style:{flexBasis:'100%',color:'var(--err)'}},'Not set up at your gym yet, so its loads can\'t be worked out. Add it in Gyms.'):
                s?.review?h(Fragment,null,
                    h('span',{className:'s',style:{flexBasis:'100%',color:'var(--os)'}},'Training max '+fmt(s.review.initialPercentageForecast.basis.load)+' '+s.review.initialPercentageForecast.basis.unit+' · '+forecastText(s.review.initialPercentageForecast)),
                    h(OutlineButton,{onClick:()=>setRev(x=>({...x,[sp.id]:undefined})),disabled:busy},'Change'),
                    h(Button,{onClick:()=>void approve(sp),disabled:busy,'data-basis-approve':sp.id},'Approve')):
                h(Fragment,null,
                    h('label',{style:{width:104,flex:'none'}},h('span',{className:'s',style:{display:'block',fontSize:11,color:'var(--osv)',marginBottom:2}},'Max · '+(b?.unit??'lb')),
                        h('input',{className:'nx-fld num',inputMode:'decimal',value:raw[sp.id]??'',placeholder:'–','data-basis-load':sp.id,'aria-label':exerciseName(screen,sp.exerciseId)+' '+day+' training max',
                            onChange:e=>setRaw(x=>({...x,[sp.id]:e.target.value}))})),
                    h(OutlineButton,{onClick:()=>void review(sp),disabled:busy,'data-basis-review':sp.id},'Review'),
                    s?.bad&&h('span',{className:'s',style:{flexBasis:'100%',color:'var(--err)'}},s.bad)));
        })));
}
