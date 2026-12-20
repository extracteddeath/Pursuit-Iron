import assert from 'node:assert/strict';
import fs from 'node:fs';

// Cohesion 09: legacy debt ceilings, never aspirational UI standards.
// Decrease alongside a verified cleanup; never raise to permit a cosmetic override.
const css = fs.readFileSync('app.css', 'utf8');
const app = fs.readFileSync('modules/App.js', 'utf8');
const originalPlan=fs.readFileSync('modules/original-plan-view.js','utf8');
const originalLibrary=fs.readFileSync('modules/original-library-surfaces.js','utf8');
const originalProgress=fs.readFileSync('modules/original-progress-surfaces.js','utf8');
const originalYou=fs.readFileSync('modules/original-you-settings.js','utf8');
const originalFrame=fs.readFileSync('modules/original-app-frame.js','utf8');
const originalNavigation=fs.readFileSync('modules/training-tab-bar.js','utf8');
const programReview = fs.readFileSync('modules/program-review-surfaces.js', 'utf8');
const programSchedule = fs.readFileSync('modules/program-schedule-sheet.js', 'utf8');
const programSettings = fs.readFileSync('modules/program-settings-sheet.js', 'utf8');
const manualTargets = fs.readFileSync('modules/program-manual-targets.js', 'utf8');
const backupPanel = fs.readFileSync('modules/backup-restore-panel.js', 'utf8');
const primitives = fs.readFileSync('modules/ui-primitives.js', 'utf8');
const sessionChoice = fs.readFileSync('modules/session-choice-dialog.js', 'utf8');
const releaseNotes = fs.readFileSync('modules/release-notes.js', 'utf8');
const disclosures = fs.readFileSync('modules/ui-disclosure.js', 'utf8');
const programReference = fs.readFileSync('modules/program-reference-surfaces.js', 'utf8');
const programVolume = fs.readFileSync('modules/program-volume-surfaces.js', 'utf8');
const loadWave = fs.readFileSync('modules/program-load-wave.js', 'utf8');
const programShare = fs.readFileSync('modules/program-share-sheet.js', 'utf8');
const exerciseOptions = fs.readFileSync('modules/program-exercise-options.js', 'utf8');
const sheetFocus = fs.readFileSync('modules/program-sheet-focus.js', 'utf8');
const exerciseNotes = fs.readFileSync('modules/exercise-notes.js', 'utf8');
const trainingMaxes = fs.readFileSync('modules/program-training-maxes.js', 'utf8');
const contextMenus = fs.readFileSync('modules/ui-menu.js', 'utf8');
const historyEditor = fs.readFileSync('modules/history-editor.js', 'utf8');
const loadingCalculator = fs.readFileSync('modules/loading-calculator.js','utf8');
const gymLoadFields = fs.readFileSync('modules/gym-load-fields.js','utf8');
const autoCoachSurfaces = fs.readFileSync('modules/auto-coach-surfaces.js','utf8');
const presentationSource = autoCoachSurfaces + '\n' + loadingCalculator + '\n' + gymLoadFields + '\n' + disclosures + '\n' + programReference + '\n' + releaseNotes + '\n' + primitives + '\n' + [app,originalPlan,originalFrame,originalNavigation,originalLibrary,originalProgress,originalYou].join('\n') + '\n' + programReview + '\n' + programSchedule + '\n' + programSettings + '\n' + backupPanel + '\n' + programVolume + '\n' + loadWave + '\n' + programShare + '\n' + exerciseOptions + '\n' + exerciseNotes + '\n' + trainingMaxes + '\n' + contextMenus + '\n' + historyEditor + '\n' + manualTargets;
const MAX_IMPORTANT = 2027; // Design audit: measured CSS priority limit after shared Workout set-option focus.
const MAX_APP_IMPORTANT = 1001; // Design audit: retire duplicate Settings jump geometry/paint; measured runtime ceiling.
const MAX_REPEAT_IMPORTANT = 0; // M387: remove a competing menu border owner.
const MAX_INLINE_STYLE_OBJECTS = 1406; // B965: retire 49 additional literal presentation objects; never increase.

// M367: Settings is a named, keyboard-focusable dialog with explicit labels and state.
for(const role of ['backdrop','panel','intro','field-label','field','description','footer','cancel','save'])
  assert.ok(css.includes('.wpb-program-settings-'+role+'{'), 'Settings view lost semantic CSS owner '+role);
assert.ok(css.includes('.wpb-ui-sheet-title{') &&
    programSettings.includes('wpb-ui-sheet-title wpb-program-settings-title'),
    'Settings title must use the shared sheet typography instead of a forked style owner');
for(const token of ['role: "dialog"','"aria-modal": true','"aria-labelledby": "program-settings-title"','htmlFor: "program-settings-folder"','htmlFor: "program-settings-description"','selected: !!cfgDraft?.noSupersets','selected: !!cfgDraft?.noBodyweight','disabled: !canApply'])
  assert.ok(programSettings.includes(token), 'Settings dialog accessibility/transaction contract lost: '+token);
assert.ok(!programSettings.includes('style: iconBtn()') && !programSettings.includes('"wpb-backdrop", style:'), 'Static Settings shell styles must remain in CSS');

assert.equal((primitives.match(/export const UiSheetClose = forwardRef\(function UiSheetClose\(/g) || []).length, 1,
    'All Program sheets must share one accessible dismiss element');
assert.ok(primitives.includes('export const UiIconAction = forwardRef(function UiIconAction(') &&
    primitives.includes('return _jsx(UiAction, { variant, "aria-label": label, "data-icon-only": true, ...props, ref })') &&
    primitives.includes('if (variant) return _jsx(UiIconAction, { variant, ...props, ref,') &&
    primitives.includes('"data-icon-only": true') &&
    primitives.includes('className: `hit wpb-sheet-close') &&
    primitives.includes('"aria-label": label'),
    'Tonal close buttons must preserve the existing UiAction semantics and icon-only geometry');
for(const [name, source, handler] of [
    ['Exercise options', exerciseOptions, 'onClick: close'],
    ['Training maxes', trainingMaxes, 'onClick: onClose']
]) {
    assert.ok(source.includes('_jsx(UiSheetClose, { variant: \'tonal\'') &&
        source.includes(handler),
        name + ' uses the shared tonal sheet close without changing its callback');
}
assert.ok(trainingMaxes.includes("'data-wpb-system-back': !conversion || undefined"),
    'Training-max Back owner still sees its original close action');
assert.ok(!css.includes('.wpb-exercise-options-heading .wpb-sheet-close{') &&
    !css.includes('.wpb-training-max-heading .wpb-sheet-close{'),
    'Tonal sheet close sizing is owned by UiAction, not screen-specific flex overrides');
for (const [name, source] of [['schedule', programSchedule], ['settings', programSettings], ['share', programShare]]) {
    assert.ok((source.includes('_jsx(UiSheetClose,') || (source.includes('_jsx(UiSheet, {') && source.includes("closeClassName: 'wpb-program-" + name + "-close'"))) && source.includes('wpb-program-' + name + '-close'),
        'Program ' + name + ' must share the native close action and preserve the feature focus locator');
}
assert.ok(css.includes('.wpb-ui-sheet-close,#root .wpb-workout .wpb-b973-set-close{display:grid;place-items:center;flex:0 0 48px;width:48px;height:48px;min-width:48px;min-height:48px;') &&
    css.includes('.wpb-ui-sheet-heading{display:flex;flex-shrink:0;') &&
    !['schedule','settings','share'].some(name => css.includes('.wpb-program-' + name + '-close{')) &&
    !css.includes('.wpb-program-settings-heading{') && !css.includes('.wpb-program-share-heading{'),
    'Program sheet chrome cannot be re-forked into screen-specific size owners');


// Icon actions in Workout and Rest share one measured 48px CSS geometry owner.
const iconActions = css.split('#root .wpb-workout :is(.wpb-workout-tools .wpb-workout-tool),#root .wpb-workout :is(.wpb-rest-actions>.wpb-rest-action){')[1]?.split('}')[0] || '';
for (const size of ['display:inline-flex','align-items:center','justify-content:center',
    'flex:0 0 48px','width:48px','min-width:48px','height:48px','min-height:48px','padding:0'])
    assert.ok(iconActions.includes(size), 'Shared Workout/Rest icon geometry lost: '+size);
for (const selector of ['#root .wpb-workout .wpb-workout-tools .wpb-workout-tool{',
    '#root .wpb-workout .wpb-rest-actions>.wpb-rest-action{']) {
    const paint = css.split(selector)[1]?.split('}')[0] || '';
    assert.ok(paint && !/(?:box-sizing|display|align-items|justify-content|flex|width|height|min-width|min-height|padding)\s*:/.test(paint),
        'Workout/Rest-specific style must not re-own common icon geometry: '+selector);
}

// Workout controls share a theme-aware keyboard ring, one selector per control (B1034:
// no rightmost :is() list, so the rule stays indexed by class).
const focusGroup = css.split('#root .wpb-workout .wpb-exercise-head-actions>button:focus-visible,')[1]?.split('}')[0] || '';
for (const selector of ['.wpb-workout-pinned-note:focus-visible,','.wpb-workout-exercise-link:focus-visible,','.wpb-b973-set-close:focus-visible,',
    '.wpb-b973-coach-collapsed:focus-visible,','.wpb-b973-coach-toggle:focus-visible,',
    '.wpb-rest-actions>.wpb-rest-action:focus-visible{'])
    assert.ok(focusGroup.includes(selector), 'Workout focus group missing: '+selector);
assert.ok(focusGroup.includes('outline:2px solid var(--wpb-theme-accent-ink);outline-offset:2px;'),
    'Shared Workout keyboard ring must remain visible and theme-aware');
for(const selector of ['.wpb-workout-pinned-note:focus-visible{',
    '.wpb-workout-exercise-link:focus-visible{'])
    assert.ok(!css.includes('#root .wpb-workout '+selector),
        'No standalone Workout focus geometry: '+selector);

// Workout note editor is the one input owner; avoid a second inline logger note.
assert.ok(!app.includes('placeholder: "Add a note\\u2026"') &&
  app.includes('className: "wpb-session-notes-previous"') &&
  app.includes('onChange: text => editNote(exIdx, text)') &&
  css.includes('.wpb-session-notes-previous{'),
  'Session note action, repeat option and previous exercise note retain one owner');

const infoTouch=css.split('#root .wpb .wpb-exinfo-close,\n#root .wpb .wpb-exinfo-rest-step,\n#root .wpb .wpb-exinfo-rest-auto,\n#root .wpb .wpb-exinfo-weight-choice{')[1]?.split('}')[0]||'';
for(const p of ['box-sizing:border-box','min-width:48px','min-height:48px','cursor:pointer'])
  assert.ok(infoTouch.includes(p),'Shared Info touch-size owner: '+p);
assert.ok(app.includes('className: "wpb-workout-average-action"') &&
    app.includes('onClick: () => levelSetsToAvg(ei)') &&
    css.includes('.wpb-workout-average-action:focus-visible,'),
    'Average load remains deliberate and keyboard accessible');
// Silent set feedback: live-autoregulation metadata survives in the engine, but
// an always-visible recommendation above every pending set is not a UI action.
assert.ok(!app.includes('data-load-advice') && !app.includes('const acceptLowerLoad =') &&
    !css.includes('wpb-load-advice'), 'Per-set coaching banner and dead styles must stay retired');
assert.ok(app.includes('data-set-options-trigger') && app.includes('"aria-label": "weight"'),
    'Weight and set editing remain directly available without a coaching prompt');

// Workout Info text has one scope-owned token for each truly shared role.
for(const names of [
  ['metric-value','record-value'],['why-copy','cue-copy'],
  ['metric-label','rest-caption'],['secondary-copy','tempo-copy','demo-copy','set-helper']
]) {
 const rules=[',',',\n'].map(sep=>names.map(name=>'#root .wpb .wpb-exinfo-'+name).join(sep)+'{');
 assert.ok(rules.some(rule=>css.includes(rule)),'Workout Info typography owner must stay shared: '+names.join(','));
}
assert.ok(app.includes('className: "wpb-b973-coach-label", children: "Coach"') &&
    !app.includes('style: { ...eyebrowAccent() }, children: "Coach"'),
    'Workout Coach heading cannot regain a duplicate inline style object');
// Workout Leave and header actions share one 48px control geometry owner.
const headerButtonGeometry=css.split('#root .wpb-workout .wpb-workout-close,#root .wpb-workout .wpb-workout-header-action{')[1]?.split('}')[0]||'';
for(const token of ['box-sizing:border-box','width:48px','height:48px',
    'background:transparent','color:var(--wpb-theme-text)','cursor:pointer'])
    assert.ok(headerButtonGeometry.includes(token),'Header shared CSS lost '+token);
for(const selector of ['.wpb-workout-close{','.wpb-workout-header-action{']){
    const feature=css.split('\n#root .wpb-workout '+selector)[1]?.split('}')[0]||'';
    assert.ok(feature&&!feature.includes('width:48px')&&!feature.includes('height:48px')&&!feature.includes('background:transparent'),
      'Workout header feature rules must not own shared geometry: '+selector);
}

// A later 48px Expressive owner replaces the old 44px toolbar and Rest minima.
assert.ok(!css.includes('margin-top:7px!important;\n  margin-bottom:7px!important;') &&
    !css.includes('min-width:44px;\n  transition:background-color 165ms') &&
    css.includes('margin:8px 0 7px!important;') &&
    css.includes('min-width:48px!important;\n  min-height:48px!important;'),
    'Old Expressive Workout sizes/margins must stay retired');
const restPaint=css.split('#root[data-pi-motion="expressive"] .wpb-workout .wpb-rest-actions>button{')[1]?.split('}')[0]||'';
assert.ok(restPaint.includes('border:1px solid var(--pi-r11-edge)!important;') &&
    !restPaint.includes('min-width:48px!important;') &&
    !restPaint.includes('min-height:48px!important;'),
    'Expressive Rest keeps paint but inherits its 48px sizing from the shared owner');

// Workout set entry keeps a shared 2px keyboard focus ring without changing
// the specificity of the weight field or the set-index button.
const setEntryFocus=css.split('#root .wpb-workout .wpb-set-controls .wpb-num-input:focus-visible,')[1]?.split('}')[0]||'';
assert.ok(setEntryFocus.includes('.wpb-set-index:focus-visible{') &&
    setEntryFocus.includes('outline:2px solid var(--pi-m3e-primary)!important;outline-offset:1px!important;') &&
    css.split('#root .wpb-workout .wpb-set-index:focus-visible{').length===2,
    'Workout set focus rings must have one shared rule');
const coachChrome=css.split('#root .wpb-workout .wpb-b973-coach-collapsed,#root .wpb-workout .wpb-b973-coach-toggle{')[1]?.split('}')[0]||'';
for(const prop of ['display:flex','align-items:center','width:100%','min-height:48px','text-align:left','cursor:pointer'])
    assert.ok(coachChrome.includes(prop),'Coach shared control chrome lost '+prop);
for(const name of ['collapsed','toggle']){
 const feature=css.split('\n#root .wpb-workout .wpb-b973-coach-'+name+'{')[1]?.split('}')[0]||'';
 assert.ok(feature&&!feature.includes('min-height:48px')&&!feature.includes('display:flex'),
   'Coach feature-specific paint must not duplicate shared control layout: '+name);
}

// Sheet and dialog buttons share semantics but not inappropriate sheet chrome.
assert.ok(primitives.includes('chrome = "sheet", iconSize = 18') &&
    primitives.includes('size: iconSize') &&
    primitives.includes('chrome === "dialog"') &&
    sessionChoice.includes('_jsx(UiSheetClose, { chrome: "dialog", iconSize: 20') &&
    sessionChoice.includes('const closeName = typeof title === "string" ? "Close " + title : "Close dialog";') &&
    sessionChoice.includes('"aria-label": closeName') &&
    !sessionChoice.includes("import { X }") &&
    programReview.includes('_jsx(UiSheetClose, { chrome: "dialog"') &&
    programReview.includes('"aria-label": "Close change review"') &&
    programReview.includes('className: "wpb-save-review-close"'),
    'Native dialog controls must share the close component and preserve labels and glyph sizes');
for(const [name,source,role] of [
    ['Save Review',programReview,'wpb-save-review-heading'],
    ['Exercise Options',exerciseOptions,'wpb-exercise-options-heading'],
    ['Training Maxes',trainingMaxes,'wpb-training-max-heading']
]) assert.ok(source.includes('wpb-ui-sheet-heading '+role),
    name+' must reuse the shared sheet header structure');
assert.ok(css.includes('padding:var(--pi-ui-sheet-heading-padding,10px 18px 4px)') &&
    css.includes('.wpb-save-review-heading{--pi-ui-sheet-heading-gap:var(--pi-space-3);--pi-ui-sheet-heading-padding:0;--pi-ui-sheet-title-size:1.1875rem}') &&
    css.includes('.wpb-training-max-heading{--pi-ui-sheet-heading-gap:var(--pi-space-3);--pi-ui-sheet-heading-padding:12px 18px;border-bottom:') &&
    css.includes('.wpb-exercise-options-heading{--pi-ui-sheet-heading-gap:10px;--pi-ui-sheet-heading-padding:10px max(16px,env(safe-area-inset-left)) 8px}'),
    'Shared header must retain zero review inset, Training Maxes divider and Exercise Options safe-area inset');
for(const [selector,role] of [
  ['#root .wpb .wpb-save-review-close{','Program review'],
  ['#root .wpb-workout .wpb-b973-set-close{','Workout set editor']
]) {
  // The Workout class also appears in the earlier shared geometry selector.
  // Inspect the final feature-specific rule, not that deliberate shared owner.
  const paint=css.slice(css.lastIndexOf(selector)+selector.length).split('}')[0]||'';
  assert.ok(paint&&!['display:','place-items:','flex:','width:','height:','min-width:','min-height:','color:'].some(prop=>paint.includes(prop)),
    role+' close must not re-own shared icon geometry');
}

// Program sheet bodies share one scroller; each keeps its distinct inset and
// optional flex sizing so focus, visual viewport and short-landscape stay safe.
const programScroll=css.split('#root .wpb .wpb-ui-sheet-scroll{')[1]?.split('}')[0]||'';
for(const item of ['min-height:0','overflow-y:auto','overscroll-behavior:contain'])
  assert.ok(programScroll.includes(item),'Shared Program sheet scroll owner missing '+item);
for(const [name,source,cls] of [
  ['Save Review',programReview,'wpb-save-review-scroll'],
  ['Program Settings',programSettings,'wpb-program-settings-body'],
  ['Share',programShare,'wpb-program-share-body'],
  ['Training Maxes',trainingMaxes,'wpb-training-max-body'],
  ['Exercise Options',exerciseOptions,'wpb-exercise-options-body']
]) assert.ok(source.includes(cls+' wpb-ui-sheet-scroll') || source.includes("bodyClassName: '"+cls+"'"),
   name+' must consume one shared scroll-body owner');
for(const role of ['wpb-program-reference-body','wpb-progression-choice-body'])
  assert.ok(programReference.includes(role+' wpb-ui-sheet-scroll'),
    'Reference and progression bodies share the same scroll owner: '+role);
for(const cls of ['wpb-save-review-scroll','wpb-program-settings-body',
    'wpb-program-share-body','wpb-training-max-body','wpb-exercise-options-body',
    'wpb-program-reference-body','wpb-progression-choice-body']){
  const feature=css.split('#root .wpb .'+cls+'{')[1]?.split('}')[0]||'';
  assert.ok(feature&&!['overflow-y:','overscroll-behavior:','min-height:'].some(p=>feature.includes(p)),
    'Program feature body must not fork scroll ownership: '+cls);
}
assert.ok(programSchedule.includes('wpb-ui-sheet-heading wpb-program-schedule-heading') &&
    css.includes('.wpb-program-schedule-heading{--pi-ui-sheet-heading-padding:0;margin-bottom:var(--pi-space-1)}') &&
    !css.includes('.wpb-program-schedule-heading{display:flex;'),
    'Weekly Schedule uses the shared header while preserving its compact zero inset');


/* Design-spec passes 24–26: existing Program primitives own header,
   scroll and review-action geometry; features retain only their distinct paint. */
assert.ok(programReference.includes("wpb-ui-sheet-heading wpb-progression-choice-heading"),
    'Progression Methods title row reuses the native Program header primitive');
const progressionHeader=css.split('#root .wpb .wpb-progression-choice-heading{')[1]?.split('}')[0]||'';
assert.ok(progressionHeader.includes('--pi-ui-sheet-heading-gap:var(--pi-space-3)') &&
    progressionHeader.includes('--pi-ui-sheet-heading-padding:16px 18px 10px') &&
    progressionHeader.includes('align-items:flex-start') &&
    progressionHeader.includes('border-bottom:1px solid var(--wpb-theme-border-soft)'),
    'Progression Methods keeps its existing eyebrow/exercise anatomy and divider');
for(const property of ['display:','flex-shrink:','gap:','padding:'])
    assert.ok(!progressionHeader.includes(property) || progressionHeader.includes('--pi-ui-sheet-heading-'+property.split(':')[0]),
        'Progression Methods may not re-own shared header layout: '+property);
assert.ok(programScroll.includes('min-width:0'),
    'Every Program sheet scroller shares the minimum-width guard');
for(const cls of ['wpb-program-settings-body','wpb-program-share-body',
    'wpb-program-reference-body','wpb-progression-choice-body','wpb-exercise-options-body']){
    const body=css.split('#root .wpb .'+cls+'{')[1]?.split('}')[0]||'';
    assert.ok(body&&!body.includes('min-width:0'),
        'Sheet body must inherit the common min-width guard: '+cls);
}
// B1027: footer layout remains local; sizing, state, typography and paint
// now belong to shared UiAction variants instead of a second footer-specific
// button system. Preserve both callbacks and the real 48/52px touch contract.
const saveActionGeometry=css.split('#root .wpb .wpb-save-review-confirm,#root .wpb .wpb-save-review-cancel{')[1]?.split('}')[0]||'';
assert.ok(saveActionGeometry.includes('width:100%'),
    'Review actions retain full-width footer composition');
for(const token of ['min-height:','font-size:','line-height:','padding:','border-radius:','cursor:'])
    assert.ok(!saveActionGeometry.includes(token),
        'Shared action owner must supply footer geometry instead of feature CSS: '+token);
const sharedTonal=css.split('#root .wpb .wpb-ui-action[data-action="tonal"]{')[1]?.split('}')[0]||'';
const sharedPrimary=css.split('#root[data-pi-motion="expressive"] .wpb .wpb-ui-action.wpb-ui-action[data-action="primary"]{')[1]?.split('}')[0]||'';
assert.ok(sharedTonal.includes('min-height:var(--pi-control-min)') &&
    sharedPrimary.includes('min-height:var(--pi-primary-min,52px)'),
    'Save review and Keep editing use shared 52px primary and 48px tonal control sizing');
assert.ok(programReview.includes('_jsx(UiAction, { variant: "primary", disabled: !changes.length || !!conflicts.length') &&
    programReview.includes('_jsx(UiAction, { variant: "tonal", onClick: onClose') &&
    programReview.includes('className: "wpb-save-review-confirm"') &&
    programReview.includes('className: "wpb-save-review-cancel"'),
    'Save review retains disabled/confirm semantics and Keep editing retains its close callback');
assert.ok(!css.includes('#root .wpb .wpb-save-review-confirm{') &&
    css.includes('#root .wpb .wpb-save-review-cancel{margin-top:8px}'),
    'Program feature CSS retains only needed footer spacing, not its own button paint');



/* Design passes 27–30: Program overlay, panel and focus owners stay shared. */
for(const [src,name,focus] of [
  [programReference,'wpb-progression-choice',false],
  [programReference,'wpb-program-reference',false],
  [programSettings,'wpb-program-settings',true],
  [programShare,'wpb-program-share',true],
  [trainingMaxes,'wpb-training-max',true],
  [exerciseOptions,'wpb-exercise-options',true],
  [programSchedule,'wpb-program-schedule',false]
]){
  // B1028: UiSheet (ui-sheet.js) supplies the shared backdrop/focus markers for delegating sheets.
  assert.ok(src.includes('wpb-backdrop wpb-ui-sheet-backdrop '+(focus?'wpb-ui-sheet-focus ':'')+name+'-backdrop') ||
    (focus && src.includes("className: '"+name+"-backdrop'") && src.includes('_jsx(UiSheet, {')),
    'Shared overlay marker missing: '+name);
  const local=css.split('#root .wpb .'+name+'-backdrop{')[1]?.split('}')[0]||'';
  assert.ok(local&&!local.includes('position:fixed')&&!local.includes('animation:fadeIn'),
    'Feature should only own overlay differences: '+name);
}
for(const [src,cls] of [
  [programReference,'wpb-progression-choice-panel'],
  [programReference,'wpb-program-reference-panel'],
  [programSettings,'wpb-program-settings-panel'],
  [programShare,'wpb-program-share-panel'],
  [trainingMaxes,'wpb-training-max-sheet'],
  [exerciseOptions,'wpb-exercise-options-sheet']
]) assert.ok(src.includes('wpb-ui-sheet-panel '+cls) || src.includes("panelClassName: '"+cls+"'"),'Shared panel owner missing: '+cls);
const sharedBackdrop=css.split('#root .wpb .wpb-ui-sheet-backdrop{')[1]?.split('}')[0]||'';
for(const p of ['position:fixed','inset:0','display:flex','align-items:flex-end',
  'justify-content:center','background:rgba(0,0,0,.6)','animation:fadeIn .2s both'])
  assert.ok(sharedBackdrop.includes(p),'Base overlay lost '+p);
const sharedPanel=css.split('#root .wpb .wpb-ui-sheet-panel{')[1]?.split('}')[0]||'';
for(const p of ['box-sizing:border-box','display:flex','flex-direction:column',
    'min-width:0','width:100%','overflow:hidden','color:var(--wpb-theme-text)'])
    assert.ok(sharedPanel.includes(p),'Base sheet panel lost '+p);
for(const cls of ['wpb-program-reference-panel','wpb-progression-choice-panel',
  'wpb-training-max-sheet','wpb-exercise-options-sheet']){
  const local=css.split('#root .wpb .'+cls+'{')[1]?.split('}')[0]||'';
  assert.ok(local&&!['box-sizing:','display:flex','flex-direction:','min-width:',
    'width:100%','overflow:hidden','color:'].some(p=>local.includes(p)),
    'Feature cannot duplicate shared sheet panel geometry: '+cls);
}
assert.ok(css.includes('.wpb-training-max-backdrop{align-items:center;padding:24px}') &&
  css.includes('.wpb-program-schedule-backdrop{z-index:60;justify-content:flex-start}'),
  'Centered Training Max and edge-aligned Weekly Schedule retain their variants');
assert.ok(css.includes('.wpb-ui-sheet-focus button:focus-visible,\n#root .wpb .wpb-ui-sheet-focus input:focus-visible,\n#root .wpb .wpb-ui-sheet-focus textarea:focus-visible,') &&
  css.includes('.wpb-ui-sheet-focus textarea:focus-visible{outline-color:Highlight}'),
  'Shared keyboard and high contrast focus styles must remain available');



// Design-spec passes 50–55: one shared Program panel owns corners, theme paint,
// and the entrance. Feature-specific width, inset, tint and timing remain variants.
const sheetChrome=css.split('#root .wpb .wpb-ui-sheet-panel{')[1]?.split('}')[0]||'';
for(const prop of [
    'border-radius:var(--pi-ui-sheet-radius,var(--pi-shape-card)) var(--pi-ui-sheet-radius,var(--pi-shape-card)) 0 0',
    'background:var(--pi-ui-sheet-fill,var(--wpb-theme-bg-tint))',
    'animation:sheetUp var(--pi-ui-sheet-enter-duration,.25s) var(--pi-ui-sheet-enter-ease,cubic-bezier(.2,.8,.2,1)) both'
]) assert.ok(sheetChrome.includes(prop), 'Shared Program sheet chrome missing '+prop);
for(const [owner,properties] of [
    ['#root .wpb .wpb-program-settings-panel,#root .wpb .wpb-program-share-panel{',
        ['max-width:46rem','--pi-ui-sheet-radius:24px','--pi-ui-sheet-enter-duration:.28s','--pi-ui-sheet-enter-ease:cubic-bezier(.2,.7,.3,1)']],
    ['#root .wpb .wpb-program-reference-panel{',
        ['max-width:56rem','--pi-ui-sheet-radius:24px','--pi-ui-sheet-enter-duration:.26s','--pi-ui-sheet-enter-ease:cubic-bezier(.2,.8,.3,1)']],
    ['#root .wpb .wpb-progression-choice-panel{',
        ['max-width:44rem','--pi-ui-sheet-radius:24px','--pi-ui-sheet-fill:var(--wpb-theme-bg)']],
    ['#root .wpb .wpb-training-max-sheet{',
        ['--pi-ui-sheet-max-vh:88dvh','max-width:44rem']],
    ['#root .wpb .wpb-exercise-options-sheet{',
        ['--pi-ui-sheet-max-vh:88dvh','--pi-ui-sheet-top-gap:32px']]
]){
    const local=css.split(owner)[1]?.split('}')[0]||'';
    assert.ok(local,'Sheet variant owner missing '+owner);
    for(const prop of properties) assert.ok(local.includes(prop), 'Sheet variant lost '+prop+': '+owner);
    for(const prop of ['border-radius:','background:','animation:'])
        assert.ok(!local.includes(prop), 'Sheet-specific chrome must not be forked: '+owner+' '+prop);
}
assert.ok(css.includes('#root .wpb .wpb-training-max-sheet,#root .wpb .wpb-exercise-options-sheet{border:1px solid var(--wpb-theme-border);border-bottom:0}'),
    'Exercise Options and Training Maxes share the same single open-bottom border owner');
assert.ok(css.includes('#root .wpb .wpb-training-max-sheet{border-bottom:1px solid var(--wpb-theme-border);border-radius:var(--pi-shape-card)}'),
    'Centered Training Maxes retains complete edge and corner treatment');


// Passes 56–59: explanatory sheet text uses one semantic support-copy owner.
const sheetCopy=css.split('#root .wpb .wpb-ui-sheet-copy{')[1]?.split('}')[0]||'';
for(const prop of ['font-size:var(--pi-type-support,.8125rem)','line-height:var(--pi-ui-sheet-copy-leading,1.5)','color:var(--wpb-theme-muted)','overflow-wrap:anywhere'])
    assert.ok(sheetCopy.includes(prop),'Common Program copy lost '+prop);
for(const [source,name,localProp] of [
    [programReference,'wpb-program-reference-intro','margin:0 0 12px'],
    [programReference,'wpb-progression-choice-scope','margin:0 0 12px'],
    [trainingMaxes,'wpb-training-max-help','margin:0 0 12px'],
    [programSettings,'wpb-program-settings-intro','--pi-ui-sheet-copy-leading:1.45'],
    [programSchedule,'wpb-program-schedule-caption','--pi-ui-sheet-copy-leading:1.45']
]){
    assert.ok(source.includes('wpb-ui-sheet-copy '+name),'Program copy must use the same class: '+name);
    const local=css.split('#root .wpb .'+name+'{')[1]?.split('}')[0]||'';
    assert.ok(local.includes(localProp),'Feature copy spacing/line-height missing: '+name);
    for(const duplicate of ['font-size:','color:','line-height:'])
        assert.ok(!local.includes(duplicate),'Feature copy must not duplicate shared type: '+name+' '+duplicate);
}


// Proposed design-spec §§5.2,6,7.2,9.3,10: real recovery from empty Plan results.
assert.ok(programReference.includes("role: 'search', 'aria-label': 'Find a lift'") &&
    programReference.includes("'aria-label': 'Clear lift search'") &&
    programReference.includes("'No lifts are scheduled in this program yet.'") &&
    programReference.includes("children: 'Show all lifts'"),
    'Plan lift progression must expose accessible search, no-match recovery and genuine empty state');
assert.ok(programReference.includes("variant: 'tonal', 'data-icon-only': true, className: 'wpb-progression-page'") &&
    css.includes('.wpb-progression-filter{min-width:0;min-height:48px'),
    'Pager and filter controls use shared >=48px targets instead of an alternate skin');

/* Design-spec passes 31–33: common viewport and Program action dock ownership. */
const uiSheetViewport=css.split('#root .wpb .wpb-ui-sheet-panel{')[1]?.split('}')[0]||'';
assert.ok(uiSheetViewport.includes('max-height:min(var(--pi-ui-sheet-max-vh,86dvh),calc(var(--visual-h,var(--app-h,100dvh)) - env(safe-area-inset-top) - var(--pi-ui-sheet-top-gap,24px)),100%)'),'One Program panel viewport formula remains');
for(const [cls,vh,gap] of [
    ['wpb-program-settings-panel','88dvh','32px'],
    ['wpb-program-share-panel','92dvh','32px'],
    ['wpb-training-max-sheet','88dvh','24px'],
    ['wpb-exercise-options-sheet','88dvh','32px']
]){
    const local=css.split('\n#root .wpb .'+cls+'{')[1]?.split('}')[0]||'';
    assert.ok(local&&!local.includes('max-height:min(') &&
        local.includes('--pi-ui-sheet-max-vh:'+vh),'Height variant remains distinct: '+cls);
    if(gap!=='24px')assert.ok(local.includes('--pi-ui-sheet-top-gap:'+gap),'Safe-area gap preserved: '+cls);
}
const footerBase=css.split('#root .wpb .wpb-ui-sheet-footer{')[1]?.split('}')[0]||'';
const footerScroll=css.split('#root .wpb .wpb-ui-sheet-footer-scroll{')[1]?.split('}')[0]||'';
for(const prop of ['flex-shrink:0','border-top:1px solid var(--wpb-theme-border-soft)'])
    assert.ok(footerBase.includes(prop),'Shared footer divider must retain '+prop);
for(const prop of ['overflow-y:auto','padding:8px 18px calc(env(safe-area-inset-bottom) + 16px)','background:var(--wpb-theme-bg-tint)'])
    assert.ok(footerScroll.includes(prop),'Scrollable footer must retain '+prop);
for(const [src,name,scroll] of [[programSettings,'wpb-program-settings-footer',true],
    [programShare,'wpb-program-share-footer',true],[trainingMaxes,'wpb-training-max-footer',false]]){
    assert.ok(src.includes('wpb-ui-sheet-footer '+(scroll?'wpb-ui-sheet-footer-scroll ':'')+name) ||
        src.includes("footerClassName: '"+(scroll?'wpb-ui-sheet-footer-scroll ':'')+name+"'"),
        'Sheet footer must consume shared owner: '+name);
    const local=css.split('#root .wpb .'+name+'{')[1]?.split('}')[0]||'';
    assert.ok(local&&!local.includes('flex-shrink:0')&&!local.includes('border-top:'),
        'Feature footer may not duplicate divider/shrink: '+name);
}

// Five Program sheet H2 titles share semantic type and wrapped 200%-text
// geometry; two compact variants keep their existing 1.3 line-height.
const commonTitle=css.split('#root .wpb .wpb-ui-sheet-title{')[1]?.split('}')[0]||'';
for(const role of ['min-width:0','margin:0','font-size:var(--pi-ui-sheet-title-size,1.125rem)','font-weight:700',
    'line-height:var(--pi-ui-sheet-title-leading,1.4)','overflow-wrap:anywhere'])
    assert.ok(commonTitle.includes(role),'Shared Program sheet title missing '+role);
for(const [name,source,selector] of [
  ['Schedule',programSchedule,"wpb-ui-sheet-title wpb-program-schedule-title"],
  ['Settings',programSettings,"wpb-ui-sheet-title wpb-program-settings-title"],
  ['Share',programShare,"titleId: 'program-share-title'"],
  ['Details',programReference,"id: 'program-reference-title', className: 'wpb-ui-sheet-title'"],
  ['Training Maxes',trainingMaxes,"id: 'program-training-max-title', className: 'wpb-ui-sheet-title'"],
  ['Progression choice',programReference,"id: 'program-progression-title', className: 'wpb-ui-sheet-title'"],
  ['Save review',programReview,'id: "program-save-title", className: "wpb-ui-sheet-title wpb-save-review-title"']
]) assert.ok(source.includes(selector),name+' must reuse the common sheet title typography');
for(const [selector,override] of [
  ['#root .wpb .wpb-program-share-heading h2{','--pi-ui-sheet-title-leading:1.3'],
  ['#root .wpb .wpb-training-max-heading h2{','--pi-ui-sheet-title-leading:1.3']
]) assert.ok((css.split(selector)[1]?.split('}')[0]||'').includes(override),
   'Compact Program sheet title preserves the original line-height: '+selector);
assert.ok(!css.includes('.wpb-program-settings-title{') &&
    !css.includes('.wpb-program-schedule-title{') &&
    !css.includes('.wpb-program-reference-heading h2{'),
    'Do not re-fork identical Program sheet title typography');


// Passes 47–49: two formerly local sheet titles inherit the one semantic owner.
// The smaller muted progression label and larger review heading keep their prior
// effective font sizes through local tokens; no duplicated font/margin rules.
for(const [owner,token] of [
    ['#root .wpb .wpb-progression-choice-heading{','--pi-ui-sheet-title-size:1rem'],
    ['#root .wpb .wpb-save-review-heading{','--pi-ui-sheet-title-size:1.1875rem']
]) assert.ok((css.split(owner)[1]?.split('}')[0]||'').includes(token),
    'Sheet-specific title size must be an override token: '+owner);
assert.ok(css.includes('#root .wpb .wpb-progression-choice-heading h2{color:var(--wpb-theme-muted)}') &&
    !css.includes('#root .wpb .wpb-save-review-title{') &&
    !css.includes('#root .wpb .wpb-progression-choice-heading h2{margin:'),
    'Sheet-specific typography must not re-fork the common title geometry');

// Native Program, Review and Session dialog Close controls have one visible
// accent focus outline. Explicit forced-colors highlight works for every dialog
// chrome variant, including those without the wpb-sheet-close paint class.
assert.ok(css.includes('.wpb-ui-sheet-close:focus-visible{outline:2px solid var(--wpb-theme-accent-ink);outline-offset:2px}') &&
    css.includes('.wpb-ui-sheet-close:focus-visible{outline-color:Highlight}') &&
    !css.includes('.wpb-program-reference-close:focus-visible{') &&
    !css.includes('.wpb-progression-choice-close:focus-visible{') &&
    !css.includes('.wpb-program-schedule-close:focus-visible{'),
    'All native sheet/dialog Close controls must share one accessible focus ring');

// Workout Focus title and warmup use one flex owner; the normal title's
// display:contents layout and all input values are deliberately untouched.
const workoutFlex=css.split('#root .wpb-workout[data-focus-mode="true"] .wpb-exercise-title-row,')[1]?.split('}')[0]||'';
assert.ok(workoutFlex.includes('#root .wpb-workout .wpb-warmup-step{display:flex;align-items:flex-start;gap:8px;min-width:0;') &&
    css.split('#root .wpb-workout .wpb-warmup-step{').length===2,
    'Workout Focus title and warmup row must have one shared geometry owner');
const workoutFocus=css.split('#root .wpb-workout .wpb-workout-pinned-note:focus-visible,')[1]?.split('}')[0]||'';
for(const role of ['.wpb-b973-set-close','.wpb-b973-coach-collapsed','.wpb-b973-coach-toggle'])
  assert.ok(workoutFocus.includes(role),'Workout shared focus ring missing '+role);
assert.ok(workoutFocus.includes('outline:2px solid var(--wpb-theme-accent-ink);outline-offset:2px;') &&
    css.includes('#root .wpb-workout .wpb-b973-set-close:focus-visible,#root .wpb-workout .wpb-b973-coach-collapsed:focus-visible,#root .wpb-workout .wpb-b973-coach-toggle:focus-visible{outline-color:Highlight}') &&
    !css.includes('.wpb-load-advice>button:focus-visible{'),
    'Workout Coach and set editor require a visible forced-colors focus ring');
assert.ok(css.includes('.wpb-set-option-row:focus-visible{outline:2px solid var(--pi-m3e-primary)!important;outline-offset:2px!important;') &&
    css.includes('#root .wpb-workout .wpb-set-controls [data-reference-action]:focus-visible,'),
    'Set reference and set options share one 2px keyboard focus owner');

const allowedDebtKeys = new Set(); // B954: no competing important-property owners

function repeatedImportantDeclarations(source) {
    const frames = [], rules = [];
    let last = 0;
    for (let i = 0; i < source.length; i++) {
        if (source[i] === '{') {
            frames.push({ pre: source.slice(last, i).replace(/\/\*[\s\S]*?\*\//g, '').trim(), at: i });
            last = i + 1;
        } else if (source[i] === '}') {
            const frame = frames.pop();
            if (frame) {
                const body = source.slice(frame.at + 1, i);
                if (!/[{}]/.test(body)) {
                    const selector = frame.pre.replace(/\/\*[\s\S]*?\*\//g, '').trim();
                    const context = frames.filter(x => x.pre.startsWith('@')).map(x => x.pre).join('|');
                    rules.push({ selector, context, body });
                }
            }
            last = i + 1;
        }
    }
    const seen = new Set(), repeated = [];
    for (const rule of rules) {
        for (const m of rule.body.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;{}]*?)\s*!important\s*(?=;|$)/g)) {
            const key = [rule.context, rule.selector, m[1]].join('\t');
            if (seen.has(key)) repeated.push(key);
            seen.add(key);
        }
    }
    return repeated;
}
function guard(cssText, appText) {
    const important = (cssText.match(/!important/g) || []).length;
    const inline = (appText.match(/style: \{/g) || []).length;
    const appImportant = (appText.match(/!important/g) || []).length;
    const duplicates = repeatedImportantDeclarations(cssText);
    assert.ok(important <= MAX_IMPORTANT, 'CSS priority overrides increased: ' + important + ' > ' + MAX_IMPORTANT);
    assert.ok(appImportant <= MAX_APP_IMPORTANT, 'Embedded stylesheet priority overrides increased: ' + appImportant + ' > ' + MAX_APP_IMPORTANT);
    assert.ok(inline <= MAX_INLINE_STYLE_OBJECTS, 'Inline presentation debt increased: ' + inline + ' > ' + MAX_INLINE_STYLE_OBJECTS);
    assert.ok(duplicates.length <= MAX_REPEAT_IMPORTANT, 'Repeated CSS property owners increased: ' + duplicates.length + ' > ' + MAX_REPEAT_IMPORTANT);
    assert.deepEqual([...new Set(duplicates.filter(k => !allowedDebtKeys.has(k)))], [],
        'New competing selector/property owner. Edit existing shared rule instead.');
    return { important, appImportant, inline, duplicates: duplicates.length, legacyOwners: new Set(duplicates).size };
}
const report = guard(css, presentationSource);
assert.ok(!manualTargets.includes('style:') && !manualTargets.includes('localStorage'), 'Manual target text is local and its view is class-owned');
assert.ok(manualTargets.includes('parseManualTargets(draft)') && app.includes('withManualProgramTargets(p,'), 'Manual targets use the canonical validator and atomic writer');
assert.ok(app.includes('resumeExisting ? [] : programPrescriptionIssues(ownerProgram, day, wk || 1)'), 'New workouts reject invalid targets while existing logs remain resumable');

assert.ok(!historyEditor.includes('style:') && !historyEditor.includes('localStorage'), 'History correction has one class-owned view and no private persistence');
assert.ok(!app.includes('function HistoryEditSheet('), 'History correction must not retain an inline shadow renderer');
assert.ok(historyEditor.includes('normalizeEditedHistoryEntry(entry, draft)') && historyEditor.includes('onSave(corrected)'), 'Corrections are reviewed and saved through the canonical normalizer');
assert.ok(app.includes('portalTarget: historyRoot.current?.closest(".wpb")'), 'The shared Exit portal owns history-modal placement outside contained rows');
assert.ok(!contextMenus.includes('style:') && !contextMenus.includes('localStorage'), 'Context menus own presentation without private positioning or persistence');
assert.equal((app.match(/_jsx\(ContextMenu,/g)||[]).length,5,'Home actions, Program actions, the day picker, the program overflow and the History filter chips (B1097) share one menu renderer');
assert.ok(!app.includes('MENU_H') && !app.includes('dayOpts.top') && !app.includes('progOpts.top'),'Menu placement measures actual rows and anchors instead of guessed heights');
assert.ok(!trainingMaxes.includes('style:') && !trainingMaxes.includes('localStorage'), 'Training-max presentation has no private styles or persistence');
assert.ok(!app.includes('oneRmEdit') && !app.includes('setOneRmEdit'), 'One-rep conversion has one transient owner');
assert.ok(trainingMaxes.includes('onApply(changes)') && app.includes('withTrainingMax(next, id, value, unit)'), 'Training maxes apply through the canonical program-draft boundary');

assert.ok(!exerciseNotes.includes('style:') && !exerciseNotes.includes('localStorage'), 'Pinned notes use semantic CSS and the App persistence boundary');
assert.ok(!app.includes('function SetupFieldsGrid(') && !app.includes('function SetupFieldsDisplay(') && !app.includes('pinRef') && !app.includes('pnRef'), 'Pinned notes have no shadow grid or shared textarea ref');
assert.equal((exerciseNotes.match(/export function PinnedNoteEditor\(/g)||[]).length,1,'One controlled pinned-note editor');
assert.equal((app.match(/onSetExNote: updatePinnedNote/g)||[]).length,3,'All routes consume one pinned-note writer');
assert.equal((app.match(/onSetExSetup: updateExerciseSetup/g)||[]).length,3,'All routes consume one setup writer');
assert.ok(app.includes('noteEdit?.dayId === day.id && noteEdit?.slot === slot && noteEdit?.exId === ex.id'), 'Program notes belong to the selected row while saved notes remain per exercise');
assert.ok(!exerciseOptions.includes('style:') && !exerciseOptions.includes('localStorage') && !exerciseOptions.includes('setProgram'),
    'Exercise options own only presentation and transient confirmation');
assert.equal((exerciseOptions.match(/export function ProgramExerciseOptions\(/g)||[]).length,1,'One exercise-options owner');
assert.ok(app.includes('canLink: !hasExplicitWeekRoster(program)&&!program.config?.noSupersets && slot < day.exercises.length - 1'), 'Options obey both revised-roster and saved superset constraints');
assert.ok(!exerciseOptions.includes('"data-sheet-drag": true') &&
    exerciseOptions.includes('useProgramSheetFocus(dismiss, sheetDragRef)') &&
    exerciseOptions.includes('if (confirmRemove) setConfirmRemove(false); else close();') &&
    exerciseOptions.includes('ref: attachPanel') &&
    sheetFocus.includes("if (typeof forwardedRef === 'function') forwardedRef(node)") &&
    sheetFocus.includes('forwardedRef.current = node'),
    'The options sheet forwards the existing gesture ref through its shared focus owner');
assert.ok(app.includes('const SHEET_DRAG_BOUND = new WeakSet()') && app.includes('SHEET_DRAG_BOUND.has(el)'),
    'Shared gesture initialization follows node identity, independent of presentation flags');
assert.ok(!programShare.includes('style:') && !programShare.includes('C.'), 'Program sharing uses the shared CSS owner');
assert.ok(!app.includes('function ShareProgramSheet(') && !app.includes('function programToText('), 'One selected-week sharing owner');
assert.ok(programShare.includes('sessionPrescriptionRows(program, day, weekIndex)') && programShare.includes('daysInWeek(program, weekIndex)'), 'Shared text reads canonical selected-week prescriptions');

for (const name of ['InfoCard','MotionReveal']) {
    assert.equal((app.match(new RegExp('function '+name+'\\(', 'g')) || []).length, 0, 'No duplicate disclosure owner in App');
    assert.equal((disclosures.match(new RegExp('export function '+name+'\\(', 'g')) || []).length, 1, 'One shared disclosure owner');
}
for (const name of ['SetupCard','ProgressionCard','ProgramReferenceSheet','ProgressionChoiceSheet']) {
    assert.equal((app.match(new RegExp('function '+name+'\\(', 'g')) || []).length, 0, 'Reference view is not duplicated in the coordinator');
    assert.equal((programReference.match(new RegExp('export function '+name+'\\(', 'g')) || []).length, 1, 'One reference presentation owner');
}
assert.ok(!disclosures.includes('style:') && !programReference.includes('style:') && !programReference.includes('C.'),
    'Shared disclosure/reference presentation must stay in its CSS owner');
assert.equal((programReference.match(/_jsx\(UiSheetClose,/g) || []).length, 2,
    'Program reference and progression-method sheets share the native close primitive');
assert.ok(programReference.includes("className: 'wpb-ui-sheet-heading wpb-program-reference-heading'") &&
    css.includes('.wpb-program-reference-heading{--pi-ui-sheet-heading-gap:var(--pi-space-3)}') &&
    css.includes('gap:var(--pi-ui-sheet-heading-gap,var(--pi-space-2))') &&
    !css.includes('.wpb-program-reference-heading{display:flex;'),
    'Plan info must share the sheet-header geometry, customizing only its 12px token gap');
for (const role of ['progression-choice-close','program-reference-close']) {
    const match = css.match(new RegExp('\\.wpb-' + role + '\\{([^}]*)\\}'));
    assert.ok(match && !/(?:display|place-items|flex-shrink|min-width|min-height|color)\s*:/.test(match[1]),
        role + ' may own its distinct paint but must inherit shared button geometry');
}

assert.ok(app.includes('setProgram(p => withProgressionChoices(p, { [id]: style }))'),
    'Program and Workout must share the progression-choice writer');
assert.ok(programReference.includes("'aria-label': 'Close progression methods'") && programReference.includes("'aria-describedby': 'program-progression-scope'"),
    'Method choice keeps a named dialog, explicit scope and persistent Close action');
assert.ok(disclosures.includes("'aria-controls': contentId") && disclosures.includes('const contentId = useId()'),
    'Every disclosure connects its own accessible control and content');
assert.ok(programReference.includes('sessionPrescriptionRows(program, day, week)') && programReference.includes('start + 1, start + 2'),
    'Progression reads canonical one-based executable week/slot projections');
assert.ok(programReference.includes("'aria-label': 'Close program details'") && programReference.includes('role: \'dialog\''),
    'Program reference has a named dialog and an explicit close action');

assert.ok(app.includes("from './program-settings-sheet.js'") && !app.includes('function ProgramSettingsSheet('),
  'Program Settings has a single extracted presentation owner');
assert.equal((programSettings.match(/function ProgramSettingsSheet\(/g) || []).length, 1, 'Single settings view');
assert.ok(programSettings.includes("data-testid\": \"program-settings-sheet") &&
    programSettings.includes('onApply: applyCfgDraft') &&
    programSettings.includes('onClick: applyCfgDraft'),
    'Settings retains staged changes and Save/Cancel actions');
assert.ok(programSettings.includes('GOALS, sheetDragRef, selectNumericInput') &&
  app.includes('GOALS: GOALS, sheetDragRef:'),
  'Settings does not capture removed App module presentation globals');
for(const label of ['Decrease block length','Increase block length','Block length in weeks','program-weeks-error'])
  assert.ok(programSettings.includes(label), 'Settings duration control lost contract: '+label);
for(const role of ['cycle-length','cycle-length-value','cycle-length-help','length','length-control','length-step','length-label','length-input','length-error'])
  assert.ok(css.includes('.wpb-program-settings-'+role+'{'), 'Missing settings CSS role '+role);

assert.ok(app.includes("from './program-schedule-sheet.js'"), 'Program owns only schedule state');
assert.ok(!app.includes('function WeeklyScheduleSheet('), 'No duplicate schedule renderer in App');
assert.equal((programSchedule.match(/function WeeklyScheduleSheet\(/g) || []).length, 1, 'Schedule has a single view owner');
assert.ok(!programSchedule.includes('style: {') && !programSchedule.includes('C.') && !programSchedule.includes('iconBtn('), 'Schedule uses themed CSS');
for(const token of ['onCycle(weekday)', 'onClear', 'sheetDragRef', "'data-assigned'", "'data-today'", "'aria-modal': true"])
    assert.ok(programSchedule.includes(token), 'Schedule lost behavior/semantics: '+token);
for(const role of ['backdrop','sheet','heading','row','weekday','today','assignment','hint','clear'])
    assert.ok(css.includes('.wpb-program-schedule-' + role + '{'), 'Missing schedule CSS role: '+role);
for (const name of ['ProgramRevisionReview', 'ProgramLayoutHistory', 'ProgramSaveReview']) {
    assert.equal((app.match(new RegExp('function ' + name + '\\(', 'g')) || []).length, 0, name + ' must not remain in App');
    assert.equal((programReview.match(new RegExp('function ' + name + '\\(', 'g')) || []).length, 1, name + ' has one feature owner');
}
assert.ok(app.includes("from './program-review-surfaces.js'"), 'App composes the feature-owned Program review');
assert.ok(!programReview.includes('style: {') && !programReview.includes('style: iconBtn()'), 'No static inline review styles');
assert.ok(programReview.includes('useProgramSheetFocus(onClose)') &&
  programReview.includes('ref: attachPanel, tabIndex: -1, onKeyDown: onPanelKeyDown') &&
  programReview.includes('event.target === event.currentTarget') &&
  !programReview.includes('handleProgramSaveReviewKeys') &&
  !programReview.includes('autoFocus: true') &&
  sheetFocus.includes("event.key === 'Escape'") &&
  sheetFocus.includes("event.key !== 'Tab'") &&
  sheetFocus.includes('previous?.isConnected'),
  'Save review delegates keyboard dismissal, contained Tab and focus restoration to the shared owner');

assert.ok(programReview.includes('disabled: !changes.length || !!conflicts.length') &&
    programReview.includes('checked: scope === value') && programReview.includes('onChange: () => onScope(value)'),
    'Save scope and conflict guards remain owned by the existing plan transaction');
// The confirmation action no longer needs a feature-level CSS owner. Its
// primary styling belongs to UiAction, while the footer and cancel margin
// remain intentionally local.
for(const role of ['backdrop','panel','heading','close','scroll','intro','scope','legend','option','help','count','change','name','summary','alert','undo','footer','cancel'])
    assert.ok(css.includes('.wpb-save-review-' + role + '{'), 'Missing Program review CSS owner: ' + role);
assert.ok(!css.includes('.wpb-save-review-confirm{') &&
    css.includes('#root[data-pi-motion="expressive"] .wpb .wpb-ui-action.wpb-ui-action[data-action="primary"]{') &&
    programReview.includes('_jsx(UiAction, { variant: "primary", disabled: !changes.length || !!conflicts.length'),
    'Save confirmation now inherits shared primary paint and disabled semantics');
// Exercise the actual ceilings, even as successful cleanup creates headroom below them.
const cssOverflow = '.bad-extra{color:red!important;}\n'.repeat(MAX_IMPORTANT - report.important + 1);
const appOverflow = '.bad-embedded{color:red!important;}\n'.repeat(MAX_APP_IMPORTANT - report.appImportant + 1);
assert.throws(() => guard(css + '\n' + cssOverflow, presentationSource), /CSS priority overrides increased/);
assert.throws(() => guard(css, presentationSource + '\n' + appOverflow), /Embedded stylesheet priority overrides increased/);
assert.ok(repeatedImportantDeclarations('.duplicate{color:red!important;} .duplicate{color:blue!important;}')
    .includes('\t.duplicate\tcolor'), 'Guard must detect duplicate priority declarations.');
assert.deepEqual(repeatedImportantDeclarations('.scoped{color:red!important;} /* reflow */ @media(max-width:420px){.scoped{color:blue!important;}}'), [],
    'Comments before at-rules cannot erase media scope or invent duplicate owners.');
assert.deepEqual(repeatedImportantDeclarations('/* narrow */ @media(max-width:420px){.scoped{color:red!important;}} /* same scope */ @media(max-width:420px){.scoped{color:blue!important;}}'),
    ['@media(max-width:420px)\t.scoped\tcolor'], 'Commented copies in the same media scope still count as competing owners.');
for (const name of ['UiHeader','UiRootHeader','UiAction','UiChoice','UiStatus','UiSection','SettingsSwitch'])
    assert.equal((presentationSource.match(new RegExp('function ' + name + '\\(', 'g')) || []).length, 1,
        'Only one shared ' + name + ' component may exist.');
assert.ok(app.includes("from './ui-primitives.js'") && programSettings.includes("from './ui-primitives.js'"),
    'Screens and Settings consume the same shared UI owner');
for (const name of ['UiHeader','UiRootHeader','UiAction','UiChoice','UiStatus','UiSection']) {
    assert.equal((app.match(new RegExp('function ' + name + '\\(', 'g')) || []).length, 0, 'No shadow UI primitive in App: '+name);
    assert.equal((primitives.match(new RegExp('export (?:function|const ' + name + ' = forwardRef\\(function) ' + name + '\\(', 'g')) || []).length, 1, 'One exported UI primitive: '+name);
}
assert.ok(app.includes("from './release-notes.js'") && !app.includes('const CHANGELOG = ['),
    'Release content has one feature owner, outside the application coordinator');
assert.equal((releaseNotes.match(/export const CHANGELOG = \[/g) || []).length, 1, 'One release catalog');
assert.ok(!releaseNotes.includes('engine-api') && !releaseNotes.includes('App.js') && !releaseNotes.includes('style:'),
    'Release content cannot import the coordinator, training logic or presentation overrides');
assert.ok(!app.includes('CHANGELOG_ITEMS =') && app.includes('CHANGELOG_ITEM_COUNT = CHANGELOG.reduce('),
    'Archive count does not eagerly project every historical note at startup');
assert.ok(!primitives.includes('engine-api') && !primitives.includes('useState') && !primitives.includes('localStorage'),
    'Shared presentation must not own training, state or persistence');
assert.ok(!programSettings.includes('style:') && !programSettings.includes('C.') && !programSettings.includes('eyebrow'),
    'Settings presentation is fully CSS-owned, including conditional choices');
for (const token of ['--pi-color-card','--pi-color-control','--pi-color-feature','--pi-color-divider',
    '--pi-shape-card','--pi-shape-action','--pi-shape-feature'])
    assert.ok(css.includes(token), 'Missing semantic theme role: ' + token);
assert.ok(app.includes("from './backup-restore-panel.js'") && !app.includes('function BackupRestorePanel('),
    'Backup transfers and staged review have one feature owner');
assert.equal((backupPanel.match(/export function BackupRestorePanel\(/g) || []).length, 1, 'Single backup panel');
assert.ok(!backupPanel.includes('style:') && !backupPanel.includes('C.') && !backupPanel.includes('localStorage'),
    'Backup presentation uses shared CSS and retains the App persistence boundary');
for (const token of ['transferBusyRef.current', 'requestId === fileReadRef.current', 'onPreviewImport(importText',
    'onImport(undoSnap, { replace: true })', 'draftConflicts?.length', '20 * 1024 * 1024'])
    assert.ok(backupPanel.includes(token), 'Backup transfer/restore safeguard lost: ' + token);
// Canonical role vocabulary and primitive owners must survive future polish passes.
for(const token of [
  '--pi-color-active','--pi-color-on-active','--pi-ui-primary-fill','--pi-ui-primary-ink',
  '--pi-space-1','--pi-space-2','--pi-space-3','--pi-space-4','--pi-space-6',
  '--pi-type-control','--pi-type-support','--pi-shape-card','--pi-shape-action',
  '--pi-shadow-card','--pi-card-padding'
]) assert.ok(css.includes(token+':'), 'Missing canonical design token: '+token);
for(const primitive of [
  '.wpb .wpb-ui-card{','.wpb .wpb-ui-field{','.wpb .wpb-ui-control{',
  '.wpb .wpb-ui-stack{','.wpb .wpb-ui-row{'
]) assert.ok(css.includes(primitive), 'Missing shared primitive: '+primitive);
for(const selector of ['input:not([type="range"]):not(.wpb-ui-control)', 'select:not(.wpb-ui-control)', 'textarea:not(.wpb-ui-control)'])
  assert.ok(originalFrame.includes(selector),'Legacy form layer must leave shared controls to their canonical owner: '+selector);
const action=primitives.slice(primitives.indexOf('function UiAction('),primitives.indexOf('function UiChoice('));
assert.ok(!action.includes('style: {') && !action.includes('C.accent'),
  'Shared UiAction may not inject presentation overrides at render time');
for(const str of ['className: "wpb-profile-share-card"','className: "wpb-custom-cycle"',
  'wpb-ui-control','wpb-ui-field wpb-profile-card-field','wpb-ui-stack wpb-custom-cycle-list',
  'className: "wpb-profile-person-copy"'])
  assert.ok((app+'\n'+originalYou).includes(str),'Migrated screen must continue to use shared primitive: '+str);
// Cohesion 16: creation controls may not reinject static geometry or theme paint.
const wizardOption=app.slice(app.indexOf('function OptionCard('),app.indexOf('/* ============================== WIZARD'));
const wizardHeading=app.slice(app.indexOf('function Heading('),app.indexOf('/* B893:'));
const wizardUnitsMode=app.slice(app.indexOf('function StepBody('),app.indexOf('    if (stepKey === "cycletype")'));
const wizardCycle=app.slice(app.indexOf('    if (stepKey === "cycletype")'),app.indexOf('    if (stepKey === "name")'));
const wizardName=app.slice(app.indexOf('    if (stepKey === "name")'),app.indexOf('    if (stepKey === "experience")'));
for(const [owner,source] of [['OptionCard',wizardOption],['Heading/Col',wizardHeading],['Units and mode',wizardUnitsMode],['Program name',wizardName],['Cycle templates and adaptation',wizardCycle]]){
  assert.ok(source.length>100,'Missing scoped Wizard owner '+owner);
  assert.ok(!source.includes('style: {'),'Static Wizard presentation returned to JSX: '+owner);
}
const equipment=app.slice(app.indexOf('    if (stepKey === "equipment")'),app.indexOf('    if (stepKey === "focus")'));
const restrictions=app.slice(app.indexOf('function NoRackToggle('),app.indexOf('function OptionCard('));
for(const [owner,source] of [['Equipment and constraints',equipment],['Equipment restrictions',restrictions]]){
  assert.ok(source.length>100,'Missing migrated owner '+owner);
  assert.ok(!source.includes('style: {'),'Static presentation returned to '+owner);
}
assert.equal((app.match(/function EquipmentRestriction\(/g)||[]).length,1,'Equipment exclusions have one presentation owner');
assert.ok(restrictions.includes('_jsxs(UiAction,')&&restrictions.includes('"aria-pressed": !!selected'),
  'Equipment restrictions retain shared action semantics and selection state');
assert.ok(equipment.includes('role: "group", "aria-label": "Supersets"')&&
  equipment.includes('role: "group", "aria-label": "Barbell limit"'),'Constraint choices retain named groups');
assert.ok(wizardOption.includes('aria-pressed')&&wizardOption.includes('disabled')&&wizardOption.includes('kind === "radio"'),
  'Wizard choice accessibility and radio/checkbox behavior preserved');
assert.ok(wizardName.includes('"data-has-value": config.name ? "true" : "false"'),
  'Program name displays selected border from the real controlled value');
for(const selector of [
  '.wpb .wpb-wizard-option{','.wpb .wpb-wizard-option:disabled{',
  '.wpb .wpb-wizard-option[aria-pressed="true"]{',
  '.wpb .wpb-wizard-unit-option{','.wpb .wpb-wizard-mode-option{',
  '.wpb .wpb-wizard-name-input{','.wpb .wpb-wizard-options{'
])assert.ok(css.includes(selector),'Missing reusable Wizard CSS owner '+selector);
assert.ok(css.includes('.wpb .wpb-wizard-name-input[data-has-value="true"]'),
  'Controlled name input has its own selected border');
// The complete creation presentation now has no static JSX styles.
const wizardShell=app.slice(app.indexOf('function Wizard({'),app.indexOf('function Heading('));
const wizardBody=app.slice(app.indexOf('function StepBody('),app.indexOf('function Stepper('));
const setupStepper=app.slice(app.indexOf('function Stepper('),app.indexOf('// Training-phase narrative'));
assert.equal((wizardShell.match(/style: \{/g)||[]).length,1,'Only computed progress transform remains inline in Wizard');
assert.ok(wizardShell.includes('style: { transform: `translateX('),'Wizard retains calculated progress transform');
for(const [owner,source] of [['All setup questions',wizardBody],['Setup stepper',setupStepper]])
  assert.ok(source.length>100&&!source.includes('style:'),'Static inline presentation returned to '+owner);
assert.ok(wizardShell.includes('_jsxs(UiHeader,')&&wizardShell.includes('_jsx(UiAction,'),
  'Wizard chrome consumes shared header/actions');
assert.ok(wizardShell.includes('"data-initial-step": step === 0')&&
  wizardBody.includes('"data-at-limit": focusTotal >= 5')&&wizardBody.includes('"data-focused": v > 0'),
  'Real setup state owns layout and focus emphasis');
assert.ok(setupStepper.includes('disabled: value === 0')&&setupStepper.includes('disabled: plusDisabled'),
  'Shared stepper retains native limit semantics');
const plan=originalPlan;
assert.ok(app.includes('_jsx(OriginalPlanView,')&&plan.includes('export function OriginalPlanView('),'Original Plan remains shared');
assert.ok(plan.includes('_jsx(UiRootHeader, { title: "Plan" })')&&!plan.includes('aria-label": "Back"'),'Plan root uses shared app bar without a Back action');
const rootHeader=primitives.slice(primitives.indexOf('function UiRootHeader('),primitives.indexOf('function UiAction('));
assert.ok(!rootHeader.includes('style:'),'Root app bar presentation is class-owned');
assert.ok(!plan.includes('style: { fontSize: 26, fontWeight: 740, color: C.text'),
  'Plan title static typography must not return to inline styles');
assert.equal((plan.match(/wpb-plan-open-program/g)||[]).length,1,
  'One full-program action belongs at the top of Plan, not a duplicate footer');
assert.ok(plan.includes('className: "wpb-plan-program-row"') &&
  plan.indexOf('wpb-plan-open-program')<plan.indexOf('wpb-plan-week-picker'),
  'Full-program action stays alongside selected program context');
assert.ok(css.includes('.wpb-plan-week-picker{\n  position:sticky;top:0;z-index:3;isolation:isolate;\n  margin:0;'),
  'Sticky week rail must not expose a transparent bottom margin');
const cycles=app.slice(app.indexOf('function CyclesView('),app.indexOf('\nfunction ',app.indexOf('function CyclesView(')+1));
assert.ok(cycles.includes('defaultOpen: !c.done')&&cycles.includes('wpb-cycle-list-disclosure'),
  'Active cycle blocks remain visible by default but user-collapsible');
assert.ok(!plan.includes('className: "wpb-plan-preview-notice", style:'),
  'Plan preview typography must not return to inline styles');
// Existing runtime computed progress widths, animations and positions are permitted.
// Their removal requires an independently proved behavior-preserving migration.
const programOwner = app.slice(app.indexOf('function ProgramView('), app.indexOf('\nfunction ', app.indexOf('function ProgramView(') + 1));
for (const name of ['wpb-program-title-row','wpb-program-name-column','wpb-program-name-text',
  'wpb-program-meta-collapse','wpb-program-meta-line','wpb-program-saved-status'])
  assert.ok(programOwner.includes(name) && css.includes('.' + name + '{'),
    'Program title/status roles must have one stylesheet owner: ' + name);
const programEditHelp=programOwner.indexOf('Where do my edits apply?');
const programDetails=programOwner.indexOf('_jsx(Exit, { when: planInfo');
assert.ok(programEditHelp>programDetails && !programOwner.slice(programOwner.indexOf('wpb-program-scroll'),programOwner.indexOf('ref: pvCycle')).includes('Where do my edits apply?'),
  'Program edit scope belongs inside Details, not before the week and day plan');
for(const className of ['wpb-program-cycle-collapse','wpb-program-cycle-inset','wpb-program-cycle-link',
    'wpb-program-cycle-copy','wpb-program-cycle-name','wpb-program-cycle-meta','wpb-program-edit-scope'])
  assert.ok(programOwner.includes(className)&&css.includes('.'+className+'{'),
    'Program contextual cycle route/reference help must keep their single CSS owners: '+className);
assert.ok(!programOwner.includes('ref: pvTitle, style:') && !programOwner.includes('ref: pvNameCol, style:'),
  'Program metadata and title must not return to inline layout');
// B955/B960: exact Program/Workout layout ownership; B960 reuses earlier CSS utilities. Dynamic style remains inline.
for (const cls of ["wpb-layout-grow-min","wpb-layout-heading-18-gap6","wpb-layout-flex-one","wpb-layout-truncate","wpb-layout-strong-15","wpb-layout-row-tight-bottom8","wpb-layout-bottom12","wpb-layout-row-gap8","wpb-layout-row-tight","wpb-layout-strong-18","wpb-layout-row-start-bottom8","wpb-layout-support-600","wpb-layout-bottom16","wpb-layout-row-gap8-top8"]) {
  assert.ok(css.includes("."+cls+","), "Missing shared presentation owner "+cls);
}
const b955Program=app.slice(app.indexOf("function ProgramView("),app.indexOf("\nfunction ",app.indexOf("function ProgramView(")+1));
const b955Workout=app.slice(app.indexOf("function WorkoutSession("),app.indexOf("\nfunction ",app.indexOf("function WorkoutSession(")+1));
assert.equal((b955Program.match(/className: "wpb-layout-/g)||[]).length,17,"Program static styles must be shared (B1097: the exercise info sheet header became UiSheet's)");
const extractedRestCard=fs.readFileSync("modules/workout-rest-actions.js","utf8");
assert.ok(b955Workout.includes("_jsx(OriginalRestCard,") && extractedRestCard.includes("export function OriginalRestCard(") && extractedRestCard.includes("wpb-rest-ring-track"),"Original rest card must have one shared presentation owner");
assert.equal(([b955Workout,extractedRestCard].join("\n").match(/className: "wpb-layout-/g)||[]).length,49,"Workout static styles must be shared across the extracted original rest card");
// B956/B960: 46 reusable static CSS owners with scoped Program/Workout call-site contracts; B960 only increases use.
const b956Classes=[ "wpb-s956-display-flex", "wpb-s956-flexdirection-column", "wpb-s956-gap-6", "wpb-s956-alignitems-flex-start", "wpb-s956-fontweight-600", "wpb-s956-fontsize-14", "wpb-s956-justifycontent-space-between", "wpb-s956-gap-12", "wpb-s956-fontweight-700", "wpb-s956-alignitems-center", "wpb-s956-marginbottom-6", "wpb-s956-gap-8", "wpb-s956-flexwrap-wrap", "wpb-s956-overflow-hidden", "wpb-s956-flex-1", "wpb-s956-minwidth-0", "wpb-s956-textoverflow-ellipsis", "wpb-s956-whitespace-nowrap", "wpb-s956-marginbottom-12", "wpb-s956-gap-4", "wpb-s956-margintop-8", "wpb-s956-flexshrink-0", "wpb-s956-textalign-right", "wpb-s956-margintop-2", "wpb-s956-margintop-6", "wpb-s956-display-grid", "wpb-s956-marginbottom-4", "wpb-s956-fontsize-16", "wpb-s956-margintop-12", "wpb-s956-fontsize-18", "wpb-s956-marginbottom-2", "wpb-s956-marginbottom-8", "wpb-s956-marginbottom-14", "wpb-s956-gap-7", "wpb-s956-alignitems-baseline", "wpb-s956-justifycontent-center", "wpb-s956-textalign-center", "wpb-s956-alignitems-flex-end", "wpb-s956-width-30", "wpb-s956-flex-0-0-30px", "wpb-s956-display-block", "wpb-s956-gap-5", "wpb-s956-gap-10", "wpb-s956-padding-3px-0", "wpb-s956-marginbottom-16" ];
assert.equal(b956Classes.length,45,"Shared CSS owner count regressed"); // M3 type scale folded fontsize-13 into fontsize-14
for(const cls of b956Classes)assert.ok(css.includes("."+cls+","),"Missing B956 CSS owner "+cls);
// B1097: shared confirm dialogs replace hand-built dialog markup, lowering static utility use.
const b956Program=app.split("function ProgramView(")[1].split(String.fromCharCode(10)+"function ")[0];
const b956Workout=app.split("function WorkoutSession(")[1].split(String.fromCharCode(10)+"function ")[0];
const extractedSetTable=fs.readFileSync('modules/original-workout-set-table.js','utf8');
assert.ok(b956Workout.includes('_jsx(OriginalSetHeader,')&&b956Workout.includes('_jsxs(OriginalSetControls,')&&b956Workout.includes('_jsx(OriginalEffortChoices,'),'Original WorkoutSession retains shared header, row and effort owners');
// Dedicated phase guidance now lives on Plan.
assert.equal((b956Program.match(/className: "wpb-s956-/g)||[]).length,34,"Program CSS ownership regression (B1097: the exercise info sheet header became UiSheet's)");
// B1056: the Coach body owns its own grid instead of three utility classes.
assert.equal(([b956Workout,extractedSetTable,extractedRestCard].join("\n").match(/className: "wpb-s956-/g)||[]).length,56,"Workout CSS ownership regression across actual extracted presentation");
// B957/B960: keep these shared classes and all migrated destinations; B960 adds reuse without removing B957 ownership.
const b957NewOwners=["wpb-s957-letterspacing-0-3","wpb-s957-padding-0-2px","wpb-s957-gap-2","wpb-s957-gap-16","wpb-s957-padding-3-5px-0","wpb-s957-height-100","wpb-s957-padding-14px-16px-6px","wpb-s957-margintop-4","wpb-s957-lineheight-1-5","wpb-s957-texttransform-capitalize"];
assert.equal(b957NewOwners.length,10);
for(const cls of b957NewOwners)assert.ok(css.includes("."+cls+","),"Missing B957 CSS owner "+cls);
assert.equal((app.split("function Home(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,9,"Home shared owner adoption (B1091: the cycle card and its six utilities moved to Plan; B1097: the template sheet header became UiSheet's)");
const b1012Home=app.split("function Home(")[1].split(String.fromCharCode(10)+"function ")[0];
// B1091: those two utilities belonged to the Auto Coach card, which now lives on Plan as its cycle card.
assert.ok(!b1012Home.includes('pi-t-muted wpb-s956-overflow-hidden') && app.includes('UiClickable, { type: "button", className: "wpb-plan-block-head'),
 'The cycle card left Today for Plan with its utilities');
assert.equal((app.split("function SettingsView(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,14,"SettingsView shared owner regression (B1031: program import moved to Plan)");
assert.equal((app.split("function ProgressDetail(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,10,"ProgressDetail shared owner regression");
assert.equal((app.split("function StrengthSnapshotCard(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,9,"StrengthSnapshotCard shared owner regression");
assert.equal((app.split("function CompareView(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,24,"CompareView shared owner regression");
assert.equal((app.split("function ExerciseCharts(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,5,"ExerciseCharts shared owner regression");
assert.equal((app.split("function ThousandClubCard(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,5,"ThousandClubCard shared owner regression");
assert.equal((app.split("function TrainingHeatmap(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,8,"TrainingHeatmap shared owner regression");
assert.equal((app.split("function GalleryView(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,6,"GalleryView shared owner regression");
assert.equal((app.split("function BlockReviewView(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,12,"BlockReviewView shared owner regression");
assert.equal((app.split("function LegacyProgramsCard(")[1].split(String.fromCharCode(10)+"function ")[0].match(/className: "[^"]*wpb-s95(?:6|7)-/g)||[]).length,1,"LegacyProgramsCard shared owner regression");
assert.ok(app.split("function ChangelogSheet(")[1].split(String.fromCharCode(10)+"function ")[0].includes("_jsx(UiSheet,"),"ChangelogSheet is the shared UiSheet");
// B958 cross-screen shared presentation ownership: 80 literal JSX objects retired.
// B1028: AddSheet moved chips, rows and actions onto UiChoice/UiListItem/UiAction (10 → 9 utilities).
// B1031: MilestonesCard removed — Progress no longer repeats Profile's achievements.
const b958Names=["PlanView","NextWorkoutView","Home","SettingsView","ProgressDetail","CompareView","StrengthComparisonCard","RecoveryTrendCard","MuscleRecoveryCard","ProfileMiniForm","VolumeCard","SwapSheet"];
// B1097: AddSheet is a UiSheet of shared fields, chips and rows; it owns no s95x utilities.
assert.ok(!/wpb-s95\d-/.test(app.split("function AddSheet(")[1].split(String.fromCharCode(10)+"function ")[0]),"Add exercise stays on shared owners");
// B1097: ConvertProgramToCycleSheet is a UiSheet of shared rows; it owns no s95x utilities.
assert.ok(!/wpb-s95\d-/.test(app.split("function ConvertProgramToCycleSheet(")[1].split(String.fromCharCode(10)+"function ")[0]),"Cycle conversion stays on shared owners");
// B1030: PlanView dropped the phase archive and Up next card (11 → 9 utilities).
// B1091: PlanView 9 -> 4: the native session cards own their layout in CSS rather than s95x utilities.
// B1097: SwapSheet 13 -> 9 (its header and search moved onto UiSheet and UiSearchField).
const b958Counts=[1,6,2,2,1,1,8,7,3,4,3,9];
for(let i=0;i<b958Names.length;i++){
  const name=b958Names[i], source=name==="VolumeCard"?programVolume:name==="PlanView"?originalPlan:app;
  const actual=name==="VolumeCard"?"ProgramVolumeCard":name==="PlanView"?"OriginalPlanView":name;
  const start=source.indexOf("function "+actual+"(");
  const next=source.indexOf(String.fromCharCode(10)+"function ",start+1), end=next<0?source.length:next;
  assert.ok(start>=0&&end>start,"B958 component moved "+name);
  assert.equal((source.slice(start,end).match(/className: "wpb-s95(?:6|7|8)-/g)||[]).length>=b958Counts[i],true,"B958 owner styles lost "+name);
}
for(const cls of ["wpb-s958-marginbottom-10","wpb-s958-position-relative","wpb-s958-fontweight-750"])assert.ok(css.includes("."+cls+","),"Missing B958 utility "+cls);
console.log('PASS UI ownership: important ' + report.important + '/' + MAX_IMPORTANT +
    ', embedded ' + report.appImportant + '/' + MAX_APP_IMPORTANT + ', repeated ' + report.duplicates + '/' + MAX_REPEAT_IMPORTANT + ' (' + report.legacyOwners +
    ' historical owner collisions), inline styles ' + report.inline + '/' + MAX_INLINE_STYLE_OBJECTS);

// Cohesion 20: class-owned Settings groups and Profile club; runtime progress stays explicit.
const settingsRow = app.slice(app.indexOf('const SettingsRow ='), app.indexOf('// Browser persistence'));
assert.ok(!settingsRow.includes('style:'), 'Settings row has no inline presentation');
assert.ok(originalYou.includes('className: "wpb-settings-title", children:') && app.includes('SettingsTitle, YouSettingsHub') && css.includes('.wpb-settings-title'),'Original Settings title has a shared CSS owner');
// B1030: Profile no longer repeats the 1,000 lb club; Progress → Strength owns it.
assert.ok(!app.includes('function ProfileStrengthClub('), 'Profile does not duplicate the Strength Club');
const settingsView = app.slice(app.indexOf('function SettingsView('), app.indexOf('/* ============================== CYCLES VIEW'));
assert.equal((settingsView.match(/className: "wpb-settings-card"/g) || []).length, 8, 'All eight Settings row groups use UiCard');
assert.ok(primitives.includes('export const UiCard = forwardRef(function UiCard('), 'Standard cards must use one semantic owner');
assert.ok(!settingsView.includes('style: { background: C.card, borderRadius: 16, overflow: "hidden"'), 'No unnamed legacy row cards remain');

// M270: shared shell roles cannot silently regain per-screen typography or aliases.
const navigation = fs.readFileSync('modules/training-tab-bar.js','utf8');
const notice = app.slice(app.indexOf('function UiNotice('), app.indexOf('// In-app diagnostics:'));
assert.ok(app.includes("import { TabBar } from './training-tab-bar.js'") &&
    fs.readFileSync('rewrite-engine/browser-training-view.mjs','utf8').includes("import {TabBar} from '../modules/training-tab-bar.js'"),
    'Both authorities use the same original navigation presentation owner');
assert.ok(!navigation.includes('style:') && !navigation.includes('compactLabels'), 'Navigation has one class-owned full-name layout');
assert.ok(!notice.includes('style:') && notice.includes('role: "status"'), 'Notices share class-owned accessible presentation');
for (const owner of ['Home','ProfileView','SettingsView','HistoryView','PlanView']) {
 const start=app.indexOf('function '+owner+'('), end=app.indexOf('\nfunction ', start+12);
 assert.ok((owner==='PlanView'?originalPlan:app.slice(start,end)).includes('UiRootHeader'), owner+' uses the shared root app bar');
}
assert.ok(css.includes('--pi-type-screen-title:clamp(1.75rem,1.55rem + 1vw,2.125rem)') && css.includes('.wpb-summary-grid'), 'Scalable title and summary roles remain shared');
const noticeStyle=css.slice(css.indexOf('.wpb .wpb-notice{'),css.indexOf('.wpb .wpb-notice[data-positioned'));
assert.ok(noticeStyle.includes('transition-property:none'), 'Notice clearance cannot animate through a newly returned Resume control');


// M277: the visible History composition has one effective spatial owner.
// Prevent future sticky-edge gaps, redundant legacy declarations and nested
// card corner masks while retaining the existing 48px history actions.
const historySurfaceCss=css.slice(
    css.indexOf('/* The cycle summary is a section heading, not another pill/card. */'),
    css.indexOf('/* Rein in the page-level card radius/spacing')
);
assert.ok(historySurfaceCss.includes('gap:var(--pi-space-3)!important;'),
    'History heading and session spacing share one 12px section rhythm');
assert.ok(historySurfaceCss.includes('padding:var(--pi-space-3) var(--pi-space-1) var(--pi-space-2)!important;'),
    'History group header uses the shared spatial scale without an exposed sticky margin');
// B1097: sessions in a phase are connected 2px segments; the group's end keeps the section gap.
assert.ok(historySurfaceCss.includes('margin:0 0 var(--wpb-history-gap,var(--pi-space-3))!important;'),
    'History session gap falls back to the same scale as the section heading');
assert.ok(historySurfaceCss.includes('border-radius:0!important;'),
    'Expanded History detail inherits outer clipping instead of drawing a second corner');
assert.ok(!css.includes('.wpb-progress .wpb-history-session{\n  margin-bottom:7px!important;'),
    'Retired history session margin must not fight the effective card gap');
assert.ok(!css.includes('padding-top:11px!important;\n  padding-bottom:8px!important;'),
    'Retired history header padding must not fight the final sticky surface');

// M278: Profile's active three-score comparison has one responsive owner;
// the editable share-card uses the same 4/8/12/16px spacing vocabulary.
// B1055: every metric is one uniform cell on a 16px grid; no per-cell inset or divider rule.
assert.ok(css.includes('.wpb-profile-card-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--pi-space-4);margin:var(--pi-space-4) 0 0;overflow:hidden}'),
    'Share-card metric groups keep shared spacing instead of one-off margins');
assert.ok(css.includes('.wpb-profile-card-metrics>div{min-width:0;padding:0;'),
    'Share-card metric cells share one rhythm');
// B1030: the Profile strength grid moved out with the section (Progress → Strength owns it).
assert.ok(!css.includes('.wpb-profile-strength-grid'), 'No orphaned Profile strength grid owner');
assert.ok(!css.includes('.wpb-profile .wpb-profile-strength-grid{\n  gap:6px!important;'),
    'The superseded Profile strength gap must not regain priority');
assert.ok(!css.includes('.wpb-profile .wpb-profile-strength-cell{\n  padding:9px 5px!important;'),
    'The superseded Profile strength row padding must not regain priority');
assert.ok(!css.includes('.wpb-profile-stat-grid{gap:0!important}'),
    'Responsive Profile facts must not duplicate the existing gap owner');

// M279: Settings has one final category rail owner and one class-owned card family.
// The page inset handles 320px widths without parallel hardcoded media overrides.
// B1080: the section picker is retired — You's rows and app search open each section directly.
assert.ok(!css.includes('wpb-settings-jump')&&!app.includes('wpb-settings-jump'),'Settings has no section picker rail');
assert.ok(css.includes('.wpb .wpb-settings-title{margin:var(--pi-space-5) 0 var(--pi-space-2);font-size:var(--pi-type-support);') &&
  css.includes('.wpb .wpb-settings-row-description{font-size:var(--pi-type-support);'),
  'Settings headings and descriptions keep a legible shared support type role');
assert.ok(!css.includes('.wpb-settings .wpb-settings-jump{\n  padding-bottom:8px!important;') &&
  !css.includes('.wpb-settings .wpb-settings-jump{\n  padding:8px 16px 10px!important;') &&
  !css.includes('.wpb-settings .wpb-settings-jump-control select{\n  min-height:44px!important;'),
  'Old Settings layout and undersized select rules must not return');

// M280: destination title words remain readable when root actions wrap at 200% text.
// No separate Profile-only header override; UiRootHeader remains the sole owner.
const rootTitleOwner=css.slice(css.indexOf('/* Root titles are destination names:'),css.indexOf('/* M271 — one root app bar'));
assert.ok(rootTitleOwner.includes('min-width:min-content;')&&
  rootTitleOwner.includes('overflow-wrap:normal;word-break:normal;'),
  'Root title must not break Profile mid-word beside the Edit action');
assert.ok(css.includes('.wpb-root-title-row{display:flex;flex-wrap:wrap;'),
  'Root title actions must be able to flow beneath text without overlap');


// M281: one tonal selected-pill signal, no permanent gray rim.
// Forced colors retain a visible outline, keyboard-only focus retains its ring.
assert.ok(!css.includes('--pi-r35-control-outline') &&
  !css.includes('outline:2px solid var(--pi-r35-control-outline);'),
  'Nav selection must not regain a normal-theme gray outline');
assert.ok(/\.wpb-tabbar\[data-pi-m3-track\]::before\{[^}]*background:var\(--pi-color-active\);/.test(css.slice(css.indexOf('/* B1049 — Navigation bar'))),
  'Active nav indicator retains the saved theme tonal fill');
assert.ok(css.includes('outline:2px solid Highlight!important;') &&
  css.includes('.wpb .wpb-tabbar .wpb-tab:focus-visible{'),
  'Forced-colors selection and keyboard focus remain distinctly accessible');


// M282: text-only 200% enlargement uses the existing Settings body breakpoint
// rather than another global row override or inline runtime breakpoint.
const settingsContainer=css.slice(css.indexOf('/* Container em follows text-only enlargement'),css.indexOf('/* Preserve the R41 primary/secondary hierarchy'));
assert.ok(settingsContainer.includes('@container pi-settings-body (max-width:16em){') &&
  settingsContainer.includes('.wpb .wpb-settings .wpb-settings-row{\n    flex-direction:column;') &&
  settingsContainer.includes('.wpb .wpb-settings .wpb-settings-row>.wpb-settings-row-copy{\n    flex:none;') &&
  !settingsContainer.includes('.wpb .wpb-settings .wpb-settings-row-copy{\n    flex:none;') &&
  settingsContainer.includes('.wpb .wpb-settings .wpb-settings-row-control{\n    align-self:flex-start;'),
  'Enlarged Settings row text has full card width and owns its control below');

// M283: Root content and header share the same phone inset, including the
// explicit 320px/393px responsive tokens. Home retains its separate owner.
const phoneInsetStart=css.indexOf('/* Progress and Settings scroll panes match UiRootHeader:');
const phoneInsetCss=css.slice(phoneInsetStart,css.indexOf('@media(min-width:760px)',phoneInsetStart));
assert.ok(phoneInsetCss.includes(':is(.wpb-settings,.wpb-progress)>.wpb-page-scroll{')&&
  phoneInsetCss.includes('padding-inline:var(--pi-page-inset)!important;'),
  'Settings and Progress phone scroll panes share root header insets');
assert.ok(!css.includes('padding-left:14px!important;padding-right:14px!important;'),
  'The old 14px mobile page-scroll exception must not return');
assert.ok(css.includes('.wpb .wpb-home>.wpb-page-scroll{')&&
  css.includes('padding-inline:var(--pi-page-inset)!important;'),
  'Home keeps its canonical shared-inset owner');

// M284: wide populated Sessions must not reserve the full calendar height
// before the first history group, leaving a blank right reading lane.
assert.ok(css.includes('grid-column:1;grid-row:3 / span 3;min-width:0;margin-bottom:0!important;'),
  'Wide history calendar spans the grouping and first-session tracks');

// M286: short wide foldables use the existing medium-width shell rather than a
// narrow phone letterbox, without creating another high-priority CSS layer.
const landscapeOwner=css.slice(css.indexOf('/* M286 / R88 — one medium-width workspace'),
  css.indexOf('/* R67 — tablet and desktop adaptive sheet surfaces'));
assert.ok(landscapeOwner.includes('(min-width:840px) and (max-height:559px)')&&
  landscapeOwner.includes('max-width:760px!important;'),
  'Short wide landscape joins the existing bounded bottom-nav workspace');
assert.ok(css.includes('@media (min-width:840px) and (min-height:560px){'),
  'Full-height expanded windows keep the existing vertical navigation rail');


// M287: legacy R41/R51/R57 aliases had no CSS consumers; the old style
// declarations must not return as a second semantic spacing/theme palette.
// Check App.js too, because JS can reference a custom property dynamically.
const retiredAliasTokens=[
  ...Array.from({length:6},(_,i)=>'--pi-r41-gap-'+(i+1)),
  '--pi-r41-surface-3',
  '--pi-r51-page','--pi-r51-surface','--pi-r51-rail','--pi-r51-selected',
  '--pi-r51-on-selected','--pi-r51-on-rail','--pi-r51-separator',
  '--pi-r57-inset','--pi-r57-header-gap','--pi-r57-on-support'
];
for(const token of retiredAliasTokens){
  assert.ok(!css.includes(token)&&!app.includes(token),
    'No duplicate token owner or runtime consumer is permitted for '+token);
}
assert.ok(css.includes('padding-inline:var(--pi-page-inset)!important;'),
  'The maintained shared page inset survives transitional alias retirement');

// M288: the lifetime summary has a single Expressive normal/reflow owner.
for(const suffix of ['.wpb-profile-stat-grid','.wpb-profile-stat','.wpb-profile-stat .mono','.wpb-profile-stat:not(:last-child)'])
    assert.ok(!css.includes('#root[data-pi-motion="expressive"] .wpb-profile.wpb-profile.wpb-profile '+suffix+'{'),
        'Retired R17/R39/R40/R77 summary rules cannot return: '+suffix);

// M289: historical Strength tile/card rules cannot return above the maintained
// comparison family. Shared forced-colors and non-Expressive fallbacks survive.
const retiredStrengthPrefix='#root[data-pi-motion="expressive"] .wpb-profile.wpb-profile.wpb-profile';
for(const suffix of ['.wpb-profile-strength','.wpb-profile-strength-grid',
    '.wpb-profile-strength-cell','.wpb-profile-strength-cell:first-child',
    '.wpb-profile-strength-cell:not(:first-child)','.wpb-profile-strength-cell>.mono',
    '.wpb-profile-strength-grid:has(> .wpb-profile-strength-cell:only-child)',
    '.wpb-profile-strength-grid>.wpb-profile-strength-cell:only-child','.wpb-profile-next-strength'])
    assert.ok(!css.includes(retiredStrengthPrefix+' '+suffix+'{'),
        'Retired Strength presentation owner cannot return: '+suffix);

// M291: Profile has three data-derived progress widths and no fixed JSX presentation.
const profilePresentation=originalYou.slice(originalYou.indexOf('function OriginalProfileMilestones('),originalYou.indexOf('function AchievementDetailSheet('));
assert.ok(app.includes('_jsx(OriginalProfileMilestones,') && app.includes('_jsx(OriginalProfileIdentity,') && app.includes('_jsx(OriginalProfileStrength,'),'Incumbent and activated Profile share actual original surfaces');
assert.ok(profilePresentation.length>500,'The existing Profile view remains present');
// B1028: the level bar is a UiWavyProgress, leaving two calculated widths inline.
assert.equal((profilePresentation.match(/style:\s*\{/g)||[]).length,2,'Only two calculated Profile progress widths remain inline');
assert.equal((profilePresentation.match(/style:\s*\{\s*width:\s*`[^`]+%`\s*\}/g)||[]).length,2,'All remaining Profile inline presentation is calculated progress');
for(const suffix of ['.wpb-profile-hero','.wpb-profile-level-mark'])
    assert.ok(!css.includes('#root[data-pi-motion="expressive"] .wpb-profile.wpb-profile.wpb-profile '+suffix+'{'),
        'Retired R17 level-card style owner cannot return: '+suffix);

assert.ok(![app,originalFrame].some(source=>source.includes('.wpb-profile-level-mark{')||source.includes('.wpb-profile-hero{')),
    'Level geometry cannot return to the embedded stylesheet');

// M291: Profile presentation uses class/state owners. Chart ink and dimensions
// remain data-derived; generic chart helpers do not embed fixed geometry.
function presentationFunction(name){const start=app.indexOf('function '+name+'(');return app.slice(start,app.indexOf('\nfunction ',start+12));}
const achievementDetails=originalYou.slice(originalYou.indexOf('function AchievementDetailSheet('));
assert.equal((achievementDetails.match(/style:\s*\{/g)||[]).length,1,'Only the canonical detail progress width remains inline');
assert.ok(achievementDetails.includes('_jsx(UiSheet')&&achievementDetails.includes('profile-achievement-detail-title'),
    'Achievement detail is a shared UiSheet named by its stable title id');
const strengthTrend=presentationFunction('StrengthScoreTrend');
assert.equal((strengthTrend.match(/style:\s*\{/g)||[]).length,6,'Trend uses only six data-derived ink properties');
assert.equal((strengthTrend.match(/"--pi-profile-trend-ink":/g)||[]).length,6,'Trend typography and geometry cannot return to JSX');
const sparkline=presentationFunction('Sparkline');
assert.equal((sparkline.match(/style:\s*\{/g)||[]).length,1,'Only data-derived empty-chart height remains inline');
assert.ok(/style:\s*\{\s*height\s*\}/.test(sparkline),'Shared Sparkline retains only calculated height');
assert.equal((profilePresentation.match(/const sectionContent =/g)||[]).length,1,'Build the section element map once per Profile render');
// B1030: Profile is the card, a link to the strength record, and achievements — no reorderable stack.
assert.ok(profilePresentation.includes('sectionContent.achievements')&&!profilePresentation.includes('sectionContent[id]'),'Profile renders its fixed identity sections');
const livePaletteOwner=fs.readFileSync('modules/presentation-theme.js','utf8');
for(const role of [/\bfaint\s*:\s*C\.faint\b/g,/['"]border-soft['"]\s*:\s*C\.borderSoft\b/g]){
    assert.equal((livePaletteOwner.match(role)||[]).length,1,'Publish the live Profile palette role exactly once: '+role);
    assert.equal((app.match(role)||[]).length,0,'App must not duplicate the palette owner: '+role);
}
assert.ok(livePaletteOwner.includes("style.setProperty('--wpb-theme-'+role,value)"),'Canonical palette publishes live CSS properties');

const embeddedProfileStart=originalFrame.indexOf('function OriginalStyleTag(');
assert.ok(embeddedProfileStart>=0,'Original StyleTag owner exists');
const embeddedProfileEnd=originalFrame.indexOf('\nexport function ',embeddedProfileStart+12);
const embeddedProfileStyles=originalFrame.slice(embeddedProfileStart,embeddedProfileEnd>embeddedProfileStart?embeddedProfileEnd:undefined);
assert.ok(!embeddedProfileStyles.includes('.wpb-profile'),'Profile styling may not return to the embedded stylesheet');


// M292: Progress keeps only calculated chart dimensions and data-derived ink inline.
const progressPresentation=app.slice(app.indexOf('function HistoryView('),app.indexOf('\nfunction ',app.indexOf('function HistoryView(')+12))+'\n'+originalProgress;
assert.equal((progressPresentation.match(/style:\s*\{/g)||[]).length,5,'Only five data-derived Progress chart objects remain inline');
assert.equal((progressPresentation.match(/"--pi-progress-chart-ink":/g)||[]).length,3,'Chart ink remains explicitly derived from chart data');
assert.ok(progressPresentation.includes('height: h')&&progressPresentation.includes('width: `${r.pct}%`'),
    'Calculated range height and canonical goal width retain their existing owners');
assert.ok(!progressPresentation.includes('style: { fontSize')&&!progressPresentation.includes('style: { background'),
    'Fixed Progress typography and paint cannot return to JSX');
for(const name of ['wpb-progress-tab','wpb-progress-lift-choice','wpb-history-session-toggle','wpb-progress-measure-toggle',
    'wpb-progress-body-log','wpb-progress-measure-log','wpb-progress-card','wpb-progress-grow'])
    assert.ok(progressPresentation.includes(name)&&css.includes('.'+name),'Progress presentation has a maintained class owner: '+name);
for(const state of ['[aria-selected="true"]','[aria-pressed="true"]','[aria-current="true"]',':not(:disabled)'])
    assert.ok(css.includes(state),'Native selection and disabled state own Progress paint: '+state);

for(const role of [
    /['"]warning-dim['"]\s*:\s*C\.warnDim\b/g,
    /['"]warning-note['"]\s*:\s*\(C\.warn\s*\|\|\s*['"]#e0a31e['"]\)\s*\+\s*['"]14['"]/g,
    /['"]warning-edge['"]\s*:\s*\(C\.warn\s*\|\|\s*['"]#e0a31e['"]\)\s*\+\s*['"]44['"]/g,
    /['"]accent-edge['"]\s*:\s*C\.accent\s*\+\s*['"]55['"]/g,
    /['"]accent-faint['"]\s*:\s*C\.accent\s*\+\s*['"]66['"]/g,
    /['"]danger-edge['"]\s*:\s*C\.danger\s*\+\s*['"]28['"]/g]){
    assert.equal((livePaletteOwner.match(role)||[]).length,1,'Consumed Progress palette role has one canonical publisher: '+role);
    assert.equal((app.match(role)||[]).length,0,'App does not duplicate the Progress palette: '+role);
}
assert.ok(!css.includes('font-size:max(11px,.72rem);'),'The masked history group-count font rule may not return');
assert.match(css,/\.wpb-progress-range-chart\{[^}]*min-height:46px;[^}]*\}/,'Range-chart height fits its labels and data-derived bars');
assert.ok(!/\.wpb-progress-range-chart\{[^}]*[;{]height:46px;/.test(css),'Range-chart labels cannot be squeezed into a fixed bar-height container');

// Library discovery and detail presentation retain only measured goal progress inline.
const libraryView=app.slice(app.indexOf('function LibraryView('),app.indexOf('const INTRO_VERSION'));
assert.equal((libraryView.match(/style: \{/g)||[]).length,1,'Library retains only its calculated goal progress width');
assert.ok(libraryView.includes('style: { width: `${pct}%` }'),'Goal width stays derived from the saved goal and factual best');
assert.ok(!libraryView.includes('parseFloat(goalVal)'),'Goal saving cannot accept a partial numeric prefix');

const safeSplitBranch=app.slice(app.indexOf('if (stepKey === "split")'),app.indexOf('if (stepKey === "session")'));
assert.ok(safeSplitBranch.includes('const itemsFor = verdict => Array.isArray(verdict?.items) ? verdict.items : []'),
  'Split guidance must accept missing explanation items from feasibility verdicts');
assert.ok(!safeSplitBranch.includes('v.items.length')&&!safeSplitBranch.includes('v.items.join'),
  'Split guidance must not crash on verdicts with no items array');
