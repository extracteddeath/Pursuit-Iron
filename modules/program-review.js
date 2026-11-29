import { exerciseAt, computeCell, weeksOf, EX_BY_ID, PROG_STYLES, estimateMinutesFor, trainingMaxForUnit, reviewRemainingProgramRefresh, stageRemainingRefreshRevision, normalizeHistoryEntries } from './engine-api.js';

// Reviews read the same week cells as Plan and Workout. The generated/repair result is retained
// and applied verbatim; pressing Apply never rolls the generator a second time.
const clone = value => JSON.parse(JSON.stringify(value));
export const programReviewKey = program => JSON.stringify(program);
const text = value => Array.isArray(value) ? value.join('–') : String(value ?? '');
const cellText = (program, day, slot, week) => {
    const id=exerciseAt(program,day,slot,week);
    const cell = computeCell(program, day, id, slot, week);
    if (!cell || cell.missing) return 'Prescription unavailable';
    const style = cell.progressionStyle || program.progStyle?.[id];
    const identityLabel=id!==day.exercises[slot]?`${EX_BY_ID[id]?.name||id}: `:'';
    return `${identityLabel}${cell.sets} × ${text(cell.reps)} · ${text(cell.rir)} RIR`
        + (cell.rest != null ? ` · ${cell.rest}s rest` : '')
        + (cell.tech ? ` · ${cell.tech}` : '')
        + (style ? ` · ${PROG_STYLES[style] || style}` : '')
        + (program.ss?.[`${day.id}:${slot}`] && !program.config?.noSupersets ? ' · superset' : '')
        + (program.rounds?.[`${day.id}:${slot}`] ? ` · ${program.rounds[`${day.id}:${slot}`]} rounds` : '');
};
const runs = values => {
    const groups = [];
    values.forEach((value, index) => {
        const last = groups[groups.length - 1];
        if (last?.value === value) last.end = index + 1;
        else groups.push({ start: index + 1, end: index + 1, value });
    });
    return groups.map(g => `W${g.start}${g.end !== g.start ? '–' + g.end : ''}: ${g.value}`);
};
const settings = [
    ['goal', 'Goal', v => ({ strength: 'Strength', hypertrophy: 'Muscle', both: 'Both' })[v] || v],
    ['session', 'Session length', v => ({ s20: 'Up to 20 min', s40: '20–40 min', s60: '40–60 min', s90: '60–90 min', s120: '90–120 min', s150: 'Over 120 min' })[v] || v],
    ['progression', 'Progression', v => v === 'manual' ? 'Authored targets' : 'Automatic'],
    ['barbellCap', 'Barbell limit', v => v == null ? 'No limit' : String(v)],
    ['noBodyweight', 'Bodyweight exercises', v => v ? 'Excluded' : 'Allowed'],
    ['noSupersets', 'Supersets', v => v ? 'Disabled' : 'Allowed'],
    ['volumeApproach', 'Volume approach', v => v === 'minimalist' ? 'Lower volume' : 'Standard'],
    ['assistance', 'Assistance', v => v || 'Default']
];
export function reviewProgramChanges(before, after) {
    const config = settings.flatMap(([key, label, format]) => {
        const a = format(before.config?.[key]), b = format(after.config?.[key]);
        return a !== b ? [{ label, before: a, after: b }] : [];
    });
    if (weeksOf(before) !== weeksOf(after)) config.push({ label: 'Block length', before: `${weeksOf(before)} weeks`, after: `${weeksOf(after)} weeks` });
    const beforeUnit = before.trainingMaxUnit || before.config?.unit || 'lb';
    const afterUnit = after.trainingMaxUnit || after.config?.unit || 'lb';
    for (const id of new Set([...Object.keys(before.trainingMax || {}), ...Object.keys(after.trainingMax || {})])) {
        const a = trainingMaxForUnit(before, id, beforeUnit) || 0;
        const b = trainingMaxForUnit(after, id, afterUnit) || 0;
        if (a === b && (a === 0 || beforeUnit === afterUnit)) continue;
        config.push({ label: `${EX_BY_ID[id]?.name || id} training max`,
            before: a > 0 ? `${a} ${beforeUnit}` : 'Not set', after: b > 0 ? `${b} ${afterUnit}` : 'Not set' });
    }
    for (const [key, label] of [['folder', 'Folder'], ['description', 'Description']]) {
        if ((before[key] || '') !== (after[key] || '')) config.push({ label, before: before[key] || 'None', after: after[key] || 'None' });
    }
    if (JSON.stringify(before.schedule || {}) !== JSON.stringify(after.schedule || {})) {
        const schedule = p => Object.entries(p.schedule || {}).map(([weekday, id]) =>
            `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][Number(weekday)] || weekday}: ${p.days.find(d => d.id === id)?.label || id}`).join(' · ') || 'Rotation';
        if (schedule(before) !== schedule(after)) config.push({ label: 'Schedule', before: schedule(before), after: schedule(after) });
    }
    const usedDays = new Set(), retainedIds = new Set((after.days || []).map(d => d.id));
    const days = (after.days || []).map((day, index) => {
        const oldIndex = before.days.findIndex(d => d.id === day.id);
        const fallback = before.days[index];
        const prev = oldIndex >= 0 ? before.days[oldIndex]
            : (!usedDays.has(index) && fallback && !retainedIds.has(fallback.id) ? fallback : null);
        if (prev) usedDays.add(before.days.indexOf(prev));
        const used = new Set(), rows = [];
        day.exercises.forEach((id, slot) => {
            const oldSlot = prev?.exercises.findIndex((other, i) => other === id && !used.has(i)) ?? -1;
            if (oldSlot >= 0) used.add(oldSlot);
            const a = oldSlot >= 0 ? Array.from({ length: weeksOf(before) }, (_, i) => cellText(before, prev, oldSlot, i + 1)) : [];
            const b = Array.from({ length: weeksOf(after) }, (_, i) => cellText(after, day, slot, i + 1));
            if (oldSlot !== slot || JSON.stringify(a) !== JSON.stringify(b)) rows.push({ id, name: EX_BY_ID[id]?.name || id,
                kind: oldSlot < 0 ? 'Added' : oldSlot !== slot ? 'Moved / updated' : 'Updated', before: a.length ? runs(a) : ['Not in this day'], after: runs(b) });
        });
        (prev?.exercises || []).forEach((id, slot) => {
            if (!used.has(slot)) rows.push({ id, name: EX_BY_ID[id]?.name || id, kind: 'Removed',
                before: runs(Array.from({ length: weeksOf(before) }, (_, i) => cellText(before, prev, slot, i + 1))), after: ['Removed from this day'] });
        });
        if (prev?.note !== day.note) rows.push({ id: 'note', name: 'Day note', kind: 'Updated', before: [prev?.note || 'None'], after: [day.note || 'None'] });
        return { id: day.id, label: day.label, rows, beforeMinutes: prev ? estimateMinutesFor(before, prev, 1) : 0, afterMinutes: estimateMinutesFor(after, day, 1) };
    });
    before.days.forEach((day, index) => {
        if (!usedDays.has(index)) days.push({ id: day.id, label: day.label, rows: [{ id: 'day', name: day.label, kind: 'Day removed',
            before: day.exercises.map(id => EX_BY_ID[id]?.name || id), after: ['Removed from the schedule'] }], beforeMinutes: estimateMinutesFor(before, day, 1), afterMinutes: 0 });
    });
    return { config, days: days.filter(d => d.rows.length || d.beforeMinutes !== d.afterMinutes), count: days.reduce((n, d) => n + d.rows.length, 0) + config.length };
}

// Exact, bounded snapshots include overrides, settings, schedule and generated prescriptions.
// A seed alone cannot restore an edited plan, a changed goal, or an older engine's result.
export function withProgramRevision(before, after, label, now = Date.now()) {
    if (!before || before.id !== after?.id) throw new Error('A program revision must keep its identity.');
    const snapshot = clone(before);
    delete snapshot.layoutHistory;
    const entries = [{ at: now, label, program: snapshot }, ...(before.layoutHistory || [])];
    const history = [];
    let bytes = 0;
    for (const entry of entries.slice(0, 3)) {
        const size = JSON.stringify(entry).length;
        if (bytes + size > 1500000) break;
        history.push(clone(entry)); bytes += size;
    }
    if (!history.length) throw new Error('This plan is too large to keep an undo copy. Export it before rebuilding.');
    return { ...clone(after), layoutHistory: history };
}


// Archive migration is deliberately a fresh, separately identified copy.
// Do not move old workout records or guess which legacy slot fields were
// generated versus explicitly authored. The caller supplies live issuance,
// drafts and the complete saved library when reviewing AND applying.
export function legacyOptimizationCopyBlockReason(source,{history=[],saved=[],drafts={},inProgress=false}={}){
    if(!source?.id || source.engineSource==='pursuit-next' || source.cycleId || source.custom || source.quick || source.config?.endless || source.config?.split==='custom')
        return 'This plan needs a different protected migration.';
    if(inProgress) return 'Finish or discard the workout in progress first.';
    if(drafts[source.id]) return 'Save or discard the archived draft first.';
    if(history.some(h=>h.programId===source.id)) return 'This archived plan has logged workouts; a continuation migration must preserve its original physical load and day identities.';
    if(saved.some(p=>p.optimizedCopyOf?.sourceId===source.id)) return 'An optimized copy already exists in your library.';
    const cfg=source.config;
    if(!cfg || !Array.isArray(source.days) || !source.days.length || Number(cfg.days)!==source.days.length ||
        !Number.isInteger(cfg.weeks) || cfg.weeks<1 || !['strength','hypertrophy','both'].includes(cfg.goal) ||
        !['novice','intermediate','advanced'].includes(cfg.experience) ||
        !cfg.split || !cfg.session || !Array.isArray(cfg.equipment) || !cfg.equipment.length)
        return 'The archived training settings are incomplete; review a migration separately.';
    if(cfg.progression==='manual' || cfg.percentScheme || ['overrides','progStyle','progStyleLifter','trainingMax','pairs','rounds','ss','slotBias','weekOff','autoVolume','nextWeekPrescriptions','layoutHistory'].some(k=>Object.keys(source[k]??{}).length) ||
        source.days.some(d=>d.note || !Array.isArray(d.exercises) || !d.exercises.length || d.exercises.some(id=>!EX_BY_ID[id] || EX_BY_ID[id].custom)))
        return 'Authored targets, custom exercises or layout metadata require a protected manual migration.';
    return '';
}
export function reviewLegacyOptimizationCopy(source,candidate,context){
    const blocked=legacyOptimizationCopyBlockReason(source,context);
    if(blocked)throw new Error(blocked);
    if(!candidate?.id || candidate.id===source.id || context.saved?.some(p=>p.id===candidate.id) ||
        candidate.engineSource!=='pursuit-next' || candidate.nextEngine?.program?.audit?.result!=='pass' ||
        JSON.stringify(source.config)!==JSON.stringify(candidate.config) ||
        candidate.days.length!==source.days.length || weeksOf(candidate)!==weeksOf(source))
        throw new Error('A separately identified passing candidate with the saved settings is required.');
    // A saved weekday assignment is athlete-owned. A different generated
    // schedule must not be silently substituted, even in this copy path.
    const weekdayLayout=p=>Object.entries(p.schedule??{}).map(([weekday,id])=>[weekday,p.days.findIndex(d=>d.id===id)]);
    if(Object.keys(source.schedule??{}).length && JSON.stringify(weekdayLayout(source))!==JSON.stringify(weekdayLayout(candidate)))
        throw new Error('The archived weekday schedule needs a protected migration.');
    const copy={...clone(candidate),name:(source.name||'Program')+' · Optimized copy',
        folder:source.folder,description:source.description,
        optimizedCopyOf:{sourceId:source.id,sourceVersion:source.engineSourceVersion??source.engineV??null,targetVersion:candidate.engineSourceVersion??null}};
    return {sourceEvidence:programReviewKey(source),candidate:copy,changes:reviewProgramChanges(source,copy)};
}


// Completed-program reuse is an explicit copy, not an in-place refresh or
// historical load migration. The source remains in its original cycle/store.
export function completedOptimizationSource(source,{history=[],cycles=[]}={}){
    if(!source?.id||source.engineSource!=='pursuit-next'||source.config?.endless||!source.nextEngine?.request||!source.nextEngine?.program||!Array.isArray(source.days)||!source.days.length)return false;
    if(source.cycleId){
        const owner=cycles.find(c=>c.id===source.cycleId), index=source.cycleIndex;
        return !!owner&&Number.isInteger(index)&&owner.blockIds?.[index]===source.id&&owner.blockMeta?.[index]?.id===source.id&&
            owner.blockMeta[index].preview!==true&&source.nextEngine?.cycleTemplate?.preview!==true&&
            (owner.done===true||Number.isInteger(owner.activeBlock)&&index<owner.activeBlock);
    }
    const normalized=normalizeHistoryEntries(history,source.id);
    if(normalized.excluded.length)return false;
    const total=Number(source.config?.weeks??source.weeks)+(source.config?.deload?1:0);
    if(!Number.isInteger(total)||total<1)return false;
    const completed=new Set(normalized.entries.filter(h=>Number.isInteger(h.weekIndex)&&h.weekIndex>=1&&h.weekIndex<=total&&source.days.some(d=>d.id===h.dayId)).map(h=>JSON.stringify([h.weekIndex,h.dayId])));
    return source.days.every(d=>Array.from({length:total},(_,i)=>i+1).every(w=>completed.has(JSON.stringify([w,d.id]))));
}
export function completedOptimizationCopyBlockReason(source,context){
    if(!completedOptimizationSource(source,context))return 'A verified completed program or cycle block is required.';
    if(context.inProgress)return 'Finish or discard the workout in progress first.';
    if(context.drafts?.[source.id])return 'Save or discard the original draft first.';
    if(context.saved?.some(p=>p.optimizedCopyOf?.sourceId===source.id))return 'An optimized copy already exists in your library.';
    if(source.config?.percentScheme||Object.keys(source.nextEngine.request.customExercises??{}).length)
        return 'Percentage schemes or custom exercise catalogs need a separate protected migration.';
    return '';
}
export function reviewCompletedOptimizationCopy(source,candidate,context,legacyExercises){
    const reason=completedOptimizationCopyBlockReason(source,context);
    if(reason)throw new Error(reason);
    if(!candidate?.id||candidate.id===source.id||context.saved?.some(p=>p.id===candidate.id))
        throw new Error('A new copy needs a separate program ID.');
    const detached=clone(source);
    const {cycleTemplate,...nextEngine}=detached.nextEngine;
    detached.nextEngine=nextEngine;
    delete detached.cycleId;delete detached.cycleIndex;delete detached.blockLabel;
    delete detached.layoutHistory;delete detached.programmingRefresh;delete detached.optimizedCopyOf;
    const input={source:detached,candidate,firstWeek:1,history:[],issuance:{firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false},legacyExercises};
    const refresh=reviewRemainingProgramRefresh(input);
    const staged=stageRemainingRefreshRevision(refresh,input);
    const copy={...staged,id:candidate.id,name:(source.name||'Program')+' · Optimized copy',createdAt:candidate.createdAt,updatedAt:candidate.createdAt,
        nextEngine:{...staged.nextEngine,cycleState:clone(candidate.nextEngine.cycleState)},
        programmingRefresh:{targetVersion:candidate.engineSourceVersion,firstWeek:1,scope:'remaining'},
        optimizedCopyOf:{sourceId:source.id,sourceVersion:source.engineSourceVersion??null,targetVersion:candidate.engineSourceVersion??null}};
    return {sourceEvidence:programReviewKey(source),ownerEvidence:programReviewKey(context.cycles?.find(c=>c.id===source.cycleId)??null),
        historyEvidence:programReviewKey(context.history.filter(h=>h.programId===source.id)),
        generationCandidate:clone(candidate),candidate:copy,changes:reviewProgramChanges(source,copy),refresh};
}
