import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {randomBytes} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {decodeWorkspace} from '../rewrite-engine/shared-host.mjs';

import {nextSet,available} from '../rewrite-engine/sekufit.mjs';

for(const taper of [false,true])test('Android shared bundle: manual authoring and 18 weeks, taper='+taper,{timeout:900000},async()=>{
    const dir=mkdtempSync(join(tmpdir(),'pi-cycle-')),out=join(dir,'bundle.js');
    let code;
    try{
        execFileSync(process.execPath,[new URL('../scripts/build-shared-engine.mjs',import.meta.url).pathname,out,'--minify']);
        code=readFileSync(out,'utf8');
    }finally{rmSync(dir,{recursive:true,force:true});}
    const entropy=()=>randomBytes(32).toString('hex');
    let raw=null,E,date=Date.UTC(2027,0,1);
    async function reopen(){
        const ctx=vm.createContext({});
        vm.runInContext('delete Array.prototype.findLast;delete Array.prototype.findLastIndex;',ctx);
        vm.runInContext(code,ctx,{filename:'bundle.js'});
        E=ctx.PursuitEngine;
        const r=JSON.parse(await E.open(raw,entropy(),new Date(date).toISOString().slice(0,10)));
        assert.ok(r.methods?.includes('sekuFit'),r.message);raw=r.saved??raw;
    }
    async function call(k,v){
        const r=JSON.parse(await E.call(k,JSON.stringify(v),entropy()));
        assert.ok(!r.error,r.message??r.error);
        raw=r.saved??raw;
        return r.result;
    }
    await reopen();
    const draft={name:'Mine',weeks:4,goal:'both',deload:true,days:[{label:'Upper',lifts:[{
        exerciseId:'barbell_bench',sets:4,reps:[7,9],method:'double',rir:2,rest:165,withNext:false}]}]};
    const guide=await call('handGuidance',{draft,exerciseId:'back_squat'});
    assert.equal(guide.lift.method,'dynamic');
    assert.ok(guide.suggestions.length>0);
    draft.days[0].lifts.push(guide.lift);
    const saved=await call('saveHandProgram',draft);
    assert.equal(saved.status,'hand_program_saved',saved.reason);
    const original=(await decodeWorkspace(raw)).workspace;
    const row=original.plans[0].weeks[0].sessions[0].exercises[0];
    assert.deepEqual([row.sets,row.prescription.restSeconds,row.prescription.progressionMethod],[4,165,'double']);
    let view;
    async function act(type,data={}){
        view=await call('sekuFit',{type,revision:view?.revision,...data});
        assert.equal(view.status,'cycle_ready',view.reason);
    }
    await act('read');
    assert.equal(view.stage,'template');
    await act('create',{config:{unit:'kg',step:2.5,max:taper?{}:{barbell_bench:225,back_squat:315,conventional_deadlift:405,barbell_ohp:135}}});
    let count=0;
    for(let i=0;i<87;i++){
        const {week,day}=view;
        assert.equal(week,Math.floor(i/5)+1);
        assert.equal(day,i%5);
        assert.equal(view.waitDays,0);
        if(taper&&view.optional){
            if(week===17)assert.equal(view.canStart,false);
            await act('rest');
        }else{
            const choices={single:true,recovered:view.priorities,extra:taper&&week===17&&day<3?available(week,day).slice(1).map(x=>x[0]):[]};
            await act('read',{choices});
            const total=view.total;
            await act('start',choices);
            assert.equal(view.total,total);
            const cycle=structuredClone((await decodeWorkspace(raw)).workspace.sekuFit);
            for(let j=0;j<total;j++){
                if(i===0&&j===3){await reopen();await act('read');assert.equal(view.set.name,'Pec Deck');}
                const r=nextSet(cycle);
                assert.deepEqual(view.set,{...JSON.parse(JSON.stringify(r)),name:view.set.name});
                assert.ok(view.set.name);
                if(week>=16&&(r.pct||r.mode==='test')){
                    assert.ok(r.load>0);
                    const target=view.targets[r.id];
                    assert.match(target.source,taper?/^Week /:/^Manual max$/);
                    if(r.mode==='test')assert.equal(r.load,[target.opener,target.second,target.third][r.n-1]);
                    if(r.mode==='primer')assert.equal(r.load,target.primer);
                }
                const log={reps:r.hi,rir:r.rir[0]??0,load:r.load??50,speed:true,extension:{reps:4,load:25}};
                await act('log',log);
                if(!count){await act('undo');assert.equal(view.logged,0);await act('log',log);}
                cycle.active.logs.push({...log,id:r.id,mode:r.mode});
                count++;
            }
            assert.equal(view.stage,'finish');
            await act('finish');
            if(i===85){
                // Two full rest days means the first eligible test date is primer + 3.
                const primer=date;
                for(let offset=0;offset<3;offset++){
                    date=primer+offset*86400000;
                    await reopen();await act('read');
                    assert.equal(view.waitDays,3-offset);
                    const early=JSON.parse(await E.call('sekuFit',JSON.stringify({type:'start',revision:view.revision}),entropy()));
                    assert.match(early.result.reason,/rest days/);
                    assert.ok(!early.saved);
                }
                date=primer;
            }
        }
        date+=(day===4||week===18?3:1)*86400000;
        await reopen();await act('read');
        if(day===4)console.log('week',week,count);
    }
    assert.equal(view.stage,'complete');
    assert.equal(view.attempts.length,12);
    await act('read',{history:true});
    assert.equal(view.history.filter(h=>h.logs.length).length,taper?85:87);
    assert.equal(count,taper?1701:1707);
    assert.equal(view.history.flatMap(h=>h.logs).length,count);
    const after=(await decodeWorkspace(raw)).workspace;
    assert.deepEqual(after.plans,original.plans);
    assert.deepEqual(after.finishedWorkouts,original.finishedWorkouts);
    assert.equal(after.sekuFit.history[0].logs.length,30);
});

test('guided program times survive save and reopen with a superset and a deload',async()=>{
    const {createSharedEngine}=await import('../rewrite-engine/shared-host.mjs');
    const {randomUUID:newId}=await import('node:crypto');
    const open=raw=>createSharedEngine({raw,newId,today:'2027-01-01'});
    let engine=await open(null);
    const call=async(m,arg={})=>JSON.parse(await engine.call(m,JSON.stringify(arg)));
    const draft={name:'Guided duration',goal:'both',weeks:2,deload:true,days:[{label:'Upper',lifts:[]}]};
    const bench=(await call('handGuidance',{draft,exerciseId:'barbell_bench'})).result.lift;
    draft.days[0].lifts.push(bench);
    const pair=['pec-deck','leg_extension'].map((exerciseId,i)=>({exerciseId,sets:3,reps:[10,15],rest:90,rir:2,method:'double',withNext:!i}));
    draft.days.push({label:'Pair',lifts:pair});
    const review=(await call('handProgramReview',draft)).result;
    assert.equal(review.ready,true);
    const saved=await call('saveHandProgram',draft);
    assert.equal(saved.result.status,'hand_program_saved');
    engine=await open(saved.saved);
    const weeks=(await call('planWeeks')).result.weeks;
    const expected=review.days.map(d=>d.minutes);
    assert.ok(expected.every(m=>m>0));
    assert.deepEqual(weeks[0].days.map(d=>d.minutes),expected);
    assert.deepEqual((await call('today')).result.days.map(d=>d.minutes),expected);
    assert.ok(weeks[2].days.every((d,i)=>d.minutes>0&&d.minutes<expected[i]));
});
