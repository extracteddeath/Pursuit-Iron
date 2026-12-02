import { generateNextCycleForShell, generateForecastRefreshForShell, assertForecastPredecessorContinuity, strengthEntryMinimumSets } from './cycle-runtime-adapter.js';
import { shellConfigToNextRequest } from './app-shell-adapter.js';
import { computeCell, exerciseAt, weeksOf, effortBounds } from '../training-domain/records.js';
import { nextExerciseIdForShellExercise, shellPrescriptionFieldOwner, styleFor } from './shell-projection.js';
import { createExerciseMap } from './exercise-db.js';
import { publicMevLedger } from './public-mev.js';
import { SUPPORTED_SPLIT_FAMILIES, splitSupportsTrainingDays } from './topology.js';
import { reviewWeek, forecastOptimizationContinuityReason, hypertrophyOptimizationContinuityReason } from './program-refresh-review.js';

/**
 * M311. A saved cycle can opt into the new optimizer without being recreated.
 * This changes the future generation policy only; no preview, training log,
 * active block, manual edit, or split explicitly authored for a later block is
 * rewritten. The existing advance-cycle worker applies these flags when it
 * builds the next block from completed training evidence.
 */
export function upgradeExistingCycleToAdaptive(cycle, saved = [], history = [], now = Date.now()) {
    if (!cycle || cycle.engineSource !== 'pursuit-next' || !cycle.nextEngineCycle
        || !Array.isArray(cycle.nextEngineCycle.plannedBlocks)
        || !cycle.nextEngineCycle.baseRequest || !cycle.nextEngineCycle.baseConfig)
        throw new Error('This older cycle does not have the engine data needed for a safe adaptive upgrade.');
    if (cycle.done)
        throw new Error('Completed cycles cannot be changed. Start a new adaptive cycle instead.');
    const ids = cycle.blockIds || [], meta = cycle.blockMeta || [];
    const active = Number(cycle.activeBlock);
    if (!Number.isInteger(active) || active < 0 || active >= ids.length - 1
        || meta.length !== ids.length || meta.some((m, i) => m?.id !== ids[i]))
        throw new Error('This cycle has no valid upcoming block to adapt.');
    const byId = new Map(saved.filter(Boolean).map(p => [p.id, p]));
    if (!ids.every(id => byId.has(id)))
        throw new Error('A cycle block is missing. The existing program was not modified.');
    const futureIds = new Set(ids.slice(active + 1));
    if (history.some(entry => futureIds.has(entry?.programId)))
        throw new Error('A future block already has recorded workouts, so it cannot be upgraded safely.');
    if (cycle.adaptExercises === true && cycle.adaptTrainingSplit === true
        && cycle.nextEngineCycle.adaptBetweenBlocks === true
        && cycle.nextEngineCycle.adaptTrainingSplit === true)
        return { cycle, changed: false };
    const legacyBridge = !!cycle.nextEngineCycle.legacyFirstBlockId && active === 0;
    return {
        changed: true,
        cycle: {
            ...cycle,
            adaptExercises: true,
            adaptTrainingSplit: true,
            adaptiveUpgrade: {
                enabledAt: now,
                activeBlockAtUpgrade: active,
                awaitingBoundary: true,
                firstFixedLegacyBridge: legacyBridge
            },
            nextEngineCycle: {
                ...cycle.nextEngineCycle,
                adaptBetweenBlocks: true,
                adaptTrainingSplit: true,
                baseConfig: {
                    ...cycle.nextEngineCycle.baseConfig,
                    cycleAdapt: true,
                    cycleAdaptSplit: true
                }
            }
        }
    };
}

// Fixed means one explicit weekly structure for every remaining authored phase.
// An incompatible authored split or day count must be edited separately, never discarded.
export function futureFixedSplitOptions(cycle) {
    const snap=cycle?.nextEngineCycle, active=Number(cycle?.activeBlock);
    if(!snap?.baseConfig||!Array.isArray(snap.plannedBlocks)||!Number.isInteger(active)||active<0||cycle.done)return [];
    const specs=(cycle.blockMeta??[]).slice(active+1).map(meta=>snap.plannedBlocks[meta.plannedIndex]);
    if(!specs.length||specs.some(spec=>!spec))return [];
    return SUPPORTED_SPLIT_FAMILIES.filter(split=>split!=="custom"&&specs.every(spec=>
        (!spec.split||spec.split===split)&&splitSupportsTrainingDays(split,Number(spec.days??snap.baseConfig.days))));
}

// Refresh forecasts through the existing generator, retaining the cycle's identities
// and authored phase sequence. No completed/current training is regeneration input.
export function refreshAdaptiveCyclePreviews(options) {
    const { saved = [], history = [], legacyExercises = [], equipment, makeId } = options;
    const upgraded = upgradeExistingCycleToAdaptive(options.cycle, saved, history, options.now);
    const cycle = upgraded.cycle, active = Number(cycle.activeBlock), ids = cycle.blockIds;
    const current = saved.find(p => p.id === ids[active]);
    const future = ids.slice(active + 1).map(id => saved.find(p => p.id === id));
    if (!Array.isArray(equipment)) throw new Error('Choose the gym equipment before refreshing future blocks.');
    // A copied phase owns its original-load links and exercise choices. The
    // ordinary gym-refresh path has no review for remapping those identities.
    if (future.some(p=>p.optimizedCopyOf?.sourceCycleId))
        throw new Error('An optimized cycle copy has protected future phases. Review the copied cycle before rebuilding its forecasts.');
    // Week-specific manual edits are durable executable prescriptions, not
    // ordinary generation mirrors. This path replaces complete future blocks,
    // so refuse until the user can retain or explicitly remove these edits.
    const assignedDays = schedule => JSON.stringify(Object.entries(schedule || {})
        .filter(([,id]) => id != null).sort(([a],[b]) => a.localeCompare(b)));
    if (future.some(p => p.scheduleEdited ||
        (p.scheduleBase != null && assignedDays(p.schedule) !== assignedDays(p.scheduleBase))))
        throw new Error('A future block has a manually edited training schedule. Its saved weekdays must be preserved before refreshing.');
    if (future.some(p => p.edited ||
        Object.values(p.overrides || {}).some(o => ['sets','reps','rir','rest','tech','role','progressionStyle'].some(field => shellPrescriptionFieldOwner(p,o,field) === 'user')) ||
        Object.entries(p.progStyle || {}).some(([key,value]) =>
            value && value !== 'auto' && styleFor(p,key) !== 'auto') ||
        Object.values(p.nextWeekPrescriptions || {}).some(weeks =>
            Object.values(weeks || {}).some(cell => cell?.weekOverride != null))))
        throw new Error('A future block has manual edits. Keep or remove those edits before rebuilding its preview.');
    const preserveSavedSplits = options.preserveSavedSplits === true;
    const specs = future.map((p, offset) => {
        const meta = cycle.blockMeta[active + 1 + offset];
        const authored = cycle.nextEngineCycle.plannedBlocks[meta.plannedIndex];
        if (!authored) throw new Error('A future block is missing its authored phase. Nothing was changed.');
        return { ...authored, ...(preserveSavedSplits?{split:p.config.split,days:p.days.length}:{}),
            phase: meta.phase || authored.phase, weeks: weeksOf(p), label: meta.label || authored.label };
    });
    const fixedSplit=options.fixedSplit??null;
    if(fixedSplit!==null&&!futureFixedSplitOptions(cycle).includes(fixedSplit))
        throw new Error('The selected fixed split conflicts with a future block’s authored split or training-day count. Nothing was changed.');
    const adaptTrainingSplit=preserveSavedSplits ? !!options.cycle.adaptTrainingSplit : fixedSplit===null;
    const config = { ...cycle.nextEngineCycle.baseConfig, ...(fixedSplit?{split:fixedSplit}:{}), equipment: [...equipment], name: cycle.name, cycleAdaptSplit:adaptTrainingSplit };
    // Native snapshots already have the canonical executable projection. Legacy
    // custom blocks read their exact cells, then share the same event/region owners.
    const previousVolumeSnapshot = authoredCycleExitSnapshot(current, legacyExercises);
    let generated;
    if (preserveSavedSplits && current.nextEngine?.program && future.every((p,i)=>
        p.nextEngine?.cycleTemplate?.preview === true &&
        ['strength_accumulation','intensification','peak'].includes(specs[i].phase))) {
        let previous = current;
        const blocks = future.map(source => {
            const forecast = generateForecastRefreshForShell({ refreshSource:source, forecastPredecessor:previous,
                legacyExercises, equipment, banned:options.banned || [], makeId }).program;
            previous = { ...forecast, id:source.id, cycleId:cycle.id, cycleIndex:source.cycleIndex };
            return previous;
        });
        const gym = shellConfigToNextRequest(config,options.banned || [],legacyExercises,cycle.seed).equipment.available;
        const baseRequest = cycle.nextEngineCycle.baseRequest;
        generated = { blocks, baseRequest: { ...baseRequest, equipment: { ...baseRequest.equipment, available:gym } } };
    } else generated = generateNextCycleForShell({ templateId: 'custom', config, blocks: specs,
        existingBlockWeeks: weeksOf(current), seed: cycle.seed, legacyExercises, makeId,
        banned: options.banned || [], adaptBetweenBlocks: true, adaptTrainingSplit,
        // The authored current block is NOT a fresh cycle entry. Carry its
        // verified phase identity into the first future-block generator so
        // it can preserve custom exercise coverage, not only aggregate sets.
        previousShell: current, previousVolumeSnapshot,
        previousPhase: cycle.blockMeta[active]?.phase });
    if(fixedSplit&&generated.blocks.some(p=>p.config.split!==fixedSplit))
        throw new Error('The engine could not certify that fixed split for every remaining phase. Nothing was changed.');
    const blocks = generated.blocks.map((p, offset) => {
        const index = active + 1 + offset, meta = cycle.blockMeta[index];
        return { ...p, icon: future[offset].icon, iconColor: future[offset].iconColor, folder: future[offset].folder,
            createdAt: future[offset].createdAt ?? p.createdAt, id: ids[index], cycleId: cycle.id, cycleIndex: index,
            name: future[offset].name, blockLabel: meta.label,
            nextEngine: { ...p.nextEngine, cycleTemplate: { ...p.nextEngine.cycleTemplate,
                templateId: cycle.templateId, plannedIndex: meta.plannedIndex, blockIndex: index, preview: true } } };
    });
    for (const [offset, block] of blocks.entries()) {
        const source = future[offset];
        const phase = specs[offset].phase;
        const previous = blocks[offset-1] ?? current;
        if (source.days.length !== block.days.length || !!source.config.deload !== !!block.config.deload ||
            (preserveSavedSplits && source.config.split !== block.config.split))
            throw new Error(`${block.blockLabel} refresh would change its saved training calendar or split.`);
        if (previous.nextEngine?.program)
            assertForecastPredecessorContinuity(previous,block,legacyExercises);
        const predecessorSets = previous.nextEngine?.program
            ? reviewWeek(previous,weeksOf(previous),legacyExercises).sets
            : (offset===0 ? previousVolumeSnapshot?.sessions.reduce((sum,day)=>sum+day.exercises.reduce((n,ex)=>n+ex.sets,0),0) : 0);
        const predecessorPhase = specs[offset-1]?.phase ?? cycle.blockMeta[active]?.phase;
        const strengthFloor = phase==='strength_accumulation' && predecessorPhase==='hypertrophy_accumulation' &&
            block.nextEngine.request.preferences.volumeApproach!=='minimalist'
            ? strengthEntryMinimumSets(predecessorSets,block.nextEngine.request) : 0;
        for (let week=1;week<=weeksOf(source);week++) {
            const before = reviewWeek(source,week,legacyExercises);
            const after = reviewWeek(block,week,legacyExercises);
            const matchTrainingDays = source.config.split === block.config.split;
            const reason = ['strength_accumulation','intensification','peak'].includes(phase)
                ? forecastOptimizationContinuityReason(phase,before,after,{matchTrainingDays,checkRegions:phase==='strength_accumulation'||preserveSavedSplits})
                : hypertrophyOptimizationContinuityReason(before,after);
            if (reason) throw new Error(`${block.blockLabel}, week ${week} (${before.sets} → ${after.sets} sets). ${reason}`);
            if (strengthFloor && after.sets<strengthFloor)
                throw new Error(`${block.blockLabel}, week ${week} would drop from ${predecessorSets} to ${after.sets} working sets across the block transition.`);
        }
    }
    return { changed: true, blocks, cycle: { ...cycle, adaptTrainingSplit,
        adaptExercises: preserveSavedSplits ? options.cycle.adaptExercises : cycle.adaptExercises,
        adaptiveUpgrade: { ...cycle.adaptiveUpgrade, fixedSplit: preserveSavedSplits ? options.cycle.adaptiveUpgrade?.fixedSplit ?? null : fixedSplit, awaitingBoundary: false, previewsRefreshedAt: options.now ?? Date.now(), equipment: [...equipment] },
        blockMeta: cycle.blockMeta.map((m,i) => i <= active ? m : { ...m, preview: true,
            splitDecision: blocks[i-active-1].nextEngine.cycleTemplate.splitDecision,
            split: blocks[i-active-1].config.split, days: blocks[i-active-1].days.length }),
        nextEngineCycle: { ...cycle.nextEngineCycle, adaptTrainingSplit,
            adaptBetweenBlocks: preserveSavedSplits ? options.cycle.nextEngineCycle.adaptBetweenBlocks : true,
            baseConfig: { ...config, cycleAdapt: preserveSavedSplits ? options.cycle.nextEngineCycle.baseConfig.cycleAdapt : true, cycleAdaptSplit: adaptTrainingSplit },
            baseRequest: generated.baseRequest, previewRevision: 1 } } };
}

export function authoredCycleExitSnapshot(current, legacyExercises = []) {
    let previousVolumeSnapshot = null;
    if (!current.nextEngine?.program && current.config?.goal !== 'strength') {
        const week = weeksOf(current), map = new Map(legacyExercises.map(ex => [ex.id, ex]));
        const sessions = current.days.map(day => {
            const label = String(day.label ?? '').toLowerCase();
            const intent = /\bfull[\s_-]*body\b/.test(label) ? 'full' : label.match(/^(upper|lower|push|pull|legs)\b/)?.[1];
            return { day: day.id, intent, exercises: day.exercises.map((_, slot) => {
                const id = exerciseAt(current, day, slot, week), ex = map.get(id), cell = computeCell(current, day, id, slot, week);
                const exerciseId = nextExerciseIdForShellExercise(ex);
                if (!exerciseId || cell.missing) throw new Error('The custom program has an unresolved exercise. Nothing was changed.');
                return { exerciseId, sets: Number(cell.sets) || 0, role: cell.role || (ex.type==='isolation'?'hypertrophy_isolation':'hypertrophy_compound'),
                    prescription: { reps: effortBounds(cell.reps) || [8,12], rir: effortBounds(cell.rir) || [2,2] } };
            }).filter(ex => ex.sets > 0) };
        });
        previousVolumeSnapshot = { sessions, regions: publicMevLedger(sessions, createExerciseMap()), missing: false };
    }
    return previousVolumeSnapshot;
}
