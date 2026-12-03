import assert from 'node:assert/strict';
import fs from 'node:fs';

// B1094: shared sheets/dialogs must (1) let an autoFocus field keep focus (search opened ready to type)
// and (2) return focus to the opener, which must be read before React commits the child's autoFocus.
const src = fs.readFileSync('modules/program-sheet-focus.js', 'utf8');
const hook = src.slice(src.indexOf('export function useProgramSheetFocus'));
const openerAt = hook.indexOf("const openerRef = useRef(typeof document === 'undefined' ? null : document.activeElement);");
const effectAt = hook.indexOf('useEffect(');
assert.ok(openerAt > 0 && openerAt < effectAt, 'Opener is captured during render, before effects run');
assert.ok(hook.includes('const previous = openerRef.current;'), 'Focus returns to the render-time opener');
assert.ok(hook.includes('if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });'),
    'The panel only takes focus when nothing inside it already has focus');
assert.ok(!/const previous = document\.activeElement;/.test(hook), 'The effect no longer records the autofocused field as the opener');
const search = fs.readFileSync('modules/global-search.js', 'utf8');
assert.ok(/UiSearchField, \{ className: 'wpb-global-search-field', autoFocus: true/.test(search), 'Global search asks for focus on open');
console.log('Dialog focus ownership OK.');
