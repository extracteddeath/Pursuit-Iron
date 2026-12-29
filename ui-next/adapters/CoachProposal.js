// Next-block proposal — board CoachProposal (spec board; its STATE chips are
// reused as Summary / Details tabs). Data is the engine's renewal review
// (reviewNextBlock → renewal_review_ready: assessment, review.proposal with
// diff/transition, exerciseEffectiveness, volumeEvidence). Approve =
// acceptPlanSettings({fingerprint}); Undo right after = undoPlanSettings.
// Decline is a recorded decision (declineCoachingReview) that changes no plan;
// Later changes nothing. Approving the exact same candidate after a decline
// links the two (reconsideredDeclineId) — the engine checks the candidate is
// byte-identical. "Repeat block" has no engine operation and is hidden.
//   s0 summary · s1 details · s2 approved · s3 declined · s4 later
//   s5 out of date · s6 not ready yet
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {exerciseName,phaseTitle} from '../models/today.mjs';

const words=plainReason;
const LABEL={chest:'Chest',back:'Back',lats:'Lats',upper_back:'Upper back',side_delts:'Side delts',rear_delts:'Rear delts',front_delts:'Front delts',biceps:'Biceps',
    triceps:'Triceps',quads:'Quads',hamstrings:'Hamstrings',glutes:'Glutes',calves:'Calves',core:'Abs',traps:'Traps',forearms:'Forearms',adductors:'Adductors',
    abductors:'Abductors',neck:'Neck',lower_back:'Lower back'};
const PERM={volume:'sets',deload:'a deload',exercises:'exercise choice',phase:'phase',split:'split',frequency:'days per week'};
const REASON={NO_BROAD_RECOVERY_SIGNAL:'The reviewed comparable weeks did not show a broad repeated recovery signal.',
    REPEATED_BROAD_HARD_MISSES:'Repeated below-range sets at the planned effort support reviewing recovery or volume.',
    COMPLETED_RECOVERY_WITHOUT_HARD_MISSES:'The completed recovery exposure supports reviewing a return to the prior productive plan, not a guarantee of recovery.',
    PAIN_REPORTED:'Reported discomfort requires your review.',
    TIME_LIMITED_TRAINING_NOT_RECOVERY_EVIDENCE:'Shortened sessions count as training, but do not establish a recovery signal.',
    COMPLETE_VERIFIED_WEEK_RECEIPTS_REQUIRED:'Complete verified weekly training evidence is required.'};
const d=ms=>new Date(ms).toLocaleDateString('en-US',{month:'short',day:'numeric'});

// Comparability reasons (observed-volume.mjs), athlete words.
const WHY={PRESCRIPTION_OR_EQUIPMENT_CONTEXT_CHANGED:'the plan or equipment changed from the week before',INELIGIBLE_EXPOSURES:'some sets can’t be compared',
    COMPARABLE_WINDOW_INTERRUPTED:'a week in between didn’t count',UNVERIFIED_COMPARABLE_LOAD:'loads weren’t from registered equipment',EFFORT_UNKNOWN:'reps left (RIR) weren’t logged',
    INCOMPLETE_WORK:'sets were skipped',ADVERSE_OR_NONCOMPARABLE_ACTUAL:'a set went badly or differently',TECHNIQUE_ADVERSE:'technique was flagged',
    CLOCK_INTERRUPTED:'a workout was interrupted',TIME_LIMITED:'a session was shortened',TEMPORARY_OR_RETURN_EXPOSURE:'a temporary change or comeback session',
    SUPPLEMENTAL_WORK:'extra sets were added',SPECIALIZED_PRESCRIPTION:'strength or percentage work isn’t used for volume',MIXED_EQUIPMENT:'equipment was mixed',
    PRESCRIPTION_CONTEXT_UNAVAILABLE:'the plan details weren’t available'};
export class CoachProposalAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={s:0,r:ctx.params?.review??null,msg:'',reason:null};this.alive=true;this.declineGeneration=0;
        // Block numbers are fixed when the draft opens (approval adds a block).
        this.blocks=[...new Set((ctx.screen.view?.plan?.weeks??[]).map(w=>w.blockId))].length;}
    mount(){if(!this.state.r)void this.draft();void this.loadDeclines();}
    unmount(){this.alive=false;this.declineGeneration++;}
    async loadDeclines(){
        const generation=++this.declineGeneration;
        const h=await this.fetch(rev=>this.session.readCoachingDecisionHistory({workspaceRevision:rev,offset:0,limit:50}));
        if(!this.alive||generation!==this.declineGeneration)return;
        this.declineHistory=h?.status==='coaching_decision_history_ready'?h:null;this.forceUpdate();
    }
    // A still-open decline of this same draft (same operation, same source plan revision).
    // Latest still-open decline for this plan's current source revision.
    priorDecline(){const p=(this.state.r?.review??this.state.r)?.proposal;
        return p&&this.declineHistory?.planId===p.sourcePlanId&&this.declineHistory.workspaceRevision===p.workspaceRevision?
            this.declineHistory.entries.find(e=>e.outcome==='declined'&&!e.reconsideredBy&&e.canReviewExactRenewal===true&&e.sourcePlanRevision===p.sourcePlanRevision)??null:null;}
    async decline(){
        const rv=this.state.r?.review??this.state.r;
        if(!this.alive||this.busy||!rv?.approvalFingerprint)return;
        if(!this.state.dConfirm){this.setState({dConfirm:true,msg:'Decline this draft? It\'s noted in Coach history; nothing in your plan changes. Tap again to confirm.'});return;}
        const r=await this.run(()=>this.session.declineCoachingReview({fingerprint:rv.approvalFingerprint,declined:true}));
        if(['coaching_decline_recorded','coaching_decline_already_recorded'].includes(r?.status)){this.setState({s:3,dConfirm:false,msg:''});void this.loadDeclines();return;}
        this.setState({dConfirm:false,msg:'Not declined · '+words(r?.reason??r?.status)});
    }
    // reconsider: an open decline's id — the engine rebuilds that exact declined candidate (F16).
    async draft(reconsider){
        if(!this.alive||this.busy)return;
        this.setState({dConfirm:false,msg:''});
        const r=await this.run(()=>this.session.reviewNextBlock({workspaceRevision:this.screen.workspaceRevision,...(reconsider?{reconsideredDeclineId:reconsider}:{})}),{refresh:false});
        if(!this.alive)return;
        if(reconsider&&r?.status!=='renewal_review_ready'){this.setState({msg:'Can’t reopen that draft · '+words(r?.reason??r?.status)});return;}
        if(r?.status==='renewal_review_ready'||r?.status==='operation_review')this.setState({r,s:0,reason:null,recon:reconsider??null});
        else this.setState({s:6,reason:r?.reason??r?.status});
    }
    async approve(){
        const rv=this.state.r?.review??this.state.r;
        const recon=this.state.recon;
        if(!this.alive||this.busy||!rv?.approvalFingerprint)return;
        const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:rv.approvalFingerprint,...(recon?{reconsideredDeclineId:recon}:{})}));
        if(!this.alive)return;
        if(['transaction_committed','transaction_already_applied'].includes(r?.status)&&r.receipt?.id&&r.receipt.approvalFingerprint===rv.approvalFingerprint){
            this.setState({s:2,approvedReceipt:{id:r.receipt.id,planId:r.receipt.planId,fingerprint:r.receipt.approvalFingerprint}});return;}
        if(/STALE|FINGERPRINT|APPROVAL_REQUIRED/.test(r?.reason??''))this.setState({s:5});
        else this.setState({msg:'Not approved · '+words(r?.reason??r?.status)});
    }
    async undo(){
        const target=this.state.approvedReceipt;
        if(!this.alive||this.busy||!target)return;
        const r=await this.run(async()=>{
            const current=await this.session.read(),revision=current.workspaceRevision;
            if(current.selectedPlanId!==target.planId)return {status:'refused',reason:'UNDO_SOURCE_CHANGED_OR_EXPIRED'};
            const u=await this.session.readPlanUndo({workspaceRevision:revision,planId:target.planId});
            if(u?.status!=='plan_undo_available'||u.operationId!==target.id||u.approvalFingerprint!==target.fingerprint)
                return {status:'refused',reason:'UNDO_SOURCE_CHANGED_OR_EXPIRED'};
            return this.session.undoPlanSettings({workspaceRevision:revision,operationId:target.id,planId:target.planId,accepted:true});
        });
        if(!this.alive)return;
        if(['transaction_undone','transaction_already_applied'].includes(r?.status))this.setState({s:4,msg:'Approval undone. The new block isn’t applied.',approvedReceipt:null});
        else this.setState({msg:'Couldn’t undo · '+words(r?.reason)});
    }
    // The lifter's focus note for this program, shown with the draft.
    async loadFocus(planId){
        this.focusFor=planId;
        const d=await this.session.readProfileDashboard?.({workspaceRevision:this.screen.workspaceRevision});
        if(this.focusFor!==planId||!this.alive)return;
        this.focusNote=d?.status==='profile_dashboard_ready'?d.profile.blockFocus?.find(x=>x.planId===planId)?.note??'':'';
        this.forceUpdate();
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),scr=this.screen,plan=scr.view?.plan,r=S.r;
        if(plan&&this.focusFor!==plan.id)queueMicrotask(()=>void this.loadFocus(plan.id));
        const rv=r?.review??r,p=rv?.proposal,t=p?.transition,a=r?.assessment,diff=p?.diff?.[0];
        const blocks=this.blocks,n=blocks+1;
        const rawVolume=r?.volumeEvidence;
        const vol=rawVolume?.status==='volume_observation_ready'&&rawVolume.planId===p?.sourcePlanId&&rawVolume.planRevision===p?.sourcePlanRevision?rawVolume:null;
        const wk=vol?.weeks??[],cmp=vol?.comparability;
        const fin=vol?new Set(wk.flatMap(w=>w.workoutIds??[])).size:null;
        const first=wk[0]?.firstCompletion,last=wk.at(-1)?.lastCompletion;
        const newWeeks=(p?.plan?.weeks??[]).filter(w=>w.status==='planned');
        const days=p?.plan?.preferences?.days??plan?.preferences?.days;
        const name=id=>exerciseName(scr,String(id).split(':').slice(1).join(':')||id);
        const led=(diff?.doseComparison?.ledger??[]).filter(x=>x.id.startsWith('direct.')&&(x.before||x.after));
        const muscles=led.map(x=>({m:LABEL[x.id.slice(7)]??x.id.slice(7),a:Math.round(x.before/1000),b:Math.round(x.after/1000)})).sort((x,y)=>y.b-x.b).slice(0,10);
        const perms=[...new Set((t?.changes??[]).map(c=>c.permission))];
        const prio=Object.entries(p?.plan?.preferences?.musclePriorities??plan?.preferences?.musclePriorities??{}).filter(([,v])=>['high','specialization','primary'].includes(v)).map(([k])=>(LABEL[k]??k)+' priority');
        const out=p?.plan?.preferences?.excludedExerciseIds??[],excl=out.length>4?[out.length+' exercises left out']:out.map(id=>'No '+exerciseName(scr,id));
        const ev=a&&p&&a.planId===p.sourcePlanId&&a?.planRevision===p?.sourcePlanRevision?(a.evidence??[]):[];
        const total=k=>ev.length&&ev.every(e=>Number.isSafeInteger(e[k])&&e[k]>=0)?ev.reduce((n,e)=>n+e[k],0):null;
        const misses=total('hardMisses'),planned=total('planned'),done=total('performed'),comparable=total('comparable');
        const dc=r?.decisionContext;
        const decision=dc?.policyVersion==='renewal-decision-context-v1'&&dc.planId===p?.sourcePlanId&&dc.planRevision===p?.sourcePlanRevision&&
            dc.workspaceRevision===p?.workspaceRevision&&dc.action===r?.action?dc:null;
        const phaseReason=decision?.phaseSelection?.reason;
        const duration=decision?.phaseSelection?.duration;
        const durationExact=phaseReason==='MINIMUM_PHASE_DURATION_NOT_MET'&&duration?.phase===decision.sourcePhase&&
            Number.isSafeInteger(duration.productiveWeeks)&&duration.productiveWeeks>=0&&Number.isSafeInteger(duration.requiredWeeks)&&
            duration.requiredWeeks>duration.productiveWeeks&&duration.remainingWeeks===duration.requiredWeeks-duration.productiveWeeks;
        const phaseExplanation=({COACH_PHASE_PERMISSION_REQUIRED:'Phase changes are not permitted by your current Coach settings.',
            REVIEWED_PHASE_STRATEGY_REQUIRED:'A reviewed phase strategy is needed before changing phases.',
            MINIMUM_PHASE_DURATION_NOT_MET:durationExact?duration.productiveWeeks+' of '+duration.requiredWeeks+' productive weeks completed. '+duration.remainingWeeks+' more before the next phase can be reviewed.':'The current phase has not reached its reviewed duration.'})[phaseReason];
        const flagged=(r?.exerciseEffectiveness?.exercises??[]).filter(e=>e.flag&&e.flag!=='no_specific_review_signal');
        const st={s0:S.s===0,s1:S.s===1,s2:S.s===2,s3:S.s===3,s4:S.s===4,s5:S.s===5,s6:S.s===6};
        return {
            st,stl:S.s<=1&&p?['Summary','Details'].map((x,i)=>({t:x,on:S.s===i?'true':'false',bg:S.s===i?'var(--os)':'transparent',fg:S.s===i?'var(--s)':'var(--osv)',bd:S.s===i?'none':'inset 0 0 0 1px var(--ov)',pick:()=>set({s:i})})):[],
            title:'Block '+n+' proposal',
            sub:p?(fin===null?'Reviewed proposal · comparable volume evidence unavailable':'Volume evidence: '+fin+' workout'+(fin===1?'':'s')+(first&&last?' ('+d(first)+' – '+d(last)+')':'')):'',
            headline:t?.phaseSelection?phaseTitle(t.phaseSelection.nextPhase)+' block · '+(t.phaseSelection.weeks??newWeeks.length)+' weeks'+(days?' · '+days+' days':''):'',
            headDetail:(REASON[a?.reason]??(a?.reason?words(a.reason):'No reviewed assessment supplied for this proposal.'))+(S.recon?' This is the draft you declined; approving it now reconsiders that decision.':''),
            reconOn:!S.recon&&!!this.priorDecline()&&S.s===0,reconT:this.priorDecline()?'You declined a draft on '+d(this.priorDecline().recordedAt)+'. This one is freshly made.':'',
            reconGo:()=>void this.draft(this.priorDecline().operationId),
            changes:diff?[
                ...(t?.phaseSelection&&t.phaseSelection.fromPhase!==t.phaseSelection.nextPhase?[{k:'Phase',v:phaseTitle(t.phaseSelection.fromPhase)+' → '+phaseTitle(t.phaseSelection.nextPhase)}]:[]),
                {k:'Weekly sets',v:diff.previousSets+' → '+diff.proposedSets},
                {k:'Exercises',v:[diff.added?.length?diff.added.length+' added':'',diff.removed?.length?diff.removed.length+' removed':'',diff.changed?.length?diff.changed.length+' adjusted':''].filter(Boolean).join(', ')||'unchanged'},
                ...(perms.length?[{k:'Changed with your permission',v:perms.map(x=>PERM[x]??x).join(', ')}]:[])]:[],
            keptOn:prio.length+excl.length>0,kept:[...prio,...excl],
            why:[...(this.focusNote?[{k:'Your focus',v:this.focusNote}]:[]),{k:'Assessment',v:a?.state?(REASON[a.reason]??words(a.reason??a.state)):'Reviewed assessment unavailable'},
                ...(ev.length?[{k:'Reviewed '+ev.length+' week'+(ev.length===1?'':'s'),v:done!==null&&planned!==null?done+' of '+planned+' sets done':'Set counts unavailable'},
                    {k:'Comparable work',v:comparable!==null&&done!==null?comparable+' of '+done+' performed sets comparable':'Comparable set counts unavailable'},
                    {k:'Hard misses',v:misses===null?'Evidence unavailable':misses+' observed'+(comparable!==null?' across '+comparable+' comparable sets':'')}]:[]),
                ...(phaseExplanation&&decision.action==='review_maintain_structure'?[{k:'Why stay in this phase?',v:phaseExplanation}]:[]),
                ...(cmp?(()=>{const c=cmp,bad=c.weeks.filter(w=>!w.inComparableWindow).at(-1);
                    const why=[...new Set([...(bad?.reasons??[]),...(bad?.excluded??[]).flatMap(x=>x.reasons)])].map(x=>WHY[x]??words(x));
                    return [{k:'Steady weeks for volume',v:c.contiguousComparableWeeks+' of '+c.requiredComparableWeeks+(c.contiguousComparableWeeks>=c.requiredComparableWeeks?' · enough to judge volume':'')},
                        ...(c.contiguousComparableWeeks<c.requiredComparableWeeks&&why.length?[{k:'Not counted before that',v:why.slice(0,3).join('; ')}]:[]),
                        {k:'How this works',v:'Coach only judges volume from weeks run the same way. A planned ramp changes each week, so it shows your work but doesn’t prove a dose.'}];})()
                    :[{k:'Comparable weeks',v:vol?String(vol.comparableWeeks):'Evidence unavailable'}]),
                ...(flagged.length?[{k:'Exercises to review',v:flagged.map(e=>exerciseName(scr,e.identity.exerciseId)).join(', ')}]:[])],
            cmpTitle:'Weekly sets: block '+blocks+' → block '+n,muscles,
            cmpGo:()=>p?.plan&&this.ctx.go('BlockCompare',{draft:p.plan}),
            perEx:diff?[...(diff.added??[]).map(id=>({k:name(id),v:'added'})),...(diff.removed??[]).map(id=>({k:name(id),v:'removed'})),
                ...(diff.changed??[]).slice(0,12).map(id=>({k:name(id),v:'sets, reps or load adjusted'}))]:[],
            approvedTitle:'Block '+n+' approved',approvedText:'It starts with your next session. Workouts you\'ve logged don\'t change.',
            declinedText:'Declined and noted in your Coach history. Nothing in your plan changed; draft again from Coach when you’re ready.',
            laterText:'Nothing was changed. Coach keeps the draft ready until you decide.',
            staleText:'Something changed since this was drafted, so it can’t be approved. Make a new draft.',
            notEnoughText:S.reason==='TRAINING_BOUNDARY_NOT_COMPLETED'?'This block isn’t finished yet. Coach drafts the next one after its last session.':'No draft yet · '+words(S.reason),
            repeatOn:false,
            a:{b0:()=>this.ctx.go('back'),b1:()=>void this.decline(),b2:()=>void this.approve(),b3:()=>void this.undo(),b4:()=>{},b5:()=>void this.draft()},
            toastOn:!!S.msg,toast:S.msg,hideToast:()=>set({msg:''})
        };
    }
}
