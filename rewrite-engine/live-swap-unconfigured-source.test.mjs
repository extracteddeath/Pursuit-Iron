// A lift whose machine has no weights entered can be swapped for a lift that
// is set up at the same gym, not only for another lift without weights.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','inclinebench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']}]};
test('a machine lift without entered weights takes the lifts set up at its gym',{timeout:300000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    const c=await call('createPlanFromChoices',{name:'S',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:1,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
        automaticPairing:'none',strengthStyle:'straight_curve',split:'upper_lower',count:4,excludedExerciseIds:[],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]});
    assert.equal(c.status,'transaction_committed');
    let s=await call('read');
    const start=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    assert.equal(start.status,'workout_start_review',JSON.stringify(start).slice(0,300));
    await call('acceptStart',{});
    let a=(await call('read')).view.activeWorkout;
    const loose=[...new Map(a.rows.filter(r=>r.kind==='working'&&r.identity.gymId.startsWith('unconfigured')).map(r=>[r.identity.slotId,r])).values()];
    assert.ok(loose.length,'this workout has a machine lift without entered weights');
    const found=[];
    for(const row of loose){
        s=await call('read');a=s.view.activeWorkout;
        const at={workspaceRevision:s.workspaceRevision,workoutRevision:a.revision};
        const o=await call('readLiveSubstitutionOptions',{...at,sourceSlotId:row.identity.slotId});
        const saved=o.options?.filter(x=>x.gymId==='host:home')??[];
        // The gym's own version of a lift comes instead of a weightless copy.
        const ids=new Set(saved.map(x=>x.exerciseId));
        assert.ok(!(o.options??[]).some(x=>x.requiresManualInventory&&ids.has(x.exerciseId)));
        if(saved.length)found.push([row,saved]);
    }
    // The list a person picks from names each lift once, however many
    // attachments or machines it could use (Android's list needs that too).
    for(const [row] of found){
        const listed=(await call('workoutSwapOptions',{slotId:row.identity.slotId})).options.map(x=>x.exerciseId);
        assert.ok(listed.length&&new Set(listed).size===listed.length,listed.join(' '));
    }
    assert.ok(found.some(([,saved])=>new Set(saved.map(x=>x.exerciseId)).size<saved.length),'the engine itself lists a cable lift per attachment');
    const added=(await call('workoutAddOptions',{})).options.map(x=>x.exerciseId);
    assert.ok(added.length&&new Set(added).size===added.length);
    assert.ok(found.length,'a lift that is set up at the gym is offered');
    let swapped=null;
    for(const [row,saved] of found)for(const o of saved){
        if(swapped)break;
        s=await call('read');a=s.view.activeWorkout;
        const at={workspaceRevision:s.workspaceRevision,workoutRevision:a.revision};
        const review=await call('reviewLiveSubstitution',{...at,choice:{sourceSlotId:row.identity.slotId,exerciseId:o.exerciseId,gymId:o.gymId,
            equipmentInstanceId:o.equipmentInstanceId,attachmentId:o.attachmentId,unit:o.unit,load:o.loads[2]}});
        if(review.status!=='live_substitution_review'){assert.match(review.reason,/DOSE_OR_TIME/);continue;}
        const done=await call('acceptLiveSubstitution',{workspaceRevision:s.workspaceRevision,review,accepted:true});
        assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,300));
        swapped={slotId:review.identity.slotId,exerciseId:o.exerciseId,load:o.loads[2],source:row.identity.slotId};
    }
    assert.ok(swapped,'one of them can be done instead');
    // The machine lift gives way and the new one takes its sets.
    s=await call('read');a=s.view.activeWorkout;
    assert.ok(a.rows.some(r=>r.identity.slotId===swapped.slotId&&r.identity.exerciseId===swapped.exerciseId&&r.status==='pending'&&r.target.load===swapped.load));
    assert.ok(a.rows.filter(r=>r.identity.slotId===swapped.source).every(r=>r.status==='skipped'));
    // Undo is offered while the new lift has no set logged.
    const undo=await call('reviewLiveSubstitutionUndo',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,sourceSlotId:swapped.source});
    assert.equal(undo.status,'live_substitution_undo_review',JSON.stringify(undo).slice(0,300));
    // A set of it logs, and the workout finishes with it.
    const set=a.rows.find(r=>r.identity.slotId===swapped.slotId);
    const logged=await call('event',{workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,type:'complete',rowId:set.id,
        actual:{load:swapped.load,unit:set.target.unit,reps:set.target.reps,rir:2,rirSource:'reported'}});
    assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,300));
    const end=await call('finishWorkout',{});
    assert.equal(end.status,'workout_finished',JSON.stringify(end).slice(0,300));
    s=await call('read');
    assert.equal(s.view.activeWorkout??null,null);
    assert.ok(s.view.nextSession,'the next workout still opens');
});
