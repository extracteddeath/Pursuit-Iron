// B1097: native list and app-bar behaviour.
// - Exercises groups rows under sticky muscle subheaders as connected M3 Expressive segments.
// - Plan's week sessions are one connected list.
// - Root titles collapse on scroll without changing the bar height.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const app=fs.readFileSync(new URL('../modules/App.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../app.css',import.meta.url),'utf8');
assert.ok(app.includes('"data-seg": seg')&&app.includes('className: "wpb-library-section"'),'Exercises rows carry their segment position under muscle subheaders');
assert.ok(!app.includes('wpb-library-row-icon')&&!css.includes('wpb-library-row-icon'),'The three-letter muscle avatar is gone; the subheader names the muscle');
assert.ok(app.includes('const grouped = flag !== "recent"'),'Recent keeps recency order as one flat group');
assert.match(css,/\.wpb-library-section\{position:sticky;top:var\(--wpb-library-header-h,0px\)/,'Muscle subheaders stick under the app bar');
assert.match(css,/\.wpb-library-results>\.wpb-library-row\{[^}]*margin-bottom:2px;[^}]*border-radius:6px/,'Library segments are 2px apart with small inner corners');
assert.match(css,/\.wpb-plan-session-list\{display:flex;flex-direction:column;gap:2px;/,'Plan sessions are connected segments');
assert.match(css,/\.wpb-page-shell\[data-scrolled="1"\]>\.wpb-root-header \.wpb-screen-title,/,'Root titles collapse once content scrolls');
console.log('PASS B1097 native lists and collapsing app bar');
