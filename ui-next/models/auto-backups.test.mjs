// Automatic backups on the web, over the engine's real backup and restore.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine,createMemoryWorkspaceStore} from '../../rewrite-engine/shared-host.mjs';
import {createEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup} from '../../rewrite-engine/workspace-backup.mjs';
import {createAutoBackups,LAST_FILE_KEY} from './auto-backups.mjs';

const memory=()=>{const m=new Map();let full=0;return {full:n=>{full=n;},all:async()=>[...m.values()].map(({backup,password,...a})=>a),get:async id=>m.get(id)??null,
    put:async r=>{if(full-->0)throw Object.assign(new Error('full'),{name:'QuotaExceededError'});m.set(r.id,structuredClone(r));},remove:async ids=>{for(const id of ids)m.delete(id);}};};
async function phone(){
    let raw=null,clock=Date.parse('2026-12-20T15:00:00Z'),locked=false;
    const engine=await createSharedEngine({today:'2026-12-20',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await engine.call(m,a===undefined?null:JSON.stringify(a)));raw=r.saved??raw;assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    assert.equal((await call('createPlanFromDraft',{state:{kind:0,goal:0,exp:1,split:'upper_lower',days:4,len:60,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    const store=await createMemoryWorkspaceStore(raw,()=>{});
    const session={
        read:async()=>{const w=await store.read();return {status:'training_screen_ready',workspaceRevision:w.revision,selectionLocked:locked,library:w.plans};},
        readHistory:async()=>({allTotal:((await store.read()).finishedWorkouts??[]).length}),
        exportBackup:async({password})=>createEncryptedWorkspaceBackup(await store.read(),password),
        reviewRestore:async({backup,password})=>reviewWorkspaceRestore(await store.read(),backup,password),
        acceptRestore:async q=>restoreWorkspaceBackup(store,{...q,review:await reviewWorkspaceRestore(await store.read(),q.backup,q.password),approval:{accepted:q.accepted,fingerprint:q.fingerprint}})
    };
    const change=async f=>{const w=await store.read(),{fingerprint}=await import('../../rewrite-engine/plan-operations.mjs'),next=structuredClone(w);f(next);next.revision++;
        assert.equal(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},next),true);};
    return {session,store,change,lock:on=>{locked=on;}};
}

test('a copy a day, put back through the engine’s own review, with a way back',{timeout:120000},async()=>{
    const {session,store,change,lock}=await phone(),copies=memory(),kept=new Map();
    const storage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v)};
    let t=new Date(2026,11,20,9,0).getTime();
    const auto=createAutoBackups({copies,storage,now:()=>t});
    lock(true);assert.equal((await auto.keepToday(session)).status,'copy_not_due','never during a workout');lock(false);
    let seen=0;const stop=auto.watch(()=>seen++);
    assert.equal((await auto.keepToday(session)).status,'copy_made');
    assert.equal((await auto.keepToday(session)).status,'copy_not_due','nothing changed');assert.equal(seen,1,'an open list hears of a new copy');stop();
    const name=(await store.read()).plans[0].preferences.name??null;
    // The next day the program goes missing; yesterday's copy has it.
    t+=86400000;await change(w=>{w.plans[0].preferences={...w.plans[0].preferences,name:'Renamed'};});
    assert.equal((await auto.keepToday(session)).status,'copy_made');
    let v=await auto.list();
    assert.deepEqual(v.rows.map(r=>r.title.split(',')[0]),['Today','Yesterday']);
    assert.equal(v.file,'No backup file saved yet.');auto.fileSaved();assert.equal(kept.get(LAST_FILE_KEY),'2026-12-21');assert.equal((await auto.list()).file,'Last file saved today.');
    const look=await auto.review(session,v.rows[1].id);
    assert.equal(look.status,'copy_review',look.reason);
    t+=60000;const back=await auto.restore(session,look);
    assert.equal(back.status,'copy_restored',back.reason);
    assert.equal((await store.read()).plans[0].preferences.name??null,name);
    v=await auto.list();assert.match(v.rows[0].title,/^Before a restore · Today/);
    // And forward again to what was there before.
    t+=60000;const again=await auto.review(session,v.rows[0].id);assert.equal((await auto.restore(session,again)).status,'copy_restored');
    assert.equal((await store.read()).plans[0].preferences.name,'Renamed');
});
test('a full device drops the oldest copy, and says so when even that isn’t enough',{timeout:120000},async()=>{
    const {session,change}=await phone(),copies=memory();let t=new Date(2026,11,20,9,0).getTime();
    const auto=createAutoBackups({copies,storage:null,now:()=>t});
    for(let i=0;i<2;i++){await auto.keepToday(session);t+=86400000;await change(w=>{w.touched=i;});}
    copies.full(1);assert.equal((await auto.keepToday(session)).status,'copy_made');
    assert.equal((await copies.all()).length,2);
    t+=86400000;await change(w=>{w.touched=9;});copies.full(2);
    assert.equal((await auto.keepToday(session)).status,'copy_not_made');assert.match((await auto.list()).failed,/out of space/);
    assert.ok((await copies.all()).length>=1);
});
