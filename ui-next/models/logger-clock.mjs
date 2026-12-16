// Display-only binding for the existing Workout board. Never use wall time
// to infer measured rest or session duration after a clock discontinuity.
import {projectWorkoutDuration,timerIdentity,restRemainingMs} from '../../rewrite-engine/workout-clock.mjs';
export function loggerClockValues(active,workspaceRevision,projection){
    const timer=active?.timer;
    const ready=!!active&&projection?.status==='workout_clock_ready'&&
        projection.workspaceRevision===workspaceRevision&&projection.workoutRevision===active.revision&&
        projection.timerIdentity===timerIdentity(active)&&Number.isFinite(projection.logicalNow)&&
        projection.logicalNow>=active.lastEventAt&&Number.isFinite(projection.durationMs);
    const at=ready?projection.logicalNow:active?.lastEventAt;
    const duration=ready?projection:projectWorkoutDuration(active,at);
    const pausedRest=timer?.control?.pausedRemainingMs!=null;
    const left=timer?(pausedRest?restRemainingMs(timer,at):timer.deadline-at)/1000:0;
    const maximum=timer?(timer.control?.maximumMs??timer.deadline-timer.startedAt)/1000:0;
    const progress=timer&&maximum>0?Math.max(0,Math.min(1,1-left/maximum)):0;
    return {ready,elapsedS:(duration?.durationMs??0)/1000,paused:!!duration?.durationPaused,
        incomplete:!ready||!!duration?.durationIncomplete,left:Number.isFinite(left)?left:0,
        over:!!timer&&ready&&!pausedRest&&left<=0,progress};
}
