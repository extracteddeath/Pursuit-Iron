// Workout detail — board Session (from Progress → History). Shows a finished
// workout from readHistory; corrections are reviewed and accepted one set at a
// time (reviewHistoryCorrection → acceptHistoryCorrection), so records, e1RM
// and next loads recompute from the corrected sets. The workout note uses
// readWorkoutNotes / saveWorkoutNote. Deleting a workout has no engine
// command yet (ENGINE-HANDOFF), so that button is hidden.
import {Adapter} from '../board.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';
import {setPendingCorrections} from '../models/history-edit.mjs';
import {recapVolume,recapVolumeDisplay} from '../models/recap-volume.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';

const e1=(w,r)=>r<=10&&w>0?Math.round(r===1?w:w*(30+r)/30):0;
const num=n=>Number.isInteger(n)?String(n):String(Number(Number(n).toFixed(2)));

export class SessionAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={edits:{},note:null};this.hist=null;this.notes=null;}
    mount(){void this.load();}
    async load(){
        const id=this.ctx.params?.workoutId;
        // Exact history, notes and removal preflight share one workspace revision.
        const result=await this.fetch(async rev=>{
            const h=await this.session.readHistory({workspaceRevision:rev,limit:1,...(id?{filter:{workoutId:id}}:{})});
            if(h?.status!=='training_history_ready')return h;
            const w=h.workouts?.[0];
            if(!w||id&&w.workoutId!==id)return {...h,workouts:[],notes:null,removal:null};
            const n=await this.session.readWorkoutNotes({workspaceRevision:rev,workoutId:w.workoutId});
            if(n?.reason==='TRAINING_COMMAND_PENDING'||/STALE/.test(String(n?.reason??'')))return n;
            const rm=this.session.reviewFinishedWorkoutRemovalPreflight?await this.session.reviewFinishedWorkoutRemovalPreflight({
                workspaceRevision:rev,workoutId:w.workoutId,workoutRevision:w.revision}):null;
            if(rm?.reason==='TRAINING_COMMAND_PENDING'||/STALE/.test(String(rm?.reason??'')))return rm;
            const after=await this.session.read();
            if(after?.workspaceRevision!==rev)return {status:'stale',reason:'HISTORY_VIEW_STALE'};
            return {...h,notes:n?.status==='workout_notes_ready'?n:null,removal:rm};
        });
        if(id!==this.ctx.params?.workoutId)return;
        this.hist=result?.status==='training_history_ready'?result:null;
        this.err=this.hist?null:result?.reason??result?.status??'HISTORY_UNAVAILABLE';
        this.notes=this.hist?.notes??null;this.rm=this.hist?.removal??null;
        this.forceUpdate();
    }
    async remove(w){
        const rv=await this.run(()=>this.session.reviewFinishedWorkoutRemoval({workspaceRevision:this.screen.workspaceRevision,workoutId:w.workoutId,workoutRevision:w.revision}),{refresh:false});
        if(rv?.status!=='finished_workout_removal_review'){this.setState({del:false});this.snack('Can’t delete · '+String(rv?.reason??'').toLowerCase().replace(/_/g,' '));return;}
        const r=await this.run(()=>this.session.acceptFinishedWorkoutRemoval({fingerprint:rv.approvalFingerprint,accepted:true}));
        if(!['finished_workout_removed','finished_workout_removal_already_applied'].includes(r?.status)){this.setState({del:false});this.snack('Not deleted · '+String(r?.reason??'').toLowerCase().replace(/_/g,' '));return;}
        this.ctx.go('HistoryList',{removed:r.receipt?.operationId??''});
    }
    workout(){const id=this.ctx.params?.workoutId;return (this.hist?.workouts??[]).find(w=>!id||w.workoutId===id)??null;}
    async undoCorr(w,u){
        const st=this.state;
        if(!st.undoRv){
            const rv=await this.run(()=>this.session.reviewHistoryCorrectionUndo({workspaceRevision:this.screen.workspaceRevision,workoutId:w.workoutId,workoutRevision:w.revision,sourceEventId:u.sourceEventId}),{refresh:false});
            if(!rv?.approvalFingerprint){this.snack('Can’t undo · '+String(rv?.reason??rv?.status??'').toLowerCase().replace(/_/g,' '));return;}
            this.setState({undoRv:rv});return;
        }
        const r=await this.run(()=>this.session.acceptHistoryCorrection({fingerprint:st.undoRv.approvalFingerprint,accepted:true}));
        this.setState({undoRv:null});
        if(/unresolved|refus/.test(r?.status??'')){this.snack('Not undone · '+String(r?.reason??'').toLowerCase().replace(/_/g,' '));return;}
        await this.load();this.snack('Correction undone');
    }
    renderVals(){
        const st=this.state,w=this.workout(),s=this.screen;
        if(!w)return {title:this.hist?'Workout not found':this.err?'History unavailable':'Loading…',sub:'',lifts:[],stats:[],corrected:false,delOn:false,showDel:false,confirmDel:false};
        const plan=s.view?.plan?.id===w.planId?s.view?.plan:null,ses=plan?.weeks?.find(x=>x.id===w.weekId)?.sessions?.find(x=>x.dayId===w.dayId);
        const work=w.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual);
        const bySlot=new Map();for(const r of work){if(!bySlot.has(r.identity.slotId))bySlot.set(r.identity.slotId,[]);bySlot.get(r.identity.slotId).push(r);}
        // Records come from the engine's recap evidence (scoped to equipment), not a UI estimate.
        const scope=r=>JSON.stringify(['exerciseId','gymId','equipmentInstanceId','attachmentId'].map(k=>r.identity[k]).concat(r.actual.unit));
        const recs=new Map((w.recapEvidence?.records?.groups??[]).map(g=>[g.scope,g.metrics]));
        const recordScopes=new Set();
        const volume=recapVolumeDisplay(recapVolume(work,id=>EXERCISES.find(e=>e.id===id)));
        const MET={estimated1RM:'e1RM',heaviestLoad:'heaviest',totalReps:'total reps',workingSets:'working sets'};
        const recTxt=(m,unit)=>{const count=['totalReps','workingSets'].includes(m.metric)||m.metric.startsWith('repsAtLoad:');
            const [kind,key]=m.metric.split(':');const name=kind==='repsAtLoad'?'reps at '+num(Number(key)/100)+' '+unit:kind==='loadAtReps'?'load for '+key+' reps':MET[m.metric]??m.metric;
            return name+' '+(count?m.value:num(m.value/100)+' '+unit);};
        let changed=0;
        const val=(r,k)=>st.edits[r.id]?.[k]??(k==='w'?num(r.actual.load):String(r.actual.reps));
        const lifts=[...bySlot.values()].map(rows=>{
            const id=rows[0].identity.exerciseId;
            const ms=[...new Map(rows.map(r=>[scope(r),r])).values()].flatMap(r=>{
                const key=scope(r),metrics=(recs.get(key)??[]).filter(m=>m.metric!=='workingSets');
                if(metrics.length)recordScopes.add(key);
                return metrics.map(m=>({m,unit:r.actual.unit}));});
            return {n:w.customExerciseNames?.[rows[0].identity.slotId]??exerciseName(s,id),pr:ms.length?'PR · '+recTxt(ms[0].m,ms[0].unit):'',ampOn:false,ampRows:[],
                sets:rows.map((r,si)=>{const c=val(r,'w')!==num(r.actual.load)||val(r,'r')!==String(r.actual.reps);if(c)changed++;
                    const set=(k,v)=>this.setState({edits:{...st.edits,[r.id]:{...st.edits[r.id],[k]:v}}});
                    return {k:si+1,w:val(r,'w'),r:val(r,'r'),rir:'RIR '+(r.actual.rir??'–'),note:c?'was '+r.actual.reps+' × '+num(r.actual.load)+' '+r.actual.unit:r.actual.unit,noteFg:'var(--p)',bg:c?'var(--tc)':'transparent',
                        setW:e=>set('w',e.target.value.replace(/[^0-9.]/g,'')),setR:e=>set('r',e.target.value.replace(/[^0-9]/g,''))};})};
        });
        const prs=recordScopes.size;
        const dur=w.recapEvidence?.duration?.durationMs;
        const gym=Object.values(w.equipmentLabelsByRowId??{})[0]?.gymLabel;
        const save=async()=>{
            for(const [rowId,ed] of Object.entries(st.edits)){
                const row=w.rows.find(r=>r.id===rowId);if(!row)continue;
                const load=Number(ed.w??row.actual.load),reps=Number(ed.r??row.actual.reps);
                if(load===row.actual.load&&reps===row.actual.reps)continue;
                const rv=await this.run(()=>this.session.reviewHistoryCorrection({workspaceRevision:this.screen.workspaceRevision,workoutId:w.workoutId,workoutRevision:w.revision,rowId,
                    actual:{...row.actual,load,reps}}),{refresh:false});
                if(!rv?.approvalFingerprint){this.snack('Not corrected · '+String(rv?.reason??rv?.status??'').toLowerCase().replace(/_/g,' '));return;}
                const r=await this.run(()=>this.session.acceptHistoryCorrection({fingerprint:rv.approvalFingerprint,accepted:true}));
                if(/unresolved|refus/.test(r?.status??'')){this.snack('Not corrected · '+String(r?.reason??'').toLowerCase().replace(/_/g,' '));return;}
                await this.load();
            }
            this.setState({edits:{}});this.snack('Corrections saved');
        };
        const note=this.notes?.notes?.[0];
        const saveNote=async()=>{
            const text=(st.note??'').trim();if(st.note===null||text===(note?.text??''))return;
            const r=await this.run(()=>this.session.saveWorkoutNote({workspaceRevision:this.screen.workspaceRevision,workoutId:w.workoutId,
                ...(note?{noteId:note.id,noteRevision:note.revision,action:text?'edit':'delete'}:{action:'create'}),text}));
            if(/unresolved|refus/.test(r?.status??''))this.snack('Note not saved');else{this.snack('Note saved');void this.load();}
        };
        return {
            title:ses?sessionTitle(ses):w.planName??(w.freestyle?'Quick workout':this.hist?.historyPlans?.find(p=>p.id===w.planId)?.name??'Workout'),
            sub:[new Date(w.finishedAt).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'}),dur>=60000?Math.round(dur/60000)+' min':null,gym].filter(Boolean).join(' · '),
            stats:[{v:String(work.length),l:'working sets'},{v:volume.heroValue,l:volume.heroLabel},{v:String(prs),l:prs===1?'PR':'PRs'}],
            volumeDetail:volume.detail,
            lifts,corrected:changed>0,corrTxt:changed+(changed===1?' set changed.':' sets changed.')+' Records, e1RM and next loads recompute from the corrected sets; the original entry is kept.',
            // Corrections are reviewed on HistoryEdit (consequences first, then an explicit Save).
            saveCorr:()=>{if(!setPendingCorrections(w.workoutId,st.edits,{workoutRevision:w.revision,workspaceRevision:this.hist.workspaceRevision})){this.snack('Reopen workout before editing');return;}this.ctx.go('HistoryEdit',{workoutId:w.workoutId});},discard:()=>this.setState({edits:{}}),ampCorr:false,
            noteTxt:st.note??note?.text??'',setNote:e=>this.setState({note:e.target.value}),saveNote:()=>void saveNote(),
            // Latest correction undo: engine-offered only (historyCorrectionUndo), reviewed, appends the exact inverse.
            ...(()=>{const u=w.historyCorrectionUndo,row=u&&w.rows.find(r=>r.id===u.rowId);
                const nm=row?exerciseName(s,row.identity.exerciseId)+' set '+(w.rows.filter(r=>r.identity.exerciseId===row.identity.exerciseId&&r.kind===row.kind).indexOf(row)+1):'a set';
                return {undoOn:!!u?.mayReview,undoLbl:st.undoRv?'Confirm undo':'Undo',
                    undoTxt:st.undoRv?'Puts '+nm+' back as it was. '+(st.undoRv.correction?.priorIssuancePreserved!==false?'Later sessions already issued stay as issued.':'')
                        :'Last correction · '+nm+(u?.at?', '+new Date(u.at).toLocaleDateString('en-US',{month:'short',day:'numeric'}):''),
                    undo:()=>void this.undoCorr(w,u)};})(),
            ...(()=>{const ok=this.rm?.status==='finished_workout_removal_preflight_ready';
                return {delOn:ok,showDel:ok&&!st.del,confirmDel:ok&&!!st.del,askDel:()=>this.setState({del:!st.del}),doDel:()=>void this.remove(w),
                    delTxt:'Delete this workout? '+(prs?'Its '+prs+(prs===1?' PR':' PRs')+' and the':'The')+' records it set are recalculated from what’s left. You can undo this from History until you change anything else.',
                    delNoteOn:!!this.rm&&!ok,delNote:({REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED:'Can’t be deleted yet: your program may have used it.',REMOVAL_LATER_WORKOUT_DEPENDENCY:'Only your most recent workout can be deleted; later workouts build on this one.'})[this.rm?.reason]??'Only your latest workout outside a program can be deleted for now.'};})()
        };
    }
}
