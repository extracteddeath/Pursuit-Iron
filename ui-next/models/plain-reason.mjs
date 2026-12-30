// What to say when the engine refuses something and the screen has no words of
// its own for the reason. The usual causes read as plain advice. Anything else
// says that something stopped it, and keeps the code for a problem report.
const KNOWN=[
    [/PERSISTENCE_RESULT_UNKNOWN$|PERSISTENCE_UNKNOWN$|QUOTA/,'your browser couldn’t store it. Free up some space and try again'],
    [/^TRAINING_COMMAND_PENDING$/,'the last change is still being saved. Try again in a moment'],
    [/^ACTIVE_WORKOUT_USES_THIS_EQUIPMENT$/,'the workout you have open uses it. Everything else in the gym can change now'],
    [/^ACTIVE_WORKOUT|ACTIVE_WORKOUT_(LOCK|REQUIRED_FINISH)|INACTIVE_.*WORKSPACE_REQUIRED$|WORKOUT_GYM_SETTINGS_LOCK/,'finish or discard the workout you have open first'],
    [/STALE_OR_ACTIVE$/,'something changed in the meantime, or a workout is open. Close this and try again'],
    [/STALE|INVALIDATED$|^CONCURRENT_WORKSPACE_CHANGE$/,'something changed in the meantime. Close this and try again'],
    [/OWNERSHIP_REQUIRED$|LEASE_REQUIRED$/,'Pursuit Iron is open in another tab or window. Use that one, or close it'],
    [/CLOCK_REVIEW_REQUIRED|CLOCK_TIMEBASE_CHANGED/,'the workout’s clock is catching up. Try again'],
    [/DOSE_OR_TIME_REFUSED$/,'it doesn’t fit today’s sets, time or barbell lifts. Try another'],
    [/^CONTINUOUS_PLAN_REQUIRED$/,'this needs an Auto Coach plan'],
    [/^UI_EXCEPTION$/,'this screen ran into a problem. Go back and try again']
];
const lower=code=>String(code??'').toLowerCase().replace(/_/g,' ');
export function plainReason(code){
    const text=String(code??'');
    if(!/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(text))return lower(text);
    return KNOWN.find(([pattern])=>pattern.test(text))?.[1]??
        'something stopped it. If it keeps happening, report it in Help and about ('+lower(text)+')';
}
