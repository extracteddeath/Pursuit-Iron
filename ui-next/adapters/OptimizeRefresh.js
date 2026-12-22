// Update the program — board OptimizeRefresh (spec board). Choose → engine review
// → Apply (acceptPlanSettings) → Undo (undoPlanSettings):
//   Optimize = reviewReconstruction('optimize'), Refresh = 'refresh' (future
//   weeks only), Restart = 'restart' (a new copy from week 1, flexible
//   calendar), Duplicate = 'duplicate'. Rows come from the review's diff
//   (working sets and direct muscle sets before → after). An unchanged review
//   says so on the chooser and offers no Undo. A stale accept opens the "Out of date" state.
import {Adapter} from '../board.js';
import {undoLatestPlanChange} from '../models/plan-undo.mjs';
import {exerciseName} from '../models/today.mjs';

const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
const OP={optimize:1,refresh:2,restart:4};
// Refusals the lifter can act on, in plain words.
const WHY={SAVED_CONSTRUCTION_REVIEW_REQUIRED:op=>'This program came from the old app, so it can’t be '+(op==='optimize'?'optimized':op==='refresh'?'refreshed':'copied')+'. A new program can.'};
const DONE={optimize:'Optimized',refresh:'Refreshed',restart:'Restarted',duplicate:'Duplicated'};

export class OptimizeRefreshAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={s:0,op:null,r:null,toast:'',done:null};}
    // A plan carried over from the original engine starts partway through
    // the original program. Restart then means the whole original program
    // from its first week, rebuilt on the current engine; the carried-over
    // plan and every logged workout stay as they are.
    // Plan › Restart opens this screen straight on the restart review.
    // Plan › Optimize does the same for the optimize review.
    mount(){if(this.state.s!==0||this.state.r)return;
        if(this.ctx.params?.restart==='1')void this.review('restart');
        else if(this.ctx.params?.optimize==='1')void this.review('optimize');}
    async reviewArchivedRestart(){
        const ask=reviewAdvanced=>this.run(()=>this.session.reviewReconstruction({workspaceRevision:this.screen.workspaceRevision,
            operation:'restart_archived',calendar:{mode:'flexible'},migrationChoices:{engineRirResolution:'upper',reviewAdvanced}}),{refresh:false});
        let r=await ask(false);
        if(r?.reason==='ARCHIVED_ADVANCED_RESTART_REQUIRES_REVIEW')r=await ask(true);
        if(r?.status!=='operation_review'){this.setState({toast:'Can’t restart this program · '+words(r?.reason??r?.status)});return;}
        this.setState({s:4,op:'restart',r,orig:false,arch:true});
    }
    async review(op){
        if(op==='restart'&&this.screen.hasArchivedLoadReference)return this.reviewArchivedRestart();
        const r=await this.run(()=>this.session.reviewReconstruction({workspaceRevision:this.screen.workspaceRevision,operation:op,
            ...(['restart','duplicate'].includes(op)?{calendar:{mode:'flexible'}}:{})}),{refresh:false});
        // Nothing changed, so there is nothing to undo: the done screen's Undo would
        // reverse an earlier, unrelated change. Say so on the chooser instead.
        if(r?.status==='operation_unchanged'){this.setState({s:0,op:null,r:null,done:null,toast:'No changes needed. '+cap(op)+' found nothing to change.'});return;}
        // Auto Coach maintenance renewals can't be replayed as a whole restart. The engine offers a
        // separately scoped restart of the original round only; it is offered explicitly, never substituted.
        if(op==='restart'&&r?.reason==='SAVED_CONSTRUCTION_STALE'&&this.screen.view?.plan?.continuous){
            const o=await this.run(()=>this.session.reviewReconstruction({workspaceRevision:this.screen.workspaceRevision,operation:'restart',restartScope:'original_round',calendar:{mode:'flexible'}}),{refresh:false});
            if(o?.status==='operation_review'){this.setState({s:4,op:'restart',r:o,orig:true,arch:false});return;}
            // A saved next-block draft blocks the plain original round; a separate scope keeps the draft on
            // this program (not copied) and says so before approval.
            if(this.screen.view?.plan?.futureBlockIntent){
                const k=await this.run(()=>this.session.reviewReconstruction({workspaceRevision:this.screen.workspaceRevision,operation:'restart',restartScope:'original_round_keep_draft',calendar:{mode:'flexible'}}),{refresh:false});
                if(k?.status==='operation_review'){this.setState({s:4,op:'restart',r:k,orig:true,arch:false});return;}
            }
        }
        if(r?.status!=='operation_review'){this.setState({toast:WHY[r?.reason]?.(op)??('Can’t '+op+' this program · '+words(r?.reason??r?.status))});return;}
        if(op==='duplicate'){this.setState({op,r,toast:'Duplicate as a new program? Tap Duplicate again to confirm.',dupArm:true});return;}
        this.setState({s:OP[op],op,r,orig:false,arch:false});
    }
    async apply(){
        const st=this.state;if(!st.r)return;
        const a=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.r.approvalFingerprint}));
        if(/STALE|CHANGED/.test(a?.reason??'')){this.setState({s:5});return;}
        if(/unresolved|refus/.test(a?.status??'')){this.setState({toast:'Not applied · '+words(a?.reason)});return;}
        const n=(st.r.proposal?.diff??[]).filter(d=>d.previousSets!==d.proposedSets||(d.doseComparison?.ledger??[]).some(x=>x.delta)).length;
        this.setState({s:3,done:st.op,r:null,doneN:n,dupArm:false});
    }
    async undo(){
        const r=await this.run(()=>undoLatestPlanChange(this.session,this.screen.workspaceRevision));
        this.setState({s:0,done:null,toast:/undone/.test(r?.status??'')?'Undone':'Can’t undo · '+words(r?.reason)});
    }
    rows(r){
        const diff=r?.proposal?.diff??[];if(!diff.length)return [];
        const sum=(f)=>diff.reduce((n,d)=>n+f(d),0);
        const out=[{k:'Working sets',v:sum(d=>d.previousSets)+' → '+sum(d=>d.proposedSets)+' over '+diff.length+' week'+(diff.length===1?'':'s')}];
        const m=new Map();for(const d of diff)for(const x of d.doseComparison?.ledger??[])if(x.id.startsWith('direct.')){const o=m.get(x.id)??{b:0,a:0};o.b+=x.before;o.a+=x.after;m.set(x.id,o);}
        const ch=[...m].filter(([,o])=>o.b!==o.a).map(([id,o])=>({k:cap(words(id.slice(7))),v:o.b/1000/diff.length+' → '+o.a/1000/diff.length+' sets / week'}));
        return [...out,...(ch.length?ch.slice(0,8):[{k:'Muscles',v:'same sets per muscle'}])];
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),p=this.screen.view?.plan,lib=this.screen.library?.find(x=>x.id===this.screen.selectedPlanId);
        const name=lib?.name??p?.name??'This program';
        const planned=(p?.weeks??[]).filter(w=>w.status==='planned');
        const st={s0:S.s===0,s1:S.s===1,s2:S.s===2,s3:S.s===3,s4:S.s===4,s5:S.s===5};
        return {
            st,stl:[],toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''}),
            sub:name,
            revHead:S.op==='optimize'?'Remaining: '+planned.length+' planned week'+(planned.length===1?'':'s'):'Future weeks · current engine rules',
            revRows:[...this.rows(S.r),{k:'Kept',v:'everything you logged'}],
            doneT:S.done?(DONE[S.done]+(S.doneN?' · '+S.doneN+' week'+(S.doneN===1?'':'s')+' changed.':'.')):'',
            noneT:'Done',noneD:'Undo puts the program back as it was.',
            rsT:S.orig?'Restart the original round of '+name+'?':'Restart '+name+' from week 1?',
            rsRows:S.arch?(w=>[{k:'New',v:'the whole original program from week 1'+(w?' ('+w+' week'+(w===1?'':'s')+')':'')+' on the current engine, active from your next workout'},
                {k:'This one',v:'kept in your library · every workout kept'},
                ...((S.r?.proposal?.transition?.representationChanges?.length)?[{k:'Converted',v:S.r.proposal.transition.representationChanges.length+' training technique'+(S.r.proposal.transition.representationChanges.length===1?'':'s')+' the current engine runs differently'}]:[]),
                ...this.rows(S.r).slice(0,1)])(S.r?.proposal?.plan?.weeks?.length):S.orig?(t=>[{k:'New',v:'a copy of the original '+(t?.originalRoundWeeks??'?')+'-week round, active from your next workout'},
                {k:'Not included',v:(t?.excludedRenewalWeekIds?.length??0)+' later week'+((t?.excludedRenewalWeekIds?.length??0)===1?'':'s')+' Auto Coach added as renewals'},
                {k:'This one',v:'kept in your library'+(t?.sourceHistoryPreserved?' · every workout kept':'')},
                ...(t?.pendingFutureIntent?[{k:'Saved draft',v:'stays on this program; not copied'+(d=>d?' ('+Object.keys(d.proposed??{}).map(x=>x==='minutes'?'session '+d.before?.minutes+' → '+d.proposed.minutes+' min':x==='excludedExerciseIds'?'never suggest: '+((d.proposed.excludedExerciseIds??[]).map(id=>exerciseName(this.screen,id)).join(', ')||'none'):x).join(' · ')+')':'')(t.pendingFutureIntent)}]:[])])(S.r?.proposal?.transition):
                [{k:'New',v:'a fresh copy, active from your next workout'},{k:'This one',v:'kept in your library · every workout kept'},...this.rows(S.r).slice(0,1)],
            a:{b0:()=>void this.review('optimize'),b1:()=>void this.review('refresh'),b2:()=>void this.review('restart'),
                b3:()=>S.dupArm?void this.apply():void this.review('duplicate'),
                b4:()=>void this.apply(),b5:()=>set({s:0,r:null}),b6:()=>void this.apply(),b7:()=>set({s:0,r:null}),
                b8:()=>void this.undo(),b9:()=>void this.apply(),b10:()=>set({s:0,r:null}),b11:()=>set({s:0,r:null})}
        };
    }
}
