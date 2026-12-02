import assert from 'node:assert/strict';
import fs from 'node:fs';
import { report } from '../scripts/audit-ui-style-ownership.mjs';
import { uiStyleBudget } from './ui-style-budgets.mjs';

const app=fs.readFileSync('modules/App.js','utf8');
const css=fs.readFileSync('app.css','utf8');
const start=app.indexOf('function Home(');
const end=app.indexOf('function UiNotice(',start);
assert.ok(start>=0 && end>start,'Home component still has its own measured source range');
const home=app.slice(start,end);
// B1091: the native Today hero and the Auto Coach card's move to Plan retire nine more.
assert.ok((home.match(/style:\s*\{/g)||[]).length<=7,'Home fixed-presentation migration has no regression');
assert.ok(report.appInlineStyleObjects<=uiStyleBudget.appInlineObjects,'App-wide inline debt must not grow');
assert.equal(uiStyleBudget.appInlineObjects,718,'Tightened debt ceiling must match measured code');
// B1091: the Auto Coach card (and its utilities) moved to Plan's cycle card.
for(const owner of ['pi-t-caption-mt2'])
 assert.ok(home.includes(owner),'Home must reuse the existing presentation utility '+owner);
for(const existing of ['onClick: onBackup','onClick: () => setBkHide(true)'])
 assert.ok(home.includes(existing),'Cycle and backup behavior must remain intact: '+existing);
const plan=app.slice(app.indexOf('function CycleBlockNav('),app.indexOf('function CycleDoseTransition('));
assert.ok(plan.includes('onClick: onCoach || undefined') && plan.includes('Block ${Math.min(active + 1, blocks.length)} of ${blocks.length}'),'The cycle card (now on Plan) keeps its route and position');
assert.ok(css.includes('wpb-s956-textoverflow-ellipsis') && css.includes('pi-t-text-600') && css.includes('pi-t-caption-mt2'),
 'Utility roles must resolve in the canonical stylesheet');
assert.ok((css.match(/!important/g)||[]).length <= uiStyleBudget.cssPriorityDeclarations,'No additional CSS priority debt');
console.log('PASS Home fixed style utility reuse: five inline objects retired with original controls intact.');
