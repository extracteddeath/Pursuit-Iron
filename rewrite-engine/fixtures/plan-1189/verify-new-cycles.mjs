// Rehearse independent drafts using the same 90-minute constraints as the
// archived cycle. No write access to a browser, account or training history.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from '../../shared-host.mjs';

const lifts=JSON.parse(readFileSync(new URL('lifts.json',import.meta.url)));
const engine=await createSharedEngine({today:'2026-12-29',newId:randomUUID});
const rosters=new Set();
for(const selectionSeed of [3,111,874,9999,0xffffffff,0]){
    const draft={name:'SekuFit-style ULPPL',state:{selectionSeed,kind:1,goal:2,exp:2,split:'ulppl',days:5,len:90,
        mus:{chest:1,biceps:1,triceps:1,traps:1,forearms:1}},
        adv:{equipment:'full',barbellCap:1,allowSupersets:false,allowBodyweight:false},
        blocks:[{phase:'hypertrophy_accumulation',weeks:10},{phase:'strength_accumulation',weeks:5},{phase:'peak',weeks:3}],lifts};
    const answer=JSON.parse(await engine.call('auditPlanFromDraft',JSON.stringify(draft)));
    assert.equal(answer.saved,undefined);
    const audit=answer.result;
    assert.equal(audit.quality?.strictAudit,'passed',JSON.stringify({selectionSeed,reason:audit.reason,issues:audit.violations}));
    assert.deepEqual(audit.violations,[]);
    assert.equal(audit.weeks.length,18);
    const longest=Math.max(...audit.weeks.flatMap(w=>w.days.map(d=>d.minutes)));
    assert.ok(longest>0&&longest<=90);
    rosters.add(JSON.stringify(audit.weeks.map(w=>w.days.map(d=>d.lifts.map(e=>e.exerciseId).sort()))));
    console.log({selectionSeed,longest,distinctRosters:rosters.size});
}
assert.ok(rosters.size>1);
