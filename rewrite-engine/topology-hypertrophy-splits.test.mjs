// Planner register I10: program edits (add, remove or move one isolation
// lift across the block) were refused outright on body-part hypertrophy
// splits. They now get the same exact review as push/pull/legs: an eligible
// edit commits for every week, passes each week's audit, survives a cold
// reopen in a second engine, and Undo restores the original block.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const EQ=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press'];
for(const [split,count] of [['ppla',4],['bro',5]])test(split+': one remove and one add commit, reopen and undo',{timeout:900000},async()=>{
    let raw=null;const opts={today:'2026-12-14',newId:randomUUID};
    const e=await createSharedEngine(opts);
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    const c=await call('createPlanFromChoices',{name:'T',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:90,barbellCap:2,
        equipment:EQ,musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,automaticPairing:'none',
        strengthStyle:'straight_curve',split,count,excludedExerciseIds:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]});
    assert.equal(c.status,'transaction_committed');
    const edit=async pick=>{
        const s=await call('read'),w=s.view.plan.weeks[0];
        const o=await call('readProgramTopologyOptions',{workspaceRevision:s.workspaceRevision,blockId:w.blockId});
        assert.equal(o.status,'program_topology_options_ready');assert.equal(o.scopeReason??null,null,'no blanket scope refusal');
        const topologyEdit=pick(o);if(!topologyEdit)return null;
        const r=await call('reviewPlanSettings',{workspaceRevision:s.workspaceRevision,kind:'edit_program_topology',topologyEdit});
        assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,300));
        const a=await call('acceptPlanSettings',{accepted:true,fingerprint:r.approvalFingerprint});
        assert.equal(a.status,'transaction_committed',JSON.stringify(a).slice(0,300));
        return topologyEdit;
    };
    const slots=p=>p.weeks.map(w=>w.sessions.map(d=>d.exercises.map(x=>x.slotId).join(',')).join('|'));
    const before=(await call('read')).view.plan;
    let reasons=null;
    const removed=await edit(o=>{reasons=o.days.flatMap(d=>d.slots).map(x=>x.exerciseId+':'+(x.remove?.eligible?'ok':x.remove?.reason)).join(',');return o.days.flatMap(d=>d.slots).find(x=>x.remove?.eligible)?.remove.topologyEdit;});
    assert.ok(removed,'a removable isolation lift '+reasons);
    let p=(await call('read')).view.plan;
    for(const w of p.weeks){assert.equal(w.audit.status,'pass');assert.ok(!w.sessions.some(d=>d.exercises.some(x=>x.slotId===removed.slotId)),'gone from every week');}
    const added=await edit(o=>o.days.flatMap(d=>d.addCandidates??[]).find(x=>x.eligible!==false)?.topologyEdit);
    p=(await call('read')).view.plan;
    if(added)for(const w of p.weeks){assert.equal(w.audit.status,'pass');assert.ok(w.sessions.find(d=>d.dayId===added.dayId).exercises.some(x=>x.slotId===added.slotId),'added to every week');}
    const o=await createSharedEngine({...opts,raw});
    assert.deepEqual(slots(JSON.parse(await o.call('read',null)).result.view.plan),slots(p),'the other app reads the same weeks');
    // Undo the latest edit, then the first: back to the generated block.
    for(let n=0;n<(added?2:1);n++){
        const s=await call('read');
        const u=await call('readPlanUndo',{workspaceRevision:s.workspaceRevision,planId:s.view.plan.id});
        assert.equal(u.status,'plan_undo_available',JSON.stringify(u).slice(0,300));
        const r=await call('undoPlanChange',{workspaceRevision:s.workspaceRevision,planId:s.view.plan.id,operationId:u.operationId,approvalFingerprint:u.approvalFingerprint,accepted:true});
        assert.equal(r.status,'plan_change_undone',JSON.stringify(r).slice(0,300));
    }
    assert.deepEqual(slots((await call('read')).view.plan),slots(before));
});
