import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// B1092: React 18 drops `ref` on plain function components. Every shared primitive that a
// screen hands a ref (focus targets, scroll anchors, menu anchors) must forward it to its DOM node.
const prim = fs.readFileSync('modules/ui-primitives.js', 'utf8');
const forwarding = new Set([...prim.matchAll(/export const (Ui\w+) = forwardRef\(function \1\(/g)].map(m => m[1]));
const plain = new Set([...prim.matchAll(/export function (Ui\w+)\(/g)].map(m => m[1]));
const offenders = [];
for (const file of fs.readdirSync('modules').filter(f => f.endsWith('.js'))) {
    const src = fs.readFileSync(path.join('modules', file), 'utf8');
    for (const m of src.matchAll(/_jsxs?\((Ui\w+),\s*\{/g)) {
        let depth = 0, i = m.index + m[0].length - 1, end = i;
        for (; end < src.length; end++) { if (src[end] === '{') depth++; else if (src[end] === '}' && --depth === 0) break; }
        const props = src.slice(i, end);
        let top = '', d = 0;
        for (const ch of props) { if (ch === '{' || ch === '(' || ch === '[') d++; if (d <= 1) top += ch; if (ch === '}' || ch === ')' || ch === ']') d--; }
        if (/[{,]\s*ref\s*[:,}]/.test(top) && plain.has(m[1])) offenders.push(`${file}: ${m[1]}`);
    }
}
assert.deepEqual(offenders, [], 'Refs passed to primitives that do not forward them are silently dropped');
for (const name of ['UiCard', 'UiField', 'UiAction', 'UiClickable', 'UiIconAction', 'UiSummary', 'UiChoice', 'UiListItem', 'UiSegmented', 'UiSheetClose'])
    assert.ok(forwarding.has(name), name + ' forwards its ref');
console.log(`Primitive ref forwarding OK (${forwarding.size} forwarding primitives).`);
