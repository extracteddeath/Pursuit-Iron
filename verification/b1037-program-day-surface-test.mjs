import assert from 'node:assert/strict';
import fs from 'node:fs';
// B1037: a program day is one surface. Exercises are divided rows of the day card rather than
// cards inside it; muscle chips are compact AssistChips; Day focus and Add exercise close the list
// as plain sections; program-level actions are shared buttons.
const css = fs.readFileSync('app.css', 'utf8');
const app = fs.readFileSync('modules/App.js', 'utf8');
const plan=fs.readFileSync('modules/original-plan-view.js','utf8');

const rule = selector => { const i = css.indexOf(selector + '{'); assert.ok(i >= 0, 'missing owner ' + selector); return css.slice(i, css.indexOf('}', i)); };
const row = rule('#root[data-pi-motion="expressive"] .wpb-program .wpb-program-exercise');
for (const decl of ['background:transparent;', 'border:0;', 'border-top:1px solid var(--pi-color-divider);', 'border-radius:0;', 'margin-top:0;'])
    assert.ok(row.includes(decl), 'Exercise rows sit on the day surface: ' + decl);

const chip = rule('#root[data-pi-motion="expressive"] .wpb-program .wpb-day-hit-chip');
assert.ok(chip.includes('min-height:48px;') && chip.includes('background:transparent!important;') && chip.includes('border:0!important;'),
    'Muscle chip keeps a 48px target without drawing a 48px slab');
assert.ok(rule('#root[data-pi-motion="expressive"] .wpb-program .wpb-day-hit-chip::before').includes('inset:8px 0;'),
    'The visible pill is 32px tall inside the target');

assert.ok(!app.includes('[_jsx(PlusCircle, { size: 15 }), " Add exercise"]'), 'No dashed Add exercise card');
assert.ok(!app.includes('marginTop: 8, padding: "10px 12px", borderRadius: 12, border: `1px solid ${C.border}`'), 'No bordered Day focus box');
assert.ok(app.includes('_jsxs("section", { className: "wpb-day-focus"') && app.includes('_jsx(UiSegmented, { label: `Focus for ${day.label}`'),
    'Day focus is a section with the shared segmented control');
assert.ok(app.includes('_jsxs(UiAction, { variant: "text", className: "wpb-day-add-exercise"'), 'Add exercise is a shared text action');
assert.ok(app.includes('_jsxs(UiAction, { variant: "tonal", className: "wpb-program-add-day"'), 'Add a day is a shared tonal action');
assert.ok(app.includes('_jsxs(UiAction, { variant: "text", "aria-label": "Share program", className: "wpb-program-share-action"'),
    'Share as text is a shared text action');
assert.ok(rule('#root[data-pi-motion="expressive"] .wpb-program .wpb-schedule-day').includes('border-color:transparent!important;'),
    'Week schedule tiles are filled, not outlined; only today keeps an outline');
// B1038: filled tonal actions draw their container, not an outline; a narrow exercise row keeps
// the progression method; B1054: who chose it ("Auto" or "Pinned") is never dropped, it stacks.
assert.ok(rule('#root .wpb .wpb-ui-action[data-action="tonal"]').includes('border:1px solid transparent;'), 'Tonal actions have no outline');
assert.ok(app.includes('_jsx("span", { className: "wpb-progression-auto", children: "Auto" }), _jsx("span", { className: "wpb-progression-sep", children: " \\u00B7 " })'), 'Auto prefix and separator are their own spans');
assert.ok(app.includes('_jsx("span", { className: "wpb-progression-auto", children: "Pinned" })'), 'A lifter-pinned method is labelled as pinned');
assert.ok(/@container pi-exercise-actions \(max-width:260px\)\{#root \.wpb \.wpb-program \.wpb-progression-auto\{display:block;/.test(css) && !css.includes('.wpb-progression-auto{display:none;}'), 'Narrow rows stack the chooser instead of hiding it');
// B1039: stat tiles (Home's week recap, Profile's card metrics) are figures divided by a rule,
// not filled tiles inside their card.
assert.ok(css.includes('border-radius:0;background:transparent;box-shadow:-1px 0 0 var(--pi-color-divider);text-align:center}'), 'Home stat tiles are flat');
// B1055: every Profile metric shares one cell style (the first two no longer have their own inset and rule).
assert.ok(css.includes('.wpb-profile-card-metrics>div{min-width:0;padding:0;border:0;') && !css.includes('.wpb-profile-card-metrics>div:nth-child(-n+2)'), 'Profile metrics are flat and uniform');
// B1040: Plan's overview figures are the flat stat row, its program routes one grouped list,
// and a finished session is marked by its check rather than struck through.
assert.ok(plan.includes('_jsxs("dl", { className: "wpb-ui-stat-row wpb-plan-glance"'), 'Plan overview uses the flat stat row');
assert.ok(app.includes('_jsx(UiCard, { className: "wpb-program-create-list", "aria-label": "Start a program"'), 'Program routes are one list card');
assert.ok(!app.includes('textDecoration: d.done ? "line-through"')&&!plan.includes('textDecoration: d.done ? "line-through"'), 'Done sessions are not struck through');
assert.ok(plan.includes('const chipCaption = w => w.status === "now" ? "Now" :'), 'The week chip does not repeat the week card count');
// B1041: the program editor's week chips name the phase when every week carries the same load,
// the day picker names the day, and only the next-due day's Start is the filled primary.
assert.ok(app.includes('caption: weekChipText(w),') && app.includes('return chipLoadsSame ? (phaseFor(program, w)?.label || weekChipCaption(w)) : weekChipCaption(w);'),
    'Identical week loads give way to phase names');
assert.ok(app.includes('className: "wpb-program-day-picker-label", children: openDayIdx >= 0 ? displayDayName(program.days[openDayIdx].label, program) : "Day"'),
    'The day picker names the open day');
assert.ok(app.includes('background: !day.exercises.length ? C.border : isNext ? C.accent : C.accentDim'), 'Only the next day Start is filled');
assert.ok(app.includes('"wpb-program-day-picker-short"') && css.includes('@container pi-program-actions (max-width:300px)'),
    'The day picker falls back to its day number on the narrowest action row');
// B1044: day headers have two trailing controls; exercise tools are one quiet line; week chips carry day dots.
assert.ok(!app.includes('_jsx(ChevronDown, { size: 20, color: C.muted, style: { transform: open ? "rotate(180deg)"') &&
    app.includes('_jsxs(UiClickable, { className: "wpb-day-toggle", "aria-expanded": open'), 'The day header is the disclosure, without a trailing chevron');
assert.ok(css.includes('.wpb-program-exercise .wpb-exercise-actions>button[aria-label^="How "]{order:-1;'), 'Progression leads the exercise tool line');
assert.ok(app.includes('label: weekChipLabel(w)') && app.includes('className: "wpb-week-dots", "aria-hidden": true') &&
    app.includes('"aria-label": weekChipName(w)') && app.includes('days done` : ""}`'), 'Week chips show and announce how many days are logged');
// B1091: Plan's chips are the native compact "W3 · Now"; the week line below them shows done/total, and the
// chip still announces it.
assert.ok(plan.includes('"aria-description": w.total ? `${w.done} of ${w.total} sessions done` : undefined') &&
    plan.includes('className: "mono wpb-plan-week-count"'), 'Plan week chips announce sessions done; the week line shows them');
console.log('PASS B1037 program day: one surface with divided exercise rows, compact chips, plain Day focus and shared actions.');
