// Canonical projection and ownership primitives. No generation/repair coordination.
import { EXERCISE_MAP } from './exercise-db.js';
import { prescriptionForSimulationWeek } from './simulation.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const EXPLICIT_EXERCISE_ALIASES = {
    barbell_bench: 'bb-bench', paused_bench: 'pause-bench', incline_smith: 'smith-incline', machine_press: 'machine-press', cable_fly: 'cable-fly',
    chest_supported_row: 'chest-row', barbell_row: 'bb-row', neutral_pulldown: 'neutral-pulldown', rear_delt_fly: 'reverse-pec', cable_lateral_raise: 'cable-lat-raise', band_lateral_raise: 'band-lateral-raise',
    machine_ohp: 'machine-shoulder', preacher_curl: 'preacher', cable_triceps: 'pushdown', overhead_cable_triceps: 'oh-cable-ext', back_squat: 'back-squat',
    hack_squat: 'hack-squat', leg_press: 'leg-press', leg_extension: 'leg-ext', seated_leg_curl: 'seated-curl', hip_thrust: 'hip-thrust', standing_calf: 'standing-calf',
    incline_db_press: 'inc-db-press', one_arm_db_row: 'db-row', db_lateral_raise: 'lat-raise', db_rear_delt_raise: 'rear-fly', db_curl: 'db-curl',
    db_overhead_triceps: 'db-oh-ext', db_split_squat: 'bulgarian', db_rdl: 'db-rdl', db_calf_raise: 'db-calf', dumbbell_crunch: 'db-weighted-crunch', bodyweight_crunch: 'crunch',
    conventional_deadlift: 'deadlift', barbell_ohp: 'ohp'
};

function primaryPart(def) {
    const legacy = def?.legacyPart;
    if (legacy)
        return legacy;
    const entries = Object.entries(def?.muscles ?? {});
    const top = entries.sort((a, b) => (b[1]?.credit ?? 0) - (a[1]?.credit ?? 0))[0]?.[0];
    const map = { back: 'lats', side_delts: 'shoulders', rear_delts: 'shoulders', front_delts: 'shoulders', core: 'abs' };
    return map[top] ?? top;
}

function resolveLegacyExercise(nextExercise, legacy, canPerform = () => true) {
    const primary = resolveLegacyExerciseByIdentity(nextExercise, legacy);
    if (!primary || canPerform(primary))
        return primary;
    /* The identity match needs equipment this gym lacks. Take a v661 sibling that trains the same thing — same part,
       movement pattern and compound/isolation type, same region first — that the gym CAN do. None: undefined, and the
       caller fails the build cleanly rather than prescribe an exercise the lifter cannot perform. */
    const p = primary;
    const sibs = legacy.filter((ex) => ex.id !== p.id && ex.part === p.part && ex.pattern === p.pattern && ex.type === p.type && canPerform(ex));
    /* Ranking, measured against real substitutions: region-first alone swapped a dumbbell gym's Incline Dumbbell Press for
       Incline Push-Ups and its Chest-Supported Row for a Doorway Row. A lifter with dumbbells should get dumbbells. So:
       1) shares equipment with what the ENGINE picked, 2) loaded over bodyweight, 3) same region, 4) catalog priority. */
    const def = EXERCISE_MAP.get(nextExercise.exerciseId);
    const intended = new Set(Array.isArray(def?.equipment) ? def.equipment : []);
    const shares = (ex) => Number((ex.equip || []).some((q) => intended.has(q)));
    const loaded = (ex) => Number((ex.equip || []).length > 0);
    const rank = (a, b) => (shares(b) - shares(a)) || (loaded(b) - loaded(a)) || (Number(b.region === p.region) - Number(a.region === p.region)) || ((b.pri || 0) - (a.pri || 0));
    sibs.sort(rank);
    /* Widen one step when the same-PATTERN twins all drop the engine's equipment: a dumbbell gym's Incline Dumbbell Press
       otherwise became Incline Push-Ups, because the flat dumbbell press is a different pattern. Same muscle and type with
       the intended equipment beats the same pattern with none. */
    if (intended.size && !(sibs[0] && shares(sibs[0]))) {
        const wider = legacy.filter((ex) => ex.id !== p.id && ex.part === p.part && ex.type === p.type && canPerform(ex) && shares(ex)).sort(rank);
        if (wider[0])
            return wider[0];
    }
    return sibs[0];
}

function resolveLegacyExerciseByIdentity(nextExercise, legacy, byId = new Map(legacy.map(ex => [ex.id, ex])), byName) {
    if (byId.has(nextExercise.exerciseId))
        return byId.get(nextExercise.exerciseId);
    const alias = EXPLICIT_EXERCISE_ALIASES[nextExercise.exerciseId];
    if (alias && byId.has(alias))
        return byId.get(alias);
    const nameKey = norm(nextExercise.name);
    let candidates = byName ? byName.get(nameKey) ?? [] : legacy.filter(ex => norm(ex.name) === nameKey);
    if (candidates.length === 1)
        return candidates[0];
    const def = EXERCISE_MAP.get(nextExercise.exerciseId);
    if (def) {
        const wanted = primaryPart(def);
        if (candidates.length > 1 && wanted)
            candidates = candidates.filter(ex => ex.part === wanted);
        if (candidates.length === 1)
            return candidates[0];
    }
    return undefined;
}

// Resolve only exact custom IDs in the saved request. A similarly named
// built-in lift is never a substitute for an authored physical movement.
export function savedExerciseIdentity(program,id){
    if(typeof id!=='string'||!id)return false;
    if(EXERCISE_MAP.has(id))return true;
    const definitions=program?.nextEngine?.request?.customExercises;
    if(!Array.isArray(definitions))return false;
    const matches=definitions.filter(ex=>typeof ex?.id==='string'&&ex.id.toLowerCase()===id.toLowerCase());
    return matches.length===1&&matches[0].id===id&&typeof matches[0].name==='string'&&!!matches[0].name.trim();
}
// For physical equipment migration, never use the name fallback in
// nextExerciseIdForShellExercise. Only exact canonical IDs and unique
// explicitly authored aliases establish movement identity.
export function exactCanonicalExerciseId(shellId) {
    if(typeof shellId!=='string'||!shellId)return null;
    const candidates=new Set(EXERCISE_MAP.has(shellId)?[shellId]:[]);
    for(const [nextId,legacyId] of Object.entries(EXPLICIT_EXERCISE_ALIASES))
        if(legacyId===shellId&&EXERCISE_MAP.has(nextId))candidates.add(nextId);
    return candidates.size===1?[...candidates][0]:null;
}

function nextExerciseIdForShellExercise(exercise) {
    if (!exercise)
        return null;
    if (EXERCISE_MAP.has(exercise.id))
        return exercise.id;
    for (const [nextId, shellId] of Object.entries(EXPLICIT_EXERCISE_ALIASES))
        if (shellId === exercise.id && EXERCISE_MAP.has(nextId))
            return nextId;
    const key = norm(exercise.name);
    const match = [...EXERCISE_MAP.values()].find(def => norm(def.name) === key);
    return match?.id ?? null;
}

function resolveNextShellExerciseId(program, day, slotIndex, legacyExercise, weekIndex = day?.executableWeekIndex) {
    const legacyId = String(day?.exercises?.[slotIndex] ?? '');
    const identity=weekRosterIdentity(program,day,slotIndex,weekIndex);
    if(identity!==undefined) return identity &&
        identity.legacyId===String(legacyExercise?.id ?? legacyId) ? identity.exerciseId : null;
    const meta = program?.overrides?.[`${day?.id}:${slotIndex}`];
    if (meta?.nextExerciseId && meta.legacyExerciseId === legacyId)
        return savedExerciseIdentity(program,meta.nextExerciseId) &&
            (EXERCISE_MAP.has(meta.nextExerciseId)||meta.nextExerciseId===legacyId) ? String(meta.nextExerciseId) : null;
    if(legacyExercise?.custom===true || savedExerciseIdentity(program,legacyId)&&!EXERCISE_MAP.has(legacyId))
        return savedExerciseIdentity(program,legacyId)&&!EXERCISE_MAP.has(legacyId)&&legacyExercise?.id===legacyId ? legacyId : null;
    const current = nextExerciseIdForShellExercise(legacyExercise);
    if (current) return current;
    return meta?.nextExerciseId && (!meta.legacyExerciseId || meta.legacyExerciseId === legacyId)
        ? String(meta.nextExerciseId) : null;
}

function remapNextShellRoster(program, days, legacyExercises) {
    if (program?.engineSource !== 'pursuit-next') return { ...program, days };
    if(hasExplicitWeekRoster(program))return program;
    const legacyMap = new Map(legacyExercises.map(ex => [ex.id, ex]));
    let next = { ...program, days };
    for (const day of days) {
        const prior = program.days.find(d => d.id === day.id);
        if (!prior || day.exercises.length === prior.exercises.length
            && day.exercises.every((id, slot) => id === prior.exercises[slot])) continue;
        const used = new Set();
        const fromSlots = day.exercises.map(id => {
            const slot = prior.exercises.findIndex((old, i) => old === id && !used.has(i));
            if (slot >= 0) used.add(slot);
            return slot;
        });
        fromSlots.forEach((from, slot) => {
            if (from >= 0) return;
            const available = !used.has(slot) && slot < prior.exercises.length ? slot
                : prior.exercises.findIndex((_, i) => !used.has(i));
            fromSlots[slot] = available;
            if (available >= 0) used.add(available);
        });
        for (const field of ['overrides', 'nextWeekPrescriptions', 'progStyle', 'slotBias', 'autoBias', 'rounds', 'weekOff', 'pairs']) {
            const store = next[field];
            if (!store) continue;
            const prefix = `${day.id}:`, out = { ...store };
            const entries = Object.entries(store).filter(([key]) => key.startsWith(prefix)
                && /^\d+(?:$|:)/.test(key.slice(prefix.length)));
            for (const [key] of entries) delete out[key];
            fromSlots.forEach((from, slot) => {
                for (const [key, value] of entries) {
                    const match = key.slice(prefix.length).match(/^(\d+)(.*)$/);
                    if (Number(match[1]) === from) out[`${prefix}${slot}${match[2]}`] = value;
                }
            });
            next[field] = out;
        }
        const overrides = { ...next.overrides };
        day.exercises.forEach((id, slot) => {
            const key = `${day.id}:${slot}`, meta = { ...(overrides[key] ?? {}), nextEngine: true, legacyExerciseId: id };
            const engineId = savedExerciseIdentity(program,id)&&!EXERCISE_MAP.has(id)?id:legacyMap.get(id)?.custom?null:nextExerciseIdForShellExercise(legacyMap.get(id));
            if (engineId) meta.nextExerciseId = engineId;
            else if (id !== prior.exercises[fromSlots[slot]]) delete meta.nextExerciseId;
            overrides[key] = meta;
        });
        next.overrides = overrides;
    }
    return next;
}

function range(pair) { return pair[0] === pair[1] ? String(pair[0]) : `${pair[0]}-${pair[1]}`; }

function shellRange(value) {
    if (!Array.isArray(value))
        return value;
    if (!value.length)
        return null;
    const pair = value.length > 1 ? [value[0], value[1]] : [value[0], value[0]];
    const nums = pair.map(Number);
    return nums.every(Number.isFinite) ? range(nums) : String(value[0]);
}

// Rep targets must be complete positive integer counts/ranges. Dropping a
// malformed upper bound can turn 10-20oops into 10 and award overload early.
function canonicalRepRange(value) {
    const positive = raw => {
        if (typeof raw !== 'number' && typeof raw !== 'string') return null;
        const text = String(raw).trim();
        if (!/^\d+$/.test(text)) return null;
        const number = Number(text);
        return Number.isSafeInteger(number) && number > 0 ? number : null;
    };
    if (Array.isArray(value)) {
        if (value.length === 1 && !Array.isArray(value[0])) return canonicalRepRange(value[0]);
        if (value.length !== 2) return null;
        const lo = positive(value[0]), hi = positive(value[1]);
        return lo !== null && hi !== null && hi >= lo ? [lo, hi] : null;
    }
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const match = String(value).trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/);
    if (!match) return null;
    const lo = positive(match[1]), hi = positive(match[2] ?? match[1]);
    return lo !== null && hi !== null && hi >= lo ? [lo, hi] : null;
}

function canonicalShellSetCount(value, fallback = null) {
    const scalar = (raw) => {
        const n = Number(raw);
        if (!Number.isFinite(n) || n <= 0)
            return null;
        return Math.max(1, Math.min(20, Math.round(n)));
    };
    const fallbackScalar = (() => {
        if (Array.isArray(fallback)) {
            const vals = fallback.map(scalar).filter(v => v != null);
            return vals.length ? vals[0] : null;
        }
        if (fallback && typeof fallback === 'object' && 'sets' in fallback)
            return scalar(fallback.sets);
        return scalar(fallback);
    })();
    if (Array.isArray(value)) {
        const vals = value.map(scalar).filter(v => v != null);
        if (!vals.length)
            return fallbackScalar;
        if (vals.every(v => v === vals[0]))
            return vals[0];
        return fallbackScalar ?? vals[0];
    }
    if (value && typeof value === 'object' && 'sets' in value)
        return canonicalShellSetCount(value.sets, fallbackScalar);
    return scalar(value) ?? fallbackScalar;
}

function immutableEngineSetCount(program, day, slotIndex, weekIndex) {
    try {
        const engineProgram = program?.nextEngine?.program;
        if (!engineProgram || !Array.isArray(engineProgram.sessions))
            return null;
        const dayIndex = (program?.days ?? []).findIndex(d => d?.id === day?.id);
        const session = engineProgram.sessions[dayIndex];
        if (!session)
            return null;
        const workWeeks = Math.max(1, Math.round(Number(program?.weeks ?? program?.config?.weeks) || 4));
        const deload = !!program?.config?.deload && Number(weekIndex) === workWeeks + 1;
        const phase = deload ? 'recovery' : (engineProgram.phase ?? program?.nextEngine?.phase ?? 'hypertrophy');
        const week = deload ? 1 : Math.max(1, Math.min(workWeeks, Math.round(Number(weekIndex) || 1)));
        const totalWeeks = deload ? 1 : workWeeks;
        const exercise = prescriptionForSimulationWeek(session, phase, week, totalWeeks,
            { scheduledRecovery: program.nextEngine.scheduledRecoveryDose === true })?.exercises?.[slotIndex];
        return canonicalShellSetCount(exercise?.sets);
    }
    catch {
        return null;
    }
}

const SHELL_PRESCRIPTION_FIELDS = ['sets', 'reps', 'rir', 'rest', 'tech', 'role', 'progressionStyle'];

const hasOwn = (obj, key) => !!obj && Object.prototype.hasOwnProperty.call(obj, key);

const overrideKeyForField = field => field === 'tech' ? 'techOverride' : field;

function shellPrescriptionFieldOwner(program, override, field) {
    const explicit = override?.prescriptionOwners?.[field];
    if (explicit === 'user' || explicit === 'engine')
        return explicit;
    const key = overrideKeyForField(field);
    if (field === 'tech' && hasOwn(override, key))
        return 'user';
    // Rest has always been editable from the workout even while the rest of an Engine plan is Auto.
    // No automatic bridge path writes `rest` into an Auto override, so a persisted value is a user fact.
    if (field === 'rest' && hasOwn(override, key))
        return 'user';
    // Legacy manual-mode plans predate prescriptionOwners; their editable shell values remain theirs.
    if (program?.config?.progression === 'manual' && ['sets', 'reps', 'rir'].includes(field) && hasOwn(override, key))
        return 'user';
    return 'engine';
}

function shellPrescriptionOwners(program, override) {
    return Object.fromEntries(SHELL_PRESCRIPTION_FIELDS.map(field => [field, shellPrescriptionFieldOwner(program, override, field)]));
}

function markUserPrescriptionOverride(override, field, value) {
    const key = overrideKeyForField(field);
    const owners = { ...(override?.prescriptionOwners ?? {}), [field]: 'user' };
    return { ...(override ?? {}), [key]: value, prescriptionOwners: owners };
}

function clearUserPrescriptionOverride(override, field) {
    if (!override)
        return override;
    const key = overrideKeyForField(field);
    const next = { ...override };
    delete next[key];
    if (next.prescriptionOwners) {
        const owners = { ...next.prescriptionOwners };
        delete owners[field];
        if (Object.keys(owners).length) next.prescriptionOwners = owners;
        else delete next.prescriptionOwners;
    }
    return next;
}

// Explicit week identities live beside their executable prescriptions. A
// malformed explicit identity fails closed; older saves continue to resolve
// through the original slot and alternating-week rules.
function weekRosterIdentity(program,day,slot,week) {
    const cell=program?.nextWeekPrescriptions?.[`${day?.id}:${slot}`]?.[week];
    if(!cell || !Object.prototype.hasOwnProperty.call(cell,'rosterIdentity')) return undefined;
    const identity=cell.rosterIdentity;
    return identity?.schemaVersion===1 && typeof identity.legacyId==='string' && identity.legacyId.length>0 &&
        savedExerciseIdentity(program,identity.exerciseId) &&
        (EXERCISE_MAP.has(identity.exerciseId)||identity.exerciseId===identity.legacyId) ? identity : null;
}
// The week cell is durable; neither a bounded undo journal nor an
// exercise-wide cache may decide whether a revised roster exists.
export function hasExplicitWeekRoster(program) {
    return Object.values(program?.nextWeekPrescriptions??{}).some(weeks=>
        Object.values(weeks??{}).some(cell=>Object.prototype.hasOwnProperty.call(cell??{},'rosterIdentity')));
}
// Existing whole-block editors cannot yet safely reindex historical slots.
// Metadata-only edits are harmless; a reviewed remaining refresh or fenced
// restore uses its existing separate transaction, not this legacy edit path.
export function weekRosterEditAllowed(before,after) {
    if(!hasExplicitWeekRoster(before))return true;
    if(!after||before.id!==after.id)return false;
    const strip=({name,description,folder,updatedAt,edited,...training})=>training;
    return JSON.stringify(strip(before))===JSON.stringify(strip(after));
}
// Length belongs to the first prescription of the day/week. It is not a
// second roster or a mutable layout journal. Explicit lengths require a
// complete identity-bearing contiguous row; legacy days remain unchanged.
export function weekRosterSlotCount(program,day,week) {
    const first=program?.nextWeekPrescriptions?.[`${day?.id}:0`]?.[week];
    if(!hasOwn(first??{},'rosterLength'))return hasOwn(first??{},'supersetLinks')?null:undefined;
    const count=first.rosterLength;
    if(!Number.isInteger(count)||count<1||count>40)return null;
    if(hasOwn(first,'supersetLinks')&&!validWeekSupersetLinks(first.supersetLinks,count))return null;
    const identities=Array.from({length:count},(_,slot)=>weekRosterIdentity(program,day,slot,week));
    // Workout history is keyed by legacy exercise ID and measured
    // progression by canonical identity. Duplicate rows are ambiguous.
    if(!identities.every(Boolean)||new Set(identities.map(x=>x.legacyId)).size!==count||
        new Set(identities.map(x=>x.exerciseId)).size!==count)return null;
    return count;
}

function validWeekSupersetLinks(links, count) {
    return Array.isArray(links) && links.every((slot, i) =>
        Number.isInteger(slot) && slot>=0 && slot+1<count && (i===0 || slot>links[i-1]+1));
}

// Generated roster edits can retire a pair when one member leaves a week.
// Older programs keep their authored links, including legacy circuits.
export function shellSupersetLinked(program,day,slot,week) {
    if(program?.config?.noSupersets || !Number.isInteger(slot) || slot<0)return false;
    const first=program?.nextWeekPrescriptions?.[`${day?.id}:0`]?.[week];
    if(program?.engineSource==='pursuit-next' && hasOwn(first??{},'supersetLinks')){
        return Number.isSafeInteger(first.rosterLength) && first.rosterLength<=40 &&
            validWeekSupersetLinks(first.supersetLinks,first.rosterLength) && first.supersetLinks.includes(slot);
    }
    return !!program?.ss?.[`${day?.id}:${slot}`];
}
function authoredDayForWeek(program,day,week) {
    // A previously projected day is a view, not the authored layout.
    // Changing weeks must never retain added or removed slots from it.
    return day?.executableWeekIndex!=null&&day.executableWeekIndex!==week
        ? program?.days?.find(d=>d.id===day.id)??day : day;
}
function exerciseAt(program, day, slot, week) {
    day=authoredDayForWeek(program,day,week);
    const count=weekRosterSlotCount(program,day,week);
    if(count===null||count!==undefined&&(slot<0||slot>=count))return undefined;
    const identity=weekRosterIdentity(program,day,slot,week);
    if(identity!==undefined)return identity?.legacyId;
    const alt = program?.pairs?.[`${day?.id}:${slot}`];
    if (!alt)
        return day?.exercises?.[slot];
    return (Math.max(1, week) % 2 === 0) ? alt : day?.exercises?.[slot];
}

// One roster projection for the existing week-alternating slots. Do not
// mutate the authored day or copy prescription ownership into another slot.
function shellDayForWeek(program, day, week) {
    day=authoredDayForWeek(program,day,week);
    if(!Array.isArray(day?.exercises))return day;
    const count=weekRosterSlotCount(program,day,week);
    if(count!==undefined)return {...day,exercises:count===null?[undefined]:Array.from({length:count},(_,slot)=>exerciseAt(program,day,slot,week)),executableWeekIndex:week};
    const exercises=day.exercises.map((id,slot)=>exerciseAt(program,day,slot,week));
    const explicit=day.exercises.some((_,slot)=>weekRosterIdentity(program,day,slot,week)!==undefined);
    if(explicit)return {...day,exercises,executableWeekIndex:week};
    return exercises.every((id,slot)=>id===day.exercises[slot])?day:{...day,exercises};
}

function styleFor(program, id) {
    const s = program?.progStyle?.[id];
    if (!s)
        return "auto";
    // Earlier generated programs mirrored week-one methods in this map. A
    // lifter marker or a different value distinguishes a choice from that mirror.
    if (program?.engineSource === "pursuit-next" && !program?.progStyleLifter?.[id] && engineWeekOneStyles(program, id).has(s))
        return "auto";
    return s;
}

function engineWeekOneStyles(program, id) {
    const out = new Set();
    for (const d of program?.days || [])
        (d.exercises || []).forEach((x, slot) => {
            if (x !== id)
                return;
            const st = program?.nextWeekPrescriptions?.[`${d.id}:${slot}`]?.[1]?.progressionStyle;
            if (st && st !== "auto")
                out.add(st);
        });
    return out;
}

function getNextShellCell(program, day, slotIndex, weekIndex) {
    if (program?.engineSource !== 'pursuit-next')
        return null;
    const count=weekRosterSlotCount(program,day,weekIndex);
    if(count===null||count!==undefined&&(slotIndex<0||slotIndex>=count))return null;
    const key = `${day?.id ?? ''}:${slotIndex}`;
    const cell = program?.nextWeekPrescriptions?.[key]?.[weekIndex];
    if (!cell)
        return null;
    const identity=weekRosterIdentity(program,day,slotIndex,weekIndex);
    if(identity===null)return null;
    // Engine-owned week snapshots remain canonical, but explicit user edits in the legacy shell must
    // still win. Bridge-created overrides intentionally contain metadata only in auto mode, so this
    // overlay cannot accidentally freeze week-1 sets/reps across the entire block.
    const shared=program?.overrides?.[key] ?? {};
    // A replacement cannot inherit the old movement's slot-specific manual
    // values. Ownership follows a verified identity, not a position.
    const o = identity && (shared.legacyExerciseId!==identity.legacyId ||
        shared.nextExerciseId!==identity.exerciseId) ? {} : shared;
    const ownership = shellPrescriptionOwners(program, o);
    const local=cell.weekOverride;
    // Only an identity-bearing executable cell may own a week-specific
    // manual edit. An invalid explicit local override must not leak to
    // adjacent weeks or silently fall back to a different movement.
    if(local!=null && (!identity || typeof local!=='object' || Array.isArray(local) ||
        Object.keys(local).some(f=>!['sets','reps'].includes(f)) ||
        (hasOwn(local,'sets')&&(!Number.isInteger(local.sets)||local.sets<1||local.sets>20)) ||
        (hasOwn(local,'reps')&&!canonicalRepRange(local.reps))))return null;
    for(const field of Object.keys(local??{}))ownership[field]='user';
    const ownedValue = (field, engineValue) => {
        const key = overrideKeyForField(field);
        if(hasOwn(local??{},field))return local[field];
        return ownership[field] === 'user' && hasOwn(o, key) ? o[key] : engineValue;
    };
    /* One canonical scalar is returned to every consumer. If persisted shell state has an
       impossible/ambiguous set shape, replay the immutable engine snapshot rather than let
       Home/Program/Plan/Workout each interpret it differently. Engine-owned stale override mirrors
       are deliberately ignored; only an explicitly user-owned set count can replace the week cell. */
    const rawSets = ownedValue('sets', cell.sets);
    // Ordinary scalar cells are already executable. Rebuilding an entire simulated session for
    // each read is only necessary when restoring an ambiguous/corrupt persisted count.
    const scalarCount = !Array.isArray(rawSets) && (rawSets === null || typeof rawSets !== 'object')
        ? canonicalShellSetCount(rawSets) : null;
    const sets = scalarCount ?? canonicalShellSetCount(rawSets,
        immutableEngineSetCount(program, day, slotIndex, weekIndex) ?? cell.sets);
    const rawReps = ownedValue('reps', cell.reps);
    const validReps = canonicalRepRange(rawReps);
    const reps = validReps ? range(validReps) : '—';
    const rir = shellRange(ownedValue('rir', cell.rir));
    const rest = ownedValue('rest', cell.rest);
    const techRaw = ownedValue('tech', cell.tech ?? null);
    const tech = techRaw || null;
    const role = ownedValue('role', cell.role);
    // An explicit exercise-wide choice from Program or Workout overrides this
    // lift's saved slot/week method. Auto removes that choice and reveals the
    // existing slot/week schedule; it never deletes or rewrites the schedule.
    const exerciseStyle = styleFor(program, exerciseAt(program, day, slotIndex, weekIndex));
    const slotStyle = identity && o!==shared ? undefined : program?.progStyle?.[key];
    const explicitStyle = exerciseStyle !== 'auto' ? exerciseStyle : slotStyle;
    if (explicitStyle && explicitStyle !== 'auto') ownership.progressionStyle = 'user';
    const progressionStyle = explicitStyle && explicitStyle !== 'auto'
        ? explicitStyle : ownedValue('progressionStyle', cell.progressionStyle ?? 'auto');
    return {
        sets, reps, note: `Pursuit Engine ${program.engineSourceVersion || 'Next'}`,
        range: validReps ? reps : null, rir, rest, tech, role, progressionStyle, ownership, nextEngine: true,
        ...(ownership.rir!=='user' && ['hypertrophy_compound','hypertrophy_isolation'].includes(role) && cell.effortProfile === 'progressive_rir_v1' ? {effortProfile:cell.effortProfile} : {}),
        ...(!validReps ? { missing: true, prescriptionInvalid: true, note: 'Review this exercise’s rep target' } : {})
    };
}

function snapshotNextShellPrescription(program, day, slotIndex, legacyExercise, weekIndex) {
    day=shellDayForWeek(program,day,weekIndex);
    const cell = getNextShellCell(program, day, slotIndex, weekIndex);
    if (!cell || legacyExercise?.id !== day?.exercises?.[slotIndex]) return null;
    const exerciseId = resolveNextShellExerciseId(program, day, slotIndex, legacyExercise,weekIndex);
    if (!exerciseId) return null;
    return { schemaVersion: 1, exerciseId, engineVersion: program.engineSourceVersion,
        ...Object.fromEntries(SHELL_PRESCRIPTION_FIELDS.map(field => [field, cell[field]])),
        ...(cell.effortProfile === 'progressive_rir_v1' ? {effortProfile:cell.effortProfile} : {}) };
}

// Persist the issued day independently of the bounded program undo journal.
// The existing prescription snapshot is the sole authority for each slot.
function snapshotIssuedShellRoster(program, day, weekIndex, legacyById) {
    if(program?.engineSource!=='pursuit-next'||!day?.id||!Number.isInteger(weekIndex)||weekIndex<1)return undefined;
    const projected=shellDayForWeek(program,day,weekIndex);
    const slots=projected.exercises.map((legacyId,slot)=>({
        legacyId,prescription:snapshotNextShellPrescription(program,projected,slot,legacyById[legacyId],weekIndex)
    }));
    if(!slots.length||slots.some(s=>!s.prescription))return undefined;
    return {schemaVersion:1,programId:program.id,dayId:day.id,weekIndex,slots};
}

function cloneNextDayPrescriptions(store, fromDayId, toDayId) {
    if (!store)
        return store;
    const out = { ...store };
    for (const [key, value] of Object.entries(store)) {
        const [dayId, slot] = key.split(':');
        if (dayId === fromDayId)
            out[`${toDayId}:${slot}`] = JSON.parse(JSON.stringify(value));
    }
    return out;
}

function swapNextSlotPrescriptions(store, dayId, aSlot, bSlot) {
    if (!store)
        return store;
    const out = { ...store };
    const a = `${dayId}:${aSlot}`, b = `${dayId}:${bSlot}`;
    const av = out[a], bv = out[b];
    if (av !== undefined)
        out[b] = av;
    else
        delete out[b];
    if (bv !== undefined)
        out[a] = bv;
    else
        delete out[a];
    return out;
}

function removeNextSlotPrescription(store, dayId, slot) {
    if (!store)
        return store;
    const out = {};
    for (const [key, value] of Object.entries(store)) {
        const [d, sRaw] = key.split(':');
        const s = Number(sRaw);
        if (d !== dayId) {
            out[key] = value;
            continue;
        }
        if (s === slot)
            continue;
        out[`${d}:${s > slot ? s - 1 : s}`] = value;
    }
    return out;
}

class NextShellAdapterError extends Error {
    constructor(code, message, recovery) { super(message); this.name = 'NextShellAdapterError'; this.code = code; this.recovery = recovery; }
}

export { exerciseAt, shellDayForWeek, snapshotIssuedShellRoster, styleFor, engineWeekOneStyles, EXPLICIT_EXERCISE_ALIASES, NextShellAdapterError, SHELL_PRESCRIPTION_FIELDS, canonicalRepRange, canonicalShellSetCount, clearUserPrescriptionOverride, cloneNextDayPrescriptions, getNextShellCell, hasOwn, immutableEngineSetCount, markUserPrescriptionOverride, nextExerciseIdForShellExercise, norm, overrideKeyForField, primaryPart, range, remapNextShellRoster, removeNextSlotPrescription, resolveLegacyExercise, resolveLegacyExerciseByIdentity, resolveNextShellExerciseId, shellPrescriptionFieldOwner, shellPrescriptionOwners, shellRange, snapshotNextShellPrescription, swapNextSlotPrescriptions };
