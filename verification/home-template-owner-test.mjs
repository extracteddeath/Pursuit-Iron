import assert from 'node:assert/strict';
import fs from 'node:fs';
import { report } from '../scripts/audit-ui-style-ownership.mjs';
import { uiStyleBudget } from './ui-style-budgets.mjs';
const app=fs.readFileSync('modules/App.js','utf8');
const css=fs.readFileSync('app.css','utf8');
const home=app.slice(app.indexOf('function Home('),app.indexOf('function UiNotice(',app.indexOf('function Home(')));
assert.ok(report.appInlineStyleObjects<=uiStyleBudget.appInlineObjects,'Template migration must not regain inline paint');
assert.equal(uiStyleBudget.appInlineObjects,793,'Budget must reflect retired inline styles');
assert.equal((home.match(/style:\s*\{/g)||[]).length,16,'Home template inline owners stay retired');
// R17: Auto Coach strength-priority choices use the same existing card owner.
assert.ok(app.includes('lifts.map(([id,name])=>_jsxs(UiCard,{className:"wpb-ui-stack"'),'Auto Coach strength priorities retain the shared card owner');
// Auto Coach adds one setup card call and two semantic dashboard cards.
assert.ok(app.includes('_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card","aria-label":"Coach strategy"') && app.includes('_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card","aria-label":"Next coaching review"'),'Coach panels retain shared surface ownership');
assert.ok(app.includes('_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card",children:[_jsx("strong",{children:item.name})'),'Optimization preview entries retain shared card ownership');
assert.equal(report.shared.Card.appCalls,34,'Three template actions must use UiCard with native button semantics (B1026 moved the recap card out; B1028 made the Strength Score a UiCard; B1040 groups Plan\'s program routes in one UiCard)');
for(const owner of ['wpb-template-card','wpb-template-featured','wpb-template-row','wpb-template-sheet','wpb-template-search-input','wpb-template-filter','wpb-template-gym-choice','wpb-template-filter-clear','wpb-template-browse-link'])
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
