// Exercise all 87 sessions through the same commands used by the app.
// Synthetic workspace only. Reload from serialized bytes after every session.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createMemoryWorkspaceStore} from '../../rewrite-engine/shared-host.mjs';
import {createBrowserTrainingController} from '../../rewrite-engine/browser-training-controller.mjs';
import {createTrainingScreenSession} from '../../rewrite-engine/browser-training-screen.mjs';
import {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup} from '../../rewrite-engine/workspace-backup.mjs';
import {nextSet,priorities} from '../../rewrite-engine/sekufit.mjs';
import {queueSession} from '../models/session-queue.mjs';

let store=await createMemoryWorkspaceStore(null,()=>{}),view,session,date=Date.UTC(2027,0,1);
await store.initializeEmpty({accepted:true});
async function command(type,fields={}){
    const r=await session.cycleCommand({type,revision:view?.revision,...fields});
    assert.equal(r.status,'cycle_ready',type+' '+r.reason);
    view=r;
}
async function open(){
    store=await createMemoryWorkspaceStore(store.raw(),()=>{});
    session=queueSession(createTrainingScreenSession(createBrowserTrainingController(store),{
        today:()=>new Date(date).toISOString().slice(0,10),clock:()=>({}),newId:randomUUID}));
    const prev=view?.cycle;
    await command('read');
    if(prev)assert.deepEqual(view.cycle,prev);
}
await open();
await command('create',{config:{step:2.5,max:{barbell_bench:225,back_squat:315,conventional_deadlift:405,barbell_ohp:135}}});
let sets=0;
while(view.cycle.week<=18){
    const {week,day}=view.cycle;
    await command('start',{recovered:week<=10?priorities(day):[],single:true});
    let r;
    while((r=nextSet(view.cycle))){
        await command('log',{reps:r.hi,rir:r.rir[0]??0,load:r.load??50,speed:true,extension:{reps:4,load:25}});
        sets++;
    }
    await command('finish');
    date+=(day===4||week===18?3:1)*86400000;
    await open();
    if(day===4)console.log('Week',week,'completed',sets);
}
assert.equal(sets,1707);
assert.equal(view.cycle.history.length,87);
const password=randomUUID();
const saved=await createEncryptedWorkspaceBackup(await store.read(),password);
assert.equal(saved.status,'encrypted_backup_ready',saved.reason);
const verified=await verifyEncryptedWorkspaceBackup(saved.backup,password);
assert.equal(verified.status,'encrypted_backup_verified',verified.reason);
const target=await createMemoryWorkspaceStore(null,()=>{});
await target.initializeEmpty({accepted:true});
const dest=await target.read(),review=await reviewWorkspaceRestore(dest,saved.backup,password);
assert.equal(review.status,'workspace_restore_review',review.reason);
const safety=await createEncryptedWorkspaceBackup(dest,password);
const restored=await restoreWorkspaceBackup(target,{password,backup:saved.backup,review,
    approval:{accepted:true,fingerprint:review.approvalFingerprint},safetyBackup:safety.backup,safetyPassword:password});
assert.equal(restored.status,'workspace_restored',restored.reason);
assert.deepEqual((await target.read()).sekuFit,view.cycle);
console.log('87 sessions, 1707 logged sets, encrypted backup round trip passed.');
