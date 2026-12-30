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
        // Every direct curl set counts once for biceps, a brachialis curl's for brachialis too.
        const of=r.muscles.find(m=>m.key==='biceps').direct,sets=r.muscles.find(m=>m.key==='brachialis').direct;
        if(of<5)continue;
        assert.ok(sets>0&&sets<of,'week '+w.week+': '+sets+' of '+of+' curl sets are brachialis curls');
    }
});
// The mix never costs another muscle its range (Dec 28 sweep: before the
// review, this plan's shoulders fell from 12 to 11 sets, below 12, in weeks
// 2 to 5 and 7 to 9; weeks 1 and 6 hold 11 with or without it).
test('full body 2 days, dumbbells, 60 minutes: shoulders keep 12 sets where they had them',{timeout:900000},async()=>{
    const call=await engine(),D={state:{kind:1,goal:0,exp:1,split:'full_body',days:2,len:60,mus:{}},adv:{equipment:'dumbbell'}};
    const first=await call('cycleReviewFromDraft',{draft:D});
    for(const w of first.weeks){
        const r=w.index===0?first:await call('cycleReviewFromDraft',{draft:D,week:w.index});
        const sets=r.muscles.filter(m=>/_delts$/.test(m.key)).reduce((n,m)=>n+m.sets,0);
        if(![1,6].includes(w.week))assert.ok(sets>=12,'week '+w.week+': shoulders '+sets);
    }
});
