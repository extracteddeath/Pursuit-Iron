import { productionSource } from './production-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { WhatsNewCard } from '../modules/App.js';
import { planOverviewMemo, planOverview, paceFactor, estimateMinutesFor, estimateMinutes, setRestScaleGlobal, EXERCISES, EX_BY_ID } from '../modules/engine-api.js';


const program = { id: 'm219', name: 'Overview cache', custom: true, engineV: 70, weeks: 4,
    config: { goal: 'both', experience: 'intermediate', weeks: 4, split: 'custom', days: 1, session: 's60', deload: false },
    days: [{ id: 'upper', label: 'Upper', primaryIndex: 0, exercises: ['bb-bench', 'inc-curl'] }],
    overrides: { 'upper:0': { sets: 4, reps: '6-8', rir: '2' }, 'upper:1': { sets: 3, reps: '10-15', rir: '2' } } };
const history = [], saved = [program];
setRestScaleGlobal(1);
const first = planOverviewMemo(program, 1, null, history, saved);
// R50: a real pace factor must affect the same Plan day and week numbers the lifter sees on Home.
// Historical calibration is independent from the active program's completion records.
const paceHistory = Array.from({ length: 4 }, (_, i) => ({
    id: 'pace-' + i, programId: 'historical-training', dayId: 'older-day',
    estMin: 60, durationMin: 78, setsDone: 20, totalSets: 20, date: 1000 + i
}));
const pace = paceFactor(paceHistory, saved);
assert.equal(pace.known, true);
assert.equal(pace.factor, 1.3);
const userMinutes = estimateMinutesFor(program, program.days[0], 1, pace);
const personalOverview = planOverview(program, 1, null, paceHistory, saved);
assert.equal(personalOverview.upNext.minutes, userMinutes, 'Plan Up Next must use Home\'s calibrated duration model');
assert.equal(personalOverview.weeks[0].days[0].minutes, userMinutes, 'Plan day duration must match preview and Home');
assert.equal(personalOverview.weeks[0].minutes, userMinutes, 'Plan week total must sum the displayed day estimates');
assert.ok(userMinutes > estimateMinutes(program, program.days[0], 1), 'the generation budget remains distinct from personal elapsed time');
assert.equal(first.upNext.minutes, estimateMinutesFor(program, program.days[0], 1),
    'without calibration the estimate still includes exercise transitions');
assert.equal(planOverviewMemo(program, 1, null, history, saved), first, 'unchanged inputs reuse the expensive overview');
setRestScaleGlobal(1.3);
const long = planOverviewMemo(program, 1, null, history, saved);
assert.notEqual(long, first, 'rest settings invalidate the cache');
assert.ok(long.weeks[0].minutes > first.weeks[0].minutes, 'longer rests increase displayed time');
assert.deepEqual(long, planOverview(program, 1, null, history, saved));
const index = EXERCISES.findIndex(ex => ex.id === 'inc-curl'), original = EXERCISES[index];
try {
    const renamed = { ...original, name: 'Renamed custom movement' };
    EXERCISES[index] = renamed; EX_BY_ID[original.id] = renamed;
    const edited = planOverviewMemo(program, 1, null, history, saved);
    assert.notEqual(edited, long, 'same-count catalog replacement invalidates the cache');
    assert.ok(edited.lifts.some(lift => lift.name === renamed.name));
    const logged = [{ id: 'm219-log', programId: program.id, dayId: 'upper', weekIndex: 1, date: 1000, updatedAt: 1000 }];
    const completed = planOverviewMemo(program, 1, null, logged, saved);
    assert.equal(completed.weeks[0].done, 1, 'new history updates completion');
    assert.equal(planOverviewMemo(program, 2, null, logged, saved).currentWeek, 2);

    const progressProgram = { ...program, id: 'm219-progress',
        config: { ...program.config, days: 2 },
        days: [program.days[0], { id: 'lower', label: 'Lower', primaryIndex: 0, exercises: ['back-squat'] }],
        overrides: { ...program.overrides, 'lower:0': { sets: 3, reps: '6-8', rir: '2' } } };
    const stale = { id: 'm219-progress-log', programId: progressProgram.id, dayId: 'upper', weekIndex: 1,
        date: 2000, updatedAt: 2100 };
    const corrected = { ...stale, updatedAt: 2200 };
    const orphan = { id: 'm219-orphan-log', programId: progressProgram.id, dayId: 'retired', dayLabel: 'Unknown',
        weekIndex: 1, date: 3000, updatedAt: 3000 };
    const owned = planOverview(progressProgram, 1, null, [stale, corrected, orphan], [progressProgram]);
    assert.equal(owned.weeks[0].done, 1,
        'plan completion counts one canonical authored day, not stale revisions or unresolved imported rows');
    assert.equal(owned.weeks[0].days.find(d => d.dayId === 'upper').done, true);
    assert.equal(owned.weeks[0].days.find(d => d.dayId === 'lower').done, false);
} finally { EXERCISES[index] = original; EX_BY_ID[original.id] = original; setRestScaleGlobal(1); }

function inspect(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(inspect); return; }
    if ('type' in node && 'props' in node) {
        assert.ok(node.type != null, 'release notes cannot contain an invalid icon element');
        inspect(node.props.children);
    }
}
inspect(WhatsNewCard({}));
const source = productionSource();
const scope = vm.createContext({});
const themeSource=fs.readFileSync('modules/presentation-theme.js','utf8');
vm.runInContext(themeSource.slice(themeSource.indexOf('const _fillLum ='),themeSource.indexOf('export {THEMES'))+source.slice(source.indexOf('const C = { ...THEMES.lime.palette };'),source.indexOf('/* ═══ TYPE TOKENS')) + `
globalThis.measure = colors => Object.entries(THEMES).flatMap(([theme, t]) => {
    Object.assign(C, t.palette);
    const surfaces = [C.bg, C.bg2, C.card, C.cardHi].map(_hx2rgb);
    return colors.map(color => {
        const ink = catInk(color);
        const grounds = surfaces.concat(surfaces.map(g => _blend(color + '22', g)), surfaces.map(g => _blend(ink + '22', g)));
        return { theme, color, ratio: _worst(_hx2rgb(ink), grounds) };
    });
});`, scope);
// All literal six-digit colors in App includes every level, phase, effort and pattern color.
const colors = [...new Set([...source.matchAll(/["'](#[0-9a-fA-F]{6})["']/g)].map(m => m[1]))];
const ratios = scope.measure(colors);
assert.ok(ratios.every(x => x.ratio >= 4.5), JSON.stringify(ratios.filter(x => x.ratio < 4.5).slice(0, 5)));

let contexts = 0, closed = 0, started = 0, disconnected = 0, resumed = 0;
const oscillators = [];
class AudioContextMock {
    constructor() { contexts++; this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
    resume() { resumed++; this.state = 'running'; return Promise.resolve(); }
    close() { closed++; this.state = 'closed'; return Promise.resolve(); }
    createOscillator() {
        const o = { frequency: { setValueAtTime() {} }, connect() {}, start() { started++; }, stop() {}, disconnect() { disconnected++; } };
        oscillators.push(o); return o;
    }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() { disconnected++; } }; }
}
const audio = vm.createContext({ window: { AudioContext: AudioContextMock } });
vm.runInContext(source.slice(source.indexOf('let _beepCtx = null;'), source.indexOf('const fmtTime =')) + '\nglobalThis.audio = { warm: beepContext, unlock: unlockBeep, beep, release: releaseBeepContext };', audio);
audio.audio.warm(); audio.audio.unlock(); audio.audio.beep(); audio.audio.beep();
assert.equal(contexts, 1); assert.equal(started, 2); assert.equal(resumed, 1);
oscillators.forEach(o => o.onended()); assert.equal(disconnected, 4, 'tones release their nodes');
audio.audio.warm().state = 'interrupted'; audio.audio.unlock(); assert.equal(resumed, 2, 'interrupted audio is retried on touch');
audio.audio.release(); audio.audio.release(); assert.equal(closed, 1, 'workout cleanup closes the context once');
audio.audio.warm(); assert.equal(contexts, 2, 'a later workout can get a fresh context'); audio.audio.release();
console.log(`PASS M219: overview cache reuse and rest/catalog/history/week invalidation; valid current-note icons; ${ratios.length} theme/color checks against plain, original and derived tints; audio reuse, interruption unlock, node cleanup and workout exit.`);
