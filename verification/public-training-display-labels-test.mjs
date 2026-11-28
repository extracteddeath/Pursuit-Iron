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
