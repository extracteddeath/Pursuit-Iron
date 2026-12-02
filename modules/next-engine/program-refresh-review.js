// Read-only presentation of audited cycle/program data. Never issues a workout
// or rewrites an authored program, active cycle, or training history.
import { captureShellVolumeSnapshot, consolidateGeneratedAccessoryPairs } from './volume-repair.js';
import { canonicalRepRange, getNextShellCell, markUserPrescriptionOverride, NextShellAdapterError, hasExplicitWeekRoster, resolveNextShellExerciseId, shellDayForWeek, shellSupersetLinked, weekRosterSlotCount } from './shell-projection.js';
import { effectiveRefreshRequest, generateNextProgramForShell, muscleId } from './app-shell-adapter.js';
import { autoCoachNextRoundSettings } from './cycle-runtime-adapter.js';
import { normalizeRequest } from './prescription.js';
import { auditProgram } from './arbiter.js';
import { createExerciseMap } from './exercise-db.js';
import { phasePolicyFor } from './phase-policy.js';
import { createTrainingSetEvents } from './events.js';
import { deriveMuscleLedger } from './ledgers.js';
import { analyzeShellHistoryForNextEngine, validIssuedRoster } from './workout-history-adapter.js';
import { normalizeHistoryEntries } from './history-contract.js';
import { nextSessionCursor } from '../training-domain/programs.js';
import { computeCell } from '../training-domain/records.js';
import { cycleBlockMetadata, programWorkingWeeks } from '../program-duration.js';
const clone = value => JSON.parse(JSON.stringify(value));
// Review control flow depends on typed constraints, never UI wording.
const refuse = (message, constraint = null) => {
    const error = new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE', message);
    if(constraint)error.refreshConstraint=constraint;
    throw error;
};
const compatibleFallbackConstraints=new Set(['layout','issued_layout','manual_identity','custom_identity',
    'retained_identity','recovery_roster','endless_roster','dose_continuity']);

export function cycleRoadmapForReview(cycle, saved) {
    if (!cycle || !Array.isArray(cycle.blockIds) || !Array.isArray(cycle.blockMeta)
        || cycle.blockIds.length !== cycle.blockMeta.length || !cycle.blockIds.length
        || !Number.isInteger(cycle.activeBlock) || cycle.activeBlock < 0
        || cycle.activeBlock >= cycle.blockIds.length)
        refuse('The saved cycle roadmap is incomplete.');
    const snap = cycle.nextEngineCycle;
    const auto = snap?.autoCoach?.version === 1;
    const blocks = cycle.blockIds.map((id, index) => {
        const meta = cycle.blockMeta[index], program = saved.find(p => p.id === id);
        if (!program || meta?.id !== id || program.cycleId !== cycle.id || program.cycleIndex !== index)
            refuse('A saved cycle block is missing or no longer matches its roadmap.');
        const status = cycle.done || index < cycle.activeBlock ? 'completed' : index === cycle.activeBlock ? 'current' : 'preview';
        return { id, index, label: meta.label, phase: meta.phase, weeks: meta.weeks, status,
            split: program.nextEngine?.split?.displayName ?? program.nextEngine?.program?.split?.displayName ?? null,
            days: program.days.length, preview: status === 'preview' };
    });
    return { id: cycle.id, name: cycle.name, mode: auto ? 'auto_coach' : 'custom_or_fixed',
        round: auto ? snap.autoCoach.round : null, repeats: cycle.onComplete === 'loop',
        activeBlock: cycle.done ? null : cycle.activeBlock, blocks,
        nextRoundSettings: auto && !cycle.done ? autoCoachNextRoundSettings(cycle) : null,
        hasPendingPreferences: auto && !!snap.pendingPreferences };
}

export function reviewWeek(program, week, legacyExercises) {
    const max = Number(program?.config?.weeks ?? program?.weeks) + (program?.config?.deload ? 1 : 0);
    if (!Number.isInteger(week) || week < 1 || week > max)
        refuse('Choose an existing training week to compare.');
    const snap = captureShellVolumeSnapshot(program, week, legacyExercises);
    if (!snap || snap.missing) refuse('The selected week has unresolved exercise prescriptions.');
    const sessions = snap.sessions.map(s => {
        const day = program.days.find(d => d.id === s.shellDayId);
        if (!day) refuse('A training day is missing.');
        const occurrences = new Map();
        const exercises = s.exercises.map(ex => {
            const count = (occurrences.get(ex.exerciseId) ?? 0) + 1;
            occurrences.set(ex.exerciseId, count);
            const cell = getNextShellCell(program, day, ex.shellSlot, week);
            if (!cell || cell.missing) refuse('A training prescription is missing or invalid.');
            return { key: JSON.stringify([s.day, ex.exerciseId, count]), exerciseId: ex.exerciseId,
                shellDayId: day.id, slot: ex.shellSlot, legacyId:ex.shellId, role: cell.role, effortProfile: cell.effortProfile ?? null,
                rawTechnique: cell.tech ?? null, linked: shellSupersetLinked(program, day, ex.shellSlot, week),
                name: ex.name, sets: ex.sets, reps: ex.prescription.reps, rir: ex.prescription.rir,
                restSeconds: ex.prescription.restSeconds, progressionStyle: ex.progressionStyle ?? null,
                technique: ex.advancedTechnique?.type ?? null,
                userOwnedFields: Object.entries(cell.ownership ?? {}).filter(([, owner]) => owner === 'user').map(([field]) => field) };
        });
        return { day: s.day, label: day.label, estimatedMinutes: s.estimatedMinutes,
            sets: exercises.reduce((sum, ex) => sum + ex.sets, 0), exercises };
    });
    return { week, sessions, sets: sessions.reduce((sum, day) => sum + day.sets, 0), regions: snap.regions };
}

// Shared by standalone and same-ID future-cycle review; no writes or issuance.
export function compareExecutableWeekPrescriptions(before, after) {
    const old = new Map(before.sessions.flatMap(d => d.exercises.map(e => [e.key, e])));
    const next = new Map(after.sessions.flatMap(d => d.exercises.map(e => [e.key, e])));
    const fields = ['slot','legacyId','sets','reps','rir','restSeconds','progressionStyle','technique','rawTechnique','role','effortProfile','linked'];
    const changes = [];
    for (const [key, ex] of old) {
        const newer = next.get(key);
        if (!newer) changes.push({ kind: 'removed', before: ex, after: null, affectsUserOwned: ex.userOwnedFields.length > 0 });
        else {
            const changedFields = fields.filter(f => JSON.stringify(ex[f]) !== JSON.stringify(newer[f]));
            if (changedFields.length) changes.push({ kind: 'changed', before: ex, after: newer, changedFields,
                affectsUserOwned: changedFields.some(f => ex.userOwnedFields.includes(f === 'restSeconds' ? 'rest' : ['technique','rawTechnique'].includes(f) ? 'tech' : f === 'effortProfile' ? 'rir' : f)) });
        }
    }
    for (const [key, ex] of next) if (!old.has(key)) changes.push({ kind: 'added', before: null, after: ex, affectsUserOwned: false });
    return changes;
}

// Compare exact executable weeks, not base snapshots or a guessed per-muscle
// set count. Identity is weekday + canonical exercise + occurrence; moved
// exercises are explicitly shown as removal/addition rather than false matches.
export function compareProgramRefresh({ source, candidate, sourceWeek, candidateWeek = 1, legacyExercises }) {
    if (!source?.id || !candidate?.id || candidate.id === source.id || candidate.nextEngine?.program?.audit?.result !== 'pass')
        refuse('Review needs a separate, passing generation candidate.');
    const before = reviewWeek(source, sourceWeek, legacyExercises);
    const after = reviewWeek(candidate, candidateWeek, legacyExercises);
    const changes = compareExecutableWeekPrescriptions(before, after);
    const regionChanges = [...new Set([...Object.keys(before.regions), ...Object.keys(after.regions)])]
        .map(region => ({region, before:before.regions[region] ?? 0, after:after.regions[region] ?? 0}))
        .filter(row => Math.abs(row.before-row.after)>1e-6);
    const exposures = view => {
        const result=new Map();
        for(const day of view.sessions){
            const distinct=new Map(day.exercises.map(ex=>[ex.exerciseId,ex.name]));
            for(const [id,name] of distinct){
                const row=result.get(id) ?? {name,days:0};
                result.set(id,{...row,days:row.days+1});
            }
        }
        return result;
    };
    const a=exposures(before),b=exposures(after);
    const frequencyChanges=[...new Set([...a.keys(),...b.keys()])].map(exerciseId=>({
        exerciseId,name:(b.get(exerciseId)??a.get(exerciseId)).name,
        before:a.get(exerciseId)?.days??0,after:b.get(exerciseId)?.days??0
    })).filter(row=>row.before!==row.after);
    return { sourceId: source.id, candidateId: candidate.id, before, after, changes, regionChanges, frequencyChanges,
        changesUserOwnedFields: changes.some(c => c.affectsUserOwned), reviewOnly: true };
}

// First entry point for a standalone, engine-backed program. A linked cycle
// must use its existing transition authority instead of creating a detached
// active block. A candidate is deliberately never saved by this function.
export function previewStandaloneProgramRefresh({ source, sourceWeek, legacyExercises, banned = [], seed, makeId }) {
    if (!source?.config || source.engineSource !== 'pursuit-next' || source.cycleId || source.config.endless)
        refuse('Use a fixed, standalone Pursuit program for this refresh preview.');
    const request = source.nextEngine?.baseRequest ?? source.nextEngine?.request;
    if (!request || Object.keys(request.customExercises ?? {}).length)
        refuse('This program has no supported refresh request or contains custom catalog entries.');
    const config = clone(source.config);
    if (request.equipment?.loading) config.loadingInventory = clone(request.equipment.loading);
    const result = generateNextProgramForShell({ config, refreshSource:source, legacyExercises, seed, makeId,
        banned: [...new Set([...banned, ...(request.preferences?.avoidedExercises ?? [])])] });
    return { candidate: result.program, review: compareProgramRefresh({ source, candidate: result.program,
        sourceWeek, legacyExercises }) };
}

// The app supplies the actual first unissued session boundary. An authored
// deload is protected separately from the ordinary work-week optimization.
const totalWeeks = p => Number(p?.config?.weeks ?? p?.weeks) + (p?.config?.deload ? 1 : 0);
const lastWorkWeek = p => totalWeeks(p) - (p?.config?.deload ? 1 : 0);
const cellsByIdentity = view => new Map(view.sessions.flatMap(day => day.exercises.map(ex => [ex.key, ex])));
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const executableDay = ({label,...day}) => day;
const executableWeek = ({sessions,...week}) => ({...week,sessions:sessions.map(executableDay)});

// A generic generated replacement has no issued-week routing of its own.
// Compare the actual saved sessions before allowing it to keep the same ID.
export function assertGeneratedRevisionPreservesIssuedTraining(source, candidate, history, legacyExercises) {
    if (source.engineSource !== 'pursuit-next') return;
    const issued = new Map();
    for (const row of history) {
        if (row.programId !== source.id) continue;
        const ids = issued.get(row.weekIndex) ?? new Set();
        ids.add(row.dayId);
        issued.set(row.weekIndex, ids);
    }
    for (const [week, ids] of issued) {
        if (week > totalWeeks(candidate))
            refuse('This change would remove an issued workout. Use Optimize to review the remaining workouts.');
        const before = reviewWeek(source, week, legacyExercises).sessions;
        const after = reviewWeek(candidate, week, legacyExercises).sessions;
        for (const id of ids) {
            const prior = before.find(day => day.exercises.some(row => row.shellDayId === id));
            const proposed = after.find(day => day.exercises.some(row => row.shellDayId === id));
            if (!prior || !proposed || !same(executableDay(prior), executableDay(proposed)))
                refuse('This change would rewrite an issued workout. Use Optimize to review the remaining workouts.');
        }
    }
}


// A version-only upgrade is meaningful even when all visible prescriptions match.
// Do not equate an unavailable/failed stage or an unknown version with a no-op.
// A whole-cycle optimization must not commit only a subset of the current
// and future blocks. Completed predecessors are not eligible and no-op
// blocks satisfy the group without creating a revision. This also works for
// a mixed library batch: unrelated cycles/standalones remain independent.
export function cycleOptimizationGroupReason(cycle, items, {reviewed=false}={}) {
    const ids=cycle?.blockIds,meta=cycle?.blockMeta,active=cycle?.activeBlock;
    if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||!Array.isArray(meta)||meta.length!==ids.length||
        meta.some((m,i)=>m?.id!==ids[i])||!Number.isInteger(active)||active<0||active>=ids.length)
        return 'The cycle roadmap is incomplete. Nothing in this cycle can be optimized together.';
    if(cycle.done)return 'Completed cycle is preserved. Open its blocks individually to review copies.';
    const required=ids.slice(active);
    if(required.some(id=>items.filter(item=>item.id===id).length!==1))
        return 'A current or future block is missing. Nothing in this cycle can be optimized together.';
    for(const id of required){
        const item=items.find(i=>i.id===id);
        if(item.reason&&!(reviewed&&item.review?.noChange))return 'Whole-cycle upgrade unavailable: '+item.name+' — '+item.reason;
        if(reviewed&&!item.review?.finishedActive&&((!item.review?.remainingRefresh&&!item.review?.copyReview?.cycleCandidate)||item.review.readOnly))
            return 'Whole-cycle upgrade unavailable: '+item.name+' has no applicable reviewed programming.';
    }
    return '';
}

export function programmingVersionFor(program) {
    return program?.programmingRefresh?.targetVersion ?? program?.engineSourceVersion ?? program?.nextEngine?.program?.engineVersion ?? null;
}
export function isRemainingRefreshNoop(source, refresh, staged) {
    const version=refresh?.candidate?.engineSourceVersion ?? refresh?.candidate?.nextEngine?.program?.engineVersion ?? null;
    return !!staged && staged.id===source?.id && version!=null && version===programmingVersionFor(source) &&
        Array.isArray(refresh?.weeks) && refresh.weeks.length>0 &&
        refresh.weeks.every(w=>w.changes.length===0 && same(w.before,w.after));
}


function protectedDayIds(issuance, week) {
    return new Set((issuance.issuedSessions ?? []).filter(s=>s.weekIndex===week).map(s=>s.dayId));
}
// The continuous cursor is chronological; week numbers alone are not issuance
// identities. Permit a new wave only after a complete, unique recovery rotation
// and only when every earlier workout has independently valid issued receipts.
const waveHistoryKeys = (program,history) => history.filter(h=>h.programId===program.id)
    .map(h=>JSON.stringify([h.id,h.date,h.updatedAt??null])).sort();
export function endlessWaveBoundary(source,history) {
    if(!source?.config?.endless||source.config.deload!==true||source.cycleId||!Array.isArray(history))return null;
    const rows=history.filter(h=>h.programId===source.id);
    if(!rows.length)return null;
    const days=source.days.map(d=>d.id), normalized=normalizeHistoryEntries(history,source.id);
    const entries=normalized.entries;
    if(normalized.excluded.length||entries.length!==rows.length||entries.length<=days.length||
        new Set(entries.map(h=>h.id)).size!==entries.length||new Set(entries.map(h=>Number(h.date))).size!==entries.length||
        entries.some(h=>!h.id||!days.includes(h.dayId)||!Number.isInteger(h.weekIndex)||h.weekIndex<1||h.weekIndex>totalWeeks(source)||
            !validIssuedRoster(source,h,h.dayId)||new Set(h.issuedRoster.slots.map(r=>r.legacyId)).size!==h.issuedRoster.slots.length))return null;
    const recovery=entries.slice(-days.length);
    if(recovery.some(h=>h.weekIndex!==totalWeeks(source))||new Set(recovery.map(h=>h.dayId)).size!==days.length||
        entries.at(-days.length-1)?.weekIndex===totalWeeks(source))return null;
    const cursor=nextSessionCursor(source,history);
    if(cursor.weekIndex!==1||cursor.deload||!cursor.endless)return null;
    return {schemaVersion:1,historyKeys:waveHistoryKeys(source,history),nextDayId:days[cursor.dayIndex]};
}
function assertRefreshBoundary(source, firstWeek, history, issuance) {
    if (!Array.isArray(history) || !issuance || !Array.isArray(issuance.issuedWeeks) ||
        typeof issuance.inProgress !== 'boolean' || !Number.isInteger(firstWeek) ||
        firstWeek < 1 || firstWeek > lastWorkWeek(source))
        refuse('Choose the first unissued training session and verify workout issuance.');
    // Endless weeks repeat their numbers after each recovery rotation. A
    // finite remaining-week fence cannot identify a previously issued wave.
    // Only a genuinely unstarted continuous template can use this authority;
    // started Endless plans need a separately audited chronological migration.
    const ongoingWave=source.config?.endless&&history.some(h=>h.programId===source.id);
    if(source.config?.endless && (source.cycleId || source.config.deload!==true ||
        firstWeek!==1 || issuance.issuedWeeks.length || (issuance.issuedSessions??[]).length ||
        (ongoingWave && (!issuance.endlessWave || !same(issuance.endlessWave,endlessWaveBoundary(source,history))))))
        refuse('An ongoing continuous plan needs a protected wave-aware migration. Finish the recovery rotation and verify every issued workout before optimizing.');
    if(issuance.endlessWave&&!ongoingWave)refuse('The continuous wave evidence is unavailable.');
    // The engine must independently fence a linked block. A caller cannot
    // present the preview or completed predecessor as the active program.
    if(source.cycleId) {
        const owner=issuance.cycle;
        const ownsBlock=owner && owner.id===source.cycleId && !owner.done &&
            Number.isInteger(owner.activeBlock) && Number.isInteger(source.cycleIndex) &&
            owner.blockIds?.[source.cycleIndex]===source.id &&
            owner.blockMeta?.[source.cycleIndex]?.id===source.id;
        const future=issuance.futurePreview===true;
        if(!ownsBlock || (future ? !(source.cycleIndex>owner.activeBlock &&
            owner.blockMeta[source.cycleIndex].preview===true &&
            source.nextEngine?.cycleTemplate?.preview===true &&
            firstWeek===1 && issuance.issuedWeeks.length===0 &&
            (issuance.issuedSessions??[]).length===0 &&
            !history.some(h=>h.programId===source.id)) : owner.activeBlock!==source.cycleIndex))
            refuse('Refresh requires the currently active saved cycle block or an explicitly verified unissued future preview.');
    } else if(issuance.cycle!=null || issuance.futurePreview===true) refuse('A standalone program cannot borrow another cycle’s ownership.');
    const days=new Set(source.days.map(d=>d.id));
    const sessions=issuance.issuedSessions ?? [];
    if (!Array.isArray(sessions) || sessions.some(s=>!Number.isInteger(s.weekIndex)||s.weekIndex<1||s.weekIndex>firstWeek||!days.has(s.dayId)))
        refuse('A workout cannot be assigned to an exact saved day and week.');
    if (issuance.inProgress || issuance.issuedWeeks.some(w => !Number.isInteger(w) || w < 1 || w >= firstWeek))
        refuse('Finish the current workout or choose a later unissued week.');
    const covered=protectedDayIds(issuance,firstWeek);
    if (covered.size===days.size) refuse('All sessions in this week are already protected. Choose the next week.');
    if (!ongoingWave && history.some(h => h.programId === source.id && (!Number.isInteger(h.weekIndex) ||
        h.weekIndex < 1 || h.weekIndex > firstWeek || (h.weekIndex===firstWeek&&!covered.has(h.dayId)))))
        refuse('A logged workout overlaps the proposed refresh. Verify its saved day and week.');
}

// A partial week is reviewed as the actual hybrid of protected source
// sessions and proposed unissued sessions, never as an entirely new week.
// Variable length is a week-local prescription, never an edit of the authored
// day. Positional groups and biases cannot be silently reindexed; keep the
// existing safe refusal until those metadata have their own week ownership.
function assertResizableDay(source,candidate,dayId) {
    const fields=['ss','pairs','rounds','slotBias','autoBias','weekOff','progStyle'];
    if([source,candidate].some(p=>fields.some(field=>Object.keys(p[field]??{})
        .some(key=>key===dayId||key.startsWith(dayId+':')))))
        refuse('This resized workout contains shared positional metadata. Review the groups and slot settings separately.','layout');
}
function writeReviewedWeekRoster(target,from,dayId,week,rows) {
    if(!rows?.length||rows.length>40||rows.some((row,slot)=>row.slot!==slot||row.shellDayId!==dayId))
        refuse('The reviewed weekly roster is not a complete ordered session.');
    for(const row of rows){
        const key=dayId+':'+row.slot;
        const cell=from.nextWeekPrescriptions?.[key]?.[week];
        if(!cell)refuse('A reviewed roster slot is missing its saved prescription.');
        const raw=clone(cell);
        raw.rosterIdentity={schemaVersion:1,legacyId:row.legacyId,exerciseId:row.exerciseId};
        if(row.slot===0)raw.rosterLength=rows.length;
        else delete raw.rosterLength;
        target.nextWeekPrescriptions[key]={...target.nextWeekPrescriptions[key],[week]:raw};
    }
}

function preserveIssuedSessions(source, candidate, firstWeek, issuance, legacyExercises) {
    const covered=protectedDayIds(issuance,firstWeek);
    if(!covered.size)return candidate;
    const out=clone(candidate);
    const priorView=reviewWeek(source,firstWeek,legacyExercises);
    for(const id of covered){
        const prior=source.days.find(d=>d.id===id), next=out.days.find(d=>d.id===id);
        if(!next||prior.primaryIndex!==next.primaryIndex||
            prior.type!==next.type||prior.focus!==next.focus)
            refuse('The proposed roster changes the slot structure of an already issued session.','issued_layout');
        const priorRows=priorView.sessions.find(d=>d.exercises.some(e=>e.shellDayId===id))?.exercises;
        const priorCount=shellDayForWeek(source,prior,firstWeek).exercises.length;
        if(!priorRows||priorRows.length!==priorCount)refuse('A protected workout has unresolved identity.');
        if(prior.exercises.length!==next.exercises.length||
            weekRosterSlotCount(source,prior,firstWeek)!==undefined||
            weekRosterSlotCount(out,next,firstWeek)!==undefined){
            assertResizableDay(source,out,id);
            writeReviewedWeekRoster(out,source,id,firstWeek,priorRows);
            continue;
        }
        for(let slot=0;slot<prior.exercises.length;slot++){
            const key=id+':'+slot;
            for(const field of ['ss','pairs','rounds'])if(!same(source[field]?.[key],out[field]?.[key]))
                refuse('The proposed layout changes shared metadata on an issued session.','issued_layout');
            if(!source.nextWeekPrescriptions?.[key]?.[firstWeek]||!out.nextWeekPrescriptions?.[key])
                refuse('A protected session is missing a saved prescription.');
            const row=priorRows.find(e=>e.slot===slot);
            if(!row)refuse('A protected slot has unresolved identity.');
            const original=clone(source.nextWeekPrescriptions[key][firstWeek]);
            const meta=out.overrides?.[key];
            if(original.rosterIdentity || next.exercises[slot]!==row.legacyId ||
                (meta?.legacyExerciseId===row.legacyId && meta.nextExerciseId!==row.exerciseId))
                original.rosterIdentity={schemaVersion:1,legacyId:row.legacyId,exerciseId:row.exerciseId};
            out.nextWeekPrescriptions[key][firstWeek]=original;
        }
    }
    return out;
}

// Carry explicit prescription ownership using canonical identity, never slot
// index alone. If an optimized roster removes a protected exercise or a lock
// cannot be represented without changing its values, decline the candidate.
function protectRemainingPrescriptions(source, candidate, firstWeek, legacyExercises) {
    const protectedCandidate = clone(candidate);
    const desired = new Map();
    for (let week = firstWeek; week <= lastWorkWeek(source); week++) {
        const before = cellsByIdentity(reviewWeek(source, week, legacyExercises));
        const after = cellsByIdentity(reviewWeek(protectedCandidate, week, legacyExercises));
        for (const [identity, ex] of before) {
            if (!ex.userOwnedFields.length) continue;
            const match = after.get(identity);
            if (!match) refuse('The proposed roster removes a manually customized exercise: ' + ex.name + '.','manual_identity');
            const sourceDay = source.days.find(d => d.id === ex.shellDayId);
            const cell = getNextShellCell(source, sourceDay, ex.slot, week);
            const slotKey = match.shellDayId + ':' + match.slot;
            const local=source.nextWeekPrescriptions?.[ex.shellDayId+':'+ex.slot]?.[week]?.weekOverride;
            for (const field of ex.userOwnedFields) {
                const value = cell[field] ?? null;
                if(local && Object.prototype.hasOwnProperty.call(local,field)){
                    const raw=protectedCandidate.nextWeekPrescriptions?.[slotKey]?.[week];
                    if(!raw)refuse('A week-specific manual target has no candidate prescription.');
                    raw.rosterIdentity={schemaVersion:1,legacyId:match.legacyId,exerciseId:match.exerciseId};
                    raw.weekOverride={...raw.weekOverride,[field]:clone(local[field])};
                    continue;
                }
                const key = JSON.stringify([slotKey, field]);
                if (desired.has(key) && !same(desired.get(key), value))
                    refuse('A manual prescription varies by week and cannot safely be carried to this roster.');
                desired.set(key, value);
                protectedCandidate.overrides[slotKey] = markUserPrescriptionOverride(
                    protectedCandidate.overrides[slotKey], field, clone(value));
            }
        }
    }
    return protectedCandidate;
}

// The existing week projection and independent arbiter validate the actual
// post-lock prescriptions. No fallback silently removes a manual lock.
// Refresh is an optimization within the current work phase, not a recovery
// transition. Use the same measured history authority as Auto Coach; no
// synthetic effort or load is inferred from a missing exposure.
function refreshHistoryContext(source,history,legacyExercises) {
    const measured=analyzeShellHistoryForNextEngine(source,history,legacyExercises);
    return {workoutCount:measured.workoutCount,classification:measured.classification,
        recoveryStatus:measured.recovery.status,
        needsRecoveryReview:measured.classification==='fatigue_limited'||measured.recovery.status==='deload_recommended'};
}

// Preview only the explicitly appended recovery week. Adaptive recovery
// phases and continuous waves have their own issuance and return rules.
export function reviewScheduledDeloadRemoval({programId,saved,cycles,history,drafts,inProgress,legacyExercises}){
    const source=saved.find(program=>program.id===programId);
    const workWeeks=programWorkingWeeks(source,null);
    if(!source||!workWeeks||source.config?.deload!==true)
        refuse('This program has no scheduled deload week to remove.');
    if(source.config.endless||source.nextEngine?.program?.phase==='recovery')
        refuse('This recovery is part of adaptive programming.');
    if(inProgress!==false)refuse('Finish your active workout before changing the training calendar.');
    if(drafts?.[programId])refuse('Save or discard the program draft before changing the training calendar.');
    const recoveryWeek=workWeeks+1;
    const dayIds=new Set(source.days.map(day=>day.id));
    const targetHistory=history.filter(row=>row.programId===programId);
    if(targetHistory.some(row=>!dayIds.has(row.dayId)||!Number.isInteger(row.weekIndex)||
        row.weekIndex<1||row.weekIndex>=recoveryWeek))
        refuse('The scheduled deload has started or its workout history cannot be verified.');
    if(targetHistory.length&&source.engineSource==='pursuit-next'&&
        refreshHistoryContext(source,history,legacyExercises).needsRecoveryReview)
        refuse('Your completed workouts indicate accumulated fatigue. Review recovery before changing the calendar.');
    const owner=source.cycleId?cycles.find(cycle=>cycle.id===source.cycleId):null;
    let projectedOwner=null, successor=null;
    const ids=owner?.blockIds??[];
    const index=ids.indexOf(programId);
    const ownedHistory=owner?history.filter(row=>ids.includes(row.programId)):targetHistory;
    if(source.cycleId){
        if(!owner||owner.done!==false||index<0||owner.activeBlock!==index||source.cycleIndex!==index||
            owner.blockMeta?.[index]?.id!==programId)
            refuse('Only the current block of a verified fixed cycle can change its scheduled deload.');
        if(owner.nextEngineCycle?.autoCoach||owner.blockMeta[index].phase==='recovery')
            refuse('This recovery is part of adaptive programming.');
        const upcoming=ids.slice(index+1);
        if(upcoming.some(id=>drafts?.[id]||ownedHistory.some(row=>row.programId===id)))
            refuse('An upcoming block already has edits or issued training.');
        const blocks=cycleBlockMetadata(owner,saved);
        if(blocks.length!==ids.length||new Set(ids).size!==ids.length||blocks.some((block,i)=>block.id!==ids[i]||
            !saved.some(program=>program.id===block.id&&program.cycleId===owner.id&&program.cycleIndex===i)||
            !Number.isInteger(block.weeks)||block.weeks<1))
            refuse('The saved cycle calendar is incomplete.');
        if(upcoming.length){
            const startWeek=1+blocks.slice(0,index+1).reduce((weeks,block)=>weeks+block.weeks+Number(block.deload),0);
            const start=owner.startedAt||owner.createdAt;
            const weekMs=7*86400000;
            const beforeDate=Number.isFinite(start)?start+(startWeek-1)*weekMs:null;
            successor={programId:upcoming[0],beforeWeek:startWeek,afterWeek:startWeek-1,
                beforeDate,afterDate:beforeDate===null?null:beforeDate-weekMs};
        }
        projectedOwner={...owner,blockMeta:owner.blockMeta.map((block,i)=>i===index?{...block,deload:false}:block)};
    }
    const after={...source,config:{...source.config,deload:false}};
    if(source.nextWeekPrescriptions){
        after.nextWeekPrescriptions=Object.fromEntries(Object.entries(source.nextWeekPrescriptions).map(([slot,weeks])=>{
            const cells={...weeks};
            delete cells[recoveryWeek];
            return [slot,cells];
        }));
    }
    return {programId,recoveryWeek,beforeWeeks:recoveryWeek,afterWeeks:workWeeks,successor,
        after:clone(after),cycle:clone(projectedOwner),evidence:JSON.stringify({source,owner,history:ownedHistory})};
}

export function stageScheduledDeloadRemoval(review,context){
    const current=reviewScheduledDeloadRemoval(context);
    if(!review||!same(review,current))refuse('The saved program or calendar changed. Review the deload removal again.');
    const calendarProgramIds=current.cycle?.blockIds??[current.programId];
    return {program:current.after,cycle:current.cycle,undoBoundary:{
        firstWeek:current.recoveryWeek,protectedDayIds:[],calendarProgramIds,
        calendarHistoryKeys:calendarProgramIds.flatMap(id=>waveHistoryKeys({id},context.history))
    }};
}

// Activation is still owned by the measured cycle transition. Reconcile
// manual forecast prescriptions into that exact proposal before it is shown
// for consent; an incompatible adaptive split or phase fails closed instead
// of silently deleting the athlete's edits. Generated forecast cells are not
// mistaken for history or forced on the next measured block.
export function reconcileOptimizedForecastTransition({cycle,saved,history,advanced,legacyExercises}){
    if(!advanced?.replaceProgramId||!advanced.nextProgram)return advanced;
    const id=advanced.replaceProgramId, index=cycle.blockIds?.indexOf(id)??-1;
    const source=saved.find(p=>p.id===id), candidate=advanced.nextProgram;
    if(!source||index<=cycle.activeBlock||cycle.blockMeta?.[index]?.id!==id||
        cycle.blockMeta[index].preview!==true||source.nextEngine?.cycleTemplate?.preview!==true||
        source.cycleId!==cycle.id||source.cycleIndex!==index||candidate.id!==id||
        candidate.cycleId!==cycle.id||history.some(h=>h.programId===id))
        refuse('The forecast being activated is no longer an unissued saved block.');
    const weeks=Array.from({length:totalWeeks(source)},(_,i)=>reviewWeek(source,i+1,legacyExercises));
    const manual=weeks.some(w=>w.sessions.some(d=>d.exercises.some(e=>e.userOwnedFields.length)));
    const unsupported=['pairs','rounds','slotBias','weekOff','autoVolume','trainingMax'].some(k=>Object.keys(source[k]??{}).length);
    if(unsupported)refuse('The upcoming block contains authored slot or load settings. Review those settings before replacing the forecast.');
    const copied=source.optimizedCopyOf?.sourceCycleId?source.optimizedCopyOf:null;
    const retained=copied?.retainedExerciseKeys??[];
    if(!Array.isArray(retained)||new Set(retained).size!==retained.length||retained.some(k=>typeof k!=='string'))
        refuse('The copied forecast has invalid exercise retention evidence.');
    if(!manual&&!copied)return advanced;
    if(totalWeeks(source)!==totalWeeks(candidate)||lastWorkWeek(source)!==lastWorkWeek(candidate))
        refuse('The measured transition changes the calendar of a protected forecast.');
    const protectedCandidate=manual?protectRemainingPrescriptions(source,candidate,1,legacyExercises):clone(candidate);
    const selected=new Set(retained),seen=new Set(),mapped=new Set();
    const referenceDayMap=new Map();
    const request=normalizeRequest(protectedCandidate.nextEngine.request);
    for(let week=1;week<=totalWeeks(source);week++){
        const before=weeks[week-1], after=reviewWeek(protectedCandidate,week,legacyExercises);
        const next= cellsByIdentity(after);
        for(const ex of cellsByIdentity(before).values()){
            const match=next.get(ex.key);
            const selectedKey=JSON.stringify([ex.shellDayId,ex.legacyId]);
            if(selected.has(selectedKey)&&week<=lastWorkWeek(source)){
                seen.add(selectedKey);
                if(!match||match.legacyId!==ex.legacyId||match.role!==ex.role)
                    refuse('The measured transition cannot retain the selected copied exercise: '+ex.name+'. Review the upcoming phase before advancing.');
                mapped.add(JSON.stringify([match.shellDayId,match.legacyId]));
            }
            if(week===1&&match?.legacyId===ex.legacyId&&match.exerciseId===ex.exerciseId&&match.role===ex.role)
                referenceDayMap.set(JSON.stringify([ex.shellDayId,ex.legacyId,ex.exerciseId]),match.shellDayId);
            const fields={sets:'sets',reps:'reps',rir:'rir',rest:'restSeconds',tech:'rawTechnique',role:'role',progressionStyle:'progressionStyle'};
            if(ex.userOwnedFields.some(field=>!fields[field]||!match?.userOwnedFields.includes(field)||
                match.legacyId!==ex.legacyId||!same(ex[fields[field]],match[fields[field]])))
                refuse('The measured transition cannot retain a protected forecast prescription: '+ex.name+'.');
        }
        const snap=captureShellVolumeSnapshot(protectedCandidate,week,legacyExercises);
        if(!snap||snap.missing||snap.sessions.some(s=>s.estimatedMinutes>s.maxMinutes)||
            auditProgram({...protectedCandidate.nextEngine.program,sessions:snap.sessions,events:snap.events,
                muscleLedger:snap.muscleLedger},request,{skipRecoveryRealization:true}).result!=='pass')
            refuse('The manually protected next block does not pass the training audit for week '+week+'.');
    }
    if(seen.size!==selected.size)refuse('The selected copied exercises cannot be verified in the saved forecast.');
    if(copied){
        protectedCandidate.optimizedCopyOf={...clone(copied),retainedExerciseKeys:[...mapped].sort(),
            startingReferences:(copied.startingReferences??[]).flatMap(row=>{
                const dayId=referenceDayMap.get(JSON.stringify([row.dayId,row.legacyId,row.exerciseId]));
                return dayId?[{...row,dayId}]:[];
            })};
    }
    return {...advanced,nextProgram:protectedCandidate};
}

// Request objects are JSON values; serialization order is not a training
// preference. The generator can optimize a soft capacity band, but may not
// alter the athlete's physical inventory, hard time limit or named weekdays.
const canonicalRefreshValue=value=>Array.isArray(value)?value.map(canonicalRefreshValue):
    value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonicalRefreshValue(value[k])])):value;
const sameRefreshValue=(a,b)=>same(canonicalRefreshValue(a),canonicalRefreshValue(b));
const dayPolicy=req=>req.schedule.days.map(d=>[d.day,d.maxMinutes,d.maxBarbellMovements??null,
    d.equipmentOverride??null]).sort((a,b)=>a[0].localeCompare(b[0]));
function assertCompatibleRefreshRequest(source,candidate,{checkSchedule=true}={}){
    const sourceRequest=normalizeRequest(effectiveRefreshRequest(source));
    const proposedRequest=normalizeRequest(candidate.nextEngine.request);
    const settings=['goal','experience','days','split','session','unit','progression','progressionStyle',
        'strengthPreferences','pressingPreference','focus','focusList','reduce','barbellCap','noBodyweight','noSupersets','volumeApproach','deload','endless'];
    const changes=settings.filter(key=>!sameRefreshValue(source.config?.[key],candidate.config?.[key]));
    // Config labels and weekday keys alone do not prove the realized split.
    // In particular, regenerated full-body days can have exactly the same
    // IDs as a PPLUL program. Compare the actual phase topology as well.
    if(source.nextEngine?.program?.split?.family!==candidate.nextEngine?.program?.split?.family)
        changes.push('realized training split');
    // Verified sequential migrations use authored custom labels as intent;
    // the existing archive/history proof is required before interpreting
    // those labels. Generated days keep their explicit intent contract.
    if(checkSchedule){
        const sequential=!!verifiedSequentialMigration(source);
        const intent=d=>sequential?sequentialDayIntent(d):String(d.focus??d.type);
        if(source.days.some(d=>{
            const next=candidate.days.find(row=>row.id===d.id);
            return !next||intent(d)!==intent(next);
        }))changes.push('saved training-day intent');
    }
    for(const key of ['goal','equipment','customExercises','restrictions'])
        if(!sameRefreshValue(sourceRequest[key],proposedRequest[key]))changes.push(key);
    // Compare explicit athlete intent, not optional generator preferences,
    // which may legitimately include compatible movements from a predecessor.
    // A refresh cannot silently remove or replace a selected pressing variant.
    for(const key of ['preferredPressingExercise','preferredStrengthVariants'])
        if(!sameRefreshValue(sourceRequest.preferences?.[key]??null,proposedRequest.preferences?.[key]??null))
            changes.push(key);
    if(!sameRefreshValue(dayPolicy(sourceRequest),dayPolicy(proposedRequest)))changes.push('weekday limits or equipment');
    if(checkSchedule&&!sameRefreshValue(source.schedule??null,candidate.schedule??null))changes.push('saved weekday assignment');
    if((sourceRequest.preferences.avoidedExercises??[]).some(id=>!proposedRequest.preferences.avoidedExercises?.includes(id)))
        changes.push('avoided exercises');
    if(changes.length)refuse('The refreshed candidate changes the saved training preferences, schedule, or gym restrictions ('+
        [...new Set(changes)].join(', ')+').');
}

// Generated recovery scheduling may rotate a locked split over the same
// available weekdays. For a refresh, the SAVED day/weekday assignment owns
// the calendar. Match the same session intent, never match by position alone,
// and re-audit the actual candidate on the original weekdays. No history or
// manually authored target is transferred here: the existing review/stage
// authorities still validate and protect those separately.

const sequentialDayIntent=d=>String(d.focus??(d.type==='custom'?d.label:d.type)??'').trim().toLowerCase().replaceAll(' ','_');
// Migration provenance is distinct from the rolling undo list. Older
// saves use the original revision; newer saves retain that same evidence
// if the bounded undo list evicts it. Conflicting evidence fails closed.
export function legacyMigrationRevisionFor(source){
    const records=[...(source?.layoutHistory??[]).filter(r=>r.label==='Optimize legacy custom cycle continuation'),
        ...(source?.nextEngine?.legacyMigrationRevision?[source.nextEngine.legacyMigrationRevision]:[])];
    const revision=records[0];
    if(!revision||records.some(r=>!sameRefreshValue(r,revision))||
        revision.label!=='Optimize legacy custom cycle continuation'||
        revision.program?.id!==source.id||revision.program?.cycleId!==source.cycleId||
        revision.cycleRevision?.before?.id!==source.cycleId||
        revision.cycleRevision?.after?.id!==source.cycleId)return null;
    return revision;
}
function verifiedSequentialMigration(source){
    const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    // An explicitly unscheduled migrated custom block owns a sequential
    // workout order, not a weekday calendar. The migration revision proves
    // that the original layout was unscheduled; the phase's internal session
    // weekdays are only generation coordinates. Never persist them as a new
    // calendar, and do not extend this exception to damaged generated plans.
    const migration=legacyMigrationRevisionFor(source);
    const archived=migration?.program;
    const boundary=source.nextEngine?.legacyMeasuredHistory;
    const sourceSessions=source.nextEngine?.program?.sessions;
    const intent=sequentialDayIntent;
    const sequential=source.schedule==null&&source.scheduleBase==null&&source.weekPlan==null&&
        source.custom===true&&source.cycleIndex===0&&source.cycleId&&
        archived?.id===source.id&&archived.cycleId===source.cycleId&&archived.schedule==null&&
        archived.scheduleBase==null&&archived.weekPlan==null&&
        migration?.cycleRevision?.before?.id===source.cycleId&&migration.cycleRevision.after?.id===source.cycleId&&
        boundary?.programId===source.id&&boundary.schemaVersion===1&&Array.isArray(boundary.occurrences)&&
        Array.isArray(source.days)&&Array.isArray(archived.days)&&Array.isArray(sourceSessions)&&
        source.days.length===archived.days.length&&source.days.length===sourceSessions.length&&
        new Set(source.days.map(d=>d.id)).size===source.days.length&&
        new Set(sourceSessions.map(s=>s.day)).size===source.days.length&&
        source.days.every((d,i)=>d.id===archived.days[i].id&&intent(d)===intent(archived.days[i])&&
            intent(d)===sourceSessions[i].intent&&weekdays.includes(sourceSessions[i].day))&&
        sameRefreshValue(sourceSessions.map(s=>s.day).sort(),(source.nextEngine?.request?.schedule?.days??[]).map(d=>d.day).sort());

    return sequential?migration:null;
}

// Same historical-local quality policy as the initial protected migration.
// Only unchanged, already issued sessions may account for these findings;
// all critical, global dose/recovery and unissued session findings still block.
export const legacyLocalQualityCodes=new Set([
    'COACH_LOCAL_PREFATIGUE_BEFORE_COMPOUND','COACH_STRENGTH_AFTER_HYPERTROPHY',
    'COACH_REDUNDANT_SEMANTIC_OVERLAP','COACH_REDUNDANT_ACCESSORY_FAMILY',
    'COACH_REDUNDANT_COMPOUND_OVERLAP']);
export function auditLegacyPartialWeek(program,snap,request,protectedDays,authoredFinisherDays){
    const audit=auditProgram({...program.nextEngine.program,sessions:snap.sessions,events:snap.events,
        muscleLedger:snap.muscleLedger},request,{skipRecoveryRealization:true,authoredFinisherDays});
    const historicalSessions=snap.sessions.filter(s=>protectedDays.has(s.shellDayId));
    const historicalIds=new Set(historicalSessions.map(s=>s.id));
    const techniqueCount=sessions=>sessions.reduce((n,s)=>n+s.exercises.filter(e=>e.advancedTechnique).length,0);
    const historicalTechniques=techniqueCount(historicalSessions);
    const futureTechniques=techniqueCount(snap.sessions)-historicalTechniques;
    const historical=[],blocking=[];
    for(const f of audit.findings.filter(f=>f.severity==='major'||f.severity==='critical')){
        const immutable=f.severity==='major'&&(
            legacyLocalQualityCodes.has(f.code)&&historicalIds.has(f.sessionId)||
            f.code==='ADVANCED_TECHNIQUE_BUDGET'&&futureTechniques===0&&
                historicalTechniques>phasePolicyFor(program.nextEngine.program.phase).advancedTechniqueBudget);
        (immutable?historical:blocking).push(f);
    }
    return {snap,blocking,historical};
}
function refreshWeekBlocking(source,candidate,snap,request,week,issuance,legacyExercises){
    const migration=verifiedSequentialMigration(source);
    if(!migration){
        return auditProgram({...candidate.nextEngine.program,sessions:snap.sessions,events:snap.events,
            muscleLedger:snap.muscleLedger},request,{skipRecoveryRealization:true}).findings
            .filter(f=>f.severity==='major'||f.severity==='critical');
    }
    const prior=reviewWeek(source,week,legacyExercises);
    const after=reviewWeek(candidate,week,legacyExercises);
    const protectedDays=new Set([...protectedDayIds(issuance,week)].filter(id=>{
        const a=prior.sessions.find(d=>d.exercises.some(e=>e.shellDayId===id));
        const b=after.sessions.find(d=>d.exercises.some(e=>e.shellDayId===id));
        return a&&b&&same(executableDay(a),executableDay(b));
    }));
    // The archive, not the generated candidate, owns the finisher exception.
    // The arbiter still verifies the actual pair and its semantic economy.
    const authoredFinisherDays=new Set(migration.program.days.filter(d=>
        d.exercises.includes('hammer')&&d.exercises.at(-1)==='reverse-curl').map(d=>d.id));
    return auditLegacyPartialWeek(candidate,snap,request,protectedDays,authoredFinisherDays).blocking;
}

const authoredAccessoryMuscle = {
    knee_flexion: 'hamstrings',
    wrist_flexion: 'forearms',
    wrist_extension: 'forearms',
    shrug: 'traps'
};

// Compound work can contribute to these muscle totals without providing
// the same stimulus as their saved isolation work. Restore matching
// authored sets only where the actual remaining week can carry them.
export function restoreAuthoredAccessoryDose(program, authored, {
    firstWeek, legacyExercises, request, isIssued, auditWeek
}){
    if(program.nextEngine.program.phase!=='hypertrophy_accumulation')return program;
    const legacy=new Map(legacyExercises.map(ex=>[ex.id,ex]));
    const exercises=createExerciseMap(request.customExercises);
    const authoredDays=new Map(authored.days.map(day=>[day.id,day]));
    const reducedMuscles=new Set((program.config.reduce??[]).map(muscleId));
    let current=program;
    for(let week=firstWeek;week<=lastWorkWeek(program);week++){
        const snapshot=captureShellVolumeSnapshot(current,week,legacyExercises);
        if(!snapshot||snapshot.missing)continue;
        for(const session of snapshot.sessions){
            if(isIssued(session.shellDayId,week))continue;
            const day=current.days.find(d=>d.id===session.shellDayId);
            const priorDay=authoredDays.get(day.id);
            if(!priorDay)continue;
            const prior=shellDayForWeek(authored,priorDay,week);
            for(const row of session.exercises){
                const muscle=authoredAccessoryMuscle[exercises.get(row.exerciseId)?.movementFamily];
                if(!muscle||(request.goal.musclePriorities?.[muscle]==='maintenance'&&
                    (muscle==='hamstrings'||reducedMuscles.has(muscle))))continue;
                const slot=prior.exercises.indexOf(row.shellId);
                const definition=legacy.get(row.shellId);
                if(slot<0||!definition||resolveNextShellExerciseId(authored,prior,slot,definition)!==row.exerciseId||
                    getNextShellCell(current,day,row.shellSlot,week)?.ownership.sets!=='engine')continue;
                const target=computeCell(authored,prior,row.shellId,slot,week)?.sets;
                if(!Number.isInteger(target)||target>20||target<=row.sets)continue;
                for(let sets=target;sets>row.sets;sets--){
                    const cells=current.nextWeekPrescriptions[row.shellKey];
                    const proposal={...current,nextWeekPrescriptions:{...current.nextWeekPrescriptions,
                        [row.shellKey]:{...cells,[week]:{...cells[week],sets}}}};
                    const projected=captureShellVolumeSnapshot(proposal,week,legacyExercises);
                    if(!projected||projected.missing||projected.sessions.some(s=>s.estimatedMinutes>s.maxMinutes)||
                        auditWeek(proposal,projected,week).length)continue;
                    current=proposal;
                    break;
                }
            }
        }
    }
    return current;
}

export function alignRefreshCandidateCalendar(source,candidate){
    if(sameRefreshValue(source.schedule??null,candidate.schedule??null))return candidate;
    const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    // An explicit null rest day and an omitted rest day describe the same
    // effective calendar. Preserve the original serialized schedule on save.
    // Unknown IDs, duplicate assignments and invalid weekday keys are not rest.
    const assignments=p=>{
        if(!p.schedule||!Array.isArray(p.days)||Array.isArray(p.schedule)||
            typeof p.schedule!=='object')
            refuse('The saved training-day mapping cannot be verified.');
        const entries=Object.entries(p.schedule);
        const ids=new Set(p.days.map(d=>d.id));
        if(ids.size!==p.days.length||entries.some(([key,id])=>
            !/^[0-6]$/.test(key)||(id!==null&&!ids.has(id))))
            refuse('The saved training-day mapping cannot be verified.');
        const assigned=entries.filter(([,id])=>id!==null);
        if(assigned.length!==p.days.length||new Set(assigned.map(([,id])=>id)).size!==p.days.length)
            refuse('The saved training-day mapping cannot be verified.');
        return assigned;
    };
    const sequential=!!verifiedSequentialMigration(source);
    const sourceSessions=source.nextEngine?.program?.sessions;
    const intent=sequentialDayIntent;
    const beforeAssignments=sequential?source.days.map((d,i)=>[String(weekdays.indexOf(sourceSessions[i].day)),d.id]):assignments(source);
    const afterAssignments=assignments(candidate);
    const assignedKeys=entries=>entries.map(([key])=>key).sort();
    if(!sameRefreshValue(assignedKeys(beforeAssignments),assignedKeys(afterAssignments))){
        const describe=entries=>assignedKeys(entries).map(key=>weekdays[Number(key)]).join(', ');
        refuse('The refreshed candidate changes the saved training weekdays. Saved: '+describe(beforeAssignments)+
            '; proposed: '+describe(afterAssignments)+'. No workouts were moved.');
    }
    assertCompatibleRefreshRequest(source,candidate,{checkSchedule:false});
    const effectiveSource = effectiveRefreshRequest(source);
    const bind=(p,assigned)=>{
        const sessions=p.nextEngine?.program?.sessions;
        if(!Array.isArray(sessions)||sessions.length!==p.days.length)
            refuse('The saved training-day mapping cannot be verified.');
        return p.days.map((day,index)=>{
            const matches=assigned.filter(([,id])=>id===day.id);
            const weekday=weekdays[Number(matches[0]?.[0])],session=sessions[index];
            if(matches.length!==1||!weekday||(session?.day!==weekday&&(p!==source||effectiveSource===source.nextEngine.request))||
                session.intent!==(sequential&&p===source?intent(day):(day.focus??day.type)))
                refuse('The saved weekday or training-day intent cannot be verified for this refresh.');
            return {day,session,weekday};
        });
    };
    const before=bind(source,beforeAssignments),after=bind(candidate,afterAssignments);
    const used=new Set(),idMap=new Map(),out=clone(candidate);
    const request=normalizeRequest(out.nextEngine.request);
    const policy=day=>{const d=request.schedule.days.find(x=>x.day===day);
        return d&&[d.maxMinutes,d.maxBarbellMovements??null,d.equipmentOverride??null];};
    const selected=before.map(prior=>{
        const available=after.filter(row=>!used.has(row.day.id)&&row.session.intent===prior.session.intent&&
            sameRefreshValue(policy(row.weekday),policy(prior.weekday)));
        const row=available.find(x=>x.weekday===prior.weekday)??available[0];
        if(!row)refuse('The refreshed candidate cannot retain the saved day intent and weekday equipment limits.');
        used.add(row.day.id);idMap.set(row.day.id,prior.day.id);
        return {day:{...clone(row.day),id:prior.day.id,label:prior.day.label},
            session:{...clone(row.session),day:prior.weekday}};
    });
    out.days=selected.map(x=>x.day);
    if(Object.prototype.hasOwnProperty.call(source,'schedule'))out.schedule=clone(source.schedule);
    else delete out.schedule;
    for(const field of ['scheduleBase','weekPlan']){
        if(Object.prototype.hasOwnProperty.call(source,field))out[field]=clone(source[field]);
        else delete out[field];
    }
    for(const field of ['overrides','nextWeekPrescriptions','ss','pairs','rounds','slotBias','autoBias','weekOff','progStyle']){
        if(!out[field])continue;
        const mapped={};
        for(const [key,value] of Object.entries(out[field])){
            const prior=[...idMap.keys()].find(id=>key===id||key.startsWith(id+':'));
            const next=prior?idMap.get(prior)+key.slice(prior.length):key;
            if(Object.prototype.hasOwnProperty.call(mapped,next))refuse('The refreshed training-day keys are ambiguous.');
            mapped[next]=value;
        }
        out[field]=mapped;
    }
    const program=out.nextEngine.program;
    program.sessions=selected.map(x=>x.session);
    program.events=createTrainingSetEvents(program.sessions,request.customExercises);
    program.muscleLedger=deriveMuscleLedger(program.events);
    program.audit=auditProgram(program,request);
    if(program.audit.result!=='pass')
        refuse('The refreshed layout cannot pass the training audit on the saved weekdays.');
    assertCompatibleRefreshRequest(source,out);
    return out;
}

// Generated layout changes cannot overwrite shared groups in a started
// block. Reuse the exact generated prescriptions on matching identities,
// and keep all unmatched/locked slots, groups and issued sessions intact.
// Audit the resulting hybrid through the same review and staging authority.
// Construct the constrained candidate directly from the saved plan. Every
// attempt is independent: no failed review mutates a later candidate.
function buildCompatiblePrescriptionCandidate(input,preserveDose){
    const {source,candidate,firstWeek,issuance,legacyExercises}=input;
    const hybrid={...clone(source),id:candidate.id,engineSourceVersion:candidate.engineSourceVersion,
        nextEngine:{...clone(source.nextEngine),request:clone(candidate.nextEngine.request)}};
    let matched=0;
    const changedFields=[...(preserveDose?[]:['sets']),'reps','rir','rest','progressionStyle','tech','effortProfile'];
    for(let week=firstWeek;week<=lastWorkWeek(source);week++){
        const proposed=cellsByIdentity(reviewWeek(candidate,week,legacyExercises));
        const protectedDays=protectedDayIds(issuance,week);
        for(const row of cellsByIdentity(reviewWeek(source,week,legacyExercises)).values()){
            if(protectedDays.has(row.shellDayId))continue;
            const other=proposed.get(row.key);
            if(!other||other.legacyId!==row.legacyId||other.role!==row.role)continue;
            const key=row.shellDayId+':'+row.slot, from=candidate.nextWeekPrescriptions?.[other.shellDayId+':'+other.slot]?.[week],
                to=hybrid.nextWeekPrescriptions?.[key]?.[week];
            if(!from||!to)continue;
            matched++;
            for(const field of changedFields){
                const owner=field==='effortProfile'?'rir':field;
                if(row.userOwnedFields.includes(owner))continue;
                if(Object.prototype.hasOwnProperty.call(from,field))to[field]=clone(from[field]);
                else delete to[field];
            }
        }
    }
    if(!matched)refuse('The generated layout has no compatible prescriptions to optimize without changing protected day structure.');
    return hybrid;
}

// The same-phase review can only return a staged, independently audited
// candidate. Distinguish a programming change from a version-only update;
// a constrained fallback must not imply programming improvement by itself.
function compatibleOptimizationOutcome(source,refresh,staged,details){
    const prescriptionChanged=refresh.weeks.some(week=>week.changes.length>0||!same(week.before,week.after));
    return {refresh,staged,...details,prescriptionChanged,
        outcome:prescriptionChanged?'prescription_changed':
            isRemainingRefreshNoop(source,refresh,staged)?'unchanged':'metadata_only'};
}

export function reviewCompatibleProgramOptimization(input){
    input={...input,candidate:alignRefreshCandidateCalendar(input.source,input.candidate)};
    const {source,candidate,firstWeek,issuance}=input;
    try{
        const refresh=reviewRemainingProgramRefresh(input);
        const staged=stageRemainingRefreshRevision(refresh,input);
        return compatibleOptimizationOutcome(source,refresh,staged,{layoutConstrained:false});
    }catch(error){
        if(error?.code!=='NEXT_REFRESH_REVIEW_UNAVAILABLE'||
            !compatibleFallbackConstraints.has(error.refreshConstraint))throw error;
        assertCompatibleRefreshRequest(source,candidate);
        assertRefreshBoundary(source,firstWeek,input.history,issuance);
        if(candidate.nextEngine?.program?.audit?.result!=='pass'||candidate.nextEngine.program.phase!==source.nextEngine?.program?.phase||totalWeeks(source)!==totalWeeks(candidate))throw error;
        // Keep the saved set allocation when the proposed week loses
        // established dose. Other compatible targets still need a full audit.
        let preserveDose=error.refreshConstraint==='dose_continuity' ||
            (['hypertrophy_accumulation','mixed_accumulation'].includes(source.nextEngine.program.phase) &&
                source.nextEngine.request.preferences?.volumeApproach!=='minimalist');
        let refresh;
        try{
            refresh=reviewRemainingProgramRefresh({...input,candidate:buildCompatiblePrescriptionCandidate(input,preserveDose)});
        }catch(hybridError){
            if(preserveDose||hybridError?.code!=='NEXT_REFRESH_REVIEW_UNAVAILABLE'||
                hybridError.refreshConstraint!=='dose_continuity')throw hybridError;
            preserveDose=true;
            refresh=reviewRemainingProgramRefresh({...input,candidate:buildCompatiblePrescriptionCandidate(input,true)});
        }
        const staged=stageRemainingRefreshRevision(refresh,input);
        return compatibleOptimizationOutcome(source,refresh,staged,{layoutConstrained:true,constraint:error.refreshConstraint,
            constraintMessage:error.message,retainedSavedDose:preserveDose});
    }
}

// Refreshing an unissued strength or peak forecast is a same-phase
// optimization, not a second phase transition or another taper. Compare
// each actual work week against the prior executable forecast.
// A same-phase upgrade is not a new request for less training. These
// conservative regression limits are review guards, not universal scientific
// MEV/MRV prescriptions. Explicit volume/capacity changes must use the
// separate settings review rather than silently masquerade as Optimize.
export function hypertrophyOptimizationContinuityReason(before,after){
    return optimizationVolumeContinuityFinding(before,after,.85)?.message??'';
}

const continuityFinding=(message,constraint='dose_continuity')=>({message,constraint});
function optimizationVolumeContinuityFinding(before,after,minimumFraction,regionalFraction=.75){
    if(before.sets>=16&&after.sets<Math.ceil(before.sets*minimumFraction))
        return continuityFinding('The proposed optimization excessively contracts established weekly working sets. Keep the saved volume or review a lower-volume setting separately.');
    for(const [region,dose] of Object.entries(before.regions??{})){
        if(dose>=6&&(after.regions?.[region]??0)+.001<dose*regionalFraction)
            return continuityFinding('The proposed optimization excessively contracts established '+region+' regional volume. Keep the saved dose or explicitly review a reduction.');
    }
    return null;
}

export function forecastOptimizationContinuityReason(phase,before,after,options={}){
    return forecastOptimizationContinuityFinding(phase,before,after,options)?.message??'';
}
function forecastOptimizationContinuityFinding(phase,before,after,{matchTrainingDays=true,checkRegions=true}={}){
    if(!['strength_accumulation','intensification','peak'].includes(phase))return null;
    for(const session of matchTrainingDays?before.sessions:[]){
        const next=after.sessions.find(d=>d.day===session.day);
        if(!next)return continuityFinding('The proposed forecast loses a saved training day.','missing_day');
        if(session.exercises.length>=4&&next.exercises.length<Math.ceil(session.exercises.length/2))
            return continuityFinding('The proposed forecast excessively contracts established exercise coverage on '+session.label+'.');
    }
    const exercises = week => week.sessions.reduce((sum, day) => sum + day.exercises.length, 0);
    if(exercises(after)<Math.ceil(exercises(before)*.65))
        return continuityFinding('The proposed forecast excessively contracts established weekly exercise coverage.');
    const volumeFinding = optimizationVolumeContinuityFinding(before,after,.7,checkRegions ? (phase==='strength_accumulation'?.75:.5) : 0);
    if (volumeFinding) return volumeFinding;
    if (phase === 'strength_accumulation') {
        const accessorySingles = week => week.sessions.flatMap(day => day.exercises)
            .filter(ex => ex.sets === 1 && !['primary_strength','secondary_strength','strength_support'].includes(ex.role)).length;
        const beforeSingles = accessorySingles(before), afterSingles = accessorySingles(after);
        if (afterSingles > beforeSingles + 2 && afterSingles > exercises(after)/3)
            return continuityFinding('The proposed strength forecast adds too many one-set accessory entries.','fragmented_accessories');
    }
    return null;
}

export function reviewRemainingProgramRefresh({ source, candidate, firstWeek, history, issuance, legacyExercises,
    protectManual = true, retainedExerciseKeys = [] }) {
    if (!source?.id || !candidate?.id || source.id === candidate.id ||
        source.nextEngine?.program?.phase !== candidate.nextEngine?.program?.phase ||
        candidate.nextEngine?.program?.audit?.result !== 'pass' ||
        totalWeeks(source) !== totalWeeks(candidate))
        refuse('Refresh must retain the current phase and week calendar and use an independently generated candidate.');
    assertRefreshBoundary(source, firstWeek, history, issuance);
    candidate=alignRefreshCandidateCalendar(source,candidate);
    assertCompatibleRefreshRequest(source,candidate);
    let protectedCandidate = preserveIssuedSessions(source, protectManual
        ? protectRemainingPrescriptions(source, candidate, firstWeek, legacyExercises)
        : clone(candidate), firstWeek, issuance, legacyExercises);
    const request = normalizeRequest(protectedCandidate.nextEngine.request);
    const migration=verifiedSequentialMigration(source);
    if(migration){
        protectedCandidate=restoreAuthoredAccessoryDose(protectedCandidate,migration.program,{
            firstWeek,legacyExercises,request,
            isIssued:(dayId,week)=>protectedDayIds(issuance,week).has(dayId),
            auditWeek:(proposal,snapshot,week)=>refreshWeekBlocking(source,proposal,snapshot,request,week,issuance,legacyExercises)
        });
    }
    // Review the executable post-protection layout, including the hybrid
    // used when a fresh candidate cannot replace shared saved groups.
    // Generation already repairs new plans; these set-only proposals also
    // need to be evaluated after manual and issuance protection is applied.
    // Historical waves retain their separate chronological replay authority.
    if(protectManual&&!issuance.endlessWave&&protectedCandidate.nextEngine.program.phase==='strength_accumulation'){
        const paired=consolidateGeneratedAccessoryPairs(protectedCandidate,legacyExercises,{
            strengthDirectOnly:true,
            reviewBoundary:{firstWeek,isIssued:(dayId,week)=>protectedDayIds(issuance,week).has(dayId)}
        });
        protectedCandidate=paired.program;
    }
    if(!Array.isArray(retainedExerciseKeys)||new Set(retainedExerciseKeys).size!==retainedExerciseKeys.length||retainedExerciseKeys.some(k=>typeof k!=='string'))refuse('Invalid exercise retention choices.');
    const inherited=issuance.futurePreview===true&&source.optimizedCopyOf?.sourceCycleId
        ? source.optimizedCopyOf.retainedExerciseKeys??[] : [];
    if(!Array.isArray(inherited)||new Set(inherited).size!==inherited.length||inherited.some(k=>typeof k!=='string'))
        refuse('The saved copied forecast has invalid exercise retention evidence.');
    const selected=new Set([...retainedExerciseKeys,...inherited]), seen=new Set();
    const weeks = [];
    const phase=source.nextEngine.program.phase;
    const protectsAccumulationDose=request.preferences.volumeApproach!=='minimalist'&&
        ['hypertrophy_accumulation','mixed_accumulation'].includes(phase);
    for (let week = firstWeek; week <= lastWorkWeek(source); week++) {
        const review = compareProgramRefresh({source, candidate:protectedCandidate, sourceWeek:week, candidateWeek:week, legacyExercises});
        const continuity=protectsAccumulationDose
            ? optimizationVolumeContinuityFinding(review.before,review.after,.85)
            : ['foundation','hypertrophy_accumulation','mixed_accumulation'].includes(phase)
                ? optimizationVolumeContinuityFinding(review.before,review.after,.7)
                : forecastOptimizationContinuityFinding(phase,review.before,review.after);
        if(continuity)refuse(continuity.message,continuity.constraint);
        const covered=protectedDayIds(issuance,week);
        for(const id of covered){
            const before=review.before.sessions.find(d=>d.exercises.some(e=>e.shellDayId===id));
            const after=review.after.sessions.find(d=>d.exercises.some(e=>e.shellDayId===id));
            if(!before||!after||!same(executableDay(before),executableDay(after)))refuse('A protected workout would change in the reviewed week.');
        }
        const customIds=new Set(request.customExercises.map(ex=>ex.id));
        const afterByIdentity=cellsByIdentity(review.after);
        for(const ex of cellsByIdentity(review.before).values()){
            const key=JSON.stringify([ex.shellDayId,ex.legacyId]);
            if(!selected.has(key))continue;
            seen.add(key);
            const next=afterByIdentity.get(ex.key);
            if(!next||next.legacyId!==ex.legacyId||next.role!==ex.role||next.shellDayId!==ex.shellDayId)
                refuse('The proposed roster removes a selected exercise: '+ex.name+'.','retained_identity');
        }
        for(const ex of cellsByIdentity(review.before).values())if(customIds.has(ex.exerciseId)){
            const next=afterByIdentity.get(ex.key);
            if(!next||next.legacyId!==ex.legacyId||next.role!==ex.role)
                refuse('The proposed roster removes a saved custom exercise or changes its training role: '+ex.name+'.','custom_identity');
        }
        if (protectManual && review.changesUserOwnedFields)
            refuse('The proposed refresh changes a protected manual prescription.');
        if (protectManual) {
            const after = cellsByIdentity(review.after);
            for (const ex of cellsByIdentity(review.before).values()) {
                if (ex.userOwnedFields.some(f => !after.get(ex.key)?.userOwnedFields.includes(f)))
                    refuse('The proposed refresh cannot retain manual ownership.');
            }
        }
        const snap = captureShellVolumeSnapshot(protectedCandidate, week, legacyExercises);
        if (!snap || snap.missing || snap.sessions.some(s => s.estimatedMinutes > s.maxMinutes))
            refuse('The refreshed week cannot satisfy the current session capacity.');
        const blocking=refreshWeekBlocking(source,protectedCandidate,snap,request,week,issuance,legacyExercises);
        if(blocking.length)refuse('The protected refresh could not pass the training audit for week '+week+
            ': '+blocking.map(f=>f.code+' — '+f.message).join('; ')+'.');
        weeks.push(review);
    }
    if(seen.size!==selected.size)refuse('A selected exercise no longer belongs to the remaining workouts. Review again.');
    return { candidate:protectedCandidate, weeks, firstWeek, retainedExerciseKeys:[...selected].sort(), historyContext:refreshHistoryContext(source,history,legacyExercises), preservedDeloadWeek:source.config?.deload ? totalWeeks(source) : null, scope:'remaining', mode:'optimize', protectManual,
        sourceEvidence:JSON.stringify({source,history:history.filter(h=>h.programId===source.id),issuance}),
        candidateEvidence:JSON.stringify(protectedCandidate), reviewOnly:true };
}

// Recheck before any eventual save. The application transaction must still
// own the calendar, physical load continuity, historical roster and undo.
export function remainingRefreshIsCurrent(review, {source,history,issuance}) {
    if (!review?.sourceEvidence || !source || !Array.isArray(history) || !issuance) return false;
    return review.candidateEvidence === JSON.stringify(review.candidate) &&
        review.sourceEvidence === JSON.stringify({source,history:history.filter(h=>h.programId===source.id),issuance});
}

// Prepare a limited in-place revision only when the whole roster and shared
// slot metadata are unchanged. Older week cells and the saved source identity
// stay byte-for-byte intact. A roster-changing revision needs the app's
// historical-layout routing, not this same-roster fast path.
// Manual edits use the same issuance fence, executable projection,
// independent training audit, freshness evidence and revision transaction
// as optimization. They may modify only the explicitly selected week/slot.
// Post-workout consent is a set-only remaining-week edit for revised rosters.
// Reuse the manual target review's issuance fence, projection and audit.
export function stageWorkoutSetReview({source,review,history,issuance,legacyExercises}) {
    if(!source?.id||source.id!==review?.programId||!hasExplicitWeekRoster(source)||
        source.config?.endless||issuance?.futurePreview===true)
        refuse('Choose an active saved program with verified remaining weeks.');
    if(Object.keys(review.progressionChanges??{}).length||review.programExerciseChanges?.some(c=>c.added))
        refuse('This revised program requires separate review of exercise additions or progression changes. Your workout is saved.');
    const changes=review.programExerciseChanges??[];
    if(!changes.length||!Number.isInteger(review.weekIndex)||review.weekIndex<1||
        !history.some(h=>h.id===review.id&&h.programId===source.id&&h.dayId===review.dayId&&h.weekIndex===review.weekIndex))
        refuse('The completed workout identity cannot be verified.');
    assertRefreshBoundary(source,issuance?.firstWeek,history,issuance);
    const origin=reviewWeek(source,review.weekIndex,legacyExercises).sessions.flatMap(d=>d.exercises)
        .filter(e=>e.shellDayId===review.dayId);
    const targets=changes.map(change=>{
        const ex=origin.find(e=>e.slot===change.slot&&e.legacyId===change.exerciseId);
        const sets=Number(change.sets);
        if(!ex||change.weekIndex!==review.weekIndex||ex.sets!==Number(change.previousSets)||
            !Number.isInteger(sets)||sets<1||sets>20)
            refuse('The original workout prescription changed or cannot be verified. Review the current program.');
        return {...ex,requestedSets:sets};
    });
    if(new Set(targets.map(e=>e.exerciseId)).size!==targets.length)
        refuse('The reviewed exercise identity is ambiguous.');
    const candidate=clone(source);
    candidate.id=source.id+':workout-set-preview';
    const found=new Set();
    const request=normalizeRequest(source.nextEngine.request);
    for(let week=issuance.firstWeek;week<=lastWorkWeek(source);week++){
        if(week<=review.weekIndex||protectedDayIds(issuance,week).has(review.dayId))continue;
        const rows=reviewWeek(source,week,legacyExercises).sessions.flatMap(d=>d.exercises)
            .filter(e=>e.shellDayId===review.dayId);
        const edits=[];
        for(const target of targets){
            const matches=rows.filter(e=>e.legacyId===target.legacyId&&e.exerciseId===target.exerciseId&&e.role===target.role);
            if(matches.length>1)refuse('A future workout has duplicate matching exercise identities.');
            if(!matches.length)continue;
            const ex=matches[0];
            found.add(target.exerciseId);
            if(ex.sets===target.requestedSets)continue;
            const raw=candidate.nextWeekPrescriptions?.[ex.shellDayId+':'+ex.slot]?.[week];
            if(!raw)refuse('A future prescription could not be verified.');
            raw.rosterIdentity={schemaVersion:1,legacyId:ex.legacyId,exerciseId:ex.exerciseId};
            raw.weekOverride={...raw.weekOverride,sets:target.requestedSets};
            edits.push(ex);
        }
        if(!edits.length)continue;
        const snap=captureShellVolumeSnapshot(candidate,week,legacyExercises);
        if(!snap||snap.missing)refuse('Week '+week+' has incomplete exercise prescriptions. Your workout is saved.');
        const over=snap.sessions.find(s=>s.estimatedMinutes>s.maxMinutes);
        if(over)refuse('Week '+week+': '+(over.name??'Workout')+' would take '+Math.ceil(over.estimatedMinutes)+' min, above its '+over.maxMinutes+'-minute limit. Adjust the requested sets or review the session length.');
        // Use the same verified authored-finisher and immutable-issued-session
        // audit authority as Optimize. All critical and unissued blocking
        // findings remain authoritative, including new dose/time violations.
        const blocking=refreshWeekBlocking(source,candidate,snap,request,week,issuance,legacyExercises);
        if(blocking.length){
            const finding=blocking[0];
            refuse('Week '+week+': '+(finding?.message??'The requested sets do not pass the training audit.')+' Your workout is saved; review the future set counts.');
        }
        const comparison=compareProgramRefresh({source,candidate,sourceWeek:week,candidateWeek:week,legacyExercises});
        if(comparison.changes.length!==edits.length||comparison.changes.some(c=>c.kind!=='changed'||
            !edits.some(e=>e.key===c.before.key&&e.slot===c.before.slot)||
            !same(c.changedFields,['sets'])))
            refuse('The set update would change another exercise or prescription field.');
    }
    if(found.size!==targets.length)refuse('One or more exercises have no matching future unissued workout in this block.');
    return {...candidate,id:source.id};
}

export function reviewWeekPrescriptionEdit({source,history,issuance,legacyExercises,edit}) {
    if(!source?.id||!hasExplicitWeekRoster(source)||source.config?.endless||issuance?.futurePreview===true)
        refuse('Choose a saved program with week-specific prescriptions.');
    const firstWeek=issuance?.firstWeek;
    assertRefreshBoundary(source,firstWeek,history,issuance);
    const {dayId,slot,week,legacyId,sets,reps}=edit??{};
    const day=source.days.find(d=>d.id===dayId);
    if(!day||!Number.isInteger(week)||week<firstWeek||week>lastWorkWeek(source)||
        !Number.isInteger(slot)||slot<0||slot>=shellDayForWeek(source,day,week).exercises.length||
        protectedDayIds(issuance,week).has(dayId))
        refuse('Only an unissued workout in a remaining work week can be edited.');
    const before=reviewWeek(source,week,legacyExercises);
    const selected=before.sessions.flatMap(d=>d.exercises).find(e=>e.shellDayId===dayId&&e.slot===slot);
    if(!selected||selected.legacyId!==legacyId)refuse('The selected exercise changed. Open the current week again.');
    const pair=canonicalRepRange(reps);
    if(!/^\d+$/.test(String(sets).trim())||!Number.isInteger(Number(sets))||Number(sets)<1||Number(sets)>20||!pair)
        refuse('Enter 1–20 working sets and a valid positive rep target.');
    const key=dayId+':'+slot,original=getNextShellCell(source,day,slot,week);
    const changes={};
    if(Number(sets)!==original.sets)changes.sets=Number(sets);
    if(!same(pair,canonicalRepRange(original.reps)))changes.reps=pair;
    if(!Object.keys(changes).length)refuse('No targets changed.');
    const candidate=clone(source);
    candidate.id=source.id+':week-target-preview';
    const raw=candidate.nextWeekPrescriptions[key][week];
    raw.rosterIdentity={schemaVersion:1,legacyId:selected.legacyId,exerciseId:selected.exerciseId};
    raw.weekOverride={...raw.weekOverride,...changes};
    const snap=captureShellVolumeSnapshot(candidate,week,legacyExercises);
    const request=normalizeRequest(source.nextEngine.request);
    if(!snap||snap.missing||snap.sessions.some(s=>s.estimatedMinutes>s.maxMinutes)||
        auditProgram({...source.nextEngine.program,sessions:snap.sessions,events:snap.events,
            muscleLedger:snap.muscleLedger},request,{skipRecoveryRealization:true}).result!=='pass')
        refuse('These targets do not pass the training and session capacity audit. Choose a different target.');
    const comparison=compareProgramRefresh({source,candidate,sourceWeek:week,candidateWeek:week,legacyExercises});
    if(comparison.changes.some(c=>c.kind!=='changed'||c.before.shellDayId!==dayId||c.before.slot!==slot||
        c.changedFields.some(f=>!['sets','reps'].includes(f))))
        refuse('The edit would change another exercise or prescription field.');
    return {candidate,weeks:[comparison],firstWeek,scope:'remaining',mode:'manual_week',protectManual:true,
        edit:{dayId,slot,week,legacyId,sets:Number(sets),reps:pair},
        sourceEvidence:JSON.stringify({source,history:history.filter(h=>h.programId===source.id),issuance}),
        candidateEvidence:JSON.stringify(candidate),reviewOnly:true};
}

export function stageRemainingRefreshRevision(review, {source,history,issuance,legacyExercises}) {
    if (!review?.protectManual || review.scope !== 'remaining' || !remainingRefreshIsCurrent(review,{source,history,issuance}))
        refuse('The reviewed refresh is stale or does not protect manual prescriptions.');
    assertRefreshBoundary(source,review.firstWeek,history,issuance);
    if(review.mode==='manual_week'){
        const fresh=reviewWeekPrescriptionEdit({source,history,issuance,legacyExercises,edit:review.edit});
        if(fresh.candidateEvidence!==review.candidateEvidence)refuse('The selected week targets changed. Review them again.');
        return {...clone(fresh.candidate),id:source.id};
    }
    if(refreshHistoryContext(source,history,legacyExercises).needsRecoveryReview)
        refuse('Your completed workouts indicate accumulated fatigue. Review recovery before optimizing ordinary work weeks.');
    const candidate = review.candidate;
    // A legacy exercise ID can project more than one canonical engine identity.
    // Treat any canonical identity or ordering change as a roster change too.
    const roster = p => ({days:p.days.map(d=>[d.id,d.type,d.focus,d.primaryIndex,d.exercises]),
        canonical:Array.from({length:lastWorkWeek(p)-review.firstWeek+1},(_,i)=>
            reviewWeek(p,review.firstWeek+i,legacyExercises).sessions.map(d=>d.exercises.map(e=>[e.slot,e.legacyId,e.exerciseId,e.linked])))});
    const rosterChanged=!same(roster(source),roster(candidate)) ||
        !same(source.ss ?? {},candidate.ss ?? {}) ||
        !same(source.pairs ?? {},candidate.pairs ?? {}) ||
        !same(source.rounds ?? {},candidate.rounds ?? {});
    if(issuance.endlessWave&&rosterChanged)refuse('Continuous wave optimization must preserve all exercise identities and shared groups.','endless_roster');
    const started=review.firstWeek!==1||issuance.issuedWeeks.length||
        (issuance.issuedSessions??[]).length||history.some(h=>h.programId===source.id)||hasExplicitWeekRoster(source);
    if(rosterChanged && !started)
        return stageUnissuedRosterRefresh(review,{source,history,issuance,legacyExercises});
    if(rosterChanged) {
        const shape=p=>p.days.map(d=>[d.id,d.type,d.focus,d.primaryIndex]);
        if(!same(shape(source),shape(candidate)) || ['ss','pairs','rounds','slotBias','weekOff'].some(f=>!same(source[f]??{},candidate[f]??{})))
            refuse('This refresh changes shared day structure or groups. Review the layout separately.','layout');
        if(source.config?.percentScheme || history.some(h=>h.programId===source.id&&!source.days.some(d=>d.id===h.dayId)))
            refuse('The completed day identities or percentage plan cannot safely support a roster replacement.');
    }
    const staged = clone(source);
    const resizedDays=new Set();
    for(const day of source.days){
        const next=candidate.days.find(d=>d.id===day.id);
        if(!next)refuse('A saved training day is missing.');
        for(let week=review.firstWeek;week<=lastWorkWeek(source);week++){
            if(protectedDayIds(issuance,week).has(day.id))continue;
            if(day.exercises.length!==next.exercises.length||
                weekRosterSlotCount(source,day,week)!==undefined||
                weekRosterSlotCount(candidate,next,week)!==undefined){
                resizedDays.add(day.id);
                break;
            }
        }
        if(!resizedDays.has(day.id))continue;
        // Existing explicit weeks may already have fewer slots than the
        // authored day. Replaying the same identities at the same slots
        // requires no reindexing of shared groups or other slot metadata.
        if(rosterChanged)assertResizableDay(source,candidate,day.id);
        for(let week=review.firstWeek;week<=lastWorkWeek(source);week++){
            if(protectedDayIds(issuance,week).has(day.id))continue;
            const rows=reviewWeek(candidate,week,legacyExercises).sessions
                .find(d=>d.exercises.some(e=>e.shellDayId===day.id))?.exercises;
            if(!rows||day.primaryIndex>=rows.length)
                refuse('The reviewed workout does not retain its primary slot.');
            writeReviewedWeekRoster(staged,candidate,day.id,week,rows);
        }
    }
    for (const day of source.days) for (let slot=0;slot<day.exercises.length;slot++) {
        if(resizedDays.has(day.id))continue;
        const key = day.id + ':' + slot;
        if (!staged.nextWeekPrescriptions?.[key] || !candidate.nextWeekPrescriptions?.[key])
            refuse('A saved prescription slot is missing.');
        for (let week=review.firstWeek;week<=lastWorkWeek(source);week++) {
            if(protectedDayIds(issuance,week).has(day.id))continue;
            const original = getNextShellCell(source,day,slot,week);
            const proposed = getNextShellCell(candidate,candidate.days.find(d=>d.id===day.id),slot,week);
            if (!original || !proposed || original.role !== proposed.role)
                refuse('The proposed strength or accessory role changed. Review a roster-aware revision.','layout');
            const raw=clone(candidate.nextWeekPrescriptions[key][week]);
            if(rosterChanged || hasExplicitWeekRoster(source)) {
                const reviewed=review.weeks.find(w=>w.after.week===week)?.after.sessions
                    .flatMap(d=>d.exercises).find(e=>e.shellDayId===day.id&&e.slot===slot);
                if(!reviewed)refuse('The replacement slot was not included in the reviewed week.');
                // Keep original authored slots and all prior week cells. The
                // approved identity belongs only to this unissued week cell.
                raw.rosterIdentity={schemaVersion:1,legacyId:reviewed.legacyId,exerciseId:reviewed.exerciseId};
            }
            staged.nextWeekPrescriptions[key][week] = raw;
        }
    }
    // Some saved blocks still carry the cycle entry's split preference.
    // The audited, realized phase owns the topology for this revision.
    const stagedPreferences=staged.nextEngine.request.preferences;
    const savedSplit=staged.nextEngine.program.split.family;
    if(stagedPreferences?.lockedSplit && stagedPreferences.lockedSplit!==savedSplit)
        staged.nextEngine.request.preferences={...stagedPreferences,lockedSplit:savedSplit,preferredSplit:savedSplit};
    const request = normalizeRequest(staged.nextEngine.request);
    for (let week=review.firstWeek;week<=lastWorkWeek(source);week++) {
        const expected = reviewWeek(candidate,week,legacyExercises);
        const actual = reviewWeek(staged,week,legacyExercises);
        if (!same(executableWeek(actual),executableWeek(expected)))
            refuse('The staged revision differs from the reviewed executable week.');
        const snap = captureShellVolumeSnapshot(staged,week,legacyExercises);
        if (!snap || snap.missing || snap.sessions.some(s=>s.estimatedMinutes>s.maxMinutes) ||
            refreshWeekBlocking(source,staged,snap,request,week,issuance,legacyExercises).length)
            refuse('The staged revision no longer passes the source program training audit.');
    }
    // Check the actual earlier-week projections, not only copied raw cells.
    // Slot ownership, exercise resolution and shared metadata can alter an
    // executable prescription even if its underlying week cell is untouched.
    for(let week=1;week<review.firstWeek;week++)
        if(!same(reviewWeek(staged,week,legacyExercises),reviewWeek(source,week,legacyExercises)))
            refuse('An earlier protected training week would change.');
    if(source.config?.deload && !same(reviewWeek(staged,totalWeeks(source),legacyExercises),reviewWeek(source,totalWeeks(source),legacyExercises)))
        refuse('The authored recovery week would change.');
    if(issuance.endlessWave){
        const replay=p=>analyzeShellHistoryForNextEngine(p,history,legacyExercises).workouts;
        const before=replay(source),after=replay(staged);
        if(before.length!==issuance.endlessWave.historyKeys.length||!same(before,after))
            refuse('Continuous optimization would alter historical workout replay.');
    }
    return staged;
}

// A revision can be undone only while its changed sessions remain unissued.
// The revision metadata contains identities, not copied history or load data.
export function refreshUndoBoundary(review) {
    const evidence=JSON.parse(review.sourceEvidence);
    if(review.mode==='manual_week')return {firstWeek:review.edit.week,
        protectedDayIds:evidence.source.days.filter(d=>d.id!==review.edit.dayId).map(d=>d.id)};
    if(evidence.issuance.endlessWave)return {firstWeek:1,protectedDayIds:[],waveHistoryKeys:evidence.issuance.endlessWave.historyKeys};
    const protectedSessions=evidence.issuance.issuedSessions ?? [];
    return {firstWeek:review.firstWeek,protectedDayIds:protectedSessions.filter(s=>s.weekIndex===review.firstWeek).map(s=>s.dayId)};
}
// A restore can cross several refreshes. Its new redo snapshot is fenced
// by the earliest affected week, and only days protected by every boundary
// in that week may still be regarded as unchanged.
export function combineRefreshUndoBoundaries(boundaries) {
    if(!Array.isArray(boundaries)||!boundaries.length||boundaries.some(b=>!Number.isInteger(b?.firstWeek)||b.firstWeek<1||!Array.isArray(b.protectedDayIds)))
        refuse('The refresh revision boundary is unavailable.');
    const firstWeek=Math.min(...boundaries.map(b=>b.firstWeek));
    const earliest=boundaries.filter(b=>b.firstWeek===firstWeek);
    const protectedDayIds=[...new Set(earliest[0].protectedDayIds)].filter(id=>earliest.every(b=>b.protectedDayIds.includes(id)));
    const calendar=boundaries.filter(b=>Array.isArray(b.calendarProgramIds));
    if(calendar.length&&calendar.some(b=>!same(b.calendarProgramIds,calendar[0].calendarProgramIds)||
        !same(b.calendarHistoryKeys,calendar[0].calendarHistoryKeys)))
        refuse('Cannot combine revisions across different training calendars.');
    const calendarGuard=calendar.length?{
        calendarProgramIds:calendar[0].calendarProgramIds,calendarHistoryKeys:calendar[0].calendarHistoryKeys
    }:{};
    const waveBoundaries=boundaries.filter(b=>Array.isArray(b.waveHistoryKeys));
    if(waveBoundaries.length){
        if(waveBoundaries.length!==boundaries.length||waveBoundaries.some(b=>!same(b.waveHistoryKeys,waveBoundaries[0].waveHistoryKeys)))
            refuse('Cannot combine revisions across different continuous waves.');
        return {firstWeek,protectedDayIds,waveHistoryKeys:waveBoundaries[0].waveHistoryKeys,...calendarGuard};
    }
    return {firstWeek,protectedDayIds,...calendarGuard};
}
export function refreshUndoAllowed(program, boundary, history, inProgress) {
    if(!program?.id||!Number.isInteger(boundary?.firstWeek)||boundary.firstWeek<1||!Array.isArray(boundary.protectedDayIds)||
        !Array.isArray(history)||inProgress!==false)return false;
    if(Array.isArray(boundary.calendarProgramIds)&&(!boundary.calendarProgramIds.includes(program.id)||
        !same(boundary.calendarHistoryKeys,boundary.calendarProgramIds.flatMap(id=>waveHistoryKeys({id},history)))))return false;
    if(Array.isArray(boundary.waveHistoryKeys))return program.config?.endless===true&&same(boundary.waveHistoryKeys,waveHistoryKeys(program,history));
    const protectedIds=new Set(boundary.protectedDayIds);
    return !history.some(h=>h.programId===program.id&&(!Number.isInteger(h.weekIndex)||
        h.weekIndex<1||h.weekIndex>boundary.firstWeek||(h.weekIndex===boundary.firstWeek&&!protectedIds.has(h.dayId))));
}

// No completed/issued day has ever used this program identity. The existing
// revision mechanism can replace the roster without ambiguous history. Keep
// athlete-owned program metadata and verify the exact candidate; unsupported
// slot-attached customizations fail closed instead of migrating by index.
function stageUnissuedRosterRefresh(review,{source,history,issuance,legacyExercises}) {
    if(source.config?.deload)refuse('Roster replacements would also change the protected recovery week.','recovery_roster');
    if(review.firstWeek!==1||issuance.issuedWeeks.length||
        (issuance.issuedSessions??[]).length||history.some(h=>h.programId===source.id))
        refuse('Exercise replacements in a started program need historical roster routing.');
    // assertRefreshBoundary has already independently verified an active or
    // future cycle owner. With no issued sessions, the full roster is safe
    // to replace under the original program and cycle identity.
    const candidate=review.candidate;
    const slotMetadata=['pairs','rounds','slotBias','autoVolume','progStyle','progStyleLifter'];
    if(slotMetadata.some(field=>Object.keys(source[field]??{}).length) ||
        Object.values(source.overrides??{}).some(o=>Object.keys(o??{}).some(k=>
            !['nextEngine','nextExerciseId','legacyExerciseId','prescriptionOwners','sets','reps','rir','rest','techOverride','role','progressionStyle'].includes(k))))
        refuse('This roster contains custom slot metadata that cannot be migrated safely.');
    const staged={...clone(source),
        days:candidate.days.map(d=>{
            const prior=source.days.find(x=>x.id===d.id);
            if(!prior)refuse('The candidate changes saved day identities.');
            return {...clone(prior),...clone(d),label:prior.label};
        }),
        overrides:clone(candidate.overrides),ss:clone(candidate.ss??{}),
        nextWeekPrescriptions:clone(candidate.nextWeekPrescriptions),
        nextEngine:{...clone(source.nextEngine),...clone(candidate.nextEngine),baseRequest:clone(source.nextEngine.baseRequest??source.nextEngine.request),
            cycleState:clone(source.nextEngine.cycleState??candidate.nextEngine.cycleState),
            ...(source.nextEngine.cycleTemplate?{cycleTemplate:clone(source.nextEngine.cycleTemplate)}:{})},
        engineSourceVersion:candidate.engineSourceVersion
    };
    if(issuance.futurePreview&&staged.optimizedCopyOf?.sourceCycleId){
        // Preserve verified original-load links for retained physical
        // identities only. A new exercise never inherits another load.
        const before=cellsByIdentity(reviewWeek(source,1,legacyExercises));
        const after=cellsByIdentity(reviewWeek(staged,1,legacyExercises));
        const references=staged.optimizedCopyOf.startingReferences??[];
        if(!Array.isArray(references))refuse('Copied starting-load evidence is invalid.');
        staged.optimizedCopyOf={...staged.optimizedCopyOf,
            retainedExerciseKeys:[...new Set([...(staged.optimizedCopyOf.retainedExerciseKeys??[]),...review.retainedExerciseKeys])].sort(),
            startingReferences:references.filter(row=>{
                const old=[...before.values()].find(e=>e.shellDayId===row.dayId&&e.legacyId===row.legacyId&&e.exerciseId===row.exerciseId);
                const next=old&&after.get(old.key);
                return !!next&&next.shellDayId===old.shellDayId&&next.legacyId===old.legacyId&&next.role===old.role;
            })};
    }
    const req=normalizeRequest(staged.nextEngine.request);
    for(let week=1;week<=totalWeeks(source);week++){
        // Authored labels do not affect training; all executable slots must match.
        const normalizedView=p=>executableWeek(reviewWeek(p,week,legacyExercises));
        if(!same(normalizedView(staged),normalizedView(candidate)))
            refuse('The revised roster differs from the reviewed prescriptions.');
        const snap=captureShellVolumeSnapshot(staged,week,legacyExercises);
        if(!snap||snap.missing||snap.sessions.some(s=>s.estimatedMinutes>s.maxMinutes)||
            auditProgram({...staged.nextEngine.program,sessions:snap.sessions,events:snap.events,muscleLedger:snap.muscleLedger},req,{skipRecoveryRealization:true}).result!=='pass')
            refuse('The revised roster does not pass the training audit.');
    }
    return staged;
}
