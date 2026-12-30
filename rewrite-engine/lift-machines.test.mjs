import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {keepMachines} from './lift-machines.mjs';

const CHOICES={name:'Machines',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:0,
    equipment:['bench','dumbbell','machine','cable'],musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:false,automaticPairing:'none',strengthStyle:'top_backoff',split:'upper_lower',count:4,
    phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]};
const caller=e=>async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
const GYM={id:'home',label:'Gym',unit:'lb',equipment:['bench','dumbbell','machine','cable'],dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cables',kind:'cable',label:'Cable station',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','d_handle','single_handle','lat_bar','v_bar']},
        {id:'leg_ext',kind:'machine',label:'Leg extension',minimum:10,maximum:250,increment:10,exerciseIds:['leg_extension']}]};
const clock=()=>{let t=Date.UTC(2026,11,14,15);return ()=>t+=200;};

test('a lift\'s machines: added, picked, renamed and taken out, and kept when the gym is set up again',{timeout:120000},async()=>{
    const call=caller(await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:clock()}));
    assert.equal((await call('registerHostGym',GYM)).status,'gym_registered');
    const q={exerciseId:'leg_extension'};
    const v=await call('liftMachines',q);
    assert.ok(v.can);assert.deepEqual(v.machines.map(m=>[m.label,m.using,m.own,m.text]),[['Leg extension',true,false,'10–250 lb, 10 lb steps']]);
    assert.equal((await call('liftMachines',{exerciseId:'db_curl'})).can,false);
    assert.equal((await call('saveLiftMachine',{...q,label:'leg EXTENSION'})).reason,'MACHINE_NAME_TAKEN');
    assert.equal((await call('saveLiftMachine',{...q,label:' '})).reason,'MACHINE_NAME_REQUIRED');
    assert.equal((await call('saveLiftMachine',{...q,label:'B',weights:{minimum:50,maximum:20,increment:5}})).reason,'MACHINE_WEIGHTS_REQUIRED');
    const added=await call('saveLiftMachine',{...q,label:'Matrix',weights:{minimum:15,maximum:300,increment:15}});
    assert.deepEqual(added.machines.map(m=>[m.label,m.using,m.own]),[['Matrix',true,true],['Leg extension',false,false]]);
    const id=added.machines[0].id;
    const renamed=await call('saveLiftMachine',{...q,machineId:id,label:'Matrix by the window',weights:{minimum:15,maximum:285,increment:15}});
    assert.equal(renamed.machines[0].text,'15–285 lb, 15 lb steps');
    // Gym setup saved again, now without that station: the lifter's own machine stays in use.
    assert.equal((await call('registerHostGym',{...GYM,stations:GYM.stations.slice(0,1)})).status,'gym_registered');
    assert.deepEqual((await call('liftMachines',q)).machines.map(m=>m.label),['Matrix by the window']);
    assert.equal((await call('removeLiftMachine',{...q,machineId:id})).reason,'ONLY_MACHINE');
    assert.equal((await call('registerHostGym',GYM)).status,'gym_registered');
    assert.deepEqual((await call('liftMachines',q)).machines.map(m=>[m.label,m.using]),[['Matrix by the window',true],['Leg extension',false]]);
    assert.deepEqual((await call('useLiftMachine',{...q,machineId:'leg_ext'})).machines.map(m=>m.label),['Leg extension','Matrix by the window']);
    assert.deepEqual((await call('removeLiftMachine',{...q,machineId:id})).machines.map(m=>m.label),['Leg extension']);
    // A machine lift the gym has no weights for gets its first machine the same way.
    const first=await call('saveLiftMachine',{exerciseId:'preacher_curl',label:'Plate loaded'});
    assert.deepEqual(first.machines.map(m=>[m.label,m.text]),[['Plate loaded','10–300 lb, 10 lb steps']]);
    assert.equal((await call('registerHostGym',GYM)).unchanged,true,'setting the same gym again changes nothing');
});

test('each machine keeps its own weights and records',{timeout:240000},async()=>{
    const call=caller(await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:clock()}));
    await call('registerHostGym',GYM);
    assert.equal((await call('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    const start=async load=>call('startQuickWorkout',{lifts:[{exerciseId:'leg_extension',sets:3,reps:10,rir:2}]});
    const setsOf=w=>w.exercises.find(x=>x.exerciseId==='leg_extension').sets;
    let w=await start();
    w=await call('logSet',{rowId:setsOf(w)[0].rowId,load:100,reps:10,rir:2});assert.equal(w.status,'workout_ready',JSON.stringify(w));
    // A machine can be added while the lift is being done; the open workout stays on its own.
    const b=(await call('saveLiftMachine',{exerciseId:'leg_extension',label:'B',weights:{minimum:5,maximum:200,increment:5}})).machines[0].id;
    w=await call('logSet',{rowId:setsOf(w)[1].rowId,load:90,reps:10,rir:2});assert.equal(w.status,'workout_ready',JSON.stringify(w));
    assert.equal((await call('finishWorkout')).status,'workout_finished');
    w=await start();w=await call('logSet',{rowId:setsOf(w)[0].rowId,load:65,reps:10,rir:2});assert.equal(w.status,'workout_ready',JSON.stringify(w));
    assert.equal((await call('finishWorkout')).status,'workout_finished');
    const s=await call('read'),all=await call('readPerformanceDashboard',{workspaceRevision:s.workspaceRevision});
    const heavy={};for(const x of all.scopes.filter(x=>x.exerciseId==='leg_extension'))
        heavy[x.equipmentLabels.equipmentLabel]=(await call('readPerformanceDashboard',{workspaceRevision:s.workspaceRevision,scope:x.id})).records.heaviestLoad.value/100;
    assert.deepEqual(heavy,{'Leg extension':100,B:65});
    assert.ok(b.startsWith('own:'));
});

test('setting up a gym again never loses a machine history points to',()=>{
    const v=(id,active=true,attachments=['none'])=>({id,label:id,stockId:'s',active,attachments,defaultAttachmentId:attachments[0]});
    const prior={stocks:[{id:'s'},{id:'old'}],movements:[{exerciseId:'a',defaultId:'own:1',variants:[v('x',true,['rope','v_bar']),v('own:1')]},{exerciseId:'gone',defaultId:'x',variants:[v('x')]}]};
    const g=keepMachines({stocks:[{id:'s'}],movements:[{exerciseId:'a',defaultId:'y',variants:[v('y'),v('x',true,['rope'])]}]},prior);
    assert.deepEqual(g.stocks.map(s=>s.id),['s','old']);
    const a=g.movements[0];assert.equal(a.defaultId,'own:1');assert.deepEqual(a.variants.map(x=>[x.id,x.active]),[['y',true],['x',true],['own:1',true]]);
    assert.deepEqual(a.variants[1].attachments,['rope','v_bar'],'a grip history uses stays known');
    assert.deepEqual([g.movements[1].defaultId,g.movements[1].variants[0].active],[null,false]);
});

test('a plan\'s next workout is on the machine picked for the lift',{timeout:240000},async()=>{
    const call=caller(await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:clock()}));
    await call('registerHostGym',{...GYM,stations:[...GYM.stations,{id:'row',kind:'machine',label:'Row A',minimum:10,maximum:250,increment:10,exerciseIds:['chest_supported_row','machine_row','lat_pulldown','leg_press','leg_curl','seated_leg_curl','lying_leg_curl']},
        // Dec 30: the first Upper day has no leg extension now; its reverse pec deck is on a machine of its own.
        {id:'rear',kind:'machine',label:'Rear delt',minimum:10,maximum:250,increment:10,exerciseIds:['rear_delt_fly']}]});
    assert.equal((await call('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    const next=(await call('read')).view.nextSession.session.exercises,machines={};
    for(const x of next)machines[x.exerciseId]=(await call('liftMachines',{exerciseId:x.exerciseId})).machines;
    const lift=next.find(x=>machines[x.exerciseId].length),bare=next.find(x=>x.exerciseId==='machine_press');
    assert.ok(lift&&bare&&!machines.machine_press.length,JSON.stringify(machines));
    // A lift the gym had no weights for gets its first machine, also when its plan is already made.
    const press=(await call('saveLiftMachine',{exerciseId:'machine_press',label:'Press'})).machines[0].id;
    const q={exerciseId:lift.exerciseId},before=machines[lift.exerciseId][0].id;
    const v=await call('saveLiftMachine',{...q,label:'Mine',weights:{minimum:5,maximum:300,increment:5}});assert.ok(v.machines,JSON.stringify(v));
    const w=await call('startWorkout');assert.equal(w.status,'workout_ready',JSON.stringify(w));
    const rows=async()=>(await call('read')).view.activeWorkout.rows.filter(r=>r.kind==='working'&&r.identity.exerciseId===lift.exerciseId);
    const mine=v.machines[0].id;
    assert.equal((await call('read')).view.activeWorkout.rows.find(r=>r.identity.exerciseId==='machine_press').identity.equipmentInstanceId,press);
    assert.ok((await rows()).every(r=>r.identity.equipmentInstanceId===mine));
    // Its first session finds the weights, so that one stays on its machine.
    assert.match((await call('useLiftMachine',{...q,machineId:before,load:50})).reason,/FIRST_EXPOSURE/);
    let live=w;
    for(let day=0;day<5;day++){
        for(const x of live.exercises)for(const set of x.sets){
            const r=await call('logSet',{rowId:set.rowId,load:50,reps:set.reps??10,rir:2});assert.equal(r.status,'workout_ready',x.exerciseId+JSON.stringify(r).slice(0,300));}
        assert.equal((await call('finishWorkout')).status,'workout_finished');
        live=await call('startWorkout');assert.equal(live.status,'workout_ready',JSON.stringify(live));
        if(live.exercises.some(x=>x.exerciseId===lift.exerciseId))break;
    }
    // The machine is taken today, so today goes to the other one: no history there, so it asks what to start with.
    assert.equal((await call('useLiftMachine',{...q,machineId:before})).reason,'NEEDS_WEIGHT');
    const r=await call('useLiftMachine',{...q,machineId:before,load:50});
    assert.equal(r.switched,before,JSON.stringify(r));
    assert.ok((await rows()).every(r=>r.identity.equipmentInstanceId===before&&r.target.load===50));
    assert.equal(r.machines[0].id,mine,'only today: the next workout is on the picked one');
});
