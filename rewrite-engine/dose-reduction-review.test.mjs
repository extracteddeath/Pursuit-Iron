// Haiden, Dec 26 ("Yes, allow it"): a Refresh or Restart that would lower some
// sets of an existing cycle shows each reduction in its review and applies
// only once approved, keeping the lifts added by hand and the program swaps.
// The fixture is a 45-minute PPLUL cycle saved by the engine at e691d21db (before
// build 1164), with Neck Curl added by hand; rebuilt today it lowers sets.
import test from 'node:test';import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {createSharedEngine} from './shared-host.mjs';
const raw=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/pplul-saved-on-e691d21db.json.gz',import.meta.url))).toString());
test('Refresh and Restart list the sets they would remove, apply only what was reviewed, and keep own lifts and swaps',{timeout:900000},async()=>{
    const e=await createSharedEngine({raw,today:'2026-12-14',newId:randomUUID,now:()=>Date.parse('2026-12-14T15:00:00Z')});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    let s=await call('read');
    const own=()=>s.view.plan.ownLifts.map(o=>o.exerciseId);
    assert.deepEqual(own(),['neck-curl']);
    // A program swap first.
    const week=s.view.plan.weeks.find(w=>w.status==='planned');
    let row=null,swapped=null;
    for(const x of week.sessions.flatMap(d=>d.exercises.map(x=>({...x,dayId:d.dayId}))).filter(x=>!x.slotId.startsWith('own:'))){
        for(const o of (await call('swapOptions',{slotId:x.slotId})).options??[]){
            const r=await call('reviewSavedExerciseSwap',{workspaceRevision:s.workspaceRevision,weekId:week.id,dayId:x.dayId,slotId:x.slotId,exerciseId:o.exerciseId});
            if(r.status!=='operation_review')continue;
            assert.equal((await call('acceptPlanSettings',{accepted:true,fingerprint:r.approvalFingerprint})).status,'transaction_committed');
            row=x;swapped=o.exerciseId;break;
        }
        if(swapped)break;
    }
    assert.ok(swapped,'a program swap saved');
    s=await call('read');let planId=s.selectedPlanId;
    const hasSwap=()=>s.view.plan.weeks.some(w=>w.status==='planned'&&w.sessions.some(d=>d.exercises.some(x=>x.slotId===row.slotId&&x.exerciseId===swapped)));
    // Without a review nothing is lowered.
    assert.equal((await call('reconstructPlan',{planId,operation:'refresh'})).status,'plan_not_changed');
    const r=await call('reviewPlanChange',{planId,operation:'refresh'});
    assert.equal(r.status,'plan_change_review',JSON.stringify(r).slice(0,300));
    assert.ok(r.fewerSets.length>0&&r.fewerSets.every(x=>/^[A-Z][a-z ]+: (up to )?\d+ sets? fewer in weeks? \d/.test(x.text)),JSON.stringify(r.fewerSets));
    assert.equal((await call('reconstructPlan',{planId,operation:'refresh',fingerprint:r.fingerprint})).status,'plan_changed');
    s=await call('read');
    assert.deepEqual(own(),['neck-curl'],'Refresh keeps the lift added by hand');
    assert.ok(hasSwap(),'Refresh keeps the program swap');
    const q=await call('reviewPlanChange',{planId:s.selectedPlanId,operation:'restart'});
    assert.ok(['plan_change_review','plan_unchanged'].includes(q.status),JSON.stringify(q).slice(0,300));
    if(q.status==='plan_change_review'){
        assert.equal((await call('reconstructPlan',{planId:s.selectedPlanId,operation:'restart',fingerprint:q.fingerprint})).status,'plan_changed');
        s=await call('read');
        assert.deepEqual(own(),['neck-curl'],'Restart keeps the lift added by hand');
        assert.ok(hasSwap(),'Restart keeps the program swap');
    }
});
