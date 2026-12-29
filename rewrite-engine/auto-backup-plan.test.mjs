import test from 'node:test';
import assert from 'node:assert/strict';
import {copiesToKeep,copyDue,dayText,backupList,RECOPY_MS} from './auto-backup-plan.mjs';

const at=d=>Date.parse(d+'T15:00:00Z'),day=(d,workouts=3)=>({id:'day-'+d,kind:'day',day:d,at:at(d),workouts,programs:1});
test('the last five days stay, then one a week, and what two restores replaced',()=>{
    const dates=Array.from({length:40},(_,i)=>new Date(at('2026-11-20')+i*86400000).toISOString().slice(0,10));
    const kept=copiesToKeep([...dates.map(d=>day(d)),...[1,2,3].map(i=>({id:'r'+i,kind:'restore',day:'2026-12-0'+i,at:i}))]);
    assert.deepEqual(kept,['day-2026-12-29','day-2026-12-28','day-2026-12-27','day-2026-12-26','day-2026-12-25','day-2026-12-20','day-2026-12-13','day-2026-12-06','r3','r2']);
    assert.deepEqual(copiesToKeep([day('2026-12-01')]),['day-2026-12-01']);
    // Pruned every day, the weekly copies are still there weeks later.
    let copies=[];for(const d of dates){copies.push(day(d));const k=copiesToKeep(copies);copies=copies.filter(c=>k.includes(c.id));}
    assert.equal(copies.length,8);assert.ok(copies.some(c=>c.day<='2026-12-13'));
});
test('a copy is due once a day, after a workout, and now and then between',()=>{
    const last=day('2026-12-29'),q=o=>copyDue({last,today:'2026-12-29',at:last.at+1000,workouts:3,programs:1,...o});
    assert.equal(q({}),false);assert.equal(q({workouts:4}),true);assert.equal(q({at:last.at+RECOPY_MS}),true);
    assert.equal(q({today:'2026-12-30'}),true);assert.equal(q({today:'2026-12-30',changed:false}),false);
    assert.equal(copyDue({last:null,today:'2026-12-29',at:1}),false,'nothing to keep yet');
    assert.equal(copyDue({last:null,today:'2026-12-29',at:1,programs:1}),true);
});
test('the list reads in plain dates',()=>{
    assert.deepEqual(['2026-12-29','2026-12-28','2026-12-27','2025-12-31'].map(d=>dayText(d,'2026-12-29')),['Today','Yesterday','Dec 27','Dec 31, 2025']);
    const v=backupList({copies:[day('2026-12-27',1),day('2026-12-28')],today:'2026-12-29',lastFile:'2026-12-12',times:{'day-2026-12-28':'2:07 PM'}});
    assert.deepEqual(v.rows.map(r=>[r.title,r.detail]),[['Yesterday, 2:07 PM','3 workouts · 1 program'],['Dec 27','1 workout · 1 program']]);
    assert.equal(v.latest,'Last copy: yesterday, 2:07 PM');assert.equal(v.file,'Last file saved Dec 12.');
    assert.equal(backupList({today:'2026-12-29'}).file,'No backup file saved yet.');
});
