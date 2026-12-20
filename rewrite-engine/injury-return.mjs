import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {readInjuryJournal,INJURY_REGIONS} from './injury-journal.mjs';
import {compileInjuryCatalogProjection} from './injury-catalog.mjs';
import {verifyInjuryAdjustmentHistory} from './injury-adjustment.mjs';
import {resolveLoadInventory,loadHundredths} from './load-inventory.mjs';

const fail=reason=>({status:'injury_return_unresolved',reason});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const same=(a,b)=>['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const positive=n=>Number.isFinite(n)&&n>0;
const adverse=a=>a?.pain||a?.interrupted||a?.nonComparable||a?.techniqueBreakdown;
// This is a bounded athlete-selected calibration, not medical clearance.
// No source pain-based load estimate, no automatic return to pre-injury load.
export function reviewInjuryReturnLoad({workspace,plan,week,session,identity,context,inventory,load,issuedAt,sessionId,referenceId}={}){
    if(!workspace||workspace.activeWorkout||!verifyInjuryAdjustmentHistory(workspace)||
        !plan||!week||!session||!['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation'].includes(context?.phase)||
        !['double','dynamic','linear'].includes(context.method)||context.straightCurve||!positive(load))
        return fail('EXACT_INJURY_RETURN_SCOPE_REQUIRED');
    const stock=resolveLoadInventory(inventory),selected=loadHundredths(load);
    if(stock.status!=='inventory_ready'||!selected||!stock.loads.includes(selected))return fail('EXACT_INJURY_RETURN_STOCK_REQUIRED');
    const matching=(workspace.coachingReceipts??[]).filter(r=>same(r.identity,identity)&&r.unit===stock.unit)
        .sort((a,b)=>b.completedAt-a.completedAt);
    const source=matching[0];
    if(!source||source.receiptId!==referenceId||matching[1]?.completedAt===source.completedAt||
        source.planId!==plan.id||source.dayId!==session.dayId||source.completedAt>=issuedAt||
        issuedAt-source.completedAt>42*86400000||!eq(source.progressionContext,context)||source.mixedEquipment||
        source.shortened||source.temporarySession||source.temporaryLoad||source.interruptionReturn||source.manualEffort||
        source.strengthScheme||source.percentageProtocol||source.legacyPercentage||source.timeLimitedSession)
        return fail('LATEST_EXACT_INJURY_EXPOSURE_REQUIRED');
    const matches=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===source.workoutId);
    const replay=matches.length===1?restoreWorkout(matches[0]):null;
    if(replay?.status!=='session_ready'||replay.state.status!=='finished'||!eq(replay.state,matches[0]))
        return fail('INJURY_RETURN_REPLAY_REQUIRED');
    const state=replay.state,derived=workoutReceipts(state);
    if(derived.status!=='receipts_ready'||!['receipts','extensionReceipts','warmupReceipts'].every(k=>eq(derived[k],
        (workspace[k==='receipts'?'coachingReceipts':k]??[]).filter(r=>r.workoutId===source.workoutId))))
        return fail('INJURY_RETURN_RECEIPTS_REQUIRED');
    const issued=state.issuance.exercises.find(e=>same(e.identity,identity));
    const rows=state.rows.filter(r=>same(r.identity,identity)&&r.kind==='working');
    const protectedRows=rows.filter(r=>r.injuryLoadProtection);
    const sourceEventIds=[...new Set(protectedRows.map(r=>r.injuryLoadProtection))];
    if(!issued||!['hypertrophy_compound','hypertrophy_isolation'].includes(issued.role)||issued.technique||issued.amplifierHold||
        state.issuance.freestyle||state.issuance.sessionSubstitution||state.issuance.shortSession||state.issuance.temporarySession||
        state.issuance.interruptionReturn||state.issuance.peakEvent||issued.firstExposureLoad||issued.liveSubstitution||
        state.executionGroups?.some(g=>g.optionIds.includes(identity.slotId))||
        rows.length!==context.sets||!protectedRows.length||sourceEventIds.length!==1||
        rows.some(r=>r.status!=='performed'||!positive(r.actual?.load)||r.actual.unit!==stock.unit||adverse(r.actual)||
            r.actual.load!==r.target.load||r.manualSupplementalSet||r.actual.rir===null||!Number.isSafeInteger(r.actual.rir)||
            r.actual.rirSource==='prefilled'||r.actual.reps<context.reps[0]||r.actual.rir<context.rir)||
        protectedRows.some(r=>r.actual.load>=r.issuedTarget.load)||
        selected>Math.min(...rows.map(r=>loadHundredths(r.actual.load))))
        return fail('ATHLETE_SELECTED_LOAD_MUST_NOT_EXCEED_CLEAN_PROTECTED_BASELINE');
    const eventId=sourceEventIds[0],event=state.events.find(e=>e.id===eventId),
        adjustment=(workspace.injuryAdjustmentJournal??[]).find(a=>a.action==='reduce_load'&&a.workoutId===source.workoutId&&a.eventIds.includes(eventId));
    if(!event||!adjustment||(workspace.injuryAdjustmentJournal??[]).some(a=>a.sourceOperationId===adjustment.operationId))
        return fail('EXACT_INJURY_LOAD_ADJUSTMENT_REQUIRED');
    const projection=compileInjuryCatalogProjection(),parts=projection.exerciseParts?.[identity.exerciseId],
        journal=readInjuryJournal(workspace),atProtection=readInjuryJournal({injuryEvents:(workspace.injuryEvents??[]).filter(e=>e.at<=event.at)});
    if(!parts||journal.status!=='injury_journal_ready'||atProtection.status!=='injury_journal_ready')
        return fail('INJURY_RETURN_JOURNAL_REQUIRED');
    const affected=e=>(INJURY_REGIONS[e.report.region]??[e.report.part]).some(p=>parts.includes(p));
    const reported=atProtection.active.filter(affected);
    if(!reported.length||reported.some(e=>e.report.impact!=='reduce'||e.report.level==='sharp')||journal.active.some(affected))
        return fail('RESOLVED_MATCHING_INJURY_REPORT_REQUIRED');
    const resolutions=reported.map(e=>journal.history.filter(x=>x.injuryId===e.injuryId).at(-1));
    if(resolutions.some(e=>e?.action!=='resolve'||e.at<state.finishedAt||e.at>issuedAt))
        return fail('RESOLVED_MATCHING_INJURY_REPORT_REQUIRED');
    return {status:'injury_return_review',policyVersion:'injury-return-v1',workspaceRevision:workspace.revision,
        planId:plan.id,planRevision:plan.revision,weekId:week.id,sessionId,identity:structuredClone(identity),
        context:structuredClone(context),inventory:structuredClone(inventory),referenceId:source.receiptId,
        sourceWorkoutId:source.workoutId,sourceAdjustmentId:adjustment.operationId,protectedRowIds:protectedRows.map(r=>r.id),
        resolutionEventIds:resolutions.map(e=>e.id),selectedLoad:load,maximumReviewLoad:Math.min(...rows.map(r=>r.actual.load)),
        targets:Array.from({length:context.sets},(_,i)=>({position:i+1,load,unit:stock.unit,reps:context.reps[0],rir:context.rir})),
        medicalSafetyEstablished:false,mayAutoApply:false};
}

// Reconstruct the historical review from actual snapshots and journals, not
// the latest (now clean) return receipt alone. Later, unrelated reports or
// workouts do not retroactively change what the athlete approved.
export function verifyIssuedInjuryReturnSource(workspace,state,exercise){
    const q=exercise?.injuryReturn;
    if(q===undefined)return true;
    if(q.planId!==state.issuance.planId||q.weekId!==state.issuance.weekId||q.referenceId===undefined||
        !Number.isSafeInteger(state.issuance.issuedAt)||!Number.isSafeInteger(q.workspaceRevision)||!Number.isSafeInteger(q.planRevision))return false;
    const issuedAt=state.issuance.issuedAt,plan=workspace.plans?.find(p=>p.id===q.planId);
    if(!plan)return false;
    const weeks=[...(plan.archivedBlocks??[]).flatMap(b=>b.weeks),...plan.weeks],week=weeks.find(w=>w.id===q.weekId),
        session=week?.sessions.find(s=>s.dayId===state.issuance.dayId);
    if(!session||!plan.calendar?.entries.some(e=>e.id===q.sessionId&&e.weekId===q.weekId&&e.dayId===session.dayId&&e.workoutId===state.workoutId))return false;
    const snapshots=(workspace.finishedWorkouts??[]).filter(w=>w.finishedAt<issuedAt),ids=new Set(snapshots.map(w=>w.workoutId));
    if(!ids.has(q.sourceWorkoutId))return false;
    const prior={...workspace,revision:q.workspaceRevision,activeWorkout:null,finishedWorkouts:snapshots,
        injuryEvents:(workspace.injuryEvents??[]).filter(e=>e.at<=issuedAt),
        injuryAdjustmentJournal:(workspace.injuryAdjustmentJournal??[]).filter(e=>ids.has(e.workoutId))};
    for(const key of ['coachingReceipts','extensionReceipts','warmupReceipts'])prior[key]=(workspace[key]??[]).filter(r=>ids.has(r.workoutId));
    const rebuilt=reviewInjuryReturnLoad({workspace:prior,plan:{...plan,revision:q.planRevision},week,session,
        identity:exercise.identity,context:exercise.progressionContext,inventory:q.inventory,load:q.selectedLoad,
        issuedAt,sessionId:q.sessionId,referenceId:q.referenceId});
    return rebuilt.status==='injury_return_review'&&eq(rebuilt,q);
}
