import assert from 'node:assert/strict';
import { publicSplitName, publicLiftName } from '../modules/next-engine/method-policy.js';
for (const [id, label] of Object.entries({pplul:'PPLUL',ulppl:'ULPPL',ppl:'PPL',full_body:'Full Body'})) {
    assert.equal(publicSplitName(id,id),label);
    assert.equal(publicSplitName(id),label);
}
assert.equal(publicSplitName('pplul','Push / Pull / Legs / Upper / Lower'),'Push / Pull / Legs / Upper / Lower');
assert.equal(publicSplitName('five_three_one','five_three_one'),'Main-Lift Waves');
for (const [id,label] of Object.entries({bench_press:'Bench Press',back_squat:'Back Squat',deadlift:'Deadlift',overhead_press:'Overhead Press'}))
    assert.equal(publicLiftName(id),label);
console.log('PASS public training labels');

import fs from 'node:fs';
import { blockChangeSummary, computeCell, daysInWeek, sessionPrescriptionRows, weeksOf } from '../modules/engine-api.js';
import { legacyCustomCycleFixture } from './legacy-custom-cycle-fixture.mjs';
const fixture = legacyCustomCycleFixture();
const source = fixture.source;
const transition = blockChangeSummary(source, source);
const actual = week => daysInWeek(source,week).flatMap(day=>sessionPrescriptionRows(source,day,week)).reduce((n,row)=>n+row.cell.sets,0);
assert.equal(transition.before.sets,actual(weeksOf(source)));
assert.equal(transition.after.sets,actual(1));
assert.ok(transition.after.sets>9 && transition.after.repRange!=='—');
const app=fs.readFileSync('modules/App.js','utf8');
assert.ok(app.includes('publicSplitName(p.config.split,SPLITS[p.config.split]?.name)'));
// Both cycle surfaces use the shared M3 assist chip (Build 1078).
assert.equal((app.match(/_jsx\(UiAssistChip,\{icon:Wand2,emphasis:"tonal","data-testid":"optimize-programming",[^}]*children:"Optimize cycle"\}\)/g)||[]).length,2);
console.log('PASS cycle comparison uses complete executable working weeks and shared Optimize spacing.');
