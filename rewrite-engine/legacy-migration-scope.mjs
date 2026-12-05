import {verifyLegacyCapture,verifyLegacyCycleCapture} from './legacy-capture.mjs';
import {fingerprint} from './plan-operations.mjs';

const fail=(reason,detail=null)=>({status:'legacy_migration_scope_unresolved',reason,detail,proposal:null});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;

// Migration is a prospective suffix operation, not a way to recalculate
// history. The active block is evidence of a lower protection boundary,
// not proof that previous training was completed. Require a reviewed
// current-week pointer from the caller; never guess it from wall time.
// This envelope describes eligibility only, not an executable migration.
export async function reviewLegacyMigrationScope(capture,current,request={}){
    try{
        const cycle=capture?.status==='legacy_cycle_capture_ready';
        const verified=await (cycle?verifyLegacyCycleCapture:verifyLegacyCapture)(capture,current);
        if(verified.status!=='legacy_capture_verified')return fail('LEGACY_CAPTURE_NOT_CURRENT',verified);
        const p=capture.packet,source=p.source;
        const activeBlock=cycle?p.activeBlock:0;
        const activeWeeks=p.weeks.filter(w=>!cycle||w.blockIndex===activeBlock);
        if(!activeWeeks.length||!int(request.currentWeekIndex,1,activeWeeks.length))
            return fail('REVIEWED_CURRENT_WEEK_REQUIRED');
        const weeks=p.weeks.map((w,i)=>({absoluteWeek:i+1,programId:cycle?w.blockId:p.programId,
            blockIndex:cycle?w.blockIndex:0,weekIndex:w.weekIndex,phase:w.phase,
            workingSets:w.workingSets,locked:w.locked,locks:structuredClone(w.locks),
            protectedSlots:w.sessions.flatMap(s=>s.exercises.filter(e=>e.protected).map(e=>({
                dayId:s.dayId,slotId:e.slotId,exerciseId:e.exerciseId,resolvedCell:structuredClone(e.resolvedCell),
                projectedPrescription:structuredClone(e.projectedPrescription)})))}));
        const pointer=weeks.find(w=>w.blockIndex===activeBlock&&w.weekIndex===request.currentWeekIndex);
        if(!pointer)return fail('REVIEWED_CURRENT_WEEK_REQUIRED');
        // Preserve current week in full even if no activity exists yet.
        // Later recorded activity extends the protected prefix; gaps never
        // become eligible simply because an old history entry is missing.
        // An explicitly reviewed, wholly unstarted current week can move
        // with its exact saved prescription. Never omit it merely because
        // the legacy cursor calls it current. Any activity at or beyond
        // that boundary (including skips) retains the original protection.
        const mode=request.currentWeekMode;
        if(mode!==undefined&&mode!=='include_unstarted')return fail('INVALID_CURRENT_WEEK_MIGRATION_MODE');
        if(mode==='include_unstarted'&&weeks.some(w=>w.absoluteWeek>=pointer.absoluteWeek&&w.locked))
            return fail('CURRENT_OR_LATER_WEEK_HAS_LEGACY_ACTIVITY');
        const cutoff=Math.max(pointer.absoluteWeek-(mode==='include_unstarted'?1:0),...weeks.filter(w=>w.locked).map(w=>w.absoluteWeek));
        const finished=cycle&&source.cycle.done===true;
        const boundary=finished?weeks.length:cutoff;
        const immutable=weeks.filter(w=>w.absoluteWeek<=boundary);
        const eligible=weeks.filter(w=>w.absoluteWeek>boundary);
        if(!eligible.length)return {status:'legacy_migration_no_future_scope',
            reason:'NO_UNISSUED_FUTURE_WEEKS',protectedThrough:boundary,mayApply:false,proposal:null};
        const requested=request.scopeAbsoluteWeeks??eligible.map(w=>w.absoluteWeek);
        if(!Array.isArray(requested)||requested.length!==eligible.length||
            requested.some((n,i)=>n!==eligible[i].absoluteWeek))
            return fail('MIGRATION_REQUIRES_COMPLETE_FUTURE_SUFFIX',{
                protectedThrough:boundary,eligible:eligible.map(w=>w.absoluteWeek)});
        const proposal={schemaVersion:1,sourceFingerprint:p.sourceFingerprint,
            captureFingerprint:capture.captureFingerprint,sourceId:cycle?p.cycleId:p.programId,
            currentWeekIndex:request.currentWeekIndex,activeBlock,protectedThrough:boundary,
            ...(mode!==undefined?{currentWeekMode:mode}:{}),
            immutable,eligible,mayApply:false};
        return {status:'legacy_migration_scope_review',proposal,
            scopeFingerprint:await fingerprint(proposal),mayApply:false};
    }catch(error){return fail('LEGACY_MIGRATION_SCOPE_FAILED',String(error?.message??error));}
}
