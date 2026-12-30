import assert from 'node:assert/strict';
import test from 'node:test';
import {createSharedEngine} from './shared-host.mjs';
import {defaultLifts} from './main-lifts.mjs';

test('a capped chest isolation can grow across two days and bridge into strength without changing the peak',async()=>{
    let id=0;
    const config={today:'2026-12-29',newId:()=>'bridge-'+(++id)};
    let host=await createSharedEngine(config);
    const call=async(name,arg={})=>JSON.parse(await host.call(name,JSON.stringify(arg)));
    const lifts=defaultLifts(2,'ulppl',5,90);
    lifts.ohp.on=true;
    lifts.ohp.n=1;
    lifts.bench.variant=1;
    const draft={state:{kind:1,goal:2,exp:2,split:'ulppl',days:5,len:90,mus:{chest:1,biceps:1,triceps:1}},
        lifts,blocks:['hypertrophy_accumulation','strength_accumulation','peak'].map((phase,i)=>({phase,weeks:[10,5,3][i]})),
        adv:{allowSupersets:false,barbellCap:2,allowBodyweight:false}};
    const a=(await call('auditPlanFromDraft',draft)).result;
    assert.deepEqual(a.violations,[]);
    assert.equal(a.quality.strictAudit,'passed');
    assert.equal(a.weeks.length,18);
    // Dec 30: the chest focus takes its extra lift in the planner's priority
    // pass (Upper has no room beside two main lifts for both flies), with
    // light weeks 1 and 6; the plan passes the audit.
    assert.deepEqual(a.weeks.slice(0,10).map(w=>w.muscles.chest.direct),[12,13,13,13,13,12,13,14,14,14]);
    assert.deepEqual(a.weeks.slice(-3).map(w=>w.total),[35,28,8]);
    const saved=await call('createPlanFromDraft',draft);
    assert.equal(saved.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:saved.saved});
    assert.deepEqual((await call('planQualityReview')).result,a.quality);
    const {weeks}=(await call('planCreditReview')).result;
    assert.equal(weeks.length,18);
    for(const [i,w] of weeks.entries()){
        assert.ok(w.sessionFit.every(d=>d.withinTime&&d.seconds<=5400));
        assert.equal(w.muscles.chest.direct,a.weeks[i].muscles.chest.direct);
        // Chest isolations on two days or more (Dec 30: a cable fly on Upper and
        // a pec deck on Push, where the same fly had been on both).
        if(i<10)assert.ok(new Set(w.lifts.filter(l=>/fly|pec-deck|crossover/.test(l.exerciseId)).map(l=>l.dayId)).size>=2,'week '+(i+1));
        if(i>=10&&i<15){
            assert.equal(w.muscles.chest.direct,8);
            assert.equal(w.muscles.triceps.direct,7);
            assert.ok(w.lifts.some(l=>l.dayId==='d5'&&l.exerciseId==='machine-ext'));
        }
    }
    assert.equal(weeks[17].lifts.length,4);
    assert.ok(weeks[17].lifts.every(l=>l.sets===2));
});
