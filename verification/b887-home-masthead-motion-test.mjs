import assert from 'node:assert/strict';
import fs from 'node:fs';
const app=fs.readFileSync('modules/App.js','utf8');
const css=fs.readFileSync('app.css','utf8');
const home=app.slice(app.indexOf('function Home('),app.indexOf('function Home(')+40000);
assert.ok(home.startsWith('function Home('),'Home component must remain available');
assert.ok(home.includes('className: "wpb-home-content", children: [showToday && _jsxs("div", { className: "wpb-home-context"'),
  'Home context belongs to the scrolling content under a fixed app bar');
assert.ok(!home.includes('head.style.height') && !home.includes('data.homeCompact') && !home.includes('dataset.homeCompact'),
  'Home has no late scroll-driven height writes or duplicate compact state');
assert.ok(!home.includes('className: "wpb-home-brand-short"'),
  'The short Iron-only brand is not rendered');
// B1080: Today's context is the date, as in the native app; the app name is not repeated.
assert.ok(!home.includes('className: "wpb-home-brand-long"') && home.includes('className: "wpb-home-date"'),
  'Today shows its date context, not a repeated app name');
// B1080: the Home destination is titled Today (feature map).
assert.ok(home.includes('_jsx(UiRootHeader, { title: "Today"'),
  'Home title and actions share the same root app-bar owner as other tabs');
assert.ok(css.includes('.wpb-root-title-row{display:flex;flex-wrap:wrap;') && css.includes('min-height:var(--pi-control-min)'),
  'The root action row follows shared geometry and allows enlarged-text reflow');
assert.ok(!css.includes('data-home-compact="1"]>.wpb-home-header'),
  'No separate compact-header geometry can create a threshold jump');
assert.ok(css.includes('.wpb-page-shell[data-scrolled="1"]>.wpb-root-header'),
  'Existing scroll state changes the shared app-bar fill');
assert.ok(css.includes('prefers-reduced-motion:reduce'),
  'Reduced-motion preference is retained');
const programHeader=app.slice(app.indexOf('const pvHeadRoom = useRef(0);'),app.indexOf('const [iconSheet, setIconSheet]'));
assert.ok(programHeader.includes('pvHeadRoom.current = 0;')&&!programHeader.includes('meta.style.height')&&!programHeader.includes('sc.addEventListener("scroll"'),
  'Program header does not remove metadata or change geometry on scroll');
assert.ok(css.includes('.wpb-program-title-row{display:flex;flex-wrap:nowrap;align-items:center;')&&
  css.includes('.wpb-program-name-column{flex:1 1 0;min-width:0;}'),
  'Persistent Program title row has a bounded flexible name and metadata column');
console.log('PASS B887 Home: natural scrolling context, stable Pursuit Iron identity and action geometry');
