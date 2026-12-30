// A deload done harder than planned doesn't stop the next block's first
// workout: a lift whose earlier loads can't come back by themselves gets its
// weight in the workout instead.
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
test('the first workout after a hard deload starts and is recorded',{timeout:900000},async()=>{
    let raw=null,clock=Date.parse('2026-12-14T15:00:00Z'),day=0;
    const open=async()=>{const e=await createSharedEngine({today:new Date(Date.parse('2026-12-14T00:00:00Z')+day*864e5).toISOString().slice(0,10),newId:randomUUID,now:()=>clock+=200,...(raw?{raw}:{})});
        return async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));raw=r.saved??raw;assert.ok(!r.error,m+' '+r.message);return r.result;};};
    let call=await open();
    assert.equal((await call('registerHostGym',{id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
        barbell:{barWeight:45,platePairs:[{weight:45,pairs:6},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
        dumbbells:{minimum:5,maximum:100,increment:5},stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
            {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]})).status,'gym_registered');
    assert.equal((await call('createPlanFromDraft',{state:{kind:1,goal:1,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment:'full'},
        blocks:[{phase:'hypertrophy_accumulation',weeks:2,deload:true},{phase:'strength_accumulation',weeks:2,deload:true}]})).status,'transaction_committed');
    const phases=new Set();
    for(let k=0;k<17;k++){
        const s=await call('read'),n=s.view.nextSession,phase=s.view.plan.weeks.find(w=>w.id===n.weekId).phase,pv=await call('previewWorkout',{});phases.add(phase);
        assert.equal(pv.status,'preview_ready',phase+' '+(pv.reason??'')+' '+(pv.slotId??''));
        const r=await call('recordWorkout',{exercises:n.session.exercises.map(x=>({slotId:x.slotId,sets:Array.from({length:x.sets},(_,i)=>({position:i+1,
            load:pv.exercises.find(q=>q.slotId===x.slotId)?.sets[i]?.load??50,unit:'lb',reps:x.prescription.reps[1],rir:2}))}))});
        assert.equal(r.status,'workout_recorded',phase+' '+(r.reason??''));
        day+=k%5===4?3:1;clock+=864e5;call=await open();
    }
    assert.ok(phases.has('recovery')&&phases.has('strength_accumulation'),[...phases].join());
});
