// Adapter-independent elapsed clock contract. Platform supplies wall time
// and a trustworthy monotonic timebase identity (e.g. a boot-scoped ID).
// No timer tick writes, no background intervals, no mutation of history.
// The anchor belongs to a specific persisted workout revision.
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const validSample=s=>s&&key(s.timebaseId)&&int(s.wallMs,1,Number.MAX_SAFE_INTEGER-900000)&&
    int(s.elapsedMs,0,Number.MAX_SAFE_INTEGER-900000);
const validState=s=>s?.status==='active'&&key(s.workoutId)&&int(s.revision,0,5000)&&
    int(s.lastEventAt,1,Number.MAX_SAFE_INTEGER-900000)&&
    (!s.timer||(key(s.timer.sourceRowId)||typeof s.timer.sourceRowId==='string')&&
        int(s.timer.startedAt,1,s.lastEventAt)&&int(s.timer.deadline,s.timer.startedAt,Number.MAX_SAFE_INTEGER)&&
        (s.timer.control===undefined||(int(s.timer.control?.maximumMs,1,900000)&&
            (s.timer.control.pausedRemainingMs===null||int(s.timer.control.pausedRemainingMs,1,s.timer.control.maximumMs))&&
            int(s.timer.control.revision,1,s.revision))));
const fail=reason=>({status:'workout_clock_unresolved',reason,remainingSeconds:null,mayAutoApply:false});
// Preserve legacy anchor identity byte-for-byte; new controlled timers carry
// a replayed generation so even same-timestamp pause/resume cannot revive an alert.
export const timerIdentity=s=>s.timer?JSON.stringify([s.timer.sourceRowId,s.timer.startedAt,s.timer.deadline,
    s.timer.executionGroupId??null,...(s.timer.control?[s.timer.control]:[])]):null;
export const restRemainingMs=(timer,at)=>timer?timer.control?.pausedRemainingMs??Math.max(0,timer.deadline-at):0;

// Capture the clock observation paired with a committed event, not a
// later observation at arbitrary UI mount time. The adapter persists the
// anchor atomically alongside that event's workspace replacement.
export function captureWorkoutClock(state,sample){
    if(!validState(state)||!validSample(sample))return fail('INVALID_WORKOUT_CLOCK_SAMPLE');
    return {status:'workout_clock_anchor',anchor:{policyVersion:'elapsed-workout-clock-v1',
        workoutId:state.workoutId,revision:state.revision,lastEventAt:state.lastEventAt,
        timerIdentity:timerIdentity(state),timebaseId:sample.timebaseId,wallMs:sample.wallMs,
        elapsedMs:sample.elapsedMs}};
}
export const RECOVERED_GAP_MAX_MS=30*60000;
// Duration is a read model of the same ordered workout events. No separate
// persisted stopwatch or tick writes. Recovery counts the gap since the last
// committed event by the wall clock, at most RECOVERED_GAP_MAX_MS, and marks the
// duration as estimated; reset begins a new measurement epoch.
export function projectWorkoutDuration(state,logicalNow){
    if(!state||!Array.isArray(state.events)||!int(state.issuedAt,1,Number.MAX_SAFE_INTEGER)||
        !int(logicalNow,state.issuedAt,Number.MAX_SAFE_INTEGER))return null;
    let at=state.issuedAt,ms=0,paused=false,incomplete=false,finished=false;
    for(const event of state.events){
        if(finished)break;
        if(!int(event.at,at,logicalNow))return null;
        if(event.type==='recover_clock'){
            // Reopened after the app was closed: the wall clock says how long, up to
            // half an hour (a closed phone mid-workout). It stays marked as estimated.
            if(!paused){incomplete=true;ms+=Math.min(event.at-at,RECOVERED_GAP_MAX_MS);}
        }else if(!paused)ms+=event.at-at;
        at=event.at;
        if(event.type==='pause_workout_duration'){if(paused)return null;paused=true;}
        if(event.type==='resume_workout_duration'){if(!paused)return null;paused=false;}
        if(event.type==='reset_workout_duration'){ms=0;incomplete=false;}
        if(event.type==='finish')finished=true;
    }
    if(!paused&&!finished)ms+=logicalNow-at;
    if(!int(ms,0,Number.MAX_SAFE_INTEGER))return null;
    return {durationMs:ms,durationPaused:paused,durationIncomplete:incomplete};
}

export function projectWorkoutClock(state,anchor,sample){
    if(!validState(state)||!validSample(sample)||anchor?.policyVersion!=='elapsed-workout-clock-v1'||
        !validSample(anchor))return fail('INVALID_WORKOUT_CLOCK_SAMPLE');
    if(anchor.workoutId!==state.workoutId||anchor.revision!==state.revision||
        anchor.lastEventAt!==state.lastEventAt||anchor.timerIdentity!==timerIdentity(state))
        return fail('STALE_WORKOUT_CLOCK_ANCHOR');
    if(anchor.timebaseId!==sample.timebaseId)return fail('CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED');
    if(sample.elapsedMs<anchor.elapsedMs)return fail('MONOTONIC_CLOCK_ROLLBACK');
    const elapsed=sample.elapsedMs-anchor.elapsedMs,logicalNow=anchor.lastEventAt+elapsed;
    if(!int(logicalNow,state.lastEventAt,Number.MAX_SAFE_INTEGER-900000))return fail('WORKOUT_CLOCK_RANGE');
    const wallDelta=sample.wallMs-anchor.wallMs,driftMs=wallDelta-elapsed;
    const duration=projectWorkoutDuration(state,logicalNow);
    if(!duration)return fail('WORKOUT_DURATION_REPLAY_UNRESOLVED');
    return {status:'workout_clock_ready',logicalNow,elapsedMs:elapsed,...duration,
        remainingSeconds:state.timer?Math.ceil(restRemainingMs(state.timer,logicalNow)/1000):null,
        ...(state.timer?.control?{paused:state.timer.control.pausedRemainingMs!==null}:{}),
        wallDiscontinuity:Math.abs(driftMs)>2000,wallDriftMs:driftMs,
        timerIdentity:timerIdentity(state),mayAutoApply:false};
}

// Explicit recovery when elapsed continuity is unavailable. Never count
// the unknown interval as measured rest. Restart only the remaining
// countdown at the last committed event, or explicitly dismiss it.
export function reviewWorkoutClockRecovery(state,anchor,sample,choice){
    if(!validState(state)||!validSample(sample)||!['restart_remaining','dismiss_countdown'].includes(choice))
        return fail('INVALID_CLOCK_RECOVERY_REQUEST');
    let reason='LEGACY_CLOCK_ANCHOR_MISSING';
    if(anchor!==undefined){
        const projection=projectWorkoutClock(state,anchor,sample);
        if(projection.status==='workout_clock_ready')return fail('CLOCK_CONTINUITY_ALREADY_AVAILABLE');
        reason=projection.reason;
        if(!['CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED','MONOTONIC_CLOCK_ROLLBACK'].includes(reason))
            return fail(reason);
    }
    if(choice==='dismiss_countdown'&&state.rows.some(r=>r.kind==='extension'&&r.status==='pending'))
        return fail('PENDING_EXTENSION_REST_REQUIRES_RESTART');
    if(choice==='dismiss_countdown'&&state.timer?.executionGroupId&&state.timer.nextRowId)
        return fail('PENDING_GROUP_REST_REQUIRES_RESTART');
    const at=Math.max(state.lastEventAt,sample.wallMs);
    const remainingMs=restRemainingMs(state.timer,state.lastEventAt);
    if(!int(remainingMs,0,900000)||!int(at,1,Number.MAX_SAFE_INTEGER-900000))
        return fail('CLOCK_RECOVERY_RANGE');
    return {status:'workout_clock_recovery_review',policyVersion:'clock-recovery-v1',
        workoutId:state.workoutId,revision:state.revision,reason,choice,at,
        timerIdentity:timerIdentity(state),remainingMs,previousEventAt:state.lastEventAt,
        sample:structuredClone(sample),measuredElapsedTime:false,mayAutoApply:false};
}

// A timer alert is a derived platform effect, not a completed set or
// proof of rest. Identity remains stable across unrelated workout edits
// and differs after undo/recomplete, adjustments, or clock recovery.
export function reviewRestAlert(state,anchor,sample){
    const projected=projectWorkoutClock(state,anchor,sample);
    if(projected.status!=='workout_clock_ready')
        return {status:'rest_alert_unresolved',reason:projected.reason,alert:null};
    if(!state.timer||state.timer.control?.pausedRemainingMs>0)return {status:'rest_alert_idle',alert:null};
    const t=state.timer;
    // An acknowledgement is scoped to this exact alert generation,
    // never to the exercise alone. OS delivery is an external effect.
    const deadlineElapsedMs=Math.max(0,anchor.elapsedMs+(t.deadline-anchor.lastEventAt));
    if(!int(deadlineElapsedMs,0,Number.MAX_SAFE_INTEGER))return {status:'rest_alert_unresolved',reason:'REST_ALERT_CLOCK_RANGE',alert:null};
    const id=JSON.stringify([state.workoutId,timerIdentity(state),t.nextRowId??null,
        sample.timebaseId,deadlineElapsedMs]);
    return {status:projected.remainingSeconds===0?'rest_alert_due':'rest_alert_pending',
        alert:{id,workoutId:state.workoutId,sourceRowId:t.sourceRowId,startedAt:t.startedAt,
            deadline:t.deadline,timebaseId:sample.timebaseId,deadlineElapsedMs,
            executionGroupId:t.executionGroupId??null,nextRowId:t.nextRowId??null},
        remainingSeconds:projected.remainingSeconds,observedRestDuration:false};
}

// Wire-shape validation for the platform alarm bridge (web or native).
// A structurally valid alert is not independently authoritative: callers
// must derive it from replayed state and a trusted monotonic observation.
// Recompute the identity rather than trusting a serialized callback ID.
function validRestAlertWire(alert){
    if(!alert||!key(alert.workoutId)||!key(alert.timebaseId)||
        typeof alert.sourceRowId!=='string'||!alert.sourceRowId||
        !int(alert.startedAt,1,Number.MAX_SAFE_INTEGER)||!int(alert.deadline,alert.startedAt,Number.MAX_SAFE_INTEGER)||
        !int(alert.deadlineElapsedMs,0,Number.MAX_SAFE_INTEGER)||
        typeof alert.id!=='string'||alert.id.length>16384)return false;
    try{
        const id=JSON.parse(alert.id),timer=JSON.parse(id[1]);
        if(!Array.isArray(id)||id.length!==5||!Array.isArray(timer)||![4,5].includes(timer.length)||
            timer[0]!==alert.sourceRowId||timer[1]!==alert.startedAt||timer[2]!==alert.deadline||
            timer[3]!==(alert.executionGroupId??null))return false;
        return alert.id===JSON.stringify([alert.workoutId,JSON.stringify(timer),alert.nextRowId??null,
            alert.timebaseId,alert.deadlineElapsedMs]);
    }catch{return false;}
}
function validRestAlertReviewWire(review){
    if(!review)return false;
    if(['rest_alert_idle','rest_alert_unresolved'].includes(review.status))return review.alert==null;
    return ['rest_alert_pending','rest_alert_due'].includes(review.status)&&validRestAlertWire(review.alert)&&
        review.observedRestDuration===false&&int(review.remainingSeconds,review.status==='rest_alert_due'?0:1,
            review.status==='rest_alert_due'?0:Number.MAX_SAFE_INTEGER);
}
// Reconcile a single OS alarm slot against the latest replayed intent.
// Unknown clock continuity cancels stale scheduling. The platform must
// use the stable alert identity as an idempotency/replacement key.
export function reconcileRestAlert(review,previous,acknowledgedId){
    const current=review?.alert;
    if(!validRestAlertReviewWire(review)){
        // If an OS alarm was retained, remove it on bad current input.
        // Never schedule/deliver from malformed serialized data.
        return {status:'rest_alert_reconciliation_unresolved',reason:'REST_ALERT_WIRE_INVALID',
            cancelAlertId:typeof previous?.id==='string'&&previous.id?previous.id:null,
            schedule:null,dueAlert:null,activeAlert:null};
    }
    // A retained platform record is not proof of a valid scheduled alarm.
    // Repair a corrupted record even if its ID happens to match.
    const same=validRestAlertWire(previous)&&current&&previous.id===current.id&&previous.timebaseId===current.timebaseId;
    return {status:'rest_alert_reconciliation',cancelAlertId:!same&&typeof previous?.id==='string'&&previous.id?previous.id:null,
        schedule:review.status==='rest_alert_pending'&&!same?structuredClone(current):null,
        dueAlert:review.status==='rest_alert_due'&&current.id!==acknowledgedId?structuredClone(current):null,
        activeAlert:current?structuredClone(current):null};
}

export function acknowledgeRestAlert(review,alertId,previousId){
    if(review?.status!=='rest_alert_due'||!validRestAlertReviewWire(review)||review.alert.id!==alertId)
        return {status:'rest_alert_ack_unresolved',reason:'STALE_OR_EARLY_REST_ALERT'};
    if(previousId===alertId)return {status:'rest_alert_ack_ready',reason:'ALREADY_ACKNOWLEDGED',acknowledgedId:alertId};
    return {status:'rest_alert_ack_ready',reason:'REST_ALERT_ACKNOWLEDGED',acknowledgedId:alertId};
}


// The app closed and came back within a normal rest: a phone drops a page
// between sets all the time, and the lifter kept training. A long gap, or a
// clock that can't say how long it was, still counts as an interruption.
const REOPENED_CLOCK_SLACK_MS=60000;
function reopenedWithinWorkout(event){
    const q=event.recovery,gap=q?.sample?.wallMs-q?.previousEventAt;
    return q?.reason!=='LEGACY_CLOCK_ANCHOR_MISSING'&&gap>=-REOPENED_CLOCK_SLACK_MS&&gap<=RECOVERED_GAP_MAX_MS;
}
// Derive interruption evidence from the replayed event order. Recovery between
// actual sets of a slot is not comparable continuous work, unless the app was
// only reopened (above). Recovery before its first set or after its last set
// is not by itself evidence that the slot was interrupted. Drop sets and
// myo-reps run on timed rests, so their reviews ask for anyGap.
export function clockInterruptedExposure(state,slotId,{anyGap=false}={}){
    const rowIds=new Set(state.rows.filter(r=>r.identity.slotId===slotId&&
        ['working','extension'].includes(r.kind)&&r.status==='performed').map(r=>r.id));
    const finalCompletions=new Map();
    for(const [i,e] of state.events.entries()){
        if(!rowIds.has(e.rowId))continue;
        if(e.type==='complete')finalCompletions.set(e.rowId,i);
        if(e.type==='undo')finalCompletions.delete(e.rowId);
    }
    const positions=[...finalCompletions.values()];
    if(positions.length<2)return false;
    const first=Math.min(...positions),last=Math.max(...positions);
    return state.events.some((e,i)=>e.type==='recover_clock'&&i>first&&i<last&&(anyGap||!reopenedWithinWorkout(e)));
}
