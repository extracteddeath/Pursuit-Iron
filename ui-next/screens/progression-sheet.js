// "Progression engine" sheet — the Android ProgressionRulesSheet on the real
// engine. Standard: the methods the engine allows for this lift across the
// block's unissued weeks. Strength schemes: the engine's per-lift percentage
// schemes, previewed against this block. Every change is an engine review
// first (reviewPlanSettings: edit_program_batch or edit_program_scheme), then an explicit Apply
// (acceptPlanSettings). During a workout plan edits are locked, so the
// choice waits and Today offers it once the workout ends.
import {plainReason} from '../models/plain-reason.mjs';
import {createElement as h,Fragment,useMemo,useState} from 'react';
import {Sheet,Icon} from '../kit.js';
import {BasisPanel} from './basis.js';
import {progressionSheetModel,methodRequest,previewRows,writePendingProgression} from '../models/progression-sheet.mjs';

const WHY={ACTIVE_WORKOUT_LOCK:'Finish your workout first.',DOSE_REDUCTION_REQUIRES_REVIEW:null,
    STRENGTH_SCHEME_AUTOMATIC_PLAN_REQUIRED:'Schemes can be added to programs the engine built. Pick one in the builder for this program.',
    STRENGTH_SCHEME_FIXED_CYCLE_REQUIRED:'Schemes can be added to fixed cycles. Pick one in the builder.',
    STRENGTH_SCHEME_BLOCK_UNAVAILABLE:'No block left in this program can load that scheme.',
    PERCENTAGE_ANCHOR_CONFLICT:'This lift can\'t carry a percentage scheme in this program.',
    PERCENTAGE_ANCHOR_DOSE_OR_REP_CONFLICT:'The scheme\'s sets or reps don\'t fit this lift here.',
    NO_UNISSUED_WEEKS:'No unissued week is left in this program.',
    PROGRAM_SCHEME_RECONSTRUCTION_UNRESOLVED:'Not applied: your week is full. Even with that day up to 15 minutes longer, this scheme would leave some muscles below their planned volume.',
    PROGRAM_SCHEME_BLOCK_UNAVAILABLE:'No upcoming block in this program can run this scheme.',
    PROGRAM_SCHEME_UNCHANGED:'This lift already runs that scheme.'};
const MUSCLE=m=>String(m??'').replace(/_/g,' ');
function refusal(r){
    if(!r)return 'The engine didn\'t accept this change.';
    if(r.reason==='DOSE_REDUCTION_REQUIRES_REVIEW'){
        const d=r.detail??{};
        return d.reason==='DIRECT_DOSE_CONTRACTION'?'Not applied: rebuilding around this scheme would cut your '+MUSCLE(d.muscle)+' sets from '+d.before+' to '+d.after+' in an upcoming week, and Pursuit doesn\'t reduce planned volume mid-cycle. Choose the scheme when you build or restart this program.':
            'Not applied: rebuilding around this scheme would lower your planned working sets mid-cycle. Choose the scheme when you build or restart this program.';
    }
    return WHY[r.reason]??('Not applied · '+plainReason(r.reason??r.status));
}

export function ProgressionSheet({session,screen,dayId,exerciseId,current,inWorkout,initial,onClose,onApplied,toast}){
    const plan=screen?.view?.plan;
    const m=useMemo(()=>plan?progressionSheetModel({plan,dayId,exerciseId,current}):null,[plan,dayId,exerciseId,current]);
    const [tab,setTab]=useState(['scheme','clear'].includes(initial?.kind)||m?.activeScheme?1:0);
    const [method,setMethod]=useState(initial?.method??current??null);
    const [scheme,setScheme]=useState(()=>initial?.key??m?.schemes.find(s=>s.active)?.key??m?.schemes.find(s=>!s.why)?.key??m?.schemes[0]?.key);
    const [week,setWeek]=useState(0),[step,setStep]=useState(null),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[basis,setBasis]=useState(false);
    if(!m)return h(Sheet,{title:'Progression engine',onClose},h('div',{className:'hint'},'No saved program is selected.'));
    const sel=m.schemes.find(s=>s.key===scheme)??m.schemes[0];
    const run=async fn=>{setBusy(true);setMsg('');let r;
        try{for(let i=0;i<40;i++){r=await fn();if(r?.reason!=='TRAINING_COMMAND_PENDING')break;await new Promise(res=>setTimeout(res,150));}}
        catch(e){r={status:'error',reason:'UI_EXCEPTION',detail:String(e?.message??e)};}
        setBusy(false);return r;};
    const wait=(v,label)=>{writePendingProgression({planId:plan.id,dayId,exerciseId,...v,label,at:Date.now()});toast?.('Saved · '+label+' applies after this workout');onClose();};
    const review=async(kind)=>{
        if(kind==='method'){
            // The engine may decline an individual week (for example one
            // whose exact rebuild would move other lifts); keep the rest.
            const skip=[];let q,r;
            for(let i=0;i<6;i++){
                q=methodRequest({plan,dayId,exerciseId},method,skip);
                if(!q){setMsg(skip.length?'The engine kept the upcoming sessions as planned.':'Nothing to change: the upcoming sessions already use this method.');return;}
                const {span,...req}=q;
                r=await run(()=>session.reviewPlanSettings({workspaceRevision:screen.workspaceRevision,...req}));
                const weekId=r?.detail?.weekId??(r?.reason==='PROGRAM_PRESCRIPTION_EXACT_RECONSTRUCTION_REQUIRED'?req.prescriptionEdit?.weekId:null);
                if(r?.status==='operation_review'||!weekId)break;
                skip.push(weekId);
            }
            if(r?.status!=='operation_review'){setMsg(refusal(r));return;}
            setStep({r,label:m.exercise+' · '+(m.methods.find(x=>x.id===method)?.t??method)+' for '+q.span+(skip.length?' (other weeks stay as planned)':'')});
        }else{
            const percentage=kind==='clear'?null:sel.spec;
            const r=await run(()=>session.reviewPlanSettings({workspaceRevision:screen.workspaceRevision,kind:'edit_program_scheme',schemeEdit:{dayId,exerciseId,percentage}}));
            if(r?.status!=='operation_review'){setMsg(refusal(r));return;}
            const diff=r.proposal?.diff??[],longer=diff.find(d=>d.kind==='program_scheme_time');
            const moved=diff.some(d=>d.kind==='program_scheme_day'||d.kind==='program_scheme_added');
            setStep({r,scheme:kind!=='clear',label:m.exercise+' · '+(kind==='clear'?'scheme cleared':sel.title),
                note:(longer?' That day\'s session limit goes from '+longer.fromMinutes+' to '+longer.toMinutes+' min.':'')+
                    (moved?' Some accessories shift to make room.':'')});
        }
    };
    const apply=async()=>{
        const r=await run(()=>session.acceptPlanSettings({accepted:true,fingerprint:step.r.approvalFingerprint}));
        if(/unresolved|refus|error/.test(r?.status??'')){setMsg(refusal(r));setStep(null);return;}
        writePendingProgression(null);toast?.('Applied · '+step.label);onApplied?.();
        // A percentage scheme needs its training max (or working weight)
        // before the block's first session; set it now while weeks are open.
        if(step.scheme)setBasis(true);else onClose();
    };
    if(basis)return h(Sheet,{title:'Set your starting weight',label:'Starting weight for '+m.exercise,onClose},
        h('div',{className:'hint',style:{marginTop:-10}},m.exercise+' · '+(sel?.title??'scheme')+'. The engine needs this before the scheme\'s first session.'),
        h(BasisPanel,{session,screen,onApproved:()=>{onApplied?.();onClose();}}),
        h('div',{className:'nx-pacts'},h('button',{type:'button',className:'nx-btn','data-kind':'out','data-full':'',onClick:()=>{
            toast?.('Set it before '+(sel?.span?sel.span.toLowerCase().replace('weeks','week').replace(/–.*/,''):'the scheme starts')+' in workout preparation');onClose();}},'Later')));
    const card=(on,props,kids)=>h('button',{type:'button',...props,className:'nx-pcard','data-on':on?'':undefined,'aria-pressed':on?'true':'false'},kids);
    const badge=(t,on)=>h('span',{key:t,className:'nx-pbadge','data-active':on?'':undefined},t);
    const diffCount=step?.r?.proposal?.diff?.length??0;
    return h(Sheet,{title:'Progression engine',label:'Progression engine for '+m.exercise,onClose},
        h('div',{className:'hint',style:{marginTop:-10}},m.exercise+' · '+(inWorkout?'applies after this workout':'applies to your upcoming sessions')),
        h('div',{className:'nx-ptabs',role:'tablist','aria-label':'Kind of progression'},['Standard','Strength schemes'].map((t,i)=>h('button',{key:t,type:'button',role:'tab',
            'aria-selected':tab===i?'true':'false',onClick:()=>{setTab(i);setStep(null);setMsg('');}},t))),
        tab===0?h(Fragment,null,
            h('div',{className:'nx-pwhy'},h(Icon,{name:'star',size:16}),h('span',null,m.methodNote)),
            m.methods.map(x=>card(method===x.id,{key:x.id,disabled:!x.editable&&!x.active,onClick:()=>{setMethod(x.id);setStep(null);setMsg('');}},[
                h('span',{key:'t',className:'t'},x.t,x.active&&badge('Active',true)),
                h('span',{key:'d',className:'d'},x.d),h('span',{key:'r',className:'r'},x.r)])),
            !m.methods.some(x=>x.editable)&&!m.methods.length&&h('div',{className:'hint'},'No methods available for this lift.')):
        h(Fragment,null,
            sel&&h('div',{className:'nx-pdetail','data-scheme':sel.key},
                h('div',{className:'row'},h('span',{className:'emph'},sel.basis[1]),h('span',{className:'hint'},'You set it right after applying, before the scheme\'s first session.')),
                sel.weeks.length>1&&h('div',{className:'nx-chips',role:'radiogroup','aria-label':'Preview week'},sel.weeks.map((_,i)=>h('button',{key:i,type:'button',
                    className:'nx-chip',role:'radio','aria-checked':week===i?'true':'false',onClick:()=>setWeek(i)},h('span',null,'Week '+(i+1))))),
                h('div',{className:'nx-pprev'},h('div',{className:'hint'},'Preview · '+sel.short+(sel.weeks.length>1?' · week '+(Math.min(week,sel.weeks.length-1)+1):'')+' ('+sel.sets+' sets)'),
                    h('div',{className:'sets'},previewRows(sel.weeks[Math.min(week,sel.weeks.length-1)]).map(r=>h('span',{key:r.n,'data-amrap':r.amrap?'':undefined},r.reps+' × '+r.pct)))),
                sel.span&&!sel.why&&h('div',{className:'hint'},sel.span+' of this program')),
            h('div',{className:'ov',style:{marginTop:4}},'Available schemes'),
            m.schemes.map(s=>card(s.key===sel?.key,{key:s.key,onClick:()=>{setScheme(s.key);setWeek(0);setStep(null);setMsg('');}},[
                h('span',{key:'t',className:'t'},s.title,badge(s.basis[0]),s.active&&badge('Active',true)),
                h('span',{key:'d',className:'d'},s.summary),s.why&&h('span',{key:'w',className:'r'},s.why)]))),
        msg&&h('div',{className:'nx-note','data-tone':'ec',role:'alert'},h('div',{className:'body'},msg)),
        step&&h('div',{className:'nx-note','data-tone':'pc'},h('div',{className:'body'},step.label+(diffCount?' · '+diffCount+' change'+(diffCount>1?'s':'')+' to upcoming weeks':'')+'.'+(step.note??'')+' Apply it?')),
        h('div',{className:'nx-pacts'},
            tab===1&&m.schemes.some(s=>s.active)&&!step&&h('button',{type:'button',className:'nx-btn','data-kind':'out',disabled:busy,
                onClick:()=>inWorkout?wait({kind:'clear'},m.exercise+' · scheme cleared'):void review('clear')},'Clear scheme'),
            step?h('button',{type:'button',className:'nx-btn','data-full':'',disabled:busy,onClick:()=>void apply(),'data-progression-apply':''},busy?'Applying…':'Apply'):
            h('button',{type:'button',className:'nx-btn','data-full':'',disabled:busy||(tab===0?!method||method===current&&!m.activeScheme||!m.methods.find(x=>x.id===method)?.editable:!sel||!!sel.why||sel.active),
                'data-progression-review':'',
                onClick:()=>tab===0?(inWorkout?wait({kind:'method',method},m.exercise+' · '+(m.methods.find(x=>x.id===method)?.t??method)):void review('method')):
                    (inWorkout?wait({kind:'scheme',key:sel.key,percentage:sel.spec},m.exercise+' · '+sel.title):void review('scheme'))},
                busy?'Checking…':inWorkout?'Apply after this workout':tab===0?'Review change':'Review '+(sel?.short??'scheme'))));
}
