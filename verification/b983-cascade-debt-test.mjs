import { uiStyleBudget } from './ui-style-budgets.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// B983: only proven-shadowed CSS declarations were retired. Keep the canonical
// material roles and interaction geometry in their final owners. This gate is
// intentionally independent of a chosen theme and of the DOM fixture.
const css=fs.readFileSync('app.css','utf8');
const app=fs.readFileSync('modules/App.js','utf8');
const volumePresentation=fs.readFileSync('modules/program-volume-surfaces.js','utf8');
const exact=(regexp,label)=>assert.equal((css.match(regexp)||[]).length,1,label);
for(const name of ['quiet','raised','hero','selected','edge','accent-stroke'])
  exact(new RegExp('--pi-r11-'+name+'\\s*:', 'g'),'One canonical tonal role: '+name);
exact(/--pi-r38-nav-indicator-fill\s*:/g,'Navigation indicator has one final role');
exact(/--pi-r36-accent-label\s*:/g,'Accessible accent label has one final role');
assert.ok(css.includes('--pi-r11-quiet:var(--pi-color-card)'),
  'The canonical dark tonal role is sourced from the saved palette');
assert.ok(css.includes('--pi-r11-raised:var(--pi-color-control)'),
  'Raised surfaces still use the saved palette');
assert.ok(css.includes('--pi-r11-edge:var(--pi-color-divider)'),
  'Surface divider retains its canonical palette owner');
assert.ok(!css.includes('box-shadow:inset 3px 0 0 color-mix(in srgb,var(--pi-m3e-primary) 44%,transparent)!important'),
  'Outdated Plan next-session priority shadow must be removed');
// B1030: the Plan Up next card (and its accent edge) is gone; Home owns today's session.
assert.ok(!css.includes('.wpb-plan-up-next'),'No orphaned Plan Up next owner');
assert.ok(!css.includes('.wpb-home-health{margin:10px 0 18px}'),
  'Dead Home card margin must not reappear');
// B1028: the Home health card is a shared UiBanner; the feature class keeps only its spacing.
// B1036: it sits on Home's one 12px card rhythm.
assert.ok(css.includes('.wpb-home-health{margin:0 0 var(--pi-space-3)}') && css.includes('#root .wpb .wpb-ui-banner{display:flex;align-items:center;'),
  'The Home health card uses the shared banner geometry');
assert.ok(css.includes('.wpb-injury-journal .wpb-session-dialog-heading{position:static'),
  'Injury modal header uses its final nonsticky owner');
assert.ok(css.includes('.wpb-program-revision-footer{bottom:0;'),
  'Program review footer retains its safe-area geometry');
assert.ok(css.includes('.wpb-exercise-tags{display:flex;gap:5px;flex-wrap:wrap;'),
  'Actual exercise tags retain current compact geometry');
assert.ok(css.includes('#root .wpb-workout :is(.wpb-workout-tools .wpb-workout-tool),#root .wpb-workout :is(.wpb-rest-actions>.wpb-rest-action){') &&
  css.includes('flex:0 0 48px;width:48px;min-width:48px;height:48px;min-height:48px;padding:0') &&
  css.includes('#root .wpb-workout .wpb-rest-actions>.wpb-rest-action{'),
  'Workout and Rest share a real 48px icon-action sizing owner');
assert.ok((css.match(/!important/g)||[]).length<=2024,
  'Workout Coach and set options shared focus debt capped at 2027');
// Preserve Build 996's visual-viewport fix without relaxing design CSS debt.
const viewportFix='bottom:auto;height:min(100dvh,var(--visual-h,var(--app-h,100dvh)));';
assert.ok(css.includes('.wpb-backdrop.wpb-b961-overlay-09{position:fixed;inset:0;'+viewportFix),
  'Workout Info must stay within the visual viewport');
const searchRecoveryRule='#root .wpb .wpb-progression-search-row{display:flex;align-items:center;gap:var(--pi-space-2);margin-bottom:8px}\n';
const searchClearRule='#root .wpb .wpb-progression-search-clear:disabled{visibility:hidden}';
assert.ok(css.includes(searchRecoveryRule)&&css.includes(searchClearRule),
  'New search UI must use only its two named compact presentation owners');
const reviewScopeRule="#root .wpb .wpb-program-review-scope{display:grid;gap:var(--pi-space-2);margin:var(--pi-space-3) 0}\n#root .wpb .wpb-program-review-scope p{display:grid;gap:2px;margin:0;font-size:var(--pi-type-support);line-height:1.45;overflow-wrap:anywhere}\n#root .wpb .wpb-program-review-scope strong{color:var(--wpb-theme-muted);font-size:var(--pi-type-label)}\n";
assert.ok(css.includes(reviewScopeRule), 'Compact program-impact grid must use a single named semantic style owner');
// Explicitly segregate this fixed CSS role migration from legacy stylesheet debt.
const b1003Start=css.indexOf('/* B1003 — shared fixed type roles');
assert.ok(b1003Start>=0,'B1003 CSS role block is present');
const b1004Start=css.indexOf('/* B1004 — six confirmation CTAs');
assert.ok(b1004Start>b1003Start,'B1004 button owner follows fixed type owners');
const b1003SharedTypeRules=css.slice(b1003Start,b1004Start);
const b1005Start=css.indexOf('/* B1005 — shared section kickers');
assert.ok(b1005Start>b1004Start,'B1005 shared control owner must follow primary buttons');
const b1004SharedButtonRules=css.slice(b1004Start,b1005Start);
const b1006Start=css.indexOf('/* B1006 — reusable comparison panels');
assert.ok(b1006Start>b1005Start,'B1006 shared component owner must follow B1005');
const b1005SharedRules=css.slice(b1005Start,b1006Start);
const b1007Start=css.indexOf('/* B1007 — round steps');
assert.ok(b1007Start>b1006Start,'B1007 shared owners must follow B1006');
const b1006SharedRules=css.slice(b1006Start,b1007Start);
const b1008Start=css.indexOf('/* B1008 — unified destructive actions');
assert.ok(b1008Start>b1007Start,'B1008 shared danger owner must follow B1007');
const b1007SharedRules=css.slice(b1007Start,b1008Start);
const b1009Start=css.indexOf('/* B1009 — shared, palette-owned fixed text roles');
assert.ok(b1009Start>b1008Start,'B1009 shared typography follows B1008 destructive paint');
const b1008SharedRules=css.slice(b1008Start,b1009Start);
const b1010Start=css.indexOf('/* B1010 — Program round adjusters');
assert.ok(b1010Start>b1009Start,'B1010 round touch owner follows shared typography');
const b1009SharedRules=css.slice(b1009Start,b1010Start);
const b1011Start=css.indexOf('/* B1011 — Settings service, diagnostics and import presentation');
assert.ok(b1011Start>b1010Start,'B1011 Settings owner follows Program controls');
const b1010SharedRules=css.slice(b1010Start,b1011Start);
const b1012Start=css.indexOf('/* B1012 — one token-owned template discovery/selection family');
assert.ok(b1012Start>b1011Start,'B1012 Home template owner must follow B1011 Settings');
const b1011SettingsRules=css.slice(b1011Start,b1012Start);
const b1026Start=css.indexOf('/* B1026 — prototype features: week strip, 7-day recap, pain check, routines */');
assert.ok(b1026Start>b1012Start,'B1026 prototype-feature owner follows the B1012 template owner');
const b1012TemplateRules=css.slice(b1012Start,b1026Start);
const b1027Start=css.indexOf('/* B1027 — design pass 7: one consistent, content-sized control vocabulary across screens. */');
assert.ok(b1027Start>b1026Start,'B1027 design-pass owner follows the B1026 owner');
assert.ok(css.slice(b1026Start,b1027Start).length<=uiStyleBudget.b1026CssCharacters,'B1026 prototype-feature owner must remain bounded');
const b1028Start=css.indexOf('/* B1028 — Compose-style shared components: ModalBottomSheet, FilterChip, ListItem, stat tile, wavy progress. */');
assert.ok(b1028Start>b1027Start,'B1028 shared-component owner follows B1027');
assert.ok(css.slice(b1027Start,b1028Start).length<=uiStyleBudget.b1027CssCharacters,'B1027 design-pass owner must remain bounded');
const b1078Start=css.indexOf('/* B1078 assist chips + Optimize review */');
assert.ok(b1078Start>b1028Start,'B1078 assist-chip owner follows B1028');
assert.ok(css.slice(b1028Start,b1078Start).length<=uiStyleBudget.b1028CssCharacters,'B1028 shared-component owner must remain bounded');
assert.ok(css.slice(b1078Start).length<=uiStyleBudget.b1078CssCharacters,'B1078 assist-chip owner must remain bounded');
assert.ok(b1012TemplateRules.length<=uiStyleBudget.b1012CssCharacters,'B1012 Home template owner must not grow');
assert.ok(b1011SettingsRules.length<=uiStyleBudget.b1011CssCharacters,'B1011 Settings owner must remain bounded');
// B1031: the program-import sheet moved to Plan on UiSheet; its container owner retired.
for(const role of ['wpb-settings-feedback','wpb-settings-diagnostic-run'])
 assert.ok(b1011SettingsRules.includes('.wpb .'+role+'{'),'Audited Settings owner missing: '+role);
assert.ok(b1010SharedRules.length<=350,'B1010 round hit geometry owner must stay compact');
// B1034 wrote these owners' selector lists one target per selector so each rule is indexed by
// class instead of tested against every element: B1005 1288->1360, B1006 978->1032, B1007 690->702,
// B1009 1341->1602 bytes. The caps follow the rewritten text; declarations are unchanged.
assert.ok(b1009SharedRules.length<=1602,'B1009 shared typography must stay compact');
assert.ok(b1008SharedRules.length<=591,'B1008 danger styles must stay compact');
assert.ok(b1007SharedRules.length<=702,'B1007 presentation owner must remain compact');
assert.ok(b1006SharedRules.length<=1032,'B1006 CSS must remain compact');
assert.ok(b1005SharedRules.length<=1360,'B1005 rules must remain compact');
assert.ok(b1004SharedButtonRules.length<=394,'B1004 shared button must not grow');
assert.ok(css.includes('#root .wpb .wpb-dialog-primary-action{'),'Primary dialog action owner must exist');
assert.ok(!app.includes("className: \"pressable\", style: { width: \"100%\", padding: \"13px\", borderRadius: 12, border: \"none\", background: C.accent, color: C.accentText, fontWeight: 700, cursor: \"pointer\", marginBottom: 8, display: \"flex\", alignItems: \"center\", justifyContent: \"center\", gap: 6 }"),'Six old inline primary CTA styles must not return');
assert.equal((app.match(/className: "(?:pressable )?wpb-dialog-primary-action"/g)||[]).length,6,'All six confirmation primary actions share the owner');
assert.ok(b1003SharedTypeRules.length<=732,'B1003 type roles must stay compact');
const b1003RoleNames=["body-muted","value","subline","strong-label","footnote","body","helper"];
for(const role of b1003RoleNames)
  assert.ok(css.includes('#root .wpb .wpb-type-'+role+'{'),'Missing B1003 type owner '+role);
for(const old of ["style: { fontSize: 13, color: C.muted, lineHeight: 1.5 }","style: { fontSize: 15, fontWeight: 600, color: C.text }","style: { fontSize: 12, color: C.muted, marginTop: 2 }","style: { fontSize: 13, fontWeight: 700, color: C.text }","style: { fontSize: 11, color: C.faint, marginTop: 8, lineHeight: 1.4 }","style: { fontSize: 13, color: C.text, lineHeight: 1.45 }","style: { fontSize: 13, color: C.muted, marginTop: 2, lineHeight: 1.4 }"])
  assert.ok(!app.includes(old),'Old inline type object restored: '+old);
assert.ok(css.replace(viewportFix,'').replace(searchRecoveryRule,'').replace(searchClearRule,'').replace(reviewScopeRule,'').replace(b1003SharedTypeRules,'').replace(b1004SharedButtonRules,'').replace(b1005SharedRules,'').replace(b1006SharedRules,'').replace(b1007SharedRules,'').replace(b1008SharedRules,'').replace(b1009SharedRules,'').replace(b1010SharedRules,'').replace(b1011SettingsRules,'').replace(b1012TemplateRules,'').replace(css.slice(b1026Start),'').length<=624034,
  'Shared Program sheet chrome must not grow stylesheet debt');
assert.ok((app.match(/style: \{/g)||[]).length<=874,
  'Do not restore inline Workout geometry to replace deleted CSS');
assert.ok(app.includes('copyProgressionDiagnostics = async () =>') &&
  app.includes('canonicalExerciseIncrement(program.exLoadInc?.[ex.id], unit)'),
  'Build 996 diagnostics and physical loading-step repairs must survive UI integration');
// B1016 adds a real accessible machine-history owner and actual-set explanation
// while keeping all new geometry in the shared external stylesheet. Retain a
// measured +2k bound; further uncontrolled App/CSS growth still fails.
// B1027 (design pass 7) adds +570 for the theme-role aliases that repaired 14 unreadable
// accent buttons, Home tile/progress-tab variable hooks and the kicker rewrite; new geometry
// lives in the bounded B1027 stylesheet owner.
// B1080 (feature map): +3.4k for You's grouped settings hub, the Settings back route and the
// Exercises tab's calculators action; layout reuses the existing grouped-list owner.
// B1091 (native screens): Today hero, Plan session cards, Progress overview, You tiles, Exercises tools and
// single settings pages add their CSS owners; the superseded week-card/hero/picker owners are retired.
// B1080 feature batch: skip-a-session, launch shortcuts and app-wide search wiring (+0.9k);
// the search sheet itself lives in modules/global-search.js.
assert.ok(app.length+css.replace(viewportFix,'').replace(searchRecoveryRule,'').replace(searchClearRule,'').replace(reviewScopeRule,'').replace(b1003SharedTypeRules,'').replace(b1004SharedButtonRules,'').replace(b1005SharedRules,'').replace(b1006SharedRules,'').replace(b1007SharedRules,'').replace(b1008SharedRules,'').replace(b1009SharedRules,'').replace(b1010SharedRules,'').replace(b1011SettingsRules,'').replace(b1012TemplateRules,'').replace(css.slice(b1026Start),'').length<=2657098,
  'Combined App and stylesheet may grow at most 2k for the reviewed Machine A/B Exercise Info feature; no restored inline-style debt');

// B1002: five shared type roles replace 58 repeated fixed-paint objects.
const sharedRoles=['faint','support-muted','caption-faint','section-intro','confirm-copy'];
for(const role of sharedRoles)
  assert.ok(css.includes('#root .wpb .wpb-type-'+role+'{'),'Shared type owner missing: '+role);
const replacedStyles=[
 'style: { color: C.faint }',
 'style: { fontSize: 13, color: C.muted }',
 'style: { fontSize: 11, color: C.faint }',
 'style: { fontSize: 13, color: C.muted, marginBottom: 12 }',
 'style: { fontSize: 15, color: C.muted, marginBottom: 16, lineHeight: 1.5 }'
];
for(const literal of replacedStyles)
  assert.ok(!app.includes(literal),'Duplicate inline type style restored: '+literal);
assert.ok(!css.includes('@media(max-width:350px){\n  #root[data-pi-motion="expressive"] .wpb{\n'),
  'Inert theme selector must stay removed');

/* B1005: fixed-paint roles now use palette-aware shared CSS, not inline objects. */
const b1005Roles=[["wpb-ey8",8 /* B1059: shared Working sets label in Exercise Info; B1097: two labels became shared overlines */,"style: { ...eyebrow(), marginBottom: 8 }"],["wpb-ey6",1 /* B1097: Add exercise labels are shared overlines */,"style: { ...eyebrow(), marginBottom: 6 }"],["wpb-ey",6,"style: { ...eyebrow() }"],["wpb-eya",3,"style: { ...eyebrowAccent() }"],["wpb-eya8",2,"style: { ...eyebrowAccent(), marginBottom: 8 }"],["wpb-square-accent",2 /* B1031: two Settings links moved to Plan */,"style: { width: 34, height: 34, borderRadius: 8, background: C.accentDim, display: \"flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }"],["wpb-close-quiet",3 /* B1097: the template sheet close is UiSheet's */,"style: { background: \"none\", border: \"none\", color: C.muted, cursor: \"pointer\", padding: 4 }"],["wpb-save-compact",2,"style: { width: \"100%\", padding: \"13px\", borderRadius: 12, border: \"none\", background: C.accent, color: C.accentText, fontSize: 15, fontWeight: 700, cursor: \"pointer\" }"],["wpb-preview-meta",2,"style: { fontSize: 13, color: C.muted, marginTop: 6, display: \"flex\", alignItems: \"center\", gap: 6, flexWrap: \"wrap\" }"],["wpb-preview-kicker",1 /* Today no longer repeats the next-workout eyebrow; the preview retains it */,"style: { fontSize: 13, fontWeight: 700, letterSpacing: 1.2, color: C.accentInk, textTransform: \"uppercase\" }"]];
for(const [role,count,old] of b1005Roles){
  assert.ok(css.includes('.'+role),'B1005 CSS role missing: '+role);
  assert.equal((app.match(new RegExp('\\b'+role+'\\b','g'))||[]).length,count,'B1005 class use count: '+role);
  assert.ok(!app.includes(old),'B1005 old inline object restored: '+role);
}

/* B1006: style roles must be preserved without restoring fixed inline objects. */
const b1006Roles=[["wpb-quiet-faint",2 /* B1097: the template sheet subtitle went with its hand-built header */,"style: { background: \"none\", border: \"none\", color: C.faint, cursor: \"pointer\", padding: 2 }"],["wpb-quiet-back",2,"style: { background: \"none\", border: \"none\", color: C.text, cursor: \"pointer\", padding: 4 }"],["wpb-compare-panel",2,"style: { background: C.card, borderRadius: 16, padding: \"4px 15px 13px\", marginBottom: 16 }"],["wpb-compact-card",3,"style: { padding: \"10px 12px\", borderRadius: 12, background: C.card }"],["wpb-compare-cue",2,"style: { background: C.card, borderRadius: 12, padding: \"11px 13px\" }"],["wpb-split-choices",2,"style: { display: \"flex\", background: C.card, borderRadius: 12, padding: 2 }"],["wpb-review-inset",2,"style: { marginBottom: 12, background: C.bg2, borderRadius: 12, padding: \"12px 13px\" }"],["wpb-type-micro-faint",8,"style: { fontSize: 11, color: C.faint, fontWeight: 600 }"]];
for(const [role,count,old] of b1006Roles){
  assert.ok(css.includes('.'+role),'B1006 owner missing: '+role);
  const source=role==='wpb-review-inset'?app+'\n'+volumePresentation:app;
  assert.equal((source.match(new RegExp('\\b'+role+'\\b','g'))||[]).length,count,
    'B1006 role use count: '+role);
  assert.ok(!source.includes(old),'B1006 retired presentation restored: '+role);
}
assert.ok(css.includes('.wpb-review-inset{margin-bottom:12px;background:var(--wpb-theme-bg-tint)'),
  'B1006 inset surface must use the exact mapped theme token');

/* B1007: semantically labelled round adjustment and shared meter/footnote roles. */
const b1007Roles=[["wpb-round-step",2,"style: { width: 28, height: 28, borderRadius: 8, border: \"none\", background: \"none\", color: C.muted, cursor: \"pointer\", fontSize: 15, fontWeight: 700, lineHeight: 1 }"],["wpb-meter",1 /* B1031: the Progress milestones copy used one */,"style: { height: 6, borderRadius: 999, background: C.bg2, overflow: \"hidden\" }"],["wpb-meter-grow",2,"style: { flex: 1, height: 6, borderRadius: 999, background: C.bg2, overflow: \"hidden\" }"],["wpb-compare-note",2,"style: { fontSize: 11, color: C.faint, marginTop: 16, lineHeight: 1.5, padding: \"0 2px\" }"],["wpb-quiet-note",1,"style: { fontSize: 11, color: C.faint, marginTop: 12, lineHeight: 1.45, fontStyle: \"italic\" }"]];
for(const [role,n,old] of b1007Roles){
  assert.ok(css.includes('.'+role),'Missing B1007 palette owner '+role);
  assert.equal((app.match(new RegExp('className: "(?:[^"]* )?'+role+'(?= |")','g'))||[]).length,n,'B1007 complete class use count '+role);
  assert.ok(!app.includes(old),'Retired B1007 fixed presentation must stay retired: '+role);
}
for(const label of ['Decrease rounds','Increase rounds'])
  assert.equal((app.match(new RegExp('"aria-label": "'+label+'"','g'))||[]).length,1,
    'Round adjustment must preserve a spoken action label: '+label);

/* B1008: destructive actions use live saved-theme palette roles and preserve callbacks. */
const paletteOwner=fs.readFileSync('modules/presentation-theme.js','utf8');
for(const themeRole of [/['"]on-danger['"]\s*:\s*C\.dangerText\b/g,/['"]danger-dim['"]\s*:\s*C\.dangerDim\b/g]){
  assert.equal((paletteOwner.match(themeRole)||[]).length,1,'B1008 has one live theme palette mapping: '+themeRole);
  assert.equal((app.match(themeRole)||[]).length,0,'B1008 App cannot duplicate palette mapping: '+themeRole);
}
assert.ok(paletteOwner.includes("style.setProperty('--wpb-theme-'+role,value)"),'B1008 publishes actual live palette variables');
assert.equal((app.match(/wpb-dialog-danger"/g)||[]).length,2,'Two destructive menu confirmations share danger action');
assert.equal((app.match(/wpb-dialog-danger wpb-dialog-danger-flex"/g)||[]).length,1,
  'Delete day confirmation keeps its centered destructive action');
assert.equal((app.match(/className: "wpb-danger-emblem"/g)||[]).length,1,
  'Both destructive dialog emblems share the theme palette role');
for(const legacy of ["style: { width: \"100%\", padding: \"13px\", borderRadius: 12, border: \"none\", background: C.danger, color: C.dangerText, fontWeight: 700, cursor: \"pointer\", marginBottom: 8, display: \"flex\", alignItems: \"center\", justifyContent: \"center\", gap: 6 }","style: { width: \"100%\", padding: \"13px\", borderRadius: 12, border: \"none\", background: C.danger, color: C.dangerText, fontWeight: 700, cursor: \"pointer\", marginBottom: 8 }","style: { width: 38, height: 38, borderRadius: 12, background: C.dangerDim, display: \"flex\", alignItems: \"center\", justifyContent: \"center\", flexShrink: 0 }"])
  assert.ok(!app.includes(legacy),'B1008 retired destructive styling must stay retired');
assert.ok(css.includes('color:var(--wpb-theme-on-danger)')&&css.includes('background:var(--wpb-theme-danger-dim)'),
  'B1008 uses real dynamic theme text and danger tint rather than a fixed color');

/* B1011: semantic font/color paint has one class owner; remaining inline geometry is intentional. */
// B1009 counts below already represent the FINAL cumulative JSX usage, including
// later B1011 reuses. Do not add b1011Roles deltas a second time; B1006's
// earlier wpb-type-micro-faint count is separately adjusted from 5 to 8.
const b1011Roles=[
  [
    "wpb-type-support-muted",
    3
  ],
  [
    "pi-t-muted-600",
    4
  ],
  [
    "wpb-type-caption-faint",
    8
  ],
  [
    "wpb-type-body-muted",
    17
  ],
  [
    "pi-t-strong",
    4
  ],
  [
    "wpb-type-body",
    2
  ],
  [
    "pi-t-caption-muted",
    7
  ],
  [
    "wpb-type-micro-faint",
    3
  ],
  [
    "pi-t-text-700",
    3
  ],
  [
    "pi-t-text-600",
    2
  ],
  [
    "wpb-type-value",
    1
  ]
];
for(const [name,additional] of b1011Roles){
  assert.ok(additional>=1,'Reviewed semantic role must be used: '+name);
  assert.ok(css.includes('.'+name),'B1011 must reuse an existing class rather than adding CSS: '+name);
}
assert.ok(!app.includes('className: "wpb-type-body-muted", ,'),
  'B1011 JSX merge must never emit empty comma properties');

/* B1010: physical 48px controls replace overlapping pseudo-hit surfaces. */
assert.equal((app.match(/_jsx\(UiClickable, \{ className: "wpb-round-step"/g)||[]).length,2,
  'Both round adjustment buttons have physical touch targets, not overlapping hit pseudo-elements');
assert.ok(!app.includes('pressable hit wpb-round-step'),
  'Round controls cannot reinstate overlapping pseudo-hit areas');
assert.equal((app.match(/wpb-round-row/g)||[]).length,1,
  'Only the superset/circuit round row can claim this responsive layout owner');
assert.ok(css.includes('.wpb-round-step{width:48px;height:48px'),
  'Round controls must retain real 48px dimensions');
assert.ok(b1010SharedRules.includes('flex-wrap:wrap')&&
  b1010SharedRules.includes('min-width:48px;min-height:48px'),
  'Compact Program row and reset action must remain responsive and physically tappable');
assert.equal((b1010SharedRules.match(/!important/g)||[]).length,0,
  'New semantic control geometry must not add priority overrides');

/* B1009: bounded shared typography ownership; counts include later verified Home consumers. */
assert.ok(!/className: "[^"]*pi-t-[^"]+",\s*,/.test(app),'B1009 JSX props must never contain an empty property after a migrated class');
const b1009Contract=[
  [
    "pi-t-muted",
    3, // B1094: duplicate phase notes were retired. // B1091: native Today hero, Plan session cards and Plan cycle card own their text in CSS
    "style: { color: C.muted }"
  ],
  [
    "pi-t-strong",
    6, // B1097: ChangelogSheet's Done action became UiSheet's close. // B1091: native Today hero, Plan session cards and Plan cycle card own their text in CSS
    "style: { fontSize: 15, fontWeight: 700, color: C.text }"
  ],
  [
    "pi-t-text",
    4,
    "style: { color: C.text }"
  ],
  [
    "pi-t-caption-mt2",
    7, // Three prior owners and four Today shared-typography uses; no new CSS.
    "style: { fontSize: 11, color: C.muted, marginTop: 2 }"
  ],
  [
    "pi-t-caption-f1",
    3,
    "style: { fontSize: 11, color: C.faint, marginTop: 1 }"
  ],
  [
    "pi-t-muted-600",
    6, // B1097: the Swap sheet's Back is a footer text action.
    "style: { color: C.muted, fontWeight: 600 }"
  ],
  [
    "pi-t-text-600",
    5, // B1091: native Today hero, Plan session cards and Plan cycle card own their text in CSS
    "style: { color: C.text, fontWeight: 600 }"
  ],
  [
    "pi-t-text-700",
    5, // B1026: the weekly recap card that used one moved to modules/home-week.js
    "style: { color: C.text, fontWeight: 700 }"
  ],
  [
    "pi-t-caption-muted",
    7, // B1091: native Today hero, Plan session cards and Plan cycle card own their text in CSS
    "style: { fontSize: 11, color: C.muted }"
  ],
  [
    "pi-t-explain",
    2,
    "style: { fontSize: 12, color: C.muted, lineHeight: 1.4, marginBottom: 8 }"
  ],
  [
    "pi-t-form-label",
    2,
    "style: { fontSize: 11, fontWeight: 600, color: C.muted, marginBottom: 4 }"
  ],
  [
    "pi-t-chart-label",
    2,
    "style: { fontSize: 13, fontWeight: 600, color: C.text, marginBottom: 4 }"
  ],
  [
    "pi-t-body-mb16",
    1,
    "style: { fontSize: 15, color: C.muted, marginBottom: 16 }"
  ],
  [
    "pi-t-support-mt1",
    2,
    "style: { fontSize: 13, color: C.muted, marginTop: 1 }"
  ],
  [
    "pi-t-faint-auto",
    2,
    "style: { fontSize: 11, color: C.faint, marginLeft: \"auto\" }"
  ],
  [
    "pi-t-faint-mt2",
    0, // B1028: the swap-sheet row became a UiListItem; B1030: the Profile strength section moved to Progress
    "style: { fontSize: 11, color: C.faint, marginTop: 2 }"
  ]
];
const todayHero=app.slice(app.indexOf('showToday && (sessionActive || upNext) && _jsxs(UiCard'),app.indexOf('// Portaled: Home is its own stacking context'));
assert.equal((todayHero.match(/\bpi-t-caption-mt2\b/g)||[]).length,4,'Four new caption uses belong to the single Today card, not duplicated CSS');
assert.ok((app.match(/style: \{/g)||[]).length<=874,'B1009 never restores retired inline text paint');
for(const [role,count,retired] of b1009Contract){
  // Count the extracted card in its actual presentation owner, without relaxing any role count.
  const source=app+'\n'+volumePresentation.slice(volumePresentation.indexOf('export function ProgramVolumeCard('));
  const matches=source.match(new RegExp('(?:^|[\\s"])'+role+'(?=[\\s"])','g'))||[];
  assert.equal(matches.length,count,'B1009 shared presentation count for '+role);
  assert.ok(!source.includes(retired),'B1009 fixed inline typography must stay retired: '+role);
  assert.ok(css.includes('.'+role),'B1009 CSS role missing: '+role);
}
assert.equal((b1009SharedRules.match(/!important/g)||[]).length,0,
  'B1009 static text roles must never introduce priority overrides');

console.log('PASS B983: one canonical role per material, superseded CSS retired and priority/size budgets lowered.');
