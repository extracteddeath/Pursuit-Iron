import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppStorageOwnership} from '../modules/app-storage-ownership.js';

// Model the browser's asynchronous callback, including the interval
// after request() has started but before the actual lease is granted.
function deferredLocks(){
    const waiting=[];
    return {
        waiting,
        request(name,options,callback){
            assert.equal(name,'pursuit-iron:wpb-storage');
            assert.deepEqual(options,{mode:'exclusive',ifAvailable:true});
            return new Promise((resolve,reject)=>{
                waiting.push(lock=>Promise.resolve().then(()=>callback(lock)).then(resolve,reject));
            });
        },
        grant(lock={name:'pursuit-iron:wpb-storage'}){
            assert.ok(waiting.length);
            return waiting.shift()(lock);
        }
    };
}
test('release before pending storage grant cannot deadlock or resurrect write ownership',async()=>{
    const locks=deferredLocks(),owner=createAppStorageOwnership(locks);
    owner.require();
    const first=owner.acquire();
    const outcome=first.then(()=>null,e=>e.code);
    assert.equal(owner.writable(),false);
    const closing=owner.release();
    const next=owner.acquire();
    assert.equal(locks.waiting.length,1,'reacquire waits until cancellation settles');
    await locks.grant();
    await closing;
    assert.equal(await outcome,'APP_STORAGE_ACQUIRE_CANCELLED');
    assert.equal(owner.writable(),false);
    assert.equal(locks.waiting.length,1);
    const held=locks.grant();
    await next;
    assert.equal(owner.writable(),true);
    const released=owner.release();
    assert.equal(owner.writable(),false,'writes disabled synchronously');
    await released;
    await held;
});
test('authority change before lock grant refuses acquisition and leaves no hold',async()=>{
    const locks=deferredLocks();
    let allowed=true;
    const owner=createAppStorageOwnership(locks,{authorityAvailable:()=>allowed});
    const first=owner.acquire(),outcome=first.then(()=>null,e=>e.code);
    allowed=false;
    await locks.grant();
    assert.equal(await outcome,'APP_ENGINE_AUTHORITY_FENCED');
    assert.equal(owner.writable(),false);
    await owner.release();
    allowed=true;
    const retry=owner.acquire(),held=locks.grant();
    await retry;
    assert.equal(owner.writable(),true);
    await owner.release();await held;
});
