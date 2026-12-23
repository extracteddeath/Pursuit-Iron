import test from 'node:test';
import assert from 'node:assert/strict';
import {consistencyModel} from './consistency-view.mjs';
test('consistency: ten Monday-to-Sunday weeks, shaded by workouts, nothing after today',()=>{
    const at=(y,m,d,h=12)=>new Date(y,m-1,d,h).getTime();
    const now=at(2026,12,23,7); // a Wednesday
    const m=consistencyModel([at(2026,12,21),at(2026,12,21,18),at(2026,12,22),at(2026,10,1)],now);
    assert.equal(m.weeks.length,10);assert.ok(m.weeks.every(c=>c.length===7));
    const last=m.weeks.at(-1);
    assert.deepEqual(last.map(d=>d.date),['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27']);
    assert.deepEqual(last.map(d=>d.level),['two','one','none','future','future','future','future']);
    assert.equal(m.weeks[0][0].date,'2026-10-19','Mondays only');
    assert.equal(m.activeDays,2,'a workout before the window is not counted');
    assert.equal(m.sub,'Last 10 weeks · 2 active days');assert.equal(m.badge,'2d logged');
    assert.equal(consistencyModel([],now).badge,'Start today');
});
