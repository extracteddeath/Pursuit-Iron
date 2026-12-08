// B1097: native list and app-bar behaviour.
// - Exercises groups rows under sticky muscle subheaders as connected M3 Expressive segments.
// - Plan's week sessions are one connected list.
// - Root titles collapse on scroll without changing the bar height.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const app=fs.readFileSync(new URL('../modules/App.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../app.css',import.meta.url),'utf8');
const originalLibrary=fs.readFileSync('modules/original-library-surfaces.js','utf8');
assert.ok(app.includes('_jsx(OriginalLibraryRows,')&&originalLibrary.includes('"data-seg": seg')&&originalLibrary.includes('className: "wpb-library-section"'),'Exercises rows carry their segment position under muscle subheaders through the original shared owner');
assert.ok(!app.includes('wpb-library-row-icon')&&!originalLibrary.includes('wpb-library-row-icon')&&!css.includes('wpb-library-row-icon'),'The three-letter muscle avatar is gone; the subheader names the muscle');
assert.ok(app.includes('grouped: flag !== "recent"')&&originalLibrary.includes('const startsGroup = i === 0 || (grouped &&'),'Recent keeps recency order as one flat group through the shared row owner');
assert.match(css,/\.wpb-library-section\{position:sticky;top:var\(--wpb-library-header-h,0px\)/,'Muscle subheaders stick under the app bar');
assert.match(css,/\.wpb-library-results>\.wpb-library-row\{[^}]*margin-bottom:2px;[^}]*border-radius:6px/,'Library segments are 2px apart with small inner corners');
assert.match(css,/\.wpb-plan-session-list\{display:flex;flex-direction:column;gap:2px;/,'Plan sessions are connected segments');
assert.match(css,/\.wpb-page-shell\[data-scrolled="1"\]>\.wpb-root-header \.wpb-screen-title,/,'Root titles collapse once content scrolls');
const prim=fs.readFileSync(new URL('../modules/ui-primitives.js',import.meta.url),'utf8');
// Settings groups are segmented lists, not one divided card.
assert.match(css,/\.wpb \.wpb-settings-card\.wpb-ui-card\{display:flex;flex-direction:column;gap:2px;/,'Settings groups are segmented lists');
assert.ok(!css.includes('.wpb .wpb-settings-card>:is(button,.wpb-settings-row)+.wpb-settings-row{border-top'),'Settings rows no longer draw dividers');
// Material 3 1.5: WavyCircularProgressIndicator and MaterialShapes.
const originalYou=fs.readFileSync('modules/original-you-settings.js','utf8');
assert.ok(prim.includes('export const UiWavyRing')&&app.includes('_jsx(OriginalProfileStrength,')&&originalYou.includes('_jsx(UiWavyRing, { value: sscore ? sscore.overall : 0 })'),'Strength score uses the shared wavy ring through the original Profile owner');
assert.match(css,/\.wpb-profile-avatar\{--wpb-cookie-9:url\("data:image\/svg\+xml,/,'Profile avatar wears the Cookie9Sided shape');
// Remaining hand-built sheets moved onto UiSheet.
for(const id of ['exercise-info','add-exercise','swap-exercise','whats-new'])
  assert.ok(app.includes(`_jsx(UiSheet, { id: "${id}"`),'UiSheet owns '+id);
for(const n of ['05','07','15']) assert.ok(!app.includes('wpb-b961-overlay-'+n),'overlay-'+n+' retired');
// Round 8: program overflow menu, day-card trailing column, history filter chips, connected history,
// shared lift search, exercise stats.
assert.ok(app.includes('id: "program-more-menu"')&&!app.includes('UiAssistChip,{icon:Layers,"aria-label":"Switch program"'),'Program management lives in the editor overflow menu');
assert.ok(app.includes('_jsxs("div", { className: "wpb-day-trailing", children: ['),'Day card Start sits over its options');
assert.ok(!app.includes('as: "select", "aria-label": "Filter history by')&&app.includes('id: "history-filter-menu"'),'History filters are filter chips with menus');
assert.match(css,/\.wpb-progress \.wpb-history-session\{--wpb-history-gap:2px;--wpb-history-radius:6px\}/,'History sessions are connected segments');
assert.ok(app.includes('_jsx(UiSearchField, { className: "wpb-progress-lift-search"'),'Lift search is the shared search bar');
assert.ok(app.includes('className: "wpb-ui-stat-row wpb-exercise-stats"'),'Exercise detail opens with best, sessions and last');
console.log('PASS B1097 native lists, segmented settings, wavy ring, cookie avatar, shared sheets');
