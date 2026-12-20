import { uiStyleBudget } from './ui-style-budgets.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { report } from '../scripts/audit-ui-style-ownership.mjs';

const app=fs.readFileSync('modules/App.js','utf8');
const primitives=fs.readFileSync('modules/ui-primitives.js','utf8');
const css=fs.readFileSync('app.css','utf8');
assert.equal(report.unownedStandardCardCallSites,0,'Standard cards must render through UiCard');
// B1026: the weekly recap card moved to modules/home-week.js, which still renders UiCard.
// B1028: the Home Strength Score button became a UiCard (as: "button").
// B1040: Plan's program routes are one grouped UiCard list.
// R17: Auto Coach strength-priority choices use the same existing card owner.
assert.ok(app.includes('lifts.map(([id,name])=>_jsxs(UiCard,{className:"wpb-ui-stack"'),'Auto Coach strength priorities retain the shared card owner');
// Auto Coach adds one setup card call and two semantic dashboard cards.
assert.ok(app.includes('_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card","aria-label":"Coach strategy"') && app.includes('_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card wpb-coach-review","aria-label":"Next coaching review"'),'Coach panels retain shared surface ownership');
// #1216: reviewed optimization entries use the existing semantic UiCard owner.
// Build 1064: presentation moved to the existing review module; App still owns the route and state.
const reviewSurfaces=fs.readFileSync('modules/program-review-surfaces.js','utf8');
const optimizationReview=reviewSurfaces.slice(reviewSurfaces.indexOf('export function ProgrammingOptimizationReview('));
// B1066: the program card remains singular; a separate shared card
// explains each blocked cycle once instead of duplicating its error.
const compactOptimization=optimizationReview.replace(/\s+/g,'');
const optimizationCard='_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card",children:[_jsx("strong",{children:item.name})';
const groupCard='_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card",children:[_jsx("strong",{children:"Cycleneedsattention"})';
assert.ok(reviewSurfaces.includes('export function ProgrammingOptimizationReview(') &&
  compactOptimization.split(optimizationCard).length===2 &&
  compactOptimization.split(groupCard).length===2 &&
  !app.replace(/\s+/g,'').includes(optimizationCard),
  'Optimization preview retains one shared card owner per program and one per blocked cycle');
assert.ok(compactOptimization.includes('...groups.map(reason=>') &&
  compactOptimization.includes('item.reason&&!item.groupBlocked&&!item.review?.noChange'),
  'Grouped failure details are not duplicated across blocked blocks');
assert.ok(app.includes('ProgrammingOptimizationReview } from \'./program-review-surfaces.js\'') &&
  app.includes('_jsx(ProgrammingOptimizationReview,{scope:optimizationScope,onClose:()=>setOptimizationScope(null),onPreview:previewOptimizationScope,onApply:applyOptimizationScope,onSelection:toggleOptimizationSelection,onRetention:toggleOptimizationRetention,onEditRetention:editOptimizationRetention})'),
  'App retains optimization review routing and the original state and action callbacks');
assert.ok(!optimizationReview.includes('style:'),'Optimization review cannot introduce inline presentation');
const extractedCoachCards = fs.readFileSync(new URL('../modules/auto-coach-surfaces.js', import.meta.url), 'utf8');
assert.ok(extractedCoachCards.includes('export function SecondPressingChoice(') && extractedCoachCards.includes('export function CoachingActionEvidence('), 'New strength and coaching surfaces retain a shared owner');
assert.equal((extractedCoachCards.match(/_jsx(?:s)?\(UiCard\b/g)||[]).length,1,'One shared card in the extracted owner; coaching action and evidence are UiListItem rows inside the Auto Coach hero card');
// B1080: You's two grouped settings lists are shared Card calls.
// B1091: Today's "Quick workout / Switch program" group is one more shared Card.
// Original logged-volume surface adds exactly one shared card to the audited app inventory.
const originalProgressCards=fs.readFileSync(new URL('../modules/original-progress-surfaces.js',import.meta.url),'utf8');
assert.equal((originalProgressCards.match(/_jsx(?:s)?\(UiCard\b/g)||[]).length,1,'Original logged volume retains exactly one shared Card owner');
assert.ok(originalProgressCards.includes('export function OriginalLoggedVolume(') && originalProgressCards.includes("'data-logged-volume':model.workingSets"),'Logged volume card is tied to the actual replayed model');
assert.equal(report.shared.Card.appCalls,69,'B1092 plus original logged-volume card: progress, cycle, gym, compare, recovery, state, finish and profile surfaces adopt the shared card');
assert.equal(report.shared.Card.appCalls+(optimizationReview.match(/_jsx(?:s)?\(UiCard\b/g)||[]).length,71,'Previously audited card calls plus the new shared cycle explanation remain covered');
assert.equal(report.screens.Settings.sharedCardCalls,15,'Settings grouped cards, plates inventory and the gym card share UiCard');
// B1113: the share card moved into original-you-settings.js with the rest of You.
assert.ok(fs.readFileSync('modules/original-you-settings.js','utf8').includes('_jsxs(UiCard, { as: "section", className: "wpb-profile-share-card"'),
 'Profile share card must remain a semantic section');
assert.ok(app.includes('_jsxs(UiCard, { className: "wpb-gallery-program"'),
 'Gallery card must use shared surface paint');
assert.ok(primitives.includes('export const UiCard = forwardRef(function UiCard(') && primitives.includes('wpb-ui-card'),
 'UiCard must preserve the original theme class on the same native DOM tag');
const cardOwner=primitives.slice(primitives.indexOf('export const UiCard = forwardRef(function UiCard('),
 primitives.indexOf('export const UiAction = forwardRef(function UiAction('));
assert.ok(!cardOwner.includes('style:'),'UiCard cannot introduce new inline presentation');
assert.ok((css.match(/!important/g)||[]).length <= uiStyleBudget.cssPriorityDeclarations,'No additional CSS priority');
assert.ok(css.length<=uiStyleBudget.cssCharacters,'Stylesheet must not exceed observed migration baseline');
assert.ok(report.appInlineStyleObjects<=uiStyleBudget.appInlineObjects,'No additional App inline presentation');
const diagnostics=app.slice(app.indexOf('function SettingsView('),app.indexOf('function CompareView(',app.indexOf('function SettingsView(')));
for(const role of ['wpb-settings-diagnostic-intro','wpb-settings-diagnostic-run','wpb-settings-diagnostic-full','wpb-settings-diagnostic-progress','wpb-settings-diagnostic-track','wpb-settings-diagnostic-fill','wpb-settings-diagnostic-result','wpb-settings-diagnostic-error'])
 assert.ok(diagnostics.includes(role) && css.includes('.wpb .'+role+'{'),'Diagnostics has one CSS role for '+role);
assert.ok(diagnostics.includes('onClick: () => runDeviceSelfTest("quick")') && diagnostics.includes('onClick: () => runDeviceSelfTest("full")'),'Diagnostics behavior retained');
assert.ok(diagnostics.includes('"data-outcome": selfTest.failures.length ? "fail" : "pass"'),'Result states remain data-driven');
assert.ok(diagnostics.includes('style: { width: `${Math.max(2, Math.min(100,'),'Progress animation retains only computed width');
// B1031: importing a shared program is program management — it lives in Plan (Import) on UiSheet.
const importSlice=fs.readFileSync('modules/program-import-sheet.js','utf8');
assert.ok(importSlice.includes("_jsx(UiSheet, {"),'Import uses the shared modal bottom sheet');
for(const cls of ['wpb-settings-import-input','wpb-settings-import-result','wpb-settings-import-submit'])
 assert.ok(importSlice.includes(cls) && css.includes('.wpb .'+cls+'{'),'Import UI must retain CSS owner '+cls);
assert.ok(!app.slice(app.indexOf('function SettingsView('),app.indexOf('function CompareView(')).includes('setPasteProg'),'Settings no longer hosts program import');
assert.ok(importSlice.includes('onChange: e => { setText(e.target.value); setResult(null); }'),'Native textarea edits clear a stale result');
assert.ok(importSlice.includes('disabled: !text.trim() || busy'),'Import submit must remain disabled for empty text');
assert.ok(importSlice.includes("'data-outcome': result.ok ? 'ok' : 'error'"),'Result success/errors must be visibly stateful');
console.log('PASS UI Card architecture: shared owner and source inventory remain intact.');
