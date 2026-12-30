// Edit a logged workout — board HistoryEdit (spec board), params {workoutId}.
// Session hands over the changed sets (models/history-edit.mjs). Each change is
// reviewed with reviewHistoryCorrection first so the consequences show before
// anything is saved (later workouts recalculated, a new PR, issued sessions
// kept as issued). Save accepts them one at a time, re-reviewing each against
// the current state. The original entry stays in history.
// Deleting a workout has no engine command (ENGINE-HANDOFF), so it isn't offered.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {exerciseName,sessionTitle} from '../models/today.mjs';
import {pendingCorrections,clearPendingCorrections,historyCorrectionDraft,matchesPendingCorrections} from '../models/history-edit.mjs';

const num=n=>Number.isInteger(n)?String(n):String(Number(Number(n).toFixed(2)));
const words=plainReason;

export class HistoryEditAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={reviews:null,msg:null,saving:false,toast:''};this.w=null;this.sourceWorkspaceRevision=null;this.reviewRevision=null;this.reviewedDraft=null;this.draftGeneration=pendingCorrections.generation;this.disposed=false;}
    mount(){this.disposed=false;void this.load();}
    unmount(){this.disposed=true;}
    ownsDraft(){return !this.disposed&&this.draftGeneration===pendingCorrections.generation;}
    changes(){
        const w=this.w;if(!this.ownsDraft()||!matchesPendingCorrections(w,this.sourceWorkspaceRevision))return [];
        return Object.entries(pendingCorrections.edits).map(([rowId,ed])=>{const row=w.rows.find(r=>r.id===rowId);if(!row?.actual)return null;
            const draft=historyCorrectionDraft(row.actual,ed);
            if(draft.reason)return {row,actual:row.actual,invalid:draft.reason};
            return draft.actual.load===row.actual.load&&draft.actual.reps===row.actual.reps?null:{row,actual:draft.actual};}).filter(Boolean);
    }
    async review(c){
        if(!this.ownsDraft())return {status:'history_correction_unresolved',reason:'CORRECTION_DRAFT_REPLACED'};
        if(c.invalid)return {status:'history_correction_unresolved',reason:c.invalid};
        return this.run(()=>!this.ownsDraft()?{status:'history_correction_unresolved',reason:'CORRECTION_DRAFT_REPLACED'}:this.session.reviewHistoryCorrection({workspaceRevision:this.reviewRevision,workoutId:this.w.workoutId,
            workoutRevision:this.w.revision,rowId:c.row.id,actual:c.actual}),{refresh:false});
    }
    async load(){
        const id=this.ctx.params?.workoutId;
        const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:1,filter:{workoutId:id}}));
        this.w=h?.status==='training_history_ready'?h.workouts.find(w=>w.workoutId===id)??null:null;
        this.sourceWorkspaceRevision=this.reviewRevision=h?.workspaceRevision??null;
        this.reviewedDraft=null;
        if(!this.ownsDraft()||!matchesPendingCorrections(this.w,this.sourceWorkspaceRevision)){
            this.setState({reviews:[],msg:{t:'Workout or history changed. Reopen the workout and review your edits again.',err:true}});return;
        }
        const draft=JSON.stringify(pendingCorrections),reviews=[];
        for(const c of this.changes())reviews.push({c,r:await this.review(c)});
        this.reviewedDraft=draft;
        this.setState({reviews});
    }
    async save(){
        if(this.state.saving||!this.ownsDraft())return;
        const changes=this.changes();
        if(!changes.length||changes.some(c=>c.invalid)||this.reviewedDraft!==JSON.stringify(pendingCorrections)||
            this.state.reviews?.length!==changes.length||this.state.reviews.some(x=>x.r?.status!=='history_correction_review')){
            this.setState({msg:{t:'Review valid weight and reps before saving.',err:true}});return;
        }
        this.setState({saving:true});
        let n=0;
        const current=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:1,filter:{workoutId:this.w.workoutId}}));
        if(current?.status!=='training_history_ready'||!matchesPendingCorrections(current.workouts?.[0],current.workspaceRevision)||
            this.reviewedDraft!==JSON.stringify(pendingCorrections)){
            this.setState({saving:false,msg:{t:'Workout or history changed. Reopen before saving.',err:true}});return;
        }
        for(const c of changes){
            if(!this.ownsDraft()||this.reviewedDraft!==JSON.stringify(pendingCorrections)){
                this.setState({saving:false,msg:{t:'Stopped after '+n+' · draft changed. Reopen before saving.',err:true}});return;
            }
            const rv=await this.review(c);
            if(rv?.status!=='history_correction_review'){this.setState({saving:false,msg:{t:'Not saved · '+words(rv?.reason),err:true}});return;}
            if(!this.ownsDraft()||this.reviewedDraft!==JSON.stringify(pendingCorrections)){
                this.setState({saving:false,msg:{t:'Stopped after '+n+' · draft changed. Reopen before saving.',err:true}});return;
            }
            const r=await this.run(()=>!this.ownsDraft()||this.reviewedDraft!==JSON.stringify(pendingCorrections)?{status:'history_correction_unresolved',reason:'CORRECTION_DRAFT_REPLACED'}:this.session.acceptHistoryCorrection({fingerprint:rv.approvalFingerprint,accepted:true}));
            if(r?.status!=='training_ready'){this.setState({saving:false,msg:{t:'Stopped after '+n+' · '+words(r?.reason),err:true}});return;}
            n++;
            const h=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:1,filter:{workoutId:this.w.workoutId}}));
            // Only the immediately committed correction may advance our review base.
            const next=h?.status==='training_history_ready'?h.workouts.find(x=>x.workoutId===this.w.workoutId):null;
            if(!next||h.workspaceRevision!==this.reviewRevision+1||next.revision!==this.w.revision+1){
                this.setState({saving:false,msg:{t:'Saved '+n+' · history changed. Reopen to review remaining edits.',err:true}});return;
            }
            this.w=next;this.reviewRevision=h.workspaceRevision;
        }
        if(this.ownsDraft()&&this.reviewedDraft===JSON.stringify(pendingCorrections)){
            clearPendingCorrections(this.draftGeneration);this.ctx.go('Session',{workoutId:this.w.workoutId});
        }
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),w=this.w,scr=this.screen;
        const plan=scr.view?.plan?.id===w?.planId?scr.view?.plan:null,ses=w&&plan?.weeks?.find(x=>x.id===w.weekId)?.sessions?.find(x=>x.dayId===w.dayId);
        const R=S.reviews??[],ok=R.filter(x=>x.r?.status==='history_correction_review'),bad=R.filter(x=>x.r?.status!=='history_correction_review');
        const setNo=row=>{const same=w.rows.filter(r=>r.identity.slotId===row.identity.slotId&&r.kind===row.kind);return same.indexOf(row)+1;};
        const later=new Set(ok.flatMap(x=>x.r.correction?.affectedLaterWorkouts??[])).size;
        const pr=ok.some(x=>x.r.correction?.notifyNewPR);
        return {
            st:{s0:true},stl:[],
            title:w?'Edit '+new Date(w.finishedAt).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}):'Edit workout',
            sub:(ses?sessionTitle(ses):'Workout')+' · corrections change your records',
            rows:R.map(({c,r})=>({n:exerciseName(scr,c.row.identity.exerciseId)+' · '+(c.row.kind==='warmup'?'warm-up ':'set ')+setNo(c.row),
                d:c.invalid?'Enter a valid weight and rep count':num(c.row.actual.load)+' × '+c.row.actual.reps+' → '+num(c.actual.load)+' × '+c.actual.reps+' '+c.actual.unit,
                tag:r?.status==='history_correction_review'?'edited':'can’t change',tbg:r?.status==='history_correction_review'?'var(--tc)':'var(--errc,var(--sch))',tfg:r?.status==='history_correction_review'?'var(--otc)':'var(--err)'})),
            effOn:ok.length>0,
            eff:[{k:'Records and e1RM',v:'recalculated from the corrected sets'},{k:'New PR from this edit',v:pr?'yes':'no'},
                {k:'Later workouts',v:later?later+' recalculated':'unchanged'},{k:'Sessions already issued',v:'stay as issued'},{k:'Original entry',v:'kept in history'}],
            msgOn:!!S.msg||bad.length>0||(S.reviews&&!R.length),
            msg:S.msg?.t??(bad.length?bad.map(x=>words(x.r?.reason)).join('; '):'No changes to save. Edit sets on the workout first.'),
            msgFg:S.msg?.err||bad.length?'var(--err)':'var(--osv)',
            cancel:()=>{if(!this.ownsDraft())return;clearPendingCorrections(this.draftGeneration);this.ctx.go('Session',{workoutId:w?.workoutId});},
            save:()=>ok.length&&!bad.length?void this.save():set({toast:bad.length?'Fix or cancel the changes that can’t be saved':'Nothing to save'}),
            saveLbl:S.saving?'Saving…':'Save '+(ok.length||'')+(ok.length===1?' change':' changes'),
            toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
}
