// The templates that can't be the usual hypertrophy cycle are created with the
// settings they open with, at each experience level (ui-next
// adapters/Builder.js starts from these).
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {BUILDER_SPLITS} from './browser-builder-choices.mjs';
import {TEMPLATE_START} from './builder-request.mjs';

test('each of those templates builds as it opens',{timeout:600000},async()=>{
    assert.ok(Object.keys(TEMPLATE_START).every(k=>k in BUILDER_SPLITS));
    const refused=[];
    for(const split of Object.keys(TEMPLATE_START))for(const exp of [0,1,2]){
        const days=BUILDER_SPLITS[split].find(d=>d>=2&&d<=6)??4;
        const e=await createSharedEngine({today:'2026-12-29',newId:randomUUID});
        const r=JSON.parse(await e.call('createPlanFromDraft',JSON.stringify({state:{step:5,kind:1,goal:0,...TEMPLATE_START[split],exp,days,len:60,split,splitPicked:true,mus:{}},adv:{equipment:'full'}})));
        const status=r.result?.status;
        if(!/created|committed|ready/.test(status??''))refused.push([split,exp,r.result?.reason??r.message??status]);
    }
    assert.deepEqual(refused,[]);
});
