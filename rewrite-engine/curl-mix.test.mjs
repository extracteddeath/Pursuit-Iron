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
// Compare with this same draft without the curl pass. A fixed week number
// cannot establish how many shoulder sets fit the generated roster.
test('full body 2 days, dumbbells, 60 minutes: curl variety preserves shoulder work across the cycle',async()=>{
    const {reviewBuilderRequest}=await import('./builder-request.mjs');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {weekDose}=await import('./program-audit.mjs');
    const draft={state:{kind:1,goal:0,exp:1,split:'full_body',days:2,len:60,mus:{}},adv:{equipment:'dumbbell'}};
    const {normalized}=reviewBuilderRequest(draft),input={...normalized.input,catalog:EXERCISES};
    assert.equal(input.curlMix,'review');
    const ref=planAutomaticCycle({...input,curlMix:undefined}),mixed=planAutomaticCycle(input);
    for(const r of [ref,mixed])assert.equal(r.status,'cycle_constructed_for_review');
    const volume=w=>{const d=weekDose(w,EXERCISES);return ['front_delts','side_delts','rear_delts'].reduce((n,k)=>n+(d[k]?.sets??0),0);};
    assert.equal(mixed.proposal.weeks.length,ref.proposal.weeks.length);
    for(const [i,w] of mixed.proposal.weeks.entries()){
        const baseline=volume(ref.proposal.weeks[i]);
        assert.ok(baseline>0);
        assert.ok(volume(w)>=Math.min(12,baseline),'week '+(i+1)+' lost shoulder work');
        assert.equal(w.audit.status,'pass');
        assert.ok(w.audit.days.every(d=>d.seconds<=3600));
    }
});
