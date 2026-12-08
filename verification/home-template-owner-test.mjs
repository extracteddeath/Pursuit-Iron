import assert from 'node:assert/strict';
import fs from 'node:fs';
import { report } from '../scripts/audit-ui-style-ownership.mjs';
import { uiStyleBudget } from './ui-style-budgets.mjs';
const app=fs.readFileSync('modules/App.js','utf8');
const css=fs.readFileSync('app.css','utf8');
const home=app.slice(app.indexOf('function Home('),app.indexOf('function UiNotice(',app.indexOf('function Home(')));
assert.ok(report.appInlineStyleObjects<=uiStyleBudget.appInlineObjects,'Template migration must not regain inline paint');
assert.equal(uiStyleBudget.appInlineObjects,718,'Budget must reflect retired inline styles');
// B1091: nine more retired by the native Today hero.
assert.ok((home.match(/style:\s*\{/g)||[]).length<=7,'Home template inline owners stay retired');
// R17: Auto Coach strength-priority choices use the same existing card owner.
assert.ok(app.includes('lifts.map(([id,name])=>_jsxs(UiCard,{className:"wpb-ui-stack"'),'Auto Coach strength priorities retain the shared card owner');
// Auto Coach adds one setup card call and two semantic dashboard cards.
assert.ok(app.includes('_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card","aria-label":"Coach strategy"') && app.includes('_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card wpb-coach-review","aria-label":"Next coaching review"'),'Coach panels retain shared surface ownership');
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
// Original logged-volume surface adds exactly one shared card to the audited app inventory.
const originalProgressCards=fs.readFileSync(new URL('../modules/original-progress-surfaces.js',import.meta.url),'utf8');
assert.equal((originalProgressCards.match(/_jsx(?:s)?\(UiCard\b/g)||[]).length,1,'Original logged volume retains exactly one shared Card owner');
assert.ok(originalProgressCards.includes('export function OriginalLoggedVolume(') && originalProgressCards.includes("'data-logged-volume':model.workingSets"),'Logged volume card is tied to the actual replayed model');
assert.equal(report.shared.Card.appCalls,69,'B1092 plus original logged-volume card: progress, cycle, gym, compare, recovery, state, finish and profile surfaces adopt the shared card');
assert.equal(report.shared.Card.appCalls+(optimizationReview.match(/_jsx(?:s)?\(UiCard\b/g)||[]).length,71,'Previously audited card calls plus the new shared cycle explanation remain covered');
for(const owner of ['wpb-template-card','wpb-template-featured','wpb-template-row','wpb-template-sheet','wpb-template-filter','wpb-template-gym-choice','wpb-template-filter-clear','wpb-template-browse-link'])
 assert.ok(home.includes(owner)&&css.includes('.'+owner),'Missing shared template owner '+owner);
assert.ok(home.includes('as: "button", type: "button", onClick: () => onTemplate(t)'),
 'Featured template selection retains native button and callback');
assert.ok(home.includes('onClick: () => { setBrowseOpen(false); onTemplate(t); }'),
 'Browser selection still closes then selects');
assert.ok(home.includes('selected: on, onClick: () => toggleFilter(g.facet, ch)') &&
 home.includes('selected: on, onClick: () => onSetGym && onSetGym(g.id)'),
 'Filter and gym selections retain real selected state and handlers');
assert.ok(home.includes('onChange: e => setTplQuery(e.target.value)') && home.includes('"aria-label": "Search program templates"'),
 'Search stays editable and named');
assert.ok(!home.includes('chipStyle(on)') && !home.includes('const chipStyle = (on)'),
 'Browser filter styling must come from semantic state, not computed inline paint');
assert.ok((css.match(/!important/g)||[]).length <= uiStyleBudget.cssPriorityDeclarations,'No new priority overrides');
console.log('PASS Home template owner: native actions, selected filters, dynamic callbacks, shared tokens.');
