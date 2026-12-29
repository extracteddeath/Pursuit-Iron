// Program editor — prototype DayEditor, hand-ported; replaces the Program board.
// Save is one atomic engine batch (edit_program_batch) with one Undo, preflighted by
// readProgramPrescriptionFit; pairing offers only readProgramPairCompatibility partners;
// Add/move/remove come from readProgramTopologyOptions; Back to automatic = reset_program_prescription.
// Lessons from the old web editor (free-text cells): there's no typing. Every
// value is a bounded stepper or chip, so you can't enter a blank or broken
// value. Nothing is saved while you edit. Each change says which weeks it
// covers, and Save reports per week what was saved and what the program kept.
//
// Engine contracts (all reviewed; the UI never writes the plan itself):
//   sets / reps / RIR / method → reviewPlanSettings('edit_program_prescription') per week
//   rest                       → reviewPlanSettings('edit_program_rest') per week
//   order (one step)           → reviewPlanSettings('reorder_exercises') per week
//   pair / unpair              → reviewPlanSettings('edit_exercise_pair', scope block|week)
//   replace                    → readExerciseAlternatives → reviewSavedExerciseSwap
// The engine edits one week per operation. "Rest of block" runs one review per
// unissued week, last week first. A review is accepted only if it is exactly
// the change shown here. Anything else is not applied and stays in the draft
// with its reason.
// Bounds: manualProgramPrescriptionBounds / personalExerciseOrderEditable /
// programRestEditable. Main, percentage and top-set rows stay locked, with the
// reason shown.
import {createElement as h,Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {DetailBar,Scroll,Overline,Grp,Li,Note,Chips,Segmented,Button,OutlineButton,Sheet,Footer,Snackbar} from '../kit.js';
import {manualProgramPrescriptionBounds,personalExerciseOrderEditable} from '../../rewrite-engine/prescription-policy.mjs';
import {programRestEditable} from '../../rewrite-engine/plan-operations.mjs';
import {planCustomCatalog} from '../../rewrite-engine/custom-exercise-catalog.mjs';
import {catalogExerciseEligible} from '../../rewrite-engine/catalog-contract.mjs';
import {EQUIP_LABEL} from './builder-equipment.js';
import {fitsGear,readDefaultGear} from '../models/gym-fit.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {ownLiftsOf,ownLiftOptionsOf,reviewOwnLiftOf,saveOwnLiftOf} from '../../rewrite-engine/own-lifts-host.mjs';
import {ownLiftRow} from '../../rewrite-engine/own-lifts.mjs';
import {publicSplitName} from '../../modules/next-engine/method-policy.js';
import {exerciseName,sessionTitle,METHODS,phaseTitle} from '../models/today.mjs';
import {draftCovers,draftEntry,draftTarget,putProgramDraft,changeDraftScope,exactProgramEditDiff,programDraftSourceMatches,programDraftPreview,remainingProgramDrafts,programDayTimePreview,programReviewSourceMatches,exactProgramResetDiff,programScenarioSteps,exactProgramScenario} from '../models/program-editor-draft.mjs';

function exerciseSearch(query,update,choices,screen){
    const rows=choices.filter(x=>exerciseName(screen,x.exerciseId).toLowerCase().includes(query.toLowerCase().trim()));
    return {rows,field:h('label',{style:{display:'grid',gap:6}},'Search eligible exercises · '+rows.length,
        h('input',{type:'search',placeholder:'Exercise name',value:query,onChange:e=>update(e.target.value),
            style:{background:'var(--sch)',color:'var(--os)',fontSize:16,borderRadius:16,padding:12,minHeight:48}}),
        !rows.length&&h('small',null,'No matches. Try another name.'))};
}
function dayGear(week,dayId,plan){
    return week.constructionLimits?.swapPolicy?.dayEquipment?.find(d=>d.dayId===dayId)?.equipment??plan?.preferences?.equipment;
}
function fitsSavedPlan(plan,choice,week,dayId){
    const p=plan?.preferences,ex=EXERCISES.find(e=>e.id===choice.exerciseId);
    const gear=dayGear(week,dayId,plan);if(!ex||!Array.isArray(gear))return true;
    return catalogExerciseEligible(ex,new Set(gear),p?.allowBodyweight!==false,new Set(p?.excludedExerciseIds??[]));
}
function SessionGymPreview({session,screen,plan,week,day}){
    const [result,setResult]=useState(null);
    const [busy,setBusy]=useState(false);
    async function compare(){
        setBusy(true);
        try{
            const report=await session.readPlanGymCoverage({workspaceRevision:screen.workspaceRevision,weekId:week.id});
            setResult(report.status==='plan_gym_coverage_ready'&&report.planId===plan.id&&
                report.planRevision===plan.revision&&report.weekId===week.id?report:null);
            if(report.status!=='plan_gym_coverage_ready')setResult({unavailable:true});
        }catch{setResult({unavailable:true});}finally{setBusy(false);}
    }
    const seconds=week.audit?.days?.find(d=>d.dayId===day.dayId)?.seconds;
    const states={registered:'Registered setup',confirm_loads:'Confirm stock',setup_required:'Set up equipment',stock_incompatible:'Review incompatible stock'};
    return h('section',null,h(OutlineButton,{disabled:busy,onClick:compare},busy?'Checking gyms…':'Compare saved gyms for this day'),
        result?.unavailable?h('p',null,'Refresh Program to review the current plan.'):null,
        result?.gyms&&h('div',null,h('p',null,'Current prescription'+(Number.isFinite(seconds)?' · '+fmt(seconds)+' planned':'')+
            '. Destination time needs review. Confirm equipment and loads before starting.'),
            result.noRegisteredGym?h('p',null,'No saved gym is available.'):null,
            ...result.gyms.map(gym=>{
                const coverage=gym.days.find(d=>d.dayId===day.dayId);
                if(!coverage)return null;
                return h('details',{key:gym.gymId},h('summary',null,gym.gymLabel+(gym.isDefault?' (default)':'')+' · '+coverage.workingSets+' planned sets'),
                    h('ul',null,...coverage.rows.map(row=>h('li',{key:row.slotId},
                        exerciseName(screen,row.exerciseId)+' · '+row.workingSets+' sets · '+states[row.state]+
                        (row.setup?' · '+[row.setup.equipmentInstanceId,row.setup.attachmentId,row.setup.unit].filter(Boolean).join(' / '):'')))));
            })));
}

function PlanRules({plan,day,catalog,week}){
    const p={...plan.preferences,equipment:dayGear(week,day.dayId,plan)};
    if(!p?.equipment?.length)return null;
    const count=day.exercises.filter(e=>catalog.find(x=>x.id===e.exerciseId)?.flags?.barbell).length;
    return h('details',{style:{background:'var(--scl)',padding:'0 14px',borderRadius:16,fontSize:14,lineHeight:1.5}},
      h('summary',{style:{padding:'14px 0',fontWeight:700}},'Plan equipment · '+(p.equipment.includes('bands')?'Bands available':'No bands')),
      h('div',null,p.equipment.map(k=>EQUIP_LABEL[k]??k).join(', ')),
      h('p',null,[p.allowBodyweight===false?'No bodyweight':null,p.allowSupersets===false?'No supersets':null,
        Number.isInteger(p.barbellCap)?count+' of '+p.barbellCap+' barbell movements today':null].filter(Boolean).join(' · ')),
      h('p',null,'These are the rules saved with this plan. Changing your default gym leaves existing workouts intact.'));
}

const fmt=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const range=([a,b])=>a===b?String(a):a+'–'+b;
const WHY={
    PROGRAM_PRESCRIPTION_OUTSIDE_REVIEWED_POLICY:'outside what this lift allows that week',
    PROGRAM_PRESCRIPTION_DOSE_OR_TIME_REVIEW_REQUIRED:'would change that week\'s volume or time beyond what it allows',
    PROGRAM_PRESCRIPTION_FUTURE_DOSE_REVIEW_REQUIRED:'later weeks build on this week\'s volume',
    PROGRAM_PRESCRIPTION_UNCHANGED:'already set that way',
    PROGRAM_EDITOR_SOURCE_CHANGED:'the program changed before this edit could be reviewed',
    PROGRAM_REST_SLOT_PROTECTED:'rest is fixed for this lift',
    ORDINARY_ADJACENT_ISOLATION_ORDER_REQUIRED:'only accessories can swap places with a neighbour',
    SUPERSET_INCOMPATIBLE_VISITS:'these two can\'t be done back to back (same equipment or muscles)',
    REVIEWED_EXERCISE_ORDER_PAIR_REVIEW_REQUIRED:'this day\'s order was changed by hand; pair before reordering',
    UNPROTECTED_PLANNED_HYPERTROPHY_SLOT_REQUIRED:'main lifts and lifts set by hand can\'t be replaced here',
    AUTOMATIC_SWAP_AUDIT_UNRESOLVED:'it wouldn\'t fit that day\'s time or barbell limit',
    AUTOMATIC_SWAP_DOSE_CHANGE_REQUIRES_REVIEW:'it would take weekly sets away from a muscle',
    ACTIVE_WORKOUT_LOCK:'finish your workout first',SWAP_VIEW_STALE_OR_ACTIVE:'finish your workout first',
    DIFFERENT_CHANGE:'the program proposed a different change than this one'};
const why=r=>WHY[r]??words(r);
// Day label that stays unique when several days share a generic title.
const dayLabel=(week,dayId)=>{const i=week.sessions.findIndex(x=>x.dayId===dayId),t=sessionTitle(week.sessions[i]);
    const dup=week.sessions.filter(x=>sessionTitle(x)===t).length>1;return dup||!t?'Day '+(i+1)+(t&&t!=='Training session'?' · '+t:''):t;};
const sameArr=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);

export function ProgramEditorScreen({session,screen,onBack,onRefresh,onRewrite}){
    const plan=screen.view?.plan,catalog=useMemo(()=>plan?planCustomCatalog(plan,EXERCISES)??EXERCISES:EXERCISES,[plan]);
    const personal=!!plan&&!!planCustomCatalog(plan,EXERCISES);
    const [blockId,setBlockId]=useState(null);
    const planned=plan?.weeks.filter(w=>w.status==='planned')??[];
    const blocks=[...new Set(planned.map(w=>w.blockId))].map(id=>planned.filter(w=>w.blockId===id));
    const block=blocks.find(ws=>ws[0].blockId===blockId)??blocks[0]??[];
    const [wi,setWi]=useState(0),[di,setDi]=useState(0),[draft,setDraft]=useState([]),[open,setOpen]=useState(null),[sheet,setSheet]=useState(null);
    const [busy,setBusy]=useState(''),[err,setErr]=useState(''),[result,setResult]=useState(null),[snack,setSnack]=useState(''),[changed,setChanged]=useState(false);
    const source=useRef(null),undoReceipt=useRef(null),[fit,setFit]=useState(null);
    const [scenario,setScenario]=useState(null),scenarioGeneration=useRef(0);
    const rememberUndo=a=>{undoReceipt.current=a?.receipt?.id&&a.receipt.planId&&a.receipt.approvalFingerprint?{id:a.receipt.id,planId:a.receipt.planId,fingerprint:a.receipt.approvalFingerprint}:null;};
    const identity=s=>({workspaceRevision:s.workspaceRevision,planId:s.view?.plan?.id,planRevision:s.view?.plan?.revision});
    const sourceCurrent=s=>!!source.current&&programDraftSourceMatches(s,source.current);
    // Someone else changed the plan (Coach, another tab) while a draft is open.
    useEffect(()=>{if(draft.length&&!sourceCurrent(screen))setChanged(true);},[screen.workspaceRevision,screen.view?.plan?.id,screen.view?.plan?.revision,screen.selectionLocked]);
    const week=block[Math.min(wi,block.length-1)],day=week?.sessions[Math.min(di,week.sessions.length-1)];
    // ---- draft model: non-overlapping entries per slot and week scope; values are the anchor week targets,
    // carried to other weeks as a change (sets and RIR shift, reps/rest/method set).
    const entry=slotId=>day&&week?draftEntry(draft,block,week,day.dayId,slotId):undefined;
    const covers=(d,w)=>draftCovers(d,w,block);
    const target=(d,w,e)=>draftTarget(d,block,w,e);
    const shown=(e,w=week)=>{const d=draftEntry(draft,block,w,day.dayId,e.slotId),t=d?target(d,w,e):null;
        return t?{...t,edited:true}:{sets:e.sets,reps:e.prescription.reps,rir:e.prescription.rir,rest:e.prescription.restSeconds,method:e.prescription.progressionMethod,edited:false};};
    const put=(e,o)=>{if(busy)return;if(!draft.length)source.current=identity(screen);if(!sourceCurrent(screen)){setChanged(true);return;}
        setDraft(ds=>putProgramDraft(ds,block,week,day.dayId,e,o,exerciseName(screen,e.exerciseId)));};
    const drop=slotId=>{if(busy)return;const d=entry(slotId);setDraft(ds=>ds.filter(x=>x!==d));};
    const scopeFor=(slotId,scope)=>{if(busy)return;const next=changeDraftScope(draft,block,entry(slotId),scope);if(next)setDraft(next);else setErr('That scope overlaps another unsaved edit. Keep the edits separate or undo one first.');};
    const timing=programDayTimePreview(week,day,block,draft,plan?.preferences?.minutes);
    const baseEst=timing.baseSeconds===null?null:Math.round(timing.baseSeconds/60);
    const nowEst=timing.requestedSeconds===null?null:Math.round(timing.requestedSeconds/60);
    const cap=timing.maximumSeconds===null?null:Math.round(timing.maximumSeconds/60*10)/10,over=timing.over;
    const nowSets=(day?.exercises??[]).reduce((t,e)=>t+shown(e).sets,0),baseSets=(day?.exercises??[]).reduce((t,e)=>t+e.sets,0);
    const groups=day?.executionGroups??[];
    const pairLabel=e=>{const gi=groups.findIndex(g=>g.optionIds.includes(e.slotId));return gi<0?null:String.fromCharCode(65+gi)+(groups[gi].optionIds.indexOf(e.slotId)+1);};
    const owned=e=>!!(e.reviewedPrescription||e.userOwned);

    // Weeks a draft entry likely won't fit (day time over the session length), so you see it before saving.
    const tight=d=>block.filter(w=>covers(d,w)&&programDayTimePreview(w,w.sessions.find(x=>x.dayId===d.dayId),block,draft,plan?.preferences?.minutes).over).map(w=>w.absoluteWeek);
    // ---- engine runs ----
    const read=async()=>{const s=await session.read();return s;};
    async function reviewAccept(req,check,expected=identity(screen)){
        const s=await read();
        if(!programDraftSourceMatches(s,expected))return {ok:false,reason:'PROGRAM_EDITOR_SOURCE_CHANGED'};
        const r=await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,...req});
        if(r?.status!=='operation_review')return {ok:false,reason:r?.reason??r?.status,detail:r?.detail};
        const diff=r.proposal?.diff??[];
        if(!programReviewSourceMatches(r,expected,req.kind)||check&&!check(diff))return {ok:false,reason:'DIFFERENT_CHANGE'};
        const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
        if(a?.status==='transaction_committed'){rememberUndo(a);}
        return a?.status==='transaction_committed'?{ok:true,diff,nextPlan:r.proposal.plan,nextSource:{planId:r.proposal.plan.id,planRevision:r.proposal.plan.revision,workspaceRevision:s.workspaceRevision+1}}:{ok:false,reason:a?.reason??a?.status,detail:a?.detail};
    }
    // TIME:dN from the engine's week audit → the day would outgrow the session length.
    const reason=r=>{const t=(r.detail?.issues??[]).find(x=>/^TIME:/.test(x));
        if(t){const id=t.slice(5),dd=r.detail.days?.find(x=>x.dayId===id),cap=plan.preferences?.minutes;
            return (sessionTitle(week.sessions.find(x=>x.dayId===id))||'That day')+' would run over your '+(cap?cap+'-min ':'')+'session length';}
        return why(r.reason);};
    // Review sheet: the engine's exact per-week fit for each staged prescription change
    // (read-only), shown before you save. Falls back to the estimate if unavailable.
    useEffect(()=>{if(sheet?.kind!=='review'){setFit(null);return;}let live=true;(async()=>{
        const s0=await read(),fresh=s0.view?.plan,q=[];
        if(!sourceCurrent(s0)){if(live){setChanged(true);setFit({});}return;}
        for(const d of draft)for(const w0 of block.filter(w=>covers(d,w))){
            const e=fresh.weeks.find(x=>x.id===w0.id)?.sessions.find(x=>x.dayId===d.dayId)?.exercises.find(x=>x.slotId===d.slotId);if(!e)continue;
            const t=target(d,w0,e),p=e.prescription;if(!t)continue;
            if(t.sets!==e.sets||!sameArr(t.reps,p.reps)||t.rir!==p.rir||t.method!==p.progressionMethod)
                q.push({d,w:w0.absoluteWeek,edit:{weekId:w0.id,dayId:d.dayId,slotId:d.slotId,sets:t.sets,reps:[...t.reps],rir:t.rir,...(t.method!==p.progressionMethod?{method:t.method}:{})}});}
        if(!q.length||q.length>32||fresh.continuous){if(live)setFit({});return;}
        const f=await session.readProgramPrescriptionFit({workspaceRevision:s0.workspaceRevision,prescriptionEdits:q.map(x=>x.edit)});
        if(!live)return;if(f?.status!=='program_prescription_fit_ready'){setFit({});return;}
        const m=new Map();for(const r of f.results)if(r.status==='refused'){const x=q[r.index];m.set(x.d,[...(m.get(x.d)??[]),{w:x.w,why:reason(r)}]);}
        setFit({map:m});})();return ()=>{live=false;};},[sheet?.kind]);
    // Optional audited comparison. It does not authorize a save, change
    // the draft, or reuse a preview from a different source.
    const scenarioKey=JSON.stringify([identity(screen),draft,block.map(w=>w.id),screen.selectionLocked,sheet?.kind]);
    useEffect(()=>{scenarioGeneration.current++;setScenario(null);return ()=>{scenarioGeneration.current++;};},[scenarioKey]);
    const shownScenario=scenario?.key===scenarioKey?scenario:null;
    async function compareScenario(){
        const generation=++scenarioGeneration.current;
        setScenario({key:scenarioKey,status:'loading'});
        try{
            const fresh=await read();
            if(generation!==scenarioGeneration.current)return;
            if(!sourceCurrent(fresh)){setChanged(true);setScenario({key:scenarioKey,status:'unavailable'});return;}
            const steps=programScenarioSteps(draft,block,fresh.view.plan);
            if(!steps||fresh.view.plan.continuous||typeof session.readProgramScenario!=='function'){
                setScenario({key:scenarioKey,status:'unavailable'});return;
            }
            const result=await session.readProgramScenario({workspaceRevision:fresh.workspaceRevision,steps});
            if(generation!==scenarioGeneration.current)return;
            const exact=exactProgramScenario(result,identity(fresh),steps);
            setScenario({key:scenarioKey,status:exact?'ready':'unavailable',result:exact});
        }catch{if(generation===scenarioGeneration.current)setScenario({key:scenarioKey,status:'unavailable'});}
    }
    async function saveEach(){
        const initial=await read();if(!sourceCurrent(initial)){setBusy('');setChanged(true);setErr('Program changed. Discard and recreate the draft on the current program before saving.');return;}
        let expected=identity(initial),trusted=initial.view.plan;
        const done=[],kept=[],failures=[];
        for(const d of draft){
            const weeks=block.filter(w=>covers(d,w)).reverse();let saved=[],skipped=[];
            for(const w0 of weeks){
                setBusy('Saving '+d.name+' · week '+w0.absoluteWeek+'…');
                const fresh=await read();if(!programDraftSourceMatches(fresh,expected)){skipped.push({w:w0.absoluteWeek,why:'program changed before review'});setChanged(true);continue;}
                const cur=fresh.view.plan.weeks.find(x=>x.id===w0.id),s=cur?.sessions.find(x=>x.dayId===d.dayId),e=s?.exercises.find(x=>x.slotId===d.slotId);
                if(!e){skipped.push({w:w0.absoluteWeek,why:'not in that week'});continue;}
                const t=target(d,w0,e),p=e.prescription;if(!t){skipped.push({w:w0.absoluteWeek,why:'exercise or draft scope changed'});continue;}
                const rx=t.sets!==e.sets||!sameArr(t.reps,p.reps)||t.rir!==p.rir||t.method!==p.progressionMethod,rs=t.rest!==p.restSeconds;
                let fail=null,part=[];
                if(rx){const q={weekId:w0.id,dayId:d.dayId,slotId:d.slotId,sets:t.sets,reps:[...t.reps],rir:t.rir,...(t.method!==p.progressionMethod?{method:t.method}:{})};
                    const r=await reviewAccept({kind:'edit_program_prescription',prescriptionEdit:q},diff=>diff.length===1&&exactProgramEditDiff(diff[0],{prescriptionEdit:q}),expected);
                    if(!r.ok)fail=reason(r);else{expected=r.nextSource;trusted=r.nextPlan;part.push('prescription');}}
                if(!fail&&rs){const r=await reviewAccept({kind:'edit_program_rest',restEdit:{weekId:w0.id,dayId:d.dayId,slotId:d.slotId,restSeconds:t.rest}},
                        diff=>diff.length===1&&exactProgramEditDiff(diff[0],{restEdit:{weekId:w0.id,dayId:d.dayId,slotId:d.slotId,restSeconds:t.rest}}),expected);
                    if(!r.ok)fail=reason(r);else{expected=r.nextSource;trusted=r.nextPlan;part.push('rest');}}
                if(fail&&part.length){saved.push(w0.absoluteWeek);skipped.push({w:w0.absoluteWeek,why:'only '+part.join(' and ')+' saved; '+fail});}
                else if(fail)skipped.push({w:w0.absoluteWeek,why:fail});else saved.push(w0.absoluteWeek);
            }
            saved.sort((a,b)=>a-b);skipped.sort((a,b)=>a.w-b.w);
            if(saved.length)done.push({d,saved});
            if(skipped.length&&saved.length)kept.push({d,skipped});
            failures.push(...skipped.map(x=>({...x,d})));
        }
        const left=remainingProgramDrafts(draft,block,trusted.weeks,(d,w)=>failures.find(x=>x.d===d&&x.w===w.absoluteWeek)?.why);
        source.current=expected;
        setBusy('');setDraft(left);setResult({done,kept,left,atomic:false});await onRefresh?.();
    }
    // One atomic save: the engine's finite batch (2–32 single-week steps, one revision, one
    // Undo). Weeks the fit read says can't change are reported as kept and left out; a step
    // the batch still refuses is reported and dropped, and the rest is reviewed again. The
    // review is accepted only if its diff is exactly the staged steps.
    async function save(){
        setSheet(null);setBusy('Checking…');undoReceipt.current=null;
        const s0=await read(),fresh=s0.view?.plan;
        if(!sourceCurrent(s0)){setBusy('');setChanged(true);setErr('Program changed. Discard and recreate the draft on the current program before saving.');return;}
        const items=[],keptAll=[];
        for(const d of draft)for(const w0 of block.filter(w=>covers(d,w)).reverse()){
            const e=fresh.weeks.find(x=>x.id===w0.id)?.sessions.find(x=>x.dayId===d.dayId)?.exercises.find(x=>x.slotId===d.slotId);
            if(!e){keptAll.push({d,w:w0.absoluteWeek,why:'not in that week'});continue;}
            const t=target(d,w0,e),p=e.prescription,steps=[];
            if(!t){keptAll.push({d,w:w0.absoluteWeek,why:'exercise or draft scope changed'});continue;}
            if(t.sets!==e.sets||!sameArr(t.reps,p.reps)||t.rir!==p.rir||t.method!==p.progressionMethod)
                steps.push({operation:'edit_program_prescription',prescriptionEdit:{weekId:w0.id,dayId:d.dayId,slotId:d.slotId,sets:t.sets,reps:[...t.reps],rir:t.rir,
                    ...(t.method!==p.progressionMethod?{method:t.method}:{})}});
            if(t.rest!==p.restSeconds)steps.push({operation:'edit_program_rest',restEdit:{weekId:w0.id,dayId:d.dayId,slotId:d.slotId,restSeconds:t.rest}});
            if(steps.length)items.push({d,w:w0,steps,t});
        }
        const total=items.reduce((n,x)=>n+x.steps.length,0);
        if(fresh.continuous||total<2||total>32){setBusy('');return saveEach();}
        // Preflight: exact per-week fit of each prescription step (read-only).
        const rx=items.filter(x=>x.steps[0].operation==='edit_program_prescription');
        if(rx.length){const f=await session.readProgramPrescriptionFit({workspaceRevision:s0.workspaceRevision,prescriptionEdits:rx.map(x=>x.steps[0].prescriptionEdit)});
            if(f?.status==='program_prescription_fit_ready')for(const res of f.results)if(res.status==='refused'){const it=rx[res.index];
                keptAll.push({d:it.d,w:it.w.absoluteWeek,why:reason(res)});items.splice(items.indexOf(it),1);}}
        let committed=false,failed=null,trusted=fresh,expected=identity(s0);
        for(let tries=0;tries<8&&items.length;tries++){
            const steps=items.flatMap(x=>x.steps);
            setBusy('Saving '+steps.length+(steps.length===1?' change':' changes')+'…');
            const s=await read();if(!sourceCurrent(s)){failed='Program changed before review';setChanged(true);break;}
            const r=steps.length===1?await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:steps[0].operation,
                    [steps[0].operation==='edit_program_rest'?'restEdit':'prescriptionEdit']:steps[0][steps[0].operation==='edit_program_rest'?'restEdit':'prescriptionEdit']}):
                await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'edit_program_batch',batchEdits:steps});
            if(r?.status!=='operation_review'){
                const idx=r?.detail?.index;
                if(r?.reason==='PROGRAM_BATCH_STEP_UNRESOLVED'&&Number.isInteger(idx)){let k=0;
                    const it=items.find(x=>(k+=x.steps.length)>idx);
                    keptAll.push({d:it.d,w:it.w.absoluteWeek,why:reason({reason:r.detail.reason,detail:r.detail.detail})});items.splice(items.indexOf(it),1);continue;}
                // Plans outside the batch's scope (e.g. older shapes): fall back to week-by-week saving.
                if(/^EXACT_PROGRAM_BATCH_(SCOPE|CATALOG)/.test(String(r?.reason))&&!tries){setBusy('');return saveEach();}
                failed=reason(r);break;}
            const diff=r.proposal?.diff??[];
            const exact=programReviewSourceMatches(r,identity(s),steps.length===1?steps[0].operation:'edit_program_batch')&&diff.length===steps.length&&steps.every((st,i)=>exactProgramEditDiff(diff[i],st));
            if(!exact){failed=why('DIFFERENT_CHANGE');break;}
            const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
            if(a?.status!=='transaction_committed'){failed=why(a?.reason??a?.status);break;}
            rememberUndo(a);committed=true;trusted=r.proposal.plan;expected={planId:trusted.id,planRevision:trusted.revision,workspaceRevision:s.workspaceRevision+1};break;
        }
        const done=[],kept=[];
        for(const d of draft){
            const saved=committed?items.filter(x=>x.d===d).map(x=>x.w.absoluteWeek).sort((a,b)=>a-b):[];
            const skipped=keptAll.filter(x=>x.d===d).map(x=>({w:x.w,why:x.why})).sort((a,b)=>a.w-b.w);
            if(saved.length)done.push({d,saved});
            if(skipped.length&&saved.length)kept.push({d,skipped});
        }
        const left=remainingProgramDrafts(draft,block,trusted.weeks,(d,w)=>keptAll.find(x=>x.d===d&&x.w===w.absoluteWeek)?.why??failed);
        source.current=expected;
        setBusy('');setDraft(left);setResult({done,kept,left,atomic:committed});await onRefresh?.();
    }
    async function structural(label,req,check){
        if(busy||draft.length){setErr('Save or discard your prescription draft before making structural changes.');return false;}
        setBusy(label+'…');const r=await reviewAccept(req,check);setBusy('');
        if(r.ok){setErr('');setSnack(label+' · saved');setResult(null);await onRefresh?.();}else setErr(label+' wasn\'t applied: '+reason(r)+'.');
        return r.ok;
    }
    async function undo(){
        if(busy)return;
        setBusy('Undoing…');const s=await read(),target=undoReceipt.current;
        let r={status:'refused',reason:'UNDO_SOURCE_CHANGED_OR_EXPIRED'};
        if(target&&s.selectedPlanId===target.planId&&!s.selectionLocked){
            const u=await session.readPlanUndo({workspaceRevision:s.workspaceRevision,planId:target.planId});
            if(u?.status==='plan_undo_available'&&u.operationId===target.id&&u.approvalFingerprint===target.fingerprint)
                r=await session.undoPlanSettings({workspaceRevision:s.workspaceRevision,planId:target.planId,operationId:target.id,accepted:true});
        }
        undoReceipt.current=null;setBusy('');
        setSnack(r?.status==='transaction_undone'?(result?.atomic?'Changes undone':'Last change undone'):'Can\'t undo: '+why(r?.reason));
        setResult(null);await onRefresh?.();
    }

    // ---- render ----
    if(!plan||!week||!day)return h('div',{className:'nx-screen'},h(DetailBar,{title:'Edit program',onBack}),
        h(Scroll,null,h(Note,{title:'Nothing left to edit in this block'},'Weeks you\'ve started or finished stay as they were. Edits open again when the next block is planned.')));
    const back=()=>{if(!busy){if(draft.length)setSheet({kind:'leave'});else onBack();}};
    const sub=day.exercises.length+' exercises · '+nowSets+' sets'+(nowSets!==baseSets?' ('+(nowSets>baseSets?'+':'')+(nowSets-baseSets)+')':'')+
        (nowEst===null?' · time estimate unavailable':' · ~'+nowEst+' min'+(baseEst!==null&&nowEst!==baseEst?' ('+(nowEst>baseEst?'+':'')+(nowEst-baseEst)+')':''));
    const openE=open&&day.exercises.find(e=>e.slotId===open);
    return h('div',{className:'nx-screen','data-program-editor':''},
        h(DetailBar,{title:plan.preferences?.name??'Edit program',sub:'Weeks '+block[0].absoluteWeek+'–'+block.at(-1).absoluteWeek+' of this block · history isn\'t changed',onBack:back}),
        h(Scroll,null,
            changed&&h(Note,{tone:'ec',title:'The program changed',actions:[h(OutlineButton,{key:'k',onClick:()=>setChanged(false)},'Keep my edits'),h(OutlineButton,{key:'d',onClick:()=>{setDraft([]);setChanged(false);}},'Discard them')]},
                'Something else updated this program while you were editing. Your edits are still here, but a changed source requires a fresh draft before saving.'),
            err&&h(Note,{tone:'ec',actions:[h(OutlineButton,{key:'x',onClick:()=>setErr('')},'Dismiss')]},err),
            result&&h(ResultCard,{result,onUndo:undo,onDone:()=>setResult(null)}),
            onRewrite&&!draft.length&&h(Note,{title:'Want to change more than targets?',actions:[h(OutlineButton,{key:'r',disabled:!!busy,onClick:onRewrite,'data-rewrite':''},'Change anything')]},'Add, remove, swap or reorder any exercise or day, then save it as a new version.'),
            h(PlanRules,{plan,day,catalog,week}),
            h(SessionGymPreview,{key:JSON.stringify([plan.id,plan.revision,week.id,day.dayId,screen.workspaceRevision]),session,screen,plan,week,day}),
            blocks.length>1&&h(Fragment,null,h(Overline,null,'Training block'),
                h(Chips,{label:'Training block',value:block[0].blockId,onChange:id=>{if(draft.length||busy){setErr('Save or discard this block’s draft before switching blocks.');return;}setBlockId(id);setWi(0);setDi(0);setOpen(null);setSheet(null);},
                    options:blocks.map(ws=>({value:ws[0].blockId,label:phaseTitle(ws[0].phase)+' · weeks '+ws[0].absoluteWeek+'–'+ws.at(-1).absoluteWeek}))})),
            block.length>1&&h(Fragment,null,h(Overline,null,'Showing'),
                h(Chips,{label:'Week',value:week.id,onChange:id=>{if(busy)return;setWi(block.findIndex(w=>w.id===id));setOpen(null);},
                    options:block.map((w,i)=>({value:w.id,label:'Week '+w.absoluteWeek+(i===0?' · next':'')+(w.weekInBlock===block.at(-1).weekInBlock&&/deload/i.test(w.phase??w.kind??'')?' · deload':'')}))})),
            h(Segmented,{label:'Day',value:day.dayId,onChange:id=>{if(busy)return;setDi(week.sessions.findIndex(s=>s.dayId===id));setOpen(null);},
                options:week.sessions.map(s=>({value:s.dayId,label:dayLabel(week,s.dayId)}))}),
            h('div',{style:{fontSize:13,color:over?'var(--e)':'var(--osv)',padding:'0 4px'},'data-day-sum':''},sub+(cap?' of '+cap:'')),
            over&&h('div',{style:{fontSize:12,color:'var(--e)',padding:'0 4px'}},'Over your session length. Weeks where it doesn\'t fit keep their plan when you save. Lower sets or rest elsewhere, or review the session length for this phase.'),
            h(Grp,{label:dayLabel(week,day.dayId)},day.exercises.map((e,i)=>{const c=shown(e),pl=pairLabel(e);
                return h(Li,{key:e.slotId,'data-slot':e.slotId,role:'button',tabIndex:0,onClick:()=>{if(!busy)setOpen(e.slotId);},
                    title:h('span',null,h('span',{className:'num',style:{display:'inline-block',minWidth:28,color:'var(--osv)'}},pl??String(i+1)),exerciseName(screen,e.exerciseId)),
                    sub:c.sets+' × '+range(c.reps)+' · RIR '+c.rir+' · '+fmt(c.rest)+(pl?' · paired':''),
                    trail:c.edited?h('span',{className:'nx-badge',style:{color:'var(--p)',fontWeight:800,fontSize:12}},'EDITED'):owned(e)?h('span',{style:{fontSize:12,color:'var(--osv)'}},'yours'):null});})),
            (plan.ownLifts??[]).some(l=>l.dayId===day.dayId&&week.absoluteWeek>=l.fromWeek)&&h(Grp,{label:'Added by you'},(plan.ownLifts??[]).filter(l=>l.dayId===day.dayId&&week.absoluteWeek>=l.fromWeek).map(l=>
                h(Li,{key:l.slotId,'data-own-lift':l.slotId,role:'button',tabIndex:0,onClick:()=>{if(!busy&&!draft.length)setSheet({kind:'own'});},title:exerciseName(screen,l.exerciseId),
                    sub:(r=>r?r.sets+' × '+range(r.prescription.reps)+' · RIR '+r.prescription.rir+' · '+fmt(r.prescription.restSeconds):l.sets+' sets')(ownLiftRow(plan,week,l,[...EXERCISES,...(screen.personalExerciseLibrary??[]).map(x=>x.entry).filter(Boolean)]))+' · added by you, last in the workout',
                    trail:h('span',{style:{fontSize:12,color:'var(--osv)'}},'yours')}))),
            h('div',{style:{fontSize:12,color:'var(--osv)',padding:'0 4px'}},'"Yours" marks targets you set; the program won\'t change them on its own. Tap an exercise to edit, replace, reorder or pair it.'),
            h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},h(OutlineButton,{disabled:!!draft.length||!!busy,onClick:()=>setSheet({kind:'pair'}),'data-pair':''},'Pair two exercises'),
                h(OutlineButton,{disabled:!!draft.length||!!busy,onClick:()=>setSheet({kind:'topo'}),'data-topo':''},'Add, move or remove'),
                h(OutlineButton,{disabled:!!draft.length||!!busy,onClick:()=>setSheet({kind:'own'}),'data-own-lifts':''},'Add your own lift')),
            draft.length>0&&h('div',{style:{fontSize:12,color:'var(--osv)',padding:'0 4px'}},'Save or discard your edits before adding, moving or removing exercises.'),
            draft.length>0&&h(Note,{title:draft.length+' unsaved '+(draft.length===1?'change':'changes')},draft.map(d=>h('div',{key:d.weekId+':'+d.dayId+':'+d.slotId},describe(d,block,screen,false,tight(d)))))),
        h(Footer,null,h('div',{style:{display:'flex',gap:8}},
            h(OutlineButton,{disabled:!draft.length||!!busy,onClick:()=>setSheet({kind:'discard'})},'Discard'),
            h(Button,{kind:'filled',full:true,disabled:!draft.length||!!busy,onClick:()=>setSheet({kind:'review'}),'data-review':''},
                busy||(draft.length?'Review '+draft.length+(draft.length===1?' change':' changes'):'No changes')))),
        openE&&h(EditSheet,{e:openE,day,week,block,plan,screen,catalog,personal,cur:shown(openE),entry:entry(openE.slotId),i:day.exercises.indexOf(openE),
            onPut:o=>put(openE,o),onScope:sc=>scopeFor(openE.slotId,sc),
            onReset:()=>drop(openE.slotId),onClose:()=>setOpen(null),
            onMove:dir=>{setOpen(null);void structural(exerciseName(screen,openE.exerciseId)+' moved '+(dir<0?'up':'down'),
                {kind:'reorder_exercises',exerciseOrder:{weekId:week.id,dayId:day.dayId,slotId:openE.slotId,direction:dir}});},
            onReplace:()=>{if(draft.length||busy){setErr('Save or discard your prescription draft before replacing exercises.');setOpen(null);return;}setOpen(null);setSheet({kind:'replace',e:openE});},
            onAuto:()=>{setOpen(null);const q={weekId:week.id,dayId:day.dayId,slotId:openE.slotId};void structural(exerciseName(screen,openE.exerciseId)+' back to automatic',
                {kind:'reset_program_prescription',prescriptionReset:q},diff=>diff.length===1&&exactProgramResetDiff(diff[0],q,openE));}}),
        sheet?.kind==='own'&&h(OwnLiftSheet,{session,screen,dayId:day.dayId,dayName:dayLabel(week,day.dayId),onClose:()=>setSheet(null),
            onSaved:async label=>{setSheet(null);setSnack(label);await onRefresh?.();}}),
        sheet?.kind==='topo'&&h(TopologySheet,{session,screen,week,plan,onClose:()=>setSheet(null),
            onApply:(label,edit)=>{setSheet(null);void structural(label,{kind:'edit_program_topology',topologyEdit:edit});}}),
        sheet?.kind==='replace'&&h(ReplaceSheet,{session,screen,week,day,e:sheet.e,onClose:()=>setSheet(null),
            onDone:async (label,a)=>{setSheet(null);rememberUndo(a);drop(sheet.e.slotId);setSnack(label+' · saved');await onRefresh?.();}}),
        sheet?.kind==='pair'&&h(PairSheet,{session,screen,week,block,day,groups,onClose:()=>setSheet(null),
            onPair:opt=>{setSheet(null);void structural('Pair',{kind:'edit_exercise_pair',pairEdit:opt.pairEdit},diff=>JSON.stringify(diff)===JSON.stringify(opt.diff));},
            onUnpair:(g,scope)=>{setSheet(null);void structural('Unpair',{kind:'edit_exercise_pair',pairEdit:{weekId:week.id,scope,action:'remove',dayId:day.dayId,groupId:g.id}});}}),
        sheet?.kind==='review'&&h(Sheet,{title:'Review changes',onClose:()=>setSheet(null)},
            h('div',{style:{display:'flex',flexDirection:'column',gap:10}},fit===null?h('div',{style:{fontSize:13,color:'var(--osv)'}},'Checking each week…'):null,
                draft.map(d=>h('div',{key:d.weekId+':'+d.dayId+':'+d.slotId,style:{fontSize:14}},describe(d,block,screen,true,tight(d),fit?.map?.get(d)))),
                !plan.continuous&&typeof session.readProgramScenario==='function'&&h(Fragment,null,
                    h(OutlineButton,{disabled:!!busy||!sourceCurrent(screen)||shownScenario?.status==='loading',onClick:()=>void compareScenario(),'data-scenario-compare':''},shownScenario?.status==='loading'?'Comparing…':'Compare planned impact'),
                    shownScenario?.status==='unavailable'&&h('div',{role:'status','data-scenario':'unavailable',style:{fontSize:12,color:'var(--osv)'}},'An exact combined scenario is unavailable. Individual changes still require review.'),
                    shownScenario?.status==='ready'&&h('div',{'data-scenario':'ready',style:{fontSize:13,display:'flex',flexDirection:'column',gap:4}},
                        h('b',null,'Audited scenario · not saved'),
                        shownScenario.result.weeks.map(w=>h('div',{key:w.weekId,'data-scenario-week':w.weekId},
                            'Week '+w.absoluteWeek+': '+w.before.workingSets+' → '+w.after.workingSets+' planned sets · '+w.before.auditedPlannedSeconds+' → '+w.after.auditedPlannedSeconds+' s estimated weekly duration',
                            Object.entries(w.delta.directMilliSets).map(([id,n])=>h('div',{key:id},id.slice(7).replace(/_/g,' ')+': '+w.before.directMilliSets[id]/1000+' → '+w.after.directMilliSets[id]/1000+' direct planned sets')),
                            w.capacity.days.map(d=>h('div',{key:'time:'+d.dayId,'data-scenario-capacity':d.dayId},'Day '+d.dayId+': '+d.beforeRemainingSeconds+' → '+d.afterRemainingSeconds+' s remaining in saved time limit')),
                            w.capacity.direct.map(t=>h('div',{key:'target:'+t.id,'data-scenario-target-bound':t.id},t.id.slice(7).replace(/_/g,' ')+': saved target range '+t.min/1000+'–'+t.max/1000+' direct sets')))),
                        h('div',{style:{fontSize:12,color:'var(--osv)'}},'A fresh review is required to save. No training outcome is predicted.'))),
                h('div',{style:{fontSize:12,color:'var(--osv)'}},plan.continuous?'Changes are reviewed one week at a time. Undo reverses the last saved change.':'Eligible finite batches save together with one Undo; other changes save one at a time. You’ll see which weeks were saved or kept.'),
                h(Button,{kind:'filled',full:true,disabled:!!busy||!sourceCurrent(screen)||shownScenario?.status==='loading',onClick:()=>void save(),'data-save':'',style:{flex:'none',minHeight:52}},'Save '+draft.length+(draft.length===1?' change':' changes')))),
        sheet?.kind==='leave'&&h(Sheet,{title:'Leave without saving?',onClose:()=>setSheet(null)},
            h('p',null,draft.length+(draft.length===1?' edit':' edits')+' will be lost.'),
            h('div',{style:{display:'flex',gap:8}},h(OutlineButton,{onClick:()=>{setDraft([]);setSheet(null);onBack();}},'Discard'),h(Button,{kind:'filled',full:true,onClick:()=>setSheet(null)},'Keep editing'))),
        sheet?.kind==='discard'&&h(Sheet,{title:'Discard '+draft.length+(draft.length===1?' change?':' changes?'),onClose:()=>setSheet(null)},
            h('div',{style:{display:'flex',gap:8}},h(OutlineButton,{onClick:()=>setSheet(null)},'Keep'),h(Button,{kind:'filled',full:true,onClick:()=>{setDraft([]);setSheet(null);}},'Discard'))),
        snack&&h(Snackbar,{text:snack,onClose:()=>setSnack(''),...(/ · saved$/.test(snack)?{action:'Undo',onAction:()=>{setSnack('');void undo();}}:{})}));
}

function describe(d,block,screen,long,tight=[],refused){
    const v=d.values,parts=[];
    if(v.sets!=null)parts.push('sets → '+v.sets);if(v.reps)parts.push('reps → '+range(v.reps));if(v.rir!=null)parts.push('RIR → '+v.rir);
    if(v.rest!=null)parts.push('rest → '+fmt(v.rest));if(v.method)parts.push(METHODS[v.method]??words(v.method));
    const w=block.find(x=>x.id===d.weekId),ws=w?(d.scope==='block'?block.filter(x=>block.indexOf(x)>=block.indexOf(w)):[w]):[];
    const scope=!w?'original week unavailable':d.scope==='block'?(ws.length>1?'weeks '+ws[0].absoluteWeek+'–'+ws.at(-1).absoluteWeek:'week '+w.absoluteWeek):'week '+w.absoluteWeek+' only';
    return h(Fragment,null,h('b',null,d.name),' · '+parts.join(' · ')+' · '+scope,
        long&&d.scope==='block'&&(v.sets!=null||v.rir!=null)&&h('div',{style:{fontSize:12,color:'var(--osv)'}},'Sets and RIR shift relative to each week’s starting targets; any zero-RIR floor is shown below.'),
        long&&h('div',{style:{display:'flex',flexDirection:'column',gap:4,marginTop:4,fontSize:12,color:'var(--osv)'}},
            programDraftPreview(d,block).map(p=>h('div',{key:p.weekId,'data-preview-week':p.weekId},
                'Week '+p.week+' · '+words(p.phase)+' · '+(p.status==='unavailable'?'original exercise unavailable':
                    [p.from.sets!==p.to.sets?'sets '+p.from.sets+' → '+p.to.sets:null,
                    !sameArr(p.from.reps,p.to.reps)?'reps '+range(p.from.reps)+' → '+range(p.to.reps):null,
                    p.from.rir!==p.to.rir?'RIR '+p.from.rir+' → '+p.to.rir:null,
                    p.from.rest!==p.to.rest?'rest '+fmt(p.from.rest)+' → '+fmt(p.to.rest):null,
                    p.from.method!==p.to.method?(METHODS[p.from.method]??words(p.from.method))+' → '+(METHODS[p.to.method]??words(p.to.method)):null,
                    p.rirFloored?'effort request limited to 0 RIR':null].filter(Boolean).join(' · ')||'no change requested'))),
            h('div',null,'Requested targets only. The engine checks each week’s phase rules and training limits before saving.')),
        tight.length>0&&h('div',{style:{fontSize:12,color:'var(--e)'}},'Likely too long for your session in week'+(tight.length>1?'s '+tight.join(', '):' '+tight[0])+'. The engine checks the full session before saving.'),
        refused?.length>0&&groupWeeks(refused).map(([w,y])=>h('div',{key:w,style:{fontSize:12,color:'var(--e)'}},'Week'+(w.includes(',')?'s ':' ')+w+' will keep their plan: '+y+'.')),
        d.why&&h('div',{style:{fontSize:12,color:'var(--e)'}},'Not saved: '+d.why));
}

function Stepper({label,value,show=String,onDn,onUp,lock,name,was}){
    return h('div',{style:{display:'flex',alignItems:'center',gap:8,minHeight:48},'data-step':name},
        h('span',{style:{flex:1,fontSize:15}},label,was!=null&&was!==value&&!lock&&h('span',{style:{display:'block',fontSize:12,color:'var(--p)'}},'was '+show(was)),typeof lock==='string'&&h('span',{style:{display:'block',fontSize:12,color:'var(--osv)'}},lock)),
        h('button',{type:'button','aria-label':'Less '+label,disabled:!!lock||!onDn,onClick:onDn,className:'nx-obtn',style:{width:48,height:48,minWidth:48,padding:0,flex:'none',fontSize:20}},'−'),
        h('span',{className:'num',style:{minWidth:56,textAlign:'center',fontSize:17,fontWeight:700}},show(value)),
        h('button',{type:'button','aria-label':'More '+label,disabled:!!lock||!onUp,onClick:onUp,className:'nx-obtn',style:{width:48,height:48,minWidth:48,padding:0,flex:'none',fontSize:20}},'+'));
}

function EditSheet({e,day,week,block,plan,screen,catalog,personal,cur,entry,i,onPut,onScope,onReset,onClose,onMove,onReplace,onAuto}){
    const b=manualProgramPrescriptionBounds(week,day,e,catalog),restOk=programRestEditable(week,day,e,catalog,plan),orderOk=personalExerciseOrderEditable(week,day,e,catalog);
    const lockRx=b?null:(e.reviewedPrescription||e.userOwned?'Already set by you for this week':'Set by the program for this lift');
    const lockRest=restOk?null:'Fixed for this lift';
    const restBounds=e.prescription.role==='hypertrophy_compound'?[150,300]:[90,180];
    const step=(key,v,d,[lo,hi])=>({onDn:v-d>=lo?()=>onPut({[key]:v-d}):null,onUp:v+d<=hi?()=>onPut({[key]:v+d}):null});
    const [lo,hi]=cur.reps,rb=b?.reps??[lo,hi];
    return h(Sheet,{title:exerciseName(screen,e.exerciseId),onClose},
        h('div',{style:{display:'flex',flexDirection:'column',gap:4}},
            lockRx&&h('div',{style:{fontSize:13,color:'var(--osv)'}},lockRx==='Set by the program for this lift'?'Sets, reps and effort for this lift are set by the program (a main lift, percentage or top-set work), so they keep its progression.':lockRx+'. Its other settings stay as reviewed.'),
            b?.effortOnly&&h('div',{style:{fontSize:13,color:'var(--osv)'}},'Peak accessories can be made easier. Sets, reps and progression stay fixed to preserve the taper.'),
            h(Stepper,{name:'sets',label:'Sets',value:cur.sets,was:e.sets,lock:!!lockRx||!!b?.effortOnly,...step('sets',cur.sets,1,b?.sets??[cur.sets,cur.sets])}),
            h(Stepper,{name:'lo',label:'Reps, low',value:lo,was:e.prescription.reps[0],lock:!!lockRx||!!b?.effortOnly,onDn:lo-1>=rb[0]?()=>onPut({reps:[lo-1,hi]}):null,onUp:lo+1<=Math.min(hi,rb[1])?()=>onPut({reps:[lo+1,hi]}):null}),
            h(Stepper,{name:'hi',label:'Reps, high',value:hi,was:e.prescription.reps[1],lock:!!lockRx||!!b?.effortOnly,onDn:hi-1>=Math.max(lo,rb[0])?()=>onPut({reps:[lo,hi-1]}):null,onUp:hi+1<=rb[1]?()=>onPut({reps:[lo,hi+1]}):null}),
            h(Stepper,{name:'rir',label:'Effort (reps in reserve)',value:cur.rir,was:e.prescription.rir,lock:!!lockRx,...step('rir',cur.rir,1,b?.rir??[cur.rir,cur.rir])}),
            h(Stepper,{name:'rest',label:'Rest',value:cur.rest,was:e.prescription.restSeconds,show:fmt,lock:lockRest,...step('rest',cur.rest,15,restBounds)}),
            b?.methods?.length>1&&h(Fragment,null,h(Overline,null,'Progression'),
                h(Chips,{label:'Progression',value:cur.method,onChange:m=>onPut({method:m}),options:b.methods.map(m=>({value:m,label:METHODS[m]??words(m)}))})),
            entry&&h(Fragment,null,h(Overline,null,'Applies to'),
                h(Chips,{label:'Applies to',value:entry.scope,onChange:onScope,options:[{value:'week',label:'Week '+(block.find(w=>w.id===entry.weekId)?.absoluteWeek??week.absoluteWeek)+' only'},
                    {value:'block',label:'From week '+(block.find(w=>w.id===entry.weekId)?.absoluteWeek??week.absoluteWeek)+' to block end'}]})),
            h('div',{style:{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}},
                h(OutlineButton,{onClick:onReplace,'data-replace':''},'Replace…'),
                h(OutlineButton,{disabled:!orderOk||i===0,onClick:()=>onMove(-1)},'Move up'),
                h(OutlineButton,{disabled:!orderOk||i===day.exercises.length-1,onClick:()=>onMove(1)},'Move down'),
                entry&&h(OutlineButton,{onClick:onReset},'Undo my edits'),
                !entry&&e.userOwned&&e.reviewedPrescription&&h(OutlineButton,{onClick:onAuto,'data-auto':''},'Back to automatic')),
            !entry&&e.userOwned&&e.reviewedPrescription&&h('div',{style:{fontSize:12,color:'var(--osv)'}},'Back to automatic hands week '+week.absoluteWeek+'\'s sets, reps and effort back to the program. Rest you set stays.'),
            !orderOk&&h('div',{style:{fontSize:12,color:'var(--osv)'}},'Order is fixed for this lift. Main lifts stay first.'),
            h('div',{style:{fontSize:12,color:'var(--osv)'}},'Sets, reps, effort and rest wait for Review. Replace, move and Back to automatic save right away, each with Undo. Loads keep progressing from what you log.'),
            h(Button,{kind:'filled',full:true,onClick:onClose,style:{flex:'none',minHeight:52,marginTop:8}},'Done')));
}

function ReplaceSheet({session,screen,week,day,e,onClose,onDone}){
    const [alt,setAlt]=useState(null),[rv,setRv]=useState(null),[msg,setMsg]=useState(''),[gear,setGear]=useState(null);
    // The gym may have changed since the program was made: offer only what it can do now.
    useEffect(()=>{let live=true;readDefaultGear(session,screen).then(d=>{if(live)setGear(d?.gear??null);}).catch(()=>{});return ()=>{live=false;};},[session,screen?.workspaceRevision]);
    useEffect(()=>{(async()=>{const s=await session.read();setAlt(await session.readExerciseAlternatives({workspaceRevision:s.workspaceRevision,weekId:week.id,dayId:day.dayId,slotId:e.slotId}));})();},[]);
    const pick=async c=>{setMsg('');const s=await session.read();
        const r=await session.reviewSavedExerciseSwap({workspaceRevision:s.workspaceRevision,weekId:week.id,dayId:day.dayId,slotId:e.slotId,exerciseId:c.exerciseId});
        if(r?.status!=='operation_review'){setMsg(exerciseName(screen,c.exerciseId)+': '+why(r?.reason));return;}setRv({r,c});};
    const accept=async()=>{const a=await session.acceptPlanSettings({accepted:true,fingerprint:rv.r.approvalFingerprint});
        if(a?.status==='transaction_committed')onDone(exerciseName(screen,e.exerciseId)+' → '+exerciseName(screen,rv.c.exerciseId),a);else setMsg('Not replaced: '+why(a?.reason));};
    const [query,update]=useState('');
    const name=exerciseName(screen,e.exerciseId),c=(alt?.candidates??[]).filter(x=>fitsSavedPlan(screen.view?.plan,x,week,day.dayId)&&fitsGear(x.exerciseId,gear));
    const search=exerciseSearch(query,update,c,screen);
    if(rv){const diff=rv.r.proposal?.diff??[],weeks=diff.map(x=>x.week).filter(Boolean),dose=diff.flatMap(x=>x.doseComparison?.ledger??[]).filter(l=>l.delta&&l.id.startsWith('direct.'));
        return h(Sheet,{title:'Replace '+name+'?',onClose},
            h('p',null,exerciseName(screen,rv.c.exerciseId)+' takes its place'+(weeks.length?' in week'+(weeks.length>1?'s '+Math.min(...weeks)+'–'+Math.max(...weeks):' '+weeks[0]):'')+'. Sets stay '+rv.c.preservedWorkingSets+'.'),
            h('p',{style:{fontSize:13,color:'var(--osv)'}},dose.length?'Weekly direct sets change: '+dose.map(l=>words(l.id.slice(7))+' '+(l.delta>0?'+':'')+l.delta/1000).join(', '):'Weekly sets per muscle stay the same.'),
            rv.c.loadTransfer==='REVIEW_SEPARATELY'&&h('p',{style:{fontSize:13,color:'var(--osv)'}},'Its first weight is found from your first sets. Nothing is guessed.'),
            msg&&h(Note,{tone:'ec'},msg),
            h('div',{style:{display:'flex',gap:8}},h(OutlineButton,{onClick:()=>setRv(null)},'Back'),h(Button,{kind:'filled',full:true,onClick:()=>void accept(),'data-accept':''},'Replace')));}
    return h(Sheet,{title:'Replace '+name,onClose},
        !alt?h('p',null,'Finding alternatives…'):alt.status!=='swap_review_ready'?h(Note,null,'Can\'t replace here: '+why(alt.reason)):
        !c.length?h(Note,null,'No alternative trains the same muscles with your equipment.'):
        h(Fragment,null,h('div',{style:{fontSize:13,color:'var(--osv)'}},'Best match first. The replacement keeps the same sets in every unissued week of this block.'),
            search.field,h(Grp,{label:'Alternatives'},search.rows.map(x=>h(Li,{key:x.exerciseId,role:'button',tabIndex:0,onClick:()=>void pick(x),'data-cand':x.exerciseId,
                title:exerciseName(screen,x.exerciseId),sub:x.preservedWorkingSets+' sets · '+(x.history?.exposures?'done '+x.history.exposures+'× on this equipment':'new to you')})))),
        msg&&h(Note,{tone:'ec'},msg));
}

function PairSheet({session,screen,week,block,day,groups,onClose,onPair,onUnpair}){
    const [a,setA]=useState(null),[b,setB]=useState(null),[kind,setKind]=useState(null),[scope,setScope]=useState('block'),[cmp,setCmp]=useState(null);
    const free=day.exercises.filter(e=>!groups.some(g=>g.optionIds.includes(e.slotId)));
    const nm=id=>exerciseName(screen,day.exercises.find(e=>e.slotId===id)?.exerciseId);
    const weekIds=scope==='block'?block.filter(w=>block.indexOf(w)>=block.indexOf(week)).map(w=>w.id):[week.id];
    // Partners come from the engine's compatibility read: only pairs it would accept are offered.
    useEffect(()=>{setB(null);setKind(null);setCmp(null);if(!a)return;let live=true;(async()=>{const s=await session.read();
        const r=await session.readProgramPairCompatibility({workspaceRevision:s.workspaceRevision,weekIds,dayId:day.dayId,slotId:a});if(live)setCmp(r);})();
        return ()=>{live=false;};},[a,scope]);
    const ok=cmp?.status==='planned_pair_compatibility_ready',cands=ok?cmp.candidates.filter(c=>c.eligible):[];
    const opts=cands.find(c=>c.slotId===b)?.options.filter(o=>o.eligible)??[];
    const KIND={superset:'Superset · alternate sets',ordered_sequence:'One after the other'};
    const pick=opts.find(o=>o.kind===kind)??null;
    return h(Sheet,{title:'Pair exercises',onClose},
        groups.length>0&&h(Fragment,null,h(Overline,null,'Paired now'),h(Grp,{label:'Pairs'},groups.map((g,i)=>h(Li,{key:g.id,title:String.fromCharCode(65+i)+' · '+g.optionIds.map(nm).join(' + '),
            sub:g.kind==='superset'?'Superset':'One after the other',trail:h(OutlineButton,{onClick:()=>onUnpair(g,scope)},'Unpair')})))),
        h(Overline,null,'Applies to'),h(Chips,{label:'Applies to',value:scope,onChange:setScope,options:[{value:'week',label:'Week '+week.absoluteWeek+' only'},{value:'block',label:'Rest of block'}]}),
        h(Overline,null,'First'),h(Chips,{label:'First',value:a,onChange:setA,options:free.map(e=>({value:e.slotId,label:exerciseName(screen,e.exerciseId)}))}),
        a&&!cmp&&h('div',{style:{fontSize:13,color:'var(--osv)'}},'Checking which exercises fit with it…'),
        a&&cmp&&!ok&&h(Note,{tone:'ec'},'Can\'t pair here: '+why(cmp.reason)),
        a&&ok&&(cands.length?h(Fragment,null,h(Overline,null,'Second'),
            h(Chips,{label:'Second',value:b,onChange:v=>{setB(v);const o=cands.find(c=>c.slotId===v)?.options.filter(x=>x.eligible)??[];setKind(o[0]?.kind??null);},
                options:cands.map(c=>({value:c.slotId,label:exerciseName(screen,c.exerciseId)}))})):
            h(Note,null,nm(a)+' can\'t be paired with anything on this day (equipment, muscles or rest).')),
        b&&opts.length>0&&h(Fragment,null,h(Overline,null,'How'),h(Chips,{label:'How',value:kind,onChange:setKind,options:opts.map(o=>({value:o.kind,label:KIND[o.kind]??words(o.kind)}))})),
        h(Button,{kind:'filled',full:true,disabled:!pick,onClick:()=>onPair(pick),'data-do-pair':''},'Pair'));
}

// Add / move / remove (finite plans): the engine's options read lists exactly the actions it
// would accept for this block, with their reviewed edit; only those are offered. The read can take
// several seconds, so it runs only when this sheet opens. Each action is reviewed again on tap.
const TOPO_SCOPE={EXACT_UNISSUED_ORDINARY_TOPOLOGY_BLOCK_REQUIRED:'Only before this block has been edited, paired or started.',
    EXACT_EXPLICIT_TOPOLOGY_RECIPE_REQUIRED:'Not available for this kind of program yet.',EXACT_FINITE_TOPOLOGY_SCOPE_REQUIRED:'Not available for this kind of program yet.'};
function TopologySheet({session,screen,week,plan,onClose,onApply}){
    const [o,setO]=useState(null),[add,setAdd]=useState(null),[sets,setSets]=useState(null);
    useEffect(()=>{let live=true;(async()=>{const s=await session.read();
        const r=await session.readProgramTopologyOptions({workspaceRevision:s.workspaceRevision,blockId:week.blockId});if(live)setO(r);})();return ()=>{live=false;};},[]);
    const ok=o?.status==='program_topology_options_ready',dname=id=>dayLabel(week,id);
    const [query,update]=useState('');
    const days=ok?o.days.map(d=>{
        const addCandidates=(d.addCandidates??[]).filter(x=>fitsSavedPlan(plan,x,week,d.dayId));
        return {...d,addCandidates,canAdd:d.canAdd&&addCandidates.length>0};
    }):[];
    const search=exerciseSearch(query,v=>{update(v);setSets(null);},add?.addCandidates??[],screen);
    const any=days.some(d=>d.canAdd||d.slots?.some(x=>x.canRemove||x.destinations?.some(y=>y.eligible)));
    return h(Sheet,{title:'Add, move or remove',onClose},
        !o?h('p',{style:{color:'var(--osv)'}},'Checking what fits this block… this can take a few seconds.'):
        !ok||!any?h(Note,null,!ok?'Can\'t change exercises here: '+(TOPO_SCOPE[o.reason]??why(o.reason)):(TOPO_SCOPE[o.scopeReason]??'Nothing can be added, moved or removed in this block without breaking its volume or time limits.')):
        h(Fragment,null,
            h('div',{style:{fontSize:13,color:'var(--osv)'}},'Applies to every week of this block. Only changes that keep the block within its volume and time limits are shown.'),
            days.map(d=>h(Grp,{key:d.dayId,label:dname(d.dayId)},[
                ...(d.slots??[]).flatMap(x=>{const mv=(x.destinations??[]).filter(y=>y.eligible);if(!x.canRemove&&!mv.length)return [];
                    return [h(Li,{key:x.slotId,title:exerciseName(screen,x.exerciseId),'data-topo-slot':x.slotId,
                        trail:h('span',{style:{display:'flex',gap:6,flexWrap:'wrap',justifyContent:'flex-end'}},
                            ...mv.map(y=>h(OutlineButton,{key:y.dayId,onClick:()=>onApply(exerciseName(screen,x.exerciseId)+' moved to '+dname(y.dayId),y.topologyEdit),'data-topo-move':y.dayId},'Move to '+dname(y.dayId))),
                            x.canRemove&&h(OutlineButton,{key:'rm',onClick:()=>onApply(exerciseName(screen,x.exerciseId)+' removed',x.remove.topologyEdit),'data-topo-rm':''},'Remove'))})];}),
                d.canAdd&&h(Li,{key:'add',role:'button',tabIndex:0,title:'Add an exercise',sub:d.addCandidates.length+' fit this day',onClick:()=>{setAdd(d);setSets(null);update("");},'data-topo-add':d.dayId})])),
            add&&h(Fragment,null,h(Overline,null,'Add to '+dname(add.dayId)),
                search.field,h(Grp,{label:'Exercises that fit'},search.rows.map(c=>h(Li,{key:c.slotId,role:'button',tabIndex:0,'data-topo-cand':c.exerciseId,
                    title:exerciseName(screen,c.exerciseId),sub:c.allowedSets.length===1?c.allowedSets[0]+' sets':c.allowedSets.join(' / ')+' sets',
                    trail:sets?.slotId===c.slotId?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null,
                    onClick:()=>setSets({slotId:c.slotId,exerciseId:c.exerciseId,n:c.allowedSets[0],allowed:c.allowedSets})}))),
                sets&&sets.allowed.length>1&&h(Chips,{label:'Sets',value:sets.n,onChange:n=>setSets({...sets,n}),options:sets.allowed.map(n=>({value:n,label:n+' sets'}))}),
                h(Button,{kind:'filled',full:true,disabled:!sets,'data-topo-do-add':'',
                    onClick:()=>onApply(exerciseName(screen,sets.exerciseId)+' added to '+dname(add.dayId),{action:'add',blockId:week.blockId,dayId:add.dayId,exerciseId:sets.exerciseId,sets:sets.n,slotId:sets.slotId})},
                    sets?'Add '+exerciseName(screen,sets.exerciseId)+' · '+sets.n+' sets':'Pick an exercise'))));
}

// Your own lifts (rewrite-engine/own-lifts.mjs): lifts added to a day by hand,
// such as neck work, kept beside the engine's weeks. They join that day's
// workout from the next week not yet done, keep through Refresh, Optimize and
// Restart, and are never refused for length: the sheet shows how long the day
// becomes against the session length, and the lifter decides.
const ownWhy={OWN_LIFT_ALREADY_ADDED:'It\'s already added to this day.',LIFT_ALREADY_ON_THIS_DAY:'This day already has it.',
    OWN_LIFT_EXERCISE_NOT_ALLOWED:'A lift you made without a catalog lift under it, or from a barbell or bodyweight lift, is added in a workout instead.',OWN_LIFT_NOT_IN_GYM:'Your gym doesn\'t have the equipment for it.',
    OWN_LIFT_LIMIT_REACHED:'This program already has 64 of your own lifts.',PROGRAM_FINISHED:'Every week of this program is done.',ACTIVE_WORKOUT_LOCK:'Finish or discard the workout in progress first.'};
function OwnLiftSheet({session,screen,dayId,dayName,onClose,onSaved}){
    const [own,setOwn]=useState(null),[opts,setOpts]=useState(null),[query,setQuery]=useState(''),[pick,setPick]=useState(null),[sets,setSets]=useState(3);
    const [rv,setRv]=useState(null),[busy,setBusy]=useState(false),[err,setErr]=useState('');
    useEffect(()=>{let live=true;(async()=>{const [a,b]=await Promise.all([ownLiftsOf(session),ownLiftOptionsOf(session,{dayId})]);if(live){setOwn(a);setOpts(b);}})();return ()=>{live=false;};},[]);
    useEffect(()=>{if(!pick){setRv(null);return;}let live=true;setRv(null);
        (async()=>{const r=await reviewOwnLiftOf(session,{action:'add',dayId,exerciseId:pick,sets});if(live)setRv(r);})();return ()=>{live=false;};},[pick,sets]);
    const lifts=own?.days?.find(d=>d.dayId===dayId)?.lifts??[];
    const rows=(opts?.options??[]).filter(o=>o.name.toLowerCase().includes(query.toLowerCase().trim())).slice(0,40);
    const save=async(edit,label)=>{setBusy(true);setErr('');const r=await saveOwnLiftOf(session,edit);setBusy(false);
        if(r.status==='own_lift_saved')onSaved(label);else setErr(ownWhy[r.reason]??'Not saved: '+String(r.reason??'').toLowerCase().replace(/_/g,' ')+'.');};
    const weeks=rv?.status==='own_lift_review'?rv.weeks:[];
    const over=weeks.filter(w=>w.limitMinutes!==null&&w.afterMinutes>w.limitMinutes);
    const span=ws=>ws.length?(ws[0].absoluteWeek===ws.at(-1).absoluteWeek?'week '+ws[0].absoluteWeek:'weeks '+ws[0].absoluteWeek+'–'+ws.at(-1).absoluteWeek):'';
    const first=weeks[0];
    return h(Sheet,{title:'Your own lifts · '+dayName,onClose},
        !own||!opts?h('p',{style:{color:'var(--osv)'}},'Reading this program…'):h(Fragment,null,
            h('div',{style:{fontSize:13,color:'var(--osv)'}},'Lifts you add join this day\'s workout from the next week not yet done, after the program\'s lifts. They keep through Refresh, Optimize and Restart. A deload week takes half the sets.'),
            err&&h(Note,{tone:'ec'},err),
            lifts.length>0&&h(Grp,{label:'Added to this day'},lifts.map(l=>h(Li,{key:l.slotId,'data-own-row':l.slotId,title:l.name,
                sub:l.next?l.next.sets+' × '+range(l.next.reps)+' · RIR '+l.next.rir+' · '+fmt(l.next.restSeconds)+' rest':l.sets+' sets',
                trail:h(OutlineButton,{disabled:busy||!own.editable,onClick:()=>void save({action:'remove',slotId:l.slotId},l.name+' removed'),'data-own-remove':l.slotId},'Remove')}))),
            !own.editable?h(Note,null,'Lifts can be added when no workout is in progress and the program has weeks left.'):h(Fragment,null,
                h(Overline,null,'Add a lift'),
                h('label',{style:{display:'grid',gap:6}},'Search · '+rows.length+(rows.length===40?'+':''),
                    h('input',{type:'search',placeholder:'Exercise name, like neck',value:query,onChange:e=>{setQuery(e.target.value);},'data-own-search':'',
                        style:{background:'var(--sch)',color:'var(--os)',fontSize:16,borderRadius:16,padding:12,minHeight:48}})),
                h(Grp,{label:'Lifts your gym has'},rows.map(o=>h(Li,{key:o.exerciseId,role:'button',tabIndex:0,'data-own-cand':o.exerciseId,title:o.name,
                    sub:[o.mine?'Your lift':null,o.muscles.map(m=>m.replace(/_/g,' ')).join(', '),o.barbellLimitText??null].filter(Boolean).join(' · ')||null,onClick:()=>setPick(o.exerciseId),
                    trail:pick===o.exerciseId?h('span',{style:{color:'var(--p)',fontWeight:800}},'✓'):null}))),
                pick&&h(Chips,{label:'Sets',value:sets,onChange:setSets,options:[1,2,3,4,5,6].map(n=>({value:n,label:n+(n===1?' set':' sets')}))}),
                pick&&!rv&&h('p',{style:{color:'var(--osv)'}},'Checking the day\'s length…'),
                rv?.status==='own_lift_refused'&&h(Note,{tone:'ec'},ownWhy[rv.reason]??'Can\'t add it: '+String(rv.reason??'').toLowerCase().replace(/_/g,' ')+'.'),
                first&&h('div',{'data-own-length':'',style:{fontSize:13,color:over.length?'var(--e)':'var(--osv)'}},
                    dayName+' goes from about '+first.beforeMinutes+' to '+first.afterMinutes+' min'+(first.limitMinutes!==null?' (session length '+first.limitMinutes+' min)':'')+' in week '+first.absoluteWeek+'.'+
                    (over.length?' It runs past your session length in '+span(over)+'. You can still add it.':'')),
                rv?.barbellLimitText&&h('div',{'data-own-barbell':'',style:{fontSize:13,color:'var(--e)'}},rv.barbellLimitText+' You can still add it.'),
                h(Button,{kind:'filled',full:true,disabled:busy||rv?.status!=='own_lift_review','data-own-add':'',
                    onClick:()=>void save({action:'add',dayId,exerciseId:pick,sets},rv.name+' added to '+dayName)},
                    rv?.status==='own_lift_review'?'Add '+rv.name+' · '+sets+(sets===1?' set':' sets'):'Pick a lift'))));
}

const groupWeeks=list=>{const m=new Map();for(const x of list)m.set(x.why,[...(m.get(x.why)??[]),x.w]);return [...m].map(([y,ws])=>[ws.join(', '),y]);};
function ResultCard({result,onUndo,onDone}){
    const {done,kept,left}=result,n=done.length;
    return h(Note,{title:n?n+(n===1?' change saved':' changes saved'):'Nothing saved',
        actions:[n?h(OutlineButton,{key:'u',onClick:onUndo,'data-undo':''},result.atomic?'Undo all':'Undo last'):null,h(OutlineButton,{key:'d',onClick:onDone},'Done')].filter(Boolean)},
        done.map(x=>h('div',{key:'s'+x.d.weekId+':'+x.d.dayId+':'+x.d.slotId},'✓ '+x.d.name+' · week'+(x.saved.length>1?'s '+x.saved.join(', '):' '+x.saved[0]))),
        kept.map(x=>h('div',{key:'k'+x.d.weekId+':'+x.d.dayId+':'+x.d.slotId,style:{color:'var(--osv)'}},x.d.name+': '+groupWeeks(x.skipped).map(([w,y])=>'week'+(w.includes(',')?'s ':' ')+w+' not fully saved ('+y+')').join('; '))),
        left.length>0&&h('div',{style:{color:'var(--e)'}},left.length+(left.length===1?' change wasn\'t':' changes weren\'t')+' saved and '+(left.length===1?'is':'are')+' still in your draft.'),
        n>0&&!result.atomic&&h('div',{style:{fontSize:12,color:'var(--osv)',marginTop:4}},'Undo reverses the most recent saved operation only.'));
}
