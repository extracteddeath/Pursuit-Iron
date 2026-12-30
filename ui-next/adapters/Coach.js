// Coach — board Coach (+ CoachTablet). Mode from screen.view.mode and the
// plan's continuous settings; the phase strip from plan weeks; "Planned vs
// observed" from readHistory against the plan's prescriptions; the next
// decision is reviewNextBlock (continuous plans, after the block's last
// week). Review opens the proposal (board CoachProposal) with that review.
import {focusNames} from '../../rewrite-engine/coach-view.mjs';
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {phaseTitle,exerciseName} from '../models/today.mjs';

const on=b=>b?'true':'false';
const PERMS=[['volume','Volume','Add or trim sets from repeated comparable exposures'],['deload','Deload and recovery','Only after broad repeated hard misses'],
    ['exercises','Exercises','Swap lifts that stall or bother you'],['phase','Phase','Advance or repeat a phase from your evidence'],
    ['split','Split','Change how days are organised'],['frequency','Frequency','Change training days per week']];

// Saved next-round preferences (native futureBlockIntent.proposed or a migrated
// queue), in words. They never apply until the next block is reviewed.
const QF={days:v=>v+' days a week',count:v=>v+' days a week',minutes:v=>v+'-minute sessions',maxVisits:v=>'at most '+v+' exercises a session',barbellCap:v=>'at most '+v+' barbell lifts a session',allowSupersets:v=>v?'supersets allowed':'no supersets',
    allowBodyweight:v=>v?'bodyweight allowed':'no bodyweight',equipment:v=>v.length+' equipment types',split:v=>'split '+String(v).replace(/_/g,' '),
    excludedExerciseIds:(v,s)=>v.length>4?v.length+' exercises left out':'no '+v.map(id=>exerciseName(s,id)).join(', '),musclePriorities:v=>focusNames({musclePriorities:v}).map(m=>m.toLowerCase()+' priority').join(', ')||'priorities changed'};
function queuedText(q,s){if(!q||typeof q!=='object')return 'Preferences saved';
    return Object.entries(q).map(([k,v])=>QF[k]?QF[k](v,s):k.replace(/([A-Z])/g,' $1').toLowerCase()).filter(Boolean).join(' · ')||'Preferences saved';}
// What the engine really goes by (coach-assessment.mjs, performance-records.mjs,
// coach-proposal-limits.mjs). None of these can be tuned yet.
const RULES=[{t:'Lighter week',d:'Suggested when at least 25% of comparable sets miss their reps, two training weeks in a row, on two or more lifts.'},
    {t:'Stalled lift',d:'Four comparable workouts of a lift with no gain.'},
    {t:'Never swapped',d:'Lifts you edited yourself, and your favorites.'}];
export class CoachAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={snoozed:false};this.blockEvidence=null;}
    mount(){this.closed=false;void this.load();}
    unmount(){this.closed=true;this.generation=(this.generation??0)+1;}
    evidenceKey(screen=this.screen){
        const p=screen?.view?.plan,w=p?.weeks.find(w=>w.id===screen.view.nextSession?.weekId)??p?.weeks.at(-1);
        return p&&w?JSON.stringify([screen.workspaceRevision,p.id,p.revision,w.blockId]):null;
    }
    async load(){
        const key=this.evidenceKey();
        if(!key||this.closed||this.loadingKey===key)return;
        const generation=this.generation=(this.generation??0)+1;
        this.loadingKey=key;
        const current=()=>!this.closed&&generation===this.generation&&this.evidenceKey()===key;
        try{
            const [workspaceRevision,planId,planRevision,blockId]=JSON.parse(key);
            const evidence=await this.session.readCoachBlockEvidence?.({workspaceRevision,planId,planRevision,blockId});
            if(!current())return;
            this.blockEvidence=evidence?.status==='coach_block_evidence_ready'&&evidence.workspaceRevision===workspaceRevision&&
                evidence.planId===planId&&evidence.planRevision===planRevision&&evidence.blockId===blockId?evidence:null;
            this.loadedKey=key;
            const q=this.session.readMigratedQueuedPreferences?await this.session.readMigratedQueuedPreferences({workspaceRevision}):null;
            if(current()){this.queued=q?.status==='queued_preferences_ready'?q.pending:null;this.queuedKey=key;}
        }catch{if(current()){this.blockEvidence=null;this.loadedKey=key;}}finally{if(this.loadingKey===key)this.loadingKey=null;if(current())this.forceUpdate();}
    }
    // The lifter's focus note for this program (engine profile event block_focus).
    async loadFocus(planId){
        this.focusFor=planId;
        const d=await this.session.readProfileDashboard?.({workspaceRevision:this.screen.workspaceRevision});
        if(this.focusFor!==planId||this.closed)return;
        const f=d?.status==='profile_dashboard_ready'?d.profile:null;
        this.focus={planId,note:f?.blockFocus?.find(x=>x.planId===planId)?.note??'',eventId:f?.blockFocusEventIds?.[planId]??null};
        this.forceUpdate();
    }
    async saveFocus(){
        const f=this.focus,draft=(this.state.focusDraft??f?.note??'').trim();
        if(!f||draft===f.note)return;
        const r=await this.session.reviewProfileChange({workspaceRevision:this.screen.workspaceRevision,type:'block_focus',value:{planId:f.planId,note:draft},previousEventId:f.eventId});
        const a=r?.approvalFingerprint?await this.session.acceptProfileChange({fingerprint:r.approvalFingerprint,accepted:true}):r;
        if(['profile_event_ready','profile_already_applied'].includes(a?.status)){
            this.focus={...f,note:draft,eventId:a.workspace?.profileEvents?.at(-1)?.id??f.eventId};this.setState({focusDraft:undefined,focusSaved:true});
        }else this.setState({focusSaved:false,deadMsg:'Focus note not saved · '+plainReason(a?.reason??'')});
    }
    renderVals(){
        const st=this.state,s=this.screen,v=s.view;
        if(s?.status!=='training_screen_ready')return {coachOver:'No program',coachWeek:'',phases:[],phaseCols:'1fr',changes:[],evidence:[],perms:[],nextTitle:'Choose a program first',nextText:'',nextOver:'',reviewLbl:'Open programs',review:()=>this.ctx.go('ProgramLibrary')};
        const plan=v.plan,mode=v.mode?.mode,auto=!!plan.continuous&&plan.continuous.preset==='auto_coach';
        const lib=s.library?.find(p=>p.id===s.selectedPlanId);
        const curWeek=plan.weeks.find(w=>w.id===v.nextSession?.weekId)??plan.weeks.at(-1);
        const block=plan.weeks.filter(w=>w.blockId===curWeek?.blockId);
        const blocks=[...new Set(plan.weeks.map(w=>w.blockId))];
        // Phase strip: consecutive weeks with the same phase across the plan.
        const segs=[];for(const w of plan.weeks){const last=segs.at(-1);if(last&&last.phase===w.phase)last.n++;else segs.push({phase:w.phase,n:1,start:w.absoluteWeek});}
        const cur=curWeek?.absoluteWeek??0;
        const phases=segs.map(g=>{const done=g.start+g.n-1<cur,now=cur>=g.start&&cur<g.start+g.n;
            return {t:phaseTitle(g.phase),bg:done||now?'var(--p)':'var(--schh)',bd:done||now?'none':'inset 0 0 0 1.5px var(--ov)',fg:now?'var(--p)':'var(--osv)',w:now?800:600};});
        const key=this.evidenceKey(),evidence=this.loadedKey===key?this.blockEvidence:null;
        if(key&&this.loadedKey!==key&&this.loadingKey!==key&&!this.closed)queueMicrotask(()=>void this.load());
        // A dash means "nothing to show"; while it is being read, say so.
        const none=key&&this.loadedKey!==key?'…':'—';
        const blockWeekIds=new Set(block.map(w=>w.id));
        const outstanding=plan.calendar?.entries?.filter(e=>blockWeekIds.has(e.weekId)&&['planned','issued'].includes(e.status));
        const remaining=evidence?.remaining??outstanding?.length??null;
        const allDone=plan.weeks.every(w=>w.status==='completed');
        const assessment=evidence?.assessment;
        const assessmentWeeks=evidence?.assessmentScope?.weeks??[];
        const assessed=assessment?.status==='coach_assessment_ready'&&assessment.evidence?.length===2&&
            assessmentWeeks.length===2&&assessment.evidence.every((e,i)=>e.weekId===assessmentWeeks[i].weekId);
        const hardMisses=assessed?assessment.evidence.reduce((n,e)=>n+e.hardMisses,0):null;
        const reasonText={TWO_PRODUCTIVE_WEEKS_REQUIRED:'Coach needs two completed productive weeks before assessing repeated hard misses.',
            FRESH_COMPARABLE_PRODUCTIVE_WEEKS_REQUIRED:'Coach needs fresh comparable productive weeks.',
            TIME_LIMITED_TRAINING_NOT_RECOVERY_EVIDENCE:'Shortened training does not establish a recovery signal.',
            COMPLETE_VERIFIED_WEEK_RECEIPTS_REQUIRED:'Coach needs complete verified weekly evidence.',
            INTERRUPTED_OR_INCOMPLETE_EVIDENCE:'Some work or effort evidence is incomplete.',
            NO_BROAD_RECOVERY_SIGNAL:'The reviewed weeks do not show a broad repeated recovery signal.',
            REPEATED_BROAD_HARD_MISSES:'Repeated hard misses support a review, not an automatic change.',
            PAIN_REPORTED:'Reported discomfort needs athlete review.'}[assessment?.reason]??'';
        const review=async()=>{
            if(!plan.continuous){this.ctx.go('CoachModes');return;}
            // Standing consent (CoachManage): at a completed block the athlete's tap is the
            // explicit boundary command; small accessory reductions apply without a draft.
            if(allDone&&plan.continuous.minorAutoEnabled===true){
                const before=plan;
                const a=await this.run(()=>this.session.applyAutomaticMinorCoachBoundary({workspaceRevision:this.screen.workspaceRevision}));
                if(['transaction_committed','transaction_already_applied'].includes(a?.status)){
                    const src=before.weeks.find(w=>w.id===a.receipt?.decision?.automaticMinorAdjustment?.sourceWeekId);
                    const after=this.screen.view?.plan,nb=after?.weeks?.find(w=>w.blockId===a.receipt?.decision?.automaticMinorAdjustment?.blockId);
                    const sets=w=>new Map(w.sessions.flatMap(x=>x.exercises.map(e=>[x.dayId+':'+e.exerciseId,e.sets])));
                    let rows=0,cut=0;if(src&&nb){const A=sets(src),B=sets(nb);for(const [k,n] of A){const m=B.get(k);if(m!=null&&m<n){rows++;cut+=n-m;}}}
                    this.setState({deadMsg:'Next block started with the small reductions you allowed'+(rows?': '+rows+' accessory '+(rows===1?'row':'rows')+' −1 set ('+cut+' sets a week)':'')+'. Undo in Coach settings › Decision history.'});
                    return;
                }
                if(!/NO_|NOT_ELIGIBLE|REQUIRED|REFUSED|UNCHANGED/.test(a?.reason??'')&&a?.reason)this.setState({deadMsg:'Automatic step skipped · '+plainReason(a.reason)});
            }
            const r=await this.run(()=>this.session.reviewNextBlock({workspaceRevision:this.screen.workspaceRevision}),{refresh:false});
            if(r?.status==='renewal_review_ready'||r?.status==='operation_review')this.ctx.go('CoachProposal',{review:r});
            else this.setState({deadMsg:'Not ready yet · '+plainReason(r?.reason??'')});
        };
        if(this.focusFor!==plan.id)queueMicrotask(()=>void this.loadFocus(plan.id));
        const perms=plan.continuous?.permissions??null;
        const pickMode=m=>{if((m==='auto')!==auto)this.ctx.go('CoachModes',{want:m});};
        return {
            gC:on(!auto),aC:on(auto),gBg:auto?'transparent':'var(--s)',gFg:auto?'var(--osv)':'var(--os)',aBg:auto?'var(--p)':'transparent',aFg:auto?'var(--op)':'var(--osv)',
            rules:RULES,modeText:(auto?'Auto Coach: when a block ends, Coach drafts the next one from your results. You approve it before anything changes.':'Guided: your program runs exactly as written. Coach shows how it\'s going and changes nothing.')+' In both, your next weights and reps come from what you log.',
            pickGuided:()=>pickMode('guided'),pickAuto:()=>pickMode('auto'),
            coachOver:(lib?.name??'Program')+' · Block '+(blocks.indexOf(curWeek?.blockId)+1),coachWeek:curWeek?'Week '+curWeek.weekInBlock+' of '+block.length:'',
            phases,phaseCols:segs.map(g=>g.n+'fr').join(' '),
            nextOver:plan.continuous?(allDone?'Next decision · now':'Next decision · after this block'):'Fixed '+(mode==='fixed_block'?'block':'cycle'),
            nextTitle:plan.continuous?(allDone?'Next block is ready to draft':remaining===null?'Block status unavailable':remaining+' session'+(remaining===1?'':'s')+' left in this block'):'Runs as written',
            nextText:plan.continuous?(allDone?(plan.continuous.minorAutoEnabled?'Small accessory reductions you allowed apply when you continue; anything bigger is drafted for your approval.':'Auto Coach drafts it from your completed workouts. Nothing changes until you approve.'):('When the block ends, Auto Coach drafts the next one from what you logged. You review every change first.'+(reasonText?' '+reasonText:'')))
                :'Switch to Auto Coach to have each block drafted from your results; you approve every change.',
            changes:[],snoozed:st.snoozed,snoozeTxt:'Reminder set. The next block waits for your review.',
            reviewLbl:plan.continuous?(allDone?(plan.continuous.minorAutoEnabled?'Continue':'Review changes'):'Preview next block'):'Coaching options',review:()=>void review(),
            laterP:on(st.snoozed),laterLbl:st.snoozed?'Reminded':'Later',later:()=>this.setState({snoozed:!st.snoozed}),
            evidence:[{v:evidence?evidence.performed+' / '+evidence.resolvedPlanned:none,l:'sets done of the sets planned'+(evidence?.skipped?' · '+evidence.skipped+' skipped':'')},
                {v:evidence?.rirCount?(evidence.averageRirDifference>=0?'+':'')+evidence.averageRirDifference.toFixed(1):none,l:'reps in reserve against the plan, on average'+(evidence?.rirCount?' · '+evidence.rirCount+' sets':'')},
                {v:evidence?.recordGroups==null?none:String(evidence.recordGroups),l:'new records this block'},
                {v:hardMisses===null?none:String(hardMisses),l:'sets short of the rep range at full effort'+(assessed?' · weeks '+assessmentWeeks.map(w=>w.absoluteWeek).join(' & '):'')}],
            // What Auto Coach may propose shows only in Auto Coach (Haiden's audit, Dec 29).
            permsOn:auto,perms:PERMS.map(([k,t,d],i)=>{const p=perms?!!perms[k]:false;return {t,d,on:on(p),line:'0',rad:i===0?'24px 24px 8px 8px':(i===PERMS.length-1?'8px 8px 24px 24px':'8px'),
                track:p?'var(--p)':'var(--schh)',bord:p?'none':'inset 0 0 0 2px var(--ol)',thumb:p?'var(--op)':'var(--ol)',size:p?'24px':'16px',x:p?'24px':'8px',
                flip:()=>this.ctx.go('CoachManage')};}),
            queuedOn:!!(plan.futureBlockIntent?.proposed||(this.queuedKey===key&&this.queued)),
            queuedTxt:queuedText(plan.futureBlockIntent?.proposed??(this.queuedKey===key?this.queued?.queued:null),s)+' · applies only after you review the next block',
            focusShow:true,focusDraft:st.focusDraft??this.focus?.note??'',
            setFocus:e=>this.setState({focusDraft:e.target.value.slice(0,120),focusSaved:false}),saveFocus:()=>void this.saveFocus(),
            focusKey:e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}},
            focusHint:plan.continuous?(st.focusSaved?'Saved. It shows with the next block\'s draft.':'Your words, kept with this program and shown when the next block is drafted.'):(st.focusSaved?'Saved with this program.':'Your words, kept with this program.'),
            deadOn:!!st.deadMsg,deadMsg:st.deadMsg??'',deadHide:()=>this.setState({deadMsg:''}),dead0:()=>this.ctx.go('CoachManage')
        };
    }
}
