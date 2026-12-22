import assert from 'node:assert/strict';
import fs from 'node:fs';
import { staticModuleGraph, startupModuleGraph, releaseRuntimeFiles, withPreloads, PRELOAD_START } from '../scripts/module-graph.mjs';
// B1035: startup and consistency.
const index = fs.readFileSync('index.html', 'utf8');
const app = fs.readFileSync('modules/App.js', 'utf8');
const css = fs.readFileSync('app.css', 'utf8');

// 1. Every statically imported module is preloaded, so the 14-level import chain is fetched in
//    parallel rather than one level per round trip. The list is generated, never hand-edited.
// Production loads the bundle built from modules/main.js (scripts/build-bundle.mjs);
// the same guarantees hold for its entry and chunks.
const bundle = JSON.parse(fs.readFileSync('modules/bundle/manifest.json', 'utf8'));
assert.ok(bundle.inputList.includes('modules/main.js') && bundle.inputList.includes('rewrite-engine/browser-training-entry.mjs'), 'bundle is built from main.js and the replacement route');
const bootGraph = staticModuleGraph(index);
assert.ok(!bootGraph.includes('modules/App.js'), 'Incumbent evaluation stays behind the authority gate');
const graph = startupModuleGraph(index);
assert.ok(!graph.includes('modules/App.js') && !graph.includes(bundle.incumbent), 'Incumbent stays out of replacement startup preload');
assert.ok(!index.includes('<link rel="modulepreload" href="./modules/App.js">') && !index.includes(`<link rel="modulepreload" href="./${bundle.incumbent}">`), 'No eager incumbent fetch after handoff');
for (const chunk of Object.values(bundle.routes))
    assert.ok(graph.includes(chunk), 'Replacement route chunk preloaded: ' + chunk);
const runtime = new Set(releaseRuntimeFiles(index));
for (const file of staticModuleGraph(index, 'modules/App.js').filter(f=>f!=='modules/App.js'))
    assert.ok(runtime.has(file), 'Guarded incumbent dependency retained for offline recovery: ' + file);
assert.ok(graph[0] === 'modules/bundle/main.js' && graph.length >= 3, 'graph starts at the bundle entry and covers the startup routes');
assert.equal(withPreloads(index), index, 'modulepreload list matches the current import graph');
for (const file of graph) assert.ok(index.includes(`<link rel="modulepreload" href="./${file}">`), 'preloaded: ' + file);
assert.ok(index.indexOf(PRELOAD_START) > index.indexOf('<script type="importmap">'), 'preloads follow the import map');
assert.ok(index.indexOf(PRELOAD_START) < index.indexOf('<script type="module" src="./modules/bundle/main.js">'), 'preloads precede the entry');

// 2. Theme palettes derive on first read, not for all themes at module load.
const themes=fs.readFileSync('modules/presentation-theme.js','utf8');
assert.ok(!themes.includes('palette: TOK('), 'No theme palette is derived eagerly');
assert.ok(themes.includes('Object.defineProperty(theme, "palette", { enumerable: true, get: () => palette || (palette = TOK(source)) });'),
    'Palettes are memoized getters');
assert.ok(fs.readFileSync('modules/gym-machine-variants.js', 'utf8').includes('machineExercises().map('),
    'Machine list is sorted on first use');

// 3. One week shape: Home's strip, Plan's weeks and the streak run Monday-Sunday, and so do the
//    Progress calendar and the reminder-day chips.
assert.ok(app.includes('const DOW = [["Mon", "Monday"],') && app.includes('["Sun", "Sunday"]];'), 'Calendar headings are Monday-first');
assert.ok(app.includes('const startPad = (first.getDay() + 6) % 7; // 0=Mon'), 'Calendar grid is Monday-first');

// 4. Home's hero carries the workout, not an unlabeled "02 / 2" rotation dial, and the exercise
//    count appears once (on the session outline).
assert.ok(!app.includes('wpb-m3-day-orbit') && !css.includes('wpb-m3-day-orbit') && !css.includes('piOrbitTrace'), 'No rotation dial');
assert.ok(!/" min", _jsx\("span", \{ className: "wpb-type-faint", children: "\\u00B7" \}\), upNext\.day\.exercises\.length/.test(app),
    'Hero meta does not repeat the outline exercise count');

// 5. Plan's bleeding week rail keeps its first chip on the page gutter.
assert.ok(css.includes('#root .wpb .wpb-plan-week-scope>.wpb-plan-week-picker{top:calc(-1*var(--pi-space-3));margin-inline:calc(-1*var(--pi-page-inset));padding-inline:calc(var(--pi-page-inset) + 4px)'),
    'Week rail padding outranks the shared choice-rail padding');
console.log('PASS B1035: parallel module preload, lazy palettes, Monday-first weeks, focused Home hero, aligned week rail.');
