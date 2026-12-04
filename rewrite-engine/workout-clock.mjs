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
        int(s.timer.startedAt,1,s.lastEventAt)&&int(s.timer.deadline,s.timer.startedAt,Number.MAX_SAFE_INTEGER));
const fail=reason=>({status:'workout_clock_unresolved',reason,remainingSeconds:null,mayAutoApply:false});
export const timerIdentity=s=>s.timer?JSON.stringify([s.timer.sourceRowId,s.timer.startedAt,s.timer.deadline,
    s.timer.executionGroupId??null]):null;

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
    return {status:'workout_clock_ready',logicalNow,elapsedMs:elapsed,
        remainingSeconds:state.timer?Math.max(0,Math.ceil((state.timer.deadline-logicalNow)/1000)):null,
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
    const at=Math.max(state.lastEventAt,sample.wallMs);
    const remainingMs=state.timer?Math.max(0,state.timer.deadline-state.lastEventAt):0;
    if(!int(remainingMs,0,900000)||!int(at,1,Number.MAX_SAFE_INTEGER-900000))
        return fail('CLOCK_RECOVERY_RANGE');
    return {status:'workout_clock_recovery_review',policyVersion:'clock-recovery-v1',
        workoutId:state.workoutId,revision:state.revision,reason,choice,at,
        timerIdentity:timerIdentity(state),remainingMs,previousEventAt:state.lastEventAt,
        sample:structuredClone(sample),measuredElapsedTime:false,mayAutoApply:false};
}
