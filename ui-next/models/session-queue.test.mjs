import test from 'node:test';
import assert from 'node:assert/strict';
import {queueSession} from './session-queue.mjs';

// Behaves like the real session: one command at a time, anything else refused.
function fake(){
    let busy=false,revision=1;const log=[];
    const one=(name,fn)=>async(...a)=>{if(busy)return {status:'training_unresolved',reason:'TRAINING_COMMAND_PENDING'};busy=true;log.push(name);await new Promise(r=>setTimeout(r,5));busy=false;return fn(...a);};
    const view=name=>one(name,({workspaceRevision}={})=>workspaceRevision===revision?{status:'ready',name,revision}:{status:'training_unresolved',reason:'VIEW_STALE'});
    return Object.freeze({log,read:one('read',()=>({status:'training_screen_ready',workspaceRevision:revision})),lastRead:()=>({selectedPlanId:'p'}),
        readHistory:view('readHistory'),readGymDashboard:view('readGymDashboard'),readProfileDashboard:view('readProfileDashboard'),
        readPlanUndo:view('readPlanUndo'),log_set:one('log_set',()=>{revision++;return {status:'training_ready'};}),
        elsewhere:()=>{revision++;},broken:one('broken',()=>{throw Error('x');}),invalidateStartReview:()=>'now',setting:3});
}
test('calls made together all succeed, once each, with nothing refused',async()=>{
    const s=fake(),q=queueSession(s),a={workspaceRevision:1};
    const r=await Promise.all([q.read(),q.readHistory(a),q.readGymDashboard(a),q.readProfileDashboard(a),q.readHistory(a),q.read()]);
    assert.ok(r.every(x=>x.reason===undefined),JSON.stringify(r));
    assert.deepEqual(s.log,['read','readHistory','readGymDashboard','readProfileDashboard']);
    await q.readHistory(a);assert.equal(s.log.length,4,'the second visit asks nothing');
    await q.readHistory({...a,limit:5});assert.equal(s.log.length,5,'another question is asked');
});
test('a change is read again; a refused read is never kept',async()=>{
    const s=fake(),q=queueSession(s);await q.read();await q.readHistory({workspaceRevision:1});await q.log_set();
    assert.equal((await q.read()).workspaceRevision,2);
    assert.equal((await q.readHistory({workspaceRevision:1})).reason,'VIEW_STALE');
    assert.equal((await q.readHistory({workspaceRevision:2})).revision,2);
    const n=s.log.length;await q.readPlanUndo({workspaceRevision:2});await q.readPlanUndo({workspaceRevision:2});assert.equal(s.log.length,n+2,'only the dashboards are kept');
});
test('what the athlete does goes ahead of what a screen reads, and reading ahead goes last',async()=>{
    const s=fake(),q=queueSession(s),a={workspaceRevision:1};
    const all=[q.read(),q.ahead.readGymDashboard(a),q.readHistory(a),q.log_set()];await Promise.all(all);
    assert.deepEqual(s.log,['read','log_set','readHistory','readGymDashboard']);
    assert.equal((await q.ahead.log_set()).reason,'READ_AHEAD_ONLY');
});
test('an error reaches its caller only, and the rest goes on',async()=>{
    const s=fake(),q=queueSession(s);const bad=q.broken().catch(e=>e.message),ok=q.read();
    // The fake stays busy after a throw only if it never cleared; it clears first.
    assert.equal(await bad,'x');assert.equal((await ok).status,'training_screen_ready');
    assert.equal(q.invalidateStartReview(),'now');assert.equal(q.setting,3);assert.equal(q.readHistory,q.readHistory);
});
test('the day changing asks again',async()=>{
    let day='a';const s=fake(),q=queueSession(s,{today:()=>day});await q.read();await q.readHistory({workspaceRevision:1});
    day='b';await q.read();await q.readHistory({workspaceRevision:1});assert.equal(s.log.length,4);
});
test('data changed outside this window: the first stale answer clears what is remembered',async()=>{
    const s=fake(),q=queueSession(s);assert.equal((await q.read()).workspaceRevision,1);await q.readHistory({workspaceRevision:1});
    s.elsewhere();assert.equal((await q.read({fresh:true})).workspaceRevision,2,'a refresh always reads');s.elsewhere();
    assert.equal((await q.readGymDashboard({workspaceRevision:1})).reason,'VIEW_STALE');
    assert.equal((await q.read()).workspaceRevision,3);assert.equal((await q.readHistory({workspaceRevision:3})).revision,3);
});
test('moving between screens checks the remembered screen last, and notices a change made elsewhere',async()=>{
    const s=fake(),q=queueSession(s);await q.read();s.elsewhere();
    const check=q.read({check:true}),same=q.read({check:true}),view=q.readPlanUndo({workspaceRevision:2});
    assert.equal((await q.read()).workspaceRevision,1,'at once');await view;
    assert.equal((await check).workspaceRevision,2);assert.equal((await same).workspaceRevision,2);
    assert.deepEqual(s.log.slice(1),['readPlanUndo','read'],'the screen first, then one check');
    assert.equal((await q.read()).workspaceRevision,2);assert.equal(s.log.length,3);
});

test('an automatic copy can be made ahead, and changes nothing',async()=>{
    let reads=0;const asked=[];
    const q=queueSession({read:async()=>({status:'training_screen_ready',workspaceRevision:4}),readHistory:async()=>({status:'history_ready',n:++reads}),
        exportBackup:async a=>{asked.push(a);return {status:'encrypted_backup_ready'};}});
    await q.readHistory({workspaceRevision:4});
    assert.equal((await q.ahead.exportBackup({workspaceRevision:4,password:'x'})).status,'encrypted_backup_ready');
    assert.deepEqual(asked,[{workspaceRevision:4,password:'x'}]);
    assert.equal((await q.readHistory({workspaceRevision:4})).n,1,'what a screen read is still remembered');
});
