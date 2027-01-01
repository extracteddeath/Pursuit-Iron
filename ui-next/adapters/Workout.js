// Workout logger — board Workout (+ WorkoutTablet at ≥840).
// Reads screen.view.activeWorkout and drives it only through session
// commands: event(complete | undo | edit_actual | skip | finish |
// reorder_live_exercises | pause/resume_workout_duration), adjustRest,
// applyLevel, reviewLiveSetAddition/acceptLiveSetAddition,
// saveExerciseNote, saveWorkoutNote, saveWorkoutFeedback.
// Values the board needs that the engine does not provide yet are listed in
// ui-next/ENGINE-HANDOFF.md and are either left out (gated) or shown empty.
import {plainReason} from '../models/plain-reason.mjs';
import {ADVICE_WHY} from '../../rewrite-engine/workout-advice-view.mjs';
import {barbellLimitText,barbellLimitOptionText} from '../../rewrite-engine/barbell-limit-note.mjs';
import {workoutNavLabel} from '../../modules/workout-nav-labels.js';
import {nextLiftBar,turnGroup} from '../../rewrite-engine/next-lift.mjs';
import {unlockChime,restChime,releaseChime} from '../models/rest-chime.mjs';
import {loggerPrefill} from '../../rewrite-engine/logger-prefill.mjs';
import {createCustomLift} from '../models/custom-lift.mjs';
import {createElement as h} from 'react';
import {fitsGear,readDefaultGear} from '../models/gym-fit.mjs';
import {eachLiftOnce} from '../../rewrite-engine/lift-machines.mjs';
import {Adapter} from '../board.js';
import {ProgressionSheet} from '../screens/progression-sheet.js';
import {methodTip} from '../../rewrite-engine/logger-tip.mjs';
import {LiftInfo} from '../layouts/LiftInfo.js';
import {LiftExtras} from '../screens/lift-extras.js';
import {Lineup} from '../layouts/Lineup.js';
import {LiftNotes} from '../layouts/LiftNotes.js';
import {noteLastsOf} from '../../rewrite-engine/lift-notes-view.mjs';
import {warmupStock} from '../models/lift-info.mjs';
import {readLiftInfoSources,liftInfoFromSources} from '../../rewrite-engine/lift-info-view.mjs';
import {reviewWarmupPreset} from '../../rewrite-engine/warmup-policy.mjs';
import {HoldTimer,HOLD_EXERCISES} from '../screens/hold-timer.js';
import {setCardBar,setCardRir,setCardE1rm,standardBarInventory} from '../models/logger-set-card.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {reviewRemainingWorkingLoad,reviewLiveSequence} from '../../rewrite-engine/session-runtime.mjs';
import {METHODS} from '../models/today.mjs';
import {rankExercises,exactLoadScope,loggerWorkingScope,loggerScopedHistory} from '../models/discovery-trends.mjs';
import {timerIdentity} from '../../rewrite-engine/workout-clock.mjs';
import {loggerClockValues} from '../models/logger-clock.mjs';
import {loggerDraftEstimate,loggerActualEstimate,loggerDraftRir} from '../models/logger-strength.mjs';
import {readTheme,setGymDark} from '../theme.js';
import {INJURY_REGIONS} from '../../rewrite-engine/injury-journal.mjs';
import {compileInjuryCatalogProjection} from '../../rewrite-engine/injury-catalog.mjs';
import {exerciseMuscles} from '../../rewrite-engine/exercise-groups.mjs';

// In-workout pain: report (or update) an injury, then optionally protect today's
// remaining sets with the engine's reviewed injury adjustment (fewer sets or stop).
const REGION={shoulder:'Shoulder',elbow:'Elbow',wrist:'Wrist',lower_back:'Low back',hip:'Hip',knee:'Knee',ankle:'Ankle',neck:'Neck',upper_back:'Upper back',chest:'Chest',core:'Core'};
const LEVELS=[['Mild','twinge'],['Moderate','sore'],['Sharp','sharp']];
const HURT_ACTS=[['Keep going','Logged only. This lift stays as planned.','monitor'],
    ['Fewer sets','Keeps about half of what’s left; the rest are skipped, not failed.','reduce'],
    ['Lighter today','Logged, then you pick a lighter weight for the rest of this lift.','reduce'],
    ['Swap for today','Logged, then pick a ranked alternative.','monitor'],
    ['Stop this lift','The remaining sets are skipped, not failed.','skip']];
const LOAD_WHY={INJURY_LOAD_REQUIRES_REDUCE_REPORT_NOT_STOP_OR_STRUCTURED:'only for a “fewer sets”-level report on an ordinary lift',INJURY_LOAD_REQUIRES_UNCHANGED_LOWER_PENDING_WORK:'the remaining sets were already changed',
    INJURY_LOAD_MUST_BE_BELOW_LAST_ACTUAL:'it must be below your last set',INJURY_LOAD_REQUIRES_REGISTERED_ORDINARY_WORKOUT:'not available in this kind of workout'};
const AMP_NAME={drop_set:'Drop set',myo_reps:'Myo reps',lengthened_partials:'Lengthened partials',rest_pause:'Rest-pause'};
const pctOf=(st,slot)=>st.calPct?.[slot]??90;
const PARTS=(()=>{const p=compileInjuryCatalogProjection();return p.status==='injury_catalog_ready'?p.exerciseParts:{};})();

const fmt=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
const e1=loggerDraftEstimate;
const num=n=>n==null?'—':Number.isInteger(n)?String(n):String(Number(Number(n).toFixed(2)));
const words=id=>String(id??'').replace(/[_:-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const PROGD={double:'Build reps, then raise the load',dynamic:'Progress each set from its previous result',ladder:'Build reps in steps before adding load',
    linear:'Add load as successful sessions accumulate',wave:'Vary load and reps across the block',percentage:'Set loads from a percentage of your max',top_set:'One heavy top set, then lighter back-offs',
    straight_curve:'Straight sets that follow the block’s intensity curve',e1rm:'Pick the load from your estimated max at the target effort'};
const DAY=t=>new Date(t).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
const radOf=(i,n)=>n===1?'24px':i===0?'24px 24px 8px 8px':(i===n-1?'8px 8px 24px 24px':'8px');


const CAL_WHY={CLEAN_SAME_WORKOUT_CALIBRATION_REQUIRED:'Log the calibration set with 3–8 reps and 1–4 reps left (rated, not prefilled), with no pain or interruption flags.',
    EXACT_CALIBRATION_STOCK_AND_EFFORT_REQUIRED:'Use a weight this equipment can load and rate the reps you had left.',
    SAME_WORKOUT_PERCENTAGE_FORECAST_UNRESOLVED:'The max from this set would put some planned sets below what your equipment can load (for example the light sets). A heavier calibration set fixes this.',
    SAME_WORKOUT_PERCENTAGE_BLOCK_FORECAST_UNRESOLVED:'The max from this set is too light for the whole block: some planned sets (like the deload week) would fall below what your equipment can load, such as the empty bar. A heavier calibration set fixes this.',
    UNRESOLVED_DEFERRED_PERCENTAGE_SLOT_REQUIRED:'This lift’s max is already set for today.',
    EXACT_UNAPPROVED_CALIBRATION_ABANDONMENT_REQUIRED:'You can’t stop now: working sets have started or a max is already approved. Finish the remaining calibration instead.',
    DEFERRED_PERCENTAGE_APPROVAL_REQUIRED:'Approve today’s max first.',
    EXACT_PARTIAL_PERCENTAGE_COMPLETION_REQUIRED:'Finishing without this lift is only possible for a two-lift first-week Rippler or J&T session with everything else done.',
    SAME_WORKOUT_PERCENTAGE_REGISTRY_RECONCILIATION_REQUIRED:'Saved training maxes changed since this workout started. Reopen the workout.'};
// RIR or RPE, kept on this device from one workout to the next.
const SCALE_KEY='pi:effort-scale';
const savedScale=()=>{try{return globalThis.localStorage?.getItem(SCALE_KEY)==='rpe'?'rpe':'rir';}catch{return 'rir';}};
const saveScale=k=>{try{globalThis.localStorage?.setItem(SCALE_KEY,k);}catch{}return k;};
// Drop sets and the like follow a hard last set.
const canAmp=ex=>{const last=ex.rows.filter(r=>r.kind==='working').at(-1);
    return last?.status==='performed'&&!ex.rows.some(r=>r.kind==='extension')&&last.actual?.rir!=null&&last.actual.rir<=2;};
// A rep range, or the one number when both ends are the same.
const span=r=>r[0]===r.at(-1)?String(r[0]):r.join('–');
const initials=n=>n.split(/[\s-]+/).filter(x=>/^[A-Za-z]/.test(x)).slice(0,2).map(x=>x[0].toUpperCase()).join('');
// The row of lifts keeps the current one in view, with a little of the one before it.
function followLift(){
    for(const row of globalThis.document?.querySelectorAll('[role=tablist][aria-label=Exercises]')??[]){
        const now=row.querySelector('[aria-selected=true]');if(!now)continue;
        const r=row.getBoundingClientRect(),n=now.getBoundingClientRect();
        if(n.left<r.left||n.right>r.right)row.scrollBy({left:n.left-r.left-48,behavior:'smooth'});
        if(n.top<r.top||n.bottom>r.bottom)row.scrollBy({top:n.top-r.top-48,behavior:'smooth'});
    }
}
// Gear a bodyweight lift needs that the gym doesn't list.
const GEAR_NAME={pullup_bar:'pull-up bar',pullup:'pull-up bar',dip:'dip station'};
const storedPos=k=>{try{return globalThis.localStorage?.getItem(k)??null;}catch{return null;}};
const storePos=(k,v)=>{try{globalThis.localStorage?.setItem(k,String(v));}catch{}};
export class WorkoutAdapter extends Adapter{
    constructor(ctx){
        super(ctx);
        this.drafts={};   // rowId → {w,r,rir}: what the athlete has typed but not logged
        this.state={pos:null,sel:null,sheet:null,last:false,warmOpen:false,focus:false,scale:savedScale(),dark:false,gripOn:false,restMin:false,
            snack:null,lineup:false,exTab:'today',whyOpen:false,skipConfirm:false,levelW:null,levelAvg:true,feel:{},finNote:''};
        this.hist=null;this.notes=null;
    }
    mount(){
        this.historyClosed=false;
        this.mountGeneration=(this.mountGeneration??0)+1;
        this.tick=setInterval(()=>{this.forceUpdate();void this.restAlert();},1000);
        // The lifter's own touch lets the rest chime play later (a page can't start sound by itself).
        this.unlock=()=>unlockChime();try{document.addEventListener('pointerdown',this.unlock,{passive:true});}catch{}
        void this.restAlert();
        this.loggerHistoryMode=typeof this.session.readLoggerHistory==='function';
        if(this.loggerHistoryMode)void this.loadLoggerHistory();else void this.loadHistory();
        void this.loadInj();
    }
    // Review the authoritative monotonic clock, never deliver from wall time
    // alone. Claim the exact due generation before the external effect.
    // Durable acknowledgement is intentionally at-most-once delivery, not
    // a guarantee that the OS vibrated while the app was suspended.
    async restAlert(){
        const a=this.active,s=this.screen;
        if(!a||this.alertBusy||this.busy||this.eventBusy||this.historyClosed)return;
        const gen=this.mountGeneration,timer=timerIdentity(a);
        let reopened=false;
        const owns=()=>!this.historyClosed&&this.mountGeneration===gen&&this.active?.workoutId===a.workoutId&&timerIdentity(this.active)===timer;
        this.alertBusy=true;
        try{
            const c=await this.session.reviewClock?.(),al=c?.restAlert;
            if(!owns()||this.busy||this.eventBusy||this.screen.workspaceRevision!==s.workspaceRevision||
                this.active?.revision!==a.revision)return;
            this.clockProjection=c?.status==='workout_clock_ready'&&c.workspaceRevision===s.workspaceRevision&&c.workoutRevision===a.revision?c:null;
            this.forceUpdate();
            // The app was closed or reloaded: its clock starts again, so the time
            // and the rest countdown would stand still until the next logged set.
            reopened=!this.reopenedWorkout&&['CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED','MONOTONIC_CLOCK_ROLLBACK'].includes(c?.reason);
            if(!this.clockProjection||!al||al.workoutId!==a.workoutId||this.alertDone===al.id)return;
            const result=await this.run(()=>this.session.acknowledgeRestAlert({
                workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,alertId:al.id}));
            if(result?.status!=='training_ready'||!owns())return;
            this.alertDone=al.id;
            this.deliverRestAlert();
        }finally{
            this.alertBusy=false;
            if(reopened&&owns()&&!this.busy&&!this.eventBusy){this.reopenedWorkout=a.workoutId;await this.recover();}
        }
    }
    deliverRestAlert(){
        restChime();
        try{navigator.vibrate?.([180,90,180]);}catch{}
        try{if(document.hidden&&typeof Notification!=='undefined'&&Notification.permission==='granted')
            new Notification('Rest is up',{body:'Next set is ready',tag:'pi-rest',silent:false});}catch{}
    }
    // Reopened mid-exercise: review advice once for the exercise in progress (read-only review).
    adviceOnOpen(){
        if(this.adviceTried)return;const a=this.active;if(!a)return;this.adviceTried=true;
        const slot=a.rows.find(r=>r.kind==='working'&&r.status==='pending'&&a.rows.some(x=>x.identity.slotId===r.identity.slotId&&x.kind==='working'&&x.status==='performed'))?.identity.slotId;
        if(slot)queueMicrotask(()=>void this.loadAdvice(slot));
    }
    async loadInj(){
        const d=await this.fetch(rev=>this.session.readInjuryDashboard({workspaceRevision:rev}));
        this.injD=d?.status==='injury_dashboard_ready'?d:null;this.forceUpdate();
    }
    // Regions this exercise loads first, then the rest.
    hurtRegions(ex){const parts=new Set(PARTS[ex.exerciseId]??[]);
        const hit=Object.keys(REGION).filter(k=>INJURY_REGIONS[k].some(p=>parts.has(p)));
        return [...hit,...Object.keys(REGION).filter(k=>!hit.includes(k))].slice(0,6);}
    async saveHurt(ex){
        const st=this.state,h=st.hurt??{};
        // Second tap: approve the reviewed protection for today's remaining sets.
        if(st.hurtRv){let r=await this.run(()=>this.session.acceptInjuryWorkoutChange({fingerprint:st.hurtRv.approvalFingerprint,accepted:true}));
            if(/CLOCK/.test(r?.reason??'')&&await this.recover()){const r2=await this.run(()=>this.session.reviewInjuryWorkoutChange({workspaceRevision:this.screen.workspaceRevision,action:'apply',slotIds:[ex.slotId]}),{refresh:false});
                if(r2?.status==='injury_adjustment_review'){this.setState({hurtRv:r2});this.snack('Workout restored · check it again, then approve');return;}r=r2;}
            if(['injury_adjustment_ready','injury_adjustment_already_applied'].includes(r?.status)){const lv=st.hurtRv.proposal.action==='reduce_load';
                this.setState({sheet:null,hurtRv:null,hurt:null,hurtStage:null});this.snack(lv?'Rest of '+ex.n+' lowered to '+st.hurtRv.proposal.loadReview.load+' '+ex.unit+'. Undo from the banner.':'Protected · '+st.hurtRv.proposal.rowIds.length+' sets skipped. Undo from the banner.');await this.loadInj();}
            else{this.setState({hurtRv:null});this.snack('Not applied · '+plainReason(r?.reason??''));}
            return;}
        // Lighter today, step 2: review the athlete-picked lower load for the remaining sets.
        if(st.hurtStage==='load'){
            if(!h.load){this.snack('Pick a lighter weight');return;}
            const r=await this.run(()=>this.session.reviewInjuryWorkoutChange({workspaceRevision:this.screen.workspaceRevision,action:'reduce_load',slotIds:[ex.slotId],load:h.load}),{refresh:false});
            if(r?.status!=='injury_adjustment_review'){this.snack('Can’t lower it · '+(LOAD_WHY[r?.reason]??plainReason(r?.reason??'')));return;}
            this.setState({hurtRv:r});return;}
        if(!h.region){this.snack('Pick where it hurts');return;}
        const act=HURT_ACTS[h.act??0],level=LEVELS[h.sev??0][1];
        const same=(this.injD?.injuryHistory??[]).find(x=>x.state==='active'&&x.lastReport?.region===h.region);
        const report={region:h.region,side:same?.lastReport?.side??'unspecified',level,impact:act[2],note:'During '+ex.n,onset:new Date().toISOString().slice(0,10)};
        const rv=await this.run(()=>this.session.reviewInjuryChange({workspaceRevision:this.screen.workspaceRevision,action:'report',report,
            ...(same?{injuryId:same.injuryId,previousEventId:same.latestEventId}:{})}),{refresh:false});
        if(rv?.status!=='injury_change_review'){this.snack('Not logged · '+plainReason(rv?.reason??''));return;}
        const a=await this.run(()=>this.session.acceptInjuryChange({fingerprint:rv.approvalFingerprint,accepted:true}));
        if(!['injury_event_ready','injury_already_applied'].includes(a?.status)){this.snack('Not logged · '+plainReason(a?.reason??''));return;}
        await this.loadInj();
        if(act[0]==='Swap for today'){this.setState({hurt:null});this.snack('Logged to your injury journal');void this.openSwap(ex);return;}
        if(act[2]==='monitor'){this.setState({sheet:null,hurt:null});this.snack('Logged to your injury journal · nothing else changed');return;}
        if(act[0]==='Lighter today'){if(!this.lighterLoads(ex).length){this.setState({sheet:null,hurt:null});this.snack('Logged. No lighter weight on your equipment below today’s; use Fewer sets instead.');return;}
            this.setState({hurtStage:'load',hurt:{...h,load:null}});return;}
        const slot=this.injD?.restrictions?.slots?.find(x=>x.slotId===ex.slotId);
        if(!slot||slot.impact==='monitor'||!slot.proposedSkipRowIds.length){this.setState({sheet:null,hurt:null});this.snack('Logged. No sets left to change for this lift.');return;}
        if(slot.structuredProtocolReviewRequired){this.setState({sheet:null,hurt:null});this.snack('Logged. This lift’s protocol can’t be trimmed here; use Skip exercise in its menu if you need to stop.');return;}
        const r=await this.run(()=>this.session.reviewInjuryWorkoutChange({workspaceRevision:this.screen.workspaceRevision,action:'apply',slotIds:[ex.slotId]}),{refresh:false});
        if(r?.status!=='injury_adjustment_review'){this.setState({sheet:null});this.snack('Logged; protection not available · '+plainReason(r?.reason??''));return;}
        this.setState({hurtRv:r});
    }
    async injAction(ex){
        const d=this.injD,st=this.state;
        if(d?.undoLoadOperationId&&!d?.undoOperationId){
            if(st.injUndo!==d.undoLoadOperationId){this.setState({injUndo:d.undoLoadOperationId});this.snack('Put the weights back? Tap again to confirm.');return;}
            const go=async()=>{const r=await this.run(()=>this.session.reviewInjuryWorkoutChange({workspaceRevision:this.screen.workspaceRevision,action:'undo_load',sourceOperationId:d.undoLoadOperationId}),{refresh:false});
                return r?.status==='injury_adjustment_review'?await this.run(()=>this.session.acceptInjuryWorkoutChange({fingerprint:r.approvalFingerprint,accepted:true})):r;};
            let a=await go();if(/CLOCK/.test(a?.reason??'')&&await this.recover())a=await go();
            this.setState({injUndo:null});this.snack(['injury_adjustment_ready','injury_adjustment_already_applied'].includes(a?.status)?'Weights restored':'Can’t undo · '+plainReason(a?.reason??''));
            await this.loadInj();return;}
        if(d?.undoOperationId){
            if(st.injUndo!==d.undoOperationId){this.setState({injUndo:d.undoOperationId});this.snack('Put the skipped sets back? Tap again to confirm.');return;}
            const r=await this.run(()=>this.session.reviewInjuryWorkoutChange({workspaceRevision:this.screen.workspaceRevision,action:'undo',sourceOperationId:d.undoOperationId}),{refresh:false});
            let a=r?.status==='injury_adjustment_review'?await this.run(()=>this.session.acceptInjuryWorkoutChange({fingerprint:r.approvalFingerprint,accepted:true})):r;
            // The app was closed since: recover the workout clock, then review and apply again.
            if(/CLOCK/.test(a?.reason??'')&&await this.recover()){const r2=await this.run(()=>this.session.reviewInjuryWorkoutChange({workspaceRevision:this.screen.workspaceRevision,action:'undo',sourceOperationId:d.undoOperationId}),{refresh:false});
                a=r2?.status==='injury_adjustment_review'?await this.run(()=>this.session.acceptInjuryWorkoutChange({fingerprint:r2.approvalFingerprint,accepted:true})):r2;}
            this.setState({injUndo:null});
            this.snack(['injury_adjustment_ready','injury_adjustment_already_applied'].includes(a?.status)?'Sets restored':
                a?.reason==='UNDO_REQUIRES_LATEST_UNCHANGED_ADJUSTMENT'?'Can’t undo any more: the workout changed since (or the app was closed). The skipped sets stay skipped.':
                'Can’t undo · '+plainReason(a?.reason??''));
            await this.loadInj();return;}
        const inj=this.injFor(ex);if(!inj)return;
        if(st.injResolve!==inj.injuryId){this.setState({injResolve:inj.injuryId});this.snack('Mark it as feeling fine? Tap again to confirm.');return;}
        const rv=await this.run(()=>this.session.reviewInjuryChange({workspaceRevision:this.screen.workspaceRevision,action:'resolve',injuryId:inj.injuryId,previousEventId:inj.latestEventId}),{refresh:false});
        const a=rv?.status==='injury_change_review'?await this.run(()=>this.session.acceptInjuryChange({fingerprint:rv.approvalFingerprint,accepted:true})):rv;
        this.setState({injResolve:null});this.snack(['injury_event_ready','injury_already_applied'].includes(a?.status)?'Marked as feeling fine':'Not saved · '+plainReason(a?.reason??''));
        await this.loadInj();
    }
    // Lighter loads the athlete can pick: exact registered stock below every pending target and the last actual.
    // Next-set coaching and adaptive rest (plan preferences liveAdjustmentEnabled /
    // adaptiveRestEnabled). Reviewed after each working set; shown on the next
    // pending row; Apply = acceptWorkoutAdvice (today only), Keep = dismiss.
    async loadAdvice(slotId){
        const pr=this.screen.view?.plan?.preferences;
        if(!pr?.liveAdjustmentEnabled&&!pr?.adaptiveRestEnabled)return;
        const a=this.active;if(!a||!slotId)return;
        const r=await this.session.reviewWorkoutAdvice({workspaceRevision:this.screen.workspaceRevision,workoutRevision:a.revision,slotId});
        this.setState({advice:r?.status==='workout_advice_ready'?{slotId,r}:null,adviceKept:{}});
    }
    async useAdvice(kind,id){
        const a=this.active;
        const r=await this.run(()=>this.session.acceptWorkoutAdvice({workspaceRevision:this.screen.workspaceRevision,workoutRevision:a.revision,kind,adviceId:id,accepted:true}));
        const ok=!/unresolved|refus/.test(r?.status??'');
        this.setState({advice:null});this.snack(ok?(kind==='live'?'Next set updated · today only':'Rest updated for this countdown'):'Not applied · '+plainReason(r?.reason??r?.status));
    }
    adviceFor(row){
        const A=this.state.advice;if(!A)return null;
        const kept=this.state.adviceKept??{};
        for(const kind of ['live','rest']){const x=A.r[kind]?.advice;if(!x||kept[kind])continue;
            if(kind==='live'&&x.rowId!==row.id)continue;
            if(kind==='rest'&&this.active.rows.find(r=>r.status==='pending'&&r.kind==='working')?.id!==row.id)continue;
            return {kind,x,why:ADVICE_WHY[A.r[kind].reason]??ADVICE_WHY[x.kind]??'Based on your recorded sets · today only'};}
        return null;
    }
    lighterLoads(ex){
        const st=this.wv?.actualEntryStock?.bySlotId?.[ex.slotId],loads=(st?.loads??[]).map(x=>x/100);
        const pend=ex.rows.filter(r=>r.kind==='working'&&r.status==='pending').map(r=>r.target.load).filter(Number.isFinite);
        const last=ex.rows.filter(r=>r.kind==='working'&&r.status==='performed').at(-1)?.actual?.load;
        const cap=Math.min(...pend,...(Number.isFinite(last)?[last]:[]));
        return pend.length&&Number.isFinite(cap)?loads.filter(l=>l>0&&l<cap).sort((a,b)=>b-a).slice(0,4):[];
    }
    // The active injury whose area this exercise loads (the engine's area match, not a diagnosis).
    injFor(ex){const parts=new Set(PARTS[ex.exerciseId]??[]);
        return (this.injD?.injuryHistory??[]).find(x=>x.state==='active'&&(x.lastReport.region?INJURY_REGIONS[x.lastReport.region]:[x.lastReport.part]).some(p=>parts.has(p)))??null;}
    unmount(){this.historyClosed=true;clearInterval(this.tick);try{document.removeEventListener('pointerdown',this.unlock);}catch{}releaseChime();}
    async loadHistory(){
        const gen=this.mountGeneration,id=this.active?.workoutId;
        const r=await this.fetch(rev=>this.session.readHistory({workspaceRevision:rev,limit:50}));
        if(!this.historyClosed&&this.mountGeneration===gen&&this.active?.workoutId===id&&r?.status==='training_history_ready'){
            this.hist=r;this.forceUpdate();
        }
    }
    // A Freestyle (quick) workout lives in freestyleView; a scheduled one in view.
    get wv(){return this.screen?.freestyleView??this.screen?.view;}
    get active(){return this.wv?.activeWorkout??null;}
    // Exercise groups in live order, with rows warm-ups → working → extensions.
    model(){
        const a=this.active,v=this.wv;
        const order=[...new Set(a.rows.map(r=>r.identity.slotId))];
        const stockBy=v.actualEntryStock?.bySlotId??{};
        const prev=v.previousActuals?.byRowId??{};
        const groups=a.executionGroups??[];
        return order.map((slotId,idx)=>{
            const rows=a.rows.filter(r=>r.identity.slotId===slotId);
            const iss=a.issuance.exercises?.find(e=>e.identity.slotId===slotId)??a.issuance.freestyle?.exercises?.find?.(e=>e.identity?.slotId===slotId)??null;
            const exerciseId=rows[0].identity.exerciseId,cat=EXERCISES.find(e=>e.id===exerciseId);
            const custom=this.screen.personalExerciseLibrary?.find?.(x=>x.entry?.id===exerciseId)?.entry;
            const stock=stockBy[slotId];
            const loads=(stock?.loads??[]).map(x=>x/100);
            const steps=loads.slice(1).map((x,i)=>+(x-loads[i]).toFixed(2)).filter(x=>x>0);
            const step=steps.length?Math.min(...steps):5;
            const equipmentRow=rows.find(r=>r.id===this.state.sel?.rowId)??rows.find(r=>r.kind==='working'&&r.status==='pending')??rows.find(r=>r.status==='pending')??rows.at(-1);
            const pending=rows.find(r=>r.kind==='working'&&r.status==='pending');
            const warmupMatches=!pending||['gymId','equipmentInstanceId','attachmentId'].every(k=>equipmentRow.identity[k]===pending.identity[k]);
            const labels=this.screen.activeEquipmentLabels?.[equipmentRow.id];
            const binding=equipmentRow.identity;
            const setup=this.screen.registeredExerciseSetups?.find(v=>v.gymId===binding.gymId&&v.exerciseId===binding.exerciseId&&
                v.equipmentInstanceId===binding.equipmentInstanceId&&v.attachments.includes(binding.attachmentId));
            const gear=setup?.equipmentLabel??labels?.equipmentLabel;
            const bar=setup?.loadingConvention==='barbell_total';
            const db=setup?.loadingConvention==='dumbbell_per_hand';
            const pc=iss?.progressionContext;
            const method=iss?.strengthScheme?(iss.strengthScheme.kind==='top_backoff'?'top_set':'straight_curve'):pc?.straightCurve?'straight_curve':pc?.method??null;
            const range=Array.isArray(pc?.reps)?pc.reps:null;
            const group=groups.find(g=>g.optionIds?.includes?.(slotId));
            return {slotId,exerciseId,idx,rows,iss,cat,stock,loads,step,bar,db,gear,warmupMatches,method,range,group,
                n:custom?.name??cat?.name??words(exerciseId),unit:rows[0].target?.unit??'lb',
                barWeight:stock?.plateInventory?.barWeight??null,plateInv:stock?.plateInventory??null,
                rest:rows.find(r=>r.kind==='working')?.target?.restSeconds??120,prev};
        });
    }
    draft(row){
        const d=this.drafts[row.id];if(d)return d;
        // Editing one logged field starts from the actual values, not the
        // old planned target. Preserve the other fields and reported effort.
        if(row.status==='performed'&&row.actual)return {w:num(row.actual.load),r:String(row.actual.reps),rir:row.actual.rir==null?'':String(row.actual.rir)};
        // The shared prefill (rewrite-engine/logger-prefill.mjs), as Android's logger has it.
        const f=loggerPrefill(row,this.active?.rows??[],this.wv?.previousActuals,
            (this.wv?.actualEntryStock?.bySlotId?.[row.identity?.slotId]?.loads??[]).map(x=>x/100),this.active?.events);
        return {w:f.load==null?'':num(f.load),r:String(f.reps),rir:f.rir==null?'':String(f.rir)};
    }
    setDraft(row,patch){this.drafts[row.id]={...this.draft(row),...patch};this.forceUpdate();}
    loadable(ex,w){
        const n=Number(w);if(!Number.isFinite(n)||n<0)return false;
        if(!ex.loads.length)return true;
        return ex.loads.some(x=>Math.abs(x-n)<1e-6);
    }
    snap(ex,w,dir){
        const n=Number(w)||0;
        if(!ex.loads.length){const k=dir<0?Math.floor(n/ex.step):Math.ceil(n/ex.step);return num(Math.max(0,k*ex.step));}
        const below=ex.loads.filter(x=>x<=n+1e-9),above=ex.loads.filter(x=>x>=n-1e-9);
        return num(dir<0?(below.at(-1)??ex.loads[0]):(above[0]??ex.loads.at(-1)));
    }
    loggerHistoryKey(active=this.active){
        if(!active)return null;
        const grouped=new Map();
        for(const row of active.rows){const rows=grouped.get(row.identity.slotId)??[];rows.push(row);grouped.set(row.identity.slotId,rows);}
        const scopes=[...new Set([...grouped.values()].map(loggerWorkingScope).filter(Boolean))].sort();
        return JSON.stringify([active.workoutId,scopes]);
    }
    async loadLoggerHistory(){
        const key=this.loggerHistoryKey(),gen=this.mountGeneration;
        if(!key||this.historyClosed||this.loggerReadPending||this.loggerHistoryCache?.key===key||
            (this.loggerRetry?.key===key&&Date.now()<this.loggerRetry.at))return;
        this.loggerReadPending=true;
        try{
            const result=await this.fetch((rev,s)=>{
                const active=(s.freestyleView??s.view)?.activeWorkout;
                if(this.historyClosed||this.mountGeneration!==gen||this.loggerHistoryKey(active)!==key)
                    return {status:'history_unavailable',reason:'HISTORY_READ_SUPERSEDED'};
                return this.session.readLoggerHistory({workspaceRevision:rev,workoutId:active.workoutId,workoutRevision:active.revision});
            });
            if(this.historyClosed||this.mountGeneration!==gen||this.loggerHistoryKey()!==key)return;
            if(result?.status==='logger_history_ready'){
                this.loggerHistoryCache={key,byScope:result.byScope};this.loggerRetry=null;
            }else this.loggerRetry={key,at:Date.now()+3000};
        }catch{this.loggerRetry={key,at:Date.now()+3000};}
        finally{this.loggerReadPending=false;if(!this.historyClosed&&this.mountGeneration===gen)this.forceUpdate();}
    }
    scopedHistory(ex){
        const scope=loggerWorkingScope(ex.rows);
        if(this.loggerHistoryMode){
            if(!scope)return {best:null,sessions:[]};
            const key=this.loggerHistoryKey();
            if(this.loggerHistoryCache?.key===key)return this.loggerHistoryCache.byScope[scope]??{best:null,sessions:[]};
            if(!this.loggerReadPending&&(!this.loggerRetry||this.loggerRetry.key!==key||Date.now()>=this.loggerRetry.at))
                queueMicrotask(()=>void this.loadLoggerHistory());
            return {best:null,sessions:[]};
        }
        const summary=loggerScopedHistory(this.hist,scope);
        if(!scope||this.hist?.hasMore!==true)return summary;
        // The first global page can miss infrequently trained movements.
        // One bounded exact-scope history read supplies the recent sessions,
        // and one engine record supplies the all-time comparable estimate.
        const records=this.scopeRecords??=new Map(),id=this.active?.workoutId,gen=this.mountGeneration;
        const key=JSON.stringify([id,scope]);
        if(!records.has(key)){
            records.set(key,{pending:true,best:null,sessions:summary.sessions});
            queueMicrotask(async()=>{
                const current=()=>!this.historyClosed&&this.mountGeneration===gen&&this.active?.workoutId===id;
                if(!current())return;
                const [exerciseId]=JSON.parse(scope);
                const result=await this.fetch(async rev=>{
                    if(!current())return {status:'history_unavailable',reason:'HISTORY_READ_SUPERSEDED'};
                    const hist=await this.session.readHistory({workspaceRevision:rev,limit:4,filter:{exerciseId,equipmentScope:scope}});
                    if(!['training_history_ready','controller_unresolved','training_screen_unresolved'].includes(hist?.status))return hist;
                    if(hist.status!=='training_history_ready'&&hist.reason!=='HISTORY_EQUIPMENT_SCOPE_UNAVAILABLE'&&hist.reason!=='HISTORY_EXERCISE_UNAVAILABLE')return hist;
                    const d=await this.session.readPerformanceDashboard({workspaceRevision:rev,scope});
                    if(d?.status!=='performance_dashboard_ready'&&d?.reason!=='PERFORMANCE_SCOPE_UNAVAILABLE')return d;
                    if(hist.status==='training_history_ready'&&hist.workspaceRevision!==rev||d?.status==='performance_dashboard_ready'&&d.workspaceRevision!==rev)
                        return {status:'history_unavailable',reason:'LOGGER_HISTORY_VIEW_STALE'};
                    const selected=d?.selected,v=d?.records?.estimated1RM?.value;
                    return {status:'logger_scope_ready',best:exactLoadScope(selected,selected?.unit)===scope&&Number.isFinite(v)&&v>0?v/100:null,
                        sessions:loggerScopedHistory(hist,scope).sessions};
                });
                if(!current())return;
                if(result?.status==='logger_scope_ready')records.set(key,result);
                else records.set(key,{best:null,sessions:summary.sessions,retryAt:Date.now()+3000});
                this.forceUpdate();
            });
        }
        const record=records.get(key);
        if(record?.retryAt&&Date.now()>=record.retryAt)records.delete(key);
        return record??summary;
    }
    best(ex){return this.scopedHistory(ex).best;}
    sessions(ex,n=4){return this.scopedHistory(ex).sessions.slice(0,n);}
    async ev(type,extra={}){
        if(this.eventBusy||this.busy)return {status:'busy'};
        const initial=this.active,gen=this.mountGeneration;
        if(!initial||this.historyClosed)return {status:'training_screen_unresolved',reason:'WORKOUT_VIEW_STALE'};
        this.eventBusy=true;
        try{
            const attempt=async()=>{
                const s=this.screen,a=this.active;
                if(!a||a.workoutId!==initial.workoutId||this.historyClosed||this.mountGeneration!==gen)
                    return {status:'training_screen_unresolved',reason:'WORKOUT_VIEW_STALE'};
                return this.run(()=>this.session.event({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,type,...extra}));
            };
            let r=await attempt();
            // Hold ownership through recovery and the single retry.
            if(r?.reason==='WORKOUT_CLOCK_REVIEW_REQUIRED'&&!this.historyClosed&&this.mountGeneration===gen&&
                this.active?.workoutId===initial.workoutId&&await this.recover())r=await attempt();
            return r;
        }finally{this.eventBusy=false;}
    }
    async recover(){
        const a=this.active,s=this.screen;
        // A rest that ran out while the app was closed is over; one still running
        // starts again. A drop set or superset waiting on its rest always does.
        const waits=a.timer?.executionGroupId&&a.timer.nextRowId||a.rows.some(x=>x.kind==='extension'&&x.status==='pending');
        const over=a.timer&&!a.timer.control&&Date.now()>=a.timer.deadline;
        const choice=a.timer&&(waits||!over)?'restart_remaining':'dismiss_countdown';
        const r=await this.run(()=>this.session.recoverClock({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,choice,accepted:true}));
        if(r?.status==='training_ready'){this.recoveredAt=Date.now();this.setState({recovered:{at:Date.now(),sets:this.active.rows.filter(x=>x.status==='performed'&&x.kind!=='warmup'||x.status==='performed'&&x.kind==='warmup'&&this.calibrationRow(x)).length}});return true;}
        this.fail(r,'Clock not recovered');return false;
    }
    fail(r,prefix){
        if(r?.status==='training_ready')return false;
        if(r?.status==='busy')return true;
        const why=plainReason(r?.detail?.reason??r?.reason??r?.status??'unknown');
        this.snack((prefix??'Not saved')+' · '+why);return true;
    }
    renderVals(){
        this.adviceOnOpen();
        const a=this.active,st=this.state,now=Date.now();
        if(!a)return {...this.emptyVals(),deadOn:true,deadMsg:'No workout in progress.'};
        const list=this.model();
        // The current exercise is sticky: finishing its last set shows the
        // "done" card with Next, as on the board, instead of jumping ahead.
        // Reopened mid-workout, the logger opens on the lift the lifter was on (audit, Dec 29);
        // a fresh one on the first lift with sets to do.
        const posKey='pi-logger-pos:'+(this.active?.workoutId??'');
        if(st.pos==null){const kept=Number(storedPos(posKey));st.pos=Number.isSafeInteger(kept)&&kept>=0&&kept<list.length?kept:Math.max(0,list.findIndex(e=>e.rows.some(r=>r.status==='pending')));}
        const pos=Math.min(list.length-1,Math.max(0,st.pos));
        storePos(posKey,pos);
        if(this.shownPos!==posKey+pos){this.shownPos=posKey+pos;setTimeout(followLift,60);}
        const ex=list[pos],unit=ex.unit,stepTxt=num(ex.step)+' '+unit;
        const best=this.best(ex);
        const working=r=>r.kind==='working',warm=r=>r.kind==='warmup';
        const doneRow=r=>r.status!=='pending';
        const firstOpen=ex.rows.findIndex(r=>r.status==='pending');
        const selIdx=st.sel&&st.sel.slot===ex.slotId?ex.rows.findIndex(r=>r.id===st.sel.rowId):firstOpen;
        const warmN=ex.rows.filter(warm).length,warmDone=ex.rows.filter(warm).every(doneRow);
        const hideWarm=warmN>0&&warmDone&&!st.warmOpen&&!(selIdx>=0&&warm(ex.rows[selIdx]));
        let workNo=0;
        const calR=this.calRow(ex);
        const labels=ex.rows.map(r=>r===calR?'C':r.kind==='warmup'?'W':r.kind==='extension'?({rest_pause:'RP',drop_set:'D',myo_reps:'M',lengthened_partials:'LP'}[r.techniqueType]??'E'):String(++workNo));
        const rangeTxt=(r)=>{const t=r.target??r.issuedTarget,rr=ex.range&&working(r)&&['double','dynamic','ladder'].includes(ex.method)?ex.range:null;
            return (rr?(rr[0]===rr[1]?rr[0]:rr[0]+'–'+rr[1]):(Array.isArray(t.reps)?t.reps.join('–'):t.reps))+(t.load==null?'':' @ '+num(t.load));};
        const lastOf=r=>ex.prev[r.id]?.actual??null;
        const bestIdx=(()=>{if(!loggerWorkingScope(ex.rows))return -1;let bi=-1,bv=0;ex.rows.forEach((r,j)=>{if(r.status==='performed'&&working(r)){const v=loggerActualEstimate(r);if(v>bv){bv=v;bi=j;}}});return bi;})();
        const clockVals=loggerClockValues(a,this.screen.workspaceRevision,this.clockProjection);
        const timer=a.timer,left=clockVals.left,over=clockVals.over;
        const logRow=async(row,i)=>{
            if(this.busy||this.eventBusy||this.active?.workoutId!==a.workoutId||this.active?.rows.find(x=>x.id===row.id)?.status!==row.status)return;
            if(row.status==='performed'){
                const r=await this.ev('undo',{rowId:row.id});
                if(!this.fail(r,'Couldn\'t undo'))this.snack((warm(row)?'Warm-up':'Set '+labels[i])+' un-logged');
                return;
            }
            if(row.status==='skipped'){
                // B1127: a skipped set goes back to pending with a tap.
                const r=await this.ev('undo',{rowId:row.id});
                if(!this.fail(r,'Couldn\'t bring the set back'))this.snack((warm(row)?'Warm-up':'Set '+labels[i])+' back to do');
                return;
            }
            const submittedDraft=this.drafts[row.id],d=this.draft(row),w=Number(d.w),reps=Number(d.r);
            if(d.w===''){this.snack('Enter the weight you used');return;}
            if(!Number.isSafeInteger(reps)||reps<1||reps>100){this.snack('Enter the reps you did');return;}
            if(!this.loadable(ex,d.w)){this.snack(d.w+' '+unit+' can\'t be loaded on this equipment');return;}
            if(row===calR&&(d.rir===''||d.rir==='?')){this.snack('Rate the reps you had left (1–4) for the calibration set');return;}
            if(working(row)&&(row.target??row.issuedTarget)?.load==null&&ex.iss?.deferredPercentage){this.snack('Approve today’s training max first');return;}
            const rir=(warm(row)&&row!==calR)||d.rir===''||d.rir==='?'?null:Math.min(10,Number(d.rir));
            const actual={load:w,unit,reps,rir,...(rir!==null?{rirSource:'reported'}:{})};
            const r=await this.ev('complete',{rowId:row.id,actual});
            if(this.fail(r))return;
            // A new edit may arrive after the durable save but before the
            // asynchronous refresh completes. Do not erase a newer draft.
            const unchanged=this.drafts[row.id]===submittedDraft;
            if(unchanged)delete this.drafts[row.id];
            this.setState({...(unchanged?{sel:null}:{}),restMin:false,snack:{at:Date.now(),msg:(warm(row)?'Warm-up':'Set')+' logged',fn:()=>void this.ev('undo',{rowId:row.id})}});
            if(working(row))void this.loadAdvice(row.identity?.slotId??ex.slotId);
            // The next set's weight and reps sit above the rest panel, not under it (audit, Dec 29).
            setTimeout(()=>{const b=[...(globalThis.document?.querySelectorAll('button')??[])].find(x=>x.offsetParent!==null&&x.innerText.trim()==='Log');b?.scrollIntoView?.({block:'start',behavior:'smooth'});},350);
        };
        const editLogged=async(row)=>{
            if(this.busy||this.eventBusy||this.active?.workoutId!==a.workoutId||this.active?.rows.find(x=>x.id===row.id)?.status!=='performed')return;
            const submittedDraft=this.drafts[row.id],d=this.draft(row);
            const load=Number(d.w),reps=Number(d.r);
            if(d.w===''||!Number.isFinite(load)||load<0||!Number.isSafeInteger(reps)||reps<1||reps>100){this.snack('Enter valid weight and reps');return;}
            const rir=warm(row)||d.rir===''||d.rir==='?'?null:Number(d.rir);
            const rirSource=rir===row.actual.rir?row.actual.rirSource:'reported';
            const actual={...row.actual,load,unit:row.actual.unit,reps,rir};
            if(rir===null)delete actual.rirSource;else actual.rirSource=rirSource??'reported';
            const r=await this.ev('edit_actual',{rowId:row.id,actual});
            if(!this.fail(r,'Couldn\'t correct')){if(this.drafts[row.id]===submittedDraft)delete this.drafts[row.id];this.snack('Set corrected');}
        };
        // The goal and live e1RM are on the RIR row; this line only speaks when the
        // weight typed reads harder or easier than planned, or as a likely PR.
        const effortOf=(row,d)=>{
            if(warm(row))return {hint:'',hintFg:'var(--osv)',hintW:500};
            if(row.kind==='extension')return {hint:row.techniqueType==='rest_pause'?'Rest-pause cluster · same weight after ~15 s · stop if technique breaks down':'Extends your last working set · stop if technique breaks down',hintFg:'var(--osv)',hintW:500};
            const t=row.target??row.issuedTarget,plan=t.rir,planTxt=Number.isInteger(plan)?' · plan '+plan:'';
            const w=Number(d.w),r=Number(d.r);
            if(!(w>0)||!(r>0))return {hint:'',hintFg:'var(--osv)',hintW:500};
            if(!this.loadable(ex,d.w))return {hint:'',hintFg:'var(--osv)',hintW:500};
            if(!best)return {hint:'',hintFg:'var(--osv)',hintW:500};
            const evidence=loggerDraftRir(best,w,r);
            if(!evidence)return {hint:'',hintFg:'var(--osv)',hintW:500};
            const x=evidence.rir;
            if(evidence.possiblePR)return {hint:'★ Possible PR attempt · estimate above your best e1RM'+planTxt,hintFg:'var(--p)',hintW:700};
            const off=Number.isInteger(plan)&&Math.abs(x-plan)>=2;
            if(!off)return {hint:'',hintFg:'var(--osv)',hintW:500};
            return {hint:'Estimated ~'+x+' RIR'+planTxt+(x>plan?' · lighter than planned':' · harder than planned'),hintFg:'var(--p)',hintW:700};
        };
        // Effort as the lifter reads it; it is always saved as reps in reserve.
        const effLabel=st.scale==='rpe'?'RPE':'RIR',effort=v=>st.scale==='rpe'&&v!=='?'&&v!=='–'&&v!==''?String(10-Number(v)):String(v);
        const sets=ex.rows.map((row,i)=>({row,i})).filter(({i})=>!st.focus||i===selIdx||i===ex.rows.findIndex((r,j)=>j>selIdx&&r.status==='pending'))
            .filter(({row})=>!(hideWarm&&warm(row))).map(({row,i})=>{
            const d=row.status==='performed'&&!this.drafts[row.id]?{w:num(row.actual.load),r:String(row.actual.reps),rir:row.actual.rir===null?'':String(row.actual.rir)}:this.draft(row);
            const done=doneRow(row),active=i===selIdx,label=labels[i],t=row.target??row.issuedTarget;
            const rating=active&&!done&&(!warm(row)||row===calR);
            const last=lastOf(row);
            const plate=ex.bar?setCardBar(ex.plateInv??(this.wv.actualEntryStock?.gymBar?.unit===(t.unit??ex.unit)?this.wv.actualEntryStock.gymBar:null),t.unit??ex.unit,d.w):{plates:[],text:''};
            const live=setCardE1rm(d.w,d.r,unit);
            const estimate=row.status==='performed'?loggerActualEstimate(row):loggerDraftEstimate(d.w,d.r);
            const beat=working(row)&&best&&estimate!==null&&estimate>best;
            const skipped=row.status==='skipped';
            const firstCal=calR?.percentageCalibrationRetry?ex.rows.find(r=>r.id===calR.retrySourceRowId):null;
            const sub=row===firstCal?'First calibration · kept':row===calR?(done?'Calibration · '+(row.actual.rir!=null?row.actual.rir+' left':'no '+effLabel):'Calibration · about 5 reps, 1–4 left'):(working(row)&&(row.target??row.issuedTarget)?.load==null&&ex.iss?.deferredPercentage)?'Locked · approve today’s max':warm(row)?'Warm-up':skipped?(row.omissionReason==='TIME_LIMIT'?'Omitted · short session':'Skipped'):
                st.last?(last?effLabel+' '+effort(last.rir??'–'):'—'):
                (i===bestIdx?(beat?'★ Above prior estimate · e1RM '+num(estimate):'★ Best today · e1RM '+num(estimate)):(beat&&!done?'PR pace · e1RM '+num(estimate)+' if logged':effLabel+' '+effort(t.rir??'–')));
            const rirShown=warm(row)&&row!==calR?'–':d.rir===''?(done?'–':effort(t.rir??'–')):effort(d.rir);
            const edited=done&&!skipped&&this.drafts[row.id];
            return {
                ...(()=>{const g=!done&&this.adviceFor(row);if(!g)return {sugOn:false,sugTxt:'',sugWhy:'',sugKeep:()=>{},sugApply:()=>{}};
                    const f=t=>num(t.load)+' × '+t.reps;
                    return {sugOn:true,sugTxt:g.kind==='live'?'Set '+label+': '+f(g.x.from)+' → '+f(g.x.to)+'?':'Rest '+fmt(g.x.proposedRestSeconds)+' instead of '+fmt(g.x.plannedRestSeconds)+'?',
                        sugWhy:g.why+(g.kind==='live'?' Today only; your program isn’t changed.':' Only this countdown changes.'),
                        sugKeep:()=>this.setState({adviceKept:{...(this.state.adviceKept??{}),[g.kind]:true}}),sugApply:()=>void this.useAdvice(g.kind,g.x.id)};})(),
                label,w:d.w,r:d.r,rir:rirShown,
                rirFg:warm(row)&&row!==calR?'var(--os)':done?'var(--opc)':(d.rir===''?'var(--osv)':(Number(d.rir)!==t.rir?'var(--p)':'var(--os)')),
                ref:st.last?(last?last.reps+' @ '+num(last.load):'—'):rangeTxt(row),sub,
                subFg:done&&!warm(row)?'var(--opc)':((i===bestIdx||(beat&&!done))&&!st.last?'var(--p)':'var(--osv)'),
                bg:skipped?'var(--sch)':done?(warm(row)?'var(--sch)':'var(--pc)'):(active?'var(--sc)':'var(--scl)'),
                selRing:active?'inset 0 0 0 2px var(--p)':'none',mar:active?'6px 0':'0',
                logLbl:edited?'Save':done?'Logged':'Log',logBg:done&&!edited?'var(--pc)':'var(--p)',logFg:done&&!edited?'var(--opc)':'var(--op)',
                nfg:warm(row)?'var(--osv)':(done?'var(--opc)':'var(--os)'),cell:done?'var(--veil)':'var(--sch)',cfg2:done?'var(--opc)':'var(--os)',active,rating,
                pressed:done?'true':'false',cr:done?'16px':'999px',cbg:done?'var(--p)':'transparent',cfg:done?'var(--op)':'var(--osv)',ring:done?'none':'inset 0 0 0 1.5px var(--ov)',
                myo:false,minis:[],
                tap:()=>edited?void editLogged(row):void logRow(row,i),pick:()=>this.setState({sel:{slot:ex.slotId,rowId:row.id}}),
                setW:e=>this.setDraft(row,{w:e.target.value.replace(/[^0-9.]/g,'')}),setR:e=>this.setDraft(row,{r:e.target.value.replace(/[^0-9]/g,'')}),
                wUp:()=>this.setDraft(row,{w:this.loadable(ex,d.w)?this.snap(ex,Number(d.w)+ex.step,1):this.snap(ex,d.w,1)}),
                wDown:()=>this.setDraft(row,{w:this.loadable(ex,d.w)?this.snap(ex,Math.max(0,Number(d.w)-ex.step),-1):this.snap(ex,d.w,-1)}),
                rUp:()=>this.setDraft(row,{r:String(Math.min(100,(Number(d.r)||0)+1))}),rDown:()=>this.setDraft(row,{r:String(Math.max(1,(Number(d.r)||1)-1))}),
                delay:(i*40)+'ms',
                plates:plate.plates.map(p=>({w:(p.width/2)+'px',h:Math.round(p.height*38)+'px',c:'var(--'+p.color+')'})),
                e1rm:!warm(row)&&live?live.text:'',
                // The sleeve shortens as plates go on, so the bar keeps its length.
                sleeve:Math.max(16,110-plate.plates.reduce((n,p)=>n+p.width/2+3,0))+'px',
                plateTxt:plate.text,
                ...effortOf(row,d),
                unload:!done&&d.w!==''&&!this.loadable(ex,d.w),lo:this.snap(ex,d.w,-1),hi:this.snap(ex,d.w,1),
                snapLo:()=>this.setDraft(row,{w:this.snap(ex,d.w,-1)}),snapHi:()=>this.setDraft(row,{w:this.snap(ex,d.w,1)}),
                quick:warm(row)||done?[]:[['Target',t],['Last',last]].filter(q=>q[1]&&q[1].load!=null).map(([k,q])=>({t:k+' '+q.reps+' × '+num(q.load),go:()=>this.setDraft(row,{w:num(q.load),r:String(q.reps)})}))
                    .concat(d.w===''?[]:[{t:'−10% · '+this.snap(ex,Number(d.w)*0.9,-1),go:()=>this.setDraft(row,{w:this.snap(ex,Number(d.w)*0.9,-1)})}]),
                openType:()=>this.setState({sheet:'type',typeFor:row.id}),remLbl:row.manualSupplementalSet?' or remove':'',
                pcls:over&&active&&!done?'pulse':'',compact:!active,rad:active?'24px':'18px',pad:active?'14px 14px 16px':'6px',
                // RIR 0 to 4 with the planned value marked as the goal; tap the chosen one again to clear it.
                rate:setCardRir(warm(row)?null:t.rir,d.rir==='?'?'':d.rir).map(v=>{
                    const t2=st.scale==='rpe'?String(10-v.value):v.label;
                    return {t:t2,goal:v.goal?'true':'false',on:v.on?'true':'false',flex:v.goal?'1.35':'1',aria:(st.scale==='rpe'?'RPE ':'RIR ')+t2+(v.goal?', goal':''),
                        bg:v.on?'var(--p)':v.goal?'var(--pc)':'var(--sch)',fg:v.on?'var(--op)':v.goal?'var(--opc)':'var(--os)',ring:v.goal?'inset 0 0 0 2px var(--p)':'none',
                        pick:()=>this.setDraft(row,{rir:v.on?'':String(v.value)})};})
            };
        });
        // Session totals
        let doneAll=0,workAll=0,vol=0;
        for(const e of list)for(const r of e.rows)if(working(r)&&r.status!=='skipped'){workAll++;if(r.status==='performed'){doneAll++;vol+=r.actual.load*r.actual.reps;}}
        const exDone=e=>e.rows.filter(r=>working(r)&&r.status==='performed').length,exWork=e=>e.rows.filter(r=>working(r)&&r.status!=='skipped').length;
        const go=p=>this.setState({pos:p,sel:null,warmOpen:false});
        const bar=this.nextBar(list,pos),onward=bar.next===null?'':list[bar.next].n,allDone=bar.done;
        // After a rest: the lift on screen while it has sets left, else the one the button names.
        const ahead=ex.rows.some(r=>working(r)&&r.status==='pending')?ex.n:onward;
        const {elapsedS,paused}=clockVals;
        const title=this.sessionTitle();
        const wv=(W,p,A=3,L=22)=>{const x1=Math.max(0,Math.min(1,p))*W,y=6;let d='M0,'+y;for(let x=2;x<=x1;x+=2)d+=' L'+x+','+(y+A*Math.sin(x/L*2*Math.PI)).toFixed(2);return {on:d,off:x1+8<W?'M'+(x1+(p>0?8:0))+','+y+' L'+W+','+y:'M0,0'};};
        const frac=workAll?doneAll/workAll:0;
        const nextRow=ex.rows.find(r=>r.status==='pending'&&working(r));
        const restLabel=(()=>{if(!timer)return '';const src=a.rows.find(r=>r.id===timer.sourceRowId);const e=src&&list.find(x=>x.slotId===src.identity.slotId);
            const nx=e?.rows.find(r=>r.status==='pending');
            // A set with no weight yet shows its reps only, not '@ —' (Haiden, Dec 27).
            return nx?'next set · '+rangeTxt(nx)+(/@/.test(rangeTxt(nx))?'':' reps'):'lift done'+(ahead?' · '+ahead+' next':' · finish when ready');})();
        const adjust=async(delta,dismiss=false,again=false)=>{
            if(this.busy||this.eventBusy||this.historyClosed)return;
            const s=this.screen,a=this.active;
            if(!a?.timer)return;
            const c=await this.session.reviewClock();
            if(this.busy||this.eventBusy||this.historyClosed||this.screen.workspaceRevision!==s.workspaceRevision||
                this.active?.revision!==a.revision||this.active?.workoutId!==a.workoutId||timerIdentity(this.active)!==timerIdentity(a))return;
            const v=loggerClockValues(a,s.workspaceRevision,c);
            if(!v.ready){
                if(!again&&['CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED','MONOTONIC_CLOCK_ROLLBACK','LEGACY_CLOCK_ANCHOR_MISSING','INVALID_WORKOUT_CLOCK_SAMPLE'].includes(c?.reason)&&await this.recover())return adjust(delta,dismiss,true);
                this.fail(c,'Rest not changed');return;
            }
            const r=await this.run(()=>this.session.adjustRest({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,timer:a.timer,
                ...(dismiss?{dismiss:true}:{remainingSeconds:Math.max(0,Math.min(900,Math.round(Math.max(0,v.left)+delta)))})}));
            this.fail(r,'Rest not changed');
        };
        const coachTip=this.coachTip(ex,best,selIdx,sets);
        const pins=(this.wv.pinnedNotes?.notes??[]).filter(n=>n.scope?.exerciseId===ex.exerciseId);
        const pinNote=pins.map(n=>n.text).join(' · ');
        const lv=this.levelVals(ex,list,a);
        const sheetV=this.sheetVals(ex,list,a,{doneAll,workAll,vol,allDone,elapsedS,title,best,exDone,exWork,unit,labels});
        const snackOn=!!(st.snack&&now-st.snack.at<6000);
        const wide=!!this.ctx.wide;
        return {
            ...this.emptyVals(),...sheetV,...lv,
            theme:'',grip:st.gripOn?'grip':'',wide,narrow:!wide,rootW:'100%',rootH:'100%',restX:wide?'max(12px, calc(50% - 390px))':'12px',
            mainMax:wide?'780px':'100%',mainTop:wide?'28px':'10px',footPad:wide?'12px 24px 16px':'10px 12px 18px',
            shX:wide?'calc(50% - 300px)':'0',shB:wide?'40px':'0',shR:wide?'28px':'28px 28px 0 0',shMax:wide?'720px':'760px',
            title,ex:{n:ex.n,bar:ex.bar,db:ex.db&&!(nextRow&&this.draft(nextRow).w==='')},unit,step:stepTxt,wLbl:'Weight · '+unit,repsLbl:HOLD_EXERCISES.has(ex.exerciseId)?'Sec':'Reps',
            elapsed:fmt(elapsedS),paused:!!paused,timerAria:paused?'Resume workout timer':'Pause workout timer',
            toggleTimer:()=>void this.ev(paused?'resume_workout_duration':'pause_workout_duration').then(r=>this.fail(r,'Timer unchanged')),
            pos:pos+1,total:list.length,doneAll,workAll,sessWave:wv(358,frac),sideWave:wv(272,frac),
            rail:list.map((e,p)=>{const sel=p===pos,fin=exWork(e)>0&&exDone(e)===exWork(e),skipped=exWork(e)===0&&e.rows.some(r=>r.status==='skipped');
                // The rail shows short names, as the old app did (Barbell → BB, Dumbbell → DB), so more lifts fit (Haiden, Dec 27).
                return {n:workoutNavLabel(e.n),ss:'',tag:String(p+1),wr:sel?'20px':'28px',ring:'none',cnt:skipped?(e.rows.some(r=>r.liveSubstituted)?'swapped':'skipped'):exDone(e)+'/'+exWork(e),sel:sel?'true':'false',r:sel?'14px':'999px',
                    bg:sel?'var(--p)':(fin?'var(--pc)':'var(--sch)'),fg:sel?'var(--op)':(fin?'var(--opc)':'var(--os)'),go:()=>go(p)};}),
            progLbl:ex.method?(METHODS[ex.method]??words(ex.method)):'Plan',
            headSub:[ex.bar?(ex.barWeight==null&&this.wv.actualEntryStock?.gymBar?.unit!==unit?'Barbell '+num(standardBarInventory(unit).barWeight)+' '+unit+' · standard plates':'Barbell '+num(ex.barWeight??this.wv.actualEntryStock.gymBar.barWeight)+' '+unit):(ex.gear??words((ex.cat?.equipment??[])[0]??''))].filter(Boolean).join(' · ')||title,
            coach:coachTip,showCoach:!st.focus&&!!coachTip&&!(exWork(ex)>0&&exDone(ex)===exWork(ex)&&onward),
            pinShow:!!pinNote,pinHasSetup:false,pinHasNote:!!pinNote,pinNote,pinEmpty:!st.focus&&!pinNote,pinAria:pinNote,setupView:[],
            openPin:()=>this.openNotes(ex),
            notFocus:!st.focus,focusOn:st.focus,exitFocus:()=>this.setState({focus:false}),
            tP:st.last?'false':'true',lP:st.last?'true':'false',tBg:st.last?'transparent':'var(--pc)',lBg:st.last?'var(--pc)':'transparent',
            showTarget:()=>this.setState({last:false}),showLast:()=>this.setState({last:true}),refLabel:st.last?'Last':'Target',
            effLbl:st.scale==='rpe'?'RPE':'RIR',rateLbl:st.scale==='rpe'?'RPE':'RIR',
            warmCollapsed:hideWarm,warmTxt:warmN+' warm-ups done',expandWarm:()=>this.setState({warmOpen:true}),warmGen:false,
            sets,exDone:exDone(ex),exWork:exWork(ex),
            liftDone:exWork(ex)>0&&exDone(ex)===exWork(ex)&&!!onward,
            doneSummary:(()=>{const w=ex.rows.filter(r=>working(r)&&r.status==='performed');if(!w.length)return '';if(!loggerWorkingScope(ex.rows))return w.length+' sets logged';const eligible=w.filter(r=>loggerActualEstimate(r)!==null);if(!eligible.length)return w.length+' sets logged';const top=eligible.reduce((x,r)=>loggerActualEstimate(r)>loggerActualEstimate(x)?r:x,eligible[0]);
                const v=loggerActualEstimate(top);return w.length+' sets · best '+top.actual.reps+' × '+num(top.actual.load)+(best&&v>best?' · new e1RM '+v:'');})(),
            // The next lift with sets left, or the way to finish, and an arrow back up the list (rewrite-engine/next-lift.mjs).
            doneCta:bar.text,nextLbl:bar.text,nextAria:bar.spoken,nextBg:bar.done?'var(--p)':'var(--pc)',nextFg:bar.done?'var(--op)':'var(--opc)',nextGo:!!onward,
            next:()=>onward?go(bar.next):this.setState({sheet:'fin'}),
            backOff:bar.back===null,backAria:bar.backSpoken,backFg:bar.back===null?'var(--dis)':'var(--os)',backCur:bar.back===null?'default':'pointer',back:()=>{if(bar.back!==null)go(bar.back);},
            finLbl:bar.done?'Finish workout':'Finish early',finBg:bar.done?'var(--p)':'var(--sch)',finFg:bar.done?'var(--op)':'var(--os)',
            resting:!!timer,restBig:!!timer&&!st.restMin,restMini:!!timer&&st.restMin,restCollapse:()=>this.setState({restMin:true}),restExpand:()=>this.setState({restMin:false}),
            restTxt:over?'+'+fmt(-left):fmt(left),restPct:clockVals.progress*100+'%',
            restDash:timer?(clockVals.progress*69.1).toFixed(1)+' 69.1':'0 69.1',
            restLabel:over?'REST DONE · '+restLabel:'REST · '+restLabel,restBg:over?'var(--otc)':'var(--p)',skipLbl:over?'Dismiss':'Skip',
            restPlus:()=>void adjust(15),restMinus:()=>void adjust(-15),skipRest:()=>void adjust(0,true),
            restBottom:snackOn?'148px':'92px',mainPad:timer&&!st.restMin?(snackOn?'340px':'270px'):(timer||snackOn?'96px':'16px'),
            snack:snackOn,snackMsg:snackOn?st.snack.msg:'',undoOn:!!(snackOn&&st.snack.fn),undo:()=>{const f=st.snack?.fn;this.setState({snack:null});if(f)f();},
            // The lineup is drawn by layouts/Lineup.js (drag to reorder); see overlay().
            lineup:false,openLineup:()=>this.setState({lineup:true}),closeLineup:()=>this.setState({lineup:false}),
            lineList:list.map((e,p)=>({i:p+1,n:e.n,cnt:exDone(e)+'/'+exWork(e),st:p===pos?'current':(exWork(e)&&exDone(e)===exWork(e)?'done':(exDone(e)?'started':'up next')),
                bg:p===pos?'var(--pc)':'var(--s)',go:()=>{go(p);this.setState({lineup:false});},
                up:()=>void this.ev('reorder_live_exercises',{exerciseOrder:{slotId:e.slotId,direction:-1}}).then(r=>this.fail(r,'Can\'t move this exercise')),
                down:()=>void this.ev('reorder_live_exercises',{exerciseOrder:{slotId:e.slotId,direction:1}}).then(r=>this.fail(r,'Can\'t move this exercise')),
                upFg:p?'var(--os)':'var(--dis)',dnFg:p<list.length-1?'var(--os)':'var(--dis)',
                pairTxt:'Pair',pairAria:'Pair '+e.n+' with the exercise before it',pbg:'var(--sch)',pfg:'var(--os)',
                pair:()=>void this.pair(list,p)})),
            pairHint:false,pairHintTxt:'',
            openOpts:()=>this.setState({sheet:'opts'}),shOpts:st.sheet==='opts',
            optRows:[['focus','Focus mode','Only the set you are on and the one after it'],['dark','Dark gym mode','Dark logger only; your theme elsewhere stays as set'],['gripOn','Large controls','Bigger weight, rep and log targets for sweaty hands']]
                .map((o,k)=>{const on=o[0]==='dark'?readTheme().gymDark:!!st[o[0]];return {t:o[1],d:o[2],on:on?'true':'false',line:k?'1px solid var(--schh)':'0',
                    track:on?'var(--p)':'var(--schh)',bord:on?'none':'inset 0 0 0 2px var(--ol)',thumb:on?'var(--op)':'var(--ol)',size:on?'24px':'16px',x:on?'24px':'8px',
                    flip:()=>{if(o[0]==='dark')setGymDark(!on);else this.setState({[o[0]]:!st[o[0]]});}};}),
            scaleOpts:[['rir','RIR'],['rpe','RPE']].map(([k,t])=>({t,on:st.scale===k?'true':'false',bg:st.scale===k?'var(--s)':'transparent',pick:()=>this.setState({scale:saveScale(k)})})),
            cal:this.calVals(list,ex),saveBanner:false,recoverBanner:!!st.recovered,recoverTxt:st.recovered?(st.recovered.sets===0?'Nothing logged yet; your workout is where you left it':st.recovered.sets===1?'Your 1 logged set is here':'All '+st.recovered.sets+' logged sets are here')+(a.timer?'; the rest timer picks up where it was.':'.'):'',dismissRecover:()=>this.setState({recovered:null}),
        };
    }
    // Warm-ups alone don't keep a lift open; a drop set or rest-pause does.
    nextBar(list,pos){return nextLiftBar(list.map(e=>({name:e.n,open:e.rows.some(r=>r.kind!=='warmup'&&r.status==='pending'),group:turnGroup(e.group),
        gone:e.rows.every(r=>r.liveSubstituted)})),pos);}
    // The workout's own message lies under an open sheet, so there the app's bar says it.
    snack(msg,undo){
        const st=this.state;
        if(!(st.sheet||st.lineup||st.liftNotes||st.info||st.prog)||!this.ctx.toast)return super.snack(msg,undo);
        this.setState({snack:null});
        this.ctx.toast(undo?{text:msg,action:'Undo',onAction:()=>{this.ctx.toast(null);undo();}}:{text:msg});
    }
    // Pairs a lift with the one before it, which is what its button says; the
    // engine names a pair by its first lift.
    canPair(list,i){return i>0&&reviewLiveSequence(this.active,{slotId:list[i-1].slotId,action:'add_superset'},EXERCISES).status==='live_sequence_review';}
    async pair(list,i){
        const slotId=list[i-1].slotId,r=await this.ev('edit_live_sequence',{sequenceChange:{slotId,action:'add_superset'}});
        if(this.fail(r,'Can\'t pair'))return;
        const sourceEventId=this.active.events.at(-1).id;
        this.snack('Paired '+list[i-1].n+' with '+list[i].n,()=>void this.ev('edit_live_sequence',{sequenceChange:{slotId,action:'undo_change',sourceEventId}}).then(u=>this.fail(u,'Couldn\'t undo')));
    }
    sessionTitle(){
        const a=this.active,v=this.wv;
        const w=v.plan?.weeks?.find(x=>x.id===a.issuance.weekId),s=w?.sessions?.find(x=>x.dayId===a.issuance.dayId);
        return s?.label&&s.label!==s.dayId?s.label:words(s?.intent??(a.issuance.freestyle?'Quick workout':'Workout'));
    }
    coachTip(ex,best,selIdx,sets){
        const cand=selIdx>=0?ex.rows[selIdx]:null;
        if(cand&&cand.kind==='working'&&cand.status==='pending'&&best){
            const d=this.draft(cand);
            if(e1(d.w,d.r)>best)return {t:'PR in reach.',d:d.r+' × '+d.w+' is an e1RM of '+e1(d.w,d.r)+' (best '+Math.round(best)+').',bg:'var(--tc)',fg:'var(--os)',icon:'M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z'};
        }
        const t=cand?.target;
        if(!t||cand.kind!=='working')return null;
        const tip=methodTip({method:ex.method,range:ex.range,target:t,held:ex.iss?.injuryAmplifierHold?.type??null});
        return {...tip,bg:'var(--sch)',fg:'var(--os)',icon:'M4 17l6-6 4 4 6-8'};
    }
    levelVals(ex,list,a){
        const st=this.state,pend=ex.rows.filter(r=>r.kind==='working'&&r.status==='pending');
        const avgW=pend.length?Number(this.snap(ex,pend.reduce((t,r)=>t+Number(this.draft(r).w),0)/pend.length,-1)):0;
        const lvW=st.levelW??avgW;
        const stock=this.wv.actualEntryStock?.bySlotId?.[ex.slotId];
        const review=pend.length?reviewRemainingWorkingLoad(a,{slotId:ex.slotId,load:lvW,stock,expectedRevision:a.revision}):null;
        const ok=review?.status==='remaining_working_load_review';
        const firstW=ex.rows.find(r=>r.kind==='working'),lastDone=ex.rows.filter(r=>r.kind==='working'&&r.status==='performed').at(-1);
        return {
            shLevel:st.sheet==='level',openLevel:()=>this.setState({sheet:'level',levelW:null}),levelNone:!pend.length,levelAny:pend.length>0,
            levelPicks:[['Average',avgW],['Next set',pend[0]&&Number(this.draft(pend[0]).w)],['Top set',firstW&&(firstW.actual?.load??firstW.target.load)],['Last logged',lastDone?.actual?.load]]
                .filter(o=>o[1]).map(([t,w])=>{const on=lvW===w;return {t:t+' · '+num(w),on:on?'true':'false',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',r:on?'12px':'999px',pick:()=>this.setState({levelW:w})};}),
            levelW:num(lvW),levelDn:()=>this.setState({levelW:Number(this.snap(ex,lvW-ex.step,-1))}),levelUp:()=>this.setState({levelW:Number(this.snap(ex,lvW+ex.step,1))}),
            levelOk:ok,levelBad:!ok&&pend.length>0,
            levelRows:pend.map(r=>({n:'Set '+r.position,from:num(r.target.load),to:num(lvW),same:r.target.load===lvW?'·':'→'})),
            levelApply:async()=>{if(!ok)return;const s=this.screen;
                const r=await this.run(()=>this.session.applyLevel({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,review,accepted:true}));
                if(!this.fail(r,'Not levelled')){pend.forEach(p=>delete this.drafts[p.id]);
                    const id=this.active?.events.at(-1)?.id;
                    this.setState({sheet:null,snack:{at:Date.now(),msg:pend.length+' sets levelled to '+num(lvW)+' '+ex.unit,
                        fn:()=>void this.run(()=>this.session.applyLevel({workspaceRevision:this.screen.workspaceRevision,workoutRevision:this.active.revision,sourceEventId:id,accepted:true}))}});}}
        };
    }
    // Live swap (today only): readLiveSubstitutionOptions → pick an option and
    // a starting weight → reviewLiveSubstitution → explicit Swap →
    // acceptLiveSubstitution. The original's logged sets stay; only its pending
    // sets move. Undo: reviewLiveSubstitutionUndo → explicit confirm → accept.
    // ── Same-workout percentage calibration (engine same-workout-percentage-v1) ──
    // A deferred percentage slot issues one calibration row (kind warmup; a retry
    // adds one more) and working rows with no load until the athlete approves the
    // training max reviewed from that set. Nothing is suggested or auto-applied.
    calPending(ex){return !!ex.iss?.deferredPercentage&&ex.rows.some(r=>r.kind==='working'&&(r.target??r.issuedTarget)?.load==null);}
    calibrationRow(row){const ex=this.model?.().find?.(e=>e.slotId===row.identity?.slotId);return !!ex&&this.calRow(ex)?.id===row.id;}
    calRow(ex){if(!ex.iss?.deferredPercentage)return null;
        const retry=ex.rows.filter(r=>r.percentageCalibrationRetry===true).at(-1);if(retry)return retry;
        const n=ex.iss.targets.filter(t=>t.kind==='warmup').length;return ex.rows.filter(r=>r.kind==='warmup')[n-1]??null;}
    async calEv(fn,args){const s=this.screen,a=this.active;
        let r=await this.run(()=>fn({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,...args}));
        if(r?.reason==='WORKOUT_CLOCK_REVIEW_REQUIRED'&&await this.recover()){const s2=this.screen,a2=this.active;r=await this.run(()=>fn({workspaceRevision:s2.workspaceRevision,workoutRevision:a2.revision,...args}));}
        return r;}
    calVals(list,ex){
        const st=this.state,off={on:false,btnOn:false,altOn:false,t:'',d:'',btn:'',alt:'',go:()=>{},altGo:()=>{},pctOn:false,pct:'',pctGo:()=>{}};
        const pend=list.filter(e=>this.calPending(e));if(!pend.length)return off;
        const seq=this.active.issuance?.percentageDiscoverySequence==='per-slot-v1';
        if(!this.calPending(ex)){const o=pend[0];
            const ok=list.filter(e=>e.iss?.deferredPercentage&&!this.calPending(e)).map(e=>e.n);
            return {...off,on:true,t:'Find today’s max first',d:(seq&&ok.length?'You can train '+ok.join(' and ')+' now. ':'')+
                (seq&&ok.length?'Other exercises':'Working sets')+' unlock once '+pend.map(e=>e.n).join(' and ')+' '+(pend.length>1?'have':'has')+' an approved training max.',
                btnOn:true,btn:'Go to '+o.n,go:()=>this.setState({pos:o.idx,sel:null})};}
        const row=this.calRow(ex),slot=ex.slotId,rv=st.calRev?.[slot],u=ex.unit;
        // Whole-attempt abandonment exists only before any working set is logged.
        const worked=this.active.rows.some(r=>r.kind==='working'&&r.status!=='pending');
        const abandon=worked?{}:{altOn:true,alt:st.calStop===slot?'Confirm: stop and keep the session':'Stop finding it today',altGo:async()=>{
            if(st.calStop!==slot){this.setState({calStop:slot});this.snack('This ends today’s attempt for the whole workout. Logged sets stay in history; the session stays on your calendar to start again. Tap again to confirm.');return;}
            const r=await this.calEv(this.session.abandonSameWorkoutPercentage,{slotId:slot,accepted:true});
            if(r?.status==='training_ready'){this.setState({calStop:null});this.snack('Stopped. The session is back on your calendar.');this.ctx.go('Main');}
            else{this.setState({calStop:null});this.snack(CAL_WHY[r?.reason]??('Can’t stop now · '+plainReason(r?.reason??'')));}}};
        if(!row||row.status==='pending')return {...off,on:true,t:'Find today’s training max · '+ex.n,
            d:'Warm up, then log one set of about 5 reps with 1–4 reps left (3–8 reps counts). Use any weight you can load and rate the reps left. Working sets stay locked until you approve the max it gives.',...abandon};
        if(rv?.status==='same_workout_percentage_review'){
            const b=rv.basis,a=b.discovery.actual,tg=rv.targets.map(t=>num(t.load)+'×'+t.reps+(t.amrap?'+':'')).join(' · ');
            return {...off,on:true,t:'Training max '+num(b.load)+' '+u+' from '+num(a.load)+' × '+a.reps+' at '+a.rir+' left',
                d:'Today: '+tg+'. This sets the max for the rest of the block ('+(b.trainingMaxPercent??pctOf(st,slot))+'% of the estimate from this set). Approve to unlock your working sets.',
                // 90% is standard; 85% is the program's more conservative option. Switching re-reviews the same set.
                pctOn:true,pct:pctOf(st,slot)===90?'Use 85% instead (more conservative)':'Use 90% instead (standard)',
                pctGo:async()=>{const p=pctOf(st,slot)===90?85:90;const r=await this.calEv(this.session.reviewSameWorkoutPercentage,{slotId:slot,trainingMaxPercent:p});
                    this.setState({calPct:{...st.calPct,[slot]:p},calRev:{...st.calRev,[slot]:r}});},
                btnOn:true,btn:'Approve',go:async()=>{const r=await this.calEv(this.session.acceptSameWorkoutPercentage,{review:rv,accepted:true});
                    if(r?.status==='training_ready'){this.setState({calRev:{...st.calRev,[slot]:undefined},pos:ex.idx,sel:null});this.snack('Training max '+num(b.load)+' '+u+' approved · working sets unlocked');}
                    // A clock recovery between review and approval makes the review stale (F14): the
                    // calibration set itself stays valid, so fetch a fresh review and show it again.
                    else if(this.recoveredAt&&Date.now()-this.recoveredAt<10000){const f=await this.calEv(this.session.reviewSameWorkoutPercentage,{slotId:slot,trainingMaxPercent:pctOf(st,slot)});
                        this.setState({calRev:{...this.state.calRev,[slot]:f}});this.snack('Workout restored · check the max again, then approve');}
                    else{this.setState({calRev:{...st.calRev,[slot]:undefined}});this.snack((CAL_WHY[r?.reason]??'Not approved')+' · review again');}},
                altOn:true,alt:'Not yet',altGo:()=>this.setState({calRev:{...st.calRev,[slot]:undefined}})};}
        if(rv&&rv.status!=='same_workout_percentage_review'){
            const why=CAL_WHY[rv.reason]??plainReason(rv.reason??'');
            const canRetry=seq&&/FORECAST_UNRESOLVED$/.test(rv.reason??'')&&!ex.rows.some(r=>r.percentageCalibrationRetry);
            // Permanent partial finish (percentage-partial-completion-v1): everything else is done; this
            // lift's working sets are recorded as omitted, nothing is invented, and its max is found next week.
            const rest=this.active.rows.filter(r=>r.identity.slotId!==slot);
            // Approved percentage slots must be fully performed; ordinary rows performed or explicitly skipped (67b07314).
            const pctSlots=new Set(list.filter(e=>e.iss?.deferredPercentage).map(e=>e.slotId));
            const canOmit=seq&&rest.some(r=>r.kind==='working')&&rest.every(r=>r.status==='performed'||(r.status==='skipped'&&!pctSlots.has(r.identity.slotId)));
            if(canOmit){const conf=st.calOmit===slot;
                return {...off,on:true,t:'This set can’t set today’s max',d:why+' '+(conf?'Finishing now records '+ex.n+'’s working sets as omitted today (not failed, nothing made up). Your calibration and every other set are kept, and you find its max in next week’s session. This can’t be undone.':
                    'Everything else is done. You can finish now without '+ex.n+'’s working sets'+(canRetry?', or try one more calibration set.':'.')),
                    btnOn:true,btn:conf?'Confirm: finish without '+ex.n:'Finish without '+ex.n,go:async()=>{
                        if(!conf){this.setState({calOmit:slot});return;}
                        const r=await this.calEv(this.session.finishPartialSameWorkoutPercentage,{slotId:slot,accepted:true});
                        this.setState({calOmit:null});
                        if(r?.status==='training_ready'){this.snack('Workout finished · '+ex.n+' omitted, its max comes next week');this.ctx.go('Main');}
                        else this.snack(CAL_WHY[r?.reason]??('Can’t finish this way · '+plainReason(r?.reason??'')));},
                    altOn:canRetry||conf,alt:conf?'Cancel':'Add one more calibration set',altGo:async()=>{if(conf){this.setState({calOmit:null});return;}
                        const r=await this.calEv(this.session.retrySameWorkoutPercentage,{slotId:slot,sourceRowId:row.id,accepted:true});
                        if(r?.status==='training_ready'){this.setState({calRev:{...st.calRev,[slot]:undefined}});this.snack('Calibration set added · your first one stays logged');}else this.snack(CAL_WHY[r?.reason]??'Can’t add another set');}};}
            return {...off,on:true,t:'This set can’t set today’s max',d:why+(canRetry?'':' Undo the calibration set to change it.'),
                btnOn:canRetry,btn:'Add one more calibration set',go:async()=>{const r=await this.calEv(this.session.retrySameWorkoutPercentage,{slotId:slot,sourceRowId:row.id,accepted:true});
                    if(r?.status==='training_ready'){this.setState({calRev:{...st.calRev,[slot]:undefined}});this.snack('Calibration set added · your first one stays logged');}else this.snack(CAL_WHY[r?.reason]??'Can’t add another set');},
                ...(canRetry?{}:abandon),...(canRetry?{altOn:true,alt:'Back',altGo:()=>this.setState({calRev:{...st.calRev,[slot]:undefined}})}:{})};}
        return {...off,on:true,t:'Calibration logged · '+num(row.actual.load)+' × '+row.actual.reps+(row.actual.rir!=null?' at '+row.actual.rir+' left':''),
            d:'Review the training max this set gives before your working sets.',btnOn:true,btn:'Review today’s max',
            go:async()=>{const r=await this.calEv(this.session.reviewSameWorkoutPercentage,{slotId:slot,trainingMaxPercent:pctOf(st,slot)});this.setState({calRev:{...st.calRev,[slot]:r}});},...abandon};
    }
    // Options this gym can do now; the program may have been made for another list.
    async gymFits(){const d=await readDefaultGear(this.session,this.screen).catch(()=>null);return o=>fitsGear(o.exerciseId,d?.gear??null);}
    async openSwap(ex){
        const s=this.screen,a=this.active,at={workspaceRevision:s.workspaceRevision,workoutRevision:a.revision};
        // This lift was swapped in, or swapped away whole: the sheet starts with the way back.
        const swaps=(a.liveAddedExercises??[]).filter(e=>e.liveSubstitution),into=swaps.find(e=>e.identity.slotId===ex.slotId),
            away=ex.rows.every(r=>r.liveSubstituted)?swaps.find(e=>e.liveSubstitution.sourceSlotId===ex.slotId):null,made=away??into;
        this.setState({sheet:'swap',swap:{loading:true,source:ex.slotId,options:[],sel:null,raw:{},review:null,err:''}});
        const undo=made?await this.ev2(()=>this.session.reviewLiveSubstitutionUndo({...at,sourceSlotId:made.liveSubstitution.sourceSlotId})):null;
        const from=made?.liveSubstitution.sourceExerciseId,name=id=>this.model().find(e=>e.exerciseId===id)?.n??EXERCISES.find(e=>e.id===id)?.name??words(id);
        const back=undo?.status==='live_substitution_undo_review'?[{exerciseId:from,name:'Back to '+name(from),undoSwap:undo.sourceSlotId}]:[];
        if(away){this.setState({swap:{...this.state.swap,loading:false,options:back,err:back.length?'':'You’ve logged '+name(away.identity.exerciseId)+' in its place, so this swap stays.'}});return;}
        const r=await this.run(()=>this.session.readLiveSubstitutionOptions({...at,sourceSlotId:ex.slotId}),{refresh:false});
        const fits=await this.gymFits();
        const options=[...back,...await eachLiftOnce(this.session,(r?.options??[]).filter(fits),{perMachine:true})];
        const why={LIVE_SUBSTITUTION_PROTECTED_SLOT:'This one can’t be swapped during a workout: it’s in a superset, on training max percentages, left out, or changed equipment today.',
            LIVE_SUBSTITUTION_REQUIRES_SETS_TO_DO:'Every set of this lift is done.'}[r?.reason];
        this.setState({swap:{...this.state.swap,loading:false,options,sets:r?.sets,preserved:r?.preservedSets??0,
            err:options.length?'':r?.status==='live_substitution_options_ready'?'No alternative fits this slot with the equipment you have.':(why??'Can\'t swap · '+plainReason(r?.reason))}});
    }
    // Add an exercise for today only (readLiveAdditionOptions → reviewLiveExerciseAddition
    // → acceptLiveExerciseAddition). Reuses the swap sheet; defaults come from the
    // option (rep range low end, RIR, rest), 3 sets; the review shows the dose change.
    async openAddEx(){
        const s=this.screen,a=this.active;
        this.setState({sheet:'swap',swap:{mode:'add',loading:true,options:[],sel:null,raw:{},review:null,err:''}});
        let r=await this.ev2(()=>this.session.readLiveAdditionOptions({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision}));
        const have=new Set(a.rows.map(x=>x.identity.exerciseId));
        // No room in today's plan (its phase, or nothing new fits): the lift can
        // still be logged as extra work outside the plan (shared engine outsidePlan).
        let outside=false;
        if(r?.reason==='LIVE_ADDITION_REQUIRES_AUDITED_PRODUCTIVE_SESSION'||r?.status==='live_addition_options_ready'&&!(r.options??[]).some(o=>!have.has(o.exerciseId))){
            const x=await this.ev2(()=>this.session.readLiveAdditionOptions({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,outsidePlan:true}));
            if(x?.status==='live_addition_options_ready'){r=x;outside=true;}
        }
        const why={LIVE_ADDITION_REQUIRES_AUDITED_PRODUCTIVE_SESSION:'Extra exercises can be added in building weeks of a planned program.',
            LIVE_ADDITION_REQUIRES_ORDINARY_WORKOUT:'This workout has a special structure (supersets, techniques or percentages), so extra exercises can’t be added.',
            LIVE_ADDITION_REQUIRES_UNRESTRICTED_WORKOUT:'Not while an injury report is active.',LIVE_ADDITION_EXACT_GYM_REQUIRED:'Set up this gym first; extra exercises need registered equipment.'}[r?.reason];
        // Lifts today's plan has no room for (a barbell lift, for one) are offered
        // too, as extra work outside the plan.
        if(!outside&&r?.status==='live_addition_options_ready'){
            const x=await this.ev2(()=>this.session.readLiveAdditionOptions({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,outsidePlan:true}));
            const inPlan=new Set((r.options??[]).map(o=>o.exerciseId));
            if(x?.status==='live_addition_options_ready')r={...r,options:[...r.options,...x.options.filter(o=>!inPlan.has(o.exerciseId)).map(o=>({...o,outside:true}))]};
        }
        // A bodyweight lift is listed even when the gym lacks its gear; the gear is
        // named on it instead (shared engine gearMissing).
        const fits=await this.gymFits();
        const opts=(await eachLiftOnce(this.session,(r?.options??[]).filter(o=>!have.has(o.exerciseId)).filter(o=>o.bodyweight||fits(o)),{perMachine:true})).slice(0,300);
        this.setState({swap:{...this.state.swap,loading:false,outside,options:opts,err:r?.status==='live_addition_options_ready'?(opts.length?'':'Nothing else fits with this gym’s equipment.'):(why??'Can’t add · '+plainReason(r?.reason))}});
    }
    // Switch equipment for the rest of this exercise today (readWorkoutEquipment →
    // reviewWorkoutEquipment → acceptWorkoutEquipment). Same movement, same gym,
    // registered setups only; a new setup asks for a starting load (calibration).
    async openEquip(ex){
        const s=this.screen;
        this.setState({sheet:'swap',swap:{mode:'equip',slot:ex.slotId,loading:true,options:[],sel:null,raw:{},review:null,err:''}});
        const d=await this.ev2(()=>this.session.readWorkoutEquipment({workspaceRevision:s.workspaceRevision,slotId:ex.slotId}));
        if(d?.status!=='workout_equipment_ready'){this.setState({swap:{...this.state.swap,loading:false,err:d?.reason==='PENDING_WORKING_SET_REQUIRED'?'All working sets are logged.':'Can’t switch · '+plainReason(d?.reason)}});return;}
        const cur=d.identity,opts=[];
        for(const v of d.variants)for(const at of v.attachments)if(v.id!==cur.equipmentInstanceId||at!==cur.attachmentId)
            opts.push({name:v.label+(at!=='none'?' · '+words(at):''),equipmentInstanceId:v.id,attachmentId:at,unit:v.unit,loads:null});
        if(d.sourceEventId)opts.unshift({name:'Undo the last switch',undo:d.sourceEventId});
        this.setState({swap:{...this.state.swap,loading:false,options:opts,cur:d,err:opts.length?'':'Only one setup is registered for this lift at '+d.gymLabel+'. Add another in Gyms.'}});
    }
    // Amplifiers after the final working set (drop set / myo reps / lengthened partials):
    // reviewManualAmplifier within 30 s of that set → the review is shown at once in the
    // swap sheet → acceptManualAmplifier. A "hold" review records straight sets instead.
    async openAmp(ex,type){
        const s=this.screen,a=this.active;
        const r=await this.ev2(()=>this.session.reviewManualAmplifier({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,slotId:ex.slotId,type}));
        const ok=['manual_amplifier_review','manual_amplifier_hold_review'].includes(r?.status);
        if(!ok){const why={MANUAL_AMPLIFIER_REST_WINDOW_EXPIRED:'Extra work has to start within 30 seconds of your last working set.'}[r?.reason];
            this.setState({sheet:null});this.snack(why??'Not available · '+plainReason(r?.reason));return;}
        const hold=r.status==='manual_amplifier_hold_review';
        this.setState({sheet:'swap',swap:{mode:'amp',ampType:type,options:[{name:hold?'Straight sets only':AMP_NAME[r.protocol.type]??words(type)}],sel:0,raw:{},review:r,err:''}});
    }
    swapChoice(){
        const w=this.state.swap,o=w?.options[w.sel];if(!o)return null;
        if(w.mode==='equip'){if(o.undo)return {choice:{sourceEventId:o.undo}};const ld=String(w.raw.load??'').trim();
            if(ld!==''&&!(Number(ld)>0))return {bad:'Enter a starting weight, or leave it blank to use your history on that setup'};
            const started=this.active.rows.some(r=>r.identity.slotId===w.slot&&r.status==='performed');
            return {choice:{equipmentInstanceId:o.equipmentInstanceId,attachmentId:o.attachmentId,...(ld!==''?{calibrationLoad:Number(ld)}:{}),...(started?{allowPartial:true}:{}),allowLiveCoaching:true}};}
        const load=o.bodyweight?0:Number(w.raw.load);
        if(o.requiresManualInventory){
            // No saved weights: whatever is on it, as a planned lift takes.
            if(!(load>0&&load<=100000)||Math.abs(load*100-Math.round(load*100))>1e-6)return {bad:'Enter a starting weight'};
            return {choice:{sourceSlotId:w.source,exerciseId:o.exerciseId,gymId:o.gymId,equipmentInstanceId:o.equipmentInstanceId,attachmentId:o.attachmentId,unit:o.unit,load,manualInventory:{kind:'exact',unit:o.unit,loads:[load]}}};
        }
        if(!o.loads.includes(load))return {bad:'Pick a starting weight this equipment can make'};
        if(w.mode==='add')return {outside:o.outside===true,choice:{exerciseId:o.exerciseId,gymId:o.gymId,equipmentInstanceId:o.equipmentInstanceId,attachmentId:o.attachmentId,unit:o.unit,load,
            sets:3,reps:o.reps?.[0]??10,rir:o.rir??2,restSeconds:o.restSeconds??90}};
        return {choice:{sourceSlotId:w.source,exerciseId:o.exerciseId,gymId:o.gymId,equipmentInstanceId:o.equipmentInstanceId,attachmentId:o.attachmentId,unit:o.unit,load}};
    }
    async swapReview(){
        const c=this.swapChoice();if(!c)return;
        if(c.bad){this.setState({swap:{...this.state.swap,err:c.bad}});return;}
        if(this.state.swap.mode==='equip'){
            const w=this.state.swap;
            const r=await this.ev2(()=>this.session.reviewWorkoutEquipment({workspaceRevision:this.screen.workspaceRevision,workoutRevision:this.active.revision,slotId:w.slot,...c.choice}));
            const ok=/^equipment_switch(_undo)?_review$/.test(r?.status??'');
            const why={EXACT_NEW_EQUIPMENT_CALIBRATION_REQUIRED:'No history on that setup yet. Enter a starting weight it can load.',EQUIPMENT_SWITCH_CALIBRATION_REQUIRED:'No history on that setup yet. Enter a starting weight it can load.'}[r?.reason];
            this.setState({swap:{...this.state.swap,review:ok?r:null,err:ok?'':(why??'Not allowed · '+plainReason(r?.reason))}});return;
        }
        if(this.state.swap.mode==='add'){
            const at={workspaceRevision:this.screen.workspaceRevision,workoutRevision:this.active.revision,choice:c.choice};
            const outside=this.state.swap.outside||c.outside;
            let r=await this.ev2(()=>this.session.reviewLiveExerciseAddition({...at,...(outside?{outsidePlan:true}:{})}));
            // Past today's planned time or sets: offered as extra work outside the plan.
            if(!outside&&r?.reason==='LIVE_ADDITION_DOSE_OR_TIME_REFUSED'){
                const x=await this.ev2(()=>this.session.reviewLiveExerciseAddition({...at,outsidePlan:true}));
                if(x?.status==='live_exercise_addition_review')r=x;
            }
            const ok=r?.status==='live_exercise_addition_review';
            this.setState({swap:{...this.state.swap,review:ok?r:null,err:ok?'':'Not allowed · '+plainReason(r?.reason)}});return;
        }
        const r=await this.ev2(()=>this.session.reviewLiveSubstitution({workspaceRevision:this.screen.workspaceRevision,workoutRevision:this.active.revision,choice:c.choice}));
        this.setState({swap:{...this.state.swap,review:r?.status==='live_substitution_review'?r:null,err:r?.status==='live_substitution_review'?'':'Not allowed · '+plainReason(r?.reason)}});
    }
    async swapAccept(){
        let rv=this.state.swap?.review;if(!rv)return;
        if(this.state.swap.mode==='amp'){
            const r=await this.run(()=>this.session.acceptManualAmplifier({review:rv,accepted:true}));
            if(r?.status!=='training_ready'){this.setState({swap:{...this.state.swap,err:r?.reason==='WORKOUT_CLOCK_REVIEW_REQUIRED'?'Time ran out to confirm. Your working sets are saved.':'Not started · '+plainReason(r?.reason)}});return;}
            this.setState({sheet:null,swap:null});this.snack(rv.status==='manual_amplifier_hold_review'?'Straight sets recorded':'Log each stage below');return;
        }
        if(this.state.swap.mode==='equip'){
            let r=await this.run(()=>this.session.acceptWorkoutEquipment({workspaceRevision:this.screen.workspaceRevision,review:rv,accepted:true}));
            // Clock reference changed: recover, re-review the same choice, apply only if the targets are identical.
            if(r?.reason==='WORKOUT_CLOCK_REVIEW_REQUIRED'&&await this.recover()){
                const c=this.swapChoice();
                const again=c?.choice&&await this.run(()=>this.session.reviewWorkoutEquipment({workspaceRevision:this.screen.workspaceRevision,workoutRevision:this.active.revision,slotId:this.state.swap.slot,...c.choice}),{refresh:false});
                const key=x=>JSON.stringify([x?.status,(x?.targets??x?.restoredTargets??[]).map(t=>[t.rowId,t.target.load,t.target.reps])]);
                if(!again||key(again)!==key(rv)){this.setState({swap:{...this.state.swap,review:/review$/.test(again?.status??'')?again:null,err:'The workout changed. Check the switch again.'}});return;}
                rv=again;r=await this.run(()=>this.session.acceptWorkoutEquipment({workspaceRevision:this.screen.workspaceRevision,review:rv,accepted:true}));
            }
            if(r?.status!=='training_ready'){this.setState({swap:{...this.state.swap,review:null,err:'Not switched · '+plainReason(r?.reason)}});return;}
            this.setState({sheet:null,swap:null,sel:null});this.snack(rv.status==='equipment_switch_undo_review'?'Back on the previous setup':'Switched for today. History stays separate per setup.');return;
        }
        if(this.state.swap.mode==='add'){
            let r=await this.run(()=>this.session.acceptLiveExerciseAddition({workspaceRevision:this.screen.workspaceRevision,review:rv,accepted:true}));
            // Clock reference changed: recover, re-review the same choice, apply only if identical.
            if(r?.reason==='WORKOUT_CLOCK_REVIEW_REQUIRED'&&await this.recover()){
                const {slotId,...choice}=rv.choice;
                const again=await this.run(()=>this.session.reviewLiveExerciseAddition({workspaceRevision:this.screen.workspaceRevision,workoutRevision:this.active.revision,choice:{...choice,exerciseId:rv.identity.exerciseId,
                    gymId:rv.identity.gymId,equipmentInstanceId:rv.identity.equipmentInstanceId,attachmentId:rv.identity.attachmentId},...(rv.outsidePlan?{outsidePlan:true}:{})}),{refresh:false});
                const same=again?.status==='live_exercise_addition_review'&&JSON.stringify([again.identity.exerciseId,again.choice.load,again.choice.sets,again.choice.reps])===JSON.stringify([rv.identity.exerciseId,rv.choice.load,rv.choice.sets,rv.choice.reps]);
                if(!same){this.setState({swap:{...this.state.swap,review:again?.status==='live_exercise_addition_review'?again:null,err:'The workout changed. Check the addition again.'}});return;}
                rv=again;r=await this.run(()=>this.session.acceptLiveExerciseAddition({workspaceRevision:this.screen.workspaceRevision,review:rv,accepted:true}));
            }
            if(r?.status!=='training_ready'){this.setState({swap:{...this.state.swap,err:'Not added · '+plainReason(r?.reason)}});return;}
            this.setState({sheet:null,swap:null});this.snack((rv.outsidePlan?'Logged as extra work today. Your program isn’t changed.':'Added for today. Your program isn’t changed.')+(rv.barbellLimit?' '+barbellLimitText(rv.barbellLimit):''));return;
        }
        let r=await this.run(()=>this.session.acceptLiveSubstitution({workspaceRevision:this.screen.workspaceRevision,review:rv,accepted:true}));
        // The clock reference changed: recover, then re-review the same choice.
        // Apply only if the engine's review is the same swap the athlete approved.
        if(r?.reason==='WORKOUT_CLOCK_REVIEW_REQUIRED'&&await this.recover()){
            const {slotId,...choice}=rv.choice;
            const again=await this.run(()=>this.session.reviewLiveSubstitution({workspaceRevision:this.screen.workspaceRevision,workoutRevision:this.active.revision,choice}),{refresh:false});
            const same=again?.status==='live_substitution_review'&&JSON.stringify([again.sourceRowIds,again.identity.exerciseId,again.choice.load,again.inventory])===JSON.stringify([rv.sourceRowIds,rv.identity.exerciseId,rv.choice.load,rv.inventory]);
            if(!same){this.setState({swap:{...this.state.swap,review:again?.status==='live_substitution_review'?again:null,err:'The workout changed. Check the swap again.'}});return;}
            rv=again;r=await this.run(()=>this.session.acceptLiveSubstitution({workspaceRevision:this.screen.workspaceRevision,review:rv,accepted:true}));
        }
        if(r?.status!=='training_ready'){this.setState({swap:{...this.state.swap,err:'Not swapped · '+plainReason(r?.reason)}});return;}
        this.setState({sheet:null,swap:null});this.showLift(rv.identity.slotId);this.snack('Swapped for today. Open Swap again to go back.');
    }
    // The way back from a swap, picked in the same list: its sets still to do are the first lift's again.
    async swapBack(sourceSlotId){
        const at=()=>({workspaceRevision:this.screen.workspaceRevision,workoutRevision:this.active.revision});
        const review=await this.ev2(()=>this.session.reviewLiveSubstitutionUndo({...at(),sourceSlotId}));
        const r=review?.status==='live_substitution_undo_review'?await this.run(()=>this.session.acceptLiveSubstitution({workspaceRevision:this.screen.workspaceRevision,review,accepted:true})):review;
        if(r?.status!=='training_ready'){this.setState({swap:{...this.state.swap,err:'Couldn\'t put it back · '+plainReason(r?.reason)}});return;}
        this.setState({sheet:null,swap:null,sel:null});this.showLift(sourceSlotId);this.snack('Swap undone');
    }
    showLift(slotId){const i=this.model().findIndex(e=>e.slotId===slotId);if(i>=0)this.setState({pos:i,sel:null});}
    swapVals(ex){
        const w=this.state.swap,setW=o=>this.setState({swap:{...this.state.swap,...o,review:null,err:''}});
        if(!w)return {swRevT:'Review swap',swGoT:'Swap for today',alts:[],scopes:[],swapSelOn:false,swapErrOn:false,swapErr:'',swapNote:''};
        const o=w.options[w.sel],unit=o?.unit??'lb';
        const loadsTxt=o?.bodyweight?'none':o&&o.loads&&!o.requiresManualInventory?(o.loads.length>6?o.loads[0]+'–'+o.loads.at(-1)+' '+unit:o.loads.join(' · ')+' '+unit):'';
        // Adding or swapping lists every lift that fits, often dozens: it can be searched, and once one
        // is picked only that one stays, so its weight is right under it (tap it again to change).
        const lifts=!w.mode||w.mode==='add',q=(w.q??'').trim(),picked=lifts&&w.sel!==null;
        const listed=picked?[w.sel]:lifts&&q?this.swapFound(w.options,q):w.options.map((_,i)=>i);
        const field=k=>({v:w.raw[k]??'',set:e=>setW({raw:{...w.raw,[k]:e.target.value}})});
        return {
            scopes:[],
            swQOn:lifts&&!picked&&!w.loading&&w.options.length>8,swQ:w.q??'',swSetQ:e=>setW({q:e.target.value}),swQPh:'Search '+w.options.length+' lifts',
            alts:listed.map(i=>[w.options[i],i]).map(([x,i])=>({rank:w.mode==='add'?initials(x.name):x.undoSwap?'↩':w.options[0]?.undoSwap?i:i+1,n:x.name,tint:i===w.sel?'var(--p)':'var(--sch)',
                why:w.mode==='amp'?'Extends your last working set':w.mode==='equip'?(x.undo?'Restores the targets from before':'Registered setup'):w.mode==='add'?[x.outside?'Extra work, outside today\'s plan':null,x.barbellLimit?barbellLimitOptionText(x.barbellLimit):null,x.equipmentLabel&&x.equipmentLabel!=='Standard'?x.equipmentLabel:null,x.gearMissing?.length?'Your gym doesn\'t list a '+x.gearMissing.map(k=>GEAR_NAME[k]??words(k)).join(' or '):null,x.reps?span(x.reps)+' reps':null].filter(Boolean).join(' · '):x.undoSwap?'Puts its sets back':x.requiresManualInventory?'Any weight':(x.gymLabel??'')+(x.equipmentLabel?' · '+x.equipmentLabel:''),
                start:i===w.sel?(lifts?'Change':'selected'):'',pick:()=>x.undoSwap?void this.swapBack(x.undoSwap):setW({sel:lifts&&i===w.sel?null:i,raw:{}})})),
            swapNote:w.mode==='amp'?'Based on your final working set. Confirm within 30 seconds of it.'+(w.ampType==='lengthened_partials'?' Use only the controlled stretched part of the movement; stop if it hurts.':''):w.mode==='equip'?(w.loading?'Reading your gym…':'Same movement at '+(w.cur?.gymLabel??'this gym')+'. Leave the weight blank to use your history on that setup.'):w.mode==='add'?(w.loading?'Finding exercises…':q&&!listed.length?'No lift matches “'+q+'”.':(w.outside||w.review?.outsidePlan?'Today’s plan is full, so this is logged as extra work outside your plan. ':'')+(o?'':'Pick one, then a starting weight. ')+'3 sets for today; add or remove sets afterwards.'):w.loading?'Finding alternatives…':!w.options?.length?'':q&&!listed.length?'No lift matches “'+q+'”.':(w.preserved?w.preserved+' logged set'+(w.preserved===1?'':'s')+' stay with '+ex.n+'; ':'')+(w.sets?w.sets+' set'+(w.sets===1?'':'s')+' move to the swap.':''),
            swapSelOn:!!o,swapSelName:o?.name??'',swapLoadsTxt:loadsTxt==='none'?'Your bodyweight, no added weight':o?.requiresManualInventory?'Any weight in '+unit+'. Its weights aren’t saved for this gym.':loadsTxt?'This equipment can load '+loadsTxt:'',
            swapFoot:w.mode==='add'?'Today only. Nothing in your plan changes.':'Today only. Logged sets stay with '+ex.n+'; nothing in your plan changes.',
            swapUnit:unit,swLoad:o?.bodyweight?{v:'0',set:()=>{}}:field('load'),
            swapReviewOn:!!w.review,swapReviewTxt:w.review&&w.mode==='amp'?(w.review.status==='manual_amplifier_hold_review'?'Extra work is paused after an earlier bad response on this equipment. This records today’s straight sets and locks them.':
                w.review.stages.map(g=>num(g.load)+' '+g.unit+' × '+g.reps.join('–')+(g.restBeforeSeconds?' after '+g.restBeforeSeconds+' s':'')).join(' → ')+' · +'+w.review.protocol.extraSeconds+' s · today only; the program isn’t changed.'):w.review&&w.mode==='equip'?(w.review.status==='equipment_switch_undo_review'?'Restore the previous setup and its targets':(o?.name+' · '+(w.review.targets??[]).map(t=>num(t.target.load)+' × '+t.target.reps).join(', ')+(w.review.preservedRowIds?.length?' · '+w.review.preservedRowIds.length+' logged sets stay':'')+' · today only')):w.review&&w.mode==='add'?o?.name+' · '+w.review.choice.sets+' × '+w.review.choice.reps+(o?.bodyweight?' at bodyweight':' at '+w.review.choice.load+' '+unit)+' · RIR '+w.review.choice.rir+' · today only. Working sets '+w.review.audit.beforeSets+' → '+w.review.audit.afterSets+'.':w.review?(w.review.sourceRowIds?.length??0)+' sets of '+ex.n+' → '+o?.name+' at '+w.review.choice.load+' '+unit+' to start · today only':'',
            swRevT:w.mode==='amp'?'Reviewed':w.mode==='equip'?'Review switch':w.mode==='add'?'Review addition':'Review swap',swGoT:w.mode==='amp'?(w.review?.status==='manual_amplifier_hold_review'?'Record straight sets':'Start'):w.mode==='equip'?(o?.undo?'Restore':'Switch for today'):w.mode==='add'?'Add for today':'Swap for today',
            swapReview:()=>void this.swapReview(),swapAccept:()=>void this.swapAccept(),
            swapErrOn:!!w.err,swapErr:w.err??'',
            ...this.customVals(w)
        };
    }
    // The places of the options that match, best first: by name, muscle or gear, as in Exercises.
    swapFound(options,q){
        const own=(this.screen?.personalExerciseLibrary??[]).map(x=>x.entry).filter(Boolean),ids=new Set(options.map(o=>o.exerciseId));
        const entries=[...own,...EXERCISES.filter(e=>!own.some(o=>o.id===e.id))].filter(e=>ids.has(e.id));
        return rankExercises(entries,q.toLowerCase()).flatMap(e=>options.flatMap((o,i)=>o.exerciseId===e.id?[i]:[]));
    }
    // Add exercise › New custom lift: a lift of their own, based on one that can be
    // added here, set up on that lift's equipment in this gym, then added (shared
    // engine: rewrite-engine/custom-lift.mjs).
    customVals(w){
        const c=this.state.custom,bases=[...new Map((w.mode==='add'?w.options??[]:[]).filter(o=>typeof o.exerciseId==='string'&&!o.exerciseId.startsWith('custom:')).map(o=>[o.exerciseId,{v:o.exerciseId,n:o.name}])).values()];
        const set=o=>this.setState({custom:{...this.state.custom,...o}});
        return {customCan:w.mode==='add'&&!w.loading&&bases.length>0,customOn:!!c,customName:c?.name??'',customBase:c?.base??'',customBases:bases,
            customHint:'Your own name for a lift. It moves and loads like the lift it’s based on and keeps its own history.',
            customReady:!!c&&!c.busy&&c.name.trim().length>0&&!!c.base,
            customOpen:()=>this.setState({custom:{name:'',base:'',busy:false}}),customCancel:()=>this.setState({custom:null}),
            customSetName:e=>set({name:e.target.value}),customSetBase:e=>set({base:e.target.value}),
            customMake:()=>void this.makeCustomLift()};
    }
    async makeCustomLift(){
        const c=this.state.custom,gymId=this.state.swap?.options?.find(o=>o.exerciseId===c?.base)?.gymId;if(!c||!gymId)return;
        this.setState({custom:{...c,busy:true}});
        const r=await this.run(()=>createCustomLift(this.session,{name:c.name,baseExerciseId:c.base,gymFilter:g=>g.id===gymId}));
        if(r?.status!=='custom_lift_created'){
            this.setState({custom:{...c,busy:false},swap:{...this.state.swap,err:r?.reason==='DUPLICATE_CUSTOM_EXERCISE_NAME'||/CONFLICT/.test(r?.reason??'')?'That name is taken. Try another.':'Not made · '+plainReason(r?.reason)}});return;
        }
        this.setState({custom:null});await this.openAddEx();
        const i=this.state.swap?.options?.findIndex(o=>o.exerciseId===r.exerciseId)??-1;
        if(i>=0){this.setState({swap:{...this.state.swap,sel:i,raw:{}}});setTimeout(()=>globalThis.document?.querySelector('[data-swap-field="swLoad"]')?.scrollIntoView({block:'center'}),60);}
        else this.setState({swap:{...this.state.swap,err:r.name+' is saved. It can’t be added to this workout here; it’s in your exercises for next time.'}});
    }
    // A read/review that may need the clock recovered first (like ev()).
    async ev2(fn){
        let r=await this.run(fn,{refresh:false});
        if(r?.reason==='WORKOUT_CLOCK_REVIEW_REQUIRED'&&await this.recover())r=await this.run(fn,{refresh:false});
        return r;
    }
    sheetVals(ex,list,a,{doneAll,workAll,vol,allDone,elapsedS,title,best,exDone,exWork,unit,labels}){
        const st=this.state,sh=st.sheet,sk=(k,o)=>this.setState({sheet:k,...(o||{})});
        const pend=ex.rows.filter(r=>r.status==='pending');
        this.exVals=null;
        const titles={hurt:[st.hurtStage==='load'?'Lighter today: pick a weight':st.hurtRv?'Protect the rest of '+ex.n+'?':'Something hurt?',ex.n],swap:st.swap?.mode==='amp'?[st.swap.review?.status==='manual_amplifier_hold_review'?'Keep straight sets?':'Start '+(AMP_NAME[st.swap.ampType]??'extra work').toLowerCase()+'?',ex.n]:st.swap?.mode==='equip'?['Switch equipment',ex.n]:st.swap?.mode==='add'?['Add an exercise','Today only']:['Swap for today',ex.n],ex:[ex.n,(ex.method?(METHODS[ex.method]??words(ex.method)):'')],level:['Level remaining sets',ex.n],
            notes:['Session notes','Saved with this workout'],leave:['Leave this workout?',doneAll+' sets logged so far'],opts:['Workout options','Applies to this device'],
            fin:[st.saved?'Workout saved':(allDone?'Finish workout':'Finish early?'),title+' · '+fmt(elapsedS)],add:['Add to this workout',ex.n],
            type:['Set',ex.n+' · set type'],why:['Why this prescription',ex.n],prog:['Exercise progression',ex.n],exmenu:[ex.n,'Exercise options for today']};
        const sess=this.sessions(ex,4);
        const hist=sess.map((s,k)=>{const sets=s.rows.map(r=>r.actual.reps+' @ '+num(r.actual.load));const e=Math.max(...s.rows.map(r=>loggerActualEstimate(r)??0));
            return {d:DAY(s.at),sets,e:e||'—',rad:radOf(k,sess.length),ampOn:false,amp:''};});
        const finish=async()=>{
            // B1127: with no working set logged there is nothing to save, so
            // finishing offers discard instead of skipping every set.
            if(!this.active.rows.some(r=>r.kind==='working'&&r.status==='performed')){
                this.setState({sheet:'leave',discardConfirm:false});this.snack('Nothing logged yet. Discard the workout, or log a set first.');return;}
            // Pending rows are recorded as skipped (omitted, not failed), then the workout finishes.
            const skipped=[];
            const putBack=async()=>{for(const id of skipped.reverse())await this.ev('undo',{rowId:id});};
            for(const r of this.active.rows.filter(x=>x.status==='pending')){
                const res=await this.ev('skip',{rowId:r.id});
                if(this.fail(res,'Couldn\'t finish')){await putBack();return;}
                skipped.push(r.id);
            }
            const workoutId=this.active.workoutId;
            const res=await this.ev('finish');
            if(this.fail(res,'Couldn\'t finish')){await putBack();return;}
            if(st.finNote.trim())await this.run(()=>this.session.saveWorkoutNote({workspaceRevision:this.screen.workspaceRevision,workoutId,action:'save',text:st.finNote.trim()}));
            this.setState({saved:true,sheet:null});
            this.ctx.go('Recap',{workoutId,performance:res.performance??null});
        };
        const tf=st.typeFor?a.rows.find(r=>r.id===st.typeFor):null;
        const records=(()=>{let hw=0,bs=null,be=0;for(const s of sess)for(const r of s.rows){hw=Math.max(hw,r.actual.load);const v=loggerActualEstimate(r);if(v>be){be=v;bs=num(r.actual.load)+'×'+r.actual.reps;}}
            return [{v:hw?num(hw)+' '+unit:'—',l:'Heaviest'},{v:best?Math.round(best)+' '+unit:'—',l:'Best e1RM'},{v:bs??'—',l:'Best set'}];})();
        const trend=(()=>{const v=sess.slice().reverse().map(s=>Math.max(...s.rows.map(r=>loggerActualEstimate(r)??0))).filter(n=>n>0);
            if(v.length<2)return {trendPts:'',trendArea:'',trendDots:'',goalLine:'',trendDelta:'',trendAria:'Not enough sessions for a trend yet',trendSub:v.length+' session'+(v.length===1?'':'s')};
            const top=Math.max(...v)*1.03,bot=Math.min(...v)*0.95,y=x=>(8+(top-x)/(top-bot||1)*96).toFixed(1),X=i=>(10+i*300/(v.length-1)).toFixed(1);
            const pts=v.map((x,i)=>X(i)+','+y(x));
            return {trendPts:pts.join(' '),trendArea:'M'+pts.join(' L')+' L310,104 L10,104 Z',
                trendDots:v.map((x,i)=>{const r=i===v.length-1?5.5:3;return 'M'+(Number(X(i))-r)+' '+y(x)+' a'+r+' '+r+' 0 1 0 '+2*r+' 0 a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0';}).join(' '),
                goalLine:'',trendDelta:(v.at(-1)-v[0]>=0?'+':'')+(v.at(-1)-v[0])+' '+unit+' over '+v.length+' sessions',trendAria:'Estimated 1RM '+v[0]+' to '+v.at(-1),trendSub:v.length+' sessions · e1RM'};})();
        const nextW=pend.find(r=>r.kind==='working');
        return this.exVals={exSlot:ex.slotId,
            sheetOpen:!!sh&&!!titles[sh],sheetTitle:sh&&titles[sh]?titles[sh][0]:'',sheetSub:sh&&titles[sh]?titles[sh][1]:'',
            closeSheet:()=>{this.setState({sheet:st.ret||null,ret:null,skipConfirm:false});},
            discardLabel:st.discardConfirm?(doneAll?'Tap again to delete '+doneAll+(doneAll===1?' set':' sets'):'Tap again to discard'):'Discard workout',
            discardGo:async()=>{
                if(!st.discardConfirm){this.setState({discardConfirm:true});return;}
                const r=await this.ev('discard_workout',{approved:true});
                this.setState({discardConfirm:false});
                if(this.fail(r,'Couldn\'t discard'))return;
                this.setState({sheet:null});this.ctx.go('Main');this.ctx.toast?.('Workout discarded');},
            shEx:sh==='ex',shFin:sh==='fin',shPin:sh==='pin',shNotes:sh==='notes',shLeave:sh==='leave',shType:sh==='type'&&!!tf,shAdd:sh==='add',
            ...this.swapVals(ex),
            shWhy:sh==='why',shProg:false,shExMenu:false,shPlat:false,shHurt:sh==='hurt',shSwap:sh==='swap',shInfo:false,shHist:false,
            openEx:()=>this.openInfo(ex,'overview'),openHistQ:()=>this.openInfo(ex,'history'),
            openFinish:()=>sk('fin'),openNotes:()=>sk('notes',{ret:sh==='ex'?'ex':null}),openLeave:()=>sk('leave',{discardConfirm:false}),openAdd:()=>sk('add'),
            openSwap:()=>void this.openSwap(ex),openProg:()=>this.setState({sheet:null,prog:{slotId:ex.slotId}}),
            exTabs:[['today','Today'],['hist','History'],['about','About']].map(([k,t])=>{const on=(st.exTab||'today')===k;return {t,on:on?'true':'false',bar:on?'56px':'0px',go:()=>this.setState({exTab:k})};}),
            tabToday:(st.exTab||'today')==='today',tabHist:st.exTab==='hist',tabAbout:st.exTab==='about',
            whyOpen:!!st.whyOpen,whyAria:st.whyOpen?'true':'false',whyRot:st.whyOpen?'90deg':'0deg',toggleWhy:()=>this.setState({whyOpen:!st.whyOpen}),
            progDesc:PROGD[ex.method]??'',whyText:(this.coachTip(ex,best,ex.rows.indexOf(nextW),[])??{}).d??'',
            whyRows:[{k:'Method',v:ex.method?(METHODS[ex.method]??words(ex.method)):'—'},{k:'Last time',v:(()=>{const l=nextW&&ex.prev[nextW.id]?.actual;return l?l.reps+' @ '+num(l.load)+' · RIR '+(l.rir??'–'):'—';})()},
                {k:'Range',v:ex.range?span(ex.range)+' reps':'—'},{k:'Today',v:nextW?(nextW.target.reps+' @ '+num(nextW.target.load)+' · plan RIR '+nextW.target.rir):'All sets logged'}],
            stats:(()=>{const w=ex.rows.filter(r=>r.kind==='working');const rirs=w.map(r=>r.target.rir).filter(Number.isInteger);const lo=Math.min(...rirs),hi=Math.max(...rirs);
                return [{v:ex.range?span(ex.range):String(w[0]?.target.reps??'—'),l:'Reps'},{v:rirs.length?(lo===hi?lo:lo+'–'+hi):'—',l:'RIR'},{v:String(exWork(ex)),l:'Sets'},{v:fmt(ex.rest),l:'Rest'}];})(),
            records,...trend,hist,histEmpty:!sess.length,
            infoMus:(ex.cat?exerciseMuscles(ex.cat):[]).map(v=>({t:v.label,fg:v.role==='primary'?'var(--op)':'var(--os)',bg:v.role==='primary'?'var(--p)':'transparent;box-shadow:inset 0 0 0 1px var(--ov)'})),
            infoCues:[],equipTxt:ex.gear??(ex.cat?.equipment??[]).map(words).join(' · '),
            ...(()=>{const h=st.hurt??{},rv=st.hurtRv;
                const regs=this.hurtRegions(ex);
                const chip=on=>({on:on?'true':'false',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)'});
                const seg=on=>({on:on?'true':'false',bg:on?'var(--s)':'transparent'});
                const n=rv?.proposal?.rowIds?.length??0;
                if(st.hurtStage==='load'){const loads=this.lighterLoads(ex),cur=ex.rows.find(r=>r.kind==='working'&&r.status==='pending')?.target?.load;
                    return {areas:[],sevs:[],acts:loads.map(l=>{const on=h.load===l;return {t:l+' '+ex.unit,d:'Every remaining set at '+l+' '+ex.unit+(cur?' (was '+cur+')':''),on:on?'true':'false',r:on?'16px':'20px',bg:on?'var(--p)':'var(--s)',fg:on?'var(--op)':'var(--os)',pick:()=>this.setState({hurt:{...h,load:l},hurtRv:null})};}),
                        hurtBtn:rv?'Lower to '+rv.proposal.loadReview.load+' '+ex.unit:'Review',hurtNote:rv?'Logged to your injury journal. Approve to lower the remaining sets; this session won’t count toward progression from these loads, and you can undo it.':'Your pick, from your own equipment. Pursuit doesn’t choose a “safe” weight for you; this isn’t medical advice.',
                        saveHurt:()=>void this.saveHurt(ex)};}
                return {areas:regs.map(k=>({t:REGION[k],...chip(h.region===k),pick:()=>this.setState({hurt:{...h,region:k},hurtRv:null})})),
                    sevs:LEVELS.map(([t],k)=>({t,...seg((h.sev??0)===k),pick:()=>this.setState({hurt:{...h,sev:k},hurtRv:null})})),
                    acts:HURT_ACTS.map((a,k)=>{const on=(h.act??0)===k;return {t:a[0],d:a[1],on:on?'true':'false',r:on?'16px':'20px',bg:on?'var(--p)':'var(--s)',fg:on?'var(--op)':'var(--os)',pick:()=>this.setState({hurt:{...h,act:k},hurtRv:null})};}),
                    hurtBtn:rv?'Skip '+n+(n===1?' set':' sets'):'Log it',
                    hurtNote:rv?'Logged to your injury journal. Approve to skip '+n+' of today’s remaining '+ex.n+' sets; they’re skipped, not failed, and you can undo it.':'Logged to your injury journal. Sharp or worsening pain: stop and get it checked. This isn’t medical advice.',
                    saveHurt:()=>void this.saveHurt(ex)};})(),
            ...(()=>{const d=this.injD,inj=this.injFor(ex),undo=!!d?.undoOperationId;
                const area=inj?(REGION[inj.lastReport.region]??'Injury'):'';
                const slot=d?.restrictions?.slots?.find(x=>x.slotId===ex.slotId);
                const undoL=!undo&&!!d?.undoLoadOperationId;
                if(undoL)return {inj:true,injTitle:'Lighter today',injText:'The rest of this lift was lowered for your injury.',injBtn:st.injUndo?'Confirm undo':'Undo',clearInj:()=>void this.injAction(ex)};
                return {inj:undo||!!inj,injTitle:undo?'Protection on':area+(inj?.lastReport?.side&&inj.lastReport.side!=='unspecified'?' · '+inj.lastReport.side:''),
                    injText:undo?'Some of today’s sets were skipped for your injury.':(slot?.impact==='skip'?'Your journal says skip lifts that load it.':slot?.impact==='reduce'?'Your journal says fewer sets for lifts that load it.':'Logged in your injury journal; this lift loads that area.'),
                    injBtn:undo?(st.injUndo?'Confirm undo':'Undo'):(st.injResolve?'Confirm':'Feels fine'),clearInj:()=>void this.injAction(ex)};})(),
            exActs:[
                {t:'Something hurt?',d:'Log it, then fewer sets, swap or stop this lift',go:()=>sk('hurt',{hurt:{region:this.hurtRegions(ex)[0],sev:0,act:0},hurtRv:null,hurtStage:null})},
                ...(pend.some(r=>r.kind==='warmup')?[{t:'Skip warm-ups',d:'Mark today’s warm-ups as not needed',go:async()=>{for(const r of pend.filter(x=>x.kind==='warmup')){const res=await this.ev('skip',{rowId:r.id});if(this.fail(res,'Not skipped'))return;}this.setState({sheet:null,sel:null});}}]:[]),
                ...(pend.some(r=>r.kind==='working')?[{t:'Switch equipment',d:'Another registered setup for this lift',go:()=>void this.openEquip(ex)}]:[]),
                ...(pend.some(r=>r.kind==='working')?[{t:'Level remaining sets',d:'Same load for every set left',go:()=>sk('level',{levelW:null})}]:[]),
                {t:st.skipConfirm?'Tap again to skip for today':'Skip exercise for today',d:'Stays in your program; nothing counts against it',fg:'var(--err)',
                    go:async()=>{if(!st.skipConfirm)return this.setState({skipConfirm:true});
                        for(const r of pend){const res=await this.ev('skip',{rowId:r.id});if(this.fail(res,'Not skipped'))return;}
                        const now=this.model(),at=st.pos??ex.idx;
                        this.setState({sheet:null,skipConfirm:false,pos:this.nextBar(now,at).next??at});}}
            ].map((x,i,arr)=>({...x,fg:x.fg||'var(--os)',rad:i===arr.length-1?'8px 8px 24px 24px':'8px'})),
            tuners:[],platOpts:[],progOpts:[],
            pinNoteRaw:'',setPinNote:()=>{},setupEdit:[],setupNone:true,setupAdd:[],
            finStats:[{v:doneAll+'/'+workAll,l:'working sets'},{v:Math.round(vol/100)/10+'k',l:unit+' moved'},{v:'—',l:'PRs'}],
            finEarly:!allDone,finEarlyTxt:(workAll-doneAll)+' sets not logged will be saved as omitted, not failed. Progression, volume and streaks ignore them.',
            finPre:!st.saved,finSaved:!!st.saved,save:()=>void finish(),
            feel:[],lastNote:'',repeatOpts:[],routineLbl:'Save as routine',saveRoutine:()=>this.snack('Saving a workout as a routine from here isn\'t available yet'),
            typeOpts:tf?[['working','W','Working set','Counts toward volume and progression'],['warmup','Wu','Warm-up','Not counted; no RIR']].map((o,k)=>{const on=tf.kind===o[0];
                return {k:o[1],t:o[2],d:o[3],sel:on,on:on?'true':'false',line:k?'1px solid var(--schh)':'0',r:on?'12px':'999px',bg:on?'var(--p)':'var(--sch)',fg:on?'var(--op)':'var(--os)',
                    pick:()=>{if(!on)this.snack('Changing a set’s type isn’t available yet');}};}):[],
            typeCanRemove:!!(tf?.manualSupplementalSet||tf?.manualWarmup)&&tf.status==='pending',typeLocked:!(tf?.manualSupplementalSet||tf?.manualWarmup),
            typeRemove:async()=>{if(tf.manualWarmup){const r=await this.ev('edit_manual_warmup',{warmupChange:{action:'remove',slotId:tf.identity.slotId,rowId:tf.id}});if(!this.fail(r,'Not removed'))this.setState({sheet:null,typeFor:null,sel:null});return;}
                const r=await this.run(()=>this.session.removeLiveSet({workspaceRevision:this.screen.workspaceRevision,workoutRevision:a.revision,rowId:tf.id,accepted:true}));
                if(!this.fail(r,'Not removed'))this.setState({sheet:null,typeFor:null,sel:null});},
            addAmps:canAmp(ex),
            addTypes:[{k:'W',t:'Working set',d:'One more set after the last one',tint:'var(--pc)',tfg:'var(--opc)',
                pick:async()=>{const s=this.screen,at={workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,slotId:ex.slotId};
                    let rv=await this.run(()=>this.session.reviewLiveSetAddition(at),{refresh:false});
                    // No room left in today's plan: the set is logged as extra work (shared engine outsidePlan), as on Android.
                    if(['SUPPLEMENTAL_SET_DOSE_OR_TIME_REFUSED','LIVE_ADDITION_REQUIRES_AUDITED_PRODUCTIVE_SESSION','SUPPLEMENTAL_SET_EXISTING_AUDIT_REQUIRED'].includes(rv?.reason)){
                        const x=await this.run(()=>this.session.reviewLiveSetAddition({...at,outsidePlan:true}),{refresh:false});if(x?.status?.endsWith('review'))rv=x;}
                    if(!rv?.status?.endsWith('review')){this.fail(rv,'Can\'t add a set');return;}
                    const r=await this.run(()=>this.session.acceptLiveSetAddition({review:rv,accepted:true}));
                    if(!this.fail(r,'Set not added')){this.setState({sheet:null});if(rv.outsidePlan)this.snack('Logged as extra work today. Your program isn’t changed.');}}},
                ...(()=>{const w=ex.rows.filter(r=>r.kind==='working'),first=w[0];
                    if(!first||ex.rows.some(r=>r.status==='performed')||!(first.target?.load>0))return [];
                    const added=ex.rows.filter(r=>r.manualWarmup).length;if(added>=5)return [];
                    // Next ramp step below the first working weight: 40/60/80% for the 1st/2nd/3rd added.
                    const pct=[0.4,0.6,0.8,0.85,0.9][added],ld=Number(this.snap(ex,first.target.load*pct,-1));
                    if(!(ld>0&&ld<first.target.load))return [];
                    return [{k:'U',t:'Warm-up set',d:num(ld)+' '+first.target.unit+' × '+(added<2?8:added<3?5:3)+' · before your first working set',tint:'var(--sch)',tfg:'var(--os)',
                        pick:async()=>{const r=await this.ev('edit_manual_warmup',{warmupChange:{action:'add',slotId:ex.slotId,target:{load:ld,reps:added<2?8:added<3?5:3,rir:null,restSeconds:60,unit:first.target.unit}}});
                            if(!this.fail(r,'Warm-up not added'))this.setState({sheet:null});}}];})(),
                {k:'E',t:'Exercise',d:'Extra work for today only',tint:'var(--tc)',tfg:'var(--otc)',pick:()=>void this.openAddEx()},
                ...(()=>{if(!canAmp(ex))return [];
                    const role=ex.iss?.role;
                    return [['drop_set','D','Drop set','Lighter weight right after your last set'],['rest_pause','RP','Rest-pause','Two short clusters at the same weight, ~15 s apart'],...(role==='hypertrophy_isolation'?[['myo_reps','M','Myo reps','Short mini-sets after your last set']]:[]),
                        ['lengthened_partials','P','Lengthened partials','Stretched-range reps to finish']].map(([t,k,n,d])=>({k,t:n,d:d+' · within 30 s',tint:'var(--sch)',tfg:'var(--os)',pick:()=>void this.openAmp(ex,t)}));})()],
            ssSuggest:false
        };
    }
    // The lift's own notes: straight to a new one when it has none.
    async openNotes(ex){
        const r=await this.fetch(rev=>this.session.readExerciseNotes({workspaceRevision:rev,exerciseId:ex.exerciseId})),v=r?.liftNotes;
        if(v?.status!=='lift_notes_ready'){this.fail(r??{},'Notes can’t be read right now');return;}
        this.setState({sheet:null,liftNotes:{exerciseId:ex.exerciseId,name:ex.n,view:v,edit:v.notes.length?null:{id:null,text:'',lasts:'always'}}});
    }
    notesProps(){
        const N=this.state.liftNotes,set=o=>this.setState({liftNotes:{...this.state.liftNotes,...o}}),edit=N.edit,saved=edit?.id?N.view.notes.find(n=>n.id===edit.id):null;
        const close=()=>this.setState({liftNotes:null});
        const change=async(action,after)=>{
            if(N.busy)return;set({busy:true});
            const r=await this.run(()=>this.session.saveExerciseNote({workspaceRevision:this.screen.workspaceRevision,exerciseId:N.exerciseId,
                ...(saved?{noteId:saved.id,noteRevision:saved.revision}:{}),action,...(action==='save'?{text:edit.text.trim(),pinned:true,
                    ...(saved&&saved.lasts===edit.lasts&&edit.lasts!=='next_session'?{}:{lasts:noteLastsOf(edit.lasts)})}:{})}));
            const v=r?.dashboard?.liftNotes;
            if(v?.status!=='lift_notes_ready'){set({busy:false});this.fail(r??{},'Note not saved');return;}
            this.snack(action==='delete'?'Note deleted':saved?'Note updated':'Note added to '+N.name);
            if(after==='close'||!v.notes.length)close();else set({busy:false,view:v,edit:null});
        };
        // Closing keeps words typed but not saved, as this sheet always has.
        const typed=edit&&edit.text.trim()&&(edit.text.trim()!==(saved?.text??'')||edit.lasts!==(saved?.lasts??'always'));
        return {name:N.name,...N.view,edit,busy:!!N.busy,onOpen:n=>set({edit:{id:n.id,text:n.text,lasts:n.lasts}}),onNew:()=>set({edit:{id:null,text:'',lasts:'always'}}),
            onText:text=>set({edit:{...edit,text}}),onLasts:lasts=>set({edit:{...edit,lasts}}),onSave:()=>void change('save'),onDelete:()=>void change('delete'),
            onBack:()=>set({edit:null}),onClose:()=>typed?void change('save','close'):close()};
    }
    // Android "Progression engine" sheet for the current lift. Plan edits are
    // locked during a workout, so a choice waits until it ends (Today).
    // Exercise info sheet (AI Studio layout): Overview, Charts, History, About.
    openInfo(ex,tab){
        this.setState({sheet:null,prog:null,info:{slotId:ex.slotId,tab,chart:'e1rm',preset:'standard',w:null,why:false}});
        void this.loadInfo(ex);
    }
    async loadInfo(ex){
        const scope=loggerWorkingScope(ex.rows),id=this.active?.workoutId,gen=this.mountGeneration;
        const key=JSON.stringify([id,ex.slotId,scope,this.screen?.workspaceRevision]);
        if(this.infoData?.key===key&&this.infoData.status!=='failed')return;
        this.infoData={key,status:'loading'};this.forceUpdate();
        const current=()=>!this.historyClosed&&this.mountGeneration===gen&&this.active?.workoutId===id&&this.infoData?.key===key;
        const r=await this.fetch(rev=>readLiftInfoSources(this.session,{workspaceRevision:rev,exerciseId:ex.exerciseId,scope,displayUnit:ex.unit,isCurrent:current}));
        if(this.infoData?.key!==key)return;
        const info=liftInfoFromSources(r,scope);
        this.infoData=info.status==='lift_info_ready'?{key,status:'ready',scope,model:info.model,hasRecords:info.hasRecords,labels:info.labels}:
            {key,status:'failed',reason:info.reason};
        this.forceUpdate();
    }
    infoProps(ex){
        const st=this.state,I=st.info,set=o=>this.setState({info:{...this.state.info,...o}}),V=this.exVals?.exSlot===ex.slotId?this.exVals:null;
        const d=this.infoData,M=d?.status==='ready'?d.model:null,unit=ex.unit;
        const close=()=>this.setState({info:null});
        const leave=fn=>()=>{this.setState({info:null});fn?.();};
        const n0=x=>x==null?'—':Math.round(x).toLocaleString('en-US');
        const big=x=>x==null?'—':x>=100000?Math.round(x/1000)+'k':Math.round(x).toLocaleString('en-US');
        const DT=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'});
        const w=ex.rows.filter(r=>r.kind==='working'),rirs=w.map(r=>(r.target??r.issuedTarget)?.rir).filter(Number.isInteger);
        const lo=Math.min(...rirs),hi=Math.max(...rirs),t0=(w[0]?.target??w[0]?.issuedTarget);
        const reps=ex.range?span(ex.range):String(Array.isArray(t0?.reps)?t0.reps.join('–'):t0?.reps??'—');
        const load=t0?.load!=null?' × '+num(t0.load)+' '+unit:'';
        const rx=w.length+' × '+reps+load+(rirs.length?' @ '+(lo===hi?lo:lo+'–'+hi)+' RIR':'');
        // Warm-up calculator: engine presets on this exercise's own stock.
        const stock=ex.warmupMatches?warmupStock(ex):null;
        let warm=null;
        if(stock&&w.length){
            const loads=stock.inventory.loads;
            const first=w.find(r=>r.status==='pending')??w[0];
            const lastTop=M?.history?.[0]?Math.max(...M.history[0].sets.map(r=>r.load)):null;
            const guess=[first?.target?.load??first?.issuedTarget?.load,Number(this.draft(first).w),lastTop].find(x=>Number.isFinite(x)&&x>0&&loads.includes(x));
            const cur=I.w??guess??null;
            const idx=cur==null?-1:loads.indexOf(cur);
            const rv=cur==null?null:reviewWarmupPreset({preset:I.preset,target:cur,...stock});
            const NAME={empty_bar:'Empty bar',ramp:'Ramp set',primer:'Primer set'};
            warm={w:cur==null?'—':num(cur)+' '+unit,
                gear:ex.bar&&stock.emptyBar!=null?'Barbell · '+num(stock.emptyBar)+' '+unit+' bar':ex.db?'Dumbbells · per hand':ex.gear??'Your loads at this gym',
                down:cur==null?null:idx>0?()=>set({w:loads[idx-1]}):null,
                up:cur==null?()=>set({w:loads[Math.min(loads.length-1,Math.floor(loads.length/4))]}):idx<loads.length-1?()=>set({w:loads[idx+1]}):null,
                presets:[['minimal','Minimal'],['express','Express'],['standard','Standard'],['heavy_ramp','Heavy ramp']].map(([k,t])=>({t,on:I.preset===k,go:()=>set({preset:k})})),
                rows:rv?.status==='warmup_preset_ready'?rv.targets.map(x=>({t:NAME[x.step],s:x.percent+'% · Rest '+fmt(x.restSeconds),v:num(x.load)+' '+unit+' × '+x.reps})):[],
                none:cur==null?'Enter your first working weight, or tap + to pick one.':rv?.reason==='NO_LIGHTER_STOCK'?'No lighter weight here, so no warm-up sets.':'No warm-up for this weight.'};
        }
        const L=M?.level??{ready:false,reason:'LOADING'};
        const levelWhy=d?.status==='loading'?'Loading…':!d?.hasRecords?'Your level shows once a workout with this lift is saved.':
            L.reason==='NO_STANDARD_FOR_LIFT'?'Strength levels cover the main barbell lifts and their dumbbell versions. This lift has none.':
            'Add your bodyweight and age in Strength standards to see your level for this lift.';
        const ser=M?.series??{e1rm:[],volume:[],ranges:[]};
        const chart=I.chart==='ranges'?{kind:'bars',bars:ser.ranges,aria:'Working sets by rep range'}:
            {kind:'line',pts:I.chart==='volume'?ser.volume:ser.e1rm,aria:I.chart==='volume'?'Volume per session':'Estimated 1RM per session'};
        chart.tabs=[['e1rm','e1RM'],['volume','Volume'],['ranges','Rep ranges']].map(([k,t])=>({t,on:I.chart===k,go:()=>set({chart:k})}));
        chart.sub=I.chart==='e1rm'?(M?.trend?'Estimated 1RM '+(M.trend.delta>=0?'+':'')+num(M.trend.delta)+' '+unit+(M.trend.pct!=null?' · '+(M.trend.pct>=0?'+':'')+M.trend.pct+'%':''):'Estimated 1RM trend'):
            I.chart==='volume'?unit+' × reps per session':'Working sets by reps';
        if(chart.pts){chart.from=chart.pts.length?DT(chart.pts[0].t):'';chart.to=chart.pts.length?DT(chart.pts.at(-1).t):'';
            chart.empty=chart.pts.length===1?'One session so far. The line starts with your second.':'No sessions on this equipment yet.';}
        const T=M?.tiles??{};
        const tl=(x,l,u)=>({v:x?num(Math.round(x.v*10)/10)+(u?' '+u:''):'—',l,s:x?DT(x.at):''});
        const pins=(this.wv.pinnedNotes?.notes??[]).filter(n=>n.scope?.exerciseId===ex.exerciseId);
        const custom=this.screen.personalExerciseLibrary?.find?.(x=>x.entry?.id===ex.exerciseId)?.entry;
        return {extras:h(LiftExtras,{adapter:this,exerciseId:ex.exerciseId}),title:ex.n,sub:[ex.gear??d?.labels?.equipmentLabel,d?.labels?.gymLabel].filter(Boolean).join(' · ')||V?.equipTxt||'',close,
            tab:I.tab,tabs:[['overview','Overview'],['charts','Charts'],['history','History'],['about','About']].map(([k,t])=>({t,on:I.tab===k,go:()=>set({tab:k})})),
            loading:d?.status==='loading'&&I.tab!=='overview'&&I.tab!=='about',err:d?.status==='failed'?'History unavailable right now. Close and open this sheet to try again.':'',
            unit,n0,big,rx,rest:fmt(ex.rest),
            progLbl:ex.method?(METHODS[ex.method]??words(ex.method)):'Plan',progDesc:PROGD[ex.method]??'',openProg:()=>this.setState({info:null,sheet:null,prog:{slotId:ex.slotId}}),
            whyRows:V?.whyRows??[],whyText:V?.whyText??'',whyOpen:!!I.why,toggleWhy:()=>set({why:!I.why}),
            level:L,levelWhy,refName:words(L.reference??''),
            stats:M?.stats??{sets:null,tonnage:null,avgReps:null},warm,
            acts:(V?.exActs??[]).map(a=>({...a,go:leave(a.go)})),
            chart,tiles:[tl(T.heaviest,'Heaviest',unit),tl(T.bestE1rm,'Best e1RM',unit),tl(T.bestSet,'Best set volume',unit+' × reps'),tl(T.bestSession,'Best session',unit+' × reps')],
            repMax:(M?.repMax??[]).map(r=>({label:r.label,v:num(r.load)+' '+unit,at:DT(r.at)})),
            hist:(M?.history??[]).map(x=>({k:x.workoutId,d:DAY(x.t),e:x.e1rm!=null?'e1RM '+num(Math.round(x.e1rm*10)/10)+' '+unit:'',
                sets:x.sets.map(r=>num(r.load)+' × '+r.reps).join(' · '),vol:Math.round(x.tonnage).toLocaleString('en-US')+' '+unit+' × reps · '+x.sets.length+(x.sets.length===1?' set':' sets')})),
            mus:V?.infoMus??[],equip:V?.equipTxt||(custom?'Custom exercise':''),pin:pins.map(n=>n.text).join(' · '),
            openPin:leave(()=>this.openNotes(ex)),openNotes:leave(()=>this.setState({sheet:'notes',ret:null}))};
    }
    // Today's lifts for the lineup sheet. A lift moves while none of its sets is
    // done; the engine still has the last word on each step.
    lineupProps(){
        const list=this.model(),pos=this.state.pos??0;
        const work=e=>e.rows.filter(r=>r.kind==='working'),done=e=>work(e).filter(r=>r.status!=='pending').length;
        return {busy:!!this.state.moving,
            items:list.map((e,i)=>({key:e.slotId,name:e.n,count:done(e)+'/'+work(e).length,
                state:i===pos?'current':work(e).length&&done(e)===work(e).length?'done':done(e)?'started':'next',
                status:i===pos?'Now':work(e).length&&done(e)===work(e).length?'Done':done(e)?'Started':'Up next',
                movable:e.rows.every(r=>r.status==='pending'),pairable:this.canPair(list,i)})),
            onClose:()=>this.setState({lineup:false}),
            onGo:i=>{this.setState({lineup:false,pos:i});},
            onPair:i=>void this.pair(list,i),
            onMove:(from,to)=>void this.moveLift(list[from].slotId,to-from)};
    }
    // A drag of several places is that many one-step moves; it stops at the
    // first the engine refuses and says so.
    async moveLift(slotId,steps){
        if(!steps||this.state.moving)return;
        this.setState({moving:true});
        try{
            for(let k=0;k<Math.abs(steps);k++){
                const r=await this.ev('reorder_live_exercises',{exerciseOrder:{slotId,direction:Math.sign(steps)}});
                if(r?.status!=='training_ready'){
                    if(r?.status!=='busy')this.snack(k?'Moved '+k+(k===1?' place':' places')+'. The next lift keeps its place.':'That lift keeps its place: it’s started, or part of a pair or scheme.');
                    break;
                }
            }
        }finally{this.setState({moving:false});}
    }
    overlay(){
        const a=this.active,p=this.state.prog;if(!a)return null;
        if(this.state.lineup&&!p)return h(Lineup,this.lineupProps());
        if(this.state.liftNotes&&!p)return h(LiftNotes,this.notesProps());
        if(this.state.info&&!p){
            const ex=this.model().find(e=>e.slotId===this.state.info.slotId);
            if(ex)return h(LiftInfo,this.infoProps(ex));
        }
        if(!p){
            // Timed hold: the current lift is a hold, so its reps are seconds.
            const list=this.model(),ex=list[Math.min(list.length-1,Math.max(0,this.state.pos??0))];
            const row=ex&&HOLD_EXERCISES.has(ex.exerciseId)&&!this.state.sheet?ex.rows.find(r=>r.status==='pending'):null;
            return row?h(HoldTimer,{key:row.id,name:ex.n,target:row.target?.reps,onDone:sec=>this.setDraft(row,{r:String(sec)})}):null;
        }
        const ex=this.model().find(e=>e.slotId===p.slotId);if(!ex)return null;
        return h(ProgressionSheet,{session:this.session,screen:this.screen,dayId:a.issuance.dayId,exerciseId:ex.exerciseId,current:ex.method,inWorkout:true,
            onClose:()=>this.setState({prog:null}),toast:m=>this.snack(m)});
    }
    emptyVals(){return {cal:{on:false},ampShow:false,amp:{},pairs:[],inj:false,deadOn:false,deadMsg:'',deadHide:()=>this.setState({deadMsg:''}),saveBanner:false,recoverBanner:false,
        alts:[],areas:[],sevs:[],acts:[],scopes:[],prList:[],prs:'0',celebrate:'Workout saved',celebrateSub:''};}
}
