// Workout detail — board Session (from Progress → History). Shows a finished
// workout from readHistory; corrections are reviewed and accepted one set at a
// time (reviewHistoryCorrection → acceptHistoryCorrection), so records, e1RM
// and next loads recompute from the corrected sets. The workout note uses
// readWorkoutNotes / saveWorkoutNote. Deleting a workout has no engine
// command yet (ENGINE-HANDOFF), so that button is hidden.
import {Adapter} from '../board.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';
import {setPendingCorrections} from '../models/history-edit.mjs';

const e1=(w,r)=>r<=10&&w>0?Math.round(r===1?w:w*(30+r)/30):0;
const num=n=>Number.isInteger(n)?String(n):String(Number(Number(n).toFixed(2)));

export class SessionAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={edits:{},note:null};this.hist=null;this.notes=null;}
    mount(){void this.load();}
    async load(){
        const id=this.ctx.params?.workoutId;
        // Recent history is the PR baseline; an older workout opened by id is fetched on its own.
        const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50}));
        this.hist=h?.status==='training_history_ready'?h:null;
        if(this.hist&&id&&!this.hist.workouts.some(w=>w.workoutId===id)){
            const one=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:1,filter:{workoutId:id}}));
            if(one?.status==='training_history_ready')this.hist={...this.hist,workouts:[...this.hist.workouts,...one.workouts]};
        }
        const w=this.workout();
        if(w){const n=await this.fetch(rev=>this.session.readWorkoutNotes({workspaceRevision:rev,workoutId:w.workoutId}));this.notes=n?.status==='workout_notes_ready'?n:null;}
        // Deletion is offered only where the engine's read-only preflight passes (latest standalone workout, no program).
        this.rm=w&&this.session.reviewFinishedWorkoutRemovalPreflight?await this.fetch(rev=>this.session.reviewFinishedWorkoutRemovalPreflight({workspaceRevision:rev,workoutId:w.workoutId,workoutRevision:w.revision})):null;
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
        if(!w)return {title:this.hist?'Workout not found':'Loading…',sub:'',lifts:[],stats:[],corrected:false,delOn:false,showDel:false,confirmDel:false};
        const plan=s.view?.plan,ses=plan?.weeks?.find(x=>x.id===w.weekId)?.sessions?.find(x=>x.dayId===w.dayId);
        const work=w.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual);
        const bySlot=new Map();for(const r of work){if(!bySlot.has(r.identity.slotId))bySlot.set(r.identity.slotId,[]);bySlot.get(r.identity.slotId).push(r);}
        // Records come from the engine's recap evidence (scoped to equipment), not a UI estimate.
        const recs=new Map();for(const g of w.recapEvidence?.records?.groups??[]){let id;try{id=JSON.parse(g.scope)[0];}catch{continue;}recs.set(id,[...(recs.get(id)??[]),...g.metrics]);}
        const unitOf=w.rows.find(r=>r.actual)?.actual.unit??'lb';
        const MET={estimated1RM:'e1RM',heaviestLoad:'heaviest',totalReps:'total reps',workingSets:'working sets'};
        const recTxt=m=>{const count=['totalReps','workingSets'].includes(m.metric)||m.metric.startsWith('repsAtLoad:');
            const [kind,key]=m.metric.split(':');const name=kind==='repsAtLoad'?'reps at '+num(Number(key)/100):kind==='loadAtReps'?'load for '+key+' reps':MET[m.metric]??m.metric;
            return name+' '+(count?m.value:num(m.value/100)+' '+unitOf);};
        let vol=0,prs=0,changed=0;
        const val=(r,k)=>st.edits[r.id]?.[k]??(k==='w'?num(r.actual.load):String(r.actual.reps));
        const lifts=[...bySlot.values()].map(rows=>{
            const id=rows[0].identity.exerciseId;
            const ms=(recs.get(id)??[]).filter(m=>m.metric!=='workingSets');if(ms.length)prs++;
            return {n:exerciseName(s,id),pr:ms.length?'PR · '+recTxt(ms[0]):'',ampOn:false,ampRows:[],
                sets:rows.map((r,si)=>{const c=val(r,'w')!==num(r.actual.load)||val(r,'r')!==String(r.actual.reps);if(c)changed++;
                    vol+=Number(val(r,'w'))*Number(val(r,'r'));
                    const set=(k,v)=>this.setState({edits:{...st.edits,[r.id]:{...st.edits[r.id],[k]:v}}});
                    return {k:si+1,w:val(r,'w'),r:val(r,'r'),rir:'RIR '+(r.actual.rir??'–'),note:c?'was '+r.actual.reps+' × '+num(r.actual.load):'',noteFg:'var(--p)',bg:c?'var(--tc)':'transparent',
                        setW:e=>set('w',e.target.value.replace(/[^0-9.]/g,'')),setR:e=>set('r',e.target.value.replace(/[^0-9]/g,''))};})};
        });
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
            title:ses?sessionTitle(ses):'Workout',
            sub:[new Date(w.finishedAt).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'}),dur>=60000?Math.round(dur/60000)+' min':null,gym].filter(Boolean).join(' · '),
            stats:[{v:String(work.length),l:'working sets'},{v:(vol>=1000?Math.round(vol/100)/10+'k':String(Math.round(vol))),l:(work[0]?.actual.unit??'lb')+' moved'},{v:String(prs),l:prs===1?'PR':'PRs'}],
            lifts,corrected:changed>0,corrTxt:changed+(changed===1?' set changed.':' sets changed.')+' Records, e1RM and next loads recompute from the corrected sets; the original entry is kept.',
            // Corrections are reviewed on HistoryEdit (consequences first, then an explicit Save).
            saveCorr:()=>{setPendingCorrections(w.workoutId,st.edits);this.ctx.go('HistoryEdit',{workoutId:w.workoutId});},discard:()=>this.setState({edits:{}}),ampCorr:false,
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
