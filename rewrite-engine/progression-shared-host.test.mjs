// Planner register I20: progression through the shared host both apps use.
// A lift done in full at the top of its range earns the next weight; one with
// a set left out holds its weight; a lift never done finds its weight in the
// workout and never blocks it, even after its set count changes. A second
// engine reopening the saved workspace issues the same targets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const GYM={id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable'],
    barbell:{barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},
    dumbbells:{minimum:5,maximum:100,increment:5},
    stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:200,increment:5,attachments:['rope','straight_bar','handle']},
        {id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:300,increment:10}]};
test('earned, held and never-done lifts across three weeks, the same on both apps',{timeout:900000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z'),raw=null;
    const opts={today:'2026-12-14',newId:randomUUID,now:()=>clock};
    const e=await createSharedEngine(opts);
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.saved)raw=r.saved;if(r.error)throw Error(r.error+' '+r.message);return r.result;};
    await call('registerHostGym',GYM);
    const c=await call('createPlanFromChoices',{name:'P',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:90,barbellCap:2,
        equipment:GYM.equipment,musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,automaticPairing:'none',
        strengthStyle:'straight_curve',split:'full_body',count:3,excludedExerciseIds:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]});
    assert.equal(c.status,'transaction_committed');
    const last={},checked={earned:0,held:0,neverDone:0};
    let skipOne=null,neverDone=null,manual=new Set();
    for(let n=0;n<9;n++){
        const s=await call('read');
        const ex=s.view.nextSession.session.exercises;
        if(n>=3){
            const st=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
            // Lifts with no registered machine take their weight in the workout.
            for(const r of st.reviews)if(r.reason==='UNCONFIGURED_MANUAL_LOAD')manual.add(r.slotId);
            assert.equal(st.status,'workout_start_review',n+' '+JSON.stringify(st).slice(0,400));
            const o=await createSharedEngine({...opts,raw});
            const os=JSON.parse(await o.call('read',null)).result;
            const st2=JSON.parse(await o.call('reviewStart',JSON.stringify({workspaceRevision:os.workspaceRevision,calibrations:[]}))).result;
            assert.deepEqual(st2.reviews,st.reviews,'the other app issues the same loads');
            const rows=slot=>st.rows.filter(r=>r.identity.slotId===slot&&r.kind==='working');
            for(const r of st.reviews){
                const prev=last[r.slotId];if(!prev)continue;
                const t=rows(r.slotId);
                if(prev.never){assert.ok(t.every(x=>x.target.load===null),r.slotId+' never done: weight found in the workout');checked.neverDone++;continue;}
                if(!prev.registered||t.length!==prev.sets)continue;
                if(prev.skipped){assert.ok(t.every(x=>x.target.load===prev.load),r.slotId+' held after a set left out '+r.reason);checked.held++;}
                else if(r.reason==='ALL_SETS_EARNED_NEXT_INCREMENT'||r.reason==='POSITIONAL_DOUBLE_PROGRESSION'&&t.some(x=>x.target.load>prev.load)){
                    assert.ok(t.every(x=>x.target.load>=prev.load),r.slotId);checked.earned++;}
            }
            await call('invalidateStartReview',{});
        }
        const registered=x=>x.prescription.loadingMode==='external_load'&&!x.slotId.includes('unconfigured')&&!manual.has(x.slotId);
        // A lift with the same sets every week: a changed prescription is another rule.
        const steady=x=>new Set(s.view.plan.weeks.map(w=>w.sessions.flatMap(d=>d.exercises).find(e=>e.slotId===x.slotId)?.sets)).size===1;
        // The lift with a set left out is chosen once its weight is known (week 2 on).
        if(n>=3)skipOne??=ex.find(x=>x.slotId!==neverDone&&x.sets>=3&&registered(x)&&steady(x))?.slotId;
        neverDone??=ex.find(x=>x.slotId!==skipOne&&x.sets>=3&&registered(x))?.slotId;
        const r=await call('recordWorkout',{exercises:ex.map(x=>{
            const never=x.slotId===neverDone,skip=x.slotId===skipOne&&n>=3;
            const count=never?0:skip?x.sets-1:x.sets;
            last[x.slotId]={sets:x.sets,load:50,skipped:skip,never,registered:registered(x)};
            return {slotId:x.slotId,sets:Array.from({length:count},(_,i)=>({position:i+1,load:x.prescription.loadingMode==='external_load'?50:0,
                reps:x.prescription.reps[1],rir:x.prescription.rir+1}))};})});
        assert.equal(r.status,'workout_recorded',JSON.stringify(r).slice(0,300));
        clock+=50*3600000;
    }
    assert.ok(checked.earned>0&&checked.held>0&&checked.neverDone>0,JSON.stringify(checked));
});
