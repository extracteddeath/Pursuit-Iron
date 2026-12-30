// Auto Coach settings — board CoachManage (+ Tablet). Continuous plans only.
// Engine contract (plan.continuous): preset auto_coach | guided (paused) and six
// permissions for what a drafted block may change (volume, deload, exercises,
// phase, split, frequency). Each change is reviewPlanSettings({kind:'coaching'})
// → acceptPlanSettings; Undo is undoPlanSettings (latest change only). Auto
// Coach drafts at block ends and never applies changes without approval.
// Decision history: readCoachingDecisionHistory — committed coaching transactions
// only (approved / undone); no drafts, declines or invented dispositions. Undo
// is offered only where the engine says mayUndo, and needs a second tap.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {undoLatestPlanChange} from '../models/plan-undo.mjs';

const PERMS=[['volume','Sets per muscle','Add or remove weekly sets where your results show it'],['deload','Deloads','Plan a lighter week when fatigue builds'],
    ['exercises','Exercise swaps','Replace a lift that has stalled; favourites stay'],['phase','Phase','Move between building, strength and peaking'],
    ['split','Split','Change how muscles are spread across days'],['frequency','Training days','Change how many days a week you train']];
const words=plainReason;
const OPS={configure_continuous:'Coaching settings changed',migrate_continuous:'Switched to Auto Coach',configure_phase_strategy:'Phase strategy changed',
    advance_continuous:'Next block approved',advance_legacy_queued_round:'Queued round approved',advance_future_intent:'Planned change approved',
    advance_future_topology:'Planned split change approved',configure_coach_proposal_size:'Change size set',configure_coach_minor_auto:'Small automatic reductions changed',resolve_volume_experiment:'Volume test resolved'};
const REASONS={review_next_phase:'Next phase approved'};
const LIMWHY={COACH_MINOR_AUTO_SCOPE_REVIEW_REQUIRED:'Automatic reductions need Auto Coach on, sets per muscle allowed, a change size, and a building (hypertrophy) block.',
    DISABLE_COACH_MINOR_AUTO_BEFORE_CLEARING_SIZE:'Turn off automatic reductions first.',COACH_PROPOSAL_SIZE_REQUIRES_INACTIVE_WORKOUT:'Finish your workout first.',
    COACH_MINOR_AUTO_REQUIRES_INACTIVE_WORKOUT:'Finish your workout first.',ADVANCED_DOSE_CONTROL_SCOPE_REQUIRES_REVIEW:'Not available while this program uses advanced volume controls.'};
// The engine has not accepted automatic application yet (CODEX-HANDOFF 2026-12-14:
// "no automatic control until accepted"), and nothing in the web app invokes it.
// Flip to true only when the engine marks it accepted and owns the boundary call.
const AUTO_ACCEPTED=true; // engine verified (F19 strict 124/124) and rendered on automatic_minor completed_boundary
const SIZE=[['small','Small'],['medium','Medium'],['large','Large']];
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
const when=t=>t==null?'Date not recorded':new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const sw=on=>({on:on?'true':'false',track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px'});

export class CoachManageAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={pending:null,undo:null,toast:'',hConfirm:null};this.h=null;}
    mount(){void this.loadHist();void this.loadLim();}
    // Relative change limits (readCoachProposalLimits) and the standing consent
    // for small automatic reductions. Both are reviewed settings: one tap
    // reviews, the second commits; each lands in Decision history with Undo.
    async loadLim(){
        const r=await this.fetch(rev=>this.session.readCoachProposalLimits({workspaceRevision:rev}));
        this.lim=r?.status==='coach_proposal_limits_ready'?r:null;this.limWhy=this.lim?null:r?.reason??null;this.forceUpdate();
    }
    async setting(key,args,label){
        const st=this.state;
        if(st.pending?.key===key){
            const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.pending.review.approvalFingerprint}));
            const ok=!/unresolved|refus/.test(r?.status??'');
            this.setState({pending:null,toast:ok?label+' · saved':LIMWHY[r?.reason]??('Not saved · '+words(r?.reason))});void this.loadHist();void this.loadLim();return;
        }
        const r=await this.run(()=>this.session.reviewPlanSettings({workspaceRevision:this.screen.workspaceRevision,...args}),{refresh:false});
        if(r?.status!=='operation_review'){const pl=this.screen.view?.plan;
            const why=r?.reason==='COACH_MINOR_AUTO_SCOPE_REVIEW_REQUIRED'&&pl?.futureBlockIntent?'Not while a planned change for the next block is waiting. Approve or clear it first.':
                r?.reason==='COACH_MINOR_AUTO_SCOPE_REVIEW_REQUIRED'&&pl?.peakEvent?'Not while a peak date is set.':LIMWHY[r?.reason];
            this.setState({pending:null,toast:why??('Can’t change this · '+words(r?.reason))});return;}
        this.setState({pending:{key,review:r},toast:label+'? Tap again to confirm.'});
    }
    async loadHist(){
        const r=await this.fetch(rev=>this.session.readCoachingDecisionHistory({workspaceRevision:rev,offset:0,limit:20}));
        this.h=r?.status==='coaching_decision_history_ready'?r:null;this.forceUpdate();
    }
    async undoDecision(e){
        if(this.state.hConfirm!==e.operationId){this.setState({hConfirm:e.operationId,toast:'Undo “'+this.label(e)+'”? Tap again to confirm.'});return;}
        const r=await this.run(()=>this.session.undoCoachingDecision({workspaceRevision:this.screen.workspaceRevision,operationId:e.operationId,accepted:true}));
        const ok=['transaction_undone','transaction_already_applied'].includes(r?.status);
        this.setState({hConfirm:null,undo:null,toast:ok?'Undone':'Can’t undo · '+words(r?.reason)});await this.loadHist();
    }
    label(e){if(e.minorAutoChange)return e.minorAutoChange.to?'Allowed small automatic reductions':'Stopped small automatic reductions';
        return e.reason&&e.reason!==e.operation?(REASONS[e.reason]??cap(words(e.reason))):(OPS[e.operation]??cap(words(e.operation)));}
    async apply(key,preset,permissions,label){
        const st=this.state;
        if(st.pending?.key===key){
            const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.pending.review.approvalFingerprint}));
            const ok=!/unresolved|refus/.test(r?.status??'');
            this.setState({pending:null,undo:ok?label:null,toast:ok?label+' · saved':'Not saved · '+words(r?.reason)});void this.loadHist();return;
        }
        const r=await this.run(()=>this.session.reviewPlanSettings({workspaceRevision:this.screen.workspaceRevision,kind:'coaching',preset,permissions}),{refresh:false});
        if(r?.status!=='operation_review'){this.setState({pending:null,toast:'Can’t change this · '+words(r?.reason)});return;}
        this.setState({pending:{key,review:r},toast:label+'? Tap again to confirm.'});
    }
    async undoLast(){
        const r=await this.run(()=>undoLatestPlanChange(this.session,this.screen.workspaceRevision));
        this.setState({undo:null,toast:/undone/.test(r?.status??'')?'Undone':'Can’t undo · '+words(r?.reason)});void this.loadHist();
    }
    renderVals(){
        const S=this.state,set=o=>this.setState(o),plan=this.screen.view?.plan,c=plan?.continuous;
        if(!c)return {pT:'Auto Coach is off',pD:'This program is fixed. Turn on Auto Coach from Coaching mode.',pBtn:'Open',pBg:'var(--sch)',pFg:'var(--os)',flipPause:()=>this.ctx.go('CoachModes'),
            cadTxt:'',perms:[],reads:[],hist:[],engOn:false,sizes:[],sizeD:'',limRows:[],limNote:'',swapT:'',auto:{},flipAuto:()=>{},autoD:'',toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})};
        const paused=c.preset!=='auto_coach',P=c.permissions;
        const weeks=plan.weeks,cur=weeks.find(w=>w.id===this.screen.view.nextSession?.weekId)??weeks.at(-1),left=weeks.filter(w=>w.blockId===cur.blockId&&w.status!=='completed').length;
        const pend=k=>S.pending?.key===k;
        return {
            pT:paused?'Auto Coach is paused':'Auto Coach is on',
            pD:paused?'Your plan runs as written. Nothing is drafted until you resume.':(left?'Next check-in when this block ends ('+left+' week'+(left===1?'':'s')+' left).':'Next check-in: now. Review the next block.'),
            pBtn:pend('pause')?'Confirm':paused?'Resume':'Pause',pBg:paused?'var(--sch)':'var(--pc)',pFg:paused?'var(--os)':'var(--opc)',
            flipPause:()=>void this.apply('pause',paused?'auto_coach':'guided',P,paused?'Resume Auto Coach':'Pause Auto Coach'),
            cadTxt:'At the end of each block Auto Coach looks at what you logged and drafts the next block for your approval.',
            perms:PERMS.map(([k,t,d])=>({t:pend('p:'+k)?'Tap again: '+(P[k]?'stop allowing ':'allow ')+t.toLowerCase():t,d,sw:sw(P[k]),
                flip:()=>void this.apply('p:'+k,c.preset,{...P,[k]:!P[k]},(P[k]?'Stop: ':'Allow: ')+t)})),
            reads:['Logged sets, reps and effort (RIR)','Finish-page muscle feedback','Injury reports'].map(t=>({t})),
            hist:(()=>{
                const es=this.h?.entries??[];
                const rows=es.map(e=>{const undone=e.outcome==='undone',conf=S.hConfirm===e.operationId;
                    if(e.outcome==='declined')return {k:'✕',t:this.label(e).replace(/ approved$/,'')+' declined',
                        d:'Declined '+when(e.recordedAt)+(e.reconsideredBy?' · later approved':'')+' · nothing changed',bg:'var(--sch)',fg:'var(--osv)',canUndo:false,ul:'',undo:()=>{}};
                    const auto=e.authority==='standing_consent';
                    return {k:undone?'↺':auto?'A':'✓',t:auto?'Small reduction applied automatically':this.label(e),
                        d:(undone?'Undone '+when(e.undo?.recordedAt)+' · '+(auto?'applied ':'approved ')+when(e.recordedAt):(auto?'Applied ':'Approved ')+when(e.recordedAt))+(e.reconsiders?' · after you declined it':'')+(e.resultPlanRevision?' · plan v'+e.resultPlanRevision:''),
                        bg:undone?'var(--sch)':'var(--pc)',fg:undone?'var(--osv)':'var(--opc)',
                        canUndo:!!e.mayUndo,ul:conf?'Confirm':'Undo',undo:()=>void this.undoDecision(e)};});
                // A settings change not in the coaching journal keeps its immediate Undo.
                if(S.undo&&!es.some(e=>e.mayUndo))rows.unshift({k:'↺',t:S.undo,d:'Just now · you can undo your latest change',bg:'var(--pc)',fg:'var(--opc)',canUndo:true,ul:'Undo',undo:()=>void this.undoLast()});
                return rows.length?rows:[{k:'i',t:'No approved changes yet',d:'Changes you approve at block check-ins show here.',bg:'var(--sch)',fg:'var(--os)',canUndo:false,ul:'',undo:()=>{}}];})(),
            ...this.limVals(c,pend),toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})
        };
    }
    limVals(c,pend){
        const L=this.lim;
        if(!L)return {engOn:false,sizes:[],sizeD:'',limRows:[],limNote:'',swapT:'',auto:{},flipAuto:()=>{},autoD:''};
        const sel=L.selectedSize,show=L.sizes.find(x=>x.id===(sel??'medium'));
        return {engOn:true,
            sizes:SIZE.map(([id,t])=>({t:pend('size:'+id)?'Confirm':t,on:sel===id?'true':'false',bg:sel===id?'var(--s)':pend('size:'+id)?'var(--pc)':'transparent',
                pick:()=>void this.setting('size:'+id,{kind:'coach_proposal_size',proposalSize:sel===id?null:id},sel===id?'Clear change size':'Change size: '+t)})),
            sizeD:(sel?'':'Not set yet: proposals aren’t limited by size. Preview shows Medium. ')+'Up to about '+show.percent+'% of a muscle’s weekly sets per block. Scales with your program'+(sel?'. Tap the selected size to clear it.':'.'),
            limRows:show.muscles.map((x,i)=>({m:cap(words(x.muscle)),now:String(x.currentSets),range:x.minimumSets+'–'+x.maximumSets,line:i?'1px solid var(--schh)':'0'})),
            limNote:(show.mainLiftMaximumSetChange!=null?'Strength phase: main lifts stay within ±'+show.mainLiftMaximumSetChange+' set. ':'')+
                (c.permissions.volume?'':'Sets per muscle are off, so set counts stay as they are. ')+'Weekly sets in this block, and the most a proposal could change them to.',
            swapT:c.permissions.exercises?'Up to '+show.maximumSwaps+' of your '+L.accessoryCount+' accessories per block'+(L.protectedFavoriteCount?' ('+L.protectedFavoriteCount+' favourites protected)':'')+'. Main lifts and favourites are never swapped.':'Exercise swaps are off.',
            auto:sw(AUTO_ACCEPTED&&L.minorAutoEnabled),
            flipAuto:!AUTO_ACCEPTED?()=>this.setState({toast:'Not available yet. The engine is still verifying automatic changes.'}):()=>void this.setting('auto',{kind:'coach_minor_auto',minorAutoEnabled:!L.minorAutoEnabled},L.minorAutoEnabled?'Turn off automatic reductions':'Allow small automatic reductions'),
            autoD:(AUTO_ACCEPTED?'':'Coming soon. ')+(pend('auto')?'Tap again to confirm. ':'')+'Only one kind of change: when your logged results call for less volume in a building block, accessory rows can lose one set each (after repeated hard misses they may also start at a lighter weight your equipment has). Each one is listed in Decision history with Undo, and once undone it is never reapplied. Everything else still waits for you.'};
    }
}
