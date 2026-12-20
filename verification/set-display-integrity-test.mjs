import { productionSource } from './production-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canonicalShellSetCount, getNextShellCell, markUserPrescriptionOverride } from '../modules/next-engine/app-shell-adapter.js';

let passed=0;
const check=(name,fn)=>{fn(); console.log('PASS '+name); passed++;};

check('scalar set counts stay scalar',()=>assert.equal(canonicalShellSetCount(3),3));
check('repeated persisted set arrays collapse instead of concatenating',()=>assert.equal(canonicalShellSetCount([3,3]),3));
check('ambiguous set arrays prefer engine fallback',()=>assert.equal(canonicalShellSetCount([3,4],5),5));
check('malformed set counts cannot create a dose explosion',()=>assert.equal(canonicalShellSetCount(999),20));

const program={
  id:'set-shape',engineSource:'pursuit-next',engineSourceVersion:'0.62.5',config:{weeks:4,deload:false},
  days:[{id:'d1',label:'Day 1',exercises:['x']}],
  overrides:{},
  nextWeekPrescriptions:{'d1:0':{1:{sets:[3,3],reps:'8-12',rir:'2',rest:120}}}
};
let cell=getNextShellCell(program,program.days[0],0,1);
check('shared Next shell cell repairs repeated-array set count',()=>assert.equal(cell.sets,3));
program.overrides['d1:0']={sets:[4,4]};
cell=getNextShellCell(program,program.days[0],0,1);
check('unowned stale shell set mirror cannot replace Engine prescription',()=>assert.equal(cell.sets,3));
program.overrides['d1:0']=markUserPrescriptionOverride({},'sets',[4,4]);
cell=getNextShellCell(program,program.days[0],0,1);
check('explicit user-owned shell override is normalized at the same boundary',()=>assert.equal(cell.sets,4));
program.overrides['d1:0']=markUserPrescriptionOverride({},'sets',[4,5]);
cell=getNextShellCell(program,program.days[0],0,1);
check('ambiguous user override stays one scalar and falls back to Engine, never 45 or 9',()=>assert.equal(cell.sets,3));

const app=productionSource();
check('all generated program surfaces still enter through getNextShellCell',()=>assert.ok(app.includes('const nextCell = getNextShellCell(program, day, slotIndex, weekIndex);')));
check('legacy custom programs restore authored schedules and saved dose deltas before display',()=>assert.ok(app.includes('sets: legacyCustomSetCount(program, day, ex, slotIndex, weekIndex, o.sets, base.sets)')));
check('phone set row keeps protected 520px breakpoint',()=>assert.ok(app.includes('const narrowSet = useNarrow(520);')));
check('SET/LAST header aligns the load and rep tracks to the editable row',()=>{
  const header=fs.readFileSync('modules/original-workout-set-table.js','utf8');
  assert.ok(app.includes('_jsx(OriginalSetHeader,')&&app.includes('_jsxs(OriginalSetControls,'),'Original workout mounts its shared table');
  assert.ok(header.includes('className: "wpb-set-head"'));
  assert.ok(header.includes('className: "wpb-set-head", children: [_jsx("span", { className: "wpb-s956-width-30 wpb-s956-flex-0-0-30px"'),
    'SET header DOM tracks retain their existing order and fixed gutters');
  assert.ok(header.includes('_jsx("span", { className: "wpb-s956-flex-1 wpb-s956-textalign-center", children: unit.toUpperCase() })'));
  assert.ok(header.includes('_jsx("span", { className: "wpb-s956-flex-1 wpb-s956-textalign-center", children: "REPS" })'));
  assert.ok(header.includes('width: narrowSet ? 60 : 80, flex: narrowSet ? "0 0 60px" : "0 0 80px"'));
  assert.ok(header.includes('_jsx("span", { className: "wpb-s956-width-30 wpb-s956-flex-0-0-30px" })'));
  const css=fs.readFileSync('app.css','utf8');
  const b982=css.slice(css.indexOf('/* B982: consolidate'));
  assert.ok(b982.includes('#root .wpb-workout .wpb-set-head{')&&b982.includes('display:flex;align-items:center;gap:8px;'),
    'SET heading geometry is now CSS-owned instead of an inline style');
  assert.ok(css.includes('.wpb-s956-width-30{width:30px}') && css.includes('.wpb-s956-flex-0-0-30px{flex:0 0 30px}'));
  assert.ok(css.includes('.wpb-s956-textalign-center{text-align:center}') && css.includes('.wpb-s956-flex-1{flex:1}'));
});
const sharedStart=app.indexOf('// ── Shared TARGET / LAST column');
const sharedEnd=app.indexOf('// TARGET mode:',sharedStart);
const lastBlock=app.slice(sharedStart,sharedEnd);
check('LAST reference does not duplicate RIR',()=>{
  assert.ok(sharedStart>0 && sharedEnd>sharedStart);
  assert.ok(!lastBlock.includes('shownRir'));
  assert.ok(!lastBlock.includes('effortLabel('));
  assert.ok(lastBlock.includes('Keep the compact LAST reference to load × reps only'));
});
check('cycle transition reads complete executable last and first working weeks',()=>{
  const summary=app.slice(app.indexOf('function blockChangeSummary('),app.indexOf('const RELEASE_DIAG_KEY'));
  assert.ok(summary.includes('project(before, weeksOf(before))')&&summary.includes('project(after, 1)'));
  assert.ok(summary.includes('computeCell(program, projected, id, slot, week)')&&summary.includes('daysInWeek(program, week)'));
  assert.ok(!summary.includes('Object.values(p.nextWeekPrescriptions'));
});

console.log(`${passed} set-display-integrity checks passed.`);
