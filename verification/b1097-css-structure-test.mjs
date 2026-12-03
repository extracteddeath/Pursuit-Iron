import assert from 'node:assert/strict';
import fs from 'node:fs';

// B1097: a stray "}" at top level is a parse error that silently drops the following rule (a Build 1092
// edit left one after the UiClickable rules, disabling the History filter-row sizing). Guard the
// stylesheet's block structure: braces never go negative and every block closes.
const css = fs.readFileSync('app.css', 'utf8');
let depth = 0, line = 1, i = 0;
const problems = [];
while (i < css.length) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') { const end = css.indexOf('*/', i + 2); assert.ok(end > 0, 'Unclosed comment'); line += css.slice(i, end).split('\n').length - 1; i = end + 2; continue; }
    if (ch === '"' || ch === "'") { let j = i + 1; while (j < css.length && css[j] !== ch) j += css[j] === '\\' ? 2 : 1; i = j + 1; continue; }
    if (ch === '\n') line++;
    if (ch === '{') depth++;
    if (ch === '}') { depth--; if (depth < 0) { problems.push('stray } at line ' + line); depth = 0; } }
    i++;
}
assert.deepEqual(problems, [], 'app.css has no stray closing braces');
assert.equal(depth, 0, 'every app.css block closes');
console.log('app.css block structure OK.');
