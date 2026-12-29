// Swaps picked while creating a program are made on the program already
// built, not by building the cycle again (Haiden, Dec 28: "anytime you change
// an exercise, it takes a really long time ... It looks like it reloads the
// entire week"). The result is the same as building it afresh, and the cycle
// review shows the swapped lifts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const D={state:{kind:1,goal:0,exp:1,split:'upper_lower',days:4,len:60,mus:{}},adv:{equipment:'full'}};
async function engine(){
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    return async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
}
const lifts=p=>p.weeks.map(w=>w.days.map(d=>d.preview.map(x=>x.exerciseId).join(',')).join('|'));

test('swaps added one at a time give the program a fresh build gives, and the review shows them',{timeout:1800000},async()=>{
    const call=await engine();
    const day=(await call('previewPlanFromDraft',D)).weeks[0].days[0];
    const swaps=[];
    for(const i of [2,4]){
        const {slotId}=day.preview[i];
        const o=await call('creationSwapOptions',{draft:{...D,liftSwaps:swaps},dayId:day.dayId,slotId});
        assert.equal(o.status,'swap_options_ready');
        swaps.push({dayId:day.dayId,slotId,exerciseId:o.options[0].exerciseId});
        await call('previewPlanFromDraft',{...D,liftSwaps:swaps});
    }
    const kept=await call('previewPlanFromDraft',{...D,liftSwaps:swaps});
    const fresh=await (await engine())('previewPlanFromDraft',{...D,liftSwaps:swaps});
    assert.deepEqual(kept.liftSwaps.map(x=>x.kept),[true,true]);
    assert.deepEqual(lifts(kept),lifts(fresh),'the same program as a fresh build');
    const review=await call('cycleReviewFromDraft',{draft:{...D,liftSwaps:swaps}});
    const shown=review.days.find(d=>d.dayId===day.dayId).lifts.map(l=>l.exerciseId);
    for(const q of swaps)assert.ok(shown.includes(q.exerciseId),'the review shows '+q.exerciseId);
    // Taking a swap back builds again from the choices.
    const back=await call('previewPlanFromDraft',{...D,liftSwaps:swaps.slice(1)});
    assert.deepEqual(back.liftSwaps.length,1);
    // Its day has the lift it replaced again (another day may hold the swap
    // lift on its own: the curl mix can move a day's choices).
    const again=back.weeks[0].days.find(d=>d.dayId===day.dayId).preview.map(x=>x.exerciseId);
    assert.ok(again.includes(day.preview[2].exerciseId)&&!again.includes(swaps[0].exerciseId),again.join(','));
});
