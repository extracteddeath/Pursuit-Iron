import { exerciseAt, computeCell, weeksOf, EX_BY_ID, PROG_STYLES, estimateMinutesFor, trainingMaxForUnit, reviewRemainingProgramRefresh, stageRemainingRefreshRevision, normalizeHistoryEntries, completedHistorySets, historyExerciseMatches, nextExerciseIdForShellExercise, captureShellVolumeSnapshot, getNextShellCell, markUserPrescriptionOverride, canonicalRepRange, effortBounds } from './engine-api.js';
import { shellDayForWeek, resolveNextShellExerciseId, snapshotNextShellPrescription } from './next-engine/shell-projection.js';
import { eligibleHistoryReference, validIssuedRoster } from './next-engine/workout-history-adapter.js';
import { reviewCompatibleProgramOptimization, endlessWaveBoundary, programmingVersionFor } from './next-engine/program-refresh-review.js';
import { nextSessionCursor, cycleConfigForStandaloneProgram } from './training-domain/programs.js';
import { cycleBlockMetadata, programWorkingWeeks } from './program-duration.js';
import { historyNumber } from './next-engine/history-contract.js';
import { normalizeRequest } from './next-engine/prescription.js';
import { auditProgram } from './next-engine/arbiter.js';
import { ENGINE_VERSION as CURRENT_PROGRAMMING_VERSION } from './next-engine/config.js';

// This is a discovery hint, not eligibility or an approval. The existing
// optimizer must still audit every candidate, history boundary and owner.
export function programmingUpgradeAvailable(program,library=[]){
    if(!program?.id||program.quick)return false;
    if(program.engineSource!=='pursuit-next')return !library.some(p=>p.optimizedCopyOf?.sourceId===program.id);
    const parse=v=>typeof v==='string'&&/^\d+\.\d+\.\d+$/.test(v)?v.split('.').map(Number):null;
    const saved=parse(programmingVersionFor(program)),current=parse(CURRENT_PROGRAMMING_VERSION);
    if(!saved||!current||![...saved,...current].every(Number.isSafeInteger))return false;
    for(let i=0;i<3;i++)if(saved[i]!==current[i])return saved[i]<current[i];
    return false;
}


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
            const isUL=labels.length>=2&&labels.every((v,i)=>v===(i%2?'lower':'upper'));
            const isPPL=labels.length>=3&&labels.every((v,i)=>v===['push','pull','legs'][i%3]);
            const isFull=labels.length>=2&&labels.every(v=>v==='full body'||v==='full-body');
            if(!isULPPL&&!isUL&&!isPPL&&!isFull)
                return {reason:'Confirm the intended split for these custom training days; it cannot be recovered unambiguously.',changes};
            const split=isULPPL?'ulppl':isUL?'upper_lower':isPPL?'ppl':'full_body';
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
    return {reason:'',config:cfg,changes,phase,cycle,sourceEvidence:programReviewKey(source),
        ownerEvidence:programReviewKey(owner)};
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
    if(saved.some(p=>p.optimizedCopyOf?.sourceId===source.id)) return 'An optimized copy already exists in your library.';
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
export function completedOptimizationCopyBlockReason(source,context,legacyExercises=Object.values(EX_BY_ID)){
    if(!completedOptimizationSource(source,context))return 'A verified completed program or cycle block is required.';
    if(context.inProgress)return 'Finish or discard the workout in progress first.';
    if(context.drafts?.[source.id])return 'Save or discard the original draft first.';
    if(context.saved?.some(p=>p.optimizedCopyOf?.sourceId===source.id))return 'An optimized copy already exists in your library.';
    if(source.config?.percentScheme)return 'Percentage schemes need a separate protected migration.';
    if(Object.keys(source.nextEngine.request.customExercises??{}).length)return savedCustomCatalogBlockReason(source,legacyExercises);
    return '';
}
export function reviewCompletedOptimizationCopy(source,candidate,context,legacyExercises){
    const reason=completedOptimizationCopyBlockReason(source,context,legacyExercises);
    if(reason)throw new Error(reason);
    if(!candidate?.id||candidate.id===source.id||context.saved?.some(p=>p.id===candidate.id))
        throw new Error('A new copy needs a separate program ID.');
    const detached=clone(source);
    const {cycleTemplate,...nextEngine}=detached.nextEngine;
    detached.nextEngine=nextEngine;
    delete detached.cycleId;delete detached.cycleIndex;delete detached.blockLabel;
    delete detached.layoutHistory;delete detached.programmingRefresh;delete detached.optimizedCopyOf;
    const input={source:detached,candidate,firstWeek:1,history:[],issuance:{firstWeek:1,issuedWeeks:[],issuedSessions:[],inProgress:false},legacyExercises};
    const {refresh,staged}=reviewCompatibleProgramOptimization(input);
    const copy={...staged,id:candidate.id,name:(source.name||'Program')+' · Optimized copy',createdAt:candidate.createdAt,updatedAt:candidate.createdAt,
        nextEngine:{...staged.nextEngine,cycleState:clone(candidate.nextEngine.cycleState)},
        programmingRefresh:{targetVersion:candidate.engineSourceVersion,firstWeek:1,scope:'remaining'},
        optimizedCopyOf:{sourceId:source.id,sourceVersion:source.engineSourceVersion??null,targetVersion:candidate.engineSourceVersion??null}};
    const loadReferences=linkReviewedStartingReferences(source,copy,context.history,legacyExercises);
    return {sourceEvidence:programReviewKey(source),ownerEvidence:programReviewKey(context.cycles?.find(c=>c.id===source.cycleId)??null),
        historyEvidence:programReviewKey(context.history.filter(h=>h.programId===source.id)),
        generationCandidate:clone(candidate),candidate:copy,changes:reviewProgramChanges(source,copy),refresh,loadReferences};
}
