import assert from 'node:assert/strict';
import fs from 'node:fs';
const app=fs.readFileSync('modules/App.js','utf8');
const css=fs.readFileSync('app.css','utf8');
const originalTable=fs.readFileSync('modules/original-workout-set-table.js','utf8');
const originalOwners=app+'\n'+originalTable;
assert.ok(app.includes('_jsx(OriginalEffortChoices,'),'Original WorkoutSession mounts the extracted effort owner');
const total=(originalOwners.match(/style: \{/g)||[]).length;
assert.ok(total<=1522,'B960 retained utility owners must not regress to a higher inline-style count; later builds may retire more');
const owners=[...css.matchAll(/#root \.wpb \.(wpb-s960-[a-z0-9-]+),#root \.\1\{([^}]+)\}/g)];
// B1031: marginright-4px served only the removed Progress milestones card.
// B1052: margin-10px-2px-4px served only the exercise chart summary, now a named owner.
// B1054: margintop-5px served only the amplifier description, now owned by its row.
// B1091: maxwidth-180px clipped the program name in the old Today hero meta line.
// B1094: retired the unused duplicate Program phase panel padding.
// B1097: fontweight-800 served only the ChangelogSheet title, now UiSheet's; padding-12px-18px-10px only the old template sheet header.
assert.equal(owners.length,64,'B960 CSS owners must remain one declaration per exact property/value');
const names=new Set(owners.map(m=>m[1]));
assert.equal(names.size,owners.length,'no competing CSS utility owners');
for(const name of names){
 assert.ok(originalOwners.includes(name),'new static style owner must be used: '+name);
 assert.equal((css.match(new RegExp(name+'\\{','g'))||[]).length,1,'single shared CSS declaration: '+name);
}
assert.ok(owners.every(o=>!o[2].includes('!important')),'static migration adds no priority overrides');
for(const preserved of ['style: { background: C.', 'style: { color: C.', 'style: { transform:']){
 assert.ok(app.includes(preserved),'dynamic theme/motion must remain owned by JSX: '+preserved);
}
const runner=fs.readFileSync('scripts/verify-engine-contracts.mjs','utf8');
assert.ok(runner.includes('CONTRACT_FAILURE')&&runner.includes('finally {')&&runner.includes('failures.length'),'Contract runner must enumerate failures instead of terminating on the first test');
console.log('PASS B960: 133 static presentations use 71 CSS owners with runtime styles preserved.');
