import assert from 'node:assert/strict';
import fs from 'node:fs';
import { report } from '../scripts/audit-ui-style-ownership.mjs';
import { uiStyleBudget } from './ui-style-budgets.mjs';
const app=fs.readFileSync('modules/App.js','utf8');
const css=fs.readFileSync('app.css','utf8');
const plan=fs.readFileSync('modules/original-plan-view.js','utf8');
assert.ok(plan.includes('export function OriginalPlanView(')&&app.includes('_jsx(OriginalPlanView,')&&plan.length>1000,'Plan has one real shared screen owner');
// B1091: the native session cards retire eight more.
assert.ok((plan.match(/style:\s*\{/g)||[]).length<=4,'Plan utility adoption and owner retirement must not regress');
// B1091: the week line is the native Plan's own CSS-owned meta text.
assert.ok(plan.includes('className: "mono wpb-plan-week-meta"') && css.includes('.wpb-plan .wpb-plan-week-meta{'),
  'Week set/time metadata must use the shared muted text utilities');
// B1040: the overview is the shared flat stat row; the plan-glance owner still sets its geometry.
assert.ok(plan.includes('className: "wpb-ui-stat-row wpb-plan-glance", children:'),
  'The Plan metric grid must defer its geometry to the existing expressive CSS owner');
assert.ok(css.includes('.wpb-plan-view .wpb-plan-glance{'),
  'The already established responsive metric-grid owner must remain available');

assert.ok(report.appInlineStyleObjects<=uiStyleBudget.appInlineObjects,'App style debt ceiling must reflect five retired values');
assert.equal(uiStyleBudget.appInlineObjects,718,'Budget ratchet must track actual app');
assert.equal(css.length,uiStyleBudget.cssCharacters,'Plan migration cannot add CSS');
// B1097: phase guidance owns the copy once through the shared Compose banner.
assert.ok(plan.includes('_jsx(UiBanner, { "data-week-intent": wi.label, className: "wpb-plan-phase-guidance", icon: Activity')&&css.includes('.wpb-plan-phase-guidance'),'Plan phase guidance is the shared banner');
assert.ok(plan.includes('onClick: () => onOpenDay && onOpenDay(d.dayId, w.week)')&&
 plan.includes('onClick: () => pickWeek(w.week)')&&
 plan.includes('onClick: () => onOpenProgram(openWeek || plan.currentWeek)'),
 'Plan native navigation and week disclosure callbacks remain');
assert.ok(plan.includes('role: "group"') &&
 plan.includes('featuredWeek && _jsx("section", { className: "wpb-plan-selected-week"'), // B1080: one scroll
 'Plan selected week and disclosure structure remain');
// B1030: the phase archive under the selected week is gone; the week chip names the phase.
assert.ok(plan.includes('caption: chipCaption(w)')&&
 plan.includes('className: "wpb-s956-display-flex wpb-s956-justifycontent-space-between wpb-s956-marginbottom-4 wpb-type-support-muted"'),
 'Plan uses the existing typography and layout owners, not new CSS');
// B1029: completion renders through the shared wavy LinearProgressIndicator, which owns role/aria.
assert.ok(plan.includes('_jsx(UiWavyProgress, { label: "Program completion", value: Math.max(0, Math.min(100, plan.percentDone)), max: 100 })'),
 'Progressbar remains data-driven and accessible through the shared owner');
assert.ok((css.match(/!important/g)||[]).length <= uiStyleBudget.cssPriorityDeclarations,'No priority overrides added');
console.log('PASS Plan utilities: two more static objects removed, live progress announced accessibly.');
