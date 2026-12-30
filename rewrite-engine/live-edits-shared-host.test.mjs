// Planner register I32: every live edit both apps use goes through the same
// shared host. Each edit and its Undo is applied, then the saved workspace is
// reopened in a second engine (the other app) and must show the same rows.
// After all Undos the workout is back to its issued rows, and the finished
// receipts keep the issued positions and set counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
const rowsOf=a=>a.rows.map(r=>({id:r.id,slot:r.identity.slotId,ex:r.identity.exerciseId,kind:r.kind,status:r.status,target:r.target}));
test('live edits and their Undo match after reopening on the other app',{timeout:900000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z'),raw=null;
    const opts={today:'2026-12-14',newId:randomUUID,now:()=>clock};
    const e=await createSharedEngine(opts);
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    const c=await call('createPlanFromChoices',{name:'L',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:120,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:true,includeWarmups:false,
        automaticPairing:'none',strengthStyle:'straight_curve',split:'full_body',count:3,excludedExerciseIds:[],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]});
    assert.equal(c.status,'transaction_committed',JSON.stringify(c).slice(0,300));
    for(let n=0;n<3;n++){
        const ex=(await call('read')).view.nextSession.session.exercises;
        const r=await call('recordWorkout',{exercises:ex.map(x=>({slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
            load:x.prescription.loadingMode==='external_load'?100:0,reps:x.prescription.reps[0],rir:2}))}))});
        assert.equal(r.status,'workout_recorded');clock+=26*3600000;
    }
    let s=await call('read');
    assert.equal((await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]})).status,'workout_start_review');
    await call('acceptStart',{});
    const active=async()=>{s=await call('read');return s.view.activeWorkout;};
    const other=async()=>{clock+=1000;const o=await createSharedEngine({...opts,raw});
        const r=JSON.parse(await o.call('read',null)).result;return r.view.activeWorkout;};
    const same=async(label)=>{const a=await active(),b=await other();
        assert.deepEqual(rowsOf(b),rowsOf(a),label+': the other app shows the same rows');
        assert.equal(b.revision,a.revision,label);return a;};
    const ev=async(type,extra)=>{clock+=5000;const a=await active();
        return call('event',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,type,...extra});};
    const ok=(r,label)=>assert.equal(r?.status,'training_ready',label+' '+JSON.stringify(r).slice(0,300));
    let a=await same('issued');const issued=rowsOf(a);
    const slots=[...new Set(a.rows.map(r=>r.identity.slotId))];
    const done=[];
    // 1. Warm-up: add a manual ramp set before the first working set, then remove it.
    for(const slot of slots){
        const w=a.rows.find(r=>r.identity.slotId===slot&&r.kind==='working');
        if(!(w.target.load>20))continue;
        const r=await ev('edit_manual_warmup',{warmupChange:{action:'add',slotId:slot,target:{load:Math.round(w.target.load*0.5/5)*5,reps:8,rir:null,restSeconds:60,unit:w.target.unit}}});
        if(r.status!=='training_ready')continue;
        a=await same('warm-up added');
        const add=a.rows.find(x=>x.identity.slotId===slot&&x.manualWarmup);
        assert.ok(add&&a.rows.indexOf(add)<a.rows.findIndex(x=>x.identity.slotId===slot&&x.kind==='working'),'warm-up sits before the first working set');
        ok(await ev('edit_manual_warmup',{warmupChange:{action:'remove',slotId:slot,rowId:add.id}}),'warm-up removed');
        a=await same('warm-up removed');done.push('warmup');break;
    }
    // 2. Order: move a lift down one place, then back.
    const orderOf=a=>[...new Set(a.rows.map(r=>r.identity.slotId))];
    for(const slot of slots.slice(0,-1)){
        const r=await ev('reorder_live_exercises',{exerciseOrder:{slotId:slot,direction:1}});
        if(r.status!=='training_ready')continue;
        a=await same('moved');const o=orderOf(a),i=slots.indexOf(slot);
        assert.deepEqual(o.slice(i,i+2),[slots[i+1],slot],'positions swap');
        ok(await ev('reorder_live_exercises',{exerciseOrder:{slotId:slot,direction:-1}}),'moved back');
        a=await same('moved back');assert.deepEqual(orderOf(a),slots);done.push('order');break;
    }
    // 3. Omission: leave a lift out today, then put it back.
    for(const slot of slots){
        const r=await ev('edit_live_roster',{rosterChange:{action:'omit',slotId:slot}});
        if(r.status!=='training_ready')continue;
        a=await same('omitted');
        assert.ok(a.rows.filter(x=>x.identity.slotId===slot&&x.kind==='working').every(x=>x.status==='skipped'));
        // A lift left out closes its own swap, not the others'.
        const at={workspaceRevision:s.workspaceRevision,workoutRevision:a.revision};
        assert.equal((await call('readLiveSubstitutionOptions',{...at,sourceSlotId:slot})).reason,'LIVE_SUBSTITUTION_PROTECTED_SLOT');
        assert.equal((await call('readLiveSubstitutionOptions',{...at,sourceSlotId:slots.find(x=>x!==slot)})).status,'live_substitution_options_ready');
        ok(await ev('edit_live_roster',{rosterChange:{action:'restore',slotId:slot}}),'restored');
        a=await same('restored');done.push('omission');break;
    }
    // 5. Pairing: alternate two neighbours, then Undo.
    for(const slot of slots.slice(0,-1)){
        const r=await ev('edit_live_sequence',{sequenceChange:{slotId:slot,action:'add_superset'}});
        if(r.status!=='training_ready')continue;
        a=await same('paired');const g=a.executionGroups.at(-1);assert.ok(g?.optionIds.includes(slot));
        ok(await ev('edit_live_sequence',{sequenceChange:{slotId:slot,action:'undo_change',sourceEventId:a.events.at(-1).id}}),'pair undone');
        a=await same('pair undone');assert.deepEqual(a.executionGroups,[]);done.push('pairing');break;
    }
    // 6. Substitution before any set (after the omission was put back), then Undo.
    for(const slot of slots){
        a=await active();
        const o=await call('readLiveSubstitutionOptions',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,sourceSlotId:slot});
        if(o.status!=='live_substitution_options_ready'||!o.options.length)continue;
        const x=o.options[0],near=l=>l.reduce((b,v)=>Math.abs(v-100)<Math.abs(b-100)?v:b,l[0]);
        const choice={sourceSlotId:slot,exerciseId:x.exerciseId,gymId:x.gymId,equipmentInstanceId:x.equipmentInstanceId,attachmentId:x.attachmentId,unit:x.unit,
            load:x.requiresManualInventory?50:near(x.loads),...(x.requiresManualInventory?{manualInventory:{kind:'exact',unit:x.unit,loads:[10,20,30,40,50,60,70,80,90,100]}}:{})};
        const rv=await call('reviewLiveSubstitution',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,choice});
        if(rv.status!=='live_substitution_review')continue;
        clock+=5000;ok(await call('acceptLiveSubstitution',{workspaceRevision:s.workspaceRevision,review:rv,accepted:true}),'swapped');
        a=await same('swapped');
        assert.ok(a.rows.some(r=>r.identity.slotId.startsWith('live-replace:')));
        const u=await call('reviewLiveSubstitutionUndo',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,sourceSlotId:slot});
        assert.equal(u.status,'live_substitution_undo_review',JSON.stringify(u).slice(0,300));
        clock+=5000;ok(await call('acceptLiveSubstitution',{workspaceRevision:s.workspaceRevision,review:u,accepted:true}),'swap undone');
        a=await same('swap undone');done.push('substitution');break;
    }
        assert.deepEqual(done,['warmup','order','omission','pairing','substitution']);
    // Every Undo brought back the issued rows: same IDs, positions, statuses and targets.
    assert.deepEqual(rowsOf(a),issued);
    // Log the first set, reopen mid-workout on the other app, then finish.
    // On a lift this gym has weights saved for: an added set is checked against them.
    const first=a.rows.find(r=>r.kind==='working'&&s.view.actualEntryStock?.bySlotId?.[r.identity.slotId]?.loads?.length);
    ok(await ev('complete',{rowId:first.id,actual:{load:first.target.load??100,unit:first.target.unit,reps:first.target.reps,rir:2,rirSource:'reported'}}),'first set');
    a=await same('after first set');
    for(const row of a.rows.filter(r=>r.identity.slotId===first.identity.slotId&&r.status==='pending')){const t=row.target;
        ok(await ev(row.kind==='working'?'complete':'skip',row.kind==='working'?{rowId:row.id,actual:{load:t.load??100,unit:t.unit,reps:t.reps,rir:2,rirSource:'reported'}}:{rowId:row.id}),'set');}
    // Addition: one more working set once a lift's sets are done, then remove it.
    {const slot=first.identity.slotId;
        a=await active();
        const rv=await call('reviewLiveSetAddition',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,slotId:slot});
        assert.ok(rv?.status?.endsWith('review'),JSON.stringify(rv).slice(0,300));
        clock+=5000;ok(await call('acceptLiveSetAddition',{review:rv,accepted:true}),'set added');
        a=await same('set added');
        const extra=a.rows.find(x=>x.manualSupplementalSet);assert.ok(extra);
        assert.equal(a.rows.filter(x=>x.identity.slotId===slot&&x.kind==='working').at(-1).id,extra.id,'added after the last set');
        clock+=5000;ok(await call('removeLiveSet',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,rowId:extra.id,accepted:true}),'set removed');
        a=await same('set removed');done.push('addition');
    }
    for(;;){
        a=await active();const row=a.rows.find(r=>r.status==='pending');if(!row)break;const t=row.target;
        ok(await ev(row.kind==='working'?'complete':'skip',row.kind==='working'?{rowId:row.id,actual:{load:t.load??100,unit:t.unit,reps:t.reps,rir:2,rirSource:'reported'}}:{rowId:row.id}),'set');
    }
    assert.deepEqual(done,['warmup','order','omission','pairing','substitution','addition']);
    ok(await ev('finish',{}),'finish');
    const h=await call('readHistory',{workspaceRevision:(await call('read')).workspaceRevision,limit:1});
    const w=h.workouts[0];
    assert.deepEqual(w.rows.map(r=>r.id),issued.map(r=>r.id),'finished rows keep the issued IDs and positions');
    assert.ok(w.rows.filter(r=>r.kind==='working').every(r=>r.status==='performed'));
    const o=await createSharedEngine({...opts,raw});
    const h2=JSON.parse(await o.call('readHistory',JSON.stringify({workspaceRevision:JSON.parse(await o.call('read',null)).result.workspaceRevision,limit:1}))).result;
    assert.deepEqual(h2.workouts[0],w,'the other app reads the same finished workout');
});
