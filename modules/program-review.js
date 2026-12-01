import { exerciseAt, computeCell, weeksOf, EX_BY_ID, PROG_STYLES, estimateMinutesFor, trainingMaxForUnit, reviewRemainingProgramRefresh, stageRemainingRefreshRevision, normalizeHistoryEntries, completedHistorySets, historyExerciseMatches, nextExerciseIdForShellExercise, captureShellVolumeSnapshot, getNextShellCell, markUserPrescriptionOverride, canonicalRepRange, effortBounds, repeatCycleOptions } from './engine-api.js';
import { shellDayForWeek, shellSupersetLinked, resolveNextShellExerciseId, snapshotNextShellPrescription, resolveLegacyExerciseByIdentity } from './next-engine/shell-projection.js';
import { eligibleHistoryReference, validIssuedRoster } from './next-engine/workout-history-adapter.js';
import { reviewCompatibleProgramOptimization, endlessWaveBoundary, programmingVersionFor, auditLegacyPartialWeek, legacyLocalQualityCodes, legacyMigrationRevisionFor, restoreAuthoredAccessoryDose } from './next-engine/program-refresh-review.js';
import { nextSessionCursor, cycleConfigForStandaloneProgram } from './training-domain/programs.js';
import { cycleBlockMetadata, programWorkingWeeks } from './program-duration.js';
import { historyNumber, legacyMeasuredHistoryBoundary } from './next-engine/history-contract.js';
import { createExerciseMap, EXERCISE_MAP } from './next-engine/exercise-db.js';
import { makePlanned } from './next-engine/realizer-prescriptions.js';
import { phasePolicyFor, SUPPORTED_PHASES } from './next-engine/phase-policy.js';
import { prescriptionForSimulationWeek } from './next-engine/simulation.js';
import { reconcileShellWeekDose, enforceShellWeekCapacity } from './next-engine/volume-repair.js';
import { normalizeRequest } from './next-engine/prescription.js';
import { auditProgram } from './next-engine/arbiter.js';
import { redundantExercisePairs, authoredCurlFinisher } from './next-engine/exercise-economy.js';
import { assertForecastPredecessorContinuity } from './next-engine/cycle-runtime-adapter.js';
import { ENGINE_VERSION as CURRENT_PROGRAMMING_VERSION } from './next-engine/config.js';

// This is a discovery hint, not eligibility or an approval. The existing
// optimizer must still audit every candidate, history boundary and owner.
export function programmingUpgradeAvailable(program,library=[]){
    if(!program?.id||program.quick)return false;
    if(program.engineSource!=='pursuit-next')return !!(program.custom===true&&program.cycleId)||!library.some(p=>p.optimizedCopyOf?.sourceId===program.id);
    const parse=v=>typeof v==='string'&&/^\d+\.\d+\.\d+$/.test(v)?v.split('.').map(Number):null;
    const saved=parse(programmingVersionFor(program)),current=parse(CURRENT_PROGRAMMING_VERSION);
    if(!saved||!current||![...saved,...current].every(Number.isSafeInteger))return false;
    for(let i=0;i<3;i++)if(saved[i]!==current[i])return saved[i]<current[i];
    return false;
}


// The upgrade prompt is distinct from the explicit manual refresh/restart
// routes. Unknown versions still require review; an applied current version
// or a known newer version must not advertise another upgrade.
export function programmingReviewAvailable(program,library=[]){
    if(!program?.id||program.quick)return false;
    if(program.engineSource!=='pursuit-next')return programmingUpgradeAvailable(program,library);
    const version=programmingVersionFor(program);
    return typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version)
        ||programmingUpgradeAvailable(program,library);
}
export function cycleProgrammingReviewAvailable(cycle,library=[]){
    // A completed cycle is never optimized as a group (cycleOptimizationGroupReason
    // refuses it). Its blocks keep their individual copy route; the cycle-level
    // action would be a permanent dead end.
    if(!Array.isArray(cycle?.blockIds)||cycle.done)return false;
    const ids=cycle.blockIds.slice(Math.max(0,Number(cycle.activeBlock)||0));
    return ids.some(id=>programmingReviewAvailable(library.find(p=>p.id===id),library));
}

// Bulk review only lists plans the bulk path can actually change. Completed
// training (finished standalone programs, blocks of a done cycle) is refused
// there and only has an individual copy route, so it must not keep the Home
// banner armed.
export function programmingReviewLibrary(library,cycles,history=null){
    return library.filter(p=>{
        const owner=cycles.find(c=>c.blockIds?.includes(p.id));
        if(owner&&(owner.done||owner.blockIds.indexOf(p.id)<Number(owner.activeBlock||0)))return false;
        if(Array.isArray(history)&&completedOptimizationSource(p,{history,cycles}))return false;
        return programmingReviewAvailable(p,library);
    });
}

// Reviews read the same week cells as Plan and Workout. The generated/repair result is retained
// and applied verbatim; pressing Apply never rolls the generator a second time.
const clone = value => JSON.parse(JSON.stringify(value));
export const programReviewKey = program => JSON.stringify(program);
const text = value => Array.isArray(value) ? value.join('–') : String(value ?? '');
const cellText = (program, day, slot, week) => {
    const id=exerciseAt(program,day,slot,week);
    if(!id)return 'Not scheduled in this week';
    const cell = computeCell(program, day, id, slot, week);
    if (!cell || cell.missing) return 'Prescription unavailable';
    const style = cell.progressionStyle || program.progStyle?.[id];
    const identityLabel=id!==day.exercises[slot]?`${EX_BY_ID[id]?.name||id}: `:'';
    return `${identityLabel}${cell.sets} × ${text(cell.reps)} · ${text(cell.rir)} RIR`
        + (cell.rest != null ? ` · ${cell.rest}s rest` : '')
        + (cell.tech ? ` · ${cell.tech}` : '')
        + (style ? ` · ${PROG_STYLES[style] || style}` : '')
        + (shellSupersetLinked(program, day, slot, week) ? ' · superset' : '')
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
    ['deload', 'Scheduled deload', v => v ? 'Included' : 'None'],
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

// Review an in-place continuation by its actual per-week exercise identities,
// never by the base roster's positional slots. This is presentation only.
export function reviewContinuationChanges(review) {
    const after=review?.candidate, revision=after?.layoutHistory?.[0], before=revision?.program;
    const boundary=revision?.refreshBoundary;
    if(!review?.inPlace||!before||before.id!==after.id||!Number.isInteger(boundary?.firstWeek))return null;
    const last=weeksOf(after);
    if(boundary.firstWeek<1||boundary.firstWeek>last)return null;
    const project=(program,day,week)=>{
        if(!day)return new Map();
        const resolved=shellDayForWeek(program,day,week), seen=new Map();
        return new Map(resolved.exercises.filter(Boolean).map((id,slot)=>{
            const occurrence=(seen.get(id)??0)+1;seen.set(id,occurrence);
            return [id+':'+occurrence,{id,slot,name:EX_BY_ID[id]?.name||id,target:cellText(program,resolved,slot,week)}];
        }));
    };
    const weeks=[],retainedFinishers=new Map();
    for(let week=boundary.firstWeek;week<=last;week++){
        const days=[];
        for(const day of after.days){
            if(week===boundary.firstWeek&&boundary.protectedDayIds?.includes(day.id))continue;
            const a=project(before,before.days.find(d=>d.id===day.id),week),b=project(after,day,week);
            const retainedFinisher=rows=>rows.has('hammer:1')&&[...rows.values()].at(-1)?.id==='reverse-curl';
            if(retainedFinisher(a)&&retainedFinisher(b)){
                const item=retainedFinishers.get(day.id)??{day:day.label,weeks:[]};
                item.weeks.push(week);retainedFinishers.set(day.id,item);
            }
            const rows=[...new Set([...a.keys(),...b.keys()])].flatMap(key=>{
                const old=a.get(key),next=b.get(key);
                if(old&&next&&old.slot===next.slot&&old.target===next.target)return [];
                return [{key,name:(next??old).name,kind:!old?'Added':!next?'Removed':old.target!==next.target?'Targets updated':'Order changed',before:old??null,after:next??null}];
            });
            if(rows.length)days.push({id:day.id,label:day.label,rows});
        }
        if(days.length)weeks.push({week,days});
    }
    return {firstWeek:boundary.firstWeek,lastWeek:last,weeks,retainedFinishers:[...retainedFinishers.values()],
        protectedDayCount:boundary.protectedDayIds?.length??0,
        historicalOccurrences:after.nextEngine?.legacyMeasuredHistory?.occurrences?.length??0};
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
    const result={...clone(after),layoutHistory:history};
    // Preserve verified original custom-cycle migration evidence even when
    // ordinary subsequent revisions age it out of the bounded undo history.
    // This archive is provenance only: it is not a new undo destination.
    if(before.nextEngine?.legacyMeasuredHistory&&after.nextEngine?.legacyMeasuredHistory&&
        programReviewKey(before.nextEngine.legacyMeasuredHistory)===programReviewKey(after.nextEngine.legacyMeasuredHistory)){
        const migration=legacyMigrationRevisionFor(before);
        if(migration&&!history.some(entry=>entry.label===migration.label)){
            if(JSON.stringify(migration).length>1500000)
                throw new Error('The original migration evidence is too large to retain safely. Export the plan before optimizing.');
            result.nextEngine.legacyMigrationRevision=clone(migration);
        }
    }
    return result;
}


// Archive migration is deliberately a fresh, separately identified copy.
// Do not move old workout records or guess which legacy slot fields were
// generated versus explicitly authored. The caller supplies live issuance,
// drafts and the complete saved library when reviewing AND applying.
// Only explicit legacy fields with canonical meanings can migrate. Older
// generated cells cannot be reconstructed from an obsolete generator.
const migrationFields={sets:'sets',reps:'reps',rir:'rir',rest:'rest',techOverride:'tech',progressionStyle:'progressionStyle'};
const owns=(obj,key)=>Object.prototype.hasOwnProperty.call(obj??{},key);
const knownSourceHistory=(source,history)=>{
    const normalized=normalizeHistoryEntries(history,source.id);
    const total=weeksOf(source)+(source.config?.deload?1:0);
    if(normalized.excluded.length||normalized.entries.some(h=>!h.id||!source.days.some(d=>d.id===h.dayId)||
        !['lb','kg'].includes(h.unit)||!Number.isInteger(h.weekIndex)||h.weekIndex<1||h.weekIndex>total))return null;
    return normalized.entries;
};
// Recovery is evidence for a generation request, never permission to alter
// the original authored program, cycle or its historical prescriptions.
// Only a recognized exact day-label topology can resolve a legacy "custom"
// split. The standalone conversion helper's generic Full Body fallback is
// deliberately not sufficient evidence for an arbitrary custom routine.
export function reviewLegacyOptimizationSettings(source,{cycles=[]}={}){
    if(!source?.config)return {reason:'The saved training configuration is missing.'};
    const cfg=clone(source.config),days=source.days;
    if(!Array.isArray(days)||!days.length||days.length>6||
        days.some(d=>typeof d?.id!=='string'||!d.id)||
        new Set(days.map(d=>d.id)).size!==days.length)
        return {reason:'The saved training-day identities cannot be verified.'};
    if(!Number.isInteger(cfg.weeks)||cfg.weeks<1||
        (source.weeks!=null&&Number(source.weeks)!==cfg.weeks))
        return {reason:'Confirm the saved block duration before migrating.'};
    const changes=[];
    let owner=null,cycle=null,phase=null;
    if(source.custom===true&&source.engineSource!=='pursuit-next'){
        if(Number(cfg.days)!==days.length){
            changes.push({label:'Training days',before:cfg.days??null,after:days.length});
            cfg.days=days.length;
        }
        if(!cfg.split||cfg.split==='custom'){
            const labels=days.map(d=>String(d.label??'').trim().toLowerCase());
            const exact=(values)=>labels.length===values.length&&labels.every((v,i)=>v===values[i]);
            const isULPPL=exact(['upper','lower','push','pull','legs']);
            const isPPLUL=exact(['push','pull','legs','upper','lower']);
            const isUL=labels.length>=2&&labels.every((v,i)=>v===(i%2?'lower':'upper'));
            const isPPL=labels.length>=3&&labels.every((v,i)=>v===['push','pull','legs'][i%3]);
            const isFull=labels.length>=2&&labels.every(v=>v==='full body'||v==='full-body');
            if(!isULPPL&&!isPPLUL&&!isUL&&!isPPL&&!isFull)
                return {reason:'Confirm the intended split for these custom training days; it cannot be recovered unambiguously.',changes};
            const split=isULPPL?'ulppl':isPPLUL?'pplul':isUL?'upper_lower':isPPL?'ppl':'full_body';
            if(cycleConfigForStandaloneProgram(source).split!==split&& !isFull)
                return {reason:'The saved split evidence is inconsistent.',changes};
            changes.push({label:'Training split',before:cfg.split??null,after:split});
            cfg.split=split;
        }
        if(source.cycleId){
            owner=cycles.find(c=>c.id===source.cycleId);
            const index=source.cycleIndex;
            if(!owner||!Number.isInteger(index)||owner.blockIds?.[index]!==source.id)
                return {reason:'The saved cycle block identity cannot be verified.',changes};
            const meta=owner.blockMeta?.[index],planned=owner.nextEngineCycle?.plannedBlocks;
            // A legacy independent copy never rewrites its owner. Preserve
            // that path for older minimal cycle containers, but do not
            // infer a phase or duration for an in-place migration.
            if(!meta&&!changes.length&&planned==null)
                return {reason:'',config:cfg,changes,phase:null,cycle:null,
                    sourceEvidence:programReviewKey(source),ownerEvidence:programReviewKey(owner)};
            if(meta?.id!==source.id)
                return {reason:'The saved cycle block identity cannot be verified.',changes};
            phase=meta.phase??null;
            if(Array.isArray(planned)&&planned[index]?.phase!==phase)
                return {reason:'The cycle phase metadata disagrees; confirm the intended phase.',changes};
            // The saved program owns the actual working-week duration.
            const weeks=programWorkingWeeks(source);
            cycle=clone(owner);
            cycle.blockMeta=cycleBlockMetadata(cycle,[source]);
            // Other blocks are not in this review: preserve their original
            // metadata rather than interpreting missing programs as defaults.
            cycle.blockMeta=owner.blockMeta.map((m,i)=>i===index?cycle.blockMeta[i]:clone(m));
            if(Array.isArray(planned)){
                cycle.nextEngineCycle.plannedBlocks[index]={...cycle.nextEngineCycle.plannedBlocks[index],weeks};
            }
            if(meta.weeks!==weeks||Array.isArray(planned)&&planned[index]?.weeks!==weeks)
                changes.push({label:'Cycle working weeks',before:meta.weeks,after:weeks});
        }
    }
    // Reviews, durable storage and undo must agree on the same JSON
    // representation (cycle metadata may expose optional undefined fields).
    return {reason:'',config:cfg,changes,phase,cycle:cycle?clone(cycle):null,sourceEvidence:programReviewKey(source),
        ownerEvidence:programReviewKey(owner)};
}
// Only the explicitly bridged active legacy first block is eligible for
// in-place conversion. Older minimal cycle containers keep the copy path.
export function linkedLegacyOptimization(source,context){
    const owner=context.cycles?.find(c=>c.id===source?.cycleId);
    return !!(source?.custom===true&&source.engineSource!=='pursuit-next'&&
        owner?.engineSource==='pursuit-next'&&!owner.done&&owner.activeBlock===0&&
        source.cycleIndex===0&&owner.blockIds?.[0]===source.id&&
        owner.blockMeta?.[0]?.id===source.id&&owner.nextEngineCycle?.legacyFirstBlockId===source.id&&
        owner.nextEngineCycle.legacyFirstBlock===true);
}
function linkedMigrationInputs(source,context,settings=reviewLegacyOptimizationSettings(source,context)){
    const reject=message=>{throw new Error(message);};
    if(!linkedLegacyOptimization(source,context)||settings.reason||!settings.cycle||
        !SUPPORTED_PHASES.includes(settings.phase))reject(settings.reason||'The active legacy cycle phase cannot be verified.');
    if(context.inProgress||context.drafts?.[source.id])reject('Finish the current workout and save or discard edits before migrating.');
    if(!context.saved?.some(p=>p.id===source.id))reject('The original saved block is unavailable.');
    if(source.config.percentScheme||source.config.endless||
        ['trainingMax','pairs','rounds','ss','weekOff','autoVolume','layoutHistory'].some(k=>Object.keys(source[k]??{}).length))
        reject('Percentage loading, linked groups or earlier layout revisions need a separate protected migration.');
    const known=new Set(['id','name','createdAt','updatedAt','engineV','engineSource','engineSourceVersion','custom','weeks','config','days',
        'overrides','progStyle','progStyleLifter','schedule','scheduleBase','weekPlan','seed','folder','description','edited',
        'generationRoute','slotBias','autoBias','autoTuned','engineDeclined','exLoadInc','cycleId','cycleIndex','blockLabel','blockNote',
        'nextWeekPrescriptions','layoutHistory','trainingMax','pairs','rounds','ss','weekOff','autoVolume']);
    if(Object.keys(source).some(k=>!known.has(k)))reject('An additional saved program setting needs an explicit protected mapping.');
    const slots=new Map();
    for(const day of source.days){
        if(!Array.isArray(day.exercises)||!day.exercises.length||
            new Set(day.exercises).size!==day.exercises.length||
            !Number.isInteger(day.primaryIndex)||day.primaryIndex<0||day.primaryIndex>=day.exercises.length)
            reject('A custom day has an ambiguous roster or primary slot.');
        for(let slot=0;slot<day.exercises.length;slot++){
            const id=day.exercises[slot],ex=EX_BY_ID[id],key=day.id+':'+slot,meta=source.overrides?.[key];
            let nextId=nextExerciseIdForShellExercise(ex);
            // A mixed-epoch slot may have exact canonical identity metadata.
            // Verify the reverse catalog identity rather than replacing it
            // with the first forward name/alias match or trusting arbitrary IDs.
            if(owns(meta,'nextExerciseId')){
                const explicit=EXERCISE_MAP.get(meta.nextExerciseId);
                const reverse=explicit&&resolveLegacyExerciseByIdentity({exerciseId:explicit.id,name:explicit.name},Object.values(EX_BY_ID));
                if(meta.legacyExerciseId!==id||!explicit||(explicit.id!==nextId&&reverse?.id!==id))
                    reject('A saved slot has an unverified current-engine exercise identity: '+id+'.');
                nextId=explicit.id;
            }
            if(!ex||ex.custom||!nextId)reject('An exercise has no verified current-engine identity: '+id+'.');
            if([...slots.values()].some(row=>row.day.id===day.id&&row.nextId===nextId))
                reject('Two saved exercises resolve to the same current-engine movement on one day.');
            slots.set(key,{day,slot,id,nextId});
        }
    }
    for(const field of ['slotBias','autoBias'])for(const [key,value] of Object.entries(source[field]??{}))
        if(!slots.has(key)||typeof value!=='number'||!Number.isInteger(value)||Math.abs(value)>20)
            reject('A saved volume adjustment has no exact exercise slot.');
    const allowedMeta=['added','nextEngine','legacyExerciseId','nextExerciseId','prescriptionOwners'];
    const manual=new Map();
    for(const [key,row] of Object.entries(source.overrides??{})){
        const found=slots.get(key);
        if(!found||!row||Object.keys(row).some(k=>!owns(migrationFields,k)&&!allowedMeta.includes(k))||
            (owns(row,'legacyExerciseId')&&row.legacyExerciseId!==found.id)||
            (owns(row,'nextExerciseId')&&row.nextExerciseId!==found.nextId)||
            (row.prescriptionOwners&&Object.entries(row.prescriptionOwners).some(([k,v])=>
                !Object.values(migrationFields).includes(k)||!['user','engine'].includes(v))))
            reject('A saved slot edit has an unresolved exercise identity or ownership.');
        const fields=Object.keys(row).filter(k=>owns(migrationFields,k)&&row.prescriptionOwners?.[migrationFields[k]]!=='engine').map(k=>migrationFields[k]);
        // An explicit owner without a reconstructible value is not license
        // to guess a target from a newer generator. The existing legacy
        // executable cell can supply it only for a known authored field.
        for(const [field,owner] of Object.entries(row.prescriptionOwners??{}))if(owner==='user'){
            if(!Object.keys(row).some(k=>migrationFields[k]===field)&&
                !(field==='sets'&&owns(source.slotBias,key))&&
                !(field==='progressionStyle'&&owns(source.progStyle,found.id)))
                reject('A manually owned target has no explicit saved value. Review the original exercise settings.');
            fields.push(field);
        }
        manual.set(key,new Set(fields));
    }
    for(const [key] of Object.entries(source.slotBias??{})){
        if(!manual.has(key))manual.set(key,new Set());
        // The old manual bias is inseparable from its effective authored
        // dose. Protect that executable set count, not a new guessed delta.
        manual.get(key).add('sets');
    }
    for(const [key,rows] of Object.entries(source.nextWeekPrescriptions??{})){
        const found=slots.get(key),meta=source.overrides?.[key];
        if(!found||meta?.added!==true||meta.legacyExerciseId!==found.id||meta.nextExerciseId!==found.nextId||
            Object.entries(rows??{}).some(([week,row])=>!/^\d+$/.test(week)||Number(week)<1||
                Number(week)>weeksOf(source)+(source.config.deload?1:0)||!row||
                Object.keys(row).some(k=>!['sets','reps','rir','rest','role','progressionStyle','tech'].includes(k))))
            reject('A newer added-exercise prescription has unresolved identity metadata.');
    }
    const styles=source.progStyle??{},ids=new Set([...slots.values()].map(row=>row.id));
    if(Object.entries(styles).some(([id,value])=>!ids.has(id)||typeof value!=='string'||(value!=='auto'&&!owns(PROG_STYLES,value)))||
        Object.entries(source.progStyleLifter??{}).some(([id,value])=>!owns(styles,id)||value!==true))
        reject('A manually chosen progression method cannot be verified.');
    for(const [id,inc] of Object.entries(source.exLoadInc??{}))
        if(!ids.has(id)||!inc||typeof inc.v!=='number'||!(inc.v>0)||!['lb','kg'].includes(inc.unit))
            reject('A saved exercise load increment has no verified unit or identity.');
    const cursor=nextSessionCursor(source,context.history),boundary=legacyMeasuredHistoryBoundary(source,context.history,cursor);
    if(!boundary)reject('The original completed workout occurrences or remaining calendar cannot be verified.');
    return {settings,slots,manual,boundary};
}

// A legacy authored layout remains stable in the first migrated revision.
// Current generation supplies matching prescriptions; the canonical phase
// realizer supplies unmatched known exercises. An independent locked-roster
// volume/capacity audit must pass before any old block is replaced.
// An old workout is an immutable historical occurrence, not a proposed
// prescription. Its volume still contributes to the partial week's audit.
// Only session-local coach-quality findings on already completed days may
// be grandfathered; all critical and weekly dose findings still apply.
function linkedLegacyRemainingAudit(program,week,boundary,request,authoredFinisherDays){
    const snap=captureShellVolumeSnapshot(program,week,Object.values(EX_BY_ID));
    if(!snap||snap.missing)return {snap,blocking:[{code:'MISSING_PROJECTION',message:'A saved prescription is unavailable.'}],historical:[]};
    const protectedDays=new Set(week===boundary.firstWeek?boundary.protectedDayIds:[]);
    return auditLegacyPartialWeek(program,snap,request,protectedDays,authoredFinisherDays);
}
function repairLinkedLegacyRemainingLayout(program,boundary,request,authoredFinisherDays,retainedExerciseKeys){
    let current=clone(program),changed=false;
    const map=createExerciseMap(request.customExercises),legacy=Object.values(EX_BY_ID);
    const isLocked=(dayId,week)=>week===boundary.firstWeek&&boundary.protectedDayIds.includes(dayId);
    const strength=new Set(['primary_strength','secondary_strength','strength_support']);
    const notes=[];
    const fields=['sets','reps','rir','rest','tech','role','progressionStyle'];
    const value=(f,x)=>f==='reps'?canonicalRepRange(x):f==='rir'?effortBounds(x):x??null;
    const same=(f,a,b)=>programReviewKey(value(f,a))===programReviewKey(value(f,b));
    for(let week=boundary.firstWeek;week<=weeksOf(current);week++){
        const initial=linkedLegacyRemainingAudit(current,week,boundary,request,authoredFinisherDays);
        if(!initial.snap||initial.snap.missing)throw new Error('The remaining legacy roster could not be read.');
        for(const session of initial.snap.sessions){
            if(isLocked(session.shellDayId,week))continue;
            const day=current.days.find(d=>d.id===session.shellDayId);
            if(!day)throw new Error('A saved training day is missing.');
            const local=initial.blocking.filter(f=>f.sessionId===session.id&&legacyLocalQualityCodes.has(f.code));
            if(!local.length)continue;
            const original=session.exercises.map(e=>{
                const cell=getNextShellCell(current,day,e.shellSlot,week);
                const raw=clone(current.nextWeekPrescriptions[e.shellKey][week]);
                return {e,cell,raw,slot:e.shellSlot};
            });
            const owned=row=>fields.filter(f=>row.cell.ownership?.[f]==='user');
            const finisher=authoredFinisherDays.has(day.id)?authoredCurlFinisher(session.exercises,map):null;
            const retained=row=>retainedExerciseKeys.has(JSON.stringify([day.id,row.e.shellId]))||
                row.e===finisher?.a||row.e===finisher?.b||row.slot===day.primaryIndex||strength.has(row.e.role)||owned(row).length>0||
                owns(current.exLoadInc,row.e.shellId)||owns(current.progStyle,row.e.shellId);
            let rows=[...original];
            // Use the same semantic economy rules that raised the audit
            // finding. Preserve the manual variant if only one of a pair
            // is protected. Never silently remove a protected exercise.
            for(let guard=0;guard<40;guard++){
                const pair=redundantExercisePairs(rows.map(r=>r.e),map,m=>request.goal.musclePriorities[m])
                    .find(p=>!finisher||p.a!==finisher.a||p.b!==finisher.b);
                if(!pair)break;
                const a=rows.find(r=>r.e===pair.a),b=rows.find(r=>r.e===pair.b);
                const removable=[a,b].filter(r=>r&&!retained(r));
                if(!removable.length)break;
                const victim=removable.sort((x,y)=>x.cell.sets-y.cell.sets||y.slot-x.slot)[0];
                const survivor=victim===a?b:a;
                if(survivor.cell.ownership?.sets!=='user'&&!strength.has(survivor.e.role)){
                    const cap=Math.min(5,Number.isFinite(survivor.e.workingSetCap)?survivor.e.workingSetCap:5);
                    survivor.raw.sets=Math.max(survivor.cell.sets,Math.min(cap,survivor.cell.sets+victim.cell.sets));
                }
                rows=rows.filter(r=>r!==victim);
            }
            if(local.some(f=>['COACH_LOCAL_PREFATIGUE_BEFORE_COMPOUND','COACH_STRENGTH_AFTER_HYPERTROPHY'].includes(f.code))){
                const rank=r=>strength.has(r.e.role)?0:map.get(r.e.exerciseId)?.flags.compound?1:2;
                rows.sort((a,b)=>rank(a)-rank(b)||a.slot-b.slot);
            }
            // The shared primary index remains fixed for old and future
            // rosters. A non-local manual field cannot be reindexed by
            // pretending it is an engine target.
            if(rows[day.primaryIndex]!==original[day.primaryIndex]||
                rows.some((r,i)=>i!==r.slot&&owned(r).some(f=>!['sets','reps','progressionStyle'].includes(f))))
                continue;
            if(rows.length===original.length&&rows.every((r,i)=>r===original[i]))continue;
            for(let i=0;i<rows.length;i++){
                const r=rows[i],key=day.id+':'+i,raw=clone(r.raw);
                raw.rosterIdentity={schemaVersion:1,legacyId:r.e.shellId,exerciseId:r.e.exerciseId};
                if(i===0)raw.rosterLength=rows.length;else delete raw.rosterLength;
                for(const f of owned(r))if(['sets','reps'].includes(f))
                    raw.weekOverride={...raw.weekOverride,[f]:f==='sets'?r.cell.sets:canonicalRepRange(r.cell.reps).join('-')};
                current.nextWeekPrescriptions[key]={...current.nextWeekPrescriptions[key],[week]:raw};
            }
            for(let i=rows.length;i<original.length;i++)
                delete current.nextWeekPrescriptions[day.id+':'+i][week];
            for(let i=0;i<rows.length;i++){
                const r=rows[i],actual=getNextShellCell(current,day,i,week);
                if(!actual||actual.missing||owned(r).some(f=>actual.ownership?.[f]!=='user'||!same(f,r.cell[f],actual[f])))
                    throw new Error('A protected manual target cannot move with its exercise. Review this workout before optimizing.');
            }
            changed=true;
            notes.push({label:'Week '+week+' · '+day.label,
                before:original.map(r=>EX_BY_ID[r.e.shellId]?.name??r.e.name).join(' · '),
                after:rows.map(r=>EX_BY_ID[r.e.shellId]?.name??r.e.name).join(' · ')});
        }
        // Intensifiers already performed in the partial week consume the
        // available budget. Remove only engine-owned future assignments.
        const projected=captureShellVolumeSnapshot(current,week,legacy);
        if(!projected||projected.missing)throw new Error('The revised remaining roster could not be verified.');
        const budget=phasePolicyFor(current.nextEngine.program.phase).advancedTechniqueBudget;
        const techniques=projected.sessions.flatMap(s=>s.exercises.filter(e=>e.advancedTechnique).map(e=>({s,e})));
        const historical=techniques.filter(({s})=>isLocked(s.shellDayId,week)).length;
        let excess=techniques.length-Math.max(budget,historical);
        for(const {s,e} of techniques.slice().reverse()){
            if(excess<=0)break;
            if(isLocked(s.shellDayId,week))continue;
            const day=current.days.find(d=>d.id===s.shellDayId);
            const cell=getNextShellCell(current,day,e.shellSlot,week);
            if(cell?.ownership.tech==='user')continue;
            current.nextWeekPrescriptions[e.shellKey][week].tech=null;
            excess--;changed=true;
            notes.push({label:'Week '+week+' · '+e.name,before:cell.tech,after:'Straight sets'});
        }
    }
    if(changed){
        const options={firstWeek:boundary.firstWeek,repairExplicitRemaining:true,isLockedSet:(key,week)=>
            isLocked(key.slice(0,key.lastIndexOf(':')),week)};
        current=reconcileShellWeekDose(current,legacy,options).program;
        current=enforceShellWeekCapacity(current,legacy,options).program;
    }
    return {program:current,notes};
}

export function reviewLinkedLegacyOptimization(source,candidate,context,{freshStart=false}={}){
    const input=linkedMigrationInputs(source,context),{settings,slots,manual}=input;
    // Verify the original measured boundary even for a fresh copy. No
    // ordinary work session in that copy is grandfathered as historical.
    const boundary=freshStart?{firstWeek:1,protectedDayIds:[]}:input.boundary;
    const requested=context.retainedExerciseKeys??[];
    const validKeys=new Set([...slots.values()].map(row=>JSON.stringify([row.day.id,row.id])));
    if(!Array.isArray(requested)||new Set(requested).size!==requested.length||
        requested.some(key=>typeof key!=='string'||!validKeys.has(key)))
        throw new Error('A selected exercise no longer belongs to this saved workout. Review again.');
    const retainedExerciseKeys=new Set(requested);
    if(!candidate?.id||candidate.id===source.id||context.saved.some(p=>p.id===candidate.id)||
        candidate.engineSource!=='pursuit-next'||candidate.nextEngine?.program?.audit?.result!=='pass'||
        candidate.nextEngine.program.phase!==settings.phase||
        programReviewKey(candidate.config)!==programReviewKey(settings.config)||
        candidate.days.length!==source.days.length||weeksOf(candidate)!==weeksOf(source))
        throw new Error('An independently passing candidate for the recovered phase and saved calendar is required.');
    const request=normalizeRequest(candidate.nextEngine.request),map=createExerciseMap(request.customExercises);
    const policy=phasePolicyFor(settings.phase),total=weeksOf(source)+(source.config.deload?1:0);
    const work=weeksOf(source),oldCells={},future=clone(candidate);
    // Bind source and new sessions by exact split intent; no positional
    // mapping between unrelated days. For duplicate intents only identical
    // authored ordinal order is accepted.
    const intent=day=>String(day.focus??(day.type==='custom'?day.label:day.type)??'').trim().toLowerCase().replaceAll(' ','_');
    const used=new Set(),indices=source.days.map((day,i)=>{
        const matches=candidate.days.map((d,j)=>intent(d)===intent(day)&&!used.has(j)?j:-1).filter(j=>j>=0);
        const j=matches.includes(i)?i:matches.length===1?matches[0]:-1;
        if(j<0)throw new Error('The new program cannot preserve the saved training-day topology.');
        used.add(j);return j;
    });
    future.days=clone(source.days);
    future.nextEngine.program.sessions=indices.map(i=>clone(candidate.nextEngine.program.sessions[i]));
    future.overrides={};future.nextWeekPrescriptions={};future.ss={};
    future.progStyle=clone(source.progStyle??{});
    future.progStyleLifter=Object.fromEntries(Object.keys(future.progStyle).filter(id=>future.progStyle[id]!=='auto').map(id=>[id,true]));
    future.exLoadInc=clone(source.exLoadInc??{});
    const fields=['sets','reps','rir','rest','tech','progressionStyle'];
    const protectedFields=key=>source.config.progression==='manual'?new Set(fields):manual.get(key)??new Set();
    const cellValue=(field,value)=>field==='reps'?canonicalRepRange(value):field==='rir'?effortBounds(value):value??null;
    const same=(field,a,b)=>programReviewKey(cellValue(field,a))===programReviewKey(cellValue(field,b));
    const locked={};
    const isProtectedSession=(day,week)=>week<boundary.firstWeek||week>work||
        (week===boundary.firstWeek&&boundary.protectedDayIds.includes(day.id));
    for(const [key,row] of slots){
        const {day,slot,id,nextId}=row,di=source.days.findIndex(d=>d.id===day.id),ci=indices[di],nextDay=candidate.days[ci];
        const def=map.get(nextId);
        if(!def)throw new Error('The saved exercise is missing from the current catalog.');
        const matchedSlot=nextDay.exercises.findIndex((ex,i)=>ex===id&&
            resolveNextShellExerciseId(candidate,nextDay,i,EX_BY_ID[ex],1)===nextId);
        const matched=matchedSlot>=0?candidate.nextWeekPrescriptions?.[nextDay.id+':'+matchedSlot]:null;
        const role=matched?.[1]?.role??(def.flags.compound?'hypertrophy_compound':'hypertrophy_isolation');
        const owners=Object.fromEntries([...protectedFields(key)].map(field=>[field,'user']));
        future.overrides[key]={nextEngine:true,legacyExerciseId:id,nextExerciseId:nextId,prescriptionOwners:owners};
        future.nextWeekPrescriptions[key]={};oldCells[key]={};locked[key]={};
        // Strip only automatic volume bias when generating unmatched
        // slots. Manual set edits retain the exact old effective dose.
        const uncoached={...source,autoBias:{}};
        const base=computeCell(uncoached,day,id,slot,1);
        const planned=makePlanned(def,role,base.sets,policy,request.athlete.experience);
        for(let week=1;week<=total;week++){
            const old=computeCell(source,day,id,slot,week);
            if(!old||old.missing||!Number.isInteger(old.sets)||old.sets<1||
                !canonicalRepRange(old.reps)||!effortBounds(old.rir)||!Number.isFinite(Number(old.rest)))
                throw new Error('An old authored prescription is unavailable.');
            oldCells[key][week]={...Object.fromEntries(fields.map(f=>[f,clone(old[f]??null)])),role};
            const sim=prescriptionForSimulationWeek({exercises:[planned]},week>work?'recovery':settings.phase,
                week>work?1:week,week>work?1:work,{experience:request.athlete.experience,exerciseMap:map,
                    scheduledRecovery:candidate.nextEngine.scheduledRecoveryDose===true}).exercises[0];
            const proposed=matched?.[week]?clone(matched[week]):{sets:sim.sets,reps:sim.prescription.reps,
                rir:sim.prescription.rir,rest:sim.prescription.restSeconds,role:sim.role,progressionStyle:sim.progressionStyle,tech:null};
            // Manual fields are applied at their exact source identity;
            // the temporary repair input uses explicit ownership even for
            // week-varying values so no capacity/volume repair can move them.
            locked[key][week]={};
            for(const field of protectedFields(key)){
                proposed[field]=clone(old[field]??null);
                locked[key][week][field]=clone(old[field]??null);
            }
            if(owners.rir)delete proposed.effortProfile;
            future.nextWeekPrescriptions[key][week]=isProtectedSession(day,week)?clone(oldCells[key][week]):proposed;
        }
    }
    // Repair the actual hybrid week: completed prescriptions contribute to
    // volume and capacity but cannot donate or receive sets. Do not label
    // historical engine-owned cells as manual merely to fence the repair.
    const repairOptions={firstWeek:boundary.firstWeek,isLockedSet:(key,week)=>
        isProtectedSession(slots.get(key).day,week)};
    let generated=reconcileShellWeekDose(future,Object.values(EX_BY_ID),repairOptions).program;
    generated=enforceShellWeekCapacity(generated,Object.values(EX_BY_ID),repairOptions).program;
    let upgraded={...clone(source),...generated,id:source.id,name:source.name,createdAt:source.createdAt,
        config:clone(settings.config),weeks:source.weeks,days:clone(source.days),custom:true,
        cycleId:source.cycleId,cycleIndex:source.cycleIndex,blockLabel:source.blockLabel,blockNote:source.blockNote};
    for(const field of ['slotBias','autoBias','autoTuned','engineDeclined'])delete upgraded[field];
    for(const field of ['schedule','scheduleBase','weekPlan']){
        if(owns(source,field))upgraded[field]=clone(source[field]);else delete upgraded[field];
    }
    if(!freshStart)upgraded.nextEngine.legacyMeasuredHistory=clone(boundary);
    for(const [key,row] of slots){
        const {day,slot,id,nextId}=row;
        for(let week=1;week<=total;week++){
            const protectedSession=isProtectedSession(day,week);
            const raw=protectedSession?clone(oldCells[key][week]):clone(generated.nextWeekPrescriptions[key][week]);
            raw.rosterIdentity={schemaVersion:1,legacyId:id,exerciseId:nextId};
            // Identity-bearing local overrides already support week-owned
            // sets and reps. Other explicit fields are constant per slot;
            // keep their raw value and ownership without reindexing.
            for(const field of protectedFields(key))if(['sets','reps'].includes(field)){
                const value=field==='reps'?canonicalRepRange(raw.reps).join('-'):raw.sets;
                raw.weekOverride={...raw.weekOverride,[field]:value};
            }
            upgraded.nextWeekPrescriptions[key][week]=raw;
            const actual=getNextShellCell(upgraded,day,slot,week);
            if(!actual||actual.missing||
                (protectedSession&&fields.some(f=>!same(f,oldCells[key][week][f],actual[f])))||
                [...protectedFields(key)].some(f=>actual.ownership?.[f]!=='user'||!same(f,locked[key][week][f],actual[f])))
                throw new Error('A protected authored or historical plan value could not be retained.');
        }
    }
    // Repair structural issues in eligible remaining sessions before
    // refusing an otherwise compatible migration. The old completed day's
    // roster stays byte-for-byte intact, including its past imperfections.
    // The exact existing custom roster is the evidence for this exception,
    // not an invented preference or an automatic extra exercise.
    const authoredFinisherDays=new Set(source.days.filter(day=>{
        const exercises=day.exercises.map((id,slot)=>({exerciseId:slots.get(day.id+':'+slot)?.nextId}));
        return !!authoredCurlFinisher(exercises,map);
    }).map(day=>day.id));
    const repaired=repairLinkedLegacyRemainingLayout(upgraded,boundary,request,authoredFinisherDays,retainedExerciseKeys);
    upgraded=restoreAuthoredAccessoryDose(repaired.program,source,{
        firstWeek:boundary.firstWeek,legacyExercises:Object.values(EX_BY_ID),request,
        isIssued:(dayId,week)=>week===boundary.firstWeek&&boundary.protectedDayIds.includes(dayId),
        auditWeek:(proposal,snapshot,week)=>auditLegacyPartialWeek(proposal,snapshot,request,
            new Set(week===boundary.firstWeek?boundary.protectedDayIds:[]),authoredFinisherDays).blocking
    });
    const historicalNotes=[];
    for(let week=boundary.firstWeek;week<=work;week++){
        const {snap,blocking,historical}=linkedLegacyRemainingAudit(upgraded,week,boundary,request,authoredFinisherDays);
        if(snap?.sessions.some(s=>authoredFinisherDays.has(s.shellDayId)&&!isProtectedSession(source.days.find(d=>d.id===s.shellDayId),week)&&
            !authoredCurlFinisher(s.exercises,map)))
            throw new Error('The saved Hammer Curl and Reverse EZ-Bar Curl finisher cannot both be retained safely. Your original program is unchanged.');
        if(!snap||snap.missing||snap.sessions.some(d=>d.estimatedMinutes>d.maxMinutes)||blocking.length){
            const detail=blocking.map(f=>f.message).join('; ');
            throw new Error('Remaining week '+week+' still needs a programming adjustment'+(detail?' ('+detail+')':'')+
                '. Completed workouts and manual targets remain unchanged.');
        }
        if(historical.length)historicalNotes.push({label:'Week '+week+' · completed training',
            before:'Previous layout',after:'Preserved '+historical.length+' historical quality finding(s); not applied to future workouts'});
    }
    // Revalidate every manual target by the original day/exercise identity,
    // including rows that moved after duplicate consolidation. Do not use
    // the original positional key as evidence of preserved ownership.
    for(const [key,row] of slots)for(let week=1;week<=total;week++){
        const projected=shellDayForWeek(upgraded,row.day,week);
        const slot=projected.exercises.findIndex((id,i)=>id===row.id&&
            resolveNextShellExerciseId(upgraded,projected,i,EX_BY_ID[id],week)===row.nextId);
        const protectedSession=isProtectedSession(row.day,week);
        if(protectedSession&&slot!==row.slot)throw new Error('An earlier workout layout would change.');
        if(retainedExerciseKeys.has(JSON.stringify([row.day.id,row.id]))&&slot<0)
            throw new Error('A selected exercise could not be retained. Nothing changed.');
        if(!protectedSession&&!protectedFields(key).size)continue;
        const actual=slot>=0?getNextShellCell(upgraded,projected,slot,week):null;
        if(!actual||actual.missing||
            (protectedSession&&fields.some(f=>!same(f,oldCells[key][week][f],actual[f])))||
            [...protectedFields(key)].some(f=>actual.ownership?.[f]!=='user'||!same(f,locked[key][week][f],actual[f])))
            throw new Error('An earlier or manually owned prescription would change.');
    }
    if(freshStart){
        // Keep the authored recovery calendar, but fail closed if the
        // preserved recovery session cannot be executed within capacity.
        if(source.config.deload){
            const recovery=captureShellVolumeSnapshot(upgraded,total,Object.values(EX_BY_ID));
            if(!recovery||recovery.missing||recovery.sessions.some(d=>d.estimatedMinutes>d.maxMinutes))
                throw new Error('The saved recovery week needs a separate capacity review.');
        }
        const copy={...upgraded,id:candidate.id,createdAt:candidate.createdAt,updatedAt:candidate.createdAt,
            name:(source.name||'Program')+' · Optimized copy',
            programmingRefresh:{targetVersion:candidate.engineSourceVersion,firstWeek:1,scope:'remaining'}};
        for(const key of ['cycleId','cycleIndex','layoutHistory'])delete copy[key];
        for(const key of ['legacyMeasuredHistory','cycleTemplate','priorBlock','historySummary'])delete copy.nextEngine[key];
        return {candidate:copy,changes:reviewProgramChanges(source,copy),retainedExerciseKeys:[...retainedExerciseKeys].sort()};
    }
    if(programReviewKey(nextSessionCursor(upgraded,context.history))!==programReviewKey(nextSessionCursor(source,context.history)))
        throw new Error('The original workout calendar cannot safely continue.');
    const staged=withProgramRevision(source,upgraded,'Optimize legacy custom cycle continuation',source.updatedAt??source.createdAt??0);
    staged.layoutHistory[0].refreshBoundary={firstWeek:boundary.firstWeek,protectedDayIds:boundary.protectedDayIds};
    const originalOwner=context.cycles.find(c=>c.id===source.cycleId);
    staged.layoutHistory[0].cycleRevision={before:clone(originalOwner),after:clone(settings.cycle)};
    if(JSON.stringify(staged.layoutHistory).length>1500000)
        throw new Error('The original program and cycle are too large to keep a protected undo copy. Export them before migrating.');
    staged.programmingRefresh={targetVersion:candidate.engineSourceVersion,firstWeek:boundary.firstWeek,scope:'remaining'};
    const changes=reviewProgramChanges(source,staged);
    changes.config.push(...settings.changes.filter(c=>c.label==='Cycle working weeks'));
    changes.config.push(...repaired.notes,...historicalNotes);
    changes.count+=settings.changes.filter(c=>c.label==='Cycle working weeks').length+repaired.notes.length+historicalNotes.length;
    return {inPlace:true,sourceEvidence:programReviewKey(source),ownerEvidence:settings.ownerEvidence,
        historyEvidence:programReviewKey(context.history.filter(h=>h.programId===source.id)),generationCandidate:clone(candidate),
        candidate:staged,cycleCandidate:settings.cycle,changes,loadReferences:[],retainedExerciseKeys:[...retainedExerciseKeys].sort()};
}
// A program-level undo may cross a cycle-owner migration. Restore the
// owner in the same transaction; never rewind a subsequently edited or
// advanced cycle, and do not rewrite independent sibling program revisions.
export function stageLinkedCycleRevisionRestore(program,revisions,cycles){
    const entries=revisions.filter(r=>r.cycleRevision!=null);
    if(!entries.length)return null;
    const owner=cycles.find(c=>c.id===program.cycleId);
    const valid=c=>c?.id===program.cycleId&&c.done===false&&
        c.activeBlock===program.cycleIndex&&c.blockIds?.[program.cycleIndex]===program.id&&
        c.blockMeta?.[program.cycleIndex]?.id===program.id;
    if(!valid(owner))throw new Error('The cycle has changed or advanced; its previous programming cannot be restored safely.');
    let current=owner;
    for(const entry of entries){
        const {before,after}=entry.cycleRevision;
        if(!valid(before)||!valid(after)||programReviewKey(current)!==programReviewKey(after))
            throw new Error('The saved cycle changed after optimization. Keep the current cycle and its training history intact.');
        current=before;
    }
    return {cycles:cycles.map(c=>c.id===owner.id?clone(current):c),
        redo:{before:clone(owner),after:clone(current)}};
}
export function legacyOptimizationCopyBlockReason(source,{history=[],saved=[],drafts={},cycles=[],inProgress=false}={}){
    if(!source?.id)return 'The saved program is unavailable.';
    if(source.engineSource==='pursuit-next')return 'Use the current-engine optimization review.';
    if(source.quick)return 'This is a freestyle routine. Routine-specific optimization is not yet supported.';
    if(source.config?.endless&&(source.cycleId||source.config.deload!==true))return 'A continuous copy requires a standalone plan with a verified recovery rotation.';
    if(source.cycleId){
        const owner=cycles.find(c=>c.id===source.cycleId);
        if(!owner||!Number.isInteger(source.cycleIndex)||owner.blockIds?.[source.cycleIndex]!==source.id)
            return 'The original cycle and block identity cannot be verified. No changes have been made.';
    }
    if(inProgress) return 'Finish or discard the workout in progress first.';
    if(drafts[source.id]) return 'Save or discard the original draft first.';
    // A separate historical copy does not satisfy an in-place linked migration.
    if(saved.some(p=>p.optimizedCopyOf?.sourceId===source.id)&&!linkedLegacyOptimization(source,{cycles})) return 'An optimized copy already exists in your library.';
    const settings=reviewLegacyOptimizationSettings(source,{cycles});
    if(settings.reason)return settings.reason;
    const cfg=settings.config;
    if(!cfg || !Array.isArray(source.days) || !source.days.length || Number(cfg.days)!==source.days.length ||
        !Number.isInteger(cfg.weeks) || cfg.weeks<1 || !['strength','hypertrophy','both'].includes(cfg.goal) ||
        !['novice','intermediate','advanced'].includes(cfg.experience) ||
        !cfg.split || !cfg.session || !Array.isArray(cfg.equipment) || !cfg.equipment.length ||
        new Set(source.days.map(d=>d.id)).size!==source.days.length)
        return 'The saved training settings are incomplete; review a migration separately.';
    if(knownSourceHistory(source,history)===null)
        return 'The original workout identities, dates, weeks or units cannot be verified. Keep the saved source intact.';
    const context={history,saved,drafts,cycles,inProgress};
    if(linkedLegacyOptimization(source,context)){
        try{linkedMigrationInputs(source,context,settings);return '';}
        catch(error){return error.message;}
    }
    if(cfg.percentScheme || ['progStyleLifter','trainingMax','pairs','rounds','ss','slotBias','weekOff','autoVolume','nextWeekPrescriptions','layoutHistory'].some(k=>Object.keys(source[k]??{}).length) ||
        source.days.some(d=>(d.note!=null&&typeof d.note!=='string') || !Array.isArray(d.exercises) || !d.exercises.length ||
            new Set(d.exercises).size!==d.exercises.length||d.exercises.some(id=>!EX_BY_ID[id]||EX_BY_ID[id].custom||!nextExerciseIdForShellExercise(EX_BY_ID[id]))) ||
        Object.entries(source.overrides??{}).some(([key,row])=>{
            const day=source.days.find(d=>key.startsWith(d.id+':'));
            const slot=day?Number(key.slice(day.id.length+1)):-1;
            return !day||!Number.isInteger(slot)||slot<0||slot>=day.exercises.length||Object.keys(row??{}).some(k=>!owns(migrationFields,k));
        })||Object.keys(source.progStyle??{}).some(id=>!source.days.some(d=>d.exercises.includes(id))))
        return (settings.changes.length?'Recovered '+settings.config.days+' training days, '+settings.config.weeks+' working weeks and the '+settings.config.split+' split. ':'')+
            'Saved manual progression, volume, groups or week-specific metadata still require a protected migration. No training has changed.';
    if(cfg.progression==='manual'&&!source.custom&&source.days.some(d=>d.exercises.some((_,slot)=>
        ['sets','reps','rir','rest'].some(k=>!owns(source.overrides?.[d.id+':'+slot],k)))))
        return 'The original manual targets cannot all be recovered from this archive.';
    return '';
}

function referenceRows(source,copy,history,legacyExercises=Object.values(EX_BY_ID)){
    const entries=knownSourceHistory(source,history)??[];
    const rows=[],engineSource=source.engineSource==='pursuit-next',byId=new Map(legacyExercises.map(ex=>[ex.id,ex]));
    copy.days.forEach((day,index)=>{
        const prior=engineSource?source.days.find(d=>d.id===day.id):source.days[index];
        if(!prior||prior.label!==day.label)return;
        const target=shellDayForWeek(copy,day,1);
        target.exercises.forEach((id,slot)=>{
            const ex=byId.get(id);
            if(!ex||target.exercises.filter(x=>x===id).length!==1)return;
            const canonical=resolveNextShellExerciseId(copy,target,slot,ex,1);
            const customDef=ex.custom===true?copy.nextEngine?.request?.customExercises?.find(d=>d.id===id):null;
            if(!canonical||(ex.custom===true?(!engineSource||canonical!==id||!customDef||programReviewKey(customDef)!==programReviewKey(source.nextEngine?.request?.customExercises?.find(d=>d.id===id))):canonical!==nextExerciseIdForShellExercise(ex)))return;
            const entry=entries.slice().reverse().find(h=>{
                if(h.dayId!==prior.id||(customDef&&!h.issuedRoster)||!eligibleHistoryReference(source,h,id,canonical))return false;
                const previous=engineSource?shellDayForWeek(source,prior,h.weekIndex):prior;
                const oldSlot=previous.exercises.indexOf(id);
                if(oldSlot<0||previous.exercises.lastIndexOf(id)!==oldSlot)return false;
                if(engineSource&&resolveNextShellExerciseId(source,previous,oldSlot,ex,h.weekIndex)!==canonical)return false;
                return completedHistorySets(h.perf?.[id]).some(set=>historyNumber(set.w)>0);
            });
            if(!entry)return;
            const sets=completedHistorySets(entry.perf[id]).filter(set=>historyNumber(set.w)>0)
                .map(set=>({weight:historyNumber(set.w),reps:historyNumber(set.r)}));
            rows.push({dayId:day.id,dayLabel:day.label,sourceDayId:prior.id,legacyId:id,name:ex.name,
                exerciseId:canonical,historyEntryId:entry.id,unit:entry.unit,sets,...(customDef?{customDefinitionEvidence:programReviewKey(customDef)}:{})});
        });
    });
    return rows;
}
function linkReviewedStartingReferences(source,copy,history,legacyExercises){
    const rows=referenceRows(source,copy,history,legacyExercises);
    // Only identity links are persisted. The runtime revalidates original
    // history and never credits copied data as measured progression.
    copy.optimizedCopyOf.startingReferences=rows.map(({dayId,sourceDayId,legacyId,exerciseId,historyEntryId,customDefinitionEvidence})=>
        ({dayId,sourceDayId,legacyId,exerciseId,historyEntryId,...(customDefinitionEvidence?{customDefinitionEvidence}:{})}));
    return rows;
}
function applyAuthoredCopyTargets(source,candidate){
    const copy=clone(candidate), manual=source.custom===true;
    const total=weeksOf(source)+(source.config?.deload?1:0);
    for(let di=0;di<source.days.length;di++){
        const day=source.days[di],target=copy.days[di];
        if(manual&&JSON.stringify(day.exercises)!==JSON.stringify(target.exercises))
            throw new Error('The generated layout cannot preserve this authored routine exactly. Choose a reviewed migration that retains every exercise.');
        for(let slot=0;slot<day.exercises.length;slot++){
            const id=day.exercises[slot],override=source.overrides?.[day.id+':'+slot]??{};
            const fields=manual?['sets','reps','rir','rest','tech','progressionStyle']:Object.keys(override).map(k=>migrationFields[k]);
            if(owns(source.progStyle,id)&&!fields.includes('progressionStyle'))fields.push('progressionStyle');
            if(!fields.length)continue;
            const nextSlot=target.exercises.indexOf(id);
            if(nextSlot<0||target.exercises.lastIndexOf(id)!==nextSlot)
                throw new Error('The optimized copy cannot retain a manually configured exercise: '+EX_BY_ID[id].name+'.');
            const key=target.id+':'+nextSlot;
            for(const field of fields){
                const values=Array.from({length:total},(_,i)=>{
                    const cell=manual?computeCell(source,day,id,slot,i+1):null;
                    if(manual&&(!cell||cell.missing))throw new Error('An authored prescription is unavailable.');
                    const legacyKey=field==='tech'?'techOverride':field;
                    return field==='progressionStyle'&&owns(source.progStyle,id)?source.progStyle[id]:manual?cell[field]:override[legacyKey];
                });
                const canonical=value=>{
                    if(field==='sets'){const n=Number(value);if(Number.isInteger(n)&&n>=1&&n<=20)return n;}
                    if(field==='reps'||field==='rir'){
                        const pair=field==='reps'?canonicalRepRange(value):effortBounds(value);
                        if(pair&&pair[0]<=pair[1]&&(field==='reps'?pair[0]>0:pair[0]>=0&&pair[1]<=10))
                            return pair[0]===pair[1]?String(pair[0]):pair.join('-');
                    }
                    if(field==='rest'&&value!=null&&Number.isFinite(Number(value))&&Number(value)>=0)return Number(value);
                    if(field==='tech'&&(value==null||typeof value==='string'))return value??null;
                    if(field==='progressionStyle'&&typeof value==='string'&&(value==='auto'||owns(PROG_STYLES,value)))return value;
                    throw new Error('A manual '+field+' value cannot be represented safely.');
                };
                const normalized=values.map(canonical);
                const varying=normalized.some(v=>JSON.stringify(v)!==JSON.stringify(normalized[0]));
                if(varying){
                    // Reuse the identity-bearing week override supported by the normal
                    // editor, optimizer and workout projection. Never reinterpret a
                    // legacy generated array or unsupported week-local field.
                    if(!manual||!['sets','reps'].includes(field))
                        throw new Error('A week-varying authored '+field+' target requires a dedicated protected migration.');
                    const meta=copy.overrides?.[key];
                    if(meta?.legacyExerciseId!==id||!meta.nextExerciseId)
                        throw new Error('A week-varying authored target has no verified exercise identity.');
                    for(let w=1;w<=total;w++){
                        const raw=copy.nextWeekPrescriptions?.[key]?.[w];
                        if(!raw||(raw.rosterIdentity&&(raw.rosterIdentity.legacyId!==id||raw.rosterIdentity.exerciseId!==meta.nextExerciseId)))
                            throw new Error('A week-varying authored target has no matching executable week.');
                        raw.rosterIdentity={schemaVersion:1,legacyId:id,exerciseId:meta.nextExerciseId};
                        raw.weekOverride={...raw.weekOverride,[field]:normalized[w-1]};
                    }
                }else copy.overrides[key]=markUserPrescriptionOverride(copy.overrides[key],field,normalized[0]);
                for(let w=1;w<=total;w++){
                    const cell=getNextShellCell(copy,target,nextSlot,w);
                    if(!cell||!cell.ownership||cell.ownership[field]!=='user'||canonical(cell[field])!==normalized[w-1])
                        throw new Error('A manual target could not retain its exact value and ownership.');
                }
            }
        }
    }
    const req=normalizeRequest(copy.nextEngine.request);
    for(let w=1;w<=weeksOf(copy);w++){
        const snap=captureShellVolumeSnapshot(copy,w,Object.values(EX_BY_ID));
        if(!snap||snap.missing||snap.sessions.some(s=>s.estimatedMinutes>s.maxMinutes)||
            auditProgram({...copy.nextEngine.program,sessions:snap.sessions,events:snap.events,muscleLedger:snap.muscleLedger},req,{skipRecoveryRealization:true}).result!=='pass')
            throw new Error('The protected authored targets do not pass the programming audit for week '+w+'.');
    }
    return copy;
}
export function reviewLegacyOptimizationCopy(source,candidate,context){
    const blocked=legacyOptimizationCopyBlockReason(source,context);
    if(blocked)throw new Error(blocked);
    if(!candidate?.id || candidate.id===source.id || context.saved?.some(p=>p.id===candidate.id) ||
        candidate.engineSource!=='pursuit-next' || candidate.nextEngine?.program?.audit?.result!=='pass' ||
        JSON.stringify(reviewLegacyOptimizationSettings(source,context).config)!==JSON.stringify(candidate.config) ||
        candidate.days.length!==source.days.length || weeksOf(candidate)!==weeksOf(source))
        throw new Error('A separately identified passing candidate with the saved settings is required.');
    const weekdayLayout=p=>Object.entries(p.schedule??{}).map(([weekday,id])=>[weekday,p.days.findIndex(d=>d.id===id)]).sort(([a],[b])=>a.localeCompare(b));
    if(Object.keys(source.schedule??{}).length && JSON.stringify(weekdayLayout(source))!==JSON.stringify(weekdayLayout(candidate)))
        throw new Error('The original weekday schedule needs a protected migration.');
    const authored=source.custom||Object.keys(source.overrides??{}).length||Object.keys(source.progStyle??{}).length;
    const protectedCopy=authored?applyAuthoredCopyTargets(source,candidate):clone(candidate);
    // Day notes are authored content, not generator output. Carry them only
    // when the corresponding day and its entire exercise roster are exact.
    for(let i=0;i<source.days.length;i++){
        const prior=source.days[i],next=protectedCopy.days[i];
        if(prior.note==null)continue;
        if(prior.label!==next.label||prior.type!==next.type||programReviewKey(prior.exercises)!==programReviewKey(next.exercises))
            throw new Error('A saved day note belongs to a different workout layout. Keep the original routine intact.');
        next.note=prior.note;
    }
    const copy={...protectedCopy,name:(source.name||'Program')+' · Optimized copy',
        folder:source.folder,description:source.description,
        optimizedCopyOf:{sourceId:source.id,sourceVersion:source.engineSourceVersion??source.engineV??null,targetVersion:candidate.engineSourceVersion??null}};
    // A linked legacy block can be reused only as an independent copy. Its
    // owner, calendar and original records must not be changed.
    delete copy.cycleId;delete copy.cycleIndex;delete copy.blockLabel;
    const loadReferences=linkReviewedStartingReferences(source,copy,context.history);
    return {sourceEvidence:programReviewKey(source),ownerEvidence:programReviewKey(context.cycles?.find(c=>c.id===source.cycleId)??null),historyEvidence:programReviewKey(context.history.filter(h=>h.programId===source.id)),
        generationCandidate:clone(candidate),candidate:copy,changes:reviewProgramChanges(source,copy),loadReferences};
}

// In-place continuation is intentionally restricted to a reconstructible
// authored routine. A retired generated archive has no executable earlier
// prescriptions; don't invent them. Reuse the audited copy review and the
// normal program identity/revision and calendar authorities.
export function reviewAuthoredOptimizationContinuation(source,candidate,context){
    if(linkedLegacyOptimization(source,context))return reviewLinkedLegacyOptimization(source,candidate,context);
    if(context.retainedExerciseKeys?.length)throw new Error('Exercise retention choices require a compatible active custom block.');
    if(!source?.id)throw new Error('A saved routine with reconstructible prescriptions is required.');
    if(source.cycleId)throw new Error('This linked block is protected; review an independent upgraded copy instead.');
    const continuous=source.config?.endless===true;
    const wave=continuous?endlessWaveBoundary(source,context.history):null;
    if(continuous&&!wave)throw new Error('Earlier continuous waves remain under their original identity until a complete recovery rotation with verified workout receipts is available.');
    const authored=source.custom===true;
    const entries=knownSourceHistory(source,context.history);
    if(!entries?.length)throw new Error('A started routine with verified workout history is required.');
    const knownFields=new Set(['id','name','createdAt','updatedAt','engineV','engineSource','engineSourceVersion','custom','weeks','config','days',
        'overrides','progStyle','schedule','scheduleBase','weekPlan','seed','folder','description','edited','generationRoute',
        'progStyleLifter','trainingMax','pairs','rounds','ss','slotBias','autoBias','weekOff','autoVolume','nextWeekPrescriptions','layoutHistory']);
    if(Object.keys(source).some(k=>!knownFields.has(k))||Object.keys(source.autoBias??{}).length)
        throw new Error('Additional saved settings need a separate protected continuation.');
    const reviewed=reviewLegacyOptimizationCopy(source,candidate,context);
    const upgraded=clone(reviewed.candidate);
    // Day IDs are the existing calendar and history keys. Only remap the
    // candidate's known positional stores, and only for an exact roster.
    const ids=new Map();
    for(let i=0;i<source.days.length;i++){
        const old=source.days[i],next=upgraded.days[i];
        if(!old?.id||!next?.id||old.label!==next.label||old.type!==next.type||old.focus!==next.focus||
            old.primaryIndex!==next.primaryIndex||programReviewKey(old.exercises)!==programReviewKey(next.exercises))
            throw new Error('The saved day layout cannot be continued without changing historical identities.');
        ids.set(next.id,old.id);
    }
    const remap=store=>Object.fromEntries(Object.entries(store??{}).map(([key,value])=>{
        const matches=[...ids].filter(([id])=>key.startsWith(id+':'));
        if(matches.length!==1)throw new Error('An optimized slot has no unique saved day.');
        const [from,to]=matches[0];return [to+key.slice(from.length),value];
    }));
    for(const field of ['overrides','nextWeekPrescriptions','ss'])upgraded[field]=remap(upgraded[field]);
    if(Object.keys(upgraded.ss).length)throw new Error('A new shared group would change the authored workout.');
    for(const field of ['pairs','rounds','slotBias','autoBias','weekOff','progStyle'])
        if(Object.keys(upgraded[field]??{}).length)throw new Error('A positional setting requires a separate protected migration.');
    for(const field of ['schedule','scheduleBase'])
        upgraded[field]=Object.fromEntries(Object.entries(upgraded[field]??{}).map(([day,id])=>{
            if(!ids.has(id))throw new Error('The generated schedule has no saved day.');
            return [day,ids.get(id)];
        }));
    upgraded.days=upgraded.days.map(d=>({...d,id:ids.get(d.id)}));
    upgraded.id=source.id;
    upgraded.name=source.name;
    if(authored)upgraded.custom=true;
    else delete upgraded.custom;
    if(source.createdAt!=null)upgraded.createdAt=source.createdAt;
    delete upgraded.optimizedCopyOf;
    const fields=['sets','reps','rir','rest','tech','progressionStyle'];
    const canonical=(field,value)=>field==='reps'?canonicalRepRange(value):field==='rir'?effortBounds(value):value??null;
    const same=(field,a,b)=>programReviewKey(canonical(field,a))===programReviewKey(canonical(field,b));
    const total=weeksOf(source)+(source.config?.deload?1:0);
    if(authored)for(let week=1;week<=total;week++)for(const old of source.days){
        const day=upgraded.days.find(d=>d.id===old.id);
        for(let slot=0;slot<old.exercises.length;slot++){
            const a=computeCell(source,old,old.exercises[slot],slot,week),b=getNextShellCell(upgraded,day,slot,week);
            if(!a||a.missing||!b||b.missing||fields.some(f=>!same(f,a[f],b[f])))
                throw new Error('An authored training week cannot retain its exact prescription.');
        }
    }
    // For retired generated plans there is no trustworthy old generator to
    // replay. Require a complete issued roster for every completed session,
    // and restore only those cells from the existing immutable receipt.
    const cursor=nextSessionCursor(source,context.history);
    if(!authored&&!continuous){
        if(!Number.isInteger(cursor.weekIndex)||cursor.weekIndex>weeksOf(source))
            throw new Error('A completed or unresolved calendar cannot be continued.');
        const seen=new Set();
        for(const entry of entries){
            const day=upgraded.days.find(d=>d.id===entry.dayId),key=JSON.stringify([entry.weekIndex,entry.dayId]);
            if(!day||seen.has(key)||entry.weekIndex>cursor.weekIndex||!validIssuedRoster(source,entry,entry.dayId)||
                entry.issuedRoster.slots.length!==day.exercises.length)
                throw new Error('A generated archive needs a complete, unique issued workout receipt for each completed session.');
            seen.add(key);
            for(let slot=0;slot<day.exercises.length;slot++){
                const row=entry.issuedRoster.slots[slot],id=day.exercises[slot],receipt=row.prescription;
                const canonicalId=resolveNextShellExerciseId(upgraded,day,slot,EX_BY_ID[id],entry.weekIndex);
                const raw=upgraded.nextWeekPrescriptions?.[day.id+':'+slot]?.[entry.weekIndex];
                if(row.legacyId!==id||receipt.exerciseId!==canonicalId||!raw||
                    receipt.mixedLoadStatus||receipt.mixedLoadReceipt||receipt.setTargets||
                    !['primary_strength','secondary_strength','strength_support','hypertrophy_compound','hypertrophy_isolation'].includes(receipt.role)||
                    typeof receipt.progressionStyle!=='string'||
                    (receipt.effortProfile!=null&&receipt.effortProfile!=='progressive_rir_v1'))
                    throw new Error('A generated archive has an incompatible historical prescription receipt.');
                for(const field of [...fields,'role'])raw[field]=receipt[field]??null;
                if(receipt.effortProfile)raw.effortProfile=receipt.effortProfile;
                else delete raw.effortProfile;
                raw.rosterIdentity={schemaVersion:1,legacyId:id,exerciseId:canonicalId};
                const restored=snapshotNextShellPrescription(upgraded,day,slot,EX_BY_ID[id],entry.weekIndex);
                if(!restored||restored.role!==receipt.role||restored.effortProfile!==receipt.effortProfile||
                    fields.some(f=>!same(f,receipt[f],restored[f])))
                    throw new Error('A historical prescription cannot be represented exactly under the protected targets.');
            }
        }
        for(let week=1;week<cursor.weekIndex;week++)for(const day of source.days)
            if(!seen.has(JSON.stringify([week,day.id])))
                throw new Error('The generated archive is missing an issued session in an earlier week.');
    }
    if(continuous){
        // Earlier waves have repeated week numbers. Their immutable receipts,
        // not the next wave's cells, are the historical authority. Require a
        // complete, compatible day roster on every historical occurrence.
        for(const entry of entries){
            const day=upgraded.days.find(d=>d.id===entry.dayId);
            if(!day||!validIssuedRoster(upgraded,entry,entry.dayId)||entry.issuedRoster.slots.length!==day.exercises.length)
                throw new Error('A continuous archive needs a complete issued workout roster for each occurrence.');
            for(let slot=0;slot<day.exercises.length;slot++){
                const id=day.exercises[slot],row=entry.issuedRoster.slots[slot],receipt=row.prescription;
                const projected=snapshotNextShellPrescription(upgraded,day,slot,EX_BY_ID[id],entry.weekIndex);
                const measured=entry.perf?.[id]?.prescription;
                if(row.legacyId!==id||!projected||receipt.exerciseId!==projected.exerciseId||
                    receipt.role!==projected.role||receipt.mixedLoadStatus||receipt.mixedLoadReceipt||receipt.setTargets||
                    typeof receipt.progressionStyle!=='string'||
                    (receipt.effortProfile!=null&&receipt.effortProfile!=='progressive_rir_v1')||
                    (entry.perf?.[id]&&(!measured||measured.schemaVersion!==1||measured.exerciseId!==receipt.exerciseId||
                        measured.role!==receipt.role||measured.effortProfile!==receipt.effortProfile||
                        measured.mixedLoadStatus||measured.mixedLoadReceipt||measured.setTargets||
                        fields.some(f=>!same(f,measured[f],receipt[f])))))
                    throw new Error('A continuous workout has an incompatible historical prescription receipt.');
                // Keep the exact recovery prescription from the most recent
                // complete rotation. Never overwrite it with a new policy.
                if(entry.weekIndex===total&&entries.slice(-source.days.length).includes(entry)&&
                    (fields.some(f=>!same(f,receipt[f],projected[f]))||receipt.effortProfile!==projected.effortProfile))
                    throw new Error('The next wave cannot preserve the verified recovery prescription.');
            }
            if(Object.keys(entry.perf??{}).some(id=>!day.exercises.includes(id))||
                !Object.values(entry.perf??{}).some(p=>completedHistorySets(p).length))
                throw new Error('A continuous workout has unresolved or missing measured exercise evidence.');
        }
        if(programReviewKey(endlessWaveBoundary(upgraded,context.history))!==programReviewKey(wave))
            throw new Error('The original continuous workout cursor cannot safely continue.');
    }
    // A previously logged exposure needs a saved canonical receipt; no
    // reinterpreting a legacy target against a newly generated role or effort.
    if(!continuous)for(const entry of entries){
        const day=upgraded.days.find(d=>d.id===entry.dayId);
        for(const [id,perf] of Object.entries(entry.perf??{})){
            const slot=day.exercises.indexOf(id),receipt=perf?.prescription;
            const projected=slot<0?null:snapshotNextShellPrescription(upgraded,day,slot,EX_BY_ID[id],entry.weekIndex);
            if(!projected||receipt?.schemaVersion!==1||receipt.exerciseId!==projected.exerciseId||
                receipt.role!==projected.role||receipt.effortProfile!==projected.effortProfile||
                fields.some(f=>!same(f,receipt[f],projected[f]))||
                receipt.mixedLoadStatus||receipt.mixedLoadReceipt)
                throw new Error('A completed workout lacks an exact compatible prescription receipt. Keep the original plan intact.');
        }
        if(!Object.values(entry.perf??{}).some(p=>completedHistorySets(p).length))
            throw new Error('A logged workout has no completed working-set evidence.');
    }
    const before=nextSessionCursor(source,context.history),after=nextSessionCursor(upgraded,context.history);
    if(programReviewKey(before)!==programReviewKey(after)||before.weekIndex>weeksOf(source)||
        (!continuous&&entries.some(h=>h.weekIndex>before.weekIndex)))
        throw new Error('The original workout calendar cannot safely continue.');
    const protectedDayIds=continuous?[]:[...new Set(entries.filter(h=>h.weekIndex===before.weekIndex).map(h=>h.dayId))];
    if(protectedDayIds.length===source.days.length)throw new Error('Completed training needs a separately reviewed reuse copy.');
    if(!authored){
        const request=normalizeRequest(upgraded.nextEngine.request);
        for(let week=before.weekIndex;week<=weeksOf(upgraded);week++){
            const snap=captureShellVolumeSnapshot(upgraded,week,Object.values(EX_BY_ID));
            if(!snap||snap.missing||snap.sessions.some(d=>d.estimatedMinutes>d.maxMinutes)||
                auditProgram({...upgraded.nextEngine.program,sessions:snap.sessions,events:snap.events,muscleLedger:snap.muscleLedger},request,{skipRecoveryRealization:true}).result!=='pass')
                throw new Error('The remaining week, including its protected completed sessions, does not pass the training audit.');
        }
    }
    const staged=withProgramRevision(source,upgraded,authored?'Optimize authored continuation':'Optimize receipt-backed continuation',source.updatedAt??source.createdAt??0);
    staged.layoutHistory[0].refreshBoundary={firstWeek:before.weekIndex,protectedDayIds,...(continuous?{waveHistoryKeys:wave.historyKeys}:{})};
    staged.programmingRefresh={targetVersion:candidate.engineSourceVersion,firstWeek:before.weekIndex,scope:'remaining'};
    return {...reviewed,candidate:staged,changes:reviewProgramChanges(source,staged),inPlace:true};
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
// A persisted canonical custom catalog may use the ordinary optimizer
// only when every custom definition maps to its exact registered shell ID.
// Unknown, unregistered or renamed custom exercises remain review-blocked.
export function savedCustomCatalogBlockReason(source,legacyExercises=Object.values(EX_BY_ID)){
    try{
        const request=normalizeRequest(source.nextEngine.request);
        for(const def of request.customExercises){
            const matches=legacyExercises.filter(ex=>ex.id===def.id);
            if(matches.length!==1||matches[0].custom!==true||matches[0].name!==def.name)
                return 'A saved custom exercise has no exact registered catalog definition. Review it before optimizing.';
        }
        return '';
    }catch{
        return 'The saved generation request or custom catalog cannot be verified.';
    }
}
// Whole-cycle restart must first prove the exact saved roadmap. Do not treat
// independent block copies as a new cycle or copy measured transition state.
// This preflight is read-only; the eventual transaction still needs fresh
// canonical generation, per-phase protection and atomic review/apply.
// Recover only the reversible, explicitly verified migration. Do not
// reinterpret a historical roster as an independently generated fresh phase.
function freshMigratedCycleEntrySource(cycle,context){
    const snap=cycle?.nextEngineCycle;
    if(!snap?.legacyFirstBlock&&!snap?.legacyFirstBlockId)return null;
    const source=context.saved?.find(p=>p.id===cycle.blockIds?.[0]);
    const boundary=source?.nextEngine?.legacyMeasuredHistory;
    const revision=legacyMigrationRevisionFor(source),original=revision?.program,owner=revision?.cycleRevision?.before;
    if(cycle.activeBlock!==0||cycle.done||snap.legacyFirstBlock!==true||snap.legacyFirstBlockId!==source?.id||
        source?.engineSource!=='pursuit-next'||source.cycleId!==cycle.id||source.cycleIndex!==0||
        !boundary||revision?.label!=='Optimize legacy custom cycle continuation'||original?.id!==source.id||
        original.cycleId!==cycle.id||owner?.id!==cycle.id||
        programReviewKey(revision.cycleRevision.after)!==programReviewKey(cycle))
        throw new Error('This converted cycle needs its verified original migration revision before restarting.');
    const occurrenceIds=new Set((boundary.occurrences??[]).map(h=>h.id));
    const originalContext={...context,saved:context.saved.map(p=>p.id===source.id?original:p),
        cycles:context.cycles.map(c=>c.id===cycle.id?owner:c),
        history:context.history.filter(h=>h.programId!==source.id||occurrenceIds.has(h.id))};
    const input=linkedMigrationInputs(original,originalContext);
    if(programReviewKey(input.boundary)!==programReviewKey(boundary)||
        programReviewKey(input.settings.config)!==programReviewKey(source.config))
        throw new Error('The original migration evidence or saved training preferences changed.');
    return {source,original,originalContext,settings:input.settings};
}
function reviewFreshMigratedCycleEntry(cycle,candidate,context,legacyExercises,retainedExerciseKeys){
    const migrated=freshMigratedCycleEntrySource(cycle,context);
    if(!migrated)throw new Error('A verified migrated custom cycle entry is required.');
    const {source,original,originalContext}=migrated;
    const review=reviewLinkedLegacyOptimization(original,candidate,{...originalContext,retainedExerciseKeys},{freshStart:true});
    const copy=review.candidate;
    // Protect any newer manual changes as well as the original authored
    // targets. If the archived evidence cannot reproduce them, refuse.
    for(const key of ['progStyle','progStyleLifter','exLoadInc','trainingMax','trainingMaxUnit','pairs','rounds','ss','slotBias','weekOff'])
        if(programReviewKey(copy[key]??null)!==programReviewKey(source[key]??null))
            throw new Error('A saved custom progression or load setting changed after migration.');
    const value=(field,v)=>field==='reps'?canonicalRepRange(v):field==='rir'?effortBounds(v):v??null;
    for(let week=1;week<=weeksOf(source)+(source.config.deload?1:0);week++)for(const authoredDay of source.days){
        const day=shellDayForWeek(source,authoredDay,week),target=shellDayForWeek(copy,copy.days.find(d=>d.id===day.id),week);
        for(let slot=0;slot<day.exercises.length;slot++){
            const id=day.exercises[slot],cell=getNextShellCell(source,day,slot,week);
            const fields=Object.keys(cell?.ownership??{}).filter(f=>cell.ownership[f]==='user');
            if(!fields.length)continue;
            const nextSlot=target.exercises.indexOf(id),next=nextSlot>=0?getNextShellCell(copy,target,nextSlot,week):null;
            if(!next||next.missing||resolveNextShellExerciseId(source,day,slot,EX_BY_ID[id],week)!==
                resolveNextShellExerciseId(copy,target,nextSlot,EX_BY_ID[id],week)||
                fields.some(f=>next.ownership?.[f]!=='user'||programReviewKey(value(f,next[f]))!==programReviewKey(value(f,cell[f]))))
                throw new Error('A manually owned prescription changed after migration. Review it before restarting.');
        }
    }
    copy.optimizedCopyOf={sourceId:source.id,sourceVersion:source.engineSourceVersion??null,targetVersion:candidate.engineSourceVersion??null,
        sourceCycleId:cycle.id,retainedExerciseKeys:review.retainedExerciseKeys};
    const loadReferences=linkReviewedStartingReferences(source,copy,context.history,legacyExercises);
    return {...review,sourceEvidence:programReviewKey(source),ownerEvidence:programReviewKey(cycle),
        historyEvidence:programReviewKey(context.history.filter(h=>h.programId===source.id)),
        generationCandidate:clone(candidate),changes:reviewProgramChanges(source,copy),loadReferences};
}
export function reviewFreshCycleRestartSource(cycle,context,legacyExercises=Object.values(EX_BY_ID)){
    const refuse=message=>{throw new Error(message);};
    const ids=cycle?.blockIds, meta=cycle?.blockMeta, snap=cycle?.nextEngineCycle;
    if(!cycle?.id||cycle.engineSource!=='pursuit-next'||!Array.isArray(ids)||ids.length<2||
        new Set(ids).size!==ids.length||!Array.isArray(meta)||meta.length!==ids.length||
        !snap?.baseConfig||!Array.isArray(snap.plannedBlocks)||snap.plannedBlocks.length!==ids.length||
        !Number.isInteger(cycle.activeBlock)||cycle.activeBlock<0||cycle.activeBlock>=ids.length)
        refuse('The saved cycle does not have a complete authored roadmap for a fresh restart.');
    if(context.inProgress)refuse('Finish or discard the workout in progress first.');
    if(context.cycles?.filter(c=>c.id===cycle.id).length!==1||
        programReviewKey(context.cycles.find(c=>c.id===cycle.id))!==programReviewKey(cycle))
        refuse('The saved cycle owner changed. Review again.');
    if(snap.recoveryInsertions||snap.pendingPreferences||meta.some(m=>m?.inserted))
        refuse('Recovery-adjusted or pending-preference cycles require separate restart review.');
    const migratedEntry=freshMigratedCycleEntrySource(cycle,context);
    // Explicit fresh restart is repeatable. The reviewed candidate's unique
    // cycle/block IDs are checked against the entire library at review and save.
    // A previous independent copy is provenance, not a transaction lock.
    const history=context.history??[];
    const blocks=ids.map((id,index)=>{
        const matches=(context.saved??[]).filter(p=>p.id===id);
        const p=matches[0], m=meta[index], spec=snap.plannedBlocks[index], template=p?.nextEngine?.cycleTemplate;
        const future=!cycle.done&&index>cycle.activeBlock;
        if(matches.length!==1||!p||p.engineSource!=='pursuit-next'||p.cycleId!==cycle.id||p.cycleIndex!==index||
            m?.id!==id||m.plannedIndex!==index||!spec||m.phase!==spec.phase||m.weeks!==spec.weeks||
            (!(migratedEntry&&index===0)&&(template?.plannedIndex!==index||template.blockIndex!==index||template.phase!==spec.phase||!!template.preview!==future))||
            p.nextEngine?.program?.phase!==spec.phase||programWorkingWeeks(p)!==spec.weeks||
            !!m.preview!==future)
            refuse('A saved phase or its ownership cannot be verified for a fresh cycle.');
        if(context.drafts?.[id])refuse('Save or discard all cycle block drafts first.');
        if(p.config?.endless||p.config?.percentScheme||!p.nextEngine?.request||!p.days?.length)
            refuse('A block requires a separate protected migration.');
        if(future&&history.some(h=>h.programId===id))refuse('An unissued preview already has workout history.');
        if(normalizeHistoryEntries(history,id).excluded.length)refuse('Some original training evidence cannot be verified.');
        const customReason=savedCustomCatalogBlockReason(p,legacyExercises);
        if(customReason)refuse(customReason);
        return p;
    });
    return {cycleEvidence:programReviewKey(cycle),blockEvidence:blocks.map(programReviewKey),
        historyEvidence:programReviewKey(history.filter(h=>ids.includes(h.programId))),
        phaseSpecs:clone(snap.plannedBlocks),migratedEntry:!!migratedEntry};
}

export function completedOptimizationCopyBlockReason(source,context,legacyExercises=Object.values(EX_BY_ID)){
    if(context.freshRestart===true){
        if(!source?.id||source.engineSource!=='pursuit-next'||source.config?.endless||
            !source.nextEngine?.request||!source.nextEngine?.program||!Array.isArray(source.days)||!source.days.length||
            source.nextEngine?.cycleTemplate?.preview===true)
            return 'A saved executable program or active block is required for a fresh copy.';
        if(source.cycleId){
            const owner=context.cycles?.find(c=>c.id===source.cycleId), index=source.cycleIndex;
            if(!owner||!Number.isInteger(index)||owner.blockIds?.[index]!==source.id||
                owner.blockMeta?.[index]?.id!==source.id||owner.blockMeta[index].preview===true||
                (!owner.done&&(!Number.isInteger(owner.activeBlock)||index>owner.activeBlock)))
                return 'An available saved block with a verified cycle owner is required.';
        }
        if(normalizeHistoryEntries(context.history??[],source.id).excluded.length)
            return 'Some original training evidence cannot be verified. Keep the original program unchanged.';
    }else if(!completedOptimizationSource(source,context))return 'A verified completed program or cycle block is required.';
    if(context.inProgress)return 'Finish or discard the workout in progress first.';
    if(context.drafts?.[source.id])return 'Save or discard the original draft first.';
    if(context.freshRestart!==true&&context.saved?.some(p=>p.optimizedCopyOf?.sourceId===source.id))return 'An optimized copy already exists in your library.';
    if(source.config?.percentScheme)return 'Percentage schemes need a separate protected migration.';
    if(Object.keys(source.nextEngine.request.customExercises??{}).length)return savedCustomCatalogBlockReason(source,legacyExercises);
    return '';
}
export function reviewCompletedOptimizationCopy(source,candidate,context,legacyExercises){
    const reason=completedOptimizationCopyBlockReason(source,context,legacyExercises);
    if(reason)throw new Error(reason);
    return reviewFreshProgramCopy(source,candidate,context,legacyExercises);
}
function reviewFreshProgramCopy(source,candidate,context,legacyExercises){
    if(!candidate?.id||candidate.id===source.id||context.saved?.some(p=>p.id===candidate.id))
        throw new Error('A new copy needs a separate program ID.');
    const detached=clone(source);
    const {cycleTemplate,...nextEngine}=detached.nextEngine;
    detached.nextEngine=nextEngine;
    delete detached.cycleId;delete detached.cycleIndex;delete detached.blockLabel;
    delete detached.layoutHistory;delete detached.programmingRefresh;delete detached.optimizedCopyOf;
    delete detached.nextEngine.priorBlock;delete detached.nextEngine.historySummary;delete detached.nextEngine.legacyMeasuredHistory;
    delete detached.nextEngine.legacyMigrationRevision;
    const standaloneCandidate=clone(candidate);
    delete standaloneCandidate.cycleId;delete standaloneCandidate.cycleIndex;delete standaloneCandidate.blockLabel;
    delete standaloneCandidate.nextEngine.cycleTemplate;
    const input={source:detached,candidate:standaloneCandidate,firstWeek:1,history:[],issuance:{firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false},legacyExercises,retainedExerciseKeys:context.retainedExerciseKeys??[]};
    const {refresh,staged}=reviewCompatibleProgramOptimization(input);
    const copy={...staged,id:candidate.id,name:context.freshRestart===true?freshRestartName(source,context.saved,'Program'):(source.name||'Program')+' · Optimized copy',createdAt:candidate.createdAt,updatedAt:candidate.createdAt,
        nextEngine:{...staged.nextEngine,cycleState:clone(candidate.nextEngine.cycleState)},
        programmingRefresh:{targetVersion:candidate.engineSourceVersion,firstWeek:1,scope:'remaining'},
        optimizedCopyOf:{sourceId:source.id,sourceVersion:source.engineSourceVersion??null,targetVersion:candidate.engineSourceVersion??null}};
    const loadReferences=linkReviewedStartingReferences(source,copy,context.history,legacyExercises);
    return {sourceEvidence:programReviewKey(source),ownerEvidence:programReviewKey(context.cycles?.find(c=>c.id===source.cycleId)??null),
        historyEvidence:programReviewKey(context.history.filter(h=>h.programId===source.id)),
        generationCandidate:clone(candidate),candidate:copy,changes:reviewProgramChanges(source,copy),refresh,loadReferences,retainedExerciseKeys:refresh.retainedExerciseKeys??[]};
}

// Independent copies need distinguishable library names, not a growing
// chain of "Optimized copy" suffixes. Only strip our suffix on known copies;
// never reinterpret a user's original name or use names as owner identity.
function freshRestartName(source,library,fallback){
    const raw=source.name||fallback;
    const base=source.optimizedCopyOf?raw.replace(/(?: · Optimized copy(?: \d+)?)+$/,'')||fallback:raw;
    const stem=base+' · Optimized copy';
    const names=new Set((library??[]).map(p=>p.name));
    if(!names.has(stem))return stem;
    let n=2;
    while(names.has(stem+' '+n))n++;
    return stem+' '+n;
}

// A restart uses the canonical cycle builder with the authored settings, not
// independent arbitrary phases or a replay of the previous cycle's measurements.
export function freshCycleRestartGenerationOptions(cycle,context,legacyExercises){
    reviewFreshCycleRestartSource(cycle,context,legacyExercises);
    const opts=repeatCycleOptions(cycle);
    if(cycle.nextEngineCycle.autoCoach?.version===1){
        opts.templateId='auto_coach';
        opts.config.split=cycle.nextEngineCycle.autoCoach.splitPreference??opts.config.split;
        delete opts.blocks;
    }
    opts.config={...opts.config,name:freshRestartName(cycle,context.cycles,'Training cycle')};
    return {...opts,seed:cycle.seed};
}

// For a migrated custom first block, rebuild its actual authored entry
// before invoking the same canonical conversion that constructs its successors.
export async function generateFreshCycleRestartCandidate(cycle,context,legacyExercises,retentionByBlock,runGeneration,banned,makeId){
    const opts=freshCycleRestartGenerationOptions(cycle,context,legacyExercises);
    const migrated=freshMigratedCycleEntrySource(cycle,context);
    if(!migrated)return runGeneration('cycle',{...opts,banned,legacyExercises,makeId},'Reviewing all phases from Week 1');
    const result=await runGeneration('program',{config:migrated.settings.config,migrationPhase:migrated.settings.phase,
        banned,legacyExercises,seed:migrated.source.seed,makeId},'Rebuilding the custom first phase from Week 1');
    const review=reviewFreshMigratedCycleEntry(cycle,result.program,context,legacyExercises,retentionByBlock[migrated.source.id]??[]);
    // Optimize is a protected copy of the saved realized phase structure,
    // not an opportunity to silently select a different split. Preserve the
    // existing adaptation preference for later transitions.
    const restartTopology=cycle.blockIds.slice(1).map(id=>{
        const source=context.saved.find(p=>p.id===id);
        return {split:source.config.split,days:source.days.length};
    });
    const converted=await runGeneration('convert_cycle',{program:review.candidate,templateId:'custom',name:opts.config.name,
        blocks:cycle.nextEngineCycle.plannedBlocks.slice(1),adaptBetweenBlocks:opts.adaptBetweenBlocks,
        adaptTrainingSplit:opts.adaptTrainingSplit,restartTopology,banned,legacyExercises,seed:cycle.seed,makeId},'Building later phases from the reviewed first phase');
    return {cycle:{...converted.cycle,startedAt:null},blocks:converted.allBlocks,migrationCandidate:result.program};
}

export function reviewFreshCycleRestart(cycle,built,context,legacyExercises,retentionByBlock={}){
    const evidence=reviewFreshCycleRestartSource(cycle,context,legacyExercises);
    const fresh=built?.cycle, blocks=built?.blocks, ids=cycle.blockIds;
    const occupied=new Set([...(context.saved??[]).map(p=>p.id),...(context.cycles??[]).map(c=>c.id)]);
    if(!fresh?.id||occupied.has(fresh.id)||fresh.activeBlock!==0||fresh.done||fresh.startedAt!=null||
        !Array.isArray(blocks)||blocks.length!==ids.length||fresh.blockIds?.length!==ids.length||
        fresh.blockMeta?.length!==ids.length||fresh.nextEngineCycle?.plannedBlocks?.length!==ids.length||
        fresh.nextEngineCycle?.recoveryInsertions||fresh.nextEngineCycle?.pendingPreferences||
        new Set([fresh.id,...fresh.blockIds]).size!==ids.length+1||
        fresh.blockIds.some(id=>!id||occupied.has(id)))
        throw new Error('The generator did not produce a separate complete unstarted cycle.');
    if(!!fresh.nextEngineCycle.autoCoach!==!!cycle.nextEngineCycle.autoCoach||
        fresh.adaptTrainingSplit!==cycle.adaptTrainingSplit||fresh.adaptExercises!==cycle.adaptExercises)
        throw new Error('The fresh cycle changes the authored coaching or adaptation policy.');
    if(Object.keys(retentionByBlock).some(id=>!ids.includes(id)))throw new Error('A retained exercise belongs to an unknown phase.');
    const reviews=ids.map((id,index)=>{
        const source=context.saved.find(p=>p.id===id), candidate=blocks[index], spec=evidence.phaseSpecs[index],
            meta=fresh.blockMeta[index], ctx=candidate?.nextEngine?.cycleTemplate;
        if(!candidate?.id||candidate.id!==fresh.blockIds[index]||candidate.cycleId!==fresh.id||
            candidate.cycleIndex!==index||meta?.id!==candidate.id||meta.plannedIndex!==index||
            meta.phase!==spec.phase||meta.weeks!==spec.weeks||ctx?.phase!==spec.phase||
            ctx.plannedIndex!==index||ctx.blockIndex!==index||!!ctx.preview!==(index>0)||
            !!meta.preview!==(index>0)||programWorkingWeeks(candidate)!==spec.weeks||
            (!(evidence.migratedEntry&&index===0)&&candidate.nextEngine.program?.audit?.result!=='pass')||
            fresh.nextEngineCycle.plannedBlocks[index]?.phase!==spec.phase||
            fresh.nextEngineCycle.plannedBlocks[index]?.weeks!==spec.weeks)
            throw new Error('A fresh phase does not match the authored cycle roadmap.');
        const migrated=evidence.migratedEntry&&index===0;
        const review=migrated?reviewFreshMigratedCycleEntry(cycle,built.migrationCandidate,context,legacyExercises,retentionByBlock[id]??[]):
            reviewFreshProgramCopy(source,candidate,{...context,retainedExerciseKeys:retentionByBlock[id]??[]},legacyExercises);
        if(migrated&&(['id','days','overrides','nextWeekPrescriptions','schedule','progStyle','exLoadInc'].some(k=>
            programReviewKey(review.candidate[k])!==programReviewKey(candidate[k]))))
            throw new Error('The generated cycle no longer matches the reviewed custom first phase.');
        const copy={...review.candidate,cycleId:fresh.id,cycleIndex:index,blockLabel:candidate.blockLabel,
            blockNote:candidate.blockNote,name:candidate.name,
            nextEngine:{...review.candidate.nextEngine,baseRequest:clone(candidate.nextEngine.baseRequest??candidate.nextEngine.request),
                cycleTemplate:clone(ctx),cycleState:clone(candidate.nextEngine.cycleState)}};
        copy.optimizedCopyOf={...copy.optimizedCopyOf,sourceCycleId:cycle.id,retainedExerciseKeys:review.retainedExerciseKeys};
        const request=normalizeRequest(copy.nextEngine.request);
        // Re-audit every executable week, including the preserved recovery week.
        for(let week=1;!migrated&&week<=weeksOf(copy)+(copy.config?.deload?1:0);week++){
            const snap=captureShellVolumeSnapshot(copy,week,legacyExercises);
            if(!snap||snap.missing||snap.sessions.some(d=>d.estimatedMinutes>d.maxMinutes)||
                auditProgram({...copy.nextEngine.program,sessions:snap.sessions,events:snap.events,muscleLedger:snap.muscleLedger},request,{skipRecoveryRealization:true}).result!=='pass')
                throw new Error('The protected copy cannot pass the training audit in '+meta.label+' week '+week+'.');
        }
        // Keep canonical cross-phase roster constraints intact when adaptation
        // is disabled. A phase-local override cannot secretly unlock the cycle.
        if(!fresh.adaptExercises&&!fresh.adaptTrainingSplit){
            const roster=p=>p.days.map(d=>d.exercises);
            if(programReviewKey(roster(copy))!==programReviewKey(roster(candidate)))
                throw new Error('A protected roster conflicts with the locked cycle structure.');
        }
        return {...review,candidate:copy};
    });
    const candidateCycle={...clone(fresh),onComplete:cycle.onComplete??fresh.onComplete,
        optimizedCopyOf:{sourceId:cycle.id,sourceVersion:cycle.engineSourceVersion??null},
        startedAt:null,activeBlock:0,done:false};
    return {...evidence,generationCandidate:clone(built),candidateCycle,reviews};
}

// Revalidate the original owner, each block, history and the exact reviewed
// generation output before an application-level atomic save.
export function stageFreshCycleRestart(review,cycle,context,legacyExercises,retentionByBlock={}){
    const next=reviewFreshCycleRestart(cycle,review.generationCandidate,context,legacyExercises,retentionByBlock);
    const evidence=r=>programReviewKey([r.cycleEvidence,r.blockEvidence,r.historyEvidence,r.candidateCycle,
        r.reviews.map(x=>[x.candidate,x.loadReferences,x.retainedExerciseKeys])]);
    if(evidence(next)!==evidence(review))throw new Error('The cycle or reviewed copy changed. Review again.');
    return {cycle:next.candidateCycle,blocks:next.reviews.map(r=>r.candidate)};
}

// Orchestrate the existing domain reviews without growing the App owner.
// The caller still owns the busy state, store writer, and cancellation.
export const retentionForCycle=scope=>Object.fromEntries(scope.items.map(item=>[item.id,item.retainedExerciseKeys??[]]));
export async function prepareOptimizationScopeReview(scope,{
    cycles,saved,legacyStore,legacyCopyContext,runGeneration,banned,legacyExercises,makeId,
    prepareCompletedOptimization,prepareLegacyOptimization,prepareOptimization,guardOptimizationGroupsForOwner
}){
    if(scope.freshCycleId){
        const owner=cycles.find(c=>c.id===scope.freshCycleId),context=legacyCopyContext();
        const built=await generateFreshCycleRestartCandidate(owner,context,legacyExercises,retentionForCycle(scope),runGeneration,banned,makeId);
        const cycleReview=reviewFreshCycleRestart(owner,built,context,legacyExercises,retentionForCycle(scope));
        return {...scope,choiceSnapshot:scope,cycleReview,phase:'review',error:null,items:scope.items.map((item,index)=>({...item,review:{copyReview:cycleReview.reviews[index],targetVersion:cycleReview.reviews[index].candidate.engineSourceVersion,message:'Separate fresh phase · original training remains unchanged.'}}))};
    }
    const selected=scope.selectionUnits?new Set(scope.selectionUnits.filter(unit=>scope.selectedUnitIds.includes(unit.key)).flatMap(unit=>unit.ids)):null;
    if(selected&&!selected.size)return scope;
    const activeGroups=(scope.groups??[]).filter(group=>!selected||group.required.every(id=>selected.has(id)));
    const items=[];
    // Review each selected cycle in authored phase order, regardless of the
    // saved-library ordering. A future forecast consumes the reviewed staged
    // predecessor, not an independent stale or already-contracted template.
    const groupsByItem=new Map(activeGroups.flatMap(group=>group.required.map(id=>[id,group])));
    const ordered=scope.items;
    // Group members can be interleaved with other plans. Explicitly emit
    // each group once in roadmap order instead of relying on sort stability.
    const pending=new Map(ordered.map(item=>[item.id,item]));
    const sequence=[];
    for(const item of ordered){
        if(!pending.has(item.id))continue;
        for(const id of groupsByItem.get(item.id)?.required??[item.id]){
            if(pending.has(id)){sequence.push(pending.get(id));pending.delete(id);}
        }
    }
    for(const item of sequence){
        if(item.reason){items.push(item);continue;}
        if(selected&&!selected.has(item.id)){items.push({...item,excluded:true});continue;}
        try{
            const source=(item.archived?legacyStore.saved:saved).find(p=>p.id===item.id);
            let predecessor=null;
            const group=groupsByItem.get(item.id),owner=group&&cycles.find(c=>c.id===group.id);
            if(owner&&source.nextEngine?.cycleTemplate?.preview===true&&
                ['strength_accumulation','intensification','peak'].includes(source.nextEngine.program?.phase)){
                const index=owner.blockIds.indexOf(item.id),priorId=owner.blockIds[index-1];
                if(index<=owner.activeBlock||!priorId)throw new Error('The forecast predecessor is missing.');
                const prior=items.find(i=>i.id===priorId);
                if(!prior?.review||prior.review.readOnly||prior.reason&&!prior.review.noChange)
                    throw new Error('Review the preceding phase successfully before optimizing this forecast.');
                predecessor=prior.review.copyReview?.candidate??prior.review.after;
                if(!predecessor||predecessor.id!==priorId)throw new Error('The reviewed preceding phase identity changed.');
            }
            const review=item.completedCopy?await prepareCompletedOptimization(source,item):item.legacyCopy?await prepareLegacyOptimization(source,item.retainedExerciseKeys):await prepareOptimization(source,item.retainedExerciseKeys,predecessor);
            if(predecessor&&!review.readOnly)
                assertForecastPredecessorContinuity(predecessor,review.after,legacyExercises);
            items.push({...item,review,reason:review.readOnly?review.readOnlyReason:review.noChange?(review.finishedActive?'Current block finished · upcoming blocks continue from it as trained.':review.layoutConstrained?'No compatible changes to the protected layout at this programming version.':'Already optimized for this programming version and remaining schedule.'):''});
        }catch(error){
            if(error?.name==='AbortError')throw error;
            items.push({...item,reason:String(error?.message||'Unable to review safely.')});
        }
    }
    return {...scope,choiceSnapshot:scope,groups:activeGroups,items:guardOptimizationGroupsForOwner(scope.items.map(item=>items.find(i=>i.id===item.id)),activeGroups,true),phase:'review'};
}

// Recheck the complete transaction, not merely the generated candidate.
// Existing per-program issuance/undo guards still own each individual stage.
export function verifyOptimizationScopeForecasts(groups,items,saved,cycles,legacyExercises){
    for(const group of groups??[]){
        if(!items.some(item=>group.required.includes(item.id)&&item.review&&!item.reason))continue;
        const owner=cycles.find(c=>c.id===group.id);
        if(!owner)throw new Error('The reviewed cycle owner is missing.');
        for(let index=owner.activeBlock+1;index<owner.blockIds.length;index++){
            const forecast=saved.find(p=>p.id===owner.blockIds[index]);
            const predecessor=saved.find(p=>p.id===owner.blockIds[index-1]);
            if(!forecast||!predecessor)throw new Error('The reviewed cycle roadmap is incomplete.');
            assertForecastPredecessorContinuity(predecessor,forecast,legacyExercises);
        }
    }
}

export function optimizationRetentionOptions(program,history=[]){
    const generated=program.engineSource==='pursuit-next';
    const wave=generated&&program.config?.endless&&endlessWaveBoundary(program,history);
    const firstWeek=wave?1:nextSessionCursor(program,history).weekIndex;
    const done=new Set(wave?[]:history.filter(h=>h.programId===program.id&&h.weekIndex===firstWeek).map(h=>h.dayId));
    return program.days.map(day=>{
        const ids=new Set();
        for(let week=firstWeek;week<=weeksOf(program);week++){
            if(week===firstWeek&&done.has(day.id))continue;
            for(const id of (generated?shellDayForWeek(program,day,week):day).exercises)if(id)ids.add(id);
        }
        return {id:day.id,label:day.label,exercises:[...ids].map(id=>({
            key:JSON.stringify([day.id,id]),name:EX_BY_ID[id]?.name||id}))};
    }).filter(day=>day.exercises.length);
}
