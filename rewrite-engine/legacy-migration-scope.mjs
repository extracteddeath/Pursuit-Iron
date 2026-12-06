import {verifyLegacyCapture,verifyLegacyCycleCapture} from './legacy-capture.mjs';
import {fingerprint} from './plan-operations.mjs';
import {nextSessionCursor} from '../modules/engine-api.js';
import {completedHistorySets,historyNumber} from '../modules/next-engine/history-contract.js';

const fail=(reason,detail=null)=>({status:'legacy_migration_scope_unresolved',reason,detail,proposal:null});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;

// Explicit calendar-only continuity: these are recorded legacy resolutions,
// never rewrite receipts. Require a unique, contiguous prefix of the saved
// day order and agreement with the incumbent's real next-session cursor.
// Out-of-order schedules, repeated passes, ambiguous dates or issued work
// require a separate review rather than guesses.
function partialWeekBoundary(p,program,pointer,request){
    if(request.percentageBindings!==undefined||program.config?.percentScheme||
        typeof request.currentWeekTimeZone!=='string'||!request.currentWeekTimeZone)
        return fail('PARTIAL_WEEK_ORDINARY_LOCAL_DATE_REVIEW_REQUIRED');
    let formatter;
    try{formatter=new Intl.DateTimeFormat('en-CA',{timeZone:request.currentWeekTimeZone,
        year:'numeric',month:'2-digit',day:'2-digit'});}catch{return fail('PARTIAL_WEEK_LOCAL_DATE_REVIEW_REQUIRED');}
    const dateOf=at=>{
        if(!int(at,1,8640000000000000))return null;
        const parts=Object.fromEntries(formatter.formatToParts(at).map(x=>[x.type,x.value]));
        const date=parts.year+'-'+parts.month+'-'+parts.day;
        return /^\d{4}-\d{2}-\d{2}$/.test(date)?date:null;
    };
    const history=p.source.history.filter(r=>r.programId===program.id);
    const skips=(program.skips??[]).map(r=>({weekIndex:r.week,dayId:r.dayId,date:r.at,skipped:true}));
    const records=[...history,...skips];
    if(records.some(r=>!int(r.weekIndex,1,104)||!int(r.date,1,8640000000000000)||
        !program.days.some(d=>d.id===r.dayId))||
        p.source.issuedSessions.some(r=>r.programId===program.id&&r.weekIndex>=pointer.weekIndex))
        return fail('PARTIAL_WEEK_ACTIVITY_AMBIGUOUS');
    const chronology=[...records].sort((x,y)=>x.date-y.date);
    if(chronology.some((r,i)=>i>0&&(r.date===chronology[i-1].date||r.weekIndex<chronology[i-1].weekIndex)))
        return fail('PARTIAL_WEEK_REPEATED_OR_AMBIGUOUS_PASS');
    const relevant=chronology.filter(r=>r.weekIndex===pointer.weekIndex),seen=new Set();
    const order=p.weeks[pointer.absoluteWeek-1].sessions.map(s=>s.dayId),resolutions=[];
    if(!relevant.length||relevant.length>=order.length||relevant.some((r,i)=>r.dayId!==order[i]))
        return fail('PARTIAL_WEEK_NONCONTIGUOUS_ACTIVITY');
    for(const r of relevant){
        const date=dateOf(r.date);
        if(!date||seen.has(r.dayId)||(!r.skipped&&(typeof r.id!=='string'||!r.id||r.id.length>120||!r.perf||
            typeof r.perf!=='object'||!Object.values(r.perf).some(e=>completedHistorySets(e).some(s=>historyNumber(s.w)!==null&&historyNumber(s.w)>=0)))))
            return fail('PARTIAL_WEEK_RECORDED_SESSION_REQUIRED');
        seen.add(r.dayId);
        resolutions.push({dayId:r.dayId,kind:r.skipped?'recorded_skip':'legacy_logged',
            date,recordedAt:r.date,...(r.skipped?{}:{legacyRecordId:r.id})});
    }
    const cursor=nextSessionCursor(program,p.source.history);
    if(cursor.weekIndex!==pointer.weekIndex||program.days[cursor.dayIndex]?.id!==order[relevant.length])
        return fail('PARTIAL_WEEK_CURSOR_MISMATCH');
    return {status:'partial_week_boundary_ready',boundary:{schemaVersion:1,programId:program.id,
        absoluteWeek:pointer.absoluteWeek,weekIndex:pointer.weekIndex,timeZone:request.currentWeekTimeZone,
        resolutions,nextDayId:order[relevant.length],pendingDayIds:order.slice(relevant.length),
        replayVerified:false,mayAuthorizeLoad:false}};
}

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
        if(mode!==undefined&&!['include_unstarted','include_remaining'].includes(mode))return fail('INVALID_CURRENT_WEEK_MIGRATION_MODE');
        let partial=null;
        if(mode==='include_remaining'){
            if(weeks.some(w=>w.absoluteWeek>pointer.absoluteWeek&&w.locked))return fail('LATER_WEEK_HAS_LEGACY_ACTIVITY');
            const active=cycle?source.programs.find(p=>p.id===pointer.programId):source.program;
            partial=partialWeekBoundary(p,active,pointer,request);
            if(partial.status!=='partial_week_boundary_ready')return partial;
        }
        if(mode==='include_unstarted'&&weeks.some(w=>w.absoluteWeek>=pointer.absoluteWeek&&w.locked))
            return fail('CURRENT_OR_LATER_WEEK_HAS_LEGACY_ACTIVITY');
        const cutoff=Math.max(pointer.absoluteWeek-(mode!==undefined?1:0),...weeks.filter(w=>w.locked&&
            !(partial&&w.absoluteWeek===pointer.absoluteWeek)).map(w=>w.absoluteWeek));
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
            ...(partial?{currentWeekBoundary:partial.boundary}:{}),
            immutable,eligible,mayApply:false};
        return {status:'legacy_migration_scope_review',proposal,
            scopeFingerprint:await fingerprint(proposal),mayApply:false};
    }catch(error){return fail('LEGACY_MIGRATION_SCOPE_FAILED',String(error?.message??error));}
}
