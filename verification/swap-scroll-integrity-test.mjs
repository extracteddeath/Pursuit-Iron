import { productionSource } from './production-source.mjs';
import fs from 'node:fs';

// B1097: the Swap sheet is a UiSheet. Its body is the single native scroller; the results and the
// replacement list are plain content inside it and never become nested vertical scrollers.
const app = productionSource();
const css = fs.readFileSync('app.css', 'utf8');
const fail = msg => { console.error('SWAP SCROLL TEST FAILED: ' + msg); process.exit(1); };

const sheetAt = app.indexOf('_jsx(UiSheet, { id: "swap-exercise"');
if (sheetAt < 0) fail('swap sheet must be the shared UiSheet');
const resultAt = app.indexOf('"data-swap-results": true');
if (resultAt < sheetAt) fail('swap results container missing from the sheet');
const results = app.slice(Math.max(0, resultAt - 130), resultAt + 40);
if (!results.includes('className: "wpb-swap-results", "data-swap-results": true'))
  fail('swap results must be plain content inside the sheet body');
if (/wpb-scroll wpb-swap-results|b976-swap-results/.test(app) || css.includes('.wpb-b976-swap-results'))
  fail('a nested swap results scroller returned');
if (!app.includes('className: "wpb-swap-list wpb-b962-layout-05", "data-swap-list": true')) fail('replacement list lost its CSS owner');
if (!css.includes('#root .wpb .wpb-b962-layout-05,#root .wpb-b962-layout-05{margin-top:6px}')) fail('replacement list lost its original 6px spacing');
if (app.includes('_jsxs("div", { className: "wpb-scroll", style: { overflowY: "auto", marginTop: 6 }, children: [filtered.length')) fail('nested vertical scroller returned to replacement list');
console.log('Swap sheet single-scroller integrity OK.');
