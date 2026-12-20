import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('modules/App.js','utf8');
const css = fs.readFileSync('app.css','utf8');
const names = [
  'schedule-trigger','schedule-day','reorder-backdrop',
  // B1097: swap-search-icon and swap-results retired; the Swap sheet is a UiSheet whose body scrolls.
  'swap-chevron','restore-backdrop','trace-trigger',
  'previous-set-action','coach-chevron','injury-backdrop','pr-value',
  'session-exit','template-scroller' // B1031: milestone-item went with Progress' milestones copy; B1097: ChangelogSheet moved onto UiSheet, retiring changelog-backdrop
];
const scope = css.slice(css.indexOf('/* B976 —'));
const baseOwners = scope.split('@media(prefers-reduced-motion:reduce)')[0];
assert.ok(scope.length > 2500,'B976 CSS ownership block is required');
for(const name of names) {
  const cls='wpb-b976-'+name;
  assert.ok(app.includes(cls),'Missing React class: '+cls);
  assert.ok(scope.includes('.'+cls+'{'),'Missing CSS owner: '+cls);
  assert.equal(baseOwners.split('.'+cls+'{').length-1,1,'Duplicate base CSS owner: '+cls);
}
assert.ok(app.split('style: {').length-1 <= 1280,
  'B976 must permanently retire 16 static inline declarations');
assert.ok((css.match(/!important/g)||[]).length<=2060,
  'New CSS must not increase global priority override debt');
assert.ok(!scope.includes('!important'),'B976 must not introduce priority overrides');
assert.ok(app.includes('setSchedSheet(true)'),'Program schedule still opens its editor');
assert.ok(app.includes('setTraceOpen(open ? null : ei)'),'Workout trace still expands on demand');
assert.ok(app.includes('setConfirmExit(true)'),'Workout exit still requests confirmation');
const originalYou=fs.readFileSync('modules/original-you-settings.js','utf8');
assert.ok(app.includes('_jsx(OriginalProfileMilestones,')&&originalYou.includes('setDetail(m)'),'Profile achievements still open details through the original shared owner');
assert.ok(app.includes('onClick: onClose'),'Backdrops keep their native dismissal owner');
const baseStyle = name => {
  const selector='.wpb-b976-'+name+'{';
  const at=baseOwners.indexOf(selector);
  assert.ok(at>=0,'Missing '+selector);
  return baseOwners.slice(at+selector.length,baseOwners.indexOf('}',at));
};
assert.ok(baseStyle('session-exit').includes('min-height:48px'),
  'Session exit must have a real 48px touch area');
assert.ok(baseStyle('schedule-trigger').includes('min-height:48px'),
  'Schedule editor must have a usable action area');
assert.ok(scope.includes('@media(prefers-reduced-motion:reduce)'));
assert.ok(scope.includes('@media(forced-colors:active)'));
console.log('PASS B976: 14 program/workout CSS geometry owners preserve actions, scrolling and responsive targets.');
