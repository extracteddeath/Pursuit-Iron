import {guidance} from './hand-guidance.mjs';
import {gearAllows,gymGear} from './gym-gear.mjs';
import {peakTargets,mains,nextSet,restDays,emphasis,priorities,prescription,catalog as cycleCatalog,title as cycleTitle} from './sekufit.mjs';
import {withRecordedEdits} from './plan-document.mjs';
import {blockProgressionHost} from './block-progression.mjs';
import {programOptions,priorityInspection,flexiblePrioritySafe,flexibleWorkloadDelta} from './program-options.mjs';
import {frequencyOptions} from './frequency-review.mjs';
import {fitCalendar,recoveryClock} from './timed-calendar.mjs';
import {adaptiveWeek} from './observed-volume.mjs';
import {prioritize,priorityOptions,optimizeDraftWeek,regions} from './regional-allocation.mjs';
// The engine as one portable object, for any host that can run JavaScript:
// the native Android app runs this same code (bundled by
// scripts/build-shared-engine.mjs) in an on-device JavaScript engine, so
// every engine change reaches web and native together.
//
// Everything crosses the boundary as JSON text. The host keeps the saved
// workspace: it passes the last saved envelope to open(), and after any call
// that commits it receives the new envelope to save before showing the
// result. The workspace rules are the web store's (workspace-write-rules,
// the same integrity hash and active-workout replay check).
import {doseReductionRows} from './dose-reductions.mjs';
import {reviewPlanCredits,comparePlanCredits} from './muscle-credit-review.mjs';
import {FLEXIBLE_PPL_CURL_GOAL} from './curl-bias.mjs';
import {auditProgram,builderTimeConflict,pressSwapConflict} from './program-audit.mjs';
import {cycleReview} from './cycle-review.mjs';
import {consistencyModel} from './consistency-view.mjs';
import {setCardBar,setCardRir,setCardE1rm} from './logger-set-card.mjs';
import {withCustomMovements} from './custom-lift.mjs';
import {keepMachines,liftMachinesOf,saveLiftMachine,useLiftMachine,removeLiftMachine,usedMachineFirst,eachLiftOnce} from './lift-machines.mjs';
import {liftGoalOf,saveLiftGoal,liftGoalsOf} from './lift-goal.mjs';
import {programEditorOf,setProgramTargets,moveProgramLift,programSwapOptions,swapProgramLift,resetProgramTargets,programPairOptions,pairProgramLifts,unpairProgramLifts,programLiftMoves,appendProgramBlock,changeProgramLifts} from './program-editor-host.mjs';
import {readHistoryFile,importHistoryFile,importedWorkouts} from './history-file.mjs';
import {catalogExerciseEligible,DISPLAY_NAMES} from './catalog-contract.mjs';
import {exerciseMuscles} from './exercise-groups.mjs';
import {ownLiftsOf,ownLiftOptionsOf,reviewOwnLiftOf,saveOwnLiftOf,catalogOf as ownLiftCatalogOf} from './own-lifts-host.mjs';
import {bannedIds,withBans,programLiftFlags,flagEditorRows,bannedLiftsOf,banLiftOf,liftSwapsOf,withoutSwaps,applyLiftSwaps,creationSwapOptionsOn} from './lift-bans-host.mjs';
import {takenNames} from './program-names.mjs';
import {savedHandMinutes,reviewHandProgram,saveHandProgram,handDraftFromPlan,handLiftDefaults,handMethods,handRepLimits,handSupersetAllowed,HAND_GOALS,HAND_LIMITS} from './hand-program.mjs';
import {removeProgram,undoProgramChange} from './program-library.mjs';
import {reconstructionRows,restartRows} from './reconstruction-rows.mjs';
import {effectiveBuilderLifts,builderMusclePriorities,reviewBuilderRequest,builderProposalProblem,explainBuilderFailure} from './builder-request.mjs';
import {builderSplitChoices,builderLiftChoices,splitFit,rankVerifiedSplits,splitAuditHint} from './builder-guide.mjs';
import {defaultMainLifts} from './main-lifts.mjs';
import {rankReviewedSwaps} from './substitution-purpose.mjs';
import {exerciseDirectory} from './exercise-directory.mjs';
import {GEAR_MARK,ALL_GEAR,GEAR_GROUPS,GEAR_PRESETS,coarseEquipment,gearExclusions} from './gym-gear.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {fingerprint,canonical} from './plan-operations.mjs';
import {copyWorkspace,keepWorkspace,normalizeWorkspace,shareWorkspace} from './history-sharing.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {reviewWorkspaceReplacement} from './workspace-write-rules.mjs';
import {needsMethodMax,setMethodMaxes} from './method-maxes.mjs';
import {describeBuilderConstructionFailure,normalizeBuilderChoices,editBuilderTopology,BUILDER_PERCENTAGE_OPTIONS,BUILDER_SPLITS,BUILDER_PHASES,BUILDER_EQUIPMENT,
    DEFAULT_BUILDER_EQUIPMENT,BUILDER_MUSCLES,BUILDER_OPERATIONS,BUILDER_EXPERIENCE,BUILDER_VOLUME_APPROACHES,BUILDER_STRENGTH_STYLES,
    BUILDER_PRIORITY_LEVELS,BUILDER_MINUTES,BUILDER_BARBELL_CAP,BUILDER_PHASE_COUNT} from './browser-builder-choices.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {barbellLimitText,barbellLimitOptionText} from './barbell-limit-note.mjs';
import {resolveLoadingMode} from '../modules/next-engine/loading.js';
import {planWeeks,readPlanWeeks} from './plan-weeks.mjs';
import {programDetailView,doneByWeek} from './program-detail-view.mjs';
import {coachView,draftView} from './coach-view.mjs';
import {strengthView,readStrengthSelected} from './strength-view.mjs';
import {youStats} from './you-stats-view.mjs';
import {reviewWarmupPreset} from './warmup-policy.mjs';
import {readSessionPreview} from './session-preview.mjs';
import {liftInfoScope,readLiftInfoSources,liftInfoFromSources} from './lift-info-view.mjs';
import {readRecap} from './recap-view.mjs';
import {setRecords} from './set-record.mjs';
import {readWeeklyVolume} from './weekly-volume.mjs';
import {methodTip} from './logger-tip.mjs';
import {nextLiftBar} from './next-lift.mjs';
import {progressionSheetModel,methodRequest,previewRows} from './progression-view.mjs';
import {resolveLoadInventory} from './load-inventory.mjs';
import {scheduleView,scheduleRequest} from './schedule-view.mjs';
import {feelCard,feelCheckIn,feelOf} from './feel-view.mjs';
import {loggerPrefill} from './logger-prefill.mjs';
import {workoutAdviceView} from './workout-advice-view.mjs';
import {loggerClockValues} from './logger-clock-view.mjs';
import {INJURY_REGIONS,defaultInjuryImpact} from './injury-journal.mjs';
import {noteLastsOf} from './lift-notes-view.mjs';
import {createEditorDraft} from './editor-draft.mjs';
import {setMuscleSets} from './editor-muscle-sets.mjs';
import {muscleWithSets} from './editor-muscles.mjs';
import {shownSession} from './week-muscles.mjs';
import {screenOwnLiftCatalog} from './own-lifts.mjs';
import {trainingTerms} from './training-terms.mjs';
import {backupList,copyDue} from './auto-backup-plan.mjs';
import {todaySwapOptions,swapTodayLift} from './today-swap-host.mjs';
import {readMuscleMap} from './muscle-map-view.mjs';
import {methodKey,todayModel,sessionTitle,exerciseName,doseText,liftDetail} from './today-view.mjs';

export const SHARED_HOST_VERSION=1;
const fail=code=>{throw Object.assign(new Error(code),{code});};

// Today for a native host: the web Today model (rewrite-engine/today-view.mjs) plus
// the plan facts a native screen lays out itself — where the program stands
// and the sessions of the current week. Plain values only.
export function todayView(screen,readiness=null){
    const model=todayModel(screen,readiness);
    const v=screen?.view,plan=v?.plan,next=v?.nextSession;
    if(!plan||screen?.status!=='training_screen_ready')return {model,workspaceRevision:screen?.workspaceRevision??null,program:null,days:[]};
    const entries=plan.calendar?.entries??[];
    const issued=v.activeWorkout?.issuance;
    const weekId=next?.weekId??issued?.weekId??[...plan.weeks].reverse().find(w=>w.status==='completed')?.id??plan.weeks[0]?.id;
    const wi=Math.max(0,plan.weeks.findIndex(w=>w.id===weekId)),week=plan.weeks[wi];
    const nextDay=next?.weekId===week?.id?next.session?.dayId:null;
    const days=(week?.sessions??[]).map(s=>{
        s=shownSession(plan,week,s,screenOwnLiftCatalog(screen),v.doneLifts);
        const e=entries.find(x=>x.weekId===week.id&&x.dayId===s.dayId);
        const secs=week.audit?.days?.find(d=>d.dayId===s.dayId)?.seconds;
        return {dayId:s.dayId,title:sessionTitle(s),lifts:s.exercises.length,sets:s.exercises.reduce((n,x)=>n+x.sets,0),
            minutes:Number.isFinite(secs)?Math.ceil(secs/60):savedHandMinutes(plan,s),done:e?.status==='completed',next:s.dayId===nextDay,
            date:e?.completedOn??e?.date??null,
            preview:s.exercises.slice(0,4).map(x=>({name:exerciseName(screen,x.exerciseId),dose:liftDetail(x)}))};
    });
    const name=screen.library?.find(p=>p.id===screen.selectedPlanId)?.name??plan.preferences?.name??'Program';
    const active=v.activeWorkout?(v.activeWorkout.rows??[]).filter(r=>r.kind==='working'):null;
    return {model,workspaceRevision:screen.workspaceRevision,days,
        program:{planId:screen.selectedPlanId,name,split:plan.preferences?.split??null,mode:v.mode?.mode??null,
            week:wi+1,weeks:plan.weeks.length,canStart:!!v.canStart,
            logged:active?active.filter(r=>r.status==='performed').length:0,total:active?active.length:week?.sessions?.find(s=>s.dayId===nextDay)?.exercises.reduce((n,x)=>n+x.sets,0)??0}};
}
const EMPTY={revision:0,plans:[],history:[],activeWorkout:null};
const valid=w=>w&&Number.isSafeInteger(w.revision)&&w.revision>=0&&
    Array.isArray(w.plans)&&w.plans.length<=1000&&
    w.legacyPercentageShadow!==true&&w.activeWorkout?.issuance?.legacyPercentageShadow!==true;

async function checkActive(w){
    if(!w.activeWorkout)return;
    const replay=restoreWorkout(w.activeWorkout);
    if(replay.status!=='session_ready'||replay.state.status!=='active'||
        JSON.stringify(replay.state)!==JSON.stringify(w.activeWorkout))fail('WORKSPACE_ACTIVE_REPLAY_CONFLICT');
}
// Same envelope as the web store: {schemaVersion:1, workspace, fingerprint}.
export async function encodeWorkspace(w){
    if(!valid(w))fail('INVALID_WORKSPACE_REPLACEMENT');
    const {workspace,text}=normalizeWorkspace(w,canonical,()=>fail('WORKSPACE_SERIALIZATION_CONFLICT')),digest=await fingerprint(workspace);
    await checkActive(workspace);
    return {raw:'{"schemaVersion":1,"workspace":'+text+',"fingerprint":"'+digest+'"}',workspace:shareWorkspace(workspace,digest),fingerprint:digest};
}
export async function decodeWorkspace(raw){
    let envelope;
    try{envelope=JSON.parse(raw);}catch{fail('WORKSPACE_ENVELOPE_INVALID');}
    const w=envelope?.workspace;
    if(envelope?.schemaVersion!==1||!valid(w)||await fingerprint(w)!==envelope.fingerprint)fail('WORKSPACE_INTEGRITY_CONFLICT');
    await checkActive(w);
    return {raw,workspace:shareWorkspace(w,envelope.fingerprint),fingerprint:envelope.fingerprint};
}

// In-memory store with the web store's compare-and-swap contract. onCommit
// receives each committed envelope; the host persists it.
export async function createMemoryWorkspaceStore(raw,onCommit){
    let current=raw===null||raw===undefined?null:await decodeWorkspace(raw);
    const swap=async(expected,next,restoring)=>{
        expected=structuredClone(expected);next=keepWorkspace(next);
        if(!Number.isSafeInteger(expected?.revision)||typeof expected?.fingerprint!=='string'||
            !Number.isSafeInteger(next?.revision)||(restoring?next.revision<=expected.revision:next.revision!==expected.revision+1))
            fail('INVALID_WORKSPACE_CAS');
        if(!current||current.workspace.revision!==expected.revision||current.fingerprint!==expected.fingerprint)return false;
        const base=current;
        if(restoring&&(current.workspace.activeWorkout||next.activeWorkout))fail('ACTIVE_WORKOUT_RESTORE_LOCK');
        if(!restoring)next=withRecordedEdits(current.workspace,next);
        await reviewWorkspaceReplacement(current.workspace,next,restoring);
        const replacement=await encodeWorkspace(next);
        if(current!==base)return false;
        current=replacement;onCommit(replacement.raw);
        return true;
    };
    return {
        async read(){if(!current)fail('WORKSPACE_NOT_INITIALIZED');return copyWorkspace(current.workspace);},
        // The saved workspace itself, frozen: for reading and for steps that copy it.
        async readSaved(){if(!current)fail('WORKSPACE_NOT_INITIALIZED');return current.workspace;},
        async initializeEmpty({accepted}={}){
            if(accepted!==true)fail('EXPLICIT_WORKSPACE_INITIALIZATION_REQUIRED');
            if(current)return false;
            current=await encodeWorkspace(EMPTY);onCommit(current.raw);return true;
        },
        compareAndSwap:(expected,next)=>swap(expected,next,false),
        compareAndSwapRestore:(expected,next)=>swap(expected,next,true),
        // The saved envelope as text, and taking over another store's state when
        // that store began from exactly this one and every step it took went
        // through these same write rules (a rehearsed workout, adopted once).
        raw:()=>current?.raw??null,
        async builderStage(){
            const base=current.raw,store=await createMemoryWorkspaceStore(base,()=>{});
            return {store,commit:async()=>store.raw()!==base&&this.adopt(base,store)};
        },
        adopt(fromRaw,other){
            const to=other.raw();
            if(!current||current.raw!==fromRaw||typeof to!=='string')return false;
            return decodeWorkspace(to).then(next=>{if(current.raw!==fromRaw)return false;current=next;onCommit(next.raw);return true;});
        }
    };
}

// The host object. config: {today:'YYYY-MM-DD'} is optional and fixes the
// civil date (tests); otherwise the device clock decides. Ids come from the
// host's crypto-quality random source through newId().
// The host gym in the engine's registry form (rewrite-engine/gym-registry.mjs).
// Attachment ids the engine names (gym-registry.mjs ATTACHMENT_LABELS).
const HOST_ATTACHMENTS=['rope','straight_bar','ez_bar','v_bar','d_handle','single_handle','dual_rope','wrist_cuff','ankle_strap','lat_bar','neutral_grip'];
const hostAttachments=a=>{const k=[...new Set((Array.isArray(a)?a:[]).filter(x=>HOST_ATTACHMENTS.includes(x)))];return k.length?k:['none'];};
// The attachment a cable lift is usually done with, from its catalog id.
const exactCableAttachment={
    'dual-rope-pushdown':'dual_rope','cuff-cable-lat-raise':'wrist_cuff',
    'cable-reverse-crunch':'ankle_strap','cable-kickback':'ankle_strap',
    'cable-abduction':'ankle_strap','standing-cable-abduction':'ankle_strap','cable-adduction':'ankle_strap'
};
const optionalCableAttachment={
    overhead_cable_triceps:'dual_rope','face-pull':'dual_rope','straight-pulldown':'dual_rope','cable-pullover':'dual_rope',
    'single-cable-rear-fly':'wrist_cuff','cable-cross-body-extension':'wrist_cuff',
    'single-pushdown':'wrist_cuff','cable-tri-kickback':'wrist_cuff'
};
const USUAL=[[/tri-kickback|single|one-arm|cross-body/,'single_handle'],[/ez/,'ez_bar'],
    [/rope|face-pull|oh-cable-ext|overhead_cable|ohext|crunch|pull-through|cable_triceps|cable-rdl|rear-delt-row/,'rope'],
    [/v-bar|seated-row|close-cable-row|close-pulldown/,'v_bar'],[/neutral/,'neutral_grip'],
    [/straight/,'straight_bar'],[/pulldown|wide-cable-row|underhand-cable-row/,'lat_bar'],
    [/pushdown|cable_curl|cable-curl$|shrug|upright-row|wrist-curl|behind-back-curl/,'straight_bar'],
    [/kickback|abduction|adduction/,'ankle_strap'],[/bayesian|lateral|lat-raise|y-raise|front-raise|rear/,'single_handle']];
function usualAttachment(id){for(const [re,a] of USUAL)if(re.test(id))return a;return 'd_handle';}
// Attachments that do the same job for a lift. A station without the usual
// attachment or one of these is not offered for that lift (register I23):
// a rope-only station never becomes a kickback station.
const SAME_JOB={single_handle:['d_handle'],d_handle:['single_handle'],v_bar:['neutral_grip'],neutral_grip:['v_bar'],
    straight_bar:['ez_bar'],ez_bar:['straight_bar']};
function stationAttachment(attachments,want){
    if(attachments.length===1&&attachments[0]==='none')return 'none';
    return [want,...(SAME_JOB[want]??[])].find(a=>attachments.includes(a))??null;
}
export function hostGymDraft(g){
    const unit=g?.unit==='kg'?'kg':'lb',equipment=[...new Set((g?.equipment??[]).filter(k=>typeof k==='string'))];
    const pairs=p=>(Array.isArray(p)?p:[]).filter(x=>Number.isFinite(x?.weight)&&x.weight>0&&Number.isSafeInteger(x?.pairs)&&x.pairs>0)
        .map(x=>({weight:x.weight,pairs:x.pairs})).sort((a,b)=>b.weight-a.weight);
    const stocks=[];
    if(g?.barbell&&Number.isFinite(g.barbell.barWeight))stocks.push({id:'bar:barbell',label:'Barbell',inventory:{kind:'barbell',unit,barWeight:g.barbell.barWeight,platePairs:pairs(g.barbell.platePairs)}});
    if(g?.smith&&Number.isFinite(g.smith.barWeight))stocks.push({id:'bar:smith',label:'Smith machine',inventory:{kind:'smith',unit,barWeight:g.smith.barWeight,platePairs:pairs(g.smith.platePairs)}});
    const d=g?.dumbbells;
    if(d&&[d.minimum,d.maximum,d.increment].every(Number.isFinite)&&d.increment>0&&d.minimum<=d.maximum)
        stocks.push({id:'rack:dumbbell',label:'Dumbbells',inventory:{kind:'grid',unit,minimum:d.minimum,maximum:d.maximum,increment:d.increment}});
    // Cable stations and selectorized machines with a known stack get a stock;
    // without one the engine treats the lift as unconfigured and the lifter
    // logs what they lift, as before.
    const stations=(Array.isArray(g?.stations)?g.stations:[]).filter(t=>typeof t?.id==='string'&&/^[A-Za-z0-9_.-]{1,60}$/.test(t.id)&&
        ['cable','machine'].includes(t.kind)&&[t.minimum,t.maximum,t.increment].every(Number.isFinite)&&t.increment>0&&t.minimum<=t.maximum);
    for(const t of stations)stocks.push({id:'stack:'+t.id,label:String(t.label??t.id).slice(0,80),
        inventory:{kind:'grid',unit,minimum:t.minimum,maximum:t.maximum,increment:t.increment}});
    stocks.push({id:'bodyweight',label:'Bodyweight',inventory:{kind:'exact',unit,loads:[0]}});
    const ids=new Set(stocks.map(s=>s.id));
    const STOCK={barbell_total:'bar:barbell',smith_total:'bar:smith',dumbbell_per_hand:'rack:dumbbell',bodyweight:'bodyweight'};
    const have=new Set([...equipment,'bodyweight']);
    const movements=[];
    const cables=stations.filter(t=>t.kind==='cable');
    for(const e of EXERCISES){
        if(String(e.id).startsWith('custom:')||!Array.isArray(e.equipment)||!e.equipment.every(x=>have.has(x)))continue;
        const mode=resolveLoadingMode(e.id,equipment);
        // A cable lift on each cable station, with that station's attachments;
        // the lift's usual attachment is the default.
        if(mode==='cable_stack'){
            const exact=exactCableAttachment[e.id],want=exact??usualAttachment(e.id);
            if(exact&&equipment.includes(GEAR_MARK)&&!have.has('attachment:'+exact))continue;
            const variants=cables.map(t=>{const available=hostAttachments(t.attachments);
                const attachments=exact?available.filter(k=>k===exact):
                    available.filter(k=>!['dual_rope','wrist_cuff','ankle_strap'].includes(k));
                const fit=stationAttachment(attachments,want);
                const optional=optionalCableAttachment[e.id];
                if(fit&&optional&&available.includes(optional)&&(!equipment.includes(GEAR_MARK)||have.has('attachment:'+optional)))attachments.push(optional);
                return fit===null?null:{id:t.id,label:String(t.label??t.id).slice(0,80),stockId:'stack:'+t.id,active:true,attachments,defaultAttachmentId:fit};
            }).filter(Boolean);
            if(variants.length)movements.push({exerciseId:e.id,defaultId:variants[0].id,variants});
            continue;
        }
        // A machine lift only on the stations the host says it is done on.
        if(mode==='machine_stack'){
            const on=stations.filter(t=>t.kind==='machine'&&Array.isArray(t.exerciseIds)&&t.exerciseIds.includes(e.id));
            if(on.length)movements.push({exerciseId:e.id,defaultId:on[0].id,variants:on.map(t=>({id:t.id,label:String(t.label??t.id).slice(0,80),
                stockId:'stack:'+t.id,active:true,attachments:['none'],defaultAttachmentId:'none'}))});
            continue;
        }
        const stockId=STOCK[mode];
        if(!stockId||!ids.has(stockId))continue;
        movements.push({exerciseId:e.id,defaultId:'A',variants:[{id:'A',label:'Standard',stockId,active:true,attachments:['none'],defaultAttachmentId:'none'}]});
    }
    const id=typeof g?.id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,100}$/.test(g.id)?'host:'+g.id:'host:gym';
    return {id,label:String(g?.label??'Gym').trim().slice(0,80)||'Gym',active:true,equipment,stocks,movements};
}
async function hostCustomLifts(session){
    const s=await session.read(),d=await session.readProfileDashboard({workspaceRevision:s?.workspaceRevision});
    return d?.status==='profile_dashboard_ready'?d.profile.customExercises.filter(x=>!x.archived&&x.baseExerciseId):[];
}
async function registerHostGym(session,g){
    const customs=await hostCustomLifts(session);
    const s=await session.read();
    const dash=await session.readGymDashboard({workspaceRevision:s.workspaceRevision});
    if(dash?.status!=='gym_registry_ready')return {status:'gym_not_registered',reason:dash?.reason??'GYM_REGISTRY_UNAVAILABLE'};
    const reg=dash.registry,draft=withCustomMovements(hostGymDraft(g),customs),prior=reg.gyms.find(x=>x.id===draft.id);
    // Every machine and stock the gym already registered stays known, and the
    // lifter's own machines stay in use (lift-machines.mjs).
    const gym=keepMachines(draft,prior),gyms=[...reg.gyms.filter(x=>x.id!==gym.id),gym];
    if(prior&&JSON.stringify(prior)===JSON.stringify(gym)&&reg.defaultGymId===gym.id)return {status:'gym_registered',gymId:gym.id,unchanged:true,movements:gym.movements.length};
    const rv=await session.reviewGymChange({workspaceRevision:s.workspaceRevision,registryRevision:reg.revision,gyms,defaultGymId:gym.id});
    if(rv?.status!=='gym_registry_review')return {status:'gym_not_registered',reason:rv?.reason??'GYM_REVIEW_REFUSED',detail:rv?.detail??null};
    const a=await session.acceptGymChange({fingerprint:rv.approvalFingerprint,accepted:true});
    if(!['gym_registry_update_ready','gym_registry_already_applied'].includes(a?.status))return {status:'gym_not_registered',reason:a?.reason??'GYM_ACCEPT_REFUSED'};
    return {status:'gym_registered',gymId:gym.id,movements:gym.movements.length};
}
// Working sets per slot, and the warm-ups the engine issues before them (main
// strength lifts; load is null until the lift has a weight).
function plannedSets(rows){
    const by=new Map();
    for(const row of rows??[]){
        // Sets a shorter session leaves out are not part of it.
        if(!['working','warmup'].includes(row.kind)||!['pending','performed'].includes(row.status))continue;
        const t=row.target??row.issuedTarget??{},id=row.identity?.slotId;
        if(!by.has(id))by.set(id,{sets:[],warmups:[]});
        if(row.kind==='warmup'){by.get(id).warmups.push({load:Number.isFinite(t.load)?t.load:null,unit:t.unit??'lb',
            reps:t.reps??null,restSeconds:Number.isFinite(t.restSeconds)?t.restSeconds:null});continue;}
        by.get(id).sets.push({load:Number.isFinite(t.load)?t.load:null,unit:t.unit??'lb',
            reps:Array.isArray(t.reps)?t.reps[0]:t.reps??null,repsHigh:Array.isArray(t.reps)?t.reps[1]:t.reps??null,
            rir:Number.isFinite(t.rir)?t.rir:null,restSeconds:Number.isFinite(t.restSeconds)?t.restSeconds:null,done:row.status==='performed'});
    }
    return [...by].filter(([,x])=>x.sets.length).map(([slotId,x])=>({slotId,...x}));
}
// The lift's method and the logger's tip for it, as the web shows them.
function withTip(x,session,issuance=null){
    const p=session.exercises.find(e=>e.slotId===x.slotId)?.prescription,set=x.sets[0],method=methodKey(p);
    const range=Array.isArray(p?.reps)&&p.reps[0]!==p.reps[1]?p.reps:null;
    const held=issuance?.exercises?.find(e=>e.identity?.slotId===x.slotId)?.injuryAmplifierHold?.type??null;
    return {...x,method,tip:methodTip({method,range,target:{load:set.load,reps:set.reps,rir:set.rir},held})};
}
// One lift of the plan by its slot: the day and lift its next planned week holds.
function plannedLift(s,slotId){
    const plan=s?.view?.plan;
    for(const w of plan?.weeks??[])if(w.status==='planned')for(const d of w.sessions){
        const e=d.exercises.find(x=>x.slotId===slotId);if(e)return {plan,dayId:d.dayId,exerciseId:e.exerciseId};}
    return null;
}
// The percentage scheme with this key on that lift, or null to clear it.
function schemeRequest(at,key){
    const m=progressionSheetModel(at),to=m.schemes.find(x=>x.key===key);
    if(key?!to||to.why||to.active:!m.activeScheme)return null;
    return {kind:'edit_program_scheme',schemeEdit:{dayId:at.dayId,exerciseId:at.exerciseId,percentage:to?.spec??null},span:to?.span??''};
}
// The weight a scheme's percentages are taken from, for each block it runs in.
// Null when set, otherwise why not.
async function startScheme(session,slotId,load){
    const done=new Set();let last='NO_SCHEME_START';
    for(;;){
        const s=await session.read(),o=await session.readInitialPercentageOptions({workspaceRevision:s.workspaceRevision});
        const scope=(o?.scopes??[]).find(x=>x.slotId===slotId&&!done.has(x.id)),b=scope?.bindings?.[0];
        if(!scope)return done.size?null:o?.reason??last;
        if(!b||b.requiresStockConfirmation)return 'EXACT_PERCENTAGE_STOCK_REQUIRED';
        const r=await session.reviewInitialPercentageBasis({workspaceRevision:s.workspaceRevision,scopeId:scope.id,gymId:b.gymId,
            equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,load});
        if(r?.status!=='operation_review')return r?.reason??'REFUSED';
        const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
        if(a?.status!=='transaction_committed')return a?.reason??a?.status??'REFUSED';
        done.add(scope.id);
    }
}
async function selectPlan(session,planId){
    const s=await session.read();
    if(s?.selectedPlanId===planId)return {status:'plan_selected',planId};
    if(!(s?.library??[]).some(p=>p.id===planId))return {status:'plan_not_selected',reason:'PLAN_NOT_IN_LIBRARY'};
    const r=await session.select(planId);
    const after=await session.read();
    return after?.selectedPlanId===planId?{status:'plan_selected',planId}:{status:'plan_not_selected',reason:r?.reason??r?.status??'SELECTION_REFUSED'};
}
const LB_PER_KG=2.20462262185;
// drop: "slotId#n" keys of logged sets to leave out. With skipRefused a set
// the engine refuses (for example a first load the registered gym can't
// make) is skipped and listed in refused, so the rest still records.
// Each set keeps its issued position: a set's place in the host's list (1-based),
// or its own position. A skipped or unlogged set leaves its position empty, so
// the next logged set never slides into it (A1 done, A2 skipped, A3 done).
// Effort the host didn't record stays unknown, never a reported target.
// A load in the host's unit is recorded as entered when the unit matches.
// Makes one swap in the workout under way; its sets still to do become the new lift's.
// A lift swapped already goes on as the one that stands in for it now, so a
// second swap of the same planned lift is a swap of that one.
function standingSlot(w,slotId){
    for(let n=0;n<30;n++){
        const next=w?.liveAddedExercises?.find(e=>e.liveSubstitution?.sourceSlotId===slotId);
        if(!next)break;
        slotId=next.identity.slotId;
    }
    return slotId;
}
async function swapDuring(session,s,slotId,{exerciseId,sets}){
    const sourceSlotId=standingSlot(liveView(s).activeWorkout,slotId);
    const at={workspaceRevision:s.workspaceRevision,workoutRevision:liveView(s).activeWorkout.revision};
    const o=await session.readLiveSubstitutionOptions({...at,sourceSlotId});
    const loads=[...new Set(sets.map(x=>x.load))].filter(x=>x>0).sort((a,b)=>a-b);
    const option=(await usedMachineFirst(session,o?.options)).find(x=>x.exerciseId===exerciseId&&(x.requiresManualInventory?loads.length&&x.unit==='lb':x.loads.includes(sets[0].load)));
    if(!option)return {reason:o?.status==='live_substitution_options_ready'?'SWAP_NOT_OFFERED':o?.reason??'SWAP_REFUSED'};
    const choice={sourceSlotId,exerciseId,gymId:option.gymId,equipmentInstanceId:option.equipmentInstanceId,attachmentId:option.attachmentId,unit:option.unit,load:sets[0].load,
        ...(option.requiresManualInventory?{manualInventory:{kind:'exact',unit:option.unit,loads}}:{})};
    const review=await session.reviewLiveSubstitution({...at,choice});
    if(review?.status!=='live_substitution_review')return {reason:review?.reason??'SWAP_REFUSED'};
    const r=await session.acceptLiveSubstitution({workspaceRevision:s.workspaceRevision,review,accepted:true});
    return r?.status==='training_ready'?{slotId:review.identity.slotId}:{reason:r?.reason??'SWAP_REFUSED'};
}
// A lift added for today only (a catalog or custom lift), as the web logger
// adds one: the engine's addition options, its review, then the lifter's yes.
// When today's plan has no room for it (time, sets, phase, or a second lift of
// a movement), the lift is logged as extra work outside the plan: it was done.
async function addDuring(session,s,lift){
    const first=await withClock(session,async()=>addOnce(session,await session.read(),lift,false));
    if(first.slotId||!/DOSE_OR_TIME|NOT_OFFERED|AUDITED_PRODUCTIVE|EXACT_LIVE_ADDITION_REQUIRED|CATALOG_OR_SCOPE/.test(first.reason??''))return first;
    return withClock(session,async()=>addOnce(session,await session.read(),lift,true));
}
async function addOnce(session,s,{exerciseId,sets},outsidePlan){
    const at={workspaceRevision:s.workspaceRevision,workoutRevision:liveView(s).activeWorkout.revision};
    const o=await session.readLiveAdditionOptions({...at,...(outsidePlan?{outsidePlan:true}:{})});
    const loads=[...new Set(sets.map(x=>x.load))].filter(x=>x>0).sort((a,b)=>a-b);
    const option=(await usedMachineFirst(session,o?.options)).find(x=>x.exerciseId===exerciseId&&(x.requiresManualInventory?loads.length&&x.unit==='lb':x.loads?.includes(sets[0].load)));
    if(!option)return {reason:o?.status==='live_addition_options_ready'?'ADDITION_NOT_OFFERED':o?.reason??'ADDITION_REFUSED'};
    const rir=Number.isSafeInteger(sets[0].rir)?sets[0].rir:option.rir??2;
    const choice={exerciseId,gymId:option.gymId,equipmentInstanceId:option.equipmentInstanceId,attachmentId:option.attachmentId,unit:option.unit,
        load:sets[0].load,sets:Math.min(sets.length,10),reps:sets[0].reps,rir,restSeconds:option.restSeconds??90,
        ...(option.requiresManualInventory?{manualInventory:{kind:'exact',unit:option.unit,loads}}:{})};
    const review=await session.reviewLiveExerciseAddition({...at,choice,...(outsidePlan?{outsidePlan:true}:{})});
    if(review?.status!=='live_exercise_addition_review')return {reason:review?.reason??'ADDITION_REFUSED'};
    const r=await session.acceptLiveExerciseAddition({workspaceRevision:s.workspaceRevision,review,accepted:true});
    return r?.status==='training_ready'?{slotId:review.identity.slotId}:{reason:r?.reason??'ADDITION_REFUSED'};
}
// The workout under way is a quick workout's (freestyleView) or the program's
// (view), as the engine itself reads it.
const liveView=s=>s?.freestyleView??s?.view;
// The injury journal and one reviewed change to it, accepted by the host's own
// call (the lifter's tap), as the web's Injuries screen does.
async function injuryDashboard(session){const s=await session.read();return session.readInjuryDashboard({workspaceRevision:s?.workspaceRevision});}
async function injuryChange(session,action,report,prior){
    const s=await session.read();
    const rv=await session.reviewInjuryChange({workspaceRevision:s.workspaceRevision,action,report,
        ...(prior?{injuryId:prior.injuryId,previousEventId:prior.latestEventId}:{})});
    if(rv?.status!=='injury_change_review')return {status:'injury_not_saved',reason:rv?.reason??rv?.status??'REFUSED'};
    const a=await session.acceptInjuryChange({fingerprint:rv.approvalFingerprint,accepted:true});
    if(!['injury_event_ready','injury_already_applied'].includes(a?.status))return {status:'injury_not_saved',reason:a?.reason??a?.status??'REFUSED'};
    return {status:'injury_saved',injuryId:rv.proposal?.request?.event?.injuryId??prior?.injuryId??null};
}
// An injury change to the workout under way; a clock that needs recovering is
// recovered once and the change reviewed again, as the web logger does.
async function injuryWorkoutChange(session,args){
    const once=async()=>{
        const s=await session.read(),rv=await session.reviewInjuryWorkoutChange({workspaceRevision:s.workspaceRevision,...args});
        if(rv?.status!=='injury_adjustment_review')return rv;
        return session.acceptInjuryWorkoutChange({fingerprint:rv.approvalFingerprint,accepted:true});
    };
    let r=await once();
    if(/CLOCK/.test(r?.reason??'')){
        const s=await session.read(),w=liveView(s)?.activeWorkout;
        const rec=w&&await session.recoverClock({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,choice:w.timer?'restart_remaining':'dismiss_countdown',accepted:true});
        if(rec?.status==='training_ready')r=await once();
    }
    if(!['injury_adjustment_ready','injury_adjustment_already_applied'].includes(r?.status))return {status:'workout_not_changed',reason:r?.reason??r?.status??'REFUSED'};
    return liveWithRest(session,await session.read());
}
// The workout under way as both loggers draw it: each lift's sets in the
// engine's order, with the engine's own target for every set (it moves as
// sets are logged), what was done, and the next set to do.
function liveWorkoutView(s){
    const v=liveView(s),w=v?.activeWorkout;
    if(s?.status!=='training_screen_ready'&&!s?.freestyleView)return {status:'workout_unavailable',reason:s?.reason??'TRAINING_SCREEN_UNAVAILABLE'};
    if(!w)return {status:'no_workout'};
    const lifts=[],by=new Map();
    for(const row of w.rows){
        const slotId=row.identity?.slotId,exerciseId=row.identity?.exerciseId;
        if(!by.has(slotId)){
            // The lift's own notes that show now (the web's pin).
            const pins=(v.pinnedNotes?.notes??[]).filter(n=>n.scope?.exerciseId===exerciseId);
            const lift={slotId,exerciseId,name:exerciseName(s,exerciseId),note:pins.map(n=>n.text).join(' · ')||null,sets:[]};
            // The slot a lift swapped in today stands in for.
            const from=w.liveAddedExercises?.find(e=>e.identity.slotId===slotId)?.liveSubstitution?.sourceSlotId;if(from)lift.swappedFrom=from;
            by.set(slotId,lift);lifts.push(lift);}
        const t=row.target??row.issuedTarget??{},a=row.actual;
        by.get(slotId).sets.push({rowId:row.id,kind:row.kind,position:row.position??null,status:row.status,
            target:{load:t.load??null,unit:t.unit??'lb',reps:t.reps??null,rir:t.rir??null,restSeconds:t.restSeconds??null},
            done:a?{load:a.load,unit:a.unit,reps:a.reps,rir:a.rir??null}:null,completedAt:row.completedAt??null,
            // What the logger fills in for a set to do (the web logger's own rule).
            ...(row.status==='pending'?{start:loggerPrefill(row,w.rows,v.previousActuals,(v.actualEntryStock?.bySlotId?.[slotId]?.loads??[]).map(x=>x/100),w.events)}:{})});
    }
    const next=w.rows.find(r=>r.status==='pending');
    const working=w.rows.filter(r=>r.kind==='working');
    return {status:'workout_ready',workoutId:w.workoutId,revision:w.revision,issuedAt:w.issuedAt??null,
        exercises:lifts,next:next?{rowId:next.id,slotId:next.identity?.slotId}:null,
        logged:working.filter(r=>r.status==='performed').length,total:working.length};
}
// The engine's review of Refresh, Restart or Duplicate for one plan, as the
// web asks for it: { review } ready to apply, or { result } to return as is.
async function reviewReconstructionOf(session,planId,operation,{reviewDose=false}={}){
    if(!['refresh','restart','duplicate'].includes(operation))return {result:{status:'plan_not_changed',reason:'INVALID_RECONSTRUCTION_OPERATION'}};
    const sel=await selectPlan(session,planId);
    if(sel.status!=='plan_selected')return {result:{status:'plan_not_changed',reason:sel.reason}};
    const s=await session.read();
    const ask=extra=>session.reviewReconstruction({workspaceRevision:s.workspaceRevision,operation,
        ...(operation==='refresh'?{}:{calendar:{mode:'flexible'}}),...extra});
    let r=await ask({}),scope=null;
    // Auto Coach renewals can't be replayed whole; the web restarts the
    // original round instead (keeping a saved next-block draft if any).
    if(operation==='restart'&&r?.reason==='SAVED_CONSTRUCTION_STALE'&&s.view?.plan?.continuous){
        const o=await ask({restartScope:'original_round'});scope='original_round';
        if(o?.status!=='operation_review'&&s.view?.plan?.futureBlockIntent){r=await ask({restartScope:'original_round_keep_draft'});scope='original_round_keep_draft';}
        else r=o;
    }
    // Where the rebuild would lower some sets, the review lists them and the
    // athlete approves them or not; nothing applies before that.
    if(reviewDose&&scope===null&&['DOSE_REDUCTION_REQUIRES_REVIEW','PROTECTED_PROGRAMMING_CHANGED'].includes(r?.reason)&&['refresh','restart'].includes(operation)){
        const d=await ask({allowDoseReduction:true});
        if(d?.status==='operation_review')r=d;
    }
    if(r?.status==='operation_unchanged')return {result:{status:'plan_unchanged',planId}};
    if(r?.status!=='operation_review')return {result:{status:'plan_not_changed',reason:r?.reason??r?.status??'RECONSTRUCTION_REFUSED'}};
    return {review:r,scope};
}
async function liftNoteChange(session,exerciseId,noteId,change){
    const s=await session.read(),at={workspaceRevision:s?.workspaceRevision,exerciseId};
    const old=noteId?(await session.readExerciseNotes(at))?.notes?.find(n=>n.id===noteId):null;
    if(!old&&(noteId||change.action==='delete'))return {status:'lift_note_not_saved',reason:'NOTE_NOT_FOUND'};
    const r=await session.saveExerciseNote({...at,...(old?{noteId:old.id,noteRevision:old.revision}:{}),...change});
    return r?.dashboard?.liftNotes??{status:'lift_note_not_saved',reason:r?.reason??r?.status??'REFUSED'};
}
// Live swap and addition options as both loggers list them.
const liveOptions=(s,options)=>options.map(x=>({exerciseId:x.exerciseId,name:exerciseName(s,x.exerciseId),unit:x.unit,
    loads:x.requiresManualInventory?[]:[...(x.loads??[])],anyWeight:!!x.requiresManualInventory,
    ...(x.reps?{reps:x.reps}:{}),...(x.rir!=null?{rir:x.rir}:{}),...(x.outside?{outsidePlan:true}:{}),
    // A bodyweight lift outside the plan: zero added load, and the gear the gym doesn't list.
    ...(x.bodyweight?{bodyweight:true}:{}),...(x.gearMissing?{gearMissing:[...x.gearMissing]}:{}),
    ...(x.barbellLimit?{barbellLimit:{...x.barbellLimit},barbellLimitText:barbellLimitOptionText(x.barbellLimit)}:{})}));
// One logger event on the workout under way; a clock that needs recovering
// (the app was closed for a while) is recovered once and the event retried,
// as the web logger does.
async function liveEvent(session,type,extra={}){
    return withClock(session,async()=>{
        const s=await session.read(),w=liveView(s)?.activeWorkout;
        if(!w)return {status:'workout_not_changed',reason:'NO_ACTIVE_WORKOUT'};
        return session.event({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,type,...extra});
    });
}
// Any change to the workout under way. Reopened, the app's clock starts a new
// timebase, so the engine first asks for the workout's clock to be recovered:
// it is recovered once and the change tried again, reading the workout afresh.
// A refusal names the review itself or, passed on, the clock's own reason.
const CLOCK_REVIEW=new Set(['WORKOUT_CLOCK_REVIEW_REQUIRED','CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED','STALE_WORKOUT_CLOCK_ANCHOR']);
async function withClock(session,attempt){
    let r=await attempt();
    if(CLOCK_REVIEW.has(r?.reason)||CLOCK_REVIEW.has(r?.detail?.reason)){
        const s=await session.read(),w=liveView(s)?.activeWorkout;
        const rec=w&&await session.recoverClock({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,
            choice:w.timer?'restart_remaining':'dismiss_countdown',accepted:true});
        if(rec?.status==='training_ready')r=await attempt();
    }
    return r;
}
async function liveResult(session,r){
    if(r?.status!=='training_ready')return {status:'workout_not_changed',reason:r?.detail?.reason??r?.reason??r?.status??'EVENT_REFUSED'};
    return liveWithRest(session,await session.read());
}
// workout()'s view with the rest countdown and the workout's time, from the
// engine's clock as the web logger reads it (left and elapsed in seconds).
async function liveWithRest(session,s){
    const v=liveWorkoutView(s),w=liveView(s)?.activeWorkout;
    if(v.status!=='workout_ready')return v;
    const c=loggerClockValues(w,s.workspaceRevision,await session.reviewClock());
    return {...v,clock:{elapsedSeconds:Math.round(c.elapsedS),paused:c.paused,
        rest:w.timer?{leftSeconds:Math.max(0,Math.round(c.left)),over:c.over,progress:c.progress}:null}};
}
async function recordWorkout(session,exercises,{drop=new Set(),skipRefused=false,maximumMinutes=null,swapAtStart=true}={}){
    const queue=(e,tag='')=>(Array.isArray(e?.sets)?e.sets:[])
        .map((x,n)=>({...x,position:Number.isSafeInteger(x?.position)&&x.position>0?x.position:n+1,key:e?.slotId+tag+'#'+n}))
        .filter(x=>x.skipped!==true&&Number.isFinite(x?.load)&&x.load>=0&&Number.isSafeInteger(x?.reps)&&x.reps>0)
        .filter(x=>!drop.has(x.key));
    const list=Array.isArray(exercises)?exercises:[];
    const logged=new Map(list.filter(e=>!e?.swappedTo&&!e?.added).map(e=>[e?.slotId,queue(e)]));
    // Lifts added for today ({added:exerciseId, sets}): added once the workout runs.
    const additions=list.filter(e=>typeof e?.added==='string').map(e=>({exerciseId:e.added,sets:queue({...e,slotId:'+'+e.added})})).filter(x=>x.sets.length);
    // Lifts done in place of a planned one: slot → the lift and its sets. Sets
    // logged on the planned lift before the swap stay that lift's own.
    // One slot can be swapped more than once: each takes the sets the last left.
    const swaps=new Map();
    for(const e of list.filter(e=>e?.swappedTo)){
        const x={exerciseId:e.swappedTo,sets:queue(e,'>'+e.swappedTo)};
        if(x.sets.length)swaps.set(e.slotId,[...(swaps.get(e.slotId)??[]),x]);
    }
    const later=(slotId,rest)=>{if(rest.length)swaps.set(slotId,rest);else swaps.delete(slotId);};
    const refused=[];
    // Nothing logged is not a workout: start nothing.
    if(!swaps.size&&!additions.length&&![...logged.values()].some(q=>q.length))return {status:'workout_not_recorded',reason:'NO_LOGGED_SETS'};
    let s=await session.read(),maxes=false;
    if(s?.status!=='training_screen_ready')return {status:'workout_not_recorded',reason:s?.reason??'TRAINING_SCREEN_UNAVAILABLE'};
    if(!s.view.activeWorkout){
        const ex=s.view.nextSession?.session?.exercises??[];
        if(!ex.length)return {status:'workout_not_recorded',reason:'NO_NEXT_SESSION'};
        // One swap from the start is the plan's own session substitution. The
        // engine takes only one that way; others are made during the workout.
        const [only]=swapAtStart&&swaps.size===1?swaps:[];
        let calibrations=[],limit=maximumMinutes,start,choice=only&&!logged.get(only[0])?.length?{slotId:only[0],exerciseId:only[1][0].exerciseId}:null;
        const firstLoad=slotId=>(choice?.slotId===slotId?swaps.get(slotId)[0].sets:logged.get(slotId))?.[0];
        for(let k=0;k<=ex.length+1;k++){
            start=await session.reviewStart({workspaceRevision:s.workspaceRevision,calibrations,maximumMinutes:limit,...(choice?{substitutionChoice:choice}:{})});
            const inner=start?.detail?.reviewed?.reason??start?.detail?.review?.reason;
            // A method's maxes come from each lift's first set (method-maxes.mjs).
            if(needsMethodMax(start)&&!maxes){
                maxes=true;
                const problem=await setMethodMaxes(session,Object.fromEntries([...logged].map(([id,q])=>[id,q[0]])));
                if(problem)return {status:'workout_not_recorded',reason:problem.reason,slotId:problem.slotId};
                s=await session.read();calibrations=[];k=-1;continue;
            }
            if(!(start?.reason==='LOAD_REVIEW_REQUIRED'&&inner==='CALIBRATION_REQUIRED')){
                if(!choice||start?.status==='workout_start_review')break;
                choice=null;calibrations=[];k=-1;continue; // not as a substitution; try it during the workout
            }
            const slotId=start.detail.slotId,first=firstLoad(slotId);
            // A shortened start wants a weight even for a lift it leaves out. The
            // whole workout doesn't, and what wasn't logged is skipped below.
            if(!first&&limit!==null){limit=null;calibrations=[];k=-1;continue;}
            if(!first||calibrations.some(c=>c.slotId===slotId))return {status:'workout_not_recorded',reason:'STARTING_LOAD_REQUIRED',slotId};
            const e=ex.find(x=>x.slotId===slotId);
            calibrations.push({slotId,load:first.load,...(e?.prescription?.strengthScheme?{kind:'initial_top_set'}:{})});
        }
        if(start?.status!=='workout_start_review')return {status:'workout_not_recorded',reason:start?.reason??'START_REFUSED'};
        const rd=start.request?.readiness;
        const st=await session.acceptStart({...(rd?.accepted===true?{readinessAccepted:true,readinessReview:rd.review}:{}),
            ...(choice?{sessionSubstitutionAccepted:true,sessionSubstitutionReview:start.request.sessionSubstitution.review}:{})});
        if(!['training_ready','training_screen_ready'].includes(st?.status))return {status:'workout_not_recorded',reason:st?.reason??'START_REFUSED'};
        if(choice){const [first,...rest]=swaps.get(choice.slotId);logged.set(choice.slotId,first.sets);later(choice.slotId,rest);}
    }
    for(const add of additions){
        const to=await addDuring(session,await session.read(),add);
        if(to.slotId)logged.set(to.slotId,add.sets.map((x,n)=>({...x,position:n+1})));
        else refused.push({key:null,slotId:null,exerciseId:add.exerciseId,sets:add.sets.length,reason:to.reason});
    }
    let completed=0,skipped=0,fresh=false;
    for(let guard=0;guard<500;guard++){
        // An accepted event has just read the screen again.
        s=fresh?session.lastRead():await session.read();fresh=false;
        const w=s.view.activeWorkout,row=w?.rows?.find(r=>r.status==='pending');
        if(!row)break;
        const slotId=row.identity?.slotId;
        if(swaps.has(slotId)&&row.kind==='working'&&!logged.get(slotId)?.length){
            const [swap,...rest]=swaps.get(slotId),to=await swapDuring(session,s,slotId,swap);
            swaps.delete(slotId);later(to.slotId??slotId,rest);
            if(to.slotId){logged.set(to.slotId,swap.sets.map((x,n)=>({...x,position:n+1})));continue;}
            refused.push({key:null,slotId,exerciseId:swap.exerciseId,sets:swap.sets.length,reason:to.reason});
            if(rest.length)continue;
        }
        const queue=row.kind==='working'?logged.get(slotId):null;
        const position=row.kind==='working'?w.rows.filter(r=>r.kind==='working'&&r.identity?.slotId===slotId).indexOf(row)+1:0;
        const at=queue?queue.findIndex(x=>x.position===position):-1,set=at>=0?queue.splice(at,1)[0]:null;
        const t=row.target??row.issuedTarget??{},unit=t.unit??'lb',from=['lb','kg'].includes(set?.unit)?set.unit:'lb';
        const load=!set?null:from===unit?set.load:unit==='kg'?Math.round(set.load/LB_PER_KG*4)/4:Math.round(set.load*LB_PER_KG*4)/4;
        const effort=set&&Number.isSafeInteger(set.rir)&&set.rir>=0&&set.rir<=10?{rir:set.rir,rirSource:'reported'}:{rir:null};
        const event=set?{type:'complete',rowId:row.id,actual:{load,unit,reps:set.reps,...effort}}:{type:'skip',rowId:row.id};
        let r=await session.event({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,...event});
        if(set&&r?.status!=='training_ready'&&skipRefused){
            refused.push({key:set.key,slotId:row.identity?.slotId,load:set.load,reps:set.reps,reason:r?.reason??'EVENT_REFUSED'});
            r=await session.event({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,type:'skip',rowId:row.id});
            if(r?.status==='training_ready'){skipped++;continue;}
        }
        if(r?.status!=='training_ready')return {status:'workout_not_recorded',reason:r?.reason??'EVENT_REFUSED',rowId:row.id,completed,skipped,refused,active:true};
        if(set)completed++;else skipped++;
        fresh=true;
    }
    s=await session.read();
    const fin=await session.event({workspaceRevision:s.workspaceRevision,workoutRevision:s.view.activeWorkout.revision,type:'finish'});
    if(fin?.status!=='training_ready')return {status:'workout_not_recorded',reason:fin?.reason??'FINISH_REFUSED',completed,skipped,refused,active:true};
    return {status:'workout_recorded',completed,skipped,refused};
}

export async function createSharedEngine({raw=null,today,newId,now=()=>Date.now()}={}){
    if(typeof newId!=='function')fail('SHARED_HOST_ID_SOURCE_REQUIRED');
    let saved=null,current=raw??null;
    const store=await createMemoryWorkspaceStore(raw,r=>{saved=r;current=r;});
    if(raw===null||raw===undefined)await store.initializeEmpty({accepted:true});
    // A new empty workspace is saved by the host like any other commit.
    const created=saved;
    const topologyConsent=new Map();
    const profileNow=async()=>{
        const s=await session.read(),d=await session.readProfileDashboard({workspaceRevision:s?.workspaceRevision});
        return d?.status==='profile_dashboard_ready'?d.profile:null;
    };
    // One reviewed profile change, accepted by the host's own call. Returns
    // null when saved (or, with detail, the saved custom lift), else the reason.
    const profileChange=async(type,value,previousEventId,detail=false)=>{
        const s=await session.read(),r=await session.reviewProfileChange({workspaceRevision:s.workspaceRevision,type,value,previousEventId});
        if(!r?.approvalFingerprint)return detail?{reason:r?.reason??r?.status??'REFUSED'}:r?.reason??r?.status??'REFUSED';
        const a=await session.acceptProfileChange({fingerprint:r.approvalFingerprint,accepted:true});
        if(!['profile_event_ready','profile_already_applied'].includes(a?.status))return detail?{reason:a?.reason??a?.status??'REFUSED'}:a?.reason??a?.status??'REFUSED';
        return detail?r.proposal.after.customExercise:null;
    };
    const civil=()=>{const d=new Date(now());return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
    const timebaseId='shared-'+newId();
    const controllerOn=createBrowserTrainingController;
    const sessionOn=st=>createTrainingScreenSession(controllerOn(st),{
        today:today?()=>today:civil,
        clock:()=>({wallMs:now(),timebaseId,elapsedMs:now()}),newId});
    const session=sessionOn(store);
    // One schedule choice, reviewed and accepted in one call. operationId undoes
    // it (undoPlanChange) while nothing else has changed the plan.
    const changeSchedule=async choice=>{
        const s=await session.read(),calendar=scheduleRequest(s,choice);
        if(!calendar)return {status:'schedule_not_changed',reason:'SCHEDULE_CHOICE_REQUIRED'};
        const r=await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,kind:'calendar',calendar});
        if(r?.status!=='operation_review')return {status:'schedule_not_changed',reason:r?.detail?.reason??r?.reason??r?.status??'REFUSED'};
        const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
        if(a?.status!=='transaction_committed')return {status:'schedule_not_changed',reason:a?.reason??a?.status??'REFUSED'};
        const after=await session.read(),undo=await session.readPlanUndo({workspaceRevision:after.workspaceRevision});
        return {status:'schedule_changed',operationId:undo?.status==='plan_undo_available'?undo.operationId:null};
    };
    const reviewsOf=plan=>plan?{nextSet:plan.preferences?.liveAdjustmentEnabled===true,lighter:plan.preferences?.lighterLoadsEnabled===true,
        rest:plan.preferences?.adaptiveRestEnabled===true}:null;
    // One Coach setting, reviewed and accepted in one call: the host's control
    // is the lifter's acceptance.
    const coachSetting=async(s,args)=>{
        const review=await session.reviewPlanSettings({workspaceRevision:s?.workspaceRevision,...args});
        if(review?.status!=='operation_review')return {ok:false,reason:review?.reason??review?.status??'REFUSED'};
        const a=await session.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
        return a?.status==='transaction_committed'?{ok:true,review}:{ok:false,reason:a?.reason??a?.status??'REFUSED'};
    };
    // The builder's choices as a reviewed plan: checked in full, not yet saved.
    const reviewChoices=async(choices,sess=session)=>{
        choices=withoutSwaps(choices);
        // The split's own defaults first, as the web builder applies them
        // (for example PHAT's power-day lifts). Authored lifts are kept.
        // Next-set coaching is on unless the choices turn it off, as in the
        // web builder; lighter weights under double progression stay off.
        const {mainLifts,...raw}=choices??{};
        const given=raw&&typeof raw==='object'&&raw.liveAdjustmentEnabled===undefined?{...raw,liveAdjustmentEnabled:true}:raw;
        const seeded=typeof given.split==='string'?
            editBuilderTopology({...given,split:null,anchors:Array.isArray(given.anchors)?given.anchors:[]},given.split,given.count):null;
        const q=seeded?.split?seeded:given;
        // A strength or powerbuilding goal without lifts of its own gets the
        // default main lifts (mainLifts names the goal).
        if(mainLifts&&seeded?.split&&!q.anchors.length&&Array.isArray(q.equipment)){
            const gear=new Set(q.equipment),out=new Set(q.excludedExerciseIds??[]);
            q.anchors=defaultMainLifts({...q,mainLifts},EXERCISES,ex=>catalogExerciseEligible(ex,gear,q.allowBodyweight!==false,out));
        }
        // Lifts the lifter banned stay out, except main lifts they named.
        const bans=bannedIds(await profileNow());
        if(bans.length&&Array.isArray(q.excludedExerciseIds))q.excludedExerciseIds=withBans(q.excludedExerciseIds,bans,(q.anchors??[]).map(a=>a.exerciseId));
        const n=normalizeBuilderChoices(q);
        if(n?.status!=='builder_ready')return n;
        const s=await sess.read();
        const r=await sess.reviewCreatePlan({workspaceRevision:s.workspaceRevision,operation:q.operation,
            preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar});
        return r?.status==='operation_review'?{...r,screen:s}:r;
    };
    // A builder draft as a reviewed plan, exactly as the web builder reviews it:
    // the same request, the same checks of the reviewed program (equipment,
    // time cap) and the same words when it can't. Not yet saved.
    const reviewOf=(r,week)=>{if(r?.status!=='operation_review')return r;
        const share=r.proposal.transition?.coverageSharePermille;
        return cycleReview(r.proposal.plan,EXERCISES,{week,constrained:r.proposal.transition?.constrainedSessionReview??(share?{coverageSharePermille:share}:null),
            dropped:r.proposal.transition?.droppedSecondLifts??null});};
    const flexibleEligible=({state:s,adv:a,recoverySchedule})=>!recoverySchedule&&s?.kind===0&&s.exp===2&&
        s.split==='ppl'&&s.days===3&&s.mus?.biceps===1&&a?.volumeApproach==='high_volume'&&a.allowSupersets===false;
    const curlInterval=observed=>Math.max(48,Math.ceil(observed?.rows?.find(
        row=>row.target==='direct.biceps')?.frequency?.trialGapHours??0));
    const reviewDraft=async (draft,opts={})=>{
        // A second argument is a scratch session (swap options while creating)
        // or the flexible-calendar review options.
        const sess=typeof opts?.reviewCreatePlan==='function'?opts:(opts?.session??session);
        // let: a third-curl-day review fills in its two-day review below.
        let {searchPriorityDates=false,twoDayReview=null,ordinaryReview=null}=sess===opts?{}:opts;
        draft=withoutSwaps(draft);
        // The saved programs' names: a suggested name is numbered past them, a typed one can't repeat one.
        if(draft&&typeof draft==='object'&&!Array.isArray(draft.takenNames))draft={...draft,takenNames:takenNames(await session.read())};
        // Lifts the lifter banned stay out, except main lifts the draft names.
        const bans=bannedIds(await profileNow());
        if(bans.length&&draft&&typeof draft==='object'){
            const first=reviewBuilderRequest(draft);
            if(first.status==='builder_request_ready'){
                const named=(first.choices.anchors??[]).map(a=>a.exerciseId),own=draft.adv?.excludedExerciseIds??[];
                draft={...draft,adv:{...(draft.adv??{}),excludedExerciseIds:withBans(own,bans,named)}};
            }
        }
        if(draft?.recoverySchedule&&(!draft.recoverySchedule.input||!draft.recoverySchedule.offsets))return {status:"calendar_review_held",reason:"INVALID_RECOVERY_CALENDAR"};
        const checked=reviewBuilderRequest(draft);
        if(checked.status!=='builder_request_ready')return checked;
        const q=checked.choices,n=checked.normalized,s=await sess.read();
        const timed=draft.recoverySchedule?.priorityTrial===true;
        const flex=draft.flexibleCurlRecovery;
        let baseline,flexOriginal;
        if(flex!==undefined){
            const hold={status:'calendar_review_held',reason:'FLEXIBLE_RECOVERY_REVIEW_REQUIRED'};
            if(!flexibleEligible(draft)||flex?.revision!==s.workspaceRevision||
                !Number.isInteger(flex.minimumHours)||flex.minimumHours<48||flex.minimumHours>168)return hold;
            const safe=await withRecovery({},async ({blocked,observed})=>{
                const workspace=await store.read();
                return !blocked.length&&flex.minimumHours>=curlInterval(observed)&&workspace.revision===flex.revision&&
                    recoveryClock(workspace,now()).status==='clock_ready';
            });
            if(safe!==true)return hold;
            if(flex.thirdCurlDay===true){
                if(flex.minimumHours*3>=168)return hold;
                twoDayReview??=await reviewDraft({...draft,flexibleCurlRecovery:{...flex,thirdCurlDay:false}},{session:sess});
                if(!twoDayReview.flexibleBaseline||twoDayReview.screen.workspaceRevision!==s.workspaceRevision)return hold;
                n.input.thirdCurlDay=true;
                flexOriginal=twoDayReview.flexibleBaseline;
            }else{
                if(flex.thirdCurlDay!==undefined&&flex.thirdCurlDay!==false)return hold;
                const ordinary=ordinaryReview??await reviewDraft({...draft,flexibleCurlRecovery:undefined},{session:sess});
                if(ordinary.status!=='operation_review'||ordinary.screen.workspaceRevision!==s.workspaceRevision||
                    ordinary.proposal.plan.calendar?.mode!=='flexible')return hold;
                flexOriginal=ordinary.proposal.plan;
            }
            n.input.timedPriority=true;
            n.input.flexibleCurlHours=flex.minimumHours;
        }
        if(timed){
            baseline=await reviewDraft({...draft,recoverySchedule:undefined},{session:sess});
            if(baseline.status!=='operation_review'||baseline.screen.workspaceRevision!==s.workspaceRevision)
                return {status:'calendar_review_held',reason:'PRIORITY_BASELINE_REQUIRED'};
            n.input.timedPriority=true;
            if(draft.recoverySchedule.chestTrial===true)n.input.chestTrial=true;
            if(draft.recoverySchedule.pairedCurlTrial===true){
                if(q.automaticPairing!=='superset'||!q.allowSupersets||draft.recoverySchedule.thirdCurlDay)
                    return {status:'calendar_review_held',reason:'SUPERSETS_NOT_AUTHORIZED'};
                n.input.pairedCurlTrial=true;
            }
            if(draft.recoverySchedule.thirdCurlDay===true)n.input.thirdCurlDay=true;
        }
        const r=await sess.reviewCreatePlan({workspaceRevision:s.workspaceRevision,operation:n.operation??q.operation,
            preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar});
        if(r?.status!=='operation_review')return {...r,message:explainBuilderFailure(r,q.minutes)};
        const problem=builderProposalProblem(q,r);
        if(problem)return {status:'builder_request_refused',...problem};
        if(flex){
            const plan=r.proposal.plan;
            if(plan.calendar?.mode!=='flexible'||!plan.weeks.every(w=>w.evidence?.timedTransfer&&
                w.evidence.flexibleCurlHours===flex.minimumHours&&(!twoDayReview||w.evidence.thirdCurlDay))||
                !flexiblePrioritySafe(flexOriginal,plan,twoDayReview?.proposal.plan))
                return {status:'calendar_review_held',reason:'NO_SAFE_FLEXIBLE_TRANSFER'};
            const after=auditProgram(plan,EXERCISES);
            if(!twoDayReview&&after.violations.length)
                return {status:'calendar_review_held',reason:'FLEXIBLE_PROGRAM_AUDIT_FAILED'};
            if(twoDayReview){
                const preserves=source=>auditProgram(source,EXERCISES).weeks.every((week,i)=>Object.entries(week.muscles).every(([m,v])=>{
                    const next=after.weeks[i]?.muscles[m];
                    return next&&next.direct>=v.direct&&next.sets>=v.sets;
                }));
                if(after.violations.length||!preserves(flexOriginal)||!preserves(twoDayReview.proposal.plan))
                    return {status:'calendar_review_held',reason:'THIRD_EXPOSURE_VOLUME_LOSS'};
            }
            return {...r,screen:s,flexibleBaseline:flexOriginal};
        }
        if(draft.recoverySchedule){
            const {input,offsets,revision}=draft.recoverySchedule;
            const workspace=await store.read();
            if(workspace.revision!==revision||revision!==s.workspaceRevision)return {status:'calendar_review_held',reason:'WORKSPACE_CHANGED'};
            if(timed&&(!(input.byMuscle?.biceps>=48)||!r.proposal.plan.weeks.every(w=>w.evidence?.timedTransfer&&(!n.input.pairedCurlTrial||w.evidence.pairedCurlGain)&&(!n.input.thirdCurlDay||w.evidence.thirdCurlDay))))
                return {status:'calendar_review_held',reason:'PRIORITY_TRANSFER_UNAVAILABLE'};
            if(n.input?.chestTrial&&(!['chest','quads','glutes'].every(m=>input.byMuscle?.[m]>=48)||
                !r.proposal.plan.weeks.every(w=>w.evidence?.chestTransfer)))
                return {status:'calendar_review_held',reason:'CHEST_TRANSFER_UNAVAILABLE'};
            const inspect=timed?priorityInspection(baseline.proposal.plan,r.proposal.plan):null;
            if(timed&&!inspect)return {status:'calendar_review_held',reason:'WORKLOAD_LIMIT'};
            const fit=fitCalendar(r.proposal.plan,input,recoveryClock(workspace,now()),timed&&searchPriorityDates?null:offsets,inspect);
            if(fit.status!=='calendar_fit')return fit;
        }
        return {...r,screen:s};
    };
    // Swaps the lifter picks while creating a program (Haiden, Dec 27):
    // liftSwaps [{dayId,slotId,exerciseId}] on a draft or choices, against the
    // program those choices build. Each swap is made after the program is
    // built, in every block whose first week still to come holds that lift on
    // that day; one that no longer fits (the choices changed) is listed as not
    // kept, with why. A scratch copy of the workspace previews them; Create
    // makes them for real.

    // The program editor's draft (editor-draft.mjs): calls with draft:true go
    // to its copy while one is open.
    const editorDraft=createEditorDraft(session);
    // While a draft is open, the editor's own calls go to it unless draft:false;
    // draft:true without one open is refused, never saved.
    const useDraft=q=>q?.draft===true||q?.draft!==false&&editorDraft.open;
    const ed=q=>useDraft(q)&&editorDraft.open?editorDraft.session():session;
    const bare=q=>{if(!q||typeof q!=='object')return q;const {draft,...x}=q;return x;};
    const EDITS={swapProgramLift,moveProgramLift,setProgramTargets,resetProgramTargets,pairProgramLifts,unpairProgramLifts,appendProgramBlock,changeProgramLifts,setMuscleSets};
    const edit=(method,q,f=EDITS[method])=>useDraft(q)?editorDraft.apply(method,bare(q)):f(session,bare(q)??{});
    // Read-only reviews of the same choices at the same workspace revision are
    // the same program, so the preview and its cycle review build it once.
    // Creating a program always reviews afresh.
    const looked=new Map();
    const lookedAt=(review,tag)=>async x=>{
        const key=tag+JSON.stringify(withoutSwaps(x)),rev=(await session.read())?.workspaceRevision,hit=looked.get(key);
        if(hit&&hit.rev===rev)return hit.r;
        const r=await review(x);
        if(r?.status==='operation_review'){if(looked.size>=4)looked.delete(looked.keys().next().value);looked.set(key,{rev,r});}
        return r;
    };
    const lookDraft=lookedAt(x=>reviewDraft(x),'draft:'),lookChoices=lookedAt(x=>reviewChoices(x),'choices:');
    const profileNowOn=async on=>{const s=await on.read(),d=await on.readProfileDashboard({workspaceRevision:s?.workspaceRevision});return d?.status==='profile_dashboard_ready'?d.profile:null;};
    // The scratch copy is kept for the same choices at the same workspace
    // revision (Haiden, Dec 28: every swap rebuilt the whole cycle and replayed
    // each earlier swap). A swap added on top is made on the copy alone; any
    // other change builds it again. One at a time, so two calls never change
    // the copy together.
    let keptScratch=null,queue=Promise.resolve();
    const one=f=>{const run=queue.then(f,f);queue=run.catch(()=>{});return run;};
    const sameSwap=(a,b)=>a.dayId===b.dayId&&a.slotId===b.slotId&&a.exerciseId===b.exerciseId&&a.sourceExerciseId===b.sourceExerciseId;
    const scratchPlan=async(x,review)=>{
        const want=liftSwapsOf(x),key=(review===reviewDraft?'draft:':'choices:')+JSON.stringify(withoutSwaps(x)),rev=(await session.read())?.workspaceRevision;
        if(keptScratch&&keptScratch.key===key&&keptScratch.rev===rev&&keptScratch.swaps.length<=want.length&&keptScratch.swaps.every((q,i)=>sameSwap(q,want[i]))){
            const more=want.slice(keptScratch.swaps.length);
            if(more.length){keptScratch.results=[...keptScratch.results,...await applyLiftSwaps(keptScratch.sc,more)];keptScratch.swaps=want;}
            return {sc:keptScratch.sc,swaps:keptScratch.results};
        }
        keptScratch=null;
        const base=current,copy=await createMemoryWorkspaceStore(base,()=>{}),sc=sessionOn(copy),r=await review(withoutSwaps(x),sc);
        if(r?.status!=='operation_review')return {r};
        const a=await sc.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
        if(a?.status!=='transaction_committed')return {r:a};
        const results=await applyLiftSwaps(sc,want);
        keptScratch={key,rev,sc,base,copy,accepted:a,swaps:want,results};
        return {sc,swaps:results};
    };
    // The reviewed program with the swaps picked so far made in it, so the
    // cycle review shows the lifts the program will have (Dec 28).
    const withSwapsIn=(x,r,review)=>!liftSwapsOf(x).length||r?.status!=='operation_review'?r:one(async()=>{
        const {sc}=await scratchPlan(x,review),plan=sc?(await sc.read())?.view?.plan:null;
        return plan?{...r,proposal:{...r.proposal,plan}}:r;
    });
    const createWithSwaps=(x,review)=>one(async()=>{
        const {sc,swaps,r}=await scratchPlan(x,review);
        if(!sc)return r;
        if(swaps.some(q=>!q.kept))return {status:'plan_not_created',reason:'SWAP_REVIEW_REQUIRED',liftSwaps:swaps};
        const screen=await sc.read(),{base,copy,accepted}=keptScratch;
        const quality=programQuality(screen.view.plan);
        if(!await store.adopt(base,copy))return {status:'plan_not_created',reason:'WORKSPACE_CHANGED'};
        await selectPlan(session,screen.selectedPlanId);
        keptScratch=null;
        return {...accepted,screen:await session.read(),quality,liftSwaps:swaps};
    });
    const previewWithSwaps=(x,review)=>one(async()=>{
        const {sc,swaps,r}=await scratchPlan(x,review);
        if(!sc)return r;
        const sread=await sc.read();
        return {...planWeeks(sread,[],await ownLiftCatalogOf(sc,sread)),status:'plan_preview_ready',liftSwaps:swaps};
    });
    // What can take a lift's place in the program being created: the same
    // choices as the program editor's swap, banned lifts left out.
    const creationSwapOptions=(x,review,where={})=>one(async()=>{
        const {sc,r}=await scratchPlan(x,review);
        if(!sc)return {status:'swap_options_unavailable',reason:r?.reason??r?.status??'BUILD_REFUSED',options:[]};
        return creationSwapOptionsOn(sc,where,bannedIds(await profileNow()));
    });
    // Plain helpers the native screens need besides the session.
    const readAdaptive=async({feedback=[]}={})=>{
            const screen=await session.read(),check=(await profileNow())?.dailyCheckIns?.find(x=>x.date===(today??civil()));
            const workspace=await store.read();
            if(workspace.revision!==screen.workspaceRevision)return {status:'adaptive_review_stale'};
            return adaptiveWeek({workspace,planId:screen.view?.plan?.id,catalog:EXERCISES,asOf:now(),
                lowReadiness:feelOf(check)==='beat_up',feedback});
        };
    const withRecovery=async(request,run)=>{
        const {feedback=[],blocked=[]}=request??{};
        const hold=reason=>({status:'weekly_optimization_held',reason});
        if(!Array.isArray(blocked)||!Array.isArray(feedback))return hold('INVALID_RECOVERY_CONSTRAINT');
        const screen=await session.read();
        const check=(await profileNow())?.dailyCheckIns?.find(x=>x.date===(today??civil()));
        if(feelOf(check)==='beat_up')return hold('LOW_READINESS');
        const avoid=new Set(blocked);
        let observed;
        if(screen.view?.plan||feedback.length){
            const evidence=await readAdaptive({feedback});
            observed=evidence;
            if(evidence.status!=='adaptive_week_ready'&&(feedback.length||
                screen.view?.plan?.weeks?.some(w=>w.status==='completed')||evidence.status==='adaptive_review_stale'))
                return hold(evidence.reason??'RECOVERY_UNAVAILABLE');
            for(const row of evidence.rows??[])if(row.action!=='hold'||row.repeatedMiss||
                row.trend==='repeated_regression'||row.reason==='RECOVERY_LIMITED')avoid.add(row.target.slice(7));
            if(evidence.stale)return hold('STALE_HISTORY');
        }
        for(const f of feedback)if(f.recovery==='poor'||f.discomfort==='pain')avoid.add(f.target.slice(7));
        if([...avoid].some(m=>!Object.hasOwn(regions,m)&&!['lats','upper_back'].includes(m)))return hold('INVALID_RECOVERY_CONSTRAINT');
        let schedule=null;
        if(request?.availability!==undefined){
            if(request.draft?.recoverySchedule)return hold('REVIEW_ORIGINAL_DRAFT');
            const workspace=await store.read();
            if(workspace.revision!==screen.workspaceRevision)return hold('WORKSPACE_CHANGED');
            const clock=recoveryClock(workspace,now()),input=structuredClone(request.availability);
            if(clock.status!=='clock_ready')return hold(clock.reason);
            if(Object.keys(input?.byMuscle??{}).some(m=>!Object.hasOwn(regions,m)&&!['lats','upper_back'].includes(m)))
                return hold('INVALID_RECOVERY_MUSCLE');
            const spacingTrials=[];
            for(const row of observed?.rows??[]){
                const hours=row.frequency?.trialGapHours,muscle=row.target.slice(7);
                if(!input||!hours||hours>168||!Number.isFinite(input.minimumHours)||
                    input.byMuscle!==undefined&&(typeof input.byMuscle!=='object'||!input.byMuscle||Array.isArray(input.byMuscle)))continue;
                const prior=input.byMuscle?.[muscle]??input.minimumHours;
                if(!Number.isFinite(prior)||prior<=0||prior>=hours)continue;
                input.byMuscle={...input.byMuscle,[muscle]:hours};
                spacingTrials.push({muscle,prior,hours});
            }
            schedule=(plan,draft,inspect)=>{
                const trial=draft.recoverySchedule?.priorityTrial===true;
                const constraints=trial?draft.recoverySchedule.input:input;
                const calendar=fitCalendar(plan,constraints,clock,null,inspect);
                if(calendar.status!=='calendar_fit')return calendar;
                return {calendar:{...calendar,spacingTrials},draft:{...draft,
                    recoverySchedule:{input:constraints,offsets:calendar.offsets,revision:workspace.revision,...(trial?{priorityTrial:true,...(draft.recoverySchedule.chestTrial?{chestTrial:true}:{}),...(draft.recoverySchedule.pairedCurlTrial?{pairedCurlTrial:true}:{}),...(draft.recoverySchedule.thirdCurlDay?{thirdCurlDay:true}:{})}:{})}}};
            };
        }
        const result=await run({...request,blocked:[...avoid],schedule,observed});
        return (await session.read()).workspaceRevision===screen.workspaceRevision?result:hold('WORKSPACE_CHANGED');
    };
    // Per-engine summaries only. Never cache a plan, approval or workout.
    const dayPreviews=new Map();
    const dayCounts=[...new Set(Object.entries(BUILDER_SPLITS).filter(([id])=>id!=='custom')
        .flatMap(([,values])=>values))].sort((a,b)=>a-b);
    const dayPicker=async({draft,verifyDays,verifyLimit}={})=>{
        if(!draft?.state||draft.recoverySchedule||draft.flexibleCurlRecovery)return {status:'builder_draft_required'};
        if(verifyDays!==undefined&&!dayCounts.includes(verifyDays))return {status:'invalid_training_days'};
        if(verifyLimit!==undefined&&(verifyDays===undefined||!Number.isSafeInteger(verifyLimit)||verifyLimit<1))
            return {status:'invalid_verification_limit'};
        const screen=await session.read(),revision=screen.workspaceRevision,date=today??civil();
        const seed={...draft,state:{...draft.state,days:undefined,split:undefined}};
        const key=JSON.stringify([revision,date,seed]);
        let preview=dayPreviews.get(key);
        if(!preview){
            preview=dayCounts.map(days=>{
                const state={...seed.state,days},available=[],excluded=[];
                for(const split of builderSplitChoices({...seed,state})){
                    const checked=reviewBuilderRequest({...seed,state:{...state,split:split.id}});
                    if(split.issue||checked.status!=='builder_request_ready'){
                        excluded.push({id:split.id,reason:split.issue||checked.reason,hint:split.issue||checked.message});
                    }else{
                        const conflict=builderTimeConflict(checked,EXERCISES);
                        if(conflict)excluded.push({id:split.id,...conflict});
                        else available.push(split);
                    }
                }
                return {days,available,excluded,checks:new Map()};
            });
            if(dayPreviews.size>=4)dayPreviews.delete(dayPreviews.keys().next().value);
            dayPreviews.set(key,preview);
        }
        const priorities=Object.keys(seed.state.mus??{}).filter(m=>seed.state.mus[m]===1);
        const choices=[];
        for(const {days,available,excluded,checks} of preview){
            const candidates=available.map(s=>s.id);
            const row={days,candidates,candidateCount:candidates.length,unavailable:[...excluded]};
            choices.push(row);
            if(days!==verifyDays)continue;
            const verified=[],pending=[];
            let budget=verifyLimit??Infinity;
            for(const {id,name,score} of available){
                const option={...seed,state:{...seed.state,days,split:id}};
                const flexible=flexibleEligible(option);
                // A history-based spacing trial can change with elapsed time
                // even if the workspace revision has stayed the same.
                const context=flexible&&screen.view?.plan?await withRecovery({draft:option},q=>({
                    blocked:q.blocked,hours:curlInterval(q.observed)
                })):null;
                const stamp=JSON.stringify(context);
                let check=checks.get(id);
                if(!check||check.stamp!==stamp){
                    if(budget<=0){pending.push(id);continue;}
                    budget--;
                    if((await session.read()).workspaceRevision!==revision)return {status:'builder_review_stale'};
                    const result=await reviewDraft(option);
                    if(result.status!=='operation_review'){
                        const info=describeBuilderConstructionFailure(result);
                        const hint=info?.capacityClassification==='no_eligible_candidates'?
                            'Check gym equipment and excluded exercises.':info?.capacityClassification==='time_saturated_attempt'?
                            'Review the session cap or try a different split.':
                            result.message?.replace(' Your draft is saved.','')||'Review the split and workout rules.';
                        check={refused:{id,reason:result.reason??result.status,hint,
                            ...(info?{week:info.week,deficits:info.deficits,capacity:info.capacityClassification}:{})}};
                    }else{
                        const plan=result.proposal.plan;
                        const audit=auditProgram(plan,EXERCISES),issue=audit.violations[0];
                        if(!issue){
                            const credits=reviewPlanCredits(plan);
                            check={fit:{id,name,score,...splitFit(credits,priorities),quality:programQuality(plan,audit,credits)}};
                        }
                        else{
                            const proposal=flexible?await helpers.reviewWeeklyOptimization({draft:option},result):null;
                            check=proposal?.draft?.flexibleCurlRecovery?
                                {fit:{id,name,score,...proposal.splitFit,requiresRecoveryReview:true,recovery:proposal.recovery}}:
                                {refused:{id,reason:issue.rule,hint:splitAuditHint(issue),issue,...pressSwapConflict(plan,issue,EXERCISES)}};
                        }
                    }
                    checks.set(id,{...check,stamp});
                }
                if(check.fit)verified.push(check.fit);
                else row.unavailable.push(check.refused);
            }
            row.pending=pending;
            row.verified=rankVerifiedSplits(verified);
            row.checkedCount=candidates.length-pending.length;
            if(!pending.length){
                row.verifiedCount=verified.length;
                row.recommended=row.verified[0]?.id??null;
            }
        }
        if((await session.read()).workspaceRevision!==revision||(today??civil())!==date)return {status:'builder_review_stale'};
        return {status:'builder_day_choices_ready',choices,workspaceRevision:revision,mayAutoApply:false};
    };
    const helpers={
        normalizeBuilderChoices:a=>normalizeBuilderChoices(a),
        percentageOptions:()=>BUILDER_PERCENTAGE_OPTIONS,
        // The builder's choice space, from the same tables normalizeBuilderChoices
        // checks, so a native builder offers exactly what the engine accepts.
        builderOptions:()=>({
            splits:Object.entries(BUILDER_SPLITS).map(([id,counts])=>({id,counts:[...counts]})),
            phases:[...BUILDER_PHASES],equipment:[...BUILDER_EQUIPMENT],defaultEquipment:[...DEFAULT_BUILDER_EQUIPMENT],
            muscles:[...BUILDER_MUSCLES],priorityLevels:[...BUILDER_PRIORITY_LEVELS],operations:[...BUILDER_OPERATIONS],
            experience:[...BUILDER_EXPERIENCE],volumeApproaches:[...BUILDER_VOLUME_APPROACHES],strengthStyles:[...BUILDER_STRENGTH_STYLES],
            minutes:{...BUILDER_MINUTES},barbellCap:{...BUILDER_BARBELL_CAP},phaseCount:{...BUILDER_PHASE_COUNT},
            percentage:BUILDER_PERCENTAGE_OPTIONS}),
        // Names as screens show them (DISPLAY_NAMES); the data stays as saved plans hold it.
        // Muscles too: abs, obliques, serratus, brachialis, tibialis, lats and upper back by name.
        catalog:()=>EXERCISES.map(e=>({...e,name:DISPLAY_NAMES[e.id]??e.name,
            muscles:Object.fromEntries(exerciseMuscles(e).map(m=>[m.key,{role:m.role,credit:m.credit}]))})),
        // Alternate display directory. Preserve the raw catalog for existing callers.
        exerciseDirectory:async(options={})=>{
            const s=await session.read(),dash=await session.readGymDashboard({workspaceRevision:s?.workspaceRevision});
            const reg=dash?.status==='gym_registry_ready'?dash.registry:null;
            const gym=reg?.gyms.find(g=>g.id===(options.gymId??reg.defaultGymId));
            return exerciseDirectory({gear:gym?.equipment?.includes(GEAR_MARK)?gym.equipment:null,...options},gym);
        },
        // A gym item by item: the list to pick from with its starting points, and
        // what a picked list means to the builder (its coarse equipment, and the
        // lifts that gym can't do). Read-only; both apps use these rules.
        gymGear:()=>({groups:GEAR_GROUPS.map(([label,items])=>({label,items:items.map(([id,name])=>({id,label:name}))})),
            presets:Object.fromEntries(Object.entries(GEAR_PRESETS).map(([k,v])=>[k,[...v]]))}),
        fitGymGear:({gear=[]}={})=>{const known=ALL_GEAR.filter(k=>gear.includes(k));
            return {equipment:coarseEquipment(known),excludedExerciseIds:gearExclusions(known)};},
        version:()=>({host:SHARED_HOST_VERSION}),
        // Warm-up calculator for one lift at the default gym: a preset ramp to
        // load, rounded down to weights the gym can make. A load it can't make
        // becomes the next one below (the lightest, when none is). loads is
        // every weight to step through. Read-only.
        warmups:async({exerciseId,load=null,preset='standard',openWithBar=true}={})=>{
            const b=await controllerOn(store).reviewGymBinding({slotId:'warmup-calculator',exerciseId});
            if(b?.status!=='gym_binding_ready')return {status:'warmups_unavailable',reason:b?.reason??'WEIGHTS_NOT_SET_UP'};
            const inventory=b.binding.inventory,stock=resolveLoadInventory(inventory);
            const loads=stock.status==='inventory_ready'?stock.loads.filter(n=>n>0).map(n=>n/100):[];
            if(!loads.length)return {status:'warmups_unavailable',reason:stock.reason??'NO_ADDED_WEIGHT'};
            const bar=loads.includes(inventory.barWeight)?inventory.barWeight:null;
            const base={status:'warmups_ready',unit:stock.unit,bar,loads,working:null,sets:[]};
            if(!(load>0))return base;
            const working=loads.findLast(n=>n<=load)??loads[0];
            const r=reviewWarmupPreset({preset,target:working,inventory,emptyBar:openWithBar?bar:null});
            return r.status==='warmup_preset_ready'?{...base,working,sets:r.targets.map(({load,reps,restSeconds,percent,step})=>({load,reps,restSeconds,percent,step}))}:
                {status:'warmups_unavailable',reason:r.reason};
        },
        today:async()=>{
            const s=await session.read(),v=s?.view,next=v?.calendar?.next;
            // Readiness when the plan has it on, or for today after a low check-in.
            const readiness=s?.status==='training_screen_ready'&&!s.selectionLocked&&next?.id&&v.plan?
                await session.readTodayReadiness({workspaceRevision:s.workspaceRevision,planId:s.selectedPlanId,planRevision:v.planRevision,sessionId:next.id}):null;
            const c=(await profileNow())?.dailyCheckIns.find(x=>x.date===(today??civil()));
            return {...todayView(s,readiness),feel:feelCard(c??null)};
        },
        // Progress › History's Consistency squares: ten weeks of days, as the web shows them.
        consistency:async()=>{
            const s=await session.read(),from=now()-71*86400000,done=[];
            for(let offset=0,more=true;more;offset+=50){
                const page=await session.readHistory({workspaceRevision:s?.workspaceRevision,offset,limit:50});
                if(page?.status!=='training_history_ready')return {status:'consistency_unavailable',reason:page?.reason??'HISTORY_UNAVAILABLE'};
                done.push(...page.workouts.map(w=>w.finishedAt));
                more=page.hasMore===true&&page.workouts.length>0&&page.workouts.every(w=>w.finishedAt>=from);
            }
            return {status:'consistency_ready',model:consistencyModel(done,now())};
        },
        // The logger's set card for one lift, as the web draws it: the loaded bar
        // (the gym's plates, or a standard bar when none are registered), RIR 0-4
        // with the planned one as the goal, and the e1RM of the weight and reps typed.
        setCard:async({exerciseId,unit='lb',weight='',reps='',goalRir=null,pickedRir=null}={})=>{
            const s=await session.read(),dash=await session.readGymDashboard({workspaceRevision:s?.workspaceRevision});
            const reg=dash?.status==='gym_registry_ready'?dash.registry:null,gym=reg?.gyms.find(g=>g.id===reg.defaultGymId);
            const m=gym?.movements.find(x=>x.exerciseId===exerciseId),v=m?.variants.find(x=>x.id===m.defaultId)??m?.variants.find(x=>x.active);
            const stock=gym?.stocks.find(x=>x.id===v?.stockId)?.inventory,plates=['barbell','smith'].includes(stock?.kind)?stock:null;
            const base=exerciseId?.startsWith('custom:')?(await profileNow())?.customExercises.find(x=>x.exerciseId===exerciseId)?.baseExerciseId:exerciseId;
            const barbell=!!plates||!!EXERCISES.find(e=>e.id===base)?.flags?.barbell;
            const text=x=>x===null||x===undefined?'':String(x);
            return {status:'set_card_ready',barbell,bar:barbell?setCardBar(plates,unit,text(weight)):null,
                rir:setCardRir(goalRir,pickedRir),e1rm:setCardE1rm(text(weight),text(reps),unit)};
        },
        // The button at the bottom of a workout, as the web draws it (next-lift.mjs).
        nextLiftBar:async({lifts=[],current=0}={})=>({status:'next_lift_ready',...nextLiftBar(lifts,current)}),
        // The body with each muscle's sets this week, planned and done, and the
        // lifts behind them (muscle-map-view.mjs), as the web's Volume tab has it.
        muscleMap:async()=>{const screen=await session.read();return readMuscleMap(session,{workspaceRevision:screen?.workspaceRevision,screen,today:screen?.view?.calendar?.today??today??civil()});},
        // Every week of the selected program, with sets planned, done and per muscle.
        planWeeks:async()=>{const s=await session.read();return readPlanWeeks(session,s,s?.view?.plan?await ownLiftCatalogOf(session,s):undefined);},
        // The selected program's detail (Overview, Lifts, Muscles), as the web
        // Program detail screen shows it. lift: which main lift's weeks to show.
        programDetail:async({lift=0}={})=>{
            const s=await session.read(),planId=s?.view?.plan?.id,workouts=[];
            if(!planId)return programDetailView(s);
            for(let offset=0,more=true;more;offset+=50){
                const page=await session.readHistory({workspaceRevision:s.workspaceRevision,offset,limit:50,filter:{planId}});
                if(page?.reason==='HISTORY_PLAN_UNAVAILABLE')break;
                if(page?.status!=='training_history_ready')return {status:'program_detail_unavailable',reason:page?.reason??'HISTORY_UNAVAILABLE',planId};
                workouts.push(...page.workouts);more=page.hasMore===true&&page.workouts.length>0;
            }
            return programDetailView(s,{done:doneByWeek(workouts),lift,catalog:await ownLiftCatalogOf(session,s)});
        },
        // Strength levels, score and the three-lift total, from logged workouts.
        strength:async({unit='lb'}={})=>{
            const {workspaceRevision}=await session.read(),read=extra=>session.readStrengthDashboard({workspaceRevision,displayUnit:unit,...extra});
            const profile=(await session.readProfileDashboard({workspaceRevision}))?.profile;
            return strengthView(await readStrengthSelected(read),profile);
        },
        // The You screen's numbers: workouts, working sets, records, streaks,
        // the next milestone and the best estimated 1RM, as the web shows them.
        youStats:async({unit='lb'}={})=>{
            const {workspaceRevision}=await session.read();
            const str=await readStrengthSelected(extra=>session.readStrengthDashboard({workspaceRevision,displayUnit:unit,...extra}));
            const perf=await session.readPerformanceDashboard({workspaceRevision}),hist=await session.readHistory({workspaceRevision,limit:1});
            const finished=(hist?.status==='training_history_ready'?hist.workouts:[]).map(w=>w.finishedAt).filter(Number.isFinite);
            return youStats({achievements:str?.achievements,overview:perf?.overview,estimated:str?.estimated,lastFinishedAt:finished.length?Math.max(...finished):null});
        },
        // The lifter's own details as the host holds them: sex for the
        // benchmark, age (saved as an estimated birth date), experience and
        // bodyweight in pounds. Only what differs is saved; null leaves a value alone.
        syncProfile:async({reference=null,age=null,experience=null,bodyWeightLbs=null}={})=>{
            const change=async(type,value,previousEventId)=>{
                const s=await session.read(),r=await session.reviewProfileChange({workspaceRevision:s.workspaceRevision,type,value,previousEventId});
                if(!r?.approvalFingerprint)return r?.reason??r?.status??'REFUSED';
                const a=await session.acceptProfileChange({fingerprint:r.approvalFingerprint,accepted:true});
                return ['profile_event_ready','profile_already_applied'].includes(a?.status)?null:a?.reason??a?.status??'REFUSED';
            };
            const s=await session.read(),d=await session.readProfileDashboard({workspaceRevision:s?.workspaceRevision,displayUnit:'lb'}),p=d?.profile;
            if(d?.status!=='profile_dashboard_ready')return {status:'profile_not_synced',reason:d?.reason??'PROFILE_UNAVAILABLE'};
            const was=p.settings,next={...was};
            if(reference!==null)next.reference=reference;
            if(experience!==null)next.experience=experience;
            if(age!==null&&age!==p.age){next.birthDate=(Number(civil().slice(0,4))-age)+'-01-01';next.birthEstimated=true;}
            let saved=0;
            if(JSON.stringify(next)!==JSON.stringify(was)){
                const refused=await change('profile',next,p.profileEventId??null);if(refused)return {status:'profile_not_synced',reason:refused};saved++;
            }
            const mass=p.bodyWeight,lbs=mass?(mass.unit==='kg'?mass.value*LB_PER_KG:mass.value):null;
            if(bodyWeightLbs!==null&&(lbs===null||Math.abs(lbs-bodyWeightLbs)>=0.05)){
                const refused=await change('weigh_in',{measurementId:'host-'+newId(),observedAt:now()-1000,mass:{value:bodyWeightLbs,unit:'lb'}},null);
                if(refused)return {status:'profile_not_synced',reason:refused};saved++;
            }
            return {status:'profile_synced',saved};
        },
        // The lifter's own report for today: energy, sleep and soreness, 1 to 5.
        // A 1 or 2 turns on readiness advice for today; the plan never changes
        // unless the lifter accepts an option. Saving again corrects today's.
        // feel ('fresh', 'normal', 'beat_up') stands for the three scores, as Today asks it.
        checkIn:async({energy,sleep,soreness,note='',feel=null}={})=>{
            if(feel!==null){const v=feelCheckIn(feel,today??civil());if(!v)return {status:'checkin_not_saved',reason:'UNKNOWN_FEEL'};({energy,sleep,soreness}=v);}
            const p=await profileNow();if(!p)return {status:'checkin_not_saved',reason:'PROFILE_UNAVAILABLE'};
            const date=today??civil(),prior=p.dailyCheckIns.find(c=>c.date===date);
            const value={date,energy,sleep,soreness,note:typeof note==='string'?note.trim():note};
            const r=await profileChange('daily_checkin',value,prior?.eventId??null);
            if(r)return {status:'checkin_not_saved',reason:r};
            return {status:'checkin_saved',checkIn:{date,energy,sleep,soreness,note:value.note},
                readinessAdvice:[energy,sleep,soreness].some(n=>n<=2)};
        },
        todayCheckIn:async()=>{
            const p=await profileNow(),c=p?.dailyCheckIns.find(x=>x.date===(today??civil()));
            return {status:'checkin_read',checkIn:c?{date:c.date,energy:c.energy,sleep:c.sleep,soreness:c.soreness,note:c.note}:null};
        },
        // The lifter's focus note for the current program, in their words. It is
        // shown with the program and with its next-block drafts. '' clears it.
        setBlockFocus:async({note=''}={})=>{
            const s=await session.read(),planId=s?.selectedPlanId,p=await profileNow();
            if(!planId||!p)return {status:'block_focus_not_saved',reason:'PROGRAM_REQUIRED'};
            const text=typeof note==='string'?note.trim():note;
            if(text===(p.blockFocus.find(f=>f.planId===planId)?.note??''))return {status:'block_focus_saved',note:text,changed:false};
            const r=await profileChange('block_focus',{planId,note:text},p.blockFocusEventIds[planId]??null);
            return r?{status:'block_focus_not_saved',reason:r}:{status:'block_focus_saved',note:text,changed:true};
        },
        blockFocus:async()=>{
            const s=await session.read(),p=await profileNow();
            return {status:'block_focus_read',note:p?.blockFocus.find(f=>f.planId===s?.selectedPlanId)?.note??''};
        },
        // The lifts the lifter banned: one list for web and Android, kept in
        // the profile. New programs leave them out (a main lift the lifter
        // names stays theirs).
        bannedLifts:()=>bannedLiftsOf(session),
        // Ban or unban one lift; swap also swaps it out of the selected program.
        // A ban joins an open editor draft only when the editor asks (draft:true).
        banLift:q=>q?.draft===true?editorDraft.apply('banLift',bare(q)):banLiftOf(session,bare(q)??{}),
        // Every program with lifts still to come that are banned or that the
        // default gym can't do, by name, and a line saying so. Read-only.
        programLiftFlags:async()=>programLiftFlags(session,bannedIds(await profileNow())),
        // A personal lift based on a catalog lift, which it moves and loads like.
        // It can be made during a workout and then added to it with addOptions.
        createCustomLift:async({name,baseExerciseId,notes=''}={})=>{
            const r=await profileChange('custom_exercise',{name:typeof name==='string'?name.trim():name,baseExerciseId,notes,archived:false},null,true);
            if(r?.reason)return {status:'custom_lift_not_created',reason:r.reason};
            // Each host gym with the base lift gets the custom lift on the same setups.
            const s=await session.read(),dash=await session.readGymDashboard({workspaceRevision:s.workspaceRevision});
            let gyms=0;
            if(dash?.status==='gym_registry_ready'){
                const reg=dash.registry,next=reg.gyms.map(g=>g.id.startsWith('host:')?withCustomMovements(structuredClone(g),[r]):g);
                gyms=next.filter((g,i)=>g.movements.length!==reg.gyms[i].movements.length).length;
                if(gyms){
                    const rv=await session.reviewGymChange({workspaceRevision:s.workspaceRevision,registryRevision:reg.revision,gyms:next,defaultGymId:reg.defaultGymId});
                    const a=rv?.status==='gym_registry_review'?await session.acceptGymChange({fingerprint:rv.approvalFingerprint,accepted:true}):null;
                    if(!['gym_registry_update_ready','gym_registry_already_applied'].includes(a?.status))gyms=0;
                }
            }
            return {status:'custom_lift_created',exerciseId:r.exerciseId,name:r.name,gyms};
        },
        customLifts:async()=>{
            const p=await profileNow();
            return {status:'custom_lifts_read',lifts:(p?.customExercises??[]).filter(x=>!x.archived).map(x=>({exerciseId:x.exerciseId,name:x.name,baseExerciseId:x.baseExerciseId,notes:x.notes}))};
        },
        // Body measurements by site (waist, arm...), in cm, in or percent.
        measurements:async()=>{
            const s=await session.read(),d=await session.readProfileDashboard({workspaceRevision:s?.workspaceRevision});
            if(d?.status!=='profile_dashboard_ready')return {status:'measurements_unavailable',reason:d?.reason??'PROFILE_UNAVAILABLE'};
            return {status:'measurements_read',sites:d.measurements.map(m=>({site:m.site,unit:m.displayUnit,
                rows:m.rows.map(r=>({measurementId:r.measurementId,observedAt:r.observedAt,value:r.value})),
                change:m.summary?.change??null}))};
        },
        logMeasurement:async({site,value,unit,observedAt=null}={})=>{
            const r=await profileChange('body_measurement',{measurementId:'host-'+newId(),observedAt:observedAt??now()-1000,site,measurement:{value,unit}},null);
            return r?{status:'measurement_not_saved',reason:r}:{status:'measurement_saved'};
        },
        removeMeasurement:async({measurementId}={})=>{
            const p=await profileNow(),row=p?.bodyMeasurements.find(x=>x.measurementId===measurementId);
            if(!row)return {status:'measurement_not_removed',reason:'MEASUREMENT_NOT_FOUND'};
            const r=await profileChange('remove_body_measurement',{measurementId},row.eventId);
            return r?{status:'measurement_not_removed',reason:r}:{status:'measurement_removed'};
        },
        schedule:async()=>scheduleView(await session.read()),
        changeSchedule:async(choice={})=>changeSchedule(choice),
        // Fixed weekdays start a workout only on its own date. Training on
        // another day moves the next workout to today; if spacing refuses that,
        // the ones after it move too. Nothing changes when it can already start.
        trainToday:async()=>{
            const v=scheduleView(await session.read()),next=v.upcoming?.[0];
            if(v.status!=='schedule_ready'||!v.fixed||v.canStart||!next||next.date===v.today)return {status:'schedule_unchanged'};
            const one=await changeSchedule({action:'move',sessionId:next.id,date:v.today});
            const r=one.status==='schedule_changed'?one:await changeSchedule({action:'move',sessionId:next.id,date:v.today,rest:true});
            return {...r,title:next.title,from:next.date,rest:r!==one};
        },
        // Coach: the current block's evidence, permissions and decisions.
        coach:async()=>{
            const s=await session.read(),plan=s?.view?.plan;
            if(s?.status!=='training_screen_ready'||!plan)return coachView(s);
            const week=plan.weeks.find(w=>w.id===s.view.nextSession?.weekId)??plan.weeks.at(-1),workspaceRevision=s.workspaceRevision;
            const evidence=await session.readCoachBlockEvidence({workspaceRevision,planId:plan.id,planRevision:plan.revision,blockId:week?.blockId});
            const history=await session.readCoachingDecisionHistory({workspaceRevision,offset:0,limit:20});
            const limits=plan.continuous?await session.readCoachProposalLimits({workspaceRevision}):null;
            const focus=(await profileNow())?.blockFocus.find(f=>f.planId===plan.id)?.note??'';
            return {...coachView(s,evidence,history,limits),focusNote:focus};
        },
        // The next block as a draft to approve (answerDraft) or decline.
        // Drafting changes nothing. reopen names a declined draft (coach().declined)
        // to bring back exactly as it was.
        draftNextBlock:async({reopen=null}={})=>{
            const s=await session.read();
            const focus=(await profileNow())?.blockFocus.find(f=>f.planId===s?.selectedPlanId)?.note??'';
            const d=draftView(s,await session.reviewNextBlock({workspaceRevision:s.workspaceRevision,...(reopen?{reconsideredDeclineId:reopen}:{})}),reopen);
            return d.status==='draft_ready'?{...d,focusNote:focus}:d;
        },
        // At a finished block: the next block with the lifter's muscle priorities
        // ({chest:'high',...}: maintenance, normal, high, specialization,
        // primary), on the same split and days. A draft like draftNextBlock's,
        // answered with answerDraft; the engine says when it can't be done.
        focusNextBlock:async({musclePriorities={}}={})=>{
            const s=await session.read(),q=s?.view?.plan?.preferences;
            if(!q?.split||!Number.isSafeInteger(q.days))return {status:'draft_unavailable',reason:'AUTOMATIC_PROGRAM_REQUIRED'};
            const r=await session.reviewFutureTopology({workspaceRevision:s.workspaceRevision,futureTopology:{split:q.split,days:q.days,
                musclePriorities,...(q.anchors?.length?{anchorDayIds:q.anchors.map(a=>a.dayId)}:{})}});
            const d=draftView(s,r);
            if(d.status!=='draft_ready'){
                // When the days and time can't hold the minimum work, say which muscles fall short.
                const found=r?.detail?.detail?.result;
                return found?.reason==='MINIMUM_DOSE_UNRESOLVED'?{status:'draft_unavailable',reason:'MINIMUM_DOSE_UNRESOLVED',
                    shortMuscles:[...new Set((found.evidence?.unmet??[]).map(x=>String(x.id).split('.').slice(1).join('.')))]}:d;
            }
            topologyConsent.set(d.fingerprint,r.proposal.transition.futureTopologyConsentFingerprint);
            const focus=(await profileNow())?.blockFocus.find(f=>f.planId===s.selectedPlanId)?.note??'';
            return {...d,focusNote:focus,musclePriorities:structuredClone(musclePriorities)};
        },
        // The lifter's own answer to the draft fingerprint names. A changed plan refuses it.
        answerDraft:async({fingerprint,accepted,reconsiders=null}={})=>{
            if(typeof accepted!=='boolean')return {status:'draft_not_answered',reason:'EXPLICIT_ANSWER_REQUIRED'};
            const r=accepted?await session.acceptPlanSettings({accepted:true,fingerprint,...(reconsiders?{reconsideredDeclineId:reconsiders}:{}),
                ...(topologyConsent.has(fingerprint)?{futureTopologyConsentFingerprint:topologyConsent.get(fingerprint)}:{})}):await session.declineCoachingReview({fingerprint,declined:true});
            const ok=accepted?['transaction_committed','transaction_already_applied']:['coaching_decline_recorded','coaching_decline_already_recorded'];
            return ok.includes(r?.status)?{status:accepted?'draft_approved':'draft_declined'}:{status:'draft_not_answered',reason:r?.reason??r?.status??'REFUSED'};
        },
        undoCoachDecision:async({operationId}={})=>{
            const s=await session.read(),r=await session.undoCoachingDecision({workspaceRevision:s.workspaceRevision,operationId,accepted:true});
            return {status:['transaction_undone','transaction_already_applied'].includes(r?.status)?'decision_undone':'decision_not_undone',reason:r?.reason??null};
        },
        // One permission on or off, reviewed and accepted in one call: the
        // host's switch is the lifter's acceptance.
        setCoachPermission:async({id,on}={})=>{
            const s=await session.read(),c=s?.view?.plan?.continuous;
            if(!c||!Object.hasOwn(c.permissions??{},id)||typeof on!=='boolean')return {status:'permission_not_changed',reason:'COACH_PERMISSION_REQUIRED'};
            const r=await coachSetting(s,{kind:'coaching',preset:c.preset,permissions:{...c.permissions,[id]:on}});
            return r.ok?{status:'permission_changed'}:{status:'permission_not_changed',reason:r.reason};
        },
        // Auto Coach on or off. Off pauses it: the block runs as written. On
        // resumes it, or converts a fixed program, whose weeks stay as they are;
        // afterWeek is then the last of them. Undo is undoCoachDecision.
        setAutoCoach:async({on}={})=>{
            const s=await session.read(),plan=s?.view?.plan,c=plan?.continuous;
            if(!plan||typeof on!=='boolean')return {status:'auto_coach_not_changed',reason:'EXPLICIT_ANSWER_REQUIRED'};
            const r=await coachSetting(s,{kind:'coaching',preset:on?'auto_coach':'guided',...(c?{permissions:c.permissions}:{})});
            if(!r.ok)return {status:'auto_coach_not_changed',reason:r.reason};
            const last=c?null:plan.weeks.findIndex(w=>w.id===r.review.proposal?.transition?.boundaryWeekId);
            return {status:'auto_coach_changed',converted:!c,afterWeek:last===null||last<0?null:last+1};
        },
        // How far one draft may change the block: small, medium, large, or null for no limit.
        setCoachProposalSize:async({size=null}={})=>{
            const r=await coachSetting(await session.read(),{kind:'coach_proposal_size',proposalSize:size});
            return r.ok?{status:'proposal_size_changed'}:{status:'proposal_size_not_changed',reason:r.reason};
        },
        // A host's gym, registered as the engine's default gym so it can set
        // loads: exact barbell and smith plates and a dumbbell range. Machines
        // and cables stay unregistered (no assumed stack): their loads are
        // logged as lifted, as before.
        // Every catalog lift the equipment covers loads from the matching stock.
        registerHostGym:async gym=>registerHostGym(session,gym),
        // The next workout's sets as the engine would issue them now (or the
        // active workout's), per lift: target load, unit, reps, reps in reserve
        // and rest. Nothing starts and nothing is saved. A load is null where
        // the lift has no history yet and the lifter picks the first load.
        // maximumMinutes shortens the workout as the web's shorter session does.
        previewWorkout:async({maximumMinutes=null}={})=>{
            const s=await session.read();
            if(s?.status!=='training_screen_ready')return {status:'preview_unavailable',reason:s?.reason??'TRAINING_SCREEN_UNAVAILABLE'};
            if(s.view.activeWorkout)return {status:'preview_ready',active:true,exercises:plannedSets(s.view.activeWorkout.rows)};
            if(!s.view.nextSession)return {status:'preview_unavailable',reason:'NO_NEXT_SESSION'};
            const r=await session.reviewStart({workspaceRevision:s.workspaceRevision,calibrations:[],maximumMinutes});
            if(r?.status!=='workout_start_review')return {status:'preview_unavailable',reason:r?.reason??'START_REVIEW_REFUSED',slotId:r?.detail?.slotId??null};
            return {status:'preview_ready',active:false,exercises:plannedSets(r.rows).map(x=>withTip(x,s.view.nextSession.session,r.issuance))};
        },
        // The next workout's time, lifts, and what fits in less time.
        sessionPreview:({minutes}={})=>readSessionPreview(session,minutes?{minutes}:{}),
        // The recap after Finish, as the web shows it: time, sets, volume, records,
        // sets this week by muscle and the next session. Latest workout, or workoutId's.
        recap:({workoutId=null}={})=>readRecap(session,{workoutId}),
        // Sets per muscle for the last eight weeks, logged against planned, as the
        // web Progress screen shows them.
        weeklyVolume:async()=>{const screen=await session.read();return readWeeklyVolume(session,{workspaceRevision:screen?.workspaceRevision,screen});},
        // The exercise info sheet, as the web logger shows it: records, e1RM line,
        // strength level, rep ranges and sessions for one exact equipment scope.
        // During a workout the scope is that lift's working sets; otherwise the
        // scope last trained, or scope when given.
        liftInfo:async({exerciseId,slotId=null,scope=null,unit='lb'}={})=>{
            const s=await session.read(),rev=s?.workspaceRevision;
            const active=s?.freestyleView?.activeWorkout??s?.view?.activeWorkout;
            const rows=!scope&&active?(active.rows??[]).filter(r=>r.kind==='working'&&r.identity?.exerciseId===exerciseId&&(!slotId||r.identity?.slotId===slotId)):null;
            const pick=scope?{scope}:await liftInfoScope(session,{workspaceRevision:rev,exerciseId,rows:rows?.length?rows:null});
            if(pick.failure)return liftInfoFromSources(pick.failure,null);
            return liftInfoFromSources(await readLiftInfoSources(session,{workspaceRevision:rev,exerciseId,scope:pick.scope,displayUnit:unit}),pick.scope);
        },
        // The records a set just logged beats, for a badge before the workout is
        // saved. before: the lift's earlier sets today. Loads in unit.
        // Every lift's records from the saved workouts, as the web's Exercises
        // list and lift pages read them: per lift, its most recently trained
        // equipment scope. Loads in that scope's unit; times epoch ms.
        liftRecords:async()=>{
            const s=await session.read(),rev=s?.workspaceRevision;
            const all=await session.readPerformanceDashboard({workspaceRevision:rev});
            if(all?.status!=='performance_dashboard_ready')return {status:'lift_records_unavailable',reason:all?.reason??'HISTORY_UNAVAILABLE'};
            const latest=new Map();
            for(const x of all.scopes??[]){const o=latest.get(x.exerciseId);if(!o||(x.lastVerifiedAt??0)>(o.lastVerifiedAt??0))latest.set(x.exerciseId,x);}
            const lifts=[];
            for(const [exerciseId,scope] of latest){
                const d=await session.readPerformanceDashboard({workspaceRevision:rev,scope:scope.id}),r=d?.records??{};
                const at=k=>r[k]?{value:r[k].value/100,at:r[k].completedAt??null}:null;
                // repsAtLoad:<load*100> holds the most reps done at that load; the best load for a rep count is the heaviest that reached it.
                const best=new Map();
                for(const [k,v] of Object.entries(r))if(k.startsWith('repsAtLoad:')){
                    const load=Number(k.slice(11))/100,reps=v?.value;
                    if(!Number.isSafeInteger(reps)||!(load>0))continue;
                    const o=best.get(reps);if(!o||load>o.load)best.set(reps,{reps,load,at:v.completedAt??null});
                }
                lifts.push({exerciseId,name:exerciseName(s,exerciseId),unit:scope.unit,heaviest:at('heaviestLoad'),bestE1rm:at('estimated1RM'),
                    bestSet:at('highestSetVolume'),bestSession:at('totalLoadVolume'),repMaxes:[...best.values()].sort((a,b)=>a.reps-b.reps)});
            }
            return {status:'lift_records_ready',lifts};
        },
        setRecords:async({exerciseId,before=[],set,unit='lb'}={})=>{
            const s=await session.read(),rev=s?.workspaceRevision;
            const all=await session.readPerformanceDashboard({workspaceRevision:rev});
            if(all?.status!=='performance_dashboard_ready')return {status:'set_records_unavailable',reason:all?.reason??'HISTORY_UNAVAILABLE'};
            const reg=(await session.readGymDashboard({workspaceRevision:rev}))?.registry;
            const mine=(all.scopes??[]).filter(x=>x.exerciseId===exerciseId&&x.gymId===reg?.defaultGymId)
                .sort((a,b)=>(b.lastVerifiedAt??0)-(a.lastVerifiedAt??0))[0];
            if(!mine)return {status:'set_records_ready',records:[]};
            const d=await session.readPerformanceDashboard({workspaceRevision:rev,scope:mine.id});
            const f=mine.unit===unit?1:unit==='kg'?1/0.45359237:0.45359237,to=x=>({...x,load:x?.load*f});
            return {status:'set_records_ready',records:setRecords(d?.records,before.map(to),set?to(set):null,mine.unit)};
        },
        // The ways this lift can progress and the percentage schemes it can run,
        // which one it uses now, and why a scheme doesn't fit.
        progressionOptions:async({slotId}={})=>{
            const at=plannedLift(await session.read(),slotId);
            if(!at)return {status:'progression_unavailable',reason:'NO_PLANNED_SESSION',methods:[]};
            const m=progressionSheetModel(at);
            return {status:'progression_ready',slotId,note:m.methodNote,methods:m.methods.map(({id,t,d,r,active,editable})=>({id,title:t,summary:d,rule:r,active,editable})),
                schemes:m.schemes.map(({key,title,short,summary,basis,span,why,active,weeks})=>({key,title,short,summary,basis,span,why,active,rows:previewRows(weeks[0])}))};
        },
        // A lift's machines, each with its own weights and records, and the one
        // its next workout uses (lift-machines.mjs). A new or picked machine is
        // used from the next workout; during one, useLiftMachine moves the sets
        // still to do and may answer NEEDS_WEIGHT until load gives a first weight.
        liftMachines:q=>liftMachinesOf(session,q),
        saveLiftMachine:q=>saveLiftMachine(session,newId,q),
        useLiftMachine:q=>useLiftMachine(session,q),
        removeLiftMachine:q=>removeLiftMachine(session,q),
        // The one-rep max the lifter is working towards on a lift, and how far
        // along they are (lift-goal.mjs). It never changes a planned weight.
        liftGoal:q=>liftGoalOf(session,q),
        saveLiftGoal:q=>saveLiftGoal(session,q),
        liftGoals:()=>liftGoalsOf(session),
        // Workouts from another app's export (Hevy, Strong and others,
        // history-file.mjs): what a file holds, adding it, and what was added.
        // Reference only: they show in history and never steer a weight.
        readHistoryFile:q=>readHistoryFile(session,q),
        importHistoryFile:q=>importHistoryFile(session,q),
        importedWorkouts:()=>importedWorkouts(session),
        // Changes it for the weeks still to come, reviewed and accepted in one
        // call: the host's button is the lifter's acceptance. A week the engine
        // won't change stays as planned, as in the web's sheet.
        changeProgression:async({slotId,method,scheme,startingWeight}={})=>{
            const skip=[],byScheme=scheme!==undefined;
            if(scheme&&!(startingWeight>0))return {status:'progression_not_changed',reason:'STARTING_WEIGHT_REQUIRED'};
            for(let i=0;i<6;i++){
                const s=await session.read(),at=plannedLift(s,slotId),q=at&&(byScheme?schemeRequest(at,scheme):methodRequest(at,method,skip));
                if(!q)return {status:'progression_not_changed',reason:at?'NOTHING_TO_CHANGE':'NO_PLANNED_SESSION'};
                const {span,...req}=q,r=await session.reviewPlanSettings({workspaceRevision:s.workspaceRevision,...req});
                if(r?.status==='operation_review'){
                    const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
                    if(a?.status!=='transaction_committed')return {status:'progression_not_changed',reason:a?.reason??a?.status??'REFUSED'};
                    const after=await session.read(),undo=await session.readPlanUndo({workspaceRevision:after.workspaceRevision});
                    if(scheme){
                        // Without its starting weight the scheme's workouts can't open, so it goes back.
                        const reason=await startScheme(session,slotId,startingWeight);
                        if(reason){
                            const now=await session.read(),back=undo?.status==='plan_undo_available'?await session.undoPlanSettings({workspaceRevision:now.workspaceRevision,accepted:true,operationId:undo.operationId}):null;
                            return {status:'progression_not_changed',reason:/undone|committed/.test(back?.status??'')?reason:'SCHEME_NEEDS_STARTING_WEIGHT'};
                        }
                        return {status:'progression_changed',span,partly:false,operationId:null};
                    }
                    return {status:'progression_changed',span,partly:skip.length>0,operationId:undo?.status==='plan_undo_available'?undo.operationId:null};
                }
                const week=r?.detail?.weekId??(r?.reason==='PROGRAM_PRESCRIPTION_EXACT_RECONSTRUCTION_REQUIRED'?req.prescriptionEdit?.weekId:null);
                if(!week||byScheme)return {status:'progression_not_changed',reason:r?.reason??'REFUSED'};
                skip.push(week);
            }
            return {status:'progression_not_changed',reason:'KEPT_AS_PLANNED'};
        },
        // The program editor: a week's days, what each trains, and each lift with
        // its last set, progression and what can change (program-editor-host.mjs).
        // The changes apply from that week to the block's end unless scope is
        // 'week', and undoPlanChange takes the last one back.
        // With draft:true (and a draft open, startEditorDraft) every editor call
        // reads and changes the draft's copy: nothing is saved until
        // saveEditorDraft, after the lifter has seen reviewEditorDraft
        // (editor-draft.mjs). undoEditorDraft takes the draft's last change back.
        programEditor:async q=>{const on=ed(q);return flagEditorRows(on,await programEditorOf(on,bare(q)??{}),bannedIds(await profileNowOn(on)));},
        programSwapOptions:q=>programSwapOptions(ed(q),bare(q)??{}),
        swapProgramLift:q=>edit('swapProgramLift',q),
        moveProgramLift:q=>edit('moveProgramLift',q),
        setProgramTargets:q=>edit('setProgramTargets',q),
        resetProgramTargets:q=>edit('resetProgramTargets',q),
        programPairOptions:q=>programPairOptions(ed(q),bare(q)??{}),
        pairProgramLifts:q=>edit('pairProgramLifts',q),
        unpairProgramLifts:q=>edit('unpairProgramLifts',q),
        programLiftMoves:q=>programLiftMoves(ed(q),bare(q)??{}),
        appendProgramBlock:q=>edit('appendProgramBlock',q),
        changeProgramLifts:q=>edit('changeProgramLifts',q),
        // The week by muscle: new sets for the lifts behind one, and what they'd come to first.
        setMuscleSets:q=>edit('setMuscleSets',q),
        previewMuscleSets:({muscle,sets}={})=>({status:'muscle_sets_preview',muscle:muscleWithSets(muscle,sets??{})}),
        startEditorDraft:()=>editorDraft.start(),
        reviewEditorDraft:()=>editorDraft.review(),
        saveEditorDraft:()=>editorDraft.save(),
        undoEditorDraft:()=>editorDraft.undo(),
        discardEditorDraft:()=>editorDraft.discard(),
        rebaseEditorDraft:()=>editorDraft.rebase(),
        editorDraftState:()=>({status:'editor_draft_state',open:editorDraft.open,changes:editorDraft.count}),
        // What the engine takes in place of one lift of the next workout, best
        // first, and the swap itself, for that workout alone (today-swap-host.mjs).
        swapOptions:(o={})=>todaySwapOptions(session,o),
        swapTodayLift:(o={})=>swapTodayLift(session,o),
        // The words the app uses, explained (training-terms.mjs).
        trainingTerms:async()=>trainingTerms(),
        // Automatic backups: the list as both apps show it, which copies stay,
        // and whether today's copy is due (auto-backup-plan.mjs). The host keeps the files.
        autoBackupPlan:async({copies=[],today=null,lastFile=null,times={},at=null,workouts=0,programs=0}={})=>{
            const last=copies.filter(c=>c.kind==='day').sort((a,b)=>b.at-a.at)[0]??null;
            return {...backupList({copies,today,lastFile,times}),due:Number.isFinite(at)&&copyDue({last,today,at,workouts,programs})};
        },
        // The host's program switcher: select a plan the engine holds.
        selectPlan:async({planId}={})=>selectPlan(session,planId),
        // Archive or delete a saved plan, as the web's Your programs does: the
        // current one gives way to another first, and the only one stays.
        // Workouts stay in history. planId is the plan selected afterwards.
        removePlan:async({planId,action='delete'}={})=>{
            if(!['archive','delete'].includes(action))return {status:'plan_not_removed',reason:'INVALID_REMOVAL'};
            const r=await removeProgram(session,await session.read(),planId,action);
            return r.ok?{status:'plan_removed',action,planId:(await session.read())?.selectedPlanId??null}:{status:'plan_not_removed',reason:'REMOVAL_REFUSED',message:r.text};
        },
        undoRemovePlan:async({planId}={})=>{const r=await undoProgramChange(session,planId);return r.ok?{status:'plan_restored',planId}:{status:'plan_not_restored',message:r.text};},
        // What Refresh, Restart or Duplicate would change, before anything is
        // applied, as the web's Update the program screen reviews it: the rows
        // both apps show, and the fingerprint reconstructPlan applies.
        reviewPlanChange:async({planId,operation}={})=>{
            const r=await reviewReconstructionOf(session,planId,operation,{reviewDose:true});
            if(r.result)return r.result;
            const s0=await session.read();
            // A restart lists what it makes and keeps, as the web's restart review does.
            const rows=operation==='restart'?restartRows(r.review,{original:!!r.scope,name:id=>exerciseName(s0,id)}):reconstructionRows(r.review);
            return {status:'plan_change_review',operation,planId,scope:r.scope??null,rows,fewerSets:doseReductionRows(r.review.proposal?.transition?.doseReductions),fingerprint:r.review.approvalFingerprint??null};
        },
        // Refresh, restart or duplicate one plan as the web Plan screen does, in
        // one call: select it, review the reconstruction, accept it. Restart and
        // duplicate make a new plan (planId), which is then selected, as on the
        // web. operationId undoes it while nothing else has changed the plan.
        // fingerprint, from reviewPlanChange, applies only what was reviewed.
        reconstructPlan:async({planId,operation,fingerprint}={})=>{
            // With a fingerprint, apply the review the session holds, as the web's
            // Apply does; anything changed since makes the engine refuse it.
            let print=fingerprint;
            if(print==null){
                const r=await reviewReconstructionOf(session,planId,operation);
                if(r.result)return r.result;
                print=r.review.approvalFingerprint;
            }
            const a=await session.acceptPlanSettings({accepted:true,fingerprint:print});
            if(fingerprint!=null&&a?.status!=='transaction_committed')return {status:'plan_not_changed',reason:'PLAN_CHANGED_SINCE_REVIEW',detail:a?.reason??a?.status??null};
            if(a?.status!=='transaction_committed')return {status:'plan_not_changed',reason:a?.reason??a?.status??'ACCEPT_REFUSED'};
            const s=await session.read();
            const made=s.selectedPlanId,undo=await session.readPlanUndo({workspaceRevision:s.workspaceRevision});
            const operationId=undo?.status==='plan_undo_available'?undo.operationId:null;
            return {status:'plan_changed',operation,planId:made,sourcePlanId:planId,operationId};
        },
        // Undo the last plan change (or the one operationId names), as the web's
        // Undo does; planId is the plan selected afterwards.
        undoPlanChange:async({operationId}={})=>{
            let s=await session.read();
            let r=await session.undoPlanSettings({workspaceRevision:s.workspaceRevision,accepted:true,...(operationId?{operationId}:{})});
            if(!operationId&&r?.reason==='EXACT_PLAN_SETTINGS_UNDO_REQUIRED'){
                const u=await session.readPlanUndo({workspaceRevision:s.workspaceRevision});
                if(u?.status==='plan_undo_available')r=await session.undoPlanSettings({workspaceRevision:s.workspaceRevision,accepted:true,operationId:u.operationId});
            }
            s=await session.read();
            return {status:/undone|committed/.test(r?.status??'')?'plan_change_undone':'plan_change_not_undone',reason:r?.reason??null,planId:s?.selectedPlanId??null};
        },
        // A workout the host logged itself (the native logger), recorded as the
        // engine's own: start the next session, using the first logged load of
        // a lift as its starting load where the engine asks for one, record each
        // logged working set in order, skip warm-ups and unlogged sets, finish.
        // An active engine workout is continued, never replaced.
        // A rehearsal on a scratch copy finds the sets the engine refuses; the
        // real record then leaves them out, so a refusal never strands an
        // active engine workout. Nothing is saved unless the rehearsal records.
        // maximumMinutes: the length the workout was started at, or null for all of it.
        recordWorkout:async({exercises=[],maximumMinutes=null}={})=>{
            // The workout is rehearsed on a copy first, so a refusal never leaves
            // a half-recorded workout. The rehearsal that records it is then kept
            // as the saved state: the same events, through the same write rules.
            const from=current;
            const rehearse=async swapAtStart=>{const copy=await createMemoryWorkspaceStore(from,()=>{});
                return {swapAtStart,copy,...await recordWorkout(sessionOn(copy),exercises,{skipRefused:true,maximumMinutes,swapAtStart})};};
            let dry=await rehearse(true);
            // A swap can be made two ways, and which one takes these loads depends
            // on the gym: keep the way that records more of what was done.
            if(exercises.some(e=>e?.swappedTo)&&(dry.status!=='workout_recorded'||dry.refused.length)){
                const other=await rehearse(false);
                if(other.status==='workout_recorded'&&(dry.status!=='workout_recorded'||other.completed>dry.completed))dry=other;
            }
            const {copy,swapAtStart,...result}=dry;
            if(dry.status!=='workout_recorded'){const s=await session.read();return {...result,active:!!s?.view?.activeWorkout};}
            if(await store.adopt(from,copy)){await session.read();return {...result,refused:dry.refused.map(({key,...x})=>x)};}
            const real=await recordWorkout(session,exercises,{drop:new Set(dry.refused.map(x=>x.key)),maximumMinutes,swapAtStart});
            return {...real,refused:dry.refused.map(({key,...x})=>x)};
        },
        // The builder's draft as the engine request both apps send
        // (rewrite-engine/builder-request.mjs), or why it can't be built.
        builderRequest:draft=>{
            const r=reviewBuilderRequest(draft);
            return r.status==='builder_request_ready'?{status:r.status,choices:r.choices}:r;
        },
        // A program written by hand (hand-program.mjs): what is wrong with a draft,
        // saving it as the active program, a saved program as a draft to change,
        // and what a lift starts with when it is added.
        // supersets: for each day, whether each lift could alternate with the next.
        // Keep the on-device JSON result small. The complete log travels
        // once, in the standard saved envelope, without a second history copy.
        sekuFit:async(request={type:'read'})=>{
            const {cycle:c,...result}=await session.cycleCommand(request);
            if(result.status!=='cycle_ready')return result;
            const base={...result,title:cycleTitle,recent:Object.fromEntries(Object.entries(result.recent??{}).map(([id,t])=>[id,t.source]))};
            if(!c)return {...base,stage:'template'};
            const {week,day,active,config}=c,name=id=>cycleCatalog.get(id)?.name??id;
            const summary={...base,week,day,unit:config.unit,max:config.max,
                targets:Object.fromEntries(mains.map(id=>[id,peakTargets(c,id)]).filter(([,t])=>t))};
            if(request.history){
                return {...summary,stage:'history',history:c.history.map(h=>({...h,logs:h.logs.map(l=>({...l,name:name(l.id)}))}))};
            }
            if(week>18)return {...summary,stage:'complete',attempts:c.history.at(-1).logs.map(l=>({...l,name:name(l.id)}))};
            if(active){
                const set=nextSet(c);
                return {...summary,stage:set?'logging':'finish',label:active.label,logged:active.logs.length,
                    total:active.out.length,restUntil:active.restUntil??0,
                    attempts:week===18&&day===1?active.logs.map(l=>({...l,name:name(l.id)})):[],
                    set:set?{...set,name:cycleCatalog.get(set.id).name}:null};
            }
            const preview=prescription(week,day,{...request.choices,alternate:config.alternate});
            const used=c.history.filter(h=>h.week===17).reduce((n,h)=>n+h.logs.length,0);
            return {...summary,stage:'preview',label:preview.label,phase:preview.phase,total:preview.out.length,
                extraLeft:week===17?Math.max(0,6-used+4*day):0,canStart:!(week===17&&day===4&&used>16),
                priorities:emphasis(week)?priorities(day):[],optional:week>=16&&week<=17&&day===4,
                waitDays:week===18&&day===1?Math.max(0,2-restDays(c,result.today)):0,
                lifts:preview.out.filter(x=>x.n===1&&x.mode!=='single').map(x=>({...x,
                    amp:preview.out.find(r=>r.id===x.id&&r.amp)?.amp??'',name:name(x.id)}))};
        },
        handGuidance:async({draft,day=0,exerciseId}={})=>{
            if(!draft?.days?.[day]?.lifts)return {status:'hand_draft_unavailable'};
            const s=await session.read(),dash=await session.readGymDashboard({workspaceRevision:s.workspaceRevision});
            const reg=dash?.registry,gym=reg?.gyms.find(g=>g.id===reg.defaultGymId),gear=gym&&gymGear(gym);
            const allowed=id=>!gear||gearAllows(EXERCISES.find(x=>x.id===id),gear);
            const {bands,suggestions,choose}=guidance(draft,day,allowed);
            return {status:'hand_guidance_ready',bands,suggestions,lift:exerciseId?choose(exerciseId):null};
        },
        handProgramReview:draft=>({status:'hand_program_reviewed',goals:HAND_GOALS,limits:HAND_LIMITS,...reviewHandProgram(draft),
            supersets:(draft?.days??[]).map(d=>(d.lifts??[]).map((l,i,all)=>handSupersetAllowed(l,all[i+1])))}),
        saveHandProgram:async draft=>{
            const s=await session.read(),dash=await session.readGymDashboard({workspaceRevision:s?.workspaceRevision}),reg=dash?.registry;
            return saveHandProgram(session,draft,reg?.gyms.find(g=>g.id===reg.defaultGymId)?.equipment??[]);
        },
        handProgramDraft:async()=>{const d=handDraftFromPlan((await session.read())?.view?.plan);return d?{status:'hand_draft_ready',draft:d}:{status:'hand_draft_unavailable'};},
        // Lifts the lifter adds to the selected program themselves
        // (own-lifts.mjs): kept beside the engine's weeks, joined to their day's
        // workout when it starts, kept through Refresh, Optimize and copies.
        // ownLifts: each day with the lifts added to it, and what each week
        // still to come will ask for. ownLiftOptions: what can be added to a
        // day (in the gym, not already there). reviewOwnLift: what an add or
        // remove would do to the day's length, week by week, saving nothing.
        // saveOwnLift: the same edit, reviewed and saved.
        ownLifts:q=>ownLiftsOf(ed(q)),
        ownLiftOptions:q=>ownLiftOptionsOf(ed(q),bare(q)),
        reviewOwnLift:q=>reviewOwnLiftOf(ed(q),bare(q)),
        saveOwnLift:q=>edit('saveOwnLift',q,saveOwnLiftOf),
        handLift:({exerciseId,goal='size'}={})=>{const lift=handLiftDefaults(exerciseId,goal);return lift?{status:'hand_lift_ready',lift,reps:handRepLimits(exerciseId),methods:handMethods(exerciseId)}:{status:'hand_lift_unavailable'};},
        // The builder's split and Main lifts steps for a draft, as the web
        // draws them (rewrite-engine/builder-guide.mjs). Nothing is saved.
        builderDayChoices:dayPicker,
        builderSplitChoices:draft=>draft?.state?{status:'split_choices_ready',splits:builderSplitChoices(draft)}:{status:'builder_draft_required'},
        builderLiftChoices:draft=>typeof draft?.state?.split==='string'?{status:'lift_choices_ready',model:builderLiftChoices(draft)}:{status:'builder_draft_required'},
        // Builds and selects the program for a builder draft, exactly as the web
        // builder does: the same request, the same checks of the reviewed
        // program (equipment, time cap) and the same words when it can't.
        createPlanFromDraft:async draft=>{
            if(liftSwapsOf(draft).length)return createWithSwaps(draft,reviewDraft);
            const r=await reviewDraft(withoutSwaps(draft));
            if(r?.status!=='operation_review')return r;
            const quality=programQuality(r.proposal.plan);
            const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
            if(a?.status!=='transaction_committed')return a;
            return {...a,quality};
        },
        // What can take a lift's place in the program this draft builds.
        creationSwapOptions:({draft,dayId,slotId}={})=>creationSwapOptions(draft,reviewDraft,{dayId,slotId}),
        // The program a builder draft would create, week by week in planWeeks'
        // shape, or why it can't be built. Nothing is saved.
        previewPlanFromDraft:async draft=>{
            if(liftSwapsOf(draft).length)return previewWithSwaps(draft,reviewDraft);
            const r=await lookDraft(draft);
            if(r?.status!=='operation_review')return r;
            return {...planWeeks({...r.screen,status:'training_screen_ready',view:{...r.screen.view,plan:r.proposal.plan,nextSession:null,activeWorkout:null}}),status:'plan_preview_ready',quality:programQuality(r.proposal.plan)};
        },
        // The live logger, the same engine calls the web logger makes:
        // startWorkout, then logSet / skipSet / editSet / undoSet per set, and
        // finishWorkout or discardWorkout. Each returns workout()'s view.
        workout:async()=>liveWithRest(session,await session.read()),
        // The injury journal, as the web's Injuries screen and in-workout pain
        // sheet use it: injuries open and resolved, and during a workout what the
        // engine would change for each lift and whether a change can be undone.
        injuries:async()=>{
            const d=await injuryDashboard(session);
            if(d?.status!=='injury_dashboard_ready')return {status:'injuries_unavailable',reason:d?.reason??'INJURIES_UNAVAILABLE'};
            const row=h=>{const first=h.history?.find(e=>e.action==='report'),last=h.history?.[h.history.length-1];
                return {injuryId:h.injuryId,eventId:h.latestEventId,...h.lastReport,reportedAt:first?.at??null,resolvedAt:h.state==='resolved'?last?.at??null:null};};
            return {status:'injuries_ready',regions:Object.keys(INJURY_REGIONS),
                active:(d.injuryHistory??[]).filter(h=>h.state==='active').map(row),resolved:(d.injuryHistory??[]).filter(h=>h.state==='resolved').map(row),
                lifts:(d.restrictions?.slots??[]).map(x=>({slotId:x.slotId,exerciseId:x.exerciseId,impact:x.impact,setsToSkip:(x.proposedSkipRowIds??[]).length,
                    trimmable:!x.structuredProtocolReviewRequired})),
                undo:d.undoLoadOperationId?'load':d.undoOperationId?'sets':null};
        },
        // A pain report: a new injury, or the newest report of one already in the
        // journal (injuryId, or an open one in the same region). impact defaults
        // by level: twinge keeps going, sore cuts sets, sharp stops the lift.
        reportInjury:async({injuryId=null,region,side='unspecified',level='sore',impact=null,note='',onset=null}={})=>{
            const d=await injuryDashboard(session);
            if(d?.status!=='injury_dashboard_ready')return {status:'injury_not_saved',reason:d?.reason??'INJURIES_UNAVAILABLE'};
            const open=(d.injuryHistory??[]).filter(h=>h.state==='active');
            const same=injuryId?(d.injuryHistory??[]).find(h=>h.injuryId===injuryId):open.find(h=>h.lastReport?.region===region);
            if(injuryId&&!same)return {status:'injury_not_saved',reason:'INJURY_NOT_FOUND'};
            const report={region,side,level,impact:impact??defaultInjuryImpact(level),note:String(note??'').trim().slice(0,200),
                onset:typeof onset==='string'?onset:same?.lastReport?.onset??null};
            if(!report.onset)delete report.onset;
            return injuryChange(session,'report',report,same);
        },
        resolveInjury:async({injuryId}={})=>{
            const d=await injuryDashboard(session),h=(d?.injuryHistory??[]).find(x=>x.injuryId===injuryId);
            if(!h)return {status:'injury_not_saved',reason:'INJURY_NOT_FOUND'};
            return injuryChange(session,'resolve',null,h);
        },
        // Today's sets of one lift changed for an open injury: its remaining
        // sets cut as the injury's impact says, or (load) every remaining set
        // lighter. undoInjuryChange puts the last one back.
        protectLift:async({slotId,load=null}={})=>{
            const s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w)return {status:'workout_not_changed',reason:'NO_ACTIVE_WORKOUT'};
            const args=Number.isFinite(load)&&load>0?{action:'reduce_load',slotIds:[slotId],load}:{action:'apply',slotIds:[slotId]};
            return injuryWorkoutChange(session,args);
        },
        undoInjuryChange:async()=>{
            const d=await injuryDashboard(session);
            const op=d?.undoLoadOperationId?{action:'undo_load',sourceOperationId:d.undoLoadOperationId}:d?.undoOperationId?{action:'undo',sourceOperationId:d.undoOperationId}:null;
            if(!op)return {status:'workout_not_changed',reason:'NOTHING_TO_UNDO'};
            return injuryWorkoutChange(session,op);
        },
        // A quick workout (the web's Quick workout): outside the program, and
        // still in history, records and weekly volume. quickOptions lists the
        // lifts the registered gyms can load and the saved routines.
        quickOptions:async()=>{
            const s=await session.read(),d=await session.readFreestyleDashboard({workspaceRevision:s?.workspaceRevision});
            if(d?.status!=='freestyle_routines_ready')return {status:'quick_options_unavailable',reason:d?.reason??d?.status??'FREESTYLE_UNAVAILABLE'};
            const seen=new Set(),lifts=[];
            for(const o of d.options??[]){
                if(seen.has(o.exerciseId))continue;seen.add(o.exerciseId);
                lifts.push({exerciseId:o.exerciseId,name:exerciseName(s,o.exerciseId),unit:o.unit,anyWeight:!!o.requiresManualInventory});
            }
            return {status:'quick_options_ready',lifts,routines:(d.routines??[]).map(r=>({routineId:r.routineId??r.id,name:r.name??r.label??null})),
                active:!!d.activeWorkout};
        },
        // Starts one with these lifts (each sets × reps at rir, the weight left
        // to the first set logged), or a saved routine. One gym per workout: a
        // lift goes on the first registered gym that can load it.
        startQuickWorkout:async({lifts=[],routineId=null}={})=>{
            let s=await session.read();
            if(liveView(s)?.activeWorkout)return liveWithRest(session,s);
            let args;
            if(routineId)args={routineId};
            else{
                const d=await session.readFreestyleDashboard({workspaceRevision:s?.workspaceRevision});
                if(d?.status!=='freestyle_routines_ready')return {status:'workout_not_started',reason:d?.reason??'FREESTYLE_UNAVAILABLE'};
                const list=(Array.isArray(lifts)?lifts:[]).filter(l=>typeof l?.exerciseId==='string');
                if(!list.length)return {status:'workout_not_started',reason:'NO_LIFTS'};
                const gyms=[...new Set((d.options??[]).map(o=>o.gymId))];
                const gym=gyms.find(g=>list.every(l=>d.options.some(o=>o.gymId===g&&o.exerciseId===l.exerciseId)));
                if(!gym)return {status:'workout_not_started',reason:'LIFT_NOT_OFFERED',
                    exerciseId:list.find(l=>!d.options.some(o=>o.exerciseId===l.exerciseId))?.exerciseId??null};
                const int=(x,lo,hi,dflt)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi?x:dflt;
                const options=await usedMachineFirst(session,d.options);
                args={choices:list.map(l=>{const o=options.find(x=>x.gymId===gym&&x.exerciseId===l.exerciseId);
                    return {exerciseId:o.exerciseId,gymId:o.gymId,equipmentInstanceId:o.equipmentInstanceId,attachmentId:o.attachmentId,
                        targets:Array.from({length:int(l.sets,1,10,3)},()=>({load:null,reps:int(l.reps,1,100,10),rir:int(l.rir,0,10,2),restSeconds:int(l.restSeconds,0,600,90),unit:o.unit}))};})};
            }
            const r=await session.reviewFreestyleStart({workspaceRevision:s.workspaceRevision,...args});
            if(r?.status!=='freestyle_issuance_review')return {status:'workout_not_started',reason:r?.reason??r?.status??'START_REFUSED'};
            const a=await session.acceptFreestyleStart({review:r,accepted:true});
            if(!['training_ready','training_screen_ready'].includes(a?.status))return {status:'workout_not_started',reason:a?.reason??'START_REFUSED'};
            return liveWithRest(session,await session.read());
        },
        // Starts the next session (maximumMinutes: a shorter one). Most lifts
        // start with no weight: the first set logged sets it. A lift whose
        // scheme needs a first top set answers starting_load_required, with
        // its slotId, until loads[slotId] gives one.
        startWorkout:async({maximumMinutes=null,loads={},firstSets={}}={})=>{
            let s=await session.read(),maxes=false;
            if(s?.status!=='training_screen_ready')return {status:'workout_not_started',reason:s?.reason??'TRAINING_SCREEN_UNAVAILABLE'};
            if(liveView(s).activeWorkout)return liveWithRest(session,s);
            const ex=s.view.nextSession?.session?.exercises??[];
            if(!ex.length)return {status:'workout_not_started',reason:'NO_NEXT_SESSION'};
            const calibrations=[];let start;
            const askLoad=slotId=>{const e=ex.find(x=>x.slotId===slotId);return {status:'starting_load_required',slotId,exerciseId:e?.exerciseId??null,name:e?exerciseName(s,e.exerciseId):null,
                reps:e?.prescription?.reps??null,rir:e?.prescription?.rir??null};};
            for(let k=0;k<=ex.length;k++){
                start=await session.reviewStart({workspaceRevision:s.workspaceRevision,calibrations,maximumMinutes});
                const inner=start?.detail?.reviewed?.reason??start?.detail?.review?.reason;
                // A method's maxes come from each lift's first set (method-maxes.mjs).
                if(needsMethodMax(start)&&!maxes){
                    maxes=true;
                    const problem=await setMethodMaxes(session,firstSets);
                    if(problem?.reason==='STARTING_LOAD_REQUIRED')return askLoad(problem.slotId);
                    if(problem)return {status:'workout_not_started',reason:problem.reason,slotId:problem.slotId,...(problem.why?{why:problem.why}:{})};
                    s=await session.read();calibrations.length=0;k=-1;continue;
                }
                if(!(start?.reason==='LOAD_REVIEW_REQUIRED'&&inner==='CALIBRATION_REQUIRED'))break;
                const slotId=start.detail.slotId,e=ex.find(x=>x.slotId===slotId),load=Number(loads?.[slotId]);
                if(!e||!Number.isFinite(load)||load<0||calibrations.some(c=>c.slotId===slotId))
                    return askLoad(slotId);
                calibrations.push({slotId,load,...(e.prescription?.strengthScheme?{kind:'initial_top_set'}:{})});
            }
            // A refusal names the lift and the engine's own reason where it has them.
            if(start?.status!=='workout_start_review')return {status:'workout_not_started',reason:start?.reason??'START_REFUSED',
                ...(start?.reason==="BICEPS_RECOVERY_REQUIRED"?{recovery:start.detail}:{}),
                ...(start?.detail?.slotId?{slotId:start.detail.slotId}:{}),
                ...((start?.detail?.reviewed?.reason??start?.detail?.review?.reason)?{why:start.detail.reviewed?.reason??start.detail.review?.reason}:{})};
            const rd=start.request?.readiness;
            const st=await session.acceptStart(rd?.accepted===true?{readinessAccepted:true,readinessReview:rd.review}:{});
            if(!['training_ready','training_screen_ready'].includes(st?.status))return {status:'workout_not_started',reason:st?.reason??'START_REFUSED'};
            return liveWithRest(session,await session.read());
        },
        // A set done: load in unit (lb or kg), reps, and reps left (rir; null when not rated).
        logSet:async({rowId,load,unit='lb',reps,rir=null}={})=>{
            if(!Number.isFinite(load)||load<0||!Number.isSafeInteger(reps)||reps<1||reps>100)return {status:'workout_not_changed',reason:'INVALID_SET'};
            const rated=Number.isSafeInteger(rir)&&rir>=0&&rir<=10;
            return liveResult(session,await liveEvent(session,'complete',{rowId,actual:{load,unit,reps,rir:rated?rir:null,...(rated?{rirSource:'reported'}:{})}}));
        },
        // A logged set corrected.
        editSet:async({rowId,load,reps,rir=null}={})=>{
            const s=await session.read(),row=liveView(s)?.activeWorkout?.rows.find(r=>r.id===rowId);
            if(!row||row.status!=='performed')return {status:'workout_not_changed',reason:'SET_NOT_LOGGED'};
            if(!Number.isFinite(load)||load<0||!Number.isSafeInteger(reps)||reps<1||reps>100)return {status:'workout_not_changed',reason:'INVALID_SET'};
            const rated=Number.isSafeInteger(rir)&&rir>=0&&rir<=10,actual={...row.actual,load,reps,rir:rated?rir:null};
            if(rated)actual.rirSource=rir===row.actual.rir?row.actual.rirSource??'reported':'reported';else delete actual.rirSource;
            return liveResult(session,await liveEvent(session,'edit_actual',{rowId,actual}));
        },
        // A logged or skipped set back to do.
        undoSet:async({rowId}={})=>liveResult(session,await liveEvent(session,'undo',{rowId})),
        skipSet:async({rowId}={})=>liveResult(session,await liveEvent(session,'skip',{rowId})),
        // Saves the workout: sets not done are skipped (left out, not failed).
        // With no working set logged nothing is saved (nothing_logged): discard it instead.
        finishWorkout:async({note=''}={})=>{
            let s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w)return {status:'workout_not_finished',reason:'NO_ACTIVE_WORKOUT'};
            if(!w.rows.some(r=>r.kind==='working'&&r.status==='performed'))return {status:'nothing_logged'};
            const skipped=[];
            const putBack=async()=>{for(const id of skipped.reverse())await liveEvent(session,'undo',{rowId:id});};
            for(const row of w.rows.filter(r=>r.status==='pending')){
                const r=await liveEvent(session,'skip',{rowId:row.id});
                if(r?.status!=='training_ready'){await putBack();return {status:'workout_not_finished',reason:r?.reason??'SKIP_REFUSED'};}
                skipped.push(row.id);
            }
            const workoutId=w.workoutId,r=await liveEvent(session,'finish');
            if(r?.status!=='training_ready'){await putBack();return {status:'workout_not_finished',reason:r?.reason??'FINISH_REFUSED'};}
            // The workout's note, saved with it as the web's Finish sheet does.
            const text=typeof note==='string'?note.trim():'';
            if(text)await session.saveWorkoutNote({workspaceRevision:(await session.read()).workspaceRevision,workoutId,action:'save',text});
            return {status:'workout_finished',workoutId};
        },
        // Lifts that can replace one in the workout under way (the web
        // logger's Swap): each with the weights its equipment loads (empty when
        // any weight is entered).
        workoutSwapOptions:({slotId}={})=>withClock(session,async()=>{
            const s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w)return {status:'swap_options_unavailable',reason:'NO_ACTIVE_WORKOUT',options:[]};
            const at=standingSlot(w,slotId);
            const o=await session.readLiveSubstitutionOptions({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,sourceSlotId:at});
            if(o?.status!=='live_substitution_options_ready')return {status:'swap_options_unavailable',reason:o?.reason??'SWAP_REFUSED',options:[]};
            const pending=w.rows.filter(r=>r.kind==='working'&&r.status==='pending'&&r.identity?.slotId===at);
            const reps=pending.flatMap(r=>(r.target??r.issuedTarget)?.reps??[]).filter(Number.isSafeInteger);
            const repRange=reps.length?[Math.min(...reps),Math.max(...reps)]:null;
            return {status:'swap_options_ready',slotId,options:rankReviewedSwaps(
                pending[0]?.identity?.exerciseId,liveOptions(s,await eachLiftOnce(session,o.options)),{repRange})};
        }),
        // The rest of a lift today done as another: load is its first weight.
        swapInWorkout:async({slotId,exerciseId,load}={})=>{
            if(!Number.isFinite(load)||load<0)return {status:'workout_not_changed',reason:'STARTING_LOAD_REQUIRED'};
            const s=await session.read();
            if(!liveView(s)?.activeWorkout)return {status:'workout_not_changed',reason:'NO_ACTIVE_WORKOUT'};
            const r=await withClock(session,async()=>swapDuring(session,await session.read(),slotId,{exerciseId,sets:[{load}]}));
            return r.slotId?liveWithRest(session,await session.read()):{status:'workout_not_changed',reason:r.reason};
        },
        // A swap taken back before any set of the new lift: the lift it stood in
        // for has its sets to do again. slotId is either of the two.
        undoSwapInWorkout:({slotId}={})=>withClock(session,async()=>{
            const s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w)return {status:'workout_not_changed',reason:'NO_ACTIVE_WORKOUT'};
            const e=(w.liveAddedExercises??[]).findLast(e=>e.liveSubstitution&&[e.identity.slotId,e.liveSubstitution.sourceSlotId].includes(slotId));
            if(!e)return {status:'workout_not_changed',reason:'NO_SWAP_TO_UNDO'};
            const review=await session.reviewLiveSubstitutionUndo({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,sourceSlotId:e.liveSubstitution.sourceSlotId});
            if(review?.status!=='live_substitution_undo_review')return {status:'workout_not_changed',reason:review?.reason??'SWAP_UNDO_REFUSED'};
            return liveResult(session,await session.acceptLiveSubstitution({workspaceRevision:s.workspaceRevision,review,accepted:true}));
        }),
        // Lifts that can be added today (the web logger's Add exercise). When
        // the plan has no room, extra work outside the plan (outsidePlan true).
        workoutAddOptions:()=>withClock(session,async()=>{
            const s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w)return {status:'add_options_unavailable',reason:'NO_ACTIVE_WORKOUT',options:[]};
            const at={workspaceRevision:s.workspaceRevision,workoutRevision:w.revision},have=new Set(w.rows.map(r=>r.identity?.exerciseId));
            let o=await session.readLiveAdditionOptions(at),outsidePlan=false;
            if(o?.reason==='LIVE_ADDITION_REQUIRES_AUDITED_PRODUCTIVE_SESSION'||o?.status==='live_addition_options_ready'&&!(o.options??[]).some(x=>!have.has(x.exerciseId))){
                const x=await session.readLiveAdditionOptions({...at,outsidePlan:true});
                if(x?.status==='live_addition_options_ready'){o=x;outsidePlan=true;}
            }
            if(o?.status!=='live_addition_options_ready')return {status:'add_options_unavailable',reason:o?.reason??'ADDITION_REFUSED',options:[]};
            // Lifts today's plan has no room for (a barbell lift, for one) are
            // offered too, as extra work outside the plan (each outsidePlan).
            let extra=[];
            if(!outsidePlan){
                const x=await session.readLiveAdditionOptions({...at,outsidePlan:true}),inPlan=new Set(o.options.map(y=>y.exerciseId));
                if(x?.status==='live_addition_options_ready')extra=x.options.filter(y=>!inPlan.has(y.exerciseId)).map(y=>({...y,outside:true}));
            }
            return {status:'add_options_ready',outsidePlan,options:liveOptions(s,await eachLiftOnce(session,[...o.options,...extra].filter(x=>!have.has(x.exerciseId))))};
        }),
        // Today's barbell lifts against the day's barbell limit, for the lifts
        // on the phone's workout (exerciseIds), one of them just added. Over
        // the limit, the add is still allowed and text says so.
        barbellLimit:async({exerciseIds=[]}={})=>{
            const s=await session.read(),v=s?.view,i=v?.activeWorkout?.issuance,week=v?.plan?.weeks?.find(w=>w.id===i?.weekId);
            const limit=week?.constructionLimits?.days?.find(d=>d.dayId===i.dayId)?.maxBarbellVisits;
            if(!Array.isArray(exerciseIds)||!Number.isSafeInteger(limit))return {status:'no_barbell_limit'};
            const lifts=new Set(exerciseIds.filter(id=>EXERCISES.find(e=>e.id===id)?.flags?.barbell)).size,text=barbellLimitText({lifts,limit});
            return {status:text?'over_barbell_limit':'within_barbell_limit',lifts,limit,...(text?{text}:{})};
        },
        // Adds a lift for today: sets × reps at load, rir reps left. Logged as
        // extra work outside the plan when the plan has no room for it.
        addToWorkout:async({exerciseId,load,sets=3,reps=10,rir=2}={})=>{
            if(!Number.isFinite(load)||load<0||!Number.isSafeInteger(sets)||sets<1||sets>10||!Number.isSafeInteger(reps)||reps<1||reps>30)
                return {status:'workout_not_changed',reason:'INVALID_ADDITION'};
            const s=await session.read();
            if(!liveView(s)?.activeWorkout)return {status:'workout_not_changed',reason:'NO_ACTIVE_WORKOUT'};
            const r=await addDuring(session,s,{exerciseId,sets:Array.from({length:sets},()=>({load,reps,rir}))});
            return r.slotId?liveWithRest(session,await session.read()):{status:'workout_not_changed',reason:r.reason};
        },
        // One more working set after a lift's last one, as the web's Add set.
        // When today's plan has no room left (time or weekly sets), the set
        // is logged as extra work beyond the plan (outsidePlan true).
        addSet:({slotId}={})=>withClock(session,async()=>{
            const s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w)return {status:'workout_not_changed',reason:'NO_ACTIVE_WORKOUT'};
            const at={workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,slotId};
            let rv=await session.reviewLiveSetAddition(at);
            if(['SUPPLEMENTAL_SET_DOSE_OR_TIME_REFUSED','LIVE_ADDITION_REQUIRES_AUDITED_PRODUCTIVE_SESSION','SUPPLEMENTAL_SET_EXISTING_AUDIT_REQUIRED'].includes(rv?.reason)){
                const x=await session.reviewLiveSetAddition({...at,outsidePlan:true});
                if(x?.status?.endsWith('review'))rv=x;
            }
            if(!rv?.status?.endsWith('review'))return {status:'workout_not_changed',reason:rv?.reason??'SET_ADDITION_REFUSED'};
            return liveResult(session,await session.acceptLiveSetAddition({review:rv,accepted:true}));
        }),
        // A set still to do taken out of today's workout.
        removeSet:({rowId}={})=>withClock(session,async()=>{
            const s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w)return {status:'workout_not_changed',reason:'NO_ACTIVE_WORKOUT'};
            return liveResult(session,await session.removeLiveSet({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,rowId,accepted:true}));
        }),
        // The rest countdown: change it by delta seconds (0–900 s left), or dismiss it.
        adjustRest:async({delta=0,dismiss=false}={})=>{
            const s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w?.timer)return {status:'workout_not_changed',reason:'NO_REST_TIMER'};
            const c=loggerClockValues(w,s.workspaceRevision,await session.reviewClock());
            if(!c.ready)return {status:'workout_not_changed',reason:'WORKOUT_CLOCK_REVIEW_REQUIRED'};
            return liveResult(session,await session.adjustRest({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,timer:w.timer,
                ...(dismiss?{dismiss:true}:{remainingSeconds:Math.max(0,Math.min(900,Math.round(Math.max(0,c.left)+delta)))})}));
        },
        // Next-set coaching and longer rest for a lift (with next-set coaching
        // or adaptive rest on in the program), after a working set is logged.
        workoutAdvice:async({slotId}={})=>{
            const s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w)return {status:'no_advice',reason:'NO_ACTIVE_WORKOUT'};
            return workoutAdviceView(await session.reviewWorkoutAdvice({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,slotId}));
        },
        // Whether this program gives that advice: nextSet is next-set coaching,
        // lighter lets it suggest a weight under what double progression set,
        // rest is adaptive rest. Null without a program.
        workoutReviews:async()=>reviewsOf((await session.read())?.view?.plan),
        // Turns either on or off for the workouts still to come. An answer left
        // out stays as it is. The host's switch is the lifter's acceptance.
        setWorkoutReviews:async({nextSet,lighter,rest}={})=>{
            const s=await session.read(),now=reviewsOf(s?.view?.plan);
            if(!now)return {status:'workout_reviews_not_changed',reason:'NO_PROGRAM'};
            const to={nextSet:nextSet??now.nextSet,lighter:lighter??now.lighter,rest:rest??now.rest};
            if(['nextSet','lighter','rest'].some(k=>typeof to[k]!=='boolean'))return {status:'workout_reviews_not_changed',reason:'EXPLICIT_ANSWER_REQUIRED'};
            if(['nextSet','lighter','rest'].every(k=>to[k]===now[k]))return {status:'workout_reviews_changed',...now};
            const r=await coachSetting(s,{kind:'configure_workout_reviews',workoutReviews:{liveAdjustmentEnabled:to.nextSet,
                ...(to.lighter!==now.lighter||now.lighter?{lighterLoadsEnabled:to.lighter}:{}),adaptiveRestEnabled:to.rest}});
            return r.ok?{status:'workout_reviews_changed',...to}:{status:'workout_reviews_not_changed',reason:r.reason};
        },
        // Apply one piece of advice: kind live (the next set) or rest (this countdown).
        useAdvice:async({kind,adviceId}={})=>{
            const s=await session.read(),w=liveView(s)?.activeWorkout;
            if(!w)return {status:'workout_not_changed',reason:'NO_ACTIVE_WORKOUT'};
            const r=await session.acceptWorkoutAdvice({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,kind,adviceId,accepted:true});
            if(/unresolved|refus/.test(r?.status??''))return {status:'workout_not_changed',reason:r?.reason??r?.status};
            return liveWithRest(session,await session.read());
        },
        // The note on a whole finished workout (finishWorkout's note), read, or
        // saved as text; empty takes it off. One note per workout, as the web's
        // Session page shows it.
        workoutNote:async({workoutId}={})=>{
            const s=await session.read(),r=await session.readWorkoutNotes({workspaceRevision:s?.workspaceRevision,workoutId});
            return r?.status==='workout_notes_ready'?{status:'workout_note_ready',workoutId,text:r.notes[0]?.text??''}:{status:'workout_note_unavailable',reason:r?.reason??'NOTES_UNAVAILABLE'};
        },
        saveWorkoutNote:async({workoutId,text=''}={})=>{
            const t=String(text??'').trim(),s=await session.read(),at={workspaceRevision:s?.workspaceRevision,workoutId},r=await session.readWorkoutNotes(at);
            if(r?.status!=='workout_notes_ready')return {status:'workout_note_not_saved',reason:r?.reason??'NOTES_UNAVAILABLE'};
            const old=r.notes[0]??null;
            if(t===(old?.text??''))return {status:'workout_note_ready',workoutId,text:t};
            const a=await session.saveWorkoutNote({...at,...(old?{noteId:old.id,noteRevision:old.revision}:{}),...(t?{action:'save',text:t}:{action:'delete'})});
            return a?.dashboard?{status:'workout_note_ready',workoutId,text:a.dashboard.notes[0]?.text??''}:{status:'workout_note_not_saved',reason:a?.reason??a?.status??'REFUSED'};
        },
        // A lift's own notes and how long each shows (lift-notes-view.mjs), in or
        // out of a workout. Saving takes a choice's id; a note edited without one
        // keeps its own. Both come back with the list as it now stands.
        liftNotes:async({exerciseId}={})=>{
            const s=await session.read(),r=await session.readExerciseNotes({workspaceRevision:s?.workspaceRevision,exerciseId});
            return r?.liftNotes??{status:'lift_notes_unavailable',reason:r?.reason??'NOTES_UNAVAILABLE'};
        },
        // during: a workout is open on the phone, whether or not one is open here yet.
        saveLiftNote:async({exerciseId,noteId=null,text='',lasts,during=false}={})=>{
            const t=String(text??'').trim();
            let life=lasts===undefined||lasts===null?undefined:noteLastsOf(lasts);
            if(during&&life?.kind==='next_session')life={...life,during:true};
            if(!t)return {status:'lift_note_not_saved',reason:'NOTE_TEXT_REQUIRED'};
            if(lasts!==undefined&&lasts!==null&&life===undefined)return {status:'lift_note_not_saved',reason:'INVALID_NOTE_LIFETIME'};
            return liftNoteChange(session,exerciseId,noteId,{action:'save',text:t,pinned:true,...(life===undefined?{}:{lasts:life})});
        },
        deleteLiftNote:async({exerciseId,noteId}={})=>liftNoteChange(session,exerciseId,noteId,{action:'delete'}),
        // A lift's pinned note (empty text removes it), shown each time the lift comes up.
        pinNote:async({exerciseId,text=''}={})=>{
            const s=await session.read(),t=String(text??'').trim();
            const notes=await session.readExerciseNotes({workspaceRevision:s?.workspaceRevision,exerciseId});
            const shown=(notes?.liftNotes?.notes??[]).find(n=>n.showing);
            const pin=(notes?.notes??[]).find(n=>n.id===shown?.id);
            if(!pin&&!t)return {status:'note_unchanged'};
            const r=await session.saveExerciseNote({workspaceRevision:s.workspaceRevision,exerciseId,
                ...(pin?{noteId:pin.id,noteRevision:pin.revision}:{}),action:t?'save':'delete',text:t,pinned:true});
            if(r?.status&&/unresolved|refus|error/.test(r.status))return {status:'note_not_saved',reason:r.reason??r.status};
            return liveView(s).activeWorkout?liveWithRest(session,await session.read()):{status:'note_saved'};
        },
        discardWorkout:async()=>{
            const r=await liveEvent(session,'discard_workout',{approved:true});
            return r?.status==='training_ready'?{status:'workout_discarded'}:{status:'workout_not_changed',reason:r?.reason??'DISCARD_REFUSED'};
        },
        // The native builder's choices, reviewed and accepted in one call: the
        // host's Create button is the athlete's acceptance. A refused review
        // comes back as is, and nothing is saved.
        createPlanFromChoices:async choices=>{
            if(liftSwapsOf(choices).length)return createWithSwaps(choices,reviewChoices);
            const r=await reviewChoices(withoutSwaps(choices));
            if(r?.status!=='operation_review')return r;
            const quality=programQuality(r.proposal.plan);
            const a=await session.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
            if(a?.status!=='transaction_committed')return a;
            return {...a,quality};
        },
        // What can take a lift's place in the program these choices build.
        creationSwapOptionsFromChoices:({choices,dayId,slotId}={})=>creationSwapOptions(choices,reviewChoices,{dayId,slotId}),
        // The program these choices would create, week by week in planWeeks'
        // shape. Nothing is saved; creating it afterwards builds the same one.
        // The program these choices would create, checked against the program
        // audit's rules (every day, week, block and the cycle together), with
        // the per-week numbers the review screen shows. Nothing is saved.
        // The cycle review screen for these choices (cycle-review.mjs): sets
        // each week, sets by muscle for one week against its range, the lifts
        // behind each number and the audit's notes. Both apps render it as is.
        cycleReviewFromChoices:async ({choices,week=0}={})=>reviewOf(await withSwapsIn(choices,await lookChoices(choices),reviewChoices),week),
        // The same review for a builder draft (the Android builder's request).
        cycleReviewFromDraft:async ({draft,week=0}={})=>reviewOf(await withSwapsIn(draft,await lookDraft(draft),reviewDraft),week),
        // Read-only projections. Existing plan and historical ledgers are immutable.
        planQualityReview:async()=>{
            const plan=(await session.read())?.view?.plan;
            return plan?.weeks?.length?programQuality(plan):{status:'quality_review_unavailable',reason:'PLAN_REQUIRED'};
        },
        planCreditReview:async()=>reviewPlanCredits((await session.read())?.view?.plan),
        creditReviewFromChoices:async choices=>{
            const r=await reviewChoices(choices);
            return r?.status==='operation_review'?reviewPlanCredits(r.proposal.plan):r;
        },
        reviewAdaptiveWeek:readAdaptive,
        ...blockProgressionHost(session,readAdaptive,EXERCISES),
        reviewFrequencyOptions:request=>withRecovery(request,q=>frequencyOptions(q,q.observed,reviewDraft,optimizeDraftWeek)),
        reviewProgramOptions:request=>withRecovery(request,q=>programOptions(q,reviewDraft)),
        reviewWeeklyOptimization:(request,ordinaryReview=null)=>withRecovery(request,async q=>{
            if(q.draft?.state?.kind===1&&q.schedule)return programOptions(q,reviewDraft);
            if(q.schedule&&q.draft?.state?.split==='ppl'&&q.draft.state.days===3&&q.draft.adv?.volumeApproach==='high_volume'){
                const priority=await programOptions({...q,splits:[]},reviewDraft);
                if(priority.draft?.recoverySchedule?.priorityTrial)return priority;
            }
            if(!q.schedule&&!q.blocked.length&&!q.balance&&!q.budgets&&q.draft&&!q.draft.flexibleCurlRecovery&&
                flexibleEligible(q.draft)){
                const recovery={minimumHours:curlInterval(q.observed),revision:(await session.read()).workspaceRevision};
                const twoDraft={...q.draft,flexibleCurlRecovery:recovery};
                const two=await reviewDraft(twoDraft,{ordinaryReview});
                const threeDraft={...q.draft,flexibleCurlRecovery:{...recovery,thirdCurlDay:true}};
                const room=two.flexibleBaseline&&two.proposal.plan.weeks.every(w=>
                    w.audit.ledgers.find(t=>t.id==='direct.biceps')?.actual<FLEXIBLE_PPL_CURL_GOAL*1000);
                const three=room&&q.allowThirdCurlDay!==false&&recovery.minimumHours*3<168?
                    await reviewDraft(threeDraft,{twoDayReview:two}):null;
                const trial=three?.flexibleBaseline?three:two,draft=trial===three?threeDraft:twoDraft;
                if(trial.flexibleBaseline){
                    const original=trial.flexibleBaseline,plan=trial.proposal.plan;
                    const a=reviewPlanCredits(original),b=reviewPlanCredits(plan);
                    const gaps=r=>r.weeks.map(w=>w.directTargets.filter(t=>t.additionalWholeSets>0));
                    const edits=b.weeks.flatMap((w,i)=>w.sessionFit.flatMap(({dayId})=>{
                        const lifts=week=>week.lifts.filter(l=>l.dayId===dayId);
                        const before=lifts(a.weeks[i]),after=lifts(w);
                        return JSON.stringify(before)===JSON.stringify(after)?[]:[{week:w.weekNumber,dayId,before,after}];
                    }));
                    const comparison=comparePlanCredits(original,plan);
                    if(comparison.status==='credit_comparison_ready'&&edits.length)
                        return {status:'weekly_optimization_proposal',draft,edits,comparison,before:gaps(a),after:gaps(b),
                            timing:b.weeks.map(w=>w.sessionFit),blocked:[],mayAutoApply:false,
                            splitFit:{...splitFit(b,Object.keys(q.draft.state.mus).filter(m=>q.draft.state.mus[m]===1)),quality:programQuality(plan,undefined,b)},
                            setupSecondsSaved:plan.weeks.map((w,i)=>{
                                const setup=week=>week.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.setupSeconds,0);
                                return setup(original.weeks[i])-setup(w);
                            }),
                            ...(trial===three?{twoDayAlternative:{draft:twoDraft,
                                weeklyWorkloadChangeToThree:flexibleWorkloadDelta(two.proposal.plan,plan)}}:{}),
                            recovery:{muscle:'biceps',days:trial===three?3:2,minimumHours:recovery.minimumHours,from:'last_performed_workout_finish',
                                enforcedAt:'workout_start'}};
                }
            }
            // The picker already audited this split. Only the recovery-gated
            // alternative can qualify it here. The public optimizer still tries all exchanges.
            return ordinaryReview?null:optimizeDraftWeek(q,reviewDraft);
        }),
        reviewPriorityOptions:request=>{
            if(!request?.draft?.state)return {status:'priority_review_required',reason:'INVALID_PRIORITY_OPTIONS'};
            // Time-dependent default main lifts belong to the original draft.
            const lifts=effectiveBuilderLifts(request.draft),locked=builderMusclePriorities({},lifts);
            if(Array.isArray(request.rotate)&&request.rotate.some(m=>Object.hasOwn(locked,m)))
                return {status:'priority_review_required',reason:'PRIORITY_LIFT_PROTECTED'};
            return withRecovery(request,q=>priorityOptions({...q,draft:lifts?{...request.draft,lifts}:request.draft},reviewDraft));
        },
        reviewPriorityChange:request=>withRecovery(request,q=>prioritize(q,reviewDraft,{blocked:q.blocked,schedule:q.schedule})),
        compareDraftCredits:async({before,after}={})=>{
            const a=await reviewDraft(before);
            if(a?.status!=='operation_review')return a;
            const b=await reviewDraft(after);
            if(b?.status!=='operation_review')return b;
            if(a.screen.workspaceRevision!==b.screen.workspaceRevision)
                return {status:'credit_comparison_unavailable',reason:'WORKSPACE_CHANGED',weeks:[]};
            return comparePlanCredits(a.proposal.plan,b.proposal.plan);
        },
        creditReviewFromDraft:async draft=>{
            const r=await reviewDraft(draft);
            return r?.status==='operation_review'?reviewPlanCredits(r.proposal.plan):r;
        },
        auditPlanFromDraft:async draft=>{
            const r=await reviewDraft(draft);
            if(r?.status!=='operation_review')return r;
            const share=r.proposal.transition?.coverageSharePermille;
            const plan=r.proposal.plan,constrained=r.proposal.transition?.constrainedSessionReview??(share?{coverageSharePermille:share}:null);
            const audit=auditProgram(plan,EXERCISES,{constrained});
            return {...audit,quality:programQuality(plan,constrained?undefined:audit)};
        },
        auditPlanFromChoices:async choices=>{
            const r=await reviewChoices(choices);
            if(r?.status!=='operation_review')return r;
            const share=r.proposal.transition?.coverageSharePermille;
            const plan=r.proposal.plan,constrained=r.proposal.transition?.constrainedSessionReview??(share?{coverageSharePermille:share}:null);
            const audit=auditProgram(plan,EXERCISES,{constrained});
            return {...audit,quality:programQuality(plan,constrained?undefined:audit)};
        },
        previewPlanFromChoices:async choices=>{
            if(liftSwapsOf(choices).length)return previewWithSwaps(choices,reviewChoices);
            const r=await lookChoices(choices);
            if(r?.status!=='operation_review')return r;
            const plan=r.proposal.plan;
            return {...planWeeks({...r.screen,status:'training_screen_ready',view:{...r.screen.view,plan,nextSession:null,activeWorkout:null}}),status:'plan_preview_ready',quality:programQuality(r.proposal.plan)};
        }
    };
    return {
        // call(method, argJson) → JSON text {result, saved?}. saved is the
        // envelope to persist when the call committed a change.
        async call(method,argJson){
            saved=null;
            let arg;
            try{arg=argJson===undefined||argJson===null||argJson===''?undefined:JSON.parse(argJson);}catch{return JSON.stringify({error:'INVALID_ARGUMENT_JSON'});}
            const fn=Object.hasOwn(helpers,method)?helpers[method]:typeof session[method]==='function'&&!method.startsWith('_')?session[method]:null;
            if(!fn)return JSON.stringify({error:'UNKNOWN_ENGINE_METHOD',method});
            try{
                const result=await fn(arg);
                return JSON.stringify(saved===null?{result}:{result,saved});
            }catch(error){
                return JSON.stringify({error:error?.code??'ENGINE_CALL_FAILED',message:String(error?.message??error).slice(0,400),...(saved===null?{}:{saved})});
            }
        },
        created:()=>created,
        methods:()=>[...Object.keys(helpers),...Object.keys(session).filter(k=>typeof session[k]==='function')].sort()
    };
}

// Strict audit findings and preferred direct work are separate. A lack
// of spare minutes can excuse a preference miss, never erase the gap.
export function programQuality(plan,audit=auditProgram(plan,EXERCISES),credits=reviewPlanCredits(plan)){
    const priorities=new Set(plan.preferences?.focus??[]);
    for(const [m,p] of Object.entries(plan.preferences?.musclePriorities??{}))
        if(['high','primary','specialization'].includes(p))priorities.add(m);
    const gaps=[],unknown=[];
    let checked=0;
    for(const w of credits.weeks){
        if(!['hypertrophy_accumulation','mixed_accumulation'].includes(w.phase))continue;
        for(const muscle of priorities){
            const t=w.directTargets.find(x=>x.muscle===muscle);
            if(!t||!(t.preferred>0)||t.additionalWholeSets===null){
                unknown.push({week:w.weekNumber,muscle});continue;
            }
            checked++;
            if(t.additionalWholeSets>0)gaps.push({week:w.weekNumber,muscle,direct:t.direct,
                preferred:t.preferred,missing:t.additionalWholeSets});
        }
    }
    const rules=[...new Set(audit.violations.map(v=>v.rule))];
    const incomplete=credits.status!=='credit_review_ready'||!credits.weeks.length||
        credits.weeks.length!==plan.weeks.length||credits.weeks.some(w=>w.unknown.length||!w.sessionFit.length||
            w.sessionFit.some(d=>d.withinTime!==true));
    return {strictAudit:rules.length?'failed':incomplete?'unverified':'passed',rules,
        priorityStatus:gaps.length?'shortfall':incomplete||unknown.length?'unverified':checked?'met':'not_applicable',
        checked,gaps,unknown};
}
