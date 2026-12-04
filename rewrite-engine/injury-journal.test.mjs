import test from 'node:test';
import assert from 'node:assert/strict';
import {issueWorkout,reduceWorkout} from './session-runtime.mjs';
import {applyInjuryEvent,commitInjuryEvent,readInjuryJournal,reviewInjuryRestrictions,defaultInjuryImpact} from './injury-journal.mjs';
import {fingerprint} from './plan-operations.mjs';
const report=(region='elbow',level='sore',impact='reduce')=>({region,side:'left',level,impact,note:'Athlete report'});
const event=(id,injuryId,previousEventId,at,r=report(),action='report')=>({id,injuryId,previousEventId,at,report:r,action});
const req=(e,n)=>({event:e,expectedWorkspaceRevision:n});
test('injury journal: persistent report, edit, resolve, reopen, remove, duplicate and stale guards',async()=>{
    let saved={revision:0,plans:[],coachingReceipts:[{id:'actual'}]};
    const store={async read(){return structuredClone(saved);},async compareAndSwap(expected,next){
        const old=saved,h=await fingerprint(old);
        if(saved!==old||old.revision!==expected.revision||h!==expected.fingerprint)return false;
        saved=structuredClone(next);return true;}};
    const first=req(event('e1','injury',null,100),0);
    assert.equal((await commitInjuryEvent(store,first)).status,'injury_event_ready');
    assert.equal((await commitInjuryEvent(store,first)).status,'injury_already_applied');
    assert.equal((await commitInjuryEvent(store,{...first,event:{...first.event,at:200}})).reason,'INJURY_EVENT_ID_CONFLICT');
    assert.equal((await commitInjuryEvent(store,req(event('e2','injury','e1',200),0))).reason,'STALE_WORKSPACE');
    assert.equal((await commitInjuryEvent(store,req(event('e2','injury','e1',200,report('elbow','invalid','monitor')),1))).reason,'INVALID_INJURY_EVENT');
    assert.equal((await commitInjuryEvent(store,req(event('e2','injury','e1',200,report('elbow','sharp','skip')),1))).status,'injury_event_ready');
    assert.equal((await commitInjuryEvent(store,req(event('e3','injury','e2',300,null,'resolve'),2))).status,'injury_event_ready');
    assert.equal(readInjuryJournal(saved).active.length,0);
    assert.equal((await commitInjuryEvent(store,req(event('e4','injury','e3',400),3))).status,'injury_event_ready');
    assert.equal((await commitInjuryEvent(store,req(event('e5','injury','e4',500,null,'remove'),4))).status,'injury_event_ready');
    saved=JSON.parse(JSON.stringify(saved));
    assert.equal(readInjuryJournal(saved).active.length,0);
    assert.equal(readInjuryJournal(saved).history.length,5);
    assert.deepEqual(saved.coachingReceipts,[{id:'actual'}]);
    assert.equal((await commitInjuryEvent(store,req(event('e6','injury','e5',600),5))).reason,'INVALID_INJURY_LINEAGE');
});
function session(){
    const exercises=['curl','squat','unknown'].map(exerciseId=>({
        identity:{exerciseId,slotId:exerciseId,gymId:'gym',equipmentInstanceId:'rack',attachmentId:'none'},
        unit:'lb',progressionContext:{phase:'hypertrophy_accumulation',method:'double',sets:4,reps:[6,10],rir:2},
        targets:Array.from({length:4},()=>({kind:'working',load:50,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'}))}));
    let r=issueWorkout({workoutId:'injury-session',planRevision:'p',issuedAt:1000,exercises});
    assert.equal(r.status,'session_ready',JSON.stringify(r));
    r=reduceWorkout(r.state,{id:'done1',workoutId:r.state.workoutId,type:'complete',
        expectedRevision:r.state.revision,at:2000,rowId:r.state.rows[0].id,actual:{load:50,reps:8,rir:2,unit:'lb'}});
    assert.equal(r.status,'session_ready',JSON.stringify(r));return r.state;
}
test('injury review preserves actuals and unrelated slots, reduces remaining work only, flags unknown coverage',async()=>{
    const activeWorkout=session();
    let w={revision:0,plans:[],activeWorkout};
    w=(await applyInjuryEvent(w,req(event('e1','injury',null,3000),0))).workspace;
    const before=structuredClone(w),parts={curl:['biceps','forearms'],squat:['quads','glutes']};
    const r=reviewInjuryRestrictions(w,parts);
    assert.equal(r.status,'injury_restrictions_review');assert.equal(r.mayAutoApply,false);
    assert.equal(r.slots.length,1);assert.equal(r.slots[0].completedWorkingSets,1);
    assert.equal(r.slots[0].pendingWorkingSets,3);assert.equal(r.slots[0].proposedRemainingWorkingSets,2);
    assert.equal(r.slots[0].proposedSkipRowIds.length,1);assert.deepEqual(r.unknownExerciseIds,['unknown']);
    assert.deepEqual(w,before);
    w=(await applyInjuryEvent(w,req(event('e2','injury2',null,4000,report('wrist','sharp','skip')),1))).workspace;
    const stronger=reviewInjuryRestrictions(w,parts);
    assert.equal(stronger.slots[0].impact,'skip');assert.equal(stronger.slots[0].proposedSkipRowIds.length,3);
    assert.equal(stronger.slots[0].injuryEventIds.length,2);
    assert.deepEqual(w.activeWorkout,activeWorkout);
});


test('reported severity remains independent from athlete restriction and exact legacy part does not broaden region',async()=>{
    const w={revision:0,plans:[],activeWorkout:session()};
    const r={region:null,part:'biceps',side:'right',level:'sharp',impact:'reduce',note:'Original choice',onset:'2026-12-01'};
    assert.equal(defaultInjuryImpact('sharp'),'skip');
    const applied=await applyInjuryEvent(w,req(event('legacy','old',null,3000,r),0));
    assert.equal(applied.status,'injury_event_ready');
    assert.deepEqual(readInjuryJournal(applied.workspace).active[0].report,r);
    const onlyBiceps=reviewInjuryRestrictions(applied.workspace,{curl:['biceps'],squat:['triceps'],unknown:['forearms']});
    assert.deepEqual(onlyBiceps.slots.map(s=>s.slotId),['curl']);assert.equal(onlyBiceps.slots[0].impact,'reduce');
    assert.equal((await applyInjuryEvent(w,req(event('bad','old',null,3000,{...r,onset:'2026-02-30'}),0))).reason,'INVALID_INJURY_EVENT');
});
