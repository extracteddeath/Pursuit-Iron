// B1114: Restart on a plan carried over from the original engine restarts
// the whole original program from week 1 on the current engine, a new copy
// that keeps the carried-over plan and every logged workout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
const react=new URL('../../vendor/react.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,n){return s==='react'?{url:${JSON.stringify(react)},shortCircuit:true}:n(s,c);}`));
const {OptimizeRefreshAdapter}=await import('../adapters/OptimizeRefresh.js');

const screen={workspaceRevision:4,hasArchivedLoadReference:true,selectedPlanId:'p',library:[{id:'p',name:'SekuFit'}],view:{plan:{weeks:[]}}};
function sessionFor(calls){
    return {reviewReconstruction:async q=>{calls.push(q);
        if(q.operation==='restart_archived'&&!q.migrationChoices.reviewAdvanced)return {status:'operation_unresolved',reason:'ARCHIVED_ADVANCED_RESTART_REQUIRES_REVIEW'};
        return {status:'operation_review',approvalFingerprint:'f',proposal:{plan:{weeks:Array(12).fill({})},transition:{representationChanges:[{}]},diff:[]}};}};
}
const settle=()=>new Promise(r=>setTimeout(r,20));

test('Plan › Restart on a carried-over plan reviews the original program from week 1',async()=>{
    const calls=[],a=new OptimizeRefreshAdapter({session:sessionFor(calls),screen,params:{restart:'1'},refresh:async()=>screen});
    a.mount();await settle();
    assert.deepEqual(calls.map(c=>[c.operation,c.calendar.mode,c.migrationChoices.engineRirResolution,c.migrationChoices.reviewAdvanced]),
        [['restart_archived','flexible','upper',false],['restart_archived','flexible','upper',true]]);
    const v=a.renderVals();
    assert.equal(v.st.s4,true);
    assert.equal(v.rsT,'Restart SekuFit from week 1?');
    assert.match(v.rsRows[0].v,/whole original program from week 1 \(12 weeks\) on the current engine/);
    assert.equal(v.rsRows[1].v,'kept in your library · every workout kept');
});
test('a plan made on the current engine keeps the ordinary restart',async()=>{
    const calls=[],a=new OptimizeRefreshAdapter({session:sessionFor(calls),screen:{...screen,hasArchivedLoadReference:false},params:{},refresh:async()=>screen});
    a.mount();await settle();
    assert.equal(calls.length,0,'no review until a choice is made');
    await a.review('restart');
    assert.equal(calls[0].operation,'restart');
});
test('Plan › Optimize opens on the optimize review and changes nothing by itself',async()=>{
    const calls=[],a=new OptimizeRefreshAdapter({session:sessionFor(calls),screen:{...screen,hasArchivedLoadReference:false},params:{optimize:'1'},refresh:async()=>screen});
    a.mount();await settle();
    assert.deepEqual(calls.map(c=>c.operation),['optimize']);
    assert.equal(a.renderVals().st.s1,true,'waits on the review for approval');
});
test('an unchanged review never offers Undo, which would reverse an earlier change',async()=>{
    const session={reviewReconstruction:async()=>({status:'operation_unchanged',reason:'NO_EXECUTABLE_OR_POLICY_CHANGE'})};
    const a=new OptimizeRefreshAdapter({session,screen:{...screen,hasArchivedLoadReference:false},params:{optimize:'1'},refresh:async()=>screen});
    a.mount();await settle();
    const v=a.renderVals();
    assert.equal(v.st.s3,false,'the done screen with Undo stays closed');assert.equal(v.st.s0,true);
    assert.match(v.toast,/No changes needed/);
});
test('a program from the old app says what to do when it cannot be optimized',async()=>{
    const session={reviewReconstruction:async()=>({status:'operation_unresolved',reason:'SAVED_CONSTRUCTION_REVIEW_REQUIRED'})};
    const a=new OptimizeRefreshAdapter({session,screen:{...screen,hasArchivedLoadReference:false},params:{optimize:'1'},refresh:async()=>screen});
    a.mount();await settle();
    assert.match(a.renderVals().toast,/came from the old app.*A new program can/);
});
