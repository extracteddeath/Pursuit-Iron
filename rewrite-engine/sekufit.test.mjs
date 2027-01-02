import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {randomUUID} from 'node:crypto';
import {createMemoryWorkspaceStore} from './shared-host.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {prescription,priorities,nextSet,createCycle,advance,catalog} from './sekufit.mjs';

const config={max:{back_squat:400,barbell_bench:200,conventional_deadlift:500,barbell_ohp:100},step:2.5};
const date='2027-01-01';
function record(r){
    return {type:'log',load:r.load??100,reps:r.hi,rir:r.rir[0]??0,speed:true,extension:{load:10,reps:5}};
}
test('18 weeks, conditional sets, final extensions, uneven pairs and deloads',()=>{
    for(let w=1;w<=18;w++){
        const rows=Array.from({length:w===18?2:5},(_,d)=>prescription(w,d,{recovered:w<11?priorities(d):[]}).out).flat();
        assert.equal(rows.length,[135,135,140,140,67,135,140,140,140,67,76,76,76,76,76,34,22,20][w-1]);
        for(const r of rows){
            assert.ok(catalog.has(r.id));
            if(r.amp)assert.equal(r.n,r.sets);
        }
        assert.equal(rows.filter(r=>r.amp==='partials').length,w>=6&&w<=9?6:0);
        assert.equal(rows.filter(r=>r.amp==='drop').length,w>=6&&w<=9?5:0);
    }
    assert.deepEqual(prescription(6,2).out.filter(r=>r.pair==='A').map(r=>r.id),['cable_fly','cable-serratus-punch','cable_fly','cable-serratus-punch','cable-serratus-punch']);
    assert.equal(prescription(3,0,{recovered:priorities(0),fatigue:true}).out.length,30);
});
test('work through the entire guide, including all singles, back-offs, rest gate and PR attempts',()=>{
    let s=createCycle(config),count=0;
    while(s.week<=18){
        const testDay=s.week===18&&s.day===1;
        if(testDay)assert.throws(()=>advance(s,{type:'start'},'2027-01-03'),/rest days/);
        const today=testDay?'2027-01-04':date;
        s=advance(s,{type:'start',single:true,recovered:s.week<=10?priorities(s.day):[]},today);
        let r;
        while((r=nextSet(s))){
            if(r.mode==='backoff'){
                const source=s.active.logs.findLast(l=>l.mode==='wave');
                assert.equal(r.load,Math.round(source.load*(r.id==='paused-deadlift'?.875:.9)/2.5)*2.5);
            }
            if(r.mode==='primer')assert.equal(r.load,config.max[r.id]*(r.id==='conventional_deadlift'?.70:.725));
            if(r.mode==='test'&&r.n===3)assert.ok(r.load>config.max[r.id]);
            s=advance(s,record(r),today);count++;
        }
        s=advance(s,{type:'finish'},today);
    }
    assert.equal(s.history.length,87);
    assert.equal(s.history.flatMap(x=>x.logs).filter(l=>l.mode==='single').length,12);
    assert.equal(count,135*8+25+134+76*5+12+34+22+20);
});
test('save, log, reopen after every set, finish, reject stale writes and retain the trained workspace',async()=>{
    const fixture=gunzipSync(readFileSync(new URL('./fixtures/plan-1189/c6-trained.json.gz',import.meta.url))).toString();
    let store,session;
    async function open(raw){
        store=await createMemoryWorkspaceStore(raw,()=>{});
        session=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>date,newId:randomUUID,clock:()=>({})});
        return session.cycleCommand();
    }
    let v=await open(fixture);
    const before=await store.read();
    async function act(action){
        const r=await session.cycleCommand({...action,revision:v.revision});
        assert.equal(r.status,'cycle_ready',r.reason);
        v=await open(store.raw());
        assert.deepEqual(v.cycle,r.cycle);
    }
    await act({type:'create',config});
    assert.equal((await session.read()).sekuFit.week,1);
    await act({type:'start'});
    const raw=store.raw();
    assert.match((await session.cycleCommand({type:'log',revision:v.revision-1})).reason,/changed/);
    assert.equal(store.raw(),raw);
    await act(record(nextSet(v.cycle)));
    await act({type:'undo'});
    while(nextSet(v.cycle))await act(record(nextSet(v.cycle)));
    await act({type:'finish'});
    assert.equal(v.cycle.history[0].logs.length,30);
    const summary=(await session.read()).sekuFit;
    assert.equal(summary.sessions[0].sets,30);
    assert.equal(summary.sessions[0].label,'Upper');
    assert.equal(summary.active,false);
    const after=await store.read();
    assert.deepEqual(after.finishedWorkouts,before.finishedWorkouts);
    assert.deepEqual(after.plans.map(p=>p.weeks),before.plans.map(p=>p.weeks));
});
test('each set progresses independently on compounds, but isolation waits for the entire lift',()=>{
    const prior={week:1,day:0,logs:[8,6,5].map((reps,i)=>({id:'back_squat',mode:'dynamic',load:275,n:i+1,reps}))};
    const s={...createCycle({...config,step:5}),week:2,history:[prior],
        active:{logs:[],out:[1,2,3].map(n=>({id:'back_squat',mode:'dynamic',n,hi:8}))}};
    const loads=()=>s.active.out.map((_,i)=>nextSet({...s,active:{...s.active,logs:Array(i).fill({})}}).load);
    assert.deepEqual(loads(),[280,275,275]);
    for(const x of [...prior.logs,...s.active.out])Object.assign(x,{mode:'double',id:'inc-curl'});
    assert.deepEqual(loads(),[275,275,275]);
    for(const l of prior.logs)l.reps=8;
    assert.deepEqual(loads(),[280,280,280]);
    s.active.fatigue=true;
    assert.deepEqual(loads(),[275,275,275]);
});
test('strength wave holds a slow or missed exposure, and the two speed days are optional',()=>{
    const s={...createCycle(config),week:12,history:[{week:11,day:0,logs:[{id:'barbell_bench',mode:'wave',load:155,speed:false,rir:3,target:3,reps:5,lo:5}]}]};
    const load=()=>nextSet(advance(s,{type:'start'},date)).load;
    assert.equal(load(),155);
    const l=s.history[0].logs[0];
    l.speed=true;l.rir=1;assert.equal(load(),155);
    l.rir=3;assert.equal(load(),157.5);
    for(const week of [16,17]){
        const ready={...s,day:4,week};
        assert.throws(()=>advance(ready,{type:'start',fatigue:true},date),/Skip speed/);
        assert.equal(advance(ready,{type:'rest'},date).week,week+1);
    }
    assert.throws(()=>advance(s,{type:'rest'},date));
});
test('drop loads must decrease, extensions never replace the working set',()=>{
    let s=advance({...createCycle(),week:6,day:2},{type:'start'},date);
    while(nextSet(s).amp!=='drop')s=advance(s,record(nextSet(s)),date);
    const r=nextSet(s);
    assert.equal(r.n,r.sets);
    assert.throws(()=>advance(s,{...record(r),extension:{reps:8,load:110}},date));
    s=advance(s,record(r),date);
    assert.equal(s.active.logs.at(-1).load,100);
    assert.equal(s.active.logs.at(-1).extension.load,10);
});
