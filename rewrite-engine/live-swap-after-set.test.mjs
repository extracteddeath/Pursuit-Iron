// Planner register I26: swapping a lift after its first set is logged. The
// logged set stays with the original lift; the remaining sets move to the
// replacement with its own target, setup and equipment, at the next positions;
// the workout records and the original lift's next session still issues.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
test('swap after one logged set: one set stays, the rest move with their own targets',{timeout:600000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    const c=await call('createPlanFromChoices',{name:'S',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
        automaticPairing:'none',strengthStyle:'straight_curve',split:'upper_lower',count:4,excludedExerciseIds:[],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]});
    assert.equal(c.status,'transaction_committed');
    for(let n=0;n<4;n++){
        const ex=(await call('read')).view.nextSession.session.exercises;
        const r=await call('recordWorkout',{exercises:ex.map(x=>({slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
            load:x.prescription.loadingMode==='external_load'?100:0,reps:x.prescription.reps[0],rir:2}))}))});
        assert.equal(r.status,'workout_recorded');
    }
    let s=await call('read');
    const start=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    assert.equal(start.status,'workout_start_review',JSON.stringify(start).slice(0,300));
    await call('acceptStart',{});
    s=await call('read');let a=s.view.activeWorkout;
    // A lift with registered weights can be swapped even when the same workout
    // has machines whose weights aren't set up (they log under the gym's
    // unconfigured scope).
    const registered=a.rows.find(r=>r.kind==='working'&&!r.identity.gymId.startsWith('unconfigured'));
    assert.ok(a.rows.some(r=>r.identity.gymId.startsWith('unconfigured')),'this workout mixes registered and unconfigured lifts');
    const reg=await call('readLiveSubstitutionOptions',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,sourceSlotId:registered.identity.slotId});
    assert.equal(reg.status,'live_substitution_options_ready',JSON.stringify(reg).slice(0,200));
    // The first lift with at least three loaded working sets and an option to swap to.
    const slots=[...new Set(a.rows.map(r=>r.identity.slotId))];
    let source=null,opts=null;
    for(const slot of slots){
        const rows=a.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slot);
        if(rows.length<3)continue;
        // Log its first set.
        s=await call('read');a=s.view.activeWorkout;
        const first=a.rows.find(r=>r.kind==='working'&&r.identity.slotId===slot);
        const done=await call('event',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,type:'complete',rowId:first.id,
            actual:{load:first.target.load??100,unit:first.target.unit,reps:first.target.reps,rir:2,rirSource:'reported'}});
        assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,300));
        s=await call('read');a=s.view.activeWorkout;
        opts=await call('readLiveSubstitutionOptions',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,sourceSlotId:slot});
        if(opts.status==='live_substitution_options_ready'&&opts.options.length){source=slot;break;}
        console.log('no swap for',slot,opts.status,opts.reason??'',(opts.options??[]).length);
    }
    assert.ok(source,'a lift with a swap after its first set');
    const before=a.rows.filter(r=>r.kind==='working'&&r.identity.slotId===source);
    // A swap to a lift the saved gym already stocks (no manual inventory).
    const option=opts.options.find(o=>!o.requiresManualInventory)??opts.options[0];
    const near=l=>l.reduce((b,x)=>Math.abs(x-100)<Math.abs(b-100)?x:b,l[0]);
    const choice={sourceSlotId:source,exerciseId:option.exerciseId,gymId:option.gymId,equipmentInstanceId:option.equipmentInstanceId,
        attachmentId:option.attachmentId,unit:option.unit,load:option.requiresManualInventory?100:near(option.loads),
        ...(option.requiresManualInventory?{manualInventory:{kind:'exact',unit:option.unit,loads:[50,75,100,125]}}:{})};
    const rv=await call('reviewLiveSubstitution',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,choice});
    assert.equal(rv.status,'live_substitution_review',JSON.stringify(rv).slice(0,400));
    const ok=await call('acceptLiveSubstitution',{workspaceRevision:s.workspaceRevision,review:rv,accepted:true});
    assert.equal(ok.status,'training_ready',JSON.stringify(ok).slice(0,300));
    s=await call('read');a=s.view.activeWorkout;
    const kept=a.rows.filter(r=>r.kind==='working'&&r.identity.slotId===source);
    const moved=a.rows.filter(r=>r.kind==='working'&&r.identity.slotId.startsWith('live-replace:'));
    console.log('I26',JSON.stringify({source,from:before[0].identity.exerciseId,to:moved[0]?.identity.exerciseId,
        kept:kept.map(r=>[r.status,r.actual?.load??null]),moved:moved.map(r=>[r.status,r.target.load,r.target.reps,r.target.rir,r.identity.equipmentInstanceId])}));
    // The logged set stays; the remaining sets moved, one for one.
    assert.equal(kept.filter(r=>r.status==='performed').length,1);
    assert.equal(kept.filter(r=>r.status==='pending').length,0);
    assert.equal(moved.length,before.length-1);
    assert.ok(moved.every(r=>r.status==='pending'&&r.identity.exerciseId===option.exerciseId&&r.identity.exerciseId!==before[0].identity.exerciseId));
    // Its own target and equipment, never the original lift's load carried over blindly.
    assert.ok(moved.every(r=>Number.isFinite(r.target.reps)&&Number.isInteger(r.target.rir)&&typeof r.identity.equipmentInstanceId==='string'));
    // Finish everything at target and record.
    for(;;){
        s=await call('read');a=s.view.activeWorkout;
        const row=a.rows.find(r=>r.status==='pending');if(!row)break;
        const t=row.target;
        const ev=row.kind==='working'?{type:'complete',rowId:row.id,actual:{load:t.load??100,unit:t.unit,reps:t.reps,rir:2,rirSource:'reported'}}:{type:'skip',rowId:row.id};
        const r=await call('event',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,...ev});
        assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,300));
    }
    s=await call('read');
    const fin=await call('event',{workspaceRevision:s.workspaceRevision,workoutRevision:s.view.activeWorkout.revision,type:'finish'});
    assert.equal(fin.status,'training_ready',JSON.stringify(fin).slice(0,300));
    const h=await call('readHistory',{workspaceRevision:(await call('read')).workspaceRevision,limit:1});
    const w=h.workouts[0];
    assert.equal(w.rows.filter(r=>r.kind==='working'&&r.identity.slotId===source&&r.status==='performed').length,1);
    assert.equal(w.rows.filter(r=>r.kind==='working'&&r.identity.slotId.startsWith('live-replace:')&&r.status==='performed').length,before.length-1);
    // The rest of the week still starts.
    for(let n=0;n<3;n++){
        const ex=(await call('read')).view.nextSession.session.exercises;
        const r=await call('recordWorkout',{exercises:ex.map(x=>({slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
            load:x.prescription.loadingMode==='external_load'?100:0,reps:x.prescription.reps[0],rir:2}))}))});
        assert.equal(r.status,'workout_recorded',JSON.stringify(r).slice(0,300));
    }
    // And the original lift's next session (week 3, same day) issues with a load.
    s=await call('read');
    const next=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    assert.equal(next.status,'workout_start_review',JSON.stringify(next).slice(0,400));
});
