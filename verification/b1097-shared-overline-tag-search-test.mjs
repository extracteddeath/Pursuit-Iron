import assert from 'node:assert/strict';
import fs from 'node:fs';

// B1097: one overline, one status tag and one search bar. Screens keep layout on their own class;
// typography, color and shape come only from the shared primitive.
const css = fs.readFileSync('app.css', 'utf8');
const prim = fs.readFileSync('modules/ui-primitives.js', 'utf8');
for (const name of ['UiOverline', 'UiTag', 'UiSearchField', 'UiSectionTitle'])
    assert.ok(prim.includes(`export const ${name} = forwardRef(function ${name}(`), name + ' is a shared primitive');
const VISUAL = /(?:^|;|\{)\s*(?:font-size|font-weight|letter-spacing|text-transform|color|background|border-radius)\s*:/;
const owned = {
    overline: ['wpb-preview-kicker', 'wpb-cycle-eyebrow', 'wpb-overview-kicker', 'wpb-profile-score-kicker', 'wpb-finish-eyebrow',
        'wpb-wizard-review-kicker', 'wpb-ui-modal-sheet-kicker', 'wpb-profile-eyebrow', 'wpb-b973-amp-kicker', 'hp-group-label'],
    tag: ['wpb-plan-week-badge', 'wpb-cycle-block-status', 'wpb-program-lift-badge'],
    sectionTitle: ['wpb-cycle-section-title'],
};
const offenders = [];
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(',').map(s => s.trim());
    for (const cls of [...owned.overline, ...owned.tag, ...owned.sectionTitle]) {
        // Only rules whose subject (rightmost compound) is the owned class; descendants such as ".hp-group-label span" are layout.
        if (selectors.some(sel => new RegExp('\\.' + cls + '(?:\\[[^\\]]*\\])*$').test(sel)) && VISUAL.test(m[2])) offenders.push(cls + ' ← ' + m[1].trim().slice(-90));
    }
}
assert.deepEqual(offenders, [], 'Overline/tag visuals must come from .wpb-ui-overline / .wpb-ui-tag only');
assert.ok(/#root \.wpb \.wpb-ui-overline\{[^}]*text-transform:uppercase/.test(css), 'One overline style');
assert.ok(/#root \.wpb \.wpb-ui-tag\[data-tone="accent"\]\{/.test(css), 'One tag style with an accent tone');
const app = fs.readFileSync('modules/App.js', 'utf8');
const programs = app.slice(app.indexOf('function HomePrograms('), app.indexOf('\nfunction Home('));
assert.ok(!/h\('style'/.test(programs), 'All programs no longer injects its own stylesheet');
assert.ok(!/h\('(?:button|input)'/.test(programs), 'All programs controls are shared primitives');
for (const [file, owner] of [['modules/global-search.js', 'wpb-global-search-field'], ['modules/App.js', 'wpb-progress-session-search'], ['modules/App.js', 'hp-search'], ['modules/original-library-surfaces.js', 'wpb-library-search'], ['modules/App.js', 'wpb-progress-lift-search'], ['modules/App.js', 'wpb-chart-favorites-search']]) {
    const src = fs.readFileSync(file, 'utf8');
    const calls = [...src.matchAll(/(?:_jsx|h)\(UiSearchField, \{/g)].map(m => src.slice(m.index, m.index + 500));
    assert.ok(calls.some(c => c.includes(`className: '${owner}'`) || c.includes(`className: "${owner}"`)), owner + ' uses the shared search bar');
}
console.log('Shared overline, tag and search ownership OK.');
