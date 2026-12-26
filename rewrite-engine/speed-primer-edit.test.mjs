// A split of four or more days ends its cycle with a full-body peak whose day
// without a main lift is a speed primer (two minutes of rest). Keeping that
// day while an earlier week changed failed on its rest, so from Dec 25 no
// lift's sets, reps, effort or progression could be changed in such a cycle.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

test('a lift\'s targets can change in a split cycle that ends in a full-body peak',{timeout:600000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>Date.parse('2026-12-14T15:00:00Z')});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:90,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    const s=await call('read'),plan=s.view.plan,primer=plan.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises)).filter(x=>x.prescription.speedPrimer);
    assert.ok(primer.length,'the cycle has a speed primer day');
    const week=plan.weeks[0],day=week.sessions[2],row=day.exercises.find(x=>x.prescription.role==='hypertrophy_isolation'&&x.sets<4),p=row.prescription;
    for(const change of [{rir:p.rir+1},{sets:row.sets+1},{method:'linear'}]){
        const r=await call('reviewPlanSettings',{workspaceRevision:s.workspaceRevision,kind:'edit_program_prescription',
            prescriptionEdit:{weekId:week.id,dayId:day.dayId,slotId:row.slotId,sets:row.sets,reps:p.reps,rir:p.rir,...change}});
        assert.equal(r.status,'operation_review',JSON.stringify(change)+' '+r.reason+' '+JSON.stringify(r.detail??null).slice(0,300));
        const after=r.proposal.plan.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises)).filter(x=>x.prescription.speedPrimer);
        assert.deepEqual(after,primer,'the speed primer stays exactly as it was');
    }
});
