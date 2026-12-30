import test from 'node:test';
import assert from 'node:assert/strict';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';

const cases=[
    ['ulppl',5,75,2,2,2,{barbellCap:1,allowBodyweight:false,allowSupersets:false,volumeApproach:'high_volume',rotate:true}],
    ['full_body',3,75,1,0,1,{}],
    ['upper_lower',4,90,2,2,2,{rotate:true}],
    ['ppl',3,90,2,0,0,{}],
    ['full_body',2,60,0,0,0,{equipment:'dumbbell'}],
    ['phul',4,90,2,2,1,{}]
];
for(const [split,days,len,exp,goal,kind,adv] of cases){
    test('repeat creation and reload '+split+' '+days+' days',async()=>{
        const draft={state:{split,days,len,exp,goal,kind,mus:{}},adv};
        async function run(prefix){
            let i=0;
            const host=await createSharedEngine({today:'2026-12-29',newId:()=>prefix+(++i)});
            const r=JSON.parse(await host.call('createPlanFromDraft',JSON.stringify(draft)));
            assert.ok(r.saved,r.reason);
            const p=(await (await createMemoryWorkspaceStore(r.saved)).read()).plans[0];
            assert.ok(p.weeks.length);
            if(adv.rotate)assert.deepEqual([...new Set(p.weeks.map(w=>w.phase))],
                ['hypertrophy_accumulation','strength_accumulation','peak']);
            for(const w of p.weeks){
                assert.equal(w.audit.status,'pass');
                assert.ok(w.audit.days.every(d=>d.seconds<=len*60&&d.barbellVisits<=(adv.barbellCap??2)));
                if(!exp||w.phase==='peak')assert.equal(w.techniqueEvidence.added.length,0);
            }
            return p.weeks.map(w=>[w.phase,w.sessions,w.audit]);
        }
        const first=await run('original-'),second=await run('repeat-');
        assert.deepEqual(first,second);
    });
}
