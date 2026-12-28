// Biceps and brachialis (Haiden, Dec 28): a week with five or more curl sets
// holds both a biceps curl and a brachialis curl where the gym allows.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    return async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
}
for(const [split,days] of [['upper_lower',4],['ppl',6],['ulppl',5]])
test(split+' '+days+' days: every week with five or more curl sets has both kinds',{timeout:900000},async()=>{
    const call=await engine(),D={state:{kind:1,goal:0,exp:1,split,days,len:60,mus:{}},adv:{equipment:'full'}};
    const first=await call('cycleReviewFromDraft',{draft:D});
    for(const w of first.weeks){
        const r=w.index===0?first:await call('cycleReviewFromDraft',{draft:D,week:w.index});
        const share=r.muscles.find(m=>m.key==='biceps')?.share;
        if(!share||share.of<5)continue;
        assert.ok(share.sets>0&&share.sets<share.of,'week '+w.week+': '+share.sets+' of '+share.of+' curl sets are brachialis curls');
    }
});
